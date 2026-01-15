import Redis from 'ioredis';
import Redlock from 'redlock';
import { config } from './env';

let redisClient: Redis | null = null;
let redlock: Redlock | null = null;

export function getRedisClient(): Redis {
    if (!redisClient) {
        redisClient = new Redis({
            host: config.redis.host,
            port: config.redis.port,
            retryStrategy: (times) => {
                const delay = Math.min(times * 50, 2000);
                return delay;
            },
        });

        redisClient.on('connect', () => {
            console.log('✅ Redis connected successfully');
        });

        redisClient.on('error', (err) => {
            console.error('❌ Redis connection error:', err);
        });
    }

    return redisClient;
}

export function getRedlock(): Redlock {
    if (!redlock) {
        const client = getRedisClient();
        redlock = new Redlock([client], {
            retryCount: config.lock.retryCount,
            retryDelay: config.lock.retryDelayMs,
            retryJitter: 50,
            automaticExtensionThreshold: 500,
        });

        redlock.on('error', (err) => {
            console.error('❌ Redlock error:', err);
        });
    }

    return redlock;
}

export async function disconnectRedis(): Promise<void> {
    if (redisClient) {
        await redisClient.quit();
        console.log('Redis disconnected');
    }
}
