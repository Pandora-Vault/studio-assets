function _v81GetActiveObj(bg) {
  var m = _v81ShotMode(bg);
  if (m === 'face') return bg.faceTrack;
  if (m === 'focus') return bg.focusTrack;
  return null;
}

/* Temporarily expose whichever track (face or focus) is active as bg.faceTrack so PT_V77/V79 render cleanly */
function _v81WithActive(bg, fn) {
  if (!bg) return fn();
  var realFT = bg.faceTrack;
  var act = _v81GetActiveObj(bg);
  var swapped = (act !== realFT);
  var oldOn = act ? act.on : false;
  if (swapped) bg.faceTrack = act;
  if (act) act.on = true;
  try {
    return fn();
  } finally {
    if (act) act.on = oldOn;
    if (swapped) bg.faceTrack = realFT;
  }
}

/* Outer renderShotFrame & Outside ghost preview wrappers */
var _v81OrigRSF = renderShotFrame;
renderShotFrame = function (c2, W, H, sh, vr, t, opts) {
  var bg = vr && vr.bg;
  if (!bg) return _v81OrigRSF(c2, W, H, sh, vr, t, opts);
  var realFT = bg.faceTrack;
  var act = _v81GetActiveObj(bg);
  if (!act) {
    bg.faceTrack = null;
    try { return _v81OrigRSF(c2, W, H, sh, vr, t, opts); }
    finally { bg.faceTrack = realFT; }
  }
  return _v81WithActive(bg, function () { return _v81OrigRSF(c2, W, H, sh, vr, t, opts); });
};

if (typeof _v69CalcMediaBox === 'function') {
  var _v81OrigCalcMB = _v69CalcMediaBox;
  _v69CalcMediaBox = function (sh, vr, t) {
    var bg = vr && vr.bg;
    if (!bg) return _v81OrigCalcMB(sh, vr, t);
    var realFT = bg.faceTrack;
    var act = _v81GetActiveObj(bg);
    if (!act) {
      bg.faceTrack = null;
      try { return _v81OrigCalcMB(sh, vr, t); }
      finally { bg.faceTrack = realFT; }
    }
    return _v81WithActive(bg, function () { return _v81OrigCalcMB(sh, vr, t); });
  };
}

/* Make drag-nudge and scroll-wheel zoom edit ONLY the currently active layer (face or focus) */
_v79IsFTActive = function (sh) {
  var vr = sh && getActVar(sh), bg = vr && vr.bg;
  return Boolean(bg && bg.mode !== 'card' && _v81GetActiveObj(bg));
};

var _v81OrigStartFTDrag = _v79StartFTDrag;
_v79StartFTDrag = function (e, sh, scX, scY) {
  var bg = sh && getActVar(sh) ? getActVar(sh).bg : null;
  if (!bg) return;
  var act = _v81GetActiveObj(bg);
  if (!act) return;
  var realFT = bg.faceTrack, oldOn = act.on;
  var swapped = (act !== realFT);
  if (swapped) bg.faceTrack = act;
  act.on = true;
  var restore = function () {
    act.on = oldOn;
    if (swapped) bg.faceTrack = realFT;
    window.removeEventListener('pointerup', restore);
  };
  window.addEventListener('pointerup', restore);
  _v81OrigStartFTDrag(e, sh, scX, scY);
};

/* Also wrap canvas/stageWrap wheel zoom cleanly for active Focus or Face track */
canvas.addEventListener('wheel', function (e) {
  if (e.ctrlKey || e.metaKey) return;
  var p = cXY(e), h = pickHit(p.x, p.y);
  if (!h || h.kind !== 'shot') return;
  return; /* unified in PT_V87 */
  if (!act || bg.mode === 'card') return;
  e.preventDefault();
  e.stopImmediatePropagation();
  var k = e.deltaY < 0 ? 1.06 : (1 / 1.06);
  var minMul = Math.max(0.45, ((bg.fit || 'cover') === 'cover') ? (1.0 / Math.max(0.5, (+bg.zoom || 1))) : 0.45);
  act.zoomMul = +clamp((+act.zoomMul || 1) * k, minMul, 3.0).toFixed(3);
  scheduleSave(); renderInsp(); reqRender(true);
}, { passive: false, capture: true });

(function _v81GhostWheel() { return;
  var wrap = $('stageWrap');
  if (!wrap) return;
  wrap.addEventListener('wheel', function (e) {
    if (e.ctrlKey || e.metaKey || !ui.overscan || typeof _v69Rect === 'undefined' || !_v69Rect) return;
    if (e.clientX >= _v69Rect.left && e.clientX <= _v69Rect.right && e.clientY >= _v69Rect.top && e.clientY <= _v69Rect.bottom) {
      var sb = $('stageBox');
      if (!sb || !sb.contains(e.target)) {
        var sh = getShot(_v69Rect.shotId), bg = sh && getActVar(sh).bg, act = _v81GetActiveObj(bg);
        if (!act || bg.mode === 'card') return;
        e.preventDefault();
        e.stopImmediatePropagation();
        var k = e.deltaY < 0 ? 1.06 : (1 / 1.06);
        var minMul = Math.max(0.45, ((bg.fit || 'cover') === 'cover') ? (1.0 / Math.max(0.5, (+bg.zoom || 1))) : 0.45);
        act.zoomMul = +clamp((+act.zoomMul || 1) * k, minMul, 3.0).toFixed(3);
        scheduleSave(); renderInsp(); reqRender(true);
      }
    }
  }, { passive: false, capture: true });
})();

/* Track a single shot into EITHER bg.faceTrack (slot='face') OR bg.focusTrack (slot='focus') without touching the other! */
async function _v81ScanSlot(sh, slot, onProgress) {
  var vr = sh && getActVar(sh), bg = vr && vr.bg;
  if (!bg || !bg.assetId) return { ok: false, reason: 'no_media' };
  if (bg.mode === 'card') return { ok: false, reason: 'card_mode' };
  var m = mediaPool[bg.assetId];
  var el = m ? (m.el || m.prevEl) : null;
  if (!el) return { ok: false, reason: 'no_media' };

  var preset = _V81_PRESETS[slot] || _V81_PRESETS.focus;
  var dur = Math.max(0.1, sh.end - sh.start);
  var keyName = slot === 'focus' ? 'focusTrack' : 'faceTrack';

  var calcAutoZoomMul = function (faceObj, fmBase) {
    if (!faceObj || !faceObj.bw) return 1.0;
    var fillRatio = (faceObj.bw * fmBase.dw) / Math.max(1, fmBase.W);
    if (fillRatio <= preset.maxFaceW) return 1.0;
    var wantMul = preset.maxFaceW / fillRatio;
    var minMul = Math.max(0.5, 1.0 / Math.max(0.5, (+bg.zoom || 1)));
    return +clamp(wantMul, minMul, 1.0).toFixed(3);
  };

  var faceToPan = function (face, fm) {
    var u = clamp((face.fx - fm.cl) / Math.max(0.05, 1 - fm.cl - fm.cr), 0, 1);
    var v = clamp((face.fy - fm.ct) / Math.max(0.05, 1 - fm.ct - fm.cb), 0, 1);
    var turn = +face.turn || 0;
    if (bg.flipX) { u = 1 - u; turn = -turn; }
    var targetX = clamp(0.5 + preset.profileBias * turn, 0.30, 0.70);
    if (preset.centerBlend > 0) {
      u = u * (1 - preset.centerBlend * 0.5) + 0.5 * (preset.centerBlend * 0.5);
    }
    var px = fm.canPanX ? Math.round(clamp((fm.W * targetX - (fm.dx0 + u * fm.dw)) / fm.S, fm.minPX, fm.maxPX)) : 0;
    var py = fm.canPanY ? Math.round(clamp((fm.H * preset.targetY - (fm.dy0 + v * fm.dh)) / fm.S, fm.minPY, fm.maxPY)) : 0;
    return { px: px, py: py };
  };

  if (m.kind !== 'video') {
    var fmI0 = _v77SafeFrameMetrics(bg, el, dur, dur * 0.5);
    var fI = await _v76DetectFrame(el);
    if (!fI) return { ok: false, reason: 'no_face' };
    var zMulI = calcAutoZoomMul(fI, fmI0);
    var svI = _v79ApplyZoomMulTemp(bg, { zoomMul: zMulI });
    var fmI = _v77SafeFrameMetrics(bg, el, dur, dur * 0.5);
    _v79RestoreZoomTemp(bg, svI);
    var pI = faceToPan(fI, fmI);
    bg[keyName] = { on: true, mode: slot, zoomMul: zMulI, offX: 0, offY: 0, pts: [{ t: 0, px: pI.px, py: pI.py, c: 0 }], cuts: 0, conf: fI.conf, found: 1, total: 1 };
    bg.ftActive = slot;
    return { ok: true, conf: fI.conf, found: 1, total: 1, cuts: 0 };
  }

  var origVidT = el.currentTime || 0;
  var step = dur <= 1.2 ? Math.max(0.1, dur / 8) : Math.max(0.14, dur / 44);
  var times = [];
  for (var lt = 0; lt < dur - 0.04; lt += step) times.push(+lt.toFixed(3));
  if (!times.length || times[times.length - 1] < dur - 0.05) times.push(+(Math.max(0, dur - 0.04)).toFixed(3));

  var samples = [], prevSig = null, foundCnt = 0, cutCnt = 0, bestConf = 0;
  for (var i = 0; i < times.length; i++) {
    var tLoc = times[i];
    if (onProgress) onProgress(i + 1, times.length);
    var spd = +bg.speed || 1;
    var rLT = (bg.ramp && bg.ramp !== 'flat' && typeof evalRampFrac === 'function')
      ? (evalRampFrac(clamp(tLoc / dur, 0, 1), bg.ramp) * dur) : tLoc;
    var srcT = clamp(rLT * spd + (bg.trim || 0), 0, Math.max(0, (m.dur || 1) - 0.06));
    await _v74SeekEl(el, srcT);
    var sig = _v76CaptureSig(el);
    var isCut = (i > 0 && _v76SigDiff(prevSig, sig) >= 36);
    prevSig = sig;
    var face = await _v76DetectFrame(el);
    if (face) { foundCnt++; if (face.conf > bestConf) bestConf = face.conf; }
    samples.push({ t: tLoc, isCut: isCut, face: face });
  }
  await _v74SeekEl(el, clamp(origVidT, 0, Math.max(0, (m.dur || 1) - 0.05)));
  if (!foundCnt) return { ok: false, reason: 'no_face' };

  var widths = samples.filter(function (s) { return s.face && s.face.bw; }).map(function (s) { return s.face.bw; }).sort(function (a, b) { return a - b; });
  var repBW = widths.length ? widths[Math.floor(widths.length * 0.7)] : 0;
  var fmMid = _v77SafeFrameMetrics(bg, el, dur, dur * 0.5);
  var zMul = repBW ? calcAutoZoomMul({ bw: repBW }, fmMid) : 1.0;

  var DEAD_PX = 18, MAX_SPD = 420, EMA = 0.48;
  var pts = [], curPX = 0, curPY = 0, hasLock = false;
  var sv = _v79ApplyZoomMulTemp(bg, { zoomMul: zMul });
  try {
    for (var j = 0; j < samples.length; j++) {
      var smp = samples[j];
      var fm = _v77SafeFrameMetrics(bg, el, dur, smp.t);
      var dt = j > 0 ? Math.max(0.05, smp.t - samples[j - 1].t) : step;
      var tPX = 0, tPY = 0;
      if (smp.face) {
        var fp = faceToPan(smp.face, fm);
        tPX = fp.px; tPY = fp.py;
      } else if (smp.isCut) {
        tPX = 0; tPY = 0;
      } else if (hasLock) {
        tPX = Math.round(clamp(curPX, fm.minPX, fm.maxPX));
        tPY = Math.round(clamp(curPY, fm.minPY, fm.maxPY));
      }
      if (j === 0) {
        curPX = tPX; curPY = tPY; hasLock = Boolean(smp.face);
        pts.push({ t: smp.t, px: curPX, py: curPY, c: 0 });
      } else if (smp.isCut) {
        cutCnt++;
        var preT = +(Math.max(samples[j - 1].t + 0.005, smp.t - 0.018)).toFixed(3);
        pts.push({ t: preT, px: Math.round(clamp(curPX, fm.minPX, fm.maxPX)), py: Math.round(clamp(curPY, fm.minPY, fm.maxPY)), c: 0 });
        curPX = tPX; curPY = tPY; hasLock = Boolean(smp.face);
        pts.push({ t: smp.t, px: curPX, py: curPY, c: 1 });
      } else {
        var dX = tPX - curPX, dY = tPY - curPY, maxS = MAX_SPD * dt;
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
    on: true,
    mode: slot,
    zoomMul: zMul,
    offX: 0,
    offY: 0,
    pts: _v77SimplifyFT(pts),
    cuts: cutCnt,
    conf: bestConf,
    found: foundCnt,
    total: times.length
  };
  bg.ftActive = slot;
  return { ok: true, conf: bestConf, found: foundCnt, total: times.length, cuts: cutCnt };
}

function _v81SetBusy(on) {
  ['faceBtn', 'faceAllBtn', 'focusBtn', 'focusAllBtn'].forEach(function (id) {
    var b = $(id); if (b) b.classList.toggle('busy', Boolean(on));
  });
}

/* Main action runner: smart-switches in 0ms if track already saved, otherwise scans cleanly! */
async function _v81Run(slot, allShots, forceRescan) {
  var lbl = slot === 'focus' ? 'FOCUS' : 'FACE';
  state.faceTrackGlobal = true;
  state.ftGlobal = 'on';

  if (!allShots) {
    var sh = curShotAt(currentT) || getShot(activeShotId);
    if (!sh) return;
    var bg = getActVar(sh) && getActVar(sh).bg;
    if (!bg) return;
    if (!forceRescan && _v81HasTrack(bg, slot)) {
      pushUndo('Switch to ' + lbl);
      bg.ftActive = slot;
      scheduleSave(); _v81SyncHeader(); renderTimeline(); renderInsp(); reqRender();
      setStatus('Switched "' + sh.name + '" to saved ' + lbl + ' track (instant!).');
      return;
    }
    _v81SetBusy(true);
    try {
      await _v78GetMainDet();
      pushUndo((forceRescan ? 'Re-Track ' : 'Track ') + lbl);
      var r = await _v81ScanSlot(sh, slot, function (i, n) {
        setStatus(lbl + ' "' + sh.name + '": ' + i + '/' + n + '...');
      });
      if (!r.ok) {
        undoStack.pop(); updUndoUI();
        setStatus(r.reason === 'card_mode' ? (lbl + ' works in Bleed mode.') : ('No clear face found on "' + sh.name + '".'));
      } else {
        scheduleSave(); _v81SyncHeader(); renderTimeline(); renderInsp(); reqRender();
        setStatus(lbl + ' saved on "' + sh.name + '" (' + r.found + '/' + r.total + 'f, ' + Math.round(r.conf * 100) + '%) - other layers untouched!');
      }
    } catch (err) {
      setStatus(lbl + ' failed: ' + (err.message || err));
    } finally {
      _v81SetBusy(false);
    }
    return;
  }

  /* Batch: switch any already-saved shots immediately, scan only missing ones (unless forceRescan) */
  var list = state.shots || [];
  var needScan = list.filter(function (s) {
    var bg = getActVar(s) && getActVar(s).bg;
    return bg && bg.assetId && bg.mode !== 'card' && (forceRescan || !_v81HasTrack(bg, slot));
  });

  if (!needScan.length) {
    pushUndo('Switch All to ' + lbl);
    var sw = 0;
    list.forEach(function (s) {
      var bg = getActVar(s) && getActVar(s).bg;
      if (bg && _v81HasTrack(bg, slot)) { bg.ftActive = slot; sw++; }
    });
    scheduleSave(); _v81SyncHeader(); renderTimeline(); renderInsp(); reqRender();
    setStatus('Switched all ' + sw + ' shot(s) to saved ' + lbl + ' layer (instant!).');
    return;
  }

  _v81SetBusy(true);
  try {
    await _v78GetMainDet();
    pushUndo(lbl + ' All');
    var ok = 0, switched = 0, noFace = 0, errCnt = 0;
    for (var s = 0; s < list.length; s++) {
      var shI = list[s], bgI = getActVar(shI) && getActVar(shI).bg;
      if (!bgI || !bgI.assetId || bgI.mode === 'card') continue;
      if (!forceRescan && _v81HasTrack(bgI, slot)) {
        bgI.ftActive = slot; switched++; continue;
      }
      try {
        var ri = await _v81ScanSlot(shI, slot, function (i, n) {
          setStatus(lbl + ' All ' + (s + 1) + '/' + list.length + ' (' + ok + ' new, ' + switched + ' kept) "' + shI.name + '" ' + i + '/' + n);
        });
        if (ri.ok) ok++; else noFace++;
      } catch (e) { errCnt++; }
    }
    scheduleSave(); _v81SyncHeader(); renderTimeline(); renderInsp(); reqRender();
    setStatus(lbl + ' All: ' + ok + ' scanned, ' + switched + ' reused' + (noFace ? (', ' + noFace + ' no face') : '') + (errCnt ? (', ' + errCnt + ' err') : '') + '!');
  } catch (err) {
    setStatus(lbl + ' All failed: ' + (err.message || err));
  } finally {
    _v81SetBusy(false);
  }
}

function _v81SetShotMode(shId, mode) {
  var sh = getShot(shId), bg = sh && getActVar(sh).bg;
  if (!bg) return;
  if (mode !== 'orig' && !_v81HasTrack(bg, mode)) {
    activeShotId = sh.id;
    currentT = Math.max(sh.start + 0.02, Math.min(sh.end - 0.02, currentT));
    _v81Run(mode, false, false);
    return;
  }
  pushUndo('Shot Framing: ' + mode.toUpperCase());
  state.faceTrackGlobal = true;
  state.ftGlobal = 'on';
  bg.ftActive = mode;
  scheduleSave(); _v81SyncHeader(); renderTimeline(); renderInsp(); reqRender();
}

function _v81CycleShotMode(shId) {
  var sh = getShot(shId), bg = sh && getActVar(sh).bg;
  if (!bg) return;
  var opts = ['orig'];
  if (_v81HasTrack(bg, 'face')) opts.push('face');
  if (_v81HasTrack(bg, 'focus')) opts.push('focus');
  if (opts.length < 2) return;
  var cur = _v81ShotMode(bg);
  var next = opts[(opts.indexOf(cur) + 1) % opts.length];
  _v81SetShotMode(shId, next);
}

function _v81RemoveSlot(shId, slot) {
  var sh = getShot(shId), bg = sh && getActVar(sh).bg;
  if (!bg) return;
  var keyName = slot === 'focus' ? 'focusTrack' : 'faceTrack';
  if (!bg[keyName]) return;
  pushUndo('Remove ' + slot.toUpperCase());
  delete bg[keyName];
  if (bg.ftActive === slot) {
    bg.ftActive = _v81HasTrack(bg, slot === 'focus' ? 'face' : 'focus') ? (slot === 'focus' ? 'face' : 'focus') : 'orig';
  }
  scheduleSave(); _v81SyncHeader(); renderTimeline(); renderInsp(); reqRender();
  setStatus('Removed ' + slot.toUpperCase() + ' layer from "' + sh.name + '".');
}

function _v81SetLayerField(shId, slot, field, val) {
  var sh = getShot(shId), bg = sh && getActVar(sh).bg;
  var tr = bg && (slot === 'focus' ? bg.focusTrack : bg.faceTrack);
  if (!tr) return;
  tr[field] = val;
  scheduleSave(); reqRender();
}

function _v81ResetLayerNudge(shId, slot) {
  var sh = getShot(shId), bg = sh && getActVar(sh).bg;
  var tr = bg && (slot === 'focus' ? bg.focusTrack : bg.faceTrack);
  if (!tr) return;
  pushUndo('Reset Nudge');
  tr.offX = 0; tr.offY = 0;
  scheduleSave(); renderInsp(); reqRender();
}

function _v81ToggleGlobalOrig() {
  pushUndo('Toggle Original View');
  var isOrig = (state.ftGlobal === 'orig' || state.faceTrackGlobal === false);
  state.ftGlobal = isOrig ? 'on' : 'orig';
  state.faceTrackGlobal = isOrig;
  _v81SyncHeader();
  scheduleSave(); renderTimeline(); renderInsp(); reqRender();
  setStatus(isOrig ? 'Framing Layers: ON (per-shot FACE / FOCUS choices active)' : 'Framing Layers: ORIG (showing untouched original timeline)');
}

function _v81SyncHeader() {
  var oldT = $('faceToggleBtn'); if (oldT) oldT.style.display = 'none';
  var sh = curShotAt(currentT) || getShot(activeShotId);
  var bg = sh && getActVar(sh) ? getActVar(sh).bg : null;
  var mode = _v81ShotMode(bg);
  var fb = $('faceBtn'), fcb = $('focusBtn'), ob = $('ftOrigBtn');
  if (fb) fb.classList.toggle('act', mode === 'face');
  if (fcb) fcb.classList.toggle('act', mode === 'focus');
  if (ob) {
    var any = _v81AnySaved();
    var isOrigG = (state.ftGlobal === 'orig' || state.faceTrackGlobal === false);
    ob.style.display = any ? 'inline-flex' : 'none';
    ob.classList.toggle('on', isOrigG);
    ob.textContent = isOrigG ? 'Orig: ON' : 'Orig';
  }
}

/* Mount crisp Face | Face All | Focus | Focus All | Orig buttons */
(function _v81MountButtons() {
  var fb = $('faceBtn'), fab = $('faceAllBtn');
  if (!fb) {
    var ref = $('overscanBtn') || $('cropToggleBtn');
    if (ref) { ref.insertAdjacentHTML('afterend', '<button class="btn-xs" id="faceBtn">Face</button>'); fb = $('faceBtn'); }
  }
  if (!fab && fb) {
    fb.insertAdjacentHTML('afterend', '<button class="btn-xs" id="faceAllBtn">Face All</button>');
    fab = $('faceAllBtn');
  }
  if (fb) {
    fb.textContent = 'Face';
    fb.title = 'Centered face layer for this shot (switches instantly if already saved; keeps Focus intact)';
    fb.onclick = function () { _v81Run('face', false, false); };
  }
  if (fab) {
    fab.textContent = 'Face All';
    fab.title = 'Build/switch centered Face layer on ALL shots (skips already-saved shots)';
    fab.onclick = function () { _v81Run('face', true, false); };
  }
  var anchor = fab || fb;
  if (anchor && !$('focusBtn')) {
    anchor.insertAdjacentHTML('afterend',
      '<button class="btn-xs" id="focusBtn" title="Body/profile-aware Focus layer for this shot (switches instantly if saved; keeps Face intact)">Focus</button>'
      + '<button class="btn-xs" id="focusAllBtn" title="Build/switch Focus layer on ALL shots (skips already-saved shots)">Focus All</button>'
      + '<button class="btn-xs" id="ftOrigBtn" style="display:none" title="Master compare toggle: show untouched original across whole timeline">Orig</button>'
    );
  }
  if ($('focusBtn')) $('focusBtn').onclick = function () { _v81Run('focus', false, false); };
  if ($('focusAllBtn')) $('focusAllBtn').onclick = function () { _v81Run('focus', true, false); };
  if ($('ftOrigBtn')) $('ftOrigBtn').onclick = _v81ToggleGlobalOrig;
  _v81SyncHeader();
})();

/* Override PT_V77/V78 single-slot sync helper */
_v77SyncToggleBtn = _v81SyncHeader;

/* Timeline shot pill: shows active layer (FACE teal / FOCUS gold / ORIG gray), click to cycle! */
var _v81OrigTL = renderTimeline;
renderTimeline = function () {
  _v81OrigTL();
  _v81SyncHeader();
  var lw = $('tlLanes'); if (!lw) return;
  lw.querySelectorAll('.tl-item[data-kind="shot"]').forEach(function (el) {
    var sh = getShot(el.dataset.id), bg = sh && getActVar(sh) ? getActVar(sh).bg : null;
    if (!bg) return;
    var hasF = _v81HasTrack(bg, 'face'), hasFo = _v81HasTrack(bg, 'focus');
    el.querySelectorAll('.ft-bdg').forEach(function (old) { old.remove(); });
    if (!hasF && !hasFo) return;
    var m = _v81ShotMode(bg);
    var saved = ['Orig'];
    if (hasF) saved.push('Face');
    if (hasFo) saved.push('Focus');
    var sp = document.createElement('span');
    sp.className = 'ft-bdg ' + m;
    sp.textContent = m.toUpperCase();
    sp.title = 'Active: ' + m.toUpperCase() + ' | Saved: ' + saved.join(', ') + ' (click to cycle)';
    sp.onclick = function (e) { e.stopPropagation(); _v81CycleShotMode(sh.id); };
    var pill = el.querySelector('.tl-pill') || el;
    pill.appendChild(sp);
  });
};

/* Unified A/B/C-style Framing Layers card in Shot Inspector -> Basic */
var _v81OrigInsp = renderInsp;
renderInsp = function () {
  _v81OrigInsp();
  _v81SyncHeader();
  if (sel.kind !== 'shot' || activeInspTab !== 'basic' || (sel.extraRefs && sel.extraRefs.length)) return;
  var sh = getShot(sel.id), bg = sh && getActVar(sh) ? getActVar(sh).bg : null;
  var bd = $('inspBody');
  if (!sh || !bg || !bd) return;
  bd.querySelectorAll('.ft-card').forEach(function (old) { old.remove(); });

  var hasF = _v81HasTrack(bg, 'face'), hasFo = _v81HasTrack(bg, 'focus');
  if (!hasF && !hasFo) return;

  var m = _v81ShotMode(bg);
  var act = m === 'focus' ? bg.focusTrack : (m === 'face' ? bg.faceTrack : null);
  var minMul = Math.max(0.45, ((bg.mode !== 'card' && (bg.fit || 'cover') === 'cover') ? (1.0 / Math.max(0.5, (+bg.zoom || 1))) : 0.45));
  var zm = act ? (+act.zoomMul || 1) : 1;

  var seg = '<div class="ft-seg">'
    + '<button type="button" class="' + (m === 'orig' ? 'on-orig' : '') + '" onclick="_v81SetShotMode(\'' + sh.id + '\',\'orig\')">Orig</button>'
    + '<button type="button" class="' + (hasF ? 'has-face ' : '') + (m === 'face' ? 'on-face' : '') + '" onclick="_v81SetShotMode(\'' + sh.id + '\',\'face\')">Face</button>'
    + '<button type="button" class="' + (hasFo ? 'has-focus ' : '') + (m === 'focus' ? 'on-focus' : '') + '" onclick="_v81SetShotMode(\'' + sh.id + '\',\'focus\')">Focus</button>'
    + '</div>';

  var bodyHtml = '';
  if (act) {
    bodyHtml =
      '<div class="lr" style="font-size:.66rem;color:#9ea5b8"><span>Active: <b style="color:' + (m === 'focus' ? '#ffd400' : '#5defff') + '">' + m.toUpperCase() + '</b></span><span>' + (act.found || 0) + '/' + (act.total || 1) + 'f &middot; ' + (act.cuts || 0) + ' cut</span></div>'
      + '<label class="cc-flbl"><span class="lr">Zoom Fit (' + m.toUpperCase() + ') <span class="lv">' + Math.round(zm * 100) + '%</span></span>'
      + '<input type="range" min="' + minMul.toFixed(2) + '" max="2.2" step="0.02" value="' + clamp(zm, minMul, 2.2).toFixed(2) + '" oninput="_v81SetLayerField(\'' + sh.id + '\',\'' + m + '\',\'zoomMul\',+this.value);this.parentNode.querySelector(\'.lv\').textContent=Math.round((+this.value)*100)+\'%\'"/></label>'
      + '<div class="lr" style="font-size:.66rem;color:#9ea5b8"><span>Nudge: X ' + (+act.offX || 0) + ' / Y ' + (+act.offY || 0) + '</span>'
      + '<button class="btn-xs" style="height:20px" onclick="_v81ResetLayerNudge(\'' + sh.id + '\',\'' + m + '\')">Reset Nudge</button></div>'
      + '<div class="cc-btnrow">'
      + '<button onclick="goTo(' + (sh.start + 0.05).toFixed(2) + ',\'shot\',\'' + sh.id + '\');_v81Run(\'' + m + '\',false,true)">Re-Track ' + (m === 'focus' ? 'Focus' : 'Face') + '</button>'
      + '<button class="red" onclick="_v81RemoveSlot(\'' + sh.id + '\',\'' + m + '\')">Delete ' + (m === 'focus' ? 'Focus' : 'Face') + '</button>'
      + '</div>';
  } else {
    bodyHtml = '<div class="note" style="font-size:.67rem">Showing untouched original. Click <b>Face</b> or <b>Focus</b> above to switch instantly.</div>';
  }

  var card = '<div class="ft-card ' + (m === 'focus' ? 'focus-on' : (m === 'orig' ? 'off' : '')) + '">'
    + '<div class="lr"><b style="font-size:.73rem;color:#e5e7eb">Framing Layers</b><span class="mut" style="font-size:.62rem">Non-destructive</span></div>'
    + seg + bodyHtml + '</div>';
  bd.insertAdjacentHTML('afterbegin', card);
};

/* Also add quick Face / Focus / Orig switches to Shot right-click menu */
var _v81OrigClipMenu = openClipMenu;
openClipMenu = function (cx, cy, kind, id, shId) {
  _v81OrigClipMenu(cx, cy, kind, id, shId);
  if (kind !== 'shot') return;
  var m = document.getElementById('clipCtxMenu'), sh = getShot(id);
  if (!m || !sh) return;
  var add = function (txt, fn, col) {
    var b = document.createElement('button');
    b.textContent = txt;
    if (col) b.style.color = col;
    b.onclick = function () { m.remove(); fn(); };
    m.insertBefore(b, m.lastElementChild);
  };
  add('Layer: FOCUS (Body)', function () { _v81SetShotMode(sh.id, 'focus'); }, '#ffd400');
  add('Layer: FACE (Center)', function () { _v81SetShotMode(sh.id, 'face'); }, '#5defff');
  add('Layer: ORIG (Untouched)', function () { _v81SetShotMode(sh.id, 'orig'); });
};
/* PT_V82_FOCUS_TUNING */
if (typeof _V81_PRESETS !== 'undefined') {
  _V81_PRESETS.face  = { targetY: 0.37, maxHeadW: 0.90, maxHeadH: 0.62, centerBlend: 0.00, profileBias: 0.00, noseGuard: 0.14, label: 'Face' };
  _V81_PRESETS.focus = { targetY: 0.35, maxHeadW: 0.62, maxHeadH: 0.48, centerBlend: 0.18, profileBias: 0.24, noseGuard: 0.18, label: 'Focus' };
}

/* Detect genuine baked-in solid black cinema bars (e.g. 4K movie clips) without triggering on dark scenes */
var _v82BarCv = document.createElement('canvas');
_v82BarCv.width = 64; _v82BarCv.height = 64;
var _v82BarCtx = _v82BarCv.getContext('2d', { willReadFrequently: true });

function _v82DetectCinemaBars(el) {
  try {
    _v82BarCtx.drawImage(el, 0, 0, 64, 64);
    var data = _v82BarCtx.getImageData(0, 0, 64, 64).data;
    var rowStats = function (y) {
      var sum = 0, mx = 0, n = 0;
      for (var x = 4; x < 60; x++) {
        var idx = (y * 64 + x) * 4;
        var br = (data[idx] + data[idx+1] + data[idx+2]) / 3;
        sum += br; if (br > mx) mx = br; n++;
      }
      return { avg: sum / n, max: mx };
    };
    /* Interior must be meaningfully brighter than a pure black letterbox bar */
    var midSum = 0;
    for (var ym = 16; ym < 48; ym += 4) midSum += rowStats(ym).avg;
    if ((midSum / 8) < 20) return { top: 0, bot: 0, needZ: 1.0 };

    var top = 0, bot = 0;
    for (var yt = 0; yt < 6; yt++) {
      var st = rowStats(yt);
      if (st.avg < 6 && st.max < 18) top = (yt + 1) / 64;
      else break;
    }
    for (var yb = 63; yb >= 58; yb--) {
      var sb = rowStats(yb);
      if (sb.avg < 6 && sb.max < 18) bot = (64 - yb) / 64;
      else break;
    }
    var frac = clamp(top + bot, 0, 0.11);
    var needZ = frac > 0.01 ? clamp(1.0 / (1.0 - frac), 1.0, 1.12) : 1.0;
    return { top: top, bot: bot, needZ: +needZ.toFixed(3) };
  } catch (e) {
    return { top: 0, bot: 0, needZ: 1.0 };
  }
}

/* Also expose normalized noseX for the Nose Lead-Room Guard */
var _v82OrigRunDet = _v78RunDet;
_v78RunDet = function (det, el, enhance) {
  var fW = el.videoWidth || el.naturalWidth || 0;
  var fH = el.videoHeight || el.naturalHeight || 0;
  if (!fW || !fH) return null;
  var sc = Math.min(1, 768 / Math.max(fW, fH));
  var cw = Math.max(64, Math.round(fW * sc));
  var ch = Math.max(64, Math.round(fH * sc));
  _v78Cv.width = cw; _v78Cv.height = ch;
  var g = _v78Cv.getContext('2d');
  g.save();
  g.filter = enhance ? 'brightness(145%) contrast(125%)' : 'none';
  g.drawImage(el, 0, 0, cw, ch);
  g.restore();
  var res = det.detect(_v78Cv);
  var list = (res && Array.isArray(res.detections)) ? res.detections : [];
  if (!list.length) return null;

  var best = null, bestSc = -1;
  for (var i = 0; i < list.length; i++) {
    var d = list[i];
    var bb = d.boundingBox || { width: 0, height: 0, originX: 0, originY: 0 };
    var conf = (d.categories && d.categories[0]) ? d.categories[0].score : 0.3;
    var score = Math.max(0, bb.width * bb.height) * Math.pow(Math.max(0.15, conf), 1.4);
    if (score > bestSc) { bestSc = score; best = { bb: bb, kp: d.keypoints || null, conf: conf }; }
  }
  if (!best) return null;

  var bwN = clamp(best.bb.width / cw, 0.01, 1);
  var bhN = clamp(best.bb.height / ch, 0.01, 1);
  var bbFX = (best.bb.originX + best.bb.width * 0.5) / cw;
  var bbFY = (best.bb.originY + best.bb.height * 0.42) / ch;
  var fx = bbFX, fy = bbFY, noseX = bbFX, turn = 0;

  if (best.kp && best.kp.length >= 3 && isFinite(best.kp[0].x) && isFinite(best.kp[1].x) && isFinite(best.kp[2].x)) {
    var eyeMidX = (best.kp[0].x + best.kp[1].x) * 0.5;
    noseX = best.kp[2].x;
    fx = bbFX * 0.6 + eyeMidX * 0.4;
    var rawTurn = (noseX - eyeMidX) / Math.max(0.015, bwN);
    if (Math.abs(rawTurn) < 0.08) turn = 0;
    else turn = clamp(rawTurn * 2.4, -1, 1);
  }
  if (best.kp && best.kp.length >= 6 && isFinite(best.kp[4].x) && isFinite(best.kp[5].x) && Math.abs(turn) < 0.15) {
    var earMid = (best.kp[4].x + best.kp[5].x) * 0.5;
    var earTurn = (noseX - earMid) / Math.max(0.015, bwN);
    if (Math.abs(earTurn) > 0.12) turn = clamp(earTurn * 2.0, -1, 1);
  }

  return {
    fx: clamp(fx, 0, 1),
    fy: clamp(fy, 0, 1),
    noseX: clamp(noseX, 0, 1),
    bw: bwN,
    bh: bhN,
    turn: turn,
    conf: best.conf,
    count: list.length
  };
};

/* Upgraded _v81ScanSlot with true head-size pull-back, cinema-bar trim & Nose Lead-Room Guard */
_v81ScanSlot = async function (sh, slot, onProgress) {
  var vr = sh && getActVar(sh), bg = vr && vr.bg;
  if (!bg || !bg.assetId) return { ok: false, reason: 'no_media' };
  if (bg.mode === 'card') return { ok: false, reason: 'card_mode' };
  var m = mediaPool[bg.assetId];
  var el = m ? (m.el || m.prevEl) : null;
  if (!el) return { ok: false, reason: 'no_media' };

  var preset = _V81_PRESETS[slot] || _V81_PRESETS.focus;
  var dur = Math.max(0.1, sh.end - sh.start);
  var keyName = slot === 'focus' ? 'focusTrack' : 'faceTrack';

  /* Estimate TRUE head width/height (MediaPipe bbox omits skull, hair & ears) */
  var calcSmartZoomMul = function (faceObj, fmBase, barNeedZ) {
    var baseZ = Math.max(0.5, (+bg.zoom || 1));
    var minCoverZ = Math.max(1.0, (slot === 'focus' ? (barNeedZ || 1.0) : 1.0));
    var minMul = Math.max(0.45, minCoverZ / baseZ);
    if (!faceObj || !faceObj.bw) return Math.max(1.0, minMul);

    var trueHeadW = faceObj.bw * 1.38 * fmBase.dw;
    var trueHeadH = (faceObj.bh || faceObj.bw) * 1.55 * fmBase.dh;
    var fillW = trueHeadW / Math.max(1, fmBase.W);
    var fillH = trueHeadH / Math.max(1, fmBase.H);

    var mulW = fillW > preset.maxHeadW ? (preset.maxHeadW / fillW) : 1.0;
    var mulH = fillH > preset.maxHeadH ? (preset.maxHeadH / fillH) : 1.0;
    var wantMul = Math.min(mulW, mulH);
    /* If base zoom is below cinema-bar cover threshold on FOCUS, nudge up gently */
    if (baseZ * wantMul < minCoverZ) wantMul = minCoverZ / baseZ;
    return +clamp(wantMul, minMul, 1.15).toFixed(3);
  };

  var faceToPan = function (face, fm) {
    var u = clamp((face.fx - fm.cl) / Math.max(0.05, 1 - fm.cl - fm.cr), 0, 1);
    var uNose = clamp(((face.noseX !== undefined ? face.noseX : face.fx) - fm.cl) / Math.max(0.05, 1 - fm.cl - fm.cr), 0, 1);
    var v = clamp((face.fy - fm.ct) / Math.max(0.05, 1 - fm.ct - fm.cb), 0, 1);
    var turn = +face.turn || 0;
    if (bg.flipX) { u = 1 - u; uNose = 1 - uNose; turn = -turn; }

    var targetX = clamp(0.5 + preset.profileBias * turn, 0.28, 0.72);
    if (preset.centerBlend > 0) {
      u = u * (1 - preset.centerBlend * 0.5) + 0.5 * (preset.centerBlend * 0.5);
    }

    var px = 0;
    if (fm.canPanX) {
      var wantPX = (fm.W * targetX - (fm.dx0 + u * fm.dw)) / fm.S;
      /* Nose Lead-Room Guard: ensure nose tip never clips past edge on close-ups */
      var guard = preset.noseGuard || 0.16;
      var noseScreenX = fm.dx0 + wantPX * fm.S + uNose * fm.dw;
      if (turn > 0.15 && noseScreenX > fm.W * (1 - guard)) {
        wantPX -= (noseScreenX - fm.W * (1 - guard)) / fm.S;
      } else if (turn < -0.15 && noseScreenX < fm.W * guard) {
        wantPX += (fm.W * guard - noseScreenX) / fm.S;
      }
      px = Math.round(clamp(wantPX, fm.minPX, fm.maxPX));
    }

    var py = fm.canPanY ? Math.round(clamp((fm.H * preset.targetY - (fm.dy0 + v * fm.dh)) / fm.S, fm.minPY, fm.maxPY)) : 0;
    return { px: px, py: py };
  };

  if (m.kind !== 'video') {
    var barsI = _v82DetectCinemaBars(el);
    var fmI0 = _v77SafeFrameMetrics(bg, el, dur, dur * 0.5);
    var fI = await _v76DetectFrame(el);
    if (!fI) return { ok: false, reason: 'no_face' };
    var zMulI = calcSmartZoomMul(fI, fmI0, barsI.needZ);
    var svI = _v79ApplyZoomMulTemp(bg, { zoomMul: zMulI });
    var fmI = _v77SafeFrameMetrics(bg, el, dur, dur * 0.5);
    _v79RestoreZoomTemp(bg, svI);
    var pI = faceToPan(fI, fmI);
    bg[keyName] = { on: true, mode: slot, zoomMul: zMulI, offX: 0, offY: 0, pts: [{ t: 0, px: pI.px, py: pI.py, c: 0 }], cuts: 0, conf: fI.conf, found: 1, total: 1 };
    bg.ftActive = slot;
    return { ok: true, conf: fI.conf, found: 1, total: 1, cuts: 0 };
  }

  var origVidT = el.currentTime || 0;
  var step = dur <= 1.2 ? Math.max(0.1, dur / 8) : Math.max(0.14, dur / 44);
  var times = [];
  for (var lt = 0; lt < dur - 0.04; lt += step) times.push(+lt.toFixed(3));
  if (!times.length || times[times.length - 1] < dur - 0.05) times.push(+(Math.max(0, dur - 0.04)).toFixed(3));

  var samples = [], prevSig = null, foundCnt = 0, cutCnt = 0, bestConf = 0, maxBarZ = 1.0;
  for (var i = 0; i < times.length; i++) {
    var tLoc = times[i];
    if (onProgress) onProgress(i + 1, times.length);
    var spd = +bg.speed || 1;
    var rLT = (bg.ramp && bg.ramp !== 'flat' && typeof evalRampFrac === 'function')
      ? (evalRampFrac(clamp(tLoc / dur, 0, 1), bg.ramp) * dur) : tLoc;
    var srcT = clamp(rLT * spd + (bg.trim || 0), 0, Math.max(0, (m.dur || 1) - 0.06));
    await _v74SeekEl(el, srcT);
    if (i === 0 || i === Math.floor(times.length / 2)) {
      var br = _v82DetectCinemaBars(el);
      if (br.needZ > maxBarZ) maxBarZ = br.needZ;
    }
    var sig = _v76CaptureSig(el);
    var isCut = (i > 0 && _v76SigDiff(prevSig, sig) >= 36);
    prevSig = sig;
    var face = await _v76DetectFrame(el);
    if (face) { foundCnt++; if (face.conf > bestConf) bestConf = face.conf; }
    samples.push({ t: tLoc, isCut: isCut, face: face });
  }
  await _v74SeekEl(el, clamp(origVidT, 0, Math.max(0, (m.dur || 1) - 0.05)));
  if (!foundCnt) return { ok: false, reason: 'no_face' };

  var fList = samples.filter(function (s) { return s.face && s.face.bw; }).map(function (s) { return s.face; });
  fList.sort(function (a, b) { return a.bw - b.bw; });
  var repFace = fList.length ? fList[Math.floor(fList.length * 0.7)] : null;
  var fmMid = _v77SafeFrameMetrics(bg, el, dur, dur * 0.5);
  var zMul = calcSmartZoomMul(repFace, fmMid, maxBarZ);

  var DEAD_PX = 18, MAX_SPD = 420, EMA = 0.48;
  var pts = [], curPX = 0, curPY = 0, hasLock = false;
  var sv = _v79ApplyZoomMulTemp(bg, { zoomMul: zMul });
  try {
    for (var j = 0; j < samples.length; j++) {
      var smp = samples[j];
      var fm = _v77SafeFrameMetrics(bg, el, dur, smp.t);
      var dt = j > 0 ? Math.max(0.05, smp.t - samples[j - 1].t) : step;
      var tPX = 0, tPY = 0;
      if (smp.face) {
        var fp = faceToPan(smp.face, fm);
        tPX = fp.px; tPY = fp.py;
      } else if (smp.isCut) {
        tPX = 0; tPY = 0;
      } else if (hasLock) {
        tPX = Math.round(clamp(curPX, fm.minPX, fm.maxPX));
        tPY = Math.round(clamp(curPY, fm.minPY, fm.maxPY));
      }
      if (j === 0) {
        curPX = tPX; curPY = tPY; hasLock = Boolean(smp.face);
        pts.push({ t: smp.t, px: curPX, py: curPY, c: 0 });
      } else if (smp.isCut) {
        cutCnt++;
        var preT = +(Math.max(samples[j - 1].t + 0.005, smp.t - 0.018)).toFixed(3);
        pts.push({ t: preT, px: Math.round(clamp(curPX, fm.minPX, fm.maxPX)), py: Math.round(clamp(curPY, fm.minPY, fm.maxPY)), c: 0 });
        curPX = tPX; curPY = tPY; hasLock = Boolean(smp.face);
        pts.push({ t: smp.t, px: curPX, py: curPY, c: 1 });
      } else {
        var dX = tPX - curPX, dY = tPY - curPY, maxS = MAX_SPD * dt;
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
    on: true,
    mode: slot,
    zoomMul: zMul,
    offX: 0,
    offY: 0,
    pts: _v77SimplifyFT(pts),
    cuts: cutCnt,
    conf: bestConf,
    found: foundCnt,
    total: times.length
  };
  bg.ftActive = slot;
  return { ok: true, conf: bestConf, found: foundCnt, total: times.length, cuts: cutCnt };
};

/* Add 1-click "Re-Track All" button inside the Framing Layers Inspector card */
var _v82OrigInsp = renderInsp;
renderInsp = function () {
  _v82OrigInsp();
  var card = $doc().querySelector('#inspBody .ft-card');
  if (!card || card.querySelector('.v82-reall')) return;
  var row = card.querySelector('.cc-btnrow');
  if (!row) return;
  var sh = getShot(sel.id), bg = sh && getActVar(sh) ? getActVar(sh).bg : null;
  var m = _v81ShotMode(bg);
  if (m !== 'face' && m !== 'focus') return;
  var b = document.createElement('button');
  b.type = 'button';
  b.className = 'v82-reall';
  b.title = 'Re-scan ' + m.toUpperCase() + ' across ALL shots using the updated formula (other layers untouched)';
  b.textContent = 'Re-All';
  b.onclick = function () { _v81Run(m, true, true); };
  row.insertBefore(b, row.lastElementChild);
};
/* PT_V83_RETRACK_BUTTONS */
function _v83IsTrackStale(bg, tr) {
  if (!bg || !tr) return false;
  if (tr.srcAssetId && tr.srcAssetId !== bg.assetId) return true;
  if (tr.srcTrim !== undefined && Math.abs((+tr.srcTrim || 0) - (+bg.trim || 0)) > 0.35) return true;
  return false;
}

/* Stamp assetId + trim on newly scanned layers so stale-video detection works automatically */
var _v83OrigScanSlot = _v81ScanSlot;
_v81ScanSlot = async function (sh, slot, onProgress) {
  var res = await _v83OrigScanSlot(sh, slot, onProgress);
  if (res && res.ok) {
    var bg = sh && getActVar(sh) ? getActVar(sh).bg : null;
    var keyName = slot === 'focus' ? 'focusTrack' : 'faceTrack';
    if (bg && bg[keyName]) {
      bg[keyName].srcAssetId = bg.assetId || null;
      bg[keyName].srcTrim = +(bg.trim || 0).toFixed(2);
    }
  }
  return res;
};

/* Also toggle busy state on all 4 redo buttons */
var _v83OrigSetBusy = _v81SetBusy;
_v81SetBusy = function (on) {
  _v83OrigSetBusy(on);
  ['faceRedoBtn', 'faceAllRedoBtn', 'focusRedoBtn', 'focusAllRedoBtn'].forEach(function (id) {
    var b = $(id); if (b) b.classList.toggle('busy', Boolean(on));
  });
};

function _v83Redo(slot, allShots) {
  var lbl = slot === 'focus' ? 'FOCUS' : 'FACE';
  if (allShots) {
    var existing = (state.shots || []).filter(function (s) {
      var bg = getActVar(s) && getActVar(s).bg;
      return _v81HasTrack(bg, slot);
    }).length;
    if (existing > 0 && !confirm('Re-scan ' + lbl + ' on ALL shots? (' + existing + ' existing ' + lbl + ' track(s) will be replaced. Your other layers and original keyframes stay untouched.)')) {
      return;
    }
  }
  _v81Run(slot, allShots, true);
}

/* Wrap each existing header button in a clean [Button | redo] pill-pair */
(function _v83MountRedoPairs() {
  var specs = [
    ['faceBtn',     'faceRedoBtn',     'teal', 'face',  false, 'Re-scan FACE on this shot (overwrites Face only, resets nudge)'],
    ['faceAllBtn',  'faceAllRedoBtn',  'teal', 'face',  true,  'Re-scan FACE on ALL shots (leaves Focus & Orig untouched)'],
    ['focusBtn',    'focusRedoBtn',    'gold', 'focus', false, 'Re-scan FOCUS on this shot (overwrites Focus only, resets nudge)'],
    ['focusAllBtn', 'focusAllRedoBtn', 'gold', 'focus', true,  'Re-scan FOCUS on ALL shots (leaves Face & Orig untouched)']
  ];
  specs.forEach(function (sp) {
    var btn = $(sp[0]);
    if (!btn || $(sp[1])) return;
    var pair = document.createElement('span');
    pair.className = 'ft-pair ' + sp[2];
    btn.parentNode.insertBefore(pair, btn);
    pair.appendChild(btn);
    var rb = document.createElement('button');
    rb.type = 'button';
    rb.id = sp[1];
    rb.className = 'btn-xs ft-redo';
    rb.title = sp[5];
    rb.innerHTML = '&#x21BB;';
    rb.onclick = function (e) { e.stopPropagation(); _v83Redo(sp[3], sp[4]); };
    pair.appendChild(rb);
  });
})();

/* Show amber "!" on stale timeline badges when shot video/trim changed */
var _v83OrigTL = renderTimeline;
renderTimeline = function () {
  _v83OrigTL();
  var lw = $('tlLanes'); if (!lw) return;
  lw.querySelectorAll('.tl-item[data-kind="shot"]').forEach(function (el) {
    var sh = getShot(el.dataset.id), bg = sh && getActVar(sh) ? getActVar(sh).bg : null;
    var bdg = el.querySelector('.ft-bdg');
    if (!bg || !bdg) return;
    var m = _v81ShotMode(bg);
    var tr = m === 'focus' ? bg.focusTrack : (m === 'face' ? bg.faceTrack : null);
    if (tr && _v83IsTrackStale(bg, tr)) {
      bdg.classList.add('stale');
      bdg.title = (bdg.title || '') + ' | VIDEO CHANGED - click redo arrow to re-scan';
    }
  });
};

/* Upgrade Framing Layers Inspector card with stale warning + direct Re-Scan buttons for BOTH Face & Focus */
var _v83OrigInsp = renderInsp;
renderInsp = function () {
  _v83OrigInsp();
  if (sel.kind !== 'shot' || activeInspTab !== 'basic') return;
  var card = $doc().querySelector('#inspBody .ft-card');
  var sh = getShot(sel.id), bg = sh && getActVar(sh) ? getActVar(sh).bg : null;
  if (!card || !sh || !bg || card.querySelector('.v83-tools')) return;

  var m = _v81ShotMode(bg);
  var tr = m === 'focus' ? bg.focusTrack : (m === 'face' ? bg.faceTrack : null);
  var warnHtml = (tr && _v83IsTrackStale(bg, tr))
    ? '<div class="ft-stale-note">Video or trim changed since last scan &mdash; click Re-Scan below to update.</div>'
    : '';
  var tools = document.createElement('div');
  tools.className = 'v83-tools';
  tools.style.cssText = 'display:flex;flex-direction:column;gap:4px;margin-top:2px';
  tools.innerHTML = warnHtml
    + '<div class="cc-g2" style="gap:4px">'
    + '<button type="button" class="btn-xs" onclick="goTo(' + (sh.start + 0.05).toFixed(2) + ',\'shot\',\'' + sh.id + '\');_v83Redo(\'face\',false)">&#x21BB; Re-Scan Face</button>'
    + '<button type="button" class="btn-xs" onclick="goTo(' + (sh.start + 0.05).toFixed(2) + ',\'shot\',\'' + sh.id + '\');_v83Redo(\'focus\',false)">&#x21BB; Re-Scan Focus</button>'
    + '</div>'
    + '<div class="cc-g2" style="gap:4px">'
    + '<button type="button" class="btn-xs" onclick="_v83Redo(\'face\',true)">&#x21BB; All Face</button>'
    + '<button type="button" class="btn-xs" onclick="_v83Redo(\'focus\',true)">&#x21BB; All Focus</button>'
    + '</div>';
  card.appendChild(tools);
};

/* Also expose forced re-scan inside the global app right-click menu on the Player */
if (typeof _v75BuildMenuItems === 'function') {
  var _v83OrigMenu = _v75BuildMenuItems;
  _v75BuildMenuItems = function (target) {
    var items = _v83OrigMenu(target);
    if (target && target.closest && target.closest('#playerPanel')) {
      items.push({ sep: true });
      items.push({ hdr: 'Re-Scan Framing' });
      items.push({ lbl: 'Re-Scan FACE (This Shot)', kbd: '', cls: 'acm-acc', fn: function () { _v83Redo('face', false); } });
      items.push({ lbl: 'Re-Scan FOCUS (This Shot)', kbd: '', cls: 'acm-gold', fn: function () { _v83Redo('focus', false); } });
      items.push({ lbl: 'Re-Scan FACE (ALL Shots)', kbd: '', cls: '', fn: function () { _v83Redo('face', true); } });
      items.push({ lbl: 'Re-Scan FOCUS (ALL Shots)', kbd: '', cls: '', fn: function () { _v83Redo('focus', true); } });
    }
    return items;
  };
}
/* PT_V84_CONTEXT_RETRY_TRACKER */
var _V84_STRATS = ['smart', 'person', 'pose', 'wide', 'bright', 'alt'];
var _V84_STRAT_LBL = {
  smart: 'Smart', person: 'Person', pose: 'Pose',
  wide: 'Wide', bright: 'Bright', alt: 'Alt #2'
};

var _v84ObjDet = null, _v84ObjBusy = null;
var _v84PoseDet = null, _v84PoseBusy = null;
var _v84CvObj = document.createElement('canvas');
var _v84CvPose = document.createElement('canvas');
var _v84CvFace = document.createElement('canvas');

async function _v84GetObjDet() {
  if (_v84ObjDet) return _v84ObjDet;
  if (_v84ObjBusy) return _v84ObjBusy;
  _v84ObjBusy = (async function () {
    await _v78EnsureVision();
    var OD = _v78Mod.ObjectDetector;
    if (!OD) throw new Error('ObjectDetector unavailable in loaded MediaPipe bundle');
    var urls = [
      'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite',
      'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite'
    ];
    var testCv = document.createElement('canvas'); testCv.width = 64; testCv.height = 64;
    var lastErr = null;
    for (var i = 0; i < urls.length; i++) {
      var d = null;
      try {
        setStatus('Loading Person/Clothes model (first time only)...');
        d = await OD.createFromOptions(_v78Wasm, {
          baseOptions: { modelAssetPath: urls[i], delegate: 'CPU' },
          runningMode: 'IMAGE',
          categoryAllowlist: ['person'],
          scoreThreshold: 0.22,
          maxResults: 5
        });
        d.detect(testCv);
        _v84ObjDet = d;
        return d;
      } catch (e) {
        try { if (d && d.close) d.close(); } catch (ec) {}
        lastErr = e;
        console.warn('[ContextTrack] ObjectDetector attempt failed:', e);
      }
    }
    throw lastErr || new Error('Person model failed to load');
  })();
  _v84ObjBusy.catch(function () { _v84ObjBusy = null; });
  return _v84ObjBusy;
}

async function _v84GetPoseDet() {
  if (_v84PoseDet) return _v84PoseDet;
  if (_v84PoseBusy) return _v84PoseBusy;
  _v84PoseBusy = (async function () {
    await _v78EnsureVision();
    var PL = _v78Mod.PoseLandmarker;
    if (!PL) throw new Error('PoseLandmarker unavailable in loaded MediaPipe bundle');
    var url = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
    var testCv = document.createElement('canvas'); testCv.width = 64; testCv.height = 64;
    setStatus('Loading Pose/Shoulders model (first time only)...');
    var d = await PL.createFromOptions(_v78Wasm, {
      baseOptions: { modelAssetPath: url, delegate: 'CPU' },
      runningMode: 'IMAGE',
      numPoses: 3,
      minPoseDetectionConfidence: 0.22,
      minPosePresenceConfidence: 0.22
    });
    d.detect(testCv);
    _v84PoseDet = d;
    return d;
  })();
  _v84PoseBusy.catch(function () { _v84PoseBusy = null; });
  return _v84PoseBusy;
}

function _v84PrepCanvas(cv, el, maxW, filterStr) {
  var fW = el.videoWidth || el.naturalWidth || 0;
  var fH = el.videoHeight || el.naturalHeight || 0;
  if (!fW || !fH) return null;
  var sc = Math.min(1, maxW / Math.max(fW, fH));
  var cw = Math.max(64, Math.round(fW * sc));
  var ch = Math.max(64, Math.round(fH * sc));
  cv.width = cw; cv.height = ch;
  var g = cv.getContext('2d');
  g.save();
  g.filter = filterStr || 'none';
  g.drawImage(el, 0, 0, cw, ch);
  g.restore();
  return { cw: cw, ch: ch };
}

function _v84ListFaces(det, el, filterStr) {
  var sz = _v84PrepCanvas(_v84CvFace, el, 768, filterStr);
  if (!sz) return [];
  var res = det.detect(_v84CvFace);
  var list = (res && Array.isArray(res.detections)) ? res.detections : [];
  return list.map(function (d) {
    var bb = d.boundingBox || { width: 0, height: 0, originX: 0, originY: 0 };
    var conf = (d.categories && d.categories[0]) ? d.categories[0].score : 0.3;
    var bwN = clamp(bb.width / sz.cw, 0.01, 1);
    var bhN = clamp(bb.height / sz.ch, 0.01, 1);
    var bbFX = (bb.originX + bb.width * 0.5) / sz.cw;
    var bbFY = (bb.originY + bb.height * 0.42) / sz.ch;
    var fx = bbFX, fy = bbFY, noseX = bbFX, turn = 0;
    var kp = d.keypoints;
    if (kp && kp.length >= 3 && isFinite(kp[0].x) && isFinite(kp[1].x) && isFinite(kp[2].x)) {
      var eyeMidX = (kp[0].x + kp[1].x) * 0.5;
      noseX = kp[2].x;
      fx = bbFX * 0.6 + eyeMidX * 0.4;
      var rawTurn = (noseX - eyeMidX) / Math.max(0.015, bwN);
      turn = Math.abs(rawTurn) < 0.08 ? 0 : clamp(rawTurn * 2.4, -1, 1);
    }
    if (kp && kp.length >= 6 && isFinite(kp[4].x) && isFinite(kp[5].x) && Math.abs(turn) < 0.15) {
      var earMid = (kp[4].x + kp[5].x) * 0.5;
      var earTurn = (noseX - earMid) / Math.max(0.015, bwN);
      if (Math.abs(earTurn) > 0.12) turn = clamp(earTurn * 2.0, -1, 1);
    }
    return {
      fx: clamp(fx, 0, 1), fy: clamp(fy, 0, 1), noseX: clamp(noseX, 0, 1),
      bw: bwN, bh: bhN, turn: turn, conf: conf,
      score: Math.max(0, bb.width * bb.height) * Math.pow(Math.max(0.15, conf), 1.4),
      kind: 'face', count: list.length
    };
  }).sort(function (a, b) { return b.score - a.score; });
}

function _v84ListPersons(det, el, filterStr) {
  var sz = _v84PrepCanvas(_v84CvObj, el, 640, filterStr);
  if (!sz) return [];
  var res = det.detect(_v84CvObj);
  var list = (res && Array.isArray(res.detections)) ? res.detections : [];
  var out = [];
  list.forEach(function (d) {
    var cat = (d.categories && d.categories[0]) ? d.categories[0] : null;
    if (!cat || String(cat.categoryName || '').toLowerCase() !== 'person') return;
    var bb = d.boundingBox || { width: 0, height: 0, originX: 0, originY: 0 };
    var bwN = clamp(bb.width / sz.cw, 0.04, 1);
    var bhN = clamp(bb.height / sz.ch, 0.08, 1);
    out.push({
      fx: clamp((bb.originX + bb.width * 0.5) / sz.cw, 0, 1),
      fy: clamp((bb.originY + bb.height * 0.25) / sz.ch, 0, 1),
      noseX: clamp((bb.originX + bb.width * 0.5) / sz.cw, 0, 1),
      /* Scale person box width down to approximate head width for zoom pull-back math */
      bw: clamp(bwN * 0.42, 0.05, 0.9),
      bh: clamp(bhN * 0.26, 0.05, 0.9),
      turn: 0,
      conf: cat.score || 0.3,
      score: (bwN * bhN) * Math.pow(Math.max(0.15, cat.score || 0.3), 1.2),
      kind: 'person', count: 1
    });
  });
  out.sort(function (a, b) { return b.score - a.score; });
  out.forEach(function (o) { o.count = out.length; });
  return out;
}
