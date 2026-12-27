/* ================= REWARDED ADS (the iPhone app) =================
   The app's own part (app/plugins/fj-ads) asks Google for the ad and shows it. This file is what the player sees around it: "Loading ad...", the game standing still
   and silent, then the reward, or a line saying why there is none. Nothing is asked of Google before the first tap on "Watch ad". A farm that has watched one gets the
   next one ready at the start, so it opens at once; a farm with Ad-skip never does */
const Ads={choices:false,
  used(on){try{if(on)localStorage.setItem(KEY+'.ads','1');return localStorage.getItem(KEY+'.ads')==='1'}catch(e){return false}},
  /* quiet: never ask the privacy question now, only after a tap on "Watch ad" */
  async ready(quiet){const r=await adPlug().prepare({quiet:!!quiet}).catch(()=>null);try{this.choices=!!(await adPlug().status()).choices}catch(e){}return !!(r&&r.ready)},
  start(){if(adPlug()&&this.used()&&!ownSkip())this.ready(true)},
  openChoices(){adPlug().choices().catch(()=>{})},
  async watch(ui,give){if(ui.blocking)return;ui.blocking=true;const u=v=>ui.u(v),W=ui.W,H=ui.H,D=200,box=[];let gone=false;
    const end=()=>{if(gone)return;gone=true;box.forEach(o=>o.destroy());ui.blocking=false},no=()=>{end();Snd.nope();ui.toast('No ad right now. Try again later.')};
    const dim=ui.add.rectangle(0,0,W,H,0x141010,.7).setOrigin(0).setDepth(D).setInteractive();dim.on('pointerdown',p=>p.__ui=p.downTime);
    box.push(dim,ui.txt(W/2,H/2-u(28),'Loading ad...',16,'#ffffff').setDepth(D+1),ui.button(W/2,H/2+u(20),u(110),u(44),{label:'Cancel',style:'btnN',size:16,color:'#493126',onTap:()=>{}}).setDepth(D+1));
    /* its own tap: a window under it would swallow the usual one */box[2].on('pointerup',()=>{Snd.tap(1);end()});
    const ok=await this.ready();if(gone)return;if(!ok)return no();
    /* the game stands still under the ad: no walk, timer or window may change what the reward is for */
    const g=G.game;let r=null;Snd.hold(true);this.showing=true;g.pause();
    try{r=await adPlug().show({muted:Snd.vol().m===0})}catch(e){}
    g.resume();this.showing=false;Snd.hold(false);window.dispatchEvent(new Event('resize'));/* the screen may have turned under a wide ad */
    if(!r||!r.shown)return no();
    end();this.used(true);
    if(r.earned)give();else ui.toast('Ad closed early: no reward.');
    this.ready(true)}};
