'use strict';

function collectSpans(classifications) {
  const spanMap = new Map();

  for (const [entity, hits] of Object.entries(classifications || {})) {
    if (!Array.isArray(hits)) {
      continue;
    }

    for (const hit of hits) {
      const loc = hit.location || {};
      const start = loc.start_index ?? 0;
      const end = loc.end_index ?? 0;
      const key = `${start},${end}`;
      const score = hit.score ?? 0;
      const existing = spanMap.get(key);

      if (!existing || score > existing.score) {
        spanMap.set(key, { start, end, entity, score });
      }
    }
  }

  return [...spanMap.values()].sort((a, b) => b.start - a.start);
}

function redactByClassifications(text, classifications) {
  const spans = collectSpans(classifications);
  let result = text;

  for (const { start, end, entity } of spans) {
    if (start < 0 || end > result.length || start >= end) {
      continue;
    }
    result = result.slice(0, start) + `[${entity}]` + result.slice(end);
  }

  return result;
}

module.exports = {
  collectSpans,
  redactByClassifications,
};
