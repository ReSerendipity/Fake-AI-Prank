'use strict';

/**
 * 数据体检：加载 data/chat、data/agent，检查
 *   - id 唯一
 *   - 字段完整（title/triggers/reasoning/answer）
 *   - variants / toolCalls / files 结构
 *   - trigger 重复、过短、以及「A 的触发词被 B 的触发词包含」的潜在抢命中
 *
 * 用法：node scripts/data-check.js [--report]
 * 有 error 时退出码非 0；潜在冲突只警告。
 */

const path = require('path');
const ROOT = path.join(__dirname, '..');

function load(name) {
  delete require.cache[require.resolve(path.join(ROOT, 'data', name))];
  return require(path.join(ROOT, 'data', name));
}

function norm(text) {
  return String(text == null ? '' : text).trim();
}

function checkScenarios(list, mode, errors, warnings) {
  const ids = new Map();
  const triggerOwner = new Map(); // trigger -> [{id}]
  const prefixIndex = new Map(); // 2gram -> [trigger]

  let variantCount = 0;
  let textCount = 0;

  for (const item of list) {
    if (!item || typeof item !== 'object') {
      errors.push(mode + ': 存在非对象条目');
      continue;
    }
    const id = norm(item.id);
    if (!id) errors.push(mode + ': 条目缺少 id');
    else if (ids.has(id)) errors.push(mode + ': id 重复 -> ' + id);
    else ids.set(id, item);

    if (!norm(item.title)) errors.push(mode + '/' + id + ': 缺少 title');
    if (!Array.isArray(item.triggers) || item.triggers.length === 0) {
      errors.push(mode + '/' + id + ': triggers 为空');
    }

    const reasoning = [].concat(item.reasoning || []);
    if (reasoning.length === 0) errors.push(mode + '/' + id + ': reasoning 为空');
    if (!norm(item.answer)) errors.push(mode + '/' + id + ': answer 为空');

    if (Array.isArray(item.variants)) {
      variantCount += 1;
      item.variants.forEach((variant, index) => {
        if (!variant || typeof variant !== 'object') {
          errors.push(mode + '/' + id + ': variants[' + index + '] 不是对象');
          return;
        }
        if (![].concat(variant.reasoning || []).length && !reasoning.length) {
          errors.push(mode + '/' + id + ': variants[' + index + '] 没有 reasoning 且顶层也没有');
        }
        if (!norm(variant.answer) && !norm(item.answer)) {
          errors.push(mode + '/' + id + ': variants[' + index + '] 没有 answer 且顶层也没有');
        }
      });
    }

    if (item.toolCalls !== undefined) {
      if (!Array.isArray(item.toolCalls)) {
        errors.push(mode + '/' + id + ': toolCalls 应为数组');
      } else {
        item.toolCalls.forEach((call, index) => {
          if (!call || typeof call !== 'object' || !norm(call.tool) || !norm(call.arg)) {
            errors.push(mode + '/' + id + ': toolCalls[' + index + '] 缺少 tool/arg');
          }
        });
      }
    }

    if (item.files !== undefined) {
      if (!Array.isArray(item.files)) {
        errors.push(mode + '/' + id + ': files 应为数组');
      } else {
        item.files.forEach((file, index) => {
          if (!file || !norm(file.path)) errors.push(mode + '/' + id + ': files[' + index + '] 缺少 path');
        });
      }
    }

    const texts = []
      .concat(item.triggers || [], item.examples || [])
      .map(norm)
      .filter(Boolean);
    textCount += texts.length;

    for (const raw of [].concat(item.triggers || [])) {
      const trigger = norm(raw);
      if (!trigger) continue;
      if (trigger.length < 2) {
        warnings.push(mode + '/' + id + ': 触发词过短 -> "' + trigger + '"');
      }
      if (!triggerOwner.has(trigger)) triggerOwner.set(trigger, []);
      triggerOwner.get(trigger).push(id);

      // 建 2-gram 索引：任何包含当前 trigger 的更长 trigger 必然共享某个 2-gram
      const chars = Array.from(trigger);
      for (let i = 0; i + 1 < chars.length; i += 1) {
        const key = chars[i] + chars[i + 1];
        if (!prefixIndex.has(key)) prefixIndex.set(key, []);
        prefixIndex.get(key).push(trigger);
      }
    }
  }

  for (const [trigger, owners] of triggerOwner) {
    if (owners.length > 1) {
      errors.push(mode + ': 触发词重复 -> "' + trigger + '" 属于 ' + owners.join(', '));
    }
  }

  // 包含关系冲突：t 出现在另一个 trigger 里（且不是同一条）
  let containmentPairs = 0;
  const reported = new Set();
  for (const [trigger, owners] of triggerOwner) {
    const chars = Array.from(trigger);
    const candidates = new Set();
    for (let i = 0; i + 1 < chars.length; i += 1) {
      const key = chars[i] + chars[i + 1];
      const bucket = prefixIndex.get(key);
      if (!bucket) continue;
      for (const other of bucket) if (other !== trigger && other.includes(trigger)) candidates.add(other);
    }
    for (const other of candidates) {
      const ownerList = triggerOwner.get(other) || [];
      if (owners.some((owner) => ownerList.indexOf(owner) !== -1)) continue;
      // 同一条剧本内部的长短触发词是刻意设计，不算冲突
      const pairKey = [trigger, other].sort().join('');
      if (reported.has(pairKey)) continue;
      reported.add(pairKey);
      containmentPairs += 1;
      const shortLen = Math.min(Array.from(trigger).length, Array.from(other).length);
      const message =
        mode + ': 潜在抢命中 "' + trigger + '"(' + owners.join(',') + ') ⊂ "' +
        other + '"(' + ownerList.join(',') + ')';
      warnings.push(message);
      void shortLen;
    }
  }

  return {
    mode,
    scenarios: list.length,
    texts: textCount,
    variants: variantCount,
    uniqueTriggers: triggerOwner.size,
    containmentPairs,
  };
}

(function main() {
  const showReport = process.argv.includes('--report');
  const errors = [];
  const warnings = [];

  const chat = load('chat.js');
  const agent = load('agent.js');

  const chatStat = checkScenarios(chat, 'chat', errors, warnings);
  const agentStat = checkScenarios(agent, 'agent', errors, warnings);

  console.log('chat :', JSON.stringify(chatStat));
  console.log('agent:', JSON.stringify(agentStat));

  if (showReport) {
    const limit = 40;
    warnings.slice(0, limit).forEach((w) => console.log('[warn] ' + w));
    if (warnings.length > limit) console.log('[warn] ...共 ' + warnings.length + ' 条');
    errors.slice(0, limit).forEach((e) => console.log('[error] ' + e));
    if (errors.length > limit) console.log('[error] ...共 ' + errors.length + ' 条');
  }
  console.log('warnings =', warnings.length, '| errors =', errors.length);

  // 错误聚合：按出错条目 id（取前缀）与类型分组，方便定位是哪个文件的问题
  const byId = new Map();
  const byType = new Map();
  for (const message of errors) {
    const idMatch = message.match(/chat\/([^:]+):/) || message.match(/agent\/([^:]+):/);
    const id = idMatch ? idMatch[1] : '(全局)';
    const prefix = id === '(全局)' ? id : id.split('-')[0];
    byId.set(prefix, (byId.get(prefix) || 0) + 1);

    let type = '字段/结构';
    if (message.indexOf('id 重复') !== -1) type = 'id 重复';
    else if (message.indexOf('触发词重复') !== -1) type = '触发词重复';
    else if (message.indexOf('潜在抢命中') !== -1) type = '抢命中';
    byType.set(type, (byType.get(type) || 0) + 1);
  }
  if (errors.length > 0) {
    console.log(
      '错误按分类: ' +
        Array.from(byId.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([key, count]) => key + '=' + count)
          .join(', ')
    );
    console.log(
      '错误按类型: ' +
        Array.from(byType.entries())
          .map(([key, count]) => key + '=' + count)
          .join(', ')
    );
  }

  if (errors.length > 0) process.exitCode = 1;
})();
