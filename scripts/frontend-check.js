'use strict';

/**
 * 前端模块降级路径验证（无头/无浏览器环境下的最小 DOM 桩）。
 * 只验证 public/js/voice.js 与 public/js/tts.js 在不支持 / 支持 两种环境下的行为，
 * 不涉及 chat.js / agent.js（它们依赖 socket.io 与完整页面）。
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const VOICE = fs.readFileSync(path.join(ROOT, 'public', 'js', 'voice.js'), 'utf8');
const TTS = fs.readFileSync(path.join(ROOT, 'public', 'js', 'tts.js'), 'utf8');

function makeClassList() {
  const set = new Set();
  return {
    add: (c) => set.add(c),
    remove: (c) => set.delete(c),
    contains: (c) => set.has(c),
    toggle: (c, on) => {
      const next = on === undefined ? !set.has(c) : Boolean(on);
      if (next) set.add(c);
      else set.delete(c);
      return next;
    },
    _set: set,
  };
}

function makeEl(extra) {
  const listeners = new Map();
  const el = {
    hidden: false,
    title: '',
    value: '',
    textContent: '',
    innerHTML: '',
    dataset: {},
    classList: makeClassList(),
    attributes: {},
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    fire(type, event) {
      const payload = event || {};
      if (typeof payload.preventDefault !== 'function') payload.preventDefault = function () {};
      (listeners.get(type) || []).forEach((fn) => fn(payload));
    },
    setAttribute(name, value) {
      el.attributes[name] = value;
    },
    getAttribute(name) {
      return el.attributes[name];
    },
    dispatchEvent() {},
    setSelectionRange() {},
    focus() {},
    remove() {},
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
  };
  return Object.assign(el, extra || {});
}

function makeDocument(selectorMap) {
  return {
    readyState: 'complete',
    documentElement: makeEl(),
    querySelector(selector) {
      return selectorMap[selector] || null;
    },
    querySelectorAll() {
      return [];
    },
    addEventListener() {},
    createElement() {
      return makeEl();
    },
    body: makeEl(),
  };
}

function makeStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    _map: map,
  };
}

function makeContext(window, document, localStorage) {
  const sandbox = {
    window,
    document,
    localStorage,
    Event: function Event(type) {
      this.type = type;
    },
    setTimeout,
    clearTimeout,
    console,
  };
  sandbox.window = window;
  sandbox.globalThis = sandbox;
  return vm.createContext(sandbox);
}

let failed = 0;
function check(label, ok) {
  if (!ok) failed += 1;
  console.log((ok ? '  PASS ' : '  FAIL ') + label);
}

/* ---------------- 1. voice.js：浏览器不支持 ---------------- */
(function voiceUnsupported() {
  const button = makeEl({ hidden: true });
  const input = makeEl();
  const document = makeDocument({
    '[data-voice-btn]': button,
    '[data-voice-input]': input,
  });
  const toast = [];
  const window = {
    Nova: { toast: (text) => toast.push(text) },
    // 没有 SpeechRecognition / webkitSpeechRecognition
  };
  const context = makeContext(window, document, makeStorage());

  let threw = null;
  try {
    vm.runInContext(VOICE, context);
  } catch (err) {
    threw = err;
  }

  check('voice.js 无 Web Speech 时不抛异常', threw === null);
  check('voice.js 无 Web Speech 时按钮保持 hidden', button.hidden === true);
  button.fire('click');
  check('voice.js 无 Web Speech 时点击无副作用', input.value === '' && toast.length === 0);
})();

/* ---------------- 2. voice.js：支持 Web Speech ---------------- */
(function voiceSupported() {
  const button = makeEl({ hidden: true });
  const input = makeEl({ value: '已有内容' });
  const document = makeDocument({
    '[data-voice-btn]': button,
    '[data-voice-input]': input,
  });
  const toast = [];
  const instances = [];

  class FakeSR {
    constructor() {
      instances.push(this);
    }
    start() {
      this.started = true;
    }
    stop() {
      this.stopped = true;
      if (this.onend) this.onend();
    }
    abort() {}
  }

  const window = {
    SpeechRecognition: FakeSR,
    Nova: { toast: (text) => toast.push(text) },
  };
  const context = makeContext(window, document, makeStorage());

  let threw = null;
  try {
    vm.runInContext(VOICE, context);
  } catch (err) {
    threw = err;
  }

  check('voice.js 支持 Web Speech 时无异常', threw === null);
  check('voice.js 支持时按钮显示', button.hidden === false);

  button.fire('click');
  check('voice.js 点击后开始录音（class=listening）', button.classList.contains('listening'));
  check('voice.js 录音时 aria-pressed=true', button.getAttribute('aria-pressed') === 'true');

  const recognition = instances[0];
  check('voice.js 识别参数 lang=zh-CN', recognition && recognition.lang === 'zh-CN');
  check('voice.js 识别参数 interimResults=true', recognition && recognition.interimResults === true);
  check('voice.js 识别参数 continuous=false', recognition && recognition.continuous === false);

  recognition.onresult({
    resultIndex: 0,
    results: [
      Object.assign([{ transcript: '今天天气' }], { isFinal: false }),
    ],
  });
  check('voice.js interim 结果实时回填', input.value === '已有内容今天天气');

  recognition.onresult({
    resultIndex: 0,
    results: [
      Object.assign([{ transcript: '今天天气不错' }], { isFinal: true }),
    ],
  });
  check('voice.js final 结果拼在已有内容后', input.value === '已有内容今天天气不错');

  recognition.onend();
  check('voice.js 识别结束恢复按钮', button.classList.contains('listening') === false);
  check('voice.js 识别结束保留文本', input.value === '已有内容今天天气不错');
  check('voice.js 正常结束不提示错误', toast.length === 0);

  // 权限被拒绝
  button.fire('click');
  const second = instances[0];
  second.onerror({ error: 'not-allowed' });
  second.onend();
  check('voice.js NotAllowedError 提示需要麦克风权限', toast.indexOf('需要麦克风权限') !== -1);

  // 没听清
  button.fire('click');
  second.onerror({ error: 'no-speech' });
  second.onend();
  check('voice.js no-speech 提示没听清', toast.some((text) => text.indexOf('没听清') !== -1));
  check(
    'voice.js 识别失败不破坏已有输入',
    input.value.indexOf('已有内容') === 0
  );
})();

/* ---------------- 3. tts.js：没有 speechSynthesis ---------------- */
(function ttsUnsupported() {
  const document = makeDocument({});
  const window = { Nova: { toast: () => {} } };
  const context = makeContext(window, document, makeStorage());

  let threw = null;
  try {
    vm.runInContext(TTS, context);
  } catch (err) {
    threw = err;
  }

  check('tts.js 无 speechSynthesis 时不抛异常', threw === null);
  check('tts.js 无合成器时 available=false', window.NovaTTS.available() === false);
  check('tts.js 无合成器时挂上 no-tts 类', document.documentElement.classList.contains('no-tts'));
  let spoke = null;
  try {
    spoke = window.NovaTTS.speak('m1', '你好');
  } catch (err) {
    spoke = 'threw';
  }
  check('tts.js 无合成器时 speak 静默返回 false', spoke === false);
  check('tts.js 无合成器时 stop 不抛异常', (function () {
    try {
      window.NovaTTS.stop();
      return true;
    } catch (err) {
      return false;
    }
  })());
})();

/* ---------------- 4. tts.js：有 speechSynthesis ---------------- */
(function ttsSupported() {
  const document = makeDocument({});
  const storage = makeStorage();
  const utterances = [];
  const toasts = [];

  class FakeUtterance {
    constructor(text) {
      this.text = text;
      this.rate = 1;
      this.pitch = 1;
      this.volume = 1;
      this.voice = null;
    }
  }

  const voices = [
    { name: 'Microsoft David', lang: 'en-US' },
    { name: 'Microsoft Huihui', lang: 'zh-CN' },
    { name: 'Google 普通话（中国大陆）', lang: 'zh-CN' },
  ];

  const synth = {
    speaking: false,
    pending: false,
    listeners: {},
    getVoices: () => voices,
    speak(utterance) {
      utterances.push(utterance);
      synth.speaking = true;
    },
    cancel() {
      synth.speaking = false;
    },
    addEventListener(type, fn) {
      synth.listeners[type] = fn;
    },
  };

  const window = {
    speechSynthesis: synth,
    SpeechSynthesisUtterance: FakeUtterance,
    Nova: { toast: (text) => toasts.push(text) },
  };
  const context = makeContext(window, document, storage);

  let threw = null;
  try {
    vm.runInContext(TTS, context);
  } catch (err) {
    threw = err;
  }

  const tts = window.NovaTTS;
  check('tts.js 有合成器时不抛异常', threw === null);
  check('tts.js 有中文语音包时 available=true', tts.available() === true);
  check('tts.js 有语音包时不挂 no-tts', document.documentElement.classList.contains('no-tts') === false);
  check('tts.js pickVoice 命中中文语音', tts.pickVoice() && tts.pickVoice().lang === 'zh-CN');

  let changes = 0;
  tts.onChange(() => {
    changes += 1;
  });

  const ok = tts.speak('m1', '你好，我是 Nova。');
  check('tts.js speak 返回 true', ok === true);
  check('tts.js speak 生成一条 utterance', utterances.length === 1);
  check('tts.js utterance.lang=zh-CN', utterances[0].lang === 'zh-CN');
  check('tts.js 语速常量 1.0', utterances[0].rate === 1);
  check('tts.js speakingId 标记当前消息', tts.speakingId() === 'm1');
  check('tts.js 状态变化回调被触发', changes >= 1);

  if (utterances[0].onend) utterances[0].onend();
  check('tts.js 朗读结束后清理状态', tts.speakingId() === null);

  // 思考链/工具内容不应被朗读：speak 只接收传入的文本
  tts.speak('m2', '   ');
  check('tts.js 空白文本不朗读', utterances.length === 1);

  // 自动朗读开关
  check('tts.js 默认不自动朗读', tts.autoEnabled() === false);
  tts.setAuto(true);
  check('tts.js setAuto 写入 localStorage', storage.getItem('nova.tts.auto') === '1');
  check('tts.js 开启后 autoSpeak 生效', tts.autoSpeak('m3', '自动朗读测试') === true);
  if (utterances[utterances.length - 1].onend) utterances[utterances.length - 1].onend();
  tts.setAuto(false);
  const before = utterances.length;
  check('tts.js 关闭后 autoSpeak 不朗读', tts.autoSpeak('m4', '不应该读') === false && utterances.length === before);

  // toggle：再点一次停止
  tts.toggle('m5', '切换测试');
  const counting = tts.toggle('m5', '切换测试');
  check('tts.js toggle 第二次点击停止', counting === false && tts.speakingId() === null);

  // 顶栏开关挂载
  const control = makeEl({ hidden: true });
  tts.mountControl(control);
  check('tts.js mountControl 显示开关', control.hidden === false);
  control.fire('click');
  check('tts.js 点击开关切到开启', control.getAttribute('aria-pressed') === 'true');
  control.fire('click');
  check('tts.js 再点一次切到关闭', control.getAttribute('aria-pressed') === 'false');
})();

console.log('');
if (failed > 0) {
  console.log('FAILED: ' + failed + ' 项');
  process.exit(1);
}
console.log('前端降级路径全部通过。');
setTimeout(() => process.exit(0), 900);
