'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { redactFile, buildOutputPath, redactText, redactTabular } = require('../../src/transform/redact');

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

describe('transform/redact', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('buildOutputPath adds .redacted before extension by default', () => {
    expect(buildOutputPath('/tmp/data.csv')).toBe('/tmp/data.redacted.csv');
  });

  test('redactText replaces entities using start/end indices', () => {
    const content = 'Call me at john@example.com or 555-1234';
    const entities = [
      { type: 'EMAIL_ADDRESS', location: { start_index: 11, end_index: 27 } },
      { type: 'PHONE_NUMBER', location: { start_index: 31, end_index: 39 } },
    ];
    const result = redactText(content, entities);
    expect(result).toBe('Call me at [EMAIL_ADDRESS] or [PHONE_NUMBER]');
  });

  test('redactText redacts a single entity', () => {
    const content = 'SSN: 123-45-6789';
    const entities = [
      { type: 'SOCIAL_SECURITY_ID', location: { start_index: 5, end_index: 16 } },
    ];
    const result = redactText(content, entities);
    expect(result).toBe('SSN: [SOCIAL_SECURITY_ID]');
  });

  test('redactText keeps surrounding text intact when one span sits inside another', () => {
    const content = '    "email": "priya.raman@example.org",\n    "phone": "(312) 555-0142",\n';
    const address = 'priya.raman@example.org';
    const start = content.indexOf(address);
    const domain = content.indexOf('example.org');
    const entities = [
      { type: 'EMAIL_ADDRESS', location: { start_index: start, end_index: start + address.length } },
      { type: 'URL', location: { start_index: domain, end_index: domain + 'example.org'.length } },
    ];
    const result = redactText(content, entities);
    expect(result).toBe('    "email": "[EMAIL_ADDRESS]",\n    "phone": "(312) 555-0142",\n');
  });

  test('redactText merges partially overlapping spans into one redaction', () => {
    const content = 'Contact Jane Doe Smith today';
    const entities = [
      { type: 'PERSON', location: { start_index: 8, end_index: 16 } },
      { type: 'PERSON', location: { start_index: 13, end_index: 22 } },
    ];
    const result = redactText(content, entities);
    expect(result).toBe('Contact [PERSON] today');
  });

  test('redactText ignores spans that fall outside the text', () => {
    const content = 'short text';
    const entities = [
      { type: 'PERSON', location: { start_index: 5, end_index: 500 } },
      { type: 'PERSON', location: { start_index: -3, end_index: 2 } },
    ];
    expect(redactText(content, entities)).toBe('short text');
  });

  test('redactTabular replaces column values with entity labels', () => {
    const csv = 'name,email,age\nJohn,john@test.com,30\nJane,jane@test.com,25';
    const entities = [
      { type: 'PERSON', column_index: 0 },
      { type: 'EMAIL_ADDRESS', column_index: 1 },
    ];
    const result = redactTabular(csv, entities);
    const lines = result.trim().split('\n');
    expect(lines[0]).toBe('name,email,age');
    expect(lines[1]).toBe('[PERSON],[EMAIL_ADDRESS],30');
    expect(lines[2]).toBe('[PERSON],[EMAIL_ADDRESS],25');
  });

  test('redactTabular preserves non-PII columns', () => {
    const csv = 'id,name,status\n1,John,active\n2,Jane,inactive';
    const entities = [
      { type: 'PERSON', column_index: 1 },
    ];
    const result = redactTabular(csv, entities);
    const lines = result.trim().split('\n');
    expect(lines[1]).toBe('1,[PERSON],active');
    expect(lines[2]).toBe('2,[PERSON],inactive');
  });

  test('redactText keeps the label in front of an email when the span includes it', () => {
    const content = 'INFO ticket=4411 customer=jane@example.org opened';
    const start = content.indexOf('customer=');
    const end = start + 'customer=jane@example.org'.length;
    const inner = content.indexOf('jane@');
    const entities = [
      { type: 'EMAIL_ADDRESS', location: { start_index: start, end_index: end } },
      { type: 'EMAIL_ADDRESS', location: { start_index: inner, end_index: end } },
    ];
    expect(redactText(content, entities)).toBe('INFO ticket=4411 customer=[EMAIL_ADDRESS] opened');
  });

  test('redactText keeps KEY= in a .env line when the email span includes the key', () => {
    const content = 'NODE_ENV=production\nALERT_EMAIL=ops-alerts@example.org\n';
    const start = content.indexOf('ALERT_EMAIL=');
    const end = start + 'ALERT_EMAIL=ops-alerts@example.org'.length;
    const entities = [{ type: 'EMAIL_ADDRESS', location: { start_index: start, end_index: end } }];
    expect(redactText(content, entities)).toBe('NODE_ENV=production\nALERT_EMAIL=[EMAIL_ADDRESS]\n');
  });

  test('redactText leaves an email span alone when there is no label in front', () => {
    const content = 'write to jane@example.org today';
    const start = content.indexOf('jane@');
    const entities = [{ type: 'EMAIL_ADDRESS', location: { start_index: start, end_index: start + 'jane@example.org'.length } }];
    expect(redactText(content, entities)).toBe('write to [EMAIL_ADDRESS] today');
  });

  test('redactText only trims labels on email spans', () => {
    const content = 'card=4111 1111 1111 1111';
    const entities = [{ type: 'CREDIT_CARD', location: { start_index: 0, end_index: content.length } }];
    expect(redactText(content, entities)).toBe('[CREDIT_CARD]');
  });

  test('redactFile classifies then redacts text files', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'protegrity-redact-'));
    const filePath = path.join(tempDir, 'sample.txt');
    fs.writeFileSync(filePath, 'My SSN is 123-45-6789\n', 'utf8');

    discovery.classifyText.mockResolvedValue({
      classifications: {
        SOCIAL_SECURITY_ID: [{
          score: 0.99,
          location: { start_index: 10, end_index: 21 },
        }],
      },
      providers: [],
    });

    const result = await redactFile(filePath);

    expect(result.ok).toBe(true);
    expect(result.output_file).toBe(path.join(tempDir, 'sample.redacted.txt'));
    const output = fs.readFileSync(result.output_file, 'utf8');
    expect(output).toBe('My SSN is [SOCIAL_SECURITY_ID]\n');
    expect(result.entities_found).toContain('SOCIAL_SECURITY_ID');

    fs.rmSync(tempDir, { recursive: true });
  });
});
