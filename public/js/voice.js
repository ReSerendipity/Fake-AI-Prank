(function () {
  'use strict';

  /**
   * 语音输入（Web Speech API，零依赖）。
   *
   * - 浏览器不支持时：按钮保持 hidden，不报错、不影响发送。
   * - 点一下开始录音（zh-CN / interimResults / continuous=false），再点一下停止。
   * - 识别结果拼到输入框已有内容后面，光标置尾，并派发 input 事件，
   *   让页面自己的 autosize / 发送按钮状态逻辑照常跑。
   * - 失败只给一行轻提示，不抛未捕获异常。
   */

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

  function toast(text) {
    if (window.Nova && typeof window.Nova.toast === 'function') {
      window.Nova.toast(text);
      return;
    }
    // Nova 没加载时也不要抛异常，安静降级
  }

  function init() {
    const button = document.querySelector('[data-voice-btn]');
    const input = document.querySelector('[data-voice-input]');
    if (!button || !input) return;
    // 不支持 Web Speech：按钮保持 hidden，直接不接入
    if (!SR) return;

    button.hidden = false;

    let recognition = null;
    let listening = false;
    let baseText = '';
    let finalText = '';
    let interimText = '';
    let notice = '';

    function commit(value) {
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      // 光标置尾
      try {
        const end = input.value.length;
        input.setSelectionRange(end, end);
      } catch (err) {
        /* 某些浏览器在隐藏状态下不支持 setSelectionRange */
      }
    }

    function paint() {
      commit(baseText + finalText + interimText);
    }

    function setListening(value) {
      listening = value;
      button.classList.toggle('listening', value);
      button.setAttribute('aria-pressed', value ? 'true' : 'false');
      button.title = value ? '停止语音输入' : '语音输入';
    }

    function build() {
      const instance = new SR();
      instance.lang = 'zh-CN';
      instance.interimResults = true;
      instance.continuous = false;
      instance.maxAlternatives = 1;

      instance.onresult = function (event) {
        let interim = '';
        let final = '';
        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          const item = event.results[index];
          const alternative = item && item[0];
          const transcript = alternative && alternative.transcript ? alternative.transcript : '';
          if (item.isFinal) final += transcript;
          else interim += transcript;
        }
        if (final) finalText += final;
        interimText = interim;
        paint();
      };

      instance.onerror = function (event) {
        const code = (event && event.error) || '';
        if (code === 'aborted') return;
        if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
          notice = '需要麦克风权限';
        } else if (code === 'no-speech') {
          notice = '没听清，请再说一遍';
        } else if (code === 'network') {
          notice = '语音服务不可用，请检查网络';
        } else {
          notice = '没听清，请再说一遍';
        }
      };

      instance.onend = function () {
        setListening(false);
        interimText = '';
        // 用最终结果收尾；识别失败则保留用户原本输入的内容
        commit(baseText + finalText);
        if (notice) {
          toast(notice);
          notice = '';
        }
      };

      return instance;
    }

    function start() {
      if (listening) return;
      baseText = input.value;
      finalText = '';
      interimText = '';
      notice = '';
      try {
        if (!recognition) recognition = build();
        recognition.start();
        setListening(true);
      } catch (err) {
        // 重复 start / 权限异常：静默恢复按钮状态
        setListening(false);
        notice = '';
      }
    }

    function stop() {
      if (!recognition || !listening) return;
      try {
        recognition.stop();
      } catch (err) {
        setListening(false);
      }
    }

    button.addEventListener('click', function (event) {
      event.preventDefault();
      if (listening) stop();
      else start();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
