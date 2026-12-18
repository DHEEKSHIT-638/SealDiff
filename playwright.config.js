import fs from 'node:fs';
import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT || 4100);
const BASE_URL = `http://127.0.0.1:${PORT}`;

function resolveBrowserUse() {
  if (process.env.CI) {
    return { browserName: 'chromium' };
  }
  if (fs.existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe')) {
    return { browserName: 'chromium', channel: 'chrome' };
  }
  if (fs.existsSync('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe')) {
    return { browserName: 'chromium', channel: 'msedge' };
  }
  return { browserName: 'chromium' };
}

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: 0,
  use: {
    baseURL: BASE_URL,
    headless: true,
    ...resolveBrowserUse()
  },
  webServer: {
    command: 'node e2e/startTestServer.mjs',
    url: `${BASE_URL}/health`,
    reuseExistingServer: false,
    timeout: 45_000
  }
});
