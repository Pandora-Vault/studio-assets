function detectBeats(aid){
  const m=aid&&mediaPool[aid];if(!m?.buf){setStatus('Assign BGM first.');return;}
  pushUndo();const d=m.buf.getChannelData(0),sr=m.buf.sampleRate,w=Math.floor(sr*.05);let last=-1,cnt=0;
  for(let i=0;i<d.length;i+=w){let s=0;for(let j=i;j<i+w&&j<d.length;j++)s+=d[j]*d[j];const r=Math.sqrt(s/w),t=i/sr;if(r>.24&&t-last>.42){state.markers.push({id:uid('mk'),t:+t.toFixed(2),label:'Beat',color:'#00cae0'});last=t;cnt++;if(cnt>40)break;}}
  renderTimeline();setStatus(`Added ${cnt} beat markers!`);
}
async function extractVideoAudio(shId){
  const sh=getShot(shId)||getShot(activeShotId);if(!sh)return;
  const vr=getActVar(sh),m=vr.bg.assetId&&mediaPool[vr.bg.assetId];
  if(!m||m.kind!=='video'||!m.blob){setStatus('Select a shot with an uploaded video.');return;}
  try{
    ensureAC();const buf=await ac.decodeAudioData(await m.blob.arrayBuffer());
    const aid=uid('as'),peaks=computePeaks(buf);mediaPool[aid]={id:aid,name:m.name+' (Audio)',kind:'audio',url:m.url,buf,dur:buf.duration,peaks,blob:m.blob};
    pushUndo();materializeVoClips();
    state.audioCfg.voClips.push(mkAudClip({assetId:aid,name:m.name+' (Audio)',start:sh.start,inT:vr.bg.trim||0,dur:Math.min(buf.duration-(vr.bg.trim||0),sh.end-sh.start),vol:100,lane:1}));
    state.audioCfg.voAssetId=state.audioCfg.voAssetId||aid;vr.bg.vol=0;
    refreshAll();setStatus('Extracted audio onto timeline!');
  }catch(e){setStatus('Extract err: '+e.message);}
}
function normalizeLoudness(clip){
  const m=clip&&mediaPool[clip.assetId];if(!m?.buf){setStatus('Audio not decoded.');return;}
  const d=m.buf.getChannelData(0);let sum=0,n=0;for(let i=0;i<d.length;i+=8){sum+=d[i]*d[i];n++;}
  const rms=Math.sqrt(sum/Math.max(1,n));if(rms<.001)return;
  pushUndo();clip.vol=Math.round(clamp((.18/rms)*100,20,180));refreshInsp();setStatus(`Normalized to ${clip.vol}% (~-14 LUFS)`);
}

// MEDIA POOL & AUTO-MATCH
function autoMatch(silent=false){
  let n=0;const vis=Object.values(mediaPool).filter(m=>m.kind!=='audio');
  state.shots.forEach(s=>{const e=(s.expectedFile||'').trim().toLowerCase();if(!e)return;const base=e.replace(/\.[^.]+$/,''),m=vis.find(x=>x.name.toLowerCase()===e||x.name.toLowerCase().includes(base));if(m&&!getActVar(s).bg.assetId){if(state.syncMediaABC)Object.values(s.variants).forEach(v=>v.bg.assetId=m.id);else getActVar(s).bg.assetId=m.id;n++;}});
  if(!silent&&n)setStatus('Auto-linked '+n+' shot(s).');return n;
}
async function addFiles(files){
  let added=0;
  for(const f of files){
    const ext=(f.name.split('.').pop()||'').toLowerCase(),id=uid('as'),url=URL.createObjectURL(f);
    if(f.type.startsWith('image/')||['png','jpg','jpeg','webp','gif','bmp'].includes(ext)){
      const im=new Image();await new Promise(r=>{const t=setTimeout(r,3000);im.onload=im.onerror=()=>{clearTimeout(t);r();};im.src=url;});
      mediaPool[id]={id,name:f.name,kind:'image',url,el:im,dur:4,blob:f};if(typeof mkImgProxy==='function')mkImgProxy(mediaPool[id]);idbPut({id,name:f.name,kind:'image',blob:f,dur:4,peaks:[]});added++;
    }else if(f.type.startsWith('video/')||['mp4','webm','mov','m4v'].includes(ext)){
      const v=document.createElement('video');v.src=url;v.playsInline=true;v.preload='auto';v.muted=true;
      await new Promise(r=>{const t=setTimeout(r,4000);v.onloadedmetadata=v.onerror=()=>{clearTimeout(t);r();};});v.currentTime=.01;
      mediaPool[id]={id,name:f.name,kind:'video',url,el:v,dur:v.duration||5,blob:f};idbPut({id,name:f.name,kind:'video',blob:f,dur:v.duration||5,peaks:[]});added++;
    }else if(f.type.startsWith('audio/')||['mp3','wav','ogg','m4a','aac','flac'].includes(ext)){
      ensureAC();let buf=null,dur=0,peaks=[];try{buf=await ac.decodeAudioData(await f.arrayBuffer());dur=buf.duration;peaks=computePeaks(buf);}catch(er){setStatus('Audio err: '+er.message);}
      mediaPool[id]={id,name:f.name,kind:'audio',url,buf,dur,peaks,blob:f};idbPut({id,name:f.name,kind:'audio',blob:f,dur,peaks});added++;
    }
  }
  const n=autoMatch(true),rn=await relinkProjectSfx(true);renderLib();renderTimeline();renderInsp();reqRender();setStatus(`Imported ${added}${(n||rn)?' ('+(n?n+' shot':'')+(n&&rn?', ':'')+(rn?rn+' SFX':'')+' linked)':''}`);return added;
}
function delPoolItem(id){
  const m=mediaPool[id];if(!m)return;try{URL.revokeObjectURL(m.url);}catch{}delete mediaPool[id];idbDel(id);_vidThumbCache.delete(id);blurCache.forEach((_,k)=>{if(k.startsWith(id))blurCache.delete(k);});
  pruneRefs();renderLib();renderTimeline();reqRender();setStatus('Removed '+m.name);
}
// RENDERER (21 OVERLAYS, CROP, MASKS, KEYFRAMES, DUAL-BUFFER TRANSITIONS, PLUGIN GUARD)
function drawPlaceholder(c2,W,H,S,sh,opts){
  const g=c2.createLinearGradient(0,0,W,H);g.addColorStop(0,'#1b1b24');g.addColorStop(1,'#0b0b0f');c2.fillStyle=g;c2.fillRect(0,0,W,H);
  c2.strokeStyle='rgba(255,255,255,.04)';c2.lineWidth=Math.max(1,1.5*S);c2.beginPath();for(let x=0;x<W;x+=96*S){c2.moveTo(x,0);c2.lineTo(x,H);}for(let y=0;y<H;y+=96*S){c2.moveTo(0,y);c2.lineTo(W,y);}c2.stroke();
  if(opts.exporting&&state.exportPlaceholders){c2.save();c2.textAlign='center';c2.textBaseline='middle';c2.fillStyle='rgba(255,212,0,.6)';fitFont(c2,sh.name,W*.82,34*S,16*S,900,fontCSS('montserrat'));c2.fillText(sh.name,W/2,H*.2);c2.restore();}
}
function applyMaskClip(c2,W,H,mask){
  if(!mask||mask==='none')return;
  c2.beginPath();
  if(mask==='rounded')rrect(c2,W*.04,H*.04,W*.92,H*.92,Math.min(W,H)*.06);
  else if(mask==='circle')c2.arc(W/2,H/2,Math.min(W,H)*.42,0,Math.PI*2);
  else if(mask==='wipeL')c2.rect(0,0,W*.5,H);
  else if(mask==='wipeR')c2.rect(W*.5,0,W*.5,H);
  else return;
  c2.clip();
}
function renderShotFrame(c2,W,H,sh,vr,t,opts={}){
  if(sh.disabled||isHidden('shot')){c2.fillStyle='#0b0b10';c2.fillRect(0,0,W,H);return;}
  if(_rawMode&&!opts.exporting&&!opts.mini){const bg0=vr.bg||mkBG(),m0=bg0.assetId&&mediaPool[bg0.assetId];c2.fillStyle='#0b0b10';c2.fillRect(0,0,W,H);if(m0?.el)drawFitted(c2,m0.el,0,0,W,H,1,.5,.5,'contain',false);return;}
  const S=Math.min(W,H)/1080,dur=Math.max(.1,sh.end-sh.start),lt=clamp(t-sh.start,0,dur),p=lt/dur;
  const bg=vr.bg||mkBG(),asset=bg.assetId&&mediaPool[bg.assetId],el=asset?(opts.useVidClone?getVidCloneEl(asset):((!opts.exporting&&asset.prevEl)?asset.prevEl:asset.el)):null;
  if(!opts.mini&&asset?.kind==='video'&&el){
    const _rLT=(bg.ramp&&bg.ramp!=='flat')?(evalRampFrac(p,bg.ramp)*dur):lt;
    const tgt=clamp(_rLT*(bg.speed||1)+(bg.trim||0),0,Math.max(0,asset.dur-.05));
    if(playing&&!opts.exporting){el.playbackRate=clamp((bg.speed||1)*((bg.ramp&&bg.ramp!=='flat')?evalRampRate(p,bg.ramp):1),.25,3);if(typeof syncLiveVidAudio==='function')syncLiveVidAudio(el,asset,bg,lt,true);else{el.muted=(bg.vol||0)<=0||isMuted('shot');el.volume=clamp((bg.vol||0)/100);}if(el.paused)el.play().catch(()=>{});if(Math.abs(el.currentTime-tgt)>.28)el.currentTime=tgt;}
    else if(!playing&&Math.abs(el.currentTime-tgt)>.06)el.currentTime=tgt;
  }
  let sx=0,sy=0,fxRot=0,fxDs=1,blurV=0,flashA=0,flashC='#FFF',redVig=0,vigDark=0,vigCol='#E53935',bwOn=false,sepiaOn=false,invOn=false,fadeWash=0,lbAmt=0,zPunch=0,scanOn=false,crtOn=false,flickerA=0;
  let leakA=0,burnA=0,rgbP=0,chromaA=0,glitchB=0,speedL=0,warmG=0,coolG=0,oldFilmA=0,paperTexA=0,vhsA=0,spotA=0,spotX=50,spotY=44,dreamA=0,dimA=0,tintFxA=0,tintFxC='#A855F7',duoA=0,duoC='#38BDF8',pixA=0,strobeA=0,snowA=0,emberA=0;
  const _fxAll=(vr.vfx||[]).slice().sort((a,b)=>(a.lane||0)-(b.lane||0)).concat(bg.fxList||[]);if(!opts.exporting&&!opts.mini&&typeof _hoverFX!=='undefined'&&_hoverFX)_fxAll.push({id:'_hov',type:_hoverFX,off:-1,dur:99999,intensity:30,color:'#FFD400',lane:0,disabled:false,scope:'shot'});_fxAll.forEach(vx=>{
    if(vx.disabled||vx.scope==='frame'||isHidden('fx_'+(vx.lane||0))||lt<vx.off||lt>vx.off+vx.dur)return;
    const vp=clamp((lt-vx.off)/Math.max(.05,vx.dur)),iv=vx.intensity??22,env=Math.sin(vp*Math.PI);
    if(vx.type==='shake'&&!opts.mini){const k=iv*S*(1-vp);sx+=Math.sin(lt*73)*k;sy+=Math.cos(lt*89)*k;}
    else if(vx.type==='pendulum'&&!opts.mini){fxRot+=Math.sin(lt*2.6)*(iv*.28);}
    else if(vx.type==='hover'&&!opts.mini){sy+=Math.sin(lt*2.4)*iv*1.1*S;}
    else if(vx.type==='pulse'&&!opts.mini){fxDs*=(1+Math.sin(lt*6.2)*(iv*.0026));}
    else if(vx.type==='handheld'&&!opts.mini){sx+=(Math.sin(lt*1.9)+Math.sin(lt*4.3)*.4)*iv*.7*S;sy+=(Math.cos(lt*1.5)+Math.cos(lt*3.7)*.4)*iv*.6*S;fxRot+=Math.sin(lt*1.3)*(iv*.04);}
    else if(vx.type==='sway'&&!opts.mini){sx+=Math.sin(lt*1.1)*iv*1.4*S;fxRot+=Math.sin(lt*1.1)*(iv*.09);}
    else if(vx.type==='bounce_hit'&&!opts.mini){fxDs*=(1+(iv*.005)*Math.abs(Math.sin(vp*Math.PI*2.5))*(1-vp));sy-=Math.abs(Math.sin(vp*Math.PI*2))*iv*.8*S*(1-vp);}
    else if(vx.type==='spin_drift'&&!opts.mini){fxRot+=(vp*360*(iv/30));}
    else if(vx.type==='zoom_punch')zPunch+=(iv/100)*(1-easeOut(vp));
    else if(vx.type==='blur_snap')blurV+=iv*(1-easeOut(vp));
    else if(vx.type==='soft_blur')blurV+=Math.max(0,iv*.8*env);
    else if(vx.type==='flash'){flashA=Math.max(flashA,(iv/100)*(1-vp));flashC=vx.color||'#FFF';}
    else if(vx.type==='strobe'){if(Math.floor(lt*16)%2===0)strobeA=Math.max(strobeA,iv/100);}
    else if(vx.type==='invert_flash'){if(vp<.35)invOn=true;}
    else if(vx.type==='vignette')vigDark=Math.max(vigDark,iv/100);
    else if(vx.type==='red_vig'){redVig=Math.max(redVig,iv/100);vigCol=vx.color||'#E53935';}
    else if(vx.type==='bw')bwOn=true;
    else if(vx.type==='sepia')sepiaOn=true;
    else if(vx.type==='fade_wash')fadeWash=Math.max(fadeWash,iv/100);
    else if(vx.type==='letterbox')lbAmt=Math.max(lbAmt,(iv/100)*.4);
    else if(vx.type==='scanlines')scanOn=true;
    else if(vx.type==='crt_curve')crtOn=true;
    else if(vx.type==='flicker_8mm')flickerA=Math.max(flickerA,iv/100);
    else if(vx.type==='old_film')oldFilmA=Math.max(oldFilmA,iv/100);
    else if(vx.type==='paper_tex')paperTexA=Math.max(paperTexA,iv/100);
    else if(vx.type==='vhs_track')vhsA=Math.max(vhsA,iv/100);
    else if(vx.type==='spotlight'){spotA=Math.max(spotA,iv/100);spotX=vx.fx??50;spotY=vx.fy??44;}
    else if(vx.type==='dream_glow')dreamA=Math.max(dreamA,iv/100);
    else if(vx.type==='dim_bg')dimA=Math.max(dimA,iv/100);
    else if(vx.type==='color_tint'){tintFxA=Math.max(tintFxA,iv/100);tintFxC=vx.color||'#A855F7';}
    else if(vx.type==='duotone'){duoA=Math.max(duoA,iv/100);duoC=vx.color||'#38BDF8';}
    else if(vx.type==='chroma_split')chromaA=Math.max(chromaA,iv*(1-vp*.4));
    else if(vx.type==='rgb_pulse')rgbP=Math.max(rgbP,iv*(1-vp));
    else if(vx.type==='glitch_bars')glitchB=Math.max(glitchB,iv/100);
    else if(vx.type==='pixelate')pixA=Math.max(pixA,iv);
    else if(vx.type==='speed_lines')speedL=Math.max(speedL,(iv/100)*env);
    else if(vx.type==='warm_grade')warmG=Math.max(warmG,iv/100);
    else if(vx.type==='cool_grade')coolG=Math.max(coolG,iv/100);
    else if(vx.type==='light_leak')leakA=Math.max(leakA,(iv/100)*env);
    else if(vx.type==='film_burn')burnA=Math.max(burnA,(iv/100)*env);
    else if(vx.type==='snow_dust')snowA=Math.max(snowA,iv/100);
    else if(vx.type==='embers')emberA=Math.max(emberA,iv/100);
  });
  const mBG=(opts.mini||!bg.motion||bg.motion==='none')?{dx:0,dy:0,ds:1,drot:0}:calcMotion(bg.motion,bg.mAmt,bg.mSpd,lt,S);
  const kPanX=evalKF(bg.panX||0,bg.kfs,'panX',lt),kPanY=evalKF(bg.panY||0,bg.kfs,'panY',lt);
  const kZoom=evalKF(bg.zoom||1,bg.kfs,'zoom',lt),kBlur=evalKF(bg.blur||0,bg.kfs,'blur',lt);
  const kOp=clamp(evalKF(bg.opacity??100,bg.kfs,'opacity',lt)/100);
  const flt=[];if((bg.bri??100)!==100)flt.push(`brightness(${bg.bri}%)`);if((bg.sat??100)!==100||bwOn)flt.push(`saturate(${bwOn?0:(bg.sat??100)}%)`);
  if((bg.con??100)!==100)flt.push(`contrast(${bg.con}%)`);if(sepiaOn)flt.push('sepia(85%)');if(invOn)flt.push('invert(100%)');if(fadeWash>.01)flt.push(`contrast(${Math.round(100-fadeWash*35)}%) brightness(${Math.round(100+fadeWash*18)}%)`);const bt=kBlur+blurV;if(bt>.5&&!opts.mini&&!scrubRes)flt.push(`blur(${bt.toFixed(1)}px)`);
  const _inCrop=!opts.exporting&&!opts.mini&&!playing&&_cropMode&&sel.kind==='shot'&&sel.id===sh.id;
  const cropObj=_inCrop?null:{t:bg.cropT,r:bg.cropR,b:bg.cropB,l:bg.cropL};

  c2.save();c2.fillStyle='#0B0B10';c2.fillRect(0,0,W,H);if(opts.softBgBlur&&el){const _sb=getBlurredCardBG(asset,el,bg.bri);if(_sb)c2.drawImage(_sb,0,0,W,H);else if(!opts.mini&&!scrubRes){c2.save();if(typeof c2.filter==='string')c2.filter='blur(18px) brightness(0.45)';drawFitted(c2,el,0,0,W,H,1.18,.5,.5,'cover',bg.flipX);c2.restore();}}c2.globalAlpha=kOp;
  c2.translate(sx,sy);if(fxRot||fxDs!==1){c2.translate(W/2,H/2);if(fxRot)c2.rotate(fxRot*Math.PI/180);if(fxDs!==1)c2.scale(fxDs,fxDs);c2.translate(-W/2,-H/2);}if(bg.blend&&bg.blend!=='normal')c2.globalCompositeOperation=bg.blend;
  applyMaskClip(c2,W,H,bg.mask);
  const zoom=kZoom*(1+p*(bg.ken||0)+zPunch)*(bg.mode==='bleed'?mBG.ds:1),fx=(bg.fx??50)/100,fy=(bg.fy??45)/100;
  if(bg.mode==='card'){
    const cachedBlur=el?getBlurredCardBG(asset,el,bg.bri):null;
    if(cachedBlur)c2.drawImage(cachedBlur,0,0,W,H);
    else if(el){if(!opts.mini&&!scrubRes&&typeof c2.filter==='string')c2.filter=`blur(20px) brightness(${.4*((bg.bri??100)/100)})`;drawFitted(c2,el,0,0,W,H,1.18,.5,.5,'cover',bg.flipX);c2.filter='none';}
    else drawPlaceholder(c2,W,H,S,sh,{mini:true});
    const cw=W*((bg.cardW||88)/100),_fw=el?(el.videoWidth||el.naturalWidth||16):16,_fh=el?(el.videoHeight||el.naturalHeight||9):9;
    const _cl=_inCrop?0:clamp((bg.cropL||0)/100,0,.92),_cr=_inCrop?0:clamp((bg.cropR||0)/100,0,Math.max(0,.96-_cl));
    const _ct=_inCrop?0:clamp((bg.cropT||0)/100,0,.92),_cb=_inCrop?0:clamp((bg.cropB||0)/100,0,Math.max(0,.96-_ct));
    const nw=Math.max(1,_fw*(1-_cl-_cr)),nh=Math.max(1,_fh*(1-_ct-_cb));
    const ch=bg.cardH?H*(bg.cardH/100):Math.min(H*.56,cw*(nh/nw)),cx=W/2+kPanX*S+mBG.dx,cy=H*((bg.cardY??37)/100)+kPanY*S+mBG.dy;
    c2.save();c2.translate(cx,cy);if((bg.cardRot||0)+mBG.drot)c2.rotate(((bg.cardRot||0)+mBG.drot)*Math.PI/180);if(mBG.ds!==1)c2.scale(mBG.ds,mBG.ds);
    c2.shadowColor='rgba(0,0,0,.65)';c2.shadowBlur=38*S;c2.shadowOffsetY=16*S;
    rrect(c2,-cw/2-9*S,-ch/2-9*S,cw+18*S,ch+18*S,22*S);c2.fillStyle='#F5F2EA';c2.fill();c2.shadowBlur=0;c2.shadowOffsetY=0;
    rrect(c2,-cw/2,-ch/2,cw,ch,14*S);c2.clip();
    if(el){if(flt.length&&typeof c2.filter==='string')c2.filter=flt.join(' ');drawFitted(c2,el,-cw/2,-ch/2,cw,ch,zoom,fx,fy,bg.fit||'cover',bg.flipX,cropObj);c2.filter='none';}
    else{c2.fillStyle='#191924';c2.fillRect(-cw/2,-ch/2,cw,ch);}
    c2.restore();if(opts.hits)hitBoxes.push({kind:'shot',id:sh.id,x:cx-cw/2,y:cy-ch/2,w:cw,h:ch,label:'Shot: '+sh.name});
  }else{
    if(el){c2.save();if(mBG.drot){c2.translate(W/2,H/2);c2.rotate(mBG.drot*Math.PI/180);c2.translate(-W/2,-H/2);}if(flt.length&&typeof c2.filter==='string')c2.filter=flt.join(' ');drawFitted(c2,el,kPanX*S+mBG.dx,kPanY*S+mBG.dy,W,H,zoom,fx,fy,bg.fit||'cover',bg.flipX,cropObj);c2.filter='none';c2.restore();}
    else drawPlaceholder(c2,W,H,S,sh,opts);
    if(opts.hits)hitBoxes.push({kind:'shot',id:sh.id,x:0,y:0,w:W,h:H,label:'Shot: '+sh.name});
  }
  if(bg.mask&&bg.mask!=='none'&&(bg.feather||0)>0)drawShotFeatherMask(c2,W,H,S,bg.mask,bg.feather);
  c2.globalCompositeOperation='source-over';c2.globalAlpha=1;
  if((bg.tintAmt||0)>0){c2.save();c2.globalAlpha=bg.tintAmt/100;c2.fillStyle=bg.tint||'#000';c2.fillRect(0,0,W,H);c2.restore();}
  const va=(bg.vig??36)/100;if(va>.01){const sg=c2.createLinearGradient(0,0,0,H);sg.addColorStop(0,`rgba(0,0,0,${va*.8})`);sg.addColorStop(.32,`rgba(0,0,0,${va*.15})`);sg.addColorStop(.72,`rgba(0,0,0,${va*.52})`);sg.addColorStop(1,`rgba(0,0,0,${Math.min(.92,va*1.85)})`);c2.fillStyle=sg;c2.fillRect(0,0,W,H);}
  if(redVig>.01){const rg=c2.createRadialGradient(W/2,H/2,W*.2,W/2,H/2,Math.max(W,H)*.65);rg.addColorStop(0,'rgba(0,0,0,0)');rg.addColorStop(1,vigCol);c2.save();c2.globalAlpha=redVig;c2.fillStyle=rg;c2.fillRect(0,0,W,H);c2.restore();}
  if(warmG>.01){c2.save();c2.globalCompositeOperation='soft-light';c2.globalAlpha=warmG;c2.fillStyle='#ff9a2e';c2.fillRect(0,0,W,H);c2.restore();}
  if(coolG>.01){c2.save();c2.globalCompositeOperation='soft-light';c2.globalAlpha=coolG;c2.fillStyle='#2b9dff';c2.fillRect(0,0,W,H);c2.restore();}
  if(leakA>.01){c2.save();c2.globalCompositeOperation='screen';const lx=W*(.15+.7*Math.sin(lt*1.7)),lg=c2.createRadialGradient(lx,H*.25,10,lx,H*.25,Math.max(W,H)*.62);lg.addColorStop(0,`rgba(255,210,120,${leakA})`);lg.addColorStop(.5,`rgba(255,95,40,${leakA*.55})`);lg.addColorStop(1,'rgba(0,0,0,0)');c2.fillStyle=lg;c2.fillRect(0,0,W,H);c2.restore();}
  if(burnA>.01){c2.save();c2.globalCompositeOperation='screen';const bg1=c2.createLinearGradient(0,0,W*.45,0);bg1.addColorStop(0,`rgba(255,110,20,${burnA})`);bg1.addColorStop(.45,`rgba(255,210,60,${burnA*.55})`);bg1.addColorStop(1,'rgba(0,0,0,0)');c2.fillStyle=bg1;c2.fillRect(0,0,W,H);const bg2=c2.createLinearGradient(W,0,W*.55,0);bg2.addColorStop(0,`rgba(255,60,20,${burnA*.9})`);bg2.addColorStop(1,'rgba(0,0,0,0)');c2.fillStyle=bg2;c2.fillRect(0,0,W,H);c2.restore();}
  if(rgbP>.6&&!opts.mini){c2.save();c2.globalCompositeOperation='screen';c2.globalAlpha=.35;c2.fillStyle='#ff2244';c2.fillRect(-rgbP*S,0,W,H);c2.fillStyle='#22d3ee';c2.fillRect(rgbP*S,0,W,H);c2.restore();}
  if(glitchB>.02&&!opts.mini){c2.save();for(let i=0;i<6;i++){const gy=((Math.sin(lt*43+i*9.1)+1)*.5)*H,gh=(10+Math.abs(Math.cos(lt*29+i))*34)*S,ox=Math.sin(lt*61+i*5)*W*.08*glitchB;c2.fillStyle=i%2?'rgba(0,235,255,.22)':'rgba(255,40,80,.22)';c2.fillRect(ox,gy,W,gh);}c2.restore();}
  if(speedL>.02){c2.save();c2.globalAlpha=speedL;c2.translate(W/2,H/2);c2.strokeStyle='#FFF';for(let i=0;i<32;i++){const a=(Math.PI*2*i)/32+Math.sin(lt*14+i)*.05,r0=Math.min(W,H)*(.34+(i%4)*.05),r1=Math.max(W,H)*.85;c2.lineWidth=(2+(i%3)*2.2)*S;c2.beginPath();c2.moveTo(Math.cos(a)*r0,Math.sin(a)*r0);c2.lineTo(Math.cos(a)*r1,Math.sin(a)*r1);c2.stroke();}c2.restore();}
  if(pixA>2&&!opts.mini&&!scrubRes){const bs=Math.max(4,Math.round(pixA*.45)),pw=Math.max(8,Math.round(W/bs)),ph=Math.max(8,Math.round(H/bs));if(pixC.width!==pw)pixC.width=pw;if(pixC.height!==ph)pixC.height=ph;pixCtx.drawImage(c2.canvas,0,0,pw,ph);c2.save();c2.imageSmoothingEnabled=false;c2.drawImage(pixC,0,0,W,H);c2.restore();}
  if(chromaA>1.5&&!opts.mini&&!scrubRes){const shx=chromaA*.9*S;if(fxRgbC.width!==W)fxRgbC.width=W;if(fxRgbC.height!==H)fxRgbC.height=H;fxRgbCtx.clearRect(0,0,W,H);fxRgbCtx.drawImage(c2.canvas,0,0);c2.save();c2.globalCompositeOperation='screen';c2.globalAlpha=.38;c2.drawImage(fxRgbC,-shx,0);c2.fillStyle='rgba(255,30,60,.16)';c2.fillRect(-shx,0,W,H);c2.drawImage(fxRgbC,shx,0);c2.fillStyle='rgba(0,220,255,.16)';c2.fillRect(shx,0,W,H);c2.restore();}
  if(vigDark>.01){const dg=c2.createRadialGradient(W/2,H/2,Math.max(.5,Math.min(W,H)*.22),W/2,H/2,Math.max(W,H)*.72);dg.addColorStop(0,'rgba(0,0,0,0)');dg.addColorStop(1,`rgba(0,0,0,${Math.min(.92,vigDark*1.4)})`);c2.fillStyle=dg;c2.fillRect(0,0,W,H);}
  if(spotA>.01){const spg=c2.createRadialGradient(W*(spotX/100),H*(spotY/100),Math.max(.5,Math.min(W,H)*.16),W*(spotX/100),H*(spotY/100),Math.max(W,H)*.55);spg.addColorStop(0,'rgba(0,0,0,0)');spg.addColorStop(1,`rgba(0,0,0,${Math.min(.92,spotA*1.35)})`);c2.fillStyle=spg;c2.fillRect(0,0,W,H);}
  if(dimA>.01){c2.fillStyle=`rgba(0,0,0,${Math.min(.88,dimA)})`;c2.fillRect(0,0,W,H);}
  if(dreamA>.01){c2.save();c2.globalCompositeOperation='screen';c2.globalAlpha=dreamA*.38;const dr=c2.createRadialGradient(W/2,H*.4,Math.max(.5,W*.08),W/2,H*.4,Math.max(W,H)*.65);dr.addColorStop(0,'rgba(255,240,255,.9)');dr.addColorStop(1,'rgba(0,0,0,0)');c2.fillStyle=dr;c2.fillRect(0,0,W,H);c2.restore();}
  if(tintFxA>.01){c2.save();c2.globalCompositeOperation='color';c2.globalAlpha=tintFxA;c2.fillStyle=tintFxC;c2.fillRect(0,0,W,H);c2.restore();}
  if(duoA>.01){c2.save();c2.globalCompositeOperation='soft-light';c2.globalAlpha=duoA;const dug=c2.createLinearGradient(0,0,W,H);dug.addColorStop(0,'#FF3B4E');dug.addColorStop(1,duoC);c2.fillStyle=dug;c2.fillRect(0,0,W,H);c2.restore();}
  if(paperTexA>.01){c2.save();c2.globalCompositeOperation='multiply';c2.globalAlpha=paperTexA*.55;c2.fillStyle='#e6d7b8';c2.fillRect(0,0,W,H);c2.restore();c2.save();c2.globalAlpha=paperTexA*.22;c2.fillStyle=getGrain(26);c2.fillRect(0,0,W,H);c2.restore();}
  if(oldFilmA>.01){const fk=Math.floor(lt*12);c2.save();c2.strokeStyle=`rgba(255,245,220,${oldFilmA*.42})`;c2.lineWidth=Math.max(1,1.8*S);for(let i=0;i<4;i++){const sx2=Math.abs(Math.sin(fk*12.7+i*73.1))*W;if((fk+i)%3!==0){c2.beginPath();c2.moveTo(sx2,0);c2.lineTo(sx2+(i%2?8:-8)*S,H);c2.stroke();}}c2.fillStyle=`rgba(255,248,230,${oldFilmA*.55})`;for(let i=0;i<14;i++){const px=Math.abs(Math.sin(fk*31.3+i*17.9))*W,py=Math.abs(Math.cos(fk*19.7+i*41.2))*H;c2.beginPath();c2.arc(px,py,(1+i%3)*S,0,Math.PI*2);c2.fill();}c2.restore();}
  if(flickerA>.01){const fl=(Math.sin(lt*37)*Math.cos(lt*19))*.5+.5;c2.fillStyle=`rgba(0,0,0,${fl*flickerA*.28})`;c2.fillRect(0,0,W,H);}
  if(vhsA>.01){const bandY=((lt*140*S)%(H+80*S))-40*S;c2.fillStyle=`rgba(255,255,255,${vhsA*.18})`;c2.fillRect(0,bandY,W,32*S);c2.fillStyle=`rgba(0,220,255,${vhsA*.14})`;c2.fillRect(0,bandY+12*S,W,6*S);c2.fillStyle='rgba(0,0,0,.18)';for(let y=0;y<H;y+=5*S)c2.fillRect(0,y,W,2*S);}
  if(snowA>.01){const fk=lt*1.0;c2.save();c2.fillStyle=`rgba(255,255,255,${Math.min(.85,snowA*1.1)})`;for(let i=0;i<42;i++){const px=(Math.abs(Math.sin(i*71.3)*W)+Math.sin(fk+i)*26*S+W)%W,py=(Math.abs(Math.cos(i*43.7)*H)+fk*(90+(i%5)*35)*S)%H;c2.beginPath();c2.arc(px,py,(1.5+(i%3)*1.2)*S,0,Math.PI*2);c2.fill();}c2.restore();}
  if(emberA>.01){const fk=lt*1.0;c2.save();c2.globalCompositeOperation='screen';for(let i=0;i<32;i++){const px=(Math.abs(Math.sin(i*57.1)*W)+Math.sin(fk*2+i)*35*S+W)%W,py=H-((Math.abs(Math.cos(i*39.3)*H)+fk*(140+(i%4)*55)*S)%H);c2.fillStyle=i%2?`rgba(255,140,30,${emberA})`:`rgba(255,220,80,${emberA})`;c2.beginPath();c2.arc(px,py,(2+(i%3)*1.5)*S,0,Math.PI*2);c2.fill();}c2.restore();}
  if(strobeA>.01){c2.fillStyle=`rgba(255,255,255,${strobeA*.65})`;c2.fillRect(0,0,W,H);}
  if(scanOn){c2.fillStyle='rgba(0,0,0,.15)';for(let y=0;y<H;y+=6*S)c2.fillRect(0,y,W,2*S);}
  if(crtOn){c2.save();c2.strokeStyle='rgba(0,0,0,.85)';c2.lineWidth=70*S;rrect(c2,-20*S,-20*S,W+40*S,H+40*S,110*S);c2.stroke();c2.restore();}
  const _ovOpts=Object.assign({},opts,{shDur:dur});
  (vr.overlays||[]).slice().sort((a,b)=>(a.lane||0)-(b.lane||0)).forEach(ov=>{if(!isHidden('vfx_'+(ov.lane||0)))drawOv(c2,W,H,S,ov,lt,sh.id,_ovOpts);});
  runExtraFXPass(c2,W,H,S,_fxAll,lt,'shot',opts);
  drawFullFrameFX(c2,W,H,S,vr,lt,opts);
  if(lbAmt>.005){const bh=H*lbAmt;c2.fillStyle='#000';c2.fillRect(0,0,W,bh);c2.fillRect(0,H-bh,W,bh);}
  if(flashA>.005){c2.save();c2.globalAlpha=flashA;c2.fillStyle=flashC;c2.fillRect(0,0,W,H);c2.restore();}
  c2.restore();
}

function drawOv(c2,W,H,S,ov,shotLT,shotId,opts={}){
  if(!ov.visible||ov.disabled||shotLT<ov.off||shotLT>ov.off+ov.dur)return;
  const lt=shotLT-ov.off+(ov.tOff||0),oDur=Math.max(.1,Math.min((ov.dur||99)+(ov.tOff||0),99)),ent=ov.anim==='none'?1:(ov.anim==='fade'?easeOut(clamp(lt/.28)):spring(clamp(lt/.3)));
  const mOV=(opts.mini||!ov.motion||ov.motion==='none')?{dx:0,dy:0,ds:1,drot:0}:calcMotion(ov.motion,ov.mAmt,ov.mSpd,lt,S);
  const oX=evalKF(ov.x,ov.kfs,'x',lt),oY=evalKF(ov.y,ov.kfs,'y',lt);
  const oS=evalKF(ov.scale||1,ov.kfs,'scale',lt),oR=evalKF(ov.rot||0,ov.kfs,'rot',lt),oOp=clamp(evalKF(ov.opacity??100,ov.kfs,'opacity',lt)/100);
  const cx=W*(oX/100)+mOV.dx,cy=H*(oY/100)+mOV.dy,sc=oS*mOV.ds*(ov.anim==='pop'?(.82+.18*ent):ov.anim==='stamp'?(1.65-.65*ent):1);
  const fs=(ov.fontSize||36)*S,fam=fontCSS(ov.font||'montserrat');let bw=300*S,bh=90*S;
  if(!opts._inElFx&&!opts.mini&&Array.isArray(ov.fxList)&&ov.fxList.length){
    const _ef=computeElemFX(ov.fxList,Math.max(0,shotLT-ov.off),S);
    if(_ef.activeAny&&_ef.needsBuf){
      if(drawOvWithFXBuf(c2,W,H,S,ov,shotLT,shotId,opts,_ef,cx,cy,oS,bw,bh))return;
    }else if(_ef.activeAny){opts=Object.assign({},opts,{_inElFx:true,_ef});}
  }
  if(!opts._noOvTr&&!opts.mini){
    const _spTr=['pageTurn','paperTear','shutterBlink','glitchSlices','flipX'],_spD=.42;
    const _spEnd=Math.min(ov.dur??99,opts.shDur?Math.max(.1,opts.shDur-ov.off):99),_spLT=shotLT-ov.off;
    let _trK='',_trU=1;
    if(ov.inTrans&&_spTr.includes(ov.inTrans)&&_spLT<_spD){_trK=ov.inTrans;_trU=easeOut(clamp(_spLT/_spD));}
    else if(ov.outTrans&&_spTr.includes(ov.outTrans)&&_spLT>_spEnd-_spD){_trK=ov.outTrans;_trU=easeInOut(clamp((_spEnd-_spLT)/_spD));}
    if(_trK&&_trU<.999){drawOvSpecialTrans(c2,W,H,S,ov,shotLT,shotId,opts,_trK,_trU,oR+mOV.drot);return;}
  }
  c2.save();
  const baseT=c2.getTransform?c2.getTransform():null;
  let _tA=1,_tX=0,_tY=0,_tS=1;
  if(!opts._noOvTr&&ov.inTrans&&ov.inTrans!=='cut'&&lt<.34){const u=easeOut(clamp(lt/.34));if(ov.inTrans==='fade'||ov.inTrans==='crossfade'||ov.inTrans==='blurFade'||ov.inTrans==='lumaFade')_tA*=u;else if(ov.inTrans==='pushL'||ov.inTrans==='slideL')_tX+=(1-u)*W*.55;else if(ov.inTrans==='pushR'||ov.inTrans==='slideR')_tX-=(1-u)*W*.55;else if(ov.inTrans==='pushU'||ov.inTrans==='slideU')_tY+=(1-u)*H*.35;else if(ov.inTrans==='pushD'||ov.inTrans==='slideD')_tY-=(1-u)*H*.35;else if(ov.inTrans==='zoomIn'||ov.inTrans==='crossZoom'||ov.inTrans==='whip')_tS*=(.6+.4*u);else if(ov.inTrans==='zoomOut')_tS*=(1.4-.4*u);else _tA*=u;}
  const _oEnd=Math.min(ov.dur??99,opts.shDur?Math.max(.1,opts.shDur-ov.off):99);
  if(!opts._noOvTr&&ov.outTrans&&ov.outTrans!=='cut'&&(shotLT-ov.off)>_oEnd-.34){const u=easeInOut(clamp((_oEnd-(shotLT-ov.off))/.34));if(ov.outTrans==='pushL'||ov.outTrans==='slideL')_tX-=(1-u)*W*.55;else if(ov.outTrans==='pushR'||ov.outTrans==='slideR')_tX+=(1-u)*W*.55;else if(ov.outTrans==='pushU'||ov.outTrans==='slideU')_tY-=(1-u)*H*.35;else if(ov.outTrans==='pushD'||ov.outTrans==='slideD')_tY+=(1-u)*H*.35;else if(ov.outTrans==='zoomOut')_tS*=(.6+.4*u);else if(ov.outTrans==='zoomIn')_tS*=(1.3-.3*u);_tA*=u;}
  c2.globalAlpha=(opts._noOvTr?1:(ov.anim==='fade'?ent:clamp(lt/.07)))*oOp*_tA;
  c2.translate(_tX,_tY);
  if(ov.blend&&ov.blend!=='normal')c2.globalCompositeOperation=ov.blend;
  const _efs=opts._ef;
  c2.translate(cx+(_efs?_efs.dx:0),cy+(_efs?_efs.dy:0));if(oR+mOV.drot+(_efs?_efs.rot:0))c2.rotate((oR+mOV.drot+(_efs?_efs.rot:0))*Math.PI/180);c2.scale(sc*_tS*(_efs?_efs.ds:1),sc*_tS*(_efs?_efs.ds:1));
  if(_efs&&_efs.filterStr&&typeof c2.filter==='string')c2.filter=_efs.filterStr;
  if(ov.type==='image'){
    const m=ov.assetId&&mediaPool[ov.assetId];
    if(m?.kind==='video'&&m.el&&!opts.mini&&!opts.exporting){m.el.muted=true;const _vt=clamp((shotLT-ov.off)+(ov.inT||0),0,Math.max(0,(m.dur||1)-.05));if(playing){if(m.el.paused){m.el.currentTime=_vt;m.el.play().catch(()=>{});}}else if(Math.abs((m.el.currentTime||0)-_vt)>.08)m.el.currentTime=_vt;}
    const maxW=W*((ov.w||68)/100),_nw=m?.el?(m.el.videoWidth||m.el.naturalWidth||16):16,_nh=m?.el?(m.el.videoHeight||m.el.naturalHeight||9):9;
    const _ovCrop=!opts.exporting&&!opts.mini&&!playing&&_cropMode&&sel.kind==='ov'&&sel.id===ov.id;
    const _cl=_ovCrop?0:clamp((ov.cropL||0)/100,0,.92),_cr=_ovCrop?0:clamp((ov.cropR||0)/100,0,Math.max(0,.96-_cl)),_ct=_ovCrop?0:clamp((ov.cropT||0)/100,0,.92),_cb=_ovCrop?0:clamp((ov.cropB||0)/100,0,Math.max(0,.96-_ct));
    const cSx=_nw*_cl,cSy=_nh*_ct,cSw=Math.max(1,_nw*(1-_cl-_cr)),cSh=Math.max(1,_nh*(1-_ct-_cb));
    bw=maxW;bh=Math.min(H*.78,bw*(cSh/cSw));const rad=(ov.sub==='raw'?0:16)*S;
    if(m?.el){
      const _om=ov.mask||'none',_of=(ov.feather||0);
      if(ov.sub!=='raw'&&_om==='none'&&_of<=0){c2.shadowColor='rgba(0,0,0,.6)';c2.shadowBlur=28*S;c2.shadowOffsetY=12*S;rrect(c2,-bw/2-6*S,-bh/2-6*S,bw+12*S,bh+12*S,rad+4*S);c2.fillStyle=ov.bgColor||'#F5F2EA';c2.fill();c2.shadowBlur=0;c2.shadowOffsetY=0;}
      if(_of>0&&!opts.mini&&!scrubRes)drawOvMaskedFeathered(c2,m.el,cSx,cSy,cSw,cSh,bw,bh,S,_om,_of,rad);
      else{c2.save();applyOvMaskPath(c2,bw,bh,_om,rad);c2.clip();c2.drawImage(m.el,cSx,cSy,cSw,cSh,-bw/2,-bh/2,bw,bh);c2.restore();}
      if(ov.sub==='border'&&_of<=0){c2.lineWidth=4*S;c2.strokeStyle=ov.color||'#FFD400';applyOvMaskPath(c2,bw,bh,_om,rad);c2.stroke();}
    }else if(!opts.exporting||state.exportPlaceholders){rrect(c2,-bw/2,-bh/2,bw,bh,14*S);c2.fillStyle='rgba(28,28,36,.9)';c2.fill();c2.setLineDash([8*S,6*S]);c2.strokeStyle=ov.color||'#FFD400';c2.lineWidth=3*S;c2.stroke();c2.setLineDash([]);c2.fillStyle=ov.color||'#FFD400';c2.font=`800 ${Math.round(22*S)}px ${fam}`;c2.textAlign='center';c2.textBaseline='middle';c2.fillText('UPLOAD IMAGE',0,0);}
  }else if(ov.type==='pill'||ov.type==='counter_pill'){
    const str=ov.type==='counter_pill'?(ov.prefix||'')+Math.round((ov.val1||0)*easeOutQuint(clamp(lt/Math.min(1.5,oDur*.65)))).toLocaleString()+(ov.suffix||''):(ov.text||'PILL');
    const ufs=fitFont(c2,str,W*.84,fs,16*S,900,fam);bw=c2.measureText(str).width+ufs*1.5;bh=ufs*1.82;
    c2.shadowColor='rgba(0,0,0,.5)';c2.shadowBlur=18*S;rrect(c2,-bw/2,-bh/2,bw,bh,bh/2);c2.fillStyle=ov.bgColor||'#0e0e14';c2.fill();c2.shadowBlur=0;c2.strokeStyle='rgba(255,255,255,.14)';c2.lineWidth=2*S;c2.stroke();
    c2.textAlign='center';c2.textBaseline='middle';c2.fillStyle=ov.color||'#FFD400';c2.fillText(str,0,2*S);
  }else if(ov.type==='text'){
    const txt=ov.text||'TEXT',ufs=fitFont(c2,txt,W*.9,fs,18*S,900,fam);bw=Math.max(90*S,c2.measureText(txt).width+24*S);bh=ufs*1.25;
    c2.textAlign='center';c2.textBaseline='middle';c2.strokeStyle='rgba(0,0,0,.88)';c2.lineWidth=Math.max(4,ufs*.16);c2.lineJoin='round';c2.strokeText(txt,0,0);c2.fillStyle=ov.color||'#FFF';c2.fillText(txt,0,0);
  }else if(ov.type==='stamp'){
    const txt=ov.text||'STAMP',ufs=fitFont(c2,txt,W*.8,fs,18*S,900,fam);bw=c2.measureText(txt).width+72*S;bh=ufs*2.02;
    rrect(c2,-bw/2,-bh/2,bw,bh,15*S);c2.fillStyle=ov.bgColor||'rgba(13,13,16,.92)';c2.fill();c2.lineWidth=7*S;c2.strokeStyle=ov.color||'#FF3B4E';c2.stroke();
    c2.textAlign='center';c2.textBaseline='middle';c2.fillStyle=ov.color||'#FF3B4E';c2.fillText(txt,0,2*S);
  }else if(ov.type==='stat_card'){
    bw=Math.min(W*.9,800*S);bh=250*S;c2.shadowColor='rgba(0,0,0,.62)';c2.shadowBlur=28*S;rrect(c2,-bw/2,-bh/2,bw,bh,26*S);c2.fillStyle=ov.bgColor||'#0e0e14';c2.fill();c2.shadowBlur=0;c2.lineWidth=3*S;c2.strokeStyle=ov.color||'#FFD400';c2.stroke();
    const vs=(ov.prefix||'')+(ov.dec?((ov.val1||0)*easeOut(clamp(lt/1.3))).toFixed(ov.dec):Math.round((ov.val1||0)*easeOut(clamp(lt/1.3))).toLocaleString())+(ov.suffix||'');
    c2.textAlign='center';c2.textBaseline='middle';fitFont(c2,ov.text||'STAT',bw-60*S,24*S,14*S,800,fam);c2.fillStyle='#D4D4D8';c2.fillText(ov.text||'STAT',0,-76*S);
    fitFont(c2,vs,bw-56*S,fs,26*S,900,fam);c2.fillStyle=ov.color||'#FFD400';c2.fillText(vs,0,2*S);if(ov.sub){fitFont(c2,ov.sub,bw-60*S,23*S,13*S,800,fam);c2.fillStyle='#FFF';c2.fillText(ov.sub,0,82*S);}
  }else if(ov.type==='bar_compare'){
    bw=Math.min(W*.92,860*S);bh=320*S;c2.shadowColor='rgba(0,0,0,.62)';c2.shadowBlur=28*S;rrect(c2,-bw/2,-bh/2,bw,bh,24*S);c2.fillStyle=ov.bgColor||'#0e0e14';c2.fill();c2.shadowBlur=0;c2.lineWidth=2.5*S;c2.strokeStyle='rgba(255,255,255,.16)';c2.stroke();
    const v1=+ov.val1||0,v2=+ov.val2||0,mx=Math.max(v1,v2,.01)*1.15,b1=easeOut(clamp((lt-.1)/.7)),b2=easeOut(clamp((lt-.45)/.75));
    c2.font=`800 ${Math.round(21*S)}px ${fam}`;c2.textAlign='left';c2.fillStyle='#9ca3af';c2.fillText(ov.text||'COMPARE',-bw/2+42*S,-114*S);
    const dR=(ry,l,v,col,b)=>{c2.font=`800 ${Math.round(Math.min(fs,32*S))}px ${fam}`;c2.textAlign='left';c2.fillStyle='#FFF';c2.fillText(l,-bw/2+42*S,ry);c2.textAlign='right';c2.fillStyle=col;c2.fillText((ov.prefix||'')+(v*b).toFixed(ov.dec??1)+(ov.suffix||''),bw/2-42*S,ry);rrect(c2,-bw/2+42*S,ry+20*S,bw-84*S,32*S,16*S);c2.fillStyle='#252532';c2.fill();rrect(c2,-bw/2+42*S,ry+20*S,Math.max(12*S,(bw-84*S)*(v/mx)*b),32*S,16*S);c2.fillStyle=col;c2.fill();};
    dR(-48*S,ov.label1||'A',v1,ov.color1||'#FF3B4E',b1);dR(66*S,ov.label2||'B',v2,ov.color2||'#FFD400',b2);
  }else if(ov.type==='highlighter'){
    bw=W*((ov.w||68)/100);bh=(ov.h||64)*S;c2.globalCompositeOperation=ov.blend==='normal'?'source-over':'multiply';c2.fillStyle=ov.color||'#FFD400';c2.globalAlpha*=(ov.blend==='normal'?.42:.82);rrect(c2,-bw/2,-bh/2,bw*easeOut(clamp(lt/.48)),bh,9*S);c2.fill();
  }else if(ov.type==='donut_card'){
    bw=Math.min(W*.9,780*S);bh=250*S;c2.shadowColor='rgba(0,0,0,.62)';c2.shadowBlur=28*S;rrect(c2,-bw/2,-bh/2,bw,bh,24*S);c2.fillStyle=ov.bgColor||'#0e0e14';c2.fill();c2.shadowBlur=0;c2.lineWidth=3*S;c2.strokeStyle=ov.color||'#FF3B4E';c2.stroke();
    const pct=clamp((ov.val1||0)/100),arc=easeOut(clamp(lt/.65)),dx=-bw*.29,rr=72*S;
    c2.lineWidth=22*S;c2.strokeStyle='#2f171d';c2.beginPath();c2.arc(dx,0,rr,0,Math.PI*2);c2.stroke();c2.strokeStyle=ov.color||'#FF3B4E';c2.beginPath();c2.arc(dx,0,rr,-Math.PI/2+Math.PI*2*pct,-Math.PI/2+Math.PI*2*arc);c2.stroke();c2.strokeStyle=ov.color2||'#FFD400';c2.beginPath();c2.arc(dx,0,rr,-Math.PI/2,-Math.PI/2+Math.PI*2*pct*arc);c2.stroke();
    c2.textAlign='center';c2.textBaseline='middle';c2.font=`900 ${Math.round(30*S)}px ${fam}`;c2.fillStyle='#FFF';c2.fillText((ov.val1||0)+'%',dx,2*S);
    c2.textAlign='left';fitFont(c2,ov.text||'MARGIN',bw*.54,fs,20*S,900,fam);c2.fillStyle=ov.color2||'#FFD400';c2.fillText(ov.text||'MARGIN',dx+115*S,-24*S);if(ov.sub){fitFont(c2,ov.sub,bw*.54,24*S,14*S,700,fam);c2.fillStyle='#D4D4D8';c2.fillText(ov.sub,dx+115*S,34*S);}
  }else if(ov.type==='line_card'){
    bw=Math.min(W*.92,840*S);bh=320*S;c2.shadowColor='rgba(0,0,0,.62)';c2.shadowBlur=28*S;rrect(c2,-bw/2,-bh/2,bw,bh,24*S);c2.fillStyle=ov.bgColor||'#0e0e14';c2.fill();c2.shadowBlur=0;c2.lineWidth=2.5*S;c2.strokeStyle=ov.color||'#2EE66B';c2.stroke();
    const vs=(ov.prefix||'')+Math.round((ov.val1||0)*easeOutQuint(clamp(lt/1.8))).toLocaleString()+(ov.suffix||'');
    c2.textAlign='left';fitFont(c2,vs,bw-84*S,fs,26*S,900,fam);c2.fillStyle=ov.color||'#2EE66B';c2.fillText(vs,-bw/2+42*S,-68*S);fitFont(c2,ov.text||'',bw-84*S,22*S,13*S,800,fam);c2.fillStyle='#D4D4D8';c2.fillText(ov.text||'',-bw/2+42*S,-20*S);
    const gx=-bw/2+42*S,gy=bh/2-34*S,gw=bw-84*S,gh=115*S,pts=36,mI=Math.max(1,Math.floor(pts*easeOut(clamp(lt/1.9))));
    c2.strokeStyle=ov.color||'#2EE66B';c2.lineWidth=8*S;c2.lineCap='round';c2.beginPath();for(let i=0;i<=mI;i++){const u=i/pts,px=gx+u*gw,py=gy-Math.pow(u,2.6)*gh;i===0?c2.moveTo(px,py):c2.lineTo(px,py);}c2.stroke();
  }else if(ov.type==='milestones'){
    const its=(ov.text||'1,2,3').split(',').map(x=>x.trim()).filter(Boolean),gap=14*S,pw=Math.min(156*S,(W*.9-gap*Math.max(0,its.length-1))/Math.max(1,its.length)),ph=fs*1.95;bw=its.length*pw+Math.max(0,its.length-1)*gap;bh=ph;
    its.forEach((l,i)=>{const on=lt>=i*.42,px=-bw/2+i*(pw+gap);rrect(c2,px,-ph/2,pw,ph,ph/2);c2.fillStyle=on?(i===its.length-1?(ov.color2||'#FFD400'):(ov.color||'#2EE66B')):(ov.bgColor||'#1c1c26');c2.fill();fitFont(c2,l,pw-14*S,fs,14*S,900,fam);c2.textAlign='center';c2.textBaseline='middle';c2.fillStyle=on?'#0e0e11':'#8e8ea0';c2.fillText(l,px+pw/2,2*S);});
  }else if(ov.type==='lower_third'){
    const ufs=fitFont(c2,ov.text||'TITLE',W*.82,fs,20*S,900,fam);bw=Math.min(W*.92,Math.max(460*S,c2.measureText(ov.text||'TITLE').width+110*S));bh=136*S;
    rrect(c2,-bw/2,-bh/2,bw,bh,18*S);c2.fillStyle=ov.bgColor||'rgba(12,12,18,.9)';c2.fill();rrect(c2,-bw/2+18*S,-bh/2+24*S,12*S,bh-48*S,6*S);c2.fillStyle=ov.color||'#FFD400';c2.fill();
    c2.textAlign='left';c2.textBaseline='middle';c2.font=`900 ${Math.round(ufs)}px ${fam}`;c2.fillStyle='#FFF';c2.fillText(ov.text||'TITLE',-bw/2+48*S,ov.sub?-16*S:0);if(ov.sub){fitFont(c2,ov.sub,bw-74*S,21*S,13*S,800,fam);c2.fillStyle=ov.color||'#FFD400';c2.fillText(ov.sub,-bw/2+48*S,34*S);}
  }else if(ov.type==='quote_card'){
    bw=Math.min(W*.9,820*S);c2.font=`900 ${Math.round(fs)}px ${fam}`;const ql=wrapLines(c2,ov.text||'QUOTE',bw-76*S);bh=Math.max(132*S,ql.length*fs*1.25+(ov.sub?84*S:48*S));
    rrect(c2,-bw/2,-bh/2,bw,bh,16*S);c2.fillStyle=ov.bgColor||'rgba(12,12,18,.9)';c2.fill();c2.lineWidth=3*S;c2.strokeStyle=ov.color||'#FFD400';c2.stroke();
    c2.textAlign='center';c2.textBaseline='middle';c2.fillStyle='#FFF';ql.forEach((l,i)=>c2.fillText(l,0,-bh/2+34*S+fs*.5+i*fs*1.22));if(ov.sub){fitFont(c2,ov.sub,bw-70*S,20*S,13*S,800,fam);c2.fillStyle=ov.color||'#FFD400';c2.fillText(ov.sub,0,bh/2-30*S);}
  }else if(ov.type==='arrow'){
    bw=200*S;bh=90*S;c2.strokeStyle=ov.color||'#FF3B4E';c2.fillStyle=ov.color||'#FF3B4E';c2.lineWidth=18*S;c2.lineCap='round';const len=120*S*easeOut(clamp(lt/.3));
    c2.beginPath();c2.moveTo(-70*S,0);c2.lineTo(-70*S+len,0);c2.stroke();c2.beginPath();c2.moveTo(-40*S+len,0);c2.lineTo(-82*S+len,-34*S);c2.lineTo(-82*S+len,34*S);c2.closePath();c2.fill();
  }else if(ov.type==='circle_mark'){
    bw=W*((ov.w||42)/100);bh=(ov.h||130)*S;c2.strokeStyle=ov.color||'#FF3B4E';c2.lineWidth=11*S;c2.lineCap='round';c2.beginPath();c2.ellipse(0,0,bw/2,bh/2,0,-Math.PI/2,-Math.PI/2+Math.PI*2*easeOut(clamp(lt/.45)));c2.stroke();
  }else if(ov.type==='split_compare'){
    const tb=String(ov.sub||'lr').toLowerCase()==='tb';bw=W*((ov.w||90)/100);bh=Math.min(H*.72,(ov.h||500)*S);
    const a1=ov.assetId&&mediaPool[ov.assetId],a2=ov.assetId2&&mediaPool[ov.assetId2];if(!opts.mini&&!opts.exporting){[a1,a2].forEach(ax=>{if(ax?.kind==='video'&&ax.el){ax.el.muted=true;const _vt=clamp((shotLT-ov.off)+(ov.inT||0),0,Math.max(0,(ax.dur||1)-.05));if(playing){if(ax.el.paused){ax.el.currentTime=_vt;ax.el.play().catch(()=>{});}}else if(Math.abs((ax.el.currentTime||0)-_vt)>.08)ax.el.currentTime=_vt;}});}
    const cr1={t:ov.cropT,r:ov.cropR,b:ov.cropB,l:ov.cropL},cr2={t:ov.crop2T,r:ov.crop2R,b:ov.crop2B,l:ov.crop2L};
    c2.shadowColor='rgba(0,0,0,.65)';c2.shadowBlur=30*S;rrect(c2,-bw/2-6*S,-bh/2-6*S,bw+12*S,bh+12*S,22*S);c2.fillStyle='#F5F2EA';c2.fill();c2.shadowBlur=0;
    const dH=(hx,hy,hw,hh,a,lbl,col,cr)=>{c2.save();rrect(c2,hx,hy,hw,hh,12*S);c2.clip();if(a?.el)drawFitted(c2,a.el,hx,hy,hw,hh,1.03,.5,.4,'cover',false,cr);else{c2.fillStyle='#191926';c2.fillRect(hx,hy,hw,hh);if(!opts.exporting||state.exportPlaceholders){c2.fillStyle='rgba(255,255,255,.35)';c2.font=`800 ${Math.round(22*S)}px ${fam}`;c2.textAlign='center';c2.textBaseline='middle';c2.fillText('DROP: '+(lbl||'MEDIA'),hx+hw/2,hy+hh/2);}}if(lbl){const p=12*S;c2.font=`900 ${Math.round(Math.min(24*S,hw*.09))}px ${fam}`;const lw=Math.min(hw-16*S,c2.measureText(lbl).width+26*S),lh=38*S;rrect(c2,hx+p,hy+hh-lh-p,lw,lh,lh/2);c2.fillStyle=col;c2.fill();c2.fillStyle='#0e0e11';c2.textAlign='center';c2.textBaseline='middle';c2.fillText(lbl,hx+p+lw/2,hy+hh-lh/2-p+1*S);}c2.restore();};
    const gap=8*S;if(tb){dH(-bw/2,-bh/2,bw,(bh-gap)/2,a1,ov.label1||'BEFORE',ov.color||'#FF3B4E',cr1);dH(-bw/2,gap/2,bw,(bh-gap)/2,a2,ov.label2||'AFTER',ov.color2||'#FFD400',cr2);}else{dH(-bw/2,-bh/2,(bw-gap)/2,bh,a1,ov.label1||'LEFT',ov.color||'#FF3B4E',cr1);dH(gap/2,-bh/2,(bw-gap)/2,bh,a2,ov.label2||'RIGHT',ov.color2||'#FFD400',cr2);}
    if(ov.text){c2.fillStyle='#0e0e14';c2.strokeStyle=ov.color||'#FFD400';c2.lineWidth=4*S;c2.beginPath();c2.arc(0,0,38*S,0,Math.PI*2);c2.fill();c2.stroke();c2.fillStyle='#FFF';c2.font=`900 ${Math.round(28*S)}px ${fam}`;c2.textAlign='center';c2.textBaseline='middle';c2.fillText(ov.text,0,2*S);}
  }else if(ov.type==='bullet_list'){
    const its=(ov.text||'Point 1|Point 2|Point 3').split('|').map(x=>x.trim()).filter(Boolean);bw=Math.min(W*.88,780*S);const rh=Math.max(58*S,fs*1.65);bh=its.length*rh+46*S;
    rrect(c2,-bw/2,-bh/2,bw,bh,20*S);c2.fillStyle=ov.bgColor||'rgba(13,13,19,.92)';c2.fill();c2.strokeStyle='rgba(255,255,255,.14)';c2.lineWidth=2.5*S;c2.stroke();
    its.forEach((txt,i)=>{const p=spring(clamp((lt-i*.28)/.28));if(p<=.01)return;const ry=-bh/2+23*S+rh*(i+.5);c2.save();c2.globalAlpha*=clamp(p);c2.translate((1-p)*-28*S,0);c2.fillStyle=ov.color||'#2EE66B';c2.beginPath();c2.arc(-bw/2+40*S,ry,10*S,0,Math.PI*2);c2.fill();fitFont(c2,txt,bw-92*S,fs,16*S,800,fam);c2.textAlign='left';c2.textBaseline='middle';c2.fillStyle='#FFF';c2.fillText(txt,-bw/2+66*S,ry+1*S);c2.restore();});
  }else if(ov.type==='timeline_steps'){
    const its=(ov.text||'1:A|2:B|3:C').split('|').map(x=>x.trim()).filter(Boolean);bw=Math.min(W*.92,880*S);bh=185*S;
    rrect(c2,-bw/2,-bh/2,bw,bh,20*S);c2.fillStyle=ov.bgColor||'rgba(12,12,18,.9)';c2.fill();c2.strokeStyle='rgba(255,255,255,.14)';c2.lineWidth=2*S;c2.stroke();
    const x0=-bw/2+78*S,x1=bw/2-78*S,sp=Math.max(10,x1-x0),prog=easeOut(clamp(lt/Math.max(.6,its.length*.55)));
    c2.strokeStyle='#2d2d3f';c2.lineWidth=6*S;c2.beginPath();c2.moveTo(x0,-8*S);c2.lineTo(x1,-8*S);c2.stroke();c2.strokeStyle=ov.color||'#FFD400';c2.beginPath();c2.moveTo(x0,-8*S);c2.lineTo(x0+sp*prog,-8*S);c2.stroke();
    its.forEach((raw,i)=>{const[top,bot]=raw.includes(':')?raw.split(':'):[raw,''],px=its.length===1?0:x0+sp*i/(its.length-1),on=prog>=(its.length===1?0:i/(its.length-1))-.02;c2.fillStyle=on?(i===its.length-1?(ov.color2||'#2EE66B'):(ov.color||'#FFD400')):'#2a2a3b';c2.beginPath();c2.arc(px,-8*S,14*S,0,Math.PI*2);c2.fill();c2.textAlign='center';c2.textBaseline='middle';fitFont(c2,top.trim(),sp/Math.max(1,its.length-.3),fs,14*S,900,fam);c2.fillStyle=on?'#FFF':'#888';c2.fillText(top.trim(),px,-46*S);if(bot){fitFont(c2,bot.trim(),sp/Math.max(1,its.length-.3),22*S,12*S,700,fam);c2.fillStyle=on?(ov.color||'#FFD400'):'#666';c2.fillText(bot.trim(),px,38*S);}});
  }else if(ov.type==='redacted_card'){
    bw=Math.min(W*.88,780*S);bh=195*S;rrect(c2,-bw/2,-bh/2,bw,bh,14*S);c2.fillStyle='#f3eee2';c2.fill();c2.strokeStyle='rgba(0,0,0,.22)';c2.lineWidth=3*S;c2.stroke();
    c2.textAlign='center';c2.textBaseline='middle';fitFont(c2,ov.text||'CLASSIFIED',bw-64*S,fs,18*S,900,fontCSS('courier'));c2.fillStyle='#111114';c2.fillText(ov.text||'CLASSIFIED',0,ov.sub?-18*S:0);if(ov.sub){fitFont(c2,ov.sub,bw-64*S,22*S,12*S,700,fontCSS('courier'));c2.fillStyle='#4a4a55';c2.fillText(ov.sub,0,36*S);}
    const rev=easeOut(clamp((lt-.25)/.55));if(rev<.99){const rw=(bw-70*S)*(1-rev);c2.fillStyle='#0c0c0f';c2.fillRect(bw/2-35*S-rw,ov.sub?-46*S:-28*S,rw,56*S);}if(ov.label1){c2.fillStyle='#a81c28';c2.font=`900 ${Math.round(16*S)}px ${fontCSS('courier')}`;c2.textAlign='left';c2.fillText(ov.label1,-bw/2+26*S,-bh/2+26*S);}
  }else if(ov.type==='headline_card'){
    bw=Math.min(W*.9,820*S);c2.font=`900 ${Math.round(fs)}px ${fam}`;const hl=wrapLines(c2,ov.text||'HEADLINE',bw-74*S);bh=108*S+hl.length*fs*1.2+(ov.sub?44*S:12*S);
    rrect(c2,-bw/2,-bh/2,bw,bh,18*S);c2.fillStyle='#f8f6f0';c2.fill();c2.fillStyle=ov.color||'#FFD400';rrect(c2,-bw/2,-bh/2,bw,12*S,4*S);c2.fill();
    c2.textAlign='left';c2.textBaseline='middle';c2.font=`900 ${Math.round(20*S)}px ${fontCSS('courier')}`;c2.fillStyle='#444450';c2.fillText(ov.label1||'PAGE TWO ARCHIVE',-bw/2+34*S,-bh/2+44*S);if(ov.label2){c2.textAlign='right';c2.fillText(ov.label2,bw/2-34*S,-bh/2+44*S);}
    c2.strokeStyle='rgba(0,0,0,.14)';c2.lineWidth=2*S;c2.beginPath();c2.moveTo(-bw/2+34*S,-bh/2+68*S);c2.lineTo(bw/2-34*S,-bh/2+68*S);c2.stroke();
    c2.textAlign='left';c2.fillStyle='#111116';c2.font=`900 ${Math.round(fs)}px ${fam}`;hl.forEach((l,i)=>c2.fillText(l,-bw/2+34*S,-bh/2+96*S+fs*.45+i*fs*1.18));if(ov.sub){fitFont(c2,ov.sub,bw-68*S,22*S,13*S,700,fontCSS('courier'));c2.fillStyle='#c81e2d';c2.fillText(ov.sub,-bw/2+34*S,bh/2-30*S);}
  }else if(EXT_OV_TYPES.includes(ov.type)){const _er=drawExtraOvType(c2,W,H,S,ov,lt,oDur,fam);bw=_er.w;bh=_er.h;
  }else if(ov.type==='custom_plugin'){
    bw=360*S;bh=120*S;const fnN=ov.fn||ov.text||'',fn=pluginTrusted&&typeof pluginFns[fnN]==='function'?pluginFns[fnN]:null;
    if(fn){
      c2.save();
      try{const r=fn(c2,{W,H,S,lt,dur:oDur,ov,mediaPool,H_util:pluginHelpers});if(r?.w)bw=r.w;if(r?.h)bh=r.h;}
      catch(er){if(baseT&&c2.setTransform){c2.setTransform(baseT);c2.translate(cx,cy);if(oR+mOV.drot)c2.rotate((oR+mOV.drot)*Math.PI/180);c2.scale(sc,sc);}c2.fillStyle='rgba(255,59,78,.92)';rrect(c2,-bw/2,-bh/2,bw,bh,12*S);c2.fill();c2.fillStyle='#FFF';c2.font=`800 ${Math.round(20*S)}px ${fam}`;c2.textAlign='center';c2.textBaseline='middle';c2.fillText('PLUGIN ERR: '+er.message.slice(0,22),0,0);}
      finally{c2.restore();}
    }else if(!opts.exporting||state.exportPlaceholders){rrect(c2,-bw/2,-bh/2,bw,bh,12*S);c2.fillStyle='rgba(42,32,8,.92)';c2.fill();c2.strokeStyle='#FFD400';c2.lineWidth=3*S;c2.stroke();c2.fillStyle='#FFD400';c2.font=`800 ${Math.round(20*S)}px ${fam}`;c2.textAlign='center';c2.textBaseline='middle';c2.fillText(pluginTrusted?`Missing "${fnN}"`:`Enable Plugin "${fnN}"`,0,0);}
  }
  c2.restore();
  if(opts._box){opts._box.x=cx-bw*oS/2;opts._box.y=cy-bh*oS/2;opts._box.w=bw*oS;opts._box.h=bh*oS;opts._box.bw=bw*sc;opts._box.bh=bh*sc;}
  if(opts.hits)hitBoxes.push({kind:'ov',id:ov.id,shotId,x:cx-bw*oS/2,y:cy-bh*oS/2,w:bw*oS,h:bh*oS,label:ov.name});
}

function drawSubtitles(c2,W,H,t,regHits,inFx=false){
  const sc=state.subCfg;if(sc.style==='off'||isHidden('sub')||(_rawMode&&!_inExportNow))return;
  const cue=state.cues.find((c,idx)=>!c.disabled&&t>=c.start&&(t<c.end||(idx===state.cues.length-1&&t<=c.end)));if(!cue)return;
  if(!inFx&&((Array.isArray(cue.fxList)&&cue.fxList.length)||cue.inTrans||cue.outTrans||state.subCfg.defInTrans||state.subCfg.defOutTrans)){drawCueWithFX(c2,W,H,t,cue,regHits);return;}
  const S=Math.min(W,H)/1080,fam=fontCSS(sc.font),raw=(sc.caps?cue.text.toUpperCase():cue.text).split(/\s+/).filter(Boolean);if(!raw.length)return;
  const wordWt=w=>{
    const s=String(w||'').trim().toLowerCase();
    let base=Math.max(2.2,s.replace(/[^a-z0-9]/gi,'').length);
    if(/^\$?\d[\d.,]*[kmb%]?$/.test(s))base=Math.max(base,11+s.length*1.8);
    if(/[,.!?;:\-\u2014]$/.test(s))base+=3.2;
    return base;
  };
  let wArr;
  if(Array.isArray(cue.words)&&cue.words.length){
    if(cue.words.length===raw.length){
      wArr=raw.map((w,i)=>{const ws=Math.max(cue.start,+cue.words[i].s),we=Math.max(ws+.04,+cue.words[i].e);return{word:w,s:ws,e:we,idx:i};});
    }else{
      wArr=raw.map((w,i)=>{const m=cue.words[Math.min(cue.words.length-1,Math.floor(i*(cue.words.length/raw.length)))];const ws=Math.max(cue.start,+m.s),we=Math.max(ws+.04,+m.e);return{word:w,s:ws,e:we,idx:i};});
    }
  }else{
    const wt=raw.map(wordWt),sum=wt.reduce((a,b)=>a+b,0);let cur=cue.start;
    wArr=raw.map((w,i)=>{const d=((cue.end-cue.start)*wt[i])/Math.max(1,sum),o={word:w,s:cur,e:cur+d,idx:i};cur+=d;return o;});
  }
  const pS=s=>new Set(String(s||'').split(',').map(cleanTok).filter(Boolean)),yS=pS(sc.yellowWords),rS=pS(sc.redWords),gS=pS(sc.greenWords);
  const accOf=w=>{const k=cleanTok(w);return rS.has(k)?{col:sc.red,k:'r'}:yS.has(k)?{col:sc.accent,k:'y'}:gS.has(k)?{col:sc.green,k:'g'}:(sc.autoNums&&isNumTok(k))?{col:sc.accent,k:'y'}:{col:sc.accent,k:'n'};};
  const fs=(cue.sizeOv||sc.size)*S,baseCY=H*((cue.yOv??sc.y)/100),maxW=W*((sc.maxW||86)/100);c2.font=`900 ${Math.round(fs)}px ${fam}`;
  const spW=c2.measureText(' ').width*1.15,lines=[[]];let curW=0;
  wArr.forEach(o=>{const ww=c2.measureText(o.word).width;if(lines[lines.length-1].length&&curW+ww>maxW){lines.push([]);curW=0;}lines[lines.length-1].push({...o,w:ww});curW+=ww+spW;});
  const lh=fs*1.36,topY=baseCY-((lines.length-1)*lh)/2,ent=spring(clamp((t-cue.start)/.18)),ex=1-clamp((t-(cue.end-.08))/.08);
  let act=wArr.findIndex(w=>t>=w.s&&t<w.e);if(act===-1){for(let i=wArr.length-1;i>=0;i--){if(t>=wArr[i].s){act=i;break;}}if(act===-1)act=0;}
  c2.save();c2.globalAlpha=Math.min(1,clamp((t-cue.start)/.06))*ex;c2.translate(W/2,baseCY);c2.scale(.88+.12*ent,.88+.12*ent);c2.translate(-W/2,-baseCY);
  let boxW=0;lines.forEach(l=>{boxW=Math.max(boxW,l.reduce((a,w)=>a+w.w,0)+spW*Math.max(0,l.length-1)+56*S);});
  if(sc.style==='box'){const bh=lines.length*lh+26*S;rrect(c2,W/2-boxW/2,baseCY-bh/2,boxW,bh,18*S);c2.fillStyle='rgba(10,10,15,.88)';c2.fill();}
  else if(EXTRA_CAP_STYLES[sc.style]?.boxBg){drawExtraCapLineBox(c2,EXTRA_CAP_STYLES[sc.style],W,baseCY,boxW,lines.length*lh,S);}
  if(sc.style==='pill'){
    const fw=[];
    lines.forEach((ln,li)=>{const lw=ln.reduce((a,w)=>a+w.w,0)+spW*Math.max(0,ln.length-1);let xx=W/2-lw/2,yy=topY+li*lh;ln.forEach(w=>{fw.push({cx:xx+w.w/2,y:yy,w:w.w,s:w.s,e:w.e,idx:w.idx,acc:accOf(w.word)});xx+=w.w+spW;});});
    const cw=fw[act]||fw[0],pwObj=act>0?fw[act-1]:cw;
    if(cw){
      const sameLn=Math.abs(cw.y-pwObj.y)<fs*.5;
      const gp=sameLn?easeOut(clamp((t-cw.s)/Math.min(.16,Math.max(.06,(cw.e-cw.s)*.55)))):1;
      const px=pwObj.cx+(cw.cx-pwObj.cx)*gp,pw=pwObj.w+(cw.w-pwObj.w)*gp,py=cw.y;
      const kp=(sc.kwPop!==false&&cw.acc.k!=='n')?1.08:1;
      c2.save();c2.translate(px,py);c2.scale(kp,kp);
      rrect(c2,-pw/2-16*S,-fs*.58,pw+32*S,fs*1.16,16*S);c2.fillStyle=cw.acc.col;c2.fill();c2.restore();
    }
  }
  lines.forEach((line,li)=>{
    const lw=line.reduce((a,w)=>a+w.w,0)+spW*Math.max(0,line.length-1);let x=W/2-lw/2,y=topY+li*lh;
    line.forEach(w=>{
      const cx=x+w.w/2,isA=w.idx===act,isP=w.idx<act,acc=accOf(w.word),pop=isA?spring(clamp((t-w.s)/.14)):1,wp=clamp((t-w.s)/Math.max(.08,w.e-w.s)),kp=(isA&&acc.k!=='n'&&sc.kwPop!==false)?1.11:1;
      c2.save();if((sc.shadow||0)>0){c2.shadowColor='rgba(0,0,0,.85)';c2.shadowBlur=sc.shadow*S;c2.shadowOffsetY=Math.max(2,sc.shadow*.22)*S;}c2.font=`900 ${Math.round(fs)}px ${fam}`;c2.textAlign='center';c2.textBaseline='middle';
      const stW=()=>{c2.strokeStyle='rgba(0,0,0,.94)';c2.lineWidth=sc.stroke*S;c2.lineJoin='round';c2.strokeText(w.word,0,0);};
      if(sc.style==='pill'){c2.translate(cx,y);if(isA){c2.scale(kp,kp);c2.fillStyle=acc.k==='r'?'#FFF':'#0e0e11';c2.fillText(w.word,0,2*S);}else{stW();c2.fillStyle=isP&&acc.k!=='n'?acc.col:(isP?'#FFF':'rgba(255,255,255,.85)');c2.fillText(w.word,0,0);}}
      else if(sc.style==='glitch'){c2.translate(cx,y);c2.rotate(isA&&acc.k!=='n'?(w.idx%2?.045:-.045):0);c2.scale(isA?.86+.26*pop:1,isA?.86+.26*pop:1);if(isA){const sp=Math.max(0,9*S*(1-wp*2.1));if(sp>.6){c2.fillStyle='rgba(255,46,77,.85)';c2.fillText(w.word,-sp,0);c2.fillStyle='rgba(56,189,248,.85)';c2.fillText(w.word,sp,0);}}stW();c2.fillStyle=isA?(acc.k!=='n'?acc.col:sc.accent):(isP&&acc.k!=='n'?acc.col:'#FFF');c2.fillText(w.word,0,0);}
      else if(sc.style==='sweep'){c2.translate(cx,y);stW();c2.fillStyle=isA&&acc.k!=='n'?acc.col:'#FFF';c2.fillText(w.word,0,0);if(isA){c2.fillStyle=acc.col;rrect(c2,-w.w/2,fs*.52,w.w*easeOut(clamp(wp*1.4)),8*S,4*S);c2.fill();}}
      else if(sc.style==='bounce'){const dy=isA?-Math.sin(clamp(wp*1.35)*Math.PI)*18*S:0;c2.translate(cx,y+dy);c2.scale(isA?.8+.34*pop:1,isA?.8+.34*pop:1);stW();c2.fillStyle=isA?acc.col:(isP&&acc.k!=='n'?acc.col:'#FFF');c2.fillText(w.word,0,0);}
      else if(sc.style==='slideUp'){const offY=isA?(1-easeOut(clamp(wp*3.2)))*28*S:(isP?0:16*S);c2.globalAlpha*=(isA||isP)?1:.28;c2.translate(cx,y+offY);stW();c2.fillStyle=isA?(acc.k!=='n'?acc.col:sc.accent):'#FFF';c2.fillText(w.word,0,0);}
      else if(sc.style==='neon'){c2.translate(cx,y);if(isA){c2.shadowColor=acc.col;c2.shadowBlur=26*S;}stW();c2.fillStyle=isA?acc.col:(isP&&acc.k!=='n'?acc.col:'#FFF');c2.fillText(w.word,0,0);c2.shadowBlur=0;}
      else if(sc.style==='marker'){c2.translate(cx,y);if(isA||isP){const mw=isA?(w.w+18*S)*easeOut(clamp(wp*2.2)):w.w+18*S;c2.save();c2.rotate(-0.025);c2.fillStyle=acc.k==='r'?'rgba(255,59,78,.85)':acc.k==='g'?'rgba(46,230,107,.78)':'rgba(255,212,0,.85)';rrect(c2,-w.w/2-9*S,-fs*.48,mw,fs*.98,8*S);c2.fill();c2.restore();}c2.fillStyle=(isA||isP)?(acc.k==='r'?'#FFF':'#0e0e11'):'rgba(255,255,255,.85)';if(!isA&&!isP)stW();c2.fillText(w.word,0,2*S);}
      else if(sc.style==='blurIn'){const bl=isA?Math.max(0,(1-clamp(wp*2.8))*12):(!isP?6:0);c2.translate(cx,y);if(bl>.6&&!scrubRes&&typeof c2.filter==='string')c2.filter=`blur(${bl.toFixed(1)}px)`;c2.globalAlpha*=(isA||isP)?1:.42;stW();c2.fillStyle=isA?acc.col:'#FFF';c2.fillText(w.word,0,0);c2.filter='none';}
      else if(sc.style==='scaleLine'){c2.translate(cx,y);c2.scale(isA?1.12:1,isA?1.12:1);stW();c2.fillStyle=isA?acc.col:'#FFF';c2.fillText(w.word,0,0);}
      else if(sc.style==='stamp'){const scS=isA?(1.55-.55*pop):1;c2.translate(cx,y);c2.rotate(isA&&acc.k!=='n'?-.04:0);c2.scale(scS,scS);stW();c2.fillStyle=isA?(acc.k==='n'?sc.accent:acc.col):(isP?'#FFF':'rgba(255,255,255,.45)');c2.fillText(w.word,0,0);}
      else if(sc.style==='wave'){const wy=Math.sin(t*11+w.idx*.9)*(isA?10:4)*S;c2.translate(cx,y+wy);stW();c2.fillStyle=isA?acc.col:'#FFF';c2.fillText(w.word,0,0);}
      else if(sc.style==='ghost'){c2.translate(cx,y);c2.globalAlpha*=(isA||isP)?1:.24;stW();c2.fillStyle=isA?acc.col:'#FFF';c2.fillText(w.word,0,0);}
      else if(sc.style==='dualColor'){c2.translate(cx,y);stW();c2.fillStyle=isA?acc.col:(w.idx%2===0?'#FFFFFF':sc.accent);c2.fillText(w.word,0,0);}
      else if(sc.style==='typewriter'){if(isA||isP){c2.translate(cx,y);stW();c2.fillStyle=acc.k!=='n'?acc.col:'#FFF';c2.fillText(w.word,0,0);}}
      else if(sc.style==='karaoke'){c2.translate(cx,y);stW();c2.fillStyle=(isA||isP)?(acc.k!=='n'?acc.col:sc.accent):'rgba(255,255,255,.46)';c2.fillText(w.word,0,0);}
      else if(EXTRA_CAP_STYLES[sc.style]?.pro){drawProGlowWord(c2,EXTRA_CAP_STYLES[sc.style],w,cx,y,fs,t,wp,isA,isP,acc,sc,S);}else if(EXTRA_CAP_STYLES[sc.style]){drawExtraCapWord(c2,EXTRA_CAP_STYLES[sc.style],w,cx,y,fs,t,wp,isA,isP,acc,sc,S,stW);}
      else{c2.translate(cx,y);if(sc.style!=='box'){stW();}c2.fillStyle=(sc.style==='box'&&isA)?acc.col:(acc.k!=='n'?acc.col:'#FFF');c2.fillText(w.word,0,0);}
      c2.restore();x+=w.w+spW;
    });
  });
  c2.restore();if(regHits)hitBoxes.push({kind:'sub',id:cue.id,x:W/2-boxW/2,y:baseCY-lines.length*lh/2,w:boxW,h:lines.length*lh,label:'Subtitle'});
}
