'use strict';

(function (root) {
  var Wuziqi = root.Wuziqi = root.Wuziqi || {};
  var C = Wuziqi.Constants;
  var P = Wuziqi.Patterns;
  var VCF = Wuziqi.VCF;
  var AI = Wuziqi.AI;

  var EMPTY = C.EMPTY;
  var DIRS = C.DIRS;
  var PAT = C.PATTERNS;
  var SC = C.SCORES;
  var opponent = C.opponent;

  var MATE_SCORE = 10000000;

  var THRESHOLDS = {
    moderate: {
      jump: 3000,
      combo: 3000,
      global: 4500
    },
    detailed: {
      jump: 1800,
      combo: 1800,
      global: 2500
    }
  };

  function emptyHighlights() {
    return {
      dangerLines: [],
      jumpArcs: [],
      forkBeams: [],
      focusSpot: null
    };
  }

  function makeResult(fields) {
    return {
      shouldCoach: !!fields.shouldCoach,
      shouldPraise: !!fields.shouldPraise,
      category: fields.category || null,
      skillKey: fields.skillKey || null,
      bestMove: fields.bestMove ? { row: fields.bestMove.row, col: fields.bestMove.col } : null,
      childMove: fields.childMove ? { row: fields.childMove.row, col: fields.childMove.col } : null,
      scoreDiff: typeof fields.scoreDiff === 'number' ? Math.round(fields.scoreDiff) : 0,
      childEval: typeof fields.childEval === 'number' ? Math.round(fields.childEval) : 0,
      bestEval: typeof fields.bestEval === 'number' ? Math.round(fields.bestEval) : 0,
      highlights: fields.highlights || emptyHighlights()
    };
  }

  function sameMove(a, b) {
    return !!(a && b && a.row === b.row && a.col === b.col);
  }

  function chebyshev(r1, c1, r2, c2) {
    var dr = r1 > r2 ? r1 - r2 : r2 - r1;
    var dc = c1 > c2 ? c1 - c2 : c2 - c1;
    return dr > dc ? dr : dc;
  }

  function isNearEdge(r, c, size) {
    return r <= 1 || r >= size - 2 || c <= 1 || c >= size - 2;
  }

  function isCoordInList(list, r, c) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].row === r && list[i].col === c) {
        return true;
      }
    }
    return false;
  }

  function hasMajorThreat(info) {
    return (
      info.hasFive ||
      info.hasLiveFour ||
      info.hasRushFour ||
      info.hasLiveThree ||
      info.hasJumpThree
    );
  }

  function hasTacticalLine(info) {
    return (
      hasMajorThreat(info) ||
      info.counts.SLEEP_THREE >= 1 ||
      info.counts.LIVE_TWO >= 1 ||
      info.counts.JUMP_TWO >= 1
    );
  }

  function isCoachCombo(comb) {
    if (comb.isComboAttackDefend) {
      return true;
    }
    return (
      hasTacticalLine(comb.attack) &&
      hasTacticalLine(comb.defense) &&
      (hasMajorThreat(comb.attack) || hasMajorThreat(comb.defense))
    );
  }

  function untieredScore(comb) {
    return comb.attack.score + Math.round(comb.defense.score * 0.9);
  }

  function isSafeForcingWinMove(board, move, info, playerColor, oppColor) {
    if (info.hasFive || info.hasLiveFour || info.isDoubleFour) {
      return true;
    }
    if (info.isFourThree) {
      return isSafeFourThree(board, move, info, playerColor, oppColor);
    }
    return false;
  }

  function isJumpType(type) {
    return (
      type === PAT.LIVE_FOUR ||
      type === PAT.RUSH_FOUR ||
      type === PAT.JUMP_THREE ||
      type === PAT.JUMP_TWO
    );
  }

  function isJumpTeachingMove(info) {
    if (!info || !info.hasJumpPattern) {
      return false;
    }
    var dirs = info.directions;
    for (var d = 0; d < 4; d++) {
      var dir = dirs[d];
      if (!dir.isJump) continue;
      if (dir.type === PAT.LIVE_FOUR || dir.type === PAT.RUSH_FOUR || dir.type === PAT.JUMP_THREE) {
        return true;
      }
      if (dir.type === PAT.JUMP_TWO && (info.isDoubleTwo || info.score >= SC.JUMP_TWO + 500)) {
        return true;
      }
    }
    return false;
  }

  function isStrongJumpPraise(info) {
    if (!info || !info.hasJumpPattern) {
      return false;
    }
    var dirs = info.directions;
    for (var d = 0; d < 4; d++) {
      var dir = dirs[d];
      if (dir.isJump && (dir.type === PAT.LIVE_FOUR || dir.type === PAT.RUSH_FOUR || dir.type === PAT.JUMP_THREE)) {
        return true;
      }
    }
    return false;
  }

  // Strictly extract only internal skipped empty cell(s) lying between stones[0] and stones[last]
  function extractJumpArcs(analysis) {
    var arcs = [];
    if (!analysis || !analysis.directions) {
      return arcs;
    }

    for (var d = 0; d < 4; d++) {
      var dir = analysis.directions[d];
      if (!dir.isJump || !isJumpType(dir.type)) {
        continue;
      }
      var stones = dir.stones;
      var gaps = dir.emptyGaps;
      if (!stones || stones.length < 2 || !gaps || gaps.length === 0) {
        continue;
      }

      var dr = DIRS[d][0];
      var dc = DIRS[d][1];
      var s0 = stones[0];
      var sLast = stones[stones.length - 1];
      var tMax = dr !== 0 ? (sLast[0] - s0[0]) / dr : (sLast[1] - s0[1]) / dc;
      if (tMax <= 1) {
        continue;
      }

      for (var g = 0; g < gaps.length; g++) {
        var gap = gaps[g];
        var tg = dr !== 0 ? (gap[0] - s0[0]) / dr : (gap[1] - s0[1]) / dc;
        if (tg <= 0 || tg >= tMax) {
          continue;
        }

        var fromStone = null;
        var toStone = null;
        var bestBefore = -1;
        var bestAfter = tMax + 1;

        for (var s = 0; s < stones.length; s++) {
          var st = stones[s];
          var ts = dr !== 0 ? (st[0] - s0[0]) / dr : (st[1] - s0[1]) / dc;
          if (ts < tg && ts > bestBefore) {
            bestBefore = ts;
            fromStone = st;
          } else if (ts > tg && ts < bestAfter) {
            bestAfter = ts;
            toStone = st;
          }
        }

        if (fromStone && toStone) {
          arcs.push({
            from: [fromStone[0], fromStone[1]],
            skip: [gap[0], gap[1]],
            to: [toStone[0], toStone[1]]
          });
        }
      }
    }

    return arcs;
  }

  function projAlong(pt, d) {
    var dr = DIRS[d][0];
    var dc = DIRS[d][1];
    return dr !== 0 ? pt[0] * dr : pt[1] * dc;
  }

  function perpAlong(pt, d) {
    var dr = DIRS[d][0];
    var dc = DIRS[d][1];
    return pt[0] * dc - pt[1] * dr;
  }

  function cloneLine(pts) {
    var out = new Array(pts.length);
    for (var i = 0; i < pts.length; i++) {
      out[i] = [pts[i][0], pts[i][1]];
    }
    return out;
  }

  function addUniqueThreatLine(groups, d, stoneCoords, board, color) {
    if (!stoneCoords || stoneCoords.length === 0) {
      return;
    }

    var perp = perpAlong(stoneCoords[0], d);
    var realKeys = {};
    var realCount = 0;
    for (var i = 0; i < stoneCoords.length; i++) {
      var sr = stoneCoords[i][0];
      var sc = stoneCoords[i][1];
      if (board.get(sr, sc) === color) {
        realKeys[sr + ',' + sc] = true;
        realCount++;
      }
    }

    var merged = null;
    for (var g = 0; g < groups.length; g++) {
      var grp = groups[g];
      if (grp.dir !== d || grp.perp !== perp) {
        continue;
      }
      if (realCount > 0) {
        var sharesStone = false;
        for (var key in realKeys) {
          if (Object.prototype.hasOwnProperty.call(realKeys, key) && grp.realKeys[key]) {
            sharesStone = true;
            break;
          }
        }
        if (sharesStone) {
          merged = grp;
          break;
        }
      }
    }

    if (!merged) {
      merged = {
        dir: d,
        perp: perp,
        realKeys: {},
        pointMap: {},
        points: []
      };
      groups.push(merged);
    }

    for (var rk in realKeys) {
      if (Object.prototype.hasOwnProperty.call(realKeys, rk)) {
        merged.realKeys[rk] = true;
      }
    }

    for (var p = 0; p < stoneCoords.length; p++) {
      var pt = stoneCoords[p];
      var pk = pt[0] + ',' + pt[1];
      if (!merged.pointMap[pk]) {
        merged.pointMap[pk] = true;
        merged.points.push([pt[0], pt[1]]);
      }
    }
  }

  function finalizeThreatLines(groups) {
    var lines = [];
    for (var i = 0; i < groups.length; i++) {
      var grp = groups[i];
      var d = grp.dir;
      var pts = grp.points.slice();
      pts.sort(function (a, b) {
        return projAlong(a, d) - projAlong(b, d);
      });
      lines.push(pts);
    }
    return lines;
  }

  function collectThreatLinesFromCells(board, cells, color, allowedMap) {
    var groups = [];
    for (var i = 0; i < cells.length; i++) {
      var cell = cells[i];
      var info = P.analyzePoint(board, cell.row, cell.col, color);
      for (var d = 0; d < 4; d++) {
        var dir = info.directions[d];
        if (!dir.type || (allowedMap && !allowedMap[dir.type])) {
          continue;
        }
        addUniqueThreatLine(groups, d, dir.stones, board, color);
      }
    }
    return finalizeThreatLines(groups);
  }

  function collectForkBeamsFromAnalysis(analysis) {
    var beams = [];
    if (!analysis || !analysis.directions) {
      return beams;
    }
    for (var d = 0; d < 4; d++) {
      var dir = analysis.directions[d];
      if (
        dir.type === PAT.FIVE ||
        dir.type === PAT.LIVE_FOUR ||
        dir.type === PAT.RUSH_FOUR ||
        dir.type === PAT.LIVE_THREE ||
        dir.type === PAT.JUMP_THREE
      ) {
        beams.push(cloneLine(dir.stones));
      }
    }
    return beams;
  }

  function bestDirectionLine(analysis) {
    if (!analysis || !analysis.directions) {
      return null;
    }
    var bestRank = -1;
    var bestDir = null;
    var rankMap = {
      FIVE: 9,
      LIVE_FOUR: 8,
      RUSH_FOUR: 7,
      LIVE_THREE: 6,
      JUMP_THREE: 5,
      SLEEP_THREE: 4,
      LIVE_TWO: 3,
      JUMP_TWO: 2,
      SLEEP_TWO: 1
    };
    for (var d = 0; d < 4; d++) {
      var dir = analysis.directions[d];
      if (!dir.type) continue;
      var rk = rankMap[dir.type] || 0;
      if (rk > bestRank) {
        bestRank = rk;
        bestDir = dir;
      }
    }
    return bestDir && bestDir.stones.length > 0 ? cloneLine(bestDir.stones) : null;
  }

  function collectComboBeams(comb) {
    var beams = [];
    var atkLine = bestDirectionLine(comb.attack);
    var defLine = bestDirectionLine(comb.defense);
    if (atkLine) beams.push(atkLine);
    if (defLine) beams.push(defLine);
    return beams;
  }

  function getCandidateCells(board, radius) {
    var size = board.size;
    var cells = board.cells;
    var center = (size - 1) >> 1;

    if (board.moveCount === 0) {
      return [{ row: center, col: center }];
    }

    var mark = new Uint8Array(size * size);
    for (var r = 0; r < size; r++) {
      var rowBase = r * size;
      for (var c = 0; c < size; c++) {
        if (cells[rowBase + c] === EMPTY) continue;
        var rMin = r - radius; if (rMin < 0) rMin = 0;
        var rMax = r + radius; if (rMax >= size) rMax = size - 1;
        var cMin = c - radius; if (cMin < 0) cMin = 0;
        var cMax = c + radius; if (cMax >= size) cMax = size - 1;
        for (var nr = rMin; nr <= rMax; nr++) {
          var nBase = nr * size;
          for (var nc = cMin; nc <= cMax; nc++) {
            if (cells[nBase + nc] === EMPTY) {
              mark[nBase + nc] = 1;
            }
          }
        }
      }
    }

    var out = [];
    for (var cr = 0; cr < size; cr++) {
      var cBase = cr * size;
      for (var cc = 0; cc < size; cc++) {
        if (mark[cBase + cc]) {
          out.push({ row: cr, col: cc });
        }
      }
    }
    return out;
  }

  function pickOpeningReply(board, b0) {
    var size = board.size;
    var center = (size - 1) >> 1;
    var offsets = [
      [-1, -1], [-1, 1], [1, -1], [1, 1],
      [-1, 0], [1, 0], [0, -1], [0, 1]
    ];
    var best = null;
    var bestKey = 999999;

    for (var i = 0; i < offsets.length; i++) {
      var nr = b0.row + offsets[i][0];
      var nc = b0.col + offsets[i][1];
      if (!board.isEmpty(nr, nc)) continue;
      if (isNearEdge(nr, nc, size)) continue;
      var distCenter = Math.abs(nr - center) + Math.abs(nc - center);
      var diagPenalty = i < 4 ? 0 : 1;
      var key = distCenter * 2 + diagPenalty;
      if (key < bestKey) {
        bestKey = key;
        best = { row: nr, col: nc };
      }
    }

    if (best) {
      return best;
    }

    if (board.isEmpty(center, center)) {
      return { row: center, col: center };
    }
    return { row: b0.row, col: b0.col };
  }

  function isSafeFourThree(board, move, info, playerColor, oppColor) {
    var work = board.clone();
    var placed = work.place(move.row, move.col, playerColor);
    if (!placed.ok) return false;
    if (placed.win) return true;

    var blockCells = [];
    for (var d = 0; d < 4; d++) {
      var dir = info.directions[d];
      if (dir.type === PAT.RUSH_FOUR && dir.emptyGaps && dir.emptyGaps.length === 1) {
        blockCells.push({ row: dir.emptyGaps[0][0], col: dir.emptyGaps[0][1] });
      }
    }

    if (blockCells.length === 0) {
      return false;
    }

    var bm = blockCells[0];
    if (!work.isEmpty(bm.row, bm.col)) {
      return false;
    }

    var oppInfo = P.analyzePoint(work, bm.row, bm.col, oppColor);
    if (oppInfo.hasFive || oppInfo.hasLiveFour || oppInfo.hasRushFour) {
      return false;
    }

    return true;
  }

  function findBestForcedDouble(board, playerColor, oppColor, cands) {
    var bestD4 = null;
    var bestD4Score = -1;
    var best43 = null;
    var best43Score = -1;

    for (var i = 0; i < cands.length; i++) {
      var c = cands[i];
      var info = P.analyzePoint(board, c.row, c.col, playerColor);
      if (info.hasFive || info.hasLiveFour) continue;

      if (info.isDoubleFour) {
        if (info.score > bestD4Score) {
          bestD4Score = info.score;
          bestD4 = { row: c.row, col: c.col, info: info, comb: P.analyzePointCombined(board, c.row, c.col, playerColor) };
        }
      } else if (info.isFourThree) {
        if (info.score > best43Score && isSafeFourThree(board, c, info, playerColor, oppColor)) {
          best43Score = info.score;
          best43 = { row: c.row, col: c.col, info: info, comb: P.analyzePointCombined(board, c.row, c.col, playerColor) };
        }
      }
    }

    return bestD4 || best43;
  }

  function findBestMoveWithFlag(board, color, cands, predicate) {
    var best = null;
    var bestScore = -1;
    for (var i = 0; i < cands.length; i++) {
      var c = cands[i];
      var info = P.analyzePoint(board, c.row, c.col, color);
      if (predicate(info, c)) {
        var comb = P.analyzePointCombined(board, c.row, c.col, color);
        if (comb.totalScore > bestScore) {
          bestScore = comb.totalScore;
          best = { row: c.row, col: c.col, info: info, comb: comb };
        }
      }
    }
    return best;
  }

  function findOppForcedDoubles(board, oppColor, cands) {
    var list = [];
    for (var i = 0; i < cands.length; i++) {
      var c = cands[i];
      var info = P.analyzePoint(board, c.row, c.col, oppColor);
      if (!info.hasFive && !info.hasLiveFour && (info.isDoubleFour || info.isFourThree)) {
        list.push({ row: c.row, col: c.col, score: info.score, info: info });
      }
    }
    list.sort(function (a, b) { return b.score - a.score; });
    return list;
  }

  function childLaunchesSafeRushFour(preBoard, childMove, childAtk, playerColor, oppColor) {
    if (!childAtk.hasRushFour) {
      return false;
    }
    for (var d = 0; d < 4; d++) {
      var dir = childAtk.directions[d];
      if (dir.type === PAT.RUSH_FOUR && dir.emptyGaps && dir.emptyGaps.length === 1) {
        var work = preBoard.clone();
        work.place(childMove.row, childMove.col, playerColor);
        var oppInfo = P.analyzePoint(work, dir.emptyGaps[0][0], dir.emptyGaps[0][1], oppColor);
        if (!oppInfo.hasFive && !oppInfo.hasLiveFour && !oppInfo.hasRushFour) {
          return true;
        }
      }
    }
    return false;
  }

  function childStopsUrgentThreat(preBoard, childMove, playerColor, oppColor, oppLiveFours, oppForcedDoubles) {
    if (isCoordInList(oppLiveFours, childMove.row, childMove.col)) {
      return true;
    }
    if (isCoordInList(oppForcedDoubles, childMove.row, childMove.col)) {
      return true;
    }

    var work = preBoard.clone();
    work.place(childMove.row, childMove.col, playerColor);

    if (oppLiveFours.length > 0) {
      var afterThreats = P.findThreats(work, oppColor);
      if (afterThreats.liveFours.length < oppLiveFours.length) {
        return true;
      }
    }

    if (oppForcedDoubles.length > 0) {
      var remaining = 0;
      for (var i = 0; i < oppForcedDoubles.length; i++) {
        var df = oppForcedDoubles[i];
        if (!work.isEmpty(df.row, df.col)) continue;
        var afterInfo = P.analyzePoint(work, df.row, df.col, oppColor);
        if (afterInfo.isDoubleFour || afterInfo.isFourThree) {
          remaining++;
        }
      }
      if (remaining < oppForcedDoubles.length) {
        return true;
      }
    }

    return false;
  }

  function isChildAlternativeVCFWin(preBoard, childMove, childAtk, playerColor, oppColor, vcfBudget) {
    if (isSafeForcingWinMove(preBoard, childMove, childAtk, playerColor, oppColor)) {
      return true;
    }
    if (!childAtk.hasRushFour || vcfBudget < 20) {
      return false;
    }
    var blockCell = null;
    for (var d = 0; d < 4; d++) {
      var dir = childAtk.directions[d];
      if (dir.type === PAT.RUSH_FOUR && dir.emptyGaps && dir.emptyGaps.length === 1) {
        blockCell = { row: dir.emptyGaps[0][0], col: dir.emptyGaps[0][1] };
        break;
      }
    }
    if (!blockCell) return false;

    var work = preBoard.clone();
    var p1 = work.place(childMove.row, childMove.col, playerColor);
    if (!p1.ok) return false;
    if (p1.win) return true;
    var p2 = work.place(blockCell.row, blockCell.col, oppColor);
    if (!p2.ok || p2.win) return false;

    var follow = VCF.findVCF(work, playerColor, 6, Math.min(80, vcfBudget));
    return follow.win;
  }

  function evaluatePraise(preBoard, childMove, childAtk, childComb, playerColor, oppColor, oppWins, oppLiveFours, oppForcedDoubles) {
    var safeFourThree = childAtk.isFourThree && isSafeFourThree(preBoard, childMove, childAtk, playerColor, oppColor);
    if (childAtk.isDoubleFour || safeFourThree || childAtk.isDoubleThree) {
      return { shouldPraise: true, skillKey: 'doubleThreat' };
    }
    if (isStrongJumpPraise(childAtk)) {
      return { shouldPraise: true, skillKey: 'jumpLayout' };
    }
    if (childComb.isComboAttackDefend) {
      return { shouldPraise: true, skillKey: 'twoBirds' };
    }
    if (
      (oppWins.length > 0 && isCoordInList(oppWins, childMove.row, childMove.col)) ||
      ((oppLiveFours.length > 0 || oppForcedDoubles.length > 0) &&
        childStopsUrgentThreat(preBoard, childMove, playerColor, oppColor, oppLiveFours, oppForcedDoubles))
    ) {
      return { shouldPraise: true, skillKey: 'globalVision' };
    }
    if (childAtk.hasFive || childAtk.hasLiveFour) {
      return { shouldPraise: true, skillKey: 'priority' };
    }
    return { shouldPraise: false, skillKey: null };
  }

  function analyzeMove(preBoard, childMove, playerColor, options) {
    var opts = options || {};
    var sensitivity = opts.sensitivity === 'detailed' ? 'detailed' : 'moderate';
    var thresholds = THRESHOLDS[sensitivity];
    var timeLimitMs = typeof opts.timeLimitMs === 'number' ? opts.timeLimitMs : 550;
    var searchDepth = typeof opts.searchDepth === 'number' ? opts.searchDepth : 4;
    var vcfDepth = typeof opts.vcfDepth === 'number' ? opts.vcfDepth : 8;
    var oppColor = opponent(playerColor);

    if (!preBoard || !childMove || !preBoard.isEmpty(childMove.row, childMove.col)) {
      return makeResult({ shouldCoach: false, childMove: childMove });
    }

    var size = preBoard.size;
    var center = (size - 1) >> 1;

    // ---------------------------------------------------------
    // Opening guards (moves 0 and 1)
    // ---------------------------------------------------------
    if (preBoard.moveCount === 0) {
      if (isNearEdge(childMove.row, childMove.col, size)) {
        var openCenter = { row: center, col: center };
        return makeResult({
          shouldCoach: true,
          category: 'OPENING_CENTER',
          skillKey: 'globalVision',
          bestMove: openCenter,
          childMove: childMove,
          scoreDiff: 2000,
          childEval: 0,
          bestEval: 2000,
          highlights: {
            dangerLines: [],
            jumpArcs: [],
            forkBeams: [],
            focusSpot: [openCenter.row, openCenter.col]
          }
        });
      }
      return makeResult({ shouldCoach: false, childMove: childMove });
    }

    if (preBoard.moveCount === 1) {
      var b0 = preBoard.history[0];
      if (b0 && (isNearEdge(childMove.row, childMove.col, size) || chebyshev(childMove.row, childMove.col, b0.row, b0.col) >= 4)) {
        var reply = pickOpeningReply(preBoard, b0);
        return makeResult({
          shouldCoach: true,
          category: 'OPENING_CENTER',
          skillKey: 'globalVision',
          bestMove: reply,
          childMove: childMove,
          scoreDiff: 2000,
          childEval: 0,
          bestEval: 2000,
          highlights: {
            dangerLines: [],
            jumpArcs: [],
            forkBeams: [],
            focusSpot: [reply.row, reply.col]
          }
        });
      }
      return makeResult({ shouldCoach: false, childMove: childMove });
    }

    // ---------------------------------------------------------
    // Tactical snapshot on preBoard (zero mutation)
    // ---------------------------------------------------------
    var childAtk = P.analyzePoint(preBoard, childMove.row, childMove.col, playerColor);
    var childComb = P.analyzePointCombined(preBoard, childMove.row, childMove.col, playerColor);
    var childUntiered = untieredScore(childComb);
    var myWins = P.findImmediateWins(preBoard, playerColor);
    var oppWins = P.findImmediateWins(preBoard, oppColor);
    var oppThreats = P.findThreats(preBoard, oppColor);
    var cands = getCandidateCells(preBoard, 2);

    // Tier 1: Own immediate FIVE missed (highest priority, even over opp rush-four)
    if (childAtk.hasFive) {
      return makeResult({
        shouldCoach: false,
        shouldPraise: true,
        category: null,
        skillKey: 'priority',
        bestMove: childMove,
        childMove: childMove,
        scoreDiff: 0,
        childEval: MATE_SCORE - 1,
        bestEval: MATE_SCORE - 1,
        highlights: emptyHighlights()
      });
    }

    if (myWins.length > 0) {
      var winSpot = myWins[0];
      var winInfo = P.analyzePoint(preBoard, winSpot.row, winSpot.col, playerColor);
      return makeResult({
        shouldCoach: true,
        category: 'MISSED_WIN',
        skillKey: 'priority',
        bestMove: winSpot,
        childMove: childMove,
        scoreDiff: MATE_SCORE,
        childEval: oppWins.length > 0 ? -(MATE_SCORE - 2) : childUntiered,
        bestEval: MATE_SCORE - 1,
        highlights: {
          dangerLines: [],
          jumpArcs: [],
          forkBeams: collectForkBeamsFromAnalysis(winInfo),
          focusSpot: [winSpot.row, winSpot.col]
        }
      });
    }

    // Tier 2: Opponent immediate FIVE missed (must block even if player has DOUBLE_THREE)
    if (oppWins.length > 0 && !isCoordInList(oppWins, childMove.row, childMove.col)) {
      var bestBlock = oppWins[0];
      var bestBlockScore = -1;
      for (var w = 0; w < oppWins.length; w++) {
        var bc = P.analyzePointCombined(preBoard, oppWins[w].row, oppWins[w].col, playerColor);
        if (bc.totalScore > bestBlockScore) {
          bestBlockScore = bc.totalScore;
          bestBlock = oppWins[w];
        }
      }
      var fiveMap = {};
      fiveMap[PAT.FIVE] = true;
      return makeResult({
        shouldCoach: true,
        category: 'MISSED_DEFENSE',
        skillKey: 'globalVision',
        bestMove: bestBlock,
        childMove: childMove,
        scoreDiff: MATE_SCORE - 2,
        childEval: -(MATE_SCORE - 2),
        bestEval: oppWins.length >= 2 ? -(MATE_SCORE - 4) : 0,
        highlights: {
          dangerLines: collectThreatLinesFromCells(preBoard, oppWins, oppColor, fiveMap),
          jumpArcs: [],
          forkBeams: [],
          focusSpot: [bestBlock.row, bestBlock.col]
        }
      });
    }

    // Mandatory oppWins block already handled: never fall through to Tiers 3–9
    if (oppWins.length > 0) {
      if (oppWins.length >= 2) {
        return makeResult({
          shouldCoach: false,
          shouldPraise: false,
          category: null,
          skillKey: null,
          bestMove: childMove,
          childMove: childMove,
          scoreDiff: 0,
          childEval: -(MATE_SCORE - 4),
          bestEval: -(MATE_SCORE - 4),
          highlights: emptyHighlights()
        });
      }
      var blockPraise = evaluatePraise(preBoard, childMove, childAtk, childComb, playerColor, oppColor, oppWins, oppThreats.liveFours, []);
      return makeResult({
        shouldCoach: false,
        shouldPraise: blockPraise.shouldPraise,
        category: null,
        skillKey: blockPraise.skillKey,
        bestMove: childMove,
        childMove: childMove,
        scoreDiff: 0,
        childEval: 0,
        bestEval: 0,
        highlights: emptyHighlights()
      });
    }

    var childIsSafeForcing = isSafeForcingWinMove(preBoard, childMove, childAtk, playerColor, oppColor);

    // Tier 3: Own forcing double threat (DOUBLE_FOUR / safe FOUR_THREE) beats opp LIVE_THREE
    var forcedDouble = findBestForcedDouble(preBoard, playerColor, oppColor, cands);
    if (forcedDouble && !childIsSafeForcing) {
      return makeResult({
        shouldCoach: true,
        category: 'DOUBLE_THREAT',
        skillKey: 'doubleThreat',
        bestMove: forcedDouble,
        childMove: childMove,
        scoreDiff: Math.max(SC.LIVE_FOUR + 50000, untieredScore(forcedDouble.comb) - childUntiered),
        childEval: childUntiered,
        bestEval: MATE_SCORE - 3,
        highlights: {
          dangerLines: [],
          jumpArcs: extractJumpArcs(forcedDouble.info),
          forkBeams: collectForkBeamsFromAnalysis(forcedDouble.info),
          focusSpot: [forcedDouble.row, forcedDouble.col]
        }
      });
    }

    // Tier 4: Own single-line forced win (LIVE_FOUR or VCF depth <= 8) beats opp LIVE_THREE
    var liveFourBest = findBestMoveWithFlag(preBoard, playerColor, cands, function (info) {
      return info.hasLiveFour && !info.hasFive;
    });
    if (liveFourBest && !childIsSafeForcing) {
      return makeResult({
        shouldCoach: true,
        category: 'MISSED_WIN',
        skillKey: 'priority',
        bestMove: liveFourBest,
        childMove: childMove,
        scoreDiff: Math.max(SC.LIVE_FOUR, (MATE_SCORE - 3) - childUntiered),
        childEval: childUntiered,
        bestEval: MATE_SCORE - 3,
        highlights: {
          dangerLines: [],
          jumpArcs: extractJumpArcs(liveFourBest.info),
          forkBeams: collectForkBeamsFromAnalysis(liveFourBest.info),
          focusSpot: [liveFourBest.row, liveFourBest.col]
        }
      });
    }

    var vcfBudget = Math.min(180, Math.floor(timeLimitMs * 0.30));
    if (vcfDepth > 0 && vcfBudget >= 15) {
      var vcfRes = VCF.findVCF(preBoard, playerColor, vcfDepth, vcfBudget);
      if (
        vcfRes.win &&
        vcfRes.move &&
        !sameMove(vcfRes.move, childMove) &&
        !isChildAlternativeVCFWin(preBoard, childMove, childAtk, playerColor, oppColor, Math.min(80, vcfBudget))
      ) {
        var vcfInfo = P.analyzePoint(preBoard, vcfRes.move.row, vcfRes.move.col, playerColor);
        var vcfBeams = collectForkBeamsFromAnalysis(vcfInfo);
        if (vcfBeams.length === 0 && vcfRes.line.length >= 2) {
          var lineCoords = [];
          for (var li = 0; li < vcfRes.line.length; li++) {
            if (vcfRes.line[li].color === playerColor) {
              lineCoords.push([vcfRes.line[li].row, vcfRes.line[li].col]);
            }
          }
          if (lineCoords.length > 0) vcfBeams.push(lineCoords);
        }
        return makeResult({
          shouldCoach: true,
          category: 'MISSED_WIN',
          skillKey: 'priority',
          bestMove: vcfRes.move,
          childMove: childMove,
          scoreDiff: Math.max(SC.LIVE_FOUR, (MATE_SCORE - vcfRes.line.length) - childUntiered),
          childEval: childUntiered,
          bestEval: MATE_SCORE - vcfRes.line.length,
          highlights: {
            dangerLines: [],
            jumpArcs: extractJumpArcs(vcfInfo),
            forkBeams: vcfBeams,
            focusSpot: [vcfRes.move.row, vcfRes.move.col]
          }
        });
      }
    }

    // Tier 5: Opponent has urgent unblocked LIVE_THREE/JUMP_THREE or DOUBLE_FOUR/FOUR_THREE
    var oppForcedDoubles = findOppForcedDoubles(preBoard, oppColor, cands);
    var oppLiveFours = oppThreats.liveFours;
    var hasUrgentOppThreat = oppLiveFours.length > 0 || oppForcedDoubles.length > 0;
    if (
      hasUrgentOppThreat &&
      !childLaunchesSafeRushFour(preBoard, childMove, childAtk, playerColor, oppColor) &&
      !childStopsUrgentThreat(preBoard, childMove, playerColor, oppColor, oppLiveFours, oppForcedDoubles)
    ) {
      var defPool = oppForcedDoubles.concat(oppLiveFours);
      var bestDef = defPool[0];
      var bestDefRank = -1;
      var bestDefUntiered = 0;
      for (var dIdx = 0; dIdx < defPool.length; dIdx++) {
        var dc = P.analyzePointCombined(preBoard, defPool[dIdx].row, defPool[dIdx].col, playerColor);
        if (dc.totalScore > bestDefRank) {
          bestDefRank = dc.totalScore;
          bestDefUntiered = untieredScore(dc);
          bestDef = defPool[dIdx];
        }
      }
      var dangerMap = {};
      dangerMap[PAT.LIVE_FOUR] = true;
      dangerMap[PAT.RUSH_FOUR] = true;
      dangerMap[PAT.LIVE_THREE] = true;
      dangerMap[PAT.JUMP_THREE] = true;
      var dangerLines = collectThreatLinesFromCells(preBoard, defPool, oppColor, dangerMap);

      return makeResult({
        shouldCoach: true,
        category: 'MISSED_DEFENSE',
        skillKey: 'globalVision',
        bestMove: bestDef,
        childMove: childMove,
        scoreDiff: Math.max(SC.LIVE_FOUR, bestDefUntiered - childUntiered),
        childEval: -SC.LIVE_FOUR,
        bestEval: 0,
        highlights: {
          dangerLines: dangerLines,
          jumpArcs: [],
          forkBeams: [],
          focusSpot: [bestDef.row, bestDef.col]
        }
      });
    }

    // Tier 6: Own DOUBLE_THREE missed (when no higher urgency above)
    var bestD3 = findBestMoveWithFlag(preBoard, playerColor, cands, function (info, cell) {
      return info.isDoubleThree && !isSafeForcingWinMove(preBoard, cell, info, playerColor, oppColor);
    });
    if (bestD3 && !childAtk.isDoubleThree && !childIsSafeForcing) {
      return makeResult({
        shouldCoach: true,
        category: 'DOUBLE_THREAT',
        skillKey: 'doubleThreat',
        bestMove: bestD3,
        childMove: childMove,
        scoreDiff: Math.max(0, bestD3.info.score - childComb.attack.score),
        childEval: childUntiered,
        bestEval: untieredScore(bestD3.comb),
        highlights: {
          dangerLines: [],
          jumpArcs: extractJumpArcs(bestD3.info),
          forkBeams: collectForkBeamsFromAnalysis(bestD3.info),
          focusSpot: [bestD3.row, bestD3.col]
        }
      });
    }

    // Guard: never scold a safe forcing winning move when opponent has no immediate FIVE
    if (childIsSafeForcing) {
      return makeResult({
        shouldCoach: false,
        shouldPraise: true,
        category: null,
        skillKey: (childAtk.isDoubleFour || childAtk.isFourThree) ? 'doubleThreat' : 'priority',
        bestMove: childMove,
        childMove: childMove,
        scoreDiff: 0,
        childEval: MATE_SCORE - 3,
        bestEval: MATE_SCORE - 3,
        highlights: emptyHighlights()
      });
    }

    // ---------------------------------------------------------
    // Search-assisted tiers 7–9: JUMP_LAYOUT, ATTACK_DEFEND_COMBO, BETTER_GLOBAL_SPOT
    // ---------------------------------------------------------
    var aiBudget = Math.max(80, Math.floor(timeLimitMs * 0.55));
    var aiRes = AI.chooseMove(preBoard, playerColor, searchDepth >= 4 ? 4 : 3, {
      maxDepth: searchDepth,
      timeLimitMs: aiBudget,
      deterministic: true
    });

    var aiBestMove = aiRes && aiRes.row >= 0 && aiRes.col >= 0
      ? { row: aiRes.row, col: aiRes.col }
      : null;

    if (!aiBestMove || sameMove(aiBestMove, childMove)) {
      var selfPraise = evaluatePraise(preBoard, childMove, childAtk, childComb, playerColor, oppColor, oppWins, oppLiveFours, oppForcedDoubles);
      return makeResult({
        shouldCoach: false,
        shouldPraise: selfPraise.shouldPraise,
        category: null,
        skillKey: selfPraise.skillKey,
        bestMove: childMove,
        childMove: childMove,
        scoreDiff: 0,
        childEval: aiRes ? aiRes.score : childComb.totalScore,
        bestEval: aiRes ? aiRes.score : childComb.totalScore,
        highlights: emptyHighlights()
      });
    }

    var bestAtk = P.analyzePoint(preBoard, aiBestMove.row, aiBestMove.col, playerColor);
    var bestComb = P.analyzePointCombined(preBoard, aiBestMove.row, aiBestMove.col, playerColor);

    // Evaluate child move at matching remaining search horizon (1 + (searchDepth - 1) === searchDepth)
    var work = preBoard.clone();
    work.place(childMove.row, childMove.col, playerColor);
    var oppEvalDepth = Math.max(1, searchDepth - 1);
    var oppEvalLevel = oppEvalDepth >= 3 ? 4 : 3;
    var childBudget = Math.max(50, Math.min(180, Math.floor(timeLimitMs * 0.35)));
    var oppRes = AI.chooseMove(work, oppColor, oppEvalLevel, {
      maxDepth: oppEvalDepth,
      timeLimitMs: childBudget,
      deterministic: true
    });

    var bestEval = aiRes.score;
    var childEval = -oppRes.score;
    var searchGap = bestEval - childEval;
    var pointGap = untieredScore(bestComb) - childUntiered;
    var effectiveGap = searchGap > 0 ? Math.max(searchGap, pointGap) : 0;

    // Anti-nagging guard: never interrupt when search rates child's move equal or better
    if (searchGap > 0) {
      // Tier 7: JUMP_LAYOUT
      if (isJumpTeachingMove(bestAtk) && !isJumpTeachingMove(childAtk) && effectiveGap >= thresholds.jump) {
        return makeResult({
          shouldCoach: true,
          category: 'JUMP_LAYOUT',
          skillKey: 'jumpLayout',
          bestMove: aiBestMove,
          childMove: childMove,
          scoreDiff: effectiveGap,
          childEval: childEval,
          bestEval: bestEval,
          highlights: {
            dangerLines: [],
            jumpArcs: extractJumpArcs(bestAtk),
            forkBeams: [],
            focusSpot: [aiBestMove.row, aiBestMove.col]
          }
        });
      }

      // Tier 8: ATTACK_DEFEND_COMBO
      var comboMissing = !isCoachCombo(childComb) || (bestComb.isComboAttackDefend && !childComb.isComboAttackDefend);
      if (isCoachCombo(bestComb) && comboMissing && effectiveGap >= thresholds.combo) {
        return makeResult({
          shouldCoach: true,
          category: 'ATTACK_DEFEND_COMBO',
          skillKey: 'twoBirds',
          bestMove: aiBestMove,
          childMove: childMove,
          scoreDiff: effectiveGap,
          childEval: childEval,
          bestEval: bestEval,
          highlights: {
            dangerLines: [],
            jumpArcs: [],
            forkBeams: collectComboBeams(bestComb),
            focusSpot: [aiBestMove.row, aiBestMove.col]
          }
        });
      }

      // Tier 9: BETTER_GLOBAL_SPOT (must be backed directly by searchGap)
      var isGlobalShift =
        chebyshev(aiBestMove.row, aiBestMove.col, childMove.row, childMove.col) >= 3 ||
        isNearEdge(childMove.row, childMove.col, size);
      if (isGlobalShift && searchGap >= thresholds.global) {
        return makeResult({
          shouldCoach: true,
          category: 'BETTER_GLOBAL_SPOT',
          skillKey: 'globalVision',
          bestMove: aiBestMove,
          childMove: childMove,
          scoreDiff: searchGap,
          childEval: childEval,
          bestEval: bestEval,
          highlights: {
            dangerLines: [],
            jumpArcs: [],
            forkBeams: [],
            focusSpot: [aiBestMove.row, aiBestMove.col]
          }
        });
      }
    }

    var praise = evaluatePraise(preBoard, childMove, childAtk, childComb, playerColor, oppColor, oppWins, oppLiveFours, oppForcedDoubles);
    return makeResult({
      shouldCoach: false,
      shouldPraise: praise.shouldPraise,
      category: null,
      skillKey: praise.skillKey,
      bestMove: aiBestMove,
      childMove: childMove,
      scoreDiff: Math.max(0, searchGap),
      childEval: childEval,
      bestEval: bestEval,
      highlights: emptyHighlights()
    });
  }

  function classifyGoodTag(comb) {
    var atk = comb.attack;
    if (atk.hasFive) return 'WIN';
    if (atk.hasLiveFour || atk.isDoubleFour) return 'LIVE_FOUR';
    if (atk.isFourThree) return 'FOUR_THREE';
    if (atk.isDoubleThree) return 'DOUBLE_THREE';
    if (atk.hasJumpThree) return 'JUMP_THREE';
    if (comb.isComboAttackDefend || isCoachCombo(comb)) return 'ATTACK_DEFEND';
    if (atk.hasRushFour) return 'RUSH_FOUR';
    if (atk.hasLiveThree) return 'LIVE_THREE';
    if (atk.hasJumpPattern) return 'JUMP_TWO';
    if (atk.isDoubleTwo) return 'DOUBLE_TWO';
    return 'GOOD_SPOT';
  }

  function findLongestDirectionLine(board, row, col, color) {
    var info = P.analyzePoint(board, row, col, color);
    return bestDirectionLine(info) || [[row, col]];
  }

  function scanGlobalBoard(board, playerColor) {
    if (!board || (playerColor !== C.BLACK && playerColor !== C.WHITE)) {
      return { dangerPoints: [], goodPoints: [] };
    }

    var oppColor = opponent(playerColor);
    var oppWins = P.findImmediateWins(board, oppColor);
    var oppThreats = P.findThreats(board, oppColor);
    var cands = getCandidateCells(board, 2);

    var dangerMap = {};
    var severityRank = { critical: 3, high: 2, medium: 1 };

    function recordDanger(row, col, severity, line) {
      var key = row + ',' + col;
      var existing = dangerMap[key];
      if (!existing || severityRank[severity] > severityRank[existing.severity]) {
        dangerMap[key] = { row: row, col: col, severity: severity, line: line };
      }
    }

    for (var i = 0; i < oppWins.length; i++) {
      var w = oppWins[i];
      recordDanger(w.row, w.col, 'critical', findLongestDirectionLine(board, w.row, w.col, oppColor));
    }

    for (var j = 0; j < oppThreats.liveFours.length; j++) {
      var lf = oppThreats.liveFours[j];
      recordDanger(lf.row, lf.col, 'high', findLongestDirectionLine(board, lf.row, lf.col, oppColor));
    }

    for (var k = 0; k < oppThreats.doubleThreats.length; k++) {
      var dt = oppThreats.doubleThreats[k];
      var dtInfo = P.analyzePoint(board, dt.row, dt.col, oppColor);
      var sev = (dtInfo.isDoubleFour || dtInfo.isFourThree) ? 'high' : 'medium';
      recordDanger(dt.row, dt.col, sev, findLongestDirectionLine(board, dt.row, dt.col, oppColor));
    }

    if (Object.keys(dangerMap).length < 4) {
      var rushList = oppThreats.rushFours;
      for (var rf = 0; rf < rushList.length && rf < 3; rf++) {
        recordDanger(rushList[rf].row, rushList[rf].col, 'medium', findLongestDirectionLine(board, rushList[rf].row, rushList[rf].col, oppColor));
      }
    }

    var dangerPoints = [];
    for (var dKey in dangerMap) {
      if (Object.prototype.hasOwnProperty.call(dangerMap, dKey)) {
        dangerPoints.push(dangerMap[dKey]);
      }
    }
    dangerPoints.sort(function (a, b) {
      return severityRank[b.severity] - severityRank[a.severity];
    });
    if (dangerPoints.length > 8) {
      dangerPoints = dangerPoints.slice(0, 8);
    }

    var goodPoints = [];
    for (var g = 0; g < cands.length; g++) {
      var pt = cands[g];
      var comb = P.analyzePointCombined(board, pt.row, pt.col, playerColor);
      if (comb.totalScore <= 0 && board.moveCount > 0) {
        continue;
      }
      goodPoints.push({
        row: pt.row,
        col: pt.col,
        tag: classifyGoodTag(comb),
        score: comb.totalScore
      });
    }
    goodPoints.sort(function (a, b) { return b.score - a.score; });
    if (goodPoints.length > 6) {
      goodPoints = goodPoints.slice(0, 6);
    }

    return {
      dangerPoints: dangerPoints,
      goodPoints: goodPoints
    };
  }

  Wuziqi.CoachAnalyzer = {
    analyzeMove: analyzeMove,
    scanGlobalBoard: scanGlobalBoard
  };
})(globalThis);
