import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SAMPLES_DIR = path.resolve(__dirname, '../samples');

test.describe('Sealdiff E2E privacy canary and security boundary', () => {
  test('enforces zero secret/key transmission, zero storage persistence, same-origin CSP, and strict 400 rejection', async ({
    page,
    baseURL
  }) => {
    const canarySecret = 'canary-sealdiff-jwt-9f31';
    const localSecret = 'demo-local-jwt-secret-001';
    const stagingSecret = 'demo-shared-jwt-secret-002';
    const prodFixedSecret = 'demo-prod-unique-jwt-secret-999';
    const sensitiveStrings = [canarySecret, localSecret, stagingSecret, prodFixedSecret];

    const capturedRequests = [];
    let mainDocCsp = '';

    page.on('request', (req) => {
      capturedRequests.push({
        url: req.url(),
        method: req.method(),
        headers: req.headers(),
        postData: req.postData() || ''
      });
    });

    page.on('response', (res) => {
      if (res.url() === `${baseURL}/` || res.url().startsWith(`${baseURL}/auth`)) {
        const csp = res.headers()['content-security-policy'];
        if (csp) mainDocCsp = csp;
      }
    });

    // 1. Register user
    await page.goto('/');
    await page.getByRole('tab', { name: 'Register' }).click();
    await page.getByLabel('Full name').fill('Canary Reviewer');
    await page.getByLabel('Email address').fill('canary@sealdiff.example');
    await page.getByLabel(/Password/).fill('synthetic-canary-pass-123');
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible();

    // Verify production CSP on served HTML
    expect(mainDocCsp).toContain("default-src 'self'");
    expect(mainDocCsp).toContain("script-src 'self'");
    expect(mainDocCsp).toContain("object-src 'none'");
    expect(mainDocCsp).not.toContain('unsafe-eval');

    // 2. Create project
    await page.getByLabel('New project name').fill('Canary Billing');
    await page.getByRole('button', { name: 'Create project' }).click();
    await expect(page.getByText('Canary Billing')).toBeVisible();
    await page.getByRole('link', { name: /Open workbench/i }).click();

    await expect(page.getByRole('heading', { name: 'Canary Billing' })).toBeVisible();

    // 3. One-time key setup
    await page.getByRole('button', { name: /Generate 256-bit project key/i }).click();
    const projectKey = (await page.getByTestId('generated-project-key').textContent()).trim();
    expect(projectKey).toMatch(/^sdl1_/);
    sensitiveStrings.push(projectKey);

    await page.getByRole('checkbox', { name: /I have saved this key/i }).check();
    await page.getByRole('button', { name: /Initialize key verifier/i }).click();

    await expect(page.getByText('Unlocked in tab memory only')).toBeVisible();

    // Helper to upload via Glass Envelope
    async function uploadEnvViaGlassEnvelope(envName, fileName, contentBuffer) {
      const fileInput = page.getByLabel(`Select .env file for ${envName}`);
      await fileInput.setInputFiles({
        name: fileName,
        mimeType: 'text/plain',
        buffer: contentBuffer
      });

      const outgoingJsonEl = page.getByTestId('glass-outgoing-json');
      await expect(outgoingJsonEl).toBeVisible();

      const outgoingText = await outgoingJsonEl.textContent();
      for (const secret of sensitiveStrings) {
        expect(outgoingText).not.toContain(secret);
      }
      expect(outgoingText).not.toContain(fileName);

      const parsedOutgoing = JSON.parse(outgoingText);
      expect(parsedOutgoing.source).toBe('browser');
      for (const entry of parsedOutgoing.entries) {
        expect(Object.keys(entry).sort()).toEqual(['flags', 'name', 'seal']);
        expect(entry.seal).toMatch(/^[0-9a-f]{64}$/);
      }

      await page.getByRole('button', { name: /Confirm & Seal Upload/i }).click();
      await expect(outgoingJsonEl).toBeHidden();
    }

    // 4. Upload local, staging, and canary-augmented production fixtures
    const localBuf = fs.readFileSync(path.join(SAMPLES_DIR, 'local.env.example'));
    const stagingBuf = fs.readFileSync(path.join(SAMPLES_DIR, 'staging.env.example'));
    const prodBadRaw = fs.readFileSync(path.join(SAMPLES_DIR, 'production.env.example'), 'utf8');
    const prodCanaryBuf = Buffer.from(`${prodBadRaw}\nCANARY_TOKEN=${canarySecret}\n`, 'utf8');

    await uploadEnvViaGlassEnvelope('local', 'local.env.example', localBuf);
    await uploadEnvViaGlassEnvelope('staging', 'staging.env.example', stagingBuf);
    await uploadEnvViaGlassEnvelope('production', 'production.env.example', prodCanaryBuf);

    // 5. Set explicit JWT_SECRET=differ rule, verify HOLD, test P1 waiver + revoke, and Snapshot History
    await page.getByRole('button', { name: 'Add rule' }).click();
    await page.getByLabel('Variable name').fill('JWT_SECRET');
    await page.getByLabel('Cross-environment seal relation').selectOption('differ');
    await page.getByRole('button', { name: 'Save rule' }).click();

    await expect(page.getByText('HOLD').first()).toBeVisible();
    await page.getByRole('button', { name: /BLOCK: LOCALHOST/i }).click();
    await expect(page.getByText('What happened')).toBeVisible();

    // P1: create and revoke fingerprint-bound waiver
    await page.getByLabel('Waiver reason').fill('E2E temporary localhost cutover test');
    await page.getByRole('button', { name: /Waive exact finding/i }).click();
    await expect(page.getByRole('button', { name: /WAIVED: LOCALHOST/i })).toBeVisible();
    await page.getByRole('button', { name: /WAIVED: LOCALHOST/i }).click();
    await page.getByRole('button', { name: /Revoke waiver/i }).click();
    await expect(page.getByRole('button', { name: /BLOCK: LOCALHOST/i })).toBeVisible();

    // P1: snapshot history modal
    await page.getByRole('button', { name: /Snapshot history/i }).click();
    await expect(page.getByText(/Snapshot History & Seal Diff/i)).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).click();

    // 6. Upload fixed production fixture -> PASS
    const prodFixedBuf = fs.readFileSync(path.join(SAMPLES_DIR, 'production-fixed.env.example'));
    await uploadEnvViaGlassEnvelope('production', 'production-fixed.env.example', prodFixedBuf);
    await expect(page.getByText('No active findings across uploaded environments.')).toBeVisible();

    // 7. Lock key & verify wrong key vs correct key locally
    await page.getByRole('button', { name: /Lock project \/ clear key/i }).click();
    await expect(page.getByText('Key not loaded in this tab')).toBeVisible();

    await page.getByRole('textbox', { name: 'Project key' }).fill('sdl1_' + 'A'.repeat(43));
    await page.getByRole('button', { name: /Unlock project/i }).click();
    await expect(page.getByText('Wrong project key')).toBeVisible();

    await page.getByRole('textbox', { name: 'Project key' }).fill(projectKey);
    await page.getByRole('button', { name: /Unlock project/i }).click();
    await expect(page.getByText('Unlocked in tab memory only')).toBeVisible();

    // 7b. Create and revoke a CI token in the workbench UI
    await page.getByLabel('Token label').fill('e2e-canary-token');
    await page.getByRole('button', { name: /Create CI token/i }).click();
    const revealedCiToken = (await page.getByTestId('revealed-ci-token').textContent()).trim();
    expect(revealedCiToken).toMatch(/^sdl_tok_/);
    await page.getByRole('button', { name: 'Dismiss' }).click();
    await page.getByRole('button', { name: 'Revoke' }).click();
    await expect(page.getByText('Revoked')).toBeVisible();

    // 8. Assert zero secrets/keys in ALL captured network requests and same-origin only
    for (const req of capturedRequests) {
      expect(req.url.startsWith(baseURL)).toBe(true);
      const serialized = JSON.stringify({
        url: req.url,
        headers: req.headers,
        postData: req.postData
      });
      for (const secret of sensitiveStrings) {
        expect(serialized).not.toContain(secret);
      }
    }

    // 9. Assert project key is absent from localStorage, sessionStorage, cookies, and IndexedDB
    const storageDump = await page.evaluate(async () => {
      const ls = JSON.stringify(localStorage);
      const ss = JSON.stringify(sessionStorage);
      const ck = document.cookie;
      let idbDbs = [];
      if (indexedDB?.databases) {
        idbDbs = await indexedDB.databases();
      }
      return { ls, ss, ck, idbDbs: JSON.stringify(idbDbs) };
    });
    expect(storageDump.ls).not.toContain(projectKey);
    expect(storageDump.ss).not.toContain(projectKey);
    expect(storageDump.ck).not.toContain(projectKey);
    expect(storageDump.idbDbs).not.toContain(projectKey);

    // 10. Malicious direct API request adding `value` or `projectKey` must return 400
    const projectUrl = page.url();
    const projectId = projectUrl.split('/').pop();
    const maliciousResult = await page.evaluate(async ({ pid, secret }) => {
      const matrixRes = await fetch(`/api/v1/projects/${pid}/matrix`);
      const matrix = await matrixRes.json();
      const envId = matrix.environments[0].environmentId;

      const badRes1 = await fetch(`/api/v1/projects/${pid}/environments/${envId}/snapshots`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'browser',
          entries: [
            {
              name: 'API_URL',
              seal: 'a'.repeat(64),
              value: secret,
              flags: {
                empty: false,
                placeholder: false,
                localhost: false,
                whitespace: false,
                hashCut: false
              }
            }
          ],
          duplicates: []
        })
      });

      const badRes2 = await fetch(`/api/v1/projects/${pid}/environments/${envId}/snapshots`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'browser',
          projectKey: 'sdl1_bad',
          entries: [],
          duplicates: []
        })
      });

      return { status1: badRes1.status, status2: badRes2.status };
    }, { pid: projectId, secret: canarySecret });

    expect(maliciousResult.status1).toBe(400);
    expect(maliciousResult.status2).toBe(400);
  });
});
