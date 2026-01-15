import axios from 'axios';

// Create axios instance with timeout
export const api = axios.create({
    baseURL: '/api',
    timeout: 10000,
});

// Response interceptor for better error handling
api.interceptors.response.use(
    (response) => response.data,
    (error) => {
        // Extract error message from API response format
        const message = error.response?.data?.error?.message || error.message;
        return Promise.reject(new Error(message));
    }
);

export const auctionApi = {
    list: async (status?: string) => {
        const res = await api.get('/auctions', { params: { status } }) as any;
        return res.data.auctions;
    },
    get: async (id: string) => {
        const res = await api.get(`/auctions/${id}`) as any;
        return res.data;
    },
    getDebug: async (id: string) => {
        const res = await api.get(`/auctions/${id}/debug`) as any;
        return res.data;
    },
    getBids: async (id: string) => {
        const res = await api.get(`/auctions/${id}/bids`) as any;
        return res.data.bids;
    },
    placeBid: async (auctionId: string, userId: string, amountCents: number) => {
        // Generate idempotency key
        const idempotencyKey = crypto.randomUUID();

        // Capture client timestamp for drift calculation
        const clientTimestamp = new Date().toISOString();

        const res = await api.post(
            `/auctions/${auctionId}/bids`,
            { userId, amountCents, clientTimestamp },
            { headers: { 'Idempotency-Key': idempotencyKey } }
        ) as any;
        return res.data;
    },
};

export const userApi = {
    getBalance: async (userId: string) => {
        const res = await api.get(`/users/${userId}/balance`) as any;
        return res.data;
    },
    addFunds: async (userId: string, amountCents: number) => {
        const res = await api.post(`/users/${userId}/balance/add`, { amountCents }) as any;
        return res.data;
    }
};

export const systemApi = {
    getTime: async () => {
        const start = performance.now();
        const res = await api.get('/system/time') as any;
        const end = performance.now();
        // Backend returns { data: { iso, timestamp } }
        return {
            serverTime: res.data,
            latency: Math.round(end - start)
        };
    }
};

export const statsApi = {
    getGlobal: async () => {
        const res = await api.get('/stats/global') as any;
        return res.data;
    },
    getLeaderboard: async () => {
        const res = await api.get('/stats/leaderboard') as any;
        return res.data;
    }
};
