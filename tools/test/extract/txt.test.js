'use strict';

const path = require('path');
const { extract } = require('../../src/extract/txt');

describe('extract/txt', () => {
  test('reads plain text files as text format', () => {
    const filePath = path.join(__dirname, '../fixtures/sample.env');
    const result = extract(filePath);

    expect(result.format).toBe('text');
    expect(result.extractor).toBe('txt');
    expect(result.extension).toBe('.env');
    expect(result.content).toContain('DB_PASSWORD=super-secret-123');
  });
});
