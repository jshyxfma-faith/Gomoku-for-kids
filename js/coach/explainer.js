'use strict';

(function (root) {
  var Wuziqi = root.Wuziqi = root.Wuziqi || {};
  var C = Wuziqi.Constants;
  var Board = Wuziqi.Board;

  var DEFAULT_SKILLS = {
    OPENING_CENTER: 'globalVision',
    MISSED_WIN: 'priority',
    MISSED_DEFENSE: 'globalVision',
    DOUBLE_THREAT: 'doubleThreat',
    JUMP_LAYOUT: 'jumpLayout',
    ATTACK_DEFEND_COMBO: 'twoBirds',
    BETTER_GLOBAL_SPOT: 'globalVision'
  };

  function getSkillMeta(skillKey) {
    var key = skillKey && C.SKILLS[skillKey] ? skillKey : 'globalVision';
    var info = C.SKILLS[key];
    return {
      skillKey: info.key,
      skillName: info.name,
      badgeEmoji: info.emoji
    };
  }

  function toLabel(move, boardSize) {
    if (!move || typeof move.row !== 'number' || typeof move.col !== 'number') {
      return '这里';
    }
    return Board.toCoordLabel(move.row, move.col, boardSize || 15);
  }

  function buildAdviceCopy(category, bestLabel) {
    switch (category) {
      case 'OPENING_CENTER':
        return {
          title: '开局去中间更热闹',
          body: '边角地方太小啦！试试下在 ' + bestLabel + '，向四周连线更容易赢哦！',
          speechText: '边角地方太小啦！开局试试下在中间附近的 ' + bestLabel + '，往四个方向连线都更容易赢哦！'
        };
      case 'MISSED_WIN':
        return {
          title: '哇，差点错过赢棋啦！',
          body: '先别管别处！快看 ' + bestLabel + '，走这里很快就能五子连珠赢下来啦！',
          speechText: '哇，差点错过赢棋啦！快看 ' + bestLabel + '，先走这里就能稳稳连成五颗赢下来！'
        };
      case 'MISSED_DEFENSE':
        return {
          title: '快看！那边有小危机',
          body: '先扫一眼全盘哦！对手在红线那边快连成啦，快去 ' + bestLabel + ' 挡住它！',
          speechText: '小心偷袭！先扫一眼全盘，对手在红线那边快连成啦，快去 ' + bestLabel + ' 挡住它！'
        };
      case 'DOUBLE_THREAT':
        return {
          title: '发现“两头开花”神招！',
          body: '下在 ' + bestLabel + ' 能同时连出两条好线，对手一次只能挡一边！',
          speechText: '发现两头开花神招！下在 ' + bestLabel + ' 能同时造出两条危险线，对手一次只能挡一边哦！'
        };
      case 'JUMP_LAYOUT':
        return {
          title: '隔一格，神奇跳一步！',
          body: '别只紧贴着连啦！跳到 ' + bestLabel + ' 隔格搭桥，悄悄连出更好阵型！',
          speechText: '试试神奇跳一步！不用死贴着下，跳一格下在 ' + bestLabel + '，悄悄搭好桥更好赢！'
        };
      case 'ATTACK_DEFEND_COMBO':
        return {
          title: '一石二鸟的好位置！',
          body: '这里能一石二鸟！下在 ' + bestLabel + ' 不光挡住对手，还能顺便连上自己的棋！',
          speechText: '这里能一石二鸟！下在 ' + bestLabel + ' 不光挡住了对手，还顺便连上了自己的棋！'
        };
      case 'BETTER_GLOBAL_SPOT':
      default:
        return {
          title: '中间有更棒的大场哦',
          body: '这步有点挤啦！看看宽阔的 ' + bestLabel + '，在这里能照应更多方向！',
          speechText: '这步稍微有点挤啦！看看更宽阔的 ' + bestLabel + '，在那里能照应更多方向哦！'
        };
    }
  }

  function formatAdvice(analysis, boardSize) {
    var data = analysis || {};
    var category = data.category || 'BETTER_GLOBAL_SPOT';
    var skillKey = data.skillKey || DEFAULT_SKILLS[category] || 'globalVision';
    var meta = getSkillMeta(skillKey);
    var bestLabel = toLabel(data.bestMove, boardSize);
    var copy = buildAdviceCopy(category, bestLabel);

    return {
      title: copy.title,
      body: copy.body,
      speechText: copy.speechText,
      skillKey: meta.skillKey,
      skillName: meta.skillName,
      badgeEmoji: meta.badgeEmoji,
      highlights: data.highlights || {
        dangerLines: [],
        jumpArcs: [],
        forkBeams: [],
        focusSpot: data.bestMove ? [data.bestMove.row, data.bestMove.col] : null
      }
    };
  }

  function formatPraise(analysis) {
    var data = analysis || {};
    var meta = getSkillMeta(data.skillKey || 'globalVision');

    var copy;
    switch (meta.skillKey) {
      case 'doubleThreat':
        copy = {
          title: '太厉害了！两头开花！',
          body: '这一子连出两条好线，对手不知道先挡哪边啦！'
        };
        break;
      case 'jumpLayout':
        copy = {
          title: '哇！会用神奇跳步啦！',
          body: '隔一格搭桥下得真妙，越来越像小高手啦！'
        };
        break;
      case 'twoBirds':
        copy = {
          title: '好棋！一石二鸟！',
          body: '一边挡住对手，一边连起自己，真聪明！'
        };
        break;
      case 'priority':
        copy = {
          title: '攻守顺序太棒啦！',
          body: '抓准最关键的一步，赢得干脆又漂亮！'
        };
        break;
      case 'globalVision':
      default:
        copy = {
          title: '全局鹰眼真准！',
          body: '一眼就发现了全盘的危机，稳稳守住啦！'
        };
        break;
    }

    return {
      title: copy.title,
      body: copy.body,
      skillKey: meta.skillKey,
      badgeEmoji: meta.badgeEmoji
    };
  }

  Wuziqi.CoachExplainer = {
    formatAdvice: formatAdvice,
    formatPraise: formatPraise
  };
})(globalThis);
