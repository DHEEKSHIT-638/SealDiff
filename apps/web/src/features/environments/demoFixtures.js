/**
 * Synthetic demo fixtures mirroring samples/*.env.example.
 * Always parsed and HMAC-sealed in browser memory through prepareGlassEnvelope().
 */
export const DEMO_FIXTURES = {
  local: {
    label: 'local.env.example',
    envSlug: 'local',
    content: [
      '# Synthetic Local environment fixture (do not put real secrets here)',
      'APP_NAME=sealdiff-demo-local',
      'PORT=4000',
      'API_URL=http://localhost:4000',
      'DATABASE_URL=mongodb://127.0.0.1:27017/sealdiff_local',
      'JWT_SECRET=demo-local-jwt-secret-001',
      'WEBHOOK_TOKEN=demo-local-webhook-token-001',
      'FEATURE_FLAG_AUDIT=true'
    ].join('\n')
  },
  staging: {
    label: 'staging.env.example',
    envSlug: 'staging',
    content: [
      '# Synthetic Staging environment fixture (do not put real secrets here)',
      'APP_NAME=sealdiff-demo-staging',
      'PORT=4000',
      'API_URL=https://staging-api.sealdiff.example',
      'DATABASE_URL=mongodb://db.staging.sealdiff.example:27017/sealdiff_staging',
      'JWT_SECRET=demo-shared-jwt-secret-002',
      'WEBHOOK_TOKEN=demo-staging-webhook-token-002',
      'FEATURE_FLAG_AUDIT=true'
    ].join('\n')
  },
  productionHold: {
    label: 'production.env.example (HOLD)',
    envSlug: 'production',
    content: [
      '# Synthetic Production fixture producing deterministic HOLD findings',
      'APP_NAME=sealdiff-demo-production',
      'PORT=4000',
      'API_URL=http://localhost:4000',
      'DATABASE_URL=mongodb://db.prod.sealdiff.example:27017/sealdiff_prod',
      'JWT_SECRET=demo-shared-jwt-secret-002',
      'WEBHOOK_TOKEN=changeme'
    ].join('\n')
  },
  productionFixed: {
    label: 'production-fixed.env.example (PASS)',
    envSlug: 'production',
    content: [
      '# Synthetic Fixed Production fixture producing PASS with JWT_SECRET=differ rule',
      'APP_NAME=sealdiff-demo-production',
      'PORT=4000',
      'API_URL=https://api.sealdiff.example',
      'DATABASE_URL=mongodb://db.prod.sealdiff.example:27017/sealdiff_prod',
      'JWT_SECRET=demo-prod-unique-jwt-secret-999',
      'WEBHOOK_TOKEN=demo-prod-webhook-token-999',
      'FEATURE_FLAG_AUDIT=true'
    ].join('\n')
  }
};
