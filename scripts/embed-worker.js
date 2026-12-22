'use strict';

/**
 * 并行嵌入 worker：读取一个文本 JSON 文件（数组），把句向量写成二进制。
 * 由构建管线以子进程方式拉起多个实例，用于 T5 的并行 embed 阶段。
 *
 * 用法：
 *   node scripts/embed-worker.js --input <texts.json> --output <vecs.bin>
 * 输出 bin 格式：| uint32 count | uint32 dim | float32[count*dim] |
 * 标准输出只打印一行 ASCII JSON 摘要（中文走 stderr）。
 */

const fs = require('fs');
const path = require('path');

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i].replace(/^--/, '');
    args[key] = argv[++i];
  }
  return args;
}

(async () => {
  const args = parseArgs(process.argv);
  if (!args.input || !args.output) {
    console.error('usage: embed-worker --input <texts.json> --output <vecs.bin>');
    process.exit(2);
  }

  const embedder = require(path.join(__dirname, '..', 'server', 'embedder.js'));
  const ready = await embedder.init();
  if (!ready) {
    console.error('embedder 初始化失败: ' + (embedder.info().error || 'unknown'));
    process.exit(3);
  }

  const texts = JSON.parse(fs.readFileSync(args.input, 'utf8'));
  if (!Array.isArray(texts)) throw new Error('input 必须是字符串数组');

  const dim = embedder.info().dim;
  const out = new Float32Array(texts.length * dim);
  const batch = Number(process.env.NOVA_EMBED_BATCH || 16);

  const started = Date.now();
  let done = 0;
  for (let s = 0; s < texts.length; s += batch) {
    const chunk = texts.slice(s, s + batch);
    const vectors = await embedder.embed(chunk);
    for (let r = 0; r < vectors.length; r += 1) {
      out.set(vectors[r], (s + r) * dim);
    }
    done += vectors.length;
  }
  const elapsed = Date.now() - started;

  const header = Buffer.allocUnsafe(8);
  header.writeUInt32LE(texts.length, 0);
  header.writeUInt32LE(dim, 4);
  const payload = Buffer.from(out.buffer, out.byteOffset, out.byteLength);
  fs.writeFileSync(args.output, Buffer.concat([header, payload]));

  console.log(
    JSON.stringify({
      worker: 'embed',
      input: path.basename(args.input),
      output: path.basename(args.output),
      texts: done,
      dim,
      elapsedMs: elapsed,
      msPerText: +(elapsed / Math.max(1, done)).toFixed(2),
      pid: process.pid,
    })
  );
})().catch((err) => {
  console.error(err && err.stack ? err.stack : String(err));
  process.exit(1);
});
