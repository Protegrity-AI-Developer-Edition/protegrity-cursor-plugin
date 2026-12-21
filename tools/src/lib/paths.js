'use strict';

const path = require('path');

const PLUGIN_ROOT = path.join(__dirname, '..', '..', '..');
const CONF_PATH = path.join(PLUGIN_ROOT, 'conf.json');
const HOOK_CONFIG_PATH = path.join(PLUGIN_ROOT, 'hooks', 'pii-hook-config.json');

module.exports = {
  PLUGIN_ROOT,
  CONF_PATH,
  HOOK_CONFIG_PATH,
};
