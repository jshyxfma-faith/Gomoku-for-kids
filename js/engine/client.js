'use strict';

(function (root) {
  var Wuziqi = root.Wuziqi = root.Wuziqi || {};

  var DEFAULT_WORKER_URL = (function () {
    var fallback = './js/engine/worker.js';
    if (typeof document !== 'undefined' && document.currentScript && typeof document.currentScript.getAttribute === 'function') {
      var src = document.currentScript.getAttribute('src') || '';
      if (/(^|\/)client\.js(\?.*)?$/.test(src)) {
        return src.replace(/client\.js(\?.*)?$/, 'worker.js');
      }
    }
    return fallback;
  })();

  var worker = null;
  var initialized = false;
  var usingWorker = false;
  var generation = 0;
  var nextReqId = 1;
  var pending = {};

  function yieldToUI() {
    return new Promise(function (resolve) {
      if (typeof root.requestAnimationFrame === 'function') {
        root.requestAnimationFrame(function () {
          if (typeof setTimeout === 'function') {
            setTimeout(resolve, 0);
          } else {
            resolve();
          }
        });
      } else if (typeof setTimeout === 'function') {
        setTimeout(resolve, 0);
      } else {
        Promise.resolve().then(resolve);
      }
    });
  }

  function clonePlainOptions(options, stripFunctions) {
    if (!options || typeof options !== 'object') {
      return {};
    }
    var out = {};
    for (var k in options) {
      if (Object.prototype.hasOwnProperty.call(options, k)) {
        if (stripFunctions && typeof options[k] === 'function') {
          continue;
        }
        out[k] = options[k];
      }
    }
    return out;
  }

  function toSerializedBoard(boardOrSerialized) {
    var Board = Wuziqi.Board;
    if (!boardOrSerialized) {
      return { size: 15, moves: [] };
    }
    if (typeof boardOrSerialized.serialize === 'function') {
      return boardOrSerialized.serialize();
    }
    return {
      size: boardOrSerialized.size || 15,
      moves: Array.isArray(boardOrSerialized.moves) ? boardOrSerialized.moves : []
    };
  }

  function toBoardInstance(boardOrSerialized) {
    var Board = Wuziqi.Board;
    if (!boardOrSerialized) {
      return new Board(15);
    }
    if (typeof boardOrSerialized.clone === 'function' && boardOrSerialized.cells) {
      return boardOrSerialized.clone();
    }
    return Board.fromMoves(boardOrSerialized.size || 15, boardOrSerialized.moves || []);
  }

  function isRequestActive(reqId, reqGen) {
    return reqGen === generation && Object.prototype.hasOwnProperty.call(pending, reqId);
  }

  function finishSuccess(reqId, reqGen, value) {
    var entry = pending[reqId];
    if (!entry) return;
    delete pending[reqId];
    if (reqGen !== generation || entry.gen !== generation) {
      entry.resolve(null);
      return;
    }
    entry.resolve(value);
  }

  function finishError(reqId, reqGen, err) {
    var entry = pending[reqId];
    if (!entry) return;
    delete pending[reqId];
    if (reqGen !== generation || entry.gen !== generation) {
      entry.resolve(null);
      return;
    }
    entry.reject(err);
  }

  function handleWorkerMessage(e) {
    var msg = e && e.data ? e.data : null;
    if (!msg) return;
    var reqId = msg.id;
    var entry = pending[reqId];
    if (!entry) return;

    if (entry.gen !== generation) {
      delete pending[reqId];
      return;
    }

    if (msg.type === 'review_progress') {
      if (typeof entry.onProgress === 'function') {
        entry.onProgress(msg.ratio);
      }
      return;
    }

    delete pending[reqId];
    if (msg.ok) {
      entry.resolve(msg.result);
    } else {
      entry.reject(new Error(msg.error || 'Worker execution failed'));
    }
  }

  function handleWorkerError() {
    usingWorker = false;
    if (worker) {
      try {
        worker.terminate();
      } catch (ignore) {}
      worker = null;
    }

    // Re-route any still-active in-flight worker requests cleanly to fallback mode
    var keys = Object.keys(pending);
    for (var i = 0; i < keys.length; i++) {
      var reqId = keys[i];
      var entry = pending[reqId];
      if (!entry) continue;
      if (entry.gen !== generation) {
        delete pending[reqId];
        entry.resolve(null);
      } else if (typeof entry.runFallback === 'function' && !entry.startedFallback) {
        entry.startedFallback = true;
        entry.runFallback(Number(reqId), entry.gen);
      } else {
        delete pending[reqId];
        entry.reject(new Error('Web Worker failed'));
      }
    }
  }

  function canTryWorker(opts) {
    if (opts && opts.forceFallback) {
      return false;
    }
    if (typeof root.Worker !== 'function') {
      return false;
    }
    if (!(opts && opts.allowFileWorker) && typeof root.location !== 'undefined' && root.location && root.location.protocol === 'file:') {
      return false;
    }
    return true;
  }

  function init(options) {
    var opts = options || {};
    if (!canTryWorker(opts)) {
      if (worker) {
        try {
          worker.terminate();
        } catch (ignore) {}
      }
      initialized = true;
      usingWorker = false;
      worker = null;
      return { usingWorker: false };
    }

    if (initialized && usingWorker && worker) {
      return { usingWorker: true };
    }

    initialized = true;
    usingWorker = false;
    worker = null;

    try {
      var workerUrl = (opts && typeof opts.workerUrl === 'string' && opts.workerUrl) ? opts.workerUrl : DEFAULT_WORKER_URL;
      worker = new root.Worker(workerUrl);
      worker.onmessage = handleWorkerMessage;
      worker.onerror = handleWorkerError;
      usingWorker = true;
    } catch (err) {
      worker = null;
      usingWorker = false;
    }

    return { usingWorker: usingWorker };
  }

  function ensureInitialized() {
    if (!initialized) {
      init();
    }
  }

  function cancelPending() {
    generation += 1;
    var keys = Object.keys(pending);
    for (var i = 0; i < keys.length; i++) {
      var reqId = keys[i];
      var entry = pending[reqId];
      delete pending[reqId];
      if (entry && typeof entry.resolve === 'function') {
        entry.resolve(null);
      }
    }
    if (usingWorker && worker) {
      try {
        worker.postMessage({ type: 'cancel', generation: generation });
      } catch (ignore) {}
    }
    return generation;
  }

  function dispatch(type, payload, onProgress, runFallback) {
    ensureInitialized();
    var reqId = nextReqId++;
    var reqGen = generation;

    return new Promise(function (resolve, reject) {
      pending[reqId] = {
        gen: reqGen,
        resolve: resolve,
        reject: reject,
        onProgress: onProgress || null,
        runFallback: runFallback,
        startedFallback: false
      };

      if (usingWorker && worker) {
        try {
          worker.postMessage({
            id: reqId,
            type: type,
            payload: payload
          });
          return;
        } catch (err) {
          handleWorkerError();
          return;
        }
      }

      if (pending[reqId]) {
        pending[reqId].startedFallback = true;
      }
      runFallback(reqId, reqGen);
    });
  }

  function computeAIMove(serializedBoard, aiColor, level, options) {
    var Constants = Wuziqi.Constants;
    var maxLvl = Constants.MAX_AI_LEVEL || 5;
    var lvl = level === undefined ? maxLvl : level;
    var cfg = Constants.AI_LEVELS[lvl] || Constants.AI_LEVELS[maxLvl];
    var cleanOpts = clonePlainOptions(options, true);
    var boardData = toSerializedBoard(serializedBoard);

    function runFallback(reqId, reqGen) {
      var fallbackOpts = clonePlainOptions(cleanOpts, false);
      if (fallbackOpts.timeLimitMs === undefined) {
        fallbackOpts.timeLimitMs = cfg.fileTimeLimitMs;
      }

      yieldToUI().then(function () {
        if (!isRequestActive(reqId, reqGen)) return;
        try {
          var board = toBoardInstance(boardData);
          var iter = Wuziqi.AI.chooseMoveStepwise(board, aiColor, lvl, fallbackOpts);

          function stepLoop() {
            if (!isRequestActive(reqId, reqGen)) return;
            try {
              var step = iter.next();
              if (step.done) {
                finishSuccess(reqId, reqGen, step.value);
                return;
              }
              yieldToUI().then(stepLoop);
            } catch (err) {
              finishError(reqId, reqGen, err);
            }
          }

          stepLoop();
        } catch (err) {
          finishError(reqId, reqGen, err);
        }
      });
    }

    return dispatch(
      'ai',
      {
        board: boardData,
        aiColor: aiColor,
        level: lvl,
        options: cleanOpts
      },
      null,
      runFallback
    );
  }

  function analyzeCoachMove(serializedBoard, childMove, playerColor, options) {
    var cleanOpts = clonePlainOptions(options, true);
    var boardData = toSerializedBoard(serializedBoard);

    function runFallback(reqId, reqGen) {
      yieldToUI().then(function () {
        if (!isRequestActive(reqId, reqGen)) return;
        try {
          var preBoard = toBoardInstance(boardData);
          var analysis = Wuziqi.CoachAnalyzer.analyzeMove(preBoard, childMove, playerColor, cleanOpts);
          var advice = analysis.shouldCoach
            ? Wuziqi.CoachExplainer.formatAdvice(analysis, preBoard.size)
            : null;
          var praise = analysis.shouldPraise
            ? Wuziqi.CoachExplainer.formatPraise(analysis)
            : null;
          finishSuccess(reqId, reqGen, {
            analysis: analysis,
            advice: advice,
            praise: praise
          });
        } catch (err) {
          finishError(reqId, reqGen, err);
        }
      });
    }

    return dispatch(
      'coach',
      {
        board: boardData,
        childMove: childMove,
        playerColor: playerColor,
        options: cleanOpts
      },
      null,
      runFallback
    );
  }

  function scanGlobal(serializedBoard, playerColor) {
    var boardData = toSerializedBoard(serializedBoard);

    function runFallback(reqId, reqGen) {
      yieldToUI().then(function () {
        if (!isRequestActive(reqId, reqGen)) return;
        try {
          var board = toBoardInstance(boardData);
          var result = Wuziqi.CoachAnalyzer.scanGlobalBoard(board, playerColor);
          finishSuccess(reqId, reqGen, result);
        } catch (err) {
          finishError(reqId, reqGen, err);
        }
      });
    }

    return dispatch(
      'scan',
      {
        board: boardData,
        playerColor: playerColor
      },
      null,
      runFallback
    );
  }

  function normalizeReviewMove(rawMove, index) {
    var C = Wuziqi.Constants;
    if (Array.isArray(rawMove)) {
      return {
        row: rawMove[0],
        col: rawMove[1],
        color: rawMove[2] !== undefined && rawMove[2] !== null ? rawMove[2] : (index % 2 === 0 ? C.BLACK : C.WHITE)
      };
    }
    return {
      row: rawMove.row,
      col: rawMove.col,
      color: rawMove.color !== undefined && rawMove.color !== null ? rawMove.color : (index % 2 === 0 ? C.BLACK : C.WHITE)
    };
  }

  function reviewGame(moves, boardSize, options, onProgress) {
    var progressCb = typeof onProgress === 'function'
      ? onProgress
      : (options && typeof options.onProgress === 'function' ? options.onProgress : null);
    var cleanOpts = clonePlainOptions(options, true);
    var moveList = Array.isArray(moves) ? moves.slice() : [];
    var size = boardSize || 15;

    function runFallback(reqId, reqGen) {
      yieldToUI().then(function () {
        if (!isRequestActive(reqId, reqGen)) return;
        try {
          var Board = Wuziqi.Board;
          var Review = Wuziqi.Review;
          var board = new Board(size);
          var stepResults = [];

          if (moveList.length === 0) {
            if (progressCb && isRequestActive(reqId, reqGen)) {
              progressCb(1);
            }
            if (!isRequestActive(reqId, reqGen)) return;
            finishSuccess(reqId, reqGen, Review.finalizeTurningPoints(stepResults, cleanOpts));
            return;
          }

          var idx = 0;

          function processNextMove() {
            if (!isRequestActive(reqId, reqGen)) return;
            try {
              if (idx >= moveList.length) {
                var finalResult = Review.finalizeTurningPoints(stepResults, cleanOpts);
                finishSuccess(reqId, reqGen, finalResult);
                return;
              }

              var norm = normalizeReviewMove(moveList[idx], idx);
              if (board.isEmpty(norm.row, norm.col)) {
                stepResults.push(Review.analyzeMoveStep(board, norm, size));
                board.place(norm.row, norm.col, norm.color);
              }
              idx++;

              if (progressCb && isRequestActive(reqId, reqGen)) {
                progressCb(idx / moveList.length);
              }

              if (!isRequestActive(reqId, reqGen)) return;
              yieldToUI().then(processNextMove);
            } catch (err) {
              finishError(reqId, reqGen, err);
            }
          }

          processNextMove();
        } catch (err) {
          finishError(reqId, reqGen, err);
        }
      });
    }

    return dispatch(
      'review',
      {
        moves: moveList,
        boardSize: size,
        options: cleanOpts
      },
      progressCb,
      runFallback
    );
  }

  function isUsingWorker() {
    return usingWorker;
  }

  Wuziqi.EngineClient = {
    init: init,
    cancelPending: cancelPending,
    computeAIMove: computeAIMove,
    analyzeCoachMove: analyzeCoachMove,
    scanGlobal: scanGlobal,
    reviewGame: reviewGame,
    isUsingWorker: isUsingWorker
  };
})(globalThis);
