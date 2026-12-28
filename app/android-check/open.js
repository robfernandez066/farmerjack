'use strict';
/* Opens up the app that build_app.sh check is about to make: the page can be looked into from outside, and shows the game's insides as window.PROBE. Everything else is the test app */
const fs = require('fs'), path = require('path'), at = (f) => path.join(__dirname, '../android/app/src/main/assets', f);
const page = fs.readFileSync(at('public/index.html'), 'utf8'), open = page.replace('const fontReady=', 'window.PROBE=G;const fontReady=');
if (open === page) throw new Error('open.js: fontReady is not in the page any more');
fs.writeFileSync(at('public/index.html'), open);
const set = JSON.parse(fs.readFileSync(at('capacitor.config.json'), 'utf8'));
set.android.webContentsDebuggingEnabled = true;
fs.writeFileSync(at('capacitor.config.json'), JSON.stringify(set));
