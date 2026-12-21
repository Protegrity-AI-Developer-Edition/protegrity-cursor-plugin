#!/usr/bin/env node
'use strict';

const { classifyFile } = require('./classify');
const { readInput, writeOutput, writeError } = require('../lib/cli');

async function main() {
  try {
    const input = await readInput();
    const filePath = input.file || input.filePath;
    if (!filePath) {
      throw new Error('Missing required input: file path (--file or JSON {"file": "..."})');
    }

    const report = await classifyFile(filePath, {
      scoreThreshold: input.scoreThreshold,
      columns: input.columns,
      showProgress: !input.noProgress,
    });
    writeOutput(report);
  } catch (error) {
    writeError(error);
    process.exitCode = error.code === 'UNSUPPORTED_FORMAT' ? 2 : 1;
  }
}

if (require.main === module) {
  main();
}

module.exports = { main };
