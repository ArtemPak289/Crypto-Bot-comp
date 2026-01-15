import { Request, Response } from 'express';

export class SystemController {
    /**
     * GET /api/system/time
     * Get current server time for clock synchronization
     */
    getTime(_req: Request, res: Response): void {
        const now = new Date();
        res.json({
            success: true,
            data: {
                iso: now.toISOString(),
                timestamp: now.getTime(),
            },
        });
    }
}
