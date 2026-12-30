/* ---- DOM, Math, Text & SRT Helpers ---- */
let inspWin=null;
const $doc=()=>inspWin&&!inspWin.closed?inspWin.document:document;
const $=id=>document.getElementById(id)||(inspWin&&!inspWin.closed?inspWin.document.getElementById(id):null);
const canvas=document.getElementById('mainCanvas'),ctx=canvas.getContext('2d');
const bufA=document.createElement('canvas'),ctxA=bufA.getContext('2d'),bufB=document.createElement('canvas'),ctxB=bufB.getContext('2d');
const grainC=document.createElement('canvas');grainC.width=256;grainC.height=256;const gctx=grainC.getContext('2d');
const pixC=document.createElement('canvas'),pixCtx=pixC.getContext('2d'),fxRgbC=document.createElement('canvas'),fxRgbCtx=fxRgbC.getContext('2d');
const ovBuf=document.createElement('canvas'),ovCtx=ovBuf.getContext('2d'),mskBuf=document.createElement('canvas'),mskCtx=mskBuf.getContext('2d');
const elFxBuf=document.createElement('canvas'),elFxCtx=elFxBuf.getContext('2d'),subFxBuf=document.createElement('canvas'),subFxCtx=subFxBuf.getContext('2d');
const _chromaBuf=document.createElement('canvas'),_chromaCtx=_chromaBuf.getContext('2d',{willReadFrequently:true});
let grainPat=null,lastG=-1,blurCache=new Map();

const setStatus=m=>{const e=$('statusEl');if(e)e.textContent=m;};
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const r3=v=>Math.round(v*1000)/1000;
const easeOut=t=>1-Math.pow(1-clamp(t),3);
const easeInOut=t=>{t=clamp(t);return t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;};
const easeOutQuint=t=>1-Math.pow(1-clamp(t),5);
const spring=t=>{t=clamp(t);return(t===0||t===1)?t:1-Math.exp(-6.5*t)*Math.cos(10.5*t);};
const ccEvalEase=(e,t)=>{t=clamp(t);if(e==='lin')return t;if(e==='pop')return spring(t);if(e==='easeIn')return t*t*t;if(e==='easeOut')return 1-Math.pow(1-t,3);if(e==='bounce'){const n1=7.5625,d1=2.75;if(t<1/d1)return n1*t*t;if(t<2/d1)return n1*(t-=1.5/d1)*t+.75;if(t<2.5/d1)return n1*(t-=2.25/d1)*t+.9375;return n1*(t-=2.625/d1)*t+.984375;}return easeInOut(t);};
const easeOf=(n,u)=>n==='inout'?easeInOut(u):n==='linear'?clamp(u):easeOut(u);
const uid=(p='id')=>p+'_'+Math.random().toString(36).slice(2,8);
const safeId=(s,fb='id')=>String(s||fb).replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,40)||uid(fb);
const clone=o=>JSON.parse(JSON.stringify(o));
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/'/g,'&#39;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const cleanTok=w=>String(w||'').toLowerCase().replace(/^[^a-z0-9$]+|[^a-z0-9%]+$/gi,'');
const isNumTok=k=>/^\$?\d[\d.,]*[kmbx%]?$/i.test(k);
const fontCSS=k=>FONT_MAP[k]?FONT_MAP[k].css:(k&&k.includes(',')?k:FONT_MAP.montserrat.css);
const fontKeyFromVal=v=>{if(FONT_MAP[v])return v;const s=String(v||'').toLowerCase();return s.includes('cinzel')?'cinzel':s.includes('playfair')?'playfair':s.includes('impact')?'impact':s.includes('courier')?'courier':s.includes('georgia')?'georgia':'montserrat';};
const toSec=ts=>{const m=String(ts).trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);return m?(+m[1])*3600+(+m[2])*60+(+m[3])+(+m[4])/1000:0;};
const fmtTC=s=>{s=Math.max(0,s);return String(Math.floor(s/60)).padStart(2,'0')+':'+(s%60).toFixed(2).padStart(5,'0');};
const fmtSRT=s=>{const ms=Math.max(0,Math.round(s*1000)),h=Math.floor(ms/3600000),m=Math.floor((ms%3600000)/60000),sc=Math.floor((ms%60000)/1000),r=ms%1000;return String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+':'+String(sc).padStart(2,'0')+','+String(r).padStart(3,'0');};
const dbToLin=db=>{db=+db;return(!isFinite(db)||db<=-59.5)?0:Math.pow(10,clamp(db,-60,20)/20);};
const linToDb=g=>{g=+g;return(!isFinite(g)||g<=0.001)?-60:clamp(+(20*Math.log10(g)).toFixed(1),-60,20);};
const fmtDb=db=>{db=+db;return(!isFinite(db)||db<=-59.5)?'-inf':((db>0?'+':'')+db.toFixed(1));};
const hexToRgb=h=>{h=String(h||'#00ff00').replace('#','');if(h.length===3)h=h[0]+h[0]+h[1]+h[1]+h[2]+h[2];const n=parseInt(h,16)||0;return[(n>>16)&255,(n>>8)&255,n&255];};

function parseSRT(raw){
  const out=[];
  for(const b of String(raw||'').replace(/\r/g,'').trim().split(/\n\s*\n/)){
    const ls=b.split('\n').map(l=>l.trim()).filter(Boolean),ti=ls.findIndex(l=>l.includes('-->'));if(ti===-1)continue;
    const[a,c]=ls[ti].split('-->'),cS=Math.max(0,toSec(a)),cE=Math.max(cS+.1,toSec(c)),rt=ls.slice(ti+1).join(' ').replace(/\s+/g,' ').trim();if(!rt)continue;
    const re=/<(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})>\s*([^<]+)/g;let m,words=[];
    while((m=re.exec(rt))!==null){const t0=toSec(m[1]);m[2].trim().split(/\s+/).filter(Boolean).forEach(w=>words.push({w,s:t0,e:t0+.08}));}
    if(words.length){for(let i=0;i<words.length;i++)words[i].e=i<words.length-1?Math.max(words[i].s+.04,words[i+1].s):Math.max(words[i].s+.04,cE);out.push({id:uid('sub'),start:cS,end:cE,text:rt.replace(/<\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}>/g,'').replace(/\s+/g,' ').trim(),words,disabled:false});}
    else out.push({id:uid('sub'),start:cS,end:cE,text:rt,disabled:false});
  }
  return out;
}
function parseWhisperJSON(raw){
  const d=typeof raw==='string'?JSON.parse(raw):raw,out=[];
  if(Array.isArray(d?.segments))d.segments.forEach(sg=>{const ws=Array.isArray(sg.words)?sg.words.map(x=>({w:String(x.word??x.w??'').trim(),s:Math.max(0,+(x.start??x.s??0)),e:Math.max(0,+(x.end??x.e??0))})).filter(x=>x.w):[];const txt=String(sg.text||'').trim()||ws.map(x=>x.w).join(' ');if(txt)out.push({id:uid('sub'),start:Math.max(0,+sg.start||ws[0]?.s||0),end:Math.max(.1,+sg.end||ws[ws.length-1]?.e||1),text:txt,...(ws.length?{words:ws}:{}),disabled:false});});
  else if(Array.isArray(d?.words)){const all=d.words.map(x=>({w:String(x.word??x.w??'').trim(),s:Math.max(0,+(x.start??x.s??0)),e:Math.max(0,+(x.end??x.e??0))})).filter(x=>x.w);for(let i=0;i<all.length;){let j=i+1;while(j<all.length&&j-i<5&&!/[.!?]$/.test(all[j-1].w))j++;const ch=all.slice(i,j);out.push({id:uid('sub'),start:ch[0].s,end:Math.max(ch[0].s+.1,ch[ch.length-1].e),text:ch.map(x=>x.w).join(' '),words:ch,disabled:false});i=j;}}
  return out;
}
const cuesToSRT=cues=>(cues||[]).map((c,i)=>`${i+1}\n${fmtSRT(c.start)} --> ${fmtSRT(c.end)}\n${c.text}`).join('\n\n');
const cuesToWordSRT=cues=>(cues||[]).map((c,i)=>{const body=Array.isArray(c.words)&&c.words.length?c.words.map(x=>`<${fmtSRT(x.s)}>${x.w}`).join(' '):c.text;return `${i+1}\n${fmtSRT(c.start)} --> ${fmtSRT(c.end)}\n${body}`;}).join('\n\n');

/* ---- Factories & Project Normalization (Native Global sfxClips!) ---- */
const mkBG=(o={})=>Object.assign({assetId:null,mode:'bleed',fit:'cover',fx:50,fy:45,zoom:1.04,ken:.08,panX:0,panY:0,bri:96,sat:100,con:100,blur:0,tint:'#000000',tintAmt:0,cardY:37,cardW:88,cardH:0,cardRot:0,trim:0,speed:1,vol:0,opacity:100,blend:'normal',mask:'none',feather:0,ramp:'flat',fxList:[],flipX:false,vig:36,trans:'crossfade',transDur:.28,transEase:'out',transSfx:'',transVol:85,motion:'none',mAmt:50,mSpd:1,cropT:0,cropR:0,cropB:0,cropL:0,kfs:[]},o);
const mkOv=(o={})=>Object.assign({id:safeId(o.id||uid('ov'),'ov'),type:'pill',name:'Graphic',off:0,dur:99,tOff:0,inT:0,x:50,y:50,scale:1,rot:0,opacity:100,blend:'normal',text:'TEXT',sub:'',val1:100,val2:50,label1:'A',label2:'B',prefix:'',suffix:'',dec:0,w:68,h:64,fontSize:38,font:'montserrat',color:'#FFD400',color1:'#FF3B4E',color2:'#2EE66B',bgColor:'#0e0e14',anim:'pop',visible:true,disabled:false,assetId:null,assetId2:null,mask:'none',feather:0,fxList:[],fn:'',motion:'none',mAmt:50,mSpd:1,cropT:0,cropR:0,cropB:0,cropL:0,crop2T:0,crop2R:0,crop2B:0,crop2L:0,lane:0,grp:null,kfs:[]},o);
const mkVfx=(o={})=>Object.assign({id:safeId(o.id||uid('vx'),'vx'),type:'shake',name:'FX',off:0,dur:.45,intensity:14,color:'#FFFFFF',lane:0,disabled:false},o);
const mkGlobalSfx=(o={})=>{const x=Object.assign({id:safeId(o.id||uid('sx'),'sx'),source:o.source||'builtin',kind:o.kind||'pop',assetId:o.assetId||null,expectedFile:o.expectedFile||'',name:o.name||o.kind||'SFX',start:Math.max(0,+o.start||0),inT:Math.max(0,+o.inT||0),dur:(o.dur>0?+o.dur:null),vol:(o.vol!==undefined?+o.vol:0.85),fadeIn:Math.max(0,+o.fadeIn||0),fadeOut:Math.max(0,+o.fadeOut||0),lane:Math.max(0,Math.floor(+o.lane||0)),disabled:Boolean(o.disabled)},o||{});delete x.off;x.start=+Math.max(0,+x.start||0).toFixed(3);return x;};
const mkAudClip=(o={})=>Object.assign({id:safeId(o.id||uid('ac'),'ac'),assetId:null,name:'Audio',start:0,inT:0,dur:5,vol:100,fadeIn:0,fadeOut:0,lane:0,disabled:false,grp:null},o);
const mkVar=(label,bgO={},ovs=[],vxs=[])=>({label,bg:mkBG(bgO),overlays:(ovs||[]).map(mkOv),vfx:(vxs||[]).map(mkVfx),sfx:[]});
function mkAudioCfg(o={}){
  const base={voAssetId:null,normOn:false,voVol:100,voOffset:0,voMute:false,voClips:[],bgmAssetId:null,bgmVol:24,bgmOffset:0,bgmFadeIn:.3,bgmFadeOut:.8,bgmMute:false,bgmClips:[],autoDuck:true,duckAmt:55,silences:[],sfxMaster:100,sfxOn:true,builtinVol:Object.fromEntries(SFX_LIST.map(k=>[k,100])),sfxClips:[]};
  const r=Object.assign(base,o||{});r.builtinVol=Object.assign({},base.builtinVol,o?.builtinVol||{});
  r.silences=Array.isArray(o?.silences)?o.silences.map(s=>({id:safeId(s.id||uid('sil'),'sil'),start:+s.start||0,end:+s.end||((+s.start||0)+.3),target:s.target||'bgm'})):[];
  r.voClips=Array.isArray(o?.voClips)?o.voClips.map(mkAudClip):[];
  r.bgmClips=Array.isArray(o?.bgmClips)?o.bgmClips.map(mkAudClip):[];
  r.sfxClips=Array.isArray(o?.sfxClips)?o.sfxClips.map(mkGlobalSfx):[];
  return r;
}
const mkSubCfg=(o={})=>Object.assign({style:'pill',font:'montserrat',y:66,size:64,maxW:86,stroke:13,shadow:0,caps:false,autoNums:false,kwPop:true,glowAmt:24,neonPal:'cyber',blurAnim:true,accent:'#FFD400',red:'#FF3B4E',green:'#2EE66B',yellowWords:'',redWords:'',greenWords:'',rawSrt:''},o||{});

function makeBlankProject(title='Untitled Video',w=1080,h=1920,dur=30){
  return{schemaVersion:6,title,w,h,dur:Math.max(3,dur),fps:30,bps:16000000,outName:title.toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'')||'subaru_video',grain:6,progOn:false,syncMediaABC:true,exportPlaceholders:false,faceTrackGlobal:true,ftGlobal:'on',
    markers:[],tracks:{vfxCount:1,fxCount:1,sfxCount:1,voCount:1,bgmCount:1,locks:{},hides:{},mutes:{},solos:{}},
    subCfg:mkSubCfg({y:h>w?66:82,size:h>w?64:52}),audioCfg:mkAudioCfg(),packMeta:null,
    shots:[{id:uid('sh'),name:'Shot 1',start:0,end:Math.min(dur,4),active:'A',disabled:false,grp:null,notes:'Drop media from Library or click + HTML Shot.',assetHint:'',expectedFile:'',variants:{A:mkVar('A - Clean'),B:mkVar('B - Dramatic',{sat:20,bri:72,con:118}),C:mkVar('C - Card',{mode:'card',fit:'contain'})}}],cues:[]};
}
function makeSandboxDemo(){
  const p=makeBlankProject('Sandbox Demo',1080,1920,12);
  p.subCfg.rawSrt='1\n00:00:00,000 --> 00:00:03,800\n<00:00:00,000>Clean <00:00:00,600>unified <00:00:01,200>Subaru <00:00:01,900>Studio <00:00:02,600>v7!\n\n2\n00:00:04,000 --> 00:00:07,800\n<00:00:04,000>Zero <00:00:04,700>dead <00:00:05,400>patch <00:00:06,200>bloat.\n\n3\n00:00:08,000 --> 00:00:11,800\n<00:00:08,000>GitHub <00:00:08,800>cloud <00:00:09,600>plus <00:00:10,400>MP4!';
  p.subCfg.yellowWords='subaru,v7,github';p.subCfg.greenWords='clean,unified,mp4';
  p.cues=parseSRT(p.subCfg.rawSrt);
  p.audioCfg.sfxClips=[mkGlobalSfx({kind:'shutter',name:'Snap',start:.1,vol:.7}),mkGlobalSfx({kind:'pop',name:'Pop',start:4.2,vol:.7}),mkGlobalSfx({kind:'cash',name:'Cash',start:8.4,vol:.75})];
  p.shots=[
    {id:'dm1',name:'Shot 1 - Intro',start:0,end:4,active:'A',disabled:false,grp:null,notes:'Click the transition seam between Shot 1 and Shot 2!',assetHint:'',expectedFile:'',variants:{A:mkVar('A - Card',{bri:88},[{type:'headline_card',name:'News Card',y:30,text:'SUBARUSTUDIO v7',sub:'CLEAN UNIFIED ENGINE',label1:'V7',label2:'2026',fontSize:44},{type:'redacted_card',name:'Reveal',off:.9,y:49,text:'ZERO DEAD PATCHES',sub:'105 FX / 80 TR / 78 CAPS',fontSize:34}]),B:mkVar('B - Stamp',{sat:15,bri:70},[{type:'stamp',name:'V7',off:.2,y:40,rot:-4,text:'FAST AF',fontSize:60,color:'#FF3B4E',anim:'stamp'}],[{type:'shake',name:'Hit',off:.2,dur:.35,intensity:14}]),C:mkVar('C - List',{},[{type:'bullet_list',name:'Features',y:40,text:'Global SFX Tracks|GitHub Cloud|Catalog MP4|Smart Face/Focus',fontSize:32}])}},
    {id:'dm2',name:'Shot 2 - Compare',start:4,end:8,active:'A',disabled:false,grp:null,notes:'Drag overlays freely!',assetHint:'',expectedFile:'',variants:{A:mkVar('A - Bars',{trans:'pushL',transSfx:'whoosh'},[{type:'bar_compare',name:'Code',y:40,text:'STUDIO ARCHITECTURE',label1:'STACKED v6',val1:260,color1:'#FF3B4E',label2:'CLEAN v7',val2:145,color2:'#2EE66B',suffix:' KB',dec:0,fontSize:30}]),B:mkVar('B - Split',{},[{type:'split_compare',name:'Split',y:40,label1:'LEFT',label2:'RIGHT',text:'VS',sub:'lr',w:92,h:440}]),C:mkVar('C - Steps',{},[{type:'timeline_steps',name:'Steps',y:40,text:'1:Drop|2:Edit|3:Export',fontSize:28}])}},
    {id:'dm3',name:'Shot 3 - Finale',start:8,end:12,active:'A',disabled:false,grp:null,notes:'Hit Space to play!',assetHint:'',expectedFile:'',variants:{A:mkVar('A - Counter',{trans:'zoomIn',transSfx:'chime'},[{type:'counter_pill',name:'Count',y:35,val1:31,suffix:' OVERLAYS',fontSize:42},{type:'pill',name:'Ready',off:.4,y:48,text:'READY TO SHIP',fontSize:34,color:'#0e0e11',bgColor:'#2EE66B',motion:'pulse',mAmt:30}],[{type:'flash',name:'Flash',off:0,dur:.2,intensity:16,color:'#FFD400'}]),B:mkVar('B - Quote',{},[{type:'quote_card',name:'Quote',y:40,text:'EVERYONE KNOWS THE HEADLINE.',sub:'PAGE TWO IS THE REAL STORY.',fontSize:32}]),C:mkVar('C - Cinzel',{},[{type:'text',name:'Mark',y:42,text:'SUBARU v7.',font:'cinzel',fontSize:70,color:'#FFD400',anim:'fade'}])}}
  ];
  return p;
}

function autoPackLaneArr(items,getSpan){
  const used=[],eps=.02;let mx=0;const collides=(ln,s0,e0)=>(used[ln]||[]).some(u=>s0<u.e-eps&&e0>u.s+eps);
  (items||[]).forEach(it=>{const sp=getSpan(it),s0=sp[0],e0=Math.max(s0+.05,sp[1]);let ln=Math.max(0,Math.floor(+it.lane||0));if(collides(ln,s0,e0)){ln=0;while(collides(ln,s0,e0))ln++;}it.lane=ln;if(!used[ln])used[ln]=[];used[ln].push({s:s0,e:e0});if(ln>mx)mx=ln;});
  return mx+1;
}
function autoPackAllTracks(st){
  if(!st||!Array.isArray(st.shots))return;
  if(!st.tracks)st.tracks={vfxCount:1,fxCount:1,sfxCount:1,voCount:1,bgmCount:1,locks:{},hides:{},mutes:{},solos:{}};
  let mxV=1,mxF=1,mxS=1;
  st.shots.forEach(sh=>{const sd=Math.max(.1,sh.end-sh.start);Object.values(sh.variants||{}).forEach(v=>{
    if(v.overlays?.length)mxV=Math.max(mxV,autoPackLaneArr(v.overlays,o=>{const s0=Math.max(0,+o.off||0);return[s0,s0+Math.min(o.dur??99,Math.max(.05,sd-s0))];}));
    if(v.vfx?.length)mxF=Math.max(mxF,autoPackLaneArr(v.vfx,x=>{const s0=Math.max(0,+x.off||0);return[s0,Math.min(sd,s0+Math.max(.08,+x.dur||.45))];}));
  });});
  if(st.audioCfg?.sfxClips?.length)mxS=Math.max(mxS,autoPackLaneArr(st.audioCfg.sfxClips,x=>[Math.max(0,+x.start||0),(+x.start||0)+Math.max(.05,x.dur>0?+x.dur:(BUILTIN_SFX_DUR[x.kind]||.25))]));
  const mxVo=st.audioCfg?.voClips?.length?autoPackLaneArr(st.audioCfg.voClips,c=>[Math.max(0,+c.start||0),(+c.start||0)+Math.max(.1,+c.dur||1)]):1;
  const mxBgm=st.audioCfg?.bgmClips?.length?autoPackLaneArr(st.audioCfg.bgmClips,c=>[Math.max(0,+c.start||0),(+c.start||0)+Math.max(.1,+c.dur||1)]):1;
  st.tracks.vfxCount=Math.max(st.tracks.vfxCount||1,mxV);st.tracks.fxCount=Math.max(st.tracks.fxCount||1,mxF);st.tracks.sfxCount=Math.max(st.tracks.sfxCount||1,mxS);st.tracks.voCount=Math.max(st.tracks.voCount||1,mxVo);st.tracks.bgmCount=Math.max(st.tracks.bgmCount||1,mxBgm);
}
function migrateShotsSfxToGlobal(st){
  if(!st||!Array.isArray(st.shots))return 0;
  if(!st.audioCfg)st.audioCfg=mkAudioCfg();if(!Array.isArray(st.audioCfg.sfxClips))st.audioCfg.sfxClips=[];
  const seen=new Set(st.audioCfg.sfxClips.map(x=>x.id));let moved=0;
  st.shots.forEach(sh=>{
    const vr=sh.variants&&(sh.variants[sh.active]||sh.variants.A||Object.values(sh.variants)[0]);
    if(vr&&Array.isArray(vr.sfx))vr.sfx.forEach(sx=>{if(!sx)return;let id=safeId(sx.id||uid('sx'),'sx');if(seen.has(id))id=uid('sx');seen.add(id);const copy=clone(sx);copy.id=id;copy.start=+Math.max(0,(+sh.start||0)+(+sx.off||0)).toFixed(3);delete copy.off;st.audioCfg.sfxClips.push(mkGlobalSfx(copy));moved++;});
    Object.values(sh.variants||{}).forEach(v=>{v.sfx=[];});
  });
  st.audioCfg.sfxClips.sort((a,b)=>a.start-b.start);
  if(moved)autoPackAllTracks(st);return moved;
}
function normalizeProject(d,keepAssets=false){
  if(!d||!Array.isArray(d.shots)||!d.shots.length)throw new Error('Pack needs a non-empty "shots" array.');
  const st=Object.assign(makeBlankProject(d.title||'Loaded Video',+d.w||1080,+d.h||1920,+d.dur||30),d);
  st.schemaVersion=6;st.w=clamp(+d.w||1080,320,3840);st.h=clamp(+d.h||1920,320,3840);
  st.markers=Array.isArray(d.markers)?d.markers.map(m=>({id:safeId(m.id||uid('mk'),'mk'),t:Math.max(0,+m.t||0),label:String(m.label||''),color:m.color||'#FFD400'})):[];
  st.tracks=Object.assign({vfxCount:1,fxCount:1,sfxCount:1,voCount:1,bgmCount:1,locks:{},hides:{},mutes:{},solos:{}},d.tracks||{});
  st.subCfg=mkSubCfg(d.subCfg||{});st.subCfg.font=fontKeyFromVal(st.subCfg.font);
  st.audioCfg=mkAudioCfg(d.audioCfg||{});
  if(!keepAssets){st.audioCfg.voAssetId=null;st.audioCfg.bgmAssetId=null;st.audioCfg.voClips=[];st.audioCfg.bgmClips=[];st.audioCfg.sfxClips.forEach(sx=>{if(sx.source==='custom')sx.assetId=null;});}
  st.shots=d.shots.map((sh,i)=>{
    const vars={},rawV=sh.variants&&Object.keys(sh.variants).length?sh.variants:{A:mkVar('A - Clean')};
    Object.entries(rawV).forEach(([k,v])=>{
      const vk=safeId(k,'A');vars[vk]=Object.assign({label:v.label||vk,bg:mkBG(v.bg||{}),overlays:(v.overlays||[]).map(mkOv),vfx:(v.vfx||[]).map(mkVfx),sfx:Array.isArray(v.sfx)?clone(v.sfx):[]});
      if(!keepAssets)vars[vk].bg.assetId=null;
      vars[vk].overlays.forEach(o=>{if(!keepAssets){o.assetId=null;o.assetId2=null;}o.font=fontKeyFromVal(o.font);});
    });
    const start=Math.max(0,+sh.start||0),end=Math.max(start+.2,+sh.end||(start+3));
    return{id:safeId(sh.id||`sh${i+1}`,'sh'),name:sh.name||`Shot ${i+1}`,start,end,active:vars[sh.active]?sh.active:Object.keys(vars)[0],disabled:Boolean(sh.disabled),grp:sh.grp||null,tagCol:sh.tagCol||'',notes:sh.notes||'',assetHint:sh.assetHint||'',expectedFile:sh.expectedFile||'',url:sh.url||'',variants:vars};
  }).sort((a,b)=>a.start-b.start);
  migrateShotsSfxToGlobal(st);
  st.dur=Math.max(Math.max(...st.shots.map(s=>s.end)),+d.dur||0);
  if(!keepAssets)autoPackAllTracks(st);
  if(Array.isArray(d.cues)&&d.cues.length){
    st.cues=d.cues.map(c=>{const ws=Array.isArray(c.words)&&c.words.length?c.words.map(x=>({w:String(x.w??x.word??'').trim(),s:Math.max(0,+(x.s??x.start??0)),e:Math.max(0,+(x.e??x.end??0))})).filter(x=>x.w):null;return{id:safeId(c.id||uid('sub'),'sub'),start:Math.max(0,+c.start||0),end:Math.max((+c.start||0)+.1,+c.end||1),text:String(c.text||''),disabled:Boolean(c.disabled),grp:c.grp||null,...(c.yOv!==undefined?{yOv:c.yOv}:{}),...(c.sizeOv!==undefined?{sizeOv:c.sizeOv}:{}),...(ws?.length?{words:ws}:{}),...(Array.isArray(c.fxList)&&c.fxList.length?{fxList:c.fxList}:{}),...(c.inTrans?{inTrans:c.inTrans}:{}),...(c.outTrans?{outTrans:c.outTrans}:{}),...(Array.isArray(c.kfs)&&c.kfs.length?{kfs:c.kfs}:{})};}).sort((a,b)=>a.start-b.start);
    st.subCfg.rawSrt=d.srt||cuesToWordSRT(st.cues);
  }else if(d.srt||st.subCfg.rawSrt){st.subCfg.rawSrt=d.srt||st.subCfg.rawSrt;st.cues=parseSRT(st.subCfg.rawSrt);}else st.cues=[];
  return st;
}

/* ---- Runtime State & Clip Accessors ---- */
let state=makeBlankProject('Untitled Video',1080,1920,30),mediaPool={};
let viewScope='full',activeShotId=state.shots[0].id,sel={kind:'none',id:null,shId:null,extraIds:[],extraRefs:[]};
let currentT=0,playing=false,raf=null,loopOn=false,toolMode='select',mainMagnet=false,autoSnap=true,linkageOn=true,previewAxis=false;
let guideMode=0,rulersOn=false,hintsOn=true,mockMode=0,hitBoxes=[],dragCanvas=null;
let undoStack=[],redoStack=[],undoLbls=[],redoLbls=[],saveTimer=null,_snapTimer=0,_dirtyPack=false,firedSfx={},activeRec=null,exportCancelled=false;
let clipBoard=null,attrClipboard=null,_fxStackClip=null,_kfClipboard=null,plugCode='',pluginTrusted=false,pluginFns={},_v68PlugManualOff=false,_v68PlugBusy=false;
let activeLibTab='media',activeInspTab='basic',dragDepth=0,renderPending=false,scrubRes=false,_rawMode=false,_inExportNow=false;
let _cropMode=false,_cropBox=null,_selBox=null,_selKF=null,_selWord=null,loopIn=null,loopOut=null,retOnPause=false,_playOriginT=0;
let _hideLib=false,_hideInsp=false,_hideEmptyTracks=false,_handMode=false,_shiftLater=false,_scrubAudio=false,_hoverFX=null,_capStyleQ='',_capLineQ='',_pbRate=1,_curPlayRate=1,_shuttleR=1,_fpsCnt=0,_fpsT0=0,_saveFileHandle=null;
let _v67ShowSfxInProj=false,_v67VmFilter='all',_v69Rect=null,_v69Drag=null,_v89PickTarget=false;
let trFavs=[];try{const tf=JSON.parse(lsGet('pagetwo_studio_v6_tr_favs')||'[]');if(Array.isArray(tf))trFavs=tf;}catch{}
let fxFavs=[];try{const ff=JSON.parse(lsGet('pagetwo_studio_v6_fx_favs')||'[]');if(Array.isArray(ff))fxFavs=ff;}catch{}
let trUI={cat:'All',q:''},fxUI={cat:'All',q:''},mediaUI={q:'',f:'all',sub:'media',view:'grid',sort:'new'},txtUI={cat:'All',q:''},gfxUI={cat:'All',q:''};
let libMeta={mediaFavs:[],textFavs:[],textRec:[],vfxFavs:[],vfxRec:[],fxRec:[],trRec:[]};try{const lm=JSON.parse(lsGet(STORAGE_LIB_META)||'null');if(lm)libMeta=Object.assign(libMeta,lm);}catch{}
let ui={libW:440,inspW:310,tlH:238,rowH:30,tlZoom:36,prevZoom:'fit',uiScale:1,inspScale:1,exportEngine:'webcodecs',theme:'teal',gridSz:'m',overscan:false,overscanAlpha:0.4,v64Layout:true};
try{const su=JSON.parse(lsGet(STORAGE_UI)||'null');if(su)ui=Object.assign(ui,su);}catch{}

const saveUI=()=>lsSet(STORAGE_UI,JSON.stringify(ui));
const saveLibMeta=()=>lsSet(STORAGE_LIB_META,JSON.stringify(libMeta));
const trToggleFav=id=>{const i=trFavs.indexOf(id);if(i>=0)trFavs.splice(i,1);else trFavs.unshift(id);lsSet('pagetwo_studio_v6_tr_favs',JSON.stringify(trFavs));if(activeLibTab==='transitions'&&typeof trRenderGridOnly==='function')trRenderGridOnly();};
const fxToggleFav=id=>{const i=fxFavs.indexOf(id);if(i>=0)fxFavs.splice(i,1);else fxFavs.unshift(id);lsSet('pagetwo_studio_v6_fx_favs',JSON.stringify(fxFavs));if(activeLibTab==='effects'&&typeof fxRenderGridOnly==='function')fxRenderGridOnly();};
const getShot=id=>state.shots.find(s=>s.id===id);
const getActVar=sh=>sh&&(sh.variants[sh.active]||sh.variants.A||Object.values(sh.variants)[0]);
const strictShotAt=t=>{const shs=state.shots||[];for(let i=0;i<shs.length;i++){const s=shs[i];if(t>=s.start&&(t<s.end||(i===shs.length-1&&t<=s.end+.02)))return s;}return null;};
const curShotAt=t=>strictShotAt(t)||state.shots[state.shots.length-1];
const getOv=(shId,ovId)=>getActVar(getShot(shId))?.overlays.find(o=>o.id===ovId);
const getScopeRange=()=>{if(viewScope!=='full'){const sh=getShot(viewScope);if(sh)return{s:sh.start,e:sh.end,sh};}return{s:0,e:state.dur,sh:null};};
const getGlobalSfx=()=>{if(!state.audioCfg)state.audioCfg=mkAudioCfg();if(!Array.isArray(state.audioCfg.sfxClips))state.audioCfg.sfxClips=[];return state.audioCfg.sfxClips;};
const findGlobalSfx=id=>getGlobalSfx().find(x=>x.id===id)||null;
const getVoClips=()=>{const a=state.audioCfg;if(a.voClips?.length)return a.voClips;if(a.voAssetId&&mediaPool[a.voAssetId]){const m=mediaPool[a.voAssetId];return[{id:'vo_main',assetId:m.id,name:m.name,start:a.voOffset||0,inT:0,dur:m.dur||state.dur,vol:100,fadeIn:0,fadeOut:0,lane:0,disabled:false}];}return[];};
const getBgmClips=()=>{const a=state.audioCfg;if(a.bgmClips?.length)return a.bgmClips;if(a.bgmAssetId&&mediaPool[a.bgmAssetId]){const m=mediaPool[a.bgmAssetId];return[{id:'bgm_main',assetId:m.id,name:m.name,start:0,inT:a.bgmOffset||0,dur:state.dur,vol:100,fadeIn:a.bgmFadeIn||0,fadeOut:a.bgmFadeOut||0,lane:0,disabled:false}];}return[];};
const materializeVoClips=()=>{const a=state.audioCfg;if(!a.voClips?.length&&a.voAssetId&&mediaPool[a.voAssetId]){const m=mediaPool[a.voAssetId];a.voClips=[mkAudClip({id:'vo_main',assetId:m.id,name:m.name,start:a.voOffset||0,inT:0,dur:m.dur||state.dur})];}};
const materializeBgmClips=()=>{const a=state.audioCfg;if(!a.bgmClips?.length&&a.bgmAssetId&&mediaPool[a.bgmAssetId]){const m=mediaPool[a.bgmAssetId];a.bgmClips=[mkAudClip({id:'bgm_main',assetId:m.id,name:m.name,start:0,inT:a.bgmOffset||0,dur:state.dur,fadeIn:a.bgmFadeIn||0,fadeOut:a.bgmFadeOut||0})];}};
const isLocked=k=>Boolean(state.tracks?.locks?.[k]);
const isHidden=k=>Boolean(state.tracks?.hides?.[k]);
const isMuted=k=>Boolean(state.tracks?.mutes?.[k]);
const isSolo=k=>Boolean(state.tracks?.solos?.[k]);
const anyAudioSolo=()=>Object.values(state.tracks?.solos||{}).some(Boolean);
const laneAudMuted=(fam,idx)=>{const k=fam+'_'+idx;if(isMuted(fam)||isMuted(k))return true;if(anyAudioSolo())return !(isSolo(k)||isSolo(fam));return false;};

/* ---- Undo / Redo & IndexedDB ---- */
function updDirtyDot(){const t=$('projNameTop');if(t)t.textContent=(state.title||'Untitled Video')+(_dirtyPack?' *':'');}
function updUndoUI(){const u=$('tlUndoBtn'),r=$('tlRedoBtn');if(u){u.disabled=!undoStack.length;u.title=undoLbls.length?'Undo: '+undoLbls[undoLbls.length-1]+' (Ctrl+Z)':'Undo (Ctrl+Z)';}if(r){r.disabled=!redoStack.length;r.title=redoLbls.length?'Redo: '+redoLbls[redoLbls.length-1]+' (Ctrl+Y)':'Redo (Ctrl+Y)';}}
function fixSel(){if(viewScope!=='full'&&!getShot(viewScope))viewScope='full';if(!getShot(activeShotId)&&state.shots.length)activeShotId=state.shots[0].id;if(sel.kind==='shot'&&!getShot(sel.id))sel={kind:'none',id:null,shId:null,extraIds:[],extraRefs:[]};}
function pushUndo(lbl){const sn=clone(state);if(sn.subCfg)sn.subCfg.rawSrt='';undoStack.push(sn);undoLbls.push(lbl||'Edit');if(undoStack.length>45){undoStack.shift();undoLbls.shift();}_dirtyPack=true;updDirtyDot();redoStack=[];redoLbls=[];updUndoUI();scheduleSave();}
let _dragUndoArm=false;const armSliderUndo=()=>{_dragUndoArm=true;},fireSliderUndo=()=>{if(_dragUndoArm){pushUndo();_dragUndoArm=false;}};
function undo(){if(!undoStack.length)return;const lb=undoLbls.pop()||'Edit';redoStack.push(clone(state));redoLbls.push(lb);state=undoStack.pop();fixSel();updUndoUI();scheduleSave();refreshAll();setStatus('Undid: '+lb);}
function redo(){if(!redoStack.length)return;const lb=redoLbls.pop()||'Edit';undoStack.push(clone(state));undoLbls.push(lb);state=redoStack.pop();fixSel();updUndoUI();scheduleSave();refreshAll();setStatus('Redid: '+lb);}

function openIDB(name,store,keyPath){return new Promise((res,rej)=>{if(!window.indexedDB){rej(new Error('no idb'));return;}const rq=indexedDB.open(name,1);rq.onupgradeneeded=()=>{if(!rq.result.objectStoreNames.contains(store))rq.result.createObjectStore(store,{keyPath});};rq.onsuccess=()=>res(rq.result);rq.onerror=()=>rej(rq.error);});}
const openMediaDB=()=>openIDB(IDB_NAME,IDB_STORE,'id'),openSaveDB=()=>openIDB(SAVE_DB_NAME,SAVE_DB_STORE,'key'),openFontDB=()=>openIDB(FONT_DB_NAME,FONT_DB_STORE,'key'),openSfxDB=()=>openIDB(SFX_IDB_NAME,SFX_IDB_STORE,'key');
async function idbPut(rec){try{const db=await openMediaDB(),tx=db.transaction(IDB_STORE,'readwrite');tx.objectStore(IDB_STORE).put(rec);tx.oncomplete=()=>db.close();}catch{}}
async function idbDel(id){try{const db=await openMediaDB(),tx=db.transaction(IDB_STORE,'readwrite');tx.objectStore(IDB_STORE).delete(id);tx.oncomplete=()=>db.close();}catch{}}
async function idbClear(){try{const db=await openMediaDB(),tx=db.transaction(IDB_STORE,'readwrite');tx.objectStore(IDB_STORE).clear();tx.oncomplete=()=>db.close();}catch{}}
async function idbSavePut(rec){try{const db=await openSaveDB(),tx=db.transaction(SAVE_DB_STORE,'readwrite');tx.objectStore(SAVE_DB_STORE).put(rec);tx.oncomplete=()=>db.close();}catch{}}
async function idbSaveGet(key){try{const db=await openSaveDB();return await new Promise(r=>{const tx=db.transaction(SAVE_DB_STORE,'readonly'),rq=tx.objectStore(SAVE_DB_STORE).get(key);rq.onsuccess=()=>r(rq.result||null);rq.onerror=()=>r(null);tx.oncomplete=()=>db.close();});}catch{return null;}}
async function idbListSnaps(){try{const db=await openSaveDB();return await new Promise(r=>{const tx=db.transaction(SAVE_DB_STORE,'readonly'),rq=tx.objectStore(SAVE_DB_STORE).getAll();rq.onsuccess=()=>r((rq.result||[]).filter(x=>String(x.key).startsWith('snap_')).sort((a,b)=>(b.savedAt||0)-(a.savedAt||0)));rq.onerror=()=>r([]);tx.oncomplete=()=>db.close();});}catch{return[];}}
async function idbSaveStateNow(makeSnap=false){
  const rec={key:'latest',savedAt:Date.now(),title:state.title||'Untitled',shots:state.shots.length,dur:+(state.dur||0).toFixed(1),state:clone(state),pluginCode:plugCode};
  await idbSavePut(rec);const d=$('saveDot');if(d){d.textContent='Saved (IDB)';d.style.color='#7ef7a8';}
  if(makeSnap){const snaps=await idbListSnaps();await idbSavePut(Object.assign({},rec,{key:'snap_'+Date.now()}));if(snaps.length>=5){try{const db=await openSaveDB(),tx=db.transaction(SAVE_DB_STORE,'readwrite');snaps.slice(4).forEach(s=>tx.objectStore(SAVE_DB_STORE).delete(s.key));tx.oncomplete=()=>db.close();}catch{}}}
}
async function idbSaveSnapshotNow(){await idbSaveStateNow(true);setStatus('Saved snapshot to IndexedDB!');}
function scheduleSave(){clearTimeout(saveTimer);saveTimer=setTimeout(()=>{const now=Date.now(),mk=(now-_snapTimer>120000);if(mk)_snapTimer=now;idbSaveStateNow(mk).catch(()=>{});lsSet(STORAGE_STATE,JSON.stringify({savedAt:now,idbBacked:true,title:state.title,shotCount:state.shots.length}));},500);}
function flushSave(){clearTimeout(saveTimer);idbSaveStateNow(false).catch(()=>{});}
async function restoreIDB(){
  let recs=[];try{const db=await openMediaDB();recs=await new Promise(r=>{const tx=db.transaction(IDB_STORE,'readonly'),rq=tx.objectStore(IDB_STORE).getAll();rq.onsuccess=()=>r(rq.result||[]);rq.onerror=()=>r([]);tx.oncomplete=()=>db.close();});}catch{return 0;}
  let n=0;
  for(const r of recs){
    if(!r?.id||!r?.blob||mediaPool[r.id]){n++;continue;}const url=URL.createObjectURL(r.blob);
    try{
      if(r.kind==='image'){const im=new Image();await new Promise(ok=>{const t=setTimeout(ok,3000);im.onload=im.onerror=()=>{clearTimeout(t);ok();};im.src=url;});mediaPool[r.id]={id:r.id,name:r.name,kind:'image',url,el:im,dur:r.dur||4,blob:r.blob,...(r.ghUrl?{ghUrl:r.ghUrl}:{})};if(typeof mkImgProxy==='function')mkImgProxy(mediaPool[r.id]);n++;}
      else if(r.kind==='video'){const v=document.createElement('video');v.src=url;v.playsInline=true;v.preload='auto';v.muted=true;await new Promise(ok=>{const t=setTimeout(ok,4000);v.onloadedmetadata=v.onerror=()=>{clearTimeout(t);ok();};});v.currentTime=.01;mediaPool[r.id]={id:r.id,name:r.name,kind:'video',url,el:v,dur:r.dur||v.duration||5,blob:r.blob,...(r.ghUrl?{ghUrl:r.ghUrl}:{})};n++;}
      else if(r.kind==='audio'){ensureAC();let buf=null,dur=r.dur||0,peaks=Array.isArray(r.peaks)?r.peaks:[];try{buf=await ac.decodeAudioData(await r.blob.arrayBuffer());dur=buf.duration;if(!peaks.length)peaks=computePeaks(buf);}catch{}mediaPool[r.id]={id:r.id,name:r.name,kind:'audio',url,buf,dur,peaks,blob:r.blob,...(r.ghUrl?{ghUrl:r.ghUrl}:{})};n++;}
    }catch{}
  }
  return n;
}
async function loadSavedFonts(){try{const db=await openFontDB(),list=await new Promise(r=>{const tx=db.transaction(FONT_DB_STORE,'readonly'),rq=tx.objectStore(FONT_DB_STORE).getAll();rq.onsuccess=()=>r(rq.result||[]);rq.onerror=()=>r([]);tx.oncomplete=()=>db.close();});for(const f of list){const ff=new FontFace(f.key,f.buf);await ff.load();document.fonts.add(ff);FONT_MAP[f.key]={label:f.label,css:'"'+f.key+'",sans-serif'};}if(list.length&&activeLibTab==='captions')renderLib();}catch{}}
function uploadCustomFont(){const inp=document.createElement('input');inp.type='file';inp.accept='.ttf,.otf,.woff,.woff2';inp.onchange=async()=>{const f=inp.files?.[0];if(!f)return;try{const buf=await f.arrayBuffer(),lbl=f.name.replace(/\.[^.]+$/,'').slice(0,22),key='cf_'+lbl.toLowerCase().replace(/[^a-z0-9]+/g,'_'),ff=new FontFace(key,buf);await ff.load();document.fonts.add(ff);const db=await openFontDB(),tx=db.transaction(FONT_DB_STORE,'readwrite');tx.objectStore(FONT_DB_STORE).put({key,label:lbl,buf});tx.oncomplete=()=>db.close();FONT_MAP[key]={label:lbl+' (Custom)',css:'"'+key+'",sans-serif'};if(activeLibTab==='captions')renderLib();renderInsp();reqRender();setStatus('Loaded custom font: '+lbl);}catch(e){setStatus('Font err: '+e.message);}};inp.click();}
function pruneRefs(){const ok=id=>id&&mediaPool[id]?id:null;state.audioCfg.voAssetId=ok(state.audioCfg.voAssetId);state.audioCfg.bgmAssetId=ok(state.audioCfg.bgmAssetId);state.audioCfg.voClips=state.audioCfg.voClips.filter(c=>mediaPool[c.assetId]);state.audioCfg.bgmClips=state.audioCfg.bgmClips.filter(c=>mediaPool[c.assetId]);getGlobalSfx().forEach(sx=>{if(sx.source==='custom'&&sx.assetId&&!mediaPool[sx.assetId])sx.assetId=null;});state.shots.forEach(s=>Object.values(s.variants).forEach(v=>{v.bg.assetId=ok(v.bg.assetId);v.overlays.forEach(o=>{o.assetId=ok(o.assetId);o.assetId2=ok(o.assetId2);});}));}

/* ---- Keyframes ---- */
function evalKF(base,kfs,prop,lt){if(!Array.isArray(kfs)||!kfs.length)return base;const ls=kfs.filter(k=>k.prop===prop).sort((a,b)=>a.t-b.t);if(!ls.length)return base;if(lt<=ls[0].t)return ls[0].v;if(lt>=ls[ls.length-1].t)return ls[ls.length-1].v;for(let i=0;i<ls.length-1;i++){const a=ls[i],b=ls[i+1];if(lt>=a.t&&lt<=b.t)return a.v+(b.v-a.v)*ccEvalEase(a.ease||'smooth',(lt-a.t)/Math.max(.001,b.t-a.t));}return base;}
function getKFTarget(kind,id,shId,mutate){
  if(kind==='shot'){const s=getShot(id||shId);return s?{obj:getActVar(s).bg,start:s.start,dur:Math.max(.1,s.end-s.start),shId:s.id}:null;}
  if(kind==='ov'){const s=getShot(shId||activeShotId),o=s&&getOv(s.id,id);return o?{obj:o,start:s.start+(o.off||0),dur:Math.max(.05,Math.min(o.dur??99,s.end-(s.start+(o.off||0)))),shId:s.id}:null;}
  if(kind==='fx'){const s=getShot(shId||activeShotId),x=s&&getActVar(s)?.vfx.find(q=>q.id===id);return x?{obj:x,start:s.start+(x.off||0),dur:Math.max(.05,x.dur||.45),shId:s.id}:null;}
  if(kind==='sfx'){const x=findGlobalSfx(id);return x?{obj:x,start:x.start,dur:Math.max(.04,getSfxDur(x)),shId:null}:null;}
  if(kind==='sub'){const c=state.cues.find(q=>q.id===id);return c?{obj:c,start:c.start,dur:Math.max(.1,c.end-c.start),shId:null}:null;}
  if(kind==='vo'){if(mutate)materializeVoClips();const ls=mutate?state.audioCfg.voClips:getVoClips(),c=ls.find(q=>q.id===id)||ls[0];return c?{obj:c,start:c.start,dur:Math.max(.1,c.dur),shId:null}:null;}
  if(kind==='bgm'){if(mutate)materializeBgmClips();const ls=mutate?state.audioCfg.bgmClips:getBgmClips(),c=ls.find(q=>q.id===id)||ls[0];return c?{obj:c,start:c.start,dur:Math.max(.1,c.dur),shId:null}:null;}
  return null;
}
function kfPropInfo(kind,id,shId,prop){const t=getKFTarget(kind,id,shId,false);if(!t)return{on:false,hasPrev:false,hasNext:false,cnt:0};const ls=(t.obj.kfs||[]).filter(k=>k.prop===prop).sort((a,b)=>a.t-b.t),lt=currentT-t.start;return{on:ls.some(k=>Math.abs(k.t-lt)<=.08),hasPrev:ls.some(k=>k.t<lt-.08),hasNext:ls.some(k=>k.t>lt+.08),cnt:ls.length};}
function kfPropToggle(kind,id,shId,prop,curVal){const t=getKFTarget(kind,id,shId,true);if(!t)return;pushUndo('Keyframe '+prop);t.obj.kfs=Array.isArray(t.obj.kfs)?t.obj.kfs:[];const lt=+clamp(currentT-t.start,0,t.dur).toFixed(3),idx=t.obj.kfs.findIndex(k=>k.prop===prop&&Math.abs(k.t-lt)<=.08);if(idx>=0){t.obj.kfs.splice(idx,1);setStatus('Removed '+prop+' KF');}else{t.obj.kfs.push({t:lt,prop,v:+(+curVal||0).toFixed(2),ease:'smooth'});t.obj.kfs.sort((a,b)=>a.t-b.t);setStatus('Added '+prop+' KF @ '+lt.toFixed(2)+'s');}if(playing&&(kind==='vo'||kind==='bgm'))startAudioAt(currentT);scheduleSave();renderTimeline();renderInsp();reqRender();}
function kfPropNav(kind,id,shId,prop,dir){const t=getKFTarget(kind,id,shId,false);if(!t)return;const ls=(t.obj.kfs||[]).filter(k=>k.prop===prop).sort((a,b)=>a.t-b.t),lt=currentT-t.start,hit=dir>0?ls.find(k=>k.t>lt+.08):ls.slice().reverse().find(k=>k.t<lt-.08);if(hit)goTo(t.start+hit.t,kind,id);}
function kfSet(kind,id,shId,idx,f,val){const t=getKFTarget(kind,id,shId,true);if(!t?.obj?.kfs?.[idx])return;pushUndo('Edit KF');t.obj.kfs[idx][f]=f==='t'?+clamp(+val||0,0,t.dur).toFixed(3):(f==='ease'?val:+(+val||0).toFixed(2));t.obj.kfs.sort((a,b)=>a.t-b.t);if(playing&&(kind==='vo'||kind==='bgm'))startAudioAt(currentT);scheduleSave();renderTimeline();reqRender();}
function kfDel(kind,id,shId,idx){const t=getKFTarget(kind,id,shId,true);if(!t?.obj?.kfs)return;pushUndo('Delete KF');t.obj.kfs.splice(idx,1);if(playing&&(kind==='vo'||kind==='bgm'))startAudioAt(currentT);scheduleSave();renderTimeline();renderInsp();reqRender();}
function copySelKFs(){if(!_selKF)return;const t=getKFTarget(_selKF.kind,_selKF.id,_selKF.shId,false);if(t?.obj?.kfs?.length){_kfClipboard=clone(t.obj.kfs);setStatus('Copied '+_kfClipboard.length+' KF(s)');}}
function pasteSelKFs(){if(!_kfClipboard?.length)return;const t=getKFTarget(sel.kind,sel.id,sel.shId,true);if(!t)return;pushUndo('Paste KFs');t.obj.kfs=clone(_kfClipboard);if(playing&&(sel.kind==='vo'||sel.kind==='bgm'))startAudioAt(currentT);scheduleSave();renderTimeline();renderInsp();reqRender();}
function drawKFCurve(ease){const cv=$('kfCurveCv');if(!cv)return;const g=cv.getContext('2d'),W=cv.width,H=cv.height;g.clearRect(0,0,W,H);g.strokeStyle='#2d303c';g.lineWidth=1;g.strokeRect(8,8,W-16,H-16);g.strokeStyle='#00cae0';g.lineWidth=2.5;g.beginPath();for(let i=0;i<=40;i++){const u=i/40,y=ccEvalEase(ease,u),px=8+u*(W-16),py=(H-10)-clamp(y,-.15,1.25)*(H-22);i?g.lineTo(px,py):g.moveTo(px,py);}g.stroke();}

/* ---- Plugins & Always-Enable ---- */
const v68IsAutoPlug=()=>lsGet(_V68_AUTO_PLUG_KEY)==='1';
function v68SetAutoPlug(on){lsSet(_V68_AUTO_PLUG_KEY,on?'1':'0');['plugAutoChkBar','plugAutoChkMod'].forEach(i=>{const e=$(i);if(e)e.checked=Boolean(on);});if(on){_v68PlugManualOff=false;if(plugCode.trim()&&!pluginTrusted){_v68PlugBusy=true;try{enablePlugin(true);}finally{_v68PlugBusy=false;}}setStatus('Plugins will auto-enable.');}else setStatus('Auto-enable plugins off.');}
function splitPluginParts(){return String(plugCode||'').split('/* === PAGETWO_PLUGIN_MERGE === */').map(x=>x.trim()).filter(Boolean);}
function mergePlugCode(ex,inc){const i=String(inc||'').trim();if(!i)return ex||'';const e=String(ex||'').trim();if(!e)return i;return e.includes(i)?e:e+PLUGIN_SEP+i;}
function updatePluginBar(){
  if(v68IsAutoPlug()&&plugCode.trim()&&!pluginTrusted&&!_v68PlugManualOff&&!_v68PlugBusy){_v68PlugBusy=true;try{enablePlugin(true);}finally{_v68PlugBusy=false;}return;}
  const bar=$('pluginBar'),parts=splitPluginParts();if(!parts.length){bar.classList.remove('on','trusted');return;}
  bar.classList.add('on');bar.classList.toggle('trusted',pluginTrusted);
  $('pluginBarMsg').textContent=pluginTrusted?`Plugins active (${Object.keys(pluginFns).join(', ')||'none'})`:`${parts.length} plugin block(s) disabled until enabled.`;
  $('togglePlugBtn').textContent=pluginTrusted?'Disable':'Enable';const c1=$('plugAutoChkBar');if(c1)c1.checked=v68IsAutoPlug();
}
function enablePlugin(on){
  if(!on){pluginTrusted=false;pluginFns={};updatePluginBar();reqRender();return;}
  const parts=splitPluginParts(),merged={},errs=[];
  const helpers={clamp,easeOut,easeInOut,easeOutQuint,spring,rrect,fitFont,wrapLines,fontCSS,drawFitted};
  parts.forEach((code,i)=>{try{const out=new Function('H',code+'\nreturn (typeof PAGETWO_PLUGIN!=="undefined"&&PAGETWO_PLUGIN)?PAGETWO_PLUGIN:{};')(helpers);if(out&&typeof out==='object')Object.assign(merged,out);}catch(er){errs.push('#'+(i+1)+': '+er.message);}});
  pluginFns=merged;pluginTrusted=Object.keys(merged).length>0||errs.length===0;updatePluginBar();refreshAll();
  setStatus(errs.length?'Plugin warn: '+errs[0]:'Plugins enabled ('+Object.keys(merged).length+' fn).');
}
function removePluginPart(idx){const parts=splitPluginParts();parts.splice(idx,1);plugCode=parts.join(PLUGIN_SEP);enablePlugin(pluginTrusted&&parts.length>0);renderPlugModal();scheduleSave();}

/* ---- Pack I/O (Preserves GitHub URLs, Zero Embedded Binaries) ---- */
function extractPackText(raw){
  const t=String(raw||'').trim();if(!t)throw new Error('File is empty.');
  if(t.startsWith('{'))return{packObj:JSON.parse(t),metaObj:null,plugin:''};
  const doc=new DOMParser().parseFromString(t,'text/html'),pEl=doc.getElementById('pagetwo-pack');if(!pEl)throw new Error('No script#pagetwo-pack found.');
  const mEl=doc.getElementById('pagetwo-meta'),plEl=doc.getElementById('pagetwo-plugin');
  return{packObj:JSON.parse(pEl.textContent),metaObj:mEl?JSON.parse(mEl.textContent):null,plugin:plEl?plEl.textContent.trim():''};
}
const safeScriptJSON=o=>JSON.stringify(o,null,2).replace(/<\/script/gi,'<\\/script').replace(/<\x21--/g,'\\u003C!--');
function buildDualHTML(){
  const cfg=typeof _v92GetEffectiveCfg==='function'?_v92GetEffectiveCfg():{owner:''};
  if(cfg.owner)state.packMeta=Object.assign({},state.packMeta||{},{gh:cfg});
  const a=state.audioCfg||{};
  if(a.voAssetId&&mediaPool[a.voAssetId]?.name)state.packMeta=Object.assign({},state.packMeta||{},{voExpectedFile:mediaPool[a.voAssetId].name});
  if(a.bgmAssetId&&mediaPool[a.bgmAssetId]?.name)state.packMeta=Object.assign({},state.packMeta||{},{bgmExpectedFile:mediaPool[a.bgmAssetId].name});
  (state.shots||[]).forEach(sh=>Object.values(sh.variants||{}).forEach(v=>{const bm=v.bg?.assetId&&mediaPool[v.bg.assetId];if(bm?.ghUrl)v.bg.url=bm.ghUrl;(v.overlays||[]).forEach(o=>{const m1=o.assetId&&mediaPool[o.assetId];if(m1?.ghUrl)o.url=m1.ghUrl;const m2=o.assetId2&&mediaPool[o.assetId2];if(m2?.ghUrl)o.url2=m2.ghUrl;});}));
  const m=state.packMeta||{},payload=clone(state);payload.srt=cuesToWordSRT(state.cues);payload.sfxTagRecipes=getSfxTagRecipes();
  const plug=plugCode.trim()?`\n<script type="text/pagetwo-plugin" id="pagetwo-plugin">\n${plugCode.replace(/<\/script/gi,'<\\/script')}\n<\/script>`:'';
  const meta=state.packMeta?`<script type="application/json" id="pagetwo-meta">\n${safeScriptJSON(state.packMeta)}\n<\/script>\n`:'';
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>${esc(state.title)} - SubaruStudio Pack</title><style>body{margin:0;padding:24px;background:#141416;color:#f0f0f0;font-family:system-ui,sans-serif}.c{max-width:820px;margin:auto;background:#1e1e22;border:1px solid #35353d;border-radius:10px;padding:16px}h1{margin:0;color:#FFD400}pre{background:#101014;padding:10px;border-radius:6px;white-space:pre-wrap}</style></head><body><div class="c"><h1>${esc(state.title)}</h1><p>${state.shots.length} shots - ${state.dur.toFixed(1)}s - Drop onto SubaruStudio v7.</p>${m.description?`<pre>${esc(m.description)}</pre>`:''}</div>\n${meta}<script type="application/json" id="pagetwo-pack">\n${safeScriptJSON(payload)}\n<\/script>${plug}</body></html>`;
}
function loadPackText(raw){
  const{packObj,metaObj,plugin}=extractPackText(raw);stopAll();_v68PlugManualOff=false;
  const next=normalizeProject(packObj,false);if(metaObj)next.packMeta=metaObj;
  undoStack=[];redoStack=[];undoLbls=[];redoLbls=[];firedSfx={};state=next;plugCode=plugin||'';pluginTrusted=false;pluginFns={};
  viewScope='full';activeShotId=state.shots[0].id;sel={kind:'shot',id:activeShotId,shId:activeShotId,extraIds:[],extraRefs:[]};currentT=0;
  const rec=state.sfxTagRecipes;if(rec&&typeof rec==='object'){Object.entries(rec).forEach(([k,r])=>{if(!SFX_LIST.includes(k))registerCustomSfxTag(k,k.replace(/_/g,' '));const cur=sfxMeta.slots?.[k];if(cur&&(r.inT>0||r.dur>0)&&normSfxKey(cur.name)===normSfxKey(r.name)){cur.inT=+r.inT||0;cur.dur=+r.dur||0;}});saveSfxMeta();}
  const matched=autoMatch(true);relinkProjectSfx(true).then(()=>{renderTimeline();renderInsp();updProjHealth();}).catch(()=>{});preloadSlotsForShots(state.shots).catch(()=>{});
  applyCanvasDims();updatePluginBar();updUndoUI();scheduleSave();$('launcherModal').classList.remove('on');refreshAll();fitTL();
  _dirtyPack=false;updDirtyDot();pushRecentProj(state);
  setStatus(`Loaded "${state.title}" (${state.shots.length} shots${matched?', '+matched+' linked':''})`);
  if(typeof ghPullMissing==='function'&&_v92GhCfg?.autoPull!==false&&_v92GetEffectiveCfg().owner)ghPullMissing(true);
}
async function loadPackFile(f){try{loadPackText(await f.text());}catch(e){setStatus('Pack err: '+e.message);alert('Load error:\n'+e.message);}}
function loadPastedPack(){const raw=($('pastePackBox')?.value||'').trim();if(!raw)return;try{loadPackText(raw);$('pastePackBox').value='';}catch(e){alert('Load error:\n'+e.message);}}
function remapShot(sh,keepId){const c=clone(sh);c.id=keepId||uid('sh');Object.values(c.variants||{}).forEach(v=>{v.overlays.forEach(o=>o.id=uid('ov'));v.vfx.forEach(x=>x.id=uid('vx'));v.sfx=[];});return c;}
async function importShotHTMLFile(file,tgtId=null){
  try{
    const{packObj,plugin}=extractPackText(await file.text()),norm=normalizeProject(packObj,false);if(!norm.shots.length)throw new Error('No shots in HTML.');
    stopAll();pushUndo('Import HTML Shot');
    if(plugin?.trim()){plugCode=mergePlugCode(plugCode,plugin);updatePluginBar();if(!pluginTrusted&&!v68IsAutoPlug()&&confirm('This HTML shot includes plugin code. Enable now?'))enablePlugin(true);}
    const sliceSfx=(src,dstStart,maxDur)=>{(norm.audioCfg?.sfxClips||[]).forEach(sx=>{if(sx.start>=src.start-.02&&sx.start<src.end-.01){const off=Math.max(0,sx.start-src.start);if(off<maxDur-.02)getGlobalSfx().push(mkGlobalSfx(Object.assign(clone(sx),{id:uid('sx'),start:+(dstStart+off).toFixed(3)})));}});getGlobalSfx().sort((a,b)=>a.start-b.start);};
    if(tgtId){
      const idx=state.shots.findIndex(s=>s.id===tgtId);if(idx===-1)throw new Error('Shot missing.');
      const old=state.shots[idx],oD=Math.max(.2,old.end-old.start),src=norm.shots[0],nD=Math.max(.2,src.end-src.start);
      const useD=Math.abs(nD-oD)>.15?(confirm(`Swap "${old.name}" (${oD.toFixed(1)}s) with "${src.name}" (${nD.toFixed(1)}s)?\nOK = Use new length & shift later.\nCancel = Keep old length.`)?nD:oD):oD;
      const rep=remapShot(src,old.id);rep.start=old.start;rep.end=+(old.start+useD).toFixed(2);const delta=+(rep.end-old.end).toFixed(2);state.shots[idx]=rep;
      state.audioCfg.sfxClips=getGlobalSfx().filter(sx=>!(sx.start>=old.start-.01&&sx.start<old.end-.02));if(Math.abs(delta)>.01)state.audioCfg.sfxClips.forEach(sx=>{if(sx.start>=old.end-.02)sx.start=+Math.max(0,sx.start+delta).toFixed(3);});
      sliceSfx(src,old.start,useD);autoPackAllTracks(state);
      if(useD!==oD&&Math.abs(delta)>.01)for(let k=idx+1;k<state.shots.length;k++){state.shots[k].start=+Math.max(0,state.shots[k].start+delta).toFixed(2);state.shots[k].end=+Math.max(state.shots[k].start+.2,state.shots[k].end+delta).toFixed(2);}
      state.dur=Math.max(state.dur,...state.shots.map(s=>s.end));activeShotId=rep.id;sel={kind:'shot',id:rep.id,shId:rep.id,extraIds:[],extraRefs:[]};currentT=rep.start+.05;
    }else{
      let cur=state.shots.length?Math.max(...state.shots.map(s=>s.end)):0,first=null;
      norm.shots.forEach(src=>{const d=Math.max(.2,src.end-src.start),ad=remapShot(src,null);ad.start=+cur.toFixed(2);ad.end=+(cur+d).toFixed(2);cur=ad.end;state.shots.push(ad);sliceSfx(src,ad.start,d);if(!first)first=ad;});
      state.dur=Math.max(state.dur,cur);if(first){activeShotId=first.id;sel={kind:'shot',id:first.id,shId:first.id,extraIds:[],extraRefs:[]};currentT=first.start+.05;}
    }
    scheduleSave();refreshAll();fitTL();setStatus('Imported HTML shot(s)!');
  }catch(e){setStatus('HTML Shot err: '+e.message);alert(e.message);}
}
function saveHTML(){const u=URL.createObjectURL(new Blob([buildDualHTML()],{type:'text/html'})),a=document.createElement('a');a.href=u;_dirtyPack=false;updDirtyDot();pushRecentProj(state);a.download=(state.outName||'subaru')+'_pack.html';a.click();setTimeout(()=>URL.revokeObjectURL(u),3000);}
async function saveDirectFile(){const html=buildDualHTML();if(typeof window.showSaveFilePicker==='function'){try{if(!_saveFileHandle)_saveFileHandle=await window.showSaveFilePicker({suggestedName:(state.outName||'subaru')+'_pack.html',types:[{description:'HTML Pack',accept:{'text/html':['.html']}}]});const wr=await _saveFileHandle.createWritable();await wr.write(html);await wr.close();_dirtyPack=false;updDirtyDot();pushRecentProj(state);await idbSaveStateNow(true);setStatus('Saved directly!');return;}catch(e){if(e?.name==='AbortError')return;}}saveHTML();}
function saveJSON(){const u=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;_dirtyPack=false;updDirtyDot();pushRecentProj(state);a.download=(state.outName||'subaru')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),3000);}

