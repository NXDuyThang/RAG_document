const base = require('./jest.config.js');
module.exports = { ...base, setupFiles: [], testPathIgnorePatterns: ['/node_modules/'], testMatch: ['<rootDir>/tests/live/**/*.test.ts'], testTimeout: 120000, maxWorkers: 1 };
