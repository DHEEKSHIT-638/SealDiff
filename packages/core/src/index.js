export const SEALDIFF_CORE_VERSION = '0.1.0';

export {
  CRYPTO_PROTOCOL_VERSION,
  bytesToHex,
  computeKeyCheck,
  computeSeal
} from './crypto/hmac.js';

export {
  PROJECT_KEY_PREFIX,
  PROJECT_KEY_BYTE_LENGTH,
  encodeBase64Url,
  generateProjectKey,
  decodeProjectKey
} from './crypto/projectKey.js';

export { computeSealGlyph } from './crypto/sealGlyph.js';

export { EnvParseError, parseEnv } from './parser/parseEnv.js';

export {
  isPlaceholderValue,
  isLocalhostUrlValue,
  deriveFlags
} from './flags/deriveFlags.js';

export {
  SECRET_LIKE_PATTERN,
  SEVERITY_ORDER,
  ALLOWED_RELATIONS,
  isSecretLikeVariable,
  evaluateRules
} from './rules/evaluateRules.js';

export { computeVerdict, buildEnvironmentMatrix } from './rules/verdict.js';

export {
  MAX_FILE_BYTES,
  MAX_LINE_LENGTH,
  MAX_PARSED_VARIABLES,
  MAX_VALUE_BYTES,
  MAX_ENVIRONMENTS,
  VARIABLE_NAME_REGEX,
  HEX64_REGEX,
  ALLOWED_SOURCES,
  ALLOWED_FLAG_KEYS,
  FORBIDDEN_PAYLOAD_FIELDS,
  buildSafeSnapshotPayload
} from './schemas/payload.js';
