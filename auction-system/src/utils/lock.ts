import { getRedlock } from '../config/redis';
import { config } from '../config/env';
import { InternalServerError } from './errors';

export async function withLock<T>(
    lockKey: string,
    callback: () => Promise<T>
): Promise<T> {
    const redlock = getRedlock();
    const lock = await redlock.acquire([lockKey], config.lock.ttlMs);

    try {
        return await callback();
    } finally {
        await lock.release();
    }
}

export async function tryWithLock<T>(
    lockKey: string,
    callback: () => Promise<T>,
    timeoutMs: number = config.lock.ttlMs
): Promise<T> {
    try {
        return await withLock(lockKey, callback);
    } catch (error) {
        if (error instanceof Error && error.message.includes('lock')) {
            throw new InternalServerError('Could not acquire lock, please try again');
        }
        throw error;
    }
}
