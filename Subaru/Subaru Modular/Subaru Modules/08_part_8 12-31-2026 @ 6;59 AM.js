function getKFList(kind,id,shId){
  if(kind==='shot'){const s=getShot(id);return s?getActVar(s).bg.kfs:null;}
  const o=getOv(shId||activeShotId,id);return o?o.kfs:null;
}
function renderKFPanel(kind,id,shId,kfs){
  if(!Array.isArray(kfs)||!kfs.length)return '';
  const shArg=shId?"'"+shId+"'":'null';
  const rows=kfs.map((k,i)=>`<div class="row" style="gap:3px;flex-wrap:nowrap">
    <span class="tag" style="min-width:44px;text-align:center;font-size:.66rem">${esc(k.prop)}</span>
    <input type="number" step="0.05" min="0" value="${(+k.t||0).toFixed(2)}" style="width:52px;padding:2px 4px;font-size:.72rem" title="Time in clip (s)" onchange="kfSet('${kind}','${id}',${shArg},${i},'t',+this.value)"/>
    <input type="number" step="0.05" value="${k.v}" style="width:52px;padding:2px 4px;font-size:.72rem" title="Value" onchange="kfSet('${kind}','${id}',${shArg},${i},'v',+this.value)"/>
    <select style="width:62px;padding:2px;font-size:.7rem" onchange="kfSet('${kind}','${id}',${shArg},${i},'ease',this.value)"><option value="smooth" ${(k.ease||'smooth')==='smooth'?'selected':''}>Smooth</option><option value="lin" ${k.ease==='lin'?'selected':''}>Linear</option><option value="pop" ${k.ease==='pop'?'selected':''}>Pop</option></select>
    <button class="btn-xs" title="Jump to keyframe" onclick="kfGo('${kind}','${id}',${shArg},${i})">Go</button>
    <button class="btn-xs btn-red" title="Delete keyframe" onclick="kfDel('${kind}','${id}',${shArg},${i})">&times;</button>
  </div>`).join('');
  return `<div class="blk" style="gap:4px"><div class="lr"><b style="font-size:.74rem;color:var(--acc)">Keyframes (${kfs.length})</b><button class="btn-xs btn-red" onclick="kfClear('${kind}','${id}',${shArg})">Clear</button></div>${rows}</div>`;
}
function kfSet(kind,id,shId,idx,f,val){const ls=getKFList(kind,id,shId);if(!ls||!ls[idx])return;pushUndo();ls[idx][f]=f==='t'?+Math.max(0,val||0).toFixed(3):val;scheduleSave();renderTimeline();reqRender();}
function kfDel(kind,id,shId,idx){const ls=getKFList(kind,id,shId);if(!ls)return;pushUndo();ls.splice(idx,1);scheduleSave();renderTimeline();renderInsp();reqRender();}
function kfClear(kind,id,shId){pushUndo();if(kind==='shot'){const s=getShot(id);if(s)getActVar(s).bg.kfs=[];}else{const o=getOv(shId||activeShotId,id);if(o)o.kfs=[];}scheduleSave();renderTimeline();renderInsp();reqRender();}
function kfGo(kind,id,shId,idx){const ls=getKFList(kind,id,shId);if(!ls||!ls[idx])return;const sh=getShot(shId||id);if(!sh)return;const off=kind==='ov'?(getOv(sh.id,id)?.off||0):0;goTo(sh.start+off+(+ls[idx].t||0),kind,id);}
function bindKFDrag(el,kind,id,shId,kfs,clipDur){
  el.querySelectorAll('.tl-kf[data-kfi]').forEach(kd=>{
    const ki=+kd.dataset.kfi;
    kd.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();kfDel(kind,id,shId,ki);};
    kd.onpointerdown=e=>{
      e.stopPropagation();e.preventDefault();
      const rect=el.getBoundingClientRect(),w=Math.max(16,rect.width),k=kfs[ki];if(!k)return;
      pushUndo();
      const mv=me=>{const u=clamp((me.clientX-rect.left)/w,0,1);k.t=+(u*clipDur).toFixed(3);kd.style.left=(u*100)+'%';reqRender(true);};
      const up=()=>{window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);scheduleSave();renderTimeline();renderInsp();reqRender();};
      window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);
    };
  });
}
let _mqJustDid=false;
function bindTLMarquee(lanesWrap){
  lanesWrap.onpointerdown=e=>{
    if(e.button!==0||!e.target.classList.contains('tl-lane'))return;
    const x0=e.clientX,y0=e.clientY;let box=null,active=false;
    const mv=me=>{
      if(!active&&Math.hypot(me.clientX-x0,me.clientY-y0)<6)return;
      if(!active){active=true;box=document.createElement('div');box.className='tl-mq';document.body.appendChild(box);}
      const l=Math.min(x0,me.clientX),t=Math.min(y0,me.clientY),w=Math.abs(me.clientX-x0),h=Math.abs(me.clientY-y0);
      box.style.left=l+'px';box.style.top=t+'px';box.style.width=w+'px';box.style.height=h+'px';
    };
    const up=me=>{
      window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);
      if(!active){return;}
      _mqJustDid=true;setTimeout(()=>{_mqJustDid=false;},60);
      const r=box.getBoundingClientRect();box.remove();
      const hits=[];
      lanesWrap.querySelectorAll('.tl-item[data-id]').forEach(el=>{
        const er=el.getBoundingClientRect();
        if(er.right>=r.left&&er.left<=r.right&&er.bottom>=r.top&&er.top<=r.bottom){
          hits.push({kind:el.dataset.kind,id:el.dataset.id,shId:el.dataset.shid||null});
        }
      });
      if(hits.length){
        sel={kind:hits[0].kind,id:hits[0].id,shId:hits[0].shId||activeShotId,extraIds:hits.slice(1).map(h=>h.id),extraRefs:hits.slice(1)};
        setStatus('Selected '+hits.length+' clip(s) - drag any to move together, Del to remove');
      }else sel={kind:'none',id:null,shId:null,extraIds:[],extraRefs:[]};
      renderTimeline();renderInsp();
    };
    window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);
  };
}
function shiftSelectedExtras(dt,skipId,skipGrp){
  if(Math.abs(dt)<.002)return;
  const refs=[{kind:sel.kind,id:sel.id,shId:sel.shId},...(sel.extraRefs||[])];
  const seen=new Set([skipId]);
  refs.forEach(r=>{
    if(!r?.id||seen.has(r.id))return;seen.add(r.id);
    if(r.kind==='shot'){const s=getShot(r.id);if(s&&(!skipGrp||s.grp!==skipGrp)){s.start=+Math.max(0,s.start+dt).toFixed(3);s.end=+Math.max(s.start+.2,s.end+dt).toFixed(3);}}
    else if(r.kind==='sub'){const c=state.cues.find(x=>x.id===r.id);if(c&&(!skipGrp||c.grp!==skipGrp)){c.start=+Math.max(0,c.start+dt).toFixed(3);c.end=+Math.max(c.start+.1,c.end+dt).toFixed(3);if(Array.isArray(c.words))c.words.forEach(w=>{w.s=+Math.max(0,w.s+dt).toFixed(3);w.e=+Math.max(w.s+.04,w.e+dt).toFixed(3);});}}
    else if(r.kind==='vo'){materializeVoClips();const c=state.audioCfg.voClips.find(x=>x.id===r.id);if(c)c.start=+Math.max(0,c.start+dt).toFixed(3);}
    else if(r.kind==='bgm'){materializeBgmClips();const c=state.audioCfg.bgmClips.find(x=>x.id===r.id);if(c)c.start=+Math.max(0,c.start+dt).toFixed(3);}
    else if(r.kind==='ov'||r.kind==='fx'||r.kind==='sfx'){
      const sh=getShot(r.shId);if(!sh)return;const vr=getActVar(sh),arr=r.kind==='ov'?vr.overlays:r.kind==='fx'?vr.vfx:vr.sfx;
      const it=arr.find(x=>x.id===r.id);if(!it||(skipGrp&&it.grp===skipGrp))return;
      const absT=Math.max(0,sh.start+(it.off||0)+dt),dst=state.shots.find(x=>absT>=x.start&&absT<x.end)||sh;
      if(dst.id!==sh.id){const idx=arr.indexOf(it);if(idx>=0)arr.splice(idx,1);it.off=+Math.max(0,absT-dst.start).toFixed(3);const dArr=r.kind==='ov'?getActVar(dst).overlays:r.kind==='fx'?getActVar(dst).vfx:getActVar(dst).sfx;dArr.push(it);r.shId=dst.id;}
      else it.off=+Math.max(0,it.off+dt).toFixed(3);
    }
  });
  state.shots.sort((a,b)=>a.start-b.start);state.cues.sort((a,b)=>a.start-b.start);state.subCfg.rawSrt=cuesToWordSRT(state.cues);
}
function deleteExtraRefs(){
  (sel.extraRefs||[]).forEach(r=>{
    if(!r?.id)return;
    if(r.kind==='shot'&&state.shots.length>1)state.shots=state.shots.filter(s=>s.id!==r.id);
    else if(r.kind==='ov'){const v=getActVar(getShot(r.shId));if(v)v.overlays=v.overlays.filter(o=>o.id!==r.id);}
    else if(r.kind==='fx'){const v=getActVar(getShot(r.shId));if(v)v.vfx=v.vfx.filter(x=>x.id!==r.id);}
    else if(r.kind==='sfx'){const v=getActVar(getShot(r.shId));if(v)v.sfx=v.sfx.filter(x=>x.id!==r.id);}
    else if(r.kind==='sub')state.cues=state.cues.filter(c=>c.id!==r.id);
    else if(r.kind==='vo'){materializeVoClips();state.audioCfg.voClips=state.audioCfg.voClips.filter(c=>c.id!==r.id);}
    else if(r.kind==='bgm'){materializeBgmClips();state.audioCfg.bgmClips=state.audioCfg.bgmClips.filter(c=>c.id!==r.id);}
  });
  state.subCfg.rawSrt=cuesToWordSRT(state.cues);sel.extraRefs=[];sel.extraIds=[];
}
function openCompareModal(shId){
  const sh=getShot(shId)||getShot(activeShotId)||state.shots[0];if(!sh)return;
  const keys=Object.keys(sh.variants);$('cmpTitle').textContent='Compare Variants: '+sh.name;
  const cw=360,ch=Math.round(cw*(state.h/state.w)),atT=clamp(currentT,sh.start,Math.max(sh.start,sh.end-.02));
  $('cmpGrid').innerHTML=keys.map(k=>{
    const v=sh.variants[k],on=sh.active===k;
    return `<div class="cmp-card ${on?'on':''}" onclick="setVar('${sh.id}','${k}');$('cmpModal').classList.remove('on')">
      <canvas id="cmp-c-${k}" width="${cw}" height="${ch}"></canvas>
      <div class="lr"><b style="color:${on?'var(--gold)':'#fff'}">${k}${v.label&&v.label!==k?' - '+esc(v.label):''}</b><button class="btn-xs ${on?'btn-gold':'btn-acc'}">${on?'Active':'Use '+k}</button></div>
      <div class="mut" style="font-size:.69rem">${v.overlays.length} VFX &middot; ${v.vfx.length} FX &middot; ${v.sfx.length} SFX</div>
    </div>`;
  }).join('');
  $('cmpModal').classList.add('on');
  keys.forEach(k=>{const cv=$('cmp-c-'+k);if(cv){const cx=cv.getContext('2d');renderShotFrame(cx,cw,ch,sh,sh.variants[k],atT,{mini:true});drawSubtitles(cx,cw,ch,atT,false);}});
}
$('cmpVarBtn').onclick=()=>openCompareModal(activeShotId);
// === .bak26 (Part 3/3): Masks+Feather, Speed Ramps, Clean Cover, Clone Moment, Safe UI ===
let mockMode=0;
function applyMockOverlay(){
  const el=$('shortsMock'),bt=$('shortsMockBtn');if(!el||!bt)return;
  el.classList.toggle('on',mockMode>0);bt.classList.toggle('btn-on',mockMode>0);
  bt.textContent=['Safe UI','Shorts UI','Reels UI','TikTok UI'][mockMode]||'Safe UI';
  const _mh=esc((typeof state.uiHandle==='string'?state.uiHandle:'').trim()||'@YourChannel'),_mt=esc((state.title||'Your Video Title').slice(0,44));if(mockMode===1)el.innerHTML='<div class="sm-top"><span>Shorts</span><span>Q  &#x22EE;</span></div><div class="sm-r"><b>&#x2665;</b><span>Like</span><b>&#x1F4AC;</b><span>Reply</span><b>&#x27A4;</b><span>Share</span></div><div class="sm-bot"><b>'+_mh+'</b> [Subscribe]<br>'+_mt+'</div><div class="sm-bar"><i></i></div>';
  else if(mockMode===2)el.innerHTML='<div class="sm-top"><span>Reels</span><span>&#x25CE;</span></div><div class="sm-r" style="bottom:16%"><b>&#x2661;</b><span>12K</span><b>&#x25CB;</b><span>420</span><b>&#x27A4;</b><span>Send</span></div><div class="sm-bot" style="bottom:7%"><b>'+_mh+'</b> &middot; Follow<br>'+_mt+'</div>';
  else if(mockMode===3)el.innerHTML='<div class="sm-top" style="justify-content:center;gap:16px"><span style="opacity:.55">Following</span><span>For You</span></div><div class="sm-r" style="bottom:18%;gap:13px"><b>+</b><span></span><b>&#x2665;</b><span>48K</span><b>&#x1F4AC;</b><span>910</span><b>&#x2605;</b><span>Save</span></div><div class="sm-bot" style="bottom:8%;right:22%"><b>'+_mh+'</b><br>'+_mt+'</div><div class="sm-bar"><i style="width:35%;background:#fff"></i></div>';
}
function evalRampFrac(p,ramp){
  p=clamp(p,0,1);
  if(ramp==='fast_slow')return 1-Math.pow(1-p,2.2);
  if(ramp==='slow_fast')return Math.pow(p,2.2);
  if(ramp==='dip')return p+Math.sin(p*Math.PI*2)*.145;
  return p;
}
function evalRampRate(p,ramp){
  p=clamp(p,0,1);
  if(ramp==='fast_slow')return 2.2*Math.pow(1-p,1.2);
  if(ramp==='slow_fast')return 2.2*Math.pow(p,1.2);
  if(ramp==='dip')return 1+.91*Math.cos(p*Math.PI*2);
  return 1;
}
const mskBuf=document.createElement('canvas'),mskCtx=mskBuf.getContext('2d');
function applyOvMaskPath(c2,bw,bh,mask,rad){
  c2.beginPath();
  if(mask==='circle')c2.arc(0,0,Math.min(bw,bh)/2,0,Math.PI*2);
  else if(mask==='rounded')rrect(c2,-bw/2,-bh/2,bw,bh,Math.min(bw,bh)*.14);
  else if(mask==='wipeL')c2.rect(-bw/2,-bh/2,bw/2,bh);
  else if(mask==='wipeR')c2.rect(0,-bh/2,bw/2,bh);
  else rrect(c2,-bw/2,-bh/2,bw,bh,rad);
}
function drawOvMaskedFeathered(c2,el,sx,sy,sw,sh,bw,bh,S,mask,feather,rad){
  const iw=Math.max(4,Math.ceil(bw)),ih=Math.max(4,Math.ceil(bh));
  if(mskBuf.width!==iw)mskBuf.width=iw;if(mskBuf.height!==ih)mskBuf.height=ih;
  const fPx=Math.max(1,feather*S);
  mskCtx.save();mskCtx.clearRect(0,0,iw,ih);mskCtx.translate(iw/2,ih/2);
  mskCtx.filter='blur('+fPx.toFixed(1)+'px)';mskCtx.fillStyle='#FFFFFF';
  const sb=Math.max(4,iw-fPx*3.2),sh2=Math.max(4,ih-fPx*3.2);
  applyOvMaskPath(mskCtx,sb,sh2,mask,rad);mskCtx.fill();
  mskCtx.filter='none';mskCtx.globalCompositeOperation='source-in';
  mskCtx.drawImage(el,sx,sy,sw,sh,-iw/2,-ih/2,iw,ih);
  mskCtx.restore();
  c2.drawImage(mskBuf,-bw/2,-bh/2,bw,bh);
}
function drawShotFeatherMask(c2,W,H,S,mask,feather){
  const fPx=Math.max(4,feather*2.2*S);
  c2.save();c2.beginPath();c2.rect(-fPx,-fPx,W+fPx*2,H+fPx*2);
  if(mask==='rounded')rrect(c2,W*.04,H*.04,W*.92,H*.92,Math.min(W,H)*.06);
  else if(mask==='circle')c2.arc(W/2,H/2,Math.min(W,H)*.42,0,Math.PI*2);
  else if(mask==='wipeL')c2.rect(0,0,W*.5,H);
  else if(mask==='wipeR')c2.rect(W*.5,0,W*.5,H);
  c2.strokeStyle='#0B0B10';c2.lineWidth=fPx*1.6;
  if(typeof c2.filter==='string')c2.filter='blur('+Math.round(fPx*.55)+'px)';
  c2.stroke();c2.filter='none';c2.restore();
}
function exportCleanCoverPNG(){
  const prevStyle=state.subCfg.style,prevCrop=_cropMode;
  try{
    _cropMode=false;state.subCfg.style='off';render(currentT,false,true);
    const a=document.createElement('a');a.href=canvas.toDataURL('image/png');
    a.download=(state.outName||'pagetwo')+'_cover.png';a.click();
    setStatus('Exported clean cover PNG (captions hidden)!');
  }finally{state.subCfg.style=prevStyle;_cropMode=prevCrop;reqRender();}
}
function cloneWholeMoment(shId){
  const sh=getShot(shId)||getShot(activeShotId);if(!sh)return;
  pushUndo();
  const endT=state.shots.length?Math.max(...state.shots.map(s=>s.end)):0;
  const dt=+(endT-sh.start).toFixed(3),gId=uid('grp');
  const ns=remapShot(sh,null);ns.name=sh.name+' (Moment)';ns.start=+endT.toFixed(3);ns.end=+(endT+(sh.end-sh.start)).toFixed(3);ns.grp=gId;
  state.shots.push(ns);
  const ovCues=state.cues.filter(c=>c.end>sh.start+.05&&c.start<sh.end-.05);
  ovCues.forEach(c=>{
    const nc=clone(c);nc.id=uid('sub');nc.grp=gId;
    nc.start=+Math.max(0,c.start+dt).toFixed(3);nc.end=+Math.max(nc.start+.1,c.end+dt).toFixed(3);
    if(Array.isArray(nc.words))nc.words.forEach(w=>{w.s=+Math.max(0,w.s+dt).toFixed(3);w.e=+Math.max(w.s+.04,w.e+dt).toFixed(3);});
    state.cues.push(nc);
  });
  state.shots.sort((a,b)=>a.start-b.start);state.cues.sort((a,b)=>a.start-b.start);
  state.subCfg.rawSrt=cuesToWordSRT(state.cues);
  state.dur=Math.max(state.dur,ns.end);
  activeShotId=ns.id;selectItem('shot',ns.id,ns.id,false);currentT=ns.start+.05;
  scheduleSave();refreshAll();setStatus('Cloned whole moment (+'+ovCues.length+' captions)!');
}
$('mCoverBtn').onclick=exportCleanCoverPNG;
$('coverBtn').onclick=exportCleanCoverPNG;
// === .bak27: Auto-Pack Tracks on Upload + Reliable Pointer-Event Track Reorder ===
function autoPackLaneArr(items,getSpan){
  const used=[],eps=.02;let mx=0;
  const collides=(ln,s0,e0)=>(used[ln]||[]).some(u=>s0<u.e-eps&&e0>u.s+eps);
  (items||[]).forEach(it=>{
    const sp=getSpan(it),s0=sp[0],e0=Math.max(s0+.05,sp[1]);
    let ln=Math.max(0,Math.floor(+it.lane||0));
    if(collides(ln,s0,e0)){ln=0;while(collides(ln,s0,e0))ln++;}
    it.lane=ln;if(!used[ln])used[ln]=[];used[ln].push({s:s0,e:e0});
    if(ln>mx)mx=ln;
  });
  return mx+1;
}
function autoPackAllTracks(st){
  if(!st||!Array.isArray(st.shots))return;
  if(!st.tracks)st.tracks={vfxCount:1,fxCount:1,sfxCount:1,voCount:1,bgmCount:1,audCount:2,locks:{},hides:{},mutes:{},solos:{}};
  let mxV=1,mxF=1,mxS=1;
  st.shots.forEach(sh=>{
    const sd=Math.max(.1,sh.end-sh.start);
    Object.values(sh.variants||{}).forEach(v=>{
      if(v.overlays?.length)mxV=Math.max(mxV,autoPackLaneArr(v.overlays,o=>{const s0=Math.max(0,+o.off||0),d=Math.min(o.dur??99,Math.max(.05,sd-s0));return[s0,s0+d];}));
      if(v.vfx?.length)mxF=Math.max(mxF,autoPackLaneArr(v.vfx,x=>{const s0=Math.max(0,+x.off||0);return[s0,Math.min(sd,s0+Math.max(.08,+x.dur||.45))];}));
      if(v.sfx?.length)mxS=Math.max(mxS,autoPackLaneArr(v.sfx,x=>{const s0=Math.max(0,+x.off||0),d=x.dur>0?+x.dur:(BUILTIN_SFX_DUR[x.kind]||.25);return[s0,s0+Math.max(.05,d)];}));
    });
  });
  let mxVo=1,mxBgm=1;
  if(st.audioCfg?.voClips?.length)mxVo=Math.max(mxVo,autoPackLaneArr(st.audioCfg.voClips,c=>[Math.max(0,+c.start||0),(+c.start||0)+Math.max(.1,+c.dur||1)]));
  if(st.audioCfg?.bgmClips?.length)mxBgm=Math.max(mxBgm,autoPackLaneArr(st.audioCfg.bgmClips,c=>[Math.max(0,+c.start||0),(+c.start||0)+Math.max(.1,+c.dur||1)]));
  st.tracks.vfxCount=Math.max(st.tracks.vfxCount||1,mxV);
  st.tracks.fxCount=Math.max(st.tracks.fxCount||1,mxF);
  st.tracks.sfxCount=Math.max(st.tracks.sfxCount||1,mxS);
  st.tracks.voCount=Math.max(st.tracks.voCount||1,mxVo);
  st.tracks.bgmCount=Math.max(st.tracks.bgmCount||1,mxBgm);
}
function moveTrackLane(fam,fromIdx,toIdx){
  if(fromIdx===toIdx||fromIdx<0||toIdx<0)return;
  pushUndo();
  const mapLn=ln=>{
    ln=Math.max(0,+ln||0);
    if(ln===fromIdx)return toIdx;
    if(fromIdx<toIdx&&ln>fromIdx&&ln<=toIdx)return ln-1;
    if(fromIdx>toIdx&&ln>=toIdx&&ln<fromIdx)return ln+1;
    return ln;
  };
  const ap=o=>{o.lane=mapLn(o.lane||0);};
  if(fam==='vfx')state.shots.forEach(s=>Object.values(s.variants).forEach(v=>v.overlays.forEach(ap)));
  else if(fam==='fx')state.shots.forEach(s=>Object.values(s.variants).forEach(v=>v.vfx.forEach(ap)));
  else if(fam==='sfx')state.shots.forEach(s=>Object.values(s.variants).forEach(v=>v.sfx.forEach(ap)));
  else if(fam==='vo'){materializeVoClips();state.audioCfg.voClips.forEach(ap);}
  else if(fam==='bgm'){materializeBgmClips();state.audioCfg.bgmClips.forEach(ap);}
  ['locks','hides','mutes','solos'].forEach(st=>{
    const m=state.tracks[st];if(!m)return;
    const nm={};
    Object.entries(m).forEach(([k,v])=>{
      if(v===undefined)return;
      if(!k.startsWith(fam+'_')){nm[k]=v;return;}
      const oldI=parseInt(k.slice(fam.length+1),10);
      nm[isNaN(oldI)?k:(fam+'_'+mapLn(oldI))]=v;
    });
    state.tracks[st]=nm;
  });
  scheduleSave();renderTimeline();reqRender();
  setStatus('Moved '+fam.toUpperCase()+' '+(fromIdx+1)+' -> '+(toIdx+1));
}
let _trkDragActive=null;
let _flashTrack=null,_flashTimer=null;
const TRK_PAL={vfx:['#d8b4fe','#f472b6','#60a5fa','#a78bfa','#34d399','#fbbf24','#e879f9','#38bdf8'],fx:['#fdba74','#fb923c','#fcd34d','#fca5a5','#fde047','#f97316'],sfx:['#fda4af','#fb7185','#f9a8d4','#f43f5e','#fecdd3'],vo:['#38bdf8','#60a5fa','#22d3ee','#818cf8'],bgm:['#4ade80','#2ee66b','#34d399','#a3e635']};
function getTrackFamCnt(fam){return fam==='vfx'?getAllVfxCount():fam==='fx'?getAllFxCount():fam==='sfx'?getAllSfxCount():fam==='vo'?getAllVoCount():getAllBgmCount();}
function getTrackLabel(fam,idx,cnt){
  const n=state.tracks?.names?.[fam];
  if(Array.isArray(n)&&n[idx])return n[idx];
  const base=fam.toUpperCase();
  if((fam==='vo'||fam==='bgm')&&(cnt||getTrackFamCnt(fam))<=1)return base;
  return base+' '+(idx+1);
}
function getTrackColor(fam,idx){
  const c=state.tracks?.colors?.[fam];
  if(Array.isArray(c)&&c[idx])return c[idx];
  const pal=TRK_PAL[fam]||['#999'];return pal[idx%pal.length];
}
function ensureTrackMeta(fam,cnt){
  state.tracks.names=state.tracks.names||{};
  state.tracks.colors=state.tracks.colors||{};
  if(!Array.isArray(state.tracks.names[fam]))state.tracks.names[fam]=[];
  if(!Array.isArray(state.tracks.colors[fam]))state.tracks.colors[fam]=[];
  const pal=TRK_PAL[fam]||['#999'];
  for(let i=0;i<cnt;i++){
    if(!state.tracks.names[fam][i])state.tracks.names[fam][i]=fam.toUpperCase()+' '+(i+1);
    if(!state.tracks.colors[fam][i])state.tracks.colors[fam][i]=pal[i%pal.length];
  }
}
function renameTrack(fam,idx){
  const cnt=getTrackFamCnt(fam),cur=getTrackLabel(fam,idx,cnt);
  const nv=(prompt('Rename track:',cur)||'').trim();if(!nv)return;
  pushUndo();ensureTrackMeta(fam,cnt);
  state.tracks.names[fam][idx]=nv.slice(0,16);
  scheduleSave();renderTimeline();renderInsp();
  setStatus('Renamed track to "'+nv.slice(0,16)+'"');
}
function applyTrackLaneOrder(fam,oldToNew,movedOldIdx){
  pushUndo();
  const cnt=getTrackFamCnt(fam);
  ensureTrackMeta(fam,cnt);
  const nNames=[],nCols=[];
  for(let i=0;i<cnt;i++){
    const ni=oldToNew[i]!==undefined?oldToNew[i]:i;
    nNames[ni]=state.tracks.names[fam][i];
    nCols[ni]=state.tracks.colors[fam][i];
  }
  state.tracks.names[fam]=nNames;
  state.tracks.colors[fam]=nCols;
  if(movedOldIdx!==undefined&&oldToNew[movedOldIdx]!==undefined){
    _flashTrack={fam,idx:oldToNew[movedOldIdx]};
    clearTimeout(_flashTimer);
    _flashTimer=setTimeout(()=>{_flashTrack=null;document.querySelectorAll('.trk-flash').forEach(x=>x.classList.remove('trk-flash'));},600);
  }
  const ap=o=>{const cur=Math.max(0,+o.lane||0);if(oldToNew[cur]!==undefined)o.lane=oldToNew[cur];};
  if(fam==='vfx')state.shots.forEach(s=>Object.values(s.variants).forEach(v=>v.overlays.forEach(ap)));
  else if(fam==='fx')state.shots.forEach(s=>Object.values(s.variants).forEach(v=>v.vfx.forEach(ap)));
  else if(fam==='sfx')state.shots.forEach(s=>Object.values(s.variants).forEach(v=>v.sfx.forEach(ap)));
  else if(fam==='vo'){materializeVoClips();state.audioCfg.voClips.forEach(ap);}
  else if(fam==='bgm'){materializeBgmClips();state.audioCfg.bgmClips.forEach(ap);}
  ['locks','hides','mutes','solos'].forEach(st=>{
    const m=state.tracks[st];if(!m)return;const nm={};
    Object.entries(m).forEach(([k,v])=>{
      if(v===undefined)return;
      if(!k.startsWith(fam+'_')){nm[k]=v;return;}
      const oi=parseInt(k.slice(fam.length+1),10);
      nm[(!isNaN(oi)&&oldToNew[oi]!==undefined)?(fam+'_'+oldToNew[oi]):k]=v;
    });
    state.tracks[st]=nm;
  });
  scheduleSave();renderTimeline();reqRender();
}
function nudgeTrackRow(fam,idx,visDelta){
  const desc=(fam==='vfx'||fam==='fx');
  const cnt=fam==='vfx'?getAllVfxCount():fam==='fx'?getAllFxCount():fam==='sfx'?getAllSfxCount():fam==='vo'?getAllVoCount():getAllBgmCount();
  if(cnt<2)return;
  const ord=[];for(let i=0;i<cnt;i++)ord.push(desc?(cnt-1-i):i);
  const pos=ord.indexOf(idx),to=pos+visDelta;
  if(pos<0||to<0||to>=ord.length)return;
  const next=ord.slice(),moved=next.splice(pos,1)[0];next.splice(to,0,moved);
  const oldToNew={};next.forEach((oldIdx,p)=>{oldToNew[oldIdx]=desc?(cnt-1-p):p;});
  const nm=getTrackLabel(fam,idx,cnt);
  applyTrackLaneOrder(fam,oldToNew,idx);
  setStatus('Moved '+nm+(visDelta<0?' up':' down'));
}
function bindTrackHeaderDrag(heads){
  const clearG=()=>{
    if(_trkDragActive?.ghost)_trkDragActive.ghost.remove();
    document.querySelectorAll('.th-row.drag-over,.th-row.drag-over-bot,.th-row.drag-src').forEach(x=>x.classList.remove('drag-over','drag-over-bot','drag-src'));
    _trkDragActive=null;
  };
  heads.querySelectorAll('.th-row[data-th-fam]').forEach(row=>{
    row.onpointerdown=ev=>{
      if(ev.button!==0||ev.target.closest('button'))return;
      ev.preventDefault();clearG();
      const fam=row.dataset.thFam,fromIdx=+row.dataset.thIdx,lbl=row.dataset.thLbl||(fam.toUpperCase()+' '+(fromIdx+1));
      const sameRows=[...heads.querySelectorAll('.th-row[data-th-fam="'+fam+'"]')];
      if(sameRows.length<2)return;
      const desc=(fam==='vfx'||fam==='fx');
      const ord=sameRows.map(r=>+r.dataset.thIdx);
      const fromPos=ord.indexOf(fromIdx);if(fromPos<0)return;
      const y0=ev.clientY;let started=false,ghost=null,slot=fromPos;
      const mv=me=>{
        if(!started&&Math.abs(me.clientY-y0)<5)return;
        if(!started){
          started=true;row.classList.add('drag-src');
          ghost=document.createElement('div');ghost.className='trk-ghost';ghost.textContent='Moving '+lbl;
          document.body.appendChild(ghost);_trkDragActive={ghost};
        }
        ghost.style.left=(me.clientX+14)+'px';ghost.style.top=(me.clientY-14)+'px';
        sameRows.forEach(r=>r.classList.remove('drag-over','drag-over-bot'));
        slot=sameRows.length;
        for(let i=0;i<sameRows.length;i++){
          const rr=sameRows[i].getBoundingClientRect();
          if(me.clientY<(rr.top+rr.bottom)/2){slot=i;break;}
        }
        const ins=slot>fromPos?slot-1:slot;
        if(ins!==fromPos){
          if(slot<sameRows.length)sameRows[slot].classList.add('drag-over');
          else sameRows[sameRows.length-1].classList.add('drag-over-bot');
        }
      };
      const fin=()=>{
        window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',fin);
        window.removeEventListener('pointercancel',fin);window.removeEventListener('blur',fin);
        const ins=slot>fromPos?slot-1:slot;
        const doMove=started&&ins!==fromPos;
        clearG();
        if(doMove){
          const next=ord.slice(),mvIt=next.splice(fromPos,1)[0];next.splice(ins,0,mvIt);
          const oldToNew={};next.forEach((oldIdx,p)=>{oldToNew[oldIdx]=desc?(sameRows.length-1-p):p;});
          applyTrackLaneOrder(fam,oldToNew,fromIdx);
          setStatus('Moved '+lbl);
        }
      };
      window.addEventListener('pointermove',mv);window.addEventListener('pointerup',fin);
      window.addEventListener('pointercancel',fin);window.addEventListener('blur',fin);
    };
  });
}
// === .bak28: Per-Element Effects & Transitions + Dynamic Effects Tab ===
const elFxBuf=document.createElement('canvas'),elFxCtx=elFxBuf.getContext('2d');
const subFxBuf=document.createElement('canvas'),subFxCtx=subFxBuf.getContext('2d');
function fxBadgeHtml(ls){return Array.isArray(ls)&&ls.length?`<span class="fx-bdg">FX${ls.length>1?'x'+ls.length:''}</span>`:'';}
function getElemFXOwner(kind,id,shId){
  if(kind==='shot'){const s=getShot(id||shId);return s?{list:getActVar(s).bg.fxList||(getActVar(s).bg.fxList=[]),dur:Math.max(.2,s.end-s.start),start:s.start,label:s.name}:null;}
  if(kind==='ov'){const s=getShot(shId||activeShotId),o=s&&getOv(s.id,id);return o?{list:o.fxList||(o.fxList=[]),dur:Math.min(o.dur??99,Math.max(.2,s.end-(s.start+(o.off||0)))),start:s.start+(o.off||0),label:o.name}:null;}
  if(kind==='sub'){const c=state.cues.find(x=>x.id===id);return c?{list:c.fxList||(c.fxList=[]),dur:Math.max(.1,c.end-c.start),start:c.start,label:'Subtitle'}:null;}
  return null;
}
function attachFXToElem(kind,id,shId,fxType){
  const ow=getElemFXOwner(kind,id,shId);if(!ow)return;
  pushUndo();
  const vx=mkVfx({id:uid('efx'),type:fxType,name:fxType,off:0,dur:+ow.dur.toFixed(2),intensity:24,color:'#FFFFFF',disabled:false});
  ow.list.push(vx);
  selectItem(kind,id,shId||activeShotId,false);
  activeInspTab='effects';
  scheduleSave();renderTimeline();renderInsp();reqRender();
  setStatus('Applied "'+fxType+'" to '+ow.label+' (see Effects tab)');
}
function applyFXSmart(fxType){
  if(sel.kind==='ov'&&sel.id){attachFXToElem('ov',sel.id,sel.shId,fxType);return;}
  if(sel.kind==='sub'&&sel.id){attachFXToElem('sub',sel.id,null,fxType);return;}
  addVfxAt(fxType,currentT);
}
function bindClipDrop(el,kind,id,shId){
  el.ondragover=e=>{if(e.dataTransfer?.types?.includes('text/plain')){e.preventDefault();el.classList.add('tr-ov-over');}};
  el.ondragleave=()=>el.classList.remove('tr-ov-over');
  el.ondrop=e=>{
    const tx=e.dataTransfer?.getData('text/plain')||'';el.classList.remove('tr-ov-over');
    if(!tx.startsWith('tr:')&&!tx.startsWith('fx:'))return;
    e.preventDefault();e.stopPropagation();
    if(tx.startsWith('fx:')){attachFXToElem(kind,id,shId,tx.slice(3));return;}
    const tr=tx.slice(3),rr=el.getBoundingClientRect(),side=(e.clientX-rr.left)<rr.width/2?'in':'out';
    if(kind==='ov'){const o=getOv(shId,id);if(!o)return;pushUndo();if(side==='in')o.inTrans=tr;else o.outTrans=tr;setStatus('Overlay '+side.toUpperCase()+' trans: '+tr);}
    else if(kind==='sub'){const c=state.cues.find(x=>x.id===id);if(!c)return;pushUndo();if(side==='in')c.inTrans=tr;else c.outTrans=tr;setStatus('Subtitle '+side.toUpperCase()+' trans: '+tr);}
    else if(kind==='shot'){const i=state.shots.findIndex(s=>s.id===id);if(i<0)return;pushUndo();const tg=side==='in'?state.shots[i]:state.shots[i+1];if(tg){getActVar(tg).bg.trans=tr;setStatus('Shot trans: '+tr);}}
    scheduleSave();renderTimeline();renderInsp();reqRender();
  };
}
function elemFxMut(kind,id,shId,fxId,field,val,ref){
  const ow=getElemFXOwner(kind,id,shId),vx=ow?.list.find(x=>x.id===fxId);if(!vx)return;
  if(ref)pushUndo();vx[field]=val;if(field==='type')vx.name=val;
  scheduleSave();reqRender();if(ref){renderTimeline();renderInsp();}
}
function elemFxTDE(kind,id,shId,fxId,f,v){
  const ow=getElemFXOwner(kind,id,shId),vx=ow?.list.find(x=>x.id===fxId);if(!vx||isNaN(v))return;
  pushUndo();const s0=ow.start+(vx.off||0),d=Math.max(.05,vx.dur||.45);
  if(f==='start'){vx.off=+Math.max(0,v-ow.start).toFixed(2);vx.dur=+d.toFixed(2);}
  else if(f==='dur')vx.dur=+Math.max(.05,v).toFixed(2);
  else vx.dur=+Math.max(.05,v-s0).toFixed(2);
  scheduleSave();renderInsp();reqRender();
}
function elemFxDel(kind,id,shId,fxId){
  const ow=getElemFXOwner(kind,id,shId);if(!ow)return;
  pushUndo();const i=ow.list.findIndex(x=>x.id===fxId);if(i>=0)ow.list.splice(i,1);
  if(!ow.list.length)activeInspTab='basic';
  scheduleSave();renderTimeline();renderInsp();reqRender();
}
function renderElemFXPanel(kind,id,shId,startT,clipDur,fxList){
  const sArg=shId?"'"+shId+"'":'null';
  const cards=(fxList||[]).map(vx=>`<div class="blk" style="gap:6px">
    <div class="row" style="justify-content:space-between"><label class="chk"><input type="checkbox" ${!vx.disabled?'checked':''} onchange="elemFxMut('${kind}','${id}',${sArg},'${vx.id}','disabled',!this.checked,1)"/> Enabled</label><button class="btn-xs" onclick="goTo(${(startT+(vx.off||0)+.05).toFixed(2)},'${kind}','${id}')">Go</button></div>
    <label>Effect<select onchange="elemFxMut('${kind}','${id}',${sArg},'${vx.id}','type',this.value,1)">${VFX_TYPES.map(t=>`<option value="${t}" ${vx.type===t?'selected':''}>${t}</option>`).join('')}</select></label>
    <div class="g3"><label>Start(s)<input type="number" step="0.05" value="${(startT+(vx.off||0)).toFixed(2)}" onchange="elemFxTDE('${kind}','${id}',${sArg},'${vx.id}','start',+this.value)"/></label><label>Dur(s)<input type="number" step="0.05" min="0.05" value="${(vx.dur||.45).toFixed(2)}" onchange="elemFxTDE('${kind}','${id}',${sArg},'${vx.id}','dur',+this.value)"/></label><label>End(s)<input type="number" step="0.05" value="${(startT+(vx.off||0)+(vx.dur||.45)).toFixed(2)}" onchange="elemFxTDE('${kind}','${id}',${sArg},'${vx.id}','end',+this.value)"/></label></div>
    <label><span class="lr">Intensity <span class="lv">${vx.intensity??24}</span></span><input type="range" min="1" max="100" value="${vx.intensity??24}" onpointerdown="armSliderUndo()" oninput="fireSliderUndo();elemFxMut('${kind}','${id}',${sArg},'${vx.id}','intensity',+this.value,0);this.parentNode.querySelector('.lv').textContent=this.value" onchange="scheduleSave()"/></label>
    <label>Color<input type="color" value="${vx.color||'#FFFFFF'}" oninput="elemFxMut('${kind}','${id}',${sArg},'${vx.id}','color',this.value,0)"/></label>
    <div class="row"><button class="btn-xs" style="flex:1" onclick="pushUndo();const o=getElemFXOwner('${kind}','${id}',${sArg})?.list.find(x=>x.id==='${vx.id}');if(o){o.intensity=24;o.color='#FFFFFF';o.off=0;o.dur=${+Math.max(.2,clipDur).toFixed(2)};}renderInsp();reqRender()">Reset FX</button><button class="btn-xs btn-red" style="flex:1" onclick="elemFxDel('${kind}','${id}',${sArg},'${vx.id}')">Delete Effect</button></div>
  </div>`).join('');
  return `<div class="row" style="gap:3px"><button class="btn-xs btn-acc" style="flex:1" onclick="attachFXToElem('${kind}','${id}',${sArg},'shake')">+ Add FX</button><button class="btn-xs" onclick="copyFXStack('${kind}','${id}',${sArg})">Copy FX</button><button class="btn-xs" onclick="pasteFXStack('${kind}','${id}',${sArg})">Paste FX</button></div>${cards}`;
}
function computeElemFX(fxList,lt,S){
  const r={dx:0,dy:0,rot:0,ds:1,blur:0,bw:false,sepia:false,inv:false,fade:0,flashA:0,flashC:'#FFF',strobeA:0,chromaA:0,glitchB:0,pixA:0,tintA:0,tintC:'#A855F7',warmG:0,coolG:0,redVig:0,vigC:'#E53935',dimA:0,scanOn:false,activeAny:false,needsBuf:false,filterStr:''};
  (fxList||[]).forEach(vx=>{
    if(vx.disabled||lt<vx.off||lt>vx.off+(vx.dur||.45))return;
    r.activeAny=true;const vp=clamp((lt-vx.off)/Math.max(.05,vx.dur||.45)),iv=vx.intensity??24,tp=vx.type;
    if(tp==='shake'){const k=iv*S*(1-vp*.4);r.dx+=Math.sin(lt*73)*k;r.dy+=Math.cos(lt*89)*k;}
    else if(tp==='pendulum')r.rot+=Math.sin(lt*2.6)*(iv*.42);
    else if(tp==='hover')r.dy+=Math.sin(lt*2.4)*iv*1.1*S;
    else if(tp==='pulse')r.ds*=(1+Math.sin(lt*6.2)*(iv*.004));
    else if(tp==='handheld'){r.dx+=(Math.sin(lt*1.9)+Math.sin(lt*4.3)*.4)*iv*.7*S;r.dy+=(Math.cos(lt*1.5)+Math.cos(lt*3.7)*.4)*iv*.6*S;r.rot+=Math.sin(lt*1.3)*(iv*.05);}
    else if(tp==='sway'){r.dx+=Math.sin(lt*1.1)*iv*1.4*S;r.rot+=Math.sin(lt*1.1)*(iv*.12);}
    else if(tp==='bounce_hit'){r.ds*=(1+(iv*.006)*Math.abs(Math.sin(vp*Math.PI*2.5))*(1-vp));r.dy-=Math.abs(Math.sin(vp*Math.PI*2))*iv*.8*S*(1-vp);}
    else if(tp==='spin_drift')r.rot+=(vp*360*(iv/30));
    else if(tp==='zoom_punch')r.ds*=(1+(iv/100)*(1-easeOut(vp)));
    else if(tp==='blur_snap')r.blur+=iv*.6*(1-easeOut(vp));
    else if(tp==='soft_blur')r.blur+=iv*.45*Math.sin(vp*Math.PI);
    else if(tp==='bw')r.bw=true;
    else if(tp==='sepia')r.sepia=true;
    else if(tp==='invert_flash'){if(vp<.35)r.inv=true;}
    else if(tp==='fade_wash')r.fade=Math.max(r.fade,iv/100);
    else if(tp==='flash'){r.flashA=Math.max(r.flashA,(iv/100)*(1-vp));r.flashC=vx.color||'#FFF';r.needsBuf=true;}
    else if(tp==='strobe'){if(Math.floor(lt*16)%2===0){r.strobeA=Math.max(r.strobeA,iv/100);r.needsBuf=true;}}
    else if(tp==='chroma_split'||tp==='rgb_pulse'){r.chromaA=Math.max(r.chromaA,iv*.55);r.needsBuf=true;}
    else if(tp==='glitch_bars'){r.glitchB=Math.max(r.glitchB,iv/100);r.needsBuf=true;}
    else if(tp==='pixelate'){r.pixA=Math.max(r.pixA,iv);r.needsBuf=true;}
    else if(tp==='color_tint'){r.tintA=Math.max(r.tintA,iv/100);r.tintC=vx.color||'#A855F7';r.needsBuf=true;}
    else if(tp==='warm_grade'){r.warmG=Math.max(r.warmG,iv/100);r.needsBuf=true;}
    else if(tp==='cool_grade'){r.coolG=Math.max(r.coolG,iv/100);r.needsBuf=true;}
    else if(tp==='red_vig'||tp==='vignette'){r.redVig=Math.max(r.redVig,iv/100);r.vigC=tp==='vignette'?'#000000':(vx.color||'#E53935');r.needsBuf=true;}
    else if(tp==='dim_bg'){r.dimA=Math.max(r.dimA,iv/100);r.needsBuf=true;}
    else if(tp==='scanlines'){r.scanOn=true;r.needsBuf=true;}
    else if(typeof extraElemFX==='function')extraElemFX(r,tp,lt,vp,iv,S);
  });
  const fs=[];
  if(r.bw)fs.push('saturate(0%)');if(r.sepia)fs.push('sepia(85%)');if(r.inv)fs.push('invert(100%)');
  if(r.fade>.01)fs.push('contrast('+Math.round(100-r.fade*35)+'%) brightness('+Math.round(100+r.fade*18)+'%)');
  if(r.blur>.5&&!scrubRes)fs.push('blur('+r.blur.toFixed(1)+'px)');
  r.filterStr=fs.join(' ');
  return r;
}
function applyElemFXToBuf(buf,bx,W,H,S,ef,lt){
  if(ef.pixA>2&&!scrubRes){const bs=Math.max(3,Math.round(ef.pixA*.35)),pw=Math.max(8,Math.round(W/bs)),ph=Math.max(8,Math.round(H/bs));if(pixC.width!==pw)pixC.width=pw;if(pixC.height!==ph)pixC.height=ph;pixCtx.clearRect(0,0,pw,ph);pixCtx.drawImage(buf,0,0,pw,ph);bx.clearRect(0,0,W,H);bx.save();bx.imageSmoothingEnabled=false;bx.drawImage(pixC,0,0,W,H);bx.restore();}
  bx.save();bx.globalCompositeOperation='source-atop';
  if(ef.warmG>.01){bx.fillStyle='rgba(255,154,46,'+(ef.warmG*.55)+')';bx.fillRect(0,0,W,H);}
  if(ef.coolG>.01){bx.fillStyle='rgba(43,157,255,'+(ef.coolG*.55)+')';bx.fillRect(0,0,W,H);}
  if(ef.tintA>.01){bx.fillStyle=ef.tintC;bx.globalAlpha=ef.tintA*.7;bx.fillRect(0,0,W,H);bx.globalAlpha=1;}
  if(ef.dimA>.01){bx.fillStyle='rgba(0,0,0,'+Math.min(.85,ef.dimA)+')';bx.fillRect(0,0,W,H);}
  if(ef.redVig>.01){bx.fillStyle=ef.vigC;bx.globalAlpha=ef.redVig*.55;bx.fillRect(0,0,W,H);bx.globalAlpha=1;}
  if(ef.scanOn){bx.fillStyle='rgba(0,0,0,.35)';for(let y=0;y<H;y+=6*S)bx.fillRect(0,y,W,2*S);}
  if(ef.flashA>.01){bx.fillStyle=ef.flashC;bx.globalAlpha=ef.flashA;bx.fillRect(0,0,W,H);bx.globalAlpha=1;}
  if(ef.strobeA>.01){bx.fillStyle='rgba(255,255,255,'+(ef.strobeA*.75)+')';bx.fillRect(0,0,W,H);}
  bx.restore();
  if(ef.chromaA>1||ef.glitchB>.02){
    if(fxRgbC.width!==W)fxRgbC.width=W;if(fxRgbC.height!==H)fxRgbC.height=H;fxRgbCtx.clearRect(0,0,W,H);fxRgbCtx.drawImage(buf,0,0);
    if(ef.chromaA>1){const sx=ef.chromaA*S;bx.save();bx.globalAlpha=.42;bx.drawImage(fxRgbC,-sx,0);bx.drawImage(fxRgbC,sx,0);bx.restore();}
    if(ef.glitchB>.02){bx.clearRect(0,0,W,H);const n=12,shH=H/n;for(let k=0;k<n;k++){const jx=Math.sin(lt*47+k*9.1)*45*S*ef.glitchB;bx.drawImage(fxRgbC,0,k*shH,W,shH,jx,k*shH,W,shH);}}
  }
}
function drawOvWithFXBuf(c2,W,H,S,ov,shotLT,shotId,opts,ef,cx,cy,oS,bw,bh){
  if(elFxBuf.width!==W)elFxBuf.width=W;if(elFxBuf.height!==H)elFxBuf.height=H;
  elFxCtx.clearRect(0,0,W,H);
  const bx={x:0,y:0,w:0,h:0,bw:0,bh:0};
  drawOv(elFxCtx,W,H,S,ov,shotLT,shotId,Object.assign({},opts,{hits:false,_inElFx:true,_box:bx}));
  applyElemFXToBuf(elFxBuf,elFxCtx,W,H,S,ef,Math.max(0,shotLT-ov.off));
  c2.save();if(ef.filterStr&&typeof c2.filter==='string')c2.filter=ef.filterStr;
  c2.translate(cx+ef.dx,cy+ef.dy);if(ef.rot)c2.rotate(ef.rot*Math.PI/180);if(ef.ds!==1)c2.scale(ef.ds,ef.ds);
  c2.drawImage(elFxBuf,-cx,-cy);c2.restore();
  if(opts._box)Object.assign(opts._box,bx);
  if(opts.hits)hitBoxes.push({kind:'ov',id:ov.id,shotId,x:bx.x,y:bx.y,w:bx.w,h:bx.h,label:ov.name});
  return true;
}
function drawCueWithFX(c2,W,H,t,cue,regHits){
  const S=Math.min(W,H)/1080,lt=t-cue.start,dur=Math.max(.1,cue.end-cue.start);
  const ef=computeElemFX(cue.fxList||[],lt,S);
  const spTr=['pageTurn','paperTear','shutterBlink','glitchSlices','flipX'],spD=.36;
  let tA=1,tX=0,tY=0,tS=1,trK='',trU=1;const _cIn=cue.inTrans||state.subCfg.defInTrans||'',_cOut=cue.outTrans||state.subCfg.defOutTrans||'';
  if(_cIn&&_cIn!=='cut'&&lt<spD){const u=easeOut(clamp(lt/spD));if(spTr.includes(_cIn)){trK=_cIn;trU=u;}else if(_cIn==='pushL'||_cIn==='slideL')tX+=(1-u)*W*.45;else if(_cIn==='pushR'||_cIn==='slideR')tX-=(1-u)*W*.45;else if(_cIn==='pushU'||_cIn==='slideU')tY+=(1-u)*H*.18;else if(_cIn==='pushD'||_cIn==='slideD')tY-=(1-u)*H*.18;else if(_cIn==='zoomIn'||_cIn==='whip')tS*=(.6+.4*u);else if(_cIn==='zoomOut')tS*=(1.35-.35*u);else tA*=u;}
  if(_cOut&&_cOut!=='cut'&&lt>dur-spD){const u=easeInOut(clamp((dur-lt)/spD));if(spTr.includes(_cOut)){trK=_cOut;trU=u;}else if(_cOut==='pushL'||_cOut==='slideL')tX-=(1-u)*W*.45;else if(_cOut==='pushR'||_cOut==='slideR')tX+=(1-u)*W*.45;else if(_cOut==='zoomOut')tS*=(.6+.4*u);else if(_cOut==='zoomIn')tS*=(1.3-.3*u);tA*=u;}
  const cy=H*(state.subCfg.y/100);
  if(subFxBuf.width!==W)subFxBuf.width=W;if(subFxBuf.height!==H)subFxBuf.height=H;
  subFxCtx.clearRect(0,0,W,H);
  drawSubtitles(subFxCtx,W,H,t,regHits,true);
  if(ef.needsBuf)applyElemFXToBuf(subFxBuf,subFxCtx,W,H,S,ef,lt);
  c2.save();c2.globalAlpha=tA;if(ef.filterStr&&typeof c2.filter==='string')c2.filter=ef.filterStr;
  c2.translate(W/2+ef.dx+tX,cy+ef.dy+tY);if(ef.rot)c2.rotate(ef.rot*Math.PI/180);if(ef.ds*tS!==1)c2.scale(ef.ds*tS,ef.ds*tS);
  if(trK&&trU<.999){
    const ph=Math.min(H,Math.max(120*S,(state.subCfg.size||64)*S*3.4)),py=Math.max(0,Math.floor(cy-ph/2)),pw=W;
    if(trK==='pageTurn'){const rw=Math.max(1,pw*trU);c2.drawImage(subFxBuf,0,py,rw,ph,-W/2,py-cy,rw,ph);}
    else if(trK==='paperTear'){const g=(1-trU)*W*.45;c2.drawImage(subFxBuf,0,py,W/2,ph,-W/2-g,py-cy,W/2,ph);c2.drawImage(subFxBuf,W/2,py,W/2,ph,g,py-cy,W/2,ph);}
    else if(trK==='shutterBlink'){const hh=Math.max(1,(ph/2)*trU);c2.drawImage(subFxBuf,0,cy-hh,W,hh*2,-W/2,-hh,W,hh*2);}
    else if(trK==='glitchSlices'){const n=8,sh=ph/n;for(let k=0;k<n;k++){const jx=Math.sin(trU*41+k*7)*90*S*(1-trU);c2.drawImage(subFxBuf,0,py+k*sh,W,sh,-W/2+jx,py+k*sh-cy,W,sh);}}
    else if(trK==='flipX'){c2.scale(Math.max(.02,Math.cos((1-trU)*Math.PI*.5)),1);c2.drawImage(subFxBuf,-W/2,-cy);}
  }else c2.drawImage(subFxBuf,-W/2,-cy);
  c2.restore();
}
// === .bak31 (QoL 1/5): CapCut White Sel Box, Empty-Click Seek, Tooltip, I/O Loop, Ripple Del, Nudge ===
let loopIn=null,loopOut=null,retOnPause=false,_playOriginT=0,_capBoxDragging=false;
function showTLTip(cx,cy,s0,e0){
  let t=document.getElementById('tlTip');
  if(!t){t=document.createElement('div');t.id='tlTip';t.className='tl-tip';document.body.appendChild(t);}
  t.style.left=Math.min(window.innerWidth-190,Math.max(8,cx+12))+'px';
  t.style.top=Math.max(8,cy-30)+'px';
  t.textContent=s0.toFixed(2)+'s | Dur '+Math.max(0,e0-s0).toFixed(2)+'s | End '+e0.toFixed(2)+'s';
}
function hideTLTip(){const t=document.getElementById('tlTip');if(t)t.remove();}
function renderIORegion(ruler,viewS,pxS){
  if(loopIn===null||loopOut===null||loopOut<=loopIn+.05)return;
  const d=document.createElement('div');d.className='tl-io';
  d.style.left=((Math.max(viewS,loopIn)-viewS)*pxS)+'px';
  d.style.width=Math.max(4,(loopOut-Math.max(viewS,loopIn))*pxS)+'px';
  d.title='Loop '+loopIn.toFixed(2)+'s - '+loopOut.toFixed(2)+'s (Alt+X clears)';
  ruler.appendChild(d);
}
function clearAllSolos(){pushUndo();state.tracks.solos={};if(playing)startAudioAt(currentT);renderTimeline();setStatus('Cleared all Solos');}
function clearAllMutes(){pushUndo();state.tracks.mutes={};applyGains(currentT);if(playing)startAudioAt(currentT);renderTimeline();setStatus('Unmuted all tracks');}
function jumpCut(dir){
  const pts=new Set([0,state.dur]);
  state.shots.forEach(s=>{pts.add(+s.start.toFixed(3));pts.add(+s.end.toFixed(3));});
  state.markers.forEach(m=>pts.add(+m.t.toFixed(3)));
  state.cues.forEach(c=>pts.add(+c.start.toFixed(3)));
  const arr=[...pts].sort((a,b)=>a-b);
  const hit=dir>0?arr.find(t=>t>currentT+.04):arr.reverse().find(t=>t<currentT-.04);
  if(hit!==undefined)goTo(hit);
}
function nudgeSelTime(dt){
  if(!sel.id||sel.kind==='none'||sel.kind==='trans')return;
  pushUndo();
  if(sel.kind==='shot'){const s=getShot(sel.id);if(s){const d=s.end-s.start;s.start=+Math.max(0,s.start+dt).toFixed(3);s.end=+(s.start+d).toFixed(3);state.shots.sort((a,b)=>a.start-b.start);}}
  else if(sel.kind==='ov'){const o=getOv(sel.shId,sel.id);if(o)o.off=+Math.max(0,(o.off||0)+dt).toFixed(3);}
  else if(sel.kind==='fx'){const x=getActVar(getShot(sel.shId))?.vfx.find(q=>q.id===sel.id);if(x)x.off=+Math.max(0,(x.off||0)+dt).toFixed(3);}
  else if(sel.kind==='sfx'){const x=getActVar(getShot(sel.shId))?.sfx.find(q=>q.id===sel.id);if(x)x.off=+Math.max(0,(x.off||0)+dt).toFixed(3);}
  else if(sel.kind==='sub'){const c=state.cues.find(x=>x.id===sel.id);if(c){const d=c.end-c.start;c.start=+Math.max(0,c.start+dt).toFixed(3);c.end=+(c.start+d).toFixed(3);if(Array.isArray(c.words))c.words.forEach(w=>{w.s=+Math.max(0,w.s+dt).toFixed(3);w.e=+Math.max(w.s+.04,w.e+dt).toFixed(3);});state.cues.sort((a,b)=>a.start-b.start);state.subCfg.rawSrt=cuesToWordSRT(state.cues);}}
  else if(sel.kind==='vo'){materializeVoClips();const c=state.audioCfg.voClips.find(x=>x.id===sel.id);if(c)c.start=+Math.max(0,c.start+dt).toFixed(3);}
  else if(sel.kind==='bgm'){materializeBgmClips();const c=state.audioCfg.bgmClips.find(x=>x.id===sel.id);if(c)c.start=+Math.max(0,c.start+dt).toFixed(3);}
  scheduleSave();renderTimeline();renderInsp();reqRender();
}
function rippleDeleteSelected(){
  if(sel.kind!=='shot'||state.shots.length<=1){deleteSelected();return;}
  const sh=getShot(sel.id);if(!sh)return;
  pushUndo();
  const s0=sh.start,gap=Math.max(0,sh.end-sh.start);
  state.shots=state.shots.filter(s=>s.id!==sh.id);
  state.shots.forEach(s=>{if(s.start>=s0-.01){s.start=+Math.max(0,s.start-gap).toFixed(3);s.end=+Math.max(s.start+.2,s.end-gap).toFixed(3);}});
  if(linkageOn){
    state.cues=state.cues.filter(c=>!(c.start>=s0-.02&&c.end<=sh.end+.02));
    state.cues.forEach(c=>{if(c.start>=sh.end-.02){c.start=+Math.max(0,c.start-gap).toFixed(3);c.end=+Math.max(c.start+.1,c.end-gap).toFixed(3);if(Array.isArray(c.words))c.words.forEach(w=>{w.s=+Math.max(0,w.s-gap).toFixed(3);w.e=+Math.max(w.s+.04,w.e-gap).toFixed(3);});}});
    state.subCfg.rawSrt=cuesToWordSRT(state.cues);
    state.markers.forEach(m=>{if(m.t>=sh.end-.02)m.t=+Math.max(0,m.t-gap).toFixed(3);});
  }
  state.dur=Math.max(3,...state.shots.map(s=>s.end));
  activeShotId=state.shots[0].id;sel={kind:'none',id:null,shId:null,extraIds:[],extraRefs:[]};
  scheduleSave();refreshAll();setStatus('Ripple deleted shot (-'+gap.toFixed(2)+'s)');
}
function getShotDisplayRect(sh){
  const vr=getActVar(sh),bg=vr?.bg;if(!bg)return{x:0,y:0,w:state.w,h:state.h,rot:0};
  const S=Math.min(state.w,state.h)/1080,m=bg.assetId&&mediaPool[bg.assetId],el=m?.el;
  if(bg.mode==='card'){
    const h=hitBoxes.find(q=>q.kind==='shot'&&q.id===sh.id);
    if(h)return{x:h.x,y:h.y,w:h.w,h:h.h,rot:bg.cardRot||0};
  }
  if(!el)return{x:0,y:0,w:state.w,h:state.h,rot:0};
  const fw=el.videoWidth||el.naturalWidth||state.w,fh=el.videoHeight||el.naturalHeight||state.h;
  const ir=fw/Math.max(1,fh),br=state.w/state.h,z=bg.zoom||1;
  let dw,dh;
  if((bg.fit||'cover')==='contain'){if(ir>br){dw=state.w*z;dh=dw/ir;}else{dh=state.h*z;dw=dh*ir;}}
  else{if(ir>br){dh=state.h*z;dw=dh*ir;}else{dw=state.w*z;dh=dw/ir;}}
  const fx=(bg.fx??50)/100,fy=(bg.fy??45)/100;
  const dx=(bg.fit==='contain'?(state.w-dw)/2:-(dw-state.w)*fx)+(bg.panX||0)*S;
  const dy=(bg.fit==='contain'?(state.h-dh)/2:-(dh-state.h)*fy)+(bg.panY||0)*S;
  return{x:dx,y:dy,w:dw,h:dh,rot:0};
}
function updCapSelBox(){
  const bx=$('capSelBox'),sb=$('stageBox');if(!bx||!sb)return;
  if(playing||_cropMode||!sel.id||!['ov','shot','sub'].includes(sel.kind)){bx.style.display='none';return;}
  let rect=null,lbl='';
  if(sel.kind==='ov'){
    const h=hitBoxes.find(q=>q.kind==='ov'&&q.id===sel.id),o=getOv(sel.shId||activeShotId,sel.id);
    if(h&&o){rect={x:h.x,y:h.y,w:h.w,h:h.h,rot:o.rot||0};lbl=Math.round((o.scale||1)*100)+'%';}
  }else if(sel.kind==='shot'){
    const sh=getShot(sel.id);
    if(sh){rect=getShotDisplayRect(sh);lbl=Math.round((getActVar(sh).bg.zoom||1)*100)+'%';}
  }else if(sel.kind==='sub'){
    const h=hitBoxes.find(q=>q.kind==='sub'&&q.id===sel.id);
    if(h){rect={x:h.x,y:h.y,w:h.w,h:h.h,rot:0};lbl=(state.subCfg.size||64)+'px';}
  }
  if(!rect||rect.w<2||rect.h<2){bx.style.display='none';return;}
  const sx=sb.offsetWidth/Math.max(1,state.w),sy=sb.offsetHeight/Math.max(1,state.h);
  bx.style.display='block';
  bx.style.left=(sb.offsetLeft+rect.x*sx)+'px';
  bx.style.top=(sb.offsetTop+rect.y*sy)+'px';
  bx.style.width=(rect.w*sx)+'px';
  bx.style.height=(rect.h*sy)+'px';
  bx.style.transform=rect.rot?'rotate('+rect.rot+'deg)':'';
  if(!bx._built){
    bx._built=true;
    bx.innerHTML='<button class="cap-sel-x" title="Delete selected (Del)">&times;</button><div class="cap-sel-dot tr" data-cdir="tr"></div><div class="cap-sel-dot bl" data-cdir="bl"></div><div class="cap-sel-dot br" data-cdir="br"></div><div class="cap-sel-stem" id="csStem"></div><div class="cap-sel-rot" id="csRot" title="Drag to rotate"></div><div class="cap-sel-lbl" id="csLbl"></div>';
    bx.querySelector('.cap-sel-x').onclick=e=>{e.stopPropagation();deleteSelected();};
    bx.querySelectorAll('.cap-sel-dot').forEach(dot=>{
      dot.onpointerdown=e=>{
        e.stopPropagation();e.preventDefault();pushUndo();_capBoxDragging=true;
        const br=bx.getBoundingClientRect(),cx=br.left+br.width/2,cy=br.top+br.height/2;
        const d0=Math.max(12,Math.hypot(e.clientX-cx,e.clientY-cy));
        const kind=sel.kind,id=sel.id,shId=sel.shId||activeShotId;
        const v0=kind==='ov'?(getOv(shId,id)?.scale||1):kind==='shot'?(getActVar(getShot(id))?.bg.zoom||1):(state.subCfg.size||64);
        const mv=me=>{
          const k=Math.hypot(me.clientX-cx,me.clientY-cy)/d0;
          if(kind==='ov'){const o=getOv(shId,id);if(o)o.scale=clamp(+(v0*k).toFixed(2),.15,6);}
          else if(kind==='shot'){const s=getShot(id);if(s)getActVar(s).bg.zoom=clamp(+(v0*k).toFixed(2),.2,6);}
          else if(kind==='sub'){state.subCfg.size=Math.round(clamp(v0*k,24,150));}
          reqRender(true);
        };
        const up=()=>{_capBoxDragging=false;window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);scheduleSave();renderInsp();reqRender();};
        window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);
      };
    });
    bx.querySelector('#csRot').onpointerdown=e=>{
      if(sel.kind!=='ov'&&sel.kind!=='shot')return;
      e.stopPropagation();e.preventDefault();pushUndo();_capBoxDragging=true;
      const br=bx.getBoundingClientRect(),cx=br.left+br.width/2,cy=br.top+br.height/2;
      const a0=Math.atan2(e.clientY-cy,e.clientX-cx)*180/Math.PI;
      const kind=sel.kind,id=sel.id,shId=sel.shId||activeShotId;
      const r0=kind==='ov'?(getOv(shId,id)?.rot||0):(getActVar(getShot(id))?.bg.cardRot||0);
      const mv=me=>{
        let nr=Math.round(r0+(Math.atan2(me.clientY-cy,me.clientX-cx)*180/Math.PI-a0));
        if(!me.ctrlKey)[0,45,-45,90,-90,180,-180].forEach(sn=>{if(Math.abs(nr-sn)<5)nr=sn;});
        if(kind==='ov'){const o=getOv(shId,id);if(o)o.rot=nr;}
        else{const s=getShot(id);if(s&&getActVar(s).bg.mode==='card')getActVar(s).bg.cardRot=nr;}
        reqRender(true);
      };
      const up=()=>{_capBoxDragging=false;window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);scheduleSave();renderInsp();reqRender();};
      window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);
    };
  }
  const showRot=sel.kind==='ov'||(sel.kind==='shot'&&getActVar(getShot(sel.id))?.bg.mode==='card');
  bx.querySelector('#csStem').style.display=showRot?'block':'none';
  bx.querySelector('#csRot').style.display=showRot?'block':'none';
  bx.querySelector('#csLbl').textContent=lbl;
}
$('retBtn').onclick=()=>{retOnPause=!retOnPause;$('retBtn').classList.toggle('btn-on',retOnPause);setStatus('Return-to-Start on Pause: '+(retOnPause?'ON':'OFF'));};
$('stageWrap').addEventListener('scroll',updCapSelBox);
// === .bak33 (QoL 2/5): Hide Empty, DblClick, Color Tags, Loop Cut, Hand/Mid-Mouse Pan ===
let _hideEmptyTracks=false,_handMode=false,_shiftLater=false;
function getClipObj(kind,id,shId){
  if(kind==='shot')return getShot(id);
  if(kind==='ov')return getOv(shId,id);
  if(kind==='fx')return getActVar(getShot(shId))?.vfx.find(x=>x.id===id);
  if(kind==='sfx')return getActVar(getShot(shId))?.sfx.find(x=>x.id===id);
  if(kind==='sub')return state.cues.find(x=>x.id===id);
  if(kind==='vo')return getVoClips().find(x=>x.id===id);
  if(kind==='bgm')return getBgmClips().find(x=>x.id===id);
  return null;
}