'use strict';

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function parseArgs(argv = process.argv.slice(2)) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--file' || token === '-f') {
      args.file = argv[++i];
    } else if (token === '--output' || token === '-o') {
      args.output = argv[++i];
    } else if (token === '--score-threshold') {
      args.scoreThreshold = Number(argv[++i]);
    } else if (token === '--columns' || token === '-c') {
      args.columns = argv[++i];
    } else if (token === '--no-progress') {
      args.noProgress = true;
    } else if (token === '--entities' || token === '-e') {
      args.entities = argv[++i];
    } else if (token === '--action' || token === '-a') {
      args.action = argv[++i];
    } else if (!token.startsWith('-') && !args.file) {
      args.file = token;
    }
  }
  return args;
}

async function readInput() {
  if (!process.stdin.isTTY) {
    const raw = (await readStdin()).trim();
    if (raw) {
      return JSON.parse(raw);
    }
  }
  return parseArgs();
}

function writeOutput(payload) {
  process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
}

function writeError(error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`[protegrity] ${message}\n`);
  process.stdout.write(`${JSON.stringify({ ok: false, error: message }, null, 2)}\n`);
}

module.exports = {
  readStdin,
  parseArgs,
  readInput,
  writeOutput,
  writeError,
};
