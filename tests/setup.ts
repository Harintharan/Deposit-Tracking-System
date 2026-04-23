

import { execSync } from 'child_process';
import * as path from 'path';
import * as dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

export default async function globalSetup(): Promise<void> {
 
  dotenv.config({ path: path.resolve(__dirname, '../.env.test'), override: true });

  console.log('\n[Test Setup] Running Prisma migrations on test database...');

  execSync('npx prisma migrate deploy', {
    stdio: 'inherit',
    env: {
      ...process.env,
      DATABASE_URL: process.env.DATABASE_URL,
    },
  });

  console.log('[Test Setup] Migrations complete. Wiping test database...');

 
  const prisma = new PrismaClient({
    datasources: { db: { url: process.env.DATABASE_URL } },
  });
  await prisma.outbox.deleteMany();
  await prisma.transaction.deleteMany();
  await prisma.wallet.deleteMany();
  await prisma.$disconnect();

  console.log('[Test Setup] Setup complete. Starting tests.\n');
}
