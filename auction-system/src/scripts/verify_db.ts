import { connectDatabase, disconnectDatabase } from '../config/database';
import { Auction } from '../models/Auction';

async function verify() {
    try {
        await connectDatabase();
        const count = await Auction.countDocuments();
        console.log(`Auctions count: ${count}`);

        const auctions = await Auction.find({}).limit(1);
        if (auctions.length > 0) {
            console.log('Sample auction:', JSON.stringify(auctions[0], null, 2));
        } else {
            console.log('No auctions found.');
        }

    } catch (e) {
        console.error(e);
    } finally {
        await disconnectDatabase();
    }
}

verify();
