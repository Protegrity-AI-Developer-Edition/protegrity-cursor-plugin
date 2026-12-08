'use strict';

const fs = require('fs');
const { CONF_PATH, HOOK_CONFIG_PATH } = require('./paths');

function loadConf() {
  return JSON.parse(fs.readFileSync(CONF_PATH, 'utf8'));
}

function loadHookConfig() {
  return JSON.parse(fs.readFileSync(HOOK_CONFIG_PATH, 'utf8'));
}

function getActiveProfile(hookConfig = loadHookConfig()) {
  const profileName = hookConfig.active_profile;
  const profile = hookConfig.profiles?.[profileName];
  if (!profile) {
    throw new Error(`Unknown active_profile: ${profileName}`);
  }
  return profile;
}

function getEnabledCategories(profile = getActiveProfile()) {
  return new Set(profile.enabled_categories || []);
}

function filterClassifications(classifications, enabledCategories) {
  const matched = {};
  for (const [entity, hits] of Object.entries(classifications || {})) {
    if (enabledCategories.has(entity) && Array.isArray(hits) && hits.length > 0) {
      matched[entity] = hits;
    }
  }
  return matched;
}

module.exports = {
  loadConf,
  loadHookConfig,
  getActiveProfile,
  getEnabledCategories,
  filterClassifications,
};
