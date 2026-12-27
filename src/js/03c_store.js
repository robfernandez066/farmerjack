/* ================= REAL PURCHASES (the iPhone app) =================
   Only the app has Apple's store: the plugin @capgo/native-purchases (app/) talks to Apple and to nobody else. Without it appStore stays null: the website sells nothing,
   and the development build sells from its test store (08d_store.js).
   What the player owns comes from Apple and is remembered on the phone under PAID_KEY, not in the farm: Start over, another farm or somebody else's farm code neither
   takes it away nor hands it out. The nail pouch is used up: it goes into the farm, once per receipt (actPaidPouch), and only then is Apple told that it was delivered.
   Until then Apple hands the receipt over again at every start, so a closed app or a full phone loses nobody's money. */
const PAID_KEY=KEY+'.paid',PAID_ID='com.everacre.game.';
/* our names -> Apple's. Never change one after its first sale */
const PAID_SKU={supporter:'supporter',adSkip:'adskip',helpers3:'helpers3',autoFish:'autofish',autoChop:'autochop',autoMine:'automine',cottage:'moonlitgarden',nails:'nails5'};
function makeAppStore(P){
  const bySku=Object.fromEntries(Object.entries(PAID_SKU).map(([k,s])=>[PAID_ID+s,k])),price={};let own={},loading=null,chain=Promise.resolve();
  try{own=JSON.parse(localStorage.getItem(PAID_KEY))||{}}catch(e){}
  const keep=()=>{try{const s=JSON.stringify(own);localStorage.setItem(PAID_KEY,s);return localStorage.getItem(PAID_KEY)===s}catch(e){return false}};
  /* one receipt: give what was bought, make sure it is stored, then tell Apple. false = it stays open and comes back */
  async function deliver(t){const id=t&&bySku[t.productIdentifier];if(!id||t.verificationError)return false;
    if(t.revocationDate){if(id!=='nails'){delete own[id];keep()}}/* refunded */
    else if(id==='nails'){if(!G.st)return false;actPaidPouch(String(t.transactionId));if(!save())return false}
    else{own[id]=1;if(!keep())return false}
    await P.finishTransaction({transactionId:String(t.transactionId)}).catch(()=>{});return true}
  /* receipts are handled one after another */
  const queue=f=>{const r=chain.then(f);chain=r.catch(()=>{});return r};
  /* what Apple says is owned. Something remembered here goes only when Apple shows it as refunded: an answer that is empty (signed out, no connection) takes nothing away */
  const sync=()=>queue(async()=>{const L=(await P.getPurchases({})).purchases||[],good={},bad={};L.forEach(t=>{const id=bySku[t.productIdentifier];if(id&&id!=='nails'&&!t.verificationError)(t.revocationDate?bad:good)[id]=1});
    Object.keys(bad).forEach(k=>delete own[k]);Object.assign(own,good);keep();return Object.keys(good).length});
  const open=()=>queue(async()=>{for(const t of(await P.getUnfinishedTransactions({})).transactions||[])await deliver(t)});
  const redraw=()=>{const u=G.ui;if(u&&G.started&&u.sys.isActive())u.refreshHud()};
  return{
    /* own[k], or a pack that holds it */has:k=>!!own[k]||Object.keys(own).some(p=>PRODUCTS[p]&&(PRODUCTS[p].own||[]).includes(k)),
    /* Apple's own price text, in the player's money; null = not known (yet), so it can't be bought */price:id=>price[id]||null,
    /* prices; true = there is something new to show */
    load(){if(loading)return loading;const ids=Object.keys(bySku);if(ids.every(s=>price[bySku[s]]))return Promise.resolve(false);
      return loading=P.getProducts({productIdentifiers:ids,productType:'inapp'}).then(r=>{let n=0;(r.products||[]).forEach(p=>{const id=bySku[p.identifier];if(id&&p.priceString&&!price[id]){price[id]=p.priceString;n++}});return n>0},()=>false).finally(()=>{loading=null})},
    /* 'ok', 'cancel' (closed Apple's sheet), 'wait' (a parent has to approve: it arrives by itself later) or 'fail' */
    buy:id=>P.purchaseProduct({productIdentifier:PAID_ID+PAID_SKU[id],productType:'inapp',quantity:1,autoAcknowledgePurchases:false}).then(t=>queue(()=>deliver(t)).then(ok=>ok?'ok':'wait'),
      e=>{const m=String(e&&e.message||e);return/cancel/i.test(m)?'cancel':/pending/i.test(m)?'wait':'fail'}),
    /* 'ok' = something is owned, 'none', or 'fail' */
    restore:()=>P.restorePurchases().then(open).then(sync).then(n=>{redraw();return n?'ok':'none'},()=>'fail'),
    /* once the farm is loaded: receipts left open, what is owned, prices, and purchases that arrive while playing */
    begin(){P.addListener('transactionUpdated',t=>queue(()=>deliver(t)).then(redraw,()=>{}));open().catch(()=>{}).then(sync).then(redraw,()=>{});this.load()}}}
{const C=window.Capacitor,P=C&&C.Plugins&&C.Plugins.NativePurchases;if(!TEST_STORE&&P&&C.getPlatform&&C.getPlatform()==='ios')appStore=makeAppStore(P)}
