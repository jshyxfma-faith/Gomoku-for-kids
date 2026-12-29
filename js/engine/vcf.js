'use strict';

(function (root) {
  var Wuziqi = root.Wuziqi = root.Wuziqi || {};
  var C = Wuziqi.Constants;
  var P = Wuziqi.Patterns;

  var EMPTY = C.EMPTY;
  var BLACK = C.BLACK;
  var WHITE = C.WHITE;
  var PATTERNS = C.PATTERNS;
  var opponent = C.opponent;

  var MAX_BOARD_SIZE = 15;
  var CAND_MARK = new Uint8Array(MAX_BOARD_SIZE * MAX_BOARD_SIZE);

  // Direct-mapped failed-state cache (64-bit Zobrist match + remaining depth)
  var FAILED_SIZE = 32768;
  var FAILED_MASK = FAILED_SIZE - 1;
  var failedLo = new Int32Array(FAILED_SIZE);
  var failedHi = new Int32Array(FAILED_SIZE);
  var failedRem = new Int8Array(FAILED_SIZE);
  var failedGen = new Uint16Array(FAILED_SIZE);
  var currentGen = 0;

  function nextGeneration() {
    currentGen = (currentGen + 1) & 0xFFFF;
    if (currentGen === 0) {
      failedGen.fill(0);
      currentGen = 1;
    }
    return currentGen;
  }

  function markRadius2(board) {
    var size = board.size;
    var cells = board.cells;
    var total = size * size;
    for (var i = 0; i < total; i++) {
      CAND_MARK[i] = 0;
    }

    for (var r = 0; r < size; r++) {
      var rowBase = r * size;
      for (var c = 0; c < size; c++) {
        if (cells[rowBase + c] === EMPTY) continue;
        var rMin = r - 2;
        if (rMin < 0) rMin = 0;
        var rMax = r + 2;
        if (rMax >= size) rMax = size - 1;
        var cMin = c - 2;
        if (cMin < 0) cMin = 0;
        var cMax = c + 2;
        if (cMax >= size) cMax = size - 1;
        for (var nr = rMin; nr <= rMax; nr++) {
          var nBase = nr * size;
          for (var nc = cMin; nc <= cMax; nc++) {
            if (cells[nBase + nc] === EMPTY) {
              CAND_MARK[nBase + nc] = 1;
            }
          }
        }
      }
    }
  }

  function extractRushFourBlockMove(info) {
    var dirs = info.directions;
    for (var d = 0; d < 4; d++) {
      if (dirs[d].type === PATTERNS.RUSH_FOUR) {
        var gaps = dirs[d].emptyGaps;
        if (gaps && gaps.length === 1) {
          return { row: gaps[0][0], col: gaps[0][1] };
        }
      }
    }
    return null;
  }

  function buildFourAttackEntry(board, r, c, color) {
    var info = P.analyzePoint(board, r, c, color);
    if (info.hasFive) {
      return null;
    }
    if (!info.hasLiveFour && !info.hasRushFour) {
      return null;
    }

    var isLiveFour = info.hasLiveFour;
    var isDoubleFour = info.isDoubleFour;
    var isFourThree = info.isFourThree;
    var blockMove = null;
    var priority = 1;

    if (isLiveFour || isDoubleFour) {
      priority = 3;
      blockMove = null;
    } else {
      blockMove = extractRushFourBlockMove(info);
      if (blockMove === null || !board.isEmpty(blockMove.row, blockMove.col)) {
        return null;
      }
      priority = isFourThree ? 2 : 1;
    }

    return {
      row: r,
      col: c,
      isLiveFour: isLiveFour,
      isDoubleFour: isDoubleFour,
      isFourThree: isFourThree,
      blockMove: blockMove,
      priority: priority,
      score: info.score
    };
  }

  function compareAttackEntries(a, b) {
    if (b.priority !== a.priority) {
      return b.priority - a.priority;
    }
    return b.score - a.score;
  }

  function findFourAttacksInternal(board, color) {
    var moves = [];
    if (board.moveCount === 0 || (color !== BLACK && color !== WHITE)) {
      return moves;
    }

    var size = board.size;
    markRadius2(board);

    for (var r = 0; r < size; r++) {
      var rowBase = r * size;
      for (var c = 0; c < size; c++) {
        if (!CAND_MARK[rowBase + c]) continue;
        var entry = buildFourAttackEntry(board, r, c, color);
        if (entry !== null) {
          moves.push(entry);
        }
      }
    }

    if (moves.length > 1) {
      moves.sort(compareAttackEntries);
    }
    return moves;
  }

  function findFourAttackMoves(board, color) {
    var raw = findFourAttacksInternal(board, color);
    var out = new Array(raw.length);
    for (var i = 0; i < raw.length; i++) {
      var m = raw[i];
      out[i] = {
        row: m.row,
        col: m.col,
        isLiveFour: m.isLiveFour,
        isDoubleFour: m.isDoubleFour,
        isFourThree: m.isFourThree,
        blockMove: m.blockMove
      };
    }
    return out;
  }

  function findVCF(board, attackerColor, maxDepth, timeLimitMs) {
    if (maxDepth === undefined) maxDepth = 12;
    if (timeLimitMs === undefined) timeLimitMs = 300;

    if (
      !board ||
      board.moveCount === 0 ||
      maxDepth <= 0 ||
      (attackerColor !== BLACK && attackerColor !== WHITE)
    ) {
      return { win: false, move: null, line: [], nodes: 0, aborted: false };
    }
    if (timeLimitMs <= 0) {
      return { win: false, move: null, line: [], nodes: 0, aborted: true };
    }

    var defenderColor = opponent(attackerColor);
    var deadline = Date.now() + timeLimitMs;
    var gen = nextGeneration();
    var nodes = 0;
    var aborted = false;

    function search(depth, depthLimit) {
      if (aborted || depth >= depthLimit) {
        return null;
      }

      nodes++;
      if ((nodes & 63) === 0 && Date.now() >= deadline) {
        aborted = true;
        return null;
      }

      var remaining = depthLimit - depth;
      var hLo = board.hashLo;
      var hHi = board.hashHi;
      var slot = hLo & FAILED_MASK;

      if (
        depth > 0 &&
        failedGen[slot] === gen &&
        failedLo[slot] === hLo &&
        failedHi[slot] === hHi &&
        failedRem[slot] >= remaining
      ) {
        return null;
      }

      // 1. Immediate FIVE for attacker wins on the spot
      var atkWins = P.findImmediateWins(board, attackerColor);
      if (atkWins.length > 0) {
        return [{ row: atkWins[0].row, col: atkWins[0].col, color: attackerColor }];
      }

      // 2. Check defender immediate FIVE threats BEFORE allowing any non-winning four
      var defWins = P.findImmediateWins(board, defenderColor);
      if (defWins.length >= 2) {
        if (depth > 0) {
          failedGen[slot] = gen;
          failedLo[slot] = hLo;
          failedHi[slot] = hHi;
          failedRem[slot] = remaining;
        }
        return null;
      }

      var attacks;
      if (defWins.length === 1) {
        // Attacker's ONLY legal VCF move is blocking defender's unique FIVE while also creating a four
        var defOnly = defWins[0];
        var forcedEntry = buildFourAttackEntry(board, defOnly.row, defOnly.col, attackerColor);
        if (forcedEntry === null) {
          if (depth > 0) {
            failedGen[slot] = gen;
            failedLo[slot] = hLo;
            failedHi[slot] = hHi;
            failedRem[slot] = remaining;
          }
          return null;
        }
        attacks = [forcedEntry];
      } else {
        attacks = findFourAttacksInternal(board, attackerColor);
      }

      for (var i = 0; i < attacks.length; i++) {
        var atk = attacks[i];

        // LIVE_FOUR or DOUBLE_FOUR gives 2+ simultaneous winning threats while defender has no counter-five
        if (atk.isLiveFour || atk.isDoubleFour) {
          return [{ row: atk.row, col: atk.col, color: attackerColor }];
        }

        // Single RUSH_FOUR or FOUR_THREE requires attacker move + defender forced block + follow-up ply
        if (depth + 2 >= depthLimit) {
          continue;
        }

        var bm = atk.blockMove;
        if (!bm || !board.isEmpty(bm.row, bm.col)) {
          continue;
        }

        var atkPlace = board.place(atk.row, atk.col, attackerColor);
        if (!atkPlace.ok) {
          continue;
        }
        if (atkPlace.win) {
          board.undo();
          return [{ row: atk.row, col: atk.col, color: attackerColor }];
        }

        var defPlace = board.place(bm.row, bm.col, defenderColor);
        if (!defPlace.ok) {
          board.undo();
          continue;
        }

        if (defPlace.win) {
          // Forced block accidentally completes defender's FIVE -> disqualifies this rush-four
          board.undo();
          board.undo();
          continue;
        }

        var subLine = search(depth + 2, depthLimit);
        board.undo();
        board.undo();

        if (subLine !== null) {
          var fullLine = new Array(subLine.length + 2);
          fullLine[0] = { row: atk.row, col: atk.col, color: attackerColor };
          fullLine[1] = { row: bm.row, col: bm.col, color: defenderColor };
          for (var s = 0; s < subLine.length; s++) {
            fullLine[s + 2] = subLine[s];
          }
          return fullLine;
        }

        if (aborted) {
          return null;
        }
      }

      if (depth > 0 && !aborted) {
        failedGen[slot] = gen;
        failedLo[slot] = hLo;
        failedHi[slot] = hHi;
        failedRem[slot] = remaining;
      }
      return null;
    }

    // Iterative deepening by 2 plies (1, 3, 5, ...) finds the shortest forced VCF first
    var startLimit = 1;
    var winningLine = null;
    for (var limit = startLimit; limit <= maxDepth; limit += 2) {
      if (Date.now() >= deadline) {
        aborted = true;
        break;
      }
      winningLine = search(0, limit);
      if (winningLine !== null || aborted) {
        break;
      }
    }

    if (winningLine !== null) {
      return {
        win: true,
        move: { row: winningLine[0].row, col: winningLine[0].col },
        line: winningLine,
        nodes: nodes,
        aborted: false
      };
    }

    return {
      win: false,
      move: null,
      line: [],
      nodes: nodes,
      aborted: aborted
    };
  }

  Wuziqi.VCF = {
    findVCF: findVCF,
    findFourAttackMoves: findFourAttackMoves
  };
})(globalThis);
