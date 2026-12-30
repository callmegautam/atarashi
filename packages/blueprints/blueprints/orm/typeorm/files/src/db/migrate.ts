import { dataSource } from './index.js';

await dataSource.initialize();
const applied = await dataSource.runMigrations();
for (const migration of applied) console.log(`applied: ${migration.name}`);
await dataSource.destroy();
