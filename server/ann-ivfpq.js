'use strict';

/**
 * 生产用 IVF-PQ 索引（纯 JS，无原生依赖）。
 *
 * 与 scripts/ann-lab/pq.js 的实验版相比，这里做了生产化改造：
 *   - 支持 int8 量化向量作为底库（1M 条只占 768MB，而不是 float32 的 2.9GiB）；
 *   - 检索命中 rerank 时按行临时反量化，不额外常驻内存；
 *   - 索引可序列化到磁盘，冷启动不必重新训练码本；
 *   - 训练/构建耗时、内存统计可直接上报。
 *
 * 结构：粗 k-means 质心（nlist）+ 每子空间 PQ 码本（m × ksub）+ ADC 查表检索。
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

function kmeans(samples, k, iterations, seed) {
  const n = samples.length;
  const dim = samples[0].length;
  const rand = mulberry32(seed || 12345);
  const centroids = new Float32Array(k * dim);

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
    // 增量更新「到最近质心的平方距离」，避免 O(n·c²·d) 的重算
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
    this.listed = null;
    this.order = null;
    this.offsets = null;
    // 底库：Float32Array（精确后端对照）或 Int8Array（省内存生产态）
    this.data = null;
    this.kind = 'float32';
    this.trained = false;
    this.trainMs = null;
    this.buildMs = 0;
    // int8 反量化快速路径的缓存（data 换底时按长度失效）
    this._int8View = null;
    this._deqTable = null;
  }

  /** int8 底库的反量化视图：一次建表、按字节取值，精排点积约快 3 倍。 */
  _ensureFastInt8() {
    if (this.kind !== 'int8' || !(this.data instanceof Uint8Array)) return false;
    if (this._int8View && this._int8View.length !== this.data.length) {
      this._int8View = null;
      this._deqTable = null;
    }
    if (!this._int8View) {
      this._int8View = new Int8Array(this.data.buffer, this.data.byteOffset, this.data.length);
      const deq = new Float32Array(256);
      for (let i = 0; i < 256; i += 1) deq[i] = (i - 128) / 127;
      this._deqTable = deq;
    }
    return true;
  }

  /** 精排用的单行点积：int8 走查表，float32 走原向量。 */
  _rowDot(query, index) {
    const dim = this.dim;
    if (this._ensureFastInt8()) {
      const base = index * dim;
      const src = this._int8View;
      const deq = this._deqTable;
      let dot = 0;
      for (let d = 0; d < dim; d += 1) dot += query[d] * deq[src[base + d] + 128];
      return dot;
    }
    const row = this._row(index);
    let dot = 0;
    for (let d = 0; d < dim; d += 1) dot += query[d] * row[d];
    return dot;
  }

  /** 取第 index 行（必要时写入 out 并返回）。 */
  _row(index, out) {
    const base = index * this.dim;
    if (this.kind === 'int8') {
      const src = this.data;
      const target = out || new Float32Array(this.dim);
      for (let d = 0; d < this.dim; d += 1) {
        let q = src[base + d];
        if (q > 127) q -= 256; // Buffer/Uint8Array 是无符号字节，负数按补码还原
        target[d] = q / 127;
      }
      return target;
    }
    if (out) {
      out.set(this.data.subarray(base, base + this.dim));
      return out;
    }
    return this.data.subarray(base, base + this.dim);
  }

  _sampleRows(indices) {
    const out = new Float32Array(indices.length * this.dim);
    const tmp = new Float32Array(this.dim);
    for (let i = 0; i < indices.length; i += 1) {
      this._row(indices[i], tmp);
      out.set(tmp, i * this.dim);
    }
    return out;
  }

  _sampleIndices(length, cap) {
    if (length <= cap) return Array.from({ length }, (_, i) => i);
    const rand = mulberry32(this.seed + 77);
    const picked = new Set();
    while (picked.size < cap) picked.add(Math.floor(rand() * length));
    return Array.from(picked);
  }

  /** 只在已有粗质心上重训 PQ 码本（改 m/ksub 时复用粗聚类，省去粗 k-means）。 */
  trainPqOnly() {
    if (!this.coarse || !this.count) throw new Error('trainPqOnly 需要先有粗质心和底库');
    const idx = this._sampleIndices(this.count, this.trainSample);
    const sampleMatrix = this._sampleRows(idx);
    const samples = [];
    for (let i = 0; i < idx.length; i += 1) {
      samples.push(sampleMatrix.subarray(i * this.dim, (i + 1) * this.dim));
    }
    const t1 = Date.now();
    this.codebooks = this._trainCodebooks(samples);
    this.trained = true;
    const tPq = Date.now() - t1;
    this.trainMs = { coarse: null, pq: tPq };
    return this.trainMs;
  }

  _trainCodebooks(samples) {
    const subDim = this.subDim;
    this.ksub = Math.max(2, Math.min(this.ksub, samples.length));
    const codebooks = new Float32Array(this.m * this.ksub * subDim);
    for (let mm = 0; mm < this.m; mm += 1) {
      const start = mm * subDim;
      const sub = samples.map((s) => s.subarray(start, start + subDim));
      const km = kmeans(sub, this.ksub, Math.max(4, this.kmIter - 2), this.seed + 1000 + mm);
      codebooks.set(km.centroids, mm * this.ksub * subDim);
    }
    return codebooks;
  }

  train() {
    const idx = this._sampleIndices(this.count, this.trainSample);
    const sampleMatrix = this._sampleRows(idx);
    const samples = [];
    for (let i = 0; i < idx.length; i += 1) {
      samples.push(sampleMatrix.subarray(i * this.dim, (i + 1) * this.dim));
    }

    // 小数据集（例如单条数据或调试）时必须收敛簇数，否则 k-means++ 选点会死循环
    this.nlist = Math.max(1, Math.min(this.nlist, samples.length));

    const t0 = Date.now();
    const coarse = kmeans(samples, this.nlist, this.kmIter, this.seed);
    const tCoarse = Date.now() - t0;

    const t1 = Date.now();
    const codebooks = this._trainCodebooks(samples);
    const tPq = Date.now() - t1;

    this.coarse = coarse.centroids;
    this.codebooks = codebooks;
    this.trained = true;
    this.trainMs = { coarse: tCoarse, pq: tPq };
    return this.trainMs;
  }

  build(data, kind) {
    this.data = data;
    this.kind = kind || (data instanceof Int8Array ? 'int8' : 'float32');
    this.count = data.length / this.dim;
    if (!this.trained) this.train();

    const n = this.count;
    const dim = this.dim;
    const m = this.m;
    const ksub = this.ksub;
    const subDim = this.subDim;
    const t0 = Date.now();

    const codes = new Uint8Array(n * m);
    const owners = new Int32Array(n);
    const listSizes = new Int32Array(this.nlist);
    const coarse = this.coarse;
    const row = new Float32Array(dim);

    for (let i = 0; i < n; i += 1) {
      this._row(i, row);
      const c = assignToCenters(row, coarse, this.nlist, dim);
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
            const diff = row[vBase + dd] - this.codebooks[cb + dd];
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

    this.listed = listed;
    this.order = order;
    this.offsets = offsets;
    this.buildMs = Date.now() - t0;
    return this.buildMs;
  }

  /**
   * 追加新行（T5 增量路径）：码本/质心保持不变，只对新向量做粗分配 + PQ 编码，
   * 然后把新旧倒排列表按簇合并。避免每次新增数据都重训全量索引。
   * @param {Int8Array|Uint8Array|Float32Array} rows 新行向量（newN*dim）
   * @param {'int8'|'float32'} kind 与底库一致的存储类型
   */
  appendRows(rows, kind) {
    if (!this.trained) throw new Error('appendRows 需要先完成训练');
    const dim = this.dim;
    const m = this.m;
    const ksub = this.ksub;
    const subDim = this.subDim;
    const newN = Math.floor(rows.length / dim);
    if (newN === 0) return 0;
    const oldCount = this.count;
    const row = new Float32Array(dim);

    const owners = new Int32Array(newN);
    const codes = new Uint8Array(newN * m);
    for (let i = 0; i < newN; i += 1) {
      const base = i * dim;
      if ((kind || this.kind) === 'int8') {
        for (let d = 0; d < dim; d += 1) {
          let q = rows[base + d];
          if (q > 127) q -= 256;
          row[d] = q / 127;
        }
      } else {
        for (let d = 0; d < dim; d += 1) row[d] = rows[base + d];
      }
      const c = assignToCenters(row, this.coarse, this.nlist, dim);
      owners[i] = c;
      for (let mm = 0; mm < m; mm += 1) {
        const cbBase = mm * ksub * subDim;
        const vBase = mm * subDim;
        let best = 0;
        let bestD = Infinity;
        for (let cc = 0; cc < ksub; cc += 1) {
          const cb = cbBase + cc * subDim;
          let d = 0;
          for (let dd = 0; dd < subDim; dd += 1) {
            const diff = row[vBase + dd] - this.codebooks[cb + dd];
            d += diff * diff;
            if (d >= bestD) break;
          }
          if (d < bestD) { bestD = d; best = cc; }
        }
        codes[i * m + mm] = best;
      }
    }

    const addedPerCluster = new Int32Array(this.nlist);
    for (let i = 0; i < newN; i += 1) addedPerCluster[owners[i]] += 1;

    const oldOffsets = this.offsets;
    const oldListed = this.listed;
    const oldOrder = this.order;
    const total = oldCount + newN;
    const offsets = new Int32Array(this.nlist + 1);
    for (let c = 0; c < this.nlist; c += 1) {
      const size = oldOffsets[c + 1] - oldOffsets[c] + addedPerCluster[c];
      offsets[c + 1] = offsets[c] + size;
    }
    const listed = new Uint8Array(total * m);
    const order = new Int32Array(total);
    const cursor = offsets.slice(0, this.nlist);
    for (let c = 0; c < this.nlist; c += 1) {
      const from = oldOffsets[c];
      const to = oldOffsets[c + 1];
      listed.set(oldListed.subarray(from * m, to * m), offsets[c] * m);
      order.set(oldOrder.subarray(from, to), offsets[c]);
      cursor[c] = offsets[c] + (to - from);
    }
    for (let i = 0; i < newN; i += 1) {
      const c = owners[i];
      const pos = cursor[c];
      listed.set(codes.subarray(i * m, (i + 1) * m), pos * m);
      order[pos] = oldCount + i;
      cursor[c] = pos + 1;
    }

    // 底库也要扩展，否则 rerank 取不到新行
    const oldData = this.data;
    const Ctor = oldData instanceof Float32Array ? Float32Array : Uint8Array;
    const data = new Ctor(oldData.length + rows.length);
    data.set(oldData, 0);
    data.set(rows, oldData.length);

    this.data = data;
    this.kind = kind || this.kind;
    this.listed = listed;
    this.order = order;
    this.offsets = offsets;
    this.count = total;
    this.appended = (this.appended || 0) + newN;
    return newN;
  }

  /** 检索：返回 top-k [{index, score}]。rerank>0 时用底库向量精排。 */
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

    if (rerank && rerank > 0 && this.data) {
      const pool = out.slice(0, Math.min(rerank, out.length));
      const scored = pool.map((entry) => ({ index: entry[1], score: this._rowDot(query, entry[1]) }));
      scored.sort((a, b) => b.score - a.score || a.index - b.index);
      return scored.slice(0, k);
    }
    return out.slice(0, k).map(([score, index]) => ({ index, score }));
  }

  /**
   * 混合候选池检索（生产默认路径）：
   *   1) 按「探测行数预算」而非固定簇数选取粗簇，避免大簇撑爆预算；
   *   2) ADC 同时维护全局 top-globalR 与每个被探测簇内 top-clusterC；
   *   3) 两类候选取并集后做精确点积，再返回 top-k。
   * 相比单纯加大 rerank，混合池让「真邻居落在少数几个簇」时仍能被簇内通道找回。
   * @param {object} opts { probeRows, probeClusters, globalR, clusterC }
   */
  searchHybrid(query, k, opts) {
    if (!this.trained || !this.coarse) throw new Error('searchHybrid 需要已训练索引');
    const o = opts || {};
    const probeRows = Math.max(1, Number(o.probeRows) || 0);
    const probeClusters = Math.max(0, Number(o.probeClusters) || 0);
    const globalR = Math.max(k, Number(o.globalR) || 2048);
    const clusterC = Math.max(0, Number(o.clusterC) || 0);
    const dim = this.dim;
    const m = this.m;
    const ksub = this.ksub;
    const subDim = this.subDim;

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

    let probed;
    if (probeClusters > 0) {
      probed = clusters.slice(0, Math.min(probeClusters, this.nlist));
    } else {
      probed = [];
      let scanned = 0;
      for (const c of clusters) {
        probed.push(c);
        scanned += this.offsets[c + 1] - this.offsets[c];
        if (scanned >= probeRows) break;
      }
    }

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

    const pool = new Set();
    const globalHeap = createTopK(globalR);
    for (const c of probed) {
      const start = this.offsets[c];
      const end = this.offsets[c + 1];
      // 簇本身不足 clusterC 行时直接全收，省掉小顶堆与排序开销
      const useLocal = clusterC > 0 && end - start > clusterC;
      const local = useLocal ? createTopK(clusterC) : null;
      for (let i = start; i < end; i += 1) {
        const base = i * m;
        let dot = 0;
        for (let mm = 0; mm < m; mm += 1) dot += lut[mm * ksub + this.listed[base + mm]];
        const row = this.order[i];
        globalHeap.push(dot, row);
        if (local) local.push(dot, row);
        else if (!useLocal && clusterC > 0) pool.add(row);
      }
      if (local) {
        for (const entry of local.sorted(clusterC)) pool.add(entry[1]);
      }
    }
    for (const entry of globalHeap.sorted(globalR)) pool.add(entry[1]);

    // 精排只保留 top-k：固定容量堆避免对数千个候选做全量对象排序
    const outHeap = createTopK(k);
    for (const index of pool) outHeap.push(this._rowDot(query, index), index);
    return outHeap.sorted(k).map(([score, index]) => ({ index, score }));
  }

  memoryBytes() {
    let bytes = 0;
    if (this.coarse) bytes += this.coarse.byteLength;
    if (this.codebooks) bytes += this.codebooks.byteLength;
    if (this.listed) bytes += this.listed.byteLength;
    if (this.order) bytes += this.order.byteLength;
    if (this.offsets) bytes += this.offsets.byteLength;
    if (this.data) bytes += this.data.byteLength;
    return bytes;
  }

  serialize() {
    const header = JSON.stringify({
      type: 'ivfpq',
      version: 1,
      dim: this.dim,
      nlist: this.nlist,
      m: this.m,
      ksub: this.ksub,
      count: this.count,
      kind: this.kind,
      trained: this.trained,
      trainMs: this.trainMs,
      buildMs: this.buildMs,
    });
    const headBuf = Buffer.from(header, 'utf8');
    const lengthBuf = Buffer.allocUnsafe(4);
    lengthBuf.writeUInt32LE(headBuf.length, 0);
    return Buffer.concat([
      lengthBuf,
      headBuf,
      Buffer.from(this.coarse.buffer, this.coarse.byteOffset, this.coarse.byteLength),
      Buffer.from(this.codebooks.buffer, this.codebooks.byteOffset, this.codebooks.byteLength),
      Buffer.from(this.listed.buffer, this.listed.byteOffset, this.listed.byteLength),
      Buffer.from(this.order.buffer, this.order.byteOffset, this.order.byteLength),
      Buffer.from(this.offsets.buffer, this.offsets.byteOffset, this.offsets.byteLength),
    ]);
  }

  static deserialize(buf) {
    if (buf.length < 4) throw new Error('ann 文件过短');
    const headerLen = buf.readUInt32LE(0);
    const header = JSON.parse(buf.slice(4, 4 + headerLen).toString('utf8'));
    if (header.type !== 'ivfpq') throw new Error('未知 ann 类型: ' + header.type);
    let offset = 4 + headerLen;
    const elementBytes = (Ctor) => (Ctor === Uint8Array ? 1 : 4);
    const readTyped = (bytes, Ctor) => {
      const src = buf.subarray(offset, offset + bytes);
      const dst = new Ctor(bytes / elementBytes(Ctor));
      // 用 Uint8Array 拷贝，避免 Buffer 子数组 byteOffset 未对齐导致 TypedArray 构造报错
      new Uint8Array(dst.buffer).set(new Uint8Array(src.buffer, src.byteOffset, bytes));
      offset += bytes;
      return dst;
    };
    const index = new IvfPQ({
      dim: header.dim,
      nlist: header.nlist,
      m: header.m,
      ksub: header.ksub,
      trainSample: 1,
      seed: 12345,
    });
    index.count = header.count;
    index.kind = header.kind === 'int8' ? 'int8' : 'float32';
    index.coarse = readTyped(header.nlist * header.dim * 4, Float32Array);
    index.codebooks = readTyped(header.m * header.ksub * index.subDim * 4, Float32Array);
    index.listed = readTyped(header.count * header.m, Uint8Array);
    index.order = readTyped(header.count * 4, Int32Array);
    index.offsets = readTyped((header.nlist + 1) * 4, Int32Array);
    index.trained = !!header.trained;
    index.trainMs = header.trainMs || null;
    index.buildMs = header.buildMs || 0;
    return index;
  }
}

/** 固定容量 top-k：分数降序，同分取下标小者（与 exact 后端一致）。 */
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
      // 注意方向：把「更差」的元素换到根部（根是当前保留集合里最差的一个）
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

function assignToCenters(vector, centroids, k, dim) {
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

module.exports = { IvfPQ, kmeans };
