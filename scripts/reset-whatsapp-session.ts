import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

async function main() {
  const localDir = path.resolve(process.cwd(), 'data', 'whatsapp_session');
  if (fs.existsSync(localDir)) {
    fs.rmSync(localDir, { recursive: true, force: true });
    console.log('Local whatsapp_session directory removed.');
  }

  const res = await prisma.channel.updateMany({
    where: { type: 'whatsapp' },
    data: {
      settingsJson: '{}',
      status: 'disconnected',
    },
  });

  console.log('Channels updated:', res.count);
}

main()
  .catch((e) => console.error(e))
  .finally(() => prisma.$disconnect());
