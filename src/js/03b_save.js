/* ================= SAVING, COPIES AND RECOVERY (release plan R01) =================
   The farm is one JSON text under KEY, the same as always, so older builds can still read it. Everything that reads or replaces it goes through here.
   - write(): every save is read back. When it fails the farm stored before stays, and a card tells the player.
   - Copies, each under its own key: last (10 minutes of play), day and day2 (the first of today and of the day before), up (as it was before this build first
     opened it), keep and keep2 (the farm that a farm code, an earlier copy or Start over replaced), bad (a damaged save, untouched). A copy is only made of a
     farm that opened, and carries a checksum.
   - open(): runs before the game starts. A save that can't be read is never replaced on its own: the player picks a copy, pastes a farm code or starts anew.
   For a cloud service later: send G.st from saved() below, and hand a farm that comes back to replace(), which checks it and keeps the current one. */
const FarmSave=(()=>{
  const S=n=>KEY+'.'+n,SLOTS=['last','day','day2','up','keep','keep2'],TICK=6e5,NAG=3e5;
  const get=k=>localStorage.getItem(k),peek=k=>{try{return get(k)}catch(e){return null}};
  const put=(k,v)=>{try{localStorage.setItem(k,v);return get(k)===v}catch(e){return false}};
  const sum=t=>{let a=0xdeadbeef,b=0x41c6ce57;for(let i=0;i<t.length;i++){const c=t.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}
    a=Math.imul(a^a>>>16,2246822507)^Math.imul(b^b>>>13,3266489909);b=Math.imul(b^b>>>16,2246822507)^Math.imul(a^a>>>13,3266489909);return(4294967296*(2097151&b)+(a>>>0)).toString(36)};
  const obj=o=>!!o&&typeof o==='object'&&!Array.isArray(o),opt=(o,ks,f)=>ks.every(k=>o[k]==null||f(o[k]));
  const LISTS=['deco','store','bag','cleared','land','heard','gq','mail'],PARTS=['fish','lum','mine','mill','coop','barn','kitch','smith','shop','friend','carp','museum','quest','vol','look','made','stats','login','pet','ped','town','wagon','jewel','mayor','hall','landmark','study','tackle','fest','festOwn','hints','gdone','seenB','bpos','bTop','moved','rib','home','last','achSeen','achC','starN','dev','order','gd','gs'];
  /* the parts every farm has had since the first version; the rest may be missing (loadState adds it) but not be something else */
  const whole=o=>obj(o)&&o.v===2&&Number.isFinite(o.level)&&o.level>=1&&'gold' in o&&'xp' in o&&obj(o.items)&&obj(o.seeds)&&Array.isArray(o.plots)&&o.plots.every(p=>obj(p)&&Number.isFinite(p.c)&&Number.isFinite(p.r))&&
    opt(o,LISTS,Array.isArray)&&opt(o,PARTS,obj)&&opt(o,['toff','xp','gold'],Number.isFinite);
  /* {farm} or {why:'damaged'|'newer'}. deep also runs the whole load on it, so a farm that would stop the game is caught here */
  function parse(raw,deep){let o=null;try{o=JSON.parse(raw)}catch(e){}if(obj(o)&&o.v>2)return{why:'newer'};if(!whole(o))return{why:'damaged'};
    if(deep)try{farmMigrate(JSON.parse(raw))}catch(e){return{why:'damaged'}}return{farm:o}}
  /* ---- copies ---- */
  const wrap=raw=>['FJB1',Date.now(),FJ_BUILD,sum(raw),raw].join('|');
  function copy(slot){const t=peek(S(slot)),m=/^FJB1\|(\d+)\|([^|]*)\|([^|]*)\|/.exec(t||'');if(!m)return null;const raw=t.slice(m[0].length);return sum(raw)===m[3]?{slot,at:+m[1],build:m[2],raw}:null}
  /* the copies that can be opened, newest first */
  function list(){const seen=new Set();return SLOTS.map(copy).filter(Boolean).sort((a,b)=>b.at-a.at).filter(c=>{if(seen.has(c.raw))return false;seen.add(c.raw);c.farm=parse(c.raw,true).farm;return!!c.farm})}
  const day=t=>new Date(t).toDateString();
  /* a few times an hour while the farm is open. The first steps of the tutorial start over on every load, so they need no copy */
  function tick(){const st=G.st;if(G.loading||!st||st.tut<99||taken())return;const l=copy('last'),d=copy('day'),n=Date.now();
    if(!l||Math.abs(n-l.at)>=TICK)put(S('last'),wrap(JSON.stringify(st)));
    if(!d||day(d.at)!==day(n)){if(d&&!put(S('day2'),peek(S('day'))))return;put(S('day'),wrap(JSON.stringify(st)))}}
  /* the farm being played, before another one takes its place. false = there was no room, so nothing may be replaced */
  function keep(){const st=G.st;if(!st||st.tut<99)return true;const raw=JSON.stringify(st),k=copy('keep');if(k&&k.raw===raw)return true;if(k&&!put(S('keep2'),peek(S('keep'))))return false;return put(S('keep'),wrap(raw))}
  /* ---- the farm itself ---- */
  let me=null;/* the name of this window; the one opened last holds the farm (win) */
  let known=null,failed=false,stopped=false,nagAt=0;/* known = the text this page last read or wrote */
  function put1(raw){let was=null;try{was=get(KEY)}catch(e){return false}if(put(KEY,raw)){known=raw;return true}if(was!==null&&peek(KEY)!==was)put(KEY,was);return false}
  /* the farm was opened in another window since: saving, copying or replacing here would undo what is done there. Nothing is stored any more, and a card says so */
  function taken(){if(!stopped&&[null,me].includes(peek(S('win'))))return false;stopped=true;if(!document.getElementById('fjsave'))moved();return true}
  function write(st){let raw;try{raw=JSON.stringify(st);get(KEY)}catch(e){return fail()}
    if(taken())return false
    if(!put1(raw))return fail();if(failed){failed=false;nagAt=0;off('fjsave')}saved();return true}
  function fail(){failed=true;/* not over "Tap to start" or the Done button of a new farm's farmer */const st=G.st;if(G.started&&!(st&&st.tut===1&&!(st.look||{}).set)&&Date.now()>=nagAt)warn();return false}
  function saved(){/* a cloud copy would be queued here */}
  /* put another farm in place of this one: '' or why not ('damaged', 'newer', 'full', 'moved' = another window has it, the card is up). The page has to load again after it */
  function replace(farm){const raw=JSON.stringify(farm),p=parse(raw,true);if(!p.farm)return p.why;if(taken())return'moved';return keep()&&put1(raw)?'':'full'}
  function load(){const raw=peek(KEY);known=raw;if(raw===null)return null;const p=parse(raw);if(p.farm)return p.farm;const c=list()[0];return c?c.farm:null}
  const again=()=>{G.loading=true;location.reload()};
  /* true = go on and start the game; false = the player has to choose first, then go() runs */
  function open(go){let raw;me=me||Date.now().toString(36)+'-'+(performance.now()*1000|0).toString(36);if(!put(S('win'),me))try{localStorage.removeItem(S('win'))}catch(e){}
    try{raw=get(KEY)}catch(e){return true}/* no storage at all: the first save says so */
    const p=raw===null?{why:'missing'}:parse(raw,true),L=p.farm?[]:list();
    if(!p.farm&&(raw!==null||L.length)){if(raw!==null)put(S('bad'),raw);recover(p.why,L,go);return false}
    if(p.farm&&p.farm.tut>=99){const u=copy('up');if(!u||u.build!==FJ_BUILD)put(S('up'),wrap(raw))}
    if(!open.on){open.on=1;setInterval(()=>{if(G.started&&!document.hidden)tick()},60000);
      /* closing the tab or the app: the last seconds count too */window.addEventListener('pagehide',()=>{if(G.started&&G.st&&peek(KEY)===known){G.st.seen=now();save()}});
      /* ask the browser not to clear the farm when space runs low (Firefox would show a question) */try{if(p.farm&&navigator.storage&&navigator.storage.persist&&!/Firefox/.test(navigator.userAgent))navigator.storage.persist().catch(()=>{})}catch(e){}}
    return true}
  /* ---- farm codes: FJ1 = packed, FJ0 = plain, then a checksum. Codes from before the checksum still work ---- */
  async function encode(st){const j=JSON.stringify(st),b64=a=>{let s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode.apply(null,a.subarray(i,i+8192));return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')},end='.'+sum(j);
    try{const z=new Uint8Array(await new Response(new Blob([j]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());return 'FJ1.'+b64(z)+end}catch(e){return 'FJ0.'+b64(new TextEncoder().encode(j))+end}}
  async function decode(code){code=(code||'').replace(/\s+/g,'');const m=/^FJ([01])\.([A-Za-z0-9_-]+)(?:\.([a-z0-9]+))?$/.exec(code);if(!m)return null;
    try{let s=m[2].replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';const bin=atob(s),a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);
      const txt=m[1]==='1'?await new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text():new TextDecoder().decode(a);
      return m[3]&&sum(txt)!==m[3]?null:parse(txt,true).farm||null}catch(e){return null}}
  /* ---- cards: page elements, because the game may not be running ---- */
  const off=id=>{const d=document.getElementById(id);if(d)d.remove()};
  const BTN='font:inherit;color:#24401a;border:3px solid #3d2b2e;border-radius:8px;padding:9px 10px;cursor:pointer;',TAN=BTN+'background:#e2c48f;color:#4a2f22;',GREEN=BTN+'background:#8fdc5f;';
  function el(tag,css,text,tap){const e=document.createElement(tag);e.style.cssText=css;if(text)e.textContent=text;if(tap)e.onclick=tap;return e}
  /* the button Android's Back presses (11c_back.js) */const backs=b=>{b.dataset.back='';return b};
  /* a small card at the bottom; the game goes on behind it */
  function bar(id,text,btns,x){off(id);const d=el('div','position:fixed;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:98;box-sizing:border-box;width:calc(100% - 24px);max-width:340px;background:#f6e7c8;border:3px solid #3d2b2e;border-radius:10px;padding:12px;font:20px Tiny5,VT323,monospace;color:#4a2f22;box-shadow:0 4px 0 #3d2b2e;text-align:center');
    d.id=id;d.setAttribute('role','alert');d.append(el('div','padding:0 26px 10px',text));if(x)d.append(el('div','position:absolute;right:2px;top:0;padding:8px 12px;cursor:pointer','x',x));
    const r=el('div','display:flex;gap:10px');btns.forEach(b=>{b.style.flex='1';r.append(b)});d.append(r);domShield(d);document.body.appendChild(d)}
  function warn(){if(document.getElementById('fjsave'))return;const cb=el('button',TAN,'Copy code',async()=>{const code=await encode(G.st);try{await navigator.clipboard.writeText(code);cb.textContent='Copied!'}catch(e){BaseUI.prototype.codeCard(code)}});
    bar('fjsave','Your farm is not being saved! Free up space on this device.',[cb,el('button',GREEN,'Try again',()=>{off('fjsave');nagAt=0;save()})],()=>{nagAt=Date.now()+NAG;off('fjsave')})}
  function moved(){off('fjsave');bar('fjsave','Your farm is open in another window.',[el('button',GREEN,'Play here',again)])}
  /* the big card with the copies on it. rows(box) fills it and can fill it again */
  function big(){off('fjcopy');const d=el('div','position:fixed;inset:0;z-index:96;display:flex;align-items:center;justify-content:center;box-sizing:border-box;padding:max(8px,env(safe-area-inset-top)) 12px max(8px,env(safe-area-inset-bottom));background:rgba(30,20,20,.55);font:20px Tiny5,VT323,monospace;color:#4a2f22');d.id='fjcopy';
    const b=el('div','display:flex;flex-direction:column;gap:10px;box-sizing:border-box;width:100%;max-width:340px;max-height:100%;overflow-y:auto;touch-action:pan-y;background:#f6e7c8;border:3px solid #3d2b2e;border-radius:10px;padding:12px;box-shadow:0 4px 0 #3d2b2e;text-align:center');d.append(b);domShield(d);document.body.appendChild(d);return b}
  const when=t=>new Date(t).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}),what=f=>`Level ${f.level}, ${(f.gold||0).toLocaleString('en-US')} gold`;
  const row=(c,tap)=>{const b=el('button',TAN+'flex:none;',what(c.farm),tap);b.append(el('div','font-size:16px;color:#6a4a3a',when(c.at)));return b};
  function recover(why,L,go){const b=big(),say=el('div','font-size:16px;color:#a83a2a'),done=farm=>{const r=replace(farm);if(r==='moved'){off('fjcopy');return}if(r){say.textContent='This device is full. Free up space and try again.';b.append(say);return}off('fjcopy');go()};
    b.append(el('div','',why==='newer'?'This farm needs the newest game':why==='missing'?'Your farm is missing':'Your farm could not be read'),el('div','font-size:16px;color:#6a4a3a',L.length?'Pick a copy to go on with.':why==='newer'?'Restart to update.':'Paste a farm code if you have one.'));
    if(why==='newer')b.append(el('button',GREEN+'flex:none;','Restart',again));
    L.forEach(c=>b.append(row(c,()=>done(c.farm))));
    b.append(el('button',TAN+'flex:none;','Paste a farm code',()=>BaseUI.prototype.codeCard()));
    let sure=false;const n=el('button',BTN+'flex:none;background:#e8836a;color:#3d1a14;','Start a new farm',()=>{if(!sure){sure=true;n.textContent='Tap again to start a new farm';return}done(fresh())});b.append(n)}
  /* Settings > Move my farm > Earlier copies */
  function browse(){const b=big(),L=list(),close=()=>{Snd.tap(.9);off('fjcopy')},pick=()=>{b.replaceChildren(el('div','','Earlier copies'));if(!L.length)b.append(el('div','font-size:16px;color:#6a4a3a','None yet.'));L.forEach(c=>b.append(row(c,()=>{Snd.tap(1.1);ask(c)})));b.append(backs(el('button',TAN+'flex:none;','Close',close)))},
      ask=c=>{const say=el('div','font-size:16px;color:#6a4a3a','The farm you have now is kept as a copy.'),r=el('div','display:flex;gap:10px');
        r.append(backs(el('button',TAN+'flex:1;','Back',()=>{Snd.tap(.9);pick()})),el('button',GREEN+'flex:1;','Load it',()=>{const w=replace(c.farm);if(w){Snd.nope();if(w==='moved'){off('fjcopy');return}say.style.color='#a83a2a';say.textContent='This device is full. Nothing was changed.';return}again()}));
        b.replaceChildren(el('div','','Go back to this farm?'),el('div','',what(c.farm)),el('div','font-size:16px;color:#6a4a3a',when(c.at)),say,r)};pick()}
  return{write,load,open,replace,parse,list,tick,encode,decode,browse,warn,again,failing:()=>failed}})();
/* the phone app's first launch hands over the farm from the old app */
(()=>{try{const h=location.hash||'';if(!h.startsWith('#fjimport='))return;let raw='';try{raw=decodeURIComponent(h.slice(10))}catch(e){}history.replaceState(null,'',location.pathname+location.search);if(localStorage.getItem(KEY)===null&&FarmSave.parse(raw).farm)localStorage.setItem(KEY,raw)}catch(e){}})();
