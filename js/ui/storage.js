'use strict';

(function (root) {
  var Wuziqi = root.Wuziqi = root.Wuziqi || {};

  var KEY_PREFIX = 'wuziqi_dojo_v1_';
  var STORAGE_KEY = KEY_PREFIX + 'state';

  var memoryState = null;
  var persistent = true;
  var lastStorageRef = null;

  function createDefaultPrefs() {
    return {
      soundOn: true,
      voiceOn: false,
      showCoords: true,
      showMoveNumbers: false,
      confirmTapMode: 'auto',
      boardSize: 15,
      coachLevel: 'moderate'
    };
  }

  function createDefaultProgress() {
    return {
      puzzles: {},
      skills: {
        globalVision: 0,
        jumpLayout: 0,
        priority: 0,
        twoBirds: 0,
        doubleThreat: 0
      },
      aiStats: {
        1: { wins: 0, losses: 0, draws: 0 },
        2: { wins: 0, losses: 0, draws: 0 },
        3: { wins: 0, losses: 0, draws: 0 },
        4: { wins: 0, losses: 0, draws: 0 },
        5: { wins: 0, losses: 0, draws: 0 }
      }
    };
  }

  function createDefaultState() {
    var prog = createDefaultProgress();
    return {
      prefs: createDefaultPrefs(),
      puzzles: prog.puzzles,
      skills: prog.skills,
      aiStats: prog.aiStats
    };
  }

  function cloneValue(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function mergeWithDefaults(raw) {
    var base = createDefaultState();
    if (!raw || typeof raw !== 'object') {
      return base;
    }

    if (raw.prefs && typeof raw.prefs === 'object') {
      for (var pk in raw.prefs) {
        if (Object.prototype.hasOwnProperty.call(raw.prefs, pk)) {
          base.prefs[pk] = raw.prefs[pk];
        }
      }
    }

    if (raw.puzzles && typeof raw.puzzles === 'object') {
      for (var id in raw.puzzles) {
        if (Object.prototype.hasOwnProperty.call(raw.puzzles, id) && raw.puzzles[id]) {
          base.puzzles[id] = {
            solved: !!raw.puzzles[id].solved,
            stars: typeof raw.puzzles[id].stars === 'number' ? raw.puzzles[id].stars : 0
          };
        }
      }
    }

    if (raw.skills && typeof raw.skills === 'object') {
      for (var sk in raw.skills) {
        if (Object.prototype.hasOwnProperty.call(raw.skills, sk) && typeof raw.skills[sk] === 'number') {
          base.skills[sk] = raw.skills[sk];
        }
      }
    }

    if (raw.aiStats && typeof raw.aiStats === 'object') {
      for (var lvl in raw.aiStats) {
        if (Object.prototype.hasOwnProperty.call(raw.aiStats, lvl) && raw.aiStats[lvl]) {
          var row = raw.aiStats[lvl];
          base.aiStats[lvl] = {
            wins: typeof row.wins === 'number' ? row.wins : 0,
            losses: typeof row.losses === 'number' ? row.losses : 0,
            draws: typeof row.draws === 'number' ? row.draws : 0
          };
        }
      }
    }

    return base;
  }

  function getSafeStorage() {
    try {
      var ls = root.localStorage;
      if (!ls || typeof ls.getItem !== 'function' || typeof ls.setItem !== 'function') {
        persistent = false;
        lastStorageRef = null;
        return null;
      }
      if (ls !== lastStorageRef) {
        lastStorageRef = ls;
        persistent = true;
      }
      return ls;
    } catch (err) {
      persistent = false;
      lastStorageRef = null;
      return null;
    }
  }

  function readStateInternal() {
    var ls = getSafeStorage();
    if (ls && persistent) {
      try {
        var rawStr = ls.getItem(STORAGE_KEY);
        if (typeof rawStr === 'string' && rawStr.length > 0) {
          var parsed = JSON.parse(rawStr);
          var merged = mergeWithDefaults(parsed);
          memoryState = cloneValue(merged);
          return merged;
        }
        var fresh = createDefaultState();
        memoryState = cloneValue(fresh);
        return fresh;
      } catch (err) {
        persistent = false;
      }
    }

    if (!memoryState) {
      memoryState = createDefaultState();
    }
    return mergeWithDefaults(memoryState);
  }

  function writeStateInternal(nextState) {
    var safeState = mergeWithDefaults(nextState);
    memoryState = cloneValue(safeState);

    var ls = getSafeStorage();
    if (ls) {
      try {
        ls.setItem(STORAGE_KEY, JSON.stringify(safeState));
        persistent = true;
        return cloneValue(safeState);
      } catch (err) {
        persistent = false;
      }
    }
    return cloneValue(safeState);
  }

  function loadState() {
    return cloneValue(readStateInternal());
  }

  function savePrefs(partial) {
    var state = readStateInternal();
    if (partial && typeof partial === 'object') {
      for (var k in partial) {
        if (Object.prototype.hasOwnProperty.call(partial, k)) {
          state.prefs[k] = partial[k];
        }
      }
    }
    return writeStateInternal(state);
  }

  function recordPuzzleSolve(id, stars) {
    var state = readStateInternal();
    var key = String(id);
    var starCount = typeof stars === 'number' ? Math.max(1, Math.min(3, Math.round(stars))) : 3;
    var prev = state.puzzles[key];
    var bestStars = prev && typeof prev.stars === 'number' ? Math.max(prev.stars, starCount) : starCount;
    state.puzzles[key] = {
      solved: true,
      stars: bestStars
    };
    return writeStateInternal(state);
  }

  function incrementSkill(skillKey) {
    var state = readStateInternal();
    if (skillKey) {
      state.skills[skillKey] = (state.skills[skillKey] || 0) + 1;
    }
    return writeStateInternal(state);
  }

  function recordAIResult(level, outcome) {
    var state = readStateInternal();
    var lvlKey = String(level);
    if (!state.aiStats[lvlKey]) {
      state.aiStats[lvlKey] = { wins: 0, losses: 0, draws: 0 };
    }
    if (outcome === 'win') {
      state.aiStats[lvlKey].wins += 1;
    } else if (outcome === 'loss') {
      state.aiStats[lvlKey].losses += 1;
    } else if (outcome === 'draw') {
      state.aiStats[lvlKey].draws += 1;
    }
    return writeStateInternal(state);
  }

  function resetProgress() {
    var state = readStateInternal();
    var fresh = createDefaultProgress();
    state.puzzles = fresh.puzzles;
    state.skills = fresh.skills;
    state.aiStats = fresh.aiStats;
    return writeStateInternal(state);
  }

  function isPersistent() {
    getSafeStorage();
    return persistent;
  }

  Wuziqi.Storage = {
    KEY_PREFIX: KEY_PREFIX,
    STORAGE_KEY: STORAGE_KEY,
    loadState: loadState,
    savePrefs: savePrefs,
    recordPuzzleSolve: recordPuzzleSolve,
    incrementSkill: incrementSkill,
    recordAIResult: recordAIResult,
    resetProgress: resetProgress,
    isPersistent: isPersistent
  };
})(globalThis);
