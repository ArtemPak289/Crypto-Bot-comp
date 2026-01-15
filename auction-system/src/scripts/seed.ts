import { connectDatabase, disconnectDatabase } from '../config/database';
import { getRedisClient, disconnectRedis } from '../config/redis';
import { Auction } from '../models/Auction';
import { User, IUser } from '../models/User';
import { Bid } from '../models/Bid';
import { v4 as uuidv4 } from 'uuid';

async function seed() {
    try {
        await connectDatabase();
        // Redis connects automatically on getRedisClient()
        const redis = getRedisClient();

        console.log('🗑️  Clearing existing data...');
        await Auction.deleteMany({});
        await User.deleteMany({});
        await Bid.deleteMany({});

        // Clear Redis sequences
        const keys = await redis.keys('sequence:auction:*');
        if (keys.length > 0) {
            await redis.del(keys);
        }

        console.log('👥 Creating users...');
        const users: IUser[] = [];
        const userNames = ['alice_crypto', 'bob_nft', 'charlie_degen', 'dave_hodl', 'eve_sniper'];

        for (const name of userNames) {
            const user = await User.create({
                userId: name,
                username: name,
                balanceCents: 1000000, // $10,000
                availableCents: 1000000,
                reservedCents: 0,
            });
            users.push(user);
        }
        console.log(`✅ Created ${users.length} test users`);

        console.log('🎁 Creating auctions...');
        const now = new Date();
        const auctions = [
            {
                title: 'Premium Telegram Sticker Pack',
                description: 'Ultra-rare animated sticker pack designed by top emoji artists.',
                imageUrl: 'https://placehold.co/600x400/linear-gradient(135deg,%20#f093fb%200%,%20#f5576c%20100%)/white?text=Stickers',
                status: 'active',
                durationMinutes: 60, // Ends in 1 hour
            },
            {
                title: 'Legendary NFT Game Item',
                description: 'One-of-a-kind legendary weapon NFT for popular blockchain game.',
                imageUrl: 'https://placehold.co/600x400/1e293b/white?text=NFT+Item',
                status: 'active',
                durationMinutes: 5, // Ends soon (high signal!)
            },
            {
                title: 'VIP Group Access Pass',
                description: 'Lifetime access to exclusive alpha trading group.',
                imageUrl: 'https://placehold.co/600x400/4f46e5/white?text=VIP+Pass',
                status: 'scheduled',
                durationMinutes: 120,
            },
            {
                title: 'Ultra Rare Collectible Avatar',
                description: 'First edition avatar from exclusive metaverse collection.',
                imageUrl: 'https://placehold.co/600x400/059669/white?text=Avatar',
                status: 'finished',
                durationMinutes: -120, // Ended
            }
        ];

        for (const tmpl of auctions) {
            const auctionId = uuidv4();
            const startTime = tmpl.status === 'scheduled'
                ? new Date(now.getTime() + 3600000) // Starts in 1h
                : new Date(now.getTime() - 100000); // Started recently

            const endTime = tmpl.status === 'finished'
                ? new Date(now.getTime() - 3600000) // Ended 1h ago
                : new Date(now.getTime() + tmpl.durationMinutes * 60000);

            let currentHighestBidCents = 0;
            let currentWinnerId = null;
            let totalBids = 0;
            let totalVolumeCents = 0;
            let extensionCount = 0;

            // Generate bids for active/finished auctions
            if (tmpl.status !== 'scheduled') {
                const numBids = Math.floor(Math.random() * 15) + 5; // 5-20 bids
                let bidTime = startTime;
                let currentBid = 1000; // Start at $10

                for (let i = 0; i < numBids; i++) {
                    const bidder = users[Math.floor(Math.random() * users.length)];
                    const amount = currentBid + Math.floor(Math.random() * 500) + 100; // Increment by $1-$6

                    // Advance time
                    bidTime = new Date(bidTime.getTime() + Math.random() * 60000);
                    if (bidTime > endTime && tmpl.status === 'active') break;

                    // Sequence
                    const sequenceNumber = await redis.incr(`sequence:auction:${auctionId}`);

                    // Create Bid
                    await Bid.create({
                        bidId: uuidv4(),
                        auctionId,
                        userId: bidder.userId,
                        amountCents: amount,
                        timestamp: bidTime,
                        status: i === numBids - 1 && tmpl.status === 'finished' ? 'won' : 'outbid',
                        isWinning: i === numBids - 1, // Only last one is winning if active/finished
                        transactionId: uuidv4(),
                        sequenceNumber,
                        serverTimestamp: bidTime,
                        clientTimestamp: bidTime,
                        triggeredExtension: false
                    });

                    currentHighestBidCents = amount;
                    currentWinnerId = bidder.userId;
                    totalBids++;
                    totalVolumeCents += amount;
                    currentBid = amount;
                }
            }

            await Auction.create({
                auctionId,
                title: tmpl.title,
                description: tmpl.description,
                giftMetadata: {
                    type: 'digital_good',
                    imageUrl: tmpl.imageUrl,
                },
                startTime,
                endTime,
                originalEndTime: endTime,
                status: tmpl.status,
                currentHighestBidCents,
                currentWinnerId,
                reservePriceCents: 500, // $5
                antiSnipingSeconds: 60,
                maxExtensions: 10,
                extensionCount,
                winnerId: tmpl.status === 'finished' ? currentWinnerId : null,
                finalPriceCents: tmpl.status === 'finished' ? currentHighestBidCents : null,
                version: totalBids, // Version increments with bids
                stats: {
                    totalBids,
                    totalVolumeCents
                }
            });
        }

        console.log(`✅ Created ${auctions.length} test auctions with rich history`);

    } catch (error) {
        console.error('❌ Seed failed:', error);
        process.exit(1);
    } finally {
        await disconnectDatabase();
        await disconnectRedis();
        process.exit(0);
    }
}

seed();
