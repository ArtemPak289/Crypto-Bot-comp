package service

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"time"

	"auction-system/auctionsvc/client"
	"auction-system/auctionsvc/model"
	"auction-system/auctionsvc/store"
	"auction-system/shared"

	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
)

type Service struct {
	store *store.Store
	users *client.UserClient
	cfg   AdminConfig

	mu   sync.RWMutex
	subs map[chan *model.Event]bool
}

type AdminConfig struct {
	AdminToken    string
	InternalToken string
}

type CreateAuctionPayload struct {
	Title                    string    `json:"title"`
	Description              string    `json:"description"`
	TotalItems               int       `json:"totalItems"`
	ItemsPerRound            int       `json:"itemsPerRound"`
	BasePrice                int64     `json:"basePrice"`
	MinIncrement             int64     `json:"minIncrement"`
	StartAt                  time.Time `json:"startAt"`
	RoundDurationSeconds     int       `json:"roundDurationSeconds"`
	AntiSnipingWindowSeconds int       `json:"antiSnipingWindowSeconds"`
	AntiSnipingExtendSeconds int       `json:"antiSnipingExtendSeconds"`
}

func New(s *store.Store, uc *client.UserClient, cfg AdminConfig) *Service {
	return &Service{
		store: s,
		users: uc,
		cfg:   cfg,
		subs:  make(map[chan *model.Event]bool),
	}
}

func (s *Service) Subscribe() chan *model.Event {
	s.mu.Lock()
	defer s.mu.Unlock()
	ch := make(chan *model.Event, 10)
	s.subs[ch] = true
	return ch
}

func (s *Service) Unsubscribe(ch chan *model.Event) {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.subs, ch)
	close(ch)
}

func (s *Service) broadcastEvent(ev *model.Event) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	for ch := range s.subs {
		select {
		case ch <- ev:
		default:
			// slow consumer, skip to prevent blocking
		}
	}
}

func (s *Service) CreateAuction(ctx context.Context, payload CreateAuctionPayload, actor *shared.UserContext) (*model.Auction, error) {
	if actor == nil || actor.Role != "admin" {
		return nil, errors.New("admin required")
	}
	a := &model.Auction{
		Title:                   payload.Title,
		Description:             payload.Description,
		TotalItems:              payload.TotalItems,
		ItemsPerRound:           payload.ItemsPerRound,
		BasePrice:               payload.BasePrice,
		MinIncrement:            payload.MinIncrement,
		StartAt:                 payload.StartAt,
		RoundDurationSeconds:    payload.RoundDurationSeconds,
		AntiSnipingWindowSeconds: payload.AntiSnipingWindowSeconds,
		AntiSnipingExtendSeconds: payload.AntiSnipingExtendSeconds,
		Status:                  model.StatusScheduled,
		CurrentRound:            0,
		MintedCount:             0,
		Rounds:                  []model.RoundSummary{},
	}
	if err := s.store.CreateAuction(ctx, a); err != nil {
		return nil, err
	}
	ev := &model.Event{
		Kind:      model.EventAuctionCreated,
		AuctionID: a.ID,
		Message:   fmt.Sprintf("Auction created: %s", a.Title),
	}
	_ = s.store.AppendEvent(ctx, ev)
	s.broadcastEvent(ev)
	return a, nil
}

func (s *Service) StartAuction(ctx context.Context, id string) (*model.Auction, error) {
	a, err := s.store.GetAuction(ctx, id)
	if err != nil {
		return nil, err
	}
	if a.Status == model.StatusRunning {
		return a, nil
	}
	now := time.Now()
	a.Status = model.StatusRunning
	a.CurrentRound = 1
	end := now.Add(time.Duration(a.RoundDurationSeconds) * time.Second)
	a.Rounds = append(a.Rounds, model.RoundSummary{
		RoundNumber: 1,
		StartAt:     now,
		PlannedEnd:  end,
		EndAt:       &end,
		Status:      "running",
		ExtensionMs: 0,
		Winners:     []model.RoundWinner{},
	})
	if err := s.store.SaveAuction(ctx, a); err != nil {
		return nil, err
	}
	ev := &model.Event{
		Kind:      model.EventAuctionStarted,
		AuctionID: a.ID,
		Message:   "Auction started",
	}
	_ = s.store.AppendEvent(ctx, ev)
	s.broadcastEvent(ev)
	return a, nil
}

func (s *Service) PlaceBid(ctx context.Context, auctionID string, user *shared.UserContext, amount int64, bidID string) (*model.Bid, error) {
	if user == nil {
		return nil, errors.New("auth required")
	}
	a, err := s.store.GetAuction(ctx, auctionID)
	if err != nil {
		return nil, err
	}
	if a.Status != model.StatusRunning {
		return nil, errors.New("auction not running")
	}
	activeRound := currentRound(a)
	if activeRound == nil || activeRound.Status != "running" {
		return nil, errors.New("round not running")
	}
	var existing *model.Bid
	if bidID != "" {
		existing, err = s.store.FindBid(ctx, bidID)
		if err != nil {
			return nil, err
		}
		if existing.UserID.Hex() != user.ID {
			return nil, errors.New("cannot modify other bid")
		}
		if existing.Status != model.BidActive {
			return nil, errors.New("bid not active")
		}
		if amount-existing.Amount < a.MinIncrement {
			return nil, errors.New("increment too small")
		}
		delta := amount - existing.Amount
		if err := s.users.Lock(existing.UserID.Hex(), delta); err != nil {
			return nil, err
		}
		existing.Amount = amount
		existing.Locked += delta
		existing.RoundPlaced = a.CurrentRound
		if err := s.store.UpdateBid(ctx, existing); err != nil {
			return nil, err
		}
	} else {
		if amount < a.BasePrice {
			return nil, errors.New("below base price")
		}
		if err := s.users.Lock(user.ID, amount); err != nil {
			return nil, err
		}
		b := &model.Bid{
			AuctionID:  a.ID,
			UserID:     mustObj(user.ID),
			Amount:     amount,
			Locked:     amount,
			Status:     model.BidActive,
			RoundPlaced: a.CurrentRound,
		}
		if err := s.store.InsertBid(ctx, b); err != nil {
			return nil, err
		}
		existing = b
	}
	s.applySnipingExtension(a, activeRound)
	if err := s.store.SaveAuction(ctx, a); err != nil {
		return nil, err
	}
	ev := &model.Event{
		Kind:      model.EventBidPlaced,
		AuctionID: a.ID,
		UserID:    ptrObj(user.ID),
		Message:   fmt.Sprintf("Bid %d placed", amount),
	}
	_ = s.store.AppendEvent(ctx, ev)
	s.broadcastEvent(ev)
	return existing, nil
}

func (s *Service) applySnipingExtension(a *model.Auction, round *model.RoundSummary) {
	now := time.Now()
	currentEnd := round.EndAt
	if currentEnd == nil {
		t := round.PlannedEnd
		currentEnd = &t
	}
	window := time.Duration(a.AntiSnipingWindowSeconds) * time.Second
	extend := time.Duration(a.AntiSnipingExtendSeconds) * time.Second
	if extend > 0 && currentEnd.Sub(now) <= window {
		newEnd := currentEnd.Add(extend)
		round.EndAt = &newEnd
		round.ExtensionMs += extend.Milliseconds()
	}
}

func (s *Service) FinalizeRound(ctx context.Context, a *model.Auction) error {
	return s.store.WithTransaction(ctx, func(txctx mongo.SessionContext) error {
		fresh, err := s.store.GetAuction(txctx, a.ID.Hex())
		if err != nil {
			return err
		}
		round := currentRound(fresh)
		if round == nil || round.Status != "running" {
			return nil
		}
		if round.EndAt != nil && time.Now().Before(*round.EndAt) {
			return nil
		}
		activeBids, err := s.store.ActiveBids(txctx, fresh.ID)
		if err != nil {
			return err
		}
		remaining := fresh.TotalItems - fresh.MintedCount
		if remaining <= 0 {
			fresh.Status = model.StatusEnded
			round.Status = "closed"
			now := time.Now()
			round.EndAt = &now
			fresh.ProcessingLock = false
			return s.store.SaveAuction(txctx, fresh)
		}
		awardCount := remaining
		if awardCount > fresh.ItemsPerRound {
			awardCount = fresh.ItemsPerRound
		}
		winners := activeBids
		if len(winners) > awardCount {
			winners = winners[:awardCount]
		}
		now := time.Now()
		for i, w := range winners {
			giftNo := fresh.MintedCount + i + 1
			w.Status = model.BidWon
			r := fresh.CurrentRound
			w.WonRound = &r
			w.GiftNumber = &giftNo
			if err := s.store.UpdateBid(txctx, &w); err != nil {
				return err
			}
			if err := s.users.Consume(w.UserID.Hex(), w.Locked); err != nil {
				return err
			}
			round.Winners = append(round.Winners, model.RoundWinner{
				BidID:      w.ID,
				UserID:     w.UserID,
				Amount:     w.Amount,
				GiftNumber: giftNo,
			})
		}
		fresh.MintedCount += len(winners)
		round.Status = "closed"
		round.EndAt = &now
		if len(winners) > 0 {
			last := winners[len(winners)-1].Amount
			round.WinningFloor = &last
		}
		if fresh.MintedCount >= fresh.TotalItems {
			fresh.Status = model.StatusEnded
			if err := s.refundRemaining(txctx, fresh.ID.Hex()); err != nil {
				return err
			}
		} else {
			s.startNextRound(fresh)
		}
		if err := s.store.SaveAuction(txctx, fresh); err != nil {
			return err
		}
		ev := &model.Event{
			Kind:      model.EventRoundClosed,
			AuctionID: fresh.ID,
			Message:   fmt.Sprintf("Round %d closed", fresh.CurrentRound),
		}
		_ = s.store.AppendEvent(ctx, ev)
		s.broadcastEvent(ev)
		return nil
	})
}

func (s *Service) refundRemaining(ctx context.Context, auctionID string) error {
	active, err := s.store.ActiveBids(ctx, mustObj(auctionID))
	if err != nil {
		return err
	}
	for _, b := range active {
		b.Status = model.BidRefunded
		if err := s.store.UpdateBid(ctx, &b); err != nil {
			return err
		}
		if err := s.users.Unlock(b.UserID.Hex(), b.Locked); err != nil {
			return err
		}
	}
	return nil
}

func (s *Service) startNextRound(a *model.Auction) {
	next := a.CurrentRound + 1
	now := time.Now()
	end := now.Add(time.Duration(a.RoundDurationSeconds) * time.Second)
	a.Rounds = append(a.Rounds, model.RoundSummary{
		RoundNumber: next,
		StartAt:     now,
		PlannedEnd:  end,
		EndAt:       &end,
		Status:      "running",
		Winners:     []model.RoundWinner{},
	})
	a.CurrentRound = next
}

func (s *Service) RecentEvents(ctx context.Context, auctionID string, limit int64) ([]model.Event, error) {
	if limit == 0 {
		limit = 50
	}
	return s.store.RecentEvents(ctx, auctionID, limit)
}

func currentRound(a *model.Auction) *model.RoundSummary {
	if len(a.Rounds) == 0 {
		return nil
	}
	return &a.Rounds[len(a.Rounds)-1]
}

func mustObj(id string) primitive.ObjectID {
	oid, _ := primitive.ObjectIDFromHex(id)
	return oid
}

func ptrObj(id string) *primitive.ObjectID {
	oid, err := primitive.ObjectIDFromHex(id)
	if err != nil {
		return nil
	}
	return &oid
}
