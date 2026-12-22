'use strict';

/**
 * 抽样自命中检查：从每条剧本的 triggers/examples 里随机抽句子，
 * 跑真实匹配链路（关键词 + 语义），看抽到的结果里有没有它自己。
 * 用于大规模数据下发现「触发词被别的剧本抢走」的情况。
 *
 * 用法：node scripts/self-hit.js [--mode chat|agent|both] [--sample 1000] [--draws 6] [--seed 7]
 *      [--source trigger|example|both] [--min-rate 95]
 * 说明：同分候选是加权随机的，所以做 draws 次抽样，只要命中过一次就算通过。
 *      默认只抽 triggers：触发词的唯一性由 data-check 保证，是必须能召回自己的硬口径；
 *      examples 只是同一需求的不同说法（语义索引），与近义条目竞争是产品预期行为，
 *      单独用 --source both 观察，不参与默认门槛。
 */

const path = require('path');
const ROOT = path.join(__dirname, '..');
const engine = require(path.join(ROOT, 'server', 'engine.js'));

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

function parseArgs(argv) {
  const args = { mode: 'both', sample: 400, draws: 6, seed: 7, source: 'trigger', minRate: 95 };
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i].replace(/^--/, '');
    if (key === 'mode') args.mode = argv[++i];
    else if (key === 'sample') args.sample = Number(argv[++i]);
    else if (key === 'draws') args.draws = Number(argv[++i]);
    else if (key === 'seed') args.seed = Number(argv[++i]);
    else if (key === 'source') args.source = argv[++i];
    else if (key === 'min-rate') args.minRate = Number(argv[++i]);
  }
  return args;
}

function loadScenarios(mode) {
  const file = mode === 'chat' ? 'chat.js' : 'agent.js';
  const full = path.join(ROOT, 'data', file);
  delete require.cache[require.resolve(full)];
  return require(full);
}

function pickSamples(entries, count, rand, source) {
  const pool = [];
  for (const entry of entries) {
    const texts = concatTriggersExamples(entry, source);
    for (const item of texts) {
      if (item.text && item.text.trim()) pool.push({ id: entry.id, text: item.text, isTrigger: item.isTrigger });
    }
  }
  // 洗牌后取前 count 个
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, count);
}

function concatTriggersExamples(entry, source) {
  const out = [];
  if (source !== 'example') {
    for (const item of entry.triggers || []) out.push({ text: String(item == null ? '' : item).trim(), isTrigger: true });
  }
  if (source !== 'trigger') {
    for (const item of entry.examples || []) out.push({ text: String(item == null ? '' : item).trim(), isTrigger: false });
  }
  return out;
}

(async () => {
  const args = parseArgs(process.argv);
  await engine.initMatcher();

  const modes = args.mode === 'both' ? ['chat', 'agent'] : [args.mode];
  const rand = mulberry32(args.seed);
  let belowGate = 0;

  for (const mode of modes) {
    const scenarios = loadScenarios(mode);
    const samples = pickSamples(scenarios, args.sample, rand, args.source);
    let passed = 0;
    let trigTotal = 0;
    let trigPassed = 0;
    let exTotal = 0;
    let exPassed = 0;
    const misses = [];

    for (const sample of samples) {
      let seenOwner = false;
      let lastId = null;
      for (let draw = 0; draw < args.draws; draw += 1) {
        const result = await engine.matchScenario(sample.text, mode);
        lastId = result && result.scenario ? result.scenario.id : null;
        if (lastId === sample.id) {
          seenOwner = true;
          break;
        }
      }
      if (sample.isTrigger) { trigTotal += 1; if (seenOwner) trigPassed += 1; }
      else { exTotal += 1; if (seenOwner) exPassed += 1; }
      if (seenOwner) passed += 1;
      else if (misses.length < 30) {
        misses.push({ expected: sample.id, got: lastId, text: sample.text, source: sample.isTrigger ? 'trigger' : 'example' });
      }
    }

    const rate = samples.length ? (passed / samples.length) * 100 : 0;
    console.log(
      '[' + mode + '] 抽样 ' + samples.length + ' 条（source=' + args.source + '），自命中 ' +
      passed + ' 条（' + rate.toFixed(1) + '%）；触发词 ' +
      trigPassed + '/' + trigTotal + '，示例 ' + exPassed + '/' + exTotal
    );
    for (const miss of misses) {
      console.log('  MISS[' + miss.source + '] 期望=' + miss.expected + ' 实得=' + miss.got + ' 文本="' + miss.text + '"');
    }
    if (rate < args.minRate) belowGate += 1;
  }

  process.exitCode = belowGate === 0 ? 0 : 1;
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
