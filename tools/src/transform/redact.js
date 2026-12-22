'use strict';

const fs = require('fs');
const path = require('path');
const { extractFile } = require('../extract');
const { classifyFile } = require('../classify/classify');
const { parseCSVRow, escapeCSVField, splitCSVRows } = require('../lib/csv');

function buildOutputPath(filePath, outputPath) {
  if (outputPath) {
    return path.resolve(outputPath);
  }

  const parsed = path.parse(filePath);
  return path.join(parsed.dir, `${parsed.name}.redacted${parsed.ext || '.txt'}`);
}

// Discovery's email match can start at the label in front of the address, because
// "=" is legal in an email's local part. So "customer=jane@example.org" or
// "ALERT_EMAIL=ops@example.org" comes back as one email span that includes the label,
// and redacting it would delete the label too. Move the start of such a span past
// the "label=" so only the address is replaced.
const EMAIL_LABEL = /^[A-Za-z_][A-Za-z0-9_.-]*=(?=[^=\s]*@)/;

function trimEmailLabel(content, span) {
  if (span.label !== '[EMAIL_ADDRESS]') return span;
  const match = EMAIL_LABEL.exec(content.slice(span.start, span.end));
  return match ? { ...span, start: span.start + match[0].length } : span;
}

function redactText(content, entities) {
  // Discovery can return overlapping spans (for example an email address and the
  // domain inside it). Replacing both by their original offsets corrupts the text,
  // because the first replacement changes the length the second one relies on.
  // So: drop invalid spans, merge overlapping ones into a single span, then replace.
  const spans = entities
    .filter((e) => e.location && e.location.start_index != null && e.location.end_index != null)
    .map((e) => ({
      start: e.location.start_index,
      end: e.location.end_index,
      label: `[${e.type}]`,
    }))
    .filter((s) => s.start >= 0 && s.end <= content.length && s.start < s.end)
    .map((s) => trimEmailLabel(content, s))
    .filter((s) => s.start < s.end)
    .sort((a, b) => a.start - b.start || b.end - a.end);

  const merged = [];
  for (const span of spans) {
    const last = merged[merged.length - 1];
    if (last && span.start < last.end) {
      // Overlap: widen the merged span; the label of the widest original span wins.
      if (span.end - span.start > last.width) {
        last.label = span.label;
        last.width = span.end - span.start;
      }
      last.end = Math.max(last.end, span.end);
    } else {
      merged.push({ ...span, width: span.end - span.start });
    }
  }

  let result = content;
  for (let i = merged.length - 1; i >= 0; i -= 1) {
    const { start, end, label } = merged[i];
    result = result.slice(0, start) + label + result.slice(end);
  }
  return result;
}

function redactTabular(content, entities) {
  const rows = splitCSVRows(content);
  if (rows.length === 0) return content;

  const headerFields = parseCSVRow(rows[0]).map((h) => h.trim());
  const columnsToRedact = new Map();

  for (const e of entities) {
    const colName = e.column_name ?? e.location?.column_name;
    if (colName != null) {
      const idx = headerFields.indexOf(colName);
      if (idx !== -1) columnsToRedact.set(idx, e.type);
    } else if (e.column_index != null && e.column_index < headerFields.length) {
      columnsToRedact.set(e.column_index, e.type);
    }
  }

  if (columnsToRedact.size === 0) return content;

  const redactedRows = rows.map((row, rowIdx) => {
    if (rowIdx === 0) return row;
    const fields = parseCSVRow(row);
    for (const [colIdx, entityType] of columnsToRedact) {
      if (colIdx < fields.length && fields[colIdx].trim()) {
        fields[colIdx] = `[${entityType}]`;
      }
    }
    return fields.map(escapeCSVField).join(',');
  });

  return redactedRows.join('\n') + '\n';
}

async function redactFile(filePath, options = {}) {
  const columns = options.columns
    ? (Array.isArray(options.columns)
      ? options.columns
      : options.columns.split(',').map((c) => c.trim()))
    : undefined;

  const extracted = extractFile(filePath);

  const classification = await classifyFile(filePath, {
    scoreThreshold: options.scoreThreshold,
    columns,
    showProgress: options.showProgress,
    progressLabel: 'Redacting',
  });

  const redactedContent = extracted.format === 'tabular'
    ? redactTabular(extracted.content, classification.entities)
    : redactText(extracted.content, classification.entities);

  const outputPath = buildOutputPath(
    path.resolve(filePath),
    options.outputPath,
  );

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, redactedContent, 'utf8');

  return {
    ok: true,
    file: path.resolve(filePath),
    output_file: outputPath,
    extension: extracted.extension,
    format: extracted.format,
    entity_count: classification.entity_count,
    entities_found: classification.entities_found,
    entities: classification.entities,
  };
}

module.exports = {
  buildOutputPath,
  redactText,
  redactTabular,
  redactFile,
};
