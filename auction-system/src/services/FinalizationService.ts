import { AuctionService } from './AuctionService';
import { BalanceService } from './BalanceService';
import { BiddingService } from './BiddingService';

export class FinalizationService {
    private auctionService: AuctionService;
    private balanceService: BalanceService;
    private biddingService: BiddingService;

    constructor() {
        this.auctionService = new AuctionService();
        this.balanceService = new BalanceService();
        this.biddingService = new BiddingService();
    }

    /**
     * Finalize a single auction
     * Charges the winner and marks auction as complete
     */
    async finalizeAuction(auctionId: string): Promise<void> {
        console.log(`Finalizing auction ${auctionId}...`);

        try {
            // Get auction
            const auction = await this.auctionService.getAuction(auctionId);

            // Check if already finalized
            if (auction.status === 'finished') {
                console.log(`Auction ${auctionId} already finalized`);
                return;
            }

            // Check if auction time has ended
            if (new Date() < auction.endTime) {
                console.log(`Auction ${auctionId} has not ended yet`);
                return;
            }

            // Get winning bid
            const winningBid = await this.biddingService.getWinningBid(auctionId);

            if (winningBid) {
                // Charge the winner
                console.log(
                    `Charging winner ${winningBid.userId} for ${winningBid.amountCents} cents`
                );

                try {
                    await this.balanceService.chargeWinner(
                        winningBid.userId,
                        winningBid.amountCents,
                        auctionId,
                        winningBid.bidId
                    );
                } catch (error) {
                    console.error(`Failed to charge winner for auction ${auctionId}:`, error);
                    // In production, this should trigger manual review
                    throw error;
                }
            } else {
                console.log(`No bids for auction ${auctionId}`);
            }

            // Mark auction as finished
            await this.auctionService.finalizeAuction(auctionId);

            console.log(`✅ Auction ${auctionId} finalized successfully`);
        } catch (error) {
            console.error(`❌ Failed to finalize auction ${auctionId}:`, error);
            throw error;
        }
    }

    /**
     * Process all auctions that need finalization
     * Should be called periodically (e.g., every minute)
     */
    async processAuctionFinalizations(): Promise<number> {
        console.log('🔍 Checking for auctions to finalize...');

        const auctionsToFinalize = await this.auctionService.getAuctionsToFinalize();

        console.log(`Found ${auctionsToFinalize.length} auctions to finalize`);

        let successCount = 0;
        let failureCount = 0;

        for (const auction of auctionsToFinalize) {
            try {
                await this.finalizeAuction(auction.auctionId);
                successCount++;
            } catch (error) {
                console.error(`Failed to finalize auction ${auction.auctionId}:`, error);
                failureCount++;
            }
        }

        console.log(
            `Finalization complete: ${successCount} successful, ${failureCount} failed`
        );

        return successCount;
    }

    /**
     * Activate scheduled auctions that are ready to start
     */
    async activateScheduledAuctions(): Promise<number> {
        console.log('🔍 Checking for scheduled auctions to activate...');

        const count = await this.auctionService.activateScheduledAuctions();

        if (count > 0) {
            console.log(`✅ Activated ${count} auctions`);
        }

        return count;
    }
}
