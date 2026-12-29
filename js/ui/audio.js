'use strict';

(function (root) {
  var Wuziqi = root.Wuziqi = root.Wuziqi || {};

  var soundEnabled = true;
  var voiceEnabled = false;
  var audioCtx = null;

  function ensureContext() {
    var AudioCtor = root.AudioContext || root.webkitAudioContext;
    if (typeof AudioCtor !== 'function') {
      return null;
    }
    if (audioCtx && audioCtx.state === 'closed') {
      audioCtx = null;
    }
    if (!audioCtx) {
      audioCtx = new AudioCtor();
    }
    if (audioCtx && audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
      var res = audioCtx.resume();
      if (res && typeof res.catch === 'function') {
        res.catch(function () {});
      }
    }
    return audioCtx;
  }

  function withAudio(fn) {
    if (!soundEnabled) return;
    try {
      var ctx = ensureContext();
      if (!ctx || typeof ctx.createOscillator !== 'function' || typeof ctx.createGain !== 'function') {
        return;
      }
      fn(ctx);
    } catch (ignore) {}
  }

  function playTone(ctx, type, freqStart, freqEnd, delaySec, durationSec, peakGain) {
    var now = (ctx.currentTime || 0) + delaySec;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart && osc.frequency.exponentialRampToValueAtTime) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + durationSec);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  function playStone() {
    withAudio(function (ctx) {
      // Crisp warm wooden board tap
      playTone(ctx, 'triangle', 340, 115, 0, 0.055, 0.22);
      playTone(ctx, 'sine', 880, 260, 0, 0.022, 0.09);
    });
  }

  function playHint() {
    withAudio(function (ctx) {
      playTone(ctx, 'sine', 523.25, 523.25, 0, 0.14, 0.12);
      playTone(ctx, 'sine', 659.25, 659.25, 0.09, 0.18, 0.14);
    });
  }

  function playWarning() {
    withAudio(function (ctx) {
      // Gentle two-note alert, never harsh
      playTone(ctx, 'triangle', 440, 440, 0, 0.13, 0.11);
      playTone(ctx, 'triangle', 349.23, 349.23, 0.12, 0.18, 0.11);
    });
  }

  function playPraise() {
    withAudio(function (ctx) {
      playTone(ctx, 'sine', 523.25, 523.25, 0, 0.12, 0.12);
      playTone(ctx, 'sine', 659.25, 659.25, 0.07, 0.12, 0.13);
      playTone(ctx, 'sine', 783.99, 783.99, 0.14, 0.14, 0.14);
      playTone(ctx, 'sine', 1046.5, 1046.5, 0.22, 0.24, 0.13);
    });
  }

  function playWin() {
    withAudio(function (ctx) {
      playTone(ctx, 'triangle', 523.25, 523.25, 0, 0.14, 0.15);
      playTone(ctx, 'triangle', 659.25, 659.25, 0.1, 0.14, 0.15);
      playTone(ctx, 'triangle', 783.99, 783.99, 0.2, 0.16, 0.16);
      playTone(ctx, 'sine', 1046.5, 1046.5, 0.32, 0.42, 0.17);
      playTone(ctx, 'sine', 783.99, 783.99, 0.32, 0.38, 0.09);
    });
  }

  function playLose() {
    withAudio(function (ctx) {
      playTone(ctx, 'sine', 440, 440, 0, 0.16, 0.11);
      playTone(ctx, 'sine', 392, 392, 0.14, 0.16, 0.1);
      playTone(ctx, 'sine', 329.63, 329.63, 0.28, 0.28, 0.11);
    });
  }

  function hasSpeechSupport() {
    try {
      return !!(
        typeof root.speechSynthesis === 'object' &&
        root.speechSynthesis !== null &&
        typeof root.speechSynthesis.speak === 'function' &&
        typeof root.SpeechSynthesisUtterance === 'function'
      );
    } catch (ignore) {
      return false;
    }
  }

  function pickChineseVoice(synth) {
    try {
      if (typeof synth.getVoices !== 'function') return null;
      var voices = synth.getVoices();
      if (!Array.isArray(voices)) return null;
      for (var i = 0; i < voices.length; i++) {
        var lang = voices[i] && voices[i].lang ? String(voices[i].lang).toLowerCase() : '';
        if (lang === 'zh-cn' || lang === 'zh_cn') {
          return voices[i];
        }
      }
      for (var j = 0; j < voices.length; j++) {
        var l = voices[j] && voices[j].lang ? String(voices[j].lang).toLowerCase() : '';
        if (l.indexOf('zh') === 0) {
          return voices[j];
        }
      }
    } catch (ignore) {}
    return null;
  }

  function stopSpeech() {
    try {
      if (root.speechSynthesis && typeof root.speechSynthesis.cancel === 'function') {
        root.speechSynthesis.cancel();
      }
    } catch (ignore) {}
  }

  function speak(text) {
    if (!voiceEnabled || !text || !hasSpeechSupport()) {
      return false;
    }
    try {
      var synth = root.speechSynthesis;
      if (typeof synth.cancel === 'function') {
        synth.cancel();
      }
      var utter = new root.SpeechSynthesisUtterance(String(text));
      utter.lang = 'zh-CN';
      utter.rate = 0.95;
      utter.pitch = 1.05;
      var voice = pickChineseVoice(synth);
      if (voice) {
        utter.voice = voice;
      }
      synth.speak(utter);
      return true;
    } catch (ignore) {
      return false;
    }
  }

  function setSoundEnabled(bool) {
    soundEnabled = !!bool;
  }

  function setVoiceEnabled(bool) {
    voiceEnabled = !!bool;
    if (!voiceEnabled) {
      stopSpeech();
    }
  }

  function _resetForTest() {
    audioCtx = null;
  }

  Wuziqi.Audio = {
    playStone: playStone,
    playHint: playHint,
    playWarning: playWarning,
    playPraise: playPraise,
    playWin: playWin,
    playLose: playLose,
    speak: speak,
    stopSpeech: stopSpeech,
    hasSpeechSupport: hasSpeechSupport,
    setSoundEnabled: setSoundEnabled,
    setVoiceEnabled: setVoiceEnabled,
    isSoundEnabled: function () { return soundEnabled; },
    isVoiceEnabled: function () { return voiceEnabled; },
    _resetForTest: _resetForTest
  };
})(globalThis);
