package model

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

type EventKind string

const (
	EventAuctionCreated EventKind = "auction_created"
	EventAuctionStarted EventKind = "auction_started"
	EventRoundStarted   EventKind = "round_started"
	EventRoundClosed    EventKind = "round_closed"
	EventBidPlaced      EventKind = "bid_placed"
	EventBidWon         EventKind = "bid_won"
	EventBidRefunded    EventKind = "bid_refunded"
)

type Event struct {
	ID        primitive.ObjectID `bson:"_id,omitempty" json:"id"`
	Kind      EventKind          `bson:"kind" json:"kind"`
	AuctionID primitive.ObjectID `bson:"auctionId,omitempty" json:"auctionId,omitempty"`
	UserID    *primitive.ObjectID `bson:"userId,omitempty" json:"userId,omitempty"`
	Message   string             `bson:"message" json:"message"`
	Payload   map[string]any     `bson:"payload,omitempty" json:"payload,omitempty"`
	CreatedAt time.Time          `bson:"createdAt" json:"createdAt"`
}
