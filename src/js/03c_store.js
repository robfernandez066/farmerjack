/* ================= REAL PURCHASES (the apps) =================
   Only the apps have a real store: the plugin @capgo/native-purchases (app/) talks to Apple, on Android to Google, and to nobody else. Where nothing
   else is said, "Apple" below means both. Without the plugin appStore stays null: the website sells nothing, and the development build sells from its test store (08d_store.js).
   What the player owns comes from Apple and is remembered on the phone under PAID_KEY, not in the farm: Start over, another farm or somebody else's farm code neither
   takes it away nor hands it out. The nail pouch is used up: it goes into the farm, once per receipt (actPaidPouch), and only then is Apple told that it was delivered.
   Until then Apple hands the receipt over again at every start, so a closed app or a full phone loses nobody's money.
   What Google does differently (google): a purchase that still has to be paid (cash at a shop) is listed too, with another state than '1'; a refunded one is simply gone from
   the list; the pouch has to be used up (consumePurchase) before it can be bought again; and what is not finished within three days is paid back. And the plugin can only do one thing at a time
   there: every call ends the connection of the one before, also while that one still waits for its answer. So on Android everything takes its turn in one queue (turn). */
const PAID_KEY=KEY+'.paid',PAID_ID='com.everacre.game.',ASK_MS=30000;
/* our names -> Apple's and Google's. Never change one after its first sale */
const PAID_SKU={supporter:'supporter',adSkip:'adskip',helpers3:'helpers3',autoFish:'autofish',autoChop:'autochop',autoMine:'automine',cottage:'moonlitgarden',nails:'nails5'};
function makeAppStore(P,google){
  const bySku=Object.fromEntries(Object.entries(PAID_SKU).map(([k,s])=>[PAID_ID+s,k])),price={};let own={},pouches=0,loading=null,chain=Promise.resolve();
  try{own=JSON.parse(localStorage.getItem(PAID_KEY))||{}}catch(e){}
  const keep=()=>{try{const s=JSON.stringify(own);localStorage.setItem(PAID_KEY,s);return localStorage.getItem(PAID_KEY)===s}catch(e){return false}};
  const unpaid=t=>google&&String(t.purchaseState)!=='1',
    /* a question that is never answered counts as failed, so it can't hold up everything after it */ask=p=>{let w;return Promise.race([p,new Promise((_,no)=>{w=setTimeout(()=>no(Error('no answer')),ASK_MS)})]).finally(()=>clearTimeout(w))},
    finish=(t,id)=>ask(google&&id==='nails'?P.consumePurchase({purchaseToken:t.transactionId}):P.finishTransaction({transactionId:String(t.transactionId)}));
  /* one receipt: give what was bought, make sure it is stored, then tell Apple. false = it stays open and comes back */
  async function deliver(t){const id=t&&bySku[t.productIdentifier];if(!id||t.verificationError||unpaid(t))return false;
    if(t.revocationDate){if(id!=='nails'){delete own[id];keep()}}/* refunded */
    else if(id==='nails'){if(!G.st)return false;if(actPaidPouch(String(t.transactionId)).ok)pouches++;if(!save())return false}
    else{own[id]=1;if(!keep())return false}
    await finish(t,id).catch(()=>{});return true}
  /* receipts are handled one after another */
  const queue=f=>{const r=chain.then(f);chain=r.catch(()=>{});return r},/* async: a plugin that breaks at once counts as failed too */turn=google?queue:async f=>f();
  /* what Apple says is owned. Something remembered here goes only when Apple shows it as refunded: an answer that is empty (signed out, no connection) takes nothing away.
     On Android what is missing from Google's answer is gone (refunded, or another account), and it is back as soon as Google lists it again. No answer takes nothing away */
  const sync=()=>queue(async()=>{const L=(await ask(P.getPurchases({}))).purchases||[],good={},bad={};L.forEach(t=>{const id=bySku[t.productIdentifier];if(id&&id!=='nails'&&!t.verificationError&&!unpaid(t))(t.revocationDate?bad:good)[id]=1});
    /* a pouch Google counts as delivered but not as used up is in no other list, and would block the next one */if(google)for(const t of L)if(bySku[t.productIdentifier]==='nails')await deliver(t);
    if(google)own={};Object.keys(bad).forEach(k=>delete own[k]);Object.assign(own,good);keep();return Object.keys(good).length});
  const open=()=>queue(async()=>{for(const t of(await ask(P.getUnfinishedTransactions({}))).transactions||[])await deliver(t)});
  /* Google sells nothing twice that is still open. Paid for and not given yet: give it now. Not paid for yet: it still waits. A pouch that was only not used up: that is done now, and the next tap buys */
  const again=async id=>{const n=pouches,got=()=>id==='nails'?pouches>n:own[id];try{await open();if(got())return'ok';await sync();if(got())return'ok';return((await turn(()=>ask(P.getPurchases({})))).purchases||[]).some(t=>bySku[t.productIdentifier]===id&&unpaid(t))?'wait':'fail'}catch(e){return'fail'}};
  const redraw=()=>{const u=G.ui;if(u&&G.started&&u.sys.isActive())u.refreshHud()};
  return{
    /* own[k], or a pack that holds it */has:k=>!!own[k]||Object.keys(own).some(p=>PRODUCTS[p]&&(PRODUCTS[p].own||[]).includes(k)),
    /* Apple's own price text, in the player's money; null = not known (yet), so it can't be bought */price:id=>price[id]||null,
    /* prices; true = there is something new to show */
    load(){if(loading)return loading;const ids=Object.keys(bySku);if(ids.every(s=>price[bySku[s]]))return Promise.resolve(false);
      return loading=turn(()=>ask(P.getProducts({productIdentifiers:ids,productType:'inapp'}))).then(r=>{let n=0;(r&&r.products||[]).forEach(p=>{const id=bySku[p.identifier];if(id&&p.priceString&&!price[id]){price[id]=p.priceString;n++}});return n>0},()=>false).finally(()=>{loading=null})},
    /* 'ok', 'cancel' (closed Apple's sheet), 'wait' (a parent has to approve: it arrives by itself later) or 'fail' */
    buy:id=>turn(()=>P.purchaseProduct({productIdentifier:PAID_ID+PAID_SKU[id],productType:'inapp',quantity:1,autoAcknowledgePurchases:false})).then(t=>queue(()=>deliver(t)).then(ok=>ok?'ok':'wait'),
      e=>{const m=String(e&&e.message||e)+' '+(e&&e.code||'');if(google&&/ALREADY_OWNED/.test(m))return again(id);return/cancel/i.test(m)?'cancel':/pending/i.test(m)?'wait':'fail'}),
    /* 'ok' = something is owned, 'none', or 'fail' */
    restore:()=>(async()=>google||P.restorePurchases())().then(open).then(sync).then(n=>{redraw();return n?'ok':'none'},()=>'fail'),
    /* once the farm is loaded (whatever the store does, the game starts): receipts left open, what is owned, prices, and purchases that arrive while playing */
    begin(){(async()=>P.addListener('transactionUpdated',t=>queue(()=>deliver(t)).then(redraw,()=>{})))().catch(()=>{});const look=()=>open().catch(()=>{}).then(sync).then(redraw,()=>{}),first=look();if(google)first.then(()=>this.load());else this.load();
      /* Google tells of a refund, or a purchase made elsewhere, only when asked */if(google)document.addEventListener('visibilitychange',()=>{if(!document.hidden)look()})}}}
{const C=window.Capacitor,P=C&&C.Plugins&&C.Plugins.NativePurchases;if(!TEST_STORE&&P)appStore=makeAppStore(P,C.getPlatform()==='android')}
