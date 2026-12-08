'use strict';

const { createProgress } = require('../../src/lib/progress');

describe('lib/progress', () => {
  let writes;

  beforeEach(() => {
    writes = [];
    jest.spyOn(process.stderr, 'write').mockImplementation((chunk) => {
      writes.push(String(chunk));
      return true;
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    delete process.env.PROTEGRITY_NO_PROGRESS;
  });

  test('does nothing when disabled', () => {
    const progress = createProgress('Classifying', 5, { enabled: false });
    progress.tick();
    progress.done();
    expect(writes).toHaveLength(0);
  });

  test('does nothing for a single chunk', () => {
    const progress = createProgress('Classifying', 1, { enabled: true });
    progress.tick();
    progress.done();
    expect(writes).toHaveLength(0);
  });

  test('writes progress lines when enabled', () => {
    const progress = createProgress('Classifying', 3, { enabled: true });
    progress.tick();
    progress.done('Classification complete');

    expect(writes.some((line) => line.includes('Classifying'))).toBe(true);
    expect(writes.some((line) => line.includes('3/3 chunks'))).toBe(true);
    expect(writes.some((line) => line.includes('Classification complete'))).toBe(true);
  });
});
