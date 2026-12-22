(function () {
  'use strict';

  /**
   * TTS 朗读（speechSynthesis，零依赖）。
   *
   * 对外 API（挂在 window.NovaTTS）：
   *   available()            是否可用（没有语音合成 / 没有语音包 → false）
   *   speak(id, text)        朗读一段文本，id 用来标记“正在朗读哪一条”
   *   stop()                 停止当前朗读
   *   toggle(id, text)       点一下朗读 / 再点一下停止
   *   autoEnabled() / setAuto(flag)   全局自动朗读开关（localStorage 记忆）
   *   autoSpeak(id, text)    仅在开关打开时朗读（assistant:done 用）
   *   onChange(fn)           朗读状态变化回调（页面用它切换按钮样式）
   *   mountControl(el)       绑定顶栏/侧栏的 🔊 开关
   *
   * 降级：没有 speechSynthesis、没有语音包、浏览器抛异常 → 静默失败，
   *       并在 <html> 上挂 .no-tts，CSS 负责把朗读按钮藏起来。
   */

  const synth = window.speechSynthesis;
  const Utterance = window.SpeechSynthesisUtterance;
  // 语速常量：本阶段写死，后续要暴露到设置时改这里
  const UTTER_RATE = 1.0;
  const AUTO_KEY = 'nova.tts.auto';
  // 优先挑中文女声（不同平台的语音名不一样，命中一个就够）
  const FEMALE_HINTS = [
    'xiaoxiao',
    'xiaoyi',
    'xiaomo',
    'xiaoxuan',
    'huihui',
    'yaoyao',
    'tingting',
    'mei-jia',
    'meijia',
    'female',
    '女',
  ];
  const ZH_PREFIXES = ['zh-cn', 'zh_cn', 'zh-hans', 'cmn', 'zh'];

  const state = {
    currentId: null,
    voices: [],
    listener: null,
    control: null,
    watchdog: null,
  };

  function supported() {
    return Boolean(synth && typeof Utterance === 'function');
  }

  function refreshVoices() {
    if (!supported()) {
      state.voices = [];
      return state.voices;
    }
    try {
      state.voices = synth.getVoices() || [];
    } catch (err) {
      state.voices = [];
    }
    return state.voices;
  }

  function zhScore(voice) {
    const lang = String((voice && voice.lang) || '').toLowerCase().replace(/_/g, '-');
    if (!lang) return -1;
    if (lang.indexOf('zh-cn') === 0 || lang.indexOf('zh-hans') === 0) return 3;
    if (lang.indexOf('cmn') === 0) return 3;
    if (lang.indexOf('zh') === 0) return 2;
    return -1;
  }

  function femaleScore(voice) {
    const name = String((voice && voice.name) || '').toLowerCase();
    for (let index = 0; index < FEMALE_HINTS.length; index += 1) {
      if (name.indexOf(FEMALE_HINTS[index]) !== -1) return 1;
    }
    return 0;
  }

  /** 优先中文（zh-CN）女声，其次任意中文，最后默认语音。 */
  function pickVoice() {
    const voices = refreshVoices();
    let best = null;
    let bestScore = -1;

    voices.forEach(function (voice) {
      const score = zhScore(voice);
      if (score < 0) return;
      const total = score * 10 + femaleScore(voice);
      if (total > bestScore) {
        best = voice;
        bestScore = total;
      }
    });

    return best;
  }

  function available() {
    if (!supported()) return false;
    const voices = refreshVoices();
    // 有的浏览器 getVoices() 一开始是空数组，等 voiceschanged 再判断
    return voices.length > 0;
  }

  function autoEnabled() {
    try {
      return localStorage.getItem(AUTO_KEY) === '1';
    } catch (err) {
      return false;
    }
  }

  function notify() {
    const info = { id: state.currentId, speaking: Boolean(state.currentId) };
    if (state.control) paintControl();
    if (typeof state.listener === 'function') {
      try {
        state.listener(info);
      } catch (err) {
        /* 页面回调出错不能影响朗读 */
      }
    }
  }

  function clearWatchdog() {
    if (state.watchdog) {
      clearTimeout(state.watchdog);
      state.watchdog = null;
    }
  }

  function finish(id) {
    if (id && state.currentId && state.currentId !== id) return;
    state.currentId = null;
    clearWatchdog();
    notify();
  }

  function stop() {
    const had = Boolean(state.currentId);
    state.currentId = null;
    clearWatchdog();
    if (supported()) {
      try {
        synth.cancel();
      } catch (err) {
        /* 忽略：有的浏览器在没有语音时 cancel 会抛 */
      }
    }
    if (had) notify();
  }

  function speak(id, text, options) {
    const body = String(text == null ? '' : text).trim();
    if (!supported() || !body) return false;

    stop();

    let utterance = null;
    try {
      utterance = new Utterance(body);
    } catch (err) {
      return false;
    }

    utterance.lang = 'zh-CN';
    utterance.rate = (options && options.rate) || UTTER_RATE;
    utterance.pitch = 1;
    utterance.volume = 1;

    const voice = pickVoice();
    if (voice) utterance.voice = voice;

    const token = id == null ? null : String(id);
    state.currentId = token;

    utterance.onend = function () {
      finish(token);
    };
    utterance.onerror = function () {
      finish(token);
    };

    try {
      synth.speak(utterance);
    } catch (err) {
      state.currentId = null;
      notify();
      return false;
    }

    notify();

    // 兜底：某些浏览器不会触发 onend（被策略拦截 / 语音包缺失），
    // 800ms 后确认确实没在说话就复位状态，避免按钮一直卡在“停止”。
    clearWatchdog();
    state.watchdog = setTimeout(function () {
      state.watchdog = null;
      if (!state.currentId) return;
      let speaking = false;
      try {
        speaking = Boolean(synth.speaking || synth.pending);
      } catch (err) {
        speaking = false;
      }
      if (!speaking) finish(token);
    }, 800);
    if (state.watchdog && typeof state.watchdog.unref === 'function') state.watchdog.unref();

    return true;
  }

  function toggle(id, text) {
    const token = id == null ? null : String(id);
    if (state.currentId && state.currentId === token) {
      stop();
      return false;
    }
    return speak(token, text);
  }

  function setAuto(value) {
    const on = Boolean(value);
    try {
      if (on) localStorage.setItem(AUTO_KEY, '1');
      else localStorage.setItem(AUTO_KEY, '0');
    } catch (err) {
      /* 隐私模式下 localStorage 可能不可写 */
    }
    paintControl();
    return on;
  }

  function autoSpeak(id, text) {
    if (!autoEnabled()) return false;
    return speak(id, text);
  }

  function onChange(fn) {
    state.listener = typeof fn === 'function' ? fn : null;
    if (state.listener) state.listener({ id: state.currentId, speaking: Boolean(state.currentId) });
  }

  function paintControl() {
    const control = state.control;
    if (!control) return;
    const ready = available();
    control.hidden = !ready;
    const on = autoEnabled();
    control.setAttribute('aria-pressed', on ? 'true' : 'false');
    control.classList.toggle('on', on);
    control.title = on ? '自动朗读：开' : '自动朗读：关';
  }

  function mountControl(element) {
    if (!element) return;
    state.control = element;
    element.addEventListener('click', function () {
      const on = setAuto(!autoEnabled());
      if (window.Nova && typeof window.Nova.toast === 'function') {
        window.Nova.toast(on ? '已开启自动朗读' : '已关闭自动朗读');
      }
    });
    paintControl();
  }

  function markRoot() {
    const ready = available();
    document.documentElement.classList.toggle('no-tts', !ready);
    return ready;
  }

  if (supported()) {
    refreshVoices();
    markRoot();
    paintControl();
    try {
      // 语音包通常是异步加载的（Chrome），加载完再刷新一次可用性
      synth.addEventListener('voiceschanged', function () {
        refreshVoices();
        markRoot();
        paintControl();
        notify();
      });
    } catch (err) {
      /* 老浏览器没有 addEventListener，用 onvoiceschanged 兜底 */
      synth.onvoiceschanged = function () {
        refreshVoices();
        markRoot();
        paintControl();
        notify();
      };
    }
  } else {
    markRoot();
  }

  window.NovaTTS = {
    available: available,
    speak: speak,
    stop: stop,
    toggle: toggle,
    autoEnabled: autoEnabled,
    setAuto: setAuto,
    autoSpeak: autoSpeak,
    onChange: onChange,
    mountControl: mountControl,
    pickVoice: pickVoice,
    speakingId: function () {
      return state.currentId;
    },
    RATE: UTTER_RATE,
  };
})();
