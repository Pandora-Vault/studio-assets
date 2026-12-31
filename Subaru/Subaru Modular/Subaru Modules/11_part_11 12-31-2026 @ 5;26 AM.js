function getKFList(kind,id,shId){const t=getKFTarget(kind,id,shId,false);return t?.obj?.kfs||null;}
function kfPropInfo(kind,id,shId,prop){
  const t=getKFTarget(kind,id,shId,false);if(!t)return{on:false,hasPrev:false,hasNext:false,cnt:0};
  const ls=(t.obj.kfs||[]).filter(k=>k.prop===prop).sort((a,b)=>a.t-b.t);
  const lt=currentT-t.start;
  const hit=ls.some(k=>Math.abs(k.t-lt)<=0.08);
  const hasPrev=ls.some(k=>k.t<lt-0.08);
  const hasNext=ls.some(k=>k.t>lt+0.08);
  return{on:hit,hasPrev,hasNext,cnt:ls.length};
}
function kfPropToggle(kind,id,shId,prop,curVal){
  const t=getKFTarget(kind,id,shId,true);if(!t)return;
  pushUndo('Keyframe '+prop);
  t.obj.kfs=Array.isArray(t.obj.kfs)?t.obj.kfs:[];
  const lt=+clamp(currentT-t.start,0,t.dur).toFixed(3);
  const idx=t.obj.kfs.findIndex(k=>k.prop===prop&&Math.abs(k.t-lt)<=0.08);
  if(idx>=0){t.obj.kfs.splice(idx,1);setStatus('Removed '+prop+' keyframe');}
  else{t.obj.kfs.push({t:lt,prop,v:+(+curVal||0).toFixed(2),ease:'smooth'});t.obj.kfs.sort((a,b)=>a.t-b.t);setStatus('Added '+prop+' keyframe @ '+lt.toFixed(2)+'s');}
  if(playing&&(kind==='vo'||kind==='bgm'))startAudioAt(currentT);
  scheduleSave();renderTimeline();renderInsp();reqRender();
}
function kfPropNav(kind,id,shId,prop,dir){
  const t=getKFTarget(kind,id,shId,false);if(!t)return;
  const ls=(t.obj.kfs||[]).filter(k=>k.prop===prop).sort((a,b)=>a.t-b.t);
  const lt=currentT-t.start;
  const hit=dir>0?ls.find(k=>k.t>lt+0.08):ls.slice().reverse().find(k=>k.t<lt-0.08);
  if(hit)goTo(t.start+hit.t,kind,id);
}
function addKF(kind,id,prop,val,shId=null){kfPropToggle(kind,id,shId,prop,val);}
function kfSet(kind,id,shId,idx,f,val){
  const t=getKFTarget(kind,id,shId,true);if(!t?.obj?.kfs?.[idx])return;
  pushUndo('Edit Keyframe');
  t.obj.kfs[idx][f]=f==='t'?+clamp(+val||0,0,t.dur).toFixed(3):(f==='ease'?val:+(+val||0).toFixed(2));
  t.obj.kfs.sort((a,b)=>a.t-b.t);
  if(playing&&(kind==='vo'||kind==='bgm'))startAudioAt(currentT);
  scheduleSave();renderTimeline();reqRender();
}
function kfDel(kind,id,shId,idx){
  const t=getKFTarget(kind,id,shId,true);if(!t?.obj?.kfs)return;
  pushUndo('Delete Keyframe');t.obj.kfs.splice(idx,1);
  if(playing&&(kind==='vo'||kind==='bgm'))startAudioAt(currentT);
  scheduleSave();renderTimeline();renderInsp();reqRender();
}
function kfClear(kind,id,shId){
  const t=getKFTarget(kind,id,shId,true);if(!t)return;
  pushUndo('Clear Keyframes');t.obj.kfs=[];
  if(playing&&(kind==='vo'||kind==='bgm'))startAudioAt(currentT);
  scheduleSave();renderTimeline();renderInsp();reqRender();
}
function kfGo(kind,id,shId,idx){
  const t=getKFTarget(kind,id,shId,false);if(!t?.obj?.kfs?.[idx])return;
  goTo(t.start+(+t.obj.kfs[idx].t||0),kind,id);
}
function renderKFPanel(kind,id,shId,kfs){
  if(!Array.isArray(kfs)||!kfs.length)return '';
  const shArg=shId?"'"+shId+"'":'null';
  const rows=kfs.map((k,i)=>'<div class="row" style="gap:3px;flex-wrap:nowrap">'
    +'<span class="tag" style="min-width:44px;text-align:center;font-size:.64rem">'+esc(k.prop)+'</span>'
    +'<input class="cc-inp" type="number" step="0.05" min="0" value="'+(+k.t||0).toFixed(2)+'" style="width:52px;height:22px;padding:1px 4px;font-size:.7rem" onchange="kfSet(\''+kind+'\',\''+id+'\','+shArg+','+i+',\'t\',+this.value)"/>'
    +'<input class="cc-inp" type="number" step="0.1" value="'+k.v+'" style="width:52px;height:22px;padding:1px 4px;font-size:.7rem" onchange="kfSet(\''+kind+'\',\''+id+'\','+shArg+','+i+',\'v\',+this.value)"/>'
    +'<select class="cc-inp" style="width:62px;height:22px;padding:0 2px;font-size:.68rem" onchange="kfSet(\''+kind+'\',\''+id+'\','+shArg+','+i+',\'ease\',this.value)">'
    +'<option value="smooth" '+((k.ease||'smooth')==='smooth'?'selected':'')+'>Smooth</option>'
    +'<option value="lin" '+(k.ease==='lin'?'selected':'')+'>Linear</option>'
    +'<option value="pop" '+(k.ease==='pop'?'selected':'')+'>Pop</option></select>'
    +'<button class="cc-ico" title="Jump" onclick="kfGo(\''+kind+'\',\''+id+'\','+shArg+','+i+')">&#x25B6;</button>'
    +'<button class="cc-ico" style="color:#ff8f9b" title="Delete" onclick="kfDel(\''+kind+'\',\''+id+'\','+shArg+','+i+')">&times;</button></div>').join('');
  return '<div class="cc-sec"><div class="cc-hdr" onclick="this.parentNode.classList.toggle(\'folded\')"><div class="cc-hl"><span class="cc-car">&#x25BE;</span><span style="color:var(--acc)">Keyframes ('+kfs.length+')</span></div><button class="btn-xs btn-red" onclick="event.stopPropagation();kfClear(\''+kind+'\',\''+id+'\','+shArg+')">Clear</button></div><div class="cc-body" style="gap:4px">'+rows+'</div></div>';
}
const _ptOrigRSF=renderShotFrame;
renderShotFrame=function(c2,W,H,sh,vr,t,opts={}){
  const bg=vr?.bg;if(!bg)return _ptOrigRSF(c2,W,H,sh,vr,t,opts);
  const dur=Math.max(.1,sh.end-sh.start),lt=clamp(t-sh.start,0,dur);
  const savedBg={},savedVx=[];
  if(Array.isArray(bg.kfs)&&bg.kfs.length){
    ['bri','con','sat','vig','cardRot'].forEach(p=>{if(bg.kfs.some(k=>k.prop===p)){savedBg[p]=bg[p];bg[p]=evalKF(bg[p]??(p==='vig'?36:p==='cardRot'?0:100),bg.kfs,p,lt);}});
    if(bg.kfs.some(k=>k.prop==='db')){savedBg.vol=bg.vol;const ed=evalKF(clipGetDb(bg,false),bg.kfs,'db',lt);bg.vol=clamp(Math.round(dbToLin(ed)*100),0,100);}
  }
  if(Array.isArray(vr.vfx))vr.vfx.forEach(vx=>{
    if(Array.isArray(vx.kfs)&&vx.kfs.some(k=>k.prop==='intensity')){
      savedVx.push([vx,vx.intensity]);
      vx.intensity=clamp(evalKF(vx.intensity??20,vx.kfs,'intensity',Math.max(0,lt-(vx.off||0))),0,100);
    }
  });
  try{return _ptOrigRSF(c2,W,H,sh,vr,t,opts);}
  finally{Object.entries(savedBg).forEach(([k,v])=>bg[k]=v);savedVx.forEach(([vx,iv])=>vx.intensity=iv);}
};
const _ptOrigDrawOv=drawOv;
drawOv=function(c2,W,H,S,ov,shotLT,shotId,opts={}){
  if(!ov||!Array.isArray(ov.kfs)||!ov.kfs.some(k=>k.prop==='fontSize'))return _ptOrigDrawOv(c2,W,H,S,ov,shotLT,shotId,opts);
  const lt=Math.max(0,shotLT-(ov.off||0)+(ov.tOff||0)),oldFS=ov.fontSize;
  ov.fontSize=clamp(evalKF(oldFS||36,ov.kfs,'fontSize',lt),10,260);
  try{return _ptOrigDrawOv(c2,W,H,S,ov,shotLT,shotId,opts);}
  finally{ov.fontSize=oldFS;}
};
const _ptOrigDrawSub=drawSubtitles;
drawSubtitles=function(c2,W,H,t,regHits,inFx=false){
  const cue=state.cues.find((c,i)=>!c.disabled&&t>=c.start&&(t<c.end||(i===state.cues.length-1&&t<=c.end)));
  if(!cue||!Array.isArray(cue.kfs)||!cue.kfs.length)return _ptOrigDrawSub(c2,W,H,t,regHits,inFx);
  const lt=Math.max(0,t-cue.start),hasY=cue.kfs.some(k=>k.prop==='yOv'),hasS=cue.kfs.some(k=>k.prop==='sizeOv');
  const oY=cue.yOv,oS=cue.sizeOv;
  if(hasY)cue.yOv=clamp(evalKF(oY??state.subCfg.y,cue.kfs,'yOv',lt),5,95);
  if(hasS)cue.sizeOv=clamp(evalKF(oS??state.subCfg.size,cue.kfs,'sizeOv',lt),18,160);
  try{return _ptOrigDrawSub(c2,W,H,t,regHits,inFx);}
  finally{if(hasY){if(oY===undefined)delete cue.yOv;else cue.yOv=oY;}if(hasS){if(oS===undefined)delete cue.sizeOv;else cue.sizeOv=oS;}}
};
const _ptOrigRenderTL=renderTimeline;
renderTimeline=function(){
  _ptOrigRenderTL();
  const lw=$('tlLanes');if(!lw)return;
  lw.querySelectorAll('.tl-item[data-kind]').forEach(el=>{
    const kind=el.dataset.kind;
    if(kind!=='sfx'&&kind!=='fx'&&kind!=='sub'&&kind!=='vo'&&kind!=='bgm')return;
    if(el.querySelector('.tl-kf'))return;
    const t=getKFTarget(kind,el.dataset.id,el.dataset.shid||null,false);
    if(!t?.obj?.kfs?.length)return;
    t.obj.kfs.forEach((k,ki)=>{
      const d=document.createElement('div');d.className='tl-kf';d.dataset.kfi=String(ki);
      d.title=k.prop+': '+k.v+' @ '+(+k.t||0).toFixed(2)+'s (drag or right-click del)';
      d.style.left=(clamp((+k.t||0)/Math.max(.04,t.dur))*100)+'%';
      el.appendChild(d);
    });
    bindKFDrag(el,kind,el.dataset.id,el.dataset.shid||null,t.obj.kfs,t.dur);
  });
};
/* PT_CC_P3A */
const KF_META={
  db:{lbl:'Volume',min:-40,max:15,step:0.1,unit:'dB',def:0,dec:1},
  zoom:{lbl:'Scale',min:0.2,max:4,step:0.01,unit:'x',def:1,dec:2},
  panX:{lbl:'Position X',min:-1080,max:1080,step:1,unit:'',def:0,dec:0},
  panY:{lbl:'Position Y',min:-1200,max:1200,step:1,unit:'',def:0,dec:0},
  cardRot:{lbl:'Rotation',min:-180,max:180,step:1,unit:'deg',def:0,dec:0},
  opacity:{lbl:'Opacity',min:0,max:100,step:1,unit:'%',def:100,dec:0},
  blur:{lbl:'Blur',min:0,max:40,step:0.5,unit:'px',def:0,dec:1},
  bri:{lbl:'Brightness',min:25,max:150,step:1,unit:'%',def:100,dec:0},
  con:{lbl:'Contrast',min:50,max:160,step:1,unit:'%',def:100,dec:0},
  sat:{lbl:'Saturation',min:0,max:180,step:1,unit:'%',def:100,dec:0},
  vig:{lbl:'Vignette',min:0,max:80,step:1,unit:'%',def:36,dec:0},
  x:{lbl:'Position X',min:-35,max:135,step:0.5,unit:'%',def:50,dec:1},
  y:{lbl:'Position Y',min:-35,max:135,step:0.5,unit:'%',def:50,dec:1},
  scale:{lbl:'Scale',min:0.2,max:4,step:0.01,unit:'x',def:1,dec:2},
  rot:{lbl:'Rotation',min:-180,max:180,step:1,unit:'deg',def:0,dec:0},
  fontSize:{lbl:'Font Size',min:12,max:220,step:1,unit:'px',def:36,dec:0},
  intensity:{lbl:'Intensity',min:0,max:100,step:1,unit:'%',def:22,dec:0},
  yOv:{lbl:'Y Position',min:5,max:95,step:0.5,unit:'%',def:66,dec:1},
  sizeOv:{lbl:'Font Size',min:20,max:140,step:1,unit:'px',def:64,dec:0}
};
let _selKF=null;
function openKFTab(kind,id,shId,idx){
  const t=getKFTarget(kind,id,shId,false);if(!t?.obj?.kfs?.[idx])return;
  selectItem(kind,id,shId||t.shId,false);
  _selKF={kind,id,shId:shId||t.shId,idx};
  activeInspTab='kf';
  goTo(t.start+(+t.obj.kfs[idx].t||0),kind,id);
  _selKF={kind,id,shId:shId||t.shId,idx};
  activeInspTab='kf';
  renderInsp();
}
function closeKFTab(){_selKF=null;if(activeInspTab==='kf')activeInspTab='basic';renderInsp();}
function ccFmtVal(v,dec,unit){
  v=+v;if(!isFinite(v))v=0;
  if(unit==='dB'&&v<=-39.9)return '-inf';
  return (unit==='dB'&&v>0?'+':'')+v.toFixed(dec);
}
function ccSec(title,bodyHtml,o={}){
  const chk=typeof o.chk==='boolean'?'<input type="checkbox" class="cc-chk" '+(o.chk?'checked':'')+' onclick="event.stopPropagation()" onchange="'+o.onChk+'"/>':'';
  const rst=o.onReset?'<button class="cc-ico" title="Reset section" onclick="event.stopPropagation();'+o.onReset+'">&#x21BA;</button>':'';
  return '<div class="cc-sec '+(o.folded?'folded':'')+'"><div class="cc-hdr" onclick="this.parentNode.classList.toggle(\'folded\')"><div class="cc-hl">'+chk+'<span>'+esc(title)+'</span><span class="cc-car">&#x25BE;</span></div><div class="cc-hr">'+rst+'</div></div><div class="cc-body">'+bodyHtml+'</div></div>';
}
function ccRow(c){
  const dec=c.dec??0,unit=c.unit||'',step=c.step??1,val=clamp(+c.val||0,c.min,c.max);
  const shA=c.shId?"'"+c.shId+"'":'null';
  const kfHtml=c.kf?'<div class="cc-knav">'
    +'<button class="'+(c.kfInfo?.hasPrev?'':'dim')+'" title="Prev keyframe" onclick="kfPropNav(\''+c.kind+'\',\''+c.id+'\','+shA+',\''+c.prop+'\',-1)">&#x2039;</button>'
    +'<button class="mid '+(c.kfInfo?.on?'on':'')+'" title="Add/remove keyframe" onclick="kfPropToggle(\''+c.kind+'\',\''+c.id+'\','+shA+',\''+c.prop+'\','+val+')">'+(c.kfInfo?.on?'&#x25C6;':'&#x25C7;')+'</button>'
    +'<button class="'+(c.kfInfo?.hasNext?'':'dim')+'" title="Next keyframe" onclick="kfPropNav(\''+c.kind+'\',\''+c.id+'\','+shA+',\''+c.prop+'\',1)">&#x203A;</button></div>':'';
  const dA=c.kfIdx!==undefined?String(c.kfIdx):'-1';
  const live="ccLive(this,'"+c.kind+"','"+c.id+"',"+shA+",'"+c.prop+"',"+dec+",'"+unit+"',"+dA+")";
  const box="ccBox(this,'"+c.kind+"','"+c.id+"',"+shA+",'"+c.prop+"',"+c.min+","+c.max+","+dec+",'"+unit+"',"+dA+")";
  const up="ccStep(this,1,"+step+",'"+c.kind+"','"+c.id+"',"+shA+",'"+c.prop+"',"+c.min+","+c.max+","+dec+",'"+unit+"',"+dA+")";
  const dn="ccStep(this,-1,"+step+",'"+c.kind+"','"+c.id+"',"+shA+",'"+c.prop+"',"+c.min+","+c.max+","+dec+",'"+unit+"',"+dA+")";
  const pct=clamp(((val-c.min)/Math.max(0.0001,c.max-c.min))*100,0,100);
  return '<div class="cc-row"><div class="cc-lbl"><span>'+esc(c.lbl)+'</span></div><div class="cc-ctrl">'
    +'<input class="cc-sl" type="range" min="'+c.min+'" max="'+c.max+'" step="'+step+'" value="'+val+'" style="background:linear-gradient(90deg,var(--acc) '+pct+'%,#3a3a42 '+pct+'%)" onpointerdown="armSliderUndo()" oninput="'+live+'" onchange="scheduleSave()"/>'
    +'<div class="cc-box"><input class="cc-num" type="text" value="'+ccFmtVal(val,dec,unit)+'" onchange="'+box+'"/><span class="cc-unit">'+esc(unit)+'</span><div class="cc-step"><button onclick="'+up+'">&#x25B2;</button><button onclick="'+dn+'">&#x25BC;</button></div></div>'
    +kfHtml+'</div></div>';
}
function ccFillTrack(sl){if(!sl)return;const mn=+sl.min||0,mx=+sl.max||100,v=+sl.value||0,p=clamp(((v-mn)/Math.max(.0001,mx-mn))*100,0,100);sl.style.background='linear-gradient(90deg,var(--acc) '+p+'%,#3a3a42 '+p+'%)';}
function ccApplyProp(kind,id,shId,prop,val,kfIdx,commit){
  if(kfIdx>=0){
    const t=getKFTarget(kind,id,shId,true);if(!t?.obj?.kfs?.[kfIdx])return;
    if(commit)pushUndo('Edit Keyframe');
    if(prop==='__kft'){t.obj.kfs[kfIdx].t=+clamp(val,0,t.dur).toFixed(3);renderTimeline();}
    else t.obj.kfs[kfIdx].v=+val.toFixed(2);
    if(playing&&(kind==='vo'||kind==='bgm'))startAudioAt(currentT);
    reqRender();if(commit)scheduleSave();return;
  }
  if(kind==='proj'){
    if(prop==='voDb'||prop==='bgmDb'||prop==='sfxDb'){setMasterDb(prop.slice(0,-2),val);return;}
    if(prop==='dur')state.dur=Math.max(3,+val||30);
    else if(prop==='grain')state.grain=clamp(Math.round(val),0,35);
    else if(prop==='duckAmt')state.audioCfg.duckAmt=clamp(Math.round(val),0,100);
    if(commit)renderTimeline();reqRender();scheduleSave();return;
  }
  if(kind==='trans'){
    const s=getShot(id);if(!s)return;const b=getActVar(s).bg;
    if(prop==='transDur')b.transDur=+clamp(val,.05,1.5).toFixed(2);
    else if(prop==='transVol')b.transVol=clamp(Math.round(val),0,150);
    if(commit)renderTimeline();reqRender();scheduleSave();return;
  }
  if(kind==='vo'||kind==='bgm'){
    if(kind==='vo')materializeVoClips();else materializeBgmClips();
    const ls=kind==='vo'?state.audioCfg.voClips:state.audioCfg.bgmClips,c=ls.find(x=>x.id===id)||ls[0];if(!c)return;
    if(prop==='db')clipSetDb(c,val<=-39.9?-60:val,false);
    else if(prop==='fadeIn')c.fadeIn=+clamp(val,0,Math.max(.1,c.dur)).toFixed(2);
    else if(prop==='fadeOut')c.fadeOut=+clamp(val,0,Math.max(.1,c.dur)).toFixed(2);
    else if(prop==='inT')c.inT=+Math.max(0,val).toFixed(2);
    if(playing)startAudioAt(currentT);
    if(commit)renderTimeline();scheduleSave();return;
  }
  if(kind==='sfx'){
    const s=getShot(shId),sx=s&&getActVar(s)?.sfx.find(x=>x.id===id);if(!sx)return;
    if(prop==='db')clipSetDb(sx,val<=-39.9?-60:val,true);
    else sx[prop]=+Math.max(0,val).toFixed(2);
    if(commit)renderTimeline();scheduleSave();return;
  }
  if(kind==='fx'){
    const s=getShot(shId),vx=s&&getActVar(s)?.vfx.find(x=>x.id===id);if(!vx)return;
    vx[prop]=prop==='intensity'?Math.round(val):+val.toFixed(2);
    reqRender();scheduleSave();return;
  }
  if(kind==='sub'){
    const c=state.cues.find(x=>x.id===id);if(!c)return;
    c[prop]=prop==='sizeOv'?Math.round(val):+val.toFixed(1);
    reqRender();scheduleSave();return;
  }
  if(kind==='shot'){
    const s=getShot(id);if(!s)return;const bg=getActVar(s).bg;
    if(prop==='db')clipSetDb(bg,val<=-39.9?-60:val,false);
    else bg[prop]=val;
    reqRender();scheduleSave();return;
  }
  if(kind==='ov'){
    const o=getOv(shId,id);if(!o)return;
    o[prop]=val;reqRender();scheduleSave();
  }
}
function ccLive(sl,kind,id,shId,prop,dec,unit,kfIdx){
  fireSliderUndo();
  const v=+sl.value;ccFillTrack(sl);
  const bx=sl.parentNode.querySelector('.cc-num');if(bx)bx.value=ccFmtVal(v,dec,unit);
  ccApplyProp(kind,id,shId,prop,v,kfIdx,false);
}
function ccBox(inp,kind,id,shId,prop,mn,mx,dec,unit,kfIdx){
  const raw=String(inp.value||'').trim().toLowerCase();
  const parsed=raw.includes('inf')?mn:parseFloat(raw.replace(/[^0-9.-]/g,''));
  const v=isNaN(parsed)?mn:clamp(parsed,mn,mx);
  inp.value=ccFmtVal(v,dec,unit);
  const sl=inp.closest('.cc-ctrl')?.querySelector('.cc-sl');if(sl){sl.value=v;ccFillTrack(sl);}
  pushUndo('Edit '+prop);ccApplyProp(kind,id,shId,prop,v,kfIdx,true);
}
function ccStep(btn,dir,step,kind,id,shId,prop,mn,mx,dec,unit,kfIdx){
  const ctrl=btn.closest('.cc-ctrl'),sl=ctrl?.querySelector('.cc-sl'),inp=ctrl?.querySelector('.cc-num');
  if(!sl||!inp)return;
  const v=clamp(+((+sl.value+dir*step).toFixed(dec+1)),mn,mx);
  sl.value=v;ccFillTrack(sl);inp.value=ccFmtVal(v,dec,unit);
  pushUndo('Nudge '+prop);ccApplyProp(kind,id,shId,prop,v,kfIdx,true);
}
function renderNormRow(clip,role,kind,id,shId){
  const on=isNormActive(clip);
  const m=clip?.assetId?mediaPool[clip.assetId]:null;
  const buf=m?.buf||null;
  const adj=buf&&on?getNormAdjustDb(buf,role,clip):0;
  const info=buf?measureBufLUFS(buf):null;
  const tgt=LUFS_TARGETS[role]??-16;
  const tagTxt=info&&on?(fmtDb(adj)+'dB -> '+tgt+' LUFS'):(on?('Target '+tgt+' LUFS'):'Off');
  const shA=shId?"'"+shId+"'":'null';
  return '<div class="cc-norm"><div class="cc-norm-top"><label class="cc-norm-lbl"><input type="checkbox" class="cc-chk" '+(on?'checked':'')+' onchange="ccToggleClipNorm(\''+kind+'\',\''+id+'\','+shA+',this.checked,\''+role+'\')"/>Normalize loudness</label><span class="cc-norm-tag">'+tagTxt+'</span></div><div class="cc-norm-sub">Matches target level underneath. Your Volume slider stays at 0.0dB.</div></div>';
}
function ccToggleClipNorm(kind,id,shId,on,role){
  pushUndo('Normalize Loudness');
  if(kind==='vo'||kind==='bgm'){if(kind==='vo')materializeVoClips();else materializeBgmClips();const ls=kind==='vo'?state.audioCfg.voClips:state.audioCfg.bgmClips,c=ls.find(x=>x.id===id)||ls[0];if(c)c.normOn=on;}
  else if(kind==='sfx'){const sx=getActVar(getShot(shId))?.sfx.find(x=>x.id===id);if(sx)sx.normOn=on;}
  else if(kind==='shot'){const s=getShot(id);if(s)getActVar(s).bg.normOn=on;}
  if(playing)startAudioAt(currentT);
  scheduleSave();renderInsp();
  setStatus(on?('Normalized to '+(LUFS_TARGETS[role]??-16)+' LUFS (slider untouched)'):'Normalization off for clip');
}
function renderSelKFTab(){
  if(!_selKF)return '';
  const t=getKFTarget(_selKF.kind,_selKF.id,_selKF.shId,false);
  const k=t?.obj?.kfs?.[_selKF.idx];if(!k){_selKF=null;return '';}
  const meta=KF_META[k.prop]||{lbl:k.prop,min:-100,max:200,step:0.5,unit:'',def:0,dec:1};
  const shA=_selKF.shId?"'"+_selKF.shId+"'":'null';
  const rows=ccRow({lbl:meta.lbl+' Value',kind:_selKF.kind,id:_selKF.id,shId:_selKF.shId,prop:k.prop,val:k.v,min:meta.min,max:meta.max,step:meta.step,unit:meta.unit,dec:meta.dec,kfIdx:_selKF.idx})
    +ccRow({lbl:'Time in Clip',kind:_selKF.kind,id:_selKF.id,shId:_selKF.shId,prop:'__kft',val:+k.t||0,min:0,max:+t.dur.toFixed(2),step:0.01,unit:'s',dec:2,kfIdx:_selKF.idx})
    +'<div class="cc-flbl">Curve<select class="cc-inp" onchange="kfSet(\''+_selKF.kind+'\',\''+_selKF.id+'\','+shA+','+_selKF.idx+',\'ease\',this.value)"><option value="smooth" '+((k.ease||'smooth')==='smooth'?'selected':'')+'>Smooth (Ease In/Out)</option><option value="lin" '+(k.ease==='lin'?'selected':'')+'>Linear</option><option value="pop" '+(k.ease==='pop'?'selected':'')+'>Pop (Spring)</option></select></div>'
    +'<div class="cc-btnrow"><button onclick="kfPropNav(\''+_selKF.kind+'\',\''+_selKF.id+'\','+shA+',\''+k.prop+'\',-1)">&#x2039; Prev</button><button onclick="kfPropNav(\''+_selKF.kind+'\',\''+_selKF.id+'\','+shA+',\''+k.prop+'\',1)">Next &#x203A;</button><button class="red" onclick="kfDel(\''+_selKF.kind+'\',\''+_selKF.id+'\','+shA+','+_selKF.idx+');closeKFTab()">Delete</button><button class="acc" onclick="closeKFTab()">Done</button></div>';
  return ccSec('Keyframe: '+meta.lbl,rows);
}
const _ptOrigBindKFD=bindKFDrag;
bindKFDrag=function(el,kind,id,shId,kfs,clipDur){
  el.querySelectorAll('.tl-kf[data-kfi]').forEach(kd=>{
    const ki=+kd.dataset.kfi;
    kd.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();kfDel(kind,id,shId,ki);};
    kd.onpointerdown=e=>{
      e.stopPropagation();e.preventDefault();
      const rect=el.getBoundingClientRect(),w=Math.max(16,rect.width),k=kfs[ki];if(!k)return;
      const x0=e.clientX;let dragged=false;
      const mv=me=>{
        if(!dragged&&Math.abs(me.clientX-x0)<4)return;
        if(!dragged){pushUndo('Move Keyframe');dragged=true;}
        const u=clamp((me.clientX-rect.left)/w,0,1);k.t=+(u*clipDur).toFixed(3);kd.style.left=(u*100)+'%';reqRender(true);
      };
      const up=()=>{
        window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);
        if(!dragged){openKFTab(kind,id,shId,ki);return;}
        if(playing&&(kind==='vo'||kind==='bgm'))startAudioAt(currentT);
        scheduleSave();renderTimeline();renderInsp();reqRender();
      };
      window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);
    };
  });
};
/* PT_CC_P3B */
const _ptOrigSelIt=selectItem;
selectItem=function(kind,id,shId,addMulti){
  if(_selKF&&(_selKF.kind!==kind||_selKF.id!==id)){_selKF=null;if(activeInspTab==='kf')activeInspTab='basic';}
  return _ptOrigSelIt(kind,id,shId,addMulti);
};
function ccTabsHtml(tabs,hasKF){
  const all=hasKF?tabs.concat([['kf','Keyframe']]):tabs;
  if(!all.some(t=>t[0]===activeInspTab))activeInspTab=all[0][0];
  return all.map(([k,l])=>'<button class="itab '+(activeInspTab===k?'on':'')+'" onclick="activeInspTab=\''+k+'\';renderInsp()">'+l+'</button>').join('');
}
function ccResetAud(kind,id,shId){
  pushUndo('Reset Audio');
  if(kind==='vo'||kind==='bgm'){if(kind==='vo')materializeVoClips();else materializeBgmClips();const ls=kind==='vo'?state.audioCfg.voClips:state.audioCfg.bgmClips,c=ls.find(x=>x.id===id)||ls[0];if(c){clipSetDb(c,0,false);c.fadeIn=0;c.fadeOut=0;}}
  else if(kind==='sfx'){const sx=getActVar(getShot(shId))?.sfx.find(x=>x.id===id);if(sx){clipSetDb(sx,0,true);sx.fadeIn=0;sx.fadeOut=0;sx.inT=0;}}
  else if(kind==='proj'){setMasterDb('vo',0);setMasterDb('bgm',0);setMasterDb('sfx',0);}
  if(playing)startAudioAt(currentT);scheduleSave();renderInsp();
}
function ccResetAdjust(shId){
  const s=getShot(shId);if(!s)return;pushUndo('Reset Adjust');
  Object.assign(getActVar(s).bg,{bri:100,con:100,sat:100,blur:0,vig:36,tintAmt:0});
  scheduleSave();renderInsp();reqRender();
}
function ccResetOvBasic(shId,ovId){
  const o=getOv(shId,ovId);if(!o)return;pushUndo('Reset Transform');
  Object.assign(o,{x:50,y:50,scale:1,rot:0,opacity:100});
  scheduleSave();renderInsp();reqRender();
}
function ccKFRow(lbl,kind,id,shId,prop,val,mn,mx,step,unit,dec){
  return ccRow({lbl,kind,id,shId,prop,val,min:mn,max:mx,step,unit,dec,kf:true,kfInfo:kfPropInfo(kind,id,shId,prop)});
}
function renderInsp(){
  const titleEl=$('inspTitle'),tabsEl=$('inspSubtabs'),body=$('inspBody');if(!body)return;
  const hasKF=Boolean(_selKF&&_selKF.kind===sel.kind&&_selKF.id===sel.id);
  if(hasKF&&activeInspTab==='kf'){
    const kfTabs=sel.kind==='shot'?[['basic','Basic'],['crop','Crop'],['speed','Speed'],['anim','Anim'],['adjust','Adjust'],['vars','A/B/C']]:sel.kind==='ov'?[['basic','Basic'],['anim','Anim'],['style','Style']]:[['basic','Basic']];
    tabsEl.innerHTML=ccTabsHtml(kfTabs,true);
    body.innerHTML=renderSelKFTab();return;
  }
  if(sel.kind==='trans'){
    const sh=getShot(sel.id),vr=getActVar(sh);if(!sh||!vr)return;const bg=vr.bg;
    titleEl.textContent='Transition';tabsEl.innerHTML='<button class="itab on">Basic</button>';
    body.innerHTML=ccSec('Transition',
      '<div class="cc-flbl">Type<select class="cc-inp" onchange="pushUndo();getActVar(getShot(\''+sh.id+'\')).bg.trans=this.value;renderTimeline();reqRender()">'+TRANS_LIST.map(x=>'<option value="'+x+'" '+(bg.trans===x?'selected':'')+'>'+x+'</option>').join('')+'</select></div>'
      +ccRow({lbl:'Duration',kind:'trans',id:sh.id,prop:'transDur',val:bg.transDur??.28,min:.05,max:1.5,step:.05,unit:'s',dec:2})
      +'<div class="cc-flbl">Easing<select class="cc-inp" onchange="pushUndo();getActVar(getShot(\''+sh.id+'\')).bg.transEase=this.value">'+['out','inout','linear'].map(e=>'<option value="'+e+'" '+((bg.transEase||'out')===e?'selected':'')+'>'+e+'</option>').join('')+'</select></div>'
      +'<div class="cc-flbl">Trans SFX<div class="row" style="gap:4px"><select class="cc-inp" style="flex:1" onchange="pushUndo();getActVar(getShot(\''+sh.id+'\')).bg.transSfx=this.value"><option value="">None</option>'+SFX_LIST.map(k=>'<option value="'+k+'" '+(bg.transSfx===k?'selected':'')+'>'+k+'</option>').join('')+'</select><button class="btn-xs" onclick="const b=getActVar(getShot(\''+sh.id+'\')).bg;if(b.transSfx)playBuiltinSFX(b.transSfx,(b.transVol??85)/100)">&#x25B6;</button></div></div>'
      +ccRow({lbl:'SFX Level',kind:'trans',id:sh.id,prop:'transVol',val:bg.transVol??85,min:0,max:150,step:1,unit:'%',dec:0})
      +'<div class="cc-btnrow"><button onclick="previewCutLoop(\''+sh.id+'\')">Loop Cut</button><button class="acc" onclick="applyTransAll()">Apply All</button></div>'
    );return;
  }
  if(sel.kind==='vo'||sel.kind==='bgm'){
    const isV=sel.kind==='vo',ls=isV?getVoClips():getBgmClips(),c=ls.find(x=>x.id===sel.id)||ls[0];
    titleEl.textContent=isV?'Voiceover':'Music';tabsEl.innerHTML=ccTabsHtml([['basic','Basic']],hasKF);
    if(!c){body.innerHTML=ccSec('No Clip','<p class="note">Drop an audio file onto the timeline.</p>');return;}
    const maxF=Math.max(1,+Math.min(10,c.dur).toFixed(1));
    const basicBody=ccKFRow('Volume',sel.kind,c.id,null,'db',clipGetDb(c,false),-40,15,0.1,'dB',1)
      +ccRow({lbl:'Fade in',kind:sel.kind,id:c.id,prop:'fadeIn',val:c.fadeIn||0,min:0,max:maxF,step:0.1,unit:'s',dec:1})
      +ccRow({lbl:'Fade out',kind:sel.kind,id:c.id,prop:'fadeOut',val:c.fadeOut||0,min:0,max:maxF,step:0.1,unit:'s',dec:1})
      +ccRow({lbl:'Trim Start',kind:sel.kind,id:c.id,prop:'inT',val:c.inT||0,min:0,max:Math.max(1,+(mediaPool[c.assetId]?.dur||60).toFixed(1)),step:0.1,unit:'s',dec:1})
      +renderNormRow(c,isV?'vo':'bgm',sel.kind,c.id,null);
    const timBody='<div class="cc-g3"><label class="cc-flbl">Start<input class="cc-inp" type="number" step="0.05" value="'+c.start.toFixed(2)+'" onchange="setAudTDE(\''+sel.kind+'\',\''+c.id+'\',\'start\',+this.value)"/></label><label class="cc-flbl">Dur<input class="cc-inp" type="number" step="0.05" min="0.1" value="'+c.dur.toFixed(2)+'" onchange="setAudTDE(\''+sel.kind+'\',\''+c.id+'\',\'dur\',+this.value)"/></label><label class="cc-flbl">End<input class="cc-inp" type="number" step="0.05" value="'+(c.start+c.dur).toFixed(2)+'" onchange="setAudTDE(\''+sel.kind+'\',\''+c.id+'\',\'end\',+this.value)"/></label></div>'
      +'<div class="cc-btnrow"><button onclick="goTo('+c.start.toFixed(2)+',\''+sel.kind+'\',\''+c.id+'\')">Go</button><button class="red" onclick="deleteSelected()">Delete</button></div>';
    const silRows=(state.audioCfg.silences||[]).map(s=>'<div class="row" style="gap:3px"><input class="cc-inp" type="number" step="0.05" value="'+s.start+'" onchange="updSil(\''+s.id+'\',\'start\',+this.value)"/><input class="cc-inp" type="number" step="0.05" value="'+s.end+'" onchange="updSil(\''+s.id+'\',\'end\',+this.value)"/><select class="cc-inp" style="width:66px;padding:0 2px" onchange="updSil(\''+s.id+'\',\'target\',this.value)"><option value="bgm" '+(s.target!=='vo'&&s.target!=='both'?'selected':'')+'>BGM</option><option value="vo" '+(s.target==='vo'?'selected':'')+'>VO</option><option value="both" '+(s.target==='both'?'selected':'')+'>Both</option></select><button class="btn-xs btn-red" onclick="pushUndo();state.audioCfg.silences=state.audioCfg.silences.filter(x=>x.id!==\''+s.id+'\');renderInsp();renderTimeline()">&times;</button></div>').join('');
    body.innerHTML=ccSec('Basic',basicBody,{chk:!c.disabled,onChk:'audClipSet(\''+sel.kind+'\',\''+c.id+'\',\'disabled\',!this.checked);renderTimeline()',onReset:'ccResetAud(\''+sel.kind+'\',\''+c.id+'\',null)'})
      +ccSec('Timing & Silences',timBody+'<div class="cc-btnrow"><button onclick="pushUndo();state.audioCfg.silences.push({id:uid(\'sil\'),start:+currentT.toFixed(2),end:+(currentT+.3).toFixed(2),target:\'bgm\'});renderInsp();renderTimeline()">+ Silence Cut</button></div>'+silRows,{folded:true});
    return;
  }
  if(sel.kind==='sfx'){
    const sh=getShot(sel.shId)||getShot(activeShotId),vr=sh&&getActVar(sh),sx=vr?.sfx.find(x=>x.id===sel.id);if(!sx)return;
    titleEl.textContent='SFX: '+(sx.name||sx.kind);tabsEl.innerHTML=ccTabsHtml([['basic','Basic']],hasKF);
    const d=getSfxDur(sx),maxF=Math.max(.5,+Math.min(5,d).toFixed(1));
    const basicBody=ccKFRow('Volume','sfx',sx.id,sh.id,'db',clipGetDb(sx,true),-40,15,0.1,'dB',1)
      +ccRow({lbl:'Fade in',kind:'sfx',id:sx.id,shId:sh.id,prop:'fadeIn',val:sx.fadeIn||0,min:0,max:maxF,step:0.05,unit:'s',dec:2})
      +ccRow({lbl:'Fade out',kind:'sfx',id:sx.id,shId:sh.id,prop:'fadeOut',val:sx.fadeOut||0,min:0,max:maxF,step:0.05,unit:'s',dec:2})
      +ccRow({lbl:'Trim Start',kind:'sfx',id:sx.id,shId:sh.id,prop:'inT',val:sx.inT||0,min:0,max:Math.max(1,+(mediaPool[sx.assetId]?.dur||d||10).toFixed(1)),step:0.05,unit:'s',dec:2})
      +renderNormRow(sx,'sfx','sfx',sx.id,sh.id);
    const srcBody='<div class="cc-flbl">Name<input class="cc-inp" type="text" value="'+esc(sx.name||'')+'" onchange="sfxSet(\''+sh.id+'\',\''+sx.id+'\',\'name\',this.value,1)"/></div>'
      +'<div class="cc-g2"><label class="cc-flbl">Source<select class="cc-inp" onchange="sfxSet(\''+sh.id+'\',\''+sx.id+'\',\'source\',this.value,1)"><option value="builtin" '+(sx.source!=='custom'?'selected':'')+'>Tag</option><option value="custom" '+(sx.source==='custom'?'selected':'')+'>File</option></select></label>'
      +(sx.source==='custom'?'<label class="cc-flbl">File<select class="cc-inp" onchange="sfxSet(\''+sh.id+'\',\''+sx.id+'\',\'assetId\',this.value||null,1)">'+mediaOpts(['audio'],sx.assetId)+'</select></label>':'<label class="cc-flbl">Tag<select class="cc-inp" onchange="sfxSet(\''+sh.id+'\',\''+sx.id+'\',\'kind\',this.value,1)">'+SFX_LIST.map(k=>'<option value="'+k+'" '+(sx.kind===k?'selected':'')+'>'+k+'</option>').join('')+'</select></label>')+'</div>'
      +'<div class="cc-g3"><label class="cc-flbl">Start<input class="cc-inp" type="number" step="0.05" value="'+(sh.start+(sx.off||0)).toFixed(2)+'" onchange="setSfxTDE(\''+sh.id+'\',\''+sx.id+'\',\'start\',+this.value)"/></label><label class="cc-flbl">Dur<input class="cc-inp" type="number" step="0.05" min="0.04" value="'+d.toFixed(2)+'" onchange="setSfxTDE(\''+sh.id+'\',\''+sx.id+'\',\'dur\',+this.value)"/></label><label class="cc-flbl">End<input class="cc-inp" type="number" step="0.05" value="'+(sh.start+(sx.off||0)+d).toFixed(2)+'" onchange="setSfxTDE(\''+sh.id+'\',\''+sx.id+'\',\'end\',+this.value)"/></label></div>'
      +'<div class="cc-btnrow"><button onclick="playSFXItem(getActVar(getShot(\''+sh.id+'\')).sfx.find(x=>x.id===\''+sx.id+'\'))">&#x25B6; Test</button><button onclick="trimSfxToCut(\''+sh.id+'\',\''+sx.id+'\')">Fit Cut</button><button class="red" onclick="deleteSelected()">Del</button></div>';
    body.innerHTML=ccSec('Basic',basicBody,{chk:!sx.disabled,onChk:'sfxSet(\''+sh.id+'\',\''+sx.id+'\',\'disabled\',!this.checked,1)',onReset:'ccResetAud(\'sfx\',\''+sx.id+'\',\''+sh.id+'\')'})
      +ccSec('Source & Timing',srcBody,{folded:false});
    return;
  }
  if(sel.kind==='fx'){
    const sh=getShot(sel.shId)||getShot(activeShotId),vr=sh&&getActVar(sh),vx=vr?.vfx.find(x=>x.id===sel.id);if(!vx)return;
    titleEl.textContent='Effect: '+(vx.name||vx.type);tabsEl.innerHTML=ccTabsHtml([['basic','Basic']],hasKF);
    body.innerHTML=ccSec('Basic',
      '<div class="cc-g2"><label class="cc-flbl">Effect<select class="cc-inp" onchange="vfxSet(\''+sh.id+'\',\''+vx.id+'\',\'type\',this.value,1)">'+VFX_TYPES.map(t=>'<option value="'+t+'" '+(vx.type===t?'selected':'')+'>'+t+'</option>').join('')+'</select></label><label class="cc-flbl">Color<input class="cc-inp" style="padding:2px" type="color" value="'+(vx.color||'#FFFFFF')+'" oninput="vfxSet(\''+sh.id+'\',\''+vx.id+'\',\'color\',this.value)"/></label></div>'
      +ccKFRow('Intensity','fx',vx.id,sh.id,'intensity',vx.intensity??20,0,100,1,'%',0)
      +'<div class="cc-g3"><label class="cc-flbl">Start<input class="cc-inp" type="number" step="0.05" value="'+(sh.start+(vx.off||0)).toFixed(2)+'" onchange="setVfxTDE(\''+sh.id+'\',\''+vx.id+'\',\'start\',+this.value)"/></label><label class="cc-flbl">Dur<input class="cc-inp" type="number" step="0.05" min="0.05" value="'+(vx.dur||.45).toFixed(2)+'" onchange="setVfxTDE(\''+sh.id+'\',\''+vx.id+'\',\'dur\',+this.value)"/></label><label class="cc-flbl">End<input class="cc-inp" type="number" step="0.05" value="'+(sh.start+(vx.off||0)+(vx.dur||.45)).toFixed(2)+'" onchange="setVfxTDE(\''+sh.id+'\',\''+vx.id+'\',\'end\',+this.value)"/></label></div>'
      +'<div class="cc-btnrow"><button onclick="goTo('+(sh.start+(vx.off||0)+.05).toFixed(2)+',\'fx\',\''+vx.id+'\')">Go</button><button class="red" onclick="deleteSelected()">Delete</button></div>',
      {chk:!vx.disabled,onChk:'vfxSet(\''+sh.id+'\',\''+vx.id+'\',\'disabled\',!this.checked,1)'}
    );return;
  }
  if(sel.kind==='sub'){
    const c=state.cues.find(x=>x.id===sel.id);if(!c)return;
    const hasFx=Boolean(c.fxList?.length);
    titleEl.textContent='Caption';tabsEl.innerHTML=ccTabsHtml([['basic','Basic'],...(hasFx?[['effects','Effects']]:[])],hasKF);
    if(activeInspTab==='effects'&&hasFx){body.innerHTML=renderElemFXPanel('sub',c.id,null,c.start,c.end-c.start,c.fxList);return;}
    const bHtml='<label class="cc-flbl">Text<textarea class="cc-inp" style="height:56px;resize:vertical" oninput="const x=state.cues.find(q=>q.id===\''+c.id+'\');if(x){x.text=this.value;state.subCfg.rawSrt=cuesToWordSRT(state.cues);renderTimeline();reqRender()}" onchange="pushUndo();scheduleSave()">'+esc(c.text||'')+'</textarea></label>'
      +ccKFRow('Y Position','sub',c.id,null,'yOv',c.yOv??state.subCfg.y,5,95,0.5,'%',1)
      +ccKFRow('Font Size','sub',c.id,null,'sizeOv',c.sizeOv??state.subCfg.size,20,140,1,'px',0)
      +'<div class="cc-g3"><label class="cc-flbl">Start<input class="cc-inp" type="number" step="0.05" value="'+c.start.toFixed(2)+'" onchange="setSubTDE(\''+c.id+'\',\'start\',+this.value)"/></label><label class="cc-flbl">Dur<input class="cc-inp" type="number" step="0.05" min="0.1" value="'+(c.end-c.start).toFixed(2)+'" onchange="setSubTDE(\''+c.id+'\',\'dur\',+this.value)"/></label><label class="cc-flbl">End<input class="cc-inp" type="number" step="0.05" value="'+c.end.toFixed(2)+'" onchange="setSubTDE(\''+c.id+'\',\'end\',+this.value)"/></label></div>'
      +'<div class="cc-btnrow"><button onclick="mergeCueNext(\''+c.id+'\')">Merge</button><button onclick="autoWordsCue(\''+c.id+'\')">Auto-Words</button><button class="red" onclick="deleteSelected()">Del</button></div>';
    body.innerHTML=ccSec('Basic',bHtml,{chk:!c.disabled,onChk:'pushUndo();const x=state.cues.find(q=>q.id===\''+c.id+'\');if(x){x.disabled=!this.checked;renderTimeline();reqRender()}'})
      +ccSec('Words & Timing',(typeof renderWordStrip==='function'?renderWordStrip(c):'')+'<div class="cc-btnrow"><button class="acc" onclick="startTapSync(\'cue\',\''+c.id+'\')">&#x25B6; Tap-Sync</button></div>',{folded:true});
    return;
  }
  if(sel.kind==='shot'){
    const sh=getShot(sel.id);if(!sh)return;const vr=getActVar(sh),bg=vr.bg,hasFx=Boolean(bg.fxList?.length);
    titleEl.textContent=sh.name.slice(0,22);
    tabsEl.innerHTML=ccTabsHtml([['basic','Basic'],...(hasFx?[['effects','FX']]:[]),['crop','Crop'],['speed','Speed'],['anim','Anim'],['adjust','Adjust'],['vars','A/B/C']],hasKF);
    if(activeInspTab==='effects'&&hasFx){body.innerHTML=renderElemFXPanel('shot',sh.id,sh.id,sh.start,sh.end-sh.start,bg.fxList);return;}
    if(activeInspTab==='basic'){
      const vidSec=bg.assetId&&mediaPool[bg.assetId]?.kind==='video'
        ? ccSec('Audio',ccKFRow('Volume','shot',sh.id,sh.id,'db',clipGetDb(bg,false),-40,15,0.1,'dB',1)+renderNormRow(bg,'vo','shot',sh.id,sh.id))
        : '';
      const bRows=ccKFRow('Scale','shot',sh.id,sh.id,'zoom',bg.zoom||1,0.2,4,0.01,'x',2)
        +ccKFRow('Position X','shot',sh.id,sh.id,'panX',bg.panX||0,-1080,1080,1,'',0)
        +ccKFRow('Position Y','shot',sh.id,sh.id,'panY',bg.panY||0,-1200,1200,1,'',0)
        +ccKFRow('Opacity','shot',sh.id,sh.id,'opacity',bg.opacity??100,0,100,1,'%',0)
        +(bg.mode==='card'?ccKFRow('Rotation','shot',sh.id,sh.id,'cardRot',bg.cardRot||0,-180,180,1,'deg',0):'')
        +'<div class="cc-btnrow"><button onclick="pushUndo();bgSet(\''+sh.id+'\',\'panX\',0);bgSet(\''+sh.id+'\',\'panY\',0);renderInsp()">Center</button><button onclick="pushUndo();bgSet(\''+sh.id+'\',\'flipX\',!getActVar(getShot(\''+sh.id+'\')).bg.flipX)">Flip</button><button onclick="window._htmlTgt=\''+sh.id+'\';$(\'htmlShotInp\').click()">Swap</button><button class="red" onclick="delShotById(\''+sh.id+'\')">Del</button></div>';
      const metaSec='<div class="cc-g2"><label class="cc-flbl">Name<input class="cc-inp" type="text" value="'+esc(sh.name)+'" onchange="pushUndo();getShot(\''+sh.id+'\').name=this.value;renderTimeline();renderLib()"/></label><label class="cc-flbl">Mode<select class="cc-inp" onchange="pushUndo();bgSet(\''+sh.id+'\',\'mode\',this.value);renderInsp()"><option value="bleed" '+(bg.mode==='bleed'?'selected':'')+'>Bleed</option><option value="card" '+(bg.mode==='card'?'selected':'')+'>Card</option></select></label></div>'
        +'<div class="cc-g3"><label class="cc-flbl">Start<input class="cc-inp" type="number" step="0.05" value="'+sh.start.toFixed(2)+'" onchange="setShotTDE(\''+sh.id+'\',\'start\',+this.value)"/></label><label class="cc-flbl">Dur<input class="cc-inp" type="number" step="0.05" min="0.2" value="'+(sh.end-sh.start).toFixed(2)+'" onchange="setShotTDE(\''+sh.id+'\',\'dur\',+this.value)"/></label><label class="cc-flbl">End<input class="cc-inp" type="number" step="0.05" value="'+sh.end.toFixed(2)+'" onchange="setShotTDE(\''+sh.id+'\',\'end\',+this.value)"/></label></div>'
        +'<label class="cc-flbl">Notes<textarea class="cc-inp" style="height:44px;resize:vertical" onchange="pushUndo();getShot(\''+sh.id+'\').notes=this.value">'+esc(sh.notes||'')+'</textarea></label>';
      body.innerHTML=ccSec('Basic',bRows,{chk:!sh.disabled,onChk:'pushUndo();getShot(\''+sh.id+'\').disabled=!this.checked;renderTimeline();reqRender()',onReset:'resetShotBg(\''+sh.id+'\')'})+vidSec+ccSec('Shot Info',metaSec,{folded:true});
    }else if(activeInspTab==='adjust'){
      body.innerHTML=ccSec('Adjust',
        ccKFRow('Brightness','shot',sh.id,sh.id,'bri',bg.bri??100,25,150,1,'%',0)
        +ccKFRow('Contrast','shot',sh.id,sh.id,'con',bg.con??100,50,160,1,'%',0)
        +ccKFRow('Saturation','shot',sh.id,sh.id,'sat',bg.sat??100,0,180,1,'%',0)
        +ccKFRow('Blur','shot',sh.id,sh.id,'blur',bg.blur||0,0,40,0.5,'px',1)
        +ccKFRow('Vignette','shot',sh.id,sh.id,'vig',bg.vig??36,0,80,1,'%',0)
        +ccRow({lbl:'Tint Amount',kind:'shot',id:sh.id,shId:sh.id,prop:'tintAmt',val:bg.tintAmt||0,min:0,max:85,step:1,unit:'%',dec:0})
        +'<label class="cc-flbl">Tint Color<input class="cc-inp" type="color" style="padding:2px" value="'+(bg.tint||'#000000')+'" oninput="bgSet(\''+sh.id+'\',\'tint\',this.value)"/></label>',
        {onReset:'ccResetAdjust(\''+sh.id+'\')'}
      );
    }else if(activeInspTab==='crop'){
      body.innerHTML=ccSec('Crop & Mask',
        ['cropT','cropB','cropL','cropR'].map((k,i)=>ccRow({lbl:['Top','Bottom','Left','Right'][i],kind:'shot',id:sh.id,shId:sh.id,prop:k,val:bg[k]||0,min:0,max:90,step:1,unit:'%',dec:0})).join('')
        +'<div class="cc-g2"><label class="cc-flbl">Mask<select class="cc-inp" onchange="pushUndo();bgSet(\''+sh.id+'\',\'mask\',this.value)">'+['none','rounded','circle','wipeL','wipeR'].map(m=>'<option value="'+m+'" '+((bg.mask||'none')===m?'selected':'')+'>'+m+'</option>').join('')+'</select></label>'
        +'<label class="cc-flbl">Feather<input class="cc-sl" type="range" min="0" max="60" value="'+(bg.feather||0)+'" oninput="bgSet(\''+sh.id+'\',\'feather\',+this.value);ccFillTrack(this)"/></label></div>'
        +'<div class="cc-btnrow"><button class="acc" onclick="toggleCropMode()">'+(_cropMode?'Done Cropping':'Drag on Canvas')+'</button><button onclick="pushUndo();Object.assign(getActVar(getShot(\''+sh.id+'\')).bg,{cropT:0,cropR:0,cropB:0,cropL:0});renderInsp();reqRender()">Reset</button></div>'
      );
    }else if(activeInspTab==='speed'){
      body.innerHTML=ccSec('Speed & Audio',
        ccRow({lbl:'Speed',kind:'shot',id:sh.id,shId:sh.id,prop:'speed',val:bg.speed||1,min:0.25,max:3,step:0.05,unit:'x',dec:2})
        +ccRow({lbl:'Trim',kind:'shot',id:sh.id,shId:sh.id,prop:'trim',val:bg.trim||0,min:0,max:600,step:0.1,unit:'s',dec:1})
        +ccKFRow('Clip Volume','shot',sh.id,sh.id,'db',clipGetDb(bg,false),-40,15,0.1,'dB',1)
        +'<div class="cc-flbl">Speed Ramp<select class="cc-inp" onchange="pushUndo();bgSet(\''+sh.id+'\',\'ramp\',this.value)">'+[['flat','Flat'],['fast_slow','Fast -> Slow'],['slow_fast','Slow -> Fast'],['dip','Bullet Dip']].map(([k,l])=>'<option value="'+k+'" '+((bg.ramp||'flat')===k?'selected':'')+'>'+l+'</option>').join('')+'</select></div>'
        +'<div class="cc-btnrow"><button onclick="freezeFrame()">Freeze</button><button onclick="extractVideoAudio(\''+sh.id+'\')">Extract Audio</button></div>'
      );
    }else if(activeInspTab==='anim'){
      body.innerHTML=ccSec('Motion',
        ccRow({lbl:'Ken Burns',kind:'shot',id:sh.id,shId:sh.id,prop:'ken',val:bg.ken||0,min:0,max:0.25,step:0.01,unit:'',dec:2})
        +'<div class="cc-flbl">Loop Motion<select class="cc-inp" onchange="pushUndo();bgSet(\''+sh.id+'\',\'motion\',this.value)">'+MOTION_LIST.map(m=>'<option value="'+m+'" '+((bg.motion||'none')===m?'selected':'')+'>'+m+'</option>').join('')+'</select></div>'
        +ccRow({lbl:'Amount',kind:'shot',id:sh.id,shId:sh.id,prop:'mAmt',val:bg.mAmt??50,min:0,max:150,step:1,unit:'%',dec:0})
        +ccRow({lbl:'Speed',kind:'shot',id:sh.id,shId:sh.id,prop:'mSpd',val:bg.mSpd||1,min:0.3,max:3,step:0.1,unit:'x',dec:1})
        +'<div class="cc-btnrow"><button class="acc" onclick="addVfxAt(\'shake\',Math.max(getShot(\''+sh.id+'\').start,currentT));renderInsp()">+ Add FX</button></div>'
      );
    }else if(activeInspTab==='vars'){
      body.innerHTML=ccSec('Variants A/B/C','<div class="var-grid">'+Object.keys(sh.variants).map(k=>'<div class="var-box '+(sh.active===k?'on':'')+'" onclick="setVar(\''+sh.id+'\',\''+k+'\')"><canvas id="vt-'+sh.id+'-'+k+'" width="120" height="'+Math.round(120*(state.h/state.w))+'"></canvas><div class="var-lbl">'+k+'</div></div>').join('')+'</div><div class="cc-btnrow"><button class="acc" onclick="openCompareModal(\''+sh.id+'\')">Compare</button><button onclick="forkVar(\''+sh.id+'\')">+ Fork</button><button onclick="setScope(\''+sh.id+'\')">Isolate</button></div>');
      const mt=sh.start+(sh.end-sh.start)*.5;Object.keys(sh.variants).forEach(k=>{const tc=$('vt-'+sh.id+'-'+k);if(tc)renderShotFrame(tc.getContext('2d'),tc.width,tc.height,sh,sh.variants[k],mt,{mini:true});});
    }return;
  }
  if(sel.kind==='ov'){
    const sh=getShot(sel.shId)||getShot(activeShotId),ov=sh&&getOv(sh.id,sel.id);if(!ov)return;
    const hasFx=Boolean(ov.fxList?.length);
    titleEl.textContent=ov.name;
    tabsEl.innerHTML=ccTabsHtml([['basic','Basic'],...(hasFx?[['effects','FX']]:[]),['anim','Anim'],['style','Style']],hasKF);
    if(activeInspTab==='effects'&&hasFx){body.innerHTML=renderElemFXPanel('ov',ov.id,sh.id,sh.start+(ov.off||0),Math.min(ov.dur??99,sh.end-(sh.start+(ov.off||0))),ov.fxList);return;}
    if(activeInspTab==='basic'){
      const tRows=ccKFRow('Scale','ov',ov.id,sh.id,'scale',ov.scale||1,0.2,4,0.01,'x',2)
        +ccKFRow('Position X','ov',ov.id,sh.id,'x',ov.x,-35,135,0.5,'%',1)
        +ccKFRow('Position Y','ov',ov.id,sh.id,'y',ov.y,-35,135,0.5,'%',1)
        +ccKFRow('Rotation','ov',ov.id,sh.id,'rot',ov.rot||0,-180,180,1,'deg',0)
        +ccKFRow('Opacity','ov',ov.id,sh.id,'opacity',ov.opacity??100,0,100,1,'%',0)
        +(ov.type==='image'?'':ccKFRow('Font Size','ov',ov.id,sh.id,'fontSize',ov.fontSize||36,12,220,1,'px',0));
      const cBody=ov.type==='image'
        ? '<div class="cc-btnrow"><button class="acc" onclick="window._ovImgTgt={shId:\''+sh.id+'\',ovId:\''+ov.id+'\',slot:\'assetId\'};$(\'slotVisInp\').click()">Upload Image</button></div><select class="cc-inp" onchange="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'assetId\',this.value||null,1)">'+mediaOpts(['image','video'],ov.assetId)+'</select>'
          +ccRow({lbl:'Width',kind:'ov',id:ov.id,shId:sh.id,prop:'w',val:ov.w||68,min:15,max:100,step:1,unit:'%',dec:0})
        : '<label class="cc-flbl">Text<input class="cc-inp" type="text" value="'+esc(ov.text||'')+'" oninput="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'text\',this.value)"/></label><div class="cc-g2"><label class="cc-flbl">Sub<input class="cc-inp" type="text" value="'+esc(ov.sub||'')+'" oninput="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'sub\',this.value)"/></label><label class="cc-flbl">Val 1<input class="cc-inp" type="number" step="0.1" value="'+(ov.val1??100)+'" onchange="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'val1\',+this.value,1)"/></label></div>';
      const mBody='<div class="cc-g2"><label class="cc-flbl">Name<input class="cc-inp" type="text" value="'+esc(ov.name)+'" onchange="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'name\',this.value,1)"/></label><label class="cc-flbl">Type<select class="cc-inp" onchange="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'type\',this.value,1)">'+OV_TYPES.map(t=>'<option value="'+t+'" '+(ov.type===t?'selected':'')+'>'+t+'</option>').join('')+'</select></label></div>'
        +'<div class="cc-g3"><label class="cc-flbl">Start<input class="cc-inp" type="number" step="0.05" value="'+(sh.start+(ov.off||0)).toFixed(2)+'" onchange="setOvTDE(\''+sh.id+'\',\''+ov.id+'\',\'start\',+this.value)"/></label><label class="cc-flbl">Dur<input class="cc-inp" type="number" step="0.05" min="0.05" value="'+Math.min(ov.dur??99,Math.max(.05,sh.end-(sh.start+(ov.off||0)))).toFixed(2)+'" onchange="setOvTDE(\''+sh.id+'\',\''+ov.id+'\',\'dur\',+this.value)"/></label><label class="cc-flbl">End<input class="cc-inp" type="number" step="0.05" value="'+(sh.start+(ov.off||0)+Math.min(ov.dur??99,Math.max(.05,sh.end-(sh.start+(ov.off||0))))).toFixed(2)+'" onchange="setOvTDE(\''+sh.id+'\',\''+ov.id+'\',\'end\',+this.value)"/></label></div>'
        +'<div class="cc-btnrow"><button onclick="moveOvLayer(\''+sh.id+'\',\''+ov.id+'\',-1)">Back</button><button onclick="moveOvLayer(\''+sh.id+'\',\''+ov.id+'\',1)">Front</button><button onclick="copyOvToAll(\''+sh.id+'\',\''+ov.id+'\')">->ABC</button><button class="red" onclick="deleteSelected()">Del</button></div>';
      body.innerHTML=ccSec('Transform',tRows,{chk:ov.visible,onChk:'ovSet(\''+sh.id+'\',\''+ov.id+'\',\'visible\',this.checked,1)',onReset:'ccResetOvBasic(\''+sh.id+'\',\''+ov.id+'\')'})
        +ccSec('Content',cBody)
        +ccSec('Timing & Layer',mBody,{folded:true});
    }else if(activeInspTab==='anim'){
      body.innerHTML=ccSec('Animation',
        '<div class="cc-flbl">Entrance<select class="cc-inp" onchange="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'anim\',this.value,1)">'+['pop','stamp','fade','none'].map(a=>'<option value="'+a+'" '+(ov.anim===a?'selected':'')+'>'+a+'</option>').join('')+'</select></div>'
        +'<div class="cc-g2"><label class="cc-flbl">In Trans<select class="cc-inp" onchange="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'inTrans\',this.value,1)"><option value="">None</option>'+TRANS_LIST.map(x=>'<option value="'+x+'" '+(ov.inTrans===x?'selected':'')+'>'+x+'</option>').join('')+'</select></label><label class="cc-flbl">Out Trans<select class="cc-inp" onchange="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'outTrans\',this.value,1)"><option value="">None</option>'+TRANS_LIST.map(x=>'<option value="'+x+'" '+(ov.outTrans===x?'selected':'')+'>'+x+'</option>').join('')+'</select></label></div>'
        +'<div class="cc-flbl">Motion<select class="cc-inp" onchange="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'motion\',this.value,1)">'+MOTION_LIST.map(m=>'<option value="'+m+'" '+((ov.motion||'none')===m?'selected':'')+'>'+m+'</option>').join('')+'</select></div>'
        +ccRow({lbl:'Amount',kind:'ov',id:ov.id,shId:sh.id,prop:'mAmt',val:ov.mAmt??50,min:0,max:150,step:1,unit:'%',dec:0})
        +ccRow({lbl:'Speed',kind:'ov',id:ov.id,shId:sh.id,prop:'mSpd',val:ov.mSpd||1,min:0.3,max:3,step:0.1,unit:'x',dec:1})
      );
    }else{
      body.innerHTML=ccSec('Style',
        '<div class="g4"><label class="cc-flbl">Main<input class="cc-inp" style="padding:2px" type="color" value="'+(ov.color||'#FFD400')+'" oninput="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'color\',this.value)"/></label><label class="cc-flbl">C1<input class="cc-inp" style="padding:2px" type="color" value="'+(ov.color1||'#FF3B4E')+'" oninput="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'color1\',this.value)"/></label><label class="cc-flbl">C2<input class="cc-inp" style="padding:2px" type="color" value="'+(ov.color2||'#2EE66B')+'" oninput="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'color2\',this.value)"/></label><label class="cc-flbl">BG<input class="cc-inp" style="padding:2px" type="color" value="'+(ov.bgColor||'#0e0e14')+'" oninput="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'bgColor\',this.value)"/></label></div>'
        +'<div class="cc-g2"><label class="cc-flbl">Font<select class="cc-inp" onchange="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'font\',this.value,1)">'+Object.entries(FONT_MAP).map(([k,v])=>'<option value="'+k+'" '+(ov.font===k?'selected':'')+'>'+v.label+'</option>').join('')+'</select></label><label class="cc-flbl">Blend<select class="cc-inp" onchange="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'blend\',this.value,1)">'+['normal','multiply','screen','overlay'].map(b=>'<option value="'+b+'" '+((ov.blend||'normal')===b?'selected':'')+'>'+b+'</option>').join('')+'</select></label></div>'
        +ovExtraFields(sh,ov)
      );
    }return;
  }
  titleEl.textContent='Project';tabsEl.innerHTML='<button class="itab on">Basic</button>';
  const mixBody=ccRow({lbl:'VO Master',kind:'proj',id:'p',prop:'voDb',val:getMasterDb('vo'),min:-40,max:15,step:0.1,unit:'dB',dec:1})
    +ccRow({lbl:'BGM Master',kind:'proj',id:'p',prop:'bgmDb',val:getMasterDb('bgm'),min:-40,max:15,step:0.1,unit:'dB',dec:1})
    +ccRow({lbl:'SFX Master',kind:'proj',id:'p',prop:'sfxDb',val:getMasterDb('sfx'),min:-40,max:15,step:0.1,unit:'dB',dec:1})
    +ccRow({lbl:'Auto-Duck',kind:'proj',id:'p',prop:'duckAmt',val:state.audioCfg.duckAmt??55,min:0,max:100,step:1,unit:'%',dec:0})
    +'<div class="cc-norm"><div class="cc-norm-top"><label class="cc-norm-lbl"><input type="checkbox" class="cc-chk" '+(state.audioCfg.normOn?'checked':'')+' onchange="toggleNormalize()"/>Normalize all audio</label><span class="cc-norm-tag">'+(state.audioCfg.normOn?'Active':'Off')+'</span></div><div class="cc-norm-sub">VO -14 / SFX -16 / BGM -24 LUFS. Master sliders stay 0.0dB offsets.</div></div>'
    +'<label class="cc-norm-lbl" style="font-size:.73rem"><input type="checkbox" class="cc-chk" '+(state.audioCfg.autoDuck?'checked':'')+' onchange="pushUndo();state.audioCfg.autoDuck=this.checked"/>Duck music under captions</label>';
  const projBody='<label class="cc-flbl">Title<input class="cc-inp" type="text" value="'+esc(state.title)+'" onchange="pushUndo();state.title=this.value;$(\'projNameTop\').textContent=this.value"/></label>'
    +'<div class="cc-g2"><label class="cc-flbl">Duration(s)<input class="cc-inp" type="number" step="0.5" min="3" value="'+state.dur+'" onchange="pushUndo();state.dur=Math.max(3,+this.value||30);renderTimeline()"/></label><label class="cc-flbl">FPS<select class="cc-inp" onchange="pushUndo();state.fps=+this.value"><option value="30" '+(state.fps===30?'selected':'')+'>30</option><option value="60" '+(state.fps===60?'selected':'')+'>60</option></select></label></div>'
    +ccRow({lbl:'Film Grain',kind:'proj',id:'p',prop:'grain',val:state.grain||0,min:0,max:35,step:1,unit:'',dec:0})
    +'<label class="cc-norm-lbl" style="font-size:.73rem"><input type="checkbox" class="cc-chk" '+(state.progOn?'checked':'')+' onchange="pushUndo();state.progOn=this.checked;reqRender()"/>Top Progress Bar</label>';
  body.innerHTML=ccSec('Audio Mix',mixBody,{onReset:'ccResetAud(\'proj\',\'p\',null)'})+ccSec('Project Settings',projBody);
}
/* PT_V62_P1 */