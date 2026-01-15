import dotenv from 'dotenv';

dotenv.config();

export const config = {
    port: parseInt(process.env.PORT || '3000', 10),
    nodeEnv: process.env.NODE_ENV || 'development',

    mongodb: {
        uri: process.env.MONGODB_URI || 'mongodb://localhost:27017/auction_db',
    },

    redis: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379', 10),
    },

    auction: {
        antiSnipingSeconds: parseInt(process.env.ANTI_SNIPING_SECONDS || '60', 10),
        maxExtensions: parseInt(process.env.MAX_EXTENSIONS || '10', 10),
    },

    lock: {
        ttlMs: parseInt(process.env.LOCK_TTL_MS || '5000', 10),
        retryCount: parseInt(process.env.LOCK_RETRY_COUNT || '3', 10),
        retryDelayMs: parseInt(process.env.LOCK_RETRY_DELAY_MS || '100', 10),
    },
};
