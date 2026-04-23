/** @type {import('jest').Config} */
module.exports = {
  
  preset: 'ts-jest',
  testEnvironment: 'node',

  // .......................
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts'],

  // Extend timeout for real DB operations
  testTimeout: 15000,

  // Run test files serially — prevents race conditions on shared DB rows
  maxWorkers: 1,

  // Runs ONCE before the whole suite — loads .env.test + runs prisma migrate deploy
  globalSetup: '<rootDir>/tests/setup.ts',

  // Runs before each test FILE — injects .env.test vars into process.env
  // so that src/db/prisma.client.ts picks up the test DATABASE_URL
  setupFiles: ['<rootDir>/tests/env.ts'],

  // ts-jest config — relax strict checks that don't apply to test files
  transform: {
    '^.+\\.ts$': ['ts-jest', {
      tsconfig: {
        strict: true,
        esModuleInterop: true,
        noUnusedLocals: false,
        noUnusedParameters: false,
        noImplicitReturns: false,
        exactOptionalPropertyTypes: false,
      },
    }],
  },
};
