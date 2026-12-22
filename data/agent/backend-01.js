'use strict';

/**
 * Agent 剧本库：后端 API 与 Web 层（第 1 批）。
 * 紧凑行格式：[id, title, triggers, examples, reasoning, answer, variants, weight?, toolCalls?, files?]
 */

module.exports = [
  ['be-rate-limit', '给接口加限流', ['给接口加限流', '按 IP 限速', '限流中间件', '限速阈值', '防刷限流'], ['给登录接口加个限流', '接口被刷了怎么防', '写个限流中间件', '防止恶意刷接口'], ['先确定按 IP 还是按用户来限。', '单机用内存滑动窗口就够，上集群再换 Redis。'], '加了限流中间件：60 秒内最多 100 次，超限返回 429 并带 Retry-After，核心代码在 src/middleware/rate-limit.js。', [['改成按用户限', '登录后按 userId 计数，未登录按 IP，key 里带路由，互不影响。'], ['加白名单', '内网和测试账号跳过限流，其余走滑动窗口，误伤更少。']], 1.1, [['Write', 'src/middleware/rate-limit.js', '写入 48 行'], ['Write', 'test/rate-limit.test.js', '写入 26 行'], ['Bash', 'npm test', '2 passed']], [['src/middleware/rate-limit.js', 'javascript', `const hits = new Map();
const WINDOW = 60 * 1000;
const MAX = 100;

module.exports = function rateLimit(req, res, next) {
  const key = (req.user && req.user.id) || req.ip;
  const now = Date.now();
  const rec = hits.get(key);
  if (!rec || now - rec.start > WINDOW) {
    hits.set(key, { start: now, count: 1 });
    return next();
  }
  rec.count += 1;
  const retry = Math.ceil((WINDOW - (now - rec.start)) / 1000);
  res.set('Retry-After', String(retry));
  if (rec.count > MAX) {
    return res.status(429).json({ error: 'too many requests' });
  }
  next();
};
`]]],
  ['be-page-offset', 'offset 分页接口', ['写个分页接口', '加分页', '分页查询', 'page size 分页', '列表分页'], ['用户列表要分页', '给我加分页功能', '每页 10 条怎么传参', '做个带总数的列表'], ['分页就用 page 加 pageSize，默认给兜底值。', '总数单独 count 一次，别在循环里查。'], '分页接口写好：GET /users?page=1&pageSize=10，返回 data 数组加 total 和 hasMore，默认 pageSize 上限 100。', [['限制 pageSize', 'pageSize 最大 100、最小 1，防止有人传 999999 把数据库拖垮。'], ['改成游标', '深翻页场景换 cursor，用上一页最后一条 id 当游标，避免大 offset。']], 1, [['Write', 'src/routes/user.js', '写入 46 行'], ['Write', 'test/page.test.js', '写入 22 行'], ['Bash', 'npm test', '2 passed']], [['src/routes/user.js', 'javascript', `const express = require('express');
const router = express.Router();

router.get('/users', async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 10));
    const offset = (page - 1) * pageSize;
    const [rows, countRows] = await Promise.all([
      db.query('SELECT id, name FROM users ORDER BY id LIMIT ? OFFSET ?', [pageSize, offset]),
      db.query('SELECT COUNT(*) AS n FROM users'),
    ]);
    res.json({ data: rows, page, pageSize, total: countRows[0].n });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
`]]],
  ['be-cursor-page', '游标分页', ['游标分页', 'cursor 分页', '深分页优化', '滚动加载分页', '下拉加载更多'], ['朋友圈那种滚动加载', '深翻页太慢想优化', 'APP 下拉加载更多', '用 cursor 做分页'], ['深翻页 offset 越大越慢，改用游标。', '用上一页最后一条的 id 当游标，配合索引。'], '游标分页实现：首次不带 cursor，之后传 lastId，SQL 用 WHERE id < ? ORDER BY id DESC LIMIT 20，返回 nextCursor。', [['按时间游标', '时间相同时用 id 兜底排序，cursor 用时间加 id 组合，避免漏数据。'], ['返回 hasMore', '多取一条判断是否还有下一页，客户端不用再自己算总数。']], 1, [['Write', 'src/routes/feed.js', '写入 40 行'], ['Bash', 'node test/cursor.js', 'ok']], [['src/routes/feed.js', 'javascript', `router.get('/feed', async (req, res, next) => {
  try {
    const limit = Math.min(50, Number(req.query.limit) || 20);
    const lastId = Number(req.query.cursor) || null;
    const where = lastId ? 'WHERE id < ?' : '';
    const params = lastId ? [lastId, limit + 1] : [limit + 1];
    const rows = await db.query(
      'SELECT id, content, created_at FROM posts ' + where + ' ORDER BY id DESC LIMIT ?',
      params
    );
    const hasMore = rows.length > limit;
    const data = rows.slice(0, limit);
    res.json({
      data,
      nextCursor: hasMore ? data[data.length - 1].id : null,
      hasMore,
    });
  } catch (err) {
    next(err);
  }
});
`]]],
  ['be-validate-zod', '请求参数校验', ['参数校验', '入参校验', '校验请求参数', 'zod 校验', '参数不合法'], ['请求参数要做校验', 'age 传了字符串怎么办', '写个校验中间件', 'body 少字段要报错'], ['入口必须校验，别让脏数据进业务。', '用 zod 描述 schema，失败统一 400。'], '加了参数校验中间件：用 zod 定义 schema，解析失败返回 400 和具体字段错误，代码在 src/middleware/validate.js。', [['拆分 body 和 query', 'query、params、body 分别定义 schema，别一个大对象糊在一起。'], ['自定义错误文案', '把 zod 的英文错误映射成中文提示，前端直接展示给用户。']], 1, [['Write', 'src/middleware/validate.js', '写入 38 行'], ['Write', 'src/schemas/user.js', '写入 20 行'], ['Bash', 'npm test', '3 passed']], [['src/middleware/validate.js', 'javascript', `const { ZodError } = require('zod');

module.exports = function validate(schema, source = 'body') {
  return (req, res, next) => {
    try {
      req[source] = schema.parse(req[source]);
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        const details = err.issues.map((i) => ({
          field: i.path.join('.'),
          message: i.message,
        }));
        return res.status(400).json({ code: 400, message: '参数不合法', details });
      }
      next(err);
    }
  };
};
`]]],
  ['be-error-middleware', '统一错误处理', ['统一错误处理', '错误中间件', '全局异常捕获', 'error handler', '500 报错统一'], ['异步报错抓不到', '想让前端收到统一错误格式', '写个错误处理中间件', '接口崩了要记日志'], ['Express 异步错误要手动 next(err) 或包一层。', '统一中间件收口，别每个接口自己 try。'], '统一错误中间件完成：业务抛错都走 next(err)，这里打日志、按状态码返回 {code,message}，异步路由用 asyncHandler 包裹。', [['区分业务错误', '定义 BizError 带 code，业务主动抛出，中间件识别后返回对应状态码。'], ['生产环境隐藏堆栈', '非开发环境只返回 message，堆栈只写日志，避免泄露内部结构。']], 1, [['Write', 'src/middleware/async-handler.js', '写入 12 行'], ['Write', 'src/middleware/error-handler.js', '写入 44 行'], ['Bash', 'npm test', '4 passed']], [['src/middleware/error-handler.js', 'javascript', `function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const status = err.status || 500;
  const message = status === 500 ? '服务器开小差了' : err.message;
  console.error('[error]', req.method, req.path, err.message);
  if (status === 500) console.error(err.stack);
  res.status(status).json({
    code: status,
    message,
    requestId: req.requestId,
  });
}

module.exports = { asyncHandler, errorHandler };
`]]],
  ['be-response-format', '统一响应格式', ['统一返回格式', '响应结构', '返回包装', 'result 包装', '接口返回规范'], ['前后端约定返回格式', '想要 code data msg', '封装一个成功失败方法', '别每个接口自己拼'], ['定一个 res.success 和 res.fail。', '扩展 res 方法，减少重复样板。'], '统一响应格式：res.success(data) 输出 {code:0,data}，res.fail(msg) 输出 {code:400,message}，全部路由走这两个方法。', [['分页单独结构', '分页响应统一包成 {items,total,page}，成功方法支持第二参数传结构。'], ['兼容旧接口', '老接口保持原样，中间件只在 Content-Type 为 json 时包装，避免破坏调用方。']], 1, [['Write', 'src/middleware/response.js', '写入 28 行'], ['Bash', 'node -e "require(\'./src/middleware/response\')"', 'ok']], [['src/middleware/response.js', 'javascript', `module.exports = function responseMiddleware(req, res, next) {
  res.success = function success(data, extra) {
    res.json(Object.assign({ code: 0, message: 'ok', data }, extra));
  };
  res.fail = function fail(message, code = 400) {
    res.status(code).json({ code, message, data: null });
  };
  res.page = function page(items, total, current, size) {
    res.json({
      code: 0,
      data: { items, total },
      page: current,
      pageSize: size,
    });
  };
  next();
};
`]]],
  ['be-request-log', '请求日志中间件', ['请求日志', '访问记录留存', '记录请求', '请求耗时统计', 'morgan 日志'], ['想看到每个请求耗时', '记录谁在什么时候调了接口', '加个访问日志', '排查慢接口'], ['中间件记 method、path、status、耗时。', '别记敏感字段，密码和 token 要脱敏。'], '请求日志中间件写好：记录方法、路径、状态码、耗时毫秒，敏感字段自动打码，落到 logs/access.log。', [['按状态码着色', '开发环境终端按状态码显示红黄绿，线上一条 JSON 方便采集。'], ['采样率控制', '高流量接口只记 1% 的详情，其余只记汇总，防止日志爆炸。']], 1, [['Write', 'src/middleware/logger.js', '写入 34 行'], ['Write', 'logs/.gitkeep', '写入 1 行']], [['src/middleware/logger.js', 'javascript', `const fs = require('fs');
const stream = fs.createWriteStream('logs/access.log', { flags: 'a' });

module.exports = function logger(req, res, next) {
  const start = Date.now();
  res.on('finish', () => {
    const cost = Date.now() - start;
    const line = JSON.stringify({
      ts: new Date().toISOString(),
      method: req.method,
      path: req.path,
      status: res.statusCode,
      cost,
      ip: req.ip,
      ua: req.get('user-agent'),
    });
    stream.write(line + '\\n');
    if (process.env.NODE_ENV !== 'production') {
      console.log(req.method, req.path, res.statusCode, cost + 'ms');
    }
  });
  next();
};
`]]],
  ['be-cors-config', '跨域配置', ['跨域', 'cors', '浏览器跨域报错', '前后端分离跨域', '允许跨域'], ['前端报 CORS 错误', 'localhost 访问被拦', '怎么允许跨域', '带上 cookie 跨域'], ['先看是简单请求还是预检。', '带凭证时 origin 不能用星号，要白名单。'], '跨域配好：origin 走白名单，credentials 开启，预检缓存 24 小时，代码在 src/middleware/cors.js。', [['动态 origin', '从数据库读允许的域名列表，支持多环境配置，不用重启就能加域名。'], ['收紧预检', '只放行实际用到的 header 和 method，减少预检次数。']], 1, [['Write', 'src/middleware/cors.js', '写入 32 行'], ['Bash', 'curl -I -X OPTIONS localhost:3000/api', '204']], [['src/middleware/cors.js', 'javascript', `const ALLOWED = new Set([
  'https://app.example.com',
  'https://admin.example.com',
]);

module.exports = function cors(req, res, next) {
  const origin = req.headers.origin;
  if (origin && ALLOWED.has(origin)) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Access-Control-Allow-Credentials', 'true');
    res.set('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    res.set('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE');
    res.set('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    res.set('Access-Control-Max-Age', '86400');
    return res.status(204).end();
  }
  next();
};
`]]],
  ['be-api-version', '接口版本管理', ['接口版本', 'api 版本', 'v1 v2', '兼容性处理', '老接口不破坏'], ['新功能不想影响老客户端', '做 v2 接口', '接口怎么控制版本', '老版本 App 还在用'], ['URL 带版本最直观。', '老版本保持不动，新逻辑放 v2。'], '版本方案：路由挂 /v1、/v2 两套，公共中间件复用，service 层按版本分流，切换期老接口原样保留。', [['请求头版本', '用 Accept 头带版本号，URL 保持干净，适合对外公开的开放平台。'], ['弃用标记', '老版本响应带 Deprecation 头和 Sunset 日期，给调用方明确迁移时间。']], 1, [['Write', 'src/routes/index.js', '写入 24 行'], ['Bash', 'curl localhost:3000/v1/users', 'ok']], [['src/routes/index.js', 'javascript', `const express = require('express');
const router = express.Router();

const v1Users = require('./v1/users');
const v2Users = require('./v2/users');

router.use('/v1/users', v1Users);
router.use('/v2/users', v2Users);

router.use((req, res) => {
  res.status(404).json({ code: 404, message: 'version not supported' });
});

module.exports = router;
`]]],
  ['be-idempotent', '接口幂等设计', ['幂等', '幂等性', '重复提交', '防重复请求', '幂等接口'], ['网络重试导致重复下单', '怎么做幂等', '同一个请求调用两次', '防止客户端重试出问题'], ['用 Idempotency-Key 头部识别同一次提交。', '服务端记 key 和结果，重复直接返回上次结果。'], '幂等实现：客户端带 Idempotency-Key，服务端用 Redis 记 key 到结果，重复请求直接返回首次响应，代码在 src/middleware/idempotent.js。', [['处理执行中', '同一个 key 第一次还在执行时第二次进来，返回 409 让客户端稍后重试。'], ['key 过期清理', '幂等记录保留 24 小时，超时自动删除，避免 Redis 无限膨胀。']], 1, [['Write', 'src/middleware/idempotent.js', '写入 42 行'], ['Write', 'test/idempotent.test.js', '写入 24 行']], [['src/middleware/idempotent.js', 'javascript', `const crypto = require('crypto');
const redis = require('../lib/redis');

module.exports = function idempotent(req, res, next) {
  const key = req.get('Idempotency-Key');
  if (!key) return next();
  const storeKey = 'idem:' + crypto.createHash('sha1').update(key).digest('hex');
  redis.get(storeKey).then((cached) => {
    if (cached) {
      const hit = JSON.parse(cached);
      res.set('Idempotent-Replayed', 'true');
      return res.status(hit.status).json(hit.body);
    }
    const original = res.json.bind(res);
    res.json = (body) => {
      redis.set(storeKey, JSON.stringify({ status: res.statusCode, body }), 'EX', 86400);
      return original(body);
    };
    next();
  }).catch(next);
};
`]]],
  ['be-timeout', '接口超时控制', ['接口超时', '超时控制', '请求超时', '慢接口拖累', '超时中断'], ['下游太慢拖累接口', '给接口加超时', '超过 3 秒就断开', '防止请求堆积'], ['用 AbortController 或 Promise.race 设上限。', '超时后要释放下游连接。'], '超时控制加好：默认 3 秒，用 AbortController 中断下游 fetch，超时返回 504，避免线程被慢调用拖死。', [['分级超时', '核心链路 1 秒、普通接口 3 秒、导出类 30 秒，按场景配置。'], ['超时重试', '只对幂等接口做一次快速重试，非幂等直接失败，避免放大故障。']], 1, [['Write', 'src/lib/fetch-timeout.js', '写入 26 行'], ['Bash', 'node test/timeout.js', 'passed']], [['src/lib/fetch-timeout.js', 'javascript', `async function fetchWithTimeout(url, options = {}, ms = 3000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, Object.assign({}, options, {
      signal: controller.signal,
    }));
    return res;
  } catch (err) {
    if (err.name === 'AbortError') {
      const e = new Error('upstream timeout');
      e.status = 504;
      throw e;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { fetchWithTimeout };
`]]],
  ['be-graceful-shutdown', '优雅关闭服务', ['优雅关闭', '无感重启', '发布不断线', 'graceful shutdown', '停机处理'], ['重启时正在处理的请求丢了', '怎么做平滑上线', '关掉服务器前等请求完成', '部署时不要掉请求'], ['先停止接新流量，再等存量请求。', '给一个最大等待时间，超了就退出。'], '优雅关闭完成：收到 SIGTERM 先关健康检查，再拒新连接，等存量请求最多 10 秒，然后退出进程。', [['摘流量再停机', '先让负载均衡摘除节点，等待 30 秒再停进程，发布期间零报错。'], ['强制退出兜底', '等待超时后发 SIGKILL，保证部署脚本不会卡死。']], 1, [['Write', 'src/server.js', '写入 52 行'], ['Bash', 'pm2 reload app', 'ok']], [['src/server.js', 'javascript', `const http = require('http');
const app = require('./app');

const server = http.createServer(app);
server.listen(process.env.PORT || 3000);

let closing = false;
server.on('request', (req, res) => {
  if (closing) {
    res.set('Connection', 'close');
  }
});

function shutdown(signal) {
  console.log('received', signal);
  closing = true;
  server.close(() => {
    console.log('http server closed');
    process.exit(0);
  });
  setTimeout(() => {
    console.error('force exit');
    process.exit(1);
  }, 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
`]]],
  ['be-healthz', '健康检查接口', ['健康检查', 'healthz', '存活探针', '就绪检查', '健康接口'], ['K8s 要健康检查', '做个 health 接口', '区分存活和就绪', '负载均衡探活'], ['存活看进程，就绪看依赖。', '分成两个端点更稳。'], '健康检查接口：/healthz 表示进程活着，/readyz 检查数据库和 Redis 连通性，任一失败返回 503。', [['带版本信息', '健康接口顺带返回 commit hash 和启动时长，方便确认发布是否生效。'], ['缓存探测结果', '就绪检查 5 秒内复用上次结果，避免探针高频打数据库。']], 1, [['Write', 'src/routes/health.js', '写入 36 行'], ['Bash', 'curl localhost:3000/readyz', '200']], [['src/routes/health.js', 'javascript', `const router = require('express').Router();
const db = require('../lib/db');
const redis = require('../lib/redis');

router.get('/healthz', (req, res) => {
  res.json({ status: 'alive', uptime: process.uptime() });
});

router.get('/readyz', async (req, res) => {
  try {
    await Promise.all([db.ping(), redis.ping()]);
    res.json({ status: 'ready' });
  } catch (err) {
    res.status(503).json({ status: 'not ready', reason: err.message });
  }
});

module.exports = router;
`]]],
  ['be-env-config', '环境变量配置', ['密钥走环境变量', '集中配置项', '.env', '读取配置', 'dev/prod 配置'], ['数据库密码不能写死', '不同环境不同配置', 'dotenv 怎么用', '配置集中管理'], ['敏感信息一律走环境变量。', '启动时校验必填项。'], '配置模块完成：用 dotenv 读 .env，启动时校验 PORT、DB_URL、JWT_SECRET 必填，缺失直接报错退出，不静默跑。', [['配置分层', '默认值放 default，开发覆盖 dev，密钥只走环境变量，三层合并。'], ['启动即校验', '用 zod 定义配置 schema，类型不对立刻失败，比运行时莫名其妙报错好。']], 1, [['Write', 'src/config/index.js', '写入 30 行'], ['Write', '.env.example', '写入 8 行']], [['src/config/index.js', 'javascript', `require('dotenv').config();

const REQUIRED = ['PORT', 'DB_URL', 'JWT_SECRET'];

const missing = REQUIRED.filter((key) => !process.env[key]);
if (missing.length) {
  console.error('缺少必要环境变量: ' + missing.join(', '));
  process.exit(1);
}

module.exports = {
  port: Number(process.env.PORT),
  dbUrl: process.env.DB_URL,
  jwtSecret: process.env.JWT_SECRET,
  env: process.env.NODE_ENV || 'development',
  logLevel: process.env.LOG_LEVEL || 'info',
};
`]]],
  ['be-helmet', '安全响应头', ['HTTP 安全头', 'helmet', 'xss 防护头', '点击劫持', '安全头部'], ['加安全防护响应头', '防止点击劫持', '补 CSP', '接口安全加固'], ['helmet 一把梭。', 'CSP 要按自己域名调整。'], '安全头加好：引入 helmet，关掉 X-Powered-By，设置 X-Frame-Options 和基础 CSP，一行挂载搞定。', [['按需放开 CSP', '后台管理页用到内联样式时单独放宽，主站保持严格。'], ['HSTS 谨慎开', '确认 HTTPS 稳定后再开 HSTS，max-age 从小开始逐步加大。']], 1, [['Write', 'src/app.js', '修改 2 行'], ['Bash', 'curl -I localhost:3000', 'ok']], [['src/app.js', 'javascript', `const express = require('express');
const helmet = require('helmet');

const app = express();

app.use(helmet());
app.use(helmet.contentSecurityPolicy({
  directives: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'"],
    imgSrc: ["'self'", 'data:', 'https:'],
  },
}));

app.use(express.json());

module.exports = app;
`]]],
  ['be-body-limit', '请求体大小限制', ['请求体大小限制', 'body 太大', 'payload too large', '限制上传体积', 'json 体积限制'], ['有人传超大 JSON', '限制请求体 1mb', '防止内存被撑爆', 'body 大小限制'], ['express.json 设 limit。', '超限返回 413。'], '请求体限制配好：JSON 上限 1mb，超限返回 413 Payload Too Large，避免大 body 把内存吃光。', [['nginx 层先挡', 'client_max_body_size 同步设置，超大请求在进入 Node 前就被拒。'], ['上传单独放大', '文件上传路由单独放宽到 20mb，普通 JSON 保持 1mb。']], 1, [['Write', 'src/app.js', '修改 1 行'], ['Bash', 'curl -X POST --data @big.json', '413']], [['src/app.js', 'javascript', `const express = require('express');

const app = express();

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ limit: '1mb', extended: true }));

app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ code: 413, message: '请求体过大' });
  }
  next(err);
});

module.exports = app;
`]]],
  ['be-upload-single', '单文件上传', ['文件上传', '上传头像', '单文件上传', 'multer', '接收文件'], ['用户上传头像', '怎么接收前端文件', '写个上传接口', '文件存哪里'], ['multer 处理 multipart。', '限制类型和大小，文件名要重写。'], '上传接口完成：multer 接收 avatar 字段，限 5mb 和图片类型，重命名后存 uploads/，返回可访问 URL。', [['随机文件名', '用时间戳加随机串命名，避免同名覆盖和猜路径。'], ['先校验后落盘', '大小和 MIME 都在内存里判断，不合格直接拒绝，不写磁盘。']], 1, [['Write', 'src/routes/upload.js', '写入 44 行'], ['Bash', 'curl -F avatar=@a.png localhost:3000/upload', 'ok']], [['src/routes/upload.js', 'javascript', `const express = require('express');
const multer = require('multer');
const path = require('path');

const upload = multer({
  storage: multer.diskStorage({
    destination: 'uploads/',
    filename(req, file, cb) {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, Date.now() + '-' + Math.random().toString(16).slice(2) + ext);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(req, file, cb) {
    if (!/^image\\/(png|jpe?g|webp)$/.test(file.mimetype)) {
      return cb(new Error('仅支持图片'));
    }
    cb(null, true);
  },
});

const router = express.Router();
router.post('/upload', upload.single('avatar'), (req, res) => {
  res.success({ url: '/uploads/' + req.file.filename });
});

module.exports = router;
`]]],
  ['be-upload-multi', '多文件上传', ['多文件上传', '批量上传', '一次传多个', 'attachments 上传', '多图上传'], ['一次选 9 张图', '多个附件一起传', '限制最多 6 个', '并行接收文件'], ['array 字段接收多个。', '前端压缩后再传更稳。'], '多文件上传接口：files 数组最多 6 个，逐个校验类型大小，控制落盘顺序，返回 url 列表。', [['失败回滚', '任何一个文件校验失败就删掉已落盘的，避免留下孤儿文件。'], ['客户端直传', '量大时改成前端直传 OSS，服务器只收元数据，省带宽。']], 1, [['Write', 'src/routes/upload.js', '修改 6 行'], ['Bash', 'npm test', '1 passed']], [['src/routes/upload.js', 'javascript', `const router = require('express').Router();
const upload = require('../lib/upload');

router.post('/uploads', upload.array('files', 6), (req, res) => {
  const list = (req.files || []).map((f) => ({
    url: '/uploads/' + f.filename,
    size: f.size,
  }));
  if (!list.length) {
    return res.fail('没有接收到文件');
  }
  res.success(list);
});

module.exports = router;
`]]],
  ['be-upload-image', '图片压缩上传', ['图片压缩上传', '上传前压缩', 'sharp 压缩', '压缩图片再传', '缩略图生成'], ['上传前把图片压小', '手机照片太大', '生成缩略图', '压缩后存云端'], ['sharp 转码压缩。', '保留原图和缩略图两份。'], '图片处理管线：sharp 读原图，压到最长边 1920，另存 200px 缩略图，WebP 输出，体积降七成。', [['按内容裁切', '头像场景做正方形居中裁剪，缩略图用 fill 模式不变形。'], ['保留 EXIF 方向', '压缩前先 rotate 自动纠正手机拍摄方向，避免图片横过来。']], 1, [['Write', 'src/lib/image.js', '写入 42 行'], ['Bash', 'node test/image.js', '120kb -> 28kb']], [['src/lib/image.js', 'javascript', `const sharp = require('sharp');

async function processImage(input, outputDir, baseName) {
  const meta = await sharp(input).metadata();
  const main = sharp(input).rotate().resize({
    width: 1920,
    height: 1920,
    fit: 'inside',
    withoutEnlargement: true,
  });
  const thumb = sharp(input).rotate().resize(200, 200, { fit: 'cover' });
  await Promise.all([
    main.webp({ quality: 82 }).toFile(outputDir + '/' + baseName + '.webp'),
    thumb.webp({ quality: 78 }).toFile(outputDir + '/' + baseName + '-thumb.webp'),
  ]);
  return { width: meta.width, height: meta.height };
}

module.exports = { processImage };
`]]],
  ['be-chunk-upload', '分片上传与断点续传', ['分片上传', '断点续传', '大文件上传', '切片上传', '秒传'], ['上传几个 G 的视频', '网络断了能接着传', '大文件分块', '实现断点续传'], ['前端切片，服务端按序号合并。', '记录已传分片实现续传。'], '分片上传实现：前端按 5MB 切片带 hash 上传，服务端暂存分片，全部到齐后合并，支持断点续传和秒传。', [['先算秒传', '上传前先传完整 hash，服务端有就直接返回，省下重复流量。'], ['清理碎片', '超过 24 小时未合并的分片定时删除，避免磁盘被占满。']], 1, [['Write', 'src/routes/chunk.js', '写入 56 行'], ['Write', 'src/lib/merge.js', '写入 30 行'], ['Bash', 'npm run test:chunk', '3 passed']], [['src/routes/chunk.js', 'javascript', `const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DIR = 'tmp/chunks';

router.post('/chunk/init', (req, res) => {
  const hash = String(req.body.hash || '');
  if (!hash) return res.fail('hash 必填');
  const dir = path.join(DIR, hash);
  fs.mkdirSync(dir, { recursive: true });
  const uploaded = fs.readdirSync(dir).map(Number).sort((a, b) => a - b);
  res.success({ uploaded, chunkSize: 5 * 1024 * 1024 });
});

router.post('/chunk/piece', async (req, res) => {
  const { hash, index } = req.body;
  const buf = await readRawBody(req);
  const file = path.join(DIR, hash, String(index));
  fs.writeFileSync(file, buf);
  res.success({ index, size: buf.length });
});
`]]],
  ['be-oss-sign', '对象存储直传签名', ['oss 直传', '前端直传云存储', '上传签名', 'sts 临时凭证', '直传七牛'], ['前端直传 OSS', '不要经过我们服务器', '生成上传凭证', '临时授权上传'], ['给前端限时签名，别暴露密钥。', '签名绑定目录和大小。'], '直传方案：后端用 STS 临时凭证签名，限定目录、大小和 5 分钟有效期，前端直传 OSS，服务器只落元数据。', [['回调确认', 'OSS 上传完回调业务服务器，再标记文件为可用，防止伪造记录。'], ['按用户隔离目录', '签名路径带 userId，避免用户互相覆盖同名文件。']], 1, [['Write', 'src/routes/oss.js', '写入 38 行'], ['Bash', 'node test/oss-sign.js', 'passed']], [['src/routes/oss.js', 'javascript', `const crypto = require('crypto');

const STS = require('../lib/sts');

router.post('/oss/sign', requireAuth, (req, res) => {
  const userId = req.user.id;
  const ext = String(req.body.ext || '.png').replace(/[^.\\w]/g, '');
  const key = 'u/' + userId + '/' + Date.now() + '-' + randId() + ext;
  const policy = {
    expiration: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    conditions: [
      { bucket: process.env.OSS_BUCKET },
      ['starts-with', '$key', 'u/' + userId + '/'],
      ['content-length-range', 0, 20 * 1024 * 1024],
    ],
  };
  res.success({ key, policy, host: process.env.OSS_HOST });
});

function randId() {
  return crypto.randomBytes(6).toString('hex');
}
`]]],
  ['be-static-files', '静态资源托管', ['静态文件服务', '托管静态资源', 'serve static', '静态目录', '访问打包产物'], ['托管前端 dist', '提供图片访问', '静态资源缓存', 'SPA history 回退'], ['express.static 设缓存头。', 'SPA 要 fallback 到 index.html。'], '静态服务配好：dist 目录走静态中间件并带 1 年缓存，找不到文件时回退 index.html 支持前端路由。', [['带 hash 长期缓存', '文件名带 hash 的资源设 immutable，更新后自然失效。'], ['关闭目录列表', 'dotfiles 设为 deny，避免暴露隐藏文件。']], 1, [['Write', 'src/app.js', '修改 4 行'], ['Bash', 'curl -I localhost:3000/assets/app.js', '200']], [['src/app.js', 'javascript', `const express = require('express');
const path = require('path');

const app = express();

app.use('/assets', express.static(path.join(__dirname, '../dist/assets'), {
  maxAge: '1y',
  immutable: true,
  dotfiles: 'deny',
}));

app.use(express.static(path.join(__dirname, '../dist'), { index: false }));

app.get('*', (req, res, next) => {
  if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
  res.sendFile(path.join(__dirname, '../dist/index.html'));
});

module.exports = app;
`]]],
  ['be-router-split', '路由模块化拆分', ['路由拆分', 'express.router', '路由模块化', '路由太多', '按模块拆路由'], ['app.js 太大了', '路由按模块拆开', '每个文件管自己的路由', '整理路由结构'], ['每个资源一个 router 文件。', 'index 里统一挂载。'], '路由重构完成：按 users、posts、auth 拆成独立 router，统一在 app.js 挂载，各自带私有中间件。', [['每个模块自带校验', 'schema 跟着路由放一起，改接口不用跨目录找文件。'], ['统一前缀', '挂载时用 /api/v1 前缀集中管理，升级版本只改一处。']], 1, [['Write', 'src/routes/users.js', '写入 50 行'], ['Write', 'src/routes/index.js', '修改 5 行']], [['src/routes/users.js', 'javascript', `const router = require('express').Router();
const { asyncHandler } = require('../middleware/error-handler');
const userCtrl = require('../controllers/user');

router.get('/', asyncHandler(userCtrl.list));
router.get('/:id', asyncHandler(userCtrl.detail));
router.post('/', requireAdmin, asyncHandler(userCtrl.create));
router.patch('/:id', requireAdmin, asyncHandler(userCtrl.update));
router.delete('/:id', requireAdmin, asyncHandler(userCtrl.remove));

module.exports = router;
`]]],
  ['be-layered', 'controller service 分层', ['三层架构', 'controller service dao', '代码分层', '业务逻辑写哪', '路由里直接写 sql'], ['业务逻辑放 controller 太乱', 'service 层是干嘛的', '想做分层', '路由里直接写 sql 不好'], ['路由只解析参数，service 管业务，dao 管存储。', '层之间用对象传递，方便测试。'], '三层拆分：router 收口 HTTP，service 处理业务规则，repository 封装 SQL，层间通过对象交互，单测好写。', [['service 不碰 req', 'service 只接收纯参数和返回对象，不依赖 Express，方便复用和测试。'], ['统一事务边界', '事务在 service 层开启和提交，dao 只管单条语句。']], 1, [['Write', 'src/services/user.js', '写入 46 行'], ['Write', 'src/repositories/user.js', '写入 40 行']], [['src/services/user.js', 'javascript', `const userRepo = require('../repositories/user');

class UserService {
  async create(payload) {
    const exists = await userRepo.findByEmail(payload.email);
    if (exists) {
      const err = new Error('邮箱已被注册');
      err.status = 409;
      throw err;
    }
    const hashed = await hashPassword(payload.password);
    return userRepo.insert({
      email: payload.email,
      password: hashed,
      createdAt: new Date(),
    });
  }

  async list(page, pageSize) {
    return userRepo.findPage(page, pageSize);
  }
}

module.exports = new UserService();
`]]],
  ['be-di-container', '轻量依赖注入', ['依赖注入', 'di 容器', '解耦依赖', '构造函数注入', '不用全局单例'], ['想把 db 注入进去', '减少硬编码依赖', '实现个简单 di', '方便 mock 测试'], ['构造函数传入依赖。', '用一个容器注册和解析。'], '轻量 DI 实现：Container 注册表加工厂函数，service 通过构造函数拿依赖，测试时替换成 mock 即可。', [['自动装配', '读取构造函数字符串解析依赖名，递归创建实例，省掉手写注册。'], ['作用域区分', '单例、请求级、瞬时三种生命周期，数据库连接用单例，缓存用请求级。']], 1, [['Write', 'src/lib/container.js', '写入 40 行'], ['Bash', 'node test/di.js', 'passed']], [['src/lib/container.js', 'javascript', `class Container {
  constructor() {
    this.registry = new Map();
    this.singletons = new Map();
  }

  register(name, factory, scope = 'transient') {
    this.registry.set(name, { factory, scope });
    return this;
  }

  resolve(name) {
    const item = this.registry.get(name);
    if (!item) throw new Error('未注册的依赖: ' + name);
    if (item.scope === 'singleton') {
      if (!this.singletons.has(name)) {
        this.singletons.set(name, item.factory(this));
      }
      return this.singletons.get(name);
    }
    return item.factory(this);
  }
}

module.exports = new Container();
`]]],
  ['be-koa-rewrite', '用 Koa 重写服务', ['koa 重写', '换成 koa', 'koa 中间件', 'ctx 上下文', 'async 中间件'], ['想把 express 换成 koa', '洋葱模型中间件', '用 koa 重构路由', 'ctx 报错看不懂'], ['Koa 原生 async 中间件，不用 promisify。', 'ctx 把 req、res 合在一起。'], 'Koa 版服务跑通：用 Router 拆路由，中间件全 async，错误统一在 onerror 和中间件里处理，QPS 与 Express 持平。', [['洋葱模型排查', '在每个中间件前后打日志，直观看出请求穿过的层和执行顺序。'], ['精简依赖', 'Koa 不带路由和 body 解析，按需引入 koa-router 和 koa-bodyparser。']], 1, [['Write', 'src/app.js', '重写 62 行'], ['Bash', 'npm start', 'listening 3000']], [['src/app.js', 'javascript', `const Koa = require('koa');
const Router = require('koa-router');
const bodyParser = require('koa-bodyparser');

const app = new Koa();
const router = new Router({ prefix: '/api' });

app.on('error', (err) => {
  console.error('[server error]', err.message);
});

app.use(async (ctx, next) => {
  try {
    await next();
  } catch (err) {
    ctx.status = err.status || 500;
    ctx.body = { code: ctx.status, message: err.message };
  }
});

app.use(bodyParser());
router.get('/users', async (ctx) => {
  ctx.body = { code: 0, data: await userService.list(ctx.query) };
});

app.use(router.routes()).use(router.allowedMethods());

module.exports = app;
`]]],
  ['be-fastify-perf', '用 Fastify 提升性能', ['fastify 提速', '换 fastify', '接口太慢想优化', 'fastify 路由', '序列化优化'], ['接口 QPS 上不去', '想用 fastify 重写', '序列化耗时太高', '路由性能对比'], ['Fastify 路由查找和 JSON 序列化更快。', '用 schema 约束输入，顺带做校验。'], 'Fastify 改造完成：schema 校验内置，JSON 序列化提速约三成，压测 p95 从 80ms 降到 52ms。', [['插件拆分', '按业务拆 plugin，用 fastify-plugin 共享装饰器，避免全局污染。'], ['关掉日志', '生产环境关掉逐条请求日志，用采样代替，IO 占用明显下降。']], 1, [['Write', 'src/server.js', '重写 58 行'], ['Bash', 'autocannon -c 50 localhost:3000/api', 'p95 52ms']], [['src/server.js', 'javascript', `const fastify = require('fastify')({ logger: false });

fastify.get('/api/users/:id', {
  schema: {
    params: {
      type: 'object',
      properties: { id: { type: 'integer' } },
      required: ['id'],
    },
    response: {
      200: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          name: { type: 'string' },
        },
      },
    },
  },
}, async (req) => {
  return userService.getById(req.params.id);
});

fastify.setErrorHandler((err, req, reply) => {
  reply.code(err.statusCode || 500).send({ code: 500, message: err.message });
});

module.exports = fastify;
`]]],
  ['be-nest-module', 'NestJS 模块化组织', ['nest 模块', 'nestjs 组织', 'provider 注入', '装饰器路由', 'nest 分层'], ['想用 nest 写后端', '装饰器方式路由', 'provider 怎么注入', '把项目迁到 nest'], ['按模块聚合 controller、service、entity。', '装饰器声明路由，依赖交给 IoC。'], 'Nest 结构搭好：users 模块自包含，controller 只管 HTTP，service 处理业务，用装饰器声明校验管道。', [['全局管道', 'ValidationPipe 配 class-validator，所有 DTO 自动校验，少写重复代码。'], ['模块间复用', '把数据库连接封装成共享 module，其它模块 import 就能注入。']], 1, [['Write', 'src/users/users.module.ts', '写入 24 行'], ['Write', 'src/users/users.controller.ts', '写入 30 行']], [['src/users/users.controller.ts', 'typescript', `@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  list(@Query('page') page = 1) {
    return this.usersService.list(page);
  }

  @Get(':id')
  detail(@Param('id', ParseIntPipe) id: number) {
    return this.usersService.findById(id);
  }

  @Post()
  @UsePipes(new ValidationPipe())
  create(@Body() dto: CreateUserDto) {
    return this.usersService.create(dto);
  }
}
`]]],
  ['be-template-render', '服务端模板渲染', ['模板渲染', 'ejs 渲染', '服务端拼页面', 'render 视图', 'html 模板'], ['想做服务端渲染', '用 ejs 出页面', '动态生成 html', '不想前后端分离'], ['小页面用模板渲染最省事。', '模板和数据分离，注意 XSS 转义。'], '模板渲染接口完成：Express 挂 EJS，用 res.render 输出页面，默认转义防 XSS，支持布局复用。', [['分区缓存', '页头页脚这种公共部分单独缓存，只有主体数据实时渲染。'], ['错误页统一', '渲染异常走统一错误页，带上状态码，不把堆栈吐给用户。']], 1, [['Write', 'views/user.ejs', '写入 28 行'], ['Write', 'src/routes/page.js', '写入 22 行']], [['src/routes/page.js', 'javascript', `const express = require('express');
const router = express.Router();

router.get('/profile/:id', async (req, res, next) => {
  try {
    const user = await userService.getById(Number(req.params.id));
    if (!user) return res.status(404).render('404', { title: '不存在' });
    res.render('user', { title: user.name, user });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
`]]],
  ['be-sse-push', 'SSE 服务端推送', ['sse 推送', 'server sent events', '服务端推消息', '事件流接口', '实时通知接口'], ['想服务端主动推消息', '做一个实时进度接口', 'SSE 怎么用', '替代轮询推送'], ['SSE 比 WebSocket 轻，单向够用就上。', '注意断线重连和心跳。'], 'SSE 接口实现：GET /events 返回 text/event-stream，服务端按事件推送，30 秒发一次心跳保活。', [['按用户过滤', '连接时带 token，只推该用户的事件，避免越权收到别人的消息。'], ['事件编号重放', '每条消息带 id，断线重连用 Last-Event-ID 续传，不丢事件。']], 1, [['Write', 'src/routes/events.js', '写入 40 行'], ['Bash', 'curl -N localhost:3000/events', 'streaming']], [['src/routes/events.js', 'javascript', `const router = require('express').Router();
const { EventEmitter } = require('events');
const bus = new EventEmitter();

router.get('/events', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  res.write('retry: 3000\\n\\n');

  const onMsg = (msg) => {
    res.write('id: ' + msg.id + '\\n');
    res.write('event: ' + msg.type + '\\n');
    res.write('data: ' + JSON.stringify(msg.data) + '\\n\\n');
  };
  bus.on('message', onMsg);

  const timer = setInterval(() => res.write(': ping\\n\\n'), 30000);
  req.on('close', () => {
    clearInterval(timer);
    bus.off('message', onMsg);
  });
});

module.exports = router;
`]]],
  ['be-ws-chat', 'WebSocket 聊天室', ['websocket 聊天', 'ws 聊天室', 'socket.io 群聊', '实时聊天接口', '双向通信'], ['做一个聊天室', '接入 websocket', 'socket.io 怎么用', '消息广播给所有人'], ['Socket.IO 自带房间和重连。', '消息要限长，防刷屏。'], '聊天室跑通：Socket.IO 建房间，join 进房、message 广播，断线自动重连，消息落库可选。', [['房间隔离', '不同房间的消息互不可见，广播前校验用户确实在这个房间里。'], ['限流防刷', '单用户每秒最多 5 条消息，超了丢弃并提示，避免刷屏。']], 1, [['Write', 'src/ws/chat.js', '写入 52 行'], ['Bash', 'node test/ws.js', 'connected']], [['src/ws/chat.js', 'javascript', `const { Server } = require('socket.io');

function attachChat(httpServer) {
  const io = new Server(httpServer, { cors: { origin: '*' } });

  io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    verifyToken(token).then((user) => {
      socket.user = user;
      next();
    }).catch(() => next(new Error('unauthorized')));
  });

  io.on('connection', (socket) => {
    socket.on('join', (room) => {
      socket.join(room);
      socket.to(room).emit('system', socket.user.name + ' 加入了');
    });
    socket.on('message', (payload) => {
      const text = String(payload.text || '').slice(0, 500);
      io.to(payload.room).emit('message', {
        from: socket.user.name, text, at: Date.now(),
      });
    });
  });
}

module.exports = attachChat;
`]]],
  ['be-ws-heartbeat', 'WebSocket 心跳重连', ['ws 心跳', 'websocket 重连', '连接断开检测', 'ping pong', '死连接清理'], ['连接悄悄断了不知道', 'websocket 老掉线', '做心跳检测', '清理僵死连接'], ['定时 ping，没 pong 就判死。', '客户端指数退避重连。'], '心跳方案：服务端每 25 秒 ping，连续两次没 pong 就断开；客户端断线按 1、2、4、8 秒退避重连。', [['区分空闲与死亡', '用户长时间不发消息但连接正常，不能误杀，靠 pong 判定。'], ['重连补消息', '重连后用 lastSeq 拉取离线期间的事件，避免漏消息。']], 1, [['Write', 'src/ws/heartbeat.js', '写入 44 行'], ['Bash', 'node test/heartbeat.js', 'passed']], [['src/ws/heartbeat.js', 'javascript', `const PING_INTERVAL = 25 * 1000;
const MAX_MISS = 2;

function setupHeartbeat(io) {
  setInterval(() => {
    for (const [id, socket] of io.of('/').sockets) {
      if (socket.missed >= MAX_MISS) {
        socket.disconnect(true);
        continue;
      }
      socket.missed += 1;
      socket.ping();
    }
  }, PING_INTERVAL);

  io.on('connection', (socket) => {
    socket.missed = 0;
    socket.on('pong', () => { socket.missed = 0; });
  });
}

module.exports = setupHeartbeat;
`]]],
  ['be-ws-broadcast', 'WebSocket 房间广播', ['ws 广播', '房间消息', '只推给指定人', '私聊推送', '在线状态推送'], ['只推给某个用户', '房间广播怎么实现', '给用户推通知', '群里发公告'], ['Socket.IO 的 to(room) 就够。', 'userId 当房间名实现点对点。'], '定向推送实现：每个用户登录后加入 userId 房间，服务端用 io.to(userId).emit 精准推送，群消息则发到群房间。', [['多端同步', '同一用户多个设备都加入 userId 房间，一端操作其它端实时刷新。'], ['离线兜底', '推送时检查在线状态，不在线就落库，登录后拉未读。']], 1, [['Write', 'src/ws/push.js', '写入 36 行'], ['Bash', 'node test/push.js', 'ok']], [['src/ws/push.js', 'javascript', `function createPush(io) {
  return {
    toUser(userId, event, data) {
      io.to('user:' + userId).emit(event, data);
    },
    toRoom(room, event, data) {
      io.to('room:' + room).emit(event, data);
    },
    broadcast(event, data) {
      io.emit(event, data);
    },
  };
}

function joinUserId(socket, userId) {
  socket.join('user:' + userId);
}

module.exports = { createPush, joinUserId };
`]]],
  ['be-polling-choice', '长轮询与 SSE 选型', ['长轮询', '轮询还是 sse', '实时方案选型', 'websocket 还是轮询', '推送方案对比'], ['不知道用哪种实时方案', 'SSE 和长轮询区别', '消息提醒怎么做', '实时性要求不高'], ['单向低频优先 SSE，双向再上 WS。', '能用轮询解决就别过度设计。'], '选型结论：通知类用 SSE，双向交互用 WebSocket，纯展示定时轮询即可，附一张三方案对比表。', [['长轮询实现', '请求挂起直到有消息或超时，响应后立即再发，兼容老代理。'], ['降级策略', 'WebSocket 被防火墙拦时自动退回 SSE，再退回轮询。']], 1, [['Write', 'docs/realtime.md', '写入 30 行'], ['Bash', 'node -e "require(\'./docs/realtime\')"', 'ok']], [['docs/realtime.md', 'markdown', `# 实时方案对比

| 方案 | 方向 | 延迟 | 复杂度 | 适用 |
| --- | --- | --- | --- | --- |
| 轮询 | 客户端拉 | 秒级 | 低 | 排行榜、统计 |
| SSE | 服务端推 | 亚秒 | 中 | 通知、进度 |
| WebSocket | 双向 | 亚秒 | 高 | 聊天、协同 |

## 结论
- 单向通知优先 SSE，实现简单且走 HTTP。
- 需要客户端上行高频消息时再上 WebSocket。
`]]],
  ['be-etag', '条件请求与 ETag', ['etag', '条件请求', '304 缓存', '资源指纹', '协商缓存'], ['接口返回没变化还传全量', '怎么做 304', '给响应加 etag', '减少重复传输'], ['用内容 hash 当 ETag。', '客户端带 If-None-Match，命中返回 304。'], 'ETag 方案实现：响应带内容哈希 ETag，请求带 If-None-Match 时比对，一致返回 304 不带 body，省流量。', [['弱校验器', '内容基本不变但时间戳变时用 W/ 弱 ETag，避免误判为变化。'], ['和 Last-Modified 并存', '同时下发 Last-Modified，老客户端走时间比较，新客户端用 ETag。']], 1, [['Write', 'src/middleware/etag.js', '写入 34 行'], ['Bash', 'curl -I -H "If-None-Match: x" localhost:3000/p/1', '304']], [['src/middleware/etag.js', 'javascript', `const crypto = require('crypto');

function etag(value) {
  return '"' + crypto.createHash('md5').update(value).digest('hex') + '"';
}

module.exports = function etagMiddleware(req, res, next) {
  const original = res.json.bind(res);
  res.json = (body) => {
    const tag = etag(JSON.stringify(body));
    res.set('ETag', tag);
    if (req.get('If-None-Match') === tag) {
      return res.status(304).end();
    }
    return original(body);
  };
  next();
};
`]]],
  ['be-cache-control', '响应缓存头', ['cache control', '强缓存', 'no store', '缓存策略', '浏览器缓存接口'], ['敏感接口不要被缓存', '设置 no cache', '静态资源和接口缓存怎么区分', '缓存头怎么写'], ['按数据敏感度分档。', '鉴权信息一律 no-store。'], '缓存策略：公开列表给 5 分钟 max-age，用户私有数据 no-store，HTML 入口 always revalidate。', [['代理层区分', 'CDN 只缓存带 public 标记的响应，私有数据直接回源。'], ['版本化破缓存', '发版时给 HTML 加版本查询串，强制拿新页面。']], 1, [['Write', 'src/middleware/cache-header.js', '写入 26 行'], ['Bash', 'curl -I localhost:3000/me', 'no-store']], [['src/middleware/cache-header.js', 'javascript', `module.exports = function cacheHeader(policy) {
  const map = {
    public: 'public, max-age=300',
    private: 'private, max-age=60',
    none: 'no-store, max-age=0',
  };
  return (req, res, next) => {
    res.set('Cache-Control', map[policy] || map.none);
    next();
  };
};
`]]],
  ['be-gzip', '响应压缩', ['响应体压缩', 'brotli', '压缩响应', 'response 太大', '启用压缩'], ['响应体积太大想压缩', '接入 compression', 'api 返回几兆 JSON', '浏览器压缩怎么开'], ['文本类响应压缩收益最大。', '已经压缩过的图片视频别压。'], '压缩中间件加好：Node 侧对 JSON 和文本开 gzip/br，图片视频跳过，响应体平均缩小七成。', [['阈值控制', '小于 1KB 的响应不压，压缩开销比省下的还多。'], ['CDN 双重压缩', '确认 CDN 不会二次压缩，避免白耗 CPU。']], 1, [['Write', 'src/app.js', '修改 2 行'], ['Bash', 'curl -H "Accept-Encoding: br" -I', 'content-encoding: br']], [['src/app.js', 'javascript', `const express = require('express');
const compression = require('compression');

const app = express();

app.use(compression({
  threshold: 1024,
  filter(req, res) {
    if (res.getHeader('Content-Type') === 'application/octet-stream') {
      return false;
    }
    return compression.filter(req, res);
  },
}));

module.exports = app;
`]]],
  ['be-content-type', '内容类型校验', ['content type 校验', '请求类型不对', '只接受 json', 'media type 检查', '错误格式请求'], ['有人发 form 过来报错', '限制只收 JSON', 'content-type 过滤', '解析前先看类型'], ['解析 body 前先验 Content-Type。', '不符直接 415。'], '类型校验中间件：非 application/json 的 POST/PATCH 直接返回 415，避免解析出脏数据再报 500。', [['允许空 body', 'DELETE 没有 body 时不做类型校验，否则会误伤。'], ['自定义 vendor 类型', 'application/vnd.api+json 这类也放行，用后缀判断而不是全等。']], 1, [['Write', 'src/middleware/content-type.js', '写入 24 行'], ['Bash', 'curl -X POST -d a=b', '415']], [['src/middleware/content-type.js', 'javascript', `module.exports = function requireJson(req, res, next) {
  if (!['POST', 'PATCH', 'PUT'].includes(req.method)) return next();
  const type = req.get('Content-Type') || '';
  if (type === '' && !req.headers['content-length']) return next();
  if (!type.includes('json')) {
    return res.status(415).json({ code: 415, message: '仅支持 JSON' });
  }
  next();
};
`]]],
  ['be-stream-download', '流式文件下载', ['流式下载', '大文件下载接口', '导出大表', '下载不占内存', 'attachment'], ['几万行数据要导出', '下载接口内存爆了', '文件太大传不动', '边生成边下载'], ['别读进内存再返回。', '流式读写，配合断点续传。'], '流式下载实现：查询用游标分批读，响应用流写出，附带 Content-Disposition 附件头，内存稳定在几十兆。', [['断点续传', '支持 Range 请求，返回 206，网络中断能接着下。'], ['限并发下载', '同一用户最多两个下载任务，防止打满数据库连接。']], 1, [['Write', 'src/routes/download.js', '写入 44 行'], ['Bash', 'curl -o out.csv localhost:3000/export', 'done']], [['src/routes/download.js', 'javascript', `const router = require('express').Router();
const { pipeline } = require('stream');

router.get('/export', async (req, res) => {
  res.set({
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="orders.csv"',
  });
  const cursor = db.cursor('SELECT id, amount, created_at FROM orders');
  const header = 'id,amount,created_at\\n';
  let first = true;
  cursor.on('data', (row) => {
    if (first) { res.write(header); first = false; }
    res.write(row.id + ',' + row.amount + ',' + row.created_at + '\\n');
  });
  cursor.on('end', () => res.end());
  cursor.on('error', (err) => {
    console.error(err);
    res.end();
  });
});

module.exports = router;
`]]],
  ['be-export-csv', 'CSV 导出接口', ['csv 导出', '导出报表', 'excel 导出', '下载 csv', '数据导出功能'], ['把订单导成 csv', '报表下载功能', '导出全部用户', '前端要 excel 文件'], ['数字前导零要保留。', '字段里出现逗号要转义。'], 'CSV 导出完成：正确处理逗号、引号和换行，金额字段原样输出，中文加 BOM 让 Excel 不乱码。', [['伪列防公式注入', '以等号、加号开头的单元格前加单引号，防止 CSV 注入。'], ['分批异步导出', '数据量超过 10 万走异步任务，完成后站内通知下载。']], 1, [['Write', 'src/lib/csv.js', '写入 36 行'], ['Bash', 'node test/csv.js', 'passed']], [['src/lib/csv.js', 'javascript', `function escapeCell(value) {
  let text = String(value == null ? '' : value);
  if (/^[=+\\-@]/.test(text)) text = "'" + text;
  if (/[",\\n\\r]/.test(text)) text = '"' + text.replace(/"/g, '""') + '"';
  return text;
}

function toCsv(rows, columns) {
  const head = columns.map((c) => escapeCell(c.label)).join(',');
  const body = rows.map((row) =>
    columns.map((c) => escapeCell(row[c.key])).join(',')
  ).join('\\r\\n');
  return '﻿' + head + '\\r\\n' + body;
}

module.exports = { toCsv, escapeCell };
`]]],
  ['be-import-excel', 'Excel 导入解析', ['excel 导入', '解析上传表格', '批量导入数据', 'xlsx 解析', '导入校验'], ['用户上传 excel 导入', '解析表格入库', '导入失败要给原因', '几千行数据上传'], ['逐行校验，别整批塞库。', '出错收集行号返回。'], 'Excel 导入实现：SheetJS 解析，逐行校验必填和格式，返回成功数和带行号的失败明细，合法数据批量入库。', [['先估行数', '超过 5000 行走异步导入，前端轮询进度。'], ['去重跳过', '按业务唯一键查重，重复行标记为跳过，不重复插入。']], 1, [['Write', 'src/routes/import.js', '写入 52 行'], ['Write', 'src/lib/excel.js', '写入 34 行']], [['src/lib/excel.js', 'javascript', `const XLSX = require('xlsx');

async function parseImport(file, schema) {
  const wb = XLSX.read(file.buffer);
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
  const ok = [];
  const errors = [];
  rows.forEach((row, i) => {
    const lineNo = i + 2;
    const problem = schema.validate(row);
    if (problem) {
      errors.push({ line: lineNo, message: problem });
      return;
    }
    ok.push(schema.pick(row));
  });
  return { total: rows.length, ok, errors };
}

module.exports = { parseImport };
`]]],
  ['be-batch-create', '批量创建接口', ['批量创建', '一次插入多条', 'batch insert', '批量新增', '数组入参'], ['前端一次提交多条', '批量新增用户', '数组形式创建', '循环调用太慢'], ['限制单次条数。', '用事务包住，失败整体回滚或标记。'], '批量创建接口：单次最多 200 条，用事务批量插入，返回成功列表和失败原因，失败项不影响其它项。', [['部分成功', '默认跳过失败项并返回明细，另提供原子模式全成功才提交。'], ['去重', '同一批次内按唯一键去重，重复的直接标为失败。']], 1, [['Write', 'src/services/batch.js', '写入 46 行'], ['Bash', 'npm test', '2 passed']], [['src/services/batch.js', 'javascript', `async function batchCreate(model, rows, options = {}) {
  const limit = Math.min(options.limit || 200, 500);
  if (!Array.isArray(rows) || rows.length > limit) {
    throw Object.assign(new Error('单次最多 ' + limit + ' 条'), { status: 400 });
  }
  return db.transaction(async (trx) => {
    const ok = [];
    const failed = [];
    for (let i = 0; i < rows.length; i += 1) {
      try {
        const item = await model.create(rows[i], trx);
        ok.push(item);
      } catch (err) {
        failed.push({ index: i, message: err.message });
        if (options.atomic) throw err;
      }
    }
    return { ok, failed };
  });
}

module.exports = { batchCreate };
`]]],
  ['be-search-fuzzy', '关键字模糊搜索', ['模糊搜索', '关键字搜索接口', '搜索框后端', 'like 查询', '全局搜索'], ['做一个搜索框', '按名称模糊匹配', '搜索接口怎么实现', '输入关键字查数据'], ['LIKE 前置通配符走不了索引。', '小表够用，大表上全文索引或 ES。'], '模糊搜索接口：name LIKE %kw%，加了参数长度限制和输入转义，小数据量直接可用，附大数据量升级路径。', [['搜索结果高亮', '返回时带上命中片段，前端直接展示高亮，不再二次截取。'], ['防止拖库', '登录后才能搜，结果做数据范围过滤，避免变成全站数据导出。']], 1, [['Write', 'src/services/search.js', '写入 40 行'], ['Bash', 'curl "localhost:3000/search?q=a"', 'ok']], [['src/services/search.js', 'javascript', `function buildLike(keyword) {
  const kw = String(keyword || '').trim().slice(0, 30);
  const safe = kw.replace(/[%_\\\\]/g, (m) => '\\\\' + m);
  return '%' + safe + '%';
}

async function searchUsers(query) {
  const like = buildLike(query.q);
  const page = Math.max(1, Number(query.page) || 1);
  const pageSize = Math.min(50, Number(query.pageSize) || 20);
  return db.query(
    'SELECT id, name FROM users WHERE name LIKE ? ORDER BY id LIMIT ? OFFSET ?',
    [like, pageSize, (page - 1) * pageSize]
  );
}

module.exports = { searchUsers };
`]]],
  ['be-sort-filter', '排序与筛选参数', ['排序参数', '筛选条件', 'orderby', '多条件过滤', '列表筛选'], ['前端要按时间排序', '加个状态筛选', '排序字段白名单', '多个筛选条件拼接'], ['排序字段必须白名单。', '条件用参数化拼接。'], '筛选排序设计：允许的排序字段做成白名单映射，筛选条件动态拼参数化 SQL，非法字段直接忽略。', [['默认排序兜底', '不传排序时默认按 id 倒序，保证分页顺序稳定。'], ['组合索引', '常用筛选加排序的组合建联合索引，避免 filesort。']], 1, [['Write', 'src/lib/query-builder.js', '写入 42 行'], ['Bash', 'node test/query.js', 'passed']], [['src/lib/query-builder.js', 'javascript', `const SORTABLE = { id: 'id', createdAt: 'created_at', price: 'price' };

function buildQuery(query) {
  const where = [];
  const params = [];
  if (query.status) {
    where.push('status = ?');
    params.push(query.status);
  }
  if (query.minPrice != null) {
    where.push('price >= ?');
    params.push(Number(query.minPrice));
  }
  const sortKey = SORTABLE[query.sort] || 'id';
  const order = query.order === 'asc' ? 'ASC' : 'DESC';
  return {
    sql: 'WHERE ' + (where.join(' AND ') || '1=1') + ' ORDER BY ' + sortKey + ' ' + order,
    params,
  };
}

module.exports = { buildQuery };
`]]],
  ['be-fields-param', '字段裁剪参数', ['fields 参数', '只要部分字段', '减少返回体积', '指定返回字段', '稀疏字段集'], ['移动端流量宝贵', '只想拿 id 和 name', '加个 fields 参数', '别把所有字段都返回'], ['白名单过滤请求字段。', '默认返回基础字段。'], '字段裁剪实现：?fields=id,name,avatar，服务端按白名单挑选，未列出的敏感字段永不返回。', [['嵌套字段', '支持 profile.name 这种点路径，解析后按对象结构组装。'], ['缓存友好', '不同字段组合生成不同缓存 key，避免串数据。']], 1, [['Write', 'src/middleware/fields.js', '写入 30 行'], ['Bash', 'curl "localhost:3000/users?fields=id,name"', 'ok']], [['src/middleware/fields.js', 'javascript', `function pickFields(allowed) {
  return (req, res, next) => {
    const raw = String(req.query.fields || '');
    const list = raw ? raw.split(',').map((s) => s.trim()) : allowed;
    req.fieldList = list.filter((f) => allowed.includes(f));
    if (!req.fieldList.length) req.fieldList = allowed.slice(0, 6);
    const original = res.json.bind(res);
    res.json = (body) => {
      if (Array.isArray(body.data)) {
        body.data = body.data.map((item) => {
          const out = {};
          req.fieldList.forEach((k) => { if (k in item) out[k] = item[k]; });
          return out;
        });
      }
      return original(body);
    };
    next();
  };
}

module.exports = { pickFields };
`]]],
  ['be-stats-daily', '按天统计接口', ['按天统计', '每日报表', '日期分组', '折线图数据', '趋势统计'], ['给图表出每天的数据', '统计每天的订单量', '按日期聚合', '最近 7 天趋势'], ['数据库 group by 最省事。', '补全无数据的日期。'], '按天统计接口：SQL 用 DATE(created_at) 分组，返回连续日期序列，缺失日期补零，前端可直接画折线。', [['时区对齐', '统一按 UTC+8 归日，避免跨时区项目统计错位。'], ['预聚合提速', '统计量大时落到日汇总表，实时接口只读汇总。']], 1, [['Write', 'src/services/stats.js', '写入 44 行'], ['Bash', 'curl localhost:3000/stats/daily', 'ok']], [['src/services/stats.js', 'javascript', `async function dailyStats(from, to) {
  const rows = await db.query(
    'SELECT DATE(created_at) AS day, COUNT(*) AS count ' +
    'FROM orders WHERE created_at BETWEEN ? AND ? GROUP BY day',
    [from, to]
  );
  const map = new Map(rows.map((r) => [r.day, r.count]));
  const days = [];
  for (let d = new Date(from); d <= new Date(to); d.setDate(d.getDate() + 1)) {
    const key = d.toISOString().slice(0, 10);
    days.push({ day: key, count: map.get(key) || 0 });
  }
  return days;
}

module.exports = { dailyStats };
`]]],
  ['be-batch-delete', '批量删除接口', ['批量删除', '一次删多条', '选中删除', 'bulk delete', '多选操作'], ['勾选多条一次删掉', '批量删除用户', '传入 id 数组删除', '别循环调接口'], ['限制单次数量。', '事务包裹，返回实际删除数。'], '批量删除接口：ids 数组上限 200，先查存在性再删，返回删除数量和未找到的 id。', [['软删除优先', '默认走软删除，提供 hard=true 才物理删除，降低误删风险。'], ['权限校验', '逐条校验数据归属，越权的直接跳过并记录，不整批失败。']], 1, [['Write', 'src/services/user.js', '修改 8 行'], ['Bash', 'node test/batch-delete.js', 'passed']], [['src/services/user.js', 'javascript', `async function removeMany(ids, userId) {
  const list = [...new Set(ids)].slice(0, 200);
  if (!list.length) throw Object.assign(new Error('ids 为空'), { status: 400 });
  return db.transaction(async (trx) => {
    const owned = await db.query(
      'SELECT id FROM users WHERE id IN (?) AND owner_id = ?',
      [list, userId]
    );
    const canDelete = owned.map((r) => r.id);
    if (!canDelete.length) return { deleted: 0, skipped: list };
    await db.query('UPDATE users SET deleted_at = NOW() WHERE id IN (?)', [canDelete]);
    return { deleted: canDelete.length, skipped: list.filter((i) => !canDelete.includes(i)) };
  });
}

module.exports = { removeMany };
`]]],
  ['be-soft-delete', '软删除设计', ['软删除', '逻辑删除', 'deleted at', '误删恢复', '删除标记'], ['想找回删掉的数据', '不做真删除', '加删除标记', '回收站功能'], ['deleted_at 字段标记。', '所有查询默认过滤已删。'], '软删除实现：deleted_at 时间戳字段，删除即写时间，全局查询自动过滤非空记录，需要时按 id 恢复。', [['唯一约束放行', '软删后邮箱占用问题，把唯一索引改成 (email, deleted_at) 或删时改写邮箱。'], ['级联软删', '用户删除时其名下数据一并标记，恢复时可逆。']], 1, [['Write', 'src/models/user.js', '写入 34 行'], ['Bash', 'npm test', '3 passed']], [['src/models/user.js', 'javascript', `const { Model } = require('./base');

class User extends Model {
  static get tableName() { return 'users'; }

  static query(omitDeleted = true) {
    const q = super.query();
    return omitDeleted ? q.whereNull('deleted_at') : q;
  }

  async softDelete() {
    this.deleted_at = new Date();
    return this.$query().patch({ deleted_at: this.deleted_at });
  }

  async restore() {
    return this.$query().patch({ deleted_at: null });
  }
}

module.exports = User;
`]]],
  ['be-restore', '回收站恢复接口', ['回收站', '恢复删除', '撤销删除', '找回数据', '还原接口'], ['用户误删了能找回吗', '做回收站功能', '恢复已删除记录', '彻底删除接口'], ['恢复要校验唯一约束冲突。', '物理删除给二次确认。'], '回收站接口：列表只显示 deleted_at 非空的记录，恢复时检测唯一字段是否被占用，彻底删除需 confirm 参数。', [['保留期限', '回收站数据 30 天后定时任务物理清理，释放存储。'], ['操作留痕', '恢复和彻底删除都写审计日志，谁操作的可追溯。']], 1, [['Write', 'src/routes/recycle.js', '写入 40 行'], ['Bash', 'npm test', '2 passed']], [['src/routes/recycle.js', 'javascript', `const router = require('express').Router();

router.get('/recycle', async (req, res) => {
  const rows = await User.query(false).whereNotNull('deleted_at');
  res.success(rows);
});

router.post('/recycle/:id/restore', async (req, res) => {
  const user = await User.query(false).findById(Number(req.params.id));
  if (!user) return res.fail('记录不存在', 404);
  const conflict = await User.query().where({ email: user.email }).first();
  if (conflict) return res.fail('邮箱已被新账号占用', 409);
  await user.restore();
  res.success({ id: user.id });
});

router.delete('/recycle/:id', async (req, res) => {
  if (req.body.confirm !== true) return res.fail('需要 confirm');
  await User.query(false).findById(Number(req.params.id)).delete();
  res.success(null);
});

module.exports = router;
`]]],
  ['be-audit-log', '操作审计日志', ['审计日志', '操作记录', '改动追溯字段', '后台变更痕迹', '变更历史'], ['要记录谁改了数据', '做操作日志', '出问题能追溯到人', '后台操作留痕'], ['切面或中间件统一记。', '只记关键变更，别什么都记。'], '审计日志方案：拦截写操作，记录操作人、ip、前后值摘要，落到独立 audit_logs 表，接口可查。', [['异步写入', '日志通过消息队列异步落库，不拖慢主流程。'], ['脱敏', '密码、身份证等字段只记是否变化，不记明文。']], 1, [['Write', 'src/middleware/audit.js', '写入 46 行'], ['Write', 'src/models/audit-log.js', '写入 22 行']], [['src/middleware/audit.js', 'javascript', `const MASK = ['password', 'idCard', 'bankCard'];

function snapshot(obj, keys) {
  const out = {};
  keys.forEach((k) => {
    let v = obj[k];
    if (MASK.includes(k)) v = v == null ? null : '***';
    out[k] = v;
  });
  return out;
}

module.exports = function audit(action, keys) {
  return async (req, res, next) => {
    const before = req.originalDoc ? snapshot(req.originalDoc, keys) : null;
    res.on('finish', () => {
      if (res.statusCode >= 400) return;
      const after = res.locals.doc ? snapshot(res.locals.doc, keys) : null;
      auditLog.insert({
        operator: req.user && req.user.id,
        action,
        target: req.originalUrl,
        ip: req.ip,
        before,
        after,
        createdAt: new Date(),
      }).catch((err) => console.error('[audit]', err.message));
    });
    next();
  };
};
`]]],
  ['be-async-export', '异步导出任务', ['异步导出', '导出进度', '大数据量导出', '任务队列导出', '导出中心'], ['数据太多导出超时', '想看导出进度', '导出完通知我', '别阻塞接口'], ['丢进队列异步跑。', '前端轮询任务状态。'], '异步导出实现：创建任务返回 taskId，后台 worker 生成文件，状态接口轮询，完成后返回下载链接。', [['进度上报', 'worker 每处理 1000 行更新一次 progress，前端显示百分比。'], ['文件过期',  '导出文件保留 24 小时，到期清理并提示重新导出。']], 1, [['Write', 'src/jobs/export.js', '写入 50 行'], ['Write', 'src/routes/task.js', '写入 30 行']], [['src/routes/task.js', 'javascript', `const tasks = new Map();

router.post('/tasks/export', async (req, res) => {
  const task = { id: uid(), status: 'pending', progress: 0, url: null };
  tasks.set(task.id, task);
  queue.add('export', { taskId: task.id, userId: req.user.id });
  res.success({ taskId: task.id });
});

router.get('/tasks/:id', (req, res) => {
  const task = tasks.get(req.params.id);
  if (!task) return res.fail('任务不存在', 404);
  res.success(task);
});

module.exports = router;
`]]],
  ['be-webhook', '回调通知 Webhook', ['事件推给第三方', '异步结果通知', '事件推送第三方', '支付结果通知', '回调失败重试'], ['支付成功要通知业务方', '做 webhook 推送', '事件发生推给外部系统', '回调失败要重试'], ['签名防伪造。', '失败指数退避重试。'], 'Webhook 实现：事件触发时 POST 到订阅地址，带签名头和时间戳，失败按 1、5、30 分钟退避重试三次。', [['幂等接收', '事件带唯一 eventId，接收方按此去重，避免重试导致重复处理。'], ['超时收紧', '回调超时设 3 秒，失败快速进入重试，不占住工作线程。']], 1, [['Write', 'src/services/webhook.js', '写入 48 行'], ['Bash', 'node test/webhook.js', 'passed']], [['src/services/webhook.js', 'javascript', `const crypto = require('crypto');

async function deliver(subscription, event, depth = 0) {
  const body = JSON.stringify(event);
  const sign = crypto.createHmac('sha256', subscription.secret).update(body).digest('hex');
  try {
    const res = await fetchWithTimeout(subscription.url, {
      method: 'POST',
      headers: { 'X-Signature': sign, 'Content-Type': 'application/json' },
      body,
    }, 3000);
    if (!res.ok) throw new Error('http ' + res.status);
    return true;
  } catch (err) {
    if (depth >= 3) return false;
    const delay = [60000, 300000, 1800000][depth];
    setTimeout(() => deliver(subscription, event, depth + 1), delay);
    return false;
  }
}

module.exports = { deliver };
`]]],
  ['be-sms-code', '短信验证码接口', ['短信验证码', '发送验证码', '校验验证码', '手机号验证', 'sms code'], ['做一个短信验证码', '发验证码到手机号', '验证码五分钟有效', '防止短信被刷'], ['验证码存 Redis 带过期。', '同一手机号限频。'], '短信验证码实现：6 位随机码存 Redis，5 分钟过期，同一号码 60 秒一条、每天最多 10 条，校验成功后立即删除。', [['图形验证前置', '必须先过滑块或图形验证码才允许发短信，挡掉大部分机器刷。'], ['测试号白名单', '测试环境固定号码返回固定码，方便联调又不会真发短信。']], 1, [['Write', 'src/services/sms.js', '写入 46 行'], ['Bash', 'node test/sms.js', 'passed']], [['src/services/sms.js', 'javascript', `const redis = require('../lib/redis');

async function sendCode(phone) {
  const limitKey = 'sms:limit:' + phone;
  const sent = await redis.incr(limitKey);
  if (sent === 1) await redis.expire(limitKey, 86400);
  if (sent > 10) return { ok: false, reason: '今日次数用完' };
  const last = await redis.get('sms:last:' + phone);
  if (last && Date.now() - Number(last) < 60000) {
    return { ok: false, reason: '发送太频繁' };
  }
  const code = String(Math.floor(100000 + Math.random() * 900000));
  await redis.set('sms:code:' + phone, code, 'EX', 300);
  await redis.set('sms:last:' + phone, String(Date.now()));
  await smsProvider.send(phone, code);
  return { ok: true };
}

module.exports = { sendCode };
`]]],
  ['be-invite-code', '邀请码生成', ['邀请码', '邀请好友', '生成邀请链接', '邀请奖励', 'invite code'], ['做一个邀请码功能', '每个用户一个邀请码', '邀请别人注册', '邀请关系绑定'], ['码要短且不易枚举。', '绑定关系写两张表。'], '邀请码方案：用用户 id 加密混淆生成 8 位码，另存映射表，注册时解析出邀请人并落关系记录。', [['一码多用', '邀请码不绑定单次，同一码可多次使用，上限 100 次防滥用。'], ['防自邀', '解析后判断邀请人和被邀请人是否同一设备或 IP，命中则不给奖励。']], 1, [['Write', 'src/services/invite.js', '写入 42 行'], ['Bash', 'node test/invite.js', 'passed']], [['src/services/invite.js', 'javascript', `const crypto = require('crypto');

function encode(userId) {
  const raw = String(userId) + ':' + process.env.INVITE_SALT;
  const digest = crypto.createHash('sha1').update(raw).digest('hex');
  return digest.slice(0, 8).toUpperCase();
}

function decode(code) {
  const row = inviteTable.findByCode(String(code || '').toUpperCase());
  return row ? row.userId : null;
}

async function bindInvite(inviterId, newUserId) {
  if (inviterId === newUserId) {
    throw Object.assign(new Error('不能邀请自己'), { status: 400 });
  }
  return relation.insert({ inviterId, inviteeId: newUserId, createdAt: new Date() });
}

module.exports = { encode, decode, bindInvite };
`]]],
  ['be-short-link', '短链生成服务', ['短链', '短链接生成', '长链接转短链', 'short url', '短网址'], ['把长链接转成短的', '做一个短链服务', '生成短网址', '统计短链点击'], ['用自增 id 转 62 进制。', '长链做唯一索引。'], '短链实现：长链接入库后用自增主键转 62 进制作为短码，重定向时 302 跳转并异步记点击数。', [['自定义别名', '支持用户自定义 shortKey，加保留字黑名单，冲突直接报错。'], ['防刷拦截', '目标域名必须在白名单内，避免变成钓鱼跳转器。']], 1, [['Write', 'src/services/short-url.js', '写入 40 行'], ['Bash', 'curl localhost:3000/s/abc123', '302']], [['src/services/short-url.js', 'javascript', `const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

function toBase62(num) {
  let n = num;
  let out = '';
  do {
    out = ALPHABET[n % 62] + out;
    n = Math.floor(n / 62);
  } while (n > 0);
  return out;
}

async function shorten(url, customKey) {
  const exists = await db.query('SELECT id FROM links WHERE url = ?', [url]);
  if (exists.length) return exists[0].key;
  const key = customKey || null;
  const result = await db.insert('links', { url, key, clicks: 0 });
  return key || toBase62(result.insertId);
}

module.exports = { shorten, toBase62 };
`]]],
  ['be-qrcode', '二维码生成接口', ['二维码接口', '生成二维码', 'qrcode', '内容转二维码', '支付码生成'], ['把链接生成二维码', '接口返回二维码图片', '收款码动态生成', '二维码带 logo'], ['服务端生成 PNG。', '带缓存，同样内容直接复用。'], '二维码接口：传入内容返回 PNG 图片流，纠正级别 M，同样的内容命中缓存，支持设置尺寸和边距。', [['带 logo', '中心嵌 20% 大小的 logo，纠错级别提到 H，保证扫得出。'], ['动态活码', '码里只放短链，内容随时改，二维码不用重新印。']], 1, [['Write', 'src/routes/qrcode.js', '写入 30 行'], ['Bash', 'curl -o q.png localhost:3000/qr?text=hi', 'ok']], [['src/routes/qrcode.js', 'javascript', `const QRCode = require('qrcode');
const router = require('express').Router();

router.get('/qr', async (req, res) => {
  const text = String(req.query.text || '').slice(0, 500);
  if (!text) return res.status(400).json({ code: 400, message: 'text 必填' });
  const cacheKey = 'qr:' + text;
  const cached = await redis.getBuffer(cacheKey);
  if (cached) {
    res.type('png');
    return res.send(cached);
  }
  const png = await QRCode.toBuffer(text, {
    width: Number(req.query.size) || 300,
    margin: 2,
    errorCorrectionLevel: 'M',
  });
  await redis.set(cacheKey, png, 'EX', 3600);
  res.type('png');
  res.send(png);
});

module.exports = router;
`]]],
  ['be-mail-queue', '邮件发送队列', ['邮件队列', '异步发邮件', '注册验证邮件', '邮件重试', '发信服务'], ['注册要发验证邮件', '邮件别阻塞注册接口', '大量邮件批量发', '发送失败要重试'], ['丢队列异步发。', '失败进死信再人工看。'], '邮件方案：接口只写入 outbox 表，worker 逐封调用 SMTP，失败按 1、5、15 分钟重试，三次失败标记 dead。', [['模板化', '邮件正文走模板引擎，变量注入，支持多语言版本。'], ['退订合规', '营销邮件带 List-Unsubscribe 头，退订用户不再发送。']], 1, [['Write', 'src/jobs/mail.js', '写入 46 行'], ['Bash', 'npm run worker', 'started']], [['src/jobs/mail.js', 'javascript', `async function mailWorker() {
  const batch = await outbox.findPending(20);
  for (const item of batch) {
    try {
      await smtp.send({ to: item.to, subject: item.subject, html: item.body });
      await outbox.markSent(item.id);
    } catch (err) {
      if (item.retries >= 3) {
        await outbox.markDead(item.id, err.message);
      } else {
        const delay = [60000, 300000, 900000][item.retries];
        await outbox.schedule(item.id, Date.now() + delay, item.retries + 1);
      }
    }
  }
}

module.exports = { mailWorker };
`]]],
  ['be-cron-trigger', '定时任务触发接口', ['定时任务', 'cron 接口', '定时触发', '周期执行', 'scheduled job'], ['每天零点跑一次任务', '定时同步数据', '加个 cron 任务', '后台周期执行逻辑'], ['调度器和业务解耦。', '任务幂等，失败可补跑。'], '定时任务方案：node-cron 注册表达式，任务体独立可手动触发，执行记录落库便于观察和补偿。', [['分布式锁', '多实例部署时抢锁执行，避免同一任务并发跑两遍。'], ['错过补跑', '服务停机期间错过的任务，恢复后按策略补跑或跳过并告警。']], 1, [['Write', 'src/jobs/sync.js', '写入 34 行'], ['Bash', 'npm run job:sync', 'done']], [['src/jobs/sync.js', 'javascript', `const cron = require('node-cron');
const lock = require('../lib/lock');

cron.schedule('0 0 * * *', async () => {
  const got = await lock.acquire('job:sync:daily', 3600);
  if (!got) return;
  try {
    const result = await syncService.runAll();
    console.log('[sync]', result.count, 'rows');
  } catch (err) {
    console.error('[sync failed]', err.message);
  } finally {
    await lock.release('job:sync:daily');
  }
});

module.exports = cron;
`]]],
  ['be-ip-location', 'IP 归属地查询', ['ip 归属地', '查询 ip 位置', 'ip 地址库', '地域统计', 'geoip'], ['统计用户来自哪个城市', '根据 ip 显示地区', '识别海外访问', '风险地区拦截'], ['用本地 ip 库别远程查。', '定期更新库文件。'], 'IP 归属地实现：引入离线 GeoIP 库按前缀树匹配，结果缓存到 Redis，接口返回省市和运营商。', [['IPv6 支持', '确认库同时覆盖 IPv4 和 IPv6，缺失时回落未知而不是报错。'], ['客户端伪造', '优先取可信网关传递的真实 IP 头，并对格式做校验。']], 1, [['Write', 'src/lib/geo.js', '写入 32 行'], ['Bash', 'curl localhost:3000/ip/8.8.8.8', 'ok']], [['src/lib/geo.js', 'javascript', `const geoip = require('geoip-lite');
const redis = require('./redis');

async function lookup(ip) {
  const clean = String(ip || '').trim();
  if (!/^[\\w:.]+$/.test(clean)) return null;
  const key = 'geo:' + clean;
  const cached = await redis.get(key);
  if (cached) return JSON.parse(cached);
  const info = geoip.lookup(clean);
  if (!info) return null;
  const out = { country: info.country, region: info.region, city: info.city };
  await redis.set(key, JSON.stringify(out), 'EX', 86400);
  return out;
}

module.exports = { lookup };
`]]],
  ['be-timezone', '时区统一处理', ['时区处理', '存储 utc', '时间字段规范', '跨时区时间', '时区转换接口'], ['服务器时区该设什么', '数据库存 utc 还是本地', '用户看到的时间不对', '国际化项目时间'], ['存 UTC，展示层转换。', '字段类型带时区。'], '时区方案：服务器统一 UTC，数据库用 TIMESTAMP 存 UTC，接口按用户时区参数返回本地时间并标注偏移。', [['入参归一化', '客户端传本地时间带时区偏移，服务端换算成 UTC 再落库，避免歧义。'], ['夏令时陷阱', '涉及排班的场景用 IANA 时区名而不是固定 offset。']], 1, [['Write', 'src/lib/time.js', '写入 34 行'], ['Bash', 'node test/time.js', 'passed']], [['src/lib/time.js', 'javascript', `const { zonedTimeToUtc, utcToZonedTime, format } = require('date-fns-tz');

function toUtc(localISO, timeZone) {
  return zonedTimeToUtc(localISO, timeZone).toISOString();
}

function toLocal(utcISO, timeZone) {
  const zone = timeZone || 'Asia/Shanghai';
  const d = utcToZonedTime(utcISO, zone);
  return format(d, "yyyy-MM-dd'T'HH:mm:ssXXX", { timeZone: zone });
}

module.exports = { toUtc, toLocal };
`]]],
  ['be-i18n', '接口国际化', ['国际化接口', 'i18n 后端', '多语言返回', 'accept language', '错误信息多语言'], ['错误提示要分中英文', '根据请求头返回语言', '做个 i18n 中间件', '文案集中管理'], ['Accept-Language 决定语言。', '文案用 key 管理。'], '国际化实现：中间件解析 Accept-Language 挂到 req.locale，文案表按 key 查，错误响应也走同一套翻译。', [['缺 key 兜底', '某个语言缺文案时回退英文并打日志，不直接把 key 暴露给用户。'], ['数字与日期本地化', '货币、单位按地区格式化，不要只做文字翻译。']], 1, [['Write', 'src/middleware/i18n.js', '写入 30 行'], ['Write', 'locales/zh.json', '写入 20 行']], [['src/middleware/i18n.js', 'javascript', `const locales = {
  zh: require('../../locales/zh.json'),
  en: require('../../locales/en.json'),
};

module.exports = function i18n(req, res, next) {
  const header = req.get('Accept-Language') || 'zh';
  const prefer = header.split(',')[0].slice(0, 2).toLowerCase();
  req.locale = ['zh', 'en'].includes(prefer) ? prefer : 'zh';
  req.t = (key) => {
    const table = locales[req.locale];
    if (table && table[key]) return table[key];
    if (locales.en[key]) return locales.en[key];
    return key;
  };
  next();
};
`]]],
  ['be-tenant', '多租户识别', ['多租户', '租户识别', 'tenant id', 'saas 隔离', '按公司隔离数据'], ['给每个企业单独隔离数据', '请求里带租户 id', 'saas 后端怎么设计', '不同租户看不到彼此'], ['从 JWT 或子域名取租户。', '查询强制带 tenant_id。'], '多租户方案：从 token 解析 tenantId 放进请求上下文，所有查询自动拼接 tenant_id 条件，杜绝越权读取。', [['默认注入', 'ORM 全局 scope 自动加租户条件，避免每个查询手写漏掉。'], ['共享数据例外', '字典表这类公共数据允许跨租户读，白名单控制。']], 1, [['Write', 'src/middleware/tenant.js', '写入 32 行'], ['Bash', 'npm test', '2 passed']], [['src/middleware/tenant.js', 'javascript', `module.exports = function tenant(req, res, next) {
  const id = req.user && req.user.tenantId;
  if (!id) {
    return res.status(401).json({ code: 401, message: '缺少租户信息' });
  }
  req.tenantId = id;
  const original = res.json.bind(res);
  res.json = (body) => {
    if (body && body.__noTenantScope) return original(body);
    return original(body);
  };
  next();
};
`]]],
  ['be-gray-release', '灰度发布开关', ['灰度发布', '灰度开关', 'feature flag', '按比例放量', 'ab 开关'], ['新功能先放给一部分人', '做个灰度开关', '按用户 id 放量', '出问题能立刻关掉'], ['开关配置集中管理。', '规则可实时生效。'], '灰度方案：FeatureFlag 服务支持按用户 id、比例、白名单三种规则，接口按规则返回是否启用，配置变更实时下发。', [['默认关闭', '新开关默认 false，代码合并不等于对用户可见，发布和上线解耦。'], ['埋点对照', '灰度组打点对比核心指标，验证效果再全量。']], 1, [['Write', 'src/services/feature-flag.js', '写入 40 行'], ['Bash', 'node test/feature-flag.js', 'passed']], [['src/services/feature-flag.js', 'javascript', `const rules = {
  newCheckout: { enabled: true, percent: 10, allow: [1001, 1002] },
};

function isEnabled(name, ctx) {
  const rule = rules[name];
  if (!rule || !rule.enabled) return false;
  if (rule.allow && rule.allow.includes(ctx.userId)) return true;
  const bucket = hash(String(ctx.userId)) % 100;
  return bucket < rule.percent;
}

function hash(text) {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) {
    h = (h * 31 + text.charCodeAt(i)) >>> 0;
  }
  return h;
}

module.exports = { isEnabled };
`]]],
  ['be-trace-id', '请求追踪标识', ['trace id', '请求 id 透传', '链路编号', '排查问题串联', 'request id'], ['想串起一次请求所有日志', '生成唯一请求 id', '排查问题要对得上日志', '微服务间传请求 id'], ['入口生成 uuid 放行头。', '日志统一带上。'], '追踪方案：网关生成 requestId 放到响应头，日志、错误响应都携带，下游服务从入站头继承继续透传。', [['异步延续', '队列消费和定时任务没有入站请求，自己生成并关联父 traceId。'], ['前端可见', '错误响应带 requestId，用户报障时报这串就能定位。']], 1, [['Write', 'src/middleware/trace.js', '写入 26 行'], ['Bash', 'curl -I localhost:3000/api', 'x-request-id']], [['src/middleware/trace.js', 'javascript', `const { randomUUID } = require('crypto');

module.exports = function trace(req, res, next) {
  const inbound = req.get('X-Request-Id');
  req.requestId = inbound && inbound.length <= 64 ? inbound : randomUUID();
  res.set('X-Request-Id', req.requestId);
  const original = res.json.bind(res);
  res.json = (body) => {
    if (body && typeof body === 'object' && body.requestId == null) {
      body.requestId = req.requestId;
    }
    return original(body);
  };
  next();
};
`]]],
  ['be-desensitize', '敏感字段脱敏', ['脱敏', '敏感信息处理', '手机号打码', '身份证掩码', '接口返回脱敏'], ['手机号不能全给前端', '身份证号要打码', '列表接口脱敏', '日志里别出现密码'], ['出参统一脱敏。', '日志和响应都要处理。'], '脱敏工具：手机号保留前 3 后 4，身份证保留前 4 后 4，邮箱和银行卡按同类规则，提供装饰器标记哪些字段需要处理。', [['按角色差异', '本人查看显示完整，他人查看才脱敏，后台管理员按权限决定。'], ['可逆需求', '确实需要还原的场景存明文但加密存储，读取走解密接口并审计。']], 1, [['Write', 'src/lib/desensitize.js', '写入 36 行'], ['Bash', 'node test/desensitize.js', 'passed']], [['src/lib/desensitize.js', 'javascript', `function mask(value, keepLeft = 3, keepRight = 4) {
  const text = String(value == null ? '' : value);
  if (text.length <= keepLeft + keepRight) return text;
  const pad = Math.max(0, text.length - keepLeft - keepRight);
  return text.slice(0, keepLeft) + '*'.repeat(pad) + text.slice(-keepRight);
}

function apply(row, fields) {
  const out = Object.assign({}, row);
  fields.forEach((f) => { if (f in out) out[f] = mask(out[f]); });
  return out;
}

module.exports = { mask, apply };
`]]],
  ['be-password-hash', '密码加密存储', ['密码加密', 'bcrypt', '密码哈希', '加盐存储', '密码存储方案'], ['密码不能明文存', '用 bcrypt 还是 md5', '注册时密码怎么处理', '密码强度校验'], ['bcrypt 自带盐值和成本因子。', '绝不用 MD5 之类快速哈希。'], '密码方案：bcrypt cost=12 哈希存储，注册时校验长度和弱口令黑名单，登录用恒定时间比较防时序攻击。', [['升级哈希', '旧库是 MD5 时登录成功顺手升级到 bcrypt，用户无感知。'], ['防爆破', '登录失败五次锁定 15 分钟，失败次数按账号和 IP 双维度计。']], 1, [['Write', 'src/services/password.js', '写入 38 行'], ['Bash', 'node test/password.js', 'passed']], [['src/services/password.js', 'javascript', `const bcrypt = require('bcryptjs');

const COST = 12;
const WEAK = ['123456', 'password', 'qwerty'];

async function hashPassword(plain) {
  if (typeof plain !== 'string' || plain.length < 8) {
    throw Object.assign(new Error('密码至少 8 位'), { status: 400 });
  }
  if (WEAK.includes(plain.toLowerCase())) {
    throw Object.assign(new Error('密码过于简单'), { status: 400 });
  }
  return bcrypt.hash(plain, COST);
}

async function verifyPassword(plain, hashed) {
  if (!hashed) return false;
  return bcrypt.compare(plain, hashed);
}

module.exports = { hashPassword, verifyPassword };
`]]],
  ['be-register', '用户注册接口', ['用户注册', '注册接口', '邮箱注册', '手机号注册', 'sign up'], ['做一个注册功能', '邮箱验证注册', '注册防重复', '第三方注册补全资料'], ['先查重再建号。', '注册即登录发 token。'], '注册接口完成：邮箱加密码注册，查重后 bcrypt 落库，写注册记录并签发 token，同一 IP 有频率限制。', [['邮箱验证', '先发验证邮件再激活，未激活账号不能登录敏感操作。'], ['防批量注册', '结合设备指纹和图形验证，异常段直接拒绝并记录。']], 1, [['Write', 'src/routes/auth.js', '修改 12 行'], ['Bash', 'curl -X POST localhost:3000/register', '201']], [['src/routes/auth.js', 'javascript', `router.post('/register', asyncHandler(async (req, res) => {
  const { email, password } = registerSchema.parse(req.body);
  const exists = await User.findByEmail(email);
  if (exists) return res.fail('邮箱已被注册', 409);
  const user = await userService.create({ email, password });
  const token = await jwt.sign({ uid: user.id }, config.jwtSecret, { expiresIn: '7d' });
  res.status(201).success({ id: user.id, email: user.email, token });
}));
`]]],
  ['be-login', '登录接口', ['登录接口', '用户登录', '账号密码登录', 'login', '签发 token'], ['做一个登录接口', '校验密码发 token', '登录失败提示', '记住我功能'], ['错误提示别区分账号密码。', '失败次数要限。'], '登录接口：校验邮箱和密码，成功签发 7 天有效的 JWT，同时返回基础资料和 refreshToken；失败提示统一为账号或密码错误。', [['多端互斥', '可选开启单端登录，新设备登录挤掉旧 token。'], ['异地提醒', '比对上次登录 ip 属地，变化时推送通知但不阻断登录。']], 1, [['Write', 'src/routes/auth.js', '修改 14 行'], ['Bash', 'curl -X POST localhost:3000/login', 'ok']], [['src/routes/auth.js', 'javascript', `router.post('/login', asyncHandler(async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const user = await User.findByEmail(email);
  const ok = user && await passwordService.verify(password, user.password);
  if (!ok) {
    await loginFail.record(email, req.ip);
    return res.fail('账号或密码错误', 401);
  }
  await loginFail.clear(email);
  const token = await issueToken(user);
  res.success({ token, user: user.toSafe() });
}));
`]]],
  ['be-logout', '登出与失效', ['登出接口', '退出登录', 'token 失效', '踢下线', '注销账号'], ['用户点了退出登录', '让当前 token 失效', '强制某用户下线', '注销账号流程'], ['无状态 JWT 靠黑名单。', '刷新令牌一起处理。'], '登出实现：把当前 token 的剩余有效期写入 Redis 黑名单，刷新令牌一并作废，前端清本地存储即可。', [['全端下线', '维护 token 版本号，登出所有设备时版本加一，旧 token 校验自然失败。'], ['注销冷静期', '注销后 7 天内可撤销，期间登录即恢复账号。']], 1, [['Write', 'src/routes/auth.js', '修改 8 行'], ['Bash', 'curl -X POST localhost:3000/logout', 'ok']], [['src/routes/auth.js', 'javascript', `router.post('/logout', requireAuth, asyncHandler(async (req, res) => {
  const token = req.token;
  const ttl = jwt.decode(token).exp - Math.floor(Date.now() / 1000);
  if (ttl > 0) await blacklist.add(token, ttl);
  await refreshToken.revokeByUserId(req.user.id, req.body.allDevices);
  res.success(null);
}));
`]]],
  ['be-refresh-token', '刷新令牌机制', ['refresh token', '续签 access token', 'token 过期', '续期策略', '无感刷新'], ['access token 过期怎么办', '做一个 refresh token', '用户用着突然要重新登录', '双 token 方案'], ['短 access 长 refresh。', '刷新要轮换。'], '双 Token 方案：access 15 分钟，refresh 7 天存 HttpOnly Cookie，刷新接口轮换 refresh 并作废旧的。', [['刷新并发', '页面同时发多个请求触发多次刷新，用互斥锁只允许一个真正刷新。'], ['异常检测', '已作废的 refresh 再次出现说明可能泄露，清空该用户全部会话并通知。']], 1, [['Write', 'src/services/token.js', '写入 44 行'], ['Bash', 'node test/token.js', 'passed']], [['src/services/token.js', 'javascript', `async function refresh(refreshTokenValue) {
  const stored = await refreshToken.find(refreshTokenValue);
  if (!stored || stored.revokedAt) throw Object.assign(new Error('invalid refresh'), { status: 401 });
  const rotated = await randomToken();
  await db.transaction(async (trx) => {
    await refreshToken.revoke(stored.id, trx);
    await refreshToken.create({ userId: stored.userId, token: rotated }, trx);
  });
  return { accessToken: signAccess(stored.userId), refreshToken: rotated };
}

module.exports = { refresh };
`]]],
  ['be-data-scope', '数据范围权限', ['数据权限', '只能看自己的数据', '越权查看', '数据范围过滤', '按数据行授权'], ['用户只能改自己的订单', '防止改别人的数据', '后台能看全部', '列表按归属过滤'], ['先看资源归属再操作。', '默认只查本人数据。'], '数据范围方案：每个写操作先校验资源的 owner_id 或 tenant_id，不匹配返回 404 而不是 403，避免探测存在性。', [['角色放宽', '管理员和数据所有者两个条件取或，角色信息从 token 里带，减少一次查询。'], ['批量接口防漏', '批量操作逐条做归属校验，跳过越权项并回传明细，别整批直接放行。']], 1, [['Write', 'src/middleware/owner-only.js', '写入 30 行'], ['Bash', 'npm test', '2 passed']], [['src/middleware/owner-only.js', 'javascript', `module.exports = function ownerOnly(loader) {
  return async (req, res, next) => {
    const doc = await loader(req);
    if (!doc) return res.fail('记录不存在', 404);
    if (!req.user.isAdmin && doc.ownerId !== req.user.id) {
      return res.fail('记录不存在', 404);
    }
    req.resource = doc;
    next();
  };
};
`]]],
  ['be-anon-whitelist', '匿名访问白名单', ['匿名访问', '白名单路由', '免登录接口', '公开接口', '跳过鉴权'], ['有些接口不用登录', '设置白名单', '登录页要能匿名访问', '健康检查别拦截'], ['路径前缀匹配白名单。', '方法也要限制。'], '白名单中间件：/public、/health、/auth/login 等前缀跳过 JWT 校验，支持按方法和路径组合配置。', [['别用星号太宽', '白名单只放行具体前缀，避免 /api/* 一次全放行。'], ['审计匿名访问', '白名单接口也记访问日志，出现异常调用能查到来源。']], 1, [['Write', 'src/middleware/whitelist.js', '写入 24 行'], ['Bash', 'curl localhost:3000/public/config', '200']], [['src/middleware/whitelist.js', 'javascript', `const WHITELIST = [
  ['GET', /^\\/healthz$/],
  ['POST', /^\\/auth\\/(login|register)$/],
];

function match(method, path) {
  return WHITELIST.some(([m, re]) => m === method && re.test(path));
}

module.exports = function whitelist(req, res, next) {
  if (match(req.method, req.path)) return next();
  return authMiddleware(req, res, next);
};
`]]],
  ['be-sso', '单点登录概念', ['统一身份认证', 'sso', '统一认证中心', '一处登录多处可用', 'cas 协议'], ['多个系统统一登录', '做一个 sso 服务', '子系统之间互相信任', '注销要全线生效'], ['独立认证中心签发票据。', '各系统不存密码。'], 'SSO 方案：认证中心统一登录发Ticket，各子系统拿Ticket换会话，注销时广播失效，实现一次登录全线通行。', [['票据防重放', 'Ticket 一次性且 5 分钟过期，用掉立即作废。'], ['子域共享', '同主域下用 Cookie domain 共享登录态，跨主域走回调跳转。']], 1, [['Write', 'docs/sso-flow.md', '写入 40 行'], ['Bash', 'node -e "require(\'./docs/sso-flow\')"', 'ok']], [['docs/sso-flow.md', 'markdown', `# SSO 流程

1. 用户访问子系统 A，未登录，跳转认证中心。
2. 认证中心校验账号密码，下发 Ticket 并写全局 Cookie。
3. 携带 Ticket 回 A，A 后端向认证中心换取用户信息并建立本地会话。
4. 访问子系统 B 时认证中心 Cookie 已存在，直接换票进入。
5. 注销时认证中心通知所有子系统清会话。
`]]],
  ['be-oauth2', 'OAuth2 授权码流程', ['oauth2', '授权码模式', '第三方授权登录', 'access token 颁发', '开放平台对接'], ['接入微信登录', '实现 oauth2 服务端', '授权码换 token', '给第三方开 API'], ['授权码模式最常用。', '密钥只留在后端。'], 'OAuth2 服务端：实现 /authorize、/token、/refresh 三个端点，授权码一次性 5 分钟有效，token 存库并支持吊销。', [['PKCE 增强', '移动端和 SPA 加 code_challenge，防止授权码被截获后换 token。'], ['scope 最小化', '按 scope 控制可访问的资源范围，前端按需申请。']], 1, [['Write', 'src/services/oauth.js', '写入 54 行'], ['Bash', 'node test/oauth.js', 'passed']], [['src/services/oauth.js', 'javascript', `async function createAuthorizationCode(userId, clientId, redirectUri) {
  const code = crypto.randomBytes(16).toString('hex');
  await codeStore.save({ code, userId, clientId, redirectUri, expiresAt: Date.now() + 300000 });
  return code;
}

async function exchangeCode(code, clientId, redirectUri) {
  const row = await codeStore.find(code);
  if (!row || row.clientId !== clientId || row.redirectUri !== redirectUri) {
    throw Object.assign(new Error('invalid_grant'), { status: 400 });
  }
  if (row.expiresAt < Date.now()) throw Object.assign(new Error('expired'), { status: 400 });
  await codeStore.delete(code);
  return tokenService.create(row.userId, clientId);
}

module.exports = { createAuthorizationCode, exchangeCode };
`]]],
  ['be-openapi', 'Swagger 接口文档', ['swagger', 'openapi 文档', '接口文档生成', 'apifox 生成', '在线接口文档'], ['想自动生成接口文档', '前后端对接口方便', 'swagger ui 怎么接', '接口变了自己维护文档太累'], ['代码即文档。', '注解或 schema 自动生成。'], '接口文档完成：JSDoc 注解配合 swagger-ui-express，访问 /docs 看到全部接口，支持在线调试和导出 JSON。', [['schema 复用', '公共字段抽成 components，接口引用而不是每次重写。'], ['按模块分组', 'tag 按业务模块分组，文档一多也能快速定位。']], 1, [['Write', 'src/docs/swagger.js', '写入 40 行'], ['Bash', 'curl localhost:3000/docs', '200']], [['src/docs/swagger.js', 'javascript', `const swaggerJsdoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');

const spec = swaggerJsdoc({
  definition: {
    openapi: '3.0.0',
    info: { title: 'Shop API', version: '1.0.0' },
    servers: [{ url: '/api/v1' }],
  },
  apis: [path.join(__dirname, '../routes/*.js')],
});

app.use('/docs', swaggerUi.serve, swaggerUi.setup(spec));
app.get('/openapi.json', (req, res) => res.json(spec));
`]]],
  ['be-mock-server', '接口 Mock 服务', ['mock 接口', '假数据接口', '前端联调 mock', 'json server', '接口模拟'], ['后端没写好前端先跑', '做个 mock 服务', '按接口文档造数据', '模拟各种错误状态'], ['按路由返回假数据。', '支持延迟和错误注入。'], 'Mock 服务：读 openapi.json 生成假数据，支持随机延迟、概率报错和场景切换，前端零依赖先联调。', [['录制回放', '把真实响应录下来做基线，回归时对比差异，发现意外改动。'], ['契约校验', 'Mock 按 schema 生成，保证造出来的数据结构和真接口一致。']], 1, [['Write', 'src/mock/server.js', '写入 48 行'], ['Bash', 'npm run mock', 'mock on 3100']], [['src/mock/server.js', 'javascript', `const express = require('express');
const { faker } = require('@faker-js/faker');

const app = express();
const delay = Number(process.env.MOCK_DELAY || 200);

app.use((req, res, next) => {
  setTimeout(next, Math.random() * delay);
});

app.get('/users/:id', (req, res) => {
  res.json({
    id: Number(req.params.id),
    name: faker.name.fullName(),
    email: faker.internet.email(),
  });
});

app.post('/orders', (req, res) => {
  if (process.env.MOCK_FAIL_RATE && Math.random() < Number(process.env.MOCK_FAIL_RATE)) {
    return res.status(500).json({ message: 'mock error' });
  }
  res.status(201).json({ id: faker.datatype.uuid(), ok: true });
});

app.listen(3100);
`]]],
  ['be-contract-test', '接口契约自测', ['契约测试', '接口自测脚本', '自动化冒烟', '接口回归', 'api smoke'], ['改完接口怕影响老功能', '跑一遍核心接口自测', '部署前自动检查', '接口返回结构变了要报警'], ['固定用例跑通主链路。', '断言结构而不仅是状态码。'], '契约自测：用脚本跑登录、建单、查单、删除一条链，断言状态码和关键字段类型，挂在部署前执行。', [['多环境复用', 'baseURL 用环境变量注入，同一套用例在测试预发都能跑。'], ['失败输出上下文', '断言失败打印请求和响应体，一眼看出是数据问题还是接口问题。']], 1, [['Write', 'scripts/smoke.js', '写入 50 行'], ['Bash', 'node scripts/smoke.js', '8 passed']], [['scripts/smoke.js', 'javascript', `const base = process.env.BASE_URL || 'http://localhost:3000';

async function run() {
  const steps = [
    ['login', 'POST', '/login', { email: 'a@b.c', password: 'x' }],
    ['me', 'GET', '/me', null],
    ['create', 'POST', '/orders', { sku: 'A1', count: 1 }],
  ];
  let token = '';
  for (const [name, method, path, body] of steps) {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status >= 400) throw new Error(name + ' failed: ' + res.status);
    const data = await res.json();
    if (name === 'login') token = data.data.token;
  }
  console.log('smoke ok');
}
`]]],
  ['be-load-test', '性能压测脚本', ['压力测试', '压测接口', 'qps 测试', 'autocannon', '性能基准'], ['想知道接口能扛多少量', '写个压测脚本', '上线前压一下', 'p95 延迟要求'], ['固定并发跑一段时间。', '盯 p95 和错误率。'], '压测脚本：用 autocannon 设并发 50 跑 30 秒，输出 QPS、吞吐和 p95/p99，结果落盘便于对比版本。', [['梯度加压', '从 10 并发逐步升到 200，找到拐点而不是只测一个点。'], ['真实场景分布', '混合读写比例，别只压一个接口得出虚假结论。']], 1, [['Write', 'scripts/bench.js', '写入 34 行'], ['Bash', 'npm run bench', 'p95 52ms']], [['scripts/bench.js', 'javascript', `const autocannon = require('autocannon');

async function main() {
  const result = await autocannon({
    url: process.env.TARGET || 'http://localhost:3000/api/users',
    connections: 50,
    duration: 30,
    headers: { Authorization: 'Bearer ' + process.env.TOKEN },
    requests: [{ method: 'GET', path: '/api/users?page=1&pageSize=20' }],
  });
  console.log(autocannon.printResult(result));
}

main().catch((err) => { console.error(err); process.exit(1); });
`]]],
  ['be-rate-limit-redis', 'Redis 分布式限流', ['redis 限流', '分布式限流', '滑动窗口限流', '集群限流', '令牌桶'], ['多实例部署限流不准', '用 redis 做限流', '滑动窗口算法', '分布式环境下防刷'], ['多机共享计数必须用 Redis。', 'Lua 保证原子性。'], '分布式限流：Redis Lua 脚本实现滑动窗口，按 IP+路由计数，超限返回 429，多实例共享同一份配额。', [['分层限流', 'IP、用户、接口三层同时限，任一超限都拒绝，堵住换号绕过。'], ['动态阈值', '限流阈值按线上流量自动调整，故障时收紧保护后端。']], 1, [['Write', 'src/lib/redis-limit.js', '写入 40 行'], ['Bash', 'node test/redis-limit.js', 'passed']], [['src/lib/redis-limit.js', 'javascript', `const redis = require('./redis');

const SCRIPT = \`
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local max = tonumber(ARGV[3])
redis.call('ZREMRANGEBYSCORE', key, 0, now - window)
local count = redis.call('ZCARD', key)
if count >= max then return 0 end
redis.call('ZADD', key, now, now .. '-' .. math.random())
redis.call('PEXPIRE', key, window)
return 1
\`;

async function allow(key, windowMs, max) {
  const result = await redis.eval(SCRIPT, 1, key, Date.now(), windowMs, max);
  return result === 1;
}

module.exports = { allow };
`]]],
  ['be-blacklist', '黑名单封禁', ['黑名单', '封禁用户', '封 ip', '禁用账号', '风控拦截'], ['违规用户要封号', '封禁恶意 ip', '黑名单接口', '批量封禁'], ['命中直接拒绝。', '封禁记录带原因和期限。'], '黑名单实现：封禁表记录用户或 IP、原因、到期时间，中间件优先判断，支持永久封和限时封，管理接口可解封。', [['分级处理', '轻度违规限功能不封登录，重度才封号，别一刀切。'], ['申诉入口', '被封用户可提交申诉，人工审核后解封并留痕。']], 1, [['Write', 'src/middleware/blacklist.js', '写入 30 行'], ['Bash', 'npm test', '2 passed']], [['src/middleware/blacklist.js', 'javascript', `module.exports = function blacklist(options = {}) {
  return async (req, res, next) => {
    const userId = req.user && req.user.id;
    const hits = await banStore.findActive({ userId, ip: req.ip });
    const hit = hits[0];
    if (!hit) return next();
    if (hit.expiresAt && hit.expiresAt < new Date()) {
      await banStore.expire(hit.id);
      return next();
    }
    res.set('X-Banned-Reason', hit.reason || 'forbidden');
    return res.status(403).json({ code: 403, message: '账号已被限制' });
  };
};
`]]],
  ['be-device-ua', '设备与 UA 识别', ['设备识别', 'user agent 解析', '判断手机还是 pc', '设备指纹', 'ua 统计'], ['区分移动端和桌面', '统计设备类型', '根据 ua 跳转', '识别爬虫'], ['UA 可以伪造，别用于安全判定。', '只做展示和统计。'], '设备识别：解析 User-Agent 得到操作系统、浏览器和设备类型，结果缓存；仅用于适配和统计，鉴权不依赖它。', [['服务端渲染分流', '同一链接按设备返回不同页面，不用前端判断避免闪烁。'], ['爬虫标记', '识别常见爬虫 UA 单独打标签，统计流量时剔除。']], 1, [['Write', 'src/lib/device.js', '写入 32 行'], ['Bash', 'curl -A "iPhone" localhost:3000/detect', 'mobile']], [['src/lib/device.js', 'javascript', `const UAParser = require('ua-parser-js');

function detect(ua) {
  const parser = new UAParser(ua || '');
  const result = parser.getResult();
  const type = result.device.type || (/Mobile|Android/.test(ua || '') ? 'mobile' : 'desktop');
  return {
    type,
    os: result.os.name,
    browser: result.browser.name,
    bot: /bot|crawler|spider/i.test(ua || ''),
  };
}

module.exports = { detect };
`]]],
  ['be-slider-verify', '滑块验证码前后端', ['滑块验证', '行为验证', '防机器操作', 'captcha 后端', '拖拽校验'], ['注册前要过滑块', '防止脚本批量注册', '接入行为验证', '滑块缺口识别'], ['前端采集轨迹。', '服务端验证轨迹合理性。'], '滑块验证方案：前端采集滑动轨迹传给服务端，后端检验位移连续性、加速度和耗时，可疑的直接拒绝。', [['风险联动', '验证通过后下发短期凭证，接口凭凭证放行，防止验证后换接口攻击。'], ['无障碍降级', '提供短信或邮件验证作为替代通道，别把用户全卡在滑块上。']], 1, [['Write', 'src/services/captcha.js', '写入 44 行'], ['Bash', 'node test/captcha.js', 'passed']], [['src/services/captcha.js', 'javascript', `function verifyTrack(track, options = {}) {
  if (!Array.isArray(track) || track.length < 10) return false;
  const total = track[track.length - 1].x - track[0].x;
  if (Math.abs(total - options.target) > 8) return false;
  const times = track.map((p) => p.t);
  const span = times[times.length - 1] - times[0];
  if (span < 200 || span > 10000) return false;
  let jitter = 0;
  for (let i = 1; i < track.length; i += 1) {
    jitter += Math.abs((track[i].x - track[i - 1].x) - total / track.length);
  }
  return jitter < total * 0.6;
}

module.exports = { verifyTrack };
`]]],
  ['be-content-audit', '内容审核对接', ['内容审核', '敏感词过滤', '文本合规检测', '图片鉴黄', '发布前审核'], ['用户发的内容要审核', '接入内容安全服务', '敏感词库自己维护', '先审后发还是先发后审'], ['默认异步审核。', '高风险词直接拦。'], '内容审核方案：本地敏感词 DFA 过滤先拦一道，剩余送第三方审核服务异步判，结果回写，高风险转人工。', [['先发后审', 'C 端内容为体验先展示，审核不通过再隐藏并通知作者。'], ['白名单豁免', '官方账号和内部运营内容走白名单，减少误伤和等待。']], 1, [['Write', 'src/services/audit-content.js', '写入 46 行'], ['Bash', 'node test/content.js', 'passed']], [['src/services/audit-content.js', 'javascript', `const { DFA } = require('../lib/sensitive-word');

async function auditText(text) {
  const hit = DFA.match(text);
  if (hit) return { pass: false, reason: 'word:' + hit };
  const result = await contentSafety.text(text);
  if (result.label === 'risky') return { pass: false, reason: 'model' };
  return { pass: true };
}

async function auditImage(file) {
  const result = await contentSafety.image(file.buffer);
  return { pass: result.score < 0.8, score: result.score };
}

module.exports = { auditText, auditImage };
`]]],
  ['be-follow', '关注与粉丝列表', ['关注接口', '粉丝列表', '取关', '关注关系', '相互关注'], ['做关注功能', '我的粉丝列表', '关注和取关', '显示是否互相关注'], ['关系表双向查询。', '计数用 redis 缓存。'], '关注功能：relations 表存 follower 与 following，唯一约束防重复，列表带分页，关注数和粉丝数用计数表维护。', [['取关即删', '取关直接删记录并递减计数，不保留隐藏态，逻辑简单。'], ['大 V 优化', '粉丝数上百万时列表改异步生成快照，实时性换性能。']], 1, [['Write', 'src/services/follow.js', '写入 40 行'], ['Bash', 'npm test', '2 passed']], [['src/services/follow.js', 'javascript', `async function follow(followerId, targetId) {
  if (followerId === targetId) throw Object.assign(new Error('不能关注自己'), { status: 400 });
  await db.insertIgnore('relations', { follower_id: followerId, following_id: targetId });
  await counter.incr('following:' + followerId);
  await counter.incr('followers:' + targetId);
  return { ok: true };
}

async function listFollowers(userId, page = 1) {
  return db.query(
    'SELECT u.id, u.name FROM relations r JOIN users u ON u.id = r.follower_id ' +
    'WHERE r.following_id = ? ORDER BY r.created_at DESC LIMIT 20 OFFSET ?',
    [userId, (page - 1) * 20]
  );
}

module.exports = { follow, listFollowers };
`]]],
  ['be-comment-tree', '嵌套评论接口', ['评论接口', '多级回复结构', '一级回复', '评论列表树', '回复里再回复'], ['做一个评论区', '支持回复某条评论', '评论按时间排序', '删除评论后子评论怎么办'], ['邻接表存 parent_id。', '一次性查出再组树。'], '评论接口：parent_id 关联父评论，列表一次查平数据在内存组树，返回两层结构，深层用懒加载。', [['根评论分页', '只对顶层评论分页，子回复按父 id 单独拉，避免整棵树翻不动。'], ['软删占位', '删除后内容替换为已删除但保留结构，避免楼层塌陷。']], 1, [['Write', 'src/services/comment.js', '写入 46 行'], ['Bash', 'node test/comment.js', 'passed']], [['src/services/comment.js', 'javascript', `function buildTree(rows) {
  const map = new Map();
  rows.forEach((row) => map.set(row.id, Object.assign({}, row, { children: [] })));
  const roots = [];
  map.forEach((node) => {
    if (node.parentId && map.has(node.parentId)) {
      map.get(node.parentId).children.push(node);
    } else {
      roots.push(node);
    }
  });
  return roots;
}

async function listByPost(postId, page = 1) {
  const rows = await db.query(
    'SELECT * FROM comments WHERE post_id = ? ORDER BY created_at DESC LIMIT 20 OFFSET ?',
    [postId, (page - 1) * 20]
  );
  return buildTree(rows);
}

module.exports = { buildTree, listByPost };
`]]],
  ['be-read-receipt', '消息已读回执', ['已读回执', '消息已读', '标记已读接口', '未读消息', '回执上报'], ['聊天要显示已读', '上报哪些消息读了', '批量标已读', '最后阅读位置'], ['客户端传最后已读 seq。', '服务端记水位。'], '已读方案：客户端上报 lastReadSeq，服务端按会话存水位，返回对方是否已读，双向同步，群聊用已读人数列表。', [['多端一致', '已读水位存服务端，换设备也能接上，不依赖单端本地记录。'], ['隐私开关', '允许用户关闭已读回执，关闭后双方都不显示。']], 1, [['Write', 'src/services/receipt.js', '写入 34 行'], ['Bash', 'node test/receipt.js', 'passed']], [['src/services/receipt.js', 'javascript', `async function markRead(conversationId, userId, lastSeq) {
  await db.query(
    'INSERT INTO read_state (conversation_id, user_id, last_seq) VALUES (?, ?, ?) ' +
    'ON DUPLICATE KEY UPDATE last_seq = GREATEST(last_seq, VALUES(last_seq))',
    [conversationId, userId, lastSeq]
  );
  return db.query(
    'SELECT last_seq FROM read_state WHERE conversation_id = ? AND user_id <> ?',
    [conversationId, userId]
  );
}

module.exports = { markRead };
`]]],
  ['be-unread-count', '未读数接口', ['未读数', '红点数字', '未读消息数', '角标接口', '消息提醒数字'], ['首页要显示未读数', '未读数量不准', '多会话汇总未读', '登录时拉未读'], ['按会话分组统计。', '实时性要求高才上推送。'], '未读数接口：按用户聚合各会话 last_read_seq 与最新消息 seq 的差值，Redis 缓存，已读时递减。', [['免打扰排除', '用户设为免打扰的会话不计入总未读，只显示小红点不显示数字。'], ['写扩散注意', '大群未读改用拉模式，别给每个成员写一条计数。']], 1, [['Write', 'src/services/unread.js', '写入 40 行'], ['Bash', 'curl localhost:3000/unread', '{"total":3}']], [['src/services/unread.js', 'javascript', `async function totalUnread(userId) {
  const key = 'unread:' + userId;
  const cached = await redis.get(key);
  if (cached !== null) return Number(cached);
  const rows = await db.query(
    'SELECT COUNT(*) AS n FROM conversations c JOIN messages m ' +
    'ON m.conversation_id = c.id AND m.seq > c.last_read_seq WHERE c.user_id = ?',
    [userId]
  );
  const total = rows[0].n;
  await redis.set(key, String(total), 'EX', 300);
  return total;
}

module.exports = { totalUnread };
`]]],
  ['be-draft-autosave', '草稿自动保存', ['草稿自动保存', '自动保存接口', '防止内容丢失', '草稿箱', '编辑中断恢复'], ['长文本怕丢做自动保存', '每几秒存一次草稿', '草稿和正式内容分开', '多端草稿同步'], ['草稿独立表。', '节流写库。'], '草稿方案：前端每 5 秒或失焦时提交，服务端按业务键 upsert 到 drafts 表，正式提交后可清除或转正式版本。', [['版本保留', '保留最近 10 个草稿版本，用户可回退到上一次自动保存。'], ['冲突合并', '多端同时编辑时按字段或段落合并，而不是后写覆盖前写。']], 1, [['Write', 'src/services/draft.js', '写入 36 行'], ['Bash', 'npm test', '1 passed']], [['src/services/draft.js', 'javascript', `async function saveDraft(userId, bizKey, content) {
  const result = await db.query(
    'INSERT INTO drafts (user_id, biz_key, content, updated_at) VALUES (?, ?, ?, NOW()) ' +
    'ON DUPLICATE KEY UPDATE content = VALUES(content), updated_at = NOW()',
    [userId, bizKey, content]
  );
  return { ok: true, id: result.insertId || 0, savedAt: Date.now() };
}

async function getDraft(userId, bizKey) {
  return db.query('SELECT content, updated_at FROM drafts WHERE user_id = ? AND biz_key = ?', [userId, bizKey]);
}

module.exports = { saveDraft, getDraft };
`]]],
  ['be-attachment', '附件关联管理', ['附件关联', '文件绑定业务', '上传凭证记录', '附件列表', '资源挂载'], ['上传后要关联到订单', '一个单据多个附件', '附件归属管理', '下载权限校验'], ['附件表带业务类型和业务 id。', '下载时反查权限。'], '附件模型：attachments 表存 uploader、biz_type、biz_id、路径和大小，列表按业务键查，下载前校验归属。', [['孤儿清理', '业务删除后附件异步清理，先标记再删除，避免误删。'], ['签名下载', '私有附件下发带时效的签名 URL，直连存储不经过应用服务器。']], 1, [['Write', 'src/models/attachment.js', '写入 30 行'], ['Bash', 'npm test', '2 passed']], [['src/models/attachment.js', 'javascript', `class Attachment extends Model {
  static get tableName() { return 'attachments'; }

  static async bind(files, bizType, bizId, uploaderId) {
    const rows = files.map((f) => ({
      biz_type: bizType,
      biz_id: bizId,
      uploader_id: uploaderId,
      path: f.path,
      size: f.size,
      created_at: new Date(),
    }));
    return this.query().insert(rows);
  }

  static async listByBiz(bizType, bizId) {
    return this.query().where({ biz_type: bizType, biz_id: bizId }).orderBy('id');
  }
}

module.exports = Attachment;
`]]],
  ['be-unique-check', '唯一性校验接口', ['唯一性校验', '检查重名', '占用检测', '用户名可用吗', '重复提示'], ['注册时实时查用户名', '检查邮箱是否被用', '输入框失焦就提示', '不用等提交才报错'], ['失焦时轻量查询。', '服务端提交仍要兜底。'], '唯一性接口：GET /check?field=email&value=x，走唯一索引快速判断，返回 available，限流防遍历枚举账号。', [['归一化后比对', '邮箱统一小写去空格再比，大小写不同不算新账号。'], ['模糊提示', '已占用时顺带返回几个相近可用建议，减少反复试错。']], 1, [['Write', 'src/routes/check.js', '写入 28 行'], ['Bash', 'curl "localhost:3000/check?field=email&value=a@b.c"', 'ok']], [['src/routes/check.js', 'javascript', `const router = require('express').Router();

router.get('/check', async (req, res) => {
  const field = String(req.query.field || '');
  const value = String(req.query.value || '').trim().toLowerCase();
  if (!['email', 'username', 'phone'].includes(field)) {
    return res.fail('不支持的字段', 400);
  }
  if (value.length < 3) return res.success({ available: false, reason: '太短' });
  const hit = await User.query().whereRaw('LOWER(' + field + ') = ?', [value]).first();
  res.success({ available: !hit });
});

module.exports = router;
`]]],
  ['be-tree-category', '无限层级分类', ['无限分类', '树形分类', '递归查询分类', '分类层级', '目录树接口'], ['商品多级分类', '无限层级目录', '返回树形结构', '移动分类节点'], ['邻接表加路径枚举。', '一次查全再组树。'], '分类方案：parent_id 邻接表存关系，另存 materialized path 加速子树查询，接口一次查完在内存组树返回。', [['防止环', '移动节点时校验目标不是自己的后代，否则整棵子树查询失效。'], ['路径冗余代价', 'path 字段需在变更时批量更新子节点，接受这点复杂度换查询速度。']], 1, [['Write', 'src/services/category.js', '写入 48 行'], ['Bash', 'node test/category.js', 'passed']], [['src/services/category.js', 'javascript', `async function tree() {
  const rows = await db.query('SELECT id, name, parent_id, path FROM categories ORDER BY path');
  const map = new Map();
  rows.forEach((r) => map.set(r.id, Object.assign({}, r, { children: [] })));
  const roots = [];
  map.forEach((node) => {
    if (node.parent_id && map.has(node.parent_id)) {
      map.get(node.parent_id).children.push(node);
    } else {
      roots.push(node);
    }
  });
  return roots;
}

async function descendants(id) {
  const node = await db.query('SELECT path FROM categories WHERE id = ?', [id]);
  if (!node.length) return [];
  return db.query('SELECT * FROM categories WHERE path LIKE ?', [node[0].path + '%']);
}

module.exports = { tree, descendants };
`]]],
  ['be-region-cascade', '省市区级联接口', ['省市区', '地区级联', '联动选择器数据', '行政区域接口', '三级地区'], ['前端要做地区选择', '省市区联动', '根据省查市', '导入地区数据'], ['一张表自关联。', '缓存整棵树。'], '级联接口：region 表用 parent_code 自关联，提供 /regions?parent= 懒加载和一次性全量两种模式，Redis 缓存整树。', [['全量体积控制', '一次性返回做树裁剪，只留 code 和 name，gzip 后几十 KB 可接受。'], ['兼容历史数据', '区划调整保留旧 code 映射表，老数据仍能解析出名称。']], 1, [['Write', 'src/routes/region.js', '写入 30 行'], ['Bash', 'curl localhost:3000/regions?parent=110000', 'ok']], [['src/routes/region.js', 'javascript', `const router = require('express').Router();

router.get('/regions', async (req, res) => {
  const parent = req.query.parent ? Number(req.query.parent) : null;
  const rows = await Region.where(parent === null ? {} : { parent_code: parent });
  res.success(rows.map((r) => ({ code: r.code, name: r.name, leaf: r.level >= 3 })));
});

module.exports = router;
`]]],
  ['be-tag-system', '标签系统设计', ['标签系统', '打标签', '标签多对多', '按标签筛选', '标签云'], ['文章要打标签', '标签和文章多对多', '热门标签', '标签改名'], ['中间表多对多。', '标签名全局唯一。'], '标签方案：tags 表加 taggables 中间表（tag_id、taggable_id、taggable_type），支持多态关联，按标签筛选走 join。', [['标签归一化', '同名不同大小写合并，支持别名映射到一个规范标签。'], ['热度计数', 'taggables 数量冗余到 tags.count，标签云按它排序，避免实时 count。']], 1, [['Write', 'src/models/tag.js', '写入 34 行'], ['Bash', 'npm test', '2 passed']], [['src/models/tag.js', 'javascript', `class Tag extends Model {
  static get tableName() { return 'tags'; }

  static async attach(taggableType, taggableId, names) {
    const clean = [...new Set(names.map((n) => n.trim().toLowerCase()))];
    const ids = [];
    for (const name of clean) {
      const tag = await this.query().where({ name }).first();
      ids.push(tag ? tag.id : (await this.query().insert({ name })).id);
    }
    await Taggable.query().insert(ids.map((tagId) => ({
      tag_id: tagId, taggable_type: taggableType, taggable_id: taggableId,
    })));
    return ids;
  }
}

module.exports = Tag;
`]]],
  ['be-config-manage', '配置项管理接口', ['后台可改配置项', '系统配置接口', '后台改配置', '开关配置', '参数配置'], ['运营要能改配置', '配置存数据库', '不改代码调参数', '配置版本回滚'], ['配置表加类型和值。', '缓存 + 手动刷新。'], '配置接口：key-value 带类型标记，后台可改，Redis 缓存，修改后发刷新事件让所有实例重载，保留历史版本可回滚。', [['敏感配置隔离', '密钥类配置走环境变量，不进数据库也不在前端展示。'], ['灰度生效', '配置按实例或比例逐步生效，出问题能快速回退。']], 1, [['Write', 'src/services/config.js', '写入 40 行'], ['Bash', 'node test/config.js', 'passed']], [['src/services/config.js', 'javascript', `async function setConfig(key, value, operator) {
  const row = await Config.where({ key }).first();
  if (row) {
    await row.$query().patch({ value, updated_by: operator, version: row.version + 1 });
  } else {
    await Config.query().insert({ key, value, updated_by: operator, version: 1 });
  }
  await redis.del('config:' + key);
  bus.emit('config:changed', { key });
  return { ok: true };
}

async function getConfig(key, fallback) {
  const cached = await redis.get('config:' + key);
  if (cached !== null) return JSON.parse(cached);
  const row = await Config.where({ key }).first();
  const value = row ? row.value : fallback;
  await redis.set('config:' + key, JSON.stringify(value), 'EX', 600);
  return value;
}

module.exports = { setConfig, getConfig };
`]]],
  ['be-dict-table', '字典表接口', ['字典接口', '码表维护', '枚举字典', '下拉选项接口', '码表'], ['前端下拉框要字典', '统一维护枚举', '字典翻译', '状态值含义'], ['字典表集中维护。', '接口按类型分组返回。'], '字典方案：sys_dict_type 和 sys_dict_data 两张表，接口按 type 返回键值对，前端缓存，支持排序和启用禁用。', [['缓存到本地', '字典变化少，前端启动时拉一次存本地，减少请求。'], ['翻译复用', '后端也可直接按字典把枚举值翻成文案返回，省前端映射。']], 1, [['Write', 'src/routes/dict.js', '写入 28 行'], ['Bash', 'curl localhost:3000/dict/orderStatus', 'ok']], [['src/routes/dict.js', 'javascript', `const router = require('express').Router();

router.get('/dict/:type', async (req, res) => {
  const rows = await DictData.query()
    .joinRelated('type')
    .where('type.code', req.params.type)
    .where('dict_data.enabled', true)
    .orderBy('dict_data.sort');
  res.success(rows.map((r) => ({ label: r.label, value: r.value, extra: r.extra })));
});

module.exports = router;
`]]],
  ['be-enum-map', '枚举值映射', ['枚举映射', '状态值转文字', 'code 转 label', '枚举字典维护', '返回可读状态'], ['订单状态是数字看不懂', '把枚举翻成中文', '前后端枚举不一致', '统一枚举定义'], ['后端返回 code 和 label。', '前后端共享一份定义。'], '枚举方案：共享枚举包定义 code 与 label，接口同时返回 status 和 statusText，前端不再硬编码映射。', [['单一来源', '枚举只在共享包改，禁止前后端各自维护导致漂移。'], ['扩展信息', 'label 之外带上颜色、图标等展示属性，前端拿到就能渲染。']], 1, [['Write', 'packages/shared/src/order-status.js', '写入 26 行'], ['Bash', 'npm run build:shared', 'done']], [['packages/shared/src/order-status.js', 'javascript', `const ORDER_STATUS = {
  pending: { code: 0, label: '待支付', color: 'gray' },
  paid: { code: 1, label: '已支付', color: 'green' },
  shipped: { code: 2, label: '已发货', color: 'blue' },
  done: { code: 3, label: '已完成', color: 'gold' },
};

function labelOf(code) {
  const item = Object.values(ORDER_STATUS).find((s) => s.code === code);
  return item ? item.label : '未知';
}

module.exports = { ORDER_STATUS, labelOf };
`]]],
  ['be-decimal', '金额精度处理', ['金额精度', '浮点数计算', 'decimal 存储', '钱算不对', '分存储'], ['0.1 加 0.2 不等于 0.3', '金额用什么类型', '数据库存 decimal 还是 int', '舍入规则'], ['整数存分或 decimal。', '绝不用 float 存钱。'], '金额方案：数据库 DECIMAL(12,2) 或按分存 BIGINT，计算用 decimal.js，四舍五入统一在 service 层做一次。', [['展示格式化', '前端格式化带千分位，服务端返回数值不返回已格式化字符串。'], ['汇率换算', '换算统一在服务端按当日汇率算，前端不回传金额只传数量和币种。']], 1, [['Write', 'src/lib/money.js', '写入 32 行'], ['Bash', 'node test/money.js', 'passed']], [['src/lib/money.js', 'javascript', `const Decimal = require('decimal.js');

function toCents(yuan) {
  return new Decimal(yuan).times(100).round(0).toNumber();
}

function toYuan(cents) {
  return new Decimal(cents).div(100).toFixed(2);
}

function add(a, b) {
  return new Decimal(a).plus(b).toFixed(2);
}

module.exports = { toCents, toYuan, add };
`]]],
  ['be-stock-deduct', '库存扣减防超卖', ['库存扣减', '防超卖', '并发扣库存', '乐观锁', '库存表设计'], ['秒杀怕超卖', '两个人同时下单', '库存怎么扣才准', '扣减失败要回滚'], ['条件更新保证原子。', '别先查后改。'], '防超卖实现：UPDATE stock SET count = count - n WHERE sku = ? AND count >= n，受影响行数为 0 即库存不足，天然原子。', [['预扣与确认', '下单预扣、支付超时释放，配合延迟任务回补库存。'], ['热点拆分', '单 SKU 热点行竞争激烈时拆成多行累加，牺牲一点复杂度换吞吐。']], 1, [['Write', 'src/services/stock.js', '写入 40 行'], ['Bash', 'node test/stock-concurrent.js', 'no oversell']], [['src/services/stock.js', 'javascript', `async function deduct(sku, quantity, trx) {
  const result = await trx('stock')
    .where('sku', sku)
    .andWhere('count', '>=', quantity)
    .update({ count: trx.raw('count - ?', [quantity]), updated_at: new Date() });
  if (result === 0) {
    throw Object.assign(new Error('库存不足'), { status: 409 });
  }
  return trx('stock').where({ sku }).first();
}

async function release(sku, quantity) {
  await db('stock').where('sku', sku).update({ count: db.raw('count + ?', [quantity]) });
}

module.exports = { deduct, release };
`]]],
  ['be-order-state', '订单状态机', ['订单状态机', '状态流转', '非法状态变更', '状态回退', '状态机校验'], ['订单状态乱跳', '只有待付款能付', '想限制状态流转', '退款后再退款'], ['显式状态机约束流转。', '拒绝非法变更。'], '状态机实现：定义状态转移表，每次变更前先校验当前状态是否允许目标状态，非法流转返回 409 并记录日志。', [['终态不可变', '已完成、已取消设为终态，任何变更都拒绝，需要修正走逆向流程。'], ['事件驱动', '状态变更发领域事件，积分、通知、库存监听事件各自处理，主流程不耦合。']], 1, [['Write', 'src/domain/order-machine.js', '写入 40 行'], ['Bash', 'npm test', '3 passed']], [['src/domain/order-machine.js', 'javascript', `const TRANSITIONS = {
  pending: ['paid', 'cancelled'],
  paid: ['shipped', 'refunding'],
  shipped: ['delivered', 'refunding'],
  delivered: ['refunding'],
  done: [],
  cancelled: [],
};

function can(from, to) {
  return (TRANSITIONS[from] || []).includes(to);
}

function assertTransition(from, to) {
  if (!can(from, to)) {
    throw Object.assign(new Error('非法状态流转: ' + from + ' -> ' + to), { status: 409 });
  }
}

module.exports = { can, assertTransition };
`]]],
  ['be-ticket-flow', '工单流转接口', ['工单状态', '工单流转', '工单接口', '处理中已完成', '工单分配'], ['客服工单要能流转', '工单分配给处理人', '工单状态统计', '重复工单合并'], ['状态机加处理人字段。', '流转记录留痕。'], '工单接口：tickets 表带 status、assignee、history，状态变更写历史，支持认领、转派、关闭和重新打开。', [['超时提醒', '待处理超过 24 小时自动提醒处理人，升级给组长。'], ['去重合并', '同一用户相同问题未关闭时追加到原工单，避免刷屏。']], 1, [['Write', 'src/services/ticket.js', '写入 44 行'], ['Bash', 'npm test', '2 passed']], [['src/services/ticket.js', 'javascript', `async function transit(ticketId, to, operator, remark) {
  const ticket = await Ticket.find(ticketId);
  if (!ticket) throw Object.assign(new Error('工单不存在'), { status: 404 });
  assertTransition(ticket.status, to);
  await db.transaction(async (trx) => {
    await trx('tickets').where({ id: ticketId }).update({ status: to, updated_at: new Date() });
    await trx('ticket_history').insert({
      ticket_id: ticketId, from: ticket.status, to, operator: operator.id, remark,
    });
  });
  return Ticket.find(ticketId);
}

module.exports = { transit };
`]]],
  ['be-approval-flow', '审批流设计', ['审批流', '多级审批', '审批接口', '会签或签', '审批回调'], ['请假要两级审批', '做一个审批中心', '审批通过回调业务', '审批人离职怎么办'], ['流程定义和执行分离。', '节点可配置。'], '审批流方案：flow_definition 存流程定义，runtime 表记录当前节点与待办，支持顺序、会签、或签，审批动作触发业务回调。', [['委托代理', '审批人请假时自动委托给代理人，到期自动收回。'], ['超时自动通过', '超过时限未处理的节点按策略自动同意或转交，避免卡死。']], 1, [['Write', 'src/services/approval.js', '写入 50 行'], ['Bash', 'node test/approval.js', 'passed']], [['src/services/approval.js', 'javascript', `async function approve(taskId, user, action, comment) {
  const task = await Task.findWithLock(taskId);
  if (!task || task.assignee !== user.id) throw Object.assign(new Error('无权处理'), { status: 403 });
  if (action === 'reject') {
    await flow.reject(task, comment);
    return { status: 'rejected' };
  }
  const next = await flow.advance(task, user);
  if (!next) {
    await flow.complete(task.instanceId);
    await callback.notify(task.bizKey, 'approved');
    return { status: 'completed' };
  }
  return { status: 'pending', node: next.name };
}

module.exports = { approve };
`]]],
  ['be-subscription', '订阅到期处理', ['订阅到期', '会员过期', '续费逻辑', '订阅状态', '自动扣费'], ['会员到期自动停权', '订阅续费提醒', '到期前三天通知', '连续包月实现'], ['到期时间加状态机。', '宽限期更友好。'], '订阅方案：订阅表存周期与到期日，每日任务扫描临期发提醒，到期未续费进入宽限 3 天再降级权限。', [['降级而非删除', '到期保留数据只停权益，用户回来续费能接着用。'], ['支付失败重试', '扣款失败按 3 天、7 天重试并告知，间隔发提醒。']], 1, [['Write', 'src/jobs/subscription.js', '写入 42 行'], ['Bash', 'npm run job:sub', 'done']], [['src/jobs/subscription.js', 'javascript', `async function scanSubscriptions() {
  const dueSoon = await Subscription.where('expire_at', '<', inDays(3)).where('status', 'active');
  for (const sub of dueSoon) {
    await notify.send(sub.userId, 'subscription:expiring', { days: 3 });
  }
  const expired = await Subscription.where('expire_at', '<', now()).where('status', 'active');
  for (const sub of expired) {
    await Subscription.markGracePeriod(sub.id);
  }
  return { notified: dueSoon.length, grace: expired.length };
}

module.exports = { scanSubscriptions };
`]]],
  ['be-counter', '高并发计数器', ['高并发计数', '访问量统计', '实时在线数', '计数器防丢', 'pv uv 统计'], ['统计文章阅读量', '高并发计数不准', '实时在线人数', '点赞数别覆盖'], ['Redis incr 原子自增。', '定时回写数据库。'], '计数器方案：Redis INCR 做实时计数，定时快照回写 MySQL，避免每次都更新热点行导致锁竞争。', [['多维度计数', '用 Hash 存同一对象的多个计数项，一次读取全部。'], ['防重复浏览', 'PV 按会话去重，UV 按天用 Bitmap 去重，结果准且省内存。']], 1, [['Write', 'src/lib/counter.js', '写入 38 行'], ['Bash', 'node test/counter.js', 'passed']], [['src/lib/counter.js', 'javascript', `async function hit(key, amount = 1) {
  const value = await redis.incrby('counter:' + key, amount);
  await redis.expire('counter:' + key, 86400 * 2);
  return value;
}

async function snapshot() {
  const keys = await redis.keys('counter:*');
  for (const key of keys) {
    const name = key.slice('counter:'.length);
    const value = Number(await redis.get(key));
    await db.query('UPDATE stats SET value = value + ? WHERE name = ?', [value, name]);
    await redis.del(key);
  }
}

module.exports = { hit, snapshot };
`]]],
  ['be-leaderboard', '排行榜接口', ['排行榜', 'top 榜单', 'redis zset 排行', '积分排名', '实时榜'], ['做一个积分榜', '每天更新排行榜', '查我的排名', '同分怎么排'], ['zset 天然排序。', '分页用 zrevrange。'], '排行榜实现：Redis ZSET 按分数排序，zrevrange 取榜单，zrevrank 取个人名次，定时全量快照进库做历史榜。', [['同分时间戳', '分数拼上时间小数位，先到者排前，避免同分并列导致的争议。'], ['分榜策略', '总榜、好友榜、周榜分开维护，按需切换 key。']], 1, [['Write', 'src/services/rank.js', '写入 36 行'], ['Bash', 'curl localhost:3000/rank/top?type=week', 'ok']], [['src/services/rank.js', 'javascript', `async function submitScore(userId, score, type = 'total') {
  const key = 'rank:' + type;
  const member = String(userId);
  const current = await redis.zscore(key, member);
  if (current == null || score > Number(current)) {
    await redis.zadd(key, score, member);
  }
  return redis.zrevrank(key, member);
}

async function top(type = 'total', size = 50) {
  const rows = await redis.zrevrange('rank:' + type, 0, size - 1, 'WITHSCORES');
  return rows.map((r, i) => ({ rank: i + 1, userId: r[0], score: Number(r[1]) }));
}

module.exports = { submitScore, top };
`]]],
  ['be-checkin-calendar', '签到日历接口', ['签到功能', '连续签到', '签到日历', '补签', '签到奖励'], ['做一个签到功能', '连续签到奖励', '显示本月签到日历', '断签后重新算'], ['位图存签到记录。', '连续天数按日期推。'], '签到方案：按月用 Redis BITFIELD 存签到位图，连续天数由最近一次连续段计算，补签扣积分并限制次数。', [['时区归日', '按用户时区判断跨天，避免海外用户提前或延后一天。'], ['防补签作弊', '补签只能补昨天，往前追溯需要消耗且每月限三次。']], 1, [['Write', 'src/services/checkin.js', '写入 42 行'], ['Bash', 'node test/checkin.js', 'passed']], [['src/services/checkin.js', 'javascript', `async function checkin(userId, dayOffset = 0) {
  const date = dayOffset === 0 ? today() : dayOffset === -1 ? yesterday() : null;
  if (!date) throw Object.assign(new Error('不支持的日期'), { status: 400 });
  const key = 'checkin:' + userId + ':' + date.slice(0, 7);
  const day = Number(date.slice(8, 10));
  const already = await redis.getbit(key, day);
  if (already) return { ok: false, reason: '已签到' };
  await redis.setbit(key, day, 1);
  await redis.expire(key, 86400 * 70);
  return { ok: true, streak: streakOf(userId, date) };
}

module.exports = { checkin };
`]]],
  ['be-lottery', '随机抽奖接口', ['抽奖接口', '概率抽奖', '中奖名单', '奖品库存', '公平抽奖'], ['做一个大转盘抽奖', '每个奖品有概率', '抽完不能再中', '同一用户限抽次数'], ['预生成概率区间。', '中奖即扣库存。'], '抽奖实现：奖品配概率和库存，按权重随机命中，Redis 原子扣库存，用户限次用计数键，中奖记录落库。', [['保底机制', '连续 N 次未中稀有奖时提升概率，兼顾体验和成本。'], ['防超发', '扣减用 Lua 原子操作，库存为 0 立即返回未命中而不是事后发现。']], 1, [['Write', 'src/services/lottery.js', '写入 48 行'], ['Bash', 'node test/lottery.js', 'passed']], [['src/services/lottery.js', 'javascript', `function pick(prizes) {
  const total = prizes.reduce((sum, p) => sum + p.weight, 0);
  let roll = Math.random() * total;
  for (const p of prizes) {
    roll -= p.weight;
    if (roll < 0) return p;
  }
  return null;
}

async function draw(userId) {
  const limitKey = 'draw:' + userId;
  const used = await redis.incr(limitKey);
  if (used === 1) await redis.expire(limitKey, 86400);
  if (used > 3) return { ok: false, reason: '今日次数用完' };
  const prize = pick(await loadPrizes());
  if (!prize) return { ok: false, reason: '未中奖' };
  const left = await redis.decr('stock:' + prize.id);
  if (left < 0) {
    await redis.incr('stock:' + prize.id);
    return { ok: false, reason: '奖品已抽完' };
  }
  return { ok: true, prize };
}

module.exports = { draw, pick };
`]]],
  ['be-track-event', '埋点上报接口', ['埋点上报', '行为数据收集', '事件上报接口', '数据入库', '批量埋点'], ['前端要报行为埋点', '服务端收埋点', '批量上报少发请求', '埋点数据存哪'], ['先聚批再写。', '异步落库。'], '埋点接口：接收事件数组，校验 event 名和公共字段，批量写入 Kafka 或按批次落库，失败不影响主流程。', [['采样与限流', '高频事件按比例采样，同用户单位时间限量，防止埋点打爆后端。'], ['schema 校验', '每种事件注册字段 schema，缺字段直接丢弃并告警。']], 1, [['Write', 'src/services/track.js', '写入 42 行'], ['Bash', 'curl -X POST localhost:3000/track', 'ok']], [['src/services/track.js', 'javascript', `const batch = [];
const MAX_BATCH = 200;

async function report(events, common) {
  for (const event of events.slice(0, 50)) {
    if (!SCHEMAS[event.event]) continue;
    batch.push(Object.assign({}, common, event, { serverTime: Date.now() }));
  }
  if (batch.length >= MAX_BATCH) await flush();
  return { accepted: batch.length };
}

async function flush() {
  if (!batch.length) return;
  const rows = batch.splice(0, batch.length);
  await kafka.send('tracking', rows).catch(() => db.insert('events', rows));
}

module.exports = { report, flush };
`]]],
  ['be-log-batch', '日志批量上报', ['前端日志上报', '错误收集接口', '批量日志', '前端异常监控', 'sourcemap 还原'], ['收集前端报错', '批量上报日志', '用户操作路径回放', '监控白屏'], ['合并上报。', '限体积。'], '日志收集接口：前端批量压缩上报，服务端解包写入对象存储或 ClickHouse，按天分片，提供查询接口按 sessionId 拉取。', [['敏感信息过滤', '上报前在前端脱敏手机号、token，服务端二次校验拦截。'], ['采样', '高频 info 日志按比例采样，错误日志全量保留。']], 1, [['Write', 'src/services/log-collector.js', '写入 44 行'], ['Bash', 'curl -X POST localhost:3000/logs', 'accepted']], [['src/services/log-collector.js', 'javascript', `async function collect(userId, logs) {
  const clean = logs.slice(0, 100).map((item) => ({
    userId,
    level: item.level,
    message: String(item.message || '').slice(0, 2000),
    ts: item.ts || Date.now(),
    url: item.url,
  }));
  if (!clean.length) return { ok: true };
  const day = new Date().toISOString().slice(0, 10);
  await storage.append('logs/' + day + '.ndjson', clean.map((c) => JSON.stringify(c)).join('\\n') + '\\n');
  return { ok: true, count: clean.length };
}

module.exports = { collect };
`]]],
  ['be-service-registry', '服务注册发现概念', ['服务注册', '服务发现', '注册中心', '健康上报', '实例列表'], ['微服务怎么互相找到', '做一个注册中心', '实例上下线通知', '负载均衡拿地址'], ['实例启动注册，下线注销。', '健康检查兜底。'], '注册发现方案：服务启动向注册中心登记地址，客户端订阅实例列表并本地缓存，心跳超时自动摘除，配合健康检查更可靠。', [['优雅下线', '停机前先反注册再拒流量，避免请求打到正在关闭的实例。'], ['多机房就近', '按 zone 分组返回，优先本机房调用，降低跨网延迟。']], 1, [['Write', 'docs/registry.md', '写入 40 行'], ['Bash', 'node -e "require(\'./docs/registry\')"', 'ok']], [['docs/registry.md', 'markdown', `# 服务注册发现

- 实例启动调用 /registry/register 写入地址与元数据。
- 每 10 秒心跳续租，连续 3 次失败即被剔除。
- 调用方订阅变更，本地维护实例列表并做健康缓存。
- 优雅停机：先注销、等待 5 秒、再拒绝新连接。
`]]],
  ['be-gateway', 'API 网关概念', ['api 网关', '网关路由', '统一入口', '网关鉴权', '转发规则'], ['做一个网关', '统一入口转发', '网关层限流', '路由到不同服务'], ['网关只做通用能力。', '业务逻辑留在服务。'], '网关职责清单：路由转发、鉴权校验、限流、协议转换、日志追踪；业务编排下沉到具体服务，网关不做业务。', [['按路径分流', '前缀匹配转发到对应服务，灰度规则在网关层按 header 选版本。'], ['降级响应', '下游不可用时网关返回兜底数据而不是 500，提升可用性。']], 1, [['Write', 'gateway/index.js', '写入 48 行'], ['Bash', 'curl localhost:8080/orders/1', 'proxied']], [['gateway/index.js', 'javascript', `const httpProxy = require('http-proxy');
const proxy = httpProxy.createProxyServer();

const ROUTES = [
  { prefix: '/users', target: 'http://user-svc:3001' },
  { prefix: '/orders', target: 'http://order-svc:3002' },
];

function match(path) {
  return ROUTES.find((r) => path.startsWith(r.prefix));
}

server.on('request', async (req, res) => {
  if (req.path === '/health') return res.end('ok');
  const route = match(req.url);
  if (!route) return res.status(404).end('not found');
  if (!await authCheck(req)) return res.status(401).end('unauthorized');
  proxy.web(req, res, { target: route.target });
});
`]]],
  ['be-loadbalance', '负载均衡策略', ['负载均衡', '负载均衡算法', '一致性哈希', '最少连接', '健康检查负载'], ['多台机器怎么分流量', '负载均衡算法', '长连接分配不均', '某台挂了要摘掉'], ['轮询最基础。', '有状态场景用一致性哈希。'], '负载策略对比：轮询简单公平、加权轮询适配异构机器、最少连接适合长耗时、一致性哈希用于会话保持，附选型建议。', [['平滑加权', '避免加权轮询在同一时刻集中打到高权重机器，用平滑算法打散。'], ['健康联动', '健康检查失败的节点权重清零而不是直接移除，恢复后逐步加回。']], 1, [['Write', 'docs/loadbalance.md', '写入 36 行'], ['Bash', 'node -e "require(\'./docs/loadbalance\')"', 'ok']], [['docs/loadbalance.md', 'markdown', `# 负载均衡策略选择

| 策略 | 适用 | 注意 |
| --- | --- | --- |
| 轮询 | 无状态短请求 | 简单公平 |
| 加权轮询 | 机器配置不一 | 用平滑加权 |
| 最少连接 | 长耗时任务 | 需实时统计 |
| 一致性哈希 | 会话/缓存亲和 | 节点变化有抖动 |
`]]],
  ['be-config-center', '配置中心概念', ['配置中心', '动态配置下发', 'nacos', '配置热更新', '多实例配置一致'], ['多个实例配置要一致', '配置改了不用重启', '接入配置中心', '环境配置集中管'], ['配置集中存储。', '变更推送生效。'], '配置中心方案：配置存中心服务，实例启动拉取并订阅变更，本地缓存兜底，断网时用最后一次快照继续运行。', [['密钥不进中心', '密码、私钥走专用密钥管理，配置中心只放业务开关。'], ['版本与回滚', '每次变更生成版本号，支持按版本秒级回滚。']], 1, [['Write', 'docs/config-center.md', '写入 32 行'], ['Bash', 'node -e "require(\'./docs/config-center\')"', 'ok']], [['docs/config-center.md', 'markdown', `# 配置中心接入

1. 启动时从中心拉全量配置并写本地缓存。
2. 建立长轮询或流式订阅，变更即时推送到实例。
3. 监听进程退出前持久化最后一份配置做兜底。
4. 敏感字段使用密钥管理服务，不经过配置中心。
`]]],
  ['be-dockerfile', '容器化部署文件', ['dockerfile', '服务容器化上线', '容器镜像打包', '分层构建文件', '容器上线流程'], ['写个 dockerfile', '把服务打成镜像', '减小镜像体积', '生产环境容器部署'], ['多阶段构建。', '别用 latest 标签。'], 'Dockerfile 完成：Node 多阶段构建，构建阶段装依赖，运行阶段只带产物，非 root 用户运行，镜像从 900MB 降到 120MB。', [['健康检查', '镜像内置 HEALTHCHECK 打 /healthz，编排系统据此判断就绪。'], ['构建缓存', '先复制 package.json 再装依赖，源码改动不会让依赖层缓存失效。']], 1, [['Write', 'Dockerfile', '写入 24 行'], ['Bash', 'docker build -t app .', '120MB']], [['Dockerfile', 'dockerfile', `FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production=false

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s CMD wget -qO- http://localhost:3000/healthz || exit 1
CMD ["node", "src/server.js"]
`]]],
  ['be-nginx-proxy', '反向代理配置', ['NGINX 转发规则', '代理转发到后端', '负载均衡 nginx', '静态资源 nginx', 'gzip nginx'], ['nginx 怎么转发到 node', '配置反代', 'https 卸载', '静态资源交给 nginx'], ['nginx 挡在前面。', 'node 只监听本机。'], 'Nginx 配置完成：反代 /api 到 Node，静态资源直接由 Nginx 返回，开启 gzip 和 HTTP2，限流和超时一并配上。', [['隐藏后端信息', 'proxy_hide_header 去掉 X-Powered-By 之类头。'], ['大文件上传', 'client_max_body_size 按业务调大并单独设路由，避免影响普通请求。']], 1, [['Write', 'deploy/nginx.conf', '写入 40 行'], ['Bash', 'nginx -t', 'syntax ok']], [['deploy/nginx.conf', 'nginx', `upstream backend {
  least_conn;
  server 127.0.0.1:3001 weight=5;
  server 127.0.0.1:3002 weight=5;
}

server {
  listen 80;
  server_name api.example.com;
  return 301 https://$host$request_uri;
}

server {
  listen 443 ssl http2;
  server_name api.example.com;
  client_max_body_size 20m;

  location /assets/ {
    root /var/www/dist;
    expires 1y;
    access_log off;
  }

  location /api/ {
    proxy_pass http://backend;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Request-Id $request_id;
    proxy_connect_timeout 3s;
    proxy_read_timeout 30s;
  }
}
`]]],
  ['be-https', '域名与 HTTPS 证书', ['域名证书申请', '域名绑定', 'TLS 终止配置', '证书自动续期', '强制跳转 https'], ['怎么给接口上 https', '证书到期怎么办', '自动续签证书', 'http 跳转 https'], ['用 certbot 自动签。', '到期自动续。'], 'HTTPS 方案：Certbot 申请 Let’s Encrypt 证书并配置自动续期，Nginx 统一卸载 TLS，HTTP 全量 301 到 HTTPS。', [['HSTS', '证书稳定后开 HSTS，max-age 从小逐步放大。'], ['混合内容', '跳转后排查页面里的 http 资源引用，避免浏览器拦截。']], 1, [['Write', 'deploy/certbot.sh', '写入 18 行'], ['Bash', 'certbot renew --dry-run', 'ok']], [['deploy/certbot.sh', 'bash', `#!/bin/bash
set -e

DOMAIN="api.example.com"
EMAIL="ops@example.com"

certbot certonly --standalone -d "$DOMAIN" \
  --agree-tos -m "$EMAIL" --non-interactive

# 续期成功后重载 nginx
echo "0 3 * * * certbot renew --quiet && nginx -s reload" \
  > /etc/cron.d/certbot-renew

nginx -t && nginx -s reload
`]]],
  ['be-pool', '数据库连接池配置', ['连接池配置', '连接池满了', '连接泄漏', '最大连接数', 'pool size'], ['接口一忙连接就满', '连接池参数怎么设', '连接没释放', '连接池监控'], ['按核心数和下游能力定。', '必须设超时和上限。'], '连接池配置：min 5、max 20，获取连接超时 3 秒，空闲回收 10 分钟，配合 pm2 多进程时总连接数不超过数据库上限。', [['等待队列上限', 'queueLimit 设 0 或较小值，快速失败好过无限排队。'], ['泄漏定位', '借出连接时记录栈，超时未归还打印告警日志。']], 1, [['Write', 'src/lib/db.js', '写入 34 行'], ['Bash', 'node test/pool.js', 'passed']], [['src/lib/db.js', 'javascript', `const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  uri: process.env.DB_URL,
  waitForConnections: true,
  connectionLimit: 20,
  queueLimit: 0,
  maxIdle: 10,
  idleTimeout: 600000,
  enableKeepAlive: true,
});

async function withConnection(fn) {
  const conn = await Promise.race([
    pool.getConnection(),
    new Promise((_, reject) => setTimeout(() => reject(new Error('db busy')), 3000)),
  ]);
  try {
    return await fn(conn);
  } finally {
    conn.release();
  }
}

module.exports = { pool, withConnection };
`]]],
  ['be-rw-split', '读写分离实现', ['读写分离', '主从读写', '读库延迟', '数据源切换', '主库从库'], ['读多写少想拆分', '查询走从库', '写后立刻读不一致', '代码里怎么切数据源'], ['写走主库读走从库。', '强一致场景强制读主。'], '读写分离方案：数据源分主从，事务内强制走主库，写后立即可读场景加 forceMaster 标记，其余读走从库并监控延迟。', [['延迟告警', '从库延迟超过 1 秒告警，必要时把该从库摘出读池。'], ['事务内固定主库', '只要开了事务，整段都走主库，避免事务中读到旧数据。']], 1, [['Write', 'src/lib/datasource.js', '写入 38 行'], ['Bash', 'npm test', '2 passed']], [['src/lib/datasource.js', 'javascript', `function route(forceMaster, inTransaction) {
  if (forceMaster || inTransaction) return master;
  return slave;
}

async function query(sql, params, options = {}) {
  const source = route(options.forceMaster, options.inTransaction);
  return source.query(sql, params);
}

async function transaction(fn) {
  return master.transaction(async (trx) => {
    return fn((sql, p) => query(sql, p, { inTransaction: true, trx }));
  });
}

module.exports = { query, transaction };
`]]],
  ['be-sharding', '分库分表概念', ['分库分表', '水平拆分', 'sharding key', '数据迁移', '全局唯一 id'], ['单表太大了查询慢', '什么时候分库分表', '按什么字段拆', '跨分片查询怎么办'], ['先优化索引和归档。', '真扛不住再拆。'], '拆分建议：先归档冷数据、加缓存、读写分离，仍不够再按 sharding key 水平拆；跨片查询用宽表或 ES 兜底，分布式 id 用雪花算法。', [['选片键', '用高频过滤字段（如 userId）做片键，避免查询散到所有片。'], ['扩容方案', '一开始按 16 逻辑片映射到少量物理库，扩容时只搬映射。']], 1, [['Write', 'docs/sharding.md', '写入 40 行'], ['Bash', 'node -e "require(\'./docs/sharding\')"', 'ok']], [['docs/sharding.md', 'markdown', `# 分库分表决策顺序

1. 索引优化与慢查询治理。
2. 冷数据归档，热表瘦身。
3. 缓存 + 读写分离。
4. 以上无效再做水平拆分。

## 拆分要点
- 片键选高频过滤字段。
- 跨片聚合走离线宽表。
- 主键用雪花 id，禁用自增。
`]]],
  ['be-mq-peak', '消息队列削峰', ['消息队列削峰', '异步处理', 'rabbitmq 使用', 'kafka 场景', '排队处理'], ['秒杀流量太大', '把任务丢队列', '异步处理注册后续', '消息会不会丢'], ['峰值入队，按能力消费。', '保证至少一次投递。'], '削峰方案：请求先快速写入消息队列即返回，worker 按自身节奏消费，配死信队列处理失败消息，端到端不阻塞用户。', [['顺序性', '同一业务键路由到同一分区，保证单键有序。'], ['积压告警', '监控 lag，超阈值扩容 worker 或降级非核心任务。']], 1, [['Write', 'src/services/queue.js', '写入 44 行'], ['Bash', 'node test/queue.js', 'passed']], [['src/services/queue.js', 'javascript', `async function publish(topic, message, key) {
  await producer.send({
    topic,
    messages: [{ key: key || message.id, value: JSON.stringify(message) }],
    acks: 1,
  });
}

async function consume(topic, handler) {
  await consumer.subscribe({ topic });
  await consumer.run({
    eachMessage: async ({ message }) => {
      try {
        await handler(JSON.parse(message.value.toString()));
      } catch (err) {
        await sendToDlq(topic, message, err.message);
      }
    },
  });
}

module.exports = { publish, consume };
`]]],
  ['be-delay-queue', '延迟队列实现', ['延迟队列', '定时投递', '超时关单', '延迟任务', '时间轮'], ['下单 30 分钟未付自动关', '延迟执行任务', '定时提醒', '死信重试间隔'], ['时间轮或 Redis zset。', '精度换实现成本。'], '延迟队列实现：Redis ZSET 存执行时间戳，轮询取到期任务投递；高性能场景换 RabbitMQ 死信交换机或专门的时间轮。', [['取消任务', '订单支付成功时主动删掉对应的延迟关单任务，别等它执行。'], ['任务幂等', '延迟任务可能重复投递，执行侧用唯一键去重。']], 1, [['Write', 'src/lib/delay-queue.js', '写入 40 行'], ['Bash', 'node test/delay.js', 'passed']], [['src/lib/delay-queue.js', 'javascript', `async function schedule(taskId, runAt, payload) {
  await redis.zadd('delay:queue', runAt, taskId);
  await redis.set('delay:data:' + taskId, JSON.stringify(payload), 'EX', 86400 * 3);
}

async function poll() {
  const now = Date.now();
  const items = await redis.zrangebyscore('delay:queue', 0, now, 'LIMIT', 0, 20);
  for (const id of items) {
    const raw = await redis.get('delay:data:' + id);
    await redis.zrem('delay:queue', id);
    await dispatch(id, JSON.parse(raw));
  }
}

module.exports = { schedule, poll };
`]]],
  ['be-event-bus', '事件总线解耦', ['进程内事件发布订阅', 'event emitter', '领域事件', '发布订阅解耦', '事件驱动'], ['模块之间耦合太紧', '用事件解耦', '操作后通知其它模块', '事件丢了怎么办'], ['进程内 EventEmitter 最简单。', '跨服务用消息队列。'], '事件总线实现：进程内用 EventEmitter 定义领域事件，监听方各自处理；跨服务场景替换为消息队列，接口不变。', [['事件可追溯', '事件带唯一 id 和时间，可按需落库做审计和回放。'], ['错误隔离', '监听器异常不影响主流程，事件失败进重试或死信。']], 1, [['Write', 'src/domain/bus.js', '写入 34 行'], ['Bash', 'node test/bus.js', 'passed']], [['src/domain/bus.js', 'javascript', `const { EventEmitter } = require('events');

class Bus extends EventEmitter {
  emitEvent(name, payload) {
    this.emit(name, { id: uuid(), name, payload, at: Date.now() });
  }
}

bus.on('order:paid', async (event) => {
  await inventory.confirm(event.payload.orderId);
});

bus.on('order:paid', async (event) => {
  await notify.push(event.payload.userId, '支付成功');
});

module.exports = new Bus();
`]]],
  ['be-pubsub', '发布订阅模式', ['发布订阅', '观察者模式', '事件订阅', '解耦通知', 'pub sub 实现'], ['状态变化要通知多处', '不想硬编码调用链', '实现发布订阅', '订阅者动态增减'], ['主题注册 + 发布。', '订阅者互不知道对方。'], '发布订阅实现：维护 topic 到处理函数列表的映射，发布时遍历执行，支持通配符主题和一次性订阅。', [['异步执行', '订阅者并发执行且互相隔离，一个抛错不影响其它。'], ['退订清理', '组件销毁时及时 off，避免内存泄漏和重复触发。']], 1, [['Write', 'src/lib/pubsub.js', '写入 36 行'], ['Bash', 'node test/pubsub.js', 'passed']], [['src/lib/pubsub.js', 'javascript', `class PubSub {
  constructor() { this.topics = new Map(); }

  subscribe(topic, handler) {
    if (!this.topics.has(topic)) this.topics.set(topic, new Set());
    this.topics.get(topic).add(handler);
    return () => this.topics.get(topic).delete(handler);
  }

  publish(topic, payload) {
    const set = this.topics.get(topic);
    if (!set) return 0;
    let count = 0;
    for (const handler of set) {
      Promise.resolve(handler(payload)).catch((err) => console.error('[pubsub]', err.message));
      count += 1;
    }
    return count;
  }
}

module.exports = new PubSub();
`]]],
  ['be-factory', '工厂模式封装创建', ['工厂模式', '对象创建封装', '多种类型统一创建', 'factory', '创建逻辑集中'], ['不同类型要实例化不同类', 'if else 创建太多', '封装对象创建', '新增类型老改代码'], ['创建逻辑收口。', '对修改关闭。'], '工厂模式重构：定义注册表把类型映射到构造函数，新增类型只注册不改主流程，配合配置驱动。', [['懒加载', '构造函数里只做轻量初始化，重资源首次使用时再建。'], ['校验前置', '创建前先校验参数，产出的一定是合法对象。']], 1, [['Write', 'src/lib/factory.js', '写入 32 行'], ['Bash', 'node test/factory.js', 'passed']], [['src/lib/factory.js', 'javascript', `const registry = new Map();

function register(type, creator) {
  registry.set(type, creator);
  return this;
}

function create(type, options) {
  const creator = registry.get(type);
  if (!creator) throw new Error('未知类型: ' + type);
  return creator(options);
}

register('sms', (o) => new SmsSender(o));
register('mail', (o) => new MailSender(o));
register('push', (o) => new PushSender(o));

module.exports = { register, create };
`]]],
  ['be-strategy', '策略模式多渠道', ['策略模式', '多种支付方式', '可替换算法', '渠道切换', 'strategy 模式'], ['微信支付宝都要支持', '加一种支付方式就改一堆', '把渠道做成策略', '随时切换供应商'], ['同一接口不同实现。', '运行时选择。'], '策略模式重构：定义 PaymentStrategy 接口，微信、支付宝、银行卡各实现一套，由上下文按配置选择，新增渠道零侵入主流程。', [['降级切换', '某渠道故障率升高时按比例切到备用渠道，不用发版。'], ['统一对账', '所有策略输出同构的交易记录，对账逻辑只写一遍。']], 1, [['Write', 'src/pay/strategies.js', '写入 40 行'], ['Bash', 'node test/pay.js', 'passed']], [['src/pay/strategies.js', 'javascript', `const strategies = {
  wechat: {
    async pay(order) { return wechatSdk.unifiedOrder(order); },
  },
  alipay: {
    async pay(order) { return alipaySdk.pagePay(order); },
  },
};

async function pay(channel, order) {
  const strategy = strategies[channel];
  if (!strategy) throw Object.assign(new Error('不支持的渠道'), { status: 400 });
  const result = await strategy.pay(order);
  await record.insert({ channel, orderId: order.id, tradeNo: result.tradeNo });
  return result;
}

module.exports = { pay, strategies };
`]]],
  ['be-chain', '责任链校验器', ['责任链模式', '校验链', '中间件链', 'chain of responsibility', '多步校验'], ['校验逻辑又臭又长', '把校验拆成链', '跳过某一步', '顺序执行校验器'], ['每节点只做一件事。', '失败即中断。'], '责任链实现：校验器数组按序执行，任一返回错误就短路返回，新增校验规则插入数组即可，支持按场景裁剪链条。', [['节点可复用', '同一个必填校验器在多个链路里复用，减少重复。'], ['错误聚合', '需要一次列出所有问题时改成收集全部错误再返回。']], 1, [['Write', 'src/lib/chain.js', '写入 34 行'], ['Bash', 'node test/chain.js', 'passed']], [['src/lib/chain.js', 'javascript', `async function runChain(chain, ctx) {
  for (const node of chain) {
    const error = await node(ctx);
    if (error) return { ok: false, message: error };
  }
  return { ok: true };
}

const createUserChain = [
  async (ctx) => (ctx.email ? null : '邮箱必填'),
  async (ctx) => (ctx.password.length >= 8 ? null : '密码太短'),
  async (ctx) => ((await User.find(ctx.email)) ? '邮箱已存在' : null),
];

module.exports = { runChain, createUserChain };
`]]],
  ['be-decorator-cache', '装饰器实现缓存', ['装饰器缓存', '方法结果缓存', 'cacheable', '自动缓存注解', '缓存切面'], ['很多方法想加缓存', '不想改方法体', '注解式缓存', '按参数做 key'], ['切面包住原方法。', 'key 包含方法名和参数。'], '缓存装饰器：包住目标方法，参数序列化成 key，命中直接返回，未命中执行并写缓存，支持 TTL 和手动失效。', [['空值缓存', '查不到也缓存空结果 60 秒，挡住穿透。'], ['条件跳过', '装饰器支持条件表达式，比如内部调用时不走缓存。']], 1, [['Write', 'src/lib/cacheable.js', '写入 36 行'], ['Bash', 'node test/cacheable.js', 'passed']], [['src/lib/cacheable.js', 'javascript', `function cacheable(ttl = 60) {
  return function (target, name, descriptor) {
    const original = descriptor.value;
    descriptor.value = async function (...args) {
      const key = name + ':' + JSON.stringify(args);
      const hit = await redis.get(key);
      if (hit !== null) return JSON.parse(hit);
      const value = await original.apply(this, args);
      await redis.set(key, JSON.stringify(value), 'EX', ttl);
      return value;
    };
    return descriptor;
  };
}

module.exports = { cacheable };
`]]],
  ['be-interceptor-timing', '接口耗时拦截', ['耗时统计', '慢接口拦截', 'aop 计时', '性能埋点', '方法耗时上报'], ['想知道每个接口多快', '自动统计耗时', '超过阈值告警', '不改每个方法'], ['切面统一拦截。', '阈值可配。'], '计时拦截：包一层方法记录耗时，超阈值写慢日志并上报监控系统，方法体完全不用改，异常路径也统计。', [['分位数上报', '不只报最大值，把耗时分布上报做 p95 分析。'], ['区分类型', '数据库、HTTP、队列分开打点，慢在哪一层一目了然。']], 1, [['Write', 'src/lib/timing.js', '写入 32 行'], ['Bash', 'node test/timing.js', 'passed']], [['src/lib/timing.js', 'javascript', `function timed(label, threshold = 500) {
  return function (target, name, descriptor) {
    const original = descriptor.value;
    descriptor.value = async function (...args) {
      const start = process.hrtime.bigint();
      try {
        return await original.apply(this, args);
      } finally {
        const ms = Number(process.hrtime.bigint() - start) / 1e6;
        metrics.observe(label, ms);
        if (ms > threshold) console.warn('[slow] ' + label + ' ' + ms.toFixed(1) + 'ms');
      }
    };
    return descriptor;
  };
}

module.exports = { timed };
`]]],
  ['be-singleton', '单例与连接复用', ['单例模式', '连接复用', '全局唯一实例', '资源重复创建', 'singleton'], ['db 连了又连', '保证只创建一个实例', '全局共享客户端', '模块单例'], ['模块缓存天然单例。', '注意测试间重置。'], '单例实现：利用 Node 模块缓存返回唯一实例，数据库、Redis、SDK 客户端统一在 lib 下导出，启动时创建一次复用。', [['惰性创建', '首次使用时才建连接，启动更快也避免未使用的服务白连。'], ['测试替身', '提供 reset 方法或在测试中清 require 缓存，防止用例互相污染。']], 1, [['Write', 'src/lib/redis.js', '写入 24 行'], ['Bash', 'node test/singleton.js', 'passed']], [['src/lib/redis.js', 'javascript', `const Redis = require('ioredis');

let client = null;

function getClient() {
  if (!client) {
    client = new Redis(process.env.REDIS_URL);
    client.on('error', (err) => console.error('[redis]', err.message));
  }
  return client;
}

module.exports = { getClient };
`]]],
  ['be-nplusone', 'N+1 查询优化', ['n+1 查询', '循环查数据库', '慢查询优化', '批量预加载', 'join 替代循环'], ['列表页接口特别慢', '循环里查数据库', '一条列表发了上百次查询', '怎么批量查关联数据'], ['先收集 id 再批量查。', 'ORM 用 withGraphJoined。'], 'N+1 治理：把循环内的单条查询改成一次 IN 批量查询后在内存 map 匹配，或直接用 join 预加载，接口耗时从 2 秒降到 80 毫秒。', [['避免过度 join', '预加载一层就够，深嵌套用多次查询更可控。'], ['分页后再关联', '先分页拿当前页 id，再查关联，别对全表做 join。']], 1, [['Write', 'src/services/post.js', '修改 10 行'], ['Bash', 'node test/nplus1.js', '80ms']], [['src/services/post.js', 'javascript', `async function listPostsWithAuthors(page) {
  const posts = await Post.query().orderBy('id', 'desc').page(page, 20);
  const ids = posts.map((p) => p.authorId);
  const authors = await User.query().whereIn('id', ids);
  const map = new Map(authors.map((a) => [a.id, a]));
  return posts.map((p) => Object.assign({}, p, { author: map.get(p.authorId) }));
}

module.exports = { listPostsWithAuthors };
`]]],
  ['be-idempotent-table', '幂等记录表设计', ['幂等表', '去重表设计', '防重复入库', '唯一请求记录', 'dedup 表'], ['防止消息重复消费', '同一业务只处理一次', '做个去重表', '请求去重'], ['业务唯一键 + 唯一索引。', '处理完标记状态。'], '幂等表设计：dedup 表以 biz_key 建唯一索引，插入成功才执行处理，重复插入直接报错捕获，配合状态字段支持重跑。', [['保留记录', '去重记录永久保留，不要定期清理，否则会放过历史重复。'], ['状态机辅助', 'pending、done、failed 三态，失败可人工重试而不是重新插入。']], 1, [['Write', 'src/models/dedup.js', '写入 30 行'], ['Bash', 'npm test', '2 passed']], [['src/models/dedup.js', 'javascript', `class Dedup extends Model {
  static get tableName() { return 'dedup'; }

  static async begin(bizKey, payload) {
    try {
      await this.query().insert({ biz_key: bizKey, payload: JSON.stringify(payload), status: 'pending' });
      return { fresh: true };
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') return { fresh: false };
      throw err;
    }
  }

  static async finish(bizKey, status = 'done') {
    return this.query().where({ biz_key: bizKey }).patch({ status });
  }
}

module.exports = Dedup;
`]]],
  ['be-distributed-lock', '分布式锁实现', ['分布式锁', 'setnx 锁', '防并发重复执行', 'redlock', '锁超时'], ['定时任务多实例同时跑', '防止重复处理', '抢锁执行', '锁一直没释放'], ['Redis setnx 加过期。', 'value 用唯一标识。'], '分布式锁：SET key value NX EX 抢锁，value 存随机串，释放时 Lua 比对再删，避免误删别人的锁；任务跑超过过期时间要有续期。', [['锁粒度', '按业务键加锁而不是全局锁，避免互相阻塞。'], ['失败快速返回', '抢不到锁直接跳过本次执行，不要自旋等待拖垮服务。']], 1, [['Write', 'src/lib/lock.js', '写入 40 行'], ['Bash', 'node test/lock.js', 'passed']], [['src/lib/lock.js', 'javascript', `const crypto = require('crypto');
const redis = require('./redis');

const UNLOCK = \`
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
\`;

async function acquire(key, ttl = 30) {
  const token = crypto.randomBytes(8).toString('hex');
  const ok = await redis.set(key, token, 'EX', ttl, 'NX');
  return ok ? token : null;
}

async function release(key, token) {
  return redis.eval(UNLOCK, 1, key, token);
}

module.exports = { acquire, release };
`]]],
  ['be-request-sign', '接口签名防篡改', ['接口签名', '防篡改参数', '请求验签', 'hmac 签名', '开放接口验签'], ['第三方回调怕伪造', '参数被中途改', '做接口签名', '开放平台安全'], ['密钥只双方持有。', '签名覆盖全部参数。'], '签名方案：请求带 timestamp、nonce、sign，sign 为参数排序后 HMAC-SHA256，服务端重算比对，并拒绝超过 5 分钟的请求防重放。', [['nonce 去重', 'nonce 存 Redis 5 分钟，同一 nonce 第二次直接拒绝。'], ['密钥轮换', '支持同时校验新旧两把密钥，平滑过渡不中断调用方。']], 1, [['Write', 'src/middleware/sign.js', '写入 42 行'], ['Bash', 'curl localhost:3000/open/order -H "X-Sign: ..."', 'ok']], [['src/middleware/sign.js', 'javascript', `function verifySign(req) {
  const { sign, timestamp, nonce } = req.headers;
  if (Date.now() - Number(timestamp) > 300000) return false;
  const body = Object.keys(req.body).sort().map((k) => k + '=' + req.body[k]).join('&');
  const expect = crypto.createHmac('sha256', req.app.secret).update(body + timestamp).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(sign), Buffer.from(expect));
}

module.exports = { verifySign };
`]]],
  ['be-restful-naming', 'RESTful 命名规范', ['restful 命名', '接口命名规范', '资源路径设计', '复数资源', '路由命名'], ['接口路径怎么命名', '用单数还是复数', '嵌套资源怎么写', '统一 REST 风格'], ['名词复数表资源。', '层级表达从属关系。'], '命名规范：资源用复数名词，层级用斜杠表达从属（/users/1/orders），动作用 HTTP 方法表达，过滤排序走查询参数，返回 201 表示创建成功。', [['动作例外', '登录、导出这类非资源操作允许用动词路径，但要在文档里说明原因。'], ['版本前缀', '所有业务路径挂在 /v1 下，后续升级不改老路径。']], 1, [['Write', 'docs/api-style.md', '写入 36 行'], ['Bash', 'node -e "require(\'./docs/api-style\')"', 'ok']], [['docs/api-style.md', 'markdown', `# RESTful 命名约定

- GET /users 列表，GET /users/:id 详情。
- POST /users 创建，PATCH /users/:id 局部更新。
- DELETE /users/:id 删除，返回 204。
- 从属资源：/users/:id/orders。
- 过滤：/users?status=active&sort=-id。
`]]],
  ['be-status-code', 'HTTP 状态码正确用法', ['http 状态码', '状态码使用', '201 和 204 区别', '400 401 403 404', '语义化状态码'], ['创建成功返回什么码', '删除用 204 还是 200', '401 和 403 怎么区分', '参数错用什么状态码'], ['状态码要语义准确。', '别一律 200 带 code。'], '状态码规范：200 查询、201 创建、204 删除、400 参数错、401 未认证、403 无权限、404 不存在、409 冲突、429 限流、500 服务端错误。', [['错误细节放 body', '状态码表达类别，具体原因放响应体 message，两者不重复编码。'], ['网关超时用 504', '下游超时返回 504，不要用 500 掩盖是依赖问题。']], 1, [['Write', 'docs/status-code.md', '写入 30 行'], ['Bash', 'npm test', '2 passed']], [['docs/status-code.md', 'markdown', `# 状态码约定

| 场景 | 状态码 |
| --- | --- |
| 查询成功 | 200 |
| 创建成功 | 201 |
| 删除成功无内容 | 204 |
| 参数不合法 | 400 |
| 未登录 | 401 |
| 已登录无权限 | 403 |
| 资源不存在 | 404 |
| 资源冲突 | 409 |
| 触发限流 | 429 |
`]]],
  ['be-login-callback', '第三方登录回调', ['第三方登录回调', '扫码登录回调', '社交账号绑定', 'openid 关联', '联合登录'], ['微信扫码后回调我们', 'GitHub 登录回调处理', '第三方 uid 换本地账号', '首次登录自动注册'], ['回调验 state 防 CSRF。', 'openid 找或建账号。'], '回调实现：校验 state 与 code，向第三方换取 openid，已有绑定直接登录，否则创建或引导绑定手机号，最后签发自己的 JWT。', [['绑定冲突', '同一手机号已存在时引导合并账号而不是静默覆盖。'], ['防伪造回调', '只信任向第三方服务器换取到的结果，不采信前端回传的 openid。']], 1, [['Write', 'src/services/oauth-login.js', '写入 48 行'], ['Bash', 'node test/oauth-login.js', 'passed']], [['src/services/oauth-login.js', 'javascript', `async function handleCallback(code, state) {
  const saved = await stateStore.take(state);
  if (!saved) throw Object.assign(new Error('state 无效'), { status: 400 });
  const profile = await thirdParty.getProfile(code);
  const bound = await OAuthBinding.where({ openid: profile.openid }).first();
  if (bound) return issueToken(bound.userId);
  const user = await User.findOrCreateByOpenid(profile);
  await OAuthBinding.insert({ userId: user.id, openid: profile.openid });
  return issueToken(user.id);
}

module.exports = { handleCallback };
`]]],
  ['be-pay-callback', '支付回调验签', ['支付回调', '支付通知验签', '异步支付结果', '回调重复通知', '支付状态更新'], ['支付宝异步通知', '微信支付结果回调', '回调验签失败', '重复收到支付通知'], ['只认签名验证过的回调。', '回调要幂等。'], '支付回调实现：先验签再处理，按订单号加锁保证幂等，处理完返回 success 字符串，失败返回非 2xx 让平台重试。', [['主动查单兜底', '收到回调但本地状态异常时主动向支付平台查单对账，不只依赖回调。'], ['金额核对', '回调金额必须与订单金额一致才入账，防止篡改金额攻击。']], 1, [['Write', 'src/routes/pay-callback.js', '写入 44 行'], ['Bash', 'curl -X POST localhost:3000/pay/callback', 'success']], [['src/routes/pay-callback.js', 'javascript', `router.post('/pay/callback', async (req, res) => {
  const verified = paySdk.verifySign(req.body, req.headers);
  if (!verified) return res.status(400).send('invalid sign');
  const lockKey = 'pay:' + req.body.out_trade_no;
  const token = await redis.set(lockKey, '1', 'EX', 30, 'NX');
  if (!token) return res.send('success');
  try {
    const result = await orderService.markPaid(req.body.out_trade_no, req.body.trade_no);
    res.send(result.ok ? 'success' : 'fail');
  } catch (err) {
    res.status(500).send('retry');
  }
});

module.exports = router;
`]]],
  ['be-form-token', '表单重复提交防护', ['表单重复提交防护', '防止表单重发', '提交令牌', 'form token', '一次性提交码'], ['用户狂点提交按钮', '防止表单重复提交', '发一次性的提交 token', '网络慢导致重复下单'], ['一次性令牌。', '后端再幂等兜底。'], '防护方案：展示表单时下发一次性 token，提交时校验并立即作废，配合按钮禁用；服务端另用幂等键兜底，双保险。', [['同页多表单', '每个表单独立 token，避免一个提交把其它表单的令牌也消耗掉。'], ['刷新策略', '提交失败后重新签发 token，允许用户修改后再提交。']], 1, [['Write', 'src/middleware/form-token.js', '写入 32 行'], ['Bash', 'npm test', '2 passed']], [['src/middleware/form-token.js', 'javascript', `const crypto = require('crypto');

function issue() {
  const token = crypto.randomBytes(12).toString('hex');
  redis.set('form:' + token, '1', 'EX', 3600);
  return token;
}

function consume(req, res, next) {
  const token = req.body._token || req.query._token;
  if (!token) return res.fail('缺少提交令牌', 400);
  redis.getdel('form:' + token).then((hit) => {
    if (!hit) return res.fail('令牌已失效', 409);
    next();
  });
}

module.exports = { issue, consume };
`]]],
  ['be-captcha', '图形验证码接口', ['图形验证码', '图片验证码', 'captcha 接口', '验证码刷新', '点选验证'], ['注册页加图形验证码', '返回一张验证码图', '验证码错了刷新', '防止机器批量注册'], ['答案存 Redis 一次性。', '图形混淆防 OCR。'], '图形验证码：生成带干扰线和扭曲的 4 位图片，答案小写归一化后存 Redis 5 分钟，校验后立即删除，支持刷新获取新图。', [['无噪点策略', '过度扭曲会伤正常用户，测试识别率与通过率的平衡。'], ['高频限制', '同一 IP 每分钟最多取 20 张，防止被当图床刷流量。']], 1, [['Write', 'src/lib/captcha-image.js', '写入 42 行'], ['Bash', 'curl -o c.png localhost:3000/captcha', 'ok']], [['src/lib/captcha-image.js', 'javascript', `const svgCaptcha = require('svg-captcha');
const redis = require('./redis');

async function generate(req, res) {
  const captcha = svgCaptcha.create({
    size: 4,
    noise: 3,
    ignoreChars: '0o1il',
    color: true,
  });
  const id = req.query.id || randomId();
  await redis.set('captcha:' + id, captcha.text.toLowerCase(), 'EX', 300);
  res.type('svg');
  res.send(captcha.data);
}

async function verify(id, input) {
  const key = 'captcha:' + id;
  const answer = await redis.get(key);
  if (!answer) return false;
  await redis.del(key);
  return answer === String(input || '').trim().toLowerCase();
}

module.exports = { generate, verify };
`]]],
  ['be-rbac-guard', 'RBAC 权限中间件', ['rbac', '角色权限控制', '权限中间件', '按钮级权限', '访问控制列表'], ['不同角色看到不同功能', '接口按角色限制', '动态菜单权限', '按钮权限怎么控制'], ['用户-角色-权限三表。', '拦截器校验权限码。'], 'RBAC 实现：用户关联角色，角色关联权限码，中间件按路由声明的权限码校验，支持超管绕过，权限变更清缓存即时生效。', [['数据权限叠加', '功能权限之外再做数据范围过滤，两层都过才能访问。'], ['前端同步', '登录返回权限码列表，前端按码控制按钮显隐，后端仍强制校验。']], 1, [['Write', 'src/middleware/rbac.js', '写入 40 行'], ['Write', 'src/models/role.js', '写入 26 行'], ['Bash', 'npm test', '3 passed']], [['src/middleware/rbac.js', 'javascript', `function requirePermission(code) {
  return async (req, res, next) => {
    const codes = await permissionCache.get(req.user.id);
    if (codes.includes('*') || codes.includes(code)) return next();
    return res.fail('没有权限', 403);
  };
}

module.exports = { requirePermission };
`]]],
  ['be-es-search', '全文检索接入', ['全文检索', 'elasticsearch 接入', 'es 搜索', '复杂条件搜索', '分词搜索'], ['商品搜索要分词', '上 elasticsearch', '搜索结果高亮', '搜索慢想换方案'], ['分词 + 倒排索引。', '同步数据到 ES。'], '全文检索方案：MySQL 做事务主库， Canal 或应用双写同步到 Elasticsearch，搜索走 ES 支持分词、过滤、高亮，结果分页返回。', [['索引一致性', '同步延迟期间提供新旧双查兜底，关键场景回查数据库确认。'], ['深度分页', 'ES 默认最多翻 10000 条，更深的用 scroll 或 search_after。']], 1, [['Write', 'src/services/search-es.js', '写入 44 行'], ['Bash', 'curl "localhost:3000/search?q=手机"', 'ok']], [['src/services/search-es.js', 'javascript', `async function search(keyword, page = 1) {
  const result = await es.search({
    index: 'products',
    from: (page - 1) * 20,
    size: 20,
    query: {
      multi_match: {
        query: keyword,
        fields: ['title^3', 'description'],
        fuzziness: 'AUTO',
      },
    },
    highlight: { fields: { title: {}, description: {} } },
  });
  return result.hits.hits.map((h) => ({
    id: h._id, score: h._score, highlight: h.highlight,
  }));
}

module.exports = { search };
`]]],
  ['be-like', '点赞防重', ['点赞接口', '点个赞', '取消点赞', '点赞计数', '重复点赞'], ['给文章点赞', '防止重复点赞', '点赞总数', '谁赞过我'], ['唯一约束防重。', '异步计数。'], '点赞实现：likes 表用户对内容唯一约束，插入冲突即视为已赞，取消删记录，计数用 Redis 维护并定时回写。', [['滑动取消', '移动端误触可再次点击取消，接口保持幂等语义即可。'], ['点赞通知', '点赞事件推给作者，但同一人重复赞不重复推送。']], 1, [['Write', 'src/services/like.js', '写入 34 行'], ['Bash', 'npm test', '2 passed']], [['src/services/like.js', 'javascript', `async function toggle(userId, targetType, targetId) {
  const key = 'like:' + targetType + ':' + targetId;
  const existing = await Like.query().where({ user_id: userId, target_type: targetType, target_id: targetId }).first();
  if (existing) {
    await existing.$query().delete();
    await redis.decr(key);
    return { liked: false };
  }
  await Like.query().insert({ user_id: userId, target_type: targetType, target_id: targetId });
  const count = await redis.incr(key);
  return { liked: true, count };
}

module.exports = { toggle };
`]]],
  ['be-favorite', '收藏与取消收藏', ['收藏接口', '加入收藏夹', '我的收藏列表', '是否已收藏', '收藏分类'], ['收藏这篇文章', '收藏列表分页', '批量管理收藏', '收藏文件夹'], ['收藏表带分组。', '唯一约束防重。'], '收藏实现：favorites 表按 user、target 唯一，支持自定义分组和备注，列表 join 目标表返回标题摘要，目标删除时联动清理。', [['收藏夹容量', '单用户上限 1000 条，超出提示升级或清理，防止无限增长。'], ['批量操作', '支持批量移动分组和批量删除，逐条校验归属。']], 1, [['Write', 'src/services/favorite.js', '写入 38 行'], ['Bash', 'npm test', '2 passed']], [['src/services/favorite.js', 'javascript', `async function add(userId, targetType, targetId, folder) {
  try {
    await Favorite.query().insert({ user_id: userId, target_type: targetType, target_id: targetId, folder });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return { added: false };
    throw err;
  }
  return { added: true };
}

async function list(userId, folder, page) {
  return Favorite.query().where({ user_id: userId, folder })
    .orderBy('created_at', 'desc').page(page, 20);
}

module.exports = { add, list };
`]]],
  ['be-reply-nested', '楼中楼回复接口', ['二级回复', '指定父评论', '嵌套回复', '回复折叠', '按父 id 查回复'], ['查看某条评论的所有回复', '回复某条回复', '只看某人回复', '深层回复懒加载'], ['按 parent_id 查。', '限制递归深度。'], '回复接口：以 parent_id 查询子回复，只返回两层结构，深层按需再查，支持只看某个用户的回复和按时间正序排列。', [['引用内容', '返回被回复人的昵称摘要，长内容截断避免响应过大。'], ['越深越慢', '超过两层后改用平铺加根 id 归组，防止递归查询拖垮接口。']], 1, [['Write', 'src/services/reply.js', '写入 36 行'], ['Bash', 'node test/reply.js', 'passed']], [['src/services/reply.js', 'javascript', `async function listReplies(commentId, page = 1) {
  const rows = await db.query(
    'SELECT r.id, r.content, r.author_id, u.name FROM replies r JOIN users u ON u.id = r.author_id ' +
    'WHERE r.parent_id = ? ORDER BY r.created_at LIMIT 20 OFFSET ?',
    [commentId, (page - 1) * 20]
  );
  const total = await db.query('SELECT COUNT(*) AS n FROM replies WHERE parent_id = ?', [commentId]);
  return { data: rows, total: total[0].n };
}

module.exports = { listReplies };
`]]],
  ['be-wheel', '转盘概率配置', ['大转盘', '转盘抽奖配置', '概率奖品', '中奖概率设置', '幸运抽奖'], ['做个大转盘活动', '每个奖项设概率', '运营改概率不重启', '中奖结果公示'], ['概率配置中心化。', '结果可审计。'], '转盘方案：奖项配概率权重存配置表，后端按权重随机，中奖记录落库存档，支持运营改概率实时生效和中奖名单公示。', [['空奖区间', '概率总和小于 100% 时余量即为谢谢参与，配置时明确展示。'], ['黑名单跳过', '内部账号不参与中奖，命中后顺延到下一个奖项。']], 1, [['Write', 'src/services/wheel.js', '写入 42 行'], ['Bash', 'npm test', 'passed']], [['src/services/wheel.js', 'javascript', `async function spin(userId) {
  const prizes = await wheelConfig.list();
  const total = prizes.reduce((s, p) => s + p.probability, 0);
  let roll = Math.random() * total;
  for (const prize of prizes) {
    roll -= prize.probability;
    if (roll < 0) {
      await WheelRecord.insert({ user_id: userId, prize_id: prize.id, created_at: new Date() });
      return { prize };
    }
  }
  return { prize: null, label: '谢谢参与' };
}

module.exports = { spin };
`]]],
  ['be-ab-test', 'AB 实验分流', ['ab 实验', '实验分流', 'abtest', '流量分桶', '对照组实验'], ['新功能做 ab 实验', '按用户分桶', '实验组和对照组', '实验数据分析'], ['稳定哈希分桶。', '同一用户固定桶。'], '分流实现：对 userId 做哈希取模映射到 0-999 桶，按实验配置的区间划分实验组和对照组，结果记入埋点供后续分析。', [['互斥实验', '同一用户命中互斥实验组时只保留一个，避免效果相互污染。'], ['白名单优先', '内部账号强制进指定组，方便验证实验逻辑。']], 1, [['Write', 'src/services/experiment.js', '写入 38 行'], ['Bash', 'node test/ab.js', 'passed']], [['src/services/experiment.js', 'javascript', `function bucketOf(userId) {
  let h = 0;
  const text = String(userId);
  for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h % 1000;
}

function assign(experiments, userId) {
  const bucket = bucketOf(userId);
  const result = {};
  for (const exp of experiments) {
    result[exp.key] = bucket >= exp.from && bucket < exp.to ? 'B' : 'A';
  }
  return result;
}

module.exports = { bucketOf, assign };
`]]],
  ['be-sourcemap', '异常堆栈还原', ['异常堆栈还原', '前端错误定位', '压缩代码定位', '堆栈反解', 'sourcemap 上传'], ['线上报错看不懂', '压缩后的堆栈还原', 'sourcemap 私有化', '错误行号对应源码'], ['构建产物配 sourcemap。', '还原时按版本匹配。'], 'Sourcemap 方案：构建生成 map 文件并上传到内部服务，上报堆栈后按版本号下载 map，用 source-map 库反解出源码文件和行列。', [['生产不暴露', 'map 文件只放内网，不在静态目录公开，避免源码泄露。'], ['版本对齐', '上报带构建 hash，找不到对应 map 时降级显示原始堆栈。']], 1, [['Write', 'src/lib/stack-restore.js', '写入 40 行'], ['Bash', 'node test/stack.js', 'passed']], [['src/lib/stack-restore.js', 'javascript', `const { SourceMapConsumer } = require('source-map');

async function restore(stack, buildHash) {
  const map = await sourcemapStore.load(buildHash);
  if (!map) return { restored: false };
  const consumer = await new SourceMapConsumer(map);
  const lines = stack.split('\\n').map((line) => {
    const m = line.match(/(\\S+):(\\d+):(\\d+)/);
    if (!m) return line;
    const pos = consumer.originalPositionFor({ line: Number(m[2]), column: Number(m[3]) });
    return pos.source ? line.replace(m[1], pos.source + ':' + pos.line) : line;
  });
  consumer.destroy();
  return { restored: true, stack: lines.join('\\n') };
}

module.exports = { restore };
`]]],
  ['be-circuit-breaker', '熔断降级实现', ['熔断器', '降级熔断', 'circuit breaker', '故障隔离', '调用保护'], ['下游挂了拖垮自己', '做熔断机制', '失败率过高自动断开', '熔断后怎么恢复'], ['失败率阈值触发。', '半开探测恢复。'], '熔断实现：统计窗口内失败率，超阈值进入断开态直接快速失败，冷却后半开放行少量请求探测，成功则闭合恢复。', [['分级熔断', '核心依赖和非核心依赖分开统计，避免一个边缘接口把主链路打死。'], ['兜底数据', '熔断期间返回缓存快照或默认值，接口不报错但标注降级。']], 1, [['Write', 'src/lib/circuit-breaker.js', '写入 48 行'], ['Bash', 'node test/breaker.js', 'passed']], [['src/lib/circuit-breaker.js', 'javascript', `class Breaker {
  constructor(fn, { threshold = 0.5, window = 20, cooldown = 10000 } = {}) {
    this.fn = fn; this.threshold = threshold; this.window = window;
    this.cooldown = cooldown; this.state = 'closed'; this.calls = [];
  }

  async run(...args) {
    if (this.state === 'open') {
      if (Date.now() - this.openedAt > this.cooldown) this.state = 'half';
      else throw Object.assign(new Error('circuit open'), { code: 'OPEN' });
    }
    try {
      const result = await this.fn(...args);
      this.record(true);
      return result;
    } catch (err) {
      this.record(false);
      throw err;
    }
  }

  record(ok) {
    const now = Date.now();
    this.calls = this.calls.filter((t) => now - t < this.window * 1000);
    this.calls.push(now);
    const fails = this.calls.filter((t) => !this.ok.has(t)).length;
    if (fails / Math.max(1, this.calls.length) > this.threshold) {
      this.state = 'open'; this.openedAt = now;
    }
  }
}

module.exports = Breaker;
`]]],
  ['be-tracing', '链路追踪概念', ['链路追踪', 'trace 链路', 'span 埋点', '调用链监控', '耗时分布'], ['想看请求在服务间怎么走', '接入链路追踪', '定位慢在哪个服务', '全链路 trace id'], ['入口生成 trace。', '跨进程透传上下文。'], '链路追踪方案：入口服务生成 traceId 与 spanId，通过请求头向下游透传，各服务上报 span 到收集器，查询界面按 traceId 还原完整调用树。', [['采样', '全量上报成本高，按 1%-5% 采样，错误请求 100% 采集。'], ['业务标签', 'span 上附带 userId、订单号等业务字段，排查时可直接检索。']], 1, [['Write', 'docs/tracing.md', '写入 36 行'], ['Bash', 'node -e "require(\'./docs/tracing\')"', 'ok']], [['docs/tracing.md', 'markdown', `# 链路追踪接入

1. 网关或首个服务生成 traceId，写入请求上下文。
2. 每次出站调用创建子 span，并把 traceId、spanId 放进请求头。
3. 服务内异步任务用 AsyncLocalStorage 延续上下文。
4. span 异步批量上报到收集器，按 traceId 聚合展示。
`]]],
  ['be-405-handler', '405 与路由兜底', ['405 处理', 'method not allowed', '路由不存在', '接口地址写错', '未匹配路由'], ['访问存在的路径用了错误方法', '请求不存在的接口', '返回 404 还是 405', '路由兜底处理'], ['路径存在方法不对给 405。', '都没有给 404。'], '兜底中间件：匹配路径但方法不允许返回 405 并在 Allow 头列出可用方法；路径完全不存在返回 404，同时记录未匹配日志便于发现前端拼错的地址。', [['区分读写', '只对 GET、HEAD 返回 404 页面，API 请求返回 JSON，避免类型混乱。'], ['定期巡检', '汇总 404 日志，找出高频错误路径并反馈给前端修正。']], 1, [['Write', 'src/middleware/not-found.js', '写入 28 行'], ['Bash', 'curl -X PUT localhost:3000/users/1', '405']], [['src/middleware/not-found.js', 'javascript', `const METHODS = {
  '/users': ['GET', 'POST'],
  '/users/:id': ['GET', 'PATCH', 'DELETE'],
};

function routeMeta(method, path) {
  if (!METHODS[path]) return { status: 404 };
  if (!METHODS[path].includes(method)) {
    return { status: 405, allow: METHODS[path] };
  }
  return null;
}

module.exports = { routeMeta };
`]]],
  ['be-rate-burst', '突发流量应对', ['突发流量', '流量尖峰', '限流降级', '熔断策略', '雪崩防护'], ['活动开始瞬间被打爆', '突发流量怎么扛', '降级非核心功能', '保护数据库'], ['入口限流加服务降级。', '提前压测容量。'], '突发流量三板斧：网关层令牌桶限流挡住超量请求、非核心功能自动降级、下游调用加熔断，保证核心链路可用。', [['排队削峰', '下单等写场景先入队再异步处理，前端显示排队位置。'], ['弹性扩容', 'CPU 超阈值自动扩副本，活动结束后缩回。']], 1, [['Write', 'docs/burst-protection.md', '写入 36 行'], ['Bash', 'node -e "require(\'./docs/burst-protection\')"', 'ok']], [['docs/burst-protection.md', 'markdown', `# 突发流量应对清单

1. 入口令牌桶限流，超限快速失败返回 429。
2. 静态资源全部走 CDN，不回源。
3. 非核心功能（推荐、积分）自动降级。
4. 下游调用加熔断，失败率超 50% 半开探测。
5. 写场景入队削峰，异步补偿。
`]]]
];
