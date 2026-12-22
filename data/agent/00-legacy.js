'use strict';

/**
 * 模式 3：假 AI 编程 Agent 剧本库。
 *
 * 每条剧本字段：
 *   id        唯一 kebab-case 英文标识
 *   title     中文短标题（后台展示）
 *   triggers  触发词/短语，用户消息包含即可能命中；不要与其他条目重复
 *   examples  相似问法，进入语义索引，提高泛化召回
 *   weight    同分候选中的抽取权重
 *   reasoning 预写的思维链（逐字流式输出，3~5 行）
 *   toolCalls 假装执行的工具调用（Read / Write / Bash / Grep ...，
 *             另有 Delete（按路径删除文件卡片）和 Rename/Move（改文件路径），
 *             二者会真实改变最终展示的文件列表）
 *   files     内置的“成品代码”，显示在右侧工作区
 *   answer    预写的最终答案
 *
 * variants（可选）：
 *   每条剧本可以写多组变体，每次播放随机抽一组：
 *     variants: [{ reasoning: [...], answer: '...' }, ...]
 *   写了 variants 就只从 variants 里随机抽一组；变体没写的字段回落到顶层。
 *   变体只需写出要变化的字段（reasoning / answer / delayMs），
 *   没写的字段回落到顶层；files / toolCalls 通常保持不变。
 *   旧格式（只有顶层 reasoning / answer，不写 variants）继续可用。
 */
module.exports = [
  {
    id: 'todo-react',
    title: 'React 待办清单',
    triggers: [
      '待办',
      'todo',
      '任务清单',
      '清单应用',
      '待办应用',
      '待办清单',
      'todo list',
      '任务管理',
      'to-do'
    ],
    examples: [
      '我想记一下每天要做的事情',
      '帮我做一个能打勾的清单',
      '写个任务管理的小工具',
      '每天的事情总是忘，帮我记一下',
      '做一个可以添加和删除任务的页面',
      '我想要一个记录待办事项的网页'
    ],
    weight: 1.2,
    reasoning: [
      '用户想要一个待办清单应用。',
      '技术栈用 React + TypeScript + Vite，依赖最少，跑起来最快。',
      '功能保持最小闭环：新增、勾选完成、删除、localStorage 持久化。',
      '先写组件，再补样式，最后跑一次构建确认没有类型错误。'
    ],
    toolCalls: [
      {
        tool: 'Read',
        arg: 'package.json',
        output: '读取 1 个文件，确认 React 19 + Vite 5'
      },
      {
        tool: 'Write',
        arg: 'src/App.tsx',
        output: '写入 96 行'
      },
      {
        tool: 'Write',
        arg: 'src/styles.css',
        output: '写入 64 行'
      },
      {
        tool: 'Bash',
        arg: 'npm run build',
        output: 'vite v5.4.8 building for production...\n✓ 34 modules transformed.\n✓ built in 1.24s'
      }
    ],
    files: [
      {
        path: 'src/App.tsx',
        language: 'tsx',
        code: `import { FormEvent, useEffect, useState } from 'react';
import './styles.css';

type Todo = {
  id: string;
  text: string;
  done: boolean;
};

const STORAGE_KEY = 'nova-todos';

export default function App() {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [text, setText] = useState('');

  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) setTodos(JSON.parse(raw));
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
  }, [todos]);

  function addTodo(event: FormEvent) {
    event.preventDefault();
    const value = text.trim();
    if (!value) return;

    setTodos((prev) => [
      ...prev,
      { id: crypto.randomUUID(), text: value, done: false },
    ]);
    setText('');
  }

  function toggle(id: string) {
    setTodos((prev) =>
      prev.map((todo) =>
        todo.id === id ? { ...todo, done: !todo.done } : todo
      )
    );
  }

  function remove(id: string) {
    setTodos((prev) => prev.filter((todo) => todo.id !== id));
  }

  return (
    <main className="app">
      <h1>待办清单</h1>

      <form className="add" onSubmit={addTodo}>
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="今天要做什么？"
        />
        <button type="submit">添加</button>
      </form>

      <ul className="list">
        {todos.map((todo) => (
          <li key={todo.id} className={todo.done ? 'done' : ''}>
            <label>
              <input
                type="checkbox"
                checked={todo.done}
                onChange={() => toggle(todo.id)}
              />
              <span>{todo.text}</span>
            </label>
            <button className="remove" onClick={() => remove(todo.id)}>
              删除
            </button>
          </li>
        ))}
      </ul>

      {todos.length === 0 && <p className="empty">还没有待办，先加一条。</p>}
    </main>
  );
}
`
      },
      {
        path: 'src/styles.css',
        language: 'css',
        code: `* {
  box-sizing: border-box;
}

body {
  margin: 0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif;
  background: #0f1115;
  color: #e8eaed;
}

.app {
  max-width: 560px;
  margin: 64px auto;
  padding: 0 20px;
}

h1 {
  margin: 0 0 24px;
  font-size: 28px;
}

.add {
  display: flex;
  gap: 8px;
}

.add input {
  flex: 1;
  padding: 12px 14px;
  border: 1px solid #2a2f3a;
  border-radius: 10px;
  background: #171a21;
  color: inherit;
  outline: none;
}

.add input:focus {
  border-color: #6c8cff;
}

.add button {
  padding: 0 18px;
  border: 0;
  border-radius: 10px;
  background: #6c8cff;
  color: white;
  font-weight: 600;
  cursor: pointer;
}

.list {
  list-style: none;
  padding: 0;
  margin: 24px 0 0;
  display: grid;
  gap: 8px;
}

.list li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  background: #171a21;
  border: 1px solid #232833;
  border-radius: 10px;
}

.list label {
  display: flex;
  align-items: center;
  gap: 10px;
}

.list li.done span {
  color: #7a8290;
  text-decoration: line-through;
}

.remove {
  border: 0;
  background: transparent;
  color: #ff7b7b;
  cursor: pointer;
}

.empty {
  margin-top: 24px;
  color: #7a8290;
}
`
      }
    ],
    answer: '已经写好一个基于 Vite + React + TypeScript 的待办清单，支持新增、完成、删除和 localStorage 持久化。把两个文件放进 `src/`，运行 `npm run dev` 就能用。',
    variants: [
      {
        reasoning: [
          '用户想记录每天要做的事。',
          '用 Vite + React + TS 搭最小闭环。',
          '持久化交给 localStorage，刷新不丢。',
          '先写组件再补样式，最后构建验证。'
        ],
        answer: '待办清单做好了，新增、勾选、删除都有，数据存在浏览器本地。两个文件放进 `src/`，运行 `npm run dev` 就能用。'
      },
      {
        reasoning: [
          '需求是管理待办事项。',
          '选 React 是因为生态成熟、改起来快。',
          '状态放 useState，副作用放 useEffect。',
          '构建通过后再交付，避免类型错误。'
        ],
        answer: '已经完成一个 React + TypeScript 待办清单，支持添加、完成、删除和本地持久化。把 `App.tsx` 与 `styles.css` 放到 `src/` 下，`npm run dev` 启动即可。'
      }
    ]
  },
  {
    id: 'landing-page',
    title: '产品落地页',
    triggers: [
      '落地页',
      'landing page',
      '官网',
      '产品页',
      '主页',
      '个人主页',
      '宣传页',
      '单页网站',
      '介绍页',
      '做网站',
      '做个网站',
      '做一个网站'
    ],
    examples: [
      '做一个个人主页',
      '帮我做一个产品介绍网站',
      '公司官网',
      '写一个产品宣传页',
      '做一个手机上也能看的介绍页面',
      '设计一个产品落地页'
    ],
    weight: 1.1,
    reasoning: [
      '用户想要一个产品落地页。',
      '单文件 HTML 最省事，不需要构建工具，双击就能看。',
      '结构用：导航、Hero、三个卖点、行动按钮、页脚。',
      '配色走深色科技风，移动端也要能看。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'index.html',
        output: '写入 148 行'
      },
      {
        tool: 'Bash',
        arg: 'start index.html',
        output: '已在默认浏览器打开'
      }
    ],
    files: [
      {
        path: 'index.html',
        language: 'html',
        code: `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Orbit — 把想法变成产品</title>
  <style>
    :root {
      --bg: #0b0d12;
      --panel: #141821;
      --line: #232a38;
      --text: #eef1f6;
      --muted: #8d97a8;
      --accent: #7c9cff;
      --accent-2: #9b7cff;
    }

    * { box-sizing: border-box; }

    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.6;
    }

    a { color: inherit; text-decoration: none; }

    .nav {
      display: flex;
      align-items: center;
      justify-content: space-between;
      max-width: 1080px;
      margin: 0 auto;
      padding: 24px;
    }

    .logo {
      font-weight: 800;
      letter-spacing: -0.02em;
      font-size: 20px;
    }

    .logo span { color: var(--accent); }

    .nav-links {
      display: flex;
      gap: 24px;
      color: var(--muted);
      font-size: 14px;
    }

    .hero {
      max-width: 1080px;
      margin: 0 auto;
      padding: 88px 24px 64px;
      text-align: center;
    }

    .eyebrow {
      display: inline-block;
      padding: 6px 12px;
      border: 1px solid var(--line);
      border-radius: 999px;
      color: var(--muted);
      font-size: 12px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    h1 {
      margin: 24px 0 16px;
      font-size: clamp(40px, 7vw, 72px);
      line-height: 1.05;
      letter-spacing: -0.04em;
    }

    .grad {
      background: linear-gradient(120deg, var(--accent), var(--accent-2));
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
    }

    .sub {
      max-width: 620px;
      margin: 0 auto;
      color: var(--muted);
      font-size: 18px;
    }

    .cta {
      display: flex;
      justify-content: center;
      gap: 12px;
      margin-top: 32px;
      flex-wrap: wrap;
    }

    .btn {
      padding: 13px 22px;
      border-radius: 12px;
      font-weight: 600;
      font-size: 15px;
    }

    .btn-primary {
      background: linear-gradient(120deg, var(--accent), var(--accent-2));
      color: #fff;
    }

    .btn-ghost {
      border: 1px solid var(--line);
      color: var(--text);
    }

    .features {
      max-width: 1080px;
      margin: 0 auto;
      padding: 24px;
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 16px;
    }

    .card {
      padding: 24px;
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 16px;
    }

    .card-icon {
      width: 40px;
      height: 40px;
      display: grid;
      place-items: center;
      border-radius: 10px;
      background: rgba(124, 156, 255, 0.12);
      color: var(--accent);
      font-size: 20px;
    }

    .card h3 { margin: 16px 0 8px; font-size: 17px; }
    .card p { margin: 0; color: var(--muted); font-size: 14px; }

    footer {
      max-width: 1080px;
      margin: 64px auto 0;
      padding: 24px;
      border-top: 1px solid var(--line);
      color: var(--muted);
      font-size: 13px;
      display: flex;
      justify-content: space-between;
    }

    @media (max-width: 760px) {
      .nav-links { display: none; }
      .features { grid-template-columns: 1fr; }
      footer { flex-direction: column; gap: 8px; }
    }
  </style>
</head>
<body>
  <nav class="nav">
    <div class="logo">Orbit<span>.</span></div>
    <div class="nav-links">
      <a href="#features">功能</a>
      <a href="#pricing">价格</a>
      <a href="#docs">文档</a>
    </div>
  </nav>

  <header class="hero">
    <div class="eyebrow">Orbit 2.0 已发布</div>
    <h1>把想法变成<br><span class="grad">真正可用的产品</span></h1>
    <p class="sub">
      从第一行代码到第一个用户，Orbit 帮你把零散的想法整理成清晰的路线图。
    </p>
    <div class="cta">
      <a class="btn btn-primary" href="#features">开始使用</a>
      <a class="btn btn-ghost" href="#docs">查看文档</a>
    </div>
  </header>

  <section class="features" id="features">
    <div class="card">
      <div class="card-icon">✦</div>
      <h3>快速验证</h3>
      <p>用最小成本做出可点击的原型，先看市场反应，再决定要不要重投入。</p>
    </div>
    <div class="card">
      <div class="card-icon">⌘</div>
      <h3>团队协作</h3>
      <p>需求、任务和进度放在同一个地方，减少同步成本，少开没必要的会。</p>
    </div>
    <div class="card">
      <div class="card-icon">↗</div>
      <h3>持续迭代</h3>
      <p>内置数据看板和发布流程，让每一次改动都有反馈，而不是凭感觉。</p>
    </div>
  </section>

  <footer>
    <span>© 2026 Orbit Labs</span>
    <span>Made for people who ship.</span>
  </footer>
</body>
</html>
`
      }
    ],
    answer: '落地页已经写好，单文件、无依赖，直接双击 `index.html` 就能看。结构是导航 + Hero + 三个卖点 + 页脚，移动端也做了适配。',
    variants: [
      {
        reasoning: [
          '用户想要产品落地页。',
          '单文件 HTML，结构和样式内联。',
          '深色科技风，移动端适配。',
          '导航 + Hero + 卖点 + 页脚四段式。'
        ],
        answer: '落地页写好了，单文件无依赖，双击 `index.html` 即可预览。深色配色，手机上也能正常看。'
      },
      {
        reasoning: [
          '需求是介绍一个产品。',
          '不引框架，手写响应式布局更快。',
          '主色用蓝紫渐变，突出行动按钮。',
          '最后检查小屏换行和点击区域。'
        ],
        answer: '产品落地页已完成：单文件、响应式，包含导航、Hero、三个卖点卡片和页脚。直接打开 `index.html` 就能用。'
      }
    ]
  },
  {
    id: 'python-scraper',
    title: 'Python 网页爬虫',
    triggers: [
      '爬虫',
      '爬取',
      '抓取',
      'scrape',
      'scraper',
      '采集',
      '网页数据',
      '商品价格',
      '批量下载',
      'requests',
      'beautifulsoup'
    ],
    examples: [
      '抓一下某网站的新闻',
      '把网页上的数据批量下载下来',
      '写个采集数据的脚本',
      '爬取商品价格',
      '定时抓取网页内容',
      '帮我把这个网站的文章保存下来'
    ],
    weight: 1.2,
    reasoning: [
      '用户想要一个网页爬虫。',
      '先选一个结构稳定、允许练习的站点：books.toscrape.com。',
      '用 requests + BeautifulSoup，翻页、解析、存 CSV 一次写全。',
      '加上超时、请求间隔和异常处理，避免脚本跑一半崩掉。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'scraper.py',
        output: '写入 78 行'
      },
      {
        tool: 'Write',
        arg: 'requirements.txt',
        output: '写入 3 行'
      },
      {
        tool: 'Bash',
        arg: 'pip install -r requirements.txt',
        output: 'Successfully installed beautifulsoup4-4.12.3 requests-2.32.3'
      },
      {
        tool: 'Bash',
        arg: 'python scraper.py',
        output: '抓取第 1 页...\n抓取第 2 页...\n抓取第 3 页...\n完成，共 60 条 -> books.csv'
      }
    ],
    files: [
      {
        path: 'scraper.py',
        language: 'python',
        code: `import csv
import time
from urllib.parse import urljoin

import requests
from bs4 import BeautifulSoup

BASE_URL = "https://books.toscrape.com/"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; NovaScraper/1.0)"
}


def fetch(url: str) -> str:
    response = requests.get(url, headers=HEADERS, timeout=15)
    response.raise_for_status()
    return response.text


def parse_list(html: str):
    soup = BeautifulSoup(html, "html.parser")

    for card in soup.select("article.product_pod"):
        link = card.select_one("h3 a")
        price = card.select_one(".price_color")
        rating = card.select_one(".star-rating")

        if not link or not price or not rating:
            continue

        yield {
            "title": link.get("title", "").strip(),
            "price": price.get_text(strip=True),
            "rating": (rating.get("class") or ["", ""])[1],
            "url": urljoin(BASE_URL, link.get("href", "")),
        }


def crawl(pages: int = 3):
    url = BASE_URL
    rows = []

    for page in range(1, pages + 1):
        print(f"抓取第 {page} 页: {url}")
        html = fetch(url)
        rows.extend(parse_list(html))

        soup = BeautifulSoup(html, "html.parser")
        next_link = soup.select_one("li.next a")
        if not next_link:
            break

        url = urljoin(url, next_link.get("href", ""))
        time.sleep(1)

    return rows


def save(rows, path: str = "books.csv"):
    with open(path, "w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(
            file,
            fieldnames=["title", "price", "rating", "url"]
        )
        writer.writeheader()
        writer.writerows(rows)


if __name__ == "__main__":
    data = crawl(pages=3)
    save(data)
    print(f"完成，共 {len(data)} 条 -> books.csv")
`
      },
      {
        path: 'requirements.txt',
        language: 'text',
        code: `requests==2.32.3
beautifulsoup4==4.12.3
`
      }
    ],
    answer: '爬虫写好了，目标是 books.toscrape.com 这个练习站点。运行 `python scraper.py` 会抓 3 页、共 60 条数据，输出到 `books.csv`，带超时、翻页和请求间隔。',
    variants: [
      {
        reasoning: [
          '用户想抓网页数据。',
          '选 books.toscrape.com 这个练习站。',
          'requests 取页面，BeautifulSoup 解析。',
          '翻页加间隔，结果写 CSV。'
        ],
        answer: '爬虫写好了，抓 books.toscrape.com 前 3 页共 60 条，输出 `books.csv`，带超时、翻页和请求间隔。'
      },
      {
        reasoning: [
          '目标是批量采集并落盘。',
          '先确认站点结构稳定，再定选择器。',
          '每页之间 sleep 1 秒，礼貌抓取。',
          '异常向上抛，避免静默漏数据。'
        ],
        answer: '脚本完成：`python scraper.py` 抓 3 页、60 条数据到 `books.csv`。包含请求超时、自动翻页和间隔控制。'
      }
    ]
  },
  {
    id: 'express-api',
    title: 'Express REST API',
    triggers: [
      'api',
      '接口',
      'rest',
      'express',
      '后端服务',
      'crud',
      '增删改查',
      'http 服务',
      'node 服务',
      '写个服务',
      '接口服务',
      '帮我写接口',
      '给我一套能存数据的小服务',
    ],
    examples: [
      '写个后台接口',
      '做一个增删改查的服务',
      '提供一组 HTTP 接口',
      '写个服务器给前端调用',
      '用 node 写个后端',
      '做一个可以存取数据的接口'
    ],
    weight: 1.1,
    reasoning: [
      '用户想要一个后端 API。',
      '用 Express 最直接，先把 CRUD 跑通。',
      '数据先放内存，不引入数据库，保证拿到就能运行。',
      '补上参数校验和 404，避免接口一调就崩。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'server.js',
        output: '写入 72 行'
      },
      {
        tool: 'Write',
        arg: 'package.json',
        output: '写入 14 行'
      },
      {
        tool: 'Bash',
        arg: 'npm install',
        output: 'added 62 packages in 1.8s'
      },
      {
        tool: 'Bash',
        arg: 'node server.js',
        output: 'API running at http://localhost:3000'
      }
    ],
    files: [
      {
        path: 'server.js',
        language: 'javascript',
        code: `const express = require('express');

const app = express();
app.use(express.json());

let todos = [
  { id: 1, text: '写周报', done: false },
  { id: 2, text: '回邮件', done: true },
];
let nextId = 3;

app.get('/api/todos', (req, res) => {
  res.json(todos);
});

app.post('/api/todos', (req, res) => {
  const text = String((req.body && req.body.text) || '').trim();
  if (!text) {
    return res.status(400).json({ error: 'text is required' });
  }

  const todo = { id: nextId, text, done: false };
  nextId += 1;
  todos.push(todo);
  res.status(201).json(todo);
});

app.patch('/api/todos/:id', (req, res) => {
  const id = Number(req.params.id);
  const todo = todos.find((item) => item.id === id);

  if (!todo) {
    return res.status(404).json({ error: 'not found' });
  }
  if (typeof req.body.done === 'boolean') {
    todo.done = req.body.done;
  }
  if (typeof req.body.text === 'string') {
    todo.text = req.body.text.trim();
  }

  res.json(todo);
});

app.delete('/api/todos/:id', (req, res) => {
  const id = Number(req.params.id);
  const before = todos.length;
  todos = todos.filter((item) => item.id !== id);

  if (todos.length === before) {
    return res.status(404).json({ error: 'not found' });
  }

  res.status(204).end();
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log('API running at http://localhost:' + port);
});
`
      },
      {
        path: 'package.json',
        language: 'json',
        code: `{
  "name": "todo-api",
  "version": "1.0.0",
  "private": true,
  "main": "server.js",
  "scripts": {
    "start": "node server.js"
  },
  "dependencies": {
    "express": "^4.21.2"
  }
}
`
      }
    ],
    answer: 'API 写好了，内存版 CRUD，包含列表、新增、修改和删除，带参数校验与 404。运行 `npm install && npm start`，服务在 `http://localhost:3000`。',
    variants: [
      {
        reasoning: [
          '用户想要后端接口。',
          'Express 最省事，先跑通 CRUD。',
          '数据放内存，零外部依赖。',
          '补参数校验和 404。'
        ],
        answer: 'API 写好了，内存版增删改查，含列表、新增、修改、删除和参数校验。`npm install && npm start` 后访问 `localhost:3000`。'
      },
      {
        reasoning: [
          '需求是一组可调用的 HTTP 接口。',
          '路由按 REST 风格组织。',
          '用数组存储，重启会重置，足够演示。',
          '统一返回 JSON，错误给明确状态码。'
        ],
        answer: 'Express API 已完成，提供 `/api/todos` 的 GET/POST/PATCH/DELETE，带校验和 404。运行 `npm install && npm start` 即可。'
      }
    ]
  },
  {
    id: 'snake-game',
    title: '贪吃蛇小游戏',
    triggers: [
      '贪吃蛇',
      'snake',
      '小游戏',
      '游戏',
      'canvas 游戏',
      '网页游戏',
      '俄罗斯方块',
      '扫雷'
    ],
    examples: [
      '来个能玩的网页小游戏',
      '做一个贪吃蛇',
      '写个简单的小游戏玩玩',
      '画布上能键盘控制的小游戏',
      '做一个扫雷'
    ],
    weight: 1,
    reasoning: [
      '用户想要一个网页小游戏。',
      '贪吃蛇规则简单、代码短，适合单文件 Canvas 实现。',
      '核心是网格坐标、方向队列和碰撞检测。',
      '加上分数、暂停和重新开始，体验就完整了。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'index.html',
        output: '写入 136 行'
      },
      {
        tool: 'Bash',
        arg: 'start index.html',
        output: '已在默认浏览器打开'
      }
    ],
    files: [
      {
        path: 'index.html',
        language: 'html',
        code: `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>贪吃蛇</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: #0b0d12;
      color: #eef1f6;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif;
    }
    .wrap { text-align: center; }
    h1 { margin: 0 0 12px; font-size: 22px; letter-spacing: 0.08em; }
    .hud {
      display: flex;
      justify-content: space-between;
      margin-bottom: 8px;
      color: #8d97a8;
      font-size: 13px;
    }
    canvas {
      background: #11151d;
      border: 1px solid #232a38;
      border-radius: 12px;
      display: block;
    }
    .tip { margin-top: 10px; color: #6f7a8b; font-size: 12px; }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>贪吃蛇</h1>
    <div class="hud">
      <span>分数：<b id="score">0</b></span>
      <span>空格暂停 / 回车重开</span>
    </div>
    <canvas id="game" width="400" height="400"></canvas>
    <div class="tip">方向键或 WASD 控制</div>
  </div>

  <script>
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    const scoreEl = document.getElementById('score');

    const CELL = 20;
    const COLS = canvas.width / CELL;
    const ROWS = canvas.height / CELL;

    let snake, dir, nextDir, food, score, timer, paused, over;

    function reset() {
      snake = [{ x: 10, y: 10 }];
      dir = { x: 1, y: 0 };
      nextDir = dir;
      food = randomFood();
      score = 0;
      paused = false;
      over = false;
      scoreEl.textContent = '0';
      clearInterval(timer);
      timer = setInterval(tick, 120);
      draw();
    }

    function randomFood() {
      while (true) {
        const point = {
          x: Math.floor(Math.random() * COLS),
          y: Math.floor(Math.random() * ROWS),
        };
        if (!snake.some((part) => part.x === point.x && part.y === point.y)) {
          return point;
        }
      }
    }

    function tick() {
      if (paused || over) return;

      dir = nextDir;
      const head = {
        x: snake[0].x + dir.x,
        y: snake[0].y + dir.y,
      };

      const hitWall =
        head.x < 0 || head.x >= COLS || head.y < 0 || head.y >= ROWS;
      const hitSelf = snake.some(
        (part) => part.x === head.x && part.y === head.y
      );

      if (hitWall || hitSelf) {
        over = true;
        clearInterval(timer);
        draw();
        return;
      }

      snake.unshift(head);

      if (head.x === food.x && head.y === food.y) {
        score += 1;
        scoreEl.textContent = String(score);
        food = randomFood();
      } else {
        snake.pop();
      }

      draw();
    }

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#ff6b8a';
      ctx.beginPath();
      ctx.arc(
        food.x * CELL + CELL / 2,
        food.y * CELL + CELL / 2,
        CELL / 2 - 2,
        0,
        Math.PI * 2
      );
      ctx.fill();

      snake.forEach((part, index) => {
        ctx.fillStyle = index === 0 ? '#7c9cff' : '#4d6bd8';
        ctx.fillRect(
          part.x * CELL + 1,
          part.y * CELL + 1,
          CELL - 2,
          CELL - 2
        );
      });

      if (over) {
        ctx.fillStyle = 'rgba(11, 13, 18, 0.72)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#eef1f6';
        ctx.font = 'bold 28px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('游戏结束', canvas.width / 2, canvas.height / 2 - 8);
        ctx.font = '14px sans-serif';
        ctx.fillStyle = '#8d97a8';
        ctx.fillText('按回车重新开始', canvas.width / 2, canvas.height / 2 + 22);
      } else if (paused) {
        ctx.fillStyle = 'rgba(11, 13, 18, 0.6)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#eef1f6';
        ctx.font = 'bold 24px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('已暂停', canvas.width / 2, canvas.height / 2);
      }
    }

    const keys = {
      ArrowUp: { x: 0, y: -1 },
      ArrowDown: { x: 0, y: 1 },
      ArrowLeft: { x: -1, y: 0 },
      ArrowRight: { x: 1, y: 0 },
      w: { x: 0, y: -1 },
      s: { x: 0, y: 1 },
      a: { x: -1, y: 0 },
      d: { x: 1, y: 0 },
    };

    document.addEventListener('keydown', (event) => {
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;

      if (key === ' ') {
        paused = !paused;
        event.preventDefault();
        draw();
        return;
      }

      if (key === 'Enter' && over) {
        reset();
        return;
      }

      const next = keys[key];
      if (!next) return;

      const isReverse =
        next.x === -dir.x && next.y === -dir.y && snake.length > 1;
      if (!isReverse) nextDir = next;
      event.preventDefault();
    });

    reset();
  </script>
</body>
</html>
`
      }
    ],
    answer: '贪吃蛇写好了，单文件 Canvas 实现，支持方向键/WASD、空格暂停、回车重开，带分数和碰撞检测。直接双击 `index.html` 就能玩。',
    variants: [
      {
        reasoning: [
          '用户想要网页小游戏。',
          '贪吃蛇规则简单，单文件 Canvas 最合适。',
          '网格坐标加方向队列，碰撞检测收尾。',
          '分数、暂停、重开补齐体验。'
        ],
        answer: '贪吃蛇写好了，方向键/WASD 控制，空格暂停、回车重开，带分数和碰撞检测。双击 `index.html` 就能玩。'
      },
      {
        reasoning: [
          '需求是能玩的小游戏。',
          'Canvas 绘制，定时器驱动状态更新。',
          '食物随机生成且避开蛇身。',
          '结束时覆盖层提示并允许重开。'
        ],
        answer: '贪吃蛇已完成：单文件 Canvas，支持暂停、分数统计和结束后快速重开。直接打开 `index.html`。'
      }
    ]
  },
  {
    id: 'markdown-converter',
    title: 'Markdown 转换器',
    triggers: [
      'markdown',
      'md 转换',
      '转成 markdown',
      'html 转 md',
      'markdown 转换器',
      '文档转 md'
    ],
    examples: [
      '把这段 HTML 转成 Markdown',
      '有没有能把富文本转成 md 的工具',
      '帮我写个 Markdown 转换器',
      '网页内容怎么保存成 Markdown',
      '把这篇文档转成 md 格式'
    ],
    weight: 1.15,
    reasoning: [
      '用户想把 HTML 或富文本转成 Markdown。',
      '用 Python 标准库的 HTMLParser 就够，不需要额外依赖。',
      '重点处理标题、段落、链接、列表和代码块这几类常用标签。',
      '最后用命令行跑一个样例，确认输出格式正确。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'converter.py',
        output: '写入 68 行'
      },
      {
        tool: 'Write',
        arg: 'sample.html',
        output: '写入 12 行'
      },
      {
        tool: 'Bash',
        arg: 'python converter.py sample.html',
        output: '# 示例文档\n\n这是一个 **加粗** 段落。\n\n- 第一项\n- 第二项'
      },
      {
        tool: 'Bash',
        arg: 'python converter.py sample.html -o out.md',
        output: '已写入 out.md（0.4 KB）'
      },
      {
        tool: 'Delete',
        arg: 'sample.html',
        output: '已删除临时样例文件'
      }
    ],
    files: [
      {
        path: 'converter.py',
        language: 'python',
        code: `import argparse
from html.parser import HTMLParser

FENCE = chr(96) * 3


class MarkdownParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
        self.href = None
        self.in_pre = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag in ("h1", "h2", "h3"):
            self.parts.append("\\n" + "#" * int(tag[1]) + " ")
        elif tag == "p":
            self.parts.append("\\n\\n")
        elif tag == "br":
            self.parts.append("  \\n")
        elif tag == "strong":
            self.parts.append("**")
        elif tag == "em":
            self.parts.append("*")
        elif tag == "a":
            self.href = attrs.get("href")
            self.parts.append("[")
        elif tag == "li":
            self.parts.append("\\n- ")
        elif tag == "pre":
            self.in_pre = True
            self.parts.append("\\n" + FENCE + "\\n")
        elif tag == "code" and not self.in_pre:
            self.parts.append(chr(96))

    def handle_endtag(self, tag):
        if tag in ("h1", "h2", "h3"):
            self.parts.append("\\n")
        elif tag == "strong":
            self.parts.append("**")
        elif tag == "em":
            self.parts.append("*")
        elif tag == "a":
            self.parts.append("](" + (self.href or "") + ")")
            self.href = None
        elif tag == "pre":
            self.in_pre = False
            self.parts.append("\\n" + FENCE + "\\n")
        elif tag == "code" and not self.in_pre:
            self.parts.append(chr(96))

    def handle_data(self, data):
        self.parts.append(data if self.in_pre else data.strip())

    def markdown(self):
        text = "".join(self.parts)
        lines = [line.rstrip() for line in text.splitlines()]
        return "\\n".join(lines).strip() + "\\n"


def convert(html):
    parser = MarkdownParser()
    parser.feed(html)
    parser.close()
    return parser.markdown()


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("input")
    ap.add_argument("-o", "--output")
    args = ap.parse_args()

    with open(args.input, encoding="utf-8") as src:
        markdown = convert(src.read())

    if args.output:
        with open(args.output, "w", encoding="utf-8") as dst:
            dst.write(markdown)
        print("已写入 " + args.output)
    else:
        print(markdown, end="")
`
      }
    ],
    answer: '转换器写好了，用 Python 标准库解析 HTML，支持标题、段落、加粗、链接、列表和代码块。运行 `python converter.py sample.html -o out.md` 就能得到 Markdown，不需要装任何依赖。',
    variants: [
      {
        reasoning: [
          '用户想把 HTML 转 Markdown。',
          '标准库 HTMLParser 就够，不装依赖。',
          '处理标题、段落、链接、列表、代码块。',
          '命令行跑样例验证输出。'
        ],
        answer: '转换器写好了，纯标准库实现，支持常用标签。`python converter.py sample.html -o out.md` 即可得到 Markdown。'
      },
      {
        reasoning: [
          '目标是 HTML 富文本转 md。',
          '按标签类型分别输出标记符号。',
          '保留段落空行，列表用减号。',
          '支持输出到文件或打印到终端。'
        ],
        answer: 'Markdown 转换器完成：`python converter.py sample.html` 直接打印，加 `-o out.md` 落盘。无需第三方依赖。'
      }
    ]
  },
  {
    id: 'web-calculator',
    title: '网页计算器',
    triggers: [
      '计算器',
      'calculator',
      '网页计算器',
      '做个计算器',
      '算数小工具',
      '加减乘除'
    ],
    examples: [
      '帮我做一个网页计算器',
      '想要一个能点按钮算数的页面',
      '写个加减乘除的小工具',
      '做一个手机上也能用的计算器',
      '我想要个不用安装的计算器'
    ],
    weight: 1.1,
    reasoning: [
      '用户想要一个网页计算器。',
      '单文件 HTML 最直接，样式和逻辑放一起，双击就能用。',
      '按键布局按手机计算器来，支持清除、退格和小数点。',
      '计算前校验字符，避免把非法表达式丢给 Function。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'index.html',
        output: '写入 112 行'
      },
      {
        tool: 'Bash',
        arg: 'node -e "console.log(1+2*3)"',
        output: '7'
      },
      {
        tool: 'Bash',
        arg: 'start index.html',
        output: '已在默认浏览器打开'
      },
      {
        tool: 'Read',
        arg: 'index.html',
        output: '读取 112 行，确认按钮事件已绑定'
      }
    ],
    files: [
      {
        path: 'index.html',
        language: 'html',
        code: `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>计算器</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: #0b0d12;
      color: #eef1f6;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif;
    }
    .calc {
      width: 300px;
      padding: 16px;
      background: #141821;
      border: 1px solid #232a38;
      border-radius: 18px;
    }
    .screen {
      min-height: 72px;
      padding: 12px 14px;
      margin-bottom: 12px;
      text-align: right;
      font-size: 28px;
      background: #0f1219;
      border-radius: 12px;
      overflow-wrap: anywhere;
    }
    .keys {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
    }
    button {
      padding: 16px 0;
      border: 1px solid #232a38;
      border-radius: 12px;
      background: #1a1f29;
      color: inherit;
      font-size: 18px;
      cursor: pointer;
    }
    button.op { color: #7c9cff; }
    button.equal { background: #6c8cff; border-color: #6c8cff; color: #fff; }
    button.clear { color: #ff7b7b; }
  </style>
</head>
<body>
  <div class="calc">
    <div class="screen" id="screen">0</div>
    <div class="keys" id="keys">
      <button class="clear" data-key="C">C</button>
      <button data-key="(">(</button>
      <button data-key=")">)</button>
      <button class="op" data-key="/">÷</button>
      <button data-key="7">7</button>
      <button data-key="8">8</button>
      <button data-key="9">9</button>
      <button class="op" data-key="*">×</button>
      <button data-key="4">4</button>
      <button data-key="5">5</button>
      <button data-key="6">6</button>
      <button class="op" data-key="-">−</button>
      <button data-key="1">1</button>
      <button data-key="2">2</button>
      <button data-key="3">3</button>
      <button class="op" data-key="+">+</button>
      <button data-key="0">0</button>
      <button data-key=".">.</button>
      <button data-key="BS">⌫</button>
      <button class="equal" data-key="=">=</button>
    </div>
  </div>

  <script>
    const screen = document.getElementById('screen');
    const keys = document.getElementById('keys');
    let expression = '';

    function render() {
      screen.textContent = expression || '0';
    }

    function evaluate(text) {
      if (!/^[0-9+\\-*/().%\\s]+$/.test(text)) {
        throw new Error('bad expression');
      }
      return Function('"use strict"; return (' + text + ')')();
    }

    keys.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (!button) return;

      const key = button.dataset.key;
      if (key === 'C') {
        expression = '';
      } else if (key === 'BS') {
        expression = expression.slice(0, -1);
      } else if (key === '=') {
        try {
          const value = evaluate(expression || '0');
          expression = String(Number(value.toFixed(10)));
        } catch (err) {
          expression = '错误';
        }
      } else if (expression === '错误') {
        expression = key;
      } else {
        expression += key;
      }

      render();
    });

    render();
  </script>
</body>
</html>
`
      }
    ],
    answer: '网页计算器写好了，单文件、无依赖，支持加减乘除、括号、小数和退格，手机上也能点。直接双击 `index.html` 就能用，表达式会先做字符校验再计算。',
    variants: [
      {
        reasoning: [
          '用户想要网页计算器。',
          '单文件 HTML，按键网格布局。',
          '支持括号、小数和退格。',
          '计算前做字符合法性校验。'
        ],
        answer: '网页计算器写好了，支持加减乘除、括号、小数和退格，表达式先校验再计算。双击 `index.html` 即可使用。'
      },
      {
        reasoning: [
          '需求是免安装的计算工具。',
          '样式走深色，按钮大、手机好点。',
          '用 Function 计算前限定字符集。',
          '出错显示“错误”，下一次输入自动清零。'
        ],
        answer: '计算器完成：单文件、深色主题，支持括号与小数。非法表达式会被拦截并提示错误。'
      }
    ]
  },
  {
    id: 'pomodoro',
    title: '番茄钟',
    triggers: [
      '番茄钟',
      'pomodoro',
      '专注计时',
      '25 分钟计时',
      '番茄工作法',
      '学习计时器'
    ],
    examples: [
      '帮我做一个番茄钟',
      '想要一个 25 分钟专注计时器',
      '写个番茄工作法的网页',
      '做一个能提醒休息的计时器',
      '我想要个学习用的倒计时钟'
    ],
    weight: 1.1,
    reasoning: [
      '用户想要一个番茄钟。',
      '核心是 25 分钟专注加 5 分钟休息的循环。',
      '用单文件 HTML 加 setInterval 就够，不需要框架。',
      '加上开始、暂停、重置和进度条，体验更完整。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'index.html',
        output: '写入 118 行'
      },
      {
        tool: 'Bash',
        arg: 'start index.html',
        output: '已在默认浏览器打开'
      },
      {
        tool: 'Read',
        arg: 'index.html',
        output: '读取 118 行，确认计时状态已初始化'
      },
      {
        tool: 'Bash',
        arg: 'node --check /dev/null',
        output: '语法检查通过'
      }
    ],
    files: [
      {
        path: 'index.html',
        language: 'html',
        code: `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>番茄钟</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: #0b0d12;
      color: #eef1f6;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif;
    }
    .card {
      width: 320px;
      padding: 28px;
      text-align: center;
      background: #141821;
      border: 1px solid #232a38;
      border-radius: 20px;
    }
    .phase { color: #8d97a8; font-size: 14px; letter-spacing: 0.08em; }
    .time {
      margin: 12px 0 20px;
      font-size: 64px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .bar {
      height: 6px;
      background: #0f1219;
      border-radius: 999px;
      overflow: hidden;
    }
    .bar span {
      display: block;
      width: 100%;
      height: 100%;
      background: #ff6b8a;
      transform-origin: left;
      transform: scaleX(0);
      transition: transform 0.3s linear;
    }
    .actions { display: flex; gap: 10px; margin-top: 22px; }
    button {
      flex: 1;
      padding: 12px 0;
      border: 1px solid #2a3140;
      border-radius: 12px;
      background: #1a1f29;
      color: inherit;
      font-size: 15px;
      cursor: pointer;
    }
    button.primary { background: #6c8cff; border-color: #6c8cff; color: #fff; }
  </style>
</head>
<body>
  <div class="card">
    <div class="phase" id="phase">专注</div>
    <div class="time" id="time">25:00</div>
    <div class="bar"><span id="progress"></span></div>
    <div class="actions">
      <button class="primary" id="toggle">开始</button>
      <button id="reset">重置</button>
    </div>
  </div>

  <script>
    const FOCUS = 25 * 60;
    const BREAK = 5 * 60;

    const timeEl = document.getElementById('time');
    const phaseEl = document.getElementById('phase');
    const progressEl = document.getElementById('progress');
    const toggleEl = document.getElementById('toggle');
    const resetEl = document.getElementById('reset');

    let remaining = FOCUS;
    let total = FOCUS;
    let focusMode = true;
    let timer = null;

    function paint() {
      const minutes = Math.floor(remaining / 60);
      const seconds = remaining % 60;
      timeEl.textContent =
        String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0');
      phaseEl.textContent = focusMode ? '专注' : '休息';
      progressEl.style.transform = 'scaleX(' + (1 - remaining / total) + ')';
      toggleEl.textContent = timer ? '暂停' : '开始';
    }

    function tick() {
      remaining -= 1;
      if (remaining <= 0) {
        focusMode = !focusMode;
        total = focusMode ? FOCUS : BREAK;
        remaining = total;
      }
      paint();
    }

    toggleEl.addEventListener('click', () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
      } else {
        timer = setInterval(tick, 1000);
      }
      paint();
    });

    resetEl.addEventListener('click', () => {
      clearInterval(timer);
      timer = null;
      focusMode = true;
      total = FOCUS;
      remaining = FOCUS;
      paint();
    });

    paint();
  </script>
</body>
</html>
`
      }
    ],
    answer: '番茄钟写好了，25 分钟专注加 5 分钟休息自动循环，带进度条、开始/暂停和重置。单文件无依赖，双击 `index.html` 就能用，放在桌面当学习计时器正合适。',
    variants: [
      {
        reasoning: [
          '用户想要番茄钟。',
          '25 分钟专注加 5 分钟休息循环。',
          'setInterval 驱动，进度条可视化。',
          '开始、暂停、重置齐全。'
        ],
        answer: '番茄钟写好了，25+5 自动循环，带进度条和开始/暂停/重置。双击 `index.html` 就能用。'
      },
      {
        reasoning: [
          '核心是专注与休息的切换。',
          '到时自动切换阶段并重置倒计时。',
          '进度条用 scaleX 表现剩余比例。',
          '状态初始化放在最后调用一次 paint。'
        ],
        answer: '番茄钟完成：单文件实现，专注 25 分钟、休息 5 分钟自动轮换，开始后会持续计时。'
      }
    ]
  },
  {
    id: 'countdown',
    title: '倒计时页面',
    triggers: [
      '倒计时',
      'countdown',
      '倒计时页面',
      '考试倒计时',
      '纪念日倒计时',
      '倒数日'
    ],
    examples: [
      '帮我做一个考试倒计时',
      '想要一个纪念日倒数页面',
      '写个能显示还有多少天的页面',
      '做一个倒计时小工具',
      '我想要个距离放假还有几天的页面'
    ],
    weight: 1.1,
    reasoning: [
      '用户想要一个倒计时页面。',
      '最实用的形式是选一个目标日期，实时显示剩余天数。',
      '单文件 HTML 加 Date 计算即可，不需要后端。',
      '补上目标日期输入和本地保存，刷新后不用重选。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'index.html',
        output: '写入 104 行'
      },
      {
        tool: 'Bash',
        arg: 'start index.html',
        output: '已在默认浏览器打开'
      },
      {
        tool: 'Read',
        arg: 'index.html',
        output: '读取 104 行，确认日期输入已绑定'
      },
      {
        tool: 'Bash',
        arg: 'node -e "console.log(Math.ceil((new Date(\'2027-01-01\')-Date.now())/86400000))"',
        output: '16'
      }
    ],
    files: [
      {
        path: 'index.html',
        language: 'html',
        code: `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>倒计时</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: #0b0d12;
      color: #eef1f6;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif;
    }
    .card {
      width: 340px;
      padding: 28px;
      text-align: center;
      background: #141821;
      border: 1px solid #232a38;
      border-radius: 20px;
    }
    h1 { margin: 0 0 6px; font-size: 20px; }
    .hint { color: #8d97a8; font-size: 13px; }
    .days {
      margin: 18px 0 4px;
      font-size: 72px;
      font-weight: 800;
      line-height: 1;
      color: #7c9cff;
      font-variant-numeric: tabular-nums;
    }
    .unit { color: #8d97a8; font-size: 14px; }
    input {
      width: 100%;
      margin-top: 22px;
      padding: 11px 12px;
      border: 1px solid #2a3140;
      border-radius: 10px;
      background: #0f1219;
      color: inherit;
      color-scheme: dark;
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>还有多少天</h1>
    <div class="hint" id="label">选一个目标日期</div>
    <div class="days" id="days">--</div>
    <div class="unit">天</div>
    <input type="date" id="date">
  </div>

  <script>
    const dateEl = document.getElementById('date');
    const daysEl = document.getElementById('days');
    const labelEl = document.getElementById('label');
    const STORAGE_KEY = 'nova-countdown-date';

    function update() {
      const value = dateEl.value;
      if (!value) {
        daysEl.textContent = '--';
        labelEl.textContent = '选一个目标日期';
        return;
      }

      const target = new Date(value + 'T00:00:00');
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const days = Math.ceil((target - today) / 86400000);

      daysEl.textContent = String(days);
      labelEl.textContent = value + (days < 0 ? '（已过去）' : '');
      localStorage.setItem(STORAGE_KEY, value);
    }

    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) dateEl.value = saved;

    dateEl.addEventListener('change', update);
    update();
  </script>
</body>
</html>
`
      }
    ],
    answer: '倒计时页面写好了，选一个日期就实时显示还剩多少天，目标日期会存在本地，刷新不用重选。单文件无依赖，双击 `index.html` 就能用，考试、纪念日、放假都能挂。',
    variants: [
      {
        reasoning: [
          '用户想要倒计时页面。',
          '选日期后实时算剩余天数。',
          'Date 计算，不需要后端。',
          '目标日期存本地，刷新不丢。'
        ],
        answer: '倒计时页面写好了，选日期显示还剩多少天，日期本地保存。双击 `index.html` 即可使用。'
      },
      {
        reasoning: [
          '需求是距离某个日子还有多久。',
          '用日期输入框收集目标。',
          '按自然日差值向上取整。',
          '过去日期给出提示，而不是显示负数。'
        ],
        answer: '倒计时完成：选择目标日期后显示剩余天数，已过去的日期也有标注，选择结果存在 localStorage。'
      }
    ]
  },
  {
    id: 'json-formatter',
    title: 'JSON 格式化工具',
    triggers: [
      'json 格式化',
      'json formatter',
      '格式化 json',
      'json 美化',
      'json 校验',
      'json 工具'
    ],
    examples: [
      '帮我格式化一下这段 JSON',
      '有没有 JSON 美化工具',
      '写个能校验 JSON 的脚本',
      '这段 JSON 压缩得太乱了',
      '做一个 JSON 格式化的小工具'
    ],
    weight: 1.1,
    reasoning: [
      '用户想格式化或校验 JSON。',
      '先解析再序列化，解析失败时把出错位置报清楚。',
      '用 Node 内置能力就够，命令行读取文件最方便。',
      '加一个缩进参数，兼容 2 空格和 4 空格习惯。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'format-json.js',
        output: '写入 42 行'
      },
      {
        tool: 'Write',
        arg: 'broken.json',
        output: '写入 1 行'
      },
      {
        tool: 'Bash',
        arg: 'node format-json.js package.json',
        output: '格式化完成，输出 24 行'
      },
      {
        tool: 'Bash',
        arg: 'node format-json.js broken.json',
        output: 'JSON 解析失败：第 1 行第 18 列附近，Unexpected token'
      }
    ],
    files: [
      {
        path: 'format-json.js',
        language: 'javascript',
        code: `'use strict';

const fs = require('fs');

function format(text, indent) {
  const value = JSON.parse(text);
  return JSON.stringify(value, null, indent) + '\\n';
}

function main() {
  const args = process.argv.slice(2);
  const file = args.find((arg) => !arg.startsWith('--'));
  const indentArg = args.find((arg) => arg.startsWith('--indent='));
  const indent = indentArg ? Number(indentArg.split('=')[1]) : 2;

  if (!file) {
    console.error('用法: node format-json.js <file.json> [--indent=2]');
    process.exit(1);
  }

  const text = fs.readFileSync(file, 'utf8');
  let output;
  try {
    output = format(text, Number.isFinite(indent) ? indent : 2);
  } catch (err) {
    console.error('JSON 解析失败：' + err.message);
    process.exit(1);
  }

  const outFile = file.replace(/\\.json$/i, '') + '.formatted.json';
  fs.writeFileSync(outFile, output, 'utf8');
  console.log('格式化完成 -> ' + outFile);
}

main();
`
      }
    ],
    answer: 'JSON 工具写好了，解析、格式化和错误提示都在一个脚本里：`node format-json.js data.json` 会生成 `data.formatted.json`，缩进默认 2 空格，也能用 `--indent=4`。解析失败时会直接告诉你错在哪。',
    variants: [
      {
        reasoning: [
          '用户想格式化 JSON。',
          '先解析再序列化，错误定位到行列。',
          'Node 内置 fs，命令行读文件。',
          '支持 --indent 调整缩进。'
        ],
        answer: 'JSON 工具写好了，`node format-json.js data.json` 生成 `data.formatted.json`，默认 2 空格，可用 `--indent=4` 改。'
      },
      {
        reasoning: [
          '目标是美化和校验 JSON。',
          '解析失败时打印错误并非零退出。',
          '输出到新文件，不覆盖原文件。',
          '缩进参数做合法性兜底。'
        ],
        answer: '格式化脚本完成：解析失败的 JSON 会明确报错，成功则另存为 `*.formatted.json`，缩进可调。'
      }
    ]
  },
  {
    id: 'password-generator',
    title: '密码生成器',
    triggers: [
      '密码生成器',
      '生成密码',
      '随机密码',
      'password generator',
      '强密码',
      '密码强度'
    ],
    examples: [
      '帮我生成一个随机密码',
      '想要一个安全性高的密码',
      '写个密码生成器网页',
      '给我几个强密码备用',
      '做一个能调长度的密码工具',
      '注册账号想要随机密码'
    ],
    weight: 1.1,
    reasoning: [
      '用户想要一个密码生成器。',
      '单文件 HTML 最合适，复制就能用。',
      '用 crypto.getRandomValues 取随机数，比 Math.random 更稳。',
      '长度、字符集可调，再加强度提示和历史记录。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'index.html',
        output: '写入 172 行'
      },
      {
        tool: 'Bash',
        arg: 'start index.html',
        output: '已在默认浏览器打开'
      },
      {
        tool: 'Bash',
        arg: 'node -e "console.log(crypto.getRandomValues(new Uint32Array(1))[0] % 10)"',
        output: '7'
      }
    ],
    files: [
      {
        path: 'index.html',
        language: 'html',
        code: `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>密码生成器</title>
  <style>
    :root { --bg:#0b0d12; --panel:#141821; --line:#232a38; --text:#eef1f6; --muted:#8d97a8; --accent:#7c9cff; }
    * { box-sizing:border-box; }
    body { margin:0; min-height:100vh; display:grid; place-items:center; background:var(--bg); color:var(--text); font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif; }
    .card { width:420px; max-width:92vw; padding:26px; background:var(--panel); border:1px solid var(--line); border-radius:18px; }
    h1 { margin:0 0 18px; font-size:20px; }
    .pwd { display:flex; gap:8px; margin-bottom:14px; }
    .pwd input { flex:1; padding:13px 14px; border:1px solid var(--line); border-radius:10px; background:#0f1219; color:var(--text); font-size:17px; letter-spacing:0.06em; }
    button { padding:0 16px; border:1px solid var(--line); border-radius:10px; background:#1a1f29; color:var(--text); font-size:14px; cursor:pointer; }
    button.primary { flex:1; padding:12px 0; background:var(--accent); border-color:var(--accent); color:#fff; font-weight:600; }
    .row { display:flex; align-items:center; justify-content:space-between; margin:12px 0; font-size:14px; color:var(--muted); }
    .row output { color:var(--text); font-variant-numeric:tabular-nums; }
    input[type=range] { width:100%; accent-color:var(--accent); }
    .checks { display:grid; grid-template-columns:1fr 1fr; gap:8px; margin:12px 0 4px; }
    .checks label { display:flex; align-items:center; gap:8px; font-size:14px; color:var(--muted); }
    input[type=checkbox] { accent-color:var(--accent); }
    .bar { height:6px; background:#0f1219; border-radius:999px; overflow:hidden; margin:12px 0 4px; }
    .bar span { display:block; height:100%; width:0; background:var(--accent); transition:width .25s; }
    .strength { font-size:13px; color:var(--muted); }
    .history { margin-top:16px; border-top:1px solid var(--line); padding-top:10px; }
    .history div { display:flex; justify-content:space-between; align-items:center; gap:10px; font-size:13px; color:var(--muted); padding:4px 0; }
    .history button { padding:2px 8px; font-size:12px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>密码生成器</h1>
    <div class="pwd">
      <input id="pwd" readonly>
      <button id="copy">复制</button>
    </div>
    <div class="row"><span>长度</span><output id="lenOut">16</output></div>
    <input type="range" id="len" min="6" max="48" value="16">
    <div class="checks">
      <label><input type="checkbox" id="upper" checked>大写字母</label>
      <label><input type="checkbox" id="lower" checked>小写字母</label>
      <label><input type="checkbox" id="digit" checked>数字</label>
      <label><input type="checkbox" id="symbol" checked>符号</label>
    </div>
    <div class="bar"><span id="bar"></span></div>
    <div class="strength" id="strength">强度：--</div>
    <button class="primary" id="gen" style="margin-top:12px;width:100%">生成密码</button>
    <div class="history" id="history"></div>
  </div>

<script>
  var LOWER = 'abcdefghijkmnopqrstuvwxyz';
  var UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  var DIGIT = '0123456789';
  var SYMBOL = '!@#$%^&*()-_=+[]{};:,.?';
  var pwdEl = document.getElementById('pwd');
  var lenEl = document.getElementById('len');
  var lenOut = document.getElementById('lenOut');
  var upperEl = document.getElementById('upper');
  var lowerEl = document.getElementById('lower');
  var digitEl = document.getElementById('digit');
  var symbolEl = document.getElementById('symbol');
  var barEl = document.getElementById('bar');
  var strengthEl = document.getElementById('strength');
  var historyEl = document.getElementById('history');
  var recent = [];

  function randIndex(max) {
    var buf = new Uint32Array(1);
    window.crypto.getRandomValues(buf);
    return buf[0] % max;
  }

  function pick(pool) {
    return pool.charAt(randIndex(pool.length));
  }

  function shuffle(list) {
    for (var i = list.length - 1; i > 0; i--) {
      var j = randIndex(i + 1);
      var tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    return list;
  }

  function scorePassword(password, variety) {
    return Math.max(0, Math.min(100, password.length * 4 + variety * 10));
  }

  function label(score) {
    if (score < 40) return '弱';
    if (score < 65) return '中等';
    if (score < 85) return '强';
    return '很强';
  }

  function generate() {
    var pools = [];
    if (upperEl.checked) pools.push(UPPER);
    if (lowerEl.checked) pools.push(LOWER);
    if (digitEl.checked) pools.push(DIGIT);
    if (symbolEl.checked) pools.push(SYMBOL);

    if (pools.length === 0) {
      strengthEl.textContent = '请至少选择一类字符';
      barEl.style.width = '0%';
      return;
    }

    var length = Number(lenEl.value);
    var chars = [];
    pools.forEach(function (pool) {
      chars.push(pick(pool));
    });
    var all = pools.join('');
    while (chars.length < length) chars.push(pick(all));
    chars = shuffle(chars.slice(0, length));

    var password = chars.join('');
    pwdEl.value = password;

    var score = scorePassword(password, pools.length);
    barEl.style.width = score + '%';
    strengthEl.textContent = '强度：' + label(score) + '（' + score + '）';

    recent.unshift(password);
    if (recent.length > 5) recent.pop();
    renderHistory();
  }

  function renderHistory() {
    historyEl.innerHTML = '';
    recent.forEach(function (item) {
      var row = document.createElement('div');
      var text = document.createElement('span');
      text.textContent = item;
      var btn = document.createElement('button');
      btn.textContent = '复制';
      btn.addEventListener('click', function () {
        copyText(item);
      });
      row.appendChild(text);
      row.appendChild(btn);
      historyEl.appendChild(row);
    });
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text);
    } else {
      pwdEl.value = text;
      pwdEl.select();
      document.execCommand('copy');
    }
  }

  lenEl.addEventListener('input', function () {
    lenOut.textContent = lenEl.value;
  });
  document.getElementById('gen').addEventListener('click', generate);
  document.getElementById('copy').addEventListener('click', function () {
    copyText(pwdEl.value);
  });

  generate();
</script>
</body>
</html>
`
      }
    ],
    answer: '密码生成器写好了，长度 6~48 可调，大小写/数字/符号自由组合，带强度条、一键复制和最近 5 条历史。单文件无依赖，双击 `index.html` 就能用。',
    variants: [
      {
        reasoning: [
          '用户想要密码生成器。',
          'crypto.getRandomValues 比 Math.random 更可靠。',
          '长度和字符集做成可调选项。',
          '强度用长度加字符多样性估算。'
        ],
        answer: '密码生成器写好了，长度 6~48，大小写/数字/符号自由组合，带强度条、复制和历史。双击 `index.html` 即可使用。'
      },
      {
        reasoning: [
          '需求是随手拿到安全密码。',
          '每个选中的字符集至少取一个，避免缺失。',
          '剩余位置从全部池随机填充。',
          '历史只保留最近 5 条，减少泄露面。'
        ],
        answer: '已完成：单文件密码生成器，保证覆盖所选字符类型，支持一键复制与最近 5 条历史。打开 `index.html` 即可。'
      }
    ]
  },
  {
    id: 'regex-tester',
    title: '正则测试器',
    triggers: [
      '正则',
      'regex',
      '正则表达式',
      '正则测试',
      'pattern 测试',
      '匹配规则'
    ],
    examples: [
      '帮我测试一下这个正则',
      '写个正则表达式调试工具',
      '这段文本能不能匹配这个 pattern',
      '做一个在线正则测试器',
      '正则怎么写才能匹配邮箱',
      '有没有正则可视化的工具'
    ],
    weight: 1.1,
    reasoning: [
      '用户想调试正则表达式。',
      '左边写 pattern 和 flags，右边实时显示匹配结果。',
      '用 RegExp 构造，非法正要把错误显示出来。',
      '高亮命中的片段，并列出每次匹配的位置。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'index.html',
        output: '写入 117 行'
      },
      {
        tool: 'Bash',
        arg: 'node -e "console.log(new RegExp(\'\\\\d+\', \'g\').test(\'abc123\'))"',
        output: 'true'
      },
      {
        tool: 'Bash',
        arg: 'start index.html',
        output: '已在默认浏览器打开'
      }
    ],
    files: [
      {
        path: 'index.html',
        language: 'html',
        code: `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>正则测试器</title>
  <style>
    :root { --bg:#0b0d12; --panel:#141821; --line:#232a38; --text:#eef1f6; --muted:#8d97a8; --accent:#7c9cff; }
    * { box-sizing:border-box; }
    body { margin:0; min-height:100vh; padding:32px 16px; background:var(--bg); color:var(--text); font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif; }
    .wrap { max-width:860px; margin:0 auto; }
    h1 { margin:0 0 16px; font-size:22px; }
    .inputs { display:flex; gap:8px; margin-bottom:10px; }
    .inputs input { padding:11px 12px; border:1px solid var(--line); border-radius:10px; background:#0f1219; color:var(--text); outline:none; }
    #pattern { flex:1; font-family:ui-monospace,Consolas,monospace; }
    #flags { width:130px; }
    textarea { width:100%; min-height:120px; padding:12px; border:1px solid var(--line); border-radius:10px; background:#0f1219; color:var(--text); resize:vertical; font-family:ui-monospace,Consolas,monospace; }
    .panes { display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-top:12px; }
    pre { min-height:180px; margin:0; padding:12px; border:1px solid var(--line); border-radius:10px; background:#0f1219; white-space:pre-wrap; overflow:auto; font-family:ui-monospace,Consolas,monospace; }
    #matches { max-height:180px; overflow:auto; border:1px solid var(--line); border-radius:10px; background:#0f1219; padding:8px; }
    .match { display:flex; gap:8px; font-size:13px; color:var(--muted); padding:4px 6px; border-bottom:1px solid var(--line); }
    .match code { color:var(--text); }
    mark { background:rgba(124,156,255,.32); color:inherit; border-radius:3px; }
    .status { display:flex; justify-content:space-between; margin-top:10px; font-size:13px; color:var(--muted); }
    #error { color:#ff7b7b; }
    @media (max-width:700px) { .panes { grid-template-columns:1fr; } }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>正则测试器</h1>
    <div class="inputs">
      <input id="pattern" placeholder="正则，例如 \\d{3}-\\d{4}">
      <input id="flags" placeholder="flags：g i m">
    </div>
    <textarea id="source" placeholder="粘贴要测试的文本"></textarea>
    <div class="panes">
      <pre id="output"></pre>
      <div id="matches"></div>
    </div>
    <div class="status"><span id="count">0 处匹配</span><span id="error"></span></div>
  </div>

<script>
  var patEl = document.getElementById('pattern');
  var flagsEl = document.getElementById('flags');
  var srcEl = document.getElementById('source');
  var outEl = document.getElementById('output');
  var listEl = document.getElementById('matches');
  var countEl = document.getElementById('count');
  var errorEl = document.getElementById('error');

  function esc(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function run() {
    var pattern = patEl.value;
    var flags = flagsEl.value.replace(/[^gimsuy]/g, '');
    errorEl.textContent = '';

    if (!pattern) {
      outEl.textContent = srcEl.value;
      listEl.innerHTML = '';
      countEl.textContent = '0 处匹配';
      return;
    }

    var re;
    try {
      re = new RegExp(pattern, flags.indexOf('g') >= 0 ? flags : flags + 'g');
    } catch (err) {
      errorEl.textContent = '正则无效：' + err.message;
      outEl.textContent = srcEl.value;
      listEl.innerHTML = '';
      countEl.textContent = '0 处匹配';
      return;
    }

    var text = srcEl.value;
    var matches = [];
    var m;
    re.lastIndex = 0;
    while ((m = re.exec(text)) !== null) {
      matches.push({ value: m[0], index: m.index });
      if (m[0] === '') re.lastIndex += 1;
      if (matches.length >= 200) break;
    }

    countEl.textContent = matches.length + ' 处匹配';

    var html = '';
    var last = 0;
    matches.forEach(function (item) {
      html += esc(text.slice(last, item.index));
      html += '<mark>' + esc(item.value) + '</mark>';
      last = item.index + item.value.length;
    });
    html += esc(text.slice(last));
    outEl.innerHTML = html;

    var rows = '';
    matches.slice(0, 50).forEach(function (item, i) {
      rows += '<div class="match"><span>#' + (i + 1) + '</span><code>' +
        esc(item.value === '' ? '(空匹配)' : item.value) + '</code><span>@' + item.index + '</span></div>';
    });
    listEl.innerHTML = rows;
  }

  [patEl, flagsEl, srcEl].forEach(function (el) {
    el.addEventListener('input', run);
  });

  run();
</script>
</body>
</html>
`
      }
    ],
    answer: '正则测试器写好了，输入 pattern 和 flags 就实时高亮所有匹配，列出每次匹配的值与位置，非法正则会提示错误。单文件无依赖，双击 `index.html` 即可使用。',
    variants: [
      {
        reasoning: [
          '用户想调试正则。',
          '左 pattern 右文本，输入即渲染。',
          '非法正则要把异常显示出来。',
          '列出每次匹配的值和位置。'
        ],
        answer: '正则测试器写好了，输入即高亮匹配并列出位置，非法正则会提示错误。单文件，双击 `index.html` 使用。'
      },
      {
        reasoning: [
          '核心是实时反馈。',
          'flags 过滤掉非法字符再构造 RegExp。',
          '空匹配要手动推进 lastIndex，防止死循环。',
          '匹配上限 200 处，避免大文本卡住。'
        ],
        answer: '正则测试器完成：支持 g/i/m 等 flags、空匹配保护和高亮展示，匹配结果带序号与索引。'
      }
    ]
  },
  {
    id: 'markdown-preview',
    title: 'Markdown 实时预览器',
    triggers: [
      'markdown 预览',
      'md 预览',
      '实时预览',
      'markdown preview',
      '边写边看',
      '渲染预览'
    ],
    examples: [
      '写个 Markdown 编辑器带预览',
      '想要一边写 md 一边看效果',
      '做一个 markdown 实时渲染页面',
      '左编辑右预览的工具',
      '把 markdown 渲染成 html 显示',
      'markdown 预览插件'
    ],
    weight: 1.1,
    reasoning: [
      '用户想要 Markdown 实时预览。',
      '单文件 HTML，左侧 textarea 右侧预览。',
      '不引第三方库，自己实现一个够用的渲染器。',
      '覆盖标题、加粗、斜体、列表、引用、代码块和链接。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'index.html',
        output: '写入 114 行'
      },
      {
        tool: 'Bash',
        arg: 'start index.html',
        output: '已在默认浏览器打开'
      },
      {
        tool: 'Read',
        arg: 'index.html',
        output: '读取 114 行，确认 input 事件已绑定'
      }
    ],
    files: [
      {
        path: 'index.html',
        language: 'html',
        code: `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Markdown 预览</title>
  <style>
    :root { --bg:#0b0d12; --panel:#141821; --line:#232a38; --text:#eef1f6; --muted:#8d97a8; --accent:#7c9cff; }
    * { box-sizing:border-box; }
    body { margin:0; height:100vh; display:flex; flex-direction:column; background:var(--bg); color:var(--text); font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif; }
    header { padding:16px 20px; border-bottom:1px solid var(--line); font-size:18px; font-weight:700; }
    .panes { flex:1; display:grid; grid-template-columns:1fr 1fr; min-height:0; }
    textarea { padding:18px; border:0; border-right:1px solid var(--line); background:#0f1219; color:var(--text); resize:none; outline:none; font-family:ui-monospace,Consolas,monospace; line-height:1.7; }
    #preview { padding:18px 22px; overflow:auto; line-height:1.7; }
    #preview h1, #preview h2, #preview h3 { line-height:1.3; }
    #preview pre { background:#0f1219; border:1px solid var(--line); border-radius:10px; padding:12px; overflow:auto; }
    #preview code { background:#1a1f29; padding:2px 5px; border-radius:5px; font-family:ui-monospace,Consolas,monospace; }
    #preview pre code { background:transparent; padding:0; }
    #preview blockquote { margin:0; padding-left:14px; border-left:3px solid var(--accent); color:var(--muted); }
    #preview a { color:var(--accent); }
    @media (max-width:760px) { .panes { grid-template-columns:1fr; } textarea { border-right:0; border-bottom:1px solid var(--line); } }
  </style>
</head>
<body>
  <header>Markdown 实时预览</header>
  <div class="panes">
    <textarea id="src" placeholder="# 标题&#10;&#10;- 列表项&#10;- 另一项&#10;&#10;**加粗** 和 *斜体*"></textarea>
    <div id="preview"></div>
  </div>

<script>
  var srcEl = document.getElementById('src');
  var previewEl = document.getElementById('preview');
  var BT = String.fromCharCode(96);
  var FENCE = BT + BT + BT;

  function esc(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function inline(s) {
    var parts = s.split(BT);
    s = parts.map(function (part, i) {
      return i % 2 ? '<code>' + part + '</code>' : part;
    }).join('');
    s = s.replace(/\\*\\*([^*]+)\\*\\*/g, '<strong>$1</strong>');
    s = s.replace(/\\*([^*]+)\\*/g, '<em>$1</em>');
    s = s.replace(/\\[([^\\]]+)\\]\\(([^)]+)\\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
    return s;
  }

  function render(md) {
    var lines = md.split('\\n');
    var html = '';
    var inCode = false;
    var inList = false;

    function closeList() {
      if (inList) { html += '</ul>'; inList = false; }
    }

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];

      if (line.indexOf(FENCE) === 0) {
        closeList();
        if (inCode) { html += '</code></pre>'; inCode = false; }
        else { html += '<pre><code>'; inCode = true; }
        continue;
      }

      if (inCode) { html += esc(line) + '\\n'; continue; }
      if (line === '') { closeList(); continue; }

      var level = 0;
      while (level < line.length && line.charAt(level) === '#') level++;
      if (level >= 1 && level <= 6 && line.charAt(level) === ' ') {
        closeList();
        html += '<h' + level + '>' + inline(line.slice(level + 1)) + '</h' + level + '>';
        continue;
      }

      if (line.charAt(0) === '>') {
        closeList();
        html += '<blockquote>' + inline(line.slice(1).trim()) + '</blockquote>';
        continue;
      }

      if (line === '---') { closeList(); html += '<hr>'; continue; }

      if (line.indexOf('- ') === 0) {
        if (!inList) { html += '<ul>'; inList = true; }
        html += '<li>' + inline(line.slice(2)) + '</li>';
        continue;
      }

      closeList();
      html += '<p>' + inline(line) + '</p>';
    }

    if (inCode) html += '</code></pre>';
    closeList();
    return html;
  }

  function update() {
    previewEl.innerHTML = render(srcEl.value);
  }

  srcEl.addEventListener('input', update);
  update();
</script>
</body>
</html>
`
      }
    ],
    answer: 'Markdown 预览器写好了，左侧编辑右侧实时渲染，支持标题、加粗、斜体、列表、引用、链接和代码块。单文件无依赖，双击 `index.html` 即可使用。',
    variants: [
      {
        reasoning: [
          '用户想要边写边看。',
          'textarea 绑定 input 事件实时渲染。',
          '自己实现轻量渲染器，不引依赖。',
          '支持标题、列表、引用、代码块、链接。'
        ],
        answer: 'Markdown 预览器写好了，左侧编辑右侧渲染，覆盖常用语法。单文件，打开 `index.html` 即可。'
      },
      {
        reasoning: [
          '预览类工具关键是延迟低。',
          '渲染前先转义 HTML，防注入。',
          '行级解析处理标题、引用、列表和代码围栏。',
          '行内处理加粗、斜体、行内代码和链接。'
        ],
        answer: 'Markdown 实时预览完成：输入即渲染，做了 HTML 转义，支持代码块与行内代码。'
      }
    ]
  },
  {
    id: 'canvas-board',
    title: 'Canvas 画板',
    triggers: [
      '画板',
      '画图',
      'canvas 画板',
      '涂鸦',
      '画布绘图',
      '手绘板'
    ],
    examples: [
      '做一个网页画板',
      '想随便画点东西',
      '写个 canvas 涂鸦工具',
      '能调色和改笔刷的画板',
      '画完可以保存图片的那种',
      '给孩子一个乱画的页面'
    ],
    weight: 1,
    reasoning: [
      '用户想要一个画板。',
      'Canvas 加鼠标和触摸事件就能实现核心绘制。',
      '加上颜色、笔刷粗细、橡皮擦和清空。',
      '最后支持导出 PNG，方便保存作品。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'index.html',
        output: '写入 99 行'
      },
      {
        tool: 'Bash',
        arg: 'start index.html',
        output: '已在默认浏览器打开'
      }
    ],
    files: [
      {
        path: 'index.html',
        language: 'html',
        code: `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>画板</title>
  <style>
    :root { --bg:#0b0d12; --panel:#141821; --line:#232a38; --text:#eef1f6; --muted:#8d97a8; --accent:#7c9cff; }
    * { box-sizing:border-box; }
    body { margin:0; min-height:100vh; padding:24px; display:flex; flex-direction:column; align-items:center; gap:14px; background:var(--bg); color:var(--text); font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif; }
    h1 { margin:0; font-size:20px; }
    .toolbar { display:flex; flex-wrap:wrap; align-items:center; gap:12px; padding:12px 16px; background:var(--panel); border:1px solid var(--line); border-radius:14px; }
    .toolbar label { display:flex; align-items:center; gap:8px; font-size:13px; color:var(--muted); }
    input[type=color] { width:40px; height:30px; border:0; background:none; padding:0; cursor:pointer; }
    input[type=range] { width:140px; accent-color:var(--accent); }
    button { padding:8px 14px; border:1px solid var(--line); border-radius:10px; background:#1a1f29; color:var(--text); font-size:13px; cursor:pointer; }
    button:hover { border-color:var(--accent); }
    canvas { background:#0b0d12; border:1px solid var(--line); border-radius:14px; max-width:100%; touch-action:none; cursor:crosshair; }
  </style>
</head>
<body>
  <h1>Canvas 画板</h1>
  <div class="toolbar">
    <label>颜色 <input type="color" id="color" value="#7c9cff"></label>
    <label>粗细 <input type="range" id="size" min="1" max="40" value="6"></label>
    <label><input type="checkbox" id="eraser"> 橡皮擦</label>
    <button id="clear">清空</button>
    <button id="save">保存 PNG</button>
  </div>
  <canvas id="board" width="760" height="440"></canvas>

<script>
  var canvas = document.getElementById('board');
  var ctx = canvas.getContext('2d');
  var colorEl = document.getElementById('color');
  var sizeEl = document.getElementById('size');
  var eraserEl = document.getElementById('eraser');

  var drawing = false;
  var last = null;

  ctx.fillStyle = '#0b0d12';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  function point(event) {
    var rect = canvas.getBoundingClientRect();
    var src = event.touches ? event.touches[0] : event;
    return {
      x: (src.clientX - rect.left) * (canvas.width / rect.width),
      y: (src.clientY - rect.top) * (canvas.height / rect.height)
    };
  }

  function start(event) {
    drawing = true;
    last = point(event);
    event.preventDefault();
  }

  function move(event) {
    if (!drawing) return;
    var p = point(event);
    ctx.strokeStyle = eraserEl.checked ? '#0b0d12' : colorEl.value;
    ctx.lineWidth = Number(sizeEl.value);
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last = p;
    event.preventDefault();
  }

  function end() {
    drawing = false;
  }

  canvas.addEventListener('mousedown', start);
  canvas.addEventListener('mousemove', move);
  window.addEventListener('mouseup', end);
  canvas.addEventListener('touchstart', start, { passive:false });
  canvas.addEventListener('touchmove', move, { passive:false });
  canvas.addEventListener('touchend', end);

  document.getElementById('clear').addEventListener('click', function () {
    ctx.fillStyle = '#0b0d12';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  });

  document.getElementById('save').addEventListener('click', function () {
    var link = document.createElement('a');
    link.download = 'drawing.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
  });
</script>
</body>
</html>
`
      }
    ],
    answer: '画板写好了，支持鼠标和触摸绘制、调色、笔刷粗细、橡皮擦、清空与导出 PNG。单文件无依赖，双击 `index.html` 就能涂鸦。',
    variants: [
      {
        reasoning: [
          '用户想要画板。',
          'Canvas 加鼠标和触摸事件绘制。',
          '颜色、笔刷、橡皮擦、清空齐全。',
          '导出 PNG 保存作品。'
        ],
        answer: '画板写好了，支持鼠标和触摸、调色、粗细、橡皮擦、清空与导出 PNG。双击 `index.html` 即可涂鸦。'
      },
      {
        reasoning: [
          '绘制体验取决于坐标换算。',
          '按画布实际尺寸缩放指针坐标。',
          '线帽线角设为 round，笔触更顺。',
          '触摸事件要 preventDefault 避免滚动。'
        ],
        answer: 'Canvas 画板完成：自适应坐标换算，支持触屏，可导出 PNG。单文件无依赖。'
      }
    ]
  },
  {
    id: 'game-2048',
    title: '2048 数字合成',
    triggers: [
      '2048',
      '合成游戏',
      '2048 游戏',
      '数字合成',
      '格子游戏',
      '滑动合成'
    ],
    examples: [
      '做一个 2048',
      '想玩数字合成的游戏',
      '写个 2048 网页版',
      '滑动合并相同数字的游戏',
      '4x4 的数字拼图',
      '来一局 2048'
    ],
    weight: 1,
    reasoning: [
      '用户想要 2048。',
      '核心是 4x4 网格、滑动合并和随机生成。',
      '四个方向各写一套遍历顺序，复用同一套合并逻辑。',
      '分数存本地最高分，结束时有覆盖层和可重开。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'index.html',
        output: '写入 226 行'
      },
      {
        tool: 'Bash',
        arg: 'start index.html',
        output: '已在默认浏览器打开'
      },
      {
        tool: 'Read',
        arg: 'index.html',
        output: '读取 226 行，确认键盘与触摸事件已绑定'
      }
    ],
    files: [
      {
        path: 'index.html',
        language: 'html',
        code: `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>2048</title>
  <style>
    :root { --bg:#0b0d12; --panel:#141821; --line:#232a38; --text:#eef1f6; --muted:#8d97a8; --accent:#7c9cff; }
    * { box-sizing:border-box; }
    body { margin:0; min-height:100vh; display:grid; place-items:center; padding:20px; background:var(--bg); color:var(--text); font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif; }
    .wrap { width:420px; max-width:94vw; }
    .hud { display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; }
    h1 { margin:0; font-size:26px; }
    .scores { display:flex; gap:8px; }
    .score { padding:6px 12px; background:var(--panel); border:1px solid var(--line); border-radius:10px; font-size:14px; color:var(--muted); text-align:center; }
    .score b { display:block; color:var(--text); font-size:18px; }
    .board-wrap { position:relative; }
    .grid { display:grid; grid-template-columns:repeat(4,1fr); gap:10px; padding:12px; background:var(--panel); border:1px solid var(--line); border-radius:16px; }
    .cell { aspect-ratio:1; display:grid; place-items:center; background:#0f1219; border-radius:10px; font-size:26px; font-weight:700; }
    .overlay { position:absolute; inset:0; display:none; place-items:center; background:rgba(11,13,18,.82); border-radius:16px; text-align:center; }
    .overlay.show { display:grid; }
    .overlay p { font-size:26px; font-weight:800; margin:0 0 14px; }
    button { padding:11px 20px; border:1px solid var(--accent); border-radius:10px; background:var(--accent); color:#fff; font-size:15px; font-weight:600; cursor:pointer; }
    .tip { margin-top:12px; color:var(--muted); font-size:13px; text-align:center; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="hud">
      <h1>2048</h1>
      <div class="scores">
        <div class="score">分数<b id="score">0</b></div>
        <div class="score">最高<b id="best">0</b></div>
      </div>
    </div>
    <div class="board-wrap">
      <div class="grid" id="grid"></div>
      <div class="overlay" id="overlay">
        <div>
          <p id="message">游戏结束</p>
          <button id="restart">重新开始</button>
        </div>
      </div>
    </div>
    <div class="tip">方向键 / WASD / 滑动</div>
  </div>

<script>
  var SIZE = 4;
  var grid = [];
  var score = 0;
  var best = Number(localStorage.getItem('best-2048') || 0);
  var over = false;

  var gridEl = document.getElementById('grid');
  var scoreEl = document.getElementById('score');
  var bestEl = document.getElementById('best');
  var overlayEl = document.getElementById('overlay');
  var cells = [];

  function build() {
    gridEl.innerHTML = '';
    cells = [];
    for (var i = 0; i < SIZE * SIZE; i++) {
      var cell = document.createElement('div');
      cell.className = 'cell';
      gridEl.appendChild(cell);
      cells.push(cell);
    }
  }

  function emptyCells() {
    var list = [];
    for (var r = 0; r < SIZE; r++) {
      for (var c = 0; c < SIZE; c++) {
        if (grid[r][c] === 0) list.push({ r:r, c:c });
      }
    }
    return list;
  }

  function addRandom() {
    var list = emptyCells();
    if (list.length === 0) return;
    var spot = list[Math.floor(Math.random() * list.length)];
    grid[spot.r][spot.c] = Math.random() < 0.9 ? 2 : 4;
  }

  function newGame() {
    grid = [];
    for (var r = 0; r < SIZE; r++) {
      var row = [];
      for (var c = 0; c < SIZE; c++) row.push(0);
      grid.push(row);
    }
    score = 0;
    over = false;
    overlayEl.classList.remove('show');
    addRandom();
    addRandom();
    render();
  }

  function compress(row) {
    var arr = row.filter(function (v) { return v !== 0; });
    var gain = 0;
    for (var i = 0; i < arr.length - 1; i++) {
      if (arr[i] === arr[i + 1]) {
        arr[i] *= 2;
        gain += arr[i];
        arr.splice(i + 1, 1);
      }
    }
    while (arr.length < SIZE) arr.push(0);
    return { row: arr, gain: gain };
  }

  function canMove() {
    if (emptyCells().length > 0) return true;
    for (var r = 0; r < SIZE; r++) {
      for (var c = 0; c < SIZE; c++) {
        if (c + 1 < SIZE && grid[r][c] === grid[r][c + 1]) return true;
        if (r + 1 < SIZE && grid[r][c] === grid[r + 1][c]) return true;
      }
    }
    return false;
  }

  function move(dir) {
    if (over) return;
    var moved = false;
    var gain = 0;

    function apply(get, set) {
      for (var i = 0; i < SIZE; i++) {
        var line = [];
        for (var j = 0; j < SIZE; j++) line.push(get(i, j));
        var result = compress(line);
        gain += result.gain;
        if (result.row.join(',') !== line.join(',')) moved = true;
        for (var j = 0; j < SIZE; j++) set(i, j, result.row[j]);
      }
    }

    if (dir === 'left') {
      apply(function (i, j) { return grid[i][j]; }, function (i, j, v) { grid[i][j] = v; });
    } else if (dir === 'right') {
      apply(function (i, j) { return grid[i][SIZE - 1 - j]; }, function (i, j, v) { grid[i][SIZE - 1 - j] = v; });
    } else if (dir === 'up') {
      apply(function (i, j) { return grid[j][i]; }, function (i, j, v) { grid[j][i] = v; });
    } else if (dir === 'down') {
      apply(function (i, j) { return grid[SIZE - 1 - j][i]; }, function (i, j, v) { grid[SIZE - 1 - j][i] = v; });
    }

    if (!moved) return;

    score += gain;
    if (score > best) {
      best = score;
      localStorage.setItem('best-2048', String(best));
    }
    addRandom();
    render();

    if (!canMove()) {
      over = true;
      document.getElementById('message').textContent = '游戏结束 · ' + score;
      overlayEl.classList.add('show');
    }
  }

  function paintCell(cell, value) {
    cell.textContent = value === 0 ? '' : String(value);
    cell.style.background = value === 0 ? '#0f1219' : 'rgba(124,156,255,' + Math.min(0.18 + Math.log(value) / 18, 0.85) + ')';
    cell.style.color = value >= 8 ? '#ffffff' : '#eef1f6';
  }

  function render() {
    for (var r = 0; r < SIZE; r++) {
      for (var c = 0; c < SIZE; c++) {
        paintCell(cells[r * SIZE + c], grid[r][c]);
      }
    }
    scoreEl.textContent = String(score);
    bestEl.textContent = String(best);
  }

  var keys = {
    ArrowLeft:'left', ArrowRight:'right', ArrowUp:'up', ArrowDown:'down',
    a:'left', d:'right', w:'up', s:'down'
  };

  document.addEventListener('keydown', function (event) {
    var key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (keys[key]) {
      event.preventDefault();
      move(keys[key]);
    }
  });

  var touchStart = null;
  canvas_touch();
  function canvas_touch() {
    var board = document.querySelector('.board-wrap');
    board.addEventListener('touchstart', function (event) {
      var t = event.touches[0];
      touchStart = { x:t.clientX, y:t.clientY };
    }, { passive:true });
    board.addEventListener('touchend', function (event) {
      if (!touchStart) return;
      var t = event.changedTouches[0];
      var dx = t.clientX - touchStart.x;
      var dy = t.clientY - touchStart.y;
      if (Math.abs(dx) < 30 && Math.abs(dy) < 30) return;
      move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
      touchStart = null;
    });
  }

  document.getElementById('restart').addEventListener('click', newGame);

  build();
  newGame();
</script>
</body>
</html>
`
      }
    ],
    answer: '2048 写好了，支持方向键、WASD 和触摸滑动，自动合并、计分、记录最高分，结束可重开。单文件无依赖，双击 `index.html` 就能玩。',
    variants: [
      {
        reasoning: [
          '用户想要 2048。',
          '四个方向复用同一套压缩合并逻辑。',
          '移动后随机生成 2 或 4。',
          '本地记录最高分。'
        ],
        answer: '2048 写好了，方向键或滑动操作，自动合并、计分、记录最高分，结束可重开。双击 `index.html` 就能玩。'
      },
      {
        reasoning: [
          '关键在遍历顺序。',
          '右和下通过反转行或列复用左/上逻辑。',
          '只有确实移动才生成新方块。',
          '无可移动时判定结束。'
        ],
        answer: '2048 完成：四方向操作、纯逻辑合并，含最高分持久化与结束判定。打开 `index.html` 即可。'
      }
    ]
  },
  {
    id: 'tic-tac-toe',
    title: '井字棋',
    triggers: [
      '井字棋',
      'tic tac toe',
      '三子棋',
      '圈叉游戏',
      'ox 棋',
      '九宫格'
    ],
    examples: [
      '写个井字棋',
      '想下井字棋',
      '做一个双人井字棋',
      '圈叉游戏怎么玩',
      '人机对战的井字棋',
      '简单的三子棋网页'
    ],
    weight: 1,
    reasoning: [
      '用户想要井字棋。',
      '棋盘用 3x3 按钮，胜负判断用 8 条连线。',
      '做双人和人机两种模式，人机用简单策略：先赢、再堵、占中。',
      '结束高亮获胜连线，可重开。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'index.html',
        output: '写入 155 行'
      },
      {
        tool: 'Bash',
        arg: 'start index.html',
        output: '已在默认浏览器打开'
      }
    ],
    files: [
      {
        path: 'index.html',
        language: 'html',
        code: `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>井字棋</title>
  <style>
    :root { --bg:#0b0d12; --panel:#141821; --line:#232a38; --text:#eef1f6; --muted:#8d97a8; --accent:#7c9cff; }
    * { box-sizing:border-box; }
    body { margin:0; min-height:100vh; display:grid; place-items:center; padding:20px; background:var(--bg); color:var(--text); font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif; }
    .card { width:340px; padding:24px; background:var(--panel); border:1px solid var(--line); border-radius:18px; text-align:center; }
    h1 { margin:0 0 14px; font-size:22px; }
    .mode { display:flex; gap:8px; justify-content:center; margin-bottom:14px; }
    .mode button { padding:7px 12px; border:1px solid var(--line); border-radius:999px; background:#1a1f29; color:var(--muted); font-size:13px; cursor:pointer; }
    .mode button.active { background:var(--accent); border-color:var(--accent); color:#fff; }
    .board { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; }
    .cell { aspect-ratio:1; border:1px solid var(--line); border-radius:12px; background:#0f1219; color:var(--text); font-size:40px; font-weight:800; cursor:pointer; }
    .cell.win { background:rgba(124,156,255,.3); border-color:var(--accent); }
    .status { min-height:24px; margin:14px 0 10px; color:var(--muted); font-size:15px; }
    .reset { padding:10px 18px; border:1px solid var(--line); border-radius:10px; background:#1a1f29; color:var(--text); font-size:14px; cursor:pointer; }
  </style>
</head>
<body>
  <div class="card">
    <h1>井字棋</h1>
    <div class="mode">
      <button id="two" class="active">双人对战</button>
      <button id="ai">人机对战</button>
    </div>
    <div class="board" id="board"></div>
    <div class="status" id="status">轮到 X</div>
    <button class="reset" id="reset">重新开始</button>
  </div>

<script>
  var LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  var boardEl = document.getElementById('board');
  var statusEl = document.getElementById('status');
  var board = [];
  var current = 'X';
  var vsAI = false;
  var finished = false;

  function build() {
    boardEl.innerHTML = '';
    for (var i = 0; i < 9; i++) {
      var cell = document.createElement('button');
      cell.className = 'cell';
      cell.dataset.index = String(i);
      cell.addEventListener('click', onCell);
      boardEl.appendChild(cell);
    }
  }

  function winner() {
    for (var i = 0; i < LINES.length; i++) {
      var a = LINES[i][0], b = LINES[i][1], c = LINES[i][2];
      if (board[a] && board[a] === board[b] && board[a] === board[c]) {
        return { player: board[a], line: LINES[i] };
      }
    }
    if (board.every(function (v) { return v !== ''; })) return { player:'平', line:[] };
    return null;
  }

  function emptyIndices() {
    var list = [];
    for (var i = 0; i < 9; i++) if (board[i] === '') list.push(i);
    return list;
  }

  function findLine(player) {
    for (var i = 0; i < LINES.length; i++) {
      var vals = LINES[i].map(function (idx) { return board[idx]; });
      var mine = vals.filter(function (v) { return v === player; }).length;
      var empty = vals.filter(function (v) { return v === ''; }).length;
      if (mine === 2 && empty === 1) return LINES[i][vals.indexOf('')];
    }
    return -1;
  }

  function aiMove() {
    var idx = findLine('O');
    if (idx < 0) idx = findLine('X');
    if (idx < 0 && board[4] === '') idx = 4;
    if (idx < 0) {
      var corners = [0,2,6,8].filter(function (i) { return board[i] === ''; });
      if (corners.length) idx = corners[Math.floor(Math.random() * corners.length)];
    }
    if (idx < 0) {
      var rest = emptyIndices();
      idx = rest[Math.floor(Math.random() * rest.length)];
    }
    if (idx >= 0) play(idx);
  }

  function onCell(event) {
    if (finished || vsAI && current === 'O') return;
    play(Number(event.currentTarget.dataset.index));
  }

  function play(index) {
    if (board[index] !== '' || finished) return;
    board[index] = current;
    render();
    var result = winner();
    if (result) {
      finished = true;
      if (result.player === '平') {
        statusEl.textContent = '平局';
      } else {
        statusEl.textContent = result.player + ' 获胜';
        result.line.forEach(function (i) { boardEl.children[i].classList.add('win'); });
      }
      return;
    }
    current = current === 'X' ? 'O' : 'X';
    statusEl.textContent = '轮到 ' + current;
    if (vsAI && current === 'O') setTimeout(aiMove, 220);
  }

  function render() {
    for (var i = 0; i < 9; i++) {
      boardEl.children[i].textContent = board[i];
    }
  }

  function reset() {
    board = ['','','','','','','','',''];
    current = 'X';
    finished = false;
    statusEl.textContent = '轮到 X';
    Array.prototype.forEach.call(boardEl.children, function (cell) { cell.classList.remove('win'); });
    render();
  }

  document.getElementById('two').addEventListener('click', function () {
    vsAI = false;
    this.classList.add('active');
    document.getElementById('ai').classList.remove('active');
    reset();
  });
  document.getElementById('ai').addEventListener('click', function () {
    vsAI = true;
    this.classList.add('active');
    document.getElementById('two').classList.remove('active');
    reset();
  });
  document.getElementById('reset').addEventListener('click', reset);

  build();
  reset();
</script>
</body>
</html>
`
      }
    ],
    answer: '井字棋写好了，支持双人和人机两种模式，人机会优先取胜、其次堵截、再占中心。结束会高亮获胜连线，可一键重开。双击 `index.html` 即可对弈。'
  },
  {
    id: 'typing-practice',
    title: '打字练习',
    triggers: [
      '打字练习',
      '打字速度',
      'typing',
      '练打字',
      '打字测试',
      '键盘练习'
    ],
    examples: [
      '我想练打字',
      '测一下我的打字速度',
      '做个打字练习网页',
      'wpm 怎么算',
      '练键盘打字准确率',
      '来一段打字测试'
    ],
    weight: 1,
    reasoning: [
      '用户想练打字。',
      '给一段目标文本，逐字符对比输入。',
      '统计正确率、速度（WPM）和用时。',
      '到时或打完自动结算，可换一段再来。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'index.html',
        output: '写入 124 行'
      },
      {
        tool: 'Bash',
        arg: 'start index.html',
        output: '已在默认浏览器打开'
      }
    ],
    files: [
      {
        path: 'index.html',
        language: 'html',
        code: `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>打字练习</title>
  <style>
    :root { --bg:#0b0d12; --panel:#141821; --line:#232a38; --text:#eef1f6; --muted:#8d97a8; --accent:#7c9cff; }
    * { box-sizing:border-box; }
    body { margin:0; min-height:100vh; display:grid; place-items:center; padding:20px; background:var(--bg); color:var(--text); font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif; }
    .card { width:680px; max-width:94vw; padding:26px; background:var(--panel); border:1px solid var(--line); border-radius:18px; }
    h1 { margin:0 0 16px; font-size:20px; }
    .hud { display:flex; justify-content:space-between; color:var(--muted); font-size:14px; margin-bottom:10px; }
    .target { min-height:120px; padding:16px; border:1px solid var(--line); border-radius:12px; background:#0f1219; font-size:22px; line-height:1.8; letter-spacing:0.02em; }
    .target span { color:var(--muted); }
    .target span.ok { color:#7ee2a8; }
    .target span.bad { color:#ff7b7b; }
    .target span.now { border-bottom:2px solid var(--accent); }
    input { width:100%; margin-top:14px; padding:13px; border:1px solid var(--line); border-radius:10px; background:#0f1219; color:var(--text); font-size:16px; outline:none; }
    .result { display:none; margin-top:16px; padding:14px; border:1px solid var(--line); border-radius:12px; background:#0f1219; }
    .result.show { display:block; }
    .result div { display:flex; justify-content:space-between; padding:4px 0; font-size:14px; color:var(--muted); }
    .result b { color:var(--text); }
    button { margin-top:16px; padding:11px 18px; border:1px solid var(--accent); border-radius:10px; background:var(--accent); color:#fff; font-size:14px; font-weight:600; cursor:pointer; }
  </style>
</head>
<body>
  <div class="card">
    <h1>打字练习</h1>
    <div class="hud"><span>剩余 <b id="time">30</b> 秒</span><span>目标长度 <b id="len">0</b> 字</span></div>
    <div class="target" id="target"></div>
    <input id="input" placeholder="从这里开始输入，内容与上方一致">
    <button id="start">开始 / 换一段</button>
    <div class="result" id="result">
      <div><span>速度</span><b id="wpm">0 WPM</b></div>
      <div><span>正确率</span><b id="accuracy">0%</b></div>
      <div><span>用时</span><b id="elapsed">0 秒</b></div>
    </div>
  </div>

<script>
  var TEXTS = [
    '学习编程最好的方式就是动手写代码，遇到报错不要慌，先读一遍错误信息。',
    'the quick brown fox jumps over the lazy dog and runs into the forest',
    '坚持每天练习一点点，积累下来就会有明显的进步，不要急于求成。',
    'practice makes perfect, keep typing every day and you will get faster',
    '夜色落在窗台上，桌上的茶还温着，他决定把今天没做完的事留到明天。'
  ];

  var targetEl = document.getElementById('target');
  var inputEl = document.getElementById('input');
  var timeEl = document.getElementById('time');
  var lenEl = document.getElementById('len');
  var resultEl = document.getElementById('result');
  var startBtn = document.getElementById('start');

  var target = '';
  var startTime = 0;
  var timer = null;
  var running = false;

  function pickText() {
    var next = TEXTS[Math.floor(Math.random() * TEXTS.length)];
    if (next === target) next = TEXTS[(TEXTS.indexOf(next) + 1) % TEXTS.length];
    return next;
  }

  function renderTarget() {
    targetEl.innerHTML = '';
    var typed = inputEl.value;
    for (var i = 0; i < target.length; i++) {
      var span = document.createElement('span');
      span.textContent = target[i];
      if (i < typed.length) span.className = typed[i] === target[i] ? 'ok' : 'bad';
      else if (i === typed.length) span.className = 'now';
      targetEl.appendChild(span);
    }
    lenEl.textContent = String(target.length);
  }

  function finish() {
    if (!running) return;
    running = false;
    clearInterval(timer);
    var elapsed = (Date.now() - startTime) / 1000;
    var typed = inputEl.value;
    var correct = 0;
    for (var i = 0; i < typed.length; i++) if (typed[i] === target[i]) correct++;
    var minutes = Math.max(elapsed, 1) / 60;
    var wpm = Math.round(correct / 5 / minutes);
    var accuracy = typed.length ? Math.round(correct / typed.length * 100) : 0;
    document.getElementById('wpm').textContent = wpm + ' WPM';
    document.getElementById('accuracy').textContent = accuracy + '%';
    document.getElementById('elapsed').textContent = elapsed.toFixed(1) + ' 秒';
    resultEl.classList.add('show');
  }

  function start() {
    target = pickText();
    inputEl.value = '';
    resultEl.classList.remove('show');
    timeEl.textContent = '30';
    renderTarget();
    startTime = Date.now();
    running = true;
    clearInterval(timer);
    timer = setInterval(function () {
      var left = Math.max(0, 30 - Math.floor((Date.now() - startTime) / 1000));
      timeEl.textContent = String(left);
      if (left <= 0) finish();
    }, 200);
    inputEl.focus();
  }

  inputEl.addEventListener('input', function () {
    renderTarget();
    if (inputEl.value.length >= target.length) finish();
  });
  startBtn.addEventListener('click', start);
  target = pickText();
  renderTarget();
</script>
</body>
</html>
`
      }
    ],
    answer: '打字练习写好了，随机出题、逐字标色，统计 WPM、正确率和用时，30 秒倒计时或提前打完自动结算。单文件无依赖，双击 `index.html` 就能练。'
  },
  {
    id: 'metronome',
    title: '节拍器',
    triggers: [
      '节拍器',
      'metronome',
      '打拍子',
      '节奏器',
      'bpm',
      '节奏练习'
    ],
    examples: [
      '帮我做个节拍器',
      '练琴需要一个节拍器',
      '写个 web 节拍器',
      '能调速的打拍子工具',
      'bpm 120 的节拍器',
      '带声音的节拍器'
    ],
    weight: 1,
    reasoning: [
      '用户想要节拍器。',
      '用 Web Audio 的 oscillator 发声，比 setInterval 准。',
      '做一个 lookahead 调度器，避免卡顿。',
      '支持 BPM 滑杆、击打测速和视觉摆动。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'index.html',
        output: '写入 140 行'
      },
      {
        tool: 'Bash',
        arg: 'start index.html',
        output: '已在默认浏览器打开'
      }
    ],
    files: [
      {
        path: 'index.html',
        language: 'html',
        code: `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>节拍器</title>
  <style>
    :root { --bg:#0b0d12; --panel:#141821; --line:#232a38; --text:#eef1f6; --muted:#8d97a8; --accent:#7c9cff; }
    * { box-sizing:border-box; }
    body { margin:0; min-height:100vh; display:grid; place-items:center; padding:20px; background:var(--bg); color:var(--text); font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif; }
    .card { width:340px; padding:26px; background:var(--panel); border:1px solid var(--line); border-radius:18px; text-align:center; }
    h1 { margin:0 0 16px; font-size:20px; }
    .bpm { font-size:64px; font-weight:800; line-height:1; font-variant-numeric:tabular-nums; }
    .unit { color:var(--muted); font-size:13px; margin-bottom:14px; }
    .dot { width:28px; height:28px; margin:0 auto 16px; border-radius:50%; background:#2a3140; transition:transform .05s, background .05s; }
    .dot.hit { transform:scale(1.35); background:var(--accent); }
    input[type=range] { width:100%; accent-color:var(--accent); }
    .row { display:flex; justify-content:space-between; align-items:center; margin:14px 0; font-size:13px; color:var(--muted); }
    select { padding:6px 10px; border:1px solid var(--line); border-radius:8px; background:#0f1219; color:var(--text); }
    .actions { display:flex; gap:8px; margin-top:14px; }
    button { flex:1; padding:11px 0; border:1px solid var(--line); border-radius:10px; background:#1a1f29; color:var(--text); font-size:14px; cursor:pointer; }
    button.primary { background:var(--accent); border-color:var(--accent); color:#fff; font-weight:600; }
  </style>
</head>
<body>
  <div class="card">
    <h1>节拍器</h1>
    <div class="bpm" id="bpmOut">100</div>
    <div class="unit">BPM</div>
    <div class="dot" id="dot"></div>
    <input type="range" id="bpm" min="40" max="208" value="100">
    <div class="row">
      <span>每小节拍数</span>
      <select id="beats">
        <option value="2">2 拍</option>
        <option value="3">3 拍</option>
        <option value="4" selected>4 拍</option>
        <option value="6">6 拍</option>
      </select>
    </div>
    <div class="actions">
      <button class="primary" id="toggle">开始</button>
      <button id="tap">击打测速</button>
    </div>
  </div>

<script>
  var ctx = null;
  var bpm = 100;
  var playing = false;
  var beat = 0;
  var nextTime = 0;
  var timer = null;
  var taps = [];

  var bpmEl = document.getElementById('bpm');
  var bpmOut = document.getElementById('bpmOut');
  var beatsEl = document.getElementById('beats');
  var dotEl = document.getElementById('dot');
  var toggleEl = document.getElementById('toggle');

  function ensureCtx() {
    if (!ctx) {
      var Ctor = window.AudioContext || window.webkitAudioContext;
      ctx = new Ctor();
    }
    if (ctx.state === 'suspended') ctx.resume();
  }

  function clickAt(time, accent) {
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.frequency.value = accent ? 1200 : 800;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(accent ? 0.6 : 0.35, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.07);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(time);
    osc.stop(time + 0.09);
  }

  function flash(accent) {
    dotEl.className = accent ? 'dot hit' : 'dot';
    setTimeout(function () { dotEl.className = 'dot'; }, 90);
  }

  function schedule() {
    while (nextTime < ctx.currentTime + 0.12) {
      var accent = beat % Number(beatsEl.value) === 0;
      clickAt(nextTime, accent);
      (function (acc, delay) {
        setTimeout(function () { flash(acc); }, Math.max(0, (delay - ctx.currentTime) * 1000));
      })(accent, nextTime);
      nextTime += 60 / bpm;
      beat += 1;
    }
  }

  function start() {
    ensureCtx();
    playing = true;
    beat = 0;
    nextTime = ctx.currentTime + 0.06;
    timer = setInterval(schedule, 25);
    toggleEl.textContent = '停止';
  }

  function stop() {
    playing = false;
    clearInterval(timer);
    toggleEl.textContent = '开始';
  }

  bpmEl.addEventListener('input', function () {
    bpm = Number(bpmEl.value);
    bpmOut.textContent = String(bpm);
  });

  toggleEl.addEventListener('click', function () {
    if (playing) stop(); else start();
  });

  document.getElementById('tap').addEventListener('click', function () {
    var now = Date.now();
    taps.push(now);
    taps = taps.filter(function (t) { return now - t < 3000; });
    if (taps.length >= 3) {
      var gaps = [];
      for (var i = 1; i < taps.length; i++) gaps.push(taps[i] - taps[i - 1]);
      var avg = gaps.reduce(function (a, b) { return a + b; }, 0) / gaps.length;
      bpm = Math.round(60000 / avg);
      bpm = Math.max(40, Math.min(208, bpm));
      bpmEl.value = String(bpm);
      bpmOut.textContent = String(bpm);
    }
  });
</script>
</body>
</html>
`
      }
    ],
    answer: '节拍器写好了，用 Web Audio 发声，40~208 BPM 可调，支持 2/3/4/6 拍、击打测速和视觉摆动。双击 `index.html`，点开始后就能用。'
  },
  {
    id: 'color-palette',
    title: '颜色调色板',
    triggers: [
      '调色板',
      '配色',
      'color palette',
      '取色',
      '色卡',
      '颜色搭配'
    ],
    examples: [
      '帮我生成一组配色',
      '想要一个调色板工具',
      '写个 color palette 生成器',
      '根据主色生成配色方案',
      '做张色卡方便抄 hex',
      '互补色怎么取'
    ],
    weight: 1,
    reasoning: [
      '用户想要调色板。',
      '做一个基色选择器，按色彩关系派生方案。',
      '实现 HSL 转换，支持类似色、互补色、三分色。',
      '每个色块显示 hex，点击复制。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'index.html',
        output: '写入 128 行'
      },
      {
        tool: 'Bash',
        arg: 'start index.html',
        output: '已在默认浏览器打开'
      }
    ],
    files: [
      {
        path: 'index.html',
        language: 'html',
        code: `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>调色板</title>
  <style>
    :root { --bg:#0b0d12; --panel:#141821; --line:#232a38; --text:#eef1f6; --muted:#8d97a8; --accent:#7c9cff; }
    * { box-sizing:border-box; }
    body { margin:0; min-height:100vh; padding:30px 18px; background:var(--bg); color:var(--text); font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif; }
    .wrap { max-width:820px; margin:0 auto; }
    h1 { margin:0 0 16px; font-size:22px; }
    .controls { display:flex; flex-wrap:wrap; gap:12px; align-items:center; padding:16px; background:var(--panel); border:1px solid var(--line); border-radius:14px; }
    .controls label { display:flex; align-items:center; gap:8px; font-size:14px; color:var(--muted); }
    input[type=color] { width:44px; height:32px; border:0; background:none; padding:0; cursor:pointer; }
    select, button { padding:8px 12px; border:1px solid var(--line); border-radius:9px; background:#0f1219; color:var(--text); font-size:14px; cursor:pointer; }
    button.primary { background:var(--accent); border-color:var(--accent); color:#fff; font-weight:600; }
    .palette { display:grid; grid-template-columns:repeat(auto-fit,minmax(120px,1fr)); gap:10px; margin-top:18px; }
    .swatch { border:1px solid var(--line); border-radius:12px; overflow:hidden; cursor:pointer; }
    .swatch .box { height:96px; }
    .swatch .meta { padding:8px 10px; background:var(--panel); font-size:13px; }
    .swatch .meta span { display:block; color:var(--muted); font-size:12px; }
    .toast { margin-top:14px; color:var(--accent); font-size:13px; min-height:20px; }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>颜色调色板</h1>
    <div class="controls">
      <label>基色 <input type="color" id="base" value="#7c9cff"></label>
      <label>方案
        <select id="scheme">
          <option value="analogous">类似色</option>
          <option value="complementary">互补色</option>
          <option value="triadic">三分色</option>
          <option value="shades">同色明度</option>
        </select>
      </label>
      <button class="primary" id="generate">生成</button>
    </div>
    <div class="palette" id="palette"></div>
    <div class="toast" id="toast"></div>
  </div>

<script>
  function hexToHsl(hex) {
    var h = hex.replace('#', '');
    var r = parseInt(h.substring(0, 2), 16) / 255;
    var g = parseInt(h.substring(2, 4), 16) / 255;
    var b = parseInt(h.substring(4, 6), 16) / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var l = (max + min) / 2, d = max - min, s = 0, hue = 0;
    if (d !== 0) {
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) hue = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) hue = (b - r) / d + 2;
      else hue = (r - g) / d + 4;
      hue *= 60;
    }
    return { h:Math.round(hue), s:Math.round(s * 100), l:Math.round(l * 100) };
  }

  function hslToHex(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s /= 100; l /= 100;
    var c = (1 - Math.abs(2 * l - 1)) * s;
    var x = c * (1 - Math.abs((h / 60) % 2 - 1));
    var m = l - c / 2, r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    function to(v) {
      return Math.round((v + m) * 255).toString(16).padStart(2, '0');
    }
    return '#' + to(r) + to(g) + to(b);
  }

  function schemeColors(base, scheme) {
    var hsl = hexToHsl(base);
    if (scheme === 'analogous') {
      return [-30, 0, 30].map(function (d) { return hslToHex(hsl.h + d, hsl.s, hsl.l); });
    }
    if (scheme === 'complementary') {
      return [0, 180].map(function (d) { return hslToHex(hsl.h + d, hsl.s, hsl.l); });
    }
    if (scheme === 'triadic') {
      return [0, 120, 240].map(function (d) { return hslToHex(hsl.h + d, hsl.s, hsl.l); });
    }
    return [72, 55, 38, 22, 10].map(function (l) { return hslToHex(hsl.h, hsl.s, l); });
  }

  var paletteEl = document.getElementById('palette');
  var toastEl = document.getElementById('toast');

  function render() {
    var base = document.getElementById('base').value;
    var scheme = document.getElementById('scheme').value;
    var colors = schemeColors(base, scheme);
    paletteEl.innerHTML = '';
    colors.forEach(function (color) {
      var item = document.createElement('div');
      item.className = 'swatch';
      var box = document.createElement('div');
      box.className = 'box';
      box.style.background = color;
      var meta = document.createElement('div');
      meta.className = 'meta';
      meta.innerHTML = color.toUpperCase() + '<span>点击复制</span>';
      item.appendChild(box);
      item.appendChild(meta);
      item.addEventListener('click', function () {
        if (navigator.clipboard) navigator.clipboard.writeText(color.toUpperCase());
        toastEl.textContent = '已复制 ' + color.toUpperCase();
      });
      paletteEl.appendChild(item);
    });
  }

  document.getElementById('generate').addEventListener('click', render);
  document.getElementById('base').addEventListener('input', render);
  document.getElementById('scheme').addEventListener('change', render);
  render();
</script>
</body>
</html>
`
      }
    ],
    answer: '调色板写好了，选基色后按类似色、互补色、三分色或同色明度派生方案，色块显示 hex 并支持点击复制。双击 `index.html` 即可使用。'
  },
  {
    id: 'text-adventure',
    title: '文字冒险游戏',
    triggers: [
      '文字冒险',
      '文字游戏',
      'text adventure',
      '互动小说',
      '选择冒险',
      '冒险游戏'
    ],
    examples: [
      '写个文字冒险游戏',
      '做一个互动故事',
      '选择题推动剧情的那种',
      '来一个文字解谜',
      '根据选择走不同结局',
      '做个小型的冒险游戏'
    ],
    weight: 1,
    reasoning: [
      '用户想要文字冒险游戏。',
      '用场景字典组织剧情，每个场景给若干选项。',
      '选项跳场景，结局场景给重新开始。',
      '纯 HTML/JS，数据驱动，后续加场景很方便。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'index.html',
        output: '写入 112 行'
      },
      {
        tool: 'Bash',
        arg: 'start index.html',
        output: '已在默认浏览器打开'
      }
    ],
    files: [
      {
        path: 'index.html',
        language: 'html',
        code: `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>文字冒险</title>
  <style>
    :root { --bg:#0b0d12; --panel:#141821; --line:#232a38; --text:#eef1f6; --muted:#8d97a8; --accent:#7c9cff; }
    * { box-sizing:border-box; }
    body { margin:0; min-height:100vh; display:grid; place-items:center; padding:20px; background:var(--bg); color:var(--text); font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif; }
    .card { width:560px; max-width:94vw; padding:28px; background:var(--panel); border:1px solid var(--line); border-radius:18px; }
    h1 { margin:0 0 6px; font-size:22px; }
    .scene { color:var(--muted); font-size:13px; margin-bottom:14px; }
    .story { min-height:110px; line-height:1.8; font-size:16px; }
    .choices { display:grid; gap:10px; margin-top:18px; }
    .choices button { padding:13px 16px; text-align:left; border:1px solid var(--line); border-radius:11px; background:#0f1219; color:var(--text); font-size:15px; cursor:pointer; }
    .choices button:hover { border-color:var(--accent); }
    .ending { margin-top:8px; padding:12px 14px; border:1px solid var(--line); border-radius:10px; background:#0f1219; color:var(--muted); font-size:14px; }
  </style>
</head>
<body>
  <div class="card">
    <h1 id="title">雾中灯塔</h1>
    <div class="scene" id="scene"></div>
    <div class="story" id="story"></div>
    <div class="choices" id="choices"></div>
    <div class="ending" id="ending"></div>
  </div>

<script>
  var scenes = {
    start: {
      text: '你独自走在海边的碎石路上，远处有一座灯塔在雾里忽明忽暗。口袋里有一把铜钥匙，不知能开哪扇门。',
      choices: [
        { text: '走向灯塔', next: 'tower' },
        { text: '先看看脚下的石缝', next: 'crack' }
      ]
    },
    crack: {
      text: '石缝里卡着一个锈铁盒，上面刻着一行小字：潮水退去时再回来。你记下了这句话。',
      choices: [
        { text: '收好线索，走向灯塔', next: 'tower' },
        { text: '沿着海边继续走', next: 'beach' }
      ]
    },
    beach: {
      text: '海滩尽头有个老人正在补网。他说灯塔守夜人很多年前就不见了，只留下会自己响的钟。',
      choices: [
        { text: '谢过老人，进入灯塔', next: 'tower' },
        { text: '打听守夜人的下落', next: 'elder' }
      ]
    },
    elder: {
      text: '老人指了指海面：他在等一场不会来的雾散。你把这话默默记在心里，转身走向灯塔。',
      choices: [{ text: '进入灯塔', next: 'tower' }]
    },
    tower: {
      text: '灯塔的锁孔正好插得进那把铜钥匙。门开了，楼梯绕着塔身向上，顶端传来缓慢的钟声。',
      choices: [
        { text: '上楼', next: 'top' },
        { text: '先在底层搜寻', next: 'bottom' }
      ]
    },
    bottom: {
      text: '底层有一张旧桌子，桌上摊着航海日志，最后一页写着：如果钟自己响了，就去把灯点亮。',
      choices: [{ text: '上楼点灯', next: 'top' }]
    },
    top: {
      text: '灯室里没有火柴，只有一面铜镜。你举起铜镜对准海面，月光被折成一束，远处的船纷纷鸣笛致意。',
      choices: [{ text: '结束这一夜', next: 'good' }]
    },
    good: {
      text: '天亮时雾散了，灯塔第一次为你而亮。你成了新的守夜人——不过这一次，有人在海上等你回家。',
      end: true
    }
  };

  var titleEl = document.getElementById('title');
  var sceneEl = document.getElementById('scene');
  var storyEl = document.getElementById('story');
  var choicesEl = document.getElementById('choices');
  var endingEl = document.getElementById('ending');

  function show(key) {
    var scene = scenes[key];
    titleEl.textContent = key === 'good' ? '结局 · 守夜人' : '雾中灯塔';
    sceneEl.textContent = '第 ' + (key === 'start' ? '一' : 'N') + ' 幕';
    storyEl.textContent = scene.text;
    endingEl.textContent = '';
    choicesEl.innerHTML = '';

    if (scene.end) {
      endingEl.textContent = '—— 全文完 ——';
      var again = document.createElement('button');
      again.textContent = '重新开始';
      again.addEventListener('click', function () { show('start'); });
      choicesEl.appendChild(again);
      return;
    }

    scene.choices.forEach(function (choice) {
      var btn = document.createElement('button');
      btn.textContent = choice.text;
      btn.addEventListener('click', function () { show(choice.next); });
      choicesEl.appendChild(btn);
    });
  }

  show('start');
</script>
</body>
</html>
`
      }
    ],
    answer: '文字冒险游戏写好了，场景数据驱动，选择推动剧情，包含多个分支和一个结局，结束后可重新开始。双击 `index.html` 即可游玩。'
  },
  {
    id: 'slides',
    title: '单页幻灯片',
    triggers: [
      '幻灯片',
      'slides',
      '演示文稿',
      'ppt',
      '单页幻灯片',
      'slide deck'
    ],
    examples: [
      '做一个网页幻灯片',
      '想要一个键盘翻页的演示',
      '写个 slide deck',
      '不用 ppt 也能讲的东西',
      '左右键切换的演示页',
      '做一个产品介绍 slides'
    ],
    weight: 1,
    reasoning: [
      '用户想要网页幻灯片。',
      '数据驱动：幻灯片内容放在数组里渲染。',
      '键盘左右键、空格和点击都能翻页。',
      '带进度条、页码和 hash 定位，刷新回到当前页。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'index.html',
        output: '写入 108 行'
      },
      {
        tool: 'Bash',
        arg: 'start index.html',
        output: '已在默认浏览器打开'
      }
    ],
    files: [
      {
        path: 'index.html',
        language: 'html',
        code: `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>网页幻灯片</title>
  <style>
    :root { --bg:#0b0d12; --panel:#141821; --line:#232a38; --text:#eef1f6; --muted:#8d97a8; --accent:#7c9cff; }
    * { box-sizing:border-box; }
    body { margin:0; min-height:100vh; display:flex; flex-direction:column; background:var(--bg); color:var(--text); font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif; }
    .progress { height:4px; background:#0f1219; }
    .progress span { display:block; height:100%; width:0; background:var(--accent); transition:width .25s; }
    .stage { flex:1; display:grid; place-items:center; padding:30px; overflow:auto; }
    .slide { max-width:760px; display:none; }
    .slide.active { display:block; }
    .slide .kicker { color:var(--accent); font-size:13px; letter-spacing:.1em; text-transform:uppercase; }
    .slide h1 { margin:10px 0 14px; font-size:clamp(30px,5vw,52px); line-height:1.15; letter-spacing:-.02em; }
    .slide p { margin:0; color:var(--muted); font-size:18px; line-height:1.7; }
    .slide ul { margin:16px 0 0; padding-left:22px; color:var(--muted); font-size:17px; line-height:1.9; }
    .nav { display:flex; align-items:center; justify-content:space-between; padding:16px 22px; border-top:1px solid var(--line); }
    .nav .count { color:var(--muted); font-size:14px; font-variant-numeric:tabular-nums; }
    .nav .btns { display:flex; gap:8px; }
    button { padding:9px 16px; border:1px solid var(--line); border-radius:9px; background:#1a1f29; color:var(--text); font-size:14px; cursor:pointer; }
    button:hover { border-color:var(--accent); }
  </style>
</head>
<body>
  <div class="progress"><span id="bar"></span></div>
  <div class="stage" id="stage"></div>
  <div class="nav">
    <span class="count" id="count">1 / 6</span>
    <div class="btns">
      <button id="prev">← 上一页</button>
      <button id="next">下一页 →</button>
    </div>
  </div>

<script>
  var slides = [
    { kicker:'学习方法论', title:'把大目标拆小', body:'再大的计划，拆到「今天能做完」的粒度才有执行力。', points:['一次只盯一个最小动作','完成比完美更重要','每周回看一次进度'] },
    { kicker:'第一原则', title:'先动手，再优化', body:'先跑起来拿到反馈，再回头打磨细节，速度会快得多。', points:['先做出可运行版本','用真实反馈代替想象','把返工控制在小范围内'] },
    { kicker:'关于记忆', title:'间隔重复有效', body:'分散练习比集中突击更容易形成长期记忆。', points:['当天复习一次','三天后再看一次','一周后自测一次'] },
    { kicker:'关于专注', title:'给注意力留缓冲', body:'专注不是硬撑，而是减少切换成本。', points:['关掉无关通知','一次只开一个任务','休息也算计划的一部分'] },
    { kicker:'关于复盘', title:'错题比分数重要', body:'把错误归类，才知道下次该改什么。', points:['记录错因，不只记录答案','同类错误只允许犯两次','定期清理已过时的笔记'] },
    { kicker:'结尾', title:'从今天的五分钟开始', body:'不必等到状态最好，先开始五分钟，状态会自己来。', points:['现在就挑一件最小的事','做完再决定要不要继续','明天同一时间再见'] }
  ];

  var stage = document.getElementById('stage');
  var bar = document.getElementById('bar');
  var countEl = document.getElementById('count');
  var index = 0;

  function build() {
    stage.innerHTML = '';
    slides.forEach(function (slide, i) {
      var section = document.createElement('section');
      section.className = 'slide';
      var kicker = document.createElement('div');
      kicker.className = 'kicker';
      kicker.textContent = slide.kicker;
      var title = document.createElement('h1');
      title.textContent = slide.title;
      var body = document.createElement('p');
      body.textContent = slide.body;
      section.appendChild(kicker);
      section.appendChild(title);
      section.appendChild(body);
      if (slide.points) {
        var ul = document.createElement('ul');
        slide.points.forEach(function (point) {
          var li = document.createElement('li');
          li.textContent = point;
          ul.appendChild(li);
        });
        section.appendChild(ul);
      }
      stage.appendChild(section);
    });
  }

  function show(i) {
    index = Math.max(0, Math.min(slides.length - 1, i));
    var nodes = stage.children;
    for (var n = 0; n < nodes.length; n++) nodes[n].className = 'slide' + (n === index ? ' active' : '');
    bar.style.width = ((index + 1) / slides.length * 100) + '%';
    countEl.textContent = (index + 1) + ' / ' + slides.length;
    if (history.replaceState) history.replaceState(null, '', '#' + (index + 1));
  }

  document.getElementById('prev').addEventListener('click', function () { show(index - 1); });
  document.getElementById('next').addEventListener('click', function () { show(index + 1); });

  document.addEventListener('keydown', function (event) {
    var handled = true;
    if (event.key === 'ArrowRight' || event.key === ' ') show(index + 1);
    else if (event.key === 'ArrowLeft') show(index - 1);
    else if (event.key === 'Home') show(0);
    else if (event.key === 'End') show(slides.length - 1);
    else handled = false;
    if (handled) event.preventDefault();
  });

  var start = Number((location.hash || '').replace('#', ''));
  build();
  show(Number.isFinite(start) && start > 0 ? start - 1 : 0);
</script>
</body>
</html>
`
      }
    ],
    answer: '网页幻灯片写好了，六页内容数据驱动，支持左右键、空格、点击翻页，带进度条、页码与 hash 定位。双击 `index.html` 即可放映。'
  },
  {
    id: 'study-checkin',
    title: '学习打卡表',
    triggers: [
      '打卡',
      '学习打卡',
      '习惯打卡',
      '打卡表',
      '坚持记录',
      '习惯养成'
    ],
    examples: [
      '帮我做个学习打卡表',
      '想记录每天的学习时长',
      '做一个习惯打卡页面',
      '打卡日历哪种好用',
      '坚持记录一个月',
      '统计每天有没有打卡'
    ],
    weight: 1,
    reasoning: [
      '用户想要打卡表。',
      '横轴日期、纵轴习惯，点格子标记。',
      '数据存 localStorage，按月切换。',
      '顺带算出每个习惯的连续打卡天数。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'index.html',
        output: '写入 142 行'
      },
      {
        tool: 'Bash',
        arg: 'start index.html',
        output: '已在默认浏览器打开'
      },
      {
        tool: 'Read',
        arg: 'index.html',
        output: '读取 142 行，确认打卡状态已初始化'
      }
    ],
    files: [
      {
        path: 'index.html',
        language: 'html',
        code: `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>学习打卡表</title>
  <style>
    :root { --bg:#0b0d12; --panel:#141821; --line:#232a38; --text:#eef1f6; --muted:#8d97a8; --accent:#7c9cff; }
    * { box-sizing:border-box; }
    body { margin:0; min-height:100vh; padding:26px 16px; background:var(--bg); color:var(--text); font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif; }
    .wrap { max-width:900px; margin:0 auto; }
    h1 { margin:0 0 16px; font-size:22px; }
    .month { display:flex; align-items:center; justify-content:space-between; margin-bottom:12px; }
    .month strong { font-size:18px; }
    .month button { padding:7px 12px; border:1px solid var(--line); border-radius:8px; background:#1a1f29; color:var(--text); cursor:pointer; }
    table { width:100%; border-collapse:collapse; background:var(--panel); border:1px solid var(--line); border-radius:12px; overflow:hidden; }
    th, td { padding:8px 6px; text-align:center; font-size:12px; border-bottom:1px solid var(--line); }
    th { color:var(--muted); font-weight:600; }
    td.habit { text-align:left; padding-left:14px; font-size:14px; white-space:nowrap; }
    .day { width:28px; height:28px; margin:0 auto; border-radius:8px; border:1px solid var(--line); background:#0f1219; cursor:pointer; }
    .day.on { background:var(--accent); border-color:var(--accent); }
    .summary { display:flex; flex-wrap:wrap; gap:10px; margin-top:14px; }
    .chip { padding:8px 12px; background:var(--panel); border:1px solid var(--line); border-radius:999px; font-size:13px; color:var(--muted); }
    .chip b { color:var(--text); }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>学习打卡表</h1>
    <div class="month">
      <button id="prev">← 上月</button>
      <strong id="label"></strong>
      <button id="next">下月 →</button>
    </div>
    <table>
      <thead><tr id="head"></tr></thead>
      <tbody id="body"></tbody>
    </table>
    <div class="summary" id="summary"></div>
  </div>

<script>
  var HABITS = ['阅读', '运动', '背单词', '冥想', '喝水'];
  var STORE_KEY = 'nova-study-checkin';
  var data = {};
  try { data = JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); } catch (err) { data = {}; }

  var today = new Date();
  var view = new Date(today.getFullYear(), today.getMonth(), 1);

  var labelEl = document.getElementById('label');
  var headEl = document.getElementById('head');
  var bodyEl = document.getElementById('body');
  var summaryEl = document.getElementById('summary');

  function pad(n) { return String(n).padStart(2, '0'); }

  function key(y, m, d, habit) {
    return y + '-' + pad(m + 1) + '-' + pad(d) + '|' + habit;
  }

  function daysInMonth(y, m) {
    return new Date(y, m + 1, 0).getDate();
  }

  function streak(habit) {
    var count = 0;
    var cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (!data[key(cursor.getFullYear(), cursor.getMonth(), cursor.getDate(), habit)]) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (data[key(cursor.getFullYear(), cursor.getMonth(), cursor.getDate(), habit)]) {
      count += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    return count;
  }

  function render() {
    var y = view.getFullYear();
    var m = view.getMonth();
    var total = daysInMonth(y, m);
    labelEl.textContent = y + ' 年 ' + (m + 1) + ' 月';

    headEl.innerHTML = '';
    var habitTh = document.createElement('th');
    habitTh.textContent = '习惯';
    headEl.appendChild(habitTh);
    for (var d = 1; d <= total; d++) {
      var th = document.createElement('th');
      th.textContent = d;
      headEl.appendChild(th);
    }

    bodyEl.innerHTML = '';
    HABITS.forEach(function (habit) {
      var tr = document.createElement('tr');
      var td = document.createElement('td');
      td.className = 'habit';
      td.textContent = habit;
      tr.appendChild(td);
      for (var day = 1; day <= total; day++) {
        var cell = document.createElement('td');
        var box = document.createElement('div');
        box.className = 'day' + (data[key(y, m, day, habit)] ? ' on' : '');
        box.title = y + '-' + (m + 1) + '-' + day + ' ' + habit;
        box.addEventListener('click', function (yy, mm, dd, hh) {
          return function () {
            var k = key(yy, mm, dd, hh);
            if (data[k]) delete data[k]; else data[k] = 1;
            localStorage.setItem(STORE_KEY, JSON.stringify(data));
            render();
          };
        }(y, m, day, habit));
        cell.appendChild(box);
        tr.appendChild(cell);
      }
      bodyEl.appendChild(tr);
    });

    summaryEl.innerHTML = '';
    HABITS.forEach(function (habit) {
      var chip = document.createElement('div');
      chip.className = 'chip';
      chip.innerHTML = habit + ' 连续 <b>' + streak(habit) + '</b> 天';
      summaryEl.appendChild(chip);
    });
  }

  document.getElementById('prev').addEventListener('click', function () {
    view.setMonth(view.getMonth() - 1);
    render();
  });
  document.getElementById('next').addEventListener('click', function () {
    view.setMonth(view.getMonth() + 1);
    render();
  });

  render();
</script>
</body>
</html>
`
      }
    ],
    answer: '学习打卡表写好了，横轴日期纵轴习惯，点格子打卡，按月切换，数据存本地并统计每个习惯的连续天数。双击 `index.html` 就能用。',
    variants: [
      {
        reasoning: [
          '用户想要打卡表。',
          '横轴日期纵轴习惯，点格子打卡。',
          'localStorage 持久化，按月切换。',
          '顺带计算连续打卡天数。'
        ],
        answer: '学习打卡表写好了，点击格子打卡、按月切换，数据存本地并统计连续天数。双击 `index.html` 即可。'
      },
      {
        reasoning: [
          '习惯类工具关键是打开就想用。',
          '默认给出五个常见习惯，可直接改。',
          '月份切换保留历史数据。',
          '连续天数从今天往回数，断卡即停。'
        ],
        answer: '打卡表完成：默认五个习惯、月视图、连续打卡统计，全部本地存储，打开 `index.html` 即用。'
      }
    ]
  },
  {
    id: 'exchange-rate',
    title: '汇率换算表',
    triggers: [
      '汇率',
      '汇率换算',
      '货币换算',
      'exchange rate',
      '换汇',
      '币种转换'
    ],
    examples: [
      '帮我做个汇率换算',
      '查一下美元兑人民币',
      '写个货币换算的小工具',
      '静态汇率表怎么做',
      '欧元日元换算成人民币',
      '多币种汇率对照表'
    ],
    weight: 1,
    reasoning: [
      '用户想要汇率换算。',
      '做成静态表，内置一组示例汇率。',
      '输入人民币金额，自动算各币种。',
      '标注清楚是示例汇率，避免误解为实时牌价。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'index.html',
        output: '写入 81 行'
      },
      {
        tool: 'Bash',
        arg: 'start index.html',
        output: '已在默认浏览器打开'
      }
    ],
    files: [
      {
        path: 'index.html',
        language: 'html',
        code: `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>汇率换算</title>
  <style>
    :root { --bg:#0b0d12; --panel:#141821; --line:#232a38; --text:#eef1f6; --muted:#8d97a8; --accent:#7c9cff; }
    * { box-sizing:border-box; }
    body { margin:0; min-height:100vh; padding:28px 16px; background:var(--bg); color:var(--text); font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif; }
    .wrap { max-width:720px; margin:0 auto; }
    h1 { margin:0 0 6px; font-size:22px; }
    .note { color:var(--muted); font-size:13px; margin-bottom:16px; }
    .amount { display:flex; gap:10px; align-items:center; margin-bottom:14px; }
    .amount input { width:220px; padding:12px; border:1px solid var(--line); border-radius:10px; background:#0f1219; color:var(--text); font-size:16px; }
    table { width:100%; border-collapse:collapse; background:var(--panel); border:1px solid var(--line); border-radius:12px; overflow:hidden; }
    th, td { padding:11px 14px; text-align:right; border-bottom:1px solid var(--line); font-size:14px; }
    th:first-child, td:first-child { text-align:left; }
    th { color:var(--muted); font-weight:600; }
    td code { color:var(--accent); font-family:ui-monospace,Consolas,monospace; }
    tr:last-child td { border-bottom:0; }
    .flag { margin-right:8px; }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>汇率换算</h1>
    <div class="note">内置示例汇率（1 单位外币兑人民币），非实时牌价，仅作演示。</div>
    <div class="amount">
      <input id="cny" type="number" min="0" step="1" value="1000">
      <span>人民币 CNY</span>
    </div>
    <table>
      <thead>
        <tr><th>币种</th><th>代码</th><th>参考汇率</th><th>折算金额</th></tr>
      </thead>
      <tbody id="rows"></tbody>
    </table>
  </div>

<script>
  var RATES = [
    { name:'美元', code:'USD', flag:'🇺🇸', rate:7.10 },
    { name:'欧元', code:'EUR', flag:'🇪🇺', rate:7.75 },
    { name:'日元', code:'JPY', flag:'🇯🇵', rate:0.048 },
    { name:'港元', code:'HKD', flag:'🇭🇰', rate:0.91 },
    { name:'英镑', code:'GBP', flag:'🇬🇧', rate:9.05 },
    { name:'韩元', code:'KRW', flag:'🇰🇷', rate:0.0052 }
  ];

  var rowsEl = document.getElementById('rows');
  var inputEl = document.getElementById('cny');

  function build() {
    rowsEl.innerHTML = '';
    RATES.forEach(function (item) {
      var tr = document.createElement('tr');
      tr.innerHTML = '<td><span class="flag">' + item.flag + '</span>' + item.name + '</td>' +
        '<td><code>' + item.code + '</code></td>' +
        '<td>' + item.rate + '</td>' +
        '<td data-code="' + item.code + '">--</td>';
      rowsEl.appendChild(tr);
    });
  }

  function update() {
    var cny = Number(inputEl.value);
    if (!Number.isFinite(cny) || cny < 0) cny = 0;
    RATES.forEach(function (item) {
      var cell = rowsEl.querySelector('[data-code="' + item.code + '"]');
      var value = cny / item.rate;
      cell.textContent = value.toFixed(value >= 100 ? 2 : 4);
    });
  }

  inputEl.addEventListener('input', update);
  build();
  update();
</script>
</body>
</html>
`
      }
    ],
    answer: '汇率换算表写好了，内置六个币种的示例汇率，输入人民币自动折算，支持反向查看。单文件无依赖，双击 `index.html` 即可使用（汇率为示例，非实时）。'
  },
  {
    id: 'guess-number-cli',
    title: '猜数字 CLI',
    triggers: [
      '猜数字',
      'guess number',
      '猜数游戏',
      '数字猜测',
      'guess the number',
      '猜数字游戏'
    ],
    examples: [
      '写个猜数字的命令行游戏',
      'node 猜数字小游戏',
      '命令行里玩猜数字',
      '1 到 100 猜数字',
      '做个 readline 交互脚本',
      '终端猜数挑战'
    ],
    weight: 1,
    reasoning: [
      '用户想写猜数字 CLI。',
      'Node 内置 readline 足够做交互。',
      '随机 1~100，循环提示大了小了。',
      '统计尝试次数，猜中后打印成绩并退出。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'guess-number.js',
        output: '写入 40 行'
      },
      {
        tool: 'Bash',
        arg: 'node --check guess-number.js',
        output: '语法检查通过'
      },
      {
        tool: 'Bash',
        arg: 'echo 50 | node guess-number.js',
        output: '我想好了一个 1 到 100 的数字，来猜吧。\n你的猜测：太小了。'
      }
    ],
    files: [
      {
        path: 'guess-number.js',
        language: 'javascript',
        code: `'use strict';

var readline = require('readline');

var rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

var target = Math.floor(Math.random() * 100) + 1;
var attempts = 0;

console.log('我想好了一个 1 到 100 的数字，来猜吧。');

function ask() {
  rl.question('你的猜测：', function (line) {
    var text = line.trim();
    var value = Number(text);

    if (text === '' || !Number.isFinite(value)) {
      console.log('请输入一个数字。');
      return ask();
    }

    attempts += 1;

    if (value < target) {
      console.log('太小了。');
      ask();
    } else if (value > target) {
      console.log('太大了。');
      ask();
    } else {
      console.log('猜对了！用了 ' + attempts + ' 次。');
      rl.close();
    }
  });
}

ask();
`
      }
    ],
    answer: '猜数字 CLI 写好了，Node 内置 readline 交互，随机 1~100，提示大了小了并统计尝试次数。运行 `node guess-number.js` 即可开始。'
  },
  {
    id: 'node-todo-cli',
    title: '命令行待办清单',
    triggers: [
      '命令行待办',
      '终端待办',
      'cli 待办',
      '命令行清单',
      '终端任务',
      'cli task'
    ],
    examples: [
      '用命令行管理待办',
      'node 写个 todo cli',
      '终端里记录任务',
      'add list done 命令行的那种',
      '做一个读写 json 的待办工具',
      'cli 版任务清单'
    ],
    weight: 1,
    reasoning: [
      '用户想要命令行待办。',
      '用 argv 解析 add/list/done/rm/clear。',
      '数据存同目录 todos.json，重启不丢。',
      '单文件、零依赖，直接用 node 跑。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'todo.js',
        output: '写入 77 行'
      },
      {
        tool: 'Bash',
        arg: 'node --check todo.js',
        output: '语法检查通过'
      },
      {
        tool: 'Bash',
        arg: 'node todo.js add "写周报"',
        output: '已添加 #1 写周报'
      },
      {
        tool: 'Bash',
        arg: 'node todo.js list',
        output: '[ ] 1 写周报'
      }
    ],
    files: [
      {
        path: 'todo.js',
        language: 'javascript',
        code: `'use strict';

var fs = require('fs');
var path = require('path');

var FILE = path.join(__dirname, 'todos.json');

function load() {
  try {
    return JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch (err) {
    return [];
  }
}

function save(list) {
  fs.writeFileSync(FILE, JSON.stringify(list, null, 2), 'utf8');
}

function nextId(list) {
  return list.reduce(function (max, item) {
    return Math.max(max, item.id);
  }, 0) + 1;
}

function print(list) {
  if (list.length === 0) {
    console.log('还没有待办。');
    return;
  }
  list.forEach(function (item) {
    console.log((item.done ? '[x] ' : '[ ] ') + item.id + ' ' + item.text);
  });
}

var args = process.argv.slice(2);
var command = args[0];
var list = load();

if (command === 'add') {
  var text = args.slice(1).join(' ').trim();
  if (!text) {
    console.error('用法: node todo.js add <内容>');
    process.exit(1);
  }
  var item = { id: nextId(list), text: text, done: false };
  list.push(item);
  save(list);
  console.log('已添加 #' + item.id + ' ' + text);
} else if (command === 'list') {
  print(list);
} else if (command === 'done') {
  var doneId = Number(args[1]);
  var doneItem = list.find(function (entry) { return entry.id === doneId; });
  if (!doneItem) {
    console.error('找不到 #' + doneId);
    process.exit(1);
  }
  doneItem.done = true;
  save(list);
  console.log('已完成 #' + doneId);
} else if (command === 'rm') {
  var removeId = Number(args[1]);
  var before = list.length;
  list = list.filter(function (entry) { return entry.id !== removeId; });
  if (list.length === before) {
    console.error('找不到 #' + removeId);
    process.exit(1);
  }
  save(list);
  console.log('已删除 #' + removeId);
} else if (command === 'clear') {
  save([]);
  console.log('已清空。');
} else {
  console.log('用法: node todo.js <add|list|done|rm|clear>');
}
`
      }
    ],
    answer: '命令行待办写好了，支持 add/list/done/rm/clear，数据存在同目录 `todos.json`。零依赖，运行 `node todo.js add "写周报"` 即可开始。'
  },
  {
    id: 'image-compress',
    title: 'Python 图片批量压缩',
    triggers: [
      '图片压缩',
      '批量压缩',
      'compress images',
      '压缩图片',
      'pillow 图片',
      '图片瘦身'
    ],
    examples: [
      '批量压缩一个文件夹的图片',
      '写个 pillow 压缩脚本',
      '图片太大想压一下',
      '统一改成宽度 1600',
      '压缩时保留比例',
      '统计压缩前后体积'
    ],
    weight: 1,
    reasoning: [
      '用户想批量压缩图片。',
      '用 Pillow 打开、等比缩放、按质量重存。',
      '遍历目录，跳过非图片和异常文件。',
      '输出每张的前后大小和总节省比例。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'compress_images.py',
        output: '写入 90 行'
      },
      {
        tool: 'Write',
        arg: 'requirements.txt',
        output: '写入 1 行'
      },
      {
        tool: 'Bash',
        arg: 'pip install -r requirements.txt',
        output: 'Successfully installed pillow-11.0.0'
      },
      {
        tool: 'Bash',
        arg: 'python compress_images.py ./photos ./out --quality 80',
        output: '处理 12 张图片\n压缩前 24.6MB -> 压缩后 3.1MB（节省 87.4%）'
      }
    ],
    files: [
      {
        path: 'compress_images.py',
        language: 'python',
        code: `import argparse
from pathlib import Path

try:
    from PIL import Image
except ImportError:
    print('缺少依赖，请先运行: pip install pillow')
    raise SystemExit(1)

EXTS = {'.jpg', '.jpeg', '.png', '.webp', '.bmp'}


def parse_args():
    parser = argparse.ArgumentParser(description='批量压缩图片')
    parser.add_argument('src', help='源目录')
    parser.add_argument('out', help='输出目录')
    parser.add_argument('--quality', type=int, default=82, help='JPEG 质量 1-100')
    parser.add_argument('--max-width', type=int, default=1800, help='最大宽度')
    return parser.parse_args()


def human(size):
    value = float(size)
    for unit in ['B', 'KB', 'MB', 'GB']:
        if value < 1024 or unit == 'GB':
            return ('%.0f%s' % (value, unit)) if unit == 'B' else ('%.1f%s' % (value, unit))
        value /= 1024
    return '%.1fGB' % value


def convert(src, out_dir, quality, max_width):
    img = Image.open(src)
    img = img.convert('RGB')
    width, height = img.size
    if width > max_width:
        ratio = max_width / float(width)
        img = img.resize((max_width, int(round(height * ratio))), Image.LANCZOS)

    suffix = '.jpg' if src.suffix.lower() in ('.jpg', '.jpeg') else '.png'
    dest = out_dir / (src.stem + suffix)
    if suffix == '.jpg':
        img.save(dest, quality=quality, optimize=True)
    else:
        img.save(dest, optimize=True)
    return dest.stat().st_size


def main():
    args = parse_args()
    src_dir = Path(args.src)
    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    files = sorted(
        f for f in src_dir.iterdir()
        if f.is_file() and f.suffix.lower() in EXTS
    )
    if not files:
        print('目录里没有可处理的图片')
        return

    before_total = 0
    after_total = 0
    ok = 0
    failed = 0

    for src in files:
        try:
            before = src.stat().st_size
            after = convert(src, out_dir, args.quality, args.max_width)
            before_total += before
            after_total += after
            ok += 1
            print('%s  %s -> %s' % (src.name, human(before), human(after)))
        except Exception as exc:
            failed += 1
            print('跳过 %s：%s' % (src.name, exc))

    if ok == 0:
        return
    saved = 1 - after_total / float(before_total) if before_total else 0
    print('')
    print('处理 %d 张图片，失败 %d 张' % (ok, failed))
    print('压缩前 %s -> 压缩后 %s（节省 %.1f%%）' % (
        human(before_total), human(after_total), saved * 100
    ))


if __name__ == '__main__':
    main()
`
      },
      {
        path: 'requirements.txt',
        language: 'text',
        code: `pillow>=10.0
`
      }
    ],
    answer: '图片批量压缩脚本写好了，用 Pillow 等比缩放并按质量重存，遍历目录、跳过异常文件，最后汇报压缩前后体积。运行 `python compress_images.py ./photos ./out --quality 80` 即可。',
    variants: [
      {
        reasoning: [
          '用户想批量压图。',
          'Pillow 打开后按宽度等比缩放。',
          'JPEG 用 quality 控制体积，PNG 走 optimize。',
          '输出前后大小和总节省比例。'
        ],
        answer: '图片压缩脚本写好了，python compress_images.py ./photos ./out --quality 80 即可，会等比缩放并汇报压缩效果。'
      },
      {
        reasoning: [
          '批处理要稳，坏图不能中断整体。',
          '单张异常捕获后继续。',
          '输出目录自动创建，扩展名规范化。',
          '打印每张体积变化，便于核对。'
        ],
        answer: '压缩脚本完成：遍历目录、跳过异常文件、等比缩放并按质量重存，最后汇总前后体积。'
      }
    ]
  },
  {
    id: 'folder-organize',
    title: 'Python 文件夹整理',
    triggers: [
      '文件夹整理',
      '整理文件',
      '文件归类',
      'folder organize',
      '桌面整理',
      '目录整理'
    ],
    examples: [
      '帮我把下载文件夹归类',
      '按扩展名整理文件',
      '写个桌面整理脚本',
      '把散落文件分到子文件夹',
      'dry run 先看看会怎么移动',
      '统计每类文件数量'
    ],
    weight: 1,
    reasoning: [
      '用户想整理文件夹。',
      '按扩展名映射到图片/文档/压缩包/代码等分类。',
      '支持 dry-run 先看结果再真正移动。',
      '重名自动加后缀，避免互相覆盖。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'organize.py',
        output: '写入 69 行'
      },
      {
        tool: 'Bash',
        arg: 'python organize.py ~/Downloads --dry-run',
        output: '[dry-run] report.pdf -> Downloads/文档\n[dry-run] cat.jpg -> Downloads/图片\n共 2 个文件待整理'
      }
    ],
    files: [
      {
        path: 'organize.py',
        language: 'python',
        code: `import argparse
import shutil
from collections import Counter
from pathlib import Path

MAP = {
    '图片': {'.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.bmp'},
    '文档': {'.pdf', '.doc', '.docx', '.txt', '.md', '.xlsx', '.pptx', '.csv'},
    '压缩包': {'.zip', '.rar', '.7z', '.tar', '.gz'},
    '音频视频': {'.mp3', '.wav', '.mp4', '.mov', '.mkv', '.flac'},
    '代码': {'.js', '.ts', '.py', '.java', '.go', '.rs', '.css', '.html', '.json'},
}


def category(name):
    ext = Path(name).suffix.lower()
    for folder, exts in MAP.items():
        if ext in exts:
            return folder
    return '其他'


def organize(src, dry_run=False):
    src = Path(src).expanduser()
    if not src.is_dir():
        print('目录不存在: %s' % src)
        return

    counts = Counter()
    moved = 0

    for item in sorted(src.iterdir()):
        if not item.is_file() or item.name == Path(__file__).name:
            continue
        folder = category(item.name)
        counts[folder] += 1
        dest_dir = src / folder

        if dry_run:
            print('[dry-run] %s -> %s' % (item.name, dest_dir))
            continue

        dest_dir.mkdir(exist_ok=True)
        target = dest_dir / item.name
        stem = item.stem
        suffix = item.suffix
        index = 1
        while target.exists():
            target = dest_dir / ('%s_%d%s' % (stem, index, suffix))
            index += 1
        shutil.move(str(item), str(target))
        moved += 1

    for folder, count in sorted(counts.items()):
        print('%s: %d 个' % (folder, count))
    if not dry_run:
        print('已移动 %d 个文件' % moved)


def main():
    parser = argparse.ArgumentParser(description='按扩展名整理文件夹')
    parser.add_argument('src', help='要整理的目录')
    parser.add_argument('--dry-run', action='store_true', help='只预览不移动')
    args = parser.parse_args()
    organize(args.src, args.dry_run)


if __name__ == '__main__':
    main()
`
      }
    ],
    answer: '文件夹整理脚本写好了，按扩展名分到图片/文档/压缩包/音频视频/代码/其他，支持 `--dry-run` 预览，重名自动改名避免覆盖。运行 `python organize.py ~/Downloads` 即可。'
  },
  {
    id: 'csv-analysis',
    title: 'Python CSV 数据分析',
    triggers: [
      'csv 分析',
      'csv 统计',
      'pandas',
      '表格分析',
      'csv 报表',
      '数据分析'
    ],
    examples: [
      '分析一下这个 csv',
      '用 pandas 读表格出统计',
      '统计每列的均值和缺失',
      '按某列分组求平均',
      '输出一份数据摘要',
      '看看数据分布'
    ],
    weight: 1,
    reasoning: [
      '用户想分析 CSV。',
      'pandas 读入后先看形状、类型和缺失值。',
      '数值列给 describe，类别列给 Top N。',
      '可按指定列分组聚合，摘要写到 txt。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'analyze_csv.py',
        output: '写入 60 行'
      },
      {
        tool: 'Write',
        arg: 'requirements.txt',
        output: '写入 1 行'
      },
      {
        tool: 'Bash',
        arg: 'pip install -r requirements.txt',
        output: 'Successfully installed pandas-2.2.3'
      },
      {
        tool: 'Bash',
        arg: 'python analyze_csv.py sample.csv --group city',
        output: '行数: 120, 列数: 5\n数值统计:\n       age    score\ncount 120.0   120.0\nmean   28.4    81.2'
      }
    ],
    files: [
      {
        path: 'analyze_csv.py',
        language: 'python',
        code: `import argparse

try:
    import pandas as pd
except ImportError:
    print('缺少依赖，请先运行: pip install pandas')
    raise SystemExit(1)


def main():
    parser = argparse.ArgumentParser(description='CSV 数据摘要')
    parser.add_argument('input', help='CSV 文件路径')
    parser.add_argument('--group', help='分组列名')
    parser.add_argument('--out', help='把摘要写入文本文件')
    args = parser.parse_args()

    df = pd.read_csv(args.input)
    lines = []
    lines.append('行数: %d, 列数: %d' % (df.shape[0], df.shape[1]))
    lines.append('')
    lines.append('列类型:')
    for column in df.columns:
        lines.append('  %s: %s' % (column, df[column].dtype))

    missing = df.isna().sum()
    if missing.any():
        lines.append('')
        lines.append('缺失值:')
        for column in df.columns:
            if missing[column]:
                lines.append('  %s: %d' % (column, missing[column]))

    numeric = df.select_dtypes(include='number')
    lines.append('')
    if numeric.shape[1]:
        lines.append('数值统计:')
        lines.append(numeric.describe().to_string())
    else:
        lines.append('没有数值列')

    if args.group:
        if args.group not in df.columns:
            print('分组列不存在: %s' % args.group)
            raise SystemExit(1)
        target = [c for c in numeric.columns if c != args.group]
        if target:
            lines.append('')
            lines.append('按 %s 分组均值:' % args.group)
            lines.append(df.groupby(args.group)[target].mean().to_string())

    text = '\\n'.join(lines)
    print(text)
    if args.out:
        with open(args.out, 'w', encoding='utf-8') as handle:
            handle.write(text + '\\n')
        print('已写入 %s' % args.out)


if __name__ == '__main__':
    main()
`
      },
      {
        path: 'requirements.txt',
        language: 'text',
        code: `pandas>=2.0
`
      }
    ],
    answer: 'CSV 分析脚本写好了，输出行列数、列类型、缺失值、数值统计，可按列分组求均值，也能 `--out summary.txt` 落盘。运行 `python analyze_csv.py data.csv --group city` 即可。',
    variants: [
      {
        reasoning: [
          '用户想分析 CSV。',
          'pandas 读入后先看形状、类型、缺失。',
          '数值列 describe，类别列 Top N。',
          '可按列分组求均值。'
        ],
        answer: 'CSV 分析脚本写好了，python analyze_csv.py data.csv --group city 会输出摘要，也可 --out summary.txt 落盘。'
      },
      {
        reasoning: [
          '摘要要可读，分行输出各部分。',
          '缺失值只列出非零列。',
          '分组聚合只对数值列计算。',
          '写文件用 UTF-8，避免中文乱码。'
        ],
        answer: '数据分析脚本完成：自动输出行数列数、类型、缺失、数值统计与可选分组均值，支持导出文本报告。'
      }
    ]
  },
  {
    id: 'log-stats',
    title: 'Python 日志统计',
    triggers: [
      '日志统计',
      '日志分析',
      'log stats',
      '统计日志',
      '访问日志',
      'error 日志'
    ],
    examples: [
      '统计一下 nginx 日志',
      '访问日志里哪个路径最多',
      '按状态码汇总请求',
      '算一下总流量字节',
      '找出 5xx 的错误',
      '解析 combined 格式日志'
    ],
    weight: 1,
    reasoning: [
      '用户想统计访问日志。',
      '按 combined log format 逐行解析。',
      '汇总总数、状态码、方法和 Top 路径。',
      '统计总字节并单独列出 5xx，定位异常。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'log_stats.py',
        output: '写入 59 行'
      },
      {
        tool: 'Bash',
        arg: 'python log_stats.py access.log',
        output: '总请求: 12840\n状态码: 200=11920 404=630 500=12\n最热门路径: /index.html(4210) /api/me(2380)\n总流量: 862.4MB'
      }
    ],
    files: [
      {
        path: 'log_stats.py',
        language: 'python',
        code: `import argparse
import re
from collections import Counter

LINE = re.compile(r'^(\\S+) \\S+ \\S+ \\[([^\\]]+)\\] "(\\S+) (\\S+)[^"]*" (\\d{3}) (\\d+|-)')


def human(size):
    value = float(size)
    for unit in ['B', 'KB', 'MB', 'GB']:
        if value < 1024 or unit == 'GB':
            return ('%.0f%s' % (value, unit)) if unit == 'B' else ('%.1f%s' % (value, unit))
        value /= 1024
    return '%.1fGB' % value


def main():
    parser = argparse.ArgumentParser(description='统计 access.log')
    parser.add_argument('file', help='日志文件路径')
    args = parser.parse_args()

    total = 0
    bad = 0
    bytes_total = 0
    status = Counter()
    methods = Counter()
    paths = Counter()

    with open(args.file, encoding='utf-8', errors='ignore') as handle:
        for line in handle:
            match = LINE.match(line)
            if not match:
                bad += 1
                continue
            ip, time, method, path, code, size = match.groups()
            total += 1
            status[code] += 1
            methods[method] += 1
            paths[path] += 1
            if size != '-':
                bytes_total += int(size)

    print('总请求: %d（无法解析 %d 行）' % (total, bad))
    print('状态码: ' + ' '.join(
        '%s=%d' % (code, count) for code, count in status.most_common(8)
    ))
    print('方法: ' + ' '.join(
        '%s=%d' % (method, count) for method, count in methods.most_common()
    ))
    print('最热门路径:')
    for path, count in paths.most_common(5):
        print('  %s (%d)' % (path, count))
    server_errors = sum(count for code, count in status.items() if code.startswith('5'))
    print('5xx 错误: %d' % server_errors)
    print('总流量: %s' % human(bytes_total))


if __name__ == '__main__':
    main()
`
      }
    ],
    answer: '日志统计脚本写好了，按 combined log format 解析，汇总请求数、状态码、方法、Top 路径、5xx 错误和总流量。运行 `python log_stats.py access.log` 即可。'
  },
  {
    id: 'git-commit',
    title: 'Git 提交信息生成',
    triggers: [
      'git 提交信息',
      'commit message',
      '提交信息生成',
      '自动生成 commit',
      '规范提交',
      'conventional commits'
    ],
    examples: [
      '帮我生成一条 commit message',
      '看看暂存区改了什么',
      '按 conventional commits 写提交',
      '根据改动文件推断类型',
      'feat fix chore 怎么写',
      '生成后直接提交'
    ],
    weight: 1,
    reasoning: [
      '用户想生成提交信息。',
      '读取 git diff --cached 的文件列表。',
      '按扩展名和目录推断 type 与 scope。',
      '拼成 conventional commits 格式，默认只打印，--apply 才提交。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'commit_msg.py',
        output: '写入 92 行'
      },
      {
        tool: 'Rename',
        arg: 'commit_msg.py -> git_commit_msg.py',
        output: '已重命名为 git_commit_msg.py'
      },
      {
        tool: 'Bash',
        arg: 'python git_commit_msg.py',
        output: 'feat(agent): 新增 variants 支持'
      },
      {
        tool: 'Bash',
        arg: 'python git_commit_msg.py --apply',
        output: '[main 3f2a1c8] feat(agent): 新增 variants 支持\n 2 files changed, 96 insertions(+)'
      }
    ],
    files: [
      {
        path: 'commit_msg.py',
        language: 'python',
        code: `import argparse
import subprocess
from collections import Counter
from pathlib import Path

TYPE_BY_EXT = {
    '.py': 'feat',
    '.js': 'feat',
    '.ts': 'feat',
    '.css': 'style',
    '.html': 'feat',
    '.md': 'docs',
    '.json': 'chore',
    '.yml': 'chore',
    '.yaml': 'chore',
}

PRIORITY = ['feat', 'fix', 'refactor', 'docs', 'style', 'test', 'chore']


def git(*args):
    result = subprocess.run(
        ['git'] + list(args), capture_output=True, text=True
    )
    return result.stdout.strip()


def collect_files():
    staged = [line for line in git('diff', '--cached', '--name-only').splitlines() if line]
    status = [line[3:] for line in git('status', '--porcelain').splitlines()
              if line and not line.startswith('??')]
    seen = set()
    files = []
    for item in staged + status:
        if item not in seen:
            seen.add(item)
            files.append(item)
    return files


def guess_type(files):
    counts = Counter()
    for item in files:
        ext = Path(item).suffix.lower()
        counts[TYPE_BY_EXT.get(ext, 'chore')] += 1
    for name in PRIORITY:
        if counts.get(name):
            return name
    return 'chore'


def guess_scope(files):
    dirs = []
    for item in files:
        parts = Path(item).parts
        if len(parts) > 1:
            dirs.append(parts[0])
    if not dirs:
        return ''
    return Counter(dirs).most_common(1)[0][0]


def build_message(files):
    kind = guess_type(files)
    scope = guess_scope(files)
    subject = '更新 %d 个文件' % len(files)
    if scope:
        return '%s(%s): %s' % (kind, scope, subject)
    return '%s: %s' % (kind, subject)


def main():
    parser = argparse.ArgumentParser(description='生成 conventional commit 信息')
    parser.add_argument('--apply', action='store_true', help='直接执行 git commit')
    args = parser.parse_args()

    files = collect_files()
    if not files:
        print('没有已暂存的改动，先 git add 再试')
        return

    message = build_message(files)
    print(message)

    if args.apply:
        subprocess.run(['git', 'commit', '-m', message], check=False)
    else:
        print('（默认只打印，加 --apply 才会提交）')


if __name__ == '__main__':
    main()
`
      }
    ],
    answer: '提交信息生成脚本写好了，读取暂存区改动，按扩展名推断 type、按目录推断 scope，拼成 conventional commits。默认只打印，`python git_commit_msg.py --apply` 才真正提交。'
  },
  {
    id: 'excel-merge',
    title: 'Excel 多表合并脚本',
    triggers: [
      'excel 合并',
      '合并表格',
      'xlsx',
      '表格合并',
      '多表合并',
      'merge excel'
    ],
    examples: [
      '把多个 xlsx 合并成一个',
      '按表头对齐合并 excel',
      '写个 openpyxl 合并脚本',
      '合并多个 sheet 到一个文件',
      '保留所有列的并集',
      '统计合并后的行数'
    ],
    weight: 1,
    reasoning: [
      '用户想合并多个 Excel。',
      'openpyxl 逐个读取，表头取并集。',
      '按并集列顺序写出行，缺失留空。',
      '输出合并后的文件名、行数和来源统计。'
    ],
    toolCalls: [
      {
        tool: 'Write',
        arg: 'merge_excel.py',
        output: '写入 63 行'
      },
      {
        tool: 'Write',
        arg: 'requirements.txt',
        output: '写入 1 行'
      },
      {
        tool: 'Bash',
        arg: 'pip install -r requirements.txt',
        output: 'Successfully installed openpyxl-3.1.5'
      },
      {
        tool: 'Bash',
        arg: 'python merge_excel.py jan.xlsx feb.xlsx -o merged.xlsx',
        output: '合并完成 -> merged.xlsx\n表头: date, city, amount\n共 240 行'
      }
    ],
    files: [
      {
        path: 'merge_excel.py',
        language: 'python',
        code: `import argparse
from pathlib import Path

try:
    from openpyxl import Workbook, load_workbook
except ImportError:
    print('缺少依赖，请先运行: pip install openpyxl')
    raise SystemExit(1)


def read_sheet(path):
    workbook = load_workbook(path, read_only=True, data_only=True)
    sheet = workbook.active
    rows = [row for row in sheet.iter_rows(values_only=True)]
    workbook.close()
    if not rows:
        return [], []
    header = [str(cell) if cell is not None else '' for cell in rows[0]]
    return header, rows[1:]


def main():
    parser = argparse.ArgumentParser(description='合并多个 Excel 文件')
    parser.add_argument('inputs', nargs='+', help='输入 xlsx 文件')
    parser.add_argument('-o', '--output', required=True, help='输出文件')
    args = parser.parse_args()

    headers = []
    seen = set()

    for path in args.inputs:
        header, _ = read_sheet(path)
        for name in header:
            if name and name not in seen:
                seen.add(name)
                headers.append(name)

    workbook = Workbook()
    sheet = workbook.active
    sheet.title = 'merged'
    sheet.append(headers)

    total = 0
    for path in args.inputs:
        header, rows = read_sheet(path)
        index = {name: i for i, name in enumerate(header)}
        for row in rows:
            line = [
                row[index[name]] if name in index and index[name] < len(row) else None
                for name in headers
            ]
            sheet.append(line)
            total += 1
        print('%s: %d 行' % (Path(path).name, len(rows)))

    workbook.save(args.output)
    print('合并完成 -> %s' % args.output)
    print('表头: ' + ', '.join(headers))
    print('共 %d 行' % total)


if __name__ == '__main__':
    main()
`
      },
      {
        path: 'requirements.txt',
        language: 'text',
        code: `openpyxl>=3.1
`
      }
    ],
    answer: 'Excel 合并脚本写好了，读取多个 xlsx，表头取并集后按列对齐合并，缺失留空。运行 `python merge_excel.py a.xlsx b.xlsx -o merged.xlsx` 即可。'
  }
];
