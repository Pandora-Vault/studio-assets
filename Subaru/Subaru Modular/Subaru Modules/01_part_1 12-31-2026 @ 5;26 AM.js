'use strict';
function showErr(m){const b=document.getElementById('errBanner');if(b){b.style.display='block';b.textContent='Studio Error: '+m;}}
window.addEventListener('error',e=>showErr(e.message+' (L'+e.lineno+')'));
window.addEventListener('unhandledrejection',e=>showErr(String(e.reason?.message||e.reason)));

const lsGet=k=>{try{return localStorage.getItem(k);}catch{return null;}};
const lsSet=(k,v)=>{try{localStorage.setItem(k,v);return true;}catch{return false;}};
const lsDel=k=>{try{localStorage.removeItem(k);}catch{}};
const STORAGE_STATE='pagetwo_studio_v6_autosave',STORAGE_UI='pagetwo_studio_v6_ui',IDB_NAME='pagetwo_studio_v6_media',IDB_STORE='files';
const PLUGIN_SEP='\n/* === PAGETWO_PLUGIN_MERGE === */\n';

const FONT_MAP={
  montserrat:{label:'Montserrat',css:'Montserrat,"Segoe UI",Arial,sans-serif'},
  impact:{label:'Impact',css:'Impact,"Arial Black",sans-serif'},
  cinzel:{label:'Cinzel',css:'Cinzel,Georgia,serif'},
  playfair:{label:'Playfair',css:'"Playfair Display",Georgia,serif'},
  georgia:{label:'Georgia',css:'Georgia,serif'},
  courier:{label:'Courier',css:'"Courier Prime","Courier New",monospace'},
  system:{label:'System',css:'system-ui,-apple-system,"Segoe UI",Arial,sans-serif'}
};
const TR_DEFS=[
  ['crossfade','Crossfade','Basic'],['fade','Dip Black','Basic'],['dipWhite','Dip White','Basic'],['dipGold','Dip Gold','Basic'],['lumaFade','Luma Fade','Basic'],['cut','None (Cut)','Basic'],
  ['pageTurn','Page Turn','Page Two'],['paperTear','Paper Tear','Page Two'],['shutterBlink','Shutter Blink','Page Two'],
  ['pushL','Push Left','Slide'],['pushR','Push Right','Slide'],['pushU','Push Up','Slide'],['pushD','Push Down','Slide'],
  ['slideL','Slide Left','Slide'],['slideR','Slide Right','Slide'],['slideU','Slide Up','Slide'],['slideD','Slide Down','Slide'],
  ['zoomIn','Zoom In','Zoom'],['zoomOut','Zoom Out','Zoom'],['crossZoom','Cross Zoom','Zoom'],['spinZoom','Spin Zoom','Zoom'],['zoomBlurSpin','Blur Spin','Zoom'],['whip','Whip Zoom','Zoom'],
  ['wipeL','Wipe Left','Wipes'],['wipeR','Wipe Right','Wipes'],['wipeUp','Wipe Up','Wipes'],['wipeDown','Wipe Down','Wipes'],['wipeDiag','Diag Wipe','Wipes'],['clockWipe','Clock Wipe','Wipes'],['blindsH','H Blinds','Wipes'],['blindsV','V Blinds','Wipes'],['checker','Checker','Wipes'],
  ['irisOpen','Iris Open','Wipes'],['irisClose','Iris Close','Wipes'],['flipX','Flip Card','Wipes'],
  ['blurFade','Blur Fade','Glitch'],['rgbSplit','RGB Split','Glitch'],['glitchSlices','Glitch Slices','Glitch'],['filmBurn','Film Burn','Glitch'],['flash','Flash Cut','Glitch']
];
const TRANS_LIST=TR_DEFS.map(x=>x[0]);
let trFavs=[];try{const tf=JSON.parse(lsGet('pagetwo_studio_v6_tr_favs')||'[]');if(Array.isArray(tf))trFavs=tf;}catch{}
let trUI={cat:'All',q:''};
function trToggleFav(id){const i=trFavs.indexOf(id);if(i>=0)trFavs.splice(i,1);else trFavs.unshift(id);lsSet('pagetwo_studio_v6_tr_favs',JSON.stringify(trFavs));if(activeLibTab==='transitions')trRenderGridOnly();}
const SFX_SLOTS=[
  ['whoosh','Whoosh','Swooshes'],['whoosh_deep','Whoosh Deep','Swooshes'],['swipe','Swipe','Swooshes'],['riser','Riser','Risers'],
  ['boom','Boom','Hits'],['thud','Thud','Hits'],['stamp','Stamp','Hits'],['gavel','Gavel','Hits'],
  ['shutter','Shutter','Camera'],['paper','Paper','Foley'],['marker','Marker','Foley'],['pen','Pen','Foley'],
  ['tick','Tick','UI & Time'],['pop','Pop','UI & Time'],['click','Click','UI & Time'],['notif','Notif','UI & Time'],
  ['cash','Cash','Money'],['coin','Coin','Money'],['ding','Ding','Verdicts'],['correct','Correct','Verdicts'],
  ['wrong','Wrong','Verdicts'],['glitch','Glitch','Glitch'],['chime','Chime','Verdicts'],
  ['heartbeat','Heartbeat','Tension'],['record_scratch','Record Scratch','Swooshes']
];
const SFX_LIST=SFX_SLOTS.map(x=>x[0]);
const OV_TYPES=['image','pill','counter_pill','text','stamp','stat_card','bar_compare','highlighter','donut_card','line_card','milestones','lower_third','quote_card','arrow','circle_mark','split_compare','bullet_list','timeline_steps','redacted_card','headline_card','custom_plugin'];
const FX_DEFS=[
  ['shake','Shake','Motion','linear-gradient(135deg,#3b1d1d,#18181c)'],
  ['pendulum','Pendulum','Motion','linear-gradient(135deg,#1d3540,#141418)'],
  ['hover','Hover Float','Motion','linear-gradient(135deg,#1b2e46,#111216)'],
  ['pulse','Pulse Beat','Motion','linear-gradient(135deg,#3d2040,#131318)'],
  ['handheld','Handheld','Motion','linear-gradient(135deg,#2a3529,#131316)'],
  ['zoom_punch','Zoom Punch','Motion','linear-gradient(135deg,#472b13,#141416)'],
  ['sway','Slow Sway','Motion','linear-gradient(135deg,#1e3438,#121216)'],
  ['bounce_hit','Bounce Hit','Motion','linear-gradient(135deg,#421f2a,#141416)'],
  ['spin_drift','Spin Drift','Motion','linear-gradient(135deg,#292145,#121216)'],
  ['vignette','Vignette','Retro','radial-gradient(circle,#383840 15%,#070709 95%)'],
  ['red_vig','Red Vig','Retro','radial-gradient(circle,#261215 15%,#8a1422 95%)'],
  ['old_film','Old Film','Retro','linear-gradient(135deg,#3e3528,#1a1712)'],
  ['paper_tex','Paper Board','Retro','linear-gradient(135deg,#5a5140,#2d271e)'],
  ['vhs_track','VHS Track','Retro','linear-gradient(180deg,#1d2433,#3e2a4a,#182028)'],
  ['sepia','Sepia','Retro','linear-gradient(135deg,#5a4024,#21180e)'],
  ['bw','B&W Noir','Retro','linear-gradient(135deg,#666,#111)'],
  ['scanlines','Scanlines','Retro','repeating-linear-gradient(0deg,#25252b,#25252b 3px,#111 3px,#111 6px)'],
  ['crt_curve','CRT Frame','Retro','radial-gradient(circle,#2f3742 35%,#08080c 90%)'],
  ['flicker_8mm','8mm Flicker','Retro','linear-gradient(135deg,#4a3e2d,#181511)'],
  ['warm_grade','Warm Tone','Color','linear-gradient(135deg,#783a14,#29160a)'],
  ['cool_grade','Cool Tone','Color','linear-gradient(135deg,#124a78,#0a1929)'],
  ['light_leak','Light Leak','Light','linear-gradient(120deg,#7a3614,#c97a26,#1a1414)'],
  ['film_burn','Film Burn','Light','linear-gradient(90deg,#9c2e0c,#d68b18,#19110d)'],
  ['spotlight','Spotlight','Light','radial-gradient(circle,#686870 10%,#09090d 72%)'],
  ['soft_blur','Soft Blur','Light','linear-gradient(135deg,#3a4859,#1b2029)'],
  ['blur_snap','Blur Snap','Light','linear-gradient(135deg,#2e4a5e,#111419)'],
  ['dream_glow','Dream Glow','Light','linear-gradient(135deg,#664c7a,#26344a)'],
  ['letterbox','Letterbox','Light','linear-gradient(180deg,#000 22%,#3d3d45 23%,#3d3d45 77%,#000 78%)'],
  ['dim_bg','Dim BG','Light','linear-gradient(135deg,#232328,#0b0b0e)'],
  ['flash','Flash Hit','Glitch','linear-gradient(135deg,#b5b5b5,#222)'],
  ['chroma_split','Color Split','Glitch','linear-gradient(90deg,#6e1226,#1f1f26,#0e5c6b)'],
  ['rgb_pulse','RGB Pulse','Glitch','linear-gradient(90deg,#801528,#1a1a20,#126c7a)'],
  ['glitch_bars','Glitch Bars','Glitch','linear-gradient(180deg,#1a1a22,#0c6e7a 35%,#7a1432 65%,#141418)'],
  ['pixelate','Pixelate','Glitch','repeating-conic-gradient(#34343c 0% 25%,#1e1e26 0% 50%) 0 0/12px 12px'],
  ['speed_lines','Speed Lines','Glitch','radial-gradient(circle,#1e1e24 20%,#575766 100%)'],
  ['invert_flash','Invert Hit','Glitch','linear-gradient(135deg,#d6d6d6,#181818)'],
  ['strobe','Strobe','Glitch','linear-gradient(90deg,#8f8f96,#111,#8f8f96)'],
  ['fade_wash','Fade Wash','Color','linear-gradient(135deg,#5a5f66,#282c30)'],
  ['color_tint','Color Tint','Color','linear-gradient(135deg,#4f2a66,#1d1426)'],
  ['duotone','Duotone','Color','linear-gradient(135deg,#7a1d3a,#1b4f6e)'],
  ['snow_dust','Dust Specks','Light','radial-gradient(circle,#40444f,#12141a)'],
  ['embers','Embers','Light','linear-gradient(0deg,#6b1e0a,#1a1210)']
];
const VFX_TYPES=FX_DEFS.map(x=>x[0]);
let fxFavs=[];try{const ff=JSON.parse(lsGet('pagetwo_studio_v6_fx_favs')||'[]');if(Array.isArray(ff))fxFavs=ff;}catch{}
let fxUI={cat:'All',q:''};
function fxToggleFav(id){const i=fxFavs.indexOf(id);if(i>=0)fxFavs.splice(i,1);else fxFavs.unshift(id);lsSet('pagetwo_studio_v6_fx_favs',JSON.stringify(fxFavs));if(activeLibTab==='effects')fxRenderGridOnly();}
const pixC=document.createElement('canvas'),pixCtx=pixC.getContext('2d');
const fxRgbC=document.createElement('canvas'),fxRgbCtx=fxRgbC.getContext('2d');
const MOTION_LIST=['none','hover','pendulum','pulse','shake','drift','spin'];
const MARK_COLS=['#FFD400','#FF3B4E','#2EE66B','#38BDF8','#A855F7','#F97316'];

const fontCSS=k=>FONT_MAP[k]?FONT_MAP[k].css:(k&&k.includes(',')?k:FONT_MAP.montserrat.css);
const fontKeyFromVal=v=>{if(FONT_MAP[v])return v;const s=String(v||'').toLowerCase();return s.includes('cinzel')?'cinzel':s.includes('playfair')?'playfair':s.includes('impact')?'impact':s.includes('courier')?'courier':s.includes('georgia')?'georgia':'montserrat';};

let inspWin=null;
const $doc=()=>inspWin&&!inspWin.closed?inspWin.document:document;
const $=id=>document.getElementById(id)||(inspWin&&!inspWin.closed?inspWin.document.getElementById(id):null);
const canvas=document.getElementById('mainCanvas'),ctx=canvas.getContext('2d');
const bufA=document.createElement('canvas'),ctxA=bufA.getContext('2d');
const bufB=document.createElement('canvas'),ctxB=bufB.getContext('2d');
const grainC=document.createElement('canvas');grainC.width=256;grainC.height=256;const gctx=grainC.getContext('2d');
let grainPat=null,lastG=-1,blurCache=new Map();

const setStatus=m=>{const e=$('statusEl');if(e)e.textContent=m;};
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const easeOut=t=>1-Math.pow(1-clamp(t),3);
const easeInOut=t=>{t=clamp(t);return t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;};
const easeOutQuint=t=>1-Math.pow(1-clamp(t),5);
const spring=t=>{t=clamp(t);return(t===0||t===1)?t:1-Math.exp(-6.5*t)*Math.cos(10.5*t);};
const uid=(p='id')=>p+'_'+Math.random().toString(36).slice(2,8);
const safeId=(s,fb='id')=>String(s||fb).replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,40)||uid(fb);
const clone=o=>JSON.parse(JSON.stringify(o));
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/'/g,'&#39;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const cleanTok=w=>String(w||'').toLowerCase().replace(/^[^a-z0-9$]+|[^a-z0-9%]+$/gi,'');
const isNumTok=k=>/^\$?\d[\d.,]*[kmbx%]?$/i.test(k);
const toSec=ts=>{const m=String(ts).trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);return m?(+m[1])*3600+(+m[2])*60+(+m[3])+(+m[4])/1000:0;};
const fmtTC=s=>{s=Math.max(0,s);return String(Math.floor(s/60)).padStart(2,'0')+':'+(s%60).toFixed(2).padStart(5,'0');};
const fmtSRT=s=>{const ms=Math.max(0,Math.round(s*1000)),h=Math.floor(ms/3600000),m=Math.floor((ms%3600000)/60000),sc=Math.floor((ms%60000)/1000),r=ms%1000;return String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+':'+String(sc).padStart(2,'0')+','+String(r).padStart(3,'0');};

function parseSRT(raw){
  const out=[];
  for(const b of String(raw||'').replace(/\r/g,'').trim().split(/\n\s*\n/)){
    const ls=b.split('\n').map(l=>l.trim()).filter(Boolean),ti=ls.findIndex(l=>l.includes('-->'));
    if(ti===-1)continue;
    const[a,c]=ls[ti].split('-->'),cS=Math.max(0,toSec(a)),cE=Math.max(cS+.1,toSec(c));
    const rt=ls.slice(ti+1).join(' ').replace(/\s+/g,' ').trim();if(!rt)continue;
    const re=/<(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})>\s*([^<]+)/g;let m,words=[];
    while((m=re.exec(rt))!==null){const t0=toSec(m[1]);m[2].trim().split(/\s+/).filter(Boolean).forEach(w=>words.push({w,s:t0,e:t0+.08}));}
    if(words.length){
      for(let i=0;i<words.length;i++)words[i].e=i<words.length-1?Math.max(words[i].s+.04,words[i+1].s):Math.max(words[i].s+.04,cE);
      out.push({id:uid('sub'),start:cS,end:cE,text:rt.replace(/<\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}>/g,'').replace(/\s+/g,' ').trim(),words,disabled:false});
    }else out.push({id:uid('sub'),start:cS,end:cE,text:rt,disabled:false});
  }
  return out;
}
function parseWhisperJSON(raw){
  const d=typeof raw==='string'?JSON.parse(raw):raw,out=[];
  if(Array.isArray(d?.segments)){
    d.segments.forEach(sg=>{
      const ws=Array.isArray(sg.words)?sg.words.map(x=>({w:String(x.word??x.w??'').trim(),s:Math.max(0,+x.start??+x.s??0),e:Math.max(0,+x.end??+x.e??0)})).filter(x=>x.w):[];
      const txt=String(sg.text||'').trim()||ws.map(x=>x.w).join(' ');
      if(txt)out.push({id:uid('sub'),start:Math.max(0,+sg.start||ws[0]?.s||0),end:Math.max(.1,+sg.end||ws[ws.length-1]?.e||1),text:txt,...(ws.length?{words:ws}:{}),disabled:false});
    });
  }else if(Array.isArray(d?.words)){
    const all=d.words.map(x=>({w:String(x.word??x.w??'').trim(),s:Math.max(0,+x.start??+x.s??0),e:Math.max(0,+x.end??+x.e??0)})).filter(x=>x.w);
    for(let i=0;i<all.length;){let j=i+1;while(j<all.length&&j-i<5&&!/[.!?]$/.test(all[j-1].w))j++;const ch=all.slice(i,j);out.push({id:uid('sub'),start:ch[0].s,end:Math.max(ch[0].s+.1,ch[ch.length-1].e),text:ch.map(x=>x.w).join(' '),words:ch,disabled:false});i=j;}
  }
  return out;
}
const cuesToSRT=cues=>(cues||[]).map((c,i)=>`${i+1}\n${fmtSRT(c.start)} --> ${fmtSRT(c.end)}\n${c.text}`).join('\n\n');
const cuesToWordSRT=cues=>(cues||[]).map((c,i)=>{const body=Array.isArray(c.words)&&c.words.length?c.words.map(x=>`<${fmtSRT(x.s)}>${x.w}`).join(' '):c.text;return `${i+1}\n${fmtSRT(c.start)} --> ${fmtSRT(c.end)}\n${body}`;}).join('\n\n');

// FACTORIES
const mkBG=(o={})=>Object.assign({assetId:null,mode:'bleed',fit:'cover',fx:50,fy:45,zoom:1.04,ken:.08,panX:0,panY:0,bri:96,sat:100,con:100,blur:0,tint:'#000000',tintAmt:0,cardY:37,cardW:88,cardH:0,cardRot:0,trim:0,speed:1,vol:0,opacity:100,blend:'normal',mask:'none',feather:0,ramp:'flat',fxList:[],flipX:false,vig:36,trans:'crossfade',transDur:.28,transEase:'out',transSfx:'',transVol:85,motion:'none',mAmt:50,mSpd:1,cropT:0,cropR:0,cropB:0,cropL:0,kfs:[]},o);
const mkOv=(o={})=>Object.assign({id:safeId(o.id||uid('ov'),'ov'),type:'pill',name:'Graphic',off:0,dur:99,tOff:0,inT:0,x:50,y:50,scale:1,rot:0,opacity:100,blend:'normal',text:'TEXT',sub:'',val1:100,val2:50,label1:'A',label2:'B',prefix:'',suffix:'',dec:0,w:68,h:64,fontSize:38,font:'montserrat',color:'#FFD400',color1:'#FF3B4E',color2:'#2EE66B',bgColor:'#0e0e14',anim:'pop',visible:true,disabled:false,assetId:null,assetId2:null,mask:'none',feather:0,fxList:[],fn:'',motion:'none',mAmt:50,mSpd:1,cropT:0,cropR:0,cropB:0,cropL:0,crop2T:0,crop2R:0,crop2B:0,crop2L:0,lane:0,grp:null,kfs:[]},o);
const mkVfx=(o={})=>Object.assign({id:safeId(o.id||uid('vx'),'vx'),type:'shake',name:'FX',off:0,dur:.45,intensity:14,color:'#FFFFFF',disabled:false},o);
const mkSfx=(o={})=>Object.assign({id:safeId(o.id||uid('sx'),'sx'),source:'builtin',kind:'pop',assetId:null,name:'Pop',off:0,inT:0,dur:null,vol:.8,lane:0,disabled:false},o);
const BUILTIN_SFX_DUR={whoosh:.35,whoosh_deep:.85,swipe:.25,riser:1.2,boom:.85,thud:.4,stamp:.35,gavel:.45,shutter:.22,paper:.5,marker:.48,pen:.45,tick:.08,pop:.16,click:.12,notif:.55,cash:.75,coin:.5,ding:.55,correct:.5,wrong:.55,glitch:.25,chime:.9,heartbeat:1.0,record_scratch:.5};
function getSfxDur(sx){
  if(sx&&sx.dur>0)return Math.max(.04,+sx.dur);
  if(sx?.source==='custom'&&sx.assetId&&mediaPool[sx.assetId]?.dur)return Math.max(.06,mediaPool[sx.assetId].dur-(sx.inT||0));
  const sd=(typeof getSlotDur==='function'?getSlotDur(sx?.kind):0)||BUILTIN_SFX_DUR[sx?.kind]||.25;
  return Math.max(.05,sd-(sx.inT||0));
}
const mkAudClip=(o={})=>Object.assign({id:safeId(o.id||uid('ac'),'ac'),assetId:null,name:'Audio',start:0,inT:0,dur:5,vol:100,fadeIn:0,fadeOut:0,lane:0,disabled:false,grp:null},o);
const mkVar=(label,bgO={},ovs=[],vxs=[],sxs=[])=>({label,bg:mkBG(bgO),overlays:(ovs||[]).map(mkOv),vfx:(vxs||[]).map(mkVfx),sfx:(sxs||[]).map(mkSfx)});
function mkAudioCfg(o={}){
  const base={voAssetId:null,normOn:false,voVol:100,voOffset:0,voMute:false,voClips:[],bgmAssetId:null,bgmVol:24,bgmOffset:0,bgmFadeIn:.3,bgmFadeOut:.8,bgmMute:false,bgmClips:[],autoDuck:true,duckAmt:55,silences:[],sfxMaster:100,sfxOn:true,builtinVol:Object.fromEntries(SFX_LIST.map(k=>[k,100]))};
  const r=Object.assign(base,o||{});r.builtinVol=Object.assign({},base.builtinVol,o?.builtinVol||{});
  r.silences=Array.isArray(o?.silences)?o.silences.map(s=>({id:safeId(s.id||uid('sil'),'sil'),start:+s.start||0,end:+s.end||((+s.start||0)+.3),target:s.target||'bgm'})):[];
  r.voClips=Array.isArray(o?.voClips)?o.voClips.map(mkAudClip):[];
  r.bgmClips=Array.isArray(o?.bgmClips)?o.bgmClips.map(mkAudClip):[];
  return r;
}
const mkSubCfg=(o={})=>Object.assign({style:'pill',font:'montserrat',y:66,size:64,maxW:86,stroke:13,shadow:0,caps:false,autoNums:false,kwPop:true,accent:'#FFD400',red:'#FF3B4E',green:'#2EE66B',yellowWords:'',redWords:'',greenWords:'',rawSrt:''},o||{});

function makeBlankProject(title='Untitled Video',w=1080,h=1920,dur=30){
  return{schemaVersion:6,title,w,h,dur:Math.max(3,dur),fps:30,bps:16000000,outName:title.toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'')||'pagetwo_video',grain:6,progOn:false,syncMediaABC:true,exportPlaceholders:false,
    markers:[],tracks:{vfxCount:1,fxCount:1,sfxCount:1,voCount:1,bgmCount:1,audCount:2,locks:{},hides:{},mutes:{}},
    subCfg:mkSubCfg({y:h>w?66:82,size:h>w?64:52}),audioCfg:mkAudioCfg(),packMeta:null,
    shots:[{id:uid('sh'),name:'Shot 1',start:0,end:Math.min(dur,4),active:'A',disabled:false,grp:null,notes:'Drop media from Library or click + HTML Shot.',assetHint:'',expectedFile:'',variants:{A:mkVar('A - Clean'),B:mkVar('B - Dramatic',{sat:20,bri:72,con:118}),C:mkVar('C - Card',{mode:'card',fit:'contain'})}}],cues:[]};
}
function makeSandboxDemo(){
  const p=makeBlankProject('Sandbox Demo',1080,1920,12);
  p.subCfg.rawSrt='1\n00:00:00,000 --> 00:00:03,800\n<00:00:00,000>CapCut <00:00:00,600>flow <00:00:01,100>meets <00:00:01,700>Page <00:00:02,200>Two <00:00:02,800>v6.\n\n2\n00:00:04,000 --> 00:00:07,800\n<00:00:04,000>Click <00:00:04,600>the <00:00:05,100>bowtie <00:00:05,900>between <00:00:06,600>shots!\n\n3\n00:00:08,000 --> 00:00:11,800\n<00:00:08,000>Drag <00:00:08,600>anything <00:00:09,500>at <00:00:10,200>120 <00:00:10,800>fps.';
  p.subCfg.yellowWords='capcut,bowtie,120,v6';p.subCfg.greenWords='smooth,shots';
  p.cues=parseSRT(p.subCfg.rawSrt);
  p.shots=[
    {id:'dm1',name:'Shot 1 - Intro',start:0,end:4,active:'A',disabled:false,grp:null,notes:'Try clicking the [><] bowtie between Shot 1 and Shot 2!',assetHint:'',expectedFile:'',variants:{A:mkVar('A - Card',{bri:88},[{type:'headline_card',name:'News Card',y:30,text:'STUDIO v6 LIVE',sub:'CAPCUT FLOW + PAGE TWO',label1:'V6',label2:'2026',fontSize:44},{type:'redacted_card',name:'Reveal',off:.9,y:49,text:'SMOOTH 120FPS TIMELINE',sub:'CLICK BOWTIES FOR TRANSITIONS',fontSize:34}],[],[{kind:'shutter',name:'Snap',off:.1,vol:.7}]),B:mkVar('B - Stamp',{sat:15,bri:70},[{type:'stamp',name:'V6',off:.2,y:40,rot:-4,text:'ZERO LAG',fontSize:60,color:'#FF3B4E',anim:'stamp'}],[{type:'shake',name:'Hit',off:.2,dur:.35,intensity:14}],[{kind:'boom',name:'Boom',off:.2,vol:.8}]),C:mkVar('C - List',{},[{type:'bullet_list',name:'Features',y:40,text:'3-Panel CapCut UI|Transition Bowties|VO & BGM Cutting|Magnetic Snap',fontSize:32}],[],[{kind:'pop',name:'Pop',off:.1,vol:.75}])}},
    {id:'dm2',name:'Shot 2 - Compare',start:4,end:8,active:'A',disabled:false,grp:null,notes:'Drag overlays across shots freely!',assetHint:'',expectedFile:'',variants:{A:mkVar('A - Bars',{trans:'pushL',transSfx:'whoosh'},[{type:'bar_compare',name:'Speed',y:40,text:'TIMELINE DRAG SPEED',label1:'OLD v5',val1:18,color1:'#FF3B4E',label2:'NEW v6',val2:120,color2:'#2EE66B',suffix:' fps',dec:0,fontSize:30}],[],[{kind:'pop',name:'Pop',off:.2,vol:.7}]),B:mkVar('B - Split',{},[{type:'split_compare',name:'Split',y:40,label1:'LEFT',label2:'RIGHT',text:'VS',sub:'lr',w:92,h:440}],[],[]),C:mkVar('C - Steps',{},[{type:'timeline_steps',name:'Steps',y:40,text:'1:Drop|2:Edit|3:Export',fontSize:28}],[],[])}},
    {id:'dm3',name:'Shot 3 - Finale',start:8,end:12,active:'A',disabled:false,grp:null,notes:'Hit Space to play!',assetHint:'',expectedFile:'',variants:{A:mkVar('A - Counter',{trans:'zoomIn',transSfx:'chime'},[{type:'counter_pill',name:'Count',y:35,val1:21,suffix:' OVERLAYS',fontSize:42},{type:'pill',name:'Ready',off:.4,y:48,text:'READY TO SHIP',fontSize:34,color:'#0e0e11',bgColor:'#2EE66B',motion:'pulse',mAmt:30}],[{type:'flash',name:'Flash',off:0,dur:.2,intensity:16,color:'#FFD400'}],[{kind:'cash',name:'Cash',off:.4,vol:.75}]),B:mkVar('B - Quote',{},[{type:'quote_card',name:'Quote',y:40,text:'EVERYONE KNOWS THE HEADLINE.',sub:'PAGE TWO IS THE REAL STORY.',fontSize:32}],[],[]),C:mkVar('C - Cinzel',{},[{type:'text',name:'Mark',y:42,text:'PAGE TWO.',font:'cinzel',fontSize:72,color:'#FFD400',anim:'fade'}],[],[])}}
  ];
  return p;
}

function normalizeProject(d,keepAssets=false){
  if(!d||!Array.isArray(d.shots)||!d.shots.length)throw new Error('Pack needs a non-empty "shots" array.');
  const st=Object.assign(makeBlankProject(d.title||'Loaded Video',+d.w||1080,+d.h||1920,+d.dur||30),d);
  st.schemaVersion=6;st.w=clamp(+d.w||1080,320,3840);st.h=clamp(+d.h||1920,320,3840);
  st.markers=Array.isArray(d.markers)?d.markers.map(m=>({id:safeId(m.id||uid('mk'),'mk'),t:Math.max(0,+m.t||0),label:String(m.label||''),color:m.color||'#FFD400'})):[];
  st.tracks=Object.assign({vfxCount:1,fxCount:1,sfxCount:1,voCount:1,bgmCount:1,audCount:2,locks:{},hides:{},mutes:{}},d.tracks||{});
  st.subCfg=mkSubCfg(d.subCfg||{});st.subCfg.font=fontKeyFromVal(st.subCfg.font);
  st.audioCfg=mkAudioCfg(d.audioCfg||{});
  if(!keepAssets){st.audioCfg.voAssetId=null;st.audioCfg.bgmAssetId=null;st.audioCfg.voClips=[];st.audioCfg.bgmClips=[];}
  st.shots=d.shots.map((sh,i)=>{
    const vars={},rawV=sh.variants&&Object.keys(sh.variants).length?sh.variants:{A:mkVar('A - Clean')};
    Object.entries(rawV).forEach(([k,v])=>{
      const vk=safeId(k,'A');vars[vk]=mkVar(v.label||vk,v.bg||{},v.overlays||[],v.vfx||[],v.sfx||[]);
      if(!keepAssets)vars[vk].bg.assetId=null;
      vars[vk].overlays.forEach(o=>{if(!keepAssets){o.assetId=null;o.assetId2=null;}o.font=fontKeyFromVal(o.font);});
      vars[vk].sfx.forEach(sx=>{if(!keepAssets&&sx.source==='custom')sx.assetId=null;});
    });
    const start=Math.max(0,+sh.start||0),end=Math.max(start+.2,+sh.end||(start+3));
    return{id:safeId(sh.id||`sh${i+1}`,'sh'),name:sh.name||`Shot ${i+1}`,start,end,active:vars[sh.active]?sh.active:Object.keys(vars)[0],disabled:Boolean(sh.disabled),grp:sh.grp||null,notes:sh.notes||'',assetHint:sh.assetHint||'',expectedFile:sh.expectedFile||'',variants:vars};
  }).sort((a,b)=>a.start-b.start);
  st.dur=Math.max(Math.max(...st.shots.map(s=>s.end)),+d.dur||0);
  if(!keepAssets)autoPackAllTracks(st);
  if(Array.isArray(d.cues)&&d.cues.length){
    st.cues=d.cues.map(c=>{
      const ws=Array.isArray(c.words)&&c.words.length?c.words.map(x=>({w:String(x.w??x.word??'').trim(),s:Math.max(0,+x.s??+x.start??0),e:Math.max(0,+x.e??+x.end??0)})).filter(x=>x.w):null;
      return{id:safeId(c.id||uid('sub'),'sub'),start:Math.max(0,+c.start||0),end:Math.max((+c.start||0)+.1,+c.end||1),text:String(c.text||''),disabled:Boolean(c.disabled),grp:c.grp||null,...(ws?.length?{words:ws}:{}),...(Array.isArray(c.fxList)&&c.fxList.length?{fxList:c.fxList}:{}),...(c.inTrans?{inTrans:c.inTrans}:{}),...(c.outTrans?{outTrans:c.outTrans}:{})};
    }).sort((a,b)=>a.start-b.start);
    st.subCfg.rawSrt=d.srt||cuesToWordSRT(st.cues);
  }else if(d.srt||st.subCfg.rawSrt){st.subCfg.rawSrt=d.srt||st.subCfg.rawSrt;st.cues=parseSRT(st.subCfg.rawSrt);}else st.cues=[];
  return st;
}

// RUNTIME STATE
let state=makeBlankProject('Untitled Video',1080,1920,30),mediaPool={};
let viewScope='full',activeShotId=state.shots[0].id,sel={kind:'none',id:null,shId:null,extraIds:[]};
let currentT=0,playing=false,raf=null,loopOn=false,toolMode='select';
let mainMagnet=false,autoSnap=true,linkageOn=true,previewAxis=false;
let guideMode=0,rulersOn=false,hintsOn=true,shortsMockOn=false;
let inspectCtrlHold=false,hitBoxes=[],hoverHit=null,dragCanvas=null;
let undoStack=[],redoStack=[],saveTimer=null,firedSfx={},activeRec=null,exportCancelled=false;
let clipBoard=null,attrClipboard=null,plugCode='',pluginTrusted=false,pluginFns={};
let activeLibTab='media',activeInspTab='basic',dragDepth=0,renderPending=false,scrubRes=false;
let ui={libW:370,inspW:335,tlH:285,rowH:46,tlZoom:36,prevZoom:'fit',uiScale:1,inspScale:1,exportEngine:'webcodecs'};
try{const su=JSON.parse(lsGet(STORAGE_UI)||'null');if(su)ui=Object.assign(ui,su);}catch{}

const getShot=id=>state.shots.find(s=>s.id===id);
const getActVar=sh=>sh&&(sh.variants[sh.active]||sh.variants.A||Object.values(sh.variants)[0]);
const curShotAt=t=>state.shots.find(s=>t>=s.start&&t<s.end)||state.shots[state.shots.length-1];
const getScopeRange=()=>{if(viewScope!=='full'){const sh=getShot(viewScope);if(sh)return{s:sh.start,e:sh.end,sh};}return{s:0,e:state.dur,sh:null};};
const isLocked=k=>Boolean(state.tracks?.locks?.[k]);
const isHidden=k=>Boolean(state.tracks?.hides?.[k]);
const isMuted=k=>Boolean(state.tracks?.mutes?.[k]);
const isSolo=k=>Boolean(state.tracks?.solos?.[k]);
const anyAudioSolo=()=>Object.values(state.tracks?.solos||{}).some(Boolean);
const laneAudMuted=(fam,idx)=>{const k=fam+'_'+idx;if(isMuted(fam)||isMuted(k))return true;if(anyAudioSolo())return !(isSolo(k)||isSolo(fam));return false;};
const saveUI=()=>lsSet(STORAGE_UI,JSON.stringify(ui));
let _saveWarned=false;
function scheduleSave(){clearTimeout(saveTimer);saveTimer=setTimeout(()=>{const ok=lsSet(STORAGE_STATE,JSON.stringify({savedAt:Date.now(),state,pluginCode:plugCode}));const d=$('saveDot');if(d){d.textContent=ok?'Saved':'FULL! Save HTML';d.style.color=ok?'#7ef7a8':'#ff6b7a';}if(!ok&&!_saveWarned){_saveWarned=true;setStatus('Browser storage FULL - save edited .html pack!');}if(ok)_saveWarned=false;},450);}
function flushSave(){if(saveTimer){clearTimeout(saveTimer);saveTimer=null;const ok=lsSet(STORAGE_STATE,JSON.stringify({savedAt:Date.now(),state,pluginCode:plugCode}));const d=$('saveDot');if(d){d.textContent=ok?'Saved':'FULL! Save HTML';d.style.color=ok?'#7ef7a8':'#ff6b7a';}}}
let _dragUndoArm=false;
let undoLbls=[],redoLbls=[];
function pushUndo(lbl){undoStack.push(clone(state));undoLbls.push(lbl||'Edit');if(undoStack.length>100){undoStack.shift();undoLbls.shift();}_dirtyPack=true;updDirtyDot();redoStack=[];redoLbls=[];updUndoUI();scheduleSave();}
function armSliderUndo(){_dragUndoArm=true;}
function fireSliderUndo(){if(_dragUndoArm){pushUndo();_dragUndoArm=false;}}
function undo(){if(!undoStack.length)return;const lb=undoLbls.pop()||'Edit';redoStack.push(clone(state));redoLbls.push(lb);state=undoStack.pop();fixSel();updUndoUI();scheduleSave();refreshAll();setStatus('Undid: '+lb);}
function redo(){if(!redoStack.length)return;const lb=redoLbls.pop()||'Edit';undoStack.push(clone(state));undoLbls.push(lb);state=redoStack.pop();fixSel();updUndoUI();scheduleSave();refreshAll();setStatus('Redid: '+lb);}
function updUndoUI(){const u=$('tlUndoBtn'),r=$('tlRedoBtn');if(u){u.disabled=!undoStack.length;u.title=undoLbls.length?'Undo: '+undoLbls[undoLbls.length-1]+' (Ctrl+Z)':'Undo (Ctrl+Z)';}if(r){r.disabled=!redoStack.length;r.title=redoLbls.length?'Redo: '+redoLbls[redoLbls.length-1]+' (Ctrl+Y)':'Redo (Ctrl+Y)';}}
function fixSel(){if(viewScope!=='full'&&!getShot(viewScope))viewScope='full';if(!getShot(activeShotId)&&state.shots.length)activeShotId=state.shots[0].id;if(sel.kind==='shot'&&!getShot(sel.id))sel={kind:'none',id:null,shId:null,extraIds:[]};}

// INDEXEDDB MEDIA PERSISTENCE
function openMediaDB(){return new Promise((res,rej)=>{if(!window.indexedDB){rej(new Error('no idb'));return;}const rq=indexedDB.open(IDB_NAME,1);rq.onupgradeneeded=()=>{if(!rq.result.objectStoreNames.contains(IDB_STORE))rq.result.createObjectStore(IDB_STORE,{keyPath:'id'});};rq.onsuccess=()=>res(rq.result);rq.onerror=()=>rej(rq.error);});}
async function idbPut(rec){try{const db=await openMediaDB(),tx=db.transaction(IDB_STORE,'readwrite');tx.objectStore(IDB_STORE).put(rec);tx.oncomplete=()=>db.close();}catch{}}
async function idbDel(id){try{const db=await openMediaDB(),tx=db.transaction(IDB_STORE,'readwrite');tx.objectStore(IDB_STORE).delete(id);tx.oncomplete=()=>db.close();}catch{}}
async function idbClear(){try{const db=await openMediaDB(),tx=db.transaction(IDB_STORE,'readwrite');tx.objectStore(IDB_STORE).clear();tx.oncomplete=()=>db.close();}catch{}}
async function restoreIDB(){
  let recs=[];try{const db=await openMediaDB();recs=await new Promise(res=>{const tx=db.transaction(IDB_STORE,'readonly'),rq=tx.objectStore(IDB_STORE).getAll();rq.onsuccess=()=>res(rq.result||[]);rq.onerror=()=>res([]);tx.oncomplete=()=>db.close();});}catch{return 0;}
  let n=0;
  for(const r of recs){
    if(!r?.id||!r?.blob||mediaPool[r.id]){n++;continue;}
    const url=URL.createObjectURL(r.blob);
    try{
      if(r.kind==='image'){const im=new Image();await new Promise(ok=>{const t=setTimeout(ok,3000);im.onload=im.onerror=()=>{clearTimeout(t);ok();};im.src=url;});mediaPool[r.id]={id:r.id,name:r.name,kind:'image',url,el:im,dur:r.dur||4,blob:r.blob};if(typeof mkImgProxy==='function')mkImgProxy(mediaPool[r.id]);n++;}
      else if(r.kind==='video'){const v=document.createElement('video');v.src=url;v.playsInline=true;v.preload='auto';v.muted=true;await new Promise(ok=>{const t=setTimeout(ok,4000);v.onloadedmetadata=v.onerror=()=>{clearTimeout(t);ok();};});v.currentTime=.01;mediaPool[r.id]={id:r.id,name:r.name,kind:'video',url,el:v,dur:r.dur||v.duration||5,blob:r.blob};n++;}
      else if(r.kind==='audio'){ensureAC();let buf=null,dur=r.dur||0,peaks=Array.isArray(r.peaks)?r.peaks:[];try{buf=await ac.decodeAudioData(await r.blob.arrayBuffer());dur=buf.duration;if(!peaks.length)peaks=computePeaks(buf);}catch{}mediaPool[r.id]={id:r.id,name:r.name,kind:'audio',url,buf,dur,peaks,blob:r.blob};n++;}
    }catch{}
  }
  return n;
}
function pruneRefs(){
  const ok=id=>id&&mediaPool[id]?id:null;
  state.audioCfg.voAssetId=ok(state.audioCfg.voAssetId);state.audioCfg.bgmAssetId=ok(state.audioCfg.bgmAssetId);
  state.audioCfg.voClips=state.audioCfg.voClips.filter(c=>mediaPool[c.assetId]);
  state.audioCfg.bgmClips=state.audioCfg.bgmClips.filter(c=>mediaPool[c.assetId]);
  state.shots.forEach(s=>Object.values(s.variants).forEach(v=>{v.bg.assetId=ok(v.bg.assetId);v.overlays.forEach(o=>{o.assetId=ok(o.assetId);o.assetId2=ok(o.assetId2);});v.sfx.forEach(sx=>{if(sx.source==='custom'&&!mediaPool[sx.assetId])sx.assetId=null;});}));
}

// KEYFRAMES, MOTION, CANVAS HELPERS & BLUR CACHE
function evalKF(base,kfs,prop,lt){
  if(!Array.isArray(kfs)||!kfs.length)return base;
  const ls=kfs.filter(k=>k.prop===prop).sort((a,b)=>a.t-b.t);if(!ls.length)return base;
  if(lt<=ls[0].t)return ls[0].v;if(lt>=ls[ls.length-1].t)return ls[ls.length-1].v;
  for(let i=0;i<ls.length-1;i++){const a=ls[i],b=ls[i+1];if(lt>=a.t&&lt<=b.t){const _kr=(lt-a.t)/Math.max(.001,b.t-a.t),u=typeof ccEvalEase==='function'?ccEvalEase(a.ease||'smooth',_kr):(a.ease==='lin'?clamp(_kr):a.ease==='pop'?spring(_kr):easeInOut(_kr));return a.v+(b.v-a.v)*u;}}
  return base;
}
function calcMotion(kind,amt,spd,lt,S){
  const k=(amt??50)/50,w=lt*(spd||1)*2.4;
  if(kind==='hover')return{dx:0,dy:Math.sin(w)*16*k*S,ds:1,drot:0};
  if(kind==='pendulum')return{dx:0,dy:0,ds:1,drot:Math.sin(w*.9)*7*k};
  if(kind==='pulse')return{dx:0,dy:0,ds:1+Math.sin(w*1.4)*.06*k,drot:0};
  if(kind==='shake')return{dx:Math.sin(lt*37*(spd||1))*7*k*S,dy:Math.cos(lt*43*(spd||1))*7*k*S,ds:1,drot:Math.sin(lt*29)*1.2*k};
  if(kind==='drift')return{dx:Math.sin(w*.5)*24*k*S,dy:Math.cos(w*.35)*10*k*S,ds:1,drot:0};
  if(kind==='spin')return{dx:0,dy:0,ds:1,drot:lt*45*(spd||1)*k};
  return{dx:0,dy:0,ds:1,drot:0};
}
function getGrain(amt){if(amt!==lastG){lastG=amt;const d=gctx.createImageData(256,256);for(let i=0;i<d.data.length;i+=4){const v=Math.random()*255;d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=amt;}gctx.putImageData(d,0,0);grainPat=ctx.createPattern(grainC,'repeat');}return grainPat;}
function rrect(c2,x,y,w,h,r){r=Math.max(0,Math.min(r,w/2,h/2));c2.beginPath();c2.moveTo(x+r,y);c2.arcTo(x+w,y,x+w,y+h,r);c2.arcTo(x+w,y+h,x,y+h,r);c2.arcTo(x,y+h,x,y,r);c2.arcTo(x,y,x+w,y,r);c2.closePath();}
function fitFont(c2,text,maxW,base,minS,weight,fam){let fs=base;while(fs>minS){c2.font=`${weight} ${Math.round(fs)}px ${fam}`;if(c2.measureText(text).width<=maxW)break;fs-=2;}c2.font=`${weight} ${Math.round(fs)}px ${fam}`;return fs;}
function wrapLines(c2,text,maxW){const ws=String(text||'').split(/\s+/).filter(Boolean),ls=[];let cur='';for(const w of ws){const t=cur?cur+' '+w:w;if(cur&&c2.measureText(t).width>maxW){ls.push(cur);cur=w;}else cur=t;}if(cur)ls.push(cur);return ls.length?ls:[''];}
function drawFitted(c2,el,bx,by,bw,bh,zoom,fx,fy,fit,flipX,crop=null){
  const fW=el.videoWidth||el.naturalWidth||0,fH=el.videoHeight||el.naturalHeight||0;if(!fW||!fH)return;
  let sx=0,sy=0,nw=fW,nh=fH;
  if(crop&&(crop.t||crop.r||crop.b||crop.l)){
    const cl=clamp((crop.l||0)/100,0,.92),cr=clamp((crop.r||0)/100,0,Math.max(0,.96-cl));
    const ct=clamp((crop.t||0)/100,0,.92),cb=clamp((crop.b||0)/100,0,Math.max(0,.96-ct));
    sx=fW*cl;sy=fH*ct;nw=Math.max(1,fW*(1-cl-cr));nh=Math.max(1,fH*(1-ct-cb));
  }
  const ir=nw/nh,br=bw/bh;let dw,dh;
  if(fit==='contain'){if(ir>br){dw=bw*zoom;dh=dw/ir;}else{dh=bh*zoom;dw=dh*ir;}}else{if(ir>br){dh=bh*zoom;dw=dh*ir;}else{dw=bw*zoom;dh=dw/ir;}}
  const dx=fit==='contain'?bx+(bw-dw)/2:bx-(dw-bw)*fx,dy=fit==='contain'?by+(bh-dh)/2:by-(dh-bh)*fy;
  if(flipX){c2.save();c2.translate(bx+bw/2,0);c2.scale(-1,1);c2.drawImage(el,sx,sy,nw,nh,-(dx-bx-bw/2)-dw,dy,dw,dh);c2.restore();}else c2.drawImage(el,sx,sy,nw,nh,dx,dy,dw,dh);
}
function getBlurredCardBG(asset,el,bri){
  if(!asset||asset.kind==='video')return null;
  const key=asset.id+'_'+Math.round(bri||100);
  if(blurCache.has(key))return blurCache.get(key);
  const bc=document.createElement('canvas');bc.width=180;bc.height=320;const gx=bc.getContext('2d');
  if(typeof gx.filter==='string')gx.filter=`blur(14px) brightness(${.42*((bri??100)/100)})`;
  drawFitted(gx,el,0,0,180,320,1.22,.5,.5,'cover',false);
  if(blurCache.size>40)blurCache.clear();
  blurCache.set(key,bc);return bc;
}

// PLUGINS & PACK I/O
const pluginHelpers={clamp,easeOut,easeInOut,easeOutQuint,spring,rrect,fitFont,wrapLines,fontCSS,drawFitted};
function splitPluginParts(){return String(plugCode||'').split('/* === PAGETWO_PLUGIN_MERGE === */').map(x=>x.trim()).filter(Boolean);}
function mergePlugCode(ex,inc){const i=String(inc||'').trim();if(!i)return ex||'';const e=String(ex||'').trim();if(!e)return i;if(e.includes(i))return e;return e+PLUGIN_SEP+i;}
function updatePluginBar(){
  const bar=$('pluginBar'),parts=splitPluginParts();
  if(!parts.length){bar.classList.remove('on','trusted');return;}
  bar.classList.add('on');bar.classList.toggle('trusted',pluginTrusted);
  $('pluginBarMsg').textContent=pluginTrusted?`Plugins active (${Object.keys(pluginFns).join(', ')||'none'})`:`${parts.length} custom plugin block(s) disabled until enabled.`;
  $('togglePlugBtn').textContent=pluginTrusted?'Disable':'Enable';
}
function enablePlugin(on){
  if(!on){pluginTrusted=false;pluginFns={};updatePluginBar();reqRender();return;}
  const parts=splitPluginParts(),merged={},errs=[];
  parts.forEach((code,i)=>{try{const out=new Function('H',code+'\nreturn (typeof PAGETWO_PLUGIN!=="undefined"&&PAGETWO_PLUGIN)?PAGETWO_PLUGIN:{};')(pluginHelpers);if(out&&typeof out==='object')Object.assign(merged,out);}catch(er){errs.push('#'+(i+1)+': '+er.message);}});
  pluginFns=merged;pluginTrusted=Object.keys(merged).length>0||errs.length===0;
  updatePluginBar();refreshAll();setStatus(errs.length?'Plugin warn: '+errs[0]:'Plugins enabled ('+Object.keys(merged).length+' fn).');
}
function removePluginPart(idx){const parts=splitPluginParts();parts.splice(idx,1);plugCode=parts.join(PLUGIN_SEP);enablePlugin(pluginTrusted&&parts.length>0);renderPlugModal();scheduleSave();}
function extractPackText(raw){
  const t=String(raw||'').trim();if(!t)throw new Error('File is empty.');
  if(t.startsWith('{'))return{packObj:JSON.parse(t),metaObj:null,plugin:''};
  const doc=new DOMParser().parseFromString(t,'text/html'),pEl=doc.getElementById('pagetwo-pack');
  if(!pEl)throw new Error('No script#pagetwo-pack found.');
  const mEl=doc.getElementById('pagetwo-meta'),plEl=doc.getElementById('pagetwo-plugin');
  return{packObj:JSON.parse(pEl.textContent),metaObj:mEl?JSON.parse(mEl.textContent):null,plugin:plEl?plEl.textContent.trim():''};
}
const safeScriptJSON=o=>JSON.stringify(o,null,2).replace(/<\/script/gi,'<\\/script').replace(/<\x21--/g,'\\u003C!--');
function buildDualHTML(){
  const m=state.packMeta||{},payload=clone(state);payload.srt=cuesToWordSRT(state.cues);if(typeof getSfxTagRecipes==='function')payload.sfxTagRecipes=getSfxTagRecipes();
  const plug=plugCode.trim()?`\n<script type="text/pagetwo-plugin" id="pagetwo-plugin">\n${plugCode.replace(/<\/script/gi,'<\\/script')}\n<\/script>`:'';
  const meta=state.packMeta?`<script type="application/json" id="pagetwo-meta">\n${safeScriptJSON(state.packMeta)}\n<\/script>\n`:'';
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>${esc(state.title)} - Page Two Pack</title><style>body{margin:0;padding:24px;background:#141416;color:#f0f0f0;font-family:system-ui,sans-serif}.c{max-width:820px;margin:auto;background:#1e1e22;border:1px solid #35353d;border-radius:10px;padding:16px}h1{margin:0;color:#FFD400}pre{background:#101014;padding:10px;border-radius:6px;white-space:pre-wrap}</style></head><body><div class="c"><h1>${esc(state.title)}</h1><p>${state.shots.length} shots - ${state.dur.toFixed(1)}s - Drop onto Director Studio v6.</p>${m.description?`<pre>${esc(m.description)}</pre>`:''}</div>\n${meta}<script type="application/json" id="pagetwo-pack">\n${safeScriptJSON(payload)}\n<\/script>${plug}</body></html>`;
}
function loadPackText(raw){
  const{packObj,metaObj,plugin}=extractPackText(raw);stopAll();
  const next=normalizeProject(packObj,false);if(metaObj)next.packMeta=metaObj;
  undoStack=[];redoStack=[];firedSfx={};state=next;plugCode=plugin||'';pluginTrusted=false;pluginFns={};
  viewScope='full';activeShotId=state.shots[0].id;sel={kind:'shot',id:activeShotId,shId:activeShotId,extraIds:[]};currentT=0;
  const matched=autoMatch(true);if(typeof relinkProjectSfx==='function')relinkProjectSfx(true).then(r=>{if(r)renderTimeline();}).catch(()=>{});if(typeof preloadSlotsForShots==='function')preloadSlotsForShots(state.shots).catch(()=>{});applyCanvasDims();updatePluginBar();updUndoUI();scheduleSave();
  $('launcherModal').classList.remove('on');refreshAll();fitTL();
  _dirtyPack=false;updDirtyDot();pushRecentProj(state);setStatus(`Loaded "${state.title}" (${state.shots.length} shots${matched?', '+matched+' linked':''})`);
}
async function loadPackFile(f){try{loadPackText(await f.text());}catch(e){setStatus('Pack err: '+e.message);alert('Load error:\n'+e.message);}}
function remapShot(sh,keepId){const c=clone(sh);c.id=keepId||uid('sh');Object.values(c.variants||{}).forEach(v=>{v.overlays.forEach(o=>o.id=uid('ov'));v.vfx.forEach(x=>x.id=uid('vx'));v.sfx.forEach(s=>s.id=uid('sx'));});return c;}
async function importShotHTMLFile(file,tgtId=null){
  try{
    const{packObj,plugin}=extractPackText(await file.text()),norm=normalizeProject(packObj,false);
    if(!norm.shots.length)throw new Error('No shots in HTML.');
    stopAll();pushUndo();
    if(plugin?.trim()){plugCode=mergePlugCode(plugCode,plugin);updatePluginBar();if(!pluginTrusted&&!v68IsAutoPlug()&&confirm('This HTML shot includes custom plugin code.\n\nEnable now?'))enablePlugin(true);}
    if(tgtId){
      const idx=state.shots.findIndex(s=>s.id===tgtId);if(idx===-1)throw new Error('Shot missing.');
      const old=state.shots[idx],oD=Math.max(.2,old.end-old.start),src=norm.shots[0],nD=Math.max(.2,src.end-src.start);
      const useD=Math.abs(nD-oD)>.15?(confirm(`Swap "${old.name}" (${oD.toFixed(1)}s) with "${src.name}" (${nD.toFixed(1)}s)?\nOK = Use new length & shift later shots.\nCancel = Keep old slot length.`)?nD:oD):oD;
      const rep=remapShot(src,old.id);rep.start=old.start;rep.end=+(old.start+useD).toFixed(2);
      const delta=+(rep.end-old.end).toFixed(2);state.shots[idx]=rep;_v88ImportSfxSwap(old,src,useD,delta,norm);
      if(useD!==oD&&Math.abs(delta)>.01)for(let k=idx+1;k<state.shots.length;k++){state.shots[k].start=+Math.max(0,state.shots[k].start+delta).toFixed(2);state.shots[k].end=+Math.max(state.shots[k].start+.2,state.shots[k].end+delta).toFixed(2);}
      state.dur=Math.max(state.dur,...state.shots.map(s=>s.end));activeShotId=rep.id;sel={kind:'shot',id:rep.id,shId:rep.id,extraIds:[]};currentT=rep.start+.05;
      setStatus('Swapped shot: '+rep.name);
    }else{
      let cur=state.shots.length?Math.max(...state.shots.map(s=>s.end)):0,first=null;
      norm.shots.forEach(src=>{const d=Math.max(.2,src.end-src.start),ad=remapShot(src,null);ad.start=+cur.toFixed(2);ad.end=+(cur+d).toFixed(2);cur=ad.end;state.shots.push(ad);_v88ImportSfxSlice(norm,src,ad.start,d);if(!first)first=ad;});
      state.dur=Math.max(state.dur,cur);if(first){activeShotId=first.id;sel={kind:'shot',id:first.id,shId:first.id,extraIds:[]};currentT=first.start+.05;}
      setStatus('Added '+norm.shots.length+' HTML shot(s).');
    }
    scheduleSave();refreshAll();fitTL();
  }catch(e){setStatus('HTML Shot err: '+e.message);alert(e.message);}
}

// AUDIO ENGINE (Multi-Clip VO & BGM + Fades + Silence Cuts VO|BGM|Both + Offline 48kHz)
let ac=null,dest=null,voGain=null,bgmGain=null,sfxGain=null,voAna=null,bgmAna=null,sfxAna=null,vuB1=null,vuB2=null,vuB3=null,analyser=null,vuBuf=null,activeNodes=[],_prevSrc=null,_prevId=null;
function ensureAC(){try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;if(!ac){ac=new AC();voGain=ac.createGain();bgmGain=ac.createGain();sfxGain=ac.createGain();analyser=ac.createAnalyser();analyser.fftSize=256;vuBuf=new Uint8Array(analyser.frequencyBinCount);window._lim=ac.createDynamicsCompressor();_lim.knee.value=6;_lim.attack.value=.003;_lim.release.value=.12;voAna=ac.createAnalyser();voAna.fftSize=128;vuB1=new Uint8Array(voAna.frequencyBinCount);
bgmAna=ac.createAnalyser();bgmAna.fftSize=128;vuB2=new Uint8Array(bgmAna.frequencyBinCount);
sfxAna=ac.createAnalyser();sfxAna.fftSize=128;vuB3=new Uint8Array(sfxAna.frequencyBinCount);
voGain.connect(voAna);voAna.connect(_lim);bgmGain.connect(bgmAna);bgmAna.connect(_lim);sfxGain.connect(sfxAna);sfxAna.connect(_lim);_lim.connect(analyser);analyser.connect(ac.destination);syncLimiter();}if(ac.state==='suspended')ac.resume();applyGains(currentT);return ac;}catch{return null;}}
function attachExportAudio(){ensureAC();if(!ac||!analyser)return null;detachExportAudio();dest=ac.createMediaStreamDestination();analyser.connect(dest);return dest;}
function detachExportAudio(){if(dest&&analyser){try{analyser.disconnect(dest);}catch{}}dest=null;}
function getVoClips(){const a=state.audioCfg;if(a.voClips?.length)return a.voClips;if(a.voAssetId&&mediaPool[a.voAssetId]){const m=mediaPool[a.voAssetId];return[{id:'vo_main',assetId:m.id,name:m.name,start:a.voOffset||0,inT:0,dur:m.dur||state.dur,vol:100,fadeIn:0,fadeOut:0,lane:0,disabled:false}];}return[];}
function getBgmClips(){const a=state.audioCfg;if(a.bgmClips?.length)return a.bgmClips;if(a.bgmAssetId&&mediaPool[a.bgmAssetId]){const m=mediaPool[a.bgmAssetId];return[{id:'bgm_main',assetId:m.id,name:m.name,start:0,inT:a.bgmOffset||0,dur:state.dur,vol:100,fadeIn:a.bgmFadeIn||0,fadeOut:a.bgmFadeOut||0,lane:0,disabled:false}];}return[];}
function materializeVoClips(){const a=state.audioCfg;if(!a.voClips?.length&&a.voAssetId&&mediaPool[a.voAssetId]){const m=mediaPool[a.voAssetId];a.voClips=[mkAudClip({id:'vo_main',assetId:m.id,name:m.name,start:a.voOffset||0,inT:0,dur:m.dur||state.dur})];}}
function materializeBgmClips(){const a=state.audioCfg;if(!a.bgmClips?.length&&a.bgmAssetId&&mediaPool[a.bgmAssetId]){const m=mediaPool[a.bgmAssetId];a.bgmClips=[mkAudClip({id:'bgm_main',assetId:m.id,name:m.name,start:0,inT:a.bgmOffset||0,dur:state.dur,fadeIn:a.bgmFadeIn||0,fadeOut:a.bgmFadeOut||0})];}}
function applyGains(t){
  if(!ac||!voGain)return;const a=state.audioCfg;
  const silB=(a.silences||[]).some(s=>(s.target==='bgm'||s.target==='both'||!s.target)&&t>=s.start&&t<=s.end);
  const silV=(a.silences||[]).some(s=>(s.target==='vo'||s.target==='both')&&t>=s.start&&t<=s.end);
  voGain.gain.value=(a.voMute||isMuted('vo')||silV)?0:a.voVol/100;
  sfxGain.gain.value=(!a.sfxOn||isMuted('sfx'))?0:a.sfxMaster/100;
  let bv=(a.bgmMute||isMuted('bgm')||silB)?0:a.bgmVol/100;
  if(a.autoDuck&&state.cues.some(c=>!c.disabled&&t>=c.start&&t<=c.end))bv*=(1-(a.duckAmt||0)/100*.65);
  try{const _gt=ac.currentTime;bgmGain.gain.cancelScheduledValues(_gt);bgmGain.gain.setTargetAtTime(bv,_gt,.035);}catch{bgmGain.gain.value=bv;}
}
function stopAudPreview(){if(_prevSrc){const o=_prevSrc;_prevSrc=null;try{o.stop();}catch{}}_prevId=null;}
function toggleAudPreview(aid){
  if(_prevId===aid){stopAudPreview();renderLib();return;}
  stopAudPreview();const m=aid&&mediaPool[aid];if(!m?.buf){setStatus('Audio not decoded.');return;}
  ensureAC();const s=ac.createBufferSource();s.buffer=m.buf;s.connect(ac.destination);
  s.onended=()=>{if(_prevSrc===s){_prevSrc=null;_prevId=null;renderLib();}};
  _prevSrc=s;_prevId=aid;s.start(0);renderLib();
}
let activeGainRefs=[];
function stopAudio(){stopAudPreview();activeNodes.forEach(n=>{try{n.stop();}catch{}});activeNodes=[];activeGainRefs=[];Object.values(mediaPool).forEach(m=>{if(m.kind==='video'&&m.el)m.el.pause();});['vuVO','vuBGM','vuSFX'].forEach(i=>{const e=$(i);if(e)e.style.width='0%';});}
function scheduleClipOnCtx(cCtx,dst,clip,m,baseT,isLoop){
  if(!m?.buf||clip.disabled)return null;
  const cS=clip.start,cE=clip.start+clip.dur;if(baseT>=cE)return null;
  const delay=Math.max(0,cS-baseT),off=clip.inT+Math.max(0,baseT-cS),playD=cE-Math.max(baseT,cS);
  const s=cCtx.createBufferSource();s.buffer=m.buf;s.loop=isLoop;if(cCtx===ac&&_curPlayRate&&_curPlayRate!==1)s.playbackRate.value=_curPlayRate;
  const g=cCtx.createGain(),gv=((clip.vol??100)/100)*(typeof getNormGain==='function'?getNormGain(m.buf,isLoop?'bgm':'vo'):1);const t0=cCtx.currentTime+delay;
  g.gain.setValueAtTime(clip.fadeIn>0&&baseT<=cS?0.001:gv,t0);
  if(clip.fadeIn>0&&baseT<=cS)g.gain.linearRampToValueAtTime(gv,t0+Math.min(clip.fadeIn,playD));
  if(clip.fadeOut>0){const fs=Math.max(t0,cCtx.currentTime+Math.max(0,cE-clip.fadeOut-baseT));g.gain.setValueAtTime(gv,fs);g.gain.linearRampToValueAtTime(0.001,t0+playD);}
  s.connect(g);g.connect(dst);
  s.start(t0,isLoop?(off%m.buf.duration):Math.max(0,Math.min(m.buf.duration-.01,off)),isLoop?playD:Math.max(.01,Math.min(playD,m.buf.duration-off)));
  return s;
}
function startAudioAt(t){
  ensureAC();if(!ac)return;stopAudio();
  getVoClips().forEach(c=>{if(laneAudMuted('vo',c.lane||0))return;const n=scheduleClipOnCtx(ac,voGain,c,mediaPool[c.assetId],t,false);if(n)activeNodes.push(n);});
  getBgmClips().forEach(c=>{if(laneAudMuted('bgm',c.lane||0))return;const n=scheduleClipOnCtx(ac,bgmGain,c,mediaPool[c.assetId],t,true);if(n)activeNodes.push(n);});
  applyGains(t);
}
/* schedSFX removed */
function playBufOnCtx(cCtx,dst,buf,t0,inT,dur,vol,fadeIn=0,fadeOut=0){
  if(!buf||inT>=buf.duration-.015)return null;
  const s=cCtx.createBufferSource();s.buffer=buf;
  const g=cCtx.createGain(),v=Math.max(.0001,vol);
  const avail=Math.max(.02,buf.duration-inT);
  const playD=dur>0?Math.max(.02,Math.min(dur,avail)):avail;
  const fi=Math.min(Math.max(0,+fadeIn||0),playD*.9);
  const fo=Math.min(Math.max(0,+fadeOut||0),playD*.95);
  if(fi>.005){g.gain.setValueAtTime(.0001,t0);g.gain.linearRampToValueAtTime(v,t0+fi);}
  else g.gain.setValueAtTime(v,t0);
  if(fo>.005){g.gain.setValueAtTime(v,t0+Math.max(fi,playD-fo));g.gain.linearRampToValueAtTime(.0001,t0+playD);}
  else if(playD<avail-.02&&playD>.03){g.gain.setValueAtTime(v,t0+playD-.012);g.gain.linearRampToValueAtTime(.0001,t0+playD);}
  s.connect(g);g.connect(dst);s.start(t0,Math.max(0,inT),playD);return s;
}
function playBuiltinSFX(k,m=1,inT=0,dur=null,fadeIn=0,fadeOut=0){
  if(!state.audioCfg.sfxOn||isMuted('sfx'))return;
  ensureAC();if(!ac)return;
  const v=((state.audioCfg.builtinVol[k]??75)/100)*m;if(v<=.001)return;
  const sl=typeof getSlotTrim==='function'?getSlotTrim(k):{inT:0,dur:0};
  const sIn=Math.max(0,(sl.inT||0)+(inT||0));
  const sDur=dur>0?Math.min(dur,sl.dur>0?sl.dur:dur):(sl.dur>0?sl.dur:0);
  const rb=typeof getSlotBufSync==='function'?getSlotBufSync(k):null;
  if(rb){const n=playBufOnCtx(ac,sfxGain,rb,ac.currentTime,sIn,sDur,v*(typeof getNormGain==='function'?getNormGain(rb,'sfx'):1),fadeIn,fadeOut);if(n)activeNodes.push(n);return;}
  if(typeof hasSlotEntry==='function'&&hasSlotEntry(k)){
    decodeSlotBuf(k).then(b=>{if(b&&ac&&state.audioCfg.sfxOn&&!isMuted('sfx'))playBufOnCtx(ac,sfxGain,b,ac.currentTime,sIn,sDur,v*(typeof getNormGain==='function'?getNormGain(b,'sfx'):1),fadeIn,fadeOut);});
  }
}
function playSFXItem(sx){
  if(!sx||sx.disabled||!state.audioCfg.sfxOn||laneAudMuted('sfx',sx.lane||0))return;
  ensureAC();if(!ac)return;
  const inT=Math.max(0,sx.inT||0),d=sx.dur>0?+sx.dur:0,fi=sx.fadeIn||0,fo=sx.fadeOut||0;
  if(sx.source==='builtin'){playBuiltinSFX(sx.kind||'pop',sx.vol??1,inT,d,fi,fo);}
  else if(sx.assetId&&mediaPool[sx.assetId]?.buf){
    const n=playBufOnCtx(ac,sfxGain,mediaPool[sx.assetId].buf,ac.currentTime,inT,d,(sx.vol??1)*(typeof getNormGain==='function'?getNormGain(mediaPool[sx.assetId].buf,'sfx'):1),fi,fo);
    if(n)activeNodes.push(n);
  }
}
function computePeaks(buf,bins=600){if(!buf)return[];const d=buf.getChannelData(0),st=Math.max(1,Math.floor(d.length/bins)),out=[];for(let i=0;i<bins;i++){let mx=0,s0=i*st;for(let j=0;j<st&&s0+j<d.length;j+=Math.max(1,Math.floor(st/48)))mx=Math.max(mx,Math.abs(d[s0+j]));out.push(mx);}return out;}
async function autoTrimVoSilence(){
  const clips=getVoClips();if(!clips.length){setStatus('No VO loaded.');return;}
  const c0=clips[0],m=mediaPool[c0.assetId];if(!m?.buf){setStatus('VO not decoded.');return;}
  pushUndo();const d=m.buf.getChannelData(0),sr=m.buf.sampleRate,st=Math.floor(sr*.02),segs=[];let inSp=false,ss=0;
  for(let i=0;i<d.length;i+=st){let mx=0;for(let j=i;j<i+st&&j<d.length;j++)mx=Math.max(mx,Math.abs(d[j]));const t=i/sr;if(mx>.018){if(!inSp){inSp=true;ss=Math.max(0,t-.05);}}else if(inSp){const g0=t;let k=i;while(k<d.length&&Math.abs(d[k])<=.018)k+=4;if((k-i)/sr>=.35){segs.push([ss,Math.min(m.buf.duration,g0+.06)]);inSp=false;i=k-st;}}}
  if(inSp)segs.push([ss,m.buf.duration]);
  if(segs.length<=1){setStatus('No long dead pauses found.');return;}
  let cur=c0.start||0;state.audioCfg.voClips=segs.map(([a,b],i)=>mkAudClip({id:uid('vo'),assetId:m.id,name:`${m.name} #${i+1}`,start:+cur.toFixed(3),inT:+a.toFixed(3),dur:+((b-a)).toFixed(3),vol:c0.vol??100,fadeIn:.015,fadeOut:.015}));
  state.audioCfg.voClips.forEach((c,i)=>{if(i>0){c.start=+(state.audioCfg.voClips[i-1].start+state.audioCfg.voClips[i-1].dur).toFixed(3);}});
  state.dur=Math.max(3,Math.ceil((state.audioCfg.voClips[state.audioCfg.voClips.length-1].start+state.audioCfg.voClips[state.audioCfg.voClips.length-1].dur)*10)/10);
  refreshAll();setStatus(`Trimmed VO into ${segs.length} tight clips!`);
}