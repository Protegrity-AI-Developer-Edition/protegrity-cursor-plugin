'use strict';

const {
  classifyText,
  classifyTabular,
  getDiscoveryEndpoints,
  DEFAULT_TIMEOUT_MS,
} = require('../lib/discovery');
const {
  loadConf,
  getEnabledCategories,
  filterClassifications,
} = require('../lib/config');
const { assessEntityTypes } = require('../assess/assess');
const { extractFile } = require('../extract');
const { createProgress } = require('../lib/progress');
const { splitCSVRows } = require('../lib/csv');

const MAX_CHUNK_BYTES = 9728; // 9.5 KB — 5% below the Discovery API's 10 KB limit

function flattenEntities(classifications, content, format) {
  const entities = [];

  for (const [entityType, hits] of Object.entries(classifications || {})) {
    for (const hit of hits) {
      const entry = {
        type: entityType,
        score: hit.score ?? null,
        location: hit.location || null,
      };

      if (format === 'text' && hit.location) {
        const start = hit.location.start_index ?? 0;
        const end = hit.location.end_index ?? 0;
        entry.sample = content.slice(start, end);
      }

      if (format === 'tabular' && hit.location) {
        entry.column_name = hit.location.column_name ?? null;
        entry.column_index = hit.location.column_index ?? null;
        entry.rows_processed = hit.rows_processed ?? null;
      }

      entities.push(entry);
    }
  }

  return entities.sort((a, b) => a.type.localeCompare(b.type));
}

// Splits text into chunks that fit one Discovery request. Each chunk keeps the
// offset where it starts in the original text, so positions that Discovery
// reports inside a chunk can be translated back to the original text.
// Leading empty lines stay inside the first chunk, otherwise every position
// would shift. Chunks that are only whitespace are not sent.
function chunkTextWithOffsets(content, maxBytes = MAX_CHUNK_BYTES) {
  const lines = content.split('\n');
  const chunks = [];
  let current = null;
  let currentStart = 0;
  let position = 0;

  const flush = () => {
    if (current !== null && current.trim() !== '') {
      chunks.push({ text: current, offset: currentStart });
    }
  };

  for (const line of lines) {
    if (current === null) {
      current = line;
      currentStart = position;
    } else {
      const candidate = current + '\n' + line;
      if (Buffer.byteLength(candidate, 'utf8') > maxBytes && current !== '') {
        flush();
        current = line;
        currentStart = position;
      } else {
        current = candidate;
      }
    }
    position += line.length + 1; // +1 for the newline removed by split
  }
  flush();
  return chunks;
}

function chunkText(content, maxBytes = MAX_CHUNK_BYTES) {
  return chunkTextWithOffsets(content, maxBytes).map((chunk) => chunk.text);
}

function chunkTabular(content, maxBytes = MAX_CHUNK_BYTES) {
  const rows = splitCSVRows(content);
  const header = rows[0] || '';
  const dataRows = rows.slice(1);
  const chunks = [];
  let current = header;

  for (const row of dataRows) {
    const candidate = current + '\n' + row;
    if (Buffer.byteLength(candidate, 'utf8') > maxBytes && current !== header) {
      chunks.push(current);
      current = header + '\n' + row;
    } else {
      current = candidate;
    }
  }
  if (current && current !== header) chunks.push(current);
  if (chunks.length === 0 && dataRows.length === 0) chunks.push(header);
  return chunks;
}

// Moves a hit's position from chunk coordinates to original-text coordinates.
function shiftHit(hit, offset) {
  const location = hit && hit.location;
  if (!offset || !location
    || !Number.isInteger(location.start_index)
    || !Number.isInteger(location.end_index)) {
    return hit;
  }
  return {
    ...hit,
    location: {
      ...location,
      start_index: location.start_index + offset,
      end_index: location.end_index + offset,
    },
  };
}

function mergeClassifications(results) {
  const merged = {};

  for (const result of results) {
    const offset = result._chunkOffset || 0;
    for (const [entityType, hits] of Object.entries(result.classifications || {})) {
      if (!merged[entityType]) {
        merged[entityType] = [];
      }
      merged[entityType].push(...hits.map((hit) => shiftHit(hit, offset)));
    }
  }

  return merged;
}

function mergeTabularClassifications(results) {
  const byKey = {};

  for (const result of results) {
    const rowsInChunk = (result._chunkDataRows || 0);
    for (const [entityType, hits] of Object.entries(result.classifications || {})) {
      for (const hit of hits) {
        const col = hit.location?.column_name ?? hit.location?.column_index ?? 'unknown';
        const key = `${entityType}::${col}`;
        if (!byKey[key]) {
          byKey[key] = {
            entityType,
            totalScore: 0,
            totalRows: 0,
            chunkCount: 0,
            location: hit.location,
            classifiers: hit.classifiers || [],
          };
        }
        byKey[key].totalScore += (hit.score ?? 0) * rowsInChunk;
        byKey[key].totalRows += rowsInChunk;
        byKey[key].chunkCount += 1;
      }
    }
  }

  const merged = {};
  for (const entry of Object.values(byKey)) {
    if (!merged[entry.entityType]) merged[entry.entityType] = [];
    merged[entry.entityType].push({
      score: entry.totalRows > 0 ? entry.totalScore / entry.totalRows : 0,
      rows_processed: entry.totalRows,
      location: entry.location,
      classifiers: entry.classifiers,
    });
  }

  return merged;
}

function mergeProviders(results) {
  const seen = new Set();
  const providers = [];
  for (const r of results) {
    for (const p of r.providers || []) {
      const key = p.name || '';
      if (!seen.has(key)) {
        seen.add(key);
        providers.push(p);
      }
    }
  }
  return providers;
}

function buildReport({
  filePath,
  extension,
  format,
  extractor,
  classifications,
  scoreThreshold,
}) {
  const entityTypes = Object.keys(classifications);
  const assessment = assessEntityTypes(entityTypes);

  return {
    ok: true,
    file: filePath,
    extension,
    format,
    extractor,
    score_threshold: scoreThreshold,
    entity_count: entityTypes.length,
    entities: flattenEntities(classifications, '', format),
    classifications,
    entities_found: assessment.entities_found,
    sensitivity_level: assessment.sensitivity_level,
    compliance: assessment.compliance,
    recommended_action: assessment.recommended_action,
    recommended_protection: assessment.recommended_protection,
    per_entity: assessment.per_entity,
    by_regulation: assessment.by_regulation,
    actions_required: assessment.actions_required,
  };
}

async function classifyChunk(chunkContent, format, endpoints, options) {
  const { scoreThreshold = 0.7, timeoutMs = DEFAULT_TIMEOUT_MS } = options;

  return format === 'tabular'
    ? await classifyTabular(
        endpoints.classifyTabularEndpoint,
        chunkContent,
        timeoutMs,
        scoreThreshold,
      )
    : await classifyText(
        endpoints.classifyEndpoint,
        chunkContent,
        timeoutMs,
        scoreThreshold,
      );
}

async function classifyExtracted(
  extracted,
  {
    scoreThreshold = 0.7,
    applyProfileFilter = false,
    enabledCategories = getEnabledCategories(),
    conf = loadConf(),
    timeoutMs = DEFAULT_TIMEOUT_MS,
    showProgress = false,
    progressLabel = 'Classifying',
  } = {},
) {
  const endpoints = getDiscoveryEndpoints(conf);
  const isTabular = extracted.format === 'tabular';
  const chunks = isTabular
    ? chunkTabular(extracted.content).map((text) => ({ text, offset: 0 }))
    : chunkTextWithOffsets(extracted.content);

  const progress = createProgress(progressLabel, chunks.length, {
    enabled: showProgress,
  });

  const chunkResults = [];
  for (const chunk of chunks) {
    const apiResult = await classifyChunk(chunk.text, extracted.format, endpoints, {
      scoreThreshold,
      timeoutMs,
    });

    if (isTabular) {
      const dataRows = chunk.text.split('\n').filter((l) => l.trim()).length - 1;
      apiResult._chunkDataRows = Math.max(dataRows, 0);
    } else {
      apiResult._chunkOffset = chunk.offset;
    }

    chunkResults.push(apiResult);
    progress.tick();
  }

  progress.done(`${progressLabel} complete`);

  const rawClassifications = isTabular
    ? mergeTabularClassifications(chunkResults)
    : mergeClassifications(chunkResults);

  const classifications = applyProfileFilter
    ? filterClassifications(rawClassifications, enabledCategories)
    : rawClassifications;

  const report = buildReport({
    filePath: extracted.filePath,
    extension: extracted.extension,
    format: extracted.format,
    extractor: extracted.extractor,
    classifications,
    scoreThreshold,
  });

  report.entities = flattenEntities(classifications, extracted.content, extracted.format);
  report.providers = mergeProviders(chunkResults);
  report.profile_filter_applied = applyProfileFilter;
  report.chunks_processed = chunks.length;

  return report;
}

async function classifyFile(filePath, options = {}) {
  const extractOptions = {};
  if (options.columns) {
    extractOptions.columns = Array.isArray(options.columns)
      ? options.columns
      : options.columns.split(',').map((c) => c.trim());
  }
  const extracted = extractFile(filePath, extractOptions);
  return classifyExtracted(extracted, options);
}

module.exports = {
  MAX_CHUNK_BYTES,
  flattenEntities,
  chunkText,
  chunkTextWithOffsets,
  chunkTabular,
  mergeClassifications,
  mergeTabularClassifications,
  buildReport,
  classifyExtracted,
  classifyFile,
};
