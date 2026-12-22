#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const SCRIPTS_LIB = path.join(__dirname, '..', '..', 'tools', 'src', 'lib');
const {
  getDiscoveryEndpoints,
  classifyText,
  DEFAULT_TIMEOUT_MS,
} = require(path.join(SCRIPTS_LIB, 'discovery'));
const PLUGIN_ROOT = path.join(__dirname, '..', '..');
const CONF_PATH = path.join(PLUGIN_ROOT, 'conf.json');
const CONFIG_PATH = path.join(__dirname, '..', 'pii-hook-config.json');
const MAX_TEXT_BYTES = 10_000;

const LOG_DIR = path.join(PLUGIN_ROOT, '.protegrity-logs');
const LOG_FILE = path.join(LOG_DIR, 'pii-findings.jsonl');

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function loadConf() {
  return JSON.parse(fs.readFileSync(CONF_PATH, 'utf8'));
}

function loadConfig() {
  return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
}

function getProfile(config) {
  const profileName = config.active_profile;
  const profile = config.profiles?.[profileName];
  if (!profile) {
    throw new Error(`Unknown active_profile: ${profileName}`);
  }
  return profile;
}

function getEnabledExtensions(profile) {
  return profile.enabled_extensions || [];
}

function getEnabledCategories(profile) {
  return new Set(profile.enabled_categories || []);
}

function fileMatchesExtensions(filePath, extensions) {
  if (extensions.includes('*')) {
    return true;
  }
  if (extensions.length === 0) {
    return false;
  }
  const lower = filePath.toLowerCase();
  return extensions.some((ext) => {
    if (ext === '.env') {
      const basename = path.basename(lower);
      return basename === '.env' || basename.startsWith('.env.');
    }
    return lower.endsWith(ext);
  });
}

function filterClassifications(classifications, enabledCategories) {
  const matched = {};
  for (const [entity, hits] of Object.entries(classifications || {})) {
    if (enabledCategories.has(entity) && Array.isArray(hits) && hits.length > 0) {
      matched[entity] = hits;
    }
  }
  return matched;
}

function extractEditText(edits) {
  if (!Array.isArray(edits) || edits.length === 0) {
    return '';
  }
  return edits
    .map((edit) => edit.new_string || '')
    .filter((s) => s.trim().length > 0)
    .join('\n');
}

function ensureLogDir() {
  if (!fs.existsSync(LOG_DIR)) {
    fs.mkdirSync(LOG_DIR, { recursive: true });
  }
}

function writeLog(entry) {
  ensureLogDir();
  fs.appendFileSync(LOG_FILE, JSON.stringify(entry, null, 2) + '\n', 'utf8');
}

async function main() {
  try {
    const inputRaw = await readStdin();
    const input = inputRaw.trim() ? JSON.parse(inputRaw) : {};
    const filePath = input.file_path || '';
    const edits = input.edits || [];

    if (!filePath || edits.length === 0) {
      return;
    }

    const config = loadConfig();
    const profile = getProfile(config);

    const enabledExtensions = getEnabledExtensions(profile);
    if (!fileMatchesExtensions(filePath, enabledExtensions)) {
      return;
    }

    const enabledCategories = getEnabledCategories(profile);
    if (enabledCategories.size === 0) {
      return;
    }

    const editText = extractEditText(edits).slice(0, MAX_TEXT_BYTES);
    if (!editText.trim()) {
      return;
    }

    const conf = loadConf();
    const { classifyEndpoint } = getDiscoveryEndpoints(conf);

    const classifyResult = await classifyText(classifyEndpoint, editText, DEFAULT_TIMEOUT_MS);
    const matched = filterClassifications(classifyResult.classifications, enabledCategories);

    if (Object.keys(matched).length === 0) {
      return;
    }

    const categories = Object.keys(matched).sort();

    writeLog({
      timestamp: new Date().toISOString(),
      session_id: input.conversation_id || input.session_id || null,
      source: 'file_edit',
      file: filePath,
      categories,
      edit_count: edits.length,
    });

    const warning = `PII detected in ${path.basename(filePath)}: ${categories.join(', ')}`;
    process.stderr.write(`[protegrity] ${warning}\n`);
  } catch {
    // Fail open -- do not disrupt the agent workflow
  }
}

main();
