function easeOf(n,u){return n==='inout'?easeInOut(u):n==='linear'?clamp(u):easeOut(u);}
function reqRender(fast=false){if(fast)scrubRes=true;if(renderPending)return;renderPending=true;requestAnimationFrame(()=>{renderPending=false;render(currentT,false,false);scrubRes=false;});}
function render(t,allowSFX,exporting=false){
  _inExportNow=Boolean(exporting);
  const scale=(scrubRes&&!exporting)?.5:1,W=Math.round(state.w*scale)&~1,H=Math.round(state.h*scale)&~1;
  if(canvas.width!==W)canvas.width=W;if(canvas.height!==H)canvas.height=H;
  hitBoxes=[];applyGains(t);const scope=getScopeRange(),sh=scope.sh||strictShotAt(t),aV=new Set();if(!sh){ctx.fillStyle='#0B0B10';ctx.fillRect(0,0,W,H);}
  if(sh){
    const vr=getActVar(sh),lt=t-sh.start;
    if(vr.bg.assetId)aV.add(vr.bg.assetId);vr.overlays.forEach(o=>{if(o.assetId)aV.add(o.assetId);if(o.assetId2)aV.add(o.assetId2);});
    if(allowSFX&&!isMuted('sfx')){
      if(vr.bg.transSfx&&!(anyAudioSolo()&&!isSolo('sfx')&&!isSolo('sfx_0'))&&lt>=0&&lt<.22&&!firedSfx['ts_'+sh.id+'_'+sh.active]){firedSfx['ts_'+sh.id+'_'+sh.active]=true;playBuiltinSFX(vr.bg.transSfx,(vr.bg.transVol??85)/100);}
      (vr.sfx||[]).forEach(sx=>{const k=sh.id+'_'+sh.active+'_'+sx.id;if(!sx.disabled&&!isMuted('sfx_'+(sx.lane||0))&&lt>=sx.off&&lt<sx.off+.25&&!firedSfx[k]){firedSfx[k]=true;playSFXItem(sx);}});
    }
    const idx=state.shots.indexOf(sh),pSh=idx>0?state.shots[idx-1]:null,adj=Boolean(pSh&&Math.abs(sh.start-pSh.end)<=.12);
    const tr=vr.bg.trans||'crossfade',tDur=clamp(vr.bg.transDur??.28,.05,1.5);
    if(adj&&lt<tDur&&tr!=='cut'){
      const ep=easeOf(vr.bg.transEase||'out',clamp(lt/tDur));
      if(bufA.width!==W)bufA.width=W;if(bufA.height!==H)bufA.height=H;
      if(bufB.width!==W)bufB.width=W;if(bufB.height!==H)bufB.height=H;
      const pVr=getActVar(pSh);if(pVr.bg.assetId)aV.add(pVr.bg.assetId);const _useCl=Boolean(pVr.bg.assetId&&pVr.bg.assetId===vr.bg.assetId&&mediaPool[vr.bg.assetId]?.kind==='video');
      renderShotFrame(ctxA,W,H,pSh,pVr,Math.max(pSh.start,pSh.end-.01),{hits:false,exporting,useVidClone:_useCl});
      renderShotFrame(ctxB,W,H,sh,vr,t,{hits:!exporting,exporting});
      ctx.fillStyle='#0b0b10';ctx.fillRect(0,0,W,H);
      if(tr==='crossfade'){ctx.drawImage(bufA,0,0);ctx.save();ctx.globalAlpha=ep;ctx.drawImage(bufB,0,0);ctx.restore();}
      else if(tr==='fade'){ctx.save();ctx.globalAlpha=ep<.5?1-ep*2:ep*2-1;ctx.drawImage(ep<.5?bufA:bufB,0,0);ctx.restore();}
      else if(tr==='dipWhite'){ctx.drawImage(ep<.5?bufA:bufB,0,0);ctx.save();ctx.globalAlpha=Math.sin(ep*Math.PI);ctx.fillStyle='#FFFFFF';ctx.fillRect(0,0,W,H);ctx.restore();}
      else if(tr==='pushL'){ctx.drawImage(bufA,-ep*W,0);ctx.drawImage(bufB,(1-ep)*W,0);}
      else if(tr==='pushR'){ctx.drawImage(bufA,ep*W,0);ctx.drawImage(bufB,-(1-ep)*W,0);}
      else if(tr==='pushU'){ctx.drawImage(bufA,0,-ep*H);ctx.drawImage(bufB,0,(1-ep)*H);}
      else if(tr==='pushD'){ctx.drawImage(bufA,0,ep*H);ctx.drawImage(bufB,0,-(1-ep)*H);}
      else if(tr==='slideL'){ctx.drawImage(bufA,0,0);ctx.drawImage(bufB,(1-ep)*W,0);}
      else if(tr==='slideR'){ctx.drawImage(bufA,0,0);ctx.drawImage(bufB,-(1-ep)*W,0);}
      else if(tr==='slideU'){ctx.drawImage(bufA,0,0);ctx.drawImage(bufB,0,(1-ep)*H);}
      else if(tr==='slideD'){ctx.drawImage(bufA,0,0);ctx.drawImage(bufB,0,-(1-ep)*H);}
      else if(tr==='zoomIn'){ctx.drawImage(bufA,0,0);ctx.save();ctx.globalAlpha=ep;ctx.translate(W/2,H/2);const z=.76+.24*ep;ctx.scale(z,z);ctx.drawImage(bufB,-W/2,-H/2);ctx.restore();}
      else if(tr==='zoomOut'){ctx.drawImage(bufB,0,0);ctx.save();ctx.globalAlpha=1-ep;ctx.translate(W/2,H/2);const z=1+ep*.45;ctx.scale(z,z);ctx.drawImage(bufA,-W/2,-H/2);ctx.restore();}
      else if(tr==='spinZoom'){ctx.drawImage(bufA,0,0);ctx.save();ctx.globalAlpha=ep;ctx.translate(W/2,H/2);ctx.rotate((1-ep)*.65);const z=.6+.4*ep;ctx.scale(z,z);ctx.drawImage(bufB,-W/2,-H/2);ctx.restore();}
      else if(tr==='whip'){ctx.drawImage(bufA,0,0);ctx.save();ctx.globalAlpha=ep;ctx.translate(W/2,H/2);const z=1+(1-ep)*.28;ctx.scale(z,z);ctx.drawImage(bufB,-W/2,-H/2);ctx.restore();}
      else if(tr==='blurFade'){const bPx=Math.sin(ep*Math.PI)*22;ctx.save();if(!scrubRes&&typeof ctx.filter==='string')ctx.filter=`blur(${bPx.toFixed(1)}px)`;ctx.drawImage(bufA,0,0);ctx.globalAlpha=ep;ctx.drawImage(bufB,0,0);ctx.filter='none';ctx.restore();}
      else if(tr==='rgbSplit'){const sp=Math.sin(ep*Math.PI)*28;ctx.drawImage(ep<.5?bufA:bufB,0,0);ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=.45*Math.sin(ep*Math.PI);ctx.drawImage(bufB,-sp,0);ctx.drawImage(bufA,sp,0);ctx.restore();}
      else if(tr==='irisOpen'){ctx.drawImage(bufA,0,0);ctx.save();ctx.beginPath();ctx.arc(W/2,H/2,Math.hypot(W,H)*.6*ep,0,Math.PI*2);ctx.clip();ctx.drawImage(bufB,0,0);ctx.restore();}
      else if(tr==='irisClose'){ctx.drawImage(bufB,0,0);ctx.save();ctx.beginPath();ctx.arc(W/2,H/2,Math.hypot(W,H)*.6*(1-ep),0,Math.PI*2);ctx.clip();ctx.drawImage(bufA,0,0);ctx.restore();}
      else if(tr==='wipeL'){ctx.drawImage(bufA,0,0);ctx.save();ctx.beginPath();ctx.rect(W*(1-ep),0,W*ep,H);ctx.clip();ctx.drawImage(bufB,0,0);ctx.restore();}
      else if(tr==='wipeR'){ctx.drawImage(bufA,0,0);ctx.save();ctx.beginPath();ctx.rect(0,0,W*ep,H);ctx.clip();ctx.drawImage(bufB,0,0);ctx.restore();}
      else if(tr==='wipeUp'){ctx.drawImage(bufA,0,0);ctx.save();ctx.beginPath();ctx.rect(0,H*(1-ep),W,H*ep);ctx.clip();ctx.drawImage(bufB,0,0);ctx.restore();}
      else if(tr==='wipeDiag'){ctx.drawImage(bufA,0,0);ctx.save();ctx.beginPath();const p=(W+H)*ep;ctx.moveTo(0,0);ctx.lineTo(p,0);ctx.lineTo(0,p);ctx.closePath();ctx.clip();ctx.drawImage(bufB,0,0);ctx.restore();}
      else if(tr==='flipX'){const sx=Math.cos(ep*Math.PI);ctx.save();ctx.translate(W/2,0);ctx.scale(Math.max(.01,Math.abs(sx)),1);ctx.drawImage(ep<.5?bufA:bufB,-W/2,0);ctx.restore();}
      else if(tr==='filmBurn'){ctx.drawImage(ep<.45?bufA:bufB,0,0);ctx.save();ctx.globalCompositeOperation='screen';const ba=Math.sin(ep*Math.PI);const fg=ctx.createRadialGradient(W*.5,H*.4,20,W*.5,H*.4,Math.max(W,H)*.75);fg.addColorStop(0,`rgba(255,245,190,${ba})`);fg.addColorStop(.5,`rgba(255,105,20,${ba*.85})`);fg.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=fg;ctx.fillRect(0,0,W,H);ctx.restore();}
      else if(tr==='flash'){ctx.drawImage(ep<.35?bufA:bufB,0,0);ctx.save();ctx.globalAlpha=Math.sin(ep*Math.PI)*.85;ctx.fillStyle='#FFF';ctx.fillRect(0,0,W,H);ctx.restore();}
      else if(tr==='dipGold'){ctx.drawImage(ep<.5?bufA:bufB,0,0);ctx.save();ctx.globalAlpha=Math.sin(ep*Math.PI)*.9;ctx.fillStyle='#FFD400';ctx.fillRect(0,0,W,H);ctx.restore();}
      else if(tr==='lumaFade'){ctx.drawImage(bufA,0,0);ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=Math.sin(ep*Math.PI)*.75;ctx.drawImage(bufB,0,0);ctx.restore();ctx.save();ctx.globalAlpha=easeInOut(ep);ctx.drawImage(bufB,0,0);ctx.restore();}
      else if(tr==='pageTurn'){ctx.drawImage(bufB,0,0);const pw=Math.max(1,W*(1-ep));ctx.save();ctx.drawImage(bufA,0,0,W,H,0,0,pw,H);const shg=ctx.createLinearGradient(pw,0,Math.min(W,pw+W*.18),0);shg.addColorStop(0,'rgba(0,0,0,.65)');shg.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=shg;ctx.fillRect(pw,0,W*.18,H);const pg=ctx.createLinearGradient(Math.max(0,pw-W*.06),0,pw,0);pg.addColorStop(0,'rgba(245,242,234,0)');pg.addColorStop(1,'rgba(245,242,234,.85)');ctx.fillStyle=pg;ctx.fillRect(Math.max(0,pw-W*.06),0,W*.06,H);ctx.restore();}
      else if(tr==='paperTear'){ctx.drawImage(bufB,0,0);const off=ep*W*.62,j=Math.round(H/18);const dHalf=side=>{ctx.save();ctx.beginPath();if(side==='L'){ctx.moveTo(0,0);ctx.lineTo(W/2-off,0);for(let k=1;k<=j;k++){const y=H*(k/j),z=(k%2?22:-22)*(W/1080);ctx.lineTo(W/2-off+z,y);}ctx.lineTo(0,H);ctx.closePath();}else{ctx.moveTo(W,0);ctx.lineTo(W/2+off,0);for(let k=1;k<=j;k++){const y=H*(k/j),z=(k%2?22:-22)*(W/1080);ctx.lineTo(W/2+off+z,y);}ctx.lineTo(W,H);ctx.closePath();}ctx.save();ctx.strokeStyle='#F5F2EA';ctx.lineWidth=Math.max(4,16*(W/1080));ctx.stroke();ctx.restore();ctx.clip();ctx.drawImage(bufA,side==='L'?-off:off,0);ctx.restore();};dHalf('L');dHalf('R');}
      else if(tr==='shutterBlink'){ctx.drawImage(ep<.5?bufA:bufB,0,0);const cl=Math.sin(ep*Math.PI);const bh=H*.52*cl;ctx.fillStyle='#000';ctx.fillRect(0,0,W,bh);ctx.fillRect(0,H-bh,W,bh);}
      else if(tr==='glitchSlices'){const n=10,shh=H/n;ctx.drawImage(ep<.5?bufA:bufB,0,0);for(let k=0;k<n;k++){const jit=Math.sin(ep*47+k*9.3)*W*.12*Math.sin(ep*Math.PI);ctx.drawImage((k+Math.floor(ep*6))%2===0?bufB:bufA,0,k*shh,W,shh,jit,k*shh,W,shh);if(k%3===0){ctx.fillStyle='rgba(0,220,255,.16)';ctx.fillRect(jit,k*shh,W,shh*.35);}}}
      else if(tr==='zoomBlurSpin'){ctx.save();ctx.translate(W/2,H/2);const sA=1+ep*.5;ctx.rotate(ep*.35);ctx.scale(sA,sA);if(!scrubRes&&typeof ctx.filter==='string')ctx.filter=`blur(${Math.round(Math.sin(ep*Math.PI)*14)}px)`;ctx.drawImage(bufA,-W/2,-H/2);ctx.restore();ctx.save();ctx.globalAlpha=ep;ctx.translate(W/2,H/2);const sB=.65+.35*ep;ctx.rotate((1-ep)*-.45);ctx.scale(sB,sB);if(!scrubRes&&typeof ctx.filter==='string')ctx.filter=`blur(${Math.round(Math.sin(ep*Math.PI)*12)}px)`;ctx.drawImage(bufB,-W/2,-H/2);ctx.filter='none';ctx.restore();}
      else if(tr==='crossZoom'){ctx.save();ctx.translate(W/2,H/2);const z1=1+ep*.7;ctx.scale(z1,z1);ctx.drawImage(bufA,-W/2,-H/2);ctx.restore();ctx.save();ctx.globalAlpha=ep;ctx.translate(W/2,H/2);const z2=.55+.45*ep;ctx.scale(z2,z2);ctx.drawImage(bufB,-W/2,-H/2);ctx.restore();}
      else if(tr==='wipeDown'){ctx.drawImage(bufA,0,0);ctx.save();ctx.beginPath();ctx.rect(0,0,W,H*ep);ctx.clip();ctx.drawImage(bufB,0,0);ctx.restore();}
      else if(tr==='clockWipe'){ctx.drawImage(bufA,0,0);ctx.save();ctx.beginPath();ctx.moveTo(W/2,H/2);ctx.arc(W/2,H/2,Math.hypot(W,H)*.6,-Math.PI/2,-Math.PI/2+Math.PI*2*ep);ctx.closePath();ctx.clip();ctx.drawImage(bufB,0,0);ctx.restore();}
      else if(tr==='blindsH'){ctx.drawImage(bufA,0,0);const n=8,shh=H/n;ctx.save();ctx.beginPath();for(let k=0;k<n;k++)ctx.rect(0,k*shh,W,shh*ep);ctx.clip();ctx.drawImage(bufB,0,0);ctx.restore();}
      else if(tr==='blindsV'){ctx.drawImage(bufA,0,0);const n=8,sww=W/n;ctx.save();ctx.beginPath();for(let k=0;k<n;k++)ctx.rect(k*sww,0,sww*ep,H);ctx.clip();ctx.drawImage(bufB,0,0);ctx.restore();}
      else if(tr==='checker'){ctx.drawImage(bufA,0,0);const cols=6,rows=10,cw=W/cols,ch=H/rows;ctx.save();ctx.beginPath();for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const d=((r+c)/(rows+cols))*.45,u=clamp((ep-d)/.55);if(u>0)ctx.rect(c*cw+(1-u)*cw/2,r*ch+(1-u)*ch/2,cw*u,ch*u);}ctx.clip();ctx.drawImage(bufB,0,0);ctx.restore();}
      else if(!drawExtraTR(ctx,W,H,bufA,bufB,tr,ep))ctx.drawImage(bufB,0,0);
    }else renderShotFrame(ctx,W,H,sh,vr,t,{hits:!exporting,exporting});
    if(!exporting&&scale!==1)hitBoxes.forEach(h=>{h.x/=scale;h.y/=scale;h.w/=scale;h.h/=scale;});
    if(!exporting&&typeof updHintBar==='function')updHintBar(sh,vr);
  }
  Object.values(mediaPool).forEach(m=>{if(m.kind==='video'&&!aV.has(m.id)&&m.el&&!m.el.paused)m.el.pause();});
  drawSubtitles(ctx,W,H,t,!exporting);
  if(state.grain>0&&!scrubRes){ctx.save();ctx.translate(-(Math.random()*128),-(Math.random()*128));ctx.fillStyle=getGrain(state.grain);ctx.fillRect(0,0,W+256,H+256);ctx.restore();}
  if(state.progOn){const pr=scope.sh?clamp((t-scope.s)/Math.max(.1,scope.e-scope.s)):clamp(t/Math.max(.1,state.dur));ctx.fillStyle='rgba(255,255,255,.12)';ctx.fillRect(0,0,W,Math.max(4,H*.0035));ctx.fillStyle=state.subCfg.accent;ctx.fillRect(0,0,W*pr,Math.max(4,H*.0035));}
  if(!exporting&&dragCanvas&&!inspectCtrlHold&&(dragCanvas.snapX||dragCanvas.snapY)){ctx.save();ctx.strokeStyle='#00cae0';ctx.lineWidth=2*scale;ctx.setLineDash([8*scale,6*scale]);if(dragCanvas.snapX){const sxp=typeof dragCanvas.snapX==='number'?W*(dragCanvas.snapX/100):W/2;ctx.beginPath();ctx.moveTo(sxp,0);ctx.lineTo(sxp,H);ctx.stroke();}if(dragCanvas.snapY){const syp=typeof dragCanvas.snapY==='number'?H*(dragCanvas.snapY/100):H/2;ctx.beginPath();ctx.moveTo(0,syp);ctx.lineTo(W,syp);ctx.stroke();}ctx.restore();}
  if(!exporting&&!playing&&_cropMode&&typeof drawCropOverlay==='function')drawCropOverlay(ctx,scale);
  if(!exporting&&typeof updCapSelBox==='function')updCapSelBox();
  if(!exporting&&activeLibTab==='captions'&&playing)highlightActiveCueRow(t);if(!exporting&&!dragCanvas&&!playing&&!_cropMode&&hoverHit){
    const hx=hoverHit.x*scale,hy=hoverHit.y*scale,hw=hoverHit.w*scale,hh=hoverHit.h*scale;
    ctx.save();ctx.strokeStyle='#FFD400';ctx.lineWidth=Math.max(2,4*scale);ctx.setLineDash([12*scale,8*scale]);
    ctx.strokeRect(hx,hy,hw,hh);ctx.setLineDash([]);
    const lbl=String(hoverHit.label||'');ctx.font=`800 ${Math.max(12,Math.round(22*scale))}px ${fontCSS('montserrat')}`;
    const lw=ctx.measureText(lbl).width+20*scale,lh=Math.max(20,30*scale);
    const lx=clamp(hx,6,W-lw-6),ly=Math.max(6,hy-lh-6);
    ctx.fillStyle='#FFD400';rrect(ctx,lx,ly,lw,lh,6*scale);ctx.fill();
    ctx.fillStyle='#0e0e11';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(lbl,lx+10*scale,ly+lh/2+1);
    ctx.restore();
  }
  if(playing&&voAna){const pk=(an,bf,id)=>{an.getByteTimeDomainData(bf);let mx=0;for(let i=0;i<bf.length;i++)mx=Math.max(mx,Math.abs(bf[i]-128)/128);const pct=Math.min(100,mx*190),e=$(id);if(e){e.style.width=pct+'%';const pr=e.parentNode;if(pr){if(mx>=.92){pr.style.outline='1.5px solid #ff3b4e';clearTimeout(pr._ct);pr._ct=setTimeout(()=>pr.style.outline='',900);}else if(!pr._ct)pr.style.outline='';}}};pk(voAna,vuB1,'vuVO');pk(bgmAna,vuB2,'vuBGM');pk(sfxAna,vuB3,'vuSFX');}
  const tc=$('tcEl');if(tc)tc.innerHTML=scope.sh?`<b>${fmtTC(t-scope.s)}</b> / ${fmtTC(scope.e-scope.s)}`:`<b>${fmtTC(t)}</b> / ${fmtTC(state.dur)}`;
  if(typeof updPlayhead==='function')updPlayhead(t);
}

// PLAYBACK & DUAL EXPORTER
function stopAll(){playing=false;if(raf)cancelAnimationFrame(raf);raf=null;stopAudio();const pb=$('playBtn');if(pb)pb.innerHTML='&#x25B6; Play';}
function runPlay({startT,endT,allowSFX=true,isExport=false,onDone=null,rate=1}){
  stopAll();if(_cropMode){_cropMode=false;updCropBtn();}_curPlayRate=rate||1;_fpsCnt=0;_fpsT0=performance.now();firedSfx={};ensureAC();if(typeof preloadSlotsForShots==='function')preloadSlotsForShots(state.shots).catch(()=>{});playing=true;const pb=$('playBtn');if(pb)pb.innerHTML='&#x275A;&#x275A; Pause';startAudioAt(startT);const t0=performance.now();
  function tick(now){if(!playing)return;_fpsCnt++;if(now-_fpsT0>=500){const fb=$('fpsBadge');if(fb)fb.textContent=Math.round((_fpsCnt*1000)/(now-_fpsT0))+' fps';_fpsCnt=0;_fpsT0=now;}currentT=startT+((now-t0)/1000)*rate;if(!isExport&&loopOn&&currentT>=endT){runPlay({startT,endT,allowSFX,isExport:false,onDone,rate});return;}render(Math.min(endT,currentT),allowSFX,isExport);if(currentT<endT)raf=requestAnimationFrame(tick);else{stopAll();render(endT,false,isExport);if(onDone)onDone();}}
  raf=requestAnimationFrame(tick);
}
const canWebCodecs=()=>typeof VideoEncoder==='function'&&typeof VideoFrame==='function'&&typeof Mp4Muxer!=='undefined'&&typeof Mp4Muxer.Muxer==='function';
function setExpProg(on,pct,lbl){const w=$('expProgWrap'),f=$('expProgFill'),p=$('expProgPct'),l=$('expProgLbl');if(w)w.classList.toggle('on',Boolean(on));if(f)f.style.width=clamp(pct||0,0,100).toFixed(1)+'%';if(p)p.textContent=Math.round(clamp(pct||0,0,100))+'%';if(l&&lbl)l.textContent=lbl;}
async function renderOfflineAudio(st,en,sr=48000){
  const a=state.audioCfg,dur=Math.max(.1,en-st),vos=getVoClips(),bgms=getBgmClips(),inS=state.shots.filter(s=>s.end>st&&s.start<en);
  const hasSfx=a.sfxOn&&!isMuted('sfx')&&inS.some(s=>{const vr=getActVar(s);return Boolean(vr.bg.transSfx)||(vr.sfx||[]).some(x=>!x.disabled);});
  const vidAudShots=!isMuted('shot')?inS.filter(s=>{const vr=getActVar(s),m=vr?.bg?.assetId&&mediaPool[vr.bg.assetId];return !s.disabled&&(vr?.bg?.vol||0)>0&&m?.kind==='video'&&m.blob;}):[];
  if(!vos.length&&!bgms.length&&!hasSfx&&!vidAudShots.length)return null;
  if(a.sfxOn&&!isMuted('sfx')&&typeof preloadSlotsForShots==='function')await preloadSlotsForShots(inS);
  const oac=new OfflineAudioContext(2,Math.max(1,Math.ceil(dur*sr)),sr),vG=oac.createGain(),bG=oac.createGain(),sG=oac.createGain();
  vG.gain.value=(a.voMute||isMuted('vo'))?0:a.voVol/100;sG.gain.value=(!a.sfxOn||isMuted('sfx'))?0:a.sfxMaster/100;
  const _olim=oac.createDynamicsCompressor();_olim.threshold.value=a.normOn?-1.5:0;_olim.knee.value=6;_olim.ratio.value=a.normOn?12:1;_olim.attack.value=.003;_olim.release.value=.12;vG.connect(_olim);bG.connect(_olim);sG.connect(_olim);_olim.connect(oac.destination);
  for(let lt=0;lt<=dur;lt+=.02){const gt=st+lt,silB=(a.silences||[]).some(x=>(x.target==='bgm'||x.target==='both'||!x.target)&&gt>=x.start&&gt<=x.end),silV=(a.silences||[]).some(x=>(x.target==='vo'||x.target==='both')&&gt>=x.start&&gt<=x.end);let bv=(a.bgmMute||isMuted('bgm')||silB)?0:a.bgmVol/100;if(a.autoDuck&&state.cues.some(c=>!c.disabled&&gt>=c.start&&gt<=c.end))bv*=(1-(a.duckAmt||0)/100*.65);if(lt===0)bG.gain.setValueAtTime(bv,0);else bG.gain.linearRampToValueAtTime(bv,lt);vG.gain.setValueAtTime((a.voMute||isMuted('vo')||silV)?0:a.voVol/100,lt);}
  const addClip=(c,dst,loop)=>{const m=mediaPool[c.assetId];if(!m?.buf||c.disabled)return;const cS=c.start,cE=c.start+c.dur,os=Math.max(st,cS),oe=Math.min(en,cE);if(oe<=os)return;const s=oac.createBufferSource();s.buffer=m.buf;s.loop=loop;const g=oac.createGain(),gv=((c.vol??100)/100)*(typeof getNormGain==='function'?getNormGain(m.buf,loop?'bgm':'vo'):1);g.gain.setValueAtTime(c.fadeIn>0&&os<=cS?.001:gv,os-st);if(c.fadeIn>0&&os<=cS)g.gain.linearRampToValueAtTime(gv,(os-st)+Math.min(c.fadeIn,oe-os));if(c.fadeOut>0){const fs=Math.max(os-st,(cE-c.fadeOut)-st);g.gain.setValueAtTime(gv,fs);g.gain.linearRampToValueAtTime(.001,oe-st);}s.connect(g);g.connect(dst);const off=c.inT+(os-cS);s.start(os-st,loop?(off%m.buf.duration):Math.max(0,off),oe-os);};
  vos.forEach(c=>{if(!laneAudMuted('vo',c.lane||0))addClip(c,vG,false);});bgms.forEach(c=>{if(!laneAudMuted('bgm',c.lane||0))addClip(c,bG,true);});
  if(a.sfxOn&&!isMuted('sfx'))inS.forEach(sh=>{
    const vr=getActVar(sh);
    if(vr.bg.transSfx&&sh.start>=st&&sh.start<en){
      const rb=typeof getSlotBufSync==='function'?getSlotBufSync(vr.bg.transSfx):null;
      const sl=typeof getSlotTrim==='function'?getSlotTrim(vr.bg.transSfx):{inT:0,dur:0};
      const tv=((a.builtinVol[vr.bg.transSfx]??75)/100)*((vr.bg.transVol??85)/100);
      if(rb)playBufOnCtx(oac,sG,rb,sh.start-st,sl.inT||0,Math.min(sl.dur||rb.duration,Math.max(.02,en-sh.start)),tv*(typeof getNormGain==='function'?getNormGain(rb,'sfx'):1));
    }
    (vr.sfx||[]).forEach(sx=>{
      if(sx.disabled||laneAudMuted('sfx',sx.lane||0))return;
      const at=sh.start+(sx.off||0),inT=Math.max(0,sx.inT||0),d=sx.dur>0?+sx.dur:0;
      if(at<st||at>=en)return;
      if(sx.source==='builtin'){
        const rb=typeof getSlotBufSync==='function'?getSlotBufSync(sx.kind):null;
        const sl=typeof getSlotTrim==='function'?getSlotTrim(sx.kind):{inT:0,dur:0};
        const sv=((a.builtinVol[sx.kind]??75)/100)*(sx.vol??1);
        const sDur=d>0?Math.min(d,sl.dur>0?sl.dur:d):(sl.dur>0?sl.dur:0);
        if(rb)playBufOnCtx(oac,sG,rb,at-st,(sl.inT||0)+inT,Math.min(sDur||rb.duration,Math.max(.02,en-at)),sv*(typeof getNormGain==='function'?getNormGain(rb,'sfx'):1),sx.fadeIn||0,sx.fadeOut||0);
      }else if(sx.assetId&&mediaPool[sx.assetId]?.buf){
        const buf=mediaPool[sx.assetId].buf;
        playBufOnCtx(oac,sG,buf,at-st,inT,Math.min(d||buf.duration,Math.max(.02,en-at)),(sx.vol??1)*(typeof getNormGain==='function'?getNormGain(buf,'sfx'):1),sx.fadeIn||0,sx.fadeOut||0);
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
      const vg=oac.createGain();vg.gain.value=clamp((vr.bg.vol||0)/100,0,1.8);src.connect(vg);vg.connect(_olim);
      const off=Math.max(0,(vr.bg.trim||0)+(os-sh.start)*spd),durSrc=Math.min((oe-os)*spd,Math.max(.02,m._vidAudBuf.duration-off));
      if(off<m._vidAudBuf.duration-.02)src.start(os-st,off,durSrc);
    }
  }
  return await oac.startRendering();
}
function seekEl(el,tgt){return new Promise(res=>{if(!el){res();return;}if(Math.abs((el.currentTime||0)-tgt)<=.025&&el.readyState>=2){res();return;}let done=false;const fin=()=>{if(done)return;done=true;clearTimeout(tm);el.removeEventListener('seeked',fin);el.removeEventListener('loadedmetadata',onMeta);res();};const tm=setTimeout(fin,1200);el.addEventListener('seeked',fin);const go=()=>{try{el.currentTime=tgt;}catch{fin();}};const onMeta=()=>{el.removeEventListener('loadedmetadata',onMeta);go();};if(el.readyState<1){el.addEventListener('loadedmetadata',onMeta);}else go();});}
async function seekVids(t){
  const scope=getScopeRange(),sh=scope.sh||strictShotAt(t);if(!sh)return;const vr=getActVar(sh),lt=clamp(t-sh.start,0,Math.max(.1,sh.end-sh.start)),ts=[];
  const q=(s,v,at,cl)=>{const m=v.bg.assetId&&mediaPool[v.bg.assetId];if(m?.kind==='video'&&m.el){const vel=cl?getVidCloneEl(m):m.el;const d2=Math.max(.1,s.end-s.start),lt2=clamp(at-s.start,0,d2),rt2=(v.bg.ramp&&v.bg.ramp!=='flat')?(evalRampFrac(lt2/d2,v.bg.ramp)*d2):lt2;ts.push(seekEl(vel,clamp(rt2*(v.bg.speed||1)+(v.bg.trim||0),0,Math.max(0,m.dur-.05))));}};
  q(sh,vr,t,false);const idx=state.shots.indexOf(sh);if(idx>0&&lt<(vr.bg.transDur??.28)&&vr.bg.trans!=='cut'){const pS=state.shots[idx-1],pV=getActVar(pS);q(pS,pV,Math.max(pS.start,pS.end-.01),Boolean(pV.bg.assetId&&pV.bg.assetId===vr.bg.assetId));}
  vr.overlays.forEach(o=>{if(!o.visible||o.disabled||(o.type!=='split_compare'&&o.type!=='image')||lt<o.off||lt>o.off+o.dur)return;[o.assetId,o.assetId2].forEach(aid=>{const m=aid&&mediaPool[aid];if(m?.kind==='video'&&m.el)ts.push(seekEl(m.el,clamp((lt-o.off)+(o.inT||0),0,Math.max(0,m.dur-.05))));});});
  if(ts.length)await Promise.all(ts);
}
async function startExport(singleShot=false){
  if(ui.exportEngine==='webcodecs'&&canWebCodecs()){
    let venc=null,aenc=null;
    try{
      stopAll();exportCancelled=false;const _rg=window._expRange;window._expRange=null;const sh=getShot(activeShotId),st=_rg?_rg[0]:(singleShot&&sh?sh.start:0),en=_rg?_rg[1]:(singleShot&&sh?sh.end:state.dur);
      const dur=Math.max(.1,en-st),fps=state.fps||30,tot=Math.max(1,Math.ceil(dur*fps)),W=state.w&~1,H=state.h&~1,bps=state.bps||16000000,sr=48000;
      let vCfg=null;const _vCds=['avc1.64003c','avc1.640034','avc1.640033','avc1.64002a','avc1.640028','avc1.4d002a','avc1.42001f','avc1.42E01E'];for(const hw of['prefer-hardware','no-preference']){for(const codec of _vCds){try{const c={codec,width:W,height:H,bitrate:bps,framerate:fps,hardwareAcceleration:hw,avc:{format:'avc'}},s=await VideoEncoder.isConfigSupported(c);if(s?.supported){vCfg=s.config||c;break;}}catch{}}if(vCfg)break;}
      if(!vCfg)throw new Error('No H.264 encoder');
      $('topExportBtn').disabled=true;$('cancelExpBtn').style.display='inline-flex';setExpProg(true,0,'Mixing audio...');
      const aBuf=await renderOfflineAudio(st,en,sr);let aPick=null;
      if(aBuf&&typeof AudioEncoder==='function')for(const c of[{codec:'mp4a.40.2',mux:'aac',bitrate:192000},{codec:'opus',mux:'opus',bitrate:160000}]){try{const s=await AudioEncoder.isConfigSupported({codec:c.codec,sampleRate:sr,numberOfChannels:2,bitrate:c.bitrate});if(s?.supported){aPick={enc:s.config||{codec:c.codec,sampleRate:sr,numberOfChannels:2,bitrate:c.bitrate},mux:c.mux};break;}}catch{}}
      const muxer=new Mp4Muxer.Muxer({target:new Mp4Muxer.ArrayBufferTarget(),video:{codec:'avc',width:W,height:H,frameRate:fps},...(aPick?{audio:{codec:aPick.mux,numberOfChannels:2,sampleRate:sr}}:{}),fastStart:'in-memory',firstTimestampBehavior:'offset'});
      venc=new VideoEncoder({output:(c,m)=>muxer.addVideoChunk(c,m),error:e=>{throw e;}});venc.configure(vCfg);
      if(aPick){aenc=new AudioEncoder({output:(c,m)=>muxer.addAudioChunk(c,m),error:e=>{throw e;}});aenc.configure(aPick.enc);}
      const prevT=currentT,tW=performance.now();scrubRes=false;
      for(let i=0;i<tot;i++){if(exportCancelled)break;const t=st+i/fps;currentT=t;await seekVids(t);firedSfx={};render(t,false,true);const f=new VideoFrame(canvas,{timestamp:Math.round((i/fps)*1e6),duration:Math.round((1/fps)*1e6)});venc.encode(f,{keyFrame:i%(fps*2)===0});f.close();while(venc.encodeQueueSize>8&&!exportCancelled)await new Promise(r=>setTimeout(r,4));if(i%2===0||i===tot-1){const p=((i+1)/tot)*88,el=(performance.now()-tW)/1000,eta=i>4?Math.max(0,(el/(i+1))*(tot-i-1)):0;setExpProg(true,p,`Frame ${i+1}/${tot}${eta>0?' ~'+Math.ceil(eta)+'s':''}`);await new Promise(r=>setTimeout(r,0));}}
      currentT=prevT;if(exportCancelled){setStatus('Cancelled.');return;}
      if(aenc&&aBuf){setExpProg(true,91,'Encoding audio...');const c0=aBuf.getChannelData(0),c1=aBuf.getChannelData(1),N=aBuf.length;for(let o=0;o<N;o+=1024){if(exportCancelled)break;const n=Math.min(1024,N-o),b=new Float32Array(n*2);b.set(c0.subarray(o,o+n),0);b.set(c1.subarray(o,o+n),n);const ad=new AudioData({format:'f32-planar',sampleRate:sr,numberOfFrames:n,numberOfChannels:2,timestamp:Math.round((o/sr)*1e6),data:b});aenc.encode(ad);ad.close();if(aenc.encodeQueueSize>16)await new Promise(r=>setTimeout(r,2));}}
      if(exportCancelled)return;setExpProg(true,97,'Finalizing MP4...');await venc.flush();if(aenc)await aenc.flush();muxer.finalize();
      const fn=`${(state.outName||'pagetwo').replace(/[^a-z0-9_-]/gi,'_')}${singleShot?'_shot':''}.mp4`,blob=new Blob([muxer.target.buffer],{type:'video/mp4'}),u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=fn;a.click();setTimeout(()=>URL.revokeObjectURL(u),6000);
      setExpProg(true,100,'Done! '+fn);playExportChime();setStatus('Exported '+fn);return;
    }catch(er){if(!exportCancelled)showErr('WebCodecs: '+er.message+' (fallback)');}
    finally{try{if(venc&&venc.state!=='closed')venc.close();}catch{}try{if(aenc&&aenc.state!=='closed')aenc.close();}catch{}$('topExportBtn').disabled=false;$('cancelExpBtn').style.display='none';reqRender();setTimeout(()=>setExpProg(false,0,''),2000);}
  }
  stopAll();exportCancelled=false;const _rg=window._expRange;window._expRange=null;const sh=getShot(activeShotId),st=_rg?_rg[0]:(singleShot&&sh?sh.start:0),en=_rg?_rg[1]:(singleShot&&sh?sh.end:state.dur);
  const ad=attachExportAudio(),fmt=[{m:'video/mp4;codecs=avc1,mp4a.40.2',e:'mp4'},{m:'video/webm;codecs=vp9,opus',e:'webm'},{m:'video/webm',e:'webm'}].find(x=>window.MediaRecorder&&MediaRecorder.isTypeSupported(x.m))||{m:'',e:'webm'};
  $('topExportBtn').disabled=true;$('cancelExpBtn').style.display='inline-flex';setStatus('Realtime export '+fmt.e.toUpperCase()+'...');
  const stream=canvas.captureStream(state.fps||30);if(ad)ad.stream.getAudioTracks().forEach(tr=>stream.addTrack(tr));
  const rec=new MediaRecorder(stream,{videoBitsPerSecond:state.bps||16000000,...(fmt.m?{mimeType:fmt.m}:{})});activeRec=rec;const ch=[];
  rec.ondataavailable=e=>{if(e.data?.size)ch.push(e.data);};
  rec.onstop=()=>{activeRec=null;detachExportAudio();$('topExportBtn').disabled=false;$('cancelExpBtn').style.display='none';if(!exportCancelled){const u=URL.createObjectURL(new Blob(ch,{type:rec.mimeType||fmt.m||'video/webm'})),a=document.createElement('a');a.href=u;a.download=`${state.outName||'pagetwo'}.${fmt.e}`;a.click();setTimeout(()=>URL.revokeObjectURL(u),5000);setStatus('Downloaded '+a.download);}reqRender();};
  firedSfx={};render(st,false,true);rec.start(250);requestAnimationFrame(()=>runPlay({startT:st,endT:en,allowSFX:true,isExport:true,onDone:()=>setTimeout(()=>{if(activeRec&&activeRec.state!=='inactive')activeRec.stop();},200)}));
}
// ICONS, LAYOUT, MAGNETIC SNAP, MULTI-TRACK TIMELINE & LEFT LIBRARY SHELF
const ICO = {
  sel:'<svg viewBox="0 0 24 24"><path d="M5 3l14 9-6 2-2 6L5 3z"/></svg>',
  blade:'<svg viewBox="0 0 24 24"><path d="M14.5 4l5.5 5.5L8 21.5 2.5 16z"/><path d="M11 7.5l5.5 5.5"/></svg>',
  undo:'<svg viewBox="0 0 24 24"><path d="M3 10h11a5 5 0 010 10h-3"/><path d="M7 6l-4 4 4 4"/></svg>',
  redo:'<svg viewBox="0 0 24 24"><path d="M21 10H10a5 5 0 000 10h3"/><path d="M17 6l4 4-4 4"/></svg>',
  split:'<svg viewBox="0 0 24 24"><path d="M12 3v18"/><path d="M5 7h4v10H5zM15 7h4v10h-4z"/></svg>',
  delL:'<svg viewBox="0 0 24 24"><path d="M12 3v18M4 8h5v8H4z" stroke-dasharray="2 2"/><path d="M15 8h5v8h-5z"/></svg>',
  delR:'<svg viewBox="0 0 24 24"><path d="M12 3v18M4 8h5v8H4z"/><path d="M15 8h5v8h-5z" stroke-dasharray="2 2"/></svg>',
  trash:'<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  mark:'<svg viewBox="0 0 24 24"><path d="M6 3h12v11l-6 7-6-7z"/></svg>',
  freeze:'<svg viewBox="0 0 24 24"><path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1"/></svg>',
  flip:'<svg viewBox="0 0 24 24"><path d="M12 3v18M3 7l5 5-5 5V7zM21 7l-5 5 5 5V7z"/></svg>',
  extAud:'<svg viewBox="0 0 24 24"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
  mag:'<svg viewBox="0 0 24 24"><path d="M6 3v7a6 6 0 0012 0V3M6 7h4M14 7h4"/></svg>',
  snap:'<svg viewBox="0 0 24 24"><path d="M12 3v18M4 12h4m8 0h4M7 9l-3 3 3 3M17 9l3 3-3 3"/></svg>',
  link:'<svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 007.5.5l2-2a5 5 0 00-7-7l-1.5 1.5"/><path d="M14 11a5 5 0 00-7.5-.5l-2 2a5 5 0 007 7l1.5-1.5"/></svg>',
  axis:'<svg viewBox="0 0 24 24"><path d="M12 3v18M4 12h16"/></svg>',
  lock:'<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/></svg>',
  eye:'<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>',
  vol:'<svg viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 010 7"/></svg>',
  media:'<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 14l5-5 4 4 3-3 6 6"/></svg>',
  audio:'<svg viewBox="0 0 24 24"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
  text:'<svg viewBox="0 0 24 24"><path d="M5 6h14M12 6v13M9 19h6"/></svg>',
  gfx:'<svg viewBox="0 0 24 24"><path d="M12 2l3 7h7l-5.5 4 2 7-6.5-4.5L5.5 20l2-7L2 9h7z"/></svg>',
  fx:'<svg viewBox="0 0 24 24"><path d="M13 2L3 14h7l-1 8 10-12h-7l1-8z"/></svg>',
  trans:'<svg viewBox="0 0 24 24"><path d="M4 5l8 7-8 7V5zM20 5l-8 7 8 7V5z"/></svg>',
  sub:'<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 12h4M13 12h4M7 16h10"/></svg>',
  brief:'<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>'
};
const LIB_DEFS = [
  ['media','Media',ICO.media],['audio','Audio',ICO.audio],['text','Text',ICO.text],
  ['graphics','VFX',ICO.gfx],['effects','Effects',ICO.fx],['transitions','Trans',ICO.trans],
  ['captions','Captions',ICO.sub],['brief','Brief',ICO.brief]
];

function applyUI(){
  const ds=document.documentElement.style;
  ds.setProperty('--libW',ui.libW+'px');ds.setProperty('--inspW',ui.inspW+'px');
  ds.setProperty('--tlH',ui.tlH+'px');ds.setProperty('--rowH',ui.rowH+'px');ds.setProperty('--uiScale',String(ui.uiScale||1));ds.setProperty('--inspScale',String(ui.inspScale||1));if(inspWin&&!inspWin.closed){inspWin.document.documentElement.style.setProperty('--uiScale',String(ui.uiScale||1));inspWin.document.documentElement.style.setProperty('--inspScale',String(ui.inspScale||1));}const up=$('uiPct');if(up)up.textContent=Math.round((ui.uiScale||1)*100)+'%';
  const box=$('stageBox'),wrap=$('stageWrap'),r=wrap.getBoundingClientRect(),z=String(ui.prevZoom||'fit');
  if(z==='fit'){
    wrap.classList.remove('zoomed');const ar=state.w/state.h;let bw=Math.max(120,r.width-20),bh=bw/ar;
    if(bh>r.height-16&&r.height>80){bh=r.height-16;bw=bh*ar;}
    box.style.width=Math.round(bw)+'px';box.style.height=Math.round(bh)+'px';
  }else{
    wrap.classList.add('zoomed');const k=parseFloat(z)||1,b=state.w>=state.h?.4:.44;
    box.style.width=Math.round(state.w*k*b)+'px';box.style.height=Math.round(state.h*k*b)+'px';
  }
  wrap.classList.toggle('rulers',rulersOn);
  const g=$('guides');g.classList.toggle('safe916',guideMode===1&&state.h>state.w);g.classList.toggle('safe169',guideMode===1&&state.w>=state.h);g.classList.toggle('grid',guideMode===2);g.classList.toggle('on',guideMode>0);
  applyMockOverlay();
  $('rulerToggleBtn').classList.toggle('btn-on',rulersOn);$('hintsToggleBtn').classList.toggle('btn-on',hintsOn);
  syncPrevZoomSel(z);
  $('aspectSel').value=state.w+'x'+state.h;$('projNameTop').textContent=state.title||'Untitled Video';
  drawRulers();
}
function drawRulers(){
  if(!rulersOn)return;const rx=$('rulerX'),ry=$('rulerY');rx.innerHTML='';ry.innerHTML='';
  for(let i=0;i<=10;i++){const d=document.createElement('span');d.style.cssText=`position:absolute;left:${i*10}%;top:2px`;d.textContent=i*10;rx.appendChild(d);const y=document.createElement('span');y.style.cssText=`position:absolute;top:${i*10}%;left:2px`;y.textContent=i*10;ry.appendChild(y);}
}
function applyCanvasDims(){applyUI();reqRender();}
function updHintBar(sh,vr){
  const b=$('shotHintBar');if(!b)return;
  if(!hintsOn||!sh||vr?.bg?.assetId||(!sh.assetHint&&!sh.expectedFile)){b.classList.remove('on');return;}
  const k=sh.id+'|'+(sh.assetHint||'')+'|'+(sh.expectedFile||'');if(b._k===k&&b.classList.contains('on'))return;b._k=k;
  b.classList.add('on');b.innerHTML=`<b style="color:var(--gold)">${esc(sh.name)}:</b><span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(sh.assetHint||'Drop media onto shot')}</span>${sh.expectedFile?`<code>${esc(sh.expectedFile)}</code>`:''}`;
}
function updPlayhead(t){const{pxS,viewS}=getTLScale(),ph=$('playhead'),px=Math.max(0,(t-viewS)*pxS);if(ph)ph.style.left=px+'px';if(playing){const sc=$('tlScroll');if(sc&&sc.scrollWidth>sc.clientWidth){const sl=sc.scrollLeft,cw=sc.clientWidth;if(px>sl+cw-36)sc.scrollLeft=Math.max(0,px-cw*.2);else if(px<sl+4)sc.scrollLeft=Math.max(0,px-40);}}}
function getTLScale(){const sc=getScopeRange(),dur=Math.max(.5,sc.e-sc.s);let pxS=+ui.tlZoom||36;if(sc.sh){const sw=Math.max(400,$('tlScroll').clientWidth-80);pxS=Math.max(pxS,(sw/dur)*(pxS/36));}return{pxS,viewS:sc.s,viewE:sc.e,dur,sh:sc.sh};}
function fitTL(){const sc=getScopeRange(),dur=Math.max(.5,sc.e-sc.s),sw=Math.max(400,$('tlScroll').clientWidth-80);ui.tlZoom=Math.round(clamp(sw/dur,14,320));saveUI();renderTimeline();}

function buildSnapPts(ignoreId=null,includePH=true){
  const pts=includePH?[currentT,0,state.dur]:[0,state.dur];
  state.shots.forEach(s=>{
    if(s.id!==ignoreId)pts.push(s.start,s.end);
    const vr=getActVar(s);if(!vr)return;
    (vr.overlays||[]).forEach(o=>{if(o.id!==ignoreId&&!o.disabled&&o.visible){const os=s.start+(o.off||0),oe=Math.min(state.dur,os+Math.min(o.dur||0,s.end-s.start));pts.push(os,oe);}});
    (vr.sfx||[]).forEach(x=>{if(x.id!==ignoreId&&!x.disabled)pts.push(s.start+(x.off||0));});
  });
  state.cues.forEach(c=>{if(c.id!==ignoreId&&!c.disabled)pts.push(c.start,c.end);});
  getVoClips().forEach(c=>{if(c.id!==ignoreId&&!c.disabled)pts.push(c.start,c.start+c.dur);});
  getBgmClips().forEach(c=>{if(c.id!==ignoreId&&!c.disabled)pts.push(c.start,c.start+c.dur);});
  (state.audioCfg.silences||[]).forEach(x=>pts.push(x.start,x.end));
  state.markers.forEach(m=>pts.push(m.t));
  return pts;
}
function snapTime(val,pxS,pts,slowEnough=true){
  if(!autoSnap||!slowEnough||!pts)return{t:val,snapped:false};
  const thr=10/Math.max(10,pxS);let best=val,bd=thr,hit=false;
  for(let i=0;i<pts.length;i++){const p=pts[i],d=Math.abs(val-p);if(d<bd){bd=d;best=p;hit=true;}}
  return hit?{t:+best.toFixed(3),snapped:true}:{t:val,snapped:false};
}
function showSnapLine(t){const sl=$('snapLine');if(!sl)return;if(t===null){sl.style.display='none';return;}const{pxS,viewS}=getTLScale();sl.style.display='block';sl.style.left=Math.max(0,(t-viewS)*pxS)+'px';}

function autoPackVfxLanes(sh){return getAllVfxCount();}
function getAllVfxCount(){let mx=state.tracks.vfxCount||1;state.shots.forEach(s=>(getActVar(s)?.overlays||[]).forEach(o=>{mx=Math.max(mx,(o.lane||0)+1);}));return Math.max(1,mx);}
function getAllFxCount(){let mx=state.tracks.fxCount||1;state.shots.forEach(s=>(getActVar(s)?.vfx||[]).forEach(x=>{mx=Math.max(mx,(x.lane||0)+1);}));return Math.max(1,mx);}
function getAllSfxCount(){let mx=state.tracks.sfxCount||1;state.shots.forEach(s=>(getActVar(s)?.sfx||[]).forEach(x=>{mx=Math.max(mx,(x.lane||0)+1);}));return Math.max(1,mx);}
function getAllVoCount(){let mx=state.tracks.voCount||1;getVoClips().forEach(c=>{mx=Math.max(mx,(c.lane||0)+1);});return Math.max(1,mx);}
function getAllBgmCount(){let mx=state.tracks.bgmCount||1;getBgmClips().forEach(c=>{mx=Math.max(mx,(c.lane||0)+1);});return Math.max(1,mx);}
function addTrackOfType(type){
  pushUndo();
  if(type==='vfx')state.tracks.vfxCount=getAllVfxCount()+1;
  else if(type==='fx')state.tracks.fxCount=getAllFxCount()+1;
  else if(type==='sfx')state.tracks.sfxCount=getAllSfxCount()+1;
  else if(type==='vo')state.tracks.voCount=getAllVoCount()+1;
  else if(type==='bgm')state.tracks.bgmCount=getAllBgmCount()+1;
  scheduleSave();renderTimeline();setStatus('Added '+type.toUpperCase()+' track!');
}
function swapTrackLanes(fam,a,b){moveTrackLane(fam,a,b);}
function openAddTrackMenu(btn){
  const old=document.getElementById('trkPopMenu');if(old){old.remove();return;}
  const r=btn.getBoundingClientRect(),m=document.createElement('div');
  m.id='trkPopMenu';m.className='trk-pop';
  m.style.left=Math.min(window.innerWidth-200,Math.max(8,r.left))+'px';
  m.style.top=Math.max(8,r.top-212)+'px';
  m.innerHTML=[
    ['vfx','+ VFX / Image Track (Top)'],
    ['fx','+ Camera Effect (FX) Track'],
    ['sfx','+ SFX Track'],
    ['vo','+ Voiceover (VO) Track'],
    ['bgm','+ Music (BGM) Track'],
    ['pack','Auto-Pack Stacked Clips']
  ].map(([k,l])=>`<button data-tk="${k}">${l}</button>`).join('');
  m.querySelectorAll('[data-tk]').forEach(x=>x.onclick=()=>{if(x.dataset.tk==='pack'){pushUndo();autoPackAllTracks(state);scheduleSave();renderTimeline();reqRender();setStatus('Auto-packed stacked clips onto separate tracks!');}else addTrackOfType(x.dataset.tk);m.remove();});
  document.body.appendChild(m);
  setTimeout(()=>{const cl=e=>{if(!m.contains(e.target)&&e.target!==btn){m.remove();document.removeEventListener('pointerdown',cl);}};document.addEventListener('pointerdown',cl);},0);
}
function renderTLTools(){
  $('tlToolsL').innerHTML=`
    <button class="btn-xs" id="tbAddShot" title="Add Blank Shot">+ Shot</button>
    <button class="btn-xs" id="tbAddHtml" title="Append HTML Shot Pack">+ HTML</button>
    <button class="btn-xs btn-acc" id="tbAddTrk" title="Choose track type to add">+ Track &#x25BE;</button><button class="btn-xs" id="tbAlignBtn" title="Align Shots (close gaps)">Align</button>
    <div class="vsep"></div>
    <button class="ico ${toolMode==='select'?'on':''}" id="tbSelMode" title="Select mode (A)">${ICO.sel}</button>
    <button class="ico ${toolMode==='blade'?'on':''}" id="tbBladeMode" title="Split / Blade mode (Ctrl+B)">${ICO.blade}</button>
    <div class="vsep"></div>
    <button class="ico" id="tlUndoBtn" title="Undo (Ctrl+Z)" ${undoStack.length?'':'disabled'}>${ICO.undo}</button>
    <button class="ico" id="tlRedoBtn" title="Redo (Ctrl+Y)" ${redoStack.length?'':'disabled'}>${ICO.redo}</button>
    <button class="ico" id="tbSplitBtn" title="Split at playhead (B)">${ICO.split}</button>
    <button class="ico" id="tbDelLBtn" title="Delete left of playhead">${ICO.delL}</button>
    <button class="ico" id="tbDelRBtn" title="Delete right of playhead">${ICO.delR}</button>
    <button class="ico" id="tbDelBtn" title="Delete selected (Del)">${ICO.trash}</button>
    <div class="vsep"></div>
    <button class="ico" id="tbMarkBtn" title="Add marker (M)">${ICO.mark}</button>
    <button class="ico" id="tbFreezeBtn" title="Freeze frame at playhead">${ICO.freeze}</button>
    <button class="ico" id="tbFlipBtn" title="Flip shot horizontally">${ICO.flip}</button>
    <button class="ico" id="tbExtAudBtn" title="Extract audio from video (Ctrl+Shift+S)">${ICO.extAud}</button>
  `;
  $('tlToolsR').innerHTML=`
    <button class="ico ${mainMagnet?'on':''}" id="tbMagBtn" title="Main track magnet (P)">${ICO.mag}</button>
    <button class="ico ${autoSnap?'on':''}" id="tbSnapBtn" title="Auto snapping (N)">${ICO.snap}</button>
    <button class="ico ${linkageOn?'on':''}" id="tbLinkBtn" title="Linkage switch (~)">${ICO.link}</button>
    <button class="ico ${previewAxis?'on':''}" id="tbAxisBtn" title="Preview axis hover-scrub (S)">${ICO.axis}</button><button class="btn-xs ${_hideEmptyTracks?'btn-on':''}" id="tbHideEmpBtn" title="Hide empty extra tracks">Emp</button><button class="btn-xs ${_handMode?'btn-on':''}" id="tbHandBtn" title="Hand Pan tool (H) or middle-mouse drag">Hand</button><button class="btn-xs ${_scrubAudio?'btn-on':''}" id="tbScrubBtn" title="Hear VO scrub blip while dragging playhead">Scrub</button><button class="ico ${state.audioCfg.normOn?'norm-on':''}" id="tbNormBtn" title="Normalize Audio + Limiter (sliders offset levels)"><svg viewBox="0 0 24 24"><path d="M6 4v16M12 4v16M18 4v16"/><path d="M4 11h4M10 14h4M16 9h4" stroke-width="2.6"/></svg></button>
    <div class="vsep"></div>
    <input type="range" id="tlZoomR" min="14" max="420" value="${ui.tlZoom}" style="width:76px" title="Timeline zoom (Ctrl+Scroll)" />
    <button class="btn-xs" id="tbHistBtn" title="Undo History & Snapshots" onclick="openHistModal()">Hist</button><button class="btn-xs" id="tbFitBtn">Fit</button>
  `;
  $('tbAddShot').onclick=addShot;
  $('tbAddHtml').onclick=()=>{window._htmlTgt=null;$('htmlShotInp').value='';$('htmlShotInp').click();};
  $('tbAddTrk').onclick=e=>{e.stopPropagation();openAddTrackMenu(e.currentTarget);};
  $('tbSelMode').onclick=()=>{toolMode='select';renderTLTools();renderTimeline();};
  $('tbBladeMode').onclick=()=>{toolMode='blade';renderTLTools();renderTimeline();};
  $('tlUndoBtn').onclick=undo;$('tlRedoBtn').onclick=redo;
  $('tbSplitBtn').onclick=splitAtPlayhead;
  $('tbDelLBtn').onclick=()=>trimSide('L');$('tbDelRBtn').onclick=()=>trimSide('R');
  $('tbDelBtn').onclick=deleteSelected;$('tbMarkBtn').onclick=()=>addMarker(false);
  $('tbFreezeBtn').onclick=freezeFrame;
  $('tbFlipBtn').onclick=()=>{const s=getShot(activeShotId);if(!s)return;pushUndo();getActVar(s).bg.flipX=!getActVar(s).bg.flipX;reqRender();renderInsp();};
  $('tbExtAudBtn').onclick=()=>extractVideoAudio(activeShotId);
  $('tbMagBtn').onclick=()=>{mainMagnet=!mainMagnet;if(mainMagnet)rippleShots();renderTLTools();setStatus('Main Magnet: '+(mainMagnet?'ON':'OFF'));};
  $('tbSnapBtn').onclick=()=>{autoSnap=!autoSnap;renderTLTools();setStatus('Auto Snap: '+(autoSnap?'ON':'OFF'));};
  $('tbLinkBtn').onclick=()=>{linkageOn=!linkageOn;renderTLTools();setStatus('Linkage: '+(linkageOn?'ON':'OFF'));};
  $('tbAxisBtn').onclick=()=>{previewAxis=!previewAxis;renderTLTools();$('hoverAxis').style.display='none';setStatus('Preview Axis: '+(previewAxis?'ON':'OFF'));};
  $('tbHideEmpBtn').onclick=()=>{_hideEmptyTracks=!_hideEmptyTracks;renderTLTools();renderTimeline();setStatus('Hide Empty Tracks: '+(_hideEmptyTracks?'ON':'OFF'));};
  $('tbHandBtn').onclick=()=>{_handMode=!_handMode;document.body.classList.toggle('hand-mode',_handMode);renderTLTools();setStatus('Hand Pan: '+(_handMode?'ON':'OFF'));};
  $('tbScrubBtn').onclick=()=>{_scrubAudio=!_scrubAudio;renderTLTools();setStatus('Audio Scrub: '+(_scrubAudio?'ON':'OFF'));};
  $('tbNormBtn').onclick=toggleNormalize;
  $('tlZoomR').oninput=e=>{ui.tlZoom=+e.target.value;saveUI();renderTimeline();};
  $('tbAlignBtn').onclick=rippleShots;$('tbFitBtn').onclick=fitTL;
}

function renderTimeline(){
  const{pxS,viewS,viewE,dur,sh:iso}=getTLScale(),innerW=Math.max(900,dur*pxS+100);
  $('tlInner').style.width=innerW+'px';
  const vfxCnt=getAllVfxCount(),fxCnt=getAllFxCount(),voCnt=getAllVoCount(),bgmCnt=getAllBgmCount(),sfxCnt=getAllSfxCount();
  const trackDefs=[];
  for(let i=vfxCnt-1;i>=0;i--)trackDefs.push({id:'vfx_'+i,fam:'vfx',idx:i,lbl:getTrackLabel('vfx',i,vfxCnt),col:getTrackColor('vfx',i),hasEye:true,hasMute:false});
  for(let i=fxCnt-1;i>=0;i--)trackDefs.push({id:'fx_'+i,fam:'fx',idx:i,lbl:getTrackLabel('fx',i,fxCnt),col:getTrackColor('fx',i),hasEye:true,hasMute:false});
  trackDefs.push({id:'sub',fam:'sub',idx:0,lbl:'SUBS',col:'#7dd3fc',hasEye:true,hasMute:false});
  trackDefs.push({id:'shot',fam:'shot',idx:0,lbl:'SHOTS',col:'#FFD400',hasEye:true,hasMute:true});
  for(let i=0;i<voCnt;i++)trackDefs.push({id:'vo_'+i,fam:'vo',idx:i,lbl:getTrackLabel('vo',i,voCnt),col:getTrackColor('vo',i),hasEye:false,hasMute:true});
  for(let i=0;i<bgmCnt;i++)trackDefs.push({id:'bgm_'+i,fam:'bgm',idx:i,lbl:getTrackLabel('bgm',i,bgmCnt),col:getTrackColor('bgm',i),hasEye:false,hasMute:true});
  for(let i=0;i<sfxCnt;i++)trackDefs.push({id:'sfx_'+i,fam:'sfx',idx:i,lbl:getTrackLabel('sfx',i,sfxCnt),col:getTrackColor('sfx',i),hasEye:false,hasMute:true});

  if(_hideEmptyTracks){const used=new Set(['sub','shot','vfx_0','fx_0','sfx_0','vo_0','bgm_0']);state.shots.forEach(s=>{const v=getActVar(s);(v?.overlays||[]).forEach(o=>used.add('vfx_'+(o.lane||0)));(v?.vfx||[]).forEach(x=>used.add('fx_'+(x.lane||0)));(v?.sfx||[]).forEach(x=>used.add('sfx_'+(x.lane||0)));});getVoClips().forEach(c=>used.add('vo_'+(c.lane||0)));getBgmClips().forEach(c=>used.add('bgm_'+(c.lane||0)));for(let k=trackDefs.length-1;k>=0;k--){if(!used.has(trackDefs[k].id))trackDefs.splice(k,1);}}
  const heads=$('tlHeads');
  const _hasS=anyAudioSolo(),_hasM=Object.values(state.tracks?.mutes||{}).some(Boolean);
  heads.innerHTML='<div class="tl-rhdr"><span>TRACKS</span><div class="row" style="gap:2px"><button class="rhdr-pill '+(_hasS?'on-s':'')+'" title="Clear all Solos" onclick="clearAllSolos()">S</button><button class="rhdr-pill '+(_hasM?'on-m':'')+'" title="Unmute all tracks" onclick="clearAllMutes()">M</button><span>'+dur.toFixed(1)+'s</span></div></div>'+trackDefs.map(tr=>{
    const lk=isLocked(tr.id),hd=isHidden(tr.id),mt=isMuted(tr.id),reord=['vfx','fx','sfx','vo','bgm'].includes(tr.fam);
    return`<div class="th-row ${lk?'locked':''} ${mt||hd?'muted':''} ${_flashTrack&&_flashTrack.fam===tr.fam&&_flashTrack.idx===tr.idx?'trk-flash':''}" ${reord?`data-th-fam="${tr.fam}" data-th-idx="${tr.idx}" data-th-lbl="${tr.lbl}"`:''} title="${reord?'Drag to move track (double-click to rename)':''}" ${reord?`ondblclick="if(!event.target.closest('button'))renameTrack('${tr.fam}',${tr.idx})" style="border-left:3px solid ${tr.col}"`:''} class-dummy="${_flashTrack&&_flashTrack.fam===tr.fam&&_flashTrack.idx===tr.idx?'f':''}"><div class="th-l" style="color:${tr.col};pointer-events:none">${reord?`<span class="th-mv" style="pointer-events:auto"><button title="Move track up" onclick="event.stopPropagation();nudgeTrackRow('${tr.fam}',${tr.idx},-1)">&#x25B2;</button><button title="Move track down" onclick="event.stopPropagation();nudgeTrackRow('${tr.fam}',${tr.idx},1)">&#x25BC;</button></span>`:''}${tr.lbl}</div><div class="th-btns">${tr.hasEye?`<button class="ico ${hd?'on':''}" title="Hide" data-th-eye="${tr.id}">${ICO.eye}</button>`:''}${tr.hasMute?`<button class="ico ${mt?'on':''}" title="Mute" data-th-mute="${tr.id}">${ICO.vol}</button>`:''}${['vo','bgm','sfx'].includes(tr.fam)?`<button class="th-sbtn ${isSolo(tr.id)?'on':''}" title="Solo" data-th-solo="${tr.id}">S</button>`:''}<button class="ico ${lk?'on':''}" title="Lock" data-th-lock="${tr.id}">${ICO.lock}</button>${tr.idx>0?`<button class="th-sbtn" title="Delete track" style="color:#f87171" data-th-del="${tr.fam}:${tr.idx}">&times;</button>`:''}</div></div>`;
  }).join('');
  heads.querySelectorAll('[data-th-lock]').forEach(b=>b.onclick=()=>{const k=b.dataset.thLock;state.tracks.locks[k]=!state.tracks.locks[k];renderTimeline();});
  heads.querySelectorAll('[data-th-eye]').forEach(b=>b.onclick=()=>{const k=b.dataset.thEye;state.tracks.hides[k]=!state.tracks.hides[k];renderTimeline();reqRender();});
  heads.querySelectorAll('[data-th-mute]').forEach(b=>b.onclick=()=>{const k=b.dataset.thMute;state.tracks.mutes[k]=!state.tracks.mutes[k];applyGains(currentT);renderTimeline();});
  heads.querySelectorAll('[data-th-solo]').forEach(b=>b.onclick=()=>{const k=b.dataset.thSolo;state.tracks.solos=state.tracks.solos||{};state.tracks.solos[k]=!state.tracks.solos[k];if(playing)startAudioAt(currentT);renderTimeline();});
  heads.querySelectorAll('[data-th-del]').forEach(b=>b.onclick=()=>{const [fm,ix]=b.dataset.thDel.split(':');deleteTrack(fm,+ix);});
  bindTrackHeaderDrag(heads);
  const ruler=$('tlRuler');ruler.innerHTML='';if(typeof renderIORegion==='function')renderIORegion(ruler,viewS,pxS);const step=pxS>=120?.5:pxS>=52?1:pxS>=24?2:5;
  for(let x=0;x<=dur+.01;x+=step){const d=document.createElement('div');d.className='tk';d.style.left=(x*pxS)+'px';d.textContent=(Number.isInteger(x)?x:x.toFixed(1))+'s';ruler.appendChild(d);}
  state.markers.forEach(mk=>{const m=document.createElement('div');m.className='tl-mk';m.style.left=((mk.t-viewS)*pxS)+'px';m.style.background=mk.color||'#FFD400';m.title=`${mk.label||'Marker'} (${mk.t.toFixed(2)}s)`;m.onclick=e=>{e.stopPropagation();goTo(mk.t);};m.oncontextmenu=e=>{e.preventDefault();pushUndo();state.markers=state.markers.filter(x=>x.id!==mk.id);renderTimeline();};ruler.appendChild(m);});

  const lanesWrap=$('tlLanes');lanesWrap.innerHTML='';const laneMap={};
  trackDefs.forEach(tr=>{const l=document.createElement('div');l.className='tl-lane'+(isLocked(tr.id)?' locked':'');l.dataset.lane=tr.id;l.dataset.fam=tr.fam;l.dataset.idx=tr.idx;if(_flashTrack&&_flashTrack.fam===tr.fam&&_flashTrack.idx===tr.idx)l.classList.add('trk-flash');lanesWrap.appendChild(l);laneMap[tr.id]=l;});
  const dw=(m,cS,cE,col)=>m?.peaks?.length?`<canvas class="tl-wave" data-wf="${m.id}" data-in="${cS}" data-out="${cE}" data-col="${col}" width="${Math.min(1400,Math.max(60,Math.round((cE-cS)*pxS)))}" height="38"></canvas>`:'';

  const makeClip=(lane,cls,kind,id,shId,label,s,e,pt,cfg={})=>{
    if(!lane||e<=viewS||s>=viewE)return null;
    const cs=Math.max(viewS,s),ce=pt?cs:Math.min(viewE,e),el=document.createElement('div');
    const isSel=(sel.kind===kind&&sel.id===id)||(sel.extraIds||[]).includes(id);
    const vFam=cfg.fam||null;
    el.className=`tl-item ${cls} ${isSel?'sel':''} ${cfg.grp?'grp':''} ${cfg.disabled?'off':''} ${toolMode==='blade'?'blade':''}`;
    el.dataset.kind=kind;el.dataset.id=id;el.dataset.shid=shId||'';if(cfg.title)el.title=cfg.title;
    const _tc=getClipTagCol(kind,id,shId);if(_tc)el.style.borderLeft='4px solid '+_tc;
    el.style.left=((cs-viewS)*pxS)+'px';el.style.width=(pt?Math.max(48,pxS*.72):Math.max(16,(ce-cs)*pxS))+'px';
    el.innerHTML=`${cfg.bgHtml||''}${!pt?'<div class="tl-hL"></div>':''}${cfg.fadeIn?'<div class="tl-fadeL"></div>':''}${cfg.fadeOut?'<div class="tl-fadeR"></div>':''}<div style="position:relative;z-index:2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;pointer-events:none">${label}</div>${(cfg.kfs||[]).map((k,ki)=>`<div class="tl-kf" data-kfi="${ki}" title="${esc(k.prop)}: ${k.v} @ ${(+k.t||0).toFixed(2)}s (drag or right-click del)" style="left:${clamp(k.t/Math.max(.05,e-s))*100}%"></div>`).join('')}${!pt?'<div class="tl-hR"></div>':''}`;
    el.onpointerdown=ev=>{
      ev.stopPropagation();
      if(toolMode==='blade'){const rc=$('tlRuler').getBoundingClientRect();currentT=clamp(viewS+(ev.clientX-rc.left)/pxS,0,state.dur);selectItem(kind,id,shId,false);splitAtPlayhead();return;}
      const edge=ev.target.classList.contains('tl-hL')?'L':ev.target.classList.contains('tl-hR')?'R':'M';
      if(shId)activeShotId=shId;
      const _inMulti=Boolean((sel.extraIds||[]).length&&(id===sel.id||(sel.extraIds||[]).includes(id)));
      if(!_inMulti||ev.shiftKey){selectItem(kind,id,shId,ev.shiftKey);if(!ev.shiftKey)$('tlLanes').querySelectorAll('.tl-item.sel,.tr-bow.sel').forEach(x=>x.classList.remove('sel'));}
      el.classList.add('sel');
      const x0=ev.clientX,y0=ev.clientY;let moved=false,finalT=s,finalE=e,snapPts=null,lastX=x0,lastMs=performance.now(),vel=0,tgtLane=null,newEdge=null;
      const mv=me=>{
        const rawDt=(me.clientX-x0)/pxS,rawDy=me.clientY-y0;
        if(!moved&&Math.abs(me.clientX-x0)<3&&Math.abs(rawDy)<6)return;
        if(!moved){pushUndo('Move '+kind);moved=true;snapPts=buildSnapPts(id);lastX=me.clientX;lastMs=performance.now();vel=0;}
        const now=performance.now(),dtMs=now-lastMs,instV=dtMs>40?0:Math.abs(me.clientX-lastX)/Math.max(1,dtMs);
        vel=instV<vel?vel*.35+instV*.65:vel*.6+instV*.4;lastX=me.clientX;lastMs=now;
        const slowEnough=vel<=0.32;
        let dt=rawDt,snappedAt=null,dy=0;
        if(edge==='M'){
          const sl=snapTime(s+rawDt,pxS,snapPts,slowEnough),sr=snapTime(e+rawDt,pxS,snapPts,slowEnough);
          if(sl.snapped&&sr.snapped){if(Math.abs(sl.t-(s+rawDt))<=Math.abs(sr.t-(e+rawDt))){dt=sl.t-s;snappedAt=sl.t;}else{dt=sr.t-e;snappedAt=sr.t;}}
          else if(sl.snapped){dt=sl.t-s;snappedAt=sl.t;}else if(sr.snapped){dt=sr.t-e;snappedAt=sr.t;}
          tgtLane=null;newEdge=null;
          lanesWrap.querySelectorAll('.tl-lane.drag-tgt').forEach(x=>x.classList.remove('drag-tgt'));
          if(vFam){
            dy=rawDy;
            const famLanes=[...lanesWrap.querySelectorAll(`.tl-lane[data-fam="${vFam}"]`)];
            const hit=famLanes.find(l=>{const rr=l.getBoundingClientRect();return me.clientY>=rr.top&&me.clientY<=rr.bottom;});
            if(hit){hit.classList.add('drag-tgt');tgtLane=+hit.dataset.idx;}
            else if(famLanes.length){
              const rTop=famLanes[0].getBoundingClientRect(),rBot=famLanes[famLanes.length-1].getBoundingClientRect();
              if(vFam==='vfx'&&me.clientY<rTop.top-6){newEdge='top';showNewTrkBar(rTop,'top','+ Release for New VFX Track');}else if(vFam!=='vfx'&&me.clientY>rBot.bottom+6){newEdge='bot';showNewTrkBar(rBot,'bot','+ Release for New '+vFam.toUpperCase()+' Track');}else hideNewTrkBar();/*
              */
            }
          }
          el.style.zIndex=25;el.style.transform=`translate(${dt*pxS}px,${dy}px)`;finalT=Math.max(0,s+dt);finalE=finalT+(e-s);
        }else if(edge==='L'){
          const sl=snapTime(s+rawDt,pxS,snapPts,slowEnough);dt=sl.snapped?sl.t-s:rawDt;if(sl.snapped)snappedAt=sl.t;
          finalT=clamp(s+dt,0,e-.15);el.style.transform=`translateX(${(finalT-s)*pxS}px)`;el.style.width=Math.max(12,(e-finalT)*pxS)+'px';
        }else{
          const sr=snapTime(e+rawDt,pxS,snapPts,slowEnough);dt=sr.snapped?sr.t-e:rawDt;if(sr.snapped)snappedAt=sr.t;
          finalE=clamp(e+dt,s+.15,state.dur+30);el.style.width=Math.max(12,(finalE-s)*pxS)+'px';
        }
        showSnapLine(snappedAt);
        showTLTip(me.clientX,me.clientY,edge==='M'?finalT:edge==='L'?finalT:s,edge==='M'?finalE:edge==='L'?e:finalE);
      };
      const up=me=>{
        window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);
        showSnapLine(null);hideNewTrkBar();hideTLTip();el.style.transform='';el.style.zIndex='';
        lanesWrap.querySelectorAll('.tl-lane.drag-tgt').forEach(x=>x.classList.remove('drag-tgt'));
        if(moved&&cfg.onDrop){
          let dropLane=tgtLane;
          if(newEdge&&vFam){
            if(vFam==='vfx'){const n=getAllVfxCount();state.tracks.vfxCount=n+1;dropLane=n;}
            else if(vFam==='fx'){const n=getAllFxCount();state.tracks.fxCount=n+1;dropLane=n;}
            else if(vFam==='sfx'){const n=getAllSfxCount();state.tracks.sfxCount=n+1;dropLane=n;}
            else if(vFam==='vo'){const n=getAllVoCount();state.tracks.voCount=n+1;dropLane=n;}
            else if(vFam==='bgm'){const n=getAllBgmCount();state.tracks.bgmCount=n+1;dropLane=n;}
          }
          cfg.onDrop(edge,finalT,finalE,s,e,me,dropLane);
          if(edge==='M'&&_inMulti&&(sel.extraRefs||[]).length)shiftSelectedExtras(finalT-s,id,cfg.grp||null);
          state.dur=Math.max(state.dur,...state.shots.map(x=>x.end));if(mainMagnet&&kind==='shot')rippleShots();
          scheduleSave();renderTimeline();renderInsp();reqRender();
        }else{if(_inMulti&&!ev.shiftKey){selectItem(kind,id,shId,false);renderTimeline();}renderInsp();}
      };
      window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);
    };
    if(cfg.kfs?.length)bindKFDrag(el,kind,id,shId,cfg.kfs,Math.max(.05,e-s));
    el.ondblclick=ev=>{ev.stopPropagation();onClipDblClick(kind,id,shId);};
    el.oncontextmenu=ev=>{ev.preventDefault();ev.stopPropagation();selectItem(kind,id,shId,false);renderTimeline();renderInsp();openClipMenu(ev.clientX,ev.clientY,kind,id,shId);};if(kind==='ov'||kind==='sub'||kind==='shot')bindClipDrop(el,kind,id,shId);lane.appendChild(el);return el;
  };

  (iso?[iso]:state.shots).forEach((sh,si)=>{
    const vr=getActVar(sh),vc=sh.active==='B'?'c-shotB':sh.active==='C'?'c-shotC':sh.active!=='A'?'c-shotD':'c-shotA';
    const m=vr.bg.assetId&&mediaPool[vr.bg.assetId];
    const strip=m?.kind==='image'?`<div class="tl-strip">${`<img src="${m.url}"/>`.repeat(Math.min(10,Math.max(1,Math.ceil(((sh.end-sh.start)*pxS)/60))))}</div>`:(m?.kind==='video'?getVidStripHtml(m,sh,vr,pxS):'');
    makeClip(laneMap.shot,vc,'shot',sh.id,sh.id,`<span style="background:rgba(0,0,0,.55);padding:1px 4px;border-radius:3px;margin-right:4px;font-size:.64rem">${sh.active}</span>${esc(sh.name)}${fxBadgeHtml(vr.bg.fxList)}`,sh.start,sh.end,false,{
      bgHtml:strip,disabled:sh.disabled,grp:sh.grp,kfs:vr.bg.kfs,
      onDrop:(ed,nt,ne,os,oe)=>{
        const dt=nt-os;
        if(ed==='M'){sh.start=+nt.toFixed(3);sh.end=+ne.toFixed(3);if(sh.grp&&Math.abs(dt)>.005)shiftGroup(sh.grp,dt,sh.id);if(linkageOn&&Math.abs(dt)>.005)state.cues.forEach(c=>{if(c.start>=os-.05&&c.end<=oe+.05){c.start=+Math.max(0,c.start+dt).toFixed(3);c.end=+Math.max(c.start+.1,c.end+dt).toFixed(3);if(c.words)c.words.forEach(w=>{w.s=+(w.s+dt).toFixed(3);w.e=+(w.e+dt).toFixed(3);});}});state.shots.sort((a,b)=>a.start-b.start);}
        else if(ed==='L'){const d=nt-os;sh.start=+nt.toFixed(3);Object.values(sh.variants).forEach(v=>{v.bg.trim=Math.max(0,(v.bg.trim||0)+d*(v.bg.speed||1));_v89ShiftTrackTime(v.bg,d);});}
        else sh.end=+ne.toFixed(3);
      }
    });
    if(!iso&&si>0){const lx=(sh.start-viewS)*pxS,fl=document.createElement('div');fl.className='shot-flag';fl.style.left=lx+'px';fl.textContent='S'+(si+1)+'['+sh.active+']';ruler.appendChild(fl);Object.values(laneMap).forEach(ln=>{const dv=document.createElement('div');dv.className='shot-div';dv.style.left=lx+'px';ln.appendChild(dv);});}
    if(!iso&&si>0&&Math.abs(sh.start-state.shots[si-1].end)<=.12){
      const bow=document.createElement('div'),hasTr=vr.bg.trans&&vr.bg.trans!=='cut';
      const td=vr.bg.transDur??.28;
      const missTsfx=Boolean(vr.bg.transSfx&&!isSlotLinked(vr.bg.transSfx));bow.className='tr-bar '+(hasTr?'':'empty ')+(missTsfx?'missing-tsfx ':'')+(sel.kind==='trans'&&sel.id===sh.id?'sel':'');
      bow.style.left=((sh.start-viewS)*pxS)+'px';
      if(hasTr)bow.style.width=Math.max(30,Math.round(td*pxS))+'px';
      bow.title=(hasTr?'Transition: '+vr.bg.trans+' ('+td.toFixed(2)+'s) - drag edges to resize, Del to remove':'Drop a transition here')+(missTsfx?' | MISSING SFX: '+vr.bg.transSfx:'');
      bow.innerHTML=hasTr?'<div class="tr-hl"></div><span>&#x29D6;</span><div class="tr-hr"></div>':'&#x29D6;';
      bow.onpointerdown=ev=>{
        ev.stopPropagation();
        const isL=ev.target.classList.contains('tr-hl'),isR=ev.target.classList.contains('tr-hr');
        activeShotId=sh.id;selectItem('trans',sh.id,sh.id,false);renderInsp();
        if(!isL&&!isR){renderTimeline();return;}
        pushUndo();const x0=ev.clientX,d0=vr.bg.transDur??.28;
        const mv=me=>{const dx=(me.clientX-x0)*(isR?2:-2)/Math.max(10,pxS);const _mTd=Math.min(1.5,sh.end-sh.start,si>0?state.shots[si-1].end-state.shots[si-1].start:1.5);vr.bg.transDur=+clamp(d0+dx,.05,Math.max(.05,_mTd)).toFixed(2);bow.style.width=Math.max(30,Math.round(vr.bg.transDur*pxS))+'px';reqRender(true);};
        const up=()=>{window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);scheduleSave();renderTimeline();renderInsp();reqRender();};
        window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);
      };
      bow.ondragover=e=>{e.preventDefault();e.stopPropagation();bow.classList.add('over');};
      bow.ondragleave=()=>bow.classList.remove('over');
      bow.ondrop=e=>{e.preventDefault();e.stopPropagation();bow.classList.remove('over');const tx=e.dataTransfer?.getData('text/plain')||'';if(tx.startsWith('tr:')){pushUndo();vr.bg.trans=tx.slice(3);activeShotId=sh.id;selectItem('trans',sh.id,sh.id,false);renderTimeline();renderInsp();reqRender();setStatus('Transition: '+vr.bg.trans);}};
      laneMap.shot.appendChild(bow);
    }
    vr.overlays.forEach(o=>{
      makeClip(laneMap['vfx_'+(o.lane||0)]||laneMap.vfx_0,'c-vfx','ov',o.id,sh.id,(o.inTrans&&o.inTrans!=='cut'?'<span style="color:var(--gold);margin-right:3px" title="In: '+esc(o.inTrans)+'">&#x25B8;</span>':'')+esc(o.name)+(o.outTrans&&o.outTrans!=='cut'?'<span style="color:var(--gold);margin-left:3px" title="Out: '+esc(o.outTrans)+'">&#x25C2;</span>':'')+fxBadgeHtml(o.fxList),sh.start+o.off,Math.min(sh.end,sh.start+o.off+Math.min(o.dur??99,sh.end-(sh.start+o.off))),false,{
        fam:'vfx',disabled:o.disabled||!o.visible,grp:o.grp,kfs:o.kfs,
        onDrop:(ed,nt,ne,os,oe,me,dropLane)=>{
          if(dropLane!==null&&dropLane!==undefined)o.lane=dropLane;
          if(ed==='M'){const _gd=nt-os;if(o.grp&&Math.abs(_gd)>.005)shiftGroup(o.grp,_gd,o.id);const dst=state.shots.find(x=>nt>=x.start&&nt<x.end)||sh;if(dst.id!==sh.id){vr.overlays=vr.overlays.filter(x=>x.id!==o.id);o.off=+Math.max(0,nt-dst.start).toFixed(3);getActVar(dst).overlays.push(o);activeShotId=dst.id;sel.shId=dst.id;}else o.off=+Math.max(0,nt-sh.start).toFixed(3);}
          else if(ed==='L'){const ns=Math.max(0,nt);o.dur=+Math.max(.1,(sh.start+o.off+Math.min(o.dur,sh.end-sh.start))-ns).toFixed(3);o.off=+Math.max(0,ns-sh.start).toFixed(3);}
          else o.dur=+Math.max(.1,ne-(sh.start+o.off)).toFixed(3);
        }
      });
    });
    (vr.vfx||[]).forEach(vx=>{
      const v0=sh.start+(vx.off||0),v1=Math.min(sh.end,v0+Math.max(.08,vx.dur||.45));
      makeClip(laneMap['fx_'+(vx.lane||0)]||laneMap.fx_0,'c-camfx','fx',vx.id,sh.id,'FX: '+esc(vx.name||vx.type),v0,v1,false,{
        fam:'fx',disabled:vx.disabled,
        onDrop:(ed,nt,ne,os,oe,me,dropLane)=>{
          if(dropLane!==null&&dropLane!==undefined)vx.lane=dropLane;
          if(ed==='M'){const dst=state.shots.find(x=>nt>=x.start&&nt<x.end)||sh;if(dst.id!==sh.id){vr.vfx=vr.vfx.filter(x=>x.id!==vx.id);vx.off=+Math.max(0,nt-dst.start).toFixed(3);getActVar(dst).vfx.push(vx);activeShotId=dst.id;sel.shId=dst.id;}else vx.off=+Math.max(0,nt-sh.start).toFixed(3);}
          else if(ed==='L'){vx.dur=+Math.max(.05,v1-Math.max(0,nt)).toFixed(3);vx.off=+Math.max(0,nt-sh.start).toFixed(3);}
          else vx.dur=+Math.max(.05,ne-v0).toFixed(3);
        }
      });
    });
    vr.sfx.forEach(sx=>{
      const sD=getSfxDur(sx),s0=sh.start+(sx.off||0),s1=Math.min(state.dur,s0+sD);
      const sm=sx.source==='custom'&&sx.assetId?mediaPool[sx.assetId]:null;
      const slW=sx.source==='builtin'&&typeof getSlotWaveHtml==='function'?getSlotWaveHtml(sx.kind,sx.inT||0,sD,pxS):'';const wHtml=sm?.peaks?.length?dw(sm,sx.inT||0,(sx.inT||0)+sD,'#fda4af'):slW;const _missSfx=!isSfxReady(sx);
      makeClip(laneMap['sfx_'+(sx.lane||0)]||laneMap.sfx_0,'c-sfx'+(_missSfx?' missing-sfx':''),'sfx',sx.id,sh.id,esc(sx.name)+(_missSfx?'<span class="sfx-miss-tag">[NO FILE]</span>':''),s0,Math.max(s0+.06,s1),false,{
        fam:'sfx',bgHtml:wHtml,fadeIn:sx.fadeIn>0,fadeOut:sx.fadeOut>0,disabled:sx.disabled,title:_missSfx?'MISSING SFX: '+(sx.name||sx.kind)+' ('+(sx.source==='custom'?'unlinked audio file':'empty tag: '+(sx.kind||'pop'))+') - Pick SFX Folder or click to replace':'',
        onDrop:(ed,nt,ne,os,oe,me,dropLane)=>{
          if(dropLane!==null&&dropLane!==undefined)sx.lane=dropLane;
          if(ed==='M'){const dst=state.shots.find(x=>nt>=x.start&&nt<x.end)||sh;if(dst.id!==sh.id){vr.sfx=vr.sfx.filter(x=>x.id!==sx.id);sx.off=+Math.max(0,nt-dst.start).toFixed(3);getActVar(dst).sfx.push(sx);activeShotId=dst.id;sel.shId=dst.id;}else sx.off=+Math.max(0,nt-sh.start).toFixed(3);}
          else if(ed==='L'){const d=nt-os;sx.off=+Math.max(0,(sx.off||0)+d).toFixed(3);sx.inT=+Math.max(0,(sx.inT||0)+d).toFixed(3);sx.dur=+Math.max(.06,sD-d).toFixed(3);}
          else sx.dur=+Math.max(.06,ne-s0).toFixed(3);
        }
      });
    });
  });

  state.cues.forEach(c=>makeClip(laneMap.sub,'c-sub','sub',c.id,null,`${c.inTrans&&c.inTrans!=='cut'?'<span style="color:var(--gold);margin-right:3px">&#x25B8;</span>':''}${esc(c.text)}${c.words?.length?' [W]':''}${c.outTrans&&c.outTrans!=='cut'?'<span style="color:var(--gold);margin-left:3px">&#x25C2;</span>':''}${fxBadgeHtml(c.fxList)}`,c.start,c.end,false,{
    disabled:c.disabled,grp:c.grp,
    onDrop:(ed,nt,ne,os,oe,me)=>{const ci=state.cues.indexOf(c);if(ed==='M'){const d=nt-os;c.start=+nt.toFixed(3);c.end=+ne.toFixed(3);if(c.grp&&Math.abs(d)>.005)shiftGroup(c.grp,d,c.id);if(c.words)c.words.forEach(w=>{w.s=+(w.s+d).toFixed(3);w.e=+(w.e+d).toFixed(3);});}else if(ed==='L'){if(me?.shiftKey&&ci>0&&Math.abs(state.cues[ci-1].end-os)<.25)state.cues[ci-1].end=+Math.max(state.cues[ci-1].start+.1,nt).toFixed(3);c.start=+nt.toFixed(3);}else{if(me?.shiftKey&&ci>=0&&ci<state.cues.length-1&&Math.abs(state.cues[ci+1].start-oe)<.25)state.cues[ci+1].start=+Math.min(state.cues[ci+1].end-.1,ne).toFixed(3);c.end=+ne.toFixed(3);}state.cues.sort((a,b)=>a.start-b.start);state.subCfg.rawSrt=cuesToWordSRT(state.cues);}
  }));
  getVoClips().forEach(c=>{const m=mediaPool[c.assetId];makeClip(laneMap['vo_'+(c.lane||0)]||laneMap.vo_0,'c-vo','vo',c.id,null,'VO: '+esc(c.name||m?.name||''),c.start,c.start+c.dur,false,{fam:'vo',bgHtml:dw(m,c.inT,c.inT+c.dur,'#63b3ed'),fadeIn:c.fadeIn>0,fadeOut:c.fadeOut>0,disabled:c.disabled,grp:c.grp,onDrop:(ed,nt,ne,os,oe,me,dropLane)=>{materializeVoClips();const t=state.audioCfg.voClips.find(x=>x.id===c.id)||state.audioCfg.voClips[0];if(!t)return;if(dropLane!==null&&dropLane!==undefined)t.lane=dropLane;if(ed==='M')t.start=+Math.max(0,nt).toFixed(3);else if(ed==='L'){const d=nt-os;t.start=+Math.max(0,nt).toFixed(3);t.inT=+Math.max(0,t.inT+d).toFixed(3);t.dur=+Math.max(.1,t.dur-d).toFixed(3);}else t.dur=+Math.max(.1,ne-t.start).toFixed(3);state.dur=Math.max(state.dur,t.start+t.dur);}});});
  getBgmClips().forEach(c=>{const m=mediaPool[c.assetId];makeClip(laneMap['bgm_'+(c.lane||0)]||laneMap.bgm_0,'c-bgm','bgm',c.id,null,'BGM: '+esc(c.name||m?.name||''),c.start,c.start+c.dur,false,{fam:'bgm',bgHtml:dw(m,c.inT,c.inT+c.dur,'#4ade80'),fadeIn:c.fadeIn>0,fadeOut:c.fadeOut>0,disabled:c.disabled,grp:c.grp,onDrop:(ed,nt,ne,os,oe,me,dropLane)=>{materializeBgmClips();const t=state.audioCfg.bgmClips.find(x=>x.id===c.id)||state.audioCfg.bgmClips[0];if(!t)return;if(dropLane!==null&&dropLane!==undefined)t.lane=dropLane;if(ed==='M')t.start=+Math.max(0,nt).toFixed(3);else if(ed==='L'){const d=nt-os;t.start=+Math.max(0,nt).toFixed(3);t.inT=+Math.max(0,t.inT+d).toFixed(3);t.dur=+Math.max(.1,t.dur-d).toFixed(3);}else t.dur=+Math.max(.1,ne-t.start).toFixed(3);}});});
  renderSilencesInteractive(laneMap,viewS,viewE,pxS);

  lanesWrap.querySelectorAll('canvas[data-wslot]').forEach(wc=>{const pk=typeof getSlotPeaks==='function'?getSlotPeaks(wc.dataset.wslot):null;if(!pk?.peaks?.length)return;const gx=wc.getContext('2d'),td=Math.max(.05,pk.dur||1),i0=+wc.dataset.in,i1=+wc.dataset.out;gx.fillStyle='#fda4af';for(let x=0;x<wc.width;x+=2){const tm=i0+((i1-i0)*x)/wc.width,idx=clamp(Math.floor((tm/td)*pk.peaks.length),0,pk.peaks.length-1),h=Math.max(2,pk.peaks[idx]*wc.height*.9);gx.fillRect(x,(wc.height-h)/2,1.5,h);}});
  lanesWrap.querySelectorAll('canvas[data-wf]').forEach(wc=>{const m=mediaPool[wc.dataset.wf];if(!m?.peaks?.length)return;const gx=wc.getContext('2d'),td=Math.max(.1,m.dur||1),i0=+wc.dataset.in,i1=+wc.dataset.out;gx.fillStyle=wc.dataset.col;for(let x=0;x<wc.width;x+=2){const tm=i0+((i1-i0)*x)/wc.width,idx=clamp(Math.floor(((tm%td)/td)*m.peaks.length),0,m.peaks.length-1),h=Math.max(2,m.peaks[idx]*wc.height*.9);gx.fillRect(x,(wc.height-h)/2,1.5,h);}});
  lanesWrap.querySelectorAll('.tl-lane').forEach(ln=>{
    ln.onclick=e=>{if(_mqJustDid){_mqJustDid=false;return;}if(e.target===ln){const rc=$('tlRuler').getBoundingClientRect(),raw=clamp(viewS+(e.clientX-rc.left)/pxS,viewS,viewE),sn=snapTime(raw,pxS,buildSnapPts(null,false),!e.ctrlKey);currentT=sn.t;firedSfx={};sel={kind:'none',id:null,shId:null,extraIds:[],extraRefs:[]};if(playing)runPlay({startT:currentT,endT:getScopeRange().e,allowSFX:true});renderTimeline();renderInsp();reqRender();}};
    ln.ondragover=e=>e.preventDefault();
    ln.ondrop=async e=>{
      e.preventDefault();const rc=$('tlRuler').getBoundingClientRect(),atT=Math.max(0,viewS+(e.clientX-rc.left)/pxS),dt=e.dataTransfer;
      const fam=ln.dataset.fam,lIdx=+ln.dataset.idx||0;
      if(dt?.files?.length){const hf=Array.from(dt.files).find(f=>/\.html?$/i.test(f.name));if(hf){await importShotHTMLFile(hf,null);return;}await addFiles(dt.files);return;}
      const tx=dt?.getData('text/plain')||'';
      if(tx.startsWith('th:'))return;
      if(tx.startsWith('ov:'))addOvAt(tx.slice(3),atT,fam==='vfx'?lIdx:0);
      else if(tx.startsWith('sfxitem:'))await sfxDropAt(tx.slice(8),atT,fam==='sfx'?lIdx:0);
      else if(tx.startsWith('sfx:'))addSfxAt(tx.slice(4),atT,fam==='sfx'?lIdx:0);
      else if(tx.startsWith('fx:'))addVfxAt(tx.slice(3),atT,fam==='fx'?lIdx:0);
      else if(tx.startsWith('as:')){
        const m=mediaPool[tx.slice(3)];if(!m)return;
        if(m.kind==='audio')assignAudioAt(m.id,fam==='bgm'?'bgm':'vo',atT,lIdx);
        else if(fam==='vfx'){
          const sh=state.shots.find(s=>atT>=s.start&&atT<s.end)||getShot(activeShotId)||state.shots[0];if(!sh)return;
          pushUndo();const o=mkOv({type:'image',assetId:m.id,name:m.name,off:+Math.max(0,atT-sh.start).toFixed(2),dur:Math.min(3,Math.max(.5,sh.end-Math.max(sh.start,atT))),w:68,y:42,sub:'card',lane:lIdx});
          getActVar(sh).overlays.push(o);activeShotId=sh.id;selectItem('ov',o.id,sh.id,false);refreshAll();setStatus('Added image on VFX '+(lIdx+1));
        }else{const sh=state.shots.find(s=>atT>=s.start&&atT<s.end)||getShot(activeShotId);if(sh)assignShotMedia(sh.id,m.id);}
      }
    };
  });
  drawBeatGuides(lanesWrap,viewS,viewE,pxS);
  bindTLMarquee(lanesWrap);
  updPlayhead(currentT);
}