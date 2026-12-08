'use strict';

const SENSITIVITY_ORDER = {
  public: 0,
  internal: 1,
  sensitive: 2,
  restricted: 3,
};

const ENTITY_RULES = {
  PASSWORD: { sensitivity: 'restricted', compliance: [], action: 'redact' },
  CREDIT_CARD: { sensitivity: 'restricted', compliance: ['PCI-DSS', 'GDPR'], action: 'tokenize' },
  SECURITY_CODE: { sensitivity: 'restricted', compliance: ['PCI-DSS'], action: 'redact' },
  BANK_ACCOUNT: { sensitivity: 'restricted', compliance: ['PCI-DSS', 'GDPR'], action: 'tokenize' },
  BANK_ROUTING_CODE: { sensitivity: 'sensitive', compliance: ['PCI-DSS'], action: 'redact' },
  SOCIAL_SECURITY_ID: { sensitivity: 'restricted', compliance: ['GDPR', 'CCPA'], action: 'tokenize' },
  NATIONAL_ID: { sensitivity: 'restricted', compliance: ['GDPR'], action: 'tokenize' },
  CRYPTO_ADDRESS: { sensitivity: 'sensitive', compliance: [], action: 'redact' },
  PASSPORT: { sensitivity: 'restricted', compliance: ['GDPR'], action: 'tokenize' },
  DRIVER_LICENSE: { sensitivity: 'restricted', compliance: ['GDPR', 'CCPA'], action: 'tokenize' },
  TAX_ID: { sensitivity: 'restricted', compliance: ['GDPR'], action: 'tokenize' },
  BUSINESS_TAX_ID: { sensitivity: 'restricted', compliance: ['GDPR'], action: 'tokenize' },
  BUSINESS_ID: { sensitivity: 'sensitive', compliance: ['GDPR'], action: 'redact' },
  HEALTH_CARE_ID: { sensitivity: 'restricted', compliance: ['HIPAA', 'GDPR'], action: 'tokenize' },
  EMAIL_ADDRESS: { sensitivity: 'sensitive', compliance: ['GDPR', 'CCPA'], action: 'redact' },
  PHONE_NUMBER: { sensitivity: 'internal', compliance: ['GDPR', 'CCPA'], action: 'mask' },
  PERSON: { sensitivity: 'sensitive', compliance: ['GDPR', 'CCPA'], action: 'redact' },
  DATE_OF_BIRTH: { sensitivity: 'sensitive', compliance: ['GDPR', 'HIPAA'], action: 'redact' },
  USER_NAME: { sensitivity: 'internal', compliance: [], action: 'mask' },
  ACCOUNT_NAME: { sensitivity: 'internal', compliance: [], action: 'mask' },
  ACCOUNT_NUMBER: { sensitivity: 'sensitive', compliance: ['GDPR'], action: 'tokenize' },
  AMOUNT: { sensitivity: 'internal', compliance: [], action: 'none' },
  ORGANIZATION: { sensitivity: 'internal', compliance: [], action: 'none' },
  LOCATION: { sensitivity: 'internal', compliance: ['GDPR'], action: 'mask' },
  IP_ADDRESS: { sensitivity: 'internal', compliance: ['GDPR'], action: 'mask' },
  MAC_ADDRESS: { sensitivity: 'internal', compliance: [], action: 'mask' },
  URL: { sensitivity: 'internal', compliance: [], action: 'none' },
};

const PROTECTION_BY_SENSITIVITY = {
  public: 'No protection needed',
  internal: 'Masking recommended',
  sensitive: 'Tokenization or redaction recommended',
  restricted: 'Tokenization or encryption required',
};

const ACTION_PRIORITY = {
  none: 0,
  mask: 1,
  redact: 2,
  tokenize: 3,
  encrypt: 4,
};

function getEntityRule(entityType) {
  return ENTITY_RULES[entityType] || {
    sensitivity: 'sensitive',
    compliance: ['GDPR'],
    action: 'redact',
  };
}

function assessSensitivity(entityTypes) {
  const uniqueTypes = [...new Set(entityTypes || [])];

  if (uniqueTypes.length === 0) {
    return {
      sensitivity_level: 'public',
      compliance: [],
      recommended_action: 'none',
      recommended_protection: PROTECTION_BY_SENSITIVITY.public,
      entity_rules: {},
    };
  }

  let highestLevel = 'public';
  const compliance = new Set();
  let recommendedAction = 'none';

  for (const entityType of uniqueTypes) {
    const rule = getEntityRule(entityType);

    if (SENSITIVITY_ORDER[rule.sensitivity] > SENSITIVITY_ORDER[highestLevel]) {
      highestLevel = rule.sensitivity;
    }

    for (const item of rule.compliance) {
      compliance.add(item);
    }

    if (ACTION_PRIORITY[rule.action] > ACTION_PRIORITY[recommendedAction]) {
      recommendedAction = rule.action;
    }
  }

  return {
    sensitivity_level: highestLevel,
    compliance: [...compliance].sort(),
    recommended_action: recommendedAction,
    recommended_protection: PROTECTION_BY_SENSITIVITY[highestLevel],
    entity_rules: Object.fromEntries(uniqueTypes.map((type) => [type, getEntityRule(type)])),
  };
}

module.exports = {
  SENSITIVITY_ORDER,
  ENTITY_RULES,
  PROTECTION_BY_SENSITIVITY,
  getEntityRule,
  assessSensitivity,
};
