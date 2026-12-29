'use strict';

importScripts(
  './constants.js',
  './board.js',
  './patterns.js',
  './vcf.js',
  './ai.js',
  '../coach/analyzer.js',
  '../coach/explainer.js',
  '../coach/review.js'
);

(function (root) {
  function reconstructBoard(boardData) {
    var Board = root.Wuziqi.Board;
    if (!boardData) {
      return new Board(15);
    }
    return Board.fromMoves(boardData.size || 15, boardData.moves || []);
  }

  self.onmessage = function (e) {
    var msg = e && e.data ? e.data : {};
    var id = msg.id;
    var type = msg.type;
    var payload = msg.payload || {};

    if (type === 'cancel') {
      return;
    }

    try {
      var W = root.Wuziqi;

      if (type === 'ai') {
        var aiBoard = reconstructBoard(payload.board);
        var aiResult = W.AI.chooseMove(aiBoard, payload.aiColor, payload.level, payload.options);
        self.postMessage({ id: id, ok: true, result: aiResult });
        return;
      }

      if (type === 'coach') {
        var preBoard = reconstructBoard(payload.board);
        var analysis = W.CoachAnalyzer.analyzeMove(
          preBoard,
          payload.childMove,
          payload.playerColor,
          payload.options
        );
        var advice = analysis.shouldCoach
          ? W.CoachExplainer.formatAdvice(analysis, preBoard.size)
          : null;
        var praise = analysis.shouldPraise
          ? W.CoachExplainer.formatPraise(analysis)
          : null;
        self.postMessage({
          id: id,
          ok: true,
          result: {
            analysis: analysis,
            advice: advice,
            praise: praise
          }
        });
        return;
      }

      if (type === 'scan') {
        var scanBoard = reconstructBoard(payload.board);
        var scanResult = W.CoachAnalyzer.scanGlobalBoard(scanBoard, payload.playerColor);
        self.postMessage({ id: id, ok: true, result: scanResult });
        return;
      }

      if (type === 'review') {
        var revOpts = {};
        if (payload.options) {
          for (var key in payload.options) {
            if (Object.prototype.hasOwnProperty.call(payload.options, key)) {
              revOpts[key] = payload.options[key];
            }
          }
        }
        revOpts.onProgress = function (ratio) {
          self.postMessage({ id: id, type: 'review_progress', ratio: ratio });
        };
        var revResult = W.Review.analyzeGame(payload.moves, payload.boardSize, revOpts);
        self.postMessage({ id: id, ok: true, result: revResult });
        return;
      }

      self.postMessage({ id: id, ok: false, error: 'Unknown worker message type: ' + String(type) });
    } catch (err) {
      self.postMessage({
        id: id,
        ok: false,
        error: String(err && err.message ? err.message : err)
      });
    }
  };
})(globalThis);
