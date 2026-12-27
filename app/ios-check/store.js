'use strict';
/* node store.js LIBRARY KEY   what the game's page has in localStorage under KEY, from an app's Library folder in the simulator */
const fs = require('fs'), path = require('path'), { DatabaseSync } = require('node:sqlite');
const [lib, key] = process.argv.slice(2), files = fs.readdirSync(lib, { recursive: true }).filter((f) => /localstorage\.sqlite3$/.test(f));
for (const f of files) {
  const row = new DatabaseSync(path.join(lib, f)).prepare('SELECT value FROM ItemTable WHERE key = ?').get(key);
  if (row) { console.log(typeof row.value === 'string' ? row.value : Buffer.from(row.value).toString('utf16le')); process.exit(0); }
}
console.error(`nothing under ${key} in ${files.length} files`); process.exit(1);
