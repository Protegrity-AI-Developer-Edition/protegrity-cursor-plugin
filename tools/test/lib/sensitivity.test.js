'use strict';

const { assessSensitivity } = require('../../src/lib/sensitivity');

describe('lib/sensitivity', () => {
  test('returns public when no entities are found', () => {
    const result = assessSensitivity([]);
    expect(result.sensitivity_level).toBe('public');
    expect(result.recommended_action).toBe('none');
  });

  test('picks the highest sensitivity across entities', () => {
    const result = assessSensitivity(['PHONE_NUMBER', 'SOCIAL_SECURITY_ID']);
    expect(result.sensitivity_level).toBe('restricted');
    expect(result.compliance).toEqual(['CCPA', 'GDPR']);
    expect(result.recommended_action).toBe('tokenize');
  });
});
