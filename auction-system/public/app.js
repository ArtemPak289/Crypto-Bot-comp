// API client for Auction System
const API_BASE = '/api';

/**
 * Generic API call wrapper
 */
async function apiCall(endpoint, method = 'GET', body = null, headers = {}) {
    const options = {
        method,
        headers: {
            'Content-Type': 'application/json',
            ...headers,
        },
    };

    if (body) {
        options.body = JSON.stringify(body);
    }

    const response = await fetch(`${API_BASE}${endpoint}`, options);
    const data = await response.json();

    if (!response.ok || !data.success) {
        throw new Error(data.error?.message || 'API request failed');
    }

    return data.data;
}

/**
 * Generate UUID for idempotency
 */
function generateIdempotencyKey() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
        const r = Math.random() * 16 | 0;
        const v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
}

// ============ User/Balance API ============

/**
 * Get user balance
 */
async function getBalance(userId) {
    return await apiCall(`/users/${userId}/balance`);
}

/**
 * Add funds to user balance
 */
async function addBalance(userId, amountCents) {
    return await apiCall(`/users/${userId}/balance/add`, 'POST', { amountCents });
}

/**
 * Create user
 */
async function createUser(userId, username, initialBalanceCents = 0) {
    return await apiCall('/users', 'POST', { userId, username, initialBalanceCents });
}

/**
 * Get user details
 */
async function getUser(userId) {
    return await apiCall(`/users/${userId}`);
}

// ============ Auction API ============

/**
 * List auctions
 */
async function listAuctions(status = null, page = 1, limit = 20) {
    let endpoint = `/auctions?page=${page}&limit=${limit}`;
    if (status) {
        endpoint += `&status=${status}`;
    }
    return await apiCall(endpoint);
}

/**
 * Get auction details
 */
async function getAuction(auctionId) {
    return await apiCall(`/auctions/${auctionId}`);
}

/**
 * Create auction
 */
async function createAuction(params) {
    return await apiCall('/auctions', 'POST', params);
}

// ============ Bid API ============

/**
 * Place bid on auction
 */
async function placeBidOnAuction(auctionId, userId, amountCents) {
    const idempotencyKey = generateIdempotencyKey();

    return await apiCall(
        `/auctions/${auctionId}/bids`,
        'POST',
        { userId, amountCents },
        { 'Idempotency-Key': idempotencyKey }
    );
}

/**
 * Get bid history for auction
 */
async function getBidHistory(auctionId, page = 1, limit = 50) {
    return await apiCall(`/auctions/${auctionId}/bids?page=${page}&limit=${limit}`);
}

/**
 * Get user's bid history
 */
async function getUserBids(userId, page = 1, limit = 20) {
    return await apiCall(`/users/${userId}/bids?page=${page}&limit=${limit}`);
}
