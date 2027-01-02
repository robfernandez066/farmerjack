'use strict';
/* Plays out/Everacre-check.apk (build_app.sh check) on a connected Android phone or emulator with real taps and Android's own Back and Home. Needs adb, Playwright and Node.
   node play.js   a new farm without a signal, a level 24 farm, Back, away and back, closed and opened again, then Google's test ad and its reward. Pictures: app/out/shots */
const { _android } = require('playwright'), { execFile, execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
const APP = 'com.farmerjack.game.test', KEY = 'farmerjack.public', OUT = path.join(__dirname, '../out'), SHOTS = path.join(OUT, 'shots');
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), farm = (kind) => execFileSync('node', [path.join(__dirname, '../ios-check/farm.js'), 'make', kind]).toString();
let phone, page, shift, bad = 0;
const ok = (yes, what, more) => { if (!yes) bad++; console.log(new Date().toISOString().slice(11, 19), (yes ? 'OK    ' : 'WRONG ') + what + (more === undefined ? '' : ' ' + JSON.stringify(more))); return yes; };
const sh = async (c) => (await phone.shell(c)).toString();
const shot = async (name) => fs.writeFileSync(path.join(SHOTS, name + '.png'), await phone.screenshot());
const until = async (f, seconds) => { for (let i = 0; i < seconds; i++) { if (await f().catch(() => false)) return true; await wait(1000); } return false; };
/* the activity in front */
const front = async () => ((await sh('dumpsys activity activities')).match(/topResumedActivity=.*? ([\w.]+\/[\w.]+)/) || [])[1] || '';
const inGame = async () => (await front()).includes('MainActivity');
/* is a sound of the app running? */
const players = async () => { const uid = ((await sh(`cmd package list packages -U ${APP}`)).match(/uid:(\d+)/) || [])[1]; return (await sh('dumpsys audio')).split('\n').filter((l) => l.includes('AudioPlaybackConfiguration') && new RegExp(`/${uid}/|u/pid:${uid}/`).test(l)); };
const sounding = async () => (await players()).some((l) => l.includes('state:started'));
const saved = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);

/* Android's own log, kept beside the pictures */
const story = async () => { const log = await sh('logcat -d'); fs.writeFileSync(path.join(OUT, 'logcat.txt'), log); return log; };

async function look() { page = await (await phone.webView({ pkg: APP }, { timeout: 120000 })).page(); page.on('pageerror', (e) => ok(false, 'an error in the game', String(e))); }
async function open() { await sh(`am start -n ${APP}/com.everacre.game.MainActivity`); await look(); }
const size = async () => (await sh('wm size')).match(/(\d+)x(\d+)\s*$/).slice(1).map(Number);
/* the page stands below the status bar: one tap on the welcome screen shows how far */
async function begin(name) {
  if (!ok(await until(() => page.evaluate(() => !!document.querySelector('#load.ready')), 180), name + ': the welcome screen is ready')) throw new Error('no welcome screen');
  await shot(name + '-welcome');
  const [w, h] = await size(), x = Math.round(w / 2), y = Math.round(h * 0.75);
  await page.evaluate(() => addEventListener('pointerdown', (e) => { window.TAPPED = [e.clientX, e.clientY, devicePixelRatio]; }, { capture: true, once: true }));
  await sh(`input tap ${x} ${y}`); await wait(500);
  const [cx, cy, dpr] = await page.evaluate(() => window.TAPPED);
  shift = { x: x - cx * dpr, y: y - cy * dpr, dpr };
  ok(await until(() => page.evaluate(() => !!(PROBE.started && PROBE.ui)), 30), name + ': a tap starts the game'); await wait(5000);
  await shot(name + '-farm');
}
/* a real tap in the middle of a button of the game */
async function tap(button) {
  const at = await page.evaluate((name) => {
    /* the name of a button on the screen, or the words on a button of the open window */
    const ui = PROBE.game.scene.getScenes(true).filter((s) => s[name] || s.modal).pop(), all = (o) => [o].concat(...(o.list || []).map(all)), b = ui[name] || all(ui.modal).find((o) => o.onTap && o.label && o.label.text.replace(/\u200c/g, '') === name), m = b.getWorldTransformMatrix(), c = PROBE.game.canvas, r = c.getBoundingClientRect(), cam = ui.cameras.main;
    return [r.left + (m.tx - cam.scrollX) * cam.zoom * r.width / PROBE.game.scale.width, r.top + (m.ty - cam.scrollY) * cam.zoom * r.height / PROBE.game.scale.height];
  }, button);
  await sh(`input tap ${Math.round(shift.x + at[0] * shift.dpr)} ${Math.round(shift.y + at[1] * shift.dpr)}`); await wait(2000);
}
/* the page takes this farm instead of its own the next time it loads */
async function put(json) {
  await page.addInitScript(([k, f]) => { if (!sessionStorage.getItem('put' + f.length)) { sessionStorage.setItem('put' + f.length, 1); localStorage.setItem(k, f); } }, [KEY, json]);
  await page.evaluate(() => { window.OLD = 1; setTimeout(() => location.reload(), 50); });
  if (!await until(() => page.evaluate(() => !window.OLD), 60)) throw new Error('the page did not load again');
}

/* a phone that is gone ends the check at once with code 3; ending in any other way before the last line is a failure too */
let done = false, missing = 0;
const gone = () => { console.log(new Date().toISOString().slice(11, 19), 'STOPPED: the phone is gone'); done = true; process.exit(3); };
setInterval(() => execFile('adb', ['get-state'], { timeout: 20000 }, (e, out) => { missing = !e && String(out).trim() === 'device' ? 0 : missing + 1; if (missing > 2) gone(); }), 5000);
process.on('exit', () => { if (!done) { console.log('STOPPED: the check ended too early'); process.exitCode = 1; } });

(async () => {
  fs.rmSync(SHOTS, { recursive: true, force: true }); fs.mkdirSync(SHOTS, { recursive: true });
  [phone] = await _android.devices(); phone.setDefaultTimeout(120000);
  console.log(phone.model(), 'Android', (await sh('getprop ro.build.version.release')).trim(), (await sh('dumpsys webviewupdate')).match(/Current WebView package.*/)?.[0]);
  await sh(`pm uninstall ${APP}`).catch(() => {}); await phone.installApk(path.join(OUT, 'Everacre-check.apk'));
  await sh('logcat -c'); await sh('settings put system screen_off_timeout 1800000'); await sh('settings put secure immersive_mode_confirmations confirmed'); /* Android's own note over the first full screen */

  await sh('cmd connectivity airplane-mode enable'); await wait(3000);
  await open(); await begin('1-new');
  ok((await saved()).level === 1, 'a new farm starts in airplane mode');

  await put(farm('')); await begin('2-farm');
  const was = await saved(); ok(was.level === 24, 'the level 24 farm is there');
  await tap('invBtn'); await shot('2-inventory');
  ok(await page.evaluate(() => !!PROBE.ui.modal), 'a tap opens the inventory');
  await sh('input keyevent BACK'); await wait(1500);
  ok(await page.evaluate(() => !PROBE.ui.modal) && await inGame(), 'Back closes it');
  await tap('mapBtn'); await tap('fishBtn'); await wait(3000); await shot('2-pond');
  ok(await page.evaluate(() => PROBE.game.scene.getScenes(true).some((s) => s.adBtn)), 'the pond opens');
  await sh('input keyevent BACK'); await wait(3000);
  ok(await page.evaluate(() => !PROBE.game.scene.getScenes(true).some((s) => s.adBtn)) && await inGame(), 'Back leaves the pond');
  await page.evaluate(() => PROBE.ui.openSettings()); await wait(1500); await shot('2-settings');
  const num = (await sh(`dumpsys package ${APP}`)).match(/versionCode=(\d+)/)[1], line = await page.evaluate(() => { const t = []; (function walk(o) { if (o.type === 'Text') t.push(o.text); (o.list || []).forEach(walk); })(PROBE.ui.modal); return t.find((s) => s.startsWith('Version ')); });
  ok(line && line.endsWith(`(${num})`), "Settings shows the app's own version number", { line, num });
  await tap('Privacy policy');
  ok(await until(async () => /chrome|browser/i.test(await front()), 20), "Privacy policy opens the phone's browser", await front()); await wait(3000); await shot('2-policy');
  let backs = 0; while (backs < 3 && !await inGame()) { await sh('input keyevent BACK'); backs++; await wait(3000); }
  ok(await inGame() && await page.evaluate(() => !!PROBE.ui.modal && location.hostname === 'localhost'), 'Back returns to the game, Settings still open', { backs });
  await sh('input keyevent BACK'); await wait(1500);

  await sh('input keyevent BACK'); await wait(4000);
  ok(!await inGame(), 'Back on the farm leaves the app', await front());
  await sh(`am start -n ${APP}/com.everacre.game.MainActivity`); await wait(4000); await shot('3-back');
  ok(await inGame() && await page.evaluate(() => !!PROBE.started), 'the game goes on where it was');

  /* sound and saving, with nobody looking into the page: Playwright tells a page it looks into that it is always in front */
  await sh('input keyevent HOME'); await wait(3000); await sh(`am force-stop ${APP}`); await wait(4000); /* a slow phone is still stopping it after 1 s, and the start gets lost */
  const [w, h] = await size(), start = `am start -n ${APP}/com.everacre.game.MainActivity`; await sh(start); await wait(20000);
  /* taps only while the game is in front, and says so when it isn't: a slow phone may show something of its own over it */
  let away = '';
  const there = async () => { if (await inGame() && !/Application Not Responding/.test(await sh('dumpsys window windows'))) return true; const f = await front(); if (f !== away) { away = f; console.log(new Date().toISOString().slice(11, 19), 'the game is not in front:', f); await shot('3-away'); console.log((await sh('logcat -d')).split('\n').filter((l) => /ANR|not responding|farmerjack|am_|Force|died|lowmem/i.test(l) && !/chromium|Capacitor/.test(l)).slice(-60).map((l) => l.slice(0, 240)).join('\n')); } return false; };
  ok(await until(async () => { if (await there()) await sh(`input tap ${w >> 1} ${Math.round(h * 0.75)}`); await wait(4000); return sounding(); }, 80), 'opened again, there is sound', await front()); await shot('3-sound');
  const left = Number(await sh('date +%s%3N')); await sh('input keyevent HOME');
  ok(await until(async () => !await sounding(), 25), 'silent in the background', await players());
  await wait(3000); await sh(start); ok(await until(sounding, 25), 'the sound comes back with the app');
  await sh('input keyevent HOME'); await wait(3000); await look(); const seen = (await saved()).seen; ok(seen >= left, 'the farm was saved when the app was left', seen - left);
  await sh(`am force-stop ${APP}`); await wait(1000);
  await open(); await begin('4-again');
  const kept = await saved(); ok(kept.level === 24 && kept.gold === was.gold && kept.plots.length === was.plots.length, 'closed and opened again: the same farm');

  await sh('cmd connectivity airplane-mode disable'); await sh('svc wifi enable'); await until(async () => /[1-9]\d* received/.test(await sh('ping -c 1 -W 2 googleads.g.doubleclick.net')) , 40);
  await put(farm('tired')); await begin('5-tired');
  await tap('mapBtn'); await tap('fishBtn'); await wait(3000); await shot('5-pond');
  /* on a slow machine the first ad can take longer than the game waits. It is kept for the next tap */
  let ad = false; for (let i = 0; i < 3 && !ad; i++) { await tap('adBtn'); if (!i) await shot('5-loading'); ad = await until(async () => (await front()).includes('AdActivity'), 20); }
  await wait(4000); await shot('5-ad');
  if (ok(ad, "Google's test ad opens", await front())) {
    await wait(32000); await shot('5-ad-over');
    const d = shift.dpr;
    for (let i = 0; i < 6 && !await inGame(); i++) { if (i % 2) await sh('input keyevent BACK'); else await sh(`input tap ${Math.round(w - 28 * d)} ${Math.round(shift.y + 28 * d)}`); await wait(4000); }
    ok(await inGame(), 'the ad closes'); await wait(2000); await shot('5-reward');
    const f = (await saved()).fish; ok(f.adUsed && f.sta >= 30, 'and brings its stamina', { used: f.adUsed, stamina: f.sta });
  }
  const log = await story();
  const hurt = log.split('\n').filter((l) => /FATAL EXCEPTION|Fatal signal/.test(l)); ok(!hurt.length, 'nothing crashed', hurt.slice(0, 5));
  console.log(log.split('\n').filter((l) => / FjAds/.test(l)).join('\n'));
})().catch(async (e) => { bad++; console.error('STOPPED', e); await wait(20000); /* time to notice that the phone is gone */ try { await shot('stopped'); console.log((await story()).split('\n').filter((l) => /chromium|cr_|Capacitor|lowmemorykiller|DEBUG|AndroidRuntime|FjAds|ActivityManager.*(died|kill|farmerjack)|F libc/i.test(l)).slice(-90).map((l) => l.slice(0, 260)).join('\n')); } catch (x) { console.error('no picture or log:', String(x).slice(0, 300)); } })
  .finally(() => { done = true; console.log(bad ? bad + ' wrong' : 'PASS'); process.exit(bad ? 1 : 0); });
