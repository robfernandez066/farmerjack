/* ================= SOUND (soft synthesized SFX + generative cozy music) ================= */
/* Android WebView / mobile Chrome: touchstart is not a user gesture, so an AudioContext made there stays suspended (no sound in the APK).
   Resume it on the next real gesture (touchend / pointerup / click / key), and again after the app comes back from the background. */
['touchend','pointerup','click','keydown'].forEach(e=>document.addEventListener(e,()=>{const c=Snd.ctx;if(!c||document.hidden)return;if(Snd.stale){Snd.revive();return}if(c.state!=='running')c.resume().catch(()=>{})},true));
/* Rob (Dec 15): after the app came back from the background the sound was gone for good (Android can leave the old context dead). On return, the next tap builds a fresh audio context and restarts the music. */
document.addEventListener('visibilitychange',()=>{if(!Snd.ctx)return;if(document.hidden){Snd.stale=false;Snd.ctx.suspend().catch(()=>{})}else{Snd.stale=true;Snd.ctx.resume().catch(()=>{})}});
const Snd={ctx:null,
  init(){if(this.ctx){if(this.ctx.state!=='running')this.ctx.resume();return}const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
    const c=this.ctx=new AC();this.master=c.createGain();this.master.gain.value=.9*this.vol().m;
    const comp=c.createDynamicsCompressor();comp.threshold.value=-20;comp.ratio.value=3;this.master.connect(comp);comp.connect(c.destination);
    this.sfx=c.createGain();this.sfx.gain.value=(G.st&&G.st.sfx===false)?0:.6;const soft=c.createBiquadFilter();soft.type='lowpass';soft.frequency.value=5200;this.sfx.connect(soft);soft.connect(this.master);
    this.mus=c.createGain();this.mus.gain.value=0;this.musV=c.createGain();this.mus.connect(this.musV);this.musV.connect(this.master);this.ambB=c.createGain();this.ambB.connect(this.master);this.applyVol();
    this.echo();
    const nb=c.createBuffer(1,c.sampleRate,c.sampleRate),d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;this.nb=nb;/*@dev*/window.__Snd=this;/*@/dev*/this.loadSmp();
    setTimeout(()=>{if(G.ui&&G.ui.buildWeather&&G.ui.sys.isActive())G.ui.buildWeather()},200);
  },
  tone({f=440,f2=null,type='sine',a=.004,d=.15,v=.2,t=0,dest=null,detune=0}){if(!this.ctx)return;if(!isFinite(f)||!isFinite(d)||!isFinite(v)||!isFinite(t))return;if(f2!=null&&!isFinite(f2))f2=null; /* a NaN here crashed greenhouse planting */const c=this.ctx,t0=c.currentTime+t,o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.setValueAtTime(f,t0);o.detune.value=detune;if(f2)o.frequency.exponentialRampToValueAtTime(f2,t0+d*.8);
    g.gain.setValueAtTime(0,t0);g.gain.linearRampToValueAtTime(v,t0+a);g.gain.exponentialRampToValueAtTime(.0001,t0+a+d);o.connect(g);g.connect(dest||this.sfx);o.start(t0);o.stop(t0+a+d+.05);return g},
  noise({f=1000,f2=null,q=1,type='bandpass',a=.005,d=.1,v=.2,t=0}){if(!this.ctx)return;if(!isFinite(f)||!isFinite(d)||!isFinite(v)||!isFinite(t))return;if(f2!=null&&!isFinite(f2))f2=null;const c=this.ctx,t0=c.currentTime+t,s=c.createBufferSource(),fl=c.createBiquadFilter(),g=c.createGain();s.buffer=this.nb;fl.type=type;fl.frequency.setValueAtTime(f,t0);fl.Q.value=q;if(f2)fl.frequency.exponentialRampToValueAtTime(f2,t0+d);
    g.gain.setValueAtTime(0,t0);g.gain.linearRampToValueAtTime(v,t0+a);g.gain.exponentialRampToValueAtTime(.0001,t0+a+d);s.connect(fl);fl.connect(g);g.connect(this.sfx);s.start(t0,Math.random()*.5);s.stop(t0+a+d+.05)},
  pent:[0,2,4,7,9,12,14,16,19,21,24,26],
  n(m){return 440*Math.pow(2,(m-69)/12)},
  revive(){const old=this.ctx;this.stale=false;const mus=!!this.musT||!!(G.st&&G.st.music);clearInterval(this.musT);this.musT=null;this.musF=null;this.musicOn=false;const ak=this.amb&&this.amb.kind,wk=this.wxKind;this.amb=null;this.wxAmb=null;this.wxKind=null;this.ctx=null;try{old&&old.close()}catch(e){}
    /* Rob (Dec 18): sounds half-broken after minimize: the new context's clock restarts at 0, so old per-clip cooldown times blocked clips (coins, plant, harvest) */
    this.smpLast={};this.smpEnd=[];this.lastA=-9;this.bigT=-9;
    this.init();if(!this.ctx)return;this.ctx.resume().catch(()=>{});if(mus&&G.st&&G.st.music!==false)this.startMusic();if(ak)this.startAmb(ak);if(wk&&wk!=='clear')this.weatherAmb(wk)},
  /* Rob (Dec 17): volume sliders. st.vol {m,mu,sf,am} 0..1; ambience was too loud -> its bus tops out at .55 and defaults to half */
  vol(){const st=G.st;if(!st)return{m:1,mu:1,sf:1,am:.5};if(!st.vol)st.vol={m:1,mu:st.music===false?0:1,sf:st.sfx===false?0:1,am:st.sfx===false?0:.5/* an old save with sounds off stays quiet: that switch muted the rain too */};return st.vol},
  applyVol(){const v=this.vol(),c=this.ctx;if(!c)return;const set=(n,x)=>{if(!n)return;n.gain.cancelScheduledValues(c.currentTime);n.gain.setTargetAtTime(x,c.currentTime,.03)};set(this.master,.9*v.m);set(this.musV,v.mu);set(this.sfx,.6*v.sf);set(this.ambB,.55*v.am)},
  applySfx(){this.applyVol()},
  /* Rob's UI pack (Dec 18): recorded tap/open/close/select/nope. A dedicated UI sound replaces a button click from the same press (no stacked clicks). */
  uiDed(){const c=this.ctx;if(!c)return;const t=c.currentTime;if(this.tapSrc&&t-this.tapT<.14){try{this.tapSrc.stop()}catch(e){}}this.tapSrc=null;this.dedT=t},
  tap(p=1){if(this.btnRec){this.btnRec.push(()=>this.tap(p));return}const c=this.ctx;if(c&&c.currentTime-(this.dedT??-9)<.14)return;if(this.bufs&&this.bufs.ui_button_tap){if(this.smp('ui_button_tap',1,0,.04)){this.tapSrc=this.lastSrc;this.tapT=c.currentTime}return}this.tone({f:640*p,f2:520*p,d:.09,v:.2});this.tone({f:1280*p,d:.04,v:.04})},
  select(){if(this.btnRec){this.btnRec.push(()=>this.select());return}this.uiDed();if(this.smp('ui_select_tool',1,0,.08))return;this.tone({f:640*1.15,f2:520*1.15,d:.09,v:.2});this.tone({f:this.n(84),type:'triangle',d:.15,v:.07,t:.04})},
  nope(){this.uiDed();if(this.smp('ui_nope',1,0,.2))return;this.tone({f:240,f2:190,type:'triangle',d:.13,v:.12})},
  plant(i){this.noise({type:'lowpass',f:700,d:.07,v:.35});this.tone({f:190,f2:110,d:.1,v:.25});this.tone({f:this.n(72+this.pent[Math.min(Math.max(0,i|0),11)]),type:'triangle',d:.22,v:.08,t:.02})},
  water(i){this.noise({f:2600,f2:1100,q:1.5,d:.2,v:.16});this.tone({f:700+i*45,f2:1100+i*60,d:.07,v:.07,t:.03});this.tone({f:900+i*45,f2:1400+i*60,d:.06,v:.05,t:.09})},
  harvest(i){this.noise({f:1400,f2:5000,q:.8,d:.12,v:.16});this.tone({f:this.n(76+this.pent[Math.min(Math.max(0,i|0),11)]),type:'triangle',d:.28,v:.12,t:.03});this.tone({f:this.n(88+this.pent[Math.min(Math.max(0,i|0),11)]),d:.15,v:.03,t:.03})},
  /* Rob (Dec 17): recorded coin / pickup pack. coinsUp = one handful per payout, collect = one pop instead of chime+pop */
  coinsUp(){if(!this.smp('ui_coin_count_up',1.35,0,.12))this.coin()},
  collect(){if(!this.smp('farm_collect_goods',1,0,.07)){this.chime();this.pop()}},
  tick(){if(!this.smp('ui_item_fly_tick',1,0,.07))this.tone({f:1200+Math.random()*200,d:.05,v:.035})},
  coin(i=0){if(this.smp('ui_coin',1.35,0,.06))return;const p=1+Math.min(i,8)*.03;this.tone({f:1568*p,type:'triangle',d:.18,v:.09});this.tone({f:2093*p,type:'triangle',d:.3,v:.08,t:.06})},
  pop(){if(this.smp('farm_pop',1,0,.05))return;this.tone({f:420,f2:900,d:.08,v:.12})},
  grow(){this.tone({f:this.n(91),d:.25,v:.03});this.tone({f:this.n(96),d:.3,v:.025,t:.05})},
  whoosh(up=true){if(this.btnRec){this.btnRec.push(()=>this.whoosh(up));return}if(up&&this.ctx&&this.ctx.currentTime-(this.sigT??-9)<.4)return;/* a building's own open sound replaces the page turn */this.uiDed();if(this.smp(up?'ui_menu_open':'ui_menu_close',1,0,.15))return;this.noise({f:up?400:1400,f2:up?1600:350,q:.9,d:.18,v:.09})},
  carp(){this.tone({f:330,f2:390,type:'triangle',d:.1,v:.1});this.tone({f:440,f2:500,type:'triangle',d:.12,v:.09,t:.13})},
  flour(){this.noise({type:'lowpass',f:900,f2:300,d:.25,v:.18});this.tone({f:this.n(79),type:'triangle',d:.2,v:.05,t:.03})},
  /* Rob's construction pack (Dec 18): one recorded hammer strike per hit, no pitch ladder */
  build(i){if(this.smp('farm_hammer',1,0,.1))return;this.noise({type:'lowpass',f:1000,d:.06,v:.3});this.tone({f:160+i*30,f2:90,d:.09,v:.2})},
  /* visitors pop in and out: a soft breath of air with a small round pop, no chime */
  /* a letter came */
  shutter(){this.noise({type:'bandpass',f:2600,f2:1500,q:1.2,d:.035,v:.16});this.tone({f:420,f2:300,type:'triangle',d:.05,v:.08});this.noise({type:'bandpass',f:1700,f2:900,q:1.2,d:.06,v:.13,t:.085});this.tone({f:300,f2:210,type:'triangle',d:.07,v:.07,t:.085})},
  mail(){this.noise({type:'lowpass',f:900,f2:500,d:.07,v:.1});this.tone({f:this.n(79),type:'triangle',d:.22,v:.07,t:.08});this.tone({f:this.n(84),type:'triangle',d:.34,v:.06,t:.2})},
  poof(){this.noise({type:'lowpass',f:1100,f2:350,d:.24,v:.13});this.tone({f:300,f2:480,d:.09,v:.06,t:.03})},
  villager(){this.tone({f:520,f2:600,d:.08,v:.1});this.tone({f:660,f2:760,d:.1,v:.1,t:.12})},
  level(){[72,76,79,84,88].forEach((m,i)=>{this.tone({f:this.n(m),type:'triangle',d:.5,v:.11,t:i*.09});this.tone({f:this.n(m+12),d:.35,v:.03,t:i*.09})});for(let i=0;i<8;i++)this.tone({f:this.n(96+this.pent[i%6]),d:.2,v:.025,t:.5+i*.05})},
  /* Rob (Dec 17): the buy thud sounded like the planting sound -> recorded coins only */
  buy(){if(this.bufs&&this.bufs.ui_coin_count_up){this.coinsUp();return}this.coin();this.noise({type:'lowpass',f:500,d:.1,v:.3,t:.05});this.tone({f:160,f2:90,d:.14,v:.22,t:.05})},
  // ---- round 4 sfx: friendship, decorating, weather ----
  oink(){this.tone({f:230,f2:170,type:'square',d:.09,v:.05});this.tone({f:210,f2:150,type:'square',d:.12,v:.05,t:.13})},
  moo(){this.tone({f:150,f2:118,type:'triangle',d:.55,v:.11,a:.06});this.tone({f:300,f2:236,d:.45,v:.025,a:.06})},
  pet(k){const kind=(PET_KINDS[k]||PET_KINDS.cat).snd;if(this.smp(kind==='dog'?'pet_dog':'pet_cat',1,0,.6))return;if(kind==='dog'){this.tone({f:this.n(57),f2:this.n(53),type:'triangle',d:.09,v:.12});this.tone({f:this.n(59),f2:this.n(54),type:'triangle',d:.11,v:.1,t:.16})}else{this.tone({f:this.n(83),f2:this.n(90),type:'triangle',d:.12,v:.05});this.tone({f:this.n(90),f2:this.n(84),type:'triangle',d:.24,v:.05,t:.11})}this.tone({f:this.n(96),d:.1,v:.012,t:.2})},
  reroll(i){this.tone({f:this.n(72+this.pent[i%6]),type:'triangle',d:.06,v:.05});this.tone({f:this.n(96),d:.03,v:.012})},
  heart(){this.tone({f:this.n(81),f2:this.n(86),d:.16,v:.08});this.tone({f:this.n(88),type:'triangle',d:.28,v:.05,t:.07});this.tone({f:this.n(100),d:.12,v:.015,t:.1})},
  heartUp(){[76,81,85,88,93].forEach((m,i)=>{this.tone({f:this.n(m),type:'triangle',d:.45,v:.09,t:i*.08});this.tone({f:this.n(m+12),d:.3,v:.02,t:i*.08})});this.tone({f:this.n(64),d:.9,v:.05,a:.05});for(let i=0;i<6;i++)this.tone({f:this.n(100+this.pent[i]),d:.15,v:.012,t:.4+i*.05})},
  deco(d,i=0){const p=1+Math.min(i,6)*.03,k=d.k;this.uiDed();
    {const n=d.g?'build_place_path':(k.startsWith('fence')||k==='bench'||k==='barrel_planter'||k==='scarecrow')?'build_place_fence':k.startsWith('flowerbed')?'build_place_flowerbed':'build_place_item';if(this.smp(n,1,0,.06))return}
    if(d.g){this.noise({type:'lowpass',f:k==='path_gravel'?1600:700,f2:300,d:.12,v:.28});this.tone({f:210*p,f2:150*p,d:.1,v:.16});this.tone({f:this.n(79),type:'triangle',d:.15,v:.03,t:.04});return}
    if(k.startsWith('fence')||k==='bench'||k==='barrel_planter'||k==='scarecrow'){this.noise({type:'lowpass',f:1000,d:.05,v:.28});this.tone({f:180*p,f2:95,d:.1,v:.24});this.tone({f:560*p,f2:450*p,type:'triangle',d:.1,v:.1});this.tone({f:this.n(84),type:'triangle',d:.25,v:.04,t:.08});return}
    if(k.startsWith('flowerbed')){this.noise({type:'highpass',f:2500,f2:4000,d:.18,v:.06});this.noise({type:'lowpass',f:600,d:.07,v:.2});this.tone({f:this.n(88)*p,type:'triangle',d:.3,v:.06,t:.05});this.tone({f:this.n(95)*p,d:.25,v:.03,t:.12});return}
    this.noise({type:'lowpass',f:800,d:.06,v:.25});this.tone({f:150,f2:90,d:.12,v:.2});[84,91].forEach((m,j)=>this.tone({f:this.n(m),type:'triangle',d:.35,v:.05,t:.06+j*.08}))},
  /* Rob's building pack (Dec 18): each production building has its own sound when the player taps it open (once per open, not on re-renders) */
  bldOpen(k){const c=this.ctx,n='building_'+(k==='tailor'?'loom':k)+'_open';if(!c||!(this.bufs&&this.bufs[n]))return;this.uiDed();if(this.sigSrc){try{this.sigSrc.stop(c.currentTime+.08)}catch(e){}this.sigSrc=null}if(this.smp(n,1,0,.25)){this.sigSrc=this.lastSrc;this.sigT=c.currentTime}},
  anvil(){if(!this.smp('farm_nail_buy',1,0,.1))this.tone({f:1900,d:.06,v:.05})},
  decoRemove(){this.uiDed();if(this.smp('build_remove_item',1,0,.06))return;this.tone({f:900,f2:420,d:.1,v:.1});this.noise({f:1600,f2:500,q:.9,d:.14,v:.07,t:.02})},
  // rain = soft filtered noise + the odd drip; snow = a hush of wind. Separate from the fishing/woods ambience slot
  // Loops never stop for a volume slider: at 0 their bus is silent and they carry on, so raising it brings them back (Rob, Dec 22)
  weatherAmb(kind){if(!this.ctx||kind===this.wxKind)return;this.wxKind=kind;const c=this.ctx;
    if(this.wx&&this.wx.n){this.bedStop(this.wx);this.wx=null}
    if((kind==='rain'||kind==='snow')&&!this.wxSynth){const a=this.bed(kind==='rain'?'amb_rain_loop':'amb_snow_hush_loop',1,()=>{if(this.wx===a){this.wx=null;this.wxSynth=1;const k=this.wxKind;this.wxKind=null;this.weatherAmb(k)}});this.wx=a;return}
    if(this.wx){const a=this.wx;this.wx=null;a.g.gain.cancelScheduledValues(c.currentTime);a.g.gain.setValueAtTime(a.g.gain.value,c.currentTime);a.g.gain.linearRampToValueAtTime(0,c.currentTime+1.2);clearInterval(a.drip);setTimeout(()=>{try{a.s.stop()}catch(e){}},1400)}
    if(kind!=='rain'&&kind!=='snow')return;const s=c.createBufferSource();s.buffer=this.nb;s.loop=true;const f=c.createBiquadFilter(),f2=c.createBiquadFilter(),g=c.createGain();
    if(kind==='rain'){f.type='bandpass';f.frequency.value=1100;f.Q.value=.5;f2.type='lowpass';f2.frequency.value=2200} /* Rob: rain was too loud/hissy */else{f.type='lowpass';f.frequency.value=480;f2.type='highpass';f2.frequency.value=90}
    s.connect(f);f.connect(f2);f2.connect(g);g.connect(this.ambB);g.gain.setValueAtTime(0,c.currentTime);g.gain.linearRampToValueAtTime(kind==='rain'?.016:.03,c.currentTime+3);s.start();
    const drip=kind==='rain'?setInterval(()=>{if(c.state!=='running')return;if(Math.random()<.3){const b=1500+Math.random()*900;this.tone({f:b,f2:b*.7,d:.04,v:.012,dest:this.ambB})}},500):0;this.wx={s,g,drip}},
  // ---- fishing sfx ----
  cast(){if(this.smp('fish_cast'))return;this.noise({f:450,f2:2400,q:.8,d:.28,v:.1});this.tone({f:1800,f2:2600,d:.05,v:.02,t:.02})},
  reelOut(){if(this.bufs&&this.bufs.fish_cast&&this.ctx&&this.ctx.currentTime-(this.smpLast.fish_cast??-9)<.8)return;/* cast clip already has the line whizz */if(this.smp('fish_line_reel',1,0,.3))return;for(let i=0;i<7;i++)this.tone({f:2100-i*90,type:'triangle',d:.02,v:.03,t:i*.055})},
  plop(){if(this.smp('fish_bobber_plop'))return;this.tone({f:820,f2:240,d:.13,v:.16});this.noise({type:'lowpass',f:900,d:.12,v:.14,t:.01});this.tone({f:1300,f2:900,d:.05,v:.03,t:.08})},
  nibble(){if(this.smp('fish_nibble'))return;this.tone({f:560,f2:400,d:.06,v:.08});this.noise({type:'lowpass',f:700,d:.05,v:.06})},
  bite(){if(this.smp('fish_bite',1.2))return;this.tone({f:300,f2:150,d:.16,v:.18});this.noise({f:1200,f2:400,d:.18,v:.12});this.tone({f:1320,type:'triangle',d:.18,v:.08,t:.12});this.tone({f:1760,type:'triangle',d:.22,v:.07,t:.2})},
  click(p){if(this.smp('fish_reel_click',1,0,.08))return;this.tone({f:1500+p*900,type:'triangle',d:.018,v:.035})},
  splash(big){if(this.smp(big?'fish_splash_big':'fish_splash_small'))return;this.noise({f:1800,f2:500,q:.7,d:big?.4:.25,v:big?.2:.14});this.tone({f:500,f2:200,d:.15,v:.1})},
  escape(){this.splash(false);[67,64,60].forEach((m,i)=>this.tone({f:this.n(m),type:'triangle',d:.28,v:.07,t:.15+i*.13}))},
  sting(r){const seqs=[[72,79],[72,76,79,84],[71,74,78,83,86],[72,76,79,84,88,91]];seqs[r].forEach((m,i)=>{this.tone({f:this.n(m),type:'triangle',d:.4+r*.1,v:.1,t:i*.08});this.tone({f:this.n(m+12),d:.3,v:.025,t:i*.08})});if(r>=2)for(let i=0;i<10;i++)this.tone({f:this.n(96+this.pent[i%7]),d:.2,v:.02,t:.4+i*.05})},
  token(i=0){const p=1+Math.min(i,8)*.04;this.tone({f:900*p,f2:720*p,type:'triangle',d:.08,v:.1});this.tone({f:1350*p,d:.15,v:.05,t:.04})},
  chirp(){const b=2600+Math.random()*800;this.tone({f:b,f2:b*1.25,d:.06,v:.018});this.tone({f:b*1.1,f2:b*1.35,d:.07,v:.015,t:.11})},
  chime(){this.tone({f:this.n(84),type:'triangle',d:.4,v:.06});this.tone({f:this.n(91),type:'triangle',d:.5,v:.05,t:.1})},
  /* Rob (Dec 17): recorded ambience beds (sprites/sfx/ambient, 22kHz mono loops), lazy-loaded and cached; .5s fades; stale loads ignored.
     Synth versions (startAmbS / old weather noise) only if a file fails. */
  bedBuf(n){this.abufs=this.abufs||{};if(!this.abufs[n])this.abufs[n]=fetch('sprites/sfx/ambient/'+n+'.wav').then(r=>r.ok?r.arrayBuffer():Promise.reject()).then(a=>new Promise((ok,no)=>this.ctx.decodeAudioData(a,ok,no))).catch(()=>{this.abufs[n]=null;return null});return this.abufs[n]},
  bed(n,v,fb){const c=this.ctx,g=c.createGain();g.gain.value=0;g.connect(this.ambB);const a={n,g,s:null,dead:false,lfo:{stop(){}}};
    this.bedBuf(n).then(b=>{if(a.dead)return;if(!b){fb&&fb();return}const s=c.createBufferSource();s.buffer=b;s.loop=true;s.connect(g);a.s=s;const t=c.currentTime;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.5);s.start()});return a},
  bedStop(a,d=.5){if(!a)return;a.dead=true;const c=this.ctx,t=c.currentTime;a.g.gain.cancelScheduledValues(t);a.g.gain.setValueAtTime(a.g.gain.value,t);a.g.gain.linearRampToValueAtTime(0,t+d);setTimeout(()=>{try{a.s&&a.s.stop();a.g.disconnect()}catch(e){}},d*1000+200)},
  startAmb(kind){if(!this.ctx)return;kind=kind||'pond';if(this.amb){if(this.amb.kind===kind)return;this.stopAmb()}const n={wind:'amb_forest_wind_loop',cave:'amb_mine_cave_loop',pond:'amb_pond_water_loop'}[kind];
    const a=this.bed(n,1,()=>{if(this.amb===a){this.amb=null;if(kind!=='cave')this.startAmbS(kind==='wind'?'wind':undefined)}});a.kind=kind;this.amb=a},
  startAmbS(kind){const wind=kind==='wind';if(!this.ctx||this.amb)return;const c=this.ctx,s=c.createBufferSource();s.buffer=this.nb;s.loop=true;const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=wind?700:420;const g=c.createGain(),lfo=c.createOscillator(),lg=c.createGain();
    lfo.frequency.value=wind?.08:.17;lg.gain.value=.03;lfo.connect(lg);lg.connect(g.gain);s.connect(f);f.connect(g);g.connect(this.ambB);g.gain.setValueAtTime(0,c.currentTime);g.gain.linearRampToValueAtTime(.045,c.currentTime+2);s.start();lfo.start();this.amb={s,lfo,g,kind:wind?'wind':'pond'}},
  stopAmb(){if(!this.amb)return;if(this.amb.n){const a=this.amb;this.amb=null;this.bedStop(a);return}const a=this.amb,c=this.ctx;this.amb=null;a.g.gain.cancelScheduledValues(c.currentTime);a.g.gain.setValueAtTime(a.g.gain.value,c.currentTime);a.g.gain.linearRampToValueAtTime(0,c.currentTime+.8);setTimeout(()=>{try{a.s.stop();a.lfo.stop()}catch(e){}},1000)},
  // ---- lumber sfx (soft woody knocks, never harsh) ----
  /* Rob (Dec 17): recorded lumber/mine SFX pack (sprites/sfx/lumber_mine). Samples go through the sfx bus (mute/volume unchanged);
     synth versions stay as fallback until a file has decoded. Small rate/gain variation, 4-voice cap, 45ms debounce per clip. */
  SMP:['building_mill_open','building_creamery_open','building_loom_open','building_coop_open','building_dairy_barn_open','farm_hammer','farm_nail_buy','build_place_item','build_place_flowerbed','build_place_path','build_place_fence','build_remove_item','ui_button_tap','ui_menu_open','ui_menu_close','ui_select_tool','ui_nope','lumber_axe_swing','lumber_chop_1','lumber_chop_2','lumber_chop_3','lumber_tree_creak','lumber_timber_fall','lumber_log_pop','lumber_log_bounce','lumber_log_collect','lumber_sapling_sprout','lumber_plank_found','mine_pickaxe_hit_1','mine_pickaxe_hit_2','mine_pickaxe_hit_3','mine_rock_break','farm_plant_seed','farm_water','farm_harvest','farm_pop','farm_collect_goods','ui_coin','ui_coin_count_up','ui_item_fly_tick','fish_cast','fish_bobber_plop','fish_line_reel','fish_nibble','fish_bite','fish_reel_click','fish_splash_small','fish_splash_big','mine_pickaxe_hit_1_cave','mine_pickaxe_hit_2_cave','mine_pickaxe_hit_3_cave','mine_rock_break_cave','pet_cat','pet_dog','achievement_unlocked','achievement_claimed','treasure_discovered','treasure_chest_open'],
  loadSmp(){const c=this.ctx;if(!c||this.bufs)return;this.bufs={};this.smpLast={};this.smpEnd=[];this.SMP.forEach(n=>{fetch('sprites/sfx/'+(n.startsWith('building_')?'buildings':n.startsWith('farm_')||n.startsWith('build_')?'farm':n.startsWith('ui_')?'ui':n.startsWith('fish_')?'fishing':n.startsWith('pet_')?'characters':n.startsWith('achievement_')||n.startsWith('treasure_')?'rewards':'lumber_mine')+'/'+n+'.wav').then(r=>r.ok?r.arrayBuffer():Promise.reject()).then(a=>new Promise((ok,no)=>c.decodeAudioData(a,ok,no))).then(b=>{this.bufs[n]=b}).catch(()=>{})})},
  smp(n,v=1,off=0,cd=.045){const c=this.ctx,b=this.bufs&&this.bufs[n];if(!c||!b)return false;const t=c.currentTime;this.smpEnd=(this.smpEnd||[]).filter(e=>e>t);if(t-(this.smpLast[n]??-9)<cd||this.smpEnd.length>=4)return true;this.smpLast[n]=t;
    const s=c.createBufferSource(),g=c.createGain();s.buffer=b;s.playbackRate.value=.98+Math.random()*.04;g.gain.value=v*(.93+Math.random()*.07);s.connect(g);g.connect(this.sfx);this.smpEnd.push(t+Math.max(.05,Math.min(b.duration-off,n.endsWith('_cave')?.25:99))/s.playbackRate.value); /* a cave clip's quiet echo doesn't hold a voice: fast pickaxe hits were being dropped */s.start(t,off);this.lastSrc=s;this.lastG=g;return true},
  /* Dec 18 rewards pack: achievements + treasure (synth fallback = old cue) */
  achUnlock(){if(!this.smp('achievement_unlocked',1,0,.5))this.chime()},
  achClaim(){if(!this.smp('achievement_claimed',1,0,.3))this.level()},
  treasureFound(){this.foundG=null;if(this.smp('treasure_discovered',1,0,.5))this.foundG=this.lastG},
  chestOpen(){const c=this.ctx;if(c&&this.foundG){try{const g=this.foundG.gain;g.cancelScheduledValues(c.currentTime);g.setValueAtTime(g.value,c.currentTime);g.linearRampToValueAtTime(0,c.currentTime+.25)}catch(e){}this.foundG=null}if(!this.smp('treasure_chest_open',1,0,.5)){this.chime();this.level()}},
  /* Rob (Dec 17): recorded plant/water/harvest for farm plot actions only (Mill/Kitchen buttons keep their synth taps).
     Drags: 100ms cooldown per clip; a watering pour keeps playing for .45s instead of restarting on every plot. */
  farmAct(fn,i){const n={plant:'farm_plant_seed',water:'farm_water',harvest:'farm_harvest'}[fn];if(!n||!this.smp(n,1,0,fn==='water'?.45:.1))this[fn](i)},
  pickHit(){const o=this.pkOrd&&this.pkOrd.length?this.pkOrd:(this.pkOrd=[1,2,3].sort(()=>Math.random()-.5)),k=o.pop();if(!this.smp('mine_pickaxe_hit_'+k+'_cave')&&!this.smp('mine_pickaxe_hit_'+k))this.thock(1)},
  /* Rob (Dec 22): the breaking hit is a normal pickaxe strike, with the rock crumbling quietly under it (the break clip past its own strike):
     at full level the crumble's hiss covered the pickaxe */
  rockBreak(){this.pickHit();if(!this.smp('mine_rock_break_cave',.4,.05)&&!this.smp('mine_rock_break',.4,.05))this.noise({type:'lowpass',f:700,d:.18,v:.25})},
  swing(){if(this.smp('lumber_axe_swing'))return;this.noise({f:500,f2:1700,q:.8,d:.08,v:.05})},
  thock(i=0){if(this.smp('lumber_chop_'+(i%3+1)))return;const p=1+i*.08;this.noise({type:'lowpass',f:1100,d:.05,v:.3});this.tone({f:170,f2:85,d:.12,v:.28});this.tone({f:540*p,f2:430*p,type:'triangle',d:.11,v:.12});this.tone({f:1080*p,d:.03,v:.03});this.noise({f:3200,q:2,d:.015,v:.07})},
  creak(){if(this.smp('lumber_tree_creak'))return;this.tone({f:120,f2:72,type:'sawtooth',d:.7,v:.03,a:.08});this.tone({f:176,f2:96,type:'sawtooth',d:.55,v:.018,a:.1,t:.14,detune:15});this.noise({f:900,f2:320,q:3,d:.55,v:.05,a:.1})},
  timber(){if(this.smp('lumber_timber_fall',1,.12))return;this.tone({f:95,f2:42,d:.45,v:.36});this.noise({type:'lowpass',f:500,d:.35,v:.3});this.noise({type:'highpass',f:2800,f2:1400,d:.6,v:.06,t:.03});this.tone({f:140,f2:70,d:.2,v:.1,t:.18})},
  logPop(i=0){if(this.smp('lumber_log_pop'))return;const p=1+Math.min(i,8)*.05;this.tone({f:380*p,f2:560*p,type:'triangle',d:.07,v:.09});this.noise({type:'lowpass',f:800,d:.04,v:.07})},
  logBounce(){if(this.smp('lumber_log_bounce'))return;this.tone({f:250+Math.random()*60,f2:190,type:'triangle',d:.05,v:.05})},
  logGet(i=0){if(this.smp('lumber_log_collect'))return;const p=1+Math.min(i,10)*.035;this.tone({f:720*p,f2:600*p,type:'triangle',d:.05,v:.07});this.tone({f:1440*p,d:.04,v:.022,t:.02})},
  sprout(){if(this.smp('lumber_sapling_sprout'))return;this.tone({f:380,f2:900,d:.18,v:.06});this.tone({f:this.n(86),type:'triangle',d:.3,v:.035,t:.12});this.noise({type:'highpass',f:3000,d:.2,v:.025})},
  plankSting(){if(this.smp('lumber_plank_found'))return;[79,83,86,91].forEach((m,i)=>{this.tone({f:this.n(m),type:'triangle',d:.45,v:.1,t:i*.08});this.tone({f:this.n(m+12),d:.3,v:.025,t:i*.08})});for(let i=0;i<8;i++)this.tone({f:this.n(96+this.pent[i%6]),d:.2,v:.02,t:.4+i*.05})},
  woodpecker(){const b=850+Math.random()*150;for(let i=0;i<6;i++){this.tone({f:b,f2:b*.8,d:.025,v:.018,t:i*.045});this.noise({f:2400,q:3,d:.01,v:.012,t:i*.045})}},
  // music
  musicOn:false,track:'farm',
  /* the soft echo behind the song in this.mus */
  echo(){const c=this.ctx,dl=this.dl=c.createDelay(),fb=c.createGain(),dlf=this.dlf=c.createBiquadFilter();dl.delayTime.value=.59;fb.gain.value=.32;dlf.type='lowpass';dlf.frequency.value=1800;dl.connect(dlf);dlf.connect(fb);fb.connect(dl);dlf.connect(this.mus)},
  setTrack(k){if(this.track===k)return;this.track=k;if(!this.ctx||(!this.musT&&!this.musF))return;const c=this.ctx;clearInterval(this.musT);this.musT=null;if(this.musF){const f=this.musF;this.musF=null;try{f.stop(c.currentTime+.65)}catch(e){}}
    this.mus.gain.cancelScheduledValues(c.currentTime);this.mus.gain.setValueAtTime(this.mus.gain.value,c.currentTime);this.mus.gain.linearRampToValueAtTime(0,c.currentTime+.6);
    /* the next song gets a gain and an echo of its own, so the last notes of this one don't come back with it */const old=this.mus,dlf=this.dlf;this.mus=c.createGain();this.mus.gain.value=0;this.mus.connect(this.musV);this.echo();setTimeout(()=>{old.disconnect();dlf.disconnect()},700);
    clearTimeout(this.swT);this.swT=setTimeout(()=>{if(G.st.music)this.startMusic()},750)},
  /* Rob (Dec 18): music slots. Farm, woods and pond play the season's track; the mine plays its own all year.
     Files go in sprites/music/ and are listed in sprites/music/music.json ({"farm_spring":"farm_spring.mp3",...,"mine":"mine.mp3"}).
     A slot with no file plays its synth song as a stand-in (SYNTH).
     The song on the farm, at the pond and in the woods is the season's, or the one picked with Lark (st.song). Without a file for that pick, but with one for the season, the season's plays */
  songIdx(){if(!G.st)return 1;const own=seasonIdx(),i=SEASONS.indexOf(G.st.song),no=j=>{const n='farm_'+SEASONS[j];return !(this.musMan&&this.musMan[n])||!!this.musBufs&&this.musBufs[n]===false};return i<0||(no(i)&&!no(own))?own:i},
  musSlot(){return this.track==='mine'?'mine':'farm_'+SEASONS[this.songIdx()]},
  /* a song can be heard right now */
  playing(){const v=this.vol();return !!this.ctx&&this.ctx.state==='running'&&!!(this.musT||this.musF)&&v.m>0&&v.mu>0},
  musLoad(n){const c=this.ctx;if(!c)return;this.musBufs=this.musBufs||{};
    const get=f=>fetch('sprites/music/'+f).then(r=>r.ok?r.arrayBuffer():Promise.reject()).then(a=>new Promise((ok,no)=>c.decodeAudioData(a,ok,no)));
    /* .ogg first (clean loops); .m4a copy as a fallback for browsers that can't decode Ogg (older Safari) */
    const go=(late)=>{const f=this.musMan&&this.musMan[n];if((!f||this.musSlot()!==n)&&late&&this.musicOn&&G.st&&G.st.music&&!this.musF&&!this.musT)return this.startMusic();if(!f||n in this.musBufs)return;this.musBufs[n]=null;get(f).catch(()=>/\.ogg$/.test(f)?get(f.replace(/\.ogg$/,'.m4a')):Promise.reject()).then(b=>{this.musBufs[n]=b;/* another song may have been picked while this one loaded */if(this.musicOn&&G.st&&G.st.music&&!this.musF&&(!this.musT||this.musSlot()===n)){if(this.musT){const t=this.track;this.track='';this.setTrack(t)}else this.startMusic()}}).catch(()=>{this.musBufs[n]=false;if(this.musicOn&&G.st&&G.st.music&&!this.musF&&!this.musT)this.startMusic()})};
    if(this.musMan)return go();if(this.musManP)return this.musManP.then(()=>go(1));this.musManP=fetch('sprites/music/music.json').then(r=>r.ok?r.json():{}).catch(()=>({})).then(m=>{this.musMan=m||{}});this.musManP.then(()=>go(1))},
  /* the stand-in songs, by season: [bar player, seconds a bar, echo]. Until Rob's own files are in, summer has the song that used to play at the pond and fall the one from the woods.
     The mine's stand-in is the spring song */
  SYNTH:[['playBar',4*60/74,.59],['playFishBar',3*60/80,.5625],['playLumBar',4*60/88,.511],['playWinterBar',4*60/66,.59]],
  synth(){return this.track==='mine'?0:this.songIdx()},
  startMusic(){if(!this.ctx||this.musT||this.musF)return;this.musicOn=true;
    {const slot=this.musSlot(),b=this.musBufs&&this.musBufs[slot];if(b){const c=this.ctx,s=c.createBufferSource();s.buffer=b;s.loop=true;s.connect(this.mus);s.start(c.currentTime+.1);s.slot=slot;this.musF=s;
      this.mus.gain.cancelScheduledValues(c.currentTime);this.mus.gain.setValueAtTime(this.mus.gain.value,c.currentTime);this.mus.gain.linearRampToValueAtTime(.28,c.currentTime+2.5);return}/* no sync musLoad when the slot has no file: its callback restarts startMusic (stack overflow, Dec 18) */if(!this.musMan||(this.musMan[slot]&&!(this.musBufs&&this.musBufs[slot]===false))){this.musLoad(slot);return}}const sg=this.syn=this.synth(),[play,bl,dl]=this.SYNTH[sg];this.bar=0;this.next=this.ctx.currentTime+.2;this.bl=bl;this.mel=7;this.dl.delayTime.value=dl;
    this.musT=setInterval(()=>{const c=this.ctx;if(c.state!=='running')return;while(this.next<c.currentTime+.8){this[play](this.bar++,this.next);this.next+=this.bl}},120);
    this.mus.gain.cancelScheduledValues(this.ctx.currentTime);this.mus.gain.linearRampToValueAtTime(.28,this.ctx.currentTime+3)},
  stopMusic(){if(!this.ctx)return;this.musicOn=false;clearInterval(this.musT);this.musT=null;if(this.musF){const f=this.musF;this.musF=null;try{f.stop(this.ctx.currentTime+.85)}catch(e){}}this.mus.gain.cancelScheduledValues(this.ctx.currentTime);this.mus.gain.setValueAtTime(this.mus.gain.value,this.ctx.currentTime);this.mus.gain.linearRampToValueAtTime(0,this.ctx.currentTime+.8)},
  // change the song when the season does, or when another one was picked
  refreshSeason(){if(!G.st||(!this.musT&&!this.musF))return;const slot=this.musSlot(),has=!!(this.musBufs&&this.musBufs[slot]);
    if(this.musF?this.musF.slot===slot:(!has&&this.syn===this.synth())){if(!has)this.musLoad(slot);return}const t=this.track;this.track='';this.setTrack(t)},
  // ---- "First Snow": winter farm song, 4/4 at 66 bpm in D major. Soft sine pads over a slow bass.
  // Rob (Dec 24): its random music-box melody and sleigh bells are out ----
  winChords:[[50,57,62,66],[47,54,59,62],[43,50,55,59],[45,52,57,61],[50,57,62,64],[42,49,54,57],[43,50,55,59],[45,52,55,61]],
  playWinterBar(b,t){const c=this.ctx,ch=this.winChords[b%8],bl=this.bl,beat=bl/4;const lp=c.createBiquadFilter();lp.type='lowpass';lp.frequency.value=800;lp.connect(this.mus);
    ch.forEach((m,i)=>{const o=c.createOscillator(),g=c.createGain();o.type='sine';o.frequency.value=this.n(m);o.detune.value=(i-1.5)*5;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.05,t+1.4);g.gain.setValueAtTime(.05,t+bl-.6);g.gain.linearRampToValueAtTime(0,t+bl+.4);o.connect(g);g.connect(lp);o.start(t);o.stop(t+bl+.5)});
    {const o=c.createOscillator(),g=c.createGain();o.frequency.value=this.n(ch[0]-12);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.12,t+.05);g.gain.exponentialRampToValueAtTime(.0001,t+beat*3);o.connect(g);g.connect(this.mus);o.start(t);o.stop(t+beat*3+.1)}},
  chords:[[53,57,60,64],[50,57,60,65],[46,53,57,62],[48,55,60,62],[53,57,60,64],[45,52,57,60],[46,53,58,62],[48,52,55,60]],
  playBar(b,t){const c=this.ctx,ch=this.chords[b%8],bl=this.bl,beat=bl/4;
    const lp=c.createBiquadFilter();lp.type='lowpass';lp.frequency.value=950;lp.connect(this.mus);
    ch.forEach((m,i)=>{const o=c.createOscillator(),g=c.createGain();o.type='triangle';o.frequency.value=this.n(m);o.detune.value=(i-1.5)*4;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.045,t+1.2);g.gain.setValueAtTime(.045,t+bl-.3);g.gain.linearRampToValueAtTime(0,t+bl+1);o.connect(g);g.connect(lp);o.start(t);o.stop(t+bl+1.1)});
    [0,2.5].forEach(bt=>{const o=c.createOscillator(),g=c.createGain();o.frequency.value=this.n(ch[0]-12);g.gain.setValueAtTime(0,t+bt*beat);g.gain.linearRampToValueAtTime(.14,t+bt*beat+.03);g.gain.exponentialRampToValueAtTime(.001,t+bt*beat+1.4);o.connect(g);g.connect(this.mus);o.start(t+bt*beat);o.stop(t+bt*beat+1.5)});
    /* Rob (Dec 17): random high bell "boops" were jarring -> sparse, lower, soft-attack notes on the beat, stepwise, through the warm lowpass */
    const scale=[60,62,65,67,69,72,74],mlp=c.createBiquadFilter();mlp.type='lowpass';mlp.frequency.value=1500;mlp.connect(this.mus);
    for(let s=0;s<4;s++){const prob=s===0?.5:s===2?.3:.12;if(Math.random()>prob)continue;this.mel=Math.max(0,Math.min(6,(this.mel|0)+[-1,0,1][Math.random()*3|0]));
      const m=scale[this.mel],tt=t+s*beat;[[1,.035],[2,.004]].forEach(([h,v])=>{const o=c.createOscillator(),g=c.createGain();o.type='sine';o.frequency.value=this.n(m)*h;g.gain.setValueAtTime(0,tt);g.gain.linearRampToValueAtTime(v,tt+.09);g.gain.exponentialRampToValueAtTime(.0005,tt+2.2/h);o.connect(g);g.connect(mlp);o.start(tt);o.stop(tt+2.3)})}
  },
  // ---- "Timber Hollow": cozy woodland folk tune, 4/4 at 88 bpm in G major. 16-bar loop: plucked guitar boom-chick,
  // soft shaker, an ocarina melody on even loops. Rob (Dec 18): soothing, no random chimes, so its woodblock and kalimba drops are out ----
  lumProg:[[43,[55,59,62]],[40,[55,59,64]],[48,[55,60,64]],[50,[54,57,62]],[43,[55,59,62]],[47,[54,59,62]],[48,[55,60,64]],[50,[54,57,62]],
    [40,[55,59,64]],[48,[55,60,64]],[43,[55,59,62]],[50,[54,57,62]],[48,[55,60,64]],[47,[55,59,62]],[45,[57,60,64]],[50,[54,57,60]]],
  lumMel:[[[0,74,2],[2,71,1],[3,74,1],[4,79,3],[7,78,1]],[[0,76,3],[3,74,1],[4,71,4]],[[0,72,2],[2,76,2],[4,79,2],[6,76,2]],[[0,74,6],[6,72,1],[7,71,1]],
    [[0,74,2],[2,71,1],[3,74,1],[4,79,2],[6,81,2]],[[0,78,3],[3,74,1],[4,71,4]],[[0,72,2],[2,74,2],[4,76,2],[6,72,2]],[[0,69,6],[6,71,1],[7,72,1]],
    [[0,71,3],[3,72,1],[4,74,2],[6,76,2]],[[0,79,3],[3,76,1],[4,72,4]],[[0,74,2],[2,71,2],[4,67,2],[6,71,2]],[[0,69,6],[6,74,2]],
    [[0,76,2],[2,79,2],[4,76,2],[6,72,2]],[[0,74,3],[3,71,1],[4,67,2],[6,71,2]],[[0,72,2],[2,69,2],[4,72,2],[6,76,2]],[[0,74,4],[4,78,2],[6,74,2]]],
  pluck(f,tt,v,dec=.9){const c=this.ctx,o=c.createOscillator(),lp=c.createBiquadFilter(),g=c.createGain();o.type='sawtooth';o.frequency.value=f;lp.type='lowpass';lp.Q.value=.7;
    lp.frequency.setValueAtTime(Math.min(3600,f*6),tt);lp.frequency.exponentialRampToValueAtTime(Math.max(180,f*1.2),tt+dec*.6);g.gain.setValueAtTime(0,tt);g.gain.linearRampToValueAtTime(v,tt+.004);g.gain.exponentialRampToValueAtTime(.0004,tt+dec);
    o.connect(lp);lp.connect(g);g.connect(this.mus);o.start(tt);o.stop(tt+dec+.05);return g},
  playLumBar(b,t){const c=this.ctx,i=b%16,loop=Math.floor(b/16),[bass,ch]=this.lumProg[i],e=this.bl/8,sw=e*.14,T=s=>t+s*e+(s%2?sw:0);
    // soft pad underneath
    const lp=c.createBiquadFilter();lp.type='lowpass';lp.frequency.value=600;lp.connect(this.mus);
    ch.forEach((m,k)=>{const o=c.createOscillator(),g=c.createGain();o.type='triangle';o.frequency.value=this.n(m);o.detune.value=(k-1)*5;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.016,t+.8);g.gain.setValueAtTime(.016,t+this.bl-.2);g.gain.linearRampToValueAtTime(0,t+this.bl+.6);o.connect(g);g.connect(lp);o.start(t);o.stop(t+this.bl+.7)});
    // bass pluck: root on 1, fifth on 3
    [[0,bass],[4,bass+7]].forEach(([s,m])=>this.pluck(this.n(m),T(s),.12,1.1));
    // guitar strum: chick on 2 and 4 plus light upstrokes
    [[2,.03],[3,.014],[6,.03],[7,.014]].forEach(([s,v])=>ch.forEach((m,k)=>this.pluck(this.n(m),T(s)+(s%2?(2-k):k)*.012,v,.45)));
    // shaker on the off-beats
    for(let s=1;s<8;s+=2){const tt=T(s),src=c.createBufferSource(),hp=c.createBiquadFilter(),g=c.createGain();src.buffer=this.nb;hp.type='highpass';hp.frequency.value=6500;g.gain.setValueAtTime(0,tt);g.gain.linearRampToValueAtTime(.011,tt+.01);g.gain.exponentialRampToValueAtTime(.0003,tt+.08);src.connect(hp);hp.connect(g);g.connect(this.mus);src.start(tt,Math.random()*.5);src.stop(tt+.1)}
    if(loop%2===0)this.lumMel[i].forEach(([s,m,d])=>{const tt=T(s),dur=d*e,o=c.createOscillator(),o2=c.createOscillator(),g=c.createGain(),g2=c.createGain(),vib=c.createOscillator(),vg=c.createGain();
      o.frequency.value=this.n(m);o2.type='triangle';o2.frequency.value=this.n(m)*2;vib.frequency.value=5.2;vg.gain.value=3;vib.connect(vg);vg.connect(o.frequency);g2.gain.value=.08;o2.connect(g2);g2.connect(g);o.connect(g);
      g.gain.setValueAtTime(0,tt);g.gain.linearRampToValueAtTime(.05,tt+.05);g.gain.setValueAtTime(.045,tt+Math.max(.06,dur-.08));g.gain.exponentialRampToValueAtTime(.0005,tt+dur+.3);g.connect(this.mus);g.connect(this.dl);[o,o2,vib].forEach(x=>{x.start(tt);x.stop(tt+dur+.35)})});
  },
  // ---- "Lantern Dock": cozy fishing waltz, 3/4 at 80 bpm in D major. 16-bar loop: harp arpeggios + soft pad,
  // a composed flute melody on even loops. Its random music-box sparkles are out (Rob, Dec 18: no random chimes) ----
  fishProg:[[38,[62,66,69,73]],[43,[62,66,67,71]],[47,[62,66,69,71]],[43,[62,66,67,71]],[38,[62,66,69,73]],[40,[62,64,67,71]],[43,[62,66,67,71]],[45,[62,64,67,69]],
    [47,[62,66,69,71]],[42,[61,64,66,69]],[43,[62,66,67,71]],[42,[62,66,69,74]],[40,[62,64,67,71]],[43,[62,66,67,71]],[45,[62,64,69,74]],[45,[61,64,69,73]]],
  fishMel:[[[0,78,2],[2,76,1],[3,74,3]],[[0,71,2],[2,74,1],[3,78,3]],[[0,81,3],[3,78,1],[4,76,2]],[[0,74,6]],[[0,78,2],[2,81,1],[3,78,1],[4,76,2]],[[0,79,2],[2,78,1],[3,76,3]],[[0,74,2],[2,76,1],[3,78,2],[5,79,1]],[[0,76,6]],
    [[0,74,2],[2,78,1],[3,83,3]],[[0,81,2],[2,78,1],[3,73,3]],[[0,71,2],[2,74,2],[4,79,2]],[[0,78,4],[4,76,2]],[[0,79,2],[2,78,1],[3,76,2],[5,74,1]],[[0,71,3],[3,74,3]],[[0,76,2],[2,74,1],[3,76,3]],[[0,73,3]]],
  playFishBar(b,t){const c=this.ctx,i=b%16,loop=Math.floor(b/16),[bass,ch]=this.fishProg[i],bl=this.bl,e=bl/6;
    const lp=c.createBiquadFilter();lp.type='lowpass';lp.frequency.value=700;lp.connect(this.mus);
    ch.forEach((m,k)=>{const o=c.createOscillator(),g=c.createGain();o.frequency.value=this.n(m-12);o.detune.value=(k-1.5)*5;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.032,t+.9);g.gain.setValueAtTime(.032,t+bl-.2);g.gain.linearRampToValueAtTime(0,t+bl+.8);o.connect(g);g.connect(lp);o.start(t);o.stop(t+bl+.9)});
    [[0,.13],[4,.05]].forEach(([s,v])=>{const tt=t+s*e,o=c.createOscillator(),g=c.createGain();o.frequency.value=this.n(bass);g.gain.setValueAtTime(0,tt);g.gain.linearRampToValueAtTime(v,tt+.04);g.gain.exponentialRampToValueAtTime(.001,tt+1.6);o.connect(g);g.connect(this.mus);o.start(tt);o.stop(tt+1.7)});
    [0,2,1,3,2,1].map((k,j)=>ch[k]+(j===3?12:0)).forEach((m,s)=>{const tt=t+s*e+Math.random()*.012,v=s===0?.05:.034;
      [[1,v],[2,v*.25],[4,v*.06]].forEach(([h,vv])=>{const o=c.createOscillator(),g=c.createGain();o.type=h===1?'triangle':'sine';o.frequency.value=this.n(m)*h;g.gain.setValueAtTime(0,tt);g.gain.linearRampToValueAtTime(vv,tt+.005);g.gain.exponentialRampToValueAtTime(.0004,tt+1.4/h);o.connect(g);g.connect(this.mus);if(h===1)g.connect(this.dl);o.start(tt);o.stop(tt+1.5)})});
    if(loop%2===0){this.fishMel[i].forEach(([s,m,d])=>{const tt=t+s*e,dur=d*e,o=c.createOscillator(),o2=c.createOscillator(),g=c.createGain(),g2=c.createGain(),vib=c.createOscillator(),vg=c.createGain();
      o.frequency.value=this.n(m);o2.type='triangle';o2.frequency.value=this.n(m);vib.frequency.value=4.6;vg.gain.value=2.5;vib.connect(vg);vg.connect(o.frequency);vg.connect(o2.frequency);g2.gain.value=.25;o2.connect(g2);g2.connect(g);o.connect(g);
      g.gain.setValueAtTime(0,tt);g.gain.linearRampToValueAtTime(.055,tt+.08);g.gain.setValueAtTime(.05,tt+Math.max(.09,dur-.1));g.gain.exponentialRampToValueAtTime(.0005,tt+dur+.35);g.connect(this.mus);g.connect(this.dl);[o,o2,vib].forEach(x=>{x.start(tt);x.stop(tt+dur+.4)})})}
  }
};
/* Rob (Dec 18): one sound per action. The first sound of an action owns a short window and other action sounds in it are dropped
   (repeats of the same sound, like a harvest drag, still play). Landing sounds (coins arriving) skip right after a big moment (level up, hearts). */
['coin','coinsUp','buy','collect','chime','pop','tick','level','heartUp','farmAct','plant','water','harvest'].forEach(k=>{const f=Snd[k];if(!f)return;
  Snd[k]=function(...a){if(this._in)return f.apply(this,a);const c=this.ctx;if(!c)return f.apply(this,a);const t=c.currentTime;if(t-(this.lastA??-9)<.15&&this.lastK!==k)return true;
    this.lastA=t;this.lastK=k;if(k==='level'||k==='heartUp')this.bigT=t;this._in=1;try{return f.apply(this,a)}finally{this._in=0}}});
Snd.waitBig=function(len){const c=this.ctx;return c?Math.max(0,(this.bigT??-9)+len-c.currentTime):0};
Snd.busy=function(w){const c=this.ctx;return !!c&&c.currentTime-(this.bigT??-9)<w};
/* Settings: st.vib===false is vibration off (iPhone browsers have none, so there is no switch there) */
const canVibrate=()=>typeof navigator.vibrate==='function',vibOn=()=>!(G.st&&G.st.vib===false),haptic=(ms=6)=>{try{if(canVibrate()&&vibOn())navigator.vibrate(ms)}catch(e){}};
/* Settings: Reduce motion (st.calm). Endless idle movement (swaying, bobbing, drifting) stands still, the camera jumps, nothing shakes or flashes, and no weather falls.
   What tells the player something stays: the bite, the reel, walking characters, a press of a button, the pointing hand (its loop has an onUpdate). */
const calm=()=>!!(G.st&&G.st.calm);
{const TM=Phaser.Tweens.TweenManager.prototype,add=TM.add;TM.add=function(c){const t=add.call(this,c);if(c&&c.repeat===-1&&!c.onUpdate){t.idle=1;if(calm())t.pause()}return t}}
function setCalm(on){G.st.calm=!!on;G.game.scene.scenes.forEach(s=>s.tweens&&(s.tweens.tweens||[]).forEach(t=>{if(!t.idle)return;if(on)t.pause();else t.resume()}));/* each place has its own weather; one that sleeps draws it when it is entered */[G.ui,G.fui,G.lui].forEach(s=>{if(s&&s.sys.isActive())UI.prototype.buildWeather.call(s)});if(!G.ui.sys.isActive())G.uiDirty=true}
