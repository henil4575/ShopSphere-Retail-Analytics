import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globalSetup: './test/database.js',
    setupFiles: './test/setup.js',
    env: { NODE_ENV: 'test', UPLOAD_DIR: '/tmp/shopsphere-test-uploads' },
    hookTimeout: 60_000,
    testTimeout: 20_000,
  },
})
