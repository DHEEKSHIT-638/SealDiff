import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    fileParallelism: false,
    projects: [
      {
        test: {
          name: 'core',
          include: ['packages/core/tests/**/*.test.js'],
          environment: 'node'
        }
      },
      {
        test: {
          name: 'api',
          include: ['apps/api/tests/**/*.test.js'],
          environment: 'node'
        }
      },
      {
        test: {
          name: 'cli',
          include: ['apps/cli/tests/**/*.test.js'],
          environment: 'node'
        }
      },
      {
        extends: './apps/web/vite.config.js',
        test: {
          name: 'web',
          include: ['apps/web/tests/**/*.test.{js,jsx}'],
          environment: 'jsdom',
          setupFiles: ['./apps/web/tests/setup.js']
        }
      }
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['packages/core/src/**/*.js', 'apps/*/src/**/*.{js,jsx}']
    }
  }
});
