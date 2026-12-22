'use strict';

/**
 * T3 ANN 选型矩阵：按预设配置依次调用 run.js bench，把每条结果写成 JSONL。
 * 之所以用子进程串跑：每个配置的建索引（k-means 训练）可能十几分钟，
 * 单进程顺序执行、逐条落盘，中途中断也能看到已完成的部分。
 *
 * 用法：node scripts/ann-lab/matrix.js --corpus <prefix> --out <result.jsonl> [--only name1,name2]
 */

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..', '..');

function parseArgs(argv) {
  const args = { corpus: '', out: '', only: '' };
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i].replace(/^--/, '');
    const value = argv[++i];
    if (value === undefined) break;
    args[key] = value;
  }
  return args;
}

const QUERIES = 60;

// 参数扫描：先固定 m/ksub 扫 nlist/nprobe/rerank，再扫 m/ksub，最后 HNSW 小样本外推
const CONFIGS = [
  { name: 'exact', backend: 'exact', args: {} },
  {
    name: 'ivfpq-n64-m8-k32',
    backend: 'ivfpq',
    args: { nlist: 64, m: 8, ksub: 32, 'sweep-nprobe': '2,4,8,16', 'sweep-rerank': '0,64' },
  },
  {
    name: 'ivfpq-n128-m16-k64',
    backend: 'ivfpq',
    args: { nlist: 128, m: 16, ksub: 64, 'sweep-nprobe': '4,8,16,32', 'sweep-rerank': '64,128' },
  },
  {
    name: 'ivfpq-n256-m16-k64',
    backend: 'ivfpq',
    args: { nlist: 256, m: 16, ksub: 64, 'sweep-nprobe': '8,16,32', 'sweep-rerank': '128' },
  },
  {
    name: 'ivfpq-n256-m8-k32',
    backend: 'ivfpq',
    args: { nlist: 256, m: 8, ksub: 32, 'sweep-nprobe': '8,16,32', 'sweep-rerank': '64,128' },
  },
  {
    name: 'hnsw-20k-M16-efc128',
    backend: 'hnsw',
    limit: 20000,
    args: { M: 16, efc: 128, ef: 64 },
  },
  {
    name: 'hnsw-50k-M16-efc128',
    backend: 'hnsw',
    limit: 50000,
    args: { M: 16, efc: 128, ef: 64 },
  },
];

function runBench(config, corpus) {
  return new Promise((resolve, reject) => {
    const argv = [
      path.join(ROOT, 'scripts', 'ann-lab', 'run.js'),
      'bench',
      '--corpus', corpus,
      '--backend', config.backend,
      '--queries', String(QUERIES),
    ];
    if (config.limit) argv.push('--limit', String(config.limit));
    for (const [key, value] of Object.entries(config.args)) argv.push('--' + key, String(value));

    const child = spawn(process.execPath, argv, { cwd: ROOT });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => { out += d.toString(); });
    child.stderr.on('data', (d) => { err += d.toString(); });
    child.on('close', (code) => {
      const lines = out.split(/\r?\n/).filter((line) => line.trim().startsWith('{'));
      if (code !== 0 || lines.length === 0) {
        reject(new Error(config.name + ' 退出码 ' + code + ' stdout=' + out.slice(-800) + ' stderr=' + err.slice(-800)));
        return;
      }
      try {
        resolve(JSON.parse(lines[lines.length - 1]));
      } catch (e) {
        reject(new Error(config.name + ' 解析失败: ' + e.message));
      }
    });
  });
}

(async () => {
  const args = parseArgs(process.argv);
  if (!args.corpus || !args.out) {
    console.error('用法: node scripts/ann-lab/matrix.js --corpus <prefix> --out <result.jsonl>');
    process.exit(2);
  }
  const only = args.only ? new Set(args.only.split(',').map((s) => s.trim())) : null;
  const outStream = fs.createWriteStream(args.out, { flags: 'a' });

  for (const config of CONFIGS) {
    if (only && !only.has(config.name)) continue;
    process.stderr.write('[matrix] ' + config.name + ' 开始 ' + new Date().toISOString() + '\n');
    const started = Date.now();
    try {
      const result = await runBench(config, args.corpus);
      outStream.write(JSON.stringify({ name: config.name, config, result, elapsedMs: Date.now() - started }) + '\n');
      process.stderr.write('[matrix] ' + config.name + ' 完成 ' + (Date.now() - started) + 'ms\n');
    } catch (err) {
      outStream.write(JSON.stringify({ name: config.name, config, error: String(err.message) }) + '\n');
      process.stderr.write('[matrix] ' + config.name + ' 失败: ' + err.message + '\n');
    }
  }
  outStream.end();
})();
