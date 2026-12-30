'use strict';

(function (root) {
  var Wuziqi = root.Wuziqi = root.Wuziqi || {};

  var C = Wuziqi.Constants;
  var Board = Wuziqi.Board;
  var Puzzles = Wuziqi.Puzzles;
  var EngineClient = Wuziqi.EngineClient;
  var Avatars = Wuziqi.Avatars;
  var AudioFX = Wuziqi.Audio;
  var Storage = Wuziqi.Storage;
  var BoardView = Wuziqi.BoardView;

  var BLACK = C.BLACK;
  var WHITE = C.WHITE;
  var opponent = C.opponent;

  var SKILL_KEYS = ['globalVision', 'jumpLayout', 'priority', 'twoBirds', 'doubleThreat'];
  var COACH_CATEGORY_CLASS = {
    MISSED_DEFENSE: 'coach-card--warning',
    JUMP_LAYOUT: 'coach-card--jump',
    DOUBLE_THREAT: 'coach-card--fork',
    ATTACK_DEFEND_COMBO: 'coach-card--fork',
    MISSED_WIN: 'coach-card--win',
    OPENING_CENTER: 'coach-card--jump',
    BETTER_GLOBAL_SPOT: 'coach-card--jump'
  };

  var dom = {};
  var boardView = null;
  var mounted = false;

  var praiseTimer = null;
  var telescopeTimer = null;
  var puzzleReplyTimer = null;
  var resetArmedTimer = null;
  var resetArmed = false;

  var state = {
    view: 'home', // 'home' | 'training-play' | 'training-puzzles' | 'parent-child' | 'vs-ai' | 'review'
    sessionGeneration: 0,
    prefs: {
      soundOn: true,
      voiceOn: false,
      showCoords: true,
      showMoveNumbers: false,
      confirmTapMode: 'auto',
      boardSize: 15,
      coachLevel: 'moderate'
    },
    progress: null,
    speechSupported: false,

    // Active live game state (training-play / parent-child / vs-ai)
    board: null,
    gameMode: 'training-play',
    boardSize: 15,
    playerColor: BLACK,
    trainingBotLevel: 1,
    aiBotLevel: 1,
    familyNames: { black: '小棋手', white: '爸爸妈妈' },
    familyToolsOpen: false,
    familyHeatmapOn: false,
    pcOverlaySeq: 0,

    busy: false,
    thinkingColor: null,
    gameOver: false,
    winner: null,
    winLine: null,
    isDraw: false,

    pendingCoach: null,
    pendingPcCoach: null,
    activeSpeechText: '',

    // Micro-puzzle state
    puzzleId: null,
    puzzleBoard: null,
    puzzleStepIndex: 0,
    puzzleHintStage: 0,
    puzzleUsedHint: false,
    puzzleSolvedThisRun: false,

    // Review Theater state
    reviewOrigin: null,
    reviewSideFilter: 'all',
    reviewData: null,
    reviewStep: 0,
    reviewAnalyzing: false
  };

  function byId(id) {
    return typeof document !== 'undefined' ? document.getElementById(id) : null;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function setHidden(el, hidden) {
    if (!el) return;
    el.hidden = !!hidden;
  }

  function setText(el, text) {
    if (!el) return;
    el.textContent = text;
  }

  function getSkillTierInfo(count) {
    var n = count || 0;
    if (n >= 8) return { tier: '金牌大师', stars: '★★★', earned: true };
    if (n >= 3) return { tier: '银牌巧手', stars: '★★☆', earned: true };
    if (n >= 1) return { tier: '铜牌新星', stars: '★☆☆', earned: true };
    return { tier: '待解锁', stars: '☆☆☆', earned: false };
  }

  function formatStars(stars) {
    var s = Math.max(0, Math.min(3, stars || 0));
    var out = '';
    for (var i = 0; i < 3; i++) {
      out += i < s ? '★' : '☆';
    }
    return out;
  }

  function getBotConfig(level) {
    return C.AI_LEVELS[level] || C.AI_LEVELS[1];
  }

  function getCurrentTurnColor() {
    var b = state.view === 'training-puzzles' ? state.puzzleBoard : state.board;
    if (!b) return BLACK;
    if (b.history.length === 0) return BLACK;
    return opponent(b.history[b.history.length - 1].color);
  }

  function getActiveBotLevel() {
    return state.gameMode === 'vs-ai' ? state.aiBotLevel : state.trainingBotLevel;
  }

  function isLiveBotMode() {
    return state.view === 'training-play' || state.view === 'vs-ai';
  }

  function clearTimers() {
    if (praiseTimer !== null) {
      clearTimeout(praiseTimer);
      praiseTimer = null;
    }
    if (telescopeTimer !== null) {
      clearTimeout(telescopeTimer);
      telescopeTimer = null;
    }
    if (puzzleReplyTimer !== null) {
      clearTimeout(puzzleReplyTimer);
      puzzleReplyTimer = null;
    }
  }

  function resetResetButton() {
    resetArmed = false;
    if (resetArmedTimer !== null) {
      clearTimeout(resetArmedTimer);
      resetArmedTimer = null;
    }
    if (dom.btnResetProgress) {
      dom.btnResetProgress.textContent = '清空全部进度';
    }
  }

  function invalidateSession() {
    state.sessionGeneration += 1;
    state.pcOverlaySeq += 1;
    clearTimers();
    if (EngineClient && typeof EngineClient.cancelPending === 'function') {
      EngineClient.cancelPending();
    }
    if (AudioFX && typeof AudioFX.stopSpeech === 'function') {
      AudioFX.stopSpeech();
    }
    state.busy = false;
    state.thinkingColor = null;
    state.pendingCoach = null;
    state.pendingPcCoach = null;
    state.activeSpeechText = '';
    if (boardView) {
      boardView.clearPendingMove();
      boardView.clearOverlays();
    }
    hideCoachCard();
    hidePraiseToast();
    hideConfirmBar();
    return state.sessionGeneration;
  }

  function syncPrefsFromState() {
    AudioFX.setSoundEnabled(state.prefs.soundOn);
    AudioFX.setVoiceEnabled(state.speechSupported && state.prefs.voiceOn);
    if (boardView) {
      boardView.setOptions({
        showCoords: state.prefs.showCoords,
        showMoveNumbers: state.prefs.showMoveNumbers
      });
      boardView.setConfirmMode(state.prefs.confirmTapMode);
    }
    updateTopbarControls();
    syncSettingsModalUI();
    syncFreqSegmented();
  }

  function updatePrefs(partial) {
    var saved = Storage.savePrefs(partial);
    state.prefs = saved.prefs;
    state.progress = {
      puzzles: saved.puzzles,
      skills: saved.skills,
      aiStats: saved.aiStats
    };
    if (partial.boardSize !== undefined) {
      state.boardSize = state.prefs.boardSize;
    }
    syncPrefsFromState();
  }

  function loadStorageSnapshot() {
    var saved = Storage.loadState();
    state.prefs = saved.prefs;
    state.boardSize = (saved.prefs.boardSize === 13 || saved.prefs.boardSize === 15) ? saved.prefs.boardSize : 15;
    state.progress = {
      puzzles: saved.puzzles || {},
      skills: saved.skills || {},
      aiStats: saved.aiStats || {}
    };
  }

  function refreshProgressUI() {
    var saved = Storage.loadState();
    state.progress = {
      puzzles: saved.puzzles || {},
      skills: saved.skills || {},
      aiStats: saved.aiStats || {}
    };
    renderHomeSkills();
    renderHomeBotPreview();
    renderHomePuzzleButton();
    renderAIBotGrid();
    if (state.view === 'training-puzzles') {
      renderPuzzleList();
      renderCurrentPuzzleMeta();
    }
    if (!dom.modalBadges.hidden) {
      renderBadgesModal();
    }
  }

  function getPuzzleSolvedStats() {
    var list = Puzzles.LIST || [];
    var solvedCount = 0;
    var totalStars = 0;
    var puzzleMap = (state.progress && state.progress.puzzles) || {};
    for (var i = 0; i < list.length; i++) {
      var rec = puzzleMap[list[i].id];
      if (rec && rec.solved) {
        solvedCount += 1;
        totalStars += rec.stars || 0;
      }
    }
    return { solvedCount: solvedCount, totalCount: list.length, totalStars: totalStars };
  }

  function updateTopbarControls() {
    if (dom.btnSound) {
      dom.btnSound.textContent = state.prefs.soundOn ? '🔊' : '🔇';
      dom.btnSound.classList.toggle('is-active', !!state.prefs.soundOn);
      dom.btnSound.setAttribute('aria-pressed', String(!!state.prefs.soundOn));
    }
    if (dom.btnVoice) {
      setHidden(dom.btnVoice, !state.speechSupported);
      dom.btnVoice.textContent = '🗣️';
      dom.btnVoice.classList.toggle('is-active', !!state.prefs.voiceOn);
      dom.btnVoice.setAttribute('aria-pressed', String(!!state.prefs.voiceOn));
    }
    var navGroup = 'home';
    if (state.view === 'training-play' || state.view === 'training-puzzles') {
      navGroup = 'training';
    } else if (state.view === 'parent-child') {
      navGroup = 'parent-child';
    } else if (state.view === 'vs-ai') {
      navGroup = 'vs-ai';
    } else if (state.view === 'review' && state.reviewOrigin) {
      navGroup = state.reviewOrigin.mode === 'training-play' ? 'training' : state.reviewOrigin.mode;
    }
    for (var i = 0; i < dom.modeTabs.length; i++) {
      var tab = dom.modeTabs[i];
      var isAct = tab.getAttribute('data-nav') === navGroup;
      tab.classList.toggle('is-active', isAct);
      tab.setAttribute('aria-selected', String(isAct));
    }
  }

  function renderHomeSkills() {
    if (!dom.homeSkillsStrip) return;
    var skills = (state.progress && state.progress.skills) || {};
    var html = [];
    for (var i = 0; i < SKILL_KEYS.length; i++) {
      var k = SKILL_KEYS[i];
      var meta = C.SKILLS[k];
      var cnt = skills[k] || 0;
      var tier = getSkillTierInfo(cnt);
      html.push(
        '<div class="skill-pill" title="' + escapeHtml(meta.desc) + '">' +
          '<span aria-hidden="true">' + meta.emoji + '</span>' +
          '<span>' + escapeHtml(meta.name) + '</span>' +
          '<span class="skill-pill-stars">' + tier.stars + '</span>' +
        '</div>'
      );
    }
    dom.homeSkillsStrip.innerHTML = html.join('');
  }

  function renderHomePuzzleButton() {
    if (!dom.btnEnterPuzzles) return;
    var stats = getPuzzleSolvedStats();
    dom.btnEnterPuzzles.textContent = '🧩 五招微闯关（' + stats.solvedCount + '/' + stats.totalCount + ' 关）';
  }

  function renderHomeBotPreview() {
    if (!dom.homeBotPreview) return;
    var aiStats = (state.progress && state.progress.aiStats) || {};
    var levelIds = C.AI_LEVEL_IDS || [1, 2, 3, 4, 5];
    var html = [];
    for (var i = 0; i < levelIds.length; i++) {
      var lvl = levelIds[i];
      var bot = getBotConfig(lvl);
      var st = aiStats[lvl] || { wins: 0, losses: 0, draws: 0 };
      html.push(
        '<div class="bot-chip">' +
          '<div class="bot-avatar">' + Avatars.getSVG(bot.id) + '</div>' +
          '<span>' + escapeHtml(bot.name) + '</span>' +
          '<span style="font-size:10px;color:var(--ink-muted);">' + st.wins + '胜' + st.losses + '负</span>' +
        '</div>'
      );
    }
    dom.homeBotPreview.innerHTML = html.join('');
  }

  function renderAIBotGrid() {
    if (!dom.aiBotGrid) return;
    var aiStats = (state.progress && state.progress.aiStats) || {};
    var levelIds = C.AI_LEVEL_IDS || [1, 2, 3, 4, 5];
    var html = [];
    for (var i = 0; i < levelIds.length; i++) {
      var lvl = levelIds[i];
      var bot = getBotConfig(lvl);
      var st = aiStats[lvl] || { wins: 0, losses: 0, draws: 0 };
      var active = lvl === state.aiBotLevel;
      var isBoss = lvl === (C.MAX_AI_LEVEL || 5);
      if (isBoss) {
        html.push(
          '<button type="button" class="puzzle-chip bot-boss-chip' + (active ? ' is-active' : '') + '" data-ai-level="' + lvl + '">' +
            '<div class="bot-avatar" style="width:36px;height:36px;flex-shrink:0;">' + Avatars.getSVG(bot.id) + '</div>' +
            '<div style="display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-width:0;">' +
              '<span>👑 Lv.' + lvl + ' ' + escapeHtml(bot.name) + '（' + escapeHtml(bot.title) + '）</span>' +
              '<span style="font-size:11px;font-weight:700;color:var(--ink-muted);">战绩：' + st.wins + '胜 ' + st.losses + '负 ' + st.draws + '和</span>' +
            '</div>' +
          '</button>'
        );
      } else {
        html.push(
          '<button type="button" class="puzzle-chip' + (active ? ' is-active' : '') + '" data-ai-level="' + lvl + '" style="min-height:84px;padding:8px 6px;gap:4px;">' +
            '<div class="bot-avatar" style="width:34px;height:34px;">' + Avatars.getSVG(bot.id) + '</div>' +
            '<span>Lv.' + lvl + ' ' + escapeHtml(bot.name) + '</span>' +
            '<span style="font-size:10px;font-weight:700;color:var(--ink-muted);">' + st.wins + '胜 ' + st.losses + '负 ' + st.draws + '和</span>' +
          '</button>'
        );
      }
    }
    dom.aiBotGrid.innerHTML = html.join('');
    var cur = getBotConfig(state.aiBotLevel);
    setText(dom.aiBotDesc, cur.name + ' · ' + cur.title + '：' + cur.desc);
  }

  function renderBadgesModal() {
    var puzzleStats = getPuzzleSolvedStats();
    var skills = (state.progress && state.progress.skills) || {};
    var totalHits = 0;
    var gridHtml = [];
    for (var i = 0; i < SKILL_KEYS.length; i++) {
      var k = SKILL_KEYS[i];
      var meta = C.SKILLS[k];
      var cnt = skills[k] || 0;
      totalHits += cnt;
      var tier = getSkillTierInfo(cnt);
      var nextGoal = cnt >= 8 ? '已达最高段位！' : ('再完成 ' + (cnt >= 3 ? (8 - cnt) : (cnt >= 1 ? (3 - cnt) : (1 - cnt))) + ' 次升级');
      gridHtml.push(
        '<div class="badge-item' + (tier.earned ? ' badge-item--earned' : '') + '">' +
          '<div class="badge-icon">' + meta.emoji + '</div>' +
          '<div class="badge-name">' + escapeHtml(meta.name) + '</div>' +
          '<div class="badge-tier">' + tier.stars + ' · ' + tier.tier + '</div>' +
          '<div class="badge-progress">累计 ' + cnt + ' 次 · ' + nextGoal + '</div>' +
        '</div>'
      );
    }
    if (dom.badgesSummaryRow) {
      dom.badgesSummaryRow.innerHTML =
        '<span class="stat-pill">🧩 通关 ' + puzzleStats.solvedCount + ' / ' + puzzleStats.totalCount + '</span>' +
        '<span class="stat-pill">⭐ 总星数 ' + puzzleStats.totalStars + ' / ' + (puzzleStats.totalCount * 3) + '</span>' +
        '<span class="stat-pill">✨ 累计好棋 ' + totalHits + ' 次</span>';
    }
    if (dom.badgesGrid) {
      dom.badgesGrid.innerHTML = gridHtml.join('');
    }
  }

  function hideConfirmBar() {
    setHidden(dom.touchConfirmBar, true);
  }

  function handlePreviewChange(preview) {
    if (!preview || state.view === 'review' || state.gameOver || state.busy) {
      hideConfirmBar();
      return;
    }
    setText(dom.btnConfirmMove, '✅ 确认落子 (' + preview.label + ')');
    setHidden(dom.touchConfirmBar, false);
  }

  function hidePraiseToast() {
    setHidden(dom.praiseToast, true);
  }

  function showPraiseToast(title, body, emoji) {
    if (praiseTimer !== null) {
      clearTimeout(praiseTimer);
    }
    setText(dom.praiseToastEmoji, emoji || '🌟');
    setText(dom.praiseToastTitle, title || '太棒啦！');
    setText(dom.praiseToastBody, body || '');
    setHidden(dom.praiseToast, false);
    var gen = state.sessionGeneration;
    praiseTimer = setTimeout(function () {
      if (gen === state.sessionGeneration) {
        hidePraiseToast();
      }
      praiseTimer = null;
    }, 3600);
  }

  function hideCoachCard() {
    setHidden(dom.coachCard, true);
    state.activeSpeechText = '';
    if (dom.coachCard) {
      dom.coachCard.className = 'coach-card';
    }
  }

  function showCoachCard(opts) {
    if (!dom.coachCard) return;
    dom.coachCard.className = 'coach-card' + (opts.toneClass ? ' ' + opts.toneClass : '');
    setText(dom.coachCardTitle, opts.title || '教练小提醒');
    if (opts.skillLabel) {
      setText(dom.coachCardSkill, opts.skillLabel);
      setHidden(dom.coachCardSkill, false);
    } else {
      setHidden(dom.coachCardSkill, true);
    }
    setText(dom.coachCardBody, opts.body || '');
    state.activeSpeechText = opts.speechText || opts.body || '';
    setHidden(dom.btnCoachSpeak, !(state.speechSupported && state.activeSpeechText));

    setHidden(dom.btnCoachAccept, !opts.showAcceptKeep);
    setHidden(dom.btnCoachKeep, !opts.showAcceptKeep);
    setHidden(dom.btnCoachPcApply, !opts.showPcApply);
    setHidden(dom.btnCoachClose, !opts.showClose);

    var anyAction = !!(opts.showAcceptKeep || opts.showPcApply || opts.showClose);
    setHidden(dom.coachCardActions, !anyAction);
    setHidden(dom.coachCard, false);
  }

  function syncSegmented(container, attrName, valueStr) {
    if (!container) return;
    var btns = container.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) {
      var active = btns[i].getAttribute(attrName) === valueStr;
      btns[i].classList.toggle('is-active', active);
      btns[i].setAttribute('aria-pressed', String(active));
    }
  }

  function syncFreqSegmented() {
    syncSegmented(dom.trainingFreqCtrl, 'data-freq', state.prefs.coachLevel);
    syncSegmented(dom.setCoachLevel, 'data-freq', state.prefs.coachLevel);
  }

  function syncSettingsModalUI() {
    if (dom.setShowCoords) dom.setShowCoords.checked = !!state.prefs.showCoords;
    if (dom.setShowNumbers) dom.setShowNumbers.checked = !!state.prefs.showMoveNumbers;
    if (dom.setSound) dom.setSound.checked = !!state.prefs.soundOn;
    if (dom.setVoice) dom.setVoice.checked = !!state.prefs.voiceOn;
    setHidden(dom.setVoiceRow, !state.speechSupported);
    syncSegmented(dom.setConfirmMode, 'data-confirm', state.prefs.confirmTapMode);
    syncFreqSegmented();
  }

  function syncPlayControlsUI() {
    if (dom.trainingBotSelect) {
      dom.trainingBotSelect.value = String(state.trainingBotLevel);
    }
    syncSegmented(dom.trainingColorCtrl, 'data-color', String(state.playerColor));
    syncSegmented(dom.trainingSizeCtrl, 'data-size', String(state.boardSize));
    syncSegmented(dom.familySizeCtrl, 'data-size', String(state.boardSize));
    syncSegmented(dom.aiColorCtrl, 'data-color', String(state.playerColor));
    syncSegmented(dom.aiSizeCtrl, 'data-size', String(state.boardSize));
    syncFreqSegmented();
    renderAIBotGrid();
    if (dom.toggleFamilyHeatmap) {
      dom.toggleFamilyHeatmap.checked = !!state.familyHeatmapOn;
    }
    if (dom.inputFamilyBlack && dom.inputFamilyBlack.value !== state.familyNames.black) {
      dom.inputFamilyBlack.value = state.familyNames.black;
    }
    if (dom.inputFamilyWhite && dom.inputFamilyWhite.value !== state.familyNames.white) {
      dom.inputFamilyWhite.value = state.familyNames.white;
    }
  }

  function getSideDisplayInfo(color) {
    if (state.view === 'parent-child' || (state.view === 'review' && state.reviewOrigin && state.reviewOrigin.mode === 'parent-child')) {
      var names = (state.view === 'review' && state.reviewOrigin && state.reviewOrigin.familyNames)
        ? state.reviewOrigin.familyNames
        : state.familyNames;
      return {
        name: color === BLACK ? (names.black || '小棋手') : (names.white || '爸爸妈妈'),
        role: color === BLACK ? '黑方 · 先手' : '白方 · 后手',
        avatarId: color === BLACK ? 'kid' : 'parent'
      };
    }

    var botLvl = (state.view === 'review' && state.reviewOrigin)
      ? state.reviewOrigin.aiLevel
      : getActiveBotLevel();
    var pColor = (state.view === 'review' && state.reviewOrigin)
      ? state.reviewOrigin.playerColor
      : state.playerColor;
    var bot = getBotConfig(botLvl);

    if (color === pColor) {
      return {
        name: '小棋手',
        role: (color === BLACK ? '黑方 · 先手' : '白方 · 后手') + '（我）',
        avatarId: 'kid'
      };
    }
    return {
      name: bot.name,
      role: (color === BLACK ? '黑方 · 先手' : '白方 · 后手') + ' · Lv.' + bot.level,
      avatarId: bot.id
    };
  }

  function updatePlayersAndStatusUI() {
    if (state.view === 'home') return;

    if (state.view === 'training-puzzles') {
      var pz = Puzzles.getById(state.puzzleId) || Puzzles.LIST[0];
      setText(dom.statusModeLabel, '🧩 五招微闯关 · ' + pz.size + '×' + pz.size);
      var statusText = state.puzzleSolvedThisRun
        ? '闯关成功！点「下一关」继续挑战'
        : ('第 ' + (state.puzzleStepIndex + 1) + ' / ' + pz.steps.length + ' 步 · 轮到黑棋');
      setText(dom.statusTurnBadge, statusText);
      return;
    }

    if (state.view === 'review' && state.reviewOrigin) {
      var origLabel = state.reviewOrigin.mode === 'training-play'
        ? '实战陪练'
        : (state.reviewOrigin.mode === 'parent-child' ? '亲子对战' : '人机对战');
      setText(dom.statusModeLabel, '🔍 复盘小剧场 · ' + origLabel);
      setText(dom.statusTurnBadge, '第 ' + state.reviewStep + ' / ' + state.reviewOrigin.moves.length + ' 手');
    } else {
      var modeTitle = state.view === 'training-play'
        ? '🎓 实战陪练'
        : (state.view === 'parent-child' ? '👨‍👩‍👧 亲子对战' : '🤖 人机对战');
      setText(dom.statusModeLabel, modeTitle + ' · ' + state.boardSize + '×' + state.boardSize);

      if (state.gameOver) {
        if (state.isDraw) {
          setText(dom.statusTurnBadge, '平局收官 · 共 ' + state.board.moveCount + ' 手');
        } else {
          var wInfo = getSideDisplayInfo(state.winner);
          setText(dom.statusTurnBadge, wInfo.name + ' 获胜！· 共 ' + state.board.moveCount + ' 手');
        }
      } else if (state.pendingCoach) {
        setText(dom.statusTurnBadge, '教练正在提醒这一步');
      } else if (state.thinkingColor) {
        setText(dom.statusTurnBadge, getSideDisplayInfo(state.thinkingColor).name + ' 思考中……');
      } else {
        var turn = getCurrentTurnColor();
        setText(dom.statusTurnBadge, (turn === BLACK ? '黑方回合' : '白方回合') + ' · 第 ' + (state.board.moveCount + 1) + ' 手');
      }
    }

    // Update Black & White player cards
    var blackInfo = getSideDisplayInfo(BLACK);
    var whiteInfo = getSideDisplayInfo(WHITE);
    dom.playerAvatarBlack.innerHTML = Avatars.getSVG(blackInfo.avatarId);
    dom.playerAvatarWhite.innerHTML = Avatars.getSVG(whiteInfo.avatarId);
    setText(dom.playerNameBlack, blackInfo.name);
    setText(dom.playerRoleBlack, blackInfo.role);
    setText(dom.playerNameWhite, whiteInfo.name);
    setText(dom.playerRoleWhite, whiteInfo.role);

    var activeColor = (state.view === 'review' || state.gameOver) ? null : getCurrentTurnColor();
    dom.playerCardBlack.classList.toggle('is-active', activeColor === BLACK);
    dom.playerCardWhite.classList.toggle('is-active', activeColor === WHITE);

    updateTurnIndicator(dom.turnIndBlack, BLACK, activeColor);
    updateTurnIndicator(dom.turnIndWhite, WHITE, activeColor);

    updateActionButtonsUI();
  }

  function updateTurnIndicator(el, color, activeColor) {
    if (!el) return;
    if (state.view === 'review' || state.gameOver || activeColor !== color) {
      el.classList.remove('is-thinking');
      setHidden(el, true);
      return;
    }
    if (state.thinkingColor === color) {
      el.classList.add('is-thinking');
      el.innerHTML = '思考中 <span class="thinking-dots"><span></span><span></span><span></span></span>';
    } else {
      el.classList.remove('is-thinking');
      el.textContent = '落子中';
    }
    setHidden(el, false);
  }

  function canUndoCurrentGame() {
    if (!state.board || state.board.moveCount === 0) return false;
    if (state.view === 'parent-child') return true;
    if (state.view === 'training-play' || state.view === 'vs-ai') {
      for (var i = 0; i < state.board.history.length; i++) {
        if (state.board.history[i].color === state.playerColor) return true;
      }
      return false;
    }
    return false;
  }

  function updateActionButtonsUI() {
    if (dom.btnUndo) {
      dom.btnUndo.disabled = !canUndoCurrentGame();
    }
    if (dom.btnTelescope) {
      setHidden(dom.btnTelescope, state.view !== 'training-play');
      dom.btnTelescope.disabled = !!(state.gameOver || state.busy || state.pendingCoach);
    }
    if (dom.btnOpenReview) {
      var showRev = state.view !== 'review' && state.view !== 'training-puzzles' &&
        (state.gameOver || (state.board && state.board.moveCount >= 4));
      setHidden(dom.btnOpenReview, !showRev);
      dom.btnOpenReview.disabled = !!(state.busy || state.pendingCoach);
    }
    if (dom.btnFamilyCoach) {
      dom.btnFamilyCoach.disabled = !(state.board && state.board.moveCount > 0) || state.busy;
    }
  }

  function updateVisibleViewPanels() {
    var isHome = state.view === 'home';
    setHidden(dom.viewHome, !isHome);
    setHidden(dom.viewPlay, isHome);

    if (isHome) {
      updateTopbarControls();
      return;
    }

    var isTraining = state.view === 'training-play' || state.view === 'training-puzzles';
    var isPuzzles = state.view === 'training-puzzles';
    var isReview = state.view === 'review';

    setHidden(dom.cardTrainingSwitch, !isTraining);
    if (isTraining) {
      dom.tabTrainingPlay.classList.toggle('is-active', !isPuzzles);
      dom.tabTrainingPlay.setAttribute('aria-selected', String(!isPuzzles));
      dom.tabTrainingPuzzles.classList.toggle('is-active', isPuzzles);
      dom.tabTrainingPuzzles.setAttribute('aria-selected', String(isPuzzles));
    }

    setHidden(dom.cardPlayers, isPuzzles);
    setHidden(dom.cardActions, isPuzzles || isReview);
    setHidden(dom.cardTrainingControls, state.view !== 'training-play');
    setHidden(dom.cardPuzzleCurrent, !isPuzzles);
    setHidden(dom.cardPuzzleList, !isPuzzles);
    setHidden(dom.cardFamilyControls, state.view !== 'parent-child');
    setHidden(dom.cardAiControls, state.view !== 'vs-ai');
    setHidden(dom.cardReview, !isReview);

    if (!state.gameOver || isPuzzles || isReview) {
      setHidden(dom.inlineResultBanner, true);
    }

    if (dom.boardCanvas) {
      dom.boardCanvas.classList.toggle('is-readonly', isReview || state.gameOver);
    }

    syncPlayControlsUI();
    updateTopbarControls();
    updatePlayersAndStatusUI();

    if (boardView) {
      boardView.resize();
    }
  }

  function goHome() {
    invalidateSession();
    closeAllModals();
    state.view = 'home';
    refreshProgressUI();
    updateVisibleViewPanels();
  }

  function startMatch(mode, opts) {
    var options = opts || {};
    invalidateSession();
    closeAllModals();

    state.gameMode = mode;
    state.view = mode;
    if (options.size === 13 || options.size === 15) {
      state.boardSize = options.size;
    }
    if (options.playerColor === BLACK || options.playerColor === WHITE) {
      state.playerColor = options.playerColor;
    }
    if (typeof options.botLevel === 'number') {
      if (mode === 'vs-ai') state.aiBotLevel = options.botLevel;
      if (mode === 'training-play') state.trainingBotLevel = options.botLevel;
    }

    state.board = options.initialBoard ? options.initialBoard.clone() : new Board(state.boardSize);
    state.gameOver = false;
    state.winner = null;
    state.winLine = null;
    state.isDraw = false;
    setHidden(dom.inlineResultBanner, true);

    boardView.setBoard(state.board);
    boardView.setCurrentColor(getCurrentTurnColor());
    boardView.setInteractive(true);

    updateVisibleViewPanels();

    if (mode === 'parent-child') {
      if (state.familyHeatmapOn) {
        refreshFamilyHeatmap();
      }
      return;
    }

    // If it's AI's turn (e.g., player chose White, or branched on AI's turn)
    if (getCurrentTurnColor() !== state.playerColor) {
      triggerAIMove();
    }
  }

  function handleBoardCommit(r, c) {
    if (state.view === 'home' || state.view === 'review' || state.busy || state.gameOver) {
      return;
    }
    if (state.view === 'training-puzzles') {
      handlePuzzleMove(r, c);
      return;
    }
    if (state.pendingCoach) {
      return;
    }

    var turnColor = getCurrentTurnColor();
    if (isLiveBotMode() && turnColor !== state.playerColor) {
      return;
    }

    if (!state.board || !state.board.isEmpty(r, c)) {
      return;
    }

    if (state.view === 'parent-child') {
      handleParentChildMove(r, c, turnColor);
      return;
    }

    if (state.view === 'vs-ai') {
      handleVsAIMove(r, c, turnColor);
      return;
    }

    if (state.view === 'training-play') {
      handleTrainingMove(r, c, turnColor);
    }
  }

  function handleParentChildMove(r, c, color) {
    invalidateSession();
    var res = state.board.place(r, c, color);
    if (!res.ok) return;

    boardView.setBoard(state.board);
    boardView.setCurrentColor(getCurrentTurnColor());
    boardView.animateStone(r, c);
    AudioFX.playStone();
    updatePlayersAndStatusUI();

    if (res.win) {
      finishGame(color, res.winLine, false);
      return;
    }
    if (res.draw) {
      finishGame(null, null, true);
      return;
    }

    if (state.familyHeatmapOn) {
      refreshFamilyHeatmap();
    }
  }

  function handleVsAIMove(r, c, color) {
    if (!state.board || !state.board.isEmpty(r, c)) return;
    invalidateSession();
    var res = state.board.place(r, c, color);
    if (!res.ok) return;

    boardView.setBoard(state.board);
    boardView.setCurrentColor(getCurrentTurnColor());
    boardView.animateStone(r, c);
    AudioFX.playStone();
    updatePlayersAndStatusUI();

    if (res.win) {
      finishGame(color, res.winLine, false);
      return;
    }
    if (res.draw) {
      finishGame(null, null, true);
      return;
    }

    triggerAIMove();
  }

  function handleTrainingMove(r, c, color) {
    if (!state.board || !state.board.isEmpty(r, c)) return;
    var preBoardSerialized = state.board.serialize();
    invalidateSession();

    var res = state.board.place(r, c, color);
    if (!res.ok) return;

    boardView.setBoard(state.board);
    boardView.setCurrentColor(getCurrentTurnColor());
    boardView.animateStone(r, c);
    AudioFX.playStone();
    updatePlayersAndStatusUI();

    if (res.win) {
      finishGame(color, res.winLine, false);
      return;
    }
    if (res.draw) {
      finishGame(null, null, true);
      return;
    }

    var gen = state.sessionGeneration;
    state.busy = true;
    boardView.setInteractive(false);

    EngineClient.analyzeCoachMove(preBoardSerialized, { row: r, col: c }, color, {
      sensitivity: state.prefs.coachLevel
    }).then(function (result) {
      if (gen !== state.sessionGeneration || !result) return;

      var analysis = result.analysis;
      var advice = result.advice;
      var praise = result.praise;
      var bestMove = analysis && analysis.bestMove;
      var differsFromChild = bestMove && (bestMove.row !== r || bestMove.col !== c);

      if (analysis && analysis.shouldCoach && advice && differsFromChild) {
        var hl = advice.highlights || analysis.highlights || {};
        boardView.setOverlays({
          coachCompare: {
            childMove: { row: r, col: c },
            bestMove: bestMove
          },
          dangerLines: hl.dangerLines || [],
          jumpArcs: hl.jumpArcs || [],
          forkBeams: hl.forkBeams || [],
          focusSpot: hl.focusSpot || null
        });

        state.pendingCoach = {
          childMove: { row: r, col: c },
          bestMove: bestMove,
          skillKey: analysis.skillKey || 'globalVision',
          category: analysis.category
        };

        var skillLabel = (advice.badgeEmoji ? advice.badgeEmoji + ' ' : '') + (advice.skillName || '');
        var toneClass = COACH_CATEGORY_CLASS[analysis.category] || 'coach-card--jump';

        showCoachCard({
          title: advice.title,
          body: advice.body,
          speechText: advice.speechText,
          skillLabel: skillLabel,
          toneClass: toneClass,
          showAcceptKeep: true,
          showPcApply: false,
          showClose: false
        });

        if (analysis.category === 'MISSED_DEFENSE') {
          AudioFX.playWarning();
        } else {
          AudioFX.playHint();
        }
        if (state.prefs.voiceOn && advice.speechText) {
          AudioFX.speak(advice.speechText);
        }
        updatePlayersAndStatusUI();
        return;
      }

      if (analysis && analysis.shouldPraise && praise) {
        AudioFX.playPraise();
        Storage.incrementSkill(analysis.skillKey || 'globalVision');
        refreshProgressUI();
        showPraiseToast(praise.title, praise.body, praise.badgeEmoji);
      }

      state.busy = false;
      triggerAIMove();
    }).catch(function () {
      if (gen !== state.sessionGeneration) return;
      state.busy = false;
      triggerAIMove();
    });
  }

  function acceptCoachBetterMove() {
    var pc = state.pendingCoach;
    if (!pc || !state.board) return;

    invalidateSession();
    var undone = state.board.undo();
    if (!undone) return;

    var pr = state.board.place(pc.bestMove.row, pc.bestMove.col, state.playerColor);
    if (!pr.ok) {
      // Defensive restore
      state.board.place(undone.row, undone.col, undone.color);
      boardView.setBoard(state.board);
      boardView.setInteractive(true);
      updatePlayersAndStatusUI();
      return;
    }

    boardView.setBoard(state.board);
    boardView.setCurrentColor(getCurrentTurnColor());
    boardView.animateStone(pc.bestMove.row, pc.bestMove.col);
    AudioFX.playStone();
    AudioFX.playPraise();

    Storage.incrementSkill(pc.skillKey || 'globalVision');
    refreshProgressUI();
    showPraiseToast('太棒了！', '采纳了更好落点，这一招掌握得更牢啦！', '✨');
    updatePlayersAndStatusUI();

    if (pr.win) {
      finishGame(state.playerColor, pr.winLine, false);
      return;
    }
    if (pr.draw) {
      finishGame(null, null, true);
      return;
    }

    triggerAIMove();
  }

  function keepMyMove() {
    if (!state.pendingCoach) return;
    state.pendingCoach = null;
    AudioFX.stopSpeech();
    hideCoachCard();
    boardView.clearOverlays();
    state.busy = false;
    updatePlayersAndStatusUI();
    triggerAIMove();
  }

  function triggerAIMove() {
    if (state.gameOver || !state.board) return;
    var aiColor = opponent(state.playerColor);
    var gen = state.sessionGeneration;
    var level = getActiveBotLevel();

    state.busy = true;
    state.thinkingColor = aiColor;
    boardView.setInteractive(false);
    updatePlayersAndStatusUI();

    EngineClient.computeAIMove(state.board.serialize(), aiColor, level).then(function (move) {
      if (gen !== state.sessionGeneration || !move) return;

      state.thinkingColor = null;
      state.busy = false;

      if (!state.board.isEmpty(move.row, move.col)) {
        boardView.setInteractive(true);
        updatePlayersAndStatusUI();
        return;
      }

      var res = state.board.place(move.row, move.col, aiColor);
      boardView.setBoard(state.board);
      boardView.setCurrentColor(getCurrentTurnColor());
      boardView.animateStone(move.row, move.col);
      AudioFX.playStone();

      if (res.win) {
        finishGame(aiColor, res.winLine, false);
        return;
      }
      if (res.draw) {
        finishGame(null, null, true);
        return;
      }

      boardView.setInteractive(true);
      updatePlayersAndStatusUI();
    }).catch(function () {
      if (gen !== state.sessionGeneration) return;
      state.thinkingColor = null;
      state.busy = false;
      boardView.setInteractive(true);
      updatePlayersAndStatusUI();
    });
  }

  function finishGame(winnerColor, winLine, isDraw) {
    invalidateSession();
    state.gameOver = true;
    state.winner = isDraw ? null : winnerColor;
    state.winLine = winLine || null;
    state.isDraw = !!isDraw;
    state.busy = false;
    state.thinkingColor = null;
    state.pendingCoach = null;

    boardView.setInteractive(false);
    boardView.setOverlays(winLine ? { winLine: winLine } : {});

    var title = '对局结束';
    var headline = '';
    var desc = '';
    var avatarId = 'coach';

    if (state.view === 'vs-ai' || state.view === 'training-play') {
      var bot = getBotConfig(getActiveBotLevel());
      var outcome;
      if (isDraw) {
        outcome = 'draw';
        headline = '势均力敌，握手言和！';
        desc = '你和 ' + bot.name + ' 下成平局，真是一场精彩的较量！';
        avatarId = 'coach';
        AudioFX.playHint();
      } else if (winnerColor === state.playerColor) {
        outcome = 'win';
        headline = '恭喜你战胜 ' + bot.name + '！';
        desc = '太厉害啦！打开「复盘小剧场」看看哪几招最精彩吧！';
        avatarId = 'kid';
        AudioFX.playWin();
      } else {
        outcome = 'loss';
        headline = '差一点点，下次一定赢！';
        desc = bot.name + ' 这次险胜啦，打开「复盘小剧场」找出关键一步再挑战！';
        avatarId = bot.id;
        AudioFX.playLose();
      }
      if (state.view === 'vs-ai') {
        Storage.recordAIResult(state.aiBotLevel, outcome);
        refreshProgressUI();
      }
    } else {
      // Parent-child
      if (isDraw) {
        headline = '平局啦！大家都很棒！';
        desc = '棋盘都下满啦，真是难分高下！';
        avatarId = 'coach';
        AudioFX.playHint();
      } else {
        var winName = getSideDisplayInfo(winnerColor).name;
        headline = winName + ' 连成五子获胜！';
        desc = '击个掌庆祝一下！还可以点「复盘小剧场」一起回看关键转折手！';
        avatarId = winnerColor === BLACK ? 'kid' : 'parent';
        AudioFX.playWin();
      }
    }

    updatePlayersAndStatusUI();
    updateVisibleViewPanels();

    // Populate inline result banner
    if (dom.inlineResultBanner) {
      dom.inlineResultAvatar.innerHTML = Avatars.getSVG(avatarId);
      setText(dom.inlineResultTitle, headline);
      setText(dom.inlineResultSubtitle, '共 ' + state.board.moveCount + ' 手 · 可点「复盘小剧场」回看');
      setHidden(dom.inlineResultBanner, false);
    }

    // Populate result modal
    setText(dom.modalResultTitle, title);
    dom.modalResultAvatar.innerHTML = Avatars.getSVG(avatarId);
    setText(dom.modalResultHeadline, headline);
    setText(dom.modalResultDesc, desc);
    dom.modalResultStats.innerHTML =
      '<span class="stat-pill">🏁 总手数 ' + state.board.moveCount + ' 手</span>' +
      '<span class="stat-pill">📐 棋盘 ' + state.boardSize + '×' + state.boardSize + '</span>';
    openModal('modal-result');
  }

  function handleUndo() {
    if (!canUndoCurrentGame()) return;

    if (state.view === 'parent-child') {
      invalidateSession();
      state.board.undo();
      state.gameOver = false;
      state.winner = null;
      state.winLine = null;
      state.isDraw = false;
      setHidden(dom.inlineResultBanner, true);
      boardView.setBoard(state.board);
      boardView.setCurrentColor(getCurrentTurnColor());
      boardView.setInteractive(true);
      updateVisibleViewPanels();
      if (state.familyHeatmapOn) {
        refreshFamilyHeatmap();
      }
      return;
    }

    // Training Play or VS AI
    var hadPendingCoach = !!state.pendingCoach;
    var hadThinking = state.thinkingColor !== null;
    invalidateSession();

    if (hadPendingCoach || hadThinking) {
      state.board.undo();
    } else if (state.gameOver) {
      state.board.undo();
      if (state.board.moveCount > 0 && getCurrentTurnColor() !== state.playerColor) {
        state.board.undo();
      }
    } else {
      state.board.undo();
      if (state.board.moveCount > 0 && getCurrentTurnColor() !== state.playerColor) {
        state.board.undo();
      }
    }

    state.gameOver = false;
    state.winner = null;
    state.winLine = null;
    state.isDraw = false;
    setHidden(dom.inlineResultBanner, true);

    boardView.setBoard(state.board);
    boardView.setCurrentColor(getCurrentTurnColor());
    boardView.setInteractive(true);
    updateVisibleViewPanels();
  }

  function handleTelescope() {
    if (state.view !== 'training-play' || state.gameOver || state.busy || state.pendingCoach || !state.board) {
      return;
    }
    if (telescopeTimer !== null) {
      clearTimeout(telescopeTimer);
      telescopeTimer = null;
    }
    state.sessionGeneration += 1;
    if (EngineClient && typeof EngineClient.cancelPending === 'function') {
      EngineClient.cancelPending();
    }
    var gen = state.sessionGeneration;
    EngineClient.scanGlobal(state.board.serialize(), state.playerColor).then(function (scanRes) {
      if (
        gen !== state.sessionGeneration ||
        !scanRes ||
        state.view !== 'training-play' ||
        state.busy ||
        state.pendingCoach ||
        state.gameOver
      ) {
        return;
      }
      boardView.setOverlays({ telescope: scanRes });
      AudioFX.playHint();
      if (scanRes.dangerPoints.length > 0) {
        showPraiseToast('望远镜发现 ' + scanRes.dangerPoints.length + ' 处危险！', '红圈是对手的偷袭点，绿星是推荐好点哦！', '🔭');
      } else {
        showPraiseToast('目前全盘很安全！', '绿星标出了几个宽阔好点，快去看看吧！', '🔭');
      }
      telescopeTimer = setTimeout(function () {
        if (gen === state.sessionGeneration && !state.pendingCoach && !state.gameOver) {
          boardView.clearOverlays();
        }
        telescopeTimer = null;
      }, 4500);
    }).catch(function () {});
  }

  function refreshFamilyHeatmap() {
    if (
      state.view !== 'parent-child' ||
      !state.familyHeatmapOn ||
      !state.board ||
      state.gameOver ||
      state.pendingPcCoach ||
      (dom.coachCard && !dom.coachCard.hidden)
    ) {
      return;
    }
    var gen = state.sessionGeneration;
    var seq = ++state.pcOverlaySeq;
    var color = getCurrentTurnColor();
    EngineClient.scanGlobal(state.board.serialize(), color).then(function (scanRes) {
      if (
        gen !== state.sessionGeneration ||
        seq !== state.pcOverlaySeq ||
        !scanRes ||
        state.view !== 'parent-child' ||
        !state.familyHeatmapOn ||
        state.pendingPcCoach ||
        state.gameOver ||
        (dom.coachCard && !dom.coachCard.hidden)
      ) {
        return;
      }
      boardView.setOverlays({ telescope: scanRes });
    }).catch(function () {});
  }

  function handleFamilyCoachClick() {
    if (state.view !== 'parent-child' || !state.board || state.board.moveCount === 0) return;

    var lastIdx = state.board.history.length - 1;
    var last = state.board.history[lastIdx];
    var preBoard = Board.fromMoves(state.board.size, state.board.history.slice(0, lastIdx));

    state.sessionGeneration += 1;
    state.pcOverlaySeq += 1;
    if (EngineClient && typeof EngineClient.cancelPending === 'function') {
      EngineClient.cancelPending();
    }
    var gen = state.sessionGeneration;
    var seq = state.pcOverlaySeq;

    EngineClient.analyzeCoachMove(preBoard.serialize(), { row: last.row, col: last.col }, last.color, {
      sensitivity: 'detailed'
    }).then(function (result) {
      if (
        gen !== state.sessionGeneration ||
        seq !== state.pcOverlaySeq ||
        !result ||
        state.view !== 'parent-child'
      ) {
        return;
      }
      var analysis = result.analysis;
      var advice = result.advice;
      var praise = result.praise;
      var bestMove = analysis && analysis.bestMove;
      var differs = bestMove && (bestMove.row !== last.row || bestMove.col !== last.col);
      var moverName = getSideDisplayInfo(last.color).name;

      if (analysis && analysis.shouldCoach && advice && differs) {
        var hl = advice.highlights || analysis.highlights || {};
        state.pendingPcCoach = { lastMove: last, bestMove: bestMove, color: last.color };
        boardView.setOverlays({
          coachCompare: { childMove: { row: last.row, col: last.col }, bestMove: bestMove },
          dangerLines: hl.dangerLines || [],
          jumpArcs: hl.jumpArcs || [],
          forkBeams: hl.forkBeams || [],
          focusSpot: hl.focusSpot || null
        });
        showCoachCard({
          title: '点评 ' + moverName + '：' + advice.title,
          body: advice.body,
          speechText: advice.speechText,
          skillLabel: (advice.badgeEmoji ? advice.badgeEmoji + ' ' : '') + (advice.skillName || ''),
          toneClass: COACH_CATEGORY_CLASS[analysis.category] || 'coach-card--jump',
          showAcceptKeep: false,
          showPcApply: !state.gameOver,
          showClose: true
        });
        AudioFX.playHint();
        return;
      }

      if (analysis && analysis.shouldPraise && praise) {
        state.pendingPcCoach = null;
        boardView.setOverlays({ focusSpot: [last.row, last.col] });
        showCoachCard({
          title: '点评 ' + moverName + '：' + praise.title,
          body: praise.body,
          speechText: praise.body,
          skillLabel: (praise.badgeEmoji ? praise.badgeEmoji + ' ' : '') + (C.SKILLS[praise.skillKey] ? C.SKILLS[praise.skillKey].name : ''),
          toneClass: 'coach-card--praise',
          showAcceptKeep: false,
          showPcApply: false,
          showClose: true
        });
        AudioFX.playPraise();
        return;
      }

      state.pendingPcCoach = null;
      var msg = differs
        ? ('这步下得很稳！教练也看中了 ' + Board.toCoordLabel(bestMove.row, bestMove.col, state.board.size) + ' 附近，两处都有机会。')
        : '这步和教练想的一模一样，下得非常棒！';
      boardView.setOverlays(differs ? {
        coachCompare: { childMove: { row: last.row, col: last.col }, bestMove: bestMove }
      } : { focusSpot: [last.row, last.col] });
      showCoachCard({
        title: '点评 ' + moverName + '：表现不错！',
        body: msg,
        speechText: msg,
        skillLabel: '🦉 随堂点评',
        toneClass: 'coach-card--praise',
        showAcceptKeep: false,
        showPcApply: false,
        showClose: true
      });
      AudioFX.playPraise();
    }).catch(function () {});
  }

  function applyParentChildCoachMove() {
    var pc = state.pendingPcCoach;
    if (!pc || !state.board || state.gameOver || state.board.moveCount === 0) return;

    invalidateSession();
    state.board.undo();
    var pr = state.board.place(pc.bestMove.row, pc.bestMove.col, pc.color);
    if (!pr.ok) {
      state.board.place(pc.lastMove.row, pc.lastMove.col, pc.lastMove.color);
      boardView.setBoard(state.board);
      boardView.setCurrentColor(getCurrentTurnColor());
      updatePlayersAndStatusUI();
      if (state.familyHeatmapOn) {
        refreshFamilyHeatmap();
      }
      return;
    }
    boardView.setBoard(state.board);
    boardView.setCurrentColor(getCurrentTurnColor());
    boardView.animateStone(pc.bestMove.row, pc.bestMove.col);
    AudioFX.playStone();
    AudioFX.playPraise();
    updatePlayersAndStatusUI();

    if (pr.win) {
      finishGame(pc.color, pr.winLine, false);
      return;
    }
    if (pr.draw) {
      finishGame(null, null, true);
      return;
    }
    if (state.familyHeatmapOn) {
      refreshFamilyHeatmap();
    }
  }

  function closeCoachOverlayOnly() {
    state.pendingPcCoach = null;
    AudioFX.stopSpeech();
    hideCoachCard();
    if (state.view === 'parent-child' && state.familyHeatmapOn && !state.gameOver) {
      refreshFamilyHeatmap();
    } else if (state.gameOver && state.winLine && boardView) {
      boardView.setOverlays({ winLine: state.winLine });
    } else if (boardView) {
      boardView.clearOverlays();
    }
  }

  // ================================================================
  // Micro-Puzzles (15 interactive levels across 5 chapters)
  // ================================================================
  function openPuzzles(puzzleId) {
    closeAllModals();
    state.view = 'training-puzzles';
    var targetId = puzzleId || state.puzzleId || Puzzles.LIST[0].id;
    loadPuzzle(targetId);
    updateVisibleViewPanels();
  }

  function loadPuzzle(puzzleId) {
    invalidateSession();
    var pz = Puzzles.getById(puzzleId) || Puzzles.LIST[0];
    state.puzzleId = pz.id;
    state.puzzleBoard = Board.fromMoves(pz.size, pz.stones);
    state.puzzleStepIndex = 0;
    state.puzzleHintStage = 0;
    state.puzzleUsedHint = false;
    state.puzzleSolvedThisRun = false;

    boardView.setBoard(state.puzzleBoard);
    boardView.setCurrentColor(BLACK);
    boardView.setInteractive(true);

    setHidden(dom.puzzleFeedback, true);
    dom.puzzleFeedback.className = 'coach-card';

    renderCurrentPuzzleMeta();
    renderPuzzleList();
    updatePlayersAndStatusUI();
  }

  function renderCurrentPuzzleMeta() {
    var pz = Puzzles.getById(state.puzzleId) || Puzzles.LIST[0];
    var chap = null;
    for (var i = 0; i < Puzzles.CHAPTERS.length; i++) {
      if (Puzzles.CHAPTERS[i].key === pz.chapterKey) {
        chap = Puzzles.CHAPTERS[i];
        break;
      }
    }
    var rec = (state.progress && state.progress.puzzles && state.progress.puzzles[pz.id]) || null;
    setText(dom.puzzleChapterBadge, chap ? (chap.emoji + ' ' + chap.title) : pz.chapterKey);
    setText(dom.puzzleCurrentStars, rec && rec.solved ? formatStars(rec.stars) : '☆☆☆');
    setText(dom.puzzleCurrentTitle, pz.id + ' ' + pz.title);
    setText(dom.puzzleCurrentIntro, pz.intro);

    if (pz.steps.length > 1) {
      setText(dom.puzzleStepHint, '连招关：第 ' + Math.min(state.puzzleStepIndex + 1, pz.steps.length) + ' / ' + pz.steps.length + ' 步');
      setHidden(dom.puzzleStepHint, false);
    } else {
      setHidden(dom.puzzleStepHint, true);
    }

    if (dom.btnPuzzleHint) {
      dom.btnPuzzleHint.disabled = state.puzzleSolvedThisRun;
      dom.btnPuzzleHint.textContent = state.puzzleHintStage === 1 ? '💡 再提示一点' : '💡 小提示';
    }
    if (dom.btnPuzzleNext) {
      dom.btnPuzzleNext.classList.toggle('btn-primary', state.puzzleSolvedThisRun);
      dom.btnPuzzleNext.classList.toggle('btn-ghost', !state.puzzleSolvedThisRun);
    }
  }

  function renderPuzzleList() {
    if (!dom.puzzleChaptersContainer) return;
    var stats = getPuzzleSolvedStats();
    setText(dom.puzzleProgressPill, stats.solvedCount + ' / ' + stats.totalCount + ' 关');

    var pMap = (state.progress && state.progress.puzzles) || {};
    var html = [];
    for (var c = 0; c < Puzzles.CHAPTERS.length; c++) {
      var chap = Puzzles.CHAPTERS[c];
      html.push('<div class="puzzle-chapter">');
      html.push('<div class="puzzle-chapter-title">' + chap.emoji + ' ' + escapeHtml(chap.title) + '</div>');
      html.push('<div class="puzzle-grid">');
      for (var i = 0; i < Puzzles.LIST.length; i++) {
        var pz = Puzzles.LIST[i];
        if (pz.chapterKey !== chap.key) continue;
        var rec = pMap[pz.id];
        var cls = 'puzzle-chip';
        if (rec && rec.solved) cls += ' puzzle-chip--solved';
        if (pz.id === state.puzzleId) cls += ' puzzle-chip--current';
        html.push(
          '<button type="button" class="' + cls + '" data-puzzle-id="' + escapeHtml(pz.id) + '">' +
            '<span>' + escapeHtml(pz.id) + '</span>' +
            '<span class="puzzle-stars">' + (rec && rec.solved ? formatStars(rec.stars) : '☆☆☆') + '</span>' +
          '</button>'
        );
      }
      html.push('</div></div>');
    }
    dom.puzzleChaptersContainer.innerHTML = html.join('');
  }

  function showPuzzleFeedback(msg, isSuccess, isWarning) {
    dom.puzzleFeedback.className = 'coach-card' + (isSuccess ? ' coach-card--praise' : (isWarning ? ' coach-card--warning' : ' coach-card--jump'));
    setText(dom.puzzleFeedbackBody, msg);
    setHidden(dom.puzzleFeedback, false);
  }

  function handlePuzzleMove(r, c) {
    var pz = Puzzles.getById(state.puzzleId);
    if (!pz || state.puzzleSolvedThisRun || state.busy) return;

    var res = Puzzles.validateStep(pz, state.puzzleStepIndex, state.puzzleBoard, r, c);
    if (!res.correct) {
      AudioFX.playWarning();
      showPuzzleFeedback(res.message, false, true);
      var ov = { focusSpot: [r, c] };
      if (state.puzzleHintStage >= 1 && pz.steps[state.puzzleStepIndex] && pz.steps[state.puzzleStepIndex].hintRegion) {
        ov.hintBox = pz.steps[state.puzzleStepIndex].hintRegion;
      }
      boardView.setOverlays(ov);
      return;
    }

    var pr = state.puzzleBoard.place(r, c, BLACK);
    if (!pr.ok) return;
    boardView.setBoard(state.puzzleBoard);
    boardView.animateStone(r, c);
    AudioFX.playStone();
    boardView.setOverlays(res.highlights || {});
    showPuzzleFeedback(res.message, true, false);
    if (!res.isFinalStep) {
      AudioFX.playPraise();
    }

    if (res.isFinalStep) {
      state.puzzleSolvedThisRun = true;
      boardView.setInteractive(false);
      var stars = state.puzzleUsedHint ? 2 : 3;
      Storage.recordPuzzleSolve(pz.id, stars);
      Storage.incrementSkill(pz.chapterKey);
      AudioFX.playWin();
      refreshProgressUI();
      updatePlayersAndStatusUI();
      return;
    }

    // Multi-step puzzle: auto-play White's reply
    var gen = state.sessionGeneration;
    state.busy = true;
    boardView.setInteractive(false);
    puzzleReplyTimer = setTimeout(function () {
      puzzleReplyTimer = null;
      if (gen !== state.sessionGeneration) return;
      if (res.aiReply && state.puzzleBoard.isEmpty(res.aiReply[0], res.aiReply[1])) {
        state.puzzleBoard.place(res.aiReply[0], res.aiReply[1], WHITE);
        boardView.setBoard(state.puzzleBoard);
        boardView.animateStone(res.aiReply[0], res.aiReply[1]);
        AudioFX.playStone();
        boardView.setOverlays({ focusSpot: [res.aiReply[0], res.aiReply[1]] });
      }
      state.puzzleStepIndex += 1;
      state.puzzleHintStage = 0;
      state.busy = false;
      boardView.setInteractive(true);
      renderCurrentPuzzleMeta();
      updatePlayersAndStatusUI();
    }, 550);
  }

  function handlePuzzleHint() {
    var pz = Puzzles.getById(state.puzzleId);
    if (!pz || state.puzzleSolvedThisRun || state.busy) return;
    var step = pz.steps[state.puzzleStepIndex];
    if (!step) return;

    state.puzzleUsedHint = true;
    if (state.puzzleHintStage === 0) {
      state.puzzleHintStage = 1;
      boardView.setOverlays({ hintBox: step.hintRegion });
      showPuzzleFeedback('提示 1：' + step.hintText + '（先看看虚线框里这片区域吧！）', false, false);
    } else {
      state.puzzleHintStage = 2;
      var target = step.expectedMoves && step.expectedMoves[0];
      var label = target ? Board.toCoordLabel(target[0], target[1], pz.size) : '';
      boardView.setOverlays({
        hintBox: step.hintRegion,
        focusSpot: target || null
      });
      showPuzzleFeedback(
        label
          ? ('提示 2：快试试闪光的 ' + label + ' 这个位置吧！' + step.hintText)
          : ('提示 2：' + step.hintText),
        false,
        false
      );
    }
    AudioFX.playHint();
    renderCurrentPuzzleMeta();
  }

  function goToNextPuzzle() {
    var idx = -1;
    for (var i = 0; i < Puzzles.LIST.length; i++) {
      if (Puzzles.LIST[i].id === state.puzzleId) {
        idx = i;
        break;
      }
    }
    var next = Puzzles.LIST[(idx + 1) % Puzzles.LIST.length];
    loadPuzzle(next.id);
  }

  // ================================================================
  // Review Theater
  // ================================================================
  function openReviewTheater() {
    if (!state.board || state.board.history.length === 0) return;

    closeAllModals();
    state.reviewOrigin = {
      mode: state.gameMode,
      size: state.board.size,
      playerColor: state.playerColor,
      aiLevel: getActiveBotLevel(),
      coachLevel: state.prefs.coachLevel,
      familyNames: { black: state.familyNames.black, white: state.familyNames.white },
      moves: state.board.history.map(function (m) { return { row: m.row, col: m.col, color: m.color }; }),
      winLine: state.winLine ? state.winLine.slice() : null,
      winner: state.winner,
      isDraw: state.isDraw
    };
    state.reviewSideFilter = state.reviewOrigin.mode === 'parent-child' ? 'all' : (state.playerColor === BLACK ? 'black' : 'white');
    state.reviewStep = state.reviewOrigin.moves.length;
    state.view = 'review';

    updateVisibleViewPanels();
    setHidden(dom.reviewFilterPills, state.reviewOrigin.mode !== 'parent-child');
    syncSegmented(dom.reviewFilterPills, 'data-side', state.reviewSideFilter);

    dom.reviewSlider.min = '0';
    dom.reviewSlider.max = String(state.reviewOrigin.moves.length);
    dom.reviewSlider.value = String(state.reviewStep);

    renderReviewBoardAt(state.reviewStep, false);
    runReviewAnalysis();
  }

  function runReviewAnalysis() {
    if (!state.reviewOrigin) return;
    var gen = invalidateSession();
    state.reviewAnalyzing = true;
    state.reviewData = null;
    setHidden(dom.reviewProgressWrap, false);
    setHidden(dom.reviewContent, true);
    dom.reviewProgressFill.style.width = '8%';
    setText(dom.reviewProgressText, '猫头鹰教练正在逐手分析中……');

    EngineClient.reviewGame(
      state.reviewOrigin.moves,
      state.reviewOrigin.size,
      { sideFilter: state.reviewSideFilter },
      function (ratio) {
        if (gen !== state.sessionGeneration) return;
        var pct = Math.max(8, Math.min(100, Math.round((ratio || 0) * 100)));
        dom.reviewProgressFill.style.width = pct + '%';
        setText(dom.reviewProgressText, '猫头鹰教练正在分析中…… ' + pct + '%');
      }
    ).then(function (data) {
      if (gen !== state.sessionGeneration || !data) return;
      state.reviewAnalyzing = false;
      state.reviewData = data;
      setHidden(dom.reviewProgressWrap, true);
      setHidden(dom.reviewContent, false);
      setText(dom.reviewSummaryText, data.summaryText || '复盘完成啦！');

      renderTurningPointChips();
      if (data.turningPoints && data.turningPoints.length > 0) {
        jumpToReviewStep(data.turningPoints[0].moveIndex + 1);
      } else {
        renderReviewBoardAt(state.reviewStep, true);
      }
    }).catch(function () {
      if (gen !== state.sessionGeneration) return;
      state.reviewAnalyzing = false;
      setHidden(dom.reviewProgressWrap, true);
      setHidden(dom.reviewContent, false);
      setText(dom.reviewSummaryText, '这次复盘分析遇到小状况啦，不过你仍可以自由拖动滑块回看每一步哦！');
      renderTurningPointChips();
      renderReviewBoardAt(state.reviewStep, false);
    });
  }

  function renderTurningPointChips() {
    if (!dom.turningChips) return;
    var list = (state.reviewData && state.reviewData.turningPoints) || [];
    if (list.length === 0) {
      dom.turningChips.innerHTML = '';
      setHidden(dom.reviewNoTurning, false);
      return;
    }
    setHidden(dom.reviewNoTurning, true);
    var html = [];
    for (var i = 0; i < list.length; i++) {
      var tp = list[i];
      var active = state.reviewStep === tp.moveIndex + 1;
      html.push(
        '<button type="button" class="turning-chip' + (active ? ' is-active' : '') + '" data-tp-index="' + i + '">' +
          '第 ' + (tp.moveIndex + 1) + ' 手 · ' + (tp.badgeEmoji || '💡') + ' ' + escapeHtml(tp.skillName || tp.title) +
        '</button>'
      );
    }
    dom.turningChips.innerHTML = html.join('');
  }

  function findTurningPointAt(step) {
    var list = (state.reviewData && state.reviewData.turningPoints) || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].moveIndex + 1 === step) return list[i];
    }
    return null;
  }

  function jumpToReviewStep(step) {
    if (!state.reviewOrigin) return;
    var max = state.reviewOrigin.moves.length;
    var clamped = Math.max(0, Math.min(max, step));
    state.reviewStep = clamped;
    dom.reviewSlider.value = String(clamped);
    renderReviewBoardAt(clamped, true);
    renderTurningPointChips();
  }

  function renderReviewBoardAt(step, showCoachDetails) {
    if (!state.reviewOrigin) return;
    var moves = state.reviewOrigin.moves;
    var revBoard = Board.fromMoves(state.reviewOrigin.size, moves.slice(0, step));
    boardView.setBoard(revBoard);
    boardView.setInteractive(false);
    setText(dom.reviewStepLabel, '第 ' + step + ' / ' + moves.length + ' 手');
    updatePlayersAndStatusUI();

    var tp = showCoachDetails ? findTurningPointAt(step) : null;
    if (tp) {
      var hl = tp.highlights || {};
      boardView.setOverlays({
        coachCompare: tp.bestMove ? { childMove: tp.playedMove, bestMove: tp.bestMove } : null,
        dangerLines: hl.dangerLines || [],
        jumpArcs: hl.jumpArcs || [],
        forkBeams: hl.forkBeams || [],
        focusSpot: hl.focusSpot || null
      });
      showCoachCard({
        title: '第 ' + (tp.moveIndex + 1) + ' 手 · ' + tp.title,
        body: tp.body,
        speechText: tp.speechText,
        skillLabel: (tp.badgeEmoji ? tp.badgeEmoji + ' ' : '') + (tp.skillName || ''),
        toneClass: COACH_CATEGORY_CLASS[tp.category] || 'coach-card--jump',
        showAcceptKeep: false,
        showPcApply: false,
        showClose: false
      });
      return;
    }

    hideCoachCard();
    if (step === moves.length && state.reviewOrigin.winLine) {
      boardView.setOverlays({ winLine: state.reviewOrigin.winLine });
    } else {
      boardView.clearOverlays();
    }
  }

  function exitReviewToOrigin() {
    if (!state.reviewOrigin) {
      goHome();
      return;
    }
    var o = state.reviewOrigin;
    invalidateSession();
    state.view = o.mode;
    state.gameMode = o.mode;
    state.boardSize = o.size;
    state.playerColor = o.playerColor;
    state.board = Board.fromMoves(o.size, o.moves);
    state.gameOver = !!(o.winner || o.isDraw);
    state.winner = o.winner;
    state.winLine = o.winLine;
    state.isDraw = o.isDraw;

    boardView.setBoard(state.board);
    boardView.setCurrentColor(getCurrentTurnColor());
    boardView.setInteractive(!state.gameOver);
    if (state.winLine) {
      boardView.setOverlays({ winLine: state.winLine });
    }
    updateVisibleViewPanels();
    if (state.gameOver && dom.inlineResultBanner) {
      setHidden(dom.inlineResultBanner, false);
    } else if (!state.gameOver && (state.view === 'training-play' || state.view === 'vs-ai') && getCurrentTurnColor() !== state.playerColor) {
      triggerAIMove();
    } else if (!state.gameOver && state.view === 'parent-child' && state.familyHeatmapOn) {
      refreshFamilyHeatmap();
    }
  }

  function branchPlayFromReview() {
    if (!state.reviewOrigin) return;
    var o = state.reviewOrigin;
    var cut = state.reviewStep;
    var tp = findTurningPointAt(state.reviewStep);
    if (tp) {
      cut = tp.moveIndex;
    } else if (cut >= o.moves.length && (o.winner || o.isDraw)) {
      cut = Math.max(0, o.moves.length - 1);
      if (o.mode !== 'parent-child') {
        var turnAtCut = (cut % 2 === 0) ? BLACK : WHITE;
        if (turnAtCut !== o.playerColor && cut > 0) {
          cut -= 1;
        }
      }
    }
    var branchBoard = Board.fromMoves(o.size, o.moves.slice(0, cut));
    startMatch(o.mode, {
      size: o.size,
      playerColor: o.playerColor,
      botLevel: o.aiLevel,
      initialBoard: branchBoard
    });
    showPraiseToast('已回到第 ' + cut + ' 手！', '换个思路再下下看，说不定能逆转哦！', '🔄');
  }

  // ================================================================
  // Modals
  // ================================================================
  function openModal(id) {
    var el = byId(id);
    if (!el) return;
    if (id === 'modal-badges') {
      renderBadgesModal();
      setHidden(dom.badgeDot, true);
    }
    if (id === 'modal-settings') {
      resetResetButton();
      syncSettingsModalUI();
    }
    setHidden(el, false);
  }

  function closeModal(id) {
    var el = byId(id);
    if (!el) return;
    setHidden(el, true);
    if (id === 'modal-settings') {
      resetResetButton();
    }
  }

  function closeAllModals() {
    closeModal('modal-result');
    closeModal('modal-badges');
    closeModal('modal-settings');
  }

  // ================================================================
  // Event Binding & Bootstrapping
  // ================================================================
  function cacheDom() {
    dom.btnHome = byId('btn-home');
    dom.modeTabs = document.querySelectorAll('.mode-tab');
    dom.btnSound = byId('btn-sound');
    dom.btnVoice = byId('btn-voice');
    dom.btnBadges = byId('btn-badges');
    dom.badgeDot = byId('badge-dot');
    dom.btnSettings = byId('btn-settings');

    dom.viewHome = byId('view-home');
    dom.viewPlay = byId('view-play');
    dom.homeCoachAvatar = byId('home-coach-avatar');
    dom.homeSkillsStrip = byId('home-skills-strip');
    dom.homeBotPreview = byId('home-bot-preview');
    dom.btnEnterTrainingPlay = byId('btn-enter-training-play');
    dom.btnEnterPuzzles = byId('btn-enter-puzzles');
    dom.btnEnterFamily = byId('btn-enter-family');
    dom.btnEnterAi = byId('btn-enter-ai');

    dom.statusModeLabel = byId('status-mode-label');
    dom.statusTurnBadge = byId('status-turn-badge');
    dom.boardCanvas = byId('board-canvas');
    dom.touchConfirmBar = byId('touch-confirm-bar');
    dom.btnConfirmMove = byId('btn-confirm-move');
    dom.btnCancelPreview = byId('btn-cancel-preview');

    dom.cardTrainingSwitch = byId('card-training-switch');
    dom.tabTrainingPlay = byId('tab-training-play');
    dom.tabTrainingPuzzles = byId('tab-training-puzzles');

    dom.cardPlayers = byId('card-players');
    dom.playerCardBlack = byId('player-card-black');
    dom.playerCardWhite = byId('player-card-white');
    dom.playerAvatarBlack = byId('player-avatar-black');
    dom.playerAvatarWhite = byId('player-avatar-white');
    dom.playerNameBlack = byId('player-name-black');
    dom.playerRoleBlack = byId('player-role-black');
    dom.playerNameWhite = byId('player-name-white');
    dom.playerRoleWhite = byId('player-role-white');
    dom.turnIndBlack = byId('turn-ind-black');
    dom.turnIndWhite = byId('turn-ind-white');

    dom.inlineResultBanner = byId('inline-result-banner');
    dom.inlineResultAvatar = byId('inline-result-avatar');
    dom.inlineResultTitle = byId('inline-result-title');
    dom.inlineResultSubtitle = byId('inline-result-subtitle');

    dom.praiseToast = byId('praise-toast');
    dom.praiseToastEmoji = byId('praise-toast-emoji');
    dom.praiseToastTitle = byId('praise-toast-title');
    dom.praiseToastBody = byId('praise-toast-body');

    dom.coachCard = byId('coach-card');
    dom.coachCardAvatar = byId('coach-card-avatar');
    dom.coachCardTitle = byId('coach-card-title');
    dom.coachCardSkill = byId('coach-card-skill');
    dom.coachCardBody = byId('coach-card-body');
    dom.coachCardActions = byId('coach-card-actions');
    dom.btnCoachSpeak = byId('btn-coach-speak');
    dom.btnCoachAccept = byId('btn-coach-accept');
    dom.btnCoachKeep = byId('btn-coach-keep');
    dom.btnCoachPcApply = byId('btn-coach-pc-apply');
    dom.btnCoachClose = byId('btn-coach-close');

    dom.cardActions = byId('card-actions');
    dom.btnTelescope = byId('btn-telescope');
    dom.btnUndo = byId('btn-undo');
    dom.btnRestart = byId('btn-restart');
    dom.btnOpenReview = byId('btn-open-review');

    dom.cardTrainingControls = byId('card-training-controls');
    dom.trainingBotSelect = byId('training-bot-select');
    dom.trainingColorCtrl = byId('training-color-ctrl');
    dom.trainingSizeCtrl = byId('training-size-ctrl');
    dom.trainingFreqCtrl = byId('training-freq-ctrl');

    dom.cardPuzzleCurrent = byId('card-puzzle-current');
    dom.puzzleChapterBadge = byId('puzzle-chapter-badge');
    dom.puzzleCurrentStars = byId('puzzle-current-stars');
    dom.puzzleCurrentTitle = byId('puzzle-current-title');
    dom.puzzleCurrentIntro = byId('puzzle-current-intro');
    dom.puzzleStepHint = byId('puzzle-step-hint');
    dom.puzzleFeedback = byId('puzzle-feedback');
    dom.puzzleFeedbackBody = byId('puzzle-feedback-body');
    dom.btnPuzzleHint = byId('btn-puzzle-hint');
    dom.btnPuzzleReset = byId('btn-puzzle-reset');
    dom.btnPuzzleNext = byId('btn-puzzle-next');
    dom.cardPuzzleList = byId('card-puzzle-list');
    dom.puzzleProgressPill = byId('puzzle-progress-pill');
    dom.puzzleChaptersContainer = byId('puzzle-chapters-container');

    dom.cardFamilyControls = byId('card-family-controls');
    dom.inputFamilyBlack = byId('input-family-black');
    dom.inputFamilyWhite = byId('input-family-white');
    dom.familySizeCtrl = byId('family-size-ctrl');
    dom.btnFamilyToolsToggle = byId('btn-family-tools-toggle');
    dom.familyToolsChevron = byId('family-tools-chevron');
    dom.familyToolsBody = byId('family-tools-body');
    dom.toggleFamilyHeatmap = byId('toggle-family-heatmap');
    dom.btnFamilyCoach = byId('btn-family-coach');

    dom.cardAiControls = byId('card-ai-controls');
    dom.aiBotGrid = byId('ai-bot-grid');
    dom.aiBotDesc = byId('ai-bot-desc');
    dom.aiColorCtrl = byId('ai-color-ctrl');
    dom.aiSizeCtrl = byId('ai-size-ctrl');

    dom.cardReview = byId('card-review');
    dom.btnExitReview = byId('btn-exit-review');
    dom.reviewProgressWrap = byId('review-progress-wrap');
    dom.reviewProgressText = byId('review-progress-text');
    dom.reviewProgressFill = byId('review-progress-fill');
    dom.reviewContent = byId('review-content');
    dom.reviewSummaryText = byId('review-summary-text');
    dom.reviewFilterPills = byId('review-filter-pills');
    dom.btnReviewPrev = byId('btn-review-prev');
    dom.btnReviewNext = byId('btn-review-next');
    dom.reviewStepLabel = byId('review-step-label');
    dom.reviewSlider = byId('review-slider');
    dom.turningChips = byId('turning-chips');
    dom.reviewNoTurning = byId('review-no-turning');
    dom.btnReviewBranch = byId('btn-review-branch');

    dom.fileNoticeBanner = byId('file-notice-banner');

    dom.modalResult = byId('modal-result');
    dom.modalResultTitle = byId('modal-result-title');
    dom.modalResultAvatar = byId('modal-result-avatar');
    dom.modalResultHeadline = byId('modal-result-headline');
    dom.modalResultDesc = byId('modal-result-desc');
    dom.modalResultStats = byId('modal-result-stats');
    dom.btnModalReview = byId('btn-modal-review');
    dom.btnModalRematch = byId('btn-modal-rematch');

    dom.modalBadges = byId('modal-badges');
    dom.badgesSummaryRow = byId('badges-summary-row');
    dom.badgesGrid = byId('badges-grid');

    dom.modalSettings = byId('modal-settings');
    dom.setShowCoords = byId('set-show-coords');
    dom.setShowNumbers = byId('set-show-numbers');
    dom.setConfirmMode = byId('set-confirm-mode');
    dom.setCoachLevel = byId('set-coach-level');
    dom.setSound = byId('set-sound');
    dom.setVoiceRow = byId('set-voice-row');
    dom.setVoice = byId('set-voice');
    dom.btnResetProgress = byId('btn-reset-progress');
  }

  function bindEvents() {
    dom.btnHome.addEventListener('click', goHome);

    for (var i = 0; i < dom.modeTabs.length; i++) {
      dom.modeTabs[i].addEventListener('click', function () {
        var nav = this.getAttribute('data-nav');
        if (nav === 'training') startMatch('training-play');
        else if (nav === 'parent-child') startMatch('parent-child');
        else if (nav === 'vs-ai') startMatch('vs-ai');
      });
    }

    dom.btnSound.addEventListener('click', function () {
      updatePrefs({ soundOn: !state.prefs.soundOn });
      if (state.prefs.soundOn) AudioFX.playHint();
    });
    dom.btnVoice.addEventListener('click', function () {
      updatePrefs({ voiceOn: !state.prefs.voiceOn });
    });
    dom.btnBadges.addEventListener('click', function () { openModal('modal-badges'); });
    dom.btnSettings.addEventListener('click', function () { openModal('modal-settings'); });

    // Home Lobby CTAs
    dom.btnEnterTrainingPlay.addEventListener('click', function () { startMatch('training-play'); });
    dom.btnEnterPuzzles.addEventListener('click', function () { openPuzzles(); });
    dom.btnEnterFamily.addEventListener('click', function () { startMatch('parent-child'); });
    dom.btnEnterAi.addEventListener('click', function () { startMatch('vs-ai'); });

    // Touch confirm bar
    dom.btnConfirmMove.addEventListener('click', function () {
      if (boardView) boardView.confirmPendingMove();
    });
    dom.btnCancelPreview.addEventListener('click', function () {
      if (boardView) boardView.clearPendingMove();
    });

    // Training sub-tabs
    dom.tabTrainingPlay.addEventListener('click', function () { startMatch('training-play'); });
    dom.tabTrainingPuzzles.addEventListener('click', function () { openPuzzles(); });

    // Coach card buttons
    dom.btnCoachSpeak.addEventListener('click', function () {
      if (!state.activeSpeechText) return;
      if (AudioFX.isVoiceEnabled()) {
        AudioFX.speak(state.activeSpeechText);
        return;
      }
      if (!state.speechSupported) return;
      try {
        var synth = root.speechSynthesis;
        if (typeof synth.cancel === 'function') synth.cancel();
        var utter = new root.SpeechSynthesisUtterance(String(state.activeSpeechText));
        utter.lang = 'zh-CN';
        utter.rate = 0.95;
        utter.pitch = 1.05;
        if (typeof synth.getVoices === 'function') {
          var voices = synth.getVoices();
          for (var v = 0; v < voices.length; v++) {
            var lang = voices[v] && voices[v].lang ? String(voices[v].lang).toLowerCase() : '';
            if (lang === 'zh-cn' || lang === 'zh_cn' || lang.indexOf('zh') === 0) {
              utter.voice = voices[v];
              if (lang === 'zh-cn' || lang === 'zh_cn') break;
            }
          }
        }
        synth.speak(utter);
      } catch (ignore) {}
    });
    dom.btnCoachAccept.addEventListener('click', acceptCoachBetterMove);
    dom.btnCoachKeep.addEventListener('click', keepMyMove);
    dom.btnCoachPcApply.addEventListener('click', applyParentChildCoachMove);
    dom.btnCoachClose.addEventListener('click', closeCoachOverlayOnly);

    // Action row
    dom.btnTelescope.addEventListener('click', handleTelescope);
    dom.btnUndo.addEventListener('click', handleUndo);
    dom.btnRestart.addEventListener('click', function () {
      startMatch(state.gameMode);
    });
    dom.btnOpenReview.addEventListener('click', openReviewTheater);

    // Training play controls
    dom.trainingBotSelect.addEventListener('change', function () {
      var lvl = parseInt(this.value, 10) || 2;
      startMatch('training-play', { botLevel: lvl });
    });
    dom.trainingColorCtrl.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-color]');
      if (!btn) return;
      var c = parseInt(btn.getAttribute('data-color'), 10);
      if (c !== state.playerColor) startMatch('training-play', { playerColor: c });
    });
    dom.trainingSizeCtrl.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-size]');
      if (!btn) return;
      var sz = parseInt(btn.getAttribute('data-size'), 10);
      updatePrefs({ boardSize: sz });
      startMatch('training-play', { size: sz });
    });
    dom.trainingFreqCtrl.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-freq]');
      if (!btn) return;
      updatePrefs({ coachLevel: btn.getAttribute('data-freq') });
    });

    // Puzzles
    dom.btnPuzzleHint.addEventListener('click', handlePuzzleHint);
    dom.btnPuzzleReset.addEventListener('click', function () { loadPuzzle(state.puzzleId); });
    dom.btnPuzzleNext.addEventListener('click', goToNextPuzzle);
    dom.puzzleChaptersContainer.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-puzzle-id]');
      if (!btn) return;
      loadPuzzle(btn.getAttribute('data-puzzle-id'));
    });

    // Parent-Child controls
    dom.inputFamilyBlack.addEventListener('input', function () {
      state.familyNames.black = this.value.trim() || '小棋手';
      updatePlayersAndStatusUI();
    });
    dom.inputFamilyWhite.addEventListener('input', function () {
      state.familyNames.white = this.value.trim() || '爸爸妈妈';
      updatePlayersAndStatusUI();
    });
    dom.familySizeCtrl.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-size]');
      if (!btn) return;
      var sz = parseInt(btn.getAttribute('data-size'), 10);
      updatePrefs({ boardSize: sz });
      startMatch('parent-child', { size: sz });
    });
    dom.btnFamilyToolsToggle.addEventListener('click', function () {
      state.familyToolsOpen = !state.familyToolsOpen;
      setHidden(dom.familyToolsBody, !state.familyToolsOpen);
      this.setAttribute('aria-expanded', String(state.familyToolsOpen));
      setText(dom.familyToolsChevron, state.familyToolsOpen ? '收起 ▴' : '展开 ▾');
    });
    dom.toggleFamilyHeatmap.addEventListener('change', function () {
      state.familyHeatmapOn = !!this.checked;
      if (state.familyHeatmapOn) {
        refreshFamilyHeatmap();
      } else if (!state.pendingPcCoach && !state.gameOver && (!dom.coachCard || dom.coachCard.hidden) && boardView) {
        boardView.clearOverlays();
      }
    });
    dom.btnFamilyCoach.addEventListener('click', handleFamilyCoachClick);

    // VS AI controls
    dom.aiBotGrid.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-ai-level]');
      if (!btn) return;
      var lvl = parseInt(btn.getAttribute('data-ai-level'), 10) || 4;
      startMatch('vs-ai', { botLevel: lvl });
    });
    dom.aiColorCtrl.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-color]');
      if (!btn) return;
      var c = parseInt(btn.getAttribute('data-color'), 10);
      if (c !== state.playerColor) startMatch('vs-ai', { playerColor: c });
    });
    dom.aiSizeCtrl.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-size]');
      if (!btn) return;
      var sz = parseInt(btn.getAttribute('data-size'), 10);
      updatePrefs({ boardSize: sz });
      startMatch('vs-ai', { size: sz });
    });

    // Review controls
    dom.btnExitReview.addEventListener('click', exitReviewToOrigin);
    dom.btnReviewPrev.addEventListener('click', function () { jumpToReviewStep(state.reviewStep - 1); });
    dom.btnReviewNext.addEventListener('click', function () { jumpToReviewStep(state.reviewStep + 1); });
    dom.reviewSlider.addEventListener('input', function () {
      jumpToReviewStep(parseInt(this.value, 10) || 0);
    });
    dom.turningChips.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-tp-index]');
      if (!btn || !state.reviewData) return;
      var idx = parseInt(btn.getAttribute('data-tp-index'), 10);
      var tp = state.reviewData.turningPoints[idx];
      if (tp) jumpToReviewStep(tp.moveIndex + 1);
    });
    dom.reviewFilterPills.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-side]');
      if (!btn) return;
      var side = btn.getAttribute('data-side');
      if (side !== state.reviewSideFilter) {
        state.reviewSideFilter = side;
        syncSegmented(dom.reviewFilterPills, 'data-side', side);
        runReviewAnalysis();
      }
    });
    dom.btnReviewBranch.addEventListener('click', branchPlayFromReview);

    // Result modal buttons
    dom.btnModalReview.addEventListener('click', openReviewTheater);
    dom.btnModalRematch.addEventListener('click', function () { startMatch(state.gameMode); });

    // Settings modal
    dom.setShowCoords.addEventListener('change', function () {
      updatePrefs({ showCoords: !!this.checked });
    });
    dom.setShowNumbers.addEventListener('change', function () {
      updatePrefs({ showMoveNumbers: !!this.checked });
    });
    dom.setConfirmMode.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-confirm]');
      if (!btn) return;
      updatePrefs({ confirmTapMode: btn.getAttribute('data-confirm') });
    });
    dom.setCoachLevel.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-freq]');
      if (!btn) return;
      updatePrefs({ coachLevel: btn.getAttribute('data-freq') });
    });
    dom.setSound.addEventListener('change', function () {
      updatePrefs({ soundOn: !!this.checked });
    });
    dom.setVoice.addEventListener('change', function () {
      updatePrefs({ voiceOn: !!this.checked });
    });
    dom.btnResetProgress.addEventListener('click', function () {
      if (!resetArmed) {
        resetArmed = true;
        this.textContent = '⚠️ 再点一次确认清空全部进度';
        resetArmedTimer = setTimeout(resetResetButton, 4000);
        return;
      }
      Storage.resetProgress();
      resetResetButton();
      refreshProgressUI();
      this.textContent = '✅ 已清空进度！';
      setTimeout(function () {
        if (!resetArmed && dom.btnResetProgress) {
          dom.btnResetProgress.textContent = '清空全部进度';
        }
      }, 1500);
    });

    // Modal close buttons, backdrop clicks & Escape key
    var closeBtns = document.querySelectorAll('[data-close-modal]');
    for (var k = 0; k < closeBtns.length; k++) {
      closeBtns[k].addEventListener('click', function () {
        closeModal(this.getAttribute('data-close-modal'));
      });
    }
    var backdrops = document.querySelectorAll('.modal-backdrop');
    for (var b = 0; b < backdrops.length; b++) {
      backdrops[b].addEventListener('click', function (e) {
        if (e.target === this) {
          closeModal(this.id);
        }
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        closeAllModals();
      }
    });
  }

  function init() {
    if (mounted || typeof document === 'undefined') return;
    mounted = true;

    cacheDom();
    state.speechSupported = AudioFX.hasSpeechSupport();
    loadStorageSnapshot();
    var clientInfo = EngineClient.init();

    state.board = new Board(state.boardSize);
    boardView = new BoardView(dom.boardCanvas, {
      showCoords: state.prefs.showCoords,
      showMoveNumbers: state.prefs.showMoveNumbers,
      confirmMode: state.prefs.confirmTapMode,
      onCommitMove: handleBoardCommit,
      onPreviewChange: handlePreviewChange
    });
    boardView.setBoard(state.board);

    if (dom.homeCoachAvatar) dom.homeCoachAvatar.innerHTML = Avatars.getSVG('coach');
    if (dom.coachCardAvatar) dom.coachCardAvatar.innerHTML = Avatars.getSVG('coach');

    setHidden(dom.fileNoticeBanner, !!(clientInfo && clientInfo.usingWorker));

    syncPrefsFromState();
    refreshProgressUI();
    bindEvents();
    updateVisibleViewPanels();
  }

  Wuziqi.App = {
    init: init,
    getState: function () { return state; },
    goHome: goHome,
    startMatch: startMatch,
    openPuzzles: openPuzzles
  };

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }
})(globalThis);
