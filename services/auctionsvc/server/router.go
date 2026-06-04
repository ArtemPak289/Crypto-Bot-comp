package server

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"auction-system/auctionsvc/client"
	"auction-system/auctionsvc/config"
	"auction-system/auctionsvc/model"
	"auction-system/auctionsvc/service"
	"auction-system/auctionsvc/store"
	"auction-system/shared"

	"github.com/go-chi/chi/v5"
)

type ctxKey string

const userKey ctxKey = "user"

type Server struct {
	cfg     config.Config
	svc     *service.Service
	store   *store.Store
	userCli *client.UserClient
}

func New(cfg config.Config, svc *service.Service, st *store.Store, uc *client.UserClient) *Server {
	return &Server{cfg: cfg, svc: svc, store: st, userCli: uc}
}

func (s *Server) Router() http.Handler {
	r := chi.NewRouter()
	r.Get("/health", func(w http.ResponseWriter, _ *http.Request) {
		shared.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})
	r.Route("/auctions", func(ar chi.Router) {
		ar.Use(s.authOptional)
		ar.Get("/", s.handleList)
		ar.Post("/", s.handleCreateAuction)
		ar.Get("/{id}", s.handleGetAuction)
		ar.Post("/{id}/start", s.handleStartAuction)
		ar.Post("/{id}/bids", s.handlePlaceBid)
		ar.Get("/{id}/events", s.handleEvents)
	})
	r.Get("/events", s.handleEvents)
	r.Get("/events/stream", s.handleEventsStream)
	return r
}

func (s *Server) authOptional(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		auth := r.Header.Get("Authorization")
		token, err := shared.ExtractBearer(auth)
		if err != nil {
			next.ServeHTTP(w, r)
			return
		}
		ctx := r.Context()
		user, err := s.userCli.Validate(token)
		if err == nil {
			ctx = context.WithValue(ctx, userKey, user)
		}
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func (s *Server) requireUser(r *http.Request) (*shared.UserContext, bool) {
	val := r.Context().Value(userKey)
	if val == nil {
		return nil, false
	}
	u, ok := val.(*shared.UserContext)
	return u, ok
}

func (s *Server) handleList(w http.ResponseWriter, r *http.Request) {
	auctions, err := s.store.ListAuctions(r.Context())
	if err != nil {
		shared.WriteError(w, http.StatusInternalServerError, err.Error())
		return
	}
	shared.WriteJSON(w, http.StatusOK, auctions)
}

func (s *Server) handleGetAuction(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	a, err := s.store.GetAuction(r.Context(), id)
	if err != nil {
		shared.WriteError(w, http.StatusNotFound, "not found")
		return
	}
	active, _ := s.store.ActiveBids(r.Context(), a.ID)
	shared.WriteJSON(w, http.StatusOK, map[string]any{
		"auction":     a,
		"activeBids":  active,
	})
}

func (s *Server) handleCreateAuction(w http.ResponseWriter, r *http.Request) {
	user, ok := s.requireUser(r)
	if !ok {
		shared.WriteError(w, http.StatusUnauthorized, "auth required")
		return
	}
	var payload service.CreateAuctionPayload
	if err := decode(r, &payload); err != nil {
		shared.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	created, err := s.svc.CreateAuction(r.Context(), payload, user)
	if err != nil {
		shared.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	shared.WriteJSON(w, http.StatusCreated, created)
}

func (s *Server) handleStartAuction(w http.ResponseWriter, r *http.Request) {
	user, ok := s.requireUser(r)
	if !ok || user.Role != "admin" {
		shared.WriteError(w, http.StatusForbidden, "admin only")
		return
	}
	id := chi.URLParam(r, "id")
	a, err := s.svc.StartAuction(r.Context(), id)
	if err != nil {
		shared.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	shared.WriteJSON(w, http.StatusOK, a)
}

func (s *Server) handlePlaceBid(w http.ResponseWriter, r *http.Request) {
	user, ok := s.requireUser(r)
	if !ok {
		shared.WriteError(w, http.StatusUnauthorized, "auth required")
		return
	}
	id := chi.URLParam(r, "id")
	var body struct {
		Amount int64  `json:"amount"`
		BidID  string `json:"bidId"`
	}
	if err := decode(r, &body); err != nil {
		shared.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	bid, err := s.svc.PlaceBid(r.Context(), id, user, body.Amount, body.BidID)
	if err != nil {
		shared.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	shared.WriteJSON(w, http.StatusOK, bid)
}

func (s *Server) handleEvents(w http.ResponseWriter, r *http.Request) {
	auctionID := chi.URLParam(r, "id")
	if auctionID == "" {
		auctionID = r.URL.Query().Get("auctionId")
	}
	evs, err := s.svc.RecentEvents(r.Context(), auctionID, 50)
	if err != nil {
		shared.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	shared.WriteJSON(w, http.StatusOK, evs)
}

func (s *Server) handleEventsStream(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("Access-Control-Allow-Origin", "*")

	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "Streaming unsupported", http.StatusInternalServerError)
		return
	}

	ch := s.svc.Subscribe()
	defer s.svc.Unsubscribe(ch)

	// Send initial confirmation pulse
	fmt.Fprintf(w, "data: {\"message\": \"SSE connection established\"}\n\n")
	flusher.Flush()

	for {
		select {
		case ev, ok := <-ch:
			if !ok {
				return
			}
			data, err := json.Marshal(ev)
			if err == nil {
				fmt.Fprintf(w, "data: %s\n\n", data)
				flusher.Flush()
			}
		case <-r.Context().Done():
			return
		}
	}
}

// Scheduler runs periodic duties.
func (s *Server) Scheduler(ctx context.Context, interval time.Duration) {
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			s.tick(ctx)
		}
	}
}

func (s *Server) tick(ctx context.Context) {
	now := time.Now()
	auctions, err := s.store.ListAuctions(ctx)
	if err != nil {
		return
	}
	for _, a := range auctions {
		// start scheduled
		if a.Status == model.StatusScheduled && now.After(a.StartAt) {
			_, _ = s.svc.StartAuction(ctx, a.ID.Hex())
		}
		if a.Status == model.StatusRunning {
			_ = s.svc.FinalizeRound(ctx, &a)
		}
	}
}
