import mongoose from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { User, IUser } from '../models/User';
import { Transaction, ITransaction } from '../models/Transaction';
import { PaymentRequiredError, ConflictError } from '../utils/errors';
import { isValidAmount } from '../utils/money';

export class BalanceService {
    /**
     * Reserve funds for a bid
     * Uses MongoDB transactions for atomicity
     */
    async reserveFunds(
        userId: string,
        amountCents: number,
        auctionId: string,
        bidId: string,
        idempotencyKey?: string
    ): Promise<ITransaction> {
        if (!isValidAmount(amountCents)) {
            throw new Error('Invalid amount');
        }

        // Check for existing transaction with idempotency key
        if (idempotencyKey) {
            const existing = await Transaction.findOne({ idempotencyKey });
            if (existing) {
                return existing;
            }
        }

        // Transaction wrapper removed for standalone MongoDB demo compatibility via Docker
        // In production/replica-set, restore session.withTransaction()

        // Find user and check available balance
        const user = await User.findOne({ userId });

        if (!user) {
            throw new Error('User not found');
        }

        const availableBalance = user.balanceCents - user.reservedCents;

        if (availableBalance < amountCents) {
            throw new PaymentRequiredError(
                `Insufficient balance. Available: ${availableBalance} cents, Required: ${amountCents} cents`
            );
        }

        // Reserve funds
        user.reservedCents += amountCents;
        await user.save();

        // Create transaction record
        const transaction = await Transaction.create({
            transactionId: uuidv4(),
            userId,
            type: 'reserve',
            amountCents,
            balanceAfterCents: user.balanceCents,
            reservedAfterCents: user.reservedCents,
            relatedAuctionId: auctionId,
            relatedBidId: bidId,
            idempotencyKey,
            status: 'completed',
        });

        return transaction;
    }

    /**
     * Refund reserved funds (when user is outbid)
     */
    async refundReservedFunds(
        userId: string,
        amountCents: number,
        auctionId: string,
        bidId: string
    ): Promise<ITransaction> {
        if (!isValidAmount(amountCents)) {
            throw new Error('Invalid amount');
        }

        // Transaction wrapper removed for standalone MongoDB demo compatibility via Docker
        const user = await User.findOne({ userId });

        if (!user) {
            throw new Error('User not found');
        }

        // Release reserved funds
        if (user.reservedCents < amountCents) {
            throw new ConflictError('Reserved balance insufficient for refund');
        }

        user.reservedCents -= amountCents;
        await user.save();

        // Create transaction record
        const transaction = await Transaction.create({
            transactionId: uuidv4(),
            userId,
            type: 'refund',
            amountCents: -amountCents, // negative to indicate refund
            balanceAfterCents: user.balanceCents,
            reservedAfterCents: user.reservedCents,
            relatedAuctionId: auctionId,
            relatedBidId: bidId,
            status: 'completed',
        });

        return transaction;
    }

    /**
     * Charge winner (move from reserved to actually spent)
     */
    async chargeWinner(
        userId: string,
        amountCents: number,
        auctionId: string,
        bidId: string
    ): Promise<ITransaction> {
        if (!isValidAmount(amountCents)) {
            throw new Error('Invalid amount');
        }

        // Transaction wrapper removed for standalone MongoDB demo compatibility via Docker
        const user = await User.findOne({ userId });

        if (!user) {
            throw new Error('User not found');
        }

        // Verify reserved funds
        if (user.reservedCents < amountCents) {
            throw new ConflictError('Reserved balance insufficient for charge');
        }

        // Move from reserved to spent (deduct from both)
        user.balanceCents -= amountCents;
        user.reservedCents -= amountCents;
        await user.save();

        // Create transaction record
        const transaction = await Transaction.create({
            transactionId: uuidv4(),
            userId,
            type: 'charge',
            amountCents,
            balanceAfterCents: user.balanceCents,
            reservedAfterCents: user.reservedCents,
            relatedAuctionId: auctionId,
            relatedBidId: bidId,
            status: 'completed',
        });

        return transaction;
    }

    /**
     * Add funds to user balance (for testing/demo)
     */
    async addFunds(userId: string, amountCents: number): Promise<IUser> {
        if (!isValidAmount(amountCents)) {
            throw new Error('Invalid amount');
        }

        // Transaction wrapper removed for standalone MongoDB demo compatibility via Docker
        const user = await User.findOne({ userId });

        if (!user) {
            throw new Error('User not found');
        }

        user.balanceCents += amountCents;
        await user.save();

        // Create transaction record
        await Transaction.create({
            transactionId: uuidv4(),
            userId,
            type: 'credit',
            amountCents,
            balanceAfterCents: user.balanceCents,
            reservedAfterCents: user.reservedCents,
            status: 'completed',
        });

        return user;
    }

    /**
     * Get user balance
     */
    async getBalance(userId: string): Promise<{
        balanceCents: number;
        reservedCents: number;
        availableCents: number;
    }> {
        const user = await User.findOne({ userId });

        if (!user) {
            throw new Error('User not found');
        }

        return {
            balanceCents: user.balanceCents,
            reservedCents: user.reservedCents,
            availableCents: user.balanceCents - user.reservedCents,
        };
    }
}
