'use strict';

const path = require('path');
const { extract } = require('../../src/extract/sql');

describe('extract/sql', () => {
  test('reads sql files as text format', () => {
    const filePath = path.join(__dirname, '../fixtures/sample.sql');
    const result = extract(filePath);

    expect(result.format).toBe('text');
    expect(result.extractor).toBe('sql');
    expect(result.content).toContain("ssn = '123-45-6789'");
  });
});
