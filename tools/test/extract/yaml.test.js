'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { extract } = require('../../src/extract/yaml');

describe('extract/yaml', () => {
  test('reads yaml files as text format', () => {
    const tempPath = path.join(os.tmpdir(), `protegrity-sample-${Date.now()}.yaml`);
    fs.writeFileSync(tempPath, 'user: Jane Doe\nssn: 456-78-9012\n', 'utf8');

    const result = extract(tempPath);
    expect(result.format).toBe('text');
    expect(result.extractor).toBe('yaml');
    expect(result.content).toContain('Jane Doe');

    fs.unlinkSync(tempPath);
  });
});
