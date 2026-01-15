import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';

// Custom metrics
const bidSuccesses = new Counter('bid_successes');
const bidFailures = new Counter('bid_failures');
const bidLatency = new Trend('bid_latency');

// Test configuration
export const options = {
    stages: [
        { duration: '30s', target: 10 },  // Ramp up to 10 users
        { duration: '1m', target: 50 },   // Ramp up to 50 users
        { duration: '2m', target: 50 },   // Stay at 50 users
        { duration: '30s', target: 0 },   // Ramp down
    ],
    thresholds: {
        http_req_duration: ['p(95)<2000'], // 95% of requests should be below 2s
        bid_successes: ['count>100'],       // At least 100 successful bids
        bid_failures: ['count<50'],         // Less than 50 failed bids
    },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

// Test auction ID (should exist)
const AUCTION_ID = __ENV.AUCTION_ID || 'test-auction-1';

export default function () {
    const userId = `user-${__VU}-${__ITER}`; // Unique user per iteration

    // 1. Create user with initial balance
    const createUserPayload = JSON.stringify({
        userId,
        username: `User ${userId}`,
        initialBalanceCents: 100000, // $1000
    });

    http.post(`${BASE_URL}/api/users`, createUserPayload, {
        headers: { 'Content-Type': 'application/json' },
    });

    sleep(0.1);

    // 2. Get auction details
    const auctionRes = http.get(`${BASE_URL}/api/auctions/${AUCTION_ID}`);

    check(auctionRes, {
        'auction loaded': (r) => r.status === 200,
    });

    if (auctionRes.status !== 200) {
        bidFailures.add(1);
        return;
    }

    const auction = JSON.parse(auctionRes.body).data;

    // Calculate bid amount (current highest + random increment)
    const increment = Math.floor(Math.random() * 100) + 10; // $0.10 to $1.00
    const bidAmount = auction.currentHighestBidCents + increment;

    sleep(0.5);

    // 3. Place bid
    const bidPayload = JSON.stringify({
        userId,
        amountCents: bidAmount,
    });

    const idempotencyKey = `${userId}-${Date.now()}-${Math.random()}`;

    const start = Date.now();
    const bidRes = http.post(
        `${BASE_URL}/api/auctions/${AUCTION_ID}/bids`,
        bidPayload,
        {
            headers: {
                'Content-Type': 'application/json',
                'Idempotency-Key': idempotencyKey,
            },
        }
    );
    const duration = Date.now() - start;

    bidLatency.add(duration);

    const bidSuccess = check(bidRes, {
        'bid placed': (r) => r.status === 201,
        'bid failed with conflict': (r) => r.status === 409,
        'bid failed with insufficient balance': (r) => r.status === 402,
    });

    if (bidRes.status === 201) {
        bidSuccesses.add(1);
        console.log(`✅ User ${userId} placed bid of $${(bidAmount / 100).toFixed(2)}`);
    } else {
        bidFailures.add(1);
        console.log(`❌ User ${userId} failed to place bid: ${bidRes.status} - ${bidRes.body}`);
    }

    sleep(1);
}

export function handleSummary(data) {
    return {
        'stdout': JSON.stringify(data, null, 2),
    };
}
