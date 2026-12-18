import './config/loadDotenv.js';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { loadEnv } from './config/env.js';

async function startServer() {
  const env = loadEnv();
  await mongoose.connect(env.MONGODB_URI);

  const app = createApp({
    nodeEnv: env.NODE_ENV,
    jwtSecret: env.JWT_SECRET,
    appOrigin: env.APP_ORIGIN
  });

  const server = app.listen(env.PORT, () => {
    console.info(JSON.stringify({ event: 'server_listening', port: env.PORT, env: env.NODE_ENV }));
  });

  const shutdown = async () => {
    server.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((error) => {
  const message = error instanceof Error ? error.message : 'Failed to start server';
  console.error(JSON.stringify({ event: 'server_startup_failed', message }));
  process.exit(1);
});
