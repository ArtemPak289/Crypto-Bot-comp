import mongoose, { Schema, Document } from 'mongoose';

export type TransactionType = 'reserve' | 'refund' | 'charge' | 'credit';
export type TransactionStatus = 'pending' | 'completed' | 'failed';

export interface ITransaction extends Document {
    transactionId: string;
    userId: string;
    type: TransactionType;
    amountCents: number;
    balanceAfterCents: number;
    reservedAfterCents: number;
    relatedAuctionId?: string;
    relatedBidId?: string;
    idempotencyKey?: string;
    status: TransactionStatus;
    createdAt: Date;
}

const TransactionSchema = new Schema<ITransaction>(
    {
        transactionId: {
            type: String,
            required: true,
            unique: true,
            index: true,
        },
        userId: {
            type: String,
            required: true,
            index: true,
        },
        type: {
            type: String,
            enum: ['reserve', 'refund', 'charge', 'credit'],
            required: true,
        },
        amountCents: {
            type: Number,
            required: true,
        },
        balanceAfterCents: {
            type: Number,
            required: true,
        },
        reservedAfterCents: {
            type: Number,
            required: true,
        },
        relatedAuctionId: {
            type: String,
            index: true,
        },
        relatedBidId: {
            type: String,
        },
        idempotencyKey: {
            type: String,
            unique: true,
            sparse: true,
        },
        status: {
            type: String,
            enum: ['pending', 'completed', 'failed'],
            default: 'completed',
        },
    },
    {
        timestamps: true,
    }
);

// Indexes for transaction queries
TransactionSchema.index({ userId: 1, createdAt: -1 });
TransactionSchema.index({ relatedAuctionId: 1 });
TransactionSchema.index({ idempotencyKey: 1 });

export const Transaction = mongoose.model<ITransaction>('Transaction', TransactionSchema);
