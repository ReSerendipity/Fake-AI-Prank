'use strict';

/**
 * 模式 2：普通聊天剧本库（聚合入口）。
 *
 * 具体条目拆在 data/chat/ 下的分类文件里，本文件只负责把它们拼起来。
 * 新增内容请写到 data/chat/<分类>.js，每条剧本格式见下面说明。
 *
 * 每条剧本：
 *   id        唯一标识（建议 <分类前缀>-<短名>）
 *   title     中文短标题
 *   triggers  触发词/短语，越多越容易命中；避免只用单个泛词
 *   examples  可选。同一种需求的不同说法，只进语义索引
 *   weight    同分候选中的抽取权重（0.8~1.5）
 *   reasoning 预写的思维链（会逐字流式输出）
 *   answer    预写的最终答案
 *   variants  可选。数组，元素为 { reasoning, answer }，表示同一问题的不同思考路径与回答角度/风格。
 *             写了 variants 就只从 variants 里随机抽一组；变体没写的字段回落到顶层。
 *             不写 variants 的旧格式继续用上面的 reasoning / answer，完全兼容。建议每组 2~3 个且有实质差异。
 */

const loadDir = require('./load-dir');

module.exports = loadDir('chat');
