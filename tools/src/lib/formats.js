'use strict';

const path = require('path');

const EXTRACTOR_BY_EXTENSION = {
  '.txt': 'txt',
  '.log': 'txt',
  '.env': 'txt',
  '.conf': 'txt',
  '.ini': 'txt',
  '.cfg': 'txt',
  '.toml': 'txt',
  '.csv': 'csv',
  '.tsv': 'csv',
  '.json': 'json',
  '.yaml': 'yaml',
  '.yml': 'yaml',
  '.xml': 'xml',
  '.sql': 'sql',
};

const TABULAR_EXTENSIONS = new Set(['.csv', '.tsv']);

const UNSUPPORTED_BINARY_EXTENSIONS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ods',
  '.ppt',
  '.pptx',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.parquet',
  '.avro',
  '.dcm',
  '.hl7',
]);

function normalizeExtension(filePath) {
  const lower = filePath.toLowerCase();
  const basename = path.basename(lower);

  if (basename === '.env' || basename.startsWith('.env.')) {
    return '.env';
  }

  return path.extname(lower);
}

function getExtractorName(filePath) {
  return EXTRACTOR_BY_EXTENSION[normalizeExtension(filePath)] || null;
}

function isTabularExtension(filePath) {
  return TABULAR_EXTENSIONS.has(normalizeExtension(filePath));
}

function isSupportedFormat(filePath) {
  return Boolean(getExtractorName(filePath));
}

function getUnsupportedReason(filePath) {
  const ext = normalizeExtension(filePath);

  if (UNSUPPORTED_BINARY_EXTENSIONS.has(ext)) {
    return (
      `File format "${ext}" is not supported by the Protegrity Discovery API. ` +
      'The API accepts plain text and CSV content. Provide a supported text-based file ' +
      '(.txt, .csv, .tsv, .json, .yaml, .sql, .env, .log, .xml, .conf, .ini, .toml).'
    );
  }

  if (!ext) {
    return 'File has no extension. Use a supported text-based file extension.';
  }

  return (
    `File format "${ext}" is not supported by the Protegrity Discovery API. ` +
    'Supported formats: .txt, .csv, .tsv, .json, .yaml, .yml, .xml, .sql, .env, .log, .conf, .ini, .cfg, .toml.'
  );
}

function listSupportedExtensions() {
  return Object.keys(EXTRACTOR_BY_EXTENSION).sort();
}

module.exports = {
  EXTRACTOR_BY_EXTENSION,
  TABULAR_EXTENSIONS,
  normalizeExtension,
  getExtractorName,
  isTabularExtension,
  isSupportedFormat,
  getUnsupportedReason,
  listSupportedExtensions,
};
