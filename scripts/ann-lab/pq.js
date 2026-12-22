'use strict';

/**
 * T3 ANN 实验：IVF-PQ（倒排 + 乘积量化）纯 JS 实现。
 * 仅用于 scripts/ann-lab/run.js 的选型评测，不含生产集成。
 *
 * 结构：
 *   - 粗量化：k-means 训练 nlist 个质心（在抽样样本上训练），编码时把每条向量归入最近质心；
 *   - PQ：m 个子空间各训练 ksub 个质心，编码为 m 个字节（ksub ≤ 256）；
 *   - 查询：nprobe 个最近粗簇做 ADC（查表累加），top-k 用最小堆。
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

/** 在样本上做 k-means（欧氏距离平方）。返回 {centroids: Float32Array, assignments: Int32Array} */
function kmeans(samples, k, iterations, seed) {
  const n = samples.length;
  const dim = samples[0].length;
  const rand = mulberry32(seed || 12345);
  const centroids = new Float32Array(k * dim);

  // k-means++ 初始化（增量维护最近质心距离，复杂度 O(n·k·d)）
  const first = Math.floor(rand() * n);
  centroids.set(samples[first], 0);
  const chosen = new Set([first]);
  const dist = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const s = samples[i];
    let d = 0;
    for (let dd = 0; dd < dim; dd += 1) {
      const diff = s[dd] - centroids[dd];
      d += diff * diff;
    }
    dist[i] = d;
  }
  for (let c = 1; c < k; c += 1) {
    let total = 0;
    for (let i = 0; i < n; i += 1) total += dist[i];
    let target = rand() * total;
    let pick = 0;
    for (let i = 0; i < n; i += 1) {
      target -= dist[i];
      if (target <= 0) { pick = i; break; }
    }
    while (chosen.has(pick)) pick = (pick + 1) % n;
    chosen.add(pick);
    centroids.set(samples[pick], c * dim);
    const center = samples[pick];
    for (let i = 0; i < n; i += 1) {
      const s = samples[i];
      let d = 0;
      for (let dd = 0; dd < dim; dd += 1) {
        const diff = s[dd] - center[dd];
        d += diff * diff;
        if (d >= dist[i]) break;
      }
      if (d < dist[i]) dist[i] = d;
    }
  }

  const assignments = new Int32Array(n);
  const counts = new Float64Array(k);
  for (let iter = 0; iter < iterations; iter += 1) {
    let changed = 0;
    for (let i = 0; i < n; i += 1) {
      const s = samples[i];
      let bestId = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c += 1) {
        const base = c * dim;
        let d = 0;
        for (let dd = 0; dd < dim; dd += 1) {
          const diff = s[dd] - centroids[base + dd];
          d += diff * diff;
          if (d >= bestD) break;
        }
        if (d < bestD) { bestD = d; bestId = c; }
      }
      if (assignments[i] !== bestId) { assignments[i] = bestId; changed += 1; }
    }
    centroids.fill(0);
    counts.fill(0);
    for (let i = 0; i < n; i += 1) {
      const c = assignments[i];
      const s = samples[i];
      const base = c * dim;
      for (let dd = 0; dd < dim; dd += 1) centroids[base + dd] += s[dd];
      counts[c] += 1;
    }
    for (let c = 0; c < k; c += 1) {
      if (counts[c] > 0) {
        const base = c * dim;
        for (let dd = 0; dd < dim; dd += 1) centroids[base + dd] /= counts[c];
      }
    }
    if (changed === 0) break;
  }
  return { centroids, assignments };
}

/**
 * 固定容量 top-k：比较规则为「分数降序，同分取下标小者」，
 * 与 exactTopK 完全一致，保证 recall@1 只在真正分数差异上判错。
 */
function createTopK(capacity) {
  const scores = new Float64Array(capacity);
  const indices = new Int32Array(capacity);
  let size = 0;
  const worse = (sa, ia, sb, ib) => (sa < sb) || (sa === sb && ia > ib);
  function siftUp(i) {
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!worse(scores[i], indices[i], scores[parent], indices[parent])) break;
      const ts = scores[i]; scores[i] = scores[parent]; scores[parent] = ts;
      const ti = indices[i]; indices[i] = indices[parent]; indices[parent] = ti;
      i = parent;
    }
  }
  function siftDown(i) {
    for (;;) {
      const left = i * 2 + 1;
      const right = left + 1;
      let worst = i;
      // 与 server/ann-ivfpq.js 保持一致：把「更差」的元素换到根部
      if (left < size && worse(scores[left], indices[left], scores[worst], indices[worst])) worst = left;
      if (right < size && worse(scores[right], indices[right], scores[worst], indices[worst])) worst = right;
      if (worst === i) break;
      const ts = scores[i]; scores[i] = scores[worst]; scores[worst] = ts;
      const ti = indices[i]; indices[i] = indices[worst]; indices[worst] = ti;
      i = worst;
    }
  }
  return {
    push(score, index) {
      if (size < capacity) {
        scores[size] = score; indices[size] = index; siftUp(size); size += 1;
      } else if (!worse(score, index, scores[0], indices[0])) {
        scores[0] = score; indices[0] = index; siftDown(0);
      }
    },
    sorted(k) {
      const out = [];
      for (let i = 0; i < size; i += 1) out.push([scores[i], indices[i]]);
      out.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
      return out.slice(0, k);
    },
  };
}

function euclideanAssign(vector, centroids, k, dim) {
  let bestId = 0;
  let bestD = Infinity;
  for (let c = 0; c < k; c += 1) {
    const base = c * dim;
    let d = 0;
    for (let dd = 0; dd < dim; dd += 1) {
      const diff = vector[dd] - centroids[base + dd];
      d += diff * diff;
      if (d >= bestD) break;
    }
    if (d < bestD) { bestD = d; bestId = c; }
  }
  return bestId;
}

class IvfPQ {
  /**
   * @param {object} opts { dim, nlist, m, ksub, trainSample, seed, kmIter }
   */
  constructor(opts) {
    this.dim = opts.dim;
    this.nlist = opts.nlist;
    this.m = opts.m;
    this.ksub = opts.ksub;
    this.subDim = Math.floor(this.dim / this.m);
    this.trainSample = opts.trainSample || 20000;
    this.seed = opts.seed || 12345;
    this.kmIter = opts.kmIter || 8;
    this.count = 0;
    this.coarse = null;
    this.codebooks = null;
    this.codes = null;
    this.listed = null;
    this.order = null;
    this.offsets = null;
    this.trained = false;
  }

  _sampleIndices(length, cap) {
    if (length <= cap) return Array.from({ length }, (_, i) => i);
    const rand = mulberry32(this.seed + 77);
    const picked = new Set();
    while (picked.size < cap) picked.add(Math.floor(rand() * length));
    return Array.from(picked);
  }

  train(rows) {
    const dim = this.dim;
    const idx = this._sampleIndices(rows.length, this.trainSample);
    const samples = idx.map((i) => rows[i]);

    const t0 = Date.now();
    const coarse = kmeans(samples, this.nlist, this.kmIter, this.seed);
    const tCoarse = Date.now() - t0;

    const t1 = Date.now();
    const subDim = this.subDim;
    const codebooks = new Float32Array(this.m * this.ksub * subDim);
    for (let mm = 0; mm < this.m; mm += 1) {
      const start = mm * subDim;
      const sub = samples.map((s) => s.subarray(start, start + subDim));
      const km = kmeans(sub, this.ksub, Math.max(4, this.kmIter - 2), this.seed + 1000 + mm);
      codebooks.set(km.centroids, mm * this.ksub * subDim);
    }
    const tPq = Date.now() - t1;

    this.coarse = coarse.centroids;
    this.codebooks = codebooks;
    this.trainMs = { coarse: tCoarse, pq: tPq };
    this.trained = true;
    return this.trainMs;
  }

  build(rows) {
    if (!this.trained) this.train(rows);
    const n = rows.length;
    const dim = this.dim;
    const m = this.m;
    const ksub = this.ksub;
    const subDim = this.subDim;
    const t0 = Date.now();

    const codes = new Uint8Array(n * m);
    const owners = new Int32Array(n);
    const listSizes = new Int32Array(this.nlist);
    const coarse = this.coarse;

    for (let i = 0; i < n; i += 1) {
      const v = rows[i];
      const c = euclideanAssign(v, coarse, this.nlist, dim);
      owners[i] = c;
      listSizes[c] += 1;
      for (let mm = 0; mm < m; mm += 1) {
        const base = mm * ksub * subDim;
        const vBase = mm * subDim;
        let best = 0;
        let bestD = Infinity;
        for (let cc = 0; cc < ksub; cc += 1) {
          const cb = base + cc * subDim;
          let d = 0;
          for (let dd = 0; dd < subDim; dd += 1) {
            const diff = v[vBase + dd] - this.codebooks[cb + dd];
            d += diff * diff;
            if (d >= bestD) break;
          }
          if (d < bestD) { bestD = d; best = cc; }
        }
        codes[i * m + mm] = best;
      }
    }

    const offsets = new Int32Array(this.nlist + 1);
    for (let c = 0; c < this.nlist; c += 1) offsets[c + 1] = offsets[c] + listSizes[c];
    const listed = new Uint8Array(n * m);
    const order = new Int32Array(n);
    const cursor = offsets.slice(0, this.nlist);
    for (let i = 0; i < n; i += 1) {
      const c = owners[i];
      const pos = cursor[c];
      order[pos] = i;
      listed.set(codes.subarray(i * m, i * m + m), pos * m);
      cursor[c] = pos + 1;
    }

    this.codes = codes;
    this.listed = listed;
    this.order = order;
    this.offsets = offsets;
    this.count = n;
    this.vectors = rows;
    this.buildMs = Date.now() - t0;
    return this.buildMs;
  }

  /** 查询：返回 top-k [{index, score}]（内积降序，归一化向量下等价余弦）。rerank>0 时用原始向量精排 ADC 前 rerank 名。 */
  search(query, k, nprobe, rerank) {
    const dim = this.dim;
    const m = this.m;
    const ksub = this.ksub;
    const subDim = this.subDim;

    const probeCount = Math.min(nprobe || 1, this.nlist);
    const coarseDist = new Float32Array(this.nlist);
    for (let c = 0; c < this.nlist; c += 1) {
      const base = c * dim;
      let d = 0;
      for (let dd = 0; dd < dim; dd += 1) {
        const diff = query[dd] - this.coarse[base + dd];
        d += diff * diff;
      }
      coarseDist[c] = d;
    }
    const clusters = Array.from({ length: this.nlist }, (_, i) => i);
    clusters.sort((a, b) => coarseDist[a] - coarseDist[b]);
    const probed = clusters.slice(0, probeCount);

    const lut = new Float32Array(m * ksub);
    for (let mm = 0; mm < m; mm += 1) {
      const base = mm * ksub * subDim;
      const qBase = mm * subDim;
      for (let cc = 0; cc < ksub; cc += 1) {
        const cb = base + cc * subDim;
        let dot = 0;
        for (let dd = 0; dd < subDim; dd += 1) dot += query[qBase + dd] * this.codebooks[cb + dd];
        lut[mm * ksub + cc] = dot;
      }
    }

    // ADC 阶段先取 capacity 个候选（供精排用），capacity = max(k, rerank)
    const capacity = Math.max(k, rerank || 0);
    const heap = createTopK(capacity);
    const push = (score, index) => heap.push(score, index);

    for (const c of probed) {
      const start = this.offsets[c];
      const end = this.offsets[c + 1];
      for (let i = start; i < end; i += 1) {
        const base = i * m;
        let dot = 0;
        for (let mm = 0; mm < m; mm += 1) dot += lut[mm * ksub + this.listed[base + mm]];
        push(dot, this.order[i]);
      }
    }
    const out = heap.sorted(Math.max(k, rerank || 0));
    if (rerank && rerank > 0 && this.vectors) {
      const pool = out.slice(0, Math.min(rerank, out.length));
      const scored = pool.map(([, index]) => {
        const v = this.vectors[index];
        let dot = 0;
        for (let d = 0; d < this.dim; d += 1) dot += query[d] * v[d];
        return { index, score: dot };
      });
      scored.sort((a, b) => b.score - a.score || a.index - b.index);
      return scored.slice(0, k);
    }
    return out.slice(0, k).map(([score, index]) => ({ index, score }));
  }

  memoryBytes() {
    let bytes = 0;
    if (this.coarse) bytes += this.coarse.byteLength;
    if (this.codebooks) bytes += this.codebooks.byteLength;
    if (this.codes) bytes += this.codes.byteLength;
    if (this.listed) bytes += this.listed.byteLength;
    if (this.order) bytes += this.order.byteLength;
    if (this.offsets) bytes += this.offsets.byteLength;
    return bytes;
  }
}

module.exports = { IvfPQ, kmeans };
