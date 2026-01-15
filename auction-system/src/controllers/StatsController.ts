import { Request, Response, NextFunction } from 'express';
import { StatsService } from '../services/StatsService';

const statsService = new StatsService();

export class StatsController {
    async getGlobalStats(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const stats = await statsService.getGlobalStats();
            console.log('📊 Stats requested:', JSON.stringify(stats));
            res.json({ success: true, data: stats });
        } catch (error) {
            next(error);
        }
    }

    async getLeaderboard(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const leaderboard = await statsService.getLeaderboard();
            res.json({ success: true, data: leaderboard });
        } catch (error) {
            next(error);
        }
    }
}
