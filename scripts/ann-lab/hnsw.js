'use strict';

/**
 * T3 ANN 实验：HNSW（纯 JS，内积版）最小实现。
 * 仅用于 scripts/ann-lab/run.js 的选型评测，不含生产集成。
 *
 * 说明：纯 JS 的图构建在 20 万级规模上成本极高，这里如实实现并测量小样本，
 * 用以外推“纯 JS HNSW 是否可行”，而不是凭感觉下结论。
 */

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class HNSW {
  /**
   * @param {object} opts { dim, M, efConstruction, efSearch, maxLevel, seed }
   */
  constructor(opts) {
    this.dim = opts.dim;
    this.M = opts.M || 16;
    this.efConstruction = opts.efConstruction || 128;
    this.efSearch = opts.efSearch || 64;
    this.maxLevel = opts.maxLevel || 12;
    this.rand = mulberry32(opts.seed || 999);
    this.count = 0;
    this.levels = []; // levels[i] = Int32Array 邻居（第 0 层）
    this.upper = []; // upper[l] = Map<nodeId, Int32Array>
    this.nodeLevel = [];
    this.enterPoint = -1;
    this.enterLevel = 0;
  }

  _levelOf() {
    let lvl = 0;
    while (lvl < this.maxLevel && this.rand() < 0.5) lvl += 1;
    return lvl;
  }

  _dot(a, b) {
    let s = 0;
    for (let d = 0; d < this.dim; d += 1) s += a[d] * b[d];
    return s;
  }

  _searchLayer(query, enterIds, ef, level) {
    const visited = new Set(enterIds);
    // 候选：分数降序（内积大优先）
    const candidates = enterIds.map((id) => ({ id, score: this._dot(query, this.rows[id]) }));
    candidates.sort((a, b) => b.score - a.score);
    let lowest = candidates.length ? candidates[candidates.length - 1].score : -Infinity;
    const result = candidates.slice(0, ef);

    while (candidates.length > 0) {
      const top = candidates.shift();
      if (top.score < lowest && result.length >= ef) break;
      const neighbors = this._neighbors(top.id, level);
      for (const nb of neighbors) {
        if (visited.has(nb)) continue;
        visited.add(nb);
        const score = this._dot(query, this.rows[nb]);
        if (result.length < ef || score > lowest) {
          candidates.push({ id: nb, score });
          candidates.sort((a, b) => b.score - a.score);
          result.push({ id: nb, score });
          result.sort((a, b) => b.score - a.score);
          if (result.length > ef) result.length = ef;
          lowest = result.length ? result[result.length - 1].score : -Infinity;
        }
      }
    }
    return result.slice(0, ef);
  }

  _neighbors(id, level) {
    if (level === 0) {
      const arr = this.levels[id];
      return arr ? Array.from(arr) : [];
    }
    const map = this.upper[level];
    const arr = map && map.get(id);
    return arr ? Array.from(arr) : [];
  }

  _setNeighbors(id, level, list) {
    if (level === 0) {
      this.levels[id] = Int32Array.from(list);
      return;
    }
    if (!this.upper[level]) this.upper[level] = new Map();
    this.upper[level].set(id, Int32Array.from(list));
  }

  _connect(query, nodeId, level, entryIds) {
    const found = this._searchLayer(query, entryIds || [this.enterPoint], this.efConstruction, level);
    const shuffled = found.slice(0, this.M);
    this._setNeighbors(nodeId, level, shuffled.map((x) => x.id));
    // 反向连接 + 简单剪枝（超过 M 时保留最近的 M 个）
    for (const cand of shuffled) {
      const list = this._neighbors(cand.id, level);
      list.push(nodeId);
      if (list.length > this.M) {
        const scored = list.map((other) => ({
          other,
          score: this._dot(this.rows[cand.id], this.rows[other]),
        }));
        scored.sort((a, b) => b.score - a.score);
        this._setNeighbors(cand.id, level, scored.slice(0, this.M).map((x) => x.other));
      } else {
        this._setNeighbors(cand.id, level, list);
      }
    }
    return found;
  }

  /** 逐条加入（rows 为向量数组，add 后不可再改） */
  add(rows) {
    this.rows = rows;
    const t0 = Date.now();
    for (let i = 0; i < rows.length; i += 1) {
      const level = this._levelOf();
      this.nodeLevel[i] = level;
      if (this.enterPoint < 0) {
        this.enterPoint = i;
        this.enterLevel = level;
        this._setNeighbors(i, 0, []);
        for (let l = 1; l <= level; l += 1) this._setNeighbors(i, l, []);
        this.count = i + 1;
        continue;
      }
      let ep = this.enterPoint;
      for (let l = this.enterLevel; l > level; l -= 1) {
        const found = this._searchLayer(rows[i], [ep], 1, l);
        if (found.length) ep = found[0].id;
      }
      // 从最高相关层逐层下降到第 0 层，每层用上一层的最好结果作为入口
      for (let l = Math.min(level, this.enterLevel); l >= 0; l -= 1) {
        const found = this._connect(rows[i], i, l, [ep]);
        if (found.length) ep = found[0].id;
      }
      if (level > this.enterLevel) {
        this.enterPoint = i;
        this.enterLevel = level;
      }
      this.count = i + 1;
    }
    this.buildMs = Date.now() - t0;
    return this.buildMs;
  }

  search(query, k) {
    let ep = this.enterPoint;
    for (let l = this.enterLevel; l > 0; l -= 1) {
      const found = this._searchLayer(query, [ep], 1, l);
      if (found.length) ep = found[0].id;
    }
    const found = this._searchLayer(query, [ep], Math.max(this.efSearch, k), 0);
    return found.slice(0, k);
  }

  memoryBytes() {
    let bytes = 0;
    for (const arr of this.levels) if (arr) bytes += arr.byteLength;
    for (const map of this.upper) {
      if (!map) continue;
      for (const arr of map.values()) bytes += arr.byteLength;
    }
    return bytes;
  }
}

module.exports = { HNSW };
