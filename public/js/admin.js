(function () {
  'use strict';

  const Nova = window.Nova;
  const socket = io();

  const state = {
    authed: false,
    sessions: [],
    currentId: null,
    session: null,
    filter: 'all',
    unread: new Set(),
    scenarios: { chat: [], agent: [] },
    messageEls: new Map(),
    info: null,
    replying: false,
    ops: [],
  };

  // 后台密码只保留在当前页面内存里，用于 socket 重连后的静默重认证；不写入 sessionStorage/localStorage。
  let adminPassword = '';

  const loginEl = document.getElementById('login');
  const adminEl = document.getElementById('admin');
  const loginForm = document.getElementById('loginForm');
  const passwordEl = document.getElementById('password');
  const loginError = document.getElementById('loginError');

  const sessionListEl = document.getElementById('sessionList');
  const transcriptEl = document.getElementById('transcript');
  const sessionTitleEl = document.getElementById('sessionTitle');
  const modeSelect = document.getElementById('modeSelect');
  const rateInput = document.getElementById('rateInput');
  const reasoningRateInput = document.getElementById('reasoningRateInput');
  const pacingEnabledInput = document.getElementById('pacingEnabled');
  const pacingIntensityInput = document.getElementById('pacingIntensity');
  const pacingValueEl = document.getElementById('pacingValue');
  const scenarioSelect = document.getElementById('scenarioSelect');
  const injectBtn = document.getElementById('injectBtn');
  const replyInput = document.getElementById('replyInput');
  const reasoningInput = document.getElementById('reasoningInput');
  const delayInput = document.getElementById('delayInput');
  const sendReplyBtn = document.getElementById('sendReply');
  const adminDot = document.getElementById('adminDot');
  const adminConn = document.getElementById('adminConn');
  const lanInfo = document.getElementById('lanInfo');
  const opsListEl = document.getElementById('opsList');
  const opsRefreshBtn = document.getElementById('opsRefreshBtn');

  function esc(value) {
    return Nova.esc(value);
  }

  function clock(timestamp) {
    try {
      return new Date(timestamp || Date.now()).toLocaleTimeString('zh-CN', { hour12: false });
    } catch (err) {
      return '';
    }
  }

  function beep() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const context = new Ctx();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = 760;
      gain.gain.value = 0.025;
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      setTimeout(function () {
        oscillator.stop();
        context.close();
      }, 110);
    } catch (err) {
      /* ignore */
    }
  }

  function baseUrl() {
    if (state.info && Array.isArray(state.info.urls) && state.info.urls.length > 0) {
      return state.info.urls[0];
    }
    return window.location.origin;
  }

  function chatLink() {
    return baseUrl() + '/?sid=' + encodeURIComponent(state.currentId || '');
  }

  function agentLink() {
    return baseUrl() + '/agent?sid=' + encodeURIComponent(state.currentId || '');
  }

  function auth(password, silent) {
    socket.emit('admin:auth', { password: password }, function (result) {
      if (!result || !result.ok) {
        adminPassword = '';
        loginError.textContent = (result && result.error) || '密码错误';
        loginEl.hidden = false;
        adminEl.hidden = true;
        state.authed = false;
        if (!silent) passwordEl.focus();
        return;
      }

      adminPassword = password;
      passwordEl.value = '';
      loginError.textContent = '';
      loginEl.hidden = true;
      adminEl.hidden = false;
      state.authed = true;
      updateReplyButton();
      loadOps();
    });
  }

  function setConnection(connected) {
    adminDot.classList.toggle('off', !connected);
    adminConn.textContent = connected ? '已连接' : '已断开';
  }

  function renderLanInfo() {
    const urls = [];
    if (state.info && Array.isArray(state.info.urls)) urls.push.apply(urls, state.info.urls);
    if (urls.length === 0) urls.push(window.location.origin);

    lanInfo.innerHTML =
      '<b>朋友打开（局域网）</b>' +
      urls
        .slice(0, 3)
        .map(function (url) {
          return esc(url);
        })
        .join('<br>');
  }

  function updateLinks() {
    const disabled = !state.currentId;
    document.getElementById('copyChatLink').disabled = disabled;
    document.getElementById('copyAgentLink').disabled = disabled;
    document.getElementById('openVictim').disabled = disabled;
  }

  function modeLabel(mode) {
    if (mode === 'agent') return '编程 Agent';
    if (mode === 'human') return '真人躲在后面';
    return '普通聊天（剧本）';
  }

  function updateReplyButton() {
    const mode = state.session ? state.session.mode : null;
    const human = mode === 'human';
    const disabled = !state.session || !human || state.replying || !replyInput.value.trim();
    sendReplyBtn.disabled = disabled;
    sendReplyBtn.textContent = state.replying ? '播放中…' : '发送';

    // 非真人模式下禁止手打，避免把它当成聊天输入框
    replyInput.disabled = !human;
    reasoningInput.disabled = !human;
    replyInput.placeholder = human
      ? '以 Nova 的身份回复…'
      : '当前不是真人模式，Nova 会自动回答';

    const hint = document.getElementById('replyHint');
    if (hint) {
      hint.hidden = !state.session || human;
      if (state.session && !human) {
        hint.textContent =
          '当前是「' + modeLabel(mode) + '」：朋友发消息后 Nova 会自动回复，这里不需要输入。想自己打字，先把右侧「会话模式」改成「真人躲在后面」。';
      }
    }
  }

  function renderSessionList() {
    const list = state.sessions.filter(function (session) {
      return state.filter === 'all' || session.mode === state.filter;
    });

    sessionListEl.innerHTML = '';

    list.forEach(function (session) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className =
        'session-item' +
        (session.id === state.currentId ? ' active' : '') +
        (state.unread.has(session.id) ? ' unread' : '');
      button.dataset.id = session.id;

      button.innerHTML =
        '<div class="session-top">' +
        '<span class="mode-badge ' +
        esc(session.mode) +
        '">' +
        esc(session.mode) +
        '</span>' +
        '<span class="session-id">' +
        esc(session.id.slice(0, 10)) +
        '</span>' +
        '<span class="session-online' +
        (session.online > 0 ? ' on' : '') +
        '"></span>' +
        '</div>' +
        '<div class="session-preview">' +
        esc(session.preview || '（还没有消息）') +
        '</div>' +
        '<div class="session-sub"><span>' +
        session.count +
        ' 条消息</span><span class="online-text' +
        (session.online > 0 ? ' on' : '') +
        '">' +
        (session.online > 0 ? session.online + ' 人在看' : '无人') +
        '</span><span>' +
        Nova.timeAgo(session.updatedAt) +
        '</span></div>';

      button.addEventListener('click', function () {
        selectSession(session.id);
      });

      sessionListEl.appendChild(button);
    });

    if (list.length === 0) {
      sessionListEl.innerHTML =
        '<div style="padding:24px 12px;color:#5f6a7b;font-size:11.5px;text-align:center;line-height:1.8;">' +
        '还没有会话。<br>把聊天链接发给朋友，或自己打开测试。</div>';
    }

    // 房间概览条：会话列表上方显示“房间 N · 在线 M 人 · 空房间 K”
    renderRoomsSummary();
  }

  function renderRoomsSummary() {
    const list = state.sessions;
    let onlineCount = 0;
    let emptyCount = 0;
    list.forEach(function (session) {
      // 同一房间可能有多个围观者，概览统计的是“人数”而不是“非空房间数”
      if (session.online > 0) onlineCount += session.online;
      if (session.online === 0) emptyCount += 1;
    });
    const total = list.length;
    const el = document.getElementById('roomsSummary');
    if (el) {
      el.textContent = '房间 ' + total + ' · 在线 ' + onlineCount + ' 人 · 空房间 ' + emptyCount;
    }
  }

  function selectSession(id) {
    state.currentId = id;
    state.unread.delete(id);
    state.replying = false;

    socket.emit('admin:session:request', { sessionId: id }, function (result) {
      if (!result || !result.ok) {
        Nova.toast('会话不存在');
        return;
      }
      state.session = result.session;
      renderSession();
      updateLinks();
    });

    renderSessionList();
  }

  function renderSession() {
    const session = state.session;
    updateLinks();

    if (!session) {
      sessionTitleEl.textContent = '未选择会话';
      transcriptEl.innerHTML =
        '<div class="admin-empty">左侧选择一个会话，或把链接发给朋友开始。</div>';
      modeSelect.value = 'chat';
      rateInput.value = '28';
      reasoningRateInput.value = '70';
      pacingEnabledInput.checked = true;
      pacingIntensityInput.value = '0.7';
      pacingIntensityInput.disabled = false;
      pacingValueEl.textContent = '0.7';
      scenarioSelect.innerHTML = '';
      updateReplyButton();
      return;
    }

    sessionTitleEl.textContent =
      session.id + '  ·  ' + session.mode + '  ·  ' + (session.online > 0 ? '在线' : '离线');
    modeSelect.value = session.mode;
    rateInput.value = String(session.settings.tokensPerSecond);
    reasoningRateInput.value = String(session.settings.reasoningTokensPerSecond);
    renderPacing();

    renderScenarioOptions();
    renderTranscript();
    updateReplyButton();
  }

  /* ---------------- 打字拟真（pacing） ---------------- */

  function pacingOf() {
    const settings = state.session && state.session.settings ? state.session.settings : null;
    const pacing = settings && settings.pacing ? settings.pacing : null;
    return {
      enabled: pacing && pacing.enabled === false ? false : true,
      intensity: pacing && Number.isFinite(Number(pacing.intensity)) ? Number(pacing.intensity) : 0.7,
    };
  }

  function renderPacing() {
    const pacing = pacingOf();
    pacingEnabledInput.checked = pacing.enabled;
    pacingIntensityInput.value = String(pacing.intensity);
    pacingIntensityInput.disabled = !pacing.enabled;
    pacingValueEl.textContent = Number(pacingIntensityInput.value).toFixed(1);
  }

  function sendPacing() {
    if (!state.session) return;
    const intensity = Math.round(Number(pacingIntensityInput.value) * 10) / 10;
    pacingValueEl.textContent = intensity.toFixed(1);
    pacingIntensityInput.disabled = !pacingEnabledInput.checked;
    socket.emit('admin:settings', {
      sessionId: state.session.id,
      pacing: { enabled: pacingEnabledInput.checked, intensity: intensity },
    });
  }

  function renderScenarioOptions() {
    const mode = state.session && state.session.mode === 'agent' ? 'agent' : 'chat';
    const scenarios = state.scenarios[mode] || [];

    if (scenarios.length === 0) {
      scenarioSelect.innerHTML = '<option value="">（暂无剧本）</option>';
      injectBtn.disabled = true;
      return;
    }

    injectBtn.disabled = false;
    scenarioSelect.innerHTML = scenarios
      .map(function (scenario) {
        const triggers = (scenario.triggers || []).slice(0, 2).join(' / ');
        return (
          '<option value="' +
          esc(scenario.id) +
          '">' +
          esc(scenario.title) +
          (triggers ? ' · ' + esc(triggers) : '') +
          '</option>'
        );
      })
      .join('');
  }

  function toolsHtml(message) {
    const parts = [];

    (message.toolCalls || []).forEach(function (tool) {
      parts.push(
        '<div class="t-tool"><span class="' +
        (tool.status === 'done' ? 'ok' : '') +
        '">' +
        (tool.status === 'done' ? '✓' : '◌') +
        '</span><b>' +
        esc(tool.tool) +
        '</b><span>' +
        esc(tool.arg) +
        '</span></div>'
      );
    });

    if (Array.isArray(message.files) && message.files.length > 0) {
      parts.push(
        '<div class="t-tool"><span class="ok">✓</span><b>files</b><span>' +
        esc(message.files.map(function (file) { return file.path; }).join(', ')) +
        '</span></div>'
      );
    }

    return parts.join('');
  }

  function renderAdminMessage(message) {
    const root = document.createElement('div');
    root.className = 't-msg ' + message.role;
    root.dataset.messageId = message.id;

    const meta = [clock(message.createdAt)];
    if (message.scenarioId) meta.push('hit:' + message.scenarioId);
    if (message.matchScore != null) {
      meta.push(message.matchSource === 'semantic' ? '语义 ' + message.matchScore : 'score:' + message.matchScore);
    }

    root.innerHTML =
      '<div class="t-head"><span class="t-role">' +
      (message.role === 'user' ? '访客' : 'Nova') +
      '</span><span class="t-meta">' +
      esc(meta.join(' · ')) +
      '</span></div>' +
      (message.role === 'assistant'
        ? '<div class="t-think"' + (message.reasoning ? '' : ' hidden') + '></div><div class="t-tools"></div>'
        : '') +
      '<div class="t-text"></div>';

    const think = root.querySelector('.t-think');
    const tools = root.querySelector('.t-tools');
    const text = root.querySelector('.t-text');

    if (think) think.textContent = message.reasoning || '';
    if (tools) tools.innerHTML = toolsHtml(message);

    if (message.role === 'user') {
      text.innerHTML = esc(message.text).replace(/\n/g, '<br>');
    } else if (message.streaming) {
      text.style.whiteSpace = 'pre-wrap';
      text.textContent = message.text || '';
    } else {
      text.innerHTML = Nova.md(message.text || '');
    }

    transcriptEl.appendChild(root);

    const refs = {
      root: root,
      think: think,
      tools: tools,
      text: text,
    };
    state.messageEls.set(message.id, refs);
    return refs;
  }

  function renderTranscript() {
    transcriptEl.innerHTML = '';
    state.messageEls.clear();

    if (!state.session) {
      transcriptEl.innerHTML =
        '<div class="admin-empty">左侧选择一个会话，或把链接发给朋友开始。</div>';
      return;
    }

    if (state.session.messages.length === 0) {
      transcriptEl.innerHTML =
        '<div class="admin-empty">还没有消息。<br>把链接发给朋友，等他发第一句。</div>';
      return;
    }

    state.session.messages.forEach(function (message) {
      renderAdminMessage(message);
    });

    transcriptEl.scrollTop = transcriptEl.scrollHeight;
  }

  function scrollTranscript() {
    const distance = transcriptEl.scrollHeight - transcriptEl.scrollTop - transcriptEl.clientHeight;
    if (distance < 220) transcriptEl.scrollTop = transcriptEl.scrollHeight;
  }

  function findCurrentMessage(id) {
    if (!state.session) return null;
    return state.session.messages.find(function (message) {
      return message.id === id;
    }) || null;
  }

  function updateMessageRefs(message) {
    if (!message) return;
    const refs = state.messageEls.get(message.id);
    if (!refs) return;

    if (refs.think) {
      refs.think.hidden = !message.reasoning;
      refs.think.textContent = message.reasoning || '';
    }
    if (refs.tools) refs.tools.innerHTML = toolsHtml(message);
    if (refs.text) {
      if (message.streaming) {
        refs.text.style.whiteSpace = 'pre-wrap';
        refs.text.textContent = message.text || '';
      } else {
        refs.text.style.whiteSpace = '';
        refs.text.innerHTML = Nova.md(message.text || '');
      }
    }
  }

  function sendReply() {
    if (!state.session || !state.session.mode || state.session.mode !== 'human' || state.replying) {
      return;
    }
    const text = replyInput.value.trim();
    if (!text) return;

    const reasoning = reasoningInput.value.trim();
    const delayMs = Number(delayInput.value);

    state.replying = true;
    updateReplyButton();

    socket.emit(
      'admin:reply',
      {
        sessionId: state.session.id,
        text: text,
        reasoning: reasoning,
        delayMs: Number.isFinite(delayMs) ? delayMs : 700,
      },
      function (result) {
        if (!result || !result.ok) {
          state.replying = false;
          updateReplyButton();
          Nova.toast((result && result.error) || '发送失败');
        }
      }
    );

    replyInput.value = '';
    reasoningInput.value = '';
    updateReplyButton();
  }

  function quickMode(mode) {
    if (!state.session) return;

    socket.emit('admin:setMode', { sessionId: state.session.id, mode: mode }, function (result) {
      if (!result || !result.ok) {
        Nova.toast('切换失败');
        return;
      }

      state.session.mode = mode;
      modeSelect.value = mode;
      renderScenarioOptions();
      updateReplyButton();
      renderSessionList();

      const link = mode === 'agent' ? agentLink() : chatLink();
      Nova.copyText(link).then(function (ok) {
        Nova.toast(
          ok
            ? '已切换为 ' + mode + '，链接已复制'
            : '已切换为 ' + mode + '，链接：' + link
        );
      });
    });
  }

  /* ---------------- socket ---------------- */

  socket.on('connect', function () {
    setConnection(true);
    state.replying = false;
    updateReplyButton();
    if (adminPassword) auth(adminPassword, true);
  });

  socket.on('disconnect', function () {
    setConnection(false);
  });

  socket.on('admin:sessions', function (list) {
    state.sessions = Array.isArray(list) ? list : [];
    renderSessionList();
    renderRoomsSummary();

    if (state.currentId && !state.sessions.some(function (session) { return session.id === state.currentId; })) {
      state.currentId = null;
      state.session = null;
      renderSession();
    }

    if (!state.currentId && state.sessions.length > 0) {
      selectSession(state.sessions[0].id);
    }
  });

  socket.on('admin:scenarios', function (payload) {
    state.scenarios = {
      chat: (payload && payload.chat) || [],
      agent: (payload && payload.agent) || [],
    };
    renderScenarioOptions();
  });

  socket.on('admin:config', function (payload) {
    if (!payload) return;
    if (payload.streaming) {
      if (!state.session) {
        rateInput.value = String(payload.streaming.tokensPerSecond || 28);
        reasoningRateInput.value = String(payload.streaming.reasoningTokensPerSecond || 70);
        if (payload.streaming.pacing && typeof payload.streaming.pacing === 'object') {
          pacingEnabledInput.checked = payload.streaming.pacing.enabled !== false;
          pacingIntensityInput.value = String(
            Number.isFinite(Number(payload.streaming.pacing.intensity))
              ? Number(payload.streaming.pacing.intensity)
              : 0.7
          );
          pacingIntensityInput.disabled = !pacingEnabledInput.checked;
          pacingValueEl.textContent = Number(pacingIntensityInput.value).toFixed(1);
        }
      }
    }
  });

  socket.on('admin:notice', function (payload) {
    if (payload && payload.text) Nova.toast(payload.text);
  });

  socket.on('admin:incoming', function (payload) {
    if (!payload || !payload.sessionId) return;

    if (payload.sessionId !== state.currentId) {
      state.unread.add(payload.sessionId);
      renderSessionList();
      beep();
      Nova.toast('新消息：' + String(payload.text || '').slice(0, 36));
    }
  });

  socket.on('message:new', function (payload) {
    if (!payload || payload.sessionId !== state.currentId || !state.session) return;
    if (!payload.message || payload.message.role !== 'user') return;
    if (state.session.messages.some(function (message) { return message.id === payload.message.id; })) return;

    state.session.messages.push(payload.message);
    transcriptEl.querySelector('.admin-empty') && (transcriptEl.innerHTML = '');
    renderAdminMessage(payload.message);
    transcriptEl.scrollTop = transcriptEl.scrollHeight;
  });

  socket.on('assistant:start', function (payload) {
    if (!payload || payload.sessionId !== state.currentId || !state.session) return;
    if (!payload.message) return;

    const message = payload.message;
    if (!state.session.messages.some(function (item) { return item.id === message.id; })) {
      state.session.messages.push(message);
    }

    if (transcriptEl.querySelector('.admin-empty')) transcriptEl.innerHTML = '';
    renderAdminMessage(message);
    transcriptEl.scrollTop = transcriptEl.scrollHeight;
    state.replying = true;
    updateReplyButton();
  });

  socket.on('assistant:reasoning_delta', function (payload) {
    if (!payload || payload.sessionId !== state.currentId) return;
    const message = findCurrentMessage(payload.messageId);
    if (!message) return;

    message.reasoning = (message.reasoning || '') + (payload.delta || '');
    message.streaming = true;

    const refs = state.messageEls.get(message.id);
    if (refs && refs.think) {
      refs.think.hidden = false;
      refs.think.textContent = message.reasoning;
    }
    scrollTranscript();
  });

  socket.on('assistant:answer_delta', function (payload) {
    if (!payload || payload.sessionId !== state.currentId) return;
    const message = findCurrentMessage(payload.messageId);
    if (!message) return;

    message.text = (message.text || '') + (payload.delta || '');
    message.streaming = true;

    const refs = state.messageEls.get(message.id);
    if (refs && refs.text) {
      refs.text.style.whiteSpace = 'pre-wrap';
      refs.text.textContent = message.text;
    }
    scrollTranscript();
  });

  socket.on('assistant:done', function (payload) {
    if (!payload || payload.sessionId !== state.currentId || !state.session) return;
    if (!payload.message) return;

    const message = payload.message;
    const index = state.session.messages.findIndex(function (item) {
      return item.id === message.id;
    });
    if (index >= 0) {
      state.session.messages[index] = message;
    } else {
      state.session.messages.push(message);
    }

    updateMessageRefs(message);
    state.replying = false;
    updateReplyButton();
    scrollTranscript();
  });

  socket.on('assistant:error', function (payload) {
    if (payload && payload.sessionId === state.currentId) {
      state.replying = false;
      updateReplyButton();
    }
    Nova.toast((payload && payload.error) || '播放失败');
  });

  socket.on('agent:tool_start', function (payload) {
    if (!payload || payload.sessionId !== state.currentId) return;
    const message = findCurrentMessage(payload.messageId);
    if (!message || !payload.tool) return;

    if (!message.toolCalls.some(function (tool) { return tool.id === payload.tool.id; })) {
      message.toolCalls.push(payload.tool);
    }

    const refs = state.messageEls.get(message.id);
    if (refs && refs.tools) refs.tools.innerHTML = toolsHtml(message);
  });

  socket.on('agent:tool_done', function (payload) {
    if (!payload || payload.sessionId !== state.currentId) return;
    const message = findCurrentMessage(payload.messageId);
    if (!message || !payload.tool) return;

    const index = message.toolCalls.findIndex(function (tool) {
      return tool.id === payload.tool.id;
    });
    if (index >= 0) {
      message.toolCalls[index] = payload.tool;
    } else {
      message.toolCalls.push(payload.tool);
    }

    const refs = state.messageEls.get(message.id);
    if (refs && refs.tools) refs.tools.innerHTML = toolsHtml(message);
  });

  socket.on('agent:files', function (payload) {
    if (!payload || payload.sessionId !== state.currentId) return;
    const message = findCurrentMessage(payload.messageId);
    if (!message) return;
    message.files = payload.files || [];

    const refs = state.messageEls.get(message.id);
    if (refs && refs.tools) refs.tools.innerHTML = toolsHtml(message);
  });

  socket.on('session:restored', function (payload) {
    if (!payload || payload.sessionId !== state.currentId) return;
    socket.emit('admin:session:request', { sessionId: state.currentId }, function (result) {
      if (!result || !result.ok) return;
      state.session = result.session;
      renderSession();
    });
  });

  socket.on('session:reset', function (payload) {
    if (!payload || payload.sessionId !== state.currentId || !state.session) return;
    state.session.messages = [];
    state.replying = false;
    renderTranscript();
    updateReplyButton();
  });

  socket.on('session:mode', function (payload) {
    if (!payload) return;
    if (payload.sessionId === state.currentId && state.session) {
      state.session.mode = payload.mode;
      modeSelect.value = payload.mode;
      renderScenarioOptions();
      updateReplyButton();
    }
    renderSessionList();
  });

  socket.on('session:settings', function (payload) {
    if (!payload || payload.sessionId !== state.currentId || !state.session) return;
    state.session.settings = payload.settings;
    rateInput.value = String(payload.settings.tokensPerSecond);
    reasoningRateInput.value = String(payload.settings.reasoningTokensPerSecond);
    renderPacing();
  });

  socket.on('session:online', function (payload) {
    if (!payload || !payload.sessionId) return;
    const target = state.sessions.find(function (session) {
      return session.id === payload.sessionId;
    });
    if (!target) return;
    target.online = Math.max(0, Number(payload.online) || 0);
    renderSessionList();
    if (state.session && state.currentId === payload.sessionId) {
      state.session.online = target.online;
    }
  });

  socket.on('session:resynced', function (payload) {
    if (!payload || !payload.sessionId) return;
    // 后台撤销 inject/reply 后，服务端已广播最新会话；刷新列表与当前详情
    socket.emit('admin:refresh');
    if (state.currentId !== payload.sessionId) return;
    socket.emit('admin:session:request', { sessionId: payload.sessionId }, function (result) {
      if (!result || !result.ok) return;
      state.session = result.session;
      renderSession();
      renderTranscript();
      updateLinks();
    });
  });

  socket.on('session:deleted', function (payload) {
    if (!payload || payload.sessionId !== state.currentId) return;
    state.currentId = null;
    state.session = null;
    renderSession();
    renderTranscript();
    renderRoomsSummary();
  });

  /* ---------------- 操作日志（P5） ---------------- */

  const OP_ACTION_NAMES = {
    login: '登录',
    set_mode: '切换模式',
    settings: '调整设置',
    inject: '注入剧本',
    reply: '真人代答',
    reset: '清空会话',
    delete: '删除会话',
    reload: '重载剧本',
    undo: '撤销',
  };

  function opSummary(op) {
    const detail = (op && op.detail) || {};
    if (op && op.action === 'login') return '登录成功';
    if (op && op.action === 'set_mode') return detail.from + ' → ' + detail.to;
    if (op && op.action === 'settings') return '调整: ' + (detail.changed || []).join(', ');
    if (op && op.action === 'inject') return '注入剧本 ' + (detail.scenario || '') + '（' + (detail.len || 0) + ' 条消息）';
    if (op && op.action === 'reply') return '真人代答（' + (detail.len || 0) + ' 条消息）';
    if (op && op.action === 'reset') return '清空 ' + (detail.cleared || 0) + ' 条消息';
    if (op && op.action === 'delete') return '删除会话 ' + (detail.id || '');
    if (op && op.action === 'reload') return '重载剧本（聊天 ' + (detail.chat || 0) + ' 条 / Agent ' + (detail.agent || 0) + ' 条）';
    if (op && op.action === 'undo') return '撤销操作';
    return '';
  }

  function opTime(op) {
    try {
      return new Date(op && op.ts ? op.ts : Date.now()).toLocaleTimeString('zh-CN', { hour12: false });
    } catch (err) {
      return '';
    }
  }

  function renderOpsList() {
    if (!opsListEl) return;
    const ops = (state.ops || []).slice(0, 50);
    opsListEl.innerHTML = '';
    if (ops.length === 0) {
      opsListEl.innerHTML = '<div class="ops-empty">暂无操作日志。</div>';
      return;
    }
    ops.forEach(function (op) {
      const row = document.createElement('div');
      row.className = 'op-item' + (op.undoable && !op.undone ? ' undoable' : '');
      const sessionId = op.session && op.session !== '-' ? op.session.slice(0, 10) : '-';
      row.innerHTML =
        '<span class="op-time">' + esc(opTime(op)) + '</span>' +
        '<span class="op-session">' + esc(sessionId) + '</span>' +
        '<span class="op-action">' + esc(OP_ACTION_NAMES[op.action] || op.action) + '</span>' +
        '<span class="op-summary">' + esc(opSummary(op)) + '</span>';
      if (op.undoable && !op.undone) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'op-undo-btn';
        btn.textContent = '撤销';
        btn.addEventListener('click', function () {
          if (!window.confirm('确定撤销该操作？')) return;
          socket.emit('admin:op:undo', { opId: op.id }, function (result) {
            if (!result || !result.ok) {
              Nova.toast((result && result.error) || '撤销失败');
              loadOps();
              return;
            }
            loadOps();
          });
        });
        row.appendChild(btn);
      }
      opsListEl.appendChild(row);
    });
  }

  function loadOps() {
    socket.emit('admin:ops:list', { limit: 50 }, function (result) {
      if (!result || !result.ok) {
        Nova.toast('操作日志加载失败');
        return;
      }
      state.ops = (Array.isArray(result.ops) ? result.ops : []).slice(0, 50);
      renderOpsList();
    });
  }

  socket.on('admin:ops_changed', function () {
    loadOps();
  });

  /* ---------------- ui ---------------- */

  loginForm.addEventListener('submit', function (event) {
    event.preventDefault();
    loginError.textContent = '';
    auth(passwordEl.value, false);
  });

  document.getElementById('refreshBtn').addEventListener('click', function () {
    socket.emit('admin:refresh');
  });

  document.getElementById('opsRefreshBtn').addEventListener('click', function () {
    loadOps();
  });

  document.getElementById('reloadBtn').addEventListener('click', function () {
    socket.emit('admin:reload');
  });

  document.getElementById('filterTabs').addEventListener('click', function (event) {
    const button = event.target.closest('.filter-btn');
    if (!button) return;

    state.filter = button.dataset.filter;
    document.querySelectorAll('.filter-btn').forEach(function (item) {
      item.classList.toggle('active', item === button);
    });
    renderSessionList();
  });

  modeSelect.addEventListener('change', function () {
    if (!state.session) return;
    socket.emit('admin:setMode', {
      sessionId: state.session.id,
      mode: modeSelect.value,
    }, function (result) {
      if (!result || !result.ok) {
        Nova.toast('切换失败');
        return;
      }
      state.session.mode = modeSelect.value;
      renderScenarioOptions();
      updateReplyButton();
      renderSessionList();
    });
  });

  rateInput.addEventListener('change', function () {
    if (!state.session) return;
    socket.emit('admin:settings', {
      sessionId: state.session.id,
      tokensPerSecond: Number(rateInput.value),
      reasoningTokensPerSecond: Number(reasoningRateInput.value),
    });
  });

  reasoningRateInput.addEventListener('change', function () {
    if (!state.session) return;
    socket.emit('admin:settings', {
      sessionId: state.session.id,
      tokensPerSecond: Number(rateInput.value),
      reasoningTokensPerSecond: Number(reasoningRateInput.value),
    });
  });

  pacingEnabledInput.addEventListener('change', sendPacing);

  pacingIntensityInput.addEventListener('input', function () {
    pacingValueEl.textContent = Number(pacingIntensityInput.value).toFixed(1);
  });

  pacingIntensityInput.addEventListener('change', sendPacing);

  injectBtn.addEventListener('click', function () {
    if (!state.session) return;
    const scenarioId = scenarioSelect.value;
    if (!scenarioId) return;

    socket.emit('admin:inject', {
      sessionId: state.session.id,
      scenarioId: scenarioId,
    }, function (result) {
      if (!result || !result.ok) Nova.toast('注入失败');
    });
  });

  document.getElementById('humanLinkBtn').addEventListener('click', function () {
    quickMode('human');
  });

  document.getElementById('agentLinkBtn').addEventListener('click', function () {
    quickMode('agent');
  });

  document.getElementById('resetBtn').addEventListener('click', function () {
    if (!state.session) return;
    if (!window.confirm('确定清空这个会话的所有消息？')) return;
    socket.emit('admin:reset', { sessionId: state.session.id });
  });

  document.getElementById('deleteBtn').addEventListener('click', function () {
    if (!state.session) return;
    if (!window.confirm('确定删除这个会话？')) return;
    socket.emit('admin:delete', { sessionId: state.session.id });
  });

  document.getElementById('copyChatLink').addEventListener('click', function () {
    if (!state.currentId) return;
    Nova.copyText(chatLink()).then(function (ok) {
      Nova.toast(ok ? '聊天链接已复制' : '复制失败');
    });
  });

  document.getElementById('copyAgentLink').addEventListener('click', function () {
    if (!state.currentId) return;
    Nova.copyText(agentLink()).then(function (ok) {
      Nova.toast(ok ? 'Agent 链接已复制' : '复制失败');
    });
  });

  document.getElementById('openVictim').addEventListener('click', function () {
    if (!state.currentId) return;
    const mode = state.session && state.session.mode;
    window.open(mode === 'agent' ? agentLink() : chatLink(), '_blank');
  });

  replyInput.addEventListener('input', updateReplyButton);

  replyInput.addEventListener('keydown', function (event) {
    if (event.key !== 'Enter' || event.shiftKey) return;
    if (replyInput.dataset.composing === '1' || event.isComposing) return;
    event.preventDefault();
    sendReply();
  });

  replyInput.addEventListener('compositionstart', function () {
    replyInput.dataset.composing = '1';
  });

  replyInput.addEventListener('compositionend', function () {
    delete replyInput.dataset.composing;
  });

  sendReplyBtn.addEventListener('click', sendReply);

  // 清理旧版本可能残留在 sessionStorage 里的明文密码
  try {
    sessionStorage.removeItem('nova.admin.password');
  } catch (err) {
    /* ignore */
  }

  updateLinks();
  updateReplyButton();

  fetch('/api/info')
    .then(function (response) { return response.json(); })
    .then(function (info) {
      state.info = info;
      renderLanInfo();
      updateLinks();
    })
    .catch(function () {
      renderLanInfo();
    });
})();
