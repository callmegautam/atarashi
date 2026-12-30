import { Migrator } from 'kysely';

import { db } from './index.js';
import { migrations } from './migrations.js';

const migrator = new Migrator({ db, provider: { getMigrations: async () => migrations } });
const { error, results } = await migrator.migrateToLatest();

for (const result of results ?? []) console.log(`${result.status}: ${result.migrationName}`);
await db.destroy();

if (error) {
  console.error(error);
  process.exit(1);
}
