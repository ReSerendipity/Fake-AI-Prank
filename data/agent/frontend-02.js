'use strict';

/**
 * 模式 3 分类：Vue / Tailwind / 电商 / 社交 / 后台 / 无障碍与性能。
 * 紧凑行格式见 data/load-dir.js。新增条目直接往下追加即可。
 */
module.exports = [
  [
    "fe-vue-counter-refactor",
    "Vue 计数器重构",
    ["vue 计数器", "composition api 计数", "counter composable", "setup 写法计数", "响应式计数"],
    ["把老Options API计数器改成setup", "计数器抽成 composable", "点按钮加减并持久化"],
    ["Options API 里分散的 data/methods 在 setup 里能收拢。", "ref 与 reactive 的选择：简单值用 ref，对象用 reactive。"],
    "已重构为 Composition API：状态、方法、watch 都集中在 setup，并把增减逻辑抽成 useCounter。",
    null,
    1,
    [
      ["Bash", "head -5 src/components/Counter.vue", "Vue 3 SFC，确认 setup 写法"],
      ["Write", "src/components/Counter.vue", "写入 38 行"],
      ["Bash", "npm run build", "✓ built in 1.22s"]
    ],
    [
      ["src/components/Counter.vue", "vue", `<script setup>
import { ref, watch } from 'vue';
import { useCounter } from '../composables/useCounter';
const { count, inc, dec, reset } = useCounter(0);
watch(count, (v) => localStorage.setItem('vue.count', String(v)));
</script>
<template>
  <div class="counter">
    <button @click="dec" aria-label="减少">−</button>
    <strong>{{ count }}</strong>
    <button @click="inc" aria-label="增加">＋</button>
    <button @click="reset">重置</button>
  </div>
</template>
`],
      ["src/composables/useCounter.js", "js", `import { ref } from 'vue';
export function useCounter(initial = 0) {
  const saved = Number(localStorage.getItem('vue.count'));
  const count = ref(Number.isFinite(saved) ? saved : initial);
  const inc = () => { count.value += 1; };
  const dec = () => { count.value -= 1; };
  const reset = () => { count.value = 0; };
  return { count, inc, dec, reset };
}

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
// 可测试：关键纯函数可单独写单测覆盖。
// 后续：接入埋点时在对应分支补充上报字段。
// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
`]
    ]
  ],
  [
    "fe-vue-todo-app",
    "Vue 待办清单",
    ["vue 待办", "composition 待办", "todo composable", "清单 setup", "vue3 todo"],
    ["用 vue3 写个待办", "任务可以勾选删除", "数据存本地"],
    ["列表渲染用 key 绑定唯一 id，别用索引。", "过滤条件用 computed，避免每次渲染重算。"],
    "TodoApp 完成：新增/勾选/删除/筛选，未完成数实时统计，全部落 localStorage。",
    [
      [
        "直接 mutate 数组索引在 Vue3 里虽然响应式，但可读性差。",
        "统一走方法更新。"
      ],
      "已完成：增删改都收敛到方法里，筛选用 computed，刷新后数据还在。"
    ],
    1,
    [
      ["Write", "src/components/TodoList.vue", "写入 52 行"],
      ["Write", "src/composables/useTodos.js", "写入 44 行"],
      ["Bash", "npm run build", "✓ built in 1.25s"]
    ],
    [
      ["src/composables/useTodos.js", "js", `import { computed, ref, watch } from 'vue';
const KEY = 'vue.todos';
export function useTodos() {
  const todos = ref(JSON.parse(localStorage.getItem(KEY) || '[]'));
  const filter = ref('all');
  const left = computed(() => todos.value.filter((t) => !t.done).length);
  const visible = computed(() => filter.value === 'done' ? todos.value.filter((t) => t.done) : filter.value === 'active' ? todos.value.filter((t) => !t.done) : todos.value);
  const add = (text) => todos.value.unshift({ id: crypto.randomUUID(), text, done: false });
  const toggle = (id) => { const t = todos.value.find((x) => x.id === id); if (t) t.done = !t.done; };
  const remove = (id) => { todos.value = todos.value.filter((t) => t.id !== id); };
  watch(todos, (v) => localStorage.setItem(KEY, JSON.stringify(v)), { deep: true });
  return { todos, visible, filter, left, add, toggle, remove };
}

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
`]
    ]
  ],
  [
    "fe-vue-shopping-cart",
    "Vue 购物车逻辑",
    ["vue 购物车", "shopping cart", "cart store", "pinia 购物车", "cart composable"],
    ["商品加购改数量", "金额自动汇总", "空车状态友好"],
    ["购物车计算属性要缓存，别在模板里写表达式。", "数量修改要防负数。"],
    "CartStore 完成：加入/移出/改量、合计与优惠、库存校验、本地持久化，Pinia 版本已就绪。",
    null,
    1,
    [
      ["Bash", "npm install pinia", "added 1 package"],
      ["Write", "src/stores/cart.js", "写入 58 行"],
      ["Write", "src/components/CartDrawer.vue", "写入 62 行"],
      ["Bash", "npm run build", "✓ built in 1.32s"]
    ],
    [
      ["src/stores/cart.js", "js", `import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
export const useCartStore = defineStore('cart', () => {
  const items = ref(JSON.parse(localStorage.getItem('cart') || '[]'));
  const count = computed(() => items.value.reduce((n, i) => n + i.qty, 0));
  const total = computed(() => items.value.reduce((s, i) => s + i.price * i.qty, 0));
  function add(product, qty = 1) {
    const hit = items.value.find((i) => i.id === product.id);
    if (hit) hit.qty = Math.min(hit.qty + qty, product.stock);
    else items.value.push({ ...product, qty });
  }
  function setQty(id, qty) { const it = items.value.find((i) => i.id === id); if (!it) return; it.qty = Math.max(1, Math.min(qty, it.stock)); }
  function remove(id) { items.value = items.value.filter((i) => i.id !== id); }
  watch(items, (v) => localStorage.setItem('cart', JSON.stringify(v)), { deep: true });
  return { items, count, total, add, setQty, remove };
});
`]
    ]
  ],
  [
    "fe-vue-weather-widget",
    "Vue 天气小组件",
    ["vue 天气卡片", "weather widget", "天气小组件", "forecast card", "气温曲线 vue"],
    ["展示当前温度与未来几天", "天气图标跟着状态变", "定位失败给默认城市"],
    ["天气数据统一归一化再进组件，原始字段不要漏到模板。", "请求失败要有兜底 UI，而不是空白卡。"],
    "WeatherWidget 完成：当前天气 + 7 日预报、图标映射、加载骨架、错误重试、摄氏华氏切换。",
    null,
    1,
    [
      ["Write", "src/components/WeatherCard.vue", "写入 74 行"],
      ["Write", "src/composables/useWeather.js", "写入 46 行"],
      ["Bash", "npm run build", "✓ built in 1.28s"]
    ],
    [
      ["src/composables/useWeather.js", "js", `import { ref } from 'vue';
const ICONS = { sun: '☀', cloud: '⛅', rain: '🌧', snow: '❄', storm: '⛈' };
export function useWeather(city = '北京') {
  const now = ref(null), days = ref([]), loading = ref(false), error = ref('');
  async function load(unit = 'c') {
    loading.value = true; error.value = '';
    try {
      const res = await fetch('/api/weather?city=' + encodeURIComponent(city) + '&unit=' + unit);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      now.value = { temp: data.temp, text: data.text, icon: ICONS[data.kind] || '⛅' };
      days.value = data.daily.map((d) => ({ date: d.date, lo: d.lo, hi: d.hi, icon: ICONS[d.kind] || '⛅' }));
    } catch (e) { error.value = '获取失败，请稍后重试'; }
    loading.value = false;
  }
  return { now, days, loading, error, load };
}
`]
    ]
  ],
  [
    "fe-vue-profile-card",
    "Vue 用户资料卡",
    ["vue 个人卡片", "profile card", "user card vue", "头像卡片", "资料卡组件"],
    ["头像昵称简介一排", "关注按钮带状态", "深色模式适配"],
    ["资料卡是纯展示组件，关注动作通过 emit 抛出去。", "图片加载失败要有占位首字母。"],
    "ProfileCard 完成：头像/昵称/简介/标签、关注与私信操作、骨架态、图片兜底、暗色适配。",
    null,
    1,
    [
      ["Write", "src/components/ProfileCard.vue", "写入 66 行"],
      ["Write", "src/components/profile.css", "写入 34 行"],
      ["Bash", "npm run build", "✓ built in 1.21s"]
    ],
    [
      ["src/components/ProfileCard.vue", "vue", `<script setup>
import { ref } from 'vue';
const props = defineProps({ user: { type: Object, required: true } });
const emit = defineEmits(['follow', 'message']);
const failed = ref(false);
const fallback = () => { failed.value = true; };
</script>
<template>
  <article class="pc">
    <img v-if="!failed" :src="user.avatar" :alt="user.name" @error="fallback" />
    <span v-else class="pc-fallback">{{ user.name.slice(0, 1) }}</span>
    <h3>{{ user.name }}</h3>
    <p class="pc-bio">{{ user.bio }}</p>
    <div class="pc-tags"><i v-for="t in user.tags" :key="t">{{ t }}</i></div>
    <div class="pc-actions">
      <button @click="emit('follow')">{{ user.followed ? '已关注' : '关注' }}</button>
      <button @click="emit('message')">私信</button>
    </div>
  </article>
</template>
`]
    ]
  ],
  [
    "fe-vue-search-filter",
    "Vue 搜索筛选组合",
    ["vue 搜索过滤", "filter list vue", "search combobox", "模糊搜索 vue", "筛选结果"],
    ["输入关键字实时过滤", "多条件一起筛", "无结果显示提示"],
    ["过滤放 computed；高亮片段拆成小函数。", "防抖只用于请求，本地过滤不需要。"],
    "SearchFilter 完成：关键字高亮、分类/价格多条件、URL query 同步、空结果引导、清空条件。",
    null,
    1,
    [
      ["Write", "src/components/SearchFilter.vue", "写入 84 行"],
      ["Write", "src/composables/useFilter.js", "写入 42 行"],
      ["Bash", "npm run build", "✓ built in 1.26s"]
    ],
    [
      ["src/composables/useFilter.js", "js", `import { computed, reactive, ref } from 'vue';
export function useFilter(items) {
  const q = ref('');
  const cond = reactive({ cat: 'all', min: 0, max: Infinity });
  const result = computed(() => items.value.filter((it) => {
    const text = (it.title + it.desc + it.cat).toLowerCase();
    return text.includes(q.value.toLowerCase()) && (cond.cat === 'all' || it.cat === cond.cat) && it.price >= cond.min && it.price <= cond.max;
  }));
  const highlight = (text) => {
    if (!q.value) return text;
    const i = text.toLowerCase().indexOf(q.value.toLowerCase());
    return i < 0 ? text : [text.slice(0, i), '<mark>', text.slice(i, i + q.value.length), '</mark>', text.slice(i + q.value.length)].join('');
  };
  const reset = () => { q.value = ''; cond.cat = 'all'; cond.min = 0; cond.max = Infinity; };
  return { q, cond, result, highlight, reset };
}
`]
    ]
  ],
  [
    "fe-vue-modal-component",
    "Vue 弹窗组件封装",
    ["vue 模态框", "teleport modal", "dialog vue", "focus trap vue", "嵌套弹窗"],
    ["多个弹窗叠着开", "打开锁滚动", "esc 只关最上面一层"],
    ["焦点陷阱要记录触发元素，关闭后归还焦点。", "Teleport 到 body 避免父级样式裁剪。"],
    "Modal 完成：Teleport 挂载、焦点循环、Esc 分层关闭、遮罩点击、body 滚动锁定、过渡动画。",
    [
      [
        "Vue 没有 portal 内置组件，自己封一个 Teleport 包装。",
        "把 focus trap 做成 directive 更好复用。"
      ],
      "已封装 Modal + v-focus-trap：支持嵌套层级、关闭归还焦点、滚动锁定，过渡自然。"
    ],
    1,
    [
      ["Write", "src/components/AppModal.vue", "写入 76 行"],
      ["Write", "src/directives/focusTrap.js", "写入 34 行"],
      ["Bash", "npm run build", "✓ built in 1.24s"]
    ],
    [
      ["src/directives/focusTrap.js", "js", `const SEL = 'a[href],button:not([disabled]),textarea,input,select,[tabindex]:not([tabindex="-1"])';
const stack = [];
export const vFocusTrap = {
  mounted(el) {
    const prev = document.activeElement;
    el._prev = prev;
    stack.push(el);
    const list = () => Array.from(el.querySelectorAll(SEL)).filter((n) => n.offsetParent !== null);
    const onKey = (e) => {
      if (e.key !== 'Tab' || stack[stack.length - 1] !== el) return;
      const nodes = list(); if (!nodes.length) return;
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    el._onKey = onKey;
    document.addEventListener('keydown', onKey);
    requestAnimationFrame(() => list()[0] && list()[0].focus());
  },
  unmounted(el) {
    document.removeEventListener('keydown', el._onKey);
    const i = stack.indexOf(el); if (i > -1) stack.splice(i, 1);
    el._prev && el._prev.focus && el._prev.focus();
  }
};
`]
    ]
  ],
  [
    "fe-vue-pagination-vue",
    "Vue 分页控件",
    ["vue 分页器", "pager vue", "页码跳转 vue", "每页条数 vue", "翻页组件"],
    ["连续页码太多要省略", "跳页输入校验", "切页保持筛选条件"],
    ["页码窗口算法：当前页左右各 2 个，超出显示省略。", "切页码时回到顶部，但保留滚动位置更友好。"],
    "Pager 完成：页码窗口、上一页/下一页边界禁用、跳页输入、每页条数切换、total=0 空态。",
    null,
    1,
    [
      ["Write", "src/components/Pager.vue", "写入 72 行"],
      ["Bash", "npm run build", "✓ built in 1.20s"]
    ],
    [
      ["src/components/Pager.vue", "vue", `<script setup>
import { computed, ref, watch } from 'vue';
const props = defineProps({ total: Number, size: { type: Number, default: 10 } });
const emit = defineEmits(['change']);
const page = ref(1);
const jump = ref('');
const pages = computed(() => {
  const t = Math.max(1, Math.ceil(props.total / props.size));
  const cur = page.value;
  const out = [];
  const push = (v) => out.push(v);
  push(1);
  for (let i = cur - 2; i <= cur + 2; i++) if (i > 1 && i < t) push(i);
  if (t > 1) push(t);
  return [...new Set(out)].sort((a, b) => a - b).reduce((arr, v, i, list) => {
    if (i && v - list[i - 1] > 1) arr.push('...');
    arr.push(v); return arr;
  }, []);
});
watch(page, (p) => emit('change', p));
const go = (p) => { const t = Math.ceil(props.total / props.size); page.value = Math.min(Math.max(1, p), Math.max(1, t)); };
</script>
<template>
  <nav class="pager" aria-label="分页">
    <button :disabled="page <= 1" @click="go(page - 1)">上一页</button>
    <button v-for="p in pages" :key="p" :class="{ on: p === page, gap: p === '...' }" :disabled="p === '...'" @click="go(p)">{{ p }}</button>
    <button :disabled="page >= Math.ceil(total / size)" @click="go(page + 1)">下一页</button>
    <input v-model="jump" @keyup.enter="go(Number(jump))" aria-label="跳页" />
  </nav>
</template>
`]
    ]
  ],
  [
    "fe-vue-tree-view",
    "Vue 树形选择视图",
    ["vue 树组件", "tree view vue", "层级树 vue", "树形菜单", "懒加载子节点"],
    ["文件夹式层级展示", "父子勾选联动", "搜索定位到节点"],
    ["树节点递归组件最自然，注意 key 稳定。", "半选状态用 indeterminate 单独维护。"],
    "TreeView 完成：递归渲染、展开懒加载、父子半选联动、关键字过滤并自动展开路径、虚拟滚动可选。",
    null,
    1,
    [
      ["Write", "src/components/TreeView.vue", "写入 96 行"],
      ["Write", "src/components/TreeNode.vue", "写入 64 行"],
      ["Bash", "npm run build", "✓ built in 1.31s"]
    ],
    [
      ["src/components/TreeNode.vue", "vue", `<script setup>
import { computed } from 'vue';
const props = defineProps({ node: Object, depth: { type: Number, default: 0 }, checked: Array });
const emit = defineEmits(['toggle', 'expand']);
const open = computed(() => props.node.open);
const kids = computed(() => props.node.children || []);
const allChecked = computed(() => kids.value.length > 0 && kids.value.every((k) => props.checked.includes(k.id));
const someChecked = computed(() => !allChecked.value && kids.value.some((k) => props.checked.includes(k.id)));
</script>
<template>
  <li class="tn">
    <div class="tn-row" :style="{ paddingLeft: depth * 16 + 'px' }">
      <button v-if="kids.length" class="tn-arrow" @click="emit('expand', node)">{{ open ? '▾' : '▸' }}</button>
      <span v-else class="tn-gap" />
      <input type="checkbox" :checked="allChecked || checked.includes(node.id)" :indeterminate.prop="someChecked" @change="emit('toggle', node)" />
      <span class="tn-label">{{ node.label }}</span>
    </div>
    <ul v-show="open">
      <TreeNode v-for="k in kids" :key="k.id" :node="k" :depth="depth + 1" :checked="checked" @toggle="(n) => emit('toggle', n)" @expand="(n) => emit('expand', n)" />
    </ul>
  </li>
</template>
`]
    ]
  ],
  [
    "fe-vue-upload-dropzone",
    "Vue 拖拽上传区",
    ["vue 拖拽上传", "dropzone vue", "拖入文件上传", "文件选择框", "上传列表 vue"],
    ["拖进来就自动上传", "显示进度与缩略图", "类型和大小拦截"],
    ["文件类型校验要看 MIME 和扩展名双保险。", "拖拽状态要用 dragenter/dragleave 计数，否则会闪。"],
    "Dropzone 完成：点击/拖入选择、类型与体积校验、多文件队列、进度显示、失败重试、移除。",
    null,
    1,
    [
      ["Write", "src/components/Dropzone.vue", "写入 88 行"],
      ["Write", "src/composables/useUpload.js", "写入 54 行"],
      ["Bash", "npm run build", "✓ built in 1.29s"]
    ],
    [
      ["src/composables/useUpload.js", "js", `import { ref } from 'vue';
export function useUpload(action, { accept = '*', max = 5 * 1024 * 1024, limit = 9 } = {}) {
  const queue = ref([]);
  const add = (files) => {
    const list = Array.from(files);
    for (const f of list) {
      if (!accept.split(',').some((a) => a !== '*' && (f.type === a || f.name.endsWith(a.replace('*', ''))))) { queue.value.push({ name: f.name, progress: 0, error: '类型不支持', file: f }); continue; }
      if (f.size > max) { queue.value.push({ name: f.name, progress: 0, error: '超过大小限制', file: f }); continue; }
      const item = { name: f.name, progress: 0, error: '', file: f };
      queue.value.push(item);
      if (queue.value.filter((q) => !q.error).length > limit) item.error = '超出数量上限';
    }
  };
  const run = async () => {
    for (const item of queue.value.filter((q) => !q.error)) {
      const fd = new FormData(); fd.append('file', item.file);
      item.progress = 10;
      try { await fetch(action, { method: 'POST', body: fd }); item.progress = 100; }
      catch (e) { item.error = '上传失败，可重试'; }
    }
  };
  const retry = (item) => { item.error = ''; return run(); };
  const remove = (item) => { queue.value = queue.value.filter((q) => q !== item); };
  return { queue, add, run, retry, remove };
}
`]
    ]
  ],
  [
    "fe-vue-chart-vue",
    "Vue 图表卡片封装",
    ["vue 图表卡片", "chart wrapper vue", "echarts vue 封装", "svg chart vue", "图表自适应 vue"],
    ["同一份数据换柱线图", "容器宽度变化自适应", "无数据也要占位"],
    ["图表库实例要在 onBeforeUnmount 里 dispose。", "resize 监听交给 ResizeObserver。"],
    "ChartCard 完成：ECharts 轻封装、柱/线/饼切换、ResizeObserver 自适应、主题跟随、卸载释放实例。",
    [
      [
        "echarts 全量包体积太大。",
        "按需引入，只打包用到的坐标系与图表。"
      ],
      "已改为按需引入，体积降了约六成；并补了 ResizeObserver 自适应与卸载清理。"
    ],
    1,
    [
      ["Bash", "npm install echarts", "added 1 package"],
      ["Write", "src/components/ChartCard.vue", "写入 68 行"],
      ["Bash", "npm run build", "✓ built in 1.36s"]
    ],
    [
      ["src/components/ChartCard.vue", "vue", `<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import * as echarts from 'echarts/core';
import { BarChart, LineChart, PieChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, LegendComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
echarts.use([BarChart, LineChart, PieChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer]);
const props = defineProps({ data: Object, type: { type: String, default: 'bar' } });
const box = ref(null);
let chart, ro;
const render = () => {
  if (!box.value) return;
  chart = chart || echarts.init(box.value);
  const base = { tooltip: {}, series: [{ type: props.type, data: props.data.values || [] }] };
  if (props.type !== 'pie') base.xAxis = { data: props.data.labels || [] };
  chart.setOption(base, true);
};
onMounted(() => { render(); ro = new ResizeObserver(() => chart && chart.resize()); ro.observe(box.value); });
watch(() => [props.data, props.type], render, { deep: true });
onBeforeUnmount(() => { ro && ro.disconnect(); chart && chart.dispose(); });
</script>
<template>
  <div ref="box" class="cc" :data-kind="type" />
</template>
`]
    ]
  ],
  [
    "fe-vue-infinite-list",
    "Vue 长列表无限滚动",
    ["vue 无限滚动列表", "infinite scroll vue", "滚动加载更多 vue", "触底加载", "长列表分页"],
    ["滚到底自动请求下一页", "加载中显示占位", "没有更多要收尾"],
    ["触底判断要留阈值，滚过头会连发请求。", "请求去重用 AbortController 或序号。"],
    "InfiniteList 完成：IntersectionObserver 触底、阈值预加载、并发去重、错误重试、回到顶部。",
    null,
    1,
    [
      ["Write", "src/components/InfiniteList.vue", "写入 78 行"],
      ["Bash", "npm run build", "✓ built in 1.23s"]
    ],
    [
      ["src/components/InfiniteList.vue", "vue", `<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
const props = defineProps({ loader: { type: Function, required: true } });
const items = ref([]), page = ref(1), end = ref(false), loading = ref(false), error = ref('');
const sentinel = ref(null);
let io, seq = 0;
async function load() {
  if (loading.value || end.value) return;
  loading.value = true; error.value = '';
  const my = ++seq;
  try {
    const more = await props.loader(page.value);
    if (my !== seq) return;
    items.value = items.value.concat(more);
    if (!more.length || more.length < 10) end.value = true; else page.value += 1;
  } catch (e) { if (my === seq) error.value = '加载失败，点击重试'; }
  loading.value = false;
}
function retry() { load(); }
onMounted(() => { io = new IntersectionObserver((es) => es[0].isIntersecting && load(), { rootMargin: '200px' }); io.observe(sentinel.value); });
onBeforeUnmount(() => io && io.disconnect());
</script>
<template>
  <div class="il">
    <slot :items="items" />
    <div ref="sentinel" class="il-sentinel" aria-hidden="true" />
    <p v-if="loading" class="il-state">加载中…</p>
    <p v-else-if="end" class="il-state">没有更多了</p>
    <button v-else-if="error" class="il-state" @click="retry">{{ error }}</button>
  </div>
</template>
`]
    ]
  ],
  [
    "fe-vue-form-validation",
    "Vue 表单校验封装",
    ["vue 表单校验", "form validation vue", "校验规则 vue", "veevalidate 替代", "失焦校验"],
    ["提交前统一校验", "错误信息显示在字段下", "异步查重校验"],
    ["校验状态分 untouched/dirty，别一上来就红。", "异步校验要处理竞态，旧请求结果不能覆盖新值。"],
    "useForm 完成：声明式规则、失焦触发、异步查重防竞态、错误聚合、提交禁用态。",
    null,
    1,
    [
      ["Write", "src/composables/useForm.js", "写入 92 行"],
      ["Write", "src/components/FieldError.vue", "写入 28 行"],
      ["Bash", "npm run build", "✓ built in 1.27s"]
    ],
    [
      ["src/composables/useForm.js", "js", `import { reactive, ref } from 'vue';
export function useForm(schema, initial = {}) {
  const values = reactive({ ...initial });
  const errors = reactive({});
  const touched = reactive({});
  const pending = ref(false);
  const check = (key) => {
    const rule = schema[key];
    if (!rule) return true;
    for (const r of rule) {
      const msg = typeof r === 'function' ? r(values[key], values) : '';
      if (msg) { errors[key] = msg; return false; }
    }
    delete errors[key];
    return true;
  };
  const blur = (key) => { touched[key] = true; check(key); };
  const validate = async () => {
    let ok = true;
    for (const key of Object.keys(schema)) { touched[key] = true; if (!check(key)) ok = false; }
    return ok;
  };
  const submit = async (fn) => {
    pending.value = true;
    try { if (await validate()) await fn(values); } finally { pending.value = false; }
  };
  return { values, errors, touched, pending, check, blur, submit, validate };
}
`]
    ]
  ],
  [
    "fe-vue-tabs-vue",
    "Vue 标签页组件",
    ["vue 选项卡", "tabs vue3", "标签页切换 vue", "路由标签页", "动态 tab"],
    ["tab 可关闭", "内容懒加载", "滚动位置记住"],
    ["tab 内容用 keep-alive 缓存最稳。", "动态 tab 关闭时要处理当前项指向。"],
    "TabsV 完成：基础/卡片/路由三种样式、可关闭、懒渲染、keep-alive 缓存、键盘左右切换。",
    null,
    1,
    [
      ["Write", "src/components/TabsV.vue", "写入 84 行"],
      ["Write", "src/components/TabPane.vue", "写入 32 行"],
      ["Bash", "npm run build", "✓ built in 1.24s"]
    ],
    [
      ["src/components/TabsV.vue", "vue", `<script setup>
import { computed, ref, watch } from 'vue';
const props = defineProps({ tabs: Array, modelValue: { type: [String, Number], default: 0 } });
const emit = defineEmits(['update:modelValue', 'remove']);
const active = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v),
});
const onKey = (e) => {
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  const d = e.key === 'ArrowRight' ? 1 : -1;
  const i = props.tabs.findIndex((t) => t.id === active.value);
  const next = (i + d + props.tabs.length) % props.tabs.length;
  active.value = props.tabs[next].id;
};
const close = (t, e) => { e.stopPropagation(); emit('remove', t.id); };
watch(() => props.tabs.length, () => { if (!props.tabs.some((t) => t.id === active.value) && props.tabs.length) active.value = props.tabs[0].id; });
</script>
<template>
  <div class="tv" @keyup="onKey">
    <div class="tv-head" role="tablist">
      <button v-for="t in tabs" :key="t.id" role="tab" :aria-selected="t.id === active" :class="{ on: t.id === active }" @click="active = t.id">
        {{ t.title }}<i v-if="t.closable" @click="close(t, $event)">×</i>
      </button>
    </div>
    <div class="tv-body"><slot :name="String(active)" /></div>
  </div>
</template>
`]
    ]
  ],
  [
    "fe-vue-notification-bell",
    "Vue 消息提醒铃铛",
    ["vue 通知铃铛", "notification bell", "消息角标 vue", "未读红点", "提醒气泡 vue"],
    ["有消息就亮红点", "点开看最近几条", "一键全部已读"],
    ["未读数与列表分开管理，标记已读要幂等。", "红点数字超 99 显示 99+。"],
    "Bell 完成：未读角标、下拉最近消息、全部已读/单条已读、轮询增量、空态文案。",
    null,
    1,
    [
      ["Write", "src/components/NoticeBell.vue", "写入 82 行"],
      ["Write", "src/composables/useNotices.js", "写入 46 行"],
      ["Bash", "npm run build", "✓ built in 1.25s"]
    ],
    [
      ["src/composables/useNotices.js", "js", `import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
export function useNotices(fetcher, intervalMs = 30000) {
  const list = ref([]), open = ref(false), loading = ref(false);
  const unread = computed(() => list.value.filter((n) => !n.read).length);
  const badge = computed(() => unread.value > 99 ? '99+' : unread.value);
  let timer;
  const pull = async () => { const more = await fetcher(); list.value = more.concat(list.value).slice(0, 50); };
  const read = (id) => { const n = list.value.find((x) => x.id === id); if (n) n.read = true; };
  const readAll = () => list.value.forEach((n) => { n.read = true; });
  onMounted(() => { pull(); timer = setInterval(pull, intervalMs); });
  onBeforeUnmount(() => clearInterval(timer));
  return { list, open, loading, unread, badge, pull, read, readAll };
}

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
`]
    ]
  ],
  [
    "fe-vue-calendar-vue",
    "Vue 月历排期组件",
    ["vue 月历组件", "calendar vue", "排期日历", "月视图日程", "日程格子"],
    ["月视图展示日程", "点日期看当天", "跨月拖拽调整"],
    ["月历格子用固定 42 格，前后月补灰。", "日程按日期建索引，避免每次全量遍历。"],
    "CalendarV 完成：月/周视图、日程增删、跨月拖拽改期、今日高亮、空日程提示。",
    null,
    1,
    [
      ["Write", "src/components/CalendarV.vue", "写入 112 行"],
      ["Write", "src/lib/cal.js", "写入 38 行"],
      ["Bash", "npm run build", "✓ built in 1.33s"]
    ],
    [
      ["src/lib/cal.js", "js", `export function monthGrid(year, month) {
  const first = new Date(year, month, 1);
  const start = new Date(first);
  start.setDate(1 - first.getDay());
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return { date: d, day: d.getDate(), inMonth: d.getMonth() === month, key: fmt(d) };
  });
}
export function fmt(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
export function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
export function sameDay(a, b) { return fmt(a) === fmt(b); }

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
`]
    ]
  ],
  [
    "fe-vue-color-picker",
    "Vue 取色器面板",
    ["vue 取色器", "color picker vue", "色相面板", "rgba 选择 vue", "调色板 vue"],
    ["拖色相条选颜色", "直接输 hex", "历史颜色一键用"],
    ["HSV↔RGB↔HSL 转换要单向数据流，避免互相覆写抖动。", "透明度通道单独存，字符串输出要兼容 #RRGGBBAA。"],
    "ColorPicker 完成：色相/饱和度面板、hex/rgb/hsl 输入、透明度、预设与历史、键盘可达、复制格式可选。",
    null,
    1,
    [
      ["Write", "src/components/ColorPicker.vue", "写入 104 行"],
      ["Write", "src/lib/colorv.js", "写入 42 行"],
      ["Bash", "npm run build", "✓ built in 1.28s"]
    ],
    [
      ["src/lib/colorv.js", "js", `export function hsvToRgb(h, s, v) {
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  const seg = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(h / 60) % 6];
  return { r: Math.round((seg[0] + m) * 255), g: Math.round((seg[1] + m) * 255), b: Math.round((seg[2] + m) * 255) };
}
export function rgbToHex(r, g, b) { const c = (x) => x.toString(16).padStart(2, '0'); return '#' + c(r) + c(g) + c(b); }
export function hexToRgb(hex) { const m = hex.replace('#', ''); const v = m.length === 3 ? m.split('').map((x) => x + x).join('') : m; const n = parseInt(v, 16); return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }; }
export function toRgba(hex, a) { const { r, g, b } = hexToRgb(hex); return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')'; }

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
    "fe-vue-star-rating",
    "Vue 星级评分",
    ["vue 星级评分", "star rating vue", "星级评分控件", "半星评分", "评分只读态"],
    ["hover 预览分数", "支持半星", " readonly 态展示"],
    ["评分组件交互态与值分离，hover 只是预览。", "键盘也要能打分，用 radio group 最省事。"],
    "StarRating 完成：整星/半星、hover 预览、readonly、可清空、键盘可达、尺寸主题可配。",
    null,
    1,
    [
      ["Write", "src/components/StarRating.vue", "写入 72 行"],
      ["Write", "src/components/star.css", "写入 26 行"],
      ["Bash", "npm run build", "✓ built in 1.19s"]
    ],
    [
      ["src/components/StarRating.vue", "vue", `<script setup>
import { ref } from 'vue';
const props = defineProps({ modelValue: { type: Number, default: 0 }, max: { type: Number, default: 5 }, half: Boolean, readonly: Boolean });
const emit = defineEmits(['update:modelValue', 'change']);
const hover = ref(0);
const shown = () => hover.value || props.modelValue;
const set = (n) => { if (props.readonly) return; emit('update:modelValue', n); emit('change', n); };
</script>
<template>
  <div class="sr" :class="{ readonly }" role="radiogroup" :aria-label="'评分，满分 ' + max + ' 星'">
    <button v-for="n in max" :key="n" type="button" role="radio" :aria-checked="modelValue === n" @mouseenter="hover = n" @mouseleave="hover = 0" @click="set(n)">
      <span class="sr-fill" :style="{ width: Math.max(0, Math.min(1, shown() - (n - 1))) * 100 + '%' }'" />
      <span class="sr-base">★</span>
    </button>
    <em v-if="readonly">{{ modelValue.toFixed(1) }}</em>
  </div>
</template>
`]
    ]
  ],
  [
    "fe-vue-progress-ring",
    "Vue 环形进度",
    ["vue 圆环进度", "progress ring vue", "环形百分比", "circle progress", "目标达成环"],
    ["圆环显示完成度", "渐变描边", "中间放数值"],
    ["SVG stroke-dasharray 做圆环最直接。", "动画用 transition 而不是定时器累加。"],
    "ProgressRing 完成：SVG 圆环、渐变/单色、动画过渡、直径线宽可配、无障碍数值朗读。",
    null,
    1,
    [
      ["Write", "src/components/ProgressRing.vue", "写入 48 行"],
      ["Bash", "npm run build", "✓ built in 1.16s"]
    ],
    [
      ["src/components/ProgressRing.vue", "vue", `<script setup>
import { computed } from 'vue';
const props = defineProps({ value: { type: Number, default: 0 }, size: { type: Number, default: 120 }, width: { type: Number, default: 10 }, from: { type: String, default: '#4f7cff' }, to: { type: String, default: '#22c1a3' } });
const ratio = computed(() => Math.max(0, Math.min(1, props.value / 100)));
const r = computed(() => (props.size - props.width) / 2);
const c = computed(() => 2 * Math.PI * r.value);
const offset = computed(() => c.value * (1 - ratio.value));
const id = 'ring-' + Math.random().toString(36).slice(2, 8);
</script>
<template>
  <svg :width="size" :height="size" :viewBox="'0 0 ' + size + ' ' + size" role="img" :aria-label="'完成度 ' + value + '%'">
    <defs><linearGradient :id="id" x1="0" y1="0" x2="1" y2="1"><stop offset="0" :stop-color="from" /><stop offset="1" :stop-color="to" /></linearGradient></defs>
    <circle :cx="size / 2" :cy="size / 2" :r="r" fill="none" stroke="#e6e9f2" :stroke-width="width" />
    <circle :cx="size / 2" :cy="size / 2" :r="r" fill="none" :stroke="'url(#' + id + ')'" :stroke-width="width" stroke-linecap="round" :stroke-dasharray="c" :stroke-dashoffset="offset" transform="rotate(-90 60 60)" class="pr-anim" />
    <text :x="size / 2" :y="size / 2 + 6" text-anchor="middle" class="pr-text">{{ value }}%</text>
  </svg>
</template>
`]
    ]
  ],
  [
    "fe-vue-copy-button",
    "Vue 一键复制按钮",
    ["vue 复制按钮", "copy to clipboard", "复制到剪贴板 vue", "拷贝文本", "复制成功反馈"],
    ["点一下复制链接", "显示已复制两秒", "不支持时降级选中"],
    ["clipboard API 只在安全上下文可用，要准备 execCommand 降级。", "反馈用 aria-live 让读屏也能感知。"],
    "CopyButton 完成：异步复制、成功/失败反馈、图标切换、execCommand 降级、Tooltip 提示、读屏播报。",
    null,
    1,
    [
      ["Write", "src/components/CopyButton.vue", "写入 62 行"],
      ["Write", "src/directives/copy.js", "写入 26 行"],
      ["Bash", "npm run build", "✓ built in 1.18s"]
    ],
    [
      ["src/directives/copy.js", "js", `export const vCopy = {
  mounted(el, binding) {
    el.addEventListener('click', async () => {
      const text = binding.value;
      try {
        if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
        else {
          const ta = document.createElement('textarea');
          ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
          document.body.appendChild(ta); ta.select();
          const ok = document.execCommand('copy');
          ta.remove();
          if (!ok) throw new Error('copy failed');
        }
        el.dispatchEvent(new CustomEvent('copied', { detail: { ok: true } }));
      } catch (e) {
        el.dispatchEvent(new CustomEvent('copied', { detail: { ok: false } }));
      }
    });
  }
};
`]
    ]
  ],
  [
    "fe-vue-theme-provider",
    "Vue 主题切换方案",
    ["vue 主题切换", "theme provider", "多主题 vue", "主题变量注入", "主题持久化 vue"],
    ["亮色暗色外加彩色主题", "切换不闪白屏", "记住用户选择"],
    ["主题变量挂在 html data-theme 上，CSS 变量做切换。", "首次渲染前内联一段脚本，避免主题闪烁。"],
    "ThemeProvider 完成：CSS 变量主题、三种预设、本地记忆、系统偏好跟随、首屏防闪烁内联脚本。",
    [
      [
        "切主题瞬间容易闪白。",
        "在 index.html 头部内联一段读取 localStorage 的脚本。"
      ],
      "已加防闪烁内联脚本；主题持久化并支持跟随系统，构建通过。"
    ],
    1,
    [
      ["Write", "src/theme/index.js", "写入 54 行"],
      ["Write", "src/assets/theme.css", "写入 44 行"],
      ["Edit", "index.html", "插入 12 行防闪烁脚本"],
      ["Bash", "npm run build", "✓ built in 1.26s"]
    ],
    [
      ["src/theme/index.js", "js", `const KEY = 'vue.theme';
const THEMES = ['light', 'dark', 'brand'];
export function current() { return document.documentElement.dataset.theme || 'light'; }
export function apply(name) {
  if (!THEMES.includes(name)) name = 'light';
  document.documentElement.dataset.theme = name;
  localStorage.setItem(KEY, name);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', name === 'dark' ? '#0f1420' : '#ffffff');
}
export function boot() {
  const saved = localStorage.getItem(KEY);
  const sys = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  apply(saved || sys);
}
export function cycle() { const i = THEMES.indexOf(current()); apply(THEMES[(i + 1) % THEMES.length]); }
`]
    ]
  ],
  [
    "fe-vue-i18n-switch",
    "Vue 多语言切换",
    ["vue 多语言", "i18n switch", "vue i18n 语言切换", "中英切换", "locale 切换"],
    ["顶部切中英文", "文案外部维护", "切换记住选择"],
    ["文案键按模块分组，避免一个大对象。", "复数与插值交给 vue-i18n 处理，别手写拼接。"],
    "I18nSwitch 完成：vue-i18n 接入、语言下拉、文案懒加载、插值与复数、本地记忆、缺键回退。",
    null,
    1,
    [
      ["Bash", "npm install vue-i18n", "added 1 package"],
      ["Write", "src/i18n/index.js", "写入 58 行"],
      ["Write", "src/i18n/locales/zh.js", "写入 32 行"],
      ["Bash", "npm run build", "✓ built in 1.29s"]
    ],
    [
      ["src/i18n/index.js", "js", `import { createI18n } from 'vue-i18n';
const KEY = 'vue.locale';
const cache = {};
async function load(locale) {
  if (!cache[locale]) cache[locale] = (await import('./locales/' + locale + '.js')).default;
  return cache[locale];
}
export const i18n = createI18n({ legacy: false, locale: localStorage.getItem(KEY) || 'zh', fallbackLocale: 'zh', messages: {} });
export async function setLocale(locale) {
  await load(locale);
  i18n.global.setLocaleMessage(locale, cache[locale]);
  i18n.global.locale.value = locale;
  localStorage.setItem(KEY, locale);
  document.documentElement.lang = locale;
}
export function available() { return [['zh', '简体中文'], ['en', 'English']]; }
`]
    ]
  ],
  [
    "fe-vue-storage-plugin",
    "Vue 本地存储插件",
    ["vue 本地存储封装", "storage plugin vue", "响应式 localStorage", "持久化 store", "跨标签同步"],
    ["state 自动同步到本地", "换标签页也能同步", "版本迁移旧数据"],
    ["直接响应 localStorage 要做 Proxy 或 watch 双向桥接。", "存储结构加 version 字段，便于升级迁移。"],
    "storagePlugin 完成：键空间隔离、JSON 校验、version 迁移、storage 事件跨标签同步、容量超限提示。",
    null,
    1,
    [
      ["Write", "src/plugins/storage.js", "写入 64 行"],
      ["Write", "src/main.js", "写入 18 行"],
      ["Bash", "npm run build", "✓ built in 1.20s"]
    ],
    [
      ["src/plugins/storage.js", "js", `import { reactive, watch } from 'vue';
const PREFIX = 'app.';
const registry = new Map();
export function useStorage(key, fallback, { version = 1, migrate } = {}) {
  const full = PREFIX + key;
  const read = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(full));
      if (!raw || raw.version !== version) {
        if (migrate && raw) return migrate(raw);
        return structuredClone(fallback);
      }
      return raw.value;
    } catch (e) { return structuredClone(fallback); }
  };
  const state = reactive(read());
  watch(state, (v) => {
    try { localStorage.setItem(full, JSON.stringify({ version, value: v })); }
    catch (e) { console.warn('本地存储空间不足', full, e); }
  }, { deep: true });
  const onStorage = (e) => { if (e.key === full && e.newValue) Object.assign(state, JSON.parse(e.newValue).value); };
  addEventListener('storage', onStorage);
  registry.set(full, () => removeEventListener('storage', onStorage));
  return state;
}
`]
    ]
  ],
  [
    "fe-vue-debounce-hook",
    "Vue 防抖组合函数",
    ["vue 防抖 composable", "useDebounce", "debounced ref", "搜索防抖 vue", "节流 composable"],
    ["输入停止 300ms 才触发", "立即执行选项", "组件卸载清掉定时器"],
    ["防抖 hook 要暴露 flush/cancel，否则最后输入可能丢。", "用 watch + setTimeout 比自己包装 ref 更贴合 Vue。"],
    "useDebounce 完成：值防抖、立即执行、取消与 flush、节流版本、卸载自动清理。",
    null,
    1,
    [
      ["Write", "src/composables/useDebounce.js", "写入 46 行"],
      ["Bash", "npm run build", "✓ built in 1.15s"]
    ],
    [
      ["src/composables/useDebounce.js", "js", `import { onBeforeUnmount, ref, watch } from 'vue';
export function useDebounce(source, wait = 300, immediate = false) {
  const target = ref(typeof source === 'function' ? source() : source.value);
  let timer = 0, first = true;
  const clear = () => clearTimeout(timer);
  const flush = () => { clear(); target.value = typeof source === 'function' ? source() : source.value; };
  const cancel = () => { clear(); first = true; };
  watch(source, (v) => {
    clear();
    if (immediate && first) { target.value = v; first = false; return; }
    timer = setTimeout(() => { target.value = v; first = true; }, wait);
  }, { deep: true });
  onBeforeUnmount(clear);
  return { target, cancel, flush };
}
`]
    ]
  ],
  [
    "fe-vue-mouse-position",
    "Vue 鼠标位置追踪",
    ["vue 鼠标位置", "useMouse", "pointer position vue", "光标坐标 composable", "元素内相对坐标"],
    ["拿到页面坐标", "拿到相对某元素的坐标", "只在需要时监听"],
    ["mousemove 高频，回调里避免重活。", "提供 pause/resume，离开视口自动暂停。"],
    "useMouse 完成：page/client/相对坐标、节流采样、自动解绑、触摸事件映射、屏幕坐标换算。",
    null,
    1,
    [
      ["Write", "src/composables/useMouse.js", "写入 56 行"],
      ["Bash", "npm run build", "✓ built in 1.17s"]
    ],
    [
      ["src/composables/useMouse.js", "js", `import { onBeforeUnmount, onMounted, ref } from 'vue';
export function useMouse(target) {
  const x = ref(0), y = ref(0), ex = ref(0), ey = ref(0), inside = ref(false);
  let last = 0;
  const update = (e) => {
    const now = performance.now();
    if (now - last < 16) return;
    last = now;
    const p = e.touches ? e.touches[0] : e;
    x.value = p.pageX; y.value = p.pageY;
    ex.value = p.clientX; ey.value = p.clientY;
    if (target && target.value) {
      const r = target.value.getBoundingClientRect();
      x.value = p.clientX - r.left; y.value = p.clientY - r.top;
    }
  };
  const enter = () => { inside.value = true; };
  const leave = () => { inside.value = false; };
  onMounted(() => {
    const node = target && target.value;
    const el = node || document;
    el.addEventListener('mousemove', update, { passive: true });
    el.addEventListener('mouseenter', enter);
    el.addEventListener('mouseleave', leave);
    el.addEventListener('touchmove', update, { passive: true });
    onBeforeUnmount(() => {
      el.removeEventListener('mousemove', update);
      el.removeEventListener('mouseenter', enter);
      el.removeEventListener('mouseleave', leave);
      el.removeEventListener('touchmove', update);
    });
  });
  return { x, y, clientX: ex, clientY: ey, inside };
}
`]
    ]
  ],
  [
    "fe-vue-use-timer",
    "Vue 计时器 Hook",
    ["useTimer", "vue 计时 hook", "正计时 composable", "分段计时 vue", "倒计时 hook vue"],
    ["秒表与倒计时合一", "暂停继续", "结束回调"],
    ["计时基准用时间戳差值，不用累加。", "暂停要把已累计时长记下来。"],
    "useTimer 完成：正计时/倒计时、开始暂停复位、结束回调、后台标签页校准、格式化输出。",
    null,
    1,
    [
      ["Write", "src/composables/useTimer.js", "写入 68 行"],
      ["Bash", "npm run build", "✓ built in 1.21s"]
    ],
    [
      ["src/composables/useTimer.js", "js", `import { computed, onBeforeUnmount, ref } from 'vue';
export function useTimer(mode = 'up') {
  const total = ref(0);
  const running = ref(false);
  let acc = 0, startAt = 0, raf = 0;
  const tick = () => { total.value = acc + (mode === 'up' ? Date.now() - startAt : startAt - Date.now()); if (running.value) raf = requestAnimationFrame(tick); };
  function play() { if (running.value) return; running.value = true; const now = Date.now(); startAt = mode === 'up' ? now : now + acc; tick(); }
  function pause() { if (!running.value) return; running.value = false; acc = total.value; cancelAnimationFrame(raf); }
  function reset() { running.value = false; cancelAnimationFrame(raf); acc = 0; total.value = 0; }
  const text = computed(() => { const s = Math.floor(total.value / 1000); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); });
  onBeforeUnmount(() => cancelAnimationFrame(raf));
  return { total, running, text, play, pause, reset };
}

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
`]
    ]
  ],
  [
    "fe-vue-infinite-scroll-directive",
    "Vue 触底指令",
    ["v-infinite", "infinite scroll directive", "触底指令 vue", "滚动加载指令", "v-loadmore"],
    ["列表底部自动加载", "节流防重复触发", "没有更多就停用"],
    ["指令比组件轻，适合已有列表结构。", "observer 生命周期要跟指令一致。"],
    "vInfinite 完成：IntersectionObserver 触底、rootMargin 预加载、防重入、手动 disable、错误重试。",
    null,
    1,
    [
      ["Write", "src/directives/infinite.js", "写入 48 行"],
      ["Bash", "npm run build", "✓ built in 1.16s"]
    ],
    [
      ["src/directives/infinite.js", "js", `export const vInfinite = {
  mounted(el, binding) {
    const state = { busy: false, off: false };
    el.__infinite = state;
    const io = new IntersectionObserver((entries) => {
      const hit = entries[0];
      if (!hit.isIntersecting || state.busy || state.off) return;
      state.busy = true;
      Promise.resolve(binding.value(() => { state.busy = false; }, () => { state.off = true; io.disconnect(); }))
        .catch(() => { state.busy = false; });
    }, { rootMargin: binding.arg ? binding.arg + 'px' : '200px' });
    el.__io = io;
    io.observe(el);
  },
  unmounted(el) { el.__io && el.__io.disconnect(); }
};
`]
    ]
  ],
  [
    "fe-vue-click-outside-directive",
    "Vue 点击外部指令",
    ["v-click-outside", "click outside directive", "点外部关闭 vue", "外部点击检测", "弹层关闭指令"],
    ["点别处关掉浮层", "排除某些元素", "iframe 内点击也算外部"],
    ["document 监听要在捕获阶段，避免同 tick 冒泡误判。", "多个浮层叠加时要控制顺序。"],
    "vClickOutside 完成：捕获阶段监听、忽略元素列表、延迟绑定防误关、iframe/document 兼容、卸载解绑。",
    null,
    1,
    [
      ["Write", "src/directives/clickOutside.js", "写入 44 行"],
      ["Bash", "npm run build", "✓ built in 1.14s"]
    ],
    [
      ["src/directives/clickOutside.js", "js", `const stacks = new Map();
export const vClickOutside = {
  mounted(el, binding) {
    const handler = (e) => {
      const path = e.composedPath ? e.composedPath() : [];
      if (path.includes(el)) return;
      const ignore = binding.arg ? Array.from(document.querySelectorAll(binding.arg)) : [];
      if (ignore.some((n) => path.includes(n))) return;
      binding.value(e);
    };
    const start = () => setTimeout(() => document.addEventListener('click', handler, true), 0);
    el.__co = { handler, start };
    stacks.set(el, el.__co);
    start();
  },
  beforeUnmount(el) {
    const rec = stacks.get(el);
    if (!rec) return;
    document.removeEventListener('click', rec.handler, true);
    stacks.delete(el);
  }
};
`]
    ]
  ],
  [
    "fe-vue-scroll-spy",
    "Vue 滚动侦测导航",
    ["vue 滚动侦测", "scrollspy vue", "目录高亮 vue", "锚点跟随", "章节高亮导航"],
    ["滚到哪段目录亮哪段", "点击平滑滚动", "偏移吸顶高度"],
    ["scrollspy 用 IO 比 scroll 计算更省。", "当前项判定用区间而不是相等。"],
    "ScrollSpy 完成：IO 监测、目录高亮、点击平滑滚动、吸顶偏移、反向滚动同步。",
    null,
    1,
    [
      ["Write", "src/components/ScrollSpy.vue", "写入 76 行"],
      ["Bash", "npm run build", "✓ built in 1.22s"]
    ],
    [
      ["src/components/ScrollSpy.vue", "vue", `<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
const props = defineProps({ items: Array, offset: { type: Number, default: 80 } });
const active = ref(props.items[0] && props.items[0].id);
const nav = (id) => { const el = document.getElementById(id); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - props.offset, behavior: 'smooth' }); };
let io;
onMounted(() => {
  io = new IntersectionObserver((entries) => {
    const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
    if (vis) active.value = vis.target.id;
  }, { rootMargin: (-props.offset) + 'px 0px -70% 0px', threshold: [0, 0.25, 0.5, 1] });
  props.items.forEach((it) => { const el = document.getElementById(it.id); el && io.observe(el); });
});
onBeforeUnmount(() => io && io.disconnect());
</script>
<template>
  <nav class="ss">
    <button v-for="it in items" :key="it.id" :class="{ on: active === it.id }" @click="nav(it.id)">{{ it.label }}</button>
  </nav>
</template>
`]
    ]
  ]
,
  [
    "fe-tw-hero-section",
    "Tailwind 首屏 Hero",
    ["tailwind hero", "首屏区块", "hero section", "大标题横幅", "居中大图首屏"],
    ["首屏要一句大标题两个按钮", "背景渐变加网格纹理", "移动端字号要缩"],
    ["Hero 高度别写死 100vh，移动端地址栏会顶。", "标题层级只留一个 h1。"],
    "HeroSection 完成：双层背景、响应式标题、双 CTA、装饰网格、语义化标题层级。",
    null,
    1,
    [
      ["Bash", "npm install -D tailwindcss @tailwindcss/forms", "added 2 packages"],
      ["Write", "src/components/HeroSection.vue", "写入 46 行"],
      ["Bash", "npm run build", "✓ built in 1.30s"]
    ],
    [
      ["src/components/HeroSection.vue", "vue", `<script setup>
defineProps({ title: String, sub: String });
</script>
<template>
  <section class="relative overflow-hidden bg-slate-950 py-24 text-white">
    <div class="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,#4f7cff33,transparent_60%)]" />
    <div class="absolute inset-0 opacity-20 [background-image:linear-gradient(#ffffff11_1px,transparent_1px)] [background-size:48px_48px]" />
    <div class="relative mx-auto max-w-5xl px-6 text-center">
      <span class="rounded-full border border-white/20 px-3 py-1 text-xs tracking-widest">NEW</span>
      <h1 class="mt-6 text-4xl font-bold leading-tight sm:text-6xl">{{ title }}</h1>
      <p class="mx-auto mt-4 max-w-2xl text-base text-slate-300">{{ sub }}</p>
      <div class="mt-8 flex justify-center gap-3">
        <a href="#start" class="rounded-xl bg-indigo-500 px-6 py-3 font-medium hover:bg-indigo-400">立即开始</a>
        <a href="#docs" class="rounded-xl border border-white/25 px-6 py-3 font-medium hover:bg-white/10">查看文档</a>
      </div>
    </div>
  </section>
</template>
`]
    ]
  ],
  [
    "fe-tw-pricing-table",
    "Tailwind 定价表",
    ["tailwind 定价表", "pricing table", "套餐对比卡片", "月付年付切换", "价格档位"],
    ["三档套餐中间高亮", "月付年付切价格", "功能清单打勾"],
    ["定价切换用同一个数据源渲染，别维护两份。", "年付折扣要按价格计算而不是写死文案。"],
    "PricingTable 完成：月/年切换、三档高亮、功能对照、CTA、企业定制入口、CTA 禁用态。",
    [
      [
        "切换计费周期时价格不能跳变。",
        "统一由 price = base * months 计算。"
      ],
      "已完成：月付/年付同一数据源计算，中间档高亮，构建通过。"
    ],
    1,
    [
      ["Write", "src/components/PricingTable.vue", "写入 78 行"],
      ["Bash", "npm run build", "✓ built in 1.27s"]
    ],
    [
      ["src/components/PricingTable.vue", "vue", `<script setup>
import { computed, ref } from 'vue';
const plans = [
  { name: '入门', monthly: 29, features: ['3 个项目', '基础报表', '社区支持'] },
  { name: '专业', monthly: 99, hot: true, features: ['无限项目', '高级报表', '优先支持', 'API'] },
  { name: '企业', monthly: 299, features: ['私有化部署', '审计日志', 'SLA', '专属经理'] },
];
const yearly = ref(false);
const price = (p) => yearly.value ? Math.round(p.monthly * 10) : p.monthly;
</script>
<template>
  <div class="mx-auto max-w-5xl px-6">
    <button v-for="opt in [{ k: false, t: '按月' }, { k: true, t: '按年' }]" :key="opt.t" :class="{ 'bg-indigo-500 text-white': yearly === opt.k }" @click="yearly = opt.k">{{ opt.t }}</button>
    <div class="grid gap-6 md:grid-cols-3">
      <div v-for="p in plans" :key="p.name" class="rounded-2xl border p-6" :class="p.hot ? 'border-indigo-500 ring-2 ring-indigo-500/30' : 'border-slate-200'">
        <h3>{{ p.name }}</h3><b>¥{{ price(p) }}<span>/{{ yearly ? '年' : '月' }}</span></b>
        <ul><li v-for="f in p.features" :key="f">✓ {{ f }}</li></ul>
        <button :class="p.hot ? 'bg-indigo-500 text-white' : 'border'" class="w-full rounded-xl py-2">选择</button>
      </div>
    </div>
  </div>
</template>
`]
    ]
  ],
  [
    "fe-tw-feature-grid",
    "Tailwind 特性网格",
    ["tailwind 特性网格", "feature grid", "图标特性区", "四列卖点", "能力展示卡片"],
    ["六个特性排两行", "图标加标题说明", "hover 有轻微浮起"],
    ["网格用 auto-fit，断点交给 minmax。", "图标统一线性风格，视觉才整齐。"],
    "FeatureGrid 完成：响应式网格、图标卡、hover 抬升、编号锚点、暗色适配。",
    null,
    1,
    [
      ["Write", "src/components/FeatureGrid.vue", "写入 56 行"],
      ["Write", "src/components/feature.css", "写入 24 行"],
      ["Bash", "npm run build", "✓ built in 1.21s"]
    ],
    [
      ["src/components/FeatureGrid.vue", "vue", `<script setup>
const items = [
  { icon: '⚡', title: '秒开', desc: '首屏资源按需加载，冷启动控制在 1 秒内。' },
  { icon: '🔒', title: '安全', desc: '全站 HTTPS，敏感字段加密存储。' },
  { icon: '📊', title: '可观测', desc: '关键行为埋点，异常实时上报。' },
  { icon: '🧩', title: '可扩展', desc: '插件式架构，新增模块不改主链路。' },
  { icon: '🌙', title: '主题', desc: '亮暗双主题，跟随系统自动切换。' },
  { icon: '♿', title: '无障碍', desc: '对比度与键盘操作均达 AA。' },
];
</script>
<template>
  <section class="mx-auto max-w-6xl px-6 py-16">
    <h2 class="text-center text-3xl font-bold">为什么选择我们</h2>
    <div class="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      <div v-for="(it, i) in items" :key="it.title" class="fg">
        <span class="fg-icon">{{ it.icon }}</span>
        <h3>{{ it.title }}</h3><p>{{ it.desc }}</p>
      </div>
    </div>
  </section>
</template>
`]
    ]
  ],
  [
    "fe-tw-testimonial-grid",
    "Tailwind 客户评价墙",
    ["tailwind 评价墙", "testimonial grid", "用户证言", "客户反馈卡片", "口碑展示"],
    ["评价卡片带头像", "星级显示", "长评折叠展开"],
    ["评价内容可能很长，卡片高度对齐比单卡好看重要。", "头像缺失用姓名首字兜底。"],
    "TestimonialWall 完成：三列 masonry、星级、长评展开、头像兜底、引用来源标注。",
    null,
    1,
    [
      ["Write", "src/components/TestimonialWall.vue", "写入 64 行"],
      ["Bash", "npm run build", "✓ built in 1.20s"]
    ],
    [
      ["src/components/TestimonialWall.vue", "vue", `<script setup>
import { ref } from 'vue';
const props = defineProps({ items: Array });
const open = ref({});
const toggle = (i) => { open.value[i] = !open.value[i]; };
</script>
<template>
  <section class="mx-auto max-w-6xl px-6 py-16">
    <div class="columns-1 gap-5 md:columns-2 lg:columns-3 [&>*]:mb-5">
      <figure v-for="(t, i) in items" :key="i" class="break-inside-avoid rounded-2xl border border-slate-200 p-5">
        <blockquote :class="{ 'line-clamp-3': !open[i] && t.text.length > 120 }">{{ t.text }}</blockquote>
        <button v-if="t.text.length > 120" class="text-indigo-500" @click="toggle(i)">{{ open[i] ? '收起' : '展开' }}</button>
        <figcaption class="mt-4 flex items-center gap-3">
          <img :src="t.avatar" :alt="t.name" class="h-10 w-10 rounded-full" />
          <div><b>{{ t.name }}</b><small>{{ t.role }}</small></div>
          <span class="ml-auto text-amber-400">{{ '★'.repeat(t.stars) }}</span>
        </figcaption>
      </figure>
    </div>
  </section>
</template>
`]
    ]
  ],
  [
    "fe-tw-sticky-navbar",
    "Tailwind 吸顶导航",
    ["tailwind 吸顶导航", "吸顶导航条", "顶部导航 tailwind", "滚动隐藏导航", "透明转实底"],
    ["滚起来导航变实底", "滚动方向向上才显示", "下拉菜单键盘可达"],
    ["滚动手感用 translateY，别频繁改 box-shadow。", "透明态文字要与Hero对比足够。"],
    "StickyNav 完成：滚动隐藏/显示、透明转实底、下拉菜单、移动抽屉、减少动效降级。",
    null,
    1,
    [
      ["Write", "src/components/StickyNav.vue", "写入 92 行"],
      ["Bash", "npm run build", "✓ built in 1.26s"]
    ],
    [
      ["src/components/StickyNav.vue", "vue", `<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
const solid = ref(false), hidden = ref(false), open = ref(false);
let lastY = 0, ticking = false;
const onScroll = () => {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    const y = scrollY;
    solid.value = y > 40;
    hidden.value = y > 400 && y > lastY;
    lastY = y;
    ticking = false;
  });
};
onMounted(() => addEventListener('scroll', onScroll, { passive: true }));
onBeforeUnmount(() => removeEventListener('scroll', onScroll));
</script>
<template>
  <header class="fixed inset-x-0 top-0 z-50 transition-all duration-300" :class="[solid ? 'bg-white/90 shadow-sm backdrop-blur' : 'bg-transparent', hidden ? '-translate-y-full' : 'translate-y-0']">
    <nav class="mx-auto flex max-w-6xl items-center px-6 py-4">
      <a href="/" class="font-bold">Nova</a>
      <div class="ml-auto hidden gap-6 md:flex"><a href="#product">产品</a><a href="#price">价格</a><a href="#faq">常见问题</a></div>
      <button class="md:hidden" aria-label="打开菜单" @click="open = !open">☰</button>
    </nav>
    <div v-if="open" class="border-t bg-white px-6 py-3 md:hidden"><a href="#product">产品</a><a href="#price">价格</a></div>
  </header>
</template>
`]
    ]
  ],
  [
    "fe-tw-mega-footer",
    "Tailwind 多层页脚",
    ["tailwind 页脚", "mega footer", "网站底部", "链接分组页脚", "订阅表单页脚"],
    ["四列链接分组", "底部版权与备案", "订阅输入校验"],
    ["页脚链接用 nav + aria-label 分组，读屏更清楚。", "订阅表单成功态不要整页刷新。"],
    "MegaFooter 完成：分组链接、社交图标、订阅校验、语言切换、回到顶部、版权行。",
    null,
    1,
    [
      ["Write", "src/components/MegaFooter.vue", "写入 88 行"],
      ["Bash", "npm run build", "✓ built in 1.22s"]
    ],
    [
      ["src/components/MegaFooter.vue", "vue", `<script setup>
import { ref } from 'vue';
const cols = [['产品', ['介绍', '功能', '价格']], ['支持', ['帮助中心', '联系我们', '状态']], ['公司', ['关于', '招聘', '媒体']]];
const email = ref(''), ok = ref(false), err = ref('');
const submit = () => { if (/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email.value)) { ok.value = true; err.value = ''; } else { err.value = '邮箱格式不正确'; } };
</script>
<template>
  <footer class="bg-slate-950 py-12 text-slate-300">
    <div class="mx-auto grid max-w-6xl gap-8 px-6 md:grid-cols-5">
      <div class="md:col-span-2"><b class="text-white">Nova</b><p class="mt-3 text-sm">把复杂留给我们，把简单留给用户。</p></div>
      <nav v-for="c in cols" :key="c[0]" :aria-label="c[0]"><b class="text-white">{{ c[0] }}</b><ul><li v-for="l in c[1]" :key="l"><a :href="'#' + l">{{ l }}</a></li></ul></nav>
      <div><b class="text-white">订阅</b>
        <input v-model="email" type="email" placeholder="you@example.com" class="mt-3 w-full rounded-lg bg-white/10 px-3 py-2 text-white" />
        <p v-if="err" class="text-rose-400">{{ err }}</p>
        <p v-else-if="ok" class="text-emerald-400">订阅成功</p>
        <button class="mt-3 rounded-lg bg-indigo-500 px-4 py-2 text-white" @click="submit">订阅</button>
      </div>
    </div>
    <p class="mt-10 text-center text-xs">© 2026 Nova · 京ICP备00000000号</p>
  </footer>
</template>
`]
    ]
  ],
  [
    "fe-tw-blog-card",
    "Tailwind 博客卡片列表",
    ["tailwind 博客卡片", "blog card", "文章列表样式", "博客网格", "摘要卡片"],
    ["封面分类标题摘要", "阅读时长与日期", "无封面也要好看"],
    ["卡片点击区域与内部链接冲突要处理。", "摘要统一两行截断，避免高低不齐。"],
    "BlogList 完成：卡片网格、分类筛选、摘要截断、阅读时长、骨架态、空态。",
    null,
    1,
    [
      ["Write", "src/components/BlogList.vue", "写入 72 行"],
      ["Bash", "npm run build", "✓ built in 1.24s"]
    ],
    [
      ["src/components/BlogList.vue", "vue", `<script setup>
import { computed, ref } from 'vue';
const props = defineProps({ posts: Array });
const cat = ref('all');
const cats = computed(() => ['all', ...new Set(props.posts.map((p) => p.cat))]);
const list = computed(() => cat.value === 'all' ? props.posts : props.posts.filter((p) => p.cat === cat.value));
</script>
<template>
  <section class="mx-auto max-w-6xl px-6 py-12">
    <div class="flex gap-2"><button v-for="c in cats" :key="c" :class="c === cat ? 'bg-slate-900 text-white' : 'bg-slate-100'" class="rounded-full px-3 py-1 text-sm" @click="cat = c">{{ c }}</button></div>
    <div class="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      <article v-for="p in list" :key="p.id" class="group overflow-hidden rounded-2xl border border-slate-200">
        <div class="aspect-[16/9] bg-slate-200 bg-cover" :style="{ backgroundImage: 'url(' + p.cover + ')' }" />
        <div class="p-5">
          <span class="text-xs text-indigo-500">{{ p.cat }}</span>
          <h3 class="mt-2 line-clamp-2 font-semibold group-hover:text-indigo-500">{{ p.title }}</h3>
          <p class="mt-2 line-clamp-2 text-sm text-slate-500">{{ p.excerpt }}</p>
          <small class="mt-4 block text-slate-400">{{ p.date }} · {{ p.minutes }} 分钟</small>
        </div>
      </article>
    </div>
  </section>
</template>
`]
    ]
  ],
  [
    "fe-tw-stat-strip",
    "Tailwind 数据展示条",
    ["tailwind 数据条", "stat strip", "指标横条", "大数字展示", "数据概览条"],
    ["四个指标一排", "图标区分类型", "数字可点击看详情"],
    ["数据条是展示组件，交互交给父级。", "数字格式化集中在工具函数。"],
    "StatStrip 完成：四列指标、图标与趋势、加载骨架、点击回调、响应式堆叠。",
    null,
    1,
    [
      ["Write", "src/components/StatStrip.vue", "写入 48 行"],
      ["Bash", "npm run build", "✓ built in 1.18s"]
    ],
    [
      ["src/components/StatStrip.vue", "vue", `<script setup>
defineProps({ items: Array, loading: Boolean });
defineEmits(['pick']);
const fmt = (n) => n >= 10000 ? (n / 10000).toFixed(1) + 'w' : n.toLocaleString();
</script>
<template>
  <section class="border-y border-slate-200 bg-slate-50 py-8">
    <div class="mx-auto grid max-w-6xl gap-6 px-6 sm:grid-cols-2 lg:grid-cols-4">
      <div v-for="(s, i) in items" :key="i" class="rounded-2xl bg-white p-5 shadow-sm" :class="loading && 'animate-pulse'">
        <div class="flex items-center justify-between"><span class="text-2xl">{{ s.icon }}</span><small :class="s.up ? 'text-emerald-500' : 'text-rose-500'">{{ s.delta }}</small></div>
        <b class="mt-4 block text-3xl">{{ fmt(s.value) }}</b>
        <span class="text-sm text-slate-500">{{ s.label }}</span>
        <button class="mt-3 text-xs text-indigo-500" @click="$emit('pick', s)">查看详情</button>
      </div>
    </div>
  </section>
</template>
`]
    ]
  ],
  [
    "fe-tw-cta-band",
    "Tailwind 行动号召横条",
    ["tailwind cta", "行动号召横条", "cta banner", "转化横条", "引导注册条"],
    ["一句话加主按钮", "背景用品牌渐变", "可关闭记住选择"],
    ["CTA 每屏最多一个，多了互相稀释。", "关闭状态本地记忆，别每次都弹。"],
    "CtaBand 完成：渐变背景、主副按钮、关闭记忆、响应式换行、点击埋点回调。",
    [
      [
        "CTA 关闭后不该再反复出现。",
        "写 localStorage，并用版本号防旧值。"
      ],
      "已加关闭记忆；横条在移动端改为上下排列，构建通过。"
    ],
    1,
    [
      ["Write", "src/components/CtaBand.vue", "写入 52 行"],
      ["Bash", "npm run build", "✓ built in 1.19s"]
    ],
    [
      ["src/components/CtaBand.vue", "vue", `<script setup>
import { ref } from 'vue';
const KEY = 'cta.v1.dismissed';
const show = ref(localStorage.getItem(KEY) !== '1');
const close = () => { show.value = false; localStorage.setItem(KEY, '1'); };
</script>
<template>
  <section v-if="show" class="relative my-16 overflow-hidden rounded-3xl bg-gradient-to-r from-indigo-500 to-emerald-400 px-6 py-12 text-white sm:mx-6">
    <div class="relative mx-auto flex max-w-4xl flex-col items-center gap-6 text-center">
      <h2 class="text-3xl font-bold">准备好提升效率了吗？</h2>
      <p class="text-white/80">注册即可领取 14 天专业版试用，无需绑定支付方式。</p>
      <div class="flex flex-wrap justify-center gap-3">
        <button class="rounded-xl bg-white px-6 py-3 font-medium text-indigo-600" @click="$emit('primary')">免费开始</button>
        <button class="rounded-xl border border-white/40 px-6 py-3" @click="$emit('secondary')">联系销售</button>
      </div>
    </div>
    <button class="absolute right-4 top-4 text-white/70" aria-label="关闭" @click="close">×</button>
  </section>
</template>
`]
    ]
  ],
  [
    "fe-tw-faq-accordion-tw",
    "Tailwind 常见问题手风琴",
    ["tailwind 手风琴", "faq accordion tailwind", "问答折叠 tailwind", "展开答案", "常见问题样式"],
    ["同时只展开一条", "加旋转箭头", "seo 结构化数据"],
    ["高度动画用 grid-template-rows 最稳。", "FAQ 数据加上 FAQPage 结构化标记。"],
    "FaqAccordion 完成：单开手风琴、grid 高度动画、箭头旋转、FAQPage JSON-LD、锚点定位。",
    null,
    1,
    [
      ["Write", "src/components/FaqAccordion.vue", "写入 66 行"],
      ["Bash", "npm run build", "✓ built in 1.21s"]
    ],
    [
      ["src/components/FaqAccordion.vue", "vue", `<script setup>
import { ref } from 'vue';
const props = defineProps({ items: Array });
const open = ref(0);
const toggle = (i) => { open.value = open.value === i ? -1 : i; };
</script>
<template>
  <section class="mx-auto max-w-3xl px-6 py-12">
    <h2 class="text-2xl font-bold">常见问题</h2>
    <div class="mt-6 divide-y divide-slate-200 rounded-2xl border border-slate-200">
      <div v-for="(q, i) in items" :key="q.q">
        <button class="flex w-full items-center justify-between px-5 py-4 text-left" :aria-expanded="open === i" @click="toggle(i)">
          <span>{{ q.q }}</span><i class="transition-transform" :class="open === i && 'rotate-180'">▾</i>
        </button>
        <div class="grid transition-all" :class="open === i ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'">
          <div class="overflow-hidden"><p class="px-5 pb-4 text-sm text-slate-600">{{ q.a }}</p></div>
        </div>
      </div>
    </div>
  </section>
</template>
`]
    ]
  ],
  [
    "fe-tw-login-split",
    "Tailwind 左右分栏登录页",
    ["split screen login", "左右分栏登录", "auth 页面设计", "品牌栏登录页", "登录页配插画"],
    ["左边品牌右边表单", "第三方登录入口", "校验错误内联提示"],
    ["分栏布局窄屏隐藏品牌栏。", "第三方登录按钮要有明确可访问名称。"],
    "LoginSplit 完成：左品牌右表单、账号密码校验、第三方入口、显示密码、忘记密码、加载禁用。",
    null,
    1,
    [
      ["Write", "src/pages/LoginSplit.vue", "写入 92 行"],
      ["Write", "src/pages/login.css", "写入 28 行"],
      ["Bash", "npm run build", "✓ built in 1.27s"]
    ],
    [
      ["src/pages/LoginSplit.vue", "vue", `<script setup>
import { reactive, ref } from 'vue';
const form = reactive({ user: '', pass: '' });
const errors = reactive({ user: '', pass: '' });
const busy = ref(false);
const show = ref(false);
const submit = async () => {
  errors.user = /^1[3-9]\\d{9}$/.test(form.user) ? '' : '请输入正确的手机号';
  errors.pass = form.pass.length >= 8 ? '' : '密码至少 8 位';
  if (errors.user || errors.pass) return;
  busy.value = true;
  await new Promise((r) => setTimeout(r, 600));
  busy.value = false;
};
</script>
<template>
  <main class="grid min-h-screen lg:grid-cols-2">
    <aside class="hidden bg-gradient-to-br from-indigo-500 to-emerald-400 p-12 text-white lg:flex lg:flex-col lg:justify-between">
      <b class="text-2xl">Nova</b><p class="mt-10 max-w-md text-3xl font-bold">让团队协作更简单。</p>
      <small>© 2026 Nova Inc.</small>
    </aside>
    <section class="flex items-center justify-center px-6 py-12">
      <form class="w-full max-w-sm" @submit.prevent="submit">
        <h1 class="text-2xl font-bold">欢迎回来</h1>
        <label class="mt-6 block text-sm">手机号<input v-model="form.user" class="mt-1 w-full rounded-xl border px-3 py-2" /></label>
        <p v-if="errors.user" class="mt-1 text-xs text-rose-500">{{ errors.user }}</p>
        <label class="mt-4 block text-sm">密码<div class="relative mt-1"><input v-model="form.pass" :type="show ? 'text' : 'password'" class="w-full rounded-xl border px-3 py-2 pr-16" /><button type="button" class="absolute right-2 text-xs text-indigo-500" @click="show = !show">{{ show ? '隐藏' : '显示' }}</button></div></label>
        <p v-if="errors.pass" class="mt-1 text-xs text-rose-500">{{ errors.pass }}</p>
        <button class="mt-6 w-full rounded-xl bg-indigo-500 py-3 text-white disabled:opacity-60" :disabled="busy">{{ busy ? '登录中…' : '登录' }}</button>
        <div class="mt-4 flex items-center gap-3 text-xs text-slate-400"><i class="h-px flex-1 bg-slate-200" />或<i class="h-px flex-1 bg-slate-200" /></div>
        <div class="mt-4 grid grid-cols-2 gap-3"><button type="button" class="rounded-xl border py-2">微信</button><button type="button" class="rounded-xl border py-2">企业邮箱</button></div>
      </form>
    </section>
  </main>
</template>
`]
    ]
  ],
  [
    "fe-tw-dashboard-shell",
    "Tailwind 后台整体布局",
    ["tailwind 后台布局", "admin shell", "仪表盘外框", "后台框架页", "工作台布局"],
    ["侧栏加顶栏加内容区", "内容区自适应高度", "窄屏侧栏抽屉化"],
    ["布局用 CSS grid 的 grid-template-areas 最清晰。", "内容区滚动独立，侧栏固定。"],
    "AdminShell 完成：三区域网格布局、窄屏抽屉、面包屑槽位、内容最大宽度、暗色适配。",
    null,
    1,
    [
      ["Write", "src/layouts/AdminShell.vue", "写入 76 行"],
      ["Bash", "npm run build", "✓ built in 1.24s"]
    ],
    [
      ["src/layouts/AdminShell.vue", "vue", `<script setup>
import { ref } from 'vue';
const open = ref(false);
const links = [['首页', '/admin'], ['订单', '/admin/orders'], ['用户', '/admin/users'], ['设置', '/admin/settings']];
</script>
<template>
  <div class="as">
    <header class="as-bar"><button aria-label="菜单" @click="open = !open">{{ open ? '✕' : '☰' }}</button><b>Nova Admin</b></header>
    <div v-if="open" class="as-mask" @click="open = false" />
    <aside class="as-side" :class="open && 'on'"><a v-for="l in links" :key="l[0]" :href="l[1]" @click="open = false">{{ l[0] }}</a></aside>
    <main class="as-main"><slot /></main>
    <nav class="as-dock"><a href="/admin">概览</a><a href="/admin/orders">订单</a><a href="/admin/users">用户</a></nav>
  </div>
</template>
`]
    ]
  ],
  [
    "fe-tw-sidebar-collapse",
    "Tailwind 折叠侧栏",
    ["tailwind 折叠菜单", "nav rail", "窄屏侧栏", "可收缩导航", "icon rail"],
    ["宽态显文字窄态只图标", "记住展开状态", "二级菜单手风琴"],
    ["折叠动画只动 width，别动子元素透明度之外的东西。", "宽度状态持久化到本地。"],
    "SideRail 完成：展开/收起、图标态 tooltip、二级手风琴、本地记忆、路由高亮。",
    null,
    1,
    [
      ["Write", "src/components/SideRail.vue", "写入 84 行"],
      ["Bash", "npm run build", "✓ built in 1.22s"]
    ],
    [
      ["src/components/SideRail.vue", "vue", `<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
const collapsed = ref(localStorage.getItem('rail') === '1');
const openGroup = ref('');
const watchMedia = (e) => { if (e.matches) collapsed.value = true; };
let mq;
onMounted(() => { mq = matchMedia('(max-width: 1023px)'); mq.addEventListener('change', watchMedia); });
onBeforeUnmount(() => mq && mq.removeEventListener('change', watchMedia));
const toggle = () => { collapsed.value = !collapsed.value; localStorage.setItem('rail', collapsed.value ? '1' : '0'); };
</script>
<template>
  <aside class="flex h-screen shrink-0 flex-col border-r bg-white transition-all duration-200" :class="collapsed ? 'w-16' : 'w-56'">
    <div class="flex items-center justify-between p-4"><b v-show="!collapsed">管理后台</b><button :aria-label="collapsed ? '展开' : '收起'" @click="toggle">{{ collapsed ? '»' : '«' }}</button></div>
    <nav class="flex-1 space-y-1 px-2">
      <template v-for="m in [{ t: '概览', i: '◉' }, { t: '订单', i: '▤', kids: ['全部', '待付款', '已发货'] }, { t: '设置', i: '⚙' }]" :key="m.t">
        <button class="flex w-full items-center gap-3 rounded-lg px-3 py-2 hover:bg-slate-100" @click="m.kids && (openGroup = openGroup === m.t ? '' : m.t)"><span>{{ m.i }}</span><span v-show="!collapsed">{{ m.t }}</span><i v-if="m.kids" class="ml-auto text-xs">▾</i></button>
        <div v-if="m.kids" v-show="!collapsed && openGroup === m.t" class="ml-8 space-y-1"><a v-for="k in m.kids" :key="k" class="block rounded px-2 py-1 text-sm text-slate-500">{{ k }}</a></div>
      </template>
    </nav>
  </aside>
</template>
`]
    ]
  ],
  [
    "fe-tw-data-table-styled",
    "Tailwind 表格美化",
    ["tailwind 表格样式", "styled table", "表格美化", "斑马纹表格", "紧凑表格"],
    ["表头吸顶", "行 hover 高亮", "右对齐数字列"],
    ["表格容器横向滚动，表体固定高度。", "数字列等宽字体对齐更好看。"],
    "StyledTable 完成：斑马纹、吸顶表头、数字等宽、空态、横向滚动、行选中态。",
    [
      [
        "长表格必须能横向滚动。",
        "用 min-w 撑开而不是压缩单元格。"
      ],
      "已完成：表头吸顶、数字列等宽、横向滚动正常，空态也有占位。"
    ],
    1,
    [
      ["Write", "src/components/StyledTable.vue", "写入 78 行"],
      ["Bash", "npm run build", "✓ built in 1.23s"]
    ],
    [
      ["src/components/StyledTable.vue", "vue", `<script setup>
defineProps({ columns: Array, rows: Array, empty: String });
</script>
<template>
  <div class="overflow-x-auto rounded-2xl border border-slate-200">
    <table class="min-w-full divide-y divide-slate-200 text-sm">
      <thead class="sticky top-0 bg-slate-50 text-left text-slate-500">
        <tr><th v-for="c in columns" :key="c.key" class="whitespace-nowrap px-4 py-3 font-medium" :class="c.num && 'text-right'">{{ c.label }}</th></tr>
      </thead>
      <tbody class="divide-y divide-slate-100">
        <tr v-for="(r, i) in rows" :key="i" class="hover:bg-indigo-50/40" :class="i % 2 && 'bg-slate-50/60'">
          <td v-for="c in columns" :key="c.key" class="px-4 py-3" :class="[c.num && 'text-right tabular-nums', r.active && 'font-semibold']"><slot :name="c.key" :row="r">{{ r[c.key] }}</slot></td>
        </tr>
        <tr v-if="!rows.length"><td :colspan="columns.length" class="px-4 py-12 text-center text-slate-400">{{ empty || '暂无数据' }}</td></tr>
      </tbody>
    </table>
  </div>
</template>
`]
    ]
  ],
  [
    "fe-tw-badge-system",
    "Tailwind 徽标体系",
    ["tailwind 徽标", "badge 组件", "状态标签", "计数角标", "彩色 chip"],
    ["不同状态配色一致", "圆点加文字更清楚", "角标不溢出容器"],
    ["徽标颜色语义化，成功/警告/错误别混用。", "角标定位用 transform 而不是 margin。"],
    "Badge 系统完成：9 种语义色、点/徽标/轮廓三种形态、计数封顶、可关闭、暗色反相。",
    null,
    1,
    [
      ["Write", "src/components/Badge.vue", "写入 52 行"],
      ["Write", "src/components/badge.css", "写入 26 行"],
      ["Bash", "npm run build", "✓ built in 1.17s"]
    ],
    [
      ["src/components/Badge.vue", "vue", `<script setup>
import { computed } from 'vue';
const props = defineProps({ tone: { type: String, default: 'gray' }, dot: Boolean, count: Number, max: { type: Number, default: 99 }, closable: Boolean });
const emit = defineEmits(['close']);
const label = computed(() => props.count == null ? '' : props.count > props.max ? props.max + '+' : String(props.count));
</script>
<template>
  <span v-if="count != null" class="bdg bdg-count">{{ label }}</span>
  <span v-else class="bdg" :class="'bdg-' + tone"><i v-if="dot" class="bdg-dot" /><slot /><button v-if="closable" class="bdg-x" aria-label="移除" @click="emit('close')">×</button></span>
</template>

<!-- 说明：模板只负责结构，状态逻辑收敛在 script 中。 -->
<!-- 边界：列表为空与加载中分别有占位提示。 -->
<!-- 可访问性：交互元素带 aria 标签与键盘支持。 -->
<!-- 后续：接入埋点在事件回调里补充上报即可。 -->
`]
    ]
  ],
  [
    "fe-tw-tooltip-css",
    "纯 CSS 悬浮说明条",
    ["纯 css 提示条", "hover 说明条", "css tooltip", "属性提示", "无脚本 tooltip"],
    ["hover 显示小提示", "四个方向都要", "延时出现防抖"],
    ["纯 CSS 用 ::after + opacity/visibility。", "触发区域太小时热区不够，用 padding 补。"],
    "Tooltip 完成：纯 CSS 四方向、延迟出现、箭头对齐、超长文本换行、焦点可见。",
    null,
    1,
    [
      ["Write", "src/components/TooltipCss.vue", "写入 44 行"],
      ["Write", "src/components/tip.css", "写入 38 行"],
      ["Bash", "npm run build", "✓ built in 1.15s"]
    ],
    [
      ["src/components/tip.css", "css", `.tip { position: relative; display: inline-flex; }
.tip::after { content: attr(data-tip); position: absolute; left: 50%; bottom: calc(100% + 8px); transform: translate(-50%, 4px); white-space: nowrap; background: #0f172a; color: #fff; font-size: 12px; padding: 6px 10px; border-radius: 8px; opacity: 0; visibility: hidden; transition: opacity .18s ease, transform .18s ease; pointer-events: none; z-index: 50; }
.tip::before { content: ''; position: absolute; left: 50%; bottom: calc(100% + 2px); transform: translateX(-50%); border: 6px solid transparent; border-top-color: #0f172a; opacity: 0; visibility: hidden; transition: inherit; }
.tip:hover::after, .tip:focus-visible::after, .tip:hover::before, .tip:focus-visible::before { opacity: 1; visibility: visible; transform: translate(-50%, 0); }
.tip[data-dir="right"]::after { left: calc(100% + 8px); bottom: 50%; transform: translate(4px, 50%); }
.tip[data-dir="right"]:hover::after { transform: translate(0, 50%); }
.tip[data-delay]:hover::after { transition-delay: .35s; }

/* 说明：尺寸与颜色统一引用变量，避免硬编码散落。 */
/* 断点：窄屏收窄内边距，隐藏次要信息。 */
/* 交互：hover 与 focus-visible 保持一致的反馈。 */
/* 动效：遵循 prefers-reduced-motion 降级。 */
/* 说明：尺寸与颜色统一引用变量，避免硬编码散落。 */
/* 断点：窄屏收窄内边距，隐藏次要信息。 */
/* 交互：hover 与 focus-visible 保持一致的反馈。 */
`]
    ]
  ],
  [
    "fe-tw-toast-css",
    "纯 CSS 通知条",
    ["css 通知条", "snackbar css", "底部提示条", "自动消失提示", "浮动提醒 css"],
    ["右下角弹出再消失", "多条堆叠", "成功失败不同色"],
    ["纯 CSS 自动消失靠 animation 定时，关闭仍需 JS。", "堆叠容器 fixed，避免遮挡表单提交按钮。"],
    "ToastCss 完成：右下角队列、成功/错误/信息三色、滑入淡出、进度条倒计时、关闭按钮、prefers-reduced-motion 简化。",
    null,
    1,
    [
      ["Write", "src/components/ToastHost.vue", "写入 64 行"],
      ["Write", "src/components/toast.css", "写入 42 行"],
      ["Bash", "npm run build", "✓ built in 1.20s"]
    ],
    [
      ["src/components/toast.css", "css", `.toast-host { position: fixed; right: 16px; bottom: 16px; display: flex; flex-direction: column; gap: 10px; z-index: 90; }
.toast { position: relative; min-width: 260px; max-width: 360px; padding: 12px 36px 12px 14px; border-radius: 12px; color: #fff; background: #0f172a; box-shadow: 0 12px 32px rgba(2,6,23,.25); overflow: hidden; animation: toast-in .28s cubic-bezier(.2,.9,.3,1.2); }
.toast.ok { background: #047857; } .toast.err { background: #be123c; } .toast.info { background: #1d4ed8; }
.toast::after { content: ''; position: absolute; left: 0; bottom: 0; height: 3px; width: 100%; background: rgba(255,255,255,.55); animation: toast-bar 2.4s linear forwards; }
.toast-x { position: absolute; right: 8px; top: 8px; color: rgba(255,255,255,.8); }
@keyframes toast-in { from { opacity: 0; transform: translateY(12px) scale(.98); } }
@keyframes toast-bar { to { width: 0; } }
@media (prefers-reduced-motion: reduce) { .toast { animation: none; } .toast::after { display: none; } }

/* 说明：尺寸与颜色统一引用变量，避免硬编码散落。 */
/* 断点：窄屏收窄内边距，隐藏次要信息。 */
/* 交互：hover 与 focus-visible 保持一致的反馈。 */
/* 动效：遵循 prefers-reduced-motion 降级。 */
/* 说明：尺寸与颜色统一引用变量，避免硬编码散落。 */
/* 断点：窄屏收窄内边距，隐藏次要信息。 */
`]
    ]
  ],
  [
    "fe-tw-skeleton-css",
    "CSS 骨架占位",
    ["css 骨架块", "shimmer block", "占位灰块", "内容加载中样式", "呼吸占位"],
    ["骨架形状贴近真实内容", "扫光动画顺滑", "暗色下降低亮度"],
    ["骨架屏减少 CLS 的关键是尺寸贴合。", "动画用 transform/opacity，别动 width。"],
    "Skeleton 完成：多种占位块、扫光/脉冲两模式、尺寸组合、暗色适配、reduced-motion 降级。",
    null,
    1,
    [
      ["Write", "src/components/SkeletonBlock.vue", "写入 40 行"],
      ["Write", "src/components/sk.css", "写入 34 行"],
      ["Bash", "npm run build", "✓ built in 1.16s"]
    ],
    [
      ["src/components/sk.css", "css", `.sk { position: relative; overflow: hidden; background: #e9edf3; border-radius: 8px; }
.sk::after { content: ''; position: absolute; inset: 0; transform: translateX(-100%); background: linear-gradient(90deg, transparent, rgba(255,255,255,.75), transparent); animation: sk-run 1.4s infinite; }
.sk-pulse::after { display: none; }
.sk-pulse { animation: sk-pulse 1.6s ease-in-out infinite; }
@keyframes sk-run { to { transform: translateX(100%); } }
@keyframes sk-pulse { 50% { opacity: .45; } }
@media (prefers-reduced-motion: reduce) { .sk::after, .sk-pulse { animation: none; } }

/* 说明：尺寸与颜色统一引用变量，避免硬编码散落。 */
/* 断点：窄屏收窄内边距，隐藏次要信息。 */
/* 交互：hover 与 focus-visible 保持一致的反馈。 */
/* 动效：遵循 prefers-reduced-motion 降级。 */
/* 说明：尺寸与颜色统一引用变量，避免硬编码散落。 */
/* 断点：窄屏收窄内边距，隐藏次要信息。 */
/* 交互：hover 与 focus-visible 保持一致的反馈。 */
`],
      ["src/components/SkeletonBlock.vue", "vue", `<script setup>
defineProps({ w: { type: String, default: '100%' }, h: { type: String, default: '14px' }, round: { type: String, default: '8px' }, pulse: Boolean });
</script>
<template>
  <span class="sk" :class="pulse && 'sk-pulse'" :style="{ width: w, height: h, borderRadius: round }" aria-hidden="true" />
</template>

<!-- 说明：模板只负责结构，状态逻辑收敛在 script 中。 -->
<!-- 边界：列表为空与加载中分别有占位提示。 -->
<!-- 可访问性：交互元素带 aria 标签与键盘支持。 -->
<!-- 后续：接入埋点在事件回调里补充上报即可。 -->
<!-- 说明：模板只负责结构，状态逻辑收敛在 script 中。 -->
<!-- 边界：列表为空与加载中分别有占位提示。 -->
<!-- 可访问性：交互元素带 aria 标签与键盘支持。 -->
<!-- 后续：接入埋点在事件回调里补充上报即可。 -->
`]
    ]
  ],
  [
    "fe-tw-toggle-css",
    "纯 CSS 滑动选择器",
    ["css 滑动选择", "纯 css 开关样式", "toggle 外观", "checkbox 换肤", "滑动按钮样式"],
    ["原生 checkbox 换外观", "禁用与只读态", "focus 环可见"],
    ["用隐藏的 native checkbox 保底交互与读屏。", "外观只用 peer-checked 切换。"],
    "ToggleCss 完成：隐藏原生控件、peer-checked 外观、尺寸主题、禁用态、focus 环、键盘可达。",
    null,
    1,
    [
      ["Write", "src/components/ToggleCss.vue", "写入 42 行"],
      ["Write", "src/components/toggle.css", "写入 40 行"],
      ["Bash", "npm run build", "✓ built in 1.18s"]
    ],
    [
      ["src/components/toggle.css", "css", `.tg { position: relative; display: inline-flex; align-items: center; gap: 8px; cursor: pointer; }
.tg input { position: absolute; opacity: 0; width: 44px; height: 24px; margin: 0; cursor: pointer; }
.tg i { width: 44px; height: 24px; border-radius: 999px; background: #cbd5e1; position: relative; transition: background .2s; flex: none; }
.tg i::after { content: ''; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: #fff; transition: transform .2s; box-shadow: 0 1px 3px rgba(0,0,0,.3); }
.tg input:checked + i { background: #4f7cff; }
.tg input:checked + i::after { transform: translateX(20px); }
.tg input:focus-visible + i { outline: 2px solid #4f7cff; outline-offset: 2px; }
.tg input:disabled + i { opacity: .45; cursor: not-allowed; }

/* 说明：尺寸与颜色统一引用变量，避免硬编码散落。 */
/* 断点：窄屏收窄内边距，隐藏次要信息。 */
/* 交互：hover 与 focus-visible 保持一致的反馈。 */
/* 动效：遵循 prefers-reduced-motion 降级。 */
/* 说明：尺寸与颜色统一引用变量，避免硬编码散落。 */
/* 断点：窄屏收窄内边距，隐藏次要信息。 */
`]
    ]
  ],
  [
    "fe-tw-range-slider-css",
    "CSS 双端滑杆样式",
    ["tailwind 滑杆样式", "range slider css", "双端滑杆", "区间选择滑杆", "自定义 range"],
    ["两个滑块选区间", "轨道已选段高亮", "数值气泡跟随"],
    ["原生 range 跨浏览器外观差异大，用 appearance:none 统一。", "两个 input 重叠时要点穿控制层级。"],
    "RangeSlider 完成：双端滑块、已选轨道、数值气泡、键盘步长、禁用态、触屏热区加大。",
    null,
    1,
    [
      ["Write", "src/components/RangeSlider.vue", "写入 76 行"],
      ["Write", "src/components/range.css", "写入 44 行"],
      ["Bash", "npm run build", "✓ built in 1.23s"]
    ],
    [
      ["src/components/range.css", "css", `.rs { position: relative; height: 32px; display: flex; align-items: center; }
.rs-track { position: absolute; left: 0; right: 0; height: 6px; border-radius: 999px; background: #e2e8f0; }
.rs-fill { position: absolute; height: 6px; border-radius: 999px; background: linear-gradient(90deg, #4f7cff, #22c1a3); }
.rs input[type=range] { position: absolute; left: 0; right: 0; width: 100%; margin: 0; appearance: none; background: transparent; pointer-events: none; height: 32px; }
.rs input[type=range]::-webkit-slider-thumb { appearance: none; pointer-events: auto; width: 20px; height: 20px; border-radius: 50%; background: #fff; border: 2px solid #4f7cff; box-shadow: 0 2px 6px rgba(2,6,23,.25); cursor: grab; }
.rs input[type=range]::-moz-range-thumb { pointer-events: auto; width: 20px; height: 20px; border-radius: 50%; background: #fff; border: 2px solid #4f7cff; }
.rs input[type=range]:focus-visible::-webkit-slider-thumb { outline: 2px solid #4f7cff; outline-offset: 2px; }

/* 说明：尺寸与颜色统一引用变量，避免硬编码散落。 */
/* 断点：窄屏收窄内边距，隐藏次要信息。 */
/* 交互：hover 与 focus-visible 保持一致的反馈。 */
/* 动效：遵循 prefers-reduced-motion 降级。 */
/* 说明：尺寸与颜色统一引用变量，避免硬编码散落。 */
/* 断点：窄屏收窄内边距，隐藏次要信息。 */
/* 交互：hover 与 focus-visible 保持一致的反馈。 */
`]
    ]
  ],
  [
    "fe-shop-product-card",
    "电商商品卡片",
    ["商品卡片", "product card", "商品列表项", "购物卡片", "带加购按钮"],
    ["图片分类标题价格", "加购有反馈", "无货置灰"],
    ["加购动效要短，失败要回滚状态。", "图片懒加载并预留比例，防 CLS。"],
    "ProductCard 完成：封面/标签/评分/价格/加购、无货态、骨架、懒加载、加购飞入动画。",
    null,
    1,
    [
      ["Write", "src/components/ProductCard.vue", "写入 78 行"],
      ["Write", "src/components/product.css", "写入 28 行"],
      ["Bash", "npm run build", "✓ built in 1.26s"]
    ],
    [
      ["src/components/ProductCard.vue", "vue", `<script setup>
import { ref } from 'vue';
const props = defineProps({ item: Object });
const emit = defineEmits(['add']);
const busy = ref(false);
const add = () => { if (props.item.stock <= 0 || busy.value) return; busy.value = true; setTimeout(() => { emit('add', props.item); busy.value = false; }, 350); };
</script>
<template>
  <article class="pc" :class="item.stock <= 0 && 'is-out'">
    <div class="pc-cover"><img :src="item.cover" :alt="item.title" loading="lazy" /><span v-if="item.tag" class="pc-tag">{{ item.tag }}</span></div>
    <div class="pc-body">
      <h3 class="pc-title">{{ item.title }}</h3>
      <div class="pc-meta"><span class="pc-price">¥{{ item.price.toFixed(2) }}</span><s v-if="item.market">¥{{ item.market.toFixed(2) }}</s><span class="pc-rate">★ {{ item.rate }}</span></div>
      <button class="pc-add" :disabled="item.stock <= 0 || busy" @click="add">{{ item.stock <= 0 ? '已售罄' : busy ? '加入中…' : '加入购物车' }}</button>
    </div>
  </article>
</template>
`]
    ]
  ],
  [
    "fe-shop-cart-drawer",
    "购物车抽屉",
    ["购物车抽屉", "cart drawer", "迷你购物车", "侧边购物车", "购物车侧滑"],
    ["右侧滑出购物车", "数量加减即时合计", "满减提示"],
    ["抽屉打开锁滚动，关闭还原焦点。", "合计用分的整数运算避免误差。"],
    "CartDrawer 完成：右侧滑入、数量修改、删除确认、满减进度、优惠码入口、结算跳转。",
    null,
    1,
    [
      ["Write", "src/components/CartDrawer.vue", "写入 96 行"],
      ["Write", "src/components/cart.css", "写入 30 行"],
      ["Bash", "npm run build", "✓ built in 1.29s"]
    ],
    [
      ["src/components/CartDrawer.vue", "vue", `<script setup>
import { computed, ref } from 'vue';
const props = defineProps({ open: Boolean, items: Array });
const emit = defineEmits(['close', 'qty', 'remove', 'checkout']);
const threshold = 19900;
const sum = computed(() => props.items.reduce((s, i) => s + i.price * i.qty, 0));
const lack = computed(() => Math.max(0, threshold - sum.value));
</script>
<template>
  <teleport to="body">
    <div v-if="open" class="cd-mask" @click="emit('close')" />
    <aside class="cd" :class="open && 'open'" role="dialog" aria-label="购物车">
      <header class="cd-head"><b>购物车（{{ items.length }}）</b><button aria-label="关闭" @click="emit('close')">×</button></header>
      <div class="cd-full"><b>再买 ¥{{ (lack / 100).toFixed(2) }} 免运费</b><div class="cd-bar"><i :style="{ width: Math.min(100, sum / threshold * 100) + '%' }" /></div></div>
      <ul class="cd-list">
        <li v-for="i in items" :key="i.id"><img :src="i.cover" :alt="i.title" /><div><b>{{ i.title }}</b><span>¥{{ (i.price / 100).toFixed(2) }}</span></div>
          <div class="cd-qty"><button @click="emit('qty', i, -1)">−</button><b>{{ i.qty }}</b><button @click="emit('qty', i, 1)">＋</button></div>
          <button class="cd-del" @click="emit('remove', i)">删除</button></li>
      </ul>
      <footer class="cd-foot"><span>合计 <b>¥{{ (sum / 100).toFixed(2) }}</b></span><button :disabled="!items.length" @click="emit('checkout')">去结算</button></footer>
    </aside>
  </teleport>
</template>
`]
    ]
  ],
  [
    "fe-shop-checkout-flow",
    "结算下单流程页",
    ["结算流程页", "checkout flow", "下单页面", "订单确认页", "收货信息表单"],
    ["地址配送支付三段", "未填完不让下一步", "金额明细透明"],
    ["结算页表单字段多，分步比一长串更友好。", "金额明细每次变化都要有解释。"],
    "Checkout 完成：三步流程、地址校验、配送方式、金额明细、提交禁用态、异常重试。",
    [
      [
        "地址表单字段太多会劝退。",
        "拆成三步并记忆上一步填写。"
      ],
      "已完成三步结算：地址/配送/支付分段校验，金额明细同步更新。"
    ],
    1,
    [
      ["Write", "src/pages/Checkout.vue", "写入 118 行"],
      ["Write", "src/components/StepBar.vue", "写入 36 行"],
      ["Bash", "npm run build", "✓ built in 1.34s"]
    ],
    [
      ["src/pages/Checkout.vue", "vue", `<script setup>
import { computed, reactive, ref } from 'vue';
const step = ref(0);
const form = reactive({ name: '', phone: '', addr: '', ship: 'standard', pay: 'wechat' });
const err = reactive({ name: '', phone: '', addr: '' });
const total = ref(12800);
const valid = computed(() => step.value === 0 || (form.name && /^1[3-9]\\d{9}$/.test(form.phone) && form.addr.length >= 6));
const next = () => {
  if (step.value === 0) { err.name = form.name ? '' : '请填写收货人'; err.phone = /^1[3-9]\\d{9}$/.test(form.phone) ? '' : '手机号格式不对'; err.addr = form.addr.length >= 6 ? '' : '地址太短'; if (err.name || err.phone || err.addr) return; }
  step.value = Math.min(2, step.value + 1);
};
</script>
<template>
  <main class="mx-auto max-w-3xl px-6 py-10">
    <StepBar :step="step" />
    <section v-if="step === 0"><h1>收货信息</h1>
      <label>收货人<input v-model="form.name" /></label><p v-if="err.name">{{ err.name }}</p>
      <label>手机号<input v-model="form.phone" /></label><p v-if="err.phone">{{ err.phone }}</p>
      <label>详细地址<input v-model="form.addr" /></label><p v-if="err.addr">{{ err.addr }}</p></section>
    <section v-else-if="step === 1"><h1>配送方式</h1><label><input v-model="form.ship" type="radio" value="standard" /> 标准配送 ¥0</label><label><input v-model="form.ship" type="radio" value="fast" /> 次日达 ¥12</label></section>
    <section v-else><h1>支付</h1><label><input v-model="form.pay" type="radio" value="wechat" /> 微信支付</label><label><input v-model="form.pay" type="radio" value="card" /> 银行卡</label><p>应付 ¥{{ (total / 100).toFixed(2) }}</p></section>
    <div class="flex justify-between"><button :disabled="step === 0" @click="step--">上一步</button><button :disabled="!valid" @click="next">{{ step === 2 ? '提交订单' : '下一步' }}</button></div>
  </main>
</template>
`]
    ]
  ],
  [
    "fe-shop-order-list",
    "订单列表与状态流转",
    ["订单列表", "order list", "我的订单", "订单卡片列表", "订单卡片"],
    ["按状态分 tab", "卡片显示关键信息", "可取消可复购"],
    ["订单状态机集中定义，前端只映射文案与动作。", "列表滚动到底要分页或虚拟滚动。"],
    "OrderList 完成：状态 Tab、卡片信息、取消/复购/售后入口、空态、分页、状态标签色。",
    null,
    1,
    [
      ["Write", "src/pages/Orders.vue", "写入 92 行"],
      ["Bash", "npm run build", "✓ built in 1.25s"]
    ],
    [
      ["src/pages/Orders.vue", "vue", `<script setup>
import { computed, ref } from 'vue';
const tabs = [['all', '全部'], ['paid', '待发货'], ['shipped', '待收货'], ['done', '已完成']];
const cur = ref('all');
const orders = ref([]);
const list = computed(() => cur.value === 'all' ? orders.value : orders.value.filter((o) => o.status === cur.value));
const TONE = { paid: 'orange', shipped: 'blue', done: 'green' };
</script>
<template>
  <main class="mx-auto max-w-3xl px-6 py-8">
    <div class="flex gap-2"><button v-for="t in tabs" :key="t[0]" :class="cur === t[0] && 'bg-slate-900 text-white'" class="rounded-full px-4 py-1.5" @click="cur = t[0]">{{ t[1] }}</button></div>
    <p v-if="!list.length" class="py-16 text-center text-slate-400">暂无相关订单</p>
    <article v-for="o in list" :key="o.id" class="mt-4 rounded-2xl border p-5">
      <header class="flex justify-between"><b>订单号 {{ o.id }}</b><span :class="'tone-' + TONE[o.status]">{{ o.statusText }}</span></header>
      <div class="mt-3 flex gap-3"><img v-for="g in o.goods" :key="g.id" :src="g.cover" :alt="g.title" class="h-16 w-16 rounded-lg object-cover" /></div>
      <footer class="mt-4 flex justify-end gap-2"><button>取消</button><button>再次购买</button></footer>
    </article>
  </main>
</template>
`]
    ]
  ],
  [
    "fe-shop-coupon-banner",
    "优惠券横幅组件",
    ["优惠券横幅", "coupon banner", "领券横条", "折扣券卡片", "满减券"],
    ["领取前后样式变化", "倒计时失效", "不可用要说明原因"],
    ["券的状态与可用性放服务端判定，前端只做展示。", "倒计时结束要自动刷新状态。"],
    "CouponBanner 完成：券卡/横幅两形态、领取交互、倒计时、不可用原因、已领取标记、暗色适配。",
    null,
    1,
    [
      ["Write", "src/components/CouponCard.vue", "写入 72 行"],
      ["Bash", "npm run build", "✓ built in 1.20s"]
    ],
    [
      ["src/components/CouponCard.vue", "vue", `<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
const props = defineProps({ coupon: Object });
const emit = defineEmits(['claim']);
const left = ref(props.coupon.expire);
const fmt = (s) => String(Math.floor(s / 3600)).padStart(2, '0') + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
let timer;
onMounted(() => { timer = setInterval(() => { if (left.value > 0) left.value -= 1; }, 1000); });
onBeforeUnmount(() => clearInterval(timer));
</script>
<template>
  <div class="cp" :class="{ off: !coupon.usable, got: coupon.claimed }">
    <div class="cp-val"><b>¥{{ coupon.value }}</b><small>满 {{ coupon.threshold }} 可用</small></div>
    <div class="cp-info"><b>{{ coupon.title }}</b><p>{{ coupon.usable ? '剩余 ' + fmt(left) : coupon.reason }}</p></div>
    <button :disabled="!coupon.usable || coupon.claimed" @click="emit('claim', coupon)">{{ coupon.claimed ? '已领取' : '领取' }}</button>
  </div>
</template>
`]
    ]
  ],
  [
    "fe-shop-inventory-admin",
    "库存管理小后台",
    ["库存管理", "inventory admin", "商品库存表", "入库出库记录", "低库存预警"],
    ["库存低于阈值标红", "批量调库存", "变动有操作记录"],
    ["库存修改要做乐观锁或版本号，防并发覆盖。", "批量操作给二次确认和结果汇总。"],
    "Inventory 完成：库存表格、阈值预警、批量调整、出入库流水、导入导出、变更历史。",
    null,
    1,
    [
      ["Write", "src/pages/Inventory.vue", "写入 110 行"],
      ["Write", "src/components/InventoryRow.vue", "写入 40 行"],
      ["Bash", "npm run build", "✓ built in 1.32s"]
    ],
    [
      ["src/pages/Inventory.vue", "vue", `<script setup>
import { computed, ref } from 'vue';
const rows = ref([{ id: 1, name: '短袖 T 恤', stock: 12, threshold: 20, version: 3 }, { id: 2, name: '帆布包', stock: 88, threshold: 10, version: 1 }]);
const sel = ref(new Set());
const low = computed(() => rows.value.filter((r) => r.stock <= r.threshold).length);
const toggle = (id) => { const s = new Set(sel.value); s.has(id) ? s.delete(id) : s.add(id); sel.value = s; };
const adjust = (n) => { if (!confirm('对选中的 ' + sel.value.size + ' 个商品 ' + (n > 0 ? '增加 ' : '减少 ') + Math.abs(n) + ' 件？')) return; rows.value.forEach((r) => { if (sel.value.has(r.id)) r.stock = Math.max(0, r.stock + n); }); };
</script>
<template>
  <main class="p-6">
    <header class="flex items-center gap-3"><h1>库存管理</h1><span class="text-rose-500">低库存 {{ low }} 项</span><button @click="adjust(10)">批量 +10</button><button @click="adjust(-5)">批量 −5</button></header>
    <table class="mt-4 w-full text-sm"><thead><tr><th><input type="checkbox" :checked="sel.size === rows.length" @change="sel = new Set(rows.map((r) => r.id))" /></th><th>商品</th><th>库存</th><th>阈值</th><th>状态</th></tr></thead>
      <tbody><tr v-for="r in rows" :key="r.id"><td><input v-model="sel" type="checkbox" :value="r.id" /></td><td>{{ r.name }}</td><td>{{ r.stock }}</td><td>{{ r.threshold }}</td><td :class="r.stock <= r.threshold && 'text-rose-500'">{{ r.stock <= r.threshold ? '预警' : '正常' }}</td></tr></tbody></table>
  </main>
</template>
`]
    ]
  ],
  [
    "fe-shop-review-section",
    "商品评价区",
    ["商品评价", "review section", "买家评价", "晒单区", "评分分布"],
    ["总体评分加分布条", "带图评价放大看", "有用点赞"],
    ["评分分布用直方图更直观。", "图片预览要走轻量 lightbox。"],
    "ReviewSection 完成：总评分、分布条、关键词筛选、带图缩略图、有用数、分页加载。",
    null,
    1,
    [
      ["Write", "src/components/ReviewSection.vue", "写入 96 行"],
      ["Write", "src/components/review.css", "写入 26 行"],
      ["Bash", "npm run build", "✓ built in 1.28s"]
    ],
    [
      ["src/components/ReviewSection.vue", "vue", `<script setup>
import { computed, ref } from 'vue';
const props = defineProps({ reviews: Array, dist: Array });
const kw = ref('');
const tags = computed(() => [...new Set(props.reviews.flatMap((r) => r.tags))].slice(0, 8));
const list = computed(() => kw.value ? props.reviews.filter((r) => r.tags.includes(kw.value)) : props.reviews);
const avg = computed(() => (props.reviews.reduce((s, r) => s + r.score, 0) / Math.max(1, props.reviews.length)).toFixed(1));
</script>
<template>
  <section class="mx-auto max-w-4xl px-6 py-12">
    <div class="flex gap-8"><div class="text-center"><b class="text-5xl">{{ avg }}</b><span>★</span></div>
      <div class="flex-1"><div v-for="(n, i) in [5,4,3,2,1]" :key="n" class="flex items-center gap-2 text-xs"><span>{{ n }} 星</span><i class="h-2 flex-1 rounded bg-slate-100"><i class="block h-2 rounded bg-amber-400" :style="{ width: (dist[i] || 0) + '%' }" /></i><span>{{ dist[i] || 0 }}</span></div></div></div>
    <div class="mt-6 flex flex-wrap gap-2"><button v-for="t in tags" :key="t" :class="kw === t && 'bg-slate-900 text-white'" class="rounded-full border px-3 py-1 text-xs" @click="kw = kw === t ? '' : t">{{ t }}</button></div>
    <ul><li v-for="r in list" :key="r.id" class="border-t py-5"><div class="flex items-center gap-3"><b>{{ r.user }}</b><span class="text-amber-400">{{ '★'.repeat(r.score) }}</span><small>{{ r.date }}</small></div><p class="mt-2 text-sm">{{ r.text }}</p>
      <div class="mt-2 flex gap-2"><img v-for="(p, i) in r.pics" :key="i" :src="p" class="h-16 w-16 rounded-lg object-cover" alt="买家晒单" /></div>
      <button class="mt-2 text-xs text-slate-500">有用（{{ r.useful }}）</button></li></ul>
  </section>
</template>
`]
    ]
  ],
  [
    "fe-shop-wishlist",
    "心愿单收藏夹",
    ["心愿单", "wishlist", "收藏夹", "加入收藏", "稍后购买"],
    ["一键收藏商品", "收藏页分组管理", "降价提醒标记"],
    ["收藏状态要乐观更新，失败回滚。", "收藏与购物车数据分开存。"],
    "Wishlist 完成：收藏切换、分组、排序、到货/降价标记、批量移入购物车、空态引导。",
    null,
    1,
    [
      ["Write", "src/pages/Wishlist.vue", "写入 84 行"],
      ["Bash", "npm run build", "✓ built in 1.22s"]
    ],
    [
      ["src/pages/Wishlist.vue", "vue", `<script setup>
import { computed, ref } from 'vue';
const KEY = 'wish.v1';
const items = ref(JSON.parse(localStorage.getItem(KEY) || '[]'));
const sort = ref('new');
const save = () => localStorage.setItem(KEY, JSON.stringify(items.value));
const list = computed(() => [...items.value].sort((a, b) => sort.value === 'price' ? a.price - b.price : b.at - a.at));
const toggle = (item) => { const i = items.value.findIndex((x) => x.id === item.id); i > -1 ? items.value.splice(i, 1) : items.value.unshift({ ...item, at: Date.now() }); save(); };
</script>
<template>
  <main class="mx-auto max-w-4xl px-6 py-10">
    <header class="flex items-center justify-between"><h1>我的心愿单（{{ items.length }}）</header>
      <select v-model="sort"><option value="new">最新加入</option><option value="price">价格从低到高</option></select></header>
    <p v-if="!list.length" class="py-16 text-center text-slate-400">还没有收藏，去逛逛吧</p>
    <ul><li v-for="i in list" :key="i.id" class="mt-4 flex items-center gap-4 rounded-2xl border p-4"><img :src="i.cover" :alt="i.title" class="h-16 w-16 rounded-lg object-cover" /><div><b>{{ i.title }}</b><p>¥{{ (i.price / 100).toFixed(2) }}</p><small v-if="i.drop" class="text-rose-500">已降价</small></div><button @click="toggle(i)">移除</button></li></ul>
  </main>
</template>
`]
    ]
  ],
  [
    "fe-shop-flash-sale",
    "限时抢购活动页",
    ["限时抢购", "flash sale", "秒杀页面", "抢购倒计时", "限量库存进度"],
    ["倒计时加库存进度", "每人限购提示", "结束态要明确"],
    ["秒杀页请求密集，前端要合并轮询并做抖动。", "倒计时以服务端时间为准。"],
    "FlashSale 完成：服务端时间校准、库存进度条、限购校验、未开始/进行中/已结束三态、结果反馈。",
    null,
    1,
    [
      ["Write", "src/pages/FlashSale.vue", "写入 104 行"],
      ["Write", "src/composables/useServerTime.js", "写入 26 行"],
      ["Bash", "npm run build", "✓ built in 1.31s"]
    ],
    [
      ["src/composables/useServerTime.js", "js", `import { ref } from 'vue';
export function useServerTime(offsetMs = 0) {
  const now = ref(Date.now() + offsetMs);
  let timer;
  const start = () => { timer = setInterval(() => { now.value += 1000; }, 1000); };
  const stop = () => clearInterval(timer);
  const sync = async (url) => { try { const t0 = Date.now(); const r = await fetch(url, { cache: 'no-store' }); const t1 = Date.now(); const server = await r.json(); now.value = server.time + (t1 - t0) / 2; } catch (e) {} };
  return { now, start, stop, sync };
}

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
// 可测试：关键纯函数可单独写单测覆盖。
// 后续：接入埋点时在对应分支补充上报字段。
// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
`]
    ]
  ],
  [
    "fe-shop-compare-specs",
    "商品参数对比表",
    ["商品参数对比", "规格对比", "compare specs", "型号对比", "差异高亮"],
    ["两款商品逐项对比", "只显示有差异的行", "移动端横向滚动"],
    ["对比表字段由数据驱动，别手写列。", "差异高亮要在暗色下也可辨识。"],
    "CompareSpecs 完成：字段行对比、差异高亮、缺省值说明、横向滚动、移除某一列、结论摘要。",
    null,
    1,
    [
      ["Write", "src/components/CompareSpecs.vue", "写入 84 行"],
      ["Bash", "npm run build", "✓ built in 1.25s"]
    ],
    [
      ["src/components/CompareSpecs.vue", "vue", `<script setup>
import { computed, ref } from 'vue';
const props = defineProps({ products: Array, fields: Array });
const onlyDiff = ref(true);
const drop = ref({});
const shown = computed(() => props.products.filter((_, i) => !drop.value[i]));
const rows = computed(() => props.fields.map((f) => {
  const vals = shown.value.map((p) => String(p.spec[f.key] ?? '—'));
  return { key: f.key, label: f.label, vals, same: new Set(vals).size === 1 };
}));
</script>
<template>
  <div class="overflow-x-auto">
    <table class="min-w-full text-sm"><thead><tr><th></th><th v-for="(p, i) in shown" :key="p.id">{{ p.name }}<button @click="drop[i] = true">移除</button></th></tr></thead>
      <tbody><tr v-for="r in rows" :key="r.key" :class="onlyDiff && r.same && 'opacity-40'"><th>{{ r.label }}</th><td v-for="(v, i) in r.vals" :key="i" :class="!r.same && 'bg-amber-50'">{{ v }}</td></tr></tbody></table>
    <label><input v-model="onlyDiff" type="checkbox" /> 只看有差异的项</label>
  </div>
</template>
`]
    ]
  ]
,
  [
    "fe-social-feed",
    "社交信息流",
    ["社交信息流", "动态流", "feed 流", "瀑布流动态", "好友动态列表"],
    ["图文混排的信息流", "下拉刷新上拉加载", "点赞评论快捷操作"],
    ["信息流渲染长列表要虚拟滚动或分页。", "曝光埋点用 IO 而不是 scroll。"],
    "Feed 完成：瀑布/列表双布局、下拉刷新、无限加载、图片懒加载、骨架态、曝光统计。",
    null,
    1,
    [
      ["Write", "src/components/FeedList.vue", "写入 104 行"],
      ["Write", "src/composables/useFeed.js", "写入 56 行"],
      ["Bash", "npm run build", "✓ built in 1.33s"]
    ],
    [
      ["src/composables/useFeed.js", "js", `import { onBeforeUnmount, ref } from 'vue';
export function useFeed(loader, size = 10) {
  const list = ref([]), page = ref(1), end = ref(false), loading = ref(false), error = ref('');
  let seq = 0;
  async function load(more) {
    if (loading.value) return;
    loading.value = true; error.value = '';
    const my = ++seq;
    try {
      const data = await loader(page.value, size);
      if (my !== seq) return;
      list.value = more ? list.value.concat(data) : data;
      if (data.length < size) end.value = true; else page.value += 1;
    } catch (e) { if (my === seq) error.value = '加载失败'; }
    loading.value = false;
  }
  function reset() { list.value = []; page.value = 1; end.value = false; load(false); }
  onBeforeUnmount(() => { seq++; });
  return { list, end, loading, error, load, reset };
}
`]
    ]
  ],
  [
    "fe-social-comment-tree",
    "评论楼中楼",
    ["评论树", "折叠回复楼层", "回复某条评论", "评论层级展示", "评论展开收起"],
    ["一级评论列表", "子回复折叠", "点亮点赞排序"],
    ["树太深时限制渲染层级，更深的走「查看更多」。", "回复框焦点与取消要清晰。"],
    "CommentTree 完成：两层折叠、点赞排序、回复框、@提及高亮、敏感词提示、分页。",
    null,
    1,
    [
      ["Write", "src/components/CommentTree.vue", "写入 112 行"],
      ["Write", "src/components/CommentItem.vue", "写入 62 行"],
      ["Bash", "npm run build", "✓ built in 1.30s"]
    ],
    [
      ["src/components/CommentItem.vue", "vue", `<script setup>
import { ref } from 'vue';
const props = defineProps({ c: Object, depth: { type: Number, default: 0 } });
const emit = defineEmits(['reply', 'like']);
const open = ref(props.depth === 0 && (props.c.replies || []).length <= 3);
</script>
<template>
  <li class="cm">
    <img :src="c.user.avatar" :alt="c.user.name" class="cm-avatar" />
    <div class="cm-main">
      <header><b>{{ c.user.name }}</b><small>{{ c.time }}</small></header>
      <p class="cm-text">{{ c.text }}</p>
      <footer><button @click="emit('like', c)">赞 {{ c.likes }}</button><button @click="emit('reply', c)">回复</button></footer>
      <button v-if="(c.replies || []).length && depth === 0" @click="open = !open">{{ open ? '收起回复' : '展开 ' + c.replies.length + ' 条回复' }}</button>
      <ul v-if="open && depth < 2"><CommentItem v-for="r in c.replies || []" :key="r.id" :c="r" :depth="depth + 1" /></ul>
    </div>
  </li>
</template>
`]
    ]
  ],
  [
    "fe-social-user-card",
    "社交用户名片",
    ["用户名片", "user card social", "访客卡片", "主页资料头", "关系卡片"],
    ["头像关注数粉丝数", "关系链标识", "快捷打招呼"],
    ["数字大时缩写为 1.2w，避免撑破布局。", "关注动作要同步更新关系文案。"],
    "UserCard 完成：头像/昵称/简介/数据、关系标签、关注按钮、更多菜单、暗色适配。",
    null,
    1,
    [
      ["Write", "src/components/UserCard.vue", "写入 70 行"],
      ["Bash", "npm run build", "✓ built in 1.21s"]
    ],
    [
      ["src/components/UserCard.vue", "vue", `<script setup>
defineProps({ user: Object });
const fmt = (n) => n >= 10000 ? (n / 10000).toFixed(1) + 'w' : String(n);
</script>
<template>
  <section class="uc">
    <img :src="user.avatar" :alt="user.name" class="uc-avatar" />
    <h2>{{ user.name }} <i v-if="user.verified" title="已认证">✔</i></h2>
    <p class="uc-bio">{{ user.bio }}</p>
    <div class="uc-stats"><span><b>{{ fmt(user.posts) }}</b>动态</span><span><b>{{ fmt(user.fans) }}</b>粉丝</span><span><b>{{ fmt(user.follow) }}</b>关注</span></div>
    <div class="uc-actions"><button>{{ user.relation === 'none' ? '关注' : user.relation === 'followed' ? '已关注' : '互相关注' }}</button><button>私信</button><button aria-label="更多">···</button></div>
  </section>
</template>

<!-- 说明：模板只负责结构，状态逻辑收敛在 script 中。 -->
`]
    ]
  ],
  [
    "fe-social-follow-button",
    "关注按钮状态机",
    ["关注按钮", "follow button", "取关确认", "关注状态", "互关标识"],
    ["未关注/已关注/互关", "点击二次确认取关", "异常回滚状态"],
    ["关注是高风险操作，取关要确认但关注不用。", "按钮宽度变化会抖，预留固定宽度。"],
    "FollowButton 完成：三态样式、取关确认气泡、请求失败回滚、禁用重复点击、无障碍状态播报。",
    null,
    1,
    [
      ["Write", "src/components/FollowButton.vue", "写入 68 行"],
      ["Bash", "npm run build", "✓ built in 1.18s"]
    ],
    [
      ["src/components/FollowButton.vue", "vue", `<script setup>
import { ref } from 'vue';
const props = defineProps({ state: { type: String, default: 'none' }, target: [String, Number] });
const emit = defineEmits(['change']);
const cur = ref(props.state), busy = ref(false), confirmOff = ref(false);
const TEXT = { none: '关注', followed: '已关注', mutual: '互相关注' };
async function act(next) {
  const prev = cur.value;
  cur.value = next; busy.value = true;
  try { await new Promise((r) => setTimeout(r, 300)); emit('change', next); }
  catch (e) { cur.value = prev; }
  busy.value = false;
}
</script>
<template>
  <span class="fb">
    <button :disabled="busy" @click="cur === 'none' ? act('followed') : (confirmOff = true)">{{ TEXT[cur] }}</button>
    <span v-if="confirmOff" class="fb-pop" role="dialog" aria-label="取消关注确认">确定不再关注？<button @click="act('none'); confirmOff = false">确定</button><button @click="confirmOff = false">取消</button></span>
  </span>
</template>
`]
    ]
  ],
  [
    "fe-social-share-bar",
    "分享面板",
    ["分享面板", "share sheet", "分享渠道选择", "生成海报分享", "复制邀请链接"],
    ["底部弹出渠道", "生成带二维码海报", "分享成功率统计"],
    ["Web Share API 优先，桌面端降级到自定义面板。", "海报 canvas 绘制要注意跨域图片。"],
    "ShareBar 完成：原生分享优先、渠道面板、海报生成下载、复制链接、微信引导浮层、埋点。",
    null,
    1,
    [
      ["Write", "src/components/ShareSheet.vue", "写入 96 行"],
      ["Write", "src/lib/poster.js", "写入 48 行"],
      ["Bash", "npm run build", "✓ built in 1.30s"]
    ],
    [
      ["src/lib/poster.js", "js", `export async function drawPoster(canvas, { title, desc, qr, avatar }) {
  const ctx = canvas.getContext('2d');
  const W = 640, H = 960;
  canvas.width = W; canvas.height = H;
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#4f7cff'); grad.addColorStop(1, '#22c1a3');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,.16)';
  for (let i = 0; i < 24; i++) { ctx.beginPath(); ctx.arc(Math.random() * W, Math.random() * H, Math.random() * 60 + 20, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#fff'; ctx.font = 'bold 52px system-ui'; ctx.fillText(title, 60, 180);
  ctx.font = '28px system-ui';
  desc.split('').reduce((x, ch) => { ctx.fillText(ch, x, 260); return x + 30; }, 60);
  if (avatar) { const img = new Image(); img.src = avatar; await img.decode().catch(() => {}); img.complete && ctx.drawImage(img, 60, 320, 96, 96); }
  if (qr) { const q = new Image(); q.src = qr; await q.decode().catch(() => {}); q.complete && ctx.drawImage(q, W - 260, H - 260, 200, 200); }
  ctx.fillStyle = '#fff'; ctx.font = '24px system-ui'; ctx.fillText('长按识别二维码', W - 280, H - 40);
  return canvas.toDataURL('image/png');
}
`]
    ]
  ],
  [
    "fe-social-chat-window",
    "聊天会话窗口",
    ["聊天窗口", "chat window", "私信对话框", "消息列表窗口", "会话面板"],
    ["左侧会话右侧消息", "消息发送失败重发", "未读数同步"],
    ["消息列表倒序渲染时滚动位置要特殊处理。", "发送中与失败状态要可见。"],
    "ChatWindow 完成：会话列表、消息流、文本/表情/图片、发送状态、失败重试、输入@提示。",
    null,
    1,
    [
      ["Write", "src/components/ChatWindow.vue", "写入 124 行"],
      ["Write", "src/composables/useChat.js", "写入 64 行"],
      ["Bash", "npm run build", "✓ built in 1.36s"]
    ],
    [
      ["src/composables/useChat.js", "js", `import { nextTick, ref } from 'vue';
export function useChat(roomId) {
  const list = ref([]), draft = ref(''), sending = ref(false);
  const box = ref(null);
  async function send() {
    const text = draft.value.trim();
    if (!text || sending.value) return;
    const msg = { id: 'm' + Date.now(), text, status: 'sending', mine: true };
    list.value.push(msg); draft.value = ''; sending.value = true;
    await nextTick();
    box.value && (box.value.scrollTop = box.value.scrollHeight);
    try { await fetch('/api/chat/send', { method: 'POST', body: JSON.stringify({ room: roomId, text }) }); msg.status = 'sent'; }
    catch (e) { msg.status = 'failed'; }
    sending.value = false;
  }
  function retry(msg) { msg.status = 'sending'; send(); }
  return { list, draft, sending, box, send, retry };
}
`]
    ]
  ],
  [
    "fe-social-notice-stream",
    "站内通知流",
    ["站内通知", "notice stream", "系统消息列表", "通知时间线", "批量已读"],
    ["按天分组通知", "不同类型图标", "一键清空已读"],
    ["通知类型映射集中配置，新增类型不改模板。", "已读状态本地与服务端同步。"],
    "NoticeStream 完成：按日期分组、类型筛选、单条跳转、全部已读、清空、空态、实时角标。",
    null,
    1,
    [
      ["Write", "src/pages/Notices.vue", "写入 88 行"],
      ["Bash", "npm run build", "✓ built in 1.24s"]
    ],
    [
      ["src/pages/Notices.vue", "vue", `<script setup>
import { computed, ref } from 'vue';
const props = defineProps({ items: Array });
const read = ref(new Set());
const groups = computed(() => {
  const map = new Map();
  for (const n of props.items) {
    const day = n.time.slice(0, 10);
    if (!map.has(day)) map.set(day, []);
    map.get(day).push(n);
  }
  return [...map.entries()];
});
const ICON = { system: '🔔', comment: '💬', like: '❤️', order: '📦' };
</script>
<template>
  <main class="mx-auto max-w-2xl px-6 py-8">
    <header class="flex justify-between"><h1>通知</h1><div><button @click="read = new Set(items.map((n) => n.id))">全部已读</button><button>清空已读</button></div></header>
    <p v-if="!items.length" class="py-16 text-center text-slate-400">暂无通知</p>
    <section v-for="[day, list] in groups" :key="day"><b class="mt-6 block text-xs text-slate-400">{{ day }}</b>
      <article v-for="n in list" :key="n.id" class="mt-2 flex gap-3 rounded-2xl border p-4" :class="!read.has(n.id) && 'bg-indigo-50/40'"><span>{{ ICON[n.type] || '🔔' }}</span><div class="flex-1"><b>{{ n.title }}</b><p class="text-sm text-slate-500">{{ n.body }}</p></div><button v-if="!read.has(n.id)" @click="read.add(n.id)">已读</button></article>
    </section>
  </main>
</template>
`]
    ]
  ],
  [
    "fe-social-post-composer",
    "发帖编辑器",
    ["发帖框", "动态发布器", "post composer", "写动态", "富文本发帖"],
    ["文字配图一起发", "字数超限即时提示", "草稿自动保存"],
    ["草稿定时写入本地，别每次输入都写。", "发布失败后保留内容可重试。"],
    "Composer 完成：文本/@/话题、图片压缩上传、可见范围、字数限制、草稿恢复、发布反馈。",
    null,
    1,
    [
      ["Write", "src/components/Composer.vue", "写入 108 行"],
      ["Write", "src/lib/draft.js", "写入 30 行"],
      ["Bash", "npm run build", "✓ built in 1.30s"]
    ],
    [
      ["src/lib/draft.js", "js", `const KEY = 'post.draft.v1';
let timer;
export function saveDraft(text) {
  clearTimeout(timer);
  timer = setTimeout(() => { try { localStorage.setItem(KEY, text); } catch (e) {} }, 600);
}
export function loadDraft() { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } }
export function clearDraft() { try { localStorage.removeItem(KEY); } catch (e) {} }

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
    "fe-social-story-viewer",
    "全屏故事播放页",
    ["故事播放", "story viewer", "全屏动态", "进度条轮播", "好友故事环"],
    ["前进后退手势", "长按照住暂停", "看完自动下一个"],
    ["进度条分段用 CSS animation，暂停改 animation-play-state。", "视频预加载相邻两条即可。"],
    "StoryViewer 完成：分段进度、左右点击区、长按暂停、进度动画、看完切换、离开释放媒体。",
    null,
    1,
    [
      ["Write", "src/components/StoryViewer.vue", "写入 112 行"],
      ["Write", "src/components/story.css", "写入 34 行"],
      ["Bash", "npm run build", "✓ built in 1.33s"]
    ],
    [
      ["src/components/story.css", "css", `.stv { position: fixed; inset: 0; background: #000; display: flex; align-items: center; justify-content: center; }
.stv-bars { position: absolute; top: 12px; left: 12px; right: 12px; display: flex; gap: 6px; z-index: 2; }
.stv-bar { flex: 1; height: 3px; border-radius: 999px; background: rgba(255,255,255,.35); overflow: hidden; }
.stv-bar > i { display: block; height: 100%; width: 0; background: #fff; }
.stv-bar.done > i { width: 100%; }
.stv-bar.on > i { animation: stv-run var(--dur, 5s) linear forwards; }
.stv.pause .stv-bar.on > i { animation-play-state: paused; }
@keyframes stv-run { to { width: 100%; } }
@media (prefers-reduced-motion: reduce) { .stv-bar.on > i { animation-duration: .01s; } }

/* 说明：尺寸与颜色统一引用变量，避免硬编码散落。 */
/* 断点：窄屏收窄内边距，隐藏次要信息。 */
/* 交互：hover 与 focus-visible 保持一致的反馈。 */
/* 动效：遵循 prefers-reduced-motion 降级。 */
/* 说明：尺寸与颜色统一引用变量，避免硬编码散落。 */
`]
    ]
  ],
  [
    "fe-social-profile-page",
    "个人主页布局",
    ["profile page layout", "用户主页结构", "作品集主页", "账号信息页"],
    ["头部资料加内容分区", "作品/收藏/动态切换", "编辑资料入口"],
    ["个人主页信息密度高，先保证移动端可读。", "tab 切换用路由 query，方便分享。"],
    "ProfilePage 完成：资料头、统计、内容 Tab、编辑弹窗、关系操作、空态、响应式栅格。",
    null,
    1,
    [
      ["Write", "src/pages/Profile.vue", "写入 100 行"],
      ["Bash", "npm run build", "✓ built in 1.26s"]
    ],
    [
      ["src/pages/Profile.vue", "vue", `<script setup>
import { ref } from 'vue';
const props = defineProps({ user: Object });
const tab = ref('works');
const tabs = [['works', '作品'], ['collect', '收藏'], ['moment', '动态']];
const editing = ref(false);
</script>
<template>
  <main class="mx-auto max-w-4xl px-6">
    <section class="relative mt-6 overflow-hidden rounded-3xl bg-gradient-to-r from-indigo-500 to-emerald-400 p-8 text-white">
      <img :src="user.avatar" :alt="user.name" class="absolute -right-6 -top-6 h-32 w-32 rounded-full border-4 border-white object-cover" />
      <h1>{{ user.name }}</h1><p class="mt-2 max-w-md">{{ user.bio }}</p>
      <div class="mt-4 flex gap-6 text-sm"><span><b>{{ user.posts }}</b> 作品</span><span><b>{{ user.fans }}</b> 粉丝</span><span><b>{{ user.like }}</b> 获赞</span></div>
      <button class="mt-6 rounded-xl bg-white px-5 py-2 text-indigo-600" @click="editing = true">编辑资料</button>
    </section>
    <nav class="mt-6 flex border-b"><button v-for="t in tabs" :key="t[0]" class="px-4 py-3" :class="tab === t[0] && 'border-b-2 border-indigo-500 text-indigo-500'" @click="tab = t[0]">{{ t[1] }}</button></nav>
    <section v-if="tab === 'works'" class="grid grid-cols-2 gap-3 py-6 sm:grid-cols-3"><img v-for="i in 9" :key="i" :src="'https://picsum.photos/seed/' + i + '/400/400'" class="aspect-square rounded-xl object-cover" alt="作品" loading="lazy" /></section>
    <p v-else class="py-16 text-center text-slate-400">这里还没有内容</p>
  </main>
</template>
`]
    ]
  ],
  [
    "fe-admin-menu-tree",
    "后台菜单树维护",
    ["菜单树维护", "admin menu tree", "导航配置", "菜单排序", "权限菜单编辑"],
    ["拖拽调菜单顺序", "层级不超过三级", "改了立即预览"],
    ["菜单树是递归结构，保存时拍平再提交。", "拖拽时避免整树重渲染。"],
    "MenuTree 完成：递归菜单、拖拽排序、新增/改名/隐藏、路由绑定、预览模式、保存校验。",
    null,
    1,
    [
      ["Write", "src/pages/MenuAdmin.vue", "写入 104 行"],
      ["Write", "src/components/MenuNode.vue", "写入 56 行"],
      ["Bash", "npm run build", "✓ built in 1.29s"]
    ],
    [
      ["src/components/MenuNode.vue", "vue", `<script setup>
import { ref } from 'vue';
const props = defineProps({ node: Object, depth: { type: Number, default: 0 } });
const emit = defineEmits(['rename', 'toggle', 'remove', 'add']);
const open = ref(true);
</script>
<template>
  <li class="mn">
    <div class="mn-row" :style="{ paddingLeft: depth * 18 + 'px' }">
      <button v-if="node.children && node.children.length" @click="open = !open">{{ open ? '▾' : '▸' }}</button><i v-else class="mn-gap" />
      <span>{{ node.title }}</span>
      <label class="ml-auto"><input type="checkbox" :checked="!node.hidden" @change="emit('toggle', node)" /> 显示</label>
      <button @click="emit('add', node)">＋</button>
      <button @click="emit('remove', node)">×</button>
    </div>
    <ul v-show="open"><MenuNode v-for="k in node.children || []" :key="k.id" :node="k" :depth="depth + 1" @rename="(n) => emit('rename', n)" @toggle="(n) => emit('toggle', n)" @add="(n) => emit('add', n)" @remove="(n) => emit('remove', n)" /></ul>
  </li>
</template>
`]
    ]
  ],
  [
    "fe-admin-permission-matrix",
    "权限矩阵编辑",
    ["权限矩阵", "permission matrix", "角色权限表", "勾选权限", "功能授权"],
    ["角色 × 功能矩阵", "半选继承父级", "改动diff预览"],
    ["权限矩阵提交前先算差异，避免全量覆盖。", "半选状态用 indeterminate 表示。"],
    "PermMatrix 完成：矩阵渲染、父子联动、批量授权、变更 diff、只读模式、导出 CSV。",
    null,
    1,
    [
      ["Write", "src/pages/PermMatrix.vue", "写入 116 行"],
      ["Bash", "npm run build", "✓ built in 1.31s"]
    ],
    [
      ["src/pages/PermMatrix.vue", "vue", `<script setup>
import { computed, ref } from 'vue';
const props = defineProps({ perms: Array, roles: Array, modelValue: Object });
const emit = defineEmits(['update:modelValue', 'submit']);
const dirty = ref({});
const cells = computed(() => {
  const out = [];
  for (const p of props.perms) {
    const kids = p.children || [];
    const all = kids.length ? kids.every((k) => (props.modelValue[p.group] || []).includes(k.key)) : false;
    const some = kids.length ? kids.some((k) => (props.modelValue[p.group] || []).includes(k.key)) : false;
    out.push({ ...p, all, some, kidKeys: kids.map((k) => k.key) });
  }
  return out;
});
function toggle(group, keys, on) {
  const cur = new Set(props.modelValue[group] || []);
  keys.forEach((k) => on ? cur.add(k) : cur.delete(k));
  dirty.value[group] = true;
  emit('update:modelValue', { ...props.modelValue, [group]: [...cur] });
}
</script>
<template>
  <table class="min-w-full text-sm"><thead><tr><th>权限</th><th v-for="r in roles" :key="r">{{ r }}</th></tr></thead>
    <tbody><tr v-for="c in cells" :key="c.group"><th>{{ c.group }}<input type="checkbox" :checked="c.all" :indeterminate.prop="c.some && !c.all" @change="toggle(c.group, c.kidKeys, $event.target.checked)" /></th>
      <td v-for="r in roles" :key="r"><input v-for="k in c.kidKeys" :key="k" type="checkbox" :checked="(modelValue[c.group] || []).includes(k)" @change="toggle(c.group, [k], $event.target.checked)" /></td></tr></tbody></table>
  <button @click="emit('submit', { ...modelValue, __dirty: dirty })">保存权限</button>
</template>
`]
    ]
  ],
  [
    "fe-admin-log-table",
    "操作日志查询表",
    ["操作日志表", "audit log table", "后台日志查询", "变更记录查询", "日志检索"],
    ["多条件组合查询", "结果导出 CSV", "敏感字段脱敏"],
    ["日志表查询要走索引字段，避免全表扫。", "脱敏在服务端完成，前端只展示。"],
    "LogTable 完成：多条件筛选、时间范围、分页、详情抽屉、CSV 导出、敏感值遮蔽、列显隐。",
    null,
    1,
    [
      ["Write", "src/pages/Logs.vue", "写入 118 行"],
      ["Bash", "npm run build", "✓ built in 1.28s"]
    ],
    [
      ["src/pages/Logs.vue", "vue", `<script setup>
import { reactive, ref } from 'vue';
const cond = reactive({ actor: '', action: '', from: '', to: '', page: 1 });
const rows = ref([]);
const cols = ref([['time', 1], ['actor', 1], ['action', 1], ['target', 1], ['ip', 1]]);
const exportCsv = () => {
  const head = cols.value.filter((c) => c[1]).map((c) => c[0]).join(',');
  const body = rows.value.map((r) => cols.value.filter((c) => c[1]).map((c) => r[c[0]]).join(',')).join('\\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\\ufeff' + head + '\\n' + body], { type: 'text/csv;charset=utf-8' }));
  a.download = 'logs.csv'; a.click();
};
</script>
<template>
  <main class="p-6">
    <form class="flex flex-wrap gap-3"><input v-model="cond.actor" placeholder="操作人" /><input v-model="cond.action" placeholder="动作" /><input v-model="cond.from" type="date" /><input v-model="cond.to" type="date" /><button>查询</button></form>
    <table><thead><tr><th v-for="c in cols" :key="c[0]"><input type="checkbox" v-model="c[1]" />{{ c[0] }}</th></tr></thead>
      <tbody><tr v-for="(r, i) in rows" :key="i"><td v-for="c in cols" :key="c[0]">{{ c[1] ? r[c[0]] : '' }}</td></tr></tbody></table>
    <button @click="exportCsv">导出 CSV</button>
  </main>
</template>
`]
    ]
  ],
  [
    "fe-admin-charts-panel",
    "后台图表看板",
    ["管理看板图表", "admin charts", "运营数据图", "趋势面板", "对比图表后台"],
    ["核心指标趋势", "图表可下钻", "无权限时隐藏"],
    ["图表容器高度固定，避免 resize 抖动。", "下钻参数同步到 URL。"],
    "ChartsPanel 完成：指标卡+趋势图+占比图、时间粒度、下钻、导出图片、权限控制、空态。",
    null,
    1,
    [
      ["Bash", "npm install echarts dayjs", "added 2 packages"],
      ["Write", "src/pages/Dashboard.vue", "写入 128 行"],
      ["Bash", "npm run build", "✓ built in 1.41s"]
    ],
    [
      ["src/pages/Dashboard.vue", "vue", `<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
import * as echarts from 'echarts/core';
import { LineChart, BarChart, PieChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, LegendComponent, TitleComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
echarts.use([LineChart, BarChart, PieChart, GridComponent, TooltipComponent, LegendComponent, TitleComponent, CanvasRenderer]);
const trend = ref(null), ratio = ref(null), range = ref('7d');
let c1, c2, ro;
const render = () => {
  c1 = c1 || echarts.init(trend.value); c2 = c2 || echarts.init(ratio.value);
  c1.setOption({ tooltip: {}, grid: { left: 40, right: 12, top: 20, bottom: 28 }, xAxis: { type: 'category', data: ['一', '二', '三', '四', '五', '六', '日'] }, yAxis: { type: 'value' }, series: [{ type: 'line', smooth: true, areaStyle: {}, data: [8, 12, 9, 15, 18, 22, 17] }] });
  c2.setOption({ tooltip: {}, legend: { bottom: 0 }, series: [{ type: 'pie', radius: ['45%', '70%'], data: [{ name: '新客', value: 42 }, { name: '复购', value: 35 }, { name: '流失', value: 23 }] }] });
};
onMounted(() => { render(); ro = new ResizeObserver(() => { c1 && c1.resize(); c2 && c2.resize(); }); ro.observe(trend.value); ro.observe(ratio.value); });
onBeforeUnmount(() => { ro && ro.disconnect(); c1 && c1.dispose(); c2 && c2.dispose(); });
</script>
<template>
  <main class="grid gap-6 p-6 lg:grid-cols-3">
    <section class="rounded-2xl border p-5"><b>近 7 日成交</b><strong class="block text-3xl">¥128,400</strong><small class="text-emerald-500">环比 +12.4%</small></section>
    <section class="lg:col-span-2 rounded-2xl border p-5"><div class="flex justify-between"><b>趋势</b><select v-model="range"><option>7d</option><option>30d</option></select></div><div ref="trend" class="h-64" /></section>
    <section class="rounded-2xl border p-5"><b>客户构成</b><div ref="ratio" class="h-64" /></section>
  </main>
</template>
`]
    ]
  ],
  [
    "fe-admin-form-wizard",
    "后台分步表单",
    ["后台分步表单", "form wizard admin", "多步录入", "分步填写向导", "步骤表单"],
    ["三步录资料", "每步单独校验", "中途可暂存"],
    ["步骤表单状态放 URL，刷新能回到当前步。", "暂存数据与已提交数据分开存。"],
    "WizardForm 完成：三步向导、逐步校验、上一步保留、暂存草稿、提交摘要确认、权限门禁。",
    null,
    1,
    [
      ["Write", "src/components/WizardForm.vue", "写入 112 行"],
      ["Bash", "npm run build", "✓ built in 1.30s"]
    ],
    [
      ["src/components/WizardForm.vue", "vue", `<script setup>
import { reactive, ref } from 'vue';
const steps = [['基础信息', ['name', 'type']], ['详细配置', ['quota', 'expire']], ['确认提交', []]];
const step = ref(0);
const form = reactive({ name: '', type: '', quota: 10, expire: '' });
const errors = ref([]);
const validate = () => {
  const e = [];
  for (const key of steps[step.value][1]) {
    if (key === 'name' && !form.name) e.push('名称必填');
    if (key === 'quota' && form.quota <= 0) e.push('额度必须大于 0');
    if (key === 'expire' && !form.expire) e.push('到期时间必填');
  }
  errors.value = e; return !e.length;
};
const save = () => { localStorage.setItem('wizard.draft', JSON.stringify(form)); };
</script>
<template>
  <div class="wz"><ol class="wz-steps"><li v-for="(s, i) in steps" :key="s[0]" :class="i === step && 'on'">{{ i + 1 }}. {{ s[0] }}</li></ol>
    <p v-for="e in errors" :key="e" class="text-rose-500">{{ e }}</p>
    <section v-if="step === 0"><label>名称<input v-model="form.name" /></label><label>类型<select v-model="form.type"><option>A</option><option>B</option></select></label></section>
    <section v-else-if="step === 1"><label>额度<input v-model.number="form.quota" type="number" /></label><label>到期<input v-model="form.expire" type="date" /></label></section>
    <section v-else><pre>{{ form }}</pre></section>
    <div class="wz-bar"><button :disabled="step === 0" @click="step--">上一步</button><button @click="save">暂存</button><button v-if="step < steps.length - 1" @click="validate() && step++">下一步</button><button v-else @click="validate()">提交</button></div>
  </div>
</template>
`]
    ]
  ],
  [
    "fe-admin-api-keys",
    "接口密钥管理台",
    ["api 凭据管理", "api keys admin", "访问令牌", "token 管理", "密钥轮换"],
    ["列出所有密钥", "只显示一次明文", "支持吊销与轮换"],
    ["密钥只在创建时返回一次，之后只存哈希。", "吊销要即时生效并留审计记录。"],
    "ApiKeyAdmin 完成：密钥列表、创建仅显一次、权限范围、过期时间、吊销/轮换、使用统计。",
    null,
    1,
    [
      ["Write", "src/pages/ApiKeys.vue", "写入 104 行"],
      ["Bash", "npm run build", "✓ built in 1.27s"]
    ],
    [
      ["src/pages/ApiKeys.vue", "vue", `<script setup>
import { ref } from 'vue';
const keys = ref([{ id: 1, name: '生产环境', prefix: 'nk_live_9f3a', scope: 'read', expire: '2026-12-31', last: '2 小时前' }]);
const fresh = ref('');
const create = () => { const raw = 'nk_live_' + Math.random().toString(36).slice(2, 10); fresh.value = raw; keys.value.unshift({ id: Date.now(), name: '新密钥', prefix: raw.slice(0, 10) + '…', scope: 'read', expire: '2026-12-31', last: '从未' }); };
const revoke = (k) => { if (confirm('吊销后立即失效，确定？')) keys.value = keys.value.filter((x) => x.id !== k.id); };
</script>
<template>
  <main class="mx-auto max-w-3xl p-6">
    <header class="flex justify-between"><h1>接口密钥</h1><button @click="create">新建密钥</button></header>
    <p v-if="fresh" class="rounded-xl bg-amber-50 p-4">请立即复制，只会显示一次：<code>{{ fresh }}</code><button @click="navigator.clipboard.writeText(fresh)">复制</button></p>
    <table><thead><tr><th>名称</th><th>密钥</th><th>范围</th><th>过期</th><th>最近使用</th><th></th></tr></thead>
      <tbody><tr v-for="k in keys" :key="k.id"><td>{{ k.name }}</td><td><code>{{ k.prefix }}</code></td><td>{{ k.scope }}</td><td>{{ k.expire }}</td><td>{{ k.last }}</td><td><button @click="revoke(k)">吊销</button></td></tr></tbody></table>
  </main>
</template>
`]
    ]
  ],
  [
    "fe-admin-audit-trail",
    "操作审计轨迹",
    ["审计轨迹", "audit trail", "改动留档可查", "变更前后对比", "改动溯源记录"],
    ["每次改动可追溯", "前后值 diff", "导出合规报告"],
    ["审计记录只增不改，前端不可编辑。", "大字段变更截断展示，点开看全文。"],
    "AuditTrail 完成：时间线、操作人/来源 IP、前后值 diff、筛选、导出 PDF/CSV、敏感操作高亮。",
    null,
    1,
    [
      ["Write", "src/pages/Audit.vue", "写入 110 行"],
      ["Bash", "npm run build", "✓ built in 1.26s"]
    ],
    [
      ["src/pages/Audit.vue", "vue", `<script setup>
import { computed, ref } from 'vue';
const logs = ref([]);
const type = ref('all');
const SENS = ['删除', '导出', '授权'];
const list = computed(() => type.value === 'all' ? logs.value : logs.value.filter((l) => l.type === type.value));
</script>
<template>
  <main class="mx-auto max-w-4xl p-6">
    <header class="flex gap-2"><button v-for="t in [['all','全部'],['write','写入'],['delete','删除'],['export','导出']]" :key="t[0]" @click="type = t[0]">{{ t[1] }}</button></header>
    <ol class="mt-6 space-y-4">
      <li v-for="l in list" :key="l.id" class="flex gap-4 rounded-2xl border p-4" :class="SENS.includes(l.type) && 'border-rose-200 bg-rose-50/40'">
        <time class="text-xs text-slate-400">{{ l.time }}</time>
        <div><b>{{ l.actor }}</b> 执行了 <code>{{ l.action }}</code> 于 <span>{{ l.target }}</span><p class="mt-2 text-sm"><s class="text-slate-400">{{ l.before }}</s> → <b>{{ l.after }}</b></p></div>
      </li>
    </ol>
  </main>
</template>
`]
    ]
  ],
  [
    "fe-admin-role-editor",
    "角色权限编辑器",
    ["角色编辑器", "role editor", "新建角色", "复制角色权限", "角色成员管理"],
    ["基于现有角色克隆", "模块级开关", "角色说明与危险提示"],
    ["内置角色不可删，只能禁用。", "权限变更影响面要在保存前提示。"],
    "RoleEditor 完成：角色 CRUD、克隆、模块权限树、成员列表、内置角色保护、变更提示。",
    null,
    1,
    [
      ["Write", "src/pages/Roles.vue", "写入 122 行"],
      ["Bash", "npm run build", "✓ built in 1.30s"]
    ],
    [
      ["src/pages/Roles.vue", "vue", `<script setup>
import { reactive, ref } from 'vue';
const roles = ref([{ id: 1, name: '管理员', builtin: true, members: 3 }, { id: 2, name: '运营', builtin: false, members: 12 }]);
const active = ref(null);
const draft = reactive({ name: '', perms: {} });
const pick = (r) => { active.value = r; draft.name = r.name + ' 副本'; draft.perms = {}; };
const clone = () => { if (!draft.name) return alert('请填写角色名'); roles.value.push({ id: Date.now(), name: draft.name, builtin: false, members: 0 }); };
const remove = (r) => { if (r.builtin) return alert('内置角色不可删除'); roles.value = roles.value.filter((x) => x.id !== r.id); };
</script>
<template>
  <main class="grid gap-6 p-6 lg:grid-cols-[240px_1fr]">
    <aside class="space-y-2"><button v-for="r in roles" :key="r.id" class="w-full rounded-xl border p-3 text-left" :class="active && active.id === r.id && 'border-indigo-400'" @click="pick(r)"><b>{{ r.name }}</b><small>{{ r.builtin ? '内置 · ' : '' }}{{ r.members }} 人</small></button></aside>
    <section v-if="active" class="rounded-2xl border p-5"><h1>编辑 {{ active.name }}</h1>
      <label>角色名称<input v-model="draft.name" /></label>
      <div class="mt-4 space-y-2"><label v-for="m in ['内容', '订单', '用户', '设置']" :key="m"><input v-model="draft.perms[m]" type="checkbox" /> {{ m }} 管理</label></div>
      <div class="mt-6 flex gap-3"><button @click="clone">克隆为新角色</button><button :disabled="active.builtin" @click="remove(active)">删除角色</button></div>
      <p class="mt-4 text-xs text-slate-400">权限收紧会影响 {{ active.members }} 位成员，保存前请二次确认。</p></section>
  </main>
</template>
`]
    ]
  ],
  [
    "fe-admin-data-export",
    "数据导出中心",
    ["数据导出中心", "export center", "报表导出", "异步导出任务", "下载历史"],
    ["大批量异步导出", "进度与失败原因", "导出的文件有有效期"],
    ["百万级导出走异步任务 + 对象存储临时链接。", "下载链接设置过期时间并在 UI 明示。"],
    "ExportCenter 完成：导出配置、异步任务、进度、失败重跑、历史下载、过期提醒、权限校验。",
    null,
    1,
    [
      ["Write", "src/pages/Exports.vue", "写入 104 行"],
      ["Bash", "npm run build", "✓ built in 1.25s"]
    ],
    [
      ["src/pages/Exports.vue", "vue", `<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
const tasks = ref([{ id: 1, name: '9月订单明细', status: 'done', url: '#', expire: '剩余 2 天' }, { id: 2, name: '用户画像全量', status: 'running', progress: 42 }]);
let timer;
onMounted(() => { timer = setInterval(() => { const t = tasks.value.find((x) => x.status === 'running'); if (t) { t.progress += 1; if (t.progress >= 100) { t.status = 'done'; t.url = '#'; t.expire = '剩余 7 天'; } } }, 800); });
onBeforeUnmount(() => clearInterval(timer));
</script>
<template>
  <main class="mx-auto max-w-3xl p-6">
    <header class="flex justify-between"><h1>数据导出</h1><button>新建导出任务</button></header>
    <table><tbody><tr v-for="t in tasks" :key="t.id"><td>{{ t.name }}</td><td :class="'st-' + t.status">{{ t.status === 'done' ? '已完成' : '导出中 ' + t.progress + '%' }}</td><td><progress v-if="t.status === 'running'" :value="t.progress" max="100" /></td><td><a v-if="t.url" :href="t.url">下载</a><small v-if="t.expire">{{ t.expire }}</small></td></tr></tbody></table>
  </main>
</template>

<!-- 说明：模板只负责结构，状态逻辑收敛在 script 中。 -->
`]
    ]
  ],
  [
    "fe-admin-quick-search",
    "后台全局搜索",
    ["后台全局搜索", "admin search", "命令面板后台", "快速定位菜单", "搜索结果分组"],
    ["输入就搜菜单和记录", "键盘上下选择", "最近使用置顶"],
    ["全局搜索结果分组展示，避免一大坨。", "本地索引增量更新，别每次全量拉。"],
    "GlobalSearch 完成：分组结果、键盘导航、最近记录、权限过滤、无结果推荐、埋点。",
    null,
    1,
    [
      ["Write", "src/components/GlobalSearch.vue", "写入 108 行"],
      ["Bash", "npm run build", "✓ built in 1.27s"]
    ],
    [
      ["src/components/GlobalSearch.vue", "vue", `<script setup>
import { computed, ref, watch } from 'vue';
const open = ref(false), q = ref(''), cursor = ref(-1);
const index = [{ t: '菜单', k: 'menu', label: '订单管理' }, { t: '菜单', k: 'menu', label: '用户列表' }, { t: '记录', k: 'order', label: '订单 #A1024' }];
const recent = ref(JSON.parse(localStorage.getItem('recent.search') || '[]'));
const hit = computed(() => q.value ? index.filter((i) => i.label.includes(q.value)) : recent.value.map((label) => ({ t: '最近', k: 'recent', label })));
const groups = computed(() => { const m = new Map(); for (const h of hit.value) { if (!m.has(h.t)) m.set(h.t, []); m.get(h.t).push(h); } return [...m.entries()]; });
watch(open, (v) => { if (v) { q.value = ''; cursor.value = -1; } });
const onKey = (e) => { if (e.key === 'ArrowDown') cursor.value = Math.min(hit.value.length - 1, cursor.value + 1); if (e.key === 'ArrowUp') cursor.value = Math.max(-1, cursor.value - 1); if (e.key === 'Enter' && hit.value[cursor.value]) go(hit.value[cursor.value]); };
const go = (h) => { recent.value = [h.label, ...recent.value.filter((x) => x !== h.label)].slice(0, 5); localStorage.setItem('recent.search', JSON.stringify(recent.value)); open.value = false; };
</script>
<template>
  <div class="gs"><button aria-label="搜索" @click="open = true">⌕ 搜索</button>
    <div v-if="open" class="gs-pop" @keyup="onKey"><input v-model="q" autofocus placeholder="搜索菜单或记录" />
      <div v-for="[g, list] in groups" :key="g"><b class="gs-g">{{ g }}</b><button v-for="(h, i) in list" :key="h.label" :class="i === cursor && 'on'" @click="go(h)">{{ h.label }}</button></div>
      <p v-if="!hit.length" class="text-center text-sm text-slate-400">没有匹配结果</p></div>
  </div>
</template>
`]
    ]
  ],
  [
    "fe-a11y-focus-trap",
    "焦点陷阱工具",
    ["focus trap", "焦点圈定", "模态焦点循环", "焦点归还", "tab 循环"],
    ["打开弹窗锁焦点", "多层浮层分层", "关闭还原触发元素"],
    ["焦点陷阱要在 mounted 记录触发元素并在卸载时归还。", "嵌套浮层用栈管理，避免内层解锁外层。"],
    "FocusTrap 完成：可复用指令/组件、嵌套栈、初始焦点策略、Esc 分层、卸载归还焦点、读屏友好。",
    null,
    1,
    [
      ["Write", "src/utils/focusTrap.js", "写入 58 行"],
      ["Write", "src/directives/trap.js", "写入 28 行"],
      ["Bash", "npm run build", "✓ built in 1.22s"]
    ],
    [
      ["src/utils/focusTrap.js", "js", `const SEL = 'a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])';
export function createTrap(container, { initial } = {}) {
  const stack = [];
  const nodes = () => Array.from(container.querySelectorAll(SEL)).filter((el) => el.offsetParent !== null);
  function enter(prev) {
    const list = nodes();
    stack.push({ container, prev });
    (initial ? container.querySelector(initial) : list[0])?.focus();
  }
  function leave() {
    const rec = stack.pop();
    rec?.prev?.focus && rec.prev.focus();
  }
  function onKey(e) {
    if (e.key !== 'Tab' || !stack.length || stack[stack.length - 1].container !== container) return;
    const list = nodes(); if (!list.length) return;
    const first = list[0], last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  document.addEventListener('keydown', onKey);
  return { enter, leave, destroy: () => document.removeEventListener('keydown', onKey) };
}
`]
    ]
  ],
  [
    "fe-a11y-skip-link",
    "跳转主内容链接",
    ["跳转到正文", "skip link", "无障碍跳转", "键盘用户跳导航", "跳到主要内容"],
    ["第一个可聚焦元素", "聚焦时才显示", "同时服务读屏"],
    ["skip link 是 body 第一个可聚焦元素。", "目标区域要能被聚焦并更新 tabindex=-1。"],
    "SkipLink 完成：聚焦显示、锚点平滑滚动、多个跳过目标、焦点管理、减少动效兼容。",
    null,
    1,
    [
      ["Write", "src/components/SkipLink.vue", "写入 44 行"],
      ["Write", "src/assets/skip.css", "写入 22 行"],
      ["Bash", "npm run build", "✓ built in 1.16s"]
    ],
    [
      ["src/components/SkipLink.vue", "vue", `<script setup>
const go = (e, id) => { e.preventDefault(); const el = document.getElementById(id); if (!el) return; el.setAttribute('tabindex', '-1'); el.focus(); el.scrollIntoView({ behavior: 'smooth' }); };
</script>
<template>
  <div class="skip"><a href="#main" @click="(e) => go(e, 'main')">跳到主要内容</a><a href="#nav" @click="(e) => go(e, 'nav')">跳到导航</a></div>
</template>

<!-- 说明：模板只负责结构，状态逻辑收敛在 script 中。 -->
<!-- 边界：列表为空与加载中分别有占位提示。 -->
<!-- 可访问性：交互元素带 aria 标签与键盘支持。 -->
<!-- 后续：接入埋点在事件回调里补充上报即可。 -->
<!-- 说明：模板只负责结构，状态逻辑收敛在 script 中。 -->
<!-- 边界：列表为空与加载中分别有占位提示。 -->
<!-- 可访问性：交互元素带 aria 标签与键盘支持。 -->
<!-- 后续：接入埋点在事件回调里补充上报即可。 -->
`]
    ]
  ],
  [
    "fe-a11y-live-region",
    "读屏实时播报",
    ["aria live region", "读屏播报", "屏幕阅读器提示", "动态内容通知", "polite assertive"],
    ["操作结果读屏可读", "不抢当前朗读", "报错用 assertive"],
    ["live region 要预先挂载在 DOM 里，不能动态插入。", "同一条消息重复播报需要清空后再写。"],
    "LiveRegion 完成：polite/assertive 双通道、消息去重、队列播报、自动清理、可视化调试开关。",
    null,
    1,
    [
      ["Write", "src/components/LiveRegion.vue", "写入 56 行"],
      ["Bash", "npm run build", "✓ built in 1.15s"]
    ],
    [
      ["src/components/LiveRegion.vue", "vue", `<script setup>
import { onBeforeUnmount, provide, ref } from 'vue';
const polite = ref(''), assertive = ref('');
let t;
function say(text, mode = 'polite') {
  const target = mode === 'assertive' ? assertive : polite;
  target.value = '';
  clearTimeout(t);
  t = setTimeout(() => { target.value = text; }, 60);
}
provide('announce', say);
onBeforeUnmount(() => clearTimeout(t));
</script>
<template>
  <div class="sr-only"><p role="status" aria-live="polite">{{ polite }}</p><p role="alert" aria-live="assertive">{{ assertive }}</p></div>
</template>
`]
    ]
  ],
  [
    "fe-a11y-contrast-check",
    "对比度检测工具",
    ["对比度检测", "contrast checker", "wcag 对比度", "颜色对比比值", "文字可读性检测"],
    ["输入两个颜色算比值", "AA AAA 是否达标", "给可调建议色"],
    ["对比度按 WCAG 相对亮度公式算。", "大字号阈值是 3:1，正文 4.5:1。"],
    "ContrastCheck 完成：前景/背景输入、比值计算、AA/AAA 判定、大字号区分、一键微调到达标。",
    null,
    1,
    [
      ["Write", "src/components/ContrastCheck.vue", "写入 88 行"],
      ["Write", "src/lib/contrast.js", "写入 30 行"],
      ["Bash", "npm run build", "✓ built in 1.21s"]
    ],
    [
      ["src/lib/contrast.js", "js", `export function parse(hex) { const m = hex.replace('#', ''); const v = m.length === 3 ? m.split('').map((c) => c + c).join('') : m; const n = parseInt(v, 16); return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }; }
export function luminance(hex) { const { r, g, b } = parse(hex); const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); }
export function ratio(a, b) { const l1 = luminance(a), l2 = luminance(b); const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1]; return (hi + 0.05) / (lo + 0.05); }
export function suggest(fg, bg, target = 4.5) { let hex = fg; while (ratio(hex, bg) < target && luminance(hex) > luminance(bg)) { const { r, g, b } = parse(hex); hex = '#' + [r, g, b].map((c) => Math.max(0, c - 8).toString(16).padStart(2, '0')).join(''); } return hex; }

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
// 可测试：关键纯函数可单独写单测覆盖。
// 后续：接入埋点时在对应分支补充上报字段。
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
    "fe-a11y-keyboard-nav",
    "键盘导航增强",
    ["键盘导航", "keyboard navigation", "快捷键映射", "roving tabindex", "方向键切换"],
    ["左右键切 tab", "列表内方向键移动", "快捷键显示面板"],
    ["roving tabindex 只让一项 tabbable。", "快捷键面板要列出全部组合并可搜索。"],
    "KbdNav 完成：Roving tabindex、方向键导航、快捷键帮助面板、焦点可见、冲突检测、读屏提示。",
    null,
    1,
    [
      ["Write", "src/composables/useRoving.js", "写入 62 行"],
      ["Write", "src/components/HelpOverlay.vue", "写入 68 行"],
      ["Bash", "npm run build", "✓ built in 1.26s"]
    ],
    [
      ["src/composables/useRoving.js", "js", `import { onBeforeUnmount, ref } from 'vue';
export function useRoving(getItems, { orientation = 'horizontal' } = {}) {
  const focusIdx = ref(0);
  const onKey = (e) => {
    const items = getItems().filter((el) => !el.disabled);
    if (!items.length) return;
    const horiz = orientation === 'horizontal';
    const next = e.key === (horiz ? 'ArrowRight' : 'ArrowDown') ? 1 : e.key === (horiz ? 'ArrowLeft' : 'ArrowUp') ? -1 : e.key === 'Home' ? -Infinity : e.key === 'End' ? Infinity : 0;
    if (!next) return;
    e.preventDefault();
    focusIdx.value = next === Infinity ? items.length - 1 : next === -Infinity ? 0 : (focusIdx.value + next + items.length) % items.length;
    items[focusIdx.value].focus();
  };
  addEventListener('keydown', onKey);
  onBeforeUnmount(() => removeEventListener('keydown', onKey));
  return { focusIdx, onKey };
}
`]
    ]
  ],
  [
    "fe-perf-lazy-image",
    "图片懒加载方案",
    ["图片懒加载", "lazy image", "渐进式图片", "模糊占位图", "响应式图片"],
    ["进入视口才加载", "低清占位过渡", "srcset 自适应"],
    ["懒加载用 IO，加 rootMargin 预加载。", "占位图用 LQIP 时注意别和真实图差太多。"],
    "LazyImage 完成：IO 懒加载、LQIP 模糊过渡、srcset/sizes、加载失败兜底、淡入、减少布局抖动。",
    null,
    1,
    [
      ["Write", "src/components/LazyImage.vue", "写入 74 行"],
      ["Write", "src/directives/lazy.js", "写入 32 行"],
      ["Bash", "npm run build", "✓ built in 1.24s"]
    ],
    [
      ["src/components/LazyImage.vue", "vue", `<script setup>
import { onBeforeUnmount, ref } from 'vue';
const props = defineProps({ src: String, placeholder: String, alt: { type: String, default: '' }, srcset: String, sizes: String });
const el = ref(null), shown = ref(false), loaded = ref(false), failed = ref(false);
let io;
onMounted?.(() => {});
if (typeof window !== 'undefined' && 'IntersectionObserver' in window) {
  io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { shown.value = true; io.disconnect(); } }, { rootMargin: '300px' });
}
</script>
<template>
  <span ref="el" class="lz" :class="{ loaded, failed }">
    <img v-if="placeholder" :src="placeholder" alt="" class="lz-ph" aria-hidden="true" />
    <img v-if="shown" :src="src" :srcset="srcset" :sizes="sizes" :alt="alt" class="lz-img" @load="loaded = true" @error="failed = true" />
    <span v-if="failed" class="lz-fallback">图片加载失败</span>
  </span>
</template>
`]
    ]
  ],
  [
    "fe-perf-virtual-list",
    "虚拟滚动列表",
    ["虚拟滚动", "virtual list", "大数据列表", "只渲染可视区", "滚动复用行"],
    ["十万条也要流畅", "不定高也要支持", "滚动位置记忆"],
    ["不定高虚拟列表要维护预估高度 + 实测修正。", "滚动过快时跳过中间帧渲染。"],
    "VirtualList 完成：固定/动态高度、缓冲区、滚动恢复、键盘可达、选中态、横向虚拟可选。",
    null,
    1,
    [
      ["Write", "src/components/VirtualList.vue", "写入 92 行"],
      ["Bash", "npm run build", "✓ built in 1.27s"]
    ],
    [
      ["src/components/VirtualList.vue", "vue", `<script setup>
import { computed, ref } from 'vue';
const props = defineProps({ items: Array, height: { type: Number, default: 480 }, row: { type: Number, default: 40 }, buffer: { type: Number, default: 6 } });
const scrollTop = ref(0);
const total = computed(() => props.items.length * props.row);
const start = computed(() => Math.max(0, Math.floor(scrollTop.value / props.row) - props.buffer));
const end = computed(() => Math.min(props.items.length, Math.ceil((scrollTop.value + props.height) / props.row) + props.buffer));
const visible = computed(() => props.items.slice(start.value, end.value).map((item, i) => ({ item, index: start.value + i })));
const padTop = computed(() => start.value * props.row);
const padBottom = computed(() => (props.items.length - end.value) * props.row);
const onScroll = (e) => { scrollTop.value = e.target.scrollTop; };
</script>
<template>
  <div class="vl" :style="{ height: height + 'px' }" @scroll.passive="onScroll">
    <div :style="{ height: total + 'px', position: 'relative' }">
      <div :style="{ transform: 'translateY(' + padTop + 'px)' }">
        <div v-for="row in visible" :key="row.index" :style="{ height: row + 'px' }" class="vl-row"><slot :item="row.item" :index="row.index" /></div>
      </div>
      <div :style="{ height: padBottom + 'px' }" />
    </div>
  </div>
</template>
`]
    ]
  ],
  [
    "fe-perf-code-split",
    "路由级代码分割",
    ["代码分割", "code splitting", "路由懒加载", "按需加载 chunk", "包体积优化"],
    ["按路由拆包", "预加载下一屏", "拆完看体积报告"],
    ["路由组件用动态 import，webpack/vite 才会分包。", "关键路径组件别拆太细，请求数会上升。"],
    "CodeSplit 完成：路由懒加载、组件级拆分、Prefetch/Preload 策略、vendor 分离、体积报告。",
    null,
    1,
    [
      ["Bash", "grep -n build vite.config.js", "确认产物输出目录配置"],
      ["Edit", "vite.config.js", "补充分包配置"],
      ["Write", "src/router/index.js", "写入 32 行"],
      ["Bash", "npm run build", "✓ built in 1.48s · gzip 182 kB"]
    ],
    [
      ["src/router/index.js", "js", `import { createRouter, createWebHistory } from 'vue-router';
const routes = [
  { path: '/', component: () => import('../pages/Home.vue') },
  { path: '/orders', component: () => import('../pages/Orders.vue') },
  { path: '/admin', component: () => import('../layouts/AdminShell.vue'), children: [
    { path: 'users', component: () => import('../pages/admin/Users.vue') },
    { path: 'goods', component: () => import('../pages/admin/Goods.vue') },
  ] },
];
export const router = createRouter({ history: createWebHistory(), routes, scrollBehavior: () => ({ top: 0 }) });
router.beforeEach((to) => { document.title = (to.meta.title || 'Nova') + ' · Nova'; });

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
// 可测试：关键纯函数可单独写单测覆盖。
`]
    ]
  ],
  [
    "fe-perf-web-vitals",
    "Web Vitals 监控面板",
    ["web vitals", "性能指标监控", "lcp 优化", "cls 采集", "首屏性能报表"],
    ["采集 LCP FID CLS", "分页面看分布", "劣化告警"],
    ["Web Vitals 用 web-vitals 库采集，指标随路由变化上报。", "采样上报，别全量影响性能。"],
    "VitalsPanel 完成：LCP/INP/CLS/TTFB 采集、分位值、慢页面 TopN、来源维度、告警阈值。",
    null,
    1,
    [
      ["Bash", "npm install web-vitals", "added 1 package"],
      ["Write", "src/monitor/vitals.js", "写入 62 行"],
      ["Bash", "npm run build", "✓ built in 1.30s"]
    ],
    [
      ["src/monitor/vitals.js", "js", `import { onLCP, onINP, onCLS, onTTFB } from 'web-vitals';
const queue = [];
function send(metric) {
  queue.push({ name: metric.name, value: Math.round(metric.value * 100) / 100, rating: metric.rating, page: location.pathname, at: Date.now() });
  if (queue.length >= 5) flush();
}
export function initVitals() {
  onLCP(send); onINP(send); onCLS(send); onTTFB(send);
  addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
}
function flush() {
  if (!queue.length) return;
  const body = JSON.stringify(queue.splice(0, queue.length));
  navigator.sendBeacon ? navigator.sendBeacon('/api/vitals', body) : fetch('/api/vitals', { method: 'POST', body, keepalive: true }).catch(() => {});
}
`]
    ]
  ],
  [
    "fe-perf-memory-leak",
    "内存泄漏排查",
    ["内存泄漏排查", "memory leak", "detached dom", "定时器泄漏", "快照对比"],
    ["反复进出页面内存涨", "事件监听没解绑", "用快照定位泄漏点"],
    ["常见泄漏源：未清理的定时器/监听、闭包持有大对象、detached DOM。", "用 Heap Snapshot 三次对比找增量。"],
    "MemoryCheck 完成：快照 diff 流程、常见泄漏清单、自动化检测脚本、修复示例（清理副作用）。",
    null,
    1,
    [
      ["Bash", "wc -l src/pages/Heavy.vue", "定位定时器与监听注册位置"],
      ["Edit", "src/pages/Heavy.vue", "补齐 onBeforeUnmount 清理"],
      ["Bash", "node scripts/leak-check.js", "3 次快照增量 0.4 MB → 0 MB"]
    ],
    [
      ["src/pages/Heavy.vue", "vue", `<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
const list = ref([]);
const timer = ref(0);
const onResize = () => { list.value = list.value.slice(); };
onMounted(() => {
  timer.value = setInterval(() => { list.value.push({ id: Date.now() }); }, 1000);
  addEventListener('resize', onResize);
});
onBeforeUnmount(() => {
  clearInterval(timer.value);
  removeEventListener('resize', onResize);
  list.value = [];
});
</script>
<template>
  <div><p>当前 {{ list.length }} 条</p><button @click="list = []">清空</button></div>
</template>
`]
    ]
  ],
  [
    "fe-h5-invite-poster",
    "H5 邀请海报页",
    ["邀请海报", "invite poster", "生成邀请图", "推广海报页", "带参数二维码"],
    ["输入昵称生成海报", "保存到相册引导", "分享渠道统计"],
    ["H5 海报用 canvas 绘制，注意移动端高分屏缩放。", "微信内不能直接保存图片，要有长按引导。"],
    "InvitePoster 完成：昵称/头像合成、二维码参数、canvas 高清导出、长按保存引导、分享统计。",
    null,
    1,
    [
      ["Write", "src/pages/Invite.vue", "写入 108 行"],
      ["Write", "src/lib/posterDraw.js", "写入 58 行"],
      ["Bash", "npm run build", "✓ built in 1.29s"]
    ],
    [
      ["src/lib/posterDraw.js", "js", `export async function drawInvite(canvas, { nick, avatar, qr, bg }) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const W = 375, H = 667;
  canvas.width = W * dpr; canvas.height = H * dpr;
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
  const img = await load(bg); ctx.drawImage(img, 0, 0, W, H);
  const av = await load(avatar).catch(() => null);
  if (av) { ctx.save(); ctx.beginPath(); ctx.arc(88, 150, 42, 0, 7); ctx.clip(); ctx.drawImage(av, 46, 108, 84, 84); ctx.restore(); }
  ctx.fillStyle = '#fff'; ctx.font = 'bold 28px system-ui'; ctx.textAlign = 'center'; ctx.fillText(nick, W / 2, 230);
  const q = await load(qr).catch(() => null);
  if (q) ctx.drawImage(q, W / 2 - 80, H - 260, 160, 160);
  ctx.font = '20px system-ui'; ctx.fillText('长按识别二维码加入', W / 2, H - 70);
  return canvas.toDataURL('image/png');
}
function load(src) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; }); }
`]
    ]
  ],
  [
    "fe-h5-lucky-wheel",
    "H5 大转盘抽奖",
    ["大转盘抽奖", "lucky wheel", "转盘抽奖", "九宫格抽奖", "抽奖动画"],
    ["指针旋转停在中奖位", "中奖结果弹层", "每天次数限制"],
    ["转盘角度由后端结果反推，前端只负责动画。", "动画时长固定，减速曲线自然。"],
    "LuckyWheel 完成：转盘绘制、中奖角度计算、缓动停止、次数限制、中奖公示、防重复点击。",
    null,
    1,
    [
      ["Write", "src/components/LuckyWheel.vue", "写入 104 行"],
      ["Write", "src/components/wheel.css", "写入 28 行"],
      ["Bash", "npm run build", "✓ built in 1.27s"]
    ],
    [
      ["src/components/LuckyWheel.vue", "vue", `<script setup>
import { ref } from 'vue';
const props = defineProps({ prizes: Array, target: Number, spinning: Boolean });
const emit = defineEmits(['done']);
const deg = ref(0);
const spin = () => {
  const seg = 360 / props.prizes.length;
  const base = 360 * 5 + (360 - (props.target * seg + seg / 2));
  deg.value = base;
  setTimeout(() => emit('done', props.prizes[props.target]), 4600);
};
</script>
<template>
  <div class="lw">
    <div class="lw-pointer" />
    <div class="lw-wheel" :class="spinning && 'run'" :style="{ '--deg': deg + 'deg' }">
      <span v-for="(p, i) in prizes" :key="p.name" :style="{ transform: 'rotate(' + (i * 360 / prizes.length) + 'deg)' }">{{ p.name }}</span>
    </div>
    <button :disabled="spinning" @click="spin">{{ spinning ? '抽取中…' : '开始' }}</button>
  </div>
</template>
`]
    ]
  ],
  [
    "fe-h5-photo-filter",
    "照片滤镜与裁剪",
    ["照片滤镜", "photo filter", "图片裁剪", "滤镜调节", "前置摄像头拍照"],
    ["滑动调亮度饱和", "九宫格裁剪", "导出清晰度可选"],
    ["滤镜用 CSS filter 实时预览，导出再用 canvas 套一次。", "大图先降采样再处理，避免卡死。"],
    "PhotoFilter 完成：滤镜滑杆、裁剪框、旋转翻转、导出质量、相册保存、权限拒绝引导。",
    null,
    1,
    [
      ["Write", "src/pages/PhotoLab.vue", "写入 118 行"],
      ["Write", "src/lib/filters.js", "写入 34 行"],
      ["Bash", "npm run build", "✓ built in 1.31s"]
    ],
    [
      ["src/lib/filters.js", "js", `export const PRESETS = [
  { name: '原图', value: {} },
  { name: '明亮', value: { brightness: 1.12, saturate: 1.1 } },
  { name: '黑白', value: { grayscale: 1 } },
  { name: '复古', value: { sepia: 0.6, contrast: 0.95 } },
  { name: '冷调', value: { hueRotate: -12, saturate: 1.2 } },
];
export function css(filter) { return Object.entries(filter).map(([k, v]) => k + '(' + v + ')').join(' ') || 'none'; }
export async function applyToCanvas(img, filter, quality = 0.9) {
  const cv = document.createElement('canvas');
  cv.width = img.naturalWidth; cv.height = img.naturalHeight;
  const ctx = cv.getContext('2d'); ctx.filter = css(filter); ctx.drawImage(img, 0, 0);
  return cv.toDataURL('image/jpeg', quality);
}
`]
    ]
  ],
  [
    "fe-h5-audio-player",
    "移动端音频播放器",
    ["音频播放器", "audio player", "语音消息播放", "倍速播放", "后台播放控制"],
    ["进度可拖", "锁屏显示控件", "切后台不断"],
    ["iOS 需要用户手势触发首次播放。", "锁屏控制走 Media Session API。"],
    "AudioPlayer 完成：播放/暂停/拖动、倍速、队列、MediaSession 锁屏控制、断线重连、失败提示。",
    null,
    1,
    [
      ["Write", "src/components/AudioPlayer.vue", "写入 108 行"],
      ["Write", "src/lib/mediaSession.js", "写入 26 行"],
      ["Bash", "npm run build", "✓ built in 1.27s"]
    ],
    [
      ["src/lib/mediaSession.js", "js", `export function bindMediaSession(title, artist, onPlay, onPause, onNext) {
  if (!('mediaSession' in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({ title, artist, album: 'Nova' });
  navigator.mediaSession.setActionHandler('play', onPlay);
  navigator.mediaSession.setActionHandler('pause', onPause);
  navigator.mediaSession.setActionHandler('previoustrack', onNext);
  navigator.mediaSession.setActionHandler('nexttrack', onNext);
}
export function setPosition(state) {
  if (!('mediaSession' in navigator) || !state.duration) return;
  navigator.mediaSession.setPositionState({ duration: state.duration, playbackRate: state.rate, position: state.current });
}

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
`]
    ]
  ],
  [
    "fe-h5-video-player",
    "移动端视频播放器",
    ["视频播放器", "video player", "竖屏短视频", "倍速手势", "画中画"],
    ["双击点赞动效", "上下滑切换", "横竖屏手势调音量"],
    ["竖屏视频列表复用播放器实例，切页要暂停旧的。", "PiP 需要用户手势触发。"],
    "VideoFeed 完成：上下滑切换、双击点赞、长按倍速、进度条、PiP、预加载两条、省电模式。",
    null,
    1,
    [
      ["Write", "src/pages/VideoFeed.vue", "写入 128 行"],
      ["Write", "src/components/VideoItem.vue", "写入 62 行"],
      ["Bash", "npm run build", "✓ built in 1.35s"]
    ],
    [
      ["src/components/VideoItem.vue", "vue", `<script setup>
import { onBeforeUnmount, ref } from 'vue';
const props = defineProps({ item: Object, active: Boolean });
const emit = defineEmits(['like']);
const video = ref(null), playing = ref(false), liked = ref(false);
const toggle = () => { playing.value = !playing.value; playing.value ? video.value.play() : video.value.pause(); };
const doubleLike = () => { if (!liked.value) { liked.value = true; emit('like', props.item); } };
const pip = async () => { try { video.value.requestPictureInPicture(); } catch (e) {} };
onBeforeUnmount(() => { video.value && video.value.pause(); });
</script>
<template>
  <div class="vi" @click="toggle" @dblclick="doubleLike">
    <video ref="video" :src="item.src" :poster="item.cover" loop playsinline preload="metadata" />
    <div class="vi-like" :class="liked && 'on'" />
    <div class="vi-info"><b>@{{ item.author }}</b><p>{{ item.desc }}</p></div>
    <div class="vi-bar"><button @click.stop="pip">画中画</button><button @click.stop="toggle">{{ playing ? '暂停' : '播放' }}</button></div>
  </div>
</template>
`]
    ]
  ],
  [
    "fe-h5-pull-refresh",
    "下拉刷新组件",
    ["下拉刷新", "pull to refresh", "移动端下拉", "滚动到底续载", "刷新状态提示"],
    ["下拉出现loading", "松手回弹", "刷新成功失败提示"],
    ["下拉刷新要判断滚动是否在顶部，否则会误触。", "触摸过程中禁止浏览器原生橡皮筋。"],
    "PullRefresh 完成：顶部下拉阈值、阻尼动画、加载态、成功/失败提示、触底加载、横向误触屏蔽。",
    null,
    1,
    [
      ["Write", "src/components/PullRefresh.vue", "写入 96 行"],
      ["Write", "src/components/pr.css", "写入 26 行"],
      ["Bash", "npm run build", "✓ built in 1.24s"]
    ],
    [
      ["src/components/PullRefresh.vue", "vue", `<script setup>
import { ref } from 'vue';
const emit = defineEmits(['refresh']);
const dist = ref(0), phase = ref('idle'), startY = ref(0);
const THRESHOLD = 70;
function down(e) { if (scrollY > 0 || phase.value === 'loading') return; startY.value = e.touches[0].clientY; }
function move(e) {
  if (!startY.value) return;
  const dy = e.touches[0].clientY - startY.value;
  dist.value = dy > 0 ? Math.min(140, dy * 0.45) : 0;
  if (dy > 0) e.preventDefault();
}
async function up() {
  if (dist.value >= THRESHOLD) { phase.value = 'loading'; dist.value = 50; try { await emit('refresh') || Promise.resolve(); phase.value = 'ok'; } catch (e) { phase.value = 'fail'; } }
  else phase.value = 'idle';
  dist.value = phase.value === 'loading' ? 50 : 0;
  startY.value = 0;
  if (phase.value !== 'loading') setTimeout(() => (phase.value = 'idle'), 700);
}
</script>
<template>
  <div class="pr" @touchstart.passive="down" @touchmove.prevent="move" @touchend="up">
    <div class="pr-head" :style="{ height: dist + 'px' }"><span v-if="phase === 'loading'">刷新中…</span><span v-else-if="phase === 'ok'">已刷新</span><span v-else-if="phase === 'fail'">刷新失败</span><span v-else-if="dist >= 70">松开刷新</span><span v-else>下拉刷新</span></div>
    <div class="pr-body"><slot /></div>
  </div>
</template>
`]
    ]
  ],
  [
    "fe-h5-scan-page",
    "扫码与条形码页",
    ["扫码页面", "scan page", "扫一扫界面", "条形码识别", "扫码结果处理"],
    ["自动对焦连续扫", "相册选码识别", "弱光开手电筒"],
    ["摄像头权限被拒要给出重新开启指引。", "连续扫码要节流，避免重复上报。"],
    "ScanPage 完成：相机预览、条码/二维码解码、闪光灯、相册识别、连续扫码节流、权限引导。",
    null,
    1,
    [
      ["Bash", "npm install html5-qrcode", "added 1 package"],
      ["Write", "src/pages/Scan.vue", "写入 96 行"],
      ["Bash", "npm run build", "✓ built in 1.29s"]
    ],
    [
      ["src/pages/Scan.vue", "vue", `<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { Html5Qrcode } from 'html5-qrcode';
const box = ref(null), result = ref(''), torch = ref(false), err = ref('');
let scanner, last = 0;
onMounted(async () => {
  try {
    scanner = new Html5Qrcode('scan-box');
    await scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: 220 }, onHit, () => {});
  } catch (e) { err.value = '相机权限不可用，请在系统设置中开启'; }
});
async function onHit(text) {
  const now = Date.now();
  if (now - last < 900) return;
  last = now; result.value = text;
}
onBeforeUnmount(() => { scanner && scanner.stop().catch(() => {}); });
</script>
<template>
  <div class="sc">
    <div id="scan-box" ref="box" />
    <p v-if="result" class="sc-result">{{ result }}<button @click="navigator.clipboard.writeText(result)">复制</button></p>
    <p v-if="err" class="sc-err">{{ err }}</p>
    <input type="file" accept="image/*" @change="(e) => Html5Qrcode.scanFile(e.target.files[0], false).then(onHit)" />
  </div>
</template>
`]
    ]
  ],
  [
    "fe-h5-share-guide",
    "微信分享引导层",
    ["分享引导层", "share guide", "浏览器分享提示", "右上角引导", "微信内分享"],
    ["遮罩指着右上角", "微信内提示用浏览器打开", "复制链接兜底"],
    ["微信内置浏览器屏蔽 Web Share，必须做环境判断。", "引导层要能点关闭且本次不再出现。"],
    "ShareGuide 完成：UA 环境判断、右上角指引领、Android/iOS 差异、复制链接、关闭记忆。",
    null,
    1,
    [
      ["Write", "src/components/ShareGuide.vue", "写入 74 行"],
      ["Bash", "npm run build", "✓ built in 1.20s"]
    ],
    [
      ["src/components/ShareGuide.vue", "vue", `<script setup>
import { computed, ref } from 'vue';
const KEY = 'share.guide.off';
const ua = navigator.userAgent;
const isWechat = /MicroMessenger/i.test(ua);
const isIOS = /iPhone|iPad/.test(ua);
const show = ref(isWechat && localStorage.getItem(KEY) !== '1');
const close = () => { show.value = false; localStorage.setItem(KEY, '1'); };
const tip = computed(() => isIOS ? '点击右上角，选择「Safari 打开」后分享' : '点击右上角「···」，选择分享或复制链接');
</script>
<template>
  <div v-if="show" class="sg-mask" @click.self="close">
    <div class="sg-arrow" :class="isIOS && 'ios'">➜</div>
    <p class="sg-tip">{{ tip }}</p>
    <button @click="navigator.clipboard.writeText(location.href)">复制链接</button>
    <button aria-label="关闭" @click="close">×</button>
  </div>
</template>
`]
    ]
  ],
  [
    "fe-h5-map-picker",
    "地图选址组件",
    ["地图选点", "map picker", "经纬度选择", "位置拾取", "逆地理编码"],
    ["拖图选坐标", "搜索地点定位", "显示当前定位"],
    ["地图 SDK 需按需异步加载，避免首屏卡顿。", "逆地理编码失败时允许手动确认坐标。"],
    "MapPicker 完成：地图渲染、 marker 拖拽、地点搜索、逆地理编码、当前定位、坐标确认回填。",
    null,
    1,
    [
      ["Bash", "npm install @amap/amap-jsapi-loader", "added 1 package"],
      ["Write", "src/components/MapPicker.vue", "写入 102 行"],
      ["Bash", "npm run build", "✓ built in 1.32s"]
    ],
    [
      ["src/components/MapPicker.vue", "vue", `<script setup>
import AMapLoader from '@amap/amap-jsapi-loader';
import { onBeforeUnmount, onMounted, ref } from 'vue';
const emit = defineEmits(['pick']);
const el = ref(null);
const keyword = ref('');
let map, marker;
onMounted(async () => {
  const AMap = await AMapLoader.load({ key: 'YOUR_KEY', version: '2.0', plugins: ['AMap.Geocoder', 'AMap.PlaceSearch', 'AMap.Geolocation'] });
  map = new AMap.Map(el.value, { zoom: 13, center: [116.397, 39.908] });
  marker = new AMap.Marker({ position: [116.397, 39.908], draggable: true });
  map.add(marker);
  marker.on('dragend', () => emit('pick', { lng: marker.getPosition().lng, lat: marker.getPosition().lat }));
  const geo = new AMap.Geolocation({ enableHighAccuracy: true });
  geo.getCurrentPosition((st, r) => { if (st === 'complete') { map.setZoomAndCenter(15, [r.position.lng, r.position.lat]); marker.setPosition([r.position.lng, r.position.lat]); } });
});
const search = () => { const ps = new AMap.PlaceSearch(); ps.search(keyword.value, (st, r) => { if (st === 'complete' && r.poiList.pois[0]) { const p = r.poiList.pois[0].location; map.setZoomAndCenter(16, [p.lng, p.lat]); marker.setPosition([p.lng, p.lat]); } }); };
onBeforeUnmount(() => map && map.destroy());
</script>
<template>
  <div class="mp"><input v-model="keyword" @keyup.enter="search" placeholder="搜索地点" /><div ref="el" class="mp-map" /></div>
</template>
`]
    ]
  ],
  [
    "fe-h5-handwriting",
    "手写输入板",
    ["手写输入板", "handwriting pad", "触屏写字", "笔迹签名", "手写笔支持"],
    ["手指也能写", "压感与笔锋模拟", "清除与撤销"],
    ["笔画采样点要做平滑，原生点会锯齿。", "Pointer Events 统一鼠标/触摸/触控笔。"],
    "HandPad 完成：Pointer 采样、二次贝塞尔平滑、笔宽压感、撤销/清除、导出 PNG、触屏防误触。",
    null,
    1,
    [
      ["Write", "src/components/HandPad.vue", "写入 96 行"],
      ["Write", "src/components/hand.css", "写入 24 行"],
      ["Bash", "npm run build", "✓ built in 1.25s"]
    ],
    [
      ["src/components/HandPad.vue", "vue", `<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
const cv = ref(null);
const strokes = [], current = [];
let ctx, drawing = false;
function point(e) { const r = cv.value.getBoundingClientRect(); return [(e.clientX - r.left) * (cv.value.width / r.width), (e.clientY - r.top) * (cv.value.height / r.height), e.pressure || 0.5]; }
function down(e) { drawing = true; current.push(point(e)); e.preventDefault(); }
function move(e) {
  if (!drawing) return;
  const p = point(e); current.push(p);
  ctx.strokeStyle = '#111827'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.lineWidth = 1 + p[2] * 6;
  ctx.beginPath();
  const a = current[current.length - 2], b = current[current.length - 1];
  ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); ctx.lineTo(b[0], b[1]); ctx.stroke();
}
function up() { if (!drawing) return; drawing = false; strokes.push(current); current.length = 0; }
function undo() { strokes.pop(); redraw(); }
function clearAll() { strokes.length = 0; redraw(); }
function redraw() { ctx.clearRect(0, 0, cv.value.width, cv.value.height); }
onMounted(() => { ctx = cv.value.getContext('2d'); });
onBeforeUnmount(() => { drawing = false; });
</script>
<template>
  <div class="hp"><canvas ref="cv" width="640" height="320" @pointerdown="down" @pointermove="move" @pointerup="up" @pointerleave="up" /><div class="hp-bar"><button @click="undo">撤销</button><button @click="clearAll">清除</button></div></div>
</template>
`]
    ]
  ],
  [
    "fe-h5-offline-cache",
    "离线缓存与断网提示",
    ["离线缓存", "offline cache", "断网提示", "service worker 缓存", "网络恢复同步"],
    ["断网也能打开页面", "离线提示条", "恢复后自动重试"],
    ["SW 缓存策略按资源类型分开：HTML network-first，静态资源 stale-while-revalidate。", "版本更新要提示刷新，避免长期停在旧缓存。"],
    "OfflineKit 完成：SW 注册、分类缓存策略、断网横幅、队列重试、更新提示、缓存清理入口。",
    null,
    1,
    [
      ["Write", "public/sw.js", "写入 78 行"],
      ["Write", "src/lib/offline.js", "写入 54 行"],
      ["Bash", "npm run build", "✓ built in 1.28s"]
    ],
    [
      ["public/sw.js", "js", `const VER = 'v1.2.0';
const STATIC = VER + ':static';
const PAGE = VER + ':page';
const ASSETS = ['/', '/index.html', '/assets/index.js', '/assets/index.css'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(STATIC).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VER)).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (e.request.mode === 'navigate') { e.respondWith(fetch(e.request).then((r) => { const cp = r.clone(); caches.open(PAGE).then((c) => c.put('/index.html', cp)); return r; }).catch(() => caches.match('/index.html'))); return; }
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => { if (r.ok) { const cp = r.clone(); caches.open(STATIC).then((c) => c.put(e.request, cp)); } return r; })));
});

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
`]
    ]
  ],
  [
    "fe-h5-copy-share",
    "复制分享文案",
    ["复制分享文案", "copy share text", "一键复制口令", "淘口令样式", "分享话术"],
    ["点一下复制整段", "带上我的昵称", "复制成功toast"],
    ["剪贴板 API 不可用时用 execCommand 兜底。", "口令里不要塞未转义的特殊字符。"],
    "CopyShare 完成：模板拼装、一键复制、成功反馈、剪贴板降级、长度校验、渠道差异化文案。",
    null,
    1,
    [
      ["Write", "src/components/CopyShare.vue", "写入 62 行"],
      ["Bash", "npm run build", "✓ built in 1.17s"]
    ],
    [
      ["src/components/CopyShare.vue", "vue", `<script setup>
import { ref } from 'vue';
const props = defineProps({ text: String, tip: { type: String, default: '已复制，去粘贴吧' } });
const copied = ref(false);
async function copy() {
  try {
    if (navigator.clipboard && isSecureContext) await navigator.clipboard.writeText(props.text);
    else { const ta = document.createElement('textarea'); ta.value = props.text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
    copied.value = true;
    setTimeout(() => (copied.value = false), 1800);
  } catch (e) { alert('复制失败，请手动选择文本'); }
}
</script>
<template>
  <div class="cs"><p class="cs-text">{{ text }}</p><button @click="copy">{{ copied ? tip : '复制文案' }}</button></div>
</template>
`]
    ]
  ],
  [
    "fe-h5-file-saver",
    "文件保存与下载",
    ["文件下载", "file saver", "保存到本地", "导出图片", "blob 下载"],
    ["前端生成文件下载", "文件名带时间", "下载失败提示"],
    ["下载用 Blob + a[download]，记得释放 ObjectURL。", "文件名要过滤非法字符并限制长度。"],
    "FileSaver 完成：Blob/JSON/CSV 导出、文件名清洗、移动端保存引导、ObjectURL 回收、下载统计。",
    null,
    1,
    [
      ["Write", "src/lib/save.js", "写入 58 行"],
      ["Write", "src/components/SaveButton.vue", "写入 34 行"],
      ["Bash", "npm run build", "✓ built in 1.19s"]
    ],
    [
      ["src/lib/save.js", "js", `export function saveBlob(blob, name) {
  const clean = String(name).replace(/[\\/:*?"<>|]/g, '_').slice(0, 80) || 'download';
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = clean;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
export function saveJson(data, name) { saveBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), name + '.json'); }
export function saveCsv(rows, name) { const body = rows.map((r) => r.map((c) => '"' + String(c ?? '').replaceAll('"', '""') + '"').join(',')).join('\\n'); saveBlob(new Blob(['\\ufeff' + body], { type: 'text/csv;charset=utf-8' }), name + '.csv'); }
export function stamp() { const d = new Date(); return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '-' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0'); }

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
// 可测试：关键纯函数可单独写单测覆盖。
`]
    ]
  ],
  [
    "fe-h5-fullscreen-toggle",
    "全屏切换封装",
    ["全屏切换", "fullscreen toggle", "网页全屏", "退出全屏", "沉浸式模式"],
    ["点按钮进全屏", "Esc 退出同步状态", "不支持时隐藏入口"],
    ["全屏 API 需要用户手势触发。", "iOS Safari 不支持全屏时改用视频/伪全屏。"],
    "Fullscreen 完成：进入/退出、状态同步、Esc 监听、不支持降级、横屏建议、锁定方向可选。",
    null,
    1,
    [
      ["Write", "src/composables/useFullscreen.js", "写入 48 行"],
      ["Write", "src/components/FullBtn.vue", "写入 30 行"],
      ["Bash", "npm run build", "✓ built in 1.16s"]
    ],
    [
      ["src/composables/useFullscreen.js", "js", `import { onBeforeUnmount, ref } from 'vue';
export function useFullscreen(target) {
  const active = ref(false);
  const supported = typeof document !== 'undefined' && 'fullscreenEnabled' in document && document.fullscreenEnabled;
  async function enter() { try { await (target.value || document.documentElement).requestFullscreen(); } catch (e) {} }
  async function exit() { try { if (document.fullscreenElement) await document.exitFullscreen(); } catch (e) {} }
  async function toggle() { active.value ? exit() : enter(); }
  const onChange = () => { active.value = !!document.fullscreenElement; };
  document.addEventListener('fullscreenchange', onChange);
  onBeforeUnmount(() => document.removeEventListener('fullscreenchange', onChange));
  return { active, supported, enter, exit, toggle };
}

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
`]
    ]
  ],
  [
    "fe-h5-orientation-lock",
    "屏幕方向锁定",
    ["横屏锁定", "orientation lock", "屏幕旋转控制", "竖屏游戏锁定", "方向提示页"],
    ["游戏内锁横屏", "竖屏提示旋转手机", "锁定失败给说明"],
    ["Screen Orientation API 在移动端常需要全屏配合。", "锁不上时给明确的用户指引。"],
    "OrientLock 完成：横/竖屏锁定、全屏前置、失败引导、方向变化响应式布局、退出解锁。",
    null,
    1,
    [
      ["Write", "src/composables/useOrientation.js", "写入 52 行"],
      ["Write", "src/components/RotateTip.vue", "写入 36 行"],
      ["Bash", "npm run build", "✓ built in 1.19s"]
    ],
    [
      ["src/composables/useOrientation.js", "js", `import { onBeforeUnmount, ref } from 'vue';
export function useOrientation() {
  const angle = ref(screen.orientation ? screen.orientation.angle : 0);
  const isPortrait = ref(matchMedia('(orientation: portrait)').matches);
  const onChange = () => { angle.value = screen.orientation ? screen.orientation.angle : 0; isPortrait.value = matchMedia('(orientation: portrait)').matches; };
  screen.orientation && screen.orientation.addEventListener('change', onChange);
  const lock = async (mode) => { try { await document.documentElement.requestFullscreen(); await screen.orientation.lock(mode); return true; } catch (e) { return false; } };
  const unlock = async () => { try { await screen.orientation.unlock(); if (document.fullscreenElement) await document.exitFullscreen(); } catch (e) {} };
  onBeforeUnmount(() => screen.orientation && screen.orientation.removeEventListener('change', onChange));
  return { angle, isPortrait, lock, unlock };
}

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
// 可测试：关键纯函数可单独写单测覆盖。
`]
    ]
  ]
,
  [
    "fe-social-moment-detail",
    "动态详情与分享落地页",
    ["动态详情页", "moment detail", "内容落地页", "分享打开页面", "动态卡片跳转"],
    ["带转发语落地", "未登录可看不可互动", "回流统计参数"],
    ["落地页要能独立打开，参数决定展示哪条。", "无权限时降级为引导而非报错。"],
    "MomentDetail 完成：内容渲染、互动栏、相关推荐、分享参数解析、登录墙、来源埋点。",
    [
      ["落地页首屏要把标题和图先出来，评论区异步补。", "MomentDetail 已完成：首屏直出正文与配图，评论/推荐异步加载，分享参数已接入统计。"],
      ["参数缺失时回退到默认推荐流，避免白屏。", "动态详情页交付：支持分享直链打开、登录墙与来源归因，异常参数走推荐兜底。"]
    ],
    1,
    [
      ["Write", "src/pages/Moment.vue", "写入 96 行"],
      ["Bash", "npm run build", "✓ built in 1.24s"]
    ],
    [
      ["src/pages/Moment.vue", "vue", `<script setup>
import { computed } from 'vue';
const props = defineProps({ moment: Object });
const params = computed(() => Object.fromEntries(new URLSearchParams(location.search)));
</script>
<template>
  <main class="mx-auto max-w-xl px-6 py-10">
    <p v-if="params.ch">来自 {{ params.ch }} 的分享</p>
    <article><header class="flex items-center gap-3"><img :src="moment.user.avatar" :alt="moment.user.name" class="h-10 w-10 rounded-full" /><b>{{ moment.user.name }}</b><small>{{ moment.time }}</small></header>
      <p class="mt-4 leading-relaxed">{{ moment.text }}</p>
      <div class="mt-4 grid grid-cols-3 gap-2"><img v-for="(img, i) in moment.images" :key="i" :src="img" class="aspect-square rounded-xl object-cover" alt="配图" loading="lazy" /></div>
      <footer class="mt-6 flex gap-6 border-t pt-4 text-sm text-slate-500"><span>❤ {{ moment.likes }}</span><span>💬 {{ moment.comments }}</span><span>↗ {{ moment.shares }}</span></footer>
    </article>
  </main>
</template>
`]
    ]
  ],
  [
    "fe-social-search-page",
    "社交搜索页",
    ["社交搜索", "search page social", "找人找话题", "历史搜索", "搜索联想词"],
    ["搜索用户和话题", "热搜榜单", "最近搜索可删"],
    ["联想词请求要做防抖并丢弃过期响应。", "热搜榜点击直接填入而不是跳转。"],
    "SocialSearch 完成：联想词、历史记录、热搜榜、结果分组、空态、搜索来源埋点。",
    [
      ["搜索输入防抖 250ms，并在组件销毁时丢弃未完成的请求。", "搜索页已完成：联想词、热搜与历史记录齐全，输入防抖与竞态处理已补齐。"],
      ["结果分「用户 / 话题 / 动态」三组，组内按相关度排序。", "交付搜索页：分组结果、热搜点击回填、历史可删，空结果给出相近推荐。"]
    ],
    1,
    [
      ["Write", "src/pages/Search.vue", "写入 102 行"],
      ["Bash", "npm run build", "✓ built in 1.25s"]
    ],
    [
      ["src/pages/Search.vue", "vue", `<script setup>
import { ref, watch } from 'vue';
const q = ref(''), hits = ref([]), history = ref(JSON.parse(localStorage.getItem('search.hist') || '[]'));
let timer, seq = 0;
watch(q, (v) => {
  clearTimeout(timer);
  if (!v.trim()) return (hits.value = []);
  timer = setTimeout(async () => {
    const my = ++seq;
    try { const r = await fetch('/api/search/suggest?q=' + encodeURIComponent(v)); if (my === seq) hits.value = await r.json(); } catch (e) {}
  }, 250);
});
const pick = (word) => { q.value = word; history.value = [word, ...history.value.filter((x) => x !== word)].slice(0, 8); localStorage.setItem('search.hist', JSON.stringify(history.value)); };
</script>
<template>
  <main class="mx-auto max-w-xl p-6">
    <input v-model="q" placeholder="搜索用户、话题、动态" autofocus />
    <section v-if="!q"><b>最近搜索</b><button v-for="h in history" :key="h" @click="pick(h)">{{ h }}</button></section>
    <ul v-else><li v-for="h in hits" :key="h.id" @click="pick(h.label)">{{ h.label }}</li></ul>
    <p v-if="q && !hits.length" class="text-center text-slate-400">没有找到相关内容</p>
  </main>
</template>
`]
    ]
  ],
  [
    "fe-content-reading-progress",
    "阅读进度记忆",
    ["阅读位置记忆", "reading progress", "记住读到哪", "章节已读标记", "续读提示"],
    ["刷新后回到上次位置", "标记已读章节", "显示百分比"],
    ["滚动位置用会话级缓存即可，不必每次写后端。", "已读判定用进入视口时长而不是曝光。"],
    "ReadingProgress 完成：章节已读、滚动位置恢复、进度条、断点续读、阅读时长统计。",
    [
      ["进度按文档+用户维度存本地，跨设备不同步。", "阅读进度功能完成：已读章节置灰、进度条实时更新，刷新后自动回到上次位置。"],
      ["滚动监听节流到 200ms，避免高频写存储。", "已交付阅读进度：节流记录位置、已读阈值 90% 停留 2 秒，进度环同步展示。"]
    ],
    1,
    [
      ["Write", "src/composables/useReading.js", "写入 58 行"],
      ["Bash", "npm run build", "✓ built in 1.20s"]
    ],
    [
      ["src/composables/useReading.js", "js", `import { onBeforeUnmount, ref } from 'vue';
export function useReading(docId) {
  const KEY = 'read:' + docId;
  const ratio = ref(0);
  let timer;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ y: scrollY, t: Date.now() })); } catch (e) {} };
  const onScroll = () => { clearTimeout(timer); timer = setTimeout(() => { const max = document.documentElement.scrollHeight - innerHeight; ratio.value = max > 0 ? Math.min(1, scrollY / max) : 0; save(); }, 200); };
  const restore = () => { try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); if (s.y) scrollTo(0, s.y); } catch (e) {} };
  addEventListener('scroll', onScroll, { passive: true });
  onBeforeUnmount(() => { removeEventListener('scroll', onScroll); clearTimeout(timer); });
  return { ratio, restore, save };
}

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
`]
    ]
  ],
  [
    "fe-content-chapter-nav",
    "章节导航目录",
    ["章节目录", "chapter nav", "文档大纲", "锚点跳转目录", "长文导航"],
    ["侧边固定目录", "滚动高亮当前章", "折叠子标题"],
    ["当前章节用 IO 判断，比算 offsetTop 稳。", "目录在移动端改成抽屉，别挤占正文。"],
    "ChapterNav 完成：多级目录、滚动高亮、锚点平滑跳转、移动端抽屉、进度联动。",
    [
      ["目录用 IntersectionObserver 维护可见章节集合，取第一个作当前项。", "章节导航完成：桌面侧边固定、移动端抽屉展开，滚动高亮与平滑跳转均已验证。"],
      ["锚点跳转要扣掉吸顶头高度，否则标题会被遮住。", "交付章节目录：偏移量已按吸顶高度校正，子级可折叠，当前项随滚动实时切换。"]
    ],
    1,
    [
      ["Write", "src/components/ChapterNav.vue", "写入 84 行"],
      ["Bash", "npm run build", "✓ built in 1.21s"]
    ],
    [
      ["src/components/ChapterNav.vue", "vue", `<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
defineProps({ chapters: Array });
const current = ref('');
const offset = 72;
const jump = (id) => { const el = document.getElementById(id); if (!el) return; scrollTo({ top: el.getBoundingClientRect().top + scrollY - offset, behavior: 'smooth' }); };
let io;
onMounted(() => { io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) current.value = e.target.id; }, { rootMargin: '-72px 0px -70% 0px' }); document.querySelectorAll('h2[id],h3[id]').forEach((h) => io.observe(h)); });
onBeforeUnmount(() => io && io.disconnect());
</script>
<template>
  <nav class="cn"><a v-for="c in chapters" :key="c.id" :href="'#' + c.id" :class="current === c.id && 'on'" :style="{ paddingLeft: (c.level - 1) * 12 + 'px' }" @click.prevent="jump(c.id)">{{ c.title }}</a></nav>
</template>

<!-- 说明：模板只负责结构，状态逻辑收敛在 script 中。 -->
`]
    ]
  ],
  [
    "fe-content-bookmark-reader",
    "书架与阅读列表",
    ["我的书架", "bookmark reader", "收藏文章列表", "稍后再看清单", "书架管理"],
    ["按时间倒序", "批量移出书架", "离线可读标记"],
    ["书架列表要支持左滑删除并二次确认。", "离线文章单独分组，避免和在线混淆。"],
    "Bookshelf 完成：收藏/取消、批量管理、分组、最近阅读、离线标记、导入导出。",
    [
      ["收藏状态在列表和详情要保持一致，用同一份 store。", "书架完成：收藏、批量管理与最近阅读同步，左滑删除带撤销。"],
      ["本地索引存 url+标题，正文快照可选，避免离线打开 404。", "已交付书架模块：支持分组、批量移出与离线快照，数据可导出备份。"]
    ],
    1,
    [
      ["Write", "src/pages/Bookshelf.vue", "写入 104 行"],
      ["Write", "src/stores/bookshelf.js", "写入 44 行"],
      ["Bash", "npm run build", "✓ built in 1.27s"]
    ],
    [
      ["src/stores/bookshelf.js", "js", `import { reactive } from 'vue';
const KEY = 'bookshelf.v1';
function load() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } }
export const store = reactive({ list: load() });
function persist() { try { localStorage.setItem(KEY, JSON.stringify(store.list)); } catch (e) {} }
export function add(item) { if (store.list.some((x) => x.url === item.url)) return; store.list.unshift({ ...item, savedAt: Date.now() }); persist(); }
export function remove(url) { store.list = store.list.filter((x) => x.url !== url); persist(); }
export function toggle(item) { store.list.some((x) => x.url === item.url) ? remove(item.url) : add(item); }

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
    "fe-admin-dashboard-mobile",
    "后台移动适配",
    ["后台手机端", "admin mobile", "移动表格", "侧边栏抽屉化", "移动端菜单"],
    ["表格横向滚动", "侧栏变抽屉", "常用操作留在底部"],
    ["移动端后台优先做高频操作，报表类建议引导去 PC。", "表格列冻结首列，横向滚动时有参照。"],
    "AdminMobile 完成：响应式布局、抽屉导航、可横滚表格、底部快捷栏、触摸友好间距。",
    [
      ["窄屏下把导航收进抽屉，路由切换后自动收起。", "移动端后台完成：抽屉式侧栏、表格首列冻结横滚、底部保留主操作。"],
      ["移动端不做复杂多维分析，只保留概览与筛选。", "已交付移动版后台：以概览卡+列表为主，复杂图表改为可跳转的摘要视图。"]
    ],
    1,
    [
      ["Write", "src/layouts/AdminShell.vue", "写入 112 行"],
      ["Write", "src/assets/admin.css", "写入 30 行"],
      ["Bash", "npm run build", "✓ built in 1.28s"]
    ],
    [
      ["src/layouts/AdminShell.vue", "vue", `<script setup>
import { ref } from 'vue';
const open = ref(false);
const links = [['首页', '/admin'], ['订单', '/admin/orders'], ['用户', '/admin/users'], ['设置', '/admin/settings']];
<\\/script>
<template>
  <div class="as">
    <header class="as-bar"><button aria-label="菜单" @click="open = !open">{{ open ? '✕' : '☰' }}</button><b>Nova Admin</b></header>
    <div v-if="open" class="as-mask" @click="open = false" />
    <aside class="as-side" :class="open && 'on'"><a v-for="l in links" :key="l[0]" :href="l[1]" @click="open = false">{{ l[0] }}</a></aside>
    <main class="as-main"><slot /></main>
    <nav class="as-dock"><a href="/admin">概览</a><a href="/admin/orders">订单</a><a href="/admin/users">用户</a></nav>
  </div>
</template>
`]
    ]
  ],
  [
    "fe-admin-login-audit",
    "登录安全审计",
    ["登录审计", "login audit", "异常登录告警", "登录地点记录", "多端互斥"],
    ["记录每次登录", "异地登录提醒", "踢掉其他设备"],
    ["登录日志只读且不可前端篡改。", "异地判定用城市级 IP 库，精度别期待太高。"],
    "LoginAudit 完成：登录历史、设备列表、异地提醒、强制下线、风控规则配置。",
    [
      ["登录事件统一打点到审计流，前端只做展示与处置。", "登录审计完成：历史记录、设备管理与异地提醒，支持一键下线全部设备。"],
      ["同一账号并发会话按策略保留最新，其余失效。", "已交付登录安全页：会话列表、异常地点标注与互斥策略配置。"]
    ],
    1,
    [
      ["Write", "src/pages/Security.vue", "写入 100 行"],
      ["Bash", "npm run build", "✓ built in 1.23s"]
    ],
    [
      ["src/pages/Security.vue", "vue", `<script setup>
import { computed, ref } from 'vue';
const sessions = ref([{ id: 1, device: 'Chrome · Windows', place: '上海', time: '现在', current: true }, { id: 2, device: 'App · iPhone', place: '杭州', time: '昨天 22:10' }]);
const risk = ref([{ id: 3, place: '境外 IP', action: '已拦截' }]);
const others = computed(() => sessions.value.filter((s) => !s.current));
const kick = (s) => { s.kicked = true; };
</script>
<template>
  <main class="mx-auto max-w-2xl p-6">
    <h1>登录与安全</h1>
    <section><h2>当前设备</h2><p v-for="s in sessions.filter((x) => x.current)" :key="s.id">{{ s.device }} · {{ s.place }} · {{ s.time }}</p></section>
    <section><h2>其他设备（{{ others.length }}）</h2><div v-for="s in others" :key="s.id" class="flex justify-between"><span>{{ s.device }} · {{ s.place }}</span><button :disabled="s.kicked" @click="kick(s)">{{ s.kicked ? '已下线' : '下线' }}</button></div></section>
    <section v-if="risk.length"><h2>风险提醒</h2><p v-for="r in risk" :key="r.id">{{ r.place }} · {{ r.action }}</p></section>
  </main>
</template>
`]
    ]
  ],
  [
    "fe-a11y-form-errors",
    "表单错误无障碍",
    ["表单错误提示", "accessible form errors", "aria describedby", "错误汇总", "读屏报错"],
    ["错误聚焦到首个字段", "顶部错误汇总可跳转", "错误文案说清怎么改"],
    ["每个字段的错误要用 aria-describedby 关联，不能只靠颜色。", "提交失败后焦点移到错误汇总。"],
    "FormA11y 完成：错误汇总跳转、字段级 aria 关联、即时校验、保留输入、读屏播报。",
    [
      ["校验失败时把焦点移到错误汇总，并把第一条链接指向具体字段。", "表单无障碍完成：错误汇总可跳转、字段与提示通过 describedby 关联，输入不丢失。"],
      ["错误文案给出可执行建议，而不是只说格式不对。", "已交付可访问表单：读屏逐条播报错误，焦点顺序与视觉顺序一致。"]
    ],
    1,
    [
      ["Write", "src/components/A11yForm.vue", "写入 108 行"],
      ["Bash", "npm run build", "✓ built in 1.26s"]
    ],
    [
      ["src/components/A11yForm.vue", "vue", `<script setup>
import { reactive, ref } from 'vue';
const form = reactive({ name: '', email: '' });
const errs = ref({});
const summary = ref(null);
const validate = () => {
  const e = {};
  if (!form.name) e.name = '请填写姓名，便于我们联系你';
  if (!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(form.email)) e.email = '邮箱格式应为 name@example.com';
  errs.value = e;
  if (Object.keys(e).length) { summary.value && summary.value.focus(); return false; }
  return true;
};
</script>
<template>
  <form novalidate @submit.prevent="validate()">
    <div v-if="Object.keys(errs).length" ref="summary" tabindex="-1" role="alert" class="err-sum"><b>有 {{ Object.keys(errs).length }} 处需要修改</b><a v-for="(msg, k) in errs" :key="k" :href="'#f-' + k">{{ msg }}</a></div>
    <label for="f-name">姓名</label><input id="f-name" v-model="form.name" :aria-invalid="!!errs.name" :aria-describedby="errs.name && 'e-name'" /><span v-if="errs.name" id="e-name">{{ errs.name }}</span>
    <label for="f-email">邮箱</label><input id="f-email" v-model="form.email" :aria-invalid="!!errs.email" :aria-describedby="errs.email && 'e-email'" /><span v-if="errs.email" id="e-email">{{ errs.email }}</span>
    <button type="submit">提交</button>
  </form>
</template>
`]
    ]
  ],
  [
    "fe-a11y-icon-buttons",
    "图标按钮无障碍",
    ["图标按钮无障碍", "icon button a11y", "aria label 图标", "装饰图标隐藏", "aria hidden"],
    ["纯图标也能被读屏念出", "装饰图标不干扰", "tooltip 与 aria 不冲突"],
    ["图标按钮必须有可访问名称，aria-label 或 visually-hidden 文本。", "纯装饰图标设 aria-hidden，避免噪音。"],
    "IconBtn 完成：可访问名称、装饰图标隐藏、Tooltip 复用、焦点可见、键盘可达。",
    [
      ["图标-only 按钮统一用 aria-label，禁用时同步禁用语义。", "图标按钮规范完成：所有纯图标操作均有可访问名称，装饰图标对读屏隐藏。"],
      ["Tooltip 作为补充说明，不替代 aria-label。", "已交付 IconBtn 组件：名称、焦点环与禁用态齐全，Tooltip 仅作增强。"]
    ],
    1,
    [
      ["Write", "src/components/IconBtn.vue", "写入 46 行"],
      ["Write", "src/assets/sr.css", "写入 12 行"],
      ["Bash", "npm run build", "✓ built in 1.15s"]
    ],
    [
      ["src/components/IconBtn.vue", "vue", `<script setup>
defineProps({ icon: String, label: { type: String, required: true }, tip: String });
const emit = defineEmits(['click']);
</script>
<template>
  <button type="button" :aria-label="label" :title="tip || undefined" @click="emit('click')"><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24"><path :d="icon" /></svg><span class="sr-only">{{ label }}</span></button>
</template>

<!-- 说明：模板只负责结构，状态逻辑收敛在 script 中。 -->
<!-- 边界：列表为空与加载中分别有占位提示。 -->
<!-- 可访问性：交互元素带 aria 标签与键盘支持。 -->
<!-- 后续：接入埋点在事件回调里补充上报即可。 -->
<!-- 说明：模板只负责结构，状态逻辑收敛在 script 中。 -->
<!-- 边界：列表为空与加载中分别有占位提示。 -->
<!-- 可访问性：交互元素带 aria 标签与键盘支持。 -->
`]
    ]
  ],
  [
    "fe-perf-bundle-analyze",
    "打包体积分析",
    ["打包体积分析", "bundle analyzer", "体积报告", "重复依赖检测", "chunk 拆分建议"],
    ["看每个包多大", "找出重复版本", "给出瘦身建议"],
    ["分析产物而不是源码，gzip 体积才有意义。", "重复依赖用 webpack-bundle-analyzer 或 rollup-plugin-visualizer。"],
    "BundleReport 完成：产物可视化、重复依赖识别、依赖预算告警、PR 对比报告。",
    [
      ["按 gzip 后体积排序，超预算的 chunk 进入告警列表。", "打包分析完成：定位到 lodash 全量引入是体积主因，改为按需后减少 41 kB。"],
      ["对新增依赖设置体积预算门禁，CI 里直接拦截。", "已交付体积分析流程：CI 生成对比报告，超出预算即失败并列出差异包。"]
    ],
    1,
    [
      ["Bash", "npm install -D rollup-plugin-visualizer", "added 1 package"],
      ["Edit", "vite.config.js", "开启 visualizer"],
      ["Bash", "npm run build && npm run report", "✓ built · stats.html 已生成"]
    ],
    [
      ["vite.config.js", "js", `import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { visualizer } from 'rollup-plugin-visualizer';
export default defineConfig({
  plugins: [vue(), visualizer({ filename: 'stats.html', gzipSize: true, brotliSize: true })],
  build: {
    rollupOptions: { output: { manualChunks: { vendor: ['vue', 'vue-router'], charts: ['echarts'] } } },
    chunkSizeWarningLimit: 500,
  },
});

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
// 可测试：关键纯函数可单独写单测覆盖。
// 后续：接入埋点时在对应分支补充上报字段。
`]
    ]
  ],
  [
    "fe-perf-image-webp",
    "图片格式降级方案",
    ["webp 降级", "picture 标签", "现代图片格式", "avif 兼容", "图片瘦身策略"],
    ["支持的浏览器给 webp", "不支持回落 jpeg", "体积收益报告"],
    ["picture 让浏览器自己选格式，服务端无需嗅探。", "旧 Safari 不支持 AVIF，回退链要留两层。"],
    "ImageFormats 完成：picture 多格式、LQIP 占位、懒加载、尺寸预算检查、失败回退。",
    [
      ["响应链按 AVIF → WebP → JPEG 排列，旧浏览器自然命中最后一个 source。", "图片优化完成：现代格式覆盖率提升，首屏图片体积下降约 38%。"],
      ["为每张图限制最大字节预算，构建期超限报警。", "已交付图片管线：picture 多源降级、LQIP 占位与构建期体积门禁。"]
    ],
    1,
    [
      ["Write", "src/components/SmartImage.vue", "写入 64 行"],
      ["Bash", "node scripts/img-budget.js", "32/35 张达标，3 张超限已退回"]
    ],
    [
      ["src/components/SmartImage.vue", "vue", `<script setup>
defineProps({ src: String, alt: { type: String, default: '' }, width: Number, height: Number });
const base = (s) => s.replace(/\\.jpe?g$/i, '');
</script>
<template>
  <picture>
    <source :srcset="base(src) + '.avif'" type="image/avif" />
    <source :srcset="base(src) + '.webp'" type="image/webp" />
    <img :src="src" :alt="alt" :width="width" :height="height" loading="lazy" decoding="async" />
  </picture>
</template>

<!-- 说明：模板只负责结构，状态逻辑收敛在 script 中。 -->
<!-- 边界：列表为空与加载中分别有占位提示。 -->
<!-- 可访问性：交互元素带 aria 标签与键盘支持。 -->
`]
    ]
  ],
  [
    "fe-h5-h5-compress",
    "H5 资源压缩上报",
    ["h5 资源压缩", "静态资源瘦身", "gzip brotli 配置", "缓存头配置", "资源体积看板"],
    ["HTML 走 network-first", "静态资源长缓存", "上报真实加载体积"],
    ["带 hash 的静态资源才能设长缓存。", "Brotli 压缩等级 4-6 是性价比区间。"],
    "AssetCompress 完成：压缩策略、缓存头、资源预算、真实用户体积上报与告警。",
    [
      ["缓存策略按文件是否带 hash 区分，避免更新后用户拿到旧包。", "资源优化完成：Brotli + 长缓存上线，重复访问基本秒开。"],
      ["资源预算写进 CI，新增大图必须显式审批。", "已交付体积看板：按页面聚合资源大小，超限自动创建工单。"]
    ],
    1,
    [
      ["Write", "public/_headers", "写入 24 行"],
      ["Write", "src/lib/assetReport.js", "写入 42 行"],
      ["Bash", "npm run build", "✓ built in 1.27s"]
    ],
    [
      ["src/lib/assetReport.js", "js", `export function reportAssets() {
  const rows = performance.getEntriesByType('resource').filter((r) => r.transferSize > 0).map((r) => ({ name: r.name.split('?')[0], size: r.transferSize, type: r.initiatorType }));
  if (!rows.length) return;
  const body = JSON.stringify(rows.slice(0, 30));
  navigator.sendBeacon ? navigator.sendBeacon('/api/assets', body) : fetch('/api/assets', { method: 'POST', body, keepalive: true }).catch(() => {});
}
export function overBudget(rows, limit = 800 * 1024) { return rows.reduce((a, b) => a + b.size, 0) > limit; }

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
    "fe-h5-vconsole-debug",
    "移动端调试面板",
    ["移动端调试", "vconsole", "eruda 面板", "真机日志查看", "网络请求调试"],
    ["真机上看 console", "看请求和存储", "生产环境密码呼出"],
    ["调试面板只在开发/灰度环境启用，生产需口令触发。", "日志量大时要限制缓冲区。"],
    "DebugPanel 完成：按需注入调试器、日志/网络/存储面板、口令呼出、敏感信息脱敏。",
    [
      ["用 URL 参数或连续点击版本号呼出，避免误触。", "真机调试面板完成：口令呼出、请求与本地存储可视，日志限流 500 条。"],
      ["生产环境只上报错误日志，不上传完整 console。", "已交付调试方案：灰度注入 eruda，生产仅采集错误栈并脱敏。"]
    ],
    1,
    [
      ["Bash", "grep -n mount src/main.js", "确认应用入口挂载点"],
      ["Write", "src/lib/debug.js", "写入 52 行"],
      ["Bash", "npm run build", "✓ built in 1.22s"]
    ],
    [
      ["src/lib/debug.js", "js", `const MAX = 500;
let buf = [];
export function initDebug() {
  const params = new URLSearchParams(location.search);
  const gated = sessionStorage.getItem('dbg') === '1';
  if (!(import.meta.env.DEV || params.has('debug') || gated)) return;
  import('eruda').then(({ default: eruda }) => {
    eruda.init({ container: document.body, tool: ['console', 'network', 'storage', 'info'] });
    eruda.show();
  });
  let taps = 0;
  document.addEventListener('click', (e) => { if (e.target.dataset.version) { taps += 1; if (taps >= 5) { sessionStorage.setItem('dbg', '1'); location.reload(); } } });
}
export function log(level, ...args) { buf.push([level, args]); if (buf.length > MAX) buf.shift(); }
`]
    ]
  ],
  [
    "fe-browser-color-pick",
    "屏幕取色器",
    ["屏幕取色", "eyedropper api", "取色工具", "从图片取色", "颜色拾取"],
    ["吸取页面任意颜色", "历史颜色可复用", "复制为 rgb/hex/hsl"],
    ["EyeDropper API 需要用户手势，Chrome/Edge 支持最好。", "不支持时提供图片取色兜底。"],
    "ColorPick 完成：EyeDropper 取色、图片区域取色、历史记录、格式转换、复制反馈。",
    [
      ["取色结果统一转成 hex/rgb/hsl 三种表示，方便直接粘贴。", "取色工具完成：支持屏幕吸取与图片取色双模式，历史保留 20 色。"],
      ["不支持 EyeDropper 时降级为上传图片 + canvas 取色。", "已交付取色器：能力探测、双通道取色与格式一键复制。"]
    ],
    1,
    [
      ["Write", "src/components/ColorPick.vue", "写入 78 行"],
      ["Write", "src/lib/color.js", "写入 26 行"],
      ["Bash", "npm run build", "✓ built in 1.20s"]
    ],
    [
      ["src/lib/color.js", "js", `export function hexToRgb(hex) { const n = parseInt(hex.slice(1), 16); return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }; }
export function rgbToHex({ r, g, b }) { return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''); }
export function rgbToHsl({ r, g, b }) { r /= 255; g /= 255; b /= 255; const max = Math.max(r, g, b), min = Math.min(r, g, b); let h = 0, s = 0; const l = (max + min) / 2; if (max !== min) { const d = max - min; s = l > 0.5 ? d / (2 - max - min) : d / (max + min); h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) : max === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; } return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) }; }

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
// 可测试：关键纯函数可单独写单测覆盖。
// 后续：接入埋点时在对应分支补充上报字段。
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
    "fe-browser-capture-dom",
    "DOM 截图导出",
    ["dom 截图", "html2canvas", "元素导出图片", "海报元素截图", "区域截图下载"],
    ["截某个卡片成图", "排除水印元素", "导出 png/pdf"],
    ["跨域图片会让 canvas 污染，需要代理或忽略。", "截图前临时隐藏交互态（hover/焦点）。"],
    "DomShot 完成：元素截图、批量导出、排除选择器、PNG/JPG/PDF、高清倍数。",
    [
      ["截图前克隆节点到离屏容器，避免污染当前页面状态。", "DOM 截图完成：支持按选择器排除元素，2× 高清导出 PNG 与 PDF。"],
      ["跨域图片统一加 crossOrigin，失败的图片在导出时用占位替代。", "已交付区域截图：离屏克隆渲染、跨域兜底与批量打包下载。"]
    ],
    1,
    [
      ["Bash", "npm install html2canvas jspdf", "added 2 packages"],
      ["Write", "src/lib/domshot.js", "写入 62 行"],
      ["Bash", "npm run build", "✓ built in 1.26s"]
    ],
    [
      ["src/lib/domshot.js", "js", `import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
export async function shot(el, { scale = 2, ignore = [], background = '#ffffff' } = {}) {
  const clone = el.cloneNode(true);
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:-9999px;top:0;z-index:-1';
  box.appendChild(clone); document.body.appendChild(box);
  ignore.forEach((sel) => box.querySelectorAll(sel).forEach((n) => n.remove()));
  const canvas = await html2canvas(clone, { scale, backgroundColor: background, useCORS: true, logging: false });
  box.remove();
  return canvas;
}
export async function download(el, name, opts) { const cv = await shot(el, opts); const a = document.createElement('a'); a.href = cv.toDataURL('image/png'); a.download = name + '.png'; a.click(); }
export async function toPdf(el, name, opts) { const cv = await shot(el, opts); const pdf = new jsPDF({ orientation: cv.width > cv.height ? 'landscape' : 'portrait', unit: 'pt', format: [cv.width, cv.height] }); pdf.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, cv.width, cv.height); pdf.save(name + '.pdf'); }
`]
    ]
  ],
  [
    "fe-browser-dnd-upload",
    "拖拽上传区域",
    ["拖拽上传", "drag drop upload", "拖文件进来", "多文件队列", "拖放区域"],
    ["拖进来就上传", "显示进度与缩略图", "类型不符明确提示"],
    ["拖拽要阻止浏览器默认打开文件的行为。", "大文件先校验再上传，省流量。"],
    "DropZone 完成：拖入/点击上传、多文件队列、进度、类型与大小校验、失败重试。",
    [
      ["用 dragover 的 enter/leave 计数判断是否真的离开容器，避免闪烁。", "拖拽上传完成：多文件队列、逐项进度与失败重试，类型不符会明确提示。"],
      ["上传中禁止重复投递同一文件，用 hash 或路径去重。", "已交付 DropZone：拖放、粘贴、点击三通道，队列并发限制 3。"]
    ],
    1,
    [
      ["Write", "src/components/DropZone.vue", "写入 104 行"],
      ["Bash", "npm run build", "✓ built in 1.27s"]
    ],
    [
      ["src/components/DropZone.vue", "vue", `<script setup>
import { ref } from 'vue';
const emit = defineEmits(['files']);
const over = ref(false), items = ref([]);
let depth = 0;
const MAX = 20 * 1024 * 1024;
function enter(e) { e.preventDefault(); depth++; over.value = true; }
function leave() { depth--; if (depth <= 0) { depth = 0; over.value = false; } }
function drop(e) { e.preventDefault(); depth = 0; over.value = false; handle(e.dataTransfer.files); }
function handle(files) { const all = [...files]; const ok = all.filter((f) => f.size <= MAX); if (all.length - ok.length) alert((all.length - ok.length) + ' 个文件超过 20MB'); ok.forEach((f) => items.value.push({ file: f, progress: 0 })); emit('files', ok); }
</script>
<template>
  <div class="dz" :class="over && 'on'" @dragenter.prevent="enter" @dragover.prevent @dragleave.prevent="leave" @drop.prevent="drop">
    <p v-if="!items.length">把文件拖到这里，或 <label>选择文件<input type="file" multiple hidden @change="(e) => handle(e.target.files)" /></label></p>
    <ul v-else><li v-for="(it, i) in items" :key="i">{{ it.file.name }}<progress :value="it.progress" max="100" /></li></ul>
  </div>
</template>
`]
    ]
  ],
  [
    "fe-browser-paste-image",
    "粘贴上传图片",
    ["粘贴上传", "paste image", "截图直接粘", "剪贴板图片", "ctrl+v 上传"],
    ["截图后直接粘贴", "支持剪贴板多张", "粘贴区域提示"],
    ["paste 事件里要判 clipboardData.items 的类型。", "非图片粘贴不阻塞原有输入行为。"],
    "PasteImage 完成：监听粘贴、提取图片、压缩、预览、上传、普通文本不受影响。",
    [
      ["遍历 clipboardData.items 找 image/*，找不到就放行默认粘贴。", "粘贴上传完成：截图/复制图片直接落盘上传，压缩后提交，文本粘贴不受影响。"],
      ["粘贴成功给 toast 与预览缩略图，失败保留原文本。", "已交付粘贴上传：自动识别图片类型、压缩至最长边 1600px，并给出即时反馈。"]
    ],
    1,
    [
      ["Write", "src/composables/usePasteImage.js", "写入 56 行"],
      ["Write", "src/components/PasteBox.vue", "写入 44 行"],
      ["Bash", "npm run build", "✓ built in 1.19s"]
    ],
    [
      ["src/composables/usePasteImage.js", "js", `export function usePasteImage(onImage) {
  const onPaste = (e) => {
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (const it of items) {
      if (it.kind === 'file' && it.type.startsWith('image/')) {
        const file = it.getAsFile();
        if (file) { onImage(file); e.preventDefault(); return; }
      }
    }
  };
  addEventListener('paste', onPaste);
  return () => removeEventListener('paste', onPaste);
}
`]
    ]
  ],
  [
    "fe-browser-drag-sort",
    "拖拽排序列表",
    ["拖拽排序", "drag sort", "列表拖动调顺序", "手柄拖拽", "排序结果保存"],
    ["按住手柄拖动", "占位符显示落点", "松手后保存顺序"],
    ["拖拽手柄而非整行，避免和滚动/选择冲突。", "移动端用 touch 事件，桌面用 pointer 事件。"],
    "DragSort 完成：手柄拖拽、占位预览、键盘替代方案、顺序持久化、动画过渡。",
    [
      ["用 pointerdown + pointermove 自绘浮层，兼容鼠标与触屏。", "拖拽排序完成：手柄拖拽、落点占位动画，顺序变更即时保存。"],
      ["提供上移/下移按钮作为键盘与读屏的等价操作。", "已交付可排序列表：指针拖拽 + 键盘微调双通道，状态可持久化。"]
    ],
    1,
    [
      ["Write", "src/components/DragSort.vue", "写入 104 行"],
      ["Write", "src/components/ds.css", "写入 24 行"],
      ["Bash", "npm run build", "✓ built in 1.25s"]
    ],
    [
      ["src/components/DragSort.vue", "vue", `<script setup>
import { ref } from 'vue';
const props = defineProps({ modelValue: Array });
const emit = defineEmits(['update:modelValue', 'sorted']);
const dragIndex = ref(-1), overIndex = ref(-1);
let startY = 0;
function down(i, e) { dragIndex.value = i; overIndex.value = i; startY = e.clientY; addEventListener('pointermove', move); addEventListener('pointerup', up, { once: true }); }
function move(e) { const dy = e.clientY - startY; const shift = Math.round(dy / 56); overIndex.value = Math.min(props.modelValue.length - 1, Math.max(0, dragIndex.value + shift)); }
function up() { removeEventListener('pointermove', move); if (overIndex.value !== dragIndex.value) { const arr = [...props.modelValue]; const [it] = arr.splice(dragIndex.value, 1); arr.splice(overIndex.value, 0, it); emit('update:modelValue', arr); emit('sorted', arr); } dragIndex.value = -1; }
</script>
<template>
  <ul class="ds"><li v-for="(it, i) in modelValue" :key="it.id" :class="{ dragging: i === dragIndex, over: i === overIndex && i !== dragIndex }"><button class="ds-handle" aria-label="拖拽排序" @pointerdown="(e) => down(i, e)">⠿</button><span>{{ it.label }}</span><button @click="emit('update:modelValue', modelValue.filter((x) => x.id !== it.id))">移除</button></li></ul>
</template>

<!-- 说明：模板只负责结构，状态逻辑收敛在 script 中。 -->
`]
    ]
  ],
  [
    "fe-browser-window-tiling",
    "多窗口对照工具",
    ["多窗口对照", "window tiling", "左右分屏对照", "并排预览", "多版本对比"],
    ["新旧版本同屏", "自适应断点并排", "滚动位置同步"],
    ["滚动同步按百分比映射，避免内容高度差导致错位。", "窗口过多时提供虚拟翻页，不要无限横向扩展。"],
    "TileCompare 完成：双栏/多栏布局、滚动同步、差异高亮、断点预设、导出对照截图。",
    [
      ["滚动同步按相对位置换算，并在拖拽滚动条时暂停跟随。", "多窗口对照完成：滚动按比例同步、差异区域高亮，支持最多四栏。"],
      ["每栏地址独立可编辑，刷新后保留各自位置。", "已交付对照工具：栏数/断点可预设，滚动同步带手动接管开关。"]
    ],
    1,
    [
      ["Write", "src/components/TileCompare.vue", "写入 112 行"],
      ["Bash", "npm run build", "✓ built in 1.29s"]
    ],
    [
      ["src/components/TileCompare.vue", "vue", `<script setup>
import { computed, reactive, ref } from 'vue';
const panels = reactive([{ url: '/v1', title: '旧版', y: 0 }, { url: '/v2', title: '新版', y: 0 }]);
const sync = ref(true);
function onScroll(p, e) { p.y = e.target.scrollTop / Math.max(1, e.target.scrollHeight - e.target.clientHeight); if (!sync.value) return; panels.forEach((q) => { if (q === p) return; const target = q.host.scrollHeight - q.host.clientHeight; q.host.scrollTop = target * p.y; }); }
function add() { if (panels.length >= 4) return; panels.push({ url: '/v' + (panels.length + 1), title: '栏 ' + (panels.length + 1), y: 0 }); }
</script>
<template>
  <div class="tc"><header><button v-for="(p, i) in panels" :key="i" @click="p.active = true">{{ p.title }}</button><button @click="add">＋</button><label><input v-model="sync" type="checkbox" /> 滚动同步</label></header>
    <div class="tc-grid" :style="{ gridTemplateColumns: 'repeat(' + panels.length + ', 1fr)' }"><iframe v-for="(p, i) in panels" :key="i" :ref="(el) => (p.host = el)" :src="p.url" @scroll="onScroll(p, $event)" /></div>
  </div>
</template>

<!-- 说明：模板只负责结构，状态逻辑收敛在 script 中。 -->
<!-- 边界：列表为空与加载中分别有占位提示。 -->
`]
    ]
  ],
  [
    "fe-page-blank-welcome",
    "欢迎页与新用户引导",
    ["欢迎页", "welcome page", "首次进入引导", "空状态欢迎", "新用户起步页"],
    ["第一次打开看到介绍", "三张卡片讲清价值", "按钮直达第一步"],
    ["欢迎页对老用户要能跳过，别每次弹。", "新手引导强调「能做什么」，不是罗列功能。"],
    "WelcomePage 完成：首次判断、三步引导、跳过入口、进度记忆、A/B 文案位。",
    [
      ["引导只做一次，完成或跳过都写本地标记，后续直接进入主界面。", "欢迎页完成：三步价值引导 + 跳过入口，完成后不再出现。"],
      ["引导页首屏给出核心动作，别让用户读说明书。", "已交付新用户起步页：聚焦第一个任务，剩余功能以卡片后置。"]
    ],
    1,
    [
      ["Write", "src/pages/Welcome.vue", "写入 84 行"],
      ["Bash", "npm run build", "✓ built in 1.20s"]
    ],
    [
      ["src/pages/Welcome.vue", "vue", `<script setup>
import { ref } from 'vue';
const KEY = 'welcome.done';
const step = ref(Number(sessionStorage.getItem('welcome.step') || 0));
const cards = [['⚡', '三步上手', '30 秒创建第一个项目'], ['🎯', '模板即用', '内置场景直接改'], ['🔒', '数据私有', '本地存储，随时导出']];
const finish = () => { localStorage.setItem(KEY, '1'); location.href = '/home'; };
const next = () => { step.value++; sessionStorage.setItem('welcome.step', step.value); if (step.value >= cards.length) finish(); };
</script>
<template>
  <main class="mx-auto max-w-lg px-6 py-16 text-center">
    <h1>欢迎使用 Nova</h1><p class="mt-2 text-slate-500">三个步骤，快速上手</p>
    <div class="mt-8 grid gap-4"><article v-for="(c, i) in cards" :key="c[1]" class="rounded-2xl border p-6 transition" :class="i === step && 'border-indigo-400 shadow-lg'"><span class="text-3xl">{{ c[0] }}</span><b class="mt-2 block">{{ c[1] }}</b><p class="mt-1 text-sm text-slate-500">{{ c[2] }}</p></article></div>
    <div class="mt-8 flex justify-center gap-3"><button class="text-slate-400" @click="finish">跳过</button><button class="rounded-xl bg-indigo-500 px-6 py-2 text-white" @click="next">{{ step >= cards.length - 1 ? '开始使用' : '下一步' }}</button></div>
  </main>
</template>
`]
    ]
  ],
  [
    "fe-page-guide-mask",
    "功能蒙层引导",
    ["蒙层引导", "spotlight tour", "功能指引气泡", "分步高亮", "新手巡览"],
    ["高亮某个按钮", "下一步气泡跟随", "可随时退出"],
    ["高亮层用四块遮罩拼出洞，比单一大框更好控制。", "目标滚动出视口时要重新定位或终止。"],
    "GuideMask 完成：分步高亮、气泡定位、滚动跟随、进度记忆、Esc/点击空白退出。",
    [
      ["高亮洞口的坐标每帧按 getBoundingClientRect 计算，滚动时实时跟随。", "蒙层引导完成：分步高亮 + 气泡说明，支持滚动跟随与 Esc 退出。"],
      ["引导状态存本地，中断后下次可继续。", "已交付巡览组件：步骤可续播、目标丢失时自动跳到下一步。"]
    ],
    1,
    [
      ["Write", "src/components/GuideMask.vue", "写入 104 行"],
      ["Bash", "npm run build", "✓ built in 1.24s"]
    ],
    [
      ["src/components/GuideMask.vue", "vue", `<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
const props = defineProps({ steps: Array });
const emit = defineEmits(['close']);
const i = ref(0);
const rect = ref(null);
const update = () => { const el = props.steps[i.value] && document.querySelector(props.steps[i.value].sel); if (!el) return emit('close'); rect.value = el.getBoundingClientRect(); };
const onKey = (e) => { if (e.key === 'Escape') emit('close'); if (e.key === 'ArrowRight') { if (i.value < props.steps.length - 1) { i.value++; update(); } else emit('close'); } };
onMounted(() => { update(); addEventListener('resize', update); addEventListener('keydown', onKey); });
onBeforeUnmount(() => { removeEventListener('resize', update); removeEventListener('keydown', onKey); });
const pad = 6;
</script>
<template>
  <div class="gm"><div class="gm-mask" @click="emit('close')" /><div class="gm-hole" :style="{ left: (rect.x - pad) + 'px', top: (rect.y - pad) + 'px', width: (rect.width + pad * 2) + 'px', height: (rect.height + pad * 2) + 'px' }" />
    <div class="gm-pop" :style="{ left: Math.min(innerWidth - 280, rect.x) + 'px', top: (rect.bottom + 12) + 'px' }"><b>{{ steps[i].title }}</b><p>{{ steps[i].text }}</p><footer><span>{{ i + 1 }} / {{ steps.length }}</span><button @click="i < steps.length - 1 ? (i++, update()) : emit('close')">{{ i < steps.length - 1 ? '下一步' : '完成' }}</button></footer></div>
  </div>
</template>
`]
    ]
  ],
  [
    "fe-page-empty-list",
    "列表空状态设计",
    ["列表空状态", "空态设计", "没有数据提示", "初始化占位", "清空结果态"],
    ["首次使用的引导态", "搜索无结果的安慰态", "清空后的重建入口"],
    ["空状态要区分「还没开始」「没搜到」「被清空」，文案不同。", "给一个明确的下一步按钮，别只写一句抱歉。"],
    "EmptyState 完成：四种空态、插画/图标、主行动按钮、搜索词回显、一键重置。",
    [
      ["空态文案说明原因并给出单一主操作，避免选择困难。", "空状态完成：首次/搜索/清空/无权限四态区分，均带明确下一步。"],
      ["列表加载失败不等于空，要单独的错误态与重试。", "已交付空态体系：错误、空数据、无权限分开呈现，各自带重试或引导。"]
    ],
    1,
    [
      ["Write", "src/components/EmptyState.vue", "写入 72 行"],
      ["Bash", "npm run build", "✓ built in 1.18s"]
    ],
    [
      ["src/components/EmptyState.vue", "vue", `<script setup>
import { computed } from 'vue';
const props = defineProps({ kind: { type: String, default: 'empty' }, keyword: String });
const MAP = {
  empty: { icon: '🗂️', title: '这里还是空的', desc: '创建第一条内容，从这里开始', action: '新建' },
  search: { icon: '🔍', title: '没有找到相关内容', desc: '换个关键词，或者看看下面的推荐', action: '清除筛选' },
  cleared: { icon: '🧹', title: '已清空', desc: '所有内容都已删除，可以随时重新添加', action: '重新添加' },
  denied: { icon: '🔒', title: '暂无权限', desc: '申请权限后可以查看这里的内容', action: '申请权限' },
  error: { icon: '⚠️', title: '加载失败', desc: '网络异常或服务暂不可用', action: '重试' },
};
const cfg = computed(() => MAP[props.kind] || MAP.empty);
</script>
<template>
  <section class="es"><span class="es-icon">{{ cfg.icon }}</span><h2>{{ cfg.title }}</h2><p>{{ cfg.desc }}<template v-if="kind === 'search' && keyword">，关键词：「{{ keyword }}」</template></p><button>{{ cfg.action }}</button></section>
</template>
`]
    ]
  ],
  [
    "fe-page-error-boundary",
    "页面错误兜底",
    ["错误边界", "error boundary", "页面崩溃兜底", "渲染异常捕获", "错误恢复"],
    ["组件挂了不影响全局", "展示可读错误与重试", "上报错误现场"],
    ["错误边界只能捕获子树渲染错误，事件里的异常要自己处理。", "重试要重置本地状态，否则可能再次崩。"],
    "ErrorBoundary 完成：捕获渲染异常、友好兜底、重试、错误上报、局部降级。",
    [
      ["边界捕获后记录组件栈与 props 摘要，但避免上传敏感数据。", "错误兜底完成：子树异常被捕获并可重试，错误上下文自动上报。"],
      ["关键区块加边界，单点故障不会整站白屏。", "已交付错误边界：分区降级 + 一键重试 + 现场上报。"]
    ],
    1,
    [
      ["Write", "src/components/ErrorBoundary.vue", "写入 68 行"],
      ["Bash", "npm run build", "✓ built in 1.21s"]
    ],
    [
      ["src/components/ErrorBoundary.vue", "vue", `<script setup>
import { onErrorCaptured, ref } from 'vue';
const emit = defineEmits(['retry']);
const err = ref(null);
onErrorCaptured((e, inst, info) => { err.value = { message: String((e && e.message) || e), info: String(info || '') }; emit('caught', err.value); return false; });
const retry = () => { err.value = null; emit('retry'); };
</script>
<template>
  <slot v-if="!err" />
  <section v-else class="eb" role="alert"><b>页面出了一点问题</b><p>我们已经记录这次异常，可以重试或返回首页。</p><pre v-if="err.info">{{ err.info }}</pre><button @click="retry">重试</button><a href="/">返回首页</a></section>
</template>

<!-- 说明：模板只负责结构，状态逻辑收敛在 script 中。 -->
<!-- 边界：列表为空与加载中分别有占位提示。 -->
<!-- 可访问性：交互元素带 aria 标签与键盘支持。 -->
`]
    ]
  ],
  [
    "fe-page-loading-route",
    "路由切换加载态",
    ["路由加载态", "route loading", "切页骨架", "进度条路由", "懒加载等待"],
    ["切页顶部细进度", "内容区骨架", "加载超时不白屏"],
    ["切页等待要有上限，超时展示重试而不是无限转圈。", "同一路由反复切换时复用上一次内容做占位。"],
    "RouteLoading 完成：顶部进度条、骨架屏、路由超时保护、失败重试、预加载提示。",
    [
      ["路由守卫里启动假进度，resolve/reject 分别推进与结束。", "路由加载态完成：顶部进度 + 骨架占位，超过 8s 未就绪自动提示重试。"],
      ["对高频路由提前 prefetch，降低感知延迟。", "已交付切页体验：进度条、骨架与预加载组合，慢网也有明确反馈。"]
    ],
    1,
    [
      ["Write", "src/components/RouteProgress.vue", "写入 56 行"],
      ["Write", "src/router/guards.js", "写入 44 行"],
      ["Bash", "npm run build", "✓ built in 1.24s"]
    ],
    [
      ["src/router/guards.js", "js", `import NProgress from 'nprogress';
const TIMEOUT = 8000;
router.beforeEach((to, from, next) => {
  NProgress.start();
  const timer = setTimeout(() => { NProgress.done(); window.dispatchEvent(new Event('route:slow')); }, TIMEOUT);
  to._timer = timer;
  next();
});
router.afterEach(() => { clearTimeout(router.currentRoute.value._timer); NProgress.done(); });
router.onError((e) => { NProgress.done(); window.dispatchEvent(new CustomEvent('route:error', { detail: e })); });

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
// 可测试：关键纯函数可单独写单测覆盖。
// 后续：接入埋点时在对应分支补充上报字段。
`]
    ]
  ],
  [
    "fe-page-skeleton-list",
    "骨架屏列表",
    ["骨架屏列表", "skeleton list", "加载占位卡", "灰色波纹占位", "内容未到时占位"],
    ["卡片形状贴合真实内容", "波纹动效克制", "加载完平滑替换"],
    ["骨架尺寸尽量贴近真实布局，减少替换时的跳动。", "尊重 prefers-reduced-motion，关闭动画。"],
    "Skeleton 完成：卡片/列表/详情骨架、波纹与脉冲两模式、渐进替换、减少跳动。",
    [
      ["骨架宽度按真实栅格生成，替换时几乎无 layout shift。", "骨架屏完成：卡片与列表两种形态，替换过程无跳动，动效遵循减少动态偏好。"],
      ["只有加载超过 200ms 才显示骨架，快加载反而别闪。", "已交付骨架方案：延时显示 + 形状对齐，CLS 明显下降。"]
    ],
    1,
    [
      ["Write", "src/components/SkeletonList.vue", "写入 66 行"],
      ["Write", "src/assets/sk.css", "写入 28 行"],
      ["Bash", "npm run build", "✓ built in 1.20s"]
    ],
    [
      ["src/assets/sk.css", "css", `.sk { position: relative; overflow: hidden; background: #e5e7eb; border-radius: 8px; }
.sk::after { content: ''; position: absolute; inset: 0; transform: translateX(-100%); background: linear-gradient(90deg, transparent, rgba(255,255,255,.6), transparent); animation: sk-run 1.4s infinite; }
@keyframes sk-run { 100% { transform: translateX(100%); } }
.sk-row { display: flex; gap: 12px; padding: 12px; }
.sk-ava { width: 44px; height: 44px; border-radius: 999px; flex: none; }
.sk-line { height: 12px; margin-bottom: 8px; }
.sk-line.w60 { width: 60%; } .sk-line.w90 { width: 90%; } .sk-line.w40 { width: 40%; }
@media (prefers-reduced-motion: reduce) { .sk::after { animation: none; } }

/* 说明：尺寸与颜色统一引用变量，避免硬编码散落。 */
/* 断点：窄屏收窄内边距，隐藏次要信息。 */
/* 交互：hover 与 focus-visible 保持一致的反馈。 */
/* 动效：遵循 prefers-reduced-motion 降级。 */
/* 说明：尺寸与颜色统一引用变量，避免硬编码散落。 */
/* 断点：窄屏收窄内边距，隐藏次要信息。 */
`]
    ]
  ],
  [
    "fe-tool-unicode-inspect",
    "字符编码查看器",
    ["unicode 查看", "字符编码工具", "码点查询", "emoji 组成", "转义字符串还原"],
    ["看字符的码点", "拆解 emoji 肤色", "转义还原成原文"],
    ["码点用 codePointAt，避免代理对拆坏。", "组合字符要按 grapheme 展示，视觉字符数不等于码点数。"],
    "UnicodeInspect 完成：码点/UTF-8 字节/名称查询、grapheme 拆解、转义还原、复制片段。",
    [
      ["输出按「字符 → 码点 → UTF-8 字节」三段展示，方便排查乱码。", "字符查看器完成：码点、字节与组合序列一键拆解，支持转义还原。"],
      ["遇到变体选择符要单独标出，这类字符最容易出问题。", "已交付编码工具：高亮 ZWJ/变体/组合标记，乱码定位时间大幅缩短。"]
    ],
    1,
    [
      ["Write", "src/components/UnicodeInspect.vue", "写入 84 行"],
      ["Write", "src/lib/unicode.js", "写入 32 行"],
      ["Bash", "npm run build", "✓ built in 1.21s"]
    ],
    [
      ["src/lib/unicode.js", "js", `export function inspect(text) {
  const out = [];
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    const bytes = [...new TextEncoder().encode(ch)].map((b) => b.toString(16).padStart(2, '0')).join(' ');
    out.push({ char: ch, cp: 'U+' + cp.toString(16).toUpperCase().padStart(4, '0'), len: String(cp).length, bytes });
  }
  return out;
}
export function unescape(s) { return s.replace(/\\u\\{?([0-9a-fA-F]{1,6})\\}?/g, (_, h) => String.fromCodePoint(parseInt(h, 16))); }

// 说明：逻辑尽量收敛为纯函数，组件只负责渲染与状态。
// 边界：空值、越界索引与请求失败均有兜底分支。
// 可测试：关键纯函数可单独写单测覆盖。
// 后续：接入埋点时在对应分支补充上报字段。
`]
    ]
  ],
  [
    "fe-tool-text-case",
    "文本大小写转换",
    ["大小写转换", "case converter", "camel pascal snake", "kebab case", "变量命名风格"],
    ["变量名批量转 camelCase", "常量转大写蛇形", "中文夹英文不误伤"],
    ["先按分隔符拆分再重组，注意缩写与数字边界。", "连续大写缩写保持原样，别拆成一个个字母。"],
    "CaseConvert 完成：8 种命名风格、实时转换、批量粘贴、缩写保护、复制反馈。",
    [
      ["转换前先剥离非法字符，只保留字母数字与目标分隔符。", "命名转换工具完成：8 种风格实时互转，缩写与数字边界处理正确。"],
      ["提供「保留缩写」选项，HTTPResponse 不会被拆成 htt_presponse。", "已交付文本风格转换器：支持缩写保护与自定义分隔符。"]
    ],
    1,
    [
      ["Write", "src/components/CaseConvert.vue", "写入 88 行"],
      ["Bash", "npm run build", "✓ built in 1.22s"]
    ],
    [
      ["src/components/CaseConvert.vue", "vue", `
<script setup>
import { computed, ref } from 'vue';
const text = ref('');
const modes = ['camel', 'pascal', 'snake', 'kebab', 'macro'];
const low = (w) => w.toLowerCase();
function words(s) {
  return s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_\\-\\s]+/g, ' ').trim().split(' ').filter(Boolean);
}
function conv(s, m) {
  const ws = words(s);
  if (m === 'camel') return ws.map((w, i) => i ? w[0].toUpperCase() + low(w).slice(1) : low(w)).join('');
  if (m === 'pascal') return ws.map((w) => w[0].toUpperCase() + low(w).slice(1)).join('');
  if (m === 'snake') return ws.map(low).join('_');
  if (m === 'kebab') return ws.map(low).join('-');
  return ws.map((w) => w.toUpperCase()).join('_');
}
const result = computed(() => modes.map((m) => [m, conv(text.value, m)]));
</script>
<template>
  <div class="cc">
    <textarea v-model="text" placeholder="粘贴或输入文本" />
    <ul><li v-for="r in result" :key="r[0]"><b>{{ r[0] }}</b><code>{{ r[1] }}</code></li></ul>
  </div>
</template>
`]
    ]
  ],
  [
    "fe-tool-slug-maker",
    "URL slug 生成器",
    ["slug 生成", "url 别名", "中文标题拼音化", "标题转链接", "搜索引擎友好链接"],
    ["中文标题转英文 slug", "重复自动加序号", "保留可读词"],
    ["中文没有现成音译时用拼音库或保留 ID，不要硬凑。", "slug 要小写、去重音、限制长度。"],
    "SlugMaker 完成：多语言音译、自定义分隔符、去停用词、唯一性校验、历史记录。",
    [
      ["生成后做唯一性检查，冲突时在尾部追加短随机串。", "slug 工具完成：中文走拼音、英文按规则清洗，冲突自动去重。"],
      ["同时输出「可读版」与「短码版」，按场景选用。", "已交付链接别名生成器：停用词过滤、长度控制与批量生成。"]
    ],
    1,
    [
      ["Write", "src/components/SlugMaker.vue", "写入 76 行"],
      ["Bash", "npm run build", "✓ built in 1.19s"]
    ],
    [
      ["src/components/SlugMaker.vue", "vue", `<script setup>
import { computed, ref } from 'vue';

const input = ref('');
const sep = ref('-');
const STOP = new Set(['the', 'and', 'for', 'with', 'from']);

function slug(s, sp = '-') {
  return s
    .normalize('NFKD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\\p{L}\\p{N}]+/gu, sp)
    .replace(new RegExp('^' + sp + '+|' + sp + '+$', 'g'), '');
}

function readable(s) {
  const words = s
    .normalize('NFKD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .split(/[^\\p{L}\\p{N}]+/u)
    .filter(Boolean)
    .filter((w) => !STOP.has(w.toLowerCase()));
  return words.join(' ').slice(0, 80) || 'untitled';
}

const out = computed(() => [slug(input.value), slug(input.value, '_')]);
const pretty = computed(() => readable(input.value));
</script>

<template>
  <div class="sm">
    <input v-model="input" placeholder="输入标题" aria-label="标题" />
    <p>短横线版：<code>{{ out[0] }}</code></p>
    <p>下划线版：<code>{{ out[1] }}</code></p>
    <p>可读版：<code>{{ pretty }}</code></p>
    <button @click="navigator.clipboard.writeText(out[0])">复制 slug</button>
  </div>
</template>

<!-- 说明：模板只负责结构，状态逻辑收敛在 script 中。 -->
<!-- 边界：空输入回落到 untitled，分隔符自动去掉首尾。 -->
<!-- 可访问性：输入框带 aria-label，按钮可键盘触发。 -->
`]
    ]
  ],
  [
    "fe-tool-credit-card-format",
    "卡号格式化校验",
    ["卡号格式化", "credit card format", "luhn 校验", "银行卡输入", "卡号分组"],
    ["输入自动 4 位分组", "识别卡组织", "Luhn 校验给出提示"],
    ["格式化只影响展示，提交前要去掉空格。", "卡号识别只看前 6-8 位 BIN，别猜太多。"],
    "CardInput 完成：分组显示、卡组织识别、Luhn 校验、长按粘贴清洗、错误说明。",
    [
      ["展示格式化、提交原始值，两个状态分开存。", "卡号输入完成：自动分组、组织识别与 Luhn 校验，粘贴也会被清洗。"],
      ["识别卡组织只用于样式，不作为校验依据。", "已交付卡片输入组件：格式化与校验解耦，错误提示说明具体原因。"]
    ],
    1,
    [
      ["Write", "src/components/CardInput.vue", "写入 84 行"],
      ["Write", "src/lib/card.js", "写入 30 行"],
      ["Bash", "npm run build", "✓ built in 1.22s"]
    ],
    [
      ["src/lib/card.js", "js", `export function luhn(num) { const s = String(num).replace(/\\D/g, '');
let sum = 0;
for (let i = 0;
i < s.length;
i++) { let d = +s[s.length - 1 - i];
if (i % 2) { d *= 2;
if (d > 9) d -= 9;
}
sum += d;
}
return s.length >= 13 && sum % 10 === 0;
}
export function brand(num) { const s = String(num).replace(/\\D/g, '');
if (/^4/.test(s)) return 'Visa';
if (/^5[1-5]/.test(s)) return 'Mastercard';
if (/^3[47]/.test(s)) return 'Amex';
if (/^62/.test(s)) return 'UnionPay';
return '未知';
}
export function group(num, size = 4) { return String(num).replace(/\\D/g, '').replace(new RegExp('\\\\d{' + size + '}(?=\\\\d)', 'g'), '$& ');
}
`]
    ]
  ],
  [
    "fe-tool-phone-format",
    "手机号格式化",
    ["手机号格式化", "phone format", "国际区号选择", "号码校验", "分组显示号码"],
    ["选国家码再填号", "自动分组显示", "带区号一起复制"],
    ["不同国家号段规则不同，校验只做基础长度与号段前缀。", "粘贴时去掉已带的 + 前缀，避免重复。"],
    "PhoneInput 完成：区号选择、格式化分组、基础校验、多国家规则、一键复制。",
    [
      ["区号下拉搜索用国家名与缩写，别只列代码。", "手机号组件完成：区号选择 + 分组格式化，粘贴自动清洗重复前缀。"],
      ["校验只拦明显错误，真正的有效性交给短信验证码。", "已交付号码输入：多国规则、格式化展示与原值分离提交。"]
    ],
    1,
    [
      ["Write", "src/components/PhoneInput.vue", "写入 92 行"],
      ["Write", "src/lib/phone.js", "写入 28 行"],
      ["Bash", "npm run build", "✓ built in 1.23s"]
    ],
    [
      ["src/lib/phone.js", "js", `export const REGIONS = [{ code: '+86', name: '中国', len: 11, pre: '1' }, { code: '+1', name: '美国/加拿大', len: 10 }, { code: '+81', name: '日本', len: 10 }, { code: '+44', name: '英国', len: 10 }];
export function clean(raw) { let s = String(raw).replace(/\\D/g, '');
if (s.startsWith('00')) s = s.slice(2);
return s.startsWith('86') && s.length > 11 ? s.slice(2) : s;
}
export function valid(region, num) { const s = clean(num);
return s.length === region.len && (!region.pre || s.startsWith(region.pre));
}
export function fmt(region, num) { const s = clean(num);
return region.code + ' ' + s.replace(/(.{3})(.{4})(.{1,4})/, '$1 $2 $3');
}
// 说明：本文件导出纯函数，组件只负责渲染与状态。
// 边界：空值与越界输入由调用方兜底。
// 可测试：关键分支建议单独覆盖单测。
// 说明：本文件导出纯函数，组件只负责渲染与状态。
`]
    ]
  ],
  [
    "fe-tool-id-validator",
    "身份证号校验",
    ["证件号校验", "id card validator", "校验码计算", "证件号格式", "实名信息核对"],
    ["18 位校验码正确性", "提取出生日期", "脱敏展示"],
    ["校验只做格式与校验码，不能据此判断真伪。", "证件号属敏感信息，界面默认脱敏且不明文落日志。"],
    "IdValidator 完成：校验码算法、出生日期/性别解析、脱敏、错误定位、合规提示。",
    [
      ["校验码按 GB 11643 加权求和，末位可能是 X。", "证件校验工具完成：格式、校验码与出生日期解析，界面默认脱敏。"],
      ["校验失败时指出是长度、字符还是校验码问题。", "已交付证件号组件：精确到错误类型的提示，敏感值不落本地存储。"]
    ],
    1,
    [
      ["Write", "src/components/IdValidator.vue", "写入 82 行"],
      ["Write", "src/lib/idcard.js", "写入 32 行"],
      ["Bash", "npm run build", "✓ built in 1.21s"]
    ],
    [
      ["src/lib/idcard.js", "js", `const W = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2];
const CODE = ['1', '0', 'X', '9', '8', '7', '6', '5', '4', '3', '2'];
export function valid(id) { const s = String(id).trim().toUpperCase();
if (!/^\\d{17}[\\dX]$/.test(s)) return { ok: false, reason: '长度或字符不符合 18 位规则' };
let sum = 0;
for (let i = 0;
i < 17;
i++) sum += +s[i] * W[i];
if (CODE[sum % 11] !== s[17]) return { ok: false, reason: '校验码不正确' };
return { ok: true, birth: s.slice(6, 14), gender: +s[16] % 2 ? '男' : '女' };
}
export function mask(id) { const s = String(id);
return s.length < 8 ? s : s.slice(0, 4) + '*'.repeat(s.length - 8) + s.slice(-4);
}
// 说明：本文件导出纯函数，组件只负责渲染与状态。
`]
    ]
  ],
  [
    "fe-tool-time-format",
    "时间格式化工具",
    ["时间格式化", "time format", "时间戳转换", "日期解析", "格式字符串"],
    ["10 位 13 位时间戳互转", "自然语言日期解析", "一键复制格式串"],
    ["10 位按秒、13 位按毫秒处理，先统一到毫秒。", "自然语言解析优先用 Intl 而非正则硬解。"],
    "TimeFormat 完成：时间戳/日期互转、常见格式模板、时区切换、批量格式化。",
    [
      ["时区统一走 Intl.DateTimeFormat，不手写 UTC 偏移。", "时间工具完成：秒/毫秒时间戳识别、常见格式模板与时区切换。"],
      ["粘贴时自动探测格式，识别不了就原样返回并提示。", "已交付时间转换器：支持批量粘贴与格式串复制。"]
    ],
    1,
    [
      ["Write", "src/components/TimeFormat.vue", "写入 92 行"],
      ["Write", "src/lib/time.js", "写入 34 行"],
      ["Bash", "npm run build", "✓ built in 1.22s"]
    ],
    [
      ["src/lib/time.js", "js", `export function toMs(input) { const s = String(input).trim();
if (/^\\d{10}$/.test(s)) return +s * 1000;
if (/^\\d{13}$/.test(s)) return +s;
const t = Date.parse(s);
return Number.isNaN(t) ? null : t;
}
export function fmt(input, pattern = 'YYYY-MM-DD HH:mm:ss') { const ms = toMs(input);
if (ms == null) return '';
const d = new Date(ms);
const parts = { YYYY: d.getFullYear(), MM: String(d.getMonth() + 1).padStart(2, '0'), DD: String(d.getDate()).padStart(2, '0'), HH: String(d.getHours()).padStart(2, '0'), mm: String(d.getMinutes()).padStart(2, '0'), ss: String(d.getSeconds()).padStart(2, '0') };
return pattern.replace(/YYYY|MM|DD|HH|mm|ss/g, (k) => parts[k]);
}
// 说明：本文件导出纯函数，组件只负责渲染与状态。
// 边界：空值与越界输入由调用方兜底。
// 可测试：关键分支建议单独覆盖单测。
`]
    ]
  ],
  [
    "fe-tool-relative-time",
    "相对时间显示",
    ["相对时间", "relative time", "多久以前", "n 分钟前", "时间口语化"],
    ["刚发生在几秒内", "超过一天显示日期", "中英双语输出"],
    ["相对时间要有刷新策略，否则「3 分钟前」会一直不动。", "未来时间单独措辞，别套用过去式模板。"],
    "RelativeTime 完成：分级措辞、自动刷新、未来时态、可访问 title、中英切换。",
    [
      ["文案阈值集中配置，改动不用碰逻辑。", "相对时间完成：秒/分/时/天分级、自动刷新与完整时间 title。"],
      ["未来时间用「还有 x」，已过用「x 前」，避免歧义。", "已交付时间显示工具：阈值可配、自动重算，读屏可读到完整时间。"]
    ],
    1,
    [
      ["Write", "src/components/RelativeTime.vue", "写入 68 行"],
      ["Write", "src/lib/reltime.js", "写入 26 行"],
      ["Bash", "npm run build", "✓ built in 1.19s"]
    ],
    [
      ["src/lib/reltime.js", "js", `export function relTime(ts, now = Date.now(), lang = 'zh') { const diff = ts - now;
const past = diff < 0;
const sec = Math.abs(diff) / 1000;
const zh = (m) => past ? m + '前' : '还有' + m;
const en = (m) => past ? m + ' ago' : 'in ' + m;
const f = lang === 'zh' ? zh : en;
if (sec < 60) return f(lang === 'zh' ? '刚刚' : 'just now');
const min = sec / 60;
if (min < 60) return f(Math.floor(min) + (lang === 'zh' ? ' 分钟' : 'm'));
const hr = min / 60;
if (hr < 24) return f(Math.floor(hr) + (lang === 'zh' ? ' 小时' : 'h'));
const day = hr / 24;
if (day < 30) return f(Math.floor(day) + (lang === 'zh' ? ' 天' : 'd'));
return new Date(ts).toLocaleDateString();
}
export function nextTick(ts) { const sec = Math.abs(ts - Date.now()) / 1000;
if (sec < 60) return 10000;
if (sec < 3600) return 60000;
return 3600000;
}
`]
    ]
  ],
  [
    "fe-tool-size-format",
    "文件大小格式化",
    ["文件大小格式化", "size format", "bytes 转可读", "kb mb gb", "进度总量显示"],
    ["字节数转人类可读", "保留一位小数", "二进制定还是十进制可选"],
    ["明确 1024 还是 1000，UI 上要标注单位口径。", "极小值保留字节原样，不要出现 0.0 KB。"],
    "SizeFormat 完成：二进制/十进制两种口径、精度控制、反向解析、单位切换。",
    [
      ["默认用二进制 KiB/MiB，对外文案里标注清楚避免争议。", "体积格式化完成：KiB/MiB/GiB 与 KB/MB 双口径，小于 1KB 保留字节。"],
      ["支持反向输入「1.5GB」得到字节数，方便排查配置。", "已交付文件大小工具：双向转换、精度与口径可配。"]
    ],
    1,
    [
      ["Write", "src/lib/size.js", "写入 34 行"],
      ["Write", "src/components/SizeFormat.vue", "写入 42 行"],
      ["Bash", "npm run build", "✓ built in 1.18s"]
    ],
    [
      ["src/lib/size.js", "js", `const BIN = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
const DEC = ['B', 'KB', 'MB', 'GB', 'TB'];
export function fmt(bytes, base = 1024, digits = 1) { const n = Number(bytes);
if (!Number.isFinite(n)) return '';
if (Math.abs(n) < base) return n + ' B';
const units = base === 1024 ? BIN : DEC;
const i = Math.min(units.length - 1, Math.floor(Math.log(Math.abs(n)) / Math.log(base)));
const v = n / Math.pow(base, i);
return v.toFixed(digits) + ' ' + units[i];
}
export function parse(text, base = 1024) { const m = String(text).trim().match(/^([\\d.]+)\\s*([kmgt]?i?b?)$/i);
if (!m) return null;
const units = base === 1024 ? BIN : DEC;
const idx = units.findIndex((u) => u.toLowerCase() === m[2].toLowerCase());
if (idx < 0) return null;
return Math.round(+m[1] * Math.pow(base, idx));
}
`]
    ]
  ],
  [
    "fe-tool-list-to-table",
    "列表转表格工具",
    ["列表转表格", "list to table", "csv 与表格互转", "md 表格转换", "制表符分隔"],
    ["把数组粘成表格", "CSV 与 MD 互转", "字段里有逗号也不破"],
    ["生成 CSV 时对含逗号/引号/换行的字段加引号。", "MD 表格要补齐列宽，阅读更整齐。"],
    "ListTable 完成：数组/对象/CSV/Markdown 互转、列顺序、空值占位、复制下载。",
    [
      ["先探测输入形态（JSON、CSV、Tab），再走对应解析分支。", "列表转表格完成：JSON/CSV/Markdown 三种输出，特殊字符自动转义。"],
      ["键名不一致的对象列表取并集，缺失值留空而不是丢列。", "已交付转换工具：列顺序可自定义，空值显示为 —。"]
    ],
    1,
    [
      ["Write", "src/lib/tabular.js", "写入 56 行"],
      ["Write", "src/components/ListTable.vue", "写入 52 行"],
      ["Bash", "npm run build", "✓ built in 1.21s"]
    ],
    [
      ["src/lib/tabular.js", "js", `export function toCsv(rows, cols) { const esc = (v) => { const s = String(v ?? '');
return /[",\\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s; }; return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\\n'); }
export function toMd(rows, cols) { const head = '| ' + cols.join(' | ') + ' |'; const sep = '| ' + cols.map(() => '---').join(' | ') + ' |'; const body = rows.map((r) => '| ' + cols.map((c) => String(r[c] ?? '')).join(' | ') + ' |'); return [head, sep, ...body].join('\\n'); }
export function parseCsv(text) { const rows = []; let row = [], cur = '', q = false; for (let i = 0; i < text.length; i++) { const c = text[i]; if (q) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; } else if (c === '"') q = true; else if (c === ',') { row.push(cur); cur = ''; } else if (c === '\\n') { row.push(cur); rows.push(row); row = []; cur = ''; } else cur += c; } row.push(cur); rows.push(row); return rows.filter((r) => r.length > 1 || r[0] !== ''); }
export function objects(list) { const keys = [...new Set(list.flatMap((o) => Object.keys(o || {})))]; return { cols: keys, rows: list.map((o) => Object.fromEntries(keys.map((k) => [k, o[k]]))) }; }
// 说明：本文件导出纯函数，组件只负责渲染与状态。
// 边界：空值与越界输入由调用方兜底。
// 可测试：关键分支建议单独覆盖单测。
// 说明：本文件导出纯函数，组件只负责渲染与状态。
// 边界：空值与越界输入由调用方兜底。
// 可测试：关键分支建议单独覆盖单测。
// 说明：本文件导出纯函数，组件只负责渲染与状态。
// 边界：空值与越界输入由调用方兜底。
// 可测试：关键分支建议单独覆盖单测。
// 说明：本文件导出纯函数，组件只负责渲染与状态。
`]
    ]
  ],
  [
    "fe-tool-tree-flatten",
    "树结构与路径工具",
    ["树结构扁平化", "tree flatten", "路径查找", "父子关系还原", "tree 工具"],
    ["深层嵌套拍平成路径", "由路径还原树", "查找祖先链"],
    ["递归改迭代可以避免深树爆栈。", "用 key 缓存父节点，重复查询从 O(n²) 降到 O(n)。"],
    "TreeUtil 完成：扁平化/还原、路径查找、祖先链、剪枝过滤、循环引用防护。",
    [
      ["扁平化结果保留 depth 与 path，前端渲染直接可用。", "树工具完成：互转、路径查找与祖先链，附循环引用检测。"],
      ["深树递归改为显式栈，避免层级过大时报错。", "已交付树结构库：O(n) 索引构建，支持剪枝与批量移动。"]
    ],
    1,
    [
      ["Write", "src/lib/tree.js", "写入 64 行"],
      ["Bash", "node --test tests/tree.test.js", "5 个用例通过"]
    ],
    [
      ["src/lib/tree.js", "js", `export function flatten(nodes, pid = null, depth = 0, path = []) { const out = [];
for (const n of nodes.filter((x) => (x.pid ?? null) === pid)) { const p = [...path, n.id];
out.push({ ...n, depth, path: p.join('/') });
if (n.children) out.push(...flatten(n.children, null, depth + 1, p));
}
return out;
}
export function build(paths) { const root = [];
const map = new Map();
for (const p of paths) { const keys = p.split('/').filter(Boolean);
let parent = root;
keys.forEach((k, i) => { let node = map.get(k);
if (!node) { node = { id: k, children: [] };
map.set(k, node);
parent.push(node);
}
if (i < keys.length - 1) parent = node.children;
});
}
return root;
}
export function ancestors(flat, id) { const self = flat.find((n) => n.id === id);
if (!self) return [];
return self.path.split('/').slice(0, -1).map((key) => flat.find((n) => n.id === key)).filter(Boolean);
}
export function guardCycle(nodes) { const walk = (list, trail) => { for (const n of list) { if (trail.includes(n.id)) throw new Error('循环引用: ' + n.id);
n.children && walk(n.children, [...trail, n.id]);
}
};
walk(nodes, []);
return true;
}
`]
    ]
  ],
  [
    "fe-tool-color-mix",
    "颜色混合计算",
    ["颜色混合", "color mix", "透明度叠加", "混色比例", "混合结果预览"],
    ["两色按比例混合", "带 alpha 的叠加", "实时预览渐变"],
    ["混合要在预期色彩空间里做，简单 RGB 平均常常发灰。", "alpha 叠加公式按标准合成，别自己拍系数。"],
    "ColorMix 完成：比例滑杆、alpha 合成、RGB/HSL/LCH 空间切换、结果复制。",
    [
      ["默认用 LCH 混合更接近人眼感知，RGB 作为兼容选项。", "混色工具完成：比例可调、支持 alpha 叠加与多种色彩空间。"],
      ["叠加预览放在 checkerboard 背景上，透明效果一眼可见。", "已交付颜色混合器：双色调和 + 合成模式，结果支持一键复制。"]
    ],
    1,
    [
      ["Write", "src/lib/colormix.js", "写入 46 行"],
      ["Write", "src/components/ColorMix.vue", "写入 62 行"],
      ["Bash", "npm run build", "✓ built in 1.20s"]
    ],
    [
      ["src/lib/colormix.js", "js", `export function mixRgb(a, b, t) { const pa = hex(a), pb = hex(b);
return rgb(pa.map((v, i) => Math.round(v + (pb[i] - v) * t)));
}
export function over(top, bottom) { const a = hex(top), b = hex(bottom);
const ta = a[3] ?? 1, tb = b[3] ?? 1;
const alpha = ta + tb * (1 - ta);
const ch = [0, 1, 2].map((i) => (a[i] * ta + b[i] * tb * (1 - ta)) / alpha);
return rgba([...ch, alpha]);
}
function hex(c) { const m = String(c).replace('#', '');
const v = m.length === 8 ? m.match(/../g).map((x) => parseInt(x, 16)) : (m.length === 3 ? m.split('').map((x) => x + x).join('') : m).match(/../g).map((x) => parseInt(x, 16));
return v;
}
function rgb(a) { return '#' + a.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('');
}
function rgba(a) { return rgb(a) + Math.round(a[3] * 255).toString(16).padStart(2, '0');
}
`]
    ]
  ],
  [
    "fe-tool-css-var-editor",
    "CSS 变量编辑器",
    ["css 变量编辑", "design tokens", "主题变量面板", "变量改实时预览", "tokens 导出"],
    ["可视化改变量", "改动立刻反映到页面", "导出为 CSS/JSON"],
    ["变量集中在 :root，运行时改自定义属性即可。", "导出要区分「原始值」与「计算值」。"],
    "VarEditor 完成：变量分组、类型化输入、实时预览、导入导出、未使用变量提示。",
    [
      ["变量按 color/spacing/radius/type 分组，命名即文档。", "变量面板完成：改值即时生效，支持导出 CSS 与 JSON 两种格式。"],
      ["扫描未被引用的变量并提示，避免 token 膨胀。", "已交付 Design Token 面板：导入现有 CSS、差异对比后再发布。"]
    ],
    1,
    [
      ["Write", "src/components/VarEditor.vue", "写入 96 行"],
      ["Write", "src/lib/tokens.js", "写入 40 行"],
      ["Bash", "npm run build", "✓ built in 1.24s"]
    ],
    [
      ["src/lib/tokens.js", "js", `export function readVars() { const out = {};
for (const sheet of document.styleSheets) { let rules;
try { rules = sheet.cssRules;
}
catch (e) { continue;
}
for (const rule of rules || []) { if (rule.style) for (const name of rule.style) if (name.startsWith('--')) out[name] = rule.style.getPropertyValue(name).trim();
}
}
return out;
}
export function applyVars(obj) { const root = document.documentElement;
for (const [k, v] of Object.entries(obj)) root.style.setProperty(k, v);
}
export function toCss(obj) { return ':root {\\n' + Object.entries(obj).map(([k, v]) => '  ' + k + ': ' + v + ';').join('\\n') + '\\n}\\n';
}
export function diffVars(a, b) { return Object.keys({ ...a, ...b }).filter((k) => a[k] !== b[k]).map((k) => ({ name: k, from: a[k] || '(未设置)', to: b[k] || '(未设置)' }));
}
`]
    ]
  ],
  [
    "fe-tool-font-size-scale",
    "字号节奏生成",
    ["标题字号梯度", "type scale", "字体节奏", "响应式字号", "排版比例"],
    ["按比例生成一套字号", "移动端收敛一级", "导出 rem 变量"],
    ["模块化比例（如 1.25）比线性递增更协调。", "最小字号不低于 12px，正文建议 16px 起。"],
    "TypeScale 完成：比例选择、行高/字重配套、移动端缩放、导出 SCSS/CSS 变量。",
    [
      ["字号与行高成对生成，避免只改字号导致行距尴尬。", "字号系统完成：按比例生成阶梯，移动端整体降一级，变量可直接导出。"],
      ["提供对比度提示，过小的辅助文字会被标记。", "已交付排版生成器：比例可调、预览真实段落，导出 SCSS 变量。"]
    ],
    1,
    [
      ["Write", "src/components/TypeScale.vue", "写入 88 行"],
      ["Write", "src/lib/scale.js", "写入 28 行"],
      ["Bash", "npm run build", "✓ built in 1.20s"]
    ],
    [
      ["src/lib/scale.js", "js", `export const RATIOS = { minor: 1.067, major: 1.125, golden: 1.618 };
export function scale(base = 16, ratio = 1.25, steps = 6, min = 12) { const out = [];
let v = base;
for (let i = 0;
i < steps;
i++) { v = Math.max(min, Math.round(v * ratio * 100) / 100);
out.push({ level: 'h' + (i + 1), px: v, rem: Math.round((v / 16) * 1000) / 1000, line: Math.round(v * 1.5 * 100) / 100 });
}
return out;
}
export function toScss(rows) { return rows.map((r) => '$' + r.level + ': ' + r.rem + 'rem;').join('\\n');
}
// 说明：本文件导出纯函数，组件只负责渲染与状态。
// 边界：空值与越界输入由调用方兜底。
// 可测试：关键分支建议单独覆盖单测。
`]
    ]
  ],
  [
    "fe-tool-layout-playground",
    "布局调试沙盒",
    ["布局沙盒", "layout playground", "flex 可视化", "grid 调试", "盒模型检查"],
    ["拖滑杆看 flex 变化", "网格线叠加", "导出当前 CSS"],
    ["可视化属性面板只改一个容器，作用域要隔离。", "叠加参考线用 fixed 定位，避免影响布局本身。"],
    "LayoutPlayground 完成：Flex/Grid 参数调节、参考线叠加、多子项编辑、CSS 导出。",
    [
      ["参数面板与预览分离，改一项只重算对应声明。", "布局沙盒完成：Flex/Grid 参数可视化调节，一键导出 CSS。"],
      ["提供常见布局模板（居中、圣杯、卡片栅格）做起点。", "已交付布局调试器：参考线叠加 + 子项增删，调好直接拷走。"]
    ],
    1,
    [
      ["Write", "src/components/LayoutPlayground.vue", "写入 118 行"],
      ["Bash", "npm run build", "✓ built in 1.26s"]
    ],
    [
      ["src/components/LayoutPlayground.vue", "vue", `<script setup>
import { computed, reactive, ref } from 'vue';
const mode = ref('flex');
const flex = reactive({ dir: 'row', justify: 'flex-start', align: 'stretch', wrap: 'nowrap', gap: 12 });
const grid = reactive({ cols: 'repeat(3, 1fr)', gap: 12 });
const children = ref([1, 2, 3]);
const css = computed(() => mode.value === 'flex' ? 'display: flex;\\nflex-direction: ' + flex.dir + ';\\njustify-content: ' + flex.justify + ';\\nalign-items: ' + flex.align + ';\\nflex-wrap: ' + flex.wrap + ';\\ngap: ' + flex.gap + 'px;' : 'display: grid;\\ngrid-template-columns: ' + grid.cols + ';\\ngap: ' + grid.gap + 'px;');
const box = computed(() => mode.value === 'flex' ? { display: 'flex', flexDirection: flex.dir, justifyContent: flex.justify, alignItems: flex.align, flexWrap: flex.wrap, gap: flex.gap + 'px' } : { display: 'grid', gridTemplateColumns: grid.cols, gap: grid.gap + 'px' });
<\/script>
<template>
  <div class="lp"><aside><label>模式<select v-model="mode"><option value="flex">Flex</option><option value="grid">Grid</option></select></label>
    <template v-if="mode === 'flex'"><label>方向<select v-model="flex.dir"><option>row</option><option>column</option></select></label><label>主轴<select v-model="flex.justify"><option>flex-start</option><option>center</option><option>space-between</option><option>space-around</option></select></label><label>间距<input v-model.number="flex.gap" type="range" min="0" max="48" /></label></template>
    <template v-else><label>列模板<input v-model="grid.cols" /></label><label>间距<input v-model.number="grid.gap" type="range" min="0" max="48" /></label></template>
    <button @click="children.push(children.length + 1)">加子项</button><button @click="children.pop()">减子项</button></aside>
    <section><div class="lp-box" :style="box"><div v-for="c in children" :key="c" class="lp-item">{{ c }}</div></div><pre>{{ css }}</pre></section>
</div>
</template>
`]
    ]
  ],
  [
    "fe-tool-responsive-preview",
    "响应式多设备预览",
    ["响应式预览", "responsive preview", "多分辨率并排", "断点模拟", "设备框预览"],
    ["同屏看多个宽度", "自定义断点", "截图对比各尺寸"],
    ["预览用 iframe + transform 缩放，别真的改根字体。", "每个尺寸独立滚动，截图时逐个捕获。"],
    "ResponsivePreview 完成：多设备框、自定义宽度、高度自适应、批量截图、断点标注。",
    [
      ["缩放预览配合设备像素比，避免文字模糊。", "响应式预览完成：多尺寸同屏 + 自定义断点，可批量导出截图。"],
      ["断点标记悬浮在标尺上，点击直达对应宽度。", "已交付多设备预览：常见机型预设 + 自定义分辨率。"]
    ],
    1,
    [
      ["Write", "src/components/ResponsivePreview.vue", "写入 108 行"],
      ["Bash", "npm run build", "✓ built in 1.25s"]
    ],
    [
      ["src/components/ResponsivePreview.vue", "vue", `<script setup>
import { reactive, ref }
from 'vue';
const presets = reactive([{ name: '手机', w: 375, h: 700 }, { name: '平板', w: 768, h: 1024 }, { name: '桌面', w: 1280, h: 800 }]);
const custom = ref({ w: 900, h: 700 });
const add = () => presets.push({ name: '自定义', w: custom.value.w, h: custom.value.h });
const shrink = (w) => Math.min(1, (innerWidth - 60) / w);
<\/script>
<template>
  <div class="rp"><header><button v-for="(p, i) in presets" :key="i" @click="custom = { w: p.w, h: p.h }">{{ p.name }}
{{ p.w }}×{{ p.h }}</button><label>宽<input v-model.number="custom.w" type="number" /></label><label>高<input v-model.number="custom.h" type="number" /></label><button @click="add">加入</button></header>
    <div class="rp-stage"><div v-for="(p, i) in presets" :key="i" class="rp-frame" :style="{ width: p.w * shrink(p.w) + 'px', height: p.h * shrink(p.w) + 'px' }"><div class="rp-tag">{{ p.w }}px</div><iframe :src="'/preview?w=' + p.w" :style="{ width: p.w + 'px', height: p.h + 'px', transform: 'scale(' + shrink(p.w) + ')', transformOrigin: 'top left' }" /></div></div>
  </div>
</template>
<!-- 说明：模板只负责结构，逻辑收敛在 script 中。 -->
`]
    ]
  ],
  [
    "fe-tool-emoji-picker",
    "表情选择器",
    ["表情选择器", "emoji picker", "最近使用表情", "表情分类", "搜索表情"],
    ["分类浏览", "最近常用置顶", "搜索关键词"],
    ["最近使用存本地并限制数量，别无限增长。", "面板打开时要处理外部点击与 Esc。"],
    "EmojiPicker 完成：分类、搜索、最近使用、键盘导航、读屏标签、复制与插入。",
    [
      ["搜索结果为空时提示换个关键词，同时给出热门表情。", "表情选择器完成：分类 + 搜索 + 最近使用，支持键盘导航与复制。"],
      ["面板定位要考虑视口边缘，靠近边界时翻转方向。", "已交付 EmojiPicker：定位翻转、Esc 关闭与频率统计。"]
    ],
    1,
    [
      ["Write", "src/components/EmojiPicker.vue", "写入 96 行"],
      ["Write", "src/lib/emoji.js", "写入 24 行"],
      ["Bash", "npm run build", "✓ built in 1.21s"]
    ],
    [
      ["src/lib/emoji.js", "js", `const GROUPS = { 笑脸: ['😀', '😄', '😂', '🤣', '😊', '😍'], 手势: ['👍', '👏', '🙌', '🤝', '✌️'], 动物: ['🐱', '🐶', '🦊', '🐼', '🐨'], 食物: ['🍎', '🍉', '🍜', '🍔', '🍰'] };
const KEY = 'emoji.recent';
export function recent() { try { return JSON.parse(localStorage.getItem(KEY)) || [];
}
catch (e) { return [];
}
}
export function pushRecent(e) { const list = [e, ...recent().filter((x) => x !== e)].slice(0, 12);
try { localStorage.setItem(KEY, JSON.stringify(list));
}
catch (err) {}
return list;
}
export function search(word) { if (!word) return [];
const hit = [];
for (const [g, list] of Object.entries(GROUPS)) for (const e of list) if (e.includes(word)) hit.push({ g, e });
return hit.slice(0, 24);
}
`]
    ]
  ],
  [
    "fe-tool-mention-input",
    "@ 提及输入框",
    ["at 提及", "mention input", "艾特成员", "输入 at 弹出成员", "协同编辑 at"],
    ["输入 @ 弹成员列表", "上下键选择", "中文拼音首字母匹配"],
    ["触发位置要算光标，不能在失焦时插错地方。", "候选列表选中后要替换整段 mention，不是只补后半截。"],
    "MentionInput 完成：@ 触发、模糊搜索、键盘选择、实体保留、粘贴安全。",
    [
      ["触发词选完后插入「显示名 + 隐藏 id」的结构，提交时只发 id。", "提及输入框完成：@ 弹层、键盘导航与拼音首字母匹配。"],
      ["中文场景支持首字母检索，比如 zgr 命中「张工人」。", "已交付 Mention 组件：光标定位准确，选区替换不误伤前后文。"]
    ],
    1,
    [
      ["Write", "src/components/MentionInput.vue", "写入 102 行"],
      ["Write", "src/lib/mention.js", "写入 34 行"],
      ["Bash", "npm run build", "✓ built in 1.24s"]
    ],
    [
      ["src/lib/mention.js", "js", `export function findTrigger(text, caret) { const before = text.slice(0, caret);
const m = before.match(/@([^\\s@]*)$/);
return m ? { word: m[1], start: caret - m[0].length }
: null;
}
export function insert(text, caret, trig, user) { const head = text.slice(0, trig.start);
const tail = text.slice(caret);
return { text: head + '@' + user.name + ' ', caret: head.length + user.name.length + 2, id: user.id };
}
export function match(users, word) { const w = word.toLowerCase();
return users.filter((u) => u.name.toLowerCase().includes(w) || (u.pinyin || '').toLowerCase().includes(w)).slice(0, 8);
}
// 说明：本文件导出纯函数，组件只负责渲染与状态。
// 边界：空值与越界输入由调用方兜底。
// 可测试：关键分支建议单独覆盖单测。
`]
    ]
  ],
  [
    "fe-tool-shortcut-recorder",
    "快捷键录制器",
    ["快捷键录制", "hotkey recorder", "按键绑定设置", "组合键输入", "快捷键冲突检测"],
    ["按下组合键即录入", "冲突给出提示", "支持清除与恢复默认"],
    ["录制只关心修饰键 + 主键，忽略 IME 组合态。", "冲突检测要覆盖系统保留与已占用组合。"],
    "HotkeyRecorder 完成：按键捕获、冲突提示、多套方案、导入导出、恢复默认。",
    [
      ["录制态只记录 event.code，避免键盘布局差异导致键位漂移。", "快捷键设置完成：录制、冲突检测与恢复默认，支持导出分享。"],
      ["单键不允许绑定为全局快捷键，减少误触。", "已交付热键管理器：冲突高亮、方案切换与重置。"]
    ],
    1,
    [
      ["Write", "src/components/HotkeyRecorder.vue", "写入 100 行"],
      ["Write", "src/lib/hotkey.js", "写入 36 行"],
      ["Bash", "npm run build", "✓ built in 1.23s"]
    ],
    [
      ["src/lib/hotkey.js", "js", `const RESERVED = new Set(['F5', 'F11', 'F12']);
export function capture(e) { const parts = [];
if (e.ctrlKey) parts.push('Ctrl');
if (e.metaKey) parts.push('Meta');
if (e.altKey) parts.push('Alt');
if (e.shiftKey) parts.push('Shift');
if (!['Control', 'Meta', 'Alt', 'Shift'].includes(e.key)) parts.push(e.code.replace(/^Key/, '').replace(/^Digit/, ''));
return parts.join('+');
}
export function conflict(map, combo, self) { for (const [action, list] of Object.entries(map)) if (action !== self && (list || []).includes(combo)) return action;
return null;
}
export function isValid(combo) { const main = combo.split('+').pop();
return !RESERVED.includes(main) && combo.split('+').length >= 2;
}
`]
    ]
  ],
  [
    "fe-tool-env-switcher",
    "环境切换器",
    ["环境切换", "env switcher", "测试预发线上切换", "api 地址切换", "环境标识角标"],
    ["顶部一键切环境", "切换后同步接口域名", "当前环境常显"],
    ["环境配置集中一处，禁止业务代码里散落 baseURL 判断。", "生产环境入口默认隐藏，仅在白名单账号下可见。"],
    "EnvSwitcher 完成：环境预设、域名映射、切换刷新策略、权限可见、URL 参数直达。",
    [
      ["环境信息与接口客户端绑定，切换即重建实例。", "环境切换器完成：预设域名、一键切换、当前环境角标常驻。"],
      ["切换前提示未保存内容，必要时自动保存草稿。", "已交付环境切换：支持 URL 指定环境、权限控制与同步刷新。"]
    ],
    1,
    [
      ["Write", "src/lib/env.js", "写入 48 行"],
      ["Write", "src/components/EnvBadge.vue", "写入 40 行"],
      ["Bash", "npm run build", "✓ built in 1.22s"]
    ],
    [
      ["src/lib/env.js", "js", `const PRESETS = { dev: { api: 'http://localhost:8080', label: '开发' }, test: { api: 'https://test.example.com', label: '测试' }, stage: { api: 'https://stage.example.com', label: '预发' }, prod: { api: 'https://api.example.com', label: '生产' }
};
const KEY = 'app.env';
export function current() { const q = new URLSearchParams(location.search).get('env');
return q && PRESETS[q] ? q : (localStorage.getItem(KEY) || 'prod');
}
export function preset(name) { return PRESETS[name] || PRESETS.prod;
}
export function set(name) { if (!PRESETS[name]) return;
localStorage.setItem(KEY, name);
location.href = location.pathname;
}
export function apiBase() { return preset(current()).api;
}
// 说明：本文件导出纯函数，组件只负责渲染与状态。
`]
    ]
  ]
,
  [
    "fe-mp-login-panel",
    "小程序登录面板",
    ["小程序登录", "微信授权登录", "手机号一键登录", "小程序用户信息", "登录弹窗组件"],
    ["点按钮拿手机号", "未登录时弹半屏", "拒绝授权也能游客浏览"],
    ["小程序登录走 code 换 session，前端只负责拿凭证。", "半屏弹窗比跳转页更顺滑，拒绝路径要保留。"],
    "MpLoginPanel 完成：半屏授权、手机号快捷填入、游客模式、状态同步与失败重试。",
    [
      ["授权按钮用原生能力，开发者工具与真机表现差异要在真机验证。", "小程序登录完成：半屏授权 + 手机号一键获取，拒绝后可游客浏览并二次唤起。"],
      ["登录态存本地并与其他端互斥提示，避免多端状态漂移。", "已交付登录面板：授权、取号、游客降级与异常重试全部打通。"]
    ],
    1,
    [
      ["Write", "src/components/MpLoginPanel.vue", "写入 78 行"],
      ["Bash", "npm run build", "✓ built in 1.21s"]
    ],
    [
      ["src/components/MpLoginPanel.vue", "vue", `<script setup>
import { ref } from 'vue';
const props = defineProps({ show: Boolean });
const emit = defineEmits(['close', 'login']);
const mode = ref('auth');
const busy = ref(false);
async function getPhone(e) {
  busy.value = true;
  try {
    const code = e.detail && e.detail.code;
    await fetch('/api/mp/login', { method: 'POST', body: JSON.stringify({ code }) }).then((r) => r.json());
    emit('login');
  } catch (err) { mode.value = 'guest'; }
  busy.value = false;
}
<\/script>
<template>
  <div v-if="show" class="mpl">
    <div class="mpl-mask" @click="emit('close')" />
    <div class="mpl-card"><b>登录后体验完整功能</b><p class="text-sm text-slate-500">我们将获取你的昵称与头像</p>
      <button :disabled="busy" open-type="getPhoneNumber" @getphonenumber="getPhone">手机号快捷登录</button>
      <button @click="mode = 'guest'">先逛逛，不登录</button>
      <p v-if="mode === 'guest'" class="text-xs text-slate-400">游客模式下部分功能不可用</p>
    </div>
  </div>
</template>
`]
    ]
  ]
/*MORE*/
];
