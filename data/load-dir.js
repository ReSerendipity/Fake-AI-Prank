'use strict';

/**
 * 分类数据加载器：读取 data/<name>/ 下所有 .js（按文件名排序），
 * 把它们导出的数组拼成一个大数组。每个文件是一个独立的分类模块，
 * 方便并行维护与继续加量。
 *
 * 每次调用都清掉子模块的 require 缓存，保证 admin:reload 能拿到最新内容。
 * 单个文件加载失败只跳过它，不影响其它分类。
 */

const fs = require('fs');
const path = require('path');

/**
 * 紧凑行格式：模块里允许直接写数组行，加载时展开成完整对象，省篇幅、方便批量添加。
 *
 *   [id, title, triggers, examples, reasoning, answer, variants, weight?, toolCalls?, files?]
 *
 *   reasoning 可以是字符串（自动包成单元素数组）或数组；
 *   variants 可省略，元素可以是 { reasoning, answer }，也可以是 [reasoning, answer] 或纯答案字符串；
 *   toolCalls（Agent 专用）元素形如 [tool, arg, output]；
 *   files（Agent 专用）元素形如 [path, language, code]。
 */
function expandEntry(item) {
  if (!Array.isArray(item)) return item;

  const row = item;
  const variants = (row[6] || []).map((variant) => {
    // 只写答案的变体：reasoning 留空，命中后回落到顶层 reasoning
    if (typeof variant === 'string') return { reasoning: [], answer: variant };
    if (Array.isArray(variant)) {
      const reasoning = variant[0];
      return {
        reasoning: Array.isArray(reasoning) ? reasoning : reasoning ? [reasoning] : [],
        answer: variant[1],
      };
    }
    return variant;
  });

  const toolCalls = (row[8] || []).map((call) =>
    Array.isArray(call)
      ? { tool: call[0], arg: call[1], output: call[2] }
      : call
  );
  const files = (row[9] || []).map((file) =>
    Array.isArray(file)
      ? { path: file[0], language: file[1], code: file[2] }
      : file
  );

  return {
    id: row[0],
    title: row[1],
    triggers: row[2] || [],
    examples: row[3] || [],
    reasoning: Array.isArray(row[4]) ? row[4] : row[4] ? [row[4]] : [],
    answer: row[5],
    variants: variants.length > 0 ? variants : undefined,
    weight: row[7] == null ? 1 : row[7],
    toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
    files: files.length > 0 ? files : undefined,
  };
}

module.exports = function loadDir(name) {
  const dir = path.join(__dirname, name);
  let files = [];

  try {
    files = fs
      .readdirSync(dir)
      .filter((file) => file.endsWith('.js'))
      .sort();
  } catch (err) {
    return [];
  }

  const all = [];

  for (const file of files) {
    const full = path.join(dir, file);
    try {
      delete require.cache[require.resolve(full)];
      const list = require(full);
      if (Array.isArray(list)) {
        all.push(...list.map(expandEntry));
      } else {
        console.error('[data] ' + name + '/' + file + ' 没有导出数组，已跳过');
      }
    } catch (err) {
      console.error('[data] 加载 ' + name + '/' + file + ' 失败: ' + err.message);
    }
  }

  return all;
};
