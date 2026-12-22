'use strict';

function createProgress(label, total, options = {}) {
  const enabled = options.enabled === true
    && total > 1
    && process.env.PROTEGRITY_NO_PROGRESS !== '1';

  if (!enabled) {
    return {
      tick() {},
      done() {},
    };
  }

  const width = 20;
  let current = 0;
  const useInlineBar = process.stderr.isTTY;

  function render() {
    const pct = Math.min(current / total, 1);
    const filled = Math.round(pct * width);
    const bar = '█'.repeat(filled) + '░'.repeat(width - filled);
    const message = `${label} [${bar}] ${current}/${total} chunks`;

    if (useInlineBar) {
      process.stderr.write(`\r[protegrity] ${message}`);
    } else {
      process.stderr.write(`[protegrity] ${message}\n`);
    }
  }

  return {
    tick() {
      current += 1;
      render();
    },
    done(doneLabel) {
      current = total;
      render();
      if (useInlineBar) {
        process.stderr.write('\n');
      }
      if (doneLabel) {
        process.stderr.write(`[protegrity] ${doneLabel}\n`);
      }
    },
  };
}

module.exports = {
  createProgress,
};
