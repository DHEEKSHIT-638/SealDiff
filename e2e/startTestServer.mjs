import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../apps/api/src/app.js';
import { ensureAllIndexes } from '../apps/api/src/models/index.js';

const PORT = Number(process.env.E2E_PORT || 4100);
const HOST = '127.0.0.1';
const APP_ORIGIN = `http://${HOST}:${PORT}`;

function resolveSystemBinary() {
  const configured = process.env.MONGOMS_SYSTEM_BINARY?.trim();
  return configured ? configured : undefined;
}

async function main() {
  const systemBinary = resolveSystemBinary();
  const mongoServer = await MongoMemoryServer.create(
    systemBinary ? { binary: { systemBinary } } : undefined
  );
  await mongoose.connect(mongoServer.getUri());
  await ensureAllIndexes();

  const app = createApp({
    nodeEnv: 'production',
    jwtSecret: 'e2e-canary-test-jwt-secret-min-32-chars',
    appOrigin: APP_ORIGIN,
    authRateLimit: { skip: () => true }
  });

  const server = app.listen(PORT, HOST, () => {
    console.info(JSON.stringify({ event: 'e2e_server_ready', url: APP_ORIGIN }));
  });

  const shutdown = async () => {
    server.close(async () => {
      await mongoose.disconnect();
      await mongoServer.stop();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
