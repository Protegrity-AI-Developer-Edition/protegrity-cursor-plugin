'use strict';

const DEFAULT_TIMEOUT_MS = 30_000;

async function postWithContentType(
  url,
  text,
  contentType,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  query = {},
) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const params = new URLSearchParams(query);
  const requestUrl = params.toString() ? `${url}?${params}` : url;

  try {
    const response = await fetch(requestUrl, {
      method: 'POST',
      headers: { 'Content-Type': `${contentType}; charset=utf-8` },
      body: text,
      signal: controller.signal,
    });

    const bodyText = await response.text();
    if (!response.ok) {
      throw new Error(`${url} failed: ${response.status} ${bodyText}`);
    }

    try {
      return JSON.parse(bodyText);
    } catch {
      return { text: bodyText };
    }
  } finally {
    clearTimeout(timeout);
  }
}

async function postPlainText(url, text, timeoutMs = DEFAULT_TIMEOUT_MS, query = {}) {
  return postWithContentType(url, text, 'text/plain', timeoutMs, query);
}

async function classifyText(url, text, timeoutMs, scoreThreshold) {
  const query = scoreThreshold != null ? { score_threshold: scoreThreshold } : {};
  return postPlainText(url, text, timeoutMs, query);
}

async function classifyTabular(url, csvText, timeoutMs, scoreThreshold) {
  const query = scoreThreshold != null ? { score_threshold: scoreThreshold } : {};
  return postWithContentType(url, csvText, 'text/csv', timeoutMs, query);
}

async function transformLabel(url, text, timeoutMs, scoreThreshold) {
  const query = scoreThreshold != null ? { score_threshold: scoreThreshold } : {};
  const data = await postPlainText(url, text, timeoutMs, query);
  return data?.transform?.text ?? data?.text ?? String(data);
}

function deriveClassifyEndpoints(classifyEndpoint) {
  const base = classifyEndpoint.replace(/\/classify\/text\/?$/, '');
  return {
    classifyTextEndpoint: classifyEndpoint.includes('/classify/text')
      ? classifyEndpoint
      : `${base}/classify/text`,
    classifyTabularEndpoint: `${base}/classify/tabular`,
    transformEndpoint: classifyEndpoint.includes('/classify/text')
      ? classifyEndpoint.replace('/classify/text', '/transform/label')
      : `${base}/transform/label`,
  };
}

function getDiscoveryEndpoints(conf) {
  const discovery = conf.data_discovery || {};
  const classifyEndpoint = discovery.classify_endpoint;
  if (!classifyEndpoint) {
    throw new Error('conf.json is missing data_discovery.classify_endpoint');
  }

  let transformEndpoint = discovery.transform_endpoint;
  let classifyTextEndpoint = classifyEndpoint;
  let classifyTabularEndpoint = discovery.classify_tabular_endpoint;

  if (classifyEndpoint.includes('/classify/text')) {
    const derived = deriveClassifyEndpoints(classifyEndpoint);
    classifyTextEndpoint = derived.classifyTextEndpoint;
    classifyTabularEndpoint = classifyTabularEndpoint || derived.classifyTabularEndpoint;
    transformEndpoint = transformEndpoint || derived.transformEndpoint;
  } else if (!classifyTabularEndpoint) {
    const derived = deriveClassifyEndpoints(`${classifyEndpoint.replace(/\/classify\/?$/, '')}/classify/text`);
    classifyTextEndpoint = `${classifyEndpoint.replace(/\/classify\/?$/, '')}/classify/text`;
    classifyTabularEndpoint = derived.classifyTabularEndpoint;
    transformEndpoint = transformEndpoint || derived.transformEndpoint;
  }

  if (!transformEndpoint) {
    throw new Error('conf.json is missing data_discovery.transform_endpoint');
  }

  return {
    classifyEndpoint: classifyTextEndpoint,
    classifyTabularEndpoint,
    transformEndpoint,
  };
}

function getDiscoveryPort(classifyEndpoint) {
  try {
    return new URL(classifyEndpoint).port || '8580';
  } catch {
    return '8580';
  }
}

module.exports = {
  DEFAULT_TIMEOUT_MS,
  classifyText,
  classifyTabular,
  transformLabel,
  getDiscoveryEndpoints,
  getDiscoveryPort,
  postPlainText,
  postWithContentType,
};
