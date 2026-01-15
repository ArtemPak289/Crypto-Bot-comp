# 🎁 Telegram Gift Auction System

A production-grade auction system for digital goods inspired by Telegram Gift Auctions, built with Node.js, TypeScript, MongoDB, and Redis.

[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-20-green)](https://nodejs.org/)
[![MongoDB](https://img.shields.io/badge/MongoDB-7.0-brightgreen)](https://www.mongodb.com/)
[![Redis](https://img.shields.io/badge/Redis-7-red)](https://redis.io/)

---

## 📋 Table of Contents

- [Overview](#overview)
- [Product Analysis](#product-analysis)
- [System Architecture](#system-architecture)
- [Key Features](#key-features)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [API Documentation](#api-documentation)
- [Concurrency Strategy](#concurrency-strategy)
- [Anti-Sniping Mechanism](#anti-sniping-mechanism)
- [Money Safety](#money-safety)
- [Edge Cases](#edge-cases)
- [Load Testing](#load-testing)
- [Trade-offs & Design Decisions](#trade-offs--design-decisions)

---

## 🎯 Overview

This project implements a **Telegram-style gift auction system** where users can bid on exclusive digital collectibles. The system is designed with:

- **Money correctness**: Integer-based arithmetic, atomic transactions, complete audit trail
- **Concurrency safety**: Distributed locks, optimistic locking, race condition prevention
- **Production-ready**: Error handling, idempotency, graceful degradation
- **Clean architecture**: Separation of concerns, testable components

---

## 📊 Product Analysis

### How Telegram Gift Auctions Work

Based on product analysis, Telegram Gift Auctions exhibit these mechanics:

1. **Time-bound auctions**: Each auction has a start and end time
2. **Highest bid wins**: Winner determined by highest bid amount
3. **Bid increments**: Each new bid must exceed current highest
4. **Anti-sniping**: Bids near auction end extend the duration
5. **Real-time updates**: Live bid updates for all participants
6. **Digital goods**: Unique/limited digital items (gifts, stickers, NFTs)

### Key Assumptions

- Users have pre-funded balances (no payment gateway in v1)
- All amounts stored as **integers** (cents) - no floating-point
- Reserve-refund pattern: funds reserved on bid, refunded when outbid
- Anti-sniping extends auction by 60 seconds (configurable)
- Maximum extensions limit prevents infinite auctions
- Complete transaction ledger for reconciliation

---

## 🏗️ System Architecture

### High-Level Components

```
┌─────────────────────────────────────────────────────────┐
│                     Client (Browser)                     │
│                  Simple auction UI                       │
└────────────────────────┬────────────────────────────────┘
                         │ REST API
┌────────────────────────▼────────────────────────────────┐
│                   Express.js Server                      │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  │
│  │   Auction    │  │   Bidding    │  │   Balance    │  │
│  │   Service    │  │   Service    │  │   Service    │  │
│  └──────────────┘  └──────────────┘  └──────────────┘  │
└────────────────────────┬────────────────────────────────┘
                         │
         ┌───────────────┴───────────────┐
         │                               │
┌────────▼────────┐             ┌───────▼───────┐
│    MongoDB      │             │     Redis     │
│  • Auctions     │             │ • Locks       │
│  • Bids         │             │ • Cache       │
│  • Users        │             └───────────────┘
│  • Transactions │
└─────────────────┘
```

### Component Responsibilities

**AuctionService**: Auction lifecycle management (CRUD, status updates, finalization)  
**BiddingService**: Bid placement with locking, anti-sniping, bid history  
**BalanceService**: Money operations (reserve, refund, charge) with transactions  
**FinalizationService**: Winner settlement, scheduled auction activation  

---

## ✨ Key Features

### 1. Auction Core
- ✅ Auction rounds with start/end times
- ✅ Status tracking (scheduled → active → finished)
- ✅ Digital goods metadata
- ✅ Winner determination
- ✅ Background job for auto-finalization

### 2. Bidding System
- ✅ Place bid with validation
- ✅ Atomic bid updates (no race conditions)
- ✅ Bid history with rankings
- ✅ Prevent bidding against yourself

### 3. Anti-Sniping
- ✅ Auto-extend auction if bid placed in last N seconds
- ✅ Configurable extension duration (default: 60s)
- ✅ Maximum extensions limit (prevents infinite loops)

### 4. Balance & Money Safety
- ✅ Integer-based arithmetic (cents)
- ✅ Reserve funds on bid
- ✅ Auto-refund when outbid
- ✅ Final charge on auction end
- ✅ Transaction ledger for audit trail
- ✅ Idempotency keys for network retries

### 5. Concurrency & Stability
- ✅ Distributed locks (Redis) for critical sections
- ✅ Optimistic locking (versioning) for auction updates
- ✅ MongoDB transactions for money operations
- ✅ Graceful error handling and rollback

---

## 🛠️ Tech Stack

- **Runtime**: Node.js 20
- **Language**: TypeScript 5.3
- **Database**: MongoDB 7.0
- **Cache/Locks**: Redis 7
- **Web Framework**: Express.js
- **Schema Validation**: Zod
- **ORM**: Mongoose
- **Distributed Locks**: Redlock
- **Containerization**: Docker & Docker Compose
- **Load Testing**: k6, Artillery

---

## 🚀 Getting Started

### Prerequisites

- Node.js 20+
- Docker & Docker Compose
- (Optional) k6 for load testing

### Quick Start

#### 1. Clone and Install

```bash
cd auction-system
npm install
```

#### 2. Start Infrastructure (MongoDB + Redis)

```bash
docker-compose up -d mongodb redis
```

#### 3. Seed Database

```bash
npm run seed
```

#### 4. Start Development Server

```bash
npm run dev
```

Server will start at **http://localhost:3000**

#### 5. Open Browser

Navigate to http://localhost:3000 to see the auction UI.

### Using Docker Compose (Full Stack)

```bash
docker-compose up --build
```

This starts MongoDB, Redis, and the Node.js app in containers.

---

## 📡 API Documentation

### Base URL
```
http://localhost:3000/api
```

### Endpoints

#### Auctions

**GET /auctions**  
List auctions with optional filter
```
Query params: status (active|scheduled|finished), page, limit
Response: { success: true, data: { auctions, total, page, totalPages } }
```

**GET /auctions/:auctionId**  
Get auction details
```
Response: { success: true, data: <auction> }
```

**POST /auctions**  
Create new auction
```json
{
  "title": "Rare NFT",
  "description": "...",
  "giftMetadata": { "type": "nft", "imageUrl": "...", "attributes": {} },
  "startTime": "2024-01-15T10:00:00Z",
  "durationMinutes": 60,
  "reservePriceCents": 1000
}
```

#### Bidding

**POST /auctions/:auctionId/bids**  
Place a bid (requires Idempotency-Key header)
```json
{
  "userId": "user1",
  "amountCents": 1500
}
```
```
Response: { success: true, data: { bid, auctionExtended, newEndTime } }
```

**GET /auctions/:auctionId/bids**  
Get bid history for auction
```
Query params: page, limit
Response: { success: true, data: { bids, total } }
```

#### Balance

**GET /users/:userId/balance**  
Get user balance
```
Response: { success: true, data: { balanceCents, reservedCents, availableCents } }
```

**POST /users/:userId/balance/add**  
Add funds (for testing)
```json
{
  "amountCents": 10000
}
```

#### Users

**POST /users**  
Create user (for testing)
```json
{
  "userId": "user1",
  "username": "Alice",
  "initialBalanceCents": 100000
}
```

---

## 🔐 Concurrency Strategy

### Hybrid Approach

We use **both** optimistic and pessimistic locking:

#### Optimistic Locking (Auction Updates)
- Version field on auction documents
- Update operations check version and increment atomically
- Retry on version mismatch

```typescript
await Auction.findOneAndUpdate(
  { auctionId, version: currentVersion },
  { $set: { currentHighestBidCents }, $inc: { version: 1 } }
);
```

#### Pessimistic Locking (Bid Placement)
- Redis distributed lock for entire bid flow
- Lock key: `lock:auction:{auctionId}:bid`
- TTL: 5 seconds (prevents deadlock)

```typescript
const lock = await redlock.acquire([lockKey], 5000);
try {
  // Critical section: validate, reserve, place bid, refund
} finally {
  await lock.release();
}
```

#### MongoDB Transactions (Money Operations)
- Multi-document ACID transactions
- All-or-nothing execution

```typescript
const session = await mongoose.startSession();
await session.withTransaction(async () => {
  await User.updateOne({ userId }, { $inc: { reservedCents } }, { session });
  await Transaction.create([{ ...txData }], { session });
});
```

---

## ⏰ Anti-Sniping Mechanism

### Algorithm

```
IF (bid placed within last N seconds) AND (extensions < maxExtensions):
  newEndTime = max(currentEndTime, bidTime + N seconds)
  extensionCount++
ELSE:
  newEndTime = currentEndTime
```

### Configuration

- **Extension duration**: 60 seconds (configurable via `ANTI_SNIPING_SECONDS`)
- **Max extensions**: 10 (prevents infinite auctions)

### Example

1. Auction ends at 10:00:00
2. User bids at 09:59:50 (10 seconds before end)
3. ✅ Auction extended to 10:00:50
4. Another bid at 10:00:40
5. ✅ Extended to 10:01:40
6. Process repeats up to max extensions

---

## 💰 Money Safety

### Integer-Based Arithmetic

All amounts stored as **integers** (cents):
```typescript
$10.50 = 1050 cents
$0.01 = 1 cent
```

No floating-point arithmetic = no rounding errors.

### Reserve-Refund Pattern

**On Bid:**
1. Check `availableBalance = balanceCents - reservedCents`
2. Reserve: `reservedCents += bidAmount`
3. Create "reserve" transaction

**On Outbid:**
1. Release: `reservedCents -= previousBidAmount`
2. Create "refund" transaction

**On Auction End:**
1. Charge winner: `balanceCents -= amount, reservedCents -= amount`
2. Create "charge" transaction

### Idempotency

Every mutation requires an idempotency key:
```
Header: Idempotency-Key: <UUID>
```

Duplicate requests return existing result (no double-charge).

### Transaction Ledger

All money movements logged in `transactions` collection:
- Complete audit trail
- Balance reconstruction
- Reconciliation support

---

## 🐛 Edge Cases

| Scenario | Detection | Handling |
|----------|-----------|----------|
| Auction ends during bid | Check status within lock | Reject with 409 Conflict |
| Two bids at same millisecond | Distributed lock | Process sequentially |
| Insufficient balance | Atomic check-and-reserve | Reject with 402 Payment Required |
| Server restart mid-auction | Auction end time in DB | Background job finalizes |
| Network retry | Idempotency key | Return existing result |
| User bids on own auction | Business logic check | Reject with 400 Bad Request |
| Bid below reserve | Validation | Reject with 400 Bad Request |
| Max extensions reached | Check extension counter | No further extensions |

---

## 🧪 Load Testing

### Using k6

```bash
# Install k6 (macOS)
brew install k6

# Run load test
AUCTION_ID=test-auction-1 k6 run tests/load/k6-script.js
```

**Metrics to watch:**
- Bid placement latency (p95, p99)
- Success/failure ratio
- Lock acquisition failures
- Transaction rollbacks

### Using Artillery

```bash
# Install Artillery
npm install -g artillery

# Run load test
AUCTION_ID=test-auction-1 artillery run tests/load/artillery.yml
```

### Simulating Concurrent Bids

The k6 script simulates:
- 50 concurrent users
- Each placing bids on same auction
- Random bid increments
- Real idempotency keys

Expected behavior:
- Only one bid accepted per millisecond
- No double-spending
- Correct winner determination

---

## 🎯 Trade-offs & Design Decisions

### MongoDB vs PostgreSQL
**Chosen: MongoDB**
- ✅ Flexible schema for varied gift metadata
- ✅ Good horizontal scaling
- ✅ Atomic operations on single documents
- ❌ Weaker multi-document ACID (mitigated with transactions)

### Optimistic vs Pessimistic Locking
**Chosen: Hybrid**
- Optimistic for auction reads (performance)
- Pessimistic for bid placement (safety)
- Balance between throughput and correctness

### Reserve vs Immediate Charge
**Chosen: Reserve pattern**
- ✅ Better UX (auto-refund on outbid)
- ✅ Prevents balance exhaustion
- ✅ Clear money trail
- ❌ More complex logic

### Anti-Sniping Max Extensions
**Chosen: Yes (10 extensions)**
- ✅ Balances fairness vs closure
- ✅ Prevents infinite auctions
- ❌ Could frustrate bidders near limit

### Redis for Locks
**Chosen: Yes**
- ✅ Fast distributed locking
- ✅ TTL prevents deadlock
- ✅ Production-proven (Redlock algorithm)
- ❌ Additional infrastructure dependency

---

## 📁 Project Structure

```
auction-system/
├── src/
│   ├── config/          # Database, Redis, environment config
│   ├── models/          # Mongoose schemas
│   ├── services/        # Business logic
│   ├── controllers/     # API endpoints
│   ├── middleware/      # Error handling, validation
│   ├── utils/           # Helpers (errors, money, locks)
│   ├── jobs/            # Background jobs
│   ├── scripts/         # Seed data
│   └── app.ts           # Express server
├── public/              # Frontend UI
│   ├── index.html       # Auction list
│   ├── auction.html     # Auction detail + bidding
│   └── app.js           # API client
├── tests/
│   └── load/            # k6 and Artillery scripts
├── docker-compose.yml   # Docker infrastructure
├── Dockerfile           # App container
├── package.json         # Dependencies
├── tsconfig.json        # TypeScript config
└── README.md            # This file
```

---

## 🧑‍💻 Development

### Scripts

```bash
npm run dev         # Start dev server with hot reload
npm run build       # Compile TypeScript
npm start           # Start production server
npm run seed        # Seed test data
npm test            # Run tests
```

### Environment Variables

See `.env.example` for all configuration options.

Key variables:
- `MONGODB_URI`: MongoDB connection string
- `REDIS_HOST`, `REDIS_PORT`: Redis connection
- `ANTI_SNIPING_SECONDS`: Anti-snipe window (default: 60)
- `MAX_EXTENSIONS`: Max auction extensions (default: 10)

---

## 📈 Monitoring & Production Readiness

### What to Monitor

1. **Bid placement latency** (p95, p99)
2. **Lock acquisition failures** (indicates contention)
3. **Transaction rollback rate** (balance conflicts)
4. **Balance inconsistencies** (reconciliation needed)
5. **Auction finalization lag** (background job health)

### Production Considerations

- [ ] Add logging (Winston, Pino)
- [ ] Add APM (DataDog, New Relic)
- [ ] Add alerting (PagerDuty)
- [ ] Implement rate limiting per user
- [ ] Add authentication/authorization
- [ ] Implement payment gateway integration
- [ ] Add WebSocket for real-time updates
- [ ] Implement horizontal scaling
- [ ] Add database backups
- [ ] Implement circuit breakers

---

## 🤝 Contributing

This is a competition project. See inline code comments for architecture decisions and trade-offs.

---

## 📄 License

MIT

---

## 👨‍💻 Author

Built for a technical competition to demonstrate:
- Clean architecture
- Concurrency safety
- Money handling best practices
- Production-minded engineering

**Built with ❤️ using Node.js, TypeScript, MongoDB, and Redis.**
