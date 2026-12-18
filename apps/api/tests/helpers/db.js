import fs from 'node:fs';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

const CANDIDATE_WINDOWS_MONGOD = [
  'C:/Program Files/MongoDB/Server/9.0/bin/mongod.exe',
  'C:/Program Files/MongoDB/Server/8.0/bin/mongod.exe',
  'C:/Program Files/MongoDB/Server/7.0/bin/mongod.exe'
];

function resolveSystemBinary() {
  if (process.env.MONGOMS_SYSTEM_BINARY) {
    return process.env.MONGOMS_SYSTEM_BINARY;
  }
  for (const candidate of CANDIDATE_WINDOWS_MONGOD) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

/**
 * Starts an isolated ephemeral MongoMemoryServer (reusing local mongod if installed)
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
