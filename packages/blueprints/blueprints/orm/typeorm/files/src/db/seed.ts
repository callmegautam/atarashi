import { User } from './entities/user.js';
import { dataSource } from './index.js';

await dataSource.initialize();
const users = dataSource.getRepository(User);
const email = 'demo@example.com';

if (!(await users.findOneBy({ email }))) await users.save({ email });

await dataSource.destroy();
