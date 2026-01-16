package model

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

type AuctionStatus string

const (
	StatusScheduled AuctionStatus = "scheduled"
	StatusRunning   AuctionStatus = "running"
	StatusEnded     AuctionStatus = "ended"
	StatusCancelled AuctionStatus = "cancelled"
)

type RoundWinner struct {
	BidID      primitive.ObjectID `bson:"bidId" json:"bidId"`
	UserID     primitive.ObjectID `bson:"userId" json:"userId"`
	Amount     int64              `bson:"amount" json:"amount"`
	GiftNumber int                `bson:"giftNumber" json:"giftNumber"`
}

type RoundSummary struct {
	RoundNumber int            `bson:"roundNumber" json:"roundNumber"`
	StartAt     time.Time      `bson:"startAt" json:"startAt"`
	PlannedEnd  time.Time      `bson:"plannedEndAt" json:"plannedEndAt"`
	EndAt       *time.Time     `bson:"endAt,omitempty" json:"endAt,omitempty"`
	Status      string         `bson:"status" json:"status"`
	ExtensionMs int64          `bson:"extensionMs" json:"extensionMs"`
	WinningFloor *int64        `bson:"winningFloor,omitempty" json:"winningFloor,omitempty"`
	Winners     []RoundWinner  `bson:"winners" json:"winners"`
}

type Auction struct {
	ID                        primitive.ObjectID `bson:"_id,omitempty" json:"id"`
	Title                     string             `bson:"title" json:"title"`
	Description               string             `bson:"description,omitempty" json:"description,omitempty"`
	TotalItems                int                `bson:"totalItems" json:"totalItems"`
	ItemsPerRound             int                `bson:"itemsPerRound" json:"itemsPerRound"`
	BasePrice                 int64              `bson:"basePrice" json:"basePrice"`
	MinIncrement              int64              `bson:"minIncrement" json:"minIncrement"`
	StartAt                   time.Time          `bson:"startAt" json:"startAt"`
	RoundDurationSeconds      int                `bson:"roundDurationSeconds" json:"roundDurationSeconds"`
	AntiSnipingWindowSeconds  int                `bson:"antiSnipingWindowSeconds" json:"antiSnipingWindowSeconds"`
	AntiSnipingExtendSeconds  int                `bson:"antiSnipingExtendSeconds" json:"antiSnipingExtendSeconds"`
	Status                    AuctionStatus      `bson:"status" json:"status"`
	CurrentRound              int                `bson:"currentRound" json:"currentRound"`
	MintedCount               int                `bson:"mintedCount" json:"mintedCount"`
	ProcessingLock            bool               `bson:"processingLock" json:"processingLock"`
	Rounds                    []RoundSummary     `bson:"rounds" json:"rounds"`
	CreatedAt                 time.Time          `bson:"createdAt" json:"createdAt"`
	UpdatedAt                 time.Time          `bson:"updatedAt" json:"updatedAt"`
}
