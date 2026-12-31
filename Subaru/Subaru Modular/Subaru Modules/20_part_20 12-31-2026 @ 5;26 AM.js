function _v84ListPoses(det, el, filterStr) {
  var sz = _v84PrepCanvas(_v84CvPose, el, 640, filterStr);
  if (!sz) return [];
  var res = det.detect(_v84CvPose);
  var poses = (res && Array.isArray(res.landmarks)) ? res.landmarks : [];
  var out = [];
  poses.forEach(function (lm) {
    if (!lm || lm.length < 13) return;
    var ls = lm[11], rs = lm[12], nose = lm[0], le = lm[7], re = lm[8];
    if (!ls || !rs) return;
    var shW = Math.abs(ls.x - rs.x);
    var shMidX = (ls.x + rs.x) * 0.5;
    var shMidY = (ls.y + rs.y) * 0.5;
    var hx = (nose && le && re) ? (nose.x + le.x + re.x) / 3 : (nose ? nose.x : shMidX);
    var hy = (nose && le && re) ? (nose.y + le.y + re.y) / 3 : (nose ? nose.y : shMidY - 0.12);
    var vis = ((ls.visibility || 0.5) + (rs.visibility || 0.5)) * 0.5;
    var earMid = (le && re) ? (le.x + re.x) * 0.5 : shMidX;
    var turn = (nose && le && re) ? clamp(((nose.x - earMid) / Math.max(0.04, Math.abs(le.x - re.x) || 0.1)) * 1.4, -1, 1) : 0;
    out.push({
      fx: clamp(shMidX * 0.55 + hx * 0.45, 0, 1),
      fy: clamp(hy * 0.55 + shMidY * 0.45, 0, 1),
      noseX: clamp(nose ? nose.x : hx, 0, 1),
      bw: clamp(Math.max(0.08, shW * 0.72), 0.05, 0.9),
      bh: clamp(Math.max(0.08, Math.abs(shMidY - hy) * 1.5), 0.05, 0.9),
      turn: turn,
      conf: clamp(vis, 0.25, 0.95),
      score: Math.max(0.02, shW) * (0.4 + vis),
      kind: 'pose', count: poses.length
    });
  });
  return out.sort(function (a, b) { return b.score - a.score; });
}

async function _v84DetectByStrategy(el, strategy) {
  strategy = strategy || 'smart';

  if (strategy === 'person') {
    try {
      var od = await _v84GetObjDet();
      var ps = _v84ListPersons(od, el, 'none');
      if (!ps.length) ps = _v84ListPersons(od, el, 'brightness(145%) contrast(125%)');
      if (ps.length) return ps[0];
    } catch (e) { console.warn('[Person] fallback:', e); }
    var dF = await _v78GetMainDet();
    var fs = _v84ListFaces(dF, el, 'brightness(145%) contrast(125%)');
    return fs[0] || null;
  }

  if (strategy === 'pose') {
    try {
      var pl = await _v84GetPoseDet();
      var po = _v84ListPoses(pl, el, 'none');
      if (!po.length) po = _v84ListPoses(pl, el, 'brightness(145%) contrast(125%)');
      if (po.length) return po[0];
    } catch (e) { console.warn('[Pose] fallback:', e); }
    try {
      var odP = await _v84GetObjDet();
      var pp = _v84ListPersons(odP, el, 'none');
      if (pp.length) return pp[0];
    } catch (e2) {}
    return null;
  }

  if (strategy === 'bright') {
    var dB = await _v78GetMainDet();
    var fb = _v84ListFaces(dB, el, 'brightness(175%) contrast(140%) saturate(110%)');
    if (fb.length) return fb[0];
    try {
      var sdB = await _v78GetShortDet();
      var fb2 = _v84ListFaces(sdB, el, 'brightness(185%) contrast(145%)');
      if (fb2.length) return fb2[0];
    } catch (e) {}
    return null;
  }

  if (strategy === 'alt') {
    /* Try 2nd person first (great when a background/foreground figure steals focus!), then 2nd face */
    try {
      var odA = await _v84GetObjDet();
      var pa = _v84ListPersons(odA, el, 'none');
      if (pa.length >= 2) return pa[1];
    } catch (e) {}
    var dA = await _v78GetMainDet();
    var fa = _v84ListFaces(dA, el, 'none');
    if (fa.length >= 2) return fa[1];
    if (fa.length) return fa[0];
    try {
      var plA = await _v84GetPoseDet();
      var poA = _v84ListPoses(plA, el, 'none');
      if (poA.length >= 2) return poA[1];
      if (poA.length) return poA[0];
    } catch (e2) {}
    return null;
  }

  /* 'smart' & 'wide': Face first; if weak/hidden (hat, helmet, shadow, turned away), fuse with Pose/Person! */
  var det = await _v78GetMainDet();
  var faces = _v84ListFaces(det, el, 'none');
  var f0 = faces[0] || null;
  if (!f0 || f0.conf < 0.35) {
    var fEnh = _v84ListFaces(det, el, 'brightness(150%) contrast(128%)')[0] || null;
    if (fEnh && (!f0 || fEnh.conf > f0.conf)) f0 = fEnh;
  }
  if (f0 && f0.conf >= 0.54) return f0;

  /* Context clues fallback: Pose (shoulders/head) then Person (clothes/helmet/uniform) */
  var pose0 = null, pers0 = null;
  try {
    var plS = await _v84GetPoseDet();
    pose0 = _v84ListPoses(plS, el, 'none')[0] || _v84ListPoses(plS, el, 'brightness(140%) contrast(120%)')[0] || null;
  } catch (e) {}
  if (f0 && pose0) {
    /* Blend weak face + reliable shoulders for rock-solid helmet/shadow framing */
    return {
      fx: clamp(f0.fx * 0.45 + pose0.fx * 0.55, 0, 1),
      fy: clamp(f0.fy * 0.45 + pose0.fy * 0.55, 0, 1),
      noseX: f0.noseX,
      bw: Math.max(f0.bw, pose0.bw),
      bh: Math.max(f0.bh, pose0.bh),
      turn: f0.turn || pose0.turn,
      conf: Math.max(f0.conf, pose0.conf),
      kind: 'face+pose', count: f0.count
    };
  }
  if (pose0) return pose0;

  try {
    var odS = await _v84GetObjDet();
    pers0 = _v84ListPersons(odS, el, 'none')[0] || _v84ListPersons(odS, el, 'brightness(140%) contrast(120%)')[0] || null;
  } catch (e) {}
  if (f0 && pers0) {
    return {
      fx: clamp(f0.fx * 0.45 + pers0.fx * 0.55, 0, 1),
      fy: clamp(f0.fy * 0.45 + pers0.fy * 0.55, 0, 1),
      noseX: f0.noseX,
      bw: Math.max(f0.bw, pers0.bw),
      bh: Math.max(f0.bh, pers0.bh),
      turn: f0.turn,
      conf: Math.max(f0.conf, pers0.conf),
      kind: 'face+person', count: pers0.count
    };
  }
  if (pers0) return pers0;
  return f0;
}

/* Temporarily swap active strategy during a scan */
var _v84CurStrat = 'smart';
_v76DetectFrame = function (el) { return _v84DetectByStrategy(el, _v84CurStrat); };

async function _v84RunWithStrategy(sh, slot, strat, forceWrite) {
  var bg = sh && getActVar(sh) ? getActVar(sh).bg : null;
  if (!bg) return;
  var keyName = slot === 'focus' ? 'focusTrack' : 'faceTrack';
  var oldPreset = Object.assign({}, _V81_PRESETS[slot]);
  if (strat === 'wide') {
    _V81_PRESETS[slot] = Object.assign({}, oldPreset, {
      maxHeadW: 0.46, maxHeadH: 0.38, centerBlend: 0.28, profileBias: 0.28, targetY: 0.34
    });
  } else if (strat === 'person' || strat === 'pose') {
    _V81_PRESETS[slot] = Object.assign({}, oldPreset, {
      maxHeadW: 0.58, maxHeadH: 0.46, centerBlend: 0.14, profileBias: slot === 'focus' ? 0.14 : 0.0
    });
  }
  _v84CurStrat = strat;
  _v81SetBusy(true);
  try {
    state.faceTrackGlobal = true;
    state.ftGlobal = 'on';
    await _v78GetMainDet();
    pushUndo((slot === 'focus' ? 'Focus' : 'Face') + ' [' + _V84_STRAT_LBL[strat] + ']');
    var r = await _v81ScanSlot(sh, slot, function (i, n) {
      setStatus(slot.toUpperCase() + ' [' + _V84_STRAT_LBL[strat] + '] "' + sh.name + '": ' + i + '/' + n + '...');
    });
    if (!r.ok) {
      undoStack.pop(); updUndoUI();
      setStatus('[' + _V84_STRAT_LBL[strat] + '] found no clear subject on "' + sh.name + '" (click redo to try next mode).');
    } else {
      if (bg[keyName]) bg[keyName].strategy = strat;
      scheduleSave(); _v81SyncHeader(); renderTimeline(); renderInsp(); reqRender();
      setStatus(slot.toUpperCase() + ' [' + _V84_STRAT_LBL[strat] + '] locked "' + sh.name + '" (' + r.found + '/' + r.total + 'f, ' + Math.round(r.conf * 100) + '%)');
    }
  } catch (err) {
    setStatus('Retry error: ' + (err.message || err));
  } finally {
    _V81_PRESETS[slot] = oldPreset;
    _v84CurStrat = 'smart';
    _v81SetBusy(false);
  }
}

/* Override _v83Redo: single-shot redo CYCLES through Smart -> Person -> Pose -> Wide -> Bright -> Alt #2! */
var _v84OrigV83Redo = _v83Redo;
_v83Redo = function (slot, allShots) {
  if (allShots) {
    _v84CurStrat = 'smart';
    return _v84OrigV83Redo(slot, true);
  }
  var sh = curShotAt(currentT) || getShot(activeShotId);
  var bg = sh && getActVar(sh) ? getActVar(sh).bg : null;
  if (!sh || !bg) return;
  var keyName = slot === 'focus' ? 'focusTrack' : 'faceTrack';
  var curStrat = (bg[keyName] && bg[keyName].strategy) ? bg[keyName].strategy : 'smart';
  var idx = _V84_STRATS.indexOf(curStrat);
  var nextStrat = _V84_STRATS[(idx + 1) % _V84_STRATS.length];
  _v84RunWithStrategy(sh, slot, nextStrat, true);
};

/* Update tooltips on single-shot redo buttons so it's crystal clear */
if ($('faceRedoBtn')) $('faceRedoBtn').title = 'Try next FACE method (Smart -> Person/Clothes -> Pose -> Wide -> Bright -> Alt #2)';
if ($('focusRedoBtn')) $('focusRedoBtn').title = 'Try next FOCUS method (Smart -> Person/Clothes -> Pose -> Wide -> Bright -> Alt #2)';

/* Add 1-click Strategy Pills inside the Inspector Framing Layers card */
var _v84OrigInsp = renderInsp;
renderInsp = function () {
  _v84OrigInsp();
  if (sel.kind !== 'shot' || activeInspTab !== 'basic') return;
  var card = $doc().querySelector('#inspBody .ft-card');
  var sh = getShot(sel.id), bg = sh && getActVar(sh) ? getActVar(sh).bg : null;
  if (!card || !sh || !bg || card.querySelector('.ft-strats')) return;
  var m = _v81ShotMode(bg);
  var slot = (m === 'focus' || m === 'face') ? m : (_v81HasTrack(bg, 'focus') ? 'focus' : 'face');
  var tr = slot === 'focus' ? bg.focusTrack : bg.faceTrack;
  var activeS = (tr && tr.strategy) ? tr.strategy : 'smart';
  var lbl = document.createElement('div');
  lbl.className = 'note';
  lbl.style.cssText = 'font-size:.63rem;margin-top:2px';
  lbl.textContent = 'Retry ' + slot.toUpperCase() + ' with context mode:';
  var grid = document.createElement('div');
  grid.className = 'ft-strats';
  _V84_STRATS.forEach(function (st) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = (st === activeS && tr) ? 'on' : '';
    b.textContent = _V84_STRAT_LBL[st];
    b.title = 'Re-scan ' + slot.toUpperCase() + ' using ' + _V84_STRAT_LBL[st] + ' detection';
    b.onclick = function () { _v84RunWithStrategy(sh, slot, st, true); };
    grid.appendChild(b);
  });
  card.appendChild(lbl);
  card.appendChild(grid);
};
/* PT_V85_RESET_VS_RETRY_BTNS */
var _v85ResetSvg = '<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>';
var _v85CycleSvg = '<svg viewBox="0 0 24 24"><path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>';

/* Remember clean baseZoomMul whenever a strategy finishes scanning */
var _v85OrigScan = _v81ScanSlot;
_v81ScanSlot = async function (sh, slot, onProgress) {
  var res = await _v85OrigScan(sh, slot, onProgress);
  if (res && res.ok) {
    var bg = sh && getActVar(sh) ? getActVar(sh).bg : null;
    var keyName = slot === 'focus' ? 'focusTrack' : 'faceTrack';
    if (bg && bg[keyName]) {
      bg[keyName].baseZoomMul = bg[keyName].zoomMul !== undefined ? +bg[keyName].zoomMul : 1.0;
    }
  }
  return res;
};

/* Sync busy state onto Reset buttons too */
var _v85OrigBusy = _v81SetBusy;
_v81SetBusy = function (on) {
  _v85OrigBusy(on);
  ['faceResetBtn', 'focusResetBtn'].forEach(function (id) {
    var b = $(id); if (b) b.classList.toggle('busy', Boolean(on));
  });
};

/* Reset: snaps manual nudges/zoom back to clean saved result in 0ms (or re-runs SAME strategy if clean or stale) */
function _v85ResetSame(slot) {
  var sh = curShotAt(currentT) || getShot(activeShotId);
  var bg = sh && getActVar(sh) ? getActVar(sh).bg : null;
  if (!sh || !bg) return;
  var keyName = slot === 'focus' ? 'focusTrack' : 'faceTrack';
  var tr = bg[keyName];
  if (!tr || !Array.isArray(tr.pts) || !tr.pts.length) {
    _v84RunWithStrategy(sh, slot, 'smart', true);
    return;
  }
  var baseZ = tr.baseZoomMul !== undefined ? +tr.baseZoomMul : 1.0;
  var stale = typeof _v83IsTrackStale === 'function' && _v83IsTrackStale(bg, tr);
  var editedByHand = ((+tr.offX || 0) !== 0) || ((+tr.offY || 0) !== 0) || (Math.abs((+tr.zoomMul || 1) - baseZ) > 0.01);
  var curStrat = tr.strategy || 'smart';

  state.faceTrackGlobal = true;
  state.ftGlobal = 'on';
  bg.ftActive = slot;

  if (editedByHand && !stale) {
    pushUndo('Reset ' + slot.toUpperCase() + ' Edits');
    tr.offX = 0;
    tr.offY = 0;
    tr.zoomMul = baseZ;
    scheduleSave(); _v81SyncHeader(); renderTimeline(); renderInsp(); reqRender();
    setStatus('Reset ' + slot.toUpperCase() + ' [' + (_V84_STRAT_LBL[curStrat] || curStrat) + '] back to clean frame!');
    return;
  }
  _v84RunWithStrategy(sh, slot, curStrat, true);
}

/* Mount Reset button right between main button and Cycle button, and give Cycle button the 2-arrow icon */
(function _v85MountResetBtns() {
  var defs = [
    ['faceBtn',  'faceResetBtn',  'faceRedoBtn',  'face',  'Reset FACE edits back to clean saved result (or re-run same method)', 'Try next FACE method (Smart -> Person -> Pose -> Wide -> Bright -> Alt #2)'],
    ['focusBtn', 'focusResetBtn', 'focusRedoBtn', 'focus', 'Reset FOCUS edits back to clean saved result (or re-run same method)', 'Try next FOCUS method (Smart -> Person -> Pose -> Wide -> Bright -> Alt #2)']
  ];
  defs.forEach(function (df) {
    var mainB = $(df[0]), redoB = $(df[2]);
    if (!mainB || !redoB) return;
    if (!$(df[1])) {
      var rst = document.createElement('button');
      rst.type = 'button';
      rst.id = df[1];
      rst.className = 'btn-xs ft-reset';
      rst.title = df[4];
      rst.innerHTML = _v85ResetSvg;
      rst.onclick = function (e) { e.stopPropagation(); _v85ResetSame(df[3]); };
      redoB.parentNode.insertBefore(rst, redoB);
    }
    redoB.innerHTML = _v85CycleSvg;
    redoB.title = df[5];
  });
})();

/* Also upgrade Re-Scan buttons inside the Inspector card to clear Reset Same vs Try Next */
var _v85OrigInsp = renderInsp;
renderInsp = function () {
  _v85OrigInsp();
  if (sel.kind !== 'shot' || activeInspTab !== 'basic') return;
  var card = $doc().querySelector('#inspBody .ft-card');
  var sh = getShot(sel.id), bg = sh && getActVar(sh) ? getActVar(sh).bg : null;
  if (!card || !sh || !bg) return;
  var tools = card.querySelector('.v83-tools');
  if (!tools || tools.dataset.v85 === '1') return;
  tools.dataset.v85 = '1';
  var m = _v81ShotMode(bg);
  var slot = (m === 'focus' || m === 'face') ? m : (_v81HasTrack(bg, 'focus') ? 'focus' : 'face');
  var tr = slot === 'focus' ? bg.focusTrack : bg.faceTrack;
  var stratLbl = _V84_STRAT_LBL[(tr && tr.strategy) || 'smart'] || 'Smart';
  var row = tools.querySelector('.cc-g2');
  if (row) {
    row.innerHTML =
      '<button type="button" class="btn-xs" title="Reset edits / re-run the same ' + stratLbl + ' framing" onclick="goTo(' + (sh.start + 0.05).toFixed(2) + ',\'shot\',\'' + sh.id + '\');_v85ResetSame(\'' + slot + '\')">&#x21BA; Reset (' + stratLbl + ')</button>'
      + '<button type="button" class="btn-xs" title="Cycle to the next detection method" onclick="goTo(' + (sh.start + 0.05).toFixed(2) + ',\'shot\',\'' + sh.id + '\');_v83Redo(\'' + slot + '\',false)">&#x21C4; Try Next</button>';
  }
};
/* PT_V86_ALL_RESET_AND_CYCLE */
var _v86OrigBusy = _v81SetBusy;
_v81SetBusy = function (on) {
  _v86OrigBusy(on);
  ['faceAllResetBtn', 'focusAllResetBtn'].forEach(function (id) {
    var b = $(id); if (b) b.classList.toggle('busy', Boolean(on));
  });
};

async function _v86ResetAll(slot) {
  var lbl = slot === 'focus' ? 'FOCUS' : 'FACE';
  var keyName = slot === 'focus' ? 'focusTrack' : 'faceTrack';
  var list = state.shots || [];

  var edited = 0, saved = 0;
  list.forEach(function (s) {
    var bg = getActVar(s) && getActVar(s).bg;
    var tr = bg && bg[keyName];
    if (!tr || !Array.isArray(tr.pts) || !tr.pts.length) return;
    saved++;
    var baseZ = tr.baseZoomMul !== undefined ? +tr.baseZoomMul : 1.0;
    var stale = typeof _v83IsTrackStale === 'function' && _v83IsTrackStale(bg, tr);
    var handEdited = ((+tr.offX || 0) !== 0) || ((+tr.offY || 0) !== 0) || (Math.abs((+tr.zoomMul || 1) - baseZ) > 0.01);
    if (handEdited && !stale) edited++;
  });

  state.faceTrackGlobal = true;
  state.ftGlobal = 'on';

  if (edited > 0) {
    pushUndo('Reset All ' + lbl + ' Edits');
    list.forEach(function (s) {
      var bg = getActVar(s) && getActVar(s).bg;
      var tr = bg && bg[keyName];
      if (!tr || !Array.isArray(tr.pts) || !tr.pts.length) return;
      tr.offX = 0;
      tr.offY = 0;
      tr.zoomMul = tr.baseZoomMul !== undefined ? +tr.baseZoomMul : 1.0;
      bg.ftActive = slot;
    });
    scheduleSave(); _v81SyncHeader(); renderTimeline(); renderInsp(); reqRender();
    setStatus('Reset ' + edited + ' edited ' + lbl + ' shot(s) back to clean saved framing!');
    return;
  }

  if (saved > 0 && !confirm('Re-scan ' + lbl + ' on ALL shots? Each shot keeps its own saved method (Smart / Person / Pose / etc.).')) {
    return;
  }

  _v81SetBusy(true);
  try {
    await _v78GetMainDet();
    pushUndo('Re-Scan All ' + lbl);
    var ok = 0, noFace = 0, errCnt = 0;
    for (var s = 0; s < list.length; s++) {
      var shI = list[s], bgI = getActVar(shI) && getActVar(shI).bg;
      if (!bgI || !bgI.assetId || bgI.mode === 'card') continue;
      var strat = (bgI[keyName] && bgI[keyName].strategy) ? bgI[keyName].strategy : 'smart';
      var oldPreset = Object.assign({}, _V81_PRESETS[slot]);
      if (strat === 'wide') {
        _V81_PRESETS[slot] = Object.assign({}, oldPreset, { maxHeadW: 0.46, maxHeadH: 0.38, centerBlend: 0.28, profileBias: 0.28, targetY: 0.34 });
      } else if (strat === 'person' || strat === 'pose') {
        _V81_PRESETS[slot] = Object.assign({}, oldPreset, { maxHeadW: 0.58, maxHeadH: 0.46, centerBlend: 0.14, profileBias: slot === 'focus' ? 0.14 : 0.0 });
      }
      _v84CurStrat = strat;
      try {
        var ri = await _v81ScanSlot(shI, slot, function (i, n) {
          setStatus('Re-Scan ' + lbl + ' [' + (_V84_STRAT_LBL[strat] || strat) + '] ' + (s + 1) + '/' + list.length + ' "' + shI.name + '" ' + i + '/' + n);
        });
        if (ri.ok) {
          if (bgI[keyName]) bgI[keyName].strategy = strat;
          ok++;
        } else noFace++;
      } catch (e) { errCnt++; }
      finally { _V81_PRESETS[slot] = oldPreset; _v84CurStrat = 'smart'; }
    }
    scheduleSave(); _v81SyncHeader(); renderTimeline(); renderInsp(); reqRender();
    setStatus('Reset-Scanned ' + lbl + ' All: ' + ok + ' locked' + (noFace ? (', ' + noFace + ' no subject') : '') + (errCnt ? (', ' + errCnt + ' err') : '') + '!');
  } catch (err) {
    setStatus('Reset All error: ' + (err.message || err));
  } finally {
    _v84CurStrat = 'smart';
    _v81SetBusy(false);
  }
}

async function _v86CycleAll(slot) {
  var lbl = slot === 'focus' ? 'FOCUS' : 'FACE';
  var keyName = slot === 'focus' ? 'focusTrack' : 'faceTrack';
  var stKey = 'ftAllStrat_' + slot;
  var cur = state[stKey] || 'smart';
  var nextStrat = _V84_STRATS[(_V84_STRATS.indexOf(cur) + 1) % _V84_STRATS.length];
  var nextLbl = _V84_STRAT_LBL[nextStrat] || nextStrat;
  var list = state.shots || [];
  var targets = list.filter(function (s) {
    var bg = getActVar(s) && getActVar(s).bg;
    return bg && bg.assetId && bg.mode !== 'card';
  });
  if (!targets.length) return;
  if (!confirm('Try [' + nextLbl + '] detection across ALL ' + targets.length + ' shot(s) for ' + lbl + '?')) return;

  state[stKey] = nextStrat;
  state.faceTrackGlobal = true;
  state.ftGlobal = 'on';

  var oldPreset = Object.assign({}, _V81_PRESETS[slot]);
  if (nextStrat === 'wide') {
    _V81_PRESETS[slot] = Object.assign({}, oldPreset, { maxHeadW: 0.46, maxHeadH: 0.38, centerBlend: 0.28, profileBias: 0.28, targetY: 0.34 });
  } else if (nextStrat === 'person' || nextStrat === 'pose') {
    _V81_PRESETS[slot] = Object.assign({}, oldPreset, { maxHeadW: 0.58, maxHeadH: 0.46, centerBlend: 0.14, profileBias: slot === 'focus' ? 0.14 : 0.0 });
  }
  _v84CurStrat = nextStrat;
  _v81SetBusy(true);
  try {
    await _v78GetMainDet();
    pushUndo(lbl + ' All [' + nextLbl + ']');
    var ok = 0, noFace = 0, errCnt = 0;
    for (var s = 0; s < list.length; s++) {
      var shI = list[s], bgI = getActVar(shI) && getActVar(shI).bg;
      if (!bgI || !bgI.assetId || bgI.mode === 'card') continue;
      try {
        var ri = await _v81ScanSlot(shI, slot, function (i, n) {
          setStatus(lbl + ' All [' + nextLbl + '] ' + (s + 1) + '/' + list.length + ' "' + shI.name + '" ' + i + '/' + n);
        });
        if (ri.ok) {
          if (bgI[keyName]) bgI[keyName].strategy = nextStrat;
          ok++;
        } else noFace++;
      } catch (e) { errCnt++; }
    }
    scheduleSave(); _v81SyncHeader(); renderTimeline(); renderInsp(); reqRender();
    setStatus(lbl + ' All [' + nextLbl + ']: ' + ok + ' locked' + (noFace ? (', ' + noFace + ' no subject') : '') + (errCnt ? (', ' + errCnt + ' err') : '') + '!');
  } catch (err) {
    setStatus('Try All error: ' + (err.message || err));
  } finally {
    _V81_PRESETS[slot] = oldPreset;
    _v84CurStrat = 'smart';
    _v81SetBusy(false);
  }
}

/* Mount Reset + Cycle buttons on Face All and Focus All too */
(function _v86MountAllPairs() {
  var defs = [
    ['faceAllBtn',  'faceAllResetBtn',  'faceAllRedoBtn',  'face',
     'Reset all FACE edits back to clean saved result (or re-scan all using each shot\'s saved method)',
     'Try next detection method across ALL shots for FACE (Smart -> Person -> Pose -> Wide -> Bright -> Alt #2)'],
    ['focusAllBtn', 'focusAllResetBtn', 'focusAllRedoBtn', 'focus',
     'Reset all FOCUS edits back to clean saved result (or re-scan all using each shot\'s saved method)',
     'Try next detection method across ALL shots for FOCUS (Smart -> Person -> Pose -> Wide -> Bright -> Alt #2)']
  ];
  defs.forEach(function (df) {
    var mainB = $(df[0]), redoB = $(df[2]);
    if (!mainB || !redoB) return;
    if (!$(df[1])) {
      var rst = document.createElement('button');
      rst.type = 'button';
      rst.id = df[1];
      rst.className = 'btn-xs ft-reset';
      rst.title = df[4];
      rst.innerHTML = _v85ResetSvg;
      rst.onclick = function (e) { e.stopPropagation(); _v86ResetAll(df[3]); };
      redoB.parentNode.insertBefore(rst, redoB);
    }
    redoB.innerHTML = _v85CycleSvg;
    redoB.title = df[5];
    redoB.onclick = function (e) { e.stopPropagation(); _v86CycleAll(df[3]); };
  });
})();

/* Also hook Inspector All buttons to Reset All vs Try Next All */
var _v86OrigInsp = renderInsp;
renderInsp = function () {
  _v86OrigInsp();
  if (sel.kind !== 'shot' || activeInspTab !== 'basic') return;
  var tools = $doc().querySelector('#inspBody .ft-card .v83-tools');
  if (!tools || tools.dataset.v86 === '1') return;
  tools.dataset.v86 = '1';
  var sh = getShot(sel.id), bg = sh && getActVar(sh) ? getActVar(sh).bg : null;
  if (!bg) return;
  var m = _v81ShotMode(bg);
  var slot = (m === 'focus' || m === 'face') ? m : (_v81HasTrack(bg, 'focus') ? 'focus' : 'face');
  var lbl = slot === 'focus' ? 'Focus' : 'Face';
  var rows = tools.querySelectorAll('.cc-g2');
  if (rows.length >= 2) {
    rows[1].innerHTML =
      '<button type="button" class="btn-xs" title="Reset all edits / re-run each shot\'s saved ' + lbl + ' method" onclick="_v86ResetAll(\'' + slot + '\')">&#x21BA; Reset All ' + lbl + '</button>'
      + '<button type="button" class="btn-xs" title="Try next detection method across ALL shots for ' + lbl + '" onclick="_v86CycleAll(\'' + slot + '\')">&#x21C4; Try All ' + lbl + '</button>';
  }
};
/* PT_V88_GLOBAL_SFX_AND_TIMELINE */
function _v88ImportSfxSlice(norm, src, dstStart, maxDur) {
  const list = norm?.audioCfg?.sfxClips || [];
  if (!list.length) return;
  const gSfx = getGlobalSfx();
  list.forEach(sx => {
    if (sx.start >= src.start - 0.02 && sx.start < src.end - 0.01) {
      const off = Math.max(0, sx.start - src.start);
      if (off < maxDur - 0.02) {
        gSfx.push(mkGlobalSfx(Object.assign(clone(sx), { id: uid('sx'), start: +(dstStart + off).toFixed(3) })));
      }
    }
  });
  gSfx.sort((a, b) => a.start - b.start);
}

function _v88ImportSfxSwap(old, src, useD, delta, norm) {
  const gSfx = getGlobalSfx().filter(sx => !(sx.start >= old.start - 0.01 && sx.start < old.end - 0.02));
  if (Math.abs(delta) > 0.01) {
    gSfx.forEach(sx => { if (sx.start >= old.end - 0.02) sx.start = +Math.max(0, sx.start + delta).toFixed(3); });
  }
  state.audioCfg.sfxClips = gSfx;
  _v88ImportSfxSlice(norm, src, old.start, useD);
  if (typeof autoPackAllTracks === 'function') autoPackAllTracks(state);
}

function _v88SplitExtraAll(t, sh) {
  let n = 0;
  const gSfx = getGlobalSfx().slice();
  gSfx.forEach(sx => {
    const d = getSfxDur(sx);
    if (t > sx.start + 0.04 && t < sx.start + d - 0.04) {
      const ld = r3(t - sx.start), rd = r3(d - ld);
      const p2 = mkGlobalSfx(Object.assign(clone(sx), { id: uid('sx'), name: (sx.name || 'SFX') + ' (2)', start: t, inT: r3((sx.inT || 0) + ld), dur: rd, fadeIn: Math.max(0.008, sx.fadeIn || 0) }));
      sx.dur = ld; sx.fadeOut = Math.max(0.008, sx.fadeOut || 0);
      getGlobalSfx().push(p2); n++;
    }
  });
  if (n) getGlobalSfx().sort((a, b) => a.start - b.start);
  if (sh) {
    const vr = getActVar(sh);
    if (vr) {
      (vr.overlays || []).slice().forEach(o => {
        const s0 = sh.start + (o.off || 0), s1 = s0 + Math.min(o.dur ?? 99, Math.max(0.04, sh.end - s0));
        if (t > s0 + 0.05 && t < s1 - 0.05 && splitOvAt(sh, o, t)) n++;
      });
      (vr.vfx || []).slice().forEach(vx => {
        const s0 = sh.start + (vx.off || 0), s1 = s0 + Math.max(0.08, vx.dur || 0.45);
        if (t > s0 + 0.04 && t < s1 - 0.04 && splitVfxAt(sh, vx, t)) n++;
      });
    }
  }
  return n > 0;
}

const _v88OrigDemo = makeSandboxDemo;
makeSandboxDemo = function () {
  const p = _v88OrigDemo();
  if (typeof migrateShotsSfxToGlobal === 'function') migrateShotsSfxToGlobal(p);
  return p;
};

/* Global SFX support in Combos, Clone Moment, Ripple Delete, Grouping & Snap Points */
saveShotCombo = function (shId) {
  const sh = getShot(shId) || getShot(activeShotId) || state.shots[0]; if (!sh) return;
  const nm = (prompt('Combo preset name:', sh.name + ' Combo') || '').trim(); if (!nm) return;
  const vr = clone(getActVar(sh)); delete vr.bg.assetId;
  const relSfx = getGlobalSfx().filter(sx => sx.start >= sh.start - 0.02 && sx.start < sh.end - 0.02).map(sx => {
    const copy = clone(sx);
    copy.off = +Math.max(0, sx.start - sh.start).toFixed(3);
    delete copy.start;
    return copy;
  });
  const combo = { id: uid('cmb'), name: nm, dur: +(Math.max(0.5, sh.end - sh.start)).toFixed(2), bg: vr.bg, overlays: vr.overlays || [], vfx: vr.vfx || [], sfx: relSfx };
  const all = getCombos(); all.unshift(combo); setCombos(all);
  setStatus('Saved combo "' + nm + '" (+' + relSfx.length + ' SFX)!');
  if (activeLibTab === 'graphics' && gfxUI.cat === 'Combos') gfxRenderOnly();
};

insertComboShot = function (id) {
  const cb = getCombos().find(c => c.id === id); if (!cb) return;
  pushUndo('Insert Combo Shot');
  const st = state.shots.length ? Math.max(...state.shots.map(s => s.end)) : 0, d = Math.max(0.5, +cb.dur || 3);
  const rm = remapComboVar(cb, null);
  const sh = { id: uid('sh'), name: cb.name, start: +st.toFixed(2), end: +(st + d).toFixed(2), active: 'A', disabled: false, grp: null, notes: 'From combo: ' + cb.name, assetHint: '', expectedFile: '', variants: { A: mkVar('A', rm.bg, rm.ovs, rm.vxs, []), B: mkVar('B', { sat: 20, bri: 72 }), C: mkVar('C', { mode: 'card', fit: 'contain' }) } };
  state.shots.push(sh);
  (rm.sxs || []).forEach(sx => getGlobalSfx().push(mkGlobalSfx(Object.assign(clone(sx), { id: uid('sx'), start: +(sh.start + (sx.off || 0)).toFixed(3) }))));
  getGlobalSfx().sort((a, b) => a.start - b.start);
  state.dur = Math.max(state.dur, sh.end); activeShotId = sh.id; selectItem('shot', sh.id, sh.id, false);
  scheduleSave(); refreshAll(); setStatus('Inserted combo shot: ' + cb.name);
};

applyComboToShot = function (id) {
  const cb = getCombos().find(c => c.id === id), sh = getShot(activeShotId) || state.shots[0]; if (!cb || !sh) return;
  pushUndo('Apply Combo');
  const vr = getActVar(sh), keep = { assetId: vr.bg.assetId, trim: vr.bg.trim, speed: vr.bg.speed, vol: vr.bg.vol };
  const rm = remapComboVar(cb, keep.assetId); Object.assign(vr.bg, rm.bg, keep);
  vr.overlays = vr.overlays.concat(rm.ovs); vr.vfx = vr.vfx.concat(rm.vxs);
  (rm.sxs || []).forEach(sx => getGlobalSfx().push(mkGlobalSfx(Object.assign(clone(sx), { id: uid('sx'), start: +(sh.start + (sx.off || 0)).toFixed(3) }))));
  getGlobalSfx().sort((a, b) => a.start - b.start);
  scheduleSave(); refreshAll(); setStatus('Applied combo "' + cb.name + '" to ' + sh.name);
};

cloneWholeMoment = function (shId) {
  const sh = getShot(shId) || getShot(activeShotId); if (!sh) return;
  pushUndo('Clone Moment');
  const endT = state.shots.length ? Math.max(...state.shots.map(s => s.end)) : 0;
  const dt = +(endT - sh.start).toFixed(3), gId = uid('grp');
  const ns = remapShot(sh, null); ns.name = sh.name + ' (Moment)'; ns.start = +endT.toFixed(3); ns.end = +(endT + (sh.end - sh.start)).toFixed(3); ns.grp = gId;
  state.shots.push(ns);
  const ovCues = state.cues.filter(c => c.end > sh.start + 0.05 && c.start < sh.end - 0.05);
  ovCues.forEach(c => {
    const nc = clone(c); nc.id = uid('sub'); nc.grp = gId;
    nc.start = +Math.max(0, c.start + dt).toFixed(3); nc.end = +Math.max(nc.start + 0.1, c.end + dt).toFixed(3);
    if (Array.isArray(nc.words)) nc.words.forEach(w => { w.s = +Math.max(0, w.s + dt).toFixed(3); w.e = +Math.max(w.s + 0.04, w.e + dt).toFixed(3); });
    state.cues.push(nc);
  });
  const ovSfx = getGlobalSfx().filter(sx => sx.start >= sh.start - 0.02 && sx.start < sh.end - 0.02);
  ovSfx.forEach(sx => getGlobalSfx().push(mkGlobalSfx(Object.assign(clone(sx), { id: uid('sx'), grp: gId, start: +Math.max(0, sx.start + dt).toFixed(3) }))));
  state.shots.sort((a, b) => a.start - b.start); state.cues.sort((a, b) => a.start - b.start); getGlobalSfx().sort((a, b) => a.start - b.start);
  state.subCfg.rawSrt = cuesToWordSRT(state.cues);
  state.dur = Math.max(state.dur, ns.end);
  activeShotId = ns.id; selectItem('shot', ns.id, ns.id, false); currentT = ns.start + 0.05;
  scheduleSave(); refreshAll(); setStatus('Cloned whole moment (+' + ovCues.length + ' captions, +' + ovSfx.length + ' SFX)!');
};

rippleDeleteSelected = function () {
  if (sel.kind !== 'shot' || state.shots.length <= 1) { deleteSelected(); return; }
  const sh = getShot(sel.id); if (!sh) return;
  pushUndo('Ripple Delete Shot');
  const s0 = sh.start, gap = Math.max(0, sh.end - sh.start);
  state.shots = state.shots.filter(s => s.id !== sh.id);
  state.shots.forEach(s => { if (s.start >= s0 - 0.01) { s.start = +Math.max(0, s.start - gap).toFixed(3); s.end = +Math.max(s.start + 0.2, s.end - gap).toFixed(3); } });
  if (linkageOn) {
    state.cues = state.cues.filter(c => !(c.start >= s0 - 0.02 && c.end <= sh.end + 0.02));
    state.cues.forEach(c => { if (c.start >= sh.end - 0.02) { c.start = +Math.max(0, c.start - gap).toFixed(3); c.end = +Math.max(c.start + 0.1, c.end - gap).toFixed(3); if (Array.isArray(c.words)) c.words.forEach(w => { w.s = +Math.max(0, w.s - gap).toFixed(3); w.e = +Math.max(w.s + 0.04, w.e - gap).toFixed(3); }); } });
    state.subCfg.rawSrt = cuesToWordSRT(state.cues);
    state.audioCfg.sfxClips = getGlobalSfx().filter(sx => !(sx.start >= s0 - 0.02 && sx.start < sh.end - 0.02));
    state.audioCfg.sfxClips.forEach(sx => { if (sx.start >= sh.end - 0.02) sx.start = +Math.max(0, sx.start - gap).toFixed(3); });
    if (state.audioCfg.voClips?.length) state.audioCfg.voClips.forEach(v => { if (v.start >= sh.end - 0.02) v.start = +Math.max(0, v.start - gap).toFixed(3); });
    state.markers.forEach(m => { if (m.t >= sh.end - 0.02) m.t = +Math.max(0, m.t - gap).toFixed(3); });
  }
  state.dur = Math.max(3, ...state.shots.map(s => s.end));
  activeShotId = state.shots[0].id; sel = { kind: 'none', id: null, shId: null, extraIds: [], extraRefs: [] };
  scheduleSave(); refreshAll(); setStatus('Ripple deleted shot (-' + gap.toFixed(2) + 's)');
};

groupSel = function (on) {
  const ids = [sel.id, ...(sel.extraIds || [])].filter(Boolean); if (!ids.length) return;
  pushUndo(on ? 'Group' : 'Ungroup');
  const gId = on ? uid('grp') : null;
  state.shots.forEach(s => { if (ids.includes(s.id)) s.grp = gId; Object.values(s.variants).forEach(v => { v.overlays.forEach(o => { if (ids.includes(o.id)) o.grp = gId; }); v.vfx.forEach(x => { if (ids.includes(x.id)) x.grp = gId; }); }); });
  state.cues.forEach(c => { if (ids.includes(c.id)) c.grp = gId; });
  getGlobalSfx().forEach(sx => { if (ids.includes(sx.id)) sx.grp = gId; });
  getVoClips().forEach(c => { if (ids.includes(c.id)) { materializeVoClips(); const t = state.audioCfg.voClips.find(q => q.id === c.id); if (t) t.grp = gId; } });
  getBgmClips().forEach(c => { if (ids.includes(c.id)) { materializeBgmClips(); const t = state.audioCfg.bgmClips.find(q => q.id === c.id); if (t) t.grp = gId; } });
  scheduleSave(); renderTimeline(); setStatus(on ? 'Grouped ' + ids.length + ' item(s)' : 'Ungrouped');
};

shiftGroup = function (gId, dt, skipId) {
  state.shots.forEach(s => {
    if (s.id !== skipId && s.grp === gId) { s.start = +Math.max(0, s.start + dt).toFixed(3); s.end = +Math.max(s.start + 0.2, s.end + dt).toFixed(3); }
    Object.values(s.variants).forEach(v => {
      v.overlays.forEach(o => { if (o.id !== skipId && o.grp === gId) o.off = +Math.max(0, o.off + dt).toFixed(3); });
      v.vfx.forEach(x => { if (x.id !== skipId && x.grp === gId) x.off = +Math.max(0, x.off + dt).toFixed(3); });
    });
  });
  state.cues.forEach(c => { if (c.id !== skipId && c.grp === gId) { c.start = +Math.max(0, c.start + dt).toFixed(3); c.end = +Math.max(c.start + 0.1, c.end + dt).toFixed(3); if (Array.isArray(c.words)) c.words.forEach(w => { w.s = +Math.max(0, w.s + dt).toFixed(3); w.e = +Math.max(w.s + 0.04, w.e + dt).toFixed(3); }); } });
  getGlobalSfx().forEach(sx => { if (sx.id !== skipId && sx.grp === gId) sx.start = +Math.max(0, sx.start + dt).toFixed(3); });
  if (state.audioCfg.voClips) state.audioCfg.voClips.forEach(c => { if (c.id !== skipId && c.grp === gId) c.start = +Math.max(0, c.start + dt).toFixed(3); });
  if (state.audioCfg.bgmClips) state.audioCfg.bgmClips.forEach(c => { if (c.id !== skipId && c.grp === gId) c.start = +Math.max(0, c.start + dt).toFixed(3); });
  state.shots.sort((a, b) => a.start - b.start); state.cues.sort((a, b) => a.start - b.start); getGlobalSfx().sort((a, b) => a.start - b.start);
};

buildSnapPts = function (ignoreId = null, includePH = true) {
  const pts = includePH ? [currentT, 0, state.dur] : [0, state.dur];
  state.shots.forEach(s => {
    if (s.id !== ignoreId) pts.push(s.start, s.end);
    const vr = getActVar(s); if (!vr) return;
    (vr.overlays || []).forEach(o => { if (o.id !== ignoreId && !o.disabled && o.visible) { const os = s.start + (o.off || 0), oe = Math.min(state.dur, os + Math.min(o.dur || 0, s.end - s.start)); pts.push(os, oe); } });
  });
  getGlobalSfx().forEach(x => { if (x.id !== ignoreId && !x.disabled) { pts.push(x.start, x.start + getSfxDur(x)); } });
  state.cues.forEach(c => { if (c.id !== ignoreId && !c.disabled) pts.push(c.start, c.end); });
  getVoClips().forEach(c => { if (c.id !== ignoreId && !c.disabled) pts.push(c.start, c.start + c.dur); });
  getBgmClips().forEach(c => { if (c.id !== ignoreId && !c.disabled) pts.push(c.start, c.start + c.dur); });
  (state.audioCfg.silences || []).forEach(x => pts.push(x.start, x.end));
  state.markers.forEach(m => pts.push(m.t));
  return pts;
};

/* Unified deleteTrack shifting locks, hides, mutes, solos, tall, compact, names, colors */
deleteTrack = function (fam, idx) {
  if (idx <= 0) return;
  const hit = [];
  const collect = a => (a || []).forEach(o => { if ((o.lane || 0) === idx) hit.push(o); });
  if (fam === 'vfx') state.shots.forEach(s => Object.values(s.variants).forEach(v => collect(v.overlays)));
  else if (fam === 'fx') state.shots.forEach(s => Object.values(s.variants).forEach(v => collect(v.vfx)));
  else if (fam === 'sfx') collect(getGlobalSfx());
  else if (fam === 'vo') collect(getVoClips());
  else if (fam === 'bgm') collect(getBgmClips());
  if (hit.length && !confirm(fam.toUpperCase() + ' ' + (idx + 1) + ' has ' + hit.length + ' clip(s). Move them to Track 1 and remove this track?')) return;
  pushUndo('Delete Track');
  const shf = o => { const ln = o.lane || 0; if (ln === idx) o.lane = 0; else if (ln > idx) o.lane = ln - 1; };
  if (fam === 'vfx') { state.shots.forEach(s => Object.values(s.variants).forEach(v => v.overlays.forEach(shf))); state.tracks.vfxCount = Math.max(1, getAllVfxCount() - 1); }
  else if (fam === 'fx') { state.shots.forEach(s => Object.values(s.variants).forEach(v => v.vfx.forEach(shf))); state.tracks.fxCount = Math.max(1, getAllFxCount() - 1); }
  else if (fam === 'sfx') { getGlobalSfx().forEach(shf); state.tracks.sfxCount = Math.max(1, getAllSfxCount() - 1); }
  else if (fam === 'vo') { materializeVoClips(); state.audioCfg.voClips.forEach(shf); state.tracks.voCount = Math.max(1, getAllVoCount() - 1); }
  else if (fam === 'bgm') { materializeBgmClips(); state.audioCfg.bgmClips.forEach(shf); state.tracks.bgmCount = Math.max(1, getAllBgmCount() - 1); }
  ['locks', 'hides', 'mutes', 'solos', 'tall', 'compact'].forEach(st => {
    const m = state.tracks[st]; if (!m) return;
    const nm = {};
    Object.entries(m).forEach(([k, v]) => {
      if (!k.startsWith(fam + '_')) { nm[k] = v; return; }
      const n = +k.split('_')[1];
      if (n < idx) nm[k] = v; else if (n > idx) nm[fam + '_' + (n - 1)] = v;
    });
    state.tracks[st] = nm;
  });
  if (state.tracks.names?.[fam]) state.tracks.names[fam].splice(idx, 1);
  if (state.tracks.colors?.[fam]) state.tracks.colors[fam].splice(idx, 1);
  scheduleSave(); renderTimeline(); reqRender(); setStatus('Removed ' + fam.toUpperCase() + ' ' + (idx + 1));
};

/* Upgrade Global SFX Timeline Renderer: KFs, Fade handles, Curves, Group, Multi-Drag */
_v66RenderGlobalSfxOnTL = function () {
  const lw = $('tlLanes'); if (!lw) return;
  const { pxS, viewS, viewE } = getTLScale();
  const sfxCnt = getAllSfxCount();
  const lanes = {};
  for (let i = 0; i < sfxCnt; i++) { const el = lw.querySelector('.tl-lane[data-lane="sfx_' + i + '"]'); if (el) lanes[i] = el; }
  const fbLane = lanes[0] || lw.querySelector('.tl-lane[data-fam="sfx"]'); if (!fbLane) return;

  getGlobalSfx().forEach(sx => {
    const d = getSfxDur(sx), s = sx.start;
    if (s + d <= viewS || s >= viewE) return;
    const lane = lanes[sx.lane || 0] || fbLane;
    const cs = Math.max(viewS, s), ce = Math.min(viewE, s + d);
    const miss = !isSfxReady(sx);
    const isSel = (sel.kind === 'sfx' && sel.id === sx.id) || (sel.extraIds || []).includes(sx.id);
    const sm = sx.source === 'custom' && sx.assetId ? mediaPool[sx.assetId] : null;
    const el = document.createElement('div');
    el.className = 'tl-item c-sfx' + (miss ? ' missing-sfx' : '') + (isSel ? ' sel' : '') + (sx.grp ? ' grp' : '') + (sx.disabled ? ' off' : '');
    el.dataset.kind = 'sfx'; el.dataset.id = sx.id; el.dataset.shid = '';
    el.style.left = ((cs - viewS) * pxS) + 'px';
    el.style.width = Math.max(16, (ce - cs) * pxS) + 'px';
    const wHtml = sm?.peaks?.length ? '<canvas class="tl-wave" data-wf="' + sm.id + '" data-in="' + (sx.inT || 0) + '" data-out="' + ((sx.inT || 0) + d) + '" width="' + Math.min(1400, Math.max(40, Math.round(d * pxS))) + '" height="30"></canvas>'
      : (sx.source === 'builtin' && typeof getSlotWaveHtml === 'function' ? getSlotWaveHtml(sx.kind, sx.inT || 0, d, pxS) : '');
    const kfHtml = (sx.kfs || []).map((k, ki) => '<div class="tl-kf" data-kfi="' + ki + '" title="' + esc(k.prop) + ': ' + k.v + ' @ ' + (+k.t || 0).toFixed(2) + 's" style="left:' + (clamp((+k.t || 0) / Math.max(0.04, d)) * 100) + '%"></div>').join('');
    const fadeHtml = (sx.fadeIn > 0 ? '<div class="tl-fadeL"></div>' : '') + (sx.fadeOut > 0 ? '<div class="tl-fadeR"></div>' : '');
    const tc = getClipTagCol('sfx', sx.id, null); if (tc) el.style.borderLeft = '4px solid ' + tc;
    el.title = (miss ? 'MISSING: ' : '') + (sx.expectedFile || sx.name || sx.kind) + ' @ ' + s.toFixed(2) + 's (' + d.toFixed(2) + 's)';
    el.innerHTML = wHtml + '<div class="tl-hL"></div>' + fadeHtml + '<div style="position:relative;z-index:2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;pointer-events:none"><span class="tl-pill">' + esc(sx.name || sx.kind) + (miss ? '<span class="sfx-miss-tag">[NO FILE]</span>' : '') + '</span></div>' + kfHtml + '<div class="tl-hR"></div>';

    el.onpointerdown = ev => {
      ev.stopPropagation();
      if (toolMode === 'blade') { const rc = $('tlRuler').getBoundingClientRect(); currentT = clamp(viewS + (ev.clientX - rc.left) / pxS, 0, state.dur); selectItem('sfx', sx.id, null, false); splitAtPlayhead(); return; }
      const edge = ev.target.classList.contains('tl-hL') ? 'L' : ev.target.classList.contains('tl-hR') ? 'R' : 'M';
      const _inMulti = Boolean((sel.extraIds || []).length && (sx.id === sel.id || (sel.extraIds || []).includes(sx.id)));
      if (!_inMulti || ev.shiftKey) {
        selectItem('sfx', sx.id, null, ev.shiftKey);
        if (!ev.shiftKey) lw.querySelectorAll('.tl-item.sel,.tr-bow.sel').forEach(x => x.classList.remove('sel'));
      }
      el.classList.add('sel');
      const x0 = ev.clientX, y0 = ev.clientY; let moved = false, finalT = s, finalE = s + d, tgtLane = sx.lane || 0, newEdge = false;
      const pts = buildSnapPts(sx.id);
      const mv = me => {
        const rawDt = (me.clientX - x0) / pxS, rawDy = me.clientY - y0;
        if (!moved && Math.abs(me.clientX - x0) < 3 && Math.abs(rawDy) < 6) return;
        if (!moved) { pushUndo('Move SFX'); moved = true; }
        lw.querySelectorAll('.tl-lane.drag-tgt').forEach(x => x.classList.remove('drag-tgt'));
        if (edge === 'M') {
          const sn = snapTime(s + rawDt, pxS, pts, true);
          finalT = Math.max(0, sn.snapped ? sn.t : s + rawDt); finalE = finalT + d;
          const famLanes = [...lw.querySelectorAll('.tl-lane[data-fam="sfx"]')];
          const hit = famLanes.find(l => { const r = l.getBoundingClientRect(); return me.clientY >= r.top && me.clientY <= r.bottom; });
          newEdge = false;
          if (hit) { hit.classList.add('drag-tgt'); tgtLane = +hit.dataset.idx; hideNewTrkBar(); }
          else if (famLanes.length && me.clientY > famLanes[famLanes.length - 1].getBoundingClientRect().bottom + 6) {
            newEdge = true; showNewTrkBar(famLanes[famLanes.length - 1].getBoundingClientRect(), 'bot', '+ Release for New SFX Track');
          } else hideNewTrkBar();
          el.style.zIndex = 25; el.style.transform = 'translate(' + ((finalT - s) * pxS) + 'px,' + rawDy + 'px)';
        } else if (edge === 'L') {
          finalT = clamp(s + rawDt, 0, s + d - 0.05); el.style.transform = 'translateX(' + ((finalT - s) * pxS) + 'px)'; el.style.width = Math.max(12, (s + d - finalT) * pxS) + 'px';
        } else {
          finalE = Math.max(s + 0.05, s + d + rawDt); el.style.width = Math.max(12, (finalE - s) * pxS) + 'px';
        }
        showTLTip(me.clientX, me.clientY, finalT, finalE);
      };
      const up = () => {
        window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
        hideTLTip(); hideNewTrkBar(); el.style.transform = ''; el.style.zIndex = '';
        lw.querySelectorAll('.tl-lane.drag-tgt').forEach(x => x.classList.remove('drag-tgt'));
        if (moved) {
          if (newEdge) { const n = getAllSfxCount(); state.tracks.sfxCount = n + 1; tgtLane = n; }
          sx.lane = tgtLane;
          if (edge === 'M') {
            const dt = finalT - s;
            sx.start = +finalT.toFixed(3);
            if (sx.grp && Math.abs(dt) > 0.005) shiftGroup(sx.grp, dt, sx.id);
            if (_inMulti && (sel.extraRefs || []).length) shiftSelectedExtras(dt, sx.id, sx.grp || null);
          } else if (edge === 'L') {
            const dd = finalT - s; sx.start = +finalT.toFixed(3); sx.inT = +Math.max(0, (sx.inT || 0) + dd).toFixed(3); sx.dur = +Math.max(0.05, d - dd).toFixed(3);
          } else {
            sx.dur = +Math.max(0.05, finalE - s).toFixed(3);
          }
          getGlobalSfx().sort((a, b) => a.start - b.start);
          scheduleSave(); renderTimeline(); renderInsp();
        } else {
          if (_inMulti && !ev.shiftKey) { selectItem('sfx', sx.id, null, false); renderTimeline(); }
          renderInsp();
        }
      };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
    };

    if (sx.kfs?.length) bindKFDrag(el, 'sfx', sx.id, null, sx.kfs, Math.max(0.04, d));
    el.ondblclick = ev => { ev.stopPropagation(); playSFXItem(sx); };
    el.oncontextmenu = ev => { ev.preventDefault(); ev.stopPropagation(); selectItem('sfx', sx.id, null, false); renderTimeline(); renderInsp(); openClipMenu(ev.clientX, ev.clientY, 'sfx', sx.id, null); };
    lane.appendChild(el);

    if (sm?.peaks?.length) {
      const wc = el.querySelector('canvas.tl-wave');
      if (wc && typeof _v64DrawCapWave === 'function') _v64DrawCapWave(wc, sm.peaks, sm.dur || 1, sx.inT || 0, (sx.inT || 0) + d, '#ff6b81', '#ffae33', 0.74, false);
    } else if (sx.source === 'builtin') {
      const wc = el.querySelector('canvas.tl-wave[data-wslot]');
      const pk = wc && typeof getSlotPeaks === 'function' ? getSlotPeaks(wc.dataset.wslot) : null;
      if (wc && pk?.peaks?.length && typeof _v64DrawCapWave === 'function') _v64DrawCapWave(wc, pk.peaks, pk.dur || 1, +wc.dataset.in, +wc.dataset.out, '#ff6b81', '#ffae33', 0.74, false);
    }
    const db = clipGetDb(sx, true), rbY = clamp(88 - ((db + 40) / 55) * 76, 12, 88);
    const rb = document.createElement('div'); rb.className = 'aud-rb'; rb.style.top = rbY + '%'; rb.title = 'Volume: ' + fmtDb(db) + ' dB';
    rb.onpointerdown = ev => {
      ev.stopPropagation(); ev.preventDefault(); pushUndo('SFX Volume'); const rc = el.getBoundingClientRect();
      const mv = me => { const pct = clamp((me.clientY - rc.top) / Math.max(10, rc.height), 0.12, 0.88), ndb = +((88 - pct * 100) / 76 * 55 - 40).toFixed(1); rb.style.top = (pct * 100) + '%'; clipSetDb(sx, ndb <= -39.5 ? -60 : ndb, true); rb.title = 'Volume: ' + fmtDb(ndb) + ' dB'; };
      const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); scheduleSave(); renderInsp(); };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
    };
    el.appendChild(rb);
    if (Array.isArray(sx.kfs) && sx.kfs.some(k => k.prop === 'db')) {
      let pts = ''; for (let i = 0; i <= 12; i++) { const u = i / 12, dAt = evalKF(db, sx.kfs, 'db', u * d), py = clamp(88 - ((dAt + 40) / 55) * 76, 8, 92); pts += (u * 100).toFixed(1) + ',' + py.toFixed(1) + ' '; }
      el.insertAdjacentHTML('beforeend', '<svg class="aud-curve" viewBox="0 0 100 100" preserveAspectRatio="none"><polyline fill="none" stroke="#FFD400" stroke-width="2" points="' + pts.trim() + '"/></svg>');
    }
    ['l', 'r'].forEach(side => {
      const fh = document.createElement('div'); fh.className = 'aud-fh ' + side; fh.title = 'Drag for Fade ' + (side === 'l' ? 'In' : 'Out');
      fh.onpointerdown = ev => {
        ev.stopPropagation(); ev.preventDefault(); pushUndo('SFX Fade'); const rc = el.getBoundingClientRect();
        const mv = me => { const u = side === 'l' ? clamp((me.clientX - rc.left) / Math.max(10, rc.width), 0, 0.9) : clamp((rc.right - me.clientX) / Math.max(10, rc.width), 0, 0.9); const fd = +(u * d).toFixed(2); sx[side === 'l' ? 'fadeIn' : 'fadeOut'] = fd; fh.title = 'Fade ' + (side === 'l' ? 'In' : 'Out') + ': ' + fd + 's'; };
        const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); scheduleSave(); renderTimeline(); renderInsp(); };
        window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
      };
      el.appendChild(fh);
    });
  });
};

/* Caption words sync + Global SFX Audio FX Preset dropdown */
function syncCueWordsAfterTextEdit(c) {
  if (!c || !Array.isArray(c.words) || !c.words.length) return;
  const ws = String(c.text || '').trim().split(/\s+/).filter(Boolean);
  if (!ws.length) { delete c.words; return; }
  if (ws.length === c.words.length) {
    ws.forEach((w, i) => { c.words[i].w = w; });
  } else {
    const wt = ws.map(wordWeightSmart), sum = wt.reduce((a, b) => a + b, 0);
    let cur = c.start;
    c.words = ws.map((w, i) => { const dur = ((c.end - c.start) * wt[i]) / Math.max(1, sum), o = { w, s: +cur.toFixed(3), e: +(cur + dur).toFixed(3) }; cur += dur; return o; });
  }
  state.subCfg.rawSrt = cuesToWordSRT(state.cues);
}

const _v88OrigDblClick = onClipDblClick;
onClipDblClick = function (kind, id, shId) {
  if (kind === 'sub') {
    const c = state.cues.find(x => x.id === id); if (!c) return;
    const nt = prompt('Edit subtitle text:', c.text); if (nt === null) return;
    pushUndo('Edit Subtitle'); c.text = nt.trim(); syncCueWordsAfterTextEdit(c);
    state.subCfg.rawSrt = cuesToWordSRT(state.cues);
    scheduleSave(); renderTimeline(); renderInsp(); reqRender();
    return;
  }
  return _v88OrigDblClick(kind, id, shId);
};

const _v88OrigInsp = renderInsp;
renderInsp = function () {
  _v88OrigInsp();
  if (sel.kind === 'sfx' && sel.id && activeInspTab !== 'kf') {
    const sx = findGlobalSfx(sel.id), sec = $doc().querySelector('#inspBody .cc-body');
    if (sx && sec && !sec.querySelector('[data-v88audfx]')) {
      const w = $doc().createElement('div'); w.className = 'cc-flbl'; w.dataset.v88audfx = '1';
      w.innerHTML = 'Audio FX Preset<select class="cc-inp" onchange="setClipAudFx(\'sfx\',\'' + sx.id + '\',null,this.value)">' + AUD_FX_DEFS.map(([k, l]) => '<option value="' + k + '" ' + ((sx.audFx || 'none') === k ? 'selected' : '') + '>' + l + '</option>').join('') + '</select>';
      sec.appendChild(w);
    }
  }
  if (sel.kind === 'sub' && sel.id && activeInspTab === 'basic') {
    const ta = $doc().querySelector('#inspBody textarea');
    const c = state.cues.find(x => x.id === sel.id);
    if (ta && c && !ta.dataset.v88ws) {
      ta.dataset.v88ws = '1';
      ta.addEventListener('change', () => { syncCueWordsAfterTextEdit(c); renderInsp(); reqRender(); });
    }
  }
};

/* Fix detectBeats alignment & autoTrimVoSilence preserving other VO clips + db/audFx */
detectBeats = function (aid) {
  const m = aid && mediaPool[aid]; if (!m?.buf) { setStatus('Assign BGM first.'); return; }
  const clip = getBgmClips().find(c => c.assetId === aid) || { start: 0, inT: 0, dur: m.buf.duration };
  pushUndo('Detect Beats');
  const d = m.buf.getChannelData(0), sr = m.buf.sampleRate, w = Math.floor(sr * 0.05);
  const tStart = clip.inT || 0, tEnd = Math.min(m.buf.duration, tStart + (clip.dur || m.buf.duration));
  let last = -1, cnt = 0;
  for (let t = tStart; t < tEnd; t += 0.05) {
    const i0 = Math.floor(t * sr); let s = 0;
    for (let j = 0; j < w && i0 + j < d.length; j++) s += d[i0 + j] * d[i0 + j];
    const r = Math.sqrt(s / Math.max(1, w));
    if (r > 0.24 && t - last > 0.42) {
      const tlT = +(clip.start + (t - tStart)).toFixed(2);
      state.markers.push({ id: uid('mk'), t: tlT, label: 'Beat', color: '#00cae0' });
      last = t; cnt++; if (cnt > 60) break;
    }
  }
  scheduleSave(); renderTimeline(); setStatus('Added ' + cnt + ' aligned beat markers!');
};

autoTrimVoSilence = async function () {
  materializeVoClips();
  const list = state.audioCfg.voClips || []; if (!list.length) { setStatus('No VO loaded.'); return; }
  const c0 = (sel.kind === 'vo' ? list.find(x => x.id === sel.id) : null) || list[0];
  const m = mediaPool[c0.assetId]; if (!m?.buf) { setStatus('VO not decoded.'); return; }
  pushUndo('Trim VO Silences');
  const d = m.buf.getChannelData(0), sr = m.buf.sampleRate, st = Math.floor(sr * 0.02), segs = [];
  const baseIn = c0.inT || 0, maxSamp = Math.min(d.length, Math.floor((baseIn + c0.dur) * sr));
  let inSp = false, ss = baseIn;
  for (let i = Math.floor(baseIn * sr); i < maxSamp; i += st) {
    let mx = 0; for (let j = i; j < i + st && j < maxSamp; j++) mx = Math.max(mx, Math.abs(d[j]));
    const t = i / sr;
    if (mx > 0.018) { if (!inSp) { inSp = true; ss = Math.max(baseIn, t - 0.05); } }
    else if (inSp) {
      const g0 = t; let k = i; while (k < maxSamp && Math.abs(d[k]) <= 0.018) k += 4;
      if ((k - i) / sr >= 0.35) { segs.push([ss, Math.min(maxSamp / sr, g0 + 0.06)]); inSp = false; i = k - st; }
    }
  }
  if (inSp) segs.push([ss, maxSamp / sr]);
  if (segs.length <= 1) { undoStack.pop(); updUndoUI(); setStatus('No long dead pauses found.'); return; }
  let cur = c0.start || 0;
  const trimmed = segs.map(([a, b], i) => {
    const nc = mkAudClip({ id: uid('vo'), assetId: m.id, name: (c0.name || m.name) + ' #' + (i + 1), start: +cur.toFixed(3), inT: +a.toFixed(3), dur: +(b - a).toFixed(3), vol: c0.vol ?? 100, db: c0.db, normOn: c0.normOn, audFx: c0.audFx, lane: c0.lane || 0, fadeIn: 0.015, fadeOut: 0.015 });
    cur += nc.dur; return nc;
  });
  const rest = list.filter(x => x.id !== c0.id);
  state.audioCfg.voClips = rest.concat(trimmed).sort((a, b) => a.start - b.start);
  state.dur = Math.max(3, Math.ceil(Math.max(...state.audioCfg.voClips.map(x => x.start + x.dur)) * 10) / 10);
  refreshAll(); setStatus('Trimmed VO into ' + segs.length + ' tight clips!');
};

/* Debounce updProjHealth so rapid edits never rebuild the health DOM 3x */
const _v88OrigHealth = updProjHealth;
let _v88HealthRAF = 0;
updProjHealth = function () {
  if (_v88HealthRAF) return;
  _v88HealthRAF = requestAnimationFrame(() => { _v88HealthRAF = 0; _v88OrigHealth(); });
};

/* Mark clamped shots in Video -> Shots (_sv2) when source clip ends earlier than shot offset */
if (typeof _sv2RenderTimeline === 'function') {
  const _v88OrigSv2 = _sv2RenderTimeline;
  _sv2RenderTimeline = function () {
    _v88OrigSv2();
    const syncM = $('sv2SyncSel') ? $('sv2SyncSel').value : 'timeline';
    if (syncM !== 'timeline') return;
    const vm = mediaPool[$('sv2VidSel') ? $('sv2VidSel').value : ''];
    if (!vm) return;
    const vDur = Math.max(0.5, vm.dur || 1);
    const rIn = Math.max(0, +($('sv2InInp') ? $('sv2InInp').value : 0) || 0);
    const absBase = $('sv2BaseSel') && $('sv2BaseSel').value === 'abs';
    const selShots = (state.shots || []).filter(s => Boolean(_sv2.checked[s.id]));
    const t0 = selShots.length ? selShots[0].start : 0;
    const inn = $('sv2TLInner'); if (!inn) return;
    selShots.forEach(sh => {
      const off = absBase ? sh.start : (sh.start - t0);
      if (rIn + off > vDur - 0.3) {
        const el = inn.querySelector('.sv2-shot[data-sv2id="' + sh.id + '"] .sv2-trim');
        if (el) { el.style.color = '#fbbf24'; el.style.borderColor = '#fbbf24'; el.textContent = 'END!'; }
      }
    });
  };
}
/* PT_V87_CORE_AND_MEDIA_FIXES */