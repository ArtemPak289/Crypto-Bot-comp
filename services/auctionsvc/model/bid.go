package model

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

type BidStatus string

const (
	BidActive   BidStatus = "active"
	BidWon      BidStatus = "won"
	BidRefunded BidStatus = "refunded"
	BidCancelled BidStatus = "cancelled"
)

type Bid struct {
	ID         primitive.ObjectID `bson:"_id,omitempty" json:"id"`
	AuctionID  primitive.ObjectID `bson:"auctionId" json:"auctionId"`
	UserID     primitive.ObjectID `bson:"userId" json:"userId"`
	Amount     int64              `bson:"amount" json:"amount"`
	Locked     int64              `bson:"lockedAmount" json:"lockedAmount"`
	Status     BidStatus          `bson:"status" json:"status"`
	RoundPlaced int               `bson:"roundPlaced" json:"roundPlaced"`
	WonRound   *int               `bson:"wonRound,omitempty" json:"wonRound,omitempty"`
	GiftNumber *int               `bson:"giftNumber,omitempty" json:"giftNumber,omitempty"`
	CreatedAt  time.Time          `bson:"createdAt" json:"createdAt"`
	UpdatedAt  time.Time          `bson:"updatedAt" json:"updatedAt"`
}
