function _v72LoadFaceDetector() {
  if (_v72FaceDetector) return Promise.resolve(_v72FaceDetector);
  if (_v72FacePromise) return _v72FacePromise;
  _v72FacePromise = (async function () {
    setStatus('Loading local AI face detector (first time only)...');
    var mod = null;
    try {
      mod = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.0/vision_bundle.mjs');
    } catch (e1) {
      mod = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/vision_bundle.mjs');
    }
    var FilesetResolver = mod.FilesetResolver;
    var FaceDetector = mod.FaceDetector;
    var vision = await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.0/wasm');
    var modelUrl = 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';
    try {
      _v72FaceDetector = await FaceDetector.createFromOptions(vision, {
        baseOptions: { modelAssetPath: modelUrl, delegate: 'GPU' },
        runningMode: 'IMAGE',
        minDetectionConfidence: 0.35
      });
    } catch (eGpu) {
      _v72FaceDetector = await FaceDetector.createFromOptions(vision, {
        baseOptions: { modelAssetPath: modelUrl, delegate: 'CPU' },
        runningMode: 'IMAGE',
        minDetectionConfidence: 0.35
      });
    }
    return _v72FaceDetector;
  })();
  _v72FacePromise.catch(function () { _v72FacePromise = null; });
  return _v72FacePromise;
}

async function _v72DetectMainFace(el) {
  var fW = el.videoWidth || el.naturalWidth || 0;
  var fH = el.videoHeight || el.naturalHeight || 0;
  if (!fW || !fH) return null;
  var det = await _v72LoadFaceDetector();
  var sc = Math.min(1, 640 / Math.max(fW, fH));
  var cw = Math.max(64, Math.round(fW * sc));
  var ch = Math.max(64, Math.round(fH * sc));
  _v72FaceCv.width = cw; _v72FaceCv.height = ch;
  var gx = _v72FaceCv.getContext('2d');
  gx.drawImage(el, 0, 0, cw, ch);
  var res = det.detect(_v72FaceCv);
  var list = (res && Array.isArray(res.detections)) ? res.detections : [];
  if (!list.length) return null;
  /* Pick largest weighted by confidence */
  var best = list.reduce(function (b, d) {
    var bb = d.boundingBox || { width: 0, height: 0 };
    var conf = (d.categories && d.categories[0] ? d.categories[0].score : 0.5);
    var score = (bb.width * bb.height) * (0.5 + conf);
    var bbb = b.boundingBox || { width: 0, height: 0 };
    var bconf = (b.categories && b.categories[0] ? b.categories[0].score : 0.5);
    var bscore = (bbb.width * bbb.height) * (0.5 + bconf);
    return score > bscore ? d : b;
  }, list[0]);
  var box = best.boundingBox;
  return {
    fx: (box.originX + box.width * 0.5) / cw,
    fy: (box.originY + box.height * 0.48) / ch,
    count: list.length
  };
}

async function _v72AutoFaceOneShot(sh, seekFirst) {
  var vr = sh && getActVar(sh), bg = vr && vr.bg;
  if (!bg || !bg.assetId) return false;
  var m = mediaPool[bg.assetId];
  var el = m ? (m.el || m.prevEl) : null;
  if (!el) return false;
  if (seekFirst && m.kind === 'video') {
    var tSeek = clamp((bg.trim || 0) + Math.max(0.1, (sh.end - sh.start) * 0.35), 0, Math.max(0, (m.dur || 1) - 0.08));
    await new Promise(function (res) {
      var done = function () { clearTimeout(tm); el.removeEventListener('seeked', done); res(); };
      var tm = setTimeout(done, 700);
      el.addEventListener('seeked', done);
      try { el.currentTime = tSeek; } catch (e) { done(); }
    });
  }
  var face = await _v72DetectMainFace(el);
  if (!face) return false;

  var fW = el.videoWidth || el.naturalWidth || 1, fH = el.videoHeight || el.naturalHeight || 1;
  var cl = clamp((bg.cropL || 0) / 100, 0, 0.92), cr = clamp((bg.cropR || 0) / 100, 0, Math.max(0, 0.96 - cl));
  var ct = clamp((bg.cropT || 0) / 100, 0, 0.92), cb = clamp((bg.cropB || 0) / 100, 0, Math.max(0, 0.96 - ct));
  var uFace = clamp((face.fx - cl) / Math.max(0.05, 1 - cl - cr), 0, 1);
  var vFace = clamp((face.fy - ct) / Math.max(0.05, 1 - ct - cb), 0, 1);
  if (bg.flipX) uFace = 1 - uFace;

  var W = state.w, H = state.h, S = Math.min(W, H) / 1080;
  var dur = Math.max(0.1, sh.end - sh.start), lt = clamp(currentT - sh.start, 0, dur), p = lt / dur;
  var z = evalKF(bg.zoom || 1, bg.kfs, 'zoom', lt) * (1 + p * (bg.ken || 0));
  var nw = fW * (1 - cl - cr), nh = fH * (1 - ct - cb);
  var ir = nw / nh, br = W / H, dw, dh;
  if ((bg.fit || 'cover') === 'contain') {
    if (ir > br) { dw = W * z; dh = dw / ir; } else { dh = H * z; dw = dh * ir; }
  } else {
    if (ir > br) { dh = H * z; dw = dh * ir; } else { dw = W * z; dh = dw / ir; }
  }
  var fx = (bg.fx !== undefined && bg.fx !== null ? bg.fx : 50) / 100;
  var fy = (bg.fy !== undefined && bg.fy !== null ? bg.fy : 45) / 100;

  if (dw > W + 4) {
    var dx0 = -(dw - W) * fx;
    var faceX0 = dx0 + uFace * dw;
    var wantPX = (W * 0.5 - faceX0) / S;
    var minPX = (W - dw - dx0) / S;
    var maxPX = (-dx0) / S;
    var curPX = evalKF(bg.panX || 0, bg.kfs, 'panX', lt);
    var tgtPX = Math.round(clamp(wantPX, minPX, maxPX));
    _v72ShiftProp(bg, 'panX', Math.round((bg.panX || 0) + (tgtPX - curPX)), false);
  }
  if (dh > H + 4) {
    var dy0 = -(dh - H) * fy;
    var faceY0 = dy0 + vFace * dh;
    var wantPY = (H * 0.36 - faceY0) / S;
    var minPY = (H - dh - dy0) / S;
    var maxPY = (-dy0) / S;
    var curPY = evalKF(bg.panY || 0, bg.kfs, 'panY', lt);
    var tgtPY = Math.round(clamp(wantPY, minPY, maxPY));
    _v72ShiftProp(bg, 'panY', Math.round((bg.panY || 0) + (tgtPY - curPY)), false);
  }
  return true;
}

async function _v72RunAutoFace(allShots) {
  var btn = $('faceBtn');
  if (btn) btn.classList.add('busy');
  try {
    if (!allShots) {
      var sh = curShotAt(currentT) || getShot(activeShotId);
      if (!sh) return;
      pushUndo('Auto-Face');
      var ok = await _v72AutoFaceOneShot(sh, false);
      if (!ok) {
        undoStack.pop(); updUndoUI();
        setStatus('No clear face detected in "' + sh.name + '" (drag manually with Outside ON).');
      } else {
        scheduleSave(); renderInsp(); reqRender();
        setStatus('Auto-framed face on "' + sh.name + '"!');
      }
      return;
    }
    pushUndo('Auto-Face All');
    var found = 0, list = state.shots || [];
    for (var i = 0; i < list.length; i++) {
      setStatus('Scanning face ' + (i + 1) + '/' + list.length + ': ' + list[i].name + '...');
      try { if (await _v72AutoFaceOneShot(list[i], true)) found++; } catch (e) {}
    }
    scheduleSave(); renderInsp(); reqRender();
    setStatus('Auto-framed faces on ' + found + '/' + list.length + ' shot(s)!');
  } catch (err) {
    setStatus('Auto-Face needs internet once to load the model (' + (err.message || err) + ')');
  } finally {
    if (btn) btn.classList.remove('busy');
  }
}

(function _v72MountFaceBtn() {
  var ref = $('overscanBtn') || $('cropToggleBtn');
  if (!ref || $('faceBtn')) return;
  ref.insertAdjacentHTML('afterend', '<button class="btn-xs" id="faceBtn" title="AI Auto-Face center current shot. Right-click to auto-frame ALL shots.">Face</button>');
  $('faceBtn').onclick = function () { _v72RunAutoFace(false); };
  $('faceBtn').oncontextmenu = function (e) { e.preventDefault(); _v72RunAutoFace(true); };
})();
/* PT_V73_CAPCUT_WHEEL_ZOOM */
(function _v73InstallWheelZoom() {
  var _lastZoomSet = 0;

  function _v73ApplyMainRightPad(scEl, a) {
    var inner = $('tlInner');
    if (!scEl || !inner || !a) return 900;
    var rightPad = Math.max(240, Math.round(scEl.clientWidth * 0.55));
    var needW = Math.max(900, Math.round(a.dur * a.pxS + rightPad));
    if (parseFloat(inner.style.width || '0') < needW) {
      inner.style.width = needW + 'px';
    }
    return needW;
  }

  function _v73SetMainScroll(scEl, x, needW) {
    var topSc = $('tlTopScroll'), topIn = $('tlTopScrollInner');
    var target = Math.max(0, x);
    var fullW = Math.max(scEl.scrollWidth, needW || 0, scEl.clientWidth);
    if (topIn) topIn.style.width = fullW + 'px';
    if (typeof _v71SyncLock !== 'undefined') _v71SyncLock = true;
    scEl.scrollLeft = target;
    if (topSc) topSc.scrollLeft = scEl.scrollLeft;
    if (typeof _v71SyncLock !== 'undefined') _v71SyncLock = false;
  }

  /* Ensure zoom slider accepts the wider 10-600 range */
  var _v73OrigTLTools = renderTLTools;
  renderTLTools = function () {
    _v73OrigTLTools();
    var zr = $('tlZoomR');
    if (zr) { zr.min = '10'; zr.max = '600'; }
  };

  /* Keep generous right-side slack after every timeline render */
  var _v73OrigRenderTL = renderTimeline;
  renderTimeline = function () {
    _v73OrigRenderTL();
    var scEl = $('tlScroll');
    if (scEl) {
      var a = getTLScale();
      var needW = _v73ApplyMainRightPad(scEl, a);
      var topIn = $('tlTopScrollInner');
      if (topIn) topIn.style.width = Math.max(scEl.scrollWidth, needW, scEl.clientWidth) + 'px';
    }
  };

  /* Capture-phase wheel handler for CapCut-exact cursor-anchored zoom & smooth pan */
  window.addEventListener('wheel', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;

    /* 1) Inside Video -> Shots modal timeline */
    var svWrap = t.closest('#sv2TLWrap');
    if (svWrap && typeof _sv2 !== 'undefined') {
      var svSc = $('sv2TLScroll'), svInn = $('sv2TLInner'), svTs = $('sv2TopScroll'), svTi = $('sv2TopScrollInner');
      if (!svSc || !svInn) return;

      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        e.stopImmediatePropagation();
        var sr = svSc.getBoundingClientRect();
        var smx = clamp(e.clientX - sr.left, 0, sr.width);
        var oldPx = _sv2.zoom || 155;
        var oldFrac = (svSc.scrollLeft + smx) / Math.max(1, svSc.scrollWidth);
        var tAnchor = (svSc.scrollLeft + smx) / Math.max(1, oldPx);
        var factor = e.deltaY < 0 ? 1.16 : (1 / 1.16);
        var nextZoom = clamp(+(oldPx * factor).toFixed(2), 45, 480);
        if (Math.abs(nextZoom - oldPx) < 0.05) nextZoom = clamp(oldPx + (e.deltaY < 0 ? 2 : -2), 45, 480);
        _sv2.equalW = false;
        var eb = $('sv2EqBtn'); if (eb) eb.classList.remove('btn-on');
        _sv2.zoom = nextZoom;
        var zr2 = $('sv2ZoomR'); if (zr2) zr2.value = Math.round(nextZoom);
        _sv2RenderTimeline();

        var padR = Math.max(200, Math.round(svSc.clientWidth * 0.45));
        var dur2 = Math.max(state.dur || 1, (state.shots && state.shots.length) ? state.shots[state.shots.length - 1].end : 1);
        var w2 = Math.max(svSc.clientWidth, Math.round(dur2 * nextZoom + padR));
        if (parseFloat(svInn.style.width || '0') < w2) svInn.style.width = w2 + 'px';
        if (svTi) svTi.style.width = Math.max(svSc.scrollWidth, w2, svSc.clientWidth) + 'px';
        var newSL = isFinite(tAnchor) ? Math.max(0, tAnchor * nextZoom - smx) : Math.max(0, oldFrac * w2 - smx);
        svSc.scrollLeft = newSL;
        if (svTs) svTs.scrollLeft = svSc.scrollLeft;
        return;
      }

      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        svSc.scrollLeft += e.deltaY * 1.15;
        if (svTs) svTs.scrollLeft = svSc.scrollLeft;
      }
      return;
    }

    /* 2) Main Studio timeline */
    var tl = t.closest('.timeline');
    if (!tl) return;
    var scEl = $('tlScroll');
    if (!scEl) return;

    /* Ctrl + Wheel -> Cursor-locked zoom (or Ctrl+Shift+Wheel for row height) */
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.shiftKey) {
        ui.rowH = clamp((ui.rowH || 46) + (e.deltaY < 0 ? 4 : -4), 26, 96);
        saveUI(); applyUI(); setStatus('Track H: ' + ui.rowH + 'px');
        return;
      }
      var r = scEl.getBoundingClientRect();
      /* If cursor is over the track headers left of scEl, anchor to left edge (0) */
      var mx = clamp(e.clientX - r.left, 0, r.width);
      var b = getTLScale();
      var tAt = b.viewS + (scEl.scrollLeft + mx) / Math.max(1, b.pxS);

      var ov = +ui.tlZoom || 36;
      var stepF = e.deltaY < 0 ? 1.16 : (1 / 1.16);
      var nv = clamp(+(ov * stepF).toFixed(2), 10, 600);
      if (Math.abs(nv - ov) < 0.05) nv = clamp(ov + (e.deltaY < 0 ? 1 : -1), 10, 600);

      ui.tlZoom = nv;
      clearTimeout(_lastZoomSet);
      _lastZoomSet = setTimeout(saveUI, 180);
      var zr = $('tlZoomR'); if (zr) zr.value = Math.round(nv);

      renderTimeline();
      var a = getTLScale();
      var needW = _v73ApplyMainRightPad(scEl, a);
      var newScroll = (tAt - a.viewS) * a.pxS - mx;
      _v73SetMainScroll(scEl, newScroll, needW);
      setStatus('Timeline: ' + Math.round(a.pxS) + ' px/s');
      return;
    }

    /* Shift+Wheel or Alt+Wheel -> Horizontal pan */
    if (e.shiftKey || e.altKey) {
      e.preventDefault();
      e.stopImmediatePropagation();
      var d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      var nextSL = Math.max(0, scEl.scrollLeft + d * 1.15);
      _v73SetMainScroll(scEl, nextSL, parseFloat($('tlInner') && $('tlInner').style.width || '0'));
      return;
    }

    /* Plain Wheel over tracks: if all tracks already fit vertically, pan horizontally */
    var tlBody = $('tlBody');
    if (tlBody && t.closest('#tlScroll') && tlBody.scrollHeight <= tlBody.clientHeight + 2) {
      if (scEl.scrollWidth > scEl.clientWidth + 2) {
        e.preventDefault();
        e.stopImmediatePropagation();
        var d2 = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        var nextSL2 = Math.max(0, scEl.scrollLeft + d2 * 1.15);
        _v73SetMainScroll(scEl, nextSL2, parseFloat($('tlInner') && $('tlInner').style.width || '0'));
      }
    }
  }, { passive: false, capture: true });
})();
/* PT_V74_SMART_AUTOFACE_FIX */
var _v74DetFull = null;
var _v74DetShort = null;
var _v74VisionMod = null;
var _v74VisionTasks = null;
var _v74LoadBusy = null;
var _v74Cv = document.createElement('canvas');

function _v74LoadVision() {
  if (_v74VisionTasks) return Promise.resolve();
  if (_v74LoadBusy) return _v74LoadBusy;
  _v74LoadBusy = (async function () {
    setStatus('Loading AI Face Detector (full-range, first time only)...');
    var ver = '0.10.14';
    try {
      _v74VisionMod = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@' + ver + '/vision_bundle.mjs');
    } catch (e1) {
      ver = '0.10.0';
      _v74VisionMod = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@' + ver + '/vision_bundle.mjs');
    }
    _v74VisionTasks = await _v74VisionMod.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@' + ver + '/wasm');
  })();
  _v74LoadBusy.catch(function () { _v74LoadBusy = null; });
  return _v74LoadBusy;
}

async function _v74MakeDetector(urls, minConf) {
  await _v74LoadVision();
  var FD = _v74VisionMod.FaceDetector;
  var lastErr = null;
  for (var i = 0; i < urls.length; i++) {
    try {
      return await FD.createFromOptions(_v74VisionTasks, {
        baseOptions: { modelAssetPath: urls[i], delegate: 'GPU' },
        runningMode: 'IMAGE',
        minDetectionConfidence: minConf
      });
    } catch (eG) {
      try {
        return await FD.createFromOptions(_v74VisionTasks, {
          baseOptions: { modelAssetPath: urls[i], delegate: 'CPU' },
          runningMode: 'IMAGE',
          minDetectionConfidence: minConf
        });
      } catch (eC) { lastErr = eC; }
    }
  }
  throw lastErr || new Error('Could not initialize face detector');
}

async function _v74GetFullDet() {
  if (_v74DetFull) return _v74DetFull;
  _v74DetFull = await _v74MakeDetector([
    'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_full_range/float16/1/blaze_face_full_range.tflite',
    'https://huggingface.co/litert-community/MediaPipe-FaceDetector-BlazeFace-Full-Range/resolve/main/blaze_face_full_range.tflite',
    'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite'
  ], 0.25);
  return _v74DetFull;
}

async function _v74GetShortDet() {
  if (_v74DetShort) return _v74DetShort;
  _v74DetShort = await _v74MakeDetector([
    'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite'
  ], 0.28);
  return _v74DetShort;
}

function _v74PickBestDet(list) {
  if (!list || !list.length) return null;
  var best = null, bestScore = -1;
  for (var i = 0; i < list.length; i++) {
    var d = list[i];
    var bb = d.boundingBox || { width: 0, height: 0, originX: 0, originY: 0 };
    var conf = (d.categories && d.categories[0]) ? d.categories[0].score : 0.3;
    var area = Math.max(0, bb.width * bb.height);
    /* Ignore tiny background specks unless confidence is very high */
    var sc = area * Math.pow(Math.max(0.15, conf), 1.4);
    if (sc > bestScore) { bestScore = sc; best = { bb: bb, conf: conf }; }
  }
  return best;
}

function _v74RunDetOnEl(det, el, enhance) {
  var fW = el.videoWidth || el.naturalWidth || 0;
  var fH = el.videoHeight || el.naturalHeight || 0;
  if (!fW || !fH) return null;
  var sc = Math.min(1, 768 / Math.max(fW, fH));
  var cw = Math.max(64, Math.round(fW * sc));
  var ch = Math.max(64, Math.round(fH * sc));
  _v74Cv.width = cw; _v74Cv.height = ch;
  var g = _v74Cv.getContext('2d');
  g.save();
  g.filter = enhance ? 'brightness(145%) contrast(125%)' : 'none';
  g.drawImage(el, 0, 0, cw, ch);
  g.restore();
  var res = det.detect(_v74Cv);
  var picked = _v74PickBestDet(res && res.detections ? res.detections : []);
  if (!picked) return null;
  return {
    fx: clamp((picked.bb.originX + picked.bb.width * 0.5) / cw, 0, 1),
    fy: clamp((picked.bb.originY + picked.bb.height * 0.45) / ch, 0, 1),
    conf: picked.conf,
    count: res.detections.length
  };
}

async function _v74SeekEl(vid, tgt) {
  return new Promise(function (res) {
    var done = function () { clearTimeout(tm); vid.removeEventListener('seeked', done); res(); };
    var tm = setTimeout(done, 650);
    vid.addEventListener('seeked', done);
    try { vid.currentTime = tgt; } catch (e) { done(); }
  });
}

async function _v74FindFaceSmart(el, isVid, baseTime, maxDur) {
  var full = await _v74GetFullDet();
  var hit = _v74RunDetOnEl(full, el, false);
  if (hit && hit.conf >= 0.32) return hit;

  /* Retry with brightness/contrast lift for dark movie frames */
  var hitEnh = _v74RunDetOnEl(full, el, true);
  if (hitEnh && (!hit || hitEnh.conf > hit.conf)) hit = hitEnh;
  if (hit && hit.conf >= 0.32) return hit;

  /* Short-range close-up fallback */
  try {
    var shDet = await _v74GetShortDet();
    var hitS = _v74RunDetOnEl(shDet, el, false) || _v74RunDetOnEl(shDet, el, true);
    if (hitS && (!hit || hitS.conf > hit.conf)) hit = hitS;
    if (hit && hit.conf >= 0.32) return hit;
  } catch (e) {}

  /* If video frame was motion-blurred, check nearby frames */
  if (isVid && maxDur > 0.4) {
    var offsets = [0.18, -0.18, 0.35];
    var origT = el.currentTime || baseTime;
    for (var i = 0; i < offsets.length; i++) {
      var nt = clamp(baseTime + offsets[i], 0, Math.max(0, maxDur - 0.08));
      await _v74SeekEl(el, nt);
      var h2 = _v74RunDetOnEl(full, el, false) || _v74RunDetOnEl(full, el, true);
      if (h2 && (!hit || h2.conf > hit.conf)) hit = h2;
      if (hit && hit.conf >= 0.38) break;
    }
    await _v74SeekEl(el, clamp(origT, 0, Math.max(0, maxDur - 0.05)));
  }
  return hit;
}

/* Mathematically guaranteed in-frame pan limits across the ENTIRE shot duration */
function _v74CalcBounds(bg, el, dur, ltNow) {
  var fW = el.videoWidth || el.naturalWidth || 1;
  var fH = el.videoHeight || el.naturalHeight || 1;
  var W = state.w, H = state.h, S = Math.min(W, H) / 1080;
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

  /* Find the SMALLEST zoom across the entire shot (base zoom + all zoom KFs) */
  var zList = [evalKF(bg.zoom || 1, bg.kfs, 'zoom', 0), evalKF(bg.zoom || 1, bg.kfs, 'zoom', dur)];
  if (Array.isArray(bg.kfs)) {
    bg.kfs.forEach(function (k) { if (k.prop === 'zoom') zList.push(+k.v || 1); });
  }
  if (+bg.zoom > 0) zList.push(+bg.zoom);
  var safeZ = Math.max(0.2, Math.min.apply(null, zList));

  var sdw, sdh;
  if (fit === 'contain') {
    if (ir > br) { sdw = W * safeZ; sdh = sdw / ir; }
    else { sdh = H * safeZ; sdw = sdh * ir; }
  } else {
    if (ir > br) { sdh = H * safeZ; sdw = sdh * ir; }
    else { sdw = W * safeZ; sdh = sdw / ir; }
  }
  var sdx0 = (fit === 'contain') ? (W - sdw) / 2 : -(sdw - W) * fx;
  var sdy0 = (fit === 'contain') ? (H - sdh) / 2 : -(sdh - H) * fy;

  /* Round limits INWARD so zero 1px black seams can ever appear */
  var canPanX = sdw > W + 2;
  var canPanY = sdh > H + 2;
  var minPX = canPanX ? Math.ceil((W - sdw - sdx0) / S) : 0;
  var maxPX = canPanX ? Math.floor((-sdx0) / S) : 0;
  var minPY = canPanY ? Math.ceil((H - sdh - sdy0) / S) : 0;
  var maxPY = canPanY ? Math.floor((-sdy0) / S) : 0;
  if (minPX > maxPX) { minPX = 0; maxPX = 0; canPanX = false; }
  if (minPY > maxPY) { minPY = 0; maxPY = 0; canPanY = false; }

  /* Current fitted rect at ltNow for exact face alignment */
  var lt = clamp(ltNow, 0, dur), p = lt / Math.max(0.1, dur);
  var curZ = evalKF(bg.zoom || 1, bg.kfs, 'zoom', lt) * (1 + p * Math.max(0, +bg.ken || 0));
  var cdw, cdh;
  if (fit === 'contain') {
    if (ir > br) { cdw = W * curZ; cdh = cdw / ir; }
    else { cdh = H * curZ; cdw = cdh * ir; }
  } else {
    if (ir > br) { cdh = H * curZ; cdw = cdh * ir; }
    else { cdw = W * curZ; cdh = cdw / ir; }
  }
  var cdx0 = (fit === 'contain') ? (W - cdw) / 2 : -(cdw - W) * fx;
  var cdy0 = (fit === 'contain') ? (H - cdh) / 2 : -(cdh - H) * fy;

  return {
    cl: cl, cr: cr, ct: ct, cb: cb,
    canPanX: canPanX, canPanY: canPanY,
    minPX: minPX, maxPX: maxPX, minPY: minPY, maxPY: maxPY,
    cdw: cdw, cdh: cdh, cdx0: cdx0, cdy0: cdy0,
    W: W, H: H, S: S
  };
}

function _v74SetClampedPan(bg, prop, targetVal, minV, maxV, lt) {
  var curVal = evalKF(bg[prop] || 0, bg.kfs, prop, lt);
  var clampedTgt = Math.round(clamp(targetVal, minV, maxV));
  var delta = clampedTgt - curVal;
  bg[prop] = Math.round(clamp((+bg[prop] || 0) + delta, minV, maxV));
  if (Array.isArray(bg.kfs)) {
    bg.kfs.forEach(function (k) {
      if (k.prop === prop) {
        k.v = Math.round(clamp((+k.v || 0) + delta, minV, maxV));
      }
    });
  }
  return clampedTgt;
}

function _v74ClampShotOnly(bg, b, lt) {
  var curPX = evalKF(bg.panX || 0, bg.kfs, 'panX', lt);
  var curPY = evalKF(bg.panY || 0, bg.kfs, 'panY', lt);
  _v74SetClampedPan(bg, 'panX', curPX, b.minPX, b.maxPX, lt);
  _v74SetClampedPan(bg, 'panY', curPY, b.minPY, b.maxPY, lt);
}

async function _v74AutoFaceOneShot(sh, seekFirst) {
  var vr = sh && getActVar(sh), bg = vr && vr.bg;
  if (!bg || !bg.assetId) return { ok: false, reason: 'no_media' };
  if (bg.mode === 'card') return { ok: false, reason: 'card_mode' };
  var m = mediaPool[bg.assetId];
  var el = m ? (m.el || m.prevEl) : null;
  if (!el) return { ok: false, reason: 'no_media' };

  var dur = Math.max(0.1, sh.end - sh.start);
  var lt = clamp(currentT - sh.start, 0, dur);
  var baseTime = el.currentTime || 0;
  if (seekFirst && m.kind === 'video') {
    baseTime = clamp((bg.trim || 0) + dur * 0.35, 0, Math.max(0, (m.dur || 1) - 0.08));
    await _v74SeekEl(el, baseTime);
    lt = dur * 0.35;
  }

  var b = _v74CalcBounds(bg, el, dur, lt);
  var face = await _v74FindFaceSmart(el, m.kind === 'video', baseTime, m.dur || 0);

  if (!face) {
    /* Even if no face found, repair any out-of-frame pan back inside safe bounds */
    _v74ClampShotOnly(bg, b, lt);
    return { ok: false, reason: 'no_face' };
  }

  var uFace = clamp((face.fx - b.cl) / Math.max(0.05, 1 - b.cl - b.cr), 0, 1);
  var vFace = clamp((face.fy - b.ct) / Math.max(0.05, 1 - b.ct - b.cb), 0, 1);
  if (bg.flipX) uFace = 1 - uFace;

  /* X: put face dead-center horizontally, clamped strictly inside frame */
  var appliedPX = 0;
  if (b.canPanX) {
    var faceX0 = b.cdx0 + uFace * b.cdw;
    var wantPX = (b.W * 0.5 - faceX0) / b.S;
    appliedPX = _v74SetClampedPan(bg, 'panX', wantPX, b.minPX, b.maxPX, lt);
  } else {
    _v74SetClampedPan(bg, 'panX', 0, 0, 0, lt);
  }

  /* Y: ONLY pan vertically if zoomed taller than frame across the ENTIRE shot! */
  var appliedPY = 0;
  if (b.canPanY) {
    var faceY0 = b.cdy0 + vFace * b.cdh;
    var wantPY = (b.H * 0.38 - faceY0) / b.S;
    appliedPY = _v74SetClampedPan(bg, 'panY', wantPY, b.minPY, b.maxPY, lt);
  } else {
    _v74SetClampedPan(bg, 'panY', 0, 0, 0, lt);
  }

  return { ok: true, conf: face.conf, count: face.count, px: appliedPX, py: appliedPY, u: uFace };
}

async function _v74RunAutoFace(allShots) {
  var btn = $('faceBtn');
  if (btn) btn.classList.add('busy');
  try {
    if (!allShots) {
      var sh = curShotAt(currentT) || getShot(activeShotId);
      if (!sh) return;
      pushUndo('Auto-Face');
      var r = await _v74AutoFaceOneShot(sh, false);
      scheduleSave(); renderInsp(); reqRender();
      if (!r.ok) {
        if (r.reason === 'no_face') setStatus('No clear face on "' + sh.name + '" - frame clamped safely inside 9:16.');
        else if (r.reason === 'card_mode') setStatus('Auto-Face works in Bleed mode (switch Mode to Bleed).');
        else setStatus('No media on "' + sh.name + '".');
      } else {
        setStatus('Face centered (' + Math.round(r.conf * 100) + '% conf, ' + r.count + ' found) -> X:' + r.px + ' Y:' + r.py);
      }
      return;
    }
    pushUndo('Auto-Face All');
    var found = 0, clampedOnly = 0, list = state.shots || [];
    for (var i = 0; i < list.length; i++) {
      setStatus('Scanning face ' + (i + 1) + '/' + list.length + ': ' + list[i].name + '...');
      try {
        var ri = await _v74AutoFaceOneShot(list[i], true);
        if (ri.ok) found++; else if (ri.reason === 'no_face') clampedOnly++;
      } catch (e) {}
    }
    scheduleSave(); renderInsp(); reqRender();
    setStatus('Auto-Face: ' + found + '/' + list.length + ' centered' + (clampedOnly ? (', ' + clampedOnly + ' kept safely in-frame') : '') + '!');
  } catch (err) {
    setStatus('Auto-Face error: ' + (err.message || err));
  } finally {
    if (btn) btn.classList.remove('busy');
  }
}

/* Rewire Face button (or mount if not present) */
if (typeof _v72RunAutoFace !== 'undefined') _v72RunAutoFace = _v74RunAutoFace;
(function _v74Mount() {
  var fb = $('faceBtn');
  if (!fb) {
    var ref = $('overscanBtn') || $('cropToggleBtn');
    if (ref) {
      ref.insertAdjacentHTML('afterend', '<button class="btn-xs" id="faceBtn" title="AI Auto-Face center (full-range, never pulls black bars). Right-click for ALL shots.">Face</button>');
      fb = $('faceBtn');
    }
  }
  if (fb) {
    fb.title = 'AI Auto-Face center (full-range, stays in-frame). Right-click for ALL shots.';
    fb.onclick = function () { _v74RunAutoFace(false); };
    fb.oncontextmenu = function (e) { e.preventDefault(); _v74RunAutoFace(true); };
  }
})();
/* PT_V75_SPLIT_FACE_BTNS_AND_CTX_MENU */
function _v75RunFace(allShots) {
  var fn = (typeof _v74RunAutoFace === 'function') ? _v74RunAutoFace
         : (typeof _v72RunAutoFace === 'function') ? _v72RunAutoFace : null;
  if (!fn) { setStatus('Auto-Face module not loaded.'); return; }
  var b1 = $('faceBtn'), b2 = $('faceAllBtn');
  if (b1) b1.classList.add('busy');
  if (b2) b2.classList.add('busy');
  Promise.resolve(fn(allShots)).finally(function () {
    if (b1) b1.classList.remove('busy');
    if (b2) b2.classList.remove('busy');
  });
}

(function _v75MountFaceButtons() {
  var fb = $('faceBtn');
  var ref = $('overscanBtn') || $('cropToggleBtn');
  if (!fb && ref) {
    ref.insertAdjacentHTML('afterend', '<button class="btn-xs" id="faceBtn" title="Auto-frame main face on current shot (stays in-frame)">Face</button>');
    fb = $('faceBtn');
  }
  if (fb) {
    fb.textContent = 'Face';
    fb.title = 'Auto-frame main face on current shot (stays in-frame)';
    fb.onclick = function () { _v75RunFace(false); };
    fb.oncontextmenu = null;
  }
  var fab = $('faceAllBtn');
  if (!fab && fb) {
    fb.insertAdjacentHTML('afterend', '<button class="btn-xs" id="faceAllBtn" title="Scan and auto-frame faces on ALL shots with media">Faces All</button>');
    fab = $('faceAllBtn');
  }
  if (fab) {
    fab.onclick = function () { _v75RunFace(true); };
    fab.oncontextmenu = null;
  }
})();

/* SMART APP-WIDE RIGHT-CLICK MENU */
function _v75CloseCtx() {
  var old = $('appCtxMenu');
  if (old) old.remove();
}

function _v75BuildMenuItems(target) {
  var items = [];
  var push = function (lbl, kbd, fn, cls, dis) {
    items.push({ lbl: lbl, kbd: kbd || '', fn: fn, cls: cls || '', dis: Boolean(dis) });
  };
  var sep = function () {
    if (items.length && !items[items.length - 1].sep) items.push({ sep: true });
  };
  var hdr = function (t) { items.push({ hdr: t }); };

  var inPlayer = Boolean(target && target.closest && target.closest('#playerPanel'));
  var inTL = Boolean(target && target.closest && target.closest('#tlPanel'));
  var smartVidFn = (typeof openSmartVideoModalV2 === 'function') ? openSmartVideoModalV2
                 : (typeof openSmartVideoModal === 'function') ? openSmartVideoModal
                 : (typeof openAutoSliceModal === 'function') ? openAutoSliceModal : null;

  if (inPlayer) {
    hdr('Player');
    push(playing ? 'Pause' : 'Play', 'Space', function () { $('playBtn') && $('playBtn').click(); }, 'acm-acc');
    push(ui.overscan ? 'Hide Outside Preview' : 'Show Outside Preview', 'Shift+O', function () {
      if (typeof _v69ToggleOverscan === 'function') _v69ToggleOverscan();
    });
    if (typeof _v69Alphas !== 'undefined' && typeof _v69DrawOverscan === 'function') {
      push('Cycle Outside Opacity (' + Math.round((ui.overscanAlpha || 0.4) * 100) + '%)', '', function () {
        var i = _v69Alphas.indexOf(ui.overscanAlpha);
        ui.overscanAlpha = _v69Alphas[(i + 1) % _v69Alphas.length];
        ui.overscan = true; saveUI();
        if (typeof _v69SyncBtn === 'function') _v69SyncBtn();
        _v69DrawOverscan(currentT);
        setStatus('Outside preview opacity: ' + Math.round(ui.overscanAlpha * 100) + '%');
      });
    }
    push(_cropMode ? 'Exit Crop Mode' : 'Crop Mode', 'C', function () { toggleCropMode(); });
    sep();
    hdr('Framing & View');
    push('Auto-Face Current Shot', '', function () { _v75RunFace(false); }, 'acm-gold');
    push('Auto-Face ALL Shots', '', function () { _v75RunFace(true); }, 'acm-gold');
    push(_rawMode ? 'Show Edited Preview' : 'Raw Preview (No FX/Subs)', '', function () { $('rawBtn') && $('rawBtn').click(); });
    push('Cycle Safe UI (Shorts/Reels/TikTok)', '', function () { $('shortsMockBtn') && $('shortsMockBtn').click(); });
    push('Cycle Guides', 'Ctrl+;', function () { $('guideBtn') && $('guideBtn').click(); });
    push(rulersOn ? 'Hide Rulers' : 'Show Rulers', 'Ctrl+Alt+R', function () { $('rulerToggleBtn') && $('rulerToggleBtn').click(); });
    push('Fit Player View', 'Alt+Shift+Z', function () { $('fitViewBtn') && $('fitViewBtn').click(); });
    sep();
    hdr('Snapshot');
    push('Export Clean Cover (.png)', '', function () { exportCleanCoverPNG(); });
    push('Export Still Frame (.png)', '', function () { $('mPngBtn') && $('mPngBtn').click(); });
    sep();
    push('Undo', 'Ctrl+Z', undo, '', !undoStack.length);
    push('Redo', 'Ctrl+Y', redo, '', !redoStack.length);
    return items;
  }

  if (inTL) {
    hdr('Timeline');
    push(playing ? 'Pause' : 'Play', 'Space', function () { $('playBtn') && $('playBtn').click(); }, 'acm-acc');
    push('Split at Playhead', 'B', function () { splitAtPlayhead(false); });
    push('Split ALL Tracks', 'Ctrl+Shift+B', function () { splitAtPlayhead(true); });
    push('Add Marker', 'M', function () { addMarker(false); });
    sep();
    hdr('Shots & Layout');
    push('+ Add Blank Shot', '', addShot);
    if (smartVidFn) push('Video -> Shots (Smart Sync)', '', smartVidFn, 'acm-gold');
    push('Align Shots (Close Gaps)', '', rippleShots);
    if (typeof _v67ToggleAllTall === 'function') {
      var isAllTall = typeof _v67AllTallOn === 'function' && _v67AllTallOn();
      push(isAllTall ? 'All Tracks Normal Height' : 'All Tracks Tall Height', '', _v67ToggleAllTall);
    }
    if (typeof autoPackAllTracks === 'function') {
      push('Auto-Pack Stacked Clips', '', function () {
        pushUndo('Auto-Pack'); autoPackAllTracks(state); scheduleSave(); renderTimeline(); reqRender();
        setStatus('Auto-packed stacked clips!');
      });
    }
    if (typeof deleteEmptyTracks === 'function') push('Delete Empty Extra Tracks', '', deleteEmptyTracks, 'acm-red');
    push('Fit Timeline', '', fitTL);
    sep();
    push('Undo', 'Ctrl+Z', undo, '', !undoStack.length);
    push('Redo', 'Ctrl+Y', redo, '', !redoStack.length);
    return items;
  }

  hdr('Director Studio');
  push('Search / Commands', 'Ctrl+K', function () {
    var gs = $('globalSearch');
    if (gs) { gs.focus(); gs.select(); openGlobalSearch(); }
  }, 'acm-acc');
  push('Undo', 'Ctrl+Z', undo, '', !undoStack.length);
  push('Redo', 'Ctrl+Y', redo, '', !redoStack.length);
  sep();
  hdr('Quick Actions');
  push('Import Media', 'Ctrl+I', function () { $('mediaInp') && $('mediaInp').click(); });
  push('Load Video Pack (.html/.json)', '', function () { $('packInp') && $('packInp').click(); });
  if (smartVidFn) push('Video -> Shots (Smart Sync)', '', smartVidFn, 'acm-gold');
  push('Auto-Face Current Shot', '', function () { _v75RunFace(false); });
  push('Auto-Face ALL Shots', '', function () { _v75RunFace(true); });
  sep();
  hdr('Workspace & Export');
  push('Toggle Left Library', 'Ctrl+1', function () { togglePanel('lib'); });
  push('Toggle Right Inspector', 'Ctrl+2', function () { togglePanel('insp'); });
  push('Save Edited Pack (.html)', 'Ctrl+S', function () {
    if (typeof saveDirectFile === 'function') saveDirectFile(); else saveHTML();
  });
  push('Export Video (.mp4)', 'Ctrl+E', openExpModal, 'acm-acc');
  push('Keyboard Shortcuts', '?', function () { $('scModal') && $('scModal').classList.add('on'); });
  return items;
}

function _v75OpenCtx(cx, cy, target) {
  _v75CloseCtx();
  var items = _v75BuildMenuItems(target);
  if (!items.length) return;
  var m = document.createElement('div');
  m.id = 'appCtxMenu';
  items.forEach(function (it) {
    if (it.sep) {
      var s = document.createElement('div'); s.className = 'acm-sep'; m.appendChild(s);
    } else if (it.hdr) {
      var h = document.createElement('div'); h.className = 'acm-hdr'; h.textContent = it.hdr; m.appendChild(h);
    } else {
      var b = document.createElement('button');
      b.type = 'button';
      if (it.cls) b.className = it.cls;
      if (it.dis) b.disabled = true;
      b.innerHTML = '<span>' + esc(it.lbl) + '</span>' + (it.kbd ? '<kbd>' + esc(it.kbd) + '</kbd>' : '');
      b.onclick = function (ev) {
        ev.stopPropagation();
        _v75CloseCtx();
        if (it.fn) it.fn();
      };
      m.appendChild(b);
    }
  });
  m.style.left = '-9999px';
  m.style.top = '-9999px';
  document.body.appendChild(m);
  var r = m.getBoundingClientRect();
  var lx = Math.max(8, Math.min(window.innerWidth - r.width - 8, cx));
  var ly = Math.max(8, Math.min(window.innerHeight - r.height - 8, cy));
  m.style.left = lx + 'px';
  m.style.top = ly + 'px';
}

/* Intercept browser right-click everywhere except text fields & existing specialized menus */
window.addEventListener('contextmenu', function (e) {
  if (e.defaultPrevented) return;
  var el = e.target;
  if (el && el.closest) {
    if (el.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]')) return;
    /* Let already-specialized context handlers own their clicks */
    if (el.closest('#overscanBtn, .tl-item, .th-row[data-th-fam], .tl-kf, .tl-mk, .tl-sil')) return;
  }
  e.preventDefault();
  _v75OpenCtx(e.clientX, e.clientY, el);
});

window.addEventListener('pointerdown', function (e) {
  var m = $('appCtxMenu');
  if (m && !m.contains(e.target)) _v75CloseCtx();
}, true);
window.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') _v75CloseCtx();
});
window.addEventListener('resize', _v75CloseCtx);
window.addEventListener('scroll', _v75CloseCtx, true);
/* PT_V76_FLUID_FACE_TRACKER */
var _v76SigCv = document.createElement('canvas');
_v76SigCv.width = 32; _v76SigCv.height = 18;
var _v76SigCtx = _v76SigCv.getContext('2d', { willReadFrequently: true });

function _v76CaptureSig(el) {
  try {
    _v76SigCtx.drawImage(el, 0, 0, 32, 18);
    var d = _v76SigCtx.getImageData(0, 0, 32, 18).data;
    return new Uint8ClampedArray(d);
  } catch (e) { return null; }
}

function _v76SigDiff(a, b) {
  if (!a || !b || a.length !== b.length) return 999;
  var sum = 0, n = a.length / 4;
  for (var i = 0; i < a.length; i += 4) {
    sum += (Math.abs(a[i] - b[i]) + Math.abs(a[i+1] - b[i+1]) + Math.abs(a[i+2] - b[i+2])) / 3;
  }
  return sum / Math.max(1, n);
}

/* Compute exact effective zoom, motion & VFX shift bounds at local shot time lt */
function _v76EvalFrameBounds(vr, bg, el, dur, lt) {
  var fW = el.videoWidth || el.naturalWidth || 1;
  var fH = el.videoHeight || el.naturalHeight || 1;
  var W = state.w, H = state.h, S = Math.min(W, H) / 1080;
  var p = clamp(lt / Math.max(0.1, dur), 0, 1);

  var mBG = (!bg.motion || bg.motion === 'none') ? { dx: 0, dy: 0, ds: 1, drot: 0 } : calcMotion(bg.motion, bg.mAmt, bg.mSpd, lt, S);
  var zPunch = 0, fxDs = 1, padX = 0, padY = 0, maxRot = Math.abs(mBG.drot || 0);

  var fxAll = ((vr && vr.vfx) || []).concat(bg.fxList || []);
  for (var i = 0; i < fxAll.length; i++) {
    var vx = fxAll[i];
    if (!vx || vx.disabled || vx.scope === 'frame') continue;
    var off = +vx.off || 0, d = Math.max(0.05, +vx.dur || 0.45);
    if (lt < off || lt > off + d) continue;
    var vp = clamp((lt - off) / d, 0, 1);
    var iv = (vx.intensity !== undefined && vx.intensity !== null) ? +vx.intensity : 22;
    var tp = vx.type;
    if (tp === 'zoom_punch') zPunch += (iv / 100) * (1 - easeOut(vp));
    else if (tp === 'pulse') fxDs *= Math.max(0.85, 1 - Math.abs(iv * 0.0026));
    else if (tp === 'breathe') fxDs *= Math.max(0.85, 1 - Math.abs(iv * 0.0028));
    else if (tp === 'bounce_hit') { padY += Math.abs(iv * 0.8 * S * (1 - vp)); }
    else if (tp === 'shake') { var k = Math.abs(iv * S * (1 - vp)); padX += k; padY += k; }
    else if (tp === 'earthquake') { var ke = Math.abs(iv * 1.6 * S); padX += ke; padY += ke; maxRot += Math.abs(iv * 0.06); }
    else if (tp === 'handheld') { padX += Math.abs(iv * 1.0 * S); padY += Math.abs(iv * 0.9 * S); maxRot += Math.abs(iv * 0.04); }
    else if (tp === 'hover') { padY += Math.abs(iv * 1.1 * S); }
    else if (tp === 'sway') { padX += Math.abs(iv * 1.4 * S); maxRot += Math.abs(iv * 0.09); }
    else if (tp === 'jolt_x') { padX += Math.abs(iv * 1.5 * S * (1 - vp * 0.5)); }
    else if (tp === 'jolt_y') { padY += Math.abs(iv * 1.5 * S * (1 - vp * 0.5)); }
    else if (tp === 'turbulence') { padX += Math.abs(iv * 0.8 * S); padY += Math.abs(iv * 0.8 * S); maxRot += Math.abs(iv * 0.08); }
    else if (tp === 'whip_shake') { padX += Math.abs(iv * 2.2 * S * (1 - vp)); }
    else if (tp === 'pendulum') { maxRot += Math.abs(iv * 0.28); }
    else if (tp === 'tilt_snap') { maxRot += Math.abs(iv * 0.45); }
  }

  /* Extra margin for active loop motion drift/hover/shake */
  var mk = ((bg.mAmt !== undefined ? bg.mAmt : 50) / 50);
  if (bg.motion === 'hover') padY += 16 * mk * S;
  else if (bg.motion === 'drift') { padX += 24 * mk * S; padY += 10 * mk * S; }
  else if (bg.motion === 'shake') { padX += 7 * mk * S; padY += 7 * mk * S; }
  else if (bg.motion === 'pendulum') maxRot += 7 * mk;

  /* Add tiny safety pad for slight rotation so rotated corners never expose black triangles */
  if (maxRot > 0.2 && maxRot < 25) {
    var rad = maxRot * Math.PI / 180;
    padX += Math.sin(rad) * H * 0.5;
    padY += Math.sin(rad) * W * 0.5;
  }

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
  var effZ = Math.max(0.2, kZoom * (1 + p * Math.max(0, +bg.ken || 0) + zPunch) * (bg.mode === 'bleed' ? mBG.ds : 1) * fxDs);
  var dw, dh;
  if (fit === 'contain') {
    if (ir > br) { dw = W * effZ; dh = dw / ir; }
    else { dh = H * effZ; dw = dh * ir; }
  } else {
    if (ir > br) { dh = H * effZ; dw = dh * ir; }
    else { dw = W * effZ; dh = dw / ir; }
  }
  var dx0 = (fit === 'contain') ? (W - dw) / 2 : -(dw - W) * fx;
  var dy0 = (fit === 'contain') ? (H - dh) / 2 : -(dh - H) * fy;

  /* Safe pan limits strictly accounting for VFX/motion offset (inward rounded!) */
  var spareX = dw - W;
  var spareY = dh - H;
  var canPanX = spareX > (padX * 2 + 4);
  var canPanY = spareY > (padY * 2 + 4);
  var minPX = canPanX ? Math.ceil((W - dw - dx0 + padX) / S) : 0;
  var maxPX = canPanX ? Math.floor((-dx0 - padX) / S) : 0;
  var minPY = canPanY ? Math.ceil((H - dh - dy0 + padY) / S) : 0;
  var maxPY = canPanY ? Math.floor((-dy0 - padY) / S) : 0;
  if (minPX > maxPX) { minPX = 0; maxPX = 0; canPanX = false; }
  if (minPY > maxPY) { minPY = 0; maxPY = 0; canPanY = false; }

  return {
    cl: cl, cr: cr, ct: ct, cb: cb,
    dw: dw, dh: dh, dx0: dx0, dy0: dy0,
    canPanX: canPanX, canPanY: canPanY,
    minPX: minPX, maxPX: maxPX, minPY: minPY, maxPY: maxPY,
    W: W, H: H, S: S, effZ: effZ,
    mDX: mBG.dx || 0, mDY: mBG.dy || 0
  };
}

function _v76FaceToPan(face, b, flipX) {
  var u = clamp((face.fx - b.cl) / Math.max(0.05, 1 - b.cl - b.cr), 0, 1);
  var v = clamp((face.fy - b.ct) / Math.max(0.05, 1 - b.ct - b.cb), 0, 1);
  if (flipX) u = 1 - u;

  var px = 0, py = 0;
  if (b.canPanX) {
    var faceX0 = b.dx0 + b.mDX + u * b.dw;
    px = clamp((b.W * 0.5 - faceX0) / b.S, b.minPX, b.maxPX);
  }
  if (b.canPanY) {
    var faceY0 = b.dy0 + b.mDY + v * b.dh;
    py = clamp((b.H * 0.37 - faceY0) / b.S, b.minPY, b.maxPY);
  }
  return { px: Math.round(px), py: Math.round(py) };
}

function _v76SimplifyPoints(pts) {
  if (pts.length <= 2) return pts;
  var out = [pts[0]];
  for (var i = 1; i < pts.length - 1; i++) {
    var prev = out[out.length - 1];
    var cur = pts[i];
    var nxt = pts[i + 1];
    /* Always keep cut boundaries */
    if (cur.isCut || nxt.isCut) { out.push(cur); continue; }
    /* Keep if moved meaningfully from last kept point */
    if (Math.abs(cur.v - prev.v) >= 5) out.push(cur);
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function _v76WriteTrackKFs(bg, pxPts, pyPts) {
  /* Remove old panX/panY KFs while keeping zoom/opacity/color/blur/audio KFs intact */
  bg.kfs = (Array.isArray(bg.kfs) ? bg.kfs : []).filter(function (k) {
    return k.prop !== 'panX' && k.prop !== 'panY';
  });

  var isFlat = function (arr) {
    if (!arr.length) return true;
    var v0 = arr[0].v;
    return arr.every(function (p) { return Math.abs(p.v - v0) <= 4; });
  };

  if (isFlat(pxPts)) {
    bg.panX = Math.round(pxPts.length ? pxPts[0].v : 0);
  } else {
    var spx = _v76SimplifyPoints(pxPts);
    bg.panX = Math.round(spx[0].v);
    spx.forEach(function (pt) {
      bg.kfs.push({ t: +pt.t.toFixed(3), prop: 'panX', v: Math.round(pt.v), ease: 'lin' });
    });
  }

  if (isFlat(pyPts)) {
    bg.panY = Math.round(pyPts.length ? pyPts[0].v : 0);
  } else {
    var spy = _v76SimplifyPoints(pyPts);
    bg.panY = Math.round(spy[0].v);
    spy.forEach(function (pt) {
      bg.kfs.push({ t: +pt.t.toFixed(3), prop: 'panY', v: Math.round(pt.v), ease: 'lin' });
    });
  }

  bg.kfs.sort(function (a, b) { return a.t - b.t; });
}

async function _v76DetectFrame(el) {
  var full = await _v74GetFullDet();
  var hit = _v74RunDetOnEl(full, el, false);
  if (hit && hit.conf >= 0.30) return hit;
  var hitE = _v74RunDetOnEl(full, el, true);
  if (hitE && (!hit || hitE.conf > hit.conf)) hit = hitE;
  if (hit && hit.conf >= 0.30) return hit;
  try {
    var sd = await _v74GetShortDet();
    var hitS = _v74RunDetOnEl(sd, el, false) || _v74RunDetOnEl(sd, el, true);
    if (hitS && (!hit || hitS.conf > hit.conf)) hit = hitS;
  } catch (e) {}
  return hit;
}

async function _v76TrackOneShot(sh, onProgress) {
  var vr = sh && getActVar(sh), bg = vr && vr.bg;
  if (!bg || !bg.assetId) return { ok: false, reason: 'no_media' };
  if (bg.mode === 'card') return { ok: false, reason: 'card_mode' };
  var m = mediaPool[bg.assetId];
  var el = m ? (m.el || m.prevEl) : null;
  if (!el) return { ok: false, reason: 'no_media' };

  var dur = Math.max(0.1, sh.end - sh.start);

  /* Static image: single detection, strictly in-frame */
  if (m.kind !== 'video') {
    var bImg = _v76EvalFrameBounds(vr, bg, el, dur, dur * 0.5);
    var fImg = await _v76DetectFrame(el);
    bg.kfs = (Array.isArray(bg.kfs) ? bg.kfs : []).filter(function (k) { return k.prop !== 'panX' && k.prop !== 'panY'; });
    if (!fImg) {
      bg.panX = Math.round(clamp(bg.panX || 0, bImg.minPX, bImg.maxPX));
      bg.panY = Math.round(clamp(bg.panY || 0, bImg.minPY, bImg.maxPY));
      return { ok: false, reason: 'no_face', pts: 0, cuts: 0 };
    }
    var pImg = _v76FaceToPan(fImg, bImg, bg.flipX);
    bg.panX = pImg.px;
    bg.panY = pImg.py;
    return { ok: true, conf: fImg.conf, pts: 1, cuts: 0 };
  }

  /* Video: adaptive fluid sampling (~6 samples/sec, max 45 samples per shot) */
  var origVidT = el.currentTime || 0;
  var step = Math.max(0.14, dur / 44);
  if (dur <= 1.2) step = Math.max(0.10, dur / 8);
  var times = [];
  for (var lt = 0; lt < dur - 0.04; lt += step) times.push(+lt.toFixed(3));
  if (!times.length || times[times.length - 1] < dur - 0.05) times.push(+(Math.max(0, dur - 0.04)).toFixed(3));

  var DEAD_PX = 18;
  var MAX_SPD = 420; /* max px/sec smooth pan inside the same scene */
  var EMA = 0.48;
  var CUT_DIFF = 36; /* RGB frame diff threshold for hard camera cut */

  var pxPts = [], pyPts = [];
  var prevSig = null;
  var curPX = 0, curPY = 0;
  var hasLocked = false;
  var foundCnt = 0, cutCnt = 0, bestConf = 0;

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

    var b = _v76EvalFrameBounds(vr, bg, el, dur, tLoc);
    var face = await _v76DetectFrame(el);
    var dt = i > 0 ? Math.max(0.05, tLoc - times[i - 1]) : step;

    var tgtPX, tgtPY;
    if (face) {
      foundCnt++;
      if (face.conf > bestConf) bestConf = face.conf;
      var fp = _v76FaceToPan(face, b, bg.flipX);
      tgtPX = fp.px; tgtPY = fp.py;
    } else if (isCut) {
      /* Cut to a scene with no clear face: reset cleanly to safe center */
      tgtPX = Math.round(clamp(0, b.minPX, b.maxPX));
      tgtPY = Math.round(clamp(0, b.minPY, b.maxPY));
    } else if (hasLocked) {
      /* Hold previous locked position on brief blink / blur */
      tgtPX = Math.round(clamp(curPX, b.minPX, b.maxPX));
      tgtPY = Math.round(clamp(curPY, b.minPY, b.maxPY));
    } else {
      tgtPX = Math.round(clamp(bg.panX || 0, b.minPX, b.maxPX));
      tgtPY = Math.round(clamp(bg.panY || 0, b.minPY, b.maxPY));
    }

    if (i === 0) {
      curPX = tgtPX; curPY = tgtPY;
      if (face) hasLocked = true;
      pxPts.push({ t: tLoc, v: curPX, isCut: false });
      pyPts.push({ t: tLoc, v: curPY, isCut: false });
    } else if (isCut) {
      cutCnt++;
      /* Hold previous spot right before the cut, then INSTANT SNAP on the cut! */
      var preT = +(Math.max(times[i - 1] + 0.005, tLoc - 0.018)).toFixed(3);
      pxPts.push({ t: preT, v: Math.round(clamp(curPX, b.minPX, b.maxPX)), isCut: true });
      pyPts.push({ t: preT, v: Math.round(clamp(curPY, b.minPY, b.maxPY)), isCut: true });
      curPX = tgtPX; curPY = tgtPY;
      hasLocked = Boolean(face);
      pxPts.push({ t: tLoc, v: curPX, isCut: true });
      pyPts.push({ t: tLoc, v: curPY, isCut: true });
    } else {
      /* Same scene: dead-zone + EMA smoothing + speed cap for fluid glide */
      var dX = tgtPX - curPX, dY = tgtPY - curPY;
      var maxStep = MAX_SPD * dt;
      if (Math.abs(dX) > DEAD_PX) {
        var stepX = clamp(dX * EMA, -maxStep, maxStep);
        curPX = clamp(curPX + stepX, b.minPX, b.maxPX);
      } else {
        curPX = clamp(curPX, b.minPX, b.maxPX);
      }
      if (Math.abs(dY) > DEAD_PX) {
        var stepY = clamp(dY * EMA, -maxStep, maxStep);
        curPY = clamp(curPY + stepY, b.minPY, b.maxPY);
      } else {
        curPY = clamp(curPY, b.minPY, b.maxPY);
      }
      if (face) hasLocked = true;
      pxPts.push({ t: tLoc, v: Math.round(curPX), isCut: false });
      pyPts.push({ t: tLoc, v: Math.round(curPY), isCut: false });
    }
  }

  /* Restore video playhead position */
  await _v74SeekEl(el, clamp(origVidT, 0, Math.max(0, (m.dur || 1) - 0.05)));

  /* Final strict clamp & write clean keyframes */
  _v76WriteTrackKFs(bg, pxPts, pyPts);
  return { ok: foundCnt > 0, conf: bestConf, pts: foundCnt, total: times.length, cuts: cutCnt };
}
