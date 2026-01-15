export interface Auction {
    auctionId: string;
    title: string;
    description: string;
    giftMetadata: {
        type: string;
        imageUrl: string;
        attributes?: Record<string, any>;
    };
    startTime: string;
    endTime: string;
    status: 'scheduled' | 'active' | 'finished';
    currentHighestBidCents: number;
    currentWinnerId: string | null;
    reservePriceCents: number;
    extensionCount: number;
    winnerId: string | null;
    stats?: {
        totalBids: number;
        totalVolumeCents: number;
    };
    version: number;
}

export interface Bid {
    bidId: string;
    auctionId: string;
    userId: string;
    amountCents: number;
    timestamp: string;
    sequenceNumber?: number;
    clientTimestamp?: string;
    serverTimestamp?: string;
    triggeredExtension?: boolean;
    isWinning: boolean;
    status: 'active' | 'outbid' | 'won' | 'refunded';
}

export interface UserBalance {
    userId: string;
    balanceCents: number;
    reservedCents: number;
    availableCents: number;
}
