import mongoose, { Schema, Document } from 'mongoose';

export type AuctionStatus = 'scheduled' | 'active' | 'finished';

export interface IGiftMetadata {
    type: string;
    imageUrl: string;
    attributes?: Record<string, any>;
}

export interface IAuction extends Document {
    auctionId: string;
    title: string;
    description: string;
    giftMetadata: IGiftMetadata;
    startTime: Date;
    endTime: Date;
    originalEndTime: Date;
    status: AuctionStatus;
    currentHighestBidCents: number;
    currentWinnerId: string | null;
    reservePriceCents: number;
    antiSnipingSeconds: number;
    maxExtensions: number;
    extensionCount: number;
    winnerId: string | null;
    finalPriceCents: number | null;
    version: number;
    stats?: {
        totalBids: number;
        totalVolumeCents: number;
    };
    createdAt: Date;
    updatedAt: Date;
}

const AuctionSchema = new Schema<IAuction>(
    {
        auctionId: {
            type: String,
            required: true,
            unique: true,
            index: true,
        },
        title: {
            type: String,
            required: true,
        },
        description: {
            type: String,
            required: true,
        },
        giftMetadata: {
            type: {
                type: String,
                required: true,
            },
            imageUrl: {
                type: String,
                required: true,
            },
            attributes: {
                type: Schema.Types.Mixed,
            },
        },
        startTime: {
            type: Date,
            required: true,
        },
        endTime: {
            type: Date,
            required: true,
        },
        originalEndTime: {
            type: Date,
            required: true,
        },
        status: {
            type: String,
            enum: ['scheduled', 'active', 'finished'],
            default: 'scheduled',
            index: true,
        },
        currentHighestBidCents: {
            type: Number,
            default: 0,
        },
        currentWinnerId: {
            type: String,
            default: null,
        },
        reservePriceCents: {
            type: Number,
            required: true,
            min: 0,
        },
        antiSnipingSeconds: {
            type: Number,
            default: 60,
        },
        maxExtensions: {
            type: Number,
            default: 10,
        },
        extensionCount: {
            type: Number,
            default: 0,
        },
        winnerId: {
            type: String,
            default: null,
        },
        finalPriceCents: {
            type: Number,
            default: null,
        },
        version: {
            type: Number,
            default: 0,
        },
        stats: {
            totalBids: { type: Number, default: 0 },
            totalVolumeCents: { type: Number, default: 0 },
        },
    },
    {
        timestamps: true,
    }
);

// Compound indexes for queries
AuctionSchema.index({ status: 1, endTime: 1 });
AuctionSchema.index({ startTime: 1 });

export const Auction = mongoose.model<IAuction>('Auction', AuctionSchema);
