import { FinalizationService } from '../services/FinalizationService';

export class AuctionFinalizerJob {
    private finalizationService: FinalizationService;
    private intervalId: NodeJS.Timeout | null = null;
    private isRunning = false;

    constructor() {
        this.finalizationService = new FinalizationService();
    }

    /**
     * Start the background job
     * Runs every 30 seconds by default
     */
    start(intervalSeconds: number = 30): void {
        if (this.isRunning) {
            console.log('Auction finalizer job is already running');
            return;
        }

        console.log(`Starting auction finalizer job (interval: ${intervalSeconds}s)`);

        this.isRunning = true;

        // Run immediately on start
        this.runCycle();

        // Then run on interval
        this.intervalId = setInterval(() => {
            this.runCycle();
        }, intervalSeconds * 1000);
    }

    /**
     * Stop the background job
     */
    stop(): void {
        if (!this.isRunning) {
            console.log('Auction finalizer job is not running');
            return;
        }

        console.log('Stopping auction finalizer job');

        if (this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = null;
        }

        this.isRunning = false;
    }

    /**
     * Run one cycle of the job
     */
    private async runCycle(): Promise<void> {
        try {
            // Activate scheduled auctions
            await this.finalizationService.activateScheduledAuctions();

            // Finalize ended auctions
            await this.finalizationService.processAuctionFinalizations();
        } catch (error) {
            console.error('Error in auction finalizer job:', error);
        }
    }
}
