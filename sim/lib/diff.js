'use strict';
/* Leaf-level differences between two plain JSON values: [{path, before, after}] */
function leafDiff(a, b, p = '', out = []) {
  const obj = (x) => x !== null && typeof x === 'object';
  if (obj(a) && obj(b) && Array.isArray(a) === Array.isArray(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) leafDiff(a[k], b[k], p ? `${p}.${k}` : k, out);
  } else if (JSON.stringify(a) !== JSON.stringify(b)) out.push({ path: p, before: a, after: b });
  return out;
}
module.exports = { leafDiff };
