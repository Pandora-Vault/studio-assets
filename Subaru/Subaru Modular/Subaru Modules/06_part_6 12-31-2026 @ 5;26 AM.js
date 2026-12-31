function checkResume(){
  renderRecentProjs();const box=$('resumeBox');try{const raw=JSON.parse(lsGet(STORAGE_STATE)||'null');if(!raw?.state?.shots?.length){box.style.display='none';return;}const ago=Math.max(0,Math.round((Date.now()-(raw.savedAt||Date.now()))/60000));box.style.display='block';box.innerHTML=`<div class="blk" style="border-color:rgba(46,230,107,.5);background:#0f2017"><div class="lr"><div><b style="color:#7ef7a8">Resume Auto-Save</b><div class="mut">${esc(raw.state.title)} - ${raw.state.shots.length} shots - ${ago<1?'just now':ago+'m ago'}</div></div><div class="row"><button class="btn-grn btn-xs" id="resGoBtn">Resume</button><button class="btn-red btn-xs" id="resDelBtn">&times;</button></div></div></div>`;$('resGoBtn').onclick=async()=>{setStatus('Restoring...');const n=await restoreIDB();state=normalizeProject(raw.state,true);pruneRefs();plugCode=raw.pluginCode||'';pluginTrusted=false;pluginFns={};viewScope='full';activeShotId=state.shots[0].id;sel={kind:'shot',id:activeShotId,shId:activeShotId,extraIds:[]};currentT=0;applyCanvasDims();updatePluginBar();if(plugCode.trim()&&confirm('Enable saved custom plugin graphics now?'))enablePlugin(true);refreshAll();fitTL();$('launcherModal').classList.remove('on');setStatus(`Resumed (${n} media restored)`);};$('resDelBtn').onclick=()=>{lsDel(STORAGE_STATE);idbClear();box.style.display='none';};}catch{box.style.display='none';}
}

function syncPrevZoomSel(v){const s=$('prevZoomSel');if(!s)return;const pr=['fit','0.5','0.75','1','1.5','2'],sv=String(v);let co=s.querySelector('#pzCust');if(pr.includes(sv)){if(co)co.remove();s.value=sv;}else{if(!co){co=document.createElement('option');co.id='pzCust';s.appendChild(co);}co.value=sv;co.textContent=Math.round(parseFloat(sv)*100)+'%';s.value=sv;}}
function onCtrlWheel(e){
  if(!(e.ctrlKey||e.metaKey))return;
  const t=e.target;if(!t?.closest)return;
  const st=t.closest('#stageWrap');
  if(st){
    e.preventDefault();
    const bx=$('stageBox'),br=bx.getBoundingClientRect(),wr=st.getBoundingClientRect(),base=state.w>=state.h?.4:.44;
    const curK=String(ui.prevZoom)==='fit'?br.width/Math.max(1,state.w*base):(parseFloat(ui.prevZoom)||1);
    const fx=(e.clientX-br.left)/Math.max(1,br.width),fy=(e.clientY-br.top)/Math.max(1,br.height);
    const mx=e.clientX-wr.left,my=e.clientY-wr.top;
    const nk=clamp(+(curK*(e.deltaY<0?1.16:1/1.16)).toFixed(3),.3,6);
    ui.prevZoom=nk;saveUI();applyUI();
    const nw=parseFloat(bx.style.width)||br.width,nh=parseFloat(bx.style.height)||br.height;
    st.scrollLeft=Math.max(0,bx.offsetLeft+fx*nw-mx);st.scrollTop=Math.max(0,bx.offsetTop+fy*nh-my);
    setStatus('Preview: '+Math.round(nk*100)+'%');return;
  }
  const tl=t.closest('.timeline');
  if(tl){
    e.preventDefault();
    if(e.shiftKey){ui.rowH=clamp((ui.rowH||46)+(e.deltaY<0?4:-4),32,96);saveUI();applyUI();setStatus('Track H: '+ui.rowH+'px');return;}
    const scEl=$('tlScroll'),r=scEl.getBoundingClientRect(),mx=clamp(e.clientX-r.left,0,r.width);
    const b=getTLScale(),tAt=b.viewS+(scEl.scrollLeft+mx)/b.pxS,ov=+ui.tlZoom||36;
    let nv=Math.round(clamp(ov*(e.deltaY<0?1.18:1/1.18),14,500));if(nv===ov)nv=clamp(ov+(e.deltaY<0?2:-2),14,500);
    ui.tlZoom=nv;saveUI();const zr=$('tlZoomR');if(zr)zr.value=nv;renderTimeline();const a=getTLScale();
    scEl.scrollLeft=Math.max(0,(tAt-a.viewS)*a.pxS-mx);setStatus('Timeline: '+Math.round(a.pxS)+' px/s');return;
  }
  const pn=t.closest('#inspPanel,#libPanel');
  if(pn){
    e.preventDefault();
    const bd=pn.querySelector('.insp-body,.lib-body'),oz=ui.inspScale||1,nz=clamp(+(oz*(e.deltaY<0?1.08:1/1.08)).toFixed(2),.55,2);
    let fr=0,my=0;if(bd){const pr=bd.getBoundingClientRect();my=e.clientY-pr.top;fr=(bd.scrollTop+my)/Math.max(1,bd.scrollHeight);}
    ui.inspScale=nz;saveUI();applyUI();if(bd)bd.scrollTop=Math.max(0,fr*bd.scrollHeight-my);
    setStatus('Panel: '+Math.round(nz*100)+'%');return;
  }
  e.preventDefault();
}
window.addEventListener('wheel',onCtrlWheel,{passive:false});
$('prevScopeBtn').onclick=()=>{if(viewScope==='full')setScope(state.shots[0].id);else{const i=state.shots.findIndex(s=>s.id===viewScope);setScope(i<=0?'full':state.shots[i-1].id);}};
$('nextScopeBtn').onclick=()=>{if(viewScope==='full')setScope(state.shots[0].id);else{const i=state.shots.findIndex(s=>s.id===viewScope);setScope(i>=state.shots.length-1?'full':state.shots[i+1].id);}};
$('fontDownBtn').onclick=()=>{ui.uiScale=Math.max(.8,+(ui.uiScale-.05).toFixed(2));saveUI();applyUI();renderTimeline();};
$('fontUpBtn').onclick=()=>{ui.uiScale=Math.min(1.45,+(ui.uiScale+.05).toFixed(2));saveUI();applyUI();renderTimeline();};
function groupSel(on){const ids=[sel.id,...(sel.extraIds||[])].filter(Boolean);if(!ids.length)return;pushUndo();const gId=on?uid('grp'):null;state.shots.forEach(s=>{if(ids.includes(s.id))s.grp=gId;Object.values(s.variants).forEach(v=>v.overlays.forEach(o=>{if(ids.includes(o.id))o.grp=gId;}));});state.cues.forEach(c=>{if(ids.includes(c.id))c.grp=gId;});renderTimeline();setStatus(on?'Grouped '+ids.length+' item(s)':'Ungrouped');}
// === .bak32: Supercharged Global Search & Command Palette (Ctrl+K) ===
let _gsItems=[],_gsIdx=0;
function _gsPosPop(){
  const inp=$('globalSearch'),pop=$('searchPop');if(!inp||!pop)return;
  if(pop.parentNode!==document.body)document.body.appendChild(pop);
  const r=inp.getBoundingClientRect(),w=Math.min(Math.max(340,r.width),window.innerWidth-16);
  pop.style.left=Math.max(8,Math.min(window.innerWidth-w-8,r.left+(r.width-w)/2))+'px';
  pop.style.top=(r.bottom+5)+'px';
  pop.style.width=w+'px';
}
function _gsCommands(){
  return [
    {l:'Export Video (MP4)',tag:'CMD',cls:'cmd',run:()=>openExpModal()},
    {l:'Export Clean Cover PNG (No Captions)',tag:'CMD',cls:'cmd',run:()=>exportCleanCoverPNG()},
    {l:'Compare Variants A/B/C Side-by-Side',tag:'CMD',cls:'cmd',run:()=>openCompareModal(activeShotId)},
    {l:'Auto-Pack Stacked Clips onto Tracks',tag:'CMD',cls:'cmd',run:()=>{pushUndo();autoPackAllTracks(state);scheduleSave();renderTimeline();reqRender();setStatus('Auto-packed!');}},
    {l:'Toggle Crop Mode (C)',tag:'CMD',cls:'cmd',run:()=>toggleCropMode()},
    {l:'Toggle Normalize Audio + Limiter',tag:'CMD',cls:'cmd',run:()=>toggleNormalize()},
    {l:'Chunk Captions for Shorts (3w)',tag:'CMD',cls:'cmd',run:()=>chunkCuesForShorts(3)},
    {l:'Sync All Subtitles to VO Waveform',tag:'CMD',cls:'cmd',run:()=>syncAllSubsWaveform()},
    {l:'Align Shots (Close Gaps)',tag:'CMD',cls:'cmd',run:()=>rippleShots()},
    {l:'Save Edited Pack (.html)',tag:'CMD',cls:'cmd',run:()=>saveHTML()},
    {l:'Open Media Missing Checklist',tag:'CMD',cls:'cmd',run:()=>{activeLibTab='media';mediaUI.f='chk';renderLibTabs();renderLib();}},
    {l:'Add Blank Shot',tag:'CMD',cls:'cmd',run:()=>addShot()},
    {l:'Keyboard Shortcuts (?)',tag:'CMD',cls:'cmd',run:()=>$('scModal').classList.add('on')}
  ];
}
function openGlobalSearch(){
  const inp=$('globalSearch'),pop=$('searchPop');if(!inp||!pop)return;
  const q=inp.value.trim().toLowerCase(),out=[];
  const cmds=_gsCommands();
  if(!q){
    cmds.slice(0,6).forEach(c=>out.push(c));
    state.shots.slice(0,6).forEach(sh=>out.push({l:sh.name,tag:'SHOT '+sh.start.toFixed(1)+'s',cls:'',run:()=>goTo(sh.start+.05,'shot',sh.id)}));
  }else{
    cmds.forEach(c=>{if(c.l.toLowerCase().includes(q))out.push(c);});
    state.shots.forEach(sh=>{
      if((sh.name+' '+(sh.notes||'')+' '+(sh.assetHint||'')+' '+(sh.expectedFile||'')).toLowerCase().includes(q))
        out.push({l:sh.name,tag:'SHOT '+sh.start.toFixed(1)+'s',cls:'',run:()=>goTo(sh.start+.05,'shot',sh.id)});
      Object.entries(sh.variants).forEach(([vk,v])=>{
        (v.overlays||[]).forEach(o=>{if((o.name+' '+(o.text||'')+' '+o.type).toLowerCase().includes(q))out.push({l:sh.name+' ['+vk+']: '+o.name,tag:'VFX '+(sh.start+o.off).toFixed(1)+'s',cls:'',run:()=>{sh.active=vk;goTo(sh.start+o.off+.05,'ov',o.id);}});});
        (v.vfx||[]).forEach(x=>{if((x.name+' '+x.type).toLowerCase().includes(q))out.push({l:sh.name+' ['+vk+']: '+x.name,tag:'FX '+(sh.start+x.off).toFixed(1)+'s',cls:'fx',run:()=>{sh.active=vk;goTo(sh.start+x.off+.05,'fx',x.id);}});});
        (v.bg?.fxList||[]).forEach(x=>{if((x.name+' '+x.type).toLowerCase().includes(q))out.push({l:sh.name+' ['+vk+']: '+x.type,tag:'FX '+(sh.start+(x.off||0)).toFixed(1)+'s',cls:'fx',run:()=>{sh.active=vk;activeInspTab='effects';goTo(sh.start+(x.off||0)+.05,'shot',sh.id);}});});
        (v.sfx||[]).forEach(s=>{if((s.name+' '+(s.kind||'')).toLowerCase().includes(q))out.push({l:sh.name+' ['+vk+']: '+s.name,tag:'SFX '+(sh.start+s.off).toFixed(1)+'s',cls:'sfx',run:()=>{sh.active=vk;goTo(sh.start+s.off,'sfx',s.id);}});});
      });
    });
    state.cues.forEach(c=>{if(c.text.toLowerCase().includes(q))out.push({l:c.text,tag:'SUB '+c.start.toFixed(1)+'s',cls:'sub',run:()=>goTo(c.start+.05,'sub',c.id)});});
    getVoClips().forEach(c=>{if((c.name||'').toLowerCase().includes(q))out.push({l:'VO: '+c.name,tag:'VO '+c.start.toFixed(1)+'s',cls:'aud',run:()=>goTo(c.start+.05,'vo',c.id)});});
    getBgmClips().forEach(c=>{if((c.name||'').toLowerCase().includes(q))out.push({l:'BGM: '+c.name,tag:'BGM '+c.start.toFixed(1)+'s',cls:'aud',run:()=>goTo(c.start+.05,'bgm',c.id)});});
    state.markers.forEach(m=>{if((m.label||'marker').toLowerCase().includes(q))out.push({l:m.label||'Marker',tag:'MK '+m.t.toFixed(1)+'s',cls:'',run:()=>goTo(m.t)});});
    Object.values(mediaPool).forEach(m=>{if(m.name.toLowerCase().includes(q))out.push({l:m.name,tag:m.kind.toUpperCase(),cls:'aud',run:()=>{activeLibTab=m.kind==='audio'?'audio':'media';if(m.kind!=='audio')mediaUI.q=m.name;renderLibTabs();renderLib();}});});
    FX_DEFS.forEach(([id,lbl,cat])=>{if((id+' '+lbl+' '+cat).toLowerCase().includes(q))out.push({l:'Apply FX: '+lbl,tag:'FX',cls:'fx',run:()=>applyFXSmart(id)});});
    TR_DEFS.forEach(([id,lbl,cat])=>{if((id+' '+lbl+' '+cat).toLowerCase().includes(q))out.push({l:'Apply Transition: '+lbl,tag:'TR',cls:'cmd',run:()=>applyTransCur(id)});});
  }
  _gsItems=out.slice(0,22);_gsIdx=0;
  _gsPosPop();
  pop.innerHTML=_gsItems.length?_gsItems.map((r,i)=>`<div class="s-item ${i===0?'hi':''}" data-i="${i}"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.l)}</span><span class="s-tag ${r.cls||''}">${esc(r.tag)}</span></div>`).join(''):'<div class="s-item"><span class="mut">No matches</span></div>';
  pop.querySelectorAll('.s-item[data-i]').forEach(el=>el.onmousedown=e=>{e.preventDefault();const it=_gsItems[+el.dataset.i];pop.classList.remove('on');inp.value='';inp.blur();if(it?.run)it.run();});
  pop.classList.add('on');
}
$('globalSearch').oninput=openGlobalSearch;
$('globalSearch').onfocus=openGlobalSearch;
$('globalSearch').onkeydown=e=>{
  const pop=$('searchPop');
  if(e.key==='Escape'){pop.classList.remove('on');e.target.blur();return;}
  if(!pop.classList.contains('on')||!_gsItems.length)return;
  if(e.key==='ArrowDown'){e.preventDefault();_gsIdx=(_gsIdx+1)%_gsItems.length;}
  else if(e.key==='ArrowUp'){e.preventDefault();_gsIdx=(_gsIdx-1+_gsItems.length)%_gsItems.length;}
  else if(e.key==='Enter'){e.preventDefault();const it=_gsItems[_gsIdx];pop.classList.remove('on');e.target.value='';e.target.blur();if(it?.run)it.run();return;}
  else return;
  pop.querySelectorAll('.s-item[data-i]').forEach((el,i)=>el.classList.toggle('hi',i===_gsIdx));
  pop.querySelector('.s-item.hi')?.scrollIntoView({block:'nearest'});
};
document.addEventListener('click',e=>{if(!e.target.closest('.search-wrap')&&!e.target.closest('#searchPop'))$('searchPop').classList.remove('on');});
// === SFX PACK BANK ENGINE (100% Pack-Based, Zero Audio Baked Into HTML) ===
const STORAGE_SFX_META='pagetwo_studio_v6_sfx_meta';
const STORAGE_SFX_DURS='pagetwo_studio_v6_sfx_durs';
const SFX_IDB_NAME='pagetwo_studio_v6_sfx_bank',SFX_IDB_STORE='blobs';
const SFX_AUD_RX=/\.(wav|mp3|ogg|m4a|flac|aac|aiff|wma|opus)$/i;
let sfxMeta={favs:[],recent:[],slots:{},customItems:[],packUrl:'',folderName:''};
let sfxDurCache={};
let sfxCatalog=[],sfxBufCache=new Map(),sfxSlotBufs={},sfxAudNode=null,sfxPlayItemId=null;
let sfxUI={tab:'browse',cat:'All',q:'',dur:'all',hideDup:true,limit:100,loading:false,assignSlot:''};
try{const sm=JSON.parse(lsGet(STORAGE_SFX_META)||'null');if(sm)sfxMeta=Object.assign(sfxMeta,sm);}catch{}
try{const sd=JSON.parse(lsGet(STORAGE_SFX_DURS)||'null');if(sd)sfxDurCache=sd;}catch{}
function saveSfxMeta(){lsSet(STORAGE_SFX_META,JSON.stringify(sfxMeta));}
function saveSfxDurs(){try{lsSet(STORAGE_SFX_DURS,JSON.stringify(sfxDurCache));}catch{}}
function openSfxDB(){return new Promise((res,rej)=>{if(!window.indexedDB){rej(new Error('no idb'));return;}const rq=indexedDB.open(SFX_IDB_NAME,1);rq.onupgradeneeded=()=>{if(!rq.result.objectStoreNames.contains(SFX_IDB_STORE))rq.result.createObjectStore(SFX_IDB_STORE,{keyPath:'key'});};rq.onsuccess=()=>res(rq.result);rq.onerror=()=>rej(rq.error);});}
async function sfxIdbPut(key,blob,name,dur=0){try{const db=await openSfxDB(),tx=db.transaction(SFX_IDB_STORE,'readwrite');tx.objectStore(SFX_IDB_STORE).put({key,blob,name,dur:dur||0});tx.oncomplete=()=>db.close();}catch{}}
async function sfxIdbGet(key){try{const db=await openSfxDB();return await new Promise(res=>{const tx=db.transaction(SFX_IDB_STORE,'readonly'),rq=tx.objectStore(SFX_IDB_STORE).get(key);rq.onsuccess=()=>res(rq.result||null);rq.onerror=()=>res(null);tx.oncomplete=()=>db.close();});}catch{return null;}}
async function sfxIdbDel(key){try{const db=await openSfxDB(),tx=db.transaction(SFX_IDB_STORE,'readwrite');tx.objectStore(SFX_IDB_STORE).delete(key);tx.oncomplete=()=>db.close();}catch{}}
function sfxHash(s){let h=5381;for(let i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))|0;return 'sf_'+(h>>>0).toString(36);}
function sfxCleanName(fn){return String(fn||'').replace(SFX_AUD_RX,'').replace(/[-_]\d{5,}$/,'').replace(/[_-]+/g,' ').replace(/\s+/g,' ').trim();}
function sfxFmtDur(s){if(!s||!isFinite(s)||s<=0)return '--:--';if(s<10)return '00:0'+s.toFixed(1);const m=Math.floor(s/60),sc=Math.floor(s%60);return String(m).padStart(2,'0')+':'+String(sc).padStart(2,'0');}
function sfxGuessCat(rel,raw){
  const p=(rel+' '+raw).toLowerCase();
  if(/mixed sound effe?cts|memes?\b|fahhh|bruh|bonk|awkward|cartoon|comical/.test(p))return 'Memes';
  if(/whoosh|woosh|swoosh|swish|whip|record[ _-]?scratch/.test(p))return 'Swooshes';
  if(/riser|reverse|slow motion|dramatic horn|stop time/.test(p))return 'Risers';
  if(/gun sfx|shotgun|pistol|rifle|sniper|\bsmg\b|machinegun|rocket/.test(p))return 'Guns';
  if(/camera|shutter|dslr|8mm|lens/.test(p))return 'Camera';
  if(/cash|cha[ _-]?ching|kaching|coin/.test(p))return 'Money';
  if(/paper|page[ _-]?turn|pen[ _-]?scratch|pencil|marker|chalk|applause|gasp|clap|snap|element\//.test(p))return 'Foley';
  if(/glitch|static|soft glitchy hiss/.test(p))return 'Glitch';
  if(/heartbeat|horror|tension|clock|drone|warning|piano/.test(p))return 'Tension';
  if(/bell|right \(|correct|wrong|error|ding|chime|sparkle|magic|discovery/.test(p))return 'Verdicts';
  if(/gavel|sub drop|subdrop|bass drop|hits\/|impact|boom|thud|slam|stamp/.test(p))return 'Hits';
  if(/click|button|pop|notif|select|hud|typing|keyboard|\bui\b|bips/.test(p))return 'UI & Clicks';
  const parts=rel.split(/[\\/]/).filter(Boolean);
  return parts.length>=2?parts[parts.length-2].replace(/^\d+\s+/,'').slice(0,18):'Other';
}
function sfxFolderLabel(rel){const ps=rel.split(/[\\/]/).filter(Boolean);return ps.length>=2?ps[ps.length-2].replace(/^\d+\s+/,''):'SFX';}
function sfxFindItem(id){return sfxCatalog.find(x=>x.id===id)||null;}
let sfxBrokenSlots={};
const SFX_FALLBACK_RULES={
  whoosh:['whoosh','woosh','swoosh','swish'],
  whoosh_deep:['deep whoosh','low whoosh','whoosh_low','whoosh deep','heavy whoosh','bass whoosh'],
  swipe:['swipe','whip','swish','whoosh'],
  riser:['riser','rise','build up','buildup','swell'],
  boom:['sub drop','subdrop','bass drop','boom','cinematic hit'],
  thud:['thud','solid hit','punch','impact','low hit'],
  stamp:['stamp','metal hit','slam','stomp'],
  gavel:['gavel','hammer','court'],
  shutter:['shutter','camera','dslr','snapshot'],
  paper:['paper','page turn','pageturn','page_turn'],
  marker:['marker','highlighter','chalk','scribble'],
  pen:['pen ','pen_','pen-','pencil','signature','writing'],
  tick:['tick','clock','stopwatch','metronome'],
  pop:['pop','bubble','bloop'],
  click:['click','button','ui ','select'],
  notif:['notif','notification','ping','alert'],
  cash:['cash','kaching','ka-ching','cha-ching','register','ching'],
  coin:['coin','money'],
  ding:['ding','bell'],
  correct:['correct','right','success','confirm','accept'],
  wrong:['wrong','error','buzzer','fail','deny'],
  glitch:['glitch','static','zap','distort'],
  chime:['chime','sparkle','magic','twinkle'],
  heartbeat:['heartbeat','heart beat','pulse'],
  record_scratch:['scratch','vinyl','record']
};
const normSfxKey=s=>String(s||'').toLowerCase().replace(/\.[a-z0-9]{2,5}$/,'').replace(/[-_]+/g,' ').replace(/\s+/g,' ').trim();
function hasSlotEntry(k){return Boolean(sfxMeta.slots&&sfxMeta.slots[k]&&sfxMeta.slots[k].id);}
function isSlotLinked(k){const s=sfxMeta.slots?.[k];if(!s?.id)return false;if(sfxSlotBufs[k])return true;if(sfxBrokenSlots[k])return false;return Boolean(sfxFindItem(s.id));}
function isSfxReady(sx){if(!sx)return false;if(sx.source==='custom')return Boolean(sx.assetId&&mediaPool[sx.assetId]?.buf);return isSlotLinked(sx.kind||'pop');}
function sfxFindCatalogMatch(s){
  if(!s)return null;
  let h=sfxCatalog.find(x=>x.id===s.id||(s.rel&&x.rel===s.rel));
  if(h)return h;
  const base=String(s.rel||'').split(/[\\/]/).pop().toLowerCase();
  if(base){h=sfxCatalog.find(x=>String(x.rawName||'').toLowerCase()===base);if(h)return h;}
  const nk=normSfxKey(s.name||'');
  if(nk){h=sfxCatalog.find(x=>normSfxKey(x.rawName)===nk||normSfxKey(x.name)===nk);if(h)return h;}
  return null;
}
async function relinkProjectSfx(silent=true){
  let linked=0;
  const audPool=Object.values(mediaPool).filter(m=>m.kind==='audio'&&m.buf);
  for(const sh of (state.shots||[])){
    for(const vr of Object.values(sh.variants||{})){
      for(const sx of (vr.sfx||[])){
        if(sx.source!=='custom')continue;
        if(sx.assetId&&mediaPool[sx.assetId]?.buf)continue;
        const want=normSfxKey(sx.expectedFile||sx.name||'');
        if(!want)continue;
        const pm=audPool.find(m=>normSfxKey(m.name)===want)||(want.length>=6?audPool.find(m=>normSfxKey(m.name).includes(want)):null);
        if(pm){sx.assetId=pm.id;linked++;continue;}
        const cm=sfxCatalog.find(x=>normSfxKey(x.rawName)===want||normSfxKey(x.name)===want)||(want.length>=6?sfxCatalog.find(x=>normSfxKey(x.rawName).includes(want)):null);
        if(cm){const aid=await sfxEnsureInPool(cm.id);if(aid){sx.assetId=aid;linked++;}}
      }
    }
  }
  if(linked){scheduleSave();if(!silent)setStatus('Relinked '+linked+' custom SFX clip(s).');}
  return linked;
}
async function sfxSyncAfterLoad(prefix){
  sfxBrokenSlots={};
  let rematched=0;
  for(const k of Object.keys(sfxMeta.slots||{})){
    const s=sfxMeta.slots[k];if(!s)continue;
    const h=sfxFindCatalogMatch(s);
    if(h){
      const bl=await sfxGetBlob(h);
      if(bl){
        if(s.id!==h.id||s.rel!==h.rel){s.id=h.id;s.rel=h.rel||'';rematched++;}
        await sfxIdbPut(h.id,bl,h.name,h.dur||0);
        delete sfxSlotBufs[k];
        await decodeSlotBuf(k);
        continue;
      }
    }
    await decodeSlotBuf(k);
  }
  if(rematched)saveSfxMeta();
  const filled=await sfxAutoFillSlots(true);
  const relinked=await relinkProjectSfx(true);
  if(typeof preloadSlotsForShots==='function')await preloadSlotsForShots(state.shots).catch(()=>{});
  const ready=SFX_LIST.filter(k=>isSlotLinked(k)).length;
  const miss=SFX_LIST.length-ready;
  renderTimeline();renderInsp();if(activeLibTab==='audio')renderLib();
  setStatus(prefix+' | Tags '+ready+'/'+SFX_LIST.length+(filled?' (+'+filled+' auto-filled)':'')+(relinked?' | '+relinked+' clip(s) relinked':'')+(miss?' | '+miss+' missing':''));
}
function getSlotTrim(k){const s=sfxMeta.slots?.[k];return s?{inT:+s.inT||0,dur:+s.dur||0}:{inT:0,dur:0};}
function getSlotDur(k){const s=sfxMeta.slots?.[k];if(!s)return 0;if(+s.dur>0)return +s.dur;const b=sfxSlotBufs[k];return b?Math.max(.05,b.duration-(+s.inT||0)):(sfxDurCache[s.id]||0);}
function getSlotBufSync(k){return sfxSlotBufs[k]||null;}
async function sfxGetBlob(item){if(item?.file)return item.file;const r=await sfxIdbGet(item?.id||'');return r?.blob||null;}
async function sfxDecodeItem(item){
  if(!item)return null;
  if(sfxBufCache.has(item.id))return sfxBufCache.get(item.id);
  const blob=await sfxGetBlob(item);if(!blob)return null;
  ensureAC();if(!ac)return null;
  try{
    const buf=await ac.decodeAudioData(await blob.arrayBuffer());
    if(!item.dur){item.dur=+buf.duration.toFixed(2);sfxDurCache[item.id]=item.dur;saveSfxDurs();}
    sfxBufCache.set(item.id,buf);
    if(sfxBufCache.size>24)sfxBufCache.delete(sfxBufCache.keys().next().value);
    return buf;
  }catch{return null;}
}
async function decodeSlotBuf(k){
  if(sfxSlotBufs[k])return sfxSlotBufs[k];
  const sl=sfxMeta.slots?.[k];if(!sl?.id)return null;
  const it=sfxFindItem(sl.id);
  let buf=it?await sfxDecodeItem(it):null;
  if(!buf){const rec=await sfxIdbGet(sl.id);if(rec?.blob){ensureAC();try{buf=await ac.decodeAudioData(await rec.blob.arrayBuffer());}catch{}}}
  if(buf){sfxSlotBufs[k]=buf;delete sfxBrokenSlots[k];if(!sfxDurCache[sl.id]){sfxDurCache[sl.id]=+buf.duration.toFixed(2);saveSfxDurs();}}else{sfxBrokenSlots[k]=true;}
  return buf;
}
async function preloadSlotsForShots(shots){
  const keys=new Set();
  (shots||[]).forEach(sh=>{const vr=getActVar(sh);if(vr?.bg?.transSfx)keys.add(vr.bg.transSfx);(vr?.sfx||[]).forEach(sx=>{if(!sx.disabled&&sx.source==='builtin'&&sx.kind)keys.add(sx.kind);});});
  await Promise.all([...keys].map(k=>decodeSlotBuf(k)));
}
async function sfxWavDur(file){
  try{
    const ab=await file.slice(0,65536).arrayBuffer(),dv=new DataView(ab);
    if(dv.byteLength<44||dv.getUint32(0,false)!==0x52494646||dv.getUint32(8,false)!==0x57415645)return 0;
    let off=12,br=0,ds=0;
    while(off+8<=dv.byteLength){
      const id=dv.getUint32(off,false),sz=dv.getUint32(off+4,true);
      if(id===0x666d7420&&off+16<=dv.byteLength)br=dv.getUint32(off+16,true);
      else if(id===0x64617461){ds=sz;break;}
      if(sz<=0)break;off+=8+sz+(sz%2);
    }
    return br>0&&ds>0?+(ds/br).toFixed(2):0;
  }catch{return 0;}
}
let _sfxProbeBusy=false;
async function sfxProbeVisible(items){
  if(_sfxProbeBusy)return;_sfxProbeBusy=true;
  let dirty=false,changed=false;
  const todo=items.filter(x=>!x.dur&&x.file).slice(0,24);
  for(const it of todo){
    if(sfxDurCache[it.id]){it.dur=sfxDurCache[it.id];changed=true;continue;}
    if(/\.wav$/i.test(it.rawName)){
      const d=await sfxWavDur(it.file);
      if(d>0){it.dur=d;sfxDurCache[it.id]=d;dirty=true;changed=true;}
    }else{
      const d=await new Promise(res=>{
        const u=URL.createObjectURL(it.file),au=new Audio();au.preload='metadata';
        const fin=v=>{clearTimeout(tm);au.onloadedmetadata=au.onerror=null;URL.revokeObjectURL(u);res(v);};
        const tm=setTimeout(()=>fin(0),1800);
        au.onloadedmetadata=()=>fin(isFinite(au.duration)?+au.duration.toFixed(2):0);
        au.onerror=()=>fin(0);au.src=u;
      });
      if(d>0){it.dur=d;sfxDurCache[it.id]=d;dirty=true;changed=true;}
    }
  }
  if(dirty)saveSfxDurs();
  _sfxProbeBusy=false;
  if(changed&&activeLibTab==='audio'){
    items.forEach(it=>{const el=$doc().querySelector('[data-sfxdur="'+it.id+'"]');if(el&&it.dur)el.textContent=it.folder+' \u00B7 '+sfxFmtDur(it.dur);});
  }
}
function sfxStopPreview(){if(sfxAudNode){const o=sfxAudNode;sfxAudNode=null;try{o.stop();}catch{}}sfxPlayItemId=null;}
async function sfxPreviewItem(id,inT=0,dur=0){
  if(sfxPlayItemId===id&&!dur){sfxStopPreview();if(activeLibTab==='audio')renderLib();return;}
  sfxStopPreview();const it=sfxFindItem(id);let buf=it?await sfxDecodeItem(it):null;
  if(!buf){const rec=await sfxIdbGet(id);if(rec?.blob){ensureAC();try{buf=await ac.decodeAudioData(await rec.blob.arrayBuffer());}catch{}}}
  if(!buf){setStatus('Link SFX folder first to preview.');return;}
  ensureAC();if(!ac)return;
  const n=playBufOnCtx(ac,ac.destination,buf,ac.currentTime,Math.max(0,inT||0),dur||0,sfxMeta.prevVol??.65);
  if(!n)return;sfxAudNode=n;sfxPlayItemId=id;sfxTrackRecent(id);
  n.onended=()=>{if(sfxAudNode===n){sfxAudNode=null;sfxPlayItemId=null;if(activeLibTab==='audio')renderLib();}};
  if(activeLibTab==='audio')renderLib();
}
function sfxTrackRecent(id){sfxMeta.recent=[id,...(sfxMeta.recent||[]).filter(x=>x!==id)].slice(0,30);saveSfxMeta();}
async function sfxToggleFav(id){
  const i=sfxMeta.favs.indexOf(id);
  if(i>=0){sfxMeta.favs.splice(i,1);setStatus('Removed from Favorites');}
  else{sfxMeta.favs.unshift(id);const it=sfxFindItem(id);if(it?.file)await sfxIdbPut(id,it.file,it.name,it.dur||0);setStatus('Saved to Favorites!');}
  saveSfxMeta();if(activeLibTab==='audio')renderLib();
}
async function sfxAssignSlot(slotKey,itemId){
  const it=sfxFindItem(itemId);if(!it)return;
  const blob=await sfxGetBlob(it);if(!blob){setStatus('Link SFX folder first.');return;}
  await sfxIdbPut(it.id,blob,it.name,it.dur||0);
  sfxMeta.slots[slotKey]={id:it.id,rel:it.rel||'',name:it.name,inT:0,dur:0};
  delete sfxSlotBufs[slotKey];delete sfxBrokenSlots[slotKey];saveSfxMeta();await decodeSlotBuf(slotKey);renderInsp();
  setStatus('Slot "'+slotKey+'" = '+it.name);renderTimeline();if(activeLibTab==='audio')renderLib();
}
function sfxClearSlot(slotKey){delete sfxMeta.slots[slotKey];delete sfxSlotBufs[slotKey];delete sfxBrokenSlots[slotKey];saveSfxMeta();renderTimeline();renderInsp();if(activeLibTab==='audio')renderLib();setStatus('Cleared slot: '+slotKey);}
function sfxSetSlotTrim(slotKey,field,val){const s=sfxMeta.slots?.[slotKey];if(!s)return;s[field]=Math.max(0,+val||0);saveSfxMeta();renderTimeline();}
async function sfxEnsureInPool(id){
  const it=sfxFindItem(id);const aid='sfx_'+id;
  if(mediaPool[aid])return aid;
  const blob=it?await sfxGetBlob(it):(await sfxIdbGet(id))?.blob;
  if(!blob){setStatus('Link SFX folder first.');return null;}
  ensureAC();if(!ac)return null;
  try{
    const buf=await ac.decodeAudioData(await blob.arrayBuffer()),peaks=computePeaks(buf);
    const url=URL.createObjectURL(blob),nm=it?.name||id;
    mediaPool[aid]={id:aid,name:nm,kind:'audio',url,buf,dur:buf.duration,peaks,blob};
    idbPut({id:aid,name:nm,kind:'audio',blob,dur:buf.duration,peaks});
    return aid;
  }catch(e){setStatus('Decode err: '+e.message);return null;}
}
async function sfxDropAt(id,atT,lane=0){
  const aid=await sfxEnsureInPool(id);if(!aid)return;
  const m=mediaPool[aid],sh=state.shots.find(s=>atT>=s.start&&atT<s.end)||getShot(activeShotId)||state.shots[0];if(!sh)return;
  pushUndo();const sx=mkSfx({source:'custom',assetId:aid,name:m.name,lane:Math.max(0,+lane||0),off:+Math.max(0,atT-sh.start).toFixed(2),dur:m.dur>0&&m.dur<=5?+m.dur.toFixed(2):null,vol:.85});
  getActVar(sh).sfx.push(sx);sfxTrackRecent(id);selectItem('sfx',sx.id,sh.id,false);renderTimeline();renderInsp();playSFXItem(sx);
}
async function sfxLoadFolder(files,merge=false){
  const arr=Array.from(files||[]);if(!arr.length)return;
  const kept=merge?sfxCatalog.filter(x=>x.src==='dir'):[];
  const seen=new Set(kept.map(x=>x.rel));
  const idbOnly=sfxCatalog.filter(x=>x.src==='idb');
  let added=0,idxObj=null;
  const idxF=arr.find(f=>f.name.toLowerCase()==='sfx_index.json');
  if(idxF){try{idxObj=JSON.parse(await idxF.text());}catch{}}
  const topName=(arr[0].webkitRelativePath||'SFX').split('/')[0]||'SFX';
  if(!merge)sfxMeta.folderName=topName;
  for(const f of arr){
    if(!SFX_AUD_RX.test(f.name))continue;
    const rel=(f.webkitRelativePath||f.name).replace(/\\/g,'/');
    if(seen.has(rel))continue;seen.add(rel);
    const id=sfxHash(rel),kb=Math.round(f.size/1024);
    const dur=(idxObj&&idxObj[rel])||sfxDurCache[id]||0;
    kept.push({id,key:f.name.toLowerCase(),name:sfxCleanName(f.name),rawName:f.name,folder:sfxFolderLabel(rel),cat:sfxGuessCat(rel,f.name),rel,dur,kb,file:f,src:'dir'});
    added++;
  }
  sfxCatalog=idbOnly.concat(kept).sort((a,b)=>a.name.localeCompare(b.name));
  saveSfxMeta();
  let matched=0;
  Object.entries(sfxMeta.slots||{}).forEach(([k,s])=>{
    if(s.rel){const h=sfxCatalog.find(x=>x.rel===s.rel||x.id===s.id);if(h){s.id=h.id;matched++;}}
  });
  if(matched)saveSfxMeta();
  await sfxSyncAfterLoad('Loaded '+added+' SFX'+(merge?' (merged)':'')+' from '+topName);
  if(activeLibTab==='audio')renderLib();
}
async function sfxAddFiles(files,catName='Added'){
  const arr=Array.from(files||[]).filter(f=>SFX_AUD_RX.test(f.name));if(!arr.length)return;
  let n=0;
  for(const f of arr){
    const id=sfxHash('custom/'+catName+'/'+f.name+'_'+f.size);
    let dur=0;ensureAC();if(ac){try{const b=await ac.decodeAudioData(await f.arrayBuffer());dur=+b.duration.toFixed(2);}catch{}}
    await sfxIdbPut(id,f,sfxCleanName(f.name),dur);
    const rec={id,key:f.name.toLowerCase(),name:sfxCleanName(f.name),rawName:f.name,folder:catName,cat:catName,rel:'custom/'+catName+'/'+f.name,dur,kb:Math.round(f.size/1024),src:'idb'};
    sfxMeta.customItems=(sfxMeta.customItems||[]).filter(x=>x.id!==id);sfxMeta.customItems.unshift(rec);
    sfxCatalog=sfxCatalog.filter(x=>x.id!==id);sfxCatalog.unshift(rec);
    if(dur)sfxDurCache[id]=dur;n++;
  }
  saveSfxMeta();saveSfxDurs();sfxUI.cat=catName;await sfxSyncAfterLoad('Added '+n+' SFX to "'+catName+'"');
  if(activeLibTab==='audio')renderLib();
}
async function sfxAutoFillSlots(silent=false){
  if(!sfxCatalog.length){if(!silent)setStatus('Pick your SFX folder first.');return 0;}
  const rules={
    whoosh:['fast swish','fast-whoosh','sharp swoosh','whoosh 1'],
    whoosh_deep:['deep whoosh','classical_whoosh_low'],
    swipe:['short whip','swoosh-026','fast whip'],
    riser:['quick riser','sharp-riser','360-riser'],
    boom:['cinematic sub drop - 01','sd_low_01','bass drop (10)'],
    thud:['deep solid hit','solid hit one','hit.wav'],
    stamp:['metal hit (1)','pause hit','solid hit two'],
    gavel:['gavel_hit.mp3','gavel_hit_2s','gavel_hit'],
    shutter:['camera-shutter-fast','camera-shutter-click','dslr-camera-click'],
    paper:['paper_slide_turning','paper_slide'],
    marker:['marker_swipe_circle','chalk drowing'],
    pen:['pen_scratch_signature','pen_scratch'],
    tick:['clock-ticking-down','click_02'],
    pop:['ui-pop-up-5','ui-pop-up-14','bubble-pop'],
    click:['click_01','button_01','select - 01'],
    notif:['notification.wav','notification-ping'],
    cash:['cash-register-kaching','cha-ching','cash register 1'],
    coin:['coin_drop'],
    ding:['bells 01','done bell'],
    correct:['right (bells)','confirm_accept'],
    wrong:['wrong.wav','error_tone'],
    glitch:['t1.wav','glitch 01'],
    chime:['bells 05','healing-magic'],
    heartbeat:['heartbeat_cinematic','heartbeat_pulse'],
    record_scratch:['record_scratch']
  };
  let filled=0;
  for(const [k,kws] of Object.entries(rules)){
    if(isSlotLinked(k))continue;
    let hit=null;
    for(const kw of kws){hit=sfxCatalog.find(x=>(x.rel+' '+x.rawName).toLowerCase().includes(kw));if(hit)break;}
    if(!hit){const fb=SFX_FALLBACK_RULES[k]||[k.replace(/_/g,' ')];const cands=sfxCatalog.filter(x=>{const h=(x.rel+' '+x.rawName).toLowerCase();return fb.some(fw=>h.includes(fw));});if(cands.length){cands.sort((a,b)=>((a.dur>0&&a.dur<=4?0:a.dur>0&&a.dur<=10?1:2)-(b.dur>0&&b.dur<=4?0:b.dur>0&&b.dur<=10?1:2))||(a.rawName.length-b.rawName.length));hit=cands[0];}}
    if(hit){const bl=await sfxGetBlob(hit);if(bl){await sfxIdbPut(hit.id,bl,hit.name,hit.dur||0);sfxMeta.slots[k]={id:hit.id,rel:hit.rel||'',name:hit.name,inT:0,dur:0};delete sfxSlotBufs[k];delete sfxBrokenSlots[k];await decodeSlotBuf(k);filled++;}}
  }
  if(filled)saveSfxMeta();if(!silent){const _rl=await relinkProjectSfx(true);renderTimeline();renderInsp();if(activeLibTab==='audio')renderLib();setStatus('Auto-filled '+filled+' tag(s)'+(_rl?', relinked '+_rl+' clip(s)':'')+' ('+SFX_LIST.filter(k=>isSlotLinked(k)).length+'/'+SFX_LIST.length+' ready)');}return filled;
  if(activeLibTab==='audio')renderLib();
}
function sfxExportPackJSON(){
  const out={version:1,packUrl:sfxMeta.packUrl||'',folderName:sfxMeta.folderName||'',slots:sfxMeta.slots,favs:sfxMeta.favs,recent:sfxMeta.recent};
  const u=URL.createObjectURL(new Blob([JSON.stringify(out,null,2)],{type:'application/json'})),a=document.createElement('a');
  a.href=u;a.download='sfx_slots.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),4000);setStatus('Exported sfx_slots.json');
}
async function sfxImportPackJSON(txt){
  try{
    const d=JSON.parse(txt);
    if(d.packUrl!==undefined)sfxMeta.packUrl=String(d.packUrl||'');
    if(d.slots&&typeof d.slots==='object')sfxMeta.slots=Object.assign({},sfxMeta.slots,d.slots);
    if(Array.isArray(d.favs))sfxMeta.favs=[...new Set([...d.favs,...sfxMeta.favs])];
    saveSfxMeta();sfxSlotBufs={};sfxBrokenSlots={};
    await sfxSyncAfterLoad('Imported sfx_slots.json');
  }catch(e){setStatus('Bad JSON: '+e.message);}
}
async function sfxInit(){
  const saved=[...(sfxMeta.customItems||[])];
  saved.forEach(c=>{if(!sfxCatalog.find(x=>x.id===c.id))sfxCatalog.push(c);});
  for(const k of Object.keys(sfxMeta.slots||{})){
    const s=sfxMeta.slots[k];
    if(s?.id&&!sfxFindItem(s.id)){
      const r=await sfxIdbGet(s.id);
      if(r?.blob)sfxCatalog.push({id:s.id,key:String(s.name||'').toLowerCase(),name:s.name||k,rawName:s.name||k,folder:'Saved Slot',cat:'Saved',rel:s.rel||'',dur:r.dur||sfxDurCache[s.id]||0,kb:Math.round(r.blob.size/1024),src:'idb'});
    }
    await decodeSlotBuf(k);
  }
  const _hr=await sfxIdbGet('__dir_handle__');if(_hr?.blob)_sfxDirHandle=_hr.blob;
  renderTimeline();if(activeLibTab==='audio')renderLib();
  for(const fid of (sfxMeta.favs||[])){
    if(!sfxFindItem(fid)){
      const r=await sfxIdbGet(fid);
      if(r?.blob)sfxCatalog.push({id:fid,key:String(r.name||'').toLowerCase(),name:r.name||'Favorite',rawName:r.name||'Favorite',folder:'Favorite',cat:'Saved',rel:'',dur:r.dur||sfxDurCache[fid]||0,kb:Math.round(r.blob.size/1024),src:'idb'});
    }
  }
}

function sfxOpenSlotPick(id){sfxUI.pickForId=sfxUI.pickForId===id?'':id;sfxRenderListOnly();}
function sfxRenderListOnly(){
  const lst=$('sfxList'),cnt=$('sfxCount');if(!lst)return;
  let arr=[];
  if(sfxUI.cat==='\u2605 Favs')arr=(sfxMeta.favs||[]).map(sfxFindItem).filter(Boolean);
  else if(sfxUI.cat==='Recent')arr=(sfxMeta.recent||[]).map(sfxFindItem).filter(Boolean);
  else if(sfxUI.cat==='All')arr=sfxCatalog.slice();
  else arr=sfxCatalog.filter(x=>(x.cat||'Other')===sfxUI.cat);
  const q=(sfxUI.q||'').trim().toLowerCase();
  if(q){const toks=q.split(/\s+/).filter(Boolean);arr=arr.filter(x=>{const h=(x.name+' '+x.rawName+' '+x.folder+' '+x.cat).toLowerCase();return toks.every(tk=>h.includes(tk));});}
  if(sfxUI.hideDup&&sfxUI.cat!=='Recent'){
    const score=x=>x.src==='idb'?3:/cinematic/i.test(x.rel||'')?2:/mix\//i.test(x.rel||'')?0:1;
    const best=new Map();
    arr.forEach(x=>{const k=x.key||x.name.toLowerCase(),prev=best.get(k);if(!prev||score(x)>score(prev))best.set(k,x);});
    arr=[...best.values()].sort((a,b)=>a.name.localeCompare(b.name));
  }
  if(sfxUI.dur!=='all'){
    arr=arr.filter(x=>{const d=x.dur||0;if(!d)return true;return sfxUI.dur==='xs'?d<.6:sfxUI.dur==='s'?d<1.5:sfxUI.dur==='m'?(d>=1.5&&d<=5):d>5;});
  }
  if(cnt)cnt.textContent=arr.length+' found';
  if(!sfxCatalog.length){
    lst.innerHTML='<div class="sfx-drop">Click <b>Pick Folder</b> above to load your SFX pack,<br>or drop .mp3 / .wav files right here.</div>';return;
  }
  if(!arr.length){lst.innerHTML='<div class="sfx-drop">No matching sounds.</div>';return;}
  const shown=arr.slice(0,sfxUI.limit||100);
  lst.innerHTML=shown.map(it=>{
    const fav=(sfxMeta.favs||[]).includes(it.id),pl=sfxPlayItemId===it.id;
    const pickBar=sfxUI.pickForId===it.id?`<div class="row" style="width:100%;margin-top:4px;padding-top:4px;border-top:1px solid #333"><select style="flex:1;font-size:.72rem" onchange="if(this.value){sfxAssignSlot(this.value,'${it.id}');sfxUI.pickForId='';sfxRenderListOnly();}"><option value="">Set as Tag...</option>${SFX_SLOTS.map(([k,l])=>`<option value="${k}">${l}</option>`).join('')}</select></div>`:'';
    return `<div class="sfx-row ${pl?'playing':''}" style="flex-wrap:wrap" draggable="true" data-da="sfxitem:${it.id}" onpointerenter="sfxHoverStart('${it.id}')" onpointerleave="sfxHoverCancel()" title="${esc(it.rel||it.rawName)}">
      <div class="row" style="width:100%;gap:7px">
        <button class="sfx-play" onclick="sfxPreviewItem('${it.id}')">${pl?'&#x25A0;':'&#x266A;'}</button>
        <div class="sfx-meta" onclick="sfxPreviewItem('${it.id}')">
          <div class="sfx-title">${esc(it.name)}</div>
          <div class="sfx-sub" data-sfxdur="${it.id}">${esc(it.folder)} &middot; ${sfxFmtDur(it.dur)}</div>
        </div>
        <div class="sfx-act">
          ${sfxUI.assignSlot?`<button class="btn-xs btn-gold" onclick="sfxAssignSlot('${sfxUI.assignSlot}','${it.id}');sfxUI.assignSlot='';sfxUI.tab='slots';renderLib()">Use</button>`:`<button class="sfx-ico ${fav?'star':''}" title="Favorite" onclick="sfxToggleFav('${it.id}')">${fav?'&#x2605;':'&#x2606;'}</button><button class="sfx-ico" title="Set as default Tag" onclick="sfxOpenSlotPick('${it.id}')">&#x21C4;</button><button class="btn-xs btn-acc" title="Add at playhead" onclick="sfxDropAt('${it.id}',currentT)">+</button>`}
        </div>
      </div>${pickBar}
    </div>`;
  }).join('')+(arr.length>shown.length?`<button class="btn-xs" style="width:100%" onclick="sfxUI.limit+=100;sfxRenderListOnly()">Show More (${arr.length-shown.length} left)</button>`:'');
  lst.querySelectorAll('[data-da]').forEach(el=>{el.ondragstart=e=>e.dataTransfer.setData('text/plain',el.dataset.da);});
  sfxProbeVisible(shown);
}
function setShotTDE(shId,f,v){
  const s=getShot(shId);if(!s||isNaN(v))return;pushUndo('Resize Shot');
  const od=Math.max(.2,s.end-s.start),oldEnd=s.end;
  if(f==='start'){s.start=+Math.max(0,v).toFixed(3);s.end=+(s.start+od).toFixed(3);}
  else if(f==='dur'){s.end=+(s.start+Math.max(.2,v)).toFixed(3);}
  else{s.end=+Math.max(s.start+.2,v).toFixed(3);}
  if(_shiftLater&&(f==='dur'||f==='end')){const dl=s.end-oldEnd;if(Math.abs(dl)>.005)state.shots.forEach(x=>{if(x.id!==s.id&&x.start>=oldEnd-.02){x.start=+Math.max(0,x.start+dl).toFixed(3);x.end=+Math.max(x.start+.2,x.end+dl).toFixed(3);}});}
  state.dur=Math.max(state.dur,...state.shots.map(x=>x.end));state.shots.sort((a,b)=>a.start-b.start);
  scheduleSave();renderTimeline();renderInsp();reqRender();
}
function setVfxTDE(shId,vxId,f,v){
  const sh=getShot(shId),vx=sh&&getActVar(sh)?.vfx.find(x=>x.id===vxId);if(!vx||isNaN(v))return;pushUndo();
  const s0=sh.start+(vx.off||0),d=Math.max(.05,vx.dur||.45);
  if(f==='start'){vx.off=+Math.max(0,v-sh.start).toFixed(3);vx.dur=+d.toFixed(3);}
  else if(f==='dur'){vx.dur=+Math.max(.05,v).toFixed(3);}
  else{vx.dur=+Math.max(.05,v-s0).toFixed(3);}
  scheduleSave();renderInsp();reqRender();
}
function setOvTDE(shId,ovId,f,v){
  const sh=getShot(shId),o=sh&&getOv(shId,ovId);if(!o||isNaN(v))return;pushUndo();
  const s0=sh.start+(o.off||0),d=Math.min(o.dur??99,Math.max(.05,sh.end-s0));
  if(f==='start'){o.off=+Math.max(0,v-sh.start).toFixed(3);o.dur=+d.toFixed(3);}
  else if(f==='dur'){o.dur=+Math.max(.05,v).toFixed(3);}
  else{o.dur=+Math.max(.05,v-s0).toFixed(3);}
  scheduleSave();renderTimeline();renderInsp();reqRender();
}
function setSfxTDE(shId,sxId,f,v){
  const sh=getShot(shId),sx=sh&&getActVar(sh)?.sfx.find(x=>x.id===sxId);if(!sx||isNaN(v))return;pushUndo();
  const s0=sh.start+(sx.off||0),d=getSfxDur(sx);
  if(f==='start'){sx.off=+Math.max(0,v-sh.start).toFixed(3);sx.dur=+d.toFixed(3);}
  else if(f==='dur'){sx.dur=+Math.max(.04,v).toFixed(3);}
  else{sx.dur=+Math.max(.04,v-s0).toFixed(3);}
  scheduleSave();renderTimeline();renderInsp();
}
function setSubTDE(cid,f,v){
  const c=state.cues.find(x=>x.id===cid);if(!c||isNaN(v))return;pushUndo();
  const od=Math.max(.1,c.end-c.start);
  if(f==='start'){
    const ns=+Math.max(0,v).toFixed(3),dt=ns-c.start;c.start=ns;c.end=+(ns+od).toFixed(3);
    if(Array.isArray(c.words))c.words.forEach(w=>{w.s=+(Math.max(0,w.s+dt)).toFixed(3);w.e=+(Math.max(w.s+.04,w.e+dt)).toFixed(3);});
  }else if(f==='dur'){c.end=+(c.start+Math.max(.1,v)).toFixed(3);}
  else{c.end=+Math.max(c.start+.1,v).toFixed(3);}
  state.cues.sort((a,b)=>a.start-b.start);state.subCfg.rawSrt=cuesToWordSRT(state.cues);
  scheduleSave();renderTimeline();renderInsp();reqRender();
}
function setAudTDE(kind,id,f,v){
  if(isNaN(v))return;pushUndo();if(kind==='vo')materializeVoClips();else materializeBgmClips();
  const ls=kind==='vo'?state.audioCfg.voClips:state.audioCfg.bgmClips,c=ls.find(x=>x.id===id);if(!c)return;
  if(f==='start'){c.start=+Math.max(0,v).toFixed(3);}
  else if(f==='dur'){c.dur=+Math.max(.1,v).toFixed(3);}
  else{c.dur=+Math.max(.1,v-c.start).toFixed(3);}
  if(c.start+c.dur>state.dur)state.dur=+(c.start+c.dur).toFixed(2);
  scheduleSave();renderTimeline();renderInsp();
}

function fxRenderGridOnly(){
  const g=$('fxGrid');if(!g)return;
  let arr=FX_DEFS.slice();
  if(fxUI.cat==='\u2605 Favs')arr=arr.filter(x=>fxFavs.includes(x[0]));
  else if(fxUI.cat==='Recent')arr=(libMeta.fxRec||[]).map(k=>FX_DEFS.find(x=>x[0]===k)).filter(Boolean);else if(fxUI.cat!=='All')arr=arr.filter(x=>x[2]===fxUI.cat);
  const q=(fxUI.q||'').trim().toLowerCase();
  if(q)arr=arr.filter(x=>(x[0]+' '+x[1]+' '+x[2]).toLowerCase().includes(q));
  if(!arr.length){g.innerHTML='<p class="note">No matching effects.</p>';return;}
  g.innerHTML=arr.map(([id,lbl])=>{
    const fv=fxFavs.includes(id);
    return `<div class="tile" draggable="true" data-da="fx:${id}" onpointerenter="_hoverFX='${id}';reqRender();startTileFXPrev(this,'${id}')" onpointerleave="if(_hoverFX==='${id}'){_hoverFX=null;reqRender();}stopTilePrev(this)" onclick="libTrackRec('fxRec','${id}');_hoverFX=null;applyFXSmart('${id}')" title="Hover to animate, drag onto clip or FX lane">
      <div class="fx-prev"><canvas class="ov-prev-cv" data-fxtp="${id}" width="160" height="100"></canvas></div>
      <button class="tile-del" style="opacity:${fv?1:.6};color:${fv?'var(--gold)':'#ddd'}" onclick="event.stopPropagation();fxToggleFav('${id}')">${fv?'&#x2605;':'&#x2606;'}</button>
      <div class="tile-lbl">${lbl}</div>
    </div>`;
  }).join('');
  g.querySelectorAll('[data-da]').forEach(el=>{el.ondragstart=e=>e.dataTransfer.setData('text/plain',el.dataset.da);});
  paintFXTiles(g);
}
function trRenderGridOnly(){
  const g=$('trGrid');if(!g)return;
  let arr=TR_DEFS.slice();
  if(trUI.cat==='\u2605 Favs')arr=arr.filter(x=>trFavs.includes(x[0]));
  else if(trUI.cat==='Recent')arr=(libMeta.trRec||[]).map(k=>TR_DEFS.find(x=>x[0]===k)).filter(Boolean);else if(trUI.cat!=='All')arr=arr.filter(x=>x[2]===trUI.cat);
  const q=(trUI.q||'').trim().toLowerCase();
  if(q)arr=arr.filter(x=>(x[0]+' '+x[1]+' '+x[2]).toLowerCase().includes(q));
  if(!arr.length){g.innerHTML='<p class="note">No matching transitions.</p>';return;}
  g.innerHTML=arr.map(([id,lbl])=>{
    const fv=trFavs.includes(id);
    return `<div class="tile tr-tile" draggable="true" data-da="tr:${id}" onpointerenter="startTileTRPrev(this,'${id}')" onpointerleave="stopTilePrev(this)" onclick="libTrackRec('trRec','${id}');applyTransCur('${id}')" title="Hover to animate, drag onto seam or clip edge">
      <div class="trans-prev"><canvas class="ov-prev-cv" data-trtp="${id}" width="160" height="100"></canvas></div>
      <button class="tile-del" style="opacity:${fv?1:.6};color:${fv?'var(--gold)':'#ddd'}" onclick="event.stopPropagation();trToggleFav('${id}')">${fv?'&#x2605;':'&#x2606;'}</button>
      <div class="tile-lbl">${lbl}</div>
    </div>`;
  }).join('');
  g.querySelectorAll('[data-da]').forEach(el=>{el.ondragstart=e=>e.dataTransfer.setData('text/plain',el.dataset.da);});
  paintTRTiles(g);
}
function dlStdSRT(){const b=new Blob([cuesToSRT(state.cues)],{type:'text/plain'}),u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=(state.outName||'subs')+'.srt';a.click();setTimeout(()=>URL.revokeObjectURL(u),3000);}
function addCueAtPlayhead(){pushUndo();const c={id:uid('sub'),start:+currentT.toFixed(2),end:+Math.min(state.dur,currentT+1.5).toFixed(2),text:'New caption',disabled:false};if(c.end<=c.start+.1)c.end=+(c.start+1.5).toFixed(2);state.cues.push(c);state.cues.sort((a,b)=>a.start-b.start);state.subCfg.rawSrt=cuesToWordSRT(state.cues);selectItem('sub',c.id,null,false);refreshAll();setStatus('Added caption @ '+c.start.toFixed(2)+'s');}
function deleteTrack(fam,idx){
  if(idx<=0)return;
  const hit=[];
  const collect=a=>(a||[]).forEach(o=>{if((o.lane||0)===idx)hit.push(o);});
  if(fam==='vfx')state.shots.forEach(s=>Object.values(s.variants).forEach(v=>collect(v.overlays)));
  else if(fam==='fx')state.shots.forEach(s=>Object.values(s.variants).forEach(v=>collect(v.vfx)));
  else if(fam==='sfx')state.shots.forEach(s=>Object.values(s.variants).forEach(v=>collect(v.sfx)));
  else if(fam==='vo')collect(getVoClips());
  else if(fam==='bgm')collect(getBgmClips());
  if(hit.length&&!confirm(fam.toUpperCase()+' '+(idx+1)+' has '+hit.length+' clip(s). Move them to Track 1 and remove this track?'))return;
  pushUndo();
  const shf=o=>{const ln=o.lane||0;if(ln===idx)o.lane=0;else if(ln>idx)o.lane=ln-1;};
  if(fam==='vfx'){state.shots.forEach(s=>Object.values(s.variants).forEach(v=>v.overlays.forEach(shf)));state.tracks.vfxCount=Math.max(1,getAllVfxCount()-1);}
  else if(fam==='fx'){state.shots.forEach(s=>Object.values(s.variants).forEach(v=>v.vfx.forEach(shf)));state.tracks.fxCount=Math.max(1,getAllFxCount()-1);}
  else if(fam==='sfx'){state.shots.forEach(s=>Object.values(s.variants).forEach(v=>v.sfx.forEach(shf)));state.tracks.sfxCount=Math.max(1,getAllSfxCount()-1);}
  else if(fam==='vo'){materializeVoClips();state.audioCfg.voClips.forEach(shf);state.tracks.voCount=Math.max(1,getAllVoCount()-1);}
  else if(fam==='bgm'){materializeBgmClips();state.audioCfg.bgmClips.forEach(shf);state.tracks.bgmCount=Math.max(1,getAllBgmCount()-1);}
  ['locks','hides','mutes','solos'].forEach(st=>{const m=state.tracks[st];if(!m)return;const nm={};Object.entries(m).forEach(([k,v])=>{if(!k.startsWith(fam+'_')){nm[k]=v;return;}const n=+k.split('_')[1];if(n<idx)nm[k]=v;else if(n>idx)nm[fam+'_'+(n-1)]=v;});state.tracks[st]=nm;});
  if(state.tracks.names?.[fam])state.tracks.names[fam].splice(idx,1);
  if(state.tracks.colors?.[fam])state.tracks.colors[fam].splice(idx,1);scheduleSave();renderTimeline();reqRender();setStatus('Removed '+fam.toUpperCase()+' '+(idx+1));
}
function drawFullFrameFX(c2,W,H,S,vr,lt,opts){
  runExtraFXPass(c2,W,H,S,vr.vfx||[],lt,'frame',opts);
  (vr.vfx||[]).slice().sort((a,b)=>(a.lane||0)-(b.lane||0)).forEach(vx=>{
    if(vx.disabled||vx.scope!=='frame'||isHidden('fx_'+(vx.lane||0))||lt<vx.off||lt>vx.off+vx.dur)return;
    const vp=clamp((lt-vx.off)/Math.max(.05,vx.dur)),iv=vx.intensity??24,env=Math.sin(vp*Math.PI),tp=vx.type;
    c2.save();
    if(tp==='vignette'){const g=c2.createRadialGradient(W/2,H/2,Math.max(.5,Math.min(W,H)*.22),W/2,H/2,Math.max(W,H)*.72);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,`rgba(0,0,0,${Math.min(.92,(iv/100)*1.4)})`);c2.fillStyle=g;c2.fillRect(0,0,W,H);}
    else if(tp==='red_vig'){const g=c2.createRadialGradient(W/2,H/2,Math.max(.5,W*.2),W/2,H/2,Math.max(W,H)*.65);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,vx.color||'#E53935');c2.globalAlpha=iv/100;c2.fillStyle=g;c2.fillRect(0,0,W,H);}
    else if(tp==='spotlight'){const g=c2.createRadialGradient(W*((vx.fx??50)/100),H*((vx.fy??44)/100),Math.max(.5,Math.min(W,H)*.16),W*((vx.fx??50)/100),H*((vx.fy??44)/100),Math.max(W,H)*.55);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,`rgba(0,0,0,${Math.min(.92,(iv/100)*1.35)})`);c2.fillStyle=g;c2.fillRect(0,0,W,H);}
    else if(tp==='flash'){c2.globalAlpha=(iv/100)*(1-vp);c2.fillStyle=vx.color||'#FFF';c2.fillRect(0,0,W,H);}
    else if(tp==='strobe'&&Math.floor(lt*16)%2===0){c2.fillStyle=`rgba(255,255,255,${(iv/100)*.65})`;c2.fillRect(0,0,W,H);}
    else if(tp==='dim_bg'){c2.fillStyle=`rgba(0,0,0,${Math.min(.88,iv/100)})`;c2.fillRect(0,0,W,H);}
    else if(tp==='warm_grade'){c2.globalCompositeOperation='soft-light';c2.globalAlpha=iv/100;c2.fillStyle='#ff9a2e';c2.fillRect(0,0,W,H);}
    else if(tp==='cool_grade'){c2.globalCompositeOperation='soft-light';c2.globalAlpha=iv/100;c2.fillStyle='#2b9dff';c2.fillRect(0,0,W,H);}
    else if(tp==='color_tint'){c2.globalCompositeOperation='color';c2.globalAlpha=iv/100;c2.fillStyle=vx.color||'#A855F7';c2.fillRect(0,0,W,H);}
    else if(tp==='paper_tex'){c2.globalCompositeOperation='multiply';c2.globalAlpha=(iv/100)*.52;c2.fillStyle='#e6d7b8';c2.fillRect(0,0,W,H);c2.globalCompositeOperation='source-over';c2.globalAlpha=(iv/100)*.2;c2.fillStyle=getGrain(26);c2.fillRect(0,0,W,H);}
    else if(tp==='old_film'){const fk=Math.floor(lt*12);c2.strokeStyle=`rgba(255,245,220,${(iv/100)*.45})`;c2.lineWidth=Math.max(1,1.8*S);for(let i=0;i<4;i++){const sx2=Math.abs(Math.sin(fk*12.7+i*73.1))*W;if((fk+i)%3!==0){c2.beginPath();c2.moveTo(sx2,0);c2.lineTo(sx2+(i%2?8:-8)*S,H);c2.stroke();}}}
    else if(tp==='vhs_track'){const by=((lt*140*S)%(H+80*S))-40*S;c2.fillStyle=`rgba(255,255,255,${(iv/100)*.18})`;c2.fillRect(0,by,W,32*S);c2.fillStyle='rgba(0,0,0,.16)';for(let y=0;y<H;y+=5*S)c2.fillRect(0,y,W,2*S);}
    else if(tp==='scanlines'){c2.fillStyle='rgba(0,0,0,.15)';for(let y=0;y<H;y+=6*S)c2.fillRect(0,y,W,2*S);}
    else if(tp==='crt_curve'){c2.strokeStyle='rgba(0,0,0,.85)';c2.lineWidth=70*S;rrect(c2,-20*S,-20*S,W+40*S,H+40*S,110*S);c2.stroke();}
    else if(tp==='light_leak'){c2.globalCompositeOperation='screen';const lx=W*(.15+.7*Math.sin(lt*1.7)),lg=c2.createRadialGradient(lx,H*.25,10,lx,H*.25,Math.max(W,H)*.62);lg.addColorStop(0,`rgba(255,210,120,${(iv/100)*env})`);lg.addColorStop(1,'rgba(0,0,0,0)');c2.fillStyle=lg;c2.fillRect(0,0,W,H);}
    else if(tp==='film_burn'){c2.globalCompositeOperation='screen';const ba=(iv/100)*env;const bg1=c2.createLinearGradient(0,0,W*.45,0);bg1.addColorStop(0,`rgba(255,110,20,${ba})`);bg1.addColorStop(1,'rgba(0,0,0,0)');c2.fillStyle=bg1;c2.fillRect(0,0,W,H);}
    else if(tp==='glitch_bars'&&!opts.mini){for(let i=0;i<6;i++){const gy=((Math.sin(lt*43+i*9.1)+1)*.5)*H,gh=(10+Math.abs(Math.cos(lt*29+i))*34)*S;c2.fillStyle=i%2?'rgba(0,235,255,.22)':'rgba(255,40,80,.22)';c2.fillRect(0,gy,W,gh);}}
    else if(tp==='letterbox'){const bh=H*(iv/100)*.4;c2.fillStyle='#000';c2.fillRect(0,0,W,bh);c2.fillRect(0,H-bh,W,bh);}
    else if(tp==='snow_dust'){c2.fillStyle=`rgba(255,255,255,${Math.min(.85,(iv/100)*1.1)})`;for(let i=0;i<42;i++){const px=(Math.abs(Math.sin(i*71.3)*W)+Math.sin(lt+i)*26*S+W)%W,py=(Math.abs(Math.cos(i*43.7)*H)+lt*(90+(i%5)*35)*S)%H;c2.beginPath();c2.arc(px,py,(1.5+(i%3)*1.2)*S,0,Math.PI*2);c2.fill();}}
    else if(tp==='embers'){c2.globalCompositeOperation='screen';for(let i=0;i<32;i++){const px=(Math.abs(Math.sin(i*57.1)*W)+Math.sin(lt*2+i)*35*S+W)%W,py=H-((Math.abs(Math.cos(i*39.3)*H)+lt*(140+(i%4)*55)*S)%H);c2.fillStyle=i%2?`rgba(255,140,30,${iv/100})`:`rgba(255,220,80,${iv/100})`;c2.beginPath();c2.arc(px,py,(2+(i%3)*1.5)*S,0,Math.PI*2);c2.fill();}}
    c2.restore();
  });
}
const _slotPeakCache={};