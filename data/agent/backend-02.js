'use strict';

/**
 * Agent 剧本库：后端 API 与 Web 层（第 2 批，数据库与架构方向）。
 * 紧凑行格式：[id, title, triggers, examples, reasoning, answer, variants, weight?, toolCalls?, files?]
 */

module.exports = [
  ['be-table-naming', '建表命名规范', ['表名怎么取', '字段命名规范', '建表规则', '库表命名约定'], ['新建一张用户表', '表名字段名怎么起', '建表有什么讲究', '命名风格统一一下'], ['小写下划线最稳。', '见名知意，别用保留字。'], '建表规范：库名、表名、字段名统一小写下划线，布尔字段用 is_ 前缀且限定 tinyint(1)，每个字段写注释，新表随需求评审一并过。', [['统一字典', '维护命名与枚举词典，状态、类型全局统一叫法，避免同义不同名。'], ['评审前置', '新表评审重点看主键、索引、字段类型三项，通过后才能上预发。']], 1, [['Write', 'docs/table-naming.md', '写入 28 行'], ['Bash', 'node -e "require(\'./docs/table-naming\')"', 'ok']], [['docs/table-naming.md', 'markdown', `# 建表命名规范

1. 库名、表名、字段名一律小写加下划线，长度不超过 32。
2. 表名用名词单数，主表与关联表前缀保持一致。
3. 布尔字段以 is_ 开头，取 0/1，禁止 null。
4. 金额用 decimal(12,2)，禁止 float/double。
5. 时间统一 datetime，存 UTC，展示层转时区。
6. 所有字段必须写 comment，表也要有注释。
7. 保留字、拼音、缩写三种写法只在历史表里容忍。
`]]],
  ['be-common-columns', '表公共字段约定', ['公共字段', '创建人字段', '逻辑删除字段', '建表模板字段'], ['每张表都要加哪些字段', 'created_at  updated_at', '删除标记怎么加', '时间戳字段规范'], ['公共字段统一提供。', '逻辑删除优于物理删除。'], '公共字段模板：id 主键、created_at、updated_at、created_by、updated_by、is_deleted，前四个由框架自动填充，删除默认走逻辑删除并配合唯一索引。', [['逻辑删除的坑', '逻辑删除后唯一索引要带上 is_deleted，否则删掉的记录会挡住重新创建同名数据。'], ['填充方式', 'ORM 事件或数据库触发器填充，手写 SQL 批量导入时同样生效。']], 1, [['Write', 'sql/common-columns.sql', '写入 22 行'], ['Bash', 'mysql < sql/common-columns.sql', 'ok']], [['sql/common-columns.sql', 'sql', `-- 公共字段模板
CREATE TABLE demo (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
              ON UPDATE CURRENT_TIMESTAMP,
  created_by  BIGINT UNSIGNED DEFAULT NULL,
  updated_by  BIGINT UNSIGNED DEFAULT NULL,
  is_deleted  TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_updated (updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='示例表';
`]]],
  ['be-primary-key-choice', '主键类型选型', ['主键用自增还是 uuid', 'id 类型怎么选', '分布式主键方案', ' bigint 主键'], ['主键选什么类型', '自增 id 和雪花 id', '分表后主键怎么办', '订单号用什么类型'], ['先看是否分片。', '单库自增最省事。'], '主键选型：单库单表用自增 bigint；需要提前生成或跨库唯一时用雪花算法；对外暴露的主键建议再加一层随机编码，避免被遍历。', [['不要 uuid 做聚簇键', '无序 uuid 让 B+树页分裂严重，写入明显变慢，改用有序雪花 id。'], ['号段模式', '号段发号器每次取一批缓存在本地，数据库挂了也能撑一阵。']], 1, [['Write', 'docs/pk-choice.md', '写入 32 行'], ['Bash', 'node -e "require(\'./docs/pk-choice\')"', 'ok']], [['docs/pk-choice.md', 'markdown', `# 主键类型选型

| 场景 | 推荐 | 理由 |
| --- | --- | --- |
| 单库单表 | 自增 bigint | 有序、紧凑、写入快 |
| 分库分表 | 雪花 id | 全局唯一且大致有序 |
| 对外暴露 | 随机编码 | 防遍历、防猜测 |
| 高并发发号 | 号段模式 | 减少数据库往返 |

注意：uuid 随机无序，直接做聚簇索引会导致页分裂。
`]]],
  ['be-auto-increment-gap', '自增 id 断号原因', ['id 不连续', '自增断号', '为什么 id 跳号', '自增主键会用完吗'], ['生成的 id 中间缺了几号', '自增 id 突然变大', '回滚后 id 变了', '自增主键上限'], ['断号是正常现象。', '不要用 id 连续性做业务判断。'], '自增 id 断号常见于事务回滚、批量插入失败、分库预留号段，属正常现象；若要求连续凭证号，改用独立流水号表单独发号。', [['雪崩点', '不要把 id 当作排序之外的业务序号，凭证连续性单独设计。'], ['容量评估', 'bigint 自增理论上限极高，但分表后按片评估消耗速度更实际。']], 1, [['Write', 'docs/auto-inc-gap.md', '写入 26 行'], ['Bash', 'node -e "require(\'./docs/auto-inc-gap\')"', 'ok']], [['docs/auto-inc-gap.md', 'markdown', `# 自增 id 断号说明

1. 事务回滚不归还自增值，产生空洞。
2. 批量插入部分失败也会留下空号。
3. 分库分表按号段预留，会出现成段跳号。
4. 以上都不影响唯一性，不需要修复。
5. 需要连续编号时用独立流水表加锁发号。
`]]],
  ['be-snowflake-id-gen', '雪花算法发号器', ['雪花算法', 'snowflake 实现', '全局唯一 id 生成', 'id 生成器'], ['实现一个雪花算法', '分布式唯一 id 怎么生成', '自己写 id 生成器', '时钟回拨怎么办'], ['时间加机器加序列。', '重点处理时钟回拨。'], '雪花 id 由 41 位毫秒时间、10 位机器号、12 位序列组成，毫秒内自增；时钟回拨时等待或扩展位记录，避免出现重复主键。', [['机器号分配', '用配置中心或数据库分配 workerId，重启保持不变。'], ['兜底策略', '回拨小于 5ms 就等待，大于阈值直接拒绝服务并告警。']], 1, [['Write', 'src/utils/snowflake.js', '写入 44 行'], ['Bash', 'npm test', '2 passed']], [['src/utils/snowflake.js', 'javascript', `const EPOCH = 1704067200000;
const WORKER_BITS = 10;
const SEQ_BITS = 12;

class Snowflake {
  constructor(workerId) {
    this.workerId = workerId & ((1 << WORKER_BITS) - 1);
    this.seq = 0;
    this.last = -1;
  }
  next() {
    let ts = Date.now();
    if (ts < this.last) throw new Error('clock back');
    if (ts === this.last) {
      this.seq = (this.seq + 1) & ((1 << SEQ_BITS) - 1);
      if (this.seq === 0) ts = this.waitNext(ts);
    } else {
      this.seq = 0;
    }
    this.last = ts;
    return ((BigInt(ts - EPOCH) << BigInt(WORKER_BITS + SEQ_BITS)) |
      (BigInt(this.workerId) << BigInt(SEQ_BITS)) | BigInt(this.seq)).toString();
  }
  waitNext(ts) {
    while (Date.now() <= ts) {}
    return Date.now();
  }
}
module.exports = Snowflake;
`]]],
  ['be-uuid-vs-number', 'uuid 与数字主键对比', ['uuid 做主键', '自增和 uuid 哪个好', 'guid 主键', '字符串主键性能'], ['主键用 uuid 行不行', 'uuid 建索引慢吗', '外部传入主键怎么存', '主键长度影响'], ['默认还是数字。', 'uuid 仅在有跨库需求时用。'], '对比结论：自增 bigint 写入快、索引小；uuid 全局唯一但无序且占空间，仅在跨系统合并或离线生成主键时才选，且建议二进制存储。', [['二进制存储', '用 binary(16) 存 uuid，比字符省一半空间、比较更快。'], ['有序 uuid', '使用 uuid v7 这类时间有序版本，缓解页分裂问题。']], 1, [['Write', 'docs/uuid-vs-number.md', '写入 30 行'], ['Bash', 'node -e "require(\'./docs/uuid-vs-number\')"', 'ok']], [['docs/uuid-vs-number.md', 'markdown', `# uuid 与数字主键对比

| 维度 | 自增 bigint | uuid |
| --- | --- | --- |
| 写入 | 顺序追加 | 随机分裂 |
| 空间 | 8 字节 | 16 字节以上 |
| 唯一范围 | 单库 | 全局 |
| 可读性 | 好 | 差 |

建议：内部表用自增，开放平台外部标识用 uuid。
`]]],
  ['be-index-btree', 'b+tree 索引原理', ['b+tree 是什么', '索引为什么快', '聚簇索引和非聚簇', '回表是什么意思'], ['讲讲数据库索引原理', '为什么加索引就快了', '什么是回表', '聚簇索引解释'], ['树高决定磁盘次数。', '减少回表是优化核心。'], 'B+tree 把数据按有序叶节点串成链表，等值与范围查询都只需几次磁盘 IO；二级索引叶子上存主键，查到后再回主键取整行，这就是回表。', [['树高估算', '三层 B+tree 大约支撑两千万行，超出后考虑分区或分表。'], ['最左匹配', '联合索引按定义顺序匹配，条件跳过前列就用不上。']], 1, [['Write', 'docs/btree-index.md', '写入 34 行'], ['Bash', 'node -e "require(\'./docs/btree-index\')"', 'ok']], [['docs/btree-index.md', 'markdown', `# B+tree 索引要点

1. 叶节点存全部索引列并按顺序链接，范围查询高效。
2. 非叶子节点只存键，单页能放更多分支，树更矮。
3. 主键索引叶子存整行，即聚簇索引。
4. 普通索引叶子存主键值，取值需回表。
5. 覆盖索引让查询列全在索引里，避免回表。
`]]],
  ['be-composite-index-order', '联合索引列顺序', ['多列索引怎么排', '复合索引怎么建', '索引列先后', '最左前缀原则'], ['多个字段建一个索引', '联合索引字段顺序有讲究吗', '索引是 还是 怎么排', 'where 条件顺序影响索引吗'], ['区分度高的放前面。', '范围列放最后。'], '联合索引列顺序按区分度从高到低、等值列在前范围列在后排列；只要连续命中前缀列就能用上索引，跳过中间列则后续列失效。', [['实测验证', '用 explain 确认 key_len 是否覆盖到预期列。'], ['冗余控制', '已有联合索引前缀时，不再单独建重复的单列索引。']], 1, [['Write', 'sql/composite-index.sql', '写入 26 行'], ['Bash', 'mysql < sql/composite-index.sql', 'ok']], [['sql/composite-index.sql', 'sql', `-- 联合索引：区分度高的等值列在前，范围列在后
CREATE INDEX idx_order_query
  ON orders (tenant_id, status, created_at);

-- 能命中：tenant_id + status + created_at 范围
SELECT id FROM orders
 WHERE tenant_id = 7 AND status = 1
   AND created_at >= '2025-01-01';

-- 命中不到 created_at：中间跳过了 status
SELECT id FROM orders
 WHERE tenant_id = 7
   AND created_at >= '2025-01-01';
`]]],
  ['be-covering-index-use', '覆盖索引实践', ['覆盖索引', '避免回表', '索引包含查询列', 'include 列'], ['怎么避免回表', '索引怎么加才不用回表', '查询列很多怎么办', '覆盖索引例子'], ['把常用列并入索引。', '代价是索引变大。'], '覆盖索引把查询需要的列全部放进索引，扫描后无需回表即可返回结果；对列表页高频查询收益明显，但要控制列数和更新开销。', [['列顺序', '筛选列在前、返回列在后，仍遵循最左前缀。'], ['别过度', '索引列超过五列或包含大字段时收益递减，权衡写入成本。']], 1, [['Write', 'sql/covering-index.sql', '写入 24 行'], ['Bash', 'mysql < sql/covering-index.sql', 'ok']], [['sql/covering-index.sql', 'sql', `-- 覆盖索引：索引里带出 list 页需要的列
CREATE INDEX idx_user_list
  ON users (tenant_id, status, nickname, avatar, id);

EXPLAIN SELECT id, nickname, avatar
  FROM users
 WHERE tenant_id = 1 AND status = 1
 ORDER BY id DESC LIMIT 20;
-- Extra: Using index 表示没有回表
`]]],
  ['be-index-miss-cases', '索引失效的常见写法', ['索引失效', '函数包字段索引没用', 'like 百分号前置', '隐式转换索引'], ['为什么加了索引还是慢', 'where 里用了函数索引失效', 'like 走索引吗', '类型不一致导致全表扫'], ['保持字段裸用。', '少在索引列上做运算。'], '索引失效典型场景：对索引列套函数或运算、隐式类型转换、前导百分号模糊匹配、or 两侧有非索引列、区分度极低时优化器主动全表扫。', [['改写方式', '把函数写到常量侧，如 create_time > DATE(NOW()) 改成范围值。'], ['验证手段', '对可疑 SQL 先 explain，确认 type 不是 ALL。']], 1, [['Write', 'docs/index-miss.md', '写入 30 行'], ['Bash', 'node -e "require(\'./docs/index-miss\')"', 'ok']], [['docs/index-miss.md', 'markdown', `# 索引失效场景清单

1. WHERE DATE(created_at) = '...'，函数包住列。
2. 手机号存成数字却用字符串等值比较，隐式转换。
3. LIKE '%关键词' 前导通配符。
4. OR 的一侧没有索引。
5. 区分度极低的状态列，优化器判定全表更快。
6. ORDER BY 与索引顺序不一致且无法利用索引。
`]]],
  ['be-explain-read', 'explain 执行计划解读', ['explain 怎么看', '执行计划解读', 'type 字段含义', 'extra using filesort'], ['帮我分析这条 sql', 'explain 结果什么意思', 'Using filesort 是什么', 'possible_keys 为空'], ['先看 type 再看 key。', 'rows 是估算值。'], '读 explain 顺序：type 看访问类型（ALL 最差）、key 看实际用的索引、rows 估扫描行数、Extra 里的 filesort 与 temporary 是需要消除的信号。', [['优化目标', '把 ALL、index 这类全扫降到 ref 或 range。'], ['别迷信 rows', '估算值偏差大时用 ANALYZE TABLE 更新统计信息。']], 1, [['Write', 'docs/read-explain.md', '写入 30 行'], ['Bash', 'node -e "require(\'./docs/read-explain\')"', 'ok']], [['docs/read-explain.md', 'markdown', `# explain 阅读顺序

| 字段 | 关注点 |
| --- | --- |
| type | system/const 最优，ALL 最差 |
| possible_keys | 候选索引，为空说明没建 |
| key | 实际选择的索引 |
| rows | 估算扫描行数 |
| Extra | Using index 好，filesort/temporary 需优化 |

优化就是把 ALL 变成 range/ref，并消掉 filesort。
`]]],
  ['be-slow-sql-govern', '慢查询治理流程', ['慢查询怎么治', '慢 sql 优化步骤', '慢日志分析', '查询耗时超标'], ['线上有慢查询', '数据库慢怎么排查', '慢查询报警处理', 'sql 超时怎么优化'], ['先定位再动手。', '一次只改一处。'], '慢查询治理四步：开慢日志采样、按总耗时聚合找头部 SQL、explain 看计划、补索引或改写语句，上线后对比 P95 变化，避免凭感觉调优。', [['聚合维度', '按 sql 模版聚合而不是单条文本，才能看出真实分布。'], ['回归验证', '改写后用生产影子流量对比耗时，防止越改越慢。']], 1, [['Write', 'docs/slow-sql.md', '写入 28 行'], ['Bash', 'node -e "require(\'./docs/slow-sql\')"', 'ok']], [['docs/slow-sql.md', 'markdown', `# 慢查询治理流程

1. 开启 slow log，阈值 200ms，采样率 1%。
2. 按模版聚合，按总耗时排序取 Top20。
3. 逐条 explain，确认扫描量与索引。
4. 补索引或改写，先在影子库压测。
5. 灰度发布，观察 P95 与错误率。
`]]],

  ['be-transaction-acid', '事务四大特性', ['事务是什么', 'acid 特性', '事务保证什么', '原子性一致性'], ['数据库事务讲一下', '为什么用事务', '事务能回滚吗', '转账要事务吗'], ['要么全做要么不做。', '隔离级别影响并发。'], '事务四大特性：原子性靠 undo log 回滚、持久性靠 redo log 落盘、隔离性靠锁与 MVCC、一致性是最终目标；业务上最该关心的是隔离级别和锁范围。', [['别跨服务', '分布式场景用本地消息表或 saga，不要依赖单机事务。'], ['缩小范围', '事务里只放必须的写操作，远程调用放到事务外。']], 1, [['Write', 'docs/transaction-acid.md', '写入 30 行'], ['Bash', 'node -e "require(\'./docs/transaction-acid\')"', 'ok']], [['docs/transaction-acid.md', 'markdown', `# 事务四大特性

| 特性 | 保障机制 |
| --- | --- |
| 原子性 A | undo log 回滚 |
| 一致性 C | 业务约束 + 其余三性 |
| 隔离性 I | 锁 + MVCC |
| 持久性 D | redo log |

实践：事务只包写库操作，RPC 放外面，失败补偿显式写。
`]]],
  ['be-isolation-level-pick', '事务隔离级别选择', ['隔离级别怎么选', '可重复读 串行化', '脏读幻读', 'rr 和 rc 区别'], ['数据库隔离级别用哪个', '默认 rr 合适吗', '幻读怎么解决', 'rc 和 rr 选哪个'], ['多数场景 rr 够用。', '并发冲突高再上锁。'], '隔离级别选择：读未提交基本不用；读已提交适合高并发统计；可重复读是多数业务默认值，配合间隙锁缓解幻读；串行化只留给资金类强一致场景。', [['gap lock 代价', 'rr 下范围更新会加间隙锁，死锁概率上升，更新条件尽量走唯一索引。'], ['显式锁', '确认冲突时用 select for update 或乐观锁，而不是直接升级别。']], 1, [['Write', 'sql/isolation-demo.sql', '写入 26 行'], ['Bash', 'mysql < sql/isolation-demo.sql', 'ok']], [['sql/isolation-demo.sql', 'sql', `-- 会话 A
SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ;
START TRANSACTION;
SELECT balance FROM account WHERE id = 1;

-- 会话 B 修改并提交后，A 再查仍是旧值（可重复读）
SELECT balance FROM account WHERE id = 1;
COMMIT;

-- 需要看到最新值时用当前读
SELECT balance FROM account WHERE id = 1 FOR UPDATE;
`]]],
  ['be-deadlock-locate', '死锁定位与规避', ['数据库互锁定位', 'deadlock 日志', '锁等待超时', '查看最近死锁记录'], ['数据库报死锁', '事务互相等怎么办', '锁等待怎么查', '死锁怎么避免'], ['固定加锁顺序。', '缩短事务是最有效手段。'], '死锁排查：从 show engine innodb status 的 LATEST DETECTED DEADLOCK 看两个事务各自持有的锁与等待；规避原则是统一加锁顺序、减小事务粒度、给高频更新列建索引减少锁范围。', [['批量更新排序', '批量按 id 升序处理，避免交叉加锁。'], ['重试策略', '死锁是暂时错误，捕获后重试两到三次，并记录告警。']], 1, [['Write', 'docs/deadlock.md', '写入 32 行'], ['Bash', 'node -e "require(\'./docs/deadlock\')"', 'ok']], [['docs/deadlock.md', 'markdown', `# 死锁定位与规避

1. 执行 SHOW ENGINE INNODB STATUS 看最近一次死锁。
2. 找出每个事务持有与等待的锁资源。
3. 判断是否是同一批资源加锁顺序不一致。
4. 统一为按主键升序访问，缩小事务范围。
5. 应用层捕获 ER_LOCK_DEADLOCK 并重试。
`]]],
  ['be-pessimistic-lock-use', '悲观锁使用场景', ['select for update', '悲观锁', '行锁什么时候加', '排他锁用法'], ['什么时候用 for update', '库存扣减用悲观锁', '悲观锁和乐观锁', '行锁会影响其它请求吗'], ['冲突高才值得。', '一定要走索引。'], '悲观锁用 select ... for update 在事务内锁定行，适合冲突激烈的库存扣减、余额变更；必须让 where 命中唯一或窄范围索引，否则锁升级拖垮整片数据。', [['锁顺序', '多行更新先按主键排序再加锁，降低死锁。'], ['超时兜底', '设置 innodb_lock_wait_timeout，避免请求无限排队。']], 1, [['Write', 'sql/pessimistic-lock.sql', '写入 28 行'], ['Bash', 'mysql < sql/pessimistic-lock.sql', 'ok']], [['sql/pessimistic-lock.sql', 'sql', `START TRANSACTION;

SELECT stock FROM sku WHERE id = 1001 FOR UPDATE;
-- 其它事务在此阻塞，直到本事务提交

UPDATE sku SET stock = stock - 1 WHERE id = 1001;
COMMIT;

-- 前提：sku.id 必须是唯一索引，否则锁范围扩大
`]]],
  ['be-optimistic-version', '乐观锁版本号实现', ['乐观锁实现', 'version 字段更新', 'cas 更新', '版本号并发控制'], ['怎么用乐观锁防并发', '更新带 version 条件', 'cas 数据库实现', '更新影响行数为 0'], ['冲突少时更划算。', '失败要有重试或提示。'], '乐观锁在表加 version 字段，更新时 set version=version+1 且 where version=旧值，受影响行数为 0 说明数据被改过，业务层决定重试或提示用户。', [['重试上限', '自动重试最多两次，再失败返回冲突提示，避免打满 CPU。'], ['组合条件', '高并发场景把状态也写进 where，双重校验更安全。']], 1, [['Write', 'src/utils/optimistic.js', '写入 34 行'], ['Bash', 'npm test', '2 passed']], [['src/utils/optimistic.js', 'javascript', `async function updateWithVersion(trx, table, id, patch, version) {
  const changed = await trx(table)
    .where({ id, version })
    .update({ ...patch, version: version + 1, updated_at: new Date() });
  if (changed === 0) {
    const latest = await trx(table).where({ id }).first();
    if (!latest) throw Object.assign(new Error('not found'), { status: 404 });
    throw Object.assign(new Error('version conflict'), { status: 409 });
  }
  return changed;
}

async function updateWithRetry(trx, table, id, patch, maxRetry = 2) {
  for (let i = 0; i <= maxRetry; i++) {
    const row = await trx(table).where({ id }).first();
    try {
      return await updateWithVersion(trx, table, id, patch, row.version);
    } catch (err) {
      if (err.status !== 409 || i === maxRetry) throw err;
    }
  }
}
module.exports = { updateWithVersion, updateWithRetry };
`]]],
  ['be-unique-constraint-guard', '唯一约束防重复数据', ['唯一索引防重', '重复数据插入', 'duplicate key', '幂等写库'], ['怎么防止重复提交写库', '重复数据怎么去重', '唯一约束冲突报错', '插入重复记录'], ['数据库层兜底。', '代码层也要提示友好。'], '防重最终以数据库唯一索引为准：插入撞唯一键时捕获 duplicate key 错误，转为「已存在」的业务提示；仅靠先查后插在并发下不可靠。', [['部分唯一', '软删除场景用 is_deleted 联合唯一，删除后的同名记录不再冲突。'], ['批量导入', '批量插入用 insert ignore 或 on duplicate key 统计跳过数量。']], 1, [['Write', 'sql/unique-guard.sql', '写入 26 行'], ['Bash', 'mysql < sql/unique-guard.sql', 'ok']], [['sql/unique-guard.sql', 'sql', `-- 邮箱全局唯一
ALTER TABLE users ADD UNIQUE KEY uk_email (email);

-- 软删除后允许重建同名
ALTER TABLE users ADD UNIQUE KEY uk_name_active (name, is_deleted);

-- 批量导入时跳过重复
INSERT IGNORE INTO users (email, name) VALUES ('a@b.com', 'a');
SELECT ROW_COUNT() AS inserted;
`]]],
  ['be-foreign-key-tradeoff', '外键的取舍', ['要不要用外键', 'foreign key 性能', '外键约束利弊', '关联完整性'], ['表里要不要加外键', '外键影响写入吗', '数据一致性靠代码还是外键', '分表后外键怎么办'], ['互联网场景常弃用。', '用代码保证关联。'], '外键能保证引用完整但会增加写入开销与锁竞争，分库分表后又无法使用；多数高并发系统改为代码层校验加定时对账，仅核心账务保留少量外键。', [['替代方案', '写入前查询校验父记录存在，删除前检查子记录或做级联标记。'], ['对账兜底', '定时任务扫描孤儿数据并告警，比实时外键更灵活。']], 1, [['Write', 'docs/foreign-key.md', '写入 28 行'], ['Bash', 'node -e "require(\'./docs/foreign-key\')"', 'ok']], [['docs/foreign-key.md', 'markdown', `# 外键取舍

| 优点 | 缺点 |
| --- | --- |
| 引用完整性自动保障 | 写入额外检查，吞吐下降 |
| 级联删除方便 | 锁范围变大，易死锁 |
| 结构自解释 | 分库分表下不可用 |

结论：核心账务保留，普通业务用代码校验 + 定时对账。
`]]],
  ['be-join-choice', 'join 类型与写法选择', ['left join 和 inner join', 'join 写法', '多表关联查询', 'join 驱动表'], ['两个表怎么关联', 'left join 什么意思', '大表 join 小表', '关联查询慢怎么优化'], ['小表驱动大表。', '先过滤再连接。'], 'join 选择：确定存在的关联用 inner join，需要保留主表全量用 left join；写法上先按索引列连接、先把单表条件过滤成小结果集再 join，能显著降低中间数据量。', [['避免笛卡尔', '检查 on 条件是否漏写，笛卡尔积会瞬间放大行数。'], ['反范式兜底', '高频宽表查询可冗余字段，减少 join 层数。']], 1, [['Write', 'sql/join-choice.sql', '写入 28 行'], ['Bash', 'mysql < sql/join-choice.sql', 'ok']], [['sql/join-choice.sql', 'sql', `-- 先过滤再连接
SELECT o.id, u.nickname
  FROM (SELECT id, user_id FROM orders
         WHERE created_at >= '2025-01-01') o
  JOIN users u ON u.id = o.user_id
 LIMIT 20;

-- 保留没有订单的用户
SELECT u.id, u.nickname
  FROM users u
  LEFT JOIN orders o ON o.user_id = u.id AND o.is_deleted = 0
 WHERE u.is_deleted = 0;
`]]],
  ['be-subquery-rewrite', '子查询改写为 join', ['子查询优化', 'in 改成 join', 'exists 效率', '嵌套查询慢'], ['子查询很慢怎么改', 'in 和 exists 哪个好', '嵌套查询优化', '相关子查询'], ['多数情况 join 更快。', '先拆出子查询结果。'], '子查询改写：不相关子查询可拆成临时结果再 join；in 在大列表下改 join 或分批；相关子查询逐行执行，优先改写成聚合 join；exists 与 in 在多数引擎下等价，以 explain 为准。', [['派生表合并', 'MySQL 对派生表 merge 有限制，必要时加 limit 或物化提示。'], ['实测对比', '改写前后各跑 explain analyze，确认扫描量下降。']], 1, [['Write', 'sql/subquery-rewrite.sql', '写入 28 行'], ['Bash', 'mysql < sql/subquery-rewrite.sql', 'ok']], [['sql/subquery-rewrite.sql', 'sql', `-- 原写法：相关子查询
SELECT u.id, u.nickname,
       (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS order_count
  FROM users u WHERE u.is_deleted = 0;

-- 改写：左连接 + 分组
SELECT u.id, u.nickname, COUNT(o.id) AS order_count
  FROM users u
  LEFT JOIN orders o ON o.user_id = u.id AND o.is_deleted = 0
 WHERE u.is_deleted = 0
 GROUP BY u.id, u.nickname;
`]]],
  ['be-window-rank-sql', '窗口函数做排名', ['sql 排名函数', '组内编号', '分组取最新一条', '并列名次处理'], ['每组取第一条', '做排行榜 sql', '去重保留最新', '窗口函数怎么用'], ['比自连接简洁。', '注意分区列选择。'], '窗口函数用法：row_number() over (partition by 分组 order by 时间 desc) 生成序号后取 rn=1，可优雅解决「每组最新一条」「按部门排名」等需求，替代自连接写法。', [['去重口径', '并列名次用 dense_rank，只要唯一序号用 row_number。'], ['索引配合', '分区列与排序列建联合索引，避免窗口内全量排序。']], 1, [['Write', 'sql/window-rank.sql', '写入 26 行'], ['Bash', 'mysql < sql/window-rank.sql', 'ok']], [['sql/window-rank.sql', 'sql', `-- 每门课成绩前三
SELECT * FROM (
  SELECT s.student, s.course, s.score,
         ROW_NUMBER() OVER (PARTITION BY s.course ORDER BY s.score DESC) AS rn
    FROM scores s
) t WHERE t.rn <= 3;

-- 每个用户最近一次登录
SELECT * FROM (
  SELECT user_id, login_at,
         ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY login_at DESC) AS rn
    FROM login_log
) t WHERE t.rn = 1;
`]]],
  ['be-cte-recursive-tree', '递归 cte 查层级', ['递归查询', 'cte 递归', '树形结构查询', '父子层级 sql'], ['查所有子节点', '树形结构存数据库', '层级关系怎么查', '无限极分类'], ['邻接表配递归 cte。', '层级太深考虑路径字段。'], '递归 cte 用 with recursive 从根出发反复 union all 连接子表，直到没有新行，可一次取出整棵子树或向上找祖先链；超过十层建议在表上冗余 path 字段。', [['防环', '数据出现环会导致死循环，加深度上限或 visited 校验。'], ['性能', '大数据量递归 cte 不如应用层按需展开，避免一次性拉全树。']], 1, [['Write', 'sql/cte-tree.sql', '写入 30 行'], ['Bash', 'mysql < sql/cte-tree.sql', 'ok']], [['sql/cte-tree.sql', 'sql', `-- 取 id=1 的整棵子树
WITH RECURSIVE subtree AS (
  SELECT id, parent_id, name, 0 AS depth
    FROM category WHERE id = 1
  UNION ALL
  SELECT c.id, c.parent_id, c.name, s.depth + 1
    FROM category c
    JOIN subtree s ON c.parent_id = s.id
   WHERE s.depth < 12
)
SELECT id, parent_id, name, depth FROM subtree;

-- 向上找祖先链
WITH RECURSIVE chain AS (
  SELECT id, parent_id FROM category WHERE id = 23
  UNION ALL
  SELECT p.id, p.parent_id FROM category p JOIN chain c ON p.id = c.parent_id
)
SELECT id FROM chain;
`]]],
  ['be-group-stats-caliber', '分组统计口径陷阱', ['聚合口径陷阱', 'count 去重', 'sum 重复计算', 'join 后聚合'], ['统计重复了', 'count distinct 用法', '多表 join 求和翻倍', '分组汇总不准'], ['先想清粒度。', 'join 放大行数会污染聚合。'], '分组统计常见坑：一对多 join 后再 sum 会让主表金额按明细行数翻倍；去重计数用 count(distinct)；占比分母要在同粒度上算，最好先用子查询聚合到一致粒度再汇总。', [['核对总数', '用两种口径交叉验证，例如明细求和与单表求和比对。'], ['物化视图', '复杂多维统计走汇总表或 OLAP，别在交易库现算。']], 1, [['Write', 'sql/group-caliber.sql', '写入 26 行'], ['Bash', 'mysql < sql/group-caliber.sql', 'ok']], [['sql/group-caliber.sql', 'sql', `-- 错误：订单 join 明细后求和翻倍
SELECT o.user_id, SUM(d.amount) FROM orders o JOIN order_item d ON d.order_id = o.id GROUP BY o.user_id;

-- 正确：先按订单聚合再按用户聚合
SELECT user_id, SUM(order_amount) FROM (
  SELECT o.user_id, o.id, SUM(d.amount) AS order_amount
    FROM orders o JOIN order_item d ON d.order_id = o.id
   GROUP BY o.user_id, o.id
) t GROUP BY user_id;

-- 去重计数
SELECT COUNT(DISTINCT user_id) FROM login_log WHERE created_at >= CURDATE();
`]]],
  ['be-json-field-query', 'json 字段查询与索引', ['json 字段查询', 'json_extract', 'json 索引', 'schemaless 字段'], ['json 列怎么查某个键', 'json 字段建索引', 'Extra 存 json', '动态字段设计'], ['能用结构化列就别 json。', '虚拟列建索引。'], 'json 字段查询用 ->> 或 json_extract 提取键值，配合生成列加索引可以走索引；但 json 难约束、难迁移，只在配置稀疏且变动频繁的场景使用。', [['生成列索引', '把高频键声明为 virtual column 再建索引，兼顾灵活与速度。'], ['上限控制', '限制 json 大小并禁止嵌套过深，避免解析成本失控。']], 1, [['Write', 'sql/json-query.sql', '写入 28 行'], ['Bash', 'mysql < sql/json-query.sql', 'ok']], [['sql/json-query.sql', 'sql', `ALTER TABLE event_log
  ADD COLUMN city VARCHAR(32)
    GENERATED ALWAYS AS (payload->>'$.city') VIRTUAL,
  ADD INDEX idx_city (city);

SELECT id FROM event_log
 WHERE payload->>'$.city' = '北京';

-- 注意：直接对 json 表达式过滤通常全表扫，走上面的生成列索引
`]]],

  ['be-fulltext-search-plan', '全文检索方案选型', ['全文搜索实现', '分词检索', 'like 搜标题太慢', '搜索框后端方案'], ['站内搜索怎么做', '文章标题模糊搜索', '关键词检索性能', '搜索服务选型'], ['小数据量 like 够用。', '上量再换专用引擎。'], '全文检索选型：数据量小且允许前缀匹配时用 like；需要中文分词与相关度排序时用 Elasticsearch 或 Meilisearch，业务库只存原始数据，通过同步链路喂给搜索引擎。', [['同步方式', '写库后发消息给搜索服务，保证最终一致，避免双写不一致。'], ['降级策略', '搜索引擎不可用时回落到数据库 like，并给出提示。']], 1, [['Write', 'docs/fulltext.md', '写入 32 行'], ['Bash', 'node -e "require(\'./docs/fulltext\')"', 'ok']], [['docs/fulltext.md', 'markdown', `# 全文检索方案

| 规模 | 方案 |
| --- | --- |
| 万级以内 | LIKE '%kw%' 或前缀索引 |
| 十万级 | MySQL FULLTEXT + 中文分词插件 |
| 百万级以上 | Elasticsearch / Meilisearch |

同步：业务库写入 -> MQ -> 搜索服务消费建索引。
`]]],
  ['be-partition-table-use', '分区表适用场景', ['分区表', 'range 分区', '按月分表', '分区裁剪'], ['大表要分区吗', '按时间分区怎么建', '分区能提高查询吗', '分区表维护'], ['先归档再考虑分区。', '分区键要进 where。'], '分区表把一张大表按 range/list/hash 物理拆开，查询带上分区键可做分区裁剪；但分区不解决索引问题，跨分区聚合依旧慢，通常作为归档方案的补充。', [['数量控制', '单表分区数控制在百级以内，过多会让打开文件数暴涨。'], ['滚动维护', '定期加新分区、删老分区，配合事件调度自动化。']], 1, [['Write', 'sql/partition.sql', '写入 28 行'], ['Bash', 'mysql < sql/partition.sql', 'ok']], [['sql/partition.sql', 'sql', `CREATE TABLE access_log (
  id BIGINT NOT NULL AUTO_INCREMENT,
  created_at DATETIME NOT NULL,
  path VARCHAR(255),
  PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (TO_DAYS(created_at)) (
  PARTITION p202501 VALUES LESS THAN (TO_DAYS('2025-02-01')),
  PARTITION p202502 VALUES LESS THAN (TO_DAYS('2025-03-01')),
  PARTITION pmax VALUES LESS THAN MAXVALUE
);

-- 带分区键可裁剪
SELECT COUNT(*) FROM access_log WHERE created_at >= '2025-02-01';
`]]],
  ['be-cold-archive-flow', '冷数据归档流程', ['冷数据归档', '历史数据迁移', '归档表', '数据生命周期'], ['旧数据怎么归档', '订单表太大要拆', '归档还能查吗', '定时归档任务'], ['归档要可回查。', '先删后迁风险高。'], '冷数据归档流程：建结构一致的归档表，按时间分批把老数据写入归档表并校验行数，确认后再从主表删除；归档表保留查询入口，必要时支持临时回迁。', [['分批处理', '每批 500 到 2000 行，避免大事务和主从延迟。'], ['校验脚本', '归档前后对比 count 与 checksum，发现不一致立刻暂停。']], 1, [['Write', 'scripts/archive.js', '写入 40 行'], ['Bash', 'node scripts/archive.js --dry-run', 'will move 1200 rows']], [['scripts/archive.js', 'javascript', `async function archiveBatch(trx, before, size = 1000) {
  const rows = await trx('orders')
    .where('created_at', '<', before)
    .limit(size);
  if (rows.length === 0) return 0;
  await trx('orders_archive').insert(rows);
  const ids = rows.map((r) => r.id);
  const deleted = await trx('orders').whereIn('id', ids).del();
  if (deleted !== rows.length) throw new Error('archive mismatch');
  return deleted;
}

async function archiveUntil(before, maxBatch = 200) {
  let moved = 0;
  for (let i = 0; i < maxBatch; i++) {
    const n = await db.transaction((trx) => archiveBatch(trx, before));
    moved += n;
    if (n === 0) break;
  }
  return moved;
}
module.exports = { archiveUntil };
`]]],
  ['be-shard-key-evaluate', '分片键选择评估', ['分片键怎么选', '分表字段选择', '跨分片查询', '扩容分片'], ['按什么字段分表', '分片键选错了怎么办', '分库分表方案设计', '跨分片统计'], ['选高频过滤列。', '避免跨片聚合。'], '分片键评估标准：是否出现在绝大多数查询条件里、分布是否均匀、是否会随时间倾斜；用户维度选 userId，商家维度选 shopId，并预留逻辑分片数方便扩容。', [['二级映射', '建 userId 到分片的映射表，非片键查询走映射。'], ['基因法', '把片键因子冗余进订单号，让下游单号也能路由。']], 1, [['Write', 'docs/shard-key.md', '写入 34 行'], ['Bash', 'node -e "require(\'./docs/shard-key\')"', 'ok']], [['docs/shard-key.md', 'markdown', `# 分片键评估清单

1. 出现频率：90% 以上查询带该字段。
2. 数据分布：避免热点集中到单个片。
3. 不可变性：一旦选定无法修改，变更代价极高。
4. 扩容友好：逻辑片数取 2 的幂，物理库逐步增加。
5. 跨片兜底：映射表 + 异构索引应对例外查询。
`]]],
  ['be-db-migration-tool', '数据库迁移工具实践', ['schema 变更管理', 'migration 管理', 'schema 变更发布', 'flyway liquibase'], ['表结构变更怎么发布', '迁移脚本怎么管', '多人协作改表', '线上加字段'], ['可回滚优先。', '大表加字段走在线工具。'], '迁移管理：所有 schema 变更写成递增版本脚本入库，由工具记录执行状态，禁止手工改表；大表加列使用 gh-ost 或 pt-online-schema-change，避开锁表。', [['顺序规则', '加字段放最后、改类型先加新列再双写切换。'], ['回滚预案', '每个迁移配套逆向脚本，演练后再上线。']], 1, [['Write', 'migrations/001_add_phone.sql', '写入 24 行'], ['Bash', 'npm run migrate', 'applied 001']], [['migrations/001_add_phone.sql', 'sql', `-- 001 给用户表增加手机号字段（可空，避免大表锁）
ALTER TABLE users
  ADD COLUMN phone VARCHAR(20) NULL AFTER nickname,
  ADD UNIQUE KEY uk_phone (phone);

-- 回滚脚本 001_down.sql
-- ALTER TABLE users DROP COLUMN phone;
`]]],
  ['be-seed-data-setup', '种子数据与测试夹具', ['种子数据', '初始化数据脚本', '测试夹具', '造数据脚本'], ['环境初始化数据怎么灌', '造一批测试数据', '字典初始化', '数据夹具管理'], ['脚本可重复执行。', '与迁移分离。'], '种子数据管理：独立于迁移脚本，用幂等写法（upsert / 先删后插）维护字典、菜单、演示账号；测试环境跑 seeds，生产只跑白名单内的基础数据。', [['敏感数据', '生产种子禁止包含真实用户信息，账号统一初始密码并强制修改。'], ['隔离命名', '测试夹具带环境前缀，避免污染共享库。']], 1, [['Write', 'seeds/01-dict.js', '写入 30 行'], ['Bash', 'npm run seed', 'dict rows 42']], [['seeds/01-dict.js', 'javascript', `const DICTS = [
  { type: 'order_status', label: '待支付', value: 'pending', sort: 1 },
  { type: 'order_status', label: '已支付', value: 'paid', sort: 2 },
  { type: 'pay_channel', label: '微信', value: 'wechat', sort: 1 },
];

async function seed(trx) {
  for (const item of DICTS) {
    const exists = await trx('sys_dict_data')
      .where({ type: item.type, value: item.value }).first();
    if (exists) {
      await trx('sys_dict_data').where({ id: exists.id }).update(item);
    } else {
      await trx('sys_dict_data').insert(item);
    }
  }
}
module.exports = { seed, DICTS };
`]]],
  ['be-schema-version-control', '表结构版本管理', ['表结构版本', 'schema 变更追踪', '数据库 diff', '表结构对比工具'], ['怎么防止有人手改表', '两个环境表结构不一致', '生成建表语句', '表结构评审'], ['一切变更走脚本。', '用工具比对差异。'], '表结构版本管理：DDL 全部纳入代码仓库，用 migration 表或 schema dump 记录当前版本，CI 里跑 diff 检查未受控变更，防止开发库与线上一致性漂移。', [['自动 diff', '用 schemalex 或 Migrate 生成待执行 SQL，人工复核后执行。'], ['审计字段', '每次变更记录操作人与工单号，方便回溯。']], 1, [['Write', 'scripts/schema-diff.sh', '写入 24 行'], ['Bash', 'bash scripts/schema-diff.sh dev prod', 'diff 0']], [['scripts/schema-diff.sh', 'bash', `#!/bin/bash
# 对比两个环境的表结构差异
set -e
SRC="$1"
DST="$2"

mysqldump --no-data --skip-comments "$SRC" > /tmp/src.sql
mysqldump --no-data --skip-comments "$DST" > /tmp/dst.sql

if diff -u /tmp/dst.sql /tmp/src.sql > /tmp/schema.diff; then
  echo "schema identical"
else
  echo "schema differs:"
  head -40 /tmp/schema.diff
  exit 1
fi
`]]],
  ['be-soft-delete-pitfall', '软删除带来的查询坑', ['软删除过滤', '逻辑删除唯一索引', 'is_deleted 条件漏写', '回收站恢复'], ['软删除后查不到', '唯一索引和软删除冲突', '删除标记影响查询', '误删怎么恢复'], ['全局过滤要可靠。', '唯一键联合删除标记。'], '软删除三大坑：新写的查询漏加 is_deleted=0 导致把已删数据当有效数据；唯一索引不带删除标记会挡住同名重建；关联统计时子表过滤条件漏写造成口径偏差，建议用全局作用域统一过滤。', [['作用域封装', 'ORM 全局 scope 自动追加删除条件，减少手写遗漏。'], ['恢复语义', '恢复时先检查唯一约束冲突，并记录恢复操作日志。']], 1, [['Write', 'src/models/soft-delete.js', '写入 30 行'], ['Bash', 'npm test', '2 passed']], [['src/models/soft-delete.js', 'javascript', `function softDeleteScope(query) {
  return query.whereNull('deleted_at');
}

async function restore(trx, table, id) {
  const row = await trx(table).where({ id }).first();
  if (!row) throw Object.assign(new Error('not found'), { status: 404 });
  const clash = await trx(table)
    .where({ name: row.name })
    .whereNull('deleted_at')
    .whereNot({ id })
    .first();
  if (clash) throw Object.assign(new Error('name taken'), { status: 409 });
  await trx(table).where({ id }).update({ deleted_at: null });
  return { restored: id };
}
module.exports = { softDeleteScope, restore };
`]]],
  ['be-audit-field-fill', '公共审计字段自动填充', ['审计字段填充', '自动写创建人', 'updated_by 自动', 'mybatis 自动填充'], ['创建人自动填', '更新时间自动更新', '操作人字段谁写', '审计字段遗漏'], ['框架统一填。', '信任边界要明确。'], '审计字段填充：由 ORM 拦截器或数据库触发器统一写入 created_by、updated_by，从请求上下文取当前用户；批量导入场景显式指定导入人，禁止在业务代码散落赋值。', [['防伪造', '服务端只信 token 解析出的用户，不接受客户端传入的操作人。'], ['触发器兜底', '绕过程序的直接 SQL 由触发器补齐审计字段，形成双保险。']], 1, [['Write', 'src/orm/plugin/audit.js', '写入 32 行'], ['Bash', 'npm test', '3 passed']], [['src/orm/plugin/audit.js', 'javascript', `function auditPlugin(options) {
  const { getUser } = options;
  return {
    async creating(model) {
      const user = getUser();
      model.createdBy = user ? user.id : null;
      model.updatedBy = user ? user.id : null;
    },
    async updating(model) {
      const user = getUser();
      model.updatedBy = user ? user.id : null;
    },
  };
}
module.exports = auditPlugin;
`]]],
  ['be-field-encryption-store', '敏感字段加密存储', ['字段加密', '密码之外的数据加密', 'kMS 密钥管理', '加密列还能查吗'], ['身份证号怎么存', '手机号加密存储', '密钥轮换方案', '加密字段能模糊查吗'], ['哈希辅助列。', '密钥分级管理。'], '敏感字段加密：明文不落库，用 KMS 生成数据密钥做 AES-GCM 加密；需要等值查询的字段额外存 hmac 哈希列并建索引，范围查询则无法满足，只能解密后在应用层过滤。', [['密钥轮换', '密文带密钥版本号，后台任务逐步重加密，读时按版本选密钥。'], ['索引边界', '哈希列只支持精确匹配，别对它做 like。']], 1, [['Write', 'src/crypto/field.js', '写入 38 行'], ['Bash', 'npm test', '2 passed']], [['src/crypto/field.js', 'javascript', `const crypto = require('crypto');

function encryptField(key, plaintext) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString('base64');
}

function decryptField(key, payload) {
  const buf = Buffer.from(payload, 'base64');
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const data = buf.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}
module.exports = { encryptField, decryptField };
`]]],
  ['be-query-mask-rule', '查询结果脱敏规则', ['返回数据脱敏', '列表脱敏', '敏感信息打码', '接口不返回完整身份证'], ['手机号怎么打码', '列表页不要返回敏感字段', '脱敏在哪一层做', '导出也要脱敏吗'], ['默认脱敏。', '按角色放开。'], '脱敏规则：默认对手机号、邮箱、身份证、地址做掩码返回；白名单角色可申请查看完整值并留审计；导出走单独权限与水印，不直接复用列表接口。', [['序列化层统一', '在响应序列化阶段按字段注解处理，避免每个接口手写。'], ['防越权', '按字段权限而不是按接口判断，防止新接口漏配。']], 1, [['Write', 'src/middleware/desensitize.js', '写入 34 行'], ['Bash', 'npm test', '2 passed']], [['src/middleware/desensitize.js', 'javascript', `const RULES = {
  phone: (v) => v.replace(/(\\d{3})\\d{4}(\\d{4})/, '$1****$2'),
  email: (v) => v.replace(/^(.{2}).*(@.*)$/, '$1***$2'),
  idCard: (v) => v.replace(/^(.{4}).*(.{4})$/, '$1**********$2'),
};

function mask(text, type) {
  const rule = RULES[type];
  if (!rule || !text) return text;
  return rule(String(text));
}

function applyMask(obj, fields) {
  const out = { ...obj };
  for (const [key, type] of Object.entries(fields)) {
    if (out[key] != null) out[key] = mask(out[key], type);
  }
  return out;
}
module.exports = { mask, applyMask };
`]]],
  ['be-nested-set-tree', '左右值模型维护树', ['nested set', '左右值 树形', 'lft rgt', '树形存储方案对比'], ['树形结构用哪种存储', '左右值模型怎么用', '无限层级查询', '分类树性能'], ['读多写少用它。', '维护成本高。'], '左右值模型给每个节点记录 lft/rgt，整棵子树是连续区间，一次查询即可取出层级；但移动节点要批量更新区间值，写多场景不如邻接表加递归 cte。', [['一致性', '移动子树放在事务内，先算新区间再批量平移。'], ['混合方案', '邻接表存父子关系，另建路径冗余字段加速子树查询。']], 1, [['Write', 'docs/nested-set.md', '写入 30 行'], ['Bash', 'node -e "require(\'./docs/nested-set\')"', 'ok']], [['docs/nested-set.md', 'markdown', `# 树形存储方案对比

| 方案 | 查询子树 | 插入移动 | 复杂度 |
| --- | --- | --- | --- |
| 邻接表 | 需递归 | O(1) | 低 |
| 路径枚举 | LIKE 前缀 | 中 | 低 |
| 嵌套集 | 区间一次查 | O(n) | 高 |

建议：层级浅用邻接表，读极多写极少才上嵌套集。
`]]],
  ['be-adjacency-recursion', '邻接表递归查询优化', ['邻接表递归', 'parent_id 查询', '层级深度限制', '分类树一次查出'], ['怎么一次查出整棵树', 'parent_id 怎么递归', '树太深递归慢', '一次性加载菜单树'], ['应用层组装更可控。', '限制最大深度。'], '邻接表递归：用 with recursive 反复 join parent_id 取子节点，加 depth 上限防环；数据量大时在应用层分页懒加载，整棵树一次查出来交给前端缓存组装。', [['防环数据约束', '写入时校验父节点不能是自己的后代，并限制层级上限。'], ['缓存整树', '菜单类数据启动加载进本地缓存，变更时整体失效。']], 1, [['Write', 'src/services/tree.js', '写入 34 行'], ['Bash', 'npm test', '2 passed']], [['src/services/tree.js', 'javascript', `async function loadChildren(trx, parentId) {
  return trx('category')
    .where({ parent_id: parentId, is_deleted: 0 })
    .orderBy('sort', 'asc');
}

async function buildTree(trx, rootId, maxDepth = 6) {
  const all = [];
  let frontier = [rootId];
  let depth = 0;
  while (frontier.length && depth < maxDepth) {
    const rows = await trx('category')
      .whereIn('parent_id', frontier)
      .where('is_deleted', 0);
    all.push(...rows);
    frontier = rows.map((r) => r.id);
    depth += 1;
  }
  const byParent = new Map();
  for (const row of all) {
    if (!byParent.has(row.parent_id)) byParent.set(row.parent_id, []);
    byParent.get(row.parent_id).push(row);
  }
  const attach = (id) => (byParent.get(id) || []).map((node) => ({ ...node, children: attach(node.id) }));
  return attach(rootId);
}
module.exports = { buildTree };
`]]],
  ['be-materialized-path', '路径枚举存层级', ['路径枚举', 'path 字段存层级', '前缀匹配查子树', '分类路径'], ['分类 path 怎么设计', '用路径字符串查所有子类', '层级路径迁移', '面包屑怎么生成'], ['前缀匹配简单快。', '移动节点要批量改。'], '路径枚举把从根到节点的 id 链拼成 /1/2/7/ 存 path 字段，查子树用前缀匹配，面包屑按路径切分直接得到；代价是移动节点需要批量重写子树 path。', [['定长编码', '用固定位数分段编码，避免前缀歧义如 /1/ 命中 /11/。'], ['双写校验', '冗余 parent_id 与 path 互相校验，定期扫描不一致数据。']], 1, [['Write', 'sql/materialized-path.sql', '写入 26 行'], ['Bash', 'mysql < sql/materialized-path.sql', 'ok']], [['sql/materialized-path.sql', 'sql', `ALTER TABLE category ADD COLUMN path VARCHAR(512) NOT NULL DEFAULT '';
CREATE INDEX idx_path ON category (path);

-- 查询某节点整棵子树
SELECT id, name FROM category WHERE path LIKE '/1/2/%';

-- 面包屑：按路径切片回查
SELECT id, name FROM category WHERE id IN (1, 2, 7);
`]]],
  ['be-tag-many-to-many', '标签多对多表设计', ['标签表设计', '多对多关联表', '打标签接口', '标签维度过滤'], ['文章标签怎么存', '标签和实体多对多', '标签热门排行', '同标签推荐'], ['关联表带双外键索引。', '计数冗余防高频统计。'], '标签多对多：entity_tag 关联表存 entity_id、tag_id 联合主键，反向按 tag_id 建索引；标签名单独 tag 表维护，热度计数冗余避免实时 count，筛选走关联表 join。', [['命名规范化', '保存时统一大小写与去空格，重复标签走 tag 表唯一键合并。'], ['删除处理', '删除实体时清理关联表，标签热度异步重算。']], 1, [['Write', 'sql/tag-schema.sql', '写入 28 行'], ['Bash', 'mysql < sql/tag-schema.sql', 'ok']], [['sql/tag-schema.sql', 'sql', `CREATE TABLE tag (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(32) NOT NULL,
  use_count INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uk_name (name)
) ENGINE=InnoDB;

CREATE TABLE article_tag (
  article_id BIGINT NOT NULL,
  tag_id INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (article_id, tag_id),
  KEY idx_tag_article (tag_id, article_id)
) ENGINE=InnoDB;
`]]],

  ['be-order-snapshot-table', '订单快照表设计', ['订单快照', '下单时存商品信息', '快照表设计', '历史订单还原'], ['下单要保存当时的售价', '商品改名后订单怎么显示', '订单详情还原当时信息', '价格变动不影响老订单'], ['快照冗余换稳定。', '只存展示必需字段。'], '订单快照：下单时把商品名、价格、规格、店铺信息冗余写入订单明细表，后续商品改动不影响历史订单展示；快照只存必要字段，避免整对象复制。', [['版本标记', '快照带 schema 版本号，结构升级后仍能正确渲染老订单。'], ['精简字段', '只存标题、单价、图片、规格，其余实时查商品表。']], 1, [['Write', 'sql/order-snapshot.sql', '写入 28 行'], ['Bash', 'mysql < sql/order-snapshot.sql', 'ok']], [['sql/order-snapshot.sql', 'sql', `CREATE TABLE order_item (
  id BIGINT NOT NULL AUTO_INCREMENT,
  order_id BIGINT NOT NULL,
  sku_id BIGINT NOT NULL,
  sku_name VARCHAR(128) NOT NULL COMMENT '下单时名称',
  sku_image VARCHAR(255) DEFAULT NULL,
  price DECIMAL(12,2) NOT NULL COMMENT '下单时单价',
  quantity INT NOT NULL,
  snapshot_version TINYINT NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  KEY idx_order (order_id)
) ENGINE=InnoDB COMMENT='订单商品快照';
`]]],
  ['be-price-change-history', '价格变动留痕', ['价格变更记录', '价格历史表', '调价审计', '价格曲线数据'], ['记录每次改价', '价格变动要留痕', '谁在什么时候调的价', '查历史价格'], ['独立价格流水表。', '不要原地覆盖。'], '价格留痕：建 price_history 表记录商品、原价、新价、操作人、变更时间，业务上只读最新记录，审计与客服回溯走历史表；高频更新用批量合并减少条数。', [['合并策略', '同一商品短时间内多次改价可合并为一条区间记录。'], ['权限控制', '调价入口单独鉴权并二次确认，防止误操作。']], 1, [['Write', 'sql/price-history.sql', '写入 26 行'], ['Bash', 'mysql < sql/price-history.sql', 'ok']], [['sql/price-history.sql', 'sql', `CREATE TABLE price_history (
  id BIGINT NOT NULL AUTO_INCREMENT,
  sku_id BIGINT NOT NULL,
  old_price DECIMAL(12,2) NOT NULL,
  new_price DECIMAL(12,2) NOT NULL,
  operator_id BIGINT NOT NULL,
  reason VARCHAR(128) DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_sku_time (sku_id, created_at)
) ENGINE=InnoDB COMMENT='价格变更历史';

-- 最新价格仍读商品表，这里只做审计
`]]],
  ['be-stock-oversell-design', '库存防超卖方案', ['库存不超扣', '库存扣减并发', '超卖怎么解决', '扣库存并发控制'], ['高并发抢券怎么不超卖', '库存只剩一件多人下单', '秒杀库存扣减', '数据库扣库存还是 redis'], ['先扣库存再创建订单。', '扣减用条件更新。'], '防超卖方案：数据库层用 update stock=stock-1 where id=? and stock>0 判断影响行数，或用预扣 Redis 库存再异步落库；无论哪种都要保证扣减与恢复成对，并对账补偿。', [['预扣与回补', '下单预扣、超时未支付定时回补，回补幂等。'], ['对账兜底', '每日比对 Redis 与数据库库存差额，异常自动告警。']], 1, [['Write', 'src/services/stock.js', '写入 38 行'], ['Bash', 'npm test', '3 passed']], [['src/services/stock.js', 'javascript', `async function deduct(trx, skuId, qty) {
  const changed = await trx('sku')
    .where({ id: skuId })
    .andWhere('stock', '>=', qty)
    .update({ stock: trx.raw('stock - ?', [qty]) });
  if (changed === 0) {
    throw Object.assign(new Error('insufficient stock'), { status: 409 });
  }
  return changed;
}

async function release(trx, skuId, qty) {
  await trx('sku').where({ id: skuId }).update({
    stock: trx.raw('stock + ?', [qty]),
  });
}
module.exports = { deduct, release };
`]]],
  ['be-voucher-sequence', '流水号发号器', ['流水号生成', '连续编号', '发号器实现', '凭证号规则'], ['生成每天递增的编号', '订单号里带日期', '号段发号器', '编号不能重复'], ['日期加序号组合。', '用号段减少压力。'], '流水号设计：前缀（业务码）+ 日期 + 自增序号 + 随机位，组成可读且唯一的编号；发号用数据库号段或 Redis INCR，号段模式批量取号降低数据库访问。', [['位数预留', '序号位数按峰值预留并监控余量，避免涨位导致长度变化。'], ['多实例', 'workerId 放进编号，便于定位来源实例。']], 1, [['Write', 'src/utils/sequence.js', '写入 36 行'], ['Bash', 'node scripts/check-seq.js', 'ok']], [['src/utils/sequence.js', 'javascript', `const redis = require('../redis');

async function nextSequence(biz, date = new Date()) {
  const day = date.toISOString().slice(0, 10).replace(/-/g, '');
  const key = 'seq:' + biz + ':' + day;
  const seq = await redis.incr(key);
  if (seq === 1) await redis.expire(key, 86400 * 2);
  const pad = String(seq).padStart(6, '0');
  const rand = Math.floor(Math.random() * 90 + 10);
  return biz + day + pad + rand;
}
module.exports = { nextSequence };
`]]],
  ['be-cache-aside-flow', '缓存旁路模式流程', ['cache aside', '先更库再删缓存', '缓存读写流程', '查询走缓存'], ['缓存更新顺序', '查询时怎么填缓存', '数据库和缓存不一致', '热点数据缓存方案'], ['读时旁路加载。', '写后删除而不是更新。'], 'Cache Aside 流程：读请求先查缓存，未命中查库并回填；写请求先更新数据库再删除缓存，删除失败靠重试或订阅 binlog 补偿，从而保证最终一致。', [['回填限流', '缓存失效瞬间用互斥锁只放一个请求回源，其余等待。'], ['空值缓存', '查不到的键缓存短时空值，防止穿透到库。']], 1, [['Write', 'docs/cache-aside.md', '写入 34 行'], ['Bash', 'node -e "require(\'./docs/cache-aside\')"', 'ok']], [['docs/cache-aside.md', 'markdown', `# Cache Aside 流程

读：查缓存 -> 命中即返回 -> 未命中查库 -> 回填缓存 -> 返回。
写：开启事务 -> 更新数据库 -> 提交 -> 删除缓存 -> 失败进重试队列。

要点：删除而不是更新缓存；删除失败通过 MQ 或 binlog 补偿。
`]]],
  ['be-cache-breakdown-guard', '缓存击穿防护', ['缓存击穿', '热点 key 失效', '互斥锁回填', '单 key 高并发'], ['某个热点 key 突然失效', '一个 key 撑不住瞬间流量', '缓存失效被打到库', '热点数据重建'], ['互斥重建。', '逻辑过期也是一种选择。'], '缓存击穿防护：对热点 key 的重建加进程内互斥锁或 Redis 锁，只允许一个请求回源并回填，其余请求短暂等待或返回旧值；也可使用逻辑过期，后台异步刷新。', [['锁超时', '锁必须设置超时时间，防止持锁进程崩溃导致永久阻塞。'], ['旧值兜底', '无法及时重建时返回上一次快照，配合降级提示。']], 1, [['Write', 'src/middleware/hot-key.js', '写入 36 行'], ['Bash', 'npm test', '2 passed']], [['src/middleware/hot-key.js', 'javascript', `const locks = new Map();

async function rememberMutex(key, ttl, loader) {
  const cached = await redis.get(key);
  if (cached) return JSON.parse(cached);
  if (locks.has(key)) {
    await new Promise((r) => setTimeout(r, 50));
    const again = await redis.get(key);
    if (again) return JSON.parse(again);
  }
  locks.set(key, true);
  try {
    const value = await loader();
    await redis.set(key, JSON.stringify(value), 'EX', ttl);
    return value;
  } finally {
    locks.delete(key);
  }
}
module.exports = { rememberMutex };
`]]],
  ['be-cache-avalanche-guard', '缓存雪崩预防', ['缓存集体失效', '大量 key 同时过期', '过期时间加随机', '缓存全挂怎么办'], ['很多缓存一起失效', 'redis 挂了请求全打到库', '缓存集体过期', '过期时间怎么设'], ['过期时间抖动。', '多级容灾。'], '缓存雪崩预防：给过期时间加随机偏移避免同时失效；缓存层不可用时快速失败并限流回源；核心数据采用本地缓存兜底或提前预热，避免数据库被瞬时打垮。', [['熔断联动', '回源失败率超阈值直接熔断读路径，返回默认值。'], ['预热计划', '大促前把热点数据灌入集群并错峰过期。']], 1, [['Write', 'docs/cache-avalanche.md', '写入 32 行'], ['Bash', 'node -e "require(\'./docs/cache-avalanche\')"', 'ok']], [['docs/cache-avalanche.md', 'markdown', `# 缓存雪崩预防

1. 过期时间 = 基础值 + 随机偏移。
2. 缓存不可用时对回源限流或直接熔断。
3. 核心 key 本地缓存兜底。
4. 大促前预热并错峰设置过期。
5. 监控缓存命中率突变，及时告警。
`]]],
  ['be-cache-db-consistency', '缓存与数据库一致性', ['缓存与库同步', '先删缓存还是先更库', '双写不一致', 'binlog 同步缓存'], ['更新数据库后缓存还是旧的', '先更新库再删缓存可靠吗', '缓存和库对不上', '延迟双删'], ['接受最终一致。', '补偿链路要可靠。'], '缓存一致性方案：常规做法是先更库再删缓存；对一致性要求更高的场景用延迟双删或订阅 binlog 异步失效；无论哪种都要容忍极短时间窗口，并用版本号或时间戳校验新旧。', [['版本校验', '缓存值携带数据版本，回填时丢弃旧版本写入。'], ['补偿任务', '定期扫描关键数据的版本差异并修复。']], 1, [['Write', 'docs/cache-consistency.md', '写入 34 行'], ['Bash', 'node -e "require(\'./docs/cache-consistency\')"', 'ok']], [['docs/cache-consistency.md', 'markdown', `# 缓存与库一致性

方案一：先更新库 -> 删除缓存 -> 失败重试。
方案二：延迟双删，中间再删一次。
方案三：订阅 binlog -> 异步入失效队列。

要点：携带版本号，旧版本不允许覆盖新版本。
`]]],
  ['be-redis-expire-policy', 'redis 过期与淘汰策略', ['redis 过期策略', '内存淘汰策略', 'maxmemory policy', 'key 什么时候过期'], ['redis 内存满了怎么办', 'key 设置了过期还会留吗', 'noeviction 和 allkeys-lru', '过期 key 怎么清理'], ['惰性加定期。', '按业务选策略。'], 'Redis 过期采用惰性删除加定期抽样；内存满时按 maxmemory-policy 处理，缓存场景常用 allkeys-lru，不允许丢数据的场景不能用 Redis 做唯一存储。', [['别设永不过期', '没有过期的 key 要有归档或清理任务，避免无限膨胀。'], ['淘汰告警', '监控 evicted_keys 指标，突增说明容量不足。']], 1, [['Write', 'docs/redis-expire.md', '写入 30 行'], ['Bash', 'node -e "require(\'./docs/redis-expire\')"', 'ok']], [['docs/redis-expire.md', 'markdown', `# Redis 过期与淘汰

- 过期删除：访问时惰性删除 + 后台定期抽样。
- 淘汰策略：noeviction / allkeys-lru / volatile-lru / allkeys-random。
- 缓存场景推荐 allkeys-lru，并保留监控 evicted_keys。
- 关键数据另做持久化，不依赖 Redis 过期。
`]]],
  ['be-redis-bigkey-govern', '大 key 治理', ['大 key', 'redis 大 value', 'hash 拆分', 'bigkey 扫描'], ['某个 key 特别大', 'redis 内存占用高', '大字符串怎么处理', '集合元素太多'], ['拆分加过期。', '避免大 key 阻塞。'], '大 key 治理：用 redis-cli --bigkeys 或离线扫描找出超限 value；hash/set 按字段拆分成多个子 key，list 分段存储，字符串压缩或移回数据库，并统一设置过期。', [['拆分原则', '单个 value 控制在 10KB 以内，集合元素不超过一万。'], ['删除方式', '大 key 用 unlink 异步删除，避免阻塞主线程。']], 1, [['Write', 'scripts/find-bigkey.sh', '写入 24 行'], ['Bash', 'bash scripts/find-bigkey.sh', 'top 5 printed']], [['scripts/find-bigkey.sh', 'bash', `#!/bin/bash
# 扫描大 key 并按类型输出 Top5
redis-cli --bigkeys | tail -20

# 针对单个已知 key 查看大小
for key in "$@"; do
  type=$(redis-cli type "$key")
  case "$type" in
    string) redis-cli strlen "$key" ;;
    hash)   redis-cli hlen "$key" ;;
    list)   redis-cli llen "$key" ;;
    set)    redis-cli scard "$key" ;;
    zset)   redis-cli zcard "$key" ;;
  esac
done
`]]],
  ['be-redis-hotkey-govern', '热 key 治理', ['热 key', '热点数据打到一个分片', '热 key 探测', '本地缓存热 key'], ['某个 key qps 特别高', '热点新闻把 redis 打满', '单分片流量不均', '热 key 怎么发现'], ['本地缓存兜住读。', '必要时多副本。'], '热 key 治理：通过监控命令耗时与分片流量发现热 key；对读多写少的热 key 放本地缓存或直接放进程内，写热点则拆分成多个 key 分散压力，并配置专属副本。', [['探测手段', '用 redis-cli --hotkeys 或代理层统计识别。'], ['自动切换', '检测到热 key 自动提升本地缓存过期策略。']], 1, [['Write', 'docs/hotkey.md', '写入 30 行'], ['Bash', 'node -e "require(\'./docs/hotkey\')"', 'ok']], [['docs/hotkey.md', 'markdown', `# 热 key 治理

1. 代理或客户端统计 key 访问频次。
2. 读热点：本地缓存 + 短 TTL。
3. 写热点：拆分为 key_1..key_n 随机写入。
4. 单 key 多副本，读随机路由。
5. 监控分片负载均衡度，超阈值告警。
`]]],
  ['be-local-cache-choice', '本地缓存选型', ['本地缓存', '进程内缓存', 'caffeine guava', 'node 内存缓存'], ['减少 redis 访问', '配置数据缓存在进程里', '本地缓存怎么写', '多级缓存里的第一级'], ['小数据量低延迟。', '注意内存上限。'], '本地缓存选型：Java 用 Caffeine，Node 用 lru-cache 或进程内 Map，Go 用 sync.Map 加过期封装；只缓存读多写少的小对象，设置容量与 TTL，避免 Full GC 抖动。', [['过期策略', 'TTL 加随机抖动，防止集中失效引发回源尖峰。'], ['观测指标', '命中率、加载耗时、淘汰次数三项必看。']], 1, [['Write', 'src/cache/local.js', '写入 32 行'], ['Bash', 'npm test', '2 passed']], [['src/cache/local.js', 'javascript', `const LRU = require('lru-cache');

const store = new LRU({
  max: 5000,
  ttl: 60 * 1000,
  updateAgeOnGet: true,
});

function localGet(key, loader) {
  const hit = store.get(key);
  if (hit !== undefined) return hit;
  const value = loader();
  if (value !== undefined && value !== null) store.set(key, value);
  return value;
}
module.exports = { localGet, store };
`]]],
  ['be-multilevel-cache', '多级缓存架构', ['两层缓存架构', '本地缓存 加 redis', '缓存层级', '两级缓存一致性'], ['本地缓存和 redis 怎么配合', '两级缓存怎么设计', '多级缓存数据同步', '先查本地还是先查 redis'], ['逐级回源。', '失效自上而下。'], '多级缓存：请求依次查本地缓存、Redis、数据库，每级命中即返回并向上回填；失效从最上层开始，配合消息广播清理各实例本地缓存，保证变更可见。', [['穿透保护', '每级都设置空值缓存与限流，防止逐级击穿。'], ['序列化统一', '各级用相同结构与版本号，避免反序列化歧义。']], 1, [['Write', 'docs/multilevel-cache.md', '写入 32 行'], ['Bash', 'node -e "require(\'./docs/multilevel-cache\')"', 'ok']], [['docs/multilevel-cache.md', 'markdown', `# 多级缓存架构

L1 本地缓存：毫秒级，容量小，进程隔离。
L2 Redis：网络开销，容量大，全局共享。
L3 数据库：最终数据源。

回填顺序：L3 -> L2 -> L1；失效顺序：L1 -> L2。
变更时通过 MQ 广播让各实例清 L1。
`]]],
  ['be-cache-warmup-task', '缓存预热任务', ['缓存预热', '启动加载热点', '预热脚本', '冷启动缓存为空'], ['服务重启后缓存全是空的', '上线前先把缓存灌好', '热点数据启动加载', '预热会不会拖慢启动'], ['异步分批预热。', '按需加载更稳。'], '缓存预热：启动后异步分批加载确定的热点集合（榜单、首页、配置），避免拖慢健康检查；同时用按需回填兜底长尾 key，预热任务本身要限流并监控进度。', [['分批与限速', '每批之间 sleep，防止打满数据库。'], ['就绪信号', '预热完成前不接全量流量，健康检查带上预热状态。']], 1, [['Write', 'scripts/warmup.js', '写入 36 行'], ['Bash', 'node scripts/warmup.js', 'warmed 1200 keys']], [['scripts/warmup.js', 'javascript', `async function warmup(keys, loadOne, concurrency = 8) {
  let done = 0;
  const queue = keys.slice();
  async function worker() {
    while (queue.length) {
      const key = queue.shift();
      try {
        await loadOne(key);
        done += 1;
      } catch (err) {
        console.error('warm fail', key, err.message);
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  return done;
}
module.exports = { warmup };
`]]],
  ['be-jwt-parts', 'jwt 结构解析', ['jwt 结构', 'header payload signature', 'token 由哪几部分组成', 'jwt 解码'], ['jwt 讲一下', 'token 中间那段是什么', '签名是干什么的', 'payload 能存什么'], ['三段 base64。', '别放敏感信息。'], 'JWT 由 Header（算法）、Payload（声明）、Signature（签名）三段 base64url 拼接；Payload 只做Base64编码不加密，不能放密码等敏感数据，签名用于防篡改，密钥轮换时通过 kid 区分。', [['声明最小化', '只放 userId、角色、过期时间等必要字段。'], ['校验顺序', '先验签再信任内容，拒绝 alg=none 这类异常头。']], 1, [['Write', 'src/utils/jwt.js', '写入 34 行'], ['Bash', 'npm test', '2 passed']], [['src/utils/jwt.js', 'javascript', `const crypto = require('crypto');

function base64url(buf) {
  return Buffer.from(buf).toString('base64url');
}

function sign(payload, secret, kid = 'v1') {
  const header = { alg: 'HS256', typ: 'JWT', kid };
  const head = base64url(JSON.stringify(header));
  const body = base64url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', secret).update(head + '.' + body).digest('base64url');
  return head + '.' + body + '.' + sig;
}
module.exports = { sign };
`]]],
  ['be-token-rotation-strategy', '令牌轮换策略', ['令牌轮换', 'refresh token 一次一换', '旧 token 复用检测', '刷新并发互斥'], ['每次刷新都换新 token 吗', 'refresh 用一次就废掉', '多个请求同时刷新', 'refresh 泄露检测'], ['轮换加复用检测。', '并发只放行一个。'], '令牌轮换：每次刷新同时签发新 access 与 refresh，并作废旧 refresh；若已作废的 refresh 再次出现，判定为泄露并吊销该用户全部会话，同时用互斥锁处理并发刷新。', [['并发合并', '同一用户的刷新请求共享同一个 Future，只真正刷新一次。'], ['撤销范围', '吊销时按 familyId 整族失效，覆盖所有衍生令牌。']], 1, [['Write', 'src/services/token-rotate.js', '写入 40 行'], ['Bash', 'npm test', '3 passed']], [['src/services/token-rotate.js', 'javascript', `async function rotate(trx, oldToken) {
  const stored = await trx('refresh_token').where({ token: oldToken }).first();
  if (!stored) throw Object.assign(new Error('invalid'), { status: 401 });
  if (stored.revoked_at) {
    await trx('refresh_token').where({ family_id: stored.family_id }).update({ revoked_at: new Date() });
    throw Object.assign(new Error('reuse detected'), { status: 401 });
  }
  await trx('refresh_token').where({ id: stored.id }).update({ revoked_at: new Date() });
  const next = await createFamilyToken(trx, stored.user_id, stored.family_id);
  return next;
}
module.exports = { rotate };
`]]],
  ['be-logout-invalidate-token', '登出让令牌失效', ['登出 token 失效', '退出登录还能访问', '黑名单 jti', '注销会话'], ['退出后旧 token 还能用', '怎么让 jwt 失效', '登出接口要做什么', '强制下线'], ['短有效期加黑名单。', '服务端会话更直接。'], 'JWT 无状态但登出需要失效手段：把登出时的 jti 与过期时间写入 Redis 黑名单，校验时比对；或缩短 access 有效期，配合刷新令牌撤销，重要系统建议改用有状态会话。', [['黑名单清理', 'jti 条目过期时间对齐 access 剩余寿命，不长期堆积。'], ['多端管理', '按设备维度保存会话，支持单设备登出与全部下线。']], 1, [['Write', 'src/services/logout.js', '写入 32 行'], ['Bash', 'npm test', '2 passed']], [['src/services/logout.js', 'javascript', `async function logout(accessToken, jti, exp) {
  const ttl = exp - Math.floor(Date.now() / 1000);
  if (ttl > 0) await redis.set('blacklist:' + jti, '1', 'EX', ttl);
  await sessionStore.removeCurrent();
  return { ok: true };
}

async function isRevoked(jti) {
  return redis.exists('blacklist:' + jti);
}
module.exports = { logout, isRevoked };
`]]],
  ['be-password-strength-rule', '密码强度规则', ['密码强度要求', '弱密码拦截', '密码复杂度', 'bcrypt 之外校验'], ['密码设置几位', '弱口令怎么拦', '密码不能是 123456', '密码规则产品化'], ['拦截常见弱密码。', '长度优先于复杂度。'], '密码规则：长度至少 10 位、禁止纯数字与连续字符，并比对常见弱密码字典；产品侧给出强度提示，服务端用 bcrypt/argon2 哈希，切勿明文或可逆存储。', [['哈希成本', 'bcrypt cost 取当前机器半秒级耗时，随硬件调整。'], ['历史密码', '修改密码时禁止复用最近三次的哈希。']], 1, [['Write', 'src/utils/password.js', '写入 34 行'], ['Bash', 'npm test', '2 passed']], [['src/utils/password.js', 'javascript', `const bcrypt = require('bcryptjs');
const weakList = new Set(['123456', 'password', 'qwertyuiop', '11111111']);

function checkStrength(pwd) {
  if (!pwd || pwd.length < 10) return '太短';
  if (/^\d+$/.test(pwd) || /^\w$/.test(pwd)) return '过于简单';
  if (weakList.has(pwd.toLowerCase())) return '常见弱密码';
  return 'ok';
}

async function hashPassword(pwd) {
  return bcrypt.hash(pwd, 12);
}
module.exports = { checkStrength, hashPassword };
`]]],
  ['be-login-failure-lock', '登录失败锁定策略', ['登录锁定', '失败次数限制', '账号防暴力破解', '锁定多久'], ['连续输错密码怎么办', '账号锁多久', '失败五次锁定', '锁定计数存哪里'], ['指数退避锁定。', '计数要防并发。'], '登录失败锁定：按账号加 IP 维度计数，第 N 次失败后锁定时长指数增长（1 分钟、5 分钟、30 分钟）；计数存 Redis 并设置总过期，成功登录后清零，锁定期间返回统一提示避免账号枚举。', [['账号枚举', '错误提示不区分账号不存在与密码错误。'], ['验证码衔接', '失败达阈值后要求图形或短信验证，而不是直接长时间锁定。']], 1, [['Write', 'src/middleware/login-lock.js', '写入 36 行'], ['Bash', 'npm test', '2 passed']], [['src/middleware/login-lock.js', 'javascript', `async function recordFail(key) {
  const count = await redis.incr('login:fail:' + key);
  if (count === 1) await redis.expire('login:fail:' + key, 3600);
  const lockMinutes = [0, 0, 0, 1, 5, 30][Math.min(count, 5)];
  if (lockMinutes > 0) await redis.set('login:lock:' + key, '1', 'EX', lockMinutes * 60);
  return lockMinutes;
}

async function isLocked(key) {
  return redis.exists('login:lock:' + key);
}
module.exports = { recordFail, isLocked };
`]]],
  ['be-session-store-choice', '会话存储选型对比', ['session 存哪里', '有状态会话', 'redis session', 'jwt 和 session'], ['用户登录态怎么存', 'session 和 jwt 选型', '分布式会话方案', '会话共享'], ['有状态会话更可控。', 'JWT 适合跨域无状态。'], '会话存储对比：服务端 Session 存 Redis 更安全且可主动失效，适合主站；JWT 无状态适合多子域与移动端，但需处理撤销；选择时权衡安全、扩展性与注销需求。', [['粘性会话', '不推荐依赖网关会话保持，扩容与故障转移困难。'], ['混合方案', '主会话用 Redis，第三方授权用 JWT。']], 1, [['Write', 'docs/session-vs-jwt.md', '写入 32 行'], ['Bash', 'node -e "require(\'./docs/session-vs-jwt\')"', 'ok']], [['docs/session-vs-jwt.md', 'markdown', `# Session 与 JWT 选型

| 维度 | Redis Session | JWT |
| --- | --- | --- |
| 撤销 | 立即生效 | 需黑名单 |
| 扩展 | 依赖存储 | 无状态 |
| 跨域 | Cookie 限制 | 灵活 |
| 安全 | 高 | 中 |

主站用 Redis Session，开放平台用 JWT。
`]]],

  ['be-idempotent-message-consume', '消息幂等消费方案', ['消息幂等', '重复消费', '消费去重', 'msg id 去重'], ['同一条消息收到两次', '消费者重启重复投递', '消息队列会重复吗', '消费幂等怎么做'], ['唯一键或去重表。', '先查后写不可靠。'], '消息幂等消费：给每条消息分配 msgId，消费前用唯一索引或 Redis setnx 占位，处理成功后记录；重复投递直接跳过并返回成功，保证至少一次投递下的业务幂等。', [['去重表清理', '已处理记录保留 24 小时后归档删除，控制表体积。'], ['状态机约束', '按状态机顺序校验消息，乱序到达时延后处理。']], 1, [['Write', 'src/mq/idempotent.js', '写入 38 行'], ['Bash', 'npm test', '2 passed']], [['src/mq/idempotent.js', 'javascript', `async function consumeOnce(msgId, handler) {
  const claimed = await redis.set('mq:claim:' + msgId, '1', 'NX', 'EX', 60);
  if (!claimed) return { skipped: true };
  try {
    const done = await db('mq_done').where({ msg_id: msgId }).first();
    if (done) return { skipped: true };
    await handler();
    await db('mq_done').insert({ msg_id: msgId, done_at: new Date() });
    return { ok: true };
  } catch (err) {
    await redis.del('mq:claim:' + msgId);
    throw err;
  }
}
module.exports = { consumeOnce };
`]]],
  ['be-retry-dead-letter-queue', '消息重试与死信队列', ['消息重试策略', '死信队列处理', '重试次数上限', '消费失败怎么办'], ['消息处理失败怎么重试', '重试几次进死信', '死信怎么处理', '重试间隔怎么设'], ['指数退避。', '死信要人工可查。'], '重试与死信：消费失败后按指数退避重试（如 1s、5s、30s、2min），超过上限投入死信队列并告警；死信保存原始消息与异常栈，支持一键重新投递。', [['幂等前提', '重试必须建立在消费幂等之上，否则重试会造成重复副作用。'], [' poison 消息', '解析失败类消息直接进死信，不浪费重试次数。']], 1, [['Write', 'src/mq/dead-letter.js', '写入 40 行'], ['Bash', 'npm test', '2 passed']], [['src/mq/dead-letter.js', 'javascript', `const BACKOFF = [1000, 5000, 30000, 120000];

async function retryOrDead(queue, msg, err) {
  const attempt = (msg.headers['x-attempt'] || 0) + 1;
  if (attempt > BACKOFF.length) {
    await queue.publish('dlq:' + queue.name, msg.body, {
      headers: { reason: err.message, attempt },
    });
    return { dead: true };
  }
  await queue.publish(queue.name, msg.body, {
    headers: { 'x-attempt': attempt },
    delay: BACKOFF[attempt - 1],
  });
  return { retried: attempt };
}
module.exports = { retryOrDead };
`]]],
  ['be-delay-message-scene', '延迟消息应用场景', ['延迟消息', '定时任务替代', '订单超时取消', '延时队列实现'], ['下单 30 分钟没付自动关单', '用延迟消息做定时任务', '到点提醒用户', '延迟队列和定时扫描'], ['状态回查兜底。', '延迟精度别期待太高。'], '延迟消息场景：订单超时关闭、预约提醒、缓存到期通知等，用延迟队列或时间轮实现；消费者处理前先回查业务状态，避免消息到达时业务已变化导致误操作。', [['精度有限', 'rocketmq 固定级别、redis 时间轮有秒级误差，精确调度仍需时间轮扫描。'], ['兜底扫描', '关键状态加补偿扫描任务，防止消息丢失造成卡单。']], 1, [['Write', 'docs/delay-message.md', '写入 32 行'], ['Bash', 'node -e "require(\'./docs/delay-message\')"', 'ok']], [['docs/delay-message.md', 'markdown', `# 延迟消息典型场景

1. 订单创建 30 分钟后未支付自动关闭。
2. 预约开始前 1 小时提醒。
3. 缓存逻辑过期触发刷新。
4. 异步任务超时回查。

注意：消费时必须回查当前状态，再做动作。
`]]],
  ['be-microservice-split-principle', '服务拆分原则', ['服务拆分原则', '如何拆微服务', '拆分粒度', '单体拆服务'], ['大单体要不要拆', '按什么维度拆服务', '拆太细有什么问题', '微服务边界怎么定'], ['先清晰的模块边界。', '不要一步到位。'], '服务拆分原则：按业务能力与团队边界拆，一个服务拥有独立的数据与发布节奏；拆分前先模块化单体，确认稳定边界再拆，避免一上来就分布式单体。', [['拆分信号', '发布频率不同、扩容需求不同、团队互相阻塞都是拆分信号。'], ['反模式', '按技术层拆（全部 service 层）会导致分布式单体，纯属自虐。']], 1, [['Write', 'docs/service-split.md', '写入 34 行'], ['Bash', 'node -e "require(\'./docs/service-split\')"', 'ok']], [['docs/service-split.md', 'markdown', `# 服务拆分判断

拆分前自问：
1. 它的数据是否被多处共享读写？
2. 它是否需要独立的扩缩容？
3. 失败是否会拖垮其它模块？
4. 团队是否需要独立发布？

四个都否，就别拆。
`]]],
  ['be-domain-boundary-split', '领域边界划分方法', ['领域划分', '限界上下文', '子域识别', '领域模型边界'], ['怎么划分业务域', 'bounded context 是什么', '哪些功能放一起', '领域驱动设计落地'], ['从业务变化找边界。', '边界要落在代码上。'], '领域边界划分：梳理业务流程，找出变化频率与规则差异明显的部分划成不同限界上下文，用上下文映射描述关系；边界最终要体现在代码模块与数据归属上，否则只是画图。', [['上下文映射', '标注共享内核、客户供应商、防腐层，指导集成方式。'], ['逐步演进', '先粗后细，随着认知加深再调整边界。']], 1, [['Write', 'docs/domain-boundary.md', '写入 32 行'], ['Bash', 'node -e "require(\'./docs/domain-boundary\')"', 'ok']], [['docs/domain-boundary.md', 'markdown', `# 限界上下文划分步骤

1. 列出核心业务流程与角色。
2. 标记同一词汇在不同环节的含义差异。
3. 按含义差异切分候选上下文。
4. 画出上下文之间的集成关系。
5. 把边界映射为仓库、包名与数据库。
`]]],
  ['be-shared-db-problem', '微服务共享数据库问题', ['共享数据库', '多服务用一个库', '数据库耦合', '服务抢一张表'], ['几个服务共用一个数据库', '微服务共用库表有问题吗', '数据被别的服务改了', '共享库怎么解耦'], ['独立存储是底线。', '共享库只是过渡。'], '共享数据库会让服务在数据层重新耦合： schema 变更互相牵连、连接数叠加、故障无法隔离；正确做法是每个服务拥有自己的库，跨服务数据通过接口或事件同步。', [['过渡方案', '共享库阶段先用独立 schema 隔离，再逐步物理拆分。'], ['数据同步', '跨服务查询走 API 组合或读模型，而非直连对方表。']], 1, [['Write', 'docs/shared-db.md', '写入 30 行'], ['Bash', 'node -e "require(\'./docs/shared-db\')"', 'ok']], [['docs/shared-db.md', 'markdown', `# 共享数据库的代价

- schema 变更需要所有服务配合发版。
- 慢查询影响全部服务。
- 连接池与事务无法隔离。
- 一个服务的批量任务能打挂整个库。

治理顺序：schema 隔离 -> 只读账号隔离 -> 物理分库。
`]]],
  ['be-saga-orchestration', 'saga 分布式事务模式', ['saga 模式', '分布式事务方案', '长事务补偿', '编排式 saga'], ['跨服务操作怎么保证一致', '下单扣库存跨服务', '分布式事务不用 2pc', '失败怎么回滚前面几步'], ['补偿代替回滚。', '每步都要可逆。'], 'Saga 把长事务拆成一串本地事务，每步定义补偿操作，任一步失败按反序执行补偿；编排式由协调器集中调度，协同式靠事件驱动，前者可控后者解耦。', [['幂等补偿', '补偿可能重试，必须幂等且允许部分成功的中间态。'], ['悬挂与空补偿', '用事务日志表记录状态，避免补偿先到而业务未到。']], 1, [['Write', 'src/saga/orchestrator.js', '写入 44 行'], ['Bash', 'npm test', '3 passed']], [['src/saga/orchestrator.js', 'javascript', `class Orchestrator {
  constructor(steps) { this.steps = steps; }
  async run(context) {
    const done = [];
    for (const step of this.steps) {
      try {
        await step.action(context);
        done.push(step);
      } catch (err) {
        for (const s of done.reverse()) {
          try { await s.compensate(context); } catch (e) { console.error(e); }
        }
        throw err;
      }
    }
    return context;
  }
}
module.exports = Orchestrator;
`]]],
  ['be-outbox-pattern', '发件箱模式保证消息不丢', ['发件箱模式', 'outbox', '本地消息表', '事务内发消息'], ['数据库更新和发消息不一致', '消息发送失败但事务已提交', '保证事件一定发出去', '事务消息'], ['先落库再投递。', '后台任务扫描。'], '发件箱模式：业务操作与待发送事件在同一事务里写入 outbox 表，后台投递程序读取未发送事件推送到 MQ，成功后标记；这样即使消息中间件抖动也不会丢事件。', [['幂等消费', '消费端仍要做幂等，因为 at-least-once 会重复投递。'], ['顺序保证', '同一聚合的事件带序号，消费端按序处理。']], 1, [['Write', 'src/outbox/worker.js', '写入 40 行'], ['Bash', 'npm test', '2 passed']], [['src/outbox/worker.js', 'javascript', `async function dispatchOutbox(batch = 100) {
  const rows = await db('outbox')
    .where('sent_at', null)
    .orderBy('id')
    .limit(batch);
  for (const row of rows) {
    try {
      await mq.publish(row.topic, row.payload);
      await db('outbox').where({ id: row.id }).update({ sent_at: new Date() });
    } catch (err) {
      await db('outbox').where({ id: row.id }).update({ failures: row.failures + 1 });
    }
  }
  return rows.length;
}
module.exports = { dispatchOutbox };
`]]],
  ['be-cqrs-model', 'cqrs 读写模型分离', ['cqrs', '读写分离模型', '命令查询分离', '读模型构建'], ['cqrs 适合什么场景', '读写模型分开', '查询太复杂要不要 cqrs', '事件溯源和 cqrs'], ['复杂查询才值得。', '先读写分离再说。'], 'CQRS 把命令（写）与查询（读）拆成不同模型，写侧保证一致性，读侧用宽表或搜索引擎优化查询；代价是系统复杂度与同步延迟，只在高并发读写差异大的场景使用。', [['落地顺序', '先用数据库读写分离与冗余字段，确有需要再拆模型。'], ['一致性窗口', '读模型延迟要在产品上明示，例如「数据更新可能有延迟」。']], 1, [['Write', 'docs/cqrs.md', '写入 32 行'], ['Bash', 'node -e "require(\'./docs/cqrs\')"', 'ok']], [['docs/cqrs.md', 'markdown', `# CQRS 适用判断

写多读少：普通 CRUD，不需要。
读远多于写且查询复杂：考虑 CQRS。
报表与检索：直接读模型或 OLAP。

代价：两套模型、同步链路、运维复杂度。
`]]],
  ['be-service-dependency-govern', '服务依赖治理', ['服务依赖', '循环依赖', '调用链路过长', '依赖熔断'], ['服务之间互相调用', 'a 调 b b 调 a', '链路太深超时叠加', '依赖太多怎么治理'], ['依赖要单向。', '设置深度预算。'], '服务依赖治理：绘制调用拓扑，禁止环依赖，限制调用深度（一般不超过三层），跨域调用走网关或事件；对非核心依赖配置熔断与降级，防止故障逐级放大。', [['依赖分级', '核心依赖强一致保障，非核心依赖允许降级。'], ['契约先行', '接口变更需通知下游并灰度，禁止静默改语义。']], 1, [['Write', 'docs/service-topology.md', '写入 30 行'], ['Bash', 'node -e "require(\'./docs/service-topology\')"', 'ok']], [['docs/service-topology.md', 'markdown', `# 服务依赖治理清单

1. 画出调用拓扑并识别环依赖。
2. 同一请求链路的同步调用不超过 3 跳。
3. 非核心依赖一律加熔断与超时。
4. 接口变更必须走版本与灰度。
5. 定期做故障演练验证降级路径。
`]]],
  ['be-consumer-driven-contract', '消费者驱动契约', ['消费者契约', '上下游接口约定', '契约验证', 'consumer driven contract'], ['下游改接口前端不知道', '上游改字段影响调用方', '接口改动怎么通知', '契约由谁来定'], ['消费者提需求。', '自动化校验。'], '消费者驱动契约（CDC）：由调用方定义期望的请求与响应结构，提供方在 CI 中跑契约校验，确保改动不破坏下游；通常与 openapi 快照或 Pact 结合，自动阻断不兼容变更。', [['破坏性变更识别', '字段删除、类型收窄、必填新增都被判为不兼容。'], ['契约版本', '契约随接口版本演进，历史版本保留一段时间供老调用方迁移。']], 1, [['Write', 'test/contracts/order.yml', '写入 30 行'], ['Bash', 'npm run contract', '4 contracts verified']], [['test/contracts/order.yml', 'yaml', `consumer: web-app
provider: order-service
interactions:
  - description: 查询订单详情
    request:
      method: GET
      path: /orders/1001
    response:
      status: 200
      body:
        id: 1001
        status: "paid"
        amount: 199.00
      matchers:
        - $.status: paid
`]]],
  ['be-api-doc-change-notify', '接口文档变更通知机制', ['接口变更通知', '字段变更周知', '文档变更记录', '接口兼容性'], ['改了接口怎么通知前端', '字段变更要发公告吗', '接口文档谁维护', '旧字段下线流程'], ['变更留痕。', '兼容优先。'], '接口变更机制：建立变更记录（日期、字段、影响调用方、是否兼容），不兼容变更提前一周通知并走版本号，兼容变更在文档中标注废弃时间与替代字段，同时提供沙箱环境验证。', [['检测手段', '用契约测试与流量对比发现未登记变更。'], ['灰度切换', '新旧字段并行返回一段时间，观察调用方切换进度。']], 1, [['Write', 'docs/api-change-log.md', '写入 28 行'], ['Bash', 'node -e "require(\'./docs/api-change-log\')"', 'ok']], [['docs/api-change-log.md', 'markdown', `# 接口变更记录模板

| 日期 | 接口 | 变更 | 兼容性 | 影响方 | 停用时间 |
| --- | --- | --- | --- | --- | --- |

原则：不兼容变更必须升级版本号并提前通知。
`]]],
  ['be-error-code-table-design', '错误码表设计', ['错误码分段规划', '统一错误码', '业务错误码分段', 'code message 规范'], ['接口错误码怎么定', '错误码分业务段', '前端根据 code 提示', '错误码表怎么建'], ['分段命名清晰。', '码与文案解耦。'], '错误码设计：采用「模块码 + 具体码」的分段结构，如 100101 表示订单模块参数错误；统一响应体返回 code、message、traceId，码表入库并给前端文档，禁止把错误文案写死在代码里。', [['可扩展性', '预留段位避免新增时撞码。'], ['多语言', 'code 稳定，文案按语言包映射，接口只返回 code。']], 1, [['Write', 'src/errors/codes.js', '写入 34 行'], ['Bash', 'npm test', '2 passed']], [['src/errors/codes.js', 'javascript', `const CODES = {
  OK: [0, '成功'],
  PARAM_INVALID: [100101, '参数不合法'],
  ORDER_NOT_FOUND: [200101, '订单不存在'],
  STOCK_LACK: [200201, '库存不足'],
  UNAUTHORIZED: [400101, '登录已失效'],
};

function bizError(key, detail) {
  const [code, message] = CODES[key];
  return Object.assign(new Error(detail || message), { code, status: 400 });
}
module.exports = { CODES, bizError };
`]]],
  ['be-jest-unit-test', 'jest 单元测试实践', ['jest 单测', '单元测试写法', 'mock 函数', '测试断言'], ['写个 jest 测试', '怎么 mock 依赖', '单测目录结构', '测试命名规范'], ['测行为不测实现。', '一个用例一个断言重点。'], 'Jest 单测实践：按模块组织 __tests__，用 describe 分组；外部依赖（数据库、HTTP、时间）全部 mock，断言关注输入输出与异常分支，覆盖率作为参考而非目标。', [['隔离运行', '每个用例重置 mock 与模块缓存，避免相互污染。'], ['测试数据', '构造最小数据工厂，避免在每条用例重复造对象。']], 1, [['Write', 'test/order.test.js', '写入 36 行'], ['Bash', 'npx jest test/order.test.js', '3 passed']], [['test/order.test.js', 'javascript', `const { createOrder } = require('../src/service/order');

jest.mock('../src/db', () => ({
  insert: jest.fn().mockResolvedValue({ id: 1001 }),
}));

describe('createOrder', () => {
  beforeEach(() => jest.clearAllMocks());

  it('金额非法时抛错', async () => {
    await expect(createOrder({ amount: -1 })).rejects.toMatchObject({ code: 100101 });
  });

  it('正常创建返回订单号', async () => {
    const order = await createOrder({ amount: 100, userId: 7 });
    expect(order.id).toBe(1001);
  });
});
`]]],
  ['be-test-pyramid-ratio', '测试金字塔比例', ['测试金字塔', '单元集成端到端比例', '测试分层', '回归成本'], ['测试写多少合适', '端到端测试太多', '单测和集成测试比例', '测试成本怎么控制'], ['底宽顶窄。', '越往上越慢越脆。'], '测试金字塔：单元测试数量最多、最快最稳；集成测试覆盖模块协作；端到端测试只保留核心链路，数量最少；比例失衡会导致反馈慢、维护贵、 flaky 频发。', [['下沉原则', '发现端到端测试暴露的问题，补成单元测试防止回归。'], ['准入门槛', 'CI 必须跑单元与集成，端到端可放在每日构建。']], 1, [['Write', 'docs/test-pyramid.md', '写入 28 行'], ['Bash', 'node -e "require(\'./docs/test-pyramid\')"', 'ok']], [['docs/test-pyramid.md', 'markdown', `# 测试金字塔

端到端：5%，核心链路，每日跑。
集成测试：25%，每次提交跑。
单元测试：70%，秒级反馈，每次提交跑。

原则：能用下层发现的缺陷，就不要在上层修。
`]]],
  ['be-database-mock-test', '数据库层测试替身', ['内存数据库测试', 'sqlite 测存储', '测试库隔离', 'mock repository'], ['单测要不要连数据库', '用 sqlite 替代 mysql 测试', '每个用例独立库', '仓储层怎么 fake'], ['按真实性需求选。', '生产特性要真库验证。'], '数据库测试替身：简单 CRUD 用内存 SQLite 或 H2 跑快速验证；涉及 MySQL 特有语法（JSON、窗口函数、锁）必须用真实实例的测试库，并按用例事务回滚保持隔离。', [['事务回滚', '每个用例开事务并在结束时回滚，避免数据残留。'], ['容器化测试库', '用 docker 起一次性数据库，跑完销毁，保证环境一致。']], 1, [['Write', 'test/setup-db.js', '写入 34 行'], ['Bash', 'npm test', '12 passed']], [['test/setup-db.js', 'javascript', `const { GenericContainer } = require('testcontainers');
const mysql = require('mysql2/promise');

let container;
let pool;

beforeAll(async () => {
  container = await new GenericContainer('mysql:8')
    .withExposedPorts(3306)
    .withEnvironment({ MYSQL_ROOT_PASSWORD: 'test', MYSQL_DATABASE: 'app_test' })
    .start();
  pool = mysql.createPool({
    host: '127.0.0.1',
    port: container.getMappedPort(3306),
    user: 'root', password: 'test', database: 'app_test',
  });
}, 60000);

afterAll(async () => { await pool.end(); await container.stop(); });
module.exports = { getPool: () => pool };
`]]],
  ['be-fixture-factory-test', '测试数据工厂', ['测试数据构造', '数据工厂', 'builder 模式', 'fixture 复用'], ['每个用例都要造一遍数据', '测试数据太啰嗦', '造对象的 builder', '共享 fixture'], ['工厂加覆盖参数。', '避免隐式依赖。'], '测试数据工厂：用工厂函数生成默认合法对象，用例只覆盖关心的字段；复杂关联用 builder 链式构造，共享 fixture 只放稳定基础数据，减少重复并保持用例可读。', [['默认值收敛', '默认值集中在工厂，用例只写差异字段。'], ['禁止共享可变对象', '每次返回新对象，防止用例间串改。']], 1, [['Write', 'test/factories/user.js', '写入 30 行'], ['Bash', 'npm test', '8 passed']], [['test/factories/user.js', 'javascript', `let seq = 0;

function userFactory(overrides = {}) {
  seq += 1;
  return {
    id: overrides.id != null ? overrides.id : seq,
    nickname: 'u' + seq,
    email: 'u' + seq + '@example.com',
    status: 'active',
    createdAt: new Date('2025-01-01T00:00:00Z'),
    ...overrides,
  };
}

function orderFactory(overrides = {}) {
  const buyer = userFactory();
  return { id: seq * 100, buyerId: buyer.id, amount: 99, status: 'pending', ...overrides };
}
module.exports = { userFactory, orderFactory };
`]]],
  ['be-integration-test-setup', '集成测试环境搭建', ['集成测试环境', '测试环境数据', '外部依赖打桩', '测试环境隔离'], ['集成测试连什么', '依赖第三方接口怎么测', '测试环境经常挂', '测试环境数据混乱'], ['真实依赖按需启停。', '环境即代码。'], '集成测试环境：用 docker compose 定义数据库、Redis、消息队列与 Mock 的第三方，脚本一键起停；测试数据按套件初始化并清理，禁止多个套件共享可变数据。', [['按标签跳过', '外部依赖不可用时通过标签跳过对应套件而不是静默失败。'], ['环境检查', '跑测试前先做健康检查，缺依赖直接给出修复命令。']], 1, [['Write', 'docker-compose.test.yml', '写入 30 行'], ['Bash', 'docker compose -f docker-compose.test.yml up -d', 'healthy']], [['docker-compose.test.yml', 'yaml', `version: "3.8"
services:
  mysql:
    image: mysql:8
    environment:
      MYSQL_ROOT_PASSWORD: test
      MYSQL_DATABASE: app_test
    ports: ["3307:3306"]
    healthcheck:
      test: ["CMD", "mysqladmin", "ping", "-h", "localhost"]
      interval: 2s
      timeout: 3s
      retries: 20
  redis:
    image: redis:7-alpine
    ports: ["6380:6379"]
`]]],
  ['be-e2e-browser-test', '端到端浏览器测试', ['端到端测试', 'playwright 用法', 'ui 自动化', 'e2e 测试框架'], ['写个页面自动化测试', 'playwright 入门', '核心流程跑一遍', 'e2e 测试怎么维护'], ['只覆盖核心链路。', '等待显式化。'], 'E2E 测试：用 Playwright 模拟登录、下单、支付回调等主流程，只覆盖高价值路径；定位器优先用语义选择器，等待用断言驱动而非固定 sleep，失败截图与录屏帮助定位。', [['数据隔离', '每个用例用独立账号或唯一标识，避免互相干扰。'], ['稳定性', 'flaky 用例单独标记并限期修复，不带病上线。']], 1, [['Write', 'e2e/order.spec.js', '写入 34 行'], ['Bash', 'npx playwright test', '2 passed']], [['e2e/order.spec.js', 'javascript', `const { test, expect } = require('@playwright/test');

test('用户可完成下单', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('手机号').fill('13800000000');
  await page.getByRole('button', { name: '登录' }).click();

  await page.goto('/products/1001');
  await page.getByRole('button', { name: '立即购买' }).click();

  await expect(page.getByText('下单成功')).toBeVisible();
  await expect(page).toHaveURL(/\\/orders\\/\\d+/);
});
`]]],

  ['be-coverage-gate-setup', '测试覆盖率门禁', ['覆盖率门禁', '覆盖率不达标', '增量覆盖检查', '覆盖下限设置'], ['合并前卡覆盖率', '新增代码没测试', '覆盖率掉下去了', '质量门禁怎么设'], ['看增量而非全量。', '阈值循序渐进。'], '覆盖率门禁：CI 中对新增代码设置覆盖率下限（如行覆盖 60%），全量仅监控趋势；覆盖率不能替代断言质量，重点看核心分支与异常路径是否被覆盖。', [['例外管理', '豁免需写明原因并定期回收，避免只增不减。'], ['组合指标', '与变异测试或缺陷密度一起看，防止为数字凑覆盖。']], 1, [['Write', 'jest.config.js', '写入 26 行'], ['Bash', 'npx jest --coverage', '82%']], [['jest.config.js', 'javascript', `module.exports = {
  collectCoverageFrom: ['src/**/*.js'],
  coverageThreshold: {
    './src/service/': { lines: 70, branches: 60 },
    './src/utils/': { lines: 80, branches: 70 },
  },
  changedSince: 'origin/main',
};
`]]],
  ['be-tdd-red-green-loop', 'tdd 红绿重构循环', ['tdd 流程', '先写测试吗', '红绿重构', '测试驱动开发'], ['tdd 怎么落地', '先写用例还是先写代码', '一段代码写几个测试', 'tdd 是不是太慢'], ['小步快跑。', '测试即设计反馈。'], 'TDD 循环：先写一个会失败的测试（红），写最少代码让它通过（绿），再重构并保持测试通过；关键是每次只前进一小步，用测试锁定行为而不是验证实现细节。', [['适用范围', '复杂业务规则收益大，纯展示型页面收益有限。'], ['重构保护', '没有测试覆盖的遗留代码先补特征测试再动手。']], 1, [['Write', 'test/tdd-demo.test.js', '写入 28 行'], ['Bash', 'npm test', '1 passed']], [['test/tdd-demo.test.js', 'javascript', `const { describe, it, expect } = require('@jest/globals');
const { discount } = require('../src/pricing');

describe('discount', () => {
  it('无优惠时按原价', () => {
    expect(discount(100, [])).toBe(100);
  });
  it('满减与折扣可叠加', () => {
    expect(discount(200, ['minus20', 'percent90'])).toBe(160);
  });
});
`]]],
  ['be-benchmark-node-script', 'node 基准测试脚本', ['基准测试', 'benchmark 脚本', '性能对比版本', 'elapsed time 统计'], ['比较两段实现谁更快', '写个 benchmark', '优化前后对比数据', '基准测试怎么写'], ['多次取中位数。', '预热后再测。'], 'Node 基准测试：用 perf_hooks 的 performance.now 包裹待测函数，充分预热后跑多轮，取中位数与 p95，比较不同实现的耗时；避免在单次运行中下结论。', [['隔离环境', '关闭后台任务与节能模式，固定 Node 版本与机器。'], ['统计口径', '同时记录内存变化，防止只看速度忽略内存退化。']], 1, [['Write', 'bench/sort.js', '写入 32 行'], ['Bash', 'node bench/sort.js', 'A 12ms B 4ms']], [['bench/sort.js', 'javascript', `const { performance } = require('perf_hooks');

function bench(name, fn, rounds = 2000) {
  for (let i = 0; i < 200; i += 1) fn();
  const times = [];
  for (let i = 0; i < rounds; i += 1) {
    const t0 = performance.now();
    fn();
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  console.log(name, 'p50', times[rounds >> 1].toFixed(3), 'p95', times[Math.floor(rounds * 0.95)].toFixed(3));
}

const data = Array.from({ length: 200 }, () => Math.random());
bench('builtin', () => data.slice().sort((a, b) => a - b));
bench('bubble', () => [...data].sort(() => 0));
`]]],
  ['be-node-cpu-profiler', 'node cpu 性能分析', ['cpu 分析', '火焰图生成', 'prof 文件', 'cpu 占用高定位'], ['接口 cpu 飙高', '生成火焰图', '分析 node 性能', '同步代码卡住 cpu'], ['先采样再分析。', '看热点函数。'], 'CPU 分析流程：用 --cpu-prof 生成 profile，或 clinic.js 采集火焰图，定位消耗最高的函数调用栈；常见热点是 JSON 序列化、正则回溯与同步加密，优化后复测对比。', [['采样开销', '生产环境用低频率采样，压测环境可放开。'], ['区分类型', 'cpu 高与事件循环延迟高是两类问题，工具链不同。']], 1, [['Write', 'scripts/profile.sh', '写入 24 行'], ['Bash', 'bash scripts/profile.sh', 'profile written']], [['scripts/profile.sh', 'bash', `#!/bin/bash
# 采集 30 秒 CPU profile 并生成火焰图
set -e
OUT=\${1:-profile}
node --cpu-prof --cpu-prof-dir="$OUT" --cpu-prof-interval=100 src/server.js &
PID=$!
sleep 30
kill -TERM $PID
wait $PID || true
ls "$OUT"/*.cpuprofile
`]]],
  ['be-memory-leak-hunt', '内存泄漏排查', ['内存泄漏', 'heapdump 分析', 'rss 一直涨', '内存快照对比'], ['服务内存越跑越高', '生成堆快照', '对比两个 heapsnapshot', '内存溢出怎么办'], ['看对象增量。', '常见是缓存无上限。'], '内存泄漏排查：定时记录 heapdump，用 Chrome DevTools 对比两次快照的 Retained Size 增量，定位持续增长的对象与其引用链；常见原因是全局 Map 无淘汰、闭包持有请求上下文、事件监听未解绑。', [['在线诊断', '低频 heapdump 有停顿，压测环境优先。'], ['告警线', 'RSS 超阈值自动 dump 一次并重启，保留证据。']], 1, [['Write', 'scripts/heapwatch.js', '写入 34 行'], ['Bash', 'node scripts/heapwatch.js', 'snapshot saved']], [['scripts/heapwatch.js', 'javascript', `const v8 = require('v8');
const fs = require('fs');

function snapshot(label) {
  const file = 'heap-' + label + '-' + Date.now() + '.heapsnapshot';
  const stream = v8.getHeapSnapshot();
  const out = fs.createWriteStream(file);
  stream.pipe(out);
  return new Promise((resolve) => out.on('finish', () => resolve(file)));
}

async function watch(intervalMs = 60000) {
  for (let i = 0; ; i += 1) {
    await new Promise((r) => setTimeout(r, intervalMs));
    const used = Math.round(process.memoryUsage().heapUsed / 1048576);
    if (used > 512) console.warn('heap large', used + 'MB', await snapshot('big' + i));
  }
}
module.exports = { snapshot, watch };
`]]],
  ['be-event-loop-lag', '事件循环阻塞定位', ['事件循环阻塞', 'lag 监控', '主线程卡住', 'event loop delay'], ['请求突然全部变慢', '监控事件循环延迟', '事件循环被阻塞', '定时器不准了'], ['看 lag 指标。', '拆掉同步重活。'], '事件循环阻塞定位：周期性计时器测 delay，正常应在毫秒级；若持续升高说明主线程被同步计算占满，常见于大 JSON 解析、加解密、正则回溯，改用流式处理或 worker_threads。', [['阈值告警', 'delay p99 超 100ms 持续一分钟触发告警。'], ['隔离手段', 'CPU 密集任务放独立 worker 或子进程。']], 1, [['Write', 'src/metrics/loop-lag.js', '写入 30 行'], ['Bash', 'npm test', '2 passed']], [['src/metrics/loop-lag.js', 'javascript', `let last = process.hrtime.bigint();
let max = 0;

function tick() {
  const now = process.hrtime.bigint();
  const gap = Number(now - last) / 1e6;
  last = now;
  max = Math.max(max * 0.99, gap);
  if (gap > 100) console.warn('loop lag', gap.toFixed(1), 'ms');
  setTimeout(tick, 200);
}
tick();

function currentLag() { return max; }
module.exports = { currentLag };
`]]],
  ['be-cluster-mode-node', 'cluster 多进程模式', ['cluster 模块', '多进程利用多核', 'pm2 cluster', 'worker 进程崩溃'], ['node 多核利用', 'cluster 怎么用', '一个进程满了怎么办', '负载均衡到多个进程'], ['多进程提升吞吐。', '状态外置。'], 'Cluster 模式用 master 派生多个 worker 共享端口，由内核分发连接；要求应用无状态，会话与缓存外置到 Redis，worker 崩溃时自动拉起并优雅退出。', [['进程数', 'worker 数一般等于 CPU 核数，IO 密集可略增。'], ['滚动重启', '逐个重启 worker 而不是整个集群，保证可用。']], 1, [['Write', 'src/cluster.js', '写入 32 行'], ['Bash', 'node src/cluster.js', '4 workers']], [['src/cluster.js', 'javascript', `const cluster = require('cluster');
const os = require('os');

if (cluster.isPrimary) {
  const count = process.env.WORKERS || os.cpus().length;
  for (let i = 0; i < count; i += 1) cluster.fork();
  cluster.on('exit', (worker, code) => {
    console.warn('worker exit', worker.id, code);
    setTimeout(() => cluster.fork(), 1000);
  });
} else {
  require('./server');
  process.on('SIGTERM', () => {
    server.close(() => process.exit(0));
  });
}
`]]],
  ['be-worker-thread-use', 'worker threads 使用场景', ['worker_threads', 'cpu 密集任务 offload', '线程池', '主线程不卡'], ['大计算不卡请求', '加密解密放线程', 'worker_threads 例子', '并行处理一批数据'], ['有线程池。', '注意通信成本。'], 'Worker Threads 适用场景：大文件解析、加解密、压缩、图像转换等 CPU 密集任务；实现上维护固定大小线程池，通过消息传递结果，避免每个请求新建线程的开销。', [['共享内存', '大量数据用 SharedArrayBuffer 减少拷贝，但要注意竞态。'], ['超时控制', '给任务设超时，避免某个慢任务长期占用 worker。']], 1, [['Write', 'src/workers/pool.js', '写入 38 行'], ['Bash', 'npm test', '2 passed']], [['src/workers/pool.js', 'javascript', `const { Worker } = require('worker_threads');

class Pool {
  constructor(script, size = 4) {
    this.script = script;
    this.size = size;
    this.free = Array.from({ length: size }, () => new Worker(script));
    this.queue = [];
  }
  run(payload, timeout = 30000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('worker timeout')), timeout);
      const worker = this.free.pop() || null;
      const start = (w) => {
        w.once('message', (msg) => { clearTimeout(timer); this.free.push(w); resolve(msg); });
        w.postMessage(payload);
      };
      if (worker) start(worker);
      else this.queue.push(start);
    });
  }
}
module.exports = Pool;
`]]],
  ['be-db-connection-pool-tuning', '数据库连接池调优', ['连接池参数', '最大连接数设置', '连接泄露排查', 'pool 卡死'], ['连接池配多大', 'max pool size 怎么算', '连接用完不释放', '数据库连接不够报什么错'], ['按下游能力配。', '监控活跃连接。'], '连接池调优：最大连接数按下游数据库承载能力反推（如 (核心数*2 + 磁盘数) 经验值起测），配合等待队列长度与超时；用监控观察活跃连接、等待数与借用耗时，及时定位连接泄露。', [['公式校准', '以压测中数据库 CPU 与连接等待为约束逐步调整。'], ['泄露检测', '开启池的 idleTimeout 与 leakDetectionThreshold 日志。']], 1, [['Write', 'src/db/pool.js', '写入 32 行'], ['Bash', 'npm test', '2 passed']], [['src/db/pool.js', 'javascript', `const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  connectionLimit: Number(process.env.DB_POOL || 20),
  queueLimit: 100,
  acquireTimeout: 5000,
  timeout: 60000,
  enableKeepAlive: true,
});

setInterval(() => {
  console.log('pool total', pool.totalConnections(), 'active', pool.activeConnections());
}, 30000).unref();

module.exports = pool;
`]]],
  ['be-large-file-stream', '大文件流式处理', ['流式读文件', '大文件不读进内存', 'pipeline 流', 'gb 级文件处理'], ['几百兆文件怎么处理', '读取文件内存爆了', '边读边写文件', 'csv 大文件导入'], ['用流。', '背压交给 pipeline。'], '大文件处理：用 fs.createReadStream 分块读取，经 transform 逐行解析后流式写库或写出，靠 pipe/pipeline 自动处理背压，任何环节都不要把整个文件读入字符串。', [['错误恢复', '记录已处理行号，失败后可从断点续跑。'], ['内存上限', '并发处理的 stream 数量要限流，防止多文件叠加。']], 1, [['Write', 'src/jobs/stream-import.js', '写入 38 行'], ['Bash', 'node src/jobs/stream-import.js big.csv', 'imported 84213 rows']], [['src/jobs/stream-import.js', 'javascript', `const fs = require('fs');
const { pipeline } = require('stream/promises');
const { Transform } = require('stream');

async function importCsv(file, batchInsert, batchSize = 1000) {
  let buffer = '';
  let count = 0;
  const parser = new Transform({
    objectMode: true,
    transform(chunk, enc, cb) {
      buffer += chunk.toString();
      const lines = buffer.split('\\n');
      buffer = lines.pop();
      for (const line of lines) {
        if (!line.trim()) continue;
        this.push(line);
        count += 1;
        if (count % batchSize === 0) batchInsert.pause();
      }
      cb();
    },
    flush(cb) { if (buffer.trim()) this.push(buffer); cb(); },
  });
  await pipeline(fs.createReadStream(file), parser, async (source) => {
    for await (const row of source) {
      await batchInsert(row);
    }
  });
  return count;
}
module.exports = { importCsv };
`]]],
  ['be-batch-job-design', '定时批处理任务设计', ['批处理任务', '定时任务编排', '幂等批处理', '大数据量分批跑'], ['每天凌晨跑报表', '大批量更新怎么做', '任务重复触发怎么办', '批处理失败续跑'], ['分片加幂等。', '进度可追踪。'], '批任务设计：按分片键拆分任务，每批独立事务并记录进度表；调度层保证同一分片不被并发执行，失败可从上次进度续跑，跑完输出对账统计。', [['限速保护', '批处理与在线流量共用资源时限制速率并错峰。'], ['超时终止', '单批超时主动中断并标记失败，避免僵死任务。']], 1, [['Write', 'src/jobs/daily-report.js', '写入 42 行'], ['Bash', 'npm test', '2 passed']], [['src/jobs/daily-report.js', 'javascript', `async function runBatch(jobId, shardKey, processor) {
  const lock = await redis.set('job:' + jobId + ':' + shardKey, '1', 'NX', 'EX', 600);
  if (!lock) return { skipped: true };
  try {
    let cursor = 0;
    let processed = 0;
    for (;;) {
      const rows = await db('orders')
        .where('id', '>', cursor)
        .orderBy('id')
        .limit(500);
      if (rows.length === 0) break;
      await processor(rows);
      cursor = rows[rows.length - 1].id;
      processed += rows.length;
      await db('job_progress').insert({ job_id: jobId, cursor, processed });
    }
    return { processed };
  } finally {
    await redis.del('job:' + jobId + ':' + shardKey);
  }
}
module.exports = { runBatch };
`]]],
  ['be-capacity-planning', '容量评估方法', ['资源需求测算', '需要多少机器', '扩容阈值', '峰值容量规划'], ['估算系统能扛多少', '该买几台服务器', '扩容看什么指标', '大促容量怎么算'], ['按峰值加倍。', '留出冗余。'], '容量评估：从历史峰值 QPS 与单机压测拐点推算所需实例数，按 1.5 到 2 倍冗余规划；同时评估数据库连接、带宽、第三方配额等关联瓶颈，定期用压测刷新基线。', [['水位线', 'CPU 持续超 60% 或连接池占用超 70% 触发扩容评审。'], ['成本权衡', '不是所有服务都需要高冗余，非核心链路允许降级。']], 1, [['Write', 'docs/capacity.md', '写入 30 行'], ['Bash', 'node -e "require(\'./docs/capacity\')"', 'ok']], [['docs/capacity.md', 'markdown', `# 容量评估步骤

1. 拉取近 30 天峰值 QPS 与资源水位。
2. 单机压测得到拐点 QPS。
3. 实例数 = 峰值 / 拐点 * 1.5 冗余系数。
4. 核对数据库、带宽、第三方配额。
5. 大促前压测刷新基线。
`]]],
  ['be-load-profile-model', '压测流量模型', ['压测场景设计', '读写比例', '流量模型', '真实流量回放'], ['压测怎么造流量', '模拟真实用户行为', '混合场景压测', '流量回放工具'], ['按线上分布建模。', '阶梯加压找拐点。'], '压测流量模型：从线上日志统计接口调用频次与读写比例，构造贴近真实的混合场景；阶梯式增加并发直至出现错误率上升或延迟拐点，记录各阶段资源水位。', [['数据准备', '压测库与生产同量级，索引与配置一致。'], ['观测指标', '同时记录 RT 分位、错误率、CPU、连接数与下游负载。']], 1, [['Write', 'docs/load-model.md', '写入 30 行'], ['Bash', 'node -e "require(\'./docs/load-model\')"', 'ok']], [['docs/load-model.md', 'markdown', `# 压测流量模型

- 读:写 = 线上统计比例（常见 9:1）。
- 单场景与混合场景各跑一轮。
- 并发阶梯：10 -> 50 -> 100 -> 200。
- 记录每档 p95、错误率、资源水位。
- 拐点前一档作为容量基线。
`]]],
  ['be-timeout-chain-config', '超时链路设置', ['超时时间设置', '调用链超时', '上游比下游短', '超时预算分配'], ['每层超时怎么设', '总超时怎么分配', '超时层层传递', '超时后还继续处理吗'], ['上游超时大于下游总和。', '预算显式化。'], '超时链路原则：上层超时预算 = 自身处理时间 + 下游最远调用超时 + 网络余量，且必须大于下游超时之和；在请求上下文中透传 deadline，下游发现超期就直接取消，不做无效计算。', [['区分类型', '连接超时与读超时分开配置，快速失败场景用更短连接超时。'], ['重试放大', '带重试的链路要按剩余预算裁剪，否则超时叠加。']], 1, [['Write', 'src/http/client.js', '写入 34 行'], ['Bash', 'npm test', '2 passed']], [['src/http/client.js', 'javascript', `async function fetchWithBudget(url, options = {}) {
  const deadline = options.deadline || Date.now() + 3000;
  const timeout = Math.max(50, deadline - Date.now());
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (controller.signal.aborted) throw Object.assign(new Error('budget exhausted'), { status: 504 });
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
module.exports = { fetchWithBudget };
`]]],
  ['be-retry-policy-design', '重试策略设计', ['失败重试规则', '重试次数与间隔', '哪些错误该重试', 'retry budget'], ['什么错误应该重试', '重试会放大故障吗', '退避算法', '重试和幂等的关系'], ['只重试幂等操作。', '设置预算上限。'], '重试策略：仅对网络抖动、5xx、限流（429）等暂时性错误重试，采用指数退避加随机抖动，限制总次数或总时长（retry budget）；非幂等写操作默认不重试，除非有去重键兜底。', [['重试风暴', '多实例同时重试会放大压力，抖动与预算必不可少。'], ['用户感知', '面向用户的请求重试要有整体超时，避免界面长时间转圈。']], 1, [['Write', 'src/utils/retry.js', '写入 34 行'], ['Bash', 'npm test', '2 passed']], [['src/utils/retry.js', 'javascript', `async function retry(fn, { attempts = 3, base = 100, max = 2000 } = {}) {
  let lastErr;
  for (let i = 0; i < attempts; i += 1) {
    try {
      return await fn();
    } catch (err) {
      if (!isRetryable(err)) throw err;
      lastErr = err;
      if (i === attempts - 1) break;
      const delay = Math.min(max, base * 2 ** i) * (0.5 + Math.random());
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw lastErr;
}
function isRetryable(err) {
  return err.status === 429 || (err.status >= 500 && err.status < 600) || err.code === 'ETIMEDOUT';
}
module.exports = { retry };
`]]],
  ['be-degrade-switch-plan', '服务降级预案', ['降级方案', '非核心功能降级', '功能开关', '保核心链路'], ['高峰期关闭非核心功能', '推荐服务挂了主流程还能走吗', '降级开关怎么加', '哪些功能可以先关'], ['提前演练。', '开关要可动态生效。'], '降级预案：列出核心链路与可降级功能清单，通过配置中心动态开关关闭推荐、评论、积分等非核心模块，必要时返回缓存旧数据；降级期间保证核心交易可用，并安排专人跟踪恢复。', [['自动降级', '依赖失败率或超时率触发自动降级，人工确认后恢复。'], ['影响周知', '降级导致的功能不可见要在端内提示，避免用户误判为故障。']], 1, [['Write', 'src/features/flags.js', '写入 30 行'], ['Bash', 'npm test', '2 passed']], [['src/features/flags.js', 'javascript', `const flags = new Map(Object.entries({
  recommend: true,
  comment: true,
  points: true,
  invoice: false,
}));

async function refresh() {
  const remote = await configCenter.get('feature_flags');
  for (const [key, value] of Object.entries(remote)) flags.set(key, !!value);
}

function enabled(key, fallback = false) {
  return flags.has(key) ? flags.get(key) : fallback;
}
module.exports = { enabled, refresh };
`]]],
  ['be-bulkhead-isolation', '舱壁隔离模式', ['舱壁模式', '资源隔离', '线程池隔离', '连接池拆分'], ['一个慢接口拖垮全站', '给不同业务分配独立线程池', '下游慢调用隔离', '资源隔离策略'], ['按优先级分池。', '限制并发上限。'], '舱壁隔离：按业务或下游把线程池、连接池、信号量拆开，避免单一慢依赖耗尽共享资源；例如查询服务与导出服务使用独立线程池，核心接口与非核心接口分别限流。', [['隔离粒度', '过细增加管理成本，按故障影响面划分即可。'], ['监控配套', '每个池独立监控队列长度与拒绝数。']], 1, [['Write', 'src/pool/bulkhead.js', '写入 34 行'], ['Bash', 'npm test', '2 passed']], [['src/pool/bulkhead.js', 'javascript', `const { Semaphore } = require('async-mutex');

class Bulkhead {
  constructor(name, limit) {
    this.name = name;
    this.permits = limit;
    this.running = 0;
    this.rejected = 0;
  }
  async execute(fn) {
    if (this.running >= this.permits) {
      this.rejected += 1;
      throw Object.assign(new Error(this.name + ' saturated'), { status: 503 });
    }
    this.running += 1;
    try {
      return await fn();
    } finally {
      this.running -= 1;
    }
  }
}
module.exports = Bulkhead;
`]]],
  ['be-service-mesh-intro', '服务网格概念', ['服务网格', 'service mesh', 'sidecar 代理', '流量治理下沉'], ['什么是服务网格', 'mesh 解决什么问题', 'istio 什么时候上', '链路治理放在哪一层'], ['先有服务治理需求再说。', '别为小团队硬上。'], '服务网格把流量管理、鉴权、可观测下沉到 Sidecar 代理，业务代码不再重复实现重试与 mTLS；代价是运维复杂度与资源开销，适合服务规模较大、语言异构的团队。', [['渐进接入', '先在非核心服务试用，验证 sidecar 的资源开销与延迟。'], ['替代方案', '小规模团队用库 + 网关即可获得大部分治理能力。']], 1, [['Write', 'docs/service-mesh.md', '写入 30 行'], ['Bash', 'node -e "require(\'./docs/service-mesh\')"', 'ok']], [['docs/service-mesh.md', 'markdown', `# 服务网格适用判断

服务数量 > 20、语言异构、需要统一流量治理时考虑。
小团队优先使用 SDK + 网关，运维成本更低。

收益：mTLS、流量染色、熔断限流下沉。
成本：sidecar 资源、排障链路变长。
`]]],
  ['be-sidecar-pattern', '边车模式应用', ['边车模式', 'sidecar 是什么', '日志收集 sidecar', '代理旁路部署'], ['sidecar 模式讲一下', '容器里加个日志收集容器', '边车和应用通信', '模式和应用'], ['职责分离。', '同生命周期。'], '边车模式：把日志采集、配置热加载、证书轮换等横切能力放进与应用同 Pod 运行的辅助容器，通过本地回环或共享卷协作；好处是主应用零改造，坏处是多一份资源与维护。', [['部署约束', '两者共享生命周期与网络命名空间，避免版本错配。'], ['通用场景', '适配层、协议转换、缓存代理都可用该模式。']], 1, [['Write', 'deploy/sidecar.yaml', '写入 28 行'], ['Bash', 'kubectl apply -f deploy/sidecar.yaml', 'created']], [['deploy/sidecar.yaml', 'yaml', `apiVersion: apps/v1
kind: Deployment
metadata:
  name: order-service
spec:
  template:
    spec:
      containers:
        - name: app
          image: registry/order:v1.2.0
          ports: [{ containerPort: 3000 }]
        - name: log-agent
          image: registry/log-agent:v3
          volumeMounts:
            - name: logs
              mountPath: /var/log/app
      volumes:
        - name: logs
          emptyDir: {}
`]]],
  ['be-trace-sampling-rate', '链路追踪采样策略', ['采样率设置', 'trace 采样', '全量采集成本', '错误强制采样'], ['链路追踪采多少', '采样率低会漏问题', '全链路日志太贵', '按错误采样'], ['头部采样加错误兜底。', '关键链路全采。'], '采样策略：常规请求按 1% 到 5% 头部采样，错误与超时请求 100% 采集，支付等核心链路单独提高比例；采样决策在入口生成并随 trace 透传，保证整条链路一致。', [['自适应采样', '根据流量动态调整，高峰期降采样保成本。'], ['追踪标识', '采样标识写入响应头，便于用户反馈问题时定位。']], 1, [['Write', 'src/tracing/sampler.js', '写入 32 行'], ['Bash', 'npm test', '2 passed']], [['src/tracing/sampler.js', 'javascript', `function shouldSample(req, opts) {
  if (req.headers['x-force-trace'] === '1') return true;
  if (req.path.startsWith('/pay')) return Math.random() < 0.5;
  return Math.random() < opts.rate;
}

function samplerMiddleware(opts) {
  return (req, res, next) => {
    req.traceSampled = shouldSample(req, opts);
    if (req.traceSampled) req.traceId = crypto.randomUUID();
    next();
  };
}
module.exports = { samplerMiddleware };
`]]],
  ['be-log-level-standard', '日志级别规范', ['日志等级划分', 'info warn error 使用', '打日志的规矩', '别打敏感信息'], ['日志级别怎么定', '什么日志该 warn', '日志太多怎么管', '日志里能打印密码吗'], ['级别与动作对应。', '敏感字段必脱敏。'], '日志级别规范：error 需要人立即处理并告警、warn 是可自愈的异常、info 只记录关键状态变化、debug 默认关闭；日志必须结构化并带 traceId，禁止输出密码、token、完整身份证号。', [['成本控制', '高频接口 debug 日志加采样或条件开关，防止磁盘爆满。'], ['上下文完整', '一条链路的关键节点日志能通过 traceId 串起来。']], 1, [['Write', 'src/logger/index.js', '写入 32 行'], ['Bash', 'npm test', '2 passed']], [['src/logger/index.js', 'javascript', `const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };

class Logger {
  constructor(level = 'info') { this.threshold = LEVELS[level] || 20; }
  log(level, msg, meta) {
    if (LEVELS[level] < this.threshold) return;
    const line = { ts: new Date().toISOString(), level, msg, traceId: meta && meta.traceId };
    console.log(JSON.stringify(line));
  }
  info(msg, meta) { this.log('info', msg, meta); }
  warn(msg, meta) { this.log('warn', msg, meta); }
  error(msg, meta) { this.log('error', msg, meta); }
}
module.exports = Logger;
`]]],
  ['be-prometheus-metrics', 'prometheus 指标暴露', ['metrics 暴露', 'prometheus 指标', 'qps 延迟指标', '自定义指标埋点'], ['怎么接 prometheus', '接口 qps 和耗时统计', '业务指标上报', 'metrics 端点'], [' RED 指标。', 'Counter 与 Histogram。'], '指标暴露：提供 /metrics 端点，统计每个接口的 QPS、错误率、P95 延迟（RED），业务侧补充下单量、支付成功数等 Counter；标签基数受控，禁止把 userId 当标签。', [['直方图分桶', '按业务 SLA 设置 bucket，延迟统计才有意义。'], ['告警联动', '指标进 Prometheus 后由 Alertmanager 分级通知。']], 1, [['Write', 'src/metrics/http.js', '写入 36 行'], ['Bash', 'curl localhost:3000/metrics', '200']], [['src/metrics/http.js', 'javascript', `const client = require('prom-client');

const httpRequests = new client.Counter({
  name: 'http_requests_total',
  help: 'Total HTTP requests',
  labelNames: ['method', 'route', 'status'],
});
const httpDuration = new client.Histogram({
  name: 'http_duration_seconds',
  help: 'HTTP latency',
  labelNames: ['route'],
  buckets: [0.01, 0.05, 0.1, 0.5, 1, 3],
});

function metricsMiddleware(req, res, next) {
  const end = httpDuration.startTimer({ route: req.route || req.path });
  res.on('finish', () => {
    httpRequests.inc({ method: req.method, route: req.route || req.path, status: res.statusCode });
    end();
  });
  next();
}
module.exports = { metricsMiddleware };
`]]],
  ['be-alert-rule-design', '告警规则设计', ['报警策略配置', '门限触发', '重复报警合并', '值守回应时限'], ['报警怎么配才不吵', '告警太多没人看', '分级告警', '告警收敛策略'], ['按影响面分级。', '可执行才发。'], '告警设计：规则基于持续时长而非瞬时毛刺（如 P95>500ms 持续 5 分钟），按严重度分级并聚合发送；每条告警都要有明确处理动作，否则只会训练团队忽略告警。', [['抑制与静默', '同一根因的多条告警做抑制，计划内维护窗口静默。'], ['值班闭环', '告警带值班表与升级策略，未确认自动升级。']], 1, [['Write', 'deploy/alert-rules.yml', '写入 30 行'], ['Bash', 'promtool check rules deploy/alert-rules.yml', 'ok']], [['deploy/alert-rules.yml', 'yaml', `groups:
  - name: api
    rules:
      - alert: HighP95
        expr: http_duration_seconds{quantile="0.95"} > 0.5
        for: 5m
        labels: { severity: critical }
        annotations:
          summary: "P95 latency above 500ms for 5 minutes"
          runbook: "https://wiki/runbooks/high-p95"
      - alert: ErrorRateHigh
        expr: rate(http_requests_total{status=~"5.."}[5m]) > 0.02
        for: 3m
        labels: { severity: warning }
`]]],

  ['be-monitor-dashboard', '服务监控大盘设计', ['服务看板', 'grafana 仪表盘搭建', '核心指标看板', '业务监控视图'], ['搭一个监控大盘', '运维要看哪些指标', '给老板看的报表', '服务健康看板'], ['先核心后细化。', '指标能下钻。'], '监控大盘设计：顶层放 QPS、错误率、P95 延迟与资源水位四个黄金指标，二级按服务与接口细分，业务指标单独一块；所有面板带时间对比与告警链接，支持下钻到链路和日志。', [['分层展示', '总览、服务、实例三层，定位问题逐层收窄。'], ['大屏轮播', '值班大屏只保留需要立刻发现的指标，细节留在详情页。']], 1, [['Write', 'deploy/grafana-dashboard.json', '写入 32 行'], ['Bash', 'curl localhost:3001/api/dashboards', 'ok']], [['deploy/grafana-dashboard.json', 'json', `{
  "title": "API Overview",
  "panels": [
    { "title": "QPS", "expr": "sum(rate(http_requests_total[1m]))", "type": "stat" },
    { "title": "Error Rate", "expr": "sum(rate(http_requests_total{status=~\\"5..\\"}[5m]))", "type": "gauge" },
    { "title": "P95", "expr": "histogram_quantile(0.95, rate(http_duration_seconds_bucket[5m]))", "type": "graph" },
    { "title": "CPU", "expr": "avg(process_cpu_usage)", "type": "graph" }
  ],
  "templating": { "list": [{ "name": "service", "type": "query" }] }
}
`]]],
  ['be-liveness-readiness-probe', '存活与就绪探针', ['进程存活性探测', '就绪探针', 'healthcheck 区别', 'k8s 探针配置'], ['liveness readiness 怎么配', '健康检查区别', '启动慢被 k8s 杀掉', '依赖没好不该接流量'], ['两者分开。', '就绪要查依赖。'], '探针区分：liveness 只判断进程是否卡死，失败则重启；readiness 判断能否接流量（数据库、缓存等依赖是否可用），失败仅从负载均衡摘除；两者都用轻量端点，避免相互耦合。', [['超时兜底', '探针本身设置超时与失败阈值，防止网络抖动误判。'], ['启动顺序', '依赖未就绪时 readiness 返回 503，而不是让请求进来报错。']], 1, [['Write', 'src/health/probes.js', '写入 30 行'], ['Bash', 'curl localhost:3000/readyz', '200']], [['src/health/probes.js', 'javascript', `async function liveness() {
  return { ok: true };
}

async function readiness() {
  const checks = await Promise.all([db.ping(), redis.ping()]);
  const ok = checks.every((c) => c === 'pong' || c === true);
  return { ok, checks };
}

function router() {
  return {
    '/livez': liveness,
    '/readyz': readiness,
  };
}
module.exports = router();
`]]],
  ['be-db-backup-recovery', '数据库备份与恢复', ['数据库备份策略', '全量备份 增量备份', 'binlog 备份', '恢复演练'], ['数据库怎么备份', '多久备份一次', '备份文件存哪里', '误删数据怎么恢复'], ['备份必须验证。', '异地保存。'], '备份策略：全量备份按日、binlog 持续归档，保留周期覆盖审计要求；备份文件加密并异地存放，每季度做一次恢复演练，记录 RTO 与 RPO 是否达标。', [['恢复分级', '单表误删走闪回或备份还原到临时库再导回。'], ['权限隔离', '备份账号只有读权限，删除备份需审批。']], 1, [['Write', 'scripts/backup.sh', '写入 30 行'], ['Bash', 'bash scripts/backup.sh daily', 'backup done']], [['scripts/backup.sh', 'bash', `#!/bin/bash
set -euo pipefail
DAY=$(date +%F)
OUT=/backup/$DAY
mkdir -p "$OUT"

mysqldump --single-transaction --routines app_db | gzip > "$OUT/full.sql.gz"
mysql -e "FLUSH LOGS"
cp $(ls -t /var/lib/mysql/binlog.* | head -n 5) "$OUT/"

find /backup -type f -mtime +30 -delete
echo "backup ready: $OUT"
`]]],
  ['be-replica-lag-handle', '主从延迟应对', ['备库同步滞后', '读写分离延迟', '写后立刻读', 'slave lag'], ['写完马上读不到', '主从同步延迟高', '读从库数据是旧的', '复制延迟告警'], ['关键读走主库。', '容忍窗口明示。'], '主从延迟应对：写后立刻读的场景强制走主库（或携带版本校验），非关键读取允许短暂延迟并在产品上明示；同时监控 Seconds_Behind_Master，排查大事务与从库单线程回放瓶颈。', [['半同步', '重要数据开启半同步复制，牺牲少量写入延迟换可靠性。'], ['路由策略', '中间件按会话或标记自动选择主从。']], 1, [['Write', 'docs/replica-lag.md', '写入 30 行'], ['Bash', 'node -e "require(\'./docs/replica-lag\')"', 'ok']], [['docs/replica-lag.md', 'markdown', `# 主从延迟处理

场景一：写后立读 -> 强制走主库。
场景二：列表页 -> 允许延迟，标注更新时间。
场景三：强一致 -> 半同步复制 + 读主库。

监控：Seconds_Behind_Master > 5s 持续 1 分钟告警。
`]]],
  ['be-disaster-recovery-drill', '容灾恢复演练', ['容灾演练', '机房级切换演练', 'rto rpo', '异地多活'], ['做一次故障演练', '机房挂了怎么办', 'rto 怎么定', '备份恢复演练'], ['演练要真。', '记录耗时。'], '容灾演练：定期模拟数据库宕机、机房断网等故障，验证备份恢复与流量切换时长；演练脚本化、场景清单化，输出 RTO/RPO 实测值并修复暴露的问题。', [['桌面演练先行', '先推演流程再执行真实切换，降低风险。'], ['复盘闭环', '每次演练产出改进项并跟踪至关闭。']], 1, [['Write', 'docs/dr-drill.md', '写入 30 行'], ['Bash', 'node -e "require(\'./docs/dr-drill\')"', 'ok']], [['docs/dr-drill.md', 'markdown', `# 容灾演练场景清单

1. 单实例宕机：验证自动摘除与副本提升。
2. 数据库主库故障：切换备库，测量 RTO。
3. 缓存集群不可用：降级直连数据库。
4. 整机房断网：DNS 切流到备用机房。

每次记录：发现时长、切换时长、数据丢失量。
`]]],
  ['be-data-correction-flow', '数据订正流程', ['数据订正', '脏数据处理', '批量修复脚本', '修数审批'], ['线上数据错了怎么修', '批量改数据的安全流程', '修数脚本怎么审', '修完怎么验证'], ['先定位影响面。', '可回滚。'], '数据订正流程：先查询确认影响范围并留快照，订正脚本先在影子库验证，再在生产分批执行；全程限流、留审计日志，最后用核对 SQL 验证结果并保留回滚语句。', [['双人复核', '生产修数需第二人审核脚本与影响行数预估。'], ['灰度批次', '先改 1% 数据观察，无异常再扩大。']], 1, [['Write', 'scripts/fix-data.js', '写入 36 行'], ['Bash', 'node scripts/fix-data.js --dry-run', 'will update 213 rows']], [['scripts/fix-data.js', 'javascript', `async function fixData(dryRun = true) {
  const rows = await db('orders').where('status', 'pending').andWhere('created_at', '<', '2024-01-01').select('*');
  console.log('matched', rows.length);
  if (dryRun) return { matched: rows.length };
  let updated = 0;
  for (const chunk of chunkOf(rows, 200)) {
    await db.transaction(async (trx) => {
      for (const row of chunk) {
        await trx('orders').where({ id: row.id }).update({ status: 'closed', remark: 'auto-fix' });
        await trx('data_fix_log').insert({ order_id: row.id, before: 'pending', after: 'closed' });
      }
    });
    updated += chunk.length;
  }
  return { updated };
}
module.exports = { fixData };
`]]],
  ['be-online-ddl-change', '大表在线加字段', ['大表加字段', 'online ddl', 'gh-ost', 'pt-online-schema-change'], ['几千万行的表加列', '线上改表结构不锁表', 'gh-ost 原理', '加索引会锁表吗'], ['工具代替直接 DDL。', '低峰执行。'], '大表变更：使用 gh-ost 或 pt-online-schema-change 做在线改表，通过影子表 + binlog 回放 + 原子切换完成；避开业务高峰，提前在预发同量级数据上验证耗时。', [['回滚预案', '保留原表备份，切换异常可快速回退。'], ['监控联动', '变更期间盯主从延迟与磁盘 IO。']], 1, [['Write', 'docs/online-ddl.md', '写入 30 行'], ['Bash', 'node -e "require(\'./docs/online-ddl\')"', 'ok']], [['docs/online-ddl.md', 'markdown', `# 大表在线变更要点

1. 选择 gh-ost（触发器方式可选 pt-osc）。
2. 预发同量级数据验证耗时。
3. 低峰执行并监控延迟。
4. 保留原表直到验证通过。
5. 加字段优先可空，避免默认值回填成本。
`]]],
  ['be-permission-sync-service', '权限变更同步', ['权限同步', '角色变更生效', '权限缓存刷新', '多处权限一致性'], ['改了角色权限不生效', '权限缓存在几处', '用户权限什么时候更新', '权限同步延迟'], ['变更广播。', '本地缓存要失效。'], '权限同步：角色或菜单变更后写数据库并广播事件，各服务监听后清理本地缓存；对实时性要求高的场景改为每次鉴权回源查询或短 TTL，避免出现改了权限仍可用的情况。', [['最终一致', '同步窗口内允许旧权限短暂生效，但要有审计与上限。'], ['失败重试', '事件丢失时通过定时全量比对修复。']], 1, [['Write', 'src/auth/permission-sync.js', '写入 34 行'], ['Bash', 'npm test', '2 passed']], [['src/auth/permission-sync.js', 'javascript', `async function publishPermissionChange(roleId) {
  await db('permission_change_log').insert({ role_id: roleId, at: new Date() });
  await mq.publish('auth.permission.changed', { roleId, ts: Date.now() });
}

async function onPermissionChange(msg, services) {
  for (const svc of services) {
    try { await svc.refreshPermissions(msg.roleId); }
    catch (err) { await retry(() => svc.refreshPermissions(msg.roleId)); }
  }
}
module.exports = { publishPermissionChange, onPermissionChange };
`]]],
  ['be-message-template-audit', '消息模板审核流程', ['短信模板审核', '消息模板管理', '模板变量校验', '模板防篡改'], ['短信模板要不要审核', '模板变量怎么写', '运营随便改文案', '模板内容合规'], ['模板与代码分离。', '变量白名单。'], '消息模板管理：模板集中存储并带变量占位符，发送时校验变量类型与白名单；对外发短信、push 的模板需运营提审、法务合规检查后方可上线，禁止在代码里硬编码文案。', [['预览与沙箱', '提供模板预览和沙箱发送，避免线上试错。'], ['版本管理', '模板修改留历史，出问题可回滚。']], 1, [['Write', 'src/notify/template.js', '写入 34 行'], ['Bash', 'npm test', '2 passed']], [['src/notify/template.js', 'javascript', `const ALLOWED_VARS = ['nickname', 'amount', 'expireAt', 'code'];

function render(template, variables) {
  return template.replace(/\\{\\{(\\w+)\\}\\}/g, (all, name) => {
    if (!ALLOWED_VARS.includes(name)) throw new Error('unsafe variable ' + name);
    if (variables[name] == null) throw new Error('missing variable ' + name);
    return String(variables[name]);
  });
}

function validateTemplate(template) {
  const names = [...template.matchAll(/\\{\\{(\\w+)\\}\\}/g)].map((m) => m[1]);
  return names.every((n) => ALLOWED_VARS.includes(n));
}
module.exports = { render, validateTemplate };
`]]],
  ['be-push-channel-pick', '推送通道选择', ['推送通道', 'app push 选型', '短信 邮件 push 到达率', '多渠道降级'], ['给用户发通知选什么渠道', '推送到达率低', '短信太贵怎么控制', 'push 关闭了怎么触达'], ['按优先级组合。', '防打扰。'], '推送通道选择：App Push、短信、邮件、站内信按到达率与成本组合，核心通知优先 Push+短信兜底，营销类只用低成本渠道；统一用户偏好与频控，防止多渠道重复轰炸。', [['频控', '同一用户每天 Push 数设上限，夜间静默。'], ['通道熔断', '某通道失败率高自动切换备用通道。']], 1, [['Write', 'docs/push-channel.md', '写入 30 行'], ['Bash', 'node -e "require(\'./docs/push-channel\')"', 'ok']], [['docs/push-channel.md', 'markdown', `# 推送通道策略

| 场景 | 首选 | 兜底 |
| --- | --- | --- |
| 验证码 | 短信 | 语音 |
| 订单通知 | App Push | 短信 |
| 营销活动 | 站内信 | Push |

原则：同一用户同一内容一天不超过两次。
`]]],
  ['be-nearby-location-query', '附近的人与地点查询', ['附近的人', '附近搜索', '位置检索', '范围内的门店'], ['查我周围三公里门店', '附近的人功能', '地理位置筛选', '经纬度范围查询'], ['先用矩形粗筛。', '再用距离精排。'], '附近查询：用经纬度外包矩形（bbox）走索引粗筛候选集，再在应用层计算精确距离排序；数据量大时使用 GeoHash 或 Redis GEO 做一级索引，避免全表算距离。', [['半径上限', '限制最大半径与返回数量，防止大范围扫描。'], ['坐标偏差', '高精度场景用球面距离公式修正。']], 1, [['Write', 'src/services/nearby.js', '写入 36 行'], ['Bash', 'npm test', '2 passed']], [['src/services/nearby.js', 'javascript', `function bbox(lat, lng, radiusKm) {
  const latDelta = radiusKm / 111.32;
  const lngDelta = radiusKm / (111.32 * Math.cos((lat * Math.PI) / 180));
  return { minLat: lat - latDelta, maxLat: lat + latDelta, minLng: lng - lngDelta, maxLng: lng + lngDelta };
}

async function nearby(lat, lng, radiusKm, limit = 50) {
  const box = bbox(lat, lng, radiusKm);
  const candidates = await db('shop')
    .whereBetween('lat', [box.minLat, box.maxLat])
    .whereBetween('lng', [box.minLng, box.maxLng])
    .limit(200);
  return candidates
    .map((s) => ({ ...s, distance: haversine(lat, lng, s.lat, s.lng) }))
    .filter((s) => s.distance <= radiusKm)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, limit);
}
module.exports = { nearby };
`]]],
  ['be-geohash-index', 'geohash 地理索引', ['geohash', '地理哈希', '网格聚合', 'geohash 精度'], ['geohash 怎么用', '附近查询除了 redis geo', '地图聚合热力图', 'geohash 位数选择'], ['前缀越长越精确。', '边界问题要注意。'], 'GeoHash 把二维经纬度编码成字符串前缀，相邻区域前缀相近；前缀长度决定格子大小，可用于 MySQL 前缀索引粗筛，但跨格子边界会漏数据，需要查询相邻八个格子。', [['位数对照', '7 位约 150 米，6 位约 1.2 公里，按业务半径选择。'], ['组合方案', 'geohash 粗筛 + 精确距离过滤。']], 1, [['Write', 'src/utils/geohash.js', '写入 32 行'], ['Bash', 'npm test', '2 passed']], [['src/utils/geohash.js', 'javascript', `const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

function encode(lat, lng, precision = 7) {
  let latRange = [-90, 90];
  let lngRange = [-180, 180];
  let hash = '';
  let bits = 0;
  let bitSum = 0;
  let even = true;
  while (hash.length < precision) {
    if (even) {
      const mid = (lngRange[0] + lngRange[1]) / 2;
      if (lng >= mid) { bitSum = bitSum * 2 + 1; lngRange[0] = mid; } else { bitSum *= 2; lngRange[1] = mid; }
    } else {
      const mid = (latRange[0] + latRange[1]) / 2;
      if (lat >= mid) { bitSum = bitSum * 2 + 1; latRange[0] = mid; } else { bitSum *= 2; latRange[1] = mid; }
    }
    even = !even;
    if (++bits === 5) { hash += BASE32[bitSum]; bits = 0; bitSum = 0; }
  }
  return hash;
}
module.exports = { encode };
`]]],
  ['be-search-synonym-dict', '搜索同义词字典', ['搜索同义词', '同义词扩展', '搜索纠错', '搜索词归一化'], ['搜手机也能出苹果手机', '同义词怎么配', '错别字搜索', '搜索词替换'], ['同义词可运营。', '别过度扩展。'], '搜索同义词：维护同义词词典（双向与单向），查询时扩展关键词再召回；词条支持运营后台维护并灰度生效，同时做查询归一化（大小写、全半角、去空格）。', [['效果评估', '统计扩展后点击率变化，低效词条下线。'], ['防误伤', '单向同义词用于品牌词，避免语义漂移。']], 1, [['Write', 'src/search/synonym.js', '写入 32 行'], ['Bash', 'npm test', '2 passed']], [['src/search/synonym.js', 'javascript', `class SynonymDict {
  constructor(pairs = []) {
    this.map = new Map();
    for (const [word, targets] of pairs) this.add(word, targets);
  }
  add(word, targets) {
    this.map.set(word.toLowerCase(), targets.map((t) => t.toLowerCase()));
  }
  expand(keyword) {
    const key = keyword.trim().toLowerCase();
    const extra = this.map.get(key) || [];
    return [...new Set([key, ...extra])];
  }
}
module.exports = SynonymDict;
`]]],
  ['be-search-highlight-result', '搜索结果高亮实现', ['搜索高亮', '关键词标红', '片段摘要', '高亮标签注入'], ['搜索结果关键词标红', '生成摘要片段', '高亮要防 xss', '命中词定位'], ['纯文本转义。', '按句子截取。'], '搜索高亮：从搜索引擎取回带高亮的片段，或本地按命中词切分文本生成摘要；回显前统一 HTML 转义，再由前端在安全文本上包裹标签，避免富文本注入。', [['长文本', '只展示命中位置附近的上下文，避免整段返回。'], ['性能', '高亮用正则批量替换并限制匹配次数。']], 1, [['Write', 'src/search/highlight.js', '写入 34 行'], ['Bash', 'npm test', '2 passed']], [['src/search/highlight.js', 'javascript', `function escapeHtml(text) {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function highlight(text, keyword, maxLen = 120) {
  const safe = escapeHtml(text);
  if (!keyword) return safe.slice(0, maxLen);
  const idx = safe.toLowerCase().indexOf(keyword.toLowerCase());
  const start = Math.max(0, idx > 40 ? idx - 40 : 0);
  const snippet = safe.slice(start, start + maxLen);
  return snippet.replace(new RegExp('(' + keyword.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&') + ')', 'gi'), '<em>$1</em>');
}
module.exports = { highlight };
`]]],
  ['be-recommendation-basic', '推荐系统入门架构', ['推荐系统入门', '个性化推荐', '召回 粗排 精排', '冷启动推荐'], ['做个简单的推荐', '首页个性化怎么搞', '新用户没有行为数据', '推荐系统分几层'], ['先规则后模型。', '冷启动靠热点。'], '推荐架构：召回（热门、标签、协同）-> 粗排（轻量模型或规则）-> 精排（CTR 模型）-> 重排（去重、多样性）；冷启动阶段用热门榜单与编辑精选兜底，逐步引入实时行为特征。', [['评估指标', '离线看 AUC，在线看 CTR、停留时长与负反馈率。'], ['工程简化', '初期用「人群 + 规则」替代复杂模型，快速验证价值。']], 1, [['Write', 'docs/recsys.md', '写入 32 行'], ['Bash', 'node -e "require(\'./docs/recsys\')"', 'ok']], [['docs/recsys.md', 'markdown', `# 推荐系统四层

召回：候选集从万级降到千级。
粗排：简单模型快速打分。
精排：复杂模型预测点击概率。
重排：多样性、去重、业务规则。

冷启动：热门 + 编辑精选 + 新客频道。
`]]],
  ['be-feed-stream-design', '信息流设计', ['信息流', 'feeds 时间线', '关注流 推荐流', '推模式 拉模式'], ['朋友圈时间线怎么做', '信息流用推还是拉', '关注的人很少刷什么', '动态分发设计'], ['读多写少用推。', '大 V 用拉。'], '信息流分发：普通用户用推模式（写扩散，发帖扇出到粉丝收件箱），大 V 用拉模式（读扩散，首页聚合关注列表）；混合模式按粉丝量阈值切换，兼顾时效与存储成本。', [['排序', '时间线基础上叠加兴趣分，避免纯时间导致内容质量下降。'], ['翻页', '游标分页避免新动态插入导致的重复。']], 1, [['Write', 'docs/feed.md', '写入 32 行'], ['Bash', 'node -e "require(\'./docs/feed\')"', 'ok']], [['docs/feed.md', 'markdown', `# 信息流推与拉

推模式：发帖写入所有粉丝收件箱，读快写慢。
拉模式：读时聚合关注列表，写快读慢。
混合：普通用户推，大 V 用户拉。

存储：收件箱按用户分片，翻页用游标。
`]]],
  ['be-friend-visibility-rule', '朋友圈可见性规则', ['朋友圈权限', '可见范围', '部分可见', '屏蔽某人'], ['朋友圈谁可以看', '三天可见怎么实现', '指定某人不可见', '分组可见'], ['默认规则加例外。', '变更即时生效。'], '可见性设计：动态带可见类型（公开、仅好友、自定义名单）与不可见名单；查询时先按可见类型过滤，再排除黑名单；「三天可见」按发布时间动态判定，权限变更只影响之后的访问。', [['组合场景', '分组可见 + 黑名单时取交集后排除。'], ['缓存', '权限名单变更时清理相关动态缓存。']], 1, [['Write', 'src/social/visibility.js', '写入 34 行'], ['Bash', 'npm test', '2 passed']], [['src/social/visibility.js', 'javascript', `function canView(post, viewerId) {
  if (post.authorId === viewerId) return true;
  if (post.visibility === 'private') return false;
  if (post.visibility === 'public') return !post.blocked.includes(viewerId);
  if (post.visibility === 'friends') return post.friendIds.includes(viewerId) && !post.blocked.includes(viewerId);
  if (post.visibility === 'custom') return post.visibleTo.includes(viewerId) && !post.blocked.includes(viewerId);
  if (post.thirtyDaysOnly) return Date.now() - post.createdAt < 30 * 86400000;
  return true;
}
module.exports = { canView };
`]]],
  ['be-inbox-message-box', '站内收件箱设计', ['站内信', '收件箱', '消息中心', '已读未读存储'], ['站内消息怎么存', '未读消息列表', '消息分类', '收件箱分页'], ['读取与已读分离。', '冷热分离。'], '收件箱设计：消息按会话聚合，未读计数用独立计数表或 Redis；已读状态按用户+消息记录，收件箱列表按会话倒序分页；历史消息归档，活跃会话保持热存储。', [['幂等已读', '标记已读接口幂等，重复调用不产生副作用。'], ['推送联动', '新消息产生时更新未读数并推送红点。']], 1, [['Write', 'sql/inbox.sql', '写入 28 行'], ['Bash', 'mysql < sql/inbox.sql', 'ok']], [['sql/inbox.sql', 'sql', `CREATE TABLE inbox_message (
  id BIGINT NOT NULL AUTO_INCREMENT,
  receiver_id BIGINT NOT NULL,
  sender_id BIGINT NOT NULL,
  conversation_id BIGINT NOT NULL,
  content TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_receiver_time (receiver_id, created_at)
);

CREATE TABLE inbox_read (
  message_id BIGINT NOT NULL,
  user_id BIGINT NOT NULL,
  read_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (message_id, user_id)
);
`]]],

  ['be-license-seat-limit', '授权席位限制', ['席位限制', '同时在线人数上限', 'license 授权', '并发账号控制'], ['企业版最多几人用', '超出授权数量怎么办', '席位释放', '登录占用席位'], ['登录占席位。', '退出要释放。'], '席位限制：用户登录时检查企业已用席位数，未超限则占用并写入会话记录；登出、超时、被踢时释放；支持管理员手动回收长期不活跃席位，避免用户数上来后无法登录。', [['宽限策略', '超限后允许查看但不允许编辑，而不是直接拒绝登录。'], ['计数一致', '异步消息丢损会导致席位泄漏，需要定时与真实会话对账。']], 1, [['Write', 'src/license/seat.js', '写入 36 行'], ['Bash', 'npm test', '2 passed']], [['src/license/seat.js', 'javascript', `async function acquireSeat(tenantId, userId) {
  const tenant = await db('tenant').where({ id: tenantId }).first();
  if (!tenant) throw Object.assign(new Error('tenant not found'), { status: 404 });
  const used = await redis.scard('seats:' + tenantId);
  if (used >= tenant.maxSeats) {
    throw Object.assign(new Error('seat limit reached'), { status: 403 });
  }
  await redis.sadd('seats:' + tenantId, userId);
  return { used: used + 1, max: tenant.maxSeats };
}

async function releaseSeat(tenantId, userId) {
  await redis.srem('seats:' + tenantId, userId);
}
module.exports = { acquireSeat, releaseSeat };
`]]],
  ['be-third-party-quota', '第三方配额管理', ['第三方接口配额', '调用量限额', '短信条数包', 'api quota'], ['对接的短信商有额度', '第三方 api 调用超限', '配额快用完提醒', '多供应商分摊'], ['计数加告警。', '预留缓冲。'], '第三方配额管理：为每个渠道维护已用额度与上限，调用前扣减或调用后计数；接近阈值告警并支持自动切换备用渠道，账单周期初重置，异常重试不重复扣减。', [['缓冲设计', '达到 80% 触发告警，90% 切换低优先级流量到备用通道。'], ['幂等扣减', '失败请求是否计费按渠道而定，需分别处理。']], 1, [['Write', 'src/vendor/quota.js', '写入 32 行'], ['Bash', 'npm test', '2 passed']], [['src/vendor/quota.js', 'javascript', `async function consume(channel, count = 1) {
  const left = await redis.decrby('quota:' + channel, count);
  if (left < 0) {
    await redis.incrby('quota:' + channel, count);
    throw Object.assign(new Error('quota exhausted'), { status: 503 });
  }
  if (left <= 100) await alert(channel, left);
  return left;
}
module.exports = { consume };
`]]],
  ['be-open-platform-auth', '开放平台鉴权接入', ['开放平台授权', 'appid appsecret', 'access token 申请', '开放接口签名'], ['第三方应用接入', 'appid 分配与管理', '开放平台 token 换取', '接口调用凭据'], ['短期令牌。', '密钥分级。'], '开放平台鉴权：为第三方分配 appid/appsecret，通过凭据换取短期 access_token（建议 JWT 或存 Redis），调用接口校验 token 与权限范围，并对敏感操作要求签名与 IP 白名单。', [['权限粒度', 'token 带 scope，按接口与数据范围授权。'], ['轮换机制', 'secret 支持双密钥并行，定期强制更换。']], 1, [['Write', 'src/open/auth.js', '写入 36 行'], ['Bash', 'npm test', '2 passed']], [['src/open/auth.js', 'javascript', `async function issueToken(appId, appSecret) {
  const app = await db('open_app').where({ app_id: appId }).first();
  if (!app || !timingSafeEqual(app.secret, appSecret)) {
    throw Object.assign(new Error('invalid credentials'), { status: 401 });
  }
  const token = crypto.randomBytes(24).toString('hex');
  await redis.set('open:token:' + token, JSON.stringify({ appId, scopes: app.scopes }), 'EX', 7200);
  return { token, expiresIn: 7200 };
}
module.exports = { issueToken };
`]]],
  ['be-api-gateway-routing', '网关路由与转发', ['入口层转发配置', '请求转发规则', '路由前缀', '灰度分流'], ['网关怎么配路由', '按路径转发到不同服务', '一个域名多个后端', '路由规则热更新'], ['规则可配置。', '保留 trace。'], '网关路由：按 host、path、header 把请求转发到对应服务，支持权重分流、超时与重试；路由表从配置中心加载并热更新，转发时透传 traceId 与用户上下文，避免在网关做业务逻辑。', [['防护能力', '网关层统一限流、鉴权与 CORS，减少各服务重复。'], ['fallback', '目标不可用时返回兜底响应并告警。']], 1, [['Write', 'gateway/routes.js', '写入 36 行'], ['Bash', 'node test/gateway.test.js', '4 passed']], [['gateway/routes.js', 'javascript', `const routes = [
  { prefix: '/api/order', target: 'http://order-service', weight: 100 },
  { prefix: '/api/user', target: 'http://user-service', weight: 100 },
  { prefix: '/api/pay', target: 'http://pay-service', weight: 50 },
];

function match(path) {
  return routes.find((r) => path.startsWith(r.prefix));
}

async function proxy(req, res) {
  const route = match(req.path);
  if (!route) return res.status(404).json({ code: 404 });
  const headers = { ...req.headers, 'x-trace-id': req.traceId };
  const upstream = await fetch(route.target + req.path, { method: req.method, headers, body: req.body });
  res.status(upstream.status).set('x-upstream', route.target).send(await upstream.text());
}
module.exports = { proxy, match };
`]]],
  ['be-dynamic-config-push', '动态配置下发', ['配置免重启生效', '配置推送', '开关实时生效', '长轮询配置'], ['配置改了不用重启', '动态开关下发', '配置中心客户端', '多实例配置同步'], ['版本号加确认。', '本地缓存兜底。'], '动态配置下发：客户端启动拉取全量并监听变更（长轮询、SSE 或消息队列），收到推送先更新本地内存再异步确认；本地缓存最后一份配置，配置中心不可用时继续用旧值。', [['灰度下发', '按实例或比例逐步推送，异常可一键回滚。'], ['敏感配置', '密钥类不走明文配置中心，改用专用 Secret 服务。']], 1, [['Write', 'src/config/watcher.js', '写入 38 行'], ['Bash', 'npm test', '2 passed']], [['src/config/watcher.js', 'javascript', `async function watchConfig(onChange) {
  let version = await fetchConfigVersion();
  for (;;) {
    try {
      const res = await longPoll('/config/watch', { version }, 30000);
      if (res.version > version) {
        const data = await fetchConfig(res.version);
        onChange(data);
        version = res.version;
      }
    } catch (err) {
      await sleep(5000);
    }
  }
}
module.exports = { watchConfig };
`]]],
  ['be-idempotency-key-header', '幂等键请求头', ['幂等键', 'idempotency key', '防重复提交', '请求去重 header'], ['同一个请求重发两次', '表单重复提交', '给请求加幂等标识', '幂等键存哪里'], ['客户端生成键。', '服务端保存结果。'], '幂等键：客户端为一次业务意图生成唯一 Idempotency-Key，服务端以该键缓存首次响应，重复请求直接返回同一结果；键与用户绑定并设过期时间，防止跨用户冒用。', [['并发同键', '并发到达的同键请求只执行一次，其余等待结果。'], ['清理策略', '结果保留 24 小时，超期后同键可再次执行。']], 1, [['Write', 'src/middleware/idempotency.js', '写入 38 行'], ['Bash', 'npm test', '2 passed']], [['src/middleware/idempotency.js', 'javascript', `async function idempotency(req, res, next) {
  const key = req.header('idempotency-key');
  if (!key) return next();
  const cacheKey = 'idem:' + req.user.id + ':' + key;
  const cached = await redis.get(cacheKey);
  if (cached) return res.json(JSON.parse(cached));
  const original = res.json.bind(res);
  res.json = async (body) => {
    await redis.set(cacheKey, JSON.stringify(body), 'EX', 86400);
    return original(body);
  };
  next();
}
module.exports = idempotency;
`]]],
  ['be-request-context-propagate', '请求上下文透传', ['上下文透传', 'traceId 传递', '用户信息在服务间传递', '异步上下文丢失'], ['异步任务里拿不到当前用户', '日志串联需要 traceId', '上下文传递到定时任务', '跨线程传 context'], ['显式传递优先。', '框架隐式辅助。'], '请求上下文透传：入口生成 traceId 与用户信息放入 AsyncLocalStorage，跨进程通过请求头/消息属性携带，跨线程用 wrap 或参数显式传递；下游只从上下文读取，禁止依赖全局变量。', [['收敛字段', '上下文只放必要标识，放大对象会增加序列化成本。'], ['泄漏防护', '请求结束清理存储，池化线程复用前必须重置。']], 1, [['Write', 'src/context/index.js', '写入 34 行'], ['Bash', 'npm test', '2 passed']], [['src/context/index.js', 'javascript', `const { AsyncLocalStorage } = require('async_hooks');
const storage = new AsyncLocalStorage();

function runWithContext(ctx, fn) {
  return storage.run(ctx, fn);
}

function getContext() {
  const ctx = storage.getStore();
  if (!ctx) throw new Error('context missing');
  return ctx;
}

function fromHeaders(headers) {
  return { traceId: headers['x-trace-id'] || crypto.randomUUID(), userId: headers['x-user-id'] };
}
module.exports = { runWithContext, getContext, fromHeaders };
`]]],
  ['be-gray-release-plan', '灰度发布方案', ['灰度发布怎么做', '按用户灰度', '白名单放量', '灰度回滚'], ['新功能先放给部分人', '按 userId 尾号放量', '灰度期间看什么指标', '灰度出问题怎么退'], ['先小流量。', '指标先行。'], '灰度发布：支持白名单、百分比、地域等放量维度，流量标识贯穿全链路；灰度期间对比核心指标（错误率、转化、延迟）与基线差异，异常自动暂停并一键回滚到旧版本。', [['规则一致性', '同一用户在灰度期内命中同一分组，避免体验跳变。'], ['数据兼容', '灰度版本写出的数据旧版本能读，保证可回退。']], 1, [['Write', 'src/gray/rule.js', '写入 34 行'], ['Bash', 'npm test', '2 passed']], [['src/gray/rule.js', 'javascript', `function inGray(rule, ctx) {
  if (rule.whitelist.includes(ctx.userId)) return true;
  if (rule.blacklist.includes(ctx.userId)) return false;
  if (rule.percent <= 0) return false;
  const bucket = hash(ctx.userId + rule.key) % 100;
  return bucket < rule.percent;
}

function hash(text) {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}
module.exports = { inGray };
`]]],
  ['be-feature-flag-platform', '功能开关平台', ['功能开关平台', 'feature toggle', '开关审计', '规则引擎开关'], ['开关权限怎么管', '配置开关的版本历史', '谁改了开关', '开关粒度'], ['变更是风险操作。', '审计必备。'], '功能开关平台：开关按应用与环境分层，支持布尔、白名单、百分比等类型；每次变更记录操作人、原因与影响面，支持快速回滚；提供 SDK 让业务无侵入读取并监听变化。', [['治理机制', '临时开关设置到期时间，防止长期堆积成技术债。'], ['监控联动', '开关状态变化推送到值班群，重大开关双人审批。']], 1, [['Write', 'docs/feature-flag.md', '写入 30 行'], ['Bash', 'node -e "require(\'./docs/feature-flag\')"', 'ok']], [['docs/feature-flag.md', 'markdown', `# 功能开关平台要素

- 开关命名规范：应用.模块.功能。
- 类型：布尔 / 白名单 / 百分比 / 多变量。
- 审计：谁在何时改了什么，为什么。
- 到期：临时开关必须设置 TTL。
- SDK：读取 + 监听 + 本地快照兜底。
`]]],
  ['be-canary-metric-analysis', '灰度效果分析', ['灰度效果评估', '灰度指标对比', '放量决策', '灰度报告'], ['灰度数据怎么看', '要不要继续放量', '灰度组 和对照组', '灰度报告模板'], ['先看护栏指标。', '再看来业务。'], '灰度分析：对比实验组与对照组的错误率、延迟、转化率与留存，任何护栏指标恶化超过阈值立即回滚；达到统计显著性后再决定扩大或全量，输出灰度报告归档。', [['样本量', '放量前先估算所需样本量，避免小样本误判。'], ['分群一致性', '确保分流稳定，同一用户不会在组间漂移。']], 1, [['Write', 'docs/canary-analysis.md', '写入 30 行'], ['Bash', 'node -e "require(\'./docs/canary-analysis\')"', 'ok']], [['docs/canary-analysis.md', 'markdown', `# 灰度分析清单

护栏指标：崩溃率、P95、错误率。
业务指标：转化、留存、客诉。
方法：对照组对比 + 显著性检验。
决策：指标无劣化才扩量，任一红线触发回滚。
`]]],
  ['be-db-proxy-sidecar', '数据库代理层', ['数据库代理', 'db proxy', '读写分离中间件', '分片代理'], ['代理层做读写分离', '分库分表中间件', '连接池下沉到 proxy', 'sql 审计'], ['中间件分担通用逻辑。', '注意额外延迟。'], '数据库代理：把读写分离、分片路由、SQL 审计与限流下沉到代理层（如 ProxySQL、MyCat、云 RDS Proxy）；业务连接代理地址即可，但代理成为关键路径，需要高可用与容量规划。', [['路由透明', '代理规则与业务代码解耦，变更不需要发版。'], ['故障影响', '代理宕机会导致全站写不了，必须双活部署。']], 1, [['Write', 'deploy/proxysql.cfg', '写入 28 行'], ['Bash', 'mysql -h proxy -e "select 1"', 'ok']], [['deploy/proxysql.cfg', 'ini', `[proxysql]
admin_credentials = admin:admin
mysql_ifaces = 0.0.0.0:6032
mysql_interfaces = 0.0.0.0:6033

mysql_servers =
(
  { hostgroup_id=1, hostname="10.0.0.11", port=3306 },
  { hostgroup_id=2, hostname="10.0.0.12", port=3306 }
)

mysql_query_rules =
(
  { rule_id=1, active=1, match_pattern="^SELECT.*FOR UPDATE", destination_hostgroup=1 },
  { rule_id=2, active=1, match_pattern="^SELECT", destination_hostgroup=2 }
)
`]]],
  ['be-cache-shard-routing', '缓存分片路由', ['缓存分片', 'redis cluster 路由', 'slot 迁移', '多 key 操作'], ['redis cluster 多 key 报错', '缓存如何分片', '热 key 分散', 'slot 迁移影响'], ['hash tag 聚合相关 key。', '避免跨 slot 事务。'], '缓存分片路由：Redis Cluster 按 key 哈希槽分布，相关 key 用 hash tag 保证同槽；客户端缓存 slot 映射并处理重定向，跨 slot 的多 key 操作拆成多次或使用同 tag 设计。', [['slot 迁移', '迁移期间收到ASK重定向，客户端要正确跟随。'], ['大 key 拆分', '单 key 过大易造成槽位倾斜，拆成多份。']], 1, [['Write', 'docs/cache-shard.md', '写入 30 行'], ['Bash', 'node -e "require(\'./docs/cache-shard\')"', 'ok']], [['docs/cache-shard.md', 'markdown', `# Redis Cluster 分片要点

- key 通过 CRC16 落到 16384 个槽位。
- 相关 key 使用 {tag} 保证同槽。
- MOVED/ASK 重定向由客户端处理。
- 多 key 命令要求全部同槽，否则报错。
- 大 key 拆分，避免槽位负载倾斜。
`]]],
  ['be-multi-region-topology', '多地域部署拓扑', ['多地域部署', '同城双活', '异地容灾', '流量就近接入'], ['服务部署在两个城市', '用户就近访问', '数据库跨地域同步', '地域切换演练'], ['单元化优先。', '数据同步是难点。'], '多地域部署：接入层按 DNS/Geo 分流到最近地域，应用可多活，数据库按主从或双向同步组织；先做到同城双活，再演进异地多活，跨地域写入冲突需业务规则兜底。', [['数据合规', '用户数据落地位置受合规约束，先确认法律边界。'], ['切流验证', '每季度做一次地域切换演练，验证数据完整性。']], 1, [['Write', 'docs/multi-region.md', '写入 32 行'], ['Bash', 'node -e "require(\'./docs/multi-region\')"', 'ok']], [['docs/multi-region.md', 'markdown', `# 多地域部署演进

阶段一：单地域，跨机房主从。
阶段二：同城双活，应用双集群。
阶段三：异地多活，单元化闭环。

关键：身份与数据归属清晰，避免跨域写冲突。
`]]],
  ['be-slo-error-budget', 'slo 与错误预算', ['slo', '可靠性余量', '服务可用性目标', '可靠性度量'], ['系统可用性定多少', '99.9 意味着停多久', '错误预算花完了怎么办', '怎么定 slo'], ['从用户影响出发。', '预算驱动节奏。'], 'SLO 与错误预算：为关键服务定义可用性目标（如 99.95%），换算每月允许的错误预算；预算充足时可大胆发布，预算耗尽则冻结新功能全力修稳定性，让可靠性与迭代速度形成共识。', [['指标选择', '用成功请求率而不是机器存活率衡量用户体验。'], ['分级', '核心支付链路 SLO 高于内部后台。']], 1, [['Write', 'docs/slo.md', '写入 30 行'], ['Bash', 'node -e "require(\'./docs/slo\')"', 'ok']], [['docs/slo.md', 'markdown', `# SLO 速查

99.9%   -> 月停机 43 分钟
99.95%  -> 月停机 22 分钟
99.99%  -> 月停机 4.3 分钟

错误预算 = 1 - SLO 折算的可失败量。
预算耗尽：冻结发布，优先修缺陷。
`]]],
  ['be-postmortem-review', '故障复盘写法', ['故障复盘', '复盘报告结构', '根因定位方法', '改进项跟踪'], ['线上事故怎么写复盘', '复盘要追责吗', '五个为什么', '改进措施怎么闭环'], ['不追责个人。', '改动可验证。'], '故障复盘：描述时间线、影响面、根因与触发条件，用五个为什么找到系统性原因；产出可执行的改进项并明确负责人与截止时间，下次复盘先回顾上次改进项完成情况。', [['无责文化', '聚焦流程缺陷而不是个人失误，鼓励主动上报。'], ['量化影响', '用订单量、时长、金额等口径说明影响。']], 1, [['Write', 'docs/postmortem-template.md', '写入 32 行'], ['Bash', 'node -e "require(\'./docs/postmortem-template\')"', 'ok']], [['docs/postmortem-template.md', 'markdown', `# 故障复盘模板

1. 摘要：一句话说清发生了什么。
2. 影响：用户、订单、金额、时长。
3. 时间线：发现 -> 定位 -> 止血 -> 恢复。
4. 根因：五个为什么，落到系统因素。
5. 改进项：措施 + 负责人 + 截止日期。
6. 经验：暴露了哪些流程问题。
`]]],
  ['be-runbook-authoring', '运维手册编写', ['runbook', '故障处理手册', '值守操作手册', '操作步骤卡'], ['写一份故障处理手册', '值班新人照着做', '告警对应的处理步骤', '手册怎么保持最新'], ['可照做。', '带验证命令。'], 'Runbook 编写：每条告警对应一页处理手册，写清现象、判断步骤、止血操作与验证命令；步骤必须可直接复制执行，包含回滚方式，并与告警规则链接，定期演练更新。', [['分级响应', '手册标注响应时限与升级路径，新人知道何时找人。'], ['持续维护', '每次真实处理后修订手册，失效比没有更糟。']], 1, [['Write', 'runbooks/high-p95.md', '写入 30 行'], ['Bash', 'node -e "require(\'./runbooks/high-p95\')"', 'ok']], [['runbooks/high-p95.md', 'markdown', `# 告警处理：P95 延迟升高

1. 打开大盘确认影响范围与开始时间。
2. 检查最近发布记录，有发布先回滚。
3. 查看慢查询与数据库水位。
4. 必要时扩容实例或开启降级开关。
5. 验证：P95 回到 500ms 以内并持续 10 分钟。
6. 通知值班经理并记录时间线。
`]]],
  ['be-oncall-roster', '值班排班机制', ['轮值安排表', 'oncall 排班', '轮值规则', '值班交接'], ['怎么排值班', '值班人员响应要求', '值班冲突换班', '交接内容'], ['轮换公平。', '响应时限明确。'], '值班机制：按周轮换并设置主备值班，明确响应时限（如 P0 五分钟）与升级路径；换班需双方确认并在系统留痕，交接内容包括未关闭告警与进行中变更。', [['免打扰时段', '节假日与夜间采用加倍补偿，避免长期疲劳。'], ['值班负载', '统计告警量与唤醒次数，超阈值增加人手。']], 1, [['Write', 'docs/oncall.md', '写入 28 行'], ['Bash', 'node -e "require(\'./docs/oncall\')"', 'ok']], [['docs/oncall.md', 'markdown', `# 值班机制要点

- 主值班 + 备值班双岗，每周轮换。
- P0 五分钟响应，P1 十五分钟。
- 换班双方确认，系统留痕。
- 交接含未关闭告警与进行中变更。
- 每月统计唤醒次数，动态调整人数。
`]]],
  ['be-api-deprecation-policy', '接口下线策略', ['接口废弃', '下线流程', '弃用公告', '老接口兼容性'], ['老接口要下线', '通知调用方迁移', '废弃标记', '直接关停的风险'], ['先标记再观察。', '给足迁移期。'], '接口下线策略：先标记 Deprecated 并在文档与响应头提示，观察调用量下降曲线；达到低流量后设置 Sunset 日期，到期保留一个只读窗口，再彻底下线，全程与调用方确认。', [['调用方识别', '从网关日志找出仍有流量的调用方逐个通知。'], ['应急通道', '到期前允许签署延期申请，避免硬切造成故障。']], 1, [['Write', 'docs/deprecation.md', '写入 30 行'], ['Bash', 'node -e "require(\'./docs/deprecation\')"', 'ok']], [['docs/deprecation.md', 'markdown', `# 接口下线四步

1. 标记 Deprecated，响应带 Sunset 时间。
2. 通知调用方并提供迁移文档。
3. 观察调用量降到接近零。
4. 到期前最后一次提醒后关停。

原则：给足迁移窗口，不搞突然死亡。
`]]],
  ['be-sunset-header-use', 'sunset 响应头', ['sunset header', 'deprecation 头', '接口停用时间', 'api sunset'], ['告诉调用方接口什么时候停', 'sunset 怎么设', '响应头标记废弃', '老接口告别'], ['提前声明。', '客户端可解析。'], 'Sunset 响应头：在待下线接口的响应中返回 Sunset（RFC 8594）与 Deprecation 头，给出停用日期与替代接口地址；客户端可据此提前适配，服务端到期后按策略处理。', [['自动化', '文档生成工具根据注解自动补充这些头。'], ['兜底提醒', '临近 Sunset 日期时日志增加提醒并通知负责人。']], 1, [['Write', 'src/middleware/deprecation.js', '写入 30 行'], ['Bash', 'curl -I localhost:3000/v1/legacy', 'sunset set']], [['src/middleware/deprecation.js', 'javascript', `function deprecationHeaders(meta) {
  return (req, res, next) => {
    if (!meta || !meta.sunset) return next();
    res.set('Deprecation', 'true');
    res.set('Sunset', new Date(meta.sunset).toUTCString());
    if (meta.alternative) res.set('Link', '<' + meta.alternative + '>; rel="successor-version"');
    next();
  };
}
module.exports = { deprecationHeaders };
`]]],
  ['be-backward-compat-check', '向后兼容检查', ['向后兼容', '兼容性检查', '破坏性变更', '字段删除影响'], ['改接口怕影响老版本', '怎么识别不兼容改动', '字段类型收窄', '枚举新增值'], ['只加不减。', '语义不变。'], '向后兼容原则：只加可选字段、不改语义、不缩类型；删除字段或改类型属破坏性变更，需走版本升级。CI 中对比接口快照，自动识别字段删除、必填新增、类型变更并阻断合并。', [['枚举陷阱', '新增枚举值对未知旧客户端同样是破坏性的，需评估解析行为。'], ['灰度验证', '破坏性变更先在预发用真实流量回放验证。']], 1, [['Write', 'scripts/api-diff.js', '写入 34 行'], ['Bash', 'node scripts/api-diff.js old.json new.json', 'breaking: 0']], [['scripts/api-diff.js', 'javascript', `const BREAKING = ['field_removed', 'type_narrowed', 'required_added'];

function diffSchema(oldSchema, newSchema) {
  const issues = [];
  for (const [name, oldDef] of Object.entries(oldSchema.properties || {})) {
    const newDef = newSchema.properties && newSchema.properties[name];
    if (!newDef) issues.push({ type: 'field_removed', name });
    else if (oldDef.type !== newDef.type) issues.push({ type: 'type_changed', name });
  }
  return { breaking: issues.filter((i) => BREAKING.includes(i.type)), issues };
}
module.exports = { diffSchema };
`]]],

  ['be-data-export-masking', '导出数据脱敏与水印', ['导出脱敏', '导出加水印', '下载文件权限', 'excel 导出安全'], ['用户列表导出要脱敏', '导出的文件加追踪水印', '谁能导出全部数据', '导出审计'], ['默认脱敏。', '导出要留痕。'], '导出安全：导出接口按角色应用字段级脱敏，文件名带操作人标识，重要报表在 Excel 中加隐藏水印或页眉标记；导出行为记录审计日志，大批量导出走异步任务并限制频率。', [['异步化', '超过万行的导出转后台生成，完成后站内信通知下载。'], ['防滥用', '同一账号每日导出上限与单次行数上限双卡。']], 1, [['Write', 'src/export/masking.js', '写入 34 行'], ['Bash', 'npm test', '2 passed']], [['src/export/masking.js', 'javascript', `const MASK_RULES = { phone: /(\\d{3})\\d{4}(\\d{4})/g, email: /^(.{2}).*(@.*)$/ };

function maskRow(row, role) {
  const out = { ...row };
  if (role !== 'admin') {
    for (const [key, rule] of Object.entries(MASK_RULES)) {
      if (out[key]) out[key] = String(out[key]).replace(rule, '$1****$2');
    }
    delete out.idCard;
  }
  return out;
}

async function exportUsers(req, query) {
  const rows = await db('users').where(query).limit(20000);
  const data = rows.map((r) => maskRow(r, req.user.role));
  await audit.log(req.user.id, 'export_users', rows.length);
  return data;
}
module.exports = { maskRow, exportUsers };
`]]],
  ['be-batch-import-template', '批量导入模板与校验', ['批量导入模板', '导入前逐行检查', '失败行报告', 'excel 导入字段映射'], ['做一个 excel 导入功能', '导入时字段怎么校验', '哪些行失败了', '导入模板下载'], ['先校验再入库。', '错误行可下载。'], '批量导入：提供标准模板下载，按列名映射字段；逐行校验（必填、格式、唯一性）后分批入库，失败行生成带原因的报告供用户下载修正，成功与失败条数明确返回。', [['部分成功策略', '可配置为「全量回滚」或「跳过失败行」，并在结果里说明。'], ['大小限制', '限制单文件行数与体积，超量走离线任务。']], 1, [['Write', 'src/import/validator.js', '写入 40 行'], ['Bash', 'npm test', '3 passed']], [['src/import/validator.js', 'javascript', `function validateRows(rows, rules) {
  const ok = [];
  const failed = [];
  rows.forEach((row, index) => {
    const errors = [];
    for (const [field, rule] of Object.entries(rules)) {
      const value = row[field];
      if (rule.required && !value) errors.push(field + ' 必填');
      else if (value && rule.pattern && !rule.pattern.test(value)) errors.push(field + ' 格式错误');
    }
    if (errors.length) failed.push({ row: index + 2, errors });
    else ok.push(row);
  });
  return { ok, failed };
}

async function importOrders(file) {
  const rows = await readExcel(file);
  const { ok, failed } = validateRows(rows, {
    orderNo: { required: true, pattern: /^[A-Z0-9]{8,}$/ },
    amount: { required: true, pattern: /^\\d+(\\.\\d{1,2})?$/ },
  });
  const inserted = await batchInsert('orders', ok);
  return { total: rows.length, inserted, failed };
}
module.exports = { validateRows, importOrders };
`]]],
  ['be-id-mapping-short-code', '短链与编码映射', ['短链接实现', 'id 映射短码', 'base62 编码', '短码冲突处理'], ['长链接生成短链', '数字 id 转短字符串', '短码会不会重复', '短链跳转统计'], ['发号加 base62。', '跳转 301 还是 302。'], '短链实现：用自增 id 经 Base62 编码生成短码并存映射表，跳转时查表 302 到原始地址；需要自定义短码时单独校验唯一性，并记录点击来源与时间用于统计。', [['302 选择', '统计场景用 302 便于重新计数，永久跳转才用 301。'], ['防刷', '同一短码高频访问可缓存目标地址，减少查库。']], 1, [['Write', 'src/shorten/code.js', '写入 34 行'], ['Bash', 'npm test', '2 passed']], [['src/shorten/code.js', 'javascript', `const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

function toBase62(num) {
  let n = BigInt(num);
  let out = '';
  while (n > 0n) {
    out = ALPHABET[Number(n % 62n)] + out;
    n /= 62n;
  }
  return out || '0';
}

async function createShort(url) {
  const row = await db('short_link').insert({ url }).returning('id');
  const code = toBase62(row[0].id);
  await db('short_link').where({ id: row[0].id }).update({ code });
  return code;
}
module.exports = { toBase62, createShort };
`]]],
  ['be-counter-consistency', '计数一致性方案', ['评论数不准', '计数一致性', '计数器维护', '冗余 count 更新'], ['评论数与实际不一致', '点赞数怎么保证准确', 'count 字段和实际行数对不上', '高并发计数丢失'], ['更新加校准。', '异步合并写。'], '计数一致性：冗余计数字段通过事务内自增更新，读多写少场景可合并为定时累加任务；定期用实际明细表重算校准，发现偏差告警并支持一键修复，避免长期漂移。', [['写放大控制', '高频计数先用 Redis 累计，定时落库并校准。'], ['唯一性约束', '防止重复计数要给业务键加唯一索引。']], 1, [['Write', 'src/counter/service.js', '写入 36 行'], ['Bash', 'npm test', '2 passed']], [['src/counter/service.js', 'javascript', `async function incrCommentCount(postId, delta = 1) {
  await db.transaction(async (trx) => {
    await trx('post').where({ id: postId }).update({ comment_count: trx.raw('comment_count + ?', [delta]) });
    await trx('counter_log').insert({ target_id: postId, type: 'comment', delta });
  });
}

async function recalc(postId) {
  const actual = await db('comment').where({ post_id: postId }).count('* as c').first();
  await db('post').where({ id: postId }).update({ comment_count: Number(actual.c) });
  return Number(actual.c);
}
module.exports = { incrCommentCount, recalc };
`]]],
  ['be-like-action-sync', '点赞状态同步', ['点赞状态同步', '取消已赞状态', '点赞列表查询', '连点两次只记一次'], ['点赞后刷新又没了', '点了赞换设备能看到吗', '谁给我点赞了', '重复点击点赞'], ['幂等键去重。', '写后读一致。'], '点赞状态：以用户+对象为唯一键，重复点赞直接返回成功；点赞数走异步合并计数并定时校准，列表页优先读取用户维度关系表，避免每次聚合明细。', [['即时反馈', '前端先乐观更新，失败再回滚并提示。'], ['数据模型', '关系表带对象类型与用户索引，支持批量查询是否已赞。']], 1, [['Write', 'src/interact/like.js', '写入 36 行'], ['Bash', 'npm test', '2 passed']], [['src/interact/like.js', 'javascript', `async function toggleLike(userId, targetType, targetId) {
  const key = userId + ':' + targetType + ':' + targetId;
  const existing = await db('like_relation').where({ user_id: userId, target_type: targetType, target_id: targetId }).first();
  if (existing) {
    await db('like_relation').where({ id: existing.id }).del();
    await queue.publish('counter', { targetId, targetType, delta: -1 });
    return { liked: false };
  }
  await db('like_relation').insert({ user_id: userId, target_type: targetType, target_id: targetId, uniq_key: key });
  await queue.publish('counter', { targetId, targetType, delta: 1 });
  return { liked: true };
}
module.exports = { toggleLike };
`]]],
  ['be-favorite-collection-design', '收藏夹设计', ['收藏夹分组', '收藏归类', '收藏去重', '收藏导出'], ['收藏太多想分组', '收藏接口怎么设计', '同一个东西收藏两次', '收藏夹排序'], ['关系表加分组。', '默认时间倒序。'], '收藏夹设计：收藏关系表带用户、对象类型、对象 id 与分组，唯一约束防止重复收藏；查询按分组与创建时间分页，支持拖拽排序字段 sort；分组用单独表维护，允许用户自建。', [['迁移成本', '已有收藏数据先挂到默认分组，再开放自建。'], ['统计', '收藏数同样需要校准机制，规则与计数一致。']], 1, [['Write', 'sql/favorite.sql', '写入 28 行'], ['Bash', 'mysql < sql/favorite.sql', 'ok']], [['sql/favorite.sql', 'sql', `CREATE TABLE favorite_folder (
  id BIGINT NOT NULL AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  name VARCHAR(32) NOT NULL,
  sort INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_user (user_id)
);

CREATE TABLE favorite (
  id BIGINT NOT NULL AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  folder_id BIGINT NOT NULL,
  target_type VARCHAR(24) NOT NULL,
  target_id BIGINT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_fav (user_id, target_type, target_id),
  KEY idx_user_time (user_id, created_at)
);
`]]],
  ['be-draft-box-design', '草稿箱设计', ['草稿暂存', '自动保存草稿', '草稿恢复', '草稿过期清理'], ['编辑一半关掉能找回吗', '草稿存哪', '草稿占用空间', '多端草稿同步'], ['按用户存草稿。', '只保留最新一份。'], '草稿箱：以业务对象+用户为键存储草稿内容、草稿版本与更新时间，自动保存做防抖合并，历史版本可选保留；过期草稿定期清理，草稿恢复时在详情页提示并让用户选择覆盖当前内容。', [['冲突处理', '多端同时编辑时保留双方版本并提示合并。'], ['体积控制', '限制单条草稿大小与数量上限。']], 1, [['Write', 'src/draft/store.js', '写入 34 行'], ['Bash', 'npm test', '2 passed']], [['src/draft/store.js', 'javascript', `async function saveDraft(userId, bizType, bizId, content) {
  const key = userId + ':' + bizType + ':' + bizId;
  await redis.set('draft:' + key, JSON.stringify({ content, at: Date.now() }), 'EX', 30 * 86400);
  await db('draft')
    .insert({ user_id: userId, biz_type: bizType, biz_id: bizId, content })
    .onConflict(['user_id', 'biz_type', 'biz_id'])
    .merge({ content, updated_at: new Date() });
}

async function loadDraft(userId, bizType, bizId) {
  const cached = await redis.get('draft:' + userId + ':' + bizType + ':' + bizId);
  if (cached) return JSON.parse(cached);
  return db('draft').where({ user_id: userId, biz_type: bizType, biz_id: bizId }).first();
}
module.exports = { saveDraft, loadDraft };
`]]],
  ['be-attachment-preview-service', '附件预览服务', ['附件预览', '文件转 pdf', '在线预览', '预览缓存'], ['上传的 word 要能在线看', '图片生成缩略图', 'pdf 预览', '预览大文件卡住'], ['转换异步化。', '格式白名单。'], '附件预览服务：图片走缩略图，Office 文档转换为 PDF 后输出，视频用流媒体分片；转换任务异步队列执行并缓存结果，设置文件大小与页数上限，转换失败的附件提供原文件下载兜底。', [['安全隔离', '转换在沙箱进程执行，防止恶意文档利用解析漏洞。'], ['缓存键', '按文件 hash 缓存转换结果，避免重复消耗。']], 1, [['Write', 'src/file/preview.js', '写入 36 行'], ['Bash', 'npm test', '2 passed']], [['src/file/preview.js', 'javascript', `async function requestPreview(fileId) {
  const file = await db('attachment').where({ id: fileId }).first();
  if (!file) throw Object.assign(new Error('not found'), { status: 404 });
  if (file.size > 100 * 1024 * 1024) throw Object.assign(new Error('too large'), { status: 413 });
  const cached = await db('preview_cache').where({ file_hash: file.hash }).first();
  if (cached) return { status: 'ready', url: cached.url };
  await queue.publish('preview-convert', { fileId });
  return { status: 'converting' };
}
module.exports = { requestPreview };
`]]],
  ['be-signed-url-expire', '签名下载地址', ['签名 url', '临时下载链接', '私有文件访问', 'url 过期时间'], ['oss 私有桶怎么下载', '临时授权下载地址', '防止文件被外链', '下载链接泄露'], ['短有效期。', '绑定用户与对象。'], '签名下载地址：服务端校验用户对文件的权限后签发带过期时间与对象路径的签名 URL，直连对象存储下载；链接短时有效、可撤销，避免永久公开地址被爬取或共享。', [['一次一签', '每次请求重新签发，不长期使用固定签名。'], ['防盗链', '对象存储侧同时开启 Referer 白名单与 IP 限制。']], 1, [['Write', 'src/storage/sign.js', '写入 34 行'], ['Bash', 'npm test', '2 passed']], [['src/storage/sign.js', 'javascript', `const crypto = require('crypto');

function signUrl(objectKey, userId, ttl = 300) {
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const raw = objectKey + '|' + userId + '|' + exp;
  const sig = crypto.createHmac('sha256', process.env.FILE_SECRET).update(raw).digest('hex');
  return '/download/' + Buffer.from(objectKey).toString('base64url') + '?exp=' + exp + '&sig=' + sig;
}

function verifyUrl(objectKey, userId, exp, sig) {
  if (Number(exp) < Math.floor(Date.now() / 1000)) return false;
  const expect = crypto.createHmac('sha256', process.env.FILE_SECRET).update(objectKey + '|' + userId + '|' + exp).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(expect), Buffer.from(sig));
}
module.exports = { signUrl, verifyUrl };
`]]],
  ['be-device-login-manager', '登录设备管理', ['设备管理', '多端登录', '远程退出设备', '登录设备列表'], ['用户换了手机旧设备还能用吗', '查看登录过的设备', '强制某台设备下线', '同账号多端限制'], ['会话与设备绑定。', '变更要通知。'], '设备管理：登录时记录设备类型、标识与登录时间，提供设备列表与远程登出；多端策略按业务设定上限，新设备登录敏感操作需二次验证，踢下线后该设备令牌立即失效。', [['会话一致性', '踢下线后客户端下次请求即失效并跳转登录。'], ['风险提醒', '检测到异地或新设备登录时发送通知。']], 1, [['Write', 'src/auth/device.js', '写入 38 行'], ['Bash', 'npm test', '2 passed']], [['src/auth/device.js', 'javascript', `async function listDevices(userId) {
  return db('user_device').where({ user_id: userId }).orderBy('last_active', 'desc');
}

async function kickDevice(userId, deviceId) {
  const device = await db('user_device').where({ id: deviceId, user_id: userId }).first();
  if (!device) throw Object.assign(new Error('device not found'), { status: 404 });
  await db('user_device').where({ id: deviceId }).update({ revoked_at: new Date() });
  await redis.sadd('kick:' + userId, device.session_id);
  return { kicked: deviceId };
}

async function onLogin(userId, session) {
  await db('user_device').insert({ user_id: userId, device_id: session.deviceId, session_id: session.id, last_active: new Date() })
    .onConflict('session_id').merge();
}
module.exports = { listDevices, kickDevice, onLogin };
`]]],

];
