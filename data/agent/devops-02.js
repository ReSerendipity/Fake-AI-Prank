'use strict';

/**
 * 假编程 Agent 剧本库 · DevOps 方向（二）
 *
 * 覆盖：监控告警、域名与 HTTPS、Shell 排障、Git 工作流、数据库备份、
 *       缓存策略、Android/iOS 打包基础、环境变量管理。
 * 紧凑行格式：[id, title, triggers, examples, reasoning, answer, variants?, weight?, toolCalls?, files?]
 */

module.exports = [
  // ---------------- 监控告警 ----------------
  ['ops-mon-node-exporter', '节点指标采集', ['node exporter', '主机指标采集', 'prometheus 节点', 'cpu 内存监控', '磁盘 io 指标'],
    ['服务器 cpu 内存怎么监控', 'node exporter 安装', 'prometheus 抓哪些指标', '磁盘 io 指标怎么采', '主机监控搭一套'],
    ['主机层监控用 node_exporter 采集，配合 PromQL 出图。', '关键指标是 CPU、内存、磁盘容量与 IO、网络流量。', '采集间隔要权衡精度与存储成本。'],
    '在目标机装 node_exporter 并以 systemd 常驻，Prometheus 加一个 job 抓取 9100 端口。核心面板看 node_cpu_seconds_total、node_memory_MemAvailable_bytes、node_filesystem_avail_bytes、node_disk_io_time_seconds_total。磁盘容量建议同时监控使用率和 inode。',
    [[['默认采集项已经够用，不要盲目开全部 collector。', '太多指标会拖慢查询。'], 'node_exporter 自带几十个 collector，全开会让指标基数暴涨。按需启用 filesystem、diskstats、meminfo、netdev 即可。'],
     [['内存要看 MemAvailable 而不是 MemFree。', '后者不含可回收缓存。'], 'Linux 会把空闲内存拿去做缓存，MemFree 低不代表内存紧张。判断可用性要用 MemAvailable。']],
    1.1,
    [['Write', '/etc/systemd/system/node_exporter.service', '写入 16 行'], ['Bash', 'curl -s localhost:9100/metrics | grep node_memory_MemAvailable', 'node_memory_MemAvailable_bytes 3.21e+09'], ['Bash', 'promtool check config prometheus.yml', 'Checking prometheus.yml  SUCCESS']],
    [['/etc/systemd/system/node_exporter.service', 'ini', `[Unit]
Description=Prometheus Node Exporter
After=network-online.target

[Service]
Type=simple
User=nodeusr
ExecStart=/usr/local/bin/node_exporter \\
  --collector.disable-defaults \\
  --collector.cpu \\
  --collector.meminfo \\
  --collector.filesystem \\
  --collector.diskstats \\
  --collector.netdev \\
  --web.listen-address=:9100
Restart=on-failure
RestartSec=5
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
`]]],

  ['ops-mon-alertmanager-route', '告警路由与抑制', ['告警路由', 'alertmanager 配置', '告警分组抑制', '静默规则', '收件人路由'],
    ['告警太多怎么分组', 'alertmanager 路由树', '维护窗口怎么静默', '相同告警合并', '不同级别发给不同的人'],
    ['告警要先分组再通知，否则会被噪声淹没。', 'route 按标签分流，inhibit_rules 做跨告警抑制。', '静默要有到期时间，避免永久屏蔽。'],
    '配置 route：按 severity 与 team 分流到不同 receiver；group_by 用 cluster 与 alertname 聚合，group_wait 30s、group_interval 5m、repeat_interval 4h。inhibit_rules 让 critical 触发时抑制同服务的 warning。静默必须带 endsAt，并定期清理。',
    [[['重复间隔太短会造成告警风暴。', '按恢复情况设 repeat_interval。'], '同一告警未恢复时会按 repeat_interval 重发。把它设为 4h 或更长，配合分组已足够及时。'],
     [['抑制规则写错会吞掉重要告警。', '只在明确的父子关系上使用。'], 'inhibit 要有 source_matchers 与 target_matchers 且 equal 字段明确，否则可能把不该静默的告警一起压掉。']],
    1.1,
    [['Read', 'alertmanager.yml', '读取 20 行'], ['Write', 'alertmanager.yml', '写入 34 行'], ['Bash', 'amtool check-config alertmanager.yml', 'Checking alertmanager.yml  SUCCESS']],
    [['alertmanager.yml', 'yaml', `global:
  resolve_timeout: 5m
  smtp_smarthost: smtp.internal:587
  smtp_from: alert@example.com

route:
  receiver: fallback
  group_by: [cluster, alertname]
  group_wait: 30s
  group_interval: 5m
  repeat_interval: 4h
  routes:
    - matchers: [severity="critical"]
      receiver: call-oncall
      continue: true
    - matchers: [team="web"]
      receiver: web-group
    - matchers: [severity="warning"]
      receiver: warn-group

inhibit_rules:
  - source_matchers: [severity="critical"]
    target_matchers: [severity="warning"]
    equal: [cluster, alertname]

receivers:
  - name: fallback
    webhook_configs:
      - url: https://hook.example.com/alert
  - name: call-oncall
    webhook_configs:
      - url: https://pager.example.com/critical
  - name: web-group
    slack_configs:
      - channel: "#web-alerts"
  - name: warn-group
    slack_configs:
      - channel: "#web-warn"
`]]],

  ['ops-mon-grafana-dashboard', 'Grafana 看板搭建', ['grafana 面板', '监控看板', 'grafana 变量', '数据源配置', '面板导入导出'],
    ['怎么搭一个服务监控看板', 'grafana 变量怎么用', '面板怎么导入 json', '数据源选 prometheus 还是 influx', '看板给别人复用'],
    ['看板的核心是让关键指标一眼可见，而不是堆满图。', '用变量做多实例切换，导出 JSON 才能版本化。', '权限与数据源要提前规划。'],
    '先加 Prometheus 数据源，再建 Dashboard：顶部放变量（如 instance、service），第一行用 Stat 展示 QPS、错误率、P95 延迟，第二行时序图看趋势，底部放主机资源。面板 JSON 导出后纳入仓库，方便评审与回滚。给团队开 Editor 权限前先确认数据源代理配置正确。',
    [[['把面板 JSON 存进仓库才有版本可追溯。', '界面手改容易丢。'], 'Grafana 支持从文件或 API 导入。把 JSON 纳入 git，变更走 PR，误改也能快速回滚。'],
     [['所有人都能编辑看板会导致口径混乱。', '用只读链接对外分享。'], '对内开放编辑，对外用快照或只读分享链接，避免展示时被误操作改动。']],
    1,
    [['Bash', 'curl -s localhost:3000/api/health', '{"database":"ok","version":"11.2.0"}'], ['Write', 'dashboards/service-overview.json', '写入 18 行片段'], ['Bash', 'grafana-cli admin reset-admin-password', 'Admin password changed']],
    [['provisioning/datasource.yaml', 'yaml', `apiVersion: 1
datasources:
  - name: Prometheus
    type: prometheus
    access: proxy
    url: http://prometheus:9090
    isDefault: true
    editable: false
  - name: Loki
    type: loki
    access: proxy
    url: http://loki:3100
    editable: false
`]]],

  ['ops-mon-uptime-probe', '存活探测告警', ['存活探测', 'uptime 监控', '拨测', '健康检查告警', '站点可用性'],
    ['网站挂了怎么第一时间知道', '怎么做拨测', '健康检查频率多少合适', '探测点放在哪里', '误报太多怎么调'],
    ['存活探测要在用户之前发现问题。', '探测频率与超时决定发现速度与误报率。', '单点探测不可靠，最好多区域交叉验证。'],
    '用 blackbox exporter 或直接 cron curl 探测关键 URL，失败后连续 N 次才告警，避免网络抖动造成误报。超时设 5s，探测间隔 30s。多地域各跑一路，任意两路失败才判定故障。首页之外还要探测登录与支付这类核心链路。',
    [[['单次失败就告警会产生大量误报。', '连续多次失败再通知。'], '把 for 持续时间设成 1~2 分钟，或在探测脚本里连续失败三次才返回非 0，抖动基本消失。'],
     [['从机房内部探测可能看不到用户侧问题。', '加外部拨测点。'], '内网探测正常不代表 DNS、CDN 或运营商链路正常。加一个外部拨测作为对照。']],
    1.1,
    [['Write', 'scripts/uptime-probe.sh', '写入 20 行'], ['Bash', 'bash scripts/uptime-probe.sh https://example.com', 'ok 200 42ms'], ['Bash', 'crontab -l', '*/1 * * * * /opt/scripts/uptime-probe.sh https://example.com >/dev/null 2>&1']],
    [['scripts/uptime-probe.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

URL="\${1:?usage: uptime-probe.sh URL}"
FAIL_FILE="/tmp/probe-fail-$(echo "$URL" | tr -cd 'a-zA-Z0-9')"

for i in 1 2 3; do
  code=$(curl -s -o /dev/null -w "%{http_code}" \\
    --max-time 5 "$URL")
  if [ "$code" = "200" ]; then
    rm -f "$FAIL_FILE"
    echo "ok $code \${i}"
    exit 0
  fi
  sleep 2
done

touch "$FAIL_FILE"
echo "fail code=$code"
exit 1
`]]],

  ['ops-mon-cert-expiry-alert', '证书到期告警', ['证书到期告警', 'ssl 有效期监控', '证书快过期', '域名证书检查', 'https 证书续期提醒'],
    ['怎么提前知道证书快过期', '检查域名证书剩余天数', '证书到期忘了续怎么办', '多域名批量检查', '证书监控阈值设多少'],
    ['证书过期是最容易预防也最容易发生的故障。', '从证书文件读剩余天数最准，比连站点探测更可靠。', '阈值建议 30 天预警、7 天紧急。'],
    '用 openssl x509 -enddate 或 certbot certificates 读取每个域名到期时间，算出剩余天数，低于阈值就告警。批量场景用脚本遍历配置里的 server_name 与证书路径。最佳实践是把自动续期与到期告警一起上，续期成功也要记录。',
    [[['只看线上站点的证书会漏掉备用域名。', '直接检查部署的证书文件。'], '通配符、CDN 回源、负载均衡可能各有一份证书。以实际下发的证书文件为准逐个核对。'],
     [['自动续期成功不代表万事大吉。', '续期后要 reload 并复核。'], 'certbot 续期后如果服务没重载，仍然使用旧证书。把 reload 与续期后的自检放进同一流程。']],
    1.1,
    [['Write', 'scripts/check-cert.sh', '写入 26 行'], ['Bash', 'bash scripts/check-cert.sh /etc/nginx/ssl/example.com.fullchain.pem', 'example.com  expires in 23 days'], ['Bash', 'openssl x509 -enddate -noout -in cert.pem', 'notAfter=Feb 15 12:00:00 2026 GMT']],
    [['scripts/check-cert.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

WARN_DAYS="\${WARN_DAYS:-30}"
CRIT_DAYS="\${CRIT_DAYS:-7}"

check_one() {
  local pem="$1" host
  host=$(openssl x509 -in "$pem" -noout -subject)
  local end epoch now days
  end=$(openssl x509 -in "$pem" -noout -enddate | cut -d= -f2)
  epoch=$(date -d "$end" +%s)
  now=$(date +%s)
  days=$(( (epoch - now) / 86400 ))
  echo "$(basename "$pem")  expires in $days days"
  if [ "$days" -lt "$CRIT_DAYS" ]; then return 2; fi
  if [ "$days" -lt "$WARN_DAYS" ]; then return 1; fi
  return 0
}

rc=0
for f in "$@"; do
  check_one "$f" || rc=$?
done
exit "$rc"
`]]],

  ['ops-mon-disk-watermark', '磁盘水位告警', ['磁盘水位告警', '磁盘使用率', '容量预测', 'inode 告警', '清理策略'],
    ['磁盘快满了想提前收到通知', 'df 报警阈值设多少', '预测多久会满', 'inode 也需要监控吗', '满了自动清理什么'],
    ['容量告警要留出处理时间，不能等到 100%。', '增长率预测比静态阈值更有用。', '清理动作要安全，绝不删除业务数据。'],
    '监控 node_filesystem_avail_bytes 与 inode 使用率，阈值设 85% 预警、95% 严重。再用线性回归按最近 7 天增长量预测剩余天数，提前扩容。自动清理只针对明确的临时目录与日志，且必须加保护名单与干跑开关。',
    [[['静态阈值在缓慢增长的场景下太迟钝。', '加入增长速率预测。'], '每天涨 1% 的磁盘不会立刻触发阈值。用线性外推预测 7 天后是否会超线，能提前一周行动。'],
     [['清理脚本误删是重大事故来源。', '先 dry-run 再白名单执行。'], '自动清理要有路径白名单、最小保留时间与执行日志，并在真正删除前输出将删除的内容供人工抽查。']],
    1,
    [['Write', 'scripts/disk-forecast.py', '写入 30 行'], ['Bash', 'python scripts/disk-forecast.py /var/lib/docker 7', 'usage=82% growth=1.4%/day forecast_full=12 days'], ['Bash', 'bash scripts/disk-forecast.py /var/log', 'usage=71% growth=0.2%/day forecast_full=143 days']],
    [['scripts/disk-forecast.py', 'py', `#!/usr/bin/env python3
import sys, time, shutil

path = sys.argv[1] if len(sys.argv) > 1 else "/"
days = int(sys.argv[2]) if len(sys.argv) > 2 else 7

total, used, free = shutil.disk_usage(path)
usage = used / total * 100

samples = []
for day in range(days):
    stamp = time.strftime("%Y-%m-%d", time.localtime(time.time() - day*86400))
    try:
        with open("/var/log/disk-samples.log") as fh:
            for line in fh:
                parts = line.split()
                if len(parts) == 3 and parts[0] == stamp and parts[1] == path:
                    samples.append(float(parts[2]))
    except FileNotFoundError:
        pass

growth = 0.0
if len(samples) >= 2:
    growth = (samples[-1] - samples[0]) / (len(samples) - 1)

forecast = None
if growth > 0:
    forecast = round((100 - usage) / growth, 1)

print("usage=%.1f%% growth=%.2f%%/day" % (usage, growth))
print("forecast_full=%s days" % (forecast if forecast else "n/a"))
if forecast and forecast < 14:
    sys.exit(1)
`]]],

  ['ops-mon-api-latency-alert', '接口延迟监控', ['接口延迟告警', 'p95 监控', '响应时间阈值', '慢接口统计', '延迟分位'],
    ['怎么给接口延迟设告警', 'p95 怎么算', '哪个接口最慢', '延迟突然升高怎么查', '慢接口优化顺序'],
    ['延迟要看分位数，平均值会掩盖长尾。', '按路由维度聚合，避免不同接口混在一起。', '阈值应基于历史基线而不是拍脑袋。'],
    '在日志或 trace 里按 uri 聚合 rt，计算 P50/P95/P99。告警用 histogram_quantile 对 P95 连续 5 分钟超阈值才触发，并对核心接口单独设更严阈值。每周回顾慢接口 Top 榜，优先优化调用量大且长尾明显的。',
    [[['不同接口混在一个指标里会看不出问题。', '按 route 标签拆分。'], '总 P95 会被高频快接口拉低。给每个路由打标签分别计算，慢接口才会浮出水面。'],
     [['P95 阈值定太低会天天报警。', '基于历史 P95 的 1.5 倍设置。'], '先看两周基线，把阈值设在历史 P99 附近，再逐步收紧，比一开始拍一个数字稳。']],
    1,
    [['Bash', 'curl -s prom:9090/api/v1/query?query=\'histogram_quantile(0.95,sum(rate(http_request_duration_seconds_bucket[5m]))by(uri,le))\'', '{"status":"success","data":{"result":[{"metric":{"uri":"/api/order"},"value":[1736000000,"0.83"]}]}}'], ['Write', 'promrules/latency.yml', '写入 18 行'], ['Bash', 'promtool check rules promrules/latency.yml', 'Checking promrules/latency.yml  SUCCESS']],
    [['promrules/latency.yml', 'yaml', `groups:
  - name: http-latency
    interval: 30s
    rules:
      - record: job_uri:p95_latency
        expr: |
          histogram_quantile(0.95,
            sum by (job, uri, le) (
              rate(http_request_duration_seconds_bucket[5m])
            )
          )
      - alert: HighLatencyP95
        expr: job_uri:p95_latency > 1
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: "{{ $labels.uri }} p95 {{ $labels.value }}"
      - alert: VeryHighLatencyP95
        expr: job_uri:p95_latency > 3
        for: 10m
        labels:
          severity: critical
`]]],

  ['ops-mon-error-rate-alert', '错误率告警', ['错误率告警', '5xx 比率', '失败率阈值', '异常激增', '错误预算'],
    ['错误率超过多少该报警', '怎么区分 4xx 和 5xx', '错误率突然升高', '错误预算怎么定', '告警被正常波动触发'],
    ['5xx 是服务端问题，4xx 多为客户端行为，要分开看。', '错误率要结合流量，低流量时比例会失真。', '用绝对数量下限过滤低流量误报。'],
    '用 5xx 数量除以总请求数得到错误率，分母为 0 或过低时不告警。建议 warning 设 1%、critical 设 5%，并附加最小请求量条件（如 5 分钟内至少 100 次请求）。4xx 单独看趋势，突增往往意味着扫描或前端坏链。',
    [[['低峰期一两条 500 就能让错误率爆表。', '加最小样本量条件。'], '分母太小时比例没有统计意义。用 rate(...[5m]) > 10 之类的前置条件过滤。'],
     [['只报当前值无法发现缓慢恶化。', '加与昨日同期对比。'], '再配一条与一小时前或昨日同期相比增长超过 50% 的告警，能更早发现劣化。']],
    1,
    [['Write', 'promrules/errors.yml', '写入 20 行'], ['Bash', 'promtool check rules promrules/errors.yml', 'SUCCESS'], ['Bash', 'curl -s "localhost:9090/api/v1/query?query=sum(rate(http_requests_total{status=~\"5..\"}[5m]))/sum(rate(http_requests_total[5m]))"', '{"value":[1736000000,"0.034"]}']],
    [['promrules/errors.yml', 'yaml', `groups:
  - name: http-errors
    interval: 30s
    rules:
      - record: job:http_error_rate:5m
        expr: |
          sum by (job) (rate(http_requests_total{status=~"5.."}[5m]))
          /
          sum by (job) (rate(http_requests_total[5m]))
      - alert: ErrorRateHigh
        expr: job:http_error_rate:5m > 0.01
          and sum(rate(http_requests_total[5m])) > 10
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: "5xx rate {{ $labels.value }}"
      - alert: ErrorRateCritical
        expr: job:http_error_rate:5m > 0.05
          and sum(rate(http_requests_total[5m])) > 10
        for: 10m
        labels:
          severity: critical
`]]],

  ['ops-mon-webhook-notify', '告警通知通道', ['告警 webhook', '钉钉机器人', '飞书通知', '告警通道', '通知模板'],
    ['告警怎么发到群里', '钉钉机器人 webhook', '通知内容怎么格式化', '告警恢复也要通知吗', '多个渠道同时发'],
    ['通知要自带关键信息，别让人再去找上下文。', '告警与恢复成对出现，避免悬着的告警。', '机器人密钥不要写在仓库里。'],
    '在 Alertmanager 配 webhook_configs，用模板把告警名、实例、触发时间、当前值、Dashboard 链接拼进消息体，发到钉钉或飞书机器人。恢复时发送恢复通知并附带持续时长。webhook 地址与 token 放配置中心或 sealed secret，日志中脱敏。',
    [[['通知里只有告警名等于没发。', '带上链接与现场快照。'], '消息里给出 Grafana 面板链接、traceId 示例与最近日志摘要，处理人打开就能开工。'],
     [['机器人限流会丢通知。', '关键告警走电话或多通道。'], 'webhook 失败要有重试，critical 级同时打电话或短信，避免因为限流漏掉。']],
    1,
    [['Read', 'alertmanager.yml', '读取 12 行'], ['Write', 'alertmanager.yml', '写入 26 行'], ['Bash', 'amtool config routes show | head -8', 'receiver=team-web']],
    [['alert-templates/alert.tmpl', 'tmpl', `{{ define "dingtalk.message" }}
{{- range .Alerts -}}
**{{ .Labels.alertname }}** {{ .Status }}

实例: {{ .Labels.instance }}
级别: {{ .Labels.severity }}
触发: {{ .Annotations.summary }}
当前值: {{ .Annotations.value }}
时间: {{ .StartsAt.Format "2006-01-02 15:04:05" }}
面板: {{ .GeneratorURL }}
{{ if eq .Status "resolved" }}持续时间: {{ .EndsAt.Sub .StartsAt }}{{ end }}
{{ end -}}
{{ end }}
`]]],

  ['ops-mon-blackbox-probe', '黑盒探测', ['黑盒探测', 'blackbox exporter', '外部拨测', '模拟用户访问', '协议探测'],
    ['怎么模拟外部用户访问', 'blackbox exporter 配置', '除了 http 还能探测什么', '探测频率怎么设', 'TLS 握手耗时怎么看'],
    ['黑盒探测站在用户视角验证可用性。', '支持 HTTP、TCP、ICMP、DNS 等多协议。', 'probe_duration_seconds 是排查握手与首字节的关键。'],
    '部署 blackbox exporter，Prometheus 用 probe_success 判定可用性，用 probe_duration_seconds 分阶段观察 DNS、TCP、TLS、首字节耗时。HTTP 模块可设 Bearer Token 与自定义 Header 模拟真实调用。注意 exporter 自身不算拨测点，要多区域部署。',
    [[['单一区域探测会误判。', '多点探测取交集。'], '每个区域独立探测，任意两点失败才告警。单点网络问题不应升级为全站故障。'],
     [['只测首页不足以代表业务。', '增加核心接口探测。'], '首页能开但登录失败同样致命。把下单、登录、支付等关键路径纳入探测列表。']],
    1,
    [['Write', 'blackbox.yml', '写入 24 行'], ['Write', 'prometheus.yml', '追加 scrape 配置'], ['Bash', 'curl -s localhost:9115/probe?target=example.com&module=http_2xx | tail -5', 'probe_http_duration_seconds{phase="total"} 0.082']],
    [['blackbox.yml', 'yaml', `modules:
  http_2xx:
    prober: http
    timeout: 8s
    http:
      method: GET
      valid_status_codes: [200]
      preferred_ip_protocol: ip4
      follow_redirects: true
  http_api:
    prober: http
    timeout: 10s
    http:
      method: POST
      headers:
        Content-Type: application/json
        Authorization: Bearer \${BLACKBOX_TOKEN}
      body: '{"ping":true}'
      valid_status_codes: [200, 201]
  tcp_connect:
    prober: tcp
    timeout: 5s
  icmp:
    prober: icmp
    timeout: 5s
    icmp:
      preferred_ip_protocol: ip4
  dns_check:
    prober: dns
    timeout: 5s
    dns:
      query_name: example.com
      query_type: A
`]]],

  ['ops-mon-slow-query-alert', '慢查询监控', ['慢查询监控', '慢 sql 告警', '数据库慢日志', 'long_query_time', '慢语句分析'],
    ['怎么发现慢 sql', 'mysql 慢查询日志在哪开', 'sql 慢但测试环境不慢', '怎么分析慢语句', '索引缺失怎么看'],
    ['慢查询日志是最直接的线索，但要控制开销。', '生产开启 long_query_time 建议 0.5~1s 起步。', 'EXPLAIN 看执行计划，重点看 type 与 rows。'],
    'MySQL 开 slow_query_log 并设 long_query_time=1，用 mysqldumpslow 或 pt-query-digest 汇总 Top 语句。PostgreSQL 用 log_min_duration_statement。分析时 EXPLAIN ANALYZE 看是否走索引、是否全表扫描、rows 估算是否准确，再决定是否加索引或改写。',
    [[['慢查询日志本身会拖慢数据库。', '只在排查窗口开启或采样。'], '记录所有慢语句会增加写放大。可以把阈值设高一点，或用 performance_schema 采样观察。'],
     [['测试环境复现不了慢查询。', '多半是数据量或参数差异。'], '生产数据分布不同会让索引选择变化。分析时用真实数据样本，注意参数化后的取值范围。']],
    1.1,
    [['Bash', 'mysql -N -e "SHOW VARIABLES LIKE \'slow_query_log%\'"', 'slow_query_log OFF\nslow_query_log_file /var/lib/mysql/slow.log'], ['Write', 'mysql-slow.cnf', '写入 10 行'], ['Bash', 'pt-query-digest /var/lib/mysql/slow.log | head -20', 'Rank Query ID   Calls  Total  1  0x9f3a  8123  412.3s']],
    [['mysql-slow.cnf', 'ini', `[mysqld]
slow_query_log = ON
slow_query_log_file = /var/log/mysql/slow.log
long_query_time = 1
log_queries_not_using_indexes = ON
min_examined_row_limit = 1000
log_output = FILE
performance_schema = ON
`]]],

  ['ops-mon-jvm-heap-metrics', 'JVM 堆与 GC 监控', ['jvm 堆监控', 'gc 告警', '堆内存曲线', 'full gc 频繁', 'java 内存监控'],
    ['java 服务内存一直涨', 'full gc 频繁怎么办', '怎么判断内存泄漏', '堆外内存要监控吗', 'oom 前有什么征兆'],
    ['先看 GC 后的老年代占用，而不是启动时的初始值。', 'GC 频率与停顿时间是两个维度，都要看。', '堆外与元空间溢出不会体现在 heap 上。'],
    '暴露 JMX 或用 micrometer 把 jvm_memory_used_bytes、jvm_gc_pause 接入 Prometheus。关注 GC 后 old gen 是否持续上升（疑似泄漏）、Full GC 次数与停顿。同时监控直接内存与线程数。OOM 前常见 GC 越来越频繁、每次回收效果越来越差。',
    [[['堆使用率触发阈值报警很不可靠。', '要看 GC 后存活量。'], '刚 GC 完的高水位不代表泄漏。应以 full GC 后的老年代占用趋势判断是否持续增长。'],
     [['堆设置过大反而拉长停顿。', '按存活对象大小设定。'], '堆越大 Full GC 越久。先确定稳态存活量，再给 2~3 倍，避免无意义的大堆。']],
    1,
    [['Write', 'promrules/jvm.yml', '写入 20 行'], ['Bash', 'curl -s localhost:8080/actuator/prometheus | grep -E "jvm_memory_used|jvm_gc_pause" | head -4', 'jvm_memory_used_bytes{area="heap",id="G1 Old Gen"} 2.1e9'], ['Bash', 'promtool check rules promrules/jvm.yml', 'SUCCESS']],
    [['promrules/jvm.yml', 'yaml', `groups:
  - name: jvm
    interval: 30s
    rules:
      - record: app:jvm_oldgen_after_gc
        expr: |
          jvm_memory_used_bytes{area="heap",id=~"G1 Old Gen|PS Old Gen"}
      - alert: JvmOldGenHigh
        expr: app:jvm_oldgen_after_gc / jvm_memory_max_bytes{area="heap"} > 0.8
        for: 15m
        labels:
          severity: warning
        annotations:
          summary: "old gen high on {{ $labels.instance }}"
      - alert: JvmGcPauseHigh
        expr: |
          rate(jvm_gc_pause_seconds_sum[5m])
          / rate(jvm_gc_pause_seconds_count[5m]) > 0.5
        for: 10m
        labels:
          severity: critical
`]]],

  ['ops-mon-pod-restart-watch', '容器重启告警', ['pod 重启告警', '容器反复重启', 'crashloopbackoff', '重启次数监控', 'k8s 健康'],
    ['容器老是重启怎么发现', 'crashloopbackoff 怎么处理', '重启次数多少算异常', '容器正常重启也要告警吗', 'k8s 存活探针怎么配'],
    ['重启告警要看原因，不能只看次数。', 'CrashLoopBackOff 说明启动即退出，先查日志与退出码。', '滚动发布期间的重启是预期行为，要抑制。'],
    '用 kube_pod_container_status_restarts_total 增长率告警，配合 kube_pod_container_status_waiting_reason 识别 CrashLoopBackOff。发布窗口用静默屏蔽，日常重启率超阈值再通知。同时检查探针配置，启动过慢会被误杀导致反复重启。',
    [[['发布期间重启告警全是噪音。', '在变更窗口静默。'], '把发布时间段写进 Alertmanager 静默，或让 CD 系统在发布前自动创建静默，避免狼来了。'],
     [['探针过严会让健康实例被重启。', '给足 initialDelaySeconds。'], '启动慢的应用如果就绪探针过早开始，会被反复判定失败。按实测启动时间设置初始延迟与失败阈值。']],
    1,
    [['Bash', 'kubectl get pods -A | grep -E "CrashLoop|Error"', 'prod api-5d8f7c-abc  0/1  CrashLoopBackOff  7  4m'], ['Write', 'promrules/pods.yml', '写入 18 行'], ['Bash', 'kubectl logs api-5d8f7c-abc --previous | tail -5', 'Error: connect ECONNREFUSED 127.0.0.1:6379']],
    [['promrules/pods.yml', 'yaml', `groups:
  - name: pod-health
    interval: 30s
    rules:
      - alert: PodRestartingOften
        expr: |
          increase(kube_pod_container_status_restarts_total[30m]) > 3
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: "{{ $labels.pod }} restarted often"
      - alert: PodCrashLooping
        expr: |
          kube_pod_container_status_waiting_reason{reason="CrashLoopBackOff"} == 1
        for: 5m
        labels:
          severity: critical
        annotations:
          summary: "{{ $labels.pod }} crash looping"
      - alert: PodNotReady
        expr: |
          kube_pod_status_ready{condition="true"} == 0
        for: 10m
        labels:
          severity: critical
`]]],

  ['ops-mon-cpu-steal', 'CPU Steal 排查', ['cpu steal', '虚拟化性能', '宿主机争抢', 'steal 高', '云主机卡顿'],
    ['云主机 cpu 很卡但用量不高', 'steal 时间是什么', '怎么判断被邻居抢占', 'steal 高的处理', '换机型能解决吗'],
    ['steal 表示你等着拿 CPU，但 hypervisor 给了别人。', '它高时自身 CPU 使用率可能很低。', '长期高 steal 说明宿主机超卖，需要换实例或联系云商。'],
    '用 top 或 node_cpu_seconds_total 的 steal 模式看占比。持续超过 5%~10% 就值得警惕，配合 iowait 与 load 一起判断。突发高 steal 可能是邻居批量任务，持续数小时则应向云厂商反馈或用独占型实例。应用侧可以通过降低延迟敏感度缓解。',
    [[['steal 与 iowait 都表现为 CPU 忙但没干活。', '前者等 hypervisor，后者等磁盘。'], 'top 里 %st 是 steal，%wa 是 iowait。两者同时高通常说明宿主机整体过载。'],
     [['突发高 steal 常常自行恢复。', '先观察再升级。'], '短时尖峰可能是邻居任务结束。连续几小时高位才需要提工单或迁移实例。']],
    1,
    [['Bash', 'top -bn1 | head -5', '%Cpu(s):  8.2 us,  3.1 sy,  0.0 ni, 71.4 id,  2.2 wa,  0.0 hi,  0.0 si, 15.1 st'], ['Bash', 'mpstat 1 3 | tail -2', 'Average:  CPU  %idle  %iowait  %steal\nAverage:  all  71.2    1.8     15.1'], ['Write', 'scripts/steal-report.sh', '写入 14 行'], ['Bash', 'bash scripts/steal-report.sh', 'steal_avg=14.8% duration=2h']],
    [['scripts/steal-report.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

SECS="\${1:-10}"
read -r _ _ _ _ idle iowait _ _ steal _ <<< "$(mpstat 1 "$SECS" | tail -1)"

echo "idle=\${idle}% iowait=\${iowait}% steal=\${steal}%"

if awk -v s="$steal" 'BEGIN{exit !(s>10)}'; then
  echo "steal too high, consider migrating instance"
  exit 1
fi
`]]],

  ['ops-mon-network-quality', '网络质量监控', ['丢包监控', '网络质量', 'ping 探测', '带宽利用', '网络抖动'],
    ['怎么监控服务器丢包', '网络抖动怎么量化', '带宽跑满会怎样', '跨区域延迟监控', '网络异常告警阈值'],
    ['丢包率比延迟更能反映体验。', '用 smokeping 或自研拨测同时看延迟与丢包。', '带宽利用率要区分入向与出向。'],
    '在不同区域部署轻量探针互 ping 目标，记录 RTT 与丢包率，超过丢包 1% 或 RTT 突增 50% 告警。带宽侧用 node_network_receive_bytes_total 结合网卡速率算利用率，超过 80% 预警。注意区分应用层超时与网络层问题。',
    [[['单次 ping 说明不了抖动。', '用连续采样看分布。'], '抖动是一段时间内的方差。记录每分钟多次探测的 min/avg/max，比单个 RTT 有价值得多。'],
     [['带宽跑满常被误认为应用慢。', '先看网卡利用率。'], '出向打满会导致 ACK 延迟进而拖慢请求。排查慢请求时把网卡利用率作为常规检查项。']],
    1,
    [['Write', 'smokeping/targets', '写入 14 行'], ['Bash', 'fping -c 10 -q example.com 2>&1 | tail -2', 'example.com : xmt/rcv/%loss = 10/9/10%, min/avg/max = 12.1/13.4/15.2'], ['Write', 'promrules/net.yml', '写入 16 行'], ['Bash', 'promtool check rules promrules/net.yml', 'SUCCESS']],
    [['smokeping/targets', 'txt', `+ datacenter
menu = Datacenters
title = Network Quality

++ beijing
menu = Beijing IDC
title = Beijing
host = bj.example.com

++ shanghai
menu = Shanghai IDC
title = Shanghai
host = sh.example.com

++ public
menu = Public DNS
title = 8.8.8.8
host = 8.8.8.8
`]]],

  ['ops-mon-certbot-renew-watch', '证书续期监控', ['certbot 续期监控', '自动续期失败', '续期任务告警', 'letsencrypt 限额', '续期窗口'],
    ['怎么知道自动续期有没有成功', 'certbot 续期失败原因', 'letsencrypt 请求限额', '续期脚本要跑几次', '续期后要重启服务吗'],
    ['续期任务是典型静默失败点，必须监控。', 'certbot 只在证书剩余不足 30 天时续期。', '续期成功后要让服务重新加载证书。'],
    '给续期脚本加退出码与结果输出：成功记录新到期时间，失败写明原因并发告警。用 systemd timer 或 cron 每天跑两次，避开整点。监控续期结果与证书剩余天数双指标，任一异常都通知。注意 Lets Encrypt 注册账户与配额限制。',
    [[['只在到期前 30 天续期会压缩容错空间。', '提高续期频率并监控。'], 'certbot 的默认窗口在偶发失败时只有几次重试机会。提高运行频率，并在失败时立刻告警。'],
     [['续期成功但服务仍用旧证书。', '续期后必须 reload。'], '多数服务不会自动感知证书文件变化。续期脚本末尾执行 reload，并在之后验证证书指纹。']],
    1,
    [['Write', '/etc/systemd/system/certbot-renew.service', '写入 14 行'], ['Bash', 'systemctl list-timers certbot-renew.timer', 'Sat 2026-01-03 01:17  12h  left'], ['Write', 'scripts/renew-and-check.sh', '写入 22 行'], ['Bash', 'bash scripts/renew-and-check.sh', 'renew ok, new expiry Feb 28, reloaded nginx']],
    [['scripts/renew-and-check.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

LOG=/var/log/certbot-renew.log
echo "[$(date -Is)] start"

if ! certbot renew --quiet --deploy-hook "systemctl reload nginx"; then
  echo "[$(date -Is)] renew failed"
  exit 1
fi

expiry=$(openssl x509 -enddate -noout \\
  -in /etc/letsencrypt/live/example.com/fullchain.pem | cut -d= -f2)
days=$(( ($(date -d "$expiry" +%s) - $(date +%s)) / 86400 ))

echo "[$(date -Is)] ok, expires in $days days"
if [ "$days" -lt 45 ]; then
  echo "unexpected short validity"
  exit 1
fi
`]]],

  ['ops-mon-custom-business-metric', '自定义业务指标', ['自定义业务指标', '业务埋点上报', 'prometheus 推数', '指标命名规范', 'grafana 告警规则'],
    ['怎么把业务指标接进监控', '订单量下降怎么告警', 'prometheus pushgateway 用法', '指标命名怎么规范', 'counter 和 gauge 区别'],
    ['技术指标健康不代表业务正常，要有业务指标。', '指标命名遵循 name_subsystem_unit 约定。', '推数模式适合短生命周期任务。'],
    '在关键业务节点埋点：下单成功/失败、支付回调、库存扣减等，用 Counter 累计、Gauge 表示瞬时值。短任务通过 Pushgateway 推送，长驻服务暴露 /metrics 被抓取。给核心转化指标配同比告警，比如订单量较昨日同期下跌 50% 就触发。',
    [[['只用 counter 难以表达瞬时状态。', '队列长度、在线数用 gauge。'], 'counter 只增不减，适合总量；gauge 可增可减，适合当前值。两者混淆会让告警表达式写错。'],
     [['指标基数爆炸会让 Prometheus 变慢。', '避免把用户 ID 当标签。'], '高基标签（订单号、用户 ID）会产生海量时间序列。标签只放维度有限的枚举值。']],
    1,
    [['Write', 'src/metrics.ts', '写入 22 行'], ['Bash', 'curl -s localhost:3000/metrics | grep shop_order', 'shop_order_created_total{result="success"} 8123'], ['Write', 'promrules/business.yml', '写入 16 行'], ['Bash', 'promtool check rules promrules/business.yml', 'SUCCESS']],
    [['src/metrics.ts', 'ts', `import client from 'prom-client';

client.collectDefaultMetrics({ prefix: 'shop_' });

export const orderCreated = new client.Counter({
  name: 'shop_order_created_total',
  help: 'orders created',
  labelNames: ['result', 'channel'],
});

export const orderAmount = new client.Histogram({
  name: 'shop_order_amount_yuan',
  help: 'order amount distribution',
  buckets: [10, 50, 100, 300, 1000],
});

export const queueDepth = new client.Gauge({
  name: 'shop_queue_depth',
  help: 'pending jobs',
  labelNames: ['queue'],
});

export function register(): client.Registry {
  const registry = new client.Registry();
  registry.registerMetric(orderCreated);
  registry.registerMetric(orderAmount);
  registry.registerMetric(queueDepth);
  return registry;
}
`]]],

  ['ops-mon-trace-jaeger', '链路追踪接入', ['链路追踪 jaeger', '调用链分析', 'span 采样', 'trace 采样率', '分布式追踪'],
    ['微服务怎么串起一次请求', 'jaeger 怎么部署', '采样率设多少合适', 'trace 数据太大怎么办', '异步调用怎么传递上下文'],
    ['链路追踪的价值在跨服务定位慢点与错误点。', '全量采样成本高，按尾采样更科学。', '上下文在消息队列与线程池里最容易断。'],
    '在框架层接入 OpenTelemetry，把 traceId 放进日志与响应头，异步与 MQ 显式传递 context。Jaeger 用 Collector 接收，存储可选 ES 或 ClickHouse。线上建议 1%~5% 头部采样，错误请求强制全采。结合日志平台的 traceId 联动，排障效率最高。',
    [[['全量 trace 会让存储爆炸。', '用概率采样加错误必采。'], '100% 采样在中等规模系统也扛不住。改成百分比采样，并对错误与高延迟请求强制采样。'],
     [['跨线程 trace 断裂非常常见。', '包装线程池或使用 TTL。'], '自建线程池、@Async、CompletableFuture 都会丢上下文。统一封装 TaskDecorator 或在 MQ header 里透传。']],
    1.1,
    [['Write', 'docker-compose.jaeger.yml', '写入 20 行'], ['Bash', 'curl -s localhost:16686/api/services | jq -r \'.data[]\'', 'shop-api\nshop-order'], ['Write', 'src/tracing.js', '写入 22 行'], ['Bash', 'curl -si localhost:3000/api/order | grep x-trace-id', 'x-trace-id: 9f3a1c2e4b7d']],
    [['docker-compose.jaeger.yml', 'yaml', `services:
  jaeger-collector:
    image: jaegertracing/jaeger-collector:1.57
    command: ["--es-server-urls=http://es:9200"]
    ports:
      - "14269:14269"
    depends_on:
      - es
  jaeger-query:
    image: jaegertracing/jaeger-query:1.57
    command: ["--es-server-urls=http://es:9200"]
    ports:
      - "16686:16686"
    depends_on:
      - es
  es:
    image: elasticsearch:8.13.0
    environment:
      - discovery.type=single-node
      - xpack.security.enabled=false
    volumes:
      - es_data:/usr/share/elasticsearch/data
volumes:
  es_data:
`]]],
  // ---------------- 域名与 HTTPS ----------------
  ['ops-https-certbot-issue', 'Certbot 签发证书', ['certbot 签发证书', 'letsencrypt 申请证书', 'certbot nginx 插件', 'acme http 验证', '自动签证书'],
    ['certbot 怎么给域名签证书', 'letsencrypt 免费证书怎么弄', 'nginx 插件自动配证书', '证书续期服务器上怎么跑', '多个域名一起签'],
    ['用 certbot 的 nginx 插件可以让签发与配置一步完成。', 'ACME HTTP 验证需要 80 端口对外可达。', '签发前先确认 DNS 已解析到本机，否则会失败。'],
    '先装 certbot 与 python3-certbot-nginx，然后执行 certbot --nginx -d example.com -d www.example.com。它会申请证书、写入配置并 reload nginx。用 --dry-run 先验证续期流程，再挂 timer。注意 www 与非 www 要分别包含或做跳转。',
    [[['先开 DNS 解析再签证书，否则 ACME 校验一定失败。'], '证书签发依赖对域名控制权的校验。如果 A 记录还没生效就运行 certbot，会得到验证失败并可能触发速率限制。'],
     [['把 --nginx 和手动改配置混用容易互相覆盖。', '让 certbot 管理它生成的段落。'], 'certbot 会在自己生成的 server 块里维护证书路径，手动改动可能被下次续期重写。']],
    1.1,
    [['Bash', 'sudo certbot --nginx -d example.com -d www.example.com', 'Successfully deployed Certificate\nCongratulations! You have successfully enabled https'], ['Bash', 'sudo certbot renew --dry-run', 'The dry run was successful'], ['Write', '/etc/letsencrypt/renewal-hooks/reload.sh', '写入 8 行'], ['Bash', 'sudo systemctl list-timers certbot.timer', 'certbot.timer  Sat 2026-01-03 01:17  12h']],
    [['certbot-commands.txt', 'txt', `# 安装
sudo apt install -y certbot python3-certbot-nginx

# 签发（会自动改 nginx 并重载）
sudo certbot --nginx -d example.com -d www.example.com

# 只取证书不改配置
sudo certbot certonly --nginx -d example.com

# 验证续期
sudo certbot renew --dry-run

# 到期时间
sudo certbot certificates

# 撤销
sudo certbot revoke --cert-name example.com
`]]],

  ['ops-https-acme-sh-deploy', 'acme.sh 客户端部署', ['acme.sh 配置', 'acme 客户端', 'dns api 签发', '证书安装部署', '泛域名签发'],
    ['acme.sh 怎么用', '用 dns api 自动签泛域名', '通配符证书怎么签', 'acme.sh 默认 CA 换成谁', '证书安装到指定位置'],
    ['acme.sh 的优势是脚本化与 DNS API 支持好。', '泛域名必须走 DNS 验证，HTTP 验证做不到。', '升级与续期由 cron 自动完成。'],
    'curl 安装 acme.sh 并设置默认 CA（Let\'s Encrypt 或 ZeroSSL），用 --issue -d example.com -d *.example.com --dns dns_ali 签泛域名。配置 --install-cert 把证书复制到 nginx 目录并 reload。DNS API 凭据放环境变量，权限收紧到 600。',
    [[['泛域名只能靠 DNS 验证。', '用 dns api 才能自动化。'], 'HTTP 验证无法证明你对所有子域的控制权。acme.sh 内置几十种 DNS 服务商插件。'],
     [['升级 acme.sh 前先看变更日志。', '偶尔会改默认参数。'], '脚本型工具升级可能改变默认 CA 或路径。固定版本或升级后跑一次 --test。']],
    1.1,
    [['Bash', 'curl -fsSL https://get.acme.sh | sh -s email=a@b.com', 'Installed to /home/user/.acme.sh/acme.sh'], ['Bash', 'acme.sh --issue -d example.com -d *.example.com --dns dns_cf', 'Cert success.\nYour cert is in /home/user/.acme.sh/example.com/example.com.cer'], ['Write', 'scripts/install-cert.sh', '写入 16 行'], ['Bash', 'acme.sh --list', 'Main_Domain  KeyLength  SAN_Domains  Status\nexample.com  ec-256  *.example.com  Valid']],
    [['scripts/install-cert.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail

DOMAIN=example.com
DEST=/etc/nginx/ssl

acme.sh --install-cert -d "$DOMAIN" \\
  --fullchain-file "$DEST/$DOMAIN.fullchain.pem" \\
  --key-file "$DEST/$DOMAIN.key" \\
  --reloadcmd "systemctl reload nginx"

chmod 600 "$DEST/$DOMAIN.key"
ls -l "$DEST/$DOMAIN.fullchain.pem" "$DEST/$DOMAIN.key"
`]]],

  ['ops-https-force-redirect', '强制 HTTPS 跳转', ['强制 https 跳转', 'http 跳 https', '永久重定向到 https', 'hsts 预加载', '跳转循环'],
    ['怎么把所有 http 访问跳到 https', '80 端口返回 301', 'hsts preload 是什么', '跳转死循环怎么办', '保留某些路径走 http'],
    ['用独立的 80 端口 server 块做 301 跳转最干净。', '跳转要有正则兜底，避免大小写与尾斜杠漏掉。', 'HSTS 一旦设置就要长期承诺，谨慎 preload。'],
    '建一个只监听 80 的 server：return 301 https://$host$request_uri。https 的 server 上加 Strict-Transport-Security。注意 $host 比硬编码域名更通用。排查循环时检查是否有上层代理再做一次跳转，以及 X-Forwarded-Proto 是否被正确识别。',
    [[['$host 与 $scheme 的组合在多层代理下不可靠。', '相信代理传来的 X-Forwarded-Proto。'], '如果 LB 已经终止 TLS，源站看到的是 http。此时应读 X-Forwarded-Proto 判断真实协议。'],
     [['HSTS 设了就很难回退。', '先小 max-age 观察再放大。'], '先用 max-age=300 验证没有资源遗漏，再逐步提到一年。preload 提交后移除很麻烦。']],
    1.1,
    [['Read', 'conf.d/ssl.conf', '读取 14 行'], ['Write', 'conf.d/ssl.conf', '写入 22 行'], ['Bash', 'curl -I http://example.com/a', 'HTTP/1.1 301 Moved Permanently\nLocation: https://example.com/a'], ['Bash', 'nginx -t', 'syntax is ok\ntest is successful']],
    [['conf.d/ssl.conf', 'nginx', `server {
    listen 80;
    listen [::]:80;
    server_name example.com www.example.com;

    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    location / {
        return 301 https://$host$request_uri;
    }
}

server {
    listen 443 ssl http2;
    server_name example.com;

    ssl_certificate     /etc/nginx/ssl/example.com.fullchain.pem;
    ssl_certificate_key /etc/nginx/ssl/example.com.key;
    ssl_protocols       TLSv1.2 TLSv1.3;

    add_header Strict-Transport-Security
        "max-age=15552000; includeSubDomains" always;

    location / {
        proxy_pass http://127.0.0.1:3000;
    }
}
`]]],

  ['ops-https-hsts-policy', 'HSTS 策略配置', ['hsts 策略', 'strict-transport-security', '预加载列表', '安全传输头', 'hsts 风险'],
    ['hsts 的 max-age 设多少', 'includeSubdomains 要不要加', 'preload 名单怎么提交', 'hsts 会导致什么问题', '怎么临时关掉 hsts'],
    ['HSTS 让浏览器强制 HTTPS，但配错会锁死自己。', '先短时长灰度，再逐步延长。', 'includeSubDomains 要求所有子域都支持 HTTPS。'],
    '分阶段发布 HSTS：先 max-age=300 观察一周，无问题再提升到 15552000 并加 includeSubDomains。确认全部子域可 HTTPS 后再考虑 preload。关闭时不要直接把头删掉，而是把 max-age 设为 0，浏览器仍会按旧策略访问一段时间。',
    [[['HSTS 报错无法通过清缓存恢复。', '用户浏览器记住了策略。'], '一旦浏览器记住 HSTS，证书错误就是硬拦截。所以上线前必须确保证书链完整且自动续期可靠。'],
     [['includeSubDomains 会波及所有子域。', '先盘点子域。'], '测试环境、内网域名、第三方回调地址都要排查，否则会被强制跳转到不存在的 HTTPS 服务。']],
    1.1,
    [['Bash', 'curl -sI https://example.com | grep -i strict-transport', 'strict-transport-security: max-age=300'], ['Write', 'conf.d/hsts.conf', '写入 10 行'], ['Bash', 'curl -sI https://example.com | grep -i strict-transport', 'strict-transport-security: max-age=15552000; includeSubDomains'], ['Bash', 'nginx -t && systemctl reload nginx', 'test is successful']],
    [['conf.d/hsts.conf', 'nginx', `# 灰度阶段：短时间观察
add_header Strict-Transport-Security "max-age=300" always;

# 稳定后提升（注释上一行再启用）
# add_header Strict-Transport-Security "max-age=15552000; includeSubDomains" always;

# 需要回滚时：
# add_header Strict-Transport-Security "max-age=0" always;
`]]],

  ['ops-https-tls-tuning', 'TLS 版本与套件调优', ['tls 版本设置', 'tls1.2 tls1.3', '加密套件', 'ssl 扫描评级', 'https 安全性检测'],
    ['ssl labs 评分怎么提高', '哪些 tls 版本该禁用', '加密套件怎么选', '老客户端兼容怎么权衡', '证书链不全有什么影响'],
    ['只开 TLS 1.2 与 1.3，其余全部禁用。', '证书链缺失会导致部分客户端报错。', '先扫描再调参，用 Mozilla 生成器做基线。'],
    'ssl_protocols 限定 TLSv1.2 TLSv1.3，ssl_ciphers 采用现代套件并开启 ssl_prefer_server_ciphers。用 testssl.sh 或 SSL Labs 扫描，重点看证书链、OCSP Stapling 与协议降级。兼容性需求可用 Mozilla Intermediate 配置作为折中，别用 Old 配置。',
    [[['只优化 cipher 不看协议没意义。', '协议版本优先。'], 'SSL Labs 的扣分项大多来自弱协议与缺少前向保密。先把 TLS 1.0/1.1 关掉，收益最大。'],
     [['开启 OCSP Stapling 能明显减少握手延迟。', '同时缓解隐私问题。'], 'stapling 让服务端附带 OCSP 响应，客户端不必再去 CA 查询。记得提供 resolver 并验证响应新鲜。']],
    1,
    [['Bash', 'openssl s_client -connect example.com:443 -servername example.com </dev/null 2>/dev/null | openssl x509 -noout -subject -issuer', 'subject=CN=example.com\nissuer=C=US, O=Let\'s Encrypt'], ['Write', 'conf.d/tls.conf', '写入 14 行'], ['Bash', 'testssl.sh --quiet example.com | grep -E "Rating|Chain"', 'Rating (A+)  Chain ok']],
    [['conf.d/tls.conf', 'nginx', `ssl_protocols TLSv1.2 TLSv1.3;
ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305;
ssl_prefer_server_ciphers on;
ssl_session_cache shared:SSL:10m;
ssl_session_timeout 1d;
ssl_session_tickets off;
ssl_stapling on;
ssl_stapling_verify on;
resolver 1.1.1.1 8.8.8.8 valid=300s;
resolver_timeout 5s;
`]]],

  ['ops-https-wildcard-cert', '泛域名证书', ['泛域名证书', 'wildcard cert', '一级子域证书', '多级子域匹配', '证书覆盖范围'],
    ['泛域名证书怎么签', '*.example.com 能覆盖几级', '通配符证书能用在哪', '多个泛域名怎么合并', '证书不包含某个域名'],
    ['泛域名证书只匹配一层子域，a.b.example.com 不算。', 'DNS 验证是唯一可行的签发方式。', '通配符与精确域名可以并存于同一张证书。'],
    '申请 *.example.com 走 DNS 验证，签发后可用于任意一级子域。注意它不覆盖裸域 example.com，通常需要同时申请 example.com 与 *.example.com 或用 SAN 合并。多级子域如 dev.a.example.com 需要单独签 *.a.example.com。浏览器与客户端对通配符层级解释一致。',
    [[['泛域名不等于任意层级。', '明确层数再选型。'], '*.example.com 命中 a.example.com，但不命中 a.b.example.com。设计域名结构时要按层级规划证书。'],
     [['通配符证书私钥泄露影响面大。', '按业务拆分而不是全用一个。'], '把支付等敏感子域用独立证书，降低单点泄露的爆炸半径。']],
    1,
    [['Bash', 'echo | openssl s_client -connect a.example.com:443 2>/dev/null | openssl x509 -noout -text | grep -A1 "Subject Alternative Name"', 'DNS:*.example.com'], ['Bash', 'acme.sh --issue -d example.com -d "*.example.com" --dns dns_cf', 'Cert success.'], ['Write', 'docs/wildcard-cert.md', '写入 14 行'], ['Bash', 'curl -sI https://shop.example.com | head -1', 'HTTP/2 200']],
    [['docs/wildcard-cert.md', 'md', `# 泛域名证书规划

- *.example.com 覆盖 shop、api、cdn 等一级子域
- 不覆盖 a.b.example.com（需要 *.b.example.com）
- 不覆盖裸域 example.com，需加入 SAN

## 签发
acme.sh --issue -d example.com -d "*.example.com" --dns dns_cf

## 拆分原则
- 支付域名单独证书
- 内外网域名分开
- 私钥权限 600
`]]],

  ['ops-domain-a-record-setup', '域名解析配置', ['a 记录解析', '域名解析配置', 'dns a 记录', '解析到 ip', '域名指向服务器'],
    ['域名怎么解析到服务器', 'a 记录和 cname 区别', 'www 怎么指向主域', '解析记录 TTL 设多少', '多个 ip 怎么做轮询'],
    ['A 记录直接指向 IP，CNAME 指向另一个域名。', '根域不能用 CNAME，这是常见坑。', 'TTL 太小会增加解析压力，太大变更慢。'],
    '在 DNS 控制台加 A 记录：主机记录 @ 指向服务器公网 IP，www 指向同一 IP 或做 CNAME。TTL 日常用 600 秒，准备切换前临时调到 60。验证用 dig +short 或 nslookup。多台机器可配多条 A 记录实现简单轮询，但健康检查能力弱，正式场景建议用负载均衡。',
    [[['根域写 CNAME 在部分注册商处不被允许。', '根域用 A 或 ALIAS。'], 'RFC 规定 CNAME 不能与其他记录共存，且根域常有限制。没有 ALIAS/ANAME 就用 A 记录。'],
     [['改完解析以为立刻生效。', '要看 TTL 与本地缓存。'], '旧记录会被递归解析缓存住。dig 指定权威 DNS 查询才能看到最新值，变更前调低 TTL。']],
    1.1,
    [['Bash', 'dig +short example.com A', '203.0.113.10'], ['Bash', 'dig +short www.example.com', '203.0.113.10'], ['Write', 'dns/check-dns.sh', '写入 14 行'], ['Bash', 'bash dns/check-dns.sh', 'ok: @ -> 203.0.113.10\nok: www -> 203.0.113.10']],
    [['dns/check-dns.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

expect() {
  local name="$1" want="$2" got
  got=$(dig +short "$name" A | tr "\\n" ",")
  if [ "\${got%,}" = "$want" ]; then
    echo "ok: $name -> $want"
  else
    echo "FAIL: $name -> \${got:-<empty>} want $want"
    return 1
  fi
}

expect example.com 203.0.113.10
expect www.example.com 203.0.113.10
`]]],

  ['ops-domain-cdn-cname', 'CDN 接入配置', ['cname 接 cdn', 'cdn 加速配置', 'cname 解析', '回源配置', 'cdn 域名'],
    ['静态资源怎么走 cdn', 'cdn 域名怎么绑定', 'cdn 回源地址填什么', 'https 在 cdn 上怎么配', 'cdn 更新后页面还是旧的'],
    ['CDN 通过 CNAME 把域名指向厂商节点。', '回源地址要填源站真实入口，并限制来源。', '缓存刷新要显式触发，不能等自然过期。'],
    '在 CDN 控制台添加加速域名，得到 CNAME 后在 DNS 加记录。回源配置填源站域名或 IP，Host 头要与源站期望一致，并只允许 CDN 节点 IP 段回源。HTTPS 建议在 CDN 侧也配置证书或回源用 HTTPS。上线后做缓存命中率与首字节对比，确认真的加速了。',
    [[['回源 Host 头不对会导致源站路由错乱。', '明确指定 origin host header。'], '源站通常按 Host 选择站点。CDN 默认回源 Host 是加速域名，必须在控制台改成源站域名。'],
     [['CDN 回源不限来源会有盗刷风险。', '用 Referer 与 IP 白名单。'], '只开放 CDN 节点 IP 段回源，并限制上传接口，避免有人绕过 CDN 直接打源站。']],
    1.1,
    [['Bash', 'dig +short cdn.example.com CNAME', 'example.com.w.kunlunpi.com.'], ['Write', 'nginx/conf.d/origin.conf', '写入 18 行'], ['Bash', 'curl -sI -H "Host: cdn.example.com" https://cdn.example.com/app.js | grep -i "x-cache\|via"', 'x-cache: HIT from node-bj-3\nvia: n-kunlun']],
    [['nginx/conf.d/origin.conf', 'nginx', `map $http_x_forwarded_proto $real_proto {
    default $http_x_forwarded_proto;
    ""      $scheme;
}

server {
    listen 443 ssl;
    server_name static-origin.example.com;

    ssl_certificate     /etc/nginx/ssl/static.fullchain.pem;
    ssl_certificate_key /etc/nginx/ssl/static.key;

    root /var/www/static;

    location ~* \\.(js|css|png|jpg|woff2)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
        access_log off;
    }

    location / {
        try_files $uri =404;
    }
}
`]]],

  ['ops-domain-ttl-plan', 'TTL 与解析缓存', ['ttl 生效时间', 'dns 缓存', 'ttl 设置', '解析缓存刷新', '降低 ttl'],
    ['改了解析多久生效', 'ttl 设 60 有什么代价', '切换服务器前要提前多久改 ttl', '怎么强制刷新本地 dns 缓存', 'ttl 对故障切换的影响'],
    ['TTL 决定解析记录被缓存多久。', '变更前要把 TTL 调低，变更后再调回。', '过低 TTL 会加重权威 DNS 负担。'],
    '常规 TTL 用 300~600 秒。计划内切换：提前 24~48 小时把 TTL 改成 60~120，等旧缓存自然过期后修改记录，完成后再调回。紧急情况无法等待时，可以联系 DNS 服务商主动刷新缓存。监控解析变更后的实际生效时间，比理论值更有参考价值。',
    [[['TTL 不是越短越好。', '过短会让每次请求都打到权威。'], '客户端与递归都会缓存。TTL=60 在高流量站点会把压力转嫁给 DNS 服务商，也可能触发限流。'],
     [['本机 hosts 缓存会干扰验证。', '用 dig 查权威结果。'], '排障时先确认本地缓存已刷新，或直接查询权威 NS，避免得出错误结论。']],
    1,
    [['Bash', 'dig +short +ttlunits example.com A', '203.0.113.10 1m0s'], ['Bash', 'dig @ns1.dns.com example.com A +noall +answer', 'example.com. 60 IN A 203.0.113.10'], ['Write', 'runbooks/dns-cutover.md', '写入 18 行'], ['Bash', 'bash scripts/watch-dns.sh example.com 203.0.113.10', 'propagated after 42s']],
    [['runbooks/dns-cutover.md', 'md', `# DNS 切换 SOP

1. 切换前 48h：TTL 调整为 60
2. 确认 TTL 已全网生效（dig 观察）
3. 修改 A 记录到新 IP
4. 观察 5 分钟：错误率、解析分布
5. 无异常后 TTL 恢复到 600
6. 旧 IP 继续保留 72h 以兜底

## 回滚
立即改回旧 A 记录，TTL=60 让变化快速传播。
`]]],

  ['ops-domain-propagation-check', '解析生效核查', ['解析生效检查', 'dns 传播', 'dig 查看解析', '全球解析不一致', '等待生效'],
    ['怎么确认解析已经生效', '不同地区解析结果不一样', 'dig 命令怎么看', '权威 dns 和公共 dns 的区别', '解析生效要等多久'],
    ['解析生效是逐步传播的，取决于 TTL 与递归缓存。', '用多家公共 DNS 查询对比。', '权威应答才是最终事实。'],
    '切换后并行查询 8.8.8.8、1.1.1.1、223.5.5.5 与权威 NS，比较结果一致性。dig +trace 可以看完整解析链路。判定「生效」以覆盖主要递归为目标，通常看 5~10 分钟内旧记录占比下降。云上还可能有内部 DNS 缓存，需要单独验证。',
    [[['只在自己电脑上验证不可靠。', '多公共 DNS 交叉检查。'], '本地缓存、运营商劫持、递归策略都可能造成偏差。用脚本批量查询多个公共 DNS。'],
     [['解析生效不代表服务可用。', '还要做端到端探测。'], 'DNS 已切到新 IP，但新服务可能没起。把解析检查与 HTTP 探测串成一条发布流水线。']],
    1,
    [['Bash', 'for ns in 8.8.8.8 1.1.1.1 223.5.5.5; do dig @$ns +short example.com; done', '203.0.113.20\n203.0.113.10\n203.0.113.20'], ['Write', 'scripts/check-dns-propagation.sh', '写入 24 行'], ['Bash', 'bash scripts/check-dns-propagation.sh example.com 203.0.113.20', 'waiting... 3/8 resolvers converged']],
    [['scripts/check-dns-propagation.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

NAME="\${1:?usage: check-dns-propagation.sh NAME EXPECTED}"
WANT="$2"
RESOLVERS=(8.8.8.8 1.1.1.1 223.5.5.5 9.9.9.9 114.114.114.114)

ok=0
for r in "\${RESOLVERS[@]}"; do
  cur=$(dig @"$r" +short "$NAME" A | tr "\\n" "," )
  cur=\${cur%,}
  if [ "$cur" = "$WANT" ]; then
    ok=$((ok+1))
    echo "ok   $r -> $cur"
  else
    echo "wait $r -> \${cur:-<empty>}"
  fi
done

echo "$ok/\${#RESOLVERS[@]} resolvers converged"
[ "$ok" -ge $(( \${#RESOLVERS[@]} - 1 )) ]
`]]],

  ['ops-domain-subdomain-split', '子域拆分部署', ['子域拆分', '二级域名独立部署', '子站分开', '泛解析配置', '按子域路由'],
    ['app 和 api 分成不同子域', 'blog 子站单独部署', '子域怎么走不同后端', '泛解析配了为什么不生效', 'www 之外还能加哪些子域'],
    ['子域拆分有利于隔离故障与复用 CDN。', '每个子域要单独证书或用泛域名。', 'Nginx 用 server_name 分流即可。'],
    '规划子域时按职责划分：www 主站、api 接口、static 静态资源、admin 后台。DNS 加对应 A/CNAME 记录，泛解析仅用于不确定后缀的场景。Nginx 多个 server 块按 server_name 匹配。注意 Cookie 作用域与 CORS：跨子域要显式配置，避免踩 SameSite 与凭证坑。',
    [[['泛解析方便但会让证书与治理变复杂。', '精确子域更可控。'], '泛解析配了 *.example.com 后，任何人都能起一个子域。生产建议按需添加精确记录。'],
     [['跨子域共享登录态有讲究。', 'Cookie domain 与 CORS 要配对。'], '把 session cookie 设到 .example.com 可跨子域，但要评估安全风险；CORS 也要显式列出允许的子域。']],
    1,
    [['Bash', 'dig +short api.example.com', '127.0.0.1'], ['Write', 'conf.d/subdomains.conf', '写入 30 行'], ['Bash', 'nginx -t', 'syntax is ok'], ['Bash', 'curl -sI https://api.example.com/health | head -1', 'HTTP/2 200']],
    [['conf.d/subdomains.conf', 'nginx', `server {
    listen 443 ssl http2;
    server_name api.example.com;

    ssl_certificate     /etc/nginx/ssl/example.com.fullchain.pem;
    ssl_certificate_key /etc/nginx/ssl/example.com.key;

    add_header Access-Control-Allow-Origin "https://www.example.com" always;
    add_header Access-Control-Allow-Credentials "true" always;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}

server {
    listen 443 ssl http2;
    server_name static.example.com;

    root /var/www/static;
    location / { try_files $uri =404; }
}
`]]],

  ['ops-domain-cdn-purge-rule', 'CDN 刷新与预热', ['cdn 刷新预热', '缓存清除', 'url 刷新', '目录刷新', '回源验证'],
    ['更新静态资源后 cdn 还是旧文件', '怎么刷新 cdn 缓存', '预热有什么作用', '刷新次数超限怎么办', '怎么验证回源是最新的'],
    ['发布静态资源后必须主动刷新或改文件名。', '刷新是异步的，要等生效再验证。', '预热适合活动前的大文件。'],
    '上线流程里加一步 CDN 刷新：单文件用 URL 刷新，整目录变更用目录刷新，注意配额。更稳妥的做法是文件名带 hash，天然规避缓存。刷新后用 curl 看 X-Cache 或 ETag 确认。预热用于大促图片视频，避免大量回源打爆源站。',
    [[['每次都刷新会浪费配额且有延迟。', '用内容 hash 命名。'], '带 hash 的文件永久缓存，只有 index.html 需要短缓存与主动刷新。这样能把刷新次数降到最低。'],
     [['刷新成功但用户仍看到旧内容。', '可能是客户端或中间层缓存。'], '逐级验证：CDN 节点、浏览器缓存、本地代理。带上 no-cache 头或换参数验证，别只看状态码。']],
    1,
    [['Write', 'scripts/cdn-purge.py', '写入 24 行'], ['Bash', 'python scripts/cdn-purge.py url https://cdn.example.com/app.js', 'purge submitted: task_id=8231'], ['Bash', 'sleep 10; curl -sI https://cdn.example.com/app.js | grep -i "x-cache\\|etag"', 'x-cache: MISS\netag: "9f2c"'], ['Bash', 'python scripts/cdn-purge.py status 8231', 'progress=100% done']],
    [['scripts/cdn-purge.py', 'py', `#!/usr/bin/env python3
import hashlib
import sys
import time
import urllib.request

BASE = "https://api.cdn.example.com/v1"


def call(path, payload):
    req = urllib.request.Request(
        BASE + path,
        data=payload.encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        return resp.read().decode()


def purge(urls):
    body = '{"urls":[%s]}' % ",".join('"%s"' % u for u in urls)
    print(call("/purge", body))


def preheat(urls):
    body = '{"urls":[%s]}' % ",".join('"%s"' % u for u in urls)
    print(call("/preheat", body))


if __name__ == "__main__":
    mode = sys.argv[1]
    targets = sys.argv[2:]
    if mode == "url":
        purge(targets)
    elif mode == "preheat":
        preheat(targets)
    elif mode == "hash":
        digest = hashlib.sha1(" ".join(targets).encode()).hexdigest()[:8]
        print("asset version:", digest)
`]]],
  ['ops-https-mixed-content', 'HTTPS 混合内容治理', ['混合内容告警', 'http 资源引用在 https 页面', 'mixed content 拦截', 'upgrade-insecure-requests', 'content-security-policy 上报'],
    ['页面有 http 图片被浏览器拦了', '怎么解决混合内容警告', 'csp report-uri 配置', '子域名还在用 http', '全站 https 后还有报错'],
    ['混合内容是 https 化最容易遗漏的一环。', '用 CSP 的 upgrade-insecure-requests 让浏览器自动升级。', '配合上报定位所有残留引用。'],
    '先全站搜索 http:// 的资源引用（图片、脚本、接口、iframe），改成 https 或协议无关写法。Nginx 加 Content-Security-Policy: upgrade-insecure-requests 与 report-uri/report-to 收集漏网之鱼。注意第三方脚本若不支持 https，需要替换或加代理。验收用浏览器控制台与 Lighthouse 检查。',
    [[['用户浏览器会拦截主动混合内容。', '被动内容只是告警。'], '脚本、样式属于主动混合内容会被直接阻断；图片视频多为被动，只显示告警。优先处理主动内容。'],
     [['只修自己页面会漏掉回调或嵌入场景。', '全局排查入口。'], '支付回调、分享链接、邮件模板里的图片也可能走 http。把检测纳入发布前扫描。']],
    1.1,
    [['Bash', 'grep -rn "src=\"http://" src templates | wc -l', '17'], ['Write', 'conf.d/csp.conf', '写入 12 行'], ['Bash', 'curl -sI https://example.com | grep -i content-security-policy', 'content-security-policy: upgrade-insecure-requests; report-uri /csp-report'], ['Bash', 'lighthouse https://example.com --output=json | jq ".audits[\"mixed-content\"].score"', '1']],
    [['conf.d/csp.conf', 'nginx', `add_header Content-Security-Policy "upgrade-insecure-requests; report-uri /csp-report" always;
add_header X-Content-Type-Options nosniff always;

location = /csp-report {
    access_log off;
    proxy_pass http://127.0.0.1:9000/reports;
    allow 127.0.0.1;
    deny all;
}
`],
     ['scripts/scan-mixed-content.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail
BASE=/var/www/app
hits=0
while IFS= read -r f; do
  n=$(grep -o 'http://' "$f" | wc -l)
  if [ "$n" -gt 0 ]; then
    echo "$n  $f"
    hits=$((hits+n))
  fi
done < <(find "$BASE" -type f \\( -name '*.html' -o -name '*.js' -o -name '*.css' \\))
echo "total_http_refs=$hits"
[ "$hits" -eq 0 ]
`]]],
  // ---------------- Shell 排障 ----------------
  ['ops-shell-port-occupied', '端口占用定位', ['端口查占用', 'lsof 端口', 'netstat 查端口', '杀掉占用进程', '端口冲突定位'],
    ['8080 端口被占了怎么查', 'lsof 看谁占用端口', '找到占用进程并结束', 'netstat 看连接', '两个服务抢同一个端口'],
    ['先看监听者，再看连接状态。', 'lsof -i 最直观，ss 是更快的替代。', '杀进程前确认是不是自己的服务。'],
    '用 ss -lptn sport = :8080 或 lsof -i :8080 找到 PID，ps -fp 确认进程名再 kill。若容器映射与宿主机冲突，改 docker run 的宿主端口即可。建议把端口分配写进部署文档，避免多人重复使用。',
    [[['只看监听进程会漏掉 TIME_WAIT。', '区分监听与残留连接。'], '端口释放有延迟时看到的是 TIME_WAIT，不是有人占用。等一等或开 SO_REUSEADDR 即可，不必杀进程。'],
     [['容器内端口正常但外部访问失败。', '检查映射与防火墙。'], 'docker ps 的 PORTS 列和宿主机监听要分别确认，容器网络问题不显示为端口占用。']],
    1.2,
    [['Bash', 'ss -lptn "sport = :8080"', 'LISTEN 0 128 *:8080 *:*  users:(("node",pid=2041,fd=18))'], ['Bash', 'lsof -i :8080 -sTCP:LISTEN', 'COMMAND PID USER FD TYPE DEVICE NODE NAME\nnode 2041 www 18u IPv6 0x1a2b TCP *:8080 (LISTEN)'], ['Bash', 'docker ps --format "{{.Names}} {{.Ports}}"', 'web 0.0.0.0:8080->3000/tcp']],
    [['scripts/who-uses-port.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail
PORT="\${1:?usage: who-uses-port.sh PORT}"

echo "== listeners =="
ss -lptn "sport = :$PORT" || true

echo "== connections =="
ss -tnp "sport = :$PORT or dport = :$PORT" | head -20

PID=$(ss -lptnH "sport = :$PORT" | grep -o 'pid=[0-9]*' | head -1 | cut -d= -f2)
if [ -n "$PID" ]; then
  echo "== process $PID =="
  ps -fp "$PID"
fi
`]]],

  ['ops-shell-zombie-process', '僵尸进程清理', ['僵尸进程', 'zombie 进程', '父进程不回收', 'defunct 进程', '进程状态 Z'],
    ['服务器上有很多僵尸进程', 'top 里 Z 状态是什么', '父进程不 wait 导致僵尸', '僵尸进程能直接杀掉吗', '怎么看是谁的僵尸'],
    ['僵尸进程已死，只是留着表项等父进程回收。', 'kill 僵尸本身无效，要找父进程。', '数量少无害，持续增多说明父进程有问题。'],
    'top 看 zombies 计数，ps aux | awk \'$8=="Z"\' 列出详情，从 PPID 找父进程。正常做法是让父进程调用 wait 或重启用 SIGCHLD 处理；临时缓解可以 kill 父进程让 init 接管回收。长期要修应用代码里的子进程管理。',
    [[['kill 僵尸进程通常无效。', '它已经死了。'], 'SIGKILL 无法作用在已终止的进程上。真正要做的是让父进程调用 wait()，或直接结束父进程。'],
     [['少量僵尸是正常现象。', '关注增长趋势。'], '父进程短时没回收不代表故障。看数量是否持续增长、PPID 是否集中。']],
    1,
    [['Bash', 'ps -eo stat,pid,ppid,cmd | awk \'$1 ~ /Z/\'', 'Z  8123  8110  [worker] <defunct>\nZ  8144  8110  [worker] <defunct>'], ['Bash', 'top -bn1 | grep -i zombie', 'Tasks: 120 total, 2 zombie'], ['Bash', 'ps -fp 8110', 'UID PID PPID CMD\nwww 8110 1 /opt/app/worker-manager']],
    [['docs/zombie.md', 'md', `# 僵尸进程排查

\`\`\`bash
# 1. 统计
ps -eo stat | grep -c Z

# 2. 列出父子
ps -eo pid,ppid,stat,cmd | awk '$3 ~ /Z/'

# 3. 找到父进程
ps -fp <PPID>

# 4. 处理
systemctl restart <parent-service>
\`\`\`

## 原理
子进程退出后内核保留退出码，等待父进程 wait()。
父进程不回收 -> 表项堆积。

## 常见原因
- 子进程 fork 后未 wait
- 信号处理器缺少 SIGCHLD
- 父进程自身卡死
`]]],

  ['ops-shell-fd-limit', '文件描述符耗尽', ['too many open files', '文件描述符上限', 'fd 耗尽', 'ulimit 调整', '连接数限制'],
    ['报 too many open files 怎么办', 'ulimit -n 设置', 'fd 上限在哪改', '高并发连接数受限', '系统级 fd 限制'],
    ['先确认当前使用量，再决定是调大还是找泄漏。', '应用、进程、系统三层各有限制。', '只调大而不修泄漏迟早还会满。'],
    'cat /proc/<pid>/limits 看 Max open files，ls /proc/<pid>/fd | wc -l 看实际使用。临时提高用 ulimit -n 65535，持久化写到 systemd 的 LimitNOFILE 或 /etc/security/limits.conf。同时检查是否有文件未关闭：对比 fd 数与业务连接数是否匹配。',
    [[['只调 ulimit 不查 fd 用途是掩盖问题。', '先分类统计。'], '用 ls -l /proc/PID/fd | awk \'{print $NF}\' 分组，看是 socket、日志还是数据文件占多。socket 多说明连接泄漏。'],
     [['systemd 服务忽略 limits.conf。', '要写 unit 里的 LimitNOFILE。'], 'systemd 启动的服务不受 PAM limits 影响。必须在 service 中显式设置，然后 daemon-reload。']],
    1.1,
    [['Bash', 'cat /proc/2041/limits | grep "open files"', 'Max open files  1024  65535  files'], ['Bash', 'ls /proc/2041/fd | wc -l', '1021'], ['Write', '/etc/systemd/system/app.service.d/limits.conf', '写入 8 行'], ['Bash', 'systemctl daemon-reload && systemctl restart app', 'active (running)']],
    [['/etc/systemd/system/app.service.d/limits.conf', 'ini', `[Service]
LimitNOFILE=65535
LimitNPROC=8192

# 验证方式
# systemctl show app -p LimitNOFILE
`]]],

  ['ops-shell-kill-by-pattern', '批量结束进程', ['批量杀进程', 'pkill 用法', '按名字杀进程', 'killall', '进程名匹配'],
    ['怎么一次杀掉所有同名进程', 'pkill 和 killall 区别', '按命令行关键字杀进程', '误杀怎么避免', '优雅停止一批 worker'],
    ['优先用进程组或服务管理，其次才是模式匹配。', 'pkill -f 匹配整条命令行，容易误伤。', '生产环境先 dry-run 出名单。'],
    'pkill -f "worker.js" 会匹配完整命令行，务必先用 pgrep -af "worker.js" 核对。要更精确可以用进程组 pkill -g PGID，或者给服务写 PID 文件统一管。批量操作前加白名单排除关键进程，比如排除 supervisor、systemd。',
    [[['pkill -f 太宽泛会把监控脚本也杀了。', '先列出目标再执行。'], '很多 shell 脚本的命令行里包含同样的关键字。先 pgrep -af 看清楚，再用更窄的模式。'],
     [['SIGKILL 不留清理机会。', '先发 SIGTERM。'], '先 pkill -TERM，等几秒，仍存活再 KILL。优雅退出才能落盘日志、断开连接。']],
    1,
    [['Bash', 'pgrep -af "node.*worker"', '2041 node worker.js queue-a\n2055 node worker.js queue-b\n2099 sh -c node worker.js'], ['Bash', 'pkill -TERM -f "node worker.js"; sleep 3; pgrep -af "node.*worker" || echo "all stopped"', 'all stopped'], ['Bash', 'ps -eo pid,cmd | grep -c "[n]ode worker.js"', '0']],
    [['scripts/stop-workers.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

PATTERN="node worker.js"

echo "-- matched --"
pgrep -af "$PATTERN" || { echo "none"; exit 0; }

read -r -p "send SIGTERM to above? [y/N] " ans
[ "$ans" = "y" ] || exit 0

pkill -TERM -f "$PATTERN"
sleep 3

if pgrep -f "$PATTERN" >/dev/null; then
  echo "still alive, sending SIGKILL"
  pkill -KILL -f "$PATTERN"
fi
`]]],

  ['ops-shell-find-large-files', '大文件与目录定位', ['查找大文件', 'du 排序', '磁盘空间分析', '找占空间的目录', 'ncdu 使用'],
    ['磁盘快满了不知道谁在占', 'du 找出最大的目录', '怎么快速看哪个目录大', 'ncdu 怎么用', '清理前先分析什么最大'],
    ['先整体后局部，从根往下逐层缩小范围。', 'du 要排除挂载点，否则会重复统计。', '删除前必须确认归属，别动数据库与日志归档。'],
    'du -xh --max-depth=1 / | sort -rh | head 逐层下钻；-x 保证不跨文件系统。想找单文件用 find / -xdev -type f -size +1G -exec ls -lh {} \\;。交互式场景用 ncdu 更直观。清理顺序：日志 > 临时目录 > 旧的构建产物。',
    [[['du 没有 -x 会把挂载的磁盘算进去。', '结果虚高且慢。'], '容器与 NAS 常有多挂载点。加 -x 只在同一文件系统内统计，结果才可信。'],
     [['删完文件空间不释放。', '进程还持有句柄。'], 'rm 之后空间不降通常是某个进程仍以 fd 持有该文件。用 lsof +L1 找出 deleted 但未释放的文件。']],
    1.1,
    [['Bash', 'du -xh --max-depth=1 /var | sort -rh | head -8', '38G /var/lib/docker\n12G /var/log\n3.1G /var/cache'], ['Bash', 'find /var -xdev -type f -size +500M -exec ls -lh {} \\; 2>/dev/null | awk \'{print $5, $9}\'', '640M /var/log/nginx/access.log.1\n1.1G /var/lib/mysql/ib_logfile0'], ['Bash', 'ncdu -x /var --exclude /var/lib/docker', 'scan done, 12.3 GiB']],
    [['scripts/disk-top.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail
ROOT="\${1:-/}"
DEPTH="\${2:-1}"

du -xh --max-depth="$DEPTH" "$ROOT" 2>/dev/null \\
  | sort -rh \\
  | head -20

echo
echo "== files over 500MB under $ROOT =="
find "$ROOT" -xdev -type f -size +500M -printf "%s %p\\n" 2>/dev/null \\
  | sort -rn \\
  | head -10 \\
  | awk '{printf "%.1f GB  %s\\n", $1/1073741824, $2}'
`]]],

  ['ops-shell-io-wait', '磁盘 IO 瓶颈定位', ['io wait 高', '磁盘 io 瓶颈', 'iostat 解读', 'await 很高', '%util 100'],
    ['服务器 io wait 很高怎么查', 'iostat 各项含义', '磁盘 util 一直是 100%', '怎么找到谁在读写磁盘', '是磁盘慢还是应用的问题'],
    ['%util 高不一定代表吞吐满，await 更能说明延迟。', '用 iotop 定位具体进程。', '区分读写比例与随机顺序 IO。'],
    'iostat -xz 1 观察 %util、await、svctm。%util 接近 100 且 await 明显上升说明设备饱和。iotop -oPa 找出读写最多的进程。结合应用的读写模式判断：日志高频小文件、数据库 checkpoint、备份任务都是常见来源。临时缓解可调整调度器或限流，根治要靠减少随机写。',
    [[['iotop 需要 root 且在新内核可能不可用。', '用 pidstat -d 替代。'], 'pidstat -d 1 也能按进程看 kB_rd/s 与 kB_wr/s，不依赖 iotop 的内核特性。'],
     [['iostat 只给设备维度。', '要看进程维度必须换工具。'], '设备繁忙可能是多个进程叠加。先按进程定位再决定限流对象，避免错杀。']],
    1.1,
    [['Bash', 'iostat -xz 1 2 | tail -n +4', 'avg-cpu: %user 8.2 %iowait 22.4\nDevice util% rkB/s wkB/s await\nsda 99.1 40 90210 88.3'], ['Bash', 'pidstat -d 1 2 | tail -8', 'PID kB_rd/s kB_wr/s kB_ccwr/s Command\n2041 12.0 81240.0 0.0 mysqld'], ['Bash', 'iotop -bon1 | head -8', '2041 be/4 root 12.00 K/s 81.24 M/s mysqld']],
    [['scripts/io-report.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail
echo "== device summary (2 samples) =="
iostat -xz 1 2 | tail -n +4

echo
echo "== top writers (2 samples) =="
pidstat -d 1 2 | tail -n 8

echo
echo "== mount options =="
findmnt -no SOURCE,FSTYPE,OPTIONS / | cut -c1-120
`]]],

  ['ops-shell-dns-debug', 'DNS 解析排障', ['dig 排查', 'nslookup 用法', 'dns 解析慢', 'host 命令', '域名解析过程'],
    ['域名解析很慢怎么排查', 'dig 和 nslookup 区别', '怎么查一条记录的完整解析链', '域名解析到错误 ip', 'curl 卡在解析阶段'],
    ['解析问题要区分本地缓存、递归、权威三段。', 'dig +trace 能还原完整链路。', '解析慢常是递归 DNS 或 TTL 过长导致切换延迟。'],
    '先 dig +short 看结果，再 dig +trace 看链路。检查本机 resolv.conf 是否指向异常上游；用 dig @1.1.1.1 对照排除本地解析差异。解析慢时用 dig +stats 看 Query time。应用侧若每个请求都新建解析，考虑开启连接池或 nscd。',
    [[['解析正确但应用连不上。', '可能是 SNI 或 hosts 覆盖。'], '先看应用是否走了 hosts 文件或自定义 resolver，再检查证书域名是否匹配。'],
     [['容器内 DNS 行为可能与宿主不同。', 'resolv.conf 由 Docker 注入。'], 'Docker 默认写入自己的 DNS，ndots 配置会影响搜索域拼接。容器里 dig 外部域名前先确认搜索域。']],
    1.1,
    [['Bash', 'dig +short example.com A', '203.0.113.10'], ['Bash', 'dig +stats +trace example.com | grep -E "Query time|SERVER|IN A"', ';; Query time: 12 msec\n;; SERVER: 192.168.1.1#53\nexample.com. 60 IN A 203.0.113.10'], ['Bash', 'cat /etc/resolv.conf', 'nameserver 192.168.1.1\noptions timeout:1 attempts:2']],
    [['scripts/dns-diag.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail
NAME="\${1:?usage: dns-diag.sh NAME}"

for server in 192.168.1.1 8.8.8.8 1.1.1.1 223.5.5.5; do
  t=$(dig @"$server" "$NAME" A +stats +time=2 +tries=1 \\
      | grep "Query time" | awk '{print $4}')
  echo "$server -> \${t:-timeout} ms"
done

echo "-- trace --"
dig +trace +nodnssec "$NAME" | grep -E "IN[[:space:]]+(A|CNAME)" | head -12
`]]],

  ['ops-shell-connection-count', '连接数分析', ['连接数统计', 'established 数量', 'tcp 状态分布', 'ss 用法', '连接积压'],
    ['怎么统计服务器 tcp 连接数', 'established 太多是什么原因', 'time_wait 堆积要不要紧', 'accept 队列满了怎么看', 'ss 过滤特定端口连接'],
    ['分清 ESTABLISHED、TIME_WAIT、SYN_RECV 各自含义。', 'ss -s 先给全局概览。', 'TIME_WAIT 多一般无害，SYN_RECV 多才是攻击或 backlog 不足。'],
    'ss -s 看总量，ss -tan state established | wc -l 看活跃连接，ss -ltn 看各端口 Recv-Q/Send-Q（Send-Q 即 accept 队列积压）。对比应用最大连接配置与 ulimit。TIME_WAIT 过多可调 tcp_tw_reuse，但要确认对 NAT 环境无副作用。',
    [[['Recv-Q 在监听套接字上就是 accept 队列积压。', '超过说明处理不过来。'], 'ss -ltn 中 Recv-Q 表示未完成握手的积压。持续非零意味着 somaxconn 太小或应用阻塞。'],
     [['大量 SYN_RECV 可能是半连接攻击。', '先确认来源分布。'], '用 ss -tan state syn-recv 统计源 IP。如果集中在少数网段，配合防火墙限速。']],
    1,
    [['Bash', 'ss -s', 'Total: 4821\nTCP: 3912 (estab 1820, closed 12, orphaned 0, timewait 940)'], ['Bash', 'ss -ltn', 'State Recv-Q Send-Q Local Address:Port\nLISTEN 0 128 0.0.0.0:80 0.0.0.0:*\nLISTEN 0 511 0.0.0.0:22 0.0.0.0:*'], ['Bash', 'ss -tan state time-wait | wc -l', '940']],
    [['scripts/net-summary.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

echo "== overview =="
ss -s

echo
echo "== state counts =="
ss -tan | awk 'NR>1 {print $1}' | sort | uniq -c | sort -rn

echo
echo "== listeners with backlog =="
ss -ltnH | awk '{print $4, $2, $3}' | head -20

echo
echo "== per remote ip top =="
ss -tanH state established | awk '{print $4}' \\
  | awk -F: '{print $1}' | sort | uniq -c | sort -rn | head -10
`]]],

  ['ops-shell-top-cpu-process', '高 CPU 进程定位', ['高 cpu 进程', 'top 解读', '找出耗 cpu', 'htop 使用', '进程 CPU 排名'],
    ['服务器 cpu 100% 是哪个进程', 'top 各项指标含义', '怎么按 cpu 排序进程', 'java 进程 cpu 高怎么查线程', '单核跑满和多核区别'],
    ['先看整体负载与 iowait，再定位进程。', 'top 里 %CPU 相对单核，可超 100。', '容器里 top 可能读到宿主机数据。'],
    'top 按 P 按 CPU 排序，注意 %CPU 是单核 100% 基准。若要按线程看，top -H -p PID。容器场景用 docker stats 或 cgroup 的 cpu.stat，因为容器内 top 默认显示宿主机。Java 进程可用 jstack 配合线程号定位热点，先用 printf "%x" 转 16 进制 nid。',
    [[['容器里 top 看到的是宿主机。', '要用 cgroup 数据。'], '读 /sys/fs/cgroup/cpu/cpuacct.usage 或用 docker stats，才是容器的真实用量。'],
     [['%CPU 超过 100% 说明多线程。', '不是异常。'], '基准是单核。4 核机器上单进程最多 400%。判断是否异常要看 load 与核数的关系。']],
    1.1,
    [['Bash', 'top -bn1 | head -15', 'Cpu(s): 68.2%us, 4.1%sy, 0.0%ni, 26.1%id, 1.4%wa\n  PID USER %CPU %MEM COMMAND\n 2041 mysql 412.0 12.1 mysqld'], ['Bash', 'ps -Lo pid,tid,pcpu,comm -p 2041 --sort=-pcpu | head -6', '2041 2980 96.2 mysqld'], ['Bash', 'docker stats --no-stream --format "{{.Name}} {{.CPUPerc}}"', 'web 12.4%\nmysql 388.2%']],
    [['scripts/cpu-hotspot.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail
PID="\${1:?usage: cpu-hotspot.sh PID}"

echo "== top threads =="
ps -Lo tid,pcpu,stat,comm -p "$PID" --sort=-pcpu | head -10

echo
echo "== java nid mapping (if java) =="
command -v jstack >/dev/null || exit 0
jstack "$PID" 2>/dev/null | grep -B1 -A6 "nid=0x" \\
  | grep -E "nid=|java.lang.Thread.State|at " | head -40
`]]],

  ['ops-shell-memory-hog', '内存占用分析', ['内存占用进程', 'free 解读', 'buff cache', '进程吃内存', 'rss 与虚拟内存'],
    ['free 显示的 available 为什么比 free 多', '哪个进程占内存最多', 'buff cache 会不会导致 OOM', '怎么看进程真实内存', '虚拟内存很大正常吗'],
    ['available 才是可用量，free 不含可回收缓存。', 'RSS 是进程实际占用，VSZ 意义不大。', '对比 PSS 更适合多进程共享内存的场景。'],
    'free -h 看 available；ps aux --sort=-%mem | head 找大户。单个进程用 cat /proc/PID/status 看 VmRSS、VmSwap。判断泄漏看 RSS 是否单调上升，并用 smem -P 看 PSS 排除共享页重复计算。Swap 使用量高说明内存确实紧张。',
    [[['buff/cache 占用高不等于内存不够。', '它会被自动回收。'], '内核会把空闲内存拿去做 page cache，进程申请时立即归还。OOM 风险看 available 而不是 free。'],
     [['只用 RSS 统计会重复计算共享库。', '用 PSS。'], 'smem -P nginx 给出的 PSS 更接近真实成本，尤其多实例部署时。']],
    1,
    [['Bash', 'free -h', 'total used free shared buff/cache available\n62Gi 24Gi 3.1Gi 1.2Gi 35Gi 36Gi'], ['Bash', 'ps aux --sort=-%mem | head -6', 'root 2041 8.2 12.1 8241123 778112 ? Sl 0.1 mysqld'], ['Bash', 'smem -P nginx -c "name pss rss"', 'nginx 42.1M 58.3M']],
    [['scripts/mem-report.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

echo "== overall =="
free -h

echo
echo "== top rss =="
ps -eo pid,rss,pmem,comm --sort=-rss | head -12 \\
  | awk 'NR==1{print;next}{printf "%s %.1f MB %s%% %s\\n",$1,$2/1024,$3,$4}'

echo
echo "== swap detail =="
cat /proc/swaps
`]]],

  ['ops-shell-file-encoding', '编码与乱码处理', ['文件编码乱码', 'gbk utf8 转换', 'iconv 用法', '中文乱码', '换行符 crlf'],
    ['日志文件打开是乱码', 'gbk 转 utf8 命令', 'iconv 转换报错', 'shell 脚本运行报语法错误是换行符问题', 'mac 和 windows 换行符区别'],
    ['先确认原编码，再转码，不要盲转。', 'file -i 或 chardet 可判断。', 'CRLF 会让脚本出现 ^M 而报错。'],
    'file -i 看 charset，iconv -f GBK -t UTF-8 转换，遇到非法字符用 -c 跳过或先 tr 清洗。换行符问题用 dos2unix 或 sed 去掉 \\r。批量转换前先在副本上验证，并在脚本开头加 file 检测避免重复转换。',
    [[['iconv 对不合法字节会中断。', '加 -c 跳过并记录。'], '日志里混入二进制或损坏字节很常见。静默跳过比整批失败好，但要在输出里提示跳过了多少。'],
     [['数据库与文件编码不一致会造成二次乱码。', '先对齐两端。'], '客户端连接字符集、表字符集、文件编码要一致。用 utf8mb4 处理 emoji，避免事后返工。']],
    1.1,
    [['Bash', 'file -i access.log.1', 'access.log.1: text/plain; charset=iso-8859-1'], ['Bash', 'iconv -f GBK -t UTF-8//IGNORE access.log.1 -o access.log.2', 'ok'], ['Bash', 'cat -A script.sh | head -3', '#!/bin/bash^M$'], ['Bash', 'dos2unix script.sh && ./script.sh', 'ok']],
    [['scripts/convert-encoding.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail
SRC="\${1:?usage: convert-encoding.sh FILE [FROM]}"
FROM="\${2:-$(file -b --mime-encoding "$SRC")}"
DST="\${SRC}.utf8"

echo "source encoding: $FROM"
iconv -f "$FROM" -t UTF-8//IGNORE "$SRC" -o "$DST" || {
  echo "iconv failed"; exit 1
}

tr -d '\\r' < "$DST" > "$DST.tmp"
mv "$DST.tmp" "$DST"
echo "written: $DST ($(wc -l < "$DST") lines)"
`]]],

  ['ops-shell-crontab-debug', '定时任务不执行', ['crontab 不执行', 'cron 环境问题', '定时任务调试', 'cron 日志', 'crontab 权限'],
    ['cron 配了但不跑', '为什么手动能跑 cron 不行', 'cron 环境变量和登录 shell 不一样', 'cron 报错去哪看', 'crontab 语法校验'],
    ['cron 的环境与交互 shell 差异极大。', '先看日志，再看路径与权限。', 'PATH 缺失是最常见原因。'],
    '排查看 /var/log/syslog 或 journalctl -u cron。常见原因：命令用相对路径、环境变量缺失、文件权限不足、未加执行权限、输出未重定向导致邮件阻塞。写 crontab 时用绝对路径，并在脚本内显式 export PATH 与工作目录。',
    [[['手动执行成功不代表 cron 能成功。', '环境不同。'], 'cron 几乎不带用户 profile，也没有交互终端。用 env 命令在 cron 环境里打印出来对比最有效。'],
     [['cron 没动静也可能是 SELinux 或 AppArmor。', '看安全审计日志。'], '启用了强制访问控制时，即使普通权限正确也可能被拦截。检查 audit.log。']],
    1.1,
    [['Bash', 'grep CRON /var/log/syslog | tail -5', 'Jan  3 03:01 host cron[900]: (root) CMD (/opt/scripts/backup.sh)'], ['Write', '/opt/scripts/debug-cron.sh', '写入 12 行'], ['Bash', 'crontab -l', '*/30 * * * * /opt/scripts/debug-cron.sh']],
    [['/opt/scripts/debug-cron.sh', 'bash', `#!/usr/bin/env bash
# 用于验证 cron 环境
{
  echo "date: $(date -Is)"
  echo "pwd: $(pwd)"
  echo "user: $(id -un)"
  echo "path: $PATH"
  echo "home: $HOME"
  echo "shell: $SHELL"
  command -v node || echo "node not found"
} >> /var/log/cron-debug.log 2>&1
`]]],

  ['ops-shell-permission-denied', '权限拒绝排查', ['permission denied', '权限拒绝排查', '文件权限位', 'chmod 数值', '属主不对'],
    ['报 permission denied 怎么查', 'chmod 755 是什么意思', '文件夹需要哪个权限', '文件属主不对怎么改', '新建文件默认权限是什么'],
    ['Linux 权限看三组：属主、属组、其他。', '执行脚本要有 x，进入目录也需要 x。', '改权限前先理解服务以哪个用户运行。'],
    'ls -l 看权限与属主，namei -l 可以看整条路径上每一级的权限。目录权限 755、文件 644 是常见基线，私钥 600。排查顺序：文件是否存在 → 权限位 → 上级目录可执行 → SELinux/AppArmor → 是否只读挂载。不要习惯性 chmod 777，那会掩盖问题并带来风险。',
    [[['namei 能一次看清整条路径的权限。', '比逐级 ls 快。'], '嵌套目录里任何一级缺 x 都会导致无法访问内部文件。namei -l 直接列出每级结果。'],
     [['sudo 成功但程序失败是两回事。', '看进程真实 uid。'], '以服务运行时用户身份验证：sudo -u www-data ls 目标文件，能复现问题。']],
    1.1,
    [['Bash', 'ls -l /var/www/app/.env', '-rw------- 1 deploy deploy 62 Jan  3 02:00 /var/www/app/.env'], ['Bash', 'namei -l /var/www/app/storage/logs/laravel.log', '/var/www drwxr-xr-x root root\n app drwxr-x--- deploy deploy\n storage drwxr-x--- deploy deploy'], ['Bash', 'sudo -u www-data test -r /var/www/app/.env && echo readable || echo denied', 'denied']],
    [['runbooks/permissions.md', 'md', `# 常见权限基线

| 对象 | 权限 | 属主 |
|------|------|------|
| 站点目录 | 755 | deploy:www-data |
| 配置文件 | 640 | deploy:www-data |
| 私钥 | 600 | deploy |
| 上传目录 | 775 | www-data |
| 日志目录 | 755 | www-data |

\`\`\`bash
# 排查整条路径
namei -l /path/to/file

# 以运行用户测试
sudo -u www-data ls -l /path/to/file
\`\`\`
`]]],

  ['ops-shell-no-space-left', '磁盘写满应急', ['可用空间耗尽', '磁盘满处理', '空间释放', '大文件定位', '只读文件系统'],
    ['报 no space left on device', '磁盘满了紧急处理步骤', '删了文件空间没释放', '文件系统变只读了', 'df 100% 还能写日志吗'],
    ['先止血再找因：腾空间优于一切深度分析。', 'deleted 但未释放的文件很常见。', '日志与临时目录是首选清理对象。'],
    '应急顺序：df -h 定位分区 → du 找大目录 → 清理/轮转日志 → 检查 lsof +L1 的 deleted 文件 → 必要时扩容。备份归档要放独立分区，避免把系统盘写满。日常用 logrotate 与磁盘水位告警防患于未然。',
    [[['rm 后 df 仍然 100%。', '句柄未释放。'], '某进程仍打开着已删除的大文件。用 lsof +L1 找出来重启对应服务，空间立刻回收。'],
     [['磁盘满会导致数据库异常退出。', '优先保住数据目录。'], '先把日志与临时文件挪走，绝不为了腾空间动数据库文件。']],
    1.2,
    [['Bash', 'df -h', '/dev/sda1  100G  99G  0  100% /'], ['Bash', 'du -xh --max-depth=1 /var | sort -rh | head -5', '62G /var/log\n9.1G /var/lib/docker'], ['Bash', 'lsof +L1 | awk \'$7>104857600\'', 'app 2041 root 9w REG 8,1 4200000000 0x1a2b (deleted)'], ['Bash', 'truncate -s 0 /var/log/huge.log', 'reclaimed']],
    [['scripts/emergency-clean.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

echo "== before =="
df -h / | tail -1

journalctl --vacuum-size=200M
find /tmp -type f -mtime +3 -delete 2>/dev/null
find /var/log -name "*.gz" -mtime +7 -delete 2>/dev/null

echo "== after =="
df -h / | tail -1

echo "== deleted-but-open =="
lsof +L1 2>/dev/null | awk '$7 > 104857600 {print $1,$2,$7,$9}'
`]]],

  ['ops-shell-stale-nfs', 'NFS 卡死处理', ['nfs 卡死', 'stale file handle', '挂载点无响应', 'umount 失败', 'nfs 超时'],
    ['访问挂载目录卡住不动', 'stale file handle 怎么处理', 'umount target is busy', 'nfs 挂载参数怎么选', '硬挂载和软挂载区别'],
    ['NFS 卡住时 IO 会长时间阻塞，甚至触发 hung task。', '优先用 lazy unmount，再处理占用进程。', '挂载参数要与可用性目标匹配。'],
    '表现为访问目录无响应并报 Stale file handle。处理：先 umount -l 或 umount -f 解除挂载，再处理持有句柄的进程；若 NFS 服务端宕机，需等服务恢复后重新挂载。挂载建议加 soft,intr,timeo,retrans，hard 适合数据一致性要求高的场景但要配 intr，否则服务端故障会拖死客户端。',
    [[['hard 挂载没有 intr 时进程可能无法杀死。', '这是设计如此。'], 'hard 保证数据一致性，但服务端不可达时 IO 无限重试。生产上要权衡，重要数据用 hard+intr，一般共享用 soft。'],
     [['lazy umount 后原挂载点仍可能被访问。', '要确保进程退出。'], 'umount -l 只是解绑目录树，旧 inode 上的操作可能继续。停掉相关进程后再尝试正常 umount。']],
    1,
    [['Bash', 'timeout 3 ls /mnt/nfs || echo "hung"', 'hung'], ['Bash', 'umount -l /mnt/nfs && echo unmounted', 'unmounted'], ['Bash', 'mount | grep nfs', 'nas:/data on /mnt/nfs type nfs4 (rw,soft,intr,timeo=600,retrans=3)']],
    [['/etc/fstab.nfs.example', 'txt', `# 通用共享（可中断）
nas:/share  /mnt/share  nfs4  rw,soft,intr,timeo=300,retrans=3,_netdev  0 0

# 重要数据（一致性优先）
nas:/data   /mnt/data   nfs4  rw,hard,intr,timeo=600,retrans=5,_netdev  0 0
`]]],

  ['ops-shell-ssh-slow-login', 'SSH 登录缓慢', ['ssh 连接慢', '登录卡住', 'dns 反解', 'gssapi 认证', 'ssh 延迟'],
    ['ssh 登录要十几秒', '卡在 Authenticating 阶段', 'sshd 反解客户端 dns', '关闭 gssapi 能加速吗', 'ssh 配置优化项'],
    ['慢的原因多在认证阶段，而不是网络。', 'UseDNS 与 GSSAPIAuthentication 是两大元凶。', '改配置后用 sshd -t 校验再 reload。'],
    '最常见原因是 sshd 对客户端做反向 DNS 查询，以及 GSSAPI 认证尝试。服务端设 UseDNS no、GSSAPIAuthentication no、Compression no，客户端可用 ConnectTimeout 与 ControlMaster 复用连接。用 ssh -vvv 或 time ssh 定位耗时阶段。改完记得 sshd -t，配置错误可能导致服务起不来。',
    [[['本地能连远程慢，先分段计时。', '区分 TCP 与认证阶段。'], 'ssh -vvv 的时间戳能看出卡在哪一步：建立连接、密钥交换、还是认证。'],
     [['多人频繁登录时可复用连接。', 'ControlMaster 显著提速。'], '在 ~/.ssh/config 配 ControlMaster auto 与 ControlPersist，后续连接复用已有通道。']],
    1.1,
    [['Bash', 'time ssh server true', 'real 0m8.420s'], ['Bash', 'ssh -vvv server true 2>&1 | grep -E "debug1: (Connecting|Authenticat|Next auth)" | head -6', 'debug1: Connecting to server\nDebug1: Next authentication method: publickey'], ['Write', '/etc/ssh/sshd_config.d/perf.conf', '写入 8 行'], ['Bash', 'sshd -t && systemctl reload sshd', 'ok']],
    [['/etc/ssh/sshd_config.d/perf.conf', 'ini', `# 降低登录延迟
UseDNS no
GSSAPIAuthentication no
GSSAPIKeyExchange no
Compression no
LoginGraceTime 30
MaxSessions 50
`]]],

  ['ops-shell-tar-exclude', '打包与解压排障', ['tar 排除文件', '打包压缩命令', '解压指定文件', 'tar 权限保留', '压缩比选择'],
    ['tar 打包时排除某些目录', '解压只取其中一个文件', '打包后权限变了', 'gzip 和 zstd 怎么选', '压缩包太大怎么瘦身'],
    ['打包前先明确要排除的路径与权限策略。', '--exclude 要用相对路径模式。', '压缩比与速度往往不可兼得。'],
    'tar -czvf backup.tar.gz --exclude=node_modules --exclude=.git app/。解压单文件用 tar -xzf a.tar.gz path/in/archive。权限保留默认对属主有效，跨用户恢复可用 --same-owner 或 --no-same-owner。压缩方面 gzip 兼容性好，zstd 在同质量下更快，xz 压缩率最高但慢。大文件传输建议边压边传。',
    [[['--exclude 的模式要相对打包路径。', '写绝对路径不生效。'], '如果打包 app/，排除项应写 node_modules 或 app/node_modules，写 /home/... 不会匹配。'],
     [['跨机器解包属主可能错位。', '明确 --no-same-owner。'], '以 root 解包时会尽量恢复原属主。不需要时显式关闭，避免意外创建 UID 不存在的主。']],
    1,
    [['Bash', 'tar -czf app.tar.gz --exclude=node_modules --exclude=.git app/', 'ok'], ['Bash', 'tar -tzf app.tar.gz | head -5', 'app/\napp/src/\napp/src/index.js'], ['Bash', 'tar -xzf app.tar.gz app/package.json -C /tmp/x', 'ok'], ['Bash', 'tar --usage | grep -c exclude', '6']],
    [['scripts/pack-app.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail
SRC="\${1:-.}"
OUT="\${2:-app-$(date +%Y%m%d-%H%M%S).tar.zst}"

tar -cf - \\
  --exclude=node_modules \\
  --exclude=.git \\
  --exclude=dist \\
  --exclude='*.log' \\
  -C "$(dirname "$SRC")" "$(basename "$SRC")" \\
  | zstd -T0 -3 -o "$OUT"

ls -lh "$OUT"
zstd -t "$OUT"
`]]],

  ['ops-shell-xargs-parallel', '并行批处理', ['xargs 并行', '批量处理命令', 'find exec', 'parallel 用法', '管道批处理'],
    ['xargs 怎么并行执行', 'find 的结果批量处理', 'parallel 和 xargs 区别', '并行任务限流', '串行改并行提速'],
    ['串行改并行能显著缩短批处理时间。', '并行度要匹配 IO 与下游承载能力。', '注意参数长度限制与退出码处理。'],
    'xargs -P 4 -n 1 启动 4 个并行任务；find 用 -exec ... + 批量传参，用 ; 则逐个执行。GNU parallel 功能更强，支持进度、失败重试与分片。并行任务要设置超时，任一失败要能在汇总里发现，用 set -o pipefail 或 parallel --halt soon,fail=1。',
    [[['并行度过高可能打爆下游。', '从 4 开始压测。'], '数据库导入、图片处理这类下游有瓶颈的操作，盲目提高 -P 只会让总体更慢或失败。'],
     [['xargs 默认一次传太多参数。', '用 -n 控制。'], '某些命令只接受一个文件参数。-n 1 保证每次只传一个，配合 -P 才有意义。']],
    1,
    [['Bash', 'find logs -name "*.gz" | wc -l', '400'], ['Bash', 'time find logs -name "*.gz" -print0 | xargs -0 -P 4 -n 1 gzip -d', 'real 0m2.1s'], ['Bash', 'parallel -j 4 "identify -format \'%w %h\\n\' {}" ::: img/*.png | wc -l', '400']],
    [['scripts/batch-thumb.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail
JOBS="\${JOBS:-4}"

find src/assets -type f -name "*.png" -print0 \\
  | xargs -0 -r -P "$JOBS" -n 1 -I{} \\
      convert {} -resize 400x400 "thumbs/$(basename {}).jpg"

echo "converted: $(find thumbs -name '*.jpg' | wc -l)"
`]]],

  ['ops-shell-journal-size', 'systemd 日志体积治理', ['journal 体积', 'journald 占用', '日志系统空间', 'vacuum 日志', 'systemd journal 限制'],
    ['journalctl 占了很多空间', '怎么限制 journald 大小', 'journalctl vacuum 用法', '为什么 journal 越跑越大', '持久化日志怎么关'],
    ['journald 默认按磁盘比例限额，但仍可能偏大。', 'SystemMaxUse 限制总量，配合 vacuum 立即回收。', '日志量大往往是某个服务在疯狂输出。'],
    '先在 /etc/systemd/journald.conf 设 SystemMaxUse=500M 与 MaxRetentionSec，reload 后 journalctl --vacuum-size=200M 立即回收。检查谁在大口输出：journalctl -o verbose 看 _PID，配合 journalctl -u service 与 --since 统计速率。长驻调试日志应收敛到文件并按级别降级。',
    [[['限制 journal 会丢历史排障线索。', '关键服务同步落文件日志。'], '把重要服务的日志同时打到文件并接入日志平台，journald 只做兜底。'],
     [['vacuum 只是截断最旧日志。', '不是压缩。'], 'vacuum 释放的是时间最早的段。想省空间要靠更小的 SystemMaxUse，而不是一次性清理。']],
    1,
    [['Bash', 'journalctl --disk-usage', 'Archived and active journals take up 4.2G.'], ['Write', '/etc/systemd/journald.conf.d/size.conf', '写入 8 行'], ['Bash', 'systemctl restart systemd-journald && journalctl --vacuum-size=500M', 'Deleted archived journal files, freed 3.6G.'], ['Bash', 'journalctl --disk-usage', 'Archived and active journals take up 480M.']],
    [['/etc/systemd/journald.conf.d/size.conf', 'ini', `[Journal]
Storage=persistent
SystemMaxUse=500M
SystemKeepFree=1G
MaxRetentionSec=1month
Compress=yes
`]]],
  // ---------------- Git 工作流 ----------------
  ['ops-git-branch-model', '分支协作模型', ['分支模型', '主干开发', 'release 分支', '合并策略', '分支协作规范'],
    ['团队分支怎么管理', '主干开发和 git flow 选哪个', 'release 分支怎么用', '功能分支多久合一次', '分支命名怎么定'],
    ['分支模型要匹配发布节奏，不要照搬复杂流程。', '小批量频繁合并远优于长期分支。', '约定要写进仓库文档并配合钩子执行。'],
    '推荐 trunk-based：主干保持可发布，功能开关控制未完成特性，短期特性分支不超过几天。若要 Git Flow，用 develop 集成、release 分支只做修复、hotfix 同时回灌主干。分支命名 feat/xxx、fix/xxx、chore/xxx，合并默认 --no-ff 保留记录或 rebase 保持线性，全团队统一。',
    [[['长期分支合并冲突会越积越多。', '缩短分支生命周期。'], '每周至少同步一次主干。若分支已存在数周，先 rebase 到最新再合并，别拖到最后。'],
     [['把 PR 当代码评审而不是通知。', '要求至少一人批准。'], '合并前跑 CI 并人工看 diff。禁止作者自审自合关键改动。']],
    1,
    [['Bash', 'git branch -a', '* main\n  remotes/origin/release/1.8\n  remotes/origin/feat/order-export'], ['Write', 'CONTRIBUTING.md', '写入 18 行'], ['Bash', 'git config --get merge.ff', 'false']],
    [['CONTRIBUTING.md', 'md', `# 分支与合并

## 分支
- \`main\` 始终可发布
- \`feat/<描述>\` 特性分支，生命周期 < 3 天
- \`fix/<描述>\` 缺陷修复
- \`release/<版本>\` 仅从 main 切出做补丁

## 合并
- PR 至少 1 人 approve + CI 通过
- 特性分支 rebase 到最新 main
- 冲突超过 30 分钟先沟通 owner

## 提交
- 一条提交一件事
- 不在提交里夹带无关格式化
`]]],

  ['ops-git-rebase-conflict', 'Rebase 冲突处理', ['rebase 冲突', '变基操作', 'merge 还是 rebase', '解决冲突后继续', '交互式 rebase'],
    ['rebase 到一半有冲突怎么办', 'merge 和 rebase 哪个更好', '怎么改最近几次提交', 'rebase 冲突太多想放弃', 'pull --rebase 卡住'],
    ['rebase 是逐个提交重放，冲突可能要连续解多次。', '未推送的提交才适合 rebase。', '公共分支上的历史不要改写。'],
    '遇到冲突：git status 看冲突文件，编辑后 git add，再 git rebase --continue；想放弃用 git rebase --abort。交互式 rebase 用 git rebase -i HEAD~3，可 squash、reword、edit。原则：只 rebase 自己尚未共享的分支，已推送的改用 merge，否则会给同事制造历史冲突。',
    [[['冲突反复出现说明分支落后太远。', '分段 rebase 更稳。'], '先把大特性分支拆成几个小 PR，逐个 rebase 合并。既减少单次冲突量，也便于回滚。'],
     [['改写已推送历史会导致团队副本分叉。', '必须 force push 时先广播。'], '共享分支上改写历史会让其他人的本地副本出现重复提交。改前通知并用 --force-with-lease。']],
    1.1,
    [['Bash', 'git rebase origin/main', 'CONFLICT (content): Merge conflict in src/order.ts\nerror: could not apply a1b2c3d... feat(order): export'], ['Bash', 'git status --short', 'UU src/order.ts'], ['Bash', 'git add src/order.ts && git rebase --continue', '[detached HEAD b3e4f5a] feat(order): export'], ['Bash', 'git log --oneline -4', 'b3e4f5a feat(order): export\na1b2c3d fix(cart): qty']],
    [['scripts/sync-main.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

current=$(git rev-parse --abbrev-ref HEAD)
echo "branch: $current"

git fetch origin main || exit 1
if git rev-list --count HEAD..origin/main | grep -qv '^0$'; then
  echo "behind by $(git rev-list --count HEAD..origin/main) commits, rebasing"
  git stash push -u -m auto-sync >/dev/null 2>&1 || true
  if ! git rebase origin/main; then
    echo "conflict, aborting. resolve manually."
    git rebase --abort
    git stash pop >/dev/null 2>&1 || true
    exit 1
  fi
  git stash pop >/dev/null 2>&1 || true
fi
echo "up to date with origin/main"
`]]],

  ['ops-git-cherry-pick-hotfix', '热修复摘取', ['cherry pick', '热修复摘取', '把提交移到别的分支', '挑 commit', '线上紧急修复'],
    ['线上 bug 想快速修', 'cherry-pick 怎么用', '怎么把一个提交应用到其他分支', 'hotfix 流程', '只想要某个提交不想要整条分支'],
    ['线上修复要有最短路径，但不能漏掉主干。', '先 hotfix 分支修复，再 cherry-pick 回 main。', '摘取时注意依赖顺序。'],
    '从生产 tag 切 hotfix 分支修改并发版，然后把该提交 cherry-pick 到 main 与开发分支，避免只在 hotfix 上修完主干仍然带病。多个提交要按原始顺序摘取。cherry-pick 可能因上下文变化产生冲突，解完用原提交的校验命令复核。',
    [[['直接合并 hotfix 分支可能带入无关提交。', '精确摘取提交。'], 'hotfix 分支常带有临时调试改动。cherry-pick 指定 commit 更干净。'],
     [['摘取后与原始提交内容不一致。', '比对差异再合入。'], '上下文不同可能导致语义偏差。用 git show 对比，并在目标分支跑测试。']],
    1.1,
    [['Bash', 'git log --oneline release/1.8 -5', 'e5f6g7h fix(pay): idempotent refund\nc3d4e5f chore: bump deps'], ['Bash', 'git checkout main && git cherry-pick e5f6g7h', '[main 9a8b7c6] fix(pay): idempotent refund\n 1 file changed, 12 insertions(+), 3 deletions(-)'], ['Bash', 'git tag v1.8.1 && git push origin v1.8.1', 'To origin\n * [new tag] v1.8.1 -> v1.8.1']],
    [['runbooks/hotfix.md', 'md', `# Hotfix 流程

1. 从最近生产 tag 切分支
   git checkout -b hotfix/pay-refund v1.8.0
2. 修改、测试、发版
3. 回到 main 摘取同一提交
   git checkout main && git cherry-pick <hash>
4. 同步到 release/* 分支
5. 打 tag 并推送
   git tag -a v1.8.1 -m "fix pay refund"
   git push origin v1.8.1
6. 验证线上并关闭事件
`]]],

  ['ops-git-stash-switch-branch', '暂存与切分支', ['stash 切换', '暂存改动', 'git stash 用法', '临时切分支', 'stash 冲突'],
    ['改到一半要切分支怎么办', 'git stash 后找不回来', 'stash pop 冲突', '怎么临时保存工作区', 'stash list 清理'],
    ['stash 是本地临时存储，不进入提交历史。', '拉取远程前最好先 stash 或提交。', '长期堆 stash 说明工作流有问题。'],
    'git stash push -u -m "wip: order" 保存包含未跟踪文件的现场，切分支处理完再 git stash pop。冲突时手动合并，stash 不会自动删除，需 git stash drop。更清晰的做法是直接开新分支或建 worktree，stash 适合短时中断。',
    [[['stash 容易遗忘形成垃圾。', '及时 drop 并写清描述。'], '每条 stash 都带语义化备注，定期 review git stash list，超过一周的直接丢弃。'],
     [['多人共用机器时 stash 有串号风险。', '用 worktree 隔离。'], 'worktree 让每个任务有独立目录，彻底避免切换带来的状态干扰。']],
    1,
    [['Bash', 'git stash push -u -m "wip: refund"', 'Saved working directory and index state WIP on main: 9a8b7c6'], ['Bash', 'git checkout hotfix/login', 'Switched to branch hotfix/login'], ['Bash', 'git checkout main && git stash pop', 'Auto-merging src/api.ts\nDropped refs/stash@{0}']],
    [['docs/workflow-notes.md', 'md', `# 切换前检查清单

\`\`\`bash
git status              # 有无未提交改动
git stash push -u -m "" # 需要保存时
git fetch --all --prune
\`\`\`

## 长期方案
- 多任务并行用 \`git worktree add ../proj-x branch-x\`
- 每次提交前跑 lint 与单测
- 每天开始先同步 main
`]]],

  ['ops-git-soft-reset', '撤销本地提交', ['撤销本地提交', 'reset soft', '保留改动的撤销', '回退 commit', '修改上一次提交'],
    ['刚提交的代码想撤回来', 'reset --soft 有什么用', 'amend 上一次提交', '想拆掉刚才的提交', '提交错文件了怎么改'],
    ['撤销本地未推送提交很安全，已推送的要走 revert。', 'soft 保留改动在暂存区，mixed 在工作区。', 'amend 只用于自己的最后一次提交。'],
    '回退一个提交但保留改动：git reset --soft HEAD~1。仅修改信息与内容用 git commit --amend，配 --no-edit 不改信息。想彻底丢掉用 git reset --hard（危险）。已推送的提交应新建 revert 提交，保留可追溯性。用 reflog 可以在误操作后找回丢失的提交。',
    [[['--hard 之后立刻意识到误删。', 'reflog 是救命稻草。'], 'git reset --hard HEAD@{1} 或在 reflog 里找到 hash 后 git branch rescue <hash>，尽快救回。'],
     [[' amend 后需要 force push。', '确认只有自己在用这个分支。'], '已共享的分支改写历史会连带影响他人。用 --force-with-lease 防止覆盖别人的更新。']],
    1.1,
    [['Bash', 'git log --oneline -3', 'b3e4f5a chore: update readme\na1b2c3d feat(pay): refund'], ['Bash', 'git reset --soft HEAD~1', 'Unstaged changes after reset:\nM README.md'], ['Bash', 'git commit --amend --no-edit', '[main a9c0e2b] feat(pay): refund\n Date: Fri Jan 2 10:12:00 2026 +0800'], ['Bash', 'git reflog -5', 'a9c0e2b HEAD@{0}: commit (amend)\nb3e4f5a HEAD@{1}: reset: moving to HEAD~1']],
    [['scripts/undo-last.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

mode="\${1:-soft}"
case "$mode" in
  soft)   git reset --soft HEAD~1 ;;
  mixed)  git reset --mixed HEAD~1 ;;
  hard)
    read -r -p "discard all changes? [y/N] " ans
    [ "$ans" = "y" ] && git reset --hard HEAD~1 || exit 0
    ;;
  amend)  git commit --amend "$@" ;;
  *) echo "usage: undo-last.sh soft|mixed|hard|amend"; exit 2 ;;
esac
`]]],

  ['ops-git-reflog-recover', '误删提交找回', ['reflog 找回', '恢复误删提交', '误删分支', 'reset hard 后悔', '丢失的 commit'],
    ['reset --hard 之后想恢复', '不小心删了分支怎么找回', '怎么找到被丢弃的提交', 'reflog 是什么', 'commit 不见了'],
    ['Git 里几乎没有真正丢失的对象，只是引用没了。', 'reflog 记录本地引用变更，通常保留 90 天。', '越早操作成功率越高。'],
    '先 git reflog 找到目标 hash 或 HEAD@{n}，然后 git branch recover <hash> 或 git reset --hard <hash>。删除分支同理，从 reflog 里取出 tip 重建。若对象已被 gc，可用 git fsck --lost-found 找 dangling commit。远程被强推覆盖时联系协作者从本地副本推回。',
    [[['reflog 依赖 .git/logs，不随克隆传播。', '只在本机有效。'], '换机器或被 gc 后无法恢复。重要提交及时推送到远端备份。'],
     [['强推覆盖后不要急于再推。', '先确认谁手上有旧历史。'], '从同事的本地仓库 fetch 回旧提交再重新推送，比盲目恢复更可靠。']],
    1.2,
    [['Bash', 'git reflog --date=iso -10', '9a8b7c6 HEAD@{2 minutes ago}: reset: moving to HEAD~1\nb3e4f5a HEAD@{3 minutes ago}: commit: feat(api): cache'], ['Bash', 'git branch recover/b3e4f5a b3e4f5a', 'Branch recover/b3e4f5a set up to track b3e4f5a'], ['Bash', 'git log --oneline recover/b3e4f5a -2', 'b3e4f5a feat(api): cache\na1b2c3d fix(cart): qty']],
    [['runbooks/recover.md', 'md', `# 误删恢复

\`\`\`bash
# 1. 查看近期引用变化
git reflog

# 2. 建立救援分支，避免直接移动当前分支
git branch rescue/<name> <hash>

# 3. 确认内容
git show <hash>

# 4. 合并回主线
git merge rescue/<name>

# 5. reflog 找不到时找悬空对象
git fsck --lost-found
\`\`\`

## 预防
- 重要节点立即推远端
- 关键操作前先建备份分支
- 共享分支禁用 reset --hard
`]]],

  ['ops-git-lfs-large-file', '大文件与 LFS', ['git lfs', '大文件入库', '仓库体积膨胀', 'lfs 迁移', '指针文件'],
    ['git 仓库越来越大怎么办', '怎么把二进制文件放进来', 'git lfs 怎么用', '已经入库的大文件怎么清理', 'lfs 指针文件是什么'],
    ['Git 为文本设计，二进制大文件会永久留在历史里。', 'LFS 用指针替代实际文件，按需拉取。', '历史中的大文件需要专门重写才能缩小。'],
    '安装 git-lfs 后 git lfs track "*.psd" "*.mp4"，提交 .gitattributes。已有历史用 git lfs migrate import --include="*.zip" --everything 重写（会改写历史，需协调团队）。只删当前文件不清历史，仓库体积不会下降。大文件建议直接放对象存储，Git 只存链接。',
    [[['只删除文件不清历史，clone 依然很慢。', '要重写历史或换方案。'], '历史里的 blob 仍在，体积不变。真正的瘦身要么 lfs migrate，要么重建仓库。'],
     [['LFS 空间配额超了会导致 push 失败。', '提前监控用量。'], '多数 LFS 服务按容量计费。设定阈值告警并定期清理废弃资产。']],
    1.1,
    [['Bash', 'du -sh .git', '4.2G'], ['Bash', 'git lfs install && git lfs track "*.psd"', 'Tracking "*.psd"'], ['Write', '.gitattributes', '追加 2 行'], ['Bash', 'git lfs ls-files | wc -l', '128']],
    [['.gitattributes', 'txt', `*.psd filter=lfs diff=lfs merge=lfs -text
*.mp4 filter=lfs diff=lfs merge=lfs -text
*.zip filter=lfs diff=lfs merge=lfs -text
`]]],

  ['ops-git-precommit-hook', '提交前检查', ['pre commit 钩子', '提交前检查', 'husky 配置', 'lint staged', '钩子不生效'],
    ['想在提交前自动跑 lint', 'husky 怎么用', 'lint-staged 配置', 'hook 没执行怎么回事', '跳过钩子会有什么后果'],
    ['提交前检查能拦住低级错误，但别拖慢开发。', '本地钩子应轻量，完整测试放 CI。', '钩子是可以被绕过的，CI 必须再查一遍。'],
    '用 husky 管理 Git 钩子，.pre-commit 调 lint-staged 只检查暂存文件。lint-staged 对 js/ts 跑 eslint 与 prettier，对配置文件跑校验。注意 .git/hooks 不进版本库，所以要用 husky 之类的工具固化。加 HUSKY=0 可紧急绕过，但 CI 侧的相同检查必须保留，防止绕过成为常态。',
    [[['全量 lint 太慢导致大家跳过钩子。', '只检查变更文件。'], 'lint-staged 的核心价值就是只处理暂存区内容，秒级完成。全仓检查交给 CI。'],
     [['钩子能绕过就等于没有强制力。', '服务端再加一道。'], 'CI 跑同样的 lint 与格式校验，未通过不允许合并。钩子只是体验优化。']],
    1,
    [['Bash', 'npx husky init', '✔ Created .husky/pre-commit'], ['Write', '.husky/pre-commit', '写入 3 行'], ['Write', 'package.json', '追加 lint-staged 段'], ['Bash', 'git commit -m "test" -s', '✔ Preparing lint-staged...\n✔ Running tasks for staged files...\n✔ Backed up original state...']],
    [['.husky/pre-commit', 'sh', `#!/usr/bin/env sh
. "$(dirname "$0")/_/husky.sh"
npx lint-staged
`]]],

  ['ops-git-submodule-update', '子模块维护', ['子模块更新', 'submodule 初始化', '子仓库版本', '递归克隆', 'submodule 冲突'],
    ['clone 下来子模块是空的', 'submodule 怎么更新到最新', '主项目和子模块怎么对齐', '子模块改了要不要提交', 'git submodule 用法'],
    ['子模块固定的是某个 commit，不是分支。', '克隆后需要 --recursive 或 update --init。', '指针变更本身要提交，否则团队不同步。'],
    'git clone --recurse-submodules 一步到位，已有仓库用 git submodule update --init --recursive。子模块内改代码要先进去提交推送，再回主项目更新指针并提交。依赖关系复杂时可考虑 subtree 或包管理器替代子模块。CI 必须带 --recursive，否则构建缺文件。',
    [[['别人 clone 后子模块目录为空。', '文档写清初始化命令。'], '把 git submodule update --init --recursive 写进 README，CI 同样显式执行。'],
     [['子模块经常忘了更新指针。', '主项目看到的是旧 commit。'], '在主项目 git status 会显示子模块有新的提交。养成同步习惯，或在 CI 加一致性检查。']],
    1,
    [['Bash', 'git clone --recurse-submodules git@host:team/app.git', 'Cloning into app...'], ['Bash', 'git submodule status', '+a1b2c3d libs/core (v2.1.0)'], ['Bash', 'git submodule update --remote --merge', 'Updating a1b2c3d..e4f5g6h']],
    [['.gitmodules', 'ini', `[submodule "libs/core"]
	path = libs/core
	url = git@host:team/core.git
	branch = main
	update = merge
`]]],

  ['ops-git-squash-merge', '压缩提交历史', ['squash 合并', '压缩提交历史', '合并多个 commit', 'rebase -i 压提交', '脏历史整理'],
    ['分支上有十几个无意义提交想合成一个', 'PR 合并时怎么压平', 'rebase -i squash 用法', '怎么把 wip 提交整理干净', '已经 push 的历史能不能改'],
    ['压缩历史让评审与回溯更轻松。', '未推送的可随意 rebase -i。', '已推送且有人基于它开发的不要动。'],
    'git rebase -i origin/main，把除第一行外的 pick 改成 s（squash）或 f（fixup），保存后统一编辑提交信息。GitHub/GitLab 合并时可选 Squash and merge 自动完成。注意：squash 会丢失细粒度历史，debug 时可考虑保留关键中间态；公共分支上改写历史需协调所有人重新拉取。',
    [[['压缩后出问题无法定位是哪次改动。', '在提交信息里写明范围。'], '把被压缩的提交主题列进正文，保留线索。或使用 fixup 保留部分中间提交。'],
     [['squash 让 bisect 变难。', '大型功能保留分阶段提交。'], '每个提交都应可编译可测。如果压缩后的巨型提交让 bisect 失去意义，说明拆分粒度不合适。']],
    1,
    [['Bash', 'git log --oneline origin/main..HEAD | wc -l', '14'], ['Bash', 'git rebase -i origin/main', 'pick a1b2c3d feat: skeleton\ns b2c3d4e feat: add parser\ns c3d4e5f chore: wip\ns d4e5f6g test: cover parser'], ['Bash', 'git log --oneline -3', 'e5f6g7h feat(order): export report\na1b2c3d chore: deps']],
    [['scripts/squash-review.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

git fetch origin main >/dev/null
count=$(git log --oneline origin/main..HEAD | wc -l)
echo "commits ahead of main: $count"
git log --oneline origin/main..HEAD

if [ "$count" -gt 8 ]; then
  echo "建议压缩后再提 PR（建议 <= 8）"
fi
`]]],

  ['ops-git-tag-release-flow', 'Tag 与发版流程', ['打 tag 发版', 'semver 发布规范', 'tag 命名规范', 'annotated tag', '从 tag 构建'],
    ['版本号怎么定', 'annotated 和 lightweight tag 区别', '从 tag 触发构建', '发错了 tag 怎么改', 'tag 命名要不要带 v'],
    ['语义化版本让依赖方判断兼容性。', 'annotated tag 携带作者与说明，更适合发布。', 'CI 由 tag 触发构建可保证可追溯。'],
    '遵循 semver：MAJOR.MINOR.PATCH，破坏性变更升 MAJOR。发布时 git tag -a v1.2.3 -m "release: ..."，推送 tag 后 CI 自动构建并上传制品。CI 流水线以 tag 为准，分支构建只做预览。移动 tag 要先删远端再推，并通知已拉取的同事。',
    [[['轻量 tag 缺少元数据，不适合正式发版。', '用 -a 创建附注标签。'], '附注标签带签名信息与说明，能在 releases 页面生成可读记录。'],
     [['CI 只监听分支容易产出混淆的制品。', '以 tag 作为发布触发器。'], 'tag 构建产出的镜像 tag 与仓库一致，杜绝"这个镜像是哪次提交"的疑问。']],
    1,
    [['Bash', 'git tag -a v1.2.3 -m "release: add export"', 'tagged'], ['Bash', 'git push origin v1.2.3', 'To origin\n * [new tag] v1.2.3 -> v1.2.3'], ['Bash', 'git describe --tags --always', 'v1.2.3'], ['Bash', 'git tag -l "v1.2.*"', 'v1.2.0\nv1.2.1\nv1.2.2\nv1.2.3']],
    [['.gitlab-ci.yml', 'yaml', `release:
  stage: deploy
  script:
    - docker build -t registry/app:$CI_COMMIT_TAG .
    - docker push registry/app:$CI_COMMIT_TAG
    - syft registry/app:$CI_COMMIT_TAG -o spdx > sbom.json
  artifacts:
    paths: [sbom.json]
  rules:
    - if: $CI_COMMIT_TAG =~ /^v\\d+\\.\\d+\\.\\d+$/
`]]],

  ['ops-git-ignore-generated', '忽略规则治理', ['忽略生成物', 'gitignore 规则', '已被跟踪文件忽略', '全局 gitignore', '.gitignore 不生效'],
    ['gitignore 写了为什么还跟踪', 'dist 目录想忽略', '怎么忽略已提交的文件', '全局 gitignore 放哪', '换行符导致忽略失效'],
    ['已被跟踪的文件不会被 ignore 规则忽略。', '规则只影响未跟踪文件。', '先 rm --cached 再提交才有效果。'],
    '若文件已被跟踪，仅加 .gitignore 无效，需要 git rm --cached path 并提交。常见忽略项：node_modules、dist、build、.env、日志、编辑器目录。给每类生成物写注释分组，并配一个全局 core.excludesFile 处理个人 IDE 配置。检查忽略原因用 git check-ignore -v。',
    [[['忽略 .env 的同时又提交了示例文件。', '用 .env.example 占位。'], '保留不含真实密钥的样例，并在 README 说明复制方式。新人不用猜变量名。'],
     [['忽略规则写法大小写敏感。', '注意平台差异。'], 'macOS 默认大小写不敏感，可能出现本地正常、CI 里却忽略了同名不同大小写文件的怪问题。']],
    1,
    [['Bash', 'git check-ignore -v dist/index.js', '.gitignore:3:dist/  dist/index.js'], ['Bash', 'git rm -r --cached dist', 'rm \'dist/index.js\''], ['Bash', 'git status --short', 'D  dist/index.js\n?? .gitignore']],
    [['.gitignore', 'txt', `# deps
node_modules/
.pnp.*

# build output
dist/
build/
coverage/

# env & secrets
.env
.env.*
!.env.example

# logs
*.log
npm-debug.log*

# editor
.idea/
.vscode/
*.swp
`]]],

  ['ops-git-bisect-bug', '二分定位回归', ['git bisect', '二分定位 bug', '回归引入点', '自动化 bisect', '哪次提交坏的'],
    ['功能突然坏了不知道哪次提交引起', 'git bisect 怎么用', '怎么自动跑 bisect', '回归测试覆盖不全怎么定位', 'bisect 中途想退出'],
    ['二分把定位复杂度从 N 降到 log N。', '每一步都要有明确的通过/失败判定。', '自动化脚本比手工试快得多。'],
    'git bisect start → 标记坏点 HEAD 与好点已知版本，之后逐个 checkout 出来跑判定命令，git bisect good/bad 推进。可以写脚本配 git bisect run ./check.sh 全自动。无法判定的提交用 skip。结束时 reset 回到原点。前提是每个提交都可构建可测，否则 bisect 会被阻塞。',
    [[['某些提交无法构建导致卡住。', '用 skip 跳过。'], 'git bisect skip 会忽略该提交并在相邻区间继续。跳过太多时 Git 会给出候选范围。'],
     [['自动脚本必须有稳定退出码。', '非 0 表示坏。'], 'check.sh 返回 125 表示 skip，1~127（除 125）表示 bad，0 表示 good。写错退出码会让结果完全跑偏。']],
    1.1,
    [['Bash', 'git bisect start HEAD v1.2.0', ' Bisecting: 12 revisions left'], ['Bash', 'git bisect run ./scripts/check-regression.sh', './scripts/check-regression.sh: line 8: 127\n1234abc is the first bad commit'], ['Bash', 'git bisect log | head -8', 'git bisect start\n# bad: [HEAD] feat: refactor\n# good: [v1.2.0] release']],
    [['scripts/check-regression.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail
cd "$(git rev-parse --show-toplevel)" || exit 125

if [ ! -f package.json ]; then
  echo "cannot build at this commit"; exit 125
fi

npm ci --silent >/dev/null 2>&1 || { echo "install failed"; exit 125; }

if npm run test:regression --silent; then
  echo "good commit"
  exit 0
else
  echo "bad commit"
  exit 1
fi
`]]],

  ['ops-git-worktree-parallel', '并行工作区', ['git worktree', '多分支并行', '同一仓库多目录', '并行开发', 'worktree 清理'],
    ['想同时改两个分支', 'git worktree 怎么用', '一个仓库检出多个目录', 'worktree 占用磁盘吗', '用完怎么删除'],
    ['worktree 共享对象库，比多次 clone 省空间。', '每个工作区是完整独立目录，可同时打开。', '分支同一时刻只能被一个 worktree 占用。'],
    'git worktree add ../app-hotfix hotfix/x 创建新目录与分支；git worktree list 查看；用完 git worktree remove 清理。适合长时间修复同时维护另一条线，也方便对比构建结果。注意 node_modules 这类依赖需要各自安装，磁盘并不省这部分。',
    [[['每个 worktree 都要重装依赖，磁盘翻倍。', '用 pnpm 或共享 store。'], '选择带全局 store 的包管理器，能让多个 worktree 共享依赖缓存，减少浪费。'],
     [['忘记清理会残留大量目录。', '定期检查 list。'], 'git worktree prune 可清除已被手动删除的失效记录。写进日常收尾流程。']],
    1,
    [['Bash', 'git worktree add ../app-hotfix hotfix/login', 'Preparing worktree\nHEAD is now at 9a8b7c6'], ['Bash', 'git worktree list', '/home/user/app       9a8b7c6 [main]\n/home/user/app-hotfix e5f6g7h [hotfix/login]'], ['Bash', 'git worktree remove ../app-hotfix', 'removed']],
    [['scripts/mk-worktree.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail
BRANCH="\${1:?usage: mk-worktree.sh BRANCH [DIR]}"
DIR="\${2:-../app-$BRANCH}"

if git show-ref --verify --quiet "refs/heads/$BRANCH"; then
  git worktree add "$DIR" "$BRANCH"
else
  git worktree add -b "$BRANCH" "$DIR"
fi

echo "worktree ready: $DIR"
git worktree list
`]]],

  ['ops-git-shallow-clone', '加速大仓库克隆', ['浅克隆', 'clone 太慢', 'depth 参数', '部分克隆', '大仓库优化'],
    ['git clone 卡在半路', '只想要最近几次提交', '--depth 有什么用', '部分克隆 blob:none', '历史很大怎么clone'],
    ['浅克隆只取最近若干提交，显著减小传输。', '后续可以加深历史或转完整克隆。', '需要 blame 或历史分析时要补全。'],
    'git clone --depth 1 取最新一次提交，CI 与临时环境常用。需要更多历史用 --depth 50 或 git fetch --deepen。配合 --filter=blob:none 的部分克隆，可按需拉取文件内容，但老版本 Git 与服务端支持有限，先用 --version 确认。注意浅克隆上部分命令行为受限，发布或追溯场景应完整克隆。',
    [[['CI 里只看最近代码足够。', 'depth=1 最快。'], 'CI 不需要完整历史。配合 --single-branch 进一步缩减，缓存下来每次可增量 fetch。'],
     [['浅克隆上做 blame 或历史检索会缺数据。', '按需 unshallow。'], 'git fetch --unshallow 会把历史补全。排障任务先补全再做分析，避免结论错误。']],
    1,
    [['Bash', 'time git clone --depth 1 git@host:team/app.git /tmp/app', 'real 0m3.2s'], ['Bash', 'git -C /tmp/app rev-list --count HEAD', '1'], ['Bash', 'git -C /tmp/app fetch --unshallow', 'From host:team/app\n * [new tag] v1.2.3']],
    [['ci/clone.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail
DEST="\${1:-/workspace/app}"
if [ -d "$DEST/.git" ]; then
  git -C "$DEST" fetch --prune origin "$BRANCH"
  git -C "$DEST" checkout -q FETCH_HEAD
else
  git clone --depth 1 --single-branch \\
    --branch "$BRANCH" "$REPO_URL" "$DEST"
fi
git -C "$DEST" log -1 --oneline
`]]],
  // ---------------- 数据库备份 ----------------
  ['ops-db-mysqldump-backup', 'MySQL 逻辑备份', ['mysqldump 备份', 'mysql 导出', '单库备份', 'single-transaction', '备份字符集'],
    ['mysqldump 怎么用', '每天自动备份 mysql', '备份单个库', '导出的 sql 乱码', '备份会影响线上吗'],
    ['mysqldump 是逻辑备份，兼容性好但大库较慢。', 'InnoDB 用 --single-transaction 免锁表。', '必须校验字符集与事件、触发器是否包含。'],
    '用 mysqldump --single-transaction --routines --triggers --default-character-set=utf8mb4 导出，压缩后落盘到独立位置。配合 --set-gtid-purged=OFF 避免权限问题（视环境而定）。备份后校验文件大小、可解压性，并抽样导入临时库验证。保留周期与恢复演练要写进 SOP。',
    [[['--single-transaction 只在 InnoDB 下不锁表。', '混合引擎要注意。'], 'MyISAM 表仍可能被锁。若库里有非事务表，需评估窗口期或改用物理备份。'],
     [['备份文件本身也要加密与异地存放。', '别只放在本机。'], '服务器磁盘损坏会同时毁掉数据与备份。用对象存储或异地 NFS 并做权限隔离。']],
    1.2,
    [['Bash', 'mysqldump --single-transaction --routines dbname | gzip > dbname-$(date +%F).sql.gz', 'ok 42M'], ['Bash', 'gzip -t dbname-$(date +%F).sql.gz && echo ok', 'ok'], ['Bash', 'zcat dbname-$(date +%F).sql.gz | head -3', '-- MySQL dump 10.13  Distrib 8.0.36']],
    [['scripts/mysql-backup.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail
DB="\${1:?usage: mysql-backup.sh DB}"
OUT="/backup/mysql/$(date +%Y%m%d-%H%M%S)-\${DB}.sql.gz"
mkdir -p /backup/mysql

mysqldump \\
  --single-transaction \\
  --quick \\
  --routines \\
  --triggers \\
  --default-character-set=utf8mb4 \\
  --set-gtid-purged=OFF \\
  "$DB" | gzip > "$OUT"

gzip -t "$OUT"
size=$(du -h "$OUT" | cut -f1)
echo "backup written: $OUT ($size)"

find /backup/mysql -name "*\${DB}.sql.gz" -mtime +14 -delete
`]]],

  ['ops-db-mysql-restore', '备份恢复演练', ['mysql 恢复', '导入 sql', '恢复备份', '找回误删表数据', '数据导入失败'],
    ['怎么从备份恢复数据库', 'source 导入很慢', '误删了表怎么还原', '导入时报外键错误', '恢复前要注意什么'],
    ['没有演练过的备份等于没有备份。', '恢复要先在临时库验证，再动生产。', '大文件导入前先关索引与约束检查。'],
    '恢复流程：创建临时库 → 导入压缩包 → 校验表数量与关键行数 → 切到生产。导入大文件时用 mysql --init-command="SET SESSION FOREIGN_KEY_CHECKS=0" 之类技巧加速，但必须清楚风险。误删恢复优先用 binlog 时间点恢复，比整库回滚精准得多。',
    [[['直接把整库恢复会覆盖新数据。', '用临时库过渡。'], '先恢复到影子库并核对，再决定是否替换。覆盖式恢复不可逆，务必先备份当前状态。'],
     [['导入报错中断后重来很耗时。', '分批与幂等。'], '大 dump 拆分执行并记录进度点，或使用具备断点续传的工具。脚本要对重复导入友好。']],
    1.2,
    [['Bash', 'zcat dbname-20260103.sql.gz | mysql -h127.0.0.1 -uroot -p staging_db', 'ok'], ['Bash', 'mysql -N -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=\'staging_db\'"', '214'], ['Bash', 'mysql -e "CHECKSUM TABLE staging_db.orders" | tail -1', 'staging_db.orders  42031']],
    [['scripts/mysql-restore-check.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail
FILE="\${1:?usage: restore-check.sh FILE.gz TARGET_DB}"
TARGET="\${2:?missing target db}"

gunzip -c "$FILE" | mysql --init-command="SET SESSION FOREIGN_KEY_CHECKS=0" "$TARGET"

tables=$(mysql -N -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='$TARGET'")
rows=$(mysql -N -e "SELECT COUNT(*) FROM $TARGET.orders")
echo "tables=$tables orders_rows=$rows"

if [ "$tables" -lt 1 ] || [ "$rows" -lt 1 ]; then
  echo "verification failed"; exit 1
fi
`]]],

  ['ops-db-postgres-basebackup', 'PostgreSQL 物理备份', ['pg_basebackup', 'postgres 物理备份', '归档模式', 'pg 备份恢复', 'point in time recovery'],
    ['postgres 怎么做全量备份', 'pg_basebackup 用法', 'pitr 时间点恢复', 'wal 归档怎么开', 'pg 备份策略'],
    ['物理备份适合大库，配合 WAL 归档可实现 PITR。', '先开 archive_mode 再备份。', '恢复必须整体验证，不能只看文件存在。'],
    'postgresql.conf 设 archive_mode=on 与 archive_command 把 WAL 推到归档位置，再用 pg_basebackup -Ft -Xfetch 打包基础备份。恢复时解压、启动到指定 recovery_target_time。定期做恢复演练并把时间记录下来，PITR 的复杂度全靠演练消化。',
    [[['archive_command 失败不会立刻报错。', '监控归档滞后。'], 'WAL 堆积在 pg_wal 里，磁盘写满前必须先发现。用 pg_stat_archiver 的 failed_count 告警。'],
     [['物理备份与逻辑备份用途不同。', '两者都要有。'], '物理备份做整机恢复，逻辑备份做单表或跨版本迁移。只靠一种会在特定场景失手。']],
    1.1,
    [['Bash', 'psql -c "SHOW archive_mode"', ' archive_mode \n on'], ['Bash', 'pg_basebackup -D /backup/base-$(date +%F) -Ft -Xfetch -P', '100%  8.2GB  10:12'], ['Bash', 'ls /backup/base-$(date +%F)', 'base.tar\ntablespace_map'], ['Bash', 'pg_isready -h127.0.0.1 -p5432', 'accepting connections']],
    [['postgresql.conf.d/backup.conf', 'ini', `archive_mode = on
archive_command = 'cp %p /backup/wal/%f'
wal_level = replica
max_wal_senders = 5
checkpoint_timeout = 15min
`]]],

  ['ops-db-redis-rdb-save', 'Redis RDB 快照', ['redis rdb', '手动 bgsave', '快照落盘', 'rdb 配置', 'save 阻塞'],
    ['redis 怎么持久化', 'bgsave 卡住了', 'save 和 bgsave 区别', 'dump.rdb 在哪', '快照丢了数据怎么办'],
    ['RDB 是某时刻的全量快照，可能丢最后一段数据。', 'BGSAVE fork 子进程，尽量避免在主线程 save。', '大内存实例 fork 时可能有短暂卡顿。'],
    '配置 save 900 1、save 300 10 之类规则，或显式 BGSAVE。确认 dir 与 dbfilename 指向可靠分区，监控 rdb_last_bgsave_status。复制 dump.rdb 到异地时要在 BGSAVE 完成后进行，且保证文件不被截断。生产建议同时开启 AOF。',
    [[['fork 大实例会造成明显延迟抖动。', '避开高峰或改用副本保存。'], '在只读副本上执行 BGSAVE，主库完全不受影响。主从架构下这是常规做法。'],
     [['只看 rdb_last_save_time 不够。', '同时看状态字段。'], 'redis-cli info persistence 中 rdb_last_bgsave_status 必须为 ok，失败往往伴随磁盘满或权限问题。']],
    1.1,
    [['Bash', 'redis-cli config get save', '1) "save"\n2) "900 1 300 10"'], ['Bash', 'redis-cli bgsave', 'Background saving started'], ['Bash', 'redis-cli info persistence | grep -E "rdb_last_bgsave_status|rdb_last_save_time"', 'rdb_last_bgsave_status:ok\nrdb_last_save_time:1736000000'], ['Bash', 'ls -lh /var/lib/redis/dump.rdb', '-rw-r--r-- 1 redis redis 420M']],
    [['redis/rdb-backup.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail
TS=$(date +%Y%m%d-%H%M%S)
OUT=/backup/redis/dump-$TS.rdb

redis-cli bgsave >/dev/null
while [ "$(redis-cli info persistence | tr -d '\\r' | awk -F: '/rdb_bgsave_in_progress/{print $2}')" = "1" ]; do
  sleep 1
done

status=$(redis-cli info persistence | tr -d '\\r' | awk -F: '/rdb_last_bgsave_status/{print $2}')
[ "$status" = "ok" ] || { echo "bgsave failed"; exit 1; }

cp /var/lib/redis/dump.rdb "$OUT"
redis-cli -x config set dir /var/lib/redis >/dev/null
ls -lh "$OUT"
`]]],

  ['ops-db-redis-aof-sync', 'Redis AOF 持久化', ['redis aof', 'appendonly', 'aof 重写', 'aof 丢失数据', '持久化选型'],
    ['aof 和 rdb 选哪个', 'appendfsync 怎么配', 'aof 文件太大怎么办', '开启 aof 需要重启吗', 'aof 宕机会丢多少数据'],
    ['AOF 追加写命令，丢数据窗口更小。', 'everysec 是安全与性能的平衡点。', 'AOF 重写会压缩体积，但仍是快照+增量。'],
    'redis.conf 设 appendonly yes、appendfsync everysec，auto-aof-rewrite-percentage 控制重写。开启后可 CONFIG SET 动态生效，但建议写入配置文件。恢复时 Redis 会加载 AOF 并重放。AOF+RDB 混合持久化兼顾速度与完整性，Redis 4.0+ 推荐 aof-use-rdb-preamble yes。',
    [[['always 最安全但吞吐损失大。', '绝大多数场景用 everysec。'], 'always 每条写都 fsync，SSD 上也明显降速。everysec 最多丢一秒，是常见的折中。'],
     [['AOF 损坏会导致起不来。', '用 redis-check-aof 修复。'], '先备份原文件，再执行 redis-check-aof --fix，截断损坏尾部即可恢复大部分数据。']],
    1,
    [['Bash', 'redis-cli config set appendonly yes', 'OK'], ['Bash', 'redis-cli info persistence | grep -E "aof_enabled|aof_last_bgrewrite_status"', 'aof_enabled:1\naof_last_bgrewrite_status:ok'], ['Bash', 'ls -lh /var/lib/redis/appendonly.aof', '1.2G']],
    [['redis/redis.conf.diff', 'ini', `appendonly yes
appendfilename "appendonly.aof"
appendfsync everysec
no-appendfsync-on-rewrite no
auto-aof-rewrite-percentage 100
auto-aof-rewrite-min-size 64mb
aof-load-truncated yes
aof-use-rdb-preamble yes
`]]],

  ['ops-db-mongodump-archive', 'MongoDB 备份归档', ['mongodump', 'mongo 备份', 'gzip 归档', 'oplog 备份', '分片备份'],
    ['mongodb 怎么备份', 'mongodump 命令参数', 'mongo 备份要锁库吗', '分片集群怎么备', '备份文件怎么压缩'],
    ['mongodump 是逻辑备份，支持 --oplog 做时间点。', '副本集备份优先在 secondary 上执行。', '大集合要评估导出时间与磁盘空间。'],
    'mongodump --uri=... --archive=backup.gz --gzip 一步生成压缩归档；需要一致性时对副本集加 --oplog。备份在 secondary 上跑以减少主库压力。恢复用 mongorestore --archive=backup.gz --gzip。分片集群建议在均衡器停止后备份 config server 与各 shard，或者使用快照式备份。',
    [[['备份期间主库压力过大。', '切到 secondary 执行。'], '用 rs.slaveOk 或直接在 secondary 实例上运行 mongodump，再把归档拷回备份机。'],
     [['逻辑备份不支持跨版本随意恢复。', '记录源版本。'], 'mongorestore 对版本有兼容要求。备份文件里写入版本与导出参数，恢复演练时按同版本验证。']],
    1.1,
    [['Bash', 'mongodump --uri=mongodb://backup:pwd@secondary:27017/app --gzip --archive=/backup/mongo/app-$(date +%F).gz', 'done, 12.4GB'], ['Bash', 'mongorestore --archive=/backup/mongo/app-$(date +%F).gz --gzip --nsFrom=\'app.*\' --nsTo=\'verify.*\' --dryRun', 'dry run ok'], ['Bash', 'ls -lh /backup/mongo', 'app-20260103.gz  12G']],
    [['scripts/mongo-backup.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail
URI="mongodb://\${MONGO_USER}:\${MONGO_PWD}@\${MONGO_HOST}:27017/app"
OUT="/backup/mongo/app-$(date +%Y%m%d-%H%M%S).gz"

mongodump --uri="$URI" --gzip --archive="$OUT"
ls -lh "$OUT"

mongorestore --archive="$OUT" --gzip --dryRun \\
  --nsFrom='app.*' --nsTo='verify_tmp.*' >/tmp/restore-dry.log 2>&1

grep -q "done" /tmp/restore-dry.log && echo "restore preflight ok"
find /backup/mongo -name "*.gz" -mtime +21 -delete
`]]],

  ['ops-db-binlog-pitr', 'Binlog 时间点恢复', ['binlog 时间点恢复', 'mysql binlog', '闪回工具', 'position 恢复', '误删数据恢复'],
    ['误删了一部分数据怎么恢复', 'mysql 怎么回到昨天下午', 'binlog 格式要什么', 'flashback 怎么用', '怎么避免整库回滚'],
    ['整库回滚会丢掉事故后的所有写入。', '用全量备份加 binlog 增量可以精确到秒。', '先确认 binlog_format=ROW 且有完整归档。'],
    '恢复流程：拿最近全量备份导入临时库 → 用 mysqlbinlog 把备份时刻之后到误操作前的 binlog 重放 → 校验后切换。只想恢复少数被误删的行，可用 row 格式 binlog 反向解析（flashback）生成补偿 SQL。操作前务必备份当前状态，并在临时库验证。',
    [[['binlog 只记录变更，不记录全量。', '必须搭配全量备份。'], '没有基础快照就无法重放增量。备份周期决定了最多要重放的量，也决定恢复时长。'],
     [['position 或 gtid 二选一要统一。', '混用容易错位。'], '确定使用 GTID 后全程用 gtid_executed 定位，比 position 更不容易出错。']],
    1.2,
    [['Bash', 'mysqlbinlog --start-datetime="2026-01-03 14:00:00" --stop-datetime="2026-01-03 14:10:00" /var/lib/mysql/binlog.000042 > /tmp/replay.sql', '12K'], ['Bash', 'mysql -e "SELECT @@binlog_format, @@gtid_mode"', 'ROW\tON'], ['Bash', 'mysqlbinlog -v --flashback /tmp/binlog.000042 | grep "DELETE FROM" | head -3', 'INSERT INTO `app`.`orders` SET ...']],
    [['runbooks/pitr.md', 'md', `# 时间点恢复

1. 停止写入或冻结相关表
2. 全量备份导入临时实例
3. 确定事故时刻：
   SHOW BINARY LOGS;
   SHOW binlog events IN 'binlog.000042';
4. 重放到事故前一刻
   mysqlbinlog --stop-datetime="..." binlog.* | mysql tmp
5. 数据校验（行数、关键字段）
6. 切换或导出补偿 SQL
7. 复盘：补充权限与审批流程

## 前提
- binlog_format=ROW
- expire_logs_days / binlog_expire_logs_seconds 保留足够
- 定期演练
`]]],

  ['ops-db-backup-encryption', '备份加密与密钥', ['备份加密', 'gpg 加密备份', '备份密钥保管', '传输加密', '落盘加密'],
    ['数据库备份要加密吗', 'gpg 加密备份命令', '备份密钥存哪里', '传输过程加密', '磁盘加密怎么做'],
    ['备份等于一份明文数据库，必须当敏感数据对待。', '加密与密钥管理要一起设计。', '密钥丢失等于备份丢失。'],
    '用 gpg --encrypt --recipient backup-key 对归档加密，或使用支持服务端加密的对象存储。密钥与密码放专用密码库，权限最小化，并打印一份离线备份的恢复密钥封存。加密会增加 CPU 开销，大库可先压缩再加密（压缩后再加密效果更好，因为密文不可压）。',
    [[['密钥和备份放一起等于没加密。', '密钥必须分离。'], '把私钥放在独立的密钥管理服务或离线介质，备份盘被盗时数据才不会泄露。'],
     [['加密后无法验证内容完整性。', '同时做签名与哈希。'], 'gpg 支持签名输出，或对解密后的归档做 sha256 校验，确保传输与存储没被篡改。']],
    1.1,
    [['Bash', 'gpg --list-keys | grep backup', 'pub ed25519 2026-01-01 [SC]  backup@example.com'], ['Bash', 'gpg --encrypt --recipient backup --output db.sql.gz.gpg db.sql.gz', 'encrypted 42M'], ['Bash', 'sha256sum db.sql.gz', '9f2c...  db.sql.gz'], ['Bash', 'gpg --decrypt db.sql.gz.gpg | gunzip | mysql staging_db', 'restored']],
    [['scripts/backup-encrypt.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail
SRC="\${1:?usage: backup-encrypt.sh FILE}"
RECIPIENT="\${BACKUP_RECIPIENT:-backup@example.com}"

gpg --batch --yes --trust-model always \\
    --encrypt --recipient "$RECIPIENT" \\
    --output "$SRC.gpg" "$SRC"

sha256sum "$SRC" > "$SRC.sha256"
gpg --clearsign --output "$SRC.sha256.sig" "$SRC.sha256"

ls -lh "$SRC.gpg" "$SRC.sha256" "$SRC.sha256.sig"
`]]],

  ['ops-db-backup-verify', '备份可恢复性校验', ['备份校验', '还原演练', '备份完整性', '恢复测试', '备份是否可用'],
    ['怎么证明备份能恢复', '多久做一次恢复演练', '备份文件损坏怎么发现', '自动化验证备份', '演练会不会影响生产'],
    ['备份的价值只在恢复成功那一刻体现。', '校验要自动化，人工抽查不可靠。', '演练必须在影子环境，不影响生产。'],
    '备份完成后自动做三重校验：压缩包完整性（gzip -t / tar -tzf）、关键表行数与哈希、以及可导入性（导入临时库后执行核心查询）。把恢复时长也记下来，作为 RTO 依据。每季度做一次全流程演练，保留记录并复盘瓶颈。',
    [[['只检查文件存在与大小。', '不做导入验证。'], '文件损坏、权限错误、导出中断都可能产生看似正常的备份。真实导入一次才发现问题。'],
     [['演练环境与生产差异导致恢复失败。', '环境对齐。'], '版本、字符集、扩展插件、磁盘规格都会影响恢复。演练环境应与生产同构。']],
    1.2,
    [['Write', 'scripts/verify-backups.sh', '写入 26 行'], ['Bash', 'bash scripts/verify-backups.sh /backup/mysql/db-20260103.sql.gz', 'gzip ok\nimport ok tables=214 rows=42031\nchecksum match'], ['Bash', 'bash scripts/verify-backups.sh /backup/postgres/base-20260103', 'tar ok\npg_verifybackup: no errors']],
    [['scripts/verify-backups.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail
FILE="\${1:?usage: verify-backups.sh FILE}"

case "$FILE" in
  *.sql.gz)
    gzip -t "$FILE" || { echo "gzip corrupt"; exit 1; }
    TMP=verify_$$
    mysql -e "CREATE DATABASE $TMP"
    zcat "$FILE" | mysql "$TMP"
    n=$(mysql -N -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='$TMP'")
    echo "import ok tables=$n"
    mysql -e "DROP DATABASE $TMP"
    ;;
  *)
    echo "unknown format"; exit 2 ;;
esac
`]]],

  ['ops-db-replica-lag-alert', '主从延迟监控', ['主从延迟', '复制延迟', 'seconds_behind', '只读库延迟', '延迟告警'],
    ['mysql 主从延迟怎么监控', '只读库数据不一致', 'seconds_behind_master 偏高', '复制线程挂了', '延迟告警阈值'],
    ['从库延迟会直接影响读取一致性。', '先看 IO/SQL 线程状态，再判断原因。', '长事务与大批量写入是常见来源。'],
    '监控 Seconds_Behind_Master（MySQL）或 pg_stat_replication 的 replay_lag。区分是网络、IO 线程还是 SQL 线程慢：SHOW REPLICA STATUS 看各延迟字段。临时提高从库并行复制线程数可缓解，根因是减少大事务与热点行更新。延迟超阈值时把读流量切回主库或降级。',
    [[['Seconds_Behind_Master 是估算值，可能失真。', '结合 binlog 位点差。'], '用主库 CURRENT_LOG_POS 与从库 Exec_Master_Log_Pos 比较更准确，尤其 IO 线程正常但 SQL 线程等待时。'],
     [['提升并行复制不一定线性改善。', '按负载模式调优。'], 'writeset 并行对高冲突场景收益有限。先看主库事务大小与冲突分布，再决定参数。']],
    1.1,
    [['Bash', 'mysql -e "SHOW REPLICA STATUS\\G" | grep -E "Seconds_Behind_Master|Replica_IO_Running|Replica_SQL_Running"', 'Seconds_Behind_Master: 1842\nReplica_IO_Running: Yes\nReplica_SQL_Running: Yes'], ['Bash', 'mysql -e "SHOW PROCESSLIST" | grep -c Binlog', '0'], ['Write', 'promrules/repl.yml', '写入 16 行'], ['Bash', 'promtool check rules promrules/repl.yml', 'SUCCESS']],
    [['promrules/repl.yml', 'yaml', `groups:
  - name: replication
    interval: 15s
    rules:
      - alert: MysqlReplicaLagWarn
        expr: mysql_slave_status_seconds_behind_master > 30
        for: 2m
        labels:
          severity: warning
      - alert: MysqlReplicaLagCrit
        expr: mysql_slave_status_seconds_behind_master > 300
        for: 5m
        labels:
          severity: critical
      - alert: MysqlReplicaDown
        expr: mysql_slave_status_slave_io_running == 0
          or mysql_slave_status_slave_sql_running == 0
        for: 1m
        labels:
          severity: critical
`]]],

  ['ops-db-deadlock-hunt', '死锁排查', ['死锁排查', 'innodb 死锁', '锁等待', 'show engine innodb status', '事务冲突'],
    ['mysql 报 deadlock 怎么查', 'innodb 死锁日志在哪看', '锁等待超时怎么办', '两个事务互相等', '怎么减少死锁'],
    ['死锁日志会保留最近一次的详细信息。', '关键是看两个事务各自持有与等待什么锁。', '应用侧要主动重试，而不是一味消除死锁。'],
    'SHOW ENGINE INNODB STATUS 的 LATEST DETECTED DEADLOCK 段给出两个事务的 SQL 与锁信息；也可开 innodb_print_all_deadlocks 输出到错误日志。减少死锁靠固定访问顺序、缩小事务、加合适索引降低锁范围。对于偶发死锁，捕获异常后自动重试同一事务 1~2 次。',
    [[['死锁无法完全避免，也不该追求零死锁。', '要有重试机制。'], 'InnoDB 会主动牺牲一个事务打破循环。业务层捕获 1213 错误并指数退避重试，比强行串行化更合理。'],
     [['锁等待超时不一定是死锁。', '可能是长事务占着锁。'], '用 performance_schema.data_lock_waits 与 information_schema.innodb_trx 找出持锁事务，针对性优化。']],
    1.1,
    [['Bash', 'mysql -e "SHOW ENGINE INNODB STATUS\\G" | sed -n "/LATEST DETECTED DEADLOCK/,/WE ROLL BACK/p" | head -30', '*** (1) TRANSACTION: TRX 42123, ACTIVE\n*** (1) WAITING FOR LOCK\n*** (2) TRANSACTION: TRX 42124\n*** WE ROLL BACK TRANSACTION (1)'], ['Bash', 'mysql -e "SELECT * FROM performance_schema.data_lock_waits LIMIT 3\\G"', 'waiting_pid: 823 requesting_lock_id: ...'], ['Bash', 'mysql -e "SET GLOBAL innodb_print_all_deadlocks=ON"', 'Query OK']],
    [['src/retry.ts', 'ts', `const RETRY_CODES = new Set(['ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT']);

export async function withRetry<T>(
  fn: () => Promise<T>,
  times = 2,
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= times; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err as { errno?: number; code?: string };
      const retryable =
        lastErr.code != null && RETRY_CODES.has(lastErr.code);
      if (!retryable || attempt === times) break;
      const delay = Math.min(200 * 2 ** attempt, 2000);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw lastErr;
}
`]]],
  // ---------------- 缓存策略 ----------------
  ['ops-cache-redis-eviction', 'Redis 淘汰策略', ['redis 淘汰策略', 'redis maxmemory-policy', '内存满了 redis', 'lru lfu', '键过期策略'],
    ['redis 内存满了会怎样', 'maxmemory-policy 选哪个', 'allkeys-lru 和 volatile-lru', '过期键什么时候删', 'redis 内存占用怎么控制'],
    ['不设 maxmemory 的 Redis 会拖垮整机。', '策略决定超限时丢哪些键。', '过期删除是惰性与定期结合的。'],
    '设置 maxmemory 与 maxmemory-policy。缓存场景常用 allkeys-lru，需要保留部分键用 volatile-lru（但要保证这些键都设了 TTL）。Redis 4.0+ 的 LFU 在访问分布不均时更优。键过期采用惰性删除加周期性采样，所以内存回收有延迟，要给足余量。',
    [[['只给部分键设 TTL 时选 volatile-* 可能无键可淘汰。', '策略要与数据特征匹配。'], 'volatile-lru 只在有过期时间的键里挑选。若这类键为空，内存达到上限后写操作会报 OOM，等价于 allkeys 不存在的情况。'],
     [['allkeys-lru 可能误删核心数据。', '重要数据放独立实例。'], '把登录态、库存计数与缓存分成不同 Redis 实例，避免缓存淘汰冲击关键数据。']],
    1.1,
    [['Bash', 'redis-cli config get maxmemory-policy', '1) "maxmemory-policy"\n2) "noeviction"'], ['Bash', 'redis-cli config set maxmemory 2gb && redis-cli config set maxmemory-policy allkeys-lru', 'OK'], ['Bash', 'redis-cli info memory | grep -E "used_memory_human|maxmemory_human"', 'used_memory_human:1.62G\nmaxmemory_human:2.00G'], ['Bash', 'redis-cli info stats | grep expired_keys', 'expired_keys:184023']],
    [['redis/cache.conf', 'ini', `maxmemory 2gb
maxmemory-policy allkeys-lru
maxmemory-samples 5

# 过期键依赖惰性 + 定期采样，监控 evicted_keys / expired_keys
# 缓存键统一带 TTL，避免出现永不过期的脏键
`]]],

  ['ops-cache-redis-persistence-choice', 'Redis 持久化选型', ['redis 持久化选型', 'rdb 和 aof', '持久化方案对比', '数据安全', '恢复速度'],
    ['rdb 和 aof 哪个更好', 'redis 数据会丢吗', '混合持久化怎么开', 'fork 卡顿怎么办', 'redis 备份策略'],
    ['RDB 快但丢得多，AOF 安全但体积大、恢复慢。', '生产常用 AOF+RDB 混合。', '持久化与备份是两件事，都要做。'],
    'AOF everysec 最多丢 1 秒；RDB 丢整个快照间隔。Redis 4.0 起 aof-use-rdb-preamble yes 让 AOF 重写时先写 RDB 前缀，兼具两者优点。fork 卡顿可通过降低单实例内存、错峰重写缓解。无论选哪种，都必须额外做物理备份与恢复演练。',
    [[['持久化配置正确不等于数据一定不丢。', '磁盘故障仍需备份。'], 'AOF/RDB 都在同一块盘上，硬件损坏会一起没了。异地备份与实例冗余才解决灾难恢复。'],
     [['AOF 文件过大导致重写时间长。', '监控 auto-aof-rewrite。'], '体积暴涨常因某段时间写命令激增。观察瞬时写速率，避免重写与业务高峰重叠。']],
    1,
    [['Bash', 'redis-cli info persistence | grep -E "aof_enabled|rdb_last_bgsave_status|aof_last_write_status"', 'aof_enabled:1\nrdb_last_bgsave_status:ok\naof_last_write_status:ok'], ['Bash', 'redis-cli config get appendfsync', '1) "appendfsync"\n2) "everysec"'], ['Bash', 'ls -lh /var/lib/redis/', 'appendonly.aof  340M\ndump.rdb  900M']],
    [['redis/persistence.conf', 'ini', `appendonly yes
appendfsync everysec
aof-use-rdb-preamble yes
auto-aof-rewrite-percentage 100
auto-aof-rewrite-min-size 128mb
save 900 1
save 300 10
rdbcompression yes
`]]],

  ['ops-cache-browser-version-key', '浏览器缓存刷新', ['浏览器缓存 key', 'cache busting', '文件名 hash', 'index.html 缓存', '静态资源版本化'],
    ['发布后用户看到的还是旧页面', '怎么强制刷新静态资源', 'webpack 文件名 hash', 'index.html 应该设什么缓存头', 'css 改了没生效'],
    ['HTML 必须短缓存，资源文件用长缓存加文件名指纹。', 'hash 变了 URL 就变，缓存自然失效。', '改文件名比刷新 CDN 更可靠。'],
    '构建产物加内容 hash：app.a1b2c3.js，html 里引用新名字。Nginx 对带 hash 的资源设 Cache-Control: public, max-age=31536000, immutable；index.html 设 no-cache 或短 max-age 并总是回源校验。这样发布既能让用户立即拿到新页面，又不浪费带宽。',
    [[['所有资源都用长缓存会导致发布后旧资源长期存在。', '依赖文件名变化。'], '如果文件名不变，长缓存就是灾难。构建工具要确保内容变化必然改变文件名。'],
     [['CDN 与浏览器双层缓存都要处理。', '发布流程串起来。'], '即使浏览器重新请求，CDN 仍可能命中旧副本。发布后主动刷新 CDN 或依赖版本化 URL。']],
    1.1,
    [['Read', 'webpack.config.js', '读取 12 行'], ['Write', 'webpack.config.js', '写入 22 行'], ['Bash', 'npm run build', 'dist/app.a1b2c3.js  182.4 kB\ndist/index.html  1.2 kB'], ['Bash', 'curl -sI https://cdn.example.com/app.a1b2c3.js | grep -i "cache-control"', 'cache-control: public, max-age=31536000, immutable']],
    [['webpack.config.js', 'js', `const path = require('path');

module.exports = {
  mode: 'production',
  entry: './src/index.js',
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: '[name].[contenthash:8].js',
    clean: true,
  },
  optimization: {
    splitChunks: {
      chunks: 'all',
      name: 'vendor',
    },
    runtimeChunk: { name: 'runtime' },
  },
  module: {
    rules: [
      { test: /\\.css$/, use: ['style-loader', 'css-loader'] },
    ],
  },
};
`]]],

  ['ops-cache-cdn-edge-rule', 'CDN 缓存规则', ['cdn 边缘缓存规则', 'cdn 缓存时间', '回源规则', '绕过 cdn 缓存', '边缘节点'],
    ['cdn 缓存策略怎么设', 'api 接口要走缓存吗', '怎么让某些路径不缓存', 'cdn 回源怎么判断', '缓存命中率低怎么优化'],
    ['静态资源长缓存，动态接口默认不缓存。', '用 URL 参数与 Cookie 决定缓存键时要谨慎。', '命中率低说明大量请求没落到缓存。'],
    '按路径与后缀配置：图片视频一年，JS/CSS 一年，HTML 不缓存，API 不缓存或短时间缓存。避免把用户标识放进 URL 导致缓存键爆炸。开启回源跟随、Range 回源与 Gzip/Brotli 压缩。监控命中率、回源带宽与错误率，命中率低于 80% 需要复查规则。',
    [[['URL 带随机 query 会让缓存全部失效。', '把 version 参数做成正规维度。'], '?_t=时间戳 这种调试参数会让每次都回源。规范化缓存键，去掉无意义参数。'],
     [['Cookie 会参与部分 CDN 的缓存键。', '静态域名尽量不带 Cookie。'], '带会话 Cookie 的响应往往不被缓存或产生大量变体。静态资源放独立域名最干净。']],
    1,
    [['Write', 'nginx/conf.d/static.conf', '写入 22 行'], ['Bash', 'curl -sI https://cdn.example.com/a.js | grep -i "x-cache\\|age\\|cache-control"', 'x-cache: HIT\nage: 8123\ncache-control: public, max-age=31536000'], ['Bash', 'curl -s "https://api.cdn.example.com/report?days=7" | jq ".hit_rate"', '0.87']],
    [['nginx/conf.d/static.conf', 'nginx', `location ~* \\.(js|css)$ {
    expires 1y;
    add_header Cache-Control "public, immutable";
}

location ~* \\.(png|jpg|jpeg|gif|webp|svg|woff2)$ {
    expires 1y;
    add_header Cache-Control "public, immutable";
}

location = /index.html {
    add_header Cache-Control "no-cache, must-revalidate";
    add_header ETag "";
}

location ^~ /api/ {
    add_header Cache-Control "no-store";
}
`]]],

  ['ops-cache-memcached-hash', '一致性哈希与集群', ['哈希环分片', 'memcached 集群', '节点增减', '缓存分布', 'hash 环'],
    ['memcached 多节点怎么分配 key', '加一台缓存机会怎样', '一致性哈希解决什么问题', '缓存雪崩和节点扩容', '客户端怎么连多个 memcached'],
    ['普通取模在节点变化时会大范围失效。', '一致性哈希把影响限制在相邻区间。', '虚拟节点能改善分布均匀性。'],
    '客户端内置一致性哈希时，加减节点只影响环上相邻键。使用 libmemcached 的 consistent 分发，并配置足够 virtual nodes。分片策略与本地缓存要分开：本地缓存解决单热点，分布式缓存解决容量。扩缩容前预热新节点，避免冷启动击穿。',
    [[['节点数太少时一致性哈希仍会明显倾斜。', '加虚拟节点。'], 'memcached 官方客户端默认 160 个虚拟节点/节点，分布会更平滑。'],
     [['扩容后命中率会暂时下降。', '预热。'], '提前把热点 key 灌入新节点，或分阶段引流，避免瞬间回源压垮数据库。']],
    1,
    [['Bash', 'telnet 127.0.0.1 11211 < /dev/null | head -2', 'Connected'], ['Write', 'docker-compose.memcached.yml', '写入 16 行'], ['Bash', 'stats() { printf "stats\\r\\nquit\\r\\n" | nc 127.0.0.1 11211; }; stats | grep curr_items', 'STAT curr_items 40231']],
    [['docker-compose.memcached.yml', 'yaml', `services:
  mc1:
    image: memcached:1.6-alpine
    command: ["-m", "512", "-I", "4m", "-o", "modern"]
    ports: ["11211:11211"]
  mc2:
    image: memcached:1.6-alpine
    command: ["-m", "512", "-I", "4m", "-o", "modern"]
    ports: ["11212:11211"]
  mc3:
    image: memcached:1.6-alpine
    command: ["-m", "512", "-I", "4m", "-o", "modern"]
    ports: ["11213:11211"]
`]]],

  ['ops-cache-local-ttl', '本地缓存 TTL 设计', ['本地缓存 ttl', 'guava cache', '内存缓存过期', 'caffeine', '多级缓存'],
    ['本地缓存怎么设过期', 'caffeine 配置示例', '多级缓存怎么组合', '本地缓存会导致数据不一致吗', '缓存最大条目怎么定'],
    ['本地缓存最快但有一致性代价。', 'TTL 与最大条目要同时约束。', '高频小对象适合本地，大对象交给 Redis。'],
    '用 Caffeine 配 maximumSize 与 expireAfterWrite，写少读多用 expireAfterAccess。配合 Redis 做二级缓存时，用消息或版本号广播失效，避免各节点旧数据残留。给每个缓存定义清晰的命名空间与监控指标（命中率、加载耗时、驱逐数）。本地缓存故障不应阻塞请求，异常回落到分布式缓存。',
    [[['两级缓存之间的失效传播延迟会造成短时不一致。', '接受最终一致或加版本号。'], '支付、库存等强一致场景不要依赖本地缓存，直接走权威存储。'],
     [['缓存加载耗时集中在某个 key。', '用异步刷新。'], 'Caffeine 的 refreshAfterWrite 可在过期前异步重载，避免请求线程承担回源成本。']],
    1,
    [['Write', 'src/localCache.ts', '写入 24 行'], ['Bash', 'npm test cache', '✓ hit rate 0.93 (12ms)'], ['Bash', 'curl -s localhost:3000/metrics | grep local_cache', 'local_cache_hits_total{cache="dict"} 8231\nlocal_cache_evictions_total{cache="dict"} 41']],
    [['src/localCache.ts', 'ts', `import { LRUCache } from 'lru-cache';

type Options = {
  ttl: number;
  max: number;
};

export class LocalCache<K extends string, V> {
  private readonly store = new LRUCache<K, V>({
    max: 0,
    ttl: 0,
  });

  constructor(private readonly opts: Options) {
    this.store = new LRUCache<K, V>({
      max: opts.max,
      ttl: opts.ttl,
      allowStale: false,
    });
  }

  get(key: K): V | undefined {
    return this.store.get(key);
  }

  set(key: K, value: V): void {
    this.store.set(key, value);
  }

  clear(): void {
    this.store.clear();
  }

  get size(): number {
    return this.store.size;
  }
}
`]]],

  ['ops-cache-aside-code', '旁路缓存实现', ['cache aside 实现', '旁路缓存代码', '缓存读写顺序', '先更新库再删缓存', '缓存注解'],
    ['cache aside 模式怎么写', '先删缓存还是先更新数据库', '读的时候怎么回填', '用注解做缓存要注意什么', '缓存回写失败怎么办'],
    ['Cache Aside 是最常用的模式：读时回填，写后失效。', '先更新库再删缓存对一致性更友好。', '删缓存失败要有兜底（TTL 或重试）。'],
    '读流程：先查缓存，未命中则读库并写入缓存，之后返回。写流程：更新数据库，再删除对应缓存键，而不是更新缓存。删失败可依靠 TTL 自然过期，或用消息队列异步重试。不要对写多读少或一致性要求极高的数据套缓存。',
    [[['更新缓存而不是删除会产生脏数据窗口。', '删除让下次读重建。'], '并发写时更新顺序难以保证。删除策略简单可靠，代价只是下一次读未命中。'],
     [['缓存与库不在同一事务里。', '接受短暂不一致。'], '写完库、删缓存之间服务崩溃，会留下旧缓存直到 TTL。把 TTL 设短可以降低影响。']],
    1.1,
    [['Write', 'src/userCache.ts', '写入 30 行'], ['Bash', 'npm test', '✓ should refill after delete (8ms)'], ['Bash', 'redis-cli --scan --pattern "user:*" | wc -l', '1024']],
    [['src/userCache.ts', 'ts', `import { createHash } from 'node:crypto';

const PREFIX = 'user';

function keyOf(id: string): string {
  return \`\${PREFIX}:\${createHash('sha1').update(id).digest('hex').slice(0, 12)}\`;
}

export class UserCache {
  constructor(private readonly redis: any, private readonly repo: any) {}

  async findById(id: string) {
    const key = keyOf(id);
    const cached = await this.redis.get(key);
    if (cached) return JSON.parse(cached);

    const user = await this.repo.findById(id);
    if (user) {
      await this.redis.set(key, JSON.stringify(user), 'EX', 600);
    }
    return user;
  }

  async save(user: any) {
    await this.repo.save(user);
    await this.redis.del(keyOf(user.id));
  }
}
`]]],

  ['ops-cache-penetration-guard', '缓存穿透防护', ['不存在键回源防护', '空值缓存', '布隆过滤器', '不存在键', '防穿透方案'],
    ['大量查询不存在的 key 打到数据库', '缓存穿透怎么办', '布隆过滤器怎么用', '空对象缓存有什么坑', '恶意构造 id 攻击'],
    ['穿透指每次都绕过缓存直达后端。', '空值缓存简单但会占内存。', '布隆过滤器适合量大且可容忍误判。'],
    '两层防护：对查不到的 key 写空值并设较短 TTL（如 30~60 秒），同时对合法 ID 建立布隆过滤器做前置拦截。互斥锁也能防止同一热点 key 并发回源。对明显非法的参数（超长 ID、越权访问）在入口就拒绝。注意空值 TTL 不能太长，否则新数据写入后短时间看不到。',
    [[['空值缓存把攻击者随机 key 也变成了"有效"缓存。', '控制 TTL 并加限流。'], '随机 key 数量大时空值缓存会占用内存。配合布隆过滤器与网关限流更稳。'],
     [['布隆过滤器有误判，但不会漏判。', '误判只是多查一次库。'], '它说"存在"可能假阳性，说"不存在"则一定不存在。这个方向正好适合拦截。']],
    1.2,
    [['Write', 'src/penetration-guard.ts', '写入 28 行'], ['Bash', 'npm test', '✓ blocks missing id (3ms)'], ['Bash', 'redis-cli info stats | grep keyspace_misses', 'keyspace_misses:182310'], ['Bash', 'ab -n 2000 -c 20 http://localhost:3000/api/u/notexist', 'Failed requests: 0']],
    [['src/penetration-guard.ts', 'ts', `const NULL_TTL_SECONDS = 60;

export class PenetrationGuard {
  constructor(
    private readonly redis: any,
    private readonly load: (id: string) => Promise<any>,
  ) {}

  async get(id: string) {
    if (!id || id.length > 64) {
      throw new Error('invalid id');
    }

    const raw = await this.redis.get(id);
    if (raw === '__NULL__') return null;
    if (raw) return JSON.parse(raw);

    const value = await this.load(id);
    if (value === null || value === undefined) {
      await this.redis.set(id, '__NULL__', 'EX', NULL_TTL_SECONDS);
      return null;
    }
    await this.redis.set(id, JSON.stringify(value), 'EX', 600);
    return value;
  }
}
`]]],

  ['ops-cache-avalanche-stagger', '缓存雪崩预防', ['缓存雪崩', '过期时间错峰', '随机 ttl', '热点键失效', '高并发缓存失效'],
    ['缓存同一时间失效会怎样', 'TTL 加随机值怎么做', '热点 key 怎么保护', '缓存挂了请求全打到数据库', '限流降级怎么配'],
    ['同时失效会让数据库瞬间被打爆。', 'TTL 随机化是最简单有效的手段。', '热点 key 用互斥重建或逻辑过期。'],
    '给 TTL 加基础值 + 随机偏移（如 600 ± 60 秒）。热点 key 用 singleflight/互斥锁，保证同一时刻只有一个请求回源，其余等待或返回旧值。缓存整体不可用时，用熔断与限流保护数据库，并启用降级数据。多级缓存（本地+Redis）能吸收一部分故障。',
    [[['所有请求同时等待同一 key 会造成超时放大。', '等待要有上限。'], 'mutex 只允许一个回源，但等待者要设超时并给出降级结果，避免连锁超时。'],
     [['随机 TTL 范围太小等于没有错峰。', '按缓存规模估算。'], '100 万个键同时落在 600 秒窗口内仍可能瞬时压满。把偏移拉到基础 TTL 的 10%~20%。']],
    1.2,
    [['Write', 'src/ttl.ts', '写入 14 行'], ['Bash', 'npm test', '✓ ttl spread within expected range'], ['Bash', 'for i in 1 2 3 4 5; do redis-cli ttl "item:$i"; done', '547\n612\n598\n573\n621']],
    [['src/ttl.ts', 'ts', `export function jitterTtl(baseSeconds: number, ratio = 0.1): number {
  if (baseSeconds <= 0) throw new Error('base must be positive');
  const span = Math.max(1, Math.floor(baseSeconds * ratio));
  const offset = Math.floor(Math.random() * (span * 2 + 1)) - span;
  return Math.max(1, baseSeconds + offset);
}

export const BASE_TTL = {
  user: 600,
  dict: 3600,
  feed: 300,
} as const;
`]]],
  // ---------------- Android / iOS 打包基础 ----------------
  ['ops-android-apk-release', 'Android 正式包构建', ['apk 打包', 'android release 构建', '签名打包', 'assembleRelease', 'gradle 打包'],
    ['怎么打一个 apk', 'android 正式包和调试包区别', 'gradle assembleRelease 失败', '构建变体 flavor 怎么配', '发布前要检查什么'],
    ['release 包要做签名、混淆与体积优化。', '用 productFlavor 区分渠道与环境。', '构建前先 clean 并固定依赖版本。'],
    './gradlew clean assembleRelease 产出 unsigned APK，再用签名配置生成正式包。把签名信息从 build.gradle 抽到 gradle.properties 或环境变量。用 gradlew signingReport 核对指纹，用 bundletool/apkanalyzer 检查最终体积与组成。CI 上建议同时打 debug 与 release，产物归档带版本号与提交号。',
    [[['本地能出包但 CI 失败多为缓存或 JDK 版本差异。', '对齐环境。'], '锁定 Gradle Wrapper 与 JDK 版本，CI 镜像固定 tag，避免"我这能跑"。'],
     [['直接改 build.gradle 明文写密钥很危险。', '走环境变量或加密属性。'], 'keystore 与密码放 CI 的 secret 或独立文件，权限收紧且不进仓库。']],
    1,
    [['Bash', './gradlew clean assembleRelease', '> Task :app:assembleRelease\nBUILD SUCCESSFUL in 2m 12s'], ['Bash', 'ls -lh app/build/outputs/apk/release/', '-rw-r--r-- 1 c 190M 18.4M app-release.apk'], ['Bash', './gradlew signingReport | grep -A3 "Variant: release"', 'Variant: release\nConfig: release\nMD5: 9f:2c:..'], ['Bash', 'apkanalyzer apk summary app-release.apk', 'APK size: 18.4 MB']],
    [['app/build.gradle.kts', 'kotlin', `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.example.app"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.example.app"
        minSdk = 24
        targetSdk = 34
        versionCode = System.getenv("VERSION_CODE")?.toInt() ?: 1
        versionName = "1.2.3"
    }

    signingConfigs {
        create("release") {
            storeFile = rootProject.file(System.getenv("KEYSTORE_PATH") ?: "keys/release.jks")
            storePassword = System.getenv("KEYSTORE_PASSWORD")
            keyAlias = System.getenv("KEY_ALIAS")
            keyPassword = System.getenv("KEY_PASSWORD")
        }
    }

    buildTypes {
        getByName("release") {
            signingConfig = signingConfigs.getByName("release")
            isMinifyEnabled = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }
}
`]]],

  ['ops-android-keystore-sign', 'Keystore 签名管理', ['keystore 签名', '签名配置', 'keyalias', '签名文件丢失', '应用签名 v2'],
    ['keystore 怎么用', 'keyalias 是什么', 'keystore 丢了还能更新应用吗', 'v1 v2 签名方案', '签名过期怎么办'],
    ['Keystore 是应用身份，丢失就无法再发布更新。', '必须多份离线备份并严格控权。', '签名方案至少启用 v2/v3。'],
    '生成：keytool -genkeypair -v -keystore release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias app。build.gradle 中引用 storeFile/storePassword/keyAlias/keyPassword。密码不要进仓库，通过环境变量或加密文件注入。丢失 keystore 时 Google Play 可通过 Play App Signing 重置密钥；未启用则只能改包名重新上架。',
    [[['换了新电脑打包提示密钥不匹配。', '核对 alias 与库文件。'], '常见是用了调试 keystore 或 alias 拼写不同。用 keytool -list -v 确认 SHA-1/SHA-256 与后台登记一致。'],
     [['只启用 v1 在 Android 11+ 会被拒绝。', '确保 v2/v3 生效。'], '查看 apksigner verify --print-certs 与 schemes 输出，确认 v2 scheme 已勾选。']],
    1.1,
    [['Bash', 'keytool -genkeypair -v -keystore release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias app', 'Generating 2,048 bit RSA key pair'], ['Bash', 'keytool -list -v -keystore release.jks | grep -E "Alias name|SHA256"', 'Alias name: app\nSHA256: AB:CD:...'], ['Bash', 'apksigner verify --verbose --print-certs app-release.apk | grep -i "scheme"', 'Verifies\nv1 true, v2 true, v3 true'], ['Bash', 'unzip -p app-release.apk META-INF/*.RSA > cert.der && openssl pkcs7 -inform DER -in cert.der -print_certs | openssl x509 -noout -subject', 'subject=CN=Example']],
    [['scripts/gen-keystore.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail
OUT="\${1:-release.jks}"
ALIAS="\${2:-app}"

umask 077
keytool -genkeypair \\
  -keystore "$OUT" \\
  -keyalg RSA -keysize 2048 -validity 10000 \\
  -alias "$ALIAS" \\
  -storepass "$KS_PASS" -keypass "$KS_PASS" \\
  -dname "CN=Example, OU=Mobile, O=Example, L=NA, ST=NA, C=CN"

chmod 600 "$OUT"
keytool -list -v -keystore "$OUT" -storepass "$KS_PASS" | head -12
`]]],

  ['ops-android-abi-split', '按 ABI 分包', ['abi 分包', 'splits abi', 'arm64 x86 包', '减小 apk 体积', 'abiFilters'],
    ['apk 里包含了所有架构的 so', '怎么按 cpu 架构分包', 'arm64 和 armeabi-v7a', 'abiFilters 作用', '只发 arm64 会有什么问题'],
    ['每个 ABI 的 native 库都会显著增大安装包。', '按 ABI 拆包或改用 AAB 让应用商店分发。', '保留 arm64-v8a 覆盖绝大多数现代设备。'],
    '在 android 块加 splits { abi { reset(); enable true; universalApk true } }，或直接用 AAB 由 Play 按设备下发。只打包 arm64-v8a 会让老设备无法安装，除非确认用户群不含 32 位。用 apkanalyzer 对比各变体体积，同时验证没有引用被裁掉的库。',
    [[['ABI 拆包后要分别上传并保证 versionCode 唯一。', '用 applicationIdSuffix 区分。'], '部分商店要求同一 release 内 variant 的 versionCode 不冲突。用 outputFileName 与 versionCode 映射管理。'],
     [['裁掉 ABI 会导致特定机型崩溃或无法启动。', '灰度验证崩溃率。'], '先在少量设备上验证目标架构覆盖，观察 ANR 与 native crash 指标。']],
    1,
    [['Bash', './gradlew assembleRelease', 'Built arm64-v8a-release 14.2MB\nBuilt armeabi-v7a-release 11.8MB'], ['Bash', 'adb shell getprop ro.product.cpu.abi', 'arm64-v8a'], ['Bash', 'for f in app/build/outputs/apk/*/*apk; do echo "$f $(du -h $f | cut -f1)"; done', 'universalRelease/app-universal-release.apk 28.4M']],
    [['app/splits.gradle.kts', 'kotlin', `android {
    splits {
        abi {
            isEnable = true
            reset()
            include("arm64-v8a", "armeabi-v7a", "x86_64")
            isUniversalApk = true
        }
    }
}

androidComponents {
    onVariants(selector().all()) { variant ->
        variant.outputs.forEach { out ->
            val abi = out.filters.firstOrNull { it.identifier == "abi" }?.identifier
            if (abi != null) {
                out.versionCode.set((out.versionCode.get() ?: 1) * 10 + abiIndex(abi))
            }
        }
    }
}

fun abiIndex(name: String): Int = when (name) {
    "armeabi-v7a" -> 1
    "arm64-v8a" -> 2
    "x86_64" -> 3
    else -> 0
}
`]]],

  ['ops-android-proguard-rules', '混淆规则与排错', ['proguard 混淆规则', 'keep 规则', '混淆后崩溃', 'mapping 文件', 'release 包体积'],
    ['release 包崩了要不要关混淆', 'proguard keep 怎么写', '混淆后怎么还原堆栈', 'mapping.txt 怎么用', 'minify 开启后功能异常'],
    ['混淆是 release 包的常见回归来源。', '反射、JNI、序列化最容易误伤。', '每次发版都要归档 mapping.txt。'],
    'proguard-android-optimize.txt 作为基线，针对反射调用的类加 -keep class com.example.model.** { *; }，JNI 方法用 -keepclasseswithmembernames。开启 minify 后在 release 构建上跑完整回归。崩溃堆栈用 retrace 或 mapping.txt 还原。每次发布的 mapping 与 APK 一一对应归档。',
    [[['只开 minify 不开资源压缩效果有限。', '同时用 shrinkResources。'], '配合 resConfigs 裁剪无用语言与密度资源，体积下降更明显。'],
     [['R8 与 ProGuard 规则语法兼容但行为有差异。', '以实测为准。'], 'AAR 自带 consumer proguard 文件会自动合并，注意别被默认规则"过度保护"导致混淆不足。']],
    1.1,
    [['Bash', 'retrace mapping.txt crash_raw.txt', 'com.example.order.PayService.onCreate(PayService.java:88)'], ['Write', 'app/proguard-rules.pro', '写入 20 行'], ['Bash', 'adb logcat -d | grep -A10 "FATAL EXCEPTION"', 'java.lang.NoSuchMethodError: retrofit2.Call.enqueue']],
    [['app/proguard-rules.pro', 'txt', `# Retrofit / OkHttp
-keepattributes Signature, *Annotation*
-dontwarn okio.**
-dontwarn retrofit2.**
-keep class retrofit2.** { *; }

# 模型与 Gson
-keep class com.example.model.** { *; }
-keepclassmembers class com.example.model.** {
    <fields>;
}

# JNI
-keepclasseswithmembernames class * {
    native <methods>;
}

# 反射调用
-keep class com.example.internal.** { *; }
`]]],

  ['ops-ios-provisioning-profile', 'iOS 签名与描述文件', ['ios 描述文件', 'provisioning profile', '证书与描述文件', '签名报错', '设备 udid'],
    ['ios 真机调试报签名错误', '描述文件过期了怎么办', '怎么添加测试设备 udid', 'xcode 自动签名失败', 'profile 和 certificate 关系'],
    ['签名问题 90% 来自证书或描述文件过期、设备未注册。', '先确认证书链完整与 bundle id 匹配。', '自动化签名建议用 match 或 fastlane。'],
    'Xcode 偏好设置下载描述文件，报 "No signing certificate" 时删除过期证书并重新生成。真机调试需把设备 UDID 加入开发者后台并刷新 profile。CI 上用 fastlane match 统一管理证书与 profile，密钥存私有仓库或加密存储，避免本地个人证书漂移。定期清理过期 profile。',
    [[['Xcode 自动管理签名经常莫名其妙失败。', '手动指定 profile 验证。'], '临时切到手动签名选对 Provisioning Profile，能快速区分是证书问题还是 Xcode 缓存问题。'],
     [['描述文件里设备列表不含新机器。', '回后台加 UDID 再 regenerate。'], '每加一台测试机都要重新生成 profile 才能打包。CI 构建机不受此限制，但真机调试受影响。']],
    1.1,
    [['Bash', 'security find-identity -v -p codesigning', '1 valid identities found'], ['Bash', 'xcrun provisioningprofiles list 2>/dev/null || ls ~/Library/MobileDevice/Provisioning\\ Profiles | wc -l', '12'], ['Bash', 'fastlane match development --readonly', 'All required certificates are installed'], ['Bash', 'xcodebuild -showBuildSettings -scheme App | grep PRODUCT_BUNDLE_IDENTIFIER', 'PRODUCT_BUNDLE_IDENTIFIER = com.example.app']],
    [['fastlane/Matchfile', 'rb', `git_url("git@github.com:team/ios-signing.git")
storage_mode("git")
type("development")
app_identifier(["com.example.app"])
username("ci@example.com")

# 使用方式
# fastlane match development
# fastlane match appstore
`]]],

  ['ops-ios-ipa-export', 'IPA 导出与上传', ['ipa 导出', 'archive 打包', 'xcodebuild 导出', '签名选项', 'transporter 上传'],
    ['xcodebuild 导出 ipa', 'archive 之后怎么导出', '上传 app store 用什么工具', 'exportOptions.plist 配置', 'ipa 包体积怎么看'],
    ['Archive 与 Export 是两步，导出参数写在 plist。', '上传推荐 Transporter 或 altool。', '上传前先用 validate 检查元数据。'],
    'xcodebuild -workspace App.xcworkspace -scheme App -configuration Release archive -archivePath build/App.xcarchive，然后 -exportArchive 配合 exportOptions.plist（method=app-store、signingStyle、teamID）导出 IPA。上传用 xcrun altool --upload-app 或 Transporter。校验用 altool --validate-app，确认图标、隐私描述、版本号都齐全。',
    [[['Archive 成功但导出报签名错误。', '检查 exportOptions 的 signingStyle。'], '手动签名时 method 与 provisioningProfile 必须配对；自动签名则确保 teamID 正确且账号已登录。'],
     [['上传一直卡在 processing。', '等待并查构建版本。'], 'App Store Connect 处理需要时间。若长期不出现，检查邮箱或 Activity 里的警告，常见为 ITMS 元数据问题。']],
    1.1,
    [['Bash', 'xcodebuild -workspace App.xcworkspace -scheme App -configuration Release archive -archivePath build/App.xcarchive', '** ARCHIVE SUCCEEDED **'], ['Bash', 'xcodebuild -exportArchive -archivePath build/App.xcarchive -exportOptionsPlist ExportOptions.plist -exportPath build/out', '** EXPORT SUCCEEDED **'], ['Bash', 'ls -lh build/out', '-rw-r--r-- 1 ci 48M App.ipa'], ['Bash', 'xcrun altool --upload-app -f build/out/App.ipa -t ios -u ci@example.com -p @keychain:altool', 'No errors uploading App.ipa']],
    [['ExportOptions.plist', 'xml', `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>method</key><string>app-store</string>
    <key>signingStyle</key><string>automatic</string>
    <key>teamID</key><string>ABCDE12345</string>
    <key>stripSwiftSymbols</key><true/>
    <key>uploadSymbols</key><true/>
    <key>compileBitcode</key><false/>
</dict>
</plist>
`]]],

  ['ops-mobile-versioncode', '版本号与灰度发布', ['versioncode 递增', 'versionname 规范', '应用版本号', '升级覆盖安装', '灰度发布版本'],
    ['versioncode 怎么规划', 'versionname 用 semver 吗', '版本号重复会怎样', '怎么让老用户覆盖升级', '灰度发布怎么控制比例'],
    ['versionCode 单调递增，versionName 展示给用户。', '灰度依赖商店能力，服务端也可做开关。', '每次发版都要留可追溯的构建号。'],
    'Android 用 versionCode（整数递增），iOS 用 CFBundleVersion；versionName/CFBundleShortVersionString 走 MAJOR.MINOR.PATCH。CI 从提交数或时间戳自动生成 versionCode。灰度优先用 Play 分阶段发布或 TestFlight 外部测试；客户端逻辑层面再加功能开关与服务端白名单，双重保障。',
    [[['versionCode 用时间戳便于追溯但增长快。', '早期可用提交计数。'], '建议 versionCode = 基础值 + 自增序号，CI 传入。避免用随机数，容易冲突。'],
     [['灰度期间新旧版本接口不兼容会造成故障。', '接口向后兼容。'], '保留上一版本的必填字段，新增字段可空。服务端按版本做特性降级，而不是强依赖客户端。']],
    1,
    [['Bash', 'grep -E "versionCode|versionName" app/build.gradle.kts', 'versionCode = 1042\nversionName = "1.2.3"'], ['Bash', 'git rev-list --count HEAD', '1042'], ['Bash', 'aapt2 dump badging app-release.apk | grep version', "package: name='com.example.app' versionCode='1042' versionName='1.2.3'"], ['Bash', 'curl -s https://play.googleapis.com/release/status | jq .stage', '0.1']],
    [['ci/version.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail
BASE="\${BASE_VERSION_CODE:-1000}"
COUNT=$(git rev-list --count HEAD)
VC=$((BASE + COUNT))

echo "versionCode=$VC"
echo "versionCode=$VC" >> "$GITHUB_ENV"

case "$GITHUB_REF_NAME" in
  release/*) NAME="\${GITHUB_REF_NAME#release/}" ;;
  *)         NAME="1.0.$COUNT" ;;
esac
echo "versionName=$NAME" >> "$GITHUB_ENV"
`]]],
  // ---------------- 环境变量管理 ----------------
  ['ops-env-dotenv-loading', 'dotenv 加载与优先级', ['dotenv 加载顺序', 'env 文件读取', 'node env 注入', 'python dotenv', '变量优先级'],
    ['node 怎么读 .env 文件', 'dotenv 加载顺序', 'dotenv-expand 有什么用', '已有环境变量还会被覆盖吗', '多个 .env 文件谁生效'],
    ['dotenv 默认不覆盖已存在的进程环境变量。', '分层文件用 --env-file 或代码显式合并。', '生产不要依赖仓库内的 .env。'],
    'Node 20+ 内置 --env-file，或 import config from dotenv 后 config()。默认行为是不覆盖 process.env 中已有的同名变量，因此部署平台注入的值优先级更高。多文件场景用 dotenv-flow 按 .env.local 等层级覆盖，并把规则写进 README。所有密钥从仓库移除，仅提交 .env.example。',
    [[['加载顺序错了会让测试环境连到生产库。', '启动时打印脱敏后的来源。'], '在非敏感维度（数据库 host、环境名）打印当前生效值，立刻发现串环境。'],
     [['.env 被误提交是最常见泄密原因。', '加进 .gitignore 并全库扫描历史。'], '已进历史的话要轮换密钥，并考虑用 git filter-repo 清理；仅删除当前文件不够。']],
    1.1,
    [['Bash', 'node --env-file=.env.production -e "console.log(process.env.NODE_ENV)"', 'production'], ['Bash', 'APP_ENV=staging node --env-file=.env --env-file=.env.staging -e "console.log(process.env.APP_ENV)"', 'staging'], ['Bash', 'grep -rn "dotenv" src/config.ts', "import { config } from 'dotenv';"]],
    [['src/config.ts', 'ts', `import { config } from 'dotenv';
import { expand } from 'dotenv-expand';

const parsed = {};
config({ path: '.env', processEnv: parsed, quiet: true });
config({ path: '.env.local', processEnv: parsed, override: false, quiet: true });
expand({ parsed });

function required(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(\`missing env: \${key}\`);
  return value;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: required('DATABASE_URL'),
  redisUrl: process.env.REDIS_URL ?? 'redis://127.0.0.1:6379',
};
`]]],

  ['ops-env-twelve-factor-config', '十二要素配置实践', ['十二要素配置', '配置与代码分离', '环境变量规范', '禁止硬编码密钥', '按环境注入'],
    ['配置应该怎么和代码分离', '为什么不能把密钥写死在代码里', '十二要素里的 config 指什么', '多环境配置怎么管理', '日志里怎么避免打印密钥'],
    ['配置应当存在于环境中，而不是仓库里。', '同一制品跨环境部署，靠环境变量区分。', '任何凭据不进代码、不进日志。'],
    '把 URL、超时、开关、阈值等全部外置，制品与环境无关。敏感值从 secret manager 注入，非敏感配置可放配置中心。启动时校验必需变量并快速失败，避免运行到一半才报缺配置。禁止把 .env 打进镜像；需要就构建期显式复制并在 .dockerignore 排除。',
    [[['本地方便而把密钥塞进 Dockerfile ENV。', '等于公开。'], '镜像层可被任何人导出查看。密钥必须运行时注入，Dockerfile 里只放非敏感默认值。'],
     [['缺少配置时报错点离原因很远。', '集中校验。'], '在入口一次性校验并列出缺失项，启动失败信息要明确指向变量名，而不是运行三小时后才暴露。']],
    1,
    [['Bash', 'docker run --env-file .env.prod app:latest', 'starting... env ok'], ['Bash', 'docker history app:latest | grep -i "env"', 'ENV NODE_ENV=production'], ['Bash', 'git grep -n "password\\|secret" -- "*.env*"', 'no matches']],
    [['src/bootstrap.ts', 'ts', `const REQUIRED = [
  'DATABASE_URL',
  'REDIS_URL',
  'JWT_SECRET',
] as const;

function assertEnv(): void {
  const missing = REQUIRED.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(
      'missing required env vars: ' + missing.join(', '),
    );
  }
}

export function bootstrap(): void {
  assertEnv();
  console.log('[boot] env ok, node_env=', process.env.NODE_ENV);
}
`]]],

  ['ops-env-secret-manager', '密钥托管与轮换', ['密钥管理 vault', 'aws secrets manager', '凭据定期轮换', '动态凭据', '敏感配置存储'],
    ['密钥存在哪里最安全', 'vault 怎么用', '数据库密码多久轮换一次', '动态凭据和静态凭据', '应用怎么取密钥'],
    ['密钥集中托管才能审计、轮换与吊销。', '应用用角色换取短期凭据，而不是读长期密钥。', '轮换了密钥要能平滑切换，不重启全站。'],
    '小团队可用云平台 secret manager（AWS Secrets Manager、GCP Secret Manager），自建用 Vault。应用通过 IAM 角色或 workload identity 取密，不落盘。密钥与配置分离，取密走独立通道并缓存+续期。轮换采用双写双读窗口：先加新密钥、再切流量、最后停旧密钥。访问全部留审计日志。',
    [[['应用启动时取密钥失败会全量崩溃。', '要有缓存与重试。'], '上次成功获取的密钥缓存在内存中，短暂故障允许继续用旧值，同时告警。'],
     [['把密钥写进 CI 日志是高频事故。', '开启 secret mask。'], '所有 CI 平台都支持 secret masking，同时脚本里对打印命令保持谨慎，用 set +x。']],
    1.2,
    [['Bash', 'vault kv get -format=json secret/app/db | jq -r .data.password', '{"password":"s3cr3t"}'], ['Bash', 'aws secretsmanager rotate-secret --secret-id app/db', 'Rotation scheduled'], ['Bash', 'curl -s localhost:8080/actuator/env | jq ".propertySources[0].name"', '"secret/app/db"'], ['Bash', 'vault audit list | grep -c enabled', '1']],
    [['vault/policies/app-policy.hcl', 'hcl', `path "secret/data/app/*" {
  capabilities = ["read"]
}

path "database/creds/app-role" {
  capabilities = ["read"]
}

path "sys/renew-self" {
  capabilities = ["update"]
}
`]]],

  ['ops-env-multi-file-layout', '多环境配置文件布局', ['多环境配置文件', '.env.development', '.env.production', '配置分层', '默认值覆盖'],
    ['.env.production 和 .env.local 哪个优先', '配置分层怎么做', '测试环境和生产环境配置差异', '团队共享的配置放哪', '本地覆盖怎么不污染仓库'],
    ['分层顺序：基础 < 环境 < 本地覆盖。', '本地覆盖文件必须 gitignore。', '共享配置只放非敏感项。'],
    '常见布局：.env（默认，提交）、.env.example（模板，提交）、.env.development/.env.production（进仓库与否看是否含敏感值）、.env.local（本地覆盖，忽略）。加载顺序由后加载者生效，命名统一后工具与部署都好理解。容器环境直接把变量注入，不使用文件。',
    [[['多人改同一份 .env 产生冲突。', '拆成环境与本地两层。'], '共享内容尽量最小化，个性化全部进 .env.local。这样 git diff 干净，review 也容易。'],
     [['环境文件里混入真实密码。', '只做结构占位。'], '真实值由部署平台注入；仓库中的环境文件一律放占位符并标注必填。']],
    1,
    [['Bash', 'ls -a | grep -E "^\\.env"', '.env\n.env.example\n.env.development\n.env.production\n.env.local'], ['Bash', 'git check-ignore -v .env.local', '.gitignore:12:.env.local  .env.local'], ['Bash', 'cat .env.example | head -8', 'DATABASE_URL=\nREDIS_URL=\nLOG_LEVEL=info']],
    [['config/env.example', 'ini', `# 复制为 .env.local 并填写
DATABASE_URL=mysql://user:pass@127.0.0.1:3306/app
REDIS_URL=redis://127.0.0.1:6379
LOG_LEVEL=debug
FEATURE_NEW_CART=false

# 必填项缺失时启动即失败
`]]],

  ['ops-env-runtime-override', '运行时覆盖与生效范围', ['运行时覆盖变量', '命令行传环境变量', '临时改配置', '环境变量生效范围', '容器注入变量'],
    ['不改代码临时改个配置', 'docker run -e 怎么用', 'env 命令的作用域', '改完环境变量要重启服务吗', 'shell export 影响哪些进程'],
    ['export 只影响当前进程及其子进程。', '已运行的进程不会读到新的环境变量。', '容器变量在创建时固定。'],
    'shell 里 VAR=x cmd 只对该命令生效；export 影响当前会话及之后启动的子进程。容器用 docker run -e 或 compose environment 注入，修改后必须重建容器。systemd 服务通过 EnvironmentFile 读取，改完 daemon-reload + restart。用 env | sort 或 printenv 核对实际生效值，别只看配置文件。',
    [[['改了 .bashrc 以为立刻生效。', '那是给新 shell 的。'], '当前终端要 source 或直接启动新进程。服务进程更是只有重启才会重读环境。'],
     [['在脚本里 export 后以为父进程也变了。', '不可能。'], '子进程无法修改父进程环境。要跨进程传递只能写文件或走 IPC。']],
    1.1,
    [['Bash', 'FOO=bar bash -c "echo $FOO"', 'bar'], ['Bash', 'bash -c "echo $FOO"', ''], ['Bash', 'docker run -e LOG_LEVEL=debug app env | grep LOG_LEVEL', 'LOG_LEVEL=debug'], ['Bash', 'systemctl show app -p EnvironmentFiles', 'EnvironmentFiles=/etc/app/env (IgnoreErrors=no)']],
    [['scripts/run-with-env.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail

if [ -f ".env.local" ]; then
  set -a
  . ./.env.local
  set +a
fi

export NODE_ENV="\${NODE_ENV:-production}"
exec node server.js
`]]],

  ['ops-env-bool-parse-trap', '布尔与数字解析陷阱', ['环境变量布尔陷阱', '字符串 true', '类型转换', '1 与 true', '配置解析坑'],
    ['env 里写 true 结果是布尔吗', '为什么 "false" 会被当成真', '环境变量类型怎么处理', '配置缺省会发生什么', '数字 0 也会被忽略吗'],
    ['环境变量本质都是字符串。', '"false" 是非空字符串，直接转布尔会得到 true。', '显式白名单比较才可靠。'],
    '解析布尔要用小写比较：["1","true","yes","on"].includes(v.trim().toLowerCase())。数字要校验 NaN 与范围，端口必须是 1~65535 的整数。缺省值要区分"未设置"与"设置为空串"，前者回落默认，后者可能是有意覆盖。所有解析集中在 config 模块，并写单测覆盖边界值。',
    [[['只用 Boolean(v) 判断会让 "false" 通过。', '用枚举比较。'], 'Boolean("false") === true 是经典事故来源。统一封装 parseBool 并在 config 层集中处理。'],
     [['数字配置写成 "08080" 可能被当八进制。', '用 parseInt(x, 10)。'], '显式指定基数，避免老版本解析差异；同时拒绝前导零等异常写法。']],
    1.1,
    [['Bash', 'BOOL=false node -e "console.log(Boolean(process.env.BOOL), !!process.env.BOOL)"', 'true true'], ['Bash', 'node -e "const p=(v)=>[\'1\',\'true\',\'yes\',\'on\'].includes(String(v).trim().toLowerCase()); console.log(p(\'false\'), p(\'TRUE\'), p(\'no\'))"', 'false true false'], ['Bash', 'npm test config', '✓ parses bool whitelist (3ms)']],
    [['src/env.ts', 'ts', `const TRUE = new Set(['1', 'true', 'yes', 'on']);

export function parseBool(raw: string | undefined, fallback = false): boolean {
  if (raw == null) return fallback;
  return TRUE.has(raw.trim().toLowerCase());
}

export function parsePort(raw: string | undefined, fallback = 3000): number {
  if (raw == null || raw.trim() === '') return fallback;
  if (!/^[0-9]+$/.test(raw.trim())) throw new Error('port must be numeric');
  const value = Number(raw);
  if (value < 1 || value > 65535) throw new Error('port out of range');
  return value;
}

export function requireString(raw: string | undefined, key: string): string {
  if (raw == null || raw.trim() === '') {
    throw new Error(\`missing or empty env var: \${key}\`);
  }
  return raw.trim();
}
`]]],

  ['ops-env-ci-variable-group', '流水线变量与作用域', ['流水线变量组', 'variable group', 'ci 变量作用域', 'secret 变量标记', '模板参数'],
    ['ci 里的变量怎么分组', 'azure variable group 用法', 'gitlab ci 变量优先级', 'secret 变量能不能打印', '流水线参数怎么设计'],
    ['变量优先级随平台不同，必须明确文档化。', 'secret 变量要掩码且不可在 UI 回显。', '同一变量多处定义会造成难以排查的行为。'],
    '把变量分三层：全局（平台级）、项目组（variable group）、作业级（job variables），并记录覆盖顺序。secret 单独标记，禁止 echo，脚本里 set +x。用 CI 模板或 include 复用公共变量，减少重复定义。发布前用 --dry-run 或导出 env 做脱敏比对，确认实际生效值。',
    [[['同名变量在多个层级定义，生效值与直觉相反。', '画一张优先级表。'], 'GitLab 中 group > project > pipeline > job， masked 变量还有额外约束。统一按层级命名前缀减少歧义。'],
     [['secret 变量出现在日志里。', '立即轮换。'], '即便平台有 mask，拼接进 URL 或报错信息仍可能泄漏。统一用专用注入方式而非字符串拼接。']],
    1,
    [['Bash', 'az pipelines variable-group variable list --group-id 7 --output table', 'DB_PASSWORD  prod-db-pwd\nREGISTRY      registry.example.com'], ['Bash', 'printenv | grep -E "^(DB_|REGISTRY)" | sed \'s/=.*/=<redacted>/\'', 'DB_HOST=prod-db\nREGISTRY=registry.example.com'], ['Write', '.gitlab-ci.yml', '追加变量段'], ['Bash', 'gitlab-ci-local --list | head -12', '#.test: stage test, variables ...']],
    [['.gitlab-ci.vars.yml', 'yaml', `variables:
  DOCKER_DRIVER: overlay2
  GIT_DEPTH: "20"

  NODE_IMAGE: node:20-alpine
  PNPM_HOME: /pnpm
  LOG_LEVEL: warn

# 说明
# - 项目级 CI/CD 变量优先于本文件
# - masked 变量仅注入作业环境，不在日志中显示
# - 需要按环境覆盖时使用 rules:variables
`]]],

  ['ops-env-local-prod-diff', '本地与线上配置差异', ['本地线上配置差异', '环境差异排查', '本地能跑线上挂', '配置对比', '缺失变量检查'],
    ['本地正常部署到服务器就报错', '怎么对比两个环境的变量', '线上缺少某个配置', '配置不一致导致的诡异问题', '部署前怎么自检配置'],
    ['差异通常不是代码而是环境与配置。', '对比要脱敏，避免密钥外泄。', '启动即校验能拦住大部分缺失配置。'],
    '做法一：把两边 env 导出为键集合做 diff（只比键名与结构，值脱敏）。做法二：应用启动时收集必需变量清单并输出诊断报告。做法三：用同一份 compose/Helm 模板渲染两套配置并 diff 渲染结果。上线前增加配置预检步骤，缺失变量直接失败并列出清单。',
    [[['只 diff 值会陷入噪声。', '先看键是否齐全。'], '多数故障是少了一个变量，而不是某个值写错。先比对键集合，再看关键值。'],
     [['环境差异还包含文件权限、时区、DNS。', '不只比环境变量。'], '把系统级差异也纳入检查清单：locale、CA 证书、磁盘路径、链接库版本。']],
    1.1,
    [['Bash', 'diff <(env | cut -d= -f1 | sort) <(ssh deploy@server "sudo -u www-data printenv" | cut -d= -f1 | sort)', 'Only in local: REDIS_PASSWORD\nOnly in server: SENTRY_DSN'], ['Bash', 'node scripts/env-report.js', 'ok: 12 required vars present\nmissing: OBJECT_STORAGE_BUCKET'], ['Bash', 'helm template prod ./chart | grep -c "valueFrom"', '8']],
    [['scripts/env-report.js', 'js', `const REQUIRED = require('../config/required-env.json');

function collect(source) {
  return Object.keys(source).sort();
}

const local = collect(process.env);
const expected = [...REQUIRED].sort();
const missing = expected.filter((k) => !local.includes(k));
const extra = local.filter((k) => !expected.includes(k));

console.log(\`required=\${expected.length} present=\${expected.length - missing.length}\`);
if (missing.length) {
  console.log('missing:', missing.join(', '));
  process.exitCode = 1;
}
console.log('extra_count=' + extra.length);
`]]],
];
