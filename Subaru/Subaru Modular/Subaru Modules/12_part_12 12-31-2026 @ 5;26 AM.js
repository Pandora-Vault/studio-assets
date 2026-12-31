function applyThemeAndGrid(){
  document.documentElement.dataset.theme=ui.theme||'teal';
  document.documentElement.dataset.grid=ui.gridSz||'m';
}
applyThemeAndGrid();
const _vidAudNodes=new WeakMap();
function getOrMkVidNode(el){
  if(!ac||!el)return null;
  if(_vidAudNodes.has(el))return _vidAudNodes.get(el);
  try{const src=ac.createMediaElementSource(el),g=ac.createGain();src.connect(g);g.connect(voAna||window._lim||ac.destination);const rec={src,g};_vidAudNodes.set(el,rec);return rec;}
  catch{_vidAudNodes.set(el,null);return null;}
}
function ensureVidAudBuf(m){
  if(!m||m.kind!=='video'||!m.blob||m._vidAudBuf||m._vidAudLoading||m._vidAudFail)return;
  ensureAC();if(!ac)return;m._vidAudLoading=true;
  m.blob.arrayBuffer().then(ab=>ac.decodeAudioData(ab)).then(b=>{m._vidAudBuf=b;m._vidAudLoading=false;if(sel.kind==='shot')renderInsp();}).catch(()=>{m._vidAudFail=true;m._vidAudLoading=false;});
}
function syncLiveVidAudio(el,asset,bg,lt,isPlaying){
  const muteFlag=isMuted('shot')||isHidden('shot')||(anyAudioSolo()&&!isSolo('shot'));
  const rawDb=Array.isArray(bg.kfs)&&bg.kfs.some(k=>k.prop==='db')?evalKF(clipGetDb(bg,false),bg.kfs,'db',lt):clipGetDb(bg,false);
  const wantAud=rawDb>-59&&((bg.vol??0)>0||typeof bg.db==='number');
  if(wantAud&&asset)ensureVidAudBuf(asset);
  const ex=_vidAudNodes.has(el)?_vidAudNodes.get(el):undefined;
  if(!wantAud&&ex===undefined){el.muted=true;return;}
  if(ac&&isPlaying){
    const rec=ex!==undefined?ex:getOrMkVidNode(el);
    if(rec){
      el.muted=false;el.volume=1;
      const nL=asset?._vidAudBuf?getNormGain(asset._vidAudBuf,'vo',bg):1;
      const lin=(muteFlag||!wantAud)?0:clamp(nL*dbToLin(rawDb),0,4);
      try{rec.g.gain.setTargetAtTime(lin,ac.currentTime,0.02);}catch{rec.g.gain.value=lin;}
      return;
    }
  }
  el.muted=muteFlag||!wantAud;el.volume=clamp(dbToLin(rawDb),0,1);
}
function renderEqDetailsHtml(buf,role,clip,isSfx){
  if(!buf)return '<div id="eqNoteBox" class="cc-eq-note off">Equalized Audio: '+(isSfx?'Link or pick sound file to see level change.':'Waiting for audio buffer...')+'</div>';
  const info=measureBufLUFS(buf);if(!info||info.lufs<=-60)return '<div id="eqNoteBox" class="cc-eq-note off">Equalized Audio: File is silent or too short to measure.</div>';
  const tgt=LUFS_TARGETS[role]??-16,rawL=info.lufs,on=isNormActive(clip),userDb=clipGetDb(clip,isSfx);
  if(!on)return '<div id="eqNoteBox" class="cc-eq-note off"><b>Equalized Audio OFF</b> &middot; Raw: '+rawL.toFixed(1)+' LUFS (Peak '+fmtDb(info.peakDb)+'dB)<div class="cc-eq-sub">Turn on Normalize above to auto-level to '+tgt+' LUFS without moving your slider.</div></div>';
  const adj=getNormAdjustDb(buf,role,clip),afterEq=+(rawL+adj).toFixed(1);
  const capped=(rawL+adj<tgt-0.3&&info.peakDb+adj>=-1.2);
  const finalL=+(afterEq+userDb).toFixed(1),eqW=(adj>=0?'+':'')+adj.toFixed(1)+'dB';
  return '<div id="eqNoteBox" class="cc-eq-note on"><b>Equalized Audio Enabled:</b> Changed from <b>'+rawL.toFixed(1)+' LUFS</b> to <b>'+afterEq.toFixed(1)+' LUFS</b> ('+eqW+(capped?', peak capped at -1.0dB':'')+')<div class="cc-eq-sub">Your slider: <b>'+fmtDb(userDb)+'dB</b> (unchanged) &rarr; Plays at ~<b>'+finalL.toFixed(1)+' LUFS</b> &middot; Peak '+fmtDb(info.peakDb)+'dB</div></div>';
}
function getTagEqMini(k){
  const b=getSlotBufSync(k);if(!b)return '';
  const info=measureBufLUFS(b);if(!info||info.lufs<=-60)return '';
  if(!state.audioCfg?.normOn)return '<div class="cc-tag-eq" style="color:#8b8f9c">Raw: '+info.lufs.toFixed(1)+' LUFS (Eq OFF)</div>';
  const adj=getNormAdjustDb(b,'sfx',null),aft=+(info.lufs+adj).toFixed(1);
  return '<div class="cc-tag-eq">Eq: '+info.lufs.toFixed(1)+' &rarr; '+aft.toFixed(1)+' LUFS ('+(adj>=0?'+':'')+adj.toFixed(1)+'dB)</div>';
}
const _v62OrigCCApply=ccApplyProp;
ccApplyProp=function(kind,id,shId,prop,val,kfIdx,commit){
  if(kfIdx<0&&(kind==='vo'||kind==='bgm')&&prop==='db'){
    if(kind==='vo')materializeVoClips();else materializeBgmClips();
    const ls=kind==='vo'?state.audioCfg.voClips:state.audioCfg.bgmClips,c=ls.find(x=>x.id===id)||ls[0];if(!c)return;
    clipSetDb(c,val<=-39.9?-60:val,false);
    if(playing&&ac){const lin=dbToLin(clipGetDb(c,false));activeGainRefs.forEach(r=>{if(r.id===c.id){const t=Math.max(0.0001,r.normLin*lin);try{r.g.gain.cancelScheduledValues(ac.currentTime);r.g.gain.setTargetAtTime(t,ac.currentTime,0.015);}catch{r.g.gain.value=t;}}});}
    const eb=$('eqNoteBox');if(eb){const m=c.assetId&&mediaPool[c.assetId];eb.outerHTML=renderEqDetailsHtml(m?.buf||null,kind,c,false);}
    scheduleSave();return;
  }
  if(kfIdx<0&&kind==='sfx'&&prop==='db'){
    const s=getShot(shId),sx=s&&getActVar(s)?.sfx.find(x=>x.id===id);
    if(sx){clipSetDb(sx,val<=-39.9?-60:val,true);const eb=$('eqNoteBox');if(eb){const b=sx.source==='custom'?mediaPool[sx.assetId]?.buf:getSlotBufSync(sx.kind);eb.outerHTML=renderEqDetailsHtml(b||null,'sfx',sx,true);}scheduleSave();return;}
  }
  if(kfIdx<0&&kind==='shot'&&prop==='db'){
    const s=getShot(id);if(s){const bg=getActVar(s).bg;clipSetDb(bg,val<=-39.9?-60:val,false);const eb=$('eqNoteBox');if(eb){const m=bg.assetId&&mediaPool[bg.assetId];eb.outerHTML=renderEqDetailsHtml(m?._vidAudBuf||null,'vo',bg,false);}scheduleSave();return;}
  }
  if(kfIdx<0&&(kind==='vo'||kind==='bgm')&&(prop==='fadeIn'||prop==='fadeOut'||prop==='inT')){
    if(kind==='vo')materializeVoClips();else materializeBgmClips();
    const ls=kind==='vo'?state.audioCfg.voClips:state.audioCfg.bgmClips,c=ls.find(x=>x.id===id)||ls[0];if(!c)return;
    if(prop==='fadeIn')c.fadeIn=+clamp(val,0,Math.max(.1,c.dur)).toFixed(2);
    else if(prop==='fadeOut')c.fadeOut=+clamp(val,0,Math.max(.1,c.dur)).toFixed(2);
    else c.inT=+Math.max(0,val).toFixed(2);
    if(commit){if(playing)startAudioAt(currentT);renderTimeline();}
    scheduleSave();return;
  }
  return _v62OrigCCApply(kind,id,shId,prop,val,kfIdx,commit);
};
function _v62RenderInsp(){
  const titleEl=$('inspTitle'),tabsEl=$('inspSubtabs'),body=$('inspBody');if(!body)return;
  const hasKF=Boolean(_selKF&&_selKF.kind===sel.kind&&_selKF.id===sel.id);
  if(hasKF&&activeInspTab==='kf'){
    const kfTabs=sel.kind==='shot'?[['basic','Basic'],['crop','Crop'],['speed','Speed'],['anim','Anim'],['adjust','Adjust'],['vars','A/B/C']]:sel.kind==='ov'?[['basic','Basic'],['anim','Anim'],['style','Style']]:[['basic','Basic']];
    tabsEl.innerHTML=ccTabsHtml(kfTabs,true);body.innerHTML=renderSelKFTab();return;
  }
  if(sel.kind==='trans'){
    const sh=getShot(sel.id),vr=getActVar(sh);if(!sh||!vr)return;const bg=vr.bg;
    titleEl.textContent='Transition';tabsEl.innerHTML='<button class="itab on">Basic</button>';
    body.innerHTML=ccSec('Transition',
      '<div class="cc-flbl">Type<select class="cc-inp" onchange="pushUndo();getActVar(getShot(\''+sh.id+'\')).bg.trans=this.value;renderTimeline();reqRender()">'+TRANS_LIST.map(x=>'<option value="'+x+'" '+(bg.trans===x?'selected':'')+'>'+x+'</option>').join('')+'</select></div>'
      +ccRow({lbl:'Duration',kind:'trans',id:sh.id,prop:'transDur',val:bg.transDur??.28,min:.05,max:1.5,step:.05,unit:'s',dec:2})
      +'<div class="cc-flbl">Easing<select class="cc-inp" onchange="pushUndo();getActVar(getShot(\''+sh.id+'\')).bg.transEase=this.value">'+['out','inout','linear'].map(e=>'<option value="'+e+'" '+((bg.transEase||'out')===e?'selected':'')+'>'+e+'</option>').join('')+'</select></div>'
      +'<div class="cc-flbl">Trans SFX<div class="row" style="gap:4px"><select class="cc-inp" style="flex:1" onchange="pushUndo();getActVar(getShot(\''+sh.id+'\')).bg.transSfx=this.value;renderTimeline();renderInsp()"><option value="">None</option>'+SFX_LIST.map(k=>'<option value="'+k+'" '+(bg.transSfx===k?'selected':'')+'>'+k+(isSlotLinked(k)?'':' (empty)')+'</option>').join('')+'</select><button class="btn-xs" onclick="const b=getActVar(getShot(\''+sh.id+'\')).bg;if(b.transSfx)playBuiltinSFX(b.transSfx,(b.transVol??85)/100)">&#x25B6;</button></div></div>'
      +(bg.transSfx&&!isSlotLinked(bg.transSfx)?'<div class="chk-row warn"><span style="font-size:.71rem">Missing sound for <b>'+esc(bg.transSfx)+'</b></span><button class="btn-xs btn-gold" onclick="activeLibTab=\'audio\';sfxUI.tab=\'browse\';sfxUI.assignSlot=\''+esc(bg.transSfx)+'\';renderLibTabs();renderLib()">Pick</button></div>':'')
      +ccRow({lbl:'SFX Level',kind:'trans',id:sh.id,prop:'transVol',val:bg.transVol??85,min:0,max:150,step:1,unit:'%',dec:0})
      +'<div class="cc-btnrow"><button onclick="previewCutLoop(\''+sh.id+'\')">Loop Cut</button><button class="acc" onclick="applyTransAll()">Apply All</button></div>'
    );return;
  }
  if(sel.kind==='vo'||sel.kind==='bgm'){
    const isV=sel.kind==='vo',ls=isV?getVoClips():getBgmClips(),c=ls.find(x=>x.id===sel.id)||ls[0];
    titleEl.textContent=isV?'Voiceover':'Music';tabsEl.innerHTML=ccTabsHtml([['basic','Basic']],hasKF);
    if(!c){body.innerHTML=ccSec('No Clip','<p class="note">Drop an audio file onto the timeline.</p>');return;}
    const m=c.assetId&&mediaPool[c.assetId],maxF=Math.max(1,+Math.min(10,c.dur).toFixed(1));
    const basicBody=ccKFRow('Volume',sel.kind,c.id,null,'db',clipGetDb(c,false),-40,15,0.1,'dB',1)
      +ccRow({lbl:'Fade in',kind:sel.kind,id:c.id,prop:'fadeIn',val:c.fadeIn||0,min:0,max:maxF,step:0.1,unit:'s',dec:1})
      +ccRow({lbl:'Fade out',kind:sel.kind,id:c.id,prop:'fadeOut',val:c.fadeOut||0,min:0,max:maxF,step:0.1,unit:'s',dec:1})
      +ccRow({lbl:'Trim Start',kind:sel.kind,id:c.id,prop:'inT',val:c.inT||0,min:0,max:Math.max(1,+(m?.dur||60).toFixed(1)),step:0.1,unit:'s',dec:1})
      +renderNormRow(c,isV?'vo':'bgm',sel.kind,c.id,null)
      +renderEqDetailsHtml(m?.buf||null,isV?'vo':'bgm',c,false);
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
    const buf=sx.source==='custom'?(mediaPool[sx.assetId]?.buf||null):getSlotBufSync(sx.kind);
    if(sx.source!=='custom'&&!buf&&isSlotLinked(sx.kind))decodeSlotBuf(sx.kind).then(b=>{if(b&&sel.kind==='sfx'&&sel.id===sx.id)renderInsp();});
    const missHtml=!isSfxReady(sx)?'<div class="chk-row warn" style="gap:6px"><span style="font-size:.71rem">'+(sx.source==='custom'?'Missing audio file (pick below or link SFX folder)':'Empty tag: <b>'+esc(sx.kind||'pop')+'</b> (no file loaded)')+'</span>'+(sx.source==='custom'?'':'<button class="btn-xs btn-gold" onclick="activeLibTab=\'audio\';sfxUI.tab=\'browse\';sfxUI.assignSlot=\''+esc(sx.kind||'pop')+'\';sfxUI.cat=\'All\';sfxUI.q=\'\';renderLibTabs();renderLib()">Pick</button>')+'</div>':'';
    const basicBody=missHtml
      +ccKFRow('Volume','sfx',sx.id,sh.id,'db',clipGetDb(sx,true),-40,15,0.1,'dB',1)
      +ccRow({lbl:'Fade in',kind:'sfx',id:sx.id,shId:sh.id,prop:'fadeIn',val:sx.fadeIn||0,min:0,max:maxF,step:0.05,unit:'s',dec:2})
      +ccRow({lbl:'Fade out',kind:'sfx',id:sx.id,shId:sh.id,prop:'fadeOut',val:sx.fadeOut||0,min:0,max:maxF,step:0.05,unit:'s',dec:2})
      +ccRow({lbl:'Trim Start',kind:'sfx',id:sx.id,shId:sh.id,prop:'inT',val:sx.inT||0,min:0,max:Math.max(1,+(mediaPool[sx.assetId]?.dur||d||10).toFixed(1)),step:0.05,unit:'s',dec:2})
      +renderNormRow(sx,'sfx','sfx',sx.id,sh.id)
      +renderEqDetailsHtml(buf,'sfx',sx,true);
    const srcBody='<div class="cc-flbl">Name<input class="cc-inp" type="text" value="'+esc(sx.name||'')+'" onchange="sfxSet(\''+sh.id+'\',\''+sx.id+'\',\'name\',this.value,1)"/></div>'
      +'<div class="cc-g2"><label class="cc-flbl">Source<select class="cc-inp" onchange="sfxSet(\''+sh.id+'\',\''+sx.id+'\',\'source\',this.value,1)"><option value="builtin" '+(sx.source!=='custom'?'selected':'')+'>Tag</option><option value="custom" '+(sx.source==='custom'?'selected':'')+'>File</option></select></label>'
      +(sx.source==='custom'?'<label class="cc-flbl">File<select class="cc-inp" onchange="sfxSet(\''+sh.id+'\',\''+sx.id+'\',\'assetId\',this.value||null,1)">'+mediaOpts(['audio'],sx.assetId)+'</select></label>':'<label class="cc-flbl">Tag<select class="cc-inp" onchange="sfxSet(\''+sh.id+'\',\''+sx.id+'\',\'kind\',this.value,1)">'+SFX_LIST.map(k=>'<option value="'+k+'" '+(sx.kind===k?'selected':'')+'>'+k+(isSlotLinked(k)?'':' (empty)')+'</option>').join('')+'</select></label>')+'</div>'
      +'<div class="cc-g2"><label class="cc-flbl">Lane<select class="cc-inp" onchange="sfxSet(\''+sh.id+'\',\''+sx.id+'\',\'lane\',+this.value,1)">'+Array.from({length:Math.max(2,getAllSfxCount())},(_,i)=>'<option value="'+i+'" '+((sx.lane||0)===i?'selected':'')+'>'+esc(getTrackLabel('sfx',i,getAllSfxCount()))+'</option>').join('')+'</select></label><button class="btn-xs" style="align-self:end;height:27px" onclick="goTo('+(sh.start+(sx.off||0)).toFixed(2)+',\'sfx\',\''+sx.id+'\')">Go</button></div>'
      +'<div class="cc-g3"><label class="cc-flbl">Start<input class="cc-inp" type="number" step="0.05" value="'+(sh.start+(sx.off||0)).toFixed(2)+'" onchange="setSfxTDE(\''+sh.id+'\',\''+sx.id+'\',\'start\',+this.value)"/></label><label class="cc-flbl">Dur<input class="cc-inp" type="number" step="0.05" min="0.04" value="'+d.toFixed(2)+'" onchange="setSfxTDE(\''+sh.id+'\',\''+sx.id+'\',\'dur\',+this.value)"/></label><label class="cc-flbl">End<input class="cc-inp" type="number" step="0.05" value="'+(sh.start+(sx.off||0)+d).toFixed(2)+'" onchange="setSfxTDE(\''+sh.id+'\',\''+sx.id+'\',\'end\',+this.value)"/></label></div>'
      +'<div class="cc-btnrow"><button onclick="playSFXItem(getActVar(getShot(\''+sh.id+'\')).sfx.find(x=>x.id===\''+sx.id+'\'))">&#x25B6; Test</button><button onclick="trimSfxToCut(\''+sh.id+'\',\''+sx.id+'\')">Fit Cut</button><button onclick="ccResetAud(\'sfx\',\''+sx.id+'\',\''+sh.id+'\')">Reset</button><button class="red" onclick="deleteSelected()">Del</button></div>';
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
      +'<div class="cc-g2"><label class="cc-flbl">In Trans<select class="cc-inp" onchange="pushUndo();const x=state.cues.find(q=>q.id===\''+c.id+'\');if(x){x.inTrans=this.value;scheduleSave();renderTimeline();reqRender()}"><option value="">None</option>'+TRANS_LIST.map(x=>'<option value="'+x+'" '+(c.inTrans===x?'selected':'')+'>'+x+'</option>').join('')+'</select></label><label class="cc-flbl">Out Trans<select class="cc-inp" onchange="pushUndo();const x=state.cues.find(q=>q.id===\''+c.id+'\');if(x){x.outTrans=this.value;scheduleSave();renderTimeline();reqRender()}"><option value="">None</option>'+TRANS_LIST.map(x=>'<option value="'+x+'" '+(c.outTrans===x?'selected':'')+'>'+x+'</option>').join('')+'</select></label></div>'
      +'<div class="cc-g3"><label class="cc-flbl">Start<input class="cc-inp" type="number" step="0.05" value="'+c.start.toFixed(2)+'" onchange="setSubTDE(\''+c.id+'\',\'start\',+this.value)"/></label><label class="cc-flbl">Dur<input class="cc-inp" type="number" step="0.05" min="0.1" value="'+(c.end-c.start).toFixed(2)+'" onchange="setSubTDE(\''+c.id+'\',\'dur\',+this.value)"/></label><label class="cc-flbl">End<input class="cc-inp" type="number" step="0.05" value="'+c.end.toFixed(2)+'" onchange="setSubTDE(\''+c.id+'\',\'end\',+this.value)"/></label></div>'
      +'<div class="cc-btnrow"><button onclick="goTo('+(c.start+.06).toFixed(2)+',\'sub\',\''+c.id+'\')">Go</button><button onclick="mergeCueNext(\''+c.id+'\')">Merge</button><button onclick="autoWordsCue(\''+c.id+'\')">Words</button><button class="red" onclick="deleteSelected()">Del</button></div>';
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
      const vm=bg.assetId&&mediaPool[bg.assetId]?.kind==='video'?mediaPool[bg.assetId]:null;
      if(vm)ensureVidAudBuf(vm);
      const vidSec=vm?ccSec('Audio',ccKFRow('Volume','shot',sh.id,sh.id,'db',clipGetDb(bg,false),-40,15,0.1,'dB',1)+renderNormRow(bg,'vo','shot',sh.id,sh.id)+renderEqDetailsHtml(vm._vidAudBuf||null,'vo',bg,false)):'';
      const bRows='<div class="cc-g2"><label class="cc-flbl">Mode<select class="cc-inp" onchange="pushUndo();bgSet(\''+sh.id+'\',\'mode\',this.value);renderInsp()"><option value="bleed" '+(bg.mode==='bleed'?'selected':'')+'>Bleed</option><option value="card" '+(bg.mode==='card'?'selected':'')+'>Card</option></select></label><label class="cc-flbl">Fit<select class="cc-inp" onchange="pushUndo();bgSet(\''+sh.id+'\',\'fit\',this.value)"><option value="cover" '+(bg.fit==='cover'?'selected':'')+'>Cover</option><option value="contain" '+(bg.fit==='contain'?'selected':'')+'>Contain</option></select></label></div>'
        +ccKFRow('Scale','shot',sh.id,sh.id,'zoom',bg.zoom||1,0.2,4,0.01,'x',2)
        +ccKFRow('Position X','shot',sh.id,sh.id,'panX',bg.panX||0,-1080,1080,1,'',0)
        +ccKFRow('Position Y','shot',sh.id,sh.id,'panY',bg.panY||0,-1200,1200,1,'',0)
        +ccRow({lbl:'Focus X',kind:'shot',id:sh.id,shId:sh.id,prop:'fx',val:bg.fx??50,min:0,max:100,step:1,unit:'%',dec:0})
        +ccRow({lbl:'Focus Y',kind:'shot',id:sh.id,shId:sh.id,prop:'fy',val:bg.fy??45,min:0,max:100,step:1,unit:'%',dec:0})
        +ccKFRow('Opacity','shot',sh.id,sh.id,'opacity',bg.opacity??100,0,100,1,'%',0)
        +'<label class="cc-flbl">Blend<select class="cc-inp" onchange="pushUndo();bgSet(\''+sh.id+'\',\'blend\',this.value)">'+['normal','multiply','screen','overlay'].map(b=>'<option value="'+b+'" '+((bg.blend||'normal')===b?'selected':'')+'>'+b+'</option>').join('')+'</select></label>'
        +(bg.mode==='card'?ccKFRow('Rotation','shot',sh.id,sh.id,'cardRot',bg.cardRot||0,-180,180,1,'deg',0)+'<div class="cc-g3"><label class="cc-flbl">Card Y%<input class="cc-inp" type="number" value="'+(bg.cardY??37)+'" onchange="pushUndo();bgSet(\''+sh.id+'\',\'cardY\',+this.value)"/></label><label class="cc-flbl">Card W%<input class="cc-inp" type="number" value="'+(bg.cardW??88)+'" onchange="pushUndo();bgSet(\''+sh.id+'\',\'cardW\',+this.value)"/></label><label class="cc-flbl">Card H%<input class="cc-inp" type="number" value="'+(bg.cardH||0)+'" onchange="pushUndo();bgSet(\''+sh.id+'\',\'cardH\',+this.value)"/></label></div>':'')
        +'<div class="cc-btnrow"><button onclick="pushUndo();bgSet(\''+sh.id+'\',\'panX\',0);bgSet(\''+sh.id+'\',\'panY\',0);renderInsp()">Center</button><button onclick="pushUndo();bgSet(\''+sh.id+'\',\'flipX\',!getActVar(getShot(\''+sh.id+'\')).bg.flipX)">Flip</button><button onclick="copyAttrs()">Copy</button><button onclick="pasteAttrs()">Paste</button></div>'
        +'<div class="cc-btnrow"><button onclick="saveShotCombo(\''+sh.id+'\')">Save Combo</button><button onclick="window._htmlTgt=\''+sh.id+'\';$(\'htmlShotInp\').click()">Swap HTML</button><button class="red" onclick="delShotById(\''+sh.id+'\')">Del</button></div>';
      const metaSec='<div class="cc-g2"><label class="cc-flbl">Name<input class="cc-inp" type="text" value="'+esc(sh.name)+'" onchange="pushUndo();getShot(\''+sh.id+'\').name=this.value;renderTimeline();renderLib()"/></label><label class="cc-flbl">Var Label<input class="cc-inp" type="text" value="'+esc(vr.label||'')+'" onchange="pushUndo();getActVar(getShot(\''+sh.id+'\')).label=this.value;renderScopeSel();renderTimeline()"/></label></div>'
        +'<div class="cc-g3"><label class="cc-flbl">Start<input class="cc-inp" type="number" step="0.05" value="'+sh.start.toFixed(2)+'" onchange="setShotTDE(\''+sh.id+'\',\'start\',+this.value)"/></label><label class="cc-flbl">Dur<input class="cc-inp" type="number" step="0.05" min="0.2" value="'+(sh.end-sh.start).toFixed(2)+'" onchange="setShotTDE(\''+sh.id+'\',\'dur\',+this.value)"/></label><label class="cc-flbl">End<input class="cc-inp" type="number" step="0.05" value="'+sh.end.toFixed(2)+'" onchange="setShotTDE(\''+sh.id+'\',\'end\',+this.value)"/></label></div>'
        +'<label class="cc-norm-lbl" style="font-size:.7rem"><input type="checkbox" class="cc-chk" '+(_shiftLater?'checked':'')+' onchange="_shiftLater=this.checked"/>Shift later shots when resizing</label>'
        +'<label class="cc-flbl">Asset Hint<input class="cc-inp" type="text" value="'+esc(sh.assetHint||'')+'" onchange="pushUndo();getShot(\''+sh.id+'\').assetHint=this.value;reqRender()"/></label>'
        +'<label class="cc-flbl">Expected File<input class="cc-inp" type="text" value="'+esc(sh.expectedFile||'')+'" onchange="pushUndo();getShot(\''+sh.id+'\').expectedFile=this.value"/></label>'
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
        +'<div class="cc-flbl">Mask<select class="cc-inp" onchange="pushUndo();bgSet(\''+sh.id+'\',\'mask\',this.value)">'+['none','rounded','circle','wipeL','wipeR'].map(m=>'<option value="'+m+'" '+((bg.mask||'none')===m?'selected':'')+'>'+m+'</option>').join('')+'</select></div>'
        +ccRow({lbl:'Feather',kind:'shot',id:sh.id,shId:sh.id,prop:'feather',val:bg.feather||0,min:0,max:60,step:1,unit:'',dec:0})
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
    const hasFx=Boolean(ov.fxList?.length);titleEl.textContent=ov.name;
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
        +'<div class="cc-g2"><label class="cc-flbl">Lane<select class="cc-inp" onchange="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'lane\',+this.value,1)">'+Array.from({length:Math.max(3,getAllVfxCount())},(_,i)=>'<option value="'+i+'" '+((ov.lane||0)===i?'selected':'')+'>'+esc(getTrackLabel('vfx',i,getAllVfxCount()))+'</option>').join('')+'</select></label><button class="btn-xs" style="align-self:end;height:27px" onclick="goTo('+(sh.start+(ov.off||0)+.15).toFixed(2)+',\'ov\',\''+ov.id+'\')">Go</button></div>'
        +'<div class="cc-g3"><label class="cc-flbl">Start<input class="cc-inp" type="number" step="0.05" value="'+(sh.start+(ov.off||0)).toFixed(2)+'" onchange="setOvTDE(\''+sh.id+'\',\''+ov.id+'\',\'start\',+this.value)"/></label><label class="cc-flbl">Dur<input class="cc-inp" type="number" step="0.05" min="0.05" value="'+Math.min(ov.dur??99,Math.max(.05,sh.end-(sh.start+(ov.off||0)))).toFixed(2)+'" onchange="setOvTDE(\''+sh.id+'\',\''+ov.id+'\',\'dur\',+this.value)"/></label><label class="cc-flbl">End<input class="cc-inp" type="number" step="0.05" value="'+(sh.start+(ov.off||0)+Math.min(ov.dur??99,Math.max(.05,sh.end-(sh.start+(ov.off||0))))).toFixed(2)+'" onchange="setOvTDE(\''+sh.id+'\',\''+ov.id+'\',\'end\',+this.value)"/></label></div>'
        +'<div class="cc-btnrow"><button onclick="pushUndo();ovSet(\''+sh.id+'\',\''+ov.id+'\',\'x\',50);ovSet(\''+sh.id+'\',\''+ov.id+'\',\'y\',50);renderInsp()">Center</button><button onclick="moveOvLayer(\''+sh.id+'\',\''+ov.id+'\',-1)">Back</button><button onclick="moveOvLayer(\''+sh.id+'\',\''+ov.id+'\',1)">Front</button><button onclick="copyOvToAll(\''+sh.id+'\',\''+ov.id+'\')">->ABC</button><button class="red" onclick="deleteSelected()">Del</button></div>';
      body.innerHTML=ccSec('Transform',tRows,{chk:ov.visible,onChk:'ovSet(\''+sh.id+'\',\''+ov.id+'\',\'visible\',this.checked,1)',onReset:'ccResetOvBasic(\''+sh.id+'\',\''+ov.id+'\')'})
        +ccSec('Content',cBody)+ccSec('Timing & Layer',mBody,{folded:true});
    }else if(activeInspTab==='anim'){
      body.innerHTML=ccSec('Animation',
        '<div class="cc-flbl">Entrance<select class="cc-inp" onchange="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'anim\',this.value,1)">'+['pop','stamp','fade','none'].map(a=>'<option value="'+a+'" '+(ov.anim===a?'selected':'')+'>'+a+'</option>').join('')+'</select></div>'
        +'<div class="cc-g2"><label class="cc-flbl">In Trans<select class="cc-inp" onchange="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'inTrans\',this.value,1)"><option value="">None</option>'+TRANS_LIST.map(x=>'<option value="'+x+'" '+(ov.inTrans===x?'selected':'')+'>'+x+'</option>').join('')+'</select></label><label class="cc-flbl">Out Trans<select class="cc-inp" onchange="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'outTrans\',this.value,1)"><option value="">None</option>'+TRANS_LIST.map(x=>'<option value="'+x+'" '+(ov.outTrans===x?'selected':'')+'>'+x+'</option>').join('')+'</select></label></div>'
        +'<div class="cc-flbl">Motion<select class="cc-inp" onchange="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'motion\',this.value,1)">'+MOTION_LIST.map(m=>'<option value="'+m+'" '+((ov.motion||'none')===m?'selected':'')+'>'+m+'</option>').join('')+'</select></div>'
        +ccRow({lbl:'Amount',kind:'ov',id:ov.id,shId:sh.id,prop:'mAmt',val:ov.mAmt??50,min:0,max:150,step:1,unit:'%',dec:0})
        +ccRow({lbl:'Speed',kind:'ov',id:ov.id,shId:sh.id,prop:'mSpd',val:ov.mSpd||1,min:0.3,max:3,step:0.1,unit:'x',dec:1})
      );
    }else{
      const cropSec=(ov.type==='image'||ov.type==='split_compare')?ccSec('Crop & Mask',
        (ov.type==='image'?'<div class="cc-flbl">Mask<select class="cc-inp" onchange="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'mask\',this.value,1)">'+['none','rounded','circle','wipeL','wipeR'].map(m=>'<option value="'+m+'" '+((ov.mask||'none')===m?'selected':'')+'>'+m+'</option>').join('')+'</select></div>'+ccRow({lbl:'Feather',kind:'ov',id:ov.id,shId:sh.id,prop:'feather',val:ov.feather||0,min:0,max:45,step:1,unit:'',dec:0}):'')
        +['cropT','cropB','cropL','cropR'].map((k,i)=>ccRow({lbl:['Top','Bottom','Left','Right'][i],kind:'ov',id:ov.id,shId:sh.id,prop:k,val:ov[k]||0,min:0,max:90,step:1,unit:'%',dec:0})).join('')
        +'<div class="cc-btnrow">'+(ov.type==='image'?'<button class="acc" onclick="toggleCropMode()">'+(_cropMode?'Done':'Drag Crop')+'</button>':'')+'<button onclick="pushUndo();Object.assign(getOv(\''+sh.id+'\',\''+ov.id+'\'),{cropT:0,cropR:0,cropB:0,cropL:0});renderInsp();reqRender()">Reset Crop</button></div>'
        +(ov.type==='split_compare'?'<div class="cc-btnrow"><button onclick="window._ovImgTgt={shId:\''+sh.id+'\',ovId:\''+ov.id+'\',slot:\'assetId\'};$(\'slotVisInp\').click()">Up L</button><button onclick="window._ovImgTgt={shId:\''+sh.id+'\',ovId:\''+ov.id+'\',slot:\'assetId2\'};$(\'slotVisInp\').click()">Up R</button><button onclick="pushUndo();Object.assign(getOv(\''+sh.id+'\',\''+ov.id+'\'),{crop2T:0,crop2R:0,crop2B:0,crop2L:0});renderInsp();reqRender()">Reset R</button></div>'+['crop2T','crop2B','crop2L','crop2R'].map((k,i)=>ccRow({lbl:['R Top','R Bot','R Left','R Right'][i],kind:'ov',id:ov.id,shId:sh.id,prop:k,val:ov[k]||0,min:0,max:90,step:1,unit:'%',dec:0})).join(''):'')
      ):'';
      body.innerHTML=ccSec('Style',
        '<div class="g4"><label class="cc-flbl">Main<input class="cc-inp" style="padding:2px" type="color" value="'+(ov.color||'#FFD400')+'" oninput="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'color\',this.value)"/></label><label class="cc-flbl">C1<input class="cc-inp" style="padding:2px" type="color" value="'+(ov.color1||'#FF3B4E')+'" oninput="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'color1\',this.value)"/></label><label class="cc-flbl">C2<input class="cc-inp" style="padding:2px" type="color" value="'+(ov.color2||'#2EE66B')+'" oninput="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'color2\',this.value)"/></label><label class="cc-flbl">BG<input class="cc-inp" style="padding:2px" type="color" value="'+(ov.bgColor||'#0e0e14')+'" oninput="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'bgColor\',this.value)"/></label></div>'
        +'<div class="cc-g2"><label class="cc-flbl">Font<select class="cc-inp" onchange="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'font\',this.value,1)">'+Object.entries(FONT_MAP).map(([k,v])=>'<option value="'+k+'" '+(ov.font===k?'selected':'')+'>'+v.label+'</option>').join('')+'</select></label><label class="cc-flbl">Blend<select class="cc-inp" onchange="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'blend\',this.value,1)">'+['normal','multiply','screen','overlay'].map(b=>'<option value="'+b+'" '+((ov.blend||'normal')===b?'selected':'')+'>'+b+'</option>').join('')+'</select></label></div>'
        +ovExtraFields(sh,ov)
      )+cropSec;
    }return;
  }
  titleEl.textContent='Project';tabsEl.innerHTML='<button class="itab on">Basic</button>';
  const mixBody=ccRow({lbl:'VO Master',kind:'proj',id:'p',prop:'voDb',val:getMasterDb('vo'),min:-40,max:15,step:0.1,unit:'dB',dec:1})
    +ccRow({lbl:'BGM Master',kind:'proj',id:'p',prop:'bgmDb',val:getMasterDb('bgm'),min:-40,max:15,step:0.1,unit:'dB',dec:1})
    +ccRow({lbl:'SFX Master',kind:'proj',id:'p',prop:'sfxDb',val:getMasterDb('sfx'),min:-40,max:15,step:0.1,unit:'dB',dec:1})
    +ccRow({lbl:'Auto-Duck',kind:'proj',id:'p',prop:'duckAmt',val:state.audioCfg.duckAmt??55,min:0,max:100,step:1,unit:'%',dec:0})
    +'<div class="cc-norm"><div class="cc-norm-top"><label class="cc-norm-lbl"><input type="checkbox" class="cc-chk" '+(state.audioCfg.normOn?'checked':'')+' onchange="toggleNormalize()"/>Normalize all audio</label><span class="cc-norm-tag">'+(state.audioCfg.normOn?'Active':'Off')+'</span></div><div class="cc-norm-sub">VO -14 / SFX -16 / BGM -24 LUFS. Master sliders stay 0.0dB offsets.</div></div>'
    +'<label class="cc-norm-lbl" style="font-size:.73rem"><input type="checkbox" class="cc-chk" '+(state.audioCfg.autoDuck?'checked':'')+' onchange="pushUndo();state.audioCfg.autoDuck=this.checked"/>Duck music under audio/captions</label>';
  const projBody='<label class="cc-flbl">Title<input class="cc-inp" type="text" value="'+esc(state.title)+'" onchange="pushUndo();state.title=this.value;$(\'projNameTop\').textContent=this.value"/></label>'
    +'<div class="cc-g2"><label class="cc-flbl">Duration(s)<input class="cc-inp" type="number" step="0.5" min="3" value="'+state.dur+'" onchange="pushUndo();state.dur=Math.max(3,+this.value||30);renderTimeline()"/></label><label class="cc-flbl">FPS<select class="cc-inp" onchange="pushUndo();state.fps=+this.value"><option value="30" '+(state.fps===30?'selected':'')+'>30</option><option value="60" '+(state.fps===60?'selected':'')+'>60</option></select></label></div>'
    +'<div class="cc-g2"><label class="cc-flbl">Theme<select class="cc-inp" onchange="ui.theme=this.value;saveUI();applyThemeAndGrid()">'+[['teal','Carbon Teal'],['gold','Obsidian Gold'],['light','Daylight Clean']].map(([k,l])=>'<option value="'+k+'" '+((ui.theme||'teal')===k?'selected':'')+'>'+l+'</option>').join('')+'</select></label><label class="cc-flbl">Grid Size<select class="cc-inp" onchange="ui.gridSz=this.value;saveUI();applyThemeAndGrid()">'+[['s','Compact'],['m','Medium'],['l','Large']].map(([k,l])=>'<option value="'+k+'" '+((ui.gridSz||'m')===k?'selected':'')+'>'+l+'</option>').join('')+'</select></label></div>'
    +'<label class="cc-flbl">Safe UI Handle<input class="cc-inp" type="text" placeholder="@YourChannel" value="'+esc(state.uiHandle||'')+'" onchange="state.uiHandle=this.value.trim();applyMockOverlay();scheduleSave()"/></label>'
    +ccRow({lbl:'Film Grain',kind:'proj',id:'p',prop:'grain',val:state.grain||0,min:0,max:35,step:1,unit:'',dec:0})
    +'<label class="cc-norm-lbl" style="font-size:.73rem"><input type="checkbox" class="cc-chk" '+(state.progOn?'checked':'')+' onchange="pushUndo();state.progOn=this.checked;reqRender()"/>Top Progress Bar</label>';
  body.innerHTML=ccSec('Audio Mix',mixBody,{onReset:'ccResetAud(\'proj\',\'p\',null)'})+ccSec('Project & Appearance',projBody);
}
renderInsp=_v62RenderInsp;
/* PT_V62_P2 */
const AUD_FX_DEFS=[['none','Clean (None)'],['voice_clarity','Voice Clarity'],['de_mud','De-Mud (250Hz)'],['radio','Radio / Phone'],['deep','Deep Warm']];
function registerCustomSfxTag(key,lbl){
  key=String(key||'').toLowerCase().replace(/[^a-z0-9_]/g,'_').replace(/^_+|_+$/g,'').slice(0,26);
  if(!key||SFX_LIST.includes(key))return false;
  SFX_SLOTS.push([key,lbl||key,'Custom']);SFX_LIST.push(key);
  if(state.audioCfg?.builtinVol&&state.audioCfg.builtinVol[key]===undefined)state.audioCfg.builtinVol[key]=100;
  return true;
}
(function loadCustomSfxTags(){
  (sfxMeta.customTags||[]).forEach(t=>registerCustomSfxTag(t.k,t.l));
})();
function sfxAddCustomTag(){
  const raw=(prompt('New SFX tag ID (e.g. paper_crumple):','')||'').trim();if(!raw)return;
  const k=raw.toLowerCase().replace(/[^a-z0-9_]/g,'_').replace(/^_+|_+$/g,'').slice(0,26);
  if(!k)return;if(SFX_LIST.includes(k)){setStatus('Tag "'+k+'" already exists.');return;}
  const lbl=(prompt('Display label:',raw.replace(/_/g,' '))||k).trim();
  sfxMeta.customTags=sfxMeta.customTags||[];sfxMeta.customTags.push({k,l:lbl});saveSfxMeta();
  registerCustomSfxTag(k,lbl);if(activeLibTab==='audio')renderLib();
  setStatus('Added custom SFX tag "'+k+'"!');
}
function getSfxTagRecipes(){
  const out={};
  Object.entries(sfxMeta.slots||{}).forEach(([k,s])=>{if(s?.name)out[k]={name:s.name,rel:s.rel||'',inT:+s.inT||0,dur:+s.dur||0};});
  return out;
}
const _v62P2OrigLoad=loadPackText;
loadPackText=function(raw){
  _v62P2OrigLoad(raw);
  const rec=state.sfxTagRecipes;if(!rec||typeof rec!=='object')return;
  let applied=0;
  Object.entries(rec).forEach(([k,r])=>{
    if(!SFX_LIST.includes(k))registerCustomSfxTag(k,k.replace(/_/g,' '));
    const cur=sfxMeta.slots?.[k];
    if(cur&&(r.inT>0||r.dur>0)&&normSfxKey(cur.name)===normSfxKey(r.name)){cur.inT=+r.inT||0;cur.dur=+r.dur||0;applied++;}
  });
  if(applied){saveSfxMeta();renderTimeline();setStatus('Applied '+applied+' saved SFX trim recipe(s)!');}
};
let _stCtx={mode:'',key:'',shId:'',buf:null,inT:0,dur:0,tot:0,node:null};
function closeSfxTrimModal(){if(_stCtx.node){try{_stCtx.node.stop();}catch{}_stCtx.node=null;}$('sfxTrimModal')?.classList.remove('on');}
async function openSfxTrimModal(mode,key,shId=''){
  let buf=null,inT=0,dur=0,title='SFX Waveform Trimmer';
  if(mode==='slot'){
    const sl=sfxMeta.slots?.[key];if(!sl){setStatus('Pick a sound for this tag first.');return;}
    buf=getSlotBufSync(key)||await decodeSlotBuf(key);
    inT=+sl.inT||0;dur=+sl.dur||0;title='Trim Tag: '+key+' ('+(sl.name||'')+')';
  }else{
    const sh=getShot(shId),sx=sh&&getActVar(sh)?.sfx.find(x=>x.id===key);if(!sx)return;
    buf=sx.source==='custom'?mediaPool[sx.assetId]?.buf:(getSlotBufSync(sx.kind)||await decodeSlotBuf(sx.kind));
    inT=+sx.inT||0;dur=sx.dur>0?+sx.dur:0;title='Trim Clip: '+(sx.name||sx.kind);
  }
  if(!buf){setStatus('Audio file not loaded yet - link SFX folder first.');return;}
  const tot=+buf.duration.toFixed(3);
  _stCtx={mode,key,shId,buf,inT:clamp(inT,0,Math.max(0,tot-.04)),dur:dur>0?clamp(dur,.04,tot-inT):tot-inT,tot,node:null};
  $('stTitle').textContent=title;$('stTotal').textContent='Full: '+tot.toFixed(2)+'s';
  $('sfxTrimModal').classList.add('on');stSyncUI();stDrawWave();stBindCanvas();
}
function stSyncUI(){
  $('stInInp').value=_stCtx.inT.toFixed(2);$('stDurInp').value=_stCtx.dur.toFixed(2);
  $('stReadout').textContent='In: '+_stCtx.inT.toFixed(2)+'s | Dur: '+_stCtx.dur.toFixed(2)+'s | End: '+(_stCtx.inT+_stCtx.dur).toFixed(2)+'s';
}
function stInpSync(){
  if(!_stCtx.buf)return;
  _stCtx.inT=clamp(parseFloat($('stInInp').value)||0,0,Math.max(0,_stCtx.tot-.04));
  _stCtx.dur=clamp(parseFloat($('stDurInp').value)||.04,.04,Math.max(.04,_stCtx.tot-_stCtx.inT));
  stSyncUI();stDrawWave();
}
function stDrawWave(){
  const cv=$('stWaveCv');if(!cv||!_stCtx.buf)return;
  const g=cv.getContext('2d'),W=cv.width,H=cv.height,d=_stCtx.buf.getChannelData(0),tot=_stCtx.tot||1;
  g.clearRect(0,0,W,H);g.fillStyle='#0d0e12';g.fillRect(0,0,W,H);
  const x0=(_stCtx.inT/tot)*W,x1=((_stCtx.inT+_stCtx.dur)/tot)*W;
  g.fillStyle='rgba(0,202,224,.18)';g.fillRect(x0,0,Math.max(2,x1-x0),H);
  const step=Math.max(1,Math.floor(d.length/W));
  for(let x=0;x<W;x++){
    let mx=0,s0=x*step;for(let j=0;j<step&&s0+j<d.length;j+=Math.max(1,Math.floor(step/24)))mx=Math.max(mx,Math.abs(d[s0+j]));
    const bh=Math.max(2,mx*(H*.88));g.fillStyle=(x>=x0&&x<=x1)?'#00cae0':'#49505e';g.fillRect(x,(H-bh)/2,1.5,bh);
  }
  g.fillStyle='#FFD400';g.fillRect(x0-1,0,3,H);g.fillRect(x1-2,0,3,H);
}
function stBindCanvas(){
  const cv=$('stWaveCv');if(!cv||cv._stBound)return;cv._stBound=true;
  cv.onpointerdown=e=>{
    if(!_stCtx.buf)return;const r=cv.getBoundingClientRect(),tAt=px=>clamp(((px-r.left)/Math.max(1,r.width))*_stCtx.tot,0,_stCtx.tot);
    const t0=tAt(e.clientX);
    const mv=me=>{const t1=tAt(me.clientX),a=Math.min(t0,t1),b=Math.max(t0,t1);_stCtx.inT=a;_stCtx.dur=Math.max(.04,b-a);stSyncUI();stDrawWave();};
    const up=()=>{window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);};
    window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);
  };
}
function stPlaySlice(){
  if(!_stCtx.buf)return;ensureAC();if(!ac)return;
  if(_stCtx.node){try{_stCtx.node.stop();}catch{}_stCtx.node=null;}
  _stCtx.node=playBufOnCtx(ac,ac.destination,_stCtx.buf,ac.currentTime,_stCtx.inT,_stCtx.dur,0.85,0.006,0.01);
}
function stResetFull(){if(!_stCtx.buf)return;_stCtx.inT=0;_stCtx.dur=_stCtx.tot;stSyncUI();stDrawWave();}
function stApplyTrim(){
  if(_stCtx.mode==='slot'){
    const sl=sfxMeta.slots?.[_stCtx.key];if(sl){sl.inT=+_stCtx.inT.toFixed(3);sl.dur=+_stCtx.dur.toFixed(3);saveSfxMeta();}
  }else{
    const sh=getShot(_stCtx.shId),sx=sh&&getActVar(sh)?.sfx.find(x=>x.id===_stCtx.key);
    if(sx){pushUndo('Trim SFX');sx.inT=+_stCtx.inT.toFixed(3);sx.dur=+_stCtx.dur.toFixed(3);scheduleSave();}
  }
  closeSfxTrimModal();renderTimeline();renderInsp();if(activeLibTab==='audio')renderLib();setStatus('Applied SFX waveform trim!');
}
let _missSfxCursor=0;