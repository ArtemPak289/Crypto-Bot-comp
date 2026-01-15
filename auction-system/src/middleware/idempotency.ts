import { Request, Response, NextFunction } from 'express';

/**
 * Extract idempotency key from request header
 * Store it in req for use in controllers
 */
export function idempotencyMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
): void {
    const idempotencyKey = req.headers['idempotency-key'] as string | undefined;

    // Store in request object for access in controllers
    (req as any).idempotencyKey = idempotencyKey;

    next();
}
