#!/usr/bin/env node
'use strict';

/**
 * Scan any file (including source code) for PII by sending its content
 * directly to the Discovery API as plain text. Unlike classify/run.js,
 * this tool does NOT enforce a file extension allowlist — it sends
 * whatever content you give it.
 *
 * Usage:
 *   node tools/src/scan/run.js --file /path/to/file.ts
 *   node tools/src/scan/run.js --file /path/to/file.py --score-threshold 0.8
 */

const fs = require('node:fs');
const path = require('node:path');
const { readInput, writeOutput, writeError } = require('../lib/cli');
const { classifyText, getDiscoveryEndpoints, DEFAULT_TIMEOUT_MS } = require('../lib/discovery');
const { loadConf } = require('../lib/config');
const { assessEntityTypes } = require('../assess/assess');

const MAX_CHUNK_BYTES = 9728;

function chunkText(content, maxBytes = MAX_CHUNK_BYTES) {
  const lines = content.split('\n');
  const chunks = [];
  let current = '';

  for (const line of lines) {
    const candidate = current ? current + '\n' + line : line;
    if (Buffer.byteLength(candidate, 'utf8') > maxBytes && current) {
      chunks.push(current);
      current = line;
    } else {
      current = candidate;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function flattenEntities(classifications, content) {
  const entities = [];
  for (const [entityType, hits] of Object.entries(classifications || {})) {
    for (const hit of hits) {
      const start = hit.location?.start_index ?? 0;
      const end = hit.location?.end_index ?? 0;
      entities.push({
        type: entityType,
        score: hit.score ?? null,
        location: hit.location || null,
        sample: content.slice(start, end),
      });
    }
  }
  return entities.sort((a, b) => a.type.localeCompare(b.type));
}

async function scanFile(filePath, opts = {}) {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`File not found: ${resolved}`);
  }

  const content = fs.readFileSync(resolved, 'utf8');
  if (!content.trim()) {
    return {
      ok: true,
      file: resolved,
      entity_count: 0,
      entities: [],
      classifications: {},
      message: 'File is empty',
    };
  }

  const conf = loadConf();
  const endpoints = getDiscoveryEndpoints(conf);
  const scoreThreshold = opts.scoreThreshold ?? conf.score_threshold ?? 0.6;

  const chunks = chunkText(content);
  const merged = {};

  for (const chunk of chunks) {
    const result = await classifyText(
      endpoints.classifyEndpoint,
      chunk,
      DEFAULT_TIMEOUT_MS,
      scoreThreshold,
    );

    for (const [entity, hits] of Object.entries(result.classifications || {})) {
      if (!merged[entity]) merged[entity] = [];
      merged[entity].push(...hits);
    }
  }

  const entities = flattenEntities(merged, content);
  const entityTypes = [...new Set(entities.map(e => e.type))];
  const assessment = assessEntityTypes(entityTypes);

  return {
    ok: true,
    file: resolved,
    extension: path.extname(resolved),
    entity_count: entityTypes.length,
    entities,
    classifications: merged,
    entities_found: entityTypes,
    ...assessment,
    chunks_processed: chunks.length,
  };
}

async function main() {
  try {
    const input = await readInput();
    const filePath = input.file || input.filePath;
    if (!filePath) {
      throw new Error('Missing required input: file path (--file)');
    }

    const report = await scanFile(filePath, {
      scoreThreshold: input.scoreThreshold,
    });
    writeOutput(report);
  } catch (error) {
    writeError(error);
    process.exitCode = 1;
  }
}

if (require.main === module) {
  main();
}

module.exports = { scanFile };
