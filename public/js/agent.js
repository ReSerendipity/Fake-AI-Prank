(function () {
  'use strict';

  const Nova = window.Nova;
  const socket = io();
  const tts = window.NovaTTS;
  const SESSION_KEY = 'nova.agent.session';
  const SAVED_KEY = 'nova.agent.saved';
  const SID_RE = /^[A-Za-z0-9_-]{6,64}$/;

  const state = {
    sessionId: null,
    messages: [],
    files: [],
    busy: false,
    restoreTried: false,
    messageEls: new Map(),
    typingEl: null,
    startedAt: new Map(),
  };

  const logEl = document.getElementById('agentLog');
  const fileCountEl = document.getElementById('fileCount');
  const inputEl = document.getElementById('agentInput');
  const formEl = document.getElementById('agentForm');
  const sendBtn = document.getElementById('agentSend');
  const newBtn = document.getElementById('newAgent');

  /* ---------------- 数据 ---------------- */

  function normalizeMessage(message) {
    return {
      id: message.id || 'local-' + Nova.uuid(),
      role: message.role === 'user' ? 'user' : 'assistant',
      text: message.text || '',
      reasoning: message.reasoning || '',
      toolCalls: Array.isArray(message.toolCalls) ? message.toolCalls : [],
      files: Array.isArray(message.files) ? message.files : [],
      scenarioId: message.scenarioId || null,
      streaming: Boolean(message.streaming),
      createdAt: Number(message.createdAt) || Date.now(),
      thinkMs: Number(message.thinkMs) || null,
    };
  }

  function loadSaved() {
    try {
      const raw = localStorage.getItem(SAVED_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || typeof data.sessionId !== 'string') return null;
      return {
        sessionId: data.sessionId,
        messages: Array.isArray(data.messages) ? data.messages.map(normalizeMessage) : [],
      };
    } catch (err) {
      return null;
    }
  }

  function save() {
    try {
      localStorage.setItem(SESSION_KEY, state.sessionId);
      localStorage.setItem(
        SAVED_KEY,
        JSON.stringify({ sessionId: state.sessionId, messages: state.messages })
      );
    } catch (err) {
      /* ignore */
    }
  }

  function findMessage(id) {
    return state.messages.find((message) => message.id === id) || null;
  }

  function collectFiles(messages) {
    let files = [];
    (messages || []).forEach((message) => {
      if (Array.isArray(message.files) && message.files.length > 0) {
        files = message.files;
      }
    });
    return files;
  }

  // 服务端不存前端测出来的思考耗时，换成服务端消息时按 id 继承
  function mergeThinkMs(messages) {
    const local = new Map(state.messages.map((message) => [message.id, message]));
    return messages.map(function (message) {
      const previous = local.get(message.id);
      if (previous && previous.thinkMs && !message.thinkMs) {
        message.thinkMs = previous.thinkMs;
      }
      return message;
    });
  }

  function findFile(path) {
    for (const message of state.messages) {
      for (const file of message.files || []) {
        if (file.path === path) return file;
      }
    }
    return null;
  }

  /* ---------------- 朗读（TTS） ---------------- */

  function ttsText(messageId) {
    const message = findMessage(messageId);
    return message ? message.text || '' : '';
  }

  /* 朗读按钮的挂载与状态同步已上提到 common.js（Nova.mountTtsButton / Nova.syncTtsState） */

  /* ---------------- 视图工具 ---------------- */

  function scrollLog(force) {
    const distance = logEl.scrollHeight - logEl.scrollTop - logEl.clientHeight;
    if (force || distance < 220) {
      logEl.scrollTop = logEl.scrollHeight;
    }
  }

  function updateComposer() {
    sendBtn.disabled = state.busy || !inputEl.value.trim();
  }

  function updateFileCount() {
    if (!fileCountEl) return;
    const count = state.files.length;
    fileCountEl.hidden = count === 0;
    fileCountEl.textContent = count + (count === 1 ? ' file' : ' files');
  }

  function thinkLabel(message) {
    if (message.streaming && !message.reasoning) return '正在思考…';
    if (message.streaming) return '思考中…';
    if (message.thinkMs) {
      const seconds = Math.max(0.3, message.thinkMs / 1000);
      return '已思考 ' + seconds.toFixed(1) + ' 秒';
    }
    return '已思考';
  }

  // 渲染原语统一由 common.js 提供（聊天页与 Agent 页共用，含超长文件降级）
  function toolHtml(tool) {
    return Nova.toolHtml(tool);
  }

  function fileHtml(file) {
    return Nova.fileHtml(file);
  }

  function filesHtml(message) {
    return Nova.filesHtml(message);
  }

  function thinkHtml(message) {
    return (
      '<details class="think' + (message.streaming ? ' running' : '') + '"' +
      (message.streaming ? ' open' : '') + '>' +
      '<summary class="think-head">' +
      '<span class="think-mark">✳</span>' +
      '<span class="think-label">' + thinkLabel(message) + '</span>' +
      '<span class="think-caret">⌄</span>' +
      '</summary>' +
      '<div class="think-body">' + Nova.esc(message.reasoning || '') + '</div>' +
      '</details>'
    );
  }

  /* ---------------- 渲染 ---------------- */

  function renderUser(message) {
    const element = document.createElement('div');
    element.className = 'line line-user';
    element.innerHTML =
      '<div class="user-block">' +
      '<span class="prompt-sign">›</span>' +
      '<div class="user-text">' +
      Nova.esc(message.text).replace(/\n/g, '<br>') +
      '</div>' +
      '</div>';
    return element;
  }

  function renderAssistant(message) {
    const root = document.createElement('div');
    root.className = 'line line-assistant' + (message.streaming ? ' streaming' : '');
    root.dataset.messageId = message.id;

    const hasReasoning = Boolean((message.reasoning || '').trim());
    const showThink = hasReasoning || message.streaming;

    root.innerHTML =
      (showThink ? thinkHtml(message) : '') +
      '<div class="tools"></div>' +
      '<div class="files"></div>' +
      '<div class="block block-answer"' + (message.text ? '' : ' hidden') + '>' +
      '<span class="bullet">●</span>' +
      '<div class="block-body"><div class="prose"></div></div>' +
      '</div>' +
      '<div class="line-tools"></div>';

    const refs = {
      root: root,
      think: root.querySelector('.think'),
      thinkLabelEl: root.querySelector('.think-label'),
      thinkBody: root.querySelector('.think-body'),
      tools: root.querySelector('.tools'),
      files: root.querySelector('.files'),
      answer: root.querySelector('.block-answer'),
      prose: root.querySelector('.prose'),
      tts: root.querySelector('.line-tools'),
    };

    refs.tools.innerHTML = (message.toolCalls || []).map(toolHtml).join('');
    refs.files.innerHTML = filesHtml(message);
    refs.files.hidden = !refs.files.innerHTML;

    if (message.streaming) {
      refs.prose.textContent = message.text || '';
    } else {
      refs.prose.innerHTML = Nova.md(message.text || '');
    }

    state.messageEls.set(message.id, refs);
    Nova.mountTtsButton(refs.tts, message, ttsText);
    return refs;
  }

  function threadEl() {
    let thread = logEl.querySelector('.agent-thread');
    if (!thread) {
      logEl.innerHTML = '<div class="agent-thread"></div>';
      thread = logEl.querySelector('.agent-thread');
    }
    return thread;
  }

  function renderEmpty() {
    const thread = threadEl();
    thread.innerHTML =
      '<div class="agent-empty">' +
      '<div class="welcome">' +
      '<div class="welcome-title"><span class="agent-mark">✻</span>Nova Code</div>' +
      '<p>我可以在当前项目里读文件、写代码、跑命令。描述一个任务，我会先想清楚，再一步步做出来。</p>' +
      '<div class="welcome-meta">~/project · Nova Code 1.0 · 5 个预置任务</div>' +
      '</div>' +
      '<div class="tips">' +
      '<p class="tips-label">试试这些</p>' +
      '<button class="tip" data-prompt="写一个 React 待办应用" type="button"><span class="prompt-sign">›</span><span>写一个 React 待办应用</span></button>' +
      '<button class="tip" data-prompt="写一个 Python 网页爬虫" type="button"><span class="prompt-sign">›</span><span>写一个 Python 网页爬虫</span></button>' +
      '<button class="tip" data-prompt="做一个贪吃蛇小游戏" type="button"><span class="prompt-sign">›</span><span>做一个贪吃蛇小游戏</span></button>' +
      '<button class="tip" data-prompt="写一个 Express REST API" type="button"><span class="prompt-sign">›</span><span>写一个 Express REST API</span></button>' +
      '<button class="tip" data-prompt="做一个产品落地页" type="button"><span class="prompt-sign">›</span><span>做一个产品落地页</span></button>' +
      '</div>' +
      '</div>';
  }

  function renderLog() {
    state.messageEls.clear();
    state.typingEl = null;
    logEl.innerHTML = '';

    if (state.messages.length === 0) {
      renderEmpty();
      return;
    }

    const thread = threadEl();
    state.messages.forEach(function (message) {
      if (message.role === 'user') {
        thread.appendChild(renderUser(message));
      } else {
        thread.appendChild(renderAssistant(message).root);
      }
    });

    scrollLog(true);
  }

  function removeTyping() {
    if (state.typingEl) {
      state.typingEl.remove();
      state.typingEl = null;
    }
    const existing = logEl.querySelector('.agent-typing-line');
    if (existing) existing.remove();
  }

  function showTyping() {
    removeTyping();
    const element = document.createElement('div');
    element.className = 'line agent-typing-line';
    element.innerHTML =
      '<div class="agent-typing">' +
      '<span class="think-mark">✳</span>' +
      '<span>正在规划…</span>' +
      '</div>';
    threadEl().appendChild(element);
    state.typingEl = element;
    scrollLog(true);
  }

  /* ---------------- 行为 ---------------- */

  function joinSession() {
    socket.emit('session:join', { sessionId: state.sessionId, mode: 'agent' });
  }

  function sendMessage(rawText) {
    if (state.busy) {
      Nova.toast('等它回复完再发…');
      return;
    }

    const text = String(rawText == null ? inputEl.value : rawText).trim();
    if (!text) return;

    if (tts) tts.stop();

    state.messages.push({
      id: 'local-' + Nova.uuid(),
      role: 'user',
      text: text,
      createdAt: Date.now(),
    });
    state.busy = true;

    inputEl.value = '';
    Nova.autosize(inputEl);
    updateComposer();
    renderLog();
    save();
    showTyping();

    socket.emit('user:message', { sessionId: state.sessionId, text: text }, function (result) {
      if (!result || !result.ok) {
        state.busy = false;
        removeTyping();
        updateComposer();
        Nova.toast((result && result.error) || '发送失败');
      }
    });
  }

  function newSession() {
    if (state.busy) return;
    if (tts) tts.stop();

    state.sessionId = Nova.uuid();
    state.messages = [];
    state.files = [];
    state.busy = false;
    state.restoreTried = false;
    state.startedAt.clear();
    state.messageEls.clear();
    localStorage.setItem(SESSION_KEY, state.sessionId);
    save();
    history.replaceState(null, '', '/agent');
    joinSession();
    renderLog();
    updateFileCount();
    updateComposer();
    inputEl.focus();
  }

  /* ---------------- 复制 / 下载 ---------------- */

  logEl.addEventListener('click', function (event) {
    const copyBtn = event.target.closest('[data-copy-file]');
    if (copyBtn) {
      const file = findFile(copyBtn.dataset.copyFile);
      if (!file) return;
      Nova.copyText(file.code || '').then(function (ok) {
        Nova.toast(ok ? '已复制 ' + file.path : '复制失败');
      });
      return;
    }

    const downloadBtn = event.target.closest('[data-download-file]');
    if (downloadBtn) {
      const file = findFile(downloadBtn.dataset.downloadFile);
      if (!file) return;
      const blob = new Blob([file.code || ''], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = String(file.path).split('/').pop() || 'file.txt';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 1000);
      return;
    }

    const tip = event.target.closest('.tip');
    if (tip) {
      sendMessage(tip.dataset.prompt || '');
    }
  });

  /* ---------------- socket ---------------- */

  socket.on('connect', function () {
    joinSession();
  });

  socket.on('session:state', function (session) {
    if (!session || session.id !== state.sessionId) return;

    if (Array.isArray(session.messages) && session.messages.length > 0) {
      state.messages = mergeThinkMs(session.messages.map(normalizeMessage));
      state.restoreTried = false;
    } else if (state.messages.length > 0 && !state.restoreTried) {
      state.restoreTried = true;
      socket.emit(
        'session:restore',
        { sessionId: state.sessionId, messages: state.messages },
        function (result) {
          if (!result || !result.ok) return;
          if (result.count > 0 && Array.isArray(result.messages)) {
            state.messages = mergeThinkMs(result.messages.map(normalizeMessage));
            state.files = collectFiles(state.messages);
            state.busy = state.messages.some(
              (message) => message.role === 'assistant' && message.streaming
            );
            renderLog();
            updateFileCount();
            updateComposer();
            save();
          }
        }
      );
    }

    const files = collectFiles(state.messages);
    if (files.length > 0) state.files = files;

    state.busy = state.messages.some(
      (message) => message.role === 'assistant' && message.streaming
    );

    renderLog();
    updateFileCount();
    updateComposer();
    save();
  });

  socket.on('assistant:start', function (payload) {
    if (payload.sessionId !== state.sessionId) return;
    const message = normalizeMessage(payload.message || {});
    if (!state.messages.some((item) => item.id === message.id)) {
      state.messages.push(message);
    }
    state.startedAt.set(message.id, Date.now());
    state.busy = true;

    removeTyping();

    const thread = threadEl();
    if (thread.querySelector('.agent-empty')) thread.innerHTML = '';
    thread.appendChild(renderAssistant(message).root);

    scrollLog(true);
    updateComposer();
    save();
  });

  socket.on('assistant:phase', function (payload) {
    if (payload.sessionId !== state.sessionId) return;
    if (payload.phase === 'tools') removeTyping();
  });

  socket.on('assistant:reasoning_delta', function (payload) {
    if (payload.sessionId !== state.sessionId) return;
    const message = findMessage(payload.messageId);
    if (!message) return;

    message.reasoning = (message.reasoning || '') + (payload.delta || '');
    message.streaming = true;

    const refs = state.messageEls.get(message.id);
    if (!refs) return;

    if (refs.think) {
      refs.think.classList.add('running');
      refs.think.open = true;
      if (refs.thinkBody) refs.thinkBody.textContent = message.reasoning;
      if (refs.thinkLabelEl) refs.thinkLabelEl.textContent = '思考中…';
    }
    scrollLog();
  });

  socket.on('assistant:reasoning_done', function (payload) {
    if (payload.sessionId !== state.sessionId) return;
    const message = findMessage(payload.messageId);
    const started = state.startedAt.get(payload.messageId);
    if (message && started && !message.thinkMs) {
      message.thinkMs = Date.now() - started;
    }

    const refs = state.messageEls.get(payload.messageId);
    if (!refs || !refs.think) return;
    refs.think.classList.remove('running');
    refs.think.open = false;
    if (refs.thinkLabelEl) {
      refs.thinkLabelEl.textContent = message ? thinkLabel(message) : '已思考';
    }
  });

  socket.on('agent:tool_start', function (payload) {
    if (payload.sessionId !== state.sessionId) return;
    const message = findMessage(payload.messageId);
    if (!message || !payload.tool) return;

    if (!message.toolCalls.some((tool) => tool.id === payload.tool.id)) {
      message.toolCalls.push(payload.tool);
    }

    const refs = state.messageEls.get(message.id);
    if (refs) {
      refs.tools.innerHTML = message.toolCalls.map(toolHtml).join('');
      scrollLog();
    }
  });

  socket.on('agent:tool_done', function (payload) {
    if (payload.sessionId !== state.sessionId) return;
    const message = findMessage(payload.messageId);
    if (!message || !payload.tool) return;

    const index = message.toolCalls.findIndex((tool) => tool.id === payload.tool.id);
    if (index >= 0) {
      message.toolCalls[index] = payload.tool;
    } else {
      message.toolCalls.push(payload.tool);
    }

    const refs = state.messageEls.get(message.id);
    if (refs) {
      refs.tools.innerHTML = message.toolCalls.map(toolHtml).join('');
      scrollLog();
    }
  });

  socket.on('agent:files', function (payload) {
    if (payload.sessionId !== state.sessionId) return;
    if (!Array.isArray(payload.files) || payload.files.length === 0) return;

    const message = findMessage(payload.messageId);
    if (message) message.files = payload.files;

    state.files = payload.files;
    updateFileCount();

    const refs = message ? state.messageEls.get(message.id) : null;
    if (refs && refs.files) {
      refs.files.innerHTML = filesHtml(message);
      refs.files.hidden = !refs.files.innerHTML;
      scrollLog();
    }

    save();
  });

  socket.on('assistant:answer_delta', function (payload) {
    if (payload.sessionId !== state.sessionId) return;
    const message = findMessage(payload.messageId);
    if (!message) return;

    message.text = (message.text || '') + (payload.delta || '');
    message.streaming = true;

    removeTyping();
    const refs = state.messageEls.get(message.id);
    if (refs) {
      refs.root.classList.add('streaming');
      if (refs.answer) refs.answer.hidden = false;
      if (refs.think) {
        refs.think.classList.remove('running');
        refs.think.open = false;
        if (refs.thinkLabelEl) refs.thinkLabelEl.textContent = thinkLabel(message);
      }
      refs.prose.style.whiteSpace = 'pre-wrap';
      refs.prose.textContent = message.text;
      if (refs.tts) refs.tts.innerHTML = '';
      scrollLog();
    }
  });

  socket.on('assistant:done', function (payload) {
    if (payload.sessionId !== state.sessionId) return;
    if (!payload.message) return;

    const message = normalizeMessage(payload.message);
    message.streaming = false;

    const index = state.messages.findIndex((item) => item.id === message.id);
    const previous = index >= 0 ? state.messages[index] : null;
    // 服务端不知道前端测出来的思考耗时，这里沿用本地记录
    if (previous && previous.thinkMs) message.thinkMs = previous.thinkMs;

    const started = state.startedAt.get(message.id);
    if (!message.thinkMs && started) message.thinkMs = Date.now() - started;
    state.startedAt.delete(message.id);

    if (index >= 0) {
      state.messages[index] = message;
    } else {
      state.messages.push(message);
    }

    state.busy = false;
    removeTyping();

    const refs = state.messageEls.get(message.id);
    if (refs) {
      refs.root.classList.remove('streaming');
      if (refs.think) {
        refs.think.classList.remove('running');
        refs.think.open = false;
        if (refs.thinkLabelEl) refs.thinkLabelEl.textContent = thinkLabel(message);
        if (refs.thinkBody) refs.thinkBody.textContent = message.reasoning || '';
      }
      refs.tools.innerHTML = (message.toolCalls || []).map(toolHtml).join('');
      refs.answer.hidden = !message.text;
      refs.prose.style.whiteSpace = '';
      refs.prose.innerHTML = Nova.md(message.text || '');
      refs.files.innerHTML = filesHtml(message);
      refs.files.hidden = !refs.files.innerHTML;
      Nova.mountTtsButton(refs.tts, message, ttsText);
      scrollLog();
    }

    // 自动朗读：只读 answer 正文
    if (window.NovaTTS) {
      window.NovaTTS.autoSpeak(message.id, message.text || '');
    }

    const files = collectFiles(state.messages);
    if (files.length > 0) {
      state.files = files;
      updateFileCount();
    }

    updateComposer();
    save();
  });

  socket.on('assistant:error', function (payload) {
    if (payload.sessionId !== state.sessionId) return;
    state.busy = false;
    removeTyping();
    updateComposer();
    Nova.toast(payload.error || '运行失败');
  });

  socket.on('session:resynced', function (payload) {
    const session = payload && payload.session;
    if (!session || session.id !== state.sessionId) return;
    if (tts) tts.stop();
    state.messages = Array.isArray(session.messages)
      ? session.messages.map(normalizeMessage)
      : [];
    state.files = collectFiles(state.messages);
    state.busy = false;
    renderLog();
    updateFileCount();
    updateComposer();
    save();
  });

  socket.on('session:reset', function (payload) {
    if (payload.sessionId !== state.sessionId) return;
    if (tts) tts.stop();
    state.messages = [];
    state.files = [];
    state.busy = false;
    state.restoreTried = false;
    state.startedAt.clear();
    renderLog();
    updateFileCount();
    updateComposer();
    save();
  });

  /* ---------------- 输入 ---------------- */

  formEl.addEventListener('submit', function (event) {
    event.preventDefault();
    sendMessage();
  });

  inputEl.addEventListener('input', function () {
    Nova.autosize(inputEl);
    updateComposer();
  });

  inputEl.addEventListener('keydown', function (event) {
    if (event.key !== 'Enter' || event.shiftKey) return;
    if (inputEl.dataset.composing === '1' || event.isComposing) return;
    event.preventDefault();
    sendMessage();
  });

  newBtn.addEventListener('click', newSession);

  window.addEventListener('beforeunload', save);

  /* ---------------- init ---------------- */

  if (tts) {
    tts.onChange(function (info) {
      Nova.syncTtsState(info, logEl);
    });
    tts.mountControl(document.getElementById('ttsAuto'));
  }

  (function init() {
    const saved = loadSaved();
    const params = new URLSearchParams(window.location.search);
    const urlSid = params.get('sid');

    let sessionId = SID_RE.test(urlSid || '') ? urlSid : saved && saved.sessionId;
    if (!SID_RE.test(sessionId || '')) sessionId = Nova.uuid();

    state.sessionId = sessionId;
    localStorage.setItem(SESSION_KEY, sessionId);

    if (saved && saved.sessionId === sessionId) {
      state.messages = saved.messages;
      state.files = collectFiles(saved.messages);
    }

    renderLog();
    updateFileCount();
    updateComposer();
    joinSession();
    inputEl.focus();
  })();
})();
