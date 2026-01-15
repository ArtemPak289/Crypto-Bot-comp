import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { connectDatabase } from './config/database';
import { getRedisClient } from './config/redis';
import { config } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import { idempotencyMiddleware } from './middleware/idempotency';
import { validateBody, validateQuery } from './middleware/validation';
import { AuctionController, createAuctionSchema, listAuctionsSchema } from './controllers/AuctionController';
import { BidController, placeBidSchema } from './controllers/BidController';
import { BalanceController, addFundsSchema } from './controllers/BalanceController';
import { SystemController } from './controllers/SystemController';
import { StatsController } from './controllers/StatsController';
import { AuctionFinalizerJob } from './jobs/auctionFinalizer';

const app = express();

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(idempotencyMiddleware);

// Rate limiting
const limiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 100, // limit each IP to 100 requests per windowMs
});
app.use('/api/', limiter);

// Static files (frontend)
app.use(express.static('public'));

// Controllers
const auctionController = new AuctionController();
const bidController = new BidController();
const balanceController = new BalanceController();
const systemController = new SystemController();
const statsController = new StatsController();

// Health check
app.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// System routes
app.get('/api/system/time', (req, res) => systemController.getTime(req, res));

// Auction routes
app.post('/api/auctions', validateBody(createAuctionSchema), (req, res, next) =>
    auctionController.createAuction(req, res, next)
);
app.get('/api/auctions/:auctionId/debug', (req, res, next) =>
    auctionController.getDebugInfo(req, res, next)
);
app.get('/api/auctions/:auctionId', (req, res, next) =>
    auctionController.getAuction(req, res, next)
);
app.get('/api/auctions', validateQuery(listAuctionsSchema), (req, res, next) =>
    auctionController.listAuctions(req, res, next)
);

// Bid routes
app.post('/api/auctions/:auctionId/bids', validateBody(placeBidSchema), (req, res, next) =>
    bidController.placeBid(req, res, next)
);
app.get('/api/auctions/:auctionId/bids', (req, res, next) =>
    bidController.getBidHistory(req, res, next)
);
app.get('/api/users/:userId/bids', (req, res, next) =>
    bidController.getUserBids(req, res, next)
);

// Balance/User routes
app.get('/api/users/:userId/balance', (req, res, next) =>
    balanceController.getBalance(req, res, next)
);
app.post('/api/users/:userId/balance/add', validateBody(addFundsSchema), (req, res, next) =>
    balanceController.addFunds(req, res, next)
);
app.post('/api/users', (req, res, next) =>
    balanceController.createUser(req, res, next)
);
app.get('/api/users/:userId', (req, res, next) =>
    balanceController.getUser(req, res, next)
);

// Stats Routes
app.get('/api/stats/global', statsController.getGlobalStats.bind(statsController));
app.get('/api/stats/leaderboard', statsController.getLeaderboard.bind(statsController));

// Error handler (must be last)
app.use(errorHandler);

// Start server
async function startServer() {
    try {
        // Connect to databases
        await connectDatabase();
        getRedisClient(); // Initialize Redis connection

        // Start background job for auction finalization
        const finalizerJob = new AuctionFinalizerJob();
        finalizerJob.start(30); // Run every 30 seconds

        // Graceful shutdown
        process.on('SIGTERM', () => {
            console.log('SIGTERM received, shutting down gracefully');
            finalizerJob.stop();
            process.exit(0);
        });

        process.on('SIGINT', () => {
            console.log('SIGINT received, shutting down gracefully');
            finalizerJob.stop();
            process.exit(0);
        });

        // Start Express server
        app.listen(config.port, () => {
            console.log(`
╔════════════════════════════════════════════════════════════╗
║                                                            ║
║   🎁 Telegram Gift Auction System                         ║
║                                                            ║
║   Server running on: http://localhost:${config.port}            ║
║   Environment: ${config.nodeEnv}                               ║
║                                                            ║
╚════════════════════════════════════════════════════════════╝
      `);
        });
    } catch (error) {
        console.error('Failed to start server:', error);
        process.exit(1);
    }
}

// Start if run directly
if (require.main === module) {
    startServer();
}

export default app;
