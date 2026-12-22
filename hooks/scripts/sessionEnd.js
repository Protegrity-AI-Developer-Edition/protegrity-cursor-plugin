#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const PLUGIN_ROOT = path.join(__dirname, '..', '..');
const LOG_DIR = path.join(PLUGIN_ROOT, '.protegrity-logs');
const FINDINGS_FILE = path.join(LOG_DIR, 'pii-findings.jsonl');
const AUDIT_FILE = path.join(LOG_DIR, 'session-audits.jsonl');

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function ensureLogDir() {
  if (!fs.existsSync(LOG_DIR)) {
    fs.mkdirSync(LOG_DIR, { recursive: true });
  }
}

function parseFindingsFile(content) {
  if (!content.trim()) {
    return [];
  }

  const entries = [];
  let depth = 0;
  let start = -1;

  for (let i = 0; i < content.length; i++) {
    const char = content[i];
    if (char === '{') {
      if (depth === 0) {
        start = i;
      }
      depth++;
    } else if (char === '}') {
      depth--;
      if (depth === 0 && start >= 0) {
        try {
          entries.push(JSON.parse(content.slice(start, i + 1)));
        } catch {
          // Skip malformed blocks
        }
        start = -1;
      }
    }
  }

  return entries;
}

function loadFindings() {
  if (!fs.existsSync(FINDINGS_FILE)) {
    return [];
  }
  return parseFindingsFile(fs.readFileSync(FINDINGS_FILE, 'utf8'));
}

function filterSessionFindings(findings, sessionId, durationMs) {
  const endTime = Date.now();
  const startTime = endTime - Math.max(durationMs || 0, 0);

  return findings.filter((finding) => {
    if (finding.session_id && sessionId) {
      return finding.session_id === sessionId;
    }

    const ts = Date.parse(finding.timestamp || '');
    if (Number.isNaN(ts)) {
      return false;
    }

    return ts >= startTime && ts <= endTime;
  });
}

function summarizeFindings(findings) {
  const files = new Set();
  const sources = new Set();
  const categoryCounts = {};

  for (const finding of findings) {
    if (finding.file) {
      files.add(finding.file);
    }
    if (finding.source) {
      sources.add(finding.source);
    }
    for (const category of finding.categories || []) {
      categoryCounts[category] = (categoryCounts[category] || 0) + 1;
    }
  }

  return {
    total_findings: findings.length,
    files: [...files].sort(),
    sources: [...sources].sort(),
    category_counts: Object.fromEntries(
      Object.entries(categoryCounts).sort(([a], [b]) => a.localeCompare(b)),
    ),
    findings: findings.map((f) => ({
      timestamp: f.timestamp,
      source: f.source || (f.file ? 'file_edit' : 'unknown'),
      file: f.file || null,
      categories: f.categories || [],
    })),
  };
}

function writeAudit(entry) {
  ensureLogDir();
  fs.appendFileSync(AUDIT_FILE, JSON.stringify(entry, null, 2) + '\n', 'utf8');
}

async function main() {
  try {
    const inputRaw = await readStdin();
    const input = inputRaw.trim() ? JSON.parse(inputRaw) : {};

    const sessionId = input.session_id || input.conversation_id || '';
    const durationMs = Number(input.duration_ms) || 0;
    const reason = input.reason || 'unknown';

    const sessionFindings = filterSessionFindings(loadFindings(), sessionId, durationMs);
    const summary = summarizeFindings(sessionFindings);

    const audit = {
      timestamp: new Date().toISOString(),
      session_id: sessionId,
      reason,
      duration_ms: durationMs,
      is_background_agent: Boolean(input.is_background_agent),
      final_status: input.final_status || null,
      ...summary,
    };

    writeAudit(audit);

    if (summary.total_findings > 0) {
      const parts = [`${summary.total_findings} PII finding(s)`];
      if (summary.files.length > 0) {
        parts.push(`across ${summary.files.length} file(s)`);
      }
      if (summary.sources.length > 0) {
        parts.push(`from ${summary.sources.join(', ')}`);
      }
      const categories = Object.keys(summary.category_counts).join(', ');
      if (categories) {
        parts.push(`[${categories}]`);
      }
      process.stderr.write(`[protegrity] Session ended: ${parts.join(' ')}\n`);
    }
  } catch {
    // Fail open -- session end must not block or disrupt
  }
}

main();
