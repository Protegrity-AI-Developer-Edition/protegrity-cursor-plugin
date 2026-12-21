'use strict';

const path = require('path');
const fs = require('fs');
const os = require('os');
const { extract, filterColumns } = require('../../src/extract/csv');

describe('extract/csv', () => {
  test('reads csv files as tabular format', () => {
    const filePath = path.join(__dirname, '../fixtures/sample.csv');
    const result = extract(filePath);

    expect(result.format).toBe('tabular');
    expect(result.extractor).toBe('csv');
    expect(result.content).toContain('John Smith');
  });

  test('converts tsv tabs to commas', () => {
    const tempPath = path.join(os.tmpdir(), `protegrity-tsv-${Date.now()}.tsv`);
    fs.writeFileSync(tempPath, 'name\tssn\nJane\t123-45-6789\n', 'utf8');

    const result = extract(tempPath);
    expect(result.format).toBe('tabular');
    expect(result.content).toContain('name,ssn');

    fs.unlinkSync(tempPath);
  });
});

describe('filterColumns', () => {
  test('returns full content when no columns specified', () => {
    const csv = 'name,email,phone\nJohn,john@test.com,555-1234\n';
    expect(filterColumns(csv, null)).toBe(csv);
    expect(filterColumns(csv, [])).toBe(csv);
  });

  test('filters to specified columns only', () => {
    const csv = 'name,email,phone,address\nJohn,john@test.com,555-1234,123 Main St\n';
    const result = filterColumns(csv, ['name', 'email']);
    const lines = result.trim().split('\n');
    expect(lines[0]).toBe('name,email');
    expect(lines[1]).toBe('John,john@test.com');
  });

  test('preserves column order as specified', () => {
    const csv = 'a,b,c\n1,2,3\n';
    const result = filterColumns(csv, ['c', 'a']);
    const lines = result.trim().split('\n');
    expect(lines[0]).toBe('c,a');
    expect(lines[1]).toBe('3,1');
  });

  test('throws INVALID_COLUMNS when no columns match', () => {
    const csv = 'name,email\nJohn,john@test.com\n';
    expect(() => filterColumns(csv, ['nonexistent'])).toThrow(/None of the specified columns/);
    try {
      filterColumns(csv, ['nonexistent']);
    } catch (e) {
      expect(e.code).toBe('INVALID_COLUMNS');
    }
  });

  test('ignores columns that do not exist and keeps valid ones', () => {
    const csv = 'name,email,phone\nJohn,john@test.com,555-1234\n';
    const result = filterColumns(csv, ['email', 'missing']);
    const lines = result.trim().split('\n');
    expect(lines[0]).toBe('email');
    expect(lines[1]).toBe('john@test.com');
  });
});

describe('extract with columns option', () => {
  test('filters columns when options.columns is provided', () => {
    const tempPath = path.join(os.tmpdir(), `protegrity-col-${Date.now()}.csv`);
    fs.writeFileSync(tempPath, 'name,email,phone,junk\nJohn,j@t.com,555,blahblah\n', 'utf8');

    const result = extract(tempPath, { columns: ['name', 'email'] });
    expect(result.content).toContain('name,email');
    expect(result.content).not.toContain('junk');
    expect(result.columns_filtered).toEqual(['name', 'email']);

    fs.unlinkSync(tempPath);
  });

  test('returns all columns when no columns option given', () => {
    const tempPath = path.join(os.tmpdir(), `protegrity-col2-${Date.now()}.csv`);
    fs.writeFileSync(tempPath, 'a,b,c\n1,2,3\n', 'utf8');

    const result = extract(tempPath);
    expect(result.content).toContain('a,b,c');
    expect(result.columns_filtered).toBeNull();

    fs.unlinkSync(tempPath);
  });
});
