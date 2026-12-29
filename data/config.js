'use strict';

module.exports = {
  brand: {
    name: 'Nova',
    model: 'Nova 4.0',
    tagline: '一个通用 AI 助手',
  },

  admin: {
    // 也可以在启动时用环境变量 ADMIN_PASSWORD 覆盖
    password: 'prank123',
  },

  streaming: {
    // 答案输出速度（字/秒），后台可以按会话实时调整
    tokensPerSecond: 28,
    // 思维链输出速度（字/秒）
    reasoningTokensPerSecond: 70,
    // 开始“思考”前的停顿（毫秒）
    thinkingDelayMs: 900,
    // 打字节奏拟真：enabled=是否启用，intensity=强度 0..1（0=匀速，1=最强）
    // 平均速度始终锁在 tokensPerSecond 附近，这里只影响节奏的“形状”
    pacing: { enabled: true, intensity: 0.7 },
  },

  embedding: {
    // 默认模型目录（相对项目根目录）；可用环境变量 NOVA_EMBED_MODEL_DIR 覆盖
    modelDir: 'models/bge-base-zh-v1.5',
    // 默认模型加载失败时的回退目录（相对项目根目录）；设为 null 可禁用回退
    fallbackModelDir: 'models/bge-small-zh-v1.5',
  },

  matching: {
    // 低于这个分数就判定为无法匹配，走固定拒绝词。
    // T6 在 291k 候选池 + 334 条 tune 用例 + 180 条垃圾抽检上复校：
    // 语义最低映射分是 floor=0.62，把门槛从 0.5 提到 0.62 刚好挡掉低置信度
    // 词法模糊命中（如 "hello world..."、"{% raw %}"），同时不影响语义命中。
    threshold: 0.62,
    // 分数接近的候选会进入加权随机池（越小越准，越大越多变）
    margin: 0.05,
    maxCandidates: 3,

    // 本地向量模型 bge-base-zh-v1.5（768 维，约 98MB，Xenova int8）
    // 触发词被字面包含时不会走这里；只有字面没命中时才用它做语义兜底。
    semantic: {
      enabled: true,
      // 余弦相似度低于这个值视为不相关（调高更严格，调低更容易命中冷门剧本）
      // T6 规模复校历史：
      // - 291k（40728+2070 条剧本）：非字面正例最低余弦 chat 0.7569 / agent 0.9169，
      //   干净负例最高 chat 0.7187 / agent 0.7092，取 0.72 恰好分开。
      // - 338,573（scale2 第 101 批入库后）：tune 254/80 用例复扫，非字面正例最低
      //   chat 0.7455 / agent 0.9169，而垃圾抽检里「地球到月球的距离」「嗯嗯嗯嗯嗯」
      //   「替桌子写一份年度总结」的最近邻余弦升到 0.7239/0.7233/0.7210，越过 0.72
      //   造成 3 条误触发。取 threshold=0.735：正例侧留 0.0105、拒绝侧留 0.0111，
      //   两侧余量均衡；后续每 3~5 批复扫一次（M2/M3 各一次）。
      threshold: 0.735,
      // 余弦达到这个值即视为满分语义命中
      ceiling: 0.76,
      // 语义命中映射成关键词分数后的最低分，需不低于 matching.threshold 才能通过
      floor: 0.62,
      // 太短的输入不走向量（“嗯”“好”“在”）
      minChars: 2,
      // 检索后端：ann（默认，IVF-PQ + int8 底库 + 混合候选池）或 exact（全量精确，回滚用）。
      // 也可用环境变量 NOVA_SEMANTIC_BACKEND=exact|ann 覆盖。
      backend: 'ann',
      // 语义层只保留 top-k 候选交给上层合并（k 越大越接近精确，延迟也越高）
      topK: 64,
      // IVF-PQ 参数（T3 选型 + T4 在现实 tune 用例上复校；任一参数可用 NOVA_ANN_* 覆盖）：
      // 写 'auto' 时按规模推导：nlist≈√(N/2)，probeRows 与 clusterC 随 √N 增长。
      ann: {
        nlist: 'auto', // 粗聚类簇数（auto：20 万≈316，100 万≈707）
        // PQ 量化位宽：m=16/ksub=64 的 ADC 噪声会把真邻居压到全局 5.7 万~11 万名，
        // 仅靠加 rerank 救不回来；m=64/ksub=64（384 bit）后混合池召回稳定到 1.0。
        m: 64,
        ksub: 64,
        // nprobe 仅在显式设置时作为「固定簇数」覆盖项生效（实验/回滚）；默认走行数预算。
        nprobe: 0,
        // 探测行数预算：0.29·√(N·218992)，下限 2.2 万、上限 15 万
        //（23.6 万≈6.35 万行，100 万≈13.6 万行），保证大簇不会吃掉全部预算。
        probeRows: 'auto',
        // 全局 ADC 通道宽度（混合池的全局 top-R，即原 rerank 语义；334 条复校 1024 已足够）
        globalR: 1024,
        // 每簇 ADC 通道宽度（簇内 top-C，用来兜住 ADC 噪声埋掉的真邻居）。
        // 探测簇数与 N 无关（≈96），无需随规模放大；固定 32 时 id/decision recall 仍为 1.000。
        clusterC: 32,
        trainSample: 20000, // 码本训练抽样上限
        kmIter: 8, // k-means 迭代次数
        seed: 12345, // 训练抽样随机种子（保证可复现）
      },
    },
  },

  fallback: {
    // 模式 4：无法匹配时输出的固定拒绝词
    refusal: '抱歉，我无法协助这个请求。',
    reasoning: [
      '用户的问题似乎超出了我能处理的范围。',
      '我需要保证回答的准确性，不能凭空编造。',
      '最稳妥的方式是礼貌拒绝，并建议换个问题。',
    ],
    delayMs: 900,
  },
};
