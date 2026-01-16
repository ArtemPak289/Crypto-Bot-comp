package model

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

type Role string

const (
	RoleAdmin  Role = "admin"
	RoleBidder Role = "bidder"
)

type User struct {
	ID          primitive.ObjectID `bson:"_id,omitempty" json:"id"`
	Username    string             `bson:"username" json:"username"`
	Role        Role               `bson:"role" json:"role"`
	APIKey      string             `bson:"apiKey" json:"apiKey"`
	Balance     int64              `bson:"balance" json:"balance"`
	Locked      int64              `bson:"locked" json:"locked"`
	CreatedAt   time.Time          `bson:"createdAt" json:"createdAt"`
	UpdatedAt   time.Time          `bson:"updatedAt" json:"updatedAt"`
}

type Portfolio struct {
	User    User    `json:"user"`
	Totals  Totals  `json:"totals"`
	Wins    []Entry `json:"wins"`
	Active  []Entry `json:"active"`
	Refunds []Entry `json:"refunded"`
}

type Totals struct {
	Balance int64 `json:"balance"`
	Locked  int64 `json:"locked"`
	Spent   int64 `json:"spent"`
	Wins    int   `json:"wins"`
	Active  int   `json:"active"`
}

type Entry struct {
	Amount int64     `json:"amount"`
	Status string    `json:"status"`
	Time   time.Time `json:"time"`
	Note   string    `json:"note,omitempty"`
}
