import { db } from './index.js';

const email = 'demo@example.com';
const existing = await db.selectFrom('users').select('id').where('email', '=', email).executeTakeFirst();

if (!existing) await db.insertInto('users').values({ email }).execute();

await db.destroy();
