import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

function resolveSystemBinary() {
  const configured = process.env.MONGOMS_SYSTEM_BINARY?.trim();
  return configured ? configured : undefined;
}

/**
 * Starts an isolated ephemeral MongoMemoryServer (honoring MONGOMS_SYSTEM_BINARY
 * only when explicitly configured, otherwise using MongoMemoryServer's default version)
 * and connects Mongoose cleanly for integration tests.
 */
export async function startTestMongo() {
  const systemBinary = resolveSystemBinary();
  const server = await MongoMemoryServer.create(
    systemBinary ? { binary: { systemBinary } } : undefined
  );
  await mongoose.connect(server.getUri());
  return server;
}

export async function clearTestMongo() {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
}

export async function stopTestMongo(server) {
  await mongoose.disconnect();
  if (server) {
    await server.stop();
  }
}
