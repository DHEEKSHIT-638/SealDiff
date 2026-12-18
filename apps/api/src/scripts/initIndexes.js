import '../config/loadDotenv.js';
import mongoose from 'mongoose';
import { loadEnv } from '../config/env.js';
import { ensureAllIndexes } from '../models/index.js';

async function main() {
  const env = loadEnv();
  await mongoose.connect(env.MONGODB_URI);
  try {
    const report = await ensureAllIndexes();
    console.info(JSON.stringify({ event: 'db_indexes_verified', collections: report }, null, 2));
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  const message = err instanceof Error ? err.message : 'Index initialization failed';
  console.error(JSON.stringify({ event: 'db_indexes_failed', message }));
  process.exit(1);
});
