async function _v76RunAutoFace(allShots) {
  var b1 = $('faceBtn'), b2 = $('faceAllBtn');
  if (b1) b1.classList.add('busy');
  if (b2) b2.classList.add('busy');
  try {
    if (!allShots) {
      var sh = curShotAt(currentT) || getShot(activeShotId);
      if (!sh) return;
      pushUndo('Track Face');
      var r = await _v76TrackOneShot(sh, function (i, n) {
        setStatus('Tracking face "' + sh.name + '": ' + i + '/' + n + '...');
      });
      scheduleSave(); renderTimeline(); renderInsp(); reqRender();
      if (!r.ok) {
        setStatus(r.reason === 'card_mode'
          ? 'Auto-Face works in Bleed mode (switch Mode to Bleed).'
          : ('No clear face on "' + sh.name + '" - safely clamped in-frame.'));
      } else {
        setStatus('Tracked "' + sh.name + '" (' + r.pts + '/' + (r.total || 1) + ' frames, ' + r.cuts + ' cut snap(s), ' + Math.round(r.conf * 100) + '% peak)');
      }
      return;
    }
    pushUndo('Track All Faces');
    var list = state.shots || [], okCnt = 0, totalCuts = 0;
    for (var s = 0; s < list.length; s++) {
      var shI = list[s];
      try {
        var ri = await _v76TrackOneShot(shI, function (i, n) {
          setStatus('Face Track ' + (s + 1) + '/' + list.length + ' "' + shI.name + '": ' + i + '/' + n);
        });
        if (ri.ok) okCnt++;
        totalCuts += (ri.cuts || 0);
      } catch (e) {}
    }
    scheduleSave(); renderTimeline(); renderInsp(); reqRender();
    setStatus('Tracked ' + okCnt + '/' + list.length + ' shot(s) (' + totalCuts + ' instant cut snaps, zero black bars)!');
  } catch (err) {
    setStatus('Face Tracker error: ' + (err.message || err));
  } finally {
    if (b1) b1.classList.remove('busy');
    if (b2) b2.classList.remove('busy');
  }
}

/* Wire both Face & Faces All buttons cleanly to the fluid tracker */
_v74RunAutoFace = _v76RunAutoFace;
if (typeof _v72RunAutoFace !== 'undefined') _v72RunAutoFace = _v76RunAutoFace;
(function _v76Wire() {
  var fb = $('faceBtn'), fab = $('faceAllBtn');
  if (fb) {
    fb.title = 'Fluidly track main face across this shot (auto cut-snaps & VFX-safe)';
    fb.onclick = function () { _v76RunAutoFace(false); };
  }
  if (fab) {
    fab.title = 'Fluidly track faces across ALL shots (auto cut-snaps & VFX-safe)';
    fab.onclick = function () { _v76RunAutoFace(true); };
  }
})();
/* PT_V77_NON_DESTRUCTIVE_FACETRACK */
function _v77GlobalOn() {
  return state.faceTrackGlobal !== false;
}

function _v77AnyFaceTrack() {
  return (state.shots || []).some(function (s) {
    var v = getActVar(s);
    return Boolean(v && v.bg && v.bg.faceTrack && Array.isArray(v.bg.faceTrack.pts) && v.bg.faceTrack.pts.length);
  });
}

function _v77EvalFT(ft, lt) {
  var pts = ft && ft.pts;
  if (!pts || !pts.length) return null;
  if (lt <= pts[0].t) return { px: pts[0].px, py: pts[0].py };
  if (lt >= pts[pts.length - 1].t) return { px: pts[pts.length - 1].px, py: pts[pts.length - 1].py };
  for (var i = 0; i < pts.length - 1; i++) {
    var a = pts[i], b = pts[i + 1];
    if (lt >= a.t && lt < b.t) {
      if (b.c) return { px: a.px, py: a.py }; /* hold before cut, instant snap at b.t */
      var u = (lt - a.t) / Math.max(0.001, b.t - a.t);
      return { px: a.px + (b.px - a.px) * u, py: a.py + (b.py - a.py) * u };
    }
  }
  return { px: pts[pts.length - 1].px, py: pts[pts.length - 1].py };
}

/* Compute exact safe in-frame pan limits using ONLY base zoom (NO zoom_punch inflation!) */
function _v77SafeFrameMetrics(bg, el, dur, lt) {
  var fW = el.videoWidth || el.naturalWidth || 1;
  var fH = el.videoHeight || el.naturalHeight || 1;
  var W = state.w, H = state.h, S = Math.min(W, H) / 1080;
  var p = clamp(lt / Math.max(0.1, dur), 0, 1);
  var cl = clamp((bg.cropL || 0) / 100, 0, 0.92);
  var cr = clamp((bg.cropR || 0) / 100, 0, Math.max(0, 0.96 - cl));
  var ct = clamp((bg.cropT || 0) / 100, 0, 0.92);
  var cb = clamp((bg.cropB || 0) / 100, 0, Math.max(0, 0.96 - ct));
  var nw = Math.max(1, fW * (1 - cl - cr));
  var nh = Math.max(1, fH * (1 - ct - cb));
  var ir = nw / nh, br = W / H;
  var fit = bg.fit || 'cover';
  var fx = (bg.fx !== undefined && bg.fx !== null ? bg.fx : 50) / 100;
  var fy = (bg.fy !== undefined && bg.fy !== null ? bg.fy : 45) / 100;

  var kZoom = evalKF(bg.zoom || 1, bg.kfs, 'zoom', lt);
  var baseZ = Math.max(0.2, kZoom * (1 + p * Math.max(0, +bg.ken || 0)));
  var dw, dh;
  if (fit === 'contain') {
    if (ir > br) { dw = W * baseZ; dh = dw / ir; }
    else { dh = H * baseZ; dw = dh * ir; }
  } else {
    if (ir > br) { dh = H * baseZ; dw = dh * ir; }
    else { dw = W * baseZ; dh = dw / ir; }
  }
  var dx0 = (fit === 'contain') ? (W - dw) / 2 : -(dw - W) * fx;
  var dy0 = (fit === 'contain') ? (H - dh) / 2 : -(dh - H) * fy;

  var canPanX = dw > W + 2;
  var canPanY = dh > H + 2;
  var minPX = canPanX ? Math.ceil((W - dw - dx0) / S) : 0;
  var maxPX = canPanX ? Math.floor((-dx0) / S) : 0;
  var minPY = canPanY ? Math.ceil((H - dh - dy0) / S) : 0;
  var maxPY = canPanY ? Math.floor((-dy0) / S) : 0;
  if (minPX > maxPX) { minPX = 0; maxPX = 0; canPanX = false; }
  if (minPY > maxPY) { minPY = 0; maxPY = 0; canPanY = false; }

  return {
    cl: cl, cr: cr, ct: ct, cb: cb,
    dw: dw, dh: dh, dx0: dx0, dy0: dy0,
    canPanX: canPanX, canPanY: canPanY,
    minPX: minPX, maxPX: maxPX, minPY: minPY, maxPY: maxPY,
    W: W, H: H, S: S
  };
}

function _v77GetClampedOverlayPan(sh, bg, t) {
  if (!_v77GlobalOn()) return null;
  var ft = bg && bg.faceTrack;
  if (!ft || !ft.on || !Array.isArray(ft.pts) || !ft.pts.length) return null;
  if (bg.mode === 'card') return null;
  var m = bg.assetId && mediaPool[bg.assetId];
  var el = m ? (m.prevEl || m.el) : null;
  if (!el) return null;
  var dur = Math.max(0.1, sh.end - sh.start);
  var lt = clamp(t - sh.start, 0, dur);
  var ev = _v77EvalFT(ft, lt);
  if (!ev) return null;
  var fm = _v77SafeFrameMetrics(bg, el, dur, lt);
  return {
    px: Math.round(clamp(ev.px, fm.minPX, fm.maxPX)),
    py: Math.round(clamp(ev.py, fm.minPY, fm.maxPY))
  };
}

/* Non-destructive render-time override: NEVER alters stored bg.panX / bg.panY / bg.kfs! */
var _v77OrigRSF = renderShotFrame;
renderShotFrame = function (c2, W, H, sh, vr, t, opts) {
  var bg = vr && vr.bg;
  var ov = bg ? _v77GetClampedOverlayPan(sh, bg, t) : null;
  if (!ov) return _v77OrigRSF(c2, W, H, sh, vr, t, opts);

  var oldPX = bg.panX, oldPY = bg.panY, oldKfs = bg.kfs;
  bg.panX = ov.px;
  bg.panY = ov.py;
  if (Array.isArray(oldKfs) && oldKfs.length) {
    bg.kfs = oldKfs.filter(function (k) { return k.prop !== 'panX' && k.prop !== 'panY'; });
  }
  try {
    return _v77OrigRSF(c2, W, H, sh, vr, t, opts);
  } finally {
    bg.panX = oldPX;
    bg.panY = oldPY;
    bg.kfs = oldKfs;
  }
};

/* Keep Outside ghost preview 100% synced with the non-destructive face layer */
if (typeof _v69CalcMediaBox === 'function') {
  var _v77OrigCalcMB = _v69CalcMediaBox;
  _v69CalcMediaBox = function (sh, vr, t) {
    var bg = vr && vr.bg;
    var ov = bg ? _v77GetClampedOverlayPan(sh, bg, t) : null;
    if (!ov) return _v77OrigCalcMB(sh, vr, t);
    var oldPX = bg.panX, oldPY = bg.panY, oldKfs = bg.kfs;
    bg.panX = ov.px;
    bg.panY = ov.py;
    if (Array.isArray(oldKfs) && oldKfs.length) {
      bg.kfs = oldKfs.filter(function (k) { return k.prop !== 'panX' && k.prop !== 'panY'; });
    }
    try {
      return _v77OrigCalcMB(sh, vr, t);
    } finally {
      bg.panX = oldPX;
      bg.panY = oldPY;
      bg.kfs = oldKfs;
    }
  };
}

/* Simplify flat points into clean sparse pts array */
function _v77SimplifyFT(pts) {
  if (pts.length <= 2) return pts;
  var out = [pts[0]];
  for (var i = 1; i < pts.length - 1; i++) {
    var prev = out[out.length - 1], cur = pts[i], nxt = pts[i + 1];
    if (cur.c || nxt.c) { out.push(cur); continue; }
    if (Math.abs(cur.px - prev.px) >= 5 || Math.abs(cur.py - prev.py) >= 5) out.push(cur);
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/* Non-destructive fluid tracking: writes ONLY to bg.faceTrack! */
async function _v77TrackShotNonDestructive(sh, onProgress) {
  var vr = sh && getActVar(sh), bg = vr && vr.bg;
  if (!bg || !bg.assetId) return { ok: false, reason: 'no_media' };
  if (bg.mode === 'card') return { ok: false, reason: 'card_mode' };
  var m = mediaPool[bg.assetId];
  var el = m ? (m.el || m.prevEl) : null;
  if (!el) return { ok: false, reason: 'no_media' };

  var dur = Math.max(0.1, sh.end - sh.start);

  /* Image: single detection stored in bg.faceTrack */
  if (m.kind !== 'video') {
    var fmI = _v77SafeFrameMetrics(bg, el, dur, dur * 0.5);
    var fI = await _v76DetectFrame(el);
    if (!fI) return { ok: false, reason: 'no_face' };
    var uI = clamp((fI.fx - fmI.cl) / Math.max(0.05, 1 - fmI.cl - fmI.cr), 0, 1);
    var vI = clamp((fI.fy - fmI.ct) / Math.max(0.05, 1 - fmI.ct - fmI.cb), 0, 1);
    if (bg.flipX) uI = 1 - uI;
    var pxI = fmI.canPanX ? Math.round(clamp((fmI.W * 0.5 - (fmI.dx0 + uI * fmI.dw)) / fmI.S, fmI.minPX, fmI.maxPX)) : 0;
    var pyI = fmI.canPanY ? Math.round(clamp((fmI.H * 0.37 - (fmI.dy0 + vI * fmI.dh)) / fmI.S, fmI.minPY, fmI.maxPY)) : 0;
    bg.faceTrack = { on: true, pts: [{ t: 0, px: pxI, py: pyI, c: 0 }], cuts: 0, conf: fI.conf, found: 1, total: 1 };
    return { ok: true, conf: fI.conf, found: 1, total: 1, cuts: 0 };
  }

  /* Video: adaptive fluid tracking (~6 pts/sec, max 45 pts) */
  var origVidT = el.currentTime || 0;
  var step = dur <= 1.2 ? Math.max(0.1, dur / 8) : Math.max(0.14, dur / 44);
  var times = [];
  for (var lt = 0; lt < dur - 0.04; lt += step) times.push(+lt.toFixed(3));
  if (!times.length || times[times.length - 1] < dur - 0.05) times.push(+(Math.max(0, dur - 0.04)).toFixed(3));

  var DEAD_PX = 18, MAX_SPD = 420, EMA = 0.48, CUT_DIFF = 36;
  var pts = [], prevSig = null, curPX = 0, curPY = 0;
  var hasLock = false, foundCnt = 0, cutCnt = 0, bestConf = 0;

  for (var i = 0; i < times.length; i++) {
    var tLoc = times[i];
    if (onProgress) onProgress(i + 1, times.length);
    var spd = +bg.speed || 1;
    var rLT = (bg.ramp && bg.ramp !== 'flat' && typeof evalRampFrac === 'function')
      ? (evalRampFrac(clamp(tLoc / dur, 0, 1), bg.ramp) * dur) : tLoc;
    var srcT = clamp(rLT * spd + (bg.trim || 0), 0, Math.max(0, (m.dur || 1) - 0.06));
    await _v74SeekEl(el, srcT);

    var sig = _v76CaptureSig(el);
    var isCut = (i > 0 && _v76SigDiff(prevSig, sig) >= CUT_DIFF);
    prevSig = sig;

    var fm = _v77SafeFrameMetrics(bg, el, dur, tLoc);
    var face = await _v76DetectFrame(el);
    var dt = i > 0 ? Math.max(0.05, tLoc - times[i - 1]) : step;

    var tPX = 0, tPY = 0;
    if (face) {
      foundCnt++;
      if (face.conf > bestConf) bestConf = face.conf;
      var u = clamp((face.fx - fm.cl) / Math.max(0.05, 1 - fm.cl - fm.cr), 0, 1);
      var v = clamp((face.fy - fm.ct) / Math.max(0.05, 1 - fm.ct - fm.cb), 0, 1);
      if (bg.flipX) u = 1 - u;
      if (fm.canPanX) tPX = Math.round(clamp((fm.W * 0.5 - (fm.dx0 + u * fm.dw)) / fm.S, fm.minPX, fm.maxPX));
      if (fm.canPanY) tPY = Math.round(clamp((fm.H * 0.37 - (fm.dy0 + v * fm.dh)) / fm.S, fm.minPY, fm.maxPY));
    } else if (isCut) {
      tPX = 0; tPY = 0;
    } else if (hasLock) {
      tPX = Math.round(clamp(curPX, fm.minPX, fm.maxPX));
      tPY = Math.round(clamp(curPY, fm.minPY, fm.maxPY));
    }

    if (i === 0) {
      curPX = tPX; curPY = tPY;
      hasLock = Boolean(face);
      pts.push({ t: tLoc, px: curPX, py: curPY, c: 0 });
    } else if (isCut) {
      cutCnt++;
      var preT = +(Math.max(times[i - 1] + 0.005, tLoc - 0.018)).toFixed(3);
      pts.push({ t: preT, px: Math.round(clamp(curPX, fm.minPX, fm.maxPX)), py: Math.round(clamp(curPY, fm.minPY, fm.maxPY)), c: 0 });
      curPX = tPX; curPY = tPY;
      hasLock = Boolean(face);
      pts.push({ t: tLoc, px: curPX, py: curPY, c: 1 });
    } else {
      var dX = tPX - curPX, dY = tPY - curPY;
      var maxS = MAX_SPD * dt;
      curPX = Math.abs(dX) > DEAD_PX ? clamp(curPX + clamp(dX * EMA, -maxS, maxS), fm.minPX, fm.maxPX) : clamp(curPX, fm.minPX, fm.maxPX);
      curPY = Math.abs(dY) > DEAD_PX ? clamp(curPY + clamp(dY * EMA, -maxS, maxS), fm.minPY, fm.maxPY) : clamp(curPY, fm.minPY, fm.maxPY);
      if (face) hasLock = true;
      pts.push({ t: tLoc, px: Math.round(curPX), py: Math.round(curPY), c: 0 });
    }
  }

  await _v74SeekEl(el, clamp(origVidT, 0, Math.max(0, (m.dur || 1) - 0.05)));
  if (!foundCnt) return { ok: false, reason: 'no_face' };

  bg.faceTrack = {
    on: true,
    pts: _v77SimplifyFT(pts),
    cuts: cutCnt,
    conf: bestConf,
    found: foundCnt,
    total: times.length
  };
  return { ok: true, conf: bestConf, found: foundCnt, total: times.length, cuts: cutCnt };
}

async function _v77RunFaceLayer(allShots) {
  var b1 = $('faceBtn'), b2 = $('faceAllBtn');
  if (b1) b1.classList.add('busy');
  if (b2) b2.classList.add('busy');
  try {
    state.faceTrackGlobal = true;
    if (!allShots) {
      var sh = curShotAt(currentT) || getShot(activeShotId);
      if (!sh) return;
      pushUndo('Add Face Track Layer');
      var r = await _v77TrackShotNonDestructive(sh, function (i, n) {
        setStatus('Building Face Layer "' + sh.name + '": ' + i + '/' + n + '...');
      });
      if (!r.ok) {
        undoStack.pop(); updUndoUI();
        setStatus(r.reason === 'card_mode'
          ? 'Face Track works in Bleed mode.'
          : ('No clear face found on "' + sh.name + '" (originals untouched).'));
      } else {
        scheduleSave(); _v77SyncToggleBtn(); renderTimeline(); renderInsp(); reqRender();
        setStatus('Face Layer ON "' + sh.name + '" (' + r.found + '/' + r.total + ' frames, ' + r.cuts + ' cut snap(s)) - originals untouched!');
      }
      return;
    }
    pushUndo('Face Track All Shots');
    var list = state.shots || [], okCnt = 0, cuts = 0;
    for (var s = 0; s < list.length; s++) {
      var shI = list[s];
      try {
        var ri = await _v77TrackShotNonDestructive(shI, function (i, n) {
          setStatus('Face Layer ' + (s + 1) + '/' + list.length + ' "' + shI.name + '": ' + i + '/' + n);
        });
        if (ri.ok) { okCnt++; cuts += (ri.cuts || 0); }
      } catch (e) {}
    }
    scheduleSave(); _v77SyncToggleBtn(); renderTimeline(); renderInsp(); reqRender();
    setStatus('Face Layer ON: ' + okCnt + '/' + list.length + ' shot(s) (' + cuts + ' cut snap(s)) - original keyframes untouched!');
  } catch (err) {
    setStatus('Face Track error: ' + (err.message || err));
  } finally {
    if (b1) b1.classList.remove('busy');
    if (b2) b2.classList.remove('busy');
  }
}

function _v77ToggleGlobalLayer() {
  pushUndo('Toggle Face Layer');
  state.faceTrackGlobal = !_v77GlobalOn();
  _v77SyncToggleBtn();
  scheduleSave(); renderTimeline(); renderInsp(); reqRender();
  setStatus(_v77GlobalOn() ? 'Face Track Layer: ON (showing tracked version)' : 'Face Track Layer: OFF (showing original untouched timeline)');
}

function _v77ToggleShotFT(shId, on) {
  var sh = getShot(shId), vr = sh && getActVar(sh), ft = vr && vr.bg && vr.bg.faceTrack;
  if (!ft) return;
  pushUndo('Toggle Shot Face Track');
  ft.on = Boolean(on);
  scheduleSave(); renderTimeline(); renderInsp(); reqRender();
}

function _v77RemoveShotFT(shId) {
  var sh = getShot(shId), vr = sh && getActVar(sh);
  if (!vr || !vr.bg || !vr.bg.faceTrack) return;
  pushUndo('Remove Face Track');
  delete vr.bg.faceTrack;
  _v77SyncToggleBtn();
  scheduleSave(); renderTimeline(); renderInsp(); reqRender();
  setStatus('Removed Face Track from "' + sh.name + '" (back to original).');
}

function _v77CleanOldPanKFs(shId) {
  var sh = getShot(shId), vr = sh && getActVar(sh), bg = vr && vr.bg;
  if (!bg) return;
  pushUndo('Reset Pan KFs');
  bg.panX = 0; bg.panY = 0;
  if (Array.isArray(bg.kfs)) {
    bg.kfs = bg.kfs.filter(function (k) { return k.prop !== 'panX' && k.prop !== 'panY'; });
  }
  scheduleSave(); renderTimeline(); renderInsp(); reqRender();
  setStatus('Reset panX/panY & cleared old pan keyframes on "' + sh.name + '".');
}

function _v77SyncToggleBtn() {
  var bt = $('faceToggleBtn');
  if (!bt) return;
  var has = _v77AnyFaceTrack(), on = _v77GlobalOn() && has;
  bt.classList.toggle('on', on);
  bt.style.display = has ? 'inline-flex' : 'none';
  bt.textContent = _v77GlobalOn() ? 'Faces: ON' : 'Faces: OFF';
  bt.title = 'Master switch: toggle non-destructive Face Track layer ON/OFF across the whole timeline';
}

/* Override Face & Faces All runners cleanly */
_v76RunAutoFace = _v77RunFaceLayer;
_v74RunAutoFace = _v77RunFaceLayer;
if (typeof _v72RunAutoFace !== 'undefined') _v72RunAutoFace = _v77RunFaceLayer;

(function _v77MountBtns() {
  var fb = $('faceBtn'), fab = $('faceAllBtn');
  if (fb) fb.onclick = function () { _v77RunFaceLayer(false); };
  if (fab) fab.onclick = function () { _v77RunFaceLayer(true); };
  var anchor = fab || fb || $('overscanBtn') || $('cropToggleBtn');
  if (anchor && !$('faceToggleBtn')) {
    anchor.insertAdjacentHTML('afterend', '<button class="btn-xs" id="faceToggleBtn" style="display:none">Faces: ON</button>');
    $('faceToggleBtn').onclick = _v77ToggleGlobalLayer;
  }
  _v77SyncToggleBtn();
})();

/* Add FACE pill indicator directly on shot bars in the timeline */
var _v77OrigRenderTL = renderTimeline;
renderTimeline = function () {
  _v77OrigRenderTL();
  _v77SyncToggleBtn();
  var lw = $('tlLanes'); if (!lw) return;
  lw.querySelectorAll('.tl-item[data-kind="shot"]').forEach(function (el) {
    var sh = getShot(el.dataset.id), vr = sh && getActVar(sh);
    var ft = vr && vr.bg && vr.bg.faceTrack;
    if (!ft || !Array.isArray(ft.pts) || !ft.pts.length) return;
    var active = ft.on && _v77GlobalOn();
    var pill = el.querySelector('.tl-pill') || el;
    if (!pill.querySelector('.ft-bdg')) {
      var sp = document.createElement('span');
      sp.className = 'ft-bdg' + (active ? '' : ' off');
      sp.textContent = active ? 'FACE' : 'FACE OFF';
      sp.title = 'Non-destructive Face Track (' + (ft.found || 0) + '/' + (ft.total || 1) + ' frames, ' + (ft.cuts || 0) + ' cut snaps)';
      pill.appendChild(sp);
    }
  });
};

/* Show non-destructive Face Track card inside Shot Inspector -> Basic */
var _v77OrigRenderInsp = renderInsp;
renderInsp = function () {
  _v77OrigRenderInsp();
  if (sel.kind !== 'shot' || activeInspTab !== 'basic' || (sel.extraRefs && sel.extraRefs.length)) return;
  var sh = getShot(sel.id), vr = sh && getActVar(sh), bg = vr && vr.bg;
  var bd = $('inspBody');
  if (!sh || !bg || !bd) return;
  var ft = bg.faceTrack;
  var hasOldPanKfs = Array.isArray(bg.kfs) && bg.kfs.some(function (k) { return k.prop === 'panX' || k.prop === 'panY'; });
  if (!ft && !hasOldPanKfs) return;

  var html = '';
  if (ft && Array.isArray(ft.pts) && ft.pts.length) {
    var on = Boolean(ft.on && _v77GlobalOn());
    html = '<div class="ft-card ' + (on ? '' : 'off') + '">'
      + '<div class="lr"><label class="chk" style="font-size:.75rem;color:' + (on ? '#5defff' : '#9ea5b8') + '"><input type="checkbox" class="cc-chk" ' + (ft.on ? 'checked' : '') + ' onchange="_v77ToggleShotFT(\'' + sh.id + '\',this.checked)"/><b>Face Track Layer</b></label>'
      + '<span class="mut" style="font-size:.66rem">' + (ft.found || 0) + '/' + (ft.total || 1) + 'f &middot; ' + (ft.cuts || 0) + ' cut</span></div>'
      + '<div class="note" style="font-size:.66rem">' + (_v77GlobalOn() ? 'Non-destructive: original pan &amp; keyframes untouched.' : 'Global Faces switch is OFF (showing original).') + '</div>'
      + '<div class="cc-btnrow"><button onclick="goTo(' + (sh.start + 0.05).toFixed(2) + ',\'shot\',\'' + sh.id + '\');_v77RunFaceLayer(false)">Re-Track</button><button class="red" onclick="_v77RemoveShotFT(\'' + sh.id + '\')">Remove</button></div>'
      + '</div>';
  }
  if (hasOldPanKfs) {
    html += '<button class="btn-xs" style="width:100%" onclick="_v77CleanOldPanKFs(\'' + sh.id + '\')" title="Clear old panX/panY keyframes written before the non-destructive update">Reset Old Pan Keyframes</button>';
  }
  bd.insertAdjacentHTML('afterbegin', html);
};

/* Add Face Track actions to Shot right-click menu */
var _v77OrigClipMenu = openClipMenu;
openClipMenu = function (cx, cy, kind, id, shId) {
  _v77OrigClipMenu(cx, cy, kind, id, shId);
  if (kind !== 'shot') return;
  var m = document.getElementById('clipCtxMenu');
  var sh = getShot(id), vr = sh && getActVar(sh), ft = vr && vr.bg && vr.bg.faceTrack;
  if (!m || !sh) return;
  var add = function (txt, fn, col) {
    var b = document.createElement('button');
    b.textContent = txt;
    if (col) b.style.color = col;
    b.onclick = function () { m.remove(); fn(); };
    m.insertBefore(b, m.lastElementChild);
  };
  add('Track Face (Non-Destructive)', function () {
    activeShotId = sh.id; currentT = Math.max(sh.start + 0.02, Math.min(sh.end - 0.02, currentT));
    _v77RunFaceLayer(false);
  }, '#5defff');
  if (ft) {
    add(ft.on ? 'Turn Off Face Track' : 'Turn On Face Track', function () { _v77ToggleShotFT(sh.id, !ft.on); });
    add('Remove Face Track', function () { _v77RemoveShotFT(sh.id); }, '#ff8f9b');
  }
};
/* PT_V78_FIX_FACETRACK_ERRORS */
var _v78Mod = null;
var _v78Wasm = null;
var _v78Det = null;
var _v78DetShort = null;
var _v78BusyLoad = null;
var _v78Cv = document.createElement('canvas');

function _v78ResetDetectors() {
  try { if (_v78Det && _v78Det.close) _v78Det.close(); } catch (e) {}
  try { if (_v78DetShort && _v78DetShort.close) _v78DetShort.close(); } catch (e) {}
  _v78Det = null; _v78DetShort = null; _v78BusyLoad = null;
}

async function _v78EnsureVision() {
  if (_v78Mod && _v78Wasm) return;
  if (_v78BusyLoad) return _v78BusyLoad;
  _v78BusyLoad = (async function () {
    var errs = [];
    var urls = [
      ['https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/vision_bundle.mjs', 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm'],
      ['https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs', 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'],
      ['https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.12/vision_bundle.mjs', 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.12/wasm']
    ];
    for (var i = 0; i < urls.length; i++) {
      try {
        setStatus('Loading AI Face library (' + (i + 1) + '/' + urls.length + ')...');
        var mod = await import(urls[i][0]);
        if (!mod || !mod.FilesetResolver || !mod.FaceDetector) throw new Error('Invalid module exports');
        var wasm = await mod.FilesetResolver.forVisionTasks(urls[i][1]);
        _v78Mod = mod;
        _v78Wasm = wasm;
        return;
      } catch (e) {
        errs.push(String(e && e.message ? e.message : e));
        console.warn('[FaceTrack] Vision load attempt ' + (i + 1) + ' failed:', e);
      }
    }
    throw new Error('Could not load MediaPipe: ' + (errs[0] || 'unknown error'));
  })();
  _v78BusyLoad.catch(function () { _v78BusyLoad = null; });
  return _v78BusyLoad;
}

async function _v78CreateVerifiedDetector(modelUrls, minConf) {
  await _v78EnsureVision();
  var FD = _v78Mod.FaceDetector;
  var testCv = document.createElement('canvas');
  testCv.width = 64; testCv.height = 64;
  var errs = [];
  for (var i = 0; i < modelUrls.length; i++) {
    /* CPU first: faster for BlazeFace and avoids WebGL crashes */
    var dels = ['CPU', 'GPU'];
    for (var j = 0; j < dels.length; j++) {
      var d = null;
      try {
        setStatus('Loading face model (' + dels[j] + ', ' + (i + 1) + '/' + modelUrls.length + ')...');
        d = await FD.createFromOptions(_v78Wasm, {
          baseOptions: { modelAssetPath: modelUrls[i], delegate: dels[j] },
          runningMode: 'IMAGE',
          minDetectionConfidence: minConf
        });
        /* Verify detect() actually runs without throwing */
        d.detect(testCv);
        return d;
      } catch (e) {
        try { if (d && d.close) d.close(); } catch (ec) {}
        errs.push(dels[j] + ':' + (e && e.message ? e.message : e));
        console.warn('[FaceTrack] Detector failed (' + dels[j] + ', ' + modelUrls[i] + '):', e);
      }
    }
  }
  throw new Error('Face model failed: ' + (errs[0] || 'unknown'));
}

async function _v78GetMainDet() {
  if (_v78Det) return _v78Det;
  _v78Det = await _v78CreateVerifiedDetector([
    'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_full_range/float16/1/blaze_face_full_range.tflite',
    'https://huggingface.co/litert-community/MediaPipe-FaceDetector-BlazeFace-Full-Range/resolve/main/blaze_face_full_range.tflite',
    'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite',
    'https://huggingface.co/litert-community/MediaPipe-FaceDetector-BlazeFace-Short-Range/resolve/main/blaze_face_short_range.tflite'
  ], 0.25);
  return _v78Det;
}

async function _v78GetShortDet() {
  if (_v78DetShort) return _v78DetShort;
  _v78DetShort = await _v78CreateVerifiedDetector([
    'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite',
    'https://huggingface.co/litert-community/MediaPipe-FaceDetector-BlazeFace-Short-Range/resolve/main/blaze_face_short_range.tflite'
  ], 0.28);
  return _v78DetShort;
}

function _v78RunDet(det, el, enhance) {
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
    if (score > bestSc) { bestSc = score; best = { bb: bb, conf: conf }; }
  }
  if (!best) return null;
  return {
    fx: clamp((best.bb.originX + best.bb.width * 0.5) / cw, 0, 1),
    fy: clamp((best.bb.originY + best.bb.height * 0.45) / ch, 0, 1),
    conf: best.conf,
    count: list.length
  };
}

async function _v78DetectFrame(el) {
  var det = await _v78GetMainDet();
  var hit = _v78RunDet(det, el, false);
  if (hit && hit.conf >= 0.30) return hit;
  var hitE = _v78RunDet(det, el, true);
  if (hitE && (!hit || hitE.conf > hit.conf)) hit = hitE;
  if (hit && hit.conf >= 0.30) return hit;
  try {
    var sd = await _v78GetShortDet();
    var hitS = _v78RunDet(sd, el, false) || _v78RunDet(sd, el, true);
    if (hitS && (!hit || hitS.conf > hit.conf)) hit = hitS;
  } catch (e) {}
  return hit;
}

async function _v78WaitSeek(vid, tgt) {
  if (!vid) return;
  if (Math.abs((vid.currentTime || 0) - tgt) <= 0.025 && vid.readyState >= 2) return;
  await new Promise(function (res) {
    var done = false;
    var fin = function () { if (done) return; done = true; clearTimeout(tm); vid.removeEventListener('seeked', fin); vid.removeEventListener('loadeddata', fin); res(); };
    var tm = setTimeout(fin, 750);
    vid.addEventListener('seeked', fin);
    vid.addEventListener('loadeddata', fin);
    try { vid.currentTime = tgt; } catch (e) { fin(); }
  });
}

/* Wire existing PT_V76/PT_V77 detection calls to the verified CPU-first detector */
_v76DetectFrame = _v78DetectFrame;
_v74SeekEl = _v78WaitSeek;

/* Replace Faces / Faces All runner with explicit error reporting & live found counter */
async function _v78RunFaceLayer(allShots) {
  var b1 = $('faceBtn'), b2 = $('faceAllBtn');
  if (b1) b1.classList.add('busy');
  if (b2) b2.classList.add('busy');
  try {
    /* Pre-load and verify detector FIRST so errors surface immediately! */
    await _v78GetMainDet();
    state.faceTrackGlobal = true;

    if (!allShots) {
      var sh = curShotAt(currentT) || getShot(activeShotId);
      if (!sh) return;
      pushUndo('Add Face Track Layer');
      var r = await _v77TrackShotNonDestructive(sh, function (i, n) {
        setStatus('Face Track "' + sh.name + '": ' + i + '/' + n + '...');
      });
      if (!r.ok) {
        undoStack.pop(); updUndoUI();
        setStatus(r.reason === 'card_mode'
          ? 'Face Track works in Bleed mode (switch Mode to Bleed).'
          : r.reason === 'no_media'
          ? ('No media linked on "' + sh.name + '".')
          : ('No clear face found on "' + sh.name + '" (originals untouched).'));
      } else {
        scheduleSave(); _v77SyncToggleBtn(); renderTimeline(); renderInsp(); reqRender();
        setStatus('Face Layer ON "' + sh.name + '" (' + r.found + '/' + r.total + 'f, ' + r.cuts + ' cut(s), ' + Math.round(r.conf * 100) + '%)');
      }
      return;
    }

    pushUndo('Face Track All Shots');
    var list = state.shots || [];
    var okCnt = 0, noMedia = 0, noFace = 0, cardCnt = 0, errCnt = 0, cuts = 0, lastErr = '';
    for (var s = 0; s < list.length; s++) {
      var shI = list[s];
      try {
        var ri = await _v77TrackShotNonDestructive(shI, function (i, n) {
          setStatus('Face Track ' + (s + 1) + '/' + list.length + ' (' + okCnt + ' found) - "' + shI.name + '" ' + i + '/' + n);
        });
        if (ri.ok) { okCnt++; cuts += (ri.cuts || 0); }
        else if (ri.reason === 'no_media') noMedia++;
        else if (ri.reason === 'card_mode') cardCnt++;
        else noFace++;
      } catch (e) {
        errCnt++;
        lastErr = String(e && e.message ? e.message : e);
        console.error('[FaceTrack] Shot failed:', shI.name, e);
      }
    }
    scheduleSave(); _v77SyncToggleBtn(); renderTimeline(); renderInsp(); reqRender();
    var msg = 'Faces: ' + okCnt + '/' + list.length + ' tracked (' + cuts + ' cuts)';
    if (noFace) msg += ' | no face: ' + noFace;
    if (noMedia) msg += ' | empty: ' + noMedia;
    if (cardCnt) msg += ' | card: ' + cardCnt;
    if (errCnt) msg += ' | ERR(' + errCnt + '): ' + lastErr.slice(0, 60);
    setStatus(msg);
    if (errCnt && !okCnt) alert('Face Tracker error:\n' + lastErr);
  } catch (err) {
    console.error('[FaceTrack] Fatal:', err);
    var em = String(err && err.message ? err.message : err);
    setStatus('Face Tracker FAILED: ' + em.slice(0, 90));
    alert('Face Tracker could not start:\n' + em + '\n\nCheck internet connection or DevTools Console (F12).');
  } finally {
    if (b1) b1.classList.remove('busy');
    if (b2) b2.classList.remove('busy');
  }
}

_v77RunFaceLayer = _v78RunFaceLayer;
_v76RunAutoFace = _v78RunFaceLayer;
_v74RunAutoFace = _v78RunFaceLayer;
if (typeof _v72RunAutoFace !== 'undefined') _v72RunAutoFace = _v78RunFaceLayer;
if ($('faceBtn')) $('faceBtn').onclick = function () { _v78RunFaceLayer(false); };
if ($('faceAllBtn')) $('faceAllBtn').onclick = function () { _v78RunFaceLayer(true); };
/* PT_V79_FACETRACK_NUDGE_AND_WIDER_FIT */
var _v79Presets = {
  body:  { targetY: 0.33, maxFaceW: 0.56, centerBlend: 0.16, label: 'Face + Body' },
  tight: { targetY: 0.37, maxFaceW: 0.78, centerBlend: 0.04, label: 'Tight Face' },
  wide:  { targetY: 0.31, maxFaceW: 0.44, centerBlend: 0.28, label: 'Wide Shot' }
};

function _v79GetPreset(ft) {
  var k = (ft && ft.mode && _v79Presets[ft.mode]) ? ft.mode : (state.ftMode && _v79Presets[state.ftMode] ? state.ftMode : 'body');
  return _v79Presets[k];
}

function _v79ApplyZoomMulTemp(bg, ft) {
  var mul = (ft && isFinite(+ft.zoomMul) && +ft.zoomMul > 0) ? +ft.zoomMul : 1;
  if (Math.abs(mul - 1) < 0.002) return null;
  var saved = { zoom: bg.zoom, kfs: bg.kfs };
  var keepCover = (bg.mode !== 'card' && (bg.fit || 'cover') === 'cover');
  var floorZ = keepCover ? 1.0 : 0.2;
  bg.zoom = Math.max(floorZ, (+bg.zoom || 1) * mul);
  if (Array.isArray(saved.kfs) && saved.kfs.length) {
    bg.kfs = saved.kfs.map(function (k) {
      if (k.prop !== 'zoom') return k;
      return Object.assign({}, k, { v: Math.max(floorZ, (+k.v || 1) * mul) });
    });
  }
  return saved;
}

function _v79RestoreZoomTemp(bg, saved) {
  if (!saved) return;
  bg.zoom = saved.zoom;
  bg.kfs = saved.kfs;
}

/* Override _v77GetClampedOverlayPan so ft.offX / ft.offY manual nudges apply BEFORE clamping */
_v77GetClampedOverlayPan = function (sh, bg, t) {
  if (!_v77GlobalOn()) return null;
  var ft = bg && bg.faceTrack;
  if (!ft || !ft.on || !Array.isArray(ft.pts) || !ft.pts.length) return null;
  if (bg.mode === 'card') return null;
  var m = bg.assetId && mediaPool[bg.assetId];
  var el = m ? (m.prevEl || m.el) : null;
  if (!el) return null;
  var dur = Math.max(0.1, sh.end - sh.start);
  var lt = clamp(t - sh.start, 0, dur);
  var ev = _v77EvalFT(ft, lt);
  if (!ev) return null;
  var fm = _v77SafeFrameMetrics(bg, el, dur, lt);
  var wantX = ev.px + (+ft.offX || 0);
  var wantY = ev.py + (+ft.offY || 0);
  return {
    px: Math.round(clamp(wantX, fm.minPX, fm.maxPX)),
    py: Math.round(clamp(wantY, fm.minPY, fm.maxPY))
  };
};

/* Outer renderShotFrame wrapper applies non-destructive ft.zoomMul before PT_V77 clamps pan */
var _v79OrigRSF = renderShotFrame;
renderShotFrame = function (c2, W, H, sh, vr, t, opts) {
  var bg = vr && vr.bg;
  var ft = bg && bg.faceTrack;
  var active = Boolean(_v77GlobalOn() && ft && ft.on && Array.isArray(ft.pts) && ft.pts.length && bg.mode !== 'card');
  if (!active) return _v79OrigRSF(c2, W, H, sh, vr, t, opts);
  var saved = _v79ApplyZoomMulTemp(bg, ft);
  try {
    return _v79OrigRSF(c2, W, H, sh, vr, t, opts);
  } finally {
    _v79RestoreZoomTemp(bg, saved);
  }
};

/* Sync Outside ghost preview with non-destructive ft.zoomMul too */
if (typeof _v69CalcMediaBox === 'function') {
  var _v79OrigCalcMB = _v69CalcMediaBox;
  _v69CalcMediaBox = function (sh, vr, t) {
    var bg = vr && vr.bg;
    var ft = bg && bg.faceTrack;
    var active = Boolean(_v77GlobalOn() && ft && ft.on && Array.isArray(ft.pts) && ft.pts.length && bg.mode !== 'card');
    if (!active) return _v79OrigCalcMB(sh, vr, t);
    var saved = _v79ApplyZoomMulTemp(bg, ft);
    try {
      return _v79OrigCalcMB(sh, vr, t);
    } finally {
      _v79RestoreZoomTemp(bg, saved);
    }
  };
}

/* Improved face detection returning bounding width/height & ear-midpoint-balanced center */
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
  var bbFX = (best.bb.originX + best.bb.width * 0.5) / cw;
  var bbFY = (best.bb.originY + best.bb.height * 0.44) / ch;
  var fx = bbFX, fy = bbFY;
  /* Use ear midpoint when available to fix 3/4 profile & eyepatch bias */
  if (best.kp && best.kp.length >= 6 && isFinite(best.kp[4].x) && isFinite(best.kp[5].x)) {
    var earMidX = (best.kp[4].x + best.kp[5].x) * 0.5;
    fx = bbFX * 0.55 + earMidX * 0.45;
  }
  return {
    fx: clamp(fx, 0, 1),
    fy: clamp(fy, 0, 1),
    bw: clamp(best.bb.width / cw, 0.01, 1),
    bh: clamp(best.bb.height / ch, 0.01, 1),
    conf: best.conf,
    count: list.length
  };
};

/* Upgrade _v77TrackShotNonDestructive to include wider body framing + auto pull-back zoomMul */
_v77TrackShotNonDestructive = async function (sh, onProgress) {
  var vr = sh && getActVar(sh), bg = vr && vr.bg;
  if (!bg || !bg.assetId) return { ok: false, reason: 'no_media' };
  if (bg.mode === 'card') return { ok: false, reason: 'card_mode' };
  var m = mediaPool[bg.assetId];
  var el = m ? (m.el || m.prevEl) : null;
  if (!el) return { ok: false, reason: 'no_media' };

  var dur = Math.max(0.1, sh.end - sh.start);
  var prevFT = bg.faceTrack;
  var modeKey = (prevFT && prevFT.mode && _v79Presets[prevFT.mode]) ? prevFT.mode : (state.ftMode || 'body');
  var preset = _v79Presets[modeKey] || _v79Presets.body;

  var calcAutoZoomMul = function (faceObj, fmBase) {
    if (!faceObj || !faceObj.bw) return 1.0;
    var facePxW = faceObj.bw * fmBase.dw;
    var fillRatio = facePxW / Math.max(1, fmBase.W);
    if (fillRatio <= preset.maxFaceW) return 1.0;
    var wantMul = preset.maxFaceW / fillRatio;
    /* Keep zoomed video >= 1.0x so zero black bars ever appear */
    var minMul = Math.max(0.5, 1.0 / Math.max(0.5, (+bg.zoom || 1)));
    return +clamp(wantMul, minMul, 1.0).toFixed(3);
  };

  var faceToSafePan = function (face, fm) {
    var u = clamp((face.fx - fm.cl) / Math.max(0.05, 1 - fm.cl - fm.cr), 0, 1);
    var v = clamp((face.fy - fm.ct) / Math.max(0.05, 1 - fm.ct - fm.cb), 0, 1);
    if (bg.flipX) u = 1 - u;
    /* Gentle pull toward natural center so more of the character + body fits */
    u = u * (1 - preset.centerBlend) + 0.5 * preset.centerBlend;
    var px = fm.canPanX ? Math.round(clamp((fm.W * 0.5 - (fm.dx0 + u * fm.dw)) / fm.S, fm.minPX, fm.maxPX)) : 0;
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
    var pI = faceToSafePan(fI, fmI);
    bg.faceTrack = { on: true, mode: modeKey, zoomMul: zMulI, offX: 0, offY: 0, pts: [{ t: 0, px: pI.px, py: pI.py, c: 0 }], cuts: 0, conf: fI.conf, found: 1, total: 1 };
    return { ok: true, conf: fI.conf, found: 1, total: 1, cuts: 0 };
  }

  var origVidT = el.currentTime || 0;
  var step = dur <= 1.2 ? Math.max(0.1, dur / 8) : Math.max(0.14, dur / 44);
  var times = [];
  for (var lt = 0; lt < dur - 0.04; lt += step) times.push(+lt.toFixed(3));
  if (!times.length || times[times.length - 1] < dur - 0.05) times.push(+(Math.max(0, dur - 0.04)).toFixed(3));

  /* Pass 1: gather detections + scene cuts */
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

  /* Compute non-destructive auto zoomMul from largest typical detected face */
  var widths = samples.filter(function (s) { return s.face && s.face.bw; }).map(function (s) { return s.face.bw; }).sort(function (a, b) { return a - b; });
  var repBW = widths.length ? widths[Math.floor(widths.length * 0.7)] : 0;
  var fmMid = _v77SafeFrameMetrics(bg, el, dur, dur * 0.5);
  var zMul = repBW ? calcAutoZoomMul({ bw: repBW }, fmMid) : 1.0;

  /* Pass 2: build smoothed, cut-snapped pan curve using safe bounds WITH zMul */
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
        var fp = faceToSafePan(smp.face, fm);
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

  bg.faceTrack = {
    on: true,
    mode: modeKey,
    zoomMul: zMul,
    offX: 0,
    offY: 0,
    pts: _v77SimplifyFT(pts),
    cuts: cutCnt,
    conf: bestConf,
    found: foundCnt,
    total: times.length
  };
  return { ok: true, conf: bestConf, found: foundCnt, total: times.length, cuts: cutCnt, zoomMul: zMul };
};

/* Fix dragging & wheel-zooming on the preview when Face Track is ON -> nudges ft.offX / ft.offY / ft.zoomMul! */
function _v79IsFTActive(sh) {
  var vr = sh && getActVar(sh), bg = vr && vr.bg, ft = bg && bg.faceTrack;
  return Boolean(_v77GlobalOn() && ft && ft.on && Array.isArray(ft.pts) && ft.pts.length && bg.mode !== 'card');
}

function _v79StartFTDrag(e, sh, scX, scY) {
  var bg = getActVar(sh).bg, ft = bg.faceTrack;
  e.preventDefault();
  e.stopImmediatePropagation();
  selectItem('shot', sh.id, sh.id, false);
  pushUndo('Nudge Face Track');
  var S = Math.min(state.w, state.h) / 1080;
  var x0 = e.clientX, y0 = e.clientY;
  var ox0 = +ft.offX || 0, oy0 = +ft.offY || 0;
  var dur = Math.max(0.1, sh.end - sh.start), lt = clamp(currentT - sh.start, 0, dur);
  var ev = _v77EvalFT(ft, lt) || { px: 0, py: 0 };
  var sv = _v79ApplyZoomMulTemp(bg, ft);
  var m = bg.assetId && mediaPool[bg.assetId], el = m ? (m.prevEl || m.el) : null;
  var fm = el ? _v77SafeFrameMetrics(bg, el, dur, lt) : null;
  _v79RestoreZoomTemp(bg, sv);
  if (typeof _v69Drag !== 'undefined') _v69Drag = true;

  var mv = function (me) {
    var nx = Math.round(ox0 + (me.clientX - x0) / (Math.max(0.05, scX) * S));
    var ny = Math.round(oy0 + (me.clientY - y0) / (Math.max(0.05, scY) * S));
    if (fm) {
      nx = Math.round(clamp(ev.px + nx, fm.minPX, fm.maxPX) - ev.px);
      ny = Math.round(clamp(ev.py + ny, fm.minPY, fm.maxPY) - ev.py);
    }
    ft.offX = nx;
    ft.offY = ny;
    reqRender(true);
  };
  var up = function () {
    if (typeof _v69Drag !== 'undefined') _v69Drag = null;
    window.removeEventListener('pointermove', mv);
    window.removeEventListener('pointerup', up);
    scheduleSave(); renderInsp(); reqRender();
  };
  window.addEventListener('pointermove', mv);
  window.addEventListener('pointerup', up);
}

canvas.addEventListener('pointerdown', function (e) {
  if (e.button !== 0 || _cropMode || _handMode) return;
  if (typeof pickHandle === 'function' && pickHandle(cXY(e).x, cXY(e).y)) return;
  var p = cXY(e), h = pickHit(p.x, p.y);
  if (!h || h.kind !== 'shot') return;
  var sh = getShot(h.id);
  return; /* unified in PT_V87 */
  var r = canvas.getBoundingClientRect();
  _v79StartFTDrag(e, sh, r.width / Math.max(1, state.w), r.height / Math.max(1, state.h));
}, true);

(function _v79GhostAndWheel() { return;
  var wrap = $('stageWrap');
  if (!wrap) return;
  wrap.addEventListener('pointerdown', function (e) {
    if (e.button !== 0 || _cropMode || _handMode || !ui.overscan || typeof _v69Rect === 'undefined' || !_v69Rect) return;
    var sb = $('stageBox'), cs = $('capSelBox');
    if ((sb && sb.contains(e.target)) || (cs && cs.contains(e.target))) return;
    if (e.clientX < _v69Rect.left || e.clientX > _v69Rect.right || e.clientY < _v69Rect.top || e.clientY > _v69Rect.bottom) return;
    var sh = getShot(_v69Rect.shotId);
    return; /* unified in PT_V87 */
    _v79StartFTDrag(e, sh, _v69Rect.scaleX, _v69Rect.scaleY);
  }, true);

  var zoomFT = function (e, sh) {
    var bg = getActVar(sh).bg, ft = bg.faceTrack;
    e.preventDefault();
    e.stopImmediatePropagation();
    var k = e.deltaY < 0 ? 1.06 : (1 / 1.06);
    var minMul = Math.max(0.45, ((bg.mode !== 'card' && (bg.fit || 'cover') === 'cover') ? (1.0 / Math.max(0.5, (+bg.zoom || 1))) : 0.45));
    ft.zoomMul = +clamp((+ft.zoomMul || 1) * k, minMul, 3.0).toFixed(3);
    scheduleSave(); renderInsp(); reqRender(true);
  };

  canvas.addEventListener('wheel', function (e) {
    if (e.ctrlKey || e.metaKey) return;
    var p = cXY(e), h = pickHit(p.x, p.y);
    if (!h || h.kind !== 'shot') return;
    var sh = getShot(h.id);
    /* unified in PT_V87 */
  }, { passive: false, capture: true });

  wrap.addEventListener('wheel', function (e) {
    if (e.ctrlKey || e.metaKey || !ui.overscan || typeof _v69Rect === 'undefined' || !_v69Rect) return;
    if (e.clientX >= _v69Rect.left && e.clientX <= _v69Rect.right && e.clientY >= _v69Rect.top && e.clientY <= _v69Rect.bottom) {
      var sb = $('stageBox');
      if (!sb || !sb.contains(e.target)) {
        var sh = getShot(_v69Rect.shotId);
        /* unified in PT_V87 */
      }
    }
  }, { passive: false, capture: true });
})();

/* Upgrade Face Track Inspector card with Zoom Fit slider, Framing mode & Reset Nudge */
function _v79SetFTField(shId, field, val) {
  var sh = getShot(shId), ft = sh && getActVar(sh).bg.faceTrack;
  if (!ft) return;
  ft[field] = val;
  if (field === 'mode') state.ftMode = val;
  scheduleSave(); reqRender();
}

function _v79ResetFTNudge(shId) {
  var sh = getShot(shId), ft = sh && getActVar(sh).bg.faceTrack;
  if (!ft) return;
  pushUndo('Reset Face Nudge');
  ft.offX = 0; ft.offY = 0;
  scheduleSave(); renderInsp(); reqRender();
}

var _v79OrigInsp = renderInsp;
renderInsp = function () {
  _v79OrigInsp();
  if (sel.kind !== 'shot' || activeInspTab !== 'basic') return;
  var sh = getShot(sel.id), vr = sh && getActVar(sh), bg = vr && vr.bg, ft = bg && bg.faceTrack;
  var card = $doc().querySelector('#inspBody .ft-card');
  if (!sh || !ft || !card) return;
  var minMul = Math.max(0.45, ((bg.mode !== 'card' && (bg.fit || 'cover') === 'cover') ? (1.0 / Math.max(0.5, (+bg.zoom || 1))) : 0.45));
  var zm = (+ft.zoomMul || 1);
  var extra =
    '<div class="cc-g2" style="gap:5px">'
    + '<label class="cc-flbl">Framing<select class="cc-inp" style="height:23px;font-size:.7rem" onchange="_v79SetFTField(\'' + sh.id + '\',\'mode\',this.value)">'
    + '<option value="body" ' + ((ft.mode || 'body') === 'body' ? 'selected' : '') + '>Face + Body</option>'
    + '<option value="tight" ' + (ft.mode === 'tight' ? 'selected' : '') + '>Tight Face</option>'
    + '<option value="wide" ' + (ft.mode === 'wide' ? 'selected' : '') + '>Wide Shot</option>'
    + '</select></label>'
    + '<label class="cc-flbl"><span class="lr">Zoom Fit <span class="lv">' + Math.round(zm * 100) + '%</span></span>'
    + '<input type="range" min="' + minMul.toFixed(2) + '" max="2.2" step="0.02" value="' + clamp(zm, minMul, 2.2).toFixed(2) + '" oninput="_v79SetFTField(\'' + sh.id + '\',\'zoomMul\',+this.value);this.parentNode.querySelector(\'.lv\').textContent=Math.round((+this.value)*100)+\'%\'"/></label>'
    + '</div>'
    + '<div class="lr" style="font-size:.66rem;color:#9ea5b8"><span>Nudge: X ' + (+ft.offX || 0) + ' / Y ' + (+ft.offY || 0) + '</span>'
    + '<button class="btn-xs" style="height:20px" onclick="_v79ResetFTNudge(\'' + sh.id + '\')">Reset Nudge</button></div>';
  var row = card.querySelector('.cc-btnrow');
  if (row) row.insertAdjacentHTML('beforebegin', extra);
};
/* PT_V81_FACE_FOCUS_LAYERS */
var _V81_PRESETS = {
  face:  { targetY: 0.37, maxFaceW: 0.72, centerBlend: 0.00, profileBias: 0.00, label: 'Face' },
  focus: { targetY: 0.32, maxFaceW: 0.54, centerBlend: 0.16, profileBias: 0.16, label: 'Focus' }
};

function _v81HasTrack(bg, slot) {
  if (!bg) return false;
  var tr = slot === 'focus' ? bg.focusTrack : bg.faceTrack;
  return Boolean(tr && Array.isArray(tr.pts) && tr.pts.length);
}

function _v81AnySaved() {
  return (state.shots || []).some(function (s) {
    var v = getActVar(s), bg = v && v.bg;
    return _v81HasTrack(bg, 'face') || _v81HasTrack(bg, 'focus');
  });
}

function _v81ShotMode(bg) {
  if (!bg) return 'orig';
  if (state.faceTrackGlobal === false || state.ftGlobal === 'orig') return 'orig';
  var m = bg.ftActive;
  if (m === 'orig') return 'orig';
  if (m === 'focus' && _v81HasTrack(bg, 'focus')) return 'focus';
  if (m === 'face' && _v81HasTrack(bg, 'face')) return 'face';
  /* Legacy compatibility for shots scanned before PT_V81 */
  if (bg.faceTrack && bg.faceTrack.on && _v81HasTrack(bg, 'face')) return 'face';
  if (bg.focusTrack && bg.focusTrack.on && _v81HasTrack(bg, 'focus')) return 'focus';
  return 'orig';
}
