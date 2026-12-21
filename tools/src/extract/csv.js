'use strict';

const fs = require('fs');
const path = require('path');
const { normalizeExtension } = require('../lib/formats');
const { parseCSVRow, escapeCSVField, splitCSVRows } = require('../lib/csv');

function filterColumns(csvContent, columns) {
  if (!columns || columns.length === 0) return csvContent;

  const rows = splitCSVRows(csvContent);
  if (rows.length === 0) return csvContent;

  const headerFields = parseCSVRow(rows[0]).map((h) => h.trim());
  const indices = columns
    .map((col) => headerFields.indexOf(col.trim()))
    .filter((i) => i !== -1);

  if (indices.length === 0) {
    const err = new Error(
      `None of the specified columns (${columns.join(', ')}) found in CSV. ` +
      `Available columns: ${headerFields.join(', ')}`,
    );
    err.code = 'INVALID_COLUMNS';
    throw err;
  }

  return rows
    .map((row) => {
      const fields = parseCSVRow(row);
      return indices.map((i) => escapeCSVField(fields[i] ?? '')).join(',');
    })
    .join('\n') + '\n';
}

function extract(filePath, options = {}) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const extension = normalizeExtension(filePath);
  let content = extension === '.tsv' ? raw.replace(/\t/g, ',') : raw;

  if (options.columns) {
    content = filterColumns(content, options.columns);
  }

  return {
    filePath,
    extension,
    format: 'tabular',
    content,
    extractor: 'csv',
    columns_filtered: options.columns || null,
  };
}

module.exports = { extract, filterColumns };
