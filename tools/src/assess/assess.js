'use strict';

const {
  assessSensitivity,
  getEntityRule,
  PROTECTION_BY_SENSITIVITY,
} = require('../lib/sensitivity');

function normalizeEntityTypes(input) {
  if (Array.isArray(input)) {
    return [...new Set(input.filter(Boolean))].sort();
  }

  if (input && typeof input === 'object') {
    if (input.classifications && typeof input.classifications === 'object') {
      return normalizeEntityTypes(Object.keys(input.classifications));
    }

    if (input.entities && Array.isArray(input.entities)) {
      const types = input.entities.map((entry) => {
        if (typeof entry === 'string') {
          return entry;
        }
        return entry.type || entry.entity;
      });
      return normalizeEntityTypes(types);
    }
  }

  return [];
}

function buildPerEntityReport(entityTypes) {
  return entityTypes.map((entityType) => {
    const rule = getEntityRule(entityType);
    return {
      entity: entityType,
      sensitivity: rule.sensitivity,
      compliance: [...rule.compliance].sort(),
      recommended_action: rule.action,
      recommended_protection: PROTECTION_BY_SENSITIVITY[rule.sensitivity],
    };
  });
}

function buildByRegulation(entityTypes) {
  const byRegulation = {};

  for (const entityType of entityTypes) {
    const rule = getEntityRule(entityType);
    for (const regulation of rule.compliance) {
      if (!byRegulation[regulation]) {
        byRegulation[regulation] = [];
      }
      byRegulation[regulation].push(entityType);
    }
  }

  for (const regulation of Object.keys(byRegulation)) {
    byRegulation[regulation] = [...new Set(byRegulation[regulation])].sort();
  }

  return Object.fromEntries(
    Object.entries(byRegulation).sort(([a], [b]) => a.localeCompare(b)),
  );
}

function buildActionsRequired(perEntity) {
  const grouped = new Map();

  for (const entry of perEntity) {
    const key = entry.recommended_action;
    if (!grouped.has(key)) {
      grouped.set(key, []);
    }
    grouped.get(key).push(entry.entity);
  }

  return [...grouped.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([action, entities]) => ({
      action,
      entities: [...new Set(entities)].sort(),
      description: action === 'none'
        ? 'No action required'
        : `${action} recommended for ${entities.join(', ')}`,
    }));
}

function assessEntityTypes(entityTypes) {
  const normalized = normalizeEntityTypes(entityTypes);
  const summary = assessSensitivity(normalized);
  const perEntity = buildPerEntityReport(normalized);

  return {
    ok: true,
    entity_count: normalized.length,
    entities_found: normalized,
    sensitivity_level: summary.sensitivity_level,
    compliance: summary.compliance,
    recommended_action: summary.recommended_action,
    recommended_protection: summary.recommended_protection,
    per_entity: perEntity,
    by_regulation: buildByRegulation(normalized),
    actions_required: buildActionsRequired(perEntity),
  };
}

function assessClassifications(classifications) {
  return assessEntityTypes(Object.keys(classifications || {}));
}

function assessInput(input) {
  if (Array.isArray(input)) {
    return assessEntityTypes(input);
  }

  if (input?.classifications) {
    return assessClassifications(input.classifications);
  }

  if (input?.entities) {
    return assessEntityTypes(input.entities);
  }

  if (input?.entities_found) {
    return assessEntityTypes(input.entities_found);
  }

  throw new Error(
    'Missing required input: provide entity types, classifications, or a classify report',
  );
}

module.exports = {
  normalizeEntityTypes,
  buildPerEntityReport,
  buildByRegulation,
  buildActionsRequired,
  assessEntityTypes,
  assessClassifications,
  assessInput,
};
