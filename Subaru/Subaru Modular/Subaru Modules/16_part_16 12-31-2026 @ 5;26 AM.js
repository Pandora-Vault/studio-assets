function _v69EnsureUI() {
  var pp = $('playerPanel');
  if (pp && !$('overscanCv')) {
    var cv = document.createElement('canvas');
    cv.id = 'overscanCv';
    pp.insertBefore(cv, pp.firstChild);
  }
  var cb = $('cropToggleBtn');
  if (cb && !$('overscanBtn')) {
    cb.insertAdjacentHTML('afterend', '<button class="btn-xs" id="overscanBtn" title="Show outside-frame video at lower opacity (Shift+O). Right-click to change opacity.">Outside</button>');
    $('overscanBtn').onclick = function () { _v69ToggleOverscan(); };
    $('overscanBtn').oncontextmenu = function (e) {
      e.preventDefault();
      var idx = _v69Alphas.indexOf(ui.overscanAlpha);
      ui.overscanAlpha = _v69Alphas[(idx + 1) % _v69Alphas.length];
      if (!ui.overscan) ui.overscan = true;
      saveUI();
      _v69SyncBtn();
      _v69DrawOverscan(currentT);
      setStatus('Outside preview opacity: ' + Math.round(ui.overscanAlpha * 100) + '%');
    };
  }
  _v69SyncBtn();
}

function _v69SyncBtn() {
  var pp = $('playerPanel'), bt = $('overscanBtn');
  if (pp) pp.classList.toggle('overscan-on', Boolean(ui.overscan));
  if (bt) {
    bt.classList.toggle('btn-on', Boolean(ui.overscan));
    bt.textContent = ui.overscan ? ('Outside ' + Math.round((ui.overscanAlpha || 0.4) * 100) + '%') : 'Outside';
  }
}

function _v69ToggleOverscan(force) {
  ui.overscan = typeof force === 'boolean' ? force : !ui.overscan;
  saveUI();
  _v69SyncBtn();
  _v69DrawOverscan(currentT);
  setStatus(ui.overscan ? ('Outside preview ON (' + Math.round((ui.overscanAlpha || 0.4) * 100) + '%) - drag faded area to reframe') : 'Outside preview OFF');
}

function _v69CalcMediaBox(sh, vr, t) {
  var bg = vr && vr.bg ? vr.bg : mkBG();
  var asset = bg.assetId && mediaPool[bg.assetId];
  var el = asset ? (asset.prevEl || asset.el) : null;
  if (!el) return null;
  var fW = el.videoWidth || el.naturalWidth || 0;
  var fH = el.videoHeight || el.naturalHeight || 0;
  if (!fW || !fH) return null;

  var W = state.w, H = state.h, S = Math.min(W, H) / 1080;
  var dur = Math.max(0.1, sh.end - sh.start);
  var lt = clamp(t - sh.start, 0, dur), p = lt / dur;
  var mBG = (!bg.motion || bg.motion === 'none') ? { dx: 0, dy: 0, ds: 1, drot: 0 } : calcMotion(bg.motion, bg.mAmt, bg.mSpd, lt, S);
  var kPanX = evalKF(bg.panX || 0, bg.kfs, 'panX', lt);
  var kPanY = evalKF(bg.panY || 0, bg.kfs, 'panY', lt);
  var kZoom = evalKF(bg.zoom || 1, bg.kfs, 'zoom', lt);
  var zoom = kZoom * (1 + p * (bg.ken || 0)) * (bg.mode === 'bleed' ? mBG.ds : 1);
  var fx = (bg.fx !== undefined && bg.fx !== null ? bg.fx : 50) / 100;
  var fy = (bg.fy !== undefined && bg.fy !== null ? bg.fy : 45) / 100;
  var fit = bg.fit || 'cover';

  var cl = clamp((bg.cropL || 0) / 100, 0, 0.92);
  var cr = clamp((bg.cropR || 0) / 100, 0, Math.max(0, 0.96 - cl));
  var ct = clamp((bg.cropT || 0) / 100, 0, 0.92);
  var cb = clamp((bg.cropB || 0) / 100, 0, Math.max(0, 0.96 - ct));
  var sx = fW * cl, sy = fH * ct;
  var nw = Math.max(1, fW * (1 - cl - cr));
  var nh = Math.max(1, fH * (1 - ct - cb));
  var ir = nw / nh;

  var bw = W, bh = H, bx = kPanX * S + mBG.dx, by = kPanY * S + mBG.dy;
  var ox = 0, oy = 0, rot = mBG.drot;
  if (bg.mode === 'card') {
    var cw = W * ((bg.cardW || 88) / 100);
    var ch = bg.cardH ? H * (bg.cardH / 100) : Math.min(H * 0.56, cw * (nh / nw));
    bw = cw; bh = ch;
    ox = W / 2 + bx - cw / 2;
    oy = H * ((bg.cardY !== undefined && bg.cardY !== null ? bg.cardY : 37) / 100) + by - ch / 2;
    bx = 0; by = 0;
    rot = (bg.cardRot || 0) + mBG.drot;
  }

  var br = bw / bh, dw, dh;
  if (fit === 'contain') {
    if (ir > br) { dw = bw * zoom; dh = dw / ir; }
    else { dh = bh * zoom; dw = dh * ir; }
  } else {
    if (ir > br) { dh = bh * zoom; dw = dh * ir; }
    else { dw = bw * zoom; dh = dw / ir; }
  }
  var dx = (fit === 'contain') ? (bx + (bw - dw) / 2) : (bx - (dw - bw) * fx);
  var dy = (fit === 'contain') ? (by + (bh - dh) / 2) : (by - (dh - bh) * fy);
  /* flipX mirrored around box center in _v69DrawOverscan */

  return { el: el, sx: sx, sy: sy, sw: nw, sh: nh, dx: ox + dx, dy: oy + dy, dw: dw, dh: dh, flipX: Boolean(bg.flipX), rot: rot, bg: bg, shotId: sh.id };
}

function _v69DrawOverscan(t) {
  var cv = $('overscanCv'), pp = $('playerPanel'), wrap = $('stageWrap'), sb = $('stageBox');
  if (!cv || !pp || !wrap || !sb) return;
  if (!ui.overscan || _cropMode) {
    _v69Rect = null;
    if (cv.width && cv.height) cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
    return;
  }

  var pr = pp.getBoundingClientRect();
  var wr = wrap.getBoundingClientRect();
  var sr = sb.getBoundingClientRect();
  var w = Math.max(1, Math.round(wrap.clientWidth || wr.width));
  var h = Math.max(1, Math.round(wrap.clientHeight || wr.height));
  cv.style.left = Math.round(wr.left - pr.left) + 'px';
  cv.style.top = Math.round(wr.top - pr.top) + 'px';
  cv.style.width = w + 'px';
  cv.style.height = h + 'px';
  if (cv.width !== w) cv.width = w;
  if (cv.height !== h) cv.height = h;

  var g = cv.getContext('2d');
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#0d0d10';
  g.fillRect(0, 0, w, h);

  var scope = getScopeRange();
  var sh = scope.sh || strictShotAt(t);
  if (!sh || sh.disabled || isHidden('shot')) { _v69Rect = null; return; }
  var vr = getActVar(sh);
  var mb = _v69CalcMediaBox(sh, vr, t);
  if (!mb) { _v69Rect = null; return; }

  var scaleX = sr.width / Math.max(1, state.w);
  var scaleY = sr.height / Math.max(1, state.h);
  var ox = sr.left - wr.left;
  var oy = sr.top - wr.top;
  var gx = ox + mb.dx * scaleX;
  var gy = oy + mb.dy * scaleY;
  var gw = mb.dw * scaleX;
  var gh = mb.dh * scaleY;

  _v69Rect = { left: wr.left + gx, top: wr.top + gy, right: wr.left + gx + gw, bottom: wr.top + gy + gh, shotId: mb.shotId, scaleX: scaleX, scaleY: scaleY };

  g.save();
  g.globalAlpha = clamp(ui.overscanAlpha || 0.4, 0.1, 0.85);
  var cx = gx + gw / 2, cy = gy + gh / 2;
  g.translate(cx, cy);
  if (mb.rot) g.rotate(mb.rot * Math.PI / 180);
  if (mb.flipX) g.scale(-1, 1);
  try { g.drawImage(mb.el, mb.sx, mb.sy, mb.sw, mb.sh, -gw / 2, -gh / 2, gw, gh); } catch (e) {}
  g.restore();

  /* Subtle dashed edge showing total full image bounds */
  g.save();
  g.strokeStyle = 'rgba(255,255,255,.26)';
  g.lineWidth = 1;
  g.setLineDash([4, 4]);
  g.strokeRect(Math.round(gx) + 0.5, Math.round(gy) + 0.5, Math.round(gw), Math.round(gh));
  g.restore();
}

function _v69BindGhostDrag() {
  var wrap = $('stageWrap');
  if (!wrap || wrap._v69Bound) return;
  wrap._v69Bound = true;

  wrap.addEventListener('pointermove', function (e) {
    if (!ui.overscan || _v69Drag || !_v69Rect || _cropMode) { wrap.classList.remove('os-grab'); return; }
    var sb = $('stageBox');
    var inSB = sb && sb.contains(e.target);
    var inGhost = !inSB && e.clientX >= _v69Rect.left && e.clientX <= _v69Rect.right && e.clientY >= _v69Rect.top && e.clientY <= _v69Rect.bottom;
    wrap.classList.toggle('os-grab', inGhost);
  });

  wrap.addEventListener('pointerdown', function (e) {
    if (e.button !== 0 || _handMode || _cropMode || !ui.overscan || !_v69Rect) return;
    var sb = $('stageBox'), cs = $('capSelBox');
    if ((sb && sb.contains(e.target)) || (cs && cs.contains(e.target))) return;
    if (e.clientX < _v69Rect.left || e.clientX > _v69Rect.right || e.clientY < _v69Rect.top || e.clientY > _v69Rect.bottom) return;

    var sh = getShot(_v69Rect.shotId);
    var bg = sh && getActVar(sh) ? getActVar(sh).bg : null;
    if (!bg) return;

    e.preventDefault();
    e.stopPropagation();
    selectItem('shot', sh.id, sh.id, false);
    pushUndo('Pan Shot');
    var S = Math.min(state.w, state.h) / 1080;
    var scX = Math.max(0.05, _v69Rect.scaleX);
    var scY = Math.max(0.05, _v69Rect.scaleY);
    var x0 = e.clientX, y0 = e.clientY, px0 = bg.panX || 0, py0 = bg.panY || 0;
    _v69Drag = true;

    var mv = function (me) {
      var nx = clamp(Math.round(px0 + (me.clientX - x0) / (scX * S)), -2400, 2400);
      var ny = clamp(Math.round(py0 + (me.clientY - y0) / (scY * S)), -2400, 2400);
      if (!me.ctrlKey) {
        if (Math.abs(nx) < 14) nx = 0;
        if (Math.abs(ny) < 14) ny = 0;
      }
      bg.panX = nx;
      bg.panY = ny;
      reqRender(true);
    };
    var up = function () {
      _v69Drag = null;
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      scheduleSave();
      renderInsp();
      reqRender();
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  }, true);

  wrap.addEventListener('scroll', function () { _v69DrawOverscan(currentT); });
}

var _v69OrigRender = render;
render = function (t, allowSFX, exporting) {
  _v69OrigRender(t, allowSFX, exporting);
  if (!exporting) _v69DrawOverscan(t);
};

var _v69OrigApplyUI = applyUI;
applyUI = function () {
  _v69OrigApplyUI();
  _v69SyncBtn();
  _v69DrawOverscan(currentT);
};

window.addEventListener('resize', function () { _v69DrawOverscan(currentT); });
window.addEventListener('keydown', function (e) {
  var ty = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement && document.activeElement.tagName);
  if (!ty && !(e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'o') {
    e.preventDefault();
    e.stopImmediatePropagation();
    _v69ToggleOverscan();
  }
}, true);

_v69EnsureUI();
/* _v69BindGhostDrag unified in PT_V87 */
/* PT_V70_SV_BIG_TIMELINE */
var _sv2 = {
  checked: {},
  lastVidId: null,
  lastClickIdx: -1,
  zoom: 88,
  equalW: false,
  paintVal: null,
  painting: false,
  prevTimer: 0
};

function _sv2Tokens(name) {
  var stop = { mp4:1, mov:1, webm:1, m4v:1, mkv:1, avi:1, video:1, clip:1, final:1, edit:1, raw:1, hd:1, full:1, scene:1, cut:1, part:1, the:1, and:1, for:1, with:1 };
  var raw = String(name || '').toLowerCase().replace(/\.[a-z0-9]{2,4}$/, '').split(/[^a-z0-9]+/);
  return raw.filter(function (t) { return t.length >= 3 && !stop[t]; });
}

function _sv2SeekFrame(vid, tgt) {
  return new Promise(function (res) {
    var done = function () { clearTimeout(tm); vid.removeEventListener('seeked', done); res(); };
    var tm = setTimeout(done, 650);
    vid.addEventListener('seeked', done);
    try { vid.currentTime = tgt; } catch (e) { done(); }
  });
}

async function _sv2DetectSceneCuts(vid, rIn, rOut, wantCount, skipDark) {
  var vw = 64, vh = 36, c = document.createElement('canvas');
  c.width = vw; c.height = vh;
  var g = c.getContext('2d', { willReadFrequently: true });
  var span = Math.max(0.5, rOut - rIn);
  var samples = Math.min(90, Math.max(wantCount * 4, Math.round(span * 2)));
  var step = span / Math.max(1, samples);
  var prev = null, frames = [];
  for (var i = 0; i < samples; i++) {
    var t = clamp(rIn + i * step, 0, Math.max(0.01, (vid.duration || 1) - 0.08));
    await _sv2SeekFrame(vid, t);
    g.drawImage(vid, 0, 0, vw, vh);
    var d = g.getImageData(0, 0, vw, vh).data;
    var lum = 0, diff = 0, nPx = vw * vh;
    for (var p = 0; p < d.length; p += 4) {
      lum += (d[p] + d[p+1] + d[p+2]) / 3;
      if (prev) diff += Math.abs(d[p] - prev[p]) + Math.abs(d[p+1] - prev[p+1]) + Math.abs(d[p+2] - prev[p+2]);
    }
    var avgLum = lum / nPx;
    var avgDiff = prev ? (diff / (nPx * 3)) : 999;
    prev = new Uint8ClampedArray(d);
    if (skipDark && avgLum < 16) continue;
    frames.push({ t: t, diff: avgDiff });
  }
  if (!frames.length) return [];
  var minGap = span / Math.max(1.5, wantCount * 1.45);
  var peaks = frames.slice().sort(function (a, b) { return b.diff - a.diff; });
  var picked = [];
  for (var k = 0; k < peaks.length && picked.length < wantCount; k++) {
    var cand = peaks[k];
    if (picked.every(function (x) { return Math.abs(x - cand.t) >= minGap; })) picked.push(cand.t);
  }
  if (picked.length < wantCount) {
    for (var m = 0; m < wantCount && picked.length < wantCount; m++) {
      var wantT = rIn + (m / Math.max(1, wantCount - 1)) * Math.max(0, span - 0.1);
      var near = frames.reduce(function (best, f) { return Math.abs(f.t - wantT) < Math.abs(best.t - wantT) ? f : best; }, frames[0]);
      if (picked.every(function (x) { return Math.abs(x - near.t) > 0.08; })) picked.push(near.t);
    }
  }
  return picked.sort(function (a, b) { return a - b; });
}

function _sv2AutoSelect(mode, vidName) {
  var shots = state.shots || [];
  if (mode === 'clear') { _sv2.checked = {}; return; }
  if (mode === 'invert') {
    shots.forEach(function (s) { _sv2.checked[s.id] = !_sv2.checked[s.id]; });
    return;
  }
  _sv2.checked = {};
  if (!shots.length) return;
  if (mode === 'all') {
    shots.forEach(function (s) { _sv2.checked[s.id] = true; });
    return;
  }
  if (mode === 'empty') {
    shots.forEach(function (s) {
      var vr = getActVar(s);
      if (!vr || !vr.bg || !vr.bg.assetId) _sv2.checked[s.id] = true;
    });
    return;
  }
  if (mode === 'group') {
    var sh = getShot(activeShotId) || shots[0];
    var m = String(sh.name || '').match(/^(.+?)\s*#\d+/);
    if (m) {
      var pfx = m[1].trim().toLowerCase();
      shots.forEach(function (s) {
        var m2 = String(s.name || '').match(/^(.+?)\s*#\d+/);
        if (m2 && m2[1].trim().toLowerCase() === pfx) _sv2.checked[s.id] = true;
      });
      return;
    }
    var mSil = String(sh.name || '').match(/^\d+\s+([a-zA-Z]{2,})/);
    if (mSil) {
      var w = mSil[1].toLowerCase();
      shots.forEach(function (s) { if (String(s.name || '').toLowerCase().indexOf(w) >= 0) _sv2.checked[s.id] = true; });
      if (Object.keys(_sv2.checked).length > 1) return;
    }
    var idx = shots.indexOf(sh);
    shots.slice(idx, Math.min(shots.length, idx + 4)).forEach(function (s) { _sv2.checked[s.id] = true; });
    return;
  }
  /* match by video filename tokens */
  var toks = _sv2Tokens(vidName);
  if (toks.length) {
    shots.forEach(function (s) {
      var hay = (String(s.name || '') + ' ' + String(s.expectedFile || '') + ' ' + String(s.assetHint || '')).toLowerCase();
      if (toks.some(function (tk) { return hay.indexOf(tk) >= 0; })) _sv2.checked[s.id] = true;
    });
  }
  if (!Object.keys(_sv2.checked).length) {
    shots.forEach(function (s) { var vr = getActVar(s); if (!vr || !vr.bg || !vr.bg.assetId) _sv2.checked[s.id] = true; });
  }
}

function _sv2TrimMap(targets, vDur) {
  var mode = $('sv2SyncSel') ? $('sv2SyncSel').value : 'timeline';
  var rInRaw = Math.max(0, +($('sv2InInp') ? $('sv2InInp').value : 0) || 0);
  var rOutRaw = +($('sv2OutInp') ? $('sv2OutInp').value : 0) || 0;
  var rIn = rOutRaw > rInRaw ? clamp(rInRaw, 0, Math.max(0, vDur - 0.2)) : 0;
  var rOut = rOutRaw > rInRaw ? clamp(rOutRaw, rIn + 0.2, vDur) : vDur;
  var absBase = $('sv2BaseSel') && $('sv2BaseSel').value === 'abs';
  var t0 = targets.length ? targets[0].start : 0;
  var map = {};
  targets.forEach(function (sh, k) {
    var sDur = Math.max(0.2, sh.end - sh.start);
    if (mode === 'timeline') {
      var off = absBase ? sh.start : (sh.start - t0);
      map[sh.id] = clamp(rIn + off, 0, Math.max(0, vDur - Math.min(sDur, 0.25)));
    } else if (mode === 'spread') {
      var frac = targets.length === 1 ? 0.5 : k / Math.max(1, targets.length - 1);
      var maxT = Math.max(rIn, rOut - sDur);
      map[sh.id] = rIn + frac * Math.max(0, maxT - rIn);
    } else {
      map[sh.id] = -1;
    }
  });
  return map;
}

function _sv2PreviewAt(sec, labelTxt) {
  var pv = $('sv2PrevVid'), l1 = $('sv2PrevName'), l2 = $('sv2PrevTime'), ph = $('sv2VRPh');
  var vm = mediaPool[$('sv2VidSel') ? $('sv2VidSel').value : ''];
  if (!pv || !vm) return;
  var vDur = Math.max(0.5, vm.dur || 1);
  var t = clamp(sec, 0, Math.max(0, vDur - 0.05));
  if (l1 && labelTxt !== undefined) l1.textContent = labelTxt;
  if (l2) l2.textContent = 'trim ' + t.toFixed(2) + 's';
  if (ph) ph.style.left = ((t / vDur) * 100) + '%';
  if (pv.dataset.srcId !== vm.id) { pv.src = vm.url; pv.dataset.srcId = vm.id; }
  clearTimeout(_sv2.prevTimer);
  _sv2.prevTimer = setTimeout(function () {
    if (Math.abs((pv.currentTime || 0) - t) > 0.06) {
      try { pv.currentTime = t; } catch (e) {}
    }
  }, 40);
}

function _sv2UpdateVRangeBar() {
  var fill = $('sv2VRFill'); if (!fill) return;
  var vm = mediaPool[$('sv2VidSel') ? $('sv2VidSel').value : ''];
  var vDur = vm ? Math.max(0.5, vm.dur || 1) : 100;
  var rIn = clamp(+$('sv2InInp').value || 0, 0, vDur);
  var rOutRaw = +$('sv2OutInp').value || 0;
  var rOut = rOutRaw > rIn ? clamp(rOutRaw, rIn, vDur) : vDur;
  fill.style.left = ((rIn / vDur) * 100) + '%';
  fill.style.width = Math.max(1, ((rOut - rIn) / vDur) * 100) + '%';
}

function _sv2FitZoom() {
  var sc = $('sv2TLScroll'); if (!sc) return;
  var dur = Math.max(1, state.dur || 1);
  var w = Math.max(500, sc.clientWidth - 40);
  _sv2.zoom = Math.round(clamp(w / dur, 22, 220));
  var zr = $('sv2ZoomR'); if (zr) zr.value = _sv2.zoom;
  _sv2RenderTimeline();
}

function _sv2RenderTimeline() {
  var inner = $('sv2TLInner'), selPill = $('sv2StatsPill'), selCnt = $('sv2FootCnt');
  if (!inner) return;
  var vm = mediaPool[$('sv2VidSel') ? $('sv2VidSel').value : ''];
  var vDur = vm ? Math.max(0.5, vm.dur || 1) : 10;
  var shots = state.shots || [];
  var targets = shots.filter(function (s) { return Boolean(_sv2.checked[s.id]); });
  var tmap = _sv2TrimMap(targets, vDur);

  if (selCnt) {
    if (targets.length) {
      selCnt.textContent = targets.length + ' selected (' + targets[0].start.toFixed(1) + 's - ' + targets[targets.length - 1].end.toFixed(1) + 's)';
    } else {
      selCnt.textContent = '0 selected - click or drag across shots';
    }
  }
  if (selPill) {
    selPill.textContent = (vm ? (vm.dur.toFixed(1) + 's video | ') : '') + targets.length + '/' + shots.length + ' shots';
  }
  _sv2UpdateVRangeBar();

  var pxS = _sv2.zoom || 88;
  var totalDur = Math.max(state.dur || 1, shots.length ? shots[shots.length - 1].end : 1);
  var sc = $('sv2TLScroll');
  var minW = sc ? sc.clientWidth : 900;

  if (_sv2.equalW) {
    inner.style.width = Math.max(minW, shots.length * 138 + 24) + 'px';
    var eqHtml = '<div class="sv2-equal-grid">' + shots.map(function (sh, i) {
      var on = Boolean(_sv2.checked[sh.id]);
      var vr = getActVar(sh), m = vr && vr.bg && vr.bg.assetId ? mediaPool[vr.bg.assetId] : null;
      var bgH = m ? (m.kind === 'image' ? '<img class="sv2-sh-bg" src="' + m.url + '"/>' : '<video class="sv2-sh-bg" src="' + m.url + '#t=0.1" muted preload="metadata"></video>') : '';
      var tVal = tmap[sh.id];
      var trimB = on ? ('<span class="sv2-trim">' + (tVal === -1 ? 'scene' : ('-> ' + tVal.toFixed(2) + 's')) + '</span>') : '';
      var midTxt = !m ? '<span class="sv2-mid-tag">EMPTY</span>' : esc(m.name);
      return '<div class="sv2-shot ' + (on ? 'on ' : '') + (!m ? 'empty' : '') + '" data-sv2i="' + i + '" data-sv2id="' + sh.id + '" data-sv2t="' + (on && tVal >= 0 ? tVal : -1) + '">'
        + bgH
        + '<div class="sv2-sh-top"><span class="sv2-box-chk">' + (on ? '&#x2713;' : '') + '</span><span class="sv2-sh-name" title="' + esc(sh.name) + '">' + esc(sh.name) + '</span></div>'
        + '<div class="sv2-sh-mid">' + midTxt + '</div>'
        + '<div class="sv2-sh-bot"><span class="sv2-dur">' + sh.start.toFixed(1) + 's (' + (sh.end - sh.start).toFixed(1) + 's)</span>' + trimB + '</div>'
        + '</div>';
    }).join('') + '</div>';
    inner.innerHTML = '<div class="sv2-ruler"><div class="sv2-tk" style="left:8px">Equal-Width Shot View (toggle for real time scale)</div></div><div class="sv2-shot-lane" id="sv2ShotLane">' + eqHtml + '</div>';
  } else {
    var innerW = Math.max(minW, Math.round(totalDur * pxS + 80));
    inner.style.width = innerW + 'px';
    var step = pxS >= 140 ? 0.5 : pxS >= 68 ? 1 : pxS >= 30 ? 2 : 5;
    var ticks = '';
    for (var tx = 0; tx <= totalDur + 0.01; tx += step) {
      ticks += '<div class="sv2-tk" style="left:' + (tx * pxS) + 'px">' + (Number.isInteger(tx) ? tx : tx.toFixed(1)) + 's</div>';
    }
    var cuesHtml = (state.cues || []).map(function (c) {
      var cw = Math.max(16, (c.end - c.start) * pxS - 2);
      return '<div class="sv2-sub" style="left:' + (c.start * pxS) + 'px;width:' + cw + 'px" title="' + esc(c.text) + '">' + esc(c.text) + '</div>';
    }).join('');
    var shHtml = shots.map(function (sh, i) {
      var on = Boolean(_sv2.checked[sh.id]);
      var vr = getActVar(sh), m = vr && vr.bg && vr.bg.assetId ? mediaPool[vr.bg.assetId] : null;
      var bgH = m ? (m.kind === 'image' ? '<img class="sv2-sh-bg" src="' + m.url + '"/>' : '<video class="sv2-sh-bg" src="' + m.url + '#t=0.1" muted preload="metadata"></video>') : '';
      var w = Math.max(28, (sh.end - sh.start) * pxS - 3);
      var tVal = tmap[sh.id];
      var trimB = (on && w >= 66) ? ('<span class="sv2-trim">' + (tVal === -1 ? 'scene' : ('-> ' + tVal.toFixed(2) + 's')) + '</span>') : '';
      var midTxt = w >= 60 ? (!m ? '<span class="sv2-mid-tag">EMPTY</span>' : esc(m.name)) : '';
      return '<div class="sv2-shot ' + (on ? 'on ' : '') + (!m ? 'empty' : '') + '" style="left:' + (sh.start * pxS) + 'px;width:' + w + 'px" data-sv2i="' + i + '" data-sv2id="' + sh.id + '" data-sv2t="' + (on && tVal >= 0 ? tVal : -1) + '" title="' + esc(sh.name) + ' (' + sh.start.toFixed(2) + '-' + sh.end.toFixed(2) + 's)' + (on && tVal >= 0 ? ' -> trim ' + tVal.toFixed(2) + 's' : '') + '">'
        + bgH
        + '<div class="sv2-sh-top"><span class="sv2-box-chk">' + (on ? '&#x2713;' : '') + '</span><span class="sv2-sh-name">' + esc(sh.name) + '</span></div>'
        + '<div class="sv2-sh-mid">' + midTxt + '</div>'
        + '<div class="sv2-sh-bot"><span class="sv2-dur">' + (w >= 50 ? (sh.end - sh.start).toFixed(1) + 's' : '') + '</span>' + trimB + '</div>'
        + '</div>';
    }).join('');
    var phHtml = '<div class="sv2-ph" style="left:' + (currentT * pxS) + 'px" title="Current Studio playhead"></div>';
    inner.innerHTML = '<div class="sv2-ruler">' + ticks + '</div><div class="sv2-sub-lane">' + cuesHtml + '</div><div class="sv2-shot-lane" id="sv2ShotLane">' + shHtml + '</div>' + phHtml;
  }

  /* Bind click, Shift+click range, drag-paint select, and live hover preview */
  inner.querySelectorAll('.sv2-shot[data-sv2id]').forEach(function (el) {
    el.onpointerdown = function (e) {
      if (e.button !== 0) return;
      e.preventDefault();
      var sid = el.dataset.sv2id;
      var idx = +el.dataset.sv2i;
      if (e.shiftKey && _sv2.lastClickIdx >= 0) {
        var a = Math.min(_sv2.lastClickIdx, idx), b = Math.max(_sv2.lastClickIdx, idx);
        var val = !_sv2.checked[sid];
        for (var k = a; k <= b; k++) {
          if (state.shots[k]) _sv2.checked[state.shots[k].id] = val;
        }
        _sv2.lastClickIdx = idx;
        _sv2RenderTimeline();
        return;
      }
      _sv2.lastClickIdx = idx;
      _sv2.paintVal = !_sv2.checked[sid];
      _sv2.painting = true;
      _sv2.checked[sid] = _sv2.paintVal;
      el.classList.toggle('on', _sv2.paintVal);
      var ck = el.querySelector('.sv2-box-chk');
      if (ck) ck.innerHTML = _sv2.paintVal ? '&#x2713;' : '';
      var up = function () {
        _sv2.painting = false;
        window.removeEventListener('pointerup', up);
        _sv2RenderTimeline();
      };
      window.addEventListener('pointerup', up);
    };
    el.onpointerenter = function () {
      if (_sv2.painting) {
        var sid = el.dataset.sv2id;
        _sv2.checked[sid] = _sv2.paintVal;
        el.classList.toggle('on', _sv2.paintVal);
        var ck = el.querySelector('.sv2-box-chk');
        if (ck) ck.innerHTML = _sv2.paintVal ? '&#x2713;' : '';
      }
      var tv = parseFloat(el.dataset.sv2t);
      if (!isNaN(tv) && tv >= 0) {
        var sh = state.shots[+el.dataset.sv2i];
        _sv2PreviewAt(tv, sh ? sh.name : '');
      }
    };
  });
}

function _sv2RefreshVidSel(preferId) {
  var vids = Object.values(mediaPool).filter(function (x) { return x.kind === 'video'; });
  var vs = $('sv2VidSel'); if (!vs) return;
  vs.innerHTML = vids.length
    ? vids.map(function (v) { return '<option value="' + v.id + '">' + esc(v.name) + ' (' + (v.dur || 0).toFixed(1) + 's)</option>'; }).join('')
    : '<option value="">-- Upload or Drop a Video --</option>';
  if (preferId && mediaPool[preferId]) vs.value = preferId;
  else if (_sv2.lastVidId && mediaPool[_sv2.lastVidId]) vs.value = _sv2.lastVidId;
  var vm = mediaPool[vs.value];
  var pv = $('sv2PrevVid');
  if (pv && vm && pv.dataset.srcId !== vm.id) { pv.src = vm.url; pv.dataset.srcId = vm.id; }
  if (vm) _sv2PreviewAt(+$('sv2InInp').value || 0, vm.name.slice(0, 26));
}

async function _sv2IngestVideo(file) {
  $('sv2Status').textContent = 'Loading ' + file.name + '...';
  var before = new Set(Object.keys(mediaPool));
  await addFiles([file]);
  var nid = Object.keys(mediaPool).find(function (k) { return !before.has(k) && mediaPool[k].kind === 'video'; });
  if (!nid) { $('sv2Status').textContent = 'That file is not a supported video.'; return; }
  _sv2.lastVidId = nid;
  _sv2RefreshVidSel(nid);
  _sv2AutoSelect('match', mediaPool[nid].name);
  _sv2RenderTimeline();
  $('sv2Status').textContent = 'Loaded ' + file.name + ' (' + (mediaPool[nid].dur || 0).toFixed(1) + 's) - matched shots lit up in teal!';
}

function _sv2EnsureModal() {
  var oldOld = $('svModal'); if (oldOld) oldOld.remove();
  var m = $('sv2Modal'); if (m) return m;
  m = document.createElement('div');
  m.id = 'sv2Modal';
  m.className = 'modal';
  m.innerHTML =
    '<div class="mbox sv2-box">' +
      '<div class="sv2-hdr">' +
        '<h3>Smart Video -&gt; Track Spots <span class="sv2-pill" id="sv2StatsPill">0 shots</span></h3>' +
        '<button class="btn-xs" onclick="$(\'sv2Modal\').classList.remove(\'on\')">&times;</button>' +
      '</div>' +
      '<div class="sv2-top">' +
        '<div class="sv2-ctrl">' +
          '<div class="sv2-drop" id="sv2Drop"><span><b>Drop Video Here</b> (.mp4 / .mov / .webm) or click to browse</span><button type="button" class="btn-xs btn-acc" id="sv2UpBtn">+ Upload Video</button></div>' +
          '<div class="row" style="gap:6px"><select id="sv2VidSel" style="flex:1"></select><button type="button" class="btn-xs" id="sv2BatchBtn" title="Match all uploaded Media Pool files to shots by filename">Batch Auto-Match</button></div>' +
          '<div class="g3" style="gap:7px">' +
            '<label>Sync Mode<select id="sv2SyncSel"><option value="timeline">Exact Timeline Time</option><option value="scenes">Auto Scene Cuts</option><option value="spread">Even Spread</option></select></label>' +
            '<label>Fill Output<select id="sv2FillSel"><option value="moving">Moving Video (trim)</option><option value="stills">Still Frames (JPG)</option><option value="hybrid">Hybrid (Alt Mov/Still)</option></select></label>' +
            '<label>Time Base<select id="sv2BaseSel"><option value="rel">Relative to 1st selected</option><option value="abs">Absolute (trim = start)</option></select></label>' +
          '</div>' +
          '<div class="g3" style="gap:7px;align-items:end">' +
            '<label>Range Start (s)<input id="sv2InInp" type="number" min="0" step="0.5" value="0"/></label>' +
            '<label>Range End (0 = full)<input id="sv2OutInp" type="number" min="0" step="0.5" value="0"/></label>' +
            '<button type="button" class="btn-xs" style="height:26px" id="sv2FullRngBtn">Use Full Video</button>' +
          '</div>' +
          '<div class="sv2-chkrow">' +
            '<label class="sv2-chk"><input id="sv2MuteChk" type="checkbox" checked/> Mute clip audio</label>' +
            '<label class="sv2-chk"><input id="sv2DarkChk" type="checkbox" checked/> Skip dark frames</label>' +
            '<label class="sv2-chk"><input id="sv2AbcChk" type="checkbox" checked/> Apply to A/B/C</label>' +
          '</div>' +
        '</div>' +
        '<div class="sv2-prev-card">' +
          '<div class="sv2-prev-box"><video id="sv2PrevVid" muted playsinline preload="auto"></video><div class="sv2-prev-lbl"><span id="sv2PrevName">Preview</span><span class="acc" id="sv2PrevTime">0.00s</span></div></div>' +
          '<div class="sv2-vrange" id="sv2VRange" title="Click or drag to scrub video & set Range Start (Shift+drag for End)"><div class="sv2-vrange-fill" id="sv2VRFill"></div><div class="sv2-vrange-ph" id="sv2VRPh"></div></div>' +
          '<div class="lr" style="font-size:.66rem;color:#8e95a8"><span>Hover shot below to preview</span><span>Scrub clip above</span></div>' +
        '</div>' +
      '</div>' +
      '<div class="sv2-tl-bar">' +
        '<div class="row" style="gap:4px;flex-wrap:wrap">' +
          '<button type="button" class="btn-xs btn-gold" data-sv2pick="match">Auto-Match Name</button>' +
          '<button type="button" class="btn-xs" data-sv2pick="group">Active Group</button>' +
          '<button type="button" class="btn-xs" data-sv2pick="empty">All Empty</button>' +
          '<button type="button" class="btn-xs" data-sv2pick="all">All</button>' +
          '<button type="button" class="btn-xs" data-sv2pick="invert">Invert</button>' +
          '<button type="button" class="btn-xs btn-red" data-sv2pick="clear">Clear</button>' +
          '<span class="mut" style="font-size:.68rem;margin-left:6px">Drag across shots to paint selection &middot; Shift+click range</span>' +
        '</div>' +
        '<div class="row" style="gap:5px">' +
          '<button type="button" class="btn-xs" id="sv2EqBtn" title="Toggle equal-width shot cards vs real time scale">Even Width</button>' +
          '<input type="range" id="sv2ZoomR" min="22" max="240" value="88" style="width:90px" title="Timeline zoom"/>' +
          '<button type="button" class="btn-xs" id="sv2FitBtn">Fit</button>' +
        '</div>' +
      '</div>' +
      '<div class="sv2-tl-wrap"><div class="sv2-tl-scroll" id="sv2TLScroll"><div class="sv2-tl-inner" id="sv2TLInner"></div></div></div>' +
      '<div class="sv2-ftr">' +
        '<div class="row" style="gap:10px;min-width:0;flex:1"><b style="font-size:.78rem;color:#00cae0;white-space:nowrap" id="sv2FootCnt">0 selected</b><span class="note" id="sv2Status" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span></div>' +
        '<div class="row" style="gap:6px"><button type="button" class="btn-xs" onclick="$(\'sv2Modal\').classList.remove(\'on\')">Cancel</button><button type="button" class="btn-acc" id="sv2ApplyBtn" style="padding:7px 16px;font-size:.82rem">Lock Video Into Spots</button></div>' +
      '</div>' +
    '</div>';
  document.body.appendChild(m);

  var pickFile = function () {
    var inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'video/*,.mp4,.webm,.mov,.m4v,.mkv';
    inp.onchange = async function () {
      var f = inp.files && inp.files[0]; if (f) await _sv2IngestVideo(f);
    };
    inp.click();
  };
  $('sv2UpBtn').onclick = function (e) { e.stopPropagation(); pickFile(); };
  $('sv2Drop').onclick = pickFile;
  $('sv2Drop').ondragover = function (e) { e.preventDefault(); this.classList.add('drag'); };
  $('sv2Drop').ondragleave = function () { this.classList.remove('drag'); };
  $('sv2Drop').ondrop = async function (e) {
    e.preventDefault(); e.stopPropagation(); this.classList.remove('drag');
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) await _sv2IngestVideo(f);
  };
  $('sv2BatchBtn').onclick = function () {
    var n = autoMatch(false), n2 = 0;
    state.shots.forEach(function (s) {
      var vr = getActVar(s);
      if (vr && !vr.bg.assetId && typeof fuzzyMatchMediaForShot === 'function') {
        var fm = fuzzyMatchMediaForShot(s);
        if (fm) { assignShotMedia(s.id, fm.id); n2++; }
      }
    });
    _sv2RenderTimeline();
    $('sv2Status').textContent = 'Batch matched ' + (n + n2) + ' shot(s) from Media Pool!';
  };
  $('sv2VidSel').onchange = function () {
    _sv2.lastVidId = this.value;
    var vm = mediaPool[this.value];
    _sv2RefreshVidSel(this.value);
    if (vm) _sv2AutoSelect('match', vm.name);
    _sv2RenderTimeline();
  };
  ['sv2SyncSel', 'sv2BaseSel', 'sv2InInp', 'sv2OutInp'].forEach(function (id) {
    $(id).onchange = _sv2RenderTimeline;
  });
  $('sv2FullRngBtn').onclick = function () {
    $('sv2InInp').value = '0'; $('sv2OutInp').value = '0';
    _sv2RenderTimeline();
  };
  $('sv2ZoomR').oninput = function () {
    _sv2.equalW = false;
    $('sv2EqBtn').classList.remove('btn-on');
    _sv2.zoom = +this.value;
    _sv2RenderTimeline();
  };
  $('sv2FitBtn').onclick = function () {
    _sv2.equalW = false;
    $('sv2EqBtn').classList.remove('btn-on');
    _sv2FitZoom();
  };
  $('sv2EqBtn').onclick = function () {
    _sv2.equalW = !_sv2.equalW;
    this.classList.toggle('btn-on', _sv2.equalW);
    _sv2RenderTimeline();
  };
  m.querySelectorAll('[data-sv2pick]').forEach(function (b) {
    b.onclick = function () {
      var vm = mediaPool[$('sv2VidSel').value];
      _sv2AutoSelect(b.dataset.sv2pick, vm ? vm.name : '');
      _sv2RenderTimeline();
    };
  });
  /* Interactive video range scrubber */
  $('sv2VRange').onpointerdown = function (e) {
    var vm = mediaPool[$('sv2VidSel').value]; if (!vm) return;
    var r = this.getBoundingClientRect(), vDur = Math.max(0.5, vm.dur || 1);
    var apply = function (me) {
      var u = clamp((me.clientX - r.left) / Math.max(1, r.width), 0, 1);
      var sec = +(u * vDur).toFixed(2);
      if (me.shiftKey) $('sv2OutInp').value = String(sec);
      else _sv2PreviewAt(sec, 'Scrub');
    };
    apply(e);
    var mv = function (me) { apply(me); };
    var up = function () { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); _sv2UpdateVRangeBar(); };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  };
  $('sv2ApplyBtn').onclick = _sv2RunSync;
  return m;
}

async function _sv2RunSync() {
  var vidId = $('sv2VidSel').value;
  var vm = vidId && mediaPool[vidId];
  if (!vm || vm.kind !== 'video') { $('sv2Status').textContent = 'Upload or pick a video first.'; return; }
  var targets = (state.shots || []).filter(function (s) { return Boolean(_sv2.checked[s.id]); });
  if (!targets.length) { $('sv2Status').textContent = 'Click or drag across at least 1 shot first.'; return; }

  var syncMode = $('sv2SyncSel').value;
  var fillMode = $('sv2FillSel').value;
  var muteVid = $('sv2MuteChk').checked;
  var skipDark = $('sv2DarkChk').checked;
  var applyABC = $('sv2AbcChk').checked;
  var vDur = Math.max(0.5, vm.dur || 1);
  var rInRaw = Math.max(0, +$('sv2InInp').value || 0);
  var rOutRaw = +$('sv2OutInp').value || 0;
  var rIn = rOutRaw > rInRaw ? clamp(rInRaw, 0, vDur - 0.2) : 0;
  var rOut = rOutRaw > rInRaw ? clamp(rOutRaw, rIn + 0.2, vDur) : vDur;

  $('sv2ApplyBtn').disabled = true;
  pushUndo('Smart Video Sync');

  var pv = null;
  if (syncMode === 'scenes' || fillMode === 'stills' || fillMode === 'hybrid') {
    pv = document.createElement('video');
    pv.src = vm.url; pv.muted = true; pv.playsInline = true; pv.preload = 'auto';
    await new Promise(function (ok) { var tm = setTimeout(ok, 3000); pv.onloadedmetadata = pv.onerror = function () { clearTimeout(tm); ok(); }; });
  }

  var trimMap = _sv2TrimMap(targets, vDur);
  var sceneTimes = [];
  if (syncMode === 'scenes' && pv) {
    $('sv2Status').textContent = 'Scanning video for real scene cuts...';
    sceneTimes = await _sv2DetectSceneCuts(pv, rIn, rOut, targets.length, skipDark);
  }

  for (var k = 0; k < targets.length; k++) {
    var sh = targets[k];
    var tPos = (syncMode === 'scenes' && sceneTimes[k] !== undefined) ? sceneTimes[k] : Math.max(0, trimMap[sh.id] || 0);
    var useStill = fillMode === 'stills' || (fillMode === 'hybrid' && k % 2 === 1);
    $('sv2Status').textContent = 'Locking shot ' + (k + 1) + '/' + targets.length + ': ' + sh.name + '...';

    var assignId = vm.id;
    if (useStill && pv) {
      var fn = vm.name.replace(/\.[^.]+$/, '').slice(0, 18) + '_' + (k + 1) + '.jpg';
      var fid = await _asCaptureShotFrame(pv, tPos, fn, skipDark);
      if (fid) assignId = fid;
    }

    var vars = applyABC ? Object.values(sh.variants) : [getActVar(sh)];
    vars.forEach(function (v) {
      v.bg.assetId = assignId;
      v.bg.trim = useStill ? 0 : +clamp(tPos, 0, Math.max(0, vDur - 0.1)).toFixed(2);
      if (muteVid && !useStill) v.bg.vol = 0;
    });
  }
  if (pv) { pv.removeAttribute('src'); pv.load(); }

  $('sv2ApplyBtn').disabled = false;
  $('sv2Modal').classList.remove('on');
  scheduleSave(); renderLib(); renderTimeline(); renderInsp(); reqRender();
  setStatus('Locked "' + vm.name + '" into ' + targets.length + ' shot(s)!');
}

function openSmartVideoModalV2() {
  _sv2EnsureModal();
  _sv2RefreshVidSel(null);
  var vm = mediaPool[$('sv2VidSel').value];
  if (vm && !Object.keys(_sv2.checked).length) _sv2AutoSelect('match', vm.name);
  else if (!vm) _sv2AutoSelect('empty', '');
  $('sv2AbcChk').checked = Boolean(state.syncMediaABC);
  $('sv2Modal').classList.add('on');
  $('sv2Status').textContent = vm ? ('Ready: ' + vm.name + ' - drag across shots to select, hover to preview.') : 'Drop or upload a video to begin.';
  setTimeout(function () { _sv2FitZoom(); }, 20);
}

openSmartVideoModal = openSmartVideoModalV2;
openAutoSliceModal = openSmartVideoModalV2;
if ($('sliceBtn')) $('sliceBtn').onclick = openSmartVideoModalV2;
if ($('tbSmartVidBtn')) $('tbSmartVidBtn').onclick = openSmartVideoModalV2;

var _v70OrigTLTools = renderTLTools;
renderTLTools = function () {
  _v70OrigTLTools();
  var hBtn = $('tbAddHtml');
  if (hBtn && !$('tbSmartVidBtn')) {
    hBtn.insertAdjacentHTML('afterend', '<button class="btn-xs btn-gold" id="tbSmartVidBtn" title="Upload one video and auto-lock it into matching track spots">Video-&gt;Shots</button>');
  }
  if ($('tbSmartVidBtn')) $('tbSmartVidBtn').onclick = openSmartVideoModalV2;
};
/* PT_V71_TIMELINE_SCROLL_AND_SPACE */
var _v71SyncLock = false;

function _v71EnsureTopScroll() {
  var tlPanel = $('tlPanel'), tlBody = $('tlBody'), tlScroll = $('tlScroll');
  if (!tlPanel || !tlBody || !tlScroll) return;
  if (!$('tlTopScrollWrap')) {
    var wrap = document.createElement('div');
    wrap.id = 'tlTopScrollWrap';
    wrap.innerHTML =
      '<div id="tlTopSpacer">' +
        '<button type="button" id="tlPanLBtn" title="Scroll timeline left">&#x25C0;</button>' +
        '<span>SCROLL</span>' +
        '<button type="button" id="tlPanRBtn" title="Scroll timeline right">&#x25B6;</button>' +
      '</div>' +
      '<div id="tlTopScroll"><div id="tlTopScrollInner" style="height:1px"></div></div>';
    tlPanel.insertBefore(wrap, tlBody);

    var topSc = $('tlTopScroll');
    topSc.addEventListener('scroll', function () {
      if (_v71SyncLock) return;
      _v71SyncLock = true;
      tlScroll.scrollLeft = topSc.scrollLeft;
      _v71SyncLock = false;
    });
    tlScroll.addEventListener('scroll', function () {
      if (_v71SyncLock) return;
      _v71SyncLock = true;
      topSc.scrollLeft = tlScroll.scrollLeft;
      _v71SyncLock = false;
    });
    $('tlPanLBtn').onclick = function () { tlScroll.scrollLeft = Math.max(0, tlScroll.scrollLeft - Math.max(220, tlScroll.clientWidth * 0.45)); };
    $('tlPanRBtn').onclick = function () { tlScroll.scrollLeft = tlScroll.scrollLeft + Math.max(220, tlScroll.clientWidth * 0.45); };
  }
  _v71SyncTopScroll();
}

function _v71SyncTopScroll() {
  var topSc = $('tlTopScroll'), topIn = $('tlTopScrollInner'), sp = $('tlTopSpacer');
  var tlScroll = $('tlScroll'), tlInner = $('tlInner'), heads = $('tlHeads');
  if (!topSc || !topIn || !tlScroll || !tlInner) return;
  if (sp && heads && heads.offsetWidth > 60) {
    sp.style.width = Math.round(heads.getBoundingClientRect().width) + 'px';
  }
  topIn.style.width = Math.max(tlScroll.scrollWidth, tlInner.scrollWidth, tlScroll.clientWidth) + 'px';
  if (!_v71SyncLock) {
    _v71SyncLock = true;
    topSc.scrollLeft = tlScroll.scrollLeft;
    _v71SyncLock = false;
  }
}

var _v71OrigRenderTL = renderTimeline;
renderTimeline = function () {
  _v71OrigRenderTL();
  _v71EnsureTopScroll();
};
window.addEventListener('resize', _v71SyncTopScroll);

/* Upgrade Video -> Shots modal: spacious zoom, pinned top scrollbar, wheel pan */
function _v71ComfortZoom() {
  var shots = state.shots || [];
  if (!shots.length) return 150;
  var durs = shots.map(function (s) { return Math.max(0.25, s.end - s.start); }).sort(function (a, b) { return a - b; });
  var med = durs[Math.floor(durs.length * 0.4)] || 1.0;
  var need = Math.round(132 / Math.max(0.35, med));
  return clamp(Math.max(145, need), 145, 290);
}

function _v71EnsureSv2TopScroll() {
  var sc = $('sv2TLScroll'), wrap = sc ? sc.parentNode : null;
  if (!sc || !wrap) return;
  wrap.id = 'sv2TLWrap';
  if (!$('sv2TopScroll')) {
    var ts = document.createElement('div');
    ts.id = 'sv2TopScroll';
    ts.innerHTML = '<div id="sv2TopScrollInner" style="height:1px"></div>';
    wrap.insertBefore(ts, sc);
    var lk = false;
    ts.addEventListener('scroll', function () {
      if (lk) return; lk = true; sc.scrollLeft = ts.scrollLeft; lk = false;
    });
    sc.addEventListener('scroll', function () {
      if (lk) return; lk = true; ts.scrollLeft = sc.scrollLeft; lk = false;
    });
    sc.addEventListener('wheel', function (e) {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        _sv2.equalW = false;
        var eb = $('sv2EqBtn'); if (eb) eb.classList.remove('btn-on');
        _sv2.zoom = Math.round(clamp((_sv2.zoom || 150) * (e.deltaY < 0 ? 1.18 : 1 / 1.18), 60, 420));
        var zr = $('sv2ZoomR'); if (zr) zr.value = _sv2.zoom;
        _sv2RenderTimeline();
        return;
      }
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        sc.scrollLeft += e.deltaY * 1.15;
      }
    }, { passive: false });
  }
  _v71SyncSv2TopScroll();
}

function _v71SyncSv2TopScroll() {
  var ts = $('sv2TopScroll'), ti = $('sv2TopScrollInner'), sc = $('sv2TLScroll'), inn = $('sv2TLInner');
  if (!ts || !ti || !sc || !inn) return;
  ti.style.width = Math.max(sc.scrollWidth, inn.scrollWidth, sc.clientWidth) + 'px';
  ts.scrollLeft = sc.scrollLeft;
}

if (typeof _sv2EnsureModal === 'function') {
  var _v71OrigSv2Ensure = _sv2EnsureModal;
  _sv2EnsureModal = function () {
    var m = _v71OrigSv2Ensure();
    var zr = $('sv2ZoomR');
    if (zr) { zr.min = '60'; zr.max = '420'; }
    _v71EnsureSv2TopScroll();
    return m;
  };
}

if (typeof _sv2RenderTimeline === 'function') {
  var _v71OrigSv2Render = _sv2RenderTimeline;
  _sv2RenderTimeline = function () {
    _v71OrigSv2Render();
    var inn = $('sv2TLInner');
    if (inn && !_sv2.equalW) {
      var pxS = _sv2.zoom || 155;
      var shots = state.shots || [];
      inn.querySelectorAll('.sv2-shot[data-sv2i]').forEach(function (el) {
        var sh = shots[+el.dataset.sv2i];
        if (!sh) return;
        var w = Math.max(38, (sh.end - sh.start) * pxS - 6);
        el.style.left = (sh.start * pxS) + 'px';
        el.style.width = w + 'px';
      });
    }
    _v71EnsureSv2TopScroll();
  };
}

if (typeof openSmartVideoModalV2 === 'function') {
  openSmartVideoModalV2 = function () {
    _sv2EnsureModal();
    _sv2RefreshVidSel(null);
    var vm = mediaPool[$('sv2VidSel').value];
    if (vm && !Object.keys(_sv2.checked).length) _sv2AutoSelect('match', vm.name);
    else if (!vm) _sv2AutoSelect('empty', '');
    $('sv2AbcChk').checked = Boolean(state.syncMediaABC);
    _sv2.equalW = false;
    var eb = $('sv2EqBtn'); if (eb) eb.classList.remove('btn-on');
    _sv2.zoom = _v71ComfortZoom();
    var zr = $('sv2ZoomR'); if (zr) zr.value = _sv2.zoom;
    $('sv2Modal').classList.add('on');
    $('sv2Status').textContent = vm
      ? ('Ready: ' + vm.name + ' - scroll wheel slides left/right, drag shots to select, Ctrl+Wheel zooms.')
      : 'Drop or upload a video to begin.';
    _sv2RenderTimeline();
    setTimeout(function () {
      _v71SyncSv2TopScroll();
      var sc = $('sv2TLScroll');
      if (!sc) return;
      var firstOn = (state.shots || []).find(function (s) { return Boolean(_sv2.checked[s.id]); });
      var goT = firstOn ? firstOn.start : currentT;
      sc.scrollLeft = Math.max(0, goT * (_sv2.zoom || 155) - sc.clientWidth * 0.18);
      _v71SyncSv2TopScroll();
    }, 30);
  };
  openSmartVideoModal = openSmartVideoModalV2;
  openAutoSliceModal = openSmartVideoModalV2;
  if ($('sliceBtn')) $('sliceBtn').onclick = openSmartVideoModalV2;
  if ($('tbSmartVidBtn')) $('tbSmartVidBtn').onclick = openSmartVideoModalV2;
}

_v71EnsureTopScroll();
/* PT_V72_FIX_DRAG_ZOOM_AND_AUTOFACE */
function _v72SnapKFs(bg, prop) {
  var out = [];
  if (Array.isArray(bg.kfs)) {
    bg.kfs.forEach(function (k, i) { if (k.prop === prop) out.push({ i: i, v: +k.v || 0 }); });
  }
  return out;
}

function _v72ApplyKFsDelta(bg, snap, delta, mn, mx) {
  if (!snap || !snap.length || !Array.isArray(bg.kfs)) return;
  snap.forEach(function (s) {
    if (bg.kfs[s.i]) bg.kfs[s.i].v = +clamp(s.v + delta, mn, mx).toFixed(1);
  });
}

function _v72ShiftProp(bg, prop, newVal, isMul) {
  if (!bg) return;
  var oldVal = (prop === 'zoom') ? (+bg.zoom || 1) : (+bg[prop] || 0);
  bg[prop] = newVal;
  if (!Array.isArray(bg.kfs) || !bg.kfs.length) return;
  if (isMul) {
    var ratio = oldVal > 0.001 ? (newVal / oldVal) : 1;
    bg.kfs.forEach(function (k) {
      if (k.prop === prop) k.v = +clamp((+k.v || 1) * ratio, 0.2, 6).toFixed(3);
    });
  } else {
    var delta = newVal - oldVal;
    if (Math.abs(delta) < 0.01) return;
    bg.kfs.forEach(function (k) {
      if (k.prop === prop) k.v = +clamp((+k.v || 0) + delta, -2400, 2400).toFixed(1);
    });
  }
}

/* Fix getShotDisplayRect to respect keyframes & crop so white box never drifts */
getShotDisplayRect = function (sh) {
  var vr = getActVar(sh), bg = vr && vr.bg;
  if (!bg) return { x: 0, y: 0, w: state.w, h: state.h, rot: 0 };
  if (bg.mode === 'card') {
    var h = hitBoxes.find(function (q) { return q.kind === 'shot' && q.id === sh.id; });
    if (h) return { x: h.x, y: h.y, w: h.w, h: h.h, rot: bg.cardRot || 0 };
  }
  /* For full-bleed shots, keep the selection box cleanly on the export frame */
  return { x: 0, y: 0, w: state.w, h: state.h, rot: 0 };
};

/* Fix dragging & zooming shots that already have panX/panY/zoom keyframes */
var _v72OrigPD = canvas.onpointerdown;
var _v72OrigPM = canvas.onpointermove;
var _v72OrigPU = canvas.onpointerup;

canvas.onpointerdown = function (e) {
  _v72OrigPD.call(this, e);
  if (dragCanvas && dragCanvas.kind === 'shot') {
    var sh = getShot(dragCanvas.id);
    var bg = sh && getActVar(sh) ? getActVar(sh).bg : null;
    if (bg) {
      dragCanvas.kfsX = _v72SnapKFs(bg, 'panX');
      dragCanvas.kfsY = _v72SnapKFs(bg, 'panY');
      dragCanvas.dx0 = 0; dragCanvas.dy0 = 0;
    }
  }
};

canvas.onpointermove = function (e) {
  if (dragCanvas && dragCanvas.kind === 'shot') {
    var p = cXY(e);
    var S = Math.min(state.w, state.h) / 1080;
    var sh = getShot(dragCanvas.id);
    var bg = sh && getActVar(sh) ? getActVar(sh).bg : null;
    if (bg) {
      dragCanvas.snapX = false; dragCanvas.snapY = false;
      var rawX = clamp(Math.round(dragCanvas.px0 + (p.x - dragCanvas.x0) / S), -2400, 2400);
      var rawY = clamp(Math.round(dragCanvas.py0 + (p.y - dragCanvas.y0) / S), -2400, 2400);
      if (!inspectCtrlHold) {
        if (Math.abs(rawX) < 14) { rawX = 0; dragCanvas.snapX = true; }
        if (Math.abs(rawY) < 14) { rawY = 0; dragCanvas.snapY = true; }
      }
      var dX = rawX - dragCanvas.px0;
      var dY = rawY - dragCanvas.py0;
      bg.panX = rawX;
      bg.panY = rawY;
      _v72ApplyKFsDelta(bg, dragCanvas.kfsX, dX, -2400, 2400);
      _v72ApplyKFsDelta(bg, dragCanvas.kfsY, dY, -2400, 2400);
      reqRender(true);
      return;
    }
  }
  _v72OrigPM.call(this, e);
};

canvas.onpointerup = canvas.onpointercancel = function (e) {
  if (_v72OrigPU) _v72OrigPU.call(this, e);
};

/* Fix scroll-wheel zoom on canvas + ghost outside area to scale keyframes too */
function _v72ZoomShotWheel(e, shId) {
  var sh = getShot(shId);
  var bg = sh && getActVar(sh) ? getActVar(sh).bg : null;
  if (!bg) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  var k = e.deltaY < 0 ? 1.08 : (1 / 1.08);
  var oldZ = bg.zoom || 1;
  var newZ = clamp(+(oldZ * k).toFixed(3), 0.2, 6);
  _v72ShiftProp(bg, 'zoom', newZ, true);
  scheduleSave();
  renderInsp();
  reqRender(true);
}

canvas.addEventListener('wheel', function (e) {
  if (e.ctrlKey || e.metaKey) return;
  var p = cXY(e), h = pickHit(p.x, p.y);
  /* _v72ZoomShotWheel unified in PT_V87 */
}, { passive: false, capture: true });

/* Fix Overscan ghost drag & scroll zoom to shift keyframes too */
(function _v72PatchGhost() { return;
  var wrap = $('stageWrap');
  if (!wrap || wrap._v72GhostBound) return;
  wrap._v72GhostBound = true;

  wrap.addEventListener('pointerdown', function (e) {
    if (e.button !== 0 || _handMode || _cropMode || !ui.overscan || typeof _v69Rect === 'undefined' || !_v69Rect) return;
    var sb = $('stageBox'), cs = $('capSelBox');
    if ((sb && sb.contains(e.target)) || (cs && cs.contains(e.target))) return;
    if (e.clientX < _v69Rect.left || e.clientX > _v69Rect.right || e.clientY < _v69Rect.top || e.clientY > _v69Rect.bottom) return;

    var sh = getShot(_v69Rect.shotId);
    var bg = sh && getActVar(sh) ? getActVar(sh).bg : null;
    if (!bg) return;

    e.preventDefault();
    e.stopImmediatePropagation();
    selectItem('shot', sh.id, sh.id, false);
    pushUndo('Pan Shot');
    var S = Math.min(state.w, state.h) / 1080;
    var scX = Math.max(0.05, _v69Rect.scaleX);
    var scY = Math.max(0.05, _v69Rect.scaleY);
    var x0 = e.clientX, y0 = e.clientY, px0 = bg.panX || 0, py0 = bg.panY || 0;
    var kfsX = _v72SnapKFs(bg, 'panX');
    var kfsY = _v72SnapKFs(bg, 'panY');
    _v69Drag = true;

    var mv = function (me) {
      var nx = clamp(Math.round(px0 + (me.clientX - x0) / (scX * S)), -2400, 2400);
      var ny = clamp(Math.round(py0 + (me.clientY - y0) / (scY * S)), -2400, 2400);
      if (!me.ctrlKey) {
        if (Math.abs(nx) < 14) nx = 0;
        if (Math.abs(ny) < 14) ny = 0;
      }
      bg.panX = nx;
      bg.panY = ny;
      _v72ApplyKFsDelta(bg, kfsX, nx - px0, -2400, 2400);
      _v72ApplyKFsDelta(bg, kfsY, ny - py0, -2400, 2400);
      reqRender(true);
    };
    var up = function () {
      _v69Drag = null;
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      scheduleSave();
      renderInsp();
      reqRender();
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  }, true);

  wrap.addEventListener('wheel', function (e) {
    if (e.ctrlKey || e.metaKey || !ui.overscan || typeof _v69Rect === 'undefined' || !_v69Rect) return;
    if (e.clientX >= _v69Rect.left && e.clientX <= _v69Rect.right && e.clientY >= _v69Rect.top && e.clientY <= _v69Rect.bottom) {
      var sb = $('stageBox');
      if (!sb || !sb.contains(e.target)) _v72ZoomShotWheel(e, _v69Rect.shotId);
    }
  }, { passive: false, capture: true });
})();

/* Fix capSelBox corner zoom for keyframed shots */
var _v72OrigUpdCap = updCapSelBox;
updCapSelBox = function () {
  _v72OrigUpdCap();
  var bx = $('capSelBox');
  if (!bx || bx._v72Hooked) return;
  bx._v72Hooked = true;
  bx.querySelectorAll('.cap-sel-dot').forEach(function (dot) {
    dot.addEventListener('pointerdown', function (e) {
      if (sel.kind !== 'shot') return;
      var sh = getShot(sel.id), bg = sh && getActVar(sh) ? getActVar(sh).bg : null;
      if (!bg || !Array.isArray(bg.kfs) || !bg.kfs.some(function (k) { return k.prop === 'zoom'; })) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      pushUndo('Zoom Shot');
      var br = bx.getBoundingClientRect(), cx = br.left + br.width / 2, cy = br.top + br.height / 2;
      var d0 = Math.max(12, Math.hypot(e.clientX - cx, e.clientY - cy));
      var v0 = bg.zoom || 1;
      var kfsZ = _v72SnapKFs(bg, 'zoom');
      var mv = function (me) {
        var ratio = Math.hypot(me.clientX - cx, me.clientY - cy) / d0;
        bg.zoom = clamp(+(v0 * ratio).toFixed(3), 0.2, 6);
        kfsZ.forEach(function (s) {
          if (bg.kfs[s.i]) bg.kfs[s.i].v = +clamp(s.v * ratio, 0.2, 6).toFixed(3);
        });
        reqRender(true);
      };
      var up = function () {
        window.removeEventListener('pointermove', mv);
        window.removeEventListener('pointerup', up);
        scheduleSave();
        renderInsp();
        reqRender();
      };
      window.addEventListener('pointermove', mv);
      window.addEventListener('pointerup', up);
    }, true);
  });
};

/* REAL ON-DEVICE AI AUTO-FACE REFRAMING (MediaPipe BlazeFace, free via CDN, lazy-loaded) */
var _v72FaceDetector = null;
var _v72FacePromise = null;
var _v72FaceCv = document.createElement('canvas');
