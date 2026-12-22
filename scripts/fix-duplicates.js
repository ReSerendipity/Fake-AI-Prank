'use strict';

/**
 * 一次性修复：重复触发词。
 * 规则：同一个 trigger 只保留「先加载」的那条剧本上的（文件排序 + 数组顺序），
 * 从其它条目的 triggers 里删掉；同一条内部重复的也去重。
 * 只改紧凑行格式的模块（每行一条），legacy 对象格式不动（它通常是被保留方）。
 */

const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'data', 'chat');

function listFiles() {
  return fs
    .readdirSync(DIR)
    .filter((file) => file.endsWith('.js'))
    .sort();
}

function loadFile(file) {
  const full = path.join(DIR, file);
  delete require.cache[require.resolve(full)];
  return { full, list: require(full) };
}

function quoteVariants(text) {
  // 返回该文本在 JS 源码里可能出现的带引号形式（单引号优先）
  const single = "'" + text + "'";
  const double = '"' + text + '"';
  return [single, double];
}

function removeTriggerFromLine(line, trigger) {
  // 先删 ", 'trigger'" 或 ", \"trigger\"" 这种带前导逗号的形式，避免留下空槽
  for (const quoted of quoteVariants(trigger)) {
    const withCommaBefore = line.split(', ' + quoted).join('');
    if (withCommaBefore !== line) return withCommaBefore;
    const withCommaAfter = line.split(quoted + ', ').join('');
    if (withCommaAfter !== line) return withCommaAfter;
    const bare = line.split(quoted).join('');
    if (bare !== line) return bare;
  }
  return line;
}

(function main() {
  const files = listFiles();
  const loaded = new Map(); // file -> list
  const ownerOrder = []; // {id, file, index, trigger}
  const triggerOwners = new Map();

  for (const file of files) {
    const { list } = loadFile(file);
    loaded.set(file, list);
    list.forEach((entry, index) => {
      if (!entry || typeof entry !== 'object') return;
      const id = Array.isArray(entry) ? entry[0] : entry.id;
      const triggers = Array.isArray(entry) ? entry[2] || [] : entry.triggers || [];
      for (const raw of triggers) {
        const trigger = String(raw == null ? '' : raw).trim();
        if (!trigger) continue;
        if (!triggerOwners.has(trigger)) triggerOwners.set(trigger, []);
        triggerOwners.get(trigger).push({ id, file, index });
      }
    });
  }

  const edits = new Map(); // file -> Map(index -> Set(trigger))
  let duplicateGroups = 0;
  let removed = 0;

  for (const [trigger, owners] of triggerOwners) {
    if (owners.length < 2) continue;
    duplicateGroups += 1;
    const keeper = owners[0];
    for (let i = 1; i < owners.length; i += 1) {
      const loser = owners[i];
      if (loser.file === keeper.file && loser.index === keeper.index) {
        // 同一条内部重复：去掉多余的那次
      }
      if (!edits.has(loser.file)) edits.set(loser.file, new Map());
      const byIndex = edits.get(loser.file);
      if (!byIndex.has(loser.index)) byIndex.set(loser.index, new Set());
      byIndex.get(loser.index).add(trigger);
      removed += 1;
      console.log(
        '[fix] "' + trigger + '" 保留 ' + keeper.id + '，从 ' + loser.id + '（' + loser.file + '）移除'
      );
    }
  }

  for (const [file, byIndex] of edits) {
    const { full } = loadFile(file);
    const original = fs.readFileSync(full, 'utf8');
    const lines = original.split('\n');
    let changed = 0;

    for (const [index, triggers] of byIndex) {
      const entry = loaded.get(file)[index];
      if (!Array.isArray(entry)) {
        console.log('[skip] 保留在 legacy 对象条目上，不做文本改写: ' + entry.id);
        continue;
      }
      const id = entry[0];
      // id 全局唯一，直接找以 ['id' 或 ["id" 开头的行
      const target = lines.findIndex((line) => {
        const trimmed = line.trimStart();
        return (
          trimmed.startsWith("['" + id + "'") ||
          trimmed.startsWith('["' + id + '"') ||
          trimmed.startsWith("['" + id + "',")
        );
      });

      if (target === -1) {
        console.error('[fix] 找不到条目行: ' + file + ' #' + index + ' id=' + id);
        continue;
      }

      let line = lines[target];
      const before = line;
      for (const trigger of triggers) {
        line = removeTriggerFromLine(line, trigger);
      }
      if (line !== before) {
        lines[target] = line;
        changed += 1;
      }
    }

    if (changed > 0) {
      fs.writeFileSync(full, lines.join('\n'), 'utf8');
      console.log('[fix] 已写回 ' + file + '（修改 ' + changed + ' 行）');
    }
  }

  console.log('重复组 =', duplicateGroups, '| 移除次数 =', removed);
})();
