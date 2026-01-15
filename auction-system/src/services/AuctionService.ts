import { v4 as uuidv4 } from 'uuid';
import { Auction, IAuction, AuctionStatus, IGiftMetadata } from '../models/Auction';
import { Bid } from '../models/Bid';
import { NotFoundError, ConflictError } from '../utils/errors';

export interface CreateAuctionParams {
    title: string;
    description: string;
    giftMetadata: IGiftMetadata;
    startTime: Date;
    durationMinutes: number;
    reservePriceCents: number;
    antiSnipingSeconds?: number;
    maxExtensions?: number;
}

export class AuctionService {
    /**
     * Create a new auction
     */
    async createAuction(params: CreateAuctionParams): Promise<IAuction> {
        const {
            title,
            description,
            giftMetadata,
            startTime,
            durationMinutes,
            reservePriceCents,
            antiSnipingSeconds = 60,
            maxExtensions = 10,
        } = params;

        const endTime = new Date(startTime.getTime() + durationMinutes * 60 * 1000);

        const auction = await Auction.create({
            auctionId: uuidv4(),
            title,
            description,
            giftMetadata,
            startTime,
            endTime,
            originalEndTime: endTime,
            status: startTime <= new Date() ? 'active' : 'scheduled',
            currentHighestBidCents: 0,
            currentWinnerId: null,
            reservePriceCents,
            antiSnipingSeconds,
            maxExtensions,
            extensionCount: 0,
            winnerId: null,
            finalPriceCents: null,
            version: 0,
        });

        return auction;
    }

    /**
     * Get auction by ID
     */
    async getAuction(auctionId: string): Promise<IAuction> {
        const auction = await Auction.findOne({ auctionId });

        if (!auction) {
            throw new NotFoundError('Auction not found');
        }

        return auction;
    }

    /**
     * List auctions with filters
     */
    async listAuctions(
        status?: AuctionStatus,
        page: number = 1,
        limit: number = 20
    ): Promise<{ auctions: IAuction[]; total: number; page: number; totalPages: number }> {
        const query: any = {};

        if (status) {
            query.status = status;
        }

        const skip = (page - 1) * limit;

        const [auctions, total] = await Promise.all([
            Auction.find(query)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit),
            Auction.countDocuments(query),
        ]);

        return {
            auctions,
            total,
            page,
            totalPages: Math.ceil(total / limit),
        };
    }

    /**
     * Update auction status (for lifecycle management)
     */
    async updateAuctionStatus(auctionId: string, status: AuctionStatus): Promise<IAuction> {
        const auction = await Auction.findOneAndUpdate(
            { auctionId },
            { status },
            { new: true }
        );

        if (!auction) {
            throw new NotFoundError('Auction not found');
        }

        return auction;
    }

    /**
     * Extend auction end time (anti-sniping)
     * Uses optimistic locking
     */
    async extendAuction(
        auctionId: string,
        newEndTime: Date,
        currentVersion: number
    ): Promise<IAuction> {
        const auction = await Auction.findOneAndUpdate(
            {
                auctionId,
                version: currentVersion,
                extensionCount: { $lt: await this.getMaxExtensions(auctionId) },
            },
            {
                $set: { endTime: newEndTime },
                $inc: { version: 1, extensionCount: 1 },
            },
            { new: true }
        );

        if (!auction) {
            throw new ConflictError('Auction state changed or max extensions reached');
        }

        return auction;
    }

    /**
     * Update highest bid atomically
     * Uses optimistic locking
     */
    async updateHighestBid(
        auctionId: string,
        bidAmountCents: number,
        userId: string,
        currentVersion: number
    ): Promise<IAuction> {
        const auction = await Auction.findOneAndUpdate(
            {
                auctionId,
                version: currentVersion,
                status: 'active',
            },
            {
                $set: {
                    currentHighestBidCents: bidAmountCents,
                    currentWinnerId: userId,
                },
                $inc: {
                    version: 1,
                    'stats.totalBids': 1,
                    'stats.totalVolumeCents': bidAmountCents
                },
            },
            { new: true }
        );

        if (!auction) {
            throw new ConflictError('Auction state changed or is not active');
        }

        return auction;
    }

    /**
     * Finalize auction
     */
    async finalizeAuction(auctionId: string): Promise<IAuction> {
        const auction = await Auction.findOne({ auctionId });

        if (!auction) {
            throw new NotFoundError('Auction not found');
        }

        if (auction.status === 'finished') {
            return auction; // Already finalized
        }

        // Update auction to finished
        auction.status = 'finished';
        auction.winnerId = auction.currentWinnerId;
        auction.finalPriceCents = auction.currentHighestBidCents;

        await auction.save();

        // Update winning bid status
        if (auction.winnerId) {
            await Bid.updateOne(
                { auctionId, userId: auction.winnerId, isWinning: true },
                { status: 'won' }
            );

            // Update all other bids to outbid
            await Bid.updateMany(
                { auctionId, userId: { $ne: auction.winnerId } },
                { status: 'outbid', isWinning: false }
            );
        }

        return auction;
    }

    /**
     * Get current highest bid amount
     */
    async getCurrentHighestBid(auctionId: string): Promise<number> {
        const auction = await this.getAuction(auctionId);
        return auction.currentHighestBidCents;
    }

    /**
     * Get max extensions for auction
     */
    async getMaxExtensions(auctionId: string): Promise<number> {
        const auction = await this.getAuction(auctionId);
        return auction.maxExtensions;
    }

    /**
     * Check if auction is active
     */
    async isAuctionActive(auctionId: string): Promise<boolean> {
        const auction = await this.getAuction(auctionId);
        return auction.status === 'active' && new Date() < auction.endTime;
    }

    /**
     * Get auctions that need finalization
     */
    async getAuctionsToFinalize(): Promise<IAuction[]> {
        return await Auction.find({
            status: 'active',
            endTime: { $lt: new Date() },
        });
    }

    /**
     * Activate scheduled auctions
     */
    async activateScheduledAuctions(): Promise<number> {
        const result = await Auction.updateMany(
            {
                status: 'scheduled',
                startTime: { $lte: new Date() },
            },
            {
                $set: { status: 'active' },
            }
        );

        return result.modifiedCount;
    }
}
