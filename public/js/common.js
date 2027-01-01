(function () {
  'use strict';

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderProse(text) {
    let html = esc(text);
    html = html.replace(/`([^`\n]+)`/g, '<code class="inline-code">$1</code>');
    html = html.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/^### (.+)$/gm, '<h4>$1</h4>');
    html = html.replace(/^## (.+)$/gm, '<h3>$1</h3>');
    html = html.replace(/^# (.+)$/gm, '<h3>$1</h3>');
    html = html.replace(/\n{2,}/g, '</p><p>');
    html = html.replace(/\n/g, '<br>');
    return '<p>' + html + '</p>';
  }

  function md(text) {
    const source = String(text == null ? '' : text);
    if (!source.trim()) return '';

    const parts = source.split(/```([\w-]*)\n?([\s\S]*?)```/g);
    let html = '';

    for (let index = 0; index < parts.length; index += 3) {
      const prose = parts[index];
      if (prose && prose.trim()) {
        html += renderProse(prose);
      }

      if (index + 2 < parts.length) {
        const lang = parts[index + 1] || '';
        const code = (parts[index + 2] || '').replace(/\n$/, '');
        html +=
          '<pre class="code-block" data-lang="' +
          esc(lang) +
          '"><code>' +
          esc(code) +
          '</code></pre>';
      }
    }

    return html;
  }

  function randomHex(bytes) {
    const buffer = new Uint8Array(bytes);
    window.crypto.getRandomValues(buffer);
    let out = '';
    for (let i = 0; i < buffer.length; i += 1) {
      out += (buffer[i] < 16 ? '0' : '') + buffer[i].toString(16);
    }
    return out;
  }

  function uuid() {
    const crypto = window.crypto;
    if (crypto && typeof crypto.randomUUID === 'function') {
      try {
        return crypto.randomUUID();
      } catch (err) {
        /* 非安全上下文可能不可用 */
      }
    }
    /* 局域网 http 属于非安全上下文，没有 randomUUID；退回同样是 CSPRNG 的 getRandomValues */
    return 'sess-' + Date.now().toString(36) + randomHex(8);
  }

  function timeAgo(timestamp) {
    const diff = Math.max(0, Date.now() - Number(timestamp || 0));
    if (diff < 60 * 1000) return '刚刚';
    if (diff < 60 * 60 * 1000) return Math.floor(diff / 60000) + ' 分钟前';
    if (diff < 24 * 60 * 60 * 1000) return Math.floor(diff / 3600000) + ' 小时前';
    return Math.floor(diff / 86400000) + ' 天前';
  }

  function autosize(textarea) {
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = Math.min(textarea.scrollHeight, 180) + 'px';
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (err) {
      /* fallback below */
    }

    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();

    try {
      document.execCommand('copy');
      return true;
    } catch (err) {
      return false;
    } finally {
      area.remove();
    }
  }

  let toastTimer = null;

  function toast(message) {
    let element = document.querySelector('.toast');
    if (!element) {
      element = document.createElement('div');
      element.className = 'toast';
      document.body.appendChild(element);
    }
    element.textContent = message;
    element.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      element.classList.remove('show');
    }, 2200);
  }

  function bindTextarea(textarea) {
    if (!textarea) return;
    textarea.addEventListener('input', function () {
      autosize(textarea);
    });
    textarea.addEventListener('compositionstart', function () {
      textarea.dataset.composing = '1';
    });
    textarea.addEventListener('compositionend', function () {
      delete textarea.dataset.composing;
    });
  }

  /* ---------------- Agent 工具调用 / 文件卡片（聊天页与 Agent 页共用） ---------------- */

  // 超过该行数的文件不再逐行生成 DOM，降级为一个 pre，避免上千节点拖慢页面
  var MAX_CODE_LINES = 120;

  function toolHtml(tool) {
    const item = tool || {};
    const running = item.status === 'running';
    return (
      '<div class="block tool ' + (running ? 'running' : 'done') + '">' +
      '<span class="bullet">●</span>' +
      '<div class="block-body">' +
      '<div class="tool-head">' +
      '<span class="tool-name">' + esc(item.tool || 'Bash') + '</span> ' +
      '<span class="tool-arg">' + esc(item.arg || '') + '</span>' +
      (running ? '<span class="tool-state">运行中</span>' : '') +
      '</div>' +
      (item.output ? '<div class="tool-out">' + esc(item.output) + '</div>' : '') +
      '</div>' +
      '</div>'
    );
  }

  function fileHtml(file) {
    const item = file || {};
    const path = String(item.path || 'untitled');
    const code = String(item.code || '');
    const lines = code.replace(/\n$/, '').split('\n');
    const collapsed = lines.length > MAX_CODE_LINES;
    const body = collapsed
      ? '<pre class="code-plain">' + esc(code.replace(/\n$/, '')) + '</pre>'
      : lines
          .map(function (line, index) {
            return (
              '<div class="code-line">' +
              '<span class="ln">' + (index + 1) + '</span>' +
              '<span class="lc">' + esc(line) + '</span>' +
              '</div>'
            );
          })
          .join('');
    const stat = lines.length + ' lines' + (collapsed ? '（过长，已折叠为纯文本）' : '');

    return (
      '<div class="file">' +
      '<div class="file-head">' +
      '<span class="file-path">' + esc(path) + '</span>' +
      '<span class="file-stat">' + esc(stat) + '</span>' +
      '<span class="file-actions">' +
      '<button class="file-btn" type="button" data-copy-file="' + esc(path) + '">复制</button>' +
      '<button class="file-btn" type="button" data-download-file="' + esc(path) + '">下载</button>' +
      '</span>' +
      '</div>' +
      '<div class="code-body">' + body + '</div>' +
      '</div>'
    );
  }

  function filesHtml(message) {
    const files = message && Array.isArray(message.files) ? message.files : [];
    return files.map(fileHtml).join('');
  }

  /* ---------------- 朗读按钮（聊天页与 Agent 页共用） ----------------
     getText(messageId) 由调用方按自己的会话结构提供文本来源。 */

  function mountTtsButton(container, message, getText) {
    if (!container) return;
    container.innerHTML = '';
    const tts = window.NovaTTS;
    if (!tts || !message || message.streaming) return;
    if (!String(message.text || '').trim()) return;

    const active = typeof tts.speakingId === 'function' && tts.speakingId() === message.id;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tts-btn' + (active ? ' speaking' : '');
    button.dataset.ttsId = message.id;
    button.title = active ? '停止朗读' : '朗读';
    button.setAttribute('aria-label', active ? '停止朗读' : '朗读');
    button.innerHTML =
      '<span class="tts-icon">' + (active ? '⏹' : '🔊') + '</span>' +
      '<span class="tts-label">' + (active ? '停止' : '朗读') + '</span>';

    button.addEventListener('click', function () {
      if (!window.NovaTTS) return;
      window.NovaTTS.toggle(message.id, getText(message.id));
    });

    container.appendChild(button);
  }

  function syncTtsState(info, root) {
    const scope = root || document;
    const id = info && info.id ? String(info.id) : '';
    scope.querySelectorAll('.tts-btn').forEach(function (button) {
      const active = Boolean(id) && button.dataset.ttsId === id;
      button.classList.toggle('speaking', active);
      const icon = button.querySelector('.tts-icon');
      const label = button.querySelector('.tts-label');
      if (icon) icon.textContent = active ? '⏹' : '🔊';
      if (label) label.textContent = active ? '停止' : '朗读';
      button.title = active ? '停止朗读' : '朗读';
    });
  }

  window.Nova = {
    esc: esc,
    md: md,
    uuid: uuid,
    timeAgo: timeAgo,
    autosize: autosize,
    copyText: copyText,
    toast: toast,
    bindTextarea: bindTextarea,
    toolHtml: toolHtml,
    fileHtml: fileHtml,
    filesHtml: filesHtml,
    mountTtsButton: mountTtsButton,
    syncTtsState: syncTtsState,
  };
})();
