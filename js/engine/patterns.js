'use strict';

(function (root) {
  var Wuziqi = root.Wuziqi = root.Wuziqi || {};
  var C = Wuziqi.Constants;
  var EMPTY = C.EMPTY;
  var BLACK = C.BLACK;
  var WHITE = C.WHITE;
  var DIRS = C.DIRS;
  var PATTERNS = C.PATTERNS;
  var SCORES = C.SCORES;
  var opponent = C.opponent;

  var MAX_BOARD_SIZE = 15;
  var WIN_BUF = new Int8Array(9);
  var LINE_BUF = new Int8Array(MAX_BOARD_SIZE);
  var CAND_MARK = new Uint8Array(MAX_BOARD_SIZE * MAX_BOARD_SIZE);
  var MATCH_SCORES = new Int32Array(MAX_BOARD_SIZE);
  var MATCH_MASKS = new Int32Array(MAX_BOARD_SIZE);
  var SCRATCH_RES = {
    type: null,
    score: 0,
    isJump: false,
    spanStart: -1,
    spanEnd: -1
  };

  var CHAR_EMPTY = 0;
  var CHAR_SELF = 1;
  var CHAR_OPP = 2;

  function setResult(out, type, score, isJump, spanStart, spanEnd) {
    out.type = type;
    out.score = score;
    out.isJump = isJump;
    out.spanStart = spanStart;
    out.spanEnd = spanEnd;
    return out;
  }

  // Internal zero-allocation 9-cell classifier.
  // buf[0..8]: 0 = empty ('_'), 1 = self ('X'), 2 = opponent/wall ('O'), centered at index 4.
  function classifyWindow(buf, out) {
    if (buf[4] !== CHAR_SELF) {
      return setResult(out, null, 0, false, -1, -1);
    }

    // Contiguous run of self stones containing index 4
    var l = 4;
    while (l > 0 && buf[l - 1] === CHAR_SELF) l--;
    var r = 4;
    while (r < 8 && buf[r + 1] === CHAR_SELF) r++;
    var runLen = r - l + 1;

    // 1. FIVE (5+ consecutive under freestyle rules)
    if (runLen >= 5) {
      return setResult(out, PATTERNS.FIVE, SCORES.FIVE, false, l, r);
    }

    // 2a. Standard contiguous LIVE_FOUR (_XXXX_)
    if (runLen === 4 && l > 0 && buf[l - 1] === CHAR_EMPTY && r < 8 && buf[r + 1] === CHAR_EMPTY) {
      return setResult(out, PATTERNS.LIVE_FOUR, SCORES.LIVE_FOUR, false, l - 1, r + 1);
    }

    // Scan all five 5-cell windows (every window w=0..4 contains center index 4)
    var distinctGap1 = -1;
    var distinctGap2 = -1;
    var rushWinStart = -1;
    var rushIsJump = false;
    var minWinStart = 9;
    var maxWinEnd = -1;

    var sleep3Start = -1;
    var sleep3Jump = false;
    var sleep2Start = -1;
    var sleep2Jump = false;

    for (var w = 0; w <= 4; w++) {
      var xs = 0;
      var os = 0;
      var gapIdx = -1;
      var firstX = -1;
      var lastX = -1;
      var end = w + 4;

      for (var k = w; k <= end; k++) {
        var v = buf[k];
        if (v === CHAR_SELF) {
          xs++;
          if (firstX === -1) firstX = k;
          lastX = k;
        } else if (v === CHAR_OPP) {
          os = 1;
          break;
        } else {
          gapIdx = k;
        }
      }

      if (os !== 0) {
        continue;
      }

      if (xs === 4) {
        var isWinJump = (gapIdx !== w && gapIdx !== end);
        if (w < minWinStart) minWinStart = w;
        if (end > maxWinEnd) maxWinEnd = end;

        if (distinctGap1 === -1) {
          distinctGap1 = gapIdx;
          rushWinStart = w;
          rushIsJump = isWinJump;
        } else if (gapIdx !== distinctGap1) {
          if (distinctGap2 === -1) distinctGap2 = gapIdx;
        } else if (rushIsJump && !isWinJump) {
          // Prefer contiguous XXXX_ / _XXXX over split window sharing the same gap
          rushWinStart = w;
          rushIsJump = false;
        }
      } else if (xs === 3) {
        var isS3Jump = (lastX - firstX + 1) > 3;
        if (sleep3Start === -1 || (sleep3Jump && !isS3Jump)) {
          sleep3Start = w;
          sleep3Jump = isS3Jump;
        }
      } else if (xs === 2) {
        var isS2Jump = (lastX - firstX + 1) > 2;
        if (sleep2Start === -1 || (sleep2Jump && !isS2Jump)) {
          sleep2Start = w;
          sleep2Jump = isS2Jump;
        }
      }
    }

    // 2b. Single-axis double rush-four (e.g. X_XXX_X or XX_XX_XX) has LIVE_FOUR force
    if (distinctGap2 !== -1) {
      return setResult(out, PATTERNS.LIVE_FOUR, SCORES.LIVE_FOUR, true, minWinStart, maxWinEnd);
    }

    // 3. RUSH_FOUR (contiguous OXXXX_ / _XXXXO or split X_XXX / XX_XX / XXX_X)
    if (distinctGap1 !== -1) {
      return setResult(out, PATTERNS.RUSH_FOUR, SCORES.RUSH_FOUR, rushIsJump, rushWinStart, rushWinStart + 4);
    }

    // 4. LIVE_THREE: contiguous XXX inside 6-cell open pattern (__XXX_ or _XXX__)
    // Ensures it can actually expand into _XXXX_, excluding clamped O_XXX_O.
    if (runLen === 3) {
      var left1 = l >= 1 && buf[l - 1] === CHAR_EMPTY;
      var left2 = left1 && l >= 2 && buf[l - 2] === CHAR_EMPTY;
      var right1 = r <= 7 && buf[r + 1] === CHAR_EMPTY;
      var right2 = right1 && r <= 6 && buf[r + 2] === CHAR_EMPTY;
      if (left1 && right1 && (left2 || right2)) {
        return setResult(
          out,
          PATTERNS.LIVE_THREE,
          SCORES.LIVE_THREE,
          false,
          left2 ? l - 2 : l - 1,
          right2 ? r + 2 : r + 1
        );
      }
    }

    // 5. JUMP_THREE: 6-cell open pattern _X_XX_ or _XX_X_ (both outer ends MUST be empty)
    for (var s = 0; s <= 3; s++) {
      if (buf[s] === CHAR_EMPTY && buf[s + 5] === CHAR_EMPTY) {
        if (
          (buf[s + 1] === CHAR_SELF && buf[s + 2] === CHAR_EMPTY && buf[s + 3] === CHAR_SELF && buf[s + 4] === CHAR_SELF) ||
          (buf[s + 1] === CHAR_SELF && buf[s + 2] === CHAR_SELF && buf[s + 3] === CHAR_EMPTY && buf[s + 4] === CHAR_SELF)
        ) {
          return setResult(out, PATTERNS.JUMP_THREE, SCORES.JUMP_THREE, true, s, s + 5);
        }
      }
    }

    // 6. SLEEP_THREE
    if (sleep3Start !== -1) {
      return setResult(out, PATTERNS.SLEEP_THREE, SCORES.SLEEP_THREE, sleep3Jump, sleep3Start, sleep3Start + 4);
    }

    // 7. LIVE_TWO: contiguous XX capable of becoming LIVE_THREE (__XX__, _XX___, ___XX_)
    if (runLen === 2) {
      var l1 = l >= 1 && buf[l - 1] === CHAR_EMPTY;
      var l2 = l1 && l >= 2 && buf[l - 2] === CHAR_EMPTY;
      var l3 = l2 && l >= 3 && buf[l - 3] === CHAR_EMPTY;
      var r1 = r <= 7 && buf[r + 1] === CHAR_EMPTY;
      var r2 = r1 && r <= 6 && buf[r + 2] === CHAR_EMPTY;
      var r3 = r2 && r <= 5 && buf[r + 3] === CHAR_EMPTY;
      if (l2 && r2) {
        return setResult(out, PATTERNS.LIVE_TWO, SCORES.LIVE_TWO, false, l - 2, r + 2);
      }
      if (l1 && r3) {
        return setResult(out, PATTERNS.LIVE_TWO, SCORES.LIVE_TWO, false, l - 1, r + 3);
      }
      if (l3 && r1) {
        return setResult(out, PATTERNS.LIVE_TWO, SCORES.LIVE_TWO, false, l - 3, r + 1);
      }
    }

    // 8. JUMP_TWO: 6-cell open pattern (_X_X__, __X_X_, _X__X_)
    for (var s2 = 0; s2 <= 3; s2++) {
      if (buf[s2] === CHAR_EMPTY && buf[s2 + 5] === CHAR_EMPTY) {
        if (
          (buf[s2 + 1] === CHAR_SELF && buf[s2 + 2] === CHAR_EMPTY && buf[s2 + 3] === CHAR_SELF && buf[s2 + 4] === CHAR_EMPTY) ||
          (buf[s2 + 1] === CHAR_EMPTY && buf[s2 + 2] === CHAR_SELF && buf[s2 + 3] === CHAR_EMPTY && buf[s2 + 4] === CHAR_SELF) ||
          (buf[s2 + 1] === CHAR_SELF && buf[s2 + 2] === CHAR_EMPTY && buf[s2 + 3] === CHAR_EMPTY && buf[s2 + 4] === CHAR_SELF)
        ) {
          return setResult(out, PATTERNS.JUMP_TWO, SCORES.JUMP_TWO, true, s2, s2 + 5);
        }
      }
    }

    // 9. SLEEP_TWO
    if (sleep2Start !== -1) {
      return setResult(out, PATTERNS.SLEEP_TWO, SCORES.SLEEP_TWO, sleep2Jump, sleep2Start, sleep2Start + 4);
    }

    return setResult(out, null, 0, false, -1, -1);
  }

  function classifyLine(lineStr) {
    if (typeof lineStr !== 'string' || lineStr.length !== 9 || lineStr.charAt(4) !== 'X') {
      return { type: null, score: 0, isJump: false, matchedSpan: null };
    }

    for (var i = 0; i < 9; i++) {
      var ch = lineStr.charAt(i);
      if (ch === 'X') {
        WIN_BUF[i] = CHAR_SELF;
      } else if (ch === '_') {
        WIN_BUF[i] = CHAR_EMPTY;
      } else {
        WIN_BUF[i] = CHAR_OPP;
      }
    }

    classifyWindow(WIN_BUF, SCRATCH_RES);
    return {
      type: SCRATCH_RES.type,
      score: SCRATCH_RES.score,
      isJump: SCRATCH_RES.isJump,
      matchedSpan: SCRATCH_RES.type !== null ? [SCRATCH_RES.spanStart, SCRATCH_RES.spanEnd] : null
    };
  }

  function fillWindowFromBoard(cells, size, r, c, dr, dc, color, buf) {
    for (var offset = -4; offset <= 4; offset++) {
      var idx = offset + 4;
      if (offset === 0) {
        buf[idx] = CHAR_SELF;
        continue;
      }
      var nr = r + offset * dr;
      var nc = c + offset * dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) {
        buf[idx] = CHAR_OPP;
      } else {
        var cell = cells[nr * size + nc];
        if (cell === color) {
          buf[idx] = CHAR_SELF;
        } else if (cell === EMPTY) {
          buf[idx] = CHAR_EMPTY;
        } else {
          buf[idx] = CHAR_OPP;
        }
      }
    }
  }

  function createEmptyCounts() {
    return {
      FIVE: 0,
      LIVE_FOUR: 0,
      RUSH_FOUR: 0,
      LIVE_THREE: 0,
      JUMP_THREE: 0,
      SLEEP_THREE: 0,
      LIVE_TWO: 0,
      JUMP_TWO: 0,
      SLEEP_TWO: 0
    };
  }

  function emptyAnalysis() {
    var directions = [];
    for (var d = 0; d < 4; d++) {
      directions.push({
        dir: d,
        type: null,
        isJump: false,
        matchedSpan: null,
        stones: [],
        emptyGaps: []
      });
    }
    return {
      score: 0,
      counts: createEmptyCounts(),
      hasFive: false,
      hasLiveFour: false,
      hasRushFour: false,
      hasLiveThree: false,
      hasJumpThree: false,
      isDoubleFour: false,
      isFourThree: false,
      isDoubleThree: false,
      isDoubleTwo: false,
      hasJumpPattern: false,
      directions: directions
    };
  }

  function computeCompoundScore(sumScore, counts, hasFive, hasLiveFour, isDoubleFour, isFourThree, isDoubleThree, isDoubleTwo) {
    if (hasFive) {
      return Math.max(sumScore, SCORES.FIVE);
    }
    if (hasLiveFour) {
      return Math.max(sumScore, SCORES.LIVE_FOUR);
    }
    if (isDoubleFour) {
      var leftoverD4 = sumScore - counts.RUSH_FOUR * SCORES.RUSH_FOUR;
      return Math.min(SCORES.LIVE_FOUR - 1, SCORES.DOUBLE_FOUR + Math.max(0, leftoverD4));
    }
    if (isFourThree) {
      var leftover43 = sumScore - SCORES.RUSH_FOUR - (counts.LIVE_THREE >= 1 ? SCORES.LIVE_THREE : SCORES.JUMP_THREE);
      return Math.min(SCORES.DOUBLE_FOUR - 1, SCORES.FOUR_THREE + Math.max(0, leftover43));
    }
    if (isDoubleThree) {
      var threeSum = counts.LIVE_THREE * SCORES.LIVE_THREE + counts.JUMP_THREE * SCORES.JUMP_THREE;
      var leftoverD3 = sumScore - threeSum;
      return Math.min(SCORES.FOUR_THREE - 1, SCORES.DOUBLE_THREE + Math.max(0, leftoverD3));
    }
    if (isDoubleTwo) {
      return Math.max(sumScore, SCORES.DOUBLE_TWO);
    }
    return sumScore;
  }

  function analyzePoint(board, r, c, color) {
    if (!board.inBounds(r, c) || (color !== BLACK && color !== WHITE)) {
      return emptyAnalysis();
    }
    var size = board.size;
    var cells = board.cells;
    var current = cells[r * size + c];
    if (current !== EMPTY && current !== color) {
      return emptyAnalysis();
    }

    var counts = createEmptyCounts();
    var directions = [];
    var sumScore = 0;
    var hasJumpPattern = false;

    for (var d = 0; d < 4; d++) {
      var dr = DIRS[d][0];
      var dc = DIRS[d][1];
      fillWindowFromBoard(cells, size, r, c, dr, dc, color, WIN_BUF);
      classifyWindow(WIN_BUF, SCRATCH_RES);

      var type = SCRATCH_RES.type;
      var isJump = SCRATCH_RES.isJump;
      var span = null;
      var stones = [];
      var emptyGaps = [];

      if (type !== null) {
        counts[type]++;
        sumScore += SCRATCH_RES.score;
        if (isJump) {
          hasJumpPattern = true;
        }
        span = [SCRATCH_RES.spanStart, SCRATCH_RES.spanEnd];
        for (var i = SCRATCH_RES.spanStart; i <= SCRATCH_RES.spanEnd; i++) {
          var pr = r + (i - 4) * dr;
          var pc = c + (i - 4) * dc;
          if (WIN_BUF[i] === CHAR_SELF) {
            stones.push([pr, pc]);
          } else if (WIN_BUF[i] === CHAR_EMPTY) {
            emptyGaps.push([pr, pc]);
          }
        }
      }

      directions.push({
        dir: d,
        type: type,
        isJump: isJump,
        matchedSpan: span,
        stones: stones,
        emptyGaps: emptyGaps
      });
    }

    var fourCount = counts.LIVE_FOUR + counts.RUSH_FOUR;
    var threeCount = counts.LIVE_THREE + counts.JUMP_THREE;
    var twoCount = counts.LIVE_TWO + counts.JUMP_TWO;

    var hasFive = counts.FIVE >= 1;
    var hasLiveFour = counts.LIVE_FOUR >= 1;
    var hasRushFour = counts.RUSH_FOUR >= 1;
    var hasLiveThree = counts.LIVE_THREE >= 1;
    var hasJumpThree = counts.JUMP_THREE >= 1;
    var isDoubleFour = fourCount >= 2;
    var isFourThree = fourCount >= 1 && threeCount >= 1;
    var isDoubleThree = threeCount >= 2;
    var isDoubleTwo = twoCount >= 2;

    var score = computeCompoundScore(
      sumScore,
      counts,
      hasFive,
      hasLiveFour,
      isDoubleFour,
      isFourThree,
      isDoubleThree,
      isDoubleTwo
    );

    return {
      score: score,
      counts: counts,
      hasFive: hasFive,
      hasLiveFour: hasLiveFour,
      hasRushFour: hasRushFour,
      hasLiveThree: hasLiveThree,
      hasJumpThree: hasJumpThree,
      isDoubleFour: isDoubleFour,
      isFourThree: isFourThree,
      isDoubleThree: isDoubleThree,
      isDoubleTwo: isDoubleTwo,
      hasJumpPattern: hasJumpPattern,
      directions: directions
    };
  }

  var COMBINED_TIER_STEP = 10000000;

  function hasMajorThreat(info) {
    return info.hasFive || info.hasLiveFour || info.hasRushFour || info.hasLiveThree || info.hasJumpThree;
  }

  function hasForcedWin(info) {
    return info.hasLiveFour || info.isDoubleFour || info.isFourThree;
  }

  // Strictly separates tactical priority bands so compound attack+defense points
  // can never outrank a higher-urgency tier, while keeping smooth intra-tier tiebreaking:
  //   Tier 4: attack.hasFive
  //   Tier 3: defense.hasFive
  //   Tier 2: attack forced win (LIVE_FOUR / DOUBLE_FOUR / FOUR_THREE)
  //   Tier 1: defense forced win (LIVE_FOUR / DOUBLE_FOUR / FOUR_THREE)
  //   Tier 0: normal weighted sum
  // Max weighted sum across all 4 axes is 4*1e6 + round(0.9*4*1e6) = 7.6e6 < COMBINED_TIER_STEP (1e7).
  function analyzePointCombined(board, r, c, playerColor) {
    var oppColor = opponent(playerColor);
    var attack = analyzePoint(board, r, c, playerColor);
    var defense = analyzePoint(board, r, c, oppColor);
    var weightedSum = attack.score + Math.round(defense.score * 0.9);
    var tier = 0;

    if (attack.hasFive) {
      tier = 4;
    } else if (defense.hasFive) {
      tier = 3;
    } else if (hasForcedWin(attack)) {
      tier = 2;
    } else if (hasForcedWin(defense)) {
      tier = 1;
    }

    var totalScore = tier * COMBINED_TIER_STEP + weightedSum;
    var isComboAttackDefend = hasMajorThreat(attack) && hasMajorThreat(defense);

    return {
      attack: attack,
      defense: defense,
      totalScore: totalScore,
      isComboAttackDefend: isComboAttackDefend
    };
  }

  function scoreLineForColor(lineLen, colorCount) {
    if (colorCount < 2) {
      return 0;
    }

    var mCount = 0;

    for (var i = 0; i < lineLen; i++) {
      if (LINE_BUF[i] !== CHAR_SELF) {
        continue;
      }

      for (var off = -4; off <= 4; off++) {
        var pos = i + off;
        WIN_BUF[off + 4] = (pos >= 0 && pos < lineLen) ? LINE_BUF[pos] : CHAR_OPP;
      }

      classifyWindow(WIN_BUF, SCRATCH_RES);
      if (SCRATCH_RES.type === null) {
        continue;
      }

      var mask = 0;
      for (var k = SCRATCH_RES.spanStart; k <= SCRATCH_RES.spanEnd; k++) {
        if (WIN_BUF[k] === CHAR_SELF) {
          mask |= (1 << (i + k - 4));
        }
      }

      // Deduplicate identical (score, mask) entries
      var dup = false;
      for (var d = 0; d < mCount; d++) {
        if (MATCH_MASKS[d] === mask && MATCH_SCORES[d] === SCRATCH_RES.score) {
          dup = true;
          break;
        }
      }
      if (!dup) {
        MATCH_SCORES[mCount] = SCRATCH_RES.score;
        MATCH_MASKS[mCount] = mask;
        mCount++;
      }
    }

    if (mCount === 0) {
      return 0;
    }

    // Greedily accept highest-scoring non-overlapping stone patterns
    var total = 0;
    var usedMask = 0;
    while (true) {
      var bestIdx = -1;
      var bestScore = -1;
      for (var j = 0; j < mCount; j++) {
        if ((usedMask & MATCH_MASKS[j]) === 0 && MATCH_SCORES[j] > bestScore) {
          bestScore = MATCH_SCORES[j];
          bestIdx = j;
        }
      }
      if (bestIdx === -1) {
        break;
      }
      total += bestScore;
      usedMask |= MATCH_MASKS[bestIdx];
    }

    return total;
  }

  function evalLine(cells, size, r0, c0, dr, dc, len) {
    var blackCount = 0;
    var whiteCount = 0;

    for (var i = 0; i < len; i++) {
      var cell = cells[(r0 + i * dr) * size + (c0 + i * dc)];
      if (cell === BLACK) blackCount++;
      else if (cell === WHITE) whiteCount++;
    }

    var diff = 0;

    if (blackCount >= 2) {
      for (var b = 0; b < len; b++) {
        var bCell = cells[(r0 + b * dr) * size + (c0 + b * dc)];
        LINE_BUF[b] = bCell === BLACK ? CHAR_SELF : (bCell === EMPTY ? CHAR_EMPTY : CHAR_OPP);
      }
      diff += scoreLineForColor(len, blackCount);
    }

    if (whiteCount >= 2) {
      for (var w = 0; w < len; w++) {
        var wCell = cells[(r0 + w * dr) * size + (c0 + w * dc)];
        LINE_BUF[w] = wCell === WHITE ? CHAR_SELF : (wCell === EMPTY ? CHAR_EMPTY : CHAR_OPP);
      }
      diff -= scoreLineForColor(len, whiteCount);
    }

    return diff;
  }

  function evaluateBoard(board, perspectiveColor) {
    if (board.moveCount === 0) {
      return 0;
    }

    var size = board.size;
    var cells = board.cells;
    var diff = 0;

    // Rows
    for (var r = 0; r < size; r++) {
      diff += evalLine(cells, size, r, 0, 0, 1, size);
    }

    // Columns
    for (var c = 0; c < size; c++) {
      diff += evalLine(cells, size, 0, c, 1, 0, size);
    }

    // Main diagonals (dr = 1, dc = 1) with length >= 5
    for (var dcStart = 0; dcStart <= size - 5; dcStart++) {
      diff += evalLine(cells, size, 0, dcStart, 1, 1, size - dcStart);
    }
    for (var drStart = 1; drStart <= size - 5; drStart++) {
      diff += evalLine(cells, size, drStart, 0, 1, 1, size - drStart);
    }

    // Anti-diagonals (dr = 1, dc = -1) with length >= 5
    for (var acStart = 4; acStart < size; acStart++) {
      diff += evalLine(cells, size, 0, acStart, 1, -1, acStart + 1);
    }
    for (var arStart = 1; arStart <= size - 5; arStart++) {
      diff += evalLine(cells, size, arStart, size - 1, 1, -1, size - arStart);
    }

    // Subtle center proximity tiebreaker (0..7 pts per stone), strictly antisymmetric
    var center = (size - 1) >> 1;
    for (var pr = 0; pr < size; pr++) {
      var drAbs = pr > center ? pr - center : center - pr;
      var rowBase = pr * size;
      for (var pc = 0; pc < size; pc++) {
        var stone = cells[rowBase + pc];
        if (stone === EMPTY) continue;
        var dcAbs = pc > center ? pc - center : center - pc;
        var bonus = center - (drAbs > dcAbs ? drAbs : dcAbs);
        if (stone === BLACK) diff += bonus;
        else if (stone === WHITE) diff -= bonus;
      }
    }

    return perspectiveColor === BLACK ? diff : -diff;
  }

  function markCandidates(board, radius) {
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
            }
          }
        }
      }
    }
  }

  function isImmediateWinCell(cells, size, r, c, color) {
    for (var d = 0; d < 4; d++) {
      var dr = DIRS[d][0];
      var dc = DIRS[d][1];
      var count = 1;

      var nr = r - dr;
      var nc = c - dc;
      while (nr >= 0 && nr < size && nc >= 0 && nc < size && cells[nr * size + nc] === color) {
        count++;
        nr -= dr;
        nc -= dc;
      }

      nr = r + dr;
      nc = c + dc;
      while (nr >= 0 && nr < size && nc >= 0 && nc < size && cells[nr * size + nc] === color) {
        count++;
        nr += dr;
        nc += dc;
      }

      if (count >= 5) {
        return true;
      }
    }
    return false;
  }

  function findImmediateWins(board, color) {
    var wins = [];
    if (board.moveCount === 0 || (color !== BLACK && color !== WHITE)) {
      return wins;
    }

    var size = board.size;
    var cells = board.cells;
    markCandidates(board, 2);

    for (var r = 0; r < size; r++) {
      var rowBase = r * size;
      for (var c = 0; c < size; c++) {
        if (CAND_MARK[rowBase + c] && isImmediateWinCell(cells, size, r, c, color)) {
          wins.push({ row: r, col: c });
        }
      }
    }

    return wins;
  }

  function byScoreDesc(a, b) {
    return b.score - a.score;
  }

  // Note on threat semantics:
  // - fives: empty cells where `color` wins IMMEDIATELY by playing there (opponent must block!)
  // - liveFours: empty cells where playing creates LIVE_FOUR (e.g. from an existing LIVE_THREE or JUMP_THREE)
  // - rushFours / liveThrees / jumpThrees: empty cells creating that pattern on `color`'s move
  // - doubleThreats: empty cells creating DOUBLE_FOUR, FOUR_THREE, or DOUBLE_THREE
  function findThreats(board, color) {
    var result = {
      fives: [],
      liveFours: [],
      rushFours: [],
      liveThrees: [],
      jumpThrees: [],
      doubleThreats: []
    };

    if (board.moveCount === 0 || (color !== BLACK && color !== WHITE)) {
      return result;
    }

    var size = board.size;
    markCandidates(board, 2);

    for (var r = 0; r < size; r++) {
      var rowBase = r * size;
      for (var c = 0; c < size; c++) {
        if (!CAND_MARK[rowBase + c]) continue;
        var info = analyzePoint(board, r, c, color);
        if (info.score === 0) continue;

        var item = { row: r, col: c, score: info.score };
        if (info.hasFive) {
          result.fives.push(item);
          continue;
        }
        if (info.hasLiveFour) {
          result.liveFours.push(item);
        }
        if (info.hasRushFour) {
          result.rushFours.push(item);
        }
        if (info.hasLiveThree) {
          result.liveThrees.push(item);
        }
        if (info.hasJumpThree) {
          result.jumpThrees.push(item);
        }
        if (info.isDoubleFour || info.isFourThree || info.isDoubleThree) {
          result.doubleThreats.push(item);
        }
      }
    }

    if (result.fives.length > 1) result.fives.sort(byScoreDesc);
    if (result.liveFours.length > 1) result.liveFours.sort(byScoreDesc);
    if (result.rushFours.length > 1) result.rushFours.sort(byScoreDesc);
    if (result.liveThrees.length > 1) result.liveThrees.sort(byScoreDesc);
    if (result.jumpThrees.length > 1) result.jumpThrees.sort(byScoreDesc);
    if (result.doubleThreats.length > 1) result.doubleThreats.sort(byScoreDesc);

    return result;
  }

  Wuziqi.Patterns = {
    classifyLine: classifyLine,
    analyzePoint: analyzePoint,
    analyzePointCombined: analyzePointCombined,
    evaluateBoard: evaluateBoard,
    findImmediateWins: findImmediateWins,
    findThreats: findThreats
  };
})(globalThis);
