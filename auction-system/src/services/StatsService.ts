import { Auction } from '../models/Auction';
import { Bid } from '../models/Bid';

export class StatsService {
    // 1. Global System Stats
    async getGlobalStats() {
        const stats = await Auction.aggregate([
            {
                $group: {
                    _id: null,
                    totalVolumeCents: { $sum: "$stats.totalVolumeCents" },
                    totalBids: { $sum: "$stats.totalBids" },
                    activeAuctions: {
                        $sum: { $cond: [{ $eq: ["$status", "active"] }, 1, 0] }
                    },
                    completedAuctions: {
                        $sum: { $cond: [{ $eq: ["$status", "finished"] }, 1, 0] }
                    }
                }
            }
        ]);

        return stats[0] || {
            totalVolumeCents: 0,
            totalBids: 0,
            activeAuctions: 0,
            completedAuctions: 0
        };
    }

    // 2. User Leaderboard (Top Spenders)
    async getLeaderboard() {
        return await Bid.aggregate([
            { $match: { isWinning: true, status: "won" } },
            {
                $group: {
                    _id: "$userId",
                    totalSpent: { $sum: "$amountCents" },
                    wins: { $sum: 1 }
                }
            },
            { $sort: { totalSpent: -1 } },
            { $limit: 10 },
            {
                $lookup: {
                    from: "users",
                    localField: "_id",
                    foreignField: "userId",
                    as: "userInfo"
                }
            },
            {
                $project: {
                    userId: "$_id",
                    totalSpent: 1,
                    wins: 1,
                    username: { $arrayElemAt: ["$userInfo.username", 0] }
                }
            }
        ]);
    }

    // 3. Real-time Throughput (Bids per minute)
    // This uses the timestamps of bids from the last hour
    async getBidsPerMinute() {
        const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
        return await Bid.aggregate([
            { $match: { timestamp: { $gte: oneHourAgo } } },
            {
                $group: {
                    _id: {
                        year: { $year: "$timestamp" },
                        month: { $month: "$timestamp" },
                        day: { $dayOfMonth: "$timestamp" },
                        hour: { $hour: "$timestamp" },
                        minute: { $minute: "$timestamp" }
                    },
                    count: { $sum: 1 }
                }
            },
            { $sort: { "_id.year": 1, "_id.month": 1, "_id.day": 1, "_id.hour": 1, "_id.minute": 1 } }
        ]);
    }
}
