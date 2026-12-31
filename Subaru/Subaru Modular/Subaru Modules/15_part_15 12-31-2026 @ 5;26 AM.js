function _v66RenderGlobalSfxOnTL() {
  const lw = $('tlLanes'); if (!lw) return;
  const { pxS, viewS, viewE } = getTLScale();
  const sfxCnt = getAllSfxCount();
  const lanes = {};
  for (let i = 0; i < sfxCnt; i++) { const el = lw.querySelector('.tl-lane[data-lane="sfx_' + i + '"]'); if (el) lanes[i] = el; }
  const fbLane = lanes[0] || lw.querySelector('.tl-lane[data-fam="sfx"]'); if (!fbLane) return;

  getGlobalSfx().forEach(sx => {
    const d = getSfxDur(sx), s = sx.start, e = s + d;
    if (s + d <= viewS || s >= viewE) return;
    const lane = lanes[sx.lane || 0] || fbLane;
    const cs = Math.max(viewS, s), ce = Math.min(viewE, s + d);
    const miss = !isSfxReady(sx);
    const sm = sx.source === 'custom' && sx.assetId ? mediaPool[sx.assetId] : null;
    const el = document.createElement('div');
    el.className = 'tl-item c-sfx' + (miss ? ' missing-sfx' : '') + (sel.kind === 'sfx' && sel.id === sx.id ? ' sel' : '') + (sx.disabled ? ' off' : '');
    el.dataset.kind = 'sfx'; el.dataset.id = sx.id; el.dataset.shid = '';
    el.style.left = ((cs - viewS) * pxS) + 'px';
    el.style.width = Math.max(16, (ce - cs) * pxS) + 'px';
    const wHtml = sm?.peaks?.length ? '<canvas class="tl-wave" data-wf="' + sm.id + '" data-in="' + (sx.inT || 0) + '" data-out="' + ((sx.inT || 0) + d) + '" width="' + Math.min(1400, Math.max(40, Math.round(d * pxS))) + '" height="30"></canvas>'
      : (sx.source === 'builtin' && typeof getSlotWaveHtml === 'function' ? getSlotWaveHtml(sx.kind, sx.inT || 0, d, pxS) : '');
    const tc = getClipTagCol('sfx', sx.id, null); if (tc) el.style.borderLeft = '4px solid ' + tc;
    el.title = (miss ? 'MISSING: ' : '') + (sx.expectedFile || sx.name || sx.kind) + ' @ ' + s.toFixed(2) + 's (' + d.toFixed(2) + 's)';
    el.innerHTML = wHtml + '<div class="tl-hL"></div><div style="position:relative;z-index:2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;pointer-events:none"><span class="tl-pill">' + esc(sx.name || sx.kind) + (miss ? '<span class="sfx-miss-tag">[NO FILE]</span>' : '') + '</span></div><div class="tl-hR"></div>';
    el.onpointerdown = ev => {
      ev.stopPropagation();
      if (toolMode === 'blade') { const rc = $('tlRuler').getBoundingClientRect(); currentT = clamp(viewS + (ev.clientX - rc.left) / pxS, 0, state.dur); selectItem('sfx', sx.id, null, false); splitAtPlayhead(); return; }
      const edge = ev.target.classList.contains('tl-hL') ? 'L' : ev.target.classList.contains('tl-hR') ? 'R' : 'M';
      selectItem('sfx', sx.id, null, ev.shiftKey);
      if (!ev.shiftKey) lw.querySelectorAll('.tl-item.sel,.tr-bow.sel').forEach(x => x.classList.remove('sel'));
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
          if (edge === 'M') sx.start = +finalT.toFixed(3);
          else if (edge === 'L') { const dd = finalT - s; sx.start = +finalT.toFixed(3); sx.inT = +Math.max(0, (sx.inT || 0) + dd).toFixed(3); sx.dur = +Math.max(0.05, d - dd).toFixed(3); }
          else sx.dur = +Math.max(0.05, finalE - s).toFixed(3);
          getGlobalSfx().sort((a, b) => a.start - b.start);
          scheduleSave(); renderTimeline(); renderInsp();
        } else renderInsp();
      };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
    };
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
    /* Quick volume rubberband line */
    const db = clipGetDb(sx, true), rbY = clamp(88 - ((db + 40) / 55) * 76, 12, 88);
    const rb = document.createElement('div'); rb.className = 'aud-rb'; rb.style.top = rbY + '%'; rb.title = 'Volume: ' + fmtDb(db) + ' dB';
    rb.onpointerdown = ev => {
      ev.stopPropagation(); ev.preventDefault(); pushUndo('SFX Volume'); const rc = el.getBoundingClientRect();
      const mv = me => { const pct = clamp((me.clientY - rc.top) / Math.max(10, rc.height), 0.12, 0.88), ndb = +((88 - pct * 100) / 76 * 55 - 40).toFixed(1); rb.style.top = (pct * 100) + '%'; clipSetDb(sx, ndb <= -39.5 ? -60 : ndb, true); rb.title = 'Volume: ' + fmtDb(ndb) + ' dB'; };
      const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); scheduleSave(); renderInsp(); };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
    };
    el.appendChild(rb);
  });
}

const _v66OrigTL = renderTimeline;
renderTimeline = function () {
  _v66OrigTL();
  _v66RenderGlobalSfxOnTL();
  updMissSfxBar();
};

const _v66OrigInsp = renderInsp;
renderInsp = function () {
  if (sel.kind === 'sfx' && sel.id) {
    const sx = findGlobalSfx(sel.id);
    if (sx) {
      const titleEl = $('inspTitle'), tabsEl = $('inspSubtabs'), body = $('inspBody');
      const d = getSfxDur(sx), maxF = Math.max(0.5, +Math.min(5, d).toFixed(1));
      const buf = sx.source === 'custom' ? (mediaPool[sx.assetId]?.buf || null) : getSlotBufSync(sx.kind);
      titleEl.textContent = 'SFX: ' + (sx.name || sx.kind);
      tabsEl.innerHTML = ccTabsHtml([['basic', 'Basic']], Boolean(_selKF && _selKF.id === sx.id));
      const missHtml = !isSfxReady(sx)
        ? '<div class="chk-row warn" style="gap:6px"><span style="font-size:.7rem">' + (sx.source === 'custom' ? 'Missing: <b>' + esc(sx.expectedFile || sx.name) + '</b>' : 'Empty tag: <b>' + esc(sx.kind) + '</b>') + '</span>' + (sx.source === 'custom' ? '<button class="btn-xs btn-gold" onclick="relinkProjectSfx(false).then(()=>{renderTimeline();renderInsp();})">Relink</button>' : '') + '</div>'
        : '';
      const bHtml = missHtml
        + ccKFRow('Volume', 'sfx', sx.id, null, 'db', clipGetDb(sx, true), -40, 15, 0.1, 'dB', 1)
        + ccRow({ lbl: 'Fade in', kind: 'sfx', id: sx.id, shId: null, prop: 'fadeIn', val: sx.fadeIn || 0, min: 0, max: maxF, step: 0.05, unit: 's', dec: 2 })
        + ccRow({ lbl: 'Fade out', kind: 'sfx', id: sx.id, shId: null, prop: 'fadeOut', val: sx.fadeOut || 0, min: 0, max: maxF, step: 0.05, unit: 's', dec: 2 })
        + ccRow({ lbl: 'Trim Start', kind: 'sfx', id: sx.id, shId: null, prop: 'inT', val: sx.inT || 0, min: 0, max: Math.max(1, +(mediaPool[sx.assetId]?.dur || d || 10).toFixed(1)), step: 0.05, unit: 's', dec: 2 })
        + renderNormRow(sx, 'sfx', 'sfx', sx.id, null)
        + renderEqDetailsHtml(buf, 'sfx', sx, true);
      const srcHtml =
        '<div class="cc-flbl">Name / Expected File<input class="cc-inp" type="text" value="' + esc(sx.name || '') + '" onchange="sfxSet(null,\'' + sx.id + '\',\'name\',this.value,1)"/></div>' +
        '<div class="cc-g2"><label class="cc-flbl">Source<select class="cc-inp" onchange="sfxSet(null,\'' + sx.id + '\',\'source\',this.value,1)"><option value="builtin" ' + (sx.source !== 'custom' ? 'selected' : '') + '>Tag</option><option value="custom" ' + (sx.source === 'custom' ? 'selected' : '') + '>File</option></select></label>' +
        (sx.source === 'custom' ? '<label class="cc-flbl">File<select class="cc-inp" onchange="sfxSet(null,\'' + sx.id + '\',\'assetId\',this.value||null,1)">' + mediaOpts(['audio'], sx.assetId) + '</select></label>' : '<label class="cc-flbl">Tag<select class="cc-inp" onchange="sfxSet(null,\'' + sx.id + '\',\'kind\',this.value,1)">' + SFX_LIST.map(k => '<option value="' + k + '" ' + (sx.kind === k ? 'selected' : '') + '>' + k + '</option>').join('') + '</select></label>') + '</div>' +
        '<div class="cc-g2"><label class="cc-flbl">Track<select class="cc-inp" onchange="sfxSet(null,\'' + sx.id + '\',\'lane\',+this.value,1)">' + Array.from({ length: Math.max(2, getAllSfxCount()) }, (_, i) => '<option value="' + i + '" ' + ((sx.lane || 0) === i ? 'selected' : '') + '>' + esc(getTrackLabel('sfx', i, getAllSfxCount())) + '</option>').join('') + '</select></label><button class="btn-xs" style="align-self:end;height:27px" onclick="goTo(' + sx.start.toFixed(2) + ',\'sfx\',\'' + sx.id + '\')">Go</button></div>' +
        '<div class="cc-g3"><label class="cc-flbl">Start<input class="cc-inp" type="number" step="0.05" value="' + sx.start.toFixed(2) + '" onchange="setSfxTDE(null,\'' + sx.id + '\',\'start\',+this.value)"/></label><label class="cc-flbl">Dur<input class="cc-inp" type="number" step="0.05" min="0.04" value="' + d.toFixed(2) + '" onchange="setSfxTDE(null,\'' + sx.id + '\',\'dur\',+this.value)"/></label><label class="cc-flbl">End<input class="cc-inp" type="number" step="0.05" value="' + (sx.start + d).toFixed(2) + '" onchange="setSfxTDE(null,\'' + sx.id + '\',\'end\',+this.value)"/></label></div>' +
        '<div class="cc-btnrow"><button onclick="playSFXItem(findGlobalSfx(\'' + sx.id + '\'))">&#x25B6; Test</button><button onclick="openSfxTrimModal(\'clip\',\'' + sx.id + '\',null)">Trim Wave</button><button onclick="trimSfxToCut(null,\'' + sx.id + '\')">Fit Cut</button><button class="red" onclick="deleteSelected()">Del</button></div>';
      body.innerHTML = ccSec('Global SFX', bHtml, { chk: !sx.disabled, onChk: 'sfxSet(null,\'' + sx.id + '\',\'disabled\',!this.checked,1)' }) + ccSec('Source & Timing', srcHtml, { folded: false });
      return;
    }
  }
  _v66OrigInsp();
};

if (typeof _gsCommands === 'function') {
  const _v66OrigCmds = _gsCommands;
  _gsCommands = function () {
    return _v66OrigCmds().concat([{ l: 'Move Shot SFX to Global Tracks', tag: 'CMD', cls: 'cmd', run: () => { pushUndo('Migrate SFX'); const n = migrateShotsSfxToGlobal(state); scheduleSave(); renderTimeline(); renderInsp(); setStatus(n ? 'Moved ' + n + ' SFX to global tracks!' : 'All SFX are already global.'); } }]);
  };
}
migrateShotsSfxToGlobal(state);
/* PT_V67_UI_FIXES */
var _v67ShowSfxInProj = false;
var _v67VmFilter = 'all';
var _v67UpSvg = '<svg viewBox="0 0 24 24"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2"/></svg>';
var _v67PlusSvg = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
var _v67TallSvg = '<svg viewBox="0 0 24 24"><path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/></svg>';

function _v67IsUsedAsVo(id) {
  var a = state.audioCfg || {};
  return a.voAssetId === id || (a.voClips || []).some(function (c) { return c.assetId === id; });
}
function _v67IsUsedAsBgm(id) {
  var a = state.audioCfg || {};
  return a.bgmAssetId === id || (a.bgmClips || []).some(function (c) { return c.assetId === id; });
}
function _v67IsSfxPoolItem(m) {
  if (!m || m.kind !== 'audio') return false;
  if (_v67IsUsedAsVo(m.id) || _v67IsUsedAsBgm(m.id)) return false;
  if (m.isSfx || String(m.id || '').indexOf('sfx_') === 0) return true;
  var a = state.audioCfg || {};
  var inGlobal = (a.sfxClips || []).some(function (x) { return x.assetId === m.id; });
  if (inGlobal) return true;
  return (state.shots || []).some(function (s) {
    return Object.values(s.variants || {}).some(function (v) {
      return (v.sfx || []).some(function (x) { return x.assetId === m.id; });
    });
  });
}

var _v67OrigSfxEnsure = sfxEnsureInPool;
sfxEnsureInPool = async function (id) {
  var aid = await _v67OrigSfxEnsure(id);
  if (aid && mediaPool[aid]) mediaPool[aid].isSfx = true;
  return aid;
};

function _v67AllTallOn() {
  var ls = [].slice.call(document.querySelectorAll('#tlLanes .tl-lane[data-lane]'));
  return ls.length > 0 && ls.every(function (l) {
    return Boolean(state.tracks && state.tracks.tall && state.tracks.tall[l.dataset.lane]);
  });
}
function _v67ToggleTrackTall(tid) {
  state.tracks = state.tracks || {};
  state.tracks.tall = state.tracks.tall || {};
  var next = !state.tracks.tall[tid];
  state.tracks.tall[tid] = next;
  if (next && state.tracks.compact) state.tracks.compact[tid] = false;
  scheduleSave();
  renderTimeline();
  setStatus((next ? 'Expanded ' : 'Normal height: ') + tid.toUpperCase().replace('_', ' '));
}
function _v67ToggleAllTall() {
  state.tracks = state.tracks || {};
  state.tracks.tall = state.tracks.tall || {};
  var ids = [].slice.call(document.querySelectorAll('#tlLanes .tl-lane[data-lane]')).map(function (l) { return l.dataset.lane; });
  var turnOn = !ids.every(function (id) { return Boolean(state.tracks.tall[id]); });
  ids.forEach(function (id) {
    state.tracks.tall[id] = turnOn;
    if (turnOn && state.tracks.compact) state.tracks.compact[id] = false;
  });
  scheduleSave();
  renderTLTools();
  renderTimeline();
  setStatus(turnOn ? 'Expanded ALL tracks' : 'All tracks set to normal height');
}

function _v67TrackUpload(fam, idx) {
  if (fam === 'sub') {
    var si = $('srtInp');
    if (si) { si.value = ''; si.click(); }
    return;
  }
  if (fam === 'fx') {
    addVfxAt('shake', currentT, idx);
    setStatus('Added FX on FX ' + (idx + 1));
    return;
  }
  var inp = document.createElement('input');
  inp.type = 'file';
  if (fam === 'vo' || fam === 'bgm' || fam === 'sfx') {
    inp.accept = 'audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.opus';
    if (fam === 'sfx') inp.multiple = true;
  } else {
    inp.accept = 'image/*,video/*,.png,.jpg,.jpeg,.webp,.gif,.mp4,.webm,.mov,.m4v';
    inp.multiple = false;
  }
  inp.onchange = async function () {
    var files = [].slice.call(inp.files || []);
    if (!files.length) return;
    var before = new Set(Object.keys(mediaPool));
    await addFiles(files);
    var addedIds = Object.keys(mediaPool).filter(function (k) { return !before.has(k); });
    if (!addedIds.length) { setStatus('Could not import file.'); return; }

    if (fam === 'vo' || fam === 'bgm') {
      var aid = addedIds.find(function (k) { return mediaPool[k].kind === 'audio'; });
      if (!aid) { setStatus('Pick an audio file (.mp3/.wav) for ' + fam.toUpperCase() + '.'); return; }
      var ex = (fam === 'vo' ? getVoClips() : getBgmClips()).filter(function (c) { return (c.lane || 0) === idx; });
      var atT = (ex.length === 0 && currentT < 0.1) ? 0 : +currentT.toFixed(2);
      assignAudioAt(aid, fam, atT, idx, false);
      setStatus('Added ' + mediaPool[aid].name + ' to ' + getTrackLabel(fam, idx));
    } else if (fam === 'sfx') {
      var audIds = addedIds.filter(function (k) { return mediaPool[k].kind === 'audio'; });
      if (!audIds.length) { setStatus('Pick an audio file for SFX.'); return; }
      pushUndo('Upload SFX');
      var tCur = +currentT.toFixed(2);
      audIds.forEach(function (id2) {
        var m = mediaPool[id2];
        m.isSfx = true;
        var d = (m.dur > 0 && m.dur <= 5) ? +m.dur.toFixed(2) : null;
        var sx = mkGlobalSfx({
          source: 'custom', assetId: id2, expectedFile: m.name, name: m.name,
          start: tCur, lane: idx, dur: d, vol: 0.85
        });
        getGlobalSfx().push(sx);
        selectItem('sfx', sx.id, null, false);
        tCur = +(tCur + (d || 0.5) + 0.15).toFixed(2);
      });
      getGlobalSfx().sort(function (a, b) { return a.start - b.start; });
      state.tracks.sfxCount = Math.max(getAllSfxCount(), idx + 1);
      scheduleSave(); renderTimeline(); renderInsp(); updProjHealth();
      setStatus('Uploaded ' + audIds.length + ' SFX to ' + getTrackLabel('sfx', idx));
    } else if (fam === 'vfx') {
      var vid = addedIds.find(function (k) { return mediaPool[k].kind !== 'audio'; });
      if (!vid) { setStatus('Pick an image or video for VFX.'); return; }
      var vm = mediaPool[vid];
      var sh = curShotAt(currentT) || getShot(activeShotId) || state.shots[0];
      if (!sh) return;
      pushUndo('Upload to VFX');
      var off = +Math.max(0, currentT - sh.start).toFixed(2);
      var ov = mkOv({
        type: 'image', assetId: vid, name: vm.name, off: off,
        dur: Math.min(3, Math.max(0.5, sh.end - Math.max(sh.start, currentT))),
        w: 68, y: 42, sub: 'card', lane: idx
      });
      getActVar(sh).overlays.push(ov);
      activeShotId = sh.id;
      selectItem('ov', ov.id, sh.id, false);
      scheduleSave(); refreshAll();
      setStatus('Added ' + vm.name + ' to ' + getTrackLabel('vfx', idx));
    } else if (fam === 'shot') {
      var sid = addedIds.find(function (k) { return mediaPool[k].kind !== 'audio'; });
      if (!sid) { setStatus('Pick an image or video for SHOTS.'); return; }
      var curS = curShotAt(currentT) || getShot(activeShotId) || state.shots[0];
      if (!curS) return;
      assignShotMedia(curS.id, sid);
      setStatus('Assigned ' + mediaPool[sid].name + ' to ' + curS.name);
    }
  };
  inp.click();
}

function _v67PolishTrackHeaders() {
  var heads = $('tlHeads'), lw = $('tlLanes');
  if (!heads || !lw) return;
  var hRows = [].slice.call(heads.querySelectorAll('.th-row'));
  var lRows = [].slice.call(lw.querySelectorAll('.tl-lane'));
  var tallMap = (state.tracks && state.tracks.tall) ? state.tracks.tall : {};
  var allOn = lRows.length > 0 && lRows.every(function (l) { return Boolean(tallMap[l.dataset.lane]); });

  var rhdr = heads.querySelector('.tl-rhdr .row');
  if (rhdr && !rhdr.querySelector('.rhdr-tall')) {
    var ab = document.createElement('button');
    ab.type = 'button';
    ab.className = 'rhdr-pill rhdr-tall' + (allOn ? ' on-t' : '');
    ab.title = 'Toggle ALL tracks taller / normal height';
    ab.innerHTML = '&#x2195;';
    ab.onclick = function (e) { e.stopPropagation(); _v67ToggleAllTall(); };
    rhdr.insertBefore(ab, rhdr.firstChild);
  }

  hRows.forEach(function (row, i) {
    var ln = lRows[i];
    if (!ln) return;
    var tid = ln.dataset.lane || '';
    var fam = ln.dataset.fam || '';
    var idx = +(ln.dataset.idx || 0);
    var isTall = Boolean(tallMap[tid]);
    row.dataset.fam = fam;
    row.dataset.lane = tid;
    if (isTall) {
      row.classList.add('tall');
      ln.classList.add('tall');
      row.classList.remove('compact');
      ln.classList.remove('compact');
    }
    if (!row.style.borderLeftColor) {
      if (fam === 'sub') row.style.borderLeft = '3px solid #7dd3fc';
      else if (fam === 'shot') row.style.borderLeft = '3px solid #ffd400';
    }
    var btns = row.querySelector('.th-btns');
    if (!btns || btns.dataset.v67 === '1') return;
    btns.dataset.v67 = '1';

    var eye = btns.querySelector('[data-th-eye]');
    if (eye) eye.classList.add('th-act', 'th-eye');
    var mute = btns.querySelector('[data-th-mute]');
    if (mute) mute.classList.add('th-act', 'th-mute');
    var solo = btns.querySelector('[data-th-solo]');
    if (solo) solo.classList.add('th-act', 'th-solo');
    var lock = btns.querySelector('[data-th-lock]');
    if (lock) lock.classList.add('th-act', 'th-lock');
    var del = btns.querySelector('[data-th-del]');
    if (del) del.classList.add('th-act', 'th-del');

    var up = document.createElement('button');
    up.type = 'button';
    up.className = 'th-act th-up';
    up.dataset.fam = fam;
    if (fam === 'fx') {
      up.title = 'Add Effect at playhead on FX ' + (idx + 1);
      up.innerHTML = _v67PlusSvg;
    } else if (fam === 'sub') {
      up.title = 'Import SRT / VTT captions';
      up.innerHTML = _v67UpSvg;
    } else {
      up.title = 'Upload file onto ' + (fam === 'shot' ? 'current Shot' : getTrackLabel(fam, idx));
      up.innerHTML = _v67UpSvg;
    }
    up.onclick = function (e) { e.stopPropagation(); _v67TrackUpload(fam, idx); };

    var tl = document.createElement('button');
    tl.type = 'button';
    tl.className = 'th-act th-tall' + (isTall ? ' on' : '');
    tl.title = isTall ? 'Return track to normal height' : 'Make track taller (easier to click)';
    tl.innerHTML = _v67TallSvg;
    tl.onclick = function (e) { e.stopPropagation(); _v67ToggleTrackTall(tid); };

    btns.insertBefore(tl, btns.firstChild);
    btns.insertBefore(up, tl);
  });

  var tb = $('tbAllTallBtn');
  if (tb) {
    tb.classList.toggle('btn-on', allOn);
    tb.innerHTML = allOn ? '&#x2195; Normal' : '&#x2195; Tall';
  }
}

_v64DrawCapWave = function (wc, peaks, totalDur, i0, i1, mainCol, peakCol, peakThr, loop) {
  if (!wc || !peaks || !peaks.length) return;
  var ln = wc.closest && wc.closest('.tl-lane');
  var isTall = Boolean(ln && (ln.classList.contains('tall') || (state.tracks && state.tracks.tall && state.tracks.tall[ln.dataset.lane])));
  var H = isTall ? 52 : 30;
  if (wc.height !== H) wc.height = H;
  var W = wc.width, gx = wc.getContext('2d');
  gx.clearRect(0, 0, W, H);
  var td = Math.max(0.05, totalDur || 1), span = Math.max(0.01, i1 - i0);
  var step = 3, bw = 2, maxH = H - (isTall ? 14 : 10);
  for (var x = 0; x < W; x += step) {
    var rawT = i0 + (span * x) / Math.max(1, W);
    var tm = loop ? (((rawT % td) + td) % td) : rawT;
    if (!loop && (tm < 0 || tm > td)) continue;
    var idx = clamp(Math.floor((tm / td) * peaks.length), 0, peaks.length - 1);
    var amp = clamp(peaks[idx] || 0, 0, 1);
    var bh = Math.max(1, Math.round(amp * maxH));
    var y = H - bh;
    gx.fillStyle = mainCol;
    gx.fillRect(x, y, bw, bh);
    if (amp >= peakThr) {
      gx.fillStyle = peakCol;
      gx.fillRect(x, y, bw, Math.min(2, bh));
    }
  }
};

var _v67OrigRenderTLTools = renderTLTools;
renderTLTools = function () {
  _v67OrigRenderTLTools();
  var tr = $('tlToolsR');
  if (!tr || $('tbAllTallBtn')) return;
  var on = _v67AllTallOn();
  var ref = $('tbHideEmpBtn');
  var html = '<button class="btn-xs ' + (on ? 'btn-on' : '') + '" id="tbAllTallBtn" title="Toggle ALL tracks taller / normal height">' + (on ? '&#x2195; Normal' : '&#x2195; Tall') + '</button>';
  if (ref) ref.insertAdjacentHTML('afterend', html);
  else tr.insertAdjacentHTML('afterbegin', html);
  var bt = $('tbAllTallBtn');
  if (bt) bt.onclick = _v67ToggleAllTall;
};

var _v67OrigRenderTL = renderTimeline;
renderTimeline = function () {
  _v67OrigRenderTL();
  _v67PolishTrackHeaders();
};

function _v67AudCardHtml(m) {
  var isVo = _v67IsUsedAsVo(m.id), isBgm = _v67IsUsedAsBgm(m.id);
  var badge = isVo ? '<span class="vm-role vo">VO</span>' : (isBgm ? '<span class="vm-role bgm">BGM</span>' : '<span class="aud-badge">' + esc((m.name.split('.').pop() || 'AUD').toUpperCase().slice(0, 3)) + '</span>');
  var durTxt = (m.dur || 0).toFixed(1) + 's';
  return '<div class="card-list-row" draggable="true" data-da="as:' + m.id + '">'
    + badge
    + '<div style="flex:1;min-width:0"><b style="font-size:.78rem;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(m.name) + '</b><span class="mut">' + durTxt + '</span></div>'
    + '<button class="btn-xs" onclick="toggleAudPreview(\'' + m.id + '\')">' + (_prevId === m.id ? '&#x25A0;' : '&#x25B6;') + '</button>'
    + '<button class="btn-xs btn-gold" onclick="assignAudioAt(\'' + m.id + '\',\'vo\',0,0,true)">VO</button>'
    + '<button class="btn-xs btn-grn" onclick="assignAudioAt(\'' + m.id + '\',\'bgm\',0,0,true)">BGM</button>'
    + '<button class="btn-xs btn-red" onclick="delPoolItem(\'' + m.id + '\')">&times;</button>'
    + '</div>';
}

function _v67RenderVoMusicTab(body) {
  var a = state.audioCfg;
  var filledCnt = SFX_LIST.filter(function (k) { return isSlotLinked(k); }).length;
  var hdr = '<div class="row" style="gap:3px;flex-shrink:0">'
    + '<button class="btn-xs" style="flex:1" onclick="sfxUI.tab=\'browse\';renderLib()">SFX (' + sfxCatalog.length + ')</button>'
    + '<button class="btn-xs" style="flex:1" onclick="sfxUI.tab=\'slots\';renderLib()">Tags ' + filledCnt + '/' + SFX_LIST.length + '</button>'
    + '<button class="btn-xs btn-acc" style="flex:1" onclick="sfxUI.tab=\'proj\';renderLib()">VO / Music</button>'
    + '</div>';
  var allAud = Object.values(mediaPool).filter(function (m) { return m.kind === 'audio'; });
  var sfxAud = allAud.filter(_v67IsSfxPoolItem);
  var projAud = allAud.filter(function (m) { return !_v67IsSfxPoolItem(m); });
  var shown = projAud.slice();
  if (_v67VmFilter === 'vo') shown = projAud.filter(function (m) { return _v67IsUsedAsVo(m.id); });
  else if (_v67VmFilter === 'bgm') shown = projAud.filter(function (m) { return _v67IsUsedAsBgm(m.id); });

  body.innerHTML = hdr
    + '<div class="row" style="gap:4px"><button class="btn-acc" style="flex:1" onclick="window._audTgt={kind:\'pool\'};$(\'slotAudInp\').click()">+ Upload VO / Music</button>'
    + '<button class="btn-xs ' + (_micRec ? 'btn-red' : '') + '" onclick="toggleMicRec()">' + (_micRec ? '&#x25A0; Stop' : '&#x25CF; Mic VO') + '</button>'
    + '<button class="btn-xs" onclick="autoTrimVoSilence()">Trim VO</button>'
    + '<button class="btn-xs" onclick="fitToVO()">Fit VO</button></div>'
    + '<div class="blk" style="padding:6px 8px"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:6px">'
    + '<label class="chk"><input type="checkbox" ' + (a.voMute ? 'checked' : '') + ' onchange="pushUndo();state.audioCfg.voMute=this.checked;applyGains(currentT)"/>VO Mute</label>'
    + '<label class="chk"><input type="checkbox" ' + (a.bgmMute ? 'checked' : '') + ' onchange="pushUndo();state.audioCfg.bgmMute=this.checked;applyGains(currentT)"/>BGM Mute</label>'
    + '<label class="chk"><input type="checkbox" ' + (a.sfxOn ? 'checked' : '') + ' onchange="pushUndo();state.audioCfg.sfxOn=this.checked;applyGains(currentT)"/>SFX On</label>'
    + '</div></div>'
    + '<div class="row" style="gap:3px">'
    + '<button class="btn-xs ' + (_v67VmFilter === 'all' ? 'btn-acc' : '') + '" onclick="_v67VmFilter=\'all\';renderLib()">All (' + projAud.length + ')</button>'
    + '<button class="btn-xs ' + (_v67VmFilter === 'vo' ? 'btn-on' : '') + '" onclick="_v67VmFilter=\'vo\';renderLib()">VO</button>'
    + '<button class="btn-xs ' + (_v67VmFilter === 'bgm' ? 'btn-grn' : '') + '" onclick="_v67VmFilter=\'bgm\';renderLib()">Music</button>'
    + '<button class="btn-xs" style="margin-left:auto" onclick="detectBeats(state.audioCfg.bgmAssetId)">Auto-Beats</button>'
    + '</div>'
    + '<div class="sec"><span>VO / Music Pool (' + shown.length + ')</span></div>'
    + (shown.map(_v67AudCardHtml).join('') || '<p class="note">No VO or music files yet. Drop MP3/WAV here or use the upload button right on the VO / BGM track.</p>')
    + (sfxAud.length ? ('<div class="sep" style="margin-top:6px"></div><label class="chk" style="font-size:.7rem;color:var(--mut)"><input type="checkbox" ' + (_v67ShowSfxInProj ? 'checked' : '') + ' onchange="_v67ShowSfxInProj=this.checked;renderLib()"/> Show linked SFX files (' + sfxAud.length + ')</label>' + (_v67ShowSfxInProj ? ('<div style="display:flex;flex-direction:column;gap:4px;opacity:.85">' + sfxAud.map(_v67AudCardHtml).join('') + '</div>') : '')) : '');

  body.querySelectorAll('[data-da]').forEach(function (el) {
    el.ondragstart = function (e) { e.dataTransfer.setData('text/plain', el.dataset.da); };
  });
}

var _v67OrigRenderLib = renderLib;
renderLib = function () {
  var body = $('libBody');
  if (!body) return;
  if (activeLibTab === 'audio' && sfxUI.tab === 'proj') {
    body.classList.remove('lib-media-mode');
    _v67RenderVoMusicTab(body);
    updProjHealth();
    return;
  }
  _v67OrigRenderLib();
  if (activeLibTab === 'media' && mediaUI.sub === 'media') {
    var cleanCnt = Object.values(mediaPool).filter(function (m) { return !_v67IsSfxPoolItem(m); }).length;
    var sideCt = document.querySelector('.ccm-side .ccm-nav .ct');
    if (sideCt) sideCt.textContent = String(cleanCnt);
  }
};

var _v67OrigMediaRenderOnly = mediaRenderOnly;
mediaRenderOnly = function () {
  _v67OrigMediaRenderOnly();
  if (!$('libBody') || !$('libBody').classList.contains('lib-media-mode')) return;
  if (mediaUI.sub !== 'media') return;
  var mg = $('mediaPoolGrid'), cnt = $('medCnt');
  if (!mg) return;
  var hidden = 0;
  [].slice.call(mg.querySelectorAll('[data-da^="as:"]')).forEach(function (el) {
    var id = el.dataset.da.slice(3);
    if (_v67IsSfxPoolItem(mediaPool[id])) { el.remove(); hidden++; }
  });
  if (hidden && cnt) {
    var left = mg.querySelectorAll('[data-da^="as:"]').length;
    cnt.textContent = left ? (left + (left === 1 ? ' item' : ' items')) : '';
  }
};
/* PT_V68_PLUGINS_AND_SMART_VIDEO */
var _V68_AUTO_PLUG_KEY = 'pagetwo_studio_v6_auto_plug';
var _v68PlugManualOff = false;
var _v68PlugBusy = false;

function v68IsAutoPlug() {
  return lsGet(_V68_AUTO_PLUG_KEY) === '1';
}
function v68SetAutoPlug(on) {
  lsSet(_V68_AUTO_PLUG_KEY, on ? '1' : '0');
  var b1 = $('plugAutoChkBar'), b2 = $('plugAutoChkMod');
  if (b1) b1.checked = Boolean(on);
  if (b2) b2.checked = Boolean(on);
  if (on) {
    _v68PlugManualOff = false;
    if (plugCode && plugCode.trim() && !pluginTrusted) {
      _v68PlugBusy = true;
      try { enablePlugin(true); } finally { _v68PlugBusy = false; }
    }
    setStatus('Plugins will auto-enable from now on.');
  } else {
    setStatus('Auto-enable plugins turned off.');
  }
}

var _v68OrigUpdPlugBar = updatePluginBar;
updatePluginBar = function () {
  if (v68IsAutoPlug() && plugCode && plugCode.trim() && !pluginTrusted && !_v68PlugManualOff && !_v68PlugBusy) {
    _v68PlugBusy = true;
    try { enablePlugin(true); } finally { _v68PlugBusy = false; }
    return;
  }
  _v68OrigUpdPlugBar();
  var barRow = document.querySelector('#pluginBar .row');
  if (barRow && !$('plugAutoChkBar')) {
    var lb = document.createElement('label');
    lb.className = 'plug-auto-lbl';
    lb.title = 'Remember this choice in your browser and enable plugins automatically on load';
    lb.innerHTML = '<input type="checkbox" id="plugAutoChkBar"/> Always enable';
    barRow.insertBefore(lb, barRow.firstChild);
    $('plugAutoChkBar').onchange = function () { v68SetAutoPlug(this.checked); };
  }
  var c1 = $('plugAutoChkBar');
  if (c1) c1.checked = v68IsAutoPlug();
};

var _v68OrigRenderPlugModal = renderPlugModal;
renderPlugModal = function () {
  _v68OrigRenderPlugModal();
  var btn = $('plugTrustBtn');
  var row = btn ? btn.parentNode : null;
  if (row && !$('plugAutoChkMod')) {
    var lb = document.createElement('label');
    lb.className = 'plug-auto-lbl';
    lb.style.marginRight = 'auto';
    lb.innerHTML = '<input type="checkbox" id="plugAutoChkMod"/> Always enable plugins (remember in browser)';
    row.insertBefore(lb, row.firstChild);
    $('plugAutoChkMod').onchange = function () { v68SetAutoPlug(this.checked); };
  }
  var c2 = $('plugAutoChkMod');
  if (c2) c2.checked = v68IsAutoPlug();
};

var _v68OrigLoadPack = loadPackText;
loadPackText = function (raw) {
  _v68PlugManualOff = false;
  _v68OrigLoadPack(raw);
  if (v68IsAutoPlug() && plugCode && plugCode.trim() && !pluginTrusted) {
    _v68PlugBusy = true;
    try { enablePlugin(true); } finally { _v68PlugBusy = false; }
  }
};

function _v68HookPlugBtns() {
  var t1 = $('togglePlugBtn'), t2 = $('plugTrustBtn');
  var handler = function () {
    if (pluginTrusted) _v68PlugManualOff = true;
    else _v68PlugManualOff = false;
    enablePlugin(!pluginTrusted);
    renderPlugModal();
  };
  if (t1) t1.onclick = handler;
  if (t2) t2.onclick = handler;
}
_v68HookPlugBtns();

/* SMART VIDEO -> TRACK SPOTS */
var _v68CheckedIds = {};
var _v68LastVidId = null;

function _v68VidTokens(name) {
  var stop = { mp4:1, mov:1, webm:1, m4v:1, mkv:1, avi:1, video:1, clip:1, final:1, edit:1, raw:1, hd:1, full:1, scene:1, cut:1, part:1, the:1, and:1, for:1, with:1 };
  var raw = String(name || '').toLowerCase().replace(/\.[a-z0-9]{2,4}$/, '').split(/[^a-z0-9]+/);
  return raw.filter(function (t) { return t.length >= 3 && !stop[t]; });
}

function _v68AutoSelectShots(mode, vidName) {
  _v68CheckedIds = {};
  var shots = state.shots || [];
  if (!shots.length) return;
  if (mode === 'all') {
    shots.forEach(function (s) { _v68CheckedIds[s.id] = true; });
    return;
  }
  if (mode === 'empty') {
    shots.forEach(function (s) {
      var vr = getActVar(s);
      if (!vr || !vr.bg || !vr.bg.assetId) _v68CheckedIds[s.id] = true;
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
        if (m2 && m2[1].trim().toLowerCase() === pfx) _v68CheckedIds[s.id] = true;
      });
      return;
    }
    var mSil = String(sh.name || '').match(/^\d+\s+([a-zA-Z]{2,})/);
    if (mSil) {
      var word = mSil[1].toLowerCase();
      shots.forEach(function (s) {
        if (String(s.name || '').toLowerCase().indexOf(word) >= 0) _v68CheckedIds[s.id] = true;
      });
      if (Object.keys(_v68CheckedIds).length > 1) return;
    }
    var idx = shots.indexOf(sh);
    shots.slice(idx, Math.min(shots.length, idx + 4)).forEach(function (s) { _v68CheckedIds[s.id] = true; });
    return;
  }
  /* Auto-match by video filename keywords across name, expectedFile, assetHint */
  var toks = _v68VidTokens(vidName);
  if (toks.length) {
    shots.forEach(function (s) {
      var hay = (String(s.name || '') + ' ' + String(s.expectedFile || '') + ' ' + String(s.assetHint || '')).toLowerCase();
      if (toks.some(function (tk) { return hay.indexOf(tk) >= 0; })) _v68CheckedIds[s.id] = true;
    });
  }
  if (!Object.keys(_v68CheckedIds).length) {
    shots.forEach(function (s) {
      var vr = getActVar(s);
      if (!vr || !vr.bg || !vr.bg.assetId) _v68CheckedIds[s.id] = true;
    });
  }
  if (!Object.keys(_v68CheckedIds).length) {
    shots.forEach(function (s) { _v68CheckedIds[s.id] = true; });
  }
}

function _v68EnsureModal() {
  var m = $('svModal');
  if (m) return m;
  m = document.createElement('div');
  m.id = 'svModal';
  m.className = 'modal';
  m.innerHTML =
    '<div class="mbox" style="width:min(560px,96vw)">' +
      '<div class="row" style="justify-content:space-between"><h3>Smart Video -&gt; Track Spots</h3><button class="btn-xs" onclick="$(\'svModal\').classList.remove(\'on\')">&times;</button></div>' +
      '<p class="note">Upload or drop one video and lock it straight into matching track spots automatically. Keeps every keyframe, zoom, transition, badge &amp; SFX intact.</p>' +
      '<div class="sv-drop" id="svDropZone"><b>Click or Drop Video Here (.mp4 / .mov / .webm)</b><br><span class="mut">Or pick an uploaded video below</span></div>' +
      '<div class="row" style="gap:6px"><select id="svVidSel" style="flex:1"></select><button class="btn-xs btn-acc" id="svUpBtn">+ Upload Video</button><button class="btn-xs" id="svBatchBtn" title="Match all already-uploaded pool files to shots by filename">Batch Match</button></div>' +
      '<div class="sv-chips">' +
        '<button class="btn-xs btn-gold" data-svpick="match">Auto-Match Name</button>' +
        '<button class="btn-xs" data-svpick="group">Active Group</button>' +
        '<button class="btn-xs" data-svpick="empty">All Empty Shots</button>' +
        '<button class="btn-xs" data-svpick="all">All Shots</button>' +
      '</div>' +
      '<div class="g2">' +
        '<label>Sync Mode<select id="svSyncSel">' +
          '<option value="timeline">Exact Timeline Time (Match Spots)</option>' +
          '<option value="scenes">Auto Scene Cuts (Smart Detect)</option>' +
          '<option value="spread">Even Spread Across Clip</option>' +
        '</select></label>' +
        '<label>Fill Output<select id="svFillSel">' +
          '<option value="moving">Moving Video (trim)</option>' +
          '<option value="stills">Still Frames (JPG)</option>' +
          '<option value="hybrid">Hybrid (Alt Moving / Still)</option>' +
        '</select></label>' +
      '</div>' +
      '<div class="g3">' +
        '<label>Range Start (s)<input id="svInInp" type="number" min="0" step="0.5" value="0"/></label>' +
        '<label>Range End (0=full)<input id="svOutInp" type="number" min="0" step="0.5" value="0"/></label>' +
        '<label>Time Base<select id="svBaseSel"><option value="rel">Relative to 1st shot</option><option value="abs">Absolute (trim=start)</option></select></label>' +
      '</div>' +
      '<div class="row" style="gap:14px;flex-wrap:wrap">' +
        '<label class="chk" style="font-size:.74rem"><input id="svMuteChk" type="checkbox" checked/> Mute clip audio</label>' +
        '<label class="chk" style="font-size:.74rem"><input id="svDarkChk" type="checkbox" checked/> Skip dark frames</label>' +
        '<label class="chk" style="font-size:.74rem"><input id="svAbcChk" type="checkbox" checked/> Apply to A/B/C</label>' +
      '</div>' +
      '<div class="lr"><b style="font-size:.73rem;color:var(--mut)">TARGET SHOTS (<span id="svSelCnt">0</span>)</b><span class="mut" style="font-size:.68rem">Click any row to toggle</span></div>' +
      '<div class="sv-list" id="svShotList"></div>' +
      '<div id="svStatus" class="note" style="color:var(--acc);min-height:17px"></div>' +
      '<div class="row" style="justify-content:flex-end;gap:6px">' +
        '<button class="btn-xs" onclick="$(\'svModal\').classList.remove(\'on\')">Cancel</button>' +
        '<button class="btn-xs btn-acc" id="svApplyBtn" style="padding:6px 14px">Lock Video Into Spots</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(m);

  var pickVidFile = function () {
    var inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'video/*,.mp4,.webm,.mov,.m4v,.mkv';
    inp.onchange = async function () {
      var f = inp.files && inp.files[0]; if (!f) return;
      await _v68IngestDroppedVideo(f);
    };
    inp.click();
  };
  $('svUpBtn').onclick = pickVidFile;
  $('svDropZone').onclick = pickVidFile;
  $('svDropZone').ondragover = function (e) { e.preventDefault(); this.classList.add('drag'); };
  $('svDropZone').ondragleave = function () { this.classList.remove('drag'); };
  $('svDropZone').ondrop = async function (e) {
    e.preventDefault(); e.stopPropagation(); this.classList.remove('drag');
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) await _v68IngestDroppedVideo(f);
  };
  $('svBatchBtn').onclick = function () {
    var n = autoMatch(false);
    var n2 = 0;
    state.shots.forEach(function (s) {
      var vr = getActVar(s);
      if (vr && !vr.bg.assetId && typeof fuzzyMatchMediaForShot === 'function') {
        var fm = fuzzyMatchMediaForShot(s);
        if (fm) { assignShotMedia(s.id, fm.id); n2++; }
      }
    });
    _v68RenderShotList();
    $('svStatus').textContent = 'Batch matched ' + (n + n2) + ' shot(s) from Media Pool!';
  };
  $('svVidSel').onchange = function () {
    _v68LastVidId = this.value;
    var vm = mediaPool[this.value];
    if (vm) _v68AutoSelectShots('match', vm.name);
    _v68RenderShotList();
  };
  ['svSyncSel', 'svInInp', 'svOutInp', 'svBaseSel'].forEach(function (id) {
    $(id).onchange = _v68RenderShotList;
  });
  m.querySelectorAll('[data-svpick]').forEach(function (b) {
    b.onclick = function () {
      var vm = mediaPool[$('svVidSel').value];
      _v68AutoSelectShots(b.dataset.svpick, vm ? vm.name : '');
      _v68RenderShotList();
    };
  });
  $('svApplyBtn').onclick = _v68RunSync;
  return m;
}

async function _v68IngestDroppedVideo(file) {
  $('svStatus').textContent = 'Loading ' + file.name + '...';
  var before = new Set(Object.keys(mediaPool));
  await addFiles([file]);
  var nid = Object.keys(mediaPool).find(function (k) { return !before.has(k) && mediaPool[k].kind === 'video'; });
  if (!nid) { $('svStatus').textContent = 'That file is not a supported video.'; return; }
  _v68LastVidId = nid;
  _v68RefreshVidSelect(nid);
  _v68AutoSelectShots('match', mediaPool[nid].name);
  _v68RenderShotList();
  $('svStatus').textContent = 'Loaded ' + file.name + ' (' + (mediaPool[nid].dur || 0).toFixed(1) + 's) - matched shots pre-checked!';
}

function _v68RefreshVidSelect(preferId) {
  var vids = Object.values(mediaPool).filter(function (x) { return x.kind === 'video'; });
  var vs = $('svVidSel');
  vs.innerHTML = vids.length
    ? vids.map(function (v) { return '<option value="' + v.id + '">' + esc(v.name) + ' (' + (v.dur || 0).toFixed(1) + 's)</option>'; }).join('')
    : '<option value="">-- Upload or Drop a Video --</option>';
  if (preferId && mediaPool[preferId]) vs.value = preferId;
  else if (_v68LastVidId && mediaPool[_v68LastVidId]) vs.value = _v68LastVidId;
}

function _v68ComputeTrimMap(targets, vDur) {
  var mode = $('svSyncSel').value;
  var rInRaw = Math.max(0, +$('svInInp').value || 0);
  var rOutRaw = +$('svOutInp').value || 0;
  var rIn = rOutRaw > rInRaw ? clamp(rInRaw, 0, Math.max(0, vDur - 0.2)) : 0;
  var rOut = rOutRaw > rInRaw ? clamp(rOutRaw, rIn + 0.2, vDur) : vDur;
  var span = Math.max(0.2, rOut - rIn);
  var absBase = $('svBaseSel').value === 'abs';
  var t0 = targets.length ? targets[0].start : 0;
  var map = {};
  targets.forEach(function (sh, k) {
    var sDur = Math.max(0.2, sh.end - sh.start);
    if (mode === 'timeline') {
      var off = absBase ? sh.start : (sh.start - t0);
      var raw = rIn + off;
      map[sh.id] = clamp(raw, 0, Math.max(0, vDur - Math.min(sDur, 0.25)));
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

function _v68RenderShotList() {
  var box = $('svShotList'); if (!box) return;
  var vm = mediaPool[$('svVidSel').value];
  var vDur = vm ? Math.max(0.5, vm.dur || 1) : 10;
  var selected = state.shots.filter(function (s) { return Boolean(_v68CheckedIds[s.id]); });
  var tmap = _v68ComputeTrimMap(selected, vDur);
  var cntEl = $('svSelCnt'); if (cntEl) cntEl.textContent = String(selected.length);
  box.innerHTML = state.shots.map(function (sh) {
    var on = Boolean(_v68CheckedIds[sh.id]);
    var tVal = tmap[sh.id];
    var rightTxt = on ? (tVal === -1 ? 'auto scene' : ('trim ' + tVal.toFixed(2) + 's')) : (sh.start.toFixed(1) + '-' + sh.end.toFixed(1) + 's');
    return '<label class="sv-row ' + (on ? 'on' : '') + '">' +
      '<input type="checkbox" ' + (on ? 'checked' : '') + ' data-svsid="' + sh.id + '"/>' +
      '<b style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(sh.name) + '</b>' +
      '<span class="mut" style="font-size:.66rem">(' + sh.start.toFixed(1) + 's)</span>' +
      '<span class="sv-t">' + rightTxt + '</span></label>';
  }).join('');
  box.querySelectorAll('[data-svsid]').forEach(function (chk) {
    chk.onchange = function () {
      _v68CheckedIds[chk.dataset.svsid] = chk.checked;
      _v68RenderShotList();
    };
  });
}

function openSmartVideoModal() {
  _v68EnsureModal();
  _v68RefreshVidSelect(null);
  var vm = mediaPool[$('svVidSel').value];
  if (vm) _v68AutoSelectShots('match', vm.name);
  else _v68AutoSelectShots('empty', '');
  $('svAbcChk').checked = Boolean(state.syncMediaABC);
  _v68RenderShotList();
  $('svStatus').textContent = vm ? ('Ready: ' + vm.name + ' - review checked shots and click Lock Video Into Spots.') : 'Upload or drop a video to match it into your track spots.';
  $('svModal').classList.add('on');
}

async function _v68DetectSceneCuts(vid, rIn, rOut, wantCount, skipDark) {
  var vw = 64, vh = 36, c = document.createElement('canvas');
  c.width = vw; c.height = vh;
  var g = c.getContext('2d', { willReadFrequently: true });
  var span = Math.max(0.5, rOut - rIn);
  var samples = Math.min(90, Math.max(wantCount * 4, Math.round(span * 2)));
  var step = span / Math.max(1, samples);
  var prev = null, frames = [];
  for (var i = 0; i < samples; i++) {
    var t = clamp(rIn + i * step, 0, Math.max(0.01, (vid.duration || 1) - 0.08));
    await _asSeekFrame(vid, t);
    g.drawImage(vid, 0, 0, vw, vh);
    var d = g.getImageData(0, 0, vw, vh).data;
    var lum = 0, diff = 0, nPx = vw * vh;
    for (var p = 0; p < d.length; p += 4) {
      var br = (d[p] + d[p+1] + d[p+2]) / 3;
      lum += br;
      if (prev) diff += Math.abs(d[p] - prev[p]) + Math.abs(d[p+1] - prev[p+1]) + Math.abs(d[p+2] - prev[p+2]);
    }
    var avgLum = lum / nPx;
    var avgDiff = prev ? (diff / (nPx * 3)) : 999;
    prev = new Uint8ClampedArray(d);
    if (skipDark && avgLum < 16) continue;
    frames.push({ t: t, diff: avgDiff, lum: avgLum });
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

async function _v68RunSync() {
  var vidId = $('svVidSel').value;
  var vm = vidId && mediaPool[vidId];
  if (!vm || vm.kind !== 'video') { $('svStatus').textContent = 'Upload or pick a video first.'; return; }
  var targets = state.shots.filter(function (s) { return Boolean(_v68CheckedIds[s.id]); });
  if (!targets.length) { $('svStatus').textContent = 'Check at least 1 target shot.'; return; }

  var syncMode = $('svSyncSel').value;
  var fillMode = $('svFillSel').value;
  var muteVid = $('svMuteChk').checked;
  var skipDark = $('svDarkChk').checked;
  var applyABC = $('svAbcChk').checked;
  var vDur = Math.max(0.5, vm.dur || 1);
  var rInRaw = Math.max(0, +$('svInInp').value || 0);
  var rOutRaw = +$('svOutInp').value || 0;
  var rIn = rOutRaw > rInRaw ? clamp(rInRaw, 0, vDur - 0.2) : 0;
  var rOut = rOutRaw > rInRaw ? clamp(rOutRaw, rIn + 0.2, vDur) : vDur;

  $('svApplyBtn').disabled = true;
  pushUndo('Smart Video Sync');

  var pv = null;
  if (syncMode === 'scenes' || fillMode === 'stills' || fillMode === 'hybrid') {
    pv = document.createElement('video');
    pv.src = vm.url; pv.muted = true; pv.playsInline = true; pv.preload = 'auto';
    await new Promise(function (ok) { var tm = setTimeout(ok, 3000); pv.onloadedmetadata = pv.onerror = function () { clearTimeout(tm); ok(); }; });
  }

  var trimMap = _v68ComputeTrimMap(targets, vDur);
  var sceneTimes = [];
  if (syncMode === 'scenes' && pv) {
    $('svStatus').textContent = 'Scanning video for real scene cuts...';
    sceneTimes = await _v68DetectSceneCuts(pv, rIn, rOut, targets.length, skipDark);
  }

  for (var k = 0; k < targets.length; k++) {
    var sh = targets[k];
    var tPos = (syncMode === 'scenes' && sceneTimes[k] !== undefined) ? sceneTimes[k] : Math.max(0, trimMap[sh.id] || 0);
    var useStill = fillMode === 'stills' || (fillMode === 'hybrid' && k % 2 === 1);
    $('svStatus').textContent = 'Locking shot ' + (k + 1) + '/' + targets.length + ': ' + sh.name + '...';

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

  $('svApplyBtn').disabled = false;
  $('svModal').classList.remove('on');
  scheduleSave(); renderLib(); renderTimeline(); renderInsp(); reqRender();
  setStatus('Locked "' + vm.name + '" into ' + targets.length + ' shot(s)!');
}

/* Route Player Slice button + add obvious Video -> Shots button on Timeline bar */
openAutoSliceModal = openSmartVideoModal;
if ($('sliceBtn')) $('sliceBtn').onclick = openSmartVideoModal;

var _v68OrigRenderTLTools = renderTLTools;
renderTLTools = function () {
  _v68OrigRenderTLTools();
  var hBtn = $('tbAddHtml');
  if (hBtn && !$('tbSmartVidBtn')) {
    hBtn.insertAdjacentHTML('afterend', '<button class="btn-xs btn-gold" id="tbSmartVidBtn" title="Upload one video and auto-lock it into matching track spots">Video-&gt;Shots</button>');
    $('tbSmartVidBtn').onclick = openSmartVideoModal;
  }
};
/* PT_V69_OVERSCAN */
var _v69Alphas = [0.25, 0.4, 0.55, 0.7];
var _v69Rect = null;
var _v69Drag = null;
if (ui.overscanAlpha === undefined) ui.overscanAlpha = 0.4;
if (ui.overscan === undefined) ui.overscan = false;
