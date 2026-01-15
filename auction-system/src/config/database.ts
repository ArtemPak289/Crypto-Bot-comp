import mongoose from 'mongoose';
import { config } from './env';

export async function connectDatabase(): Promise<void> {
    try {
        console.log(`🔌 Connecting to MongoDB at: ${config.mongodb.uri}`);
        await mongoose.connect(config.mongodb.uri);
        console.log('✅ MongoDB connected successfully');

        // Handle connection events
        mongoose.connection.on('error', (err) => {
            console.error('❌ MongoDB connection error:', err);
        });

        mongoose.connection.on('disconnected', () => {
            console.warn('⚠️ MongoDB disconnected');
        });

    } catch (error) {
        console.error('❌ Failed to connect to MongoDB:', error);
        process.exit(1);
    }
}

export async function disconnectDatabase(): Promise<void> {
    await mongoose.disconnect();
    console.log('MongoDB disconnected');
}
