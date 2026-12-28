/* what the test uses inside the game's page; ShopTest.swift adds it after every load */
window.check = {
  /* the welcome screen says "Tap to start" */
  ready: () => !!document.querySelector('#load.ready'),
  start() { document.getElementById('load').click(); },
  send(what, x, y, buttons) {
    document.querySelector('canvas:not(#load canvas)').dispatchEvent(new MouseEvent(what, { clientX: x, clientY: y, button: 0, buttons, bubbles: true, cancelable: true, view: window }));
  },
  /* a tap on the drawn game, in points of the page */
  tap(x, y) { this.send('mousemove', x, y, 0); this.send('mousedown', x, y, 1); setTimeout(() => this.send('mouseup', x, y, 0), 80); },
  /* a slow finger from one height to another, resting before it lifts */
  drag(x, from, to) {
    this.send('mousemove', x, from, 0); this.send('mousedown', x, from, 1);
    let n = 0; const go = setInterval(() => { n++; this.send('mousemove', x, from + (to - from) * Math.min(1, n / 20), 1); if (n === 35) { clearInterval(go); this.send('mouseup', x, to, 0); } }, 25);
  },
  /* what is stored right now */
  stored() {
    const farm = JSON.parse(localStorage.getItem('farmerjack.public'));
    return JSON.stringify({ paid: Object.keys(JSON.parse(localStorage.getItem('farmerjack.public.paid') || '{}')), nails: farm.nails, receipts: farm.shop.tx.length, own: Object.keys(farm.shop.own) });
  },
};
