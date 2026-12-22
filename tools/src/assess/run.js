#!/usr/bin/env node
'use strict';

const { assessInput } = require('./assess');
const { readInput, writeOutput, writeError } = require('../lib/cli');

async function main() {
  try {
    const input = await readInput();

    if (input.entities && typeof input.entities === 'string') {
      input.entities = input.entities.split(',').map((item) => item.trim()).filter(Boolean);
    }

    const report = assessInput(input);
    writeOutput(report);
  } catch (error) {
    writeError(error);
    process.exitCode = 1;
  }
}

if (require.main === module) {
  main();
}

module.exports = { main };
