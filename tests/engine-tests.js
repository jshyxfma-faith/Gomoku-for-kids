'use strict';

(function (root) {
  var tests = [];

  function fail(msg) {
    throw new Error(msg || 'Assertion failed');
  }

  var assert = {
    ok: function (cond, msg) {
      if (!cond) {
        fail(msg || 'Expected truthy value, got ' + cond);
      }
    },
    equal: function (actual, expected, msg) {
      if (actual !== expected) {
        fail((msg ? msg + ': ' : '') + 'Expected ' + JSON.stringify(expected) + ', got ' + JSON.stringify(actual));
      }
    },
    notEqual: function (actual, expected, msg) {
      if (actual === expected) {
        fail((msg ? msg + ': ' : '') + 'Expected value not equal to ' + JSON.stringify(expected));
      }
    },
    deepEqual: function (actual, expected, msg) {
      var a = JSON.stringify(actual);
      var b = JSON.stringify(expected);
      if (a !== b) {
        fail((msg ? msg + ': ' : '') + 'Expected ' + b + ', got ' + a);
      }
    }
  };

  function register(name, fn) {
    tests.push({ name: name, fn: fn });
  }

  function runAll() {
    var passed = 0;
    var failed = 0;
    var failures = [];
    var results = [];

    for (var i = 0; i < tests.length; i++) {
      var entry = tests[i];
      var start = Date.now();
      try {
        entry.fn(assert);
        passed++;
        results.push({
          name: entry.name,
          passed: true,
          durationMs: Date.now() - start,
          error: null
        });
      } catch (err) {
        failed++;
        var msg = err && err.message ? err.message : String(err);
        failures.push({ name: entry.name, error: msg });
        results.push({
          name: entry.name,
          passed: false,
          durationMs: Date.now() - start,
          error: msg
        });
      }
    }

    return {
      passed: passed,
      failed: failed,
      total: tests.length,
      failures: failures,
      results: results
    };
  }

  function runAllAsync(onComplete) {
    var passed = 0;
    var failed = 0;
    var failures = [];
    var results = [];
    var idx = 0;

    function next() {
      if (idx >= tests.length) {
        onComplete({
          passed: passed,
          failed: failed,
          total: tests.length,
          failures: failures,
          results: results
        });
        return;
      }

      var entry = tests[idx++];
      var start = Date.now();
      var settled = false;
      var timerId = null;

      function finish(ok, err) {
        if (settled) return;
        settled = true;
        if (timerId !== null && typeof clearTimeout === 'function') {
          clearTimeout(timerId);
        }
        if (ok) {
          passed++;
          results.push({
            name: entry.name,
            passed: true,
            durationMs: Date.now() - start,
            error: null
          });
        } else {
          failed++;
          var msg = err && err.message ? err.message : String(err);
          failures.push({ name: entry.name, error: msg });
          results.push({
            name: entry.name,
            passed: false,
            durationMs: Date.now() - start,
            error: msg
          });
        }
        next();
      }

      try {
        var ret = entry.fn(assert);
        if (ret && typeof ret.then === 'function') {
          if (typeof setTimeout === 'function') {
            timerId = setTimeout(function () {
              finish(false, new Error('Async test timed out after 5000ms'));
            }, 5000);
          }
          ret.then(
            function () { finish(true, null); },
            function (err) { finish(false, err); }
          );
        } else {
          finish(true, null);
        }
      } catch (err) {
        finish(false, err);
      }
    }

    next();
  }

  root.WuziqiTestHarness = {
    register: register,
    assert: assert,
    runAll: runAll,
    runAllAsync: runAllAsync
  };

  // =========================================================
  // Task 1: Constants, Board State & Zobrist Hashing Tests
  // =========================================================

  register('test_constants_structure', function (t) {
    var W = root.Wuziqi;
    t.ok(W && W.Constants, 'Wuziqi.Constants should exist');
    var C = W.Constants;

    t.equal(C.EMPTY, 0, 'EMPTY');
    t.equal(C.BLACK, 1, 'BLACK');
    t.equal(C.WHITE, 2, 'WHITE');
    t.equal(C.opponent(C.BLACK), C.WHITE, 'opponent(BLACK)');
    t.equal(C.opponent(C.WHITE), C.BLACK, 'opponent(WHITE)');
    t.deepEqual(C.BOARD_SIZES, [15, 13], 'BOARD_SIZES');
    t.deepEqual(C.DIRS, [[0, 1], [1, 0], [1, 1], [1, -1]], 'DIRS');

    t.ok(C.PATTERNS.FIVE, 'PATTERNS.FIVE');
    t.ok(C.PATTERNS.LIVE_FOUR, 'PATTERNS.LIVE_FOUR');
    t.ok(C.PATTERNS.RUSH_FOUR, 'PATTERNS.RUSH_FOUR');
    t.ok(C.PATTERNS.LIVE_THREE, 'PATTERNS.LIVE_THREE');
    t.ok(C.PATTERNS.JUMP_THREE, 'PATTERNS.JUMP_THREE');
    t.ok(C.PATTERNS.SLEEP_THREE, 'PATTERNS.SLEEP_THREE');
    t.ok(C.PATTERNS.LIVE_TWO, 'PATTERNS.LIVE_TWO');
    t.ok(C.PATTERNS.JUMP_TWO, 'PATTERNS.JUMP_TWO');
    t.ok(C.PATTERNS.SLEEP_TWO, 'PATTERNS.SLEEP_TWO');

    t.equal(C.SCORES.FIVE, 1000000);
    t.equal(C.SCORES.LIVE_FOUR, 100000);
    t.equal(C.SCORES.DOUBLE_FOUR, 95000);
    t.equal(C.SCORES.FOUR_THREE, 90000);
    t.equal(C.SCORES.DOUBLE_THREE, 60000);
    t.equal(C.SCORES.RUSH_FOUR, 12000);
    t.equal(C.SCORES.LIVE_THREE, 10000);
    t.equal(C.SCORES.JUMP_THREE, 9200);
    t.equal(C.SCORES.DOUBLE_TWO, 1800);
    t.equal(C.SCORES.SLEEP_THREE, 1200);
    t.equal(C.SCORES.LIVE_TWO, 1000);
    t.equal(C.SCORES.JUMP_TWO, 850);
    t.equal(C.SCORES.SLEEP_TWO, 150);

    t.equal(C.AI_LEVELS[1].id, 'bunny');
    t.equal(C.AI_LEVELS[1].name, '萌萌小兔');
    t.equal(C.AI_LEVELS[1].title, '启蒙萌新');
    t.equal(C.AI_LEVELS[1].beginnerMode, 'novice');
    t.equal(C.AI_LEVELS[1].maxDepth, 1);
    t.equal(C.AI_LEVELS[1].vcfDepth, 0);

    t.equal(C.AI_LEVELS[2].id, 'bear');
    t.equal(C.AI_LEVELS[2].name, '迷糊小熊');
    t.equal(C.AI_LEVELS[2].title, '入门陪练');
    t.equal(C.AI_LEVELS[2].beginnerMode, 'casual');
    t.equal(C.AI_LEVELS[2].maxDepth, 1);
    t.equal(C.AI_LEVELS[2].vcfDepth, 0);

    t.equal(C.AI_LEVELS[3].id, 'fox');
    t.equal(C.AI_LEVELS[3].name, '机灵小狐');
    t.equal(C.AI_LEVELS[3].title, '进阶棋友');
    t.equal(C.AI_LEVELS[3].maxDepth, 3);
    t.equal(C.AI_LEVELS[3].timeLimitMs, 450);
    t.equal(C.AI_LEVELS[3].fileTimeLimitMs, 350);
    t.equal(C.AI_LEVELS[3].vcfDepth, 0);
    t.equal(C.AI_LEVELS[3].topK, 14);
    t.equal(C.AI_LEVELS[3].randomTopN, 1);

    t.equal(C.AI_LEVELS[4].id, 'panda');
    t.equal(C.AI_LEVELS[4].name, '沉稳熊猫');
    t.equal(C.AI_LEVELS[4].title, '校园棋王');
    t.equal(C.AI_LEVELS[4].maxDepth, 4);
    t.equal(C.AI_LEVELS[4].timeLimitMs, 800);
    t.equal(C.AI_LEVELS[4].fileTimeLimitMs, 500);
    t.equal(C.AI_LEVELS[4].vcfDepth, 6);
    t.equal(C.AI_LEVELS[4].topK, 18);
    t.equal(C.AI_LEVELS[4].randomTopN, 1);

    t.equal(C.AI_LEVELS[5].id, 'owl');
    t.equal(C.AI_LEVELS[5].name, '大师猫头鹰');
    t.equal(C.AI_LEVELS[5].title, '高阶强敌');
    t.equal(C.AI_LEVELS[5].maxDepth, 6);
    t.equal(C.AI_LEVELS[5].timeLimitMs, 1500);
    t.equal(C.AI_LEVELS[5].fileTimeLimitMs, 700);
    t.equal(C.AI_LEVELS[5].vcfDepth, 14);
    t.equal(C.AI_LEVELS[5].topK, 20);
    t.equal(C.AI_LEVELS[5].randomTopN, 1);
    t.equal(C.AI_LEVELS[5].preemptOppVcf, true);

    t.equal(C.SKILLS.globalVision.name, '全局鹰眼');
    t.equal(C.SKILLS.jumpLayout.name, '神奇跳步');
    t.equal(C.SKILLS.priority.name, '攻守顺序');
    t.equal(C.SKILLS.twoBirds.name, '一石二鸟');
    t.equal(C.SKILLS.doubleThreat.name, '两头开花');
  });

  register('test_board_place_and_bounds', function (t) {
    var C = root.Wuziqi.Constants;
    var Board = root.Wuziqi.Board;
    var board = new Board(15);

    t.equal(board.size, 15);
    t.equal(board.moveCount, 0);
    t.equal(board.cells.length, 225);
    t.equal(board.inBounds(0, 0), true);
    t.equal(board.inBounds(14, 14), true);
    t.equal(board.inBounds(-1, 0), false);
    t.equal(board.inBounds(15, 0), false);
    t.equal(board.inBounds(0, -1), false);
    t.equal(board.inBounds(0, 15), false);
    t.equal(board.isEmpty(7, 7), true);

    var r1 = board.place(7, 7, C.BLACK);
    t.equal(r1.ok, true);
    t.equal(r1.win, false);
    t.equal(r1.winLine, null);
    t.equal(r1.draw, false);
    t.equal(board.get(7, 7), C.BLACK);
    t.equal(board.isEmpty(7, 7), false);
    t.equal(board.moveCount, 1);

    var hashBefore = [board.hashLo, board.hashHi];
    var occupiedRes = board.place(7, 7, C.WHITE);
    t.equal(occupiedRes.ok, false, 'placing on occupied cell fails');
    t.equal(board.get(7, 7), C.BLACK, 'occupied cell unchanged');
    t.equal(board.moveCount, 1, 'moveCount unchanged on invalid place');
    t.deepEqual([board.hashLo, board.hashHi], hashBefore, 'hash unchanged on occupied place');

    var oob1 = board.place(-1, 0, C.WHITE);
    var oob2 = board.place(15, 0, C.WHITE);
    t.equal(oob1.ok, false, '(-1, 0) fails');
    t.equal(oob2.ok, false, '(size, 0) fails');
    t.equal(board.moveCount, 1, 'moveCount unchanged on OOB');
    t.deepEqual([board.hashLo, board.hashHi], hashBefore, 'hash unchanged on OOB');
    t.equal(board.get(-1, 0), -1, 'get out of bounds returns -1');
    t.equal(board.checkWinAt(0, 0, C.BLACK), null, 'checkWinAt empty cell returns null');

    // Draw detection on a 13x13 board with max-run-2 alternating pattern
    var drawBoard = new Board(13);
    t.equal(drawBoard.cells.length, 169);
    var lastDrawRes = null;
    for (var r = 0; r < 13; r++) {
      for (var c = 0; c < 13; c++) {
        var color = (((c >> 1) + r) % 2 === 0) ? C.BLACK : C.WHITE;
        lastDrawRes = drawBoard.place(r, c, color);
        t.equal(lastDrawRes.ok, true);
        t.equal(lastDrawRes.win, false, 'draw pattern must not win at (' + r + ',' + c + ')');
      }
    }
    t.equal(lastDrawRes.draw, true, '169th move triggers draw');
  });

  register('test_board_win_all_directions_and_overline', function (t) {
    var C = root.Wuziqi.Constants;
    var Board = root.Wuziqi.Board;

    // Helper: 4-in-a-row should NOT win
    var b4 = new Board(15);
    for (var i = 0; i < 4; i++) {
      var res4 = b4.place(5, 3 + i, C.BLACK);
      t.equal(res4.win, false, '4-in-a-row must not win');
    }

    // 4 directions of 5-in-a-row
    var dirs = [
      { name: 'horizontal', coords: [[4, 2], [4, 3], [4, 4], [4, 5], [4, 6]] },
      { name: 'vertical', coords: [[2, 8], [3, 8], [4, 8], [5, 8], [6, 8]] },
      { name: 'main-diag', coords: [[1, 1], [2, 2], [3, 3], [4, 4], [5, 5]] },
      { name: 'anti-diag', coords: [[2, 10], [3, 9], [4, 8], [5, 7], [6, 6]] }
    ];

    for (var d = 0; d < dirs.length; d++) {
      var b = new Board(15);
      var coords = dirs[d].coords;
      for (var k = 0; k < 4; k++) {
        t.equal(b.place(coords[k][0], coords[k][1], C.BLACK).win, false);
      }
      var last = b.place(coords[4][0], coords[4][1], C.BLACK);
      t.equal(last.ok, true, dirs[d].name + ' ok');
      t.equal(last.win, true, dirs[d].name + ' win');
      t.ok(Array.isArray(last.winLine), dirs[d].name + ' winLine is array');
      t.equal(last.winLine.length, 5, dirs[d].name + ' winLine length 5');
    }

    // 6-in-a-row overline (place outer 2 + 3 then connect middle so 6-in-a-row forms at once)
    var bOver = new Board(15);
    bOver.place(7, 2, C.WHITE);
    bOver.place(7, 3, C.WHITE);
    bOver.place(7, 5, C.WHITE);
    bOver.place(7, 6, C.WHITE);
    bOver.place(7, 7, C.WHITE);
    var overRes = bOver.place(7, 4, C.WHITE);
    t.equal(overRes.ok, true, 'overline place ok');
    t.equal(overRes.win, true, '6-in-a-row overline wins under freestyle rules');
    t.ok(overRes.winLine && overRes.winLine.length === 6, '6-in-a-row returns all 6 coords');
  });

  register('test_board_undo_and_zobrist_integrity', function (t) {
    var C = root.Wuziqi.Constants;
    var Board = root.Wuziqi.Board;
    var board = new Board(15);

    t.equal(board.undo(), null, 'undo on empty board returns null');

    var moves = [
      { row: 7, col: 7, color: C.BLACK },
      { row: 7, col: 8, color: C.WHITE },
      { row: 8, col: 8, color: C.BLACK },
      { row: 6, col: 6, color: C.WHITE },
      { row: 9, col: 9, color: C.BLACK }
    ];

    for (var i = 0; i < moves.length; i++) {
      board.place(moves[i].row, moves[i].col, moves[i].color);
    }
    t.equal(board.moveCount, 5);
    t.ok(board.hashLo !== 0 || board.hashHi !== 0, 'non-empty board has non-zero Zobrist hash');

    // Clone isolation
    var cloned = board.clone();
    t.equal(cloned.hashLo, board.hashLo, 'clone preserves hashLo');
    t.equal(cloned.hashHi, board.hashHi, 'clone preserves hashHi');
    cloned.place(5, 5, C.WHITE);
    t.equal(board.get(5, 5), C.EMPTY, 'clone mutation does not affect original');
    t.equal(board.moveCount, 5, 'original moveCount unchanged');

    // Undo all 5 moves
    for (var j = moves.length - 1; j >= 0; j--) {
      var undone = board.undo();
      t.deepEqual(undone, moves[j], 'undo returns last move');
    }
    t.equal(board.moveCount, 0, 'moveCount back to 0');
    t.equal(board.hashLo, 0, 'hashLo restored to 0');
    t.equal(board.hashHi, 0, 'hashHi restored to 0');
    t.equal(board.undo(), null, 'extra undo returns null');

    // Permutation invariance
    var bA = new Board(15);
    bA.place(7, 7, C.BLACK);
    bA.place(7, 8, C.WHITE);
    bA.place(8, 8, C.BLACK);

    var bB = new Board(15);
    bB.place(8, 8, C.BLACK);
    bB.place(7, 8, C.WHITE);
    bB.place(7, 7, C.BLACK);

    t.equal(bA.hashLo, bB.hashLo, 'Zobrist hashLo invariant to move order');
    t.equal(bA.hashHi, bB.hashHi, 'Zobrist hashHi invariant to move order');

    // Serialize & fromMoves
    var ser = bA.serialize();
    var bC = Board.fromMoves(ser.size, ser.moves);
    t.equal(bC.size, 15);
    t.equal(bC.moveCount, 3);
    t.equal(bC.hashLo, bA.hashLo);
    t.equal(bC.hashHi, bA.hashHi);
  });

  register('test_board_13_and_15_coord_labels', function (t) {
    var Board = root.Wuziqi.Board;
    t.equal(Board.toCoordLabel(7, 7, 15), 'H8', '15x15 center');
    t.equal(Board.toCoordLabel(0, 0, 15), 'A15', '15x15 top-left');
    t.equal(Board.toCoordLabel(14, 14, 15), 'O1', '15x15 bottom-right');
    t.equal(Board.toCoordLabel(6, 6, 13), 'G7', '13x13 center');
    t.equal(Board.toCoordLabel(0, 0, 13), 'A13', '13x13 top-left');
    t.equal(Board.toCoordLabel(12, 12, 13), 'M1', '13x13 bottom-right');
  });

  // =========================================================
  // Task 2: 9-Cell Pattern Recognition & Tactical Evaluator
  // =========================================================

  register('test_patterns_basic_and_jump_fours', function (t) {
    var P = root.Wuziqi.Patterns;
    var PAT = root.Wuziqi.Constants.PATTERNS;
    var SC = root.Wuziqi.Constants.SCORES;
    t.ok(P && typeof P.classifyLine === 'function', 'Wuziqi.Patterns.classifyLine should exist');

    var five = P.classifyLine('__XXXXX__');
    t.equal(five.type, PAT.FIVE, 'XXXXX -> FIVE');
    t.equal(five.score, SC.FIVE, 'FIVE score');
    t.equal(five.isJump, false, 'FIVE isJump false');
    t.deepEqual(five.matchedSpan, [2, 6], 'FIVE span');

    var overline = P.classifyLine('__XXXXXXX');
    t.equal(overline.type, PAT.FIVE, '7-in-a-row -> FIVE');
    t.equal(overline.isJump, false, 'overline isJump false');
    t.deepEqual(overline.matchedSpan, [2, 8], 'overline span');

    var liveFour = P.classifyLine('___XXXX__');
    t.equal(liveFour.type, PAT.LIVE_FOUR, '_XXXX_ -> LIVE_FOUR');
    t.equal(liveFour.score, SC.LIVE_FOUR, 'LIVE_FOUR score');
    t.equal(liveFour.isJump, false, 'LIVE_FOUR isJump false');
    t.deepEqual(liveFour.matchedSpan, [2, 7], 'LIVE_FOUR span');

    var rushLeft = P.classifyLine('__OXXXX__');
    t.equal(rushLeft.type, PAT.RUSH_FOUR, 'OXXXX_ -> RUSH_FOUR');
    t.equal(rushLeft.score, SC.RUSH_FOUR, 'RUSH_FOUR score');
    t.equal(rushLeft.isJump, false, 'contiguous RUSH_FOUR left isJump false');
    t.deepEqual(rushLeft.matchedSpan, [3, 7], 'OXXXX_ span');

    var rushRight = P.classifyLine('__XXXXO__');
    t.equal(rushRight.type, PAT.RUSH_FOUR, '_XXXXO -> RUSH_FOUR');
    t.equal(rushRight.isJump, false, 'contiguous RUSH_FOUR right isJump false');
    t.deepEqual(rushRight.matchedSpan, [1, 5], '_XXXXO span');

    var jumpFour1 = P.classifyLine('__X_XXX__');
    t.equal(jumpFour1.type, PAT.RUSH_FOUR, 'X_XXX -> RUSH_FOUR');
    t.equal(jumpFour1.isJump, true, 'X_XXX isJump true');
    t.deepEqual(jumpFour1.matchedSpan, [2, 6], 'X_XXX span');

    var jumpFour2 = P.classifyLine('___XX_XX_');
    t.equal(jumpFour2.type, PAT.RUSH_FOUR, 'XX_XX -> RUSH_FOUR');
    t.equal(jumpFour2.isJump, true, 'XX_XX isJump true');
    t.deepEqual(jumpFour2.matchedSpan, [3, 7], 'XX_XX span');

    var jumpFour3 = P.classifyLine('__XXX_X__');
    t.equal(jumpFour3.type, PAT.RUSH_FOUR, 'XXX_X -> RUSH_FOUR');
    t.equal(jumpFour3.isJump, true, 'XXX_X isJump true');
    t.deepEqual(jumpFour3.matchedSpan, [2, 6], 'XXX_X span');

    var doubleRushSameLine = P.classifyLine('OX_XXX_XO');
    t.equal(doubleRushSameLine.type, PAT.LIVE_FOUR, 'X_XXX_X -> LIVE_FOUR equivalent');
    t.equal(doubleRushSameLine.score, SC.LIVE_FOUR, 'X_XXX_X score');
    t.equal(doubleRushSameLine.isJump, true, 'X_XXX_X isJump true');

    var sharedGapPreferContig = P.classifyLine('_X_XXXXO_');
    t.equal(sharedGapPreferContig.type, PAT.RUSH_FOUR, 'X_XXXXO -> RUSH_FOUR');
    t.equal(sharedGapPreferContig.isJump, false, 'prefers contiguous window sharing same gap');
    t.deepEqual(sharedGapPreferContig.matchedSpan, [2, 6], 'X_XXXXO contiguous span');

    var deadFour = P.classifyLine('OOXXXXOOO');
    t.equal(deadFour.type, null, 'blocked both ends dead four -> null');
    t.equal(deadFour.score, 0, 'dead four score 0');

    var single = P.classifyLine('____X____');
    t.equal(single.type, null, 'single stone -> null');
    t.equal(single.score, 0, 'single stone score 0');
  });

  register('test_patterns_live_three_and_jump_three', function (t) {
    var P = root.Wuziqi.Patterns;
    var PAT = root.Wuziqi.Constants.PATTERNS;
    var SC = root.Wuziqi.Constants.SCORES;
    t.ok(P && typeof P.classifyLine === 'function', 'Wuziqi.Patterns.classifyLine should exist');

    var liveThreeLeft = P.classifyLine('O__XXX_OO');
    t.equal(liveThreeLeft.type, PAT.LIVE_THREE, '__XXX_ -> LIVE_THREE');
    t.equal(liveThreeLeft.score, SC.LIVE_THREE, 'LIVE_THREE score');
    t.equal(liveThreeLeft.isJump, false, 'LIVE_THREE isJump false');

    var liveThreeRight = P.classifyLine('O_XXX__OO');
    t.equal(liveThreeRight.type, PAT.LIVE_THREE, '_XXX__ -> LIVE_THREE');
    t.equal(liveThreeRight.isJump, false, 'LIVE_THREE right isJump false');

    var jumpThree1 = P.classifyLine('__X_XX___');
    t.equal(jumpThree1.type, PAT.JUMP_THREE, '_X_XX_ -> JUMP_THREE');
    t.equal(jumpThree1.score, SC.JUMP_THREE, 'JUMP_THREE score');
    t.equal(jumpThree1.isJump, true, '_X_XX_ isJump true');
    t.deepEqual(jumpThree1.matchedSpan, [1, 6], '_X_XX_ span');

    var jumpThree2 = P.classifyLine('___XX_X__');
    t.equal(jumpThree2.type, PAT.JUMP_THREE, '_XX_X_ -> JUMP_THREE');
    t.equal(jumpThree2.isJump, true, '_XX_X_ isJump true');
    t.deepEqual(jumpThree2.matchedSpan, [2, 7], '_XX_X_ span');

    var liveTwo = P.classifyLine('O__XX___O');
    t.equal(liveTwo.type, PAT.LIVE_TWO, '__XX__ -> LIVE_TWO');
    t.equal(liveTwo.score, SC.LIVE_TWO, 'LIVE_TWO score');
    t.equal(liveTwo.isJump, false, 'LIVE_TWO isJump false');

    var blockedTwo = P.classifyLine('OO_XX__OO');
    t.equal(blockedTwo.type, PAT.SLEEP_TWO, 'O_XX__O -> SLEEP_TWO');

    var jumpTwo1 = P.classifyLine('O_X_X__O_');
    t.equal(jumpTwo1.type, PAT.JUMP_TWO, '_X_X__ -> JUMP_TWO');
    t.equal(jumpTwo1.score, SC.JUMP_TWO, 'JUMP_TWO score');
    t.equal(jumpTwo1.isJump, true, '_X_X__ isJump true');

    var jumpTwo2 = P.classifyLine('_X__X_O__');
    t.equal(jumpTwo2.type, PAT.JUMP_TWO, '_X__X_ -> JUMP_TWO');
    t.equal(jumpTwo2.isJump, true, '_X__X_ isJump true');

    var blockedJumpTwo = P.classifyLine('O_X_X_O__');
    t.equal(blockedJumpTwo.type, PAT.SLEEP_TWO, 'O_X_X_O -> SLEEP_TWO');
  });

  register('test_patterns_blocked_jump_and_edge_walls', function (t) {
    var P = root.Wuziqi.Patterns;
    var C = root.Wuziqi.Constants;
    var Board = root.Wuziqi.Board;
    t.ok(P && typeof P.classifyLine === 'function', 'Wuziqi.Patterns.classifyLine should exist');

    var blockedJump1 = P.classifyLine('OOX_XX_OO');
    t.equal(blockedJump1.type, C.PATTERNS.SLEEP_THREE, 'OX_XX_ -> SLEEP_THREE (not JUMP_THREE)');

    var blockedJump2 = P.classifyLine('OO_XX_XOO');
    t.equal(blockedJump2.type, C.PATTERNS.SLEEP_THREE, 'O_XX_XO -> SLEEP_THREE (not JUMP_THREE)');

    var clampedThree = P.classifyLine('OO_XXX_OO');
    t.equal(clampedThree.type, C.PATTERNS.SLEEP_THREE, 'O_XXX_O -> SLEEP_THREE (not LIVE_THREE)');

    // Left wall: ● _ ● ● starting at col 0
    var leftWallBoard = new Board(15);
    leftWallBoard.place(7, 0, C.BLACK);
    leftWallBoard.place(7, 3, C.BLACK);
    var leftRes = P.analyzePoint(leftWallBoard, 7, 2, C.BLACK);
    t.equal(leftRes.directions[0].type, C.PATTERNS.SLEEP_THREE, 'left wall jump-three is SLEEP_THREE');
    t.equal(leftRes.hasJumpThree, false, 'left wall hasJumpThree false');

    // Right wall: ● ● _ ● ending at col 14
    var rightWallBoard = new Board(15);
    rightWallBoard.place(7, 11, C.BLACK);
    rightWallBoard.place(7, 14, C.BLACK);
    var rightRes = P.analyzePoint(rightWallBoard, 7, 12, C.BLACK);
    t.equal(rightRes.directions[0].type, C.PATTERNS.SLEEP_THREE, 'right wall jump-three is SLEEP_THREE');
    t.equal(rightRes.hasJumpThree, false, 'right wall hasJumpThree false');

    // Top wall: vertical ● _ ● ● starting at row 0
    var topWallBoard = new Board(15);
    topWallBoard.place(0, 7, C.BLACK);
    topWallBoard.place(3, 7, C.BLACK);
    var topRes = P.analyzePoint(topWallBoard, 2, 7, C.BLACK);
    t.equal(topRes.directions[1].type, C.PATTERNS.SLEEP_THREE, 'top wall vertical jump-three is SLEEP_THREE');
    t.equal(topRes.hasJumpThree, false, 'top wall hasJumpThree false');
  });

  register('test_patterns_compound_combos', function (t) {
    var P = root.Wuziqi.Patterns;
    var C = root.Wuziqi.Constants;
    var Board = root.Wuziqi.Board;
    t.ok(P && typeof P.analyzePoint === 'function', 'Wuziqi.Patterns.analyzePoint should exist');

    // DOUBLE_THREE: horizontal LIVE_THREE + vertical JUMP_THREE at (7, 7)
    var bD3 = new Board(15);
    bD3.place(7, 5, C.BLACK);
    bD3.place(7, 6, C.BLACK);
    bD3.place(5, 7, C.BLACK);
    bD3.place(4, 7, C.BLACK);
    var rD3 = P.analyzePoint(bD3, 7, 7, C.BLACK);
    t.equal(rD3.hasLiveThree, true, 'D3 hasLiveThree');
    t.equal(rD3.hasJumpThree, true, 'D3 hasJumpThree');
    t.equal(rD3.isDoubleThree, true, 'D3 isDoubleThree');
    t.equal(rD3.hasJumpPattern, true, 'D3 hasJumpPattern');
    t.ok(rD3.score >= C.SCORES.DOUBLE_THREE, 'D3 score >= DOUBLE_THREE');

    // FOUR_THREE: horizontal jump RUSH_FOUR (X_XXX) + vertical LIVE_THREE at (7, 7)
    var b43 = new Board(15);
    b43.place(7, 5, C.BLACK);
    b43.place(7, 8, C.BLACK);
    b43.place(7, 9, C.BLACK);
    b43.place(5, 7, C.BLACK);
    b43.place(6, 7, C.BLACK);
    var r43 = P.analyzePoint(b43, 7, 7, C.BLACK);
    t.equal(r43.hasRushFour, true, '43 hasRushFour');
    t.equal(r43.hasLiveThree, true, '43 hasLiveThree');
    t.equal(r43.isFourThree, true, '43 isFourThree');
    t.equal(r43.hasJumpPattern, true, '43 hasJumpPattern');
    t.ok(r43.score >= C.SCORES.FOUR_THREE && r43.score < C.SCORES.DOUBLE_FOUR, '43 score tier');

    // DOUBLE_FOUR: horizontal OXXXX_ + vertical OXXXX_ at (7, 7)
    var bD4 = new Board(15);
    bD4.place(7, 3, C.WHITE);
    bD4.place(7, 4, C.BLACK);
    bD4.place(7, 5, C.BLACK);
    bD4.place(7, 6, C.BLACK);
    bD4.place(3, 7, C.WHITE);
    bD4.place(4, 7, C.BLACK);
    bD4.place(5, 7, C.BLACK);
    bD4.place(6, 7, C.BLACK);
    var rD4 = P.analyzePoint(bD4, 7, 7, C.BLACK);
    t.equal(rD4.isDoubleFour, true, 'D4 isDoubleFour');
    t.ok(rD4.score >= C.SCORES.DOUBLE_FOUR && rD4.score < C.SCORES.LIVE_FOUR, 'D4 score tier');

    // DOUBLE_TWO
    var bD2 = new Board(15);
    bD2.place(7, 6, C.BLACK);
    bD2.place(6, 7, C.BLACK);
    var rD2 = P.analyzePoint(bD2, 7, 7, C.BLACK);
    t.equal(rD2.isDoubleTwo, true, 'D2 isDoubleTwo');
    t.ok(rD2.score >= C.SCORES.DOUBLE_TWO, 'D2 score >= DOUBLE_TWO');

    // Combo attack + defend: blocks WHITE LIVE_THREE and creates BLACK LIVE_THREE at (7, 7)
    var bCombo = new Board(15);
    bCombo.place(7, 5, C.BLACK);
    bCombo.place(7, 6, C.BLACK);
    bCombo.place(5, 7, C.WHITE);
    bCombo.place(6, 7, C.WHITE);
    var combo = P.analyzePointCombined(bCombo, 7, 7, C.BLACK);
    t.equal(combo.attack.hasLiveThree, true, 'combo attack LIVE_THREE');
    t.equal(combo.defense.hasLiveThree, true, 'combo defense LIVE_THREE');
    t.equal(combo.isComboAttackDefend, true, 'combo isComboAttackDefend true');
    t.ok(combo.totalScore > combo.attack.score, 'combo totalScore includes defense value');

    // Non-tactical overlap (LIVE_TWO + LIVE_TWO) is NOT combo attack-defend
    var bMinor = new Board(15);
    bMinor.place(7, 6, C.BLACK);
    bMinor.place(6, 7, C.WHITE);
    var minorCombo = P.analyzePointCombined(bMinor, 7, 7, C.BLACK);
    t.equal(minorCombo.isComboAttackDefend, false, 'LIVE_TWO overlap isComboAttackDefend false');
  });

  register('test_patterns_direction_stone_coordinates', function (t) {
    var P = root.Wuziqi.Patterns;
    var C = root.Wuziqi.Constants;
    var Board = root.Wuziqi.Board;
    t.ok(P && typeof P.analyzePoint === 'function', 'Wuziqi.Patterns.analyzePoint should exist');

    // Placing BLACK at (7, 8) forms horizontal ● ● _ ● at cols 5, 6, (gap 7), 8
    var board = new Board(15);
    board.place(7, 5, C.BLACK);
    board.place(7, 6, C.BLACK);
    var res = P.analyzePoint(board, 7, 8, C.BLACK);
    var horiz = res.directions[0];

    t.equal(horiz.dir, 0, 'horizontal dir index');
    t.equal(horiz.type, C.PATTERNS.JUMP_THREE, 'horizontal JUMP_THREE');
    t.equal(horiz.isJump, true, 'horizontal isJump true');
    t.deepEqual(horiz.stones, [[7, 5], [7, 6], [7, 8]], 'exact stone coords for ● ● _ ●');
    t.deepEqual(horiz.emptyGaps, [[7, 4], [7, 7], [7, 9]], 'exact empty coords inside matchedSpan _XX_X_');
    t.ok(horiz.emptyGaps.some(function (g) { return g[0] === 7 && g[1] === 7; }), 'contains skipped cell [7, 7]');
  });

  register('test_patterns_evaluate_wins_and_threats', function (t) {
    var P = root.Wuziqi.Patterns;
    var C = root.Wuziqi.Constants;
    var Board = root.Wuziqi.Board;
    t.ok(P && typeof P.evaluateBoard === 'function', 'Wuziqi.Patterns.evaluateBoard should exist');

    var emptyBoard = new Board(15);
    t.equal(P.evaluateBoard(emptyBoard, C.BLACK), 0, 'empty board evaluates to 0');

    // Board where BLACK has a LIVE_THREE horizontally
    var bLive3 = new Board(15);
    bLive3.place(7, 5, C.BLACK);
    bLive3.place(7, 6, C.BLACK);
    bLive3.place(7, 7, C.BLACK);
    var evB = P.evaluateBoard(bLive3, C.BLACK);
    var evW = P.evaluateBoard(bLive3, C.WHITE);
    t.ok(evB >= C.SCORES.LIVE_THREE, 'BLACK live three evaluates strongly positive');
    t.equal(evB, -evW, 'evaluateBoard is strictly antisymmetric');

    // Overlap check: OOX_X_XX_OO should not double-count JUMP_THREE + SLEEP_THREE
    var bOverlap = new Board(15);
    bOverlap.place(7, 1, C.WHITE);
    bOverlap.place(7, 2, C.BLACK);
    bOverlap.place(7, 4, C.BLACK);
    bOverlap.place(7, 6, C.BLACK);
    bOverlap.place(7, 7, C.BLACK);
    bOverlap.place(7, 9, C.WHITE);
    var evOverlap = P.evaluateBoard(bOverlap, C.BLACK);
    t.ok(evOverlap >= C.SCORES.JUMP_THREE && evOverlap < C.SCORES.JUMP_THREE + C.SCORES.SLEEP_THREE, 'no double-count of overlapping SLEEP_THREE inside JUMP_THREE');

    // findThreats: LIVE_THREE creates two liveFours threat points
    var threats = P.findThreats(bLive3, C.BLACK);
    t.equal(threats.fives.length, 0, 'no immediate five yet');
    t.equal(threats.liveFours.length, 2, 'two cells create LIVE_FOUR from LIVE_THREE');
    t.ok(threats.liveFours.some(function (p) { return p.row === 7 && p.col === 4; }), 'left liveFour threat (7,4)');
    t.ok(threats.liveFours.some(function (p) { return p.row === 7 && p.col === 8; }), 'right liveFour threat (7,8)');
    var oppThreats = P.findThreats(bLive3, C.WHITE);
    t.equal(oppThreats.fives.length, 0, 'white has no fives');
    t.equal(oppThreats.liveFours.length, 0, 'white has no liveFours');

    // findImmediateWins: ● ● _ ● ●
    var bWinGap = new Board(15);
    bWinGap.place(7, 4, C.BLACK);
    bWinGap.place(7, 5, C.BLACK);
    bWinGap.place(7, 7, C.BLACK);
    bWinGap.place(7, 8, C.BLACK);
    var winsGap = P.findImmediateWins(bWinGap, C.BLACK);
    t.deepEqual(winsGap, [{ row: 7, col: 6 }], 'finds internal gap win');
    var threatsGap = P.findThreats(bWinGap, C.BLACK);
    t.equal(threatsGap.fives.length, 1, 'findThreats reports five at gap');
    t.equal(threatsGap.fives[0].row, 7, 'five row');
    t.equal(threatsGap.fives[0].col, 6, 'five col');

    // findImmediateWins: _ ● ● ● ● _ finds both ends
    var bWinEnds = new Board(15);
    bWinEnds.place(5, 5, C.WHITE);
    bWinEnds.place(5, 6, C.WHITE);
    bWinEnds.place(5, 7, C.WHITE);
    bWinEnds.place(5, 8, C.WHITE);
    var winsEnds = P.findImmediateWins(bWinEnds, C.WHITE);
    t.equal(winsEnds.length, 2, 'open four has two immediate winning cells');
    t.ok(winsEnds.some(function (p) { return p.row === 5 && p.col === 4; }), 'left win');
    t.ok(winsEnds.some(function (p) { return p.row === 5 && p.col === 4; }), 'left win');
    t.ok(winsEnds.some(function (p) { return p.row === 5 && p.col === 9; }), 'right win');
  });

  register('test_patterns_combined_priority_tiers', function (t) {
    var P = root.Wuziqi.Patterns;
    var C = root.Wuziqi.Constants;
    var Board = root.Wuziqi.Board;

    // Scenario 1: immediate FIVE win vs blocking opponent FIVE + creating LIVE_FOUR + RUSH_FOUR
    var bFive = new Board(15);
    bFive.place(2, 2, C.BLACK);
    bFive.place(2, 3, C.BLACK);
    bFive.place(2, 4, C.BLACK);
    bFive.place(2, 5, C.BLACK);

    // Block point (10, 8): WHITE vertical FIVE threat + BLACK horizontal LIVE_FOUR + BLACK diagonal RUSH_FOUR
    bFive.place(6, 8, C.WHITE);
    bFive.place(7, 8, C.WHITE);
    bFive.place(8, 8, C.WHITE);
    bFive.place(9, 8, C.WHITE);
    bFive.place(10, 5, C.BLACK);
    bFive.place(10, 6, C.BLACK);
    bFive.place(10, 7, C.BLACK);
    bFive.place(6, 4, C.WHITE);
    bFive.place(7, 5, C.BLACK);
    bFive.place(8, 6, C.BLACK);
    bFive.place(9, 7, C.BLACK);

    var winMove = P.analyzePointCombined(bFive, 2, 6, C.BLACK);
    var blockFiveAndCombo = P.analyzePointCombined(bFive, 10, 8, C.BLACK);
    t.equal(winMove.attack.hasFive, true, 'winMove creates FIVE');
    t.equal(winMove.defense.hasFive, false, 'winMove does not block FIVE');
    t.equal(blockFiveAndCombo.defense.hasFive, true, 'blockFiveAndCombo blocks opp FIVE');
    t.equal(blockFiveAndCombo.attack.hasLiveFour, true, 'blockFiveAndCombo creates LIVE_FOUR');
    t.equal(blockFiveAndCombo.attack.hasRushFour, true, 'blockFiveAndCombo creates RUSH_FOUR');
    t.ok(
      winMove.totalScore > blockFiveAndCombo.totalScore,
      'immediate FIVE win must strictly outrank blocking opp FIVE + LIVE_FOUR + RUSH_FOUR'
    );

    // Pure block of opp FIVE for intra-tier tiebreaking check
    var bPureBlock = new Board(15);
    bPureBlock.place(6, 8, C.WHITE);
    bPureBlock.place(7, 8, C.WHITE);
    bPureBlock.place(8, 8, C.WHITE);
    bPureBlock.place(9, 8, C.WHITE);
    var pureBlockFive = P.analyzePointCombined(bPureBlock, 10, 8, C.BLACK);
    t.ok(
      blockFiveAndCombo.totalScore > pureBlockFive.totalScore,
      'within defense.hasFive tier, extra attack threats still break ties higher'
    );

    // Scenario 2: creating LIVE_FOUR vs blocking opp LIVE_FOUR + creating RUSH_FOUR
    var bFour = new Board(15);
    bFour.place(2, 3, C.BLACK);
    bFour.place(2, 4, C.BLACK);
    bFour.place(2, 5, C.BLACK);

    bFour.place(7, 8, C.WHITE);
    bFour.place(8, 8, C.WHITE);
    bFour.place(9, 8, C.WHITE);
    bFour.place(10, 4, C.WHITE);
    bFour.place(10, 5, C.BLACK);
    bFour.place(10, 6, C.BLACK);
    bFour.place(10, 7, C.BLACK);

    var liveFourAttack = P.analyzePointCombined(bFour, 2, 6, C.BLACK);
    var blockLiveFourAndRush = P.analyzePointCombined(bFour, 10, 8, C.BLACK);
    t.equal(liveFourAttack.attack.hasLiveFour, true, 'liveFourAttack creates LIVE_FOUR');
    t.equal(blockLiveFourAndRush.defense.hasLiveFour, true, 'blockLiveFourAndRush blocks opp LIVE_FOUR');
    t.equal(blockLiveFourAndRush.attack.hasRushFour, true, 'blockLiveFourAndRush creates RUSH_FOUR');
    t.equal(blockLiveFourAndRush.attack.hasLiveFour, false, 'blockLiveFourAndRush does not create LIVE_FOUR');
    t.ok(
      liveFourAttack.totalScore > blockLiveFourAndRush.totalScore,
      'attack LIVE_FOUR must strictly outrank defense LIVE_FOUR + attack RUSH_FOUR'
    );
    t.ok(
      pureBlockFive.totalScore > liveFourAttack.totalScore,
      'blocking opp FIVE must strictly outrank creating own LIVE_FOUR'
    );

    // Scenario 3: DOUBLE_THREE attack stays strictly below forced-win defense tier
    var bD3 = new Board(15);
    bD3.place(7, 5, C.BLACK);
    bD3.place(7, 6, C.BLACK);
    bD3.place(5, 7, C.BLACK);
    bD3.place(4, 7, C.BLACK);
    var d3Attack = P.analyzePointCombined(bD3, 7, 7, C.BLACK);
    t.equal(d3Attack.attack.isDoubleThree, true, 'd3Attack is DOUBLE_THREE');
    t.ok(
      blockLiveFourAndRush.totalScore > d3Attack.totalScore,
      'blocking opp forced-win four must strictly outrank non-forced-win DOUBLE_THREE'
    );
  });

  // =========================================================
  // Task 3: VCF Continuous-Four Solver & 4-Tier Strong AI
  // =========================================================

  function build3PlyJumpVCFBoard(Board, C) {
    // Unique 3-ply VCF starting with jump RUSH_FOUR at (7,5):
    // Move 1: BLACK (7,5) creates horizontal jump RUSH_FOUR XX_XX [(7,4),(7,5),_,(7,7),(7,8)]
    //         AND vertical LIVE_THREE [(5,5),(6,5),(7,5)], forcing WHITE (7,6).
    // Move 2: BLACK (4,5) or (8,5) creates vertical LIVE_FOUR -> unstoppable win in 3 plies!
    var b = new Board(15);
    b.place(7, 4, C.BLACK);
    b.place(7, 7, C.BLACK);
    b.place(7, 8, C.BLACK);
    b.place(5, 5, C.BLACK);
    b.place(6, 5, C.BLACK);
    return b;
  }

  function build5PlyJumpVCFBoard(Board, C) {
    // Move 1: BLACK (7,5) jump RUSH_FOUR XX_XX -> WHITE (7,6)
    // Move 2: BLACK (6,5) vertical RUSH_FOUR -> WHITE (8,5)
    // Move 3: BLACK (6,6) DOUBLE_FOUR (row 6 + anti-diag through (7,5))
    var b = new Board(15);
    b.place(7, 4, C.BLACK);
    b.place(7, 7, C.BLACK);
    b.place(7, 8, C.BLACK);
    b.place(4, 5, C.BLACK);
    b.place(5, 5, C.BLACK);
    b.place(3, 5, C.WHITE);
    b.place(6, 3, C.BLACK);
    b.place(6, 4, C.BLACK);
    b.place(6, 2, C.WHITE);
    b.place(4, 8, C.BLACK);
    b.place(5, 7, C.BLACK);
    b.place(3, 9, C.WHITE);
    return b;
  }

  register('test_vcf_3ply_and_5ply_forced_wins', function (t) {
    var VCF = root.Wuziqi.VCF;
    var C = root.Wuziqi.Constants;
    var Board = root.Wuziqi.Board;
    t.ok(VCF && typeof VCF.findVCF === 'function', 'Wuziqi.VCF.findVCF should exist');
    t.ok(typeof VCF.findFourAttackMoves === 'function', 'Wuziqi.VCF.findFourAttackMoves should exist');

    // Verify findFourAttackMoves computes exact blockMove for jump rush-fours
    var bAttack = new Board(15);
    bAttack.place(7, 4, C.BLACK);
    bAttack.place(7, 7, C.BLACK);
    bAttack.place(7, 8, C.BLACK);
    var attacks = VCF.findFourAttackMoves(bAttack, C.BLACK);
    var jumpAtk = null;
    for (var i = 0; i < attacks.length; i++) {
      if (attacks[i].row === 7 && attacks[i].col === 5) {
        jumpAtk = attacks[i];
        break;
      }
    }
    t.ok(jumpAtk !== null, 'findFourAttackMoves finds jump rush-four at (7,5)');
    t.equal(jumpAtk.isLiveFour, false, 'jump rush-four is not live four');
    t.equal(jumpAtk.isDoubleFour, false, 'jump rush-four is not double four');
    t.deepEqual(jumpAtk.blockMove, { row: 7, col: 6 }, 'exact jump-four blockMove is (7,6)');

    // 3-ply forced VCF win
    var b3 = build3PlyJumpVCFBoard(Board, C);
    var hashBefore3 = [b3.hashLo, b3.hashHi, b3.moveCount];
    var t3Start = Date.now();
    var res3 = VCF.findVCF(b3, C.BLACK, 12, 200);
    var t3Elapsed = Date.now() - t3Start;
    t.equal(res3.win, true, '3-ply VCF returns win: true');
    t.deepEqual(res3.move, { row: 7, col: 5 }, '3-ply VCF picks (7,5)');
    t.equal(res3.line.length, 3, '3-ply VCF line has 3 plies');
    t.deepEqual(res3.line[0], { row: 7, col: 5, color: C.BLACK });
    t.deepEqual(res3.line[1], { row: 7, col: 6, color: C.WHITE });
    t.ok(
      res3.line[2].color === C.BLACK && res3.line[2].col === 5 && (res3.line[2].row === 4 || res3.line[2].row === 8),
      '3-ply VCF finishes with vertical LIVE_FOUR at (4,5) or (8,5), got ' + JSON.stringify(res3.line[2])
    );
    t.ok(res3.nodes > 0, '3-ply VCF records nodes');
    t.ok(t3Elapsed < 200, '3-ply VCF finishes in < 200ms (got ' + t3Elapsed + 'ms)');
    t.deepEqual([b3.hashLo, b3.hashHi, b3.moveCount], hashBefore3, '3-ply VCF leaves board clean');

    // 5-ply forced VCF win
    var b5 = build5PlyJumpVCFBoard(Board, C);
    var hashBefore5 = [b5.hashLo, b5.hashHi, b5.moveCount];
    var resTooShallow = VCF.findVCF(b5, C.BLACK, 3, 200);
    t.equal(resTooShallow.win, false, '5-ply VCF must not claim win at maxDepth 3');

    var t5Start = Date.now();
    var res5 = VCF.findVCF(b5, C.BLACK, 12, 200);
    var t5Elapsed = Date.now() - t5Start;
    t.equal(res5.win, true, '5-ply VCF returns win: true');
    t.deepEqual(res5.move, { row: 7, col: 5 }, '5-ply VCF picks (7,5)');
    t.equal(res5.line.length, 5, '5-ply VCF line has 5 plies');
    t.deepEqual(res5.line[0], { row: 7, col: 5, color: C.BLACK });
    t.deepEqual(res5.line[1], { row: 7, col: 6, color: C.WHITE });
    // Replay line to mathematically verify every rush-four forces the exact block and ends in >= 2 FIVE threats
    var P = root.Wuziqi.Patterns;
    var replay = b5.clone();
    for (var s = 0; s < res5.line.length; s++) {
      var step = res5.line[s];
      var placed = replay.place(step.row, step.col, step.color);
      t.equal(placed.ok, true, '5-ply replay move ' + s + ' is legal');
      t.equal(placed.win, false, '5-ply replay move ' + s + ' does not prematurely win');
      if (s === 0 || s === 2) {
        var forced = P.findImmediateWins(replay, C.BLACK);
        t.equal(forced.length, 1, 'ply ' + s + ' must create exactly 1 immediate FIVE threat');
        t.deepEqual(
          { row: res5.line[s + 1].row, col: res5.line[s + 1].col },
          forced[0],
          'ply ' + (s + 1) + ' must be the exact unique forced block'
        );
      } else if (s === 4) {
        var finishThreats = P.findImmediateWins(replay, C.BLACK);
        t.ok(finishThreats.length >= 2, 'final ply must create >= 2 simultaneous FIVE threats, got ' + finishThreats.length);
      }
    }
    t.ok(t5Elapsed < 200, '5-ply VCF finishes in < 200ms (got ' + t5Elapsed + 'ms)');
    t.deepEqual([b5.hashLo, b5.hashHi, b5.moveCount], hashBefore5, '5-ply VCF leaves board clean');
  });

  register('test_vcf_opponent_counter_five_trap', function (t) {
    var VCF = root.Wuziqi.VCF;
    var C = root.Wuziqi.Constants;
    var Board = root.Wuziqi.Board;
    t.ok(VCF && typeof VCF.findVCF === 'function', 'Wuziqi.VCF.findVCF should exist');

    // Case 1: Defender already has a single FIVE threat elsewhere (12, 8)
    var bSingle = build3PlyJumpVCFBoard(Board, C);
    bSingle.place(12, 3, C.BLACK);
    bSingle.place(12, 4, C.WHITE);
    bSingle.place(12, 5, C.WHITE);
    bSingle.place(12, 6, C.WHITE);
    bSingle.place(12, 7, C.WHITE);
    var resSingle = VCF.findVCF(bSingle, C.BLACK, 12, 300);
    t.equal(resSingle.win, false, 'cannot launch non-blocking rush-four when defender has 1 immediate FIVE threat');

    // Case 2: Defender has an open four (2 immediate FIVE threats)
    var bDouble = build3PlyJumpVCFBoard(Board, C);
    bDouble.place(12, 4, C.WHITE);
    bDouble.place(12, 5, C.WHITE);
    bDouble.place(12, 6, C.WHITE);
    bDouble.place(12, 7, C.WHITE);
    var resDouble = VCF.findVCF(bDouble, C.BLACK, 12, 300);
    t.equal(resDouble.win, false, 'cannot win via VCF when defender has 2 immediate FIVE threats');

    // Case 3: Defender forced block (7, 6) accidentally completes defender FIVE vertically
    var bTrapBlock = build3PlyJumpVCFBoard(Board, C);
    bTrapBlock.place(8, 6, C.WHITE);
    bTrapBlock.place(9, 6, C.WHITE);
    bTrapBlock.place(10, 6, C.WHITE);
    bTrapBlock.place(11, 6, C.WHITE);
    var resTrap = VCF.findVCF(bTrapBlock, C.BLACK, 12, 300);
    t.equal(resTrap.win, false, 'forced block giving defender FIVE disqualifies the rush-four');

    // Case 4: Positive edge case — defender has 1 FIVE threat at (7,5), AND playing (7,5) launches winning 3-ply VCF
    var bCounter = build3PlyJumpVCFBoard(Board, C);
    bCounter.place(6, 4, C.WHITE);
    bCounter.place(5, 3, C.WHITE);
    bCounter.place(4, 2, C.WHITE);
    bCounter.place(3, 1, C.WHITE);
    bCounter.place(2, 0, C.BLACK);
    // WHITE threatens FIVE only at (7,5); BLACK playing (7,5) BOTH blocks WHITE and starts the 3-ply VCF
    var resCounter = VCF.findVCF(bCounter, C.BLACK, 12, 300);
    t.equal(resCounter.win, true, 'blocking defender single FIVE with a rush-four continues into winning VCF');
    t.deepEqual(resCounter.move, { row: 7, col: 5 }, 'counter-VCF must play the unique forced block (7,5)');
    t.equal(resCounter.line.length, 3, 'counter-VCF finishes in 3 plies');
  });

  register('test_ai_tactical_sanity_lv4', function (t) {
    var AI = root.Wuziqi.AI;
    var C = root.Wuziqi.Constants;
    var Board = root.Wuziqi.Board;
    t.ok(AI && typeof AI.chooseMove === 'function', 'Wuziqi.AI.chooseMove should exist');

    // 1. Always takes 1-move FIVE even if opponent threatens FIVE elsewhere
    var bWin = new Board(15);
    bWin.place(7, 4, C.BLACK);
    bWin.place(7, 5, C.BLACK);
    bWin.place(7, 6, C.BLACK);
    bWin.place(7, 7, C.BLACK);
    bWin.place(11, 4, C.WHITE);
    bWin.place(11, 5, C.WHITE);
    bWin.place(11, 6, C.WHITE);
    bWin.place(11, 7, C.WHITE);
    var mWin = AI.chooseMove(bWin, C.BLACK, 5, { deterministic: true, timeLimitMs: 400 });
    t.ok((mWin.row === 7 && mWin.col === 3) || (mWin.row === 7 && mWin.col === 8), 'Lv.5 takes 1-move FIVE');

    // 2. Always blocks opponent 1-move FIVE
    var bBlock5 = new Board(15);
    bBlock5.place(5, 5, C.BLACK);
    bBlock5.place(5, 6, C.BLACK);
    bBlock5.place(10, 4, C.WHITE);
    bBlock5.place(10, 5, C.WHITE);
    bBlock5.place(10, 6, C.WHITE);
    bBlock5.place(10, 7, C.WHITE);
    bBlock5.place(10, 8, C.BLACK);
    var mBlock5 = AI.chooseMove(bBlock5, C.BLACK, 5, { deterministic: true, timeLimitMs: 400 });
    t.deepEqual({ row: mBlock5.row, col: mBlock5.col }, { row: 10, col: 3 }, 'Lv.5 blocks opponent 1-move FIVE');

    // 3. Always blocks opponent LIVE_THREE when no faster win exists
    var bBlockL3 = new Board(15);
    bBlockL3.place(7, 5, C.WHITE);
    bBlockL3.place(7, 6, C.WHITE);
    bBlockL3.place(7, 7, C.WHITE);
    bBlockL3.place(5, 5, C.BLACK);
    bBlockL3.place(10, 10, C.BLACK);
    var mBlockL3 = AI.chooseMove(bBlockL3, C.BLACK, 5, { deterministic: true, timeLimitMs: 500 });
    t.ok(
      mBlockL3.row === 7 && (mBlockL3.col === 4 || mBlockL3.col === 8),
      'Lv.5 blocks opponent LIVE_THREE at (7,4) or (7,8), got (' + mBlockL3.row + ',' + mBlockL3.col + ')'
    );

    // 4. Always blocks opponent JUMP_THREE (_O_OO_) when no faster win exists
    var bBlockJ3 = new Board(15);
    bBlockJ3.place(7, 5, C.WHITE);
    bBlockJ3.place(7, 7, C.WHITE);
    bBlockJ3.place(7, 8, C.WHITE);
    bBlockJ3.place(5, 5, C.BLACK);
    bBlockJ3.place(10, 10, C.BLACK);
    var mBlockJ3 = AI.chooseMove(bBlockJ3, C.BLACK, 5, { deterministic: true, timeLimitMs: 500 });
    t.ok(
      mBlockJ3.row === 7 && (mBlockJ3.col === 4 || mBlockJ3.col === 6 || mBlockJ3.col === 9),
      'Lv.5 blocks opponent JUMP_THREE, got (' + mBlockJ3.row + ',' + mBlockJ3.col + ')'
    );

    // 5. Takes FOUR_THREE over blocking opponent LIVE_THREE
    var b43 = new Board(15);
    // BLACK FOUR_THREE at (7, 7): horizontal jump RUSH_FOUR + vertical LIVE_THREE
    b43.place(7, 5, C.BLACK);
    b43.place(7, 8, C.BLACK);
    b43.place(7, 9, C.BLACK);
    b43.place(5, 7, C.BLACK);
    b43.place(6, 7, C.BLACK);
    // WHITE LIVE_THREE at row 12
    b43.place(12, 5, C.WHITE);
    b43.place(12, 6, C.WHITE);
    b43.place(12, 7, C.WHITE);
    var m43 = AI.chooseMove(b43, C.BLACK, 5, { deterministic: true, timeLimitMs: 500 });
    t.deepEqual({ row: m43.row, col: m43.col }, { row: 7, col: 7 }, 'Lv.5 takes FOUR_THREE over blocking opponent LIVE_THREE');

    // 6. Opening move 0 plays center
    var bEmpty = new Board(13);
    var mOpen = AI.chooseMove(bEmpty, C.BLACK, 5, { deterministic: true });
    t.deepEqual({ row: mOpen.row, col: mOpen.col }, { row: 6, col: 6 }, 'move 0 plays exact center on 13x13');
  });

  register('test_ai_beginner_levels_gentle_for_kids', function (t) {
    var AI = root.Wuziqi.AI;
    var C = root.Wuziqi.Constants;
    var Board = root.Wuziqi.Board;

    // 1. Lv.1 萌萌小兔: misses opponent RUSH_FOUR when rng > blockFourProb (0.35), blocks when rng < 0.35
    var bFour = new Board(15);
    bFour.place(7, 4, C.BLACK);
    bFour.place(7, 5, C.BLACK);
    bFour.place(7, 6, C.BLACK);
    bFour.place(7, 7, C.BLACK);
    bFour.place(7, 8, C.WHITE);
    bFour.place(6, 5, C.WHITE);
    bFour.place(8, 6, C.WHITE);

    var m1MissFour = AI.chooseMove(bFour, C.WHITE, 1, { rng: function () { return 0.9; } });
    t.ok(bFour.isEmpty(m1MissFour.row, m1MissFour.col), 'Lv.1 returns legal move when distracted on RUSH_FOUR');
    t.ok(!(m1MissFour.row === 7 && m1MissFour.col === 3), 'Lv.1 misses RUSH_FOUR when rng=0.9 so beginner kids can win');
    // Must still stay near existing stones (Chebyshev <= 2), never random corner
    var minDist = 99;
    for (var i = 0; i < bFour.history.length; i++) {
      var st = bFour.history[i];
      var d = Math.max(Math.abs(m1MissFour.row - st.row), Math.abs(m1MissFour.col - st.col));
      if (d < minDist) minDist = d;
    }
    t.ok(minDist <= 2, 'Lv.1 stays close to existing stones (dist=' + minDist + ')');

    var m1BlockFour = AI.chooseMove(bFour, C.WHITE, 1, { rng: function () { return 0.1; } });
    t.deepEqual({ row: m1BlockFour.row, col: m1BlockFour.col }, { row: 7, col: 3 }, 'Lv.1 blocks RUSH_FOUR when rng=0.1');

    // 2. Lv.1 萌萌小兔: misses opponent LIVE_THREE when rng=0.5 (above 0.15)
    var bL3 = new Board(15);
    bL3.place(7, 5, C.BLACK);
    bL3.place(7, 6, C.BLACK);
    bL3.place(7, 7, C.BLACK);
    bL3.place(5, 5, C.WHITE);
    bL3.place(5, 6, C.WHITE);
    var m1MissL3 = AI.chooseMove(bL3, C.WHITE, 1, { rng: function () { return 0.5; } });
    t.ok(
      !(m1MissL3.row === 7 && (m1MissL3.col === 4 || m1MissL3.col === 8)),
      'Lv.1 does not reliably block LIVE_THREE when rng=0.5'
    );

    // 3. Lv.2 迷糊小熊: takes immediate FIVE reliably, blocks RUSH_FOUR at rng=0.5 (<0.80), misses JUMP_THREE at rng=0.5 (>0.25)
    var bBearWin = new Board(15);
    bBearWin.place(6, 4, C.WHITE);
    bBearWin.place(6, 5, C.WHITE);
    bBearWin.place(6, 6, C.WHITE);
    bBearWin.place(6, 7, C.WHITE);
    bBearWin.place(6, 8, C.BLACK);
    bBearWin.place(9, 5, C.BLACK);
    var m2Win = AI.chooseMove(bBearWin, C.WHITE, 2, { rng: function () { return 0.9; } });
    t.deepEqual({ row: m2Win.row, col: m2Win.col }, { row: 6, col: 3 }, 'Lv.2 always completes own immediate FIVE');

    var m2BlockFour = AI.chooseMove(bFour, C.WHITE, 2, { rng: function () { return 0.5; } });
    t.deepEqual({ row: m2BlockFour.row, col: m2BlockFour.col }, { row: 7, col: 3 }, 'Lv.2 blocks RUSH_FOUR when rng=0.5');

    var bJ3 = new Board(15);
    bJ3.place(7, 5, C.BLACK);
    bJ3.place(7, 7, C.BLACK);
    bJ3.place(7, 8, C.BLACK);
    bJ3.place(5, 5, C.WHITE);
    bJ3.place(5, 6, C.WHITE);
    var m2MissJ3 = AI.chooseMove(bJ3, C.WHITE, 2, { rng: function () { return 0.5; } });
    t.ok(
      !(m2MissJ3.row === 7 && (m2MissJ3.col === 4 || m2MissJ3.col === 6 || m2MissJ3.col === 9)),
      'Lv.2 misses JUMP_THREE when rng=0.5, rewarding kids for using jump-steps'
    );
  });

  register('test_ai_strength_gradient_and_budget', function (t) {
    var AI = root.Wuziqi.AI;
    var C = root.Wuziqi.Constants;
    var Board = root.Wuziqi.Board;
    t.ok(AI && typeof AI.chooseMove === 'function', 'Wuziqi.AI.chooseMove should exist');

    function playMatch(blackLevel, whiteLevel, blackLimit, whiteLimit, size) {
      var board = new Board(size);
      var turn = C.BLACK;
      var maxMoves = size * size;
      var lv4MaxElapsed = 0;

      for (var ply = 0; ply < maxMoves; ply++) {
        var lvl = turn === C.BLACK ? blackLevel : whiteLevel;
        var limit = turn === C.BLACK ? blackLimit : whiteLimit;
        var t0 = Date.now();
        var res = AI.chooseMove(board, turn, lvl, {
          timeLimitMs: limit,
          deterministic: true
        });
        var wallMs = Date.now() - t0;

        t.ok(board.isEmpty(res.row, res.col), 'AI returned legal empty cell (' + res.row + ',' + res.col + ')');
        if (lvl === 5) {
          if (wallMs > lv4MaxElapsed) lv4MaxElapsed = wallMs;
          t.ok(
            wallMs <= limit + 250,
            'Lv.5 move exceeded budget: ' + wallMs + 'ms > ' + (limit + 250) + 'ms (ply ' + ply + ', reason=' + res.reason + ')'
          );
        }

        var placed = board.place(res.row, res.col, turn);
        t.equal(placed.ok, true, 'placed ok');
        if (placed.win) {
          return { winner: turn, moves: ply + 1, lv4MaxElapsed: lv4MaxElapsed };
        }
        if (placed.draw) {
          return { winner: C.EMPTY, moves: ply + 1, lv4MaxElapsed: lv4MaxElapsed };
        }
        turn = C.opponent(turn);
      }
      return { winner: C.EMPTY, moves: maxMoves, lv4MaxElapsed: lv4MaxElapsed };
    }

    var matchups = [
      { label: 'Lv5(B) vs Lv1(W)', b: 5, w: 1, bLim: 350, wLim: 60, expect: C.BLACK },
      { label: 'Lv1(B) vs Lv5(W)', b: 1, w: 5, bLim: 60, wLim: 350, expect: C.WHITE },
      { label: 'Lv5(B) vs Lv3(W)', b: 5, w: 3, bLim: 350, wLim: 120, expect: C.BLACK },
      { label: 'Lv3(B) vs Lv5(W)', b: 3, w: 5, bLim: 120, wLim: 350, expect: C.WHITE },
      { label: 'Lv3(B) vs Lv1(W)', b: 3, w: 1, bLim: 120, wLim: 60, expect: C.BLACK }
    ];

    for (var i = 0; i < matchups.length; i++) {
      var m = matchups[i];
      var out = playMatch(m.b, m.w, m.bLim, m.wLim, 13);
      t.equal(
        out.winner,
        m.expect,
        m.label + ' expected winner ' + m.expect + ', got ' + out.winner + ' in ' + out.moves + ' moves'
      );
    }
  });

  register('test_ai_stepwise_matches_sync', function (t) {
    var AI = root.Wuziqi.AI;
    var P = root.Wuziqi.Patterns;
    var C = root.Wuziqi.Constants;
    var Board = root.Wuziqi.Board;
    t.ok(AI && typeof AI.chooseMoveStepwise === 'function', 'Wuziqi.AI.chooseMoveStepwise should exist');
    t.ok(typeof AI.generateCandidates === 'function', 'Wuziqi.AI.generateCandidates should exist');
    t.ok(typeof AI.evaluatePosition === 'function', 'Wuziqi.AI.evaluatePosition should exist');

    var b = new Board(15);
    b.place(7, 7, C.BLACK);
    b.place(7, 8, C.WHITE);
    b.place(8, 6, C.BLACK);
    b.place(6, 6, C.WHITE);
    b.place(5, 7, C.BLACK);
    b.place(8, 8, C.WHITE);
    b.place(9, 5, C.BLACK);

    // evaluatePosition delegates cleanly to Patterns.evaluateBoard
    t.equal(AI.evaluatePosition(b, C.BLACK), P.evaluateBoard(b, C.BLACK), 'evaluatePosition matches Patterns.evaluateBoard');

    // generateCandidates respects maxCount
    var cands = AI.generateCandidates(b, C.WHITE, 2, 10);
    t.ok(cands.length > 0 && cands.length <= 10, 'generateCandidates honors maxCount');
    t.ok(typeof cands[0].heuristic === 'number', 'candidate includes heuristic score');

    var opts = { maxDepth: 3, timeLimitMs: 5000, deterministic: true };
    var syncRes = AI.chooseMove(b, C.WHITE, 5, opts);

    var iter = AI.chooseMoveStepwise(b, C.WHITE, 5, opts);
    var steps = 0;
    var step = null;
    do {
      step = iter.next();
      steps++;
      t.ok(step && step.value && b.isEmpty(step.value.row, step.value.col), 'each stepwise yield is a legal empty cell');
    } while (!step.done && steps < 20);

    t.equal(step.done, true, 'chooseMoveStepwise finishes cleanly');
    t.ok(steps >= 2, 'chooseMoveStepwise yields incrementally across depths (steps=' + steps + ')');
    t.equal(step.value.row, syncRes.row, 'stepwise row matches sync');
    t.equal(step.value.col, syncRes.col, 'stepwise col matches sync');
    t.equal(step.value.score, syncRes.score, 'stepwise score matches sync');
    t.equal(step.value.depth, syncRes.depth, 'stepwise depth matches sync');
  });

  register('test_vcf_aborted_flag_and_no_false_refutation', function (t) {
    var VCF = root.Wuziqi.VCF;
    var AI = root.Wuziqi.AI;
    var C = root.Wuziqi.Constants;
    var Board = root.Wuziqi.Board;

    // 1. Normal win completes with aborted: false
    var b3 = build3PlyJumpVCFBoard(Board, C);
    var resWin = VCF.findVCF(b3, C.BLACK, 12, 200);
    t.equal(resWin.win, true, '3-ply win');
    t.equal(resWin.aborted, false, 'completed winning VCF sets aborted: false');

    // 2. Normal exhausted search completes with aborted: false
    var bNoWin = new Board(15);
    bNoWin.place(7, 7, C.BLACK);
    bNoWin.place(7, 8, C.WHITE);
    bNoWin.place(6, 7, C.BLACK);
    var resNoWin = VCF.findVCF(bNoWin, C.BLACK, 5, 200);
    t.equal(resNoWin.win, false, 'no VCF on sparse opening');
    t.equal(resNoWin.aborted, false, 'exhausted search sets aborted: false');

    // 3. Zero/tiny timeLimitMs sets aborted: true
    var resZero = VCF.findVCF(b3, C.BLACK, 12, 0);
    t.equal(resZero.win, false, 'timeLimitMs=0 cannot win');
    t.equal(resZero.aborted, true, 'timeLimitMs=0 sets aborted: true');

    // Build a dense non-winning rush-four board (all capped lines, no LIVE_THREE) to force a 1ms timeout abort
    var bBusy = new Board(15);
    var rowStarts = [1, 4, 7, 10, 13];
    for (var rs = 0; rs < rowStarts.length; rs++) {
      var rr = rowStarts[rs];
      bBusy.place(rr, 1, C.WHITE);
      bBusy.place(rr, 2, C.BLACK);
      bBusy.place(rr, 3, C.BLACK);
      bBusy.place(rr, 4, C.BLACK);
      bBusy.place(rr, 8, C.WHITE);
      bBusy.place(rr, 9, C.BLACK);
      bBusy.place(rr, 10, C.BLACK);
      bBusy.place(rr, 11, C.BLACK);
      bBusy.place(rr, 14, C.WHITE);
    }
    var resTiny = VCF.findVCF(bBusy, C.BLACK, 14, 1);
    t.equal(resTiny.win, false, 'tiny budget aborts without false win');
    t.equal(resTiny.aborted, true, 'hitting 1ms deadline sets aborted: true');

    // 4. Lv.4 preemption must NOT treat an aborted recheck as a sole short-circuit vcf_block
    var bPreempt = new Board(15);
    bPreempt.place(7, 7, C.BLACK);
    bPreempt.place(7, 8, C.WHITE);
    bPreempt.place(8, 6, C.BLACK);
    bPreempt.place(6, 6, C.WHITE);
    bPreempt.place(5, 7, C.BLACK);
    bPreempt.place(8, 8, C.WHITE);

    var origFindVCF = VCF.findVCF;
    var callIdx = 0;
    try {
      // Scenario A: 1 candidate proven safe, remaining candidates abort
      VCF.findVCF = function () {
        callIdx++;
        if (callIdx === 1) {
          return { win: false, move: null, line: [], nodes: 5, aborted: false };
        }
        if (callIdx === 2) {
          return {
            win: true,
            move: { row: 6, col: 7 },
            line: [{ row: 6, col: 7, color: C.WHITE }, { row: 5, col: 6, color: C.BLACK }],
            nodes: 10,
            aborted: false
          };
        }
        if (callIdx === 3) {
          return { win: false, move: null, line: [], nodes: 5, aborted: false };
        }
        return { win: false, move: null, line: [], nodes: 5, aborted: true };
      };
      var resPartial = AI.chooseMove(bPreempt, C.BLACK, 5, {
        maxDepth: 2,
        timeLimitMs: 500,
        deterministic: true
      });
      t.notEqual(resPartial.reason, 'vcf_block', 'partial/aborted refutation must not short-circuit as vcf_block');
      t.equal(resPartial.depth, 2, 'partial/aborted refutation must still run Alpha-Beta search');

      // Scenario B: all candidate rechecks abort
      callIdx = 0;
      VCF.findVCF = function () {
        callIdx++;
        if (callIdx === 1) {
          return { win: false, move: null, line: [], nodes: 5, aborted: false };
        }
        if (callIdx === 2) {
          return {
            win: true,
            move: { row: 6, col: 7 },
            line: [{ row: 6, col: 7, color: C.WHITE }, { row: 5, col: 6, color: C.BLACK }],
            nodes: 10,
            aborted: false
          };
        }
        return { win: false, move: null, line: [], nodes: 5, aborted: true };
      };
      var resAllAbort = AI.chooseMove(bPreempt, C.BLACK, 5, {
        maxDepth: 2,
        timeLimitMs: 500,
        deterministic: true
      });
      t.equal(resAllAbort.reason, 'search', 'all-aborted refutation must fall back to Alpha-Beta search');
      t.equal(resAllAbort.depth, 2, 'all-aborted refutation must run Alpha-Beta to depth 2');
    } finally {
      VCF.findVCF = origFindVCF;
    }
  });

  register('test_ai_four_three_counter_trap_not_short_circuited', function (t) {
    var AI = root.Wuziqi.AI;
    var VCF = root.Wuziqi.VCF;
    var C = root.Wuziqi.Constants;
    var Board = root.Wuziqi.Board;

    // BLACK (7,7) creates FOUR_THREE:
    //   horizontal jump RUSH_FOUR X(7,5) _(7,6) X(7,7) X(7,8) X(7,9) -> forces WHITE (7,6)
    //   vertical LIVE_THREE _(4,7) X(5,7) X(6,7) X(7,7) _(8,7)
    // TRAP: WHITE (8,6),(9,6),(10,6) blocked at (11,6) is only a SLEEP_THREE (no defForcedWin),
    //   but WHITE's forced block at (7,6) creates a counter RUSH_FOUR threatening (6,6)!
    var bTrap = new Board(15);
    bTrap.place(7, 5, C.BLACK);
    bTrap.place(7, 8, C.BLACK);
    bTrap.place(7, 9, C.BLACK);
    bTrap.place(5, 7, C.BLACK);
    bTrap.place(6, 7, C.BLACK);
    bTrap.place(8, 6, C.WHITE);
    bTrap.place(9, 6, C.WHITE);
    bTrap.place(10, 6, C.WHITE);
    bTrap.place(11, 6, C.BLACK);

    var vcfCheck = VCF.findVCF(bTrap, C.BLACK, 12, 200);
    t.equal(vcfCheck.win, false, 'VCF rejects FOUR_THREE when forced block creates defender counter-rush-four');

    var iter = AI.chooseMoveStepwise(bTrap, C.BLACK, 5, {
      maxDepth: 2,
      timeLimitMs: 1000,
      deterministic: true
    });
    var step1 = iter.next();
    t.equal(step1.done, false, 'initPhase must NOT short-circuit FOUR_THREE as an instant win');
    t.equal(step1.value.depth, 1, 'first stepwise yield completed depth 1 search');

    var step2 = iter.next();
    t.equal(step2.done, true, 'second stepwise yield finishes maxDepth 2');
    t.equal(step2.value.depth, 2, 'FOUR_THREE position searched to depth 2');
    t.ok(
      step2.value.score !== 9999997,
      'FOUR_THREE with counter-four trap must NOT claim hardcoded instant-win score MATE_SCORE-3'
    );
  });

  // =========================================================
  // Task 4: Real-Time Coach Analyzer, Explainer & Review Engine
  // =========================================================

  register('test_coach_opening_guards', function (t) {
    var CA = root.Wuziqi.CoachAnalyzer;
    var C = root.Wuziqi.Constants;
    var Board = root.Wuziqi.Board;
    t.ok(CA && typeof CA.analyzeMove === 'function', 'Wuziqi.CoachAnalyzer.analyzeMove should exist');

    var empty = new Board(15);
    var hashEmpty = [empty.hashLo, empty.hashHi, empty.moveCount];

    // Move 1 Black at corner (0,0) -> OPENING_CENTER
    var m1Corner = CA.analyzeMove(empty, { row: 0, col: 0 }, C.BLACK);
    t.equal(m1Corner.shouldCoach, true, 'Move 1 Black at (0,0) should coach');
    t.equal(m1Corner.category, 'OPENING_CENTER', 'Move 1 Black at (0,0) -> OPENING_CENTER');
    t.equal(m1Corner.skillKey, 'globalVision', 'OPENING_CENTER maps to globalVision');
    t.deepEqual(m1Corner.bestMove, { row: 7, col: 7 }, 'recommends center (7,7)');
    t.deepEqual(m1Corner.highlights.focusSpot, [7, 7], 'focusSpot points to center');
    t.deepEqual([empty.hashLo, empty.hashHi, empty.moveCount], hashEmpty, 'preBoard not mutated');

    // Move 1 Black at center (7,7) -> no coaching
    var m1Center = CA.analyzeMove(empty, { row: 7, col: 7 }, C.BLACK);
    t.equal(m1Center.shouldCoach, false, 'Move 1 Black at (7,7) must NOT coach');
    t.equal(m1Center.category, null, 'category null when not coaching');

    // Move 2 White far from Black (7,7) -> OPENING_CENTER
    var afterB0 = new Board(15);
    afterB0.place(7, 7, C.BLACK);
    var m2Far = CA.analyzeMove(afterB0, { row: 0, col: 0 }, C.WHITE);
    t.equal(m2Far.shouldCoach, true, 'Move 2 White at (0,0) should coach');
    t.equal(m2Far.category, 'OPENING_CENTER', 'Move 2 White at (0,0) -> OPENING_CENTER');
    t.equal(m2Far.skillKey, 'globalVision', 'Move 2 OPENING_CENTER maps to globalVision');
    t.ok(
      Math.max(Math.abs(m2Far.bestMove.row - 7), Math.abs(m2Far.bestMove.col - 7)) === 1,
      'recommends classic square next to Black (7,7)'
    );

    // Move 2 White near Black (7,7) -> no coaching
    var m2Near = CA.analyzeMove(afterB0, { row: 6, col: 6 }, C.WHITE);
    t.equal(m2Near.shouldCoach, false, 'Move 2 White at (6,6) must NOT coach');

    // Move 2 White distance >= 4 from Black (7,7) (even inside center region) -> OPENING_CENTER
    var m2Distant = CA.analyzeMove(afterB0, { row: 3, col: 7 }, C.WHITE);
    t.equal(m2Distant.shouldCoach, true, 'Move 2 White at Chebyshev distance 4 should coach');
    t.equal(m2Distant.category, 'OPENING_CENTER', 'distant Move 2 White -> OPENING_CENTER');
  });

  register('test_coach_all_6_categories_mutually_exclusive', function (t) {
    var CA = root.Wuziqi.CoachAnalyzer;
    var C = root.Wuziqi.Constants;
    var Board = root.Wuziqi.Board;
    t.ok(CA && typeof CA.analyzeMove === 'function', 'Wuziqi.CoachAnalyzer.analyzeMove should exist');

    // 1a. MISSED_WIN: missed 1-move FIVE even while opp has rush-four
    var bMiss5 = new Board(15);
    bMiss5.place(7, 4, C.BLACK);
    bMiss5.place(7, 5, C.BLACK);
    bMiss5.place(7, 6, C.BLACK);
    bMiss5.place(7, 7, C.BLACK);
    bMiss5.place(10, 4, C.WHITE);
    bMiss5.place(10, 5, C.WHITE);
    bMiss5.place(10, 6, C.WHITE);
    bMiss5.place(10, 7, C.WHITE);
    bMiss5.place(10, 8, C.BLACK);
    var rMiss5 = CA.analyzeMove(bMiss5, { row: 10, col: 3 }, C.BLACK);
    t.equal(rMiss5.shouldCoach, true, 'missed FIVE triggers coach');
    t.equal(rMiss5.category, 'MISSED_WIN', 'missed FIVE -> MISSED_WIN');
    t.equal(rMiss5.skillKey, 'priority', 'MISSED_WIN -> priority');
    t.ok(
      rMiss5.bestMove.row === 7 && (rMiss5.bestMove.col === 3 || rMiss5.bestMove.col === 8),
      'MISSED_WIN recommends immediate winning cell'
    );

    // 1b. MISSED_WIN: missed LIVE_FOUR while opp has live-three
    var bMissL4 = new Board(15);
    bMissL4.place(7, 5, C.BLACK);
    bMissL4.place(7, 6, C.BLACK);
    bMissL4.place(7, 7, C.BLACK);
    bMissL4.place(11, 5, C.WHITE);
    bMissL4.place(11, 6, C.WHITE);
    bMissL4.place(11, 7, C.WHITE);
    var rMissL4 = CA.analyzeMove(bMissL4, { row: 11, col: 4 }, C.BLACK);
    t.equal(rMissL4.shouldCoach, true, 'missed LIVE_FOUR triggers coach');
    t.equal(rMissL4.category, 'MISSED_WIN', 'missed LIVE_FOUR -> MISSED_WIN');
    t.equal(rMissL4.skillKey, 'priority', 'missed LIVE_FOUR -> priority');
    t.ok(
      rMissL4.bestMove.row === 7 && (rMissL4.bestMove.col === 4 || rMissL4.bestMove.col === 8),
      'recommends LIVE_FOUR cell'
    );

    // 2a. MISSED_DEFENSE: opp has rush-four while player has double-three -> MUST be MISSED_DEFENSE, NOT DOUBLE_THREAT
    var bDefRush = new Board(15);
    bDefRush.place(10, 4, C.WHITE);
    bDefRush.place(10, 5, C.WHITE);
    bDefRush.place(10, 6, C.WHITE);
    bDefRush.place(10, 7, C.WHITE);
    bDefRush.place(10, 8, C.BLACK);
    bDefRush.place(7, 5, C.BLACK);
    bDefRush.place(7, 6, C.BLACK);
    bDefRush.place(5, 7, C.BLACK);
    bDefRush.place(4, 7, C.BLACK);
    var rDefRush = CA.analyzeMove(bDefRush, { row: 7, col: 7 }, C.BLACK);
    t.equal(rDefRush.shouldCoach, true, 'ignoring opp rush-four triggers coach');
    t.equal(rDefRush.category, 'MISSED_DEFENSE', 'rush-four vs double-three -> MISSED_DEFENSE');
    t.equal(rDefRush.skillKey, 'globalVision', 'MISSED_DEFENSE -> globalVision');
    t.deepEqual(rDefRush.bestMove, { row: 10, col: 3 }, 'recommends exact block of rush-four');
    t.ok(rDefRush.highlights.dangerLines.length >= 1, 'dangerLines populated for missed rush-four');

    // 2b. MISSED_DEFENSE: opp has remote jump-three while player plays locally
    var bDefJ3 = new Board(15);
    bDefJ3.place(2, 5, C.WHITE);
    bDefJ3.place(2, 7, C.WHITE);
    bDefJ3.place(2, 8, C.WHITE);
    bDefJ3.place(11, 10, C.BLACK);
    var rDefJ3 = CA.analyzeMove(bDefJ3, { row: 11, col: 11 }, C.BLACK);
    t.equal(rDefJ3.shouldCoach, true, 'ignoring remote jump-three triggers coach');
    t.equal(rDefJ3.category, 'MISSED_DEFENSE', 'remote jump-three -> MISSED_DEFENSE');
    t.equal(rDefJ3.skillKey, 'globalVision', 'remote jump-three -> globalVision');
    t.equal(rDefJ3.bestMove.row, 2, 'recommends defending row 2 jump-three');
    t.ok(rDefJ3.highlights.dangerLines.length >= 1, 'dangerLines populated for jump-three');

    // 3a. DOUBLE_THREAT: opp has live-three, player has FOUR_THREE -> DOUBLE_THREAT
    var b43 = new Board(15);
    b43.place(7, 5, C.BLACK);
    b43.place(7, 8, C.BLACK);
    b43.place(7, 9, C.BLACK);
    b43.place(5, 7, C.BLACK);
    b43.place(6, 7, C.BLACK);
    b43.place(12, 5, C.WHITE);
    b43.place(12, 6, C.WHITE);
    b43.place(12, 7, C.WHITE);
    var r43 = CA.analyzeMove(b43, { row: 12, col: 4 }, C.BLACK);
    t.equal(r43.shouldCoach, true, 'missing FOUR_THREE triggers coach');
    t.equal(r43.category, 'DOUBLE_THREAT', 'FOUR_THREE vs opp live-three -> DOUBLE_THREAT');
    t.equal(r43.skillKey, 'doubleThreat', 'DOUBLE_THREAT -> doubleThreat');
    t.deepEqual(r43.bestMove, { row: 7, col: 7 }, 'recommends FOUR_THREE square');
    t.ok(r43.highlights.forkBeams.length >= 2, 'forkBeams populated for FOUR_THREE');

    // 3b. DOUBLE_THREAT: quiet board where player misses DOUBLE_THREE
    var bD3 = new Board(15);
    bD3.place(7, 5, C.BLACK);
    bD3.place(7, 6, C.BLACK);
    bD3.place(5, 7, C.BLACK);
    bD3.place(4, 7, C.BLACK);
    bD3.place(12, 1, C.WHITE);
    bD3.place(12, 13, C.WHITE);
    var rD3 = CA.analyzeMove(bD3, { row: 7, col: 4 }, C.BLACK);
    t.equal(rD3.shouldCoach, true, 'missing DOUBLE_THREE triggers coach');
    t.equal(rD3.category, 'DOUBLE_THREAT', 'quiet DOUBLE_THREE -> DOUBLE_THREAT');
    t.equal(rD3.skillKey, 'doubleThreat', 'DOUBLE_THREE -> doubleThreat');
    t.deepEqual(rD3.bestMove, { row: 7, col: 7 }, 'recommends DOUBLE_THREE square');
    t.ok(rD3.highlights.forkBeams.length >= 2, 'forkBeams populated for DOUBLE_THREE');

    // 4. JUMP_LAYOUT: classic jump-four (● ● _ _ ●) beats weak adjacent move, with internal-only jumpArcs
    var bJump = new Board(15);
    bJump.place(7, 5, C.BLACK);
    bJump.place(7, 6, C.BLACK);
    bJump.place(7, 9, C.BLACK);
    bJump.place(12, 2, C.WHITE);
    bJump.place(12, 3, C.WHITE);
    var rJump = CA.analyzeMove(bJump, { row: 6, col: 5 }, C.BLACK);
    t.equal(rJump.shouldCoach, true, 'missing JUMP_FOUR triggers coach');
    t.equal(rJump.category, 'JUMP_LAYOUT', 'jump-four vs weak move -> JUMP_LAYOUT');
    t.equal(rJump.skillKey, 'jumpLayout', 'JUMP_LAYOUT -> jumpLayout');
    t.ok(
      rJump.bestMove.row === 7 && (rJump.bestMove.col === 7 || rJump.bestMove.col === 8),
      'recommends jump-four cell (7,7) or (7,8), got ' + JSON.stringify(rJump.bestMove)
    );
    t.ok(rJump.highlights.jumpArcs.length >= 1, 'jumpArcs populated');
    var arc = rJump.highlights.jumpArcs[0];
    t.ok(arc.from && arc.skip && arc.to, 'jumpArc has from/skip/to');
    var minCol = Math.min(arc.from[1], arc.to[1]);
    var maxCol = Math.max(arc.from[1], arc.to[1]);
    t.ok(arc.skip[0] === 7 && arc.skip[1] > minCol && arc.skip[1] < maxCol, 'jumpArc.skip is strictly internal');

    // 5. ATTACK_DEFEND_COMBO: blocking opp live-three on the side that also builds own live-three
    var bCombo = new Board(15);
    bCombo.place(7, 5, C.WHITE);
    bCombo.place(7, 6, C.WHITE);
    bCombo.place(7, 7, C.WHITE);
    bCombo.place(5, 8, C.BLACK);
    bCombo.place(6, 8, C.BLACK);
    var rCombo = CA.analyzeMove(bCombo, { row: 7, col: 4 }, C.BLACK);
    t.equal(rCombo.shouldCoach, true, 'blocking useless side triggers coach');
    t.equal(rCombo.category, 'ATTACK_DEFEND_COMBO', 'attack+defend side -> ATTACK_DEFEND_COMBO');
    t.equal(rCombo.skillKey, 'twoBirds', 'ATTACK_DEFEND_COMBO -> twoBirds');
    t.deepEqual(rCombo.bestMove, { row: 7, col: 8 }, 'recommends combo square (7,8)');
    t.ok(rCombo.highlights.forkBeams.length >= 2, 'forkBeams populated for ATTACK_DEFEND_COMBO');

    // 6. BETTER_GLOBAL_SPOT: cramped dead corner move vs wide-open active region
    var bGlobal = new Board(15);
    bGlobal.place(7, 7, C.WHITE);
    bGlobal.place(7, 8, C.WHITE);
    bGlobal.place(6, 6, C.WHITE);
    bGlobal.place(9, 4, C.BLACK);
    bGlobal.place(10, 5, C.BLACK);
    var rGlobal = CA.analyzeMove(bGlobal, { row: 0, col: 0 }, C.BLACK);
    t.equal(rGlobal.shouldCoach, true, 'dead corner move triggers coach');
    t.equal(rGlobal.category, 'BETTER_GLOBAL_SPOT', 'dead corner vs center -> BETTER_GLOBAL_SPOT');
    t.equal(rGlobal.skillKey, 'globalVision', 'BETTER_GLOBAL_SPOT -> globalVision');
    t.ok(
      Math.max(Math.abs(rGlobal.bestMove.row - 0), Math.abs(rGlobal.bestMove.col - 0)) >= 3 &&
      rGlobal.bestMove.row >= 2 && rGlobal.bestMove.row <= 12 &&
      rGlobal.bestMove.col >= 2 && rGlobal.bestMove.col <= 12,
      'recommends wide-open inner region away from dead corner, got ' + JSON.stringify(rGlobal.bestMove)
    );
  });

  register('test_coach_no_nagging_on_good_move_and_praise', function (t) {
    var CA = root.Wuziqi.CoachAnalyzer;
    var C = root.Wuziqi.Constants;
    var Board = root.Wuziqi.Board;

    // Playing winning FIVE must never be scolded
    var bWin = new Board(15);
    bWin.place(7, 4, C.BLACK);
    bWin.place(7, 5, C.BLACK);
    bWin.place(7, 6, C.BLACK);
    bWin.place(7, 7, C.BLACK);
    bWin.place(10, 4, C.WHITE);
    bWin.place(10, 5, C.WHITE);
    bWin.place(10, 6, C.WHITE);
    bWin.place(10, 7, C.WHITE);
    bWin.place(10, 8, C.BLACK);
    var rWin = CA.analyzeMove(bWin, { row: 7, col: 3 }, C.BLACK);
    t.equal(rWin.shouldCoach, false, 'playing immediate FIVE must NOT coach');
    t.equal(rWin.shouldPraise, true, 'playing immediate FIVE earns praise');
    t.equal(rWin.skillKey, 'priority', 'immediate FIVE praise skillKey -> priority');

    // Playing best move or symmetric equivalent on JUMP_THREE board -> no coaching + praise jumpLayout
    var bJump = new Board(15);
    bJump.place(7, 5, C.BLACK);
    bJump.place(7, 8, C.BLACK);
    bJump.place(12, 2, C.WHITE);
    bJump.place(2, 12, C.WHITE);

    var rJ6 = CA.analyzeMove(bJump, { row: 7, col: 6 }, C.BLACK);
    var rJ7 = CA.analyzeMove(bJump, { row: 7, col: 7 }, C.BLACK);
    t.equal(rJ6.shouldCoach, false, '(7,6) jump-three must NOT coach');
    t.equal(rJ7.shouldCoach, false, 'symmetric (7,7) jump-three must NOT coach');
    t.equal(rJ6.shouldPraise, true, '(7,6) jump-three earns praise');
    t.equal(rJ6.skillKey, 'jumpLayout', 'jump-three praise skillKey -> jumpLayout');
    t.equal(rJ7.shouldPraise, true, '(7,7) symmetric jump-three earns praise');
    t.equal(rJ7.skillKey, 'jumpLayout', 'symmetric jump-three praise skillKey -> jumpLayout');

    // Playing best or symmetric JUMP_FOUR -> no coaching + praise jumpLayout
    var bJ4 = new Board(15);
    bJ4.place(7, 5, C.BLACK);
    bJ4.place(7, 6, C.BLACK);
    bJ4.place(7, 9, C.BLACK);
    bJ4.place(12, 2, C.WHITE);
    bJ4.place(12, 3, C.WHITE);
    var rJ4a = CA.analyzeMove(bJ4, { row: 7, col: 7 }, C.BLACK);
    var rJ4b = CA.analyzeMove(bJ4, { row: 7, col: 8 }, C.BLACK);
    t.equal(rJ4a.shouldCoach, false, '(7,7) jump-four must NOT coach');
    t.equal(rJ4b.shouldCoach, false, 'symmetric (7,8) jump-four must NOT coach');
    t.equal(rJ4a.shouldPraise, true, '(7,7) jump-four earns praise');
    t.equal(rJ4b.shouldPraise, true, '(7,8) symmetric jump-four earns praise');

    // Playing independent ATTACK_DEFEND_COMBO -> no coaching + praise twoBirds
    var bCombo = new Board(15);
    bCombo.place(7, 5, C.WHITE);
    bCombo.place(7, 6, C.WHITE);
    bCombo.place(7, 7, C.WHITE);
    bCombo.place(5, 8, C.BLACK);
    bCombo.place(6, 8, C.BLACK);
    var rComboGood = CA.analyzeMove(bCombo, { row: 7, col: 8 }, C.BLACK);
    t.equal(rComboGood.shouldCoach, false, 'combo (7,8) must NOT coach');
    t.equal(rComboGood.shouldPraise, true, 'combo (7,8) earns praise');
    t.equal(rComboGood.skillKey, 'twoBirds', 'combo praise skillKey -> twoBirds');

    // Playing independent DOUBLE_THREE -> no coaching + praise doubleThreat
    var bD3 = new Board(15);
    bD3.place(7, 5, C.BLACK);
    bD3.place(7, 6, C.BLACK);
    bD3.place(5, 7, C.BLACK);
    bD3.place(4, 7, C.BLACK);
    bD3.place(12, 1, C.WHITE);
    bD3.place(12, 13, C.WHITE);

    var rD3 = CA.analyzeMove(bD3, { row: 7, col: 7 }, C.BLACK);
    t.equal(rD3.shouldCoach, false, 'playing DOUBLE_THREE must NOT coach');
    t.equal(rD3.shouldPraise, true, 'playing DOUBLE_THREE earns praise');
    t.equal(rD3.skillKey, 'doubleThreat', 'DOUBLE_THREE praise skillKey -> doubleThreat');

    // scanGlobalBoard returns dangerPoints & goodPoints
    var bScan = new Board(15);
    bScan.place(2, 5, C.WHITE);
    bScan.place(2, 6, C.WHITE);
    bScan.place(2, 7, C.WHITE);
    bScan.place(10, 5, C.BLACK);
    bScan.place(10, 6, C.BLACK);
    var scan = CA.scanGlobalBoard(bScan, C.BLACK);
    t.ok(Array.isArray(scan.dangerPoints) && scan.dangerPoints.length >= 2, 'scanGlobalBoard finds White live-three threats');
    t.ok(Array.isArray(scan.goodPoints) && scan.goodPoints.length >= 1, 'scanGlobalBoard finds goodPoints');
  });

  register('test_explainer_chinese_copy_non_empty', function (t) {
    var EX = root.Wuziqi.CoachExplainer;
    var C = root.Wuziqi.Constants;
    t.ok(EX && typeof EX.formatAdvice === 'function', 'Wuziqi.CoachExplainer.formatAdvice should exist');
    t.ok(typeof EX.formatPraise === 'function', 'Wuziqi.CoachExplainer.formatPraise should exist');

    var categories = [
      { category: 'OPENING_CENTER', skillKey: 'globalVision' },
      { category: 'MISSED_WIN', skillKey: 'priority' },
      { category: 'MISSED_DEFENSE', skillKey: 'globalVision' },
      { category: 'DOUBLE_THREAT', skillKey: 'doubleThreat' },
      { category: 'JUMP_LAYOUT', skillKey: 'jumpLayout' },
      { category: 'ATTACK_DEFEND_COMBO', skillKey: 'twoBirds' },
      { category: 'BETTER_GLOBAL_SPOT', skillKey: 'globalVision' }
    ];

    for (var i = 0; i < categories.length; i++) {
      var item = categories[i];
      var advice = EX.formatAdvice({
        shouldCoach: true,
        category: item.category,
        skillKey: item.skillKey,
        bestMove: { row: 7, col: 7 },
        childMove: { row: 0, col: 0 },
        highlights: { dangerLines: [], jumpArcs: [], forkBeams: [], focusSpot: [7, 7] }
      }, 15);
      t.ok(typeof advice.title === 'string' && advice.title.length > 0, item.category + ' title non-empty');
      t.ok(typeof advice.body === 'string' && advice.body.length > 0, item.category + ' body non-empty');
      t.ok(advice.body.length <= 65, item.category + ' body <= 65 chars (got ' + advice.body.length + ')');
      t.ok(typeof advice.speechText === 'string' && advice.speechText.length > 0, item.category + ' speechText non-empty');
      t.equal(advice.skillKey, item.skillKey, item.category + ' skillKey preserved');
      t.ok(advice.skillName && advice.badgeEmoji, item.category + ' skillName & badgeEmoji populated');
      t.ok(/[\u4e00-\u9fa5]/.test(advice.title + advice.body), item.category + ' copy contains Chinese');
    }

    var skillKeys = Object.keys(C.SKILLS);
    for (var j = 0; j < skillKeys.length; j++) {
      var praise = EX.formatPraise({ shouldPraise: true, skillKey: skillKeys[j] });
      t.ok(praise.title && praise.body && praise.badgeEmoji, skillKeys[j] + ' praise non-empty');
      t.equal(praise.skillKey, skillKeys[j], skillKeys[j] + ' praise skillKey matches');
    }
  });

  register('test_review_extracts_turning_points_and_filters', function (t) {
    var RV = root.Wuziqi.Review;
    var C = root.Wuziqi.Constants;
    var Board = root.Wuziqi.Board;
    t.ok(RV && typeof RV.analyzeGame === 'function', 'Wuziqi.Review.analyzeGame should exist');
    t.ok(typeof RV.analyzeMoveStep === 'function', 'Wuziqi.Review.analyzeMoveStep should exist');
    t.ok(typeof RV.finalizeTurningPoints === 'function', 'Wuziqi.Review.finalizeTurningPoints should exist');

    // 12-move sample game with an obvious missed defense by Black at moveIndex 6
    var game12 = [
      { row: 7, col: 7, color: C.BLACK }, // 0 B
      { row: 6, col: 5, color: C.WHITE }, // 1 W
      { row: 8, col: 7, color: C.BLACK }, // 2 B
      { row: 6, col: 6, color: C.WHITE }, // 3 W
      { row: 9, col: 6, color: C.BLACK }, // 4 B
      { row: 6, col: 7, color: C.WHITE }, // 5 W -> LIVE_THREE at row 6 (5,6,7)!
      { row: 11, col: 11, color: C.BLACK }, // 6 B -> BLUNDER! Ignores White's LIVE_THREE!
      { row: 6, col: 8, color: C.WHITE }, // 7 W -> LIVE_FOUR at row 6 (5,6,7,8)!
      { row: 6, col: 9, color: C.BLACK }, // 8 B -> blocks right side, leaves (6,4) open
      { row: 10, col: 12, color: C.WHITE }, // 9 W -> misses FIVE at (6,4)
      { row: 6, col: 4, color: C.BLACK }, // 10 B -> blocks White's FIVE at (6,4)
      { row: 5, col: 6, color: C.WHITE } // 11 W
    ];

    var progressCalls = [];
    var revAll = RV.analyzeGame(game12, 15, {
      sideFilter: 'all',
      maxPoints: 3,
      onProgress: function (ratio) { progressCalls.push(ratio); }
    });
    t.ok(revAll.turningPoints.length >= 1 && revAll.turningPoints.length <= 3, '12-move game yields 1..3 turning points');
    t.ok(
      revAll.turningPoints.some(function (tp) { return tp.moveIndex === 6 && tp.category === 'MISSED_DEFENSE'; }),
      'turning points pinpoint Black blunder at moveIndex 6, got ' + JSON.stringify(revAll.turningPoints.map(function (p) { return [p.moveIndex, p.category]; }))
    );
    t.ok(typeof revAll.summaryText === 'string' && revAll.summaryText.length > 0, 'summaryText non-empty');
    t.equal(progressCalls.length, 12, 'onProgress called once per move');
    t.equal(progressCalls[11], 1, 'final progress reaches 1');

    // sideFilter: 'black' keeps only Black moves
    var revBlack = RV.analyzeGame(game12, 15, { sideFilter: 'black', maxPoints: 3 });
    t.ok(revBlack.turningPoints.length >= 1, 'black filter yields >= 1 turning point');
    for (var i = 0; i < revBlack.turningPoints.length; i++) {
      t.equal(revBlack.turningPoints[i].color, C.BLACK, 'sideFilter black keeps only BLACK moves');
    }

    // Step helper + finalizeTurningPoints matches analyzeGame
    var boardStep = new Board(15);
    var steps = [];
    for (var k = 0; k < game12.length; k++) {
      steps.push(RV.analyzeMoveStep(boardStep, game12[k], 15));
      boardStep.place(game12[k].row, game12[k].col, game12[k].color);
    }
    var fromSteps = RV.finalizeTurningPoints(steps, { sideFilter: 'black', maxPoints: 3 });
    t.equal(fromSteps.turningPoints.length, revBlack.turningPoints.length, 'finalizeTurningPoints matches analyzeGame count');

    // 2-move normal game -> turningPoints: []
    var game2 = [
      { row: 7, col: 7, color: C.BLACK },
      { row: 6, col: 6, color: C.WHITE }
    ];
    var rev2 = RV.analyzeGame(game2, 15, { sideFilter: 'all', maxPoints: 3 });
    t.deepEqual(rev2.turningPoints, [], '2-move normal game returns empty turningPoints');
    t.ok(typeof rev2.summaryText === 'string' && rev2.summaryText.length > 0, '2-move game still produces summaryText');
  });

  register('test_coach_review_fixes_regressions', function (t) {
    var CA = root.Wuziqi.CoachAnalyzer;
    var AI = root.Wuziqi.AI;
    var C = root.Wuziqi.Constants;
    var Board = root.Wuziqi.Board;

    // 1a. Blocking mandatory oppWins[0] when opponent also has secondary LIVE_THREE -> must NOT coach
    var bForceWithL3 = new Board(15);
    bForceWithL3.place(10, 4, C.WHITE);
    bForceWithL3.place(10, 5, C.WHITE);
    bForceWithL3.place(10, 6, C.WHITE);
    bForceWithL3.place(10, 7, C.WHITE);
    bForceWithL3.place(10, 8, C.BLACK);
    bForceWithL3.place(2, 5, C.WHITE);
    bForceWithL3.place(2, 6, C.WHITE);
    bForceWithL3.place(2, 7, C.WHITE);
    var rBlockWithL3 = CA.analyzeMove(bForceWithL3, { row: 10, col: 3 }, C.BLACK);
    t.equal(rBlockWithL3.shouldCoach, false, 'mandatory rush-four block with secondary opp LIVE_THREE must NOT coach');

    // 1b. Blocking mandatory oppWins[0] when player also has DOUBLE_THREE -> must NOT coach
    var bForceWithD3 = new Board(15);
    bForceWithD3.place(10, 4, C.WHITE);
    bForceWithD3.place(10, 5, C.WHITE);
    bForceWithD3.place(10, 6, C.WHITE);
    bForceWithD3.place(10, 7, C.WHITE);
    bForceWithD3.place(10, 8, C.BLACK);
    bForceWithD3.place(7, 5, C.BLACK);
    bForceWithD3.place(7, 6, C.BLACK);
    bForceWithD3.place(5, 7, C.BLACK);
    bForceWithD3.place(4, 7, C.BLACK);
    var rBlockWithD3 = CA.analyzeMove(bForceWithD3, { row: 10, col: 3 }, C.BLACK);
    t.equal(rBlockWithD3.shouldCoach, false, 'mandatory rush-four block with own DOUBLE_THREE must NOT coach');

    // 1c. oppWins.length >= 2 (open four) -> blocking one end returns shouldCoach: false && shouldPraise: false
    var bOpen4 = new Board(15);
    bOpen4.place(10, 4, C.WHITE);
    bOpen4.place(10, 5, C.WHITE);
    bOpen4.place(10, 6, C.WHITE);
    bOpen4.place(10, 7, C.WHITE);
    bOpen4.place(5, 5, C.BLACK);
    var rOpen4 = CA.analyzeMove(bOpen4, { row: 10, col: 3 }, C.BLACK);
    t.equal(rOpen4.shouldCoach, false, 'blocking one end of open four must NOT coach');
    t.equal(rOpen4.shouldPraise, false, 'blocking one end of open four must NOT praise');

    // 2. Unsafe FOUR_THREE whose forced block grants opponent LIVE_FOUR -> NOT recommended & NOT praised as forcing win
    var bUnsafe43 = new Board(15);
    bUnsafe43.place(7, 4, C.WHITE);
    bUnsafe43.place(7, 5, C.BLACK);
    bUnsafe43.place(7, 6, C.BLACK);
    bUnsafe43.place(7, 8, C.BLACK);
    bUnsafe43.place(5, 7, C.BLACK);
    bUnsafe43.place(6, 7, C.BLACK);
    // White vertical LIVE_THREE below (7,9): forced block at (7,9) completes White LIVE_FOUR
    bUnsafe43.place(8, 9, C.WHITE);
    bUnsafe43.place(9, 9, C.WHITE);
    bUnsafe43.place(10, 9, C.WHITE);
    var rSkipUnsafe43 = CA.analyzeMove(bUnsafe43, { row: 5, col: 5 }, C.BLACK);
    t.notEqual(rSkipUnsafe43.category, 'DOUBLE_THREAT', 'unsafe FOUR_THREE must NOT be recommended as DOUBLE_THREAT');
    var rPlayUnsafe43 = CA.analyzeMove(bUnsafe43, { row: 7, col: 7 }, C.BLACK);
    t.ok(
      !(rPlayUnsafe43.shouldPraise && rPlayUnsafe43.skillKey === 'doubleThreat'),
      'unsafe FOUR_THREE must NOT be praised as doubleThreat forcing win'
    );

    // 3. scoreDiff scale: bMissL4 (Tier 4 MISSED_WIN) strictly positive and > Tier 5 MISSED_DEFENSE
    var bMissL4 = new Board(15);
    bMissL4.place(7, 5, C.BLACK);
    bMissL4.place(7, 6, C.BLACK);
    bMissL4.place(7, 7, C.BLACK);
    bMissL4.place(11, 5, C.WHITE);
    bMissL4.place(11, 6, C.WHITE);
    bMissL4.place(11, 7, C.WHITE);
    var rMissL4 = CA.analyzeMove(bMissL4, { row: 11, col: 4 }, C.BLACK);

    var bDefUrgent = new Board(15);
    bDefUrgent.place(2, 5, C.WHITE);
    bDefUrgent.place(2, 7, C.WHITE);
    bDefUrgent.place(2, 8, C.WHITE);
    bDefUrgent.place(11, 10, C.BLACK);
    var rDefUrgent = CA.analyzeMove(bDefUrgent, { row: 11, col: 11 }, C.BLACK);

    t.ok(rMissL4.scoreDiff > 0, 'bMissL4 scoreDiff must be strictly positive (got ' + rMissL4.scoreDiff + ')');
    t.ok(
      rMissL4.scoreDiff > rDefUrgent.scoreDiff,
      'Tier 4 MISSED_WIN scoreDiff (' + rMissL4.scoreDiff + ') must strictly exceed Tier 5 MISSED_DEFENSE (' + rDefUrgent.scoreDiff + ')'
    );

    // 4. Anti-nagging: when searchGap <= 0, static pointGap >= 5000 must NOT trigger Tiers 7–9
    var bAntiNag = new Board(15);
    bAntiNag.place(7, 5, C.BLACK);
    bAntiNag.place(7, 6, C.BLACK);
    bAntiNag.place(7, 9, C.BLACK);
    bAntiNag.place(12, 2, C.WHITE);
    bAntiNag.place(12, 3, C.WHITE);

    var origChooseMove = AI.chooseMove;
    var callNum = 0;
    try {
      AI.chooseMove = function () {
        callNum++;
        if (callNum === 1) {
          // aiRes: recommends jump-four (7,7) (huge static pointGap vs (6,5))
          return { row: 7, col: 7, score: 1000, depth: 4, nodes: 1, reason: 'search', vcfLine: null, elapsedMs: 1 };
        }
        // oppRes: returns -1200 -> childEval = +1200 -> searchGap = -200 <= 0
        return { row: 12, col: 4, score: -1200, depth: 3, nodes: 1, reason: 'search', vcfLine: null, elapsedMs: 1 };
      };
      var rSearchBeats = CA.analyzeMove(bAntiNag, { row: 6, col: 5 }, C.BLACK);
      t.equal(rSearchBeats.shouldCoach, false, 'searchGap <= 0 must NOT trigger coaching despite large static pointGap');
      t.equal(rSearchBeats.scoreDiff, 0, 'scoreDiff clamped to 0 when searchGap <= 0');
    } finally {
      AI.chooseMove = origChooseMove;
    }
  });

  // =========================================================
  // Task 5: Five-Skill 15-Puzzle Interactive Curriculum Tests
  // =========================================================

  function hasChinese(str) {
    return typeof str === 'string' && /[\u4e00-\u9fa5]/.test(str);
  }

  function hasAnyFive(board) {
    var size = board.size;
    for (var r = 0; r < size; r++) {
      for (var c = 0; c < size; c++) {
        var color = board.get(r, c);
        if (color !== 0 && board.checkWinAt(r, c, color) !== null) {
          return { row: r, col: c, color: color };
        }
      }
    }
    return null;
  }

  function buildPuzzleBoard(Board, puzzle) {
    var board = new Board(puzzle.size);
    for (var i = 0; i < puzzle.stones.length; i++) {
      var s = puzzle.stones[i];
      board.place(s.row, s.col, s.color);
    }
    return board;
  }

  function assertValidHighlights(t, hl, label) {
    t.ok(hl && typeof hl === 'object', label + ' highlights must be an object');
    t.ok(Array.isArray(hl.dangerLines), label + ' highlights.dangerLines must be an array');
    t.ok(Array.isArray(hl.jumpArcs), label + ' highlights.jumpArcs must be an array');
    t.ok(Array.isArray(hl.forkBeams), label + ' highlights.forkBeams must be an array');
    t.ok(
      hl.focusSpot === null ||
        (Array.isArray(hl.focusSpot) &&
          hl.focusSpot.length === 2 &&
          typeof hl.focusSpot[0] === 'number' &&
          typeof hl.focusSpot[1] === 'number'),
      label + ' highlights.focusSpot must be null or [r, c]'
    );
  }

  register('test_puzzles_inventory_and_integrity', function (t) {
    var Puzzles = root.Wuziqi.Puzzles;
    var C = root.Wuziqi.Constants;
    var Board = root.Wuziqi.Board;
    var P = root.Wuziqi.Patterns;

    t.ok(Puzzles && Array.isArray(Puzzles.CHAPTERS), 'Wuziqi.Puzzles.CHAPTERS should exist');
    t.ok(Array.isArray(Puzzles.LIST), 'Wuziqi.Puzzles.LIST should exist');
    t.ok(typeof Puzzles.getById === 'function', 'Wuziqi.Puzzles.getById should exist');
    t.ok(typeof Puzzles.validateStep === 'function', 'Wuziqi.Puzzles.validateStep should exist');

    var expectedChapters = ['globalVision', 'jumpLayout', 'priority', 'twoBirds', 'doubleThreat'];
    t.equal(Puzzles.CHAPTERS.length, 5, 'must have exactly 5 chapters');
    var chapterCounts = {};
    for (var ch = 0; ch < Puzzles.CHAPTERS.length; ch++) {
      var chapter = Puzzles.CHAPTERS[ch];
      t.equal(chapter.key, expectedChapters[ch], 'chapter order key at index ' + ch);
      t.ok(hasChinese(chapter.title), 'chapter title must be Chinese: ' + chapter.key);
      t.ok(hasChinese(chapter.intro), 'chapter intro must be Chinese: ' + chapter.key);
      chapterCounts[chapter.key] = 0;
    }

    t.equal(Puzzles.LIST.length, 15, 'must have exactly 15 puzzles');
    t.equal(Puzzles.getById('non-existent'), null, 'getById returns null for unknown id');

    var seenIds = {};
    var expectedIds = [
      '1-1', '1-2', '1-3',
      '2-1', '2-2', '2-3',
      '3-1', '3-2', '3-3',
      '4-1', '4-2', '4-3',
      '5-1', '5-2', '5-3'
    ];
    var twoStepIds = { '2-3': true, '4-3': true, '5-1': true };

    for (var i = 0; i < Puzzles.LIST.length; i++) {
      var pz = Puzzles.LIST[i];
      t.equal(pz.id, expectedIds[i], 'puzzle id order at index ' + i);
      t.ok(!seenIds[pz.id], 'duplicate puzzle id: ' + pz.id);
      seenIds[pz.id] = true;
      t.deepEqual(Puzzles.getById(pz.id), pz, 'getById returns exact puzzle for ' + pz.id);

      t.ok(chapterCounts[pz.chapterKey] !== undefined, pz.id + ' valid chapterKey');
      chapterCounts[pz.chapterKey]++;
      t.equal(pz.size, 13, pz.id + ' must be 13x13');
      t.ok(hasChinese(pz.title), pz.id + ' Chinese title');
      t.ok(hasChinese(pz.intro), pz.id + ' Chinese intro');
      t.ok(Array.isArray(pz.stones) && pz.stones.length >= 3, pz.id + ' has initial stones');

      var coordSeen = {};
      var board = new Board(pz.size);
      for (var s = 0; s < pz.stones.length; s++) {
        var st = pz.stones[s];
        t.ok(board.inBounds(st.row, st.col), pz.id + ' stone in bounds: (' + st.row + ',' + st.col + ')');
        t.ok(st.color === C.BLACK || st.color === C.WHITE, pz.id + ' stone color valid');
        var ck = st.row + ',' + st.col;
        t.ok(!coordSeen[ck], pz.id + ' duplicate stone coord: ' + ck);
        coordSeen[ck] = true;
        var placed = board.place(st.row, st.col, st.color);
        t.equal(placed.ok, true, pz.id + ' initial stone placed');
      }

      var existingFive = hasAnyFive(board);
      t.equal(existingFive, null, pz.id + ' must NOT start with 5-in-a-row');

      // On non-priority puzzles, neither player should start with an accidental immediate FIVE win
      if (pz.id !== '1-1' && pz.id !== '3-1' && pz.id !== '3-2' && pz.id !== '4-3') {
        t.equal(P.findImmediateWins(board, C.BLACK).length, 0, pz.id + ' must have no unintended Black immediate FIVE');
        t.equal(P.findImmediateWins(board, C.WHITE).length, 0, pz.id + ' must have no unintended White immediate FIVE');
      }
      if (pz.id === '1-1' || pz.id === '3-2' || pz.id === '4-3') {
        t.equal(P.findImmediateWins(board, C.BLACK).length, 0, pz.id + ' must have no Black immediate FIVE');
        t.equal(P.findImmediateWins(board, C.WHITE).length, 1, pz.id + ' must have exactly 1 White RUSH_FOUR win spot');
      }

      var wantSteps = twoStepIds[pz.id] ? 2 : 1;
      t.ok(Array.isArray(pz.steps) && pz.steps.length === wantSteps, pz.id + ' step count must be ' + wantSteps);

      for (var k = 0; k < pz.steps.length; k++) {
        var step = pz.steps[k];
        t.ok(Array.isArray(step.expectedMoves) && step.expectedMoves.length >= 1, pz.id + ' step ' + k + ' expectedMoves');
        t.ok(hasChinese(step.hintText), pz.id + ' step ' + k + ' Chinese hintText');
        t.ok(hasChinese(step.successText), pz.id + ' step ' + k + ' Chinese successText');
        t.ok(hasChinese(step.wrongText), pz.id + ' step ' + k + ' Chinese wrongText');

        var hr = step.hintRegion;
        t.ok(hr && typeof hr === 'object', pz.id + ' step ' + k + ' hintRegion exists');
        t.ok(
          hr.rMin >= 0 && hr.rMax < 13 && hr.rMin <= hr.rMax &&
            hr.cMin >= 0 && hr.cMax < 13 && hr.cMin <= hr.cMax,
          pz.id + ' step ' + k + ' hintRegion in bounds'
        );
        t.ok(
          (hr.rMax - hr.rMin) === 4 && (hr.cMax - hr.cMin) === 4,
          pz.id + ' step ' + k + ' hintRegion should be 5x5'
        );
        var em0 = step.expectedMoves[0];
        t.ok(
          em0[0] >= hr.rMin && em0[0] <= hr.rMax && em0[1] >= hr.cMin && em0[1] <= hr.cMax,
          pz.id + ' step ' + k + ' hintRegion must contain expectedMoves[0]'
        );
      }
    }

    for (var key in chapterCounts) {
      if (Object.prototype.hasOwnProperty.call(chapterCounts, key)) {
        t.equal(chapterCounts[key], 3, 'chapter ' + key + ' must have exactly 3 puzzles');
      }
    }
  });

  register('test_puzzles_all_15_solutions_and_distractors', function (t) {
    var Puzzles = root.Wuziqi.Puzzles;
    var C = root.Wuziqi.Constants;
    var Board = root.Wuziqi.Board;
    var P = root.Wuziqi.Patterns;

    // Deliberate tactical distractors for every puzzle (step index -> array of wrong [r, c] moves)
    var distractors = {
      '1-1': [[2, 4], [3, 3]],
      '1-2': [[6, 9], [6, 6], [3, 2], [8, 2]],
      '1-3': [[1, 8], [4, 10]],
      '2-1': [[6, 3], [6, 6]],
      '2-2': [[6, 5], [7, 6]],
      '2-3': [[6, 5], [7, 6]],
      '3-1': [[9, 2]],
      '3-2': [[5, 6], [5, 3]],
      '3-3': [[10, 3], [10, 7]],
      '4-1': [[6, 3]],
      '4-2': [[6, 5], [7, 7]],
      '4-3': [[10, 7], [6, 10]],
      '5-1': [[6, 3], [3, 6]],
      '5-2': [[6, 7], [3, 6]],
      '5-3': [[6, 5], [5, 6]]
    };

    var step2Distractors = {
      '2-3': [[2, 6]],
      '4-3': [[5, 11]],
      '5-1': [[6, 3]]
    };

    for (var i = 0; i < Puzzles.LIST.length; i++) {
      var pz = Puzzles.LIST[i];
      var board = buildPuzzleBoard(Board, pz);

      // Verify occupied cell rejection
      var occ = pz.stones[0];
      var occRes = Puzzles.validateStep(pz, 0, board, occ.row, occ.col);
      t.equal(occRes.correct, false, pz.id + ' rejects occupied cell');
      t.ok(hasChinese(occRes.message), pz.id + ' occupied cell message is Chinese');

      // Verify out-of-bounds rejection
      var oobRes = Puzzles.validateStep(pz, 0, board, -1, 13);
      t.equal(oobRes.correct, false, pz.id + ' rejects out-of-bounds cell');

      // Verify Step 0 distractors fail with non-empty Chinese guidance
      var dList = distractors[pz.id];
      t.ok(Array.isArray(dList) && dList.length >= 1, pz.id + ' has distractor list');
      for (var d = 0; d < dList.length; d++) {
        var dm = dList[d];
        t.ok(board.isEmpty(dm[0], dm[1]), pz.id + ' distractor (' + dm[0] + ',' + dm[1] + ') is empty');
        var dRes = Puzzles.validateStep(pz, 0, board, dm[0], dm[1]);
        t.equal(dRes.correct, false, pz.id + ' distractor (' + dm[0] + ',' + dm[1] + ') must fail');
        t.equal(dRes.isFinalStep, false, pz.id + ' distractor isFinalStep false');
        t.equal(dRes.aiReply, null, pz.id + ' distractor aiReply null');
        t.ok(hasChinese(dRes.message), pz.id + ' distractor returns Chinese guidance');
        assertValidHighlights(t, dRes.highlights, pz.id + ' distractor');
      }

      // Verify every step along the canonical solution (expectedMoves[0])
      var replay = buildPuzzleBoard(Board, pz);
      for (var stepIdx = 0; stepIdx < pz.steps.length; stepIdx++) {
        var step = pz.steps[stepIdx];
        var hashBefore = [replay.hashLo, replay.hashHi, replay.moveCount];

        // On Step 1 of 2-step puzzles, verify step 2 distractors too
        if (stepIdx === 1 && step2Distractors[pz.id]) {
          var s2d = step2Distractors[pz.id];
          for (var d2 = 0; d2 < s2d.length; d2++) {
            var m2 = s2d[d2];
            t.ok(replay.isEmpty(m2[0], m2[1]), pz.id + ' step 2 distractor is empty');
            var r2 = Puzzles.validateStep(pz, stepIdx, replay, m2[0], m2[1]);
            t.equal(r2.correct, false, pz.id + ' step 2 distractor (' + m2[0] + ',' + m2[1] + ') must fail');
            t.ok(hasChinese(r2.message), pz.id + ' step 2 distractor has Chinese message');
          }
        }

        // Verify ALL declared equivalent expectedMoves pass validator on the same boardBefore
        for (var e = 0; e < step.expectedMoves.length; e++) {
          var em = step.expectedMoves[e];
          t.ok(replay.isEmpty(em[0], em[1]), pz.id + ' step ' + stepIdx + ' expected move (' + em[0] + ',' + em[1] + ') empty');
          var vRes = Puzzles.validateStep(pz, stepIdx, replay, em[0], em[1]);
          t.equal(vRes.correct, true, pz.id + ' step ' + stepIdx + ' expected move (' + em[0] + ',' + em[1] + ') must pass');
          t.equal(
            vRes.isFinalStep,
            stepIdx === pz.steps.length - 1,
            pz.id + ' step ' + stepIdx + ' isFinalStep'
          );
          t.ok(hasChinese(vRes.message), pz.id + ' step ' + stepIdx + ' success message is Chinese');
          assertValidHighlights(t, vRes.highlights, pz.id + ' step ' + stepIdx + ' success');
          t.deepEqual([replay.hashLo, replay.hashHi, replay.moveCount], hashBefore, pz.id + ' validateStep must not mutate boardBefore');
        }

        // Advance along canonical expectedMoves[0]
        var sol = step.expectedMoves[0];
        var solRes = Puzzles.validateStep(pz, stepIdx, replay, sol[0], sol[1]);
        var blackPlaced = replay.place(sol[0], sol[1], C.BLACK);
        t.equal(blackPlaced.ok, true, pz.id + ' step ' + stepIdx + ' Black move placed');

        if (!solRes.isFinalStep) {
          t.ok(
            Array.isArray(solRes.aiReply) && solRes.aiReply.length === 2,
            pz.id + ' step ' + stepIdx + ' non-final step must return aiReply [r, c]'
          );
          t.ok(
            replay.isEmpty(solRes.aiReply[0], solRes.aiReply[1]),
            pz.id + ' step ' + stepIdx + ' aiReply must be legal and non-overlapping'
          );
          t.ok(
            !(solRes.aiReply[0] === sol[0] && solRes.aiReply[1] === sol[1]),
            pz.id + ' step ' + stepIdx + ' aiReply must not overlap Black move'
          );
          var whitePlaced = replay.place(solRes.aiReply[0], solRes.aiReply[1], C.WHITE);
          t.equal(whitePlaced.ok, true, pz.id + ' step ' + stepIdx + ' aiReply placed');
          t.equal(whitePlaced.win, false, pz.id + ' step ' + stepIdx + ' aiReply must not win for White');
        } else {
          t.equal(solRes.aiReply, null, pz.id + ' final step aiReply must be null');
        }
      }
    }

    // Explicit multi-solution checks
    var p13 = Puzzles.getById('1-3');
    t.equal(p13.steps[0].expectedMoves.length, 2, '1-3 has both open ends of diagonal LIVE_THREE');
    var p31 = Puzzles.getById('3-1');
    t.equal(p31.steps[0].expectedMoves.length, 2, '3-1 accepts both winning FIVE ends');
    var p33 = Puzzles.getById('3-3');
    t.equal(p33.steps[0].expectedMoves.length, 2, '3-3 accepts both LIVE_FOUR ends');
    var p51 = Puzzles.getById('5-1');
    t.equal(p51.steps[1].expectedMoves.length, 2, '5-1 step 2 accepts both LIVE_FOUR ends of unblocked line');

    // Explicit Wuziqi.Patterns verification for key tactical puzzles
    // 1-2: internal gap of White JUMP_THREE
    var b12 = buildPuzzleBoard(Board, Puzzles.getById('1-2'));
    t.equal(P.analyzePoint(b12, 5, 2, C.WHITE).hasLiveFour, true, '1-2 (5,2) stops White LIVE_FOUR inside JUMP_THREE');
    t.ok(Puzzles.validateStep(Puzzles.getById('1-2'), 0, b12, 5, 2).highlights.dangerLines.length >= 1, '1-2 returns dangerLines');

    // 2-1: JUMP_THREE strictly outscores adjacent SLEEP_THREE and adjacent LIVE_THREE
    var b21 = buildPuzzleBoard(Board, Puzzles.getById('2-1'));
    var a21Jump = P.analyzePoint(b21, 6, 7, C.BLACK);
    var a21Left = P.analyzePoint(b21, 6, 3, C.BLACK);
    var a21Mid = P.analyzePoint(b21, 6, 6, C.BLACK);
    t.equal(a21Jump.hasJumpThree, true, '2-1 (6,7) creates JUMP_THREE');
    t.equal(a21Left.counts.SLEEP_THREE, 1, '2-1 (6,3) only creates SLEEP_THREE');
    t.ok(a21Jump.score > a21Mid.score && a21Jump.score > a21Left.score, '2-1 jump move strictly outscores adjacent moves');
    t.ok(Puzzles.validateStep(Puzzles.getById('2-1'), 0, b21, 6, 7).highlights.jumpArcs.length >= 1, '2-1 returns jumpArcs');

    // 2-2: DOUBLE_THREE with JUMP_THREE
    var b22 = buildPuzzleBoard(Board, Puzzles.getById('2-2'));
    var a22 = P.analyzePoint(b22, 6, 6, C.BLACK);
    t.equal(a22.isDoubleThree, true, '2-2 (6,6) creates DOUBLE_THREE');
    t.equal(a22.hasJumpThree, true, '2-2 (6,6) includes JUMP_THREE');
    t.ok(Puzzles.validateStep(Puzzles.getById('2-2'), 0, b22, 6, 6).highlights.forkBeams.length >= 2, '2-2 returns forkBeams');

    // 2-3: Step 1 creates JUMP_FOUR (RUSH_FOUR with isJump:true), forcing [6,5]; Step 2 creates LIVE_FOUR
    var p23 = Puzzles.getById('2-3');
    var b23 = buildPuzzleBoard(Board, p23);
    var a23s1 = P.analyzePoint(b23, 6, 6, C.BLACK);
    t.equal(a23s1.directions[0].type, C.PATTERNS.RUSH_FOUR, '2-3 step 1 horizontal is RUSH_FOUR');
    t.equal(a23s1.directions[0].isJump, true, '2-3 step 1 horizontal is JUMP_FOUR (isJump: true)');
    var r23s1 = Puzzles.validateStep(p23, 0, b23, 6, 6);
    t.ok(r23s1.highlights.jumpArcs.length >= 1, '2-3 step 1 returns jumpArcs');
    b23.place(6, 6, C.BLACK);
    t.equal(P.findImmediateWins(b23, C.BLACK).length, 1, '2-3 after step 1 Black has unique FIVE threat');
    t.deepEqual(P.findImmediateWins(b23, C.BLACK)[0], { row: 6, col: 5 }, '2-3 aiReply [6,5] is exact forced block');
    b23.place(6, 5, C.WHITE);
    t.equal(P.analyzePoint(b23, 3, 6, C.BLACK).hasLiveFour, true, '2-3 step 2 (3,6) makes LIVE_FOUR');
    t.equal(P.analyzePoint(b23, 7, 6, C.BLACK).hasLiveFour, true, '2-3 step 2 (7,6) makes LIVE_FOUR');

    // 4-1 & 4-2 & 4-3: attack+defense combos
    var b41 = buildPuzzleBoard(Board, Puzzles.getById('4-1'));
    t.equal(P.analyzePointCombined(b41, 6, 7, C.BLACK).isComboAttackDefend, true, '4-1 (6,7) is attack+defense combo');
    t.equal(P.analyzePointCombined(b41, 6, 3, C.BLACK).isComboAttackDefend, false, '4-1 (6,3) is defense only');
    var b42 = buildPuzzleBoard(Board, Puzzles.getById('4-2'));
    var c42 = P.analyzePointCombined(b42, 7, 5, C.BLACK);
    t.equal(c42.isComboAttackDefend, true, '4-2 (7,5) is attack+defense combo');
    t.equal(c42.attack.hasJumpThree, true, '4-2 (7,5) creates JUMP_THREE');
    var p43 = Puzzles.getById('4-3');
    var b43 = buildPuzzleBoard(Board, p43);
    var c43 = P.analyzePointCombined(b43, 9, 7, C.BLACK);
    t.equal(c43.defense.hasFive, true, '4-3 (9,7) blocks White RUSH_FOUR');
    t.equal(c43.attack.hasRushFour, true, '4-3 (9,7) counter-punches with RUSH_FOUR');
    b43.place(9, 7, C.BLACK);
    t.deepEqual(P.findImmediateWins(b43, C.BLACK)[0], { row: 10, col: 7 }, '4-3 aiReply [10,7] is exact forced block');
    b43.place(10, 7, C.WHITE);
    t.equal(P.analyzePoint(b43, 6, 10, C.BLACK).hasLiveFour, true, '4-3 step 2 (6,10) makes LIVE_FOUR');
    t.equal(P.analyzePoint(b43, 10, 6, C.BLACK).hasLiveFour, true, '4-3 step 2 (10,6) makes LIVE_FOUR');

    // 5-1: Step 1 DOUBLE_THREE -> forced block -> Step 2 LIVE_FOUR
    var p51 = Puzzles.getById('5-1');
    var b51 = buildPuzzleBoard(Board, p51);
    t.equal(P.analyzePoint(b51, 6, 6, C.BLACK).isDoubleThree, true, '5-1 step 1 creates DOUBLE_THREE');
    b51.place(6, 6, C.BLACK);
    b51.place(6, 7, C.WHITE);
    t.equal(P.analyzePoint(b51, 6, 3, C.BLACK).hasLiveFour, false, '5-1 blocked line cannot make LIVE_FOUR');
    t.equal(P.analyzePoint(b51, 3, 6, C.BLACK).hasLiveFour, true, '5-1 step 2 (3,6) makes LIVE_FOUR');
    t.equal(P.analyzePoint(b51, 7, 6, C.BLACK).hasLiveFour, true, '5-1 step 2 (7,6) makes LIVE_FOUR');

    // 5-2: FOUR_THREE
    var b52 = buildPuzzleBoard(Board, Puzzles.getById('5-2'));
    t.equal(P.analyzePoint(b52, 6, 6, C.BLACK).isFourThree, true, '5-2 (6,6) creates FOUR_THREE');

    // 5-3: jumping FOUR_THREE (JUMP_FOUR + JUMP_THREE)
    var b53 = buildPuzzleBoard(Board, Puzzles.getById('5-3'));
    var a53 = P.analyzePoint(b53, 6, 6, C.BLACK);
    t.equal(a53.isFourThree, true, '5-3 (6,6) creates FOUR_THREE');
    t.equal(a53.directions[0].type, C.PATTERNS.RUSH_FOUR, '5-3 horizontal is RUSH_FOUR');
    t.equal(a53.directions[0].isJump, true, '5-3 horizontal is JUMP_FOUR (isJump: true)');
    t.equal(a53.directions[1].type, C.PATTERNS.JUMP_THREE, '5-3 vertical is JUMP_THREE');
    t.equal(a53.directions[1].isJump, true, '5-3 vertical is jump pattern (isJump: true)');
    var r53 = Puzzles.validateStep(Puzzles.getById('5-3'), 0, b53, 6, 6);
    t.ok(r53.highlights.jumpArcs.length >= 2, '5-3 highlights both jump arcs');
    t.ok(r53.highlights.forkBeams.length >= 2, '5-3 highlights both fork beams');
  });

  // =========================================================
  // Task 6: Worker Bridge, Fallback Client, Avatars, Audio & Storage
  // =========================================================

  register('test_storage_persistence_and_private_mode_fallback', function (t) {
    var Storage = root.Wuziqi && root.Wuziqi.Storage;
    t.ok(Storage && typeof Storage.loadState === 'function', 'Wuziqi.Storage should exist');

    var desc = Object.getOwnPropertyDescriptor(root, 'localStorage');
    var backing = {};
    var workingMock = {
      getItem: function (k) {
        return Object.prototype.hasOwnProperty.call(backing, k) ? backing[k] : null;
      },
      setItem: function (k, v) {
        backing[k] = String(v);
      },
      removeItem: function (k) {
        delete backing[k];
      }
    };

    try {
      Object.defineProperty(root, 'localStorage', {
        configurable: true,
        writable: true,
        value: workingMock
      });

      var initState = Storage.loadState();
      t.equal(Storage.isPersistent(), true, 'isPersistent true with working localStorage');
      t.equal(initState.prefs.boardSize, 15, 'default boardSize 15');
      t.equal(initState.prefs.soundOn, true, 'default soundOn true');
      t.equal(initState.prefs.voiceOn, false, 'default voiceOn false');
      t.equal(initState.prefs.coachLevel, 'moderate', 'default coachLevel moderate');

      Storage.savePrefs({ voiceOn: true, boardSize: 13 });
      Storage.recordPuzzleSolve('1-1', 2);
      Storage.recordPuzzleSolve('1-1', 3);
      Storage.recordPuzzleSolve('1-1', 1); // should keep highest star count (3)
      Storage.incrementSkill('jumpLayout');
      Storage.incrementSkill('jumpLayout');
      Storage.recordAIResult(2, 'win');
      Storage.recordAIResult(2, 'loss');
      Storage.recordAIResult(2, 'draw');

      var reloaded = Storage.loadState();
      t.equal(reloaded.prefs.voiceOn, true, 'saved voiceOn persisted');
      t.equal(reloaded.prefs.boardSize, 13, 'saved boardSize persisted');
      t.deepEqual(reloaded.puzzles['1-1'], { solved: true, stars: 3 }, 'keeps highest puzzle stars');
      t.equal(reloaded.skills.jumpLayout, 2, 'skill count persisted');
      t.deepEqual(reloaded.aiStats[2], { wins: 1, losses: 1, draws: 1 }, 'aiStats persisted');

      // Mutating snapshot must not mutate persisted data
      reloaded.skills.jumpLayout = 999;
      t.equal(Storage.loadState().skills.jumpLayout, 2, 'loadState returns cloned snapshot');

      Storage.resetProgress();
      var afterReset = Storage.loadState();
      t.deepEqual(afterReset.puzzles, {}, 'resetProgress clears puzzles');
      t.equal(afterReset.skills.jumpLayout, 0, 'resetProgress clears skills');
      t.deepEqual(afterReset.aiStats[2], { wins: 0, losses: 0, draws: 0 }, 'resetProgress clears aiStats');
      t.equal(afterReset.prefs.voiceOn, true, 'resetProgress preserves prefs');

      // Private mode / QuotaExceededError / SecurityError fallback
      var throwingMock = {
        getItem: function () {
          var err = new Error('QuotaExceededError');
          err.name = 'QuotaExceededError';
          throw err;
        },
        setItem: function () {
          var err = new Error('QuotaExceededError');
          err.name = 'QuotaExceededError';
          throw err;
        },
        removeItem: function () {
          var err = new Error('SecurityError');
          err.name = 'SecurityError';
          throw err;
        }
      };

      Object.defineProperty(root, 'localStorage', {
        configurable: true,
        writable: true,
        value: throwingMock
      });

      Storage.savePrefs({ soundOn: false });
      Storage.recordPuzzleSolve('2-1', 3);
      Storage.incrementSkill('globalVision');
      Storage.recordAIResult(4, 'win');

      t.equal(Storage.isPersistent(), false, 'isPersistent false when localStorage throws');
      var memState = Storage.loadState();
      t.equal(memState.prefs.soundOn, false, 'in-memory fallback retains prefs');
      t.deepEqual(memState.puzzles['2-1'], { solved: true, stars: 3 }, 'in-memory fallback retains puzzles');
      t.equal(memState.skills.globalVision, 1, 'in-memory fallback retains skills');
      t.equal(memState.aiStats[4].wins, 1, 'in-memory fallback retains aiStats');
    } finally {
      if (desc) {
        Object.defineProperty(root, 'localStorage', desc);
      } else {
        delete root.localStorage;
      }
    }
  });

  register('test_client_stale_request_cancellation', function (t) {
    var Client = root.Wuziqi && root.Wuziqi.EngineClient;
    var Board = root.Wuziqi.Board;
    var C = root.Wuziqi.Constants;
    t.ok(Client && typeof Client.init === 'function', 'Wuziqi.EngineClient should exist');

    var workerDesc = Object.getOwnPropertyDescriptor(root, 'Worker');
    var canOverrideWorker = !workerDesc || workerDesc.configurable;

    function restoreWorkerEnv() {
      if (canOverrideWorker) {
        if (workerDesc) Object.defineProperty(root, 'Worker', workerDesc);
        else delete root.Worker;
      }
      Client.init();
    }

    try {
      // Force fallback cleanly across jsc, file://, and http:// / https:// without touching window.location
      if (canOverrideWorker) {
        Object.defineProperty(root, 'Worker', { configurable: true, writable: true, value: undefined });
      }
      var initInfo = Client.init({ forceFallback: true });
      t.equal(initInfo.usingWorker, false, 'fallback mode disables Worker');
      t.equal(Client.isUsingWorker(), false, 'isUsingWorker returns false');

      var board = new Board(15);
      board.place(7, 7, C.BLACK);
      board.place(7, 8, C.WHITE);
      board.place(8, 7, C.BLACK);
      board.place(6, 7, C.WHITE);
      board.place(8, 8, C.BLACK);

      var serialized = board.serialize();
      var pCancelled = Client.computeAIMove(serialized, C.WHITE, 4, { deterministic: true });
      var genAfterCancel = Client.cancelPending();
      t.ok(typeof genAfterCancel === 'number' && genAfterCancel >= 1, 'cancelPending increments generation');

      return pCancelled.then(function (cancelledRes) {
        t.equal(cancelledRes, null, 'superseded computeAIMove resolves cleanly to null');

        // Test mid-review cancellation inside onProgress
        var moves = [
          [7, 7, C.BLACK],
          [7, 8, C.WHITE],
          [8, 7, C.BLACK],
          [6, 7, C.WHITE],
          [8, 8, C.BLACK],
          [6, 8, C.WHITE]
        ];
        var progressCalls = 0;
        var revCancelled = Client.reviewGame(moves, 15, { sideFilter: 'black' }, function () {
          progressCalls++;
          if (progressCalls === 1) {
            Client.cancelPending();
          }
        });

        return revCancelled.then(function (revRes) {
          t.equal(revRes, null, 'mid-flight cancelled reviewGame resolves cleanly to null');
          t.equal(progressCalls, 1, 'reviewGame stops iterating immediately after cancelPending');

          // Normal non-cancelled round-trip checks
          return Client.computeAIMove(serialized, C.WHITE, 2, { deterministic: true }).then(function (aiRes) {
            t.ok(aiRes && typeof aiRes.row === 'number' && typeof aiRes.col === 'number', 'normal computeAIMove resolves valid move');
            return Client.analyzeCoachMove(serialized, { row: 5, col: 5 }, C.WHITE).then(function (coachRes) {
              t.ok(coachRes && coachRes.analysis && typeof coachRes.analysis.shouldCoach === 'boolean', 'analyzeCoachMove returns { analysis, advice, praise }');
              return Client.scanGlobal(serialized, C.WHITE).then(function (scanRes) {
                t.ok(scanRes && Array.isArray(scanRes.dangerPoints) && Array.isArray(scanRes.goodPoints), 'scanGlobal returns dangerPoints & goodPoints');
                restoreWorkerEnv();
              });
            });
          });
        });
      }).catch(function (err) {
        restoreWorkerEnv();
        throw err;
      });
    } catch (err) {
      restoreWorkerEnv();
      throw err;
    }
  });

  register('test_client_worker_bridge_and_error_fallback', function (t) {
    var Client = root.Wuziqi.EngineClient;
    var Board = root.Wuziqi.Board;
    var C = root.Wuziqi.Constants;

    var workerDesc = Object.getOwnPropertyDescriptor(root, 'Worker');
    var locDesc = Object.getOwnPropertyDescriptor(root, 'location');
    var canOverrideLoc = !locDesc || locDesc.configurable;
    var instances = [];

    function MockWorker(scriptUrl) {
      this.scriptUrl = scriptUrl;
      this.onmessage = null;
      this.onerror = null;
      this.terminated = false;
      this.posted = [];
      this.shouldThrowOnPost = false;
      instances.push(this);
    }
    MockWorker.prototype.postMessage = function (msg) {
      if (this.shouldThrowOnPost) {
        throw new Error('DataCloneError');
      }
      this.posted.push(msg);
    };
    MockWorker.prototype.terminate = function () {
      this.terminated = true;
    };

    function restoreEnv() {
      Client.init({ forceFallback: true });
      if (workerDesc) Object.defineProperty(root, 'Worker', workerDesc);
      else delete root.Worker;
      if (canOverrideLoc) {
        if (locDesc) Object.defineProperty(root, 'location', locDesc);
        else delete root.location;
      }
      Client.init();
    }

    try {
      Client.init({ forceFallback: true });
      Object.defineProperty(root, 'Worker', { configurable: true, writable: true, value: MockWorker });
      if (canOverrideLoc) {
        Object.defineProperty(root, 'location', { configurable: true, writable: true, value: { protocol: 'http:' } });
      }

      var isFileProtocol = typeof root.location !== 'undefined' && root.location && root.location.protocol === 'file:';
      var res = Client.init(isFileProtocol ? { allowFileWorker: true } : undefined);
      t.equal(res.usingWorker, true, 'http: origin (or mocked test) enables Worker mode');
      t.equal(Client.isUsingWorker(), true, 'isUsingWorker returns true');
      t.equal(instances.length, 1, 'created 1 Worker');
      var wUrl = instances[0].scriptUrl;
      t.ok(
        typeof wUrl === 'string' &&
        (wUrl.indexOf('./') === 0 || wUrl.indexOf('../') === 0) &&
        wUrl.indexOf('http://') === -1 &&
        wUrl.indexOf('https://') === -1 &&
        wUrl.indexOf('/') !== 0 &&
        wUrl.slice(-'js/engine/worker.js'.length) === 'js/engine/worker.js',
        'worker uses relative path ending with js/engine/worker.js (got ' + wUrl + ')'
      );

      var b = new Board(15);
      b.place(7, 7, C.BLACK);
      var ser = b.serialize();

      // 1. Cancelled Worker request must resolve null and ignore late Worker reply
      var pSuperseded = Client.computeAIMove(ser, C.WHITE, 2, { deterministic: true });
      var msg1 = instances[0].posted[0];
      t.equal(msg1.type, 'ai', 'worker received ai message');
      Client.cancelPending();
      t.equal(instances[0].posted[1].type, 'cancel', 'worker received cancel signal');

      // Simulate late worker reply arriving after cancelPending
      instances[0].onmessage({ data: { id: msg1.id, ok: true, result: { row: 0, col: 0 } } });

      return pSuperseded.then(function (supRes) {
        t.equal(supRes, null, 'late Worker reply discarded cleanly and superseded promise resolves null');

        // 2. Worker review_progress + final result
        var ratios = [];
        var pRev = Client.reviewGame([[7, 7, C.BLACK], [7, 8, C.WHITE]], 15, {}, function (r) {
          ratios.push(r);
        });
        var revMsg = instances[0].posted[2];
        t.equal(revMsg.type, 'review', 'worker received review message');
        instances[0].onmessage({ data: { id: revMsg.id, type: 'review_progress', ratio: 0.5 } });
        instances[0].onmessage({ data: { id: revMsg.id, type: 'review_progress', ratio: 1 } });
        instances[0].onmessage({ data: { id: revMsg.id, ok: true, result: { turningPoints: [], summaryText: 'ok' } } });

        return pRev.then(function (revOut) {
          t.deepEqual(ratios, [0.5, 1], 'review_progress forwarded to onProgress');
          t.equal(revOut.summaryText, 'ok', 'worker review result resolved');

          // 3. Worker onerror switches cleanly to fallback and completes pending request
          var pFallback = Client.scanGlobal(ser, C.WHITE);
          instances[0].onerror(new Error('Worker crashed'));
          t.equal(Client.isUsingWorker(), false, 'onerror switches to fallback mode');
          t.equal(instances[0].terminated, true, 'onerror terminates failed worker');

          return pFallback.then(function (scanOut) {
            t.ok(scanOut && Array.isArray(scanOut.dangerPoints) && Array.isArray(scanOut.goodPoints), 'in-flight request reroutes cleanly to fallback on worker.onerror');

            // 4. Synchronous postMessage throw must re-route BOTH earlier in-flight request and failing request
            var reinit = Client.init(isFileProtocol ? { allowFileWorker: true } : undefined);
            t.equal(reinit.usingWorker, true, 're-enabled Worker for postMessage throw test');
            t.equal(instances.length, 2, 'created 2nd Worker');

            var pEarlier = Client.scanGlobal(ser, C.WHITE);
            instances[1].shouldThrowOnPost = true;
            var pThrowing = Client.computeAIMove(ser, C.WHITE, 2, { deterministic: true });

            t.equal(Client.isUsingWorker(), false, 'postMessage throw switches to fallback mode');
            t.equal(instances[1].terminated, true, 'postMessage throw terminates failed worker');

            return Promise.all([pEarlier, pThrowing]).then(function (pair) {
              t.ok(pair[0] && Array.isArray(pair[0].dangerPoints) && Array.isArray(pair[0].goodPoints), 'earlier in-flight request still resolves via fallback after second postMessage throws');
              t.ok(pair[1] && typeof pair[1].row === 'number' && typeof pair[1].col === 'number', 'throwing postMessage request also resolves via fallback');
              restoreEnv();
            });
          });
        });
      }).catch(function (err) {
        restoreEnv();
        throw err;
      });
    } catch (err) {
      restoreEnv();
      throw err;
    }
  });

  register('test_avatars_all_7_valid_svg', function (t) {
    var Avatars = root.Wuziqi && root.Wuziqi.Avatars;
    t.ok(Avatars && typeof Avatars.getSVG === 'function', 'Wuziqi.Avatars.getSVG should exist');

    var ids = ['coach', 'bunny', 'bear', 'fox', 'panda', 'owl', 'kid', 'parent'];
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      t.ok(Avatars.IDS.indexOf(id) !== -1, id + ' is registered in Avatars.IDS');
      var svg = Avatars.getSVG(id);
      t.equal(typeof svg, 'string', id + ' returns string');
      t.ok(svg.indexOf('<svg') === 0, id + ' starts with <svg');
      t.ok(svg.lastIndexOf('</svg>') === svg.length - 6, id + ' ends with </svg>');
      t.ok(svg.indexOf('viewBox="0 0 80 80"') !== -1, id + ' has 80x80 viewBox');
      t.equal(svg.indexOf('http://'), -1, id + ' contains zero http:// URLs');
      t.equal(svg.indexOf('https://'), -1, id + ' contains zero https:// URLs');
    }

    var fallbackSvg = Avatars.getSVG('unknown-avatar');
    t.ok(typeof fallbackSvg === 'string' && fallbackSvg.indexOf('<svg') === 0, 'unknown avatar falls back safely');
  });

  register('test_audio_safely_handles_missing_and_locked_context', function (t) {
    var Audio = root.Wuziqi && root.Wuziqi.Audio;
    t.ok(Audio && typeof Audio.playStone === 'function', 'Wuziqi.Audio should exist');

    var keys = ['AudioContext', 'webkitAudioContext', 'speechSynthesis', 'SpeechSynthesisUtterance'];
    var savedDescs = {};
    for (var i = 0; i < keys.length; i++) {
      savedDescs[keys[i]] = Object.getOwnPropertyDescriptor(root, keys[i]);
    }

    function setGlobal(name, val) {
      var d = savedDescs[name];
      if (!d || d.configurable) {
        Object.defineProperty(root, name, { configurable: true, writable: true, value: val });
      }
    }

    function resetCtxCache() {
      if (typeof Audio._resetForTest === 'function') {
        Audio._resetForTest();
      }
    }

    try {
      // 1. Missing API branch: stub all audio/speech globals to undefined BEFORE calling Audio
      setGlobal('AudioContext', undefined);
      setGlobal('webkitAudioContext', undefined);
      setGlobal('speechSynthesis', undefined);
      setGlobal('SpeechSynthesisUtterance', undefined);
      resetCtxCache();

      Audio.setSoundEnabled(true);
      Audio.setVoiceEnabled(true);
      Audio.playStone();
      Audio.playHint();
      Audio.playWarning();
      Audio.playPraise();
      Audio.playWin();
      Audio.playLose();
      Audio.speak('你好小棋手');
      Audio.stopSpeech();
      t.equal(Audio.hasSpeechSupport(), false, 'hasSpeechSupport false when speechSynthesis missing');

      // 2a. Locked iPad Safari AudioContext throwing synchronously on resume() and createOscillator()
      resetCtxCache();
      var lockedCalls = 0;
      var resumeThrowCalls = 0;
      setGlobal('AudioContext', function () {
        lockedCalls++;
        this.state = 'suspended';
        this.currentTime = 0;
        this.destination = {};
        this.resume = function () {
          resumeThrowCalls++;
          throw new Error('NotAllowedError');
        };
        this.createOscillator = function () {
          throw new Error('Locked');
        };
      });

      Audio.playStone();
      Audio.playPraise();
      t.equal(lockedCalls, 1, 'locked throwing AudioContext mock was constructed');
      t.ok(resumeThrowCalls >= 1, 'locked throwing AudioContext resume() was invoked');

      // 2b. Locked AudioContext where resume() returns a rejected Promise
      resetCtxCache();
      var rejectedCalls = 0;
      var catchAttached = 0;
      setGlobal('AudioContext', function () {
        this.state = 'suspended';
        this.currentTime = 0;
        this.destination = {};
        this.resume = function () {
          rejectedCalls++;
          var p = Promise.reject(new Error('NotAllowedError'));
          return {
            catch: function (cb) {
              catchAttached++;
              return p.catch(cb);
            }
          };
        };
        this.createOscillator = function () {
          throw new Error('Locked');
        };
      });

      Audio.playStone();
      t.equal(rejectedCalls, 1, 'rejected-resume AudioContext resume() was invoked');
      t.equal(catchAttached, 1, 'rejected resume() Promise attaches catch handler');

      // 3. Mocked Web Speech API
      var spoken = [];
      var cancelled = 0;
      setGlobal('SpeechSynthesisUtterance', function (text) {
        this.text = text;
        this.lang = '';
        this.rate = 1;
        this.pitch = 1;
        this.voice = null;
      });
      setGlobal('speechSynthesis', {
        cancel: function () { cancelled++; },
        getVoices: function () { return [{ lang: 'zh-CN', name: 'Ting-Ting' }]; },
        speak: function (u) { spoken.push(u); }
      });

      t.equal(Audio.hasSpeechSupport(), true, 'hasSpeechSupport true when mocked');
      Audio.setVoiceEnabled(true);
      Audio.speak('注意这里！');
      t.equal(cancelled, 1, 'speak cancels previous utterance');
      t.equal(spoken.length, 1, 'speak dispatches utterance');
      t.equal(spoken[0].lang, 'zh-CN', 'utterance lang zh-CN');
      t.equal(spoken[0].rate, 0.95, 'utterance rate 0.95');
      Audio.setVoiceEnabled(false);
      t.equal(cancelled, 2, 'disabling voice cancels active speech');
    } finally {
      for (var k = 0; k < keys.length; k++) {
        var name = keys[k];
        var desc = savedDescs[name];
        if (desc) {
          if (desc.configurable) {
            Object.defineProperty(root, name, desc);
          }
        } else {
          delete root[name];
        }
      }
      resetCtxCache();
      Audio.setVoiceEnabled(false);
    }
  });
})(globalThis);
