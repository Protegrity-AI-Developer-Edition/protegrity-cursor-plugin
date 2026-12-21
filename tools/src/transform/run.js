#!/usr/bin/env node
'use strict';

const { redactFile } = require('./redact');
const { readInput, writeOutput, writeError } = require('../lib/cli');

async function main() {
  try {
    const input = await readInput();
    const filePath = input.file || input.filePath;
    if (!filePath) {
      throw new Error('Missing required input: file path (--file or JSON {"file": "..."})');
    }

    const result = await redactFile(filePath, {
      outputPath: input.output || input.outputPath,
      scoreThreshold: input.scoreThreshold,
      columns: input.columns,
      showProgress: !input.noProgress,
    });
    writeOutput(result);
  } catch (error) {
    writeError(error);
    process.exitCode = error.code === 'UNSUPPORTED_FORMAT' ? 2 : 1;
  }
}

if (require.main === module) {
  main();
}

module.exports = { main };
