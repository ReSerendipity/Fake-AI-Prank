(function () {
  'use strict';

  const Nova = window.Nova;
  const socket = io();
  const tts = window.NovaTTS;
  const STORAGE_KEY = 'nova.chats.v1';
  const ACTIVE_KEY = 'nova.active.chat';
  const MODEL_KEY = 'nova.model';
  const SID_RE = /^[A-Za-z0-9_-]{6,64}$/;

  const state = {
    chats: loadChats(),
    activeId: null,
    model: localStorage.getItem(MODEL_KEY) || 'Nova 4.0',
    messageEls: new Map(),
    typingEl: null,
  };

  const messagesEl = document.getElementById('messages');
  const historyEl = document.getElementById('history');
  const inputEl = document.getElementById('input');
  const composerEl = document.getElementById('composer');
  const sendBtn = document.getElementById('sendBtn');
  const sidebarEl = document.getElementById('sidebar');
  const menuBtn = document.getElementById('menuBtn');
  const sidebarClose = document.getElementById('sidebarClose');
  const modelPill = document.getElementById('modelPill');
  const modelName = document.getElementById('modelName');
  const modelMenu = document.getElementById('modelMenu');
  const statusDot = document.getElementById('statusDot');
  const connText = document.getElementById('connText');
  const emptyTemplate = document.getElementById('emptyTemplate');

  function loadChats() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const list = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(list)) return [];

      return list
        .filter((chat) => chat && typeof chat.id === 'string' && SID_RE.test(chat.id))
        .map((chat) => ({
          id: chat.id,
          title: chat.title || '新对话',
          mode: chat.mode === 'agent' ? 'agent' : chat.mode === 'human' ? 'human' : 'chat',
          createdAt: Number(chat.createdAt) || Date.now(),
          updatedAt: Number(chat.updatedAt) || Date.now(),
          messages: Array.isArray(chat.messages) ? chat.messages.map(normalizeMessage) : [],
          busy: false,
          restoreTried: false,
        }));
    } catch (err) {
      return [];
    }
  }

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
    };
  }

  function saveChats() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.chats));
      localStorage.setItem(ACTIVE_KEY, state.activeId || '');
    } catch (err) {
      /* localStorage 满了就算了 */
    }
  }

  function ensureChat(id, mode) {
    let chat = state.chats.find((item) => item.id === id);
    if (!chat) {
      chat = {
        id: id,
        title: '新对话',
        mode: mode === 'agent' ? 'agent' : mode === 'human' ? 'human' : 'chat',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        messages: [],
        busy: false,
        restoreTried: false,
      };
      state.chats.unshift(chat);
    }
    return chat;
  }

  function activeChat() {
    return state.chats.find((chat) => chat.id === state.activeId) || null;
  }

  function findChat(id) {
    return state.chats.find((chat) => chat.id === id) || null;
  }

  function findMessage(chatId, messageId) {
    const chat = findChat(chatId);
    if (!chat) return null;
    return chat.messages.find((message) => message.id === messageId) || null;
  }

  function mergeMessages(local, remote) {
    const map = new Map();
    (local || []).forEach((message) => map.set(message.id, message));
    (remote || []).forEach((message) => map.set(message.id, message));
    return Array.from(map.values()).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  }

  function messageKey(chatId, messageId) {
    return chatId + ':' + messageId;
  }

  function renderExtras(refs, message) {
    if (!refs || !message) return;
    if (refs.blocks) {
      refs.blocks.innerHTML = (message.toolCalls || []).map(Nova.toolHtml).join('');
    }
    if (refs.files) {
      refs.files.innerHTML = Nova.filesHtml(message);
    }
  }

  function upsertTool(message, tool) {
    if (!message || !tool) return;
    if (!Array.isArray(message.toolCalls)) message.toolCalls = [];
    const id = String(tool.id || '');
    const index = id
      ? message.toolCalls.findIndex((item) => String((item && item.id) || '') === id)
      : -1;
    if (index < 0) {
      message.toolCalls.push(tool);
      return message.toolCalls.length - 1;
    }
    message.toolCalls[index] = Object.assign({}, message.toolCalls[index], tool);
    return index;
  }

  function findFileByPath(path) {
    const target = String(path || '');
    for (const chat of state.chats) {
      for (const message of chat.messages) {
        const file = (message.files || []).find(
          (item) => String((item && item.path) || '') === target
        );
        if (file) return file;
      }
    }
    return null;
  }

  function handleAgentTool(payload) {
    if (!payload || !payload.messageId) return;
    const message = findMessage(payload.sessionId, payload.messageId);
    if (!message) return;
    upsertTool(message, payload.tool);
    message.streaming = true;
    saveChats();
    if (payload.sessionId !== state.activeId) return;
    const refs = state.messageEls.get(messageKey(payload.sessionId, payload.messageId));
    if (refs) {
      renderExtras(refs, message);
      scrollBottom();
    }
  }

  function join(chat) {
    if (!chat) return;
    socket.emit('session:join', {
      sessionId: chat.id,
      mode: chat.mode || 'chat',
    });
  }

  function setConnection(connected) {
    statusDot.classList.toggle('off', !connected);
    connText.textContent = connected ? '已连接' : '已断开';
  }

  function scrollBottom(force) {
    const distance = messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight;
    if (force || distance < 180) {
      messagesEl.scrollTop = messagesEl.scrollHeight;
    }
  }

  function updateComposer() {
    const chat = activeChat();
    sendBtn.disabled = !chat || chat.busy || !inputEl.value.trim();
  }

  function updateOnline(n) {
    const el = document.getElementById('onlineCount');
    if (!el) return;
    if (n < 0) n = 0;
    el.textContent = n + ' 人在线';
  }

  function renderHistory() {
    const sorted = state.chats.slice().sort((a, b) => b.updatedAt - a.updatedAt);
    historyEl.innerHTML = '<div class="history-label">最近对话</div>';

    sorted.forEach((chat) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'history-item' + (chat.id === state.activeId ? ' active' : '');
      button.dataset.id = chat.id;
      button.innerHTML =
        '<span class="history-title">' +
        Nova.esc(chat.title || '新对话') +
        '</span><span class="history-time">' +
        Nova.timeAgo(chat.updatedAt) +
        '</span>';
      historyEl.appendChild(button);
    });
  }

  function removeTyping() {
    if (state.typingEl) {
      state.typingEl.remove();
      state.typingEl = null;
    }
    const existing = messagesEl.querySelector('.typing-msg');
    if (existing) existing.remove();
  }

  /* ---------------- 朗读（TTS） ---------------- */

  function ttsText(chatId, messageId) {
    const message = findMessage(chatId, messageId);
    return message ? message.text || '' : '';
  }

  /* 朗读按钮的挂载与状态同步已上提到 common.js（Nova.mountTtsButton / Nova.syncTtsState） */

  function showTyping() {
    removeTyping();
    const chat = activeChat();
    if (!chat || chat.messages.length === 0) return;

    const element = document.createElement('div');
    element.className = 'msg assistant typing-msg';
    element.innerHTML =
      '<div class="avatar">N</div>' +
      '<div class="content"><div class="typing"><span></span><span></span><span></span>' +
      '<span class="typing-label">正在思考…</span></div></div>';
    messagesEl.appendChild(element);
    state.typingEl = element;
    scrollBottom(true);
  }

  function renderMessage(message, chatId) {
    const refs = {};

    if (message.role === 'user') {
      const root = document.createElement('div');
      root.className = 'msg user';
      root.innerHTML =
        '<div class="bubble">' +
        Nova.esc(message.text).replace(/\n/g, '<br>') +
        '</div>';
      messagesEl.appendChild(root);
      return { root: root };
    }

    const root = document.createElement('div');
    root.className = 'msg assistant' + (message.streaming ? ' streaming' : '');
    root.dataset.messageId = message.id;

    const hasReasoning = Boolean((message.reasoning || '').trim());
    const showThinking = message.streaming || hasReasoning;

    root.innerHTML =
      '<div class="avatar">N</div>' +
      '<div class="content">' +
      '<div class="thinking' +
      (message.streaming || !hasReasoning ? ' open' : '') +
      '"' +
      (showThinking ? '' : ' hidden') +
      '>' +
      '<button class="thinking-head" type="button">' +
      '<span class="thinking-icon">✳</span>' +
      '<span class="thinking-label">' +
      (message.streaming ? '正在思考…' : '已深度思考') +
      '</span>' +
      '<span class="thinking-caret">⌄</span>' +
      '</button>' +
      '<div class="thinking-body"></div>' +
      '</div>' +
      '<div class="msg-extras">' +
      '<div class="msg-blocks"></div>' +
      '<div class="msg-files"></div>' +
      '</div>' +
      '<div class="answer"></div>' +
      '<div class="msg-tools"></div>' +
      '</div>';

    const thinking = root.querySelector('.thinking');
    const thinkingBody = root.querySelector('.thinking-body');
    const label = root.querySelector('.thinking-label');
    const answer = root.querySelector('.answer');
    const extrasBlocks = root.querySelector('.msg-blocks');
    const extrasFiles = root.querySelector('.msg-files');
    const tools = root.querySelector('.msg-tools');

    thinkingBody.textContent = message.reasoning || '';

    if (message.streaming) {
      answer.style.whiteSpace = 'pre-wrap';
      answer.textContent = message.text || '';
    } else {
      answer.innerHTML = Nova.md(message.text || '');
    }

    const head = root.querySelector('.thinking-head');
    head.addEventListener('click', function () {
      thinking.classList.toggle('open');
    });

    messagesEl.appendChild(root);

    refs.root = root;
    refs.thinking = thinking;
    refs.thinkingBody = thinkingBody;
    refs.label = label;
    refs.answer = answer;
    refs.tools = tools;
    refs.blocks = extrasBlocks;
    refs.files = extrasFiles;

    renderExtras(refs, message);
    Nova.mountTtsButton(tools, message, function (messageId) {
      return ttsText(chatId, messageId);
    });

    if (message.id) {
      state.messageEls.set(messageKey(chatId, message.id), refs);
    }

    return refs;
  }

  function renderMessages() {
    state.messageEls.clear();
    state.typingEl = null;
    messagesEl.innerHTML = '';

    const chat = activeChat();
    if (!chat || chat.messages.length === 0) {
      if (emptyTemplate) {
        messagesEl.appendChild(emptyTemplate.content.cloneNode(true));
        messagesEl.querySelectorAll('.suggestion').forEach((button) => {
          button.addEventListener('click', function () {
            sendMessage(button.dataset.prompt || '');
          });
        });
      }
      return;
    }

    chat.messages.forEach((message) => {
      renderMessage(message, chat.id);
    });

    const hasStreaming = chat.messages.some(
      (message) => message.role === 'assistant' && message.streaming
    );
    if (chat.busy && !hasStreaming) showTyping();

    scrollBottom(true);
  }

  function setActive(id, options) {
    const opts = options || {};
    if (!SID_RE.test(id)) return;
    // 切换会话先停掉正在朗读的内容
    if (tts) tts.stop();

    const chat = ensureChat(id, 'chat');
    state.activeId = id;
    localStorage.setItem(ACTIVE_KEY, id);
    join(chat);

    if (opts.keepUrl) {
      // keepUrl：保留当前地址栏不动
    } else {
      history.replaceState(null, '', '/?sid=' + id);
    }

    renderHistory();
    renderMessages();
    updateComposer();
    if (!opts.noFocus) inputEl.focus();
  }

  function newChat() {
    if (tts) tts.stop();
    const chat = ensureChat(Nova.uuid(), 'chat');
    state.activeId = chat.id;
    localStorage.setItem(ACTIVE_KEY, chat.id);
    join(chat);
    history.replaceState(null, '', '/');
    renderHistory();
    renderMessages();
    updateComposer();
    inputEl.focus();
  }

  function sendMessage(rawText) {
    const chat = activeChat();
    if (!chat) return;

    if (chat.busy) {
      Nova.toast('等它回复完再发…');
      return;
    }

    const text = String(rawText == null ? inputEl.value : rawText).trim();
    if (!text) return;

    // 发新消息前先停掉上一条的朗读
    if (tts) tts.stop();

    const localId = 'local-' + Nova.uuid();
    const message = {
      id: localId,
      role: 'user',
      text: text,
      createdAt: Date.now(),
    };

    chat.messages.push(message);
    chat.updatedAt = Date.now();
    if (!chat.title || chat.title === '新对话') {
      chat.title = text.slice(0, 28);
    }
    chat.busy = true;

    inputEl.value = '';
    Nova.autosize(inputEl);

    renderHistory();
    renderMessages();
    saveChats();
    updateComposer();
    showTyping();

    socket.emit('user:message', { sessionId: chat.id, text: text }, function (result) {
      if (!result || !result.ok) {
        chat.busy = false;
        removeTyping();
        Nova.toast((result && result.error) || '发送失败');
        updateComposer();
        return;
      }

      if (result.message && result.message.id) {
        const local = chat.messages.find((item) => item.id === localId);
        if (local) local.id = result.message.id;
        saveChats();
      }
    });
  }

  /* ---------------- socket events ---------------- */

  socket.on('connect', function () {
    setConnection(true);
    state.chats.slice(0, 20).forEach(join);
  });

  socket.on('disconnect', function () {
    setConnection(false);
    // 断线时不再等待回复，复位输入状态，避免发送按钮一直禁用
    const active = activeChat();
    if (active && active.busy) {
      active.busy = false;
      saveChats();
      updateComposer();
    }
  });

  socket.on('session:state', function (session) {
    if (!session || !session.id) return;
    const chat = ensureChat(session.id, session.mode);
    chat.mode = session.mode;
    chat.settings = session.settings;
    chat.updatedAt = Number(session.updatedAt) || chat.updatedAt;
    chat.busy =
      (session.status && session.status !== 'idle') ||
      (Array.isArray(session.messages) &&
        session.messages.some((message) => message.streaming));

    if (Array.isArray(session.messages) && session.messages.length > 0) {
      chat.messages = mergeMessages(chat.messages, session.messages.map(normalizeMessage));
      chat.restoreTried = false;
    } else if (chat.messages.length > 0 && !chat.restoreTried) {
      chat.restoreTried = true;
      socket.emit(
        'session:restore',
        { sessionId: chat.id, messages: chat.messages },
        function (result) {
          if (!result || !result.ok) return;

          if (result.skipped) {
            chat.messages = mergeMessages(
              chat.messages,
              (result.messages || []).map(normalizeMessage)
            );
          } else if (Array.isArray(result.messages)) {
            chat.messages = result.messages.map(normalizeMessage);
          }

          chat.busy = chat.messages.some(
            (message) => message.role === 'assistant' && message.streaming
          );
          saveChats();
          renderHistory();
          if (chat.id === state.activeId) {
            renderMessages();
            updateComposer();
          }
        }
      );
    }

    saveChats();
    renderHistory();
    if (session.id === state.activeId) {
      renderMessages();
      updateComposer();
    }
    // 从服务端状态同步在线人数
    if (session.online >= 0) updateOnline(session.online);
  });

  socket.on('message:new', function (payload) {
    const chat = findChat(payload.sessionId);
    if (!chat || !payload.message) return;
    if (payload.message.role === 'user') {
      // 自己发的消息已经在本地渲染过了，这里只处理其他来源的消息
      const exists = chat.messages.some(
        (item) => item.id === payload.message.id || (item.role === 'user' && item.text === payload.message.text)
      );
      if (!exists) {
        chat.messages.push(normalizeMessage(payload.message));
        chat.updatedAt = Date.now();
        if (chat.id === state.activeId) renderMessages();
      }
      return;
    }
  });

  socket.on('session:online', function (payload) {
    if (!payload || payload.sessionId !== state.activeId) return;
    updateOnline(Number(payload.online) || 0);
  });

  socket.on('session:deleted', function (payload) {
    if (!payload || !payload.sessionId) return;
    if (tts) tts.stop();
    const chat = findChat(payload.sessionId);
    if (chat) {
      state.chats = state.chats.filter((item) => item.id !== chat.id);
      state.messageEls.clear();
    }
    if (state.activeId === payload.sessionId) {
      Nova.toast('会话已被后台删除');
      newChat();
    } else {
      saveChats();
      renderHistory();
    }
  });

  socket.on('session:resynced', function (payload) {
    const session = payload && payload.session;
    if (!session || !session.id) return;
    const chat = ensureChat(session.id, session.mode);
    chat.messages = Array.isArray(session.messages)
      ? session.messages.map(normalizeMessage)
      : [];
    chat.busy = false;
    chat.updatedAt = Number(session.updatedAt) || Date.now();
    saveChats();
    renderHistory();
    if (chat.id === state.activeId) {
      removeTyping();
      renderMessages();
      updateComposer();
    }
  });

  socket.on('agent:tool_start', function (payload) {
    handleAgentTool(payload);
  });

  socket.on('agent:tool_done', function (payload) {
    handleAgentTool(payload);
  });

  socket.on('agent:files', function (payload) {
    const message = findMessage(
      payload && payload.sessionId,
      payload && payload.messageId
    );
    if (!message) return;
    message.files = Array.isArray(payload.files) ? payload.files : [];
    saveChats();
    if (!payload || payload.sessionId !== state.activeId) return;
    const refs = state.messageEls.get(messageKey(payload.sessionId, payload.messageId));
    if (refs) {
      renderExtras(refs, message);
      scrollBottom();
    }
  });

  socket.on('assistant:start', function (payload) {
    const chat = findChat(payload.sessionId) || ensureChat(payload.sessionId);
    const message = normalizeMessage(payload.message || {});
    if (!chat.messages.some((item) => item.id === message.id)) {
      chat.messages.push(message);
    }
    chat.busy = true;
    chat.updatedAt = Date.now();

    if (chat.id === state.activeId) {
      removeTyping();
      if (messagesEl.querySelector('.empty')) messagesEl.innerHTML = '';
      const refs = renderMessage(message, chat.id);
      state.messageEls.set(messageKey(chat.id, message.id), refs);
      scrollBottom(true);
    }

    saveChats();
    renderHistory();
    updateComposer();
  });

  socket.on('assistant:phase', function (payload) {
    if (payload.sessionId !== state.activeId) return;
    if (payload.phase === 'thinking' || payload.phase === 'waiting_human') {
      showTyping();
    } else {
      removeTyping();
    }
  });

  socket.on('assistant:reasoning_delta', function (payload) {
    const chat = findChat(payload.sessionId);
    if (!chat) return;
    const message = findMessage(chat.id, payload.messageId);
    if (!message) return;

    message.reasoning = (message.reasoning || '') + (payload.delta || '');
    message.streaming = true;

    if (chat.id === state.activeId) {
      const refs = state.messageEls.get(messageKey(chat.id, message.id));
      if (refs) {
        refs.thinking.hidden = false;
        refs.thinking.classList.add('open');
        refs.thinkingBody.textContent = message.reasoning;
        refs.label.textContent = '正在思考…';
        scrollBottom();
      }
    }
  });

  socket.on('assistant:reasoning_done', function (payload) {
    if (payload.sessionId !== state.activeId) return;
    const refs = state.messageEls.get(messageKey(payload.sessionId, payload.messageId));
    if (refs) {
      refs.thinking.classList.remove('open');
      refs.label.textContent = '已深度思考';
    }
  });

  socket.on('assistant:answer_delta', function (payload) {
    const chat = findChat(payload.sessionId);
    if (!chat) return;
    const message = findMessage(chat.id, payload.messageId);
    if (!message) return;

    message.text = (message.text || '') + (payload.delta || '');
    message.streaming = true;

    if (chat.id === state.activeId) {
      removeTyping();
      const refs = state.messageEls.get(messageKey(chat.id, message.id));
      if (refs) {
        refs.root.classList.add('streaming');
        refs.answer.style.whiteSpace = 'pre-wrap';
        refs.answer.textContent = message.text;
        // 流式过程中不提供朗读（内容还在变）
        if (refs.tools) refs.tools.innerHTML = '';

        if (!message.reasoning) {
          refs.thinking.hidden = true;
        } else {
          refs.thinking.classList.remove('open');
          refs.label.textContent = '已深度思考';
        }

        scrollBottom();
      }
    }
  });

  socket.on('assistant:done', function (payload) {
    const chat = findChat(payload.sessionId);
    if (!chat || !payload.message) return;

    const finalMessage = normalizeMessage(payload.message);
    finalMessage.streaming = false;
    const index = chat.messages.findIndex((item) => item.id === finalMessage.id);
    if (index >= 0) {
      chat.messages[index] = finalMessage;
    } else {
      chat.messages.push(finalMessage);
    }

    chat.busy = false;
    chat.updatedAt = Date.now();

    if (chat.id === state.activeId) {
      removeTyping();
      const refs = state.messageEls.get(messageKey(chat.id, finalMessage.id));
      if (refs) {
        refs.root.classList.remove('streaming');
        refs.answer.style.whiteSpace = '';
        refs.answer.innerHTML = Nova.md(finalMessage.text || '');

        if (finalMessage.reasoning) {
          refs.thinking.hidden = false;
          refs.thinking.classList.remove('open');
          refs.thinkingBody.textContent = finalMessage.reasoning;
          refs.label.textContent = '已深度思考';
        } else {
          refs.thinking.hidden = true;
        }
        renderExtras(refs, finalMessage);
        Nova.mountTtsButton(refs.tools, finalMessage, function (messageId) {
          return ttsText(chat.id, messageId);
        });
        scrollBottom();
      }
      // 自动朗读：只读 answer 正文，开关在侧栏
      if (window.NovaTTS) {
        window.NovaTTS.autoSpeak(finalMessage.id, finalMessage.text || '');
      }
      updateComposer();
    }

    saveChats();
    renderHistory();
  });

  socket.on('assistant:error', function (payload) {
    const chat = findChat(payload.sessionId);
    if (chat) {
      chat.busy = false;
      saveChats();
    }
    removeTyping();
    updateComposer();
    Nova.toast(payload.error || '生成失败');
  });

  socket.on('session:reset', function (payload) {
    const chat = findChat(payload.sessionId);
    if (!chat) return;
    if (tts) tts.stop();
    chat.messages = [];
    chat.busy = false;
    chat.restoreTried = false;
    chat.updatedAt = Date.now();
    saveChats();
    if (chat.id === state.activeId) {
      renderMessages();
      updateComposer();
    }
    renderHistory();
  });

  socket.on('session:mode', function (payload) {
    const chat = findChat(payload.sessionId);
    if (!chat) return;
    chat.mode = payload.mode;
    saveChats();
  });

  socket.on('session:settings', function (payload) {
    const chat = findChat(payload.sessionId);
    if (!chat) return;
    chat.settings = payload.settings;
    saveChats();
  });

  /* ---------------- UI events ---------------- */

  // Agent 文件卡片：复制 / 下载（与 Agent 页行为一致）
  messagesEl.addEventListener('click', function (event) {
    const copyBtn = event.target.closest('[data-copy-file]');
    if (copyBtn) {
      const file = findFileByPath(copyBtn.dataset.copyFile);
      if (!file) return;
      Nova.copyText(file.code || '').then(function (ok) {
        Nova.toast(ok ? '已复制 ' + file.path : '复制失败');
      });
      return;
    }

    const downloadBtn = event.target.closest('[data-download-file]');
    if (!downloadBtn) return;
    const file = findFileByPath(downloadBtn.dataset.downloadFile);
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
  });

  composerEl.addEventListener('submit', function (event) {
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

  historyEl.addEventListener('click', function (event) {
    const button = event.target.closest('.history-item');
    if (!button) return;
    setActive(button.dataset.id);
    sidebarEl.classList.remove('open');
  });

  document.getElementById('newChat').addEventListener('click', newChat);

  menuBtn.addEventListener('click', function () {
    sidebarEl.classList.add('open');
  });

  sidebarClose.addEventListener('click', function () {
    sidebarEl.classList.remove('open');
  });

  modelPill.addEventListener('click', function (event) {
    event.stopPropagation();
    modelMenu.classList.toggle('open');
  });

  modelMenu.addEventListener('click', function (event) {
    const option = event.target.closest('.model-option');
    if (!option) return;
    state.model = option.dataset.model;
    modelName.textContent = state.model;
    localStorage.setItem(MODEL_KEY, state.model);
    modelMenu.classList.remove('open');
  });

  document.addEventListener('click', function () {
    modelMenu.classList.remove('open');
  });

  document.getElementById('inviteBtn').addEventListener('click', function () {
    const activeId = state.activeId;
    if (!activeId) return;
    const url = location.origin + '/?sid=' + activeId;
    // 复用公共复制实现（clipboard + execCommand 回退，http 局域网下可用）
    Nova.copyText(url).then(function (ok) {
      Nova.toast(ok ? '邀请链接已复制' : '复制失败，请手动复制：' + url);
    });
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      modelMenu.classList.remove('open');
      sidebarEl.classList.remove('open');
    }
  });

  window.addEventListener('beforeunload', saveChats);

  /* ---------------- init ---------------- */

  if (tts) {
    tts.onChange(function (info) {
      Nova.syncTtsState(info, messagesEl);
    });
    tts.mountControl(document.getElementById('ttsAuto'));
  }

  (function init() {
    modelName.textContent = state.model;

    const params = new URLSearchParams(window.location.search);
    const urlSid = params.get('sid');
    const savedActive = localStorage.getItem(ACTIVE_KEY);

    let activeId = SID_RE.test(urlSid || '') ? urlSid : savedActive;
    if (!SID_RE.test(activeId || '')) activeId = Nova.uuid();

    // URL 规范化：如果 URL 带合法 sid，用 history.replaceState 规范化地址栏
    if (SID_RE.test(urlSid || '')) {
      history.replaceState(null, '', '/?sid=' + urlSid);
    }

    ensureChat(activeId, 'chat');
    state.activeId = activeId;
    localStorage.setItem(ACTIVE_KEY, activeId);

    renderHistory();
    renderMessages();
    updateComposer();
    setConnection(socket.connected);
    inputEl.focus();
  })();
})();
