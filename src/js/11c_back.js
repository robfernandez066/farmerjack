/* ================= BACK (the Android app) =================
   The app (app/, MainActivity.java) calls this for Android's Back button or gesture. true = something was closed or left; false = nothing left to close, and the app goes
   to the background. Back only does what an X, a Cancel or the Farm button on screen does. A window without one (level up, a question, Welcome back) waits for its own button */
window.fjBack=()=>{
  /* page cards that cover the game. No button marked data-back = the player has to choose first */
  const card=document.getElementById('fjcode')||document.getElementById('fjcopy');if(card){const b=card.querySelector('[data-back]');if(b)b.click();return !!b}
  const ui=G.started&&G.game?G.game.scene.getScenes(true).filter(s=>s instanceof BaseUI).pop():null;if(!ui)return false;
  if(ui.leaving||ui.blocking)return true;
  const m=ui.modal;if(m){if(m.pop)m.pop.shut();else if(m.xBtn)m.xBtn.onTap();return true}
  if(ui.backBtn){ui.leave();return true}/* pond, woods, mine: to the farm */
  if(ui.pic){if(ui.pic.photo)ui.picDrop(true);else ui.picShut();return true}
  if(ui.songs||ui.pop){ui.popClose();return true}
  if(ui.bagOpen){ui.bagOpen=false;ui.refreshTools();return true}
  if(ui.book){ui.exitBook();return true}
  if(G.deco){ui.exitDeco();return true}
  return false};
