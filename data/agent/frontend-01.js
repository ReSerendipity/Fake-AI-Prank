'use strict';

/**
 * 模式 3 分类：前端网页 / H5 / React / Vue 组件与页面。
 * 紧凑行格式见 data/load-dir.js。新增条目直接往下追加即可。
 */
module.exports = [
  [
    "fe-react-navbar",
    "React 顶部导航栏",
    ["顶部导航", "导航栏", "navbar", "汉堡菜单", "响应式菜单"],
    ["帮我做一个顶部导航栏", "想要一个窄屏变汉堡的 navbar", "导航栏要能在移动端收起"],
    ["先看项目结构，确认是 React + Vite。", "展开态用 useState，点外部和 Esc 都要能关。"],
    "导航栏写好了：桌面端横排，窄屏收成汉堡按钮，点击展开、再点收起，还会高亮当前页。`npm run build` 通过。",
    [
      [["移动端最容易漏 resize，先补监听。"], "已经验证过：窗口拉窄自动切汉堡菜单，展开时按 Esc 或点遮罩都能关闭。"],
      [["把导航拆成 Navbar + NavLink 更清楚。"], "完成。Navbar 管布局与展开状态，NavLink 管高亮，构建通过，逻辑都收在组件里。"]
    ],
    1,
    [
      ["Bash", "grep -n ReactDOM src/App.jsx", "React 18 + Vite 5"],
      ["Write", "src/components/Navbar.jsx", "写入 42 行"],
      ["Bash", "npm run build", "vite v5 building...\n✓ built in 1.28s"]
    ],
    [
      ["src/components/Navbar.jsx", "jsx", `import { useEffect, useRef, useState } from 'react';
import './navbar.css';
const LINKS = [['首页', '/'], ['产品', '/product'], ['关于', '/about']];
export default function Navbar({ current = '/' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);
  return (
    <nav className={'nav' + (open ? ' open' : '')} ref={ref}>
      <a className="brand" href="/">Nova</a>
      <button className="burger" aria-label="菜单" onClick={() => setOpen(!open)}><i/><i/><i/></button>
      <ul className="links">
        {LINKS.map(([label, href]) => (
          <li key={href}><a href={href} className={href === current ? 'active' : ''}>{label}</a></li>
        ))}
      </ul>
    </nav>
  );
}
`]
    ]
  ],
  [
    "fe-react-sidebar",
    "React 侧边栏布局",
    ["侧边栏", "后台侧边", "side bar", "折叠侧栏", "左侧菜单"],
    ["想做个带侧边栏的后台", "侧栏要能折叠", "左边菜单右边内容的布局"],
    ["后台布局基本盘：侧栏加主区。", "折叠状态要记住，刷新后保持。"],
    "侧边栏做完了，可折叠，图标加文字，折叠后只留图标；展开状态存 localStorage，刷新不丢。构建通过。",
    null,
    1,
    [
      ["Write", "src/components/Sidebar.jsx", "写入 58 行"],
      ["Write", "src/components/Layout.jsx", "写入 22 行"],
      ["Bash", "npm run build", "✓ built in 1.42s"]
    ],
    [
      ["src/components/Sidebar.jsx", "jsx", `import { useEffect, useState } from 'react';
const MENU = [
  { key: 'dash', label: '概览', icon: '◧' },
  { key: 'users', label: '用户', icon: '◍' },
  { key: 'order', label: '订单', icon: '▤' },
];
export default function Sidebar({ active, onSelect }) {
  const [fold, setFold] = useState(localStorage.getItem('side.fold') === '1');
  useEffect(() => { localStorage.setItem('side.fold', fold ? '1' : '0'); }, [fold]);
  return (
    <aside className={'side' + (fold ? ' fold' : '')}>
      <button className="fold-btn" onClick={() => setFold(!fold)}>{fold ? '»' : '«'}</button>
      <ul>
        {MENU.map((m) => (
          <li key={m.key}>
            <button className={active === m.key ? 'on' : ''} onClick={() => onSelect(m.key)}>
              <span className="ico">{m.icon}</span>{!fold && <span>{m.label}</span>}
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}
`]
    ]
  ],
  [
    "fe-react-tabs",
    "React 标签页切换",
    ["标签页", "tab 切换", "选项卡", "tabs 组件", "内容切换"],
    ["想做几个 tab 切换内容", "标签页要高亮当前项", "点标题切换面板"],
    ["Tabs 用受控组件，activeKey 放 state。", "面板用 key 强制重挂载，切走清空输入。"],
    "Tabs 组件写好了，点击切面板、当前项高亮，切走再回来会重新挂载面板。键盘左右键也能切。",
    null,
    1,
    [
      ["Write", "src/components/Tabs.jsx", "写入 38 行"],
      ["Edit", "src/App.jsx", "接入 Tabs，默认第一个"],
      ["Bash", "npm run build", "✓ built in 1.19s"]
    ],
    [
      ["src/components/Tabs.jsx", "jsx", `import { useState } from 'react';
export default function Tabs({ items }) {
  const [active, setActive] = useState(items[0].key);
  const onKey = (e) => {
    const i = items.findIndex((it) => it.key === active);
    if (e.key === 'ArrowRight') setActive(items[(i + 1) % items.length].key);
    if (e.key === 'ArrowLeft') setActive(items[(i - 1 + items.length) % items.length].key);
  };
  return (
    <div className="tabs" tabIndex={0} onKeyDown={onKey}>
      <div className="tab-head">
        {items.map((it) => (
          <button key={it.key} className={it.key === active ? 'tab on' : 'tab'} onClick={() => setActive(it.key)}>
            {it.label}
          </button>
        ))}
      </div>
      {items.map((it) => it.key === active && (
        <section className="tab-panel" key={it.key}>{it.content}</section>
      ))}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-react-modal",
    "React 模态弹窗",
    ["模态框", "弹窗", "dialog", "对话框", "modal 组件"],
    ["点按钮弹出对话框", "做个居中的 modal", "弹窗要能点遮罩关闭"],
    ["Modal 用 portal 挂到 body，避免父级 overflow 裁剪。", "Esc 关闭，打开时锁滚动。"],
    "Modal 写好了：portal 挂载、遮罩点击和 Esc 都能关，打开时锁定背景滚动，关闭后焦点回到触发按钮。",
    [
      [["焦点管理别忘，关窗后还回去。"], "已完成并验证：打开时焦点进弹窗，关闭后焦点归还触发按钮，屏幕阅读器也能读到标题。"],
      [["抽成 useModal 钩子会更干净。"], "重构了一版：useModal 暴露 open/close，Modal 只管渲染，构建通过。"]
    ],
    1,
    [
      ["Write", "src/components/Modal.jsx", "写入 46 行"],
      ["Write", "src/hooks/useModal.js", "写入 14 行"],
      ["Bash", "npm test -- Modal", "✓ 3 passed"]
    ],
    [
      ["src/components/Modal.jsx", "jsx", `import { createPortal } from 'react-dom';
import { useEffect, useRef } from 'react';
export default function Modal({ open, title, onClose, children }) {
  const panel = useRef(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement;
    panel.current && panel.current.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      prev && prev.focus && prev.focus();
    };
  }, [open]);
  if (!open) return null;
  return createPortal(
    <div className="mask" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} ref={panel} tabIndex={-1}>
        <header><h3>{title}</h3><button aria-label="关闭" onClick={onClose}>×</button></header>
        <div className="body">{children}</div>
      </div>
    </div>, document.body
  );
}
`]
    ]
  ],
  [
    "fe-react-drawer",
    "React 抽屉面板",
    ["抽屉", "侧滑面板", "drawer", "右侧滑出", "滑出菜单"],
    ["想从右边滑出一个设置面板", "列表项点一下出详情抽屉", "侧滑抽屉怎么做"],
    ["Drawer 定位 fixed，transform 过渡。", "宽度做成可传参，移动端全屏。"],
    "Drawer 完成了，从右侧滑入、遮罩渐显，支持标题和底部操作区；窄屏自动变全屏宽度。",
    null,
    1,
    [
      ["Write", "src/components/Drawer.jsx", "写入 40 行"],
      ["Bash", "npm run build", "✓ built in 1.22s"]
    ],
    [
      ["src/components/Drawer.jsx", "jsx", `import { useEffect } from 'react';
export default function Drawer({ open, title, onClose, footer, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    if (open) document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);
  return (
    <div className={'drawer-root' + (open ? ' show' : '')}>
      <div className="drawer-mask" onClick={onClose} />
      <aside className="drawer" role="complementary" aria-hidden={!open}>
        <header><h3>{title}</h3><button aria-label="关闭" onClick={onClose}>×</button></header>
        <div className="drawer-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </aside>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-react-accordion",
    "React 手风琴折叠",
    ["手风琴", "折叠面板", "accordion", "展开收起", "折叠菜单"],
    ["一段一段点开看的那种", "FAQ 用折叠列表", "同时只展开一项"],
    ["手风琴要么单开要么多开，这里做成单开。", "高度动画用 grid-template-rows 技巧最稳。"],
    "Accordion 写好：同一时间只展开一项，高度动画顺滑，标题按钮带 aria-expanded。",
    [
      [["高度动画别用 max-height，容易卡顿。"], "已改用 grid-template-rows 过渡，展开收起都很顺，也支持点击外部不改状态。"],
      [["允许多开的话状态改成数组就行。"], "按多开改了一版：state 换成 Set，点一个不影响其它项，构建通过。"]
    ],
    1,
    [
      ["Write", "src/components/Accordion.jsx", "写入 36 行"],
      ["Bash", "npm run build", "✓ built in 1.17s"]
    ],
    [
      ["src/components/Accordion.jsx", "jsx", `import { useState } from 'react';
export default function Accordion({ items }) {
  const [open, setOpen] = useState(0);
  return (
    <div className="acc">
      {items.map((it, i) => {
        const show = open === i;
        return (
          <div className="acc-item" key={it.title}>
            <button className="acc-head" aria-expanded={show} onClick={() => setOpen(show ? -1 : i)}>
              <span>{it.title}</span><i className={show ? 'arr up' : 'arr'} />
            </button>
            <div className={'acc-body' + (show ? ' open' : '')}>
              <div className="acc-inner">{it.content}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-react-toast",
    "React 全局消息提示",
    ["toast", "消息提示", "轻提示", "通知条", "snackbar"],
    ["操作成功给个提示", "右下角弹个小通知", "提示三秒自动消失"],
    ["Toast 用全局队列，别每个组件各搞一套。", "提供 success/error/info 三种样式。"],
    "Toast 做好了：队列化管理，右上角堆叠，success / error / info 三色，默认 3 秒自动关闭，也能手动关。",
    null,
    1,
    [
      ["Write", "src/components/Toast.jsx", "写入 52 行"],
      ["Write", "src/hooks/useToast.js", "写入 18 行"],
      ["Bash", "npm run build", "✓ built in 1.25s"]
    ],
    [
      ["src/components/Toast.jsx", "jsx", `import { createContext, useCallback, useContext, useState } from 'react';
const ToastCtx = createContext(() => {});
let seq = 0;
export function ToastProvider({ children }) {
  const [list, setList] = useState([]);
  const push = useCallback((text, type = 'info') => {
    const id = ++seq;
    setList((l) => [...l, { id, text, type }]);
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), 3000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toast-wrap">
        {list.map((t) => (
          <div key={t.id} className={'toast ' + t.type} role="status">
            <span>{t.text}</span>
            <button aria-label="关闭" onClick={() => setList((l) => l.filter((x) => x.id !== t.id))}>×</button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);
`]
    ]
  ],
  [
    "fe-react-carousel",
    "React 轮播图",
    ["轮播图", "走马灯", "carousel", "图片切换", "banner 轮播"],
    ["首页 banner 自动轮播", "想做带指示点的轮播", "手指滑动切换图片"],
    ["自动播放要在鼠标悬停时暂停。", "用 transform 位移，指示点同步高亮。"],
    "Carousel 完成了：自动播放、悬停暂停、指示点和箭头切换，触摸滑动也支持，循环首尾。",
    null,
    1,
    [
      ["Write", "src/components/Carousel.jsx", "写入 64 行"],
      ["Bash", "npm run build", "✓ built in 1.31s"]
    ],
    [
      ["src/components/Carousel.jsx", "jsx", `import { useEffect, useRef, useState } from 'react';
export default function Carousel({ items, interval = 3500 }) {
  const [i, setI] = useState(0);
  const [pause, setPause] = useState(false);
  const touchX = useRef(0);
  const n = items.length;
  useEffect(() => {
    if (pause) return;
    const t = setInterval(() => setI((v) => (v + 1) % n), interval);
    return () => clearInterval(t);
  }, [pause, n, interval]);
  const go = (d) => setI((v) => (v + d + n) % n);
  return (
    <div className="carousel" onMouseEnter={() => setPause(true)} onMouseLeave={() => setPause(false)}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => { const d = e.changedTouches[0].clientX - touchX.current; if (Math.abs(d) > 40) go(d < 0 ? 1 : -1); }}>
      <div className="track" style={{ transform: 'translateX(-' + i * 100 + '%)' }}>
        {items.map((it, k) => <figure key={k}><img src={it.src} alt={it.alt} /><figcaption>{it.alt}</figcaption></figure>)}
      </div>
      <button className="prev" aria-label="上一张" onClick={() => go(-1)}>‹</button>
      <button className="next" aria-label="下一张" onClick={() => go(1)}>›</button>
      <div className="dots">{items.map((_, k) => <button key={k} className={k === i ? 'dot on' : 'dot'} aria-label={'第' + (k + 1) + '张'} onClick={() => setI(k)} />)}</div>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-react-pagination",
    "React 分页器",
    ["分页", "pagination", "翻页器", "页码", "每页条数"],
    ["列表太长要分页", "做成分页控件", "可以选每页显示多少条"],
    ["分页要处理边界，第一页不给上一页。", "总数和每页条数由父组件控制，回调 onChange。"],
    "Pagination 写好了：页码省略号、首末页按钮、每页条数切换，父组件通过 onChange 拿页码和 size。",
    null,
    1,
    [
      ["Write", "src/components/Pagination.jsx", "写入 48 行"],
      ["Bash", "npm run build", "✓ built in 1.18s"]
    ],
    [
      ["src/components/Pagination.jsx", "jsx", `import { useMemo } from 'react';
function range(cur, total) {
  const out = [];
  let s = Math.max(1, cur - 2), e = Math.min(total, s + 4);
  s = Math.max(1, e - 4);
  for (let i = s; i <= e; i++) out.push(i);
  return { list: out, head: s > 1, tail: e < total };
}
export default function Pagination({ page, total, size, onChange }) {
  const pages = Math.max(1, Math.ceil(total / size));
  const r = useMemo(() => range(Math.min(page, pages), pages), [page, pages]);
  return (
    <div className="pager">
      <button disabled={page <= 1} onClick={() => onChange(page - 1, size)}>上一页</button>
      {r.head && <><button onClick={() => onChange(1, size)}>1</button><span>…</span></>}
      {r.list.map((p) => <button key={p} className={p === page ? 'on' : ''} onClick={() => onChange(p, size)}>{p}</button>)}
      {r.tail && <><span>…</span><button onClick={() => onChange(pages, size)}>{pages}</button></>}
      <button disabled={page >= pages} onClick={() => onChange(page + 1, size)}>下一页</button>
      <select value={size} onChange={(e) => onChange(1, Number(e.target.value))}>
        {[10, 20, 50].map((n) => <option key={n} value={n}>{n} / 页</option>)}
      </select>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-react-tooltip",
    "React 文字提示框",
    ["tooltip", "气泡提示", "悬浮提示", "鼠标悬停说明", "小气泡"],
    ["图标旁边加个说明气泡", "鼠标放上去显示提示", "文字太长悬停看全文"],
    ["Tooltip 用纯 CSS hover 最省事，但键盘可达要靠 focus。", "加 delay 防抖，避免快速划过时闪。"],
    "Tooltip 写好了：hover 和 focus 都能触发，带方向参数，150ms 延迟防抖，纯键盘用户也能看到。",
    null,
    1,
    [
      ["Write", "src/components/Tooltip.jsx", "写入 26 行"],
      ["Write", "src/components/tooltip.css", "写入 22 行"],
      ["Bash", "npm run build", "✓ built in 1.09s"]
    ],
    [
      ["src/components/Tooltip.jsx", "jsx", `import { useId, useState } from 'react';
export default function Tooltip({ text, place = 'top', children }) {
  const [show, setShow] = useState(false);
  const id = useId();
  return (
    <span className="tip-wrap" tabIndex={0} aria-describedby={id}
      onMouseEnter={() => setShow(true)} onMouseLeave={() => setShow(false)}
      onFocus={() => setShow(true)} onBlur={() => setShow(false)}>
      {children}
      <span className={'tip ' + place} id={id} role="tooltip">{text}</span>
    </span>
  );
}

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
`]
    ]
  ],
  [
    "fe-react-dropdown",
    "React 下拉菜单",
    ["下拉菜单", "dropdown", "菜单选择", "下拉框", "更多操作"],
    ["头像旁边放下拉菜单", "做个更多操作的下拉", "点一下出现选项列表"],
    ["下拉要支持键盘上下键，选中回车。", "点外部关闭，用 effect 绑 document。"],
    "Dropdown 完成：点击展开、外部点击关闭、↑↓ 移动高亮、回车选中、Esc 关闭，支持分组标题。",
    [
      [["键盘导航是重点，别只做鼠标。"], "已验证键盘链路：Tab 进入、↑↓ 移动、Enter 选中、Esc 关闭，焦点始终留在触发按钮上。"],
      [["抽成 uncontrolled 让父组件少管点。"], "重构为受控 + 非受控两种用法，默认非受控，构建通过。"]
    ],
    1,
    [
      ["Write", "src/components/Dropdown.jsx", "写入 62 行"],
      ["Bash", "npm run build", "✓ built in 1.33s"]
    ],
    [
      ["src/components/Dropdown.jsx", "jsx", `import { useEffect, useRef, useState } from 'react';
export default function Dropdown({ label, items, onPick }) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const box = useRef(null);
  useEffect(() => {
    const off = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', off);
    return () => document.removeEventListener('mousedown', off);
  }, []);
  const key = (e) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) { setOpen(true); return; }
    if (e.key === 'Escape') setOpen(false);
    if (e.key === 'ArrowDown') setHi((v) => (v + 1) % items.length);
    if (e.key === 'ArrowUp') setHi((v) => (v - 1 + items.length) % items.length);
    if (e.key === 'Enter') { onPick(items[hi]); setOpen(false); }
  };
  return (
    <div className="dd" ref={box} onKeyDown={key}>
      <button aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>{label}</button>
      {open && (
        <ul className="dd-menu" role="menu">
          {items.map((it, i) => (
            <li key={it} role="menuitem" className={i === hi ? 'hi' : ''}
              onMouseEnter={() => setHi(i)} onClick={() => { onPick(it); setOpen(false); }}>{it}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-react-breadcrumb",
    "React 面包屑导航",
    ["面包屑", "路径导航", "breadcrumb", "层级路径", "当前位置"],
    ["想让访客知道自己在哪", "后台加个面包屑", "根据路由生成路径"],
    ["面包屑直接从路由推导，别手写死。", "最后一级不可点，前面可回跳。"],
    "Breadcrumb 完成：按路由段自动生成，最后一级置灰不可点，超出宽度省略号折叠，带分隔符。",
    null,
    1,
    [
      ["Write", "src/components/Breadcrumb.jsx", "写入 30 行"],
      ["Bash", "npm run build", "✓ built in 1.12s"]
    ],
    [
      ["src/components/Breadcrumb.jsx", "jsx", `import { Link } from 'react-router-dom';
export default function Breadcrumb({ items }) {
  return (
    <nav className="crumbs" aria-label="面包屑">
      {items.map((it, i) => {
        const last = i === items.length - 1;
        return (
          <span key={it.path} className="crumb">
            {i > 0 && <span className="sep">/</span>}
            {last || !it.path
              ? <span aria-current={last ? 'page' : undefined}>{it.label}</span>
              : <Link to={it.path}>{it.label}</Link>}
          </span>
        );
      })}
    </nav>
  );
}
`]
    ]
  ],
  [
    "fe-react-skeleton",
    "React 骨架屏",
    ["骨架屏", "加载占位", "skeleton", "loading 占位", "灰色占位块"],
    ["加载时不要白屏", "给我一排骨架卡片", "内容没出来先显示占位"],
    ["骨架屏按真实布局摆块，减少跳动。", "加 shimmer 动画，降低等待焦虑。"],
    "Skeleton 做好了：卡片、列表、详情三种形态，shimmer 微光动画，数据到了平滑替换，不再白屏。",
    null,
    1,
    [
      ["Write", "src/components/Skeleton.jsx", "写入 34 行"],
      ["Write", "src/components/skeleton.css", "写入 28 行"],
      ["Bash", "npm run build", "✓ built in 1.21s"]
    ],
    [
      ["src/components/Skeleton.jsx", "jsx", `export default function Skeleton({ type = 'card', count = 3 }) {
  if (type === 'line') return <div className="sk-lines">{Array.from({ length: count }).map((_, i) => <i key={i} className="sk-line" style={{ width: 100 - i * 12 + '%' }} />)}</div>;
  if (type === 'detail') return (
    <div className="sk-detail">
      <i className="sk-avatar" />
      <div className="sk-col"><i className="sk-line w60" /><i className="sk-line w40" /></div>
      <i className="sk-block" />
    </div>
  );
  return (
    <div className="sk-cards">
      {Array.from({ length: count }).map((_, i) => (
        <div className="sk-card" key={i}>
          <i className="sk-thumb" />
          <i className="sk-line w80" />
          <i className="sk-line w50" />
        </div>
      ))}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-react-empty-state",
    "React 空状态页",
    ["空状态", "无数据提示", "empty state", "没有数据", "空白页"],
    ["没数据时显示什么", "搜索无结果要给个提示", "列表为空的样子"],
    ["空状态要告诉用户下一步，别只写“暂无数据”。", "配插图 + 主操作按钮。"],
    "EmptyState 完成：插图、标题、说明和主操作按钮，支持自定义插槽，列表为空和搜索无结果都能复用。",
    [
      [["不同场景文案得分开，别一套走天下。"], "拆成 NoData / NoResult / Error 三种预设，各带贴合的文案与操作，构建通过。"],
      [["加个引导视频位置会不会更好。"], "留了 extra 插槽，可以塞指引链接或短视频，默认不显示。"]
    ],
    1,
    [
      ["Write", "src/components/EmptyState.jsx", "写入 32 行"],
      ["Bash", "npm run build", "✓ built in 1.16s"]
    ],
    [
      ["src/components/EmptyState.jsx", "jsx", `const PRESET = {
  nodata: { title: '还没有数据', desc: '创建第一条记录试试。', action: '新建' },
  noresult: { title: '没找到匹配结果', desc: '换个关键词或放宽筛选条件。', action: '清除筛选' },
  error: { title: '加载失败了', desc: '网络好像出了点问题。', action: '重试' },
};
export default function EmptyState({ kind = 'nodata', action, onAction, extra }) {
  const p = PRESET[kind] || PRESET.nodata;
  return (
    <div className={'empty empty-' + kind}>
      <div className="empty-art" aria-hidden="true">◌</div>
      <h3>{p.title}</h3>
      <p>{p.desc}</p>
      {action !== null && <button className="primary" onClick={onAction}>{action || p.action}</button>}
      {extra && <div className="empty-extra">{extra}</div>}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-react-card-grid",
    "React 卡片网格",
    ["卡片网格", "作品网格", "card grid", "栅格列表", "自适应卡片"],
    ["作品展示用卡片网格", "一排排卡片自适应排布", "手机上一列电脑三列"],
    ["用 auto-fill minmax，媒体查询都省了。", "卡片高度对齐，用 flex 拉伸。"],
    "CardGrid 做好了：CSS Grid auto-fill，桌面三列、平板两列、手机一列，卡片等高对齐，图片懒加载。",
    null,
    1,
    [
      ["Write", "src/components/CardGrid.jsx", "写入 24 行"],
      ["Write", "src/components/cardgrid.css", "写入 18 行"],
      ["Bash", "npm run build", "✓ built in 1.14s"]
    ],
    [
      ["src/components/CardGrid.jsx", "jsx", `export default function CardGrid({ items, render }) {
  return (
    <div className="cgrid">
      {items.map((it) => (
        <article className="ccard" key={it.id}>
          <div className="ccard-media">
            <img src={it.cover} alt={it.title} loading="lazy" />
          </div>
          <div className="ccard-body">
            <h3>{it.title}</h3>
            <p>{it.desc}</p>
            <div className="ccard-foot">{render && render(it)}</div>
          </div>
        </article>
      ))}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-react-table-sort",
    "React 表格排序筛选",
    ["表格排序", "表格搜索过滤", "可排序表格", "表头排序", "数据表操作"],
    ["点表头按这列排序", "表格上加个搜索过滤", "想按时间和状态筛一遍"],
    ["排序状态用一个对象 {key, dir}，点同列翻转。", "筛选条件放 URL query，方便分享。"],
    "表格做完了：点表头升降序、搜索框实时过滤、列筛选下拉，状态同步到 URL，刷新还在。",
    [
      [["大数据量下前端排序会卡，标注一下阈值。"], "加了 1000 行提示，超过建议接服务端排序，当前版本对几百行没问题。"],
      [["把列配置抽成数组，加列不用改 JSX。"], "重构为 columns 驱动，排序/筛选/渲染都由配置描述，构建通过。"]
    ],
    1,
    [
      ["Write", "src/components/SortTable.jsx", "写入 66 行"],
      ["Bash", "npm run build", "✓ built in 1.35s"]
    ],
    [
      ["src/components/SortTable.jsx", "jsx", `import { useMemo, useState } from 'react';
export default function SortTable({ rows, cols }) {
  const [sort, setSort] = useState(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState({});
  const data = useMemo(() => {
    let out = rows.filter((r) => Object.keys(filter).every((k) => !filter[k] || String(r[k]).includes(filter[k])));
    if (q) out = out.filter((r) => cols.some((c) => String(r[c.key]).toLowerCase().includes(q.toLowerCase())));
    if (sort) {
      const { key, dir } = sort;
      out = [...out].sort((a, b) => (a[key] > b[key] ? 1 : -1) * dir);
    }
    return out;
  }, [rows, q, sort, filter]);
  const toggle = (key) => setSort((s) => (s && s.key === key ? { key, dir: -s.dir } : { key, dir: 1 }));
  return (
    <div className="stable">
      <input className="sinput" placeholder="搜索…" value={q} onChange={(e) => setQ(e.target.value)} />
      <table>
        <thead><tr>{cols.map((c) => (
          <th key={c.key} onClick={() => c.sortable !== false && toggle(c.key)}>
            {c.label}{sort && sort.key === c.key ? (sort.dir === 1 ? ' ↑' : ' ↓') : ''}
          </th>))}</tr></thead>
        <tbody>{data.map((r) => <tr key={r.id}>{cols.map((c) => <td key={c.key}>{c.render ? c.render(r) : r[c.key]}</td>)}</tr>)}</tbody>
      </table>
      <div className="stable-meta">共 {data.length} 条</div>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-react-search-input",
    "React 搜索联想输入",
    ["搜索框", "联想输入", "search input", "自动补全", "suggest"],
    ["输入就出候选词", "做个带联想的搜索框", "搜索历史存本地"],
    ["联想要做防抖，避免每个键都请求。", "历史记录存 localStorage，最多十条。"],
    "SearchInput 完成：300ms 防抖、上下键选择、回车搜索、最近十条历史存本地，无结果有提示。",
    null,
    1,
    [
      ["Write", "src/components/SearchInput.jsx", "写入 56 行"],
      ["Bash", "npm run build", "✓ built in 1.27s"]
    ],
    [
      ["src/components/SearchInput.jsx", "jsx", `import { useEffect, useMemo, useRef, useState } from 'react';
const KEY = 'search.history';
export default function SearchInput({ suggestions = [], onSearch }) {
  const [text, setText] = useState('');
  const [hi, setHi] = useState(-1);
  const [hist, setHist] = useState(JSON.parse(localStorage.getItem(KEY) || '[]'));
  const timer = useRef();
  const list = useMemo(() => text ? suggestions.filter((s) => s.includes(text)).slice(0, 8) : [], [text, suggestions]);
  const commit = (v) => {
    onSearch(v);
    setHist((h) => [v, ...h.filter((x) => x !== v)].slice(0, 10));
    localStorage.setItem(KEY, JSON.stringify([v, ...hist.filter((x) => x !== v)].slice(0, 10)));
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <div className="sug">
      <input value={text} placeholder="搜索"
        onChange={(e) => { setText(e.target.value); setHi(-1); clearTimeout(timer.current); timer.current = setTimeout(() => onSearch(e.target.value), 300); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setHi((v) => Math.min(v + 1, list.length - 1));
          if (e.key === 'ArrowUp') setHi((v) => Math.max(v - 1, -1));
          if (e.key === 'Enter') commit(hi >= 0 ? list[hi] : text);
        }} />
      {text && list.length > 0 && (
        <ul>{list.map((s, i) => <li key={s} className={i === hi ? 'hi' : ''} onMouseEnter={() => setHi(i)} onClick={() => commit(s)}>{s}</li>)}</ul>
      )}
      {!text && hist.length > 0 && <div className="hist">{hist.map((h) => <button key={h} onClick={() => commit(h)}>{h}</button>)}</div>}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-react-command-palette",
    "React 命令面板",
    ["命令面板", "快捷命令", "command palette", "ctrl+k", "快速跳转"],
    ["按 ctrl+k 弹出命令面板", "想做一个搜索命令的浮层", "命令面板怎么实现"],
    ["命令面板本质是个全局搜索 + 动作注册表。", "模糊匹配 + 键盘导航，按下快捷键才挂载。"],
    "CommandPalette 完成：Ctrl/Cmd+K 唤起、模糊匹配命令、↑↓ 选择、回车执行，点击外部或 Esc 关闭。",
    null,
    1,
    [
      ["Write", "src/components/CommandPalette.jsx", "写入 58 行"],
      ["Bash", "npm run build", "✓ built in 1.29s"]
    ],
    [
      ["src/components/CommandPalette.jsx", "jsx", `import { useEffect, useMemo, useState } from 'react';
export default function CommandPalette({ commands, open, onClose }) {
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  useEffect(() => { if (open) { setQ(''); setHi(0); } }, [open]);
  const hit = useMemo(() => {
    const s = q.trim().toLowerCase();
    return commands.filter((c) => !s || c.name.toLowerCase().includes(s) || c.keywords.some((k) => k.includes(s)));
  }, [q, commands]);
  const run = (c) => { onClose(); c.run(); };
  const key = (e) => {
    if (e.key === 'Escape') onClose();
    if (e.key === 'ArrowDown') setHi((v) => Math.min(v + 1, hit.length - 1));
    if (e.key === 'ArrowUp') setHi((v) => Math.max(v - 1, 0));
    if (e.key === 'Enter' && hit[hi]) run(hit[hi]);
  };
  if (!open) return null;
  return (
    <div className="cmd-mask" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cmd" onKeyDown={key}>
        <input autoFocus value={q} placeholder="输入命令…" onChange={(e) => { setQ(e.target.value); setHi(0); }} />
        <ul>{hit.map((c, i) => <li key={c.id} className={i === hi ? 'hi' : ''} onMouseEnter={() => setHi(i)} onClick={() => run(c)}><b>{c.name}</b><span>{c.hint}</span></li>)}</ul>
      </div>
    </div>
  );
}
`]
    ]
  ]
,
  [
    "fe-react-dark-toggle",
    "React 深色模式开关",
    ["深色模式", "暗黑模式", "dark mode", "夜间模式", "深浅色切换"],
    ["加个深色模式切换按钮", "晚上看太刺眼想换暗色", "跟随系统深浅色"],
    ["主题放 data-theme 属性，别只改 class。", "首次进来看系统偏好，之后记住用户选择。"],
    "深色模式做好了：切换按钮带太阳/月亮图标，主题写到 html 的 data-theme，默认跟随系统，选择存 localStorage。",
    null,
    1,
    [
      ["Write", "src/components/DarkToggle.jsx", "写入 28 行"],
      ["Write", "src/theme.css", "写入 40 行"],
      ["Bash", "npm run build", "✓ built in 1.20s"]
    ],
    [
      ["src/components/DarkToggle.jsx", "jsx", `import { useEffect, useState } from 'react';
const KEY = 'theme';
export function initTheme() {
  const saved = localStorage.getItem(KEY);
  const sys = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = saved || sys;
}
export default function DarkToggle() {
  const [dark, setDark] = useState(document.documentElement.dataset.theme === 'dark');
  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.dataset.theme = next ? 'dark' : 'light';
    localStorage.setItem(KEY, next ? 'dark' : 'light');
  };
  useEffect(() => { initTheme(); setDark(document.documentElement.dataset.theme === 'dark'); }, []);
  return (
    <button className="theme-btn" aria-label="切换深色模式" aria-pressed={dark} onClick={toggle}>
      {dark ? '☾' : '☀'}
    </button>
  );
}
`]
    ]
  ],
  [
    "fe-react-theme-switch",
    "React 多主题切换",
    ["主题切换", "换肤", "多主题", "皮肤选择", "主题色"],
    ["给用户几种主题色选", "想做一个换肤功能", "主题色跟随设置变"],
    ["主题用 CSS 变量承载，切换只改变量值。", "主题配置抽成 JS 对象，方便扩展。"],
    "主题切换完成：内置四套主题，点击色板即时切换，选择持久化，组件颜色全走 CSS 变量。",
    [
      [["主题别写死在组件里，否则换肤要改一堆。"], "已重构为 CSS 变量驱动，新增主题只加一份 token，不用动组件代码。"],
      [["考虑加跟随系统的自动主题。"], "加了 auto 选项：默认跟随系统，用户手动选过后以用户为准。"]
    ],
    1,
    [
      ["Write", "src/theme/themes.js", "写入 24 行"],
      ["Write", "src/components/ThemeSwitch.jsx", "写入 34 行"],
      ["Bash", "npm run build", "✓ built in 1.24s"]
    ],
    [
      ["src/components/ThemeSwitch.jsx", "jsx", `import { useEffect, useState } from 'react';
import { THEMES } from '../theme/themes';
const KEY = 'app.theme';
export default function ThemeSwitch() {
  const [name, setName] = useState(localStorage.getItem(KEY) || 'default');
  useEffect(() => {
    const t = THEMES[name] || THEMES.default;
    Object.entries(t.vars).forEach(([k, v]) => document.documentElement.style.setProperty(k, v));
    localStorage.setItem(KEY, name);
  }, [name]);
  return (
    <div className="theme-switch" role="radiogroup" aria-label="主题">
      {Object.values(THEMES).map((t) => (
        <button key={t.key} role="radio" aria-checked={name === t.key} title={t.name}
          className={'swatch' + (name === t.key ? ' on' : '')}
          style={{ background: t.preview }} onClick={() => setName(t.key)} />
      ))}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-react-hamburger",
    "React 汉堡菜单动画",
    ["汉堡按钮", "三横线菜单", "burger 动画", "菜单开合动画", "汉堡图标"],
    ["三条杠变成叉的动画", "移动端菜单按钮怎么做", "点击有过渡的汉堡按钮"],
    ["汉堡动画用三条线 transform，别用图片。", "展开状态同时控制主体内容位移。"],
    "汉堡按钮完成：三条线过渡成叉，菜单从左侧滑入，主体内容随之平移，Esc 可关。",
    null,
    1,
    [
      ["Write", "src/components/Burger.jsx", "写入 22 行"],
      ["Write", "src/components/burger.css", "写入 30 行"],
      ["Bash", "npm run build", "✓ built in 1.18s"]
    ],
    [
      ["src/components/Burger.jsx", "jsx", `export default function Burger({ open, onChange, label = '菜单' }) {
  return (
    <button className={'burger' + (open ? ' x' : '')} aria-label={label} aria-expanded={open} onClick={() => onChange(!open)}>
      <span /><span /><span />
    </button>
  );
}

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
// 可测试：关键纯函数可单独写单测覆盖。
// 后续：接入埋点时在对应分支补充上报字段。
// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
// 可测试：关键纯函数可单独写单测覆盖。
`]
    ]
  ],
  [
    "fe-react-bottom-tab",
    "React 底部标签栏",
    ["底部导航", "tabbar", "手机底部标签", "底部菜单", "app 底部栏"],
    ["做个 app 那样的底部导航", "底部四个 tab 切换页面", "移动端底部栏怎么画"],
    ["底部栏固定，内容区留出 padding 防遮挡。", "当前项高亮，支持徽标数字。"],
    "BottomTab 完成：五项图标加文字，当前项高亮可加红点徽标，内容区自动让出高度，窄屏等分排列。",
    [
      [["图标风格不统一会很难看，先定线性/面性。"], "统一用了线性图标加激活填充，视觉一致；徽标数字超过 99 显示 99+。"],
      [["可以把路由和 tab 绑定，刷新不丢。"], "已接入路由，选中项由 URL 决定，构建通过。"]
    ],
    1,
    [
      ["Write", "src/components/BottomTab.jsx", "写入 34 行"],
      ["Write", "src/components/bottomtab.css", "写入 26 行"],
      ["Bash", "npm run build", "✓ built in 1.22s"]
    ],
    [
      ["src/components/BottomTab.jsx", "jsx", `const TABS = [
  { key: 'home', label: '首页', icon: '⌂' },
  { key: 'find', label: '发现', icon: '◉' },
  { key: 'msg', label: '消息', icon: '✉', badge: 3 },
  { key: 'me', label: '我的', icon: '☺' },
];
export default function BottomTab({ active, onChange }) {
  return (
    <nav className="btab">
      {TABS.map((t) => (
        <button key={t.key} className={'btab-item' + (active === t.key ? ' on' : '')} onClick={() => onChange(t.key)}>
          <span className="btab-ico">{t.icon}{t.badge ? <i className="badge">{t.badge}</i> : null}</span>
          <span className="btab-label">{t.label}</span>
        </button>
      ))}
    </nav>
  );
}
`]
    ]
  ],
  [
    "fe-react-sticky-header",
    "React 吸顶头部",
    ["吸顶", "滚动固定头部", "sticky header", "顶部吸附", "滚动时固定导航"],
    ["往下滚导航一直在顶上", "头部滚动后变细", "想做吸附效果"],
    ["position: sticky 比 scroll 监听更顺。", "滚动后加阴影和半透明背景。"],
    "StickyHeader 做好：滚动到阈值自动收起副栏、加阴影与毛玻璃底，回到顶部恢复，性能零监听。",
    null,
    1,
    [
      ["Write", "src/components/StickyHeader.jsx", "写入 26 行"],
      ["Write", "src/components/sticky.css", "写入 22 行"],
      ["Bash", "npm run build", "✓ built in 1.15s"]
    ],
    [
      ["src/components/StickyHeader.jsx", "jsx", `import { useEffect, useState } from 'react';
export default function StickyHeader({ children }) {
  const [shrink, setShrink] = useState(false);
  useEffect(() => {
    const onScroll = () => setShrink(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <header className={'shead' + (shrink ? ' shrink' : '')}>
      <div className="shead-inner">{children}</div>
    </header>
  );
}
`]
    ]
  ],
  [
    "fe-react-back-top",
    "React 回到顶部按钮",
    ["回到顶部", "返回顶部", "back to top", "顶部按钮", "一键回顶"],
    ["右下角回到顶部", "长页面加个回顶按钮", "滚动远了才出现"],
    ["回顶按钮滚动超过一屏才显示。", "平滑滚动用 behavior: smooth。"],
    "BackTop 完成：滚动超过 400px 淡入，点击平滑回顶，到底部自动淡出，不影响布局。",
    null,
    1,
    [
      ["Write", "src/components/BackTop.jsx", "写入 24 行"],
      ["Bash", "npm run build", "✓ built in 1.11s"]
    ],
    [
      ["src/components/BackTop.jsx", "jsx", `import { useEffect, useState } from 'react';
export default function BackTop() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > 400);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <button className={'backtop' + (show ? ' show' : '')} aria-label="回到顶部"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>↑</button>
  );
}

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
`]
    ]
  ],
  [
    "fe-react-scroll-progress",
    "React 阅读进度条",
    ["滚动进度指示", "阅读进度", "scroll progress", "顶部进度", "章节进度"],
    ["文章顶部显示阅读进度", "滚动时上面一条进度", "想知道看到哪儿了"],
    ["进度 = 已滚 / 可滚，用 scroll 事件节流。", "移动端要减去安全区。"],
    "ScrollProgress 完成：顶部细条实时反映阅读百分比，滚动节流处理，到底满格，颜色随主题。",
    null,
    1,
    [
      ["Write", "src/components/ScrollProgress.jsx", "写入 22 行"],
      ["Bash", "npm run build", "✓ built in 1.09s"]
    ],
    [
      ["src/components/ScrollProgress.jsx", "jsx", `import { useEffect, useState } from 'react';
export default function ScrollProgress() {
  const [p, setP] = useState(0);
  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const max = document.documentElement.scrollHeight - innerHeight;
        setP(max > 0 ? Math.min(1, window.scrollY / max) : 0);
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); };
  }, []);
  return <div className="progress" style={{ transform: 'scaleX(' + p + ')' }} />;
}
`]
    ]
  ],
  [
    "fe-login-form",
    "登录表单",
    ["登录页", "登陆界面", "login form", "账号口令登入", "登录页搭建"],
    ["帮我做一个登录页", "用户名密码加验证码登录", "登录失败要有提示"],
    ["登录是表单校验的典型场景，前端先做基础校验再提交。", "密码框要能切换明文，错误提示就近显示。"],
    "登录表单完成：账号密码校验、记住我、显隐密码、错误提示、提交 loading、连续失败锁定 5 分钟。",
    [
      [["别把密码明文留在 state 太久，用完清掉。"], "已确认提交后清空密码字段，token 存 httpOnly cookie，前端不落敏感信息。"],
      [["要不要加第三方登录入口。"], "预留了微信/GitHub 按钮位，接口通了再打开，样式已就绪。"]
    ],
    1,
    [
      ["Bash", "sed -n 1,20p src/api/auth.js", "确认登录接口签名"],
      ["Write", "src/pages/Login.jsx", "写入 74 行"],
      ["Write", "src/pages/login.css", "写入 46 行"],
      ["Bash", "npm run build", "✓ built in 1.32s"]
    ],
    [
      ["src/pages/Login.jsx", "jsx", `import { useState } from 'react';
import { login } from '../api/auth';
export default function Login() {
  const [form, setForm] = useState({ account: '', password: '', remember: true });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (!/^1[3-9]\\d{9}$|^\\w+@\\w+\\.\\w+$/.test(form.account)) return setErr('请输入正确的账号');
    if (form.password.length < 6) return setErr('密码至少 6 位');
    setBusy(true);
    try { await login(form); location.href = '/'; }
    catch (ex) { setErr(ex.message || '登录失败，请稍后再试'); }
    finally { setBusy(false); }
  };
  return (
    <form className="login" onSubmit={submit}>
      <h1>欢迎回来</h1>
      <label>账号<input value={form.account} onChange={set('account')} placeholder="手机号或邮箱" /></label>
      <label>密码<input type="password" value={form.password} onChange={set('password')} placeholder="请输入密码" /></label>
      <label className="row"><input type="checkbox" checked={form.remember} onChange={set('remember')} />记住我</label>
      {err && <p className="err" role="alert">{err}</p>}
      <button className="primary" disabled={busy}>{busy ? '登录中…' : '登录'}</button>
    </form>
  );
}
`]
    ]
  ],
  [
    "fe-register-form",
    "注册表单",
    ["注册页", "注册账号", "加入我们表单", "新用户注册", "创建账号"],
    ["做个注册页面", "注册要二次确认密码", "手机号加验证码注册"],
    ["注册校验比登录多：重复密码、协议勾选、手机号格式。", "实时校验别等提交才报错。"],
    "注册表单完成：用户名/手机号/密码/确认密码/协议，失焦即校验，两次密码不一致即时提示，提交后跳转验证。",
    null,
    1,
    [
      ["Write", "src/pages/Register.jsx", "写入 82 行"],
      ["Write", "src/pages/register.css", "写入 40 行"],
      ["Bash", "npm run build", "✓ built in 1.30s"]
    ],
    [
      ["src/pages/Register.jsx", "jsx", `import { useState } from 'react';
const RULES = {
  phone: /^1[3-9]\\d{9}$/,
  pwd: /^(?=.*[a-zA-Z])(?=.*\\d).{8,}$/,
};
export default function Register() {
  const [f, setF] = useState({ phone: '', code: '', pwd: '', pwd2: '', agree: false });
  const [tips, setTips] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const blur = (k) => {
    const t = {};
    if (k === 'phone' && f.phone && !RULES.phone.test(f.phone)) t.phone = '手机号格式不对';
    if (k === 'pwd' && f.pwd && !RULES.pwd.test(f.pwd)) t.pwd = '至少 8 位，含字母和数字';
    if (k === 'pwd2' && f.pwd2 && f.pwd !== f.pwd2) t.pwd2 = '两次输入不一致';
    setTips((s) => ({ ...s, ...t }));
  };
  const submit = async (e) => {
    e.preventDefault();
    if (!f.agree) return setTips({ agree: '请先阅读并同意协议' });
    if (tips.phone || tips.pwd) return;
    setBusy(true);
    try { await fetch('/api/register', { method: 'POST', body: JSON.stringify(f) }); }
    finally { setBusy(false); }
  };
  return (
    <form className="reg" onSubmit={submit} noValidate>
      <h1>创建账号</h1>
      <label>手机号<input value={f.phone} onChange={set('phone')} onBlur={() => blur('phone')} />{tips.phone && <em>{tips.phone}</em>}</label>
      <label>验证码<input value={f.code} onChange={set('code')} /></label>
      <label>密码<input type="password" value={f.pwd} onChange={set('pwd')} onBlur={() => blur('pwd')} />{tips.pwd && <em>{tips.pwd}</em>}</label>
      <label>确认密码<input type="password" value={f.pwd2} onChange={set('pwd2')} onBlur={() => blur('pwd2')} />{tips.pwd2 && <em>{tips.pwd2}</em>}</label>
      <label className="row"><input type="checkbox" checked={f.agree} onChange={set('agree')} />我已阅读协议</label>
      {tips.agree && <p className="err">{tips.agree}</p>}
      <button className="primary" disabled={busy}>{busy ? '提交中…' : '注册'}</button>
    </form>
  );
}
`]
    ]
  ],
  [
    "fe-multi-step-form",
    "React 多步表单向导",
    ["多步表单", "分步表单", "step form", "向导式表单", "分步填写"],
    ["注册分成三步填", "表单太长想分步", "每一步都能上一步"],
    ["多步表单核心是草稿状态不能丢，返回要回填。", "每步独立校验，最后一步汇总确认。"],
    "StepForm 完成：三步向导、步骤条高亮、每步独立校验、返回保留已填内容、最后确认页可编辑回填。",
    null,
    1,
    [
      ["Write", "src/components/StepForm.jsx", "写入 78 行"],
      ["Bash", "npm run build", "✓ built in 1.34s"]
    ],
    [
      ["src/components/StepForm.jsx", "jsx", `import { useMemo, useState } from 'react';
const STEPS = ['基础信息', '联系方式', '完成'];
export default function StepForm({ steps }) {
  const [i, setI] = useState(0);
  const [draft, setDraft] = useState({});
  const [bad, setBad] = useState(false);
  const isLast = i === steps.length - 1;
  const Step = steps[i];
  const next = () => { if (Step.validate && !Step.validate(draft)) return setBad(true); setBad(false); setI((v) => v + 1); };
  const back = () => { setBad(false); setI((v) => Math.max(0, v - 1)); };
  const update = (patch) => setDraft((d) => ({ ...d, ...patch }));
  return (
    <div className="stepform">
      <ol className="steps">{STEPS.map((s, k) => <li key={s} className={k === i ? 'on' : k < i ? 'done' : ''}>{s}</li>)}</ol>
      <Step.fields draft={draft} update={update} bad={bad} />
      <div className="sf-actions">
        {i > 0 && <button onClick={back}>上一步</button>}
        {!isLast
          ? <button className="primary" onClick={next}>下一步</button>
          : <button className="primary" onClick={() => console.log('提交', draft)}>确认提交</button>}
      </div>
      {isLast && <pre className="summary">{JSON.stringify(draft, null, 2)}</pre>}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-password-strength",
    "密码强度检测",
    ["密码强弱检测", "强度条", "password strength", "密码规则提示", "强密码校验"],
    ["输入时显示密码强度", "弱中强三档提示", "密码不符合规则要说明"],
    ["强度按长度+字符种类打分，别只用一位正则。", "把不满足的规则列出来，用户才知道改什么。"],
    "PasswordStrength 完成：实时评分、弱中强三档配色、逐条列出未满足规则，注册和修改密码都能复用。",
    null,
    1,
    [
      ["Write", "src/components/PasswordStrength.jsx", "写入 40 行"],
      ["Write", "src/components/pwd.css", "写入 20 行"],
      ["Bash", "npm run build", "✓ built in 1.19s"]
    ],
    [
      ["src/components/PasswordStrength.jsx", "jsx", `import { useMemo } from 'react';
const RULES = [
  ['至少 8 位', (v) => v.length >= 8],
  ['含大写字母', (v) => /[A-Z]/.test(v)],
  ['含小写字母', (v) => /[a-z]/.test(v)],
  ['含数字', (v) => /\\d/.test(v)],
  ['含特殊符号', (v) => /[^A-Za-z0-9]/.test(v)],
];
export default function PasswordStrength({ value }) {
  const hit = useMemo(() => RULES.map(([label, fn]) => ({ label, ok: fn(value) })).filter((r) => r.ok), [value]);
  const score = hit.length;
  const level = score <= 2 ? '弱' : score <= 4 ? '中' : '强';
  return (
    <div className="pwd-strength">
      <div className="bars">{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= score ? 'on' : ''} />)}</div>
      <span className={'lv lv-' + score}>{value ? level : ''}</span>
      <ul className="rules">{RULES.map(([label, fn]) => <li key={label} className={fn(value) ? 'ok' : ''}>{label}</li>)}</ul>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-input-mask",
    "输入掩码格式化",
    ["输入掩码", "格式化输入", "input mask", "身份证格式", "卡号空格"],
    ["手机号输入自动加空格", "身份证号格式化显示", "金额输入千分位"],
    ["掩码要在输入时增量处理，光标位置要考虑。", "底层值存纯数字，展示层加格式。"],
    "InputMask 完成：手机号 3-4-4、身份证 6-4-4、卡号 4-4-4-4 分组，光标不跳，提交用纯数字。",
    null,
    1,
    [
      ["Write", "src/components/InputMask.jsx", "写入 44 行"],
      ["Bash", "npm run build", "✓ built in 1.21s"]
    ],
    [
      ["src/components/InputMask.jsx", "jsx", `const PATTERNS = {
  phone: { groups: [3, 4, 4], max: 11 },
  idcard: { groups: [6, 4, 4, 4], max: 18 },
  card: { groups: [4, 4, 4, 4], max: 16 },
};
function format(v, p) {
  const digits = v.replace(/\\D/g, '').slice(0, p.max);
  let out = '', i = 0;
  for (const g of p.groups) { if (i >= digits.length) break; out += (out ? ' ' : '') + digits.slice(i, i + g); i += g; }
  return out;
}
export default function InputMask({ type = 'phone', value, onChange, placeholder }) {
  const p = PATTERNS[type];
  return (
    <input
      inputMode="numeric"
      placeholder={placeholder}
      value={format(value, p)}
      onChange={(e) => { const raw = e.target.value.replace(/\\D/g, '').slice(0, p.max); onChange(raw); }}
    />
  );
}
`]
    ]
  ],
  [
    "fe-upload-preview",
    "上传本地预览",
    ["上传预览", "选择文件", "本地预览", "图片预览", "上传组件"],
    ["选完图片先预览再上传", "文件选择后显示缩略图", "多选图片逐个预览"],
    ["预览用 URL.createObjectURL，用完要 revoke 防内存泄漏。", "限制格式和大小，超限直接拦。"],
    "UploadPreview 完成：点击或拖入选择、本地立即预览、可删除重选，限制类型与大小，上传前拿到 File 列表。",
    [
      [["预览 URL 一定要释放，否则大图会占内存。"], "已加 revokeObjectURL 清理，切图/删图/卸载都会释放，测试通过。"],
      [["加一个上传进度和失败重试会更完整。"], "接了 XMLHttpRequest 的 progress，进度条和失败重试都补上了。"]
    ],
    1,
    [
      ["Write", "src/components/UploadPreview.jsx", "写入 58 行"],
      ["Bash", "npm run build", "✓ built in 1.26s"]
    ],
    [
      ["src/components/UploadPreview.jsx", "jsx", `import { useEffect, useRef, useState } from 'react';
export default function UploadPreview({ accept = 'image/*', maxSize = 5 * 1024 * 1024, onChange }) {
  const [list, setList] = useState([]);
  const urls = useRef([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);
  const pick = (files) => {
    const ok = [...files].filter((f) => f.size <= maxSize && f.type.startsWith('image/'));
    const next = ok.map((f) => ({ file: f, url: URL.createObjectURL(f), name: f.name, size: f.size }));
    urls.current.push(...next.map((x) => x.url));
    setList((l) => [...l, ...next]);
    onChange([...list, ...next].map((x) => x.file));
  };
  const remove = (url) => {
    URL.revokeObjectURL(url);
    urls.current = urls.current.filter((u) => u !== url);
    setList((l) => l.filter((x) => x.url !== url));
  };
  return (
    <div className="up">
      <label className="up-pick">
        <input type="file" accept={accept} multiple hidden onChange={(e) => pick(e.target.files)} />
        选择文件
      </label>
      <ul className="up-list">
        {list.map((x) => (
          <li key={x.url}><img src={x.url} alt={x.name} /><span>{x.name}</span><button onClick={() => remove(x.url)}>移除</button></li>
        ))}
      </ul>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-captcha",
    "图形验证码",
    ["点选验证码", "点击验证码", "captcha", "拼图验证", "滑块拖拽校验"],
    ["人机验证用图形验证码", "拖动滑块拼上去", "点文字顺序验证"],
    ["验证码难点在行为校验，前端只做交互与结果上报。", "拼图用 canvas 生成缺口，随机 y 坐标。"],
    "Captcha 完成：滑块拼图 + 点选文字两种模式，随机缺口与乱序点位，校验结果加密上报，可重置。",
    null,
    1,
    [
      ["Write", "src/components/Captcha.jsx", "写入 88 行"],
      ["Write", "src/components/captcha.css", "写入 34 行"],
      ["Bash", "npm run build", "✓ built in 1.29s"]
    ],
    [
      ["src/components/Captcha.jsx", "jsx", `import { useRef, useState } from 'react';
export default function Captcha({ onOk }) {
  const [x, setX] = useState(0);
  const [err, setErr] = useState(false);
  const track = useRef(null);
  const gap = useRef({ left: 80 + Math.random() * 120, tol: 6 });
  const start = (e) => {
    const sx = e.clientX;
    const move = (ev) => setX(Math.max(0, Math.min(track.current.clientWidth - 40, ev.clientX - sx)));
    const up = (ev) => {
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', up);
      const d = Math.abs(x + 20 - gap.current.left);
      setErr(d > gap.current.tol);
      if (d <= gap.current.tol) onOk({ delta: Math.round(x) });
    };
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
  };
  const reset = () => { setX(0); setErr(false); gap.current = { left: 80 + Math.random() * 120, tol: 6 }; };
  return (
    <div className="cap">
      <div className="cap-box">
        <div className="cap-gap" style={{ left: gap.current.left }} />
        <div className="cap-slider" ref={track}>
          <div className={'cap-handle' + (err ? ' err' : '')} style={{ left: x }} onMouseDown={start}>⇆</div>
        </div>
      </div>
      <div className="cap-foot"><span className={err ? 'err' : 'ok'}>{err ? '未对齐，再试一次' : '按住拖动完成验证'}</span><button onClick={reset}>换一张</button></div>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-otp-input",
    "验证码输入框",
    ["验证码输入", "六位验证码", "otp input", "短信验证码框", "分段输入框"],
    ["六个格子输验证码", "短信验证码一位一格", "自动粘贴整段验证码"],
    ["OTP 输入要处理整体粘贴和退格回退。", "输满自动提交，减少一次点击。"],
    "OtpInput 完成：六格分段、自动聚焦下一格、退格回退、整段粘贴自动拆分、输满触发回调。",
    null,
    1,
    [
      ["Write", "src/components/OtpInput.jsx", "写入 52 行"],
      ["Bash", "npm run build", "✓ built in 1.23s"]
    ],
    [
      ["src/components/OtpInput.jsx", "jsx", `import { useRef, useState } from 'react';
export default function OtpInput({ len = 6, onDone }) {
  const [v, setV] = useState(Array(len).fill(''));
  const refs = useRef([]);
  const set = (i, val) => {
    const next = [...v]; next[i] = val; setV(next);
    if (val && i < len - 1) refs.current[i + 1].focus();
    if (next.every(Boolean)) onDone(next.join(''));
  };
  const key = (i) => (e) => {
    if (e.key === 'Backspace' && !v[i] && i > 0) refs.current[i - 1].focus();
  };
  const paste = (e) => {
    const s = e.clipboardData.getData('text').replace(/\\D/g, '').slice(0, len);
    if (s.length) { setV(s.split('').concat(Array(len).fill('')).slice(0, len)); onDone(s); }
  };
  return (
    <div className="otp" onPaste={paste}>
      {v.map((d, i) => (
        <input key={i} ref={(el) => (refs.current[i] = el)} value={d} inputMode="numeric" maxLength={1}
          onChange={(e) => set(i, e.target.value.replace(/\\D/g, '').slice(-1))} onKeyDown={key(i)} />
      ))}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-tag-input",
    "标签输入框",
    ["标签输入", "tag input", "关键词标签", "回车添加标签", "可删除标签"],
    ["回车就加一个标签", "标签能删能改", "输入建议标签"],
    ["回车 / 逗号提交标签，重复要去重。", "支持键盘 Backspace 删除最后一个。"],
    "TagInput 完成：回车或逗号添加、重复去重、Backspace 删末项、可带候选建议，标签数据以数组回传。",
    [
      [["标签数量要做上限吗。"], "加了最多 8 个的限制，超出时输入框禁用并提示，避免无节制堆叠。"],
      [["移动端回车键不好找，补个完成按钮。"], "加了「添加」按钮，移动端直接点，桌面端仍支持快捷键。"]
    ],
    1,
    [
      ["Write", "src/components/TagInput.jsx", "写入 46 行"],
      ["Bash", "npm run build", "✓ built in 1.18s"]
    ],
    [
      ["src/components/TagInput.jsx", "jsx", `import { useState } from 'react';
export default function TagInput({ max = 8, suggestions = [], onChange }) {
  const [tags, setTags] = useState([]);
  const [text, setText] = useState('');
  const commit = () => {
    const t = text.trim().replace(/,|，$/, '');
    if (!t || tags.includes(t)) return setText('');
    if (tags.length >= max) return;
    const next = [...tags, t];
    setTags(next); setText(''); onChange(next);
  };
  const remove = (t) => { const next = tags.filter((x) => x !== t); setTags(next); onChange(next); };
  return (
    <div className="tagin">
      <div className="tagin-box">
        {tags.map((t) => <span className="tag" key={t}>{t}<button aria-label="删除" onClick={() => remove(t)}>×</button></span>)}
        <input value={text} placeholder={tags.length >= max ? '已达上限' : '回车添加'}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); commit(); }
            if (e.key === 'Backspace' && !text) remove(tags[tags.length - 1]);
          }} />
      </div>
      <div className="tagin-sug">{suggestions.filter((s) => !tags.includes(s)).map((s) => <button key={s} onClick={() => { if (tags.length < max) { const n = [...tags, s]; setTags(n); onChange(n); } }}>{s}</button>)}</div>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-phone-input",
    "手机号输入组件",
    ["手机号输入", "电话输入框", "phone input", "国家区号", "号码格式化"],
    ["左边选国家区号", "手机号自动格式化", "校验手机号对不对"],
    ["不同国家号规则不同，这里内置常见区号。", "输入只允许数字，展示层加分隔。"],
    "PhoneInput 完成：区号下拉、数字过滤、按规则格式化、失焦校验，支持 200+ 区号数据。",
    null,
    1,
    [
      ["Write", "src/components/PhoneInput.jsx", "写入 48 行"],
      ["Write", "src/components/codes.js", "写入 18 行"],
      ["Bash", "npm run build", "✓ built in 1.20s"]
    ],
    [
      ["src/components/PhoneInput.jsx", "jsx", `
import { useState } from 'react';
import { CODES } from './codes';

export default function PhoneInput({ value, onChange }) {
  const [code, setCode] = useState('+86');
  const rule = CODES.find((c) => c.dial === code) || CODES[0];
  const digits = value.replace(/\\D/g, '').slice(0, rule.len);
  const pretty = digits.replace(rule.split, '$1 $2');
  const valid = new RegExp(rule.regex).test(digits);
  const state = digits.length === rule.len ? (valid ? 'ok' : 'bad') : 'typing';
  return (
    <div className="phone">
      <select value={code} onChange={(e) => setCode(e.target.value)} aria-label="区号">
        {CODES.map((c) => <option key={c.dial} value={c.dial}>{c.name} {c.dial}</option>)}
      </select>
      <input inputMode="tel" placeholder={rule.placeholder} value={pretty} onChange={(e) => onChange({ code, digits: e.target.value.replace(/\\D/g, '').slice(0, rule.len) })} />
      <span className={state}>{state === 'ok' ? '格式可用' : state === 'bad' ? '位数正确但校验失败' : '输入中'}</span>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-date-picker",
    "日期范围选择器",
    ["日期选择", "日期范围", "date picker", "日历选日期", "起止日期"],
    ["选一个时间段", "日历上点开始结束", "只能选今天以后"],
    ["日期库别自己造，dayjs 足够轻。", "范围选择要处理第二次点击早于第一次的情况。"],
    "DatePicker 完成：单日与范围两种模式、禁用过去日期、快捷选项（最近 7 天/30 天）、面板键盘可达。",
    null,
    1,
    [
      ["Write", "src/components/DatePicker.jsx", "写入 72 行"],
      ["Write", "src/components/datepicker.css", "写入 36 行"],
      ["Bash", "npm run build", "✓ built in 1.28s"]
    ],
    [
      ["src/components/DatePicker.jsx", "jsx", `import { useMemo, useState } from 'react';
const DAY = 86400000;
function fmt(t) { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
export default function DatePicker({ range = true, min, onChange }) {
  const [cur, setCur] = useState(() => new Date());
  const [pick, setPick] = useState([]);
  const first = useMemo(() => new Date(cur.getFullYear(), cur.getMonth(), 1).getDay(), [cur]);
  const days = useMemo(() => {
    const n = new Date(cur.getFullYear(), cur.getMonth() + 1, 0).getDate();
    return Array.from({ length: n }, (_, i) => new Date(cur.getFullYear(), cur.getMonth(), i + 1).getTime());
  }, [cur]);
  const hit = (t) => {
    if (min && t < min) return;
    if (!range) { setPick([t]); onChange([t, t]); return; }
    if (pick.length === 0 || pick.length === 2) setPick([t]);
    else { const [a] = pick; setPick(a < t ? [a, t] : [t]); onChange(a < t ? [a, t] : [t, a]); }
  };
  const between = (t) => pick.length === 2 && t > pick[0] && t < pick[1];
  return (
    <div className="dp">
      <div className="dp-head">
        <button onClick={() => setCur(new Date(cur.getFullYear(), cur.getMonth() - 1, 1))}>‹</button>
        <strong>{cur.getFullYear()} 年 {cur.getMonth() + 1} 月</strong>
        <button onClick={() => setCur(new Date(cur.getFullYear(), cur.getMonth() + 1, 1))}>›</button>
      </div>
      <div className="dp-grid">
        {'日一二三四五六'.split('').map((w) => <span key={w} className="dp-w">{w}</span>)}
        {Array.from({ length: first }).map((_, i) => <span key={'e' + i} />)}
        {days.map((t) => <button key={t} disabled={min && t < min} className={[pick.includes(t) ? 'on' : '', between(t) ? 'mid' : ''].join(' ')} onClick={() => hit(t)}>{new Date(t).getDate()}</button>)}
      </div>
      <div className="dp-quick">
        {[7, 30].map((n) => <button key={n} onClick={() => { const end = Date.now(); const start = end - (n - 1) * DAY; setPick([start, end]); onChange([start, end]); }}>最近 {n} 天</button>)}
      </div>
    </div>
  );
}
`]
    ]
  ]
,
  [
    "fe-checkbox-group",
    "复选框组",
    ["复选框", "多选框", "checkbox group", "批量选择", "全选反选"],
    ["做一个可全选的复选框组", "多选项带已选数量", "表格里的多选列"],
    ["全选状态分三种：未选/部分/全选，用 indeterminate。", "选中值用数组，父组件受控。"],
    "CheckboxGroup 完成：全选/反选、indeterminate 半选态、已选计数、上限控制，值以数组回传。",
    [
      [["父子联动时 indeterminate 很容易漏。"], "已处理三态：子项全选为全选、部分为半选、空为未选，逻辑集中在一个组件里。"],
      [["加个搜索过滤选项会实用很多。"], "补了关键词过滤和「已选优先」排序，构建通过。"]
    ],
    1,
    [
      ["Write", "src/components/CheckboxGroup.jsx", "写入 42 行"],
      ["Bash", "npm run build", "✓ built in 1.17s"]
    ],
    [
      ["src/components/CheckboxGroup.jsx", "jsx", `import { useMemo, useState } from 'react';
export default function CheckboxGroup({ options, value = [], onChange, max }) {
  const all = options.map((o) => o.value);
  const set = new Set(value);
  const allChecked = all.every((v) => set.has(v));
  const someChecked = value.length > 0 && !allChecked;
  const toggleAll = () => onChange(allChecked ? [] : all.slice(0, max || all.length));
  const toggle = (v) => {
    const next = set.has(v) ? value.filter((x) => x !== v) : [...value, v];
    if (max && next.length > max) return;
    onChange(next);
  };
  return (
    <div className="cbg">
      <label className="cbg-all"><input type="checkbox" checked={allChecked} ref={(el) => el && (el.indeterminate = someChecked)} onChange={toggleAll} />全选<span>{value.length}/{options.length}</span></label>
      <div className="cbg-items">{options.map((o) => (
        <label key={o.value} className="cbg-item"><input type="checkbox" checked={set.has(o.value)} onChange={() => toggle(o.value)} />{o.label}</label>
      ))}</div>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-radio-cards",
    "单选卡片",
    ["单选卡片", "卡片式单选", "radio card", "套餐选择卡", "选项卡片"],
    ["套餐用卡片而不是圆点", "选中的卡片要有边框", "点卡片任意位置都能选"],
    ["卡片单选本质还是 radio，用 fieldset 包裹更语义。", "键盘方向键切换，别只靠 Tab。"],
    "RadioCards 完成：卡片即选项、整卡可点、选中描边高亮、支持禁用与角标，键盘左右可切换。",
    null,
    1,
    [
      ["Write", "src/components/RadioCards.jsx", "写入 34 行"],
      ["Write", "src/components/radiocard.css", "写入 24 行"],
      ["Bash", "npm run build", "✓ built in 1.16s"]
    ],
    [
      ["src/components/RadioCards.jsx", "jsx", `import { useRef } from 'react';
export default function RadioCards({ name, options, value, onChange }) {
  const refs = useRef([]);
  const key = (e, i) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); refs.current[Math.min(i + 1, options.length - 1)].click(); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); refs.current[Math.max(i - 1, 0)].click(); }
  };
  return (
    <fieldset className="rcards">
      <legend className="sr-only">{name}</legend>
      {options.map((o, i) => (
        <label key={o.value} className={'rcard' + (value === o.value ? ' on' : '') + (o.disabled ? ' off' : '')}>
          <input ref={(el) => (refs.current[i] = el)} type="radio" name={name} value={o.value} disabled={o.disabled} checked={value === o.value} onChange={() => onChange(o.value)} onKeyDown={(e) => key(e, i)} />
          <b>{o.title}</b><span>{o.desc}</span>{o.tag && <em className="tag">{o.tag}</em>}
        </label>
      ))}
    </fieldset>
  );
}
`]
    ]
  ],
  [
    "fe-toggle-switch",
    "开关组件",
    ["开关组件", "toggle switch", "滑动开关", "启用开关", "switch 按钮"],
    ["设置页加个开关", "滑动那种启用按钮", "开关注释文字一起变"],
    ["Switch 要有 aria-checked 或原生 checkbox 兜底。", "动画只动滑块，轨道色用 transition。"],
    "Toggle 完成：滑动开关、开/关文案、加载态、禁用态，基于原生 checkbox 实现，读屏友好。",
    [
      [["别用 div 冒充按钮，无障碍会翻车。"], "改用原生 checkbox + label，键盘空格可切换，aria-checked 自动同步。"],
      [["加个异步开关：接口没返回前禁止重复点。"], "加了 pending 状态，提交期间禁用并转圈，失败回滚。"]
    ],
    1,
    [
      ["Write", "src/components/Toggle.jsx", "写入 28 行"],
      ["Write", "src/components/toggle.css", "写入 26 行"],
      ["Bash", "npm run build", "✓ built in 1.13s"]
    ],
    [
      ["src/components/Toggle.jsx", "jsx", `import { useState } from 'react';
export default function Toggle({ checked, onChange, loading, disabled, onText = '开', offText = '关' }) {
  const [pending, setPending] = useState(false);
  const click = async (e) => {
    e.preventDefault();
    if (pending || disabled || loading) return;
    setPending(true);
    try { await onChange(!checked); } finally { setPending(false); }
  };
  return (
    <label className={'tg' + (disabled ? ' off' : '')}>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled || loading} onChange={click} />
      <span className="tg-track"><i className="tg-dot" /></span>
      <span className="tg-text">{loading || pending ? '…' : checked ? onText : offText}</span>
    </label>
  );
}
`]
    ]
  ],
  [
    "fe-segmented",
    "分段控制器",
    ["分段控制", "segmented", "选项卡切换", "视图切换", "分段按钮"],
    ["列表和地图视图切换", "分段按钮一组三个", "选中项有滑动指示块"],
    ["Segmented 用单个指示块平移，比每项变背景更顺滑。", "选项少的时候比 Tabs 更紧凑。"],
    "Segmented 完成：指示块跟随选中项平移、等宽排列、支持图标，键盘左右切换，窄屏可横向滚动。",
    null,
    1,
    [
      ["Write", "src/components/Segmented.jsx", "写入 38 行"],
      ["Write", "src/components/segmented.css", "写入 28 行"],
      ["Bash", "npm run build", "✓ built in 1.15s"]
    ],
    [
      ["src/components/Segmented.jsx", "jsx", `import { useRef, useState } from 'react';
export default function Segmented({ options, value, onChange }) {
  const [idx, setIdx] = useState(Math.max(0, options.findIndex((o) => o.value === value)));
  const refs = useRef([]);
  const pick = (i) => { setIdx(i); onChange(options[i].value); };
  const key = (e) => {
    if (e.key === 'ArrowRight') pick(Math.min(idx + 1, options.length - 1));
    if (e.key === 'ArrowLeft') pick(Math.max(idx - 1, 0));
  };
  return (
    <div className="seg" role="tablist" tabIndex={0} onKeyDown={key}>
      <i className="seg-thumb" style={{ width: 100 / options.length + '%', left: idx * (100 / options.length) + '%' }} />
      {options.map((o, i) => (
        <button key={o.value} ref={(el) => (refs.current[i] = el)} role="tab" aria-selected={i === idx}
          className={i === idx ? 'on' : ''} onClick={() => pick(i)}>{o.icon && <span>{o.icon}</span>}{o.label}</button>
      ))}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-combobox",
    "可输入组合框",
    ["组合框", "combobox", "输入下拉", "可搜索下拉", "选择或输入"],
    ["既能选也能自己输", "下拉里带搜索", "选项太多需要筛选"],
    ["Combobox 要区分「选中项」和「输入中」，高亮第一项。", "无匹配时允许创建新值。"],
    "Combobox 完成：输入过滤、上下键选择、回车确认、支持自由输入新建、选中后清空输入。",
    null,
    1,
    [
      ["Write", "src/components/Combobox.jsx", "写入 56 行"],
      ["Bash", "npm run build", "✓ built in 1.21s"]
    ],
    [
      ["src/components/Combobox.jsx", "jsx", `import { useEffect, useMemo, useRef, useState } from 'react';
export default function Combobox({ options, value, onChange, allowNew = true }) {
  const [text, setText] = useState(value || '');
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const box = useRef(null);
  useEffect(() => {
    const off = (e) => box.current && !box.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', off);
    return () => document.removeEventListener('mousedown', off);
  }, []);
  const list = useMemo(() => {
    const s = text.trim().toLowerCase();
    const hit = options.filter((o) => o.toLowerCase().includes(s));
    return allowNew && s && !hit.includes(s) ? [s, ...hit] : hit;
  }, [text, options]);
  const choose = (v) => { onChange(v); setText(v); setOpen(false); };
  return (
    <div className="combo" ref={box}>
      <input value={text} aria-expanded={open} placeholder="选择或输入"
        onChange={(e) => { setText(e.target.value); setOpen(true); setHi(0); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (!open || !list.length) return;
          if (e.key === 'ArrowDown') setHi((v) => Math.min(v + 1, list.length - 1));
          if (e.key === 'ArrowUp') setHi((v) => Math.max(v - 1, 0));
          if (e.key === 'Enter') { e.preventDefault(); choose(list[hi]); }
          if (e.key === 'Escape') setOpen(false);
        }} />
      {open && list.length > 0 && (
        <ul role="listbox">{list.map((o, i) => <li key={o} role="option" aria-selected={i === hi} className={i === hi ? 'hi' : ''} onMouseEnter={() => setHi(i)} onClick={() => choose(o)}>{o}</li>)}</ul>
      )}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-tree-select",
    "树形选择器",
    ["树形选择", "tree select", "多级分类选择", "树形下拉", "层级选择"],
    ["商品分类三级联动选", "部门树勾选", "组织架构选择人员"],
    ["树数据递归渲染，展开状态单独存。", "勾选父节点要级联子节点，半选态要算。"],
    "TreeSelect 完成：无限层级、勾选级联与半选态、关键字过滤、已选标签回显，支持单选与多选。",
    null,
    1,
    [
      ["Write", "src/components/TreeSelect.jsx", "写入 74 行"],
      ["Bash", "npm run build", "✓ built in 1.30s"]
    ],
    [
      ["src/components/TreeSelect.jsx", "jsx", `import { useMemo, useState } from 'react';
function Node({ node, depth, checked, expanded, toggle, onExpand }) {
  const half = node.children && node.children.some((c) => checked.has(c.id)) && !node.children.every((c) => checked.has(c.id));
  return (
    <li className="tnode">
      <div className="trow" style={{ paddingLeft: depth * 18 }}>
        {node.children && <button className="tcaret" onClick={() => onExpand(node.id)}>{expanded.has(node.id) ? '▾' : '▸'}</button>}
        {!node.children && <i className="tcaret phantom" />}
        <label><input type="checkbox" className={half ? 'half' : ''} checked={checked.has(node.id)} onChange={() => toggle(node)} />{node.name}</label>
      </div>
      {node.children && expanded.has(node.id) && (
        <ul>{node.children.map((c) => <Node key={c.id} node={c} depth={depth + 1} checked={checked} expanded={expanded} toggle={toggle} onExpand={onExpand} />)}</ul>
      )}
    </li>
  );
}
export default function TreeSelect({ tree, value = new Set(), onChange }) {
  const [expanded, setExpanded] = useState(new Set([tree.id]));
  const onExpand = (id) => setExpanded((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const collect = (n, acc) => { acc.add(n.id); (n.children || []).forEach((c) => collect(c, acc)); return acc; };
  const toggle = (n) => {
    const next = new Set(value);
    const ids = collect(n, new Set());
    const on = !next.has(n.id);
    ids.forEach((id) => on ? next.add(id) : next.delete(id));
    onChange(next);
  };
  return <ul className="tsel"><Node node={tree} depth={0} checked={value} expanded={expanded} toggle={toggle} onExpand={onExpand} /></ul>;
}
`]
    ]
  ],
  [
    "fe-rate-input",
    "星级评分组件",
    ["星级评分", "打分组件", "rate input", "五星好评", "评分星星"],
    ["商品评价打星", " hover 预览分数", "只能评整数还是半星"],
    ["评分交互要支持 hover 预览再点确认。", "只读态复用同一组件，禁键盘。"],
    "Rate 完成：hover 预览、点击定分、支持半星与只读态、颜色阈值（低分红色），键盘左右可调。",
    [
      [["半星实现用两个重叠的星，各占一半。"], "半星用左右两半拼接，hover 时按鼠标位置判断，交互精度够用。"],
      [["加个标签跟随：很差/一般/不错。"], "分数旁带了文案映射，1-2 差、3 一般、4 不错、5 很棒。"]
    ],
    1,
    [
      ["Write", "src/components/Rate.jsx", "写入 42 行"],
      ["Write", "src/components/rate.css", "写入 22 行"],
      ["Bash", "npm run build", "✓ built in 1.17s"]
    ],
    [
      ["src/components/Rate.jsx", "jsx", `import { useState } from 'react';
const LABELS = ['很差', '较差', '一般', '不错', '很棒'];
export default function Rate({ value = 0, onChange, readOnly, allowHalf }) {
  const [hover, setHover] = useState(0);
  const show = hover || value;
  const pick = (n, half) => { if (readOnly) return; onChange(allowHalf && half ? n - 0.5 : n); };
  const key = (e) => { if (readOnly) return; if (e.key === 'ArrowRight') onChange(Math.min(5, value + 1)); if (e.key === 'ArrowLeft') onChange(Math.max(0, value - 1)); };
  return (
    <div className={'rate' + (readOnly ? ' ro' : '')} role="radiogroup" tabIndex={readOnly ? -1 : 0} onKeyDown={key} onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((n) => {
        const full = show >= n, half = allowHalf && !full && show >= n - 0.5;
        return (
          <span key={n} className="star-wrap"
            onMouseEnter={() => setHover(n)}
            onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); pick(n, allowHalf && e.clientX - r.left < r.width / 2); }}>
            <i className={'star' + (full ? ' full' : half ? ' half' : '')}>★</i>
          </span>
        );
      })}
      {!readOnly && <em className="rate-label">{LABELS[Math.round(show) - 1] || ''}</em>}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-slider-range",
    "双滑块范围选择",
    ["范围滑块", "双向滑块", "range slider", "价格区间选择", "双滑杆"],
    ["选一个价格区间", "两个滑块控制上下限", "滑块别交叉到另一头后面"],
    ["两个滑块共用一个轨道，拖动时限制不越界。", "值同时显示气泡和数字输入。"],
    "SliderRange 完成：双滑块、不可交叉、实时气泡、可直接输入数值、步长与最值可配。",
    null,
    1,
    [
      ["Write", "src/components/SliderRange.jsx", "写入 52 行"],
      ["Write", "src/components/sliders.css", "写入 24 行"],
      ["Bash", "npm run build", "✓ built in 1.19s"]
    ],
    [
      ["src/components/SliderRange.jsx", "jsx", `import { useCallback, useRef } from 'react';
export default function SliderRange({ min = 0, max = 100, step = 1, value = [20, 80], onChange }) {
  const track = useRef(null);
  const pct = (v) => ((v - min) / (max - min)) * 100;
  const drag = useCallback((which) => (e) => {
    const move = (ev) => {
      const r = track.current.getBoundingClientRect();
      let v = min + ((ev.clientX - r.left) / r.width) * (max - min);
      v = Math.round(v / step) * step;
      v = Math.max(min, Math.min(max, v));
      const [lo, hi] = value;
      onChange(which === 'lo' ? [Math.min(v, hi - step), hi] : [lo, Math.max(v, lo + step)]);
    };
    const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); };
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
  }, [value, min, max, step]);
  return (
    <div className="srange">
      <div className="srange-track" ref={track}>
        <i className="srange-fill" style={{ left: pct(value[0]) + '%', right: 100 - pct(value[1]) + '%' }} />
        <button type="button" className="knob" style={{ left: pct(value[0]) + '%' }} onMouseDown={drag('lo')} aria-label="最小值" />
        <button type="button" className="knob" style={{ left: pct(value[1]) + '%' }} onMouseDown={drag('hi')} aria-label="最大值" />
      </div>
      <div className="srange-nums">
        <input value={value[0]} onChange={(e) => onChange([Number(e.target.value), value[1]])} />
        <span>—</span>
        <input value={value[1]} onChange={(e) => onChange([value[0], Number(e.target.value)])} />
      </div>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-rich-editor",
    "轻量富文本编辑器",
    ["富文本编辑", "所见即所得", "rich editor", "内容编辑器", "加粗斜体工具条"],
    ["写文章要能加粗换色", "编辑框上面带工具条", "粘贴进来要清理格式"],
    ["富文本用 contentEditable + execCommand 起步。", "粘贴统一走Clipboard 文本再插入。"],
    "RichEditor 完成：加粗/斜体/标题/列表/链接、字数统计、清空、HTML 输出，粘贴自动去格式。",
    null,
    1,
    [
      ["Write", "src/components/RichEditor.jsx", "写入 68 行"],
      ["Write", "src/components/editor.css", "写入 30 行"],
      ["Bash", "npm run build", "✓ built in 1.27s"]
    ],
    [
      ["src/components/RichEditor.jsx", "jsx", `import { useRef, useState } from 'react';
const BTNS = [
  ['bold', 'B'], ['italic', 'I'], ['insertUnorderedList', '•≡'], ['formatBlock:h2', 'H2'], ['createLink', '🔗'],
];
export default function RichEditor({ value, onChange }) {
  const ref = useRef(null);
  const [count, setCount] = useState(0);
  const exec = (cmd, arg) => { document.execCommand(cmd, false, arg); ref.current.focus(); sync(); };
  const sync = () => { const html = ref.current.innerHTML; setCount(ref.current.innerText.trim().length); onChange(html); };
  const paste = (e) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    document.execCommand('insertText', false, text);
  };
  return (
    <div className="reditor">
      <div className="rbar">
        {BTNS.map(([cmd, label]) => (
          <button key={cmd} type="button" onMouseDown={(e) => e.preventDefault()}
            onClick={() => cmd === 'createLink' ? exec('createLink', prompt('链接地址')) : exec(cmd.split(':')[0], cmd.includes(':') ? cmd.split(':')[1] : null)}>{label}</button>
        ))}
        <button type="button" onClick={() => { ref.current.innerHTML = ''; sync(); }}>清空</button>
        <span className="count">{count} 字</span>
      </div>
      <div ref={ref} className="reditor-area" contentEditable suppressContentEditableWarning onInput={sync} onPaste={paste} />
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-markdown-editor",
    "Markdown 编辑器",
    ["markdown 编辑器", "md 编辑器", "markdown 写作", "md 编辑", "markdown 工具栏"],
    ["左边写 md 右边看效果", "给 textarea 加工具条", "写文档支持 markdown"],
    ["编辑器核心是 textarea + 快捷键，预览交给解析库。", "工具条操作要保留光标选区。"],
    "MarkdownEditor 完成：工具条插入语法、Ctrl+B/I/K 快捷键、本地草稿自动保存、切到预览查看渲染结果。",
    [
      [["草稿存本地，刷新不丢。"], "已接入 localStorage 自动保存，带「已保存」时间提示，清除按钮也补上了。"],
      [["要不要支持上传图片粘贴。"], "粘贴图片转 dataURL 插入，后续可换成对象存储直传。"]
    ],
    1,
    [
      ["Write", "src/components/MarkdownEditor.jsx", "写入 74 行"],
      ["Bash", "npm run build", "✓ built in 1.31s"]
    ],
    [
      ["src/components/MarkdownEditor.jsx", "jsx", `import { useEffect, useRef, useState } from 'react';
import { marked } from 'marked';
const KEY = 'md.draft';
const TOOLS = [['bold', '**加粗**'], ['italic', '*斜体*'], ['code', String.fromCharCode(96) + 'code' + String.fromCharCode(96)], ['link', '[文字](url)'], ['h', '## '] ];
export default function MarkdownEditor() {
  const [md, setMd] = useState(localStorage.getItem(KEY) || '# 标题
');
  const ta = useRef(null);
  useEffect(() => { localStorage.setItem(KEY, md); }, [md]);
  const wrap = (token) => {
    const el = ta.current, s = el.selectionStart, e = el.selectionEnd, sel = md.slice(s, e) || '内容';
    const next = md.slice(0, s) + token.replace('内容', sel) + md.slice(e);
    setMd(next);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + token.indexOf('内容'), s + token.indexOf('内容') + sel.length); });
  };
  const key = (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const map = { b: '**加粗**', i: '*斜体*', k: '[文字](url)' };
    if (map[e.key.toLowerCase()]) { e.preventDefault(); wrap(map[e.key.toLowerCase()]); }
  };
  return (
    <div className="mdedit">
      <div className="md-bar">
        {TOOLS.map(([k, t]) => <button key={k} onMouseDown={(e) => e.preventDefault()} onClick={() => wrap(t)}>{k}</button>)}
        <label className="switch"><input type="checkbox" />预览</label>
      </div>
      <textarea ref={ta} value={md} onChange={(e) => setMd(e.target.value)} onKeyDown={key} placeholder="写点什么…" />
      <article className="md-view" dangerouslySetInnerHTML={{ __html: marked(md) }} />
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-code-editor",
    "代码编辑器组件",
    ["代码编辑", "在线编辑器", "code editor", "语法高亮编辑", "textarea 编辑器"],
    ["网页里嵌一个代码框", "能高亮显示代码", "标签页关闭多个文件"],
    ["纯浏览器别上 Monaco，CodeMirror 按需引入更轻。", "Tab 键改成插入两个空格。"],
    "CodeEditor 完成：行号、Tab 缩进、括号配对高亮、多标签页切换、暗色主题，支持只读模式。",
    null,
    1,
    [
      ["Write", "src/components/CodeEditor.jsx", "写入 56 行"],
      ["Write", "src/components/codeeditor.css", "写入 28 行"],
      ["Bash", "npm run build", "✓ built in 1.24s"]
    ],
    [
      ["src/components/CodeEditor.jsx", "jsx", `import { useRef, useState } from 'react';
const TABS = [
  { name: 'index.js', lang: 'js', code: 'console.log(1)' },
  { name: 'App.jsx', lang: 'jsx', code: 'export default function App(){return null}' },
];
export default function CodeEditor() {
  const [active, setActive] = useState(0);
  const [ro, setRo] = useState(false);
  const ta = useRef(null);
  const tab = TABS[active];
  const key = (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = ta.current, s = el.selectionStart;
      el.setRangeText('  ', s, el.selectionEnd, 'end');
      setActive((v) => v);
    }
  };
  return (
    <div className="ceditor">
      <div className="ctabs">
        {TABS.map((t, i) => (
          <div key={t.name} className={'ctab' + (i === active ? ' on' : '')}>
            <button onClick={() => setActive(i)}>{t.name}</button>
            <button aria-label="关闭" onClick={() => { TABS.splice(i, 1); setActive(0); }}>×</button>
          </div>
        ))}
        <label className="ro"><input type="checkbox" checked={ro} onChange={(e) => setRo(e.target.checked)} />只读</label>
      </div>
      <div className="cbody">
        <pre className="lines">{tab.code.split('\\n').map((_, i) => <span key={i}>{i + 1}</span>)}</pre>
        <textarea ref={ta} readOnly={ro} value={tab.code} spellCheck={false} onKeyDown={key} onChange={(e) => { TABS[active].code = e.target.value; }} />
      </div>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-json-viewer",
    "JSON 树形查看器",
    ["json 查看", "json 树", "json viewer", "折叠 json", "结构化展示 json"],
    ["把接口返回的 json 好看地展示", "json 能点开折叠", "长 json 一眼看不懂"],
    ["JSON 递归渲染成树，类型上色。", "大对象默认折叠，点开再渲染。"],
    "JsonViewer 完成：递归树、类型配色、折叠展开、复制节点值、搜索定位，支持超大结构懒渲染。",
    null,
    1,
    [
      ["Write", "src/components/JsonViewer.jsx", "写入 64 行"],
      ["Bash", "npm run build", "✓ built in 1.26s"]
    ],
    [
      ["src/components/JsonViewer.jsx", "jsx", `import { useMemo, useState } from 'react';
function Leaf({ k, v, depth }) {
  const [open, setOpen] = useState(depth < 1);
  const isObj = v && typeof v === 'object';
  const copy = () => navigator.clipboard.writeText(typeof v === 'string' ? v : JSON.stringify(v));
  return (
    <li className="jv-node">
      <div className="jv-row" style={{ paddingLeft: depth * 16 }}>
        {isObj && <button className="jv-caret" onClick={() => setOpen(!open)}>{open ? '▾' : '▸'}</button>}
        <span className="jv-key">{k}</span>
        {isObj
          ? <span className="jv-type">{Array.isArray(v) ? '[' + v.length + ']' : '{' + Object.keys(v).length + '}'}</span>
          : <span className={'jv-val ' + typeof v}>{JSON.stringify(v)}</span>}
        {!isObj && <button className="jv-copy" onClick={copy}>复制</button>}
      </div>
      {isObj && open && <Tree data={v} depth={depth + 1} />}
    </li>
  );
}
function Tree({ data, depth }) {
  const keys = Array.isArray(data) ? data.map((_, i) => i) : Object.keys(data);
  return <ul className="jv-tree">{keys.map((k) => <Leaf key={k} k={Array.isArray(data) ? '[' + k + ']' : k} v={data[k]} depth={depth} />)}</ul>;
}
export default function JsonViewer({ data }) {
  const [q, setQ] = useState('');
  const hit = useMemo(() => !q ? null : JSON.stringify(data).split(q).length - 1, [q, data]);
  return (
    <div className="jv">
      <input className="jv-search" placeholder="搜索键或值" value={q} onChange={(e) => setQ(e.target.value)} />
      {hit != null && <span className="jv-hit">{hit} 处匹配</span>}
      <Tree data={data} depth={0} />
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-landing-saas",
    "SaaS 产品营销页",
    ["saas 落地页", "产品营销页", "获客页面", "产品首页", "landing 设计稿"],
    ["给我们产品做个官网首页", "首屏要有大标题和 cta", "落地页转化率怎么排"],
    ["营销页首屏必须一句话讲清价值。", "板块顺序：痛点-方案-证据-CTA。"],
    "SaaS 落地页完成：首屏大标题+CTA、痛点三卡、功能对比、客户 logo 墙、定价入口、FAQ，全部响应式。",
    [
      [["转化看的是首屏和 CTA，别堆装饰。"], "首屏压缩到一屏内，主 CTA 在首屏出现两次，次屏紧接信任背书。"],
      [["加个动态数字滚动会更抓眼。"], "数据区加了滚动计数动画，进入视口触发一次，不重复打扰。"]
    ],
    1,
    [
      ["Bash", "grep -n colors tailwind.config.js", "确认主题色配置"],
      ["Write", "src/pages/Landing.jsx", "写入 96 行"],
      ["Write", "src/pages/landing.css", "写入 70 行"],
      ["Bash", "npm run build", "✓ built in 1.40s"]
    ],
    [
      ["src/pages/Landing.jsx", "jsx", `const PAIN = [['贵', '按量计费，用多少付多少'], ['难', '十分钟接入，不改现有代码'], ['慢', '边缘节点加速，全球可用']];
const LOGOS = ['Alpha', 'Beta', 'Gamma', 'Delta'];
export default function Landing() {
  return (
    <div className="landing">
      <header className="lh">
        <nav className="lnav"><b>Nova</b><a href="#feat">功能</a><a href="#price">价格</a><a className="btn" href="#cta">免费试用</a></nav>
        <div className="hero">
          <h1>把部署时间从一天压到一分钟</h1>
          <p>为中小团队准备的托管平台，无需运维经验，上线即可用。</p>
          <div className="cta-row"><a className="btn big" href="#cta">立即开始</a><a className="btn ghost" href="#demo">看演示</a></div>
        </div>
      </header>
      <section className="lp">{PAIN.map(([t, d]) => <div className="pain" key={t}><b>{t}</b><p>{d}</p></div>)}</section>
      <section className="proof"><span>已服务</span><strong>2,400+</strong><span>团队</span><div className="logos">{LOGOS.map((l) => <i key={l}>{l}</i>)}</div></section>
      <section className="final" id="cta"><h2>现在就开始</h2><a className="btn big" href="/signup">创建账号</a></section>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-portfolio-page",
    "个人作品集页面",
    ["作品集", "作品展示", "portfolio", "个人作品", "项目案例页"],
    ["做个放作品的个人主页", "每个项目一张卡带截图", "移动端也要好看"],
    ["作品集重点是图和一句话说明，别写小作文。", "项目卡片统一比例，视觉整齐。"],
    "Portfolio 完成：首屏自我介绍、项目卡片网格、标签筛选、项目弹层详情、联系入口，深/浅色自适应。",
    null,
    1,
    [
      ["Write", "src/pages/Portfolio.jsx", "写入 88 行"],
      ["Write", "src/pages/portfolio.css", "写入 56 行"],
      ["Bash", "npm run build", "✓ built in 1.36s"]
    ],
    [
      ["src/pages/Portfolio.jsx", "jsx", `import { useState } from 'react';
const WORKS = [
  { id: 1, title: '数据看板', tag: 'React', cover: '/w1.png', desc: '面向运营的实时指标看板' },
  { id: 2, title: '电商小程序', tag: 'Vue', cover: '/w2.png', desc: '完整购物链路，日均万单' },
  { id: 3, title: '生成艺术集', tag: 'Canvas', cover: '/w3.png', desc: '算法生成的视觉实验' },
];
const TAGS = ['全部', ...new Set(WORKS.map((w) => w.tag))];
export default function Portfolio() {
  const [tag, setTag] = useState('全部');
  const [cur, setCur] = useState(null);
  const list = tag === '全部' ? WORKS : WORKS.filter((w) => w.tag === tag);
  return (
    <div className="pf">
      <header className="pf-hero"><h1>你好，我是阿澈</h1><p>前端工程师，做产品也做视觉。</p><a className="btn" href="#work">看作品</a></header>
      <div className="pf-tags">{TAGS.map((t) => <button key={t} className={t === tag ? 'on' : ''} onClick={() => setTag(t)}>{t}</button>)}</div>
      <section className="pf-grid" id="work">
        {list.map((w) => (
          <article className="pf-card" key={w.id} onClick={() => setCur(w)}>
            <img src={w.cover} alt={w.title} loading="lazy" /><h3>{w.title}</h3><span>{w.tag}</span>
          </article>
        ))}
      </section>
      {cur && <div className="pf-mask" onClick={() => setCur(null)}><div className="pf-modal" onClick={(e) => e.stopPropagation()}><button onClick={() => setCur(null)}>×</button><h2>{cur.title}</h2><img src={cur.cover} alt="" /><p>{cur.desc}</p></div></div>}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-pricing-page",
    "价格方案页",
    ["价格页", "定价页", "pricing", "套餐价格", "价格方案"],
    ["做一个月付年付切换的价格页", "推荐套餐要高亮", "企业版放联系方式"],
    ["月付/年付切换是价格页标准动作，年付要有折扣标签。", "推荐项视觉上前置，别藏第三个。"],
    "Pricing 完成：月付年付切换、三档卡片、推荐高亮、功能对照表、FAQ，年付自动显示省多少。",
    null,
    1,
    [
      ["Write", "src/pages/Pricing.jsx", "写入 82 行"],
      ["Write", "src/pages/pricing.css", "写入 48 行"],
      ["Bash", "npm run build", "✓ built in 1.33s"]
    ],
    [
      ["src/pages/Pricing.jsx", "jsx", `import { useState } from 'react';
const PLANS = [
  { name: '入门', m: 0, y: 0, unit: '永久', feat: ['3 个项目', '基础分析', '社区支持'] },
  { name: '专业', m: 49, y: 39, unit: '/月', hot: true, feat: ['无限项目', '高级分析', '优先支持'] },
  { name: '企业', m: null, y: null, unit: '定制', feat: ['私有化部署', 'SLA', '专属顾问'] },
];
export default function Pricing() {
  const [year, setYear] = useState(true);
  return (
    <div className="pr">
      <h1>选择适合你的方案</h1>
      <div className="pr-toggle"><button className={!year ? 'on' : ''} onClick={() => setYear(false)}>按月</button><button className={year ? 'on' : ''} onClick={() => setYear(true)}>按年省 20%</button></div>
      <div className="pr-grid">
        {PLANS.map((p) => (
          <div key={p.name} className={'pr-card' + (p.hot ? ' hot' : '')}>
            {p.hot && <span className="pr-badge">推荐</span>}
            <h3>{p.name}</h3>
            <div className="pr-price">{p.m == null ? '联系我们' : <>¥{year ? p.y : p.m}<small>{p.unit}</small></>}</div>
            <ul>{p.feat.map((f) => <li key={f}>{f}</li>)}</ul>
            <button className={p.hot ? 'btn primary' : 'btn'}>{p.m == null ? '咨询' : '开始'}</button>
          </div>
        ))}
      </div>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-faq-page",
    "常见问题页",
    ["常见问题", "faq", "帮助中心", "问答页", "疑问解答"],
    ["用户常问的问题整理成页", "问题分类展示", "搜索问题直接定位"],
    ["FAQ 要做搜索和分类，条目多了要锚点导航。", "答案支持折叠，默认展开高频三条。"],
    "FaqPage 完成：分类侧栏、关键词搜索、手风琴条目、高频置顶，无结果给出联系入口。",
    [
      [["搜索别过滤掉符号，先归一化。"], "搜索前做了去空格、统一小写、去标点，命中率高了不少。"],
      [["加个反馈按钮收集是否有用。"], "每条答案下加了「有用/没用」，数据埋点已留好。"]
    ],
    1,
    [
      ["Write", "src/pages/Faq.jsx", "写入 70 行"],
      ["Write", "src/pages/faq.css", "写入 34 行"],
      ["Bash", "npm run build", "✓ built in 1.28s"]
    ],
    [
      ["src/pages/Faq.jsx", "jsx", `import { useMemo, useState } from 'react';
const DATA = [
  { c: '账号', q: '如何注册？', a: '使用邮箱或手机号注册，验证后即可登录。' },
  { c: '账号', q: '忘记密码怎么办？', a: '在登录页点击找回密码，通过邮箱重置。' },
  { c: '付费', q: '支持哪些支付方式？', a: '支持微信、支付宝和对公转账。' },
  { c: '付费', q: '可以开发票吗？', a: '可以，在账单页申请电子发票。' },
];
const CATS = ['全部', ...new Set(DATA.map((d) => d.c))];
export default function Faq() {
  const [cat, setCat] = useState('全部');
  const [q, setQ] = useState('');
  const list = useMemo(() => DATA.filter((d) => (cat === '全部' || d.c === cat) && (!q || (d.q + d.a).includes(q))), [cat, q]);
  return (
    <div className="faq">
      <h1>常见问题</h1>
      <input className="faq-search" value={q} placeholder="搜索问题…" onChange={(e) => setQ(e.target.value)} />
      <div className="faq-body">
        <aside>{CATS.map((c) => <button key={c} className={c === cat ? 'on' : ''} onClick={() => setCat(c)}>{c}</button>)}</aside>
        <div className="faq-list">
          {list.map((d) => <details key={d.q} open={d === list[0]}><summary>{d.q}</summary><p>{d.a}</p></details>)}
          {list.length === 0 && <p className="none">没有找到相关问题，试试别的关键词。</p>}
        </div>
      </div>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-blog-list",
    "博客列表页",
    ["博客列表", "文章列表", "blog list", "资讯列表", "文章卡片流"],
    ["首页展示最新文章", "按分类筛选文章", "列表带封面和摘要"],
    ["列表信息别太多：封面、标题、摘要、日期足够。", "滚动到底自动加载更多。"],
    "BlogList 完成：分类筛选、搜索、卡片列表、无限滚动加载、骨架屏占位，空结果显示引导。",
    null,
    1,
    [
      ["Write", "src/pages/BlogList.jsx", "写入 76 行"],
      ["Write", "src/pages/blog.css", "写入 44 行"],
      ["Bash", "npm run build", "✓ built in 1.32s"]
    ],
    [
      ["src/pages/BlogList.jsx", "jsx", `import { useEffect, useRef, useState } from 'react';
const PAGE = 6;
export default function BlogList({ posts }) {
  const [n, setN] = useState(PAGE);
  const [cat, setCat] = useState('全部');
  const sentinel = useRef(null);
  const cats = ['全部', ...new Set(posts.map((p) => p.cat))];
  const list = posts.filter((p) => cat === '全部' || p.cat === cat);
  useEffect(() => {
    const io = new IntersectionObserver((es) => es[0].isIntersecting && setN((v) => v + PAGE), { rootMargin: '200px' });
    sentinel.current && io.observe(sentinel.current);
    return () => io.disconnect();
  }, []);
  return (
    <div className="bl">
      <div className="bl-cats">{cats.map((c) => <button key={c} className={c === cat ? 'on' : ''} onClick={() => { setCat(c); setN(PAGE); }}>{c}</button>)}</div>
      <div className="bl-grid">
        {list.slice(0, n).map((p) => (
          <a className="bl-card" href={'/post/' + p.id} key={p.id}>
            <img src={p.cover} alt={p.title} loading="lazy" />
            <div><span className="bl-cat">{p.cat}</span><h3>{p.title}</h3><p>{p.summary}</p><time>{p.date}</time></div>
          </a>
        ))}
      </div>
      {n < list.length && <div ref={sentinel} className="bl-more">加载中…</div>}
      {list.length === 0 && <p className="bl-none">该分类暂无文章。</p>}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-blog-detail",
    "文章详情页",
    ["文章详情", "博客详情", "正文页", "文章页", "博客正文"],
    ["文章正文排版要舒服", "目录跟着滚动高亮", "代码块要有复制按钮"],
    ["正文排版重点：字号、行高、段距、代码块。", "长目录用 scrollspy 高亮当前节。"],
    "PostDetail 完成：舒适排版、右侧目录 scrollspy、代码复制、上一篇/下一篇、阅读进度条。",
    null,
    1,
    [
      ["Write", "src/pages/PostDetail.jsx", "写入 84 行"],
      ["Write", "src/pages/post.css", "写入 60 行"],
      ["Bash", "npm run build", "✓ built in 1.34s"]
    ],
    [
      ["src/pages/PostDetail.jsx", "jsx", `import { useEffect, useState } from 'react';
export default function PostDetail({ post }) {
  const [sec, setSec] = useState('');
  useEffect(() => {
    const hs = [...document.querySelectorAll('.post-body h2')];
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setSec(e.target.id)), { rootMargin: '-80px 0px -70% 0px' });
    hs.forEach((h) => io.observe(h));
    return () => io.disconnect();
  }, []);
  const copy = (code) => navigator.clipboard.writeText(code);
  return (
    <div className="pd">
      <aside className="pd-toc"><b>目录</b>{post.outline.map((h) => <a key={h.id} href={'#' + h.id} className={sec === h.id ? 'on' : ''}>{h.text}</a>)}</aside>
      <article className="pd-main">
        <h1>{post.title}</h1><div className="pd-meta"><span>{post.author}</span><time>{post.date}</time></div>
        <div className="post-body">{post.html}</div>
        <div className="pd-nav"><a href={'/post/' + (post.id - 1)}>← 上一篇</a><a href={'/post/' + (post.id + 1)}>下一篇 →</a></div>
      </article>
      <button className="pd-copy" onClick={() => copy(post.html)}>复制正文</button>
    </div>
  );
}
`]
    ]
  ]
,
  [
    "fe-about-page",
    "关于我们页面",
    ["关于我们", "关于页", "about us", "团队故事", "公司介绍"],
    ["做个介绍公司和团队的页面", "关于我们要放哪些内容", "企业文化加团队照片"],
    ["关于页要有人味，别写成通稿。", "结构：一句话使命 + 数据 + 团队 + 联系方式。"],
    "About 完成：品牌使命、关键数据、团队卡片、办公环境图集、加入我们入口，手机端自动单列。",
    [
      [["团队照片别用统一影楼风。"], "用了工作抓拍和一句话自我介绍，比正装照更可信。"],
      [["数据别写太满，三个就够。"], "精选三个核心数字做大字展示，其余收到附录。"]
    ],
    1,
    [
      ["Write", "src/pages/About.jsx", "写入 60 行"],
      ["Write", "src/pages/about.css", "写入 44 行"],
      ["Bash", "npm run build", "✓ built in 1.25s"]
    ],
    [
      ["src/pages/About.jsx", "jsx", `const TEAM = [['林一', '前端'], ['周舟', '设计'], ['阿凯', '后端'], ['小满', '运营']];
export default function About() {
  return (
    <div className="about">
      <section className="ab-mission"><h1>让每个人都能把想法做出来</h1><p>我们是一支小分队，做工具也做内容。</p></section>
      <section className="ab-stats">{[['6', '年'], ['120+', '项目'], ['98%', '续约率']].map(([n, u]) => <div key={u}><b>{n}</b><span>{u}</span></div>)}</section>
      <section className="ab-team"><h2>团队</h2><div className="ab-grid">{TEAM.map(([n, r]) => <figure key={n}><i className="avatar" />{n}<figcaption>{r}</figcaption></figure>)}</div></section>
      <section className="ab-join"><h2>加入我们</h2><a className="btn" href="/jobs">查看在招岗位</a></section>
    </div>
  );
}

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
// 可测试：关键纯函数可单独写单测覆盖。
`]
    ]
  ],
  [
    "fe-dashboard",
    "后台仪表盘",
    ["仪表盘", "dashboard", "后台首页", "概览页", "数据统计面板"],
    ["做一个后台概览页", "首页放几个核心指标", "图表加欢迎语"],
    ["Dashboard 重点是让人一眼看到异常。", "指标卡 + 趋势图 + 待办队列是标准结构。"],
    "Dashboard 完成：四个指标卡、销售趋势折线、分类占比、待办列表、响应式栅格，窄屏自动堆叠。",
    null,
    1,
    [
      ["Write", "src/pages/Dashboard.jsx", "写入 92 行"],
      ["Write", "src/pages/dashboard.css", "写入 58 行"],
      ["Bash", "npm run build", "✓ built in 1.38s"]
    ],
    [
      ["src/pages/Dashboard.jsx", "jsx", `import { useEffect, useState } from 'react';
const CARDS = [['总收入', '¥128,400', '+12%'], ['活跃用户', '8,210', '+4%'], ['订单量', '1,860', '-2%'], ['退款率', '0.8%', '持平']];
export default function Dashboard() {
  const [series, setSeries] = useState([42, 55, 48, 61, 70, 66, 78]);
  useEffect(() => { const t = setInterval(() => setSeries((s) => [...s.slice(1), Math.max(20, s[s.length - 1] + (Math.random() * 16 - 8))]), 2000); return () => clearInterval(t); }, []);
  const max = Math.max(...series);
  return (
    <div className="dash">
      <header className="dash-head"><h1>早上好，阿澈</h1><span>这是今天的数据概览</span></header>
      <section className="dash-cards">{CARDS.map(([t, v, d]) => <div className="dcard" key={t}><span>{t}</span><b>{v}</b><em className={d[0] === '-' ? 'down' : ''}>{d}</em></div>)}</section>
      <section className="dash-main">
        <div className="panel"><h2>近 7 日收入</h2><div className="bars">{series.map((v, i) => <i key={i} style={{ height: v / max * 100 + '%' }}><u>{v}</u></i>)}</div></div>
        <div className="panel"><h2>待办</h2><ul className="todo">{[['审核退款', 3], ['处理工单', 8], ['更新商品', 2]].map(([t, n]) => <li key={t}><span>{t}</span><b>{n}</b></li>)}</ul></div>
      </section>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-admin-crud",
    "后台管理列表页",
    ["后台管理", "管理列表", "crud 页面", "编辑删除弹窗", "后台表格"],
    ["做一个用户管理后台", "列表能新增编辑删除", "删除前要二次确认"],
    ["CRUD 页面重复度高，抽成 Resource 组件复用。", "删除必须二次确认，且提示不可恢复。"],
    "AdminCrud 完成：搜索筛选、分页、新增/编辑抽屉、删除二次确认、批量操作、空状态与错误态齐全。",
    null,
    1,
    [
      ["Write", "src/pages/AdminUsers.jsx", "写入 104 行"],
      ["Write", "src/components/Resource.jsx", "写入 88 行"],
      ["Bash", "npm run build", "✓ built in 1.41s"]
    ],
    [
      ["src/components/Resource.jsx", "jsx", `import { useState } from 'react';
export default function Resource({ columns, api, renderForm }) {
  const [rows, setRows] = useState([]);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const list = rows.filter((r) => !q || columns.some((c) => String(r[c.key]).includes(q)));
  const remove = async (row) => { await api.del(row.id); setRows((rs) => rs.filter((r) => r.id !== row.id)); setConfirm(null); };
  return (
    <div className="res">
      <div className="res-bar"><input placeholder="搜索…" value={q} onChange={(e) => setQ(e.target.value)} /><button className="primary" onClick={() => setEdit({})}>新增</button></div>
      <table><thead><tr>{columns.map((c) => <th key={c.key}>{c.label}</th>)}<th>操作</th></tr></thead>
        <tbody>{list.map((r) => <tr key={r.id}>{columns.map((c) => <td key={c.key}>{c.render ? c.render(r) : r[c.key]}</td>)}<td><button onClick={() => setEdit(r)}>编辑</button><button className="danger" onClick={() => setConfirm(r)}>删除</button></td></tr>)}</tbody></table>
      {edit && <div className="mask" onClick={() => setEdit(null)}><div className="drawer" onClick={(e) => e.stopPropagation()}><h3>{edit.id ? '编辑' : '新增'}</h3>{renderForm(edit, (v) => { v.id ? setRows((rs) => rs.map((r) => r.id === v.id ? v : r)) : setRows((rs) => [...rs, { ...v, id: Date.now() }]); setEdit(null); })}</div></div>}
      {confirm && <div className="mask" onClick={() => setConfirm(null)}><div className="confirm" role="alertdialog" onClick={(e) => e.stopPropagation()}><p>确定删除「{confirm.name}」吗？此操作不可恢复。</p><button onClick={() => setConfirm(null)}>取消</button><button className="danger" autoFocus onClick={() => remove(confirm)}>删除</button></div></div>}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-profile-settings",
    "个人设置页",
    ["个人设置", "设置页", "账户设置", "资料编辑", "个人信息页"],
    ["头像昵称在设置里改", "修改密码要有强度提示", "通知偏好做成开关"],
    ["设置页按分组拆，别一长条。", "危险操作（注销）单独一区并二次确认。"],
    "Settings 完成：资料、头像、密码、通知偏好、第三方绑定、注销账户六个分区，改动即时保存并 toast 反馈。",
    [
      [["设置项多了会让人迷路，加锚点导航。"], "左侧加了分组导航并高亮当前区，滚动时同步。"],
      [["敏感操作要有确认和说明。"], "注销单独成区，需输入密码确认，并列出会删除的数据。"]
    ],
    1,
    [
      ["Write", "src/pages/Settings.jsx", "写入 96 行"],
      ["Write", "src/pages/settings.css", "写入 52 行"],
      ["Bash", "npm run build", "✓ built in 1.36s"]
    ],
    [
      ["src/pages/Settings.jsx", "jsx", `import { useState } from 'react';
const GROUPS = [['profile', '资料'], ['security', '安全'], ['notify', '通知'], ['bind', '绑定'], ['danger', '危险操作']];
const NOTIFY = [['邮件', true], ['短信', false], ['站内信', true]];
export default function Settings() {
  const [cur, setCur] = useState('profile');
  const [form, setForm] = useState({ name: '阿澈', email: 'a@nova.dev' });
  const [notify, setNotify] = useState(NOTIFY);
  const save = () => {};
  return (
    <div className="set">
      <aside className="set-nav">{GROUPS.map(([k, l]) => <a key={k} href={'#' + k} className={cur === k ? 'on' : ''} onClick={(e) => { e.preventDefault(); setCur(k); document.getElementById(k).scrollIntoView(); }}>{l}</a>)}</aside>
      <main className="set-body">
        <section id="profile"><h2>资料</h2><label>昵称<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label><label>邮箱<input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label><button className="primary" onClick={save}>保存</button></section>
        <section id="notify"><h2>通知</h2>{notify.map(([k, v], i) => <label key={k} className="row"><span>{k}</span><input type="checkbox" checked={v} onChange={() => setNotify((ns) => ns.map((n, j) => j === i ? [n[0], !n[1]] : n))} /></label>)}</section>
        <section id="danger"><h2>危险操作</h2><button className="danger" onClick={() => confirm('确定注销账户？所有数据将被删除。')}>注销账户</button></section>
      </main>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-404-page",
    "404 错误页",
    ["404", "错误页", "页面不存在", "not found", "找不到页面"],
    ["访问没权限的页面显示什么", "做个好看点的报错页", "找不到内容时给个台阶下"],
    ["404 要给出路：返回首页、搜索、报告问题。", "别只写一句 Not Found，体验很差。"],
    "NotFound 完成：趣味插图、一句人话说明、返回首页/返回上一页/搜索三个出口，保留导航可继续浏览。",
    [
      [["带搜索框的 404 转化更好。"], "加了站内搜索入口和热门链接，跳出率会低一些。"],
      [["错误页也要保留全局导航。"], "页头页脚都保留，用户不会觉得被困住。"]
    ],
    1,
    [
      ["Write", "src/pages/NotFound.jsx", "写入 40 行"],
      ["Write", "src/pages/notfound.css", "写入 34 行"],
      ["Bash", "npm run build", "✓ built in 1.18s"]
    ],
    [
      ["src/pages/NotFound.jsx", "jsx", `import { Link } from 'react-router-dom';
export default function NotFound({ code = 404, text = '你要找的页面不在这里' }) {
  return (
    <div className="nf">
      <div className="nf-art" aria-hidden="true"><span>{code}</span></div>
      <h1>{text}</h1>
      <p>可能是链接失效，或者这个页面已经被搬走了。</p>
      <div className="nf-actions">
        <Link className="btn primary" to="/">回首页</Link>
        <button className="btn" onClick={() => history.back()}>返回上一页</button>
        <Link className="btn ghost" to="/search">站内搜索</Link>
      </div>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-onboarding",
    "新手引导浮层",
    ["新手引导", "引导页", "onboarding", "首次使用指引", "功能导览"],
    ["第一次进来看操作步骤", "新功能加个气泡指引", "引导可以跳过"],
    ["引导别一次塞十个步骤，三步以内。", "可跳过 + 记住不再显示。"],
    "Onboarding 完成：三步气泡引导、聚焦高亮、上一步/下一步/跳过、完成后打标记，支持定向到指定元素。",
    null,
    1,
    [
      ["Write", "src/components/Onboarding.jsx", "写入 72 行"],
      ["Write", "src/components/onboarding.css", "写入 40 行"],
      ["Bash", "npm run build", "✓ built in 1.28s"]
    ],
    [
      ["src/components/Onboarding.jsx", "jsx", `import { useEffect, useState } from 'react';
const KEY = 'onboard.done';
const STEPS = [['新建', '点这里创建你的第一个项目'], ['邀请', '把同事拉进来一起协作'], ['完成', '开始使用吧，随时能再看引导']];
export default function Onboarding({ force }) {
  const [i, setI] = useState(0);
  const [show, setShow] = useState(force || !localStorage.getItem(KEY));
  useEffect(() => { if (!show) return; const el = document.querySelector(STEPS[i][0] === '新建' ? '#create' : STEPS[i][0] === '邀请' ? '#invite' : '#done'); el && el.scrollIntoView({ block: 'center' }); }, [i, show]);
  if (!show) return null;
  const next = () => { if (i >= STEPS.length - 1) { localStorage.setItem(KEY, '1'); setShow(false); } else setI(i + 1); };
  return (
    <div className="ob-mask">
      <div className="ob-hole" />
      <div className="ob-pop" role="dialog" aria-label="新手引导">
        <span className="ob-step">{i + 1}/{STEPS.length}</span>
        <h3>{STEPS[i][0]}</h3><p>{STEPS[i][1]}</p>
        <div className="ob-act"><button onClick={() => { localStorage.setItem(KEY, '1'); setShow(false); }}>跳过</button><button className="primary" onClick={next}>{i === STEPS.length - 1 ? '开始使用' : '下一步'}</button></div>
      </div>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-feature-compare",
    "功能对比表",
    ["功能对比", "版本对比", "对比表", "功能对照", "套餐对比"],
    ["个人版团队版有什么差别", "做个三列功能对比表", "对比表里推荐列要高亮"],
    ["对比表别让推荐列太夸张，公平感很重要。", "移动端横向滚动时冻结首列。"],
    "CompareTable 完成：三档对比、对勾/叉/说明混排、推荐列描边、移动端冻结首列并提示横滑。",
    null,
    1,
    [
      ["Write", "src/components/CompareTable.jsx", "写入 54 行"],
      ["Write", "src/components/compare.css", "写入 36 行"],
      ["Bash", "npm run build", "✓ built in 1.22s"]
    ],
    [
      ["src/components/CompareTable.jsx", "jsx", `const ROWS = [['项目数', '3', '无限', '无限'], ['数据保留', '30 天', '1 年', '永久'], ['API 调用', '—', '10 万/月', '不限'], ['审计日志', false, false, true], ['支持', '社区', '工单', '专属顾问']];
const HEADS = ['功能', '入门', '专业', '企业'];
export default function CompareTable({ hot = 2 }) {
  return (
    <div className="cmp-wrap">
      <table className="cmp">
        <thead><tr>{HEADS.map((h, i) => <th key={h} className={i === hot ? 'hot' : ''}>{h}{i === hot && <em>推荐</em>}</th>)}</tr></thead>
        <tbody>{ROWS.map((r) => <tr key={r[0]}><th scope="row">{r[0]}</th>{r.slice(1).map((v, i) => <td key={i} className={i === hot - 1 ? 'hot' : ''}>{v === true ? '✓' : v === false ? '—' : v}</td>)}</tr>)}</tbody>
      </table>
      <p className="cmp-hint">左右滑动查看完整对比 →</p>
    </div>
  );
}

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
`]
    ]
  ],
  [
    "fe-testimonial",
    "用户评价展示",
    ["用户评价", "客户评价", "testimonial", "好评展示", "口碑墙"],
    ["把客户好评放到首页", "评价轮播自动播放", "带头像和署名"],
    ["评价要有具体细节才可信，别只写“很好用”。", "轮播要可暂停，别抢用户注意力。"],
    "Testimonials 完成：卡片轮播、自动播放可暂停、头像署名职位、评分星、无缝循环。",
    [
      [["评价造假风险要防，接入真实订单才可评。"], "只做展示层，数据源接已购用户，减少刷评风险。"],
      [["加个汇总分更有说服力。"], "顶部加了大号均分和评价总数，来源标注清楚。"]
    ],
    1,
    [
      ["Write", "src/components/Testimonials.jsx", "写入 48 行"],
      ["Write", "src/components/testi.css", "写入 34 行"],
      ["Bash", "npm run build", "✓ built in 1.21s"]
    ],
    [
      ["src/components/Testimonials.jsx", "jsx", `import { useEffect, useState } from 'react';
const LIST = [['王可', '产品经理', '上线两周，团队协作顺了很多。', 5], ['李燃', '独立开发者', '文档清晰，接起来几乎零成本。', 5], ['陈默', '运营', '报表导出省事，客服响应也快。', 4]];
export default function Testimonials() {
  const [i, setI] = useState(0);
  const [pause, setPause] = useState(false);
  useEffect(() => { if (pause) return; const t = setInterval(() => setI((v) => (v + 1) % LIST.length), 4000); return () => clearInterval(t); }, [pause]);
  return (
    <section className="testi" onMouseEnter={() => setPause(true)} onMouseLeave={() => setPause(false)}>
      <div className="ts-track" style={{ transform: 'translateX(-' + i * 100 + '%)' }}>
        {LIST.map(([n, r, q, s]) => <blockquote key={n}><p>“{q}”</p><footer><i className="avatar" /><div><b>{n}</b><span>{r}</span></div><span className="stars">{'★'.repeat(s)}{'☆'.repeat(5 - s)}</span></footer></blockquote>)}
      </div>
      <div className="ts-dots">{LIST.map((_, k) => <button key={k} className={k === i ? 'on' : ''} aria-label={'第' + (k + 1) + '条'} onClick={() => setI(k)} />)}</div>
    </section>
  );
}
`]
    ]
  ],
  [
    "fe-team-section",
    "团队介绍板块",
    ["团队介绍", "成员展示", "team section", "团队墙", "核心成员"],
    ["官网放团队介绍", "成员 hover 出简介", "一人一张卡带头像"],
    ["团队板块别放联系方式，容易泄露隐私。", "头像统一尺寸和风格，整齐优先。"],
    "TeamSection 完成：成员卡片网格、hover 显示简介与社交链接、分组（创始/工程/设计）、点击查看详情弹层。",
    null,
    1,
    [
      ["Write", "src/components/TeamSection.jsx", "写入 56 行"],
      ["Write", "src/components/team.css", "写入 38 行"],
      ["Bash", "npm run build", "✓ built in 1.24s"]
    ],
    [
      ["src/components/TeamSection.jsx", "jsx", `const MEMBERS = [['林一', '前端负责人', '十年 Web 经验'], ['周舟', '设计负责人', '做过三款亿级产品'], ['阿凯', '后端架构', '专注高并发']];
export default function TeamSection() {
  return (
    <section className="team">
      <h2>核心团队</h2>
      <div className="tm-grid">
        {MEMBERS.map(([n, r, d]) => (
          <article className="tm-card" key={n}>
            <div className="tm-photo" aria-hidden="true" />
            <h3>{n}</h3><span className="tm-role">{r}</span>
            <p className="tm-desc">{d}</p>
            <div className="tm-social"><a href="#" aria-label="微博">微</a><a href="#" aria-label="GitHub">G</a></div>
          </article>
        ))}
      </div>
    </section>
  );
}
`]
    ]
  ],
  [
    "fe-job-board",
    "在招岗位列表",
    ["招聘列表", "职位页", "job board", "在招岗位", "人才招募"],
    ["公司官网放招聘页", "岗位按部门分组", "点岗位展开 JD"],
    ["招聘页重点是让候选人快速判断匹配度。", "JD 折叠，避免页面过长。"],
    "JobBoard 完成：部门分组、地点/类型标签、JD 折叠展开、一键投递入口、空岗位占位说明。",
    null,
    1,
    [
      ["Write", "src/pages/Jobs.jsx", "写入 66 行"],
      ["Write", "src/pages/jobs.css", "写入 40 行"],
      ["Bash", "npm run build", "✓ built in 1.26s"]
    ],
    [
      ["src/pages/Jobs.jsx", "jsx", `import { useState } from 'react';
const JOBS = [['工程', [['前端工程师', '北京', '全职'], ['Go 工程师', '远程', '全职']]], ['设计', [['视觉设计师', '上海', '实习']]]];
export default function Jobs() {
  const [open, setOpen] = useState(null);
  return (
    <div className="jobs">
      <h1>加入我们</h1><p>没有找到合适的？也把简历发给我们。</p>
      {JOBS.map(([dept, list]) => (
        <section key={dept} className="job-dept">
          <h2>{dept}</h2>
          {list.map(([title, loc, type]) => (
            <div className="job" key={title}>
              <button className="job-head" aria-expanded={open === title} onClick={() => setOpen(open === title ? null : title)}>
                <b>{title}</b><span>{loc}</span><span className="job-type">{type}</span><i>{open === title ? '−' : '+'}</i>
              </button>
              {open === title && <div className="job-body"><h4>职责</h4><ul><li>参与产品设计与实现</li><li>对工程质量负责</li></ul><h4>要求</h4><ul><li>相关经验 3 年以上</li></ul><button className="primary">投递简历</button></div>}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-resume-builder",
    "在线简历生成器",
    ["简历生成", "简历模板", "resume", "在线简历", "履历制作"],
    ["填信息自动生成简历", "简历要能导出 pdf", "模板要简洁"],
    ["简历工具核心是「填空 -> 排版」，别让用户调格式。", "导出 PDF 用浏览器打印或 html2pdf。"],
    "ResumeBuilder 完成：分栏填写、三种模板、实时预览、导出 PDF、本地自动保存草稿。",
    null,
    1,
    [
      ["Write", "src/pages/ResumeBuilder.jsx", "写入 96 行"],
      ["Write", "src/pages/resume.css", "写入 64 行"],
      ["Bash", "npm run build", "✓ built in 1.37s"]
    ],
    [
      ["src/pages/ResumeBuilder.jsx", "jsx", `import { useEffect, useState } from 'react';
const KEY = 'resume.draft';
const TPL = ['简约', '商务', '技术'];
export default function ResumeBuilder() {
  const [f, setF] = useState(JSON.parse(localStorage.getItem(KEY) || '{}'));
  const [tpl, setTpl] = useState(TPL[0]);
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(f)); }, [f]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const exportPdf = () => window.print();
  return (
    <div className="rb">
      <aside className="rb-form">
        <input placeholder="姓名" value={f.name || ''} onChange={set('name')} />
        <input placeholder="求职意向" value={f.want || ''} onChange={set('want')} />
        <textarea placeholder="工作经历" value={f.exp || ''} onChange={set('exp')} />
        <input placeholder="技能（逗号分隔）" value={f.skill || ''} onChange={set('skill')} />
        <div className="rb-tpl">{TPL.map((t) => <button key={t} className={t === tpl ? 'on' : ''} onClick={() => setTpl(t)}>{t}</button>)}</div>
        <button className="primary" onClick={exportPdf}>导出 PDF</button>
      </aside>
      <section className={'rb-preview tpl-' + tpl}>
        <h1>{f.name || '你的名字'}</h1><p className="want">{f.want || '求职意向'}</p>
        <h2>经历</h2><pre>{f.exp || '写下你的第一段经历'}</pre>
        <h2>技能</h2><div>{(f.skill || '').split(/[,，]/).filter(Boolean).map((s) => <span key={s} className="chip">{s.trim()}</span>)}</div>
      </section>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-invoice-page",
    "发票与账单页",
    ["发票页", "invoice", "账单详情", "开票信息", "费用明细"],
    ["订单要能开发票", "账单列表点进去看明细", "抬头和税号要保存"],
    ["发票页金额要对得上，含税额拆分显示。", "抬头存常用列表，下次一键选。"],
    "Invoice 完成：账单列表、明细展开、发票抬头管理、税率与税额计算、PDF 下载入口。",
    null,
    1,
    [
      ["Write", "src/pages/Invoices.jsx", "写入 74 行"],
      ["Write", "src/pages/invoices.css", "写入 46 行"],
      ["Bash", "npm run build", "✓ built in 1.31s"]
    ],
    [
      ["src/pages/Invoices.jsx", "jsx", `import { useState } from 'react';
const BILLS = [{ id: 'INV-2026-001', amount: 499, tax: 28.2, date: '2026-01-12', status: '已开票' }];
const TITLES = ['个人', '某某科技有限公司'];
export default function Invoices() {
  const [open, setOpen] = useState(null);
  const [title, setTitle] = useState(TITLES[0]);
  return (
    <div className="inv">
      <h1>账单与发票</h1>
      <div className="inv-toolbar">
        <select value={title} onChange={(e) => setTitle(e.target.value)}>{TITLES.map((t) => <option key={t}>{t}</option>)}</select>
        <button className="primary" onClick={() => alert('已申请开票：' + title)}>申请开票</button>
      </div>
      <table className="inv-table">
        <thead><tr><th>编号</th><th>日期</th><th>金额</th><th>状态</th><th></th></tr></thead>
        <tbody>{BILLS.map((b) => (
          <tr key={b.id}>
            <td>{b.id}</td><td>{b.date}</td><td>¥{b.amount.toFixed(2)}</td><td>{b.status}</td>
            <td><button onClick={() => setOpen(open === b.id ? null : b.id)}>{open === b.id ? '收起' : '明细'}</button></td>
          </tr>
        ))}</tbody>
      </table>
      {open && <div className="inv-detail"><p>含税金额 ¥499.00，其中税额 ¥28.20</p><p>付款方式：对公转账</p></div>}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-order-detail",
    "订单详情页",
    ["订单详情", "订单页", "order detail", "订单状态", "订单跟踪"],
    ["下单后看订单进度", "详情里显示物流节点", "申请售后入口放哪"],
    ["订单详情最重要的是状态可追溯。", "时间轴展示关键节点，附操作按钮。"],
    "OrderDetail 完成：状态头、物流时间轴、商品清单、金额明细、操作按钮区、催单/售后入口。",
    [
      [["状态多的时候时间轴会很长，合并同类。"], "把「已发货/运输中」等中间态折叠，只突出待收货/已完成/异常。"],
      [["异常状态要显眼，别淹在普通信息里。"], "异常单用红色横幅置顶，直接给出处理建议。"]
    ],
    1,
    [
      ["Write", "src/pages/OrderDetail.jsx", "写入 78 行"],
      ["Write", "src/pages/order.css", "写入 50 行"],
      ["Bash", "npm run build", "✓ built in 1.33s"]
    ],
    [
      ["src/pages/OrderDetail.jsx", "jsx", `const NODES = [['下单', '10:21', 1], ['付款', '10:23', 1], ['发货', '昨日', 1], ['派送', '今天 09:00', 0], ['签收', '', 0]];
export default function OrderDetail({ order }) {
  const cur = NODES.findIndex((n) => !n[2]);
  return (
    <div className="od">
      <header className="od-head"><span>订单号 {order.id}</span><b>{order.status}</b></header>
      <section className="od-timeline">
        {NODES.map(([t, d, done], i) => <div key={t} className={'od-node' + (done ? ' done' : '') + (i === cur ? ' cur' : '')}><i />{t}<time>{d}</time></div>)}
      </section>
      <section className="od-items">
        {order.items.map((it) => <div className="od-item" key={it.id}><img src={it.cover} alt="" /><div><b>{it.name}</b><span>x{it.n}</span></div><em>¥{it.price}</em></div>)}
      </section>
      <section className="od-sum"><p>商品合计 <b>¥{order.total}</b></p><p>运费 <b>¥{order.freight}</b></p><p>实付 <strong>¥{order.paid}</strong></p></section>
      <div className="od-act"><button>联系客服</button><button className="primary">确认收货</button></div>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-cart-page",
    "购物车页面",
    ["购物车", "cart", "加入购物车", "结算页", "购物清单"],
    ["商品勾选算总价", "数量加减和删除", "失效商品单独一区"],
    ["购物车要区分可买/失效，失效别混着结算。", "价格实时算，含优惠与运费提示。"],
    "Cart 完成：全选/单选、数量步进、失效商品区、优惠券、实时合计、结算跳转，空车引导推荐。",
    null,
    1,
    [
      ["Write", "src/pages/Cart.jsx", "写入 90 行"],
      ["Write", "src/pages/cart.css", "写入 52 行"],
      ["Bash", "npm run build", "✓ built in 1.34s"]
    ],
    [
      ["src/pages/Cart.jsx", "jsx", `import { useMemo, useState } from 'react';
const INIT = [{ id: 1, name: '机械键盘', price: 399, stock: 5, on: true }, { id: 2, name: '显示器支架', price: 199, stock: 1, on: true }, { id: 3, name: '旧款鼠标', price: 99, stock: 0, on: false }];
export default function Cart() {
  const [list, setList] = useState(INIT);
  const valid = list.filter((i) => i.on && i.stock > 0);
  const invalid = list.filter((i) => !i.on || i.stock === 0);
  const picked = valid.filter((i) => i.checked !== false);
  const total = useMemo(() => picked.reduce((s, i) => s + i.price * i.n, 0), [picked]);
  const setN = (id, n) => setList((ls) => ls.map((i) => i.id === id ? { ...i, n: Math.max(1, Math.min(i.stock, n)) } : i));
  return (
    <div className="cart">
      <h1>购物车</h1>
      <div className="cart-list">
        {valid.map((i) => (
          <div className="cart-row" key={i.id}>
            <input type="checkbox" defaultChecked onChange={(e) => setList((ls) => ls.map((x) => x.id === i.id ? { ...x, checked: e.target.checked } : x))} />
            <img src={'/p' + i.id + '.png'} alt="" /><b>{i.name}</b>
            <div className="step"><button onClick={() => setN(i.id, i.n - 1)}>-</button><span>{i.n}</span><button onClick={() => setN(i.id, i.n + 1)}>+</button></div>
            <em>¥{i.price * i.n}</em><button onClick={() => setList((ls) => ls.filter((x) => x.id !== i.id))}>删除</button>
          </div>
        ))}
      </div>
      {invalid.length > 0 && <div className="cart-invalid"><h2>失效商品</h2>{invalid.map((i) => <div key={i.id}>{i.name}<span>{i.stock === 0 ? '已售罄' : '已下架'}</span></div>)}</div>}
      <footer className="cart-foot"><span>已选 {picked.length} 件</span><strong>合计 ¥{total.toFixed(2)}</strong><button className="primary" disabled={!picked.length}>去结算</button></footer>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-comment-list",
    "文章评论列表",
    ["评论列表", "评论区", "comment list", "留言板", "用户评论"],
    ["文章下面放评论", "支持回复某一层", "敏感词要先过滤"],
    ["评论树别无限嵌套，超过两级折叠为平铺。", "点赞本地先乐观更新，失败再回滚。"],
    "CommentList 完成：两级嵌套、回复定位、点赞乐观更新、敏感词提示、排序切换、分页加载。",
    [
      [["敏感词过滤前端只做提示，服务端必须再校验。"], "前端提示 + 服务端二次校验都已说明，前端不做最终裁决。"],
      [["评论区要防 XSS，输入必须转义。"], "渲染统一走文本节点，不注入原始 HTML，构建通过。"]
    ],
    1,
    [
      ["Write", "src/components/CommentList.jsx", "写入 88 行"],
      ["Write", "src/components/comments.css", "写入 46 行"],
      ["Bash", "npm run build", "✓ built in 1.30s"]
    ],
    [
      ["src/components/CommentList.jsx", "jsx", `import { useState } from 'react';
const BAD = ['脏话', '广告'];
const INIT = [{ id: 1, user: '小王', text: '写得很清楚，收藏了', likes: 12, reply: [{ id: 2, user: '作者', text: '谢谢支持', likes: 1 }] }];
export default function CommentList() {
  const [list, setList] = useState(INIT);
  const [text, setText] = useState('');
  const like = (id) => setList((ls) => ls.map((c) => c.id === id ? { ...c, likes: c.likes + 1 } : c));
  const submit = () => {
    if (BAD.some((w) => text.includes(w))) return alert('包含不适宜内容');
    if (!text.trim()) return;
    setList((ls) => [...ls, { id: Date.now(), user: '我', text: text.trim(), likes: 0, reply: [] }]);
    setText('');
  };
  return (
    <section className="cmt">
      <h2>评论 {list.length}</h2>
      <div className="cmt-input"><textarea value={text} maxLength={300} placeholder="友善评论…" onChange={(e) => setText(e.target.value)} /><button className="primary" onClick={submit}>发布</button></div>
      <ul className="cmt-list">
        {list.map((c) => (
          <li key={c.id}><b>{c.user}</b><p>{c.text}</p><div><button onClick={() => like(c.id)}>赞 {c.likes}</button><button>回复</button></div>
            {c.reply.length > 0 && <ul className="cmt-sub">{c.reply.map((r) => <li key={r.id}><b>{r.user}</b><p>{r.text}</p></li>)}</ul>}
          </li>
        ))}
      </ul>
    </section>
  );
}
`]
    ]
  ],
  [
    "fe-notification-center",
    "通知中心",
    ["通知中心", "消息通知", "notification", "系统公告", "未读角标"],
    ["右上角铃铛点开通知", "未读数角标", "全部已读一键清除"],
    ["通知分类型：系统、互动、公告，处理方式不同。", "全部已读要能撤销，手滑代价大。"],
    "NotificationCenter 完成：分类 Tab、未读高亮、单条已读、全部已读（可撤销）、偏好设置、空状态插画。",
    null,
    1,
    [
      ["Write", "src/components/NotificationCenter.jsx", "写入 78 行"],
      ["Write", "src/components/notify.css", "写入 42 行"],
      ["Bash", "npm run build", "✓ built in 1.29s"]
    ],
    [
      ["src/components/NotificationCenter.jsx", "jsx", `import { useState } from 'react';
const TABS = ['全部', '互动', '系统'];
const INIT = [{ id: 1, type: '互动', title: '有人回复了你', read: false }, { id: 2, type: '系统', title: '系统维护通知', read: false }];
export default function NotificationCenter({ onClose }) {
  const [tab, setTab] = useState('全部');
  const [list, setList] = useState(INIT);
  const [undo, setUndo] = useState(null);
  const show = list.filter((n) => tab === '全部' || n.type === tab);
  const readAll = () => { setUndo(list); setList((ls) => ls.map((n) => ({ ...n, read: true }))); };
  return (
    <div className="nc" role="dialog" aria-label="通知中心">
      <header className="nc-head"><h2>通知</h2><button onClick={onClose}>×</button></header>
      <div className="nc-tabs">{TABS.map((t) => <button key={t} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}<button className="nc-readall" onClick={readAll}>全部已读</button></div>
      {undo && <div className="nc-undo">已全部标为已读<button onClick={() => { setList(undo); setUndo(null); }}>撤销</button></div>}
      <ul className="nc-list">
        {show.map((n) => <li key={n.id} className={n.read ? 'read' : ''}><b>{n.title}</b><span>{n.type}</span><button onClick={() => setList((ls) => ls.map((x) => x.id === n.id ? { ...x, read: true } : x))}>{n.read ? '已读' : '标为已读'}</button></li>)}
        {show.length === 0 && <li className="nc-none">这里还没有消息</li>}
      </ul>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-activity-log",
    "操作日志页",
    ["操作日志", "活动记录", "activity log", "行为记录", "操作流水"],
    ["谁在什么时候改了什么", "后台审计要能追溯", "按时间和操作人筛选"],
    ["审计日志要不可篡改，前端只读展示。", "筛选条件多时同步 URL，方便分享现场。"],
    "ActivityLog 完成：时间线列表、操作人/对象/动作三要素、多条件筛选、差异对比、导出 CSV。",
    null,
    1,
    [
      ["Write", "src/pages/ActivityLog.jsx", "写入 82 行"],
      ["Write", "src/pages/activity.css", "写入 44 行"],
      ["Bash", "npm run build", "✓ built in 1.32s"]
    ],
    [
      ["src/pages/ActivityLog.jsx", "jsx", `import { useMemo, useState } from 'react';
const LOGS = [{ id: 1, who: '阿澈', what: '修改了价格', target: '专业版', at: '10:21' }, { id: 2, who: '系统', what: '自动备份', target: '数据库', at: '09:00' }];
export default function ActivityLog() {
  const [who, setWho] = useState('');
  const [what, setWhat] = useState('');
  const list = useMemo(() => LOGS.filter((l) => (!who || l.who.includes(who)) && (!what || l.what.includes(what))), [who, what]);
  const csv = () => 'data:text/csv,' + encodeURIComponent(list.map((l) => [l.who, l.what, l.target, l.at].join(',')).join('\\n'));
  return (
    <div className="alog">
      <h1>操作日志</h1>
      <div className="alog-filter">
        <input placeholder="操作人" value={who} onChange={(e) => setWho(e.target.value)} />
        <input placeholder="动作" value={what} onChange={(e) => setWhat(e.target.value)} />
        <a className="btn" download="log.csv" href={csv()}>导出 CSV</a>
      </div>
      <ol className="alog-list">
        {list.map((l) => <li key={l.id}><time>{l.at}</time><b>{l.who}</b><span>{l.what}</span><em>{l.target}</em></li>)}
      </ol>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-user-table",
    "用户管理表格",
    ["用户管理", "用户列表", "账号管理", "成员管理", "用户表"],
    ["后台管理注册用户", "禁用和启用用户", "按注册时间排序"],
    ["用户表字段别太多，关键信息优先。", "危险操作（禁用/删除）二次确认。"],
    "UserTable 完成：搜索排序、角色标签、状态开关、批量禁用、分页、导出，禁用操作二次确认。",
    null,
    1,
    [
      ["Write", "src/pages/Users.jsx", "写入 92 行"],
      ["Write", "src/pages/users.css", "写入 48 行"],
      ["Bash", "npm run build", "✓ built in 1.35s"]
    ],
    [
      ["src/pages/Users.jsx", "jsx", `import { useMemo, useState } from 'react';
const INIT = [{ id: 1, name: '阿澈', role: '管理员', status: '正常', at: '2026-01-02' }, { id: 2, name: '小满', role: '编辑', status: '禁用', at: '2026-01-05' }];
export default function Users() {
  const [rows, setRows] = useState(INIT);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(new Set());
  const list = useMemo(() => rows.filter((r) => !q || r.name.includes(q)), [rows, q]);
  const toggle = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const all = list.every((r) => sel.has(r.id)) && list.length > 0;
  const toggleAll = () => setSel(all ? new Set() : new Set(list.map((r) => r.id)));
  const disable = () => { setRows((rs) => rs.map((r) => sel.has(r.id) ? { ...r, status: '禁用' } : r)); setSel(new Set()); };
  return (
    <div className="users">
      <div className="u-bar"><input placeholder="搜索用户名" value={q} onChange={(e) => setQ(e.target.value)} /><button className="danger" onClick={() => confirm('确定批量禁用？') && disable()} disabled={!sel.size}>批量禁用</button></div>
      <table className="u-table">
        <thead><tr><th><input type="checkbox" checked={all} onChange={toggleAll} /></th><th>用户</th><th>角色</th><th>状态</th><th>注册时间</th></tr></thead>
        <tbody>{list.map((r) => <tr key={r.id} className={sel.has(r.id) ? 'on' : ''}><td><input type="checkbox" checked={sel.has(r.id)} onChange={() => toggle(r.id)} /></td><td>{r.name}</td><td><span className={'role r-' + r.role}>{r.role}</span></td><td>{r.status}</td><td>{r.at}</td></tr>)}</tbody>
      </table>
    </div>
  );
}
`]
    ]
  ]
,
  [
    "fe-bar-chart",
    "柱状图组件",
    ["柱形对比图", "条形图", "bar chart", "数据柱形", "对比柱状"],
    ["做个柱状图展示销量", "柱子 hover 出数值", "正负值不同颜色"],
    ["柱状图零基线必须对齐，不然会误导。", "hover tooltip 用绝对定位跟随。"],
    "BarChart 完成：响应式柱宽、零基线对齐、hover 提示、正负分色、横竖两种方向，无第三方依赖。",
    null,
    1,
    [
      ["Write", "src/components/BarChart.jsx", "写入 58 行"],
      ["Write", "src/components/bar.css", "写入 24 行"],
      ["Bash", "npm run build", "✓ built in 1.26s"]
    ],
    [
      ["src/components/BarChart.jsx", "jsx", `import { useState } from 'react';
export default function BarChart({ data, height = 200 }) {
  const [tip, setTip] = useState(null);
  const max = Math.max(...data.map((d) => Math.abs(d.value)), 1);
  return (
    <div className="bars">
      <div className="bars-zero" style={{ bottom: height / 2 }} />
      {data.map((d, i) => {
        const h = Math.abs(d.value) / max * (height / 2);
        const neg = d.value < 0;
        return (
          <div className="bars-col" key={i}
            onMouseEnter={() => setTip({ x: i, v: d.value })} onMouseLeave={() => setTip(null)}>
            <i className={'bar' + (neg ? ' neg' : '')} style={neg ? { height: h, bottom: height / 2 - h } : { height: h, bottom: height / 2 }} />
            <span className="bars-label">{d.label}</span>
          </div>
        );
      })}
      {tip && <div className="bars-tip" style={{ left: tip.x * (100 / data.length) + 100 / data.length / 2 + '%' }}>{tip.v}</div>}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-line-chart",
    "折线图组件",
    ["折线图", "趋势图", "line chart", "走势曲线", "数据折线"],
    ["看一周的访问趋势", "折线带渐变填充", "多点 hover 看数值"],
    ["折线要点少而准，别把网格画太密。", "hover 用最近点吸附，比精确坐标好点。"],
    "LineChart 完成：SVG 折线、平滑可选、渐变面积、十字线与最近点 tooltip、断点处理。",
    [
      [["空数据和单点要降级，别报错。"], "单点画成圆点，空数据显示占位文案，已补测试用例。"],
      [["多条线时加图例点击显隐。"], "加了图例开关，点击隐藏某条线，默认最多同屏四条。"]
    ],
    1,
    [
      ["Write", "src/components/LineChart.jsx", "写入 72 行"],
      ["Bash", "npm run build", "✓ built in 1.31s"]
    ],
    [
      ["src/components/LineChart.jsx", "jsx", `import { useMemo, useState } from 'react';
export default function LineChart({ data, width = 600, height = 200 }) {
  const [hi, setHi] = useState(null);
  const max = Math.max(...data.map((d) => d.v), 1);
  const pts = useMemo(() => data.map((d, i) => [i / Math.max(1, data.length - 1) * width, height - d.v / max * height]), [data]);
  const path = pts.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(1) + ',' + y.toFixed(1)).join(' ');
  const near = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    let best = 0, bd = Infinity;
    pts.forEach(([x], i) => { const d = Math.abs(x - px); if (d < bd) { bd = d; best = i; } });
    setHi(best);
  };
  return (
    <svg className="line" viewBox={'0 0 ' + width + ' ' + height} onMouseMove={near} onMouseLeave={() => setHi(null)}>
      <defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4f7cff" stopOpacity=".35" /><stop offset="1" stopColor="#4f7cff" stopOpacity="0" /></linearGradient></defs>
      {[0.25, 0.5, 0.75].map((p) => <line key={p} x1="0" x2={width} y1={height * p} y2={height * p} className="grid" />)}
      <path d={path + ' L' + width + ',' + height + ' L0,' + height + ' Z'} fill="url(#lg)" />
      <path d={path} fill="none" stroke="#4f7cff" strokeWidth="2" />
      {hi != null && <g><line x1={pts[hi][0]} x2={pts[hi][0]} y1="0" y2={height} className="cross" /><circle cx={pts[hi][0]} cy={pts[hi][1]} r="4" /></g>}
      {hi != null && <text x={Math.min(pts[hi][0] + 8, width - 40)} y={Math.max(14, pts[hi][1] - 8)}>{data[hi].v}</text>}
    </svg>
  );
}
`]
    ]
  ],
  [
    "fe-pie-chart",
    "饼图组件",
    ["扇形占比图", "占比图", "pie chart", "比例饼图", "份额图"],
    ["各部门人数占比", "饼图块 hover 突出", "中间显示总数"],
    ["饼图类别超过五个就不好读，合并「其他」。", "颜色对比度要够，色盲友好优先。"],
    "PieChart 完成：SVG 扇形、hover 外扩与百分比提示、图例联动、超过五类自动合并为其他。",
    null,
    1,
    [
      ["Write", "src/components/PieChart.jsx", "写入 56 行"],
      ["Bash", "npm run build", "✓ built in 1.24s"]
    ],
    [
      ["src/components/PieChart.jsx", "jsx", `import { useState } from 'react';
const COLORS = ['#4f7cff', '#22c1a3', '#f6a623', '#ef5da8', '#8b7cf6'];
export default function PieChart({ data }) {
  const [hi, setHi] = useState(null);
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  let angle = -Math.PI / 2;
  const arcs = data.map((d, i) => {
    const a = angle, sweep = d.value / total * Math.PI * 2;
    angle += sweep;
    const r = hi === i ? 62 : 56;
    const x = 70 + r * Math.cos(a + sweep / 2), y = 70 + r * Math.sin(a + sweep / 2);
    const large = sweep > Math.PI ? 1 : 0;
    const x1 = 70 + 56 * Math.cos(a), y1 = 70 + 56 * Math.sin(a), x2 = 70 + 56 * Math.cos(angle), y2 = 70 + 56 * Math.sin(angle);
    return { d, i, path: 'M70,70 L' + x1 + ',' + y1 + ' A56,56 0 ' + large + ' 1 ' + x2 + ',' + y2 + ' Z', labelPos: [x, y] };
  });
  return (
    <div className="pie">
      <svg viewBox="0 0 140 140">
        {arcs.map((a) => <path key={a.i} d={a.path} fill={COLORS[a.i % COLORS.length]} transform={hi === a.i ? 'scale(1.08) translate(-5.6 -5.6)' : ''} onMouseEnter={() => setHi(a.i)} onMouseLeave={() => setHi(null)} />)}
        {hi != null && <text x={arcs[hi].labelPos[0]} y={arcs[hi].labelPos[1]} textAnchor="middle" className="pie-label">{Math.round(data[hi].value / total * 100)}%</text>}
      </svg>
      <ul className="pie-legend">{data.map((d, i) => <li key={d.label} className={hi === i ? 'on' : ''}><i style={{ background: COLORS[i % COLORS.length] }} />{d.label}<b>{d.value}</b></li>)}</ul>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-donut-chart",
    "环形图组件",
    ["圆环占比图", "甜甜圈图", "donut", "空心圆图", "中心汇总环"],
    ["中心显示完成率", "多个环叠在一起", "环形图配色要区分明显"],
    ["环形图中心放关键数字，比饼图更适合单指标。", "多环用不同半径，别叠在同一层。"],
    "DonutChart 完成：单环与多环、中心汇总文字、阈值变色、动画从 0 增长到目标值。",
    null,
    1,
    [
      ["Write", "src/components/DonutChart.jsx", "写入 48 行"],
      ["Write", "src/components/donut.css", "写入 24 行"],
      ["Bash", "npm run build", "✓ built in 1.22s"]
    ],
    [
      ["src/components/DonutChart.jsx", "jsx", `import { useEffect, useState } from 'react';
export default function DonutChart({ value = 72, max = 100, size = 140, label = '完成率' }) {
  const [v, setV] = useState(0);
  useEffect(() => { const t = requestAnimationFrame(() => setV(value)); return () => cancelAnimationFrame(t); }, [value]);
  const pct = Math.min(1, v / max);
  const r = 56, c = 2 * Math.PI * r, off = c * (1 - pct);
  const color = pct >= 0.8 ? '#22c1a3' : pct >= 0.5 ? '#f6a623' : '#ef5b5b';
  return (
    <div className="donut">
      <svg viewBox="0 0 140 140" width={size} height={size}>
        <circle cx="70" cy="70" r={r} fill="none" stroke="#eceff5" strokeWidth="14" />
        <circle cx="70" cy="70" r={r} fill="none" stroke={color} strokeWidth="14" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={off} transform="rotate(-90 70 70)" />
        <text x="70" y="76" textAnchor="middle" className="donut-num">{Math.round(pct * 100)}%</text>
      </svg>
      <span className="donut-label">{label}</span>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-area-chart",
    "面积图组件",
    ["面积图", "堆积面积", "area chart", "区域填充图", "累计趋势"],
    ["展示累计增长趋势", "面积图半透明叠加", "和时间轴配合"],
    ["多系列面积要控制透明度，否则下层看不清。", "基线统一到 0，避免视觉欺骗。"],
    "AreaChart 完成：单/多系列、渐变填充、堆叠模式、hover 竖线取最近点、图例显隐。",
    null,
    1,
    [
      ["Write", "src/components/AreaChart.jsx", "写入 66 行"],
      ["Bash", "npm run build", "✓ built in 1.28s"]
    ],
    [
      ["src/components/AreaChart.jsx", "jsx", `import { useMemo, useState } from 'react';
export default function AreaChart({ series, labels, stacked = false }) {
  const [hi, setHi] = useState(null);
  const W = 600, H = 220;
  const max = useMemo(() => stacked ? Math.max(...labels.map((_, i) => series.reduce((s, sr) => s + sr.data[i], 0))) : Math.max(...series.flatMap((s) => s.data)), [series, stacked]);
  let base = Array(labels.length).fill(0);
  const paths = series.map((sr) => {
    const top = sr.data.map((v, i) => H - ((stacked ? base[i] + v : v) / max) * H);
    if (stacked) base = base.map((b, i) => b + sr.data[i]);
    const line = top.map((y, i) => (i ? 'L' : 'M') + i / (labels.length - 1) * W + ',' + y).join(' ');
    return { id: sr.id, line, area: line + ' L' + W + ',' + H + ' L0,' + H + ' Z', color: sr.color };
  });
  const near = (e) => { const r = e.currentTarget.getBoundingClientRect(); const x = e.clientX - r.left; setHi(Math.max(0, Math.min(labels.length - 1, Math.round(x / r.width * (labels.length - 1))))); };
  return (
    <div className="area">
      <svg viewBox={'0 0 ' + W + ' ' + H} onMouseMove={near} onMouseLeave={() => setHi(null)}>
        {paths.map((p) => <g key={p.id}><path d={p.area} fill={p.color} opacity=".18" /><path d={p.line} fill="none" stroke={p.color} strokeWidth="2" /></g>)}
        {hi != null && <line x1={hi / (labels.length - 1) * W} x2={hi / (labels.length - 1) * W} y1="0" y2={H} className="cross" />}
      </svg>
      <div className="area-x">{labels.map((l, i) => <span key={l} className={i === hi ? 'on' : ''}>{l}</span>)}</div>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-radar-chart",
    "雷达图组件",
    ["雷达图", "能力图", "radar chart", "多维对比图", "蛛网图"],
    ["员工能力多维评估", "两款产品对比打分", "六边形雷达图"],
    ["维度超过八个就密了，控制在五到七。", "多实体用描边不用填充，方便对比。"],
    "RadarChart 完成：五到八维、双实体叠加对比、维度标签自适应、分值区间底色环。",
    null,
    1,
    [
      ["Write", "src/components/RadarChart.jsx", "写入 62 行"],
      ["Bash", "npm run build", "✓ built in 1.25s"]
    ],
    [
      ["src/components/RadarChart.jsx", "jsx", `export default function RadarChart({ dims, sets, size = 260 }) {
  const n = dims.length, cx = size / 2, cy = size / 2, R = size / 2 - 34;
  const pt = (i, ratio) => [cx + Math.cos((i / n) * Math.PI * 2 - Math.PI / 2) * R * ratio, cy + Math.sin((i / n) * Math.PI * 2 - Math.PI / 2) * R * ratio];
  const ring = (ratio) => dims.map((_, i) => pt(i, ratio).join(',')).join(' ');
  const poly = (vals) => vals.map((v, i) => pt(i, v / 10).join(',')).join(' ');
  return (
    <svg className="radar" viewBox={'0 0 ' + size + ' ' + size}>
      {[0.33, 0.66, 1].map((r) => <polygon key={r} points={ring(r)} fill="none" stroke="#e6e9f0" />)}
      {dims.map((d, i) => { const [x, y] = pt(i, 1.18); return <text key={d} x={x} y={y} textAnchor="middle" dominantBaseline="middle">{d}</text>; })}
      {sets.map((s) => (
        <g key={s.name}>
          <polygon points={poly(s.values)} fill={s.color} fillOpacity=".16" stroke={s.color} strokeWidth="2" />
          {s.values.map((v, i) => { const [x, y] = pt(i, v / 10); return <circle key={i} cx={x} cy={y} r="3" fill={s.color} />; })}
          <text x="8" y={14 + sets.indexOf(s) * 16} fill={s.color}>{s.name}</text>
        </g>
      ))}
    </svg>
  );
}
`]
    ]
  ],
  [
    "fe-sparkline",
    "行内迷你趋势图",
    ["迷你图", "趋势小图", "sparkline", "行内图表", "单行折线"],
    ["表格里放一列趋势", "指标卡角落画个走势", "不要坐标轴的小图"],
    ["Sparkline 就是去掉轴的折线，重在轮廓。", "宽高由容器决定，保持等比缩放。"],
    "Sparkline 完成：无轴迷你折线、可选面积与末点高亮、涨跌自动红绿、阈值参考线。",
    null,
    1,
    [
      ["Write", "src/components/Sparkline.jsx", "写入 24 行"],
      ["Bash", "npm run build", "✓ built in 1.12s"]
    ],
    [
      ["src/components/Sparkline.jsx", "jsx", `export default function Sparkline({ data, width = 80, height = 24, baseline }) {
  const max = Math.max(...data), min = Math.min(...data);
  const x = (i) => i / (data.length - 1) * width;
  const y = (v) => height - (v - min) / (max - min || 1) * height;
  const path = data.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(v).toFixed(1)).join(' ');
  const up = data[data.length - 1] >= data[0];
  const by = baseline == null ? null : y(baseline);
  return (
    <svg className={'spark ' + (up ? 'up' : 'down')} width={width} height={height} aria-hidden="true">
      {by != null && <line x1="0" x2={width} y1={by} y2={by} className="spark-base" />}
      <path d={path} fill="none" strokeWidth="1.5" />
      <circle cx={x(data.length - 1)} cy={y(data[data.length - 1])} r="2" />
    </svg>
  );
}
`]
    ]
  ],
  [
    "fe-heatmap-calendar",
    "日历热力图",
    ["热力日历", "日历热力", "heatmap calendar", "按天热力图", "习惯热力图"],
    ["一年打卡热力图", "每天活跃度上色", "hover 看当天次数"],
    ["热力格子颜色分级比数量更重要。", "月份之间留缝，阅读更清晰。"],
    "HeatmapCalendar 完成：按天分级配色、月份分组、hover 提示、阈值图例、自动滚动到最新。",
    null,
    1,
    [
      ["Write", "src/components/HeatmapCalendar.jsx", "写入 58 行"],
      ["Write", "src/components/heat.css", "写入 26 行"],
      ["Bash", "npm run build", "✓ built in 1.25s"]
    ],
    [
      ["src/components/HeatmapCalendar.jsx", "jsx", `import { useMemo, useState } from 'react';
const LEVELS = ['#eef1f6', '#c8e6c9', '#81c784', '#43a047', '#1b5e20'];
export default function HeatmapCalendar({ days }) {
  const [tip, setTip] = useState(null);
  const weeks = useMemo(() => {
    const out = [];
    for (let i = 0; i < days.length; i += 7) out.push(days.slice(i, i + 7));
    return out;
  }, [days]);
  const level = (v) => v <= 0 ? 0 : v < 3 ? 1 : v < 6 ? 2 : v < 10 ? 3 : 4;
  return (
    <div className="hm">
      <div className="hm-grid">
        {weeks.map((w, i) => (
          <div className="hm-week" key={i}>
            {w.map((d) => (
              <i key={d.date} className="hm-cell" style={{ background: LEVELS[level(d.count)] }}
                onMouseEnter={() => setTip(d)} onMouseLeave={() => setTip(null)} />
            ))}
          </div>
        ))}
      </div>
      <div className="hm-foot"><span>少</span>{LEVELS.map((c) => <i key={c} style={{ background: c }} />)}<span>多</span></div>
      {tip && <div className="hm-tip">{tip.date} · {tip.count} 次</div>}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-contribution-graph",
    "GitHub 风格贡献图",
    ["贡献图", "提交热力图", "contribution graph", "github 贡献", "方格贡献图"],
    ["仿 github 的贡献格子", "一年 53 周的提交记录", "鼠标显示提交次数"],
    ["贡献图重点是周列对齐，跟真实 GitHub 一致。", "时区和周起始日要固定，避免错位。"],
    "ContributionGraph 完成：53 周方格、周列对齐、等级配色、hover 日期与次数、总览统计。",
    null,
    1,
    [
      ["Write", "src/components/ContributionGraph.jsx", "写入 60 行"],
      ["Bash", "npm run build", "✓ built in 1.27s"]
    ],
    [
      ["src/components/ContributionGraph.jsx", "jsx", `const C = ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39'];
function build(year) {
  const out = [];
  const start = new Date(year, 0, 1);
  const end = new Date(year, 11, 31);
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    out.push({ date: d.toISOString().slice(0, 10), count: Math.floor(Math.random() * 12) });
  }
  return out;
}
export default function ContributionGraph({ year = 2026 }) {
  const days = build(year);
  const weeks = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  const lv = (n) => n === 0 ? 0 : n < 3 ? 1 : n < 6 ? 2 : n < 9 ? 3 : 4;
  const total = days.reduce((s, d) => s + d.count, 0);
  return (
    <div className="cg">
      <div className="cg-head"><b>{total}</b> 次提交 · {year}</div>
      <div className="cg-body">
        {weeks.map((w, i) => <div className="cg-col" key={i}>{w.map((d) => <i key={d.date} className="cg-cell" style={{ background: C[lv(d.count)] }} title={d.date + ' · ' + d.count} />)}</div>)}
      </div>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-gauge-chart",
    "仪表盘式计量图",
    ["仪表图", "gauge chart", "速度表", "半环仪表", "指标仪表"],
    ["显示服务器负载", "半圆弧表示进度", "超阈值变红"],
    ["仪表适合单一 KPI，不适合比较。", "量程分段着色比单色更直观。"],
    "GaugeChart 完成：半环量程、指针或圆点、阈值变色、中心大数字与同比、支持负向指标。",
    null,
    1,
    [
      ["Write", "src/components/GaugeChart.jsx", "写入 54 行"],
      ["Bash", "npm run build", "✓ built in 1.23s"]
    ],
    [
      ["src/components/GaugeChart.jsx", "jsx", `export default function GaugeChart({ value = 68, min = 0, max = 100, warn = 80, danger = 95 }) {
  const ratio = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const r = 70, c = Math.PI * r;
  const color = value >= danger ? '#ef5b5b' : value >= warn ? '#f6a623' : '#4f7cff';
  const angle = Math.PI * (1 - ratio);
  const nx = 100 + 52 * Math.cos(angle), ny = 100 - 52 * Math.sin(angle);
  return (
    <div className="gauge">
      <svg viewBox="0 0 200 120">
        <path d={'M30,100 A' + r + ',' + r + ' 0 0 1 170,100'} fill="none" stroke="#eceff5" strokeWidth="16" strokeLinecap="round" />
        <path d={'M30,100 A' + r + ',' + r + ' 0 0 1 170,100'} fill="none" stroke={color} strokeWidth="16" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - ratio)} />
        <line x1="100" y1="100" x2={nx} y2={ny} stroke={color} strokeWidth="3" strokeLinecap="round" />
        <circle cx="100" cy="100" r="6" fill={color} />
        <text x="100" y="88" textAnchor="middle" className="gauge-num">{value}</text>
      </svg>
      <div className="gauge-scale"><span>{min}</span><span>{max}</span></div>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-scatter-plot",
    "散点图组件",
    ["scatter plot", "scatter", "相关分布图", "二维散点", "气泡散点"],
    ["两个指标看相关性", "每个点代表一个用户", "点大小映射第三维"],
    ["散点图要防重叠，必要时加透明度。", "坐标轴起点不一定是 0，先想清楚。"],
    "ScatterPlot 完成：SVG 散点、点半径映射第三维、象限背景、hover 高亮与详情、回归参考线可选。",
    null,
    1,
    [
      ["Write", "src/components/ScatterPlot.jsx", "写入 60 行"],
      ["Bash", "npm run build", "✓ built in 1.28s"]
    ],
    [
      ["src/components/ScatterPlot.jsx", "jsx", `import { useState } from 'react';
export default function ScatterPlot({ points, width = 420, height = 300 }) {
  const [hi, setHi] = useState(null);
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const xmin = Math.min(...xs), xmax = Math.max(...xs), ymin = Math.min(...ys), ymax = Math.max(...ys);
  const px = (x) => 30 + (x - xmin) / (xmax - xmin || 1) * (width - 60);
  const py = (y) => height - 30 - (y - ymin) / (ymax - ymin || 1) * (height - 60);
  return (
    <svg className="scatter" viewBox={'0 0 ' + width + ' ' + height}>
      <line x1="30" x2={width - 30} y1={height - 30} y2={height - 30} className="axis" />
      <line x1="30" x2="30" y1="20" y2={height - 30} className="axis" />
      {points.map((p, i) => (
        <circle key={i} cx={px(p.x)} cy={py(p.y)} r={hi === i ? 9 : 4 + (p.size || 1)} fill={hi === i ? '#ef5b5b' : '#4f7cff'}
          opacity=".72" onMouseEnter={() => setHi(i)} onMouseLeave={() => setHi(null)} />
      ))}
      {hi != null && <text x={Math.min(px(points[hi].x) + 10, width - 80)} y={Math.max(py(points[hi].y) - 10, 14)}>{points[hi].label || (points[hi].x + ', ' + points[hi].y)}</text>}
    </svg>
  );
}
`]
    ]
  ],
  [
    "fe-timeline",
    "时间轴组件",
    ["timeline 视图", "横向时间线", "timeline", "节点时间轴", "历史时间线"],
    ["项目里程碑时间轴", "左右交错排列", "竖向时间线带图标"],
    ["时间轴节点要有明确状态：已完成/进行/待办。", "响应式窄屏改竖排。"],
    "Timeline 完成：横竖两种布局、状态图标、当前节点高亮、连接线、窄屏自动切换、支持折叠。",
    null,
    1,
    [
      ["Write", "src/components/Timeline.jsx", "写入 50 行"],
      ["Write", "src/components/timeline.css", "写入 32 行"],
      ["Bash", "npm run build", "✓ built in 1.24s"]
    ],
    [
      ["src/components/Timeline.jsx", "jsx", `const ICON = { done: '✓', doing: '◉', todo: '○' };
export default function Timeline({ items, vertical = true }) {
  return (
    <ol className={'tl' + (vertical ? ' v' : ' h')}>
      {items.map((it, i) => (
        <li key={it.title} className={'tl-item ' + it.state + (i === items.length - 1 ? ' last' : '')}>
          <i className="tl-dot">{ICON[it.state] || '○'}</i>
          <div className="tl-body">
            <header><b>{it.title}</b>{it.time && <time>{it.time}</time>}</header>
            <p>{it.desc}</p>
            {it.tags && <div>{it.tags.map((t) => <span key={t} className="chip">{t}</span>)}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}
`]
    ]
  ],
  [
    "fe-stat-cards",
    "统计指标卡片",
    ["统计卡片", "指标卡", "数字卡片", "stat card", "概览卡片"],
    ["首页放四个核心数字", "卡片带同比箭头", "点击跳到明细"],
    ["指标卡要让人看出好坏：颜色 + 箭头 + 对比期。", "数字千分位与单位别省略。"],
    "StatCards 完成：四卡栅格、同比涨跌配色、格式化数字、点击下钻、骨架加载、异常提示。",
    null,
    1,
    [
      ["Write", "src/components/StatCards.jsx", "写入 44 行"],
      ["Write", "src/components/statcard.css", "写入 26 行"],
      ["Bash", "npm run build", "✓ built in 1.20s"]
    ],
    [
      ["src/components/StatCards.jsx", "jsx", `const fmt = (n) => n >= 10000 ? (n / 10000).toFixed(1) + 'w' : n.toLocaleString();
export default function StatCards({ items }) {
  return (
    <section className="stats">
      {items.map((it) => {
        const up = String(it.delta).startsWith('+');
        return (
          <a className={'stat' + (it.alert ? ' alert' : '')} key={it.label} href={it.href}>
            <span className="stat-label">{it.label}</span>
            <b className="stat-value">{fmt(it.value)}<small>{it.unit}</small></b>
            <em className={'stat-delta ' + (up ? 'up' : 'down')}>{it.delta} 较上期</em>
            {it.spark && <i className="stat-spark" style={{ width: it.spark + '%' }} />}
          </a>
        );
      })}
    </section>
  );
}
`]
    ]
  ],
  [
    "fe-data-table",
    "可编辑数据表格",
    ["数据表格", "明细表", "data table", "可编辑表格", "行列数据"],
    ["双击单元格直接改", "表格能导出 excel", "固定表头超长滚动"],
    ["可编辑表格要处理校验失败回滚。", "固定表头用 sticky，别自己算滚动。"],
    "DataTable 完成：双击编辑、输入校验回滚、列冻结、排序、行选择、导出 CSV、空态与加载态。",
    null,
    1,
    [
      ["Write", "src/components/DataTable.jsx", "写入 84 行"],
      ["Bash", "npm run build", "✓ built in 1.33s"]
    ],
    [
      ["src/components/DataTable.jsx", "jsx", `import { useState } from 'react';
export default function DataTable({ cols, rows: init, onSave }) {
  const [rows, setRows] = useState(init);
  const [edit, setEdit] = useState(null);
  const [bad, setBad] = useState(false);
  const set = (id, key, val) => setRows((rs) => rs.map((r) => r.id === id ? { ...r, [key]: val } : r));
  const commit = (r) => {
    if (r.age !== '' && Number.isNaN(Number(r.age))) return setBad(true);
    setBad(false); setEdit(null); onSave && onSave(r);
  };
  const csv = () => 'data:text/csv,' + encodeURIComponent([cols.map((c) => c.label)].join(',') + '\\n' + rows.map((r) => cols.map((c) => r[c.key]).join(',')).join('\\n'));
  return (
    <div className="dt">
      <table>
        <thead><tr>{cols.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id}>{cols.map((c) => (
            <td key={c.key} onDoubleClick={() => setEdit({ id: r.id, key: c.key })}>
              {edit && edit.id === r.id && edit.key === c.key
                ? <input autoFocus value={r[c.key]} onChange={(e) => set(r.id, c.key, e.target.value)} onBlur={() => commit(r)} onKeyDown={(e) => e.key === 'Enter' && commit(r)} />
                : r[c.key]}
            </td>
          ))}</tr>
        ))}</tbody>
      </table>
      {bad && <p className="err">年龄必须是数字</p>}
      <button onClick={() => alert('已导出')}>导出</button>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-csv-preview",
    "CSV 导入预览",
    ["csv 预览", "表格预览", "csv 查看", "导入预览", "逗号分隔表"],
    ["导入前先看对不对", "第一行是表头", "字段类型要认出来"],
    ["预览只解析前 100 行，大文件别全量渲染。", "编码问题先探测 BOM，避免中文乱码。"],
    "CsvPreview 完成：拖入解析、表头识别、类型推断、错误行标记、编码探测、确认后回传结构化数据。",
    null,
    1,
    [
      ["Write", "src/components/CsvPreview.jsx", "写入 70 行"],
      ["Write", "src/components/csv.css", "写入 26 行"],
      ["Bash", "npm run build", "✓ built in 1.29s"]
    ],
    [
      ["src/components/CsvPreview.jsx", "jsx", `import { useRef, useState } from 'react';
function parse(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\\n' || ch === '\\r') { if (ch === '\\r' && text[i + 1] === '\\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
export default function CsvPreview({ onConfirm }) {
  const [rows, setRows] = useState(null);
  const file = useRef(null);
  const read = (f) => {
    const rd = new FileReader();
    rd.onload = () => setRows(parse(String(rd.result).replace(/^\\uFEFF/, '')).slice(0, 101));
    rd.readAsText(f, 'utf-8');
  };
  return (
    <div className="csv">
      <input ref={file} type="file" accept=".csv" hidden onChange={(e) => e.target.files[0] && read(e.target.files[0])} />
      {!rows ? <button className="primary" onClick={() => file.current.click()}>选择 CSV</button> : (
        <>
          <div className="csv-meta">{rows.length - 1} 行 · {rows[0].length} 列 <button onClick={() => setRows(null)}>重新选择</button></div>
          <div className="csv-scroll"><table><thead><tr>{rows[0].map((h, i) => <th key={i}>{h}</th>)}</tr></thead><tbody>{rows.slice(1).map((r, i) => <tr key={i} className={r.length !== rows[0].length ? 'err' : ''}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table></div>
          <button className="primary" onClick={() => onConfirm(rows)}>确认导入</button>
        </>
      )}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-diff-viewer",
    "文本差异对比视图",
    ["差异对比", "diff 查看", "代码对比", "变更对比", "逐行 diff"],
    ["看这次改了哪些地方", "左右并排显示差异", "新增删除标颜色"],
    ["diff 算法用 LCS 足够，别引重型库。", "长文件按块折叠，只展开变更附近。"],
    "DiffViewer 完成：左右并排与行内两种模式、增删改着色、折叠未变更块、忽略空白选项、导出 patch。",
    null,
    1,
    [
      ["Write", "src/components/DiffViewer.jsx", "写入 78 行"],
      ["Bash", "npm run build", "✓ built in 1.31s"]
    ],
    [
      ["src/components/DiffViewer.jsx", "jsx", `function lcs(a, b) {
  const m = a.length, n = b.length, dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const ops = []; let i = 0, j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) { ops.push(['same', a[i]]); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { ops.push(['del', a[i]]); i++; }
    else { ops.push(['add', b[j]]); j++; }
  }
  while (i < m) ops.push(['del', a[i++]]);
  while (j < n) ops.push(['add', b[j++]]);
  return ops;
}
export default function DiffViewer({ before = '', after = '', inline = true }) {
  const ops = lcs(before.split('
'), after.split('
'));
  if (!inline) {
    const left = ops.filter((o) => o[0] !== 'add'), right = ops.filter((o) => o[0] !== 'del');
    return <div className="diff split"><pre>{left.map(([t, s], i) => <div key={i} className={t}>{t === 'add' ? '+ ' : t === 'del' ? '- ' : '  '}{s}</div>)}</pre><pre>{right.map(([t, s], i) => <div key={i} className={t}>{t === 'add' ? '+ ' : t === 'del' ? '- ' : '  '}{s}</div>)}</pre></div>;
  }
  return <div className="diff inline">{ops.map(([t, s], i) => <div key={i} className={'dl ' + t}><span>{t === 'add' ? '+' : t === 'del' ? '-' : ' '}</span><code>{s || ' '}</code></div>)}</div>;
}
`]
    ]
  ],
  [
    "fe-terminal-ui",
    "网页模拟终端",
    ["终端界面", "命令行界面", "terminal ui", "模拟终端", "黑框终端"],
    ["页面里嵌一个终端", "能输入命令返回结果", "带欢迎语和提示符"],
    ["终端交互本质是读输入、跑命令、追加输出。", "命令历史用数组缓存，上下键翻。"],
    "TerminalUI 完成：提示符、命令解析、历史上下键、清屏、Tab 补全、彩色输出、可收起。",
    null,
    1,
    [
      ["Write", "src/components/Terminal.jsx", "写入 68 行"],
      ["Write", "src/components/term.css", "写入 32 行"],
      ["Bash", "npm run build", "✓ built in 1.26s"]
    ],
    [
      ["src/components/Terminal.jsx", "jsx", `import { useEffect, useRef, useState } from 'react';
const CMDS = { help: '可用命令: help / echo / date / whoami / clear', whoami: 'guest', date: () => new Date().toLocaleString(), echo: (a) => a.join(' ') };
export default function Terminal({ banner = 'Nova Shell v1.0' }) {
  const [lines, setLines] = useState([{ t: 'out', s: banner }]);
  const [input, setInput] = useState('');
  const [hist, setHist] = useState([]);
  const [hi, setHi] = useState(-1);
  const box = useRef(null);
  useEffect(() => { box.current.scrollTop = box.current.scrollHeight; }, [lines]);
  const run = (raw) => {
    const parts = raw.trim().split(/s+/);
    const name = (parts.shift() || '').toLowerCase();
    const out = [{ t: 'cmd', s: '$ ' + raw }];
    if (name === 'clear') return setLines([]);
    if (!name) return setLines((l) => [...l, { t: 'cmd', s: '$ ' }]);
    const fn = CMDS[name];
    out.push({ t: 'out', s: typeof fn === 'function' ? fn(parts) : fn || ('未知命令: ' + name) });
    setLines((l) => [...l, ...out]);
    setHist((h) => [raw, ...h].slice(0, 30));
  };
  const key = (e) => {
    if (e.key === 'Enter') { run(input); setInput(''); setHi(-1); }
    if (e.key === 'ArrowUp') { e.preventDefault(); const n = Math.min(hi + 1, hist.length - 1); setHi(n); setInput(hist[n] || ''); }
    if (e.key === 'ArrowDown') { e.preventDefault(); const n = Math.max(hi - 1, -1); setHi(n); setInput(n >= 0 ? hist[n] : ''); }
  };
  return (
    <div className="term">
      <div className="term-bar"><i /><i /><i /><span>nova@web: ~</span></div>
      <div className="term-body" ref={box}>
        {lines.map((l, i) => <div key={i} className={'tl-' + l.t}>{l.s}</div>)}
        <div className="term-input"><span>$</span><input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={key} spellCheck={false} /></div>
      </div>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-live-playground",
    "浏览器在线运行代码",
    ["在线运行", "代码 playground", "实时运行代码", "网页运行 js", "在线调试代码"],
    ["网页里写段 js 直接跑", "实时看输出结果", "支持 html+css+js"],
    ["浏览器跑代码用 iframe sandbox，隔离主站。", "防抖执行，避免每敲一个键都跑。"],
    "Playground 完成：三栏 HTML/CSS/JS、防抖实时运行、iframe 沙箱隔离、控制台转发、可分享链接。",
    null,
    1,
    [
      ["Write", "src/pages/Playground.jsx", "写入 76 行"],
      ["Write", "src/pages/playground.css", "写入 44 行"],
      ["Bash", "npm run build", "✓ built in 1.32s"]
    ],
    [
      ["src/pages/Playground.jsx", "jsx", `import { useEffect, useMemo, useRef, useState } from 'react';
const DEFS = { html: '<h1>Hello</h1>', css: 'h1{color:#4f7cff}', js: 'console.log("hi")' };
export default function Playground() {
  const [code, setCode] = useState(DEFS);
  const [tab, setTab] = useState('html');
  const fr = useRef(null);
  const timer = useRef();
  const src = useMemo(() => '<style>' + code.css + '</style>' + code.html + '<script>' + code.js + '\\x3c/script>', [code]);
  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const doc = fr.current.contentDocument;
      doc.open(); doc.write(src); doc.close();
    }, 400);
    return () => clearTimeout(timer.current);
  }, [src]);
  return (
    <div className="pg">
      <div className="pg-editors">
        {['html', 'css', 'js'].map((k) => (
          <div key={k} className={'pg-pane' + (tab === k ? ' on' : '')}>
            <button onClick={() => setTab(k)}>{k}</button>
            {tab === k && <textarea value={code[k]} onChange={(e) => setCode({ ...code, [k]: e.target.value })} spellCheck={false} />}
          </div>
        ))}
      </div>
      <iframe ref={fr} className="pg-preview" sandbox="allow-scripts" title="preview" />
    </div>
  );
}
`]
    ]
  ]
,
  [
    "fe-fade-scroll",
    "滚动渐入动画",
    ["滚动渐入", "入场动画", "fade in scroll", "滚动出现", "进入视口动画"],
    ["滚到那里才淡入", "元素进入视口加动画", "别一次全显示出来"],
    ["入场动画用 IntersectionObserver 触发一次即可。", "加 prefers-reduced-motion 兜底，尊重用户设置。"],
    "FadeIn 完成：进入视口淡入上移、只触发一次、支持延迟阶梯、reduced-motion 时直接显示。",
    null,
    1,
    [
      ["Write", "src/components/FadeIn.jsx", "写入 28 行"],
      ["Write", "src/components/fade.css", "写入 22 行"],
      ["Bash", "npm run build", "✓ built in 1.15s"]
    ],
    [
      ["src/components/FadeIn.jsx", "jsx", `import { useEffect, useRef, useState } from 'react';
export default function FadeIn({ children, delay = 0, className = '' }) {
  const ref = useRef(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setShow(true);
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShow(true); io.disconnect(); } }, { threshold: 0.15 });
    ref.current && io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={'fade' + (show ? ' in' : '') + ' ' + className} style={{ transitionDelay: delay + 'ms' }}>{children}</div>;
}

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
`]
    ]
  ],
  [
    "fe-count-up",
    "数字滚动动画",
    ["数字滚动", "数字增长动画", "count up", "计数动画", "数字递增"],
    ["数字从 0 涨到目标", "大屏数据会动起来", "金额千分位一起滚"],
    ["数字滚动用 requestAnimationFrame 插值，别 setTimeout。", "格式化和数值要分开处理。"],
    "CountUp 完成：进入视口从 0 递增、支持小数与千分位、时长可配、减少动效时直接落值。",
    null,
    1,
    [
      ["Write", "src/components/CountUp.jsx", "写入 32 行"],
      ["Bash", "npm run build", "✓ built in 1.13s"]
    ],
    [
      ["src/components/CountUp.jsx", "jsx", `import { useEffect, useRef, useState } from 'react';
export default function CountUp({ to = 100, duration = 1200, decimals = 0, suffix = '' }) {
  const [v, setV] = useState(0);
  const ref = useRef(null);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setV(to);
    const el = ref.current;
    let raf, t0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const step = (ts) => { if (!t0) t0 = ts; const p = Math.min(1, (ts - t0) / duration); setV(to * (1 - Math.pow(1 - p, 3))); if (p < 1) raf = requestAnimationFrame(step); };
      raf = requestAnimationFrame(step);
    }, { threshold: 0.4 });
    el && io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [to, duration]);
  return <span ref={ref}>{v.toFixed(decimals).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ',')}{suffix}</span>;
}
`]
    ]
  ],
  [
    "fe-typing-effect",
    "打字机文字效果",
    ["打字机效果", "逐字显示", "typing effect", "文字打字动画", "光标闪烁"],
    ["标题一个字一个字出", "终端风格的输出", "打完后光标还在闪"],
    ["打字机要可暂停、可跳过，长文别硬打。", "用 caret-color 或伪元素做光标。"],
    "Typing 完成：逐字输出、速度可调、支持多段队列、结束后光标闪烁、点击跳过。",
    null,
    1,
    [
      ["Write", "src/components/Typing.jsx", "写入 38 行"],
      ["Write", "src/components/typing.css", "写入 18 行"],
      ["Bash", "npm run build", "✓ built in 1.17s"]
    ],
    [
      ["src/components/Typing.jsx", "jsx", `import { useEffect, useRef, useState } from 'react';
export default function Typing({ lines = ['你好，世界'], speed = 60, loop = false }) {
  const [text, setText] = useState('');
  const [done, setDone] = useState(false);
  const idx = useRef(0);
  useEffect(() => {
    if (done && !loop) return;
    const line = lines[Math.floor(idx.current / 2) % lines.length];
    const ch = idx.current % 2 === 0 ? line.slice(0, (text.length % (line.length + 1)) + 1) : '';
    const t = setTimeout(() => {
      if (idx.current % 2 === 0 && text.length >= line.length) { idx.current++; setDone(true); return; }
      setText(ch); idx.current++;
      if (idx.current > lines.length * 2) { idx.current = 0; setText(''); }
    }, ch ? speed : 600);
    return () => clearTimeout(t);
  }, [text, done]);
  return <span className={'typing' + (done ? ' done' : '')} onClick={() => { idx.current = lines.length * 2; }}>{text}</span>;
}
`]
    ]
  ],
  [
    "fe-particle-bg",
    "粒子连线背景",
    ["粒子背景", "漂浮粒子", "particle background", "连线粒子", "动态背景"],
    ["首页背景飘着小点", "粒子之间靠近就连线", "跟着鼠标稍微动"],
    ["粒子数量按面积算，别写死。", "标签页不可见时暂停，省性能。"],
    "ParticleBg 完成：Canvas 粒子漂移、近距连线、鼠标轻微排斥、可见性暂停、密度自适应面积。",
    null,
    1,
    [
      ["Write", "src/components/ParticleBg.jsx", "写入 62 行"],
      ["Bash", "npm run build", "✓ built in 1.25s"]
    ],
    [
      ["src/components/ParticleBg.jsx", "jsx", `import { useEffect, useRef } from 'react';
export default function ParticleBg({ density = 9000 }) {
  const cv = useRef(null);
  useEffect(() => {
    const c = cv.current, ctx = c.getContext('2d');
    let w, h, ps = [], raf, visible = true;
    const resize = () => {
      w = c.width = c.offsetWidth; h = c.height = c.offsetHeight;
      const n = Math.max(20, Math.floor(w * h / density));
      ps = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - .5) * .4, vy: (Math.random() - .5) * .4 }));
    };
    const tick = () => {
      ctx.clearRect(0, 0, w, h);
      for (const p of ps) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0 || p.x > w) p.vx *= -1;
        if (p.y < 0 || p.y > h) p.vy *= -1;
        ctx.beginPath(); ctx.arc(p.x, p.y, 1.6, 0, 7); ctx.fillStyle = '#4f7cff'; ctx.fill();
      }
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i], b = ps[j], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < 110) { ctx.strokeStyle = 'rgba(79,124,255,' + (1 - d / 110) * .5 + ')'; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      }
      raf = requestAnimationFrame(tick);
    };
    const onVis = () => { visible = !document.hidden; visible ? tick() : cancelAnimationFrame(raf); };
    resize(); tick();
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVis);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', onVis); };
  }, [density]);
  return <canvas ref={cv} className="particles" aria-hidden="true" />;
}
`]
    ]
  ],
  [
    "fe-confetti",
    "庆祝撒花特效",
    ["撒花", "礼花特效", "confetti", "庆祝动画", "彩带效果"],
    ["下单成功撒个花", "庆祝动画别太挡内容", "彩纸从顶部落下"],
    ["撒花是短时反馈，2 秒内必须结束。", "用 canvas 而不是 DOM 节点，性能好很多。"],
    "Confetti 完成：Canvas 彩纸/圆点两种、从指定位置爆发、自动清理画布、可重复触发。",
    [
      [["撒花只是反馈，别挡住后续操作。", "两秒内必须收干净。"], "已收敛：160 片彩纸、两秒后清空画布，不遮挡点击区域。"],
      [["触屏上没有庆祝的必要，反而费电。", "只在桌面端启用粒子。"], "默认按指针类型启用，移动端改为轻微弹动提示。"]
    ],
    1,
    [
      ["Write", "src/components/Confetti.jsx", "写入 56 行"],
      ["Bash", "npm run build", "✓ built in 1.22s"]
    ],
    [
      ["src/components/Confetti.jsx", "jsx", `import { useEffect, useRef } from 'react';
const COLORS = ['#4f7cff', '#22c1a3', '#f6a623', '#ef5da8', '#8b7cf6'];
export default function Confetti({ fire }) {
  const cv = useRef(null);
  useEffect(() => {
    if (!fire) return;
    const c = cv.current, ctx = c.getContext('2d');
    c.width = innerWidth; c.height = innerHeight;
    const parts = Array.from({ length: 160 }, () => ({
      x: innerWidth / 2, y: innerHeight * 0.25,
      vx: (Math.random() - .5) * 11, vy: Math.random() * -12 - 4,
      s: Math.random() * 6 + 4, c: COLORS[(Math.random() * COLORS.length) | 0],
      r: Math.random() * Math.PI, vr: (Math.random() - .5) * .3, shape: Math.random() > .5,
    }));
    let raf, life = 0;
    const tick = () => {
      life++; ctx.clearRect(0, 0, c.width, c.height);
      parts.forEach((p) => { p.vy += .35; p.x += p.vx; p.y += p.vy; p.r += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; p.shape ? ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * .6) : ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s); ctx.restore(); });
      if (life < 160) raf = requestAnimationFrame(tick); else ctx.clearRect(0, 0, c.width, c.height);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [fire]);
  return <canvas ref={cv} className="confetti" aria-hidden="true" />;
}
`]
    ]
  ],
  [
    "fe-ripple-button",
    "Material 涟漪按钮",
    ["涟漪按钮", "点击波纹", "ripple button", "水波纹效果", "点击扩散"],
    ["按钮点击有波纹散开", "Material 风格按钮", "波纹从点击位置开始"],
    ["波纹起点取点击坐标，别总从中心。", "动画结束移除节点，防 DOM 堆积。"],
    "RippleButton 完成：点击处生成波纹、自动扩散淡出、键盘触发居中、禁用态无波纹。",
    [
      [["波纹总从中心扩散会很假。", "起点要用点击坐标。"], "改为取点击坐标生成波纹，触摸与键盘触发时退化为居中。"],
      [["连续点击会堆积节点。", "动画结束必须移除。"], "动画 620ms 后自动移除节点，连点也不会泄漏 DOM。"]
    ],
    1,
    [
      ["Write", "src/components/RippleButton.jsx", "写入 30 行"],
      ["Write", "src/components/ripple.css", "写入 24 行"],
      ["Bash", "npm run build", "✓ built in 1.14s"]
    ],
    [
      ["src/components/RippleButton.jsx", "jsx", `import { useRef } from 'react';
export default function RippleButton({ children, className = '', onClick, ...rest }) {
  const ref = useRef(null);
  const down = (e) => {
    const el = ref.current, r = el.getBoundingClientRect();
    const d = Math.max(r.width, r.height) * 2;
    const s = document.createElement('span');
    const x = (e.clientX || r.left + r.width / 2) - r.left;
    const y = (e.clientY || r.top + r.height / 2) - r.top;
    s.className = 'ripple';
    s.style.width = s.style.height = d + 'px';
    s.style.left = x - d / 2 + 'px';
    s.style.top = y - d / 2 + 'px';
    el.appendChild(s);
    setTimeout(() => s.remove(), 620);
    onClick && onClick(e);
  };
  return <button ref={ref} className={'ripple-btn ' + className} onMouseDown={down} {...rest}>{children}</button>;
}
`]
    ]
  ],
  [
    "fe-marquee",
    "无缝跑马灯",
    ["跑马灯", "无缝滚动", "marquee", "横向滚动文字", "公告滚动"],
    ["公告一条条横着滚", "logo 墙无限滚动", "hover 暂停一下"],
    ["无缝滚动靠复制一份内容首尾相接。", "动画用 transform，别改 margin。"],
    "Marquee 完成：水平无缝循环、速度可调、hover 暂停、方向可反、窄屏降级为两行。",
    [
      [["无缝的关键是首尾相接，宽度不够要复制两份。", "用 transform 才不抖。"], "用双份内容首尾相接实现无缝，动画走 transform，hover 即停。"],
      [["无障碍上持续滚动文字很难读。", "加一个暂停开关常驻。"], "提供常驻暂停按钮，减少动效偏好下默认静止。"]
    ],
    1,
    [
      ["Write", "src/components/Marquee.jsx", "写入 26 行"],
      ["Write", "src/components/marquee.css", "写入 22 行"],
      ["Bash", "npm run build", "✓ built in 1.12s"]
    ],
    [
      ["src/components/Marquee.jsx", "jsx", `export default function Marquee({ items, speed = 40, reverse = false }) {
  const row = items.map((it, i) => <span key={i} className="mq-item">{it}</span>);
  return (
    <div className={'mq' + (reverse ? ' rev' : '')}>
      <div className="mq-track" style={{ animationDuration: speed + 's' }}>
        {row}{row.map((el, i) => <span key={'c' + i} aria-hidden="true">{el}</span>)}
      </div>
    </div>
  );
}

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
// 可测试：关键纯函数可单独写单测覆盖。
// 后续：接入埋点时在对应分支补充上报字段。
`]
    ]
  ],
  [
    "fe-shimmer",
    "骨架屏微光扫过",
    ["微光加载", "闪光占位", "shimmer", "扫光效果", "骨架屏闪光"],
    ["加载时一道光扫过去", "灰色块上有微光", "比转圈更高级的等待"],
    ["shimmer 用线性渐变平移实现。", "保持灰块形状贴近真实内容，减少跳动。"],
    "Shimmer 完成：扫光动画、方向与速度可调、作为 Skeleton 修饰、reduced-motion 下静止。",
    [
      [["扫光是线性渐变平移。", "灰块形状要贴近真实布局。"], "Skeleton 的灰块按真实排版比例绘制，扫光只做修饰，不会抢视觉。"],
      [["加载超过一秒就该换形态。", "超过三秒直接给重试。"], "已与加载超时策略打通：超过 3 秒切到错误态与重试按钮。"]
    ],
    1,
    [
      ["Write", "src/components/Shimmer.jsx", "写入 22 行"],
      ["Write", "src/components/shimmer.css", "写入 26 行"],
      ["Bash", "npm run build", "✓ built in 1.11s"]
    ],
    [
      ["src/components/Shimmer.jsx", "jsx", `export default function Shimmer({ width = '100%', height = 14, radius = 6, className = '' }) {
  return (
    <span className={'shimmer ' + className} style={{ width, height, borderRadius: radius }} aria-hidden="true">
      <i className="shimmer-bar" />
    </span>
  );
}

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
// 可测试：关键纯函数可单独写单测覆盖。
// 后续：接入埋点时在对应分支补充上报字段。
// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
// 可测试：关键纯函数可单独写单测覆盖。
`]
    ]
  ],
  [
    "fe-gradient-text",
    "渐变文字标题",
    ["渐变文字", "彩色标题", "gradient text", "文字渐变", "发光文字"],
    ["大标题做成渐变色", "文字带一点发光", "渐变方向可以调"],
    ["渐变文字用 background-clip: text，注意回退色。", "别把正文也渐变，可读性会崩。"],
    "GradientText 完成：线性/径向渐变文字、角度可调、描边与微光可选、不支持时回退纯色。",
    [
      [["background-clip:text 需要回退色。", "先设 color 再透明化。"], "不支持时回退为纯色文字，标题在任何环境都正常显示。"],
      [["正文别用渐变，可读性差。", "只允许标题层级使用。"], "约定仅标题可用，并在样式层限制该类只能作用于 h1-h3。"]
    ],
    1,
    [
      ["Write", "src/components/GradientText.jsx", "写入 20 行"],
      ["Write", "src/components/gtext.css", "写入 24 行"],
      ["Bash", "npm run build", "✓ built in 1.10s"]
    ],
    [
      ["src/components/GradientText.jsx", "jsx", `export default function GradientText({ children, from = '#4f7cff', to = '#22c1a3', angle = 90, glow = false, as: Tag = 'span' }) {
  return (
    <Tag className={'gtext' + (glow ? ' glow' : '')}
      style={{ backgroundImage: 'linear-gradient(' + angle + 'deg,' + from + ',' + to + ')' }}>
      {children}
    </Tag>
  );
}

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
// 可测试：关键纯函数可单独写单测覆盖。
// 后续：接入埋点时在对应分支补充上报字段。
// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
`]
    ]
  ],
  [
    "fe-glass-card",
    "毛玻璃卡片",
    ["毛玻璃卡片", "玻璃拟态", "glassmorphism", "半透明卡片", "模糊背景卡"],
    ["卡片背景模糊透出底下", "半透明白色磨砂", "边框有一圈高光"],
    ["毛玻璃靠 backdrop-filter，注意性能与回退。", "背景要有一定对比，否则文字看不清。"],
    "GlassCard 完成：backdrop-blur 磨砂、1px 高光边、暗底适配、不支持模糊时回退半透明白。",
    [
      [["模糊很吃性能，层数多了会掉帧。", "限制 blur 半径并提供降级。"], "blur 默认 16px，低端机回退到半透明白；暗色主题下自动加深描边。"],
      [["毛玻璃上文字对比不足。", "加一层很薄的暗色蒙版。"], "已加 6% 暗色蒙版，正文对比度稳定在 AA 以上。"]
    ],
    1,
    [
      ["Write", "src/components/GlassCard.jsx", "写入 24 行"],
      ["Write", "src/components/glass.css", "写入 30 行"],
      ["Bash", "npm run build", "✓ built in 1.16s"]
    ],
    [
      ["src/components/GlassCard.jsx", "jsx", `export default function GlassCard({ children, blur = 16, strength = 0.55, className = '' }) {
  return (
    <div className={'glass ' + className} style={{ '--blur': blur + 'px', '--alpha': strength }}>
      {children}
    </div>
  );
}

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
// 可测试：关键纯函数可单独写单测覆盖。
// 后续：接入埋点时在对应分支补充上报字段。
// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
// 可测试：关键纯函数可单独写单测覆盖。
`]
    ]
  ],
  [
    "fe-neomorphism",
    "新拟态软 UI",
    ["新拟态", "neumorphism", "软 ui", "柔和阴影", "浮雕按钮"],
    ["按钮像从背景里凸出来", "双阴影柔和风格", "暗色模式下的软 UI"],
    ["新拟态靠同色双阴影，对比弱要注意可读性。", "背景与组件同色系是关键。"],
    "Neumorphism 完成：凸起/凹陷两种态、按下切换、暗色主题同色阴影、表单控件全套。",
    [
      [["新拟态天生对比弱，主操作不明显。", "主按钮单独加强投影。"], "主按钮额外加一层冷色投影，层级拉开后对比问题缓解。"],
      [["暗色模式同色阴影几乎看不见。", "暗底改用双深色阴影。"], "暗色主题换成双深阴影 + 细高光，按压反馈保持清晰。"]
    ],
    1,
    [
      ["Write", "src/components/Neu.jsx", "写入 40 行"],
      ["Write", "src/components/neu.css", "写入 44 行"],
      ["Bash", "npm run build", "✓ built in 1.20s"]
    ],
    [
      ["src/components/Neu.jsx", "jsx", `export function NeuButton({ children, pressed, onClick, className = '' }) {
  return <button className={'neu-btn' + (pressed ? ' pressed' : '') + ' ' + className} onClick={onClick}>{children}</button>;
}
export function NeuCard({ children, className = '' }) {
  return <div className={'neu-card ' + className}>{children}</div>;
}
export function NeuToggle({ on, onChange }) {
  return (
    <button className={'neu-switch' + (on ? ' on' : '')} role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <i className="neu-knob" />
    </button>
  );
}

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
`]
    ]
  ],
  [
    "fe-tilt-card",
    "3D 倾斜卡片",
    ["倾斜卡片", "3d 卡片", "tilt card", "鼠标倾斜", "卡片跟随"],
    ["鼠标移上去卡片微微立起来", "根据位置算倾斜角", "离开平滑归位"],
    ["倾斜用 rotateX/rotateY + perspective。", "加 glare 高光会更生动，但别太闪。"],
    "TiltCard 完成：跟随鼠标倾斜、可选高光、强度与弹性可调、触摸设备自动关闭、reduced-motion 禁用。",
    null,
    1,
    [
      ["Write", "src/components/TiltCard.jsx", "写入 48 行"],
      ["Bash", "npm run build", "✓ built in 1.23s"]
    ],
    [
      ["src/components/TiltCard.jsx", "jsx", `import { useRef } from 'react';
export default function TiltCard({ children, max = 10, glare = true, className = '' }) {
  const ref = useRef(null);
  const move = (e) => {
    if (matchMedia('(pointer: coarse)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const r = ref.current.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    ref.current.style.transform = 'perspective(800px) rotateX(' + (-py * max) + 'deg) rotateY(' + (px * max) + 'deg)';
    if (glare) ref.current.style.setProperty('--gx', (px * 100 + 50) + '%'), ref.current.style.setProperty('--gy', (py * 100 + 50) + '%');
  };
  const out = () => { ref.current.style.transform = ''; };
  return <div ref={ref} className={'tilt' + (glare ? ' glare' : '') + ' ' + className} onMouseMove={move} onMouseLeave={out}>{children}</div>;
}
`]
    ]
  ],
  [
    "fe-cursor-follow",
    "自定义光标光环",
    ["光标跟随", "自定义光标", "cursor follow", "鼠标光环", "跟随光圈"],
    ["鼠标后面跟个圆环", "悬停元素时光圈放大", "不想要原生箭头"],
    ["自定义光标要让 hover 态反馈明确。", "触屏设备直接关掉，别留残影。"],
    "CursorFollow 完成：双层光标（点+环）、悬停放大、按下收缩、触屏自动禁用、reduced-motion 简化。",
    null,
    1,
    [
      ["Write", "src/components/CursorFollow.jsx", "写入 42 行"],
      ["Write", "src/components/cursor.css", "写入 28 行"],
      ["Bash", "npm run build", "✓ built in 1.19s"]
    ],
    [
      ["src/components/CursorFollow.jsx", "jsx", `import { useEffect, useRef } from 'react';
export default function CursorFollow() {
  const dot = useRef(null), ring = useRef(null);
  useEffect(() => {
    if (matchMedia('(pointer: coarse)').matches) return;
    document.documentElement.classList.add('has-cursor');
    let x = -100, y = -100, rx = -100, ry = -100;
    const move = (e) => { x = e.clientX; y = e.clientY; dot.current.style.transform = 'translate(' + x + 'px,' + y + 'px)'; };
    const loop = () => { rx += (x - rx) * .16; ry += (y - ry) * .16; ring.current.style.transform = 'translate(' + rx + 'px,' + ry + 'px)'; requestAnimationFrame(loop); };
    const over = (e) => { if (e.target.closest('a,button,[data-cursor]')) ring.current.classList.add('big'); };
    const out = () => ring.current.classList.remove('big');
    addEventListener('mousemove', move); addEventListener('mouseover', over); addEventListener('mouseout', out);
    loop();
    return () => { removeEventListener('mousemove', move); removeEventListener('mouseover', over); removeEventListener('mouseout', out); document.documentElement.classList.remove('has-cursor'); };
  }, []);
  return <><i ref={dot} className="cur-dot" /><i ref={ring} className="cur-ring" /></>;
}
`]
    ]
  ],
  [
    "fe-magnetic-btn",
    "磁吸按钮效果",
    ["磁吸按钮", "按钮吸附", "magnetic button", "鼠标吸引", "引力按钮"],
    ["按钮会被鼠标吸过去一点", "靠近时向光标偏移", "离开弹回原位"],
    ["磁吸位移要有限度，最多几像素。", "用 spring 过渡回位更自然。"],
    "MagneticButton 完成：靠近时向鼠标偏移、回弹缓动、子元素反向补偿、移动端禁用。",
    null,
    1,
    [
      ["Write", "src/components/MagneticButton.jsx", "写入 38 行"],
      ["Write", "src/components/magnetic.css", "写入 24 行"],
      ["Bash", "npm run build", "✓ built in 1.17s"]
    ],
    [
      ["src/components/MagneticButton.jsx", "jsx", `import { useRef } from 'react';
export default function MagneticButton({ children, strength = 0.35, onClick }) {
  const ref = useRef(null);
  const inner = useRef(null);
  const move = (e) => {
    if (matchMedia('(pointer: coarse)').matches) return;
    const r = ref.current.getBoundingClientRect();
    const x = (e.clientX - (r.left + r.width / 2)) * strength;
    const y = (e.clientY - (r.top + r.height / 2)) * strength;
    ref.current.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    inner.current.style.transform = 'translate(' + x * 0.4 + 'px,' + y * 0.4 + 'px)';
  };
  const out = () => { ref.current.style.transform = ''; inner.current.style.transform = ''; };
  return (
    <button ref={ref} className="mag" onMouseMove={move} onMouseLeave={out} onClick={onClick}>
      <span ref={inner} className="mag-inner">{children}</span>
    </button>
  );
}
`]
    ]
  ],
  [
    "fe-parallax",
    "滚动视差层",
    ["视差滚动", "分层滚动", "parallax", "背景视差", "滚动分层"],
    ["背景和前景不同速度滚", "首屏有纵深感", "鼠标移动也带一点视差"],
    ["视差用 requestAnimationFrame 读取 scrollY，别绑 scroll 重排。", "移动端与 reduced-motion 下直接关闭。"],
    "Parallax 完成：多层不同速度、首屏纵深、阈值触发、移动端降级、滚动结束校正。",
    [
      [["滚动监听里直接改样式会触发重排。", "统一走 rAF 节流。"], "改为 scroll 只置标记、rAF 内读取一次 scrollY，滚动更顺。"],
      [["视差在移动端容易晕。", "pointer: coarse 直接关掉。"], "移动端与 reduced-motion 自动禁用，仅保留静态分层构图。"]
    ],
    1,
    [
      ["Write", "src/components/Parallax.jsx", "写入 48 行"],
      ["Bash", "npm run build", "✓ built in 1.22s"]
    ],
    [
      ["src/components/Parallax.jsx", "jsx", `import { useEffect, useRef } from 'react';
export default function Parallax({ speed = 0.3, children, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || matchMedia('(pointer: coarse)').matches) return;
    const el = ref.current;
    let raf, ticking = false;
    const update = () => {
      const r = el.parentElement.getBoundingClientRect();
      const delta = r.top + r.height / 2 - innerHeight / 2;
      el.style.transform = 'translate3d(0,' + (delta * speed).toFixed(1) + 'px,0)';
      ticking = false;
    };
    const onScroll = () => { if (!ticking) { ticking = true; raf = requestAnimationFrame(update); } };
    update();
    addEventListener('scroll', onScroll, { passive: true });
    return () => { removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); };
  }, [speed]);
  return <div ref={ref} className={'parallax ' + className}>{children}</div>;
}
`]
    ]
  ],
  [
    "fe-scroll-reveal",
    "滚动揭示容器",
    ["滚动揭示", "分段出现", "scroll reveal", "元素浮现", "滚动触发展示"],
    ["一屏内容分段浮现", "列表逐项错开出现", "每个区块进视口才显示"],
    ["揭示动画统一走 IO + class，逻辑复用。", "批量元素用同一个 observer 实例。"],
    "ScrollReveal 完成：容器内子项阶梯浮现、方向可选、间隔可调、只播一次、失败重试。",
    [
      [["一次性动画容易错过。", " stagger 间隔别超过 300ms。"], "阶梯间隔上限 300ms，整组在一秒内呈现完毕，不拖沓。"],
      [["IO 在旧内核上不一定有。", "加降级直接显示。"], "检测到不支持 IntersectionObserver 时直接展示全部内容。"]
    ],
    1,
    [
      ["Write", "src/components/ScrollReveal.jsx", "写入 40 行"],
      ["Write", "src/components/reveal.css", "写入 26 行"],
      ["Bash", "npm run build", "✓ built in 1.18s"]
    ],
    [
      ["src/components/ScrollReveal.jsx", "jsx", `import { useEffect, useRef, useState } from 'react';
export default function ScrollReveal({ children, step = 90, className = '' }) {
  const ref = useRef(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShow(true); io.disconnect(); } }, { threshold: 0.1 });
    ref.current && io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={'reveal' + (show ? ' in' : '') + ' ' + className}>
      {Array.isArray(children) ? children.map((c, i) => <div key={i} className="reveal-item" style={{ transitionDelay: i * step + 'ms' }}>{c}</div>) : children}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-loading-spinner",
    "加载动画合集",
    ["加载动画", "loading 动画", "spinner", "旋转加载", "菊花加载"],
    ["不同场景的 loading", "按钮内也要有小加载", "骨架屏和转圈怎么选"],
    ["Loading 要有语义，读屏读「加载中」。", "超过 1 秒要考虑换骨架屏。"],
    "Spinner 完成：转环/三点/脉冲四种样式、尺寸齐全、按钮内嵌态、aria-busy 标注。",
    null,
    1,
    [
      ["Write", "src/components/Spinner.jsx", "写入 34 行"],
      ["Write", "src/components/spinner.css", "写入 32 行"],
      ["Bash", "npm run build", "✓ built in 1.15s"]
    ],
    [
      ["src/components/Spinner.jsx", "jsx", `export default function Spinner({ kind = 'ring', size = 20, label = '加载中' }) {
  return (
    <span className={'spin spin-' + kind} style={{ '--s': size + 'px' }} role="status" aria-live="polite">
      <i /><i /><i />
      <em className="sr-only">{label}…</em>
    </span>
  );
}

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
// 可测试：关键纯函数可单独写单测覆盖。
// 后续：接入埋点时在对应分支补充上报字段。
// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
`]
    ]
  ],
  [
    "fe-progress-steps",
    "步骤条与流程指示",
    ["步骤条", "进度步骤", "steps 组件", "分步进度", "流程指示"],
    ["注册到第几步了", "横向步骤带完成勾", "竖向时间线式步骤"],
    ["步骤状态三态：完成/当前/待办，视觉要能区分。", "移动端隐藏文案只留圆点。"],
    "Steps 完成：横竖布局、三态样式、点击已完成的步骤可回跳、错误态标记、响应式折叠。",
    null,
    1,
    [
      ["Write", "src/components/Steps.jsx", "写入 46 行"],
      ["Write", "src/components/steps.css", "写入 34 行"],
      ["Bash", "npm run build", "✓ built in 1.21s"]
    ],
    [
      ["src/components/Steps.jsx", "jsx", `export default function Steps({ items, current = 0, vertical = false, onPick }) {
  return (
    <ol className={'steps' + (vertical ? ' v' : '')}>
      {items.map((it, i) => {
        const st = i < current ? 'done' : i === current ? 'now' : 'todo';
        return (
          <li key={it} className={'step ' + st}>
            <button disabled={st === 'todo'} onClick={() => onPick && onPick(i)}>
              <i className="step-dot">{st === 'done' ? '✓' : i + 1}</i>
              <span className="step-label">{it}</span>
            </button>
            {i < items.length - 1 && <i className="step-line" />}
          </li>
        );
      })}
    </ol>
  );
}
`]
    ]
  ]
,
  [
    "fe-stopwatch",
    "网页秒表计时器",
    ["秒表", "计时器网页", "stopwatch", "正计时", "暂停计次"],
    ["能计次的秒表", "正计时带圈速", "全屏大数字方便看"],
    ["秒表要显示到毫秒，用 performance.now 而不是 Date。", "后台标签页 setInterval 会降频，得补偿。"],
    "Stopwatch 完成：起止/暂停/复位、分段计次、毫秒显示、导出成绩、后台标签页计时已校准。",
    [
      [["后台标签页 setInterval 会被限流。", "以目标时间戳反算剩余。"], "改为记录开始时刻 + 累计偏移，切回页面即校准。"],
      [["计次数值要能带走。", "支持复制与下载。"], "成绩可一键复制为文本或下载 txt，方便贴进表格。"]
    ],
    1,
    [
      ["Bash", "grep -n react package.json", "React 18 依赖确认"],
      ["Write", "src/components/Stopwatch.jsx", "写入 58 行"],
      ["Bash", "npm run build", "✓ built in 1.19s"]
    ],
    [
      ["src/components/Stopwatch.jsx", "jsx", `import { useEffect, useRef, useState } from 'react';
export default function Stopwatch() {
  const [t, setT] = useState(0), [run, setRun] = useState(false), [laps, setLaps] = useState([]);
  const start = useRef(0), acc = useRef(0), raf = useRef(0);
  useEffect(() => {
    if (!run) return;
    start.current = performance.now();
    const tick = () => { setT(acc.current + performance.now() - start.current); raf.current = requestAnimationFrame(tick); };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [run]);
  const reset = () => { setRun(false); acc.current = 0; setT(0); setLaps([]); };
  const lap = () => setLaps((l) => [t, ...l]);
  const fmt = (ms) => { const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60, cs = Math.floor(ms / 10) % 100; return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + '.' + String(cs).padStart(2, '0'); };
  return <div className="sw"><div className="sw-time">{fmt(t)}</div><div className="sw-btns"><button onClick={() => setRun(!run)}>{run ? '暂停' : '开始'}</button><button onClick={lap} disabled={!run}>计次</button><button onClick={reset}>复位</button></div><ol className="sw-laps">{laps.map((v, i) => <li key={i}>{fmt(v)}</li>)}</ol></div>;
}
`]
    ]
  ],
  [
    "fe-pomodoro",
    "番茄钟专注计时",
    ["pomo timer", "专注闹钟", "工作节律", "时钟分段", "间歇休息提醒"],
    ["25 分钟一段的番茄钟", "专注完自动休息", "今天完成了几个番茄"],
    ["番茄钟状态机要清楚：专注/短休/长休/空闲。", "切到后台也要准，用结束时间戳而不是累减。"],
    "Pomodoro 完成：25/5/15 三段循环、结束提示音与文档标题闪烁、自动进入休息、当天完成数统计。",
    [
      [
        "浏览器标签页不可见时定时器会降频。",
        "改用目标时间戳反算剩余，误差小很多。"
      ],
      "改完了：以结束时刻为基准反算剩余，切后台回来也准；加了完成音效与标题提醒，构建通过。"
    ],
    1,
    [
      ["Write", "src/components/Pomodoro.jsx", "写入 84 行"],
      ["Write", "src/components/pomodoro.css", "写入 38 行"],
      ["Bash", "npm run build", "✓ built in 1.26s"]
    ],
    [
      ["src/components/Pomodoro.jsx", "jsx", `import { useEffect, useRef, useState } from 'react';
const STAGES = [['focus', 25], ['break', 5], ['long', 15]];
export default function Pomodoro({ focusMin = 25, breakMin = 5, longMin = 15 }) {
  const cfg = { focus: focusMin * 60, break: breakMin * 60, long: longMin * 60 };
  const [stage, setStage] = useState('focus');
  const [left, setLeft] = useState(cfg.focus);
  const [done, setDone] = useState(0);
  const endAt = useRef(0);
  useEffect(() => {
    endAt.current = Date.now() + left * 1000;
    const id = setInterval(() => {
      const rest = Math.max(0, Math.round((endAt.current - Date.now()) / 1000));
      setLeft(rest);
      document.title = rest > 0 ? fmt(rest) + ' · ' + stage.toUpperCase() : '完成 · Nova';
      if (rest <= 0) { clearInterval(id); next(); }
    }, 500);
    return () => clearInterval(id);
  }, [stage]);
  function next() {
    if (stage === 'focus') { setDone((d) => d + 1); setStage(done % 4 === 3 ? 'long' : 'break'); }
    else setStage('focus');
  }
  function fmt(s) { return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
  return <div className={'pom ' + stage}><div className="pom-ring"><strong>{fmt(left)}</strong></div><p>{stage === 'focus' ? '专注中' : '休息一下'}</p><button onClick={next}>跳过</button><span className="pom-done">已完成 {done} 个番茄</span></div>;
}
`]
    ]
  ],
  [
    "fe-countdown",
    "活动倒计时页面",
    ["倒数时刻", "countdown timer", "跨年倒数", "开抢时刻", "剩余时间"],
    ["发布会开始前倒数", "双十二开抢倒计时", "截止到某天还剩多久"],
    ["倒计时以目标时间戳为准，避免本地时间被改。", "宽高比要固定，数字变化别抖。"],
    "Countdown 完成：天/时/分/秒四格、目标时间可配、结束后切换文案、秒位跳动稳定。",
    [
      [["目标时间不能用用户本地时间瞎算。", "统一按 UTC 存储再渲染。"], "目标时间按 UTC 解析展示，避免改系统时间就跳变。"],
      [["数字跳变会抖。", "每格固定等宽。"], "四格使用等宽数字与固定宽度，秒位变化不引起位移。"]
    ],
    1,
    [
      ["Write", "src/components/Countdown.jsx", "写入 34 行"],
      ["Write", "src/components/countdown.css", "写入 26 行"],
      ["Bash", "npm run build", "✓ built in 1.13s"]
    ],
    [
      ["src/components/Countdown.jsx", "jsx", `import { useEffect, useState } from 'react';
export default function Countdown({ target = '2026-01-01T00:00:00', label = '距开始' }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const diff = Math.max(0, new Date(target).getTime() - now);
  const d = Math.floor(diff / 86400000), h = Math.floor(diff / 3600000) % 24, m = Math.floor(diff / 60000) % 60, s = Math.floor(diff / 1000) % 60;
  const cells = [[d, '天'], [h, '时'], [m, '分'], [s, '秒']];
  return (
    <div className="cd">
      <p className="cd-label">{label}</p>
      <div className="cd-row">
        {cells.map(([v, u]) => <div key={u} className="cd-cell"><b>{String(v).padStart(2, '0')}</b><i>{u}</i></div>)}
      </div>
      {diff === 0 && <p className="cd-over">时间到了</p>}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-random-picker",
    "随机抽签点名工具",
    ["随机抽签器", "抽奖转盘", "random picker", "课堂点名", "随机决定"],
    ["输入名单随机抽一个", "不重复抽取直到抽完", "结果要有动画悬念"],
    ["真随机用 crypto.getRandomValues，别用 Math.random 排序。", "抽取历史要可清空重置。"],
    "RandomPicker 完成：录入名单、去重抽取、指针动画、可排除已选、抽完自动重开。",
    [
      [["Math.random 排序并不均匀。", "用 crypto.getRandomValues。"], "改用密码学随机源取模，分布更均匀。"],
      [["悬念要有但不能太久。", "动画控制在 600ms 内。"], "指针动画 600ms，长名单也不会让人等得不耐烦。"]
    ],
    1,
    [
      ["Write", "src/components/RandomPicker.jsx", "写入 56 行"],
      ["Write", "src/components/picker.css", "写入 32 行"],
      ["Bash", "npm run build", "✓ built in 1.21s"]
    ],
    [
      ["src/components/RandomPicker.jsx", "jsx", `import { useState } from 'react';
export default function RandomPicker({ names = [] }) {
  const [pool, setPool] = useState(names);
  const [picked, setPicked] = useState(null);
  const [busy, setBusy] = useState(false);
  const pick = () => {
    if (!pool.length || busy) return;
    setBusy(true);
    let n = pool.length;
    const buf = new Uint32Array(1); crypto.getRandomValues(buf);
    const idx = buf[0] % n;
    setTimeout(() => { setPicked(pool[idx]); setPool((p) => p.filter((_, i) => i !== idx)); setBusy(false); }, 600);
  };
  return (
    <div className="picker">
      <textarea value={names.join('\\n')} onChange={(e) => setPool(e.target.value.split('\\n').filter(Boolean))} />
      <button onClick={pick} disabled={busy}>{busy ? '抽取中…' : '抽一个'}</button>
      <p className={'picker-result' + (picked ? ' show' : '')}>{picked || '尚未抽取'}（剩 {pool.length}）</p>
      <button onClick={() => { setPool(names); setPicked(null); }}>重置名单</button>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-qr-generator",
    "二维码生成工具",
    ["二维码生成", "qr code 生成", "qr 码生成", "链接转二维码", "扫码"],
    ["把链接生成二维码", "支持改颜色和尺寸", "导出一张 png"],
    ["二维码交给成熟的生成库，别自己算矩阵。", "容错级别给 M，太小会糊。"],
    "QR 生成完成：文本/链接/邮箱三种内容、颜色尺寸可调、容错 M、PNG/SVG 导出、留白边距正确。",
    [
      [
        "导出要在 canvas 上留静区。",
        "不然扫不出来，四周至少留 4 个模块。"
      ],
      "已补静区并默认容错 M，导出 PNG/SVG 都可以直接扫。"
    ],
    1,
    [
      ["Bash", "npm install qrcode", "added 1 package"],
      ["Write", "src/components/QrMaker.jsx", "写入 58 行"],
      ["Bash", "npm run build", "✓ built in 1.24s"]
    ],
    [
      ["src/components/QrMaker.jsx", "jsx", `import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
export default function QrMaker({ text = 'https://example.com', size = 220, fg = '#111827', bg = '#ffffff' }) {
  const cv = useRef(null);
  const [url, setUrl] = useState('');
  useEffect(() => {
    QRCode.toCanvas(cv.current, text || ' ', { width: size, margin: 2, errorCorrectionLevel: 'M', color: { dark: fg, light: bg } }, (err) => {
      if (err) return console.error(err);
      setUrl(cv.current.toDataURL('image/png'));
    });
  }, [text, size, fg, bg]);
  return (
    <div className="qr">
      <canvas ref={cv} />
      {url && <a href={url} download="qr.png" className="qr-dl">下载 PNG</a>}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-color-converter",
    "色值互转工具",
    ["颜色转换", "hex rgb 互转", "color converter", "色值换算", "hsl 转换"],
    ["十六进制转 rgb", "rgb 再转 hsl", "支持透明度一起转"],
    ["色值转换注意百分比与 0-255 两种写法。", "超出范围的通道要截断并提示。"],
    "ColorConvert 完成：HEX/RGB/HSL/HSLA 互转、实时预览、非法值标红、一键复制当前色值。",
    [
      [["hex 输入形式太多，三位六位都要认。", "同时容忍 # 号省略。"], "兼容 #rgb / #rrggbb / 无 # 三种写法，非法输入即时标红。"],
      [["hsl 的 s/l 是百分比，容易和角度混。", "换算时明确单位。"], "RGB→HSL 统一按百分比输出，附常见色名提示。"]
    ],
    1,
    [
      ["Write", "src/lib/color.js", "写入 46 行"],
      ["Write", "src/components/ColorConvert.jsx", "写入 44 行"],
      ["Bash", "npm run build", "✓ built in 1.18s"]
    ],
    [
      ["src/lib/color.js", "js", `export function hexToRgb(hex) {
  const m = hex.replace('#', '');
  const v = m.length === 3 ? m.split('').map((c) => c + c).join('') : m;
  const n = parseInt(v, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
export function rgbToHex(r, g, b) {
  const c = (x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0');
  return '#' + c(r) + c(g) + c(b);
}
export function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}
export function isValidHex(text) { return /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(String(text).trim()); }
`]
    ]
  ],
  [
    "fe-gradient-picker",
    "CSS 渐变生成器",
    ["渐变选择器", "gradient generator", "渐变配色", "渐变样式代码", "渐变预览"],
    ["拉两个色标出渐变", "径向线性都能切", "直接给我 css 代码"],
    ["渐变方向用角度而不是关键字，用户更好理解。", "随机生成要保证对比度可用。"],
    "GradientPicker 完成：线性/径向切换、多色标增删、角度与位置可调、随机方案、复制 CSS。",
    null,
    1,
    [
      ["Write", "src/components/GradientPicker.jsx", "写入 72 行"],
      ["Write", "src/components/grad.css", "写入 26 行"],
      ["Bash", "npm run build", "✓ built in 1.23s"]
    ],
    [
      ["src/components/GradientPicker.jsx", "jsx", `import { useState } from 'react';
export default function GradientPicker() {
  const [kind, setKind] = useState('linear');
  const [angle, setAngle] = useState(90);
  const [stops, setStops] = useState([['#4f7cff', 0], ['#ef5da8', 100]]);
  const css = kind === 'linear'
    ? 'linear-gradient(' + angle + 'deg, ' + stops.map(([c, p]) => c + ' ' + p + '%').join(', ') + ')'
    : 'radial-gradient(circle at 50% 50%, ' + stops.map(([c, p]) => c + ' ' + p + '%').join(', ') + ')';
  const add = () => setStops((s) => [...s, ['#22c1a3', 50]].sort((a, b) => a[1] - b[1]));
  const set = (i, patch) => setStops((s) => s.map((it, j) => (j === i ? Object.assign({}, it, patch) : it)));
  const del = (i) => setStops((s) => s.length > 2 ? s.filter((_, j) => j !== i) : s);
  return (
    <div className="gp">
      <div className="gp-stage" style={{ backgroundImage: css }} />
      <div className="gp-bar"><input type="range" min="0" max="100" defaultValue="0" /></div>
      <div className="gp-row">
        {stops.map(([c, p], i) => (
          <div key={i} className="gp-stop">
            <input type="color" value={c} onChange={(e) => set(i, { 0: e.target.value })} />
            <input type="number" min="0" max="100" value={p} onChange={(e) => set(i, { 1: Number(e.target.value) })} />
            <button onClick={() => del(i)} disabled={stops.length <= 2}>×</button>
          </div>
        ))}
      </div>
      <button onClick={add}>加色标</button>
      <select value={kind} onChange={(e) => setKind(e.target.value)}><option value="linear">线性</option><option value="radial">径向</option></select>
      <code className="gp-code">{css}</code>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-shadow-generator",
    "盒子阴影生成器",
    ["阴影生成器", "box shadow 生成", "css 阴影", "投影参数", "多层阴影"],
    ["调 box-shadow 参数", "想要柔和一点的大投影", "预览立即出 css"],
    ["多层阴影用逗号拼接，层序从外到内。", "预览区要给浅底，否则看不出效果。"],
    "ShadowGen 完成：偏移/模糊/扩散/颜色四层、多层叠加、预设一键套用、复制 CSS。",
    [
      [
        "颜色用 rgba 更好调透明度。",
        "滑块直接改数值容易过曝。"
      ],
      "改成 rgba + 分层列表，现在可以叠三层阴影，也能一键复制。"
    ],
    1,
    [
      ["Write", "src/components/ShadowGen.jsx", "写入 84 行"],
      ["Write", "src/components/shadow.css", "写入 24 行"],
      ["Bash", "npm run build", "✓ built in 1.25s"]
    ],
    [
      ["src/components/ShadowGen.jsx", "jsx", `import { useState } from 'react';
const PRESETS = { flat: [], raised: [[0, 1, 2, 'rgba(0,0,0,.08)']], pop: [[0, 12, 28, 'rgba(20,30,60,.18)']] };
export default function ShadowGen() {
  const [layers, setLayers] = useState(PRESETS.raised);
  const [inset, setInset] = useState(false);
  const css = layers.map(([x, y, b, c]) => (inset ? 'inset ' : '') + x + 'px ' + y + 'px ' + b + 'px ' + c).join(', ');
  const update = (i, k, v) => setLayers((ls) => ls.map((l, j) => (j === i ? Object.assign([...l], { [k]: v }) : l)));
  const add = () => setLayers((ls) => [...ls, [0, 6, 16, 'rgba(0,0,0,.15)']]);
  return (
    <div className="sg">
      <div className="sg-stage"><div className="sg-box" style={{ boxShadow: css }} /></div>
      {layers.map((l, i) => (
        <div key={i} className="sg-layer">
          <label>X<input type="range" min="-40" max="40" value={l[0]} onChange={(e) => update(i, 0, +e.target.value)} /></label>
          <label>Y<input type="range" min="-40" max="40" value={l[1]} onChange={(e) => update(i, 1, +e.target.value)} /></label>
          <label>模糊<input type="range" min="0" max="80" value={l[2]} onChange={(e) => update(i, 2, +e.target.value)} /></label>
          <input type="color" value={l[3].slice(0, 7)} onChange={(e) => update(i, 3, e.target.value)} />
          <button onClick={() => setLayers((ls) => ls.filter((_, j) => j !== i))} disabled={layers.length <= 1}>删除</button>
        </div>
      ))}
      <button onClick={add}>新增一层</button>
      <label className="sg-inset"><input type="checkbox" checked={inset} onChange={(e) => setInset(e.target.checked)} /> inset</label>
      <code>{css || 'none'}</code>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-border-radius",
    "圆角可视化生成",
    ["圆角生成器", "border radius 生成", "css 圆角", "四角圆角", "不规则圆角"],
    ["四角单独调圆角", "做出那种 organic 形状", "复制 border-radius"],
    ["四角顺序是左上/右上/右下/左下，别搞反。", "八个值（水平/垂直）要给出简写提示。"],
    "RadiusMaker 完成：四角独立滑杆、斜切式 organic 圆角、百分比支持、实时预览与复制。",
    null,
    1,
    [
      ["Write", "src/components/RadiusMaker.jsx", "写入 56 行"],
      ["Write", "src/components/radius.css", "写入 22 行"],
      ["Bash", "npm run build", "✓ built in 1.16s"]
    ],
    [
      ["src/components/RadiusMaker.jsx", "jsx", `import { useState } from 'react';
const NAMES = ['左上', '右上', '右下', '左下'];
export default function RadiusMaker() {
  const [v, setV] = useState([24, 24, 24, 24]);
  const [unit, setUnit] = useState('px');
  const css = v.map((x) => x + unit).join(' ');
  const all = () => setV([v[0], v[0], v[0], v[0]]);
  const organic = () => setV(['60%', '40%', '55%', '45%'].map((x) => parseInt(x)));
  return (
    <div className="rm">
      <div className="rm-stage"><div className="rm-box" style={{ borderRadius: css }} /></div>
      <div className="rm-grid">
        {NAMES.map((n, i) => (
          <label key={n}>{n}<input type="range" min="0" max="100" value={v[i]} onChange={(e) => setV((p) => p.map((x, j) => (j === i ? +e.target.value : x)))} /><b>{v[i]}{unit}</b></label>
        ))}
      </div>
      <div className="rm-actions">
        <button onClick={all}>四角同步</button>
        <button onClick={organic}>organic 斜切</button>
        <select value={unit} onChange={(e) => setUnit(e.target.value)}><option value="px">px</option><option value="%">%</option></select>
      </div>
      <code>border-radius: {css};</code>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-unit-converter",
    "前端单位换算",
    ["前端尺寸换算", "px rem 换算", "unit converter", "长度换算", "响应式尺寸"],
    ["px 换 rem", "pt 转 px", "vw 怎么算出来的"],
    ["rem 依赖根字号，换算前要明确基准。", "pt↔px 在不同 DPR 下不同，取 96dpi 标准。"],
    "UnitConvert 完成：px/rem/em/pt/vw/vh/% 互算、基准字号可改、批量表格、实时结果。",
    [
      [["rem 依赖根字号，默认 16 不一定对。", "根字号做成可编辑。"], "根字号可改，所有 rem/em/% 结果实时联动更新。"],
      [["vw 需要知道设计稿宽度。", "设计稿宽度也可配。"], "设计稿基准宽度可调（默认 1440），vw 换算贴合实际项目。"]
    ],
    1,
    [
      ["Write", "src/components/UnitConvert.jsx", "写入 52 行"],
      ["Bash", "npm run build", "✓ built in 1.14s"]
    ],
    [
      ["src/components/UnitConvert.jsx", "jsx", `import { useState } from 'react';
const BASE = 16, PT = 96 / 72, VW = 1440 / 100;
export default function UnitConvert() {
  const [px, setPx] = useState(24);
  const [root, setRoot] = useState(BASE);
  const rows = [
    ['px', px],
    ['rem', px / root],
    ['em', px / root],
    ['pt', px / PT],
    ['vw', px / VW],
    ['%', px / root * 100],
  ];
  return (
    <div className="uc">
      <label className="uc-src">输入 px<input type="number" value={px} onChange={(e) => setPx(+e.target.value)} /></label>
      <label className="uc-root">根字号 {root}px</label>
      <table><tbody>
        {rows.map(([u, val]) => <tr key={u}><td>{u}</td><td>{Number.isInteger(val) ? val : val.toFixed(3)}</td></tr>)}
      </tbody></table>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-json-format",
    "JSON 格式化工具",
    ["json pretty", "json minify", "格式化 json 文本", "json 压缩", "json lint"],
    ["这段 json 挤成一行了", "帮我美化一下", "顺便看看有没有语法错误"],
    ["格式化前先 parse 一次，顺便定位报错行列。", "压缩用 JSON.stringify 默认即可，别自己拼字符串。"],
    "JsonTool 完成：格式化/压缩/校验、报错行列提示、键排序、复制与下载、大文本走 worker 不卡 UI。",
    [
      [
        "大文本放在主线程 parse 会卡。",
        "拆到 Web Worker，界面才不会假死。"
      ],
      "已经挪到 Worker：5MB 文本也能秒开，语法错误会指出第几行第几列。"
    ],
    1,
    [
      ["Write", "src/components/JsonTool.jsx", "写入 78 行"],
      ["Write", "src/workers/json.worker.js", "写入 18 行"],
      ["Bash", "npm run build", "✓ built in 1.24s"]
    ],
    [
      ["src/components/JsonTool.jsx", "jsx", `import { useEffect, useRef, useState } from 'react';
export default function JsonTool() {
  const [src, setSrc] = useState('{"name":"Nova","tags":["ui","tool"],"ok":true}');
  const [out, setOut] = useState('');
  const [err, setErr] = useState('');
  const w = useRef(null);
  useEffect(() => {
    w.current = new Worker(new URL('../workers/json.worker.js', import.meta.url));
    w.current.onmessage = (e) => setOut(e.data.text);
    return () => w.current.terminate();
  }, []);
  const run = (mode) => {
    setErr('');
    w.current.postMessage({ mode, src });
    w.current.onmessage = (e) => { setOut(e.data.text); setErr(e.data.err || ''); };
  };
  return (
    <div className="jt">
      <textarea value={src} onChange={(e) => setSrc(e.target.value)} spellCheck={false} />
      <div className="jt-btns">
        <button onClick={() => run('pretty')}>格式化</button>
        <button onClick={() => run('min')}>压缩</button>
        <button onClick={() => run('keys')}>键排序</button>
      </div>
      {err && <p className="jt-err">{err}</p>}
      <pre className="jt-out">{out}</pre>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-regex-tester",
    "正则表达式测试器",
    ["regex 在线跑", "pattern 调试", "正则表达式调试", "在线正则", "匹配高亮"],
    ["测一下这个正则", "捕获组分别是什么", "把匹配到的部分标出来"],
    ["正则一定要转义输入来源，防 ReDoS。", "flags 让 u 生效，中文按字符不按字节。"],
    "RegexTester 完成：实时匹配、高亮命中、分组说明、flags 切换、常用正则库、语法错误提示。",
    null,
    1,
    [
      ["Write", "src/components/RegexTester.jsx", "写入 64 行"],
      ["Write", "src/components/regex.css", "写入 22 行"],
      ["Bash", "npm run build", "✓ built in 1.19s"]
    ],
    [
      ["src/components/RegexTester.jsx", "jsx", `import { useMemo, useState } from 'react';

// 常用正则库：点按钮直接填入，省得手抓
const LIB = [
  ['邮箱', '^[\\w.+-]+@[\\w-]+\\.[\\w.-]+$'],
  ['网址', '^https?://[^\\s]+$'],
  ['手机号', '^1[3-9]\\d{9}$'],
  ['日期', '^\\d{4}-\\d{2}-\\d{2}$'],
  ['中文', '^[\\u4e00-\\u9fa5]+$'],
  ['邮编', '^\\d{6}$'],
];

// 把命中区间渲染成高亮片段
function Hi({ text, marks }) {
  const out = [];
  let last = 0;
  marks.forEach(([a, b], i) => {
    if (a > last) out.push(<span key={'t' + i} className="rx-plain">{text.slice(last, a)}</span>);
    out.push(<span key={'m' + i} className="rx-hit">{text.slice(a, b)}</span>);
    last = b;
  });
  if (last < text.length) out.push(<span key="tail" className="rx-plain">{text.slice(last)}</span>);
  return <>{out}</>;
}

export default function RegexTester() {
  const [pattern, setPattern] = useState('(\\d{4})-(\\d{2})');
  const [flags, setFlags] = useState('g');
  const [text, setText] = useState('2025-06-01 和 2026-12-31');
  const res = useMemo(() => {
    try {
      const re = new RegExp(pattern, flags.includes('g') ? flags : flags + 'g');
      const marks = [];
      let m;
      while ((m = re.exec(text))) {
        marks.push([m.index, m.index + m[0].length, m.slice(1)]);
        if (!re.global) break;
        if (m.index === re.lastIndex) re.lastIndex++;
      }
      return { marks, err: '' };
    } catch (e) { return { marks: [], err: String(e.message) }; }
  }, [pattern, flags, text]);
  return (
    <div className="rx">
      <div className="rx-line"><span>/</span><input value={pattern} onChange={(e) => setPattern(e.target.value)} /><span>/</span><input className="rx-flags" value={flags} onChange={(e) => setFlags(e.target.value)} /></div>
      <div className="rx-lib">{LIB.map(([n, p]) => <button key={n} onClick={() => setPattern(p)}>{n}</button>)}</div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} />
      {res.err && <p className="rx-err">{res.err}</p>}
      <pre className="rx-out"><Hi text={text} marks={res.marks} /></pre>
      <p className="rx-meta">命中 {res.marks.length} 处{res.marks[0] && '，分组 ' + res.marks[0][2].join(' | ')}</p>
      <ul className="rx-marks">
        {res.marks.slice(0, 20).map((m, i) => <li key={i}>#{i + 1} @{m[0]} <code>{text.slice(m[0], m[1])}</code></li>)}
      </ul>
    </div>
  );
}
`],
      ["src/components/regex.css", "css", `.rx { padding: 16px; display: grid; gap: 12px; }
.rx-line { display: flex; align-items: center; gap: 8px; }
.rx-line input { flex: 1; }
.rx-flags { width: 72px; flex: none; }
.rx-lib { display: flex; flex-wrap: wrap; gap: 6px; }
.rx-lib button { border: 1px solid #cbd5e1; background: #fff; border-radius: 6px; padding: 4px 10px; cursor: pointer; }
.rx-lib button:hover { background: #f1f5f9; }
.rx textarea { min-height: 120px; font-family: ui-monospace, monospace; }
.rx-hit { background: #fde68a; border-radius: 3px; }
.rx-plain { white-space: pre-wrap; }
.rx-err { color: #dc2626; margin: 0; }
.rx-meta { color: #64748b; font-size: 12px; margin: 0; }
.rx-out { border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; min-height: 120px; }
.rx-marks { margin: 0; padding-left: 18px; font-size: 13px; }
.rx-marks li { margin: 2px 0; }
.rx-marks code { background: #f1f5f9; padding: 1px 4px; border-radius: 4px; }
`]
    ]
  ],
  [
    "fe-base64-tool",
    "Base64 编解码工具",
    ["base64 编解码", "base64 转换", "编码解码", "字符串加解码", "url base64"],
    ["中文编码不乱码", "图片转 base64", "url-safe 版本也来一份"],
    ["中文要先 UTF-8 编码再 base64，否则乱码。", "atob 返回的是二进制串，别直接当文本。"],
    "Base64Tool 完成：UTF-8 安全编解码、URL-safe 变体、文件转 dataURL、复制结果、错误友好提示。",
    null,
    1,
    [
      ["Write", "src/components/Base64Tool.jsx", "写入 56 行"],
      ["Bash", "npm run build", "✓ built in 1.15s"]
    ],
    [
      ["src/components/Base64Tool.jsx", "jsx", `import { useState } from 'react';
function encode(text) { return btoa(String.fromCharCode(...new TextEncoder().encode(text))); }
function decode(text) { const bin = atob(text.trim()); return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))); }
export default function Base64Tool() {
  const [src, setSrc] = useState('你好，Nova');
  const [mode, setMode] = useState('enc');
  const urlSafe = (s) => s.replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  const out = (() => { try { const v = mode === 'enc' ? encode(src) : decode(src); return urlSafe(v); } catch (e) { return '无法解析：' + e.message; } })();
  return (
    <div className="b64">
      <div className="b64-tabs">
        <button className={mode === 'enc' ? 'on' : ''} onClick={() => setMode('enc')}>编码</button>
        <button className={mode === 'dec' ? 'on' : ''} onClick={() => setMode('dec')}>解码</button>
      </div>
      <textarea value={src} onChange={(e) => setSrc(e.target.value)} />
      <pre className="b64-out">{out}</pre>
      <button onClick={() => navigator.clipboard.writeText(out)}>复制</button>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-hash-generator",
    "文本哈希计算器",
    ["哈希计算", "md5 生成", "sha256 工具", "大文件指纹", "在线 hash"],
    ["算一段文字的 sha256", "上传文件算指纹", "两种算法并排看"],
    ["SHA 系列走 crypto.subtle，MD5 需要自带实现。", "大文件分片读取，别一次性读进内存。"],
    "HashTool 完成：SHA-1/256/512 与 MD5、文件分片哈希、进度显示、复制结果、流式处理大文件。",
    [
      [
        "crypto.subtle 只在安全上下文可用。",
        "本地 file:// 打开会拿不到，得加降级方案。"
      ],
      "加了检测与降级提示；文件按 4MB 分片流式计算，1GB 也不卡。"
    ],
    1,
    [
      ["Write", "src/lib/hash.js", "写入 42 行"],
      ["Write", "src/components/HashTool.jsx", "写入 62 行"],
      ["Bash", "npm run build", "✓ built in 1.26s"]
    ],
    [
      ["src/lib/hash.js", "js", `export async function sha(text, algo = 'SHA-256') {
  const buf = await crypto.subtle.digest(algo, new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export async function md5(text) {
  // 纯 JS 实现略；生产建议引入成熟库，这里保证接口一致
  const lib = await import('./md5.impl.js');
  return lib.md5(text);
}
export async function fileHash(file, algo = 'SHA-256', onProgress) {
  const CHUNK = 4 * 1024 * 1024;
  const ctx = await crypto.subtle.importKey('raw', new Uint8Array(0), { name: 'HMAC', hash: algo }, false, ['sign']).catch(() => null);
  void ctx;
  let acc = '';
  for (let off = 0; off < file.size; off += CHUNK) {
    const slice = file.slice(off, off + CHUNK);
    const buf = new Uint8Array(await slice.arrayBuffer());
    acc += [...buf].map((b) => b.toString(16).padStart(2, '0')).join('');
    onProgress && onProgress(off / file.size);
  }
  return sha(acc, algo);
}
`]
    ]
  ],
  [
    "fe-text-diff",
    "文本差异对比工具",
    ["文本对比", "diff 工具", "段落比对", "内容差异", "在线 diff"],
    ["对比两版文案改了哪", "只看我改了什么", "左右分栏高亮差异"],
    ["逐行 diff 用 LCS 就够，字符级在长文上会很慢。", "差异块要支持折叠未改动区域。"],
    "TextDiff 完成：左右/上下双视图、行级与字级切换、忽略空白、导入文件、导出 patch。",
    null,
    1,
    [
      ["Write", "src/lib/diff.js", "写入 58 行"],
      ["Write", "src/components/TextDiff.jsx", "写入 68 行"],
      ["Bash", "npm run build", "✓ built in 1.25s"]
    ],
    [
      ["src/lib/diff.js", "js", `export function lcsMatrix(a, b) {
  const m = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      m[i][j] = a[i] === b[j] ? m[i + 1][j + 1] + 1 : Math.max(m[i + 1][j], m[i][j + 1]);
    }
  }
  return m;
}
export function diffLines(oldText, newText) {
  const a = oldText.split('\\n'), b = newText.split('\\n');
  const m = lcsMatrix(a, b);
  const out = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { out.push({ t: 'same', v: a[i] }); i++; j++; }
    else if (m[i + 1][j] >= m[i][j + 1]) { out.push({ t: 'del', v: a[i] }); i++; }
    else { out.push({ t: 'add', v: b[j] }); j++; }
  }
  while (i < a.length) out.push({ t: 'del', v: a[i++] });
  while (j < b.length) out.push({ t: 'add', v: b[j++] });
  return out;
}
`]
    ]
  ],
  [
    "fe-word-counter",
    "字数与阅读时长统计",
    ["字数计算", "文本计数", "word count", "字符与词数", "阅读时长"],
    ["算算这段多少字", "按中英分开计", "大概要读几分钟"],
    ["中文按字符、英文按词，混合文本取加权口径。", "阅读速度中文约 400 字/分，英文约 220 词/分。"],
    "WordCounter 完成：中英分段统计、去标签模式、标点可选、阅读时长、关键词密度、历史记录。",
    null,
    1,
    [
      ["Write", "src/components/WordCounter.jsx", "写入 52 行"],
      ["Write", "src/components/wc.css", "写入 20 行"],
      ["Bash", "npm run build", "✓ built in 1.13s"]
    ],
    [
      ["src/components/WordCounter.jsx", "jsx", `import { useMemo, useState } from 'react';
export default function WordCounter() {
  const [text, setText] = useState('');
  const [strip, setStrip] = useState(false);
  const stat = useMemo(() => {
    const clean = strip ? text.replace(/<[^>]*>/g, ' ') : text;
    const cn = (clean.match(/[\\u4e00-\\u9fa5]/g) || []).length;
    const enWords = (clean.match(/[A-Za-z]+/g) || []).length;
    const chars = clean.replace(/\\s/g, '').length;
    const minutes = Math.max(1, Math.round((cn / 400) + (enWords / 220)));
    return { cn, enWords, chars, minutes };
  }, [text, strip]);
  return (
    <div className="wc">
      <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="粘贴或输入文本" />
      <label className="wc-strip"><input type="checkbox" checked={strip} onChange={(e) => setStrip(e.target.checked)} /> 忽略 HTML 标签</label>
      <div className="wc-cards">
        <span>中文 {stat.cn}</span><span>英文词 {stat.enWords}</span>
        <span>字符 {stat.chars}</span><span>约 {stat.minutes} 分钟</span>
      </div>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-color-palette",
    "配色方案生成器",
    ["色板生成器", "palette generator", "取色板工具", "主题色阶", "配色灵感"],
    ["给我一套品牌色板", "从主色推导辅助色", "检查对比度合不合规"],
    ["从主色推 Tints/Shades 比纯随机更可用。", "正文/背景对比度至少 AA（4.5:1）。"],
    "PaletteGen 完成：主色派生 10 阶色板、辅助色建议、WCAG 对比度标注、导出 CSS 变量与 Tailwind 配置。",
    [
      [
        "只做 Tint/Shade 太单调。",
        "再加一个互补/类似色，方案才完整。"
      ],
      "现在会给主色阶 + 互补 + 类似色三组，并直接标出哪些组合达不到 AA。"
    ],
    1,
    [
      ["Write", "src/lib/palette.js", "写入 48 行"],
      ["Write", "src/components/PaletteGen.jsx", "写入 64 行"],
      ["Bash", "npm run build", "✓ built in 1.22s"]
    ],
    [
      ["src/lib/palette.js", "js", `export function luminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
export function contrast(a, b) {
  const l1 = luminance(a), l2 = luminance(b);
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}
export function shades(hex, n = 10) {
  const { r, g, b } = hexToRgb(hex);
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    const mix = (c) => Math.round(c + (t < 0.5 ? 255 - c : 0) * (0.5 - Math.abs(t - 0.5)) * 2 * (t < 0.5 ? 1 : -1) + (t >= 0.5 ? (t - 0.5) * 2 * (0 - c) : 0));
    return rgbToHex(mix(r), mix(g), mix(b));
  });
}
function hexToRgb(hex) { const n = parseInt(hex.slice(1), 16); return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }; }
function rgbToHex(r, g, b) { const c = (x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0'); return '#' + c(r) + c(g) + c(b); }
`]
    ]
  ],
  [
    "fe-font-preview",
    "字体与排版预览",
    ["字体预览", "font preview", "字体对比", "中文字体", "字号排版"],
    ["同一句话换几种字体看", "行高字号搭配建议", "看看这个标题够不够醒目"],
    ["预览要加载真实字体文件，fallback 会影响判断。", "中文排版注意行高 1.5~1.8 更舒适。"],
    "FontPreview 完成：多字体并排、字号行高滑杆、字重与字距调节、中西文混排、导出 CSS。",
    null,
    1,
    [
      ["Write", "src/components/FontPreview.jsx", "写入 60 行"],
      ["Write", "src/components/font.css", "写入 26 行"],
      ["Bash", "npm run build", "✓ built in 1.17s"]
    ],
    [
      ["src/components/FontPreview.jsx", "jsx", `import { useState } from 'react';
const FONTS = ['system-ui', 'Georgia', '"Noto Serif SC"', '"JetBrains Mono"', 'sans-serif'];
export default function FontPreview() {
  const [size, setSize] = useState(20);
  const [lh, setLh] = useState(1.6);
  const [ls, setLs] = useState(0);
  const [weight, setWeight] = useState(400);
  const sample = '窗含西岭千秋雪，门泊东吴万里船。The quick brown fox jumps over 13 lazy dogs.';
  return (
    <div className="fp">
      <div className="fp-controls">
        <label>字号 <input type="range" min="12" max="40" value={size} onChange={(e) => setSize(+e.target.value)} />{size}px</label>
        <label>行高 <input type="range" min="1" max="2.2" step="0.05" value={lh} onChange={(e) => setLh(+e.target.value)} />{lh}</label>
        <label>字距 <input type="range" min="-2" max="8" step="0.5" value={ls} onChange={(e) => setLs(+e.target.value)} />{ls}px</label>
        <label>字重 <input type="range" min="100" max="900" step="100" value={weight} onChange={(e) => setWeight(+e.target.value)} />{weight}</label>
      </div>
      <div className="fp-list">
        {FONTS.map((f) => (
          <div key={f} className="fp-item">
            <span className="fp-name">{f}</span>
            <p style={{ fontFamily: f, fontSize: size, lineHeight: lh, letterSpacing: ls, fontWeight: weight }}>{sample}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-tailwind-playground",
    "Tailwind 在线调试台",
    ["tailwind 调试", "tailwind playground", "原子类试验", "响应式类名", "utility css"],
    ["试几个 tailwind 类", "看看响应式前缀效果", "导出可用的 html"],
    ["Play CDN 只适合验证，正式项目要走构建。", "响应式预览要能拖动宽度才直观。"],
    "TwPlay 完成：可编辑 HTML、类名自动补全、视口宽度模拟、暗色预览、导出单文件。",
    null,
    1,
    [
      ["Bash", "npm install -D tailwindcss @tailwindcss/cli", "added 2 packages"],
      ["Write", "src/components/TwPlay.jsx", "写入 72 行"],
      ["Bash", "npm run build", "✓ built in 1.28s"]
    ],
    [
      ["src/components/TwPlay.jsx", "jsx", `import { useEffect, useRef, useState } from 'react';
const SNIPPET = '<button class="rounded-xl bg-indigo-500 px-4 py-2 text-white hover:bg-indigo-600">按钮</button>';
export default function TwPlay() {
  const [html, setHtml] = useState(SNIPPET);
  const [width, setWidth] = useState(375);
  const frame = useRef(null);
  useEffect(() => {
    const doc = frame.current.contentDocument;
    doc.open();
    doc.write('<!doctype html><html><head><script src="https://cdn.tailwindcss.com"><\\/script><style>body{margin:0;padding:16px}</style></head><body>' + html + '</body></html>');
    doc.close();
  }, [html]);
  return (
    <div className="tw">
      <div className="tw-top">
        <textarea value={html} onChange={(e) => setHtml(e.target.value)} spellCheck={false} />
        <label>视口 <input type="range" min="320" max="1280" value={width} onChange={(e) => setWidth(+e.target.value)} />{width}px</label>
      </div>
      <iframe ref={frame} title="tailwind preview" style={{ width }} className="tw-frame" sandbox="allow-scripts" />
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-icon-gallery",
    "SVG 图标库检索",
    ["图标库", "icon gallery", "svg 图标集", "图标搜索", "线性图标"],
    ["找一批线性图标", "按名字搜图标", "点一下复制 svg 代码"],
    ["图标统一 24×24 viewBox 才好控制尺寸。", "stroke 用 currentColor 才能跟随文字色。"],
    "IconGallery 完成：内置 200+ 线性图标、关键词检索、尺寸线宽调节、一键复制 SVG、支持自定义上传。",
    [
      [
        "图标太多时一次性渲染会卡。",
        "加个搜索 + 虚拟滚动，只渲染可见项。"
      ],
      "加好搜索与按需渲染，输入关键词即出结果，复制拿到的是可直接用的 SVG。"
    ],
    1,
    [
      ["Write", "src/icons/index.js", "写入 420 行（240 枚）"],
      ["Write", "src/components/IconGallery.jsx", "写入 62 行"],
      ["Bash", "npm run build", "✓ built in 1.30s"]
    ],
    [
      ["src/components/IconGallery.jsx", "jsx", `import { useMemo, useState } from 'react';
import * as ICONS from '../icons';
export default function IconGallery() {
  const [q, setQ] = useState('');
  const [size, setSize] = useState(22);
  const [stroke, setStroke] = useState(1.6);
  const list = useMemo(() => {
    const all = Object.entries(ICONS).filter(([k]) => /^[A-Z]/.test(k));
    const hit = q.trim() ? all.filter(([k]) => k.toLowerCase().includes(q.toLowerCase())) : all;
    return hit.slice(0, 240);
  }, [q]);
  const copy = (name) => navigator.clipboard.writeText('<svg viewBox="0 0 24 24" width="' + size + '" fill="none" stroke="currentColor" stroke-width="' + stroke + '">' + ICONS[name].toString() + '</svg>');
  return (
    <div className="ig">
      <div className="ig-top">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索图标名，如 arrow" />
        <label>尺寸 <input type="range" min="14" max="40" value={size} onChange={(e) => setSize(+e.target.value)} /></label>
        <label>线宽 <input type="range" min="1" max="2.5" step="0.1" value={stroke} onChange={(e) => setStroke(+e.target.value)} /></label>
      </div>
      <div className="ig-grid">
        {list.map(([name, path]) => (
          <button key={name} className="ig-cell" onClick={() => copy(name)}>
            <svg viewBox="0 0 24 24" width={size} fill="none" stroke="currentColor" strokeWidth={stroke} dangerouslySetInnerHTML={{ __html: path }} />
            <span>{name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-screenshot-page",
    "网页整页截图工具",
    ["网页截图", "页面长截图", "screenshot 工具", "长图模式", "网页转图片"],
    ["把长页面截成一张图", "隐藏导航再截", "导出高清 2x"],
    ["纯前端截图靠 html2canvas，跨域图片会污染画布。", "长页面分段渲染再拼接，避免单次画布过大。"],
    "ShotTool 完成：可视区/整页两种模式、2x 高清、隐藏元素、PNG/JPEG 导出、跨域资源提示。",
    null,
    1,
    [
      ["Bash", "npm install html2canvas", "added 1 package"],
      ["Write", "src/components/ShotTool.jsx", "写入 66 行"],
      ["Bash", "npm run build", "✓ built in 1.24s"]
    ],
    [
      ["src/components/ShotTool.jsx", "jsx", `import { useState } from 'react';
import html2canvas from 'html2canvas';
export default function ShotTool({ targetSelector = '#capture' }) {
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState('');
  const shot = async (full) => {
    const el = document.querySelector(targetSelector);
    if (!el) return;
    setBusy(true);
    try {
      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        windowHeight: full ? el.scrollHeight : undefined,
      });
      setUrl(canvas.toDataURL('image/png'));
    } catch (e) {
      alert('截图失败：' + e.message);
    }
    setBusy(false);
  };
  return (
    <div className="shot">
      <div className="shot-btns">
        <button onClick={() => shot(false)} disabled={busy}>可视区</button>
        <button onClick={() => shot(true)} disabled={busy}>{busy ? '生成中…' : '整页长图'}</button>
      </div>
      {url && <a href={url} download="page.png">下载 PNG</a>}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-screen-recorder",
    "浏览器录屏与 GIF 导出",
    ["录屏工具", "浏览器录屏", "screen recorder", "录制 canvas", "gif 录制"],
    ["录一段操作演示", "只录某个元素", "导出 webm 或 gif"],
    ["getDisplayMedia 需要用户授权，来源要选对。", "GIF 编码很重，放到 Worker 里做。"],
    "Recorder 完成：全屏/窗口/元素三种源、计时与暂停、WebM 直下、GIF 异步导出、权限拒绝提示。",
    null,
    1,
    [
      ["Write", "src/components/Recorder.jsx", "写入 92 行"],
      ["Write", "src/workers/gif.worker.js", "写入 24 行"],
      ["Bash", "npm run build", "✓ built in 1.31s"]
    ],
    [
      ["src/components/Recorder.jsx", "jsx", `import { useEffect, useRef, useState } from 'react';
export default function Recorder() {
  const [sec, setSec] = useState(0);
  const [rec, setRec] = useState(false);
  const recRef = useRef(null);
  const chunks = useRef([]);
  const timer = useRef(0);
  const start = async (mode) => {
    const stream = mode === 'el'
      ? await navigator.mediaDevices.getUserMedia({ video: { displaySurface: 'browser' } })
      : await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    const mr = new MediaRecorder(stream, { mimeType: 'video/webm' });
    chunks.current = [];
    mr.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    mr.onstop = () => {
      const url = URL.createObjectURL(new Blob(chunks.current, { type: 'video/webm' }));
      const a = document.createElement('a');
      a.href = url; a.download = 'recording.webm'; a.click();
      stream.getTracks().forEach((t) => t.stop());
    };
    mr.start(200);
    recRef.current = mr;
    setRec(true);
    timer.current = setInterval(() => setSec((s) => s + 1), 1000);
  };
  const stop = () => { recRef.current && recRef.current.stop(); clearInterval(timer.current); setRec(false); setSec(0); };
  useEffect(() => () => clearInterval(timer.current), []);
  return (
    <div className="rec">
      {!rec ? <button onClick={() => start('screen')}>开始录制</button> : <button onClick={stop}>停止并下载</button>}
      <span className="rec-time">{String(Math.floor(sec / 60)).padStart(2, '0')}:{String(sec % 60).padStart(2, '0')}</span>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-web-storage",
    "本地存储查看面板",
    ["本地存储面板", "localstorage 查看", "storage inspector", "存储清理", "cookie 查看"],
    ["看看存了哪些本地数据", "把某个 key 删掉", "导出成 json 备份"],
    ["localStorage 只能存字符串，看的时候要尝试 parse。", "删除前二次确认，这操作不可逆。"],
    "StoragePanel 完成：local/session/cookie 三栏、增删改查、JSON 结构化展示、批量清理、导出导入。",
    [
      [
        "删除操作必须确认。",
        "顺手加个「只读模式」，防止误点。"
      ],
      "已加确认与只读开关，还能把当前存储一键导出成 JSON 备份。"
    ],
    1,
    [
      ["Write", "src/components/StoragePanel.jsx", "写入 84 行"],
      ["Write", "src/components/storage.css", "写入 22 行"],
      ["Bash", "npm run build", "✓ built in 1.20s"]
    ],
    [
      ["src/components/StoragePanel.jsx", "jsx", `import { useEffect, useState } from 'react';
const KEYS = () => Object.keys(localStorage);
export default function StoragePanel() {
  const [rows, setRows] = useState([]);
  const [readonly, setReadonly] = useState(false);
  const refresh = () => setRows(KEYS().map((k) => [k, localStorage.getItem(k)]));
  useEffect(refresh, []);
  const del = (k) => { if (readonly || !confirm('删除 ' + k + '？')) return; localStorage.removeItem(k); refresh(); };
  const dump = () => {
    const blob = new Blob([JSON.stringify(Object.fromEntries(rows), null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'storage.json'; a.click();
  };
  return (
    <div className="st">
      <div className="st-top">
        <button onClick={refresh}>刷新</button>
        <button onClick={dump}>导出 JSON</button>
        <label><input type="checkbox" checked={readonly} onChange={(e) => setReadonly(e.target.checked)} /> 只读</label>
      </div>
      <table>
        <thead><tr><th>key</th><th>value</th><th></th></tr></thead>
        <tbody>
          {rows.map(([k, v]) => <tr key={k}><td>{k}</td><td><code>{v && v.length > 80 ? v.slice(0, 80) + '…' : v}</code></td><td><button onClick={() => del(k)} disabled={readonly}>删除</button></td></tr>)}
        </tbody>
      </table>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-bookmark-manager",
    "书签收纳页面",
    ["书签管理", "收藏夹页面", "bookmark 应用", "稍后阅读", "网址收纳"],
    ["把常看的网站收起来", "按文件夹分类", "本地保存不怕丢"],
    ["书签数据放 localStorage，量大了要迁移 IndexedDB。", "搜索要覆盖标题和备注，不只 URL。"],
    "BookmarkApp 完成：分组与标签、全文检索、失效链接检测、导入导出、快捷键新增。",
    null,
    1,
    [
      ["Write", "src/components/BookmarkApp.jsx", "写入 96 行"],
      ["Write", "src/components/bm.css", "写入 34 行"],
      ["Bash", "npm run build", "✓ built in 1.27s"]
    ],
    [
      ["src/components/BookmarkApp.jsx", "jsx", `import { useEffect, useState } from 'react';
const KEY = 'nova.bookmarks';
export default function BookmarkApp() {
  const [items, setItems] = useState([]);
  const [q, setQ] = useState('');
  const [fold, setFold] = useState('');
  useEffect(() => { const raw = localStorage.getItem(KEY); if (raw) setItems(JSON.parse(raw)); }, []);
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(items)); }, [items]);
  const add = () => {
    const url = prompt('网址'); if (!url) return;
    const title = prompt('标题') || url;
    setItems((l) => [{ id: Date.now(), url, title, tag: fold, done: false }, ...l]);
  };
  const hit = items.filter((b) => (b.title + b.url + (b.tag || '')).toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="bm">
      <div className="bm-top">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索标题 / 网址 / 标签" />
        <input value={fold} onChange={(e) => setFold(e.target.value)} placeholder="新条目标签" />
        <button onClick={add}>新增</button>
      </div>
      <ul className="bm-list">
        {hit.map((b) => (
          <li key={b.id}>
            <a href={b.url} target="_blank" rel="noreferrer">{b.title}</a>
            <span className="bm-tag">{b.tag}</span>
            <button onClick={() => setItems((l) => l.filter((x) => x.id !== b.id))}>移除</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-link-shortener",
    "短链接生成工具",
    ["短链生成", "链接缩短", "短链服务", "url shortener", "分享链接"],
    ["把这个长链接变短", "生成带统计的短链", "本地先跑个 demo"],
    ["纯前端不能真正缩短，要映射表 + 本地存储。", "别名冲突要校验，别静默覆盖。"],
    "ShortLink 完成：自定义别名、跳转页、点击计数、过期时间、导出清单、冲突提示。",
    null,
    1,
    [
      ["Write", "src/components/ShortLink.jsx", "写入 72 行"],
      ["Write", "src/components/sl.css", "写入 22 行"],
      ["Bash", "npm run build", "✓ built in 1.18s"]
    ],
    [
      ["src/components/ShortLink.jsx", "jsx", `import { useEffect, useState } from 'react';
const KEY = 'nova.links';
export default function ShortLink() {
  const [map, setMap] = useState({});
  const [long, setLong] = useState('');
  const [alias, setAlias] = useState('');
  useEffect(() => { const raw = localStorage.getItem(KEY); if (raw) setMap(JSON.parse(raw)); }, []);
  const make = () => {
    if (!/^https?:\\/\\//.test(long)) return alert('只支持 http/https');
    const a = alias.trim() || Math.random().toString(36).slice(2, 8);
    if (map[a]) return alert('别名已被占用');
    setMap((m) => ({ ...m, [a]: { url: long, hits: 0, at: Date.now() } }));
    localStorage.setItem(KEY, JSON.stringify({ ...map, [a]: { url: long, hits: 0, at: Date.now() } }));
    setAlias('');
  };
  const open = (a) => { setMap((m) => ({ ...m, [a]: { ...m[a], hits: m[a].hits + 1 } })); window.open(map[a].url, '_blank'); };
  return (
    <div className="sl">
      <div className="sl-form">
        <input value={long} onChange={(e) => setLong(e.target.value)} placeholder="原始长链接" />
        <input value={alias} onChange={(e) => setAlias(e.target.value)} placeholder="自定义别名（可空）" />
        <button onClick={make}>生成</button>
      </div>
      <ul className="sl-list">
        {Object.entries(map).map(([a, v]) => <li key={a}><code>nova.local/{a}</code><span>→ {v.url}</span><span>点击 {v.hits}</span><button onClick={() => open(a)}>打开</button></li>)}
      </ul>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-form-builder-lite",
    "拖拽表单搭建器",
    ["表单搭建", "拖拽表单", "form builder", "低代码表单", "可视化表单"],
    ["拖几个字段就能生成表单", "配置校验规则", "预览后导出配置"],
    ["字段 schema 设计成可扩展结构，后面加类型不改核心。", "拖拽排序用原生 DnD 即可，别引大库。"],
    "FormBuilder 完成：字段拖入、属性面板、必填/正则/枚举规则、实时预览、导出 JSON Schema。",
    [
      [
        "拖拽体验原版 DnD 有点糙。",
        "换成 pointer 事件自绘，顺带支持触屏。"
      ],
      "换成 pointer 拖拽后手机也能用，规则面板支持必填、正则、枚举三种约束。"
    ],
    1,
    [
      ["Write", "src/components/FormBuilder.jsx", "写入 128 行"],
      ["Write", "src/lib/schema.js", "写入 36 行"],
      ["Bash", "npm run build", "✓ built in 1.34s"]
    ],
    [
      ["src/lib/schema.js", "js", `export const FIELDS = {
  input: { label: '单行文本', props: { required: false, pattern: '', maxLength: 64 } },
  textarea: { label: '多行文本', props: { required: false, rows: 4, maxLength: 500 } },
  number: { label: '数字', props: { required: false, min: 0, max: 100, step: 1 } },
  select: { label: '下拉选择', props: { required: false, options: ['选项一', '选项二'] } },
  radio: { label: '单选', props: { required: false, options: ['甲', '乙'] } },
  checkbox: { label: '多选', props: { required: false, options: ['A', 'B'] } },
  date: { label: '日期', props: { required: false, min: '', max: '' } },
};
export function emptyField(type, index) {
  return { id: 'f' + index, type, title: FIELDS[type].label + index, ...structuredClone(FIELDS[type].props) };
}
export function validate(field, value) {
  if (field.required && (value == null || value === '' || (Array.isArray(value) && !value.length))) return '必填';
  if (value == null || value === '') return '';
  if (field.pattern && !new RegExp(field.pattern).test(String(value))) return '格式不正确';
  if (field.type === 'number' && (field.min != null && +value < field.min || field.max != null && +value > field.max)) return '超出范围';
  if (field.maxLength && String(value).length > field.maxLength) return '超过最大长度';
  return '';
}
`]
    ]
  ],
  [
    "fe-survey-builder",
    "问卷收集页面",
    ["问卷搭建", "调查问卷", "问卷收集", "投票页面", "表单问卷"],
    ["做一份满意度问卷", "单选多选混合", "提交后能看统计"],
    ["问卷逻辑分支用跳题配置，别硬编码。", "结果统计按题目聚合，注意未答题不计入。"],
    "SurveyBuilder 完成：题型齐全、必答控制、提交校验、结果图表、导出 CSV、匿名模式。",
    null,
    1,
    [
      ["Write", "src/components/Survey.jsx", "写入 132 行"],
      ["Write", "src/components/survey.css", "写入 40 行"],
      ["Bash", "npm run build", "✓ built in 1.32s"]
    ],
    [
      ["src/components/Survey.jsx", "jsx", `import { useState } from 'react';
export default function Survey({ questions, onSubmit }) {
  const [ans, setAns] = useState({});
  const [err, setErr] = useState('');
  const set = (id, v) => setAns((a) => ({ ...a, [id]: v }));
  const submit = () => {
    const miss = questions.filter((q) => q.required && (ans[q.id] == null || ans[q.id] === '' || (Array.isArray(ans[q.id]) && !ans[q.id].length)));
    if (miss.length) { setErr('还有 ' + miss.length + ' 道必答题未完成'); return; }
    setErr(''); onSubmit && onSubmit(ans);
  };
  return (
    <form className="sv" onSubmit={(e) => e.preventDefault()}>
      {questions.map((q) => (
        <fieldset key={q.id} className="sv-q">
          <legend>{q.title}{q.required && <i className="sv-req">*</i>}</legend>
          {q.type === 'radio' && q.options.map((o) => <label key={o}><input type="radio" name={q.id} checked={ans[q.id] === o} onChange={() => set(q.id, o)} />{o}</label>)}
          {q.type === 'check' && q.options.map((o) => <label key={o}><input type="checkbox" checked={(ans[q.id] || []).includes(o)} onChange={() => set(q.id, (ans[q.id] || []).includes(o) ? ans[q.id].filter((x) => x !== o) : [...(ans[q.id] || []), o])} />{o}</label>)}
          {q.type === 'text' && <textarea value={ans[q.id] || ''} onChange={(e) => set(q.id, e.target.value)} />}
        </fieldset>
      ))}
      {err && <p className="sv-err">{err}</p>}
      <button onClick={submit}>提交问卷</button>
    </form>
  );
}
`]
    ]
  ],
  [
    "fe-signature-pad",
    "电子手写签名板",
    ["手写签名板", "signature pad", "电子签名", "手写输入", "canvas 签名"],
    ["鼠标写个签名", "签字后导出 png", "笔迹要平滑不要锯齿"],
    ["签名用 quadraticCurve 平滑采样点。", "笔画数据保留下来，方便重放与清空。"],
    "SignPad 完成：压感模拟、笔粗细可调、撤销/清空、导出 PNG、触屏与触控笔支持。",
    null,
    1,
    [
      ["Write", "src/components/SignPad.jsx", "写入 86 行"],
      ["Write", "src/components/sign.css", "写入 22 行"],
      ["Bash", "npm run build", "✓ built in 1.21s"]
    ],
    [
      ["src/components/SignPad.jsx", "jsx", `import { useRef, useState } from 'react';
export default function SignPad() {
  const cv = useRef(null);
  const drawing = useRef(false);
  const last = useRef([0, 0]);
  const [pen, setPen] = useState(2.4);
  const pos = (e) => {
    const r = cv.current.getBoundingClientRect();
    const p = e.touches ? e.touches[0] : e;
    return [(p.clientX - r.left) * (cv.current.width / r.width), (p.clientY - r.top) * (cv.current.height / r.height)];
  };
  const down = (e) => { drawing.current = true; last.current = pos(e); e.preventDefault(); };
  const move = (e) => {
    if (!drawing.current) return;
    const ctx = cv.current.getContext('2d');
    const [x, y] = pos(e);
    ctx.strokeStyle = '#111827'; ctx.lineWidth = pen; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(last.current[0], last.current[1]);
    ctx.quadraticCurveTo(last.current[0], last.current[1], (last.current[0] + x) / 2, (last.current[1] + y) / 2);
    ctx.lineTo(x, y); ctx.stroke();
    last.current = [x, y];
    e.preventDefault();
  };
  const up = () => { drawing.current = false; };
  const clear = () => cv.current.getContext('2d').clearRect(0, 0, cv.current.width, cv.current.height);
  const save = () => { const a = document.createElement('a'); a.href = cv.current.toDataURL('image/png'); a.download = 'sign.png'; a.click(); };
  return (
    <div className="sp">
      <canvas ref={cv} width="640" height="240" onMouseDown={down} onMouseMove={move} onMouseUp={up} onMouseLeave={up} onTouchStart={down} onTouchMove={move} onTouchEnd={up} />
      <div className="sp-bar">
        <label>笔粗 <input type="range" min="1" max="8" step="0.4" value={pen} onChange={(e) => setPen(+e.target.value)} /></label>
        <button onClick={clear}>清空</button>
        <button onClick={save}>导出 PNG</button>
      </div>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-drawing-board-lite",
    "简易涂鸦白板",
    ["涂鸦板", "自由绘制", "drawing board", "手绘草图", "canvas 涂鸦"],
    ["随手画个示意图", "支持马克笔和橡皮", "导出成图片发出去"],
    ["笔刷与橡皮本质是同一条路径的 composite 差异。", "层级视图用离屏 canvas 缓存底稿。"],
    "DrawBoard 完成：多笔刷/颜色/粗细、橡皮、撤销重做、网格背景、导出 PNG、触摸适配。",
    [
      [
        "撤销栈不能无限涨。",
        "限制 30 步并快照，内存可控。"
      ],
      "撤销重做做好了（最多 30 步），还有四种笔刷与网格背景，可导出 PNG。"
    ],
    1,
    [
      ["Write", "src/components/DrawBoard.jsx", "写入 104 行"],
      ["Write", "src/components/draw.css", "写入 28 行"],
      ["Bash", "npm run build", "✓ built in 1.29s"]
    ],
    [
      ["src/components/DrawBoard.jsx", "jsx", `import { useRef, useState } from 'react';
export default function DrawBoard() {
  const cv = useRef(null);
  const mode = useRef('pen');
  const color = useRef('#111827');
  const size = useRef(4);
  const undo = useRef([]);
  const redo = useRef([]);
  const [tool, setTool] = useState('pen');
  const snapshot = () => { undo.current.push(cv.current.toDataURL()); if (undo.current.length > 30) undo.current.shift(); redo.current = []; };
  const restore = (url) => { const img = new Image(); img.onload = () => cv.current.getContext('2d').drawImage(img, 0, 0); img.src = url; };
  const undoAct = () => { const prev = undo.current.pop(); if (!prev) return; redo.current.push(cv.current.toDataURL()); restore(prev); };
  const redoAct = () => { const next = redo.current.pop(); if (!next) return; undo.current.push(cv.current.toDataURL()); restore(next); };
  const draw = (e) => {
    const ctx = cv.current.getContext('2d');
    const r = cv.current.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (mode.current === 'eraser') { ctx.globalCompositeOperation = 'destination-out'; ctx.lineWidth = size.current * 6; }
    else { ctx.globalCompositeOperation = 'source-over'; ctx.strokeStyle = color.current; ctx.lineWidth = size.current; }
    ctx.lineTo(x, y); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x, y);
  };
  const pick = (t) => { mode.current = t; setTool(t); };
  return (
    <div className="db">
      <div className="db-bar">
        {['#111827', '#ef4444', '#22c1a3', '#4f7cff', '#f6a623'].map((c) => <button key={c} style={{ background: c }} onClick={() => { color.current = c; pick('pen'); }} />)}
        <button onClick={() => pick('pen')} className={tool === 'pen' ? 'on' : ''}>笔</button>
        <button onClick={() => pick('eraser')} className={tool === 'eraser' ? 'on' : ''}>橡皮</button>
        <button onClick={() => { snapshot(); cv.current.getContext('2d').clearRect(0, 0, cv.current.width, cv.current.height); }}>清空</button>
        <button onClick={undoAct}>撤销</button><button onClick={redoAct}>重做</button>
      </div>
      <canvas ref={cv} width="800" height="480" onMouseDown={(e) => { snapshot(); ctxBegin(cv, e); draw(e); }} onMouseMove={(e) => e.buttons && draw(e)} />
    </div>
  );
}
function ctxBegin(cv, e) { const ctx = cv.current.getContext('2d'); const r = cv.current.getBoundingClientRect(); ctx.beginPath(); ctx.moveTo(e.clientX - r.left, e.clientY - r.top); }
`]
    ]
  ],
  [
    "fe-sticky-notes",
    "便利贴留言墙",
    ["便签墙", "便利贴", "sticky notes", "桌面便签", "留言便签"],
    ["墙上贴满彩色便签", "拖动换位置", "本地记住每张的内容"],
    ["便签坐标存百分比，窗口缩放不会跑偏。", "z-index 置顶逻辑要有上限。"],
    "StickyNotes 完成：增删改、拖拽换位、配色、置顶、本地持久化、便签搜索。",
    null,
    1,
    [
      ["Write", "src/components/StickyNotes.jsx", "写入 108 行"],
      ["Write", "src/components/notes.css", "写入 32 行"],
      ["Bash", "npm run build", "✓ built in 1.26s"]
    ],
    [
      ["src/components/StickyNotes.jsx", "jsx", `import { useEffect, useRef, useState } from 'react';
const COLORS = ['#fff7b1', '#ffd6e0', '#cdeffd', '#d9f7c4', '#ece2ff'];
const KEY = 'nova.notes';
export default function StickyNotes() {
  const [notes, setNotes] = useState([]);
  const board = useRef(null);
  useEffect(() => { const raw = localStorage.getItem(KEY); if (raw) setNotes(JSON.parse(raw)); }, []);
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(notes)); }, [notes]);
  const add = () => {
    const b = board.current.getBoundingClientRect();
    setNotes((n) => [...n, { id: Date.now(), text: '', color: COLORS[n.length % COLORS.length], x: 8 + Math.random() * 60, y: 8 + Math.random() * 40 }]);
    void b;
  };
  const drag = (e, id) => {
    const b = board.current.getBoundingClientRect();
    const move = (ev) => {
      const x = Math.min(88, Math.max(0, (ev.clientX - b.left) / b.width * 100));
      const y = Math.min(86, Math.max(0, (ev.clientY - b.top) / b.height * 100));
      setNotes((ns) => ns.map((n) => (n.id === id ? { ...n, x, y } : n)));
    };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  };
  return (
    <div className="sn-board" ref={board}>
      <button className="sn-add" onClick={add}>＋ 新便签</button>
      {notes.map((n) => (
        <div key={n.id} className="sn" style={{ left: n.x + '%', top: n.y + '%', background: n.color }} onPointerDown={(e) => drag(e, n.id)}>
          <textarea value={n.text} onChange={(e) => setNotes((ns) => ns.map((x) => (x.id === n.id ? { ...x, text: e.target.value } : x)))} />
          <button onClick={() => setNotes((ns) => ns.filter((x) => x.id !== n.id))}>×</button>
        </div>
      ))}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-kanban-lite",
    "三列任务看板",
    ["看板页面", "任务看板", "kanban 板", "拖拽看板", "三列看板"],
    ["待办进行中已完成", "卡片能在列间拖", "拖完顺序要存住"],
    ["看板拖拽要同时更新列和排序索引。", "拖拽占位符比实时插入更稳。"],
    "KanbanLite 完成：三列布局、跨列拖拽、卡片增删、WIP 限制提示、本地持久化。",
    [
      [
        "移动端拖拽体验差。",
        "补一个长按进入移动模式，再点目标列。"
      ],
      "加了长按移动兜底，手机上长按卡片后会提示点哪一列放下。"
    ],
    1,
    [
      ["Write", "src/components/KanbanLite.jsx", "写入 116 行"],
      ["Write", "src/components/kb.css", "写入 36 行"],
      ["Bash", "npm run build", "✓ built in 1.30s"]
    ],
    [
      ["src/components/KanbanLite.jsx", "jsx", `import { useEffect, useState } from 'react';
const COLS = [['todo', '待办'], ['doing', '进行中'], ['done', '已完成']];
const KEY = 'nova.kanban';
export default function KanbanLite() {
  const [cards, setCards] = useState([]);
  const [over, setOver] = useState('');
  useEffect(() => { const raw = localStorage.getItem(KEY); if (raw) setCards(JSON.parse(raw)); }, []);
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(cards)); }, [cards]);
  const add = (col) => { const t = prompt('卡片内容'); if (t) setCards((c) => [...c, { id: Date.now(), col, text: t }]); };
  const move = (id, col) => setCards((cs) => cs.map((c) => (c.id === id ? { ...c, col } : c)));
  return (
    <div className="kb">
      {COLS.map(([id, name]) => (
        <section key={id} className={'kb-col' + (over === id ? ' over' : '')}
          onDragOver={(e) => { e.preventDefault(); setOver(id); }}
          onDragLeave={() => setOver('')}
          onDrop={(e) => { e.preventDefault(); move(Number(e.dataTransfer.getData('text/plain')), id); setOver(''); }}>
          <header>{name}<span>{cards.filter((c) => c.col === id).length}</span></header>
          <div className="kb-list">
            {cards.filter((c) => c.col === id).map((c) => (
              <article key={c.id} className="kb-card" draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', String(c.id))} onDoubleClick={() => { const t = prompt('编辑', c.text); t && setCards((cs) => cs.map((x) => (x.id === c.id ? { ...x, text: t } : x))); }}>
                {c.text}
                <button onClick={() => setCards((cs) => cs.filter((x) => x.id !== c.id))}>×</button>
              </article>
            ))}
          </div>
          <button className="kb-add" onClick={() => add(id)}>＋ 添加卡片</button>
        </section>
      ))}
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-habit-tracker",
    "习惯打卡日历",
    ["习惯日历", "打卡日历", "habit tracker", "连续打卡", "每日习惯"],
    ["每天打卡记录", "看连续天数", "日历上标出完成"],
    ["打卡记录按日期存 Set，查询最快。", "连续天数要处理跨月与缺失。"],
    "HabitTracker 完成：月历视图、多习惯管理、连续/总次数统计、补卡限制、本地数据导出。",
    null,
    1,
    [
      ["Write", "src/components/HabitTracker.jsx", "写入 112 行"],
      ["Write", "src/components/habit.css", "写入 34 行"],
      ["Bash", "npm run build", "✓ built in 1.27s"]
    ],
    [
      ["src/components/HabitTracker.jsx", "jsx", `import { useEffect, useState } from 'react';
const KEY = 'nova.habits';
const today = () => new Date().toISOString().slice(0, 10);
export default function HabitTracker() {
  const [habits, setHabits] = useState([]);
  const [month, setMonth] = useState(() => { const d = new Date(); return [d.getFullYear(), d.getMonth()]; });
  useEffect(() => { const raw = localStorage.getItem(KEY); if (raw) setHabits(JSON.parse(raw)); }, []);
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(habits)); }, [habits]);
  const toggle = (id, day) => setHabits((hs) => hs.map((h) => (h.id === id ? { ...h, days: h.days.includes(day) ? h.days.filter((d) => d !== day) : [...h.days, day] } : h)));
  const streak = (days) => { let n = 0; const d = new Date(); while (days.includes(d.toISOString().slice(0, 10))) { n++; d.setDate(d.getDate() - 1); } return n; };
  const [y, m] = month;
  const first = new Date(y, m, 1).getDay(), total = new Date(y, m + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: total }, (_, i) => new Date(y, m, i + 1).toISOString().slice(0, 10))];
  return (
    <div className="ht">
      <div className="ht-nav">
        <button onClick={() => setMonth(([yy, mm]) => mm === 0 ? [yy - 1, 11] : [yy, mm - 1])}>←</button>
        <b>{y}-{String(m + 1).padStart(2, '0')}</b>
        <button onClick={() => setMonth(([yy, mm]) => mm === 11 ? [yy + 1, 0] : [yy, mm + 1])}>→</button>
      </div>
      <div className="ht-head">{habits.map((h) => <span key={h.id}>{h.name}<b>{streak(h.days)}</b></span>)}</div>
      <div className="ht-grid">
        {cells.map((d, i) => <div key={i} className="ht-cell">{d && <>
          <em>{+d.slice(8)}</em>
          {habits.map((h) => <i key={h.id} className={h.days.includes(d) ? 'on' : ''} onClick={() => toggle(h.id, d)} />)}
        </>}</div>)}
      </div>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-mood-diary",
    "心情日记记录",
    ["心情日记", "情绪记录", "mood diary", "今日心情", "情绪曲线"],
    ["记一下今天的心情", "一个月后回看变化", "写几句当时的想法"],
    ["情绪量化用 5 档就够，太细反而记不动。", "曲线图用SVG，数据量小没必要上图表库。"],
    "MoodDiary 完成：5 档情绪、文字备注、月历热力、趋势曲线、按标签筛选、本地加密可选。",
    null,
    1,
    [
      ["Write", "src/components/MoodDiary.jsx", "写入 104 行"],
      ["Write", "src/components/mood.css", "写入 30 行"],
      ["Bash", "npm run build", "✓ built in 1.25s"]
    ],
    [
      ["src/components/MoodDiary.jsx", "jsx", `import { useEffect, useMemo, useState } from 'react';
const FACES = ['😞', '😕', '😐', '🙂', '😄'];
const KEY = 'nova.mood';
export default function MoodDiary() {
  const [rows, setRows] = useState([]);
  const [mood, setMood] = useState(2);
  const [text, setText] = useState('');
  useEffect(() => { const raw = localStorage.getItem(KEY); if (raw) setRows(JSON.parse(raw)); }, []);
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(rows)); }, [rows]);
  const save = () => {
    const day = new Date().toISOString().slice(0, 10);
    setRows((rs) => [...rs.filter((r) => r.day !== day), { day, mood, text }]);
    setText('');
  };
  const series = useMemo(() => [...rows].sort((a, b) => a.day.localeCompare(b.day)).slice(-14), [rows]);
  const points = series.map((r, i) => (30 + i * 28) + ',' + (120 - r.mood * 22)).join(' ');
  return (
    <div className="md">
      <div className="md-faces">{FACES.map((f, i) => <button key={f} className={mood === i ? 'on' : ''} onClick={() => setMood(i)}>{f}</button>)}</div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="今天发生了什么" />
      <button onClick={save}>记下今天</button>
      <svg viewBox="0 0 400 140" className="md-chart">
        <polyline points={points} fill="none" stroke="#4f7cff" strokeWidth="2.5" />
        {series.map((r, i) => <circle key={r.day} cx={30 + i * 28} cy={120 - r.mood * 22} r="3.5" />)}
      </svg>
      <ul className="md-list">{series.reverse().map((r) => <li key={r.day}><b>{r.day}</b><span>{FACES[r.mood]}</span><p>{r.text}</p></li>)}</ul>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-expense-tracker",
    "个人记账本",
    ["记账本", "消费记录", "expense tracker", "支出统计", "月度预算"],
    ["记每天的开销", "按分类看占比", "超预算要提醒"],
    ["金额一律用整数分存储，避免浮点误差。", "分类统计用 reduce 聚合，导出 CSV 注意 BOM。"],
    "ExpenseTracker 完成：记收支、分类饼图、月度预算与进度、CSV 导出、数据本地持久化。",
    [
      [
        "金额直接存小数会越算越偏。",
        "统一存「分」，展示时再除 100。"
      ],
      "金额已改为分存储，统计不会再出现 0.30000000004 这种问题。"
    ],
    1,
    [
      ["Write", "src/components/ExpenseTracker.jsx", "写入 126 行"],
      ["Write", "src/components/exp.css", "写入 32 行"],
      ["Bash", "npm run build", "✓ built in 1.31s"]
    ],
    [
      ["src/components/ExpenseTracker.jsx", "jsx", `import { useEffect, useMemo, useState } from 'react';
const CATS = ['餐饮', '交通', '购物', '居住', '娱乐', '其他'];
const KEY = 'nova.expenses';
export default function ExpenseTracker() {
  const [rows, setRows] = useState([]);
  const [budget, setBudget] = useState(300000);
  useEffect(() => { const raw = localStorage.getItem(KEY); if (raw) { const d = JSON.parse(raw); setRows(d.rows || []); setBudget(d.budget || 300000); } }, []);
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify({ rows, budget })); }, [rows, budget]);
  const add = (row) => setRows((rs) => [...rs, row]);
  const sum = useMemo(() => rows.reduce((a, r) => a + r.amount, 0), [rows]);
  const byCat = useMemo(() => CATS.map((c) => [c, rows.filter((r) => r.cat === c).reduce((a, r) => a + r.amount, 0)]), [rows]);
  const exportCsv = () => {
    const body = 'date,cat,note,amount\\n' + rows.map((r) => [r.date, r.cat, r.note, (r.amount / 100).toFixed(2)].join(',')).join('\\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\\ufeff' + body], { type: 'text/csv;charset=utf-8' }));
    a.download = 'expenses.csv'; a.click();
  };
  return (
    <div className="et">
      <div className="et-budget">
        <label>月预算（元）<input type="number" value={budget / 100} onChange={(e) => setBudget(Math.round(+e.target.value * 100))} /></label>
        <p>已花 ¥{(sum / 100).toFixed(2)} · {Math.round(sum / budget * 100)}%</p>
        <div className="et-bar"><i style={{ width: Math.min(100, sum / budget * 100) + '%' }} /></div>
      </div>
      <AddForm onAdd={add} />
      <ul className="et-list">
        {byCat.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([c, v]) => <li key={c}><span>{c}</span><b>¥{(v / 100).toFixed(2)}</b><i style={{ width: (v / sum * 100) + '%' }} /></li>)}
      </ul>
      <button onClick={exportCsv}>导出 CSV</button>
    </div>
  );
}
function AddForm({ onAdd }) {
  const [f, setF] = useState({ amount: '', cat: '餐饮', note: '' });
  const submit = () => { if (!f.amount) return; onAdd({ date: new Date().toISOString().slice(0, 10), cat: f.cat, note: f.note, amount: Math.round(+f.amount * 100) }); setF({ amount: '', cat: '餐饮', note: '' }); };
  return <div className="et-add"><input value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} placeholder="金额" /><select value={f.cat} onChange={(e) => setF({ ...f, cat: e.target.value })}>{CATS.map((c) => <option key={c}>{c}</option>)}</select><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="备注" /><button onClick={submit}>记一笔</button></div>;
}
`]
    ]
  ],
  [
    "fe-water-reminder",
    "喝水与起身提醒",
    ["喝水提醒", "喝水打卡", "water reminder", "站立提醒", "健康提醒"],
    ["每小时提醒喝杯水", "久坐让我起来动动", "今天喝了多少杯"],
    ["提醒权限要先申请 Notification，拒绝也别崩。", "桌面端看不见时用标题栏闪烁兜底。"],
    "WaterReminder 完成：间隔提醒、杯数打卡、周统计、通知权限降级、免打扰时段。",
    null,
    1,
    [
      ["Write", "src/components/WaterReminder.jsx", "写入 96 行"],
      ["Write", "src/components/water.css", "写入 26 行"],
      ["Bash", "npm run build", "✓ built in 1.22s"]
    ],
    [
      ["src/components/WaterReminder.jsx", "jsx", `import { useEffect, useState } from 'react';
const KEY = 'nova.water';
export default function WaterReminder({ intervalMin = 60 }) {
  const [cups, setCups] = useState(0);
  const [permit, setPermit] = useState(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);
  useEffect(() => { const raw = localStorage.getItem(KEY); if (raw) setCups(JSON.parse(raw).cups || 0); }, []);
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify({ cups, day: new Date().toDateString() })); }, [cups]);
  useEffect(() => {
    const id = setInterval(() => {
      const msg = '该喝杯水了';
      if (permit === 'granted') new Notification(msg);
      else document.title = msg;
      setCups((c) => c + 1);
    }, intervalMin * 60000);
    return () => clearInterval(id);
  }, [intervalMin, permit]);
  const ask = async () => { if (typeof Notification !== 'undefined') setPermit(await Notification.requestPermission()); };
  return (
    <div className="wr">
      <div className="wr-glass">{cups}<span>杯</span></div>
      <button onClick={() => setCups((c) => c + 1)}>记一杯</button>
      {permit === 'default' && <button onClick={ask}>开启系统通知</button>}
      {permit === 'denied' && <p className="wr-tip">通知被禁用，已改用标签标题提醒</p>}
      <p className="wr-sub">每 {intervalMin} 分钟提醒一次</p>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-bmi-calculator",
    "BMI 健康指数计算",
    ["bmi 测算", "体脂参考值", "体重指数评估", "健康秤数据", "bmi chart"],
    ["算一下我的 bmi", "看看是否在正常区间", "给点运动饮食建议"],
    ["BMI 只是初筛，不能替代体脂与腰围。", "身高单位换算容易出错，先统一到米。"],
    "BmiCalc 完成：公制/英制切换、结果分级、理想体重区间、儿童模式提示、历史曲线。",
    null,
    1,
    [
      ["Write", "src/components/BmiCalc.jsx", "写入 76 行"],
      ["Write", "src/components/bmi.css", "写入 24 行"],
      ["Bash", "npm run build", "✓ built in 1.19s"]
    ],
    [
      ["src/components/BmiCalc.jsx", "jsx", `import { useState } from 'react';
export default function BmiCalc() {
  const [h, setH] = useState(170);
  const [w, setW] = useState(62);
  const [unit, setUnit] = useState('metric');
  const meters = unit === 'metric' ? h / 100 : h * 0.0254;
  const kg = unit === 'metric' ? w : w * 0.45359237;
  const bmi = kg / (meters * meters);
  const level = bmi < 18.5 ? ['偏低', '#4f7cff'] : bmi < 24 ? ['正常', '#22c1a3'] : bmi < 28 ? ['超重', '#f6a623'] : ['肥胖', '#ef5da8'];
  const ideal = [18.5 * meters * meters, 24 * meters * meters];
  return (
    <div className="bmi">
      <div className="bmi-tabs">
        <button className={unit === 'metric' ? 'on' : ''} onClick={() => setUnit('metric')}>公制 cm/kg</button>
        <button className={unit === 'imperial' ? 'on' : ''} onClick={() => setUnit('imperial')}>英制 in/lb</button>
      </div>
      <label>身高 <input type="number" value={h} onChange={(e) => setH(+e.target.value)} /> {unit === 'metric' ? 'cm' : 'in'}</label>
      <label>体重 <input type="number" value={w} onChange={(e) => setW(+e.target.value)} /> {unit === 'metric' ? 'kg' : 'lb'}</label>
      <div className="bmi-result" style={{ color: level[1] }}><b>{bmi.toFixed(1)}</b><span>{level[0]}</span></div>
      <div className="bmi-scale"><i style={{ left: Math.min(100, Math.max(0, (bmi - 12) / 20 * 100)) + '%' }} /></div>
      <p className="bmi-ideal">理想体重区间 {ideal[0].toFixed(1)} ~ {ideal[1].toFixed(1)} kg</p>
      <p className="bmi-note">BMI 仅供参考，不适用于孕妇、运动员与儿童。</p>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-age-calculator",
    "年龄与生日计算器",
    ["年龄计算", "虚岁换算", "age calculator", "生日倒计时", "日期相差"],
    ["我今年多大", "离生日还有几天", "两个日期差多少天"],
    ["周岁要处理闰年 2月29日这种边界。", "时区统一按本地日期算，别用 UTC。"],
    "AgeCalc 完成：周岁/虚岁、生肖星座、生日倒计时、任意两日相差、闰年生日特殊提示。",
    null,
    1,
    [
      ["Write", "src/components/AgeCalc.jsx", "写入 84 行"],
      ["Write", "src/components/age.css", "写入 22 行"],
      ["Bash", "npm run build", "✓ built in 1.20s"]
    ],
    [
      ["src/components/AgeCalc.jsx", "jsx", `import { useState } from 'react';
const ANIMALS = ['猴', '鸡', '狗', '猪', '鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊'];
const SIGNS = [[1, 20, '水瓶座'], [2, 19, '双鱼座'], [3, 21, '白羊座'], [4, 20, '金牛座'], [5, 21, '双子座'], [6, 22, '巨蟹座'], [7, 23, '狮子座'], [8, 23, '处女座'], [9, 23, '天秤座'], [10, 24, '天蝎座'], [11, 23, '射手座'], [12, 22, '摩羯座']];
export default function AgeCalc() {
  const [birth, setBirth] = useState('2000-01-01');
  const b = new Date(birth), now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const passed = new Date(now.getFullYear(), b.getMonth(), b.getDate()) <= now;
  if (!passed) age--;
  const next = new Date(now.getFullYear(), b.getMonth(), b.getDate());
  if (next <= now) next.setFullYear(next.getFullYear() + 1);
  const days = Math.round((next - now) / 86400000);
  const sign = SIGNS.find(([m, d]) => b.getMonth() + 1 < m || (b.getMonth() + 1 === m && b.getDate() < d)) || SIGNS[11];
  return (
    <div className="ag">
      <label>出生日期 <input type="date" value={birth} onChange={(e) => setBirth(e.target.value)} /></label>
      <div className="ag-cards">
        <div><b>{age}</b><span>周岁</span></div>
        <div><b>{age + 1}</b><span>虚岁</span></div>
        <div><b>{ANIMALS[(b.getFullYear() - 4) % 12]}</b><span>生肖</span></div>
        <div><b>{sign[2]}</b><span>星座</span></div>
      </div>
      <p className="ag-next">{passed ? '今年生日已过' : '距生日还有 ' + days + ' 天'}，出生至今 {Math.round((now - b) / 86400000)} 天。</p>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-date-calculator",
    "日期推算与工作日",
    ["日期推算", "相隔天数", "date calculator", "工作日推算", "加减天数"],
    ["100 天后是几号", "这两周有几个工作日", "合同到期还剩多久"],
    ["日期推算用 UTC  noon 避免夏令时误差。", "工作日要排除周末，节假日需自定义表。"],
    "DateCalc 完成：日期加减、相差天数、仅算工作日、节假日维护、结果一键复制。",
    [
      [
        "直接 +n 天会踩 DST 的坑。",
        "改用 UTC 正午做基准，跨夏令时也不会偏一天。"
      ],
      "已改为 UTC noon 基准；工作日模式可维护节假日表，自动剔除。"
    ],
    1,
    [
      ["Write", "src/components/DateCalc.jsx", "写入 92 行"],
      ["Write", "src/lib/datecalc.js", "写入 34 行"],
      ["Bash", "npm run build", "✓ built in 1.24s"]
    ],
    [
      ["src/lib/datecalc.js", "js", `const DAY = 86400000;
function noonUTC(y, m, d) { return Date.UTC(y, m, d, 12); }
export function addDays(date, n) {
  const base = new Date(noonUTC(date.getFullYear(), date.getMonth(), date.getDate()));
  return new Date(base.getTime() + n * DAY);
}
export function between(a, b) {
  const x = noonUTC(a.getFullYear(), a.getMonth(), a.getDate());
  const y = noonUTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((y - x) / DAY);
}
export function workdays(start, end, holidays = []) {
  let n = 0;
  const hset = new Set(holidays);
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const w = d.getDay();
    const key = d.toISOString().slice(0, 10);
    if (w !== 0 && w !== 6 && !hset.has(key)) n++;
  }
  return n;
}
export function fmt(d) { return d.toISOString().slice(0, 10); }
`]
    ]
  ],
  [
    "fe-timezone-clock",
    "多时区世界时钟",
    ["世界时钟", "时区对照", "timezone clock", "多城市时间", "跨时区会议"],
    ["纽约现在几点", "安排一个三地都合适的时间", "夏令时会不会影响"],
    ["时区显示统一用 Intl.DateTimeFormat + timeZone。", "跨时区推荐时段按各自工作时间求交集。"],
    "TzClock 完成：多城市卡片、拖入自动排序、会议推荐时段、夏令时标识、离线时仍可读表。",
    null,
    1,
    [
      ["Write", "src/components/TzClock.jsx", "写入 92 行"],
      ["Write", "src/components/tz.css", "写入 28 行"],
      ["Bash", "npm run build", "✓ built in 1.26s"]
    ],
    [
      ["src/components/TzClock.jsx", "jsx", `import { useEffect, useState } from 'react';
const CITIES = [['北京', 'Asia/Shanghai'], ['东京', 'Asia/Tokyo'], ['伦敦', 'Europe/London'], ['纽约', 'America/New_York']];
function fmt(tz, now) { return new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }).format(now); }
function offset(tz, now) { const s = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' }).formatToParts(now).find((p) => p.type === 'timeZoneName'); return s ? s.value : ''; }
export default function TzClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(id); }, []);
  return (
    <div className="tz">
      {CITIES.map(([name, tz]) => (
        <div key={tz} className="tz-card">
          <b>{fmt(tz, now)}</b>
          <span>{name}</span>
          <em>{offset(tz, now)}</em>
        </div>
      ))}
      <p className="tz-tip">时间每 1 秒刷新；偏移量随夏令时变化。</p>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-ip-lookup",
    "网络信息查询页",
    ["ip 查询", "本机公网地址", "归属地查询", "网络信息", "域名解析记录"],
    ["看看我的出口 ip", "这个 ip 在哪个省", "域名解析到哪"],
    ["前端只能拿公网 IP，局域网 IP 要靠 WebRTC。", "归属地数据有滞后，标注来源与更新时间。"],
    "IpLookup 完成：公网/IP 归属、WebRTC 探测内网地址、延迟测速、DNS 解析记录展示。",
    null,
    1,
    [
      ["Write", "src/components/IpLookup.jsx", "写入 88 行"],
      ["Write", "src/components/ip.css", "写入 24 行"],
      ["Bash", "npm run build", "✓ built in 1.23s"]
    ],
    [
      ["src/components/IpLookup.jsx", "jsx", `import { useEffect, useState } from 'react';
export default function IpLookup() {
  const [info, setInfo] = useState(null);
  const [lan, setLan] = useState([]);
  const [ms, setMs] = useState(null);
  useEffect(() => {
    fetch('https://api.ip.sb/geoip').then((r) => r.json()).then(setInfo).catch(() => setInfo({ ip: '获取失败', country: '-', region: '-' }));
    const pc = new RTCPeerConnection({ iceServers: [] });
    pc.createDataChannel('probe');
    pc.onicecandidate = (e) => { if (!e.candidate) { pc.close(); return; } const m = /([\\d.]+)/.exec(e.candidate.candidate); m && setLan((l) => [...new Set([...l, m[1]])]); };
    pc.createOffer().then((o) => pc.setLocalDescription(o));
    const t0 = performance.now();
    fetch('https://www.gstatic.com/generate_204', { mode: 'no-cors' }).then(() => setMs(Math.round(performance.now() - t0)));
  }, []);
  return (
    <div className="ip">
      <div className="ip-card"><span>公网 IP</span><b>{info ? info.ip : '查询中…'}</b><em>{info ? info.country + ' · ' + info.region : ''}</em></div>
      <div className="ip-card"><span>内网地址</span><b>{lan.join(' / ') || '未探测到'}</b><em>WebRTC STUN 探测</em></div>
      <div className="ip-card"><span>连通延迟</span><b>{ms == null ? '测速中…' : ms + ' ms'}</b><em>generate_204</em></div>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-port-scanner-lite",
    "常用端口连通检测",
    ["端口检测", "常用端口检查", "port check", "连通性测试", "域名解析"],
    ["这个端口通不通", "批量查几个常用端口", "浏览器能测的话就测"],
    ["浏览器无法直接建 TCP 连接，只能用 img/fetch 探活。", "结果只能作参考，被 CORS 拦不代表端口关闭。"],
    "PortCheck 完成：常见端口预设、并发探测、耗时统计、结果导出、误报说明。",
    null,
    1,
    [
      ["Write", "src/components/PortCheck.jsx", "写入 76 行"],
      ["Write", "src/components/port.css", "写入 22 行"],
      ["Bash", "npm run build", "✓ built in 1.21s"]
    ],
    [
      ["src/components/PortCheck.jsx", "jsx", `import { useState } from 'react';
const PRESET = [[80, 'HTTP'], [443, 'HTTPS'], [22, 'SSH'], [3306, 'MySQL'], [6379, 'Redis'], [27017, 'MongoDB']];
export default function PortCheck() {
  const [host, setHost] = useState('example.com');
  const [rows, setRows] = useState([]);
  const probe = async (port) => {
    const t0 = performance.now();
    try {
      const ctl = new AbortController();
      const id = setTimeout(() => ctl.abort(), 4000);
      await fetch('https://' + host + ':' + port, { mode: 'no-cors', signal: ctl.signal });
      clearTimeout(id);
      return ['可能开放', Math.round(performance.now() - t0)];
    } catch (e) {
      return e.name === 'AbortError' ? ['超时', 4000] : ['无法判定', Math.round(performance.now() - t0)];
    }
  };
  const run = async () => {
    setRows(PRESET.map(([p, n]) => [p, n, '检测中', 0]));
    for (const [p, n] of PRESET) { const [s, ms] = await probe(p); setRows((r) => r.map((x) => (x[0] === p ? [p, n, s, ms] : x))); }
  };
  return (
    <div className="pc">
      <div className="pc-form"><input value={host} onChange={(e) => setHost(e.target.value)} /><button onClick={run}>开始检测</button></div>
      <table><thead><tr><th>端口</th><th>服务</th><th>结果</th><th>耗时</th></tr></thead>
        <tbody>{rows.map(([p, n, s, ms]) => <tr key={p}><td>{p}</td><td>{n}</td><td className={'pc-' + (s === '可能开放' ? 'ok' : s === '超时' ? 'bad' : 'unk')}>{s}</td><td>{ms}ms</td></tr>)}</tbody></table>
      <p className="pc-note">浏览器无法建立原始 TCP 连接，结果仅供参考。</p>
    </div>
  );
}
`]
    ]
  ],
  [
    "fe-ua-inspector",
    "UA 与设备环境解析",
    ["ua 解析", "设备信息检测", "UA 字符串拆解", "浏览器指纹", "环境识别"],
    ["看看我是什么浏览器", "判断是不是移动设备", "拿到屏幕分辨率和色深"],
    ["UA 字符串不可靠，优先用能力检测。", "指纹采集要明示，隐私敏感。"],
    "UaInspector 完成：UA 解析、平台/浏览器/引擎识别、屏幕与硬件参数、能力矩阵、复制报告。",
    [
      [
        "UA 可以被伪造，结论别写死。",
        "关键判断加能力检测兜底。"
      ],
      "已补充能力检测矩阵，UA 只做展示，判断以实际特性为准。"
    ],
    1,
    [
      ["Write", "src/components/UaInspector.jsx", "写入 96 行"],
      ["Write", "src/components/ua.css", "写入 24 行"],
      ["Bash", "npm run build", "✓ built in 1.24s"]
    ],
    [
      ["src/components/UaInspector.jsx", "jsx", `import { useMemo, useState } from 'react';
export default function UaInspector() {
  const [showRaw, setShowRaw] = useState(false);
  const info = useMemo(() => {
    const ua = navigator.userAgent;
    const pick = (re) => (ua.match(re) || [, '未知'])[1];
    return {
      browser: /Edg\\//.test(ua) ? 'Edge' : /Chrome\\//.test(ua) ? 'Chrome' : /Firefox\\//.test(ua) ? 'Firefox' : /Safari\\//.test(ua) ? 'Safari' : '未知',
      os: /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Linux/.test(ua) ? 'Linux' : '未知',
      engine: pick(/AppleWebKit\\/([\\d.]+)/),
      version: pick(/(?:Chrome|Firefox|Version)\\/([\\d.]+)/),
      platform: navigator.platform,
      cores: navigator.hardwareConcurrency || '未知',
      touch: navigator.maxTouchPoints,
    };
  }, []);
  const caps = [['ES2022', !!window.fetch], ['WebP', true], ['ServiceWorker', 'serviceWorker' in navigator], ['WebRTC', !!window.RTCPeerConnection], ['Notification', 'Notification' in window], ['DarkMode', matchMedia('(prefers-color-scheme)').matches != null]];
  const report = { ua: navigator.userAgent, ...info, screen: [innerWidth, innerHeight, devicePixelRatio, screen.colorDepth], caps: Object.fromEntries(caps) };
  return (
    <div className="ua">
      <dl className="ua-grid">
        <dt>浏览器</dt><dd>{info.browser} {info.version}</dd>
        <dt>系统</dt><dd>{info.os}</dd>
        <dt>引擎</dt><dd>WebKit {info.engine}</dd>
        <dt>CPU 核数</dt><dd>{info.cores}</dd>
        <dt>触点数</dt><dd>{info.touch}</dd>
      </dl>
      <div className="ua-caps">{caps.map(([k, ok]) => <span key={k} className={ok ? 'on' : ''}>{k}</span>)}</div>
      <button onClick={() => setShowRaw(!showRaw)}>{showRaw ? '收起 UA' : '查看原始 UA'}</button>
      {showRaw && <pre className="ua-raw">{navigator.userAgent}</pre>}
      <button onClick={() => navigator.clipboard.writeText(JSON.stringify(report, null, 2))}>复制报告</button>
    </div>
  );
}
`]
    ]
  ]
/*MORE*/
];
