import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AuctionService, CreateAuctionParams } from '../services/AuctionService';

const auctionService = new AuctionService();

// Validation schemas
export const createAuctionSchema = z.object({
    title: z.string().min(1).max(200),
    description: z.string().min(1).max(2000),
    giftMetadata: z.object({
        type: z.string(),
        imageUrl: z.string().url(),
        attributes: z.record(z.any()).optional(),
    }),
    startTime: z.string().datetime().transform(str => new Date(str)),
    durationMinutes: z.number().min(1).max(10080), // Max 1 week
    reservePriceCents: z.number().min(0),
    antiSnipingSeconds: z.number().min(10).max(300).optional(),
    maxExtensions: z.number().min(0).max(50).optional(),
});

export const listAuctionsSchema = z.object({
    status: z.enum(['scheduled', 'active', 'finished']).optional(),
    page: z.string().transform(Number).optional(),
    limit: z.string().transform(Number).optional(),
});

export class AuctionController {
    /**
     * POST /api/auctions
     * Create new auction
     */
    async createAuction(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const params: CreateAuctionParams = req.body;
            const auction = await auctionService.createAuction(params);

            res.status(201).json({
                success: true,
                data: auction,
            });
        } catch (error) {
            next(error);
        }
    }

    /**
     * GET /api/auctions/:auctionId
     * Get auction details
     */
    async getAuction(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const { auctionId } = req.params;
            const auction = await auctionService.getAuction(auctionId);

            res.json({
                success: true,
                data: auction,
            });
        } catch (error) {
            next(error);
        }
    }

    /**
     * GET /api/auctions
     * List auctions with filters
     */
    async listAuctions(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const { status, page, limit } = req.query;

            const result = await auctionService.listAuctions(
                status as any,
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
     * GET /api/auctions/:auctionId/debug
     * Get raw internal state
     */
    async getDebugInfo(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const { auctionId } = req.params;
            const auction = await auctionService.getAuction(auctionId);

            // In a real system, you might fetch lock status from Redis here
            // For now, returning the full document including internal fields 'version' and 'stats'

            res.json({
                success: true,
                data: {
                    auction,
                    serverTime: new Date(),
                    // Add other internal state here if needed
                },
            });
        } catch (error) {
            next(error);
        }
    }
}
