import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const CONFIG_DIR = path.dirname(fileURLToPath(import.meta.url));
const API_ENV_PATH = path.resolve(CONFIG_DIR, '../../.env');
const ROOT_ENV_PATH = path.resolve(CONFIG_DIR, '../../../../.env');

for (const envPath of [API_ENV_PATH, ROOT_ENV_PATH]) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath, override: false });
  }
}
