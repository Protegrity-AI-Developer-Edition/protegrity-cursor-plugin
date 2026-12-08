'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { extract } = require('../../src/extract/json');

describe('extract/json', () => {
  test('reads valid json as text format', () => {
    const filePath = path.join(__dirname, '../fixtures/sample.json');
    const result = extract(filePath);

    expect(result.format).toBe('text');
    expect(result.extractor).toBe('json');
    expect(result.content).toContain('"ssn": "456-78-9012"');
  });

  test('rejects invalid json', () => {
    const tempPath = path.join(os.tmpdir(), `protegrity-bad-json-${Date.now()}.json`);
    fs.writeFileSync(tempPath, '{not json', 'utf8');

    expect(() => extract(tempPath)).toThrow(SyntaxError);
    fs.unlinkSync(tempPath);
  });
});
