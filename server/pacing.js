'use strict';

/**
 * 打字节奏拟真（纯函数，零依赖，rng 可注入，可单测）。
 *
 * 目标：让流式输出像真人打字，而不是均匀抖动。
 * 五条规则：起手停顿 / 标点停顿 / 连打 burst / 偶发卡顿 / 收尾不拖长。
 * 关键约束：平均字符间隔必须贴近 1000/rate（±15% 以内），
 *          所以所有“额外时间”都由 burst 加速 + 累计误差回正抵消掉。
 *
 * 用法（server/index.js 的 streamText）：
 *   for (const chunk of pacing.planChunks(text, { rate, intensity, rng })) {
 *     await sleep(chunk.delay);   // 先把这一块的等待走完，再吐字
 *     emit(chunk.text);
 *   }
 */

// 认为会引发停顿的标点（中英文都算）
const PUNCT_CHARS = '，。！？；：、,.!?;:';
const PUNCT = new Set(Array.from(PUNCT_CHARS));

// 默认强度：0=关闭拟真（匀速），1=最强
const DEFAULT_INTENSITY = 0.7;

// 会话 settings.pacing 的缺省值（config.streaming.pacing 缺失时的兜底）
const DEFAULT_SETTINGS = { enabled: true, intensity: DEFAULT_INTENSITY };

/**
 * 规则表。区间是 intensity=1 时的最强值，实际按 intensity 线性插值：
 *   factor = 1 + intensity * (rule - 1)
 * 所以 intensity=0 时所有倍率退化为 1（纯匀速）。
 */
const RULES = {
  // 起手停顿：每段流的第一块额外等待 80~200ms
  startPause: { min: 80, max: 200 },
  // 标点停顿：上一块以标点结尾时，这一块延迟 ×1.8~2.8
  punctPause: { min: 1.8, max: 2.8 },
  // 段落分隔（\n\n）在标点停顿基础上再 ×1.5
  paragraphPause: 1.5,
  // 连打 burst：普通字符稍微加速，用来抵消标点/卡顿多花的时间
  burst: { min: 0.85, max: 1.0 },
  // 偶发卡顿：intensity=1 时约 10% 概率 ×1.4~2.2
  stallChance: 0.1,
  stall: { min: 1.4, max: 2.2 },
};

// 单块最短延迟，避免回正把延迟压到 0 或负数
const MIN_DELAY_MS = 4;
// 累计误差回正强度（0.5 = 每块只还一半，保留节奏感）
const CORRECTION_GAIN = 0.5;
// 单块最多回正 ±35% 的名义时长，防止一个大停顿被一块全额吃掉
const CORRECTION_CLAMP = 0.35;
// 收尾区：最后这么多个字不再叠加长延迟
const TAIL_CHARS = 5;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function numberOr(value, fallback) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

/** 强度归一化到 0..1；非法值回落到默认 0.7。 */
function normalizeIntensity(value) {
  if (value == null) return DEFAULT_INTENSITY;
  return clamp(numberOr(value, DEFAULT_INTENSITY), 0, 1);
}

/**
 * settings.pacing 归一化：enabled 只认布尔，intensity 夹到 0..1。
 * 缺省值来自 defaults（会话默认值 / config.streaming.pacing）。
 */
function normalizeSettings(value, defaults) {
  const fallback = defaults && typeof defaults === 'object' ? defaults : DEFAULT_SETTINGS;
  const raw = value && typeof value === 'object' ? value : {};
  const enabled =
    typeof raw.enabled === 'boolean'
      ? raw.enabled
      : typeof fallback.enabled === 'boolean'
        ? fallback.enabled
        : DEFAULT_SETTINGS.enabled;
  return {
    enabled: enabled,
    intensity: clamp(
      numberOr(raw.intensity, numberOr(fallback.intensity, DEFAULT_SETTINGS.intensity)),
      0,
      1
    ),
  };
}

function rand(rng, min, max) {
  const roll = clamp(numberOr(rng(), 0.5), 0, 0.999999);
  return min + (max - min) * roll;
}

function isPunct(char) {
  return PUNCT.has(char);
}

/** 一块的节奏状态：调用方持有，逐块传递。 */
function createState() {
  return {
    chunks: 0,
    prevChar: '',
    // 上一块结尾留下的停顿暗示：{ kind: 'punct'|'paragraph', mult }
    pending: null,
    lastKind: 'plain',
    // 名义累计时长（只按字数算）与实际累计时长（含停顿），用于回正
    nominalMs: 0,
    elapsedMs: 0,
    lastDelay: 0,
  };
}

/**
 * 选下一块的字符数：普通文本以 2~3 字为主（连打 burst），
 * 标点/换行自己单独成块，让停顿落在标点后面更自然。
 * intensity=0（关闭拟真）时固定 2 字/块，保证匀速。
 */
function pickSize(chars, index, rng, intensity) {
  const remaining = chars.length - index;
  if (remaining <= 0) return 0;
  if (intensity <= 0) return Math.min(2, remaining);

  const next = chars[index];
  const after = chars[index + 1] || '';

  // 收尾不切碎
  if (remaining <= 3) return remaining;
  // 标点/换行单独成块
  if (isPunct(next) || next === '\n') return 1;
  if (remaining <= 4) return 2;
  // 下一个字符是标点时让出位置，避免标点被夹在块中间
  if (isPunct(after) || after === '\n') return rng() < 0.5 ? 1 : 2;

  const roll = rng();
  if (roll < 0.6) return 3;
  if (roll < 0.9) return 2;
  return 1;
}

/** 公开版 pickChunkSize：给单测/脚本用，输入整段文本。 */
function pickChunkSize(options) {
  const opts = options || {};
  const chars = Array.from(String(opts.text == null ? '' : opts.text));
  const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
  return pickSize(chars, numberOr(opts.index, 0), rng, normalizeIntensity(opts.intensity));
}

/**
 * 计算「即将发出的这一块」需要等待多少毫秒，并推进 state。
 *
 * 语义说明：
 * - 延迟属于“这一块出现前的等待”，所以标点停顿作用在标点之后的下一块上；
 * - 内部用 cumulative nominal/elapsed 做误差回正，保证平均速率不漂。
 *
 * @param {object} options
 * @param {string} options.chunkText  这一块的文字
 * @param {string} [options.prevChar] 上一块的最后一个字（缺省用 state.prevChar）
 * @param {number} options.rate       字/秒
 * @param {function} [options.rng]    返回 [0,1) 的函数，默认 Math.random
 * @param {object} [options.state]    createState() 的实例
 * @param {number} [options.intensity] 0..1
 * @param {number} [options.remaining] 含当前块还剩多少字（用于收尾区）
 * @returns {number} 毫秒
 */
function computeChunkDelay(options) {
  const opts = options || {};
  const state = opts.state && typeof opts.state === 'object' ? opts.state : createState();
  const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
  const intensity =
    opts.intensity == null ? DEFAULT_INTENSITY : normalizeIntensity(opts.intensity);
  const rate = Math.max(1, numberOr(opts.rate, 28));

  const chars = Array.from(String(opts.chunkText == null ? '' : opts.chunkText));
  const size = Math.max(1, chars.length);
  const totalChars = Math.max(size, numberOr(opts.totalChars, size));
  const remaining = Math.max(0, numberOr(opts.remaining, totalChars - numberOr(opts.charIndex, 0)));

  const base = 1000 / rate;
  const nominal = size * base;
  // 收尾区：最后几个字不再叠加标点停顿 / 卡顿
  const tail = remaining <= TAIL_CHARS;

  let factor = 1;
  let kind = 'plain';

  // 1. 连打 burst：普通字符略快
  if (intensity > 0) {
    const burst = rand(rng, RULES.burst.min, RULES.burst.max);
    factor *= 1 + intensity * (burst - 1);
  }

  // 2. 上一块结尾留下的标点 / 段落停顿
  if (intensity > 0 && state.pending && !tail) {
    kind = state.pending.kind;
    factor *= 1 + intensity * (state.pending.mult - 1);
  }

  // 3. 偶发卡顿：避免节奏过于规律
  if (intensity > 0 && !tail && rng() < RULES.stallChance * intensity) {
    factor *= 1 + intensity * (rand(rng, RULES.stall.min, RULES.stall.max) - 1);
    if (kind === 'plain') kind = 'stall';
  }

  let delay = nominal * factor;

  // 4. 平均速率回正：把累计偏差（正=已经超时）分摊到后续块上
  if (intensity > 0) {
    const drift = state.elapsedMs - state.nominalMs;
    const correction = clamp(
      -CORRECTION_GAIN * drift,
      -CORRECTION_CLAMP * nominal,
      CORRECTION_CLAMP * nominal
    );
    delay += correction;
  }

  // 5. 起手停顿：每段流的第一块额外等 80~200ms
  if (intensity > 0 && state.chunks === 0) {
    delay += intensity * rand(rng, RULES.startPause.min, RULES.startPause.max);
  }

  delay = Math.max(MIN_DELAY_MS, delay);

  // 6. 记录本块结尾对下一块的停顿暗示
  const prev =
    typeof opts.prevChar === 'string' ? opts.prevChar : state.prevChar;
  const last = chars.length > 0 ? chars[chars.length - 1] : prev;
  state.prevChar = last;
  state.pending = null;

  if (intensity > 0) {
    if (last === '\n' && prev === '\n') {
      // 段落分隔：标点级停顿再 ×1.5
      state.pending = {
        kind: 'paragraph',
        mult: rand(rng, RULES.punctPause.min, RULES.punctPause.max) * RULES.paragraphPause,
      };
    } else if (isPunct(last)) {
      state.pending = { kind: 'punct', mult: rand(rng, RULES.punctPause.min, RULES.punctPause.max) };
    }
  }

  state.chunks += 1;
  state.lastKind = kind;
  state.nominalMs += nominal;
  state.elapsedMs += delay;
  state.lastDelay = delay;

  return delay;
}

/**
 * 把一整段文本拆成带延迟的块序列（服务端的 streamText 和验证脚本共用这一份逻辑，
 * 避免两处实现漂移）。
 *
 * yield { index, text, delay, kind }
 */
function* planChunks(text, options) {
  const opts = options || {};
  const chars = Array.from(String(text == null ? '' : text));
  const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
  const intensity = normalizeIntensity(opts.intensity);
  const rate = Math.max(1, numberOr(opts.rate, 28));
  const state = opts.state || createState();

  let index = 0;
  while (index < chars.length) {
    const size = pickSize(chars, index, rng, intensity);
    const chunkText = chars.slice(index, index + size).join('');
    const start = index;
    const delay = computeChunkDelay({
      charIndex: index,
      chunkText: chunkText,
      prevChar: start > 0 ? chars[start - 1] : '',
      rate: rate,
      rng: rng,
      state: state,
      intensity: intensity,
      remaining: chars.length - index,
      totalChars: chars.length,
    });
    index += size;
    yield { index: start, text: chunkText, delay: delay, kind: state.lastKind };
  }
}

module.exports = {
  PUNCT_CHARS,
  DEFAULT_INTENSITY,
  DEFAULT_SETTINGS,
  RULES,
  MIN_DELAY_MS,
  TAIL_CHARS,
  clamp,
  normalizeIntensity,
  normalizeSettings,
  createState,
  pickChunkSize,
  computeChunkDelay,
  planChunks,
};
