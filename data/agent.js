'use strict';

/**
 * 模式 3：假编程 Agent 剧本库（聚合入口）。
 *
 * 具体条目拆在 data/agent/ 下的分类文件里，本文件只负责把它们拼起来。
 * 新增内容请写到 data/agent/<分类>.js，每条剧本格式见下面说明。
 *
 * 每条剧本：
 *   id / title / triggers / examples / weight / reasoning / answer / variants 同上。
 *   toolCalls 可选。预写的工具调用序列：{ tool, arg, output }，按顺序播放。
 *             Delete   删除文件（arg=路径）
 *             Rename   重命名/移动（arg='a -> b'、'a => b' 或 'a b'）
 *             Move     同 Rename
 *             其它名字（Write/Bash/Edit…）只做展示，不影响文件列表。
 *   files     可选。最终展示的文件卡片：[{ path, language, code }]，会先应用 toolCalls 里的 Delete/Rename 再展示。
 */

const loadDir = require('./load-dir');

module.exports = loadDir('agent');
