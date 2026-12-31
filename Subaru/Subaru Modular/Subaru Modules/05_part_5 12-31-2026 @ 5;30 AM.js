function selectItem(kind,id,shId,addMulti){
  if(addMulti&&sel.id&&sel.id!==id){sel.extraIds=sel.extraIds||[];if(!sel.extraIds.includes(id))sel.extraIds.push(id);}
  else sel={kind,id,shId:shId||activeShotId,extraIds:[],extraRefs:[]};
  if(shId)activeShotId=shId;if(_cropMode&&kind!=='shot'&&!(kind==='ov'&&getOv(shId||activeShotId,id)?.type==='image')){_cropMode=false;updCropBtn();}renderVarBar();
}
function renderScopeSel(){
  const s=$('scopeSel');s.innerHTML=`<option value="full">Full Video (${state.shots.length})</option>`+state.shots.map(sh=>`<option value="${sh.id}">${esc(sh.name)} [${sh.active}]</option>`).join('');s.value=viewScope;
  $('scopeBackBtn').style.display=viewScope==='full'?'none':'inline-flex';
}
function renderVarBar(){
  const sh=getShot(activeShotId)||state.shots[0];if(!sh)return;
  $('varBar').innerHTML=Object.keys(sh.variants).map(k=>`<button class="btn-xs ${sh.active===k?'btn-gold':''}" onclick="setVar('${sh.id}','${k}')">${k}</button>`).join('');
}
function setScope(sc){stopAll();firedSfx={};viewScope=sc;if(sc!=='full'){const s=getShot(sc);if(s){activeShotId=s.id;sel={kind:'shot',id:s.id,shId:s.id,extraIds:[]};currentT=s.start+.05;}}refreshAll();}
function goTo(t,kind,id){stopAll();firedSfx={};const r=getScopeRange();currentT=clamp(t,r.s,r.e);const sh=curShotAt(currentT);if(sh)activeShotId=sh.id;if(kind&&id)selectItem(kind,id,kind==='shot'?id:sh?.id,false);renderTimeline();renderInsp();reqRender();}
function bgSet(shId,k,v){const s=getShot(shId);if(!s)return;getActVar(s).bg[k]=v;scheduleSave();reqRender();}
function ovSet(shId,ovId,k,v,ref=0){const o=getOv(shId,ovId);if(!o)return;if(ref)pushUndo();o[k]=v;scheduleSave();reqRender();if(ref){renderTimeline();renderInsp();}}
function vfxSet(shId,vxId,k,v,ref=0){const vr=getActVar(getShot(shId)),vx=vr?.vfx.find(x=>x.id===vxId);if(!vx)return;if(ref)pushUndo();vx[k]=v;scheduleSave();reqRender();if(ref)renderInsp();}
function delVfx(shId,vxId){const vr=getActVar(getShot(shId));if(!vr)return;pushUndo();vr.vfx=vr.vfx.filter(x=>x.id!==vxId);renderInsp();reqRender();}
function sfxSet(shId,sxId,k,v,ref=0){const vr=getActVar(getShot(shId)),sx=vr?.sfx.find(x=>x.id===sxId);if(!sx)return;if(ref)pushUndo();sx[k]=v;scheduleSave();if(ref){renderTimeline();renderInsp();}}
function updShotTime(shId,k,val){const s=getShot(shId);if(!s)return;pushUndo();s[k]=k==='start'?Math.max(0,val):Math.max(s.start+.2,val);if(s.end<=s.start+.1)s.end=+(s.start+.2).toFixed(2);state.dur=Math.max(state.dur,...state.shots.map(x=>x.end));state.shots.sort((a,b)=>a.start-b.start);scheduleSave();renderTimeline();renderInsp();reqRender();}
function delShotById(shId){if(state.shots.length<=1){setStatus('Need at least 1 shot.');return;}pushUndo();state.shots=state.shots.filter(s=>s.id!==shId);if(viewScope===shId)viewScope='full';activeShotId=state.shots[0].id;sel={kind:'shot',id:activeShotId,shId:activeShotId,extraIds:[]};if(mainMagnet)rippleShots();scheduleSave();refreshAll();}
function fitToVO(){const vos=getVoClips();if(!vos.length){setStatus('No VO linked.');return;}const end=Math.max(...vos.map(c=>c.start+c.dur));pushUndo();state.dur=Math.max(3,Math.ceil(end*10)/10);scheduleSave();renderTimeline();renderInsp();setStatus('Duration fitted to '+state.dur+'s');}
function addCustomSfx(aid){const m=mediaPool[aid];if(!m)return;const sh=curShotAt(currentT)||getShot(activeShotId)||state.shots[0];if(!sh)return;pushUndo();const sx=mkSfx({source:'custom',assetId:aid,name:m.name,off:+Math.max(0,currentT-sh.start).toFixed(2),vol:.9});getActVar(sh).sfx.push(sx);selectItem('sfx',sx.id,sh.id,false);renderTimeline();renderInsp();playSFXItem(sx);}
function countSyl(w){
  const s=String(w||'').toLowerCase().trim();
  if(/^\$?\d+[.,]\d+[kmb%]?$/.test(s))return 4+(s.includes('%')?2:0);
  if(/^\$?\d+[kmb%]?$/.test(s)){const d=s.replace(/\D/g,'').length;return Math.max(1,Math.min(5,d))+(s.includes('%')?2:0)+(s.includes('$')?1:0);}
  const clean=s.replace(/[^a-z]/g,'');if(!clean)return 1;
  if(clean==='mrbeast')return 2;
  if(clean.length<=2)return 1;
  const m=clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/,'').replace(/^y/,'').match(/[aeiouy]{1,2}/g);
  return Math.max(1,m?m.length:1);
}
function wordWeightSmart(w){
  const s=String(w||'').trim();
  let wt=countSyl(s)*2.2+Math.max(1,s.replace(/[^a-z0-9]/gi,'').length)*0.32;
  if(/[,.!?;:\-\u2014]$/.test(s))wt+=1.8;
  return wt;
}
function autoWordsCue(cid){
  const c=state.cues.find(x=>x.id===cid);if(!c)return;
  const ws=c.text.split(/\s+/).filter(Boolean);if(!ws.length)return;
  pushUndo();const wt=ws.map(wordWeightSmart),sum=wt.reduce((a,b)=>a+b,0);let cur=c.start;
  c.words=ws.map((w,i)=>{const d=((c.end-c.start)*wt[i])/Math.max(1,sum),o={w,s:+cur.toFixed(3),e:+(cur+d).toFixed(3)};cur+=d;return o;});
  state.subCfg.rawSrt=cuesToWordSRT(state.cues);renderInsp();renderTimeline();setStatus('Built '+c.words.length+' syllable-timed words');
}
function syncAllSubsWaveform(){
  if(!state.cues.length){setStatus('No subtitles to sync.');return;}
  pushUndo();
  const vos=getVoClips(),voC=vos[0],m=voC&&mediaPool[voC.assetId],buf=m?.buf||null;
  const hop=0.01;let env=null,voStart=0,voIn=0,thr=0.01;
  if(buf){
    const d=buf.getChannelData(0),sr=buf.sampleRate,hopS=Math.max(1,Math.floor(sr*hop)),n=Math.floor(d.length/hopS);
    env=new Float32Array(n);const sorted=[];
    for(let i=0;i<n;i++){let sum=0,s0=i*hopS;for(let j=0;j<hopS&&s0+j<d.length;j++){const v=d[s0+j];sum+=v*v;}const rms=Math.sqrt(sum/hopS);env[i]=rms;if(i%4===0)sorted.push(rms);}
    sorted.sort((a,b)=>a-b);const p15=sorted[Math.floor(sorted.length*.15)]||0,p90=sorted[Math.floor(sorted.length*.9)]||.1;
    thr=Math.max(.006,p15+(p90-p15)*.14);voStart=voC.start||0;voIn=voC.inT||0;
  }
  const envAt=gt=>{if(!env)return 0;const i=Math.floor(((gt-voStart)+voIn)/hop);return(i>=0&&i<env.length)?env[i]:0;};
  let synced=0;
  state.cues.forEach(c=>{
    if(c.disabled)return;
    const ws=c.text.split(/\s+/).filter(Boolean);if(!ws.length)return;
    let cS=c.start,cE=c.end;
    if(env){
      const maxTrim=Math.min(.32,(cE-cS)*.25);
      while(cS<c.start+maxTrim&&envAt(cS)<thr)cS+=hop;
      while(cE>c.end-maxTrim&&envAt(cE)<thr)cE-=hop;
      cS=Math.max(0,cS-.02);cE=Math.max(cS+.12,cE+.03);
      c.start=+(cS.toFixed(3));c.end=+(cE.toFixed(3));
    }
    const wt=ws.map(wordWeightSmart),sum=wt.reduce((a,b)=>a+b,0),dur=Math.max(.1,cE-cS);
    const bounds=[cS];let acc=0;
    for(let i=0;i<ws.length-1;i++){
      acc+=wt[i];let expT=cS+(acc/sum)*dur;
      if(env){
        const avgD=dur/ws.length,rad=Math.min(.14,avgD*.42);
        let bestT=expT,bestScore=1e9;
        for(let tt=expT-rad;tt<=expT+rad;tt+=hop){
          if(tt<=bounds[i]+.045||tt>=cE-.045*(ws.length-1-i))continue;
          const distPen=Math.abs(tt-expT)*.06,sc=envAt(tt)+distPen;
          if(sc<bestScore){bestScore=sc;bestT=tt;}
        }
        expT=bestT;
      }
      bounds.push(Math.max(bounds[i]+.04,Math.min(cE-.04*(ws.length-1-i),expT)));
    }
    bounds.push(cE);
    c.words=ws.map((w,i)=>({w,s:+(bounds[i].toFixed(3)),e:+(bounds[i+1].toFixed(3))}));
    synced++;
  });
  state.cues.sort((a,b)=>a.start-b.start);
  state.subCfg.rawSrt=cuesToWordSRT(state.cues);
  scheduleSave();refreshAll();
  setStatus(buf?`Waveform ms-synced ${synced} cues!`:`Syllable-synced ${synced} cues (add VO for waveform sync).`);
}
let _tapSync={on:false,scope:'cue',cueId:null,items:[],pos:0};
function startTapSync(scope,cueId=null){
  stopAll();const items=[];
  if(scope==='cue'){
    const c=state.cues.find(x=>x.id===cueId);if(!c)return;
    c.text.split(/\s+/).filter(Boolean).forEach((w,wi)=>items.push({cueId:c.id,wi,w,s:0,e:0,origEnd:c.end}));
    if(!items.length)return;
    _tapSync={on:true,scope:'cue',cueId:c.id,items,pos:0};
    renderInsp();runPlay({startT:Math.max(0,c.start-.12),endT:Math.min(state.dur,c.end+1.2),allowSFX:false,onDone:()=>stopTapSync()});
  }else{
    state.cues.filter(c=>!c.disabled).sort((a,b)=>a.start-b.start).forEach(c=>{
      c.text.split(/\s+/).filter(Boolean).forEach((w,wi)=>items.push({cueId:c.id,wi,w,s:0,e:0,origEnd:c.end}));
    });
    if(!items.length){setStatus('No cues to tap-sync.');return;}
    _tapSync={on:true,scope:'all',cueId:null,items,pos:0};
    renderLib();runPlay({startT:0,endT:state.dur,allowSFX:false,onDone:()=>stopTapSync()});
  }
  setStatus('Tap-Sync ON - click TAP button (or Space) on each word!');
}
function tapSyncHit(){
  if(!_tapSync.on)return;
  const i=_tapSync.pos,it=_tapSync.items[i];if(!it){stopTapSync();return;}
  const nowT=+clamp(currentT,0,state.dur).toFixed(3);
  it.s=nowT;
  if(i>0){const _pr=_tapSync.items[i-1];const _cap=(_pr.cueId!==it.cueId&&_pr.origEnd)?Math.min(nowT,Math.max(_pr.s+.06,_pr.origEnd+.15)):nowT;_pr.e=Math.max(_pr.s+.04,_cap);}
  _tapSync.pos++;
  if(_tapSync.pos>=_tapSync.items.length){it.e=+Math.min(state.dur,nowT+.35).toFixed(3);stopTapSync();return;}
  const next=_tapSync.items[_tapSync.pos];
  const btn=$('tapBigBtnCue')||$('tapBigBtnAll');
  if(btn)btn.textContent=`TAP: "${next.w}" (${_tapSync.pos+1}/${_tapSync.items.length})`;
}
function stopTapSync(){
  if(!_tapSync.on)return;
  const data=_tapSync.items.slice(0,_tapSync.pos);
  _tapSync.on=false;stopAll();
  if(data.length){
    pushUndo();
    const byCue={};data.forEach(x=>{(byCue[x.cueId]=byCue[x.cueId]||[]).push(x);});
    Object.entries(byCue).forEach(([cid,arr])=>{
      const c=state.cues.find(q=>q.id===cid);if(!c)return;
      arr.forEach((x,k)=>{if(!x.e||x.e<=x.s)x.e=k<arr.length-1?Math.max(x.s+.04,arr[k+1].s):+Math.max(x.s+.15,c.end).toFixed(3);});
      c.words=arr.map(x=>({w:x.w,s:x.s,e:x.e}));
      c.start=c.words[0].s;c.end=Math.max(c.start+.1,c.words[c.words.length-1].e);
    });
    state.cues.sort((a,b)=>a.start-b.start);
    state.subCfg.rawSrt=cuesToWordSRT(state.cues);
    scheduleSave();setStatus(`Tap-synced ${data.length} word(s) to the ms!`);
  }
  refreshAll();
}
function ovExtraFields(sh,ov){
  const t=ov.type;let out='';
  if(['counter_pill','stat_card','bar_compare','line_card','donut_card'].includes(t))out+=`<div class="g3"><label>Prefix<input type="text" value="${esc(ov.prefix||'')}" onchange="ovSet('${sh.id}','${ov.id}','prefix',this.value,1)"/></label><label>Suffix<input type="text" value="${esc(ov.suffix||'')}" onchange="ovSet('${sh.id}','${ov.id}','suffix',this.value,1)"/></label><label>Decimals<input type="number" min="0" max="4" value="${ov.dec??0}" onchange="ovSet('${sh.id}','${ov.id}','dec',+this.value,1)"/></label></div>`;
  if(['bar_compare','split_compare','headline_card','redacted_card'].includes(t))out+=`<div class="g2"><label>Label 1<input type="text" value="${esc(ov.label1||'')}" onchange="ovSet('${sh.id}','${ov.id}','label1',this.value,1)"/></label><label>Label 2<input type="text" value="${esc(ov.label2||'')}" onchange="ovSet('${sh.id}','${ov.id}','label2',this.value,1)"/></label></div>`;
  if(t==='bar_compare')out+=`<label>Val 2<input type="number" step="0.1" value="${ov.val2??0}" onchange="ovSet('${sh.id}','${ov.id}','val2',+this.value,1)"/></label>`;
  if(['highlighter','circle_mark','split_compare'].includes(t))out+=`<div class="g2"><label><span class="lr">Width <span class="lv">${ov.w||68}%</span></span><input type="range" min="10" max="100" value="${ov.w||68}" onpointerdown="armSliderUndo()" oninput="fireSliderUndo();ovSet('${sh.id}','${ov.id}','w',+this.value);this.parentNode.querySelector('.lv').textContent=this.value+'%'" onchange="scheduleSave()"/></label><label><span class="lr">Height <span class="lv">${ov.h||64}</span></span><input type="range" min="18" max="900" value="${ov.h||64}" onpointerdown="armSliderUndo()" oninput="fireSliderUndo();ovSet('${sh.id}','${ov.id}','h',+this.value);this.parentNode.querySelector('.lv').textContent=this.value" onchange="scheduleSave()"/></label></div>`;
  if(t==='custom_plugin')out+=`<label>Plugin Function Name<input type="text" value="${esc(ov.fn||ov.text||'')}" onchange="ovSet('${sh.id}','${ov.id}','fn',this.value,1)"/></label>`;
  return out;
}
function audClipSet(kind,id,k,v){if(kind==='vo')materializeVoClips();else materializeBgmClips();const ls=kind==='vo'?state.audioCfg.voClips:state.audioCfg.bgmClips,c=ls.find(x=>x.id===id);if(!c)return;c[k]=v;if(k==='start'||k==='dur'||k==='inT')renderTimeline();scheduleSave();}
function updSil(id,k,v){const s=state.audioCfg.silences.find(x=>x.id===id);if(s){pushUndo();s[k]=v;renderTimeline();}}
function assignShotMedia(shId,aid){const s=getShot(shId);if(!s)return;pushUndo();if(state.syncMediaABC)Object.values(s.variants).forEach(v=>v.bg.assetId=aid);else getActVar(s).bg.assetId=aid;renderLib();renderTimeline();reqRender();}
function assignAudioAt(aid,lane,atT,lIdx=0,replaceMain=false){const m=mediaPool[aid];if(!m)return;pushUndo();const ln=Math.max(0,+lIdx||0);if(lane==='bgm'){state.audioCfg.bgmAssetId=aid;if(replaceMain){state.audioCfg.bgmClips=[];}else materializeBgmClips();state.audioCfg.bgmClips.push(mkAudClip({assetId:aid,name:m.name,start:+Math.max(0,atT).toFixed(2),inT:state.audioCfg.bgmOffset||0,dur:Math.min(m.dur||state.dur,state.dur),fadeIn:state.audioCfg.bgmFadeIn||0,fadeOut:state.audioCfg.bgmFadeOut||0,lane:ln}));}else{state.audioCfg.voAssetId=aid;if(replaceMain){state.audioCfg.voClips=[];}else materializeVoClips();state.audioCfg.voClips.push(mkAudClip({assetId:aid,name:m.name,start:+Math.max(0,atT).toFixed(2),inT:0,dur:m.dur||5,lane:ln}));state.dur=Math.max(state.dur,atT+(m.dur||0));}renderTimeline();renderInsp();setStatus('Linked '+m.name);}
function setVar(shId,k){const s=getShot(shId);if(!s||!s.variants[k])return;pushUndo();s.active=k;activeShotId=shId;firedSfx={};refreshAll();}
function forkVar(shId){const s=getShot(shId);if(!s)return;pushUndo();const nk='DEFGHIJ'.split('').find(l=>!s.variants[l])||uid('V');const c=clone(getActVar(s));c.label=nk;s.variants[nk]=c;s.active=nk;refreshAll();}
function resetShotBg(shId){const s=getShot(shId);if(!s)return;pushUndo();Object.assign(getActVar(s).bg,{panX:0,panY:0,zoom:1.04,cardY:37,cardRot:0,blur:0,tintAmt:0,motion:'none',cropT:0,cropR:0,cropB:0,cropL:0});renderInsp();reqRender();}
function addShot(){pushUndo();const e=state.shots.length?state.shots[state.shots.length-1].end:0,s={id:uid('sh'),name:'Shot '+(state.shots.length+1),start:+e.toFixed(2),end:+(e+3.5).toFixed(2),active:'A',disabled:false,grp:null,notes:'',assetHint:'',expectedFile:'',variants:{A:mkVar('A'),B:mkVar('B',{sat:20,bri:72}),C:mkVar('C',{mode:'card',fit:'contain'})}};state.shots.push(s);if(s.end>state.dur)state.dur=s.end;activeShotId=s.id;selectItem('shot',s.id,s.id,false);refreshAll();}
function rippleShots(){pushUndo();state.shots.sort((a,b)=>a.start-b.start);let cur=state.shots[0]?.start||0;state.shots.forEach(s=>{const d=Math.max(.2,s.end-s.start);s.start=+cur.toFixed(3);s.end=+(cur+d).toFixed(3);cur=s.end;});state.dur=Math.max(state.dur,cur);renderTimeline();reqRender();}
function addOvAt(type,t,lane=0){const sh=state.shots.find(s=>t>=s.start&&t<s.end)||getShot(activeShotId)||state.shots[0];if(!sh)return;pushUndo('Add '+type);const defs={image:{name:'Image PiP',w:76,y:42,sub:'card',bgColor:'#F5F2EA'},split_compare:{name:'Split VS',w:92,h:460,label1:'LEFT',label2:'RIGHT',text:'VS',sub:'lr',y:40},bullet_list:{name:'List',text:'Item 1|Item 2|Item 3',y:42,color:'#2EE66B'},timeline_steps:{name:'Steps',text:'1:A|2:B|3:C',y:42},headline_card:{name:'Headline',text:'HEADLINE',sub:'PAGE TWO',y:38},redacted_card:{name:'Redacted',text:'CLASSIFIED',y:42}};const pre=OV_PRESET_MAP[type]||null,realTp=pre?pre.type:type,o=mkOv(Object.assign({type:realTp,name:pre?.name||type,lane:Math.max(0,+lane||0),off:+Math.max(0,t-sh.start).toFixed(2),dur:Math.min(3,sh.end-Math.max(sh.start,t))},defs[realTp]||{},pre||{}));getActVar(sh).overlays.push(o);activeShotId=sh.id;selectItem('ov',o.id,sh.id,false);refreshAll();}
function addSfxAt(k,t,lane=0){const sh=state.shots.find(s=>t>=s.start&&t<s.end)||getShot(activeShotId)||state.shots[0];if(!sh)return;pushUndo();const s=mkSfx({kind:k,name:k.toUpperCase(),lane:Math.max(0,+lane||0),off:+Math.max(0,t-sh.start).toFixed(2),vol:.85});getActVar(sh).sfx.push(s);selectItem('sfx',s.id,sh.id,false);renderTimeline();playBuiltinSFX(k,.85);}
function addVfxAt(type,t,lane=0){const sh=state.shots.find(s=>t>=s.start&&t<s.end)||getShot(activeShotId)||state.shots[0];if(!sh)return;pushUndo();const v=mkVfx({type,name:type,lane:Math.max(0,+lane||0),off:+Math.max(0,t-sh.start).toFixed(2),dur:Math.min(1.5,Math.max(.35,sh.end-Math.max(sh.start,t))),intensity:20});getActVar(sh).vfx.push(v);activeShotId=sh.id;selectItem('fx',v.id,sh.id,false);refreshAll();setStatus('Added Effect: '+type);}
function moveOvLayer(shId,ovId,dir){const vr=getActVar(getShot(shId));if(!vr)return;const i=vr.overlays.findIndex(o=>o.id===ovId),j=i+dir;if(i<0||j<0||j>=vr.overlays.length)return;pushUndo();const t=vr.overlays[i];vr.overlays[i]=vr.overlays[j];vr.overlays[j]=t;reqRender();setStatus(dir>0?'Moved front':'Moved back');}
function copyOvToAll(shId,ovId){const sh=getShot(shId),ov=getOv(shId,ovId);if(!ov)return;pushUndo();Object.entries(sh.variants).forEach(([k,v])=>{if(k!==sh.active){const c=clone(ov);c.id=uid('ov');v.overlays.push(c);}});setStatus('Copied to A/B/C');}
function applyTransCur(tr){const sh=getShot(activeShotId);if(!sh)return;pushUndo();getActVar(sh).bg.trans=tr;renderTimeline();reqRender();setStatus('Transition: '+tr);}
function applyTransAll(){const sh=getShot(activeShotId)||state.shots[0];if(!sh)return;const bg=getActVar(sh).bg;pushUndo();state.shots.forEach(s=>{const b=getActVar(s).bg;b.trans=bg.trans;b.transDur=bg.transDur;b.transEase=bg.transEase;b.transSfx=bg.transSfx;b.transVol=bg.transVol;});renderTimeline();setStatus('Applied transition to all shots!');}
function addKF(kind,id,prop,val,shId=null){const sh=getShot(shId||id);if(!sh)return;pushUndo();if(kind==='shot'){const bg=getActVar(sh).bg;bg.kfs=bg.kfs||[];bg.kfs.push({t:+Math.max(0,currentT-sh.start).toFixed(3),prop,v:+val,ease:'smooth'});}else{const o=getOv(sh.id,id);if(o){o.kfs=o.kfs||[];o.kfs.push({t:+Math.max(0,currentT-sh.start-o.off).toFixed(3),prop,v:+val,ease:'smooth'});}}scheduleSave();renderTimeline();renderInsp();setStatus('Keyframe @ '+prop);}
function addMarker(altCol){pushUndo();const c=altCol?MARK_COLS[state.markers.length%MARK_COLS.length]:'#FFD400';state.markers.push({id:uid('mk'),t:+currentT.toFixed(3),label:'M'+(state.markers.length+1),color:c});renderTimeline();}
function jumpMarker(dir){const ms=state.markers.slice().sort((a,b)=>a.t-b.t);if(!ms.length)return;const m=dir>0?ms.find(x=>x.t>currentT+.05):ms.reverse().find(x=>x.t<currentT-.05);if(m)goTo(m.t);}
function toggleDisableSel(){if(sel.kind==='shot'){const s=getShot(sel.id);if(s){pushUndo();s.disabled=!s.disabled;}}else if(sel.kind==='fx'){const x=getActVar(getShot(sel.shId))?.vfx.find(q=>q.id===sel.id);if(x){pushUndo();x.disabled=!x.disabled;}}else if(sel.kind==='ov'){const o=getOv(sel.shId,sel.id);if(o){pushUndo();o.disabled=!o.disabled;}}else if(sel.kind==='sub'){const c=state.cues.find(x=>x.id===sel.id);if(c){pushUndo();c.disabled=!c.disabled;}}else if(sel.kind==='vo'||sel.kind==='bgm'){const ls=sel.kind==='vo'?getVoClips():getBgmClips(),c=ls.find(x=>x.id===sel.id);if(c){pushUndo();c.disabled=!c.disabled;}}renderTimeline();reqRender();}
function freezeFrame(){const sh=curShotAt(currentT);if(!sh)return;const d=canvas.toDataURL('image/png');fetch(d).then(r=>r.blob()).then(async blob=>{const f=new File([blob],`freeze_${currentT.toFixed(1)}s.png`,{type:'image/png'});const b=new Set(Object.keys(mediaPool));await addFiles([f]);const nid=Object.keys(mediaPool).find(k=>!b.has(k));if(nid){pushUndo();const fSh={id:uid('sh'),name:'Freeze Frame',start:+currentT.toFixed(2),end:+(currentT+2).toFixed(2),active:'A',disabled:false,grp:null,variants:{A:mkVar('A',{assetId:nid,ken:0})}};state.shots.push(fSh);state.shots.sort((a,b)=>a.start-b.start);state.dur=Math.max(state.dur,fSh.end);refreshAll();setStatus('Inserted freeze frame!');}});}
const r3=v=>Math.round(v*1000)/1000;
function splitOvAt(sh,ov,t){
  const vr=getActVar(sh),s0=sh.start+(ov.off||0),effD=Math.min(ov.dur??99,Math.max(.04,sh.end-s0)),s1=s0+effD;
  if(t<=s0+.05||t>=s1-.05)return null;
  const ld=r3(t-s0),rd=r3(s1-t),p2=clone(ov);
  p2.id=uid('ov');p2.name=(ov.name||'GFX')+' (2)';p2.off=r3((ov.off||0)+ld);p2.dur=rd;
  p2.tOff=r3((ov.tOff||0)+ld);p2.inT=r3((ov.inT||0)+ld);p2.anim='none';p2.inTrans='';ov.outTrans='';
  if(Array.isArray(ov.kfs)){p2.kfs=ov.kfs.filter(k=>k.t>=ld).map(k=>({...k,t:r3(k.t-ld)}));ov.kfs=ov.kfs.filter(k=>k.t<ld);}
  ov.dur=ld;const idx=vr.overlays.indexOf(ov);vr.overlays.splice(idx+1,0,p2);return p2;
}
function splitSfxAt(sh,sx,t){
  const vr=getActVar(sh),s0=sh.start+(sx.off||0),d=getSfxDur(sx),s1=s0+d;
  if(t<=s0+.04||t>=s1-.04)return null;
  const ld=r3(t-s0),rd=r3(s1-t),p2=clone(sx);
  p2.id=uid('sx');p2.name=(sx.name||'SFX')+' (2)';p2.off=r3((sx.off||0)+ld);p2.inT=r3((sx.inT||0)+ld);p2.dur=rd;
  sx.dur=ld;sx.fadeOut=Math.max(.008,sx.fadeOut||0);p2.fadeIn=Math.max(.008,p2.fadeIn||0);const idx=vr.sfx.indexOf(sx);vr.sfx.splice(idx+1,0,p2);return p2;
}
function splitVfxAt(sh,vx,t){
  const vr=getActVar(sh),s0=sh.start+(vx.off||0),d=Math.max(.08,vx.dur||.45),s1=s0+d;
  if(t<=s0+.04||t>=s1-.04)return null;
  const ld=r3(t-s0),rd=r3(s1-t),p2=clone(vx);
  p2.id=uid('vx');p2.name=(vx.name||'FX')+' (2)';p2.off=r3((vx.off||0)+ld);p2.dur=rd;
  vx.dur=ld;const idx=vr.vfx.indexOf(vx);vr.vfx.splice(idx+1,0,p2);return p2;
}
function splitCueAt(c,t){
  if(t<=c.start+.06||t>=c.end-.06)return null;
  let wL=null,wR=null,tL=c.text,tR=c.text;
  if(Array.isArray(c.words)&&c.words.length>1){
    let cutI=c.words.findIndex(w=>w.s>=t);if(cutI===-1)cutI=c.words.length-1;if(cutI===0)cutI=1;
    wL=c.words.slice(0,cutI).map(w=>({...w,e:r3(Math.min(w.e,t))}));
    wR=c.words.slice(cutI).map(w=>({...w,s:r3(Math.max(w.s,t))}));
    tL=wL.map(w=>w.w).join(' ');tR=wR.map(w=>w.w).join(' ');
  }else{
    const ws=c.text.split(/\s+/).filter(Boolean);
    if(ws.length>1){const k=clamp(Math.round(ws.length*((t-c.start)/(c.end-c.start))),1,ws.length-1);tL=ws.slice(0,k).join(' ');tR=ws.slice(k).join(' ');}
  }
  const c2={id:uid('sub'),start:r3(t),end:r3(c.end),text:tR,disabled:Boolean(c.disabled),grp:c.grp||null,...(wR?{words:wR}:{})};
  c.end=r3(t);c.text=tL;if(wL)c.words=wL;else delete c.words;
  state.cues.push(c2);state.cues.sort((a,b)=>a.start-b.start);state.subCfg.rawSrt=cuesToWordSRT(state.cues);return c2;
}
function splitAudArr(arr,t,pfx){
  const c=arr.find(x=>t>x.start+.05&&t<x.start+x.dur-.05);if(!c)return null;
  const ld=r3(t-c.start),rd=r3(c.dur-ld),c2=mkAudClip({...c,id:uid(pfx),name:(c.name||'Audio')+' (2)',start:r3(t),inT:r3((c.inT||0)+ld),dur:rd,fadeIn:.015});
  c.dur=ld;c.fadeOut=Math.max(.008,c.fadeOut||0);c2.fadeIn=Math.max(.008,c2.fadeIn||0);arr.push(c2);arr.sort((a,b)=>a.start-b.start);return c2;
}
function splitShotOnly(sh,t){
  if(!sh||t<=sh.start+.12||t>=sh.end-.12)return null;
  const off=r3(t-sh.start),rSh=clone(sh);rSh.id=uid('sh');rSh.name=sh.name+' (2)';rSh.start=r3(t);
  Object.values(sh.variants).forEach(v=>{
    const oL=[],vL=[],sL=[];
    v.overlays.forEach(o=>{const oD=Math.min(o.dur??99,Math.max(.02,(sh.end-sh.start)-o.off));if(o.off<off)oL.push({...o,dur:r3(Math.min(oD,off-o.off)),outTrans:(o.off+oD>off?'':o.outTrans),...(Array.isArray(o.kfs)?{kfs:o.kfs.filter(k=>k.t<off-o.off)}:{})});});
    v.vfx.forEach(x=>{if(x.off<off)vL.push({...x,dur:r3(Math.min(x.dur||.45,off-x.off))});});
    v.sfx.forEach(s=>{const d=getSfxDur(s);if(s.off<off)sL.push({...s,dur:r3(Math.min(d,off-s.off))});});
    v.overlays=oL;v.vfx=vL;v.sfx=sL;
  });
  Object.values(rSh.variants).forEach(v=>{
    v.bg.trim=r3((v.bg.trim||0)+off*(v.bg.speed||1));
    const oR=[],vR=[],sR=[];
    v.overlays.forEach(o=>{const oD=Math.min(o.dur??99,Math.max(.02,(sh.end-sh.start)-o.off)),oE=o.off+oD;if(oE>off){const ns=Math.max(0,o.off-off),shf=Math.max(0,off-o.off);oR.push({...o,id:uid('ov'),off:r3(ns),dur:r3(oE-Math.max(o.off,off)),tOff:r3((o.tOff||0)+shf),inT:r3((o.inT||0)+shf),anim:shf>0?'none':o.anim,inTrans:(shf>0?'':o.inTrans),...(Array.isArray(o.kfs)?{kfs:o.kfs.filter(k=>k.t>=shf).map(k=>({...k,t:r3(k.t-shf)}))}:{})});}});
    v.vfx.forEach(x=>{const xE=x.off+(x.dur||.45);if(xE>off)vR.push({...x,id:uid('vx'),off:r3(Math.max(0,x.off-off)),dur:r3(xE-Math.max(x.off,off))});});
    v.sfx.forEach(s=>{const d=getSfxDur(s),sE=s.off+d;if(sE>off){const shf=Math.max(0,off-s.off);sR.push({...s,id:uid('sx'),off:r3(Math.max(0,s.off-off)),inT:r3((s.inT||0)+shf),dur:r3(sE-Math.max(s.off,off))});}});
    v.overlays=oR;v.vfx=vR;v.sfx=sR;
  });
  _v89SplitShotTracks(sh,rSh,off);sh.end=r3(t);state.shots.push(rSh);state.shots.sort((a,b)=>a.start-b.start);return rSh;
}
function splitAtPlayhead(allTracks=false){
  const t=r3(currentT);let hit=0,what=[];
  if(allTracks){
    pushUndo();
    const sh=curShotAt(t);if(sh&&splitShotOnly(sh,t)){hit++;what.push('shot');}
    materializeVoClips();if(splitAudArr(state.audioCfg.voClips,t,'vo')){hit++;what.push('VO');}
    materializeBgmClips();if(splitAudArr(state.audioCfg.bgmClips,t,'bgm')){hit++;what.push('BGM');}
    const c=state.cues.find(x=>t>x.start+.06&&t<x.end-.06);if(c&&splitCueAt(c,t)){hit++;what.push('sub');}if(_v88SplitExtraAll(t,sh)){hit++;what.push('FX/SFX');}
    if(!hit){undoStack.pop();updUndoUI();setStatus('Nothing crossing '+t.toFixed(2)+'s to split.');return;}
    refreshAll();setStatus('Split ALL ('+what.join(', ')+') @ '+t.toFixed(2)+'s');return;
  }
  const findById=(kind,id)=>{
    for(const s of state.shots){const v=getActVar(s);const arr=kind==='ov'?v.overlays:v.sfx;const hit=arr.find(x=>x.id===id);if(hit)return{sh:s,it:hit};}
    return null;
  };
  let done=null;
  if(sel.kind&&sel.kind!=='none'&&sel.kind!=='trans'){
    if(sel.kind==='ov'){
      const f=findById('ov',sel.id);
      if(f){const s0=f.sh.start+(f.it.off||0),s1=s0+Math.min(f.it.dur??99,Math.max(.04,f.sh.end-s0));if(t>s0+.03&&t<s1-.03){pushUndo();const p2=splitOvAt(f.sh,f.it,t);if(p2){selectItem('ov',p2.id,f.sh.id,false);done=f.it.name||'overlay';}}else{setStatus('Playhead is not inside selected "'+f.it.name+'".');return;}}
    }else if(sel.kind==='fx'){let f=null;for(const s of state.shots){const h=getActVar(s).vfx.find(x=>x.id===sel.id);if(h){f={sh:s,it:h};break;}}if(f){const s0=f.sh.start+(f.it.off||0),s1=s0+Math.max(.08,f.it.dur||.45);if(t>s0+.04&&t<s1-.04){pushUndo();const p2=splitVfxAt(f.sh,f.it,t);if(p2){selectItem('fx',p2.id,f.sh.id,false);done=f.it.name||'FX';}}else{setStatus('Playhead is not inside selected Effect.');return;}}}else if(sel.kind==='sfx'){
      const f=findById('sfx',sel.id);
      if(f){const s0=f.sh.start+(f.it.off||0),s1=s0+getSfxDur(f.it);if(t>s0+.03&&t<s1-.03){pushUndo();const p2=splitSfxAt(f.sh,f.it,t);if(p2){selectItem('sfx',p2.id,f.sh.id,false);done=f.it.name||'SFX';}}else{setStatus('Playhead is not inside selected "'+f.it.name+'".');return;}}
    }else if(sel.kind==='sub'){
      const c=state.cues.find(x=>x.id===sel.id);
      if(c){if(t>c.start+.04&&t<c.end-.04){pushUndo();const c2=splitCueAt(c,t);if(c2){selectItem('sub',c2.id,null,false);done='subtitle';}}else{setStatus('Playhead is not inside selected subtitle.');return;}}
    }else if(sel.kind==='vo'){
      const pre=getVoClips().find(x=>x.id===sel.id);
      if(pre){if(t>pre.start+.03&&t<pre.start+pre.dur-.03){pushUndo();materializeVoClips();const c2=splitAudArr(state.audioCfg.voClips,t,'vo');if(c2){selectItem('vo',c2.id,null,false);done='VO';}}else{setStatus('Playhead is not inside selected VO clip.');return;}}
    }else if(sel.kind==='bgm'){
      const pre=getBgmClips().find(x=>x.id===sel.id);
      if(pre){if(t>pre.start+.03&&t<pre.start+pre.dur-.03){pushUndo();materializeBgmClips();const c2=splitAudArr(state.audioCfg.bgmClips,t,'bgm');if(c2){selectItem('bgm',c2.id,null,false);done='BGM';}}else{setStatus('Playhead is not inside selected BGM clip.');return;}}
    }else if(sel.kind==='shot'){
      const sh=getShot(sel.id);
      if(sh){if(t>sh.start+.08&&t<sh.end-.08){pushUndo();const r=splitShotOnly(sh,t);if(r){selectItem('shot',r.id,r.id,false);done=sh.name||'shot';}}else{setStatus('Playhead is not inside selected "'+sh.name+'".');return;}}
    }
  }else{
    const sh=curShotAt(t),vr=sh&&getActVar(sh);
    if(vr){
      const ov=vr.overlays.find(o=>!o.disabled&&t>sh.start+o.off+.03&&t<sh.start+o.off+Math.min(o.dur??99,sh.end-sh.start-o.off)-.03);
      if(ov){pushUndo();const p2=splitOvAt(sh,ov,t);if(p2){selectItem('ov',p2.id,sh.id,false);done=ov.name||'overlay';}}
      if(!done){const sx=vr.sfx.find(s=>!s.disabled&&t>sh.start+s.off+.03&&t<sh.start+s.off+getSfxDur(s)-.03);if(sx){pushUndo();const p2=splitSfxAt(sh,sx,t);if(p2){selectItem('sfx',p2.id,sh.id,false);done=sx.name||'SFX';}}}
      if(!done){const vx=vr.vfx.find(x=>!x.disabled&&t>sh.start+x.off+.03&&t<sh.start+x.off+(x.dur||.45)-.03);if(vx){pushUndo();splitVfxAt(sh,vx,t);done='VFX';}}
    }
    if(!done){const c=state.cues.find(x=>t>x.start+.04&&t<x.end-.04);if(c){pushUndo();const c2=splitCueAt(c,t);if(c2){selectItem('sub',c2.id,null,false);done='subtitle';}}}
    if(!done){const vo=getVoClips().find(x=>t>x.start+.03&&t<x.start+x.dur-.03);if(vo){pushUndo();materializeVoClips();const c2=splitAudArr(state.audioCfg.voClips,t,'vo');if(c2){selectItem('vo',c2.id,null,false);done='VO';}}}
    if(!done){const bgm=getBgmClips().find(x=>t>x.start+.03&&t<x.start+x.dur-.03);if(bgm){pushUndo();materializeBgmClips();const c2=splitAudArr(state.audioCfg.bgmClips,t,'bgm');if(c2){selectItem('bgm',c2.id,null,false);done='BGM';}}}
    if(!done&&sh&&t>sh.start+.08&&t<sh.end-.08){pushUndo();const r=splitShotOnly(sh,t);if(r){selectItem('shot',r.id,r.id,false);done=sh.name||'shot';}}
  }
  if(!done){setStatus('Nothing under playhead to split.');return;}
  refreshAll();setStatus('Split '+done+' @ '+t.toFixed(2)+'s');
}
function trimSide(side){
  if(sel.kind==='shot'){const s=getShot(sel.id);if(!s||currentT<=s.start||currentT>=s.end)return;pushUndo();if(side==='L'){const d=currentT-s.start;s.start=+currentT.toFixed(3);Object.values(s.variants).forEach(v=>v.bg.trim=(v.bg.trim||0)+d);}else s.end=+currentT.toFixed(3);if(mainMagnet)rippleShots();refreshAll();}
  else if(sel.kind==='vo'||sel.kind==='bgm'){const isV=sel.kind==='vo';if(isV)materializeVoClips();else materializeBgmClips();const ls=isV?state.audioCfg.voClips:state.audioCfg.bgmClips,c=ls.find(x=>x.id===sel.id);if(!c||currentT<=c.start||currentT>=c.start+c.dur)return;pushUndo();if(side==='L'){const d=currentT-c.start;c.start=+currentT.toFixed(3);c.inT+=d;c.dur-=d;}else c.dur=+Math.max(.1,currentT-c.start).toFixed(3);renderTimeline();}
}
function deleteSelected(){
  if(!sel.id)return;pushUndo();if(sel.extraRefs?.length)deleteExtraRefs();
  if(sel.kind==='trans'){const s=getShot(sel.id);if(s)getActVar(s).bg.trans='cut';}else if(sel.kind==='shot'&&state.shots.length>1){state.shots=state.shots.filter(s=>s.id!==sel.id);activeShotId=state.shots[0].id;if(mainMagnet)rippleShots();}
  else if(sel.kind==='ov'){const vr=getActVar(getShot(sel.shId));if(vr)vr.overlays=vr.overlays.filter(o=>o.id!==sel.id);}
  else if(sel.kind==='fx'){const vr=getActVar(getShot(sel.shId));if(vr)vr.vfx=vr.vfx.filter(x=>x.id!==sel.id);}else if(sel.kind==='sfx'){const vr=getActVar(getShot(sel.shId));if(vr)vr.sfx=vr.sfx.filter(x=>x.id!==sel.id);}
  else if(sel.kind==='sub'){state.cues=state.cues.filter(c=>c.id!==sel.id);state.subCfg.rawSrt=cuesToWordSRT(state.cues);}
  else if(sel.kind==='vo'){materializeVoClips();state.audioCfg.voClips=state.audioCfg.voClips.filter(c=>c.id!==sel.id);}
  else if(sel.kind==='bgm'){materializeBgmClips();state.audioCfg.bgmClips=state.audioCfg.bgmClips.filter(c=>c.id!==sel.id);}
  sel={kind:'none',id:null,shId:null,extraIds:[]};refreshAll();
}
function copySel(){if(sel.kind==='shot')clipBoard={kind:'shot',data:clone(getShot(sel.id))};else if(sel.kind==='ov')clipBoard={kind:'ov',data:clone(getOv(sel.shId,sel.id))};else if(sel.kind==='sub')clipBoard={kind:'sub',data:clone(state.cues.find(c=>c.id===sel.id))};setStatus('Copied '+sel.kind);}
function pasteSel(){if(!clipBoard)return;pushUndo();if(clipBoard.kind==='shot'){const c=remapShot(clipBoard.data,null),d=c.end-c.start;c.start=+currentT.toFixed(2);c.end=+(currentT+d).toFixed(2);state.shots.push(c);state.shots.sort((a,b)=>a.start-b.start);state.dur=Math.max(state.dur,c.end);}else if(clipBoard.kind==='ov'){const sh=curShotAt(currentT),c=clone(clipBoard.data);c.id=uid('ov');c.off=+Math.max(0,currentT-sh.start).toFixed(2);getActVar(sh).overlays.push(c);}else if(clipBoard.kind==='sub'){const c=clone(clipBoard.data),d=c.end-c.start;c.id=uid('sub');c.start=+currentT.toFixed(2);c.end=+(currentT+d).toFixed(2);state.cues.push(c);state.cues.sort((a,b)=>a.start-b.start);}refreshAll();setStatus('Pasted!');}
function copyAttrs(){if(sel.kind==='shot')attrClipboard={kind:'shot',bg:clone(getActVar(getShot(sel.id)).bg)};else if(sel.kind==='ov')attrClipboard={kind:'ov',ov:clone(getOv(sel.shId,sel.id))};setStatus('Copied attributes');}
function pasteAttrs(){if(!attrClipboard)return;pushUndo();if(attrClipboard.kind==='shot'&&sel.kind==='shot'){const b=getActVar(getShot(sel.id)).bg,keep=b.assetId;Object.assign(b,clone(attrClipboard.bg),{assetId:keep});}else if(attrClipboard.kind==='ov'&&sel.kind==='ov'){const o=getOv(sel.shId,sel.id);if(o){const keep={id:o.id,name:o.name,off:o.off,dur:o.dur,text:o.text,assetId:o.assetId};Object.assign(o,clone(attrClipboard.ov),keep);}}renderInsp();reqRender();setStatus('Pasted attributes!');}
function applySrtBox(){pushUndo();const r=$('srtBox').value;state.subCfg.rawSrt=r;state.cues=parseSRT(r);refreshAll();setStatus(`Loaded ${state.cues.length} cues`);}
function dlWordSRT(){const b=new Blob([cuesToWordSRT(state.cues)],{type:'text/plain'}),u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=(state.outName||'subs')+'_word_timed.srt';a.click();setTimeout(()=>URL.revokeObjectURL(u),3000);}
function saveHTML(){const u=URL.createObjectURL(new Blob([buildDualHTML()],{type:'text/html'})),a=document.createElement('a');a.href=u;_dirtyPack=false;updDirtyDot();pushRecentProj(state);a.download=(state.outName||'pagetwo')+'_pack.html';a.click();setTimeout(()=>URL.revokeObjectURL(u),3000);}
function saveJSON(){const u=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;_dirtyPack=false;updDirtyDot();pushRecentProj(state);a.download=(state.outName||'pagetwo')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),3000);}
function refreshAll(){renderScopeSel();renderVarBar();renderLibTabs();renderLib();renderInsp();renderTLTools();renderTimeline();reqRender();}

// DIRECT CANVAS DRAG & WHEEL SCALING
const cXY=e=>{const r=canvas.getBoundingClientRect();return{x:((e.clientX-r.left)/r.width)*state.w,y:((e.clientY-r.top)/r.height)*state.h};};
const pickHit=(x,y)=>{for(let i=hitBoxes.length-1;i>=0;i--){const h=hitBoxes[i];if(x>=h.x&&x<=h.x+h.w&&y>=h.y&&y<=h.y+h.h)return h;}return null;};
canvas.onpointerdown=e=>{
  const p=cXY(e),chdl=_cropMode&&typeof pickCropHandle==='function'?pickCropHandle(p.x,p.y):null;if(chdl){pushUndo();dragCanvas=chdl;canvas.setPointerCapture(e.pointerId);return;}if(_cropMode){setStatus('Drag a crop edge/corner, or press C / Enter when done.');return;}const hdl=typeof pickHandle==='function'?pickHandle(p.x,p.y):null;if(hdl){pushUndo();dragCanvas=hdl;canvas.setPointerCapture(e.pointerId);return;}const h=pickHit(p.x,p.y);if(!h)return;
  if(h.kind==='ov'){selectItem('ov',h.id,h.shotId,false);const o=getOv(h.shotId,h.id);if(o){pushUndo();dragCanvas={kind:'ov',id:o.id,shId:h.shotId,dx:p.x-state.w*o.x/100,dy:p.y-state.h*o.y/100};canvas.setPointerCapture(e.pointerId);}}
  else if(h.kind==='sub'){selectItem('sub',h.id,null,false);pushUndo();dragCanvas={kind:'sub',y0:state.subCfg.y,ys:p.y};canvas.setPointerCapture(e.pointerId);}
  else if(h.kind==='shot'){selectItem('shot',h.id,h.id,false);const bg=getActVar(getShot(h.id))?.bg;if(bg){pushUndo();dragCanvas={kind:'shot',id:h.id,x0:p.x,y0:p.y,px0:bg.panX||0,py0:bg.panY||0};canvas.setPointerCapture(e.pointerId);}}
};
canvas.onpointerleave=()=>{if(hoverHit){hoverHit=null;if(!playing&&!dragCanvas)reqRender();}};
canvas.onpointermove=e=>{
  const p=cXY(e);
  if(!dragCanvas){
    if(!playing){
      const h=pickHit(p.x,p.y);
      if(h?.id!==hoverHit?.id||h?.kind!==hoverHit?.kind){hoverHit=h;reqRender();}
    }
    return;
  }
  const S=Math.min(state.w,state.h)/1080;dragCanvas.snapX=false;dragCanvas.snapY=false;
  if(dragCanvas.kind==='crop'){applyCropDrag(dragCanvas,p);reqRender(true);return;}
  if(dragCanvas.kind==='ov_scale'){const o=getOv(dragCanvas.shId,dragCanvas.id);if(o){const dn=Math.hypot(p.x-dragCanvas.cx,p.y-dragCanvas.cy);o.scale=clamp(+(dragCanvas.sc0*(dn/Math.max(12,dragCanvas.d0))).toFixed(2),.2,4);reqRender(true);}}else if(dragCanvas.kind==='ov_rot'){const o=getOv(dragCanvas.shId,dragCanvas.id);if(o){let nr=Math.round(dragCanvas.r0+((Math.atan2(p.y-dragCanvas.cy,p.x-dragCanvas.cx)*180/Math.PI)-dragCanvas.a0));if(!inspectCtrlHold)[0,45,-45,90,-90,180,-180].forEach(sn=>{if(Math.abs(nr-sn)<5)nr=sn;});o.rot=nr;reqRender(true);}}else if(dragCanvas.kind==='ov'){const o=getOv(dragCanvas.shId,dragCanvas.id);if(o){let nx=clamp((p.x-dragCanvas.dx)/state.w*100,-45,145),ny=clamp((p.y-dragCanvas.dy)/state.h*100,-45,145);if(!inspectCtrlHold){const sn=smartSnapOv(nx,ny,o.id,dragCanvas.shId);nx=sn.x;ny=sn.y;dragCanvas.snapX=sn.sx;dragCanvas.snapY=sn.sy;}o.x=Math.round(nx*10)/10;o.y=Math.round(ny*10)/10;reqRender(true);}}
  else if(dragCanvas.kind==='shot'){const bg=getActVar(getShot(dragCanvas.id))?.bg;if(bg){let px=clamp(Math.round(dragCanvas.px0+(p.x-dragCanvas.x0)/S),-1200,1200),py=clamp(Math.round(dragCanvas.py0+(p.y-dragCanvas.y0)/S),-1600,1600);if(!inspectCtrlHold){if(Math.abs(px)<14){px=0;dragCanvas.snapX=true;}if(Math.abs(py)<14){py=0;dragCanvas.snapY=true;}}bg.panX=px;bg.panY=py;reqRender(true);}}
  else if(dragCanvas.kind==='sub'){state.subCfg.y=Math.round(clamp(dragCanvas.y0+(p.y-dragCanvas.ys)/state.h*100,5,95)*10)/10;reqRender(true);}
};
canvas.onpointerup=canvas.onpointercancel=()=>{if(dragCanvas){dragCanvas=null;scheduleSave();renderInsp();reqRender();}};
canvas.addEventListener('wheel',e=>{
  if(e.ctrlKey||e.metaKey)return;const p=cXY(e),h=pickHit(p.x,p.y);if(!h)return;e.preventDefault();const k=e.deltaY<0?1.08:1/1.08;
  if(h.kind==='ov'){const o=getOv(h.shotId,h.id);if(o){o.scale=clamp(+((o.scale||1)*k).toFixed(2),.2,4);reqRender(true);}}
  else if(h.kind==='shot'){const bg=getActVar(getShot(h.id))?.bg;if(bg){bg.zoom=clamp(+((bg.zoom||1)*k).toFixed(2),.2,4);reqRender(true);}}
  else if(h.kind==='sub'){state.subCfg.size=Math.round(clamp((state.subCfg.size||64)*k,24,130));reqRender(true);}
},{passive:false});

// RULER SCRUB & PREVIEW AXIS HOVER SCRUB
$('tlRuler').onpointerdown=e=>{const{pxS,viewS,viewE}=getTLScale(),pts=buildSnapPts(null,false);const mv=ev=>{const rc=$('tlRuler').getBoundingClientRect(),raw=clamp(viewS+(ev.clientX-rc.left)/pxS,viewS,viewE);const sn=snapTime(raw,pxS,pts,!ev.ctrlKey);currentT=clamp(sn.t,viewS,viewE);showSnapLine(sn.snapped?sn.t:null);if(_scrubAudio)playScrubBlip(currentT);reqRender(true);};mv(e);const up=()=>{window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);showSnapLine(null);reqRender(false);};window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);};
$('tlScroll').addEventListener('pointermove',e=>{if(!previewAxis||playing||e.buttons)return;const rc=$('tlRuler').getBoundingClientRect(),{pxS,viewS}=getTLScale(),t=clamp(viewS+(e.clientX-rc.left)/pxS,0,state.dur),ha=$('hoverAxis');ha.style.display='block';ha.style.left=(e.clientX-rc.left)+'px';render(t,false,false);});
$('tlScroll').addEventListener('pointerleave',()=>{$('hoverAxis').style.display='none';if(!playing)reqRender();});
$('tlScroll').addEventListener('wheel',e=>{if(e.altKey&&!(e.ctrlKey||e.metaKey)){e.preventDefault();$('tlScroll').scrollLeft+=e.deltaY;}},{passive:false});

// PANEL SPLITTERS & POP-OUT INSPECTOR
function bindSplit(id,cb){$(id).onpointerdown=e=>{e.preventDefault();document.body.classList.add('resizing');const mv=ev=>{cb(ev);applyUI();};const up=()=>{document.body.classList.remove('resizing');saveUI();window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);reqRender();};window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);};}
bindSplit('splitL',e=>{ui.libW=Math.round(clamp(e.clientX,220,560));});
bindSplit('splitR',e=>{ui.inspW=Math.round(clamp(window.innerWidth-e.clientX,250,520));});
bindSplit('splitH',e=>{ui.tlH=Math.round(clamp(window.innerHeight-e.clientY,160,Math.min(540,window.innerHeight*.58)));});

let popObs=null,popWatch=null,inspPh=null;
function stripOn(r){if(!r||r.nodeType!==1)return;[r,...r.querySelectorAll('*')].forEach(el=>{['onclick','oninput','onchange','onpointerdown'].forEach(a=>{if(el.hasAttribute(a)){el.setAttribute('data-'+a.slice(2),el.getAttribute(a));el.removeAttribute(a);}});});}
function dockInsp(){const ip=$doc().getElementById('inspPanel'),up=$('upperEl');if(popObs){popObs.disconnect();popObs=null;}if(popWatch){clearInterval(popWatch);popWatch=null;}if(inspPh?.parentNode)inspPh.remove();inspPh=null;if(ip&&up){ip.style.cssText='';up.appendChild(ip);}up.classList.remove('popped');const o=inspWin;inspWin=null;if(o&&!o.closed)try{o.close();}catch{}applyUI();renderInsp();setStatus('Inspector docked.');}
function popOutInsp(){if(inspWin&&!inspWin.closed){dockInsp();return;}const ip=$('inspPanel'),up=$('upperEl'),w=window.open('','pt_v6_insp','popup=yes,width=410,height=860,resizable=yes');if(!w)return;inspWin=w;const pd=w.document;pd.open();pd.write('<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Page Two - Inspector</title></head><body></body></html>');pd.close();document.querySelectorAll('style').forEach(s=>{const c=pd.createElement('style');c.textContent=s.textContent;pd.head.appendChild(c);});pd.documentElement.style.setProperty('--uiScale',String(ui.uiScale||1));pd.documentElement.style.setProperty('--inspScale',String(ui.inspScale||1));pd.body.style.cssText='margin:0;height:100vh;display:flex;flex-direction:column;background:var(--bg-panel);color:var(--txt);overflow:hidden';const hdr=pd.createElement('div');hdr.className='pop-hdr';hdr.innerHTML='<b style="color:var(--gold)">Inspector</b><div class="row"><button class="btn-xs" id="pFD">A-</button><button class="btn-xs" id="pFU">A+</button><button class="btn-xs btn-acc" id="pDk">Dock Back</button></div>';pd.body.appendChild(hdr);inspPh=document.createElement('div');inspPh.className='panel insp-ph';inspPh.innerHTML='<b style="color:var(--gold)">Popped Out</b><button class="btn-xs btn-acc" id="phDk">Dock Back</button>';up.appendChild(inspPh);up.classList.add('popped');ip.style.cssText='flex:1;min-height:0;width:100%';pd.body.appendChild(ip);stripOn(ip);popObs=new MutationObserver(ms=>ms.forEach(m=>m.addedNodes.forEach(stripOn)));popObs.observe(ip,{childList:true,subtree:true});['click','input','change','pointerdown'].forEach(ev=>ip.addEventListener(ev,e=>{const t=e.target.closest?.('[data-'+ev+']');if(t)try{(function(event){eval(t.getAttribute('data-'+ev));}).call(t,e);}catch(er){showErr(er.message);}}));pd.getElementById('pDk').onclick=dockInsp;$('phDk').onclick=dockInsp;pd.getElementById('pFD').onclick=()=>$('fontDownBtn')?.click();pd.getElementById('pFU').onclick=()=>$('fontUpBtn')?.click();w.addEventListener('wheel',onCtrlWheel,{passive:false});w.addEventListener('keydown',e=>{const ty=['INPUT','TEXTAREA','SELECT'].includes(pd.activeElement?.tagName);if((e.ctrlKey||e.metaKey)&&!ty){if(e.key.toLowerCase()==='z'&&!e.shiftKey){e.preventDefault();undo();return;}if(e.key.toLowerCase()==='y'||(e.key.toLowerCase()==='z'&&e.shiftKey)){e.preventDefault();redo();return;}}if(!ty&&e.code==='Space'){e.preventDefault();$('playBtn').click();}});w.addEventListener('beforeunload',()=>{if(inspWin===w)setTimeout(dockInsp,0);});popWatch=setInterval(()=>{if(inspWin?.closed)dockInsp();},400);applyUI();}

// MODALS, MENUS, FILE INPUTS & PLUGIN MANAGER
function renderPlugModal(){
  const parts=splitPluginParts();
  $('plugList').innerHTML=parts.map((c,i)=>`<div class="chk-row"><span>Plugin Block #${i+1} (${c.length} chars)</span><button class="btn-xs btn-red" onclick="removePluginPart(${i})">Remove</button></div>`).join('')||'<p class="note">No plugins loaded.</p>';
  $('plugCodeView').textContent=plugCode||'';$('plugTrustBtn').textContent=pluginTrusted?'Disable All':'Enable All Plugins';
}
function openExpModal(){
  $('expEngineSel').value=ui.exportEngine||'webcodecs';$('expAspectSel').value=`${state.w}x${state.h}`;$('expFpsSel').value=String(state.fps||30);$('expBpsSel').value=String(state.bps||16000000);$('expNameInp').value=state.outName||'pagetwo';$('expPhChk').checked=Boolean(state.exportPlaceholders);
  $('expNote').innerHTML=canWebCodecs()?'<b>WebCodecs Ready:</b> Zero-drop H.264 MP4 + 48kHz offline audio mix. Safe to switch tabs.':'<b>Fallback:</b> Offline/unsupported - will use Realtime MediaRecorder.';
  const checks=[];
  const mBg=state.shots.filter(s=>!getActVar(s).bg.assetId).length;
  checks.push([mBg?'warn':'',mBg?mBg+' shot(s) missing media':'All '+state.shots.length+' shots linked']);
  checks.push([getVoClips().length?'':'warn',getVoClips().length?'VO track ready':'No VO linked']);
  const emptyTags=new Set();
  let missCustom=0;state.shots.forEach(s=>{const vr=getActVar(s);if(vr.bg.transSfx&&!isSlotLinked(vr.bg.transSfx))emptyTags.add(vr.bg.transSfx);(vr.sfx||[]).forEach(x=>{if(x.disabled)return;if(x.source==='builtin'&&!isSlotLinked(x.kind))emptyTags.add(x.kind);else if(x.source==='custom'&&!(x.assetId&&mediaPool[x.assetId]?.buf))missCustom++;});});if(missCustom)checks.push(['warn',missCustom+' custom SFX clip(s) missing audio file']);
  if(emptyTags.size)checks.push(['warn','Empty SFX tag(s): '+[...emptyTags].join(', ')]);
  else checks.push(['','All used SFX tags assigned']);
  if(state.h>state.w&&state.dur>60)checks.push(['err','Shorts >60s ('+state.dur.toFixed(1)+'s): Content ID global block risk!']);
  if(state.h>state.w&&state.subCfg.style!=='off'&&(state.subCfg.y>78||state.subCfg.y<12))checks.push(['warn','Captions (Y '+state.subCfg.y+'%) may hit Shorts UI!']);
  if((state.audioCfg.voVol||0)>125||(state.audioCfg.bgmVol||0)>65||(state.audioCfg.sfxMaster||0)>130)checks.push(['warn','High audio gain: check for clipping on phone speakers']);
  $('expChecks').innerHTML=checks.map(([cl,msg])=>`<div class="chk-row ${cl}"><span>${esc(msg)}</span></div>`).join('');
  $('expModal').classList.add('on');
}
const SC_DATA=[['Split','B'],['Split all','Ctrl+Shift+B'],['Select mode','A'],['Blade mode','Ctrl+B'],['Select left / right','[ / ]'],['Main magnet','P'],['Auto snap','N'],['Linkage','~'],['Preview axis','S'],['Toggle clip','V'],['Extract audio','Ctrl+Shift+S'],['Marker / Color','M / Alt+M'],['Next / Prev marker','Shift+M / Alt+Shift+M'],['Prev / Next frame','Left / Right'],['First / Last frame','Home / End'],['Copy / Paste','Ctrl+C / Ctrl+V'],['Copy / Paste Attrs','Ctrl+Shift+C / V'],['Undo / Redo','Ctrl+Z / Ctrl+Y'],['Import Media','Ctrl+I'],['Export','Ctrl+E'],['Switch Panel','Tab'],['Play / Pause','Space'],['Crop Mode','C'],['Guides / Rulers','Ctrl+; / Ctrl+Alt+R'],['Player Zoom +/-/Fit','Alt+Shift++ / - / Z']];
$('scGrid').innerHTML=SC_DATA.map(([l,k])=>`<div class="sc-row"><span>${l}</span><kbd>${k}</kbd></div>`).join('');

$('menuBtn').onclick=e=>{e.stopPropagation();$('menuPop').classList.toggle('on');};document.addEventListener('click',()=>$('menuPop').classList.remove('on'));
$('brandBtn').onclick=$('mNewBtn').onclick=()=>{checkResume();$('launcherModal').classList.add('on');};
$('topLoadBtn').onclick=$('mLoadBtn').onclick=()=>$('packInp').click();
$('mHtmlShotBtn').onclick=()=>{window._htmlTgt=null;$('htmlShotInp').click();};
$('mSaveHtmlBtn').onclick=()=>saveDirectFile();$('mSaveJsonBtn').onclick=()=>saveJSON();
$('mPngBtn').onclick=()=>{const a=document.createElement('a');render(currentT,false,true);a.href=canvas.toDataURL('image/png');a.download=(state.outName||'frame')+'.png';a.click();reqRender();};
$('mPopBtn').onclick=$('inspPopBtn').onclick=()=>popOutInsp();
$('scBtn').onclick=$('mShortcutsBtn').onclick=()=>$('scModal').classList.add('on');
$('closeScBtn').onclick=()=>$('scModal').classList.remove('on');
$('mClearSaveBtn').onclick=()=>{lsDel(STORAGE_STATE);idbClear();try{openSaveDB().then(db=>{const tx=db.transaction(SAVE_DB_STORE,'readwrite');tx.objectStore(SAVE_DB_STORE).clear();tx.oncomplete=()=>db.close();}).catch(()=>{});}catch{}_saveFileHandle=null;$('saveDot').textContent='';setStatus('Cleared all autosaves & media.');};
$('mResetUiBtn').onclick=()=>{ui={libW:370,inspW:335,tlH:285,rowH:46,tlZoom:36,prevZoom:'fit',uiScale:1,inspScale:1,exportEngine:ui.exportEngine||'webcodecs'};saveUI();applyUI();renderTimeline();reqRender();};
$('scopeBackBtn').onclick=()=>setScope('full');$('scopeSel').onchange=e=>setScope(e.target.value);
$('viewPlugBtn').onclick=()=>{renderPlugModal();$('plugModal').classList.add('on');};
$('closePlugBtn').onclick=()=>$('plugModal').classList.remove('on');
$('togglePlugBtn').onclick=$('plugTrustBtn').onclick=()=>{enablePlugin(!pluginTrusted);renderPlugModal();};
$('topExportBtn').onclick=openExpModal;$('closeExpBtn').onclick=()=>$('expModal').classList.remove('on');
$('expEngineSel').onchange=e=>{ui.exportEngine=e.target.value;saveUI();openExpModal();};
$('expAspectSel').onchange=e=>{const[w,h]=e.target.value.split('x').map(Number);state.w=w;state.h=h;applyCanvasDims();};
$('expFpsSel').onchange=e=>{state.fps=+e.target.value;};$('expBpsSel').onchange=e=>{state.bps=+e.target.value;};
$('expNameInp').onchange=e=>{state.outName=e.target.value;};$('expPhChk').onchange=e=>{state.exportPlaceholders=e.target.checked;};
$('expFullGoBtn').onclick=()=>startExport(false);$('expShotGoBtn').onclick=()=>startExport(true);
$('cancelExpBtn').onclick=()=>{exportCancelled=true;stopAll();if(activeRec?.state!=='inactive')try{activeRec.stop();}catch{}};
$('playBtn').onclick=()=>{if(playing){stopAll();if(retOnPause)goTo(_playOriginT);return;}const r=getScopeRange(),hasIO=loopOn&&loopIn!==null&&loopOut!==null&&loopOut>loopIn+.08,st=hasIO?loopIn:(currentT<r.s||currentT>=r.e-.05?r.s:currentT),en=hasIO?loopOut:r.e;_playOriginT=st;runPlay({startT:st,endT:en,allowSFX:true,rate:_pbRate});};
$('loopBtn').onclick=()=>{loopOn=!loopOn;$('loopBtn').classList.toggle('on',loopOn);};
$('prevCutBtn').onclick=()=>goTo(getScopeRange().s);
$('shortsMockBtn').onclick=()=>{mockMode=(mockMode+1)%4;shortsMockOn=mockMode>0;applyUI();setStatus(['Safe UI: OFF','Safe UI: Shorts','Safe UI: Reels','Safe UI: TikTok'][mockMode]);};
$('guideBtn').onclick=()=>{guideMode=(guideMode+1)%3;applyUI();};
$('rulerToggleBtn').onclick=()=>{rulersOn=!rulersOn;applyUI();};
$('hintsToggleBtn').onclick=()=>{hintsOn=!hintsOn;applyUI();reqRender();};
$('prevZoomSel').onchange=e=>{ui.prevZoom=e.target.value;saveUI();applyUI();};
$('aspectSel').onchange=e=>{const[w,h]=e.target.value.split('x').map(Number);pushUndo();state.w=w;state.h=h;applyCanvasDims();renderInsp();};
$('fsBtn').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else $('playerPanel').requestFullscreen?.();};
$('closeLaunchBtn').onclick=()=>$('launcherModal').classList.remove('on');
$('launchDrop').onclick=()=>$('packInp').click();
$('demoBtn').onclick=()=>{stopAll();state=makeSandboxDemo();plugCode='';pluginTrusted=false;pluginFns={};undoStack=[];redoStack=[];activeShotId=state.shots[0].id;sel={kind:'shot',id:activeShotId,shId:activeShotId,extraIds:[]};currentT=.4;updatePluginBar();applyCanvasDims();refreshAll();fitTL();$('launcherModal').classList.remove('on');};
$('npCreateBtn').onclick=()=>{const[w,h]=$('npAspect').value.split('x').map(Number);stopAll();state=makeBlankProject($('npTitle').value.trim()||'Untitled',w,h,+$('npDur').value||30);plugCode='';pluginTrusted=false;pluginFns={};activeShotId=state.shots[0].id;sel={kind:'shot',id:activeShotId,shId:activeShotId,extraIds:[]};currentT=0;updatePluginBar();applyCanvasDims();refreshAll();fitTL();$('launcherModal').classList.remove('on');};

$('packInp').onchange=e=>{if(e.target.files[0])loadPackFile(e.target.files[0]);e.target.value='';};
$('htmlShotInp').onchange=e=>{if(e.target.files[0])importShotHTMLFile(e.target.files[0],window._htmlTgt||null);e.target.value='';};
$('mediaInp').onchange=e=>{if(e.target.files?.length)addFiles(e.target.files);e.target.value='';};
$('slotVisInp').onchange=async e=>{const f=e.target.files;if(f?.length){const b=new Set(Object.keys(mediaPool));await addFiles(f);const aid=Object.keys(mediaPool).find(k=>!b.has(k)&&mediaPool[k].kind!=='audio');if(aid){if(window._ovImgTgt){ovSet(window._ovImgTgt.shId,window._ovImgTgt.ovId,window._ovImgTgt.slot,aid,1);window._ovImgTgt=null;}else if(window._visTgt?.kind==='shot'){assignShotMedia(window._visTgt.shId,aid);window._visTgt=null;}}}e.target.value='';};
$('slotAudInp').onchange=async e=>{const f=e.target.files;if(f?.length){await addFiles(f);renderLib();}e.target.value='';};
$('srtInp').onchange=async e=>{const f=e.target.files[0];if(!f)return;const tx=await f.text();pushUndo();state.cues=/\.json$/i.test(f.name)?parseWhisperJSON(tx):parseSRT(tx);state.subCfg.rawSrt=cuesToWordSRT(state.cues);refreshAll();setStatus(`Loaded ${state.cues.length} cues`);e.target.value='';};
$('sfxDirInp').onchange=async e=>{if(e.target.files?.length)await sfxLoadFolder(e.target.files,false);e.target.value='';};
$('sfxAddDirInp').onchange=async e=>{if(e.target.files?.length)await sfxLoadFolder(e.target.files,true);e.target.value='';};
$('sfxAddFilesInp').onchange=async e=>{if(e.target.files?.length){const c=prompt('Category/folder name for these sounds:','Added')||'Added';await sfxAddFiles(e.target.files,c.trim()||'Added');}e.target.value='';};
$('sfxPackJsonInp').onchange=async e=>{const f=e.target.files[0];if(f)await sfxImportPackJSON(await f.text());e.target.value='';};

window.addEventListener('dragenter',e=>{if(!e.dataTransfer?.types?.includes('Files'))return;e.preventDefault();dragDepth++;$('winDrop').classList.add('on');});
window.addEventListener('dragover',e=>{if(e.dataTransfer?.types?.includes('Files'))e.preventDefault();});
window.addEventListener('dragleave',()=>{dragDepth=Math.max(0,dragDepth-1);if(!dragDepth)$('winDrop').classList.remove('on');});
window.addEventListener('drop',async e=>{e.preventDefault();dragDepth=0;$('winDrop').classList.remove('on');const fs=Array.from(e.dataTransfer?.files||[]);if(!fs.length)return;const pk=fs.find(f=>/\.(html?|json)$/i.test(f.name)),md=fs.filter(f=>f!==pk);if(pk)await loadPackFile(pk);if(md.length)await addFiles(md);});

// FULL CAPCUT DESKTOP SHORTCUTS
window.addEventListener('keydown',e=>{
  if(e.key==='Control')inspectCtrlHold=true;
  const ty=['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName);
  const k=e.key.toLowerCase(),cm=e.ctrlKey||e.metaKey;
  if(cm&&e.shiftKey&&k==='b'){e.preventDefault();splitAtPlayhead(true);return;}
  if(cm&&!e.shiftKey&&k==='b'){e.preventDefault();toolMode='blade';renderTLTools();renderTimeline();return;}
  if(cm&&!e.shiftKey&&k==='z'){e.preventDefault();undo();return;}
  if(cm&&(k==='y'||(e.shiftKey&&k==='z'))){e.preventDefault();redo();return;}
  if(cm&&!e.shiftKey&&k==='i'){e.preventDefault();$('mediaInp').click();return;}
  if(cm&&!e.shiftKey&&k==='e'){e.preventDefault();openExpModal();return;}
  if(cm&&e.key==='1'){e.preventDefault();togglePanel('lib');return;}
  if(cm&&e.key==='2'){e.preventDefault();togglePanel('insp');return;}
  if(cm&&!e.shiftKey&&k==='k'){e.preventDefault();const gs=$('globalSearch');if(gs){gs.focus();gs.select();openGlobalSearch();}return;}
  if(cm&&e.shiftKey&&k==='s'){e.preventDefault();extractVideoAudio(activeShotId);return;}
  if(cm&&!e.shiftKey&&k==='s'){e.preventDefault();flushSave();setStatus('Saved.');return;}
  if(cm&&e.altKey&&k==='r'){e.preventDefault();rulersOn=!rulersOn;applyUI();return;}
  if(cm&&e.key===';'){e.preventDefault();guideMode=(guideMode+1)%3;applyUI();return;}
  if(cm&&e.shiftKey&&k==='f'){e.preventDefault();$('fsBtn').click();return;}
  if(cm&&!e.shiftKey&&k==='f'){e.preventDefault();if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen?.();return;}
  if(cm&&(e.key==='='||e.key==='+')){e.preventDefault();ui.tlZoom=Math.min(420,Math.round(ui.tlZoom*1.2));saveUI();renderTimeline();return;}
  if(cm&&e.key==='-'){e.preventDefault();ui.tlZoom=Math.max(14,Math.round(ui.tlZoom/1.2));saveUI();renderTimeline();return;}
  if(e.altKey&&e.shiftKey&&(e.key==='+'||e.key==='=')){e.preventDefault();ui.prevZoom=Math.min(4,(parseFloat(ui.prevZoom)||1)*1.15).toFixed(2);saveUI();applyUI();return;}
  if(e.altKey&&e.shiftKey&&e.key==='-'){e.preventDefault();ui.prevZoom=Math.max(.3,(parseFloat(ui.prevZoom)||1)/1.15).toFixed(2);saveUI();applyUI();return;}
  if(e.altKey&&e.shiftKey&&k==='z'){e.preventDefault();ui.prevZoom='fit';saveUI();applyUI();return;}
  if(ty)return;
  if(cm&&e.shiftKey&&k==='c'){e.preventDefault();copyAttrs();return;}
  if(cm&&e.shiftKey&&k==='v'){e.preventDefault();pasteAttrs();return;}
  if(cm&&!e.shiftKey&&k==='c'){e.preventDefault();copySel();return;}
  if(cm&&!e.shiftKey&&k==='x'){e.preventDefault();copySel();deleteSelected();return;}
  if(cm&&!e.shiftKey&&k==='v'){e.preventDefault();pasteSel();return;}
  if(cm&&!e.shiftKey&&k==='d'){e.preventDefault();duplicateSel();return;}
  if(e.altKey&&(e.key==='ArrowUp'||e.key==='ArrowDown')){e.preventDefault();nudgeSelLane(e.key==='ArrowUp'?1:-1);return;}
  if(e.altKey&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){e.preventDefault();nudgeSelTime((e.key==='ArrowRight'?1:-1)*(e.shiftKey?.25:(1/(state.fps||30))));return;}
  if(e.altKey&&k==='x'){e.preventDefault();loopIn=null;loopOut=null;renderTimeline();setStatus('Cleared In/Out loop');return;}
  if(cm&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){e.preventDefault();jumpCut(e.key==='ArrowRight'?1:-1);return;}
  if(cm&&e.shiftKey&&k==='g'){e.preventDefault();groupSel(false);return;}if(cm&&!e.shiftKey&&k==='g'){e.preventDefault();groupSel(true);return;}
  if(e.key==='Tab'){e.preventDefault();const i=LIB_DEFS.findIndex(x=>x[0]===activeLibTab);activeLibTab=LIB_DEFS[(i+1)%LIB_DEFS.length][0];renderLibTabs();renderLib();return;}
  if(e.code==='Space'){e.preventDefault();if(_tapSync.on)tapSyncHit();else $('playBtn').click();}
  else if(k==='a'){toolMode='select';renderTLTools();renderTimeline();}
  else if(k==='b')splitAtPlayhead(false);
  else if(k==='p')$('tbMagBtn').click();
  else if(k==='n')$('tbSnapBtn').click();
  else if(e.key==='`'||e.key==='~')$('tbLinkBtn').click();
  else if(k==='s')$('tbAxisBtn').click();else if(k==='j')goTo(Math.max(0,currentT-(e.shiftKey?2:.75)));else if(k==='k')stopAll();else if(k==='l'){const r=getScopeRange();if(!playing){_shuttleR=1;runPlay({startT:currentT>=r.e-.05?r.s:currentT,endT:r.e,allowSFX:true,rate:1});setStatus('Play 1x');}else{_shuttleR=_shuttleR===1?2:1;runPlay({startT:currentT,endT:r.e,allowSFX:false,rate:_shuttleR});setStatus('Shuttle '+_shuttleR+'x');}}
  else if(k==='v')toggleDisableSel();
  else if(k==='h'){_handMode=!_handMode;document.body.classList.toggle('hand-mode',_handMode);renderTLTools();setStatus('Hand Pan: '+(_handMode?'ON':'OFF'));}
  else if(k==='i'){loopIn=+currentT.toFixed(3);if(loopOut!==null&&loopOut<=loopIn)loopOut=null;renderTimeline();setStatus('Loop In: '+loopIn.toFixed(2)+'s');}
  else if(k==='o'){loopOut=+currentT.toFixed(3);if(loopIn===null||loopIn>=loopOut)loopIn=0;renderTimeline();setStatus('Loop Out: '+loopOut.toFixed(2)+'s');}
  else if(k==='c')toggleCropMode();
  else if(k==='enter'&&_cropMode)toggleCropMode(false);
  else if(k==='m'&&e.altKey&&e.shiftKey)jumpMarker(-1);
  else if(k==='m'&&e.shiftKey)jumpMarker(1);
  else if(k==='m'&&e.altKey)addMarker(true);
  else if(k==='m')addMarker(false);
  else if((e.key==='Delete'||e.key==='Backspace')&&e.shiftKey)rippleDeleteSelected();
  else if(e.key==='Delete'||e.key==='Backspace')deleteSelected();
  else if(e.shiftKey&&sel.kind==='ov'&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();const o=getOv(sel.shId,sel.id);if(o){pushUndo('Nudge Overlay');if(e.key==='ArrowLeft')o.x=+(o.x-.5).toFixed(1);else if(e.key==='ArrowRight')o.x=+(o.x+.5).toFixed(1);else if(e.key==='ArrowUp')o.y=+(o.y-.5).toFixed(1);else o.y=+(o.y+.5).toFixed(1);scheduleSave();renderInsp();reqRender();}}
  else if(e.key==='ArrowLeft')goTo(currentT-(e.shiftKey?10:1)/(state.fps||30));
  else if(e.key==='ArrowRight')goTo(currentT+(e.shiftKey?10:1)/(state.fps||30));
  else if(e.key==='Home')goTo(0);
  else if(e.key==='End')goTo(state.dur);
  else if(e.key==='['){const ls=state.shots.filter(s=>s.end<=currentT+.05);if(ls.length){selectItem('shot',ls[0].id,ls[0].id,false);sel.extraIds=ls.slice(1).map(s=>s.id);renderTimeline();}}
  else if(e.key===']'){const rs=state.shots.filter(s=>s.start>=currentT-.05);if(rs.length){selectItem('shot',rs[0].id,rs[0].id,false);sel.extraIds=rs.slice(1).map(s=>s.id);renderTimeline();}}
  else if('123'.includes(e.key))setVar(activeShotId,({'1':'A','2':'B','3':'C'})[e.key]);
  else if(e.key==='?')$('scModal').classList.add('on');
  else if(e.key==='Escape'){if(_cropMode)toggleCropMode(false);$('cmpModal')?.classList.remove('on');$('scModal').classList.remove('on');$('expModal').classList.remove('on');$('plugModal').classList.remove('on');$('launcherModal').classList.remove('on');}
});
window.addEventListener('keyup',e=>{if(e.key==='Control')inspectCtrlHold=false;});
window.addEventListener('resize',()=>{applyUI();reqRender();});
window.addEventListener('beforeunload',e=>{flushSave();if(inspWin&&!inspWin.closed)inspWin.close();if(_dirtyPack){e.preventDefault();e.returnValue='';}});
