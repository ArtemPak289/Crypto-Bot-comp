/**
 * Money utility functions for safe integer-based arithmetic
 * All amounts are stored as integers (cents)
 * Example: $10.50 = 1050 cents
 */

/**
 * Convert dollars to cents (integer)
 */
export function dollarsToCents(dollars: number): number {
    return Math.round(dollars * 100);
}

/**
 * Convert cents to dollars (for display)
 */
export function centsToDollars(cents: number): number {
    return cents / 100;
}

/**
 * Format cents as currency string
 */
export function formatCents(cents: number): string {
    const dollars = centsToDollars(cents);
    return `$${dollars.toFixed(2)}`;
}

/**
 * Validate amount is positive integer
 */
export function isValidAmount(amountCents: number): boolean {
    return Number.isInteger(amountCents) && amountCents > 0;
}

/**
 * Safe addition of money amounts
 */
export function addMoney(a: number, b: number): number {
    if (!Number.isInteger(a) || !Number.isInteger(b)) {
        throw new Error('Money amounts must be integers');
    }
    return a + b;
}

/**
 * Safe subtraction of money amounts
 */
export function subtractMoney(a: number, b: number): number {
    if (!Number.isInteger(a) || !Number.isInteger(b)) {
        throw new Error('Money amounts must be integers');
    }
    return a - b;
}
