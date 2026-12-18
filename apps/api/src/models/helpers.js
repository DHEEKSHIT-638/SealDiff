/**
 * Application-level filter excluding expired demo records even before
 * MongoDB's asynchronous background TTL thread deletes them.
 * Normal user records omit demoExpiresAt and always match.
 * @param {Date} [now=new Date()]
 */
export function activeDemoFilter(now = new Date()) {
  return {
    $or: [
      { demoExpiresAt: { $exists: false } },
      { demoExpiresAt: null },
      { demoExpiresAt: { $gt: now } }
    ]
  };
}

/**
 * Computes an absolute BSON Date for demo document expiry.
 * @param {number} [ttlDays=30]
 * @returns {Date}
 */
export function computeDemoExpiresAt(ttlDays = 30) {
  return new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);
}

/**
 * Produces a stable normalized slug from a project or environment name.
 * @param {string} value
 * @returns {string}
 */
export function slugifyName(value) {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
