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
})(globalThis);
