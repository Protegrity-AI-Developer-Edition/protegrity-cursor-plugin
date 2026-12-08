'use strict';

const path = require('path');
const { extractFile } = require('../../src/extract');
const { isSupportedFormat, getUnsupportedReason } = require('../../src/lib/formats');

describe('extract/index', () => {
  test('routes supported files to the correct extractor', () => {
    const filePath = path.join(__dirname, '../fixtures/sample.json');
    const result = extractFile(filePath);
    expect(result.extractor).toBe('json');
  });

  test('throws a clear error for unsupported formats', () => {
    expect(isSupportedFormat('/tmp/report.pdf')).toBe(false);
    expect(getUnsupportedReason('/tmp/report.pdf')).toContain('not supported by the Protegrity Discovery API');
  });
});
