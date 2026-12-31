function getClipTagCol(kind,id,shId){return getClipObj(kind,id,shId)?.tagCol||'';}
function setClipTagCol(kind,id,shId,col){
  if(kind==='vo')materializeVoClips();else if(kind==='bgm')materializeBgmClips();
  const o=getClipObj(kind,id,shId);if(!o)return;
  pushUndo('Color Tag');if(col)o.tagCol=col;else delete o.tagCol;
  scheduleSave();renderTimeline();setStatus(col?'Tagged clip':'Cleared clip tag');
}
function onClipDblClick(kind,id,shId){
  if(kind==='sub'){
    const c=state.cues.find(x=>x.id===id);if(!c)return;
    const nt=prompt('Edit subtitle text:',c.text);if(nt===null)return;
    pushUndo('Edit Subtitle');c.text=nt.trim();state.subCfg.rawSrt=cuesToWordSRT(state.cues);
    scheduleSave();renderTimeline();renderInsp();reqRender();
  }else if(kind==='sfx'){
    const sx=getActVar(getShot(shId))?.sfx.find(x=>x.id===id);if(sx)playSFXItem(sx);
  }else if(kind==='shot'){
    setScope(viewScope===id?'full':id);
  }else if(kind==='ov'){
    const o=getOv(shId,id);if(!o)return;
    const nv=prompt('Edit '+o.name+' text:',o.text||'');if(nv===null)return;
    pushUndo('Edit Overlay');o.text=nv;scheduleSave();renderInsp();reqRender();
  }
}
function previewCutLoop(shId){
  const sh=getShot(shId);if(!sh)return;
  loopIn=+Math.max(0,sh.start-.75).toFixed(2);
  loopOut=+Math.min(state.dur,sh.start+.9).toFixed(2);
  loopOn=true;$('loopBtn')?.classList.add('on');
  renderTimeline();runPlay({startT:loopIn,endT:loopOut,allowSFX:true});
  setStatus('Looping cut '+loopIn.toFixed(2)+'s - '+loopOut.toFixed(2)+'s (Alt+X clears)');
}
function bindPanEl(el){
  if(!el||el._panBound)return;el._panBound=true;
  el.addEventListener('pointerdown',e=>{
    if(e.button!==1&&!(_handMode&&e.button===0))return;
    e.preventDefault();e.stopPropagation();
    const x0=e.clientX,y0=e.clientY,sl0=el.scrollLeft,st0=el.scrollTop;
    const mv=me=>{el.scrollLeft=sl0-(me.clientX-x0);el.scrollTop=st0-(me.clientY-y0);};
    const up=()=>{window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);};
    window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);
  },true);
}
bindPanEl($('tlScroll'));
bindPanEl($('stageWrap'));
// === .bak34 (QoL 3/5): Smart Snaps, Speed Sel, Raw B/A, DblClick Canvas, FPS, Fit ===
let _rawMode=false,_inExportNow=false,_pbRate=1,_curPlayRate=1,_fpsCnt=0,_fpsT0=0;
function smartSnapOv(nx,ny,skipId,shId){
  const xs=[10,33.3,50,66.7,90],ys=[10,33.3,50,66.7,90];
  const sh=getShot(shId)||getShot(activeShotId),vr=sh&&getActVar(sh);
  if(vr)(vr.overlays||[]).forEach(o=>{if(o.id!==skipId&&o.visible&&!o.disabled){xs.push(o.x);ys.push(o.y);}});
  let sx=false,sy=false,bx=nx,by=ny,dx=1.4,dy=1.4;
  xs.forEach(p=>{const d=Math.abs(nx-p);if(d<dx){dx=d;bx=p;sx=p;}});
  ys.forEach(p=>{const d=Math.abs(ny-p);if(d<dy){dy=d;by=p;sy=p;}});
  return{x:bx,y:by,sx,sy};
}
$('rawBtn').onclick=()=>{_rawMode=!_rawMode;$('rawBtn').classList.toggle('btn-on',_rawMode);reqRender();setStatus(_rawMode?'RAW preview (effects/captions hidden)':'Edited preview');};
$('fitViewBtn').onclick=()=>{ui.prevZoom='fit';saveUI();applyUI();const w=$('stageWrap');if(w){w.scrollLeft=0;w.scrollTop=0;}setStatus('Player fit to view');};
$('pbRateSel').onchange=e=>{_pbRate=parseFloat(e.target.value)||1;if(playing)runPlay({startT:currentT,endT:getScopeRange().e,allowSFX:true,rate:_pbRate});setStatus('Speed: '+_pbRate+'x');};
canvas.ondblclick=e=>{
  const p=cXY(e),h=pickHit(p.x,p.y);if(!h)return;
  if(h.kind==='ov'||h.kind==='sub')onClipDblClick(h.kind,h.id,h.shotId);
};
$('stageWrap').addEventListener('pointerdown',e=>{if(e.target===$('stageWrap')){sel={kind:'none',id:null,shId:null,extraIds:[],extraRefs:[]};renderTimeline();renderInsp();reqRender();}});
// === .bak35 (QoL 4/5): Captions & Audio QoL ===
let _capLineQ='',_scrubAudio=false,_lastScrubMs=0,_fxStackClip=null;
function buildCapLinesHtml(){
  const q=(_capLineQ||'').trim().toLowerCase();
  const list=q?state.cues.filter(c=>c.text.toLowerCase().includes(q)):state.cues;
  return list.map(c=>`<div class="card-list-row" data-cid="${c.id}" style="padding:4px 7px;cursor:pointer;${sel.kind==='sub'&&sel.id===c.id?'border-color:var(--acc)':''}" onclick="goTo(${(c.start+.05).toFixed(2)},'sub','${c.id}')"><span class="mut" style="font-size:.66rem;min-width:36px">${c.start.toFixed(1)}s</span><span style="flex:1;font-size:.74rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(c.text)}</span><button class="btn-xs btn-red" onclick="event.stopPropagation();pushUndo('Delete Cue');state.cues=state.cues.filter(q=>q.id!=='${c.id}');state.subCfg.rawSrt=cuesToWordSRT(state.cues);refreshAll()">&times;</button></div>`).join('')||'<p class="note">No matching lines.</p>';
}
function renderCapLinesOnly(){const b=$('capLinesBox');if(b)b.innerHTML=buildCapLinesHtml();}
function highlightActiveCueRow(t){
  const b=$('capLinesBox');if(!b)return;
  const c=state.cues.find(x=>!x.disabled&&t>=x.start&&t<=x.end);if(!c)return;
  b.querySelectorAll('[data-cid]').forEach(el=>{
    const on=el.dataset.cid===c.id;
    el.style.borderColor=on?'var(--gold)':'';
    if(on&&el.dataset.lastOn!=='1'){el.dataset.lastOn='1';el.scrollIntoView({block:'nearest'});}
    else if(!on)el.dataset.lastOn='';
  });
}
function closeCapGaps(){
  if(state.cues.length<2)return;pushUndo('Close Caption Gaps');let n=0;
  state.cues.sort((a,b)=>a.start-b.start);
  for(let i=0;i<state.cues.length-1;i++){
    const a=state.cues[i],b=state.cues[i+1],g=b.start-a.end;
    if(g>0&&g<=.16){a.end=b.start;if(Array.isArray(a.words)&&a.words.length)a.words[a.words.length-1].e=b.start;n++;}
  }
  state.subCfg.rawSrt=cuesToWordSRT(state.cues);scheduleSave();refreshAll();setStatus('Closed '+n+' caption gap(s)');
}
function stripCapPunct(){
  if(!state.cues.length)return;pushUndo('Strip Punctuation');
  state.cues.forEach(c=>{
    c.text=c.text.replace(/[.,]+(\s|$)/g,'$1').replace(/\s+/g,' ').trim();
    if(Array.isArray(c.words))c.words.forEach(w=>{w.w=w.w.replace(/[.,]+$/,'');});
  });
  state.subCfg.rawSrt=cuesToWordSRT(state.cues);scheduleSave();refreshAll();setStatus('Stripped trailing periods/commas');
}
function mergeCueNext(cid){
  state.cues.sort((a,b)=>a.start-b.start);
  const i=state.cues.findIndex(c=>c.id===cid);if(i<0||i>=state.cues.length-1){setStatus('No next cue to merge.');return;}
  pushUndo('Merge Cues');const a=state.cues[i],b=state.cues[i+1];
  a.text=(a.text+' '+b.text).replace(/\s+/g,' ').trim();a.end=Math.max(a.end,b.end);
  if(Array.isArray(a.words)&&Array.isArray(b.words))a.words=a.words.concat(b.words);else delete a.words;
  state.cues.splice(i+1,1);state.subCfg.rawSrt=cuesToWordSRT(state.cues);
  scheduleSave();refreshAll();setStatus('Merged 2 caption cues');
}
function renderColorWordPills(){
  const mk=(f,col,tc)=>String(state.subCfg[f]||'').split(',').map(s=>s.trim()).filter(Boolean).map(w=>`<button class="btn-xs" style="background:${col};color:${tc};padding:1px 6px;font-size:.66rem" title="Click to remove" onclick="removeColorWord('${f}','${cleanTok(w)}')">${esc(w)} &times;</button>`).join('');
  const h=mk('yellowWords','#FFD400','#111')+mk('redWords','#FF3B4E','#fff')+mk('greenWords','#2EE66B','#111');
  return h?`<div style="display:flex;gap:3px;flex-wrap:wrap">${h}</div>`:'';
}
function removeColorWord(f,tok){
  pushUndo('Remove Highlight');
  state.subCfg[f]=String(state.subCfg[f]||'').split(',').map(s=>s.trim()).filter(w=>cleanTok(w)!==tok).join(', ');
  scheduleSave();renderLib();reqRender();
}
function playScrubBlip(t){
  const now=performance.now();if(now-_lastScrubMs<55)return;_lastScrubMs=now;
  const c=getVoClips().find(x=>t>=x.start&&t<=x.start+x.dur);const m=c&&mediaPool[c.assetId];if(!m?.buf)return;
  ensureAC();if(!ac)return;
  const off=clamp((c.inT||0)+(t-c.start),0,Math.max(0,m.buf.duration-.06));
  playBufOnCtx(ac,ac.destination,m.buf,ac.currentTime,off,.055,.65);
}
function drawBeatGuides(lanesWrap,viewS,viewE,pxS){
  state.markers.forEach(mk=>{
    if(mk.t<=viewS||mk.t>=viewE)return;
    const d=document.createElement('div');
    d.style.cssText='position:absolute;top:0;bottom:0;left:'+((mk.t-viewS)*pxS)+'px;width:1px;border-left:1px dashed '+(mk.color||'#00cae0')+';opacity:.26;pointer-events:none;z-index:1';
    lanesWrap.appendChild(d);
  });
}
function trimSfxToCut(shId,sxId){
  const sh=getShot(shId),sx=sh&&getActVar(sh)?.sfx.find(x=>x.id===sxId);if(!sh||!sx)return;
  const rem=Math.max(.06,(sh.end-sh.start)-(sx.off||0));
  pushUndo('Fit SFX Cut');sx.dur=+rem.toFixed(2);sx.fadeOut=Math.min(.08,rem*.25);
  scheduleSave();renderTimeline();renderInsp();setStatus('Trimmed SFX to shot cut ('+sx.dur+'s)');
}
function copyFXStack(kind,id,shId){
  const ow=getElemFXOwner(kind,id,shId);if(!ow?.list?.length){setStatus('No effects on this item to copy.');return;}
  _fxStackClip=clone(ow.list);setStatus('Copied '+_fxStackClip.length+' effect(s)!');
}
function pasteFXStack(kind,id,shId){
  if(!_fxStackClip?.length){setStatus('Copy an FX stack first.');return;}
  const ow=getElemFXOwner(kind,id,shId);if(!ow)return;
  pushUndo('Paste FX Stack');
  _fxStackClip.forEach(fx=>{const c=clone(fx);c.id=uid('efx');c.dur=+Math.min(c.dur||ow.dur,ow.dur).toFixed(2);ow.list.push(c);});
  selectItem(kind,id,shId||activeShotId,false);activeInspTab='effects';
  scheduleSave();renderTimeline();renderInsp();reqRender();setStatus('Pasted '+_fxStackClip.length+' effect(s) onto '+ow.label+'!');
}
// === .bak36 (QoL 5/5): Hover Showcase (FX/TR/SFX), Reset Sliders, Wheel Numbers, Panels, Recent ===
let _dirtyPack=false,_hideLib=false,_hideInsp=false,_sfxHovTm=null,_tilePrevRAF=0,_tilePrevEl=null;
const _demoKeyA='pagetwo_studio_v6_demo_a',_demoKeyB='pagetwo_studio_v6_demo_b';
let _demoImgA=null,_demoImgB=null,_demoCvsA=null,_demoCvsB=null;
function updDirtyDot(){
  const t=$('projNameTop');if(!t)return;
  t.textContent=(state.title||'Untitled Video')+(_dirtyPack?' *':'');
}
function togglePanel(which){
  if(which==='lib')_hideLib=!_hideLib;else _hideInsp=!_hideInsp;
  const u=$('upperEl');if(!u)return;
  u.classList.remove('hide-lib','hide-insp','hide-both');
  if(_hideLib&&_hideInsp)u.classList.add('hide-both');
  else if(_hideLib)u.classList.add('hide-lib');
  else if(_hideInsp)u.classList.add('hide-insp');
  applyUI();reqRender();
}
function setExpPreset(w,h,fps,bps){
  state.w=w;state.h=h;state.fps=fps;state.bps=bps;
  $('expAspectSel').value=w+'x'+h;$('expFpsSel').value=String(fps);$('expBpsSel').value=String(bps);
  applyCanvasDims();setStatus('Export preset: '+w+'x'+h+' @ '+fps+'fps');
}
function playExportChime(){
  try{ensureAC();if(!ac)return;const o=ac.createOscillator(),g=ac.createGain();o.type='sine';o.frequency.setValueAtTime(587,ac.currentTime);o.frequency.setValueAtTime(880,ac.currentTime+.12);g.gain.setValueAtTime(.18,ac.currentTime);g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+.55);o.connect(g);g.connect(ac.destination);o.start();o.stop(ac.currentTime+.56);}catch{}
}
function mediaUseCount(aid){
  let n=0;state.shots.forEach(s=>{if(Object.values(s.variants).some(v=>v.bg.assetId===aid||v.overlays.some(o=>o.assetId===aid||o.assetId2===aid)))n++;});return n;
}
function pushRecentProj(st){
  try{
    const a=JSON.parse(lsGet('pagetwo_studio_v6_recent')||'[]');
    const row={title:st.title||'Untitled',shots:st.shots?.length||0,dur:+(st.dur||0).toFixed(1),at:Date.now()};
    const next=[row,...a.filter(x=>x.title!==row.title)].slice(0,6);
    lsSet('pagetwo_studio_v6_recent',JSON.stringify(next));
  }catch{}
}
function renderRecentProjs(){
  const bx=$('recentProjBox');if(!bx)return;
  try{
    const a=JSON.parse(lsGet('pagetwo_studio_v6_recent')||'[]');
    if(!a.length){bx.innerHTML='';return;}
    bx.innerHTML='<div class="blk" style="gap:4px"><b style="font-size:.75rem;color:var(--mut)">Recent Projects</b>'+a.map(r=>`<div class="lr" style="font-size:.74rem"><span>${esc(r.title)}</span><span class="mut">${r.shots} shots &middot; ${r.dur}s</span></div>`).join('')+'</div>';
  }catch{bx.innerHTML='';}
}
function sfxHoverStart(id){
  if(!sfxMeta.hoverPlay)return;sfxHoverCancel();
  _sfxHovTm=setTimeout(()=>sfxPreviewItem(id),260);
}
function sfxHoverCancel(){if(_sfxHovTm){clearTimeout(_sfxHovTm);_sfxHovTm=null;}}
function clearDemoImg(tag){
  lsDel(tag==='a'?_demoKeyA:_demoKeyB);
  if(tag==='a')_demoImgA=null;else _demoImgB=null;
  if(activeLibTab==='effects')fxRenderGridOnly();else if(activeLibTab==='transitions')trRenderGridOnly();else if(activeLibTab==='text')txtRenderOnly();else if(activeLibTab==='graphics')gfxRenderOnly();
  setStatus('Reset showcase image '+tag.toUpperCase()+' to built-in scene.');
}
function makeDemoCanvas(tag){
  const c=document.createElement('canvas');c.width=160;c.height=100;const g=c.getContext('2d');
  if(tag==='a'){
    const sky=g.createLinearGradient(0,0,0,100);sky.addColorStop(0,'#1f1135');sky.addColorStop(.45,'#a8324a');sky.addColorStop(.78,'#f59e0b');sky.addColorStop(1,'#fde68a');g.fillStyle=sky;g.fillRect(0,0,160,100);
    const sg=g.createRadialGradient(80,58,2,80,58,34);sg.addColorStop(0,'#fff7d6');sg.addColorStop(.35,'rgba(255,212,0,.9)');sg.addColorStop(1,'rgba(255,140,20,0)');g.fillStyle=sg;g.fillRect(0,0,160,100);
    g.fillStyle='#fff3c4';g.beginPath();g.arc(80,58,15,0,Math.PI*2);g.fill();
    g.fillStyle='rgba(255,255,255,.16)';g.fillRect(14,22,42,4);g.fillRect(102,16,38,3);g.fillRect(112,26,28,3);
    g.fillStyle='#4a1d3d';g.beginPath();g.moveTo(0,72);g.lineTo(28,46);g.lineTo(58,66);g.lineTo(96,42);g.lineTo(132,64);g.lineTo(160,48);g.lineTo(160,100);g.lineTo(0,100);g.closePath();g.fill();
    g.fillStyle='#240e24';g.beginPath();g.moveTo(0,82);g.lineTo(42,56);g.lineTo(78,76);g.lineTo(122,52);g.lineTo(160,72);g.lineTo(160,100);g.lineTo(0,100);g.closePath();g.fill();
    g.fillStyle='#100714';g.fillRect(0,86,160,14);
    g.fillStyle='rgba(255,212,0,.55)';g.fillRect(72,88,16,2);g.fillRect(66,92,28,2);
    g.fillStyle='rgba(255,255,255,.85)';g.font='900 10px sans-serif';g.fillText('A',8,14);
  }else{
    const sky=g.createLinearGradient(0,0,0,76);sky.addColorStop(0,'#040b1c');sky.addColorStop(.55,'#0b2545');sky.addColorStop(1,'#0e4f63');g.fillStyle=sky;g.fillRect(0,0,160,100);
    g.fillStyle='#fff';for(let i=0;i<22;i++){g.globalAlpha=.35+.65*(i%3)/2;g.fillRect((i*37+9)%154,(i*17+4)%42,1.5,1.5);}g.globalAlpha=1;
    const aur=g.createLinearGradient(0,10,160,46);aur.addColorStop(0,'rgba(0,202,224,0)');aur.addColorStop(.3,'rgba(46,230,107,.55)');aur.addColorStop(.65,'rgba(0,225,255,.6)');aur.addColorStop(1,'rgba(168,85,247,0)');
    g.fillStyle=aur;g.beginPath();g.moveTo(0,36);g.bezierCurveTo(42,6,92,48,160,16);g.lineTo(160,42);g.bezierCurveTo(96,68,46,28,0,54);g.closePath();g.fill();
    g.fillStyle='rgba(46,230,107,.28)';g.beginPath();g.moveTo(0,22);g.bezierCurveTo(55,44,110,4,160,28);g.lineTo(160,44);g.bezierCurveTo(108,22,55,58,0,38);g.closePath();g.fill();
    const mg=g.createRadialGradient(126,20,2,126,20,22);mg.addColorStop(0,'#eefcff');mg.addColorStop(.4,'rgba(165,243,252,.55)');mg.addColorStop(1,'rgba(0,202,224,0)');g.fillStyle=mg;g.fillRect(0,0,160,60);
    g.fillStyle='#f0fdff';g.beginPath();g.arc(126,20,9,0,Math.PI*2);g.fill();g.fillStyle='#081e38';g.beginPath();g.arc(130,18,8,0,Math.PI*2);g.fill();
    g.fillStyle='#163a59';g.beginPath();g.moveTo(0,72);g.lineTo(26,44);g.lineTo(54,68);g.lineTo(86,38);g.lineTo(118,62);g.lineTo(148,42);g.lineTo(160,54);g.lineTo(160,72);g.closePath();g.fill();
    g.fillStyle='#d8f3ff';g.beginPath();g.moveTo(86,38);g.lineTo(76,48);g.lineTo(84,46);g.lineTo(90,50);g.lineTo(96,47);g.closePath();g.fill();
    g.beginPath();g.moveTo(26,44);g.lineTo(18,53);g.lineTo(26,51);g.lineTo(34,53);g.closePath();g.fill();
    g.beginPath();g.moveTo(148,42);g.lineTo(141,49);g.lineTo(148,48);g.lineTo(154,50);g.closePath();g.fill();
    const lk=g.createLinearGradient(0,72,0,100);lk.addColorStop(0,'#0c3b52');lk.addColorStop(.5,'#072338');lk.addColorStop(1,'#041320');g.fillStyle=lk;g.fillRect(0,72,160,28);
    g.fillStyle='rgba(46,230,107,.24)';g.fillRect(28,77,42,3);g.fillRect(70,83,54,3);g.fillStyle='rgba(0,225,255,.32)';g.fillRect(98,76,28,2);g.fillRect(42,90,62,2);
    g.fillStyle='rgba(255,255,255,.85)';g.font='900 10px sans-serif';g.fillText('B',8,14);
  }
  return c;
}
function ensureDemoImgs(){
  if(!_demoCvsA){_demoCvsA=makeDemoCanvas('a');const sA=lsGet(_demoKeyA);if(sA){_demoImgA=new Image();_demoImgA.src=sA;}}
  if(!_demoCvsB){_demoCvsB=makeDemoCanvas('b');const sB=lsGet(_demoKeyB);if(sB){_demoImgB=new Image();_demoImgB.src=sB;}}
}
function getDemoSrc(tag){ensureDemoImgs();const im=tag==='a'?_demoImgA:_demoImgB;return(im&&im.complete&&im.naturalWidth)?im:(tag==='a'?_demoCvsA:_demoCvsB);}
function pickDemoImg(tag){
  const inp=document.createElement('input');inp.type='file';inp.accept='image/*';
  inp.onchange=async()=>{
    const f=inp.files?.[0];if(!f)return;
    const u=URL.createObjectURL(f),im=new Image();
    im.onload=()=>{
      const c=document.createElement('canvas');c.width=240;c.height=Math.max(120,Math.round(240*(im.naturalHeight/Math.max(1,im.naturalWidth))));
      c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);
      const du=c.toDataURL('image/jpeg',.72);lsSet(tag==='a'?_demoKeyA:_demoKeyB,du);
      const ni=new Image();ni.src=du;if(tag==='a')_demoImgA=ni;else _demoImgB=ni;
      setStatus('Saved preview image '+tag.toUpperCase()+'!');if(activeLibTab==='effects')fxRenderGridOnly();else if(activeLibTab==='transitions')trRenderGridOnly();else if(activeLibTab==='text')txtRenderOnly();else if(activeLibTab==='graphics')gfxRenderOnly();
    };
    im.src=u;
  };inp.click();
}
function drawTRFrame(cx,W,H,tr,ep){
  const A=getDemoSrc('a'),B=getDemoSrc('b');
  cx.clearRect(0,0,W,H);cx.fillStyle='#09090c';cx.fillRect(0,0,W,H);
  if(tr==='cut'){cx.drawImage(A,0,0,W/2,H,0,0,W/2,H);cx.drawImage(B,W/2,0,W/2,H,W/2,0,W/2,H);cx.fillStyle='#fff';cx.fillRect(W/2-1,0,2,H);}
  else if(tr==='crossfade'){cx.drawImage(A,0,0,W,H);cx.save();cx.globalAlpha=ep;cx.drawImage(B,0,0,W,H);cx.restore();}
  else if(tr==='fade'){cx.save();cx.globalAlpha=Math.max(.2,Math.abs(1-ep*2));cx.drawImage(ep<.5?A:B,0,0,W,H);cx.restore();cx.fillStyle='rgba(0,0,0,'+(.68*Math.sin(ep*Math.PI))+')';cx.fillRect(0,0,W,H);}
  else if(tr==='dipWhite'){cx.drawImage(ep<.5?A:B,0,0,W,H);cx.save();cx.globalAlpha=Math.sin(ep*Math.PI)*.82;cx.fillStyle='#fff';cx.fillRect(0,0,W,H);cx.restore();}
  else if(tr==='dipGold'){cx.drawImage(ep<.5?A:B,0,0,W,H);cx.save();cx.globalAlpha=Math.sin(ep*Math.PI)*.82;cx.fillStyle='#FFD400';cx.fillRect(0,0,W,H);cx.restore();}
  else if(tr==='lumaFade'){cx.drawImage(A,0,0,W,H);cx.save();cx.globalCompositeOperation='lighter';cx.globalAlpha=Math.sin(ep*Math.PI)*.75;cx.drawImage(B,0,0,W,H);cx.restore();cx.save();cx.globalAlpha=ep;cx.drawImage(B,0,0,W,H);cx.restore();}
  else if(tr==='pushL'){cx.drawImage(A,-ep*W,0,W,H);cx.drawImage(B,(1-ep)*W,0,W,H);}
  else if(tr==='pushR'){cx.drawImage(A,ep*W,0,W,H);cx.drawImage(B,-(1-ep)*W,0,W,H);}
  else if(tr==='pushU'){cx.drawImage(A,0,-ep*H,W,H);cx.drawImage(B,0,(1-ep)*H,W,H);}
  else if(tr==='pushD'){cx.drawImage(A,0,ep*H,W,H);cx.drawImage(B,0,-(1-ep)*H,W,H);}
  else if(tr==='slideL'){cx.drawImage(A,0,0,W,H);cx.drawImage(B,(1-ep)*W,0,W,H);}
  else if(tr==='slideR'){cx.drawImage(A,0,0,W,H);cx.drawImage(B,-(1-ep)*W,0,W,H);}
  else if(tr==='slideU'){cx.drawImage(A,0,0,W,H);cx.drawImage(B,0,(1-ep)*H,W,H);}
  else if(tr==='slideD'){cx.drawImage(A,0,0,W,H);cx.drawImage(B,0,-(1-ep)*H,W,H);}
  else if(tr==='zoomIn'||tr==='crossZoom'||tr==='whip'){cx.drawImage(A,0,0,W,H);cx.save();cx.globalAlpha=.92*ep+.08;cx.translate(W/2,H/2);const z=.45+.55*ep;cx.scale(z,z);cx.drawImage(B,-W/2,-H/2,W,H);cx.restore();}
  else if(tr==='zoomOut'){cx.drawImage(B,0,0,W,H);cx.save();cx.globalAlpha=1-ep*.7;cx.translate(W/2,H/2);const z=1+ep*.45;cx.scale(z,z);cx.drawImage(A,-W/2,-H/2,W,H);cx.restore();}
  else if(tr==='spinZoom'||tr==='zoomBlurSpin'){cx.drawImage(A,0,0,W,H);cx.save();cx.globalAlpha=.92;cx.translate(W/2,H/2);cx.rotate((1-ep)*.65);const z=.5+.5*ep;cx.scale(z,z);cx.drawImage(B,-W/2,-H/2,W,H);cx.restore();}
  else if(tr==='pageTurn'){cx.drawImage(B,0,0,W,H);const pw=Math.max(1,W*(1-ep));cx.drawImage(A,0,0,W,H,0,0,pw,H);const sg=cx.createLinearGradient(pw,0,pw+22,0);sg.addColorStop(0,'rgba(0,0,0,.6)');sg.addColorStop(1,'rgba(0,0,0,0)');cx.fillStyle=sg;cx.fillRect(pw,0,22,H);cx.fillStyle='rgba(245,242,234,.9)';cx.fillRect(Math.max(0,pw-5),0,5,H);}
  else if(tr==='paperTear'){cx.drawImage(B,0,0,W,H);const o=ep*W*.38,j=10;const side=s=>{cx.save();cx.beginPath();if(s==='L'){cx.moveTo(0,0);cx.lineTo(W/2-o,0);for(let k=1;k<=j;k++)cx.lineTo(W/2-o+(k%2?6:-6),H*k/j);cx.lineTo(0,H);}else{cx.moveTo(W,0);cx.lineTo(W/2+o,0);for(let k=1;k<=j;k++)cx.lineTo(W/2+o+(k%2?6:-6),H*k/j);cx.lineTo(W,H);}cx.closePath();cx.save();cx.strokeStyle='#F5F2EA';cx.lineWidth=4;cx.stroke();cx.restore();cx.clip();cx.drawImage(A,s==='L'?-o:o,0,W,H);cx.restore();};side('L');side('R');}
  else if(tr==='shutterBlink'){cx.drawImage(ep<.5?A:B,0,0,W,H);const bh=H*.34*Math.sin(ep*Math.PI);cx.fillStyle='#000';cx.fillRect(0,0,W,bh);cx.fillRect(0,H-bh,W,bh);cx.fillStyle='rgba(255,255,255,.45)';cx.fillRect(0,bh,W,1.5);cx.fillRect(0,H-bh-1.5,W,1.5);}
  else if(tr==='glitchSlices'){cx.drawImage(ep<.5?A:B,0,0,W,H);for(let k=0;k<8;k++){const sh=H/8,j=Math.sin(ep*47+k*9)*20*Math.sin(ep*Math.PI);cx.drawImage((k+Math.floor(ep*5))%2?B:A,0,k*sh,W,sh,j,k*sh,W,sh);if(k%3===0){cx.fillStyle='rgba(0,220,255,.2)';cx.fillRect(j,k*sh,W,sh*.35);}}}
  else if(tr==='flipX'){const s=Math.max(.12,Math.abs(Math.cos(ep*Math.PI*.72)));cx.save();cx.translate(W/2,0);cx.scale(s,1);cx.drawImage(ep<.5?A:B,-W/2,0,W,H);cx.restore();}
  else if(tr==='wipeL'){cx.drawImage(A,0,0,W,H);cx.save();cx.beginPath();cx.rect(W*(1-ep),0,W*ep,H);cx.clip();cx.drawImage(B,0,0,W,H);cx.restore();}
  else if(tr==='wipeR'){cx.drawImage(A,0,0,W,H);cx.save();cx.beginPath();cx.rect(0,0,W*ep,H);cx.clip();cx.drawImage(B,0,0,W,H);cx.restore();}
  else if(tr==='wipeUp'){cx.drawImage(A,0,0,W,H);cx.save();cx.beginPath();cx.rect(0,H*(1-ep),W,H*ep);cx.clip();cx.drawImage(B,0,0,W,H);cx.restore();}
  else if(tr==='wipeDown'){cx.drawImage(A,0,0,W,H);cx.save();cx.beginPath();cx.rect(0,0,W,H*ep);cx.clip();cx.drawImage(B,0,0,W,H);cx.restore();}
  else if(tr==='wipeDiag'){cx.drawImage(A,0,0,W,H);cx.save();cx.beginPath();const p=(W+H)*ep;cx.moveTo(0,0);cx.lineTo(p,0);cx.lineTo(0,p);cx.closePath();cx.clip();cx.drawImage(B,0,0,W,H);cx.restore();}
  else if(tr==='clockWipe'){cx.drawImage(A,0,0,W,H);cx.save();cx.beginPath();cx.moveTo(W/2,H/2);cx.arc(W/2,H/2,W,-Math.PI/2,-Math.PI/2+Math.PI*2*ep);cx.closePath();cx.clip();cx.drawImage(B,0,0,W,H);cx.restore();}
  else if(tr==='blindsH'){cx.drawImage(A,0,0,W,H);cx.save();cx.beginPath();for(let k=0;k<6;k++)cx.rect(0,k*(H/6),W,(H/6)*ep);cx.clip();cx.drawImage(B,0,0,W,H);cx.restore();}
  else if(tr==='blindsV'){cx.drawImage(A,0,0,W,H);cx.save();cx.beginPath();for(let k=0;k<6;k++)cx.rect(k*(W/6),0,(W/6)*ep,H);cx.clip();cx.drawImage(B,0,0,W,H);cx.restore();}
  else if(tr==='checker'){cx.drawImage(A,0,0,W,H);cx.save();cx.beginPath();for(let r=0;r<4;r++)for(let c=0;c<6;c++){const u=clamp((ep-((r+c)/10)*.4)/.6);if(u>0)cx.rect(c*W/6,r*H/4,W/6*u,H/4*u);}cx.clip();cx.drawImage(B,0,0,W,H);cx.restore();}
  else if(tr==='irisOpen'){cx.drawImage(A,0,0,W,H);cx.save();cx.beginPath();cx.arc(W/2,H/2,W*.65*ep,0,Math.PI*2);cx.clip();cx.drawImage(B,0,0,W,H);cx.restore();}
  else if(tr==='irisClose'){cx.drawImage(B,0,0,W,H);cx.save();cx.beginPath();cx.arc(W/2,H/2,W*.65*(1-ep),0,Math.PI*2);cx.clip();cx.drawImage(A,0,0,W,H);cx.restore();}
  else if(tr==='rgbSplit'){cx.drawImage(ep<.5?A:B,0,0,W,H);cx.save();cx.globalAlpha=.48;cx.drawImage(B,-9,0,W,H);cx.drawImage(A,9,0,W,H);cx.restore();}
  else if(tr==='blurFade'){cx.save();cx.filter='blur('+Math.round(Math.sin(ep*Math.PI)*5)+'px)';cx.drawImage(A,0,0,W,H);cx.globalAlpha=ep;cx.drawImage(B,0,0,W,H);cx.filter='none';cx.restore();}
  else if(tr==='filmBurn'){cx.drawImage(ep<.5?A:B,0,0,W,H);cx.save();cx.globalCompositeOperation='screen';const fg=cx.createRadialGradient(W*.5,H*.45,4,W*.5,H*.45,W*.68);fg.addColorStop(0,'rgba(255,245,180,.95)');fg.addColorStop(.5,'rgba(255,105,20,.8)');fg.addColorStop(1,'rgba(0,0,0,0)');cx.fillStyle=fg;cx.fillRect(0,0,W,H);cx.restore();}
  else if(tr==='flash'){cx.drawImage(ep<.5?A:B,0,0,W,H);cx.save();cx.globalAlpha=.68*Math.sin(ep*Math.PI);cx.fillStyle='#fff';cx.fillRect(0,0,W,H);cx.restore();}
  else if(!drawExtraTR(cx,W,H,A,B,tr,ep)){cx.drawImage(A,0,0,W,H);cx.save();cx.globalAlpha=ep;cx.drawImage(B,0,0,W,H);cx.restore();}
}
function drawFXFrame(cv,cx,W,H,fx,lt){
  const A=getDemoSrc('a'),vp=clamp(lt/1.4);
  cx.clearRect(0,0,W,H);cx.fillStyle='#09090c';cx.fillRect(0,0,W,H);
  const ef=computeElemFX([{type:fx,off:0,dur:1.4,intensity:36,color:fx==='red_vig'?'#E53935':'#FFD400',disabled:false}],lt,.24);
  cx.save();if(ef.filterStr)cx.filter=ef.filterStr;
  cx.translate(W/2+ef.dx,H/2+ef.dy);if(ef.rot)cx.rotate(ef.rot*Math.PI/180);if(ef.ds!==1)cx.scale(ef.ds,ef.ds);
  if(fx==='soft_blur'||fx==='blur_snap')cx.filter='blur(3px)';
  if(fx==='shake'||fx==='handheld'||fx==='bounce_hit'){cx.save();cx.globalAlpha=.35;cx.drawImage(A,-W/2-6,-H/2-2,W,H);cx.drawImage(A,-W/2+6,-H/2+2,W,H);cx.restore();}
  cx.drawImage(A,-W/2,-H/2,W,H);cx.restore();
  if(ef.needsBuf)applyElemFXToBuf(cv,cx,W,H,.24,ef,lt);
  if(fx==='vignette'){const g=cx.createRadialGradient(W/2,H/2,16,W/2,H/2,86);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.9)');cx.fillStyle=g;cx.fillRect(0,0,W,H);}
  else if(fx==='red_vig'){const g=cx.createRadialGradient(W/2,H/2,14,W/2,H/2,82);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(229,57,53,.9)');cx.fillStyle=g;cx.fillRect(0,0,W,H);}
  else if(fx==='letterbox'){cx.fillStyle='#000';cx.fillRect(0,0,W,16);cx.fillRect(0,H-16,W,16);}
  else if(fx==='light_leak'){cx.save();cx.globalCompositeOperation='screen';const g=cx.createLinearGradient(0,0,W*.8,0);g.addColorStop(0,'rgba(255,195,95,.9)');g.addColorStop(.5,'rgba(255,95,40,.45)');g.addColorStop(1,'rgba(0,0,0,0)');cx.fillStyle=g;cx.fillRect(0,0,W,H);cx.restore();}
  else if(fx==='film_burn'){cx.save();cx.globalCompositeOperation='screen';const g=cx.createLinearGradient(0,0,W,0);g.addColorStop(0,'rgba(255,95,15,.95)');g.addColorStop(.4,'rgba(255,205,40,.55)');g.addColorStop(1,'rgba(0,0,0,0)');cx.fillStyle=g;cx.fillRect(0,0,W,H);cx.restore();}
  else if(fx==='speed_lines'){cx.save();cx.strokeStyle='rgba(255,255,255,.78)';cx.lineWidth=1.5;cx.translate(W/2,H/2);for(let i=0;i<18;i++){const a=(Math.PI*2*i)/18+lt;cx.beginPath();cx.moveTo(Math.cos(a)*26,Math.sin(a)*26);cx.lineTo(Math.cos(a)*98,Math.sin(a)*98);cx.stroke();}cx.restore();}
  else if(fx==='spotlight'){const g=cx.createRadialGradient(W/2,H*.45,10,W/2,H*.45,68);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.9)');cx.fillStyle=g;cx.fillRect(0,0,W,H);}
  else if(fx==='dream_glow'){cx.save();cx.globalCompositeOperation='screen';const g=cx.createRadialGradient(W/2,H*.4,6,W/2,H*.4,78);g.addColorStop(0,'rgba(255,230,255,.75)');g.addColorStop(1,'rgba(0,0,0,0)');cx.fillStyle=g;cx.fillRect(0,0,W,H);cx.restore();}
  else if(fx==='duotone'){cx.save();cx.globalCompositeOperation='soft-light';const g=cx.createLinearGradient(0,0,W,H);g.addColorStop(0,'#ff3b4e');g.addColorStop(1,'#38bdf8');cx.fillStyle=g;cx.fillRect(0,0,W,H);cx.restore();}
  else if(fx==='old_film'||fx==='flicker_8mm'){cx.fillStyle='rgba(235,215,175,.25)';cx.fillRect(0,0,W,H);cx.strokeStyle='rgba(255,255,240,.5)';cx.beginPath();cx.moveTo(42,0);cx.lineTo(44,H);cx.moveTo(118,0);cx.lineTo(114,H);cx.stroke();}
  else if(fx==='paper_tex'){cx.save();cx.globalCompositeOperation='multiply';cx.fillStyle='#e6d7b8';cx.fillRect(0,0,W,H);cx.restore();}
  else if(fx==='vhs_track'){cx.fillStyle='rgba(255,255,255,.3)';cx.fillRect(0,38,W,12);cx.fillStyle='rgba(0,220,255,.28)';cx.fillRect(0,44,W,4);}
  else if(fx==='crt_curve'){cx.strokeStyle='rgba(0,0,0,.9)';cx.lineWidth=18;rrect(cx,-4,-4,W+8,H+8,24);cx.stroke();}
  else if(fx==='snow_dust'||fx==='embers'){cx.fillStyle=fx==='embers'?'#ffae33':'#fff';for(let i=0;i<18;i++){cx.beginPath();cx.arc((i*29+lt*22)%W,(i*19+(fx==='embers'?-lt*50+H*3:lt*45))%H,2.2,0,Math.PI*2);cx.fill();}}
  else if(fx==='pendulum'||fx==='sway'||fx==='spin_drift'){cx.strokeStyle='rgba(0,202,224,.7)';cx.lineWidth=2;cx.beginPath();cx.arc(W/2,H/2,24,0,Math.PI*1.3);cx.stroke();}
  else if(fx==='hover'){cx.fillStyle='rgba(0,202,224,.85)';cx.font='900 12px sans-serif';cx.fillText('\u2195',W-18,16);}
  else if(fx==='pulse'||fx==='zoom_punch'){cx.strokeStyle='rgba(255,212,0,.8)';cx.lineWidth=2;cx.strokeRect(14,10,W-28,H-20);}
  else drawExtraFX(cx,W,H,.22,fx,lt,vp,40,'#FFD400',{mini:true});
}
function paintTRTiles(g){if(!g)return;g.querySelectorAll('canvas[data-trtp]').forEach(cv=>drawTRFrame(cv.getContext('2d'),cv.width,cv.height,cv.dataset.trtp,.5));}
function paintFXTiles(g){if(!g)return;g.querySelectorAll('canvas[data-fxtp]').forEach(cv=>drawFXFrame(cv,cv.getContext('2d'),cv.width,cv.height,cv.dataset.fxtp,.55));}
function stopTilePrev(tile){
  if(_tilePrevRAF){cancelAnimationFrame(_tilePrevRAF);_tilePrevRAF=0;}
  const host=tile||_tilePrevEl;
  if(host){
    host.querySelectorAll('.pv-cv').forEach(c=>c.remove());
    const tCv=host.querySelector('canvas[data-trtp]');if(tCv)drawTRFrame(tCv.getContext('2d'),tCv.width,tCv.height,tCv.dataset.trtp,.5);
    const fCv=host.querySelector('canvas[data-fxtp]');if(fCv)drawFXFrame(fCv,fCv.getContext('2d'),fCv.width,fCv.height,fCv.dataset.fxtp,.55);
  }
  _tilePrevEl=null;
}
function startTileTRPrev(tile,tr){
  stopTilePrev();
  const cv=tile.querySelector('canvas[data-trtp]');if(!cv)return;
  const cx=cv.getContext('2d'),W=cv.width,H=cv.height,_t0=performance.now();_tilePrevEl=tile;
  const tick=now=>{if(_tilePrevEl!==tile)return;const cyc=((now-_t0)%1500)/1500,ep=cyc<.16?0:cyc>.84?1:easeInOut((cyc-.16)/.68);drawTRFrame(cx,W,H,tr,ep);_tilePrevRAF=requestAnimationFrame(tick);};
  _tilePrevRAF=requestAnimationFrame(tick);
}
function startTileFXPrev(tile,fx){
  stopTilePrev();
  const cv=tile.querySelector('canvas[data-fxtp]');if(!cv)return;
  const cx=cv.getContext('2d'),W=cv.width,H=cv.height,_t0=performance.now();_tilePrevEl=tile;
  const tick=now=>{if(_tilePrevEl!==tile)return;drawFXFrame(cv,cx,W,H,fx,((now-_t0)%1400)/1000);_tilePrevRAF=requestAnimationFrame(tick);};
  _tilePrevRAF=requestAnimationFrame(tick);
}
document.addEventListener('dblclick',e=>{
  const lbl=e.target.closest('label');if(!lbl)return;
  const rg=lbl.querySelector('input[type="range"]');
  if(rg){
    const txt=(lbl.textContent||'').toLowerCase();
    const def=/scale|zoom|spd|speed/.test(txt)?1:/bri|con|sat|opacity|vol/.test(txt)?100:/max w/.test(txt)?86:/size/.test(txt)?64:/stroke|outline/.test(txt)?13:/vig/.test(txt)?36:/^x\b|pos x|focus x/.test(txt)?50:/^y\b|focus y/.test(txt)?50:0;
    rg.value=clamp(def,+rg.min||-9999,+rg.max||9999);
    rg.dispatchEvent(new Event('input',{bubbles:true}));rg.dispatchEvent(new Event('change',{bubbles:true}));
    setStatus('Reset slider to '+rg.value);return;
  }
  const blk=e.target.closest('.blk');if(blk&&e.target.tagName==='B'&&blk.parentNode?.id==='inspBody'){blk.classList.toggle('folded');}
});
document.addEventListener('wheel',e=>{
  const el=document.activeElement;if(!el||el.tagName!=='INPUT'||el.type!=='number'||el!==e.target)return;
  e.preventDefault();
  const base=parseFloat(el.step)||.05,step=e.shiftKey?base*.2:e.altKey?base*5:base;
  const nv=(parseFloat(el.value)||0)+(e.deltaY<0?step:-step);
  const mn=el.min!==''?parseFloat(el.min):-1e9,mx=el.max!==''?parseFloat(el.max):1e9;
  el.value=+clamp(nv,mn,mx).toFixed(2);
  el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));
},{passive:false});
// === .bak37: Text / VFX / Caption Live Showcases ===
function mkDemoOv(tp){
  const b={id:'_dm',type:tp,off:0,dur:5,x:50,y:50,scale:1,rot:0,opacity:100,blend:'normal',visible:true,disabled:false,font:'montserrat',fontSize:48,color:'#FFD400',color1:'#FF3B4E',color2:'#2EE66B',bgColor:'#0e0e14',anim:'pop',motion:'none'};
  const map={
    pill:{text:'PAGE TWO',bgColor:'#FFD400',color:'#111',fontSize:58,scale:1.25},
    lower_third:{text:'JOHN DOE',sub:'DIRECTOR',fontSize:44,scale:.88},
    text:{text:'BOOM!',fontSize:84,color:'#FFD400',scale:1.15},
    headline_card:{text:'BIG NEWS',sub:'ARCHIVE',label1:'PAGE TWO',label2:'2026',fontSize:48,scale:.82},
    quote_card:{text:'THE REAL STORY.',sub:'PAGE TWO',fontSize:44,scale:.82},
    stamp:{text:'DENIED',color:'#FF3B4E',rot:-8,fontSize:66,anim:'stamp',scale:.95},
    redacted_card:{text:'CLASSIFIED',sub:'FILE #02',label1:'TOP SECRET',fontSize:48,scale:.84},
    counter_pill:{val1:1000,prefix:'$',suffix:'K',fontSize:62,scale:1.1},
    bullet_list:{text:'Fast|Clean|Viral',fontSize:42,color:'#2EE66B',scale:.86},
    timeline_steps:{text:'1:HOOK|2:TWIST|3:PAY',fontSize:38,scale:.82},
    stat_card:{text:'PRIZE POOL',val1:1.5,dec:1,prefix:'$',suffix:'M',fontSize:68,scale:.84},
    bar_compare:{text:'SPEED',label1:'OLD',val1:22,label2:'NEW',val2:96,suffix:'%',fontSize:38,scale:.78},
    donut_card:{text:'MARGIN',sub:'PROFIT',val1:74,fontSize:44,scale:.84},
    line_card:{text:'VIEWS',val1:1000,suffix:'M',fontSize:58,scale:.82},
    milestones:{text:'1M,10M,1B',fontSize:38,scale:.88},
    split_compare:{label1:'BEFORE',label2:'AFTER',text:'VS',sub:'lr',w:86,h:340,scale:.78},
    arrow:{color:'#FF3B4E',scale:1.8},
    circle_mark:{color:'#FF3B4E',w:62,h:220,scale:1.05},
    highlighter:{color:'#FFD400',w:78,h:120,blend:'normal',scale:1.15}
  };
  return mkOv(Object.assign(b,map[tp]||{}));
}
function renderOvTileThumb(cv,tp,lt){
  if(!cv)return;
  const gx=cv.getContext('2d'),W=cv.width,H=cv.height;
  gx.clearRect(0,0,W,H);
  const bg=gx.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#1c1c24');bg.addColorStop(1,'#0c0c12');gx.fillStyle=bg;gx.fillRect(0,0,W,H);
  if(tp==='image'){
    const A=getDemoSrc('a'),cw=W*.66,ch=H*.76,x=(W-cw)/2,y=(H-ch)/2;
    const sc=lt<.4?(.82+.18*spring(lt/.4)):1;
    gx.save();gx.translate(W/2,H/2);gx.scale(sc,sc);
    gx.fillStyle='#F5F2EA';rrect(gx,-cw/2-4,-ch/2-4,cw+8,ch+8,8);gx.fill();
    gx.beginPath();rrect(gx,-cw/2,-ch/2,cw,ch,5);gx.clip();gx.drawImage(A,-cw/2,-ch/2,cw,ch);gx.restore();return;
  }
  if(tp==='custom_plugin'){
    gx.fillStyle='#FFD400';gx.font='900 18px sans-serif';gx.textAlign='center';gx.textBaseline='middle';gx.fillText('PLUGIN FX',W/2,H/2);return;
  }
  const ov=OV_PRESET_MAP[tp]?mkOv(Object.assign({id:'_dm',off:0,dur:5,x:50,y:50,scale:.9,rot:0,opacity:100,blend:'normal',visible:true,disabled:false,font:'montserrat',fontSize:48,color:'#FFD400',color1:'#FF3B4E',color2:'#2EE66B',bgColor:'#0e0e14',anim:'pop',motion:'none'},OV_PRESET_MAP[tp],{scale:(OV_PRESET_MAP[tp].tScale||.88)})):mkDemoOv(tp);
  gx.save();gx.translate(W/2,H/2);const sc=Math.min(W/900,H/540);gx.scale(sc,sc);gx.translate(-450,-270);
  drawOv(gx,900,540,.92,ov,lt,'_dm',{mini:true});
  gx.restore();
}
function paintOvTiles(grid){
  if(!grid)return;
  grid.querySelectorAll('canvas[data-ovtp]').forEach(cv=>renderOvTileThumb(cv,cv.dataset.ovtp,1.75));
}
function startTileOVPrev(tile,tp){
  stopTilePrev();
  const cv=tile.querySelector('canvas[data-ovtp]');if(!cv)return;
  const _t0=performance.now();_tilePrevEl=tile;
  const tick=now=>{
    if(_tilePrevEl!==tile)return;
    renderOvTileThumb(cv,tp,((now-_t0)%2100)/1000);
    _tilePrevRAF=requestAnimationFrame(tick);
  };
  _tilePrevRAF=requestAnimationFrame(tick);
}
function startCapCardPrev(card,style){
  stopTilePrev();
  const cv=document.createElement('canvas');cv.className='pv-cv';cv.width=180;cv.height=64;card.appendChild(cv);
  const gx=cv.getContext('2d'),W=180,H=64,_t0=performance.now();_tilePrevEl=card;
  const ex=EXTRA_CAP_STYLES[style]||null;
  const ac=(ex?.ac)||state.subCfg.accent||'#FFD400';
  const tick=now=>{
    if(_tilePrevEl!==card)return;
    const p=((now-_t0)%1200)/1200,act=p<.5?0:1,wp=act===0?p*2:(p-.5)*2;
    gx.fillStyle='#101015';gx.fillRect(0,0,W,H);
    if(style==='off'){gx.fillStyle='#666';gx.font='800 13px sans-serif';gx.textAlign='center';gx.textBaseline='middle';gx.fillText('CAPTIONS OFF',W/2,H/2);_tilePrevRAF=requestAnimationFrame(tick);return;}
    const words=['REAL','STORY'],xs=[58,124],ws=[50,58],cy=H/2;
    if(style==='box'||ex?.boxBg){gx.fillStyle=ex?.boxBg||'rgba(0,0,0,.92)';rrect(gx,16,12,148,40,8);gx.fill();if(ex?.border){gx.strokeStyle=ex.border;gx.lineWidth=2;gx.stroke();}}
    if(style==='pill'){const gp=act===1?easeOut(clamp(wp*3.2)):1,px=act===1?xs[0]+(xs[1]-xs[0])*gp:xs[0],pw=act===1?ws[0]+(ws[1]-ws[0])*gp:ws[0];gx.fillStyle=ac;rrect(gx,px-pw/2-7,cy-15,pw+14,30,8);gx.fill();}
    gx.font='900 18px Montserrat,sans-serif';gx.textAlign='center';gx.textBaseline='middle';
    words.forEach((w,i)=>{
      const isA=i===act,isP=i<act;gx.save();
      if(ex){
        if(ex.pro){drawProCapCardPrev(gx,ex,w,xs[i],cy,ws[i],i,wp,isA,isP,now);gx.restore();return;}if(ex.mode==='focus'&&!isA){gx.restore();return;}
        let dx=0,dy=0,sc=1,rot=0;
        if(ex.anim==='popBig'&&isA)sc=1+.2*Math.sin(clamp(wp*2.2)*Math.PI);
        else if(ex.anim==='slam'&&isA)sc=1.5-.5*spring(clamp(wp*2.6));
        else if(ex.anim==='drop'&&isA)dy=-(1-easeOut(clamp(wp*2.6)))*14;
        else if(ex.anim==='elastic'&&isA)sc=.85+.25*spring(clamp(wp*2.4));
        else if(ex.anim==='shake'&&isA){dx=Math.sin(now/16)*3;dy=Math.cos(now/13)*2;}
        else if(ex.anim==='tiltAlt'&&isA)rot=i%2?-.08:.08;
        else if(ex.anim==='zoom'&&isA)sc=1.18;
        else if(ex.anim==='wave')dy=Math.sin(now/120+i)*4;
        gx.translate(xs[i]+dx,cy+dy);if(rot)gx.rotate(rot);gx.scale(ex.anim==='flip'&&isA?Math.max(.12,Math.abs(Math.cos((1-easeOut(clamp(wp*2.4)))*1.5))):sc,sc);
        if((ex.mode==='dim'||ex.mode==='trail')&&!isA)gx.globalAlpha=.3;
        if(ex.mode==='pill'&&isA){rrect(gx,-ws[i]/2-7,-14,ws[i]+14,28,7);gx.fillStyle=ex.bg;gx.fill();if(ex.border){gx.strokeStyle=ex.border;gx.lineWidth=2;gx.stroke();}}
        else if((ex.mode==='marker'||ex.mode==='comic')&&isA){rrect(gx,-ws[i]/2-6,-13,ws[i]+12,26,5);gx.fillStyle=ex.bg;gx.fill();}
        if(ex.glow&&isA){gx.shadowColor=ex.glow;gx.shadowBlur=10;}
        if(!ex.boxBg&&!((ex.mode==='pill'||ex.mode==='marker'||ex.mode==='comic')&&isA)){gx.strokeStyle='#000';gx.lineWidth=4;gx.strokeText(w,0,0);}
        gx.fillStyle=ex.fgAll?(isA?ex.ac:ex.fgAll):((ex.mode==='pill'||ex.mode==='marker'||ex.mode==='comic')&&isA?(ex.fg||'#111'):(isA?ac:'#fff'));
        gx.fillText(ex.mode==='bracket'&&isA?'['+w+']':w,0,0);
        if((ex.mode==='under'||ex.mode==='double')&&isA){gx.fillStyle=ac;gx.fillRect(-ws[i]/2,12,ws[i],3);}
        if((ex.mode==='top'||ex.mode==='double')&&isA){gx.fillStyle=ac;gx.fillRect(-ws[i]/2,-13,ws[i],3);}
        gx.restore();return;
      }
      let dx=0,dy=0,sc=1,rot=0,al=1;
      if(style==='bounce'&&isA)dy=-Math.sin(clamp(wp*1.4)*Math.PI)*9;
      else if(style==='slideUp'&&isA)dy=(1-easeOut(clamp(wp*3)))*14;
      else if(style==='slideUp'&&!isA&&!isP)al=.28;
      else if(style==='wave')dy=Math.sin(now/120+i*1.1)*4;
      else if(style==='scaleLine'&&isA)sc=1.18;
      else if(style==='stamp'&&isA){sc=1.5-.5*spring(clamp(wp*2.5));rot=-.06;}
      else if(style==='ghost'&&!isA&&!isP)al=.25;
      else if(style==='blurIn'&&isA)gx.filter='blur('+Math.max(0,(1-wp*2.8)*5).toFixed(1)+'px)';
      else if(style==='typewriter'&&!isA&&!isP){gx.restore();return;}
      else if(style==='marker'&&isA){gx.fillStyle=ac;gx.save();gx.translate(xs[i],cy);gx.rotate(-.03);rrect(gx,-ws[i]/2-6,-12,ws[i]+12,24,4);gx.fill();gx.restore();}
      else if(style==='neon'&&isA){gx.shadowColor=ac;gx.shadowBlur=12;}
      gx.globalAlpha=al;gx.translate(xs[i]+dx,cy+dy);gx.rotate(rot);gx.scale(sc,sc);
      if(style==='glitch'&&isA){const sp=Math.max(0,4*(1-wp*2));if(sp>.3){gx.fillStyle='#ff2e4d';gx.fillText(w,-sp,0);gx.fillStyle='#38bdf8';gx.fillText(w,sp,0);}}
      if(style!=='pill'&&style!=='marker'){gx.strokeStyle='#000';gx.lineWidth=4;gx.lineJoin='round';gx.strokeText(w,0,0);}
      gx.fillStyle=(style==='pill'||style==='marker')&&isA?'#111':(style==='dualColor'?(i%2?ac:'#fff'):(style==='karaoke'?(isA||isP?ac:'rgba(255,255,255,.45)'):(isA?ac:'#fff')));
      gx.fillText(w,0,0);
      if(style==='sweep'&&isA){gx.fillStyle=ac;gx.fillRect(-ws[i]/2,13,ws[i]*easeOut(clamp(wp*1.5)),4);}
      gx.restore();
    });
    _tilePrevRAF=requestAnimationFrame(tick);
  };
  _tilePrevRAF=requestAnimationFrame(tick);
}
// === .bak39 (Mega Pack 1/3): 105 Effects + 80 Transitions ===
const FX_GRADES={
  teal_orange:['#0c4a6e','#f97316','soft-light',.55],vintage_70s:['#92400e','#fde68a','multiply',.38],
  kodachrome:['#7f1d1d','#f59e0b','soft-light',.48],fuji_cool:['#155e75','#a7f3d0','soft-light',.42],
  cinema_dark:['#090d16','#1e293b','multiply',.5],bleached:['#94a3b8','#e2e8f0','soft-light',.5],
  golden_hour:['#b45309','#fef08a','screen',.32],midnight_blue:['#0f172a','#1d4ed8','multiply',.52],
  neon_cyber:['#be185d','#06b6d4','soft-light',.58],emerald_mat:['#064e3b','#10b981','soft-light',.52],
  crimson_noir:['#450a0a','#dc2626','multiply',.48],sunset_wash:['#7c2d12','#ec4899','screen',.28],
  arctic_ice:['#0369a1','#e0f2fe','screen',.28],desert_heat:['#9a3412','#fbbf24','soft-light',.5],
  pastel_soft:['#f9a8d4','#a5f3fc','screen',.26],high_contrast:['#000000','#ffffff','overlay',.36],
  muted_doc:['#334155','#64748b','saturation',.45],amber_glow:['#78350f','#fbbf24','screen',.3],
  magenta_pop:['#701a75','#f472b6','soft-light',.5],cobalt_steel:['#1e3a8a','#60a5fa','soft-light',.48]
};
const FX_PACK2=[
  ['teal_orange','Teal Orange','Grades'],['vintage_70s','Vintage 70s','Grades'],['kodachrome','Kodachrome','Grades'],['fuji_cool','Fuji Cool','Grades'],
  ['cinema_dark','Cinema Dark','Grades'],['bleached','Bleached','Grades'],['golden_hour','Golden Hour','Grades'],['midnight_blue','Midnight Blue','Grades'],
  ['neon_cyber','Neon Cyber','Grades'],['emerald_mat','Emerald Mat','Grades'],['crimson_noir','Crimson Noir','Grades'],['sunset_wash','Sunset Wash','Grades'],
  ['arctic_ice','Arctic Ice','Grades'],['desert_heat','Desert Heat','Grades'],['pastel_soft','Pastel Soft','Grades'],['high_contrast','Hard Contrast','Grades'],
  ['muted_doc','Muted Doc','Grades'],['amber_glow','Amber Glow','Grades'],['magenta_pop','Magenta Pop','Grades'],['cobalt_steel','Cobalt Steel','Grades'],
  ['rec_cam','REC Camera','HUD'],['cctv_hud','CCTV Cam','HUD'],['viewfinder','Viewfinder','HUD'],['film_strip','35mm Sprocket','HUD'],
  ['polaroid_fr','Polaroid Frame','HUD'],['cinema_239','Cinema 2.39','HUD'],['split_diopter','Soft Edges','HUD'],['newspaper_edge','Archive Edge','HUD'],
  ['danger_border','Alert Border','HUD'],['gold_frame','Gold Frame','HUD'],['neon_border','Neon Frame','HUD'],['comic_panel','Comic Ink','HUD'],
  ['glass_frost','Frost Edge','HUD'],['target_lock','Target Lock','HUD'],
  ['rain_heavy','Heavy Rain','Weather'],['rain_soft','Soft Rain','Weather'],['bokeh_gold','Gold Bokeh','Weather'],['bokeh_cyan','Cyan Bokeh','Weather'],
  ['fireflies','Fireflies','Weather'],['confetti','Confetti','Weather'],['sparks_fly','Hot Sparks','Weather'],['smoke_haze','Smoke Haze','Weather'],
  ['fog_low','Low Fog','Weather'],['matrix_rain','Code Rain','Weather'],['starfield','Starfield','Weather'],['heart_float','Float Hearts','Weather'],
  ['cash_rain','Cash Rain','Weather'],['bubbles','Bubbles','Weather'],['lens_flares','Lens Flare','Weather'],
  ['earthquake','Earthquake','Motion'],['jolt_x','Jolt Horiz','Motion'],['jolt_y','Jolt Vert','Motion'],['tilt_snap','Tilt Snap','Motion'],
  ['breathe','Breathe','Motion'],['heartbeat_z','Heart Pulse','Motion'],['turbulence','Turbulence','Motion'],['whip_shake','Whip Shake','Motion'],
  ['rgb_wave','RGB Wave','Glitch'],['prism_shift','Prism Edge','Glitch'],['halftone','Halftone','Glitch'],['night_vision','Night Vision','Glitch'],
  ['thermal_cam','Thermal Cam','Glitch'],['solarize','Solarize','Glitch']
];
FX_PACK2.forEach(([id,lbl,cat])=>{if(!FX_DEFS.some(x=>x[0]===id)){FX_DEFS.push([id,lbl,cat,'#1a1a22']);VFX_TYPES.push(id);}});
function extraElemFX(r,tp,lt,vp,iv,S){
  if(tp==='earthquake'){const k=iv*1.6*S;r.dx+=Math.sin(lt*97)*k;r.dy+=Math.cos(lt*113)*k;r.rot+=Math.sin(lt*61)*iv*.06;}
  else if(tp==='jolt_x'){r.dx+=Math.sin(lt*55)*iv*1.5*S*(1-vp*.5);}
  else if(tp==='jolt_y'){r.dy+=Math.cos(lt*55)*iv*1.5*S*(1-vp*.5);}
  else if(tp==='tilt_snap'){r.rot+=Math.sin(vp*Math.PI)*(iv*.45);}
  else if(tp==='breathe'){r.ds*=(1+Math.sin(lt*2.2)*(iv*.0028));}
  else if(tp==='heartbeat_z'){const b=Math.pow(Math.max(0,Math.sin(lt*4.8)),6);r.ds*=(1+b*(iv*.007));}
  else if(tp==='turbulence'){r.dx+=Math.sin(lt*7.3)*iv*.8*S;r.dy+=Math.cos(lt*9.1)*iv*.8*S;r.rot+=Math.sin(lt*4.7)*iv*.08;}
  else if(tp==='whip_shake'){r.dx+=Math.sin(vp*Math.PI*3)*iv*2.2*S*(1-vp);}
  else if(tp==='night_vision'){r.tintA=.6;r.tintC='#2EE66B';r.scanOn=true;r.needsBuf=true;}
  else if(tp==='thermal_cam'){r.tintA=.65;r.tintC='#FF5E00';r.needsBuf=true;}
  else if(tp==='rgb_wave'||tp==='prism_shift'){r.chromaA=iv*.65;r.needsBuf=true;}
  else if(tp==='solarize'){r.inv=vp<.5;r.fade=.4;}
  else if(FX_GRADES[tp]){r.tintA=FX_GRADES[tp][3]*.6;r.tintC=FX_GRADES[tp][1];r.needsBuf=true;}
}
function runExtraFXPass(c2,W,H,S,list,lt,wantScope,opts){
  (list||[]).forEach(vx=>{
    if(vx.disabled||isHidden('fx_'+(vx.lane||0)))return;
    const sc=vx.scope==='frame'?'frame':'shot';if(sc!==wantScope)return;
    if(lt<vx.off||lt>vx.off+(vx.dur||.45))return;
    drawExtraFX(c2,W,H,S,vx.type,lt-vx.off,clamp((lt-vx.off)/Math.max(.05,vx.dur||.45)),vx.intensity??28,vx.color||'#FFD400',opts);
  });
}
function drawExtraFX(c2,W,H,S,tp,lt,vp,iv,col,opts){
  const a=clamp((iv||28)/60,.15,1);
  c2.save();
  if(FX_GRADES[tp]){
    const [c1,c2c,op,ga]=FX_GRADES[tp];
    c2.globalCompositeOperation=op;c2.globalAlpha=ga*a;
    const g=c2.createLinearGradient(0,0,W,H);g.addColorStop(0,c1);g.addColorStop(1,c2c);
    c2.fillStyle=g;c2.fillRect(0,0,W,H);
  }else if(tp==='rec_cam'){
    const pad=Math.max(8,26*S),ln=Math.max(14,48*S);c2.strokeStyle='#fff';c2.lineWidth=Math.max(1.5,4*S);
    [[pad,pad,1,1],[W-pad,pad,-1,1],[pad,H-pad,1,-1],[W-pad,H-pad,-1,-1]].forEach(([x,y,dx,dy])=>{c2.beginPath();c2.moveTo(x+dx*ln,y);c2.lineTo(x,y);c2.lineTo(x,y+dy*ln);c2.stroke();});
    if(Math.floor(lt*2)%2===0){c2.fillStyle='#FF3B4E';c2.beginPath();c2.arc(pad+14*S,pad+16*S,Math.max(4,10*S),0,Math.PI*2);c2.fill();}
    c2.fillStyle='#fff';c2.font='900 '+Math.max(10,Math.round(24*S))+'px monospace';c2.fillText('REC  '+fmtTC(lt),pad+30*S,pad+23*S);
  }else if(tp==='cctv_hud'){
    c2.fillStyle='rgba(0,0,0,.18)';for(let y=0;y<H;y+=Math.max(3,6*S))c2.fillRect(0,y,W,Math.max(1,2*S));
    c2.strokeStyle='rgba(255,255,255,.55)';c2.lineWidth=Math.max(1,3*S);c2.strokeRect(10*S,10*S,W-20*S,H-20*S);
    c2.fillStyle='#2EE66B';c2.font='700 '+Math.max(9,Math.round(20*S))+'px monospace';c2.fillText('CAM-02  LIVE',18*S,30*S);c2.fillText('2026-12-28',18*S,H-16*S);
  }else if(tp==='viewfinder'){
    c2.strokeStyle='rgba(255,255,255,.65)';c2.lineWidth=Math.max(1,2.5*S);
    c2.beginPath();c2.moveTo(W/2-24*S,H/2);c2.lineTo(W/2+24*S,H/2);c2.moveTo(W/2,H/2-24*S);c2.lineTo(W/2,H/2+24*S);c2.stroke();
    c2.strokeRect(W*.18,H*.18,W*.64,H*.64);
  }else if(tp==='film_strip'){
    const bw=Math.max(12,48*S);c2.fillStyle='#09090c';c2.fillRect(0,0,bw,H);c2.fillRect(W-bw,0,bw,H);
    c2.fillStyle='#e5e5e5';const sh=Math.max(8,36*S),gap=Math.max(6,24*S);for(let y=6*S;y<H;y+=sh+gap){c2.fillRect(bw*.25,y,bw*.5,sh);c2.fillRect(W-bw*.75,y,bw*.5,sh);}
  }else if(tp==='polaroid_fr'){
    const p=Math.max(6,36*S);c2.fillStyle='#F5F2EA';c2.fillRect(0,0,W,p);c2.fillRect(0,0,p,H);c2.fillRect(W-p,0,p,H);c2.fillRect(0,H-p*2.6,W,p*2.6);
  }else if(tp==='cinema_239'){
    const bh=H*.16;c2.fillStyle='#000';c2.fillRect(0,0,W,bh);c2.fillRect(0,H-bh,W,bh);
  }else if(tp==='split_diopter'){
    const g1=c2.createLinearGradient(0,0,0,H*.28);g1.addColorStop(0,'rgba(0,0,0,.65)');g1.addColorStop(1,'rgba(0,0,0,0)');c2.fillStyle=g1;c2.fillRect(0,0,W,H*.28);
    const g2=c2.createLinearGradient(0,H*.72,0,H);g2.addColorStop(0,'rgba(0,0,0,0)');g2.addColorStop(1,'rgba(0,0,0,.65)');c2.fillStyle=g2;c2.fillRect(0,H*.72,W,H*.28);
  }else if(tp==='newspaper_edge'){
    c2.strokeStyle='#e8dcc0';c2.lineWidth=Math.max(6,28*S);c2.strokeRect(0,0,W,H);
  }else if(tp==='danger_border'){
    c2.strokeStyle='rgba(255,59,78,'+(.45+.5*Math.abs(Math.sin(lt*7)))+')';c2.lineWidth=Math.max(6,28*S);c2.strokeRect(0,0,W,H);
  }else if(tp==='gold_frame'){
    c2.strokeStyle='#FFD400';c2.lineWidth=Math.max(4,16*S);c2.strokeRect(6*S,6*S,W-12*S,H-12*S);
  }else if(tp==='neon_border'){
    c2.shadowColor='#00cae0';c2.shadowBlur=Math.max(8,24*S);c2.strokeStyle='#00cae0';c2.lineWidth=Math.max(3,10*S);c2.strokeRect(8*S,8*S,W-16*S,H-16*S);
  }else if(tp==='comic_panel'){
    c2.strokeStyle='#000';c2.lineWidth=Math.max(6,26*S);c2.strokeRect(0,0,W,H);c2.strokeStyle='#F5F2EA';c2.lineWidth=Math.max(2,6*S);c2.strokeRect(12*S,12*S,W-24*S,H-24*S);
  }else if(tp==='glass_frost'){
    const g=c2.createRadialGradient(W/2,H/2,Math.max(10,Math.min(W,H)*.25),W/2,H/2,Math.max(W,H)*.65);g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(1,'rgba(220,240,255,.55)');c2.fillStyle=g;c2.fillRect(0,0,W,H);
  }else if(tp==='target_lock'){
    const r=Math.min(W,H)*.24;c2.strokeStyle='#FF3B4E';c2.lineWidth=Math.max(2,5*S);c2.beginPath();c2.arc(W/2,H/2,r,0,Math.PI*2);c2.stroke();
    c2.beginPath();c2.moveTo(W/2-r*1.3,H/2);c2.lineTo(W/2-r*.7,H/2);c2.moveTo(W/2+r*.7,H/2);c2.lineTo(W/2+r*1.3,H/2);c2.moveTo(W/2,H/2-r*1.3);c2.lineTo(W/2,H/2-r*.7);c2.moveTo(W/2,H/2+r*.7);c2.lineTo(W/2,H/2+r*1.3);c2.stroke();
  }else if(tp==='rain_heavy'||tp==='rain_soft'){
    const n=tp==='rain_heavy'?44:20;c2.strokeStyle='rgba(200,230,255,'+(tp==='rain_heavy'?.55:.36)+')';c2.lineWidth=Math.max(1,2*S);
    for(let i=0;i<n;i++){const x=((Math.abs(Math.sin(i*37.1))*W)+lt*90*S)%W,y=((Math.abs(Math.cos(i*23.9))*H)+lt*(tp==='rain_heavy'?520:280)*S)%H;c2.beginPath();c2.moveTo(x,y);c2.lineTo(x-5*S,y+Math.max(8,26*S));c2.stroke();}
  }else if(tp==='bokeh_gold'||tp==='bokeh_cyan'){
    c2.globalCompositeOperation='screen';const rgb=tp==='bokeh_gold'?'255,212,90':'0,210,235';
    for(let i=0;i<14;i++){const x=Math.abs(Math.sin(i*19.3+lt*.15))*W,y=Math.abs(Math.cos(i*29.7+lt*.1))*H,r=Math.max(6,(20+(i%5)*14)*S);c2.fillStyle='rgba('+rgb+','+(.14+.12*(i%3))+')';c2.beginPath();c2.arc(x,y,r,0,Math.PI*2);c2.fill();}
  }else if(tp==='fireflies'){
    c2.globalCompositeOperation='screen';
    for(let i=0;i<22;i++){const x=(Math.abs(Math.sin(i*41+lt*.4))*W),y=(Math.abs(Math.cos(i*31+lt*.3))*H);c2.fillStyle='rgba(210,255,100,'+(.4+.5*Math.sin(lt*4+i))+')';c2.beginPath();c2.arc(x,y,Math.max(2,4.5*S),0,Math.PI*2);c2.fill();}
  }else if(tp==='confetti'){
    const cs=['#FFD400','#FF3B4E','#2EE66B','#38BDF8','#A855F7','#fff'];
    for(let i=0;i<30;i++){const x=(Math.abs(Math.sin(i*53))*W+Math.sin(lt*2+i)*20*S+W)%W,y=(Math.abs(Math.cos(i*17))*H+lt*140*S)%H;c2.fillStyle=cs[i%6];c2.fillRect(x,y,Math.max(3,10*S),Math.max(2,6*S));}
  }else if(tp==='sparks_fly'){
    c2.globalCompositeOperation='screen';c2.strokeStyle='#ffae33';c2.lineWidth=Math.max(1.5,3*S);
    for(let i=0;i<24;i++){const x=(Math.abs(Math.sin(i*67))*W+Math.sin(lt*3+i)*28*S+W)%W,y=H-((Math.abs(Math.cos(i*43))*H+lt*220*S)%H);c2.beginPath();c2.moveTo(x,y);c2.lineTo(x+3*S,y+Math.max(4,12*S));c2.stroke();}
  }else if(tp==='smoke_haze'||tp==='fog_low'){
    const y0=tp==='fog_low'?H*.52:0,g=c2.createLinearGradient(0,y0,0,H);g.addColorStop(0,'rgba(220,230,240,0)');g.addColorStop(1,'rgba(220,230,240,'+(tp==='fog_low'?.55:.28)+')');c2.fillStyle=g;c2.fillRect(0,y0,W,H-y0);
  }else if(tp==='matrix_rain'){
    c2.fillStyle='rgba(0,255,95,.62)';c2.font='700 '+Math.max(7,Math.round(18*S))+'px monospace';
    for(let i=0;i<18;i++){const x=(W/18)*i+2,y=((lt*160*S+i*47)%H);c2.fillText('10110',x,y);}
  }else if(tp==='starfield'){
    c2.fillStyle='#fff';for(let i=0;i<36;i++){const x=Math.abs(Math.sin(i*71.3))*W,y=Math.abs(Math.cos(i*37.9))*H;c2.globalAlpha=.35+.65*Math.abs(Math.sin(lt*3+i));c2.beginPath();c2.arc(x,y,Math.max(1,2.2*S),0,Math.PI*2);c2.fill();}
  }else if(tp==='heart_float'){
    c2.fillStyle='#FF3B4E';c2.font='900 '+Math.max(10,Math.round(28*S))+'px sans-serif';
    for(let i=0;i<12;i++){const x=Math.abs(Math.sin(i*23))*W,y=H-((Math.abs(Math.cos(i*17))*H+lt*80*S)%H);c2.fillText('\u2665',x,y);}
  }else if(tp==='cash_rain'){
    c2.fillStyle='#2EE66B';for(let i=0;i<16;i++){const x=(Math.abs(Math.sin(i*31))*W+Math.sin(lt*2+i)*18*S+W)%W,y=(Math.abs(Math.cos(i*13))*H+lt*110*S)%H;c2.fillRect(x,y,Math.max(8,26*S),Math.max(4,12*S));c2.strokeStyle='#064e3b';c2.lineWidth=1;c2.strokeRect(x,y,Math.max(8,26*S),Math.max(4,12*S));}
  }else if(tp==='bubbles'){
    c2.strokeStyle='rgba(200,245,255,.7)';c2.lineWidth=Math.max(1,2*S);
    for(let i=0;i<14;i++){const x=Math.abs(Math.sin(i*41))*W,y=H-((Math.abs(Math.cos(i*19))*H+lt*70*S)%H),r=Math.max(3,(8+(i%4)*5)*S);c2.beginPath();c2.arc(x,y,r,0,Math.PI*2);c2.stroke();}
  }else if(tp==='lens_flares'){
    c2.globalCompositeOperation='screen';const lx=W*(.2+.6*Math.abs(Math.sin(lt*.9))),ly=H*.25;
    const g=c2.createRadialGradient(lx,ly,2,lx,ly,Math.max(20,W*.45));g.addColorStop(0,'rgba(255,255,230,.9)');g.addColorStop(.3,'rgba(255,200,120,.4)');g.addColorStop(1,'rgba(0,0,0,0)');c2.fillStyle=g;c2.fillRect(0,0,W,H);
    c2.fillStyle='rgba(100,220,255,.28)';c2.beginPath();c2.arc(W-lx,H-ly,Math.max(8,32*S),0,Math.PI*2);c2.fill();
  }else if(tp==='halftone'){
    c2.fillStyle='rgba(0,0,0,.25)';const st=Math.max(6,16*S);for(let y=0;y<H;y+=st)for(let x=0;x<W;x+=st){c2.beginPath();c2.arc(x,y,st*.22,0,Math.PI*2);c2.fill();}
  }else if(tp==='night_vision'){
    c2.globalCompositeOperation='multiply';c2.fillStyle='#2EE66B';c2.fillRect(0,0,W,H);c2.globalCompositeOperation='source-over';c2.fillStyle='rgba(0,0,0,.2)';for(let y=0;y<H;y+=Math.max(3,5*S))c2.fillRect(0,y,W,1.5*S);
  }else if(tp==='thermal_cam'){
    c2.globalCompositeOperation='hue';const g=c2.createLinearGradient(0,0,W,H);g.addColorStop(0,'#2563eb');g.addColorStop(.5,'#ef4444');g.addColorStop(1,'#facc15');c2.fillStyle=g;c2.fillRect(0,0,W,H);
  }else if(tp==='rgb_wave'||tp==='prism_shift'){
    c2.globalCompositeOperation='screen';const d=Math.max(3,10*S);c2.fillStyle='rgba(255,0,80,.22)';c2.fillRect(-d,0,W,H);c2.fillStyle='rgba(0,235,255,.22)';c2.fillRect(d,0,W,H);
  }else if(tp==='solarize'){
    c2.globalCompositeOperation='difference';c2.fillStyle='rgba(255,255,255,.72)';c2.fillRect(0,0,W,H);
  }
  c2.restore();
}
const TR_PACK2=[
  ['diamondOpen','Diamond In','Shapes'],['diamondClose','Diamond Out','Shapes'],['heartOpen','Heart Open','Shapes'],['starOpen','Star Open','Shapes'],
  ['hexOpen','Hex Open','Shapes'],['boxOpen','Box Open','Shapes'],['boxClose','Box Close','Shapes'],['crossOpen','Cross Wipe','Shapes'],
  ['diagSplit','Diag Split','Shapes'],['circleGrid','Dot Reveal','Shapes'],
  ['doorOpen','Door Open','Doors'],['doorClose','Door Close','Doors'],['barnH','Barn Horiz','Doors'],['barnV','Barn Vert','Doors'],
  ['curtainUp','Curtain Up','Doors'],['slatsDiag','Diag Slats','Doors'],['stripsFast','Fast Strips','Doors'],['waveWipe','Wave Wipe','Doors'],
  ['zigzagWipe','Zigzag','Doors'],['sawtooth','Sawtooth','Doors'],
  ['dipRed','Dip Red','Flashes'],['dipBlue','Dip Blue','Flashes'],['dipGreen','Dip Green','Flashes'],['dipPurple','Dip Purple','Flashes'],
  ['strobeCut','Strobe Cut','Flashes'],['doubleFlash','Double Flash','Flashes'],
  ['whipLeft','Whip Left','Motion'],['whipRight','Whip Right','Motion'],['whipUp','Whip Up','Motion'],['whipDown','Whip Down','Motion'],
  ['zoomFlip','Zoom Flip','Motion'],['tiltPushL','Tilt Push L','Motion'],['tiltPushR','Tilt Push R','Motion'],['tvOff','TV Turn Off','Motion'],
  ['filmRoll','Film Roll','Motion'],['pixelDissolve','Block Wipe','Motion'],['rgbWipe','RGB Wipe','Motion'],['shutterDiag','Diag Shutter','Motion'],
  ['swirlZoom','Swirl Zoom','Motion'],['bounceSlide','Bounce Slide','Motion']
];
TR_PACK2.forEach(([id,lbl,cat])=>{if(!TR_DEFS.some(x=>x[0]===id)){TR_DEFS.push([id,lbl,cat]);TRANS_LIST.push(id);}});