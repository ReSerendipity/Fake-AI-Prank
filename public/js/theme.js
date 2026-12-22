(function () {
  'use strict';

  var KEY = 'nova.theme';
  var root = document.documentElement;
  var meta = document.querySelector('meta[name="theme-color"]');

  if (meta && !meta.dataset.dark) {
    meta.dataset.dark = meta.getAttribute('content') || '#0b0d12';
  }

  function systemTheme() {
    try {
      return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    } catch (err) {
      return 'dark';
    }
  }

  function storedTheme() {
    try {
      var value = localStorage.getItem(KEY);
      return value === 'light' || value === 'dark' ? value : null;
    } catch (err) {
      return null;
    }
  }

  function current() {
    return root.dataset.theme === 'light' ? 'light' : 'dark';
  }

  function paint(theme) {
    var next = theme === 'light' ? 'light' : 'dark';
    root.dataset.theme = next;

    if (meta) {
      meta.setAttribute('content', next === 'light' ? '#f6f7fb' : meta.dataset.dark || '#0b0d12');
    }

    document.querySelectorAll('[data-theme-toggle]').forEach(function (button) {
      // 图标表示“点一下会变成什么”
      button.textContent = next === 'light' ? '☾' : '☀';
      button.title = next === 'light' ? '切换到深色' : '切换到浅色';
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-pressed', next === 'light' ? 'true' : 'false');
    });
  }

  function save(theme) {
    try {
      localStorage.setItem(KEY, theme);
    } catch (err) {
      /* 隐私模式下可能写不进去，忽略 */
    }
  }

  function bind() {
    document.querySelectorAll('[data-theme-toggle]').forEach(function (button) {
      if (button.dataset.themeBound === '1') return;
      button.dataset.themeBound = '1';
      button.addEventListener('click', function () {
        var next = current() === 'light' ? 'dark' : 'light';
        save(next);
        paint(next);
      });
    });
    paint(current());
  }

  // 其他标签页切换主题时同步
  window.addEventListener('storage', function (event) {
    if (event.key !== KEY) return;
    paint(event.newValue === 'light' ? 'light' : 'dark');
  });

  // 没有手动选过时，跟随系统
  try {
    var media = window.matchMedia('(prefers-color-scheme: light)');
    media.addEventListener('change', function () {
      if (storedTheme()) return;
      paint(systemTheme());
    });
  } catch (err) {
    /* 老浏览器忽略 */
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bind);
  } else {
    bind();
  }

  window.NovaTheme = {
    current: current,
    set: function (theme) {
      save(theme);
      paint(theme);
    },
  };
})();
