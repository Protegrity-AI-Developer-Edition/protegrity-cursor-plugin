'use strict';

const fs = require('fs');
const path = require('path');
const { normalizeExtension } = require('../lib/formats');

function extract(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  JSON.parse(content);

  return {
    filePath,
    extension: normalizeExtension(filePath),
    format: 'text',
    content,
    extractor: 'json',
  };
}

module.exports = { extract };
