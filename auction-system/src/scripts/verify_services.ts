import { connectDatabase, disconnectDatabase } from '../config/database';
import { StatsService } from '../services/StatsService';
import { AuctionController } from '../controllers/AuctionController';

async function verifyServices() {
    try {
        await connectDatabase();

        console.log('--- Testing StatsService ---');
        const statsService = new StatsService();
        const globalStats = await statsService.getGlobalStats();
        console.log('Global StatsResult:', JSON.stringify(globalStats, null, 2));

        console.log('\n--- Testing Auction Query ---');
        // Simulate what the controller does
        const { Auction } = require('../models/Auction');
        const allAuctions = await Auction.find({}).sort({ createdAt: -1 });
        console.log(`Direct Find (all): found ${allAuctions.length} auctions`);

        const activeAuctions = await Auction.find({ status: 'active' });
        console.log(`Direct Find (active): found ${activeAuctions.length} auctions`);

    } catch (e) {
        console.error(e);
    } finally {
        await disconnectDatabase();
    }
}

verifyServices();
