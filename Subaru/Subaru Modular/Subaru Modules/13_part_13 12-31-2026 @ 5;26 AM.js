function getMissingSfxHits(){
  const hits=[];
  (state.shots||[]).forEach(sh=>{
    const vr=getActVar(sh);if(!vr)return;
    if(vr.bg?.transSfx&&!isSlotLinked(vr.bg.transSfx))hits.push({t:sh.start,kind:'trans',id:sh.id,shId:sh.id,lbl:vr.bg.transSfx});
    (vr.sfx||[]).forEach(sx=>{if(!sx.disabled&&!isSfxReady(sx))hits.push({t:sh.start+(sx.off||0),kind:'sfx',id:sx.id,shId:sh.id,lbl:sx.name||sx.kind});});
  });
  return hits.sort((a,b)=>a.t-b.t);
}
function jumpNextMissingSfx(){
  const h=getMissingSfxHits();if(!h.length)return;
  const it=h[_missSfxCursor%h.length];_missSfxCursor++;
  goTo(it.t,it.kind,it.id);setStatus('Missing SFX: '+it.lbl+' @ '+it.t.toFixed(2)+'s');
}
function updMissSfxBar(){
  const b=$('missSfxBar');if(!b)return;
  const h=getMissingSfxHits();
  if(!h.length){b.classList.remove('on');return;}
  b.classList.add('on');
  b.innerHTML='<span><b>'+h.length+' missing SFX</b> (shown grey dashed [NO FILE] on timeline)</span><div class="row" style="gap:4px"><button class="btn-xs btn-gold" onclick="jumpNextMissingSfx()">Jump Next</button><button class="btn-xs" onclick="sfxAutoFillSlots()">Auto-Fill</button><button class="btn-xs btn-acc" onclick="activeLibTab=\'audio\';renderLibTabs();renderLib();sfxSmartPickDir()">Pick Folder</button></div>';
}
function buildAudFxChain(cCtx,preset){
  if(!preset||preset==='none')return null;
  const mkB=(type,freq,q,gain)=>{const f=cCtx.createBiquadFilter();f.type=type;f.frequency.value=freq;if(q)f.Q.value=q;if(gain!==undefined)f.gain.value=gain;return f;};
  if(preset==='voice_clarity'){
    const hp=mkB('highpass',85,0.7),pk=mkB('peaking',3200,1.2,4.5);
    const cp=cCtx.createDynamicsCompressor();cp.threshold.value=-18;cp.ratio.value=3.5;cp.attack.value=.008;cp.release.value=.14;
    hp.connect(pk);pk.connect(cp);return{inN:hp,outN:cp};
  }
  if(preset==='de_mud'){
    const hp=mkB('highpass',80,0.7),dip=mkB('peaking',250,1.4,-5.0);
    hp.connect(dip);return{inN:hp,outN:dip};
  }
  if(preset==='radio'){
    const hp=mkB('highpass',420,1.0),lp=mkB('lowpass',3100,1.0),pk=mkB('peaking',1600,1.6,4.0);
    hp.connect(lp);lp.connect(pk);return{inN:hp,outN:pk};
  }
  if(preset==='deep'){
    const ls=mkB('lowshelf',160,0,6.0),lp=mkB('lowpass',2400,0.8);
    ls.connect(lp);return{inN:ls,outN:lp};
  }
  return null;
}
function getCrossfadedBgmBuf(cCtx,buf){
  if(!buf||buf.duration<3.0)return buf;
  if(buf._xfBuf&&buf._xfSR===cCtx.sampleRate)return buf._xfBuf;
  const xf=Math.min(0.6,buf.duration*0.1),xfS=Math.floor(xf*buf.sampleRate),len=buf.length-xfS;
  if(len<buf.sampleRate)return buf;
  try{
    const nCh=buf.numberOfChannels,nb=cCtx.createBuffer(nCh,len,buf.sampleRate);
    for(let c=0;c<nCh;c++){
      const src=buf.getChannelData(c),dst=nb.getChannelData(c);
      dst.set(src.subarray(0,len));
      for(let i=0;i<xfS;i++){const u=i/xfS;dst[i]=src[i]*Math.sin(u*Math.PI/2)+src[len+i]*Math.cos(u*Math.PI/2);}
    }
    buf._xfBuf=nb;buf._xfSR=cCtx.sampleRate;return nb;
  }catch{return buf;}
}
function ensureVoEnv(buf){
  if(!buf)return null;if(buf._voEnv)return buf._voEnv;
  const d=buf.getChannelData(0),sr=buf.sampleRate,hop=Math.max(1,Math.floor(sr*.02)),n=Math.floor(d.length/hop),env=new Float32Array(n);
  for(let i=0;i<n;i++){let s=0,s0=i*hop;for(let j=0;j<hop&&s0+j<d.length;j+=4){const v=d[s0+j];s+=v*v;}env[i]=Math.sqrt(s/Math.max(1,Math.ceil(hop/4)));}
  buf._voEnv=env;return env;
}
function voActiveAt(gt){
  const vos=getVoClips();let hasBuf=false;
  for(const c of vos){
    if(c.disabled||gt<c.start||gt>c.start+c.dur)continue;
    const m=mediaPool[c.assetId];if(!m?.buf)continue;hasBuf=true;
    const env=ensureVoEnv(m.buf),i=Math.floor(((gt-c.start)+(c.inT||0))/0.02);
    if(i>=0&&i<env.length&&env[i]>0.022)return true;
  }
  if(hasBuf)return false;
  return state.cues.some(c=>!c.disabled&&gt>=c.start&&gt<=c.end);
}
function fitBgmAndFade(id){
  materializeBgmClips();const c=state.audioCfg.bgmClips.find(x=>x.id===id)||state.audioCfg.bgmClips[0];if(!c)return;
  pushUndo('Fit BGM');c.dur=Math.max(0.5,+(state.dur-c.start).toFixed(2));c.fadeOut=Math.min(2.0,+(c.dur*0.35).toFixed(2));
  scheduleSave();renderTimeline();renderInsp();if(playing)startAudioAt(currentT);
  setStatus('Fitted BGM to '+state.dur.toFixed(1)+'s with '+c.fadeOut.toFixed(1)+'s fade-out');
}
applyGains=function(t){
  if(!ac||!voGain)return;const a=state.audioCfg;
  const silB=(a.silences||[]).some(s=>(s.target==='bgm'||s.target==='both'||!s.target)&&t>=s.start&&t<=s.end);
  const silV=(a.silences||[]).some(s=>(s.target==='vo'||s.target==='both')&&t>=s.start&&t<=s.end);
  voGain.gain.value=(a.voMute||isMuted('vo')||silV)?0:dbToLin(getMasterDb('vo'));
  sfxGain.gain.value=(!a.sfxOn||isMuted('sfx'))?0:dbToLin(getMasterDb('sfx'));
  let bv=(a.bgmMute||isMuted('bgm')||silB)?0:dbToLin(getMasterDb('bgm'));
  const duck=a.autoDuck&&voActiveAt(t);
  if(duck)bv*=(1-(a.duckAmt||0)/100*.65);
  try{const gt=ac.currentTime;bgmGain.gain.cancelScheduledValues(gt);bgmGain.gain.setTargetAtTime(bv,gt,duck?0.04:0.16);}catch{bgmGain.gain.value=bv;}
};
scheduleClipOnCtx=function(cCtx,dst,clip,m,baseT,isLoop){
  if(!m?.buf||clip.disabled)return null;
  const cS=clip.start,cE=clip.start+clip.dur;if(baseT>=cE)return null;
  const useBuf=isLoop?getCrossfadedBgmBuf(cCtx,m.buf):m.buf;
  const delay=Math.max(0,cS-baseT),pS=Math.max(baseT,cS),playD=cE-pS,off=clip.inT+Math.max(0,baseT-cS);
  const s=cCtx.createBufferSource();s.buffer=useBuf;s.loop=isLoop;
  if(cCtx===ac&&_curPlayRate&&_curPlayRate!==1)s.playbackRate.value=_curPlayRate;
  const g=cCtx.createGain(),t0=cCtx.currentTime+delay,normLin=getNormGain(m.buf,isLoop?'bgm':'vo',clip);
  schedAudioDbEnv(g.gain,normLin,clipGetDb(clip,false),clip.kfs,cS,pS,cE,t0,clip.fadeIn||0,clip.fadeOut||0,baseT<=cS,cE);
  const fx=buildAudFxChain(cCtx,clip.audFx);
  if(fx){s.connect(fx.inN);fx.outN.connect(g);}else s.connect(g);
  g.connect(dst);
  if(cCtx===ac)activeGainRefs.push({g,id:clip.id,kind:isLoop?'bgm':'vo',normLin});
  s.start(t0,isLoop?(off%useBuf.duration):Math.max(0,Math.min(useBuf.duration-.01,off)),isLoop?playD:Math.max(.01,Math.min(playD,useBuf.duration-off)));
  return s;
};
playSFXItem=function(sx){
  if(!sx||sx.disabled||!state.audioCfg.sfxOn||laneAudMuted('sfx',sx.lane||0))return;
  ensureAC();if(!ac)return;
  const inT=Math.max(0,sx.inT||0),d=sx.dur>0?+sx.dur:0,fi=sx.fadeIn||0,fo=sx.fadeOut||0;
  const fx=buildAudFxChain(ac,sx.audFx),dst=fx?fx.inN:sfxGain;if(fx)fx.outN.connect(sfxGain);
  if(sx.source==='builtin'){
    const rb=getSlotBufSync(sx.kind||'pop');if(!rb){decodeSlotBuf(sx.kind||'pop');return;}
    const sl=getSlotTrim(sx.kind||'pop'),slotLin=(state.audioCfg.builtinVol[sx.kind||'pop']??100)/100,nL=getNormGain(rb,'sfx',sx),baseDb=clipGetDb(sx,true);
    const sIn=Math.max(0,(sl.inT||0)+inT),sDur=d>0?Math.min(d,sl.dur>0?sl.dur:d):(sl.dur>0?sl.dur:0);
    const n=playBufOnCtx(ac,dst,rb,ac.currentTime,sIn,sDur,slotLin*dbToLin(baseDb)*nL,fi,fo,sx.kfs,baseDb,slotLin*nL);if(n)activeNodes.push(n);
  }else if(sx.assetId&&mediaPool[sx.assetId]?.buf){
    const buf=mediaPool[sx.assetId].buf,nL=getNormGain(buf,'sfx',sx),baseDb=clipGetDb(sx,true);
    const n=playBufOnCtx(ac,dst,buf,ac.currentTime,inT,d,dbToLin(baseDb)*nL,fi,fo,sx.kfs,baseDb,nL);if(n)activeNodes.push(n);
  }
};
renderOfflineAudio=async function(st,en,sr=48000){
  const a=state.audioCfg,dur=Math.max(.1,en-st),vos=getVoClips(),bgms=getBgmClips(),inS=state.shots.filter(s=>s.end>st&&s.start<en);
  const hasSfx=a.sfxOn&&!isMuted('sfx')&&inS.some(s=>{const vr=getActVar(s);return Boolean(vr.bg.transSfx)||(vr.sfx||[]).some(x=>!x.disabled);});
  const vidAudShots=!isMuted('shot')?inS.filter(s=>{const vr=getActVar(s),m=vr?.bg?.assetId&&mediaPool[vr.bg.assetId];return !s.disabled&&((vr?.bg?.vol||0)>0||typeof vr?.bg?.db==='number')&&m?.kind==='video'&&m.blob;}):[];
  if(!vos.length&&!bgms.length&&!hasSfx&&!vidAudShots.length)return null;
  if(a.sfxOn&&!isMuted('sfx'))await preloadSlotsForShots(inS);
  const oac=new OfflineAudioContext(2,Math.max(1,Math.ceil(dur*sr)),sr),vG=oac.createGain(),bG=oac.createGain(),sG=oac.createGain();
  vG.gain.value=(a.voMute||isMuted('vo'))?0:dbToLin(getMasterDb('vo'));
  sG.gain.value=(!a.sfxOn||isMuted('sfx'))?0:dbToLin(getMasterDb('sfx'));
  const olim=oac.createDynamicsCompressor();olim.threshold.value=a.normOn?-1.0:0;olim.knee.value=6;olim.ratio.value=a.normOn?14:1;olim.attack.value=.003;olim.release.value=.12;
  vG.connect(olim);bG.connect(olim);sG.connect(olim);olim.connect(oac.destination);
  let smBv=dbToLin(getMasterDb('bgm'));
  for(let lt=0;lt<=dur;lt+=.02){
    const gt=st+lt,silB=(a.silences||[]).some(x=>(x.target==='bgm'||x.target==='both'||!x.target)&&gt>=x.start&&gt<=x.end);
    const silV=(a.silences||[]).some(x=>(x.target==='vo'||x.target==='both')&&gt>=x.start&&gt<=x.end);
    let tgtBv=(a.bgmMute||isMuted('bgm')||silB)?0:dbToLin(getMasterDb('bgm'));
    if(a.autoDuck&&voActiveAt(gt))tgtBv*=(1-(a.duckAmt||0)/100*.65);
    const coef=tgtBv<smBv?0.4:0.12;smBv+=(tgtBv-smBv)*coef;
    if(lt===0)bG.gain.setValueAtTime(smBv,0);else bG.gain.linearRampToValueAtTime(smBv,lt);
    vG.gain.setValueAtTime((a.voMute||isMuted('vo')||silV)?0:dbToLin(getMasterDb('vo')),lt);
  }
  const addClip=(c,dst,loop)=>{
    const m=mediaPool[c.assetId];if(!m?.buf||c.disabled)return;
    const cS=c.start,cE=c.start+c.dur,os=Math.max(st,cS),oe=Math.min(en,cE);if(oe<=os)return;
    const useBuf=loop?getCrossfadedBgmBuf(oac,m.buf):m.buf;
    const s=oac.createBufferSource();s.buffer=useBuf;s.loop=loop;const g=oac.createGain();
    schedAudioDbEnv(g.gain,getNormGain(m.buf,loop?'bgm':'vo',c),clipGetDb(c,false),c.kfs,cS,os,oe,os-st,c.fadeIn||0,c.fadeOut||0,os<=cS,cE);
    const fx=buildAudFxChain(oac,c.audFx);if(fx){s.connect(fx.inN);fx.outN.connect(g);}else s.connect(g);
    g.connect(dst);const off=c.inT+(os-cS);s.start(os-st,loop?(off%useBuf.duration):Math.max(0,off),oe-os);
  };
  vos.forEach(c=>{if(!laneAudMuted('vo',c.lane||0))addClip(c,vG,false);});
  bgms.forEach(c=>{if(!laneAudMuted('bgm',c.lane||0))addClip(c,bG,true);});
  if(a.sfxOn&&!isMuted('sfx'))inS.forEach(sh=>{
    const vr=getActVar(sh);
    if(vr.bg.transSfx&&sh.start>=st&&sh.start<en){
      const rb=getSlotBufSync(vr.bg.transSfx),sl=getSlotTrim(vr.bg.transSfx),tv=((a.builtinVol[vr.bg.transSfx]??100)/100)*((vr.bg.transVol??85)/100);
      if(rb)playBufOnCtx(oac,sG,rb,sh.start-st,sl.inT||0,Math.min(sl.dur||rb.duration,Math.max(.02,en-sh.start)),tv*getNormGain(rb,'sfx',null));
    }
    (vr.sfx||[]).forEach(sx=>{
      if(sx.disabled||laneAudMuted('sfx',sx.lane||0))return;
      const at=sh.start+(sx.off||0),inT=Math.max(0,sx.inT||0),d=sx.dur>0?+sx.dur:0;if(at<st||at>=en)return;
      const bDb=clipGetDb(sx,true),fx=buildAudFxChain(oac,sx.audFx),dst=fx?fx.inN:sG;if(fx)fx.outN.connect(sG);
      if(sx.source==='builtin'){
        const rb=getSlotBufSync(sx.kind),sl=getSlotTrim(sx.kind),slotLin=(a.builtinVol[sx.kind]??100)/100,nL=getNormGain(rb,'sfx',sx);
        const sDur=d>0?Math.min(d,sl.dur>0?sl.dur:d):(sl.dur>0?sl.dur:0);
        if(rb)playBufOnCtx(oac,dst,rb,at-st,(sl.inT||0)+inT,Math.min(sDur||rb.duration,Math.max(.02,en-at)),slotLin*dbToLin(bDb)*nL,sx.fadeIn||0,sx.fadeOut||0,sx.kfs,bDb,slotLin*nL);
      }else if(sx.assetId&&mediaPool[sx.assetId]?.buf){
        const buf=mediaPool[sx.assetId].buf,nL=getNormGain(buf,'sfx',sx);
        playBufOnCtx(oac,dst,buf,at-st,inT,Math.min(d||buf.duration,Math.max(.02,en-at)),dbToLin(bDb)*nL,sx.fadeIn||0,sx.fadeOut||0,sx.kfs,bDb,nL);
      }
    });
  });
  if(vidAudShots.length){
    for(const sh of vidAudShots){
      const vr=getActVar(sh),m=mediaPool[vr.bg.assetId];
      if(!m._vidAudBuf&&!m._vidAudFail){try{m._vidAudBuf=await oac.decodeAudioData(await m.blob.arrayBuffer());}catch{m._vidAudFail=true;}}
      if(!m._vidAudBuf)continue;
      const os=Math.max(st,sh.start),oe=Math.min(en,sh.end);if(oe<=os)continue;
      const spd=Math.max(.25,vr.bg.speed||1),src=oac.createBufferSource();src.buffer=m._vidAudBuf;src.playbackRate.value=spd;
      const vg=oac.createGain(),nL=getNormGain(m._vidAudBuf,'vo',vr.bg),bDb=clipGetDb(vr.bg,false);
      schedAudioDbEnv(vg.gain,nL,bDb,vr.bg.kfs?.filter(k=>k.prop==='db'),sh.start,os,oe,os-st,0,0,false,sh.end);
      src.connect(vg);vg.connect(olim);const off=Math.max(0,(vr.bg.trim||0)+(os-sh.start)*spd),durSrc=Math.min((oe-os)*spd,Math.max(.02,m._vidAudBuf.duration-off));
      if(off<m._vidAudBuf.duration-.02)src.start(os-st,off,durSrc);
    }
  }
  return await oac.startRendering();
};
async function exportAudioWAV(){
  setStatus('Mixing 48kHz WAV...');
  const buf=await renderOfflineAudio(0,state.dur,48000);
  if(!buf){setStatus('No audio clips to export.');return;}
  const nCh=2,sr=buf.sampleRate,N=buf.length,ab=new ArrayBuffer(44+N*nCh*2),dv=new DataView(ab);
  const wr=(o,s)=>{for(let i=0;i<s.length;i++)dv.setUint8(o+i,s.charCodeAt(i));};
  wr(0,'RIFF');dv.setUint32(4,36+N*nCh*2,true);wr(8,'WAVE');wr(12,'fmt ');dv.setUint32(16,16,true);dv.setUint16(20,1,true);
  dv.setUint16(22,nCh,true);dv.setUint32(24,sr,true);dv.setUint32(28,sr*nCh*2,true);dv.setUint16(32,nCh*2,true);dv.setUint16(34,16,true);
  wr(36,'data');dv.setUint32(40,N*nCh*2,true);
  const c0=buf.getChannelData(0),c1=buf.numberOfChannels>1?buf.getChannelData(1):c0;let off=44;
  for(let i=0;i<N;i++){let v0=Math.max(-1,Math.min(1,c0[i])),v1=Math.max(-1,Math.min(1,c1[i]));dv.setInt16(off,v0<0?v0*32768:v0*32767,true);dv.setInt16(off+2,v1<0?v1*32768:v1*32767,true);off+=4;}
  const fn=(state.outName||'pagetwo')+'_mix.wav',u=URL.createObjectURL(new Blob([ab],{type:'audio/wav'})),a=document.createElement('a');
  a.href=u;a.download=fn;a.click();setTimeout(()=>URL.revokeObjectURL(u),5000);setStatus('Exported '+fn+'!');
}
let _vuHoldDb=-60,_vuHoldT=0;
const _v62P2OrigRender=render;
render=function(t,allowSFX,exporting=false){
  _v62P2OrigRender(t,allowSFX,exporting);
  if(playing&&!exporting&&analyser&&vuBuf){
    analyser.getByteTimeDomainData(vuBuf);let mx=0;for(let i=0;i<vuBuf.length;i++)mx=Math.max(mx,Math.abs(vuBuf[i]-128)/128);
    const db=mx>0.001?20*Math.log10(mx):-60,now=performance.now();
    if(db>_vuHoldDb||now-_vuHoldT>1500){_vuHoldDb=db;_vuHoldT=now;}
    const el=$('vuPeakLbl');if(el){el.textContent=_vuHoldDb<=-59?'-inf':((_vuHoldDb>0?'+':'')+_vuHoldDb.toFixed(1)+'dB');el.classList.toggle('clip',_vuHoldDb>=-0.5);}
  }
};
function decorateAudioClips(){
  const lw=$('tlLanes');if(!lw)return;
  lw.querySelectorAll('.tl-item[data-kind="vo"],.tl-item[data-kind="bgm"],.tl-item[data-kind="sfx"]').forEach(el=>{
    const kind=el.dataset.kind,id=el.dataset.id,shId=el.dataset.shid||null,isSfx=kind==='sfx';
    const tgt=getKFTarget(kind,id,shId,false);if(!tgt?.obj)return;const c=tgt.obj;
    const db=clipGetDb(c,isSfx),rbY=clamp(88-((db+40)/55)*76,12,88);
    const rb=document.createElement('div');rb.className='aud-rb';rb.style.top=rbY+'%';rb.title='Drag up/down for volume ('+fmtDb(db)+' dB)';
    rb.onpointerdown=ev=>{
      ev.stopPropagation();ev.preventDefault();pushUndo('Volume');const rc=el.getBoundingClientRect();
      const mv=me=>{const pct=clamp((me.clientY-rc.top)/Math.max(10,rc.height),.12,.88),ndb=+((88-pct*100)/76*55-40).toFixed(1);rb.style.top=(pct*100)+'%';if(kind==='vo')materializeVoClips();else if(kind==='bgm')materializeBgmClips();const o=getKFTarget(kind,id,shId,true)?.obj;if(o){clipSetDb(o,ndb<=-39.5?-60:ndb,isSfx);if(playing&&ac){const lin=dbToLin(clipGetDb(o,isSfx));activeGainRefs.forEach(r=>{if(r.id===o.id)try{r.g.gain.setTargetAtTime(Math.max(0.0001,r.normLin*lin),ac.currentTime,.015);}catch{}});}}rb.title=fmtDb(ndb)+' dB';};
      const up=()=>{window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);scheduleSave();renderInsp();};
      window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);
    };
    el.appendChild(rb);
    if(Array.isArray(c.kfs)&&c.kfs.some(k=>k.prop==='db')){
      let pts='';for(let i=0;i<=12;i++){const u=i/12,dAt=evalKF(db,c.kfs,'db',u*tgt.dur),py=clamp(88-((dAt+40)/55)*76,8,92);pts+=(u*100).toFixed(1)+','+py.toFixed(1)+' ';}
      el.insertAdjacentHTML('beforeend','<svg class="aud-curve" viewBox="0 0 100 100" preserveAspectRatio="none"><polyline fill="none" stroke="#FFD400" stroke-width="2" points="'+pts.trim()+'"/></svg>');
    }
    ['l','r'].forEach(side=>{
      const fh=document.createElement('div');fh.className='aud-fh '+side;fh.title='Drag for Fade '+(side==='l'?'In':'Out');
      fh.onpointerdown=ev=>{
        ev.stopPropagation();ev.preventDefault();pushUndo('Fade');const rc=el.getBoundingClientRect();
        const mv=me=>{const u=side==='l'?clamp((me.clientX-rc.left)/Math.max(10,rc.width),0,.9):clamp((rc.right-me.clientX)/Math.max(10,rc.width),0,.9);const fd=+(u*tgt.dur).toFixed(2);if(kind==='vo')materializeVoClips();else if(kind==='bgm')materializeBgmClips();const o=getKFTarget(kind,id,shId,true)?.obj;if(o)o[side==='l'?'fadeIn':'fadeOut']=fd;fh.title='Fade '+(side==='l'?'In':'Out')+': '+fd+'s';};
        const up=()=>{window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);if(playing)startAudioAt(currentT);scheduleSave();renderTimeline();renderInsp();};
        window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);
      };
      el.appendChild(fh);
    });
  });
}
const _v62P2OrigTL=renderTimeline;
renderTimeline=function(){_v62P2OrigTL();decorateAudioClips();updMissSfxBar();};
function setClipAudFx(kind,id,shId,val){
  pushUndo('Audio FX');if(kind==='vo')materializeVoClips();else if(kind==='bgm')materializeBgmClips();
  const o=getKFTarget(kind,id,shId,true)?.obj;if(o)o.audFx=val;
  if(playing&&(kind==='vo'||kind==='bgm'))startAudioAt(currentT);
  scheduleSave();setStatus('Audio FX: '+val);
}
const _v62P2OrigInsp=renderInsp;
renderInsp=function(){
  _v62P2OrigInsp();
  if(!['vo','bgm','sfx'].includes(sel.kind)||activeInspTab==='kf')return;
  const bd=$('inspBody'),sec=bd?.querySelector('.cc-body');if(!sec)return;
  const shId=sel.kind==='sfx'?(sel.shId||activeShotId):null;
  const tgt=getKFTarget(sel.kind,sel.id,shId,false);if(!tgt?.obj)return;
  const fxWrap=document.createElement('div');fxWrap.className='cc-flbl';
  fxWrap.innerHTML='Audio FX Preset<select class="cc-inp" onchange="setClipAudFx(\''+sel.kind+'\',\''+sel.id+'\','+(shId?"'"+shId+"'":'null')+',this.value)">'+AUD_FX_DEFS.map(([k,l])=>'<option value="'+k+'" '+((tgt.obj.audFx||'none')===k?'selected':'')+'>'+l+'</option>').join('')+'</select>';
  sec.appendChild(fxWrap);
  if(sel.kind==='bgm'){
    const br=document.createElement('div');br.className='cc-btnrow';
    br.innerHTML='<button class="acc" onclick="fitBgmAndFade(\''+tgt.obj.id+'\')">Fit to Video &amp; Fade Out</button>';
    sec.appendChild(br);
  }
  if(sel.kind==='sfx'){
    const tr=document.createElement('div');tr.className='cc-btnrow';
    tr.innerHTML='<button class="acc" onclick="openSfxTrimModal(\'clip\',\''+sel.id+'\',\''+shId+'\')">Visual Waveform Trimmer</button>';
    sec.appendChild(tr);
  }
};
renderTimeline();
/* PT_V62_P3 */
const SAVE_DB_NAME='pagetwo_studio_v6_autosave_db',SAVE_DB_STORE='saves';
let _saveFileHandle=null,_kfClipboard=null,_snapTimer=0;
function openSaveDB(){return new Promise((res,rej)=>{if(!window.indexedDB){rej(new Error('no idb'));return;}const rq=indexedDB.open(SAVE_DB_NAME,1);rq.onupgradeneeded=()=>{if(!rq.result.objectStoreNames.contains(SAVE_DB_STORE))rq.result.createObjectStore(SAVE_DB_STORE,{keyPath:'key'});};rq.onsuccess=()=>res(rq.result);rq.onerror=()=>rej(rq.error);});}
async function idbSavePut(rec){try{const db=await openSaveDB(),tx=db.transaction(SAVE_DB_STORE,'readwrite');tx.objectStore(SAVE_DB_STORE).put(rec);tx.oncomplete=()=>db.close();}catch{}}
async function idbSaveGet(key){try{const db=await openSaveDB();return await new Promise(res=>{const tx=db.transaction(SAVE_DB_STORE,'readonly'),rq=tx.objectStore(SAVE_DB_STORE).get(key);rq.onsuccess=()=>res(rq.result||null);rq.onerror=()=>res(null);tx.oncomplete=()=>db.close();});}catch{return null;}}
async function idbListSnaps(){try{const db=await openSaveDB();return await new Promise(res=>{const tx=db.transaction(SAVE_DB_STORE,'readonly'),rq=tx.objectStore(SAVE_DB_STORE).getAll();rq.onsuccess=()=>res((rq.result||[]).filter(x=>String(x.key).startsWith('snap_')).sort((a,b)=>(b.savedAt||0)-(a.savedAt||0)));rq.onerror=()=>res([]);tx.oncomplete=()=>db.close();});}catch{return[];}}
async function idbSaveStateNow(makeSnap=false){
  const rec={key:'latest',savedAt:Date.now(),title:state.title||'Untitled',shots:state.shots.length,dur:+(state.dur||0).toFixed(1),state:clone(state),pluginCode:plugCode};
  await idbSavePut(rec);
  const d=$('saveDot');if(d){d.textContent='Saved (IDB)';d.style.color='#7ef7a8';}
  if(makeSnap){
    const snaps=await idbListSnaps();
    await idbSavePut(Object.assign({},rec,{key:'snap_'+Date.now()}));
    if(snaps.length>=5){try{const db=await openSaveDB(),tx=db.transaction(SAVE_DB_STORE,'readwrite');snaps.slice(4).forEach(s=>tx.objectStore(SAVE_DB_STORE).delete(s.key));tx.oncomplete=()=>db.close();}catch{}}
  }
}
async function idbSaveSnapshotNow(){await idbSaveStateNow(true);setStatus('Saved snapshot to IndexedDB!');}
scheduleSave=function(){
  clearTimeout(saveTimer);
  saveTimer=setTimeout(()=>{
    const now=Date.now(),mkSnap=(now-_snapTimer>120000);if(mkSnap)_snapTimer=now;
    idbSaveStateNow(mkSnap).catch(()=>{});
    lsSet(STORAGE_STATE,JSON.stringify({savedAt:now,idbBacked:true,state:{title:state.title,shots:state.shots}}));
  },500);
};
flushSave=function(){clearTimeout(saveTimer);idbSaveStateNow(false).catch(()=>{});};
const _v62P3OrigResume=checkResume;
checkResume=async function(){
  _v62P3OrigResume();
  const latest=await idbSaveGet('latest');if(!latest?.state?.shots?.length)return;
  const box=$('resumeBox');if(!box)return;
  const ago=Math.max(0,Math.round((Date.now()-(latest.savedAt||Date.now()))/60000));
  box.style.display='block';
  box.innerHTML='<div class="blk" style="border-color:rgba(46,230,107,.5);background:#0f2017"><div class="lr"><div><b style="color:#7ef7a8">Resume Auto-Save (IDB)</b><div class="mut">'+esc(latest.state.title)+' - '+latest.state.shots.length+' shots - '+(ago<1?'just now':ago+'m ago')+'</div></div><div class="row"><button class="btn-grn btn-xs" id="resGoBtn">Resume</button><button class="btn-red btn-xs" id="resDelBtn">&times;</button></div></div></div>';
  $('resGoBtn').onclick=async()=>{setStatus('Restoring...');const n=await restoreIDB();state=normalizeProject(latest.state,true);pruneRefs();plugCode=latest.pluginCode||'';pluginTrusted=false;pluginFns={};viewScope='full';activeShotId=state.shots[0].id;sel={kind:'shot',id:activeShotId,shId:activeShotId,extraIds:[]};currentT=0;applyCanvasDims();updatePluginBar();refreshAll();fitTL();$('launcherModal').classList.remove('on');setStatus('Resumed ('+n+' media restored)');};
  $('resDelBtn').onclick=()=>{lsDel(STORAGE_STATE);idbClear();box.style.display='none';};
};
async function saveDirectFile(){
  const html=buildDualHTML();
  if(typeof window.showSaveFilePicker==='function'){
    try{
      if(!_saveFileHandle)_saveFileHandle=await window.showSaveFilePicker({suggestedName:(state.outName||'pagetwo')+'_pack.html',types:[{description:'HTML Pack',accept:{'text/html':['.html']}}]});
      const wr=await _saveFileHandle.createWritable();await wr.write(html);await wr.close();
      _dirtyPack=false;updDirtyDot();pushRecentProj(state);await idbSaveStateNow(true);
      setStatus('Saved directly to '+(_saveFileHandle.name||'pack.html')+'!');return;
    }catch(e){if(e?.name==='AbortError')return;}
  }
  saveHTML();
}
window.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.key.toLowerCase()==='s'){e.preventDefault();e.stopImmediatePropagation();saveDirectFile();}
},true);
async function openHistModal(){
  const ul=$('histUndoList'),sl=$('histSnapList');if(!ul||!sl)return;
  ul.innerHTML=undoLbls.length?undoLbls.slice().reverse().map((lbl,ri)=>{const idx=undoLbls.length-1-ri;return '<div class="hist-row" onclick="jumpUndoTo('+idx+')"><span><b>#'+(idx+1)+'</b> '+esc(lbl||'Edit')+'</span><span class="mut">Revert here</span></div>';}).join(''):'<p class="note">No undo steps yet.</p>';
  const snaps=await idbListSnaps();
  sl.innerHTML=snaps.length?snaps.map(s=>'<div class="hist-row" onclick="restoreSnapshot(\''+s.key+'\')"><span><b>'+esc(s.title||'Snapshot')+'</b> &middot; '+(s.shots||0)+' shots &middot; '+(s.dur||0)+'s</span><span class="mut">'+new Date(s.savedAt||0).toLocaleTimeString()+'</span></div>').join(''):'<p class="note">No snapshots yet - click Save Snapshot.</p>';
  $('histModal').classList.add('on');
}
function jumpUndoTo(idx){
  const steps=undoStack.length-idx;if(steps<=0)return;
  for(let i=0;i<steps;i++)undo();
  $('histModal')?.classList.remove('on');
}
async function restoreSnapshot(key){
  const rec=await idbSaveGet(key);if(!rec?.state?.shots?.length)return;
  pushUndo('Restore Snapshot');state=normalizeProject(rec.state,true);pruneRefs();plugCode=rec.pluginCode||'';
  refreshAll();$('histModal')?.classList.remove('on');setStatus('Restored snapshot: '+esc(rec.title||''));
}
function ccEvalEase(ease,t){
  t=clamp(t);
  if(ease==='lin')return t;
  if(ease==='pop')return spring(t);
  if(ease==='easeIn')return t*t*t;
  if(ease==='easeOut')return 1-Math.pow(1-t,3);
  if(ease==='bounce'){const n1=7.5625,d1=2.75;if(t<1/d1)return n1*t*t;if(t<2/d1)return n1*(t-=1.5/d1)*t+.75;if(t<2.5/d1)return n1*(t-=2.25/d1)*t+.9375;return n1*(t-=2.625/d1)*t+.984375;}
  return easeInOut(t);
}
function drawKFCurve(ease){
  const cv=$('kfCurveCv');if(!cv)return;
  const g=cv.getContext('2d'),W=cv.width,H=cv.height;g.clearRect(0,0,W,H);
  g.strokeStyle='#2d303c';g.lineWidth=1;g.strokeRect(8,8,W-16,H-16);
  g.strokeStyle='#00cae0';g.lineWidth=2.5;g.beginPath();
  for(let i=0;i<=40;i++){const u=i/40,y=ccEvalEase(ease,u),px=8+u*(W-16),py=(H-10)-clamp(y,-0.15,1.25)*(H-22);i?g.lineTo(px,py):g.moveTo(px,py);}
  g.stroke();
}
function copySelKFs(){if(!_selKF)return;const t=getKFTarget(_selKF.kind,_selKF.id,_selKF.shId,false);if(!t?.obj?.kfs?.length)return;_kfClipboard=clone(t.obj.kfs);setStatus('Copied '+_kfClipboard.length+' keyframe(s)!');}
function pasteSelKFs(){if(!_kfClipboard?.length){setStatus('Copy keyframes first.');return;}const t=getKFTarget(sel.kind,sel.id,sel.shId,true);if(!t)return;pushUndo('Paste Keyframes');t.obj.kfs=clone(_kfClipboard);if(playing&&(sel.kind==='vo'||sel.kind==='bgm'))startAudioAt(currentT);scheduleSave();renderTimeline();renderInsp();reqRender();setStatus('Pasted '+_kfClipboard.length+' keyframe(s)!');}
function buildShotsFromCues(){
  if(!state.cues.length){setStatus('Import or add captions first.');return;}
  if(state.shots.length>1&&!confirm('Replace current '+state.shots.length+' shots with '+state.cues.length+' shots matching your captions?'))return;
  pushUndo('Build Shots from Captions');
  state.shots=state.cues.slice().sort((a,b)=>a.start-b.start).map((c,i)=>({
    id:uid('sh'),name:'Shot '+(i+1),start:+c.start.toFixed(2),end:+Math.max(c.start+.25,c.end).toFixed(2),
    active:'A',disabled:false,grp:null,notes:c.text,assetHint:c.text.slice(0,80),expectedFile:'shot_'+(i+1)+'.png',
    variants:{A:mkVar('A'),B:mkVar('B',{sat:20,bri:72}),C:mkVar('C',{mode:'card',fit:'contain'})}
  }));
  state.dur=Math.max(state.dur,state.shots[state.shots.length-1].end);
  activeShotId=state.shots[0].id;sel={kind:'shot',id:activeShotId,shId:activeShotId,extraIds:[],extraRefs:[]};
  scheduleSave();refreshAll();fitTL();setStatus('Built '+state.shots.length+' shots from captions!');
}
function closeSingleGap(shId){
  const i=state.shots.findIndex(s=>s.id===shId);if(i<=0)return;
  const gap=+(state.shots[i].start-state.shots[i-1].end).toFixed(3);if(gap<=.01)return;
  pushUndo('Close Gap');
  for(let k=i;k<state.shots.length;k++){state.shots[k].start=+(state.shots[k].start-gap).toFixed(3);state.shots[k].end=+(state.shots[k].end-gap).toFixed(3);}
  state.dur=Math.max(3,...state.shots.map(s=>s.end));scheduleSave();renderTimeline();reqRender();setStatus('Closed '+gap.toFixed(2)+'s gap');
}
function renderShotGaps(){
  const ln=document.querySelector('#tlLanes .tl-lane[data-fam="shot"]');if(!ln)return;
  const{pxS,viewS,viewE}=getTLScale();
  state.shots.sort((a,b)=>a.start-b.start);
  for(let i=1;i<state.shots.length;i++){
    const gS=state.shots[i-1].end,gE=state.shots[i].start;if(gE-gS<=0.15||gE<=viewS||gS>=viewE)continue;
    const cs=Math.max(viewS,gS),ce=Math.min(viewE,gE),w=(ce-cs)*pxS;
    const d=document.createElement('div');d.className='tl-gap';d.style.left=((cs-viewS)*pxS)+'px';d.style.width=Math.max(18,w)+'px';
    d.title='Gap: '+(gE-gS).toFixed(2)+'s';
    d.innerHTML=w>42?'<button onclick="event.stopPropagation();closeSingleGap(\''+state.shots[i].id+'\')">Close</button>':'';
    ln.appendChild(d);
  }
}
function drawMinimap(){
  const cv=$('tlMinimap');if(!cv)return;
  const r=cv.getBoundingClientRect();const W=Math.max(200,Math.round(r.width||cv.clientWidth||800)),H=22;
  if(cv.width!==W)cv.width=W;const g=cv.getContext('2d'),dur=Math.max(.5,state.dur||1);
  g.clearRect(0,0,W,H);g.fillStyle='#0e0f13';g.fillRect(0,0,W,H);
  state.shots.forEach(s=>{
    const x=(s.start/dur)*W,w=Math.max(2,((s.end-s.start)/dur)*W),ok=Boolean(getActVar(s).bg.assetId);
    g.fillStyle=ok?'rgba(46,230,107,.55)':'rgba(255,212,0,.35)';g.fillRect(x,4,w,H-8);
    (getActVar(s).sfx||[]).forEach(sx=>{if(!sx.disabled&&!isSfxReady(sx)){g.fillStyle='#fbbf24';g.fillRect(((s.start+(sx.off||0))/dur)*W,1,2,5);}});
  });
  state.markers.forEach(m=>{g.fillStyle=m.color||'#00cae0';g.fillRect((m.t/dur)*W,0,2,H);});
  const sc=$('tlScroll'),{pxS,viewS}=getTLScale();
  if(sc){const vS=viewS+(sc.scrollLeft/Math.max(1,pxS)),vE=vS+(sc.clientWidth/Math.max(1,pxS));const vx=(vS/dur)*W,vw=Math.max(10,((vE-vS)/dur)*W);g.strokeStyle='#00cae0';g.lineWidth=1.5;g.strokeRect(vx,1,vw,H-2);}
  g.fillStyle='#fff';g.fillRect((currentT/dur)*W-1,0,2,H);
  if(!cv._mmBound){
    cv._mmBound=true;
    const go=ev=>{const rc=cv.getBoundingClientRect(),t=clamp(((ev.clientX-rc.left)/Math.max(1,rc.width))*state.dur,0,state.dur);currentT=t;const s=$('tlScroll'),sc2=getTLScale();if(s)s.scrollLeft=Math.max(0,(t-sc2.viewS)*sc2.pxS-s.clientWidth/2);reqRender(true);drawMinimap();};
    cv.onpointerdown=ev=>{go(ev);const mv=me=>go(me),up=()=>{window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);};window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);};
  }
}
function bindAltShiftDrag(){
  const lw=$('tlLanes');if(!lw||lw._asBound)return;lw._asBound=true;
  lw.addEventListener('pointerdown',ev=>{
    const el=ev.target.closest?.('.tl-item[data-kind]');if(!el)return;
    const kind=el.dataset.kind,id=el.dataset.id;
    if(ev.altKey&&['shot','vo','bgm'].includes(kind)){
      ev.stopPropagation();ev.preventDefault();pushUndo('Slip Trim');
      const x0=ev.clientX,{pxS}=getTLScale();
      let obj=null,field='inT',base=0;
      if(kind==='shot'){const s=getShot(id);if(!s)return;obj=getActVar(s).bg;field='trim';base=obj.trim||0;var _v89SlipS=s,_v89SlipB=base;}
      else{if(kind==='vo')materializeVoClips();else materializeBgmClips();obj=(kind==='vo'?state.audioCfg.voClips:state.audioCfg.bgmClips).find(c=>c.id===id);if(!obj)return;field='inT';base=obj.inT||0;}
      const mv=me=>{const dt=(me.clientX-x0)/Math.max(10,pxS);obj[field]=+Math.max(0,base-dt).toFixed(2);showTLTip(me.clientX,me.clientY,obj[field],obj[field]);reqRender(true);};
      const up=()=>{window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);if(typeof _v89SlipS!=='undefined'&&_v89SlipS&&obj){_v89ShiftTrackTime(obj,(obj.trim-_v89SlipB)/Math.max(.25,obj.speed||1));}hideTLTip();scheduleSave();renderTimeline();renderInsp();reqRender();};
      window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);return;
    }
    if(ev.shiftKey&&kind==='shot'&&state.shots.length>1){
      const srcIdx=state.shots.findIndex(s=>s.id===id);if(srcIdx<0)return;
      ev.stopPropagation();ev.preventDefault();pushUndo('Reorder Shot');
      const mv=me=>{document.querySelectorAll('#tlLanes .tl-item[data-kind="shot"]').forEach(q=>{const r=q.getBoundingClientRect();q.style.outline=(me.clientX>=r.left&&me.clientX<=r.right)?'2px solid #00cae0':'';});};
      const up=me=>{
        window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);
        let dstEl=null;document.querySelectorAll('#tlLanes .tl-item[data-kind="shot"]').forEach(q=>{q.style.outline='';const r=q.getBoundingClientRect();if(me.clientX>=r.left&&me.clientX<=r.right)dstEl=q;});
        if(!dstEl||dstEl.dataset.id===id)return;
        const dstIdx=state.shots.findIndex(s=>s.id===dstEl.dataset.id);if(dstIdx<0)return;
        const [mvS]=state.shots.splice(srcIdx,1);state.shots.splice(dstIdx,0,mvS);
        let cur=state.shots[0]?.start||0;state.shots.forEach(s=>{const d=Math.max(.2,s.end-s.start);s.start=+cur.toFixed(3);s.end=+(cur+d).toFixed(3);cur=s.end;});
        state.dur=Math.max(state.dur,cur);scheduleSave();renderTimeline();reqRender();setStatus('Reordered shot -> #'+(dstIdx+1));
      };
      window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);
    }
  },true);
}
function deleteEmptyTracks(){
  pushUndo('Delete Empty Tracks');let rem=0;
  [['vfx','vfxCount'],['fx','fxCount'],['sfx','sfxCount'],['vo','voCount'],['bgm','bgmCount']].forEach(([fam,key])=>{
    const cnt=getTrackFamCnt(fam);
    for(let i=cnt-1;i>0;i--){
      let used=false;
      if(fam==='vfx')used=state.shots.some(s=>Object.values(s.variants).some(v=>v.overlays.some(o=>(o.lane||0)===i)));
      else if(fam==='fx')used=state.shots.some(s=>Object.values(s.variants).some(v=>v.vfx.some(o=>(o.lane||0)===i)));
      else if(fam==='sfx')used=state.shots.some(s=>Object.values(s.variants).some(v=>v.sfx.some(o=>(o.lane||0)===i)));
      else if(fam==='vo')used=getVoClips().some(c=>(c.lane||0)===i);
      else if(fam==='bgm')used=getBgmClips().some(c=>(c.lane||0)===i);
      if(!used){state.tracks[key]=Math.max(1,getTrackFamCnt(fam)-1);rem++;}
    }
  });
  scheduleSave();renderTimeline();setStatus('Removed '+rem+' empty track(s)');
}
function duplicateTrack(fam,idx){
  pushUndo('Duplicate Track');const n=getTrackFamCnt(fam);
  if(fam==='vfx'){state.shots.forEach(s=>Object.values(s.variants).forEach(v=>v.overlays.filter(o=>(o.lane||0)===idx).forEach(o=>{const c=clone(o);c.id=uid('ov');c.lane=n;v.overlays.push(c);})));state.tracks.vfxCount=n+1;}
  else if(fam==='fx'){state.shots.forEach(s=>Object.values(s.variants).forEach(v=>v.vfx.filter(o=>(o.lane||0)===idx).forEach(o=>{const c=clone(o);c.id=uid('vx');c.lane=n;v.vfx.push(c);})));state.tracks.fxCount=n+1;}
  else if(fam==='sfx'){state.shots.forEach(s=>Object.values(s.variants).forEach(v=>v.sfx.filter(o=>(o.lane||0)===idx).forEach(o=>{const c=clone(o);c.id=uid('sx');c.lane=n;v.sfx.push(c);})));state.tracks.sfxCount=n+1;}
  scheduleSave();renderTimeline();reqRender();setStatus('Duplicated '+fam.toUpperCase()+' '+(idx+1));
}
function toggleTrackCompact(tid){state.tracks.compact=state.tracks.compact||{};state.tracks.compact[tid]=!state.tracks.compact[tid];scheduleSave();renderTimeline();}
function openTrackCtxMenu(cx,cy,fam,idx){
  document.getElementById('trkCtxMenu')?.remove();
  const tid=fam+'_'+idx,m=document.createElement('div');m.id='trkCtxMenu';m.className='trk-pop';
  m.style.left=Math.min(window.innerWidth-195,Math.max(8,cx))+'px';m.style.top=Math.min(window.innerHeight-230,Math.max(8,cy))+'px';
  m.innerHTML='<button data-ta="ren">Rename Track</button><button data-ta="cmp">'+(state.tracks?.compact?.[tid]?'Expand Height':'Collapse Height')+'</button><button data-ta="dup">Duplicate Track</button><button data-ta="delEmp">Delete Empty Tracks</button><div class="ct-row">'+['#FFD400','#FF3B4E','#2EE66B','#38BDF8','#A855F7','#F97316','#00cae0'].map(c=>'<button class="ct-dot" style="background:'+c+'" data-tc="'+c+'"></button>').join('')+'</div>'+(idx>0?'<button data-ta="del" style="color:#ff8f9b">Delete Track</button>':'');
  m.querySelectorAll('[data-tc]').forEach(b=>b.onclick=()=>{pushUndo('Track Color');ensureTrackMeta(fam,getTrackFamCnt(fam));state.tracks.colors[fam][idx]=b.dataset.tc;scheduleSave();renderTimeline();m.remove();});
  m.querySelectorAll('[data-ta]').forEach(b=>b.onclick=()=>{const a=b.dataset.ta;m.remove();if(a==='ren')renameTrack(fam,idx);else if(a==='cmp')toggleTrackCompact(tid);else if(a==='dup')duplicateTrack(fam,idx);else if(a==='delEmp')deleteEmptyTracks();else if(a==='del')deleteTrack(fam,idx);});
  document.body.appendChild(m);
  setTimeout(()=>{const cl=e=>{if(!m.contains(e.target)){m.remove();document.removeEventListener('pointerdown',cl);}};document.addEventListener('pointerdown',cl);},0);
}
function decorateTrackHeadersAndCompound(){
  document.querySelectorAll('#tlHeads .th-row[data-th-fam]').forEach(row=>{
    const fam=row.dataset.thFam,idx=+row.dataset.thIdx,tid=fam+'_'+idx;
    if(state.tracks?.compact?.[tid]){row.classList.add('compact');document.querySelector('#tlLanes .tl-lane[data-lane="'+tid+'"]')?.classList.add('compact');}
    row.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();openTrackCtxMenu(e.clientX,e.clientY,fam,idx);};
  });
}
function makeCompoundFromShot(shId){
  const sh=getShot(shId);if(!sh)return;
  const nm=(prompt('Compound clip name:',sh.name+' Block')||'').trim();if(!nm)return;
  pushUndo('Compound');const gid=uid('cmp');sh.grp=gid;sh.compound=nm;
  const vr=getActVar(sh);(vr.overlays||[]).forEach(o=>o.grp=gid);(vr.vfx||[]).forEach(x=>x.grp=gid);(vr.sfx||[]).forEach(x=>x.grp=gid);
  state.cues.forEach(c=>{if(c.start>=sh.start-.05&&c.end<=sh.end+.05)c.grp=gid;});
  scheduleSave();renderTimeline();setStatus('Created compound clip "'+nm+'"!');
}
function bulkApply(action,val){
  const refs=[{kind:sel.kind,id:sel.id,shId:sel.shId},...(sel.extraRefs||[])];if(!refs.length)return;
  pushUndo('Bulk '+action);const minStart=Math.min(...refs.map(r=>getKFTarget(r.kind,r.id,r.shId,false)?.start??0));
  refs.forEach(r=>{
    const t=getKFTarget(r.kind,r.id,r.shId,true);if(!t?.obj)return;
    if(action==='db'&&['vo','bgm','sfx','shot'].includes(r.kind))clipSetDb(t.obj,+val,r.kind==='sfx');
    else if(action==='op'&&['shot','ov'].includes(r.kind))t.obj.opacity=clamp(+val,0,100);
    else if(action==='tag')t.obj.tagCol=val||'';
    else if(action==='dis')t.obj.disabled=Boolean(val);
    else if(action==='align'){
      if(r.kind==='shot'){const s=getShot(r.id);if(s){const d=s.end-s.start;s.start=+minStart.toFixed(3);s.end=+(s.start+d).toFixed(3);}}
      else if(r.kind==='ov'||r.kind==='fx'||r.kind==='sfx'){const s=getShot(r.shId);if(s)t.obj.off=+Math.max(0,minStart-s.start).toFixed(3);}
      else if(r.kind==='vo'||r.kind==='bgm')t.obj.start=+minStart.toFixed(3);
    }
  });
  scheduleSave();renderTimeline();renderInsp();reqRender();setStatus('Bulk updated '+refs.length+' clip(s)!');
}
function bindMediaHoverScrub(){
  document.querySelectorAll('#mediaPoolGrid .tile-vis video').forEach(v=>{
    if(v._hsBound)return;v._hsBound=true;
    const tile=v.closest('.tile');if(!tile)return;
    tile.addEventListener('pointermove',e=>{if(!v.duration||!isFinite(v.duration))return;const r=tile.getBoundingClientRect();v.currentTime=clamp(((e.clientX-r.left)/Math.max(1,r.width))*v.duration,0,Math.max(0,v.duration-.05));});
  });
}
const _v62P3OrigMed=mediaRenderOnly;
mediaRenderOnly=function(){_v62P3OrigMed();bindMediaHoverScrub();};
const _v62P3OrigTL=renderTimeline;
renderTimeline=function(){_v62P3OrigTL();renderShotGaps();bindAltShiftDrag();decorateTrackHeadersAndCompound();drawMinimap();};
const _v62P3OrigMenu=openClipMenu;
openClipMenu=function(cx,cy,kind,id,shId){
  _v62P3OrigMenu(cx,cy,kind,id,shId);
  if(kind==='shot'){const m=document.getElementById('clipCtxMenu');if(m){const b=document.createElement('button');b.textContent='Make Compound Clip';b.onclick=()=>{m.remove();makeCompoundFromShot(id);};m.insertBefore(b,m.lastElementChild);}}
};
const _v62P3OrigInsp=renderInsp;
renderInsp=function(){
  if((sel.extraRefs||[]).length>0){
    const n=1+sel.extraRefs.length;$('inspTitle').textContent='Bulk Edit ('+n+' clips)';$('inspSubtabs').innerHTML='<button class="itab on">Bulk</button>';
    $('inspBody').innerHTML=ccSec('Selected: '+n+' Clips',
      '<div class="cc-g2"><button class="btn-xs" onclick="bulkApply(\'dis\',false)">Enable All</button><button class="btn-xs" onclick="bulkApply(\'dis\',true)">Disable All</button></div>'
      +'<button class="btn-xs btn-acc" style="width:100%" onclick="bulkApply(\'align\',0)">Align All Start Times</button>'
      +'<div class="cc-flbl">Set Volume (dB)<div class="row" style="gap:4px"><input id="bkDb" class="cc-inp" type="number" step="0.5" value="0"/><button class="btn-xs btn-acc" onclick="bulkApply(\'db\',$(\'bkDb\').value)">Apply</button></div></div>'
      +'<div class="cc-flbl">Set Opacity (%)<div class="row" style="gap:4px"><input id="bkOp" class="cc-inp" type="number" min="0" max="100" value="100"/><button class="btn-xs btn-acc" onclick="bulkApply(\'op\',$(\'bkOp\').value)">Apply</button></div></div>'
      +'<div class="ct-row" style="justify-content:center">'+[['','Clear','#333'],['#FF3B4E','R','#FF3B4E'],['#FFD400','Y','#FFD400'],['#2EE66B','G','#2EE66B'],['#38BDF8','B','#38BDF8'],['#A855F7','P','#A855F7']].map(([c,l,bg])=>'<button class="ct-dot" style="background:'+bg+'" title="Tag '+l+'" onclick="bulkApply(\'tag\',\''+c+'\')"></button>').join('')+'</div>'
      +'<button class="btn-xs btn-red" style="width:100%" onclick="deleteSelected()">Delete All Selected</button>'
    );return;
  }
  _v62P3OrigInsp();
  if(_selKF&&activeInspTab==='kf'){
    const bd=$('inspBody'),selEl=bd?.querySelector('select.cc-inp');
    const t=getKFTarget(_selKF.kind,_selKF.id,_selKF.shId,false),k=t?.obj?.kfs?.[_selKF.idx];
    if(selEl&&k){
      selEl.innerHTML=[['smooth','Smooth (Ease In/Out)'],['easeIn','Ease In'],['easeOut','Ease Out'],['lin','Linear'],['pop','Pop (Spring)'],['bounce','Bounce']].map(([v,l])=>'<option value="'+v+'" '+((k.ease||'smooth')===v?'selected':'')+'>'+l+'</option>').join('');
      selEl.onchange=function(){kfSet(_selKF.kind,_selKF.id,_selKF.shId,_selKF.idx,'ease',this.value);drawKFCurve(this.value);};
      selEl.parentNode.insertAdjacentHTML('afterend','<div class="kf-curve-box"><canvas id="kfCurveCv" width="240" height="58" style="width:100%;height:58px;display:block"></canvas></div><div class="cc-btnrow"><button onclick="copySelKFs()">Copy KFs</button><button onclick="pasteSelKFs()">Paste KFs</button></div>');
      drawKFCurve(k.ease||'smooth');
    }
  }
};
const _v62P3OrigCmds=_gsCommands;
_gsCommands=function(){
  return _v62P3OrigCmds().concat([
    {l:'Undo History & Snapshots',tag:'CMD',cls:'cmd',run:()=>openHistModal()},
    {l:'Save Directly to Pack File (Ctrl+S)',tag:'CMD',cls:'cmd',run:()=>saveDirectFile()},
    {l:'Build Shots from Captions',tag:'CMD',cls:'cmd',run:()=>buildShotsFromCues()},
    {l:'Delete Empty Extra Tracks',tag:'CMD',cls:'cmd',run:()=>deleteEmptyTracks()}
  ]);
};
$('tlScroll').addEventListener('scroll',drawMinimap);
drawMinimap();
/* PT_V62_P4 */
const _chromaBuf=document.createElement('canvas'),_chromaCtx=_chromaBuf.getContext('2d',{willReadFrequently:true});
const _ovFxShBuf=document.createElement('canvas'),_ovFxShCtx=_ovFxShBuf.getContext('2d');
function mkImgProxy(m){
  if(!m||m.kind!=='image'||!m.el)return;
  const nw=m.el.naturalWidth||0,nh=m.el.naturalHeight||0;
  if(nw<=1920&&nh<=1920)return;
  const sc=1080/Math.max(nw,nh),c=document.createElement('canvas');c.width=Math.max(16,Math.round(nw*sc));c.height=Math.max(16,Math.round(nh*sc));
  c.getContext('2d').drawImage(m.el,0,0,c.width,c.height);m.prevEl=c;
}
function hexToRgb(h){h=String(h||'#00ff00').replace('#','');if(h.length===3)h=h[0]+h[0]+h[1]+h[1]+h[2]+h[2];const n=parseInt(h,16)||0;return[(n>>16)&255,(n>>8)&255,n&255];}
function applyChromaCanvas(W,H,hex,tol){
  const [tr,tg,tb]=hexToRgb(hex),t=clamp(+tol||48,5,180),id=_chromaCtx.getImageData(0,0,W,H),d=id.data;
  for(let i=0;i<d.length;i+=4){
    if(d[i+3]===0)continue;
    const dist=Math.hypot(d[i]-tr,d[i+1]-tg,d[i+2]-tb);
    if(dist<t)d[i+3]=0;
    else if(dist<t+24)d[i+3]=Math.round(d[i+3]*((dist-t)/24));
  }
  _chromaCtx.putImageData(id,0,0);
}
const _richColMap={gold:'#FFD400',yellow:'#FFD400',red:'#FF3B4E',grn:'#2EE66B',green:'#2EE66B',cyan:'#00CAE0',blue:'#38BDF8',wht:'#FFFFFF',white:'#FFFFFF'};
function parseRichTokens(str){
  const out=[],rx=/\[(gold|yellow|red|grn|green|cyan|blue|wht|white)\]([\s\S]*?)\[\/\]/gi;let last=0,m;
  while((m=rx.exec(str))!==null){
    if(m.index>last)out.push({txt:str.slice(last,m.index),col:null});
    out.push({txt:m[2],col:_richColMap[m[1].toLowerCase()]||null});last=rx.lastIndex;
  }
  if(last<str.length)out.push({txt:str.slice(last),col:null});return out;
}
function drawRichOvText(c2,W,H,S,ov,shotLT,shotId,opts){
  const toks=parseRichTokens(String(ov.text||'')),plain=toks.map(x=>x.txt).join('');
  const lt=shotLT-ov.off+(ov.tOff||0),ent=ov.anim==='none'?1:(ov.anim==='fade'?easeOut(clamp(lt/.28)):spring(clamp(lt/.3)));
  const oX=evalKF(ov.x,ov.kfs,'x',lt),oY=evalKF(ov.y,ov.kfs,'y',lt),oS=evalKF(ov.scale||1,ov.kfs,'scale',lt),oR=evalKF(ov.rot||0,ov.kfs,'rot',lt);
  const cx=W*(oX/100),cy=H*(oY/100),fam=fontCSS(ov.font||'montserrat'),fs=fitFont(c2,plain,W*.9,(ov.fontSize||42)*S,16*S,900,fam);
  const totW=toks.reduce((a,tk)=>a+c2.measureText(tk.txt).width,0),bw=totW+(ov.type==='pill'?fs*1.4:24*S),bh=fs*(ov.type==='pill'?1.8:1.3);
  c2.save();c2.globalAlpha=clamp(evalKF(ov.opacity??100,ov.kfs,'opacity',lt)/100);c2.translate(cx,cy);if(oR)c2.rotate(oR*Math.PI/180);const sc=oS*(ov.anim==='pop'?(.82+.18*ent):1);c2.scale(sc,sc);
  if((ov.shadow||0)>0){c2.shadowColor=ov.shadowCol||'rgba(0,0,0,.85)';c2.shadowBlur=ov.shadow*S;c2.shadowOffsetY=Math.max(2,ov.shadow*.22)*S;}
  if(ov.type==='pill'){rrect(c2,-bw/2,-bh/2,bw,bh,bh/2);c2.fillStyle=ov.bgColor||'#0e0e14';c2.fill();c2.shadowBlur=0;}
  c2.textAlign='left';c2.textBaseline='middle';let x=-totW/2;
  toks.forEach(tk=>{
    const w=c2.measureText(tk.txt).width;
    if((ov.strokeW||0)>0||ov.type==='text'){c2.strokeStyle=ov.strokeCol||'rgba(0,0,0,.9)';c2.lineWidth=Math.max(2,(ov.strokeW||Math.round(fs*.14/S))*S);c2.lineJoin='round';c2.strokeText(tk.txt,x,0);}
    c2.fillStyle=tk.col||ov.color||'#FFF';c2.fillText(tk.txt,x,0);x+=w;
  });
  c2.restore();
  if(opts.hits)hitBoxes.push({kind:'ov',id:ov.id,shotId,x:cx-bw*oS/2,y:cy-bh*oS/2,w:bw*oS,h:bh*oS,label:ov.name});
}
const _v62P4OrigDrawOv=drawOv;
drawOv=function(c2,W,H,S,ov,shotLT,shotId,opts={}){
  if(!ov||!ov.visible||ov.disabled||shotLT<ov.off||shotLT>ov.off+ov.dur)return;
  if(!opts._noRich&&['text','pill'].includes(ov.type)&&/\[(gold|yellow|red|grn|green|cyan|blue|wht|white)\]/i.test(String(ov.text||''))){
    drawRichOvText(c2,W,H,S,ov,shotLT,shotId,opts);return;
  }
  const needChroma=Boolean(ov.chromaOn&&ov.type==='image'&&!opts.mini&&!opts._noChroma);
  const needSh=Boolean(((ov.shadow||0)>0||(ov.strokeW||0)>0)&&!opts.mini&&!opts._noOvSh);
  if(!needChroma&&!needSh)return _v62P4OrigDrawOv(c2,W,H,S,ov,shotLT,shotId,opts);
  if(needChroma){
    if(_chromaBuf.width!==W)_chromaBuf.width=W;if(_chromaBuf.height!==H)_chromaBuf.height=H;
    _chromaCtx.clearRect(0,0,W,H);
    const _cBox={x:0,y:0,w:0,h:0};_v62P4OrigDrawOv(_chromaCtx,W,H,S,ov,shotLT,shotId,Object.assign({},opts,{hits:false,_noChroma:true,_noOvSh:true,_box:_cBox}));
    applyChromaCanvas(W,H,ov.chromaCol||'#00ff00',ov.chromaTol??55);
    c2.save();if((ov.shadow||0)>0){c2.shadowColor=ov.shadowCol||'rgba(0,0,0,.8)';c2.shadowBlur=ov.shadow*S;c2.shadowOffsetY=Math.max(2,ov.shadow*.2)*S;}
    c2.drawImage(_chromaBuf,0,0);c2.restore();
    if(opts.hits&&_cBox.w>1){hitBoxes.push({kind:'ov',id:ov.id,shotId,x:_cBox.x,y:_cBox.y,w:_cBox.w,h:_cBox.h,label:ov.name});}
    return;
  }
  c2.save();
  if((ov.shadow||0)>0){c2.shadowColor=ov.shadowCol||'rgba(0,0,0,.85)';c2.shadowBlur=ov.shadow*S;c2.shadowOffsetY=Math.max(2,ov.shadow*.22)*S;}
  _v62P4OrigDrawOv(c2,W,H,S,ov,shotLT,shotId,Object.assign({},opts,{_noOvSh:true}));
  c2.restore();
};
const LOOK_PRESETS={
  news:{bri:102,con:108,sat:96,vig:22,tintAmt:0,blur:0},
  dark_doc:{bri:82,con:122,sat:62,vig:58,tint:'#09111c',tintAmt:14,blur:0},
  warm:{bri:100,con:106,sat:118,vig:32,tint:'#d97706',tintAmt:10,blur:0},
  punchy:{bri:104,con:124,sat:132,vig:38,tintAmt:0,blur:0},
  noir:{bri:94,con:138,sat:0,vig:62,tintAmt:0,blur:0},
  reset:{bri:100,con:100,sat:100,vig:36,tintAmt:0,blur:0}
};
function applyLookPreset(shId,k){
  const s=getShot(shId),p=LOOK_PRESETS[k];if(!s||!p)return;
  pushUndo('Look: '+k);Object.assign(getActVar(s).bg,p);scheduleSave();renderInsp();reqRender();setStatus('Applied Look: '+k);
}
function smartReframe(tw,th){
  if(state.w===tw&&state.h===th){setStatus('Already '+tw+'x'+th);return;}
  pushUndo('Smart Reframe');const wasVert=state.h>state.w,nowVert=th>tw;
  state.w=tw;state.h=th;
  state.subCfg.y=nowVert?66:82;state.subCfg.size=nowVert?64:50;state.subCfg.maxW=nowVert?84:80;
  state.shots.forEach(sh=>{
    Object.values(sh.variants||{}).forEach(v=>{
      if(nowVert&&!wasVert&&v.bg.mode==='bleed'){v.bg.mode='card';v.bg.cardW=92;v.bg.cardY=36;}
      else if(!nowVert&&wasVert&&v.bg.mode==='card'){v.bg.mode='bleed';v.bg.fit='cover';}
      (v.overlays||[]).forEach(o=>{o.scale=+clamp((o.scale||1)*(nowVert?0.9:1.05),0.3,3).toFixed(2);});
    });
  });
  applyCanvasDims();scheduleSave();renderInsp();reqRender();setStatus('Smart Reframed to '+tw+'x'+th+'!');
}