function drawExtraTR(c2,W,H,A,B,tr,ep){
  const cx=W/2,cy=H/2,m=Math.max(W,H);
  if(tr==='diamondOpen'||tr==='diamondClose'){const u=tr==='diamondOpen'?ep:1-ep,r=m*1.05*u;c2.drawImage(tr==='diamondOpen'?A:B,0,0,W,H);c2.save();c2.beginPath();c2.moveTo(cx,cy-r);c2.lineTo(cx+r,cy);c2.lineTo(cx,cy+r);c2.lineTo(cx-r,cy);c2.closePath();c2.clip();c2.drawImage(tr==='diamondOpen'?B:A,0,0,W,H);c2.restore();return true;}
  if(tr==='boxOpen'||tr==='boxClose'){const u=tr==='boxOpen'?ep:1-ep;c2.drawImage(tr==='boxOpen'?A:B,0,0,W,H);c2.save();c2.beginPath();c2.rect(cx-W*.5*u,cy-H*.5*u,W*u,H*u);c2.clip();c2.drawImage(tr==='boxOpen'?B:A,0,0,W,H);c2.restore();return true;}
  if(tr==='hexOpen'||tr==='starOpen'||tr==='heartOpen'){const r=m*.9*ep,pts=tr==='hexOpen'?6:10;c2.drawImage(A,0,0,W,H);c2.save();c2.beginPath();if(tr==='heartOpen'){c2.arc(cx-r*.3,cy-r*.1,r*.45,0,Math.PI*2);c2.arc(cx+r*.3,cy-r*.1,r*.45,0,Math.PI*2);c2.moveTo(cx-r*.72,cy);c2.lineTo(cx,cy+r*.9);c2.lineTo(cx+r*.72,cy);}else{for(let i=0;i<=pts;i++){const a=(Math.PI*2*i)/pts-Math.PI/2,rr=(tr==='starOpen'&&i%2)?r*.45:r;const x=cx+Math.cos(a)*rr,y=cy+Math.sin(a)*rr;i?c2.lineTo(x,y):c2.moveTo(x,y);}}c2.closePath();c2.clip();c2.drawImage(B,0,0,W,H);c2.restore();return true;}
  if(tr==='crossOpen'){c2.drawImage(A,0,0,W,H);c2.save();c2.beginPath();c2.rect(cx-W*.5*ep,0,W*ep,H);c2.rect(0,cy-H*.5*ep,W,H*ep);c2.clip();c2.drawImage(B,0,0,W,H);c2.restore();return true;}
  if(tr==='diagSplit'){c2.drawImage(B,0,0,W,H);c2.save();c2.beginPath();c2.moveTo(0,0);c2.lineTo(W,0);c2.lineTo(0,H);c2.closePath();c2.clip();c2.drawImage(A,-W*ep,-H*ep,W,H);c2.restore();c2.save();c2.beginPath();c2.moveTo(W,H);c2.lineTo(W,0);c2.lineTo(0,H);c2.closePath();c2.clip();c2.drawImage(A,W*ep,H*ep,W,H);c2.restore();return true;}
  if(tr==='circleGrid'){c2.drawImage(A,0,0,W,H);c2.save();c2.beginPath();const cn=5,rn=Math.max(3,Math.round(cn*(H/W)));for(let r=0;r<rn;r++)for(let c=0;c<cn;c++){const rad=Math.max(W/cn,H/rn)*.8*ep;c2.moveTo((c+.5)*W/cn+rad,(r+.5)*H/rn);c2.arc((c+.5)*W/cn,(r+.5)*H/rn,rad,0,Math.PI*2);}c2.clip();c2.drawImage(B,0,0,W,H);c2.restore();return true;}
  if(tr==='doorOpen'||tr==='barnH'){c2.drawImage(B,0,0,W,H);c2.drawImage(A,0,0,W/2,H,-ep*W/2,0,W/2,H);c2.drawImage(A,W/2,0,W/2,H,W/2+ep*W/2,0,W/2,H);return true;}
  if(tr==='doorClose'){c2.drawImage(A,0,0,W,H);c2.drawImage(B,0,0,W/2,H,-(1-ep)*W/2,0,W/2,H);c2.drawImage(B,W/2,0,W/2,H,W/2+(1-ep)*W/2,0,W/2,H);return true;}
  if(tr==='barnV'){c2.drawImage(B,0,0,W,H);c2.drawImage(A,0,0,W,H/2,0,-ep*H/2,W,H/2);c2.drawImage(A,0,H/2,W,H/2,0,H/2+ep*H/2,W,H/2);return true;}
  if(tr==='curtainUp'){c2.drawImage(B,0,0,W,H);c2.drawImage(A,0,0,W,H,0,-ep*H,W,H);return true;}
  if(tr==='slatsDiag'||tr==='stripsFast'){const n=8;c2.drawImage(A,0,0,W,H);for(let k=0;k<n;k++){const d=clamp(ep*1.5-k*.07),x=k*(W/n);c2.save();c2.beginPath();c2.rect(x,0,W/n,H*d);c2.clip();c2.drawImage(B,0,0,W,H);c2.restore();}return true;}
  if(tr==='waveWipe'||tr==='zigzagWipe'||tr==='sawtooth'){const px=W*ep;c2.drawImage(A,0,0,W,H);c2.save();c2.beginPath();c2.moveTo(0,0);for(let i=0;i<=12;i++){const y=H*(i/12),ox=tr==='waveWipe'?Math.sin(i*.9+ep*6)*20*(W/160):((i%2)?18:-18)*(W/160);c2.lineTo(px+ox,y);}c2.lineTo(0,H);c2.closePath();c2.clip();c2.drawImage(B,0,0,W,H);c2.restore();return true;}
  if(tr==='dipRed'||tr==='dipBlue'||tr==='dipGreen'||tr==='dipPurple'){const col=tr==='dipRed'?'#FF3B4E':tr==='dipBlue'?'#2563EB':tr==='dipGreen'?'#2EE66B':'#A855F7';c2.drawImage(ep<.5?A:B,0,0,W,H);c2.save();c2.globalAlpha=Math.sin(ep*Math.PI)*.9;c2.fillStyle=col;c2.fillRect(0,0,W,H);c2.restore();return true;}
  if(tr==='strobeCut'||tr==='doubleFlash'){c2.drawImage(ep<.5?A:B,0,0,W,H);const on=tr==='doubleFlash'?(Math.sin(ep*Math.PI*2)>.2):(Math.floor(ep*10)%2===0);if(on){c2.fillStyle='rgba(255,255,255,.72)';c2.fillRect(0,0,W,H);}return true;}
  if(tr==='whipLeft'||tr==='whipRight'||tr==='whipUp'||tr==='whipDown'){const e=easeInOut(ep),dx=tr==='whipLeft'?-W*e:tr==='whipRight'?W*e:0,dy=tr==='whipUp'?-H*e:tr==='whipDown'?H*e:0;c2.drawImage(A,dx,dy,W,H);c2.drawImage(B,dx+(tr==='whipLeft'?W:tr==='whipRight'?-W:0),dy+(tr==='whipUp'?H:tr==='whipDown'?-H:0),W,H);c2.fillStyle='rgba(255,255,255,'+(.2*Math.sin(ep*Math.PI))+')';c2.fillRect(0,0,W,H);return true;}
  if(tr==='zoomFlip'){const s=Math.max(.08,Math.abs(Math.cos(ep*Math.PI))),z=.7+.3*Math.sin(ep*Math.PI);c2.save();c2.translate(cx,cy);c2.scale(s*z,z);c2.drawImage(ep<.5?A:B,-cx,-cy,W,H);c2.restore();return true;}
  if(tr==='tiltPushL'||tr==='tiltPushR'){const dir=tr==='tiltPushL'?-1:1;c2.save();c2.translate(cx+dir*ep*W,cy);c2.rotate(dir*ep*.25);c2.drawImage(A,-cx,-cy,W,H);c2.restore();c2.save();c2.translate(cx-dir*(1-ep)*W,cy);c2.rotate(-dir*(1-ep)*.25);c2.drawImage(B,-cx,-cy,W,H);c2.restore();return true;}
  if(tr==='tvOff'){c2.fillStyle='#000';c2.fillRect(0,0,W,H);if(ep<.5){const u=1-ep*2;c2.drawImage(A,0,cy*(1-u),W,Math.max(2,H*u));}else{const u=(ep-.5)*2;c2.drawImage(B,0,cy*(1-u),W,Math.max(2,H*u));}return true;}
  if(tr==='filmRoll'){const y=ep*H;c2.drawImage(A,0,-y,W,H);c2.drawImage(B,0,H-y,W,H);c2.fillStyle='#000';c2.fillRect(0,H-y-4,W,8);return true;}
  if(tr==='pixelDissolve'){const cn=6,rn=4;c2.drawImage(A,0,0,W,H);for(let r=0;r<rn;r++)for(let c=0;c<cn;c++){if(((r*7+c*13)%24)/24<ep)c2.drawImage(B,c*W/cn,r*H/rn,W/cn,H/rn,c*W/cn,r*H/rn,W/cn,H/rn);}return true;}
  if(tr==='rgbWipe'){const px=W*ep;c2.drawImage(A,0,0,W,H);c2.save();c2.beginPath();c2.rect(0,0,px,H);c2.clip();c2.drawImage(B,0,0,W,H);c2.restore();c2.fillStyle='rgba(255,0,80,.45)';c2.fillRect(px-6,0,6,H);c2.fillStyle='rgba(0,220,255,.45)';c2.fillRect(px,0,6,H);return true;}
  if(tr==='shutterDiag'){c2.drawImage(ep<.5?A:B,0,0,W,H);c2.fillStyle='#000';const p=Math.sin(ep*Math.PI)*m*.6;c2.beginPath();c2.moveTo(0,0);c2.lineTo(p,0);c2.lineTo(0,p);c2.fill();c2.beginPath();c2.moveTo(W,H);c2.lineTo(W-p,H);c2.lineTo(W,H-p);c2.fill();return true;}
  if(tr==='swirlZoom'){c2.save();c2.translate(cx,cy);c2.rotate(ep*1.5);const z=1+ep*.5;c2.scale(z,z);c2.drawImage(A,-cx,-cy,W,H);c2.restore();c2.save();c2.globalAlpha=ep;c2.translate(cx,cy);c2.rotate((ep-1)*1.5);c2.drawImage(B,-cx,-cy,W,H);c2.restore();return true;}
  if(tr==='bounceSlide'){const b=spring(ep);c2.drawImage(A,0,0,W,H);c2.drawImage(B,(1-b)*W,0,W,H);return true;}
  return false;
}
// === .bak40 (Mega Pack 2/3): 66 Caption Styles & Animations ===
let _capStyleQ='';
const BASE_CAP_LIST=[
  ['pill','background:#FFD400;color:#111'],['glitch','color:#fff;text-shadow:-2px 0 #ff2e4d,2px 0 #38bdf8'],['bounce','color:#FFD400'],['slideUp','color:#fff'],
  ['neon','color:#2EE66B;text-shadow:0 0 8px #2EE66B'],['marker','background:#FFD400;color:#111;transform:rotate(-3deg)'],['blurIn','color:#d8d8d8'],['scaleLine','color:#fff;transform:scale(1.1)'],
  ['stamp','color:#FF3B4E;border:1px solid #FF3B4E'],['wave','color:#38BDF8'],['ghost','color:rgba(255,255,255,.5)'],['dualColor','color:#FFD400'],
  ['sweep','color:#fff;border-bottom:2px solid #FFD400'],['karaoke','color:#2EE66B'],['typewriter','font-family:monospace;color:#fff'],['box','background:#09090d;color:#fff'],
  ['bold','color:#fff'],['off','color:#666']
];
const EXTRA_CAP_STYLES={
  pillRed:{lbl:'Pill Red',mode:'pill',bg:'#FF3B4E',fg:'#fff',css:'background:#FF3B4E;color:#fff'},
  pillGreen:{lbl:'Pill Green',mode:'pill',bg:'#2EE66B',fg:'#111',css:'background:#2EE66B;color:#111'},
  pillCyan:{lbl:'Pill Cyan',mode:'pill',bg:'#00CAE0',fg:'#06171a',css:'background:#00CAE0;color:#06171a'},
  pillPurple:{lbl:'Pill Purple',mode:'pill',bg:'#A855F7',fg:'#fff',css:'background:#A855F7;color:#fff'},
  pillWhite:{lbl:'Pill White',mode:'pill',bg:'#F5F2EA',fg:'#111',css:'background:#F5F2EA;color:#111'},
  pillBlack:{lbl:'Pill Black',mode:'pill',bg:'#0b0b0f',fg:'#FFD400',border:'#FFD400',css:'background:#0b0b0f;color:#FFD400;border:1px solid #FFD400'},
  pillOutline:{lbl:'Pill Ring',mode:'pill',bg:'transparent',fg:'#FFD400',border:'#FFD400',css:'color:#FFD400;border:1.5px solid #FFD400'},
  pillGlow:{lbl:'Pill Glow',mode:'pill',bg:'#FFD400',fg:'#111',glow:'#FFD400',css:'background:#FFD400;color:#111;box-shadow:0 0 8px #FFD400'},
  boxGlass:{lbl:'Glass Box',boxBg:'rgba(18,24,32,.62)',border:'#ffffff33',ac:'#00CAE0',css:'background:rgba(40,55,70,.7);color:#fff;border:1px solid #556'},
  boxGold:{lbl:'Gold Box',boxBg:'rgba(14,14,18,.94)',border:'#FFD400',ac:'#FFD400',css:'background:#0e0e12;color:#FFD400;border:1px solid #FFD400'},
  boxRed:{lbl:'Alert Box',boxBg:'rgba(165,24,38,.92)',border:'#fff',ac:'#FFD400',css:'background:#a51826;color:#fff'},
  boxWhite:{lbl:'Paper Box',boxBg:'#F5F2EA',fgAll:'#111',ac:'#E53935',css:'background:#F5F2EA;color:#111'},
  cinemaBar:{lbl:'Cinema Bar',boxBg:'rgba(0,0,0,.92)',ac:'#FFD400',css:'background:#000;color:#fff;letter-spacing:1px'},
  tapeNote:{lbl:'Tape Note',boxBg:'rgba(255,212,0,.92)',fgAll:'#111',ac:'#111',css:'background:#FFD400;color:#111;transform:rotate(-2deg)'},
  newsTicker:{lbl:'News Strip',boxBg:'#111827',border:'#FF3B4E',ac:'#FF3B4E',css:'background:#111827;color:#fff;border-left:3px solid #FF3B4E'},
  docLabel:{lbl:'Doc Strip',boxBg:'rgba(15,23,42,.88)',border:'#38BDF8',ac:'#38BDF8',css:'background:#0f172a;color:#38BDF8'},
  neonCyan:{lbl:'Neon Cyan',mode:'neon',ac:'#00CAE0',glow:'#00CAE0',css:'color:#00CAE0;text-shadow:0 0 8px #00CAE0'},
  neonRed:{lbl:'Neon Red',mode:'neon',ac:'#FF3B4E',glow:'#FF3B4E',css:'color:#FF3B4E;text-shadow:0 0 8px #FF3B4E'},
  neonPink:{lbl:'Neon Pink',mode:'neon',ac:'#F472B6',glow:'#F472B6',css:'color:#F472B6;text-shadow:0 0 8px #F472B6'},
  neonGold:{lbl:'Neon Gold',mode:'neon',ac:'#FFD400',glow:'#FFD400',css:'color:#FFD400;text-shadow:0 0 8px #FFD400'},
  fireGlow:{lbl:'Fire Glow',mode:'neon',ac:'#FF6A00',glow:'#FF3B00',anim:'shake',css:'color:#FF6A00;text-shadow:0 0 9px #FF2200'},
  iceGlow:{lbl:'Ice Glow',mode:'neon',ac:'#7DD3FC',glow:'#38BDF8',anim:'wave',css:'color:#7DD3FC;text-shadow:0 0 9px #38BDF8'},
  hormozi:{lbl:'Hormozi',anim:'popBig',ac:'#2EE66B',css:'color:#2EE66B;transform:scale(1.15)'},
  popBig:{lbl:'Pop Big',anim:'popBig',ac:'#FFD400',css:'color:#FFD400;transform:scale(1.18)'},
  slamDown:{lbl:'Slam Down',anim:'slam',ac:'#FF3B4E',css:'color:#FF3B4E'},
  dropIn:{lbl:'Drop In',anim:'drop',ac:'#38BDF8',css:'color:#38BDF8'},
  elastic:{lbl:'Elastic',anim:'elastic',ac:'#FFD400',css:'color:#FFD400'},
  shakeActive:{lbl:'Shake Pop',anim:'shake',ac:'#FF3B4E',css:'color:#FF3B4E'},
  tiltAlt:{lbl:'Tilt Alt',anim:'tiltAlt',ac:'#FFD400',css:'color:#FFD400;transform:rotate(-5deg)'},
  zoomWord:{lbl:'Zoom Word',anim:'zoom',ac:'#00CAE0',css:'color:#00CAE0'},
  flipWord:{lbl:'Flip Word',anim:'flip',ac:'#A855F7',css:'color:#A855F7'},
  stretchX:{lbl:'Stretch X',anim:'stretch',ac:'#2EE66B',css:'color:#2EE66B'},
  markerCyan:{lbl:'Mark Cyan',mode:'marker',bg:'#00CAE0',fg:'#06171a',css:'background:#00CAE0;color:#06171a;transform:rotate(-2deg)'},
  markerPink:{lbl:'Mark Pink',mode:'marker',bg:'#F472B6',fg:'#111',css:'background:#F472B6;color:#111;transform:rotate(-2deg)'},
  markerGreen:{lbl:'Mark Grn',mode:'marker',bg:'#2EE66B',fg:'#111',css:'background:#2EE66B;color:#111;transform:rotate(-2deg)'},
  strikePrev:{lbl:'Strike Old',mode:'strike',ac:'#FFD400',css:'color:#fff;text-decoration:line-through'},
  underlineAll:{lbl:'Under Line',mode:'under',ac:'#FFD400',css:'color:#fff;border-bottom:2px solid #FFD400'},
  topBar:{lbl:'Top Bar',mode:'top',ac:'#FF3B4E',css:'color:#fff;border-top:2px solid #FF3B4E'},
  doubleLine:{lbl:'Sandwiched',mode:'double',ac:'#FFD400',css:'color:#fff;border-top:2px solid #FFD400;border-bottom:2px solid #FFD400'},
  bracketActive:{lbl:'[ Active ]',mode:'bracket',ac:'#00CAE0',css:'color:#00CAE0'},
  focusOne:{lbl:'Focus One',mode:'focus',ac:'#FFD400',css:'color:#FFD400'},
  dimRest:{lbl:'Dim Rest',mode:'dim',ac:'#FFFFFF',css:'color:#fff'},
  splitColor:{lbl:'Split Col',mode:'split',ac:'#FFD400',ac2:'#38BDF8',css:'background:linear-gradient(90deg,#FFD400,#38BDF8);-webkit-background-clip:text;color:transparent'},
  rainbowPop:{lbl:'Rainbow',mode:'rainbow',ac:'#FFD400',css:'background:linear-gradient(90deg,#ff3b4e,#ffd400,#2ee66b,#38bdf8);-webkit-background-clip:text;color:transparent'},
  retroCRT:{lbl:'Retro CRT',mode:'crt',ac:'#2EE66B',glow:'#2EE66B',css:'font-family:monospace;color:#2EE66B'},
  fadeTrail:{lbl:'Fade Trail',mode:'trail',ac:'#FFD400',css:'color:rgba(255,212,0,.75)'},
  comicPop:{lbl:'Comic Pop',mode:'comic',bg:'#FFD400',fg:'#111',border:'#111',css:'background:#FFD400;color:#111;border:2px solid #000'},
  shadowDeep:{lbl:'Deep Shad',mode:'shadow',ac:'#FFFFFF',css:'color:#fff;text-shadow:0 3px 6px #000'},
  neonCycle:{lbl:'Neon Cycle',pro:'cycle',ac:'#FF2E44',glow:'#00E5FF',core:true,css:'color:#fff;text-shadow:0 0 8px #ff2e44,0 0 14px #c837ff'},
  neonCycleWipe:{lbl:'Glow Wipe',pro:'wipe',ac:'#00E5FF',glow:'#C837FF',core:true,css:'color:#fff;text-shadow:0 0 8px #00e5ff,0 0 14px #c837ff'},
  neonDuoWhite:{lbl:'White+Glow',pro:'duoWhite',ac:'#00E5FF',glow:'#FF2E44',core:true,css:'color:#fff;text-shadow:0 0 9px #fff,0 0 15px #00e5ff'},
  auraBlurPop:{lbl:'Aura Blur',pro:'auraBlur',ac:'#C837FF',glow:'#C837FF',core:true,css:'color:#f5d0fe;text-shadow:0 0 10px #c837ff'},
  laserSweep:{lbl:'Laser Sweep',pro:'laser',ac:'#00E5FF',glow:'#00E5FF',core:true,css:'color:#fff;text-shadow:0 0 8px #00e5ff;border-bottom:2px solid #00e5ff'},
  prismGhost:{lbl:'Prism RGB',pro:'prism',ac:'#FFFFFF',glow:'#00E5FF',core:true,css:'color:#fff;text-shadow:-2px 0 #ff2e44,2px 0 #00e5ff'},
  yearGlowYel:{lbl:'Glow Tag Y',pro:'tagY',ac:'#FFD400',glow:'#FFD400',core:false,css:'color:#FFD400;text-shadow:0 0 10px #FFD400'},
  yearGlowPur:{lbl:'Glow Tag P',pro:'tagP',ac:'#D946EF',glow:'#C026D3',core:false,css:'color:#f0abfc;text-shadow:0 0 10px #d946ef'},
  cinematicGlow:{lbl:'Cinema Glow',pro:'cinema',ac:'#FFFFFF',glow:'#FFFFFF',core:true,css:'color:#fff;text-shadow:0 0 12px rgba(255,255,255,.85)'},
  kineticBlur:{lbl:'Kinetic Blur',pro:'kinetic',ac:'#FF6A00',glow:'#FF2E44',core:true,css:'color:#fff;text-shadow:0 0 10px #ff6a00'},
  electricPulse:{lbl:'Volt Pulse',pro:'volt',ac:'#00E5FF',glow:'#00E5FF',core:true,css:'color:#e0faff;text-shadow:0 0 12px #00e5ff'},
  vaporFade:{lbl:'Vapor Fade',pro:'vapor',ac:'#F472B6',glow:'#38BDF8',core:true,css:'color:#fbcfe8;text-shadow:0 0 10px #f472b6'}
};
function buildCapGridHtml(sc){
  const q=(_capStyleQ||'').trim().toLowerCase();
  const all=[...BASE_CAP_LIST.map(([v,st])=>[v,v,st]),...Object.entries(EXTRA_CAP_STYLES).map(([k,o])=>[k,o.lbl,o.css])];
  const fil=q?all.filter(([k,l])=>(k+' '+l).toLowerCase().includes(q)):all;
  return fil.map(([v,l,st])=>`<button class="cap-card ${sc.style===v?'on':''}" onpointerenter="startCapCardPrev(this,'${v}')" onpointerleave="stopTilePrev(this)" onclick="pushUndo('Caption Style');state.subCfg.style='${v}';reqRender();renderLib()"><b style="${st}">${v==='off'?'--':'Aa'}</b><span>${esc(l)}</span></button>`).join('')||'<p class="note" style="grid-column:1/-1">No match.</p>';
}
function renderCapGridOnly(){const b=$('capGridBox');if(b)b.innerHTML=buildCapGridHtml(state.subCfg);}
function drawExtraCapLineBox(c2,st,W,baseCY,boxW,totH,S){
  const bh=totH+26*S;
  c2.save();rrect(c2,W/2-boxW/2,baseCY-bh/2,boxW,bh,14*S);c2.fillStyle=st.boxBg;c2.fill();
  if(st.border){c2.lineWidth=3*S;c2.strokeStyle=st.border;c2.stroke();}c2.restore();
}
function drawExtraCapWord(c2,st,w,cx,y,fs,t,wp,isA,isP,acc,sc,S,stW){
  const col=acc.k!=='n'?acc.col:(st.ac||sc.accent||'#FFD400');
  let dx=0,dy=0,scX=1,scY=1,rot=0;
  if(st.anim==='popBig'&&isA){const p=1+.22*Math.sin(clamp(wp*2.2)*Math.PI);scX=scY=p;}
  else if(st.anim==='slam'&&isA){const u=spring(clamp(wp*2.8));scX=scY=1.65-.65*u;}
  else if(st.anim==='drop'&&isA){dy=-(1-easeOut(clamp(wp*2.8)))*26*S;}
  else if(st.anim==='elastic'&&isA){const u=spring(clamp(wp*2.5));scX=1.2-.2*u;scY=.8+.2*u;}
  else if(st.anim==='shake'&&isA){dx=Math.sin(t*72)*5*S;dy=Math.cos(t*88)*4*S;}
  else if(st.anim==='tiltAlt'&&isA){rot=(w.idx%2?-.09:.09);}
  else if(st.anim==='zoom'&&isA){scX=scY=1.18;}
  else if(st.anim==='flip'&&isA){scX=Math.max(.12,Math.abs(Math.cos((1-easeOut(clamp(wp*2.5)))*Math.PI*.5)));}
  else if(st.anim==='stretch'&&isA){scX=1+.22*Math.sin(clamp(wp*2.2)*Math.PI);}
  else if(st.anim==='wave'){dy=Math.sin(t*10+w.idx*.9)*(isA?10:4)*S;}
  if(st.mode==='focus'&&!isA)return;
  if((st.mode==='dim'||st.mode==='trail')&&!isA)c2.globalAlpha*=(isP&&st.mode==='trail'?.72:.3);
  c2.translate(cx+dx,y+dy);if(rot)c2.rotate(rot);c2.scale(scX,scY);
  if(st.mode==='pill'&&isA){rrect(c2,-w.w/2-14*S,-fs*.56,w.w+28*S,fs*1.12,14*S);if(st.glow){c2.shadowColor=st.glow;c2.shadowBlur=22*S;}c2.fillStyle=st.bg;c2.fill();c2.shadowBlur=0;if(st.border){c2.lineWidth=4*S;c2.strokeStyle=st.border;c2.stroke();}}
  else if(st.mode==='marker'&&(isA||isP)){c2.save();c2.rotate(-.025);rrect(c2,-w.w/2-10*S,-fs*.48,w.w+20*S,fs*.98,8*S);c2.fillStyle=st.bg;c2.fill();c2.restore();}
  else if(st.mode==='comic'&&isA){rrect(c2,-w.w/2-12*S,-fs*.55,w.w+24*S,fs*1.1,10*S);c2.fillStyle=st.bg;c2.fill();c2.lineWidth=5*S;c2.strokeStyle='#000';c2.stroke();}
  if(st.mode==='shadow'){c2.shadowColor='rgba(0,0,0,.95)';c2.shadowBlur=24*S;c2.shadowOffsetY=8*S;}
  if(st.glow&&isA){c2.shadowColor=st.glow;c2.shadowBlur=26*S;}
  if(!st.boxBg&&!((st.mode==='pill'||st.mode==='marker'||st.mode==='comic')&&isA))stW();
  let txt=w.word;if(st.mode==='bracket'&&isA)txt='['+w.word+']';
  const rb=['#FF3B4E','#FFD400','#2EE66B','#38BDF8','#A855F7'];
  const fCol=st.fgAll?(isA&&st.ac?st.ac:st.fgAll):((st.mode==='pill'||st.mode==='marker'||st.mode==='comic')&&isA?(st.fg||'#111'):(st.mode==='rainbow'&&isA?rb[w.idx%5]:(st.mode==='split'?(w.idx%2?(st.ac2||'#38BDF8'):col):(isA?col:(isP&&acc.k!=='n'?acc.col:'#FFFFFF')))));
  c2.fillStyle=fCol;c2.fillText(txt,0,0);
  if(st.mode==='strike'&&isP){c2.fillStyle='#FF3B4E';c2.fillRect(-w.w/2,-2*S,w.w,5*S);}
  if((st.mode==='under'||st.mode==='double')&&isA){c2.fillStyle=col;c2.fillRect(-w.w/2,fs*.5,w.w,6*S);}
  if((st.mode==='top'||st.mode==='double')&&isA){c2.fillStyle=col;c2.fillRect(-w.w/2,-fs*.54,w.w,6*S);}
}
// === .bak41 (Mega Pack 3/3): 10 New Native Overlay Types + 56 Presets (76 Total Templates) ===
const EXT_OV_TYPES=['breaking_bar','social_post','receipt_card','sticky_note','verdict_badge','rating_stars','price_tag','progress_bar','speech_bubble','chapter_card'];
EXT_OV_TYPES.forEach(t=>{if(!OV_TYPES.includes(t))OV_TYPES.push(t);});
function drawExtraOvType(c2,W,H,S,ov,lt,oDur,fam){
  let bw=Math.min(W*.9,780*S),bh=200*S;
  if(ov.type==='breaking_bar'){
    bw=W*.94;bh=124*S;c2.shadowColor='rgba(0,0,0,.6)';c2.shadowBlur=22*S;
    rrect(c2,-bw/2,-bh/2,bw,bh,12*S);c2.fillStyle=ov.bgColor||'#111827';c2.fill();c2.shadowBlur=0;
    rrect(c2,-bw/2,-bh/2,bw*.28,bh,12*S);c2.fillStyle=ov.color||'#E53935';c2.fill();
    c2.textAlign='center';c2.textBaseline='middle';c2.font='900 '+Math.round(28*S)+'px '+fam;c2.fillStyle='#fff';
    c2.fillText(ov.label1||'LIVE',-bw/2+bw*.14,-10*S);c2.font='800 '+Math.round(18*S)+'px '+fam;c2.fillText(ov.label2||'NEWS',-bw/2+bw*.14,22*S);
    c2.textAlign='left';fitFont(c2,ov.text||'BREAKING STORY',bw*.64,(ov.fontSize||38)*S,16*S,900,fam);c2.fillStyle='#fff';c2.fillText(ov.text||'BREAKING STORY',-bw/2+bw*.31,0);
  }else if(ov.type==='social_post'){
    bw=Math.min(W*.9,820*S);bh=250*S;c2.shadowColor='rgba(0,0,0,.6)';c2.shadowBlur=26*S;
    rrect(c2,-bw/2,-bh/2,bw,bh,22*S);c2.fillStyle=ov.bgColor||'#14171f';c2.fill();c2.shadowBlur=0;c2.lineWidth=2.5*S;c2.strokeStyle='rgba(255,255,255,.16)';c2.stroke();
    c2.fillStyle=ov.color||'#38BDF8';c2.beginPath();c2.arc(-bw/2+58*S,-bh/2+58*S,30*S,0,Math.PI*2);c2.fill();
    c2.textAlign='left';c2.textBaseline='middle';c2.font='900 '+Math.round(28*S)+'px '+fam;c2.fillStyle='#fff';c2.fillText(ov.label1||'@PageTwoTV',-bw/2+104*S,-bh/2+46*S);
    c2.font='700 '+Math.round(20*S)+'px '+fam;c2.fillStyle='#8b98a5';c2.fillText(ov.label2||'2h ago',-bw/2+104*S,-bh/2+76*S);
    c2.font='800 '+Math.round((ov.fontSize||34)*S)+'px '+fam;c2.fillStyle='#f3f4f6';
    const ls=wrapLines(c2,ov.text||'Nobody saw this twist coming...',bw-76*S);ls.slice(0,3).forEach((ln,i)=>c2.fillText(ln,-bw/2+38*S,-6*S+i*42*S));
    c2.font='700 '+Math.round(20*S)+'px '+fam;c2.fillStyle='#8b98a5';c2.fillText(ov.sub||'48K Likes   2.1K Shares',-bw/2+38*S,bh/2-28*S);
  }else if(ov.type==='receipt_card'){
    bw=Math.min(W*.78,560*S);bh=340*S;c2.shadowColor='rgba(0,0,0,.6)';c2.shadowBlur=24*S;
    c2.fillStyle=ov.bgColor||'#f5f2ea';c2.beginPath();c2.moveTo(-bw/2,-bh/2);c2.lineTo(bw/2,-bh/2);c2.lineTo(bw/2,bh/2-14*S);
    for(let i=8;i>=0;i--)c2.lineTo(-bw/2+(bw*i/8),bh/2-(i%2?0:16*S));c2.closePath();c2.fill();c2.shadowBlur=0;
    c2.textAlign='center';c2.textBaseline='middle';c2.font='900 '+Math.round(28*S)+'px '+fontCSS('courier');c2.fillStyle='#111';c2.fillText(ov.label1||'RECEIPT',0,-bh/2+44*S);
    c2.strokeStyle='#999';c2.setLineDash([6*S,6*S]);c2.beginPath();c2.moveTo(-bw/2+30*S,-bh/2+72*S);c2.lineTo(bw/2-30*S,-bh/2+72*S);c2.stroke();c2.setLineDash([]);
    const rows=(ov.text||'ITEM 1:$40|FEE:$15').split('|');c2.font='700 '+Math.round(24*S)+'px '+fontCSS('courier');
    rows.slice(0,4).forEach((rw,i)=>{const [k,v]=rw.split(':');c2.textAlign='left';c2.fillText((k||'').trim(),-bw/2+34*S,-bh/2+110*S+i*40*S);c2.textAlign='right';c2.fillText((v||'').trim(),bw/2-34*S,-bh/2+110*S+i*40*S);});
    c2.strokeStyle='#111';c2.lineWidth=3*S;c2.beginPath();c2.moveTo(-bw/2+30*S,bh/2-82*S);c2.lineTo(bw/2-30*S,bh/2-82*S);c2.stroke();
    c2.font='900 '+Math.round(34*S)+'px '+fontCSS('courier');c2.fillStyle=ov.color||'#c81e2d';c2.textAlign='left';c2.fillText('TOTAL',-bw/2+34*S,bh/2-46*S);c2.textAlign='right';c2.fillText(ov.sub||'$55',bw/2-34*S,bh/2-46*S);
  }else if(ov.type==='sticky_note'){
    bw=380*S;bh=300*S;c2.shadowColor='rgba(0,0,0,.5)';c2.shadowBlur=22*S;c2.shadowOffsetY=10*S;
    c2.fillStyle=ov.bgColor||'#FFE24D';c2.fillRect(-bw/2,-bh/2,bw,bh);c2.shadowBlur=0;c2.shadowOffsetY=0;
    c2.fillStyle='rgba(255,255,255,.5)';c2.fillRect(-62*S,-bh/2-14*S,124*S,28*S);
    c2.textAlign='center';c2.textBaseline='middle';c2.font='900 '+Math.round((ov.fontSize||40)*S)+'px '+fam;c2.fillStyle=ov.color||'#111';
    const ls=wrapLines(c2,ov.text||'KEY NOTE',bw-50*S);ls.slice(0,4).forEach((ln,i)=>c2.fillText(ln,0,-((ls.length-1)*24*S)+i*48*S));
  }else if(ov.type==='verdict_badge'){
    bw=200*S;bh=200*S;const r=92*S,m=ov.sub||'check';
    c2.shadowColor='rgba(0,0,0,.55)';c2.shadowBlur=24*S;c2.fillStyle=ov.color||(m==='x'?'#FF3B4E':m==='warn'?'#FFD400':'#2EE66B');
    c2.beginPath();c2.arc(0,0,r,0,Math.PI*2);c2.fill();c2.shadowBlur=0;c2.lineWidth=8*S;c2.strokeStyle='#fff';c2.stroke();
    c2.strokeStyle=m==='warn'?'#111':'#fff';c2.lineWidth=18*S;c2.lineCap='round';c2.lineJoin='round';
    if(m==='x'){c2.beginPath();c2.moveTo(-36*S,-36*S);c2.lineTo(36*S,36*S);c2.moveTo(36*S,-36*S);c2.lineTo(-36*S,36*S);c2.stroke();}
    else if(m==='warn'){c2.beginPath();c2.moveTo(0,-42*S);c2.lineTo(0,14*S);c2.stroke();c2.fillStyle='#111';c2.beginPath();c2.arc(0,42*S,10*S,0,Math.PI*2);c2.fill();}
    else{c2.beginPath();c2.moveTo(-40*S,4*S);c2.lineTo(-12*S,32*S);c2.lineTo(42*S,-28*S);c2.stroke();}
  }else if(ov.type==='rating_stars'){
    bw=580*S;bh=150*S;rrect(c2,-bw/2,-bh/2,bw,bh,22*S);c2.fillStyle=ov.bgColor||'#0e0e14';c2.fill();c2.lineWidth=3*S;c2.strokeStyle=ov.color||'#FFD400';c2.stroke();
    const val=clamp(ov.val1??4.5,0,5),prog=easeOut(clamp(lt/.7))*val;
    for(let i=0;i<5;i++){const sx=-180*S+i*90*S,on=prog>=i+.5;c2.font='900 '+Math.round(74*S)+'px sans-serif';c2.textAlign='center';c2.textBaseline='middle';c2.fillStyle=on?(ov.color||'#FFD400'):'#2f2f3f';c2.fillText('\u2605',sx,-8*S);}
    if(ov.text){c2.font='800 '+Math.round(22*S)+'px '+fam;c2.fillStyle='#fff';c2.fillText(ov.text,0,48*S);}
  }else if(ov.type==='price_tag'){
    bw=380*S;bh=140*S;c2.fillStyle=ov.bgColor||'#FFD400';
    c2.beginPath();c2.moveTo(-bw/2+38*S,-bh/2);c2.lineTo(bw/2,-bh/2);c2.lineTo(bw/2,bh/2);c2.lineTo(-bw/2+38*S,bh/2);c2.lineTo(-bw/2,0);c2.closePath();c2.fill();
    c2.fillStyle='#111';c2.beginPath();c2.arc(-bw/2+48*S,0,16*S,0,Math.PI*2);c2.fill();
    c2.textAlign='center';c2.textBaseline='middle';fitFont(c2,ov.text||'$9.99',bw-100*S,(ov.fontSize||56)*S,22*S,900,fam);c2.fillStyle=ov.color||'#111';c2.fillText(ov.text||'$9.99',28*S,2*S);
  }else if(ov.type==='progress_bar'){
    bw=Math.min(W*.88,760*S);bh=124*S;rrect(c2,-bw/2,-bh/2,bw,bh,20*S);c2.fillStyle=ov.bgColor||'#0e0e14';c2.fill();
    const pct=clamp((ov.val1??74)/100),cur=pct*easeOut(clamp(lt/.9));
    c2.textAlign='left';c2.textBaseline='middle';c2.font='800 '+Math.round(26*S)+'px '+fam;c2.fillStyle='#fff';c2.fillText(ov.text||'LOADING',-bw/2+32*S,-24*S);
    c2.textAlign='right';c2.fillStyle=ov.color||'#2EE66B';c2.fillText(Math.round(cur*100)+'%',bw/2-32*S,-24*S);
    rrect(c2,-bw/2+32*S,12*S,bw-64*S,28*S,14*S);c2.fillStyle='#262634';c2.fill();
    rrect(c2,-bw/2+32*S,12*S,Math.max(20*S,(bw-64*S)*cur),28*S,14*S);c2.fillStyle=ov.color||'#2EE66B';c2.fill();
  }else if(ov.type==='speech_bubble'){
    bw=Math.min(W*.8,560*S);bh=170*S;c2.shadowColor='rgba(0,0,0,.5)';c2.shadowBlur=20*S;
    rrect(c2,-bw/2,-bh/2,bw,bh-24*S,26*S);c2.fillStyle=ov.bgColor||'#F5F2EA';c2.fill();
    c2.beginPath();c2.moveTo(-40*S,bh/2-26*S);c2.lineTo(-10*S,bh/2+14*S);c2.lineTo(14*S,bh/2-26*S);c2.closePath();c2.fill();c2.shadowBlur=0;
    c2.textAlign='center';c2.textBaseline='middle';c2.font='900 '+Math.round((ov.fontSize||38)*S)+'px '+fam;c2.fillStyle=ov.color||'#111';
    const ls=wrapLines(c2,ov.text||'WAIT WHAT?!',bw-64*S);ls.slice(0,2).forEach((ln,i)=>c2.fillText(ln,0,-14*S+(i-(ls.length-1)/2)*42*S));
  }else if(ov.type==='chapter_card'){
    bw=Math.min(W*.88,760*S);bh=210*S;rrect(c2,-bw/2,-bh/2,bw,bh,18*S);c2.fillStyle=ov.bgColor||'rgba(10,10,14,.94)';c2.fill();
    c2.fillStyle=ov.color||'#FFD400';c2.fillRect(-120*S,-6*S,240*S,4*S);
    c2.textAlign='center';c2.textBaseline='middle';c2.font='800 '+Math.round(24*S)+'px '+fontCSS('cinzel');c2.fillStyle=ov.color||'#FFD400';c2.fillText(ov.label1||'CHAPTER 02',0,-48*S);
    fitFont(c2,ov.text||'THE TWIST',bw-60*S,(ov.fontSize||56)*S,22*S,900,fontCSS('cinzel'));c2.fillStyle='#fff';c2.fillText(ov.text||'THE TWIST',0,42*S);
  }
  return{w:bw,h:bh};
}
const OV_PRESET_MAP={
  p_breaking:{type:'breaking_bar',name:'Breaking Bar',text:'BREAKING NEWS',label1:'LIVE',label2:'NEWS',color:'#E53935',tScale:.78},
  p_social:{type:'social_post',name:'Post Card',text:'Nobody saw this plot twist coming...',label1:'@PageTwoTV',label2:'2h ago',sub:'48K Likes',tScale:.82},
  p_receipt:{type:'receipt_card',name:'Receipt',text:'TICKET:$40|FEE:$15',label1:'RECEIPT',sub:'$55',tScale:.66},
  p_sticky:{type:'sticky_note',name:'Sticky Note',text:'KEY DETAIL',rot:-4,bgColor:'#FFE24D',color:'#111',tScale:.8},
  p_chapter:{type:'chapter_card',name:'Chapter Card',text:'THE TWIST',label1:'PART 02',tScale:.82},
  p_speech:{type:'speech_bubble',name:'Speech Bubble',text:'WAIT WHAT?!',tScale:.82},
  p_pricetag:{type:'price_tag',name:'Price Tag',text:'$19.99',rot:-6,tScale:.9},
  p_gold_pill:{type:'pill',name:'Gold Pill',text:'$1M DEAL',bgColor:'#FFD400',color:'#111',tScale:1.15},
  p_red_alert:{type:'pill',name:'Red Alert',text:'WARNING',bgColor:'#FF3B4E',color:'#fff',tScale:1.15},
  p_grn_win:{type:'pill',name:'Green Win',text:'PROFIT',bgColor:'#2EE66B',color:'#111',tScale:1.15},
  p_cyan_info:{type:'pill',name:'Cyan Info',text:'FACT CHECK',bgColor:'#00CAE0',color:'#06171a',tScale:1.05},
  p_white_tag:{type:'pill',name:'Paper Tag',text:'ARCHIVE',bgColor:'#F5F2EA',color:'#111',tScale:1.15},
  p_dark_lbl:{type:'pill',name:'Dark Label',text:'2026',bgColor:'#111',color:'#FFD400',tScale:1.15},
  p_verified:{type:'stamp',name:'Verified',text:'VERIFIED',color:'#2EE66B',rot:-6,anim:'stamp',tScale:.88},
  p_confirmed:{type:'stamp',name:'Confirmed',text:'CONFIRMED',color:'#38BDF8',rot:-5,anim:'stamp',tScale:.85},
  p_exposed:{type:'stamp',name:'Exposed',text:'EXPOSED',color:'#FF3B4E',rot:-9,anim:'stamp',tScale:.88},
  p_banned:{type:'stamp',name:'Banned',text:'BANNED',color:'#FF3B4E',rot:7,anim:'stamp',tScale:.9},
  p_scam:{type:'stamp',name:'Loss Stamp',text:'FAILED',color:'#FF3B4E',rot:-8,anim:'stamp',tScale:.92},
  p_news_lt:{type:'lower_third',name:'News Lower 3rd',text:'BREAKING',sub:'SOURCE REPORT',color:'#FF3B4E',tScale:.82},
  p_gold_lt:{type:'lower_third',name:'Gold Lower 3rd',text:'LEAD ACTOR',sub:'1964',color:'#FFD400',tScale:.82},
  p_cyan_lt:{type:'lower_third',name:'Cyan Lower 3rd',text:'CEO NAME',sub:'FOUNDER',color:'#00CAE0',tScale:.82},
  p_dark_quote:{type:'quote_card',name:'Dark Quote',text:'IT BARELY BROKE EVEN.',sub:'- INTERVIEW',tScale:.8},
  p_gold_quote:{type:'quote_card',name:'Gold Quote',text:'READ PAGE TWO.',sub:'@PAGETWOTV',color:'#FFD400',tScale:.8},
  p_secret:{type:'redacted_card',name:'Secret File',text:'TOP SECRET',sub:'SEALED DOC',label1:'CASE #02',tScale:.8},
  p_fbi:{type:'redacted_card',name:'Redacted Name',text:'UNKNOWN CEO',sub:'DECLASSIFIED',label1:'FILE #91',tScale:.8},
  p_money_cnt:{type:'counter_pill',name:'Money Counter',val1:500,prefix:'$',suffix:'M',color:'#2EE66B',tScale:1.05},
  p_view_cnt:{type:'counter_pill',name:'Views Counter',val1:100,suffix:'M VIEWS',color:'#FFD400',tScale:.92},
  p_year_cnt:{type:'counter_pill',name:'Year Stamp',val1:2026,color:'#00CAE0',tScale:1.1},
  p_check:{type:'verdict_badge',name:'Check OK',sub:'check',color:'#2EE66B',tScale:.9},
  p_cross:{type:'verdict_badge',name:'Cross NO',sub:'x',color:'#FF3B4E',tScale:.9},
  p_warn:{type:'verdict_badge',name:'Warn !',sub:'warn',color:'#FFD400',tScale:.9},
  p_stars5:{type:'rating_stars',name:'5 Stars',val1:5,text:'5.0 / 5.0',tScale:.86},
  p_stars2:{type:'rating_stars',name:'Low Rating',val1:1.5,text:'1.5 / 5.0',color:'#FF3B4E',tScale:.86},
  p_prog_hi:{type:'progress_bar',name:'Progress 85%',text:'COMPLETE',val1:85,color:'#2EE66B',tScale:.84},
  p_prog_lo:{type:'progress_bar',name:'Progress 20%',text:'REMAINING',val1:20,color:'#FF3B4E',tScale:.84},
  p_prog_gd:{type:'progress_bar',name:'Progress 50%',text:'SPLIT',val1:50,color:'#FFD400',tScale:.84},
  p_profit:{type:'stat_card',name:'Profit Card',text:'NET PROFIT',val1:12,prefix:'+$',suffix:'M',color:'#2EE66B',tScale:.8},
  p_loss:{type:'stat_card',name:'Loss Card',text:'TOTAL LOSS',val1:340,prefix:'-$',suffix:'M',color:'#FF3B4E',tScale:.8},
  p_big_stat:{type:'stat_card',name:'Big Stat',text:'TOTAL VIEWS',val1:1,suffix:'B+',color:'#FFD400',tScale:.8},
  p_grn_arr:{type:'arrow',name:'Green Arrow',color:'#2EE66B',tScale:1.5},
  p_gld_arr:{type:'arrow',name:'Gold Arrow',color:'#FFD400',tScale:1.5},
  p_wht_arr:{type:'arrow',name:'White Arrow',color:'#FFFFFF',tScale:1.5},
  p_gld_circ:{type:'circle_mark',name:'Gold Circle',color:'#FFD400',w:60,h:210,tScale:1},
  p_cyn_circ:{type:'circle_mark',name:'Cyan Circle',color:'#00CAE0',w:60,h:210,tScale:1},
  p_pnk_hi:{type:'highlighter',name:'Pink Highlight',color:'#F472B6',w:78,h:120,blend:'normal',tScale:1.1},
  p_grn_hi:{type:'highlighter',name:'Green Highlight',color:'#2EE66B',w:78,h:120,blend:'normal',tScale:1.1},
  p_cyn_hi:{type:'highlighter',name:'Cyan Highlight',color:'#00CAE0',w:78,h:120,blend:'normal',tScale:1.1},
  p_top_vs:{type:'split_compare',name:'Top/Bot VS',label1:'TOP',label2:'BOT',text:'VS',sub:'tb',w:84,h:340,tScale:.74},
  p_win_vs:{type:'split_compare',name:'Before/After',label1:'THEN',label2:'NOW',text:'->',sub:'lr',w:86,h:340,tScale:.74},
  p_red_donut:{type:'donut_card',name:'Red Donut',text:'LOSS',sub:'COST',val1:82,color:'#FF3B4E',tScale:.82},
  p_grn_donut:{type:'donut_card',name:'Green Donut',text:'GAIN',sub:'SHARE',val1:68,color:'#2EE66B',tScale:.82},
  p_red_line:{type:'line_card',name:'Red Chart',text:'DROP',val1:900,suffix:'K',color:'#FF3B4E',tScale:.78},
  p_gld_line:{type:'line_card',name:'Gold Chart',text:'REVENUE',val1:250,prefix:'$',suffix:'M',color:'#FFD400',tScale:.78},
  p_bars_2:{type:'bar_compare',name:'Win vs Lose',text:'PAYOUT',label1:'FANS',val1:39,label2:'LAW',val2:59,prefix:'$',suffix:'M',color1:'#38BDF8',color2:'#FF3B4E',tScale:.76},
  p_steps_4:{type:'timeline_steps',name:'4 Steps',text:'1:SET|2:RISK|3:TRAP|4:WIN',tScale:.78},
  p_miles_4:{type:'milestones',name:'4 Badges',text:'2020,2022,2024,2026',tScale:.82}
};
[
  ['p_breaking','Breaking Bar','News'],['p_social','Post Card','News'],['p_receipt','Receipt','Cards'],['p_sticky','Sticky Note','Cards'],
  ['p_chapter','Chapter Card','Titles'],['p_speech','Speech Bubble','Cards'],['p_pricetag','Price Tag','Tags'],['p_gold_pill','Gold Pill','Tags'],
  ['p_red_alert','Red Alert','Tags'],['p_grn_win','Green Win','Tags'],['p_cyan_info','Cyan Info','Tags'],['p_white_tag','Paper Tag','Tags'],
  ['p_dark_lbl','Dark Label','Tags'],['p_verified','Verified','Tags'],['p_confirmed','Confirmed','Tags'],['p_exposed','Exposed','Tags'],
  ['p_banned','Banned','Tags'],['p_scam','Loss Stamp','Tags'],['p_news_lt','News Lower 3rd','News'],['p_gold_lt','Gold Lower 3rd','Titles'],
  ['p_cyan_lt','Cyan Lower 3rd','Titles'],['p_dark_quote','Dark Quote','Cards'],['p_gold_quote','Gold Quote','Cards'],['p_secret','Secret File','Cards'],
  ['p_fbi','Redacted Name','Cards'],['p_money_cnt','Money Counter','Tags'],['p_view_cnt','Views Counter','Tags'],['p_year_cnt','Year Stamp','Tags']
].forEach(x=>{if(!TXT_DEFS.some(d=>d[0]===x[0]))TXT_DEFS.push(x);});
[
  ['p_check','Check OK','Badges'],['p_cross','Cross NO','Badges'],['p_warn','Warn !','Badges'],['p_stars5','5 Stars','Badges'],
  ['p_stars2','Low Rating','Badges'],['p_prog_hi','Progress 85%','Charts'],['p_prog_lo','Progress 20%','Charts'],['p_prog_gd','Progress 50%','Charts'],
  ['p_profit','Profit Card','Charts'],['p_loss','Loss Card','Charts'],['p_big_stat','Big Stat','Charts'],['p_grn_arr','Green Arrow','Marks'],
  ['p_gld_arr','Gold Arrow','Marks'],['p_wht_arr','White Arrow','Marks'],['p_gld_circ','Gold Circle','Marks'],['p_cyn_circ','Cyan Circle','Marks'],
  ['p_pnk_hi','Pink Highlight','Marks'],['p_grn_hi','Green Highlight','Marks'],['p_cyn_hi','Cyan Highlight','Marks'],['p_top_vs','Top/Bot VS','Media'],
  ['p_win_vs','Before/After','Media'],['p_red_donut','Red Donut','Charts'],['p_grn_donut','Green Donut','Charts'],['p_red_line','Red Chart','Charts'],
  ['p_gld_line','Gold Chart','Charts'],['p_bars_2','Win vs Lose','Charts'],['p_steps_4','4 Steps','Charts'],['p_miles_4','4 Badges','Charts']
].forEach(x=>{if(!GFX_DEFS.some(d=>d[0]===x[0]))GFX_DEFS.push(x);});
/* PT_CC_P1 */
const LUFS_TARGETS={vo:-14,bgm:-24,sfx:-16};
function dbToLin(db){db=+db;if(!isFinite(db)||db<=-59.5)return 0;return Math.pow(10,clamp(db,-60,20)/20);}
function linToDb(g){g=+g;if(!isFinite(g)||g<=0.001)return -60;return clamp(+(20*Math.log10(g)).toFixed(1),-60,20);}
function fmtDb(db){db=+db;if(!isFinite(db)||db<=-59.5)return '-inf';return (db>0?'+':'')+db.toFixed(1);}
function clipGetDb(c,isSfx){if(!c)return 0;if(typeof c.db==='number'&&isFinite(c.db))return c.db;return isSfx?linToDb(c.vol??1):linToDb((c.vol??100)/100);}
function clipSetDb(c,db,isSfx){if(!c)return;const d=clamp(+(+db||0).toFixed(1),-60,20);c.db=d;c.vol=isSfx?+dbToLin(d).toFixed(3):Math.round(dbToLin(d)*100);}
function getMasterDb(role){
  const a=state.audioCfg||{};
  if(role==='vo')return typeof a.voDb==='number'?a.voDb:linToDb((a.voVol??100)/100);
  if(role==='bgm'){if(typeof a.bgmDb==='number')return a.bgmDb;return a.normOn?0:linToDb((a.bgmVol??24)/100);}
  return typeof a.sfxDb==='number'?a.sfxDb:linToDb((a.sfxMaster??100)/100);
}
function setMasterDb(role,db){
  const a=state.audioCfg;const d=clamp(+(+db||0).toFixed(1),-60,20);
  if(role==='vo'){a.voDb=d;a.voVol=Math.round(dbToLin(d)*100);}
  else if(role==='bgm'){a.bgmDb=d;a.bgmVol=Math.round(dbToLin(d)*100);}
  else{a.sfxDb=d;a.sfxMaster=Math.round(dbToLin(d)*100);}
  applyGains(currentT);scheduleSave();
}
function pctToDb(p){return fmtDb(linToDb((p??100)/100))+'dB';}
function measureBufLUFS(buf){
  if(!buf)return null;
  if(buf._lufsInfo&&buf._lufsInfo.v===3)return buf._lufsInfo;
  const sr=buf.sampleRate||48000,nCh=Math.min(2,buf.numberOfChannels||1),len=buf.length||0;
  if(!len)return null;
  const c0=buf.getChannelData(0),c1=nCh>1?buf.getChannelData(1):null;
  const blk=Math.max(256,Math.floor(sr*0.05));
  const totalBlks=Math.max(1,Math.floor(len/blk));
  const bStride=Math.max(1,Math.floor(totalBlks/1200));
  const sStride=Math.max(1,Math.floor(blk/400)),hpA=Math.exp(-2*Math.PI*120/Math.max(800,sr/sStride));
  let maxPeak=0;const energies=[];
  for(let b=0;b<totalBlks;b+=bStride){
    const s0=b*blk,s1=Math.min(len,s0+blk);
    let sum=0,cnt=0,prev0=0,prev1=0;
    for(let i=s0;i<s1;i+=sStride){
      const x0=c0[i],pk0=Math.abs(x0);if(pk0>maxPeak)maxPeak=pk0;
      const hp0=x0-prev0*hpA;prev0=x0;
      if(c1){const x1=c1[i],pk1=Math.abs(x1);if(pk1>maxPeak)maxPeak=pk1;const hp1=x1-prev1*hpA;prev1=x1;sum+=(hp0*hp0+hp1*hp1)*0.5;}
      else sum+=hp0*hp0;
      cnt++;
    }
    if(cnt>0){const ms=sum/cnt;if(ms>1e-7)energies.push(ms);}
  }
  if(!energies.length)return(buf._lufsInfo={v:2,lufs:-70,peakDb:-60});
  const absMean=energies.reduce((a,b)=>a+b,0)/energies.length;
  const relGate=absMean*0.1;
  const gated=energies.filter(e=>e>=relGate);
  const finalMs=gated.length?gated.reduce((a,b)=>a+b,0)/gated.length:absMean;
  const lufs=+(-0.691+10*Math.log10(Math.max(1e-8,finalMs))).toFixed(1);
  const peakDb=linToDb(maxPeak);
  return(buf._lufsInfo={v:3,lufs,peakDb,maxPeak});
}
function isNormActive(clip){
  if(clip&&typeof clip.normOn==='boolean')return clip.normOn;
  return Boolean(state.audioCfg?.normOn);
}
function getNormAdjustDb(buf,role,clip=null){
  if(!buf||!isNormActive(clip))return 0;
  const info=measureBufLUFS(buf);if(!info||info.lufs<=-60)return 0;
  const tgt=LUFS_TARGETS[role]??-16;
  let need=tgt-info.lufs;
  const maxSafe=-1.0-info.peakDb;
  if(need>maxSafe)need=maxSafe;
  return clamp(+need.toFixed(1),-24,18);
}
function getNormGain(buf,role,clip=null){
  return dbToLin(getNormAdjustDb(buf,role,clip));
}
function syncLimiter(){
  if(!window._lim)return;
  _lim.threshold.value=state.audioCfg?.normOn?-1.0:0;
  _lim.ratio.value=state.audioCfg?.normOn?14:1;
}
function toggleNormalize(){
  pushUndo('Toggle Normalize');
  state.audioCfg.normOn=!state.audioCfg.normOn;
  if(state.audioCfg.normOn&&typeof state.audioCfg.bgmDb!=='number'){state.audioCfg.bgmDb=0;state.audioCfg.bgmVol=100;}
  syncLimiter();applyGains(currentT);
  if(playing)startAudioAt(currentT);
  scheduleSave();renderTLTools();renderInsp();
  setStatus(state.audioCfg.normOn?'Normalize ON (VO -14 / SFX -16 / BGM -24 LUFS; sliders stay 0.0dB)':'Normalize OFF');
}
function applyGains(t){
  if(!ac||!voGain)return;const a=state.audioCfg;
  const silB=(a.silences||[]).some(s=>(s.target==='bgm'||s.target==='both'||!s.target)&&t>=s.start&&t<=s.end);
  const silV=(a.silences||[]).some(s=>(s.target==='vo'||s.target==='both')&&t>=s.start&&t<=s.end);
  voGain.gain.value=(a.voMute||isMuted('vo')||silV)?0:dbToLin(getMasterDb('vo'));
  sfxGain.gain.value=(!a.sfxOn||isMuted('sfx'))?0:dbToLin(getMasterDb('sfx'));
  let bv=(a.bgmMute||isMuted('bgm')||silB)?0:dbToLin(getMasterDb('bgm'));
  if(a.autoDuck&&state.cues.some(c=>!c.disabled&&t>=c.start&&t<=c.end))bv*=(1-(a.duckAmt||0)/100*.65);
  try{const gt=ac.currentTime;bgmGain.gain.cancelScheduledValues(gt);bgmGain.gain.setTargetAtTime(bv,gt,.035);}catch{bgmGain.gain.value=bv;}
}
function schedAudioDbEnv(gParam,normLin,baseDb,kfs,clipStart,playStart,playEnd,ctxStartT,fadeIn,fadeOut,isClipHead,clipEnd){
  const list=Array.isArray(kfs)?kfs.filter(k=>k.prop==='db').sort((a,b)=>a.t-b.t):[];
  const effLinAt=gt=>{
    const lt=Math.max(0,gt-clipStart);
    let g=normLin*dbToLin(list.length?evalKF(baseDb,list,'db',lt):baseDb);
    if(fadeIn>0&&isClipHead&&lt<fadeIn)g*=clamp(lt/Math.max(.005,fadeIn));
    if(fadeOut>0&&gt>clipEnd-fadeOut)g*=clamp((clipEnd-gt)/Math.max(.005,fadeOut));
    return Math.max(0.0001,g);
  };
  const dur=Math.max(0.01,playEnd-playStart);
  const hasEnv=list.length>0||fadeIn>0||fadeOut>0;
  gParam.setValueAtTime(effLinAt(playStart),ctxStartT);
  if(!hasEnv)return;
  const steps=Math.max(2,Math.min(180,Math.ceil(dur/0.04)));
  for(let i=1;i<=steps;i++){
    const u=i/steps,gt=playStart+dur*u;
    gParam.linearRampToValueAtTime(effLinAt(gt),ctxStartT+dur*u);
  }
}
function scheduleClipOnCtx(cCtx,dst,clip,m,baseT,isLoop){
  if(!m?.buf||clip.disabled)return null;
  const cS=clip.start,cE=clip.start+clip.dur;if(baseT>=cE)return null;
  const delay=Math.max(0,cS-baseT),pS=Math.max(baseT,cS),playD=cE-pS,off=clip.inT+Math.max(0,baseT-cS);
  const s=cCtx.createBufferSource();s.buffer=m.buf;s.loop=isLoop;
  if(cCtx===ac&&_curPlayRate&&_curPlayRate!==1)s.playbackRate.value=_curPlayRate;
  const g=cCtx.createGain(),t0=cCtx.currentTime+delay;
  const normLin=getNormGain(m.buf,isLoop?'bgm':'vo',clip);
  schedAudioDbEnv(g.gain,normLin,clipGetDb(clip,false),clip.kfs,cS,pS,cE,t0,clip.fadeIn||0,clip.fadeOut||0,baseT<=cS,cE);if(cCtx===ac)activeGainRefs.push({g,id:clip.id,kind:isLoop?'bgm':'vo',normLin});
  s.connect(g);g.connect(dst);
  s.start(t0,isLoop?(off%m.buf.duration):Math.max(0,Math.min(m.buf.duration-.01,off)),isLoop?playD:Math.max(.01,Math.min(playD,m.buf.duration-off)));
  return s;
}
function playBufOnCtx(cCtx,dst,buf,t0,inT,dur,vol,fadeIn=0,fadeOut=0,kfs=null,baseDb=null,normLin=1){
  if(!buf||inT>=buf.duration-.015)return null;
  const s=cCtx.createBufferSource();s.buffer=buf;
  const g=cCtx.createGain(),avail=Math.max(.02,buf.duration-inT);
  const playD=dur>0?Math.max(.02,Math.min(dur,avail)):avail;
  if(Array.isArray(kfs)&&kfs.some(k=>k.prop==='db')){
    schedAudioDbEnv(g.gain,normLin,baseDb??linToDb(vol),kfs,0,0,playD,t0,fadeIn,fadeOut,true,playD);
  }else{
    const v=Math.max(.0001,vol);
    const fi=Math.min(Math.max(0,+fadeIn||0),playD*.9),fo=Math.min(Math.max(0,+fadeOut||0),playD*.95);
    if(fi>.005){g.gain.setValueAtTime(.0001,t0);g.gain.linearRampToValueAtTime(v,t0+fi);}else g.gain.setValueAtTime(v,t0);
    if(fo>.005){g.gain.setValueAtTime(v,t0+Math.max(fi,playD-fo));g.gain.linearRampToValueAtTime(.0001,t0+playD);}
    else if(playD<avail-.02&&playD>.03){g.gain.setValueAtTime(v,t0+playD-.012);g.gain.linearRampToValueAtTime(.0001,t0+playD);}
  }
  s.connect(g);g.connect(dst);s.start(t0,Math.max(0,inT),playD);return s;
}
function playBuiltinSFX(k,m=1,inT=0,dur=null,fadeIn=0,fadeOut=0,sxRef=null){
  if(!state.audioCfg.sfxOn||isMuted('sfx'))return;
  ensureAC();if(!ac)return;
  const slotLin=(state.audioCfg.builtinVol[k]??100)/100;
  const baseDb=sxRef?clipGetDb(sxRef,true):linToDb(m);
  const v=slotLin*dbToLin(baseDb);
  const sl=typeof getSlotTrim==='function'?getSlotTrim(k):{inT:0,dur:0};
  const sIn=Math.max(0,(sl.inT||0)+(inT||0));
  const sDur=dur>0?Math.min(dur,sl.dur>0?sl.dur:dur):(sl.dur>0?sl.dur:0);
  const rb=typeof getSlotBufSync==='function'?getSlotBufSync(k):null;
  if(rb){const nL=getNormGain(rb,'sfx',sxRef);const n=playBufOnCtx(ac,sfxGain,rb,ac.currentTime,sIn,sDur,v*nL,fadeIn,fadeOut,sxRef?.kfs,baseDb,slotLin*nL);if(n)activeNodes.push(n);return;}
  if(typeof hasSlotEntry==='function'&&hasSlotEntry(k)){
    decodeSlotBuf(k).then(b=>{if(b&&ac&&state.audioCfg.sfxOn&&!isMuted('sfx')){const nL=getNormGain(b,'sfx',sxRef);playBufOnCtx(ac,sfxGain,b,ac.currentTime,sIn,sDur,v*nL,fadeIn,fadeOut,sxRef?.kfs,baseDb,slotLin*nL);}});
  }
}
function playSFXItem(sx){
  if(!sx||sx.disabled||!state.audioCfg.sfxOn||laneAudMuted('sfx',sx.lane||0))return;
  ensureAC();if(!ac)return;
  const inT=Math.max(0,sx.inT||0),d=sx.dur>0?+sx.dur:0,fi=sx.fadeIn||0,fo=sx.fadeOut||0;
  if(sx.source==='builtin'){playBuiltinSFX(sx.kind||'pop',dbToLin(clipGetDb(sx,true)),inT,d,fi,fo,sx);}
  else if(sx.assetId&&mediaPool[sx.assetId]?.buf){
    const buf=mediaPool[sx.assetId].buf,nL=getNormGain(buf,'sfx',sx),baseDb=clipGetDb(sx,true);
    const n=playBufOnCtx(ac,sfxGain,buf,ac.currentTime,inT,d,dbToLin(baseDb)*nL,fi,fo,sx.kfs,baseDb,nL);
    if(n)activeNodes.push(n);
  }
}
async function renderOfflineAudio(st,en,sr=48000){
  const a=state.audioCfg,dur=Math.max(.1,en-st),vos=getVoClips(),bgms=getBgmClips(),inS=state.shots.filter(s=>s.end>st&&s.start<en);
  const hasSfx=a.sfxOn&&!isMuted('sfx')&&inS.some(s=>{const vr=getActVar(s);return Boolean(vr.bg.transSfx)||(vr.sfx||[]).some(x=>!x.disabled);});
  const vidAudShots=!isMuted('shot')?inS.filter(s=>{const vr=getActVar(s),m=vr?.bg?.assetId&&mediaPool[vr.bg.assetId];return !s.disabled&&(vr?.bg?.vol||0)>0&&m?.kind==='video'&&m.blob;}):[];
  if(!vos.length&&!bgms.length&&!hasSfx&&!vidAudShots.length)return null;
  if(a.sfxOn&&!isMuted('sfx')&&typeof preloadSlotsForShots==='function')await preloadSlotsForShots(inS);
  const oac=new OfflineAudioContext(2,Math.max(1,Math.ceil(dur*sr)),sr),vG=oac.createGain(),bG=oac.createGain(),sG=oac.createGain();
  vG.gain.value=(a.voMute||isMuted('vo'))?0:dbToLin(getMasterDb('vo'));
  sG.gain.value=(!a.sfxOn||isMuted('sfx'))?0:dbToLin(getMasterDb('sfx'));
  const olim=oac.createDynamicsCompressor();olim.threshold.value=a.normOn?-1.0:0;olim.knee.value=6;olim.ratio.value=a.normOn?14:1;olim.attack.value=.003;olim.release.value=.12;
  vG.connect(olim);bG.connect(olim);sG.connect(olim);olim.connect(oac.destination);
  for(let lt=0;lt<=dur;lt+=.02){
    const gt=st+lt,silB=(a.silences||[]).some(x=>(x.target==='bgm'||x.target==='both'||!x.target)&&gt>=x.start&&gt<=x.end);
    const silV=(a.silences||[]).some(x=>(x.target==='vo'||x.target==='both')&&gt>=x.start&&gt<=x.end);
    let bv=(a.bgmMute||isMuted('bgm')||silB)?0:dbToLin(getMasterDb('bgm'));
    if(a.autoDuck&&state.cues.some(c=>!c.disabled&&gt>=c.start&&gt<=c.end))bv*=(1-(a.duckAmt||0)/100*.65);
    if(lt===0)bG.gain.setValueAtTime(bv,0);else bG.gain.linearRampToValueAtTime(bv,lt);
    vG.gain.setValueAtTime((a.voMute||isMuted('vo')||silV)?0:dbToLin(getMasterDb('vo')),lt);
  }
  const addClip=(c,dst,loop)=>{
    const m=mediaPool[c.assetId];if(!m?.buf||c.disabled)return;
    const cS=c.start,cE=c.start+c.dur,os=Math.max(st,cS),oe=Math.min(en,cE);if(oe<=os)return;
    const s=oac.createBufferSource();s.buffer=m.buf;s.loop=loop;const g=oac.createGain();
    schedAudioDbEnv(g.gain,getNormGain(m.buf,loop?'bgm':'vo',c),clipGetDb(c,false),c.kfs,cS,os,oe,os-st,c.fadeIn||0,c.fadeOut||0,os<=cS,cE);
    s.connect(g);g.connect(dst);const off=c.inT+(os-cS);s.start(os-st,loop?(off%m.buf.duration):Math.max(0,off),oe-os);
  };
  vos.forEach(c=>{if(!laneAudMuted('vo',c.lane||0))addClip(c,vG,false);});
  bgms.forEach(c=>{if(!laneAudMuted('bgm',c.lane||0))addClip(c,bG,true);});
  if(a.sfxOn&&!isMuted('sfx'))inS.forEach(sh=>{
    const vr=getActVar(sh);
    if(vr.bg.transSfx&&sh.start>=st&&sh.start<en){
      const rb=typeof getSlotBufSync==='function'?getSlotBufSync(vr.bg.transSfx):null;
      const sl=typeof getSlotTrim==='function'?getSlotTrim(vr.bg.transSfx):{inT:0,dur:0};
      const tv=((a.builtinVol[vr.bg.transSfx]??100)/100)*((vr.bg.transVol??85)/100);
      if(rb)playBufOnCtx(oac,sG,rb,sh.start-st,sl.inT||0,Math.min(sl.dur||rb.duration,Math.max(.02,en-sh.start)),tv*getNormGain(rb,'sfx',null));
    }
    (vr.sfx||[]).forEach(sx=>{
      if(sx.disabled||laneAudMuted('sfx',sx.lane||0))return;
      const at=sh.start+(sx.off||0),inT=Math.max(0,sx.inT||0),d=sx.dur>0?+sx.dur:0;
      if(at<st||at>=en)return;
      const bDb=clipGetDb(sx,true);
      if(sx.source==='builtin'){
        const rb=typeof getSlotBufSync==='function'?getSlotBufSync(sx.kind):null;
        const sl=typeof getSlotTrim==='function'?getSlotTrim(sx.kind):{inT:0,dur:0};
        const slotLin=(a.builtinVol[sx.kind]??100)/100,nL=getNormGain(rb,'sfx',sx);
        const sDur=d>0?Math.min(d,sl.dur>0?sl.dur:d):(sl.dur>0?sl.dur:0);
        if(rb)playBufOnCtx(oac,sG,rb,at-st,(sl.inT||0)+inT,Math.min(sDur||rb.duration,Math.max(.02,en-at)),slotLin*dbToLin(bDb)*nL,sx.fadeIn||0,sx.fadeOut||0,sx.kfs,bDb,slotLin*nL);
      }else if(sx.assetId&&mediaPool[sx.assetId]?.buf){
        const buf=mediaPool[sx.assetId].buf,nL=getNormGain(buf,'sfx',sx);
        playBufOnCtx(oac,sG,buf,at-st,inT,Math.min(d||buf.duration,Math.max(.02,en-at)),dbToLin(bDb)*nL,sx.fadeIn||0,sx.fadeOut||0,sx.kfs,bDb,nL);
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
      src.connect(vg);vg.connect(olim);
      const off=Math.max(0,(vr.bg.trim||0)+(os-sh.start)*spd),durSrc=Math.min((oe-os)*spd,Math.max(.02,m._vidAudBuf.duration-off));
      if(off<m._vidAudBuf.duration-.02)src.start(os-st,off,durSrc);
    }
  }
  return await oac.startRendering();
}
function normalizeLoudness(clip,role='vo'){
  if(!clip)return;
  pushUndo('Normalize Clip');
  clip.normOn=true;
  clipSetDb(clip,0,role==='sfx');
  applyGains(currentT);if(playing)startAudioAt(currentT);
  scheduleSave();renderInsp();
  const m=clip.assetId?mediaPool[clip.assetId]:null;
  const adj=m?.buf?getNormAdjustDb(m.buf,role,clip):0;
  setStatus('Normalized to '+(LUFS_TARGETS[role]??-16)+' LUFS ('+(adj>0?'+':'')+adj.toFixed(1)+'dB hidden; slider kept at 0.0dB)');
}
/* PT_CC_P2 */
function getKFTarget(kind,id,shId,mutate){
  if(kind==='shot'){const s=getShot(id||shId);return s?{obj:getActVar(s).bg,start:s.start,dur:Math.max(.1,s.end-s.start),shId:s.id}:null;}
  if(kind==='ov'){const s=getShot(shId||activeShotId),o=s&&getOv(s.id,id);return o?{obj:o,start:s.start+(o.off||0),dur:Math.max(.05,Math.min(o.dur??99,s.end-(s.start+(o.off||0)))),shId:s.id}:null;}
  if(kind==='fx'){const s=getShot(shId||activeShotId),x=s&&getActVar(s)?.vfx.find(q=>q.id===id);return x?{obj:x,start:s.start+(x.off||0),dur:Math.max(.05,x.dur||.45),shId:s.id}:null;}
  if(kind==='sfx'){const s=getShot(shId||activeShotId),x=s&&getActVar(s)?.sfx.find(q=>q.id===id);return x?{obj:x,start:s.start+(x.off||0),dur:Math.max(.04,getSfxDur(x)),shId:s.id}:null;}
  if(kind==='sub'){const c=state.cues.find(q=>q.id===id);return c?{obj:c,start:c.start,dur:Math.max(.1,c.end-c.start),shId:null}:null;}
  if(kind==='vo'){if(mutate)materializeVoClips();const ls=mutate?state.audioCfg.voClips:getVoClips();const c=ls.find(q=>q.id===id)||ls[0];return c?{obj:c,start:c.start,dur:Math.max(.1,c.dur),shId:null}:null;}
  if(kind==='bgm'){if(mutate)materializeBgmClips();const ls=mutate?state.audioCfg.bgmClips:getBgmClips();const c=ls.find(q=>q.id===id)||ls[0];return c?{obj:c,start:c.start,dur:Math.max(.1,c.dur),shId:null}:null;}
  return null;
}