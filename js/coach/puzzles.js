'use strict';

(function (root) {
  var Wuziqi = root.Wuziqi = root.Wuziqi || {};
  var C = Wuziqi.Constants;
  var P = Wuziqi.Patterns;

  var BLACK = C.BLACK;
  var WHITE = C.WHITE;
  var DIRS = C.DIRS;
  var PAT = C.PATTERNS;

  function B(row, col) {
    return { row: row, col: col, color: BLACK };
  }

  function W(row, col) {
    return { row: row, col: col, color: WHITE };
  }

  function emptyHighlights() {
    return {
      dangerLines: [],
      jumpArcs: [],
      forkBeams: [],
      focusSpot: null
    };
  }

  function cloneLine(pts) {
    var out = new Array(pts.length);
    for (var i = 0; i < pts.length; i++) {
      out[i] = [pts[i][0], pts[i][1]];
    }
    return out;
  }

  function isJumpType(type) {
    return (
      type === PAT.LIVE_FOUR ||
      type === PAT.RUSH_FOUR ||
      type === PAT.JUMP_THREE ||
      type === PAT.JUMP_TWO
    );
  }

  function isMajorType(type) {
    return (
      type === PAT.FIVE ||
      type === PAT.LIVE_FOUR ||
      type === PAT.RUSH_FOUR ||
      type === PAT.LIVE_THREE ||
      type === PAT.JUMP_THREE
    );
  }

  function extractJumpArcs(analysis, includeJumpTwo) {
    var arcs = [];
    if (!analysis || !analysis.directions) {
      return arcs;
    }

    for (var d = 0; d < 4; d++) {
      var dir = analysis.directions[d];
      if (!dir.isJump || !isJumpType(dir.type)) {
        continue;
      }
      if (!includeJumpTwo && dir.type === PAT.JUMP_TWO) {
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

  function extractDangerLines(boardBefore, defenseAnalysis) {
    var lines = [];
    if (!defenseAnalysis || !defenseAnalysis.directions) {
      return lines;
    }

    for (var d = 0; d < 4; d++) {
      var dir = defenseAnalysis.directions[d];
      if (!isMajorType(dir.type) || !dir.stones || dir.stones.length === 0) {
        continue;
      }
      var existing = [];
      for (var i = 0; i < dir.stones.length; i++) {
        var pt = dir.stones[i];
        if (boardBefore.get(pt[0], pt[1]) === WHITE) {
          existing.push([pt[0], pt[1]]);
        }
      }
      if (existing.length > 0) {
        lines.push(existing);
      }
    }

    return lines;
  }

  function extractForkBeams(attackAnalysis, includeJumpTwo) {
    var beams = [];
    if (!attackAnalysis || !attackAnalysis.directions) {
      return beams;
    }

    for (var d = 0; d < 4; d++) {
      var dir = attackAnalysis.directions[d];
      if (!dir.type || !dir.stones || dir.stones.length === 0) {
        continue;
      }
      if (isMajorType(dir.type) || (includeJumpTwo && dir.type === PAT.JUMP_TWO)) {
        beams.push(cloneLine(dir.stones));
      }
    }

    return beams;
  }

  function buildSuccessHighlights(boardBefore, r, c, mode) {
    var hl = emptyHighlights();
    hl.focusSpot = [r, c];

    if (mode === 'defense') {
      var defInfo = P.analyzePoint(boardBefore, r, c, WHITE);
      hl.dangerLines = extractDangerLines(boardBefore, defInfo);
      return hl;
    }

    var atkInfo = P.analyzePoint(boardBefore, r, c, BLACK);

    if (mode === 'jump') {
      hl.jumpArcs = extractJumpArcs(atkInfo, true);
      hl.forkBeams = extractForkBeams(atkInfo, true);
      return hl;
    }

    if (mode === 'combo') {
      var comboDef = P.analyzePoint(boardBefore, r, c, WHITE);
      hl.dangerLines = extractDangerLines(boardBefore, comboDef);
      hl.forkBeams = extractForkBeams(atkInfo, false);
      hl.jumpArcs = extractJumpArcs(atkInfo, false);
      return hl;
    }

    if (mode === 'fork') {
      hl.forkBeams = extractForkBeams(atkInfo, false);
      hl.jumpArcs = extractJumpArcs(atkInfo, false);
      return hl;
    }

    // Default 'attack'
    hl.forkBeams = extractForkBeams(atkInfo, false);
    hl.jumpArcs = extractJumpArcs(atkInfo, false);
    return hl;
  }

  function isCoordInList(list, r, c) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].row === r && list[i].col === c) {
        return true;
      }
    }
    return false;
  }

  var CHAPTERS = [
    {
      key: 'globalVision',
      number: 1,
      title: '第一招·全局鹰眼',
      shortTitle: '全局鹰眼',
      emoji: '🦅',
      intro: '落子前先扫一眼全盘，别只盯着脚下那几颗子，揪出白棋藏在远处的偷袭！'
    },
    {
      key: 'jumpLayout',
      number: 2,
      title: '第二招·神奇跳一步',
      shortTitle: '神奇跳一步',
      emoji: '🦘',
      intro: '不一定要死贴着连哦！学会留一格跳着下，搭出更开阔、更厉害的好阵型！'
    },
    {
      key: 'priority',
      number: 3,
      title: '第三招·攻守排先后',
      shortTitle: '攻守排先后',
      emoji: '⚖️',
      intro: '牢记先后铁律：能直接连五先赢，没连五就先堵对手四连，抢先活四胜过傻堵活三！'
    },
    {
      key: 'twoBirds',
      number: 4,
      title: '第四招·一石二鸟',
      shortTitle: '一石二鸟',
      emoji: '🎯',
      intro: '同样是挡住白棋，挑那个既能防守又能连起自己的妙点，一步办成两件事！'
    },
    {
      key: 'doubleThreat',
      number: 5,
      title: '第五招·两头开花必胜术',
      shortTitle: '两头开花',
      emoji: '🌸',
      intro: '一颗子同时造出两条大威胁，让白棋一次只能挡一边，稳稳收获胜利！'
    }
  ];

  var LIST = [
    // =========================================================
    // Chapter 1: 全局鹰眼 (globalVision)
    // =========================================================
    {
      id: '1-1',
      chapterKey: 'globalVision',
      number: 1,
      title: '小心背后偷袭',
      size: 13,
      intro: '左上角黑棋看起来挺热闹，但别忘了先扫一眼全盘！右下角白棋正在悄悄偷袭哦。',
      stones: [
        // Harmless tempting top-left cluster
        B(2, 2), B(2, 3), B(3, 2), B(4, 3),
        W(2, 1), W(5, 4),
        // Bottom-right White RUSH_FOUR threatening (10, 6)
        W(10, 7), W(10, 8), W(10, 9), W(10, 10), B(10, 11)
      ],
      steps: [
        {
          expectedMoves: [[10, 6]],
          validator: function (board, r, c) {
            return isCoordInList(P.findImmediateWins(board, WHITE), r, c);
          },
          aiReply: null,
          hintRegion: { rMin: 8, rMax: 12, cMin: 4, cMax: 8 },
          highlightMode: 'defense',
          hintText: '快用鹰眼看看右下角！白棋已经悄悄排成四颗连珠啦，找找唯一能挡住它的地方。',
          successText: '鹰眼真准！一眼就抓住了白棋的偷袭，稳稳堵住它的四连，化险为夷！',
          wrongText: '先别急着顾左上角哦！再扫一眼全盘，看看哪边白棋马上就要连成五颗啦？'
        }
      ]
    },
    {
      id: '1-2',
      chapterKey: 'globalVision',
      number: 2,
      title: '揪出隐形活三',
      size: 13,
      intro: '中间那对黑棋挺诱人，可是左侧白棋隔一格摆出了“隐形跳活三”！找出最关键的拦截点吧。',
      stones: [
        // Tempting center pair for Black
        B(6, 7), B(6, 8), B(7, 8),
        W(5, 8), W(8, 8),
        // Sneaky vertical White JUMP_THREE on col 2: W(4,2) _(5,2) W(6,2) W(7,2)
        W(4, 2), W(6, 2), W(7, 2)
      ],
      steps: [
        {
          expectedMoves: [[5, 2]],
          validator: function (board, r, c) {
            return P.analyzePoint(board, r, c, WHITE).hasLiveFour === true;
          },
          aiReply: null,
          hintRegion: { rMin: 3, rMax: 7, cMin: 0, cMax: 4 },
          highlightMode: 'defense',
          hintText: '目光往左边移一移！竖排有一串隔着空位的白棋，堵住它中间那个空位最彻底。',
          successText: '太厉害了！堵在跳活三中间的空位，白棋连冲四的机会都没了，彻底化解危机！',
          wrongText: '中间的黑棋可以先放一放哦，快去左边找找白棋隔一格排出的隐形跳活三！',
          getWrongText: function (board, r, c) {
            if (c === 2 && (r === 3 || r === 8)) {
              return '很靠近啦！不过堵两头白棋还能往中间冲四，堵在它们中间的空位才能彻底断开它哦！';
            }
            return '中间的黑棋可以先放一放哦，快去左边找找白棋隔一格排出的隐形跳活三！';
          }
        }
      ]
    },
    {
      id: '1-3',
      chapterKey: 'globalVision',
      number: 3,
      title: '全盘大搜救',
      size: 13,
      intro: '棋盘上好多地方都有棋子干扰，请你开启鹰眼大搜救，找出白棋偷偷藏起来的斜线活三！',
      stones: [
        // Top-left skirmish
        B(2, 2), B(3, 3), W(2, 3), W(3, 2),
        // Top-right skirmish
        B(2, 8), B(2, 9), B(3, 9), W(2, 10), W(3, 8), W(4, 9),
        // Center-right skirmish
        B(6, 8), B(7, 9), W(6, 9), W(5, 8),
        // Hidden diagonal White LIVE_THREE in bottom-left: (8,2)-(9,3)-(10,4)
        W(8, 2), W(9, 3), W(10, 4)
      ],
      steps: [
        {
          expectedMoves: [[7, 1], [11, 5]],
          validator: function (board, r, c) {
            return P.analyzePoint(board, r, c, WHITE).hasLiveFour === true;
          },
          aiReply: null,
          hintRegion: { rMin: 7, rMax: 11, cMin: 0, cMax: 4 },
          highlightMode: 'defense',
          hintText: '别被右上角和中间分散注意力啦，往左下角的斜线上看看，白棋已经连成三颗咯！',
          successText: '搜救成功！这么多干扰都没骗到你，精准挡住了左下角隐藏的斜线活三！',
          wrongText: '那里暂时没有大危险哦，再斜着扫视一下左下角，揪出白棋的三连吧！'
        }
      ]
    },

    // =========================================================
    // Chapter 2: 神奇跳一步 (jumpLayout)
    // =========================================================
    {
      id: '2-1',
      chapterKey: 'jumpLayout',
      number: 1,
      title: '留一格下第四位',
      size: 13,
      intro: '黑棋横排有两颗子，左边已被白棋挡住。试试留一格往右跳到第四位，连起更开阔的跳活三！',
      stones: [
        B(6, 4), B(6, 5),
        W(6, 2), W(5, 2),
        // Distant Black stones aligned with (6, 7) via diagonal JUMP_TWO bridges
        B(4, 9), B(8, 9)
      ],
      steps: [
        {
          expectedMoves: [[6, 7]],
          validator: function (board, r, c) {
            return r === 6 && c === 7 && P.analyzePoint(board, r, c, BLACK).hasJumpThree === true;
          },
          aiReply: null,
          hintRegion: { rMin: 4, rMax: 8, cMin: 5, cMax: 9 },
          highlightMode: 'jump',
          hintText: '别往左边白棋身上撞，也别急着紧贴着下，试试隔开一个空位往右跳到第四位！',
          successText: '妙极了！留一格下第四位，既造出跳活三，又和上下两颗远方黑子搭起跳二桥，棋势大开！',
          wrongText: '试试“神奇跳一步”：从两颗黑棋往右隔开一格，落在第四个位置哦！',
          getWrongText: function (board, r, c) {
            if (r === 6 && c === 3) {
              return '哎呀，往左紧贴直接撞上白棋啦，只能成眠三！留一格往右跳到第四位试试！';
            }
            if (r === 6 && c === 6) {
              return '连活三也挺好，不过再往右跳一格下第四位，既成跳活三又能连起远处两座跳二桥，更开阔哦！';
            }
            return '试试“神奇跳一步”：从两颗黑棋往右隔开一格，落在第四个位置哦！';
          }
        }
      ]
    },
    {
      id: '2-2',
      chapterKey: 'jumpLayout',
      number: 2,
      title: '跳步连双线',
      size: 13,
      intro: '棋盘上横竖两条线差一点就能串起来啦！找到那个隔格搭桥的交叉点，一子连成两条活三！',
      stones: [
        // Horizontal JUMP_THREE partners (skipping (6,5) to connect (6,4) and (6,7))
        B(6, 4), B(6, 7),
        // Vertical LIVE_THREE partners
        B(4, 6), B(5, 6),
        // Harmless White stones
        W(3, 5), W(8, 8)
      ],
      steps: [
        {
          expectedMoves: [[6, 6]],
          validator: function (board, r, c) {
            return P.analyzePoint(board, r, c, BLACK).isDoubleThree === true;
          },
          aiReply: null,
          hintRegion: { rMin: 4, rMax: 8, cMin: 4, cMax: 8 },
          highlightMode: 'fork',
          hintText: '找找横竖两条线的交叉点！下在那里，横着能隔格搭成跳活三，竖着能连成连活三。',
          successText: '太聪明了！跨格一跳同时点亮横竖两条大线，一子造出双活三，白棋彻底傻眼啦！',
          wrongText: '这样只照顾到一条线哦！找找既能横着跳连、又能竖着接上的交叉点吧。'
        }
      ]
    },
    {
      id: '2-3',
      chapterKey: 'jumpLayout',
      number: 3,
      title: '秘密跳冲四',
      size: 13,
      intro: '这一关要连下两步赢棋！第一步千万别挤在左边，先隔一格跳冲四逼白棋堵错地方，再顺势活四绝杀！',
      stones: [
        // Horizontal jump-four setup: W(6,2) B(6,3) B(6,4) _(6,5) _(6,6) B(6,7) W(6,8)
        W(6, 2), B(6, 3), B(6, 4), B(6, 7), W(6, 8),
        // Vertical LIVE_THREE partner line through (6,6)
        B(4, 6), B(5, 6)
      ],
      steps: [
        {
          expectedMoves: [[6, 6]],
          validator: function (board, r, c) {
            var info = P.analyzePoint(board, r, c, BLACK);
            return info.isFourThree === true && info.hasRushFour === true && info.hasJumpPattern === true;
          },
          aiReply: [6, 5],
          hintRegion: { rMin: 4, rMax: 8, cMin: 4, cMax: 8 },
          highlightMode: 'fork',
          hintText: '横排空着两格呢！想想看，下哪一格能打出“跳冲四”，逼着白棋不得不堵在没用的地方？',
          successText: '神来之笔！这一手跳冲四逼着白棋只能堵中间，现在竖线已经悄悄变成活三啦，快给出最后一击！',
          wrongText: '这样白棋正好把你的竖线挡住啦！试试留一格跳到右边那个交叉点！',
          getWrongText: function (board, r, c) {
            if (r === 6 && c === 5) {
              return '哎呀，下这里冲四的话，白棋正好能堵住右边交叉点，顺便把你的竖线也挡死啦！跳到右边试试！';
            }
            return '这样白棋正好把你的竖线挡住啦！试试留一格跳到右边那个交叉点！';
          }
        },
        {
          expectedMoves: [[3, 6], [7, 6]],
          validator: function (board, r, c) {
            return P.analyzePoint(board, r, c, BLACK).hasLiveFour === true;
          },
          aiReply: null,
          hintRegion: { rMin: 3, rMax: 7, cMin: 4, cMax: 8 },
          highlightMode: 'attack',
          hintText: '白棋被牵着鼻子走啦！快把中间竖着的三颗黑子推成两头都空的“活四”吧！',
          successText: '漂亮绝杀！两头通畅的活四无人能挡，跳冲四配合活四太帅啦！',
          wrongText: '再瞄准竖排那三颗黑子，紧贴着它的上端或下端下子，直接做出必胜活四！'
        }
      ]
    },

    // =========================================================
    // Chapter 3: 攻守排先后 (priority)
    // =========================================================
    {
      id: '3-1',
      chapterKey: 'priority',
      number: 1,
      title: '先赢别傻堵',
      size: 13,
      intro: '下排白棋连成四颗吓唬你啦！不过先别慌着去堵，抬头看看上面黑棋自己的机会！',
      stones: [
        // White RUSH_FOUR at bottom (threatening (9,2))
        W(9, 3), W(9, 4), W(9, 5), W(9, 6), B(9, 7),
        // Black 4-in-a-row at top (both (3,3) and (3,8) win immediately!)
        B(3, 4), B(3, 5), B(3, 6), B(3, 7)
      ],
      steps: [
        {
          expectedMoves: [[3, 3], [3, 8]],
          validator: function (board, r, c) {
            return P.analyzePoint(board, r, c, BLACK).hasFive === true;
          },
          aiReply: null,
          hintRegion: { rMin: 1, rMax: 5, cMin: 2, cMax: 6 },
          highlightMode: 'attack',
          hintText: '记住第一铁律：轮到你下的时候，能直接五连赢就别去管白棋！快看上面那一排黑棋。',
          successText: '哈哈，先赢别傻堵！五子连珠立刻获胜，白棋的四连再吓人也来不及啦！',
          wrongText: '先别急着帮白棋灭火！快看看上方黑棋是不是已经连成四颗，一步就能直接赢啦？'
        }
      ]
    },
    {
      id: '3-2',
      chapterKey: 'priority',
      number: 2,
      title: '四连比三连急',
      size: 13,
      intro: '上面黑棋可以连出活三，但下面白棋已经竖排四连啦！攻守排先后，你该先走哪里？',
      stones: [
        // Black tempting LIVE_THREE setup
        B(5, 4), B(5, 5),
        // White urgent vertical RUSH_FOUR threatening (7,6)
        W(8, 6), W(9, 6), W(10, 6), W(11, 6), B(12, 6)
      ],
      steps: [
        {
          expectedMoves: [[7, 6]],
          validator: function (board, r, c) {
            return P.analyzePoint(board, r, c, WHITE).hasFive === true;
          },
          aiReply: null,
          hintRegion: { rMin: 5, rMax: 9, cMin: 4, cMax: 8 },
          highlightMode: 'defense',
          hintText: '四连比三连急得多！白棋竖着已经有四颗子了，再不堵它下一秒就赢啦！',
          successText: '判断满分！虽然黑棋也想做活三，但对手四连火烧眉毛，必须先堵四连保住阵地！',
          wrongText: '哎呀，要是先去做活三，白棋下一步就直接竖着连五赢走咯！快先去堵白棋的四连！'
        }
      ]
    },
    {
      id: '3-3',
      chapterKey: 'priority',
      number: 3,
      title: '抢先活四定乾坤',
      size: 13,
      intro: '下面白棋排出了活三，上面黑棋也有三颗连子！这时候是乖乖防守，还是抢先一步定乾坤？',
      stones: [
        // White LIVE_THREE below
        W(10, 4), W(10, 5), W(10, 6),
        // Black LIVE_THREE above (can make unstoppable LIVE_FOUR at (4,3) or (4,7))
        B(4, 4), B(4, 5), B(4, 6)
      ],
      steps: [
        {
          expectedMoves: [[4, 3], [4, 7]],
          validator: function (board, r, c) {
            return P.analyzePoint(board, r, c, BLACK).hasLiveFour === true;
          },
          aiReply: null,
          hintRegion: { rMin: 2, rMax: 6, cMin: 2, cMax: 6 },
          highlightMode: 'attack',
          hintText: '对手只有活三，没有四连！快把上方三颗黑棋延伸成“活四”，逼着白棋挡不住！',
          successText: '太霸气了！活四必胜压过对手活三，与其被动防守，不如抢先活四直接定乾坤！',
          wrongText: '不用怕白棋的活三哦！你有机会先一步连出两头通畅的必胜活四，快往上方黑棋两头看！'
        }
      ]
    },

    // =========================================================
    // Chapter 4: 一石二鸟 (twoBirds)
    // =========================================================
    {
      id: '4-1',
      chapterKey: 'twoBirds',
      number: 1,
      title: '一边挡一边连',
      size: 13,
      intro: '白棋横着摆出活三，左右两头都能挡住它。但有一头既能防白又能连自己，快找出来！',
      stones: [
        // White horizontal LIVE_THREE: (6,4)-(6,5)-(6,6)
        W(6, 4), W(6, 5), W(6, 6),
        // Black vertical pair poised above (6,7)
        B(4, 7), B(5, 7)
      ],
      steps: [
        {
          expectedMoves: [[6, 7]],
          validator: function (board, r, c) {
            var comb = P.analyzePointCombined(board, r, c, BLACK);
            return comb.defense.hasLiveFour === true &&
              (comb.attack.hasLiveThree === true || comb.attack.hasJumpThree === true);
          },
          aiReply: null,
          hintRegion: { rMin: 4, rMax: 8, cMin: 5, cMax: 9 },
          highlightMode: 'combo',
          hintText: '对比一下白棋的左边和右边！哪一边挡完以后，还能把上面的两颗黑棋顺便连成活三？',
          successText: '标准的一石二鸟！一子挡住白棋活三，同时竖着连出黑棋自己的活三，攻守兼备！',
          wrongText: '换另一头看看！防守的时候别光想着挡，顺便连起自己的黑棋才更划算哦。',
          getWrongText: function (board, r, c) {
            if (r === 6 && c === 3) {
              return '堵左边确实防住了白棋，不过它什么也没连上！看看右边，既能挡又能连成活三哦！';
            }
            return '换另一头看看！防守的时候别光想着挡，顺便连起自己的黑棋才更划算哦。';
          }
        }
      ]
    },
    {
      id: '4-2',
      chapterKey: 'twoBirds',
      number: 2,
      title: '十字路口妙手',
      size: 13,
      intro: '白棋横排暗藏跳活三，黑棋竖排也在悄悄蓄力。抢占那个十字路口妙点，一步办两件大事！',
      stones: [
        // White horizontal JUMP_THREE with gap at (7,5)
        W(7, 3), W(7, 4), W(7, 6),
        // Black vertical stones forming JUMP_THREE when playing (7,5)
        B(5, 5), B(8, 5)
      ],
      steps: [
        {
          expectedMoves: [[7, 5]],
          validator: function (board, r, c) {
            var comb = P.analyzePointCombined(board, r, c, BLACK);
            return comb.defense.hasLiveFour === true && comb.attack.hasJumpThree === true;
          },
          aiReply: null,
          hintRegion: { rMin: 5, rMax: 9, cMin: 3, cMax: 7 },
          highlightMode: 'combo',
          hintText: '盯紧横排白棋中间那个空位！下进去不仅能彻底打断白棋，还能顺手竖起黑棋的跳活三。',
          successText: '十字路口抢得太妙啦！彻底封死白棋跳活三，自己同时竖起跳活三反客为主！',
          wrongText: '还没找到真正的十字路口哦！想想哪一格能同时断掉白棋、又连起上下两颗黑棋？'
        }
      ]
    },
    {
      id: '4-3',
      chapterKey: 'twoBirds',
      number: 3,
      title: '防反大翻盘',
      size: 13,
      intro: '白棋已经冲四危急万分！这一关要连下两步完成大翻盘：先挡四连兼反击冲四，再一举活四胜利！',
      stones: [
        // White RUSH_FOUR capped on left by B(9,2), threatening (9,7)
        B(9, 2), W(9, 3), W(9, 4), W(9, 5), W(9, 6),
        // Black vertical cluster poised to counter RUSH_FOUR at (9,7) (capped by W(5,7))
        W(5, 7), B(6, 7), B(7, 7), B(8, 7),
        // Black anti-diagonal pair poised to form LIVE_THREE through (9,7)
        B(7, 9), B(8, 8)
      ],
      steps: [
        {
          expectedMoves: [[9, 7]],
          validator: function (board, r, c) {
            var comb = P.analyzePointCombined(board, r, c, BLACK);
            return comb.defense.hasFive === true && comb.attack.hasRushFour === true;
          },
          aiReply: [10, 7],
          hintRegion: { rMin: 7, rMax: 11, cMin: 5, cMax: 9 },
          highlightMode: 'combo',
          hintText: '白棋横着四连啦！挡在右边空位，不但救了自己，还能顺便打出黑棋竖着的冲四反击！',
          successText: '漂亮的防反妙手！挡住白棋冲四还反打一记冲四，逼白棋挡在下面，现在斜线藏着绝杀啦！',
          wrongText: '小心！白棋横排已经四连了，必须先挡住它右边的致命空位才能反击翻盘哦！'
        },
        {
          expectedMoves: [[6, 10], [10, 6]],
          validator: function (board, r, c) {
            return P.analyzePoint(board, r, c, BLACK).hasLiveFour === true;
          },
          aiReply: null,
          hintRegion: { rMin: 6, rMax: 10, cMin: 6, cMax: 10 },
          highlightMode: 'attack',
          hintText: '快看右上方到左下方那条斜线！已经有三颗黑子连在一起啦，把它推成必胜活四！',
          successText: '大翻盘成功！先防后反再斜线活四，这一套连招真像道馆小大师！',
          wrongText: '再仔细瞧瞧斜排那三颗黑子，紧贴着它的两端落子就能造出必胜活四哦！'
        }
      ]
    },

    // =========================================================
    // Chapter 5: 两头开花必胜术 (doubleThreat)
    // =========================================================
    {
      id: '5-1',
      chapterKey: 'doubleThreat',
      number: 1,
      title: '双活三两头赢',
      size: 13,
      intro: '两头开花第一步！先一子造出横竖“双活三”，看白棋挡住一边后，你再从另一边活四必胜！',
      stones: [
        // Horizontal pair
        B(6, 4), B(6, 5),
        // Vertical pair
        B(4, 6), B(5, 6),
        // Distant harmless White stones
        W(3, 3), W(9, 9)
      ],
      steps: [
        {
          expectedMoves: [[6, 6]],
          validator: function (board, r, c) {
            return P.analyzePoint(board, r, c, BLACK).isDoubleThree === true;
          },
          aiReply: [6, 7],
          hintRegion: { rMin: 4, rMax: 8, cMin: 4, cMax: 8 },
          highlightMode: 'fork',
          hintText: '找找横竖两对黑棋的交叉点！落在这里就能同时变出两条活三！',
          successText: '两头开花成功！白棋慌慌张张挡住了横排，可是竖排完全没人管啦，快冲向胜利吧！',
          wrongText: '这样只造出一条活三，白棋一下就挡住啦！试试横竖交汇的那个中心交叉点！'
        },
        {
          expectedMoves: [[3, 6], [7, 6]],
          validator: function (board, r, c) {
            return P.analyzePoint(board, r, c, BLACK).hasLiveFour === true;
          },
          aiReply: null,
          hintRegion: { rMin: 3, rMax: 7, cMin: 4, cMax: 8 },
          highlightMode: 'attack',
          hintText: '横排已经被白棋挡住一头啦，别再理它！把没被挡住的竖排活三推成活四吧！',
          successText: '赢啦！这就是双活三的威力——白棋一次只能挡一边，另一边轻松连出活四获胜！',
          wrongText: '横排已经被白棋堵住一头啦，快换到没人管的竖排那三颗黑子上做活四哦！'
        }
      ]
    },
    {
      id: '5-2',
      chapterKey: 'doubleThreat',
      number: 2,
      title: '四三杀神招',
      size: 13,
      intro: '比双活三更霸道的杀招来啦！一子同时打出“冲四”和“活三”，白棋就算猜对也逃不掉！',
      stones: [
        // Horizontal RUSH_FOUR setup capped on left by W(6,2)
        W(6, 2), B(6, 3), B(6, 4), B(6, 5),
        // Vertical LIVE_THREE setup
        B(4, 6), B(5, 6),
        // Distant harmless White stone
        W(10, 10)
      ],
      steps: [
        {
          expectedMoves: [[6, 6]],
          validator: function (board, r, c) {
            return P.analyzePoint(board, r, c, BLACK).isFourThree === true;
          },
          aiReply: null,
          hintRegion: { rMin: 4, rMax: 8, cMin: 4, cMax: 8 },
          highlightMode: 'fork',
          hintText: '看看横排三颗黑子和竖排两颗黑子会在哪里相遇？下那里就能同时冲四加活三！',
          successText: '四三杀神招登场！白棋必须先去挡你的冲四，下一步你竖排活四直接拿下胜利！',
          wrongText: '还差一点点！找找能让横排变成冲四、竖排变成活三的那个相遇交叉点哦。'
        }
      ]
    },
    {
      id: '5-3',
      chapterKey: 'doubleThreat',
      number: 3,
      title: '跳步四三终极考',
      size: 13,
      intro: '终极毕业考！把“神奇跳一步”和“两头开花”合体，一子跳出“跳冲四 + 跳活三”超级绝杀！',
      stones: [
        // Horizontal JUMP_FOUR setup: W(6,2) B(6,3) B(6,4) _(6,5) X(6,6) B(6,7) W(6,8)
        W(6, 2), B(6, 3), B(6, 4), B(6, 7), W(6, 8),
        // Vertical JUMP_THREE setup: _(3,6) B(4,6) _(5,6) X(6,6) B(7,6) _(8,6)
        B(4, 6), B(7, 6)
      ],
      steps: [
        {
          expectedMoves: [[6, 6]],
          validator: function (board, r, c) {
            var info = P.analyzePoint(board, r, c, BLACK);
            return (
              info.isFourThree === true &&
              info.hasRushFour === true &&
              info.hasJumpThree === true &&
              info.hasJumpPattern === true
            );
          },
          aiReply: null,
          hintRegion: { rMin: 4, rMax: 8, cMin: 4, cMax: 8 },
          highlightMode: 'fork',
          hintText: '两条线都隔着空位呢！找到最正中的交叉点跳进去，横着跳冲四、竖着跳活三！',
          successText: '恭喜通关终极考！跳冲四加跳活三的双重绝杀太耀眼啦，你已经是真正的小棋童高手！',
          wrongText: '再仔细看两条隔着空位的黑棋线！只有落进正中的交叉点，才能同时完成跳冲四和跳活三哦！'
        }
      ]
    }
  ];

  function getById(id) {
    if (typeof id !== 'string') {
      return null;
    }
    for (var i = 0; i < LIST.length; i++) {
      if (LIST[i].id === id) {
        return LIST[i];
      }
    }
    return null;
  }

  function validateStep(puzzle, stepIndex, boardBefore, r, c) {
    if (
      !puzzle ||
      !Array.isArray(puzzle.steps) ||
      typeof stepIndex !== 'number' ||
      stepIndex < 0 ||
      stepIndex >= puzzle.steps.length ||
      !boardBefore
    ) {
      return {
        correct: false,
        isFinalStep: false,
        aiReply: null,
        message: '咦，题目好像还没准备好，请重新打开这一关试试吧。',
        highlights: emptyHighlights()
      };
    }

    var step = puzzle.steps[stepIndex];
    if (!boardBefore.inBounds(r, c)) {
      return {
        correct: false,
        isFinalStep: false,
        aiReply: null,
        message: '点到棋盘外面啦，请落子在棋盘交叉点上哦！',
        highlights: emptyHighlights()
      };
    }

    if (!boardBefore.isEmpty(r, c)) {
      return {
        correct: false,
        isFinalStep: false,
        aiReply: null,
        message: '这里已经有棋子啦，换一个空着的交叉点试试吧！',
        highlights: emptyHighlights()
      };
    }

    var ok = false;
    if (typeof step.validator === 'function') {
      ok = !!step.validator(boardBefore, r, c);
    } else if (Array.isArray(step.expectedMoves)) {
      for (var i = 0; i < step.expectedMoves.length; i++) {
        if (step.expectedMoves[i][0] === r && step.expectedMoves[i][1] === c) {
          ok = true;
          break;
        }
      }
    }

    if (!ok) {
      var wrongMsg = typeof step.getWrongText === 'function'
        ? step.getWrongText(boardBefore, r, c)
        : step.wrongText;
      return {
        correct: false,
        isFinalStep: false,
        aiReply: null,
        message: wrongMsg,
        highlights: {
          dangerLines: [],
          jumpArcs: [],
          forkBeams: [],
          focusSpot: [r, c]
        }
      };
    }

    var isFinalStep = stepIndex === puzzle.steps.length - 1;
    var aiReply = null;
    if (!isFinalStep && Array.isArray(step.aiReply) && step.aiReply.length === 2) {
      aiReply = [step.aiReply[0], step.aiReply[1]];
    }

    return {
      correct: true,
      isFinalStep: isFinalStep,
      aiReply: aiReply,
      message: step.successText,
      highlights: buildSuccessHighlights(boardBefore, r, c, step.highlightMode)
    };
  }

  Wuziqi.Puzzles = {
    CHAPTERS: CHAPTERS,
    LIST: LIST,
    getById: getById,
    validateStep: validateStep
  };
})(globalThis);
