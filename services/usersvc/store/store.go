package store

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"

	"auction-system/usersvc/model"
)

type Store struct {
	client *mongo.Client
	users  *mongo.Collection
}

func New(ctx context.Context, uri, db string) (*Store, error) {
	client, err := mongo.Connect(ctx, options.Client().ApplyURI(uri))
	if err != nil {
		return nil, err
	}
	return &Store{
		client: client,
		users:  client.Database(db).Collection("users"),
	}, nil
}

func (s *Store) Close(ctx context.Context) error {
	return s.client.Disconnect(ctx)
}

func (s *Store) CreateUser(ctx context.Context, username string, role model.Role, initialBalance int64) (*model.User, error) {
	now := time.Now()
	u := model.User{
		Username:  username,
		Role:      role,
		APIKey:    uuid.NewString(),
		Balance:   initialBalance,
		Locked:    0,
		CreatedAt: now,
		UpdatedAt: now,
	}
	_, err := s.users.InsertOne(ctx, u)
	if err != nil {
		return nil, err
	}
	return &u, nil
}

func (s *Store) FindByAPIKey(ctx context.Context, token string) (*model.User, error) {
	var u model.User
	err := s.users.FindOne(ctx, bson.M{"apiKey": token}).Decode(&u)
	if err != nil {
		return nil, err
	}
	return &u, nil
}

func (s *Store) FindByID(ctx context.Context, id string) (*model.User, error) {
	oid, err := primitive.ObjectIDFromHex(id)
	if err != nil {
		return nil, err
	}
	var u model.User
	err = s.users.FindOne(ctx, bson.M{"_id": oid}).Decode(&u)
	if err != nil {
		return nil, err
	}
	return &u, nil
}

func (s *Store) Deposit(ctx context.Context, id string, amount int64) (*model.User, error) {
	if amount <= 0 {
		return nil, errors.New("amount must be positive")
	}
	oid, err := primitive.ObjectIDFromHex(id)
	if err != nil {
		return nil, err
	}
	opts := options.FindOneAndUpdate().SetReturnDocument(options.After)
	var updated model.User
	err = s.users.FindOneAndUpdate(ctx,
		bson.M{"_id": oid},
		bson.M{"$inc": bson.M{"balance": amount}, "$set": bson.M{"updatedAt": time.Now()}},
		opts).Decode(&updated)
	if err != nil {
		return nil, err
	}
	return &updated, nil
}

func (s *Store) lockOp(ctx context.Context, id primitive.ObjectID, amount int64, balanceField string) (*model.User, error) {
	opts := options.FindOneAndUpdate().SetReturnDocument(options.After)
	var updated model.User
	err := s.users.FindOneAndUpdate(ctx,
		bson.M{"_id": id, balanceField: bson.M{"$gte": amount}},
		bson.M{"$inc": bson.M{"balance": -amount, "locked": amount}, "$set": bson.M{"updatedAt": time.Now()}},
		opts).Decode(&updated)
	if err != nil {
		return nil, err
	}
	return &updated, nil
}

func (s *Store) LockFunds(ctx context.Context, id string, amount int64) (*model.User, error) {
	if amount <= 0 {
		return nil, errors.New("amount must be positive")
	}
	oid, err := primitive.ObjectIDFromHex(id)
	if err != nil {
		return nil, err
	}
	return s.lockOp(ctx, oid, amount, "balance")
}

func (s *Store) UnlockFunds(ctx context.Context, id string, amount int64) (*model.User, error) {
	if amount <= 0 {
		return nil, errors.New("amount must be positive")
	}
	oid, err := primitive.ObjectIDFromHex(id)
	if err != nil {
		return nil, err
	}
	opts := options.FindOneAndUpdate().SetReturnDocument(options.After)
	var updated model.User
	err = s.users.FindOneAndUpdate(ctx,
		bson.M{"_id": oid, "locked": bson.M{"$gte": amount}},
		bson.M{"$inc": bson.M{"balance": amount, "locked": -amount}, "$set": bson.M{"updatedAt": time.Now()}},
		opts).Decode(&updated)
	if err != nil {
		return nil, err
	}
	return &updated, nil
}

func (s *Store) ConsumeLocked(ctx context.Context, id string, amount int64) (*model.User, error) {
	if amount <= 0 {
		return nil, errors.New("amount must be positive")
	}
	oid, err := primitive.ObjectIDFromHex(id)
	if err != nil {
		return nil, err
	}
	opts := options.FindOneAndUpdate().SetReturnDocument(options.After)
	var updated model.User
	err = s.users.FindOneAndUpdate(ctx,
		bson.M{"_id": oid, "locked": bson.M{"$gte": amount}},
		bson.M{"$inc": bson.M{"locked": -amount}, "$set": bson.M{"updatedAt": time.Now()}},
		opts).Decode(&updated)
	if err != nil {
		return nil, err
	}
	return &updated, nil
}

func (s *Store) Portfolio(ctx context.Context, id string) (*model.Portfolio, error) {
	user, err := s.FindByID(ctx, id)
	if err != nil {
		return nil, err
	}
	p := &model.Portfolio{
		User: *user,
		Totals: model.Totals{
			Balance: user.Balance,
			Locked:  user.Locked,
			Spent:   0,
			Wins:    0,
			Active:  0,
		},
		Wins:    []model.Entry{},
		Active:  []model.Entry{},
		Refunds: []model.Entry{},
	}
	return p, nil
}
