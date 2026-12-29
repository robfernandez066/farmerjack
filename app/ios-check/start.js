/* How a start of the iPhone app went, for run.sh. A start got stuck at the welcome picture twice (Dec 28, 2026) and nothing told why.
   probe FILE: the page (index.html of the simulator's app) writes down what it sees while it starts: drawing (WebGL), errors, ready.  tell DIR: prints that, and the errors the game kept */
const fs = require('fs'), path = require('path');
const [what, where] = process.argv.slice(2);
if (what === 'probe') {
  const probe = () => {
    const t0 = Date.now(), P = { t0, saw: [] }, say = (s) => { P.saw.push((Date.now() - t0) + ' ' + String(s).slice(0, 300)); put(); }, put = () => { try { P.at = Date.now() - t0; localStorage.setItem('probe', JSON.stringify(P)); } catch (e) {} };
    window.addEventListener('error', (e) => say('error ' + (e.message || (e.target && (e.target.src || e.target.href)) || e.type) + ' ' + (e.error && e.error.stack || '').slice(0, 200)), true);
    window.addEventListener('unhandledrejection', (e) => say('rejected ' + (e.reason && (e.reason.message + ' ' + e.reason.stack) || e.reason)));
    window.addEventListener('webglcontextlost', () => say('drawing lost'), true); window.addEventListener('webglcontextrestored', () => say('drawing restored'), true);
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...a) { let c = null, why = ''; const no = (e) => { why = e.statusMessage; }; if (/webgl/.test(kind)) this.addEventListener('webglcontextcreationerror', no); try { c = get.call(this, kind, ...a); } catch (e) { why = e; } if (/webgl/.test(kind)) say(kind + (c ? ' ok' + (c.isContextLost() ? ' but lost' : '') : ' REFUSED ' + why)); return c; };
    const st = window.setInterval(() => { const q = (s) => !!document.querySelector(s), v = document.readyState + (q('#load.ready') ? ' ready' : '') + (q('#wScene.art') ? ' art' : '') + (q('#fjerr') ? ' NOTE' : '') + (document.hidden ? ' hidden' : ''); P.ready = q('#load.ready'); if (v !== P.v) { P.v = v; say(v); } else put(); if (P.at > 100000) clearInterval(st); }, 500);
    say('start');
  };
  const html = fs.readFileSync(where, 'utf8'), at = html.indexOf('<head>') + 6; if (at < 6) throw new Error('no <head>');
  fs.writeFileSync(where, html.slice(0, at) + '<script>(' + probe + ')()</script>' + html.slice(at));
} else {
  const { DatabaseSync } = require('node:sqlite'), find = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? find(path.join(dir, f.name)) : f.name === 'localstorage.sqlite3' ? [path.join(dir, f.name)] : []));
  for (const f of find(path.join(where, 'Library'))) for (const r of new DatabaseSync(f, { readOnly: true }).prepare('select key, value from ItemTable').all()) if (r.key === 'probe' || r.key.endsWith('.errs')) console.log(r.key, Buffer.from(r.value).toString('utf16le'));
}
