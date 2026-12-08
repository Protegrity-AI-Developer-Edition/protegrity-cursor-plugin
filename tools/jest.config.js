// Integration tests call live Protegrity services (e.g. scan -> Discovery on
// localhost:8580). They are skipped by default so `npm test` works offline.
// Run them with: npm run test:integration
const runIntegration = Boolean(process.env.RUN_INTEGRATION);

module.exports = {
  testMatch: ['**/test/**/*.test.js'],
  testEnvironment: 'node',
  testPathIgnorePatterns: runIntegration
    ? ['/node_modules/']
    : ['/node_modules/', '/test/scan/'],
};
