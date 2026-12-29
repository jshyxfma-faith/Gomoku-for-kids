'use strict';

(function (root) {
  var Wuziqi = root.Wuziqi = root.Wuziqi || {};
  var C = Wuziqi.Constants;
  var Board = Wuziqi.Board;

  var BLACK = C.BLACK;
  var WHITE = C.WHITE;

  var STONE_ANIM_MS = 240;
  var STAR_POINTS = {
    15: [[3, 3], [3, 11], [7, 7], [11, 3], [11, 11]],
    13: [[3, 3], [3, 9], [6, 6], [9, 3], [9, 9]]
  };

  var VALID_CONFIRM_MODES = { auto: true, on: true, off: true };

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function normCoord(pt) {
    if (!pt) return null;
    if (Array.isArray(pt) && pt.length >= 2 && typeof pt[0] === 'number' && typeof pt[1] === 'number') {
      return { row: pt[0], col: pt[1] };
    }
    if (typeof pt.row === 'number' && typeof pt.col === 'number') {
      return { row: pt.row, col: pt.col };
    }
    return null;
  }

  function normLine(pts) {
    if (!Array.isArray(pts)) return [];
    var out = [];
    for (var i = 0; i < pts.length; i++) {
      var n = normCoord(pts[i]);
      if (n) out.push(n);
    }
    return out;
  }

  function nowMs() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  function emptyOverlays() {
    return {
      winLine: null,
      coachCompare: null,
      dangerLines: [],
      jumpArcs: [],
      forkBeams: [],
      focusSpot: null,
      telescope: null,
      hintBox: null
    };
  }

  function detectCoarsePointer() {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      try {
        if (window.matchMedia('(pointer: coarse)').matches) {
          return true;
        }
      } catch (err) {
        // Ignore matchMedia errors in restricted environments
      }
    }
    if (typeof navigator !== 'undefined' && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 0) {
      return true;
    }
    return false;
  }

  // Deterministic PRNG for organic wood-grain curves that stay stable across resizes
  function createRng(seed) {
    var s = seed | 0;
    return function () {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return ((s >>> 0) / 4294967296);
    };
  }

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    var radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function BoardView(canvasEl, options) {
    var opts = options || {};
    this._canvas = canvasEl || null;
    this._ctx = this._canvas && typeof this._canvas.getContext === 'function'
      ? this._canvas.getContext('2d')
      : null;

    this._onCommitMove = typeof opts.onCommitMove === 'function' ? opts.onCommitMove : null;
    this._onPreviewChange = typeof opts.onPreviewChange === 'function' ? opts.onPreviewChange : null;

    this._board = null;
    this._boardSize = 15;
    this._interactive = true;
    this._currentColor = BLACK;
    this._confirmMode = VALID_CONFIRM_MODES[opts.confirmMode] ? opts.confirmMode : 'auto';
    this._showCoords = opts.showCoords !== undefined ? !!opts.showCoords : true;
    this._showMoveNumbers = !!opts.showMoveNumbers;

    this._lastPointerWasTouch = detectCoarsePointer();
    this._hover = null;
    this._pendingMove = null;
    this._overlays = emptyOverlays();
    this._stoneAnims = [];

    this._sizePx = 0;
    this._dpr = 1;
    this._pad = 0;
    this._cell = 0;
    this._stoneR = 0;

    this._woodCanvas = null;
    this._woodKey = '';
    this._rafId = null;
    this._destroyed = false;
    this._resizeObserver = null;

    this._boundPointerMove = this._handlePointerMove.bind(this);
    this._boundPointerDown = this._handlePointerDown.bind(this);
    this._boundPointerLeave = this._handlePointerLeave.bind(this);
    this._boundPointerCancel = this._handlePointerCancel.bind(this);
    this._boundWindowResize = this.resize.bind(this);
    this._boundTick = this._tick.bind(this);

    this._bindEvents();
    this.resize();
  }

  BoardView.prototype._bindEvents = function () {
    if (!this._canvas) return;
    if (typeof this._canvas.addEventListener === 'function') {
      this._canvas.addEventListener('pointermove', this._boundPointerMove);
      this._canvas.addEventListener('pointerdown', this._boundPointerDown);
      this._canvas.addEventListener('pointerleave', this._boundPointerLeave);
      this._canvas.addEventListener('pointercancel', this._boundPointerCancel);
    }

    var target = this._canvas.parentElement || this._canvas;
    if (typeof ResizeObserver !== 'undefined' && target) {
      var self = this;
      this._resizeObserver = new ResizeObserver(function () {
        if (!self._destroyed) {
          self.resize();
        }
      });
      this._resizeObserver.observe(target);
    } else if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('resize', this._boundWindowResize);
    }
  };

  BoardView.prototype.destroy = function () {
    if (this._destroyed) return;
    this._destroyed = true;
    this._stopLoop();

    if (this._canvas && typeof this._canvas.removeEventListener === 'function') {
      this._canvas.removeEventListener('pointermove', this._boundPointerMove);
      this._canvas.removeEventListener('pointerdown', this._boundPointerDown);
      this._canvas.removeEventListener('pointerleave', this._boundPointerLeave);
      this._canvas.removeEventListener('pointercancel', this._boundPointerCancel);
    }

    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    } else if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('resize', this._boundWindowResize);
    }

    this._woodCanvas = null;
    this._board = null;
    this._canvas = null;
    this._ctx = null;
    this._onCommitMove = null;
    this._onPreviewChange = null;
  };

  BoardView.prototype.setBoard = function (board) {
    this._board = board || null;
    var nextSize = board && board.size ? board.size : 15;
    var sizeChanged = nextSize !== this._boardSize;
    this._boardSize = nextSize;

    if (this._pendingMove) {
      if (sizeChanged || !this._board || !this._board.isEmpty(this._pendingMove.row, this._pendingMove.col)) {
        this._clearPendingMoveInternal(true);
      }
    }

    if (sizeChanged) {
      this._hover = null;
      this._stoneAnims = [];
      this._updateMetrics();
    }
    this._requestRender();
  };

  BoardView.prototype.setInteractive = function (bool) {
    var next = !!bool;
    if (this._interactive === next) return;
    this._interactive = next;
    if (!next) {
      this._hover = null;
      this._clearPendingMoveInternal(true);
    }
    this._requestRender();
  };

  BoardView.prototype.setCurrentColor = function (color) {
    if (color === BLACK || color === WHITE) {
      this._currentColor = color;
      this._requestRender();
    }
  };

  BoardView.prototype.setConfirmMode = function (mode) {
    if (!VALID_CONFIRM_MODES[mode]) {
      return;
    }
    this._confirmMode = mode;
    if (mode === 'off' && this._pendingMove) {
      this._clearPendingMoveInternal(true);
    }
    this._requestRender();
  };

  BoardView.prototype.isConfirmActive = function () {
    if (this._confirmMode === 'on') return true;
    if (this._confirmMode === 'off') return false;
    return !!this._lastPointerWasTouch;
  };

  BoardView.prototype.confirmPendingMove = function () {
    if (!this._interactive || !this._board || !this._pendingMove) {
      return false;
    }
    var r = this._pendingMove.row;
    var c = this._pendingMove.col;
    if (!this._board.isEmpty(r, c)) {
      this._clearPendingMoveInternal(true);
      this._requestRender();
      return false;
    }
    this._clearPendingMoveInternal(true);
    if (this._onCommitMove) {
      this._onCommitMove(r, c);
    }
    this._requestRender();
    return true;
  };

  BoardView.prototype.clearPendingMove = function () {
    if (this._clearPendingMoveInternal(true)) {
      this._requestRender();
    }
  };

  BoardView.prototype._clearPendingMoveInternal = function (notify) {
    if (!this._pendingMove) return false;
    this._pendingMove = null;
    if (notify && this._onPreviewChange) {
      this._onPreviewChange(null);
    }
    return true;
  };

  BoardView.prototype.setOptions = function (opts) {
    if (!opts || typeof opts !== 'object') return;
    var metricsChanged = false;
    if (opts.showCoords !== undefined) {
      var nextCoords = !!opts.showCoords;
      if (nextCoords !== this._showCoords) {
        this._showCoords = nextCoords;
        metricsChanged = true;
      }
    }
    if (opts.showMoveNumbers !== undefined) {
      this._showMoveNumbers = !!opts.showMoveNumbers;
    }
    if (metricsChanged) {
      this._updateMetrics();
    }
    this._requestRender();
  };

  BoardView.prototype.setOverlays = function (overlays) {
    var src = overlays || {};
    var normalized = emptyOverlays();

    if (Array.isArray(src.winLine) && src.winLine.length > 0) {
      var wl = normLine(src.winLine);
      normalized.winLine = wl.length > 0 ? wl : null;
    }

    if (src.coachCompare && typeof src.coachCompare === 'object') {
      var childPt = normCoord(src.coachCompare.childMove);
      var bestPt = normCoord(src.coachCompare.bestMove);
      if (childPt || bestPt) {
        normalized.coachCompare = {
          childMove: childPt,
          bestMove: bestPt
        };
      }
    }

    if (Array.isArray(src.dangerLines)) {
      for (var d = 0; d < src.dangerLines.length; d++) {
        var dl = normLine(src.dangerLines[d]);
        if (dl.length > 0) normalized.dangerLines.push(dl);
      }
    }

    if (Array.isArray(src.jumpArcs)) {
      for (var j = 0; j < src.jumpArcs.length; j++) {
        var arc = src.jumpArcs[j];
        if (!arc) continue;
        var from = normCoord(arc.from);
        var skip = normCoord(arc.skip);
        var to = normCoord(arc.to);
        if (from && skip && to) {
          normalized.jumpArcs.push({ from: from, skip: skip, to: to });
        }
      }
    }

    if (Array.isArray(src.forkBeams)) {
      for (var f = 0; f < src.forkBeams.length; f++) {
        var fb = normLine(src.forkBeams[f]);
        if (fb.length > 0) normalized.forkBeams.push(fb);
      }
    }

    if (src.focusSpot) {
      normalized.focusSpot = normCoord(src.focusSpot);
    }

    if (src.telescope && typeof src.telescope === 'object') {
      var dPts = [];
      var gPts = [];
      if (Array.isArray(src.telescope.dangerPoints)) {
        for (var i = 0; i < src.telescope.dangerPoints.length; i++) {
          var rawD = src.telescope.dangerPoints[i];
          var dc = normCoord(rawD);
          if (dc) {
            dPts.push({
              row: dc.row,
              col: dc.col,
              severity: (rawD && rawD.severity) || 'high',
              line: rawD && Array.isArray(rawD.line) ? normLine(rawD.line) : []
            });
          }
        }
      }
      if (Array.isArray(src.telescope.goodPoints)) {
        for (var k = 0; k < src.telescope.goodPoints.length; k++) {
          var rawG = src.telescope.goodPoints[k];
          var gc = normCoord(rawG);
          if (gc) {
            gPts.push({
              row: gc.row,
              col: gc.col,
              tag: (rawG && rawG.tag) || 'GOOD_SPOT',
              score: rawG && typeof rawG.score === 'number' ? rawG.score : 0
            });
          }
        }
      }
      if (dPts.length > 0 || gPts.length > 0) {
        normalized.telescope = { dangerPoints: dPts, goodPoints: gPts };
      }
    }

    if (src.hintBox && typeof src.hintBox === 'object') {
      var hb = src.hintBox;
      if (
        typeof hb.rMin === 'number' && typeof hb.rMax === 'number' &&
        typeof hb.cMin === 'number' && typeof hb.cMax === 'number'
      ) {
        normalized.hintBox = {
          rMin: Math.min(hb.rMin, hb.rMax),
          rMax: Math.max(hb.rMin, hb.rMax),
          cMin: Math.min(hb.cMin, hb.cMax),
          cMax: Math.max(hb.cMin, hb.cMax)
        };
      }
    }

    this._overlays = normalized;
    this._requestRender();
  };

  BoardView.prototype.clearOverlays = function () {
    this._overlays = emptyOverlays();
    this._requestRender();
  };

  BoardView.prototype.animateStone = function (r, c) {
    if (typeof r !== 'number' || typeof c !== 'number') return;
    this._stoneAnims.push({ row: r, col: c, start: nowMs() });
    if (this._stoneAnims.length > 16) {
      this._stoneAnims.shift();
    }
    this._requestRender();
  };

  BoardView.prototype.resize = function () {
    if (this._destroyed || !this._canvas) return;
    var parent = this._canvas.parentElement;
    var targetW = 0;
    var targetH = 0;

    if (parent && typeof parent.getBoundingClientRect === 'function') {
      var pr = parent.getBoundingClientRect();
      var padX = 0;
      var padY = 0;
      if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
        var cs = window.getComputedStyle(parent);
        padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) +
          (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
        padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0) +
          (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
      }
      targetW = pr.width - padX;
      targetH = pr.height - padY;
    }

    if (targetW <= 0 && typeof this._canvas.getBoundingClientRect === 'function') {
      var cr = this._canvas.getBoundingClientRect();
      targetW = cr.width;
      targetH = cr.height;
    }

    var side = targetH > 0 ? Math.min(targetW, targetH) : targetW;
    if (!side || side <= 0) {
      side = 480;
    }
    side = Math.floor(side);
    var dpr = (typeof window !== 'undefined' && window.devicePixelRatio) ? window.devicePixelRatio : 1;
    dpr = clamp(dpr, 1, 3);

    if (side === this._sizePx && dpr === this._dpr) {
      return;
    }

    this._sizePx = side;
    this._dpr = dpr;

    this._canvas.style.width = side + 'px';
    this._canvas.style.height = side + 'px';
    this._canvas.width = Math.round(side * dpr);
    this._canvas.height = Math.round(side * dpr);

    this._updateMetrics();
    this._renderNow(nowMs());
  };

  BoardView.prototype._updateMetrics = function () {
    var sizePx = this._sizePx;
    var n = this._boardSize;
    if (sizePx <= 0 || n < 5) return;

    this._pad = this._showCoords
      ? Math.max(28, Math.round(sizePx * 0.074))
      : Math.max(14, Math.round(sizePx * 0.044));

    var span = Math.max(40, sizePx - this._pad * 2);
    this._cell = span / (n - 1);
    this._stoneR = this._cell * 0.455;
    this._woodKey = '';
  };

  BoardView.prototype._toXY = function (r, c) {
    return {
      x: this._pad + c * this._cell,
      y: this._pad + r * this._cell
    };
  };

  BoardView.prototype._hitTest = function (clientX, clientY, isTouch) {
    if (!this._canvas || !this._board || typeof this._canvas.getBoundingClientRect !== 'function') {
      return null;
    }
    var rect = this._canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;

    var x = (clientX - rect.left) * (this._sizePx / rect.width);
    var y = (clientY - rect.top) * (this._sizePx / rect.height);
    var c = Math.round((x - this._pad) / this._cell);
    var r = Math.round((y - this._pad) / this._cell);

    if (!this._board.inBounds(r, c)) {
      return null;
    }

    var center = this._toXY(r, c);
    var dx = x - center.x;
    var dy = y - center.y;
    var maxDist = this._cell * (isTouch ? 0.62 : 0.49);
    if (dx * dx + dy * dy > maxDist * maxDist) {
      return null;
    }

    return { row: r, col: c };
  };

  BoardView.prototype._handlePointerMove = function (e) {
    if (this._destroyed || !this._interactive || !this._board) return;
    if (e.pointerType !== 'mouse') {
      return;
    }
    this._lastPointerWasTouch = false;

    var hit = this._hitTest(e.clientX, e.clientY, false);
    if (hit && !this._board.isEmpty(hit.row, hit.col)) {
      hit = null;
    }

    var changed = (!hit && this._hover) ||
      (hit && !this._hover) ||
      (hit && this._hover && (hit.row !== this._hover.row || hit.col !== this._hover.col));

    if (changed) {
      this._hover = hit;
      this._requestRender();
    }
  };

  BoardView.prototype._handlePointerLeave = function () {
    if (this._hover) {
      this._hover = null;
      this._requestRender();
    }
  };

  BoardView.prototype._handlePointerCancel = function () {
    if (this._hover) {
      this._hover = null;
      this._requestRender();
    }
  };

  BoardView.prototype._handlePointerDown = function (e) {
    if (this._destroyed) return;
    var isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
    if (!isTouch && typeof e.button === 'number' && e.button !== 0) {
      return;
    }
    if (isTouch && e.cancelable && typeof e.preventDefault === 'function') {
      e.preventDefault();
    }

    this._lastPointerWasTouch = isTouch;
    if (!this._interactive || !this._board) {
      return;
    }

    var hit = this._hitTest(e.clientX, e.clientY, isTouch);
    if (!hit || !this._board.isEmpty(hit.row, hit.col)) {
      if (this._clearPendingMoveInternal(true)) {
        this._requestRender();
      }
      return;
    }

    var useConfirm = this.isConfirmActive();
    if (!useConfirm) {
      this._clearPendingMoveInternal(true);
      this._hover = null;
      if (this._onCommitMove) {
        this._onCommitMove(hit.row, hit.col);
      }
      this._requestRender();
      return;
    }

    if (this._pendingMove && this._pendingMove.row === hit.row && this._pendingMove.col === hit.col) {
      this._clearPendingMoveInternal(true);
      this._hover = null;
      if (this._onCommitMove) {
        this._onCommitMove(hit.row, hit.col);
      }
      this._requestRender();
      return;
    }

    var label = Board.toCoordLabel(hit.row, hit.col, this._board.size);
    this._pendingMove = { row: hit.row, col: hit.col, label: label };
    if (this._onPreviewChange) {
      this._onPreviewChange({ row: hit.row, col: hit.col, label: label });
    }
    this._requestRender();
  };

  BoardView.prototype._hasAnimatedContent = function () {
    if (this._stoneAnims.length > 0) return true;
    if (this._pendingMove) return true;
    var ov = this._overlays;
    if (!ov) return false;
    return !!(
      ov.winLine ||
      ov.coachCompare ||
      (ov.dangerLines && ov.dangerLines.length > 0) ||
      (ov.jumpArcs && ov.jumpArcs.length > 0) ||
      (ov.forkBeams && ov.forkBeams.length > 0) ||
      ov.focusSpot ||
      ov.telescope ||
      ov.hintBox
    );
  };

  BoardView.prototype._requestRender = function () {
    if (this._destroyed || !this._ctx) return;
    this._renderNow(nowMs());
    if (this._hasAnimatedContent()) {
      this._startLoop();
    } else {
      this._stopLoop();
    }
  };

  BoardView.prototype._startLoop = function () {
    if (this._rafId !== null || this._destroyed) return;
    if (typeof requestAnimationFrame !== 'function') return;
    this._rafId = requestAnimationFrame(this._boundTick);
  };

  BoardView.prototype._stopLoop = function () {
    if (this._rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this._rafId);
    }
    this._rafId = null;
  };

  BoardView.prototype._tick = function () {
    this._rafId = null;
    if (this._destroyed || !this._ctx) return;
    var now = nowMs();
    this._renderNow(now);
    if (this._hasAnimatedContent()) {
      this._startLoop();
    }
  };

  BoardView.prototype._buildWoodKey = function () {
    return this._sizePx + '|' + this._dpr + '|' + this._boardSize + '|' + (this._showCoords ? '1' : '0');
  };

  BoardView.prototype._ensureWoodCache = function () {
    var key = this._buildWoodKey();
    if (this._woodCanvas && this._woodKey === key) {
      return this._woodCanvas;
    }
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
      return null;
    }

    var off = document.createElement('canvas');
    off.width = Math.round(this._sizePx * this._dpr);
    off.height = Math.round(this._sizePx * this._dpr);
    var octx = off.getContext('2d');
    if (!octx) return null;

    octx.setTransform(this._dpr, 0, 0, this._dpr, 0, 0);
    this._paintBoardSurface(octx);

    this._woodCanvas = off;
    this._woodKey = key;
    return off;
  };

  BoardView.prototype._paintBoardSurface = function (ctx) {
    var sizePx = this._sizePx;
    var n = this._boardSize;
    var pad = this._pad;
    var cell = this._cell;
    var span = (n - 1) * cell;
    var rCorner = Math.max(8, Math.round(sizePx * 0.022));

    // Rounded warm Kaya wooden slab
    ctx.save();
    drawRoundedRectPath(ctx, 0, 0, sizePx, sizePx, rCorner);
    ctx.clip();

    var bgGrad = ctx.createLinearGradient(0, 0, sizePx, sizePx);
    bgGrad.addColorStop(0, '#ECCE96');
    bgGrad.addColorStop(0.42, '#E2B770');
    bgGrad.addColorStop(0.76, '#DDA95F');
    bgGrad.addColorStop(1, '#D29C50');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, sizePx, sizePx);

    // Subtle organic horizontal wood grain curves
    var rng = createRng(20260708 + n * 31);
    var grainCount = Math.max(28, Math.round(sizePx / 12));
    for (var i = 0; i < grainCount; i++) {
      var yBase = (i / grainCount) * sizePx + (rng() - 0.5) * 14;
      var amp1 = 2 + rng() * 5.5;
      var amp2 = 1.5 + rng() * 4;
      var phase = rng() * Math.PI * 2;
      var isLight = rng() > 0.68;

      ctx.beginPath();
      ctx.moveTo(-10, yBase);
      ctx.bezierCurveTo(
        sizePx * 0.30, yBase + Math.sin(phase) * amp1,
        sizePx * 0.70, yBase - Math.cos(phase * 1.3) * amp2,
        sizePx + 10, yBase + Math.sin(phase + 1.1) * amp1 * 0.7
      );
      ctx.strokeStyle = isLight
        ? 'rgba(255, 244, 214, ' + (0.07 + rng() * 0.07).toFixed(3) + ')'
        : 'rgba(130, 84, 34, ' + (0.045 + rng() * 0.055).toFixed(3) + ')';
      ctx.lineWidth = isLight ? (0.8 + rng() * 1.8) : (0.7 + rng() * 2.2);
      ctx.stroke();
    }

    // Soft distant wood grain rings for warmth
    for (var k = 0; k < 2; k++) {
      var kx = sizePx * (k === 0 ? 0.16 : 0.86);
      var ky = sizePx * (k === 0 ? 0.82 : 0.20);
      for (var ring = 1; ring <= 4; ring++) {
        ctx.beginPath();
        ctx.ellipse(kx, ky, sizePx * (0.06 + ring * 0.045), sizePx * (0.015 + ring * 0.011), k === 0 ? -0.05 : 0.04, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(128, 82, 32, ' + (0.055 - ring * 0.008).toFixed(3) + ')';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    }

    // Inner warm bevel glow & recessed shade
    drawRoundedRectPath(ctx, 1, 1, sizePx - 2, sizePx - 2, rCorner);
    ctx.strokeStyle = 'rgba(255, 250, 232, 0.55)';
    ctx.lineWidth = 3;
    ctx.stroke();

    drawRoundedRectPath(ctx, 0.75, 0.75, sizePx - 1.5, sizePx - 1.5, rCorner);
    ctx.strokeStyle = 'rgba(124, 82, 32, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();

    // Subtle crisp gridlines snapped to device pixels (crisp on both 1x & 2x Retina)
    var dpr = this._dpr;
    var snap = function (val) {
      return Math.round(val * dpr) / dpr;
    };

    ctx.save();
    for (var idx = 0; idx < n; idx++) {
      var isEdge = idx === 0 || idx === n - 1;
      var lw = isEdge ? 1.5 : 1;
      var devLw = Math.max(1, Math.round(lw * dpr));
      var offset = (devLw % 2 === 1) ? 0.5 / dpr : 0;
      var linePos = snap(pad + idx * cell) + offset;

      ctx.strokeStyle = isEdge ? 'rgba(72, 46, 18, 0.88)' : 'rgba(90, 62, 27, 0.78)';
      ctx.lineWidth = devLw / dpr;

      // Horizontal line
      ctx.beginPath();
      ctx.moveTo(snap(pad), linePos);
      ctx.lineTo(snap(pad + span), linePos);
      ctx.stroke();

      // Vertical line
      ctx.beginPath();
      ctx.moveTo(linePos, snap(pad));
      ctx.lineTo(linePos, snap(pad + span));
      ctx.stroke();
    }

    // Star points (Hoshi / Tengen)
    var stars = STAR_POINTS[n] || [];
    var starR = clamp(cell * 0.115, 2.5, 4.8);
    ctx.fillStyle = '#4A3114';
    for (var s = 0; s < stars.length; s++) {
      var sx = snap(pad + stars[s][1] * cell) + (dpr === 1 ? 0.5 : 0);
      var sy = snap(pad + stars[s][0] * cell) + (dpr === 1 ? 0.5 : 0);
      ctx.beginPath();
      ctx.arc(sx, sy, starR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Coordinates (A–O / 1–15; row 0 is top label = n, bottom label = 1)
    if (this._showCoords) {
      var fontSize = clamp(Math.floor(pad * 0.34), 9, 13);
      var edgeOffset = Math.max(fontSize * 0.8, (pad - this._stoneR) * 0.52);

      ctx.font = '600 ' + fontSize + 'px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(94, 62, 24, 0.86)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (var c = 0; c < n; c++) {
        var colChar = String.fromCharCode(65 + c);
        var cx = pad + c * cell;
        ctx.fillText(colChar, cx, edgeOffset);
        ctx.fillText(colChar, cx, sizePx - edgeOffset);
      }

      for (var r = 0; r < n; r++) {
        var rowLabel = String(n - r);
        var ry = pad + r * cell;
        ctx.fillText(rowLabel, edgeOffset, ry);
        ctx.fillText(rowLabel, sizePx - edgeOffset, ry);
      }
    }

    ctx.restore();
  };

  BoardView.prototype._renderNow = function (now) {
    if (!this._ctx || this._sizePx <= 0) return;
    var ctx = this._ctx;
    var dpr = this._dpr;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this._sizePx, this._sizePx);

    // 1. Cached wooden board surface + grid + coords
    var wood = this._ensureWoodCache();
    if (wood) {
      ctx.drawImage(wood, 0, 0, this._sizePx, this._sizePx);
    } else {
      this._paintBoardSurface(ctx);
    }

    var pulse = 0.5 + 0.5 * Math.sin(now / 260);
    var ov = this._overlays;

    // 2. Under-stone pedagogical guides (hint box & telescope halos)
    if (ov.hintBox) {
      this._drawHintBox(ctx, ov.hintBox, now);
    }
    if (ov.telescope) {
      this._drawTelescopeUnderlay(ctx, ov.telescope, pulse);
    }

    // 3. Stones + move numbers + last-move indicator
    this._pruneStoneAnims(now);
    this._drawStones(ctx, now);

    // 4. Over-stone tactical visual overlays
    if (ov.dangerLines && ov.dangerLines.length > 0) {
      this._drawDangerLines(ctx, ov.dangerLines, pulse);
    }
    if (ov.forkBeams && ov.forkBeams.length > 0) {
      this._drawForkBeams(ctx, ov.forkBeams, pulse);
    }
    if (ov.jumpArcs && ov.jumpArcs.length > 0) {
      this._drawJumpArcs(ctx, ov.jumpArcs, now, pulse);
    }
    if (ov.telescope) {
      this._drawTelescopeBadges(ctx, ov.telescope, pulse);
    }
    if (ov.focusSpot) {
      this._drawFocusSpot(ctx, ov.focusSpot, pulse);
    }
    if (ov.winLine && ov.winLine.length > 0) {
      this._drawWinLine(ctx, ov.winLine, pulse);
    }
    if (ov.coachCompare) {
      this._drawCoachCompare(ctx, ov.coachCompare, pulse);
    }

    // 5. Desktop hover ghost / Touch confirm preview
    if (this._interactive && this._board) {
      if (this._pendingMove && this._board.isEmpty(this._pendingMove.row, this._pendingMove.col)) {
        this._drawTouchPreview(ctx, this._pendingMove, pulse);
      } else if (this._hover && this._board.isEmpty(this._hover.row, this._hover.col) && !this.isConfirmActive()) {
        this._drawHoverGhost(ctx, this._hover);
      } else if (this._hover && this._board.isEmpty(this._hover.row, this._hover.col) && this._confirmMode === 'on') {
        this._drawHoverReticle(ctx, this._hover);
      }
    }

    ctx.restore();
  };

  BoardView.prototype._pruneStoneAnims = function (now) {
    if (this._stoneAnims.length === 0) return;
    var alive = [];
    for (var i = 0; i < this._stoneAnims.length; i++) {
      if (now - this._stoneAnims[i].start < STONE_ANIM_MS) {
        alive.push(this._stoneAnims[i]);
      }
    }
    this._stoneAnims = alive;
  };

  BoardView.prototype._getStoneAnimProgress = function (r, c, now) {
    for (var i = this._stoneAnims.length - 1; i >= 0; i--) {
      var a = this._stoneAnims[i];
      if (a.row === r && a.col === c) {
        return clamp((now - a.start) / STONE_ANIM_MS, 0, 1);
      }
    }
    return -1;
  };

  BoardView.prototype._drawStones = function (ctx, now) {
    if (!this._board) return;
    var board = this._board;
    var n = board.size;
    var cells = board.cells;
    var history = board.history;
    var lastMove = history.length > 0 ? history[history.length - 1] : null;

    var moveNumMap = null;
    if (this._showMoveNumbers && history.length > 0) {
      moveNumMap = new Int16Array(n * n);
      for (var h = 0; h < history.length; h++) {
        var hm = history[h];
        moveNumMap[hm.row * n + hm.col] = h + 1;
      }
    }

    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        var color = cells[r * n + c];
        if (color !== BLACK && color !== WHITE) continue;

        var pos = this._toXY(r, c);
        var animT = this._getStoneAnimProgress(r, c, now);
        var scale = 1;

        if (animT >= 0) {
          // Subtle elastic pop-in curve
          var sEase = 1 - Math.pow(1 - animT, 3);
          scale = animT < 0.65
            ? 0.58 + (sEase / (1 - Math.pow(0.35, 3))) * 0.49
            : 1.07 - ((animT - 0.65) / 0.35) * 0.07;

          // Expanding warm ripple ring
          var ripR = this._stoneR * (0.85 + animT * 1.05);
          var ripAlpha = (1 - animT) * 0.52;
          ctx.save();
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, ripR, 0, Math.PI * 2);
          ctx.strokeStyle = color === BLACK
            ? 'rgba(255, 240, 198, ' + ripAlpha.toFixed(3) + ')'
            : 'rgba(130, 88, 36, ' + (ripAlpha * 0.85).toFixed(3) + ')';
          ctx.lineWidth = Math.max(1.5, this._cell * 0.065) * (1 - animT * 0.4);
          ctx.stroke();
          ctx.restore();
        }

        this._drawStoneGlyph(ctx, pos.x, pos.y, this._stoneR * scale, color, 1);

        var isLast = lastMove && lastMove.row === r && lastMove.col === c;
        if (moveNumMap) {
          var mNum = moveNumMap[r * n + c];
          if (mNum > 0) {
            if (isLast) {
              ctx.save();
              ctx.beginPath();
              ctx.arc(pos.x, pos.y, this._stoneR * scale * 0.86, 0, Math.PI * 2);
              ctx.strokeStyle = '#E84D3D';
              ctx.lineWidth = Math.max(2, this._cell * 0.06);
              ctx.stroke();
              ctx.restore();
            }
            ctx.save();
            var digitFont = Math.max(8, Math.floor(this._stoneR * (mNum >= 100 ? 0.72 : 0.88)));
            ctx.font = '700 ' + digitFont + 'px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = color === BLACK ? '#FAF6EE' : '#2F2A24';
            ctx.fillText(String(mNum), pos.x, pos.y + 0.5);
            ctx.restore();
          }
        } else if (isLast) {
          var dotR = clamp(this._stoneR * 0.25, 2.5, 4.6);
          ctx.save();
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, dotR + 1, 0, Math.PI * 2);
          ctx.fillStyle = color === BLACK ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.9)';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, dotR, 0, Math.PI * 2);
          ctx.fillStyle = '#E84D3D';
          ctx.fill();
          ctx.restore();
        }
      }
    }
  };

  BoardView.prototype._drawStoneGlyph = function (ctx, x, y, r, color, alpha) {
    if (r <= 1) return;
    ctx.save();
    ctx.globalAlpha = alpha;

    // Soft grounded shadow
    if (alpha >= 0.65) {
      var shX = x + r * 0.14;
      var shY = y + r * 0.20;
      var shGrad = ctx.createRadialGradient(shX, shY, r * 0.15, shX, shY, r * 1.18);
      shGrad.addColorStop(0, 'rgba(42, 26, 8, 0.34)');
      shGrad.addColorStop(0.65, 'rgba(42, 26, 8, 0.14)');
      shGrad.addColorStop(1, 'rgba(42, 26, 8, 0)');
      ctx.fillStyle = shGrad;
      ctx.beginPath();
      ctx.arc(shX, shY, r * 1.18, 0, Math.PI * 2);
      ctx.fill();
    }

    var gx = x - r * 0.28;
    var gy = y - r * 0.32;
    var grad = ctx.createRadialGradient(gx, gy, r * 0.08, x, y, r * 1.05);

    if (color === BLACK) {
      grad.addColorStop(0, '#5A606B');
      grad.addColorStop(0.32, '#272A32');
      grad.addColorStop(0.75, '#121419');
      grad.addColorStop(1, '#07080B');
    } else {
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.55, '#F5F1E9');
      grad.addColorStop(0.88, '#E0D9CA');
      grad.addColorStop(1, '#C9BFB0');
    }

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Subtle crisp rim
    ctx.lineWidth = Math.max(0.75, r * 0.055);
    ctx.strokeStyle = color === BLACK ? 'rgba(255, 255, 255, 0.09)' : 'rgba(110, 86, 56, 0.34)';
    ctx.stroke();

    // Soft tactile specular kiss
    ctx.beginPath();
    ctx.ellipse(x - r * 0.28, y - r * 0.30, r * 0.24, r * 0.15, -0.55, 0, Math.PI * 2);
    ctx.fillStyle = color === BLACK ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.65)';
    ctx.fill();

    ctx.restore();
  };

  BoardView.prototype._drawHintBox = function (ctx, hb, now) {
    var topLeft = this._toXY(hb.rMin, hb.cMin);
    var botRight = this._toXY(hb.rMax, hb.cMax);
    var inset = this._cell * 0.48;
    var x = clamp(topLeft.x - inset, 4, this._sizePx - 8);
    var y = clamp(topLeft.y - inset, 4, this._sizePx - 8);
    var w = clamp(botRight.x + inset, 8, this._sizePx - 4) - x;
    var h = clamp(botRight.y + inset, 8, this._sizePx - 4) - y;
    var r = Math.max(10, this._cell * 0.36);

    ctx.save();
    drawRoundedRectPath(ctx, x, y, w, h, r);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.11)';
    ctx.fill();

    ctx.strokeStyle = 'rgba(217, 119, 6, 0.88)';
    ctx.lineWidth = Math.max(2.5, this._cell * 0.085);
    ctx.setLineDash([Math.max(7, this._cell * 0.24), Math.max(5, this._cell * 0.16)]);
    ctx.lineDashOffset = -(now / 42);
    ctx.stroke();
    ctx.restore();
  };

  BoardView.prototype._drawTelescopeUnderlay = function (ctx, tel, pulse) {
    ctx.save();

    // Soft danger threat lines beneath badges
    for (var i = 0; i < tel.dangerPoints.length; i++) {
      var dp = tel.dangerPoints[i];
      if (!this._board || !this._board.inBounds(dp.row, dp.col)) continue;
      if (dp.line && dp.line.length >= 2) {
        var a = this._toXY(dp.line[0].row, dp.line[0].col);
        var b = this._toXY(dp.line[dp.line.length - 1].row, dp.line[dp.line.length - 1].col);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = dp.severity === 'critical'
          ? 'rgba(220, 76, 70, ' + (0.24 + pulse * 0.12).toFixed(3) + ')'
          : 'rgba(234, 88, 12, ' + (0.16 + pulse * 0.08).toFixed(3) + ')';
        ctx.lineWidth = this._stoneR * 1.15;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    }

    // Soft emerald glow halos for good intersections
    for (var g = 0; g < tel.goodPoints.length; g++) {
      var gp = tel.goodPoints[g];
      if (!this._board || !this._board.inBounds(gp.row, gp.col)) continue;
      var pos = this._toXY(gp.row, gp.col);
      var glowR = this._stoneR * (0.98 + pulse * 0.14);
      var grad = ctx.createRadialGradient(pos.x, pos.y, 2, pos.x, pos.y, glowR);
      var boost = g < 2 ? 0.36 : 0.24;
      grad.addColorStop(0, 'rgba(46, 139, 87, ' + (boost + pulse * 0.1).toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(46, 139, 87, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, glowR, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  };

  BoardView.prototype._drawTelescopeBadges = function (ctx, tel, pulse) {
    ctx.save();

    // Danger pulsing crimson rings + '!' marker
    for (var i = 0; i < tel.dangerPoints.length; i++) {
      var dp = tel.dangerPoints[i];
      if (!this._board || !this._board.inBounds(dp.row, dp.col)) continue;
      var pos = this._toXY(dp.row, dp.col);
      var isCritical = dp.severity === 'critical';
      var isMedium = dp.severity === 'medium';
      var ringR = this._stoneR * (0.72 + pulse * 0.12);

      ctx.beginPath();
      ctx.arc(pos.x, pos.y, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = isCritical ? '#DC2626' : (isMedium ? '#EA580C' : '#DC4C46');
      ctx.lineWidth = Math.max(2, this._cell * (isCritical ? 0.085 : 0.068));
      if (isMedium) {
        ctx.setLineDash([4, 3]);
      } else {
        ctx.setLineDash([]);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      var badgeR = clamp(this._stoneR * 0.42, 6, 9);
      var bx = clamp(pos.x + this._stoneR * 0.56, badgeR + 2, this._sizePx - badgeR - 2);
      var by = clamp(pos.y - this._stoneR * 0.56, badgeR + 2, this._sizePx - badgeR - 2);
      ctx.beginPath();
      ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
      ctx.fillStyle = isCritical ? '#DC2626' : '#EA580C';
      ctx.fill();
      ctx.strokeStyle = '#FFFDF9';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.font = '800 ' + Math.max(9, Math.round(badgeR * 1.4)) + 'px system-ui, sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', bx, by + 0.5);
    }

    // Good point stars
    for (var g = 0; g < tel.goodPoints.length; g++) {
      var gp = tel.goodPoints[g];
      if (!this._board || !this._board.inBounds(gp.row, gp.col)) continue;
      var gPos = this._toXY(gp.row, gp.col);
      var gRingR = this._stoneR * (0.64 + (g < 2 ? pulse * 0.1 : 0));

      ctx.beginPath();
      ctx.arc(gPos.x, gPos.y, gRingR, 0, Math.PI * 2);
      ctx.strokeStyle = g < 2 ? 'rgba(22, 163, 74, 0.92)' : 'rgba(46, 139, 87, 0.72)';
      ctx.lineWidth = Math.max(1.8, this._cell * 0.055);
      ctx.stroke();

      ctx.font = '700 ' + clamp(Math.round(this._stoneR * 0.86), 11, 17) + 'px system-ui, sans-serif';
      ctx.fillStyle = g < 2 ? '#15803D' : '#2E8B57';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', gPos.x, gPos.y + 0.5);
    }

    ctx.restore();
  };

  BoardView.prototype._drawDangerLines = function (ctx, lines, pulse) {
    ctx.save();
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (line.length === 0) continue;

      if (line.length === 1) {
        var single = this._toXY(line[0].row, line[0].col);
        ctx.beginPath();
        ctx.arc(single.x, single.y, this._stoneR * (1.06 + pulse * 0.12), 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(220, 76, 70, ' + (0.68 + pulse * 0.3).toFixed(3) + ')';
        ctx.lineWidth = Math.max(3, this._cell * 0.09);
        ctx.stroke();
        continue;
      }

      var first = this._toXY(line[0].row, line[0].col);
      var last = this._toXY(line[line.length - 1].row, line[line.length - 1].col);

      // Soft pulsing crimson capsule wrapping opponent threat line
      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      ctx.lineTo(last.x, last.y);
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(220, 76, 70, ' + (0.18 + pulse * 0.16).toFixed(3) + ')';
      ctx.lineWidth = this._stoneR * 2.25;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      ctx.lineTo(last.x, last.y);
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(220, 38, 38, ' + (0.72 + pulse * 0.25).toFixed(3) + ')';
      ctx.lineWidth = Math.max(3, this._cell * 0.09);
      ctx.setLineDash([Math.max(8, this._cell * 0.26), Math.max(5, this._cell * 0.14)]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Stone rings along danger line
      for (var p = 0; p < line.length; p++) {
        var sp = this._toXY(line[p].row, line[p].col);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, this._stoneR * 1.04, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(220, 38, 38, ' + (0.55 + pulse * 0.35).toFixed(3) + ')';
        ctx.lineWidth = Math.max(2, this._cell * 0.06);
        ctx.stroke();
      }
    }
    ctx.restore();
  };

  BoardView.prototype._drawForkBeams = function (ctx, beams, pulse) {
    var palette = [
      { glow: 'rgba(245, 158, 11, ', core: '#FBBF24' },
      { glow: 'rgba(20, 184, 166, ', core: '#2DD4BF' }
    ];

    ctx.save();
    ctx.lineCap = 'round';
    for (var i = 0; i < beams.length; i++) {
      var line = beams[i];
      if (line.length < 2) continue;
      var style = palette[i % palette.length];
      var a = this._toXY(line[0].row, line[0].col);
      var b = this._toXY(line[line.length - 1].row, line[line.length - 1].col);

      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = style.glow + (0.28 + pulse * 0.22).toFixed(3) + ')';
      ctx.lineWidth = Math.max(10, this._stoneR * 1.25);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = style.core;
      ctx.globalAlpha = 0.78 + pulse * 0.2;
      ctx.lineWidth = Math.max(3, this._cell * 0.095);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  };

  BoardView.prototype._drawJumpArcs = function (ctx, arcs, now, pulse) {
    ctx.save();
    for (var i = 0; i < arcs.length; i++) {
      var arc = arcs[i];
      var pFrom = this._toXY(arc.from.row, arc.from.col);
      var pSkip = this._toXY(arc.skip.row, arc.skip.col);
      var pTo = this._toXY(arc.to.row, arc.to.col);

      // Subtle dotted ring marking the skipped empty cell
      ctx.beginPath();
      ctx.arc(pSkip.x, pSkip.y, this._stoneR * (0.64 + pulse * 0.08), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(217, 119, 6, 0.85)';
      ctx.fillStyle = 'rgba(254, 243, 199, 0.45)';
      ctx.lineWidth = Math.max(1.8, this._cell * 0.055);
      ctx.setLineDash([4, 3]);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      // Perpendicular unit normal to arch smoothly over the skipped cell
      var vx = pTo.x - pFrom.x;
      var vy = pTo.y - pFrom.y;
      var len = Math.sqrt(vx * vx + vy * vy) || 1;
      var nx = -vy / len;
      var ny = vx / len;
      // Prefer arching upward/outward into comfortable room inside the canvas
      var lift = this._cell * 0.88;
      var midX = (pFrom.x + pTo.x) * 0.5;
      var midY = (pFrom.y + pTo.y) * 0.5;
      if (ny > 0 || (ny === 0 && midX > this._sizePx * 0.5)) {
        nx = -nx;
        ny = -ny;
      }
      var cpx = midX + nx * lift;
      var cpy = midY + ny * lift;
      if (cpx < 18 || cpx > this._sizePx - 18 || cpy < 18 || cpy > this._sizePx - 18) {
        nx = -nx;
        ny = -ny;
        cpx = midX + nx * lift;
        cpy = midY + ny * lift;
      }

      // Soft outer glow curve
      ctx.beginPath();
      ctx.moveTo(pFrom.x, pFrom.y);
      ctx.quadraticCurveTo(cpx, cpy, pTo.x, pTo.y);
      ctx.strokeStyle = 'rgba(251, 191, 36, ' + (0.34 + pulse * 0.2).toFixed(3) + ')';
      ctx.lineWidth = Math.max(6, this._cell * 0.20);
      ctx.lineCap = 'round';
      ctx.stroke();

      // Animated marching dashed golden arc
      ctx.beginPath();
      ctx.moveTo(pFrom.x, pFrom.y);
      ctx.quadraticCurveTo(cpx, cpy, pTo.x, pTo.y);
      ctx.strokeStyle = '#D97706';
      ctx.lineWidth = Math.max(2.6, this._cell * 0.085);
      ctx.setLineDash([Math.max(7, this._cell * 0.22), Math.max(4, this._cell * 0.14)]);
      ctx.lineDashOffset = -(now / 32);
      ctx.stroke();
      ctx.setLineDash([]);

      // Arrowhead at pTo aligned with curve tangent
      var tx = pTo.x - cpx;
      var ty = pTo.y - cpy;
      var angle = Math.atan2(ty, tx);
      var headLen = clamp(this._cell * 0.32, 9, 14);

      ctx.beginPath();
      ctx.moveTo(pTo.x, pTo.y);
      ctx.lineTo(pTo.x - headLen * Math.cos(angle - 0.52), pTo.y - headLen * Math.sin(angle - 0.52));
      ctx.lineTo(pTo.x - headLen * Math.cos(angle + 0.52), pTo.y - headLen * Math.sin(angle + 0.52));
      ctx.closePath();
      ctx.fillStyle = '#F59E0B';
      ctx.strokeStyle = '#92400E';
      ctx.lineWidth = 1.2;
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  };

  BoardView.prototype._drawFocusSpot = function (ctx, spot, pulse) {
    if (!this._board || !this._board.inBounds(spot.row, spot.col)) return;
    var pos = this._toXY(spot.row, spot.col);
    var rOuter = this._stoneR * (1.15 + pulse * 0.24);
    var rInner = this._stoneR * 0.92;

    ctx.save();
    var grad = ctx.createRadialGradient(pos.x, pos.y, rInner * 0.4, pos.x, pos.y, rOuter * 1.3);
    grad.addColorStop(0, 'rgba(251, 191, 36, ' + (0.28 + pulse * 0.18).toFixed(3) + ')');
    grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, rOuter * 1.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(pos.x, pos.y, rOuter, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(245, 158, 11, ' + (0.65 + pulse * 0.3).toFixed(3) + ')';
    ctx.lineWidth = Math.max(2.4, this._cell * 0.075);
    ctx.stroke();
    ctx.restore();
  };

  BoardView.prototype._drawWinLine = function (ctx, winLine, pulse) {
    if (!winLine || winLine.length === 0) return;
    ctx.save();

    if (winLine.length >= 2) {
      var first = this._toXY(winLine[0].row, winLine[0].col);
      var last = this._toXY(winLine[winLine.length - 1].row, winLine[winLine.length - 1].col);

      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      ctx.lineTo(last.x, last.y);
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(251, 191, 36, ' + (0.34 + pulse * 0.24).toFixed(3) + ')';
      ctx.lineWidth = this._stoneR * 2.1;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      ctx.lineTo(last.x, last.y);
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.92)';
      ctx.lineWidth = Math.max(4, this._cell * 0.13);
      ctx.stroke();
    }

    for (var i = 0; i < winLine.length; i++) {
      var pos = this._toXY(winLine[i].row, winLine[i].col);
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, this._stoneR * (1.03 + pulse * 0.09), 0, Math.PI * 2);
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = Math.max(2.5, this._cell * 0.08);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(pos.x, pos.y, this._stoneR * 0.92, 0, Math.PI * 2);
      ctx.strokeStyle = '#B45309';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.restore();
  };

  BoardView.prototype._drawMiniPill = function (ctx, x, y, text, bgColor) {
    ctx.save();
    var fontSize = clamp(Math.floor(this._cell * 0.34), 10, 12);
    ctx.font = '700 ' + fontSize + 'px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif';
    var metrics = ctx.measureText(text);
    var padX = 7;
    var h = fontSize + 8;
    var w = Math.ceil(metrics.width) + padX * 2;
    var rx = clamp(x - w / 2, 4, this._sizePx - w - 4);
    var ry = clamp(y - h / 2, 4, this._sizePx - h - 4);

    // Subtle shadow
    drawRoundedRectPath(ctx, rx, ry + 1.5, w, h, h / 2);
    ctx.fillStyle = 'rgba(47, 42, 36, 0.22)';
    ctx.fill();

    drawRoundedRectPath(ctx, rx, ry, w, h, h / 2);
    ctx.fillStyle = bgColor;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, rx + w / 2, ry + h / 2 + 0.5);
    ctx.restore();
  };

  BoardView.prototype._drawCoachCompare = function (ctx, cmp, pulse) {
    var childPt = cmp.childMove;
    var bestPt = cmp.bestMove;
    var offsetDist = this._stoneR + Math.max(13, this._cell * 0.42);

    var childPos = childPt ? this._toXY(childPt.row, childPt.col) : null;
    var bestPos = bestPt ? this._toXY(bestPt.row, bestPt.col) : null;

    var childAbove = childPt ? childPt.row >= 2 : true;
    var bestAbove = bestPt ? bestPt.row >= 2 : true;

    // Avoid pill collision when both points are vertically close
    if (childPos && bestPos && Math.abs(childPos.y - bestPos.y) < this._cell * 2.2 && Math.abs(childPos.x - bestPos.x) < this._cell * 3.5) {
      if (childPos.y <= bestPos.y) {
        childAbove = childPt.row >= 1;
        bestAbove = false;
      } else {
        bestAbove = bestPt.row >= 1;
        childAbove = false;
      }
    }

    ctx.save();
    if (childPos) {
      ctx.beginPath();
      ctx.arc(childPos.x, childPos.y, this._stoneR * 1.08, 0, Math.PI * 2);
      ctx.strokeStyle = '#EA580C';
      ctx.lineWidth = Math.max(2.6, this._cell * 0.085);
      ctx.setLineDash([5, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (bestPos) {
      // Emerald glowing ghost stone
      var glow = ctx.createRadialGradient(bestPos.x, bestPos.y, 2, bestPos.x, bestPos.y, this._stoneR * (1.42 + pulse * 0.16));
      glow.addColorStop(0, 'rgba(46, 139, 87, 0.46)');
      glow.addColorStop(1, 'rgba(46, 139, 87, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(bestPos.x, bestPos.y, this._stoneR * (1.42 + pulse * 0.16), 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(bestPos.x, bestPos.y, this._stoneR * 0.9, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(46, 139, 87, ' + (0.68 + pulse * 0.16).toFixed(3) + ')';
      ctx.fill();
      ctx.strokeStyle = '#FFFDF9';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(bestPos.x, bestPos.y, this._stoneR * (1.12 + pulse * 0.12), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(22, 163, 74, ' + (0.65 + pulse * 0.3).toFixed(3) + ')';
      ctx.lineWidth = Math.max(2, this._cell * 0.06);
      ctx.stroke();
    }
    ctx.restore();

    if (childPos) {
      this._drawMiniPill(ctx, childPos.x, childPos.y + (childAbove ? -offsetDist : offsetDist), '你的选择', '#EA580C');
    }
    if (bestPos) {
      this._drawMiniPill(ctx, bestPos.x, bestPos.y + (bestAbove ? -offsetDist : offsetDist), '更好落点', '#2E8B57');
    }
  };

  BoardView.prototype._drawHoverGhost = function (ctx, hover) {
    var pos = this._toXY(hover.row, hover.col);
    this._drawStoneGlyph(ctx, pos.x, pos.y, this._stoneR * 0.94, this._currentColor, 0.42);
    ctx.save();
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, this._stoneR * 0.98, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(46, 139, 87, 0.48)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  };

  BoardView.prototype._drawHoverReticle = function (ctx, hover) {
    var pos = this._toXY(hover.row, hover.col);
    ctx.save();
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, this._stoneR * 0.86, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(46, 139, 87, 0.55)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.restore();
  };

  BoardView.prototype._drawTouchPreview = function (ctx, pending, pulse) {
    var pos = this._toXY(pending.row, pending.col);
    var pad = this._pad;
    var span = (this._boardSize - 1) * this._cell;

    ctx.save();

    // Subtle full-board row/col guide crosshairs
    ctx.strokeStyle = 'rgba(46, 139, 87, 0.34)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);

    ctx.beginPath();
    ctx.moveTo(pad, pos.y);
    ctx.lineTo(pad + span, pos.y);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(pos.x, pad);
    ctx.lineTo(pos.x, pad + span);
    ctx.stroke();
    ctx.setLineDash([]);

    // Bold local targeting brackets around cell
    var bDist = this._stoneR * 1.18;
    var bArm = Math.max(5, this._cell * 0.22);
    ctx.strokeStyle = '#15803D';
    ctx.lineWidth = Math.max(2.4, this._cell * 0.075);
    ctx.lineCap = 'round';

    var corners = [
      [-1, -1], [1, -1], [-1, 1], [1, 1]
    ];
    for (var i = 0; i < corners.length; i++) {
      var sx = corners[i][0];
      var sy = corners[i][1];
      ctx.beginPath();
      ctx.moveTo(pos.x + sx * bDist, pos.y + sy * (bDist - bArm));
      ctx.lineTo(pos.x + sx * bDist, pos.y + sy * bDist);
      ctx.lineTo(pos.x + sx * (bDist - bArm), pos.y + sy * bDist);
      ctx.stroke();
    }

    // Translucent preview stone
    this._drawStoneGlyph(ctx, pos.x, pos.y, this._stoneR * 0.98, this._currentColor, 0.80);

    // Pulsing emerald target ring
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, this._stoneR * (1.04 + pulse * 0.12), 0, Math.PI * 2);
    ctx.strokeStyle = '#22C55E';
    ctx.lineWidth = Math.max(2.2, this._cell * 0.068);
    ctx.stroke();

    ctx.restore();

    // Floating zoomed coordinate badge placed clear of fingertip
    var showBelow = pending.row <= 1;
    var badgeY = pos.y + (showBelow ? this._cell * 1.38 : -this._cell * 1.38);
    var text = pending.label || Board.toCoordLabel(pending.row, pending.col, this._boardSize);
    this._drawMiniPill(ctx, pos.x, badgeY, text, '#2E8B57');
  };

  Wuziqi.BoardView = BoardView;
})(globalThis);
