import { connectDatabase, disconnectDatabase } from '../config/database';
import { User } from '../models/User';

async function verifyUser() {
    try {
        await connectDatabase();
        const user = await User.findOne({ userId: 'alice_crypto' });
        if (user) {
            console.log('✅ User found:', JSON.stringify(user, null, 2));
        } else {
            console.log('❌ User alice_crypto NOT found.');
        }
        const count = await User.countDocuments();
        console.log(`Total users: ${count}`);
    } catch (e) {
        console.error(e);
    } finally {
        await disconnectDatabase();
    }
}

verifyUser();
