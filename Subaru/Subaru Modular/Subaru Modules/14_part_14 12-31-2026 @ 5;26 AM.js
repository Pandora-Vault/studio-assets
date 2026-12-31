function runCaptionQA(){
  const bx=$('capQaBox');if(!bx)return;
  const cues=state.cues.filter(c=>!c.disabled).sort((a,b)=>a.start-b.start),issues=[];
  cues.forEach((c,i)=>{
    const d=c.end-c.start;
    if(d<0.5)issues.push({t:c.start,id:c.id,msg:'Too fast ('+d.toFixed(2)+'s): "'+c.text.slice(0,22)+'"'});
    if(d>4.0)issues.push({t:c.start,id:c.id,msg:'Too long ('+d.toFixed(1)+'s): "'+c.text.slice(0,22)+'"'});
    if(c.text.length>42)issues.push({t:c.start,id:c.id,msg:'Long line ('+c.text.length+' chars): "'+c.text.slice(0,22)+'"'});
    if(i>0&&c.start<cues[i-1].end-0.02)issues.push({t:c.start,id:c.id,msg:'Overlaps prev cue @ '+c.start.toFixed(2)+'s'});
  });
  if(!issues.length){bx.innerHTML='<div class="chk-row"><span>All '+cues.length+' cues passed QA!</span></div>';return;}
  bx.innerHTML=issues.slice(0,12).map(x=>'<div class="chk-row warn" style="cursor:pointer;padding:3px 6px;font-size:.69rem" onclick="goTo('+x.t.toFixed(2)+',\'sub\',\''+x.id+'\')"><span>'+esc(x.msg)+'</span></div>').join('')+(issues.length>12?'<div class="note">+'+(issues.length-12)+' more</div>':'');
}
const FONT_DB_NAME='pagetwo_studio_v6_fonts',FONT_DB_STORE='fonts';
function openFontDB(){return new Promise((res,rej)=>{if(!window.indexedDB){rej(new Error('no idb'));return;}const rq=indexedDB.open(FONT_DB_NAME,1);rq.onupgradeneeded=()=>{if(!rq.result.objectStoreNames.contains(FONT_DB_STORE))rq.result.createObjectStore(FONT_DB_STORE,{keyPath:'key'});};rq.onsuccess=()=>res(rq.result);rq.onerror=()=>rej(rq.error);});}
async function loadSavedFonts(){
  try{
    const db=await openFontDB();
    const list=await new Promise(res=>{const tx=db.transaction(FONT_DB_STORE,'readonly'),rq=tx.objectStore(FONT_DB_STORE).getAll();rq.onsuccess=()=>res(rq.result||[]);rq.onerror=()=>res([]);tx.oncomplete=()=>db.close();});
    for(const f of list){const ff=new FontFace(f.key,f.buf);await ff.load();document.fonts.add(ff);FONT_MAP[f.key]={label:f.label,css:'"'+f.key+'",sans-serif'};}
    if(list.length&&activeLibTab==='captions')renderLib();
  }catch{}
}
function uploadCustomFont(){
  const inp=document.createElement('input');inp.type='file';inp.accept='.ttf,.otf,.woff,.woff2';
  inp.onchange=async()=>{
    const f=inp.files?.[0];if(!f)return;
    try{
      const buf=await f.arrayBuffer(),lbl=f.name.replace(/\.[^.]+$/,'').slice(0,22),key='cf_'+lbl.toLowerCase().replace(/[^a-z0-9]+/g,'_');
      const ff=new FontFace(key,buf);await ff.load();document.fonts.add(ff);
      const db=await openFontDB(),tx=db.transaction(FONT_DB_STORE,'readwrite');tx.objectStore(FONT_DB_STORE).put({key,label:lbl,buf});tx.oncomplete=()=>db.close();
      FONT_MAP[key]={label:lbl+' (Custom)',css:'"'+key+'",sans-serif'};
      if(activeLibTab==='captions')renderLib();renderInsp();reqRender();setStatus('Loaded custom font: '+lbl);
    }catch(e){setStatus('Font err: '+e.message);}
  };inp.click();
}
loadSavedFonts();
function exportIORange(){
  if(loopIn===null||loopOut===null||loopOut<=loopIn+.1){setStatus('Press I and O on the timeline to mark a loop range first.');return;}
  window._expRange=[loopIn,loopOut];$('expModal').classList.remove('on');startExport(false);
  setStatus('Exporting range '+loopIn.toFixed(2)+'s - '+loopOut.toFixed(2)+'s...');
}
async function runExpAudioCheck(){
  const out=$('expAudioChkOut');if(!out)return;
  const estMB=((state.dur*(state.bps||16000000))/8/1e6).toFixed(1);
  out.textContent='Analyzing mix... (Est video size: ~'+estMB+' MB)';
  const buf=await renderOfflineAudio(0,state.dur,48000);
  if(!buf){out.textContent='No audio tracks found. Est video size: ~'+estMB+' MB';return;}
  const info=measureBufLUFS(buf);
  out.innerHTML='Projected: <b>'+info.lufs.toFixed(1)+' LUFS</b> &middot; Max Peak: <b style="color:'+(info.peakDb>=-0.3?'#ff4d61':'#7ef7a8')+'">'+fmtDb(info.peakDb)+' dB</b> &middot; Est MP4: <b>~'+estMB+' MB</b>';
}
function exportMissingListTxt(){
  const lines=['MISSING ASSET CHECKLIST - '+state.title,''];
  const missSh=state.shots.filter(s=>!getActVar(s).bg.assetId);
  lines.push('MISSING SHOTS ('+missSh.length+'):');
  missSh.forEach(s=>lines.push(' - '+s.name+' ('+s.start.toFixed(1)+'-'+s.end.toFixed(1)+'s) | File: '+(s.expectedFile||'(any)')+' | Hint: '+(s.assetHint||'')));
  const missSfx=getMissingSfxHits();
  lines.push('','MISSING SFX ('+missSfx.length+'):');
  missSfx.forEach(h=>lines.push(' - @'+h.t.toFixed(2)+'s | '+h.kind.toUpperCase()+' | '+h.lbl));
  const u=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain'})),a=document.createElement('a');
  a.href=u;a.download=(state.outName||'project')+'_missing_assets.txt';a.click();setTimeout(()=>URL.revokeObjectURL(u),4000);
  setStatus('Downloaded missing asset checklist!');
}
function filterShortcuts(q){
  q=String(q||'').trim().toLowerCase();
  const rows=q?SC_DATA.filter(([l,k])=>(l+' '+k).toLowerCase().includes(q)):SC_DATA;
  $('scGrid').innerHTML=rows.map(([l,k])=>'<div class="sc-row"><span>'+esc(l)+'</span><kbd>'+esc(k)+'</kbd></div>').join('')||'<p class="note">No matching shortcuts.</p>';
}
const _v62P4OrigCapSel=updCapSelBox;
updCapSelBox=function(){
  _v62P4OrigCapSel();
  const bx=$('capSelBox');if(!bx||bx.style.display==='none')return;
  let ml=bx.querySelector('.cap-sel-dot.ml'),mr=bx.querySelector('.cap-sel-dot.mr');
  if(!ml){
    ml=document.createElement('div');ml.className='cap-sel-dot ml';ml.title='Drag to resize caption wrap width';
    mr=document.createElement('div');mr.className='cap-sel-dot mr';mr.title='Drag to resize caption wrap width';
    bx.appendChild(ml);bx.appendChild(mr);
    [ml,mr].forEach(dot=>{
      dot.onpointerdown=e=>{
        if(sel.kind!=='sub')return;e.stopPropagation();e.preventDefault();pushUndo('Caption Width');
        const sb=$('stageBox'),sr=sb.getBoundingClientRect();
        const mv=me=>{const dist=Math.abs(me.clientX-(sr.left+sr.width/2));state.subCfg.maxW=Math.round(clamp((dist*2/Math.max(1,sr.width))*100,40,98));reqRender(true);};
        const up=()=>{window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);scheduleSave();if(activeLibTab==='captions')renderLib();reqRender();};
        window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);
      };
    });
  }
  ml.style.display=mr.style.display=sel.kind==='sub'?'block':'none';
};
const _v62P4OrigOpenExp=openExpModal;
openExpModal=function(){
  _v62P4OrigOpenExp();
  const chk=$('expChecks');
  if(chk){
    const miss=getMissingSfxHits().length;
    if(miss)chk.insertAdjacentHTML('beforeend','<div class="chk-row warn"><span>'+miss+' missing SFX clip(s) on timeline ([NO FILE])</span></div>');
    if(_dirtyPack)chk.insertAdjacentHTML('beforeend','<div class="chk-row warn"><span>Project has unsaved changes (*) - press Ctrl+S</span></div>');
  }
  const out=$('expAudioChkOut');if(out)out.textContent='Est MP4 size: ~'+((state.dur*(state.bps||16000000))/8/1e6).toFixed(1)+' MB (click Check LUFS / Peak for audio scan)';
};
const _v62P4OrigInsp=renderInsp;
renderInsp=function(){
  _v62P4OrigInsp();
  if((sel.extraRefs||[]).length>0||activeInspTab==='kf')return;
  const bd=$('inspBody');if(!bd)return;
  if(sel.kind==='shot'&&activeInspTab==='adjust'){
    const shId=sel.id,sec=bd.querySelector('.cc-body');
    if(sec)sec.insertAdjacentHTML('afterbegin','<div class="cc-btnrow">'+[['news','News'],['dark_doc','Dark Doc'],['warm','Warm'],['punchy','Punchy'],['noir','Noir'],['reset','Reset']].map(([k,l])=>'<button onclick="applyLookPreset(\''+shId+'\',\''+k+'\')">'+l+'</button>').join('')+'</div>');
  }
  if(sel.kind==='ov'&&activeInspTab==='style'){
    const sh=getShot(sel.shId)||getShot(activeShotId),ov=sh&&getOv(sh.id,sel.id);if(!ov)return;
    const fxSec='<div class="cc-sec"><div class="cc-hdr" onclick="this.parentNode.classList.toggle(\'folded\')"><div class="cc-hl"><span>Shadow, Stroke &amp; Chroma</span><span class="cc-car">&#x25BE;</span></div></div><div class="cc-body">'
      +ccRow({lbl:'Drop Shadow',kind:'ov',id:ov.id,shId:sh.id,prop:'shadow',val:ov.shadow||0,min:0,max:40,step:1,unit:'px',dec:0})
      +ccRow({lbl:'Stroke',kind:'ov',id:ov.id,shId:sh.id,prop:'strokeW',val:ov.strokeW||0,min:0,max:16,step:1,unit:'px',dec:0})
      +(ov.type==='image'?'<label class="cc-norm-lbl" style="font-size:.73rem"><input type="checkbox" class="cc-chk" '+(ov.chromaOn?'checked':'')+' onchange="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'chromaOn\',this.checked,1)"/>Chroma Key (Remove Screen)</label><div class="cc-g2"><label class="cc-flbl">Key Color<input class="cc-inp" type="color" style="padding:2px" value="'+(ov.chromaCol||'#00ff00')+'" oninput="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'chromaCol\',this.value)"/></label><label class="cc-flbl">Tolerance<input type="range" min="10" max="150" value="'+(ov.chromaTol??55)+'" oninput="ovSet(\''+sh.id+'\',\''+ov.id+'\',\'chromaTol\',+this.value)"/></label></div>':'')
      +'<div class="note" style="font-size:.66rem">Rich tags in text/pill: <code>[gold]word[/]</code>, <code>[red]..[/]</code>, <code>[grn]..[/]</code>, <code>[cyan]..[/]</code></div>'
      +'</div></div>';
    bd.insertAdjacentHTML('beforeend',fxSec);
  }
  if(sel.kind==='none'||!sel.id){
    const rf='<div class="cc-btnrow" style="margin-top:4px"><button class="acc" onclick="smartReframe(1080,1920)">Reframe 9:16</button><button onclick="smartReframe(1920,1080)">Reframe 16:9</button><button onclick="smartReframe(1080,1080)">1:1</button></div>';
    const secs=bd.querySelectorAll('.cc-body');if(secs[1])secs[1].insertAdjacentHTML('beforeend',rf);
  }
};
const _v62P4OrigCmds=_gsCommands;
_gsCommands=function(){
  return _v62P4OrigCmds().concat([
    {l:'Smart Reframe -> 9:16 Shorts',tag:'CMD',cls:'cmd',run:()=>smartReframe(1080,1920)},
    {l:'Smart Reframe -> 16:9 Long-Form',tag:'CMD',cls:'cmd',run:()=>smartReframe(1920,1080)},
    {l:'Caption QA Check',tag:'CMD',cls:'cmd',run:()=>{activeLibTab='captions';renderLibTabs();renderLib();runCaptionQA();}},
    {l:'Upload Custom Font (.ttf/.woff2)',tag:'CMD',cls:'cmd',run:()=>uploadCustomFont()},
    {l:'Export In-Out Loop Range',tag:'CMD',cls:'cmd',run:()=>exportIORange()},
    {l:'Export Audio Only (.wav)',tag:'CMD',cls:'cmd',run:()=>exportAudioWAV()},
    {l:'Export Missing Asset Checklist (.txt)',tag:'CMD',cls:'cmd',run:()=>exportMissingListTxt()}
  ]);
};
/* PT_V63_HEALTH */
function updProjHealth(){
  const bar=$('projHealthBar'),fill=$('phFill'),lbl=$('phLbl'),pop=$('projHealthPop');
  if(!bar||!fill||!lbl||!pop)return;
  const shots=state.shots||[],totSh=shots.length;
  const missSh=shots.filter(s=>!(getActVar(s)?.bg?.assetId&&mediaPool[getActVar(s).bg.assetId]));
  const okSh=totSh-missSh.length;
  const missSfx=typeof getMissingSfxHits==='function'?getMissingSfxHits():[];
  const hasVo=getVoClips().length>0;
  const over60=state.h>state.w&&state.dur>60;
  const pct=totSh?Math.round((okSh/totSh)*100):0;
  fill.style.width=pct+'%';
  fill.style.background=missSh.length||missSfx.length?(over60?'#ff4d61':'#fbbf24'):(over60?'#ff4d61':'#2ee66b');
  bar.classList.remove('ok','warn','err');
  const parts=[];
  if(missSh.length)parts.push(missSh.length+' img');
  if(missSfx.length)parts.push(missSfx.length+' sfx');
  if(!hasVo)parts.push('no VO');
  if(over60)parts.push('>60s');
  if(over60){bar.classList.add('err');lbl.textContent=parts.join(' / ');}
  else if(missSh.length||missSfx.length||!hasVo){bar.classList.add('warn');lbl.textContent=parts.join(' / ');}
  else{bar.classList.add('ok');lbl.textContent=okSh+'/'+totSh+' OK';}

  let rows='';
  if(over60)rows+='<div class="ph-sec">Policy Alert</div><div class="ph-item" style="border-color:#ff4d61"><span>Short is '+state.dur.toFixed(1)+'s (&gt;60s Content ID block risk)</span><span class="t" style="color:#ff8f9b">FIX</span></div>';
  if(missSh.length){
    rows+='<div class="ph-sec">Missing Shots ('+missSh.length+')</div>'+missSh.slice(0,8).map(s=>'<div class="ph-item" onclick="goTo('+(s.start+.05).toFixed(2)+',\'shot\',\''+s.id+'\')"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(s.name)+(s.expectedFile?' &middot; '+esc(s.expectedFile):'')+'</span><span class="t">'+s.start.toFixed(1)+'s</span></div>').join('')+(missSh.length>8?'<div class="note">+'+(missSh.length-8)+' more missing shots</div>':'');
  }
  if(missSfx.length){
    rows+='<div class="ph-sec">Missing SFX ('+missSfx.length+')</div>'+missSfx.slice(0,8).map(h=>'<div class="ph-item" onclick="goTo('+h.t.toFixed(2)+',\''+h.kind+'\',\''+h.id+'\')"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(h.lbl)+' ('+esc(h.kind)+')</span><span class="t">'+h.t.toFixed(1)+'s</span></div>').join('')+(missSfx.length>8?'<div class="note">+'+(missSfx.length-8)+' more missing SFX</div>':'');
  }
  if(!hasVo)rows+='<div class="ph-sec">Audio</div><div class="ph-item" onclick="activeLibTab=\'audio\';sfxUI.tab=\'proj\';renderLibTabs();renderLib()"><span>No voiceover (VO) loaded yet</span><span class="t">ADD</span></div>';
  const tagsReady=SFX_LIST.filter(k=>isSlotLinked(k)).length;
  if(tagsReady<SFX_LIST.length)rows+='<div class="ph-sec">SFX Tag Bank</div><div class="ph-item" onclick="activeLibTab=\'audio\';sfxUI.tab=\'slots\';renderLibTabs();renderLib()"><span>Tags linked: '+tagsReady+'/'+SFX_LIST.length+'</span><span class="t">TAGS</span></div>';
  if(!rows)rows='<div class="ph-ok-msg">All shots, VO &amp; SFX are linked. Ready to export!</div>';
  const acts='<div class="cc-btnrow" style="margin-top:3px"><button onclick="sfxAutoFillSlots()">Auto-Fill SFX</button><button onclick="activeLibTab=\'media\';mediaUI.f=\'chk\';renderLibTabs();renderLib()">Checklist</button><button class="acc" onclick="exportMissingListTxt()">Missing (.txt)</button></div>';
  pop.innerHTML='<div class="ph-pop-in"><div class="lr"><b style="font-size:.73rem;color:#fff">Project Health</b><span class="mut" style="font-size:.66rem">Shots '+okSh+'/'+totSh+' &middot; Tags '+tagsReady+'/'+SFX_LIST.length+'</span></div>'+rows+acts+'</div>';
}
drawMinimap=function(){updProjHealth();};
const _v63OrigLib=renderLib;
renderLib=function(){_v63OrigLib();updProjHealth();};
const _v63OrigTL=renderTimeline;
renderTimeline=function(){_v63OrigTL();updProjHealth();};
updProjHealth();
/* PT_V63_PRO_CAPS */
const PRO_NEON_PALS={
  cyber:['#FF2E44','#FFFFFF','#00E5FF','#C837FF','#FFD400','#FFFFFF'],
  fire:['#FF2E44','#FF6A00','#FFD400','#FFFFFF','#FF4D61','#FFAE33'],
  ice:['#00E5FF','#FFFFFF','#38BDF8','#A855F7','#7DD3FC','#FFFFFF'],
  clean:['#FFFFFF','#FFFFFF','#FFFFFF','#00E5FF','#FFFFFF','#FFD400'],
  custom:null
};
function getProGlowCol(st,idx,acc,sc){
  if(acc&&acc.k!=='n')return acc.col;
  if(st.pro==='tagY')return '#FFD400';
  if(st.pro==='tagP')return '#D946EF';
  if(st.pro==='cinema')return '#FFFFFF';
  const palKey=sc.neonPal||'cyber';
  if(palKey==='custom')return [sc.accent||'#FFD400',sc.red||'#FF3B4E',sc.green||'#2EE66B','#FFFFFF'][idx%4];
  const pal=PRO_NEON_PALS[palKey]||PRO_NEON_PALS.cyber;
  if(st.pro==='duoWhite')return (idx%3===0)?pal[0]:(idx%5===0)?pal[2]:'#FFFFFF';
  if(st.pro==='vapor')return ['#F472B6','#38BDF8','#C084FC','#FDE047'][idx%4];
  if(st.pro==='volt')return ['#00E5FF','#FF2E44','#FFD400','#C837FF'][idx%4];
  return pal[idx%pal.length];
}
function drawProGlowWord(c2,st,w,cx,y,fs,t,wp,isA,isP,acc,sc,S){
  const kind=st.pro;
  if(!isA&&!isP){
    if(kind==='cinema'||kind==='vapor'){c2.globalAlpha*=0.18;}
    else return;
  }
  const col=getProGlowCol(st,w.idx,acc,sc);
  const glowBase=(sc.glowAmt??24)*S;
  const doBlur=(sc.blurAnim!==false)&&!scrubRes&&(typeof c2.filter==='string');
  const u=isA?easeOut(clamp(wp*2.6)):1;
  const fade=isA?clamp(u*1.15):(kind==='vapor'?0.72:0.95);
  let dx=0,dy=0,scK=1,rot=0,bl=0;

  if(kind==='cycle'||kind==='duoWhite'||kind==='vapor'){
    if(isA){dx=-(1-u)*14*S;bl=(1-u)*10;scK=0.94+0.08*u;}
  }else if(kind==='wipe'){
    if(isA){bl=(1-u)*5;scK=0.97+0.03*u;}
  }else if(kind==='auraBlur'){
    if(isA){dy=(1-u)*18*S;bl=(1-u)*14;scK=0.92+0.12*u;}
    else if(isP)c2.globalAlpha*=0.72;
  }else if(kind==='laser'){
    if(isA){dy=(1-u)*8*S;bl=(1-u)*6;}
  }else if(kind==='prism'){
    if(isA){bl=(1-u)*6;scK=1.08-0.08*u;}
  }else if(kind==='tagY'||kind==='tagP'){
    rot=Math.sin(t*2.1+w.idx)*0.035;dy=Math.sin(t*3.1+w.idx)*4*S;
    if(isA){scK=1.06+0.08*Math.sin(u*Math.PI);bl=(1-u)*8;}
  }else if(kind==='cinema'){
    if(isA){dy=(1-u)*10*S;bl=(1-u)*7;}
  }else if(kind==='kinetic'){
    if(isA){const sp=spring(clamp(wp*2.4));scK=1.32-0.32*sp;bl=(1-u)*11;}
  }else if(kind==='volt'){
    if(isA){scK=1.04+0.08*Math.sin(t*22)*(1-wp*0.6);bl=(1-u)*6;}
  }

  c2.globalAlpha*=fade;
  c2.translate(cx+dx,y+dy);
  if(rot)c2.rotate(rot);
  if(scK!==1)c2.scale(scK,scK);

  if(kind==='wipe'&&isA&&u<0.99){
    const rw=(w.w+28*S)*u;
    c2.beginPath();c2.rect(-w.w/2-14*S,-fs*1.2,Math.max(4,rw),fs*2.4);c2.clip();
  }
  if(bl>0.5&&doBlur)c2.filter='blur('+bl.toFixed(1)+'px)';

  if(kind==='prism'&&isA){
    const sp=Math.max(0,10*S*(1-wp*2.2));
    if(sp>0.6){
      c2.fillStyle='rgba(255,46,68,0.85)';c2.fillText(w.word,-sp,0);
      c2.fillStyle='rgba(0,229,255,0.85)';c2.fillText(w.word,sp,0);
    }
  }

  // Subtle dark separation edge so neon glows cleanly even on bright daylight footage
  c2.strokeStyle='rgba(0,0,0,0.62)';
  c2.lineWidth=Math.max(1.5,2.6*S);
  c2.lineJoin='round';
  c2.strokeText(w.word,0,0);

  // Two-pass soft bloom (After Effects Deep Glow style)
  const flare=isA?(1.35-0.35*u):0.85;
  const gPx=glowBase*flare;
  if(gPx>0.5){
    c2.shadowColor=col;c2.shadowBlur=gPx*1.45;c2.fillStyle=col;c2.fillText(w.word,0,0);
    c2.shadowBlur=gPx*0.52;c2.fillText(w.word,0,0);
    c2.shadowBlur=0;
  }

  // Crisp readable core
  const brightCore=st.core&&(col!=='#FFFFFF')&&(kind==='cycle'||kind==='wipe'||kind==='volt'||kind==='kinetic'||kind==='laser');
  c2.fillStyle=col;c2.fillText(w.word,0,0);
  if(brightCore){
    c2.globalAlpha*=0.62;
    c2.fillStyle='#FFFFFF';
    c2.fillText(w.word,0,0);
  }
  if(kind==='laser'&&isA){
    c2.filter='none';c2.globalAlpha=1;
    const lw=w.w*easeOut(clamp(wp*1.8));
    c2.shadowColor=col;c2.shadowBlur=Math.max(4,gPx*0.8);
    c2.fillStyle='#FFFFFF';
    rrect(c2,-w.w/2,fs*0.52,Math.max(6*S,lw),4.5*S,3*S);c2.fill();
    c2.shadowBlur=0;
  }
  if(bl>0.5&&doBlur)c2.filter='none';
}
function drawProCapCardPrev(gx,ex,w,x,cy,ww,i,wp,isA,isP,now){
  const col=ex.pro==='tagY'?'#FFD400':ex.pro==='tagP'?'#D946EF':ex.pro==='cinema'?'#FFFFFF':(i===0?'#FF2E44':'#00E5FF');
  const u=isA?easeOut(clamp(wp*2.6)):1;
  let dx=isA?-(1-u)*6:0,dy=ex.pro==='auraBlur'&&isA?(1-u)*8:0;
  if(!isA&&!isP&&ex.pro!=='cinema'&&ex.pro!=='vapor')return;
  gx.globalAlpha=isA?clamp(u*1.2):(isP?0.9:0.25);
  gx.translate(x+dx,cy+dy);
  if(ex.pro==='wipe'&&isA&&u<0.99){gx.beginPath();gx.rect(-ww/2-4,-20,(ww+8)*u,40);gx.clip();}
  if(ex.pro==='kinetic'&&isA){const s=1.24-0.24*u;gx.scale(s,s);}
  if(ex.pro==='prism'&&isA){const sp=Math.max(0,4*(1-wp*2));gx.fillStyle='#ff2e44';gx.fillText(w,-sp,0);gx.fillStyle='#00e5ff';gx.fillText(w,sp,0);}
  gx.shadowColor=col;gx.shadowBlur=isA?13:7;gx.fillStyle=col;gx.fillText(w,0,0);
  gx.shadowBlur=0;
  if(ex.core&&col!=='#FFFFFF'){gx.globalAlpha*=0.58;gx.fillStyle='#FFFFFF';gx.fillText(w,0,0);}
  if(ex.pro==='laser'&&isA){gx.fillStyle='#fff';gx.fillRect(-ww/2,12,ww*u,3);}
}

/* PT_V64_P1_JS */
if (!ui.v64Layout) {
  ui.libW = 440;
  ui.inspW = 310;
  ui.tlH = 238;
  ui.rowH = 30;
  ui.v64Layout = true;
  saveUI();
}
const _v64OrigApplyUI = applyUI;
applyUI = function () {
  _v64OrigApplyUI();
  if (String(ui.prevZoom || 'fit') === 'fit') {
    const box = $('stageBox'), wrap = $('stageWrap');
    if (box && wrap) {
      const r = wrap.getBoundingClientRect();
      const ar = state.w / Math.max(1, state.h);
      let bw = Math.max(120, r.width - 68), bh = bw / ar;
      if (bh > r.height - 46 && r.height > 90) { bh = r.height - 46; bw = bh * ar; }
      box.style.width = Math.round(bw) + 'px';
      box.style.height = Math.round(bh) + 'px';
    }
  }
};
$('mResetUiBtn').onclick = () => {
  ui = { libW: 440, inspW: 310, tlH: 238, rowH: 30, tlZoom: 36, prevZoom: 'fit', uiScale: 1, inspScale: 1, exportEngine: ui.exportEngine || 'webcodecs', theme: ui.theme || 'teal', gridSz: ui.gridSz || 'm', v64Layout: true };
  saveUI(); applyUI(); renderTimeline(); reqRender();
};

/* PT_V64_P2_MEDIA */
if (!mediaUI.sub) mediaUI.sub = 'media';
if (!mediaUI.view) mediaUI.view = 'grid';
if (!mediaUI.sort) mediaUI.sort = 'new';

function ccmFmtDur(s) {
  s = Math.max(0, +s || 0);
  if (!isFinite(s) || s <= 0) return '00:00';
  const m = Math.floor(s / 60), sc = Math.floor(s % 60);
  return String(m).padStart(2, '0') + ':' + String(sc).padStart(2, '0');
}
function ccmIsMediaAdded(aid) {
  if (mediaUseCount(aid) > 0) return true;
  const a = state.audioCfg || {};
  if (a.voAssetId === aid || a.bgmAssetId === aid) return true;
  if ((a.voClips || []).some(c => c.assetId === aid)) return true;
  if ((a.bgmClips || []).some(c => c.assetId === aid)) return true;
  return (state.shots || []).some(s => Object.values(s.variants || {}).some(v => (v.sfx || []).some(x => x.assetId === aid)));
}
function ccmPaintAudWaves(root) {
  if (!root) return;
  root.querySelectorAll('canvas[data-mawav]').forEach(cv => {
    const m = mediaPool[cv.dataset.mawav];
    const g = cv.getContext('2d'), W = cv.width, H = cv.height;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#0f2336';
    g.fillRect(0, 0, W, H);
    const peaks = m?.peaks;
    if (!peaks || !peaks.length) {
      g.fillStyle = '#1fa2e6';
      for (let x = 6; x < W - 6; x += 5) {
        const h = Math.round(H * (0.18 + 0.48 * Math.abs(Math.sin(x * 0.14))));
        g.fillRect(x, H - h - 2, 3, h);
      }
      return;
    }
    const step = 4, bw = 2.5, n = Math.floor((W - 8) / step);
    for (let i = 0; i < n; i++) {
      const pi = clamp(Math.floor((i / Math.max(1, n)) * peaks.length), 0, peaks.length - 1);
      const amp = clamp(peaks[pi] || 0, 0, 1);
      const bh = Math.max(2, Math.round(amp * (H - 12)));
      const x = 4 + i * step, y = H - bh;
      g.fillStyle = '#1a9ce0';
      g.fillRect(x, y, bw, bh);
      if (amp > 0.72) { g.fillStyle = '#ff8a2b'; g.fillRect(x, y, bw, Math.min(3, bh)); }
    }
  });
}
function ccmCycleFilter() {
  const ord = ['all', 'img', 'vid', 'aud'];
  mediaUI.f = ord[(ord.indexOf(mediaUI.f) + 1) % ord.length];
  renderLib();
}
function ccmCycleSort() {
  const ord = ['new', 'name', 'kind'];
  mediaUI.sort = ord[(ord.indexOf(mediaUI.sort) + 1) % ord.length];
  renderLib();
}
function ccmAssignMediaSmart(aid) {
  const m = mediaPool[aid]; if (!m) return;
  if (m.kind === 'audio') { assignAudioAt(aid, 'vo', currentT, 0, false); return; }
  assignShotMedia(activeShotId, aid);
}
function ccmRenderMediaTab(body) {
  body.classList.add('lib-media-mode');
  const poolAll = Object.values(mediaPool);
  const favCnt = poolAll.filter(m => libMeta.mediaFavs.includes(m.id)).length;
  const missCnt = state.shots.filter(s => !getActVar(s).bg.assetId).length;
  if (mediaUI.sub === 'fav') mediaUI.f = 'all';
  const fLbl = { all: 'All', img: 'Images', vid: 'Videos', aud: 'Audio' }[mediaUI.f] || 'All';
  const sLbl = { new: 'Recent', name: 'A-Z', kind: 'Type' }[mediaUI.sort] || 'Recent';
  const headTxt = mediaUI.sub === 'shots' ? 'Timeline Shots' : mediaUI.sub === 'missing' ? 'Missing Assets' : mediaUI.sub === 'fav' ? 'Favorites' : fLbl;

  body.innerHTML =
    '<div class="ccm-side">' +
      '<div class="ccm-grp"><span>Import</span><span>&#x25B4;</span></div>' +
      '<button class="ccm-nav ' + (mediaUI.sub === 'media' ? 'on' : '') + '" onclick="mediaUI.sub=\'media\';renderLib()">Media<span class="ct">' + poolAll.length + '</span></button>' +
      '<button class="ccm-nav ' + (mediaUI.sub === 'shots' ? 'on' : '') + '" onclick="mediaUI.sub=\'shots\';renderLib()">Shots<span class="ct">' + state.shots.length + '</span></button>' +
      '<button class="ccm-nav ' + (mediaUI.sub === 'missing' ? 'on' : '') + '" onclick="mediaUI.sub=\'missing\';renderLib()">Missing<span class="ct" style="' + (missCnt ? 'color:#fbbf24' : '') + '">' + missCnt + '</span></button>' +
      '<button class="ccm-nav ' + (mediaUI.sub === 'fav' ? 'on' : '') + '" onclick="mediaUI.sub=\'fav\';renderLib()">Favorites<span class="ct">' + favCnt + '</span></button>' +
      '<div class="ccm-sep"></div>' +
      '<button class="ccm-act" onclick="window._htmlTgt=null;$(\'htmlShotInp\').value=\'\';$(\'htmlShotInp\').click()">+ HTML Shot</button>' +
      '<button class="ccm-act" onclick="autoMatch(false);relinkProjectSfx(true).then(r=>{renderTimeline();renderInsp();reqRender();if(r)setStatus(\'Auto-linked \'+r+\' SFX clip(s).\');})">Auto-Match</button>' +
      '<button class="ccm-act" onclick="deleteUnusedMedia()">Clean Unused</button>' +
      '<label class="chk" style="padding:5px 6px;font-size:.66rem;color:#9ea0b0;margin-top:auto"><input type="checkbox" ' + (state.syncMediaABC ? 'checked' : '') + ' onchange="state.syncMediaABC=this.checked"/> All A/B/C</label>' +
    '</div>' +
    '<div class="ccm-main">' +
      '<div class="ccm-bar">' +
        '<button class="ccm-imp" id="libUpBtn"><span class="pl">+</span>Import</button>' +
        '<button class="ccm-rec ' + (_micRec ? 'on' : '') + '" onclick="toggleMicRec()" title="Record Voiceover">' + (_micRec ? '&#x25A0; Stop' : '&#x25CF; Record') + '</button>' +
        '<div class="ccm-srch"><span class="ic">&#x2315;</span><input id="medSrchInp" type="text" placeholder="Search media" value="' + esc(mediaUI.q) + '" oninput="mediaUI.q=this.value;mediaRenderOnly()" /></div>' +
        '<button class="ccm-ico ' + (mediaUI.view === 'list' ? 'on' : '') + '" title="Toggle Grid / List" onclick="mediaUI.view=mediaUI.view===\'grid\'?\'list\':\'grid\';mediaRenderOnly()">' + (mediaUI.view === 'list' ? '&#x2630;' : '&#x25A6;') + '</button>' +
        '<button class="ccm-ico ' + (mediaUI.f !== 'all' ? 'on' : '') + '" title="Filter: ' + fLbl + ' (click to cycle)" onclick="ccmCycleFilter()">&#x25BD;</button>' +
        '<button class="ccm-ico" title="Sort: ' + sLbl + ' (click to cycle)" onclick="ccmCycleSort()">&#x21C5;</button>' +
      '</div>' +
      '<div class="ccm-hdr"><span>' + headTxt + '</span><span class="mut" id="medCnt" style="font-size:.66rem"></span></div>' +
      '<div class="ccm-scroll" id="libDrop"><div id="mediaPoolGrid"></div><div id="mediaShotsList" style="display:flex;flex-direction:column;gap:5px"></div></div>' +
    '</div>';

  $('libUpBtn').onclick = () => $('mediaInp').click();
  const dz = $('libDrop');
  dz.ondragover = e => { if (e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); dz.classList.add('drag'); } };
  dz.ondragleave = () => dz.classList.remove('drag');
  dz.ondrop = e => { e.preventDefault(); dz.classList.remove('drag'); if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files); };
  mediaRenderOnly();
}

const _v64OrigMediaRenderOnly = mediaRenderOnly;
mediaRenderOnly = function () {
  const mg = $('mediaPoolGrid'), sl = $('mediaShotsList'), cnt = $('medCnt');
  if (!mg || !sl) return;
  if (!$('libBody')?.classList.contains('lib-media-mode')) { _v64OrigMediaRenderOnly(); return; }
  const q = (mediaUI.q || '').trim().toLowerCase();

  if (mediaUI.sub === 'missing') {
    mg.className = '';
    renderMissingChecklist(mg, sl, q);
    if (cnt) cnt.textContent = state.shots.filter(s => !getActVar(s).bg.assetId).length + ' missing';
    return;
  }
  if (mediaUI.sub === 'shots') {
    mg.className = ''; mg.innerHTML = '';
    let shs = state.shots.slice();
    if (q) shs = shs.filter(s => (s.name + ' ' + (s.expectedFile || '')).toLowerCase().includes(q));
    if (cnt) cnt.textContent = shs.length + ' shots';
    sl.innerHTML = shs.map(s => {
      const vr = getActVar(s), m = vr.bg.assetId && mediaPool[vr.bg.assetId];
      const bgH = m ? (m.kind === 'image' ? '<img class="sh-bg" src="' + m.url + '"/>' : '<video class="sh-bg" src="' + m.url + '#t=0.1" muted preload="metadata"></video>') + '<div class="sh-bg-scrim"></div>' : '';
      const thH = m ? '<div class="sh-thumb">' + (m.kind === 'image' ? '<img src="' + m.url + '"/>' : '<video src="' + m.url + '#t=0.1" muted preload="metadata"></video>') + '</div>' : '<div class="sh-thumb no">--</div>';
      return '<div class="card-list-row ' + (m ? 'sh-row-ok' : 'sh-row-no') + '" data-drop-sh="' + s.id + '">' + bgH +
        '<div class="sh-fg" style="display:flex;align-items:center;flex-wrap:nowrap;flex:1;min-width:0;cursor:pointer;gap:7px" onclick="goTo(' + (s.start + 0.1) + ',\'shot\',\'' + s.id + '\')">' + thH +
        '<div style="flex:1;min-width:0"><div style="display:flex;align-items:center;min-width:0"><span class="sh-pill ' + (m ? 'ok' : 'no') + '">' + (m ? 'OK' : 'EMPTY') + '</span><b style="font-size:.76rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(s.name) + '</b></div>' +
        '<div class="mut" style="font-size:.66rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:' + (m ? '#9ef7be' : 'var(--mut)') + '">' + s.start.toFixed(1) + '-' + s.end.toFixed(1) + 's [' + s.active + ']' + (m ? ' &middot; ' + esc(m.name) : '') + '</div></div></div>' +
        '<button class="btn-xs sh-fg" onclick="window._htmlTgt=\'' + s.id + '\';$(\'htmlShotInp\').click()">HTML</button>' +
        '<button class="btn-xs btn-acc sh-fg" onclick="window._visTgt={kind:\'shot\',shId:\'' + s.id + '\'};$(\'slotVisInp\').click()">Up</button></div>';
    }).join('') || '<div class="ccm-empty">No matching shots.</div>';
    sl.querySelectorAll('[data-drop-sh]').forEach(el => {
      el.ondragover = e => { e.preventDefault(); el.classList.add('over'); };
      el.ondragleave = () => el.classList.remove('over');
      el.ondrop = async e => {
        e.preventDefault(); el.classList.remove('over');
        const f = e.dataTransfer?.files;
        if (f?.length) {
          const hf = Array.from(f).find(x => /\.html?$/i.test(x.name));
          if (hf) { await importShotHTMLFile(hf, el.dataset.dropSh); return; }
          const b = new Set(Object.keys(mediaPool)); await addFiles(f);
          const n = Object.keys(mediaPool).find(k => !b.has(k) && mediaPool[k].kind !== 'audio');
          if (n) assignShotMedia(el.dataset.dropSh, n); return;
        }
        const tx = e.dataTransfer?.getData('text/plain') || '';
        if (tx.startsWith('as:')) assignShotMedia(el.dataset.dropSh, tx.slice(3));
      };
    });
    return;
  }

  sl.innerHTML = '';
  let items = Object.values(mediaPool);
  if (mediaUI.sub === 'fav') items = items.filter(m => libMeta.mediaFavs.includes(m.id));
  else if (mediaUI.f === 'img') items = items.filter(m => m.kind === 'image');
  else if (mediaUI.f === 'vid') items = items.filter(m => m.kind === 'video');
  else if (mediaUI.f === 'aud') items = items.filter(m => m.kind === 'audio');
  if (q) items = items.filter(m => m.name.toLowerCase().includes(q));
  if (mediaUI.sort === 'name') items.sort((a, b) => a.name.localeCompare(b.name));
  else if (mediaUI.sort === 'kind') items.sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
  else items.reverse();
  if (cnt) cnt.textContent = items.length ? (items.length + (items.length === 1 ? ' item' : ' items')) : '';

  if (!items.length) {
    mg.className = '';
    mg.innerHTML = '<div class="ccm-empty" onclick="$(\'mediaInp\').click()"><b style="color:#00cae0">+ Import Media</b><br>Drop images, videos, or MP3/WAV voiceovers right here.</div>';
    return;
  }

  if (mediaUI.view === 'list') {
    mg.className = 'ccm-list';
    mg.innerHTML = items.map(m => {
      const added = ccmIsMediaAdded(m.id), fv = libMeta.mediaFavs.includes(m.id);
      const vis = m.kind === 'image' ? '<img src="' + m.url + '"/>' : m.kind === 'video' ? '<video src="' + m.url + '#t=0.1" muted preload="metadata"></video>' : '<canvas data-mawav="' + m.id + '" width="110" height="68"></canvas>';
      return '<div class="ccm-lrow" draggable="true" data-da="as:' + m.id + '" ondblclick="ccmAssignMediaSmart(\'' + m.id + '\')">' +
        '<div class="ccm-lth">' + vis + '</div>' +
        '<div style="flex:1;min-width:0"><div style="font-size:.73rem;font-weight:600;color:#e6e6ee;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(m.name) + '</div>' +
        '<div class="mut" style="font-size:.64rem">' + m.kind.toUpperCase() + (m.kind !== 'image' ? ' &middot; ' + ccmFmtDur(m.dur) : '') + (added ? ' &middot; Added' : '') + '</div></div>' +
        (m.kind === 'audio' ? '<button class="btn-xs" onclick="event.stopPropagation();toggleAudPreview(\'' + m.id + '\')">' + (_prevId === m.id ? '&#x25A0;' : '&#x25B6;') + '</button>' : '') +
        '<button class="btn-xs ' + (fv ? 'btn-gold' : '') + '" onclick="event.stopPropagation();libToggleFav(\'mediaFavs\',\'' + m.id + '\')">' + (fv ? '&#x2605;' : '&#x2606;') + '</button>' +
        '<button class="btn-xs btn-acc" onclick="event.stopPropagation();ccmAssignMediaSmart(\'' + m.id + '\')">+</button>' +
        '<button class="btn-xs btn-red" onclick="event.stopPropagation();delPoolItem(\'' + m.id + '\')">&times;</button></div>';
    }).join('');
  } else {
    mg.className = 'ccm-grid';
    mg.innerHTML = items.map(m => {
      const added = ccmIsMediaAdded(m.id), fv = libMeta.mediaFavs.includes(m.id);
      const low = m.kind === 'image' && ((m.el?.naturalWidth || 999) < 600);
      const lBdg = low ? '<span class="ccm-bdg-l low">LOW</span>' : added ? '<span class="ccm-bdg-l added">Added</span>' : m.kind === 'video' ? '<span class="ccm-bdg-l">VID</span>' : m.kind === 'audio' ? '<span class="ccm-bdg-l">AUD</span>' : '';
      const rBdg = m.kind !== 'image' ? '<span class="ccm-bdg-r">' + ccmFmtDur(m.dur) + '</span>' : '';
      const vis = m.kind === 'image' ? '<img src="' + m.url + '"/>' : m.kind === 'video' ? '<video src="' + m.url + '#t=0.1" muted preload="metadata"></video>' : '<canvas data-mawav="' + m.id + '" width="220" height="138"></canvas>';
      return '<div class="ccm-card" draggable="true" data-da="as:' + m.id + '" ondblclick="ccmAssignMediaSmart(\'' + m.id + '\')" title="' + esc(m.name) + ' (double-click to add)">' +
        '<div class="ccm-thumb tile-vis">' + vis + lBdg + rBdg +
          '<div class="ccm-hover-acts">' +
            (m.kind === 'audio' ? '<button class="ccm-hab" onclick="event.stopPropagation();toggleAudPreview(\'' + m.id + '\')">' + (_prevId === m.id ? '&#x25A0;' : '&#x25B6;') + '</button>' : '') +
            '<button class="ccm-hab fav" onclick="event.stopPropagation();libToggleFav(\'mediaFavs\',\'' + m.id + '\')">' + (fv ? '&#x2605;' : '&#x2606;') + '</button>' +
            '<button class="ccm-hab acc" onclick="event.stopPropagation();ccmAssignMediaSmart(\'' + m.id + '\')">+</button>' +
            '<button class="ccm-hab del" onclick="event.stopPropagation();delPoolItem(\'' + m.id + '\')">&times;</button>' +
          '</div>' +
        '</div>' +
        '<div class="ccm-name">' + esc(m.name) + '</div>' +
      '</div>';
    }).join('');
  }
  mg.querySelectorAll('[data-da]').forEach(el => { el.ondragstart = e => e.dataTransfer.setData('text/plain', el.dataset.da); });
  ccmPaintAudWaves(mg);
  bindMediaHoverScrub();
};

const _v64OrigRenderLib = renderLib;
renderLib = function () {
  const body = $('libBody'); if (!body) return;
  if (activeLibTab === 'media') { ccmRenderMediaTab(body); updProjHealth(); return; }
  body.classList.remove('lib-media-mode');
  _v64OrigRenderLib();
};

/* PT_V64_P3_TIMELINE */
const _v64FilmSvg = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#c8c8d4" stroke-width="1.6"><rect x="3" y="5" width="18" height="14" rx="2"/><line x1="7" y1="5" x2="7" y2="19"/><line x1="17" y1="5" x2="17" y2="19"/><line x1="3" y1="9.5" x2="7" y2="9.5"/><line x1="3" y1="14.5" x2="7" y2="14.5"/><line x1="17" y1="9.5" x2="21" y2="9.5"/><line x1="17" y1="14.5" x2="21" y2="14.5"/></svg>';

function _v64DrawCapWave(wc, peaks, totalDur, i0, i1, mainCol, peakCol, peakThr, loop) {
  if (!wc || !peaks || !peaks.length) return;
  const H = 30;
  if (wc.height !== H) wc.height = H;
  const W = wc.width, gx = wc.getContext('2d');
  gx.clearRect(0, 0, W, H);
  const td = Math.max(0.05, totalDur || 1), span = Math.max(0.01, i1 - i0);
  const step = 3, bw = 2, maxH = H - 10;
  for (let x = 0; x < W; x += step) {
    const rawT = i0 + (span * x) / Math.max(1, W);
    const tm = loop ? (((rawT % td) + td) % td) : rawT;
    if (!loop && (tm < 0 || tm > td)) continue;
    const idx = clamp(Math.floor((tm / td) * peaks.length), 0, peaks.length - 1);
    const amp = clamp(peaks[idx] || 0, 0, 1);
    const bh = Math.max(1, Math.round(amp * maxH));
    const y = H - bh;
    gx.fillStyle = mainCol;
    gx.fillRect(x, y, bw, bh);
    if (amp >= peakThr) {
      gx.fillStyle = peakCol;
      gx.fillRect(x, y, bw, Math.min(2, bh));
    }
  }
}

function _v64PolishTimeline() {
  const heads = $('tlHeads'), lanesWrap = $('tlLanes');
  if (!heads || !lanesWrap) return;
  const hRows = heads.querySelectorAll('.th-row');
  const lRows = lanesWrap.querySelectorAll('.tl-lane');
  lRows.forEach((ln, i) => {
    const fam = ln.dataset.fam || '';
    if (hRows[i] && fam) hRows[i].dataset.fam = fam;
  });
  lanesWrap.querySelectorAll('canvas.tl-wave[data-wf]').forEach(wc => {
    const m = mediaPool[wc.dataset.wf]; if (!m?.peaks?.length) return;
    const kind = wc.closest('.tl-item')?.dataset.kind || 'vo';
    const col = kind === 'bgm' ? '#2ee66b' : kind === 'sfx' ? '#ff6b81' : '#1fa2e6';
    const pCol = kind === 'bgm' ? '#ffd400' : kind === 'sfx' ? '#ffae33' : '#ff8a2b';
    const thr = kind === 'bgm' ? 0.78 : kind === 'sfx' ? 0.74 : 0.72;
    _v64DrawCapWave(wc, m.peaks, m.dur || 1, +wc.dataset.in, +wc.dataset.out, col, pCol, thr, kind === 'bgm');
  });
  lanesWrap.querySelectorAll('canvas.tl-wave[data-wslot]').forEach(wc => {
    const pk = typeof getSlotPeaks === 'function' ? getSlotPeaks(wc.dataset.wslot) : null;
    if (!pk?.peaks?.length) return;
    _v64DrawCapWave(wc, pk.peaks, pk.dur || 1, +wc.dataset.in, +wc.dataset.out, '#ff6b81', '#ffae33', 0.74, false);
  });
  lanesWrap.querySelectorAll('.tl-item').forEach(el => {
    const lbl = [...el.children].find(ch => ch.tagName === 'DIV' && ch.style.pointerEvents === 'none' && ch.style.zIndex === '2');
    if (lbl && !lbl.querySelector('.tl-pill')) {
      lbl.innerHTML = '<span class="tl-pill">' + lbl.innerHTML + '</span>';
    }
    if (el.dataset.kind === 'shot' && !el.querySelector('.tl-strip') && !el.querySelector('.tl-empty-ico')) {
      const ico = document.createElement('div');
      ico.className = 'tl-empty-ico';
      ico.innerHTML = _v64FilmSvg;
      el.appendChild(ico);
    }
  });
}

const _v64OrigRenderTL = renderTimeline;
renderTimeline = function () {
  _v64OrigRenderTL();
  _v64PolishTimeline();
};

/* PT_V65_AUTOSLICE */
function _asDetectGroup(shId) {
  const sh = getShot(shId) || state.shots[0];
  if (!sh) return [0, 0];
  const m = String(sh.name || '').match(/^(.+?)\s*#\d+/);
  if (m) {
    const pfx = m[1].trim().toLowerCase();
    const idxs = [];
    state.shots.forEach((s, i) => {
      const m2 = String(s.name || '').match(/^(.+?)\s*#\d+/);
      if (m2 && m2[1].trim().toLowerCase() === pfx) idxs.push(i);
    });
    if (idxs.length > 1) return [Math.min(...idxs), Math.max(...idxs)];
  }
  const cur = state.shots.indexOf(sh);
  return [cur, Math.min(state.shots.length - 1, cur + 3)];
}

function _asEnsureModal() {
  let m = $('autoSliceModal');
  if (m) return m;
  m = document.createElement('div');
  m.id = 'autoSliceModal';
  m.className = 'modal';
  m.innerHTML =
    '<div class="mbox" style="width:min(490px,95vw)">' +
      '<div class="row" style="justify-content:space-between"><h3>Auto-Slice Video &rarr; Shots</h3><button class="btn-xs" onclick="$(\'autoSliceModal\').classList.remove(\'on\')">&times;</button></div>' +
      '<p class="note">Pick one video clip to automatically fill a whole group of shots (like <b>Loki #1&ndash;#9</b>) with distinct moments or frames. Keeps every zoom curve, transition, badge &amp; SFX untouched.</p>' +
      '<div class="row" style="gap:6px"><select id="asVidSel" style="flex:1"></select><button class="btn-xs btn-acc" id="asPickVidBtn">+ Upload Video</button></div>' +
      '<div class="g2">' +
        '<label>From Shot<select id="asFromSel"></select></label>' +
        '<label>To Shot<select id="asToSel"></select></label>' +
      '</div>' +
      '<div class="g2">' +
        '<label>Fill Mode<select id="asModeSel"><option value="moving">Moving Video Moments (trim)</option><option value="stills">Captured Still Frames (JPG)</option><option value="hybrid">Hybrid (Alternate Moving + Still)</option></select></label>' +
        '<label>Edge Padding %<input id="asPadInp" type="number" min="0" max="30" value="5"/></label>' +
      '</div>' +
      '<div class="g2">' +
        '<label class="chk" style="font-size:.76rem"><input id="asSkipDark" type="checkbox" checked/> Skip dark/black frames</label>' +
        '<label class="chk" style="font-size:.76rem"><input id="asMuteVid" type="checkbox" checked/> Mute clip audio (keep music/SFX)</label>' +
      '</div>' +
      '<div class="g2">' +
        '<label>Range Start (s)<input id="asInInp" type="number" min="0" step="0.5" value="0"/></label>' +
        '<label>Range End (0 = full)<input id="asOutInp" type="number" min="0" step="0.5" value="0"/></label>' +
      '</div>' +
      '<div id="asStatus" class="note" style="color:var(--acc);min-height:18px"></div>' +
      '<div class="row" style="justify-content:flex-end;gap:6px">' +
        '<button class="btn-xs" onclick="$(\'autoSliceModal\').classList.remove(\'on\')">Cancel</button>' +
        '<button class="btn-xs btn-acc" id="asRunBtn" style="padding:6px 14px">Auto-Fill Group</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(m);
  $('asPickVidBtn').onclick = () => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'video/*,.mp4,.webm,.mov,.m4v';
    inp.onchange = async () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      $('asStatus').textContent = 'Loading ' + f.name + '...';
      const before = new Set(Object.keys(mediaPool));
      await addFiles([f]);
      const nid = Object.keys(mediaPool).find(k => !before.has(k) && mediaPool[k].kind === 'video');
      _asRefreshSelects(nid || null);
      $('asStatus').textContent = nid ? 'Ready: ' + f.name + ' (' + mediaPool[nid].dur.toFixed(1) + 's)' : 'Could not decode video.';
    };
    inp.click();
  };
  $('asRunBtn').onclick = _asExecute;
  return m;
}

function _asRefreshSelects(preferVidId) {
  const vids = Object.values(mediaPool).filter(x => x.kind === 'video');
  const vs = $('asVidSel');
  vs.innerHTML = vids.length
    ? vids.map(v => '<option value="' + v.id + '">' + esc(v.name) + ' (' + (v.dur || 0).toFixed(1) + 's)</option>').join('')
    : '<option value="">-- Click + Upload Video --</option>';
  if (preferVidId && mediaPool[preferVidId]) vs.value = preferVidId;
  const opts = state.shots.map((s, i) => '<option value="' + i + '">' + (i + 1) + '. ' + esc(s.name) + ' (' + s.start.toFixed(1) + 's)</option>').join('');
  $('asFromSel').innerHTML = opts;
  $('asToSel').innerHTML = opts;
}

function openAutoSliceModal() {
  _asEnsureModal();
  _asRefreshSelects(null);
  const [fI, tI] = _asDetectGroup(activeShotId);
  $('asFromSel').value = String(fI);
  $('asToSel').value = String(tI);
  $('asStatus').textContent = 'Auto-selected ' + (tI - fI + 1) + ' shot(s) in current group.';
  $('autoSliceModal').classList.add('on');
}

async function _asSeekFrame(vid, tgt) {
  return new Promise(res => {
    const done = () => { clearTimeout(tm); vid.removeEventListener('seeked', done); res(); };
    const tm = setTimeout(done, 650);
    vid.addEventListener('seeked', done);
    try { vid.currentTime = tgt; } catch { done(); }
  });
}

async function _asCaptureShotFrame(vid, srcTime, nameLbl, skipDark) {
  const vw = vid.videoWidth || 1080, vh = vid.videoHeight || 1920, dur = Math.max(0.5, vid.duration || 1);
  let tUse = clamp(srcTime, 0, Math.max(0, dur - 0.08));
  await _asSeekFrame(vid, tUse);
  if (skipDark) {
    const lc = document.createElement('canvas'); lc.width = 32; lc.height = 18;
    const lg = lc.getContext('2d', { willReadFrequently: true });
    for (let tries = 0; tries < 3; tries++) {
      lg.drawImage(vid, 0, 0, 32, 18);
      const d = lg.getImageData(0, 0, 32, 18).data;
      let sum = 0; for (let i = 0; i < d.length; i += 4) sum += (d[i] + d[i+1] + d[i+2]) / 3;
      if (sum / (32 * 18) >= 16) break;
      tUse = clamp(tUse + 0.4, 0, Math.max(0, dur - 0.08));
      await _asSeekFrame(vid, tUse);
    }
  }
  const c = document.createElement('canvas'); c.width = vw; c.height = vh;
  c.getContext('2d').drawImage(vid, 0, 0, vw, vh);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.88));
  if (!blob) return null;
  const aid = uid('as'), url = URL.createObjectURL(blob), im = new Image();
  await new Promise(ok => { const tm = setTimeout(ok, 2000); im.onload = im.onerror = () => { clearTimeout(tm); ok(); }; im.src = url; });
  mediaPool[aid] = { id: aid, name: nameLbl, kind: 'image', url, el: im, dur: 4, blob };
  if (typeof mkImgProxy === 'function') mkImgProxy(mediaPool[aid]);
  idbPut({ id: aid, name: nameLbl, kind: 'image', blob, dur: 4, peaks: [] });
  return aid;
}

async function _asExecute() {
  const vidId = $('asVidSel').value;
  const m = vidId && mediaPool[vidId];
  if (!m || m.kind !== 'video') { $('asStatus').textContent = 'Upload or pick a video first.'; return; }
  const i0 = Math.min(+$('asFromSel').value, +$('asToSel').value);
  const i1 = Math.max(+$('asFromSel').value, +$('asToSel').value);
  const targets = state.shots.slice(i0, i1 + 1);
  if (!targets.length) return;
  const mode = $('asModeSel').value;
  const skipDark = $('asSkipDark').checked;
  const muteVid = $('asMuteVid').checked;
  const padPct = clamp((+$('asPadInp').value || 0) / 100, 0, 0.3);
  const vDur = Math.max(0.5, m.dur || 1);
  const rInRaw = Math.max(0, +$('asInInp').value || 0);
  const rOutRaw = +$('asOutInp').value || 0;
  const rIn = rOutRaw > rInRaw ? clamp(rInRaw, 0, vDur - 0.3) : vDur * padPct;
  const rOut = rOutRaw > rInRaw ? clamp(rOutRaw, rIn + 0.3, vDur) : vDur * (1 - padPct);
  const span = Math.max(0.2, rOut - rIn);

  $('asRunBtn').disabled = true;
  pushUndo('Auto-Slice Video');

  let pv = null;
  if (mode === 'stills' || mode === 'hybrid') {
    pv = document.createElement('video');
    pv.src = m.url; pv.muted = true; pv.playsInline = true; pv.preload = 'auto';
    await new Promise(ok => { const tm = setTimeout(ok, 3000); pv.onloadedmetadata = pv.onerror = () => { clearTimeout(tm); ok(); }; });
  }

  for (let k = 0; k < targets.length; k++) {
    const sh = targets[k], sDur = Math.max(0.2, sh.end - sh.start);
    const frac = targets.length === 1 ? 0.5 : k / Math.max(1, targets.length - 1);
    const maxTrim = Math.max(rIn, rOut - sDur);
    const tPos = mode === 'stills' ? (rIn + frac * span) : (rIn + frac * Math.max(0, maxTrim - rIn));
    const useStill = mode === 'stills' || (mode === 'hybrid' && k % 2 === 1);
    $('asStatus').textContent = 'Slicing shot ' + (k + 1) + '/' + targets.length + '...';

    let assignId = m.id;
    if (useStill && pv) {
      const fn = m.name.replace(/\.[^.]+$/, '').slice(0, 18) + '_' + (k + 1) + '.jpg';
      const fid = await _asCaptureShotFrame(pv, tPos, fn, skipDark);
      if (fid) assignId = fid;
    }

    const vars = state.syncMediaABC ? Object.values(sh.variants) : [getActVar(sh)];
    vars.forEach(v => {
      v.bg.assetId = assignId;
      v.bg.trim = useStill ? 0 : +Math.max(0, tPos).toFixed(2);
      if (muteVid && !useStill) v.bg.vol = 0;
    });
  }
  if (pv) { pv.removeAttribute('src'); pv.load(); }

  $('asRunBtn').disabled = false;
  $('autoSliceModal').classList.remove('on');
  scheduleSave(); renderLib(); renderTimeline(); renderInsp(); reqRender();
  setStatus('Auto-sliced "' + m.name + '" across ' + targets.length + ' shot(s)!');
}

/* Inject 1-click Slice button in Player header + Ctrl+K command */
(function _asWireUI() {
  const hb = $('hintsToggleBtn');
  if (hb && !$('sliceBtn')) {
    hb.insertAdjacentHTML('beforebegin', '<button class="btn-xs btn-gold" id="sliceBtn" title="Upload 1 video to auto-fill a group of shots">Slice</button>');
    $('sliceBtn').onclick = openAutoSliceModal;
  }
  if (typeof _gsCommands === 'function') {
    const _asOrigCmds = _gsCommands;
    _gsCommands = function () {
      return _asOrigCmds().concat([{ l: 'Auto-Slice Video into Shot Group', tag: 'CMD', cls: 'cmd', run: openAutoSliceModal }]);
    };
  }
})();

/* PT_V66_GLOBAL_SFX */
function getGlobalSfx() {
  if (!state.audioCfg) state.audioCfg = mkAudioCfg();
  if (!Array.isArray(state.audioCfg.sfxClips)) state.audioCfg.sfxClips = [];
  return state.audioCfg.sfxClips;
}
function findGlobalSfx(id) { return getGlobalSfx().find(x => x.id === id) || null; }

function mkGlobalSfx(o) {
  const x = Object.assign({
    id: safeId(o.id || uid('sx'), 'sx'),
    source: o.source || 'builtin',
    kind: o.kind || 'pop',
    assetId: o.assetId || null,
    expectedFile: o.expectedFile || '',
    name: o.name || o.kind || 'SFX',
    start: Math.max(0, +o.start || 0),
    inT: Math.max(0, +o.inT || 0),
    dur: (o.dur > 0 ? +o.dur : null),
    vol: (o.vol !== undefined ? +o.vol : 0.85),
    fadeIn: Math.max(0, +o.fadeIn || 0),
    fadeOut: Math.max(0, +o.fadeOut || 0),
    lane: Math.max(0, Math.floor(+o.lane || 0)),
    disabled: Boolean(o.disabled)
  }, o || {});
  delete x.off;
  x.start = +Math.max(0, +x.start || 0).toFixed(3);
  return x;
}

function migrateShotsSfxToGlobal(st) {
  if (!st || !Array.isArray(st.shots)) return 0;
  if (!st.audioCfg) st.audioCfg = mkAudioCfg();
  if (!Array.isArray(st.audioCfg.sfxClips)) st.audioCfg.sfxClips = [];
  const seen = new Set(st.audioCfg.sfxClips.map(x => x.id));
  let moved = 0;
  st.shots.forEach(sh => {
    const vr = sh.variants && (sh.variants[sh.active] || sh.variants.A || Object.values(sh.variants)[0]);
    if (vr && Array.isArray(vr.sfx)) {
      vr.sfx.forEach(sx => {
        if (!sx) return;
        let id = safeId(sx.id || uid('sx'), 'sx');
        if (seen.has(id)) id = uid('sx');
        seen.add(id);
        const absStart = +Math.max(0, (+sh.start || 0) + (+sx.off || 0)).toFixed(3);
        const copy = clone(sx);
        copy.id = id;
        copy.start = absStart;
        delete copy.off;
        st.audioCfg.sfxClips.push(mkGlobalSfx(copy));
        moved++;
      });
    }
    Object.values(sh.variants || {}).forEach(v => { v.sfx = []; });
  });
  st.audioCfg.sfxClips.sort((a, b) => a.start - b.start);
  if (moved && typeof autoPackAllTracks === 'function') autoPackAllTracks(st);
  return moved;
}

const _v66OrigMkAud = mkAudioCfg;
mkAudioCfg = function (o = {}) {
  const r = _v66OrigMkAud(o);
  r.sfxClips = Array.isArray(o?.sfxClips) ? o.sfxClips.map(mkGlobalSfx) : [];
  return r;
};

const _v66OrigNorm = normalizeProject;
normalizeProject = function (d, keepAssets = false) {
  const st = _v66OrigNorm(d, keepAssets);
  if (!Array.isArray(st.audioCfg.sfxClips)) st.audioCfg.sfxClips = [];
  if (!keepAssets) st.audioCfg.sfxClips.forEach(sx => { if (sx.source === 'custom') sx.assetId = null; });
  migrateShotsSfxToGlobal(st);
  return st;
};

const _v66OrigLoad = loadPackText;
loadPackText = function (raw) {
  _v66OrigLoad(raw);
  const mv = migrateShotsSfxToGlobal(state);
  relinkProjectSfx(true).then(() => { renderTimeline(); renderInsp(); updProjHealth(); });
  if (mv) { scheduleSave(); renderTimeline(); setStatus('Moved ' + mv + ' SFX clip(s) onto global SFX tracks!'); }
};

const _v66OrigPrune = pruneRefs;
pruneRefs = function () {
  _v66OrigPrune();
  getGlobalSfx().forEach(sx => { if (sx.source === 'custom' && sx.assetId && !mediaPool[sx.assetId]) sx.assetId = null; });
};

const _v66OrigGetSfxCnt = getAllSfxCount;
getAllSfxCount = function () {
  let mx = _v66OrigGetSfxCnt();
  getGlobalSfx().forEach(x => { mx = Math.max(mx, (x.lane || 0) + 1); });
  return Math.max(1, mx);
};

const _v66OrigAutoPack = autoPackAllTracks;
autoPackAllTracks = function (st) {
  _v66OrigAutoPack(st);
  if (st?.audioCfg?.sfxClips?.length) {
    const mxS = autoPackLaneArr(st.audioCfg.sfxClips, x => [Math.max(0, +x.start || 0), (+x.start || 0) + Math.max(0.05, x.dur > 0 ? +x.dur : (BUILTIN_SFX_DUR[x.kind] || 0.25))]);
    st.tracks.sfxCount = Math.max(st.tracks.sfxCount || 1, mxS);
  }
};

relinkProjectSfx = async function (silent = true) {
  let linked = 0;
  const audPool = Object.values(mediaPool).filter(m => m.kind === 'audio' && m.buf);
  const list = getGlobalSfx();
  for (const sx of list) {
    if (sx.source !== 'custom') continue;
    if (sx.assetId && mediaPool[sx.assetId]?.buf) continue;
    const want = normSfxKey(sx.expectedFile || sx.name || '');
    if (!want) continue;
    const pm = audPool.find(m => normSfxKey(m.name) === want) || (want.length >= 6 ? audPool.find(m => normSfxKey(m.name).includes(want)) : null);
    if (pm) { sx.assetId = pm.id; linked++; continue; }
    const cm = sfxCatalog.find(x => normSfxKey(x.rawName) === want || normSfxKey(x.name) === want) || (want.length >= 6 ? sfxCatalog.find(x => normSfxKey(x.rawName).includes(want)) : null);
    if (cm) { const aid = await sfxEnsureInPool(cm.id); if (aid) { sx.assetId = aid; linked++; } }
  }
  if (linked) { scheduleSave(); if (!silent) setStatus('Relinked ' + linked + ' global SFX clip(s).'); }
  return linked;
};

const _v66OrigPreload = preloadSlotsForShots;
preloadSlotsForShots = async function (shots) {
  await _v66OrigPreload(shots);
  const keys = new Set();
  getGlobalSfx().forEach(sx => { if (!sx.disabled && sx.source === 'builtin' && sx.kind) keys.add(sx.kind); });
  if (keys.size) await Promise.all([...keys].map(k => decodeSlotBuf(k)));
};

getMissingSfxHits = function () {
  const hits = [];
  (state.shots || []).forEach(sh => {
    const vr = getActVar(sh);
    if (vr?.bg?.transSfx && !isSlotLinked(vr.bg.transSfx)) hits.push({ t: sh.start, kind: 'trans', id: sh.id, shId: sh.id, lbl: vr.bg.transSfx });
  });
  getGlobalSfx().forEach(sx => {
    if (!sx.disabled && !isSfxReady(sx)) hits.push({ t: sx.start, kind: 'sfx', id: sx.id, shId: null, lbl: sx.expectedFile || sx.name || sx.kind });
  });
  return hits.sort((a, b) => a.t - b.t);
};

const _v66OrigKFTgt = getKFTarget;
getKFTarget = function (kind, id, shId, mutate) {
  if (kind === 'sfx') {
    const sx = findGlobalSfx(id);
    if (sx) return { obj: sx, start: sx.start, dur: Math.max(0.04, getSfxDur(sx)), shId: null };
  }
  return _v66OrigKFTgt(kind, id, shId, mutate);
};

const _v66OrigGetClip = getClipObj;
getClipObj = function (kind, id, shId) {
  if (kind === 'sfx') { const sx = findGlobalSfx(id); if (sx) return sx; }
  return _v66OrigGetClip(kind, id, shId);
};

addSfxAt = function (k, t, lane = 0) {
  pushUndo('Add SFX');
  const s = mkGlobalSfx({ kind: k, name: k.toUpperCase(), start: Math.max(0, t), lane: Math.max(0, +lane || 0), vol: 0.85 });
  getGlobalSfx().push(s);
  getGlobalSfx().sort((a, b) => a.start - b.start);
  state.tracks.sfxCount = Math.max(getAllSfxCount(), s.lane + 1);
  selectItem('sfx', s.id, null, false);
  scheduleSave(); renderTimeline(); renderInsp(); playBuiltinSFX(k, 0.85);
};

addCustomSfx = function (aid) {
  const m = mediaPool[aid]; if (!m) return;
  pushUndo('Add SFX');
  const s = mkGlobalSfx({ source: 'custom', assetId: aid, expectedFile: m.name, name: m.name, start: Math.max(0, currentT), dur: (m.dur > 0 && m.dur <= 5 ? +m.dur.toFixed(2) : null), vol: 0.9 });
  getGlobalSfx().push(s);
  getGlobalSfx().sort((a, b) => a.start - b.start);
  selectItem('sfx', s.id, null, false);
  scheduleSave(); renderTimeline(); renderInsp(); playSFXItem(s);
};

sfxDropAt = async function (id, atT, lane = 0) {
  const aid = await sfxEnsureInPool(id); if (!aid) return;
  const m = mediaPool[aid];
  pushUndo('Drop SFX');
  const s = mkGlobalSfx({ source: 'custom', assetId: aid, expectedFile: m.name, name: m.name, start: Math.max(0, atT), lane: Math.max(0, +lane || 0), dur: (m.dur > 0 && m.dur <= 5 ? +m.dur.toFixed(2) : null), vol: 0.85 });
  getGlobalSfx().push(s);
  getGlobalSfx().sort((a, b) => a.start - b.start);
  state.tracks.sfxCount = Math.max(getAllSfxCount(), s.lane + 1);
  sfxTrackRecent(id);
  selectItem('sfx', s.id, null, false);
  scheduleSave(); renderTimeline(); renderInsp(); playSFXItem(s);
};

sfxSet = function (shId, sxId, k, v, ref = 0) {
  const sx = findGlobalSfx(sxId); if (!sx) return;
  if (ref) pushUndo();
  sx[k] = v;
  scheduleSave();
  if (ref) { renderTimeline(); renderInsp(); }
};

setSfxTDE = function (shId, sxId, f, v) {
  const sx = findGlobalSfx(sxId); if (!sx || isNaN(v)) return;
  pushUndo('Edit SFX Time');
  const d = getSfxDur(sx);
  if (f === 'start') sx.start = +Math.max(0, v).toFixed(3);
  else if (f === 'dur') sx.dur = +Math.max(0.04, v).toFixed(3);
  else sx.dur = +Math.max(0.04, v - sx.start).toFixed(3);
  if (sx.start + getSfxDur(sx) > state.dur) state.dur = +(sx.start + getSfxDur(sx)).toFixed(2);
  getGlobalSfx().sort((a, b) => a.start - b.start);
  scheduleSave(); renderTimeline(); renderInsp();
};

trimSfxToCut = function (shId, sxId) {
  const sx = findGlobalSfx(sxId); if (!sx) return;
  const nxt = state.shots.map(s => s.end).filter(e => e > sx.start + 0.05).sort((a, b) => a - b)[0];
  if (!nxt) { setStatus('No shot cut after this SFX.'); return; }
  const rem = Math.max(0.06, nxt - sx.start);
  pushUndo('Fit SFX Cut'); sx.dur = +rem.toFixed(2); sx.fadeOut = Math.min(0.08, rem * 0.25);
  scheduleSave(); renderTimeline(); renderInsp(); setStatus('Trimmed SFX to cut (' + sx.dur + 's)');
};

const _v66OrigDelSel = deleteSelected;
deleteSelected = function () {
  if (sel.kind === 'sfx' && sel.id) {
    pushUndo('Delete SFX');
    if (sel.extraRefs?.length) deleteExtraRefs();
    state.audioCfg.sfxClips = getGlobalSfx().filter(x => x.id !== sel.id);
    sel = { kind: 'none', id: null, shId: null, extraIds: [], extraRefs: [] };
    scheduleSave(); refreshAll(); return;
  }
  _v66OrigDelSel();
};

const _v66OrigDelExtra = deleteExtraRefs;
deleteExtraRefs = function () {
  const sfxIds = new Set((sel.extraRefs || []).filter(r => r?.kind === 'sfx').map(r => r.id));
  if (sfxIds.size) state.audioCfg.sfxClips = getGlobalSfx().filter(x => !sfxIds.has(x.id));
  _v66OrigDelExtra();
};

const _v66OrigShiftExtra = shiftSelectedExtras;
shiftSelectedExtras = function (dt, skipId, skipGrp) {
  if (Math.abs(dt) < 0.002) return;
  (sel.extraRefs || []).forEach(r => {
    if (r?.kind === 'sfx' && r.id !== skipId) {
      const sx = findGlobalSfx(r.id);
      if (sx) sx.start = +Math.max(0, sx.start + dt).toFixed(3);
    }
  });
  _v66OrigShiftExtra(dt, skipId, skipGrp);
  getGlobalSfx().sort((a, b) => a.start - b.start);
};

const _v66OrigDup = duplicateSel;
duplicateSel = function () {
  if (sel.kind === 'sfx' && sel.id) {
    const sx = findGlobalSfx(sel.id); if (!sx) return;
    pushUndo('Duplicate SFX');
    const c = mkGlobalSfx(Object.assign(clone(sx), { id: uid('sx'), start: +(sx.start + Math.max(0.2, getSfxDur(sx))).toFixed(3) }));
    getGlobalSfx().push(c);
    getGlobalSfx().sort((a, b) => a.start - b.start);
    selectItem('sfx', c.id, null, false);
    scheduleSave(); refreshAll(); setStatus('Duplicated SFX'); return;
  }
  _v66OrigDup();
};

const _v66OrigTogDis = toggleDisableSel;
toggleDisableSel = function () {
  if (sel.kind === 'sfx' && sel.id) {
    const sx = findGlobalSfx(sel.id); if (!sx) return;
    pushUndo('Toggle SFX'); sx.disabled = !sx.disabled;
    scheduleSave(); renderTimeline(); renderInsp(); return;
  }
  _v66OrigTogDis();
};

const _v66OrigNudgeLane = nudgeSelLane;
nudgeSelLane = function (visDir) {
  if (sel.kind === 'sfx' && sel.id) {
    const sx = findGlobalSfx(sel.id); if (!sx) return;
    const nl = (sx.lane || 0) - visDir; if (nl < 0) return;
    pushUndo('Move SFX Track'); sx.lane = nl;
    state.tracks.sfxCount = Math.max(getAllSfxCount(), nl + 1);
    scheduleSave(); renderTimeline(); renderInsp(); return;
  }
  _v66OrigNudgeLane(visDir);
};

const _v66OrigNudgeT = nudgeSelTime;
nudgeSelTime = function (dt) {
  if (sel.kind === 'sfx' && sel.id) {
    const sx = findGlobalSfx(sel.id); if (!sx) return;
    pushUndo('Nudge SFX'); sx.start = +Math.max(0, sx.start + dt).toFixed(3);
    getGlobalSfx().sort((a, b) => a.start - b.start);
    scheduleSave(); renderTimeline(); renderInsp(); return;
  }
  _v66OrigNudgeT(dt);
};

const _v66OrigSplit = splitAtPlayhead;
splitAtPlayhead = function (allTracks = false) {
  if (sel.kind === 'sfx' && sel.id && !allTracks) {
    const t = r3(currentT), sx = findGlobalSfx(sel.id); if (!sx) return;
    const d = getSfxDur(sx);
    if (t <= sx.start + 0.04 || t >= sx.start + d - 0.04) { setStatus('Playhead is not inside selected SFX.'); return; }
    pushUndo('Split SFX');
    const ld = r3(t - sx.start), rd = r3(d - ld);
    const p2 = mkGlobalSfx(Object.assign(clone(sx), { id: uid('sx'), name: (sx.name || 'SFX') + ' (2)', start: t, inT: r3((sx.inT || 0) + ld), dur: rd, fadeIn: Math.max(0.008, sx.fadeIn || 0) }));
    sx.dur = ld; sx.fadeOut = Math.max(0.008, sx.fadeOut || 0);
    getGlobalSfx().push(p2); getGlobalSfx().sort((a, b) => a.start - b.start);
    selectItem('sfx', p2.id, null, false);
    scheduleSave(); refreshAll(); setStatus('Split SFX @ ' + t.toFixed(2) + 's'); return;
  }
  _v66OrigSplit(allTracks);
};

const _v66OrigDelTrk = deleteTrack;
deleteTrack = function (fam, idx) {
  if (fam === 'sfx' && idx > 0) {
    const hit = getGlobalSfx().filter(o => (o.lane || 0) === idx);
    if (hit.length && !confirm('SFX ' + (idx + 1) + ' has ' + hit.length + ' clip(s). Move them to SFX 1 and remove this track?')) return;
    pushUndo('Delete SFX Track');
    getGlobalSfx().forEach(o => { if ((o.lane || 0) === idx) o.lane = 0; else if ((o.lane || 0) > idx) o.lane--; });
    state.tracks.sfxCount = Math.max(1, getAllSfxCount() - 1);
    scheduleSave(); renderTimeline(); return;
  }
  _v66OrigDelTrk(fam, idx);
};

const _v66OrigMoveLane = moveTrackLane;
moveTrackLane = function (fam, fromIdx, toIdx) {
  if (fam === 'sfx') {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return;
    pushUndo('Move SFX Track');
    getGlobalSfx().forEach(o => {
      const ln = Math.max(0, +o.lane || 0);
      if (ln === fromIdx) o.lane = toIdx;
      else if (fromIdx < toIdx && ln > fromIdx && ln <= toIdx) o.lane = ln - 1;
      else if (fromIdx > toIdx && ln >= toIdx && ln < fromIdx) o.lane = ln + 1;
    });
    scheduleSave(); renderTimeline(); return;
  }
  _v66OrigMoveLane(fam, fromIdx, toIdx);
};

const _v66OrigApplyOrd = applyTrackLaneOrder;
applyTrackLaneOrder = function (fam, oldToNew, movedOldIdx) {
  if (fam === 'sfx') {
    getGlobalSfx().forEach(o => { const c = Math.max(0, +o.lane || 0); if (oldToNew[c] !== undefined) o.lane = oldToNew[c]; });
  }
  _v66OrigApplyOrd(fam, oldToNew, movedOldIdx);
};

const _v66OrigDupTrk = duplicateTrack;
duplicateTrack = function (fam, idx) {
  if (fam === 'sfx') {
    pushUndo('Duplicate SFX Track');
    const n = getAllSfxCount();
    getGlobalSfx().filter(o => (o.lane || 0) === idx).forEach(o => {
      getGlobalSfx().push(mkGlobalSfx(Object.assign(clone(o), { id: uid('sx'), lane: n })));
    });
    state.tracks.sfxCount = n + 1;
    scheduleSave(); renderTimeline(); return;
  }
  _v66OrigDupTrk(fam, idx);
};

const _v66OrigTrimModal = openSfxTrimModal;
openSfxTrimModal = async function (mode, key, shId = '') {
  if (mode !== 'clip') return _v66OrigTrimModal(mode, key, shId);
  const sx = findGlobalSfx(key); if (!sx) return _v66OrigTrimModal(mode, key, shId);
  const buf = sx.source === 'custom' ? mediaPool[sx.assetId]?.buf : (getSlotBufSync(sx.kind) || await decodeSlotBuf(sx.kind));
  if (!buf) { setStatus('Audio file not loaded yet - link SFX folder first.'); return; }
  const tot = +buf.duration.toFixed(3), inT = +sx.inT || 0, dur = sx.dur > 0 ? +sx.dur : 0;
  _stCtx = { mode: 'gclip', key, shId: '', buf, inT: clamp(inT, 0, Math.max(0, tot - 0.04)), dur: dur > 0 ? clamp(dur, 0.04, tot - inT) : tot - inT, tot, node: null };
  $('stTitle').textContent = 'Trim SFX: ' + (sx.name || sx.kind);
  $('stTotal').textContent = 'Full: ' + tot.toFixed(2) + 's';
  $('sfxTrimModal').classList.add('on'); stSyncUI(); stDrawWave(); stBindCanvas();
};

const _v66OrigStApply = stApplyTrim;
stApplyTrim = function () {
  if (_stCtx?.mode === 'gclip') {
    const sx = findGlobalSfx(_stCtx.key);
    if (sx) { pushUndo('Trim SFX'); sx.inT = +_stCtx.inT.toFixed(3); sx.dur = +_stCtx.dur.toFixed(3); scheduleSave(); }
    closeSfxTrimModal(); renderTimeline(); renderInsp(); setStatus('Applied SFX trim!'); return;
  }
  _v66OrigStApply();
};

/* Fire global SFX accurately at exact timestamp regardless of shot cuts */
const _v66OrigRender = render;
render = function (t, allowSFX, exporting = false) {
  if (allowSFX && !exporting && !isMuted('sfx') && state.audioCfg?.sfxOn) {
    getGlobalSfx().forEach(sx => {
      const k = 'gsx_' + sx.id;
      if (!sx.disabled && !laneAudMuted('sfx', sx.lane || 0) && t >= sx.start && t < sx.start + 0.25 && !firedSfx[k]) {
        firedSfx[k] = true;
        playSFXItem(sx);
      }
    });
  }
  _v66OrigRender(t, allowSFX, exporting);
};

/* Mix global sfxClips cleanly into Offline MP4 & WAV export */
renderOfflineAudio = async function (st, en, sr = 48000) {
  const a = state.audioCfg, dur = Math.max(0.1, en - st), vos = getVoClips(), bgms = getBgmClips(), sfxAll = getGlobalSfx();
  const inS = state.shots.filter(s => s.end > st && s.start < en);
  const hasSfx = a.sfxOn && !isMuted('sfx') && (sfxAll.some(x => !x.disabled && x.start < en && x.start + getSfxDur(x) > st) || inS.some(s => Boolean(getActVar(s)?.bg?.transSfx)));
  const vidAudShots = !isMuted('shot') ? inS.filter(s => { const vr = getActVar(s), m = vr?.bg?.assetId && mediaPool[vr.bg.assetId]; return !s.disabled && ((vr?.bg?.vol || 0) > 0 || typeof vr?.bg?.db === 'number') && m?.kind === 'video' && m.blob; }) : [];
  if (!vos.length && !bgms.length && !hasSfx && !vidAudShots.length) return null;
  if (a.sfxOn && !isMuted('sfx')) await preloadSlotsForShots(inS);
  const oac = new OfflineAudioContext(2, Math.max(1, Math.ceil(dur * sr)), sr);
  const vG = oac.createGain(), bG = oac.createGain(), sG = oac.createGain();
  vG.gain.value = (a.voMute || isMuted('vo')) ? 0 : dbToLin(getMasterDb('vo'));
  sG.gain.value = (!a.sfxOn || isMuted('sfx')) ? 0 : dbToLin(getMasterDb('sfx'));
  const olim = oac.createDynamicsCompressor(); olim.threshold.value = a.normOn ? -1.0 : 0; olim.knee.value = 6; olim.ratio.value = a.normOn ? 14 : 1; olim.attack.value = 0.003; olim.release.value = 0.12;
  vG.connect(olim); bG.connect(olim); sG.connect(olim); olim.connect(oac.destination);
  let smBv = dbToLin(getMasterDb('bgm'));
  for (let lt = 0; lt <= dur; lt += 0.02) {
    const gt = st + lt, silB = (a.silences || []).some(x => (x.target === 'bgm' || x.target === 'both' || !x.target) && gt >= x.start && gt <= x.end);
    const silV = (a.silences || []).some(x => (x.target === 'vo' || x.target === 'both') && gt >= x.start && gt <= x.end);
    let tgtBv = (a.bgmMute || isMuted('bgm') || silB) ? 0 : dbToLin(getMasterDb('bgm'));
    if (a.autoDuck && voActiveAt(gt)) tgtBv *= (1 - (a.duckAmt || 0) / 100 * 0.65);
    smBv += (tgtBv - smBv) * (tgtBv < smBv ? 0.4 : 0.12);
    if (lt === 0) bG.gain.setValueAtTime(smBv, 0); else bG.gain.linearRampToValueAtTime(smBv, lt);
    vG.gain.setValueAtTime((a.voMute || isMuted('vo') || silV) ? 0 : dbToLin(getMasterDb('vo')), lt);
  }
  const addClip = (c, dst, loop) => {
    const m = mediaPool[c.assetId]; if (!m?.buf || c.disabled) return;
    const os = Math.max(st, c.start), oe = Math.min(en, c.start + c.dur); if (oe <= os) return;
    const useBuf = loop ? getCrossfadedBgmBuf(oac, m.buf) : m.buf;
    const s = oac.createBufferSource(); s.buffer = useBuf; s.loop = loop; const g = oac.createGain();
    schedAudioDbEnv(g.gain, getNormGain(m.buf, loop ? 'bgm' : 'vo', c), clipGetDb(c, false), c.kfs, c.start, os, oe, os - st, c.fadeIn || 0, c.fadeOut || 0, os <= c.start, c.start + c.dur);
    const fx = buildAudFxChain(oac, c.audFx); if (fx) { s.connect(fx.inN); fx.outN.connect(g); } else s.connect(g);
    g.connect(dst); const off = c.inT + (os - c.start); s.start(os - st, loop ? (off % useBuf.duration) : Math.max(0, off), oe - os);
  };
  vos.forEach(c => { if (!laneAudMuted('vo', c.lane || 0)) addClip(c, vG, false); });
  bgms.forEach(c => { if (!laneAudMuted('bgm', c.lane || 0)) addClip(c, bG, true); });
  if (a.sfxOn && !isMuted('sfx')) {
    inS.forEach(sh => {
      const vr = getActVar(sh);
      if (vr?.bg?.transSfx && sh.start >= st && sh.start < en) {
        const rb = getSlotBufSync(vr.bg.transSfx), sl = getSlotTrim(vr.bg.transSfx), tv = ((a.builtinVol[vr.bg.transSfx] ?? 100) / 100) * ((vr.bg.transVol ?? 85) / 100);
        if (rb) playBufOnCtx(oac, sG, rb, sh.start - st, sl.inT || 0, Math.min(sl.dur || rb.duration, Math.max(0.02, en - sh.start)), tv * getNormGain(rb, 'sfx', null));
      }
    });
    sfxAll.forEach(sx => {
      if (sx.disabled || laneAudMuted('sfx', sx.lane || 0)) return;
      const d = getSfxDur(sx), os = Math.max(st, sx.start), oe = Math.min(en, sx.start + d); if (oe <= os) return;
      const inOff = Math.max(0, (sx.inT || 0) + (os - sx.start)), bDb = clipGetDb(sx, true);
      const fx = buildAudFxChain(oac, sx.audFx), dst = fx ? fx.inN : sG; if (fx) fx.outN.connect(sG);
      if (sx.source === 'builtin') {
        const rb = getSlotBufSync(sx.kind), sl = getSlotTrim(sx.kind), slotLin = (a.builtinVol[sx.kind] ?? 100) / 100, nL = getNormGain(rb, 'sfx', sx);
        if (rb) playBufOnCtx(oac, dst, rb, os - st, (sl.inT || 0) + inOff, Math.max(0.02, oe - os), slotLin * dbToLin(bDb) * nL, sx.fadeIn || 0, sx.fadeOut || 0, sx.kfs, bDb, slotLin * nL);
      } else if (sx.assetId && mediaPool[sx.assetId]?.buf) {
        const buf = mediaPool[sx.assetId].buf, nL = getNormGain(buf, 'sfx', sx);
        playBufOnCtx(oac, dst, buf, os - st, inOff, Math.max(0.02, oe - os), dbToLin(bDb) * nL, sx.fadeIn || 0, sx.fadeOut || 0, sx.kfs, bDb, nL);
      }
    });
  }
  return await oac.startRendering();
};

/* Render global SFX clips straight onto SFX lanes (completely decoupled from shots!) */