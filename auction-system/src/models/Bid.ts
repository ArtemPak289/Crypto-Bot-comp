import mongoose, { Schema, Document } from 'mongoose';

export type BidStatus = 'active' | 'outbid' | 'won' | 'refunded';

export interface IBid extends Document {
    bidId: string;
    auctionId: string;
    userId: string;
    amountCents: number;
    timestamp: Date;
    // High-Signal Metrics
    sequenceNumber?: number;
    clientTimestamp?: Date;
    serverTimestamp?: Date;
    triggeredExtension?: boolean;
    isWinning: boolean;
    status: BidStatus;
    transactionId: string;
    createdAt: Date;
}

const BidSchema = new Schema<IBid>(
    {
        bidId: {
            type: String,
            required: true,
            unique: true,
            index: true,
        },
        auctionId: {
            type: String,
            required: true,
            index: true,
        },
        userId: {
            type: String,
            required: true,
            index: true,
        },
        amountCents: {
            type: Number,
            required: true,
            min: 0,
        },
        timestamp: {
            type: Date,
            required: true,
            default: Date.now,
        },
        sequenceNumber: { type: Number, required: false },
        clientTimestamp: { type: Date, required: false },
        serverTimestamp: { type: Date, default: Date.now },
        triggeredExtension: { type: Boolean, default: false },
        isWinning: {
            type: Boolean,
            default: false,
        },
        status: {
            type: String,
            enum: ['active', 'outbid', 'won', 'refunded'],
            default: 'active',
        },
        transactionId: {
            type: String,
            required: true,
        },
    },
    {
        timestamps: true,
    }
);

// Compound indexes for bid queries
BidSchema.index({ auctionId: 1, amountCents: -1, timestamp: 1 });
BidSchema.index({ auctionId: 1, userId: 1 });
BidSchema.index({ userId: 1, createdAt: -1 });

export const Bid = mongoose.model<IBid>('Bid', BidSchema);
