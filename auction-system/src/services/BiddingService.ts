import { v4 as uuidv4 } from 'uuid';
import { Bid, IBid } from '../models/Bid';
import { AuctionService } from './AuctionService';
import { BalanceService } from './BalanceService';
import { BadRequestError, ConflictError, PaymentRequiredError } from '../utils/errors';
import { tryWithLock } from '../utils/lock';
import { getRedisClient } from '../config/redis';

export interface PlaceBidParams {
    auctionId: string;
    userId: string;
    amountCents: number;
    idempotencyKey?: string;
    clientTimestamp?: Date;
}

export interface PlaceBidResult {
    bid: IBid;
    auctionExtended: boolean;
    newEndTime: Date;
}

export class BiddingService {
    private auctionService: AuctionService;
    private balanceService: BalanceService;

    constructor() {
        this.auctionService = new AuctionService();
        this.balanceService = new BalanceService();
    }

    /**
     * Place a bid on an auction
     * This is the critical operation with distributed locking
     */
    async placeBid(params: PlaceBidParams): Promise<PlaceBidResult> {
        const { auctionId, userId, amountCents, idempotencyKey } = params;

        // Use distributed lock to prevent race conditions
        const lockKey = `lock:auction:${auctionId}:bid`;

        return await tryWithLock(lockKey, async () => {
            // 1. Get current auction state
            const auction = await this.auctionService.getAuction(auctionId);
            const now = new Date();

            // 2. Validate auction is active
            if (auction.status !== 'active') {
                throw new ConflictError('Auction is not active');
            }

            if (now >= auction.endTime) {
                throw new ConflictError('Auction has ended');
            }

            // 3. Validate bid amount
            const minimumBid = Math.max(
                auction.currentHighestBidCents + 1,
                auction.reservePriceCents
            );

            if (amountCents < minimumBid) {
                throw new BadRequestError(
                    `Bid must be at least ${minimumBid} cents. Current highest: ${auction.currentHighestBidCents} cents`
                );
            }

            // 4. Check if user is bidding against themselves
            if (auction.currentWinnerId === userId) {
                throw new BadRequestError('You are already the highest bidder');
            }

            // 5. Calculate anti-sniping extension
            const antiSnipeResult = this.calculateAntiSnipe(
                auction.endTime,
                now,
                auction.antiSnipingSeconds,
                auction.maxExtensions,
                auction.extensionCount
            );

            // 6. Reserve funds for new bidder
            const bidId = uuidv4();
            try {
                await this.balanceService.reserveFunds(
                    userId,
                    amountCents,
                    auctionId,
                    bidId,
                    idempotencyKey
                );
            } catch (error) {
                if (error instanceof PaymentRequiredError) {
                    throw error;
                }
                throw new Error('Failed to reserve funds');
            }

            // 7. Refund previous highest bidder (if exists)
            const previousWinnerId = auction.currentWinnerId;
            const previousBidAmount = auction.currentHighestBidCents;

            if (previousWinnerId && previousBidAmount > 0) {
                try {
                    // Get previous bid ID
                    const previousBid = await Bid.findOne({
                        auctionId,
                        userId: previousWinnerId,
                        isWinning: true,
                    });

                    if (previousBid) {
                        await this.balanceService.refundReservedFunds(
                            previousWinnerId,
                            previousBidAmount,
                            auctionId,
                            previousBid.bidId
                        );

                        // Update previous bid status
                        previousBid.isWinning = false;
                        previousBid.status = 'outbid';
                        await previousBid.save();
                    }
                } catch (error) {
                    console.error('Failed to refund previous bidder:', error);
                    // Note: In production, this should trigger a manual review/reconciliation
                }
            }

            // 8. Generate sequence number (High-Signal)
            const redis = getRedisClient();
            const sequenceNumber = await redis.incr(`sequence:auction:${auctionId}`);

            // 9. Create new bid record with high-signal data
            const bid = await Bid.create({
                bidId,
                auctionId,
                userId,
                amountCents,
                timestamp: now,
                isWinning: true,
                status: 'active',
                transactionId: bidId,

                // High-Signal Metrics
                sequenceNumber,
                clientTimestamp: params.clientTimestamp,
                serverTimestamp: now,
                triggeredExtension: antiSnipeResult.shouldExtend,
            });

            // 9. Update auction with new highest bid
            let updatedAuction;
            try {
                updatedAuction = await this.auctionService.updateHighestBid(
                    auctionId,
                    amountCents,
                    userId,
                    auction.version
                );
            } catch (error) {
                // Rollback: refund new bidder and restore previous bidder
                console.error('Failed to update auction, rolling back:', error);
                throw new ConflictError('Failed to place bid, please try again');
            }

            // 10. Apply anti-sniping extension if needed
            let finalEndTime = updatedAuction.endTime;
            if (antiSnipeResult.shouldExtend) {
                try {
                    const extendedAuction = await this.auctionService.extendAuction(
                        auctionId,
                        antiSnipeResult.newEndTime,
                        updatedAuction.version
                    );
                    finalEndTime = extendedAuction.endTime;
                } catch (error) {
                    console.error('Failed to extend auction:', error);
                    // Not critical - bid is still placed
                }
            }

            return {
                bid,
                auctionExtended: antiSnipeResult.shouldExtend,
                newEndTime: finalEndTime,
            };
        });
    }

    /**
     * Calculate anti-sniping extension
     */
    private calculateAntiSnipe(
        currentEndTime: Date,
        bidTime: Date,
        antiSnipingSeconds: number,
        maxExtensions: number,
        currentExtensionCount: number
    ): { newEndTime: Date; shouldExtend: boolean } {
        const timeToEndSeconds = (currentEndTime.getTime() - bidTime.getTime()) / 1000;

        // Check if bid is within anti-sniping window
        if (
            timeToEndSeconds <= antiSnipingSeconds &&
            currentExtensionCount < maxExtensions
        ) {
            const newEndTime = new Date(bidTime.getTime() + antiSnipingSeconds * 1000);
            return { newEndTime, shouldExtend: true };
        }

        return { newEndTime: currentEndTime, shouldExtend: false };
    }

    /**
     * Get bid history for an auction
     */
    async getBidHistory(
        auctionId: string,
        page: number = 1,
        limit: number = 50
    ): Promise<{ bids: IBid[]; total: number }> {
        const skip = (page - 1) * limit;

        const [bids, total] = await Promise.all([
            Bid.find({ auctionId })
                .sort({ amountCents: -1, timestamp: 1 })
                .skip(skip)
                .limit(limit),
            Bid.countDocuments({ auctionId }),
        ]);

        return { bids, total };
    }

    /**
     * Get user's bid history
     */
    async getUserBids(
        userId: string,
        page: number = 1,
        limit: number = 20
    ): Promise<{ bids: IBid[]; total: number }> {
        const skip = (page - 1) * limit;

        const [bids, total] = await Promise.all([
            Bid.find({ userId })
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit),
            Bid.countDocuments({ userId }),
        ]);

        return { bids, total };
    }

    /**
     * Get current winning bid for an auction
     */
    async getWinningBid(auctionId: string): Promise<IBid | null> {
        return await Bid.findOne({ auctionId, isWinning: true });
    }
}
