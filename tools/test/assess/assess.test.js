'use strict';

const {
  assessEntityTypes,
  buildByRegulation,
  buildActionsRequired,
  buildPerEntityReport,
} = require('../../src/assess/assess');

describe('assess/assess', () => {
  test('maps entities to compliance regulations and actions', () => {
    const report = assessEntityTypes(['SOCIAL_SECURITY_ID', 'HEALTH_CARE_ID']);

    expect(report.sensitivity_level).toBe('restricted');
    expect(report.compliance).toEqual(['CCPA', 'GDPR', 'HIPAA']);
    expect(report.recommended_action).toBe('tokenize');
    expect(report.by_regulation.HIPAA).toEqual(['HEALTH_CARE_ID']);
    expect(report.by_regulation.GDPR).toEqual(['HEALTH_CARE_ID', 'SOCIAL_SECURITY_ID']);
    expect(report.actions_required).toEqual([
      {
        action: 'tokenize',
        entities: ['HEALTH_CARE_ID', 'SOCIAL_SECURITY_ID'],
        description: 'tokenize recommended for HEALTH_CARE_ID, SOCIAL_SECURITY_ID',
      },
    ]);
  });

  test('returns public level when no entities are provided', () => {
    const report = assessEntityTypes([]);
    expect(report.sensitivity_level).toBe('public');
    expect(report.compliance).toEqual([]);
    expect(report.recommended_action).toBe('none');
    expect(report.by_regulation).toEqual({});
    expect(report.actions_required).toEqual([]);
  });

  test('builds per-entity breakdown', () => {
    const perEntity = buildPerEntityReport(['EMAIL_ADDRESS', 'PHONE_NUMBER']);
    expect(perEntity[0]).toMatchObject({
      entity: 'EMAIL_ADDRESS',
      sensitivity: 'sensitive',
      compliance: ['CCPA', 'GDPR'],
      recommended_action: 'redact',
    });
    expect(perEntity[1]).toMatchObject({
      entity: 'PHONE_NUMBER',
      recommended_action: 'mask',
    });
  });
});
