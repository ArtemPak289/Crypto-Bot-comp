## Telegram-style Gift Auctions — Go Microservices

This directory rewrites the auction system as Go microservices:
- `services/usersvc`: users, roles, API keys, balances/locked funds, portfolio.
- `services/auctionsvc`: auctions, rounds, bids, anti-sniping, event feed, scheduler.
- Shared utilities in `pkg/shared`.

### Quick start (Docker)
```
cd "auction-system(golang version)"
docker-compose up --build
```
Services:
- usersvc: http://localhost:8081
- auctionsvc: http://localhost:8080
- Mongo (replica set): mongodb://localhost:27017/?replicaSet=rs0

Default secrets (change for real use):
- INTERNAL_TOKEN=secret-internal (service-to-service wallet ops)
- ADMIN_TOKEN=changeme-admin (admin-only actions)

### API highlights
**usersvc**
- `POST /users` `{username, role?, initialBalance?}` (role=admin requires `X-Admin-Token`)
- `POST /auth/validate` (Bearer token) -> user context
- `POST /users/{id}/deposit` (auth: self/admin)
- `GET /users/{id}/portfolio` (auth: self/admin)
- Internal (requires `X-Internal-Token`): `/internal/wallet/lock|unlock|consume`, `/internal/users/{id}`

**auctionsvc**
- `GET /auctions` list; `GET /auctions/{id}` detail + active bids
- `POST /auctions` (admin) create auction
- `POST /auctions/{id}/start` (admin) force start
- `POST /auctions/{id}/bids` (Bearer user) `{amount, bidId?}` bid/raise
- `GET /auctions/{id}/events` event feed (also `/events?auctionId=...`)
- Scheduler auto-starts due auctions and closes rounds; anti-sniping window/extension supported.

Auth model:
- Each user has an API key (returned on create). Clients send `Authorization: Bearer <apiKey>`.
- Admin-only endpoints require admin role (validated via usersvc) and optionally `ADMIN_TOKEN` in env.
- Service-to-service wallet calls require `X-Internal-Token`.

### Local development (without Docker)
1) Start Mongo in replica-set mode:
   ```
   mongod --replSet rs0 --dbpath /tmp/mongo-rs
   mongosh --eval "rs.initiate({_id:'rs0',members:[{_id:0,host:'localhost:27017'}]})"
   ```
2) Usersvc:
   ```
   cd services/usersvc
   MONGO_URI=mongodb://localhost:27017 MONGO_DB=usersvc go run .
   ```
3) Auctionsvc:
   ```
   cd services/auctionsvc
   MONGO_URI=mongodb://localhost:27017 MONGO_DB=auctionsvc USERSVC_URL=http://localhost:8081 INTERNAL_TOKEN=secret-internal go run .
   ```

### Notes
- Money values are stored as integer cents to avoid float issues.
- Auctions enforce anti-sniping by extending the round when bids land inside the window.
- Event feed is stored per auction for UI/activity streams.
- Scheduler interval configurable via `SCHEDULER_INTERVAL_MS`.
