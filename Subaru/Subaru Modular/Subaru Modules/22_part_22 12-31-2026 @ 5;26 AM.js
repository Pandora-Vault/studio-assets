function _v90ComputeHeadTarget(cand, bg, fm, slot, style) {
  const preset = _V81_PRESETS[slot] || _V81_PRESETS.focus;
  const turn = +cand.turn || 0;
  const bw = Math.max(0.04, +cand.bw || 0.12);

  let leftExt = bw * 0.72, rightExt = bw * 0.72;
  if (cand.kind === 'face' || cand.kind === 'face+pose' || cand.kind === 'face+person') {
    if (turn >= 0.15) { leftExt = bw * (0.74 + 0.50 * turn); rightExt = bw * (0.68 - 0.14 * turn); }
    else if (turn <= -0.15) { leftExt = bw * (0.68 - 0.14 * (-turn)); rightExt = bw * (0.74 + 0.50 * (-turn)); }
    else { leftExt = bw * 0.75; rightExt = bw * 0.75; }
  }
  const uRawL = clamp(cand.fx - leftExt, 0, 1), uRawR = clamp(cand.fx + rightExt, 0, 1);
  const skullMid = (uRawL + uRawR) * 0.5;

  let fxUse = skullMid;
  if (slot === 'focus' && cand.bodyFX !== undefined && style !== 'center') {
    fxUse = skullMid * 0.72 + cand.bodyFX * 0.28;
  }
  if (style === 'body' && cand.bodyFX !== undefined) fxUse = skullMid * 0.52 + cand.bodyFX * 0.48;

  let u = clamp((fxUse - fm.cl) / Math.max(0.05, 1 - fm.cl - fm.cr), 0, 1);
  let uL = clamp((uRawL - fm.cl) / Math.max(0.05, 1 - fm.cl - fm.cr), 0, 1);
  let uR = clamp((uRawR - fm.cl) / Math.max(0.05, 1 - fm.cl - fm.cr), 0, 1);
  let uNose = clamp(((cand.noseX !== undefined ? cand.noseX : cand.fx) - fm.cl) / Math.max(0.05, 1 - fm.cl - fm.cr), 0, 1);
  const v = clamp((cand.fy - fm.ct) / Math.max(0.05, 1 - fm.ct - fm.cb), 0, 1);

  let visTurn = turn;
  if (bg.flipX) {
    u = 1 - u; const tmpL = uL; uL = 1 - uR; uR = 1 - tmpL;
    uNose = 1 - uNose; visTurn = -visTurn;
  }

  let targetX = 0.5;
  if (style === 'leadL') targetX = 0.36;
  else if (style === 'leadR') targetX = 0.64;
  else if (style !== 'center') targetX = clamp(0.5 - preset.profileBias * visTurn, 0.40, 0.60);

  let px = 0;
  if (fm.canPanX) {
    let wantPX = (fm.W * targetX - (fm.dx0 + u * fm.dw)) / fm.S;
    /* Head-Bounds Guard: keep entire skull [uL..uR] cleanly inside frame margins! */
    const pad = fm.W * (preset.headPad || 0.09);
    const headScrW = (uR - uL) * fm.dw;
    if (headScrW <= fm.W - 2 * pad) {
      const scrL = fm.dx0 + wantPX * fm.S + uL * fm.dw;
      const scrR = fm.dx0 + wantPX * fm.S + uR * fm.dw;
      if (scrL < pad) wantPX += (pad - scrL) / fm.S;
      else if (scrR > fm.W - pad) wantPX -= (scrR - (fm.W - pad)) / fm.S;
    }
    const guard = preset.noseGuard || 0.14;
    const noseScr = fm.dx0 + wantPX * fm.S + uNose * fm.dw;
    if (visTurn > 0.15 && noseScr > fm.W * (1 - guard)) wantPX -= (noseScr - fm.W * (1 - guard)) / fm.S;
    else if (visTurn < -0.15 && noseScr < fm.W * guard) wantPX += (fm.W * guard - noseScr) / fm.S;
    px = Math.round(clamp(wantPX, fm.minPX, fm.maxPX));
  }
  const py = fm.canPanY ? Math.round(clamp((fm.H * preset.targetY - (fm.dy0 + v * fm.dh)) / fm.S, fm.minPY, fm.maxPY)) : 0;
  return { px, py, u: fxUse, v: cand.fy };
}

/* Bidirectional zero-lag smoother inside each scene */
function _v90SmoothScenePoints(rawPts, fmArr) {
  if (rawPts.length <= 2) return rawPts;
  const n = rawPts.length;
  const fwdX = new Float64Array(n), fwdY = new Float64Array(n);
  const bwdX = new Float64Array(n), bwdY = new Float64Array(n);
  fwdX[0] = rawPts[0].px; fwdY[0] = rawPts[0].py;
  for (let i = 1; i < n; i++) {
    const dt = Math.max(0.04, rawPts[i].t - rawPts[i - 1].t), maxS = 440 * dt;
    const dx = rawPts[i].px - fwdX[i - 1], dy = rawPts[i].py - fwdY[i - 1];
    fwdX[i] = Math.abs(dx) > 14 ? fwdX[i - 1] + clamp(dx * 0.52, -maxS, maxS) : fwdX[i - 1];
    fwdY[i] = Math.abs(dy) > 14 ? fwdY[i - 1] + clamp(dy * 0.52, -maxS, maxS) : fwdY[i - 1];
  }
  bwdX[n - 1] = rawPts[n - 1].px; bwdY[n - 1] = rawPts[n - 1].py;
  for (let i = n - 2; i >= 0; i--) {
    const dt = Math.max(0.04, rawPts[i + 1].t - rawPts[i].t), maxS = 440 * dt;
    const dx = rawPts[i].px - bwdX[i + 1], dy = rawPts[i].py - bwdY[i + 1];
    bwdX[i] = Math.abs(dx) > 14 ? bwdX[i + 1] + clamp(dx * 0.52, -maxS, maxS) : bwdX[i + 1];
    bwdY[i] = Math.abs(dy) > 14 ? bwdY[i + 1] + clamp(dy * 0.52, -maxS, maxS) : bwdY[i + 1];
  }
  return rawPts.map((p, i) => {
    const fm = fmArr[i];
    const sx = (fwdX[i] + bwdX[i]) * 0.5, sy = (fwdY[i] + bwdY[i]) * 0.5;
    return { t: p.t, px: Math.round(clamp(sx, fm.minPX, fm.maxPX)), py: Math.round(clamp(sy, fm.minPY, fm.maxPY)), c: p.c };
  });
}

/* Cluster frame candidates inside a scene into continuous Subject Tracks */
function _v90ClusterSceneTracks(sceneFrames, seedXY) {
  const tracks = [];
  sceneFrames.forEach((fr, fi) => {
    const used = new Set();
    tracks.forEach(tr => {
      const last = tr.last;
      let best = null, bDist = 0.24;
      fr.cands.forEach((c, ci) => {
        if (used.has(ci)) return;
        const d = Math.hypot(c.fx - last.fx, c.fy - last.fy);
        if (d < bDist) { bDist = d; best = { c, ci }; }
      });
      if (best) {
        used.add(best.ci);
        tr.frames[fi] = best.c;
        tr.last = best.c;
        tr.sumQ += best.c.qScore;
        tr.cnt++;
      }
    });
    fr.cands.forEach((c, ci) => {
      if (used.has(ci)) return;
      const tr = { frames: new Array(sceneFrames.length).fill(null), last: c, sumQ: c.qScore, cnt: 1 };
      tr.frames[fi] = c;
      tracks.push(tr);
    });
  });

  tracks.forEach(tr => {
    const first = tr.frames.find(Boolean) || tr.last;
    let cur = first;
    for (let i = 0; i < tr.frames.length; i++) {
      if (tr.frames[i]) cur = tr.frames[i];
      else tr.frames[i] = cur;
    }
    const cov = tr.cnt / Math.max(1, sceneFrames.length);
    let seedW = 1;
    if (seedXY) {
      const d = Math.hypot(first.fx - seedXY.fx, first.fy - seedXY.fy);
      seedW = Math.exp(-d * 4.2);
    }
    tr.rankScore = (tr.sumQ / Math.max(1, tr.cnt)) * (0.45 + 0.55 * cov) * seedW;
  });
  return tracks.sort((a, b) => b.rankScore - a.rankScore);
}

/* Gather frame samples for a time range [tStart .. tEnd] using cache */
async function _v90SampleRange(sh, bg, m, el, tStart, tEnd, strat, needHeavy, onProgress) {
  const dur = Math.max(0.1, sh.end - sh.start);
  const span = Math.max(0.05, tEnd - tStart);
  const step = span <= 1.2 ? Math.max(0.1, span / 8) : Math.max(0.13, span / 44);
  const times = [];
  for (let lt = tStart; lt < tEnd - 0.03; lt += step) times.push(+lt.toFixed(3));
  if (!times.length || times[times.length - 1] < tEnd - 0.04) times.push(+(Math.max(tStart, tEnd - 0.03)).toFixed(3));

  const origVidT = el.currentTime || 0;
  const frames = [];
  let prevSig = null, prevFld = null, maxBarZ = 1.0;

  for (let i = 0; i < times.length; i++) {
    const tLoc = times[i];
    if (onProgress) onProgress(i + 1, times.length);
    let srcT = 0;
    if (m.kind === 'video') {
      const spd = +bg.speed || 1;
      const rLT = (bg.ramp && bg.ramp !== 'flat' && typeof evalRampFrac === 'function') ? (evalRampFrac(clamp(tLoc / dur, 0, 1), bg.ramp) * dur) : tLoc;
      srcT = clamp(rLT * spd + (bg.trim || 0), 0, Math.max(0, (m.dur || 1) - 0.06));
    }
    const ck = _v89CacheKey(bg.assetId, srcT);
    const cached = _v89DetCache.get(ck);
    if (!cached && m.kind === 'video') await _v74SeekEl(el, srcT);
    const rec = await _v90GetRichFrame(el, ck, prevFld, needHeavy);
    if (rec.bars && rec.bars.needZ > maxBarZ) maxBarZ = rec.bars.needZ;
    const isCut = (i > 0 && _v89IsCut(prevSig, rec.sig));
    prevSig = rec.sig; prevFld = rec.fld;
    const cands = _v90BuildFrameCands(rec, strat);
    frames.push({ t: tLoc, isCut, cands, rec });
  }
  if (m.kind === 'video') await _v74SeekEl(el, clamp(origVidT, 0, Math.max(0, (m.dur || 1) - 0.05)));
  return { frames, maxBarZ };
}

/* Override _v81ScanSlot: 15x smarter Scene-Clustered Ensemble first-try framing */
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

  const { frames, maxBarZ } = await _v90SampleRange(sh, bg, m, el, 0, dur, strat, slot === 'focus' || strat !== 'smart', onProgress);
  if (!frames.length) return { ok: false, reason: 'no_face' };

  /* Split into scenes at detected cuts */
  const scenes = [];
  let curSc = [frames[0]];
  for (let i = 1; i < frames.length; i++) {
    if (frames[i].isCut) { scenes.push(curSc); curSc = [frames[i]]; }
    else curSc.push(frames[i]);
  }
  scenes.push(curSc);

  const sceneWins = scenes.map(sc => {
    const trks = _v90ClusterSceneTracks(sc, seedXY);
    return trks[0] ? trks[0].frames : sc.map(f => f.cands[0] || { fx: 0.5, fy: 0.45, bw: 0.2, bh: 0.25, turn: 0, conf: 0.3, kind: 'center' });
  });

  /* Compute zoomMul across all winning subjects */
  const allHeads = [].concat(...sceneWins).filter(c => c && c.bw).sort((a, b) => a.bw - b.bw);
  const repFace = allHeads.length ? allHeads[Math.floor(allHeads.length * 0.7)] : null;
  const fmMid = _v77SafeFrameMetrics(bg, el, dur, dur * 0.5, vr);
  const baseZ = Math.max(0.5, (+bg.zoom || 1));
  const minCoverZ = allowSoftBg ? 0.55 : Math.max(1.0, (slot === 'focus' ? (maxBarZ || 1.0) : 1.0));
  const minMul = Math.max(0.45, minCoverZ / baseZ);
  let zMul = Math.max(1.0, minMul);
  if (repFace) {
    const thW = repFace.bw * 1.38 * fmMid.dw, thH = (repFace.bh || repFace.bw) * 1.55 * fmMid.dh;
    const mW = (thW / Math.max(1, fmMid.W)) > preset.maxHeadW ? (preset.maxHeadW / (thW / fmMid.W)) : 1.0;
    const mH = (thH / Math.max(1, fmMid.H)) > preset.maxHeadH ? (preset.maxHeadH / (thH / fmMid.H)) : 1.0;
    let wM = Math.min(mW, mH);
    if (baseZ * wM < minCoverZ) wM = minCoverZ / baseZ;
    zMul = +clamp(wM, minMul, 1.15).toFixed(3);
  }

  /* Smooth each scene independently with zero-lag filter & sharp cut boundaries */
  const sv = _v79ApplyZoomMulTemp(bg, { zoomMul: zMul, softBg: allowSoftBg });
  let finalPts = [];
  let foundCnt = 0, bestConf = 0;
  try {
    scenes.forEach((sc, si) => {
      const win = sceneWins[si];
      const rawPts = [], fmArr = [];
      sc.forEach((fr, fi) => {
        const c = win[fi];
        if (c.kind !== 'saliency' && c.kind !== 'center') foundCnt++;
        if ((c.conf || 0) > bestConf) bestConf = c.conf || 0;
        const fm = _v77SafeFrameMetrics(bg, el, dur, fr.t, vr);
        const tgt = _v90ComputeHeadTarget(c, bg, fm, slot, slot === 'focus' ? 'body' : 'center');
        rawPts.push({ t: fr.t, px: tgt.px, py: tgt.py, c: (si > 0 && fi === 0) ? 1 : 0 });
        fmArr.push(fm);
      });
      const sm = _v90SmoothScenePoints(rawPts, fmArr);
      if (si > 0 && finalPts.length && sm.length) {
        const lastP = finalPts[finalPts.length - 1];
        const preT = +(Math.max(lastP.t + 0.005, sm[0].t - 0.018)).toFixed(3);
        finalPts.push({ t: preT, px: lastP.px, py: lastP.py, c: 0 });
      }
      finalPts = finalPts.concat(sm);
    });
  } finally {
    _v79RestoreZoomTemp(bg, sv);
  }

  bg[keyName] = {
    on: true, mode: slot, softBg: allowSoftBg, zoomMul: zMul, baseZoomMul: zMul, offX: 0, offY: 0,
    pts: _v77SimplifyFT(finalPts), cuts: Math.max(0, scenes.length - 1), conf: bestConf || 0.45,
    found: Math.max(1, foundCnt), total: frames.length, strategy: strat,
    tried: [], srcAssetId: bg.assetId, srcTrim: +(bg.trim || 0).toFixed(2)
  };
  bg.ftActive = slot;
  return { ok: true, conf: bestConf || 0.45, found: Math.max(1, foundCnt), total: frames.length, cuts: Math.max(0, scenes.length - 1) };
};

/* Instant Scene-Scoped Refresh with Top-5 Memory */
function _v90FindSceneBounds(pts, lt) {
  if (!pts || !pts.length) return { s: 0, e: 9999, idx: 0, total: 1 };
  const cuts = [0];
  pts.forEach(p => { if (p.c) cuts.push(p.t); });
  cuts.push(9999);
  for (let i = 0; i < cuts.length - 1; i++) {
    if (lt >= cuts[i] - 0.02 && lt < cuts[i + 1]) return { s: cuts[i], e: cuts[i + 1], idx: i, total: cuts.length - 1 };
  }
  return { s: cuts[cuts.length - 2], e: 9999, idx: cuts.length - 2, total: cuts.length - 1 };
}

async function _v90RefreshScene(sh, slot, allScenes) {
  const vr = sh && getActVar(sh), bg = vr && vr.bg;
  if (!bg || !bg.assetId) return;
  const keyName = slot === 'focus' ? 'focusTrack' : 'faceTrack';
  const tr = bg[keyName];
  if (!tr || !Array.isArray(tr.pts) || !tr.pts.length || _v83IsTrackStale(bg, tr)) {
    return _v81Run(slot, false, true);
  }
  const m = mediaPool[bg.assetId], el = m ? (m.el || m.prevEl) : null;
  if (!el) return;

  const dur = Math.max(0.1, sh.end - sh.start);
  const ltNow = clamp(currentT - sh.start, 0, dur);
  const scB = allScenes ? { s: 0, e: dur, idx: 0, total: 1 } : _v90FindSceneBounds(tr.pts, ltNow);
  const scStart = Math.max(0, scB.s), scEnd = Math.min(dur, scB.e);

  /* Snapshot current scene's framing into recent-5 memory before switching */
  tr.tried = Array.isArray(tr.tried) ? tr.tried : [];
  const svNow = _v79ApplyZoomMulTemp(bg, tr);
  const fmNow = _v77SafeFrameMetrics(bg, el, dur, ltNow, vr);
  const evNow = _v77EvalFT(tr, ltNow) || { px: 0, py: 0 };
  const curPX = clamp(evNow.px + (+tr.offX || 0), fmNow.minPX, fmNow.maxPX);
  const curPY = clamp(evNow.py + (+tr.offY || 0), fmNow.minPY, fmNow.maxPY);
  let curU = clamp(((fmNow.W * 0.5 - (fmNow.dx0 + curPX * fmNow.S)) / Math.max(1, fmNow.dw)), 0, 1);
  if (bg.flipX) curU = 1 - curU;
  curU = clamp(fmNow.cl + curU * (1 - fmNow.cl - fmNow.cr), 0, 1);
  const curV = clamp(fmNow.ct + ((fmNow.H * 0.36 - (fmNow.dy0 + curPY * fmNow.S)) / Math.max(1, fmNow.dh)) * (1 - fmNow.ct - fmNow.cb), 0, 1);
  if (svNow) _v79RestoreZoomTemp(bg, svNow);

  const curSig = { u: +curU.toFixed(3), v: +curV.toFixed(3), z: +(+tr.zoomMul || 1).toFixed(2) };
  if (!tr.tried.length || Math.hypot((tr.tried[tr.tried.length - 1].u - curSig.u) * 3, (tr.tried[tr.tried.length - 1].v - curSig.v) * 2) > 0.06) {
    tr.tried.push(curSig);
    if (tr.tried.length > 5) tr.tried.shift();
  }

  _v81SetBusy(true);
  try {
    await _v78GetMainDet();
    const { frames } = await _v90SampleRange(sh, bg, m, el, scStart, scEnd, 'smart', true, null);
    if (!frames.length) return;
    const trks = _v90ClusterSceneTracks(frames, null);

    /* Generate distinct real hypotheses across tracks & framing styles */
    const hyps = [];
    const baseZ = Math.max(0.5, +bg.zoom || 1);
    const minMul = Math.max(0.5, 1.0 / baseZ);
    const styles = slot === 'focus' ? ['body', 'center', 'leadL', 'leadR'] : ['center', 'leadL', 'leadR'];

    trks.slice(0, 4).forEach((tk, ti) => {
      styles.forEach((st, si) => {
        hyps.push({
          label: '#' + (ti + 1) + ' ' + (tk.last.objClass || tk.last.kind || 'Subject') + ' (' + st + ')',
          frames: tk.frames, style: st, zMul: tr.zoomMul || 1,
          baseScore: tk.rankScore * (si === 0 ? 1.0 : 0.88)
        });
      });
      if (tr.zoomMul > minMul + 0.04) {
        hyps.push({
          label: '#' + (ti + 1) + ' Wide Pull-Back',
          frames: tk.frames, style: 'body', zMul: +Math.max(minMul, (tr.zoomMul || 1) * 0.84).toFixed(3),
          baseScore: tk.rankScore * 0.92
        });
      }
    });
    hyps.push({
      label: 'Center Frame (0,0)',
      frames: frames.map(() => ({ fx: 0.5, fy: 0.45, bw: 0.25, bh: 0.3, turn: 0, conf: 0.3, kind: 'center' })),
      style: 'center', zMul: minMul, baseScore: 0.15
    });

    /* Find frame index nearest currentT inside this scene */
    let nearI = 0, bTD = 999;
    frames.forEach((fr, fi) => { const d = Math.abs(fr.t - ltNow); if (d < bTD) { bTD = d; nearI = fi; } });

    /* Score each hypothesis & strongly repel anything close to the last 5 tried spots */
    let bestH = hyps[0], bestScore = -1;
    hyps.forEach(h => {
      const cand = h.frames[nearI] || h.frames[0];
      const svH = _v79ApplyZoomMulTemp(bg, { zoomMul: h.zMul, softBg: tr.softBg });
      const fmH = _v77SafeFrameMetrics(bg, el, dur, frames[nearI].t, vr);
      const tgt = _v90ComputeHeadTarget(cand, bg, fmH, slot, h.style);
      if (svH) _v79RestoreZoomTemp(bg, svH);
      h.sig = { u: +tgt.u.toFixed(3), v: +tgt.v.toFixed(3), z: +(+h.zMul || 1).toFixed(2) };

      let minDist = 99;
      tr.tried.forEach(prev => {
        const d = Math.hypot((h.sig.u - prev.u) * 3.2, (h.sig.v - prev.v) * 2.2, (h.sig.z - prev.z) * 1.4);
        if (d < minDist) minDist = d;
      });
      const penalty = minDist < 0.24 ? (0.015 * Math.max(0.05, minDist / 0.24)) : 1.0;
      const sc = h.baseScore * penalty;
      if (sc > bestScore) { bestScore = sc; bestH = h; }
    });

    /* Build smoothed trajectory ONLY for this scene */
    const svB = _v79ApplyZoomMulTemp(bg, { zoomMul: bestH.zMul, softBg: tr.softBg });
    let scPts = [];
    try {
      const rawPts = [], fmArr = [];
      frames.forEach((fr, fi) => {
        const fm = _v77SafeFrameMetrics(bg, el, dur, fr.t, vr);
        const tgt = _v90ComputeHeadTarget(bestH.frames[fi], bg, fm, slot, bestH.style);
        rawPts.push({ t: fr.t, px: tgt.px, py: tgt.py, c: (scB.idx > 0 && fi === 0) ? 1 : 0 });
        fmArr.push(fm);
      });
      scPts = _v90SmoothScenePoints(rawPts, fmArr);
    } finally {
      if (svB) _v79RestoreZoomTemp(bg, svB);
    }

    pushUndo('Refresh ' + slot.toUpperCase() + ' Scene');
    state.faceTrackGlobal = true; state.ftGlobal = 'on'; bg.ftActive = slot;
    tr.zoomMul = bestH.zMul; tr.offX = 0; tr.offY = 0;

    if (scB.total <= 1 || allScenes) {
      tr.pts = _v77SimplifyFT(scPts);
    } else {
      const before = tr.pts.filter(p => p.t < scStart - 0.025);
      const after = tr.pts.filter(p => p.t > scEnd + 0.01);
      if (before.length && scPts.length) {
        const lp = before[before.length - 1];
        before.push({ t: +(Math.max(lp.t + 0.005, scPts[0].t - 0.018)).toFixed(3), px: lp.px, py: lp.py, c: 0 });
      }
      tr.pts = _v77SimplifyFT(before.concat(scPts).concat(after));
    }

    scheduleSave(); _v81SyncHeader(); renderTimeline(); renderInsp(); reqRender();
    setStatus(slot.toUpperCase() + ': ' + bestH.label + (scB.total > 1 && !allScenes ? (' | Scene ' + (scB.idx + 1) + '/' + scB.total + ' (others untouched)') : '') + ' | Mem ' + tr.tried.length + '/5');
  } catch (err) {
    setStatus('Refresh error: ' + (err.message || err));
  } finally {
    _v81SetBusy(false);
  }
}

/* Route single-shot Refresh (cycle button) to instant diverse _v90RefreshScene */
_v83Redo = function (slot, allShots) {
  if (allShots) return _v86CycleAll(slot);
  const sh = curShotAt(currentT) || getShot(activeShotId);
  if (!sh) return;
  _v90RefreshScene(sh, slot, false);
};

/* Clear 5-try memory when clicking Reset */
const _v90OrigResetSame = _v85ResetSame;
_v85ResetSame = function (slot) {
  const sh = curShotAt(currentT) || getShot(activeShotId), bg = sh && getActVar(sh)?.bg;
  const tr = bg && bg[slot === 'focus' ? 'focusTrack' : 'faceTrack'];
  if (tr && !((+tr.offX || 0) || (+tr.offY || 0))) tr.tried = [];
  return _v90OrigResetSame(slot);
};

/* Update Inspector tooltip + add Re-Roll All Scenes button for multi-cut shots */
const _v90OrigInsp = renderInsp;
renderInsp = function () {
  _v90OrigInsp();
  if (sel.kind !== 'shot' || activeInspTab !== 'basic') return;
  const card = $doc().querySelector('#inspBody .ft-card');
  const sh = getShot(sel.id), bg = sh && getActVar(sh)?.bg;
  if (!card || !sh || !bg) return;
  const m = _v81ShotMode(bg), slot = (m === 'focus' || m === 'face') ? m : (_v81HasTrack(bg, 'focus') ? 'focus' : 'face');
  const tr = slot === 'focus' ? bg.focusTrack : bg.faceTrack;
  const pro = card.querySelector('.v89-pro');
  if (pro && tr && !pro.querySelector('[data-v90allsc]')) {
    if (tr.cuts > 0) {
      const b = $doc().createElement('button');
      b.type = 'button'; b.className = 'btn-xs'; b.dataset.v90allsc = '1';
      b.textContent = 'New Full Shot';
      b.title = 'Re-roll all ' + (tr.cuts + 1) + ' scenes in this shot instead of only the current scene';
      b.onclick = () => _v90RefreshScene(sh, slot, true);
      pro.appendChild(b);
    }
    if (tr.tried?.length) {
      const sp = $doc().createElement('span');
      sp.className = 'mut'; sp.style.fontSize = '.62rem';
      sp.textContent = 'Tried ' + tr.tried.length + '/5';
      pro.appendChild(sp);
    }
  }
};

if ($('faceRedoBtn')) $('faceRedoBtn').title = 'Instant diverse new FACE framing for current scene (remembers last 5; keeps other scenes untouched)';
if ($('focusRedoBtn')) $('focusRedoBtn').title = 'Instant diverse new FOCUS framing for current scene (remembers last 5; keeps other scenes untouched)';
/* PT_V91_POLISH_PERF_HYGIENE */
/* 1. Slimmer Undo clones (cap 45, omit duplicate rawSrt string) */
pushUndo = function (lbl) {
  const sn = clone(state);
  if (sn.subCfg) sn.subCfg.rawSrt = '';
  undoStack.push(sn);
  undoLbls.push(lbl || 'Edit');
  if (undoStack.length > 45) { undoStack.shift(); undoLbls.shift(); }
  _dirtyPack = true;
  updDirtyDot();
  redoStack = []; redoLbls = [];
  updUndoUI();
  scheduleSave();
};

/* 2. Auto-scroll timeline to keep playhead visible on goTo() */
function scrollPlayheadIntoView() {
  const sc = $('tlScroll');
  if (!sc || sc.scrollWidth <= sc.clientWidth + 4) return;
  const { pxS, viewS } = getTLScale();
  const px = Math.max(0, (currentT - viewS) * pxS);
  const sl = sc.scrollLeft, cw = sc.clientWidth;
  if (px < sl + 30 || px > sl + cw - 30) {
    sc.scrollLeft = Math.max(0, px - cw * 0.35);
    const topSc = $('tlTopScroll');
    if (topSc) topSc.scrollLeft = sc.scrollLeft;
  }
}

const _v91OrigGoTo = goTo;
goTo = function (t, kind, id) {
  _v91OrigGoTo(t, kind, id);
  scrollPlayheadIntoView();
};

/* 3. Protect Face/Focus tracks & trim when pasting shot attributes */
pasteAttrs = function () {
  if (!attrClipboard) return;
  pushUndo('Paste Attributes');
  if (attrClipboard.kind === 'shot' && sel.kind === 'shot') {
    const b = getActVar(getShot(sel.id)).bg;
    const keep = {
      assetId: b.assetId,
      trim: b.trim,
      faceTrack: b.faceTrack,
      focusTrack: b.focusTrack,
      ftActive: b.ftActive,
      _ftSeed: b._ftSeed
    };
    Object.assign(b, clone(attrClipboard.bg), keep);
  } else if (attrClipboard.kind === 'ov' && sel.kind === 'ov') {
    const o = getOv(sel.shId, sel.id);
    if (o) {
      const keep = { id: o.id, name: o.name, off: o.off, dur: o.dur, text: o.text, assetId: o.assetId, assetId2: o.assetId2 };
      Object.assign(o, clone(attrClipboard.ov), keep);
    }
  }
  scheduleSave(); renderInsp(); reqRender();
  setStatus('Pasted visual attributes (tracking preserved)!');
};

/* 4. Extend autoMatch to overlay images, VO & BGM */
const _v91OrigAutoMatch = autoMatch;
autoMatch = function (silent = false) {
  let n = _v91OrigAutoMatch(true);
  const vis = Object.values(mediaPool).filter(m => m.kind !== 'audio');
  const aud = Object.values(mediaPool).filter(m => m.kind === 'audio');
  const findM = (pool, hint) => {
    const e = String(hint || '').trim().toLowerCase();
    if (!e) return null;
    const base = e.replace(/\.[^.]+$/, '');
    return pool.find(x => x.name.toLowerCase() === e) || (base.length >= 3 ? pool.find(x => x.name.toLowerCase().includes(base)) : null);
  };
  state.shots.forEach(s => {
    Object.values(s.variants || {}).forEach(v => {
      (v.overlays || []).forEach(o => {
        if ((o.type === 'image' || o.type === 'split_compare') && !o.assetId && o.expectedFile) {
          const m = findM(vis, o.expectedFile);
          if (m) { o.assetId = m.id; n++; }
        }
        if (o.type === 'split_compare' && !o.assetId2 && o.expectedFile2) {
          const m2 = findM(vis, o.expectedFile2);
          if (m2) { o.assetId2 = m2.id; n++; }
        }
      });
    });
  });
  const a = state.audioCfg || {};
  if (!a.voAssetId && state.packMeta?.voExpectedFile) {
    const mv = findM(aud, state.packMeta.voExpectedFile);
    if (mv) { assignAudioAt(mv.id, 'vo', 0, 0, true); n++; }
  }
  if (!a.bgmAssetId && state.packMeta?.bgmExpectedFile) {
    const mb = findM(aud, state.packMeta.bgmExpectedFile);
    if (mb) { assignAudioAt(mb.id, 'bgm', 0, 0, true); n++; }
  }
  if (!silent && n) setStatus('Auto-linked ' + n + ' asset(s).');
  return n;
};

/* 5. Fast 180x320 video blur buffer for Card & Soft-BG modes */
const _v91VidBlurC = document.createElement('canvas');
_v91VidBlurC.width = 180; _v91VidBlurC.height = 320;
const _v91VidBlurCtx = _v91VidBlurC.getContext('2d');
const _v91OrigBlurCard = getBlurredCardBG;
getBlurredCardBG = function (asset, el, bri) {
  if (!asset || !el) return null;
  if (asset.kind !== 'video') return _v91OrigBlurCard(asset, el, bri);
  if (scrubRes) return null;
  _v91VidBlurCtx.save();
  _v91VidBlurCtx.clearRect(0, 0, 180, 320);
  if (typeof _v91VidBlurCtx.filter === 'string') {
    _v91VidBlurCtx.filter = 'blur(6px) brightness(' + (0.42 * ((bri ?? 100) / 100)).toFixed(2) + ')';
  }
  drawFitted(_v91VidBlurCtx, el, 0, 0, 180, 320, 1.22, 0.5, 0.5, 'cover', false);
  _v91VidBlurCtx.restore();
  return _v91VidBlurC;
};

/* 6. Pro Glow word sprite cache (cuts shadowBlur overhead on 60fps/4K exports) */
const _v91GlowCache = new Map();
const _v91GlowMeasCv = document.createElement('canvas');
const _v91GlowMeasCtx = _v91GlowMeasCv.getContext('2d');

function _v91GetGlowSprite(word, fam, fsPx, col, gPxQ, brightCore, strokeW) {
  const key = word + '|' + fam + '|' + fsPx + '|' + col + '|' + gPxQ + '|' + (brightCore ? 1 : 0) + '|' + strokeW;
  if (_v91GlowCache.has(key)) return _v91GlowCache.get(key);
  const pad = Math.ceil(gPxQ * 1.85 + strokeW + 10);
  _v91GlowMeasCtx.font = '900 ' + fsPx + 'px ' + fam;
  const tw = Math.ceil(_v91GlowMeasCtx.measureText(word).width);
  const cw = Math.max(8, tw + pad * 2), ch = Math.max(8, Math.ceil(fsPx * 1.45 + pad * 2));
  const cv = document.createElement('canvas');
  cv.width = cw; cv.height = ch;
  const g = cv.getContext('2d');
  g.font = '900 ' + fsPx + 'px ' + fam;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const cx = cw / 2, cy = ch / 2;
  g.strokeStyle = 'rgba(0,0,0,0.62)';
  g.lineWidth = strokeW; g.lineJoin = 'round';
  g.strokeText(word, cx, cy);
  if (gPxQ > 0.5) {
    g.shadowColor = col; g.shadowBlur = gPxQ * 1.45; g.fillStyle = col; g.fillText(word, cx, cy);
    g.shadowBlur = gPxQ * 0.52; g.fillText(word, cx, cy);
    g.shadowBlur = 0;
  }
  g.fillStyle = col; g.fillText(word, cx, cy);
  if (brightCore) {
    g.globalAlpha = 0.62; g.fillStyle = '#FFFFFF'; g.fillText(word, cx, cy);
  }
  const sp = { cv, cx, cy };
  if (_v91GlowCache.size > 240) _v91GlowCache.delete(_v91GlowCache.keys().next().value);
  _v91GlowCache.set(key, sp);
  return sp;
}

drawProGlowWord = function (c2, st, w, cx, y, fs, t, wp, isA, isP, acc, sc, S) {
  const kind = st.pro;
  if (!isA && !isP) {
    if (kind === 'cinema' || kind === 'vapor') c2.globalAlpha *= 0.18;
    else return;
  }
  const col = getProGlowCol(st, w.idx, acc, sc);
  const glowBase = (sc.glowAmt ?? 24) * S;
  const doBlur = (sc.blurAnim !== false) && !scrubRes && (typeof c2.filter === 'string');
  const u = isA ? easeOut(clamp(wp * 2.6)) : 1;
  const fade = isA ? clamp(u * 1.15) : (kind === 'vapor' ? 0.72 : 0.95);
  let dx = 0, dy = 0, scK = 1, rot = 0, bl = 0;

  if (kind === 'cycle' || kind === 'duoWhite' || kind === 'vapor') {
    if (isA) { dx = -(1 - u) * 14 * S; bl = (1 - u) * 10; scK = 0.94 + 0.08 * u; }
  } else if (kind === 'wipe') {
    if (isA) { bl = (1 - u) * 5; scK = 0.97 + 0.03 * u; }
  } else if (kind === 'auraBlur') {
    if (isA) { dy = (1 - u) * 18 * S; bl = (1 - u) * 14; scK = 0.92 + 0.12 * u; }
    else if (isP) c2.globalAlpha *= 0.72;
  } else if (kind === 'laser') {
    if (isA) { dy = (1 - u) * 8 * S; bl = (1 - u) * 6; }
  } else if (kind === 'prism') {
    if (isA) { bl = (1 - u) * 6; scK = 1.08 - 0.08 * u; }
  } else if (kind === 'tagY' || kind === 'tagP') {
    rot = Math.sin(t * 2.1 + w.idx) * 0.035; dy = Math.sin(t * 3.1 + w.idx) * 4 * S;
    if (isA) { scK = 1.06 + 0.08 * Math.sin(u * Math.PI); bl = (1 - u) * 8; }
  } else if (kind === 'cinema') {
    if (isA) { dy = (1 - u) * 10 * S; bl = (1 - u) * 7; }
  } else if (kind === 'kinetic') {
    if (isA) { const sp = spring(clamp(wp * 2.4)); scK = 1.32 - 0.32 * sp; bl = (1 - u) * 11; }
  } else if (kind === 'volt') {
    if (isA) { scK = 1.04 + 0.08 * Math.sin(t * 22) * (1 - wp * 0.6); bl = (1 - u) * 6; }
  }

  c2.globalAlpha *= fade;
  c2.translate(cx + dx, y + dy);
  if (rot) c2.rotate(rot);
  if (scK !== 1) c2.scale(scK, scK);

  if (kind === 'wipe' && isA && u < 0.99) {
    const rw = (w.w + 28 * S) * u;
    c2.beginPath(); c2.rect(-w.w / 2 - 14 * S, -fs * 1.2, Math.max(4, rw), fs * 2.4); c2.clip();
  }
  if (bl > 0.5 && doBlur) c2.filter = 'blur(' + bl.toFixed(1) + 'px)';

  if (kind === 'prism' && isA) {
    const sp = Math.max(0, 10 * S * (1 - wp * 2.2));
    if (sp > 0.6) {
      c2.fillStyle = 'rgba(255,46,68,0.85)'; c2.fillText(w.word, -sp, 0);
      c2.fillStyle = 'rgba(0,229,255,0.85)'; c2.fillText(w.word, sp, 0);
    }
  }

  const flare = isA ? (1.35 - 0.35 * u) : 0.85;
  const gPxQ = Math.round((glowBase * flare) / 2) * 2;
  const brightCore = Boolean(st.core && (col !== '#FFFFFF') && (kind === 'cycle' || kind === 'wipe' || kind === 'volt' || kind === 'kinetic' || kind === 'laser'));
  const fam = fontCSS(sc.font), fsPx = Math.round(fs), strokeW = +(Math.max(1.5, 2.6 * S)).toFixed(1);
  const spr = _v91GetGlowSprite(w.word, fam, fsPx, col, gPxQ, brightCore, strokeW);
  c2.drawImage(spr.cv, -spr.cx, -spr.cy);

  if (kind === 'laser' && isA) {
    c2.filter = 'none'; c2.globalAlpha = 1;
    const lw = w.w * easeOut(clamp(wp * 1.8));
    c2.shadowColor = col; c2.shadowBlur = Math.max(4, gPxQ * 0.8);
    c2.fillStyle = '#FFFFFF';
    rrect(c2, -w.w / 2, fs * 0.52, Math.max(6 * S, lw), 4.5 * S, 3 * S); c2.fill();
    c2.shadowBlur = 0;
  }
  if (bl > 0.5 && doBlur) c2.filter = 'none';
};

/* 7. Adaptive Auto-Duck speech floor */
ensureVoEnv = function (buf) {
  if (!buf) return null;
  if (buf._voEnv && buf._voThr) return buf._voEnv;
  const d = buf.getChannelData(0), sr = buf.sampleRate, hop = Math.max(1, Math.floor(sr * 0.02));
  const n = Math.floor(d.length / hop), env = new Float32Array(n), act = [];
  for (let i = 0; i < n; i++) {
    let s = 0, s0 = i * hop;
    for (let j = 0; j < hop && s0 + j < d.length; j += 4) { const v = d[s0 + j]; s += v * v; }
    const rms = Math.sqrt(s / Math.max(1, Math.ceil(hop / 4)));
    env[i] = rms;
    if (rms > 0.002 && i % 2 === 0) act.push(rms);
  }
  act.sort((a, b) => a - b);
  const p85 = act.length ? act[Math.floor(act.length * 0.85)] : 0.12;
  buf._voThr = clamp(p85 * 0.14, 0.006, 0.025);
  buf._voEnv = env;
  return env;
};

voActiveAt = function (gt) {
  const vos = getVoClips(); let hasBuf = false;
  for (const c of vos) {
    if (c.disabled || gt < c.start || gt > c.start + c.dur) continue;
    const m = mediaPool[c.assetId]; if (!m?.buf) continue;
    hasBuf = true;
    const env = ensureVoEnv(m.buf), i = Math.floor(((gt - c.start) + (c.inT || 0)) / 0.02);
    if (i >= 0 && i < env.length && env[i] > (m.buf._voThr || 0.014)) return true;
  }
  if (hasBuf) return false;
  return state.cues.some(c => !c.disabled && gt >= c.start && gt <= c.end);
};

/* 8. Stop timeline scroll from running updProjHealth() */
drawMinimap = function () {};

/* 9. Draw AI Scene Cut Ticks inside tracked shot bars */
const _v91OrigRenderTL = renderTimeline;
renderTimeline = function () {
  _v91OrigRenderTL();
  const lw = $('tlLanes'); if (!lw) return;
  const { pxS, viewS } = getTLScale();
  lw.querySelectorAll('.tl-item[data-kind="shot"]').forEach(el => {
    const sh = getShot(el.dataset.id), bg = sh && getActVar(sh)?.bg;
    if (!bg) return;
    const m = _v81ShotMode(bg);
    const tr = m === 'focus' ? bg.focusTrack : (m === 'face' ? bg.faceTrack : null);
    if (!tr || !Array.isArray(tr.pts) || !tr.pts.length) return;
    const cs = Math.max(viewS, sh.start), col = m === 'focus' ? 'rgba(255,212,0,.85)' : 'rgba(0,202,224,.85)';
    tr.pts.forEach(pt => {
      if (!pt.c) return;
      const absT = sh.start + pt.t;
      if (absT <= cs + 0.02 || absT >= sh.end - 0.02) return;
      const tk = document.createElement('div');
      tk.style.cssText = 'position:absolute;top:2px;bottom:2px;width:2px;pointer-events:none;z-index:5;background:' + col + ';left:' + ((absT - cs) * pxS) + 'px';
      tk.title = 'AI detected cut @ ' + absT.toFixed(2) + 's';
      el.appendChild(tk);
    });
  });
};

/* 10. Upgrade Face All Refresh / Focus All Refresh to use instant cached diverse re-rank */
_v86CycleAll = async function (slot) {
  const lbl = slot === 'focus' ? 'FOCUS' : 'FACE';
  const list = (state.shots || []).filter(s => {
    const bg = getActVar(s)?.bg;
    return bg && bg.assetId && bg.mode !== 'card';
  });
  if (!list.length) return;
  const uncached = list.filter(s => {
    const bg = getActVar(s).bg, tr = bg[slot === 'focus' ? 'focusTrack' : 'faceTrack'];
    return !tr || !Array.isArray(tr.pts) || !tr.pts.length;
  }).length;
  if (uncached > 0 && !confirm('Scan & diversify ' + lbl + ' across ' + list.length + ' shot(s) (' + uncached + ' uncached)?')) return;
  for (let i = 0; i < list.length; i++) {
    setStatus(lbl + ' Refresh All: ' + (i + 1) + '/' + list.length + '...');
    await _v90RefreshScene(list[i], slot, true);
  }
  setStatus('Refreshed ' + lbl + ' on all ' + list.length + ' shot(s) with diverse memory!');
};

if ($('faceAllRedoBtn')) $('faceAllRedoBtn').title = 'Instant diverse new FACE framing across ALL shots (uses 5-slot memory)';
if ($('focusAllRedoBtn')) $('focusAllRedoBtn').title = 'Instant diverse new FOCUS framing across ALL shots (uses 5-slot memory)';
/* PT_V92_GITHUB_CLOUD_FIXED */
const LS_GH_CFG='pagetwo_studio_v6_gh_cfg';
let _v92GhCfg={owner:'',repo:'studio-assets',branch:'main',autoPull:true};
try{const c=JSON.parse(lsGet(LS_GH_CFG)||'null');if(c)Object.assign(_v92GhCfg,c);}catch{}
let _v92Manifest=null,_v92GhBusy=false;
const _v92SaveGh=()=>{lsSet(LS_GH_CFG,JSON.stringify(_v92GhCfg));_v92SyncBtn();};
const _v92Norm=s=>String(s||'').toLowerCase().replace(/^\d{2}(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\d{2}(am|pm)\d{2}/i,'').replace(/\.[a-z0-9]{2,5}$/i,'').replace(/\s+\d{2}-\d{2}-\d{4}\s+@\s+\d{1,2};\d{2}\s+(am|pm)(_v\d+)?$/i,'').replace(/[^a-z0-9]+/g,'');
const _v92SafeHttps=u=>/^https:\/\//i.test(String(u||'').trim());
function _v92SyncBtn(){const b=$('topGhBtn');if(!b)return;b.textContent=_v92GhCfg.owner?'GitHub':'GitHub (Set)';b.classList.toggle('btn-on',Boolean(_v92GhCfg.owner));}
function _v92GetEffectiveCfg(){
  const pg=state?.packMeta?.gh||{};
  return{owner:(_v92GhCfg.owner||pg.owner||'').trim(),repo:(_v92GhCfg.repo||pg.repo||'studio-assets').trim(),branch:(_v92GhCfg.branch||pg.branch||'main').trim()};
}
async function _v92FetchManifest(force=false){
  if(_v92Manifest&&!force)return _v92Manifest;
  const cfg=_v92GetEffectiveCfg();
  if(!cfg.owner)throw new Error('Set your GitHub username first.');
  const ts=Date.now();
  const urls=[
    'https://raw.githubusercontent.com/'+encodeURIComponent(cfg.owner)+'/'+encodeURIComponent(cfg.repo)+'/'+encodeURIComponent(cfg.branch)+'/asset_manifest.json?t='+ts,
    'https://cdn.jsdelivr.net/gh/'+encodeURIComponent(cfg.owner)+'/'+encodeURIComponent(cfg.repo)+'@'+encodeURIComponent(cfg.branch)+'/asset_manifest.json?t='+ts
  ];
  let lastErr='Could not reach asset_manifest.json';
  for(const u of urls){
    try{
      const r=await fetch(u,{mode:'cors'});
      if(!r.ok){lastErr='HTTP '+r.status;continue;}
      const d=await r.json();
      if(d&&typeof d==='object'){_v92Manifest=d;return d;}
    }catch(e){lastErr=e.message||String(e);}
  }
  throw new Error(lastErr+' (run sync_assets.ps1 in your Master Folder first)');
}
function _v92BuildIdx(man){
  const byExact=new Map(),byNorm=new Map();
  const push=(mp,k,v)=>{if(!k)return;if(!mp.has(k))mp.set(k,[]);mp.get(k).push(v);};
  Object.entries(man||{}).forEach(([rel,url])=>{
    if(!_v92SafeHttps(url))return;
    const fn=rel.split('/').pop()||rel,rec={rel,fn,url};
    push(byExact,rel.toLowerCase(),rec);
    push(byExact,fn.toLowerCase(),rec);
    push(byNorm,_v92Norm(fn),rec);
  });
  return{byExact,byNorm};
}
function _v92ProjHints(){
  const out=[];
  [state?.packMeta?.ghFolder,state?.packMeta?.projectId,state?.title].forEach(x=>{
    const s=String(x||'').trim().toLowerCase();
    if(s.length>=3&&s!=='untitled video')out.push(s);
  });
  return out;
}
function _v92FindHit(idx,hint,projHints){
  const h=String(hint||'').trim().toLowerCase();if(!h)return null;
  const fn=h.split('/').pop(),nk=_v92Norm(fn);
  const cands=idx.byExact.get(h)||idx.byExact.get(fn)||(nk?idx.byNorm.get(nk):null)||[];
  if(!cands.length)return null;
  if(cands.length===1||!projHints||!projHints.length)return cands[0];
  return cands.find(c=>projHints.some(p=>c.rel.toLowerCase().includes(p)))||cands[0];
}
function _v92GuessMime(name){
  const e=(String(name||'').split('.').pop()||'').toLowerCase();
  return({png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',mp4:'video/mp4',webm:'video/webm',mov:'video/quicktime',mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',m4a:'audio/mp4',flac:'audio/flac'})[e]||'application/octet-stream';
}
async function _v92DownloadFile(url,fnHint){
  const r=await fetch(url,{mode:'cors'});
  if(!r.ok)throw new Error('HTTP '+r.status+' for '+fnHint);
  const b=await r.blob();
  const fn=(fnHint||decodeURIComponent(url.split('/').pop().split('?')[0]||'asset')).replace(/[<>:"/\\|?*]/g,'_');
  return new File([b],fn,{type:b.type||_v92GuessMime(fn)});
}
function _v92DirectLinkShot(sh,aid){
  if(!sh||!aid)return;
  if(state.syncMediaABC)Object.values(sh.variants||{}).forEach(v=>{if(v.bg&&!v.bg.assetId)v.bg.assetId=aid;});
  else{const vr=getActVar(sh);if(vr?.bg&&!vr.bg.assetId)vr.bg.assetId=aid;}
}
function _v92DirectLinkAud(aid,role){
  const m=mediaPool[aid];if(!m)return;
  const a=state.audioCfg;
  if(role==='vo'){
    if(a.voAssetId||(a.voClips&&a.voClips.length))return;
    a.voAssetId=aid;
    a.voClips=[mkAudClip({assetId:aid,name:m.name,start:0,inT:0,dur:m.dur||5,lane:0})];
    state.dur=Math.max(state.dur,m.dur||0);
  }else{
    if(a.bgmAssetId||(a.bgmClips&&a.bgmClips.length))return;
    a.bgmAssetId=aid;
    a.bgmClips=[mkAudClip({assetId:aid,name:m.name,start:0,inT:a.bgmOffset||0,dur:Math.min(m.dur||state.dur,state.dur),fadeIn:a.bgmFadeIn||0,fadeOut:a.bgmFadeOut||0,lane:0})];
  }
}
async function ghPullMissing(silent=false){
  if(_v92GhBusy)return 0;
  const cfg=_v92GetEffectiveCfg();
  if(!cfg.owner){if(!silent)openGhModal();return 0;}
  _v92GhBusy=true;
  try{
    if(!silent)setStatus('GitHub: checking asset_manifest.json...');
    const man=await _v92FetchManifest(true);
    const idx=_v92BuildIdx(man),pHints=_v92ProjHints();
    const jobs=new Map();
    const qUrl=(url,nameHint,onLink)=>{
      if(!_v92SafeHttps(url))return;
      const ex=Object.values(mediaPool).find(m=>m.ghUrl===url||(nameHint&&_v92Norm(m.name)===_v92Norm(nameHint)));
      if(ex){onLink(ex.id);return;}
      if(!jobs.has(url))jobs.set(url,{url,name:nameHint||decodeURIComponent(url.split('/').pop().split('?')[0]||'asset'),cbs:[]});
      jobs.get(url).cbs.push(onLink);
    };
    (state.shots||[]).forEach(sh=>{
      const vr=getActVar(sh);if(!vr||vr.bg?.assetId)return;
      const u=vr.bg?.url||sh.url;
      if(u){qUrl(u,sh.expectedFile||'',aid=>_v92DirectLinkShot(sh,aid));return;}
      if(sh.expectedFile){const hit=_v92FindHit(idx,sh.expectedFile,pHints);if(hit)qUrl(hit.url,hit.fn,aid=>_v92DirectLinkShot(sh,aid));}
    });
    (state.shots||[]).forEach(sh=>{
      Object.values(sh.variants||{}).forEach(v=>{
        (v.overlays||[]).forEach(o=>{
          if((o.type==='image'||o.type==='split_compare')&&!o.assetId){
            const hit=o.url?{url:o.url,fn:o.expectedFile||''}:_v92FindHit(idx,o.expectedFile,pHints);
            if(hit)qUrl(hit.url,hit.fn||o.expectedFile,aid=>{o.assetId=aid;});
          }
          if(o.type==='split_compare'&&!o.assetId2){
            const hit2=o.url2?{url:o.url2,fn:o.expectedFile2||''}:_v92FindHit(idx,o.expectedFile2,pHints);
            if(hit2)qUrl(hit2.url,hit2.fn||o.expectedFile2,aid=>{o.assetId2=aid;});
          }
        });
      });
    });
    const a=state.audioCfg||{};
    if(!a.voAssetId&&!(a.voClips&&a.voClips.length)){
      const voHint=a.voUrl?{url:a.voUrl,fn:state.packMeta?.voExpectedFile||'vo.mp3'}:_v92FindHit(idx,state.packMeta?.voExpectedFile,pHints);
      if(voHint)qUrl(voHint.url,voHint.fn,aid=>_v92DirectLinkAud(aid,'vo'));
    }
    if(!a.bgmAssetId&&!(a.bgmClips&&a.bgmClips.length)){
      const bgmHint=a.bgmUrl?{url:a.bgmUrl,fn:state.packMeta?.bgmExpectedFile||'bgm.mp3'}:_v92FindHit(idx,state.packMeta?.bgmExpectedFile,pHints);
      if(bgmHint)qUrl(bgmHint.url,bgmHint.fn,aid=>_v92DirectLinkAud(aid,'bgm'));
    }
    (typeof getGlobalSfx==='function'?getGlobalSfx():[]).forEach(sx=>{
      if(sx.source==='custom'&&(!sx.assetId||!mediaPool[sx.assetId]?.buf)){
        const hit=sx.url?{url:sx.url,fn:sx.expectedFile||sx.name}:_v92FindHit(idx,sx.expectedFile||sx.name,pHints);
        if(hit)qUrl(hit.url,hit.fn,aid=>{if(mediaPool[aid])mediaPool[aid].isSfx=true;sx.assetId=aid;});
      }
    });
    let linkedNow=0;
    const list=[...jobs.values()];
    if(list.length){
      setStatus('GitHub: downloading '+list.length+' asset(s)...');
      const dlFiles=[],dlJobs=[];
      for(let i=0;i<list.length;i++){
        try{dlFiles.push(await _v92DownloadFile(list[i].url,list[i].name));dlJobs.push(list[i]);}
        catch(er){console.warn('[GH Pull]',list[i].url,er);}
      }
      if(dlFiles.length){
        const before=new Set(Object.keys(mediaPool));
        await addFiles(dlFiles);
        const addedIds=Object.keys(mediaPool).filter(k=>!before.has(k));
        dlJobs.forEach((jb,i)=>{
          const nid=addedIds[i]||Object.keys(mediaPool).find(k=>!before.has(k)&&_v92Norm(mediaPool[k].name)===_v92Norm(jb.name));
          if(nid){mediaPool[nid].ghUrl=jb.url;jb.cbs.forEach(cb=>cb(nid));linkedNow++;}
        });
      }
    }
    const usedTags=new Set();
    (state.shots||[]).forEach(s=>{const vr=getActVar(s);if(vr?.bg?.transSfx)usedTags.add(vr.bg.transSfx);});
    (typeof getGlobalSfx==='function'?getGlobalSfx():[]).forEach(sx=>{if(!sx.disabled&&sx.source==='builtin'&&sx.kind)usedTags.add(sx.kind);});
    let tagLinked=0;
    for(const tg of usedTags){
      if(isSlotLinked(tg))continue;
      const sl=sfxMeta.slots?.[tg];
      const hit=(sl&&_v92FindHit(idx,sl.rel||sl.name,['sfx']))||_v92FindHit(idx,tg+'.wav',['sfx'])||_v92FindHit(idx,tg+'.mp3',['sfx']);
      if(hit){
        try{
          const f=await _v92DownloadFile(hit.url,hit.fn);
          ensureAC();
          if(ac){
            const buf=await ac.decodeAudioData(await f.arrayBuffer());
            const id='gh_'+_v92Norm(hit.fn);
            await sfxIdbPut(id,f,sfxCleanName(hit.fn),+buf.duration.toFixed(2));
            sfxMeta.slots[tg]={id,rel:hit.rel,name:sfxCleanName(hit.fn),inT:sl?.inT||0,dur:sl?.dur||0};
            sfxSlotBufs[tg]=buf;delete sfxBrokenSlots[tg];tagLinked++;
          }
        }catch{}
      }
    }
    if(tagLinked)saveSfxMeta();
    autoMatch(true);await relinkProjectSfx(true);
    scheduleSave();refreshAll();
    const tot=linkedNow+tagLinked;
    if(!silent||tot>0)setStatus(tot?('GitHub: pulled & linked '+tot+' asset(s)!'):'GitHub: no missing assets matched.');
    return tot;
  }catch(e){
    if(!silent)setStatus('GitHub err: '+(e.message||e));
    return 0;
  }finally{_v92GhBusy=false;}
}
function openGhModal(){
  let m=$('ghModal');
  if(!m){
    m=document.createElement('div');m.id='ghModal';m.className='modal';
    m.innerHTML='<div class="mbox" style="width:min(520px,95vw)"><div class="row" style="justify-content:space-between"><h3>GitHub Cloud Asset Storage</h3><button class="btn-xs" id="ghM_cls">&times;</button></div><p class="note">Reads <b>asset_manifest.json</b> from your public GitHub repo via CORS-safe jsDelivr CDN so images, videos, VO, BGM &amp; SFX load automatically.</p><div class="g3"><label>GitHub Username<input id="ghM_own" type="text" placeholder="yourname"/></label><label>Repo Name<input id="ghM_rep" type="text"/></label><label>Branch<input id="ghM_br" type="text"/></label></div><label class="chk"><input id="ghM_auto" type="checkbox"/> Auto-pull missing assets when loading a pack</label><div class="row" style="gap:6px"><button class="btn-xs" id="ghM_impBtn">Import config / manifest JSON</button><button class="btn-xs btn-gold" id="ghM_testBtn">Test Connection</button><button class="btn-xs btn-acc" id="ghM_pullBtn" style="margin-left:auto">Pull Missing Assets Now</button></div><div id="ghM_stat" class="note" style="color:var(--acc);min-height:18px"></div></div>';
    document.body.appendChild(m);
    const sync=()=>{$('ghM_own').value=_v92GhCfg.owner;$('ghM_rep').value=_v92GhCfg.repo;$('ghM_br').value=_v92GhCfg.branch;$('ghM_auto').checked=_v92GhCfg.autoPull!==false;};
    m._sync=sync;
    $('ghM_cls').onclick=()=>m.classList.remove('on');
    m.onclick=e=>{if(e.target===m)m.classList.remove('on');};
    ['ghM_own','ghM_rep','ghM_br'].forEach(id=>$(id).onchange=()=>{
      _v92GhCfg.owner=$('ghM_own').value.trim();_v92GhCfg.repo=$('ghM_rep').value.trim()||'studio-assets';_v92GhCfg.branch=$('ghM_br').value.trim()||'main';
      _v92Manifest=null;_v92SaveGh();
    });
    $('ghM_auto').onchange=e=>{_v92GhCfg.autoPull=e.target.checked;_v92SaveGh();};
    $('ghM_impBtn').onclick=()=>{
      const inp=document.createElement('input');inp.type='file';inp.accept='.json,application/json';
      inp.onchange=async()=>{
        const f=inp.files?.[0];if(!f)return;
        try{
          const d=JSON.parse(await f.text());
          if(d.owner){_v92GhCfg.owner=d.owner;_v92GhCfg.repo=d.repo||_v92GhCfg.repo;_v92GhCfg.branch=d.branch||'main';_v92SaveGh();sync();$('ghM_stat').textContent='Loaded config for '+d.owner+'/'+_v92GhCfg.repo;}
          else{_v92Manifest=d;$('ghM_stat').textContent='Loaded local asset_manifest.json ('+Object.keys(d).length+' files)!';}
        }catch(er){$('ghM_stat').textContent='Bad JSON: '+er.message;}
      };inp.click();
    };
    $('ghM_testBtn').onclick=async()=>{
      try{$('ghM_stat').textContent='Checking GitHub...';const man=await _v92FetchManifest(true);$('ghM_stat').textContent='Connected! Found '+Object.keys(man).length+' asset(s) in manifest.';}
      catch(e){$('ghM_stat').textContent='Error: '+e.message;}
    };
    $('ghM_pullBtn').onclick=async()=>{
      $('ghM_stat').textContent='Pulling missing assets...';
      const n=await ghPullMissing(false);
      $('ghM_stat').textContent=n?('Done! Linked '+n+' asset(s).'):'No missing assets matched (check expectedFile or manifest).';
    };
  }
  m._sync();m.classList.add('on');
}
const _v92OrigLoadPack=loadPackText;
loadPackText=function(raw){
  _v92OrigLoadPack(raw);
  if(_v92GhCfg.autoPull!==false&&_v92GetEffectiveCfg().owner){ghPullMissing(true);}
};
const _v92OrigBuildDual=buildDualHTML;
buildDualHTML=function(){
  const cfg=_v92GetEffectiveCfg();
  if(cfg.owner){state.packMeta=Object.assign({},state.packMeta||{},{gh:cfg});}
  const a=state.audioCfg||{};
  if(a.voAssetId&&mediaPool[a.voAssetId]?.name)state.packMeta=Object.assign({},state.packMeta||{},{voExpectedFile:mediaPool[a.voAssetId].name});
  if(a.bgmAssetId&&mediaPool[a.bgmAssetId]?.name)state.packMeta=Object.assign({},state.packMeta||{},{bgmExpectedFile:mediaPool[a.bgmAssetId].name});
  (state.shots||[]).forEach(sh=>{
    Object.values(sh.variants||{}).forEach(v=>{
      const bm=v.bg?.assetId&&mediaPool[v.bg.assetId];if(bm?.ghUrl)v.bg.url=bm.ghUrl;
      (v.overlays||[]).forEach(o=>{
        const m1=o.assetId&&mediaPool[o.assetId];if(m1?.ghUrl)o.url=m1.ghUrl;
        const m2=o.assetId2&&mediaPool[o.assetId2];if(m2?.ghUrl)o.url2=m2.ghUrl;
      });
    });
  });
  return _v92OrigBuildDual();
};
if(typeof _gsCommands==='function'){const _v92OrigCmds=_gsCommands;_gsCommands=()=>_v92OrigCmds().concat([{l:'GitHub Cloud Asset Sync',tag:'CMD',cls:'cmd',run:openGhModal}]);}
if($('topGhBtn'))$('topGhBtn').onclick=openGhModal;
_v92SyncBtn();
$('cropToggleBtn').onclick=()=>toggleCropMode();
try{applyUI();updatePluginBar();refreshAll();updUndoUI();checkResume();sfxInit().catch(()=>{});$('launcherModal').classList.add('on');}catch(e){showErr('Boot: '+e.message);}
