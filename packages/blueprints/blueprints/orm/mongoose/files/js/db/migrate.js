import { connectDatabase, disconnectDatabase, mongoose } from './index.js';
import { UserModel } from '../models/user.js';

/** Applied once each, in order. */
const migrations = [{ name: '001-user-indexes', up: () => UserModel.syncIndexes() }];

await connectDatabase();
const applied = mongoose.connection.collection('migrations');

for (const migration of migrations) {
  if (await applied.findOne({ name: migration.name })) continue;
  await migration.up();
  await applied.insertOne({ name: migration.name, appliedAt: new Date() });
  console.log(`applied: ${migration.name}`);
}

await disconnectDatabase();
