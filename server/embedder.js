'use strict';

/**
 * 本地中文向量模型：bge-base-zh-v1.5（int8 量化，约 98MB，768 维）
 *
 * - 默认权重：models/bge-base-zh-v1.5/onnx/model_quantized.onnx
 * - 词表：<modelDir>/vocab.txt
 * - 分词：自己实现的 BERT WordPiece，不依赖任何原生模块
 * - 推理：onnxruntime-node，纯 CPU，句向量做 L2 归一化
 *
 * 模型文件缺失或加载失败时，尝试 fallbackModelDir；仍失败则降级为不可用，
 * 引擎会退回原来的关键词 + 二元组匹配，不影响服务启动。
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DEFAULT_MODEL_DIR = 'models/bge-base-zh-v1.5';
const DEFAULT_FALLBACK_DIR = 'models/bge-small-zh-v1.5';
const DEFAULT_DIM = 768;

const MAX_LEN = 512;
// 批量与线程数可用环境变量覆盖，供并行构建管线分片使用；默认值与线上一致。
const BATCH_SIZE = (() => {
  const raw = Number(process.env.NOVA_EMBED_BATCH);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 16;
})();
const INTRA_OP_THREADS = (() => {
  const raw = Number(process.env.NOVA_EMBED_THREADS);
  if (Number.isFinite(raw) && raw > 0) return Math.max(1, Math.floor(raw));
  return Math.min(4, Math.max(1, require('os').cpus().length - 1));
})();
const UNK = '[UNK]';
const MAX_CHARS_PER_WORD = 100;

let ort = null;
let session = null;
let vocab = null;
let dim = DEFAULT_DIM;
let ready = false;
let status = 'idle';
let lastError = null;
let initPromise = null;
let activeModelDir = null;
let activeModelFile = null;
let activeVocabFile = null;
let usedFallback = false;

function readConfigEmbedding() {
  try {
    // 延迟读取，避免循环依赖问题；config.js 是纯数据模块
    const config = require(path.join(ROOT, 'data', 'config.js'));
    return (config && config.embedding) || {};
  } catch (err) {
    return {};
  }
}

function resolveDir(input) {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  return path.isAbsolute(trimmed) ? trimmed : path.join(ROOT, trimmed);
}

function getModelCandidates() {
  const embedding = readConfigEmbedding();
  const envDir = process.env.NOVA_EMBED_MODEL_DIR;
  const primary = envDir || embedding.modelDir || DEFAULT_MODEL_DIR;
  const fallback = envDir ? null : (embedding.fallbackModelDir || DEFAULT_FALLBACK_DIR);
  const list = [];
  const seen = new Set();
  for (const dir of [primary, fallback]) {
    const resolved = resolveDir(dir);
    if (!resolved) continue;
    const key = resolved.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    list.push({ dir: resolved, label: String(dir) });
  }
  return list;
}

/* ---------------- BERT 分词 ---------------- */

function isCJK(cp) {
  return (
    (cp >= 0x4e00 && cp <= 0x9fff) ||
    (cp >= 0x3400 && cp <= 0x4dbf) ||
    (cp >= 0x20000 && cp <= 0x2a6df) ||
    (cp >= 0x2a700 && cp <= 0x2b73f) ||
    (cp >= 0x2b740 && cp <= 0x2b81f) ||
    (cp >= 0x2b820 && cp <= 0x2ceaf) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0x2f800 && cp <= 0x2fa1f)
  );
}

function isPunctuation(ch) {
  const cp = ch.codePointAt(0);
  if (
    (cp >= 33 && cp <= 47) ||
    (cp >= 58 && cp <= 64) ||
    (cp >= 91 && cp <= 96) ||
    (cp >= 123 && cp <= 126)
  ) {
    return true;
  }
  return /\p{P}/u.test(ch);
}

function cleanText(text) {
  let out = '';
  const src = String(text || '').normalize('NFC');
  for (const ch of src) {
    const cp = ch.codePointAt(0);
    if (cp === 0 || cp === 0xfffd) continue;
    // 控制字符直接丢弃
    if (cp < 0x20 || (cp >= 0x7f && cp <= 0x9f)) continue;
    // 各种空白统一成普通空格
    out += /\s/u.test(ch) ? ' ' : ch;
  }
  return out;
}

function padCJK(text) {
  let out = '';
  for (const ch of text) {
    if (isCJK(ch.codePointAt(0))) {
      out += ' ' + ch + ' ';
    } else {
      out += ch;
    }
  }
  return out;
}

function splitOnPunctuation(token) {
  const parts = [];
  let current = '';
  for (const ch of token) {
    if (isPunctuation(ch)) {
      if (current) parts.push(current);
      parts.push(ch);
      current = '';
    } else {
      current += ch;
    }
  }
  if (current) parts.push(current);
  return parts;
}

function wordPiece(token) {
  const chars = Array.from(token);
  if (chars.length > MAX_CHARS_PER_WORD) return [UNK];

  const pieces = [];
  let start = 0;
  while (start < chars.length) {
    let end = chars.length;
    let found = null;
    while (start < end) {
      let piece = chars.slice(start, end).join('');
      if (start > 0) piece = '##' + piece;
      if (vocab.has(piece)) {
        found = piece;
        break;
      }
      end -= 1;
    }
    if (found === null) return [UNK];
    pieces.push(found);
    start = end;
  }
  return pieces;
}

function tokenize(text) {
  const cleaned = padCJK(cleanText(text).toLowerCase());
  const words = cleaned.split(/\s+/).filter(Boolean);
  const tokens = [];
  for (const word of words) {
    for (const part of splitOnPunctuation(word)) {
      for (const piece of wordPiece(part)) {
        tokens.push(piece);
      }
    }
  }
  return tokens;
}

let truncationWarned = false;

function encode(text) {
  const ids = [vocab.get('[CLS]')];
  let truncated = false;
  for (const token of tokenize(text)) {
    if (ids.length >= MAX_LEN - 1) {
      truncated = true;
      break;
    }
    ids.push(vocab.has(token) ? vocab.get(token) : vocab.get(UNK));
  }
  ids.push(vocab.get('[SEP]'));
  if (truncated && !truncationWarned) {
    truncationWarned = true;
    console.warn(
      '[embedder] 输入超过 ' + MAX_LEN + ' token，已截断（仅提示一次，避免刷屏）'
    );
  }
  return ids;
}

/* ---------------- 向量计算 ---------------- */

function normalizeVector(vector) {
  let sum = 0;
  for (let i = 0; i < vector.length; i += 1) sum += vector[i] * vector[i];
  const length = Math.sqrt(sum) || 1;
  for (let i = 0; i < vector.length; i += 1) vector[i] /= length;
  return vector;
}

function cosine(a, b) {
  let dot = 0;
  for (let i = 0; i < a.length; i += 1) dot += a[i] * b[i];
  return dot;
}

/* ---------------- 模型加载 ---------------- */

function loadVocab(file) {
  const text = fs.readFileSync(file, 'utf8');
  const map = new Map();
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const token = lines[i];
    if (token === '' && i === lines.length - 1) continue;
    map.set(token, i);
  }
  return map;
}

async function embed(texts) {
  if (!ready) throw new Error('embedder 未就绪');

  const list = Array.isArray(texts) ? texts : [texts];
  const vectors = [];

  for (let start = 0; start < list.length; start += BATCH_SIZE) {
    const chunk = list.slice(start, start + BATCH_SIZE);
    const encoded = chunk.map((text) => encode(text));
    const seqLen = encoded.reduce((max, ids) => Math.max(max, ids.length), 0);
    const batch = encoded.length;

    const inputIds = new BigInt64Array(batch * seqLen);
    const attentionMask = new BigInt64Array(batch * seqLen);
    const tokenTypes = new BigInt64Array(batch * seqLen);

    for (let row = 0; row < batch; row += 1) {
      const ids = encoded[row];
      const offset = row * seqLen;
      for (let col = 0; col < ids.length; col += 1) {
        inputIds[offset + col] = BigInt(ids[col]);
        attentionMask[offset + col] = 1n;
      }
    }

    const output = await session.run({
      input_ids: new ort.Tensor('int64', inputIds, [batch, seqLen]),
      attention_mask: new ort.Tensor('int64', attentionMask, [batch, seqLen]),
      token_type_ids: new ort.Tensor('int64', tokenTypes, [batch, seqLen]),
    });

    const hidden = output.last_hidden_state;
    dim = hidden.dims[2];

    for (let row = 0; row < batch; row += 1) {
      const vector = new Float32Array(dim);
      let count = 0;
      for (let col = 0; col < seqLen; col += 1) {
        if (!attentionMask[row * seqLen + col]) continue;
        count += 1;
        const base = (row * seqLen + col) * dim;
        for (let d = 0; d < dim; d += 1) vector[d] += hidden.data[base + d];
      }
      if (count > 0) {
        for (let d = 0; d < dim; d += 1) vector[d] /= count;
      }
      vectors.push(normalizeVector(vector));
    }
  }

  return vectors;
}

async function tryLoadCandidate(candidate) {
  const modelFile = path.join(candidate.dir, 'onnx', 'model_quantized.onnx');
  const vocabFile = path.join(candidate.dir, 'vocab.txt');
  if (!fs.existsSync(modelFile)) {
    const err = new Error('找不到模型文件 ' + modelFile);
    err.code = 'missing';
    throw err;
  }
  if (!fs.existsSync(vocabFile)) {
    const err = new Error('找不到词表文件 ' + vocabFile);
    err.code = 'missing';
    throw err;
  }

  if (!ort) ort = require('onnxruntime-node');
  const loadedVocab = loadVocab(vocabFile);
  const loadedSession = await ort.InferenceSession.create(modelFile, {
    intraOpNumThreads: INTRA_OP_THREADS,
    interOpNumThreads: 1,
    graphOptimizationLevel: 'all',
  });

  vocab = loadedVocab;
  session = loadedSession;
  activeModelDir = candidate.dir;
  activeModelFile = modelFile;
  activeVocabFile = vocabFile;
}

async function init() {
  if (ready) return true;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const candidates = getModelCandidates();
    const errors = [];

    status = 'loading';
    for (let i = 0; i < candidates.length; i += 1) {
      const candidate = candidates[i];
      try {
        await tryLoadCandidate(candidate);
        ready = true;
        status = 'ready';
        usedFallback = i > 0;
        lastError = errors.length > 0 ? errors.join(' | ') : null;
        // 预热一次，避免第一次真实请求变慢
        await embed(['预热']);
        console.log('[embedder] 已加载模型: ' + activeModelDir + (usedFallback ? ' (fallback)' : ''));
        return true;
      } catch (err) {
        errors.push(candidate.label + ': ' + err.message);
        // 继续尝试下一个候选
      }
    }

    ready = false;
    session = null;
    vocab = null;
    activeModelDir = null;
    activeModelFile = null;
    activeVocabFile = null;
    usedFallback = false;
    const msg = errors.join(' | ') || 'no model candidate';
    const missingOnly = errors.length > 0 && errors.every((e) => /找不到/.test(e));
    status = missingOnly ? 'missing' : 'error';
    lastError = msg;
    console.warn('[embedder] 模型加载失败，降级为关键词匹配: ' + msg);
    return false;
  })();

  try {
    return await initPromise;
  } finally {
    initPromise = null;
  }
}

function info() {
  return {
    ready,
    status,
    error: lastError,
    model: activeModelDir ? path.basename(activeModelDir) : path.basename(DEFAULT_MODEL_DIR),
    modelDir: activeModelDir,
    dim: ready ? dim : DEFAULT_DIM,
    fallback: usedFallback,
  };
}

module.exports = {
  init,
  embed,
  cosine,
  normalizeVector,
  tokenize,
  info,
  isReady: () => ready,
  get MODEL_FILE() { return activeModelFile; },
  get VOCAB_FILE() { return activeVocabFile; },
};
