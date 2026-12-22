'use strict';

/**
 * 语义检索后端抽象：exact（全量精确）/ ann（IVF-PQ 近似）。
 *
 * - exact：与改造前的全量 float32 点积完全等价，作为对照与回滚基准；
 * - ann：底库用 int8 量化向量（省内存），ADC 粗排 + 原向量精排，索引可落盘。
 *
 * 选择开关：config.matching.semantic.backend，或环境变量 NOVA_SEMANTIC_BACKEND=exact|ann。
 * 参数开关：NOVA_ANN_NLIST / NOVA_ANN_M / NOVA_ANN_KSUB / NOVA_ANN_NPROBE / NOVA_ANN_RERANK。
 */

const fs = require('fs');
const path = require('path');
const { IvfPQ } = require('./ann-ivfpq');

const CACHE_DIR = path.join(__dirname, '..', '.cache');

function num(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

/** 全量精确后端：与历史实现逐行等价。 */
class ExactBackend {
  constructor(dim, vectors) {
    this.kind = 'exact';
    this.dim = dim;
    this.vectors = vectors; // Float32Array
    this.count = vectors.length / dim;
  }

  forEachScore(query, fn) {
    const { dim, vectors, count } = this;
    for (let row = 0; row < count; row += 1) {
      const base = row * dim;
      let dot = 0;
      for (let d = 0; d < dim; d += 1) dot += query[d] * vectors[base + d];
      fn(row, dot);
    }
  }

  topK(query, k) {
    const out = [];
    this.forEachScore(query, (row, score) => out.push({ row, score }));
    out.sort((a, b) => b.score - a.score || a.row - b.row);
    return out.slice(0, k);
  }

  memoryBytes() {
    return this.vectors.byteLength;
  }
}

/** IVF-PQ 后端：底库 int8，检索走 ADC + 精排。 */
class AnnBackend {
  constructor(dim, data, kind, params) {
    this.kind = 'ann';
    this.dim = dim;
    this.data = data;
    this.params = params;
    this.index = new IvfPQ({
      dim,
      nlist: params.nlist,
      m: params.m,
      ksub: params.ksub,
      trainSample: params.trainSample,
      seed: params.seed,
      kmIter: params.kmIter,
    });
    this.index.build(data, kind === 'int8' ? 'int8' : 'float32');
    this.count = this.index.count;
  }

  _checkHeader(index, dim, data, params) {
    if (index.dim !== dim || index.count !== data.length / dim) throw new Error('ann 索引与底库不匹配');
    // m/ksub 变了却复用旧文件会让 PQ 码本维度错位，宁可重训也不能静默降级
    if (index.m !== params.m || index.ksub !== params.ksub) {
      throw new Error(`ann 索引 m/ksub=${index.m}/${index.ksub} 与当前参数 ${params.m}/${params.ksub} 不一致`);
    }
  }

  static loadFromFile(file, dim, data, kind, params) {
    const backend = Object.create(AnnBackend.prototype);
    backend.kind = 'ann';
    backend.dim = dim;
    backend.data = data;
    backend.params = params;
    backend.index = IvfPQ.deserialize(fs.readFileSync(file));
    backend._checkHeader(backend.index, dim, data, params);
    // 反序列化只恢复码本/倒排，不恢复底库；必须把外部底库挂回去，
    // 否则检索会跳过「用原向量精排」这一步，退化成 ADC 粗分（召回与分数都会失真）。
    backend.index.data = data;
    backend.index.kind = kind === 'int8' ? 'int8' : 'float32';
    backend.count = backend.index.count;
    return backend;
  }

  /**
   * 参数变更（典型是 m/ksub）后复用旧文件的粗质心，仅重训 PQ 码本并重建倒排。
   * 比全量重训省一次粗 k-means，也让线上切参数可在分钟级完成。
   */
  static requantizeFromFile(file, dim, data, kind, params) {
    const prev = IvfPQ.deserialize(fs.readFileSync(file));
    if (prev.dim !== dim) throw new Error('ann 维度不匹配');
    if (prev.nlist !== params.nlist) throw new Error('ann nlist 与当前参数不一致，无法复用粗质心');
    const inst = new IvfPQ({
      dim,
      nlist: prev.nlist,
      m: params.m,
      ksub: params.ksub,
      trainSample: params.trainSample,
      seed: params.seed,
      kmIter: params.kmIter,
    });
    inst.data = data;
    inst.kind = kind === 'int8' ? 'int8' : 'float32';
    inst.count = data.length / dim;
    inst.coarse = prev.coarse;
    inst.trainPqOnly();
    inst.build(data, inst.kind);

    const backend = Object.create(AnnBackend.prototype);
    backend.kind = 'ann';
    backend.dim = dim;
    backend.data = data;
    backend.params = params;
    backend.index = inst;
    backend.count = inst.count;
    return backend;
  }

  _searchOpts() {
    const p = this.params;
    return { probeRows: p.probeRows, probeClusters: p.probeClusters || 0, globalR: p.globalR, clusterC: p.clusterC };
  }

  forEachScore(query, fn) {
    const hits = this.index.searchHybrid(query, this.params.topK, this._searchOpts());
    for (const hit of hits) fn(hit.index, hit.score);
  }

  topK(query, k) {
    return this.index.searchHybrid(query, k, this._searchOpts()).map((hit) => ({ row: hit.index, score: hit.score }));
  }

  memoryBytes() {
    return this.index.memoryBytes();
  }

  serialize() {
    return this.index.serialize();
  }
}

function resolveParams(count, config) {
  const raw = (config && config.matching && config.matching.semantic) || {};
  const ann = raw.ann || {};
  // nlist 按规模自动取 √(N/2)（20 万级≈316，百万级≈707），也可用 NOVA_ANN_NLIST 固定
  const envNlist = num(process.env.NOVA_ANN_NLIST, 0);
  const cfgNlist = num(ann.nlist, 0);
  const autoNlist = Math.min(2048, Math.max(16, Math.round(Math.sqrt(Math.max(1, count) / 2))));
  const nlist = envNlist || cfgNlist || autoNlist;

  // nprobe 只作为「固定簇数」覆盖项保留（实验/回滚用）；生产走行数预算探测。
  const envNprobe = num(process.env.NOVA_ANN_NPROBE, 0);
  const cfgNprobe = num(ann.nprobe, 0);
  const nprobe = envNprobe || cfgNprobe || 0;

  // 探测行数预算：与 √N 同速增长（23.6 万≈6.4 万行，100 万≈13.6 万行），
  // 保证簇大小分布不均时仍覆盖足够多的候选，且 ADC 扫描量可控。
  const autoProbeRows = Math.min(
    150000,
    Math.max(22000, Math.round(0.29 * Math.sqrt(Math.max(1, count) * 218992))),
  );
  // 每簇通道宽度：ADC 噪声会埋掉全局排名靠前的真邻居，用簇内 top-C 兜住。
  // 探测簇数与 N 无关（≈96），因此固定即可；334 条复校显示 32 已能保持 id/decision recall=1.000。
  const autoClusterC = 32;

  return {
    nlist,
    // 量化位宽：m=16 的 ADC 噪声会把真邻居压到 5.7 万~11 万名，混合池也难救；
    // 实测 m=64/ksub=64（384 bit）配合混合池在 tune 用例上 id/decision recall 均为 1.0。
    m: num(process.env.NOVA_ANN_M, num(ann.m, 64)),
    ksub: num(process.env.NOVA_ANN_KSUB, num(ann.ksub, 64)),
    nprobe,
    probeRows: num(process.env.NOVA_ANN_PROBE_ROWS, num(ann.probeRows, autoProbeRows)),
    globalR: num(
      process.env.NOVA_ANN_GLOBAL_R,
      num(process.env.NOVA_ANN_RERANK, num(ann.globalR, num(ann.rerank, 1024))),
    ),
    clusterC: num(process.env.NOVA_ANN_CLUSTER_C, num(ann.clusterC, autoClusterC)),
    topK: num(raw.topK, 64),
    trainSample: num(ann.trainSample, 20000),
    kmIter: num(ann.kmIter, 8),
    seed: num(ann.seed, 12345),
  };
}

function backendName(config) {
  const raw = (config && config.matching && config.matching.semantic) || {};
  const fromEnv = process.env.NOVA_SEMANTIC_BACKEND;
  if (fromEnv === 'exact' || fromEnv === 'ann') return fromEnv;
  return raw.backend === 'exact' ? 'exact' : 'ann';
}

/**
 * 增量更新 ANN（T5）：
 * - 若存在上一代索引文件且维度/条数匹配，直接 appendRows（不重训码本）；
 * - 否则用全量底库训练一个新索引。
 * 产物原子写入 annFile（ann-<mode>-<gen>.bin）。
 */
function appendOrTrainBackend(opts) {
  const params = resolveParams(opts.oldCount + opts.freshCount, opts.config);
  const dim = opts.dim;
  let index = null;
  let reused = false;

  if (opts.prevAnnFile && fs.existsSync(opts.prevAnnFile)) {
    try {
      const loaded = IvfPQ.deserialize(fs.readFileSync(opts.prevAnnFile));
      if (loaded.dim === dim && loaded.count === opts.oldCount) {
        index = loaded;
        reused = true;
      }
    } catch (err) {
      index = null;
    }
  }

  if (index) {
    index.data = opts.oldData;
    index.kind = opts.oldKind || 'int8';
    index.appendRows(opts.freshData, opts.freshKind || opts.oldKind || 'int8');
  } else {
    const Ctor = (opts.oldKind === 'float32' || opts.freshKind === 'float32') ? Float32Array : Uint8Array;
    const full = new Ctor(opts.oldData.length + opts.freshData.length);
    full.set(opts.oldData, 0);
    full.set(opts.freshData, opts.oldData.length);
    index = new IvfPQ({
      dim,
      nlist: params.nlist,
      m: params.m,
      ksub: params.ksub,
      trainSample: params.trainSample,
      seed: params.seed,
      kmIter: params.kmIter,
    });
    index.build(full, opts.oldKind === 'float32' ? 'float32' : 'int8');
  }

  fs.mkdirSync(path.dirname(opts.annFile), { recursive: true });
  const tmp = opts.annFile + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, index.serialize());
  fs.renameSync(tmp, opts.annFile);
  return {
    kind: 'ann',
    backend: 'ann',
    count: index.count,
    memoryBytes: index.memoryBytes(),
    appended: reused,
    params,
  };
}

function annCacheFile(modelTag, mode) {
  const safe = String(modelTag).replace(/[^a-zA-Z0-9_.-]+/g, '_');
  return path.join(CACHE_DIR, 'ann-' + safe + '-' + mode + '.bin');
}

/**
 * 建立后端。data 为 int8 或 float32 连续数组。
 * @param {object} opts { name, dim, data, kind, count, modelTag, mode, config,_annFile }
 */
function createBackend(opts) {
  const params = resolveParams(opts.count, opts.config);
  if (backendName(opts.config) === 'exact') {
    if (opts.kind !== 'float32') {
      throw new Error('exact 后端需要 float32 底库');
    }
    return new ExactBackend(opts.dim, opts.data);
  }
  const file = opts.annFile || annCacheFile(opts.modelTag, opts.mode);
  if (opts.allowLoadAnn !== false && fs.existsSync(file)) {
    try {
      return AnnBackend.loadFromFile(file, opts.dim, opts.data, opts.kind, params);
    } catch (err) {
      console.warn('[semantic] ann 索引加载失败，尝试复用粗质心重训: ' + err.message);
      try {
        const requantized = AnnBackend.requantizeFromFile(file, opts.dim, opts.data, opts.kind, params);
        // 把重训结果落盘，下次冷启动直接命中，不必再走重训路径
        try {
          fs.mkdirSync(CACHE_DIR, { recursive: true });
          const tmp = file + '.' + process.pid + '.tmp';
          fs.writeFileSync(tmp, requantized.serialize());
          fs.renameSync(tmp, file);
        } catch (writeErr) {
          console.warn('[semantic] ann 索引重训结果写盘失败: ' + writeErr.message);
        }
        return requantized;
      } catch (err2) {
        console.warn('[semantic] ann 索引重训失败，改为全量重建: ' + err2.message);
      }
    }
  }
  const backend = new AnnBackend(opts.dim, opts.data, opts.kind, params);
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    const tmp = file + '.' + process.pid + '.tmp';
    fs.writeFileSync(tmp, backend.serialize());
    fs.renameSync(tmp, file);
  } catch (err) {
    console.warn('[semantic] ann 索引写盘失败: ' + err.message);
  }
  return backend;
}

module.exports = {
  ExactBackend,
  AnnBackend,
  createBackend,
  appendOrTrainBackend,
  backendName,
  resolveParams,
  annCacheFile,
};
