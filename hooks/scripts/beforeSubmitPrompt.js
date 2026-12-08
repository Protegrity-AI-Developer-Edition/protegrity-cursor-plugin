#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const SCRIPTS_LIB = path.join(__dirname, '..', '..', 'tools', 'src', 'lib');
const {
  getDiscoveryEndpoints,
  getDiscoveryPort,
  classifyText,
  DEFAULT_TIMEOUT_MS,
} = require(path.join(SCRIPTS_LIB, 'discovery'));
const { redactByClassifications } = require(path.join(SCRIPTS_LIB, 'redact'));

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

function respond(payload) {
  process.stdout.write(JSON.stringify(payload));
}

function loadConf() {
  const raw = fs.readFileSync(CONF_PATH, 'utf8');
  return JSON.parse(raw);
}

function loadConfig() {
  const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
  return JSON.parse(raw);
}

function getEnabledCategories(config) {
  const profileName = config.active_profile;
  const profile = config.profiles?.[profileName];
  if (!profile) {
    throw new Error(`Unknown active_profile: ${profileName}`);
  }
  return new Set(profile.enabled_categories || []);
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

function formatDetectedCategories(matched) {
  return Object.keys(matched).sort().join(', ');
}

function buildBlockMessage(categories, sanitized) {
  return `PII detected: ${categories}\n\nSanitized prompt:\n${sanitized}`;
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

function buildServiceErrorMessage(error, port) {
  return `PII scan is currently unavailable. Please check that the Data Discovery service is running on port ${port} and try again.`;
}

async function main() {
  let discoveryPort = '8580';

  try {
    const inputRaw = await readStdin();
    const input = inputRaw.trim() ? JSON.parse(inputRaw) : {};
    const prompt = input.prompt ?? input.text ?? '';

    if (!String(prompt).trim()) {
      respond({ continue: true });
      return;
    }

    const conf = loadConf();
    const config = loadConfig();
    const { classifyEndpoint } = getDiscoveryEndpoints(conf);
    discoveryPort = getDiscoveryPort(classifyEndpoint);

    const enabledCategories = getEnabledCategories(config);
    if (enabledCategories.size === 0) {
      respond({ continue: true });
      return;
    }

    const text = String(prompt).slice(0, MAX_TEXT_BYTES);
    const classifyResult = await classifyText(classifyEndpoint, text, DEFAULT_TIMEOUT_MS);
    const matched = filterClassifications(classifyResult.classifications, enabledCategories);

    if (Object.keys(matched).length === 0) {
      respond({ continue: true });
      return;
    }

    const categories = Object.keys(matched).sort();
    const sanitized = redactByClassifications(text, matched);

    writeLog({
      timestamp: new Date().toISOString(),
      session_id: input.conversation_id || input.session_id || null,
      source: 'prompt',
      categories,
    });

    process.stderr.write(
      `[protegrity] PII detected in prompt: ${categories.join(', ')}\n`,
    );

    respond({
      continue: false,
      user_message: buildBlockMessage(formatDetectedCategories(matched), sanitized),
    });
  } catch (error) {
    process.stderr.write(
      `[protegrity] PII scan unavailable (Data Discovery on port ${discoveryPort}): ${error instanceof Error ? error.message : String(error)}\n`,
    );
    respond({ continue: true });
  }
}

main();
