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

  root.WuziqiTestHarness = {
    register: register,
    assert: assert,
    runAll: runAll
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

    t.equal(C.AI_LEVELS[1].id, 'bear');
    t.equal(C.AI_LEVELS[1].name, '迷糊小熊');
    t.equal(C.AI_LEVELS[1].title, '入门陪练');
    t.equal(C.AI_LEVELS[1].maxDepth, 2);
    t.equal(C.AI_LEVELS[1].timeLimitMs, 250);
    t.equal(C.AI_LEVELS[1].fileTimeLimitMs, 200);
    t.equal(C.AI_LEVELS[1].vcfDepth, 0);
    t.equal(C.AI_LEVELS[1].topK, 12);
    t.equal(C.AI_LEVELS[1].randomTopN, 4);

    t.equal(C.AI_LEVELS[2].id, 'fox');
    t.equal(C.AI_LEVELS[2].name, '机灵小狐');
    t.equal(C.AI_LEVELS[2].title, '进阶棋友');
    t.equal(C.AI_LEVELS[2].maxDepth, 3);
    t.equal(C.AI_LEVELS[2].timeLimitMs, 450);
    t.equal(C.AI_LEVELS[2].fileTimeLimitMs, 350);
    t.equal(C.AI_LEVELS[2].vcfDepth, 0);
    t.equal(C.AI_LEVELS[2].topK, 14);
    t.equal(C.AI_LEVELS[2].randomTopN, 1);

    t.equal(C.AI_LEVELS[3].id, 'panda');
    t.equal(C.AI_LEVELS[3].name, '沉稳熊猫');
    t.equal(C.AI_LEVELS[3].title, '校园棋王');
    t.equal(C.AI_LEVELS[3].maxDepth, 4);
    t.equal(C.AI_LEVELS[3].timeLimitMs, 800);
    t.equal(C.AI_LEVELS[3].fileTimeLimitMs, 500);
    t.equal(C.AI_LEVELS[3].vcfDepth, 6);
    t.equal(C.AI_LEVELS[3].topK, 18);
    t.equal(C.AI_LEVELS[3].randomTopN, 1);

    t.equal(C.AI_LEVELS[4].id, 'owl');
    t.equal(C.AI_LEVELS[4].name, '大师猫头鹰');
    t.equal(C.AI_LEVELS[4].title, '高阶强敌');
    t.equal(C.AI_LEVELS[4].maxDepth, 6);
    t.equal(C.AI_LEVELS[4].timeLimitMs, 1500);
    t.equal(C.AI_LEVELS[4].fileTimeLimitMs, 700);
    t.equal(C.AI_LEVELS[4].vcfDepth, 14);
    t.equal(C.AI_LEVELS[4].topK, 20);
    t.equal(C.AI_LEVELS[4].randomTopN, 1);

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
})(globalThis);
