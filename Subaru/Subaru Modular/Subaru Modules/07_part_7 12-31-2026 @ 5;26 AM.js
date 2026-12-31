function getSlotPeaks(k){
  const b=sfxSlotBufs[k];if(!b)return null;
  const key=k+'_'+(sfxMeta.slots?.[k]?.id||'');
  if(!_slotPeakCache[key])_slotPeakCache[key]={peaks:computePeaks(b,160),dur:b.duration};
  return _slotPeakCache[key];
}
function getSlotWaveHtml(k,clipIn,dur,pxS){
  const pk=getSlotPeaks(k);if(!pk)return '';
  const sl=getSlotTrim(k),i0=(sl.inT||0)+(clipIn||0),i1=i0+dur;
  return `<canvas class="tl-wave" data-wslot="${k}" data-in="${i0}" data-out="${i1}" width="${Math.min(800,Math.max(36,Math.round(dur*pxS)))}" height="38"></canvas>`;
}
function duplicateSel(){
  if(!sel.id||sel.kind==='none'||sel.kind==='trans')return;
  pushUndo();
  if(sel.kind==='shot'){const s=getShot(sel.id);if(!s)return;const c=remapShot(s,null),d=s.end-s.start;c.start=+s.end.toFixed(3);c.end=+(c.start+d).toFixed(3);state.shots.push(c);state.shots.sort((a,b)=>a.start-b.start);state.dur=Math.max(state.dur,c.end);selectItem('shot',c.id,c.id,false);}
  else if(sel.kind==='ov'){const s=getShot(sel.shId),o=getOv(sel.shId,sel.id);if(!s||!o)return;const c=clone(o);c.id=uid('ov');c.off=+(o.off+.25).toFixed(2);getActVar(s).overlays.push(c);selectItem('ov',c.id,s.id,false);}
  else if(sel.kind==='fx'){const s=getShot(sel.shId),x=s&&getActVar(s).vfx.find(q=>q.id===sel.id);if(!x)return;const c=clone(x);c.id=uid('vx');c.off=+(x.off+.25).toFixed(2);getActVar(s).vfx.push(c);selectItem('fx',c.id,s.id,false);}
  else if(sel.kind==='sfx'){const s=getShot(sel.shId),x=s&&getActVar(s).sfx.find(q=>q.id===sel.id);if(!x)return;const c=clone(x);c.id=uid('sx');c.off=+(x.off+.25).toFixed(2);getActVar(s).sfx.push(c);selectItem('sfx',c.id,s.id,false);}
  else if(sel.kind==='sub'){const q=state.cues.find(x=>x.id===sel.id);if(!q)return;const c=clone(q),d=q.end-q.start;c.id=uid('sub');c.start=+q.end.toFixed(2);c.end=+(c.start+d).toFixed(2);if(c.words)c.words.forEach(w=>{w.s=+(w.s+d).toFixed(3);w.e=+(w.e+d).toFixed(3);});state.cues.push(c);state.cues.sort((a,b)=>a.start-b.start);state.subCfg.rawSrt=cuesToWordSRT(state.cues);selectItem('sub',c.id,null,false);}
  else if(sel.kind==='vo'||sel.kind==='bgm'){const isV=sel.kind==='vo';if(isV)materializeVoClips();else materializeBgmClips();const arr=isV?state.audioCfg.voClips:state.audioCfg.bgmClips,q=arr.find(x=>x.id===sel.id);if(!q)return;const c=mkAudClip({...q,id:uid(isV?'vo':'bgm'),start:+(q.start+q.dur).toFixed(2)});arr.push(c);selectItem(sel.kind,c.id,null,false);}
  scheduleSave();refreshAll();setStatus('Duplicated '+sel.kind);
}
function nudgeSelLane(visDir){
  const map={ov:{fam:'vfx',d:visDir},fx:{fam:'fx',d:visDir},sfx:{fam:'sfx',d:-visDir},vo:{fam:'vo',d:-visDir},bgm:{fam:'bgm',d:-visDir}};
  const cfg=map[sel.kind];if(!cfg)return;
  let item=null;
  if(sel.kind==='ov')item=getOv(sel.shId,sel.id);
  else if(sel.kind==='fx')item=getActVar(getShot(sel.shId))?.vfx.find(x=>x.id===sel.id);
  else if(sel.kind==='sfx')item=getActVar(getShot(sel.shId))?.sfx.find(x=>x.id===sel.id);
  else if(sel.kind==='vo'){materializeVoClips();item=state.audioCfg.voClips.find(x=>x.id===sel.id);}
  else if(sel.kind==='bgm'){materializeBgmClips();item=state.audioCfg.bgmClips.find(x=>x.id===sel.id);}
  if(!item)return;
  const nl=(item.lane||0)+cfg.d;if(nl<0)return;
  pushUndo();item.lane=nl;
  if(cfg.fam==='vfx')state.tracks.vfxCount=Math.max(getAllVfxCount(),nl+1);
  else if(cfg.fam==='fx')state.tracks.fxCount=Math.max(getAllFxCount(),nl+1);
  else if(cfg.fam==='sfx')state.tracks.sfxCount=Math.max(getAllSfxCount(),nl+1);
  else if(cfg.fam==='vo')state.tracks.voCount=Math.max(getAllVoCount(),nl+1);
  else if(cfg.fam==='bgm')state.tracks.bgmCount=Math.max(getAllBgmCount(),nl+1);
  scheduleSave();renderTimeline();renderInsp();reqRender();setStatus('Moved to '+cfg.fam.toUpperCase()+' '+(nl+1));
}
function openClipMenu(cx,cy,kind,id,shId){
  const old=document.getElementById('clipCtxMenu');if(old)old.remove();
  const m=document.createElement('div');m.id='clipCtxMenu';m.className='trk-pop';
  m.style.left=Math.min(window.innerWidth-190,Math.max(8,cx))+'px';
  m.style.top=Math.min(window.innerHeight-210,Math.max(8,cy))+'px';
  const canMove=['ov','fx','sfx','vo','bgm'].includes(kind);
  m.innerHTML=`<button data-cm="split">Split at Playhead (B)</button><button data-cm="dup">Duplicate (Ctrl+D)</button><button data-cm="copy">Copy (Ctrl+C)</button>${['ov','sub','shot'].includes(kind)?'<button data-cm="cpfx">Copy FX Stack</button><button data-cm="pafx">Paste FX Stack</button>':''}${kind==='shot'?'<button data-cm="moment">Clone Whole Moment</button><button data-cm="combo">Save Combo Preset</button>':''}${canMove?'<button data-cm="up">Move Track Up (Alt+Up)</button><button data-cm="dn">Move Track Down (Alt+Down)</button>':''}<button data-cm="dis">Disable / Enable (V)</button><div class="ct-row">${[['','Clear','#333'],['#FF3B4E','Red','#FF3B4E'],['#FFD400','Yellow','#FFD400'],['#2EE66B','Green','#2EE66B'],['#38BDF8','Blue','#38BDF8'],['#A855F7','Purple','#A855F7']].map(([c,l,bg])=>`<button class="ct-dot" style="background:${bg}" title="Tag: ${l}" data-ct="${c}"></button>`).join('')}</div><button data-cm="del" style="color:#ff8f9b">Delete (Del)</button>`;
  m.querySelectorAll('[data-ct]').forEach(b=>b.onclick=()=>{setClipTagCol(kind,id,shId,b.dataset.ct);m.remove();});
  m.querySelectorAll('[data-cm]').forEach(b=>b.onclick=()=>{
    const a=b.dataset.cm;m.remove();
    if(a==='split')splitAtPlayhead(false);
    else if(a==='dup')duplicateSel();
    else if(a==='copy')copySel();
    else if(a==='cpfx')copyFXStack(kind,id,shId);
    else if(a==='pafx')pasteFXStack(kind,id,shId);
    else if(a==='moment')cloneWholeMoment(id);
    else if(a==='combo')saveShotCombo(id);
    else if(a==='up')nudgeSelLane(1);
    else if(a==='dn')nudgeSelLane(-1);
    else if(a==='dis')toggleDisableSel();
    else if(a==='del')deleteSelected();
  });
  document.body.appendChild(m);
  setTimeout(()=>{const cl=e=>{if(!m.contains(e.target)){m.remove();document.removeEventListener('pointerdown',cl);}};document.addEventListener('pointerdown',cl);},0);
}
const STORAGE_LIB_META='pagetwo_studio_v6_lib_meta';
let libMeta={mediaFavs:[],textFavs:[],textRec:[],vfxFavs:[],vfxRec:[],fxRec:[],trRec:[]};
try{const lm=JSON.parse(lsGet(STORAGE_LIB_META)||'null');if(lm)libMeta=Object.assign(libMeta,lm);}catch{}
let _hoverFX=null,mediaUI={q:'',f:'all'},txtUI={cat:'All',q:''},gfxUI={cat:'All',q:''};
const TXT_DEFS=[
  ['pill','Pill Tag','Tags'],['lower_third','Lower Third','Titles'],['text','Big Title','Titles'],
  ['headline_card','Headline','Cards'],['quote_card','Quote Card','Cards'],['stamp','Red Stamp','Tags'],
  ['redacted_card','Redacted','Cards'],['counter_pill','Counter','Tags'],['bullet_list','Bullet List','Cards'],
  ['timeline_steps','Steps','Cards']
];
const GFX_DEFS=[
  ['image','+Image PiP','Media'],['split_compare','Split VS','Media'],['arrow','Arrow','Marks'],
  ['circle_mark','Circle','Marks'],['highlighter','Highlighter','Marks'],['stat_card','Stat Card','Charts'],
  ['bar_compare','Bars','Charts'],['donut_card','Donut','Charts'],['line_card','Line Graph','Charts'],
  ['milestones','Milestones','Charts']
];
function saveLibMeta(){lsSet(STORAGE_LIB_META,JSON.stringify(libMeta));}
function libToggleFav(bucket,id){const a=libMeta[bucket]||(libMeta[bucket]=[]),i=a.indexOf(id);if(i>=0)a.splice(i,1);else a.unshift(id);saveLibMeta();if(activeLibTab==='media')mediaRenderOnly();else if(activeLibTab==='text')txtRenderOnly();else if(activeLibTab==='graphics')gfxRenderOnly();}
function libTrackRec(bucket,id){const a=libMeta[bucket]||(libMeta[bucket]=[]);libMeta[bucket]=[id,...a.filter(x=>x!==id)].slice(0,12);saveLibMeta();}
function deleteUnusedMedia(){
  const used=new Set();
  const a=state.audioCfg;if(a.voAssetId)used.add(a.voAssetId);if(a.bgmAssetId)used.add(a.bgmAssetId);
  (a.voClips||[]).forEach(c=>used.add(c.assetId));(a.bgmClips||[]).forEach(c=>used.add(c.assetId));
  state.shots.forEach(s=>Object.values(s.variants).forEach(v=>{if(v.bg.assetId)used.add(v.bg.assetId);v.overlays.forEach(o=>{if(o.assetId)used.add(o.assetId);if(o.assetId2)used.add(o.assetId2);});v.sfx.forEach(x=>{if(x.assetId)used.add(x.assetId);});}));
  const unused=Object.keys(mediaPool).filter(id=>!used.has(id));
  if(!unused.length){setStatus('No unused media.');return;}
  if(!confirm('Delete '+unused.length+' unused file(s) from the Media Pool?'))return;
  unused.forEach(delPoolItem);setStatus('Cleaned '+unused.length+' unused file(s)!');
}
function mediaRenderOnly(){
  const mg=$('mediaPoolGrid'),sl=$('mediaShotsList'),cnt=$('medCnt');
  if(!mg||!sl)return;
  let vis=Object.values(mediaPool).filter(m=>m.kind!=='audio');
  if(mediaUI.f==='img')vis=vis.filter(m=>m.kind==='image');
  else if(mediaUI.f==='vid')vis=vis.filter(m=>m.kind==='video');
  else if(mediaUI.f==='fav')vis=vis.filter(m=>libMeta.mediaFavs.includes(m.id));
  const q=(mediaUI.q||'').trim().toLowerCase();
  if(q)vis=vis.filter(m=>m.name.toLowerCase().includes(q));
  if(cnt)cnt.textContent=vis.length;
  mg.innerHTML=vis.map(m=>{const fv=libMeta.mediaFavs.includes(m.id);const _uc=mediaUseCount(m.id),_lw=m.kind==='image'&&((m.el?.naturalWidth||999)<600);return `<div class="tile" draggable="true" data-da="as:${m.id}" ondblclick="assignShotMedia(activeShotId,'${m.id}')" title="${esc(m.name)} (double-click to assign)"><div class="tile-vis">${_lw?'<span class="med-bdg low">LOW</span>':(_uc?`<span class="med-bdg">${_uc}x</span>`:'')}${m.kind==='image'?`<img src="${m.url}"/>`:`<video src="${m.url}#t=0.1" muted preload="metadata"></video>`}</div><button class="tile-add" onclick="event.stopPropagation();assignShotMedia(activeShotId,'${m.id}')">+</button><button class="tile-del" style="right:23px;opacity:${fv?1:.6};color:${fv?'var(--gold)':'#ddd'}" onclick="event.stopPropagation();libToggleFav('mediaFavs','${m.id}')">${fv?'&#x2605;':'&#x2606;'}</button><button class="tile-del" onclick="event.stopPropagation();delPoolItem('${m.id}')">&times;</button><div class="tile-lbl">${esc(m.name)}</div></div>`;}).join('')||'<p class="note">No matching files.</p>';
  let shs=state.shots.slice();
  if(mediaUI.f==='miss')shs=shs.filter(s=>!getActVar(s).bg.assetId);
  if(mediaUI.f==='chk'){renderMissingChecklist(mg,sl,q);return;}
  if(q)shs=shs.filter(s=>(s.name+' '+(s.expectedFile||'')).toLowerCase().includes(q));
  sl.innerHTML=shs.map(s=>{const vr=getActVar(s),m=vr.bg.assetId&&mediaPool[vr.bg.assetId];const bgH=m?(m.kind==='image'?`<img class="sh-bg" src="${m.url}"/>`:`<video class="sh-bg" src="${m.url}#t=0.1" muted preload="metadata"></video>`)+'<div class="sh-bg-scrim"></div>':'';const thH=m?`<div class="sh-thumb">${m.kind==='image'?`<img src="${m.url}"/>`:`<video src="${m.url}#t=0.1" muted preload="metadata"></video>`}</div>`:'<div class="sh-thumb no">--</div>';return `<div class="card-list-row ${m?'sh-row-ok':'sh-row-no'}" data-drop-sh="${s.id}" title="${m?esc(m.name):'Drop an image or video onto this shot'}">${bgH}<div class="sh-fg" style="display:flex;align-items:center;flex-wrap:nowrap;flex:1;min-width:0;cursor:pointer;gap:7px" onclick="goTo(${s.start+.1},'shot','${s.id}')">${thH}<div style="flex:1;min-width:0"><div style="display:flex;align-items:center;min-width:0"><span class="sh-pill ${m?'ok':'no'}">${m?'OK':'EMPTY'}</span><b style="font-size:.8rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(s.name)}</b></div><div class="mut" style="font-size:.69rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:${m?'#9ef7be':'var(--mut)'}">${s.start.toFixed(1)}-${s.end.toFixed(1)}s [${s.active}]${m?' &middot; '+esc(m.name):''}</div></div></div><button class="btn-xs sh-fg" onclick="window._htmlTgt='${s.id}';$('htmlShotInp').click()">HTML</button><button class="btn-xs btn-acc sh-fg" onclick="window._visTgt={kind:'shot',shId:'${s.id}'};$('slotVisInp').click()">Up</button></div>`;}).join('')||'<p class="note">No matching shots.</p>';
  mg.querySelectorAll('[data-da]').forEach(el=>{el.ondragstart=e=>e.dataTransfer.setData('text/plain',el.dataset.da);});
  sl.querySelectorAll('[data-drop-sh]').forEach(el=>{el.ondragover=e=>{e.preventDefault();el.classList.add('over');};el.ondragleave=()=>el.classList.remove('over');el.ondrop=async e=>{e.preventDefault();el.classList.remove('over');const f=e.dataTransfer?.files;if(f?.length){const hf=Array.from(f).find(x=>/\.html?$/i.test(x.name));if(hf){await importShotHTMLFile(hf,el.dataset.dropSh);return;}const b=new Set(Object.keys(mediaPool));await addFiles(f);const n=Object.keys(mediaPool).find(k=>!b.has(k)&&mediaPool[k].kind!=='audio');if(n)assignShotMedia(el.dataset.dropSh,n);return;}const tx=e.dataTransfer?.getData('text/plain')||'';if(tx.startsWith('as:'))assignShotMedia(el.dataset.dropSh,tx.slice(3));};});
}
function txtRenderOnly(){
  const g=$('txtGrid');if(!g)return;
  let arr=TXT_DEFS.slice();
  if(txtUI.cat==='\u2605 Favs')arr=arr.filter(x=>libMeta.textFavs.includes(x[0]));
  else if(txtUI.cat==='Recent')arr=(libMeta.textRec||[]).map(k=>TXT_DEFS.find(x=>x[0]===k)).filter(Boolean);
  else if(txtUI.cat!=='All')arr=arr.filter(x=>x[2]===txtUI.cat);
  const q=(txtUI.q||'').trim().toLowerCase();if(q)arr=arr.filter(x=>(x[0]+' '+x[1]+' '+x[2]).toLowerCase().includes(q));
  g.innerHTML=arr.map(([tp,l])=>{const fv=libMeta.textFavs.includes(tp);return `<div class="tile" draggable="true" data-da="ov:${tp}" onpointerenter="startTileOVPrev(this,'${tp}')" onpointerleave="stopTilePrev(this)" onclick="libTrackRec('textRec','${tp}');addOvAt('${tp}',currentT)"><div class="fx-prev"><canvas class="ov-prev-cv" data-ovtp="${tp}" width="200" height="120"></canvas></div><button class="tile-del" style="opacity:${fv?1:.6};color:${fv?'var(--gold)':'#ddd'}" onclick="event.stopPropagation();libToggleFav('textFavs','${tp}')">${fv?'&#x2605;':'&#x2606;'}</button><div class="tile-lbl">${l}</div></div>`;}).join('')||'<p class="note">No matching templates.</p>';
  g.querySelectorAll('[data-da]').forEach(el=>{el.ondragstart=e=>e.dataTransfer.setData('text/plain',el.dataset.da);});
  paintOvTiles(g);
}
function gfxRenderOnly(){
  const g=$('gfxGrid');if(!g)return;
  if(gfxUI.cat==='Combos'){renderCombosGrid(g);return;}
  let all=GFX_DEFS.slice();if(splitPluginParts().length)all.push(['custom_plugin','Plugin FX','Marks']);
  let arr=all.slice();
  if(gfxUI.cat==='\u2605 Favs')arr=arr.filter(x=>libMeta.vfxFavs.includes(x[0]));
  else if(gfxUI.cat==='Recent')arr=(libMeta.vfxRec||[]).map(k=>all.find(x=>x[0]===k)).filter(Boolean);
  else if(gfxUI.cat!=='All')arr=arr.filter(x=>x[2]===gfxUI.cat);
  const q=(gfxUI.q||'').trim().toLowerCase();if(q)arr=arr.filter(x=>(x[0]+' '+x[1]+' '+x[2]).toLowerCase().includes(q));
  g.innerHTML=arr.map(([tp,l])=>{const fv=libMeta.vfxFavs.includes(tp);return `<div class="tile" draggable="true" data-da="ov:${tp}" onpointerenter="startTileOVPrev(this,'${tp}')" onpointerleave="stopTilePrev(this)" onclick="libTrackRec('vfxRec','${tp}');addOvAt('${tp}',currentT)"><div class="fx-prev"><canvas class="ov-prev-cv" data-ovtp="${tp}" width="200" height="120"></canvas></div><button class="tile-del" style="opacity:${fv?1:.6};color:${fv?'var(--gold)':'#ddd'}" onclick="event.stopPropagation();libToggleFav('vfxFavs','${tp}')">${fv?'&#x2605;':'&#x2606;'}</button><div class="tile-lbl">${l}</div></div>`;}).join('')||'<p class="note">No matching VFX.</p>';
  g.querySelectorAll('[data-da]').forEach(el=>{el.ondragstart=e=>e.dataTransfer.setData('text/plain',el.dataset.da);});
  paintOvTiles(g);
}
let _shuttleR=1,_selBox=null,_selWord=null;
function drawSelHandles(c2,scale){
  _selBox=null;
  if(sel.kind!=='ov'||!sel.id)return;
  const h=hitBoxes.find(x=>x.kind==='ov'&&x.id===sel.id);if(!h)return;
  const x=h.x*scale,y=h.y*scale,w=h.w*scale,hh=h.h*scale,cx=x+w/2,cy=y+hh/2,hs=Math.max(8,14*scale);
  _selBox={id:h.id,shId:h.shotId,x:h.x,y:h.y,w:h.w,h:h.h,cx:h.x+h.w/2,cy:h.y+h.h/2,rx:h.x+h.w/2,ry:h.y-42};
  c2.save();
  c2.strokeStyle='#00cae0';c2.lineWidth=Math.max(1.5,3*scale);c2.strokeRect(x,y,w,hh);
  const pts=[[x,y],[x+w,y],[x,y+hh],[x+w,y+hh]];
  c2.fillStyle='#FFFFFF';pts.forEach(([px,py])=>{c2.fillRect(px-hs/2,py-hs/2,hs,hs);c2.strokeRect(px-hs/2,py-hs/2,hs,hs);});
  const ry=Math.max(14,y-42*scale);
  c2.beginPath();c2.moveTo(cx,y);c2.lineTo(cx,ry);c2.stroke();
  c2.beginPath();c2.arc(cx,ry,hs*.55,0,Math.PI*2);c2.fillStyle='#00cae0';c2.fill();c2.strokeStyle='#fff';c2.stroke();
  const o=getOv(h.shotId,h.id);
  if(o&&(dragCanvas?.kind==='ov_scale'||dragCanvas?.kind==='ov_rot')){
    const lbl=dragCanvas.kind==='ov_scale'?Math.round((o.scale||1)*100)+'%':(o.rot||0)+' deg';
    c2.font=`800 ${Math.max(12,Math.round(22*scale))}px ${fontCSS('montserrat')}`;
    const lw=c2.measureText(lbl).width+16*scale,lh=Math.max(20,28*scale);
    c2.fillStyle='#00cae0';rrect(c2,cx-lw/2,y+hh+10*scale,lw,lh,6*scale);c2.fill();
    c2.fillStyle='#06171a';c2.textAlign='center';c2.textBaseline='middle';c2.fillText(lbl,cx,y+hh+10*scale+lh/2+1);
  }
  c2.restore();
}
function pickHandle(px,py){
  if(!_selBox)return null;const b=_selBox,o=getOv(b.shId,b.id);if(!o)return null;
  if(Math.hypot(px-b.rx,py-Math.max(20,b.ry))<34)return{kind:'ov_rot',id:b.id,shId:b.shId,cx:b.cx,cy:b.cy,r0:o.rot||0,a0:Math.atan2(py-b.cy,px-b.cx)*180/Math.PI};
  const corners=[[b.x,b.y],[b.x+b.w,b.y],[b.x,b.y+b.h],[b.x+b.w,b.y+b.h]];
  if(corners.some(([cx,cy])=>Math.hypot(px-cx,py-cy)<34))return{kind:'ov_scale',id:b.id,shId:b.shId,cx:b.cx,cy:b.cy,sc0:o.scale||1,d0:Math.max(12,Math.hypot(px-b.cx,py-b.cy))};
  return null;
}
function shiftGroup(gId,dt,skipId){
  state.shots.forEach(s=>{
    if(s.id!==skipId&&s.grp===gId){s.start=+Math.max(0,s.start+dt).toFixed(3);s.end=+Math.max(s.start+.2,s.end+dt).toFixed(3);}
    Object.values(s.variants).forEach(v=>v.overlays.forEach(o=>{if(o.id!==skipId&&o.grp===gId)o.off=+Math.max(0,o.off+dt).toFixed(3);}));
  });
  state.cues.forEach(c=>{if(c.id!==skipId&&c.grp===gId){c.start=+Math.max(0,c.start+dt).toFixed(3);c.end=+Math.max(c.start+.1,c.end+dt).toFixed(3);if(Array.isArray(c.words))c.words.forEach(w=>{w.s=+Math.max(0,w.s+dt).toFixed(3);w.e=+Math.max(w.s+.04,w.e+dt).toFixed(3);});}});
  state.shots.sort((a,b)=>a.start-b.start);state.cues.sort((a,b)=>a.start-b.start);
}
function renderWordStrip(c){
  if(!Array.isArray(c.words)||!c.words.length)return '';
  const sw=_selWord&&_selWord.cid===c.id?_selWord.wi:-1;
  const chips=c.words.map((w,i)=>`<button class="btn-xs ${i===sw?'btn-gold':''}" style="padding:3px 6px;font-size:.7rem" onclick="_selWord={cid:'${c.id}',wi:${i}};goTo(${(w.s+.01).toFixed(3)},'sub','${c.id}')">${esc(w.w)} <span style="opacity:.65">${w.s.toFixed(2)}</span></button>`).join('');
  const nud=sw>=0&&c.words[sw]?`<div class="row" style="gap:3px;flex-wrap:wrap;margin-top:3px"><span class="mut" style="font-size:.68rem">"${esc(c.words[sw].w)}":</span><button class="btn-xs" onclick="nudgeWordTime('${c.id}',${sw},'s',-0.05)">S-</button><button class="btn-xs" onclick="nudgeWordTime('${c.id}',${sw},'s',0.05)">S+</button><button class="btn-xs" onclick="nudgeWordTime('${c.id}',${sw},'e',-0.05)">E-</button><button class="btn-xs" onclick="nudgeWordTime('${c.id}',${sw},'e',0.05)">E+</button><button class="btn-xs" style="background:#FFD400;color:#111" title="Toggle Yellow highlight" onclick="toggleSubWordColor('${c.id}',${sw},'yellowWords')">Y</button><button class="btn-xs" style="background:#FF3B4E;color:#fff" title="Toggle Red highlight" onclick="toggleSubWordColor('${c.id}',${sw},'redWords')">R</button><button class="btn-xs" style="background:#2EE66B;color:#111" title="Toggle Green highlight" onclick="toggleSubWordColor('${c.id}',${sw},'greenWords')">G</button><button class="btn-xs btn-acc" title="Add pop SFX on this word" onclick="addSfxAt('pop',${c.words[sw].s.toFixed(3)})">+SFX</button></div>`:'';
  return `<div class="blk" style="padding:5px;background:#1a1a1f"><div style="display:flex;gap:3px;flex-wrap:wrap;max-height:84px;overflow-y:auto">${chips}</div>${nud}</div>`;
}
function nudgeWordTime(cid,wi,field,delta){
  const c=state.cues.find(x=>x.id===cid);if(!c?.words?.[wi])return;
  pushUndo();const w=c.words[wi];
  if(field==='s'){w.s=+Math.max(0,w.s+delta).toFixed(3);if(wi>0)c.words[wi-1].e=Math.max(c.words[wi-1].s+.03,w.s);if(wi===0)c.start=w.s;}
  else{w.e=+Math.max(w.s+.04,w.e+delta).toFixed(3);if(wi<c.words.length-1)c.words[wi+1].s=Math.min(c.words[wi+1].e-.03,w.e);if(wi===c.words.length-1)c.end=w.e;}
  state.subCfg.rawSrt=cuesToWordSRT(state.cues);scheduleSave();renderTimeline();renderInsp();reqRender();
}
const STORAGE_CAP_PRESETS='pagetwo_studio_v6_cap_presets';
let _micRec=null,_micChunks=[],_micStream=null,_micStartT=0;
function loadPastedPack(){
  const raw=($('pastePackBox')?.value||'').trim();if(!raw){setStatus('Paste HTML or JSON first.');return;}
  try{loadPackText(raw);$('pastePackBox').value='';}catch(e){setStatus('Paste err: '+e.message);alert('Load error:\n'+e.message);}
}
function capSafeZone(){
  pushUndo();
  if(state.h>state.w){state.subCfg.y=66;state.subCfg.maxW=84;}else{state.subCfg.y=82;state.subCfg.maxW=80;}
  scheduleSave();renderLib();reqRender();setStatus('Captions snapped to safe zone!');
}
function getCapPresets(){try{return JSON.parse(lsGet(STORAGE_CAP_PRESETS)||'{}')||{};}catch{return {};}}
function saveCapPreset(){
  const nm=(prompt('Preset name:','My Yellow Pill')||'').trim();if(!nm)return;
  const all=getCapPresets(),s=state.subCfg;
  all[nm]={style:s.style,font:s.font,y:s.y,size:s.size,maxW:s.maxW,stroke:s.stroke,caps:s.caps,autoNums:s.autoNums,kwPop:s.kwPop,accent:s.accent,red:s.red,green:s.green};
  lsSet(STORAGE_CAP_PRESETS,JSON.stringify(all));renderLib();setStatus('Saved preset "'+nm+'"');
}
function applyCapPreset(nm){const p=getCapPresets()[nm];if(!p)return;pushUndo();Object.assign(state.subCfg,p);scheduleSave();renderLib();reqRender();setStatus('Loaded preset "'+nm+'"');}
function capFindReplace(){
  const f=($('capFindInp')?.value||''),r=($('capRepInp')?.value||'');if(!f)return;
  let hits=0;pushUndo();
  const fLow=f.toLowerCase(),sameWords=f.trim().split(/\s+/).length===r.trim().split(/\s+/).length;
  state.cues.forEach(c=>{
    if(!c.text.toLowerCase().includes(fLow))return;
    const _rx=new RegExp(f.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi');c.text=c.text.replace(_rx,r);
    if(sameWords&&Array.isArray(c.words))c.words.forEach(w=>{if(w.w.toLowerCase().includes(fLow))w.w=w.w.replace(_rx,r);});
    hits++;
  });
  state.subCfg.rawSrt=cuesToWordSRT(state.cues);scheduleSave();renderTimeline();renderLib();reqRender();setStatus('Replaced in '+hits+' cue(s)');
}
async function toggleMicRec(){
  if(_micRec){try{_micRec.stop();}catch{}return;}
  if(!navigator.mediaDevices?.getUserMedia){setStatus('Mic not supported in this browser.');return;}
  try{
    _micStream=await navigator.mediaDevices.getUserMedia({audio:true});
    _micChunks=[];_micStartT=+currentT.toFixed(2);
    const rec=new MediaRecorder(_micStream);_micRec=rec;
    rec.ondataavailable=e=>{if(e.data?.size)_micChunks.push(e.data);};
    rec.onstop=async()=>{
      const blob=new Blob(_micChunks,{type:rec.mimeType||'audio/webm'});
      _micStream.getTracks().forEach(tr=>tr.stop());_micStream=null;_micRec=null;
      const nm='mic_vo_'+Math.round(_micStartT)+'s.webm',f=new File([blob],nm,{type:blob.type});
      const before=new Set(Object.keys(mediaPool));await addFiles([f]);
      const nid=Object.keys(mediaPool).find(k=>!before.has(k)&&mediaPool[k].kind==='audio');
      if(nid)assignAudioAt(nid,'vo',_micStartT,0);
      if(activeLibTab==='audio')renderLib();setStatus('Recorded & added '+nm+'!');
    };
    rec.start();if(activeLibTab==='audio')renderLib();setStatus('Recording Mic VO... click Stop when done');
  }catch(e){_micRec=null;setStatus('Mic err: '+e.message);}
}
function pctToDb(p){if(!p||p<=0)return '-inf dB';const db=20*Math.log10(p/100);return (db>0?'+':'')+db.toFixed(1)+' dB';}
function getNormGain(buf,role){
  if(!state.audioCfg?.normOn||!buf)return 1;
  if(buf._rms===undefined){
    const d=buf.getChannelData(0),step=Math.max(1,Math.floor(d.length/24000));let sum=0,n=0;
    for(let i=0;i<d.length;i+=step){const v=d[i];if(Math.abs(v)>.005){sum+=v*v;n++;}}
    buf._rms=n?Math.sqrt(sum/n):0;
  }
  if(buf._rms<.003)return 1;
  const tgt=role==='vo'?.18:role==='bgm'?.055:.14;
  return clamp(tgt/buf._rms,.22,3.2);
}
function syncLimiter(){if(!window._lim)return;_lim.threshold.value=state.audioCfg?.normOn?-1.5:0;_lim.ratio.value=state.audioCfg?.normOn?12:1;}
function toggleNormalize(){
  pushUndo();state.audioCfg.normOn=!state.audioCfg.normOn;syncLimiter();applyGains(currentT);
  if(playing)startAudioAt(currentT);scheduleSave();renderTLTools();renderInsp();
  setStatus(state.audioCfg.normOn?'Normalize ON (balanced + limiter, sliders offset levels)':'Normalize OFF (raw levels)');
}
function showNewTrkBar(rect,side,txt){
  let b=document.getElementById('newTrkHint');
  if(!b){b=document.createElement('div');b.id='newTrkHint';b.className='new-trk-bar';document.body.appendChild(b);}
  b.style.left=rect.left+'px';b.style.width=rect.width+'px';
  b.style.top=(side==='top'?Math.max(4,rect.top-23):rect.bottom+2)+'px';
  b.textContent=txt;
}
function hideNewTrkBar(){const b=document.getElementById('newTrkHint');if(b)b.remove();}
// BOOT
// === .bak23: Video Strips, Special Overlay Trans, Combos & Direct Canvas Crop ===
const _vidThumbCache=new Map(),_vidThumbQueue=[],_vidThumbQueued=new Set();let _vidThumbBusy=false;
function getVidStripHtml(m,sh,vr,pxS){
  const n=Math.min(10,Math.max(1,Math.ceil(((sh.end-sh.start)*pxS)/60)));
  const t0=vr.bg.trim||0,dt=(sh.end-sh.start)*(vr.bg.speed||1),dur=Math.max(.1,m.dur||1);
  const cached=_vidThumbCache.get(m.id);
  if(!cached){queueVidThumbs(m);return `<div class="tl-strip" data-vstrip="${m.id}" data-vt0="${t0}" data-vdt="${dt}" data-vdur="${dur}" data-vn="${n}"></div>`;}
  if(!cached.length)return '';
  let h='';for(let i=0;i<n;i++){const fr=clamp((t0+(dt*(i+.5)/n))/dur,0,.999),ix=Math.min(cached.length-1,Math.floor(fr*cached.length));h+=`<img src="${cached[ix]}"/>`;}
  return `<div class="tl-strip">${h}</div>`;
}
function queueVidThumbs(m){if(!m?.url||_vidThumbCache.has(m.id)||_vidThumbQueued.has(m.id))return;_vidThumbQueued.add(m.id);_vidThumbQueue.push(m);runVidThumbQueue();}
async function runVidThumbQueue(){
  if(_vidThumbBusy)return;_vidThumbBusy=true;
  while(_vidThumbQueue.length){
    const m=_vidThumbQueue.shift();_vidThumbQueued.delete(m.id);
    if(!m?.url||_vidThumbCache.has(m.id))continue;
    const frames=[];
    try{
      const tv=document.createElement('video');tv.muted=true;tv.playsInline=true;tv.preload='auto';tv.src=m.url;
      await new Promise(ok=>{const tm=setTimeout(ok,2500);tv.onloadeddata=tv.onloadedmetadata=tv.onerror=()=>{clearTimeout(tm);ok();};});
      const dur=Math.max(.2,tv.duration||m.dur||1),vw=tv.videoWidth||160,vh=tv.videoHeight||90;
      const cw=96,ch=Math.max(48,Math.round(cw*(vh/vw))),tc=document.createElement('canvas');tc.width=cw;tc.height=ch;const tx=tc.getContext('2d');
      for(const f of [.06,.28,.5,.72,.92]){
        const tgt=clamp(dur*f,0,Math.max(0,dur-.05));
        await new Promise(ok=>{const tm=setTimeout(ok,700);const fn=()=>{clearTimeout(tm);tv.removeEventListener('seeked',fn);ok();};tv.addEventListener('seeked',fn);try{tv.currentTime=tgt;}catch{fn();}});
        tx.drawImage(tv,0,0,cw,ch);frames.push(tc.toDataURL('image/jpeg',.55));
      }
      tv.removeAttribute('src');tv.load();
    }catch{}
    _vidThumbCache.set(m.id,frames);
    if(frames.length)document.querySelectorAll('[data-vstrip="'+m.id+'"]').forEach(el=>{
      const t0=+el.dataset.vt0||0,dt=+el.dataset.vdt||1,dur=Math.max(.1,+el.dataset.vdur||1),n=+el.dataset.vn||1;let h='';
      for(let i=0;i<n;i++){const fr=clamp((t0+(dt*(i+.5)/n))/dur,0,.999),ix=Math.min(frames.length-1,Math.floor(fr*frames.length));h+=`<img src="${frames[ix]}"/>`;}
      el.innerHTML=h;
    });
  }
  _vidThumbBusy=false;
}
const ovBuf=document.createElement('canvas'),ovCtx=ovBuf.getContext('2d');
function drawOvSpecialTrans(c2,W,H,S,ov,shotLT,shotId,opts,kind,u,rotDeg){
  if(ovBuf.width!==W)ovBuf.width=W;if(ovBuf.height!==H)ovBuf.height=H;
  ovCtx.clearRect(0,0,W,H);
  const box={x:0,y:0,w:0,h:0,bw:0,bh:0};
  drawOv(ovCtx,W,H,S,ov,shotLT,shotId,Object.assign({},opts,{hits:false,_noOvTr:true,_box:box}));
  const bW=Math.max(box.w,box.bw,20),bH=Math.max(box.h,box.bh,20);
  const bCx=box.x+box.w/2,bCy=box.y+box.h/2;
  const pad=Math.max(44*S,Math.abs(rotDeg)>.5?(Math.hypot(bW,bH)-Math.min(bW,bH))*.6+44*S:44*S);
  const px=Math.max(0,Math.floor(bCx-bW/2-pad)),py=Math.max(0,Math.floor(bCy-bH/2-pad));
  const pw=Math.min(W-px,Math.ceil(bW+pad*2)),ph=Math.min(H-py,Math.ceil(bH+pad*2));
  if(pw<2||ph<2){if(opts.hits)hitBoxes.push({kind:'ov',id:ov.id,shotId,x:box.x,y:box.y,w:box.w,h:box.h,label:ov.name});return;}
  c2.save();if(ov.blend&&ov.blend!=='normal')c2.globalCompositeOperation=ov.blend;
  if(kind==='pageTurn'){
    const rw=Math.max(1,Math.min(pw,pw*u));
    c2.drawImage(ovBuf,px,py,rw,ph,px,py,rw,ph);
    if(u>.01&&u<.99){
      const fx=px+rw,sw=Math.min(48*S,pw*(1-u));
      const sg=c2.createLinearGradient(fx,py,fx+sw,py);sg.addColorStop(0,'rgba(0,0,0,.55)');sg.addColorStop(1,'rgba(0,0,0,0)');
      c2.fillStyle=sg;c2.fillRect(fx,py,sw,ph);
      const cw=Math.min(24*S,rw);
      const pg=c2.createLinearGradient(fx-cw,py,fx,py);pg.addColorStop(0,'rgba(245,242,234,0)');pg.addColorStop(1,'rgba(245,242,234,.92)');
      c2.fillStyle=pg;c2.fillRect(fx-cw,py,cw,ph);
    }
  }else if(kind==='paperTear'){
    const gap=(1-u)*pw*.55,mx=px+pw/2,steps=10,pts=[];
    for(let k=0;k<=steps;k++)pts.push([mx+((k===0||k===steps)?0:(k%2?10:-10)*S),py+ph*(k/steps)]);
    const dSide=side=>{
      c2.save();c2.beginPath();
      if(side==='L'){c2.moveTo(px-gap,py);pts.forEach(pt=>c2.lineTo(pt[0]-gap,pt[1]));c2.lineTo(px-gap,py+ph);}
      else{c2.moveTo(px+pw+gap,py);pts.forEach(pt=>c2.lineTo(pt[0]+gap,pt[1]));c2.lineTo(px+pw+gap,py+ph);}
      c2.closePath();
      if(u<.94){c2.save();c2.strokeStyle='#F5F2EA';c2.lineWidth=Math.max(3,8*S);c2.globalAlpha=Math.min(1,(1-u)*4);c2.stroke();c2.restore();}
      c2.clip();
      const sx=side==='L'?px:Math.max(0,mx-14*S),sw=side==='L'?Math.min(W-px,pw/2+14*S):Math.min(W-sx,px+pw-sx);
      if(sw>=1&&ph>=1)c2.drawImage(ovBuf,sx,py,sw,ph,sx+(side==='L'?-gap:gap),py,sw,ph);
      c2.restore();
    };
    dSide('L');dSide('R');
  }else if(kind==='shutterBlink'){
    const hh=Math.max(1,(ph/2)*u),cy2=py+ph/2;
    c2.save();c2.beginPath();c2.rect(px,cy2-hh,pw,hh*2);c2.clip();c2.globalAlpha=Math.min(1,u*2.2);
    c2.drawImage(ovBuf,px,py,pw,ph,px,py,pw,ph);c2.restore();
    if(u>.02&&u<.95){const bh=Math.max(2,6*S*(1-u));c2.fillStyle='rgba(255,255,255,.75)';c2.fillRect(px,cy2-hh,pw,bh);c2.fillRect(px,cy2+hh-bh,pw,bh);}
  }else if(kind==='glitchSlices'){
    const n=9,shH=ph/n,amp=Math.min(pw*.34,110*S)*(1-u);
    for(let k=0;k<n;k++){
      const sy=py+k*shH,sh2=Math.min(H-sy,shH+.8);if(sh2<1)continue;
      if(u<.32&&(k+Math.floor(u*20))%4===0)continue;
      const jx=Math.sin(u*41+k*7.3)*amp;
      c2.drawImage(ovBuf,px,sy,pw,sh2,px+jx,sy,pw,sh2);
      if(u<.85&&k%3===0){c2.fillStyle=k%2?'rgba(0,225,255,.26)':'rgba(255,46,77,.26)';c2.fillRect(px+jx,sy,pw,Math.max(2,sh2*.3));}
    }
  }else if(kind==='flipX'){
    const ang=(1-u)*Math.PI*.5,sx=Math.max(.02,Math.cos(ang)),sy=1+Math.sin(ang)*.08;
    c2.translate(px+pw/2,py+ph/2);c2.scale(sx,sy);c2.globalAlpha=.35+.65*Math.cos(ang);
    c2.drawImage(ovBuf,px,py,pw,ph,-pw/2,-ph/2,pw,ph);
    if(Math.sin(ang)>.08){c2.globalCompositeOperation='screen';c2.fillStyle='rgba(255,255,255,'+(Math.sin(ang)*.22)+')';c2.fillRect(-pw/2,-ph/2,pw,ph);}
  }
  c2.restore();
  if(opts.hits)hitBoxes.push({kind:'ov',id:ov.id,shotId,x:box.x,y:box.y,w:box.w,h:box.h,label:ov.name});
}
const STORAGE_COMBOS='pagetwo_studio_v6_combos';
function getCombos(){try{const a=JSON.parse(lsGet(STORAGE_COMBOS)||'[]');return Array.isArray(a)?a:[];}catch{return[];}}
function setCombos(a){if(!lsSet(STORAGE_COMBOS,JSON.stringify(a)))setStatus('Storage full - export combos JSON.');}
function saveShotCombo(shId){
  const sh=getShot(shId)||getShot(activeShotId)||state.shots[0];if(!sh)return;
  const nm=(prompt('Combo preset name:',sh.name+' Combo')||'').trim();if(!nm)return;
  const vr=clone(getActVar(sh));delete vr.bg.assetId;
  const combo={id:uid('cmb'),name:nm,dur:+(Math.max(.5,sh.end-sh.start)).toFixed(2),bg:vr.bg,overlays:vr.overlays||[],vfx:vr.vfx||[],sfx:vr.sfx||[]};
  const all=getCombos();all.unshift(combo);setCombos(all);
  setStatus('Saved combo "'+nm+'"!');
  if(activeLibTab==='graphics'&&gfxUI.cat==='Combos')gfxRenderOnly();
}
function delCombo(id){if(!confirm('Delete this saved combo?'))return;setCombos(getCombos().filter(c=>c.id!==id));if(activeLibTab==='graphics'&&gfxUI.cat==='Combos')gfxRenderOnly();}
function remapComboVar(cb,keepBg){
  const bg=mkBG(clone(cb.bg||{}));if(keepBg)bg.assetId=keepBg;
  const ovs=(cb.overlays||[]).map(o=>{const x=mkOv(clone(o));x.id=uid('ov');if(x.assetId&&!mediaPool[x.assetId])x.assetId=null;if(x.assetId2&&!mediaPool[x.assetId2])x.assetId2=null;return x;});
  const vxs=(cb.vfx||[]).map(v=>{const x=mkVfx(clone(v));x.id=uid('vx');return x;});
  const sxs=(cb.sfx||[]).map(s=>{const x=mkSfx(clone(s));x.id=uid('sx');if(x.source==='custom'&&x.assetId&&!mediaPool[x.assetId])x.assetId=null;return x;});
  return{bg,ovs,vxs,sxs};
}
function insertComboShot(id){
  const cb=getCombos().find(c=>c.id===id);if(!cb)return;
  pushUndo();const st=state.shots.length?Math.max(...state.shots.map(s=>s.end)):0,d=Math.max(.5,+cb.dur||3);
  const rm=remapComboVar(cb,null);
  const sh={id:uid('sh'),name:cb.name,start:+st.toFixed(2),end:+(st+d).toFixed(2),active:'A',disabled:false,grp:null,notes:'From combo: '+cb.name,assetHint:'',expectedFile:'',variants:{A:mkVar('A',rm.bg,rm.ovs,rm.vxs,rm.sxs),B:mkVar('B',{sat:20,bri:72}),C:mkVar('C',{mode:'card',fit:'contain'})}};
  state.shots.push(sh);state.dur=Math.max(state.dur,sh.end);activeShotId=sh.id;selectItem('shot',sh.id,sh.id,false);
  scheduleSave();refreshAll();setStatus('Inserted combo shot: '+cb.name);
}
function applyComboToShot(id){
  const cb=getCombos().find(c=>c.id===id),sh=getShot(activeShotId)||state.shots[0];if(!cb||!sh)return;
  pushUndo();const vr=getActVar(sh),keep={assetId:vr.bg.assetId,trim:vr.bg.trim,speed:vr.bg.speed,vol:vr.bg.vol};
  const rm=remapComboVar(cb,keep.assetId);Object.assign(vr.bg,rm.bg,keep);
  vr.overlays=vr.overlays.concat(rm.ovs);vr.vfx=vr.vfx.concat(rm.vxs);vr.sfx=vr.sfx.concat(rm.sxs);
  scheduleSave();refreshAll();setStatus('Applied combo "'+cb.name+'" to '+sh.name);
}
function exportCombosJSON(){
  const u=URL.createObjectURL(new Blob([JSON.stringify(getCombos(),null,2)],{type:'application/json'})),a=document.createElement('a');
  a.href=u;a.download='pagetwo_combos.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),4000);setStatus('Exported pagetwo_combos.json');
}
function importCombosJSON(){
  const inp=document.createElement('input');inp.type='file';inp.accept='.json,application/json';
  inp.onchange=async()=>{const f=inp.files?.[0];if(!f)return;try{const arr=JSON.parse(await f.text());if(!Array.isArray(arr))throw new Error('Expected JSON array');setCombos([...arr,...getCombos()]);if(activeLibTab==='graphics'&&gfxUI.cat==='Combos')gfxRenderOnly();setStatus('Imported '+arr.length+' combo(s)!');}catch(e){setStatus('Combo JSON err: '+e.message);}};
  inp.click();
}
function renderCombosGrid(g){
  const arr=getCombos(),q=(gfxUI.q||'').trim().toLowerCase(),list=q?arr.filter(c=>c.name.toLowerCase().includes(q)):arr;
  const bar=`<div style="grid-column:1/-1;display:flex;gap:4px;flex-wrap:wrap;margin-bottom:2px"><button class="btn-xs btn-acc" style="flex:1" onclick="saveShotCombo(activeShotId)">+ Save Active Shot</button><button class="btn-xs" onclick="exportCombosJSON()">Export</button><button class="btn-xs" onclick="importCombosJSON()">Import</button></div>`;
  if(!list.length){g.innerHTML=bar+'<p class="note" style="grid-column:1/-1">No saved combos yet. Style any shot with overlays/FX/SFX and click <b>+ Save Active Shot</b>.</p>';return;}
  g.innerHTML=bar+list.map(c=>`<div class="blk" style="grid-column:1/-1;padding:7px;gap:5px"><div class="lr"><b style="font-size:.78rem;color:var(--gold);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(c.name)}</b><button class="btn-xs btn-red" onclick="delCombo('${c.id}')">&times;</button></div><div class="mut" style="font-size:.68rem">${(+c.dur||3).toFixed(1)}s &middot; ${(c.overlays||[]).length} VFX &middot; ${(c.vfx||[]).length} FX &middot; ${(c.sfx||[]).length} SFX</div><div class="row" style="gap:4px"><button class="btn-xs" style="flex:1" onclick="applyComboToShot('${c.id}')">Apply to Shot</button><button class="btn-xs btn-acc" style="flex:1" onclick="insertComboShot('${c.id}')">+ New Shot</button></div></div>`).join('');
}
let _cropMode=false,_cropBox=null;
function updCropBtn(){const b=$('cropToggleBtn');if(b)b.classList.toggle('btn-on',_cropMode);}
function toggleCropMode(force){
  const next=typeof force==='boolean'?force:!_cropMode;
  if(next){
    const ok=sel.kind==='shot'||(sel.kind==='ov'&&getOv(sel.shId||activeShotId,sel.id)?.type==='image');
    if(!ok){setStatus('Select a Shot or Image Overlay to crop.');return;}
    if(playing)stopAll();
  }
  _cropMode=next;updCropBtn();renderInsp();reqRender();
  setStatus(_cropMode?'Crop Mode ON - drag edges/corners, press C or Enter when done.':'Crop Mode OFF');
}
function getCropTarget(){
  const S=Math.min(state.w,state.h)/1080;
  if(sel.kind==='shot'){
    const sh=getShot(sel.id);if(!sh)return null;
    const bg=getActVar(sh).bg,m=bg.assetId&&mediaPool[bg.assetId],el=m?.el;
    if(bg.mode==='card'){
      const cw=state.w*((bg.cardW||88)/100),fw=el?(el.videoWidth||el.naturalWidth||16):16,fh=el?(el.videoHeight||el.naturalHeight||9):9;
      const ch=bg.cardH?state.h*(bg.cardH/100):Math.min(state.h*.56,cw*(fh/fw));
      const lt=clamp(currentT-sh.start,0,Math.max(.1,sh.end-sh.start));
      return{obj:bg,cx:state.w/2+evalKF(bg.panX||0,bg.kfs,'panX',lt)*S,cy:state.h*((bg.cardY??37)/100)+evalKF(bg.panY||0,bg.kfs,'panY',lt)*S,w:cw,h:ch,rot:bg.cardRot||0};
    }
    return{obj:bg,cx:state.w/2,cy:state.h/2,w:state.w,h:state.h,rot:0};
  }
  if(sel.kind==='ov'){
    const sh=getShot(sel.shId||activeShotId),ov=sh&&getOv(sh.id,sel.id);if(!sh||!ov||ov.type!=='image')return null;
    const m=ov.assetId&&mediaPool[ov.assetId],el=m?.el,lt=Math.max(0,currentT-sh.start-ov.off+(ov.tOff||0));
    const nw=el?(el.videoWidth||el.naturalWidth||16):16,nh=el?(el.videoHeight||el.naturalHeight||9):9;
    const oX=evalKF(ov.x,ov.kfs,'x',lt),oY=evalKF(ov.y,ov.kfs,'y',lt),oS=evalKF(ov.scale||1,ov.kfs,'scale',lt),oR=evalKF(ov.rot||0,ov.kfs,'rot',lt);
    const mw=state.w*((ov.w||68)/100),mh=Math.min(state.h*.78,mw*(nh/nw));
    return{obj:ov,cx:state.w*(oX/100),cy:state.h*(oY/100),w:mw*oS,h:mh*oS,rot:oR};
  }
  return null;
}
function drawCropOverlay(c2,scale){
  _cropBox=null;const t=getCropTarget();if(!t)return;
  const o=t.obj,l=clamp(o.cropL||0,0,92),r=clamp(o.cropR||0,0,92),tp=clamp(o.cropT||0,0,92),bt=clamp(o.cropB||0,0,92);
  _cropBox=Object.assign({},t,{l,r,t:tp,b:bt});
  const W=t.w*scale,H=t.h*scale,x0=-W/2,y0=-H/2;
  const kx=x0+W*(l/100),ky=y0+H*(tp/100),kw=Math.max(4,W*(1-(l+r)/100)),kh=Math.max(4,H*(1-(tp+bt)/100));
  c2.save();c2.translate(t.cx*scale,t.cy*scale);if(t.rot)c2.rotate(t.rot*Math.PI/180);
  c2.beginPath();c2.rect(x0,y0,W,H);c2.rect(kx,ky,kw,kh);c2.fillStyle='rgba(0,0,0,.62)';c2.fill('evenodd');
  c2.strokeStyle='#00cae0';c2.lineWidth=Math.max(2,3*scale);c2.strokeRect(kx,ky,kw,kh);
  c2.strokeStyle='rgba(255,255,255,.28)';c2.lineWidth=Math.max(1,1.5*scale);
  c2.beginPath();c2.moveTo(kx+kw/3,ky);c2.lineTo(kx+kw/3,ky+kh);c2.moveTo(kx+kw*2/3,ky);c2.lineTo(kx+kw*2/3,ky+kh);
  c2.moveTo(kx,ky+kh/3);c2.lineTo(kx+kw,ky+kh/3);c2.moveTo(kx,ky+kh*2/3);c2.lineTo(kx+kw,ky+kh*2/3);c2.stroke();
  const bar=Math.max(18,44*scale),th=Math.max(5,10*scale);c2.fillStyle='#FFFFFF';
  c2.fillRect(kx+kw/2-bar/2,ky-th/2,bar,th);c2.fillRect(kx+kw/2-bar/2,ky+kh-th/2,bar,th);
  c2.fillRect(kx-th/2,ky+kh/2-bar/2,th,bar);c2.fillRect(kx+kw-th/2,ky+kh/2-bar/2,th,bar);
  const cs=Math.max(10,20*scale);[[kx,ky],[kx+kw,ky],[kx,ky+kh],[kx+kw,ky+kh]].forEach(([px,py])=>{c2.fillStyle='#00cae0';c2.fillRect(px-cs/2,py-cs/2,cs,cs);c2.strokeStyle='#fff';c2.lineWidth=Math.max(1,2*scale);c2.strokeRect(px-cs/2,py-cs/2,cs,cs);});
  const lbl=`CROP  T:${Math.round(tp)}%  B:${Math.round(bt)}%  L:${Math.round(l)}%  R:${Math.round(r)}%`;
  c2.font=`800 ${Math.max(11,Math.round(20*scale))}px ${fontCSS('montserrat')}`;
  const lw=c2.measureText(lbl).width+18*scale,lh=Math.max(20,28*scale);
  c2.fillStyle='#00cae0';rrect(c2,-lw/2,Math.min(y0+H-lh-8*scale,ky+kh+10*scale),lw,lh,6*scale);c2.fill();
  c2.fillStyle='#06171a';c2.textAlign='center';c2.textBaseline='middle';c2.fillText(lbl,0,Math.min(y0+H-lh/2-8*scale,ky+kh+10*scale+lh/2+1));
  c2.restore();
}
function pickCropHandle(px,py){
  if(!_cropBox)return null;const b=_cropBox,a=-(b.rot||0)*Math.PI/180,dx=px-b.cx,dy=py-b.cy;
  const lx=dx*Math.cos(a)-dy*Math.sin(a),ly=dx*Math.sin(a)+dy*Math.cos(a);
  const kx=-b.w/2+b.w*(b.l/100),kr=b.w/2-b.w*(b.r/100),ky=-b.h/2+b.h*(b.t/100),kb=b.h/2-b.h*(b.b/100);
  const cHit=(x,y)=>Math.hypot(lx-x,ly-y)<38;
  let edge='';
  if(cHit(kx,ky))edge='tl';else if(cHit(kr,ky))edge='tr';else if(cHit(kx,kb))edge='bl';else if(cHit(kr,kb))edge='br';
  else if(Math.abs(ly-ky)<32&&lx>kx-20&&lx<kr+20)edge='t';
  else if(Math.abs(ly-kb)<32&&lx>kx-20&&lx<kr+20)edge='b';
  else if(Math.abs(lx-kx)<32&&ly>ky-20&&ly<kb+20)edge='l';
  else if(Math.abs(lx-kr)<32&&ly>ky-20&&ly<kb+20)edge='r';
  return edge?{kind:'crop',edge,box:b}:null;
}
function applyCropDrag(dc,p){
  const b=dc.box,o=b.obj,a=-(b.rot||0)*Math.PI/180,dx=p.x-b.cx,dy=p.y-b.cy;
  const lx=dx*Math.cos(a)-dy*Math.sin(a),ly=dx*Math.sin(a)+dy*Math.cos(a),e=dc.edge;
  if(e.includes('l'))o.cropL=Math.round(clamp(((lx+b.w/2)/b.w)*100,0,Math.max(0,92-(o.cropR||0)))*10)/10;
  if(e.includes('r'))o.cropR=Math.round(clamp(((b.w/2-lx)/b.w)*100,0,Math.max(0,92-(o.cropL||0)))*10)/10;
  if(e.includes('t'))o.cropT=Math.round(clamp(((ly+b.h/2)/b.h)*100,0,Math.max(0,92-(o.cropB||0)))*10)/10;
  if(e.includes('b'))o.cropB=Math.round(clamp(((b.h/2-ly)/b.h)*100,0,Math.max(0,92-(o.cropT||0)))*10)/10;
}
// === .bak24 (Part 1/3): Chunk Subs, Word Y/R/G+SFX, SFX Reconnect, Checklist, Drag Silences ===
let _sfxDirHandle=null;
function chunkCuesForShorts(defN){
  if(!state.cues.length){setStatus('No captions to split.');return;}
  const n=parseInt(prompt('Max words per Shorts chunk (1-8):',String(defN||3))||'0',10);
  if(!n||n<1)return;
  const maxW=Math.min(8,n),out=[];
  pushUndo();
  state.cues.forEach(c=>{
    const hasW=Array.isArray(c.words)&&c.words.length>0;
    const rawW=hasW?c.words:null;
    const toks=rawW?rawW.map(x=>x.w):String(c.text||'').split(/\s+/).filter(Boolean);
    if(toks.length<=maxW){out.push(c);return;}
    const groups=[];let cur=[];
    for(let i=0;i<toks.length;i++){
      cur.push(i);
      if(cur.length>=maxW||(/[.!?;:]$/.test(toks[i])&&cur.length>=Math.max(1,maxW-1))){groups.push(cur);cur=[];}
    }
    if(cur.length)groups.push(cur);
    if(rawW){
      groups.forEach(gs=>{
        const ws=gs.map(i=>({w:rawW[i].w,s:rawW[i].s,e:rawW[i].e}));
        out.push({id:uid('sub'),start:ws[0].s,end:Math.max(ws[0].s+.12,ws[ws.length-1].e),text:ws.map(x=>x.w).join(' '),words:ws,disabled:Boolean(c.disabled),grp:c.grp||null});
      });
    }else{
      const totCh=Math.max(1,groups.reduce((a,gs)=>a+gs.reduce((b,i)=>b+toks[i].length+1,0),0));
      let tCur=c.start,span=Math.max(.2,c.end-c.start);
      groups.forEach(gs=>{
        const txt=gs.map(i=>toks[i]).join(' '),ch=gs.reduce((b,i)=>b+toks[i].length+1,0);
        const dt=span*(ch/totCh),tEnd=tCur+dt;
        out.push({id:uid('sub'),start:+(tCur.toFixed(3)),end:+(Math.max(tCur+.12,tEnd).toFixed(3)),text:txt,disabled:Boolean(c.disabled),grp:c.grp||null});
        tCur=tEnd;
      });
    }
  });
  state.cues=out.sort((a,b)=>a.start-b.start);
  state.subCfg.rawSrt=cuesToWordSRT(state.cues);
  scheduleSave();refreshAll();setStatus('Split captions into '+out.length+' chunks (max '+maxW+'w)!');
}
function toggleSubWordColor(cid,wi,field){
  const c=state.cues.find(x=>x.id===cid),raw=c?.words?.[wi]?.w;if(!raw)return;
  const tok=cleanTok(raw);if(!tok)return;
  pushUndo();
  const parse=s=>String(s||'').split(',').map(cleanTok).filter(Boolean);
  const had=parse(state.subCfg[field]).includes(tok);
  ['yellowWords','redWords','greenWords'].forEach(f=>{
    const arr=parse(state.subCfg[f]).filter(w=>w!==tok);
    if(f===field&&!had)arr.push(tok);
    state.subCfg[f]=arr.join(', ');
  });
  scheduleSave();renderLib();renderInsp();reqRender();
  setStatus((had?'Removed ':'Highlighted ')+'"'+tok+'"');
}
async function sfxWalkDir(dh,prefix,out){
  for await(const[name,ent] of dh.entries()){
    if(ent.kind==='directory')await sfxWalkDir(ent,prefix+name+'/',out);
    else if(ent.kind==='file'&&(SFX_AUD_RX.test(name)||name.toLowerCase()==='sfx_index.json')){
      out.push({file:await ent.getFile(),rel:prefix+name});
    }
  }
}
async function sfxIngestEntries(entries,topName,merge){
  const kept=merge?sfxCatalog.filter(x=>x.src==='dir'):[];
  const seen=new Set(kept.map(x=>x.rel)),idbOnly=sfxCatalog.filter(x=>x.src==='idb');
  let added=0,idxObj=null;
  const idxE=entries.find(e=>e.file.name.toLowerCase()==='sfx_index.json');
  if(idxE){try{idxObj=JSON.parse(await idxE.file.text());}catch{}}
  if(!merge)sfxMeta.folderName=topName||'SFX';
  for(const e of entries){
    const f=e.file;if(!SFX_AUD_RX.test(f.name))continue;
    const rel=e.rel.replace(/\\/g,'/');if(seen.has(rel))continue;seen.add(rel);
    const id=sfxHash(rel),dur=(idxObj&&idxObj[rel])||sfxDurCache[id]||0;
    kept.push({id,key:f.name.toLowerCase(),name:sfxCleanName(f.name),rawName:f.name,folder:sfxFolderLabel(rel),cat:sfxGuessCat(rel,f.name),rel,dur,kb:Math.round(f.size/1024),file:f,src:'dir'});
    added++;
  }
  sfxCatalog=idbOnly.concat(kept).sort((a,b)=>a.name.localeCompare(b.name));saveSfxMeta();
  let matched=0;Object.entries(sfxMeta.slots||{}).forEach(([k,s])=>{if(s.rel){const h=sfxCatalog.find(x=>x.rel===s.rel||x.id===s.id);if(h){s.id=h.id;matched++;}}});
  if(matched)saveSfxMeta();await sfxSyncAfterLoad('Loaded '+added+' SFX from '+topName);
  if(activeLibTab==='audio')renderLib();
}
async function sfxSmartPickDir(){
  if(typeof window.showDirectoryPicker!=='function'){$('sfxDirInp').click();return;}
  try{
    const dh=await window.showDirectoryPicker({mode:'read'});
    _sfxDirHandle=dh;await sfxIdbPut('__dir_handle__',dh,'SFX_DIR',0);
    setStatus('Scanning '+dh.name+'...');
    const entries=[];await sfxWalkDir(dh,dh.name+'/',entries);
    await sfxIngestEntries(entries,dh.name,false);
  }catch(e){if(e?.name!=='AbortError'){$('sfxDirInp').click();}}
}
async function sfxReconnectDir(){
  if(!_sfxDirHandle){sfxSmartPickDir();return;}
  try{
    const perm=await _sfxDirHandle.requestPermission({mode:'read'});
    if(perm!=='granted'){setStatus('Permission denied - click Pick Folder.');return;}
    setStatus('Reconnecting '+_sfxDirHandle.name+'...');
    const entries=[];await sfxWalkDir(_sfxDirHandle,_sfxDirHandle.name+'/',entries);
    await sfxIngestEntries(entries,_sfxDirHandle.name,false);
  }catch{sfxSmartPickDir();}
}
function fuzzyMatchMediaForShot(sh){
  const vis=Object.values(mediaPool).filter(m=>m.kind!=='audio');if(!vis.length)return null;
  const hay=(String(sh.expectedFile||'')+' '+String(sh.assetHint||'')+' '+String(sh.name||'')).toLowerCase().replace(/\.[a-z0-9]{2,4}$/,'');
  const toks=hay.split(/[^a-z0-9]+/).filter(t=>t.length>=3);if(!toks.length)return null;
  let best=null,bs=0;
  vis.forEach(m=>{const nm=m.name.toLowerCase();let sc=0;toks.forEach(tk=>{if(nm.includes(tk))sc+=tk.length;});if(sc>bs){bs=sc;best=m;}});
  return bs>=3?best:null;
}
function renderMissingChecklist(mg,sl,q){
  mg.innerHTML='';
  const miss=state.shots.filter(s=>!getActVar(s).bg.assetId&&(!q||(s.name+' '+(s.expectedFile||'')+' '+(s.assetHint||'')).toLowerCase().includes(q)));
  if(!miss.length){sl.innerHTML='<div class="chk-row"><span>All shots have media linked! Ready to edit.</span></div>';return;}
  sl.innerHTML=miss.map(s=>{
    const sug=fuzzyMatchMediaForShot(s);
    return `<div class="blk" style="padding:7px;gap:4px;border-left:3px solid var(--org)" data-drop-sh="${s.id}">
      <div class="lr"><b style="font-size:.78rem;cursor:pointer" onclick="goTo(${s.start+.1},'shot','${s.id}')">${esc(s.name)} <span class="mut">(${s.start.toFixed(1)}-${s.end.toFixed(1)}s)</span></b><button class="btn-xs btn-acc" onclick="window._visTgt={kind:'shot',shId:'${s.id}'};$('slotVisInp').click()">Drop / Up</button></div>
      ${s.expectedFile?`<div style="font-size:.7rem;color:var(--gold)">File: <code>${esc(s.expectedFile)}</code></div>`:''}
      ${s.assetHint?`<div class="note" style="font-size:.71rem">${esc(s.assetHint)}</div>`:''}
      ${sug?`<button class="btn-xs btn-grn" style="align-self:flex-start" onclick="assignShotMedia('${s.id}','${sug.id}')">Link: ${esc(sug.name)}</button>`:''}
    </div>`;
  }).join('');
  sl.querySelectorAll('[data-drop-sh]').forEach(el=>{el.ondragover=e=>{e.preventDefault();el.classList.add('over');};el.ondragleave=()=>el.classList.remove('over');el.ondrop=async e=>{e.preventDefault();el.classList.remove('over');const f=e.dataTransfer?.files;if(f?.length){const b=new Set(Object.keys(mediaPool));await addFiles(f);const n=Object.keys(mediaPool).find(k=>!b.has(k)&&mediaPool[k].kind!=='audio');if(n)assignShotMedia(el.dataset.dropSh,n);return;}const tx=e.dataTransfer?.getData('text/plain')||'';if(tx.startsWith('as:'))assignShotMedia(el.dataset.dropSh,tx.slice(3));};});
}
function renderSilencesInteractive(laneMap,viewS,viewE,pxS){
  (state.audioCfg.silences||[]).forEach(s=>{
    if(s.end<=viewS||s.start>=viewE)return;
    Object.keys(laneMap).filter(k=>k.startsWith('bgm_')||k.startsWith('vo_')).forEach(ln=>{
      const tg=ln.startsWith('bgm_')?'bgm':'vo';
      if(!(laneMap[ln]&&(s.target===tg||s.target==='both'||(!s.target&&tg==='bgm'))))return;
      const d=document.createElement('div');d.className='tl-sil';
      d.style.left=((Math.max(viewS,s.start)-viewS)*pxS)+'px';
      d.style.width=Math.max(12,(Math.min(viewE,s.end)-Math.max(viewS,s.start))*pxS)+'px';
      d.style.pointerEvents='auto';d.style.cursor='grab';
      d.title=(s.target||'bgm')+' silence '+s.start.toFixed(2)+'-'+s.end.toFixed(2)+'s (drag/resize, right-click delete)';
      d.innerHTML='<div class="tl-hL" style="opacity:.7"></div><div class="tl-hR" style="opacity:.7"></div>';
      d.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();pushUndo();state.audioCfg.silences=state.audioCfg.silences.filter(x=>x.id!==s.id);scheduleSave();renderTimeline();renderInsp();setStatus('Deleted silence cut');};
      d.onpointerdown=ev=>{
        ev.stopPropagation();const edge=ev.target.classList.contains('tl-hL')?'L':ev.target.classList.contains('tl-hR')?'R':'M';
        const x0=ev.clientX,s0=s.start,e0=s.end;let mv0=false;
        const mv=me=>{
          const dt=(me.clientX-x0)/Math.max(10,pxS);if(!mv0&&Math.abs(me.clientX-x0)<3)return;
          if(!mv0){pushUndo();mv0=true;}
          if(edge==='M'){const dur=e0-s0;s.start=+Math.max(0,s0+dt).toFixed(2);s.end=+(s.start+dur).toFixed(2);d.style.transform='translateX('+((s.start-s0)*pxS)+'px)';}
          else if(edge==='L'){s.start=+clamp(s0+dt,0,e0-.1).toFixed(2);d.style.left=((Math.max(viewS,s.start)-viewS)*pxS)+'px';d.style.width=Math.max(10,(Math.min(viewE,s.end)-Math.max(viewS,s.start))*pxS)+'px';}
          else{s.end=+Math.max(s0+.1,e0+dt).toFixed(2);d.style.width=Math.max(10,(Math.min(viewE,s.end)-Math.max(viewS,s.start))*pxS)+'px';}
        };
        const up=()=>{window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);d.style.transform='';if(mv0){scheduleSave();renderTimeline();renderInsp();applyGains(currentT);}};
        window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);
      };
      laneMap[ln].appendChild(d);
    });
  });
}
// === .bak25 (Part 2/3): Keyframe Manager, Marquee Multi-Select, 3-VU, A/B/C Compare ===