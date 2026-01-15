import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { BalanceService } from '../services/BalanceService';
import { User } from '../models/User';

const balanceService = new BalanceService();

// Validation schemas
export const addFundsSchema = z.object({
    amountCents: z.number().int().positive(),
});

export class BalanceController {
    /**
     * GET /api/users/:userId/balance
     * Get user balance
     */
    async getBalance(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const { userId } = req.params;
            const balance = await balanceService.getBalance(userId);

            res.json({
                success: true,
                data: balance,
            });
        } catch (error) {
            next(error);
        }
    }

    /**
     * POST /api/users/:userId/balance/add
     * Add funds to user balance (for testing/demo)
     */
    async addFunds(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const { userId } = req.params;
            const { amountCents } = req.body;

            const user = await balanceService.addFunds(userId, amountCents);

            res.json({
                success: true,
                data: {
                    userId: user.userId,
                    balanceCents: user.balanceCents,
                    reservedCents: user.reservedCents,
                    availableCents: user.balanceCents - user.reservedCents,
                },
            });
        } catch (error) {
            next(error);
        }
    }

    /**
     * POST /api/users
     * Create a new user (for testing/demo)
     */
    async createUser(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const { userId, username, initialBalanceCents = 0 } = req.body;

            const user = await User.create({
                userId,
                username,
                balanceCents: initialBalanceCents,
                reservedCents: 0,
            });

            res.status(201).json({
                success: true,
                data: user,
            });
        } catch (error) {
            next(error);
        }
    }

    /**
     * GET /api/users/:userId
     * Get user details
     */
    async getUser(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const { userId } = req.params;
            const user = await User.findOne({ userId });

            if (!user) {
                res.status(404).json({
                    success: false,
                    error: { message: 'User not found' },
                });
                return;
            }

            res.json({
                success: true,
                data: {
                    userId: user.userId,
                    username: user.username,
                    balanceCents: user.balanceCents,
                    reservedCents: user.reservedCents,
                    availableCents: user.balanceCents - user.reservedCents,
                },
            });
        } catch (error) {
            next(error);
        }
    }
}
