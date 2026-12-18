import { User } from './User.js';
import { Project } from './Project.js';
import { Snapshot } from './Snapshot.js';
import { Rule } from './Rule.js';
import { ApiToken } from './ApiToken.js';
import { Waiver } from './Waiver.js';

export const ALL_MODELS = [User, Project, Snapshot, Rule, ApiToken, Waiver];

/**
 * Ensures collections and declared indexes exist without destructive syncIndexes().
 * @returns {Promise<Array<{ collection: string, indexes: Array<{ name: string, key: Record<string, number>, unique?: boolean, expireAfterSeconds?: number }> }>>}
 */
export async function ensureAllIndexes() {
  const results = [];
  for (const Model of ALL_MODELS) {
    await Model.createCollection().catch(() => {});
    await Model.createIndexes();
    const indexes = await Model.collection.listIndexes().toArray();
    results.push({
      collection: Model.collection.collectionName,
      indexes: indexes.map((idx) => ({
        name: idx.name,
        key: idx.key,
        ...(idx.unique ? { unique: true } : {}),
        ...(typeof idx.expireAfterSeconds === 'number'
          ? { expireAfterSeconds: idx.expireAfterSeconds }
          : {})
      }))
    });
  }
  return results;
}

export { User, Project, Snapshot, Rule, ApiToken, Waiver };
