'use strict';

const path = require('path');
const {
  getExtractorName,
  isSupportedFormat,
  getUnsupportedReason,
} = require('../lib/formats');

const EXTRACTORS = {
  txt: require('./txt'),
  csv: require('./csv'),
  json: require('./json'),
  yaml: require('./yaml'),
  xml: require('./xml'),
  sql: require('./sql'),
};

function extractFile(filePath, options = {}) {
  const resolved = path.resolve(filePath);

  if (!isSupportedFormat(resolved)) {
    const error = new Error(getUnsupportedReason(resolved));
    error.code = 'UNSUPPORTED_FORMAT';
    error.filePath = resolved;
    throw error;
  }

  const extractorName = getExtractorName(resolved);
  return EXTRACTORS[extractorName].extract(resolved, options);
}

module.exports = {
  EXTRACTORS,
  extractFile,
};
