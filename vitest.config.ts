import { resolve } from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@': resolve(__dirname, './src') },
  },
  test: {
    environment: 'node',
    // marketing/ is a separate Worker, mobile/ the phone app (React Native): each has its own package and test run.
    exclude: ['**/node_modules/**', 'marketing/**', 'mobile/**'],
    coverage: {
      provider: 'v8',
      include: ['src/lib/**'],
      exclude: ['src/lib/server/**'],
    },
  },
});
