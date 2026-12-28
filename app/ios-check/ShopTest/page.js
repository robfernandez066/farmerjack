/* what the test uses inside the game's page; ShopTest.swift adds it after every load */
window.check = {
  /* the welcome screen says "Tap to start" */
  ready: () => !!document.querySelector('#load.ready'),
  start() { document.getElementById('load').click(); },
  /* a tap on the drawn game, in points of the page */
  tap(x, y) {
    const on = document.querySelector('canvas:not(#load canvas)');
    const send = (what, buttons) => on.dispatchEvent(new MouseEvent(what, { clientX: x, clientY: y, button: 0, buttons, bubbles: true, cancelable: true, view: window }));
    send('mousemove', 0); send('mousedown', 1); setTimeout(() => send('mouseup', 0), 80);
  },
  /* what is stored right now */
  stored() {
    const farm = JSON.parse(localStorage.getItem('farmerjack.public'));
    return JSON.stringify({ paid: Object.keys(JSON.parse(localStorage.getItem('farmerjack.public.paid') || '{}')), nails: farm.nails, receipts: farm.shop.tx.length, own: Object.keys(farm.shop.own) });
  },
};
