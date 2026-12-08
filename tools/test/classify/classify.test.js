'use strict';

const {
  buildReport,
  classifyExtracted,
  chunkText,
  chunkTextWithOffsets,
  chunkTabular,
  mergeClassifications,
  mergeTabularClassifications,
  MAX_CHUNK_BYTES,
} = require('../../src/classify/classify');

jest.mock('../../src/lib/discovery', () => ({
  classifyText: jest.fn(),
  classifyTabular: jest.fn(),
  getDiscoveryEndpoints: jest.fn(() => ({
    classifyEndpoint: 'http://localhost:8580/pty/data-discovery/v2/classify/text',
    classifyTabularEndpoint: 'http://localhost:8580/pty/data-discovery/v2/classify/tabular',
    transformEndpoint: 'http://localhost:8580/pty/data-discovery/v2/transform/label',
  })),
  DEFAULT_TIMEOUT_MS: 30000,
}));

const discovery = require('../../src/lib/discovery');

describe('classify/classify', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('buildReport maps entities to sensitivity and compliance', () => {
    const report = buildReport({
      filePath: '/tmp/sample.csv',
      extension: '.csv',
      format: 'tabular',
      extractor: 'csv',
      scoreThreshold: 0.7,
      classifications: {
        SOCIAL_SECURITY_ID: [{
          score: 0.95,
          location: { column_name: 'ssn', column_index: 1 },
          rows_processed: 2,
        }],
      },
    });

    expect(report.sensitivity_level).toBe('restricted');
    expect(report.compliance).toEqual(['CCPA', 'GDPR']);
    expect(report.recommended_action).toBe('tokenize');
    expect(report.entities[0].column_name).toBe('ssn');
  });

  test('classifyExtracted uses tabular endpoint for csv content', async () => {
    discovery.classifyTabular.mockResolvedValue({
      classifications: {
        SOCIAL_SECURITY_ID: [{
          score: 0.95,
          location: { column_name: 'ssn', column_index: 1 },
          rows_processed: 2,
        }],
      },
      providers: [],
    });

    const report = await classifyExtracted({
      filePath: '/tmp/sample.csv',
      extension: '.csv',
      format: 'tabular',
      content: 'name,ssn\nJohn,123-45-6789\n',
      extractor: 'csv',
    }, {
      conf: { data_discovery: { classify_endpoint: 'http://localhost:8580/pty/data-discovery/v2/classify/text' } },
    });

    expect(discovery.classifyTabular).toHaveBeenCalled();
    expect(report.entity_count).toBe(1);
    expect(report.sensitivity_level).toBe('restricted');
  });

  test('classifyExtracted uses text endpoint for plain text content', async () => {
    discovery.classifyText.mockResolvedValue({
      classifications: {
        PASSWORD: [{
          score: 0.99,
          location: { start_index: 12, end_index: 28 },
        }],
      },
      providers: [],
    });

    const report = await classifyExtracted({
      filePath: '/tmp/sample.env',
      extension: '.env',
      format: 'text',
      content: 'DB_PASSWORD=super-secret-123',
      extractor: 'txt',
    }, {
      conf: { data_discovery: { classify_endpoint: 'http://localhost:8580/pty/data-discovery/v2/classify/text' } },
    });

    expect(discovery.classifyText).toHaveBeenCalled();
    expect(report.entities[0].sample).toBe('super-secret-123');
    expect(report.recommended_action).toBe('redact');
    expect(report.profile_filter_applied).toBe(false);
  });

  test('classifyExtracted can optionally apply hook profile filtering', async () => {
    discovery.classifyText.mockResolvedValue({
      classifications: {
        PASSWORD: [{
          score: 0.99,
          location: { start_index: 12, end_index: 28 },
        }],
        EMAIL_ADDRESS: [{
          score: 0.99,
          location: { start_index: 0, end_index: 16 },
        }],
      },
      providers: [],
    });

    const report = await classifyExtracted({
      filePath: '/tmp/sample.txt',
      extension: '.txt',
      format: 'text',
      content: 'admin@example.com secret',
      extractor: 'txt',
    }, {
      applyProfileFilter: true,
      enabledCategories: new Set(['PASSWORD']),
      conf: { data_discovery: { classify_endpoint: 'http://localhost:8580/pty/data-discovery/v2/classify/text' } },
    });

    expect(report.entity_count).toBe(1);
    expect(report.entities_found).toEqual(['PASSWORD']);
    expect(report.profile_filter_applied).toBe(true);
  });

  test('classifyExtracted reports chunks_processed', async () => {
    discovery.classifyText.mockResolvedValue({
      classifications: {},
      providers: [],
    });

    const report = await classifyExtracted({
      filePath: '/tmp/tiny.txt',
      extension: '.txt',
      format: 'text',
      content: 'hello world',
      extractor: 'txt',
    }, {
      conf: { data_discovery: { classify_endpoint: 'http://localhost:8580/pty/data-discovery/v2/classify/text' } },
    });

    expect(report.chunks_processed).toBe(1);
  });

  test('classifyExtracted splits large text into multiple chunks', async () => {
    discovery.classifyText.mockResolvedValue({
      classifications: {
        EMAIL_ADDRESS: [{
          score: 0.99,
          location: { start_index: 0, end_index: 20 },
        }],
      },
      providers: [{ name: 'Pattern Provider' }],
    });

    const line = 'user@example.com and some padding text here\n';
    const bigContent = line.repeat(500);

    const report = await classifyExtracted({
      filePath: '/tmp/big.txt',
      extension: '.txt',
      format: 'text',
      content: bigContent,
      extractor: 'txt',
    }, {
      conf: { data_discovery: { classify_endpoint: 'http://localhost:8580/pty/data-discovery/v2/classify/text' } },
    });

    expect(report.chunks_processed).toBeGreaterThan(1);
    expect(discovery.classifyText).toHaveBeenCalledTimes(report.chunks_processed);
    expect(report.entities_found).toContain('EMAIL_ADDRESS');
  });

  test('classifyExtracted splits large CSV and merges tabular results', async () => {
    discovery.classifyTabular.mockResolvedValue({
      classifications: {
        EMAIL_ADDRESS: [{
          score: 0.95,
          rows_processed: 5,
          location: { column_name: 'email', column_index: 1 },
        }],
      },
      providers: [{ name: 'Context Provider' }],
    });

    const header = 'name,email\n';
    const row = 'John Doe,john@example.com\n';
    const bigCsv = header + row.repeat(500);

    const report = await classifyExtracted({
      filePath: '/tmp/big.csv',
      extension: '.csv',
      format: 'tabular',
      content: bigCsv,
      extractor: 'csv',
    }, {
      conf: { data_discovery: { classify_endpoint: 'http://localhost:8580/pty/data-discovery/v2/classify/text' } },
    });

    expect(report.chunks_processed).toBeGreaterThan(1);
    expect(discovery.classifyTabular).toHaveBeenCalledTimes(report.chunks_processed);
    expect(report.entities_found).toContain('EMAIL_ADDRESS');
  });
});

describe('chunkText', () => {
  test('small content fits in one chunk', () => {
    const chunks = chunkText('hello world');
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toBe('hello world');
  });

  test('splits large content by lines without exceeding limit', () => {
    const line = 'x'.repeat(100) + '\n';
    const content = line.repeat(200);
    const chunks = chunkText(content, 500);

    for (const chunk of chunks) {
      expect(Buffer.byteLength(chunk, 'utf8')).toBeLessThanOrEqual(500);
    }
    const reassembled = chunks.join('\n');
    expect(reassembled.replace(/\n$/, '')).toBe(content.replace(/\n$/, ''));
  });

  test('single line larger than limit becomes its own chunk', () => {
    const bigLine = 'a'.repeat(2000);
    const content = 'small\n' + bigLine + '\nsmall2';
    const chunks = chunkText(content, 500);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks.some((c) => c.includes(bigLine))).toBe(true);
  });
});

describe('chunkTextWithOffsets', () => {
  test('every chunk starts at its true position in the original text', () => {
    const content = Array.from({ length: 120 }, (_, i) => `line-${i}-${'y'.repeat(40)}`).join('\n');
    const chunks = chunkTextWithOffsets(content, 500);

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(content.slice(chunk.offset, chunk.offset + chunk.text.length)).toBe(chunk.text);
    }
  });

  test('leading empty lines are kept so positions do not shift', () => {
    const content = '\n'.repeat(20) + 'contact jane@example.com';
    const [chunk] = chunkTextWithOffsets(content);

    expect(chunk.offset).toBe(0);
    expect(content.slice(chunk.offset, chunk.offset + chunk.text.length)).toBe(content);
  });

  test('text of only whitespace produces no chunks', () => {
    expect(chunkTextWithOffsets('\n\n  \n')).toHaveLength(0);
    expect(chunkTextWithOffsets('')).toHaveLength(0);
  });
});

describe('classifyExtracted position translation (text)', () => {
  const discovery = require('../../src/lib/discovery');

  test('positions found in a later chunk point at the original text', async () => {
    const secret = 'jane.doe@example.com';
    const content = `${'x'.repeat(9720)}\ncontact ${secret} now`;
    const start = content.indexOf(secret);

    discovery.classifyText.mockReset();
    discovery.classifyText
      .mockResolvedValueOnce({ classifications: {} })
      .mockImplementationOnce(async (_url, chunkText) => {
        const local = chunkText.indexOf(secret);
        return {
          classifications: {
            EMAIL_ADDRESS: [{ score: 0.99, location: { start_index: local, end_index: local + secret.length } }],
          },
        };
      });

    const report = await classifyExtracted({
      content,
      format: 'text',
      filePath: 'x.txt',
      extension: '.txt',
      extractor: 'txt',
    });

    expect(discovery.classifyText).toHaveBeenCalledTimes(2);
    const hit = report.classifications.EMAIL_ADDRESS[0];
    expect(hit.location.start_index).toBe(start);
    expect(hit.location.end_index).toBe(start + secret.length);
    expect(content.slice(hit.location.start_index, hit.location.end_index)).toBe(secret);
  });

  test('positions after leading empty lines point at the original text', async () => {
    const secret = 'jane.doe@example.com';
    const content = `${'\n'.repeat(20)}contact ${secret}`;
    const start = content.indexOf(secret);

    discovery.classifyText.mockReset();
    discovery.classifyText.mockImplementation(async (_url, chunkText) => {
      const local = chunkText.indexOf(secret);
      return {
        classifications: {
          EMAIL_ADDRESS: [{ score: 0.99, location: { start_index: local, end_index: local + secret.length } }],
        },
      };
    });

    const report = await classifyExtracted({
      content,
      format: 'text',
      filePath: 'x.txt',
      extension: '.txt',
      extractor: 'txt',
    });

    const hit = report.classifications.EMAIL_ADDRESS[0];
    expect(content.slice(hit.location.start_index, hit.location.end_index)).toBe(secret);
    expect(hit.location.start_index).toBe(start);
  });
});

describe('chunkTabular', () => {
  test('small CSV fits in one chunk with header', () => {
    const csv = 'name,email\nJohn,john@test.com\n';
    const chunks = chunkTabular(csv);
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toContain('name,email');
  });

  test('every chunk starts with the header row', () => {
    const header = 'name,email,phone';
    const row = 'John Doe,john@example.com,+1-555-1234';
    const csv = header + '\n' + (row + '\n').repeat(200);
    const chunks = chunkTabular(csv, 500);

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.startsWith(header)).toBe(true);
    }
  });

  test('no chunk exceeds the byte limit (except header + one row)', () => {
    const header = 'col1,col2';
    const row = 'data_' + 'x'.repeat(50) + ',value';
    const csv = header + '\n' + (row + '\n').repeat(100);
    const chunks = chunkTabular(csv, 500);

    for (const chunk of chunks) {
      const headerPlusOneRow = header + '\n' + row;
      const maxAllowed = Math.max(500, Buffer.byteLength(headerPlusOneRow, 'utf8'));
      expect(Buffer.byteLength(chunk, 'utf8')).toBeLessThanOrEqual(maxAllowed);
    }
  });
});

describe('mergeClassifications (text)', () => {
  test('merges entities from multiple chunks', () => {
    const results = [
      { classifications: { EMAIL_ADDRESS: [{ score: 0.99 }] } },
      { classifications: { EMAIL_ADDRESS: [{ score: 0.95 }], PHONE_NUMBER: [{ score: 0.9 }] } },
    ];
    const merged = mergeClassifications(results);

    expect(merged.EMAIL_ADDRESS).toHaveLength(2);
    expect(merged.PHONE_NUMBER).toHaveLength(1);
  });
});

describe('mergeTabularClassifications', () => {
  test('aggregates rows_processed and weighted scores across chunks', () => {
    const results = [
      {
        _chunkDataRows: 50,
        classifications: {
          EMAIL_ADDRESS: [{
            score: 1.0,
            location: { column_name: 'email', column_index: 1 },
          }],
        },
      },
      {
        _chunkDataRows: 50,
        classifications: {
          EMAIL_ADDRESS: [{
            score: 0.9,
            location: { column_name: 'email', column_index: 1 },
          }],
        },
      },
    ];
    const merged = mergeTabularClassifications(results);

    expect(merged.EMAIL_ADDRESS).toHaveLength(1);
    expect(merged.EMAIL_ADDRESS[0].rows_processed).toBe(100);
    expect(merged.EMAIL_ADDRESS[0].score).toBeCloseTo(0.95);
  });
});
