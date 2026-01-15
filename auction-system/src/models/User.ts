import mongoose, { Schema, Document } from 'mongoose';

export interface IUser extends Document {
    userId: string;
    username: string;
    balanceCents: number;
    reservedCents: number;
    createdAt: Date;
    updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
    {
        userId: {
            type: String,
            required: true,
            unique: true,
            index: true,
        },
        username: {
            type: String,
            required: true,
        },
        balanceCents: {
            type: Number,
            required: true,
            default: 0,
            min: 0,
        },
        reservedCents: {
            type: Number,
            required: true,
            default: 0,
            min: 0,
        },
    },
    {
        timestamps: true,
    }
);

// Virtual field for available balance
UserSchema.virtual('availableCents').get(function () {
    return this.balanceCents - this.reservedCents;
});

// Method to check if user can afford amount
UserSchema.methods.canAfford = function (amountCents: number): boolean {
    return this.balanceCents - this.reservedCents >= amountCents;
};

export const User = mongoose.model<IUser>('User', UserSchema);
