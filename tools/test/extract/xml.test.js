'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { extract } = require('../../src/extract/xml');

describe('extract/xml', () => {
  test('reads xml files as text format', () => {
    const tempPath = path.join(os.tmpdir(), `protegrity-sample-${Date.now()}.xml`);
    fs.writeFileSync(tempPath, '<user><name>Jane Doe</name></user>', 'utf8');

    const result = extract(tempPath);
    expect(result.format).toBe('text');
    expect(result.extractor).toBe('xml');
    expect(result.content).toContain('<name>Jane Doe</name>');

    fs.unlinkSync(tempPath);
  });
});
