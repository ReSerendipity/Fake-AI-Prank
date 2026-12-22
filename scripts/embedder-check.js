'use strict';

/**
 * P7 embedder 门禁：
 * - 默认加载应 ready 且 dim=768
 * - 指向不存在目录时 init 返回 false 且不抛异常（降级路径）
 */

const { spawnSync } = require('child_process');
const path = require('path');

async function main() {
  const engine = require('../server/engine');
  const embedder = require('../server/embedder');

  const ok = await engine.initMatcher();
  const info = engine.getMatcherInfo();
  const emb = embedder.info();

  const checks = [];
  checks.push(['initMatcher returned true', ok === true]);
  checks.push(['embedder.ready', emb.ready === true]);
  checks.push(['embedder.dim === 768', emb.dim === 768]);
  checks.push(['embedder.model is bge-base-zh-v1.5', emb.model === 'bge-base-zh-v1.5']);
  checks.push(['semantic.triggers === 565', info.triggers === 565]);
  checks.push(['semantic.ready', info.ready === true]);

  let allOk = true;
  for (const [name, pass] of checks) {
    console.log((pass ? 'PASS' : 'FAIL') + '  ' + name);
    if (!pass) allOk = false;
  }
  console.log('info:', JSON.stringify(emb));

  // Subprocess: nonexistent model dir should degrade gracefully (no throw)
  const childCode = `
    process.env.NOVA_EMBED_MODEL_DIR = '__no_such_model_dir__';
    const embedder = require('./server/embedder');
    embedder.init().then((ok) => {
      const info = embedder.info();
      console.log(JSON.stringify({ ok, ready: info.ready, status: info.status, hasError: !!info.error }));
      process.exit(ok === false && info.ready === false ? 0 : 1);
    }).catch((err) => {
      console.error('THROW:' + err.message);
      process.exit(2);
    });
  `;
  const r = spawnSync(process.execPath, ['-e', childCode], {
    cwd: path.join(__dirname, '..'),
    encoding: 'utf8',
    timeout: 60000,
  });
  const out = (r.stdout || '').trim();
  const err = (r.stderr || '').trim();
  console.log('degrade.stdout:', out);
  if (err) console.log('degrade.stderr:', err);
  let degradeOk = false;
  try {
    const parsed = JSON.parse(out.split(/\r?\n/).pop());
    degradeOk = parsed.ok === false && parsed.ready === false && (parsed.status === 'missing' || parsed.status === 'error');
  } catch (e) {
    degradeOk = false;
  }
  console.log((degradeOk ? 'PASS' : 'FAIL') + '  nonexistent model dir degrades gracefully');
  if (!degradeOk) allOk = false;

  if (!allOk) process.exit(1);
  console.log('EMBEDDER_CHECK PASS');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
