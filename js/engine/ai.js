'use strict';

(function (root) {
  var Wuziqi = root.Wuziqi = root.Wuziqi || {};
  var C = Wuziqi.Constants;
  var P = Wuziqi.Patterns;
  var VCF = Wuziqi.VCF;

  var EMPTY = C.EMPTY;
  var BLACK = C.BLACK;
  var WHITE = C.WHITE;
  var AI_LEVELS = C.AI_LEVELS;
  var opponent = C.opponent;

  var MAX_BOARD_SIZE = 15;
  var MAX_CELLS = MAX_BOARD_SIZE * MAX_BOARD_SIZE;
  var MAX_PLY = 32;

  var MATE_SCORE = 10000000;
  var MATE_THRESHOLD = 9000000;
  var INF = 20000000;

  // Zobrist side-to-move toggle (XORed when WHITE is to move)
  var SIDE_HASH_LO = 0x517CC1B7 | 0;
  var SIDE_HASH_HI = 0x27220A95 | 0;

  // 65536-slot typed-array Transposition Table with O(1) generation invalidation
  var TT_SIZE = 65536;
  var TT_MASK = TT_SIZE - 1;
  var TT_EXACT = 1;
  var TT_LOWER = 2;
  var TT_UPPER = 3;

  var ttHashLo = new Int32Array(TT_SIZE);
  var ttHashHi = new Int32Array(TT_SIZE);
  var ttScore = new Int32Array(TT_SIZE);
  var ttDepth = new Uint8Array(TT_SIZE);
  var ttFlag = new Uint8Array(TT_SIZE);
  var ttBestIdx = new Int16Array(TT_SIZE);
  var ttGen = new Uint16Array(TT_SIZE);
  var currentTtGen = 0;

  // Per-ply killer moves (2 slots per ply) & history heuristic
  var killer0 = new Int16Array(MAX_PLY);
  var killer1 = new Int16Array(MAX_PLY);
  var historyTable = new Int32Array(MAX_CELLS);

  var CAND_MARK = new Uint8Array(MAX_CELLS);

  function resetSearchTables() {
    currentTtGen = (currentTtGen + 1) & 0xFFFF;
    if (currentTtGen === 0) {
      ttGen.fill(0);
      currentTtGen = 1;
    }
    killer0.fill(-1);
    killer1.fill(-1);
    historyTable.fill(0);
  }

  function toTtScore(score, ply) {
    if (score > MATE_THRESHOLD) return score + ply;
    if (score < -MATE_THRESHOLD) return score - ply;
    return score;
  }

  function fromTtScore(score, ply) {
    if (score > MATE_THRESHOLD) return score - ply;
    if (score < -MATE_THRESHOLD) return score + ply;
    return score;
  }

  function storeKiller(ply, idx) {
    if (ply >= MAX_PLY) return;
    if (killer0[ply] !== idx) {
      killer1[ply] = killer0[ply];
      killer0[ply] = idx;
    }
  }

  function getLevelConfig(level) {
    var fallbackLvl = C.MAX_AI_LEVEL || 5;
    return AI_LEVELS[level] || AI_LEVELS[fallbackLvl];
  }

  function evaluatePosition(board, color) {
    return P.evaluateBoard(board, color);
  }

  function compareCandidatesDesc(a, b) {
    return b.heuristic - a.heuristic;
  }

  function generateCandidatesInternal(board, currentColor, radius, maxCount) {
    if (radius === undefined) radius = 2;
    if (maxCount === undefined) maxCount = 20;

    var size = board.size;
    var cells = board.cells;
    var center = (size - 1) >> 1;

    if (board.moveCount === 0) {
      return [{ row: center, col: center, heuristic: 0, tier: 0 }];
    }

    var total = size * size;
    for (var i = 0; i < total; i++) {
      CAND_MARK[i] = 0;
    }

    var hasMarked = false;
    for (var r = 0; r < size; r++) {
      var rowBase = r * size;
      for (var c = 0; c < size; c++) {
        if (cells[rowBase + c] === EMPTY) continue;
        var rMin = r - radius;
        if (rMin < 0) rMin = 0;
        var rMax = r + radius;
        if (rMax >= size) rMax = size - 1;
        var cMin = c - radius;
        if (cMin < 0) cMin = 0;
        var cMax = c + radius;
        if (cMax >= size) cMax = size - 1;
        for (var nr = rMin; nr <= rMax; nr++) {
          var nBase = nr * size;
          for (var nc = cMin; nc <= cMax; nc++) {
            if (cells[nBase + nc] === EMPTY) {
              CAND_MARK[nBase + nc] = 1;
              hasMarked = true;
            }
          }
        }
      }
    }

    if (!hasMarked) {
      return [];
    }

    var atkFive = [];
    var defFive = [];
    var atkInstantWin = [];
    var atkFourThree = [];
    var defForcedWin = [];
    var atkRushFour = [];
    var defRushFour = [];
    var normal = [];

    for (var cr = 0; cr < size; cr++) {
      var cRowBase = cr * size;
      var drAbs = cr > center ? cr - center : center - cr;
      for (var cc = 0; cc < size; cc++) {
        if (!CAND_MARK[cRowBase + cc]) continue;

        var comb = P.analyzePointCombined(board, cr, cc, currentColor);
        var atk = comb.attack;
        var def = comb.defense;
        var dcAbs = cc > center ? cc - center : center - cc;
        var centerBonus = (center - (drAbs > dcAbs ? drAbs : dcAbs)) * 4;
        var h = comb.totalScore + centerBonus;

        if (atk.hasFive) {
          atkFive.push({ row: cr, col: cc, heuristic: h, tier: 4 });
        } else if (def.hasFive) {
          defFive.push({ row: cr, col: cc, heuristic: h, tier: 3 });
        } else if (atk.hasLiveFour || atk.isDoubleFour) {
          atkInstantWin.push({ row: cr, col: cc, heuristic: h, tier: 2, isInstantWin: true });
        } else if (atk.isFourThree) {
          atkFourThree.push({ row: cr, col: cc, heuristic: h, tier: 2, isInstantWin: false });
        } else if (def.hasLiveFour || def.isDoubleFour || def.isFourThree) {
          defForcedWin.push({ row: cr, col: cc, heuristic: h, tier: 1 });
        } else if (atk.hasRushFour) {
          atkRushFour.push({ row: cr, col: cc, heuristic: h, tier: 0 });
        } else if (def.hasRushFour) {
          defRushFour.push({ row: cr, col: cc, heuristic: h, tier: 0 });
        } else {
          normal.push({ row: cr, col: cc, heuristic: h, tier: 0 });
        }
      }
    }

    // Strict tactical pruning bands:
    if (atkFive.length > 0) {
      atkFive.sort(compareCandidatesDesc);
      return [atkFive[0]];
    }

    if (defFive.length > 0) {
      defFive.sort(compareCandidatesDesc);
      return defFive.length > maxCount ? defFive.slice(0, maxCount) : defFive;
    }

    if (atkInstantWin.length > 0) {
      atkInstantWin.sort(compareCandidatesDesc);
      return atkInstantWin.length > maxCount ? atkInstantWin.slice(0, maxCount) : atkInstantWin;
    }

    if (atkFourThree.length > 0) {
      atkFourThree.sort(compareCandidatesDesc);
      defForcedWin.sort(compareCandidatesDesc);
      atkRushFour.sort(compareCandidatesDesc);
      var combined43 = atkFourThree.concat(atkRushFour.slice(0, 4), defForcedWin.slice(0, 4));
      return combined43.length > maxCount ? combined43.slice(0, maxCount) : combined43;
    }

    if (defForcedWin.length > 0) {
      defForcedWin.sort(compareCandidatesDesc);
      atkRushFour.sort(compareCandidatesDesc);
      defRushFour.sort(compareCandidatesDesc);
      // Include blocking moves + own rush-four counter-attacks + top opponent rush-four/jump-end blockers
      var mergedDef = defForcedWin.concat(atkRushFour, defRushFour.slice(0, 6));
      return mergedDef.length > maxCount ? mergedDef.slice(0, maxCount) : mergedDef;
    }

    var all = atkRushFour.concat(defRushFour, normal);
    if (all.length > 1) {
      all.sort(compareCandidatesDesc);
    }
    return all.length > maxCount ? all.slice(0, maxCount) : all;
  }

  function generateCandidates(board, currentColor, radius, maxCount) {
    var internal = generateCandidatesInternal(board, currentColor, radius, maxCount);
    var out = new Array(internal.length);
    for (var i = 0; i < internal.length; i++) {
      out[i] = {
        row: internal[i].row,
        col: internal[i].col,
        heuristic: internal[i].heuristic
      };
    }
    return out;
  }

  function pickOpeningMove(board, deterministic) {
    var size = board.size;
    var center = (size - 1) >> 1;

    if (board.moveCount === 0) {
      return { row: center, col: center };
    }

    var last = board.history[board.history.length - 1];
    var r0 = last ? last.row : center;
    var c0 = last ? last.col : center;

    var pool = [];
    if (board.moveCount === 1) {
      // Strongest replies to move 1: diagonals first, then direct orthogonals
      var offsets1 = [
        [-1, -1], [-1, 1], [1, -1], [1, 1],
        [-1, 0], [1, 0], [0, -1], [0, 1]
      ];
      for (var i = 0; i < offsets1.length; i++) {
        var nr = r0 + offsets1[i][0];
        var nc = c0 + offsets1[i][1];
        if (board.isEmpty(nr, nc) && nr >= 2 && nr <= size - 3 && nc >= 2 && nc <= size - 3) {
          pool.push({ row: nr, col: nc, weight: i < 4 ? 3 : 1 });
        }
      }
      if (pool.length === 0) {
        return { row: center, col: center };
      }
      // Prefer reply closest to center in deterministic mode
      pool.sort(function (a, b) {
        var da = Math.abs(a.row - center) + Math.abs(a.col - center);
        var db = Math.abs(b.row - center) + Math.abs(b.col - center);
        if (da !== db) return da - db;
        return b.weight - a.weight;
      });
    } else if (board.moveCount === 2) {
      // Classic 3rd-move shapes (diagonal / knight jump toward open center space)
      var first = board.history[0];
      var fr = first.row;
      var fc = first.col;
      var candidates2 = [
        [fr - 1, fc + 1], [fr + 1, fc + 1], [fr - 1, fc - 1], [fr + 1, fc - 1],
        [fr - 2, fc + 1], [fr + 2, fc + 1], [fr - 1, fc + 2], [fr + 1, fc + 2],
        [fr - 2, fc - 1], [fr + 2, fc - 1], [fr - 1, fc - 2], [fr + 1, fc - 2]
      ];
      for (var j = 0; j < candidates2.length; j++) {
        var r2 = candidates2[j][0];
        var c2 = candidates2[j][1];
        if (!board.isEmpty(r2, c2) || r2 < 2 || r2 > size - 3 || c2 < 2 || c2 > size - 3) {
          continue;
        }
        // Favor moves adjacent/diagonal to White's reply to build immediate synergy
        var distW = Math.max(Math.abs(r2 - r0), Math.abs(c2 - c0));
        if (distW <= 2) {
          pool.push({ row: r2, col: c2, weight: distW === 1 ? 3 : 2 });
        }
      }
      if (pool.length === 0) {
        return null;
      }
      pool.sort(function (a, b) {
        if (b.weight !== a.weight) return b.weight - a.weight;
        var da = Math.abs(a.row - center) + Math.abs(a.col - center);
        var db = Math.abs(b.row - center) + Math.abs(b.col - center);
        return da - db;
      });
    } else {
      return null;
    }

    if (deterministic || pool.length === 1) {
      return { row: pool[0].row, col: pool[0].col };
    }

    var totalW = 0;
    for (var k = 0; k < pool.length; k++) {
      totalW += pool[k].weight;
    }
    var pick = Math.random() * totalW;
    for (var m = 0; m < pool.length; m++) {
      pick -= pool[m].weight;
      if (pick <= 0) {
        return { row: pool[m].row, col: pool[m].col };
      }
    }
    return { row: pool[0].row, col: pool[0].col };
  }

  function orderMovesInPlace(cands, size, ply, ttIdx) {
    var k0 = ply < MAX_PLY ? killer0[ply] : -1;
    var k1 = ply < MAX_PLY ? killer1[ply] : -1;

    for (var i = 0; i < cands.length; i++) {
      var m = cands[i];
      var idx = m.row * size + m.col;
      var orderKey = m.heuristic;

      if (idx === ttIdx) {
        orderKey += 200000000;
      } else if (m.tier === 0) {
        if (idx === k0) {
          orderKey += 50000;
        } else if (idx === k1) {
          orderKey += 35000;
        }
        orderKey += historyTable[idx];
      }
      m.orderKey = orderKey;
    }

    cands.sort(function (a, b) {
      return b.orderKey - a.orderKey;
    });
  }

  function hasLiveFourOrDoubleFourMove(board, color) {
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
        var rMin = r - 2; if (rMin < 0) rMin = 0;
        var rMax = r + 2; if (rMax >= size) rMax = size - 1;
        var cMin = c - 2; if (cMin < 0) cMin = 0;
        var cMax = c + 2; if (cMax >= size) cMax = size - 1;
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

    for (var cr = 0; cr < size; cr++) {
      var cBase = cr * size;
      for (var cc = 0; cc < size; cc++) {
        if (!CAND_MARK[cBase + cc]) continue;
        var info = P.analyzePoint(board, cr, cc, color);
        if (info.hasLiveFour || info.isDoubleFour) {
          return true;
        }
      }
    }
    return false;
  }

  function makeResult(row, col, score, depth, nodes, reason, vcfLine, startTime) {
    return {
      row: row,
      col: col,
      score: score,
      depth: depth,
      nodes: nodes,
      reason: reason,
      vcfLine: vcfLine,
      elapsedMs: Date.now() - startTime
    };
  }

  function filterRefutingMoves(board, aiColor, oppColor, rootCands, oppVcf, vcfDepth, budgetMs, deadline) {
    if (budgetMs <= 12 || Date.now() >= deadline) {
      return null;
    }

    var size = board.size;
    var seen = new Uint8Array(size * size);
    var toTest = [];

    // Always test every empty cell along the opponent's VCF line first
    var line = oppVcf.line;
    for (var i = 0; i < line.length; i++) {
      var lm = line[i];
      var lIdx = lm.row * size + lm.col;
      if (!seen[lIdx] && board.isEmpty(lm.row, lm.col)) {
        seen[lIdx] = 1;
        var comb = P.analyzePointCombined(board, lm.row, lm.col, aiColor);
        toTest.push({ row: lm.row, col: lm.col, heuristic: comb.totalScore, tier: 1 });
      }
    }

    for (var j = 0; j < rootCands.length; j++) {
      var rc = rootCands[j];
      var rIdx = rc.row * size + rc.col;
      if (!seen[rIdx]) {
        seen[rIdx] = 1;
        toTest.push(rc);
      }
    }

    toTest.sort(compareCandidatesDesc);

    var maxTest = toTest.length > 10 ? 10 : toTest.length;
    var refuteEnd = Math.min(deadline, Date.now() + budgetMs);
    var perCandBudget = Math.max(10, Math.min(40, Math.floor(budgetMs / Math.max(1, maxTest))));
    var checkDepth = Math.min(10, vcfDepth);
    var safe = [];
    var unknown = [];
    var hadIncomplete = toTest.length > maxTest;

    for (var k = 0; k < maxTest; k++) {
      if (Date.now() >= refuteEnd) {
        hadIncomplete = true;
        for (var u = k; u < toTest.length; u++) {
          unknown.push(toTest[u]);
        }
        break;
      }
      var cand = toTest[k];
      var placed = board.place(cand.row, cand.col, aiColor);
      if (!placed.ok) continue;

      if (placed.win) {
        board.undo();
        return { moves: [cand], provenComplete: true, safeCount: 1 };
      }

      var remain = Math.min(perCandBudget, refuteEnd - Date.now());
      if (remain <= 0) {
        board.undo();
        hadIncomplete = true;
        for (var u2 = k; u2 < toTest.length; u2++) {
          unknown.push(toTest[u2]);
        }
        break;
      }
      var recheck = VCF.findVCF(board, oppColor, checkDepth, remain);
      board.undo();

      if (recheck.aborted) {
        hadIncomplete = true;
        unknown.push(cand);
      } else if (!recheck.win) {
        safe.push(cand);
      }
    }

    if (hadIncomplete && unknown.length === 0 && toTest.length > maxTest) {
      for (var tIdx = maxTest; tIdx < toTest.length; tIdx++) {
        unknown.push(toTest[tIdx]);
      }
    }

    if (safe.length === 0) {
      return null;
    }

    return {
      moves: hadIncomplete ? safe.concat(unknown) : safe,
      provenComplete: !hadIncomplete,
      safeCount: safe.length
    };
  }

  function selectTopNWeighted(rootScores, topN) {
    var count = rootScores.length < topN ? rootScores.length : topN;
    if (count <= 1) return rootScores[0];

    var sorted = rootScores.slice().sort(function (a, b) {
      return b.score - a.score;
    });

    // Avoid throwing away a forced win or stepping into a forced mate
    var bestScore = sorted[0].score;
    if (bestScore > MATE_THRESHOLD) {
      return sorted[0];
    }

    var pool = [sorted[0]];
    for (var i = 1; i < count; i++) {
      if (sorted[i].score > -MATE_THRESHOLD) {
        pool.push(sorted[i]);
      }
    }
    if (pool.length <= 1) return pool[0];

    var totalW = 0;
    for (var w = 0; w < pool.length; w++) {
      totalW += (pool.length - w);
    }
    var pick = Math.random() * totalW;
    for (var p = 0; p < pool.length; p++) {
      pick -= (pool.length - p);
      if (pick <= 0) {
        return pool[p];
      }
    }
    return pool[0];
  }

  function chooseBeginnerMove(board, aiColor, cfg, deterministic, rng) {
    var size = board.size;
    var center = (size - 1) >> 1;
    var oppColor = opponent(aiColor);
    var rand = typeof rng === 'function' ? rng : Math.random;
    var isNovice = cfg.beginnerMode === 'novice';

    // Empty board: gentle near-center opening
    if (board.moveCount === 0) {
      if (deterministic) {
        return { row: center, col: center, score: 0, reason: 'beginner' };
      }
      var dr0 = Math.floor(rand() * 3) - 1;
      var dc0 = Math.floor(rand() * 3) - 1;
      return { row: center + dr0, col: center + dc0, score: 0, reason: 'beginner' };
    }

    // Move 1: friendly neighbor cell next to the player's first stone
    if (board.moveCount === 1) {
      var first = board.history[0];
      var adj = [];
      for (var dr = -1; dr <= 1; dr++) {
        for (var dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          var nr = first.row + dr;
          var nc = first.col + dc;
          if (board.isEmpty(nr, nc)) {
            adj.push({ row: nr, col: nc });
          }
        }
      }
      if (adj.length > 0) {
        var idx1 = deterministic ? 0 : Math.floor(rand() * adj.length);
        return { row: adj[idx1].row, col: adj[idx1].col, score: 0, reason: 'beginner' };
      }
    }

    // Gather nearby empty cells (Chebyshev <= 2 around existing stones)
    var cells = board.cells;
    var total = size * size;
    for (var m = 0; m < total; m++) {
      CAND_MARK[m] = 0;
    }
    for (var r = 0; r < size; r++) {
      var rBase = r * size;
      for (var c = 0; c < size; c++) {
        if (cells[rBase + c] === EMPTY) continue;
        var rMin = r - 2; if (rMin < 0) rMin = 0;
        var rMax = r + 2; if (rMax >= size) rMax = size - 1;
        var cMin = c - 2; if (cMin < 0) cMin = 0;
        var cMax = c + 2; if (cMax >= size) cMax = size - 1;
        for (var rr = rMin; rr <= rMax; rr++) {
          var rrBase = rr * size;
          for (var cc = cMin; cc <= cMax; cc++) {
            if (cells[rrBase + cc] === EMPTY) {
              CAND_MARK[rrBase + cc] = 1;
            }
          }
        }
      }
    }

    var lastMove = board.history.length > 0 ? board.history[board.history.length - 1] : null;
    var atkWins = [];
    var defWins = [];
    var atkLiveFours = [];
    var defLiveThreeBlocks = [];
    var defJumpThreeBlocks = [];
    var softPool = [];

    for (var pr = 0; pr < size; pr++) {
      var pBase = pr * size;
      for (var pc = 0; pc < size; pc++) {
        if (!CAND_MARK[pBase + pc]) continue;
        var atk = P.analyzePoint(board, pr, pc, aiColor);
        var def = P.analyzePoint(board, pr, pc, oppColor);

        if (atk.hasFive) {
          atkWins.push({ row: pr, col: pc, score: atk.score });
          continue;
        }
        if (def.hasFive) {
          defWins.push({ row: pr, col: pc, score: def.score });
          continue;
        }

        var isDefLiveFourSpot = def.hasLiveFour || def.isDoubleFour || def.isFourThree;
        if (atk.hasLiveFour || atk.isDoubleFour) {
          atkLiveFours.push({ row: pr, col: pc, score: atk.score });
        }
        if (isDefLiveFourSpot) {
          var isJumpBlock = def.hasJumpPattern && !def.hasLiveFour;
          // Distinguish blocking a contiguous LIVE_THREE vs a JUMP_THREE
          // Note: placing oppColor at a JUMP_THREE gap makes LIVE_FOUR with isJump=false,
          // so check if any neighbor along the axis had a gap on the current board.
          var jumpThreatDir = false;
          for (var d = 0; d < def.directions.length; d++) {
            var di = def.directions[d];
            if (di.type === C.PATTERNS.LIVE_FOUR || di.type === C.PATTERNS.RUSH_FOUR) {
              var stList = di.stones;
              if (stList && stList.length >= 4) {
                var spans = Math.max(
                  Math.abs(stList[stList.length - 1][0] - stList[0][0]),
                  Math.abs(stList[stList.length - 1][1] - stList[0][1])
                );
                if (spans > stList.length - 1) {
                  jumpThreatDir = true;
                  break;
                }
              }
              // Also check if (pr, pc) sits strictly between two opponent stones (classic jump-three gap!)
              var drD = C.DIRS[di.dir][0];
              var dcD = C.DIRS[di.dir][1];
              if (board.get(pr - drD, pc - dcD) === oppColor && board.get(pr + drD, pc + dcD) === oppColor) {
                jumpThreatDir = true;
                break;
              }
            }
          }
          if (jumpThreatDir || isJumpBlock) {
            defJumpThreeBlocks.push({ row: pr, col: pc, score: def.score });
          } else {
            defLiveThreeBlocks.push({ row: pr, col: pc, score: def.score });
          }
        }

        // Compute a gentle, kid-friendly local score:
        // stays near recent/own stones, prefers building small 2-3 stone lines, avoids sharp killers
        var nearLast = lastMove
          ? Math.max(Math.abs(pr - lastMove.row), Math.abs(pc - lastMove.col))
          : 2;
        var nearBonus = nearLast === 1 ? 650 : (nearLast === 2 ? 250 : 0);
        var centerBonus = (size - (Math.abs(pr - center) + Math.abs(pc - center))) * 15;

        // Check if adjacent to own stone (beginners naturally like sticking next to their own pieces)
        var touchesOwn = false;
        for (var ar = -1; ar <= 1 && !touchesOwn; ar++) {
          for (var ac = -1; ac <= 1 && !touchesOwn; ac++) {
            if (ar === 0 && ac === 0) continue;
            if (board.get(pr + ar, pc + ac) === aiColor) {
              touchesOwn = true;
            }
          }
        }

        var localScore;
        if (isNovice) {
          // Novice bunny: soft capped attack, ignores threats, enjoys hugging nearby stones
          var cappedAtk = Math.min(atk.score, 2200);
          var gentleDef = Math.min(def.score, 600);
          localScore = cappedAtk + Math.round(gentleDef * 0.25) + nearBonus + (touchesOwn ? 500 : 0) + centerBonus;
          // Actively deprioritize accidental live-four blocks so novice genuinely misses threats when distracted
          if (isDefLiveFourSpot) {
            localScore -= 3000;
          }
        } else {
          // Casual bear: simple 1-ply local awareness, softens killer forks
          var casualAtk = Math.min(atk.score, 11000);
          var casualDef = isDefLiveFourSpot ? 1200 : Math.min(def.score, 2500);
          localScore = casualAtk + Math.round(casualDef * 0.5) + nearBonus + (touchesOwn ? 300 : 0) + centerBonus;
          if (isDefLiveFourSpot) {
            localScore -= 2000;
          }
        }

        softPool.push({ row: pr, col: pc, score: localScore });
      }
    }

    // 1. Immediate FIVE win (Lv.1 bunny occasionally distracted; Lv.2 bear always sees 5-in-a-row)
    if (atkWins.length > 0) {
      var takeWinProb = cfg.takeWinProb !== undefined ? cfg.takeWinProb : 1.0;
      if (deterministic ? (takeWinProb >= 1.0) : (rand() < takeWinProb)) {
        return { row: atkWins[0].row, col: atkWins[0].col, score: MATE_SCORE - 1, reason: 'immediate_win' };
      }
    }

    // 2. Blocking opponent's 4-in-a-row (immediate FIVE threat)
    if (defWins.length > 0) {
      var blockFourProb = cfg.blockFourProb !== undefined ? cfg.blockFourProb : 0.8;
      if (!deterministic && rand() < blockFourProb) {
        return { row: defWins[0].row, col: defWins[0].col, score: 0, reason: 'beginner_block' };
      }
      if (deterministic && blockFourProb >= 0.75) {
        return { row: defWins[0].row, col: defWins[0].col, score: 0, reason: 'beginner_block' };
      }
    }

    // 3. Optional own LIVE_FOUR attack (softened so beginner bots don't ruthlessly punish kids)
    if (atkLiveFours.length > 0) {
      var takeL4Prob = cfg.takeLiveFourProb !== undefined ? cfg.takeLiveFourProb : 0.5;
      if (!deterministic && rand() < takeL4Prob) {
        return { row: atkLiveFours[0].row, col: atkLiveFours[0].col, score: 50000, reason: 'beginner_attack' };
      }
    }

    // 4. Blocking opponent's LIVE_THREE / JUMP_THREE (often missed so kids can win by building live-three / jump-three!)
    if (defLiveThreeBlocks.length > 0) {
      var b3Prob = cfg.blockThreeProb !== undefined ? cfg.blockThreeProb : 0.35;
      if (!deterministic && rand() < b3Prob) {
        var b3Idx = Math.floor(rand() * defLiveThreeBlocks.length);
        return { row: defLiveThreeBlocks[b3Idx].row, col: defLiveThreeBlocks[b3Idx].col, score: 0, reason: 'beginner_block' };
      }
    }
    if (defJumpThreeBlocks.length > 0) {
      var bj3Prob = cfg.blockJumpThreeProb !== undefined ? cfg.blockJumpThreeProb : 0.2;
      if (!deterministic && rand() < bj3Prob) {
        var bjIdx = Math.floor(rand() * defJumpThreeBlocks.length);
        return { row: defJumpThreeBlocks[bjIdx].row, col: defJumpThreeBlocks[bjIdx].col, score: 0, reason: 'beginner_block' };
      }
    }

    // 5. Gentle nearby move from softPool
    if (softPool.length === 0) {
      if (defWins.length > 0) return { row: defWins[0].row, col: defWins[0].col, score: 0, reason: 'beginner' };
      if (atkWins.length > 0) return { row: atkWins[0].row, col: atkWins[0].col, score: 0, reason: 'beginner' };
      return { row: -1, col: -1, score: 0, reason: 'no_move' };
    }

    softPool.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      if (a.row !== b.row) return a.row - b.row;
      return a.col - b.col;
    });

    var topCount = Math.min(softPool.length, cfg.randomTopN || 6);
    if (deterministic) {
      // Pick a modest non-optimal nearby move deterministically for reproducible tests
      var detIdx = isNovice ? Math.min(2, topCount - 1) : Math.min(1, topCount - 1);
      return { row: softPool[detIdx].row, col: softPool[detIdx].col, score: softPool[detIdx].score, reason: 'beginner' };
    }

    var totalW = 0;
    for (var w = 0; w < topCount; w++) {
      // Flatter weights for novice bunny so it plays more varied, playful beginner moves
      totalW += isNovice ? (topCount - Math.floor(w / 2)) : (topCount - w);
    }
    var pick = rand() * totalW;
    for (var p = 0; p < topCount; p++) {
      pick -= isNovice ? (topCount - Math.floor(p / 2)) : (topCount - p);
      if (pick <= 0) {
        return { row: softPool[p].row, col: softPool[p].col, score: softPool[p].score, reason: 'beginner' };
      }
    }
    return { row: softPool[0].row, col: softPool[0].col, score: softPool[0].score, reason: 'beginner' };
  }

  function chooseMoveStepwise(boardInput, aiColor, level, options) {
    var startTime = Date.now();
    var opts = options || {};
    var defaultLvl = C.MAX_AI_LEVEL || 5;
    var cfg = getLevelConfig(level === undefined ? defaultLvl : level);
    var board = boardInput.clone();
    var size = board.size;
    var oppColor = opponent(aiColor);

    var maxDepth = opts.maxDepth !== undefined ? opts.maxDepth : cfg.maxDepth;
    var timeLimitMs = opts.timeLimitMs !== undefined ? opts.timeLimitMs : cfg.timeLimitMs;
    var deterministic = !!opts.deterministic;
    var customRng = typeof opts.rng === 'function' ? opts.rng : null;
    var onDepthDone = typeof opts.onDepthDone === 'function' ? opts.onDepthDone : null;
    var topK = cfg.topK || 20;
    var vcfDepth = cfg.vcfDepth || 0;
    var randomTopN = deterministic ? 1 : (cfg.randomTopN || 1);

    // Reserve a tiny margin so wall-clock overshoot stays well inside budget
    var safetyMargin = timeLimitMs > 80 ? 12 : 4;
    var deadline = startTime + Math.max(10, timeLimitMs - safetyMargin);

    var initialized = false;
    var finished = false;
    var curDepth = 1;
    var nodes = 0;
    var aborted = false;
    var rootCands = null;
    var reasonTag = 'search';
    var bestResult = null;
    var lastRootScores = null;

    function negamax(depth, ply, alpha, beta, color, qDepth) {
      if (aborted) return 0;

      nodes++;
      if ((nodes & 127) === 0 && Date.now() >= deadline) {
        aborted = true;
        return 0;
      }

      if (board.moveCount === size * size) {
        return 0;
      }

      var opp = opponent(color);

      // Leaf evaluation with threat check and forced-four quiescence
      if (depth <= 0) {
        var myWins = P.findImmediateWins(board, color);
        if (myWins.length > 0) {
          return MATE_SCORE - (ply + 1);
        }

        var oppWins = P.findImmediateWins(board, opp);
        if (oppWins.length >= 2) {
          return -(MATE_SCORE - (ply + 2));
        }
        if (oppWins.length === 1 && qDepth > 0 && ply < MAX_PLY - 1) {
          var bw = oppWins[0];
          var bPlace = board.place(bw.row, bw.col, color);
          if (bPlace.ok) {
            if (bPlace.win) {
              board.undo();
              return MATE_SCORE - (ply + 1);
            }
            var qScore = -negamax(0, ply + 1, -beta, -alpha, opp, qDepth - 1);
            board.undo();
            return qScore;
          }
        }

        if (oppWins.length === 0 && hasLiveFourOrDoubleFourMove(board, color)) {
          return MATE_SCORE - (ply + 3);
        }

        return P.evaluateBoard(board, color);
      }

      var origAlpha = alpha;
      var hLo = board.hashLo;
      var hHi = board.hashHi;
      if (color === WHITE) {
        hLo ^= SIDE_HASH_LO;
        hHi ^= SIDE_HASH_HI;
      }
      var slot = hLo & TT_MASK;
      var ttIdx = -1;

      if (
        ttGen[slot] === currentTtGen &&
        ttHashLo[slot] === hLo &&
        ttHashHi[slot] === hHi
      ) {
        ttIdx = ttBestIdx[slot];
        if (ttDepth[slot] >= depth) {
          var tScore = fromTtScore(ttScore[slot], ply);
          var tFlag = ttFlag[slot];
          if (tFlag === TT_EXACT) {
            return tScore;
          }
          if (tFlag === TT_LOWER && tScore > alpha) {
            alpha = tScore;
          } else if (tFlag === TT_UPPER && tScore < beta) {
            beta = tScore;
          }
          if (alpha >= beta) {
            return tScore;
          }
        }
      }

      var cands = generateCandidatesInternal(board, color, 2, topK);
      if (cands.length === 0) {
        return 0;
      }

      // Immediate FIVE at internal node
      if (cands[0].tier === 4) {
        return MATE_SCORE - (ply + 1);
      }

      orderMovesInPlace(cands, size, ply, ttIdx);

      var bestVal = -INF;
      var bestIdx = cands[0].row * size + cands[0].col;

      for (var i = 0; i < cands.length; i++) {
        var m = cands[i];
        var placed = board.place(m.row, m.col, color);
        if (!placed.ok) continue;

        var val;
        if (placed.win) {
          val = MATE_SCORE - (ply + 1);
        } else if (i === 0) {
          val = -negamax(depth - 1, ply + 1, -beta, -alpha, opp, qDepth);
        } else {
          // Principal Variation Search (null window then re-search on fail-high)
          val = -negamax(depth - 1, ply + 1, -alpha - 1, -alpha, opp, qDepth);
          if (!aborted && val > alpha && val < beta) {
            val = -negamax(depth - 1, ply + 1, -beta, -alpha, opp, qDepth);
          }
        }

        board.undo();

        if (aborted) {
          return 0;
        }

        if (val > bestVal) {
          bestVal = val;
          bestIdx = m.row * size + m.col;
        }

        if (val > alpha) {
          alpha = val;
        }

        if (alpha >= beta) {
          if (m.tier === 0) {
            storeKiller(ply, bestIdx);
            historyTable[bestIdx] += depth * depth;
          }
          break;
        }
      }

      if (!aborted) {
        var flag = TT_EXACT;
        if (bestVal <= origAlpha) {
          flag = TT_UPPER;
        } else if (bestVal >= beta) {
          flag = TT_LOWER;
        }
        ttGen[slot] = currentTtGen;
        ttHashLo[slot] = hLo;
        ttHashHi[slot] = hHi;
        ttScore[slot] = toTtScore(bestVal, ply);
        ttDepth[slot] = depth;
        ttFlag[slot] = flag;
        ttBestIdx[slot] = bestIdx;
      }

      return bestVal;
    }

    function runOneDepth(depth) {
      aborted = false;
      var alpha = -INF;
      var beta = INF;
      var bestMove = rootCands[0];
      var bestScore = -INF;
      var scores = [];

      for (var i = 0; i < rootCands.length; i++) {
        var m = rootCands[i];
        var placed = board.place(m.row, m.col, aiColor);
        if (!placed.ok) continue;

        var score;
        if (placed.win) {
          score = MATE_SCORE - 1;
        } else if (depth === 1) {
          score = -negamax(0, 1, -INF, INF, oppColor, 2);
        } else if (i === 0) {
          score = -negamax(depth - 1, 1, -beta, -alpha, oppColor, 2);
        } else if (randomTopN > 1) {
          // For Lv.1 non-deterministic play, score full window so top-N ranks cleanly
          score = -negamax(depth - 1, 1, -INF, INF, oppColor, 2);
        } else {
          score = -negamax(depth - 1, 1, -alpha - 1, -alpha, oppColor, 2);
          if (!aborted && score > alpha && score < beta) {
            score = -negamax(depth - 1, 1, -beta, -alpha, oppColor, 2);
          }
        }

        board.undo();

        if (aborted) {
          return false;
        }

        scores.push({ row: m.row, col: m.col, score: score, heuristic: m.heuristic });

        if (score > bestScore) {
          bestScore = score;
          bestMove = m;
        }
        if (randomTopN <= 1 && score > alpha) {
          alpha = score;
        }
      }

      if (scores.length === 0) {
        return false;
      }

      // Promote best move to front for next iterative-deepening ply
      var bestKey = bestMove.row * size + bestMove.col;
      for (var j = 1; j < rootCands.length; j++) {
        if (rootCands[j].row * size + rootCands[j].col === bestKey) {
          var tmp = rootCands[j];
          rootCands[j] = rootCands[0];
          rootCands[0] = tmp;
          break;
        }
      }

      lastRootScores = scores;
      bestResult = makeResult(bestMove.row, bestMove.col, bestScore, depth, nodes, reasonTag, null, startTime);
      if (onDepthDone) {
        onDepthDone(depth, { row: bestMove.row, col: bestMove.col, score: bestScore, depth: depth });
      }
      return true;
    }

    function finalizeRandomIfNeeded(res) {
      if (randomTopN > 1 && lastRootScores && lastRootScores.length > 1) {
        var picked = selectTopNWeighted(lastRootScores, randomTopN);
        return makeResult(picked.row, picked.col, picked.score, res.depth, nodes, res.reason, res.vcfLine, startTime);
      }
      return makeResult(res.row, res.col, res.score, res.depth, nodes, res.reason, res.vcfLine, startTime);
    }

    function initPhase() {
      initialized = true;
      resetSearchTables();

      if (board.moveCount >= size * size) {
        finished = true;
        bestResult = makeResult(-1, -1, 0, 0, 0, 'no_move', null, startTime);
        return;
      }

      // 0. Dedicated kid-friendly beginner engine (Lv.1 萌萌小兔 / Lv.2 迷糊小熊)
      if (cfg.beginnerMode) {
        var bMove = chooseBeginnerMove(board, aiColor, cfg, deterministic, customRng);
        finished = true;
        bestResult = makeResult(bMove.row, bMove.col, bMove.score, 1, 1, bMove.reason, null, startTime);
        return;
      }

      // 1. Opening book (moves 0-2)
      if (board.moveCount <= 2) {
        var openMove = pickOpeningMove(board, deterministic);
        if (openMove !== null) {
          finished = true;
          bestResult = makeResult(openMove.row, openMove.col, 0, 0, 1, 'opening', null, startTime);
          return;
        }
      }

      // 2. Generate top tactical candidates (handles immediate FIVE & forced FIVE blocks)
      rootCands = generateCandidatesInternal(board, aiColor, 2, topK);
      if (rootCands.length === 0) {
        finished = true;
        bestResult = makeResult(-1, -1, 0, 0, 0, 'no_move', null, startTime);
        return;
      }

      // Immediate 1-move FIVE win
      if (rootCands[0].tier === 4) {
        finished = true;
        bestResult = makeResult(rootCands[0].row, rootCands[0].col, MATE_SCORE - 1, 1, 1, 'immediate_win', null, startTime);
        return;
      }

      // Forced block of opponent's immediate FIVE
      if (rootCands[0].tier === 3) {
        if (rootCands.length === 1) {
          finished = true;
          bestResult = makeResult(rootCands[0].row, rootCands[0].col, 0, 1, 1, 'forced_block', null, startTime);
          return;
        }
        reasonTag = 'forced_block';
      }

      // 3. Own VCF solver (Lv.3 & Lv.4)
      if (VCF && vcfDepth > 0 && reasonTag !== 'forced_block') {
        var remainForVcf = deadline - Date.now();
        var ownVcfBudget = Math.min(350, Math.floor(timeLimitMs * 0.30), remainForVcf);
        if (ownVcfBudget >= 15) {
          var vcfRes = VCF.findVCF(board, aiColor, vcfDepth, ownVcfBudget);
          nodes += vcfRes.nodes;
          if (vcfRes.win && vcfRes.move && board.isEmpty(vcfRes.move.row, vcfRes.move.col)) {
            finished = true;
            bestResult = makeResult(
              vcfRes.move.row,
              vcfRes.move.col,
              MATE_SCORE - vcfRes.line.length,
              vcfRes.line.length,
              nodes,
              'vcf',
              vcfRes.line,
              startTime
            );
            return;
          }
        }
      }

      // 4. Instant 1-move LIVE_FOUR / DOUBLE_FOUR when opponent has no FIVE
      //    (FOUR_THREE is excluded because defender's forced block may create a counter-threat)
      if (rootCands[0].isInstantWin && reasonTag !== 'forced_block') {
        finished = true;
        bestResult = makeResult(rootCands[0].row, rootCands[0].col, MATE_SCORE - 3, 1, nodes, 'search', null, startTime);
        return;
      }

      // 5. Master-level opponent VCF preemption (Lv.5 大师猫头鹰)
      if (cfg.preemptOppVcf && VCF && vcfDepth > 0 && reasonTag !== 'forced_block') {
        var remainOpp = deadline - Date.now();
        var oppVcfBudget = Math.min(250, Math.floor(timeLimitMs * 0.18), remainOpp);
        if (oppVcfBudget >= 15) {
          var oppVcf = VCF.findVCF(board, oppColor, Math.min(10, vcfDepth), oppVcfBudget);
          nodes += oppVcf.nodes;
          if (oppVcf.win) {
            var refuteBudget = Math.min(200, Math.floor(timeLimitMs * 0.15), deadline - Date.now());
            var refuteRes = filterRefutingMoves(board, aiColor, oppColor, rootCands, oppVcf, vcfDepth, refuteBudget, deadline);
            if (refuteRes && refuteRes.moves.length > 0) {
              rootCands = refuteRes.moves;
              if (refuteRes.provenComplete) {
                reasonTag = 'vcf_block';
                if (rootCands.length === 1) {
                  finished = true;
                  bestResult = makeResult(rootCands[0].row, rootCands[0].col, 0, 1, nodes, 'vcf_block', null, startTime);
                  return;
                }
              }
            }
          }
        }
      }

      // Default fallback in case even depth 1 hits time limit
      bestResult = makeResult(rootCands[0].row, rootCands[0].col, 0, 0, nodes, reasonTag, null, startTime);
    }

    var iterator = {
      next: function () {
        if (finished) {
          return { done: true, value: bestResult };
        }

        if (!initialized) {
          initPhase();
          if (finished) {
            return { done: true, value: bestResult };
          }
        }

        if (maxDepth <= 0 || (curDepth > 1 && Date.now() >= deadline)) {
          finished = true;
          bestResult = finalizeRandomIfNeeded(bestResult);
          return { done: true, value: bestResult };
        }

        var completed = runOneDepth(curDepth);
        if (completed) {
          curDepth++;
        }

        var foundMate = bestResult && Math.abs(bestResult.score) >= MATE_THRESHOLD;
        if (!completed || curDepth > maxDepth || foundMate || Date.now() >= deadline) {
          finished = true;
          bestResult = finalizeRandomIfNeeded(bestResult);
          return { done: true, value: bestResult };
        }

        return {
          done: false,
          value: makeResult(bestResult.row, bestResult.col, bestResult.score, bestResult.depth, nodes, bestResult.reason, bestResult.vcfLine, startTime)
        };
      }
    };

    if (typeof Symbol === 'function' && Symbol.iterator) {
      iterator[Symbol.iterator] = function () {
        return iterator;
      };
    }

    return iterator;
  }

  function chooseMove(board, aiColor, level, options) {
    var iter = chooseMoveStepwise(board, aiColor, level, options);
    var step = iter.next();
    while (!step.done) {
      step = iter.next();
    }
    return step.value;
  }

  Wuziqi.AI = {
    chooseMove: chooseMove,
    chooseMoveStepwise: chooseMoveStepwise,
    generateCandidates: generateCandidates,
    evaluatePosition: evaluatePosition
  };
})(globalThis);
