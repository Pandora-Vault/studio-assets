function strictShotAt(t) {
  const shs = state.shots || [];
  for (let i = 0; i < shs.length; i++) {
    const s = shs[i];
    if (t >= s.start && (t < s.end || (i === shs.length - 1 && t <= s.end + 0.02))) return s;
  }
  return null;
}

function getVidCloneEl(asset) {
  if (!asset || asset.kind !== 'video') return asset ? asset.el : null;
  if (asset.cloneEl) return asset.cloneEl;
  const v = document.createElement('video');
  v.src = asset.url;
  v.muted = true;
  v.playsInline = true;
  v.preload = 'auto';
  asset.cloneEl = v;
  return v;
}

const _v87OrigDelPool = delPoolItem;
delPoolItem = function (id) {
  const m = mediaPool[id];
  if (m && m.cloneEl) {
    try { m.cloneEl.removeAttribute('src'); m.cloneEl.load(); } catch (e) {}
    delete m.cloneEl;
  }
  return _v87OrigDelPool(id);
};

/* Fix PT_V66 renderOfflineAudio: restore vidAudShots (unmuted video clip audio in MP4 & WAV exports) */
renderOfflineAudio = async function (st, en, sr = 48000) {
  const a = state.audioCfg, dur = Math.max(0.1, en - st), vos = getVoClips(), bgms = getBgmClips(), sfxAll = getGlobalSfx();
  const inS = state.shots.filter(s => s.end > st && s.start < en);
  const hasSfx = a.sfxOn && !isMuted('sfx') && (sfxAll.some(x => !x.disabled && x.start < en && x.start + getSfxDur(x) > st) || inS.some(s => Boolean(getActVar(s)?.bg?.transSfx)));
  const vidAudShots = !isMuted('shot') ? inS.filter(s => {
    const vr = getActVar(s), m = vr?.bg?.assetId && mediaPool[vr.bg.assetId];
    return !s.disabled && ((vr?.bg?.vol || 0) > 0 || (typeof vr?.bg?.db === 'number' && vr.bg.db > -59)) && m?.kind === 'video' && m.blob;
  }) : [];
  if (!vos.length && !bgms.length && !hasSfx && !vidAudShots.length) return null;
  if (a.sfxOn && !isMuted('sfx')) await preloadSlotsForShots(inS);
  const oac = new OfflineAudioContext(2, Math.max(1, Math.ceil(dur * sr)), sr);
  const vG = oac.createGain(), bG = oac.createGain(), sG = oac.createGain();
  vG.gain.value = (a.voMute || isMuted('vo')) ? 0 : dbToLin(getMasterDb('vo'));
  sG.gain.value = (!a.sfxOn || isMuted('sfx')) ? 0 : dbToLin(getMasterDb('sfx'));
  const olim = oac.createDynamicsCompressor();
  olim.threshold.value = a.normOn ? -1.0 : 0; olim.knee.value = 6; olim.ratio.value = a.normOn ? 14 : 1; olim.attack.value = 0.003; olim.release.value = 0.12;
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
  if (vidAudShots.length) {
    for (const sh of vidAudShots) {
      const vr = getActVar(sh), m = mediaPool[vr.bg.assetId];
      if (!m._vidAudBuf && !m._vidAudFail) {
        try { m._vidAudBuf = await oac.decodeAudioData(await m.blob.arrayBuffer()); } catch { m._vidAudFail = true; }
      }
      if (!m._vidAudBuf) continue;
      const os = Math.max(st, sh.start), oe = Math.min(en, sh.end); if (oe <= os) continue;
      const spd = Math.max(0.25, vr.bg.speed || 1), src = oac.createBufferSource();
      src.buffer = m._vidAudBuf; src.playbackRate.value = spd;
      const vg = oac.createGain(), nL = getNormGain(m._vidAudBuf, 'vo', vr.bg), bDb = clipGetDb(vr.bg, false);
      schedAudioDbEnv(vg.gain, nL, bDb, vr.bg.kfs?.filter(k => k.prop === 'db'), sh.start, os, oe, os - st, 0, 0, false, sh.end);
      src.connect(vg); vg.connect(olim);
      const off = Math.max(0, (vr.bg.trim || 0) + (os - sh.start) * spd);
      const durSrc = Math.min((oe - os) * spd, Math.max(0.02, m._vidAudBuf.duration - off));
      if (off < m._vidAudBuf.duration - 0.02 && durSrc > 0.02) src.start(os - st, off, durSrc);
    }
  }
  return await oac.startRendering();
};

/* Upgrade drawRichOvText: honor inTrans, outTrans, motion, blend, fontSize KFs */
drawRichOvText = function (c2, W, H, S, ov, shotLT, shotId, opts) {
  const toks = parseRichTokens(String(ov.text || '')), plain = toks.map(x => x.txt).join('');
  const lt = shotLT - ov.off + (ov.tOff || 0);
  const ent = ov.anim === 'none' ? 1 : (ov.anim === 'fade' ? easeOut(clamp(lt / 0.28)) : spring(clamp(lt / 0.3)));
  const mOV = (opts.mini || !ov.motion || ov.motion === 'none') ? { dx: 0, dy: 0, ds: 1, drot: 0 } : calcMotion(ov.motion, ov.mAmt, ov.mSpd, lt, S);
  const oX = evalKF(ov.x, ov.kfs, 'x', lt), oY = evalKF(ov.y, ov.kfs, 'y', lt);
  const oS = evalKF(ov.scale || 1, ov.kfs, 'scale', lt), oR = evalKF(ov.rot || 0, ov.kfs, 'rot', lt);
  const oFS = evalKF(ov.fontSize || 42, ov.kfs, 'fontSize', lt);
  const oOp = clamp(evalKF(ov.opacity ?? 100, ov.kfs, 'opacity', lt) / 100);
  const cx = W * (oX / 100) + mOV.dx, cy = H * (oY / 100) + mOV.dy;
  const fam = fontCSS(ov.font || 'montserrat'), fs = fitFont(c2, plain, W * 0.9, oFS * S, 16 * S, 900, fam);
  const totW = toks.reduce((a, tk) => a + c2.measureText(tk.txt).width, 0);
  const bw = totW + (ov.type === 'pill' ? fs * 1.4 : 24 * S), bh = fs * (ov.type === 'pill' ? 1.8 : 1.3);
  let tA = 1, tX = 0, tY = 0, tS = 1;
  if (ov.inTrans && ov.inTrans !== 'cut' && lt < 0.34) {
    const u = easeOut(clamp(lt / 0.34));
    if (ov.inTrans === 'pushL' || ov.inTrans === 'slideL') tX += (1 - u) * W * 0.55;
    else if (ov.inTrans === 'pushR' || ov.inTrans === 'slideR') tX -= (1 - u) * W * 0.55;
    else if (ov.inTrans === 'pushU' || ov.inTrans === 'slideU') tY += (1 - u) * H * 0.35;
    else if (ov.inTrans === 'pushD' || ov.inTrans === 'slideD') tY -= (1 - u) * H * 0.35;
    else if (ov.inTrans === 'zoomIn' || ov.inTrans === 'crossZoom' || ov.inTrans === 'whip') tS *= (0.6 + 0.4 * u);
    else if (ov.inTrans === 'zoomOut') tS *= (1.4 - 0.4 * u);
    else tA *= u;
  }
  const oEnd = Math.min(ov.dur ?? 99, opts.shDur ? Math.max(0.1, opts.shDur - ov.off) : 99);
  if (ov.outTrans && ov.outTrans !== 'cut' && (shotLT - ov.off) > oEnd - 0.34) {
    const u = easeInOut(clamp((oEnd - (shotLT - ov.off)) / 0.34));
    if (ov.outTrans === 'pushL' || ov.outTrans === 'slideL') tX -= (1 - u) * W * 0.55;
    else if (ov.outTrans === 'pushR' || ov.outTrans === 'slideR') tX += (1 - u) * W * 0.55;
    else if (ov.outTrans === 'pushU' || ov.outTrans === 'slideU') tY -= (1 - u) * H * 0.35;
    else if (ov.outTrans === 'pushD' || ov.outTrans === 'slideD') tY += (1 - u) * H * 0.35;
    else if (ov.outTrans === 'zoomOut') tS *= (0.6 + 0.4 * u);
    else if (ov.outTrans === 'zoomIn') tS *= (1.3 - 0.3 * u);
    tA *= u;
  }
  c2.save();
  c2.globalAlpha = (ov.anim === 'fade' ? ent : clamp(lt / 0.07)) * oOp * tA;
  c2.translate(tX, tY);
  if (ov.blend && ov.blend !== 'normal') c2.globalCompositeOperation = ov.blend;
  c2.translate(cx, cy);
  if (oR + mOV.drot) c2.rotate((oR + mOV.drot) * Math.PI / 180);
  const sc = oS * mOV.ds * tS * (ov.anim === 'pop' ? (0.82 + 0.18 * ent) : ov.anim === 'stamp' ? (1.65 - 0.65 * ent) : 1);
  c2.scale(sc, sc);
  if ((ov.shadow || 0) > 0) { c2.shadowColor = ov.shadowCol || 'rgba(0,0,0,.85)'; c2.shadowBlur = ov.shadow * S; c2.shadowOffsetY = Math.max(2, ov.shadow * 0.22) * S; }
  if (ov.type === 'pill') { rrect(c2, -bw / 2, -bh / 2, bw, bh, bh / 2); c2.fillStyle = ov.bgColor || '#0e0e14'; c2.fill(); c2.shadowBlur = 0; }
  c2.textAlign = 'left'; c2.textBaseline = 'middle';
  let x = -totW / 2;
  toks.forEach(tk => {
    const w = c2.measureText(tk.txt).width;
    if ((ov.strokeW || 0) > 0 || ov.type === 'text') {
      c2.strokeStyle = ov.strokeCol || 'rgba(0,0,0,.9)';
      c2.lineWidth = Math.max(2, (ov.strokeW || Math.round(fs * 0.14 / S)) * S);
      c2.lineJoin = 'round';
      c2.strokeText(tk.txt, x, 0);
    }
    c2.fillStyle = tk.col || ov.color || '#FFF';
    c2.fillText(tk.txt, x, 0);
    x += w;
  });
  c2.restore();
  if (opts.hits) hitBoxes.push({ kind: 'ov', id: ov.id, shotId, x: cx - bw * oS / 2, y: cy - bh * oS / 2, w: bw * oS, h: bh * oS, label: ov.name });
};

/* Unified Canvas + Outside Ghost input router */
function _v87ActiveLayer(sh) {
  const vr = sh && getActVar(sh), bg = vr && vr.bg;
  if (!bg || bg.mode === 'card') return null;
  if (typeof _v81GetActiveObj === 'function') return _v81GetActiveObj(bg);
  if (bg.faceTrack && bg.faceTrack.on && state.faceTrackGlobal !== false) return bg.faceTrack;
  return null;
}

function _v87ZoomShotAt(e, shId) {
  const sh = getShot(shId), bg = sh && getActVar(sh)?.bg;
  if (!bg) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  const k = e.deltaY < 0 ? 1.07 : (1 / 1.07);
  const act = _v87ActiveLayer(sh);
  if (act) {
    const minMul = Math.max(0.45, ((bg.fit || 'cover') === 'cover') ? (1.0 / Math.max(0.5, (+bg.zoom || 1))) : 0.45);
    act.zoomMul = +clamp((+act.zoomMul || 1) * k, minMul, 3.0).toFixed(3);
  } else {
    const oldZ = bg.zoom || 1;
    const newZ = clamp(+(oldZ * k).toFixed(3), 0.2, 6);
    if (typeof _v72ShiftProp === 'function') _v72ShiftProp(bg, 'zoom', newZ, true);
    else bg.zoom = newZ;
  }
  scheduleSave(); renderInsp(); reqRender(true);
}

function _v87StartShotPan(e, sh, scX, scY) {
  const bg = getActVar(sh).bg;
  const act = _v87ActiveLayer(sh);
  e.preventDefault();
  e.stopImmediatePropagation();
  selectItem('shot', sh.id, sh.id, false);
  const S = Math.min(state.w, state.h) / 1080;
  const x0 = e.clientX, y0 = e.clientY;
  if (typeof _v69Drag !== 'undefined') _v69Drag = true;

  if (act) {
    pushUndo('Nudge Framing Layer');
    const ox0 = +act.offX || 0, oy0 = +act.offY || 0;
    const dur = Math.max(0.1, sh.end - sh.start), lt = clamp(currentT - sh.start, 0, dur);
    const ev = (typeof _v77EvalFT === 'function' ? _v77EvalFT(act, lt) : null) || { px: 0, py: 0 };
    const sv = typeof _v79ApplyZoomMulTemp === 'function' ? _v79ApplyZoomMulTemp(bg, act) : null;
    const m = bg.assetId && mediaPool[bg.assetId], el = m ? (m.prevEl || m.el) : null;
    const fm = (el && typeof _v77SafeFrameMetrics === 'function') ? _v77SafeFrameMetrics(bg, el, dur, lt) : null;
    if (typeof _v79RestoreZoomTemp === 'function') _v79RestoreZoomTemp(bg, sv);
    const mv = me => {
      let nx = Math.round(ox0 + (me.clientX - x0) / (Math.max(0.05, scX) * S));
      let ny = Math.round(oy0 + (me.clientY - y0) / (Math.max(0.05, scY) * S));
      if (fm) {
        nx = Math.round(clamp(ev.px + nx, fm.minPX, fm.maxPX) - ev.px);
        ny = Math.round(clamp(ev.py + ny, fm.minPY, fm.maxPY) - ev.py);
      }
      act.offX = nx; act.offY = ny; reqRender(true);
    };
    const up = () => {
      if (typeof _v69Drag !== 'undefined') _v69Drag = null;
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
      scheduleSave(); renderInsp(); reqRender();
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
    return;
  }

  pushUndo('Pan Shot');
  const px0 = bg.panX || 0, py0 = bg.panY || 0;
  const kfsX = typeof _v72SnapKFs === 'function' ? _v72SnapKFs(bg, 'panX') : [];
  const kfsY = typeof _v72SnapKFs === 'function' ? _v72SnapKFs(bg, 'panY') : [];
  const mv = me => {
    let nx = clamp(Math.round(px0 + (me.clientX - x0) / (Math.max(0.05, scX) * S)), -2400, 2400);
    let ny = clamp(Math.round(py0 + (me.clientY - y0) / (Math.max(0.05, scY) * S)), -2400, 2400);
    if (!me.ctrlKey) { if (Math.abs(nx) < 14) nx = 0; if (Math.abs(ny) < 14) ny = 0; }
    bg.panX = nx; bg.panY = ny;
    if (typeof _v72ApplyKFsDelta === 'function') {
      _v72ApplyKFsDelta(bg, kfsX, nx - px0, -2400, 2400);
      _v72ApplyKFsDelta(bg, kfsY, ny - py0, -2400, 2400);
    }
    reqRender(true);
  };
  const up = () => {
    if (typeof _v69Drag !== 'undefined') _v69Drag = null;
    window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
    scheduleSave(); renderInsp(); reqRender();
  };
  window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
}

canvas.addEventListener('pointerdown', function (e) {
  if (e.button !== 0 || _cropMode || _handMode) return;
  const p = cXY(e);
  if (window._v89PickTarget || e.altKey) return; if (typeof pickHandle === 'function' && pickHandle(p.x, p.y)) return;
  const h = pickHit(p.x, p.y);
  if (!h || h.kind !== 'shot') return;
  const sh = getShot(h.id);
  if (!sh || !getActVar(sh)?.bg) return;
  const r = canvas.getBoundingClientRect();
  _v87StartShotPan(e, sh, r.width / Math.max(1, state.w), r.height / Math.max(1, state.h));
}, true);

canvas.addEventListener('wheel', function (e) {
  if (e.ctrlKey || e.metaKey) return;
  const p = cXY(e), h = pickHit(p.x, p.y);
  if (h && h.kind === 'shot') _v87ZoomShotAt(e, h.id);
}, { passive: false, capture: true });

(function _v87BindGhostInput() {
  const wrap = $('stageWrap');
  if (!wrap || wrap._v87Bound) return;
  wrap._v87Bound = true;
  wrap.addEventListener('pointerdown', function (e) {
    if (e.button !== 0 || _handMode || _cropMode || !ui.overscan || typeof _v69Rect === 'undefined' || !_v69Rect) return;
    const sb = $('stageBox'), cs = $('capSelBox');
    if ((sb && sb.contains(e.target)) || (cs && cs.contains(e.target))) return;
    if (e.clientX < _v69Rect.left || e.clientX > _v69Rect.right || e.clientY < _v69Rect.top || e.clientY > _v69Rect.bottom) return;
    const sh = getShot(_v69Rect.shotId);
    if (!sh || !getActVar(sh)?.bg) return;
    _v87StartShotPan(e, sh, _v69Rect.scaleX, _v69Rect.scaleY);
  }, true);
  wrap.addEventListener('wheel', function (e) {
    if (e.ctrlKey || e.metaKey || !ui.overscan || typeof _v69Rect === 'undefined' || !_v69Rect) return;
    const sb = $('stageBox');
    if (sb && sb.contains(e.target)) return;
    if (e.clientX >= _v69Rect.left && e.clientX <= _v69Rect.right && e.clientY >= _v69Rect.top && e.clientY <= _v69Rect.bottom) {
      _v87ZoomShotAt(e, _v69Rect.shotId);
    }
  }, { passive: false, capture: true });
})();
/* PT_V89_FACE_FOCUS_PRO */
if (typeof _V81_PRESETS !== 'undefined') {
  _V81_PRESETS.face  = { targetY: 0.37, maxHeadW: 0.88, maxHeadH: 0.62, centerBlend: 0.00, profileBias: 0.00, noseGuard: 0.14, label: 'Face' };
  _V81_PRESETS.focus = { targetY: 0.35, maxHeadW: 0.62, maxHeadH: 0.48, centerBlend: 0.18, profileBias: 0.14, noseGuard: 0.16, label: 'Focus' };
}

var _v89DetCache = new Map();
var _v89PickTarget = false;

function _v89CacheKey(aid, srcT) {
  return String(aid || '') + '@' + Math.round((+srcT || 0) * 20);
}

function _v89CachePut(key, entry) {
  if (_v89DetCache.size > 600) _v89DetCache.delete(_v89DetCache.keys().next().value);
  _v89DetCache.set(key, entry);
}

/* Rebase & slice Face/Focus track points when splitting or left-trimming shots */
function _v89ShiftTrackTime(bg, deltaSec) {
  if (!bg || !deltaSec || Math.abs(deltaSec) < 0.005) return;
  ['faceTrack', 'focusTrack'].forEach(k => {
    const tr = bg[k];
    if (!tr || !Array.isArray(tr.pts) || !tr.pts.length) return;
    if (deltaSec > 0) {
      const ev = _v77EvalFT(tr, deltaSec) || tr.pts[0];
      const next = [{ t: 0, px: Math.round(ev.px), py: Math.round(ev.py), c: 0 }];
      tr.pts.forEach(p => { if (p.t > deltaSec + 0.01) next.push({ t: +(p.t - deltaSec).toFixed(3), px: p.px, py: p.py, c: p.c ? 1 : 0 }); });
      tr.pts = next;
    } else {
      tr.pts.forEach(p => { p.t = +(p.t - deltaSec).toFixed(3); });
    }
    tr.srcTrim = +(bg.trim || 0).toFixed(2);
  });
}

function _v89SplitShotTracks(lSh, rSh, off) {
  Object.keys(rSh.variants || {}).forEach(vk => {
    const lBg = lSh.variants[vk] && lSh.variants[vk].bg;
    const rBg = rSh.variants[vk] && rSh.variants[vk].bg;
    if (!lBg || !rBg) return;
    ['faceTrack', 'focusTrack'].forEach(k => {
      const trL = lBg[k], trR = rBg[k];
      if (!trL || !Array.isArray(trL.pts) || !trL.pts.length) return;
      const ev = _v77EvalFT(trL, off) || trL.pts[trL.pts.length - 1];
      const lPts = trL.pts.filter(p => p.t <= off - 0.01).map(p => Object.assign({}, p));
      lPts.push({ t: +off.toFixed(3), px: Math.round(ev.px), py: Math.round(ev.py), c: 0 });
      trL.pts = lPts;
      const rPts = [{ t: 0, px: Math.round(ev.px), py: Math.round(ev.py), c: 0 }];
      trL.pts && trR.pts.forEach(p => {
        if (p.t > off + 0.01) rPts.push({ t: +(p.t - off).toFixed(3), px: p.px, py: p.py, c: p.c ? 1 : 0 });
      });
      trR.pts = rPts;
      trR.srcTrim = +(rBg.trim || 0).toFixed(2);
    });
  });
}

/* Restore VFX & Motion border safety padding in _v77SafeFrameMetrics */
function _v89MotionPad(vr, bg, dur, lt, W, H, S) {
  const mBG = (!bg.motion || bg.motion === 'none') ? { drot: 0 } : calcMotion(bg.motion, bg.mAmt, bg.mSpd, lt, S);
  let padX = 0, padY = 0, maxRot = Math.abs(mBG.drot || 0);
  const mk = ((bg.mAmt !== undefined ? bg.mAmt : 50) / 50);
  if (bg.motion === 'hover') padY += 16 * mk * S;
  else if (bg.motion === 'drift') { padX += 24 * mk * S; padY += 10 * mk * S; }
  else if (bg.motion === 'shake') { padX += 7 * mk * S; padY += 7 * mk * S; }
  else if (bg.motion === 'pendulum') maxRot += 7 * mk;

  const fxAll = ((vr && vr.vfx) || []).concat(bg.fxList || []);
  for (let i = 0; i < fxAll.length; i++) {
    const vx = fxAll[i];
    if (!vx || vx.disabled || vx.scope === 'frame') continue;
    const off = +vx.off || 0, d = Math.max(0.05, +vx.dur || 0.45);
    if (lt < off || lt > off + d) continue;
    const vp = clamp((lt - off) / d, 0, 1), iv = (vx.intensity ?? 22), tp = vx.type;
    if (tp === 'shake') { const k = Math.abs(iv * S * (1 - vp)); padX += k; padY += k; }
    else if (tp === 'earthquake') { const k = Math.abs(iv * 1.6 * S); padX += k; padY += k; maxRot += Math.abs(iv * 0.06); }
    else if (tp === 'handheld') { padX += Math.abs(iv * S); padY += Math.abs(iv * 0.9 * S); maxRot += Math.abs(iv * 0.04); }
    else if (tp === 'hover') padY += Math.abs(iv * 1.1 * S);
    else if (tp === 'sway') { padX += Math.abs(iv * 1.4 * S); maxRot += Math.abs(iv * 0.09); }
    else if (tp === 'bounce_hit') padY += Math.abs(iv * 0.8 * S * (1 - vp));
    else if (tp === 'jolt_x') padX += Math.abs(iv * 1.5 * S * (1 - vp * 0.5));
    else if (tp === 'jolt_y') padY += Math.abs(iv * 1.5 * S * (1 - vp * 0.5));
    else if (tp === 'turbulence') { padX += Math.abs(iv * 0.8 * S); padY += Math.abs(iv * 0.8 * S); maxRot += Math.abs(iv * 0.08); }
    else if (tp === 'whip_shake') padX += Math.abs(iv * 2.2 * S * (1 - vp));
    else if (tp === 'pendulum') maxRot += Math.abs(iv * 0.28);
    else if (tp === 'tilt_snap') maxRot += Math.abs(iv * 0.45);
  }
  if (maxRot > 0.2 && maxRot < 25) {
    const rad = maxRot * Math.PI / 180;
    padX += Math.sin(rad) * H * 0.5;
    padY += Math.sin(rad) * W * 0.5;
  }
  return { padX, padY };
}

const _v89OrigSFM = _v77SafeFrameMetrics;
_v77SafeFrameMetrics = function (bg, el, dur, lt, vrOpt) {
  const fm = _v89OrigSFM(bg, el, dur, lt);
  let vr = vrOpt || null;
  if (!vr) {
    const sh = curShotAt(currentT) || getShot(activeShotId);
    const v = sh && getActVar(sh);
    if (v && v.bg === bg) vr = v;
  }
  const pad = _v89MotionPad(vr, bg, dur, lt, fm.W, fm.H, fm.S);
  if (pad.padX <= 0.5 && pad.padY <= 0.5) return fm;
  const spareX = fm.dw - fm.W, spareY = fm.dh - fm.H;
  fm.canPanX = spareX > (pad.padX * 2 + 4);
  fm.canPanY = spareY > (pad.padY * 2 + 4);
  fm.minPX = fm.canPanX ? Math.ceil((fm.W - fm.dw - fm.dx0 + pad.padX) / fm.S) : 0;
  fm.maxPX = fm.canPanX ? Math.floor((-fm.dx0 - pad.padX) / fm.S) : 0;
  fm.minPY = fm.canPanY ? Math.ceil((fm.H - fm.dh - fm.dy0 + pad.padY) / fm.S) : 0;
  fm.maxPY = fm.canPanY ? Math.floor((-fm.dy0 - pad.padY) / fm.S) : 0;
  if (fm.minPX > fm.maxPX) { fm.minPX = 0; fm.maxPX = 0; fm.canPanX = false; }
  if (fm.minPY > fm.maxPY) { fm.minPY = 0; fm.maxPY = 0; fm.canPanY = false; }
  return fm;
};

/* Soft-BG Fit support on Focus pull-back below 1.0x */
const _v89OrigRSF2 = renderShotFrame;
renderShotFrame = function (c2, W, H, sh, vr, t, opts = {}) {
  const bg = vr && vr.bg, act = (bg && bg.mode !== 'card' && typeof _v81GetActiveObj === 'function') ? _v81GetActiveObj(bg) : null;
  if (act && act.softBg) {
    const dur = Math.max(0.1, sh.end - sh.start), lt = clamp(t - sh.start, 0, dur);
    const effZ = (evalKF(bg.zoom || 1, bg.kfs, 'zoom', lt) || 1) * (+act.zoomMul || 1);
    if (effZ < 0.995) {
      const oldAllow = bg.allowSoftZoom; bg.allowSoftZoom = true;
      opts = Object.assign({}, opts, { softBgBlur: true });
    }
  }
  return _v89OrigRSF2(c2, W, H, sh, vr, t, opts);
};

const _v89OrigApplyZM = _v79ApplyZoomMulTemp;
_v79ApplyZoomMulTemp = function (bg, ft) {
  if (!ft || !ft.softBg) return _v89OrigApplyZM(bg, ft);
  const mul = (isFinite(+ft.zoomMul) && +ft.zoomMul > 0) ? +ft.zoomMul : 1;
  if (Math.abs(mul - 1) < 0.002) return null;
  const saved = { zoom: bg.zoom, kfs: bg.kfs };
  bg.zoom = Math.max(0.45, (+bg.zoom || 1) * mul);
  if (Array.isArray(saved.kfs) && saved.kfs.length) {
    bg.kfs = saved.kfs.map(k => k.prop === 'zoom' ? Object.assign({}, k, { v: Math.max(0.45, (+k.v || 1) * mul) }) : k);
  }
  return saved;
};

/* Upgraded cut detector: luminance-normalized diff + 8-bin luma histogram */
function _v89CaptureHistSig(el) {
  try {
    _v76SigCtx.drawImage(el, 0, 0, 32, 18);
    const d = _v76SigCtx.getImageData(0, 0, 32, 18).data;
    const hist = new Float32Array(8), n = d.length / 4;
    let lumSum = 0;
    for (let i = 0; i < d.length; i += 4) {
      const l = (d[i] + d[i + 1] + d[i + 2]) / 3;
      lumSum += l;
      hist[Math.min(7, Math.floor(l / 32))]++;
    }
    for (let b = 0; b < 8; b++) hist[b] /= n;
    return { d: new Uint8ClampedArray(d), luma: lumSum / n, hist };
  } catch { return null; }
}

function _v89IsCut(a, b) {
  if (!a || !b) return false;
  const raw = _v76SigDiff(a.d, b.d);
  const rel = raw / Math.max(18, (a.luma + b.luma) * 0.5);
  let hDiff = 0;
  for (let i = 0; i < 8; i++) hDiff += Math.abs(a.hist[i] - b.hist[i]);
  return (rel >= 0.48 && hDiff >= 0.28) || (raw >= 40 && hDiff >= 0.24);
}

/* Cached multi-candidate detector + spatial continuity lock */
function _v89PickCand(list, idxWanted, seedXY, prevXY, isCut) {
  if (!list || !list.length) return null;
  if (idxWanted === 1 && list.length >= 2) return list[1];
  const anchor = (!isCut && prevXY) ? prevXY : seedXY;
  if (!anchor) return list[0];
  let best = list[0], bSc = -1;
  list.forEach(c => {
    const dist = Math.hypot(c.fx - anchor.fx, c.fy - anchor.fy);
    const sc = (c.score || 1) * Math.exp(-dist * 3.8);
    if (sc > bSc) { bSc = sc; best = c; }
  });
  return best;
}

async function _v89GetFrameDet(el, cacheKey, need) {
  let rec = _v89DetCache.get(cacheKey);
  if (!rec) {
    rec = { sig: _v89CaptureHistSig(el), bars: _v82DetectCinemaBars(el), faces: null, facesEnh: null, shortFaces: null, poses: null, persons: null };
    _v89CachePut(cacheKey, rec);
  }
  if (need === 'faces' && !rec.faces) {
    const det = await _v78GetMainDet();
    rec.faces = _v84ListFaces(det, el, 'none');
  }
  if (need === 'facesEnh' && !rec.facesEnh) {
    const det = await _v78GetMainDet();
    rec.facesEnh = _v84ListFaces(det, el, 'brightness(165%) contrast(132%)');
  }
  if (need === 'shortFaces' && !rec.shortFaces) {
    try { const sd = await _v78GetShortDet(); rec.shortFaces = _v84ListFaces(sd, el, 'brightness(150%) contrast(125%)'); } catch { rec.shortFaces = []; }
  }
  if (need === 'poses' && !rec.poses) {
    try { const pl = await _v84GetPoseDet(); rec.poses = _v84ListPoses(pl, el, 'none'); if (!rec.poses.length) rec.poses = _v84ListPoses(pl, el, 'brightness(145%) contrast(125%)'); } catch { rec.poses = []; }
  }
  if (need === 'persons' && !rec.persons) {
    try { const od = await _v84GetObjDet(); rec.persons = _v84ListPersons(od, el, 'none'); if (!rec.persons.length) rec.persons = _v84ListPersons(od, el, 'brightness(145%) contrast(125%)'); } catch { rec.persons = []; }
  }
  return rec;
}

async function _v89PickByStrategy(el, cacheKey, strat, seedXY, prevXY, isCut) {
  if (strat === 'person') {
    const r = await _v89GetFrameDet(el, cacheKey, 'persons');
    if (r.persons.length) return _v89PickCand(r.persons, 0, seedXY, prevXY, isCut);
    const rf = await _v89GetFrameDet(el, cacheKey, 'facesEnh');
    return _v89PickCand(rf.facesEnh, 0, seedXY, prevXY, isCut);
  }
  if (strat === 'pose') {
    const r = await _v89GetFrameDet(el, cacheKey, 'poses');
    if (r.poses.length) return _v89PickCand(r.poses, 0, seedXY, prevXY, isCut);
    const rp = await _v89GetFrameDet(el, cacheKey, 'persons');
    return _v89PickCand(rp.persons, 0, seedXY, prevXY, isCut);
  }
  if (strat === 'bright') {
    const r = await _v89GetFrameDet(el, cacheKey, 'facesEnh');
    if (r.facesEnh.length) return _v89PickCand(r.facesEnh, 0, seedXY, prevXY, isCut);
    const rs = await _v89GetFrameDet(el, cacheKey, 'shortFaces');
    return _v89PickCand(rs.shortFaces, 0, seedXY, prevXY, isCut);
  }
  if (strat === 'alt') {
    const r = await _v89GetFrameDet(el, cacheKey, 'faces');
    if (r.faces.length >= 2) return _v89PickCand(r.faces, 1, null, prevXY, isCut);
    const rp = await _v89GetFrameDet(el, cacheKey, 'persons');
    if (rp.persons.length >= 2) return _v89PickCand(rp.persons, 1, null, prevXY, isCut);
    if (r.faces.length) return r.faces[0];
    const rpo = await _v89GetFrameDet(el, cacheKey, 'poses');
    return rpo.poses.length >= 2 ? rpo.poses[1] : (rpo.poses[0] || null);
  }
  /* smart & wide: accept clear faces >= 0.38, proximity-gate pose blends */
  const rf = await _v89GetFrameDet(el, cacheKey, 'faces');
  let f0 = _v89PickCand(rf.faces, 0, seedXY, prevXY, isCut);
  if (!f0 || f0.conf < 0.35) {
    const rfe = await _v89GetFrameDet(el, cacheKey, 'facesEnh');
    const fe0 = _v89PickCand(rfe.facesEnh, 0, seedXY, prevXY, isCut);
    if (fe0 && (!f0 || fe0.conf > f0.conf)) f0 = fe0;
  }
  if (f0 && f0.conf >= 0.38) return f0;

  const rpo = await _v89GetFrameDet(el, cacheKey, 'poses');
  const pose0 = _v89PickCand(rpo.poses, 0, f0 || seedXY, prevXY, isCut);
  if (f0 && pose0 && Math.abs(pose0.fx - f0.fx) < 0.22) {
    return {
      fx: clamp(f0.fx * 0.55 + pose0.fx * 0.45, 0, 1),
      fy: clamp(f0.fy * 0.55 + pose0.fy * 0.45, 0, 1),
      noseX: f0.noseX, bw: Math.max(f0.bw, pose0.bw), bh: Math.max(f0.bh, pose0.bh),
      turn: f0.turn || pose0.turn, conf: Math.max(f0.conf, pose0.conf), score: f0.score, kind: 'face+pose'
    };
  }
  if (pose0 && !f0) return pose0;
  const rps = await _v89GetFrameDet(el, cacheKey, 'persons');
  const pers0 = _v89PickCand(rps.persons, 0, f0 || seedXY, prevXY, isCut);
  if (f0 && pers0 && Math.abs(pers0.fx - f0.fx) < 0.24) {
    return {
      fx: clamp(f0.fx * 0.55 + pers0.fx * 0.45, 0, 1),
      fy: clamp(f0.fy * 0.55 + pers0.fy * 0.45, 0, 1),
      noseX: f0.noseX, bw: Math.max(f0.bw, pers0.bw), bh: Math.max(f0.bh, pers0.bh),
      turn: f0.turn, conf: Math.max(f0.conf, pers0.conf), score: f0.score, kind: 'face+person'
    };
  }
  return f0 || pers0 || null;
}

/* Override _v81ScanSlot with cached detections, fixed profileBias sign, spatial continuity, & softBg pull-back */
_v81ScanSlot = async function (sh, slot, onProgress) {
  const vr = sh && getActVar(sh), bg = vr && vr.bg;
  if (!bg || !bg.assetId) return { ok: false, reason: 'no_media' };
  if (bg.mode === 'card') return { ok: false, reason: 'card_mode' };
  const m = mediaPool[bg.assetId], el = m ? (m.el || m.prevEl) : null;
  if (!el) return { ok: false, reason: 'no_media' };

  const preset = _V81_PRESETS[slot] || _V81_PRESETS.focus;
  const dur = Math.max(0.1, sh.end - sh.start);
  const keyName = slot === 'focus' ? 'focusTrack' : 'faceTrack';
  const prevTr = bg[keyName];
  const allowSoftBg = Boolean(slot === 'focus' && prevTr && prevTr.softBg);
  const strat = _v84CurStrat || 'smart';
  const seedXY = bg._ftSeed || null;

  const calcSmartZoomMul = (faceObj, fmBase, barNeedZ) => {
    const baseZ = Math.max(0.5, (+bg.zoom || 1));
    const minCoverZ = allowSoftBg ? 0.55 : Math.max(1.0, (slot === 'focus' ? (barNeedZ || 1.0) : 1.0));
    const minMul = Math.max(0.45, minCoverZ / baseZ);
    if (!faceObj || !faceObj.bw) return Math.max(1.0, minMul);
    const trueHeadW = faceObj.bw * 1.38 * fmBase.dw;
    const trueHeadH = (faceObj.bh || faceObj.bw) * 1.55 * fmBase.dh;
    const mulW = (trueHeadW / Math.max(1, fmBase.W)) > preset.maxHeadW ? (preset.maxHeadW / (trueHeadW / fmBase.W)) : 1.0;
    const mulH = (trueHeadH / Math.max(1, fmBase.H)) > preset.maxHeadH ? (preset.maxHeadH / (trueHeadH / fmBase.H)) : 1.0;
    let wantMul = Math.min(mulW, mulH);
    if (baseZ * wantMul < minCoverZ) wantMul = minCoverZ / baseZ;
    return +clamp(wantMul, minMul, 1.15).toFixed(3);
  };

  const faceToPan = (face, fm) => {
    let u = clamp((face.fx - fm.cl) / Math.max(0.05, 1 - fm.cl - fm.cr), 0, 1);
    let uNose = clamp(((face.noseX !== undefined ? face.noseX : face.fx) - fm.cl) / Math.max(0.05, 1 - fm.cl - fm.cr), 0, 1);
    const v = clamp((face.fy - fm.ct) / Math.max(0.05, 1 - fm.ct - fm.cb), 0, 1);
    let turn = +face.turn || 0;
    if (bg.flipX) { u = 1 - u; uNose = 1 - uNose; turn = -turn; }
    /* Fixed lead-room sign: facing RIGHT (turn > 0) places head LEFT (< 0.5) so they look into open frame */
    const targetX = clamp(0.5 - preset.profileBias * turn, 0.34, 0.66);
    if (preset.centerBlend > 0) u = u * (1 - preset.centerBlend * 0.5) + 0.5 * (preset.centerBlend * 0.5);
    let px = 0;
    if (fm.canPanX) {
      let wantPX = (fm.W * targetX - (fm.dx0 + u * fm.dw)) / fm.S;
      const guard = preset.noseGuard || 0.16;
      const noseScreenX = fm.dx0 + wantPX * fm.S + uNose * fm.dw;
      if (turn > 0.15 && noseScreenX > fm.W * (1 - guard)) wantPX -= (noseScreenX - fm.W * (1 - guard)) / fm.S;
      else if (turn < -0.15 && noseScreenX < fm.W * guard) wantPX += (fm.W * guard - noseScreenX) / fm.S;
      px = Math.round(clamp(wantPX, fm.minPX, fm.maxPX));
    }
    const py = fm.canPanY ? Math.round(clamp((fm.H * preset.targetY - (fm.dy0 + v * fm.dh)) / fm.S, fm.minPY, fm.maxPY)) : 0;
    return { px, py };
  };

  if (m.kind !== 'video') {
    const ck = _v89CacheKey(bg.assetId, 0);
    const rec = await _v89GetFrameDet(el, ck, 'faces');
    const fI = await _v89PickByStrategy(el, ck, strat, seedXY, null, true);
    if (!fI) return { ok: false, reason: 'no_face' };
    const fmI0 = _v77SafeFrameMetrics(bg, el, dur, dur * 0.5, vr);
    const zMulI = calcSmartZoomMul(fI, fmI0, rec.bars.needZ);
    const svI = _v79ApplyZoomMulTemp(bg, { zoomMul: zMulI, softBg: allowSoftBg });
    const fmI = _v77SafeFrameMetrics(bg, el, dur, dur * 0.5, vr);
    _v79RestoreZoomTemp(bg, svI);
    const pI = faceToPan(fI, fmI);
    bg[keyName] = { on: true, mode: slot, softBg: allowSoftBg, zoomMul: zMulI, baseZoomMul: zMulI, offX: 0, offY: 0, pts: [{ t: 0, px: pI.px, py: pI.py, c: 0 }], cuts: 0, conf: fI.conf, found: 1, total: 1, strategy: strat, srcAssetId: bg.assetId, srcTrim: 0 };
    bg.ftActive = slot;
    return { ok: true, conf: fI.conf, found: 1, total: 1, cuts: 0 };
  }

  const origVidT = el.currentTime || 0;
  const step = dur <= 1.2 ? Math.max(0.1, dur / 8) : Math.max(0.14, dur / 44);
  const times = [];
  for (let lt = 0; lt < dur - 0.04; lt += step) times.push(+lt.toFixed(3));
  if (!times.length || times[times.length - 1] < dur - 0.05) times.push(+(Math.max(0, dur - 0.04)).toFixed(3));

  const samples = [];
  let prevSig = null, prevXY = null, foundCnt = 0, cutCnt = 0, bestConf = 0, maxBarZ = 1.0;
  for (let i = 0; i < times.length; i++) {
    const tLoc = times[i];
    if (onProgress) onProgress(i + 1, times.length);
    const spd = +bg.speed || 1;
    const rLT = (bg.ramp && bg.ramp !== 'flat' && typeof evalRampFrac === 'function') ? (evalRampFrac(clamp(tLoc / dur, 0, 1), bg.ramp) * dur) : tLoc;
    const srcT = clamp(rLT * spd + (bg.trim || 0), 0, Math.max(0, (m.dur || 1) - 0.06));
    const ck = _v89CacheKey(bg.assetId, srcT);
    if (!_v89DetCache.has(ck)) await _v74SeekEl(el, srcT);
    const rec = await _v89GetFrameDet(el, ck, 'faces');
    if (i === 0 || i === Math.floor(times.length / 2)) { if (rec.bars.needZ > maxBarZ) maxBarZ = rec.bars.needZ; }
    const isCut = (i > 0 && _v89IsCut(prevSig, rec.sig));
    prevSig = rec.sig;
    const face = await _v89PickByStrategy(el, ck, strat, seedXY, prevXY, isCut);
    if (face) { foundCnt++; if (face.conf > bestConf) bestConf = face.conf; prevXY = { fx: face.fx, fy: face.fy }; }
    else if (isCut) prevXY = null;
    samples.push({ t: tLoc, isCut, face });
  }
  await _v74SeekEl(el, clamp(origVidT, 0, Math.max(0, (m.dur || 1) - 0.05)));
  if (!foundCnt) return { ok: false, reason: 'no_face' };

  const fList = samples.filter(s => s.face && s.face.bw).map(s => s.face).sort((a, b) => a.bw - b.bw);
  const repFace = fList.length ? fList[Math.floor(fList.length * 0.7)] : null;
  const fmMid = _v77SafeFrameMetrics(bg, el, dur, dur * 0.5, vr);
  const zMul = calcSmartZoomMul(repFace, fmMid, maxBarZ);

  const DEAD_PX = 18, MAX_SPD = 420, EMA = 0.48;
  const pts = []; let curPX = 0, curPY = 0, hasLock = false;
  const sv = _v79ApplyZoomMulTemp(bg, { zoomMul: zMul, softBg: allowSoftBg });
  try {
    for (let j = 0; j < samples.length; j++) {
      const smp = samples[j], fm = _v77SafeFrameMetrics(bg, el, dur, smp.t, vr), dt = j > 0 ? Math.max(0.05, smp.t - samples[j - 1].t) : step;
      let tPX = 0, tPY = 0;
      if (smp.face) { const fp = faceToPan(smp.face, fm); tPX = fp.px; tPY = fp.py; }
      else if (smp.isCut) { tPX = 0; tPY = 0; }
      else if (hasLock) { tPX = Math.round(clamp(curPX, fm.minPX, fm.maxPX)); tPY = Math.round(clamp(curPY, fm.minPY, fm.maxPY)); }
      if (j === 0) { curPX = tPX; curPY = tPY; hasLock = Boolean(smp.face); pts.push({ t: smp.t, px: curPX, py: curPY, c: 0 }); }
      else if (smp.isCut) {
        cutCnt++;
        const preT = +(Math.max(samples[j - 1].t + 0.005, smp.t - 0.018)).toFixed(3);
        pts.push({ t: preT, px: Math.round(clamp(curPX, fm.minPX, fm.maxPX)), py: Math.round(clamp(curPY, fm.minPY, fm.maxPY)), c: 0 });
        curPX = tPX; curPY = tPY; hasLock = Boolean(smp.face);
        pts.push({ t: smp.t, px: curPX, py: curPY, c: 1 });
      } else {
        const dX = tPX - curPX, dY = tPY - curPY, maxS = MAX_SPD * dt;
        curPX = Math.abs(dX) > DEAD_PX ? clamp(curPX + clamp(dX * EMA, -maxS, maxS), fm.minPX, fm.maxPX) : clamp(curPX, fm.minPX, fm.maxPX);
        curPY = Math.abs(dY) > DEAD_PX ? clamp(curPY + clamp(dY * EMA, -maxS, maxS), fm.minPY, fm.maxPY) : clamp(curPY, fm.minPY, fm.maxPY);
        if (smp.face) hasLock = true;
        pts.push({ t: smp.t, px: Math.round(curPX), py: Math.round(curPY), c: 0 });
      }
    }
  } finally {
    _v79RestoreZoomTemp(bg, sv);
  }

  bg[keyName] = {
    on: true, mode: slot, softBg: allowSoftBg, zoomMul: zMul, baseZoomMul: zMul, offX: 0, offY: 0,
    pts: _v77SimplifyFT(pts), cuts: cutCnt, conf: bestConf, found: foundCnt, total: times.length,
    strategy: strat, srcAssetId: bg.assetId, srcTrim: +(bg.trim || 0).toFixed(2)
  };
  bg.ftActive = slot;
  return { ok: true, conf: bestConf, found: foundCnt, total: times.length, cuts: cutCnt };
};

/* Click-Subject Target Lock (Pick Target button or Alt+Click on Canvas) */
function _v89TogglePickTarget() {
  _v89PickTarget = !_v89PickTarget;
  canvas.style.cursor = _v89PickTarget ? 'crosshair' : 'grab';
  renderInsp();
  setStatus(_v89PickTarget ? 'Click directly on any person/subject in the Player to lock tracking onto them!' : 'Target pick cancelled.');
}

function _v89ToggleSoftBg(shId, on) {
  const sh = getShot(shId), bg = sh && getActVar(sh)?.bg;
  if (!bg || !bg.focusTrack) return;
  pushUndo('Soft-BG Fit');
  bg.focusTrack.softBg = Boolean(on);
  scheduleSave();
  _v84RunWithStrategy(sh, 'focus', bg.focusTrack.strategy || 'smart', true);
}

canvas.addEventListener('pointerdown', function (e) {
  if (!_v89PickTarget && !e.altKey) return;
  if (e.button !== 0 || _cropMode || _handMode) return;
  const p = cXY(e), sh = curShotAt(currentT) || getShot(activeShotId), vr = sh && getActVar(sh), bg = vr && vr.bg;
  if (!sh || !bg || !bg.assetId) return;
  const m = mediaPool[bg.assetId], el = m ? (m.prevEl || m.el) : null;
  if (!el) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  _v89PickTarget = false;
  canvas.style.cursor = 'grab';
  const dur = Math.max(0.1, sh.end - sh.start), lt = clamp(currentT - sh.start, 0, dur);
  const act = _v87ActiveLayer(sh);
  const sv = act ? _v79ApplyZoomMulTemp(bg, act) : null;
  const fm = _v77SafeFrameMetrics(bg, el, dur, lt, vr);
  const ev = act ? (_v77EvalFT(act, lt) || { px: 0, py: 0 }) : null;
  const pX = act ? clamp(ev.px + (+act.offX || 0), fm.minPX, fm.maxPX) : evalKF(bg.panX || 0, bg.kfs, 'panX', lt);
  const pY = act ? clamp(ev.py + (+act.offY || 0), fm.minPY, fm.maxPY) : evalKF(bg.panY || 0, bg.kfs, 'panY', lt);
  if (sv) _v79RestoreZoomTemp(bg, sv);
  let u = clamp((p.x - (fm.dx0 + pX * fm.S)) / Math.max(1, fm.dw), 0, 1);
  if (bg.flipX) u = 1 - u;
  const v = clamp((p.y - (fm.dy0 + pY * fm.S)) / Math.max(1, fm.dh), 0, 1);
  bg._ftSeed = { fx: +(fm.cl + u * (1 - fm.cl - fm.cr)).toFixed(3), fy: +(fm.ct + v * (1 - fm.ct - fm.cb)).toFixed(3) };
  const slot = _v81ShotMode(bg) === 'face' ? 'face' : 'focus';
  const strat = (bg[slot === 'focus' ? 'focusTrack' : 'faceTrack']?.strategy) || 'smart';
  _v84RunWithStrategy(sh, slot, strat, true);
}, true);

/* Add Pick Target + Soft-BG Fit controls into Framing Layers Inspector card ($doc()-safe) */
const _v89OrigInsp = renderInsp;
renderInsp = function () {
  _v89OrigInsp();
  if (sel.kind !== 'shot' || activeInspTab !== 'basic') return;
  const card = $doc().querySelector('#inspBody .ft-card');
  const sh = getShot(sel.id), bg = sh && getActVar(sh)?.bg;
  if (!card || !sh || !bg || card.querySelector('.v89-pro')) return;
  const m = _v81ShotMode(bg);
  const box = $doc().createElement('div');
  box.className = 'v89-pro';
  box.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:2px;flex-wrap:wrap';
  box.innerHTML =
    '<button type="button" class="btn-xs ' + (_v89PickTarget ? 'btn-gold' : '') + '" onclick="_v89TogglePickTarget()" title="Click any face/person on the Player (or Alt+Click anytime) to lock tracking onto them">'
    + (_v89PickTarget ? 'Click Subject...' : 'Pick Target (Alt+Click)') + '</button>'
    + (m === 'focus' ? '<label class="chk" style="font-size:.66rem;color:#ffd400"><input type="checkbox" ' + (bg.focusTrack?.softBg ? 'checked' : '') + ' onchange="_v89ToggleSoftBg(\'' + sh.id + '\',this.checked)"/>Soft-BG Pull-Back</label>' : '');
  card.appendChild(box);
};
/* PT_V90_SMART_FOCUS_V2 */
if (typeof _V81_PRESETS !== 'undefined') {
  _V81_PRESETS.face  = { targetY: 0.37, maxHeadW: 0.86, maxHeadH: 0.60, centerBlend: 0.00, profileBias: 0.03, noseGuard: 0.12, headPad: 0.09, label: 'Face' };
  _V81_PRESETS.focus = { targetY: 0.35, maxHeadW: 0.62, maxHeadH: 0.48, centerBlend: 0.14, profileBias: 0.07, noseGuard: 0.14, headPad: 0.10, label: 'Focus' };
}

var _v90AnyObjDet = null, _v90AnyObjBusy = null;
var _v90Cv64 = document.createElement('canvas');
_v90Cv64.width = 64; _v90Cv64.height = 36;
var _v90Ctx64 = _v90Cv64.getContext('2d', { willReadFrequently: true });

async function _v90GetAnyObjDet() {
  if (_v90AnyObjDet) return _v90AnyObjDet;
  if (_v90AnyObjBusy) return _v90AnyObjBusy;
  _v90AnyObjBusy = (async function () {
    await _v78EnsureVision();
    const OD = _v78Mod.ObjectDetector;
    if (!OD) throw new Error('ObjectDetector unavailable');
    const urls = [
      'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite',
      'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite'
    ];
    const tc = document.createElement('canvas'); tc.width = 64; tc.height = 64;
    for (let i = 0; i < urls.length; i++) {
      let d = null;
      try {
        setStatus('Loading 80-class Smart Object model (first time only)...');
        d = await OD.createFromOptions(_v78Wasm, {
          baseOptions: { modelAssetPath: urls[i], delegate: 'CPU' },
          runningMode: 'IMAGE',
          scoreThreshold: 0.24,
          maxResults: 8
        });
        d.detect(tc);
        _v90AnyObjDet = d;
        return d;
      } catch (e) {
        try { if (d && d.close) d.close(); } catch {}
      }
    }
    throw new Error('Could not load object model');
  })();
  _v90AnyObjBusy.catch(() => { _v90AnyObjBusy = null; });
  return _v90AnyObjBusy;
}

function _v90BuildField64(el, prevL) {
  try {
    const W = 64, H = 36;
    _v90Ctx64.drawImage(el, 0, 0, W, H);
    const d = _v90Ctx64.getImageData(0, 0, W, H).data;
    const L = new Float32Array(W * H), E = new Float32Array(W * H), M = new Float32Array(W * H);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      L[p] = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114);
      if (prevL) M[p] = Math.abs(L[p] - prevL[p]);
    }
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const idx = y * W + x;
        E[idx] = Math.abs(L[idx + 1] - L[idx - 1]) + Math.abs(L[idx + W] - L[idx - W]);
      }
    }
    return { W, H, L, E, M };
  } catch { return null; }
}

function _v90BoxStats(fld, fx, fy, bw, bh) {
  if (!fld) return { sharp: 12, mot: 0 };
  const x0 = clamp(Math.floor((fx - bw * 0.5) * fld.W), 1, fld.W - 2);
  const x1 = clamp(Math.ceil((fx + bw * 0.5) * fld.W), x0 + 1, fld.W - 1);
  const y0 = clamp(Math.floor((fy - bh * 0.5) * fld.H), 1, fld.H - 2);
  const y1 = clamp(Math.ceil((fy + bh * 0.5) * fld.H), y0 + 1, fld.H - 1);
  let eSum = 0, mSum = 0, cnt = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const idx = y * fld.W + x;
      eSum += fld.E[idx];
      mSum += fld.M[idx];
      cnt++;
    }
  }
  return { sharp: cnt ? (eSum / cnt) : 12, mot: cnt ? (mSum / cnt) : 0 };
}

function _v90SaliencyCands(fld) {
  if (!fld) return [];
  const cells = [], gxN = 8, gyN = 5, cw = Math.floor(fld.W / gxN), ch = Math.floor(fld.H / gyN);
  for (let gy = 0; gy < gyN; gy++) {
    for (let gx = 0; gx < gxN; gx++) {
      let eS = 0, mS = 0, lMin = 255, lMax = 0, n = 0;
      for (let dy = 0; dy < ch; dy++) {
        for (let dx = 0; dx < cw; dx++) {
          const x = gx * cw + dx, y = gy * ch + dy;
          if (x <= 1 || x >= fld.W - 2 || y <= 1 || y >= fld.H - 2) continue;
          const idx = y * fld.W + x, lv = fld.L[idx];
          eS += fld.E[idx]; mS += fld.M[idx];
          if (lv < lMin) lMin = lv; if (lv > lMax) lMax = lv;
          n++;
        }
      }
      if (!n) continue;
      const fx = (gx + 0.5) / gxN, fy = (gy + 0.5) / gyN;
      const ctr = 1 - Math.hypot(fx - 0.5, fy - 0.45) * 0.7;
      const sc = (eS / n) * 1.45 + (mS / n) * 1.15 + (lMax - lMin) * 0.18 + ctr * 6;
      cells.push({
        fx, fy, noseX: fx, bw: 0.26, bh: 0.34, turn: 0, conf: 0.42,
        sharp: eS / n, mot: mS / n, kind: 'saliency', score: sc
      });
    }
  }
  cells.sort((a, b) => b.score - a.score);
  const out = [];
  for (let i = 0; i < cells.length && out.length < 3; i++) {
    if (out.every(o => Math.hypot(o.fx - cells[i].fx, o.fy - cells[i].fy) > 0.26)) out.push(cells[i]);
  }
  return out;
}

function _v90ListAllObjects(det, el, filterStr) {
  const sz = _v84PrepCanvas(_v84CvObj, el, 640, filterStr);
  if (!sz) return [];
  const res = det.detect(_v84CvObj);
  const list = (res && Array.isArray(res.detections)) ? res.detections : [];
  const out = [];
  list.forEach(d => {
    const cat = d.categories && d.categories[0] ? d.categories[0] : null;
    if (!cat) return;
    const cls = String(cat.categoryName || 'object').toLowerCase();
    const bb = d.boundingBox || { width: 0, height: 0, originX: 0, originY: 0 };
    const bwN = clamp(bb.width / sz.cw, 0.04, 1), bhN = clamp(bb.height / sz.ch, 0.06, 1);
    const isPers = (cls === 'person');
    out.push({
      fx: clamp((bb.originX + bb.width * 0.5) / sz.cw, 0, 1),
      fy: clamp((bb.originY + bb.height * (isPers ? 0.24 : 0.46)) / sz.ch, 0, 1),
      noseX: clamp((bb.originX + bb.width * 0.5) / sz.cw, 0, 1),
      bw: clamp(isPers ? bwN * 0.42 : bwN * 0.55, 0.05, 0.9),
      bh: clamp(isPers ? bhN * 0.26 : bhN * 0.55, 0.05, 0.9),
      rawBW: bwN, rawBH: bhN,
      turn: 0, conf: cat.score || 0.3,
      objClass: cls, kind: isPers ? 'person' : 'object',
      score: (bwN * bhN) * Math.pow(Math.max(0.15, cat.score || 0.3), 1.2) * (isPers ? 1.45 : 0.8)
    });
  });
  return out.sort((a, b) => b.score - a.score);
}

/* Extended frame detector: Faces + Poses + 80-class Objects + Sharpness + Saliency (cached!) */
async function _v90GetRichFrame(el, ck, prevFld, needHeavy) {
  let rec = _v89DetCache.get(ck);
  if (!rec) {
    rec = { sig: _v89CaptureHistSig(el), bars: _v82DetectCinemaBars(el), faces: null, facesEnh: null, poses: null, persons: null, objects: null, fld: null, sal: null };
    _v89CachePut(ck, rec);
  }
  if (!rec.fld) {
    rec.fld = _v90BuildField64(el, prevFld ? prevFld.L : null);
    rec.sal = _v90SaliencyCands(rec.fld);
  }
  if (!rec.faces) {
    const det = await _v78GetMainDet();
    rec.faces = _v84ListFaces(det, el, 'none');
    if (!rec.faces.length || rec.faces[0].conf < 0.36) {
      const enh = _v84ListFaces(det, el, 'brightness(165%) contrast(132%)');
      if (enh.length && (!rec.faces.length || enh[0].conf > rec.faces[0].conf)) rec.facesEnh = enh;
    }
  }
  const hasGoodFace = Boolean((rec.faces[0] && rec.faces[0].conf >= 0.48) || (rec.facesEnh && rec.facesEnh[0] && rec.facesEnh[0].conf >= 0.52));
  if (needHeavy || !hasGoodFace) {
    if (!rec.poses) {
      try {
        const pl = await _v84GetPoseDet();
        rec.poses = _v84ListPoses(pl, el, 'none');
        if (!rec.poses.length) rec.poses = _v84ListPoses(pl, el, 'brightness(145%) contrast(125%)');
      } catch { rec.poses = []; }
    }
    if (!rec.objects) {
      try {
        const od = await _v90GetAnyObjDet();
        rec.objects = _v90ListAllObjects(od, el, 'none');
        if (!rec.objects.length) rec.objects = _v90ListAllObjects(od, el, 'brightness(145%) contrast(125%)');
        rec.persons = rec.objects.filter(o => o.kind === 'person');
      } catch { rec.objects = []; rec.persons = []; }
    }
  }
  return rec;
}

/* Build ranked candidate list per frame with Skull-Center + Sharpness + Motion + Pose fusion */
function _v90BuildFrameCands(rec, strat) {
  const faces = (rec.faces && rec.faces.length) ? rec.faces : (rec.facesEnh || []);
  const facesAlt = (rec.facesEnh && rec.facesEnh.length) ? rec.facesEnh : faces;
  const poses = rec.poses || [];
  const objs = rec.objects || [];
  const pers = objs.filter(o => o.kind === 'person');
  const fld = rec.fld;
  const out = [];

  const addCand = (base, wMul, tag) => {
    const c = Object.assign({}, base);
    const st = _v90BoxStats(fld, c.fx, c.fy, c.bw, c.bh);
    c.sharp = st.sharp;
    c.mot = st.mot;
    /* Strong foreground sharpness & subtle motion bonus suppresses blurry background extras! */
    const sharpW = 0.38 + clamp(st.sharp / 22, 0, 1.9);
    const motW = 1 + clamp(st.mot / 28, 0, 0.35);
    const areaW = Math.pow(clamp(c.bw * c.bh, 0.002, 0.5), 0.38);
    c.qScore = (c.conf || 0.4) * areaW * sharpW * motW * wMul;
    c.tag = tag || c.kind;
    out.push(c);
    return c;
  };

  if (strat === 'person') {
    pers.forEach(p => addCand(p, 2.2, 'person'));
    objs.filter(o => o.kind === 'object').forEach(o => addCand(o, 1.2, o.objClass));
  } else if (strat === 'pose') {
    poses.forEach(p => addCand(p, 2.2, 'pose'));
    pers.forEach(p => addCand(p, 1.4, 'person'));
  } else if (strat === 'bright') {
    facesAlt.forEach(f => addCand(f, 2.1, 'face'));
    poses.forEach(p => addCand(p, 1.5, 'pose'));
    pers.forEach(p => addCand(p, 1.3, 'person'));
  } else {
    faces.forEach((f, idx) => {
      const fCopy = Object.assign({}, f);
      /* Fuse closest pose for true skull/ear extent + torso anchor */
      const nearPose = poses.find(p => Math.abs(p.fx - fCopy.fx) < 0.22 && Math.abs(p.fy - fCopy.fy) < 0.30);
      if (nearPose) {
        fCopy.bodyFX = nearPose.fx;
        fCopy.bodyFY = nearPose.fy;
        fCopy.poseBW = nearPose.bw;
      } else {
        const nearPers = pers.find(p => Math.abs(p.fx - fCopy.fx) < 0.24);
        if (nearPers) { fCopy.bodyFX = nearPers.fx; fCopy.bodyFY = nearPers.fy; }
      }
      addCand(fCopy, idx === 0 ? 2.4 : 2.1, 'face');
    });
    poses.forEach(p => {
      if (!faces.some(f => Math.abs(f.fx - p.fx) < 0.14 && Math.abs(f.fy - p.fy) < 0.20)) {
        addCand(p, 1.65, 'pose');
      }
    });
    pers.forEach(p => {
      if (!out.some(e => Math.abs(e.fx - p.fx) < 0.16 && Math.abs(e.fy - p.fy) < 0.24)) {
        addCand(p, 1.5, 'person');
      }
    });
    objs.filter(o => o.kind === 'object').forEach(o => addCand(o, 0.95, o.objClass));
  }
  (rec.sal || []).forEach(s => addCand(s, 0.45, 'saliency'));
  out.sort((a, b) => b.qScore - a.qScore);
  return out;
}

/* True Skull Extent & Head-Bounds Guard so rear skull / ears NEVER slice off the frame edge */