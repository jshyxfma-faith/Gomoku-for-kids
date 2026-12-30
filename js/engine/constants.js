'use strict';

(function (root) {
  var Wuziqi = root.Wuziqi = root.Wuziqi || {};

  var EMPTY = 0;
  var BLACK = 1;
  var WHITE = 2;

  function opponent(color) {
    if (color === BLACK) return WHITE;
    if (color === WHITE) return BLACK;
    return EMPTY;
  }

  var BOARD_SIZES = [15, 13];

  // 4 undirected axes: horizontal, vertical, main-diagonal, anti-diagonal
  var DIRS = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1]
  ];

  var PATTERNS = {
    FIVE: 'FIVE',
    LIVE_FOUR: 'LIVE_FOUR',
    RUSH_FOUR: 'RUSH_FOUR',
    LIVE_THREE: 'LIVE_THREE',
    JUMP_THREE: 'JUMP_THREE',
    SLEEP_THREE: 'SLEEP_THREE',
    LIVE_TWO: 'LIVE_TWO',
    JUMP_TWO: 'JUMP_TWO',
    SLEEP_TWO: 'SLEEP_TWO'
  };

  var SCORES = {
    FIVE: 1000000,
    LIVE_FOUR: 100000,
    DOUBLE_FOUR: 95000,
    FOUR_THREE: 90000,
    DOUBLE_THREE: 60000,
    RUSH_FOUR: 12000,
    LIVE_THREE: 10000,
    JUMP_THREE: 9200,
    DOUBLE_TWO: 1800,
    SLEEP_THREE: 1200,
    LIVE_TWO: 1000,
    JUMP_TWO: 850,
    SLEEP_TWO: 150
  };

  var AI_LEVELS = {
    1: {
      level: 1,
      id: 'bunny',
      name: '萌萌小兔',
      title: '启蒙萌新',
      desc: '刚开始学下棋的小兔子，最喜欢挨着棋子慢慢玩，经常忘记堵三连和四连，最适合刚入门练信心！',
      beginnerMode: 'novice',
      takeWinProb: 0.75,
      blockFourProb: 0.35,
      blockThreeProb: 0.15,
      blockJumpThreeProb: 0.08,
      takeLiveFourProb: 0.20,
      maxDepth: 1,
      timeLimitMs: 120,
      fileTimeLimitMs: 100,
      vcfDepth: 0,
      topK: 10,
      randomTopN: 8
    },
    2: {
      level: 2,
      id: 'bear',
      name: '迷糊小熊',
      title: '入门陪练',
      desc: '憨憨的小熊大多时候会堵四连，但经常看不出活三和跳活三，学会三连就能赢它啦！',
      beginnerMode: 'casual',
      takeWinProb: 1.0,
      blockFourProb: 0.80,
      blockThreeProb: 0.40,
      blockJumpThreeProb: 0.25,
      takeLiveFourProb: 0.55,
      maxDepth: 1,
      timeLimitMs: 180,
      fileTimeLimitMs: 150,
      vcfDepth: 0,
      topK: 10,
      randomTopN: 6
    },
    3: {
      level: 3,
      id: 'fox',
      name: '机灵小狐',
      title: '进阶棋友',
      desc: '反应灵敏的小狐狸，会稳健防活三和冲四，最适合练习一石二鸟与双杀！',
      maxDepth: 3,
      timeLimitMs: 450,
      fileTimeLimitMs: 350,
      vcfDepth: 0,
      topK: 14,
      randomTopN: 1
    },
    4: {
      level: 4,
      id: 'panda',
      name: '沉稳熊猫',
      title: '校园棋王',
      desc: '攻守兼备的熊猫棋手，会用跳活三和双活三，还会算短步连杀！',
      maxDepth: 4,
      timeLimitMs: 800,
      fileTimeLimitMs: 500,
      vcfDepth: 6,
      topK: 18,
      randomTopN: 1
    },
    5: {
      level: 5,
      id: 'owl',
      name: '大师猫头鹰',
      title: '高阶强敌',
      desc: '道馆里的真正高手，擅长跳步布局、双杀与深度连续冲四算杀！',
      maxDepth: 6,
      timeLimitMs: 1500,
      fileTimeLimitMs: 700,
      vcfDepth: 14,
      topK: 20,
      randomTopN: 1,
      preemptOppVcf: true
    }
  };

  var AI_LEVEL_IDS = [1, 2, 3, 4, 5];
  var MAX_AI_LEVEL = 5;

  var SKILLS = {
    globalVision: {
      key: 'globalVision',
      name: '全局鹰眼',
      emoji: '🦅',
      desc: '落子前先扫视全盘，及时发现远端危机与大场好点',
      badgeThresholds: [1, 3, 8]
    },
    jumpLayout: {
      key: 'jumpLayout',
      name: '神奇跳步',
      emoji: '🦘',
      desc: '懂得隔一格下在第四位，用跳活三和跳冲四巧妙搭桥',
      badgeThresholds: [1, 3, 8]
    },
    priority: {
      key: 'priority',
      name: '攻守顺序',
      emoji: '⚖️',
      desc: '分清连五、堵四连、抢活四、防活三的先后铁律',
      badgeThresholds: [1, 3, 8]
    },
    twoBirds: {
      key: 'twoBirds',
      name: '一石二鸟',
      emoji: '🎯',
      desc: '一子同时挡住对手威胁并延伸自己的进攻线',
      badgeThresholds: [1, 3, 8]
    },
    doubleThreat: {
      key: 'doubleThreat',
      name: '两头开花',
      emoji: '🌸',
      desc: '一子造出双活三、四三杀或双冲四，让对手防不胜防',
      badgeThresholds: [1, 3, 8]
    }
  };

  Wuziqi.Constants = {
    EMPTY: EMPTY,
    BLACK: BLACK,
    WHITE: WHITE,
    opponent: opponent,
    BOARD_SIZES: BOARD_SIZES,
    DIRS: DIRS,
    PATTERNS: PATTERNS,
    SCORES: SCORES,
    AI_LEVELS: AI_LEVELS,
    AI_LEVEL_IDS: AI_LEVEL_IDS,
    MAX_AI_LEVEL: MAX_AI_LEVEL,
    SKILLS: SKILLS
  };
})(globalThis);
