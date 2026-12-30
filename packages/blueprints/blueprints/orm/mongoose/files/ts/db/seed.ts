import { connectDatabase, disconnectDatabase } from './index.js';
import { UserModel } from '../models/user.js';

const email = 'demo@example.com';

await connectDatabase();
await UserModel.updateOne({ email }, { $setOnInsert: { email } }, { upsert: true });
await disconnectDatabase();
