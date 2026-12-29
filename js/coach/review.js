'use strict';

(function (root) {
  var Wuziqi = root.Wuziqi = root.Wuziqi || {};
  var C = Wuziqi.Constants;
  var Board = Wuziqi.Board;
  var CA = Wuziqi.CoachAnalyzer;
  var EX = Wuziqi.CoachExplainer;

  var CATEGORY_SEVERITY = {
    MISSED_WIN: 7,
    MISSED_DEFENSE: 6,
    DOUBLE_THREAT: 5,
    JUMP_LAYOUT: 4,
    ATTACK_DEFEND_COMBO: 3,
    BETTER_GLOBAL_SPOT: 2,
    OPENING_CENTER: 1
  };

  function normalizeMove(rawMove, index) {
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

  function analyzeMoveStep(boardBefore, move, boardSize) {
    var moveIndex = boardBefore.moveCount;
    var norm = normalizeMove(move, moveIndex);
    var size = boardSize || boardBefore.size;

    var analysis = CA.analyzeMove(
      boardBefore,
      { row: norm.row, col: norm.col },
      norm.color,
      {
        sensitivity: 'moderate',
        timeLimitMs: 120,
        searchDepth: 2,
        vcfDepth: 6
      }
    );

    var severity = analysis.shouldCoach && analysis.category ? (CATEGORY_SEVERITY[analysis.category] || 0) : 0;
    var scoreSwing = Math.max(0, analysis.scoreDiff || 0);

    return {
      moveIndex: moveIndex,
      color: norm.color,
      playedMove: { row: norm.row, col: norm.col },
      bestMove: analysis.bestMove,
      shouldCoach: analysis.shouldCoach,
      category: analysis.category,
      skillKey: analysis.skillKey,
      scoreDiff: scoreSwing,
      scoreSwing: scoreSwing,
      severity: severity,
      highlights: analysis.highlights,
      analysis: analysis,
      boardSize: size
    };
  }

  function matchesSideFilter(color, sideFilter) {
    if (sideFilter === 'black') return color === C.BLACK;
    if (sideFilter === 'white') return color === C.WHITE;
    return true;
  }

  function finalizeTurningPoints(stepResults, options) {
    var opts = options || {};
    var sideFilter = opts.sideFilter || 'all';
    var maxPoints = typeof opts.maxPoints === 'number' ? opts.maxPoints : 3;
    var list = Array.isArray(stepResults) ? stepResults : [];

    if (maxPoints <= 0) {
      return {
        turningPoints: [],
        summaryText: '这局复盘完成啦，想看关键手可以再点开试试！'
      };
    }

    var candidates = [];
    for (var i = 0; i < list.length; i++) {
      var step = list[i];
      if (!step || !step.shouldCoach || !step.category) continue;
      if (!matchesSideFilter(step.color, sideFilter)) continue;
      candidates.push(step);
    }

    // Pick the most impactful turning points first
    candidates.sort(function (a, b) {
      if (b.severity !== a.severity) return b.severity - a.severity;
      if (b.scoreSwing !== a.scoreSwing) return b.scoreSwing - a.scoreSwing;
      return a.moveIndex - b.moveIndex;
    });

    var picked = candidates.length > maxPoints ? candidates.slice(0, maxPoints) : candidates;

    // Present selected turning points in chronological order
    picked.sort(function (a, b) {
      return a.moveIndex - b.moveIndex;
    });

    var turningPoints = new Array(picked.length);
    var skillCounts = {};
    var topSkillKey = null;
    var topSkillCount = 0;

    for (var j = 0; j < picked.length; j++) {
      var item = picked[j];
      var advice = EX.formatAdvice(item.analysis, item.boardSize);
      turningPoints[j] = {
        moveIndex: item.moveIndex,
        color: item.color,
        playedMove: { row: item.playedMove.row, col: item.playedMove.col },
        bestMove: item.bestMove ? { row: item.bestMove.row, col: item.bestMove.col } : null,
        category: item.category,
        title: advice.title,
        body: advice.body,
        speechText: advice.speechText,
        skillKey: advice.skillKey,
        skillName: advice.skillName,
        badgeEmoji: advice.badgeEmoji,
        highlights: advice.highlights,
        scoreSwing: item.scoreSwing
      };

      var sk = advice.skillKey;
      skillCounts[sk] = (skillCounts[sk] || 0) + 1;
      if (skillCounts[sk] > topSkillCount) {
        topSkillCount = skillCounts[sk];
        topSkillKey = sk;
      }
    }

    var summaryText;
    if (turningPoints.length === 0) {
      if (list.length <= 4) {
        summaryText = '这局棋很简短，还没有明显转折手，多练几局再来复盘吧！';
      } else {
        summaryText = '这局下得真稳！没有发现明显失误，继续保持好眼力！';
      }
    } else {
      var skillName = topSkillKey && C.SKILLS[topSkillKey] ? C.SKILLS[topSkillKey].name : '全局鹰眼';
      summaryText = '这盘棋找到 ' + turningPoints.length + ' 个关键转折手，重点练练「' + skillName + '」，点它就能回去重新试下哦！';
    }

    return {
      turningPoints: turningPoints,
      summaryText: summaryText
    };
  }

  function analyzeGame(moves, boardSize, options) {
    var opts = options || {};
    var list = Array.isArray(moves) ? moves : [];
    var size = boardSize || 15;
    var board = new Board(size);
    var stepResults = [];
    var onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;

    if (list.length === 0) {
      if (onProgress) onProgress(1);
      return finalizeTurningPoints(stepResults, opts);
    }

    for (var i = 0; i < list.length; i++) {
      var norm = normalizeMove(list[i], i);
      if (!board.isEmpty(norm.row, norm.col)) {
        if (onProgress) onProgress((i + 1) / list.length);
        continue;
      }
      stepResults.push(analyzeMoveStep(board, norm, size));
      board.place(norm.row, norm.col, norm.color);
      if (onProgress) onProgress((i + 1) / list.length);
    }

    return finalizeTurningPoints(stepResults, opts);
  }

  Wuziqi.Review = {
    analyzeGame: analyzeGame,
    analyzeMoveStep: analyzeMoveStep,
    finalizeTurningPoints: finalizeTurningPoints
  };
})(globalThis);
