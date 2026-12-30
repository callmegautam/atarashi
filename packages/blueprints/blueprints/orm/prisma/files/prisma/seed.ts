import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const email = 'demo@example.com';

await prisma.user.upsert({ where: { email }, update: {}, create: { email } });
await prisma.$disconnect();
