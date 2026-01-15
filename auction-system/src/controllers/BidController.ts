import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { BiddingService } from '../services/BiddingService';

const biddingService = new BiddingService();

// Validation schemas
export const placeBidSchema = z.object({
    userId: z.string().min(1),
    amountCents: z.number().int().positive(),
    clientTimestamp: z.string().datetime().optional(),
});

export class BidController {
    /**
     * POST /api/auctions/:auctionId/bids
     * Place a bid
     */
    async placeBid(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const { auctionId } = req.params;
            const { userId, amountCents, clientTimestamp } = req.body;
            const idempotencyKey = (req as any).idempotencyKey;

            const result = await biddingService.placeBid({
                auctionId,
                userId,
                amountCents,
                idempotencyKey,
                clientTimestamp: clientTimestamp ? new Date(clientTimestamp) : undefined,
            });

            res.status(201).json({
                success: true,
                data: {
                    bid: result.bid,
                    auctionExtended: result.auctionExtended,
                    newEndTime: result.newEndTime,
                },
            });
        } catch (error) {
            next(error);
        }
    }

    /**
     * GET /api/auctions/:auctionId/bids
     * Get bid history for an auction
     */
    async getBidHistory(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const { auctionId } = req.params;
            const { page, limit } = req.query;

            const result = await biddingService.getBidHistory(
                auctionId,
                page ? Number(page) : undefined,
                limit ? Number(limit) : undefined
            );

            res.json({
                success: true,
                data: result,
            });
        } catch (error) {
            next(error);
        }
    }

    /**
     * GET /api/users/:userId/bids
     * Get user's bid history
     */
    async getUserBids(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const { userId } = req.params;
            const { page, limit } = req.query;

            const result = await biddingService.getUserBids(
                userId,
                page ? Number(page) : undefined,
                limit ? Number(limit) : undefined
            );

            res.json({
                success: true,
                data: result,
            });
        } catch (error) {
            next(error);
        }
    }
}
