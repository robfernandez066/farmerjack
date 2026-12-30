'use strict';
/* Prints a new src/lock.json for the password in SITE_PASSWORD, never the password itself. Run by .github/workflows/site-password.yml. */
const { pbkdf2Sync, randomBytes } = require('crypto');
const plain=v=>v.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const p = plain(process.env.SITE_PASSWORD || ''), rounds = 600000;
if (p.length < 8) { console.error('The secret FJ_SITE_PASSWORD is missing or has fewer than 8 letters and numbers.'); process.exit(1); }
const salt = randomBytes(16);
console.log(JSON.stringify({ salt: salt.toString('hex'), hash: pbkdf2Sync(p, salt, rounds, 32, 'sha256').toString('hex'), rounds }));
