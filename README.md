# Distributed Telegram-Style Gift Auction — Go Microservices

A highly concurrent, distributed microservices implementation of the Telegram Gift Auction system. This architecture showcases modern Go engineering patterns, including background schedulers, service-to-service transaction orchestration, secure API token authentication, and containerized Docker environments.

---

## 🏗️ Architecture & Component Design

The system is structured as two decoupled microservices that communicate over secure internal REST interfaces and interact with a shared MongoDB replica set cluster.

```mermaid
flowchart TD
    subgraph Clients
        U_Client[User API Client]
        A_Client[Admin API Client]
    end

    subgraph Service Layer
        subgraph auctionsvc [auctionsvc: Port 8080]
            AuctionController[Auction Controller]
            BidController[Bid Controller]
            Scheduler[Background Scheduler / Go Loop]
        end

        subgraph usersvc [usersvc: Port 8081]
            UserController[User Controller]
            WalletController[Internal Wallet Controller]
        end
    end

    subgraph Storage
        MongoDB[(MongoDB Replica Set)]
    end

    %% Client Queries
    U_Client -->|Bids & Queries| auctionsvc
    A_Client -->|Manage Auctions| auctionsvc
    U_Client -->|Register & Balance| usersvc

    %% Service to Service Communication
    auctionsvc -->|Wallet lock/consume/unlock HTTP| WalletController

    %% DB Connections
    auctionsvc ==>|Mgo Transactions| MongoDB
    usersvc ==>|Mgo Transactions| MongoDB
```

---

## 🛠️ Microservices Breakdown

### 1. `usersvc` (User & Wallet Management)
- **Port**: `8081`
- **Responsibilities**:
  - Handles user creation, role assignment (e.g., admin), and profile queries.
  - Generates bearer tokens (API keys) for authenticated user calls.
  - Operates as the **Single Source of Truth** for balances.
  - Provides internal transactional wallet locking/unlocking and spending capabilities.
- **Internal Security**: Restricts access to wallet mutation interfaces through `X-Internal-Token` validation.

### 2. `auctionsvc` (Auctions, Bidding & Scheduling)
- **Port**: `8080`
- **Responsibilities**:
  - Creates, starts, and lists multi-round auctions.
  - Validates user sessions via communication with `usersvc`.
  - Places bids, raises existing bids, and computes deterministic winning floors.
  - Runs a background scheduler (goroutine tick loop) that automatically transitions auctions from scheduled $\rightarrow$ running $\rightarrow$ closed, updates rounds, and distributes gifts.
  - Implements **Anti-Sniping Protection**: extends rounds dynamically if a bid lands within the final configurable window.

---

## ⚡ Concurrency & Transaction Safeguards

### Go Concurrency Model
The `auctionsvc` background scheduler operates using Go's concurrent `time.Ticker` channel selector pattern. It periodically queries active auctions, closes rounds, and mints awards without blocking API request threads:

```go
func (s *Scheduler) Start(ctx context.Context) {
    ticker := time.NewTicker(s.interval)
    defer ticker.Stop()

    for {
        select {
        case <-ctx.Done():
            return
        case <-ticker.C:
            s.processActiveAuctions(ctx)
        }
    }
}
```

### Distributed Transaction Orchestration
All critical operations (like placing/raising a bid or closing a round) employ MongoDB multi-document transactions to ensure atomicity. When a user bids, the following sequence occurs:
1. `auctionsvc` initiates a session transaction.
2. It calls `usersvc` `/internal/wallet/lock` to verify and lock the bid amount (subtracting from `balance` and adding to `lockedBalance`).
3. If successful, it writes the bid document.
4. If steps succeed, transaction commits; if any step fails (e.g. insufficient funds or a higher bid received first), all changes are safely aborted and funds unlocked.

---

## 🔑 Secure Authentication Model
- **User Authentication**: Client calls include `Authorization: Bearer <user_api_key>`. `auctionsvc` makes an internal gRPC/HTTP query to `usersvc/auth/validate` to resolve user context.
- **Service-to-Service Authorization**: Internal wallet operations require headers containing `X-Internal-Token: <internal_secret>`.
- **Administrative Endpoints**: System actions (creating auctions, forcing starts) require headers containing `X-Admin-Token: <admin_secret>`.

---

## 📁 API Endpoints Map

### Users Service (`usersvc` - Port 8081)
| Endpoint | Method | Auth | Description |
| :--- | :--- | :--- | :--- |
| `/users` | `POST` | Public / Admin | Create user account. Returns API token. |
| `/auth/validate` | `POST` | Public | Validate Bearer token and return user metadata. |
| `/users/:id/deposit` | `POST` | Self / Admin | Fund user balance. |
| `/users/:id/portfolio` | `GET` | Self / Admin | Return user balance, active bids, and wins list. |
| `/internal/wallet/lock` | `POST` | `X-Internal-Token` | Lock funds from balance. |
| `/internal/wallet/unlock` | `POST` | `X-Internal-Token` | Release locked funds. |
| `/internal/wallet/consume` | `POST` | `X-Internal-Token` | Deduct locked funds permanently (win). |

### Auctions Service (`auctionsvc` - Port 8080)
| Endpoint | Method | Auth | Description |
| :--- | :--- | :--- | :--- |
| `/auctions` | `GET` | Public | List all scheduled, running, and ended auctions. |
| `/auctions` | `POST` | Admin | Create a new multi-round auction parameters. |
| `/auctions/:id` | `GET` | Public | Fetch auction detail and active bids ranking. |
| `/auctions/:id/start` | `POST` | Admin | Manually initiate a scheduled auction. |
| `/auctions/:id/bids` | `POST` | Bearer Token | Place or raise a bid on an active auction. |
| `/auctions/:id/events` | `GET` | Public | Retrieve real-time activity event logs. |

---

## 🐳 Quick Start (Docker Compose)

The entire microservice mesh (with MongoDB single-node replica set) is configured to build and boot concurrently.

### Prerequisites
- Docker & Docker Compose installed.

### Execution
1. Clone and navigate to the Go project directory:
   ```bash
   cd auction-system-go
   ```
2. Build and run the containers:
   ```bash
   docker-compose up --build
   ```
3. The services will initialize:
   - `auctionsvc` API listening at `http://localhost:8080`
   - `usersvc` API listening at `http://localhost:8081`
   - MongoDB replica set listening at `mongodb://localhost:27017`

### Environment Configuration
Adjust variables inside `docker-compose.yml` to tune scheduler polling intervals and custom secrets:
- `SCHEDULER_INTERVAL_MS`: polling frequency (default `2000ms`).
- `INTERNAL_TOKEN`: shared secret for inter-service wallet calls.
- `ADMIN_TOKEN`: token required for administrative API operations.
