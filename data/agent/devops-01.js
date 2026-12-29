'use strict';

/**
 * 假编程 Agent 剧本库 · DevOps 方向（一）
 *
 * 覆盖：Docker 容器化、CI/CD 流水线、Nginx 配置、服务器部署、日志排查。
 * 紧凑行格式：[id, title, triggers, examples, reasoning, answer, variants?, weight?, toolCalls?, files?]
 */

module.exports = [
  // ---------------- Docker 容器化 ----------------
  ['ops-docker-multistage-node', 'Node 多阶段镜像', ['多阶段构建', 'docker 镜像太大', '镜像体积瘦身', 'node 镜像优化', '构建 docker 镜像'],
    ['帮我把 node 项目打成 docker 镜像', '镜像一百多兆怎么变小', '前端项目怎么容器化', 'dockerfile 怎么写比较合理', '构建出来的镜像能再小点吗'],
    ['用户要把 Node 服务容器化，先看依赖和构建产物。', '用多阶段构建把编译环境和运行环境拆开，只把 dist 和生产依赖带进最终镜像。', '基础镜像换 alpine，清理缓存，镜像通常能从 600MB 降到 120MB 左右。'],
    '给你一份多阶段 Dockerfile：builder 阶段装全部依赖并执行构建，runtime 阶段只拷贝 package.json、生产依赖和 dist，基础镜像用 node:20-alpine，并加上非 root 用户和健康检查。配合 .dockerignore 排除 node_modules 与日志，构建上下文也能小一大截。',
    [[['先看构建脚本和依赖清单，确认产物目录。', '再拆成构建与运行两个阶段，运行阶段不装 devDependencies。'], '先确认构建产物位置，再分 builder 与 runtime 两段：构建阶段跑 npm ci 与 build，运行阶段只带 dist 和生产依赖，镜像体积一般能压掉八成。'],
     [['镜像大的原因通常是把源码和 devDependencies 都打进去。', '改成 alpine 基础镜像加多阶段构建即可。'], '大头在源码和开发依赖上。用 node:20-alpine 做基础镜像，多阶段构建只把 dist 带过去，再把 apt/npm 缓存清掉，体积立刻下来。']],
    1.2,
    [['Read', 'package.json', '读取 1 个文件，确认 build 脚本与产物目录'], ['Write', 'Dockerfile', '写入 20 行'], ['Bash', 'docker build -t app:1.0 .', 'Successfully built 4f2c9d1a3b7e\nSuccessfully tagged app:1.0:latest']],
    [['Dockerfile', 'dockerfile', `FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=builder /app/dist ./dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s \\
  CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["node", "dist/main.js"]
`]]],

  ['ops-dockerignore-context', '.dockerignore 精简上下文', ['.dockerignore', '构建上下文太大', '忽略 node_modules', '镜像里混入源码', '打包上下文'],
    ['为什么每次构建都要传好几兆的 node_modules', 'docker 打包特别慢怎么弄', '怎么不让 docker 把本地文件都带上', '镜像里怎么混进了我的密钥文件', '构建上下文怎么瘦身'],
    ['构建慢、镜像杂，往往是上下文没排干净。', '把 node_modules、.git、日志、本地 env 和 IDE 目录写进 .dockerignore。', '密钥类文件尤其要排除，避免被打进镜像层。'],
    '.dockerignore 是构建速度的第一道闸。把这些写进去：node_modules、.git、.env 系列、*.log、dist、coverage、.idea/.vscode。再配合镜像分层，构建时传给 daemon 的上下文会从几百 MB 降到几十 KB，密钥也不会被 COPY 进镜像。',
    [[['先看构建日志里 Sending build context 的大小。', '再把本地生成物和敏感文件列进排除表。'], '构建慢先看 Sending build context 的体积。把 node_modules、.git、.env、日志和 IDE 目录写进 .dockerignore，上下文能瘦到几十 KB，敏感文件也不会进镜像。'],
     [['镜像里出现源码通常是 COPY . . 太宽。', '配合 .dockerignore 精确排除。'], 'COPY . . 加上没有 .dockerignore 就会把整目录塞进去。补一张排除表，重点挡掉 node_modules 和 .env，问题就没了。']],
    1.1,
    [['Bash', 'du -sh .', '812M\t.'], ['Write', '.dockerignore', '写入 17 行'], ['Bash', 'docker build -t app:ctx .', 'Sending build context to Docker daemon  24.6kB']],
    [['.dockerignore', 'gitignore', `node_modules
npm-debug.log
.git
.gitignore
.env
.env.local
*.md
Dockerfile
docker-compose.yml
.vscode
.idea
dist
coverage
*.log
.npm-cache
`]]],

  ['ops-compose-up-fullstack', 'compose 起全站', ['docker compose 启动', '一键起数据库和后端', 'compose 编排', '本地整套环境', 'compose up 报错'],
    ['我想一条命令把前后端和数据库都跑起来', '本地开发环境怎么编排多个容器', 'compose 起的服务互相连不上', 'mysql redis 一起起的配置怎么写', 'docker compose 有什么坑'],
    ['多容器本地环境适合用 compose 编排。', '把 web、api、db、redis 放进同一网络，depends_on 加 healthcheck condition。', '敏感配置走 env_file，不要写死在 yaml 里。'],
    '用 docker compose 把 web、api、mysql、redis 编排到一个网络里，depends_on 指定启动顺序并用 service_healthy 条件等数据库真正可用，端口只暴露必要的，密码统一走 env_file。这样一条 docker compose up -d 就能起整套环境，停止时 down -v 清干净。',
    [[['先划分服务边界，再确定谁依赖谁。', '用 condition 而不是 depends_on 的默认行为来等待就绪。'], '先定服务边界，再用 depends_on 的 service_healthy 条件等 mysql 就绪，最后把 api 的连接串指向服务名而不是 localhost，整套环境就能稳定拉起。'],
     [['compose 连不上多半是网络或就绪判断的问题。', '把连接地址换成服务名，并把 healthcheck 配好。'], '连不上常见两种：容器间用了 localhost 而不是服务名，以及没等数据库就绪就启动。改连接串加 healthcheck condition 基本能解决。']],
    1.2,
    [['Write', 'docker-compose.yml', '写入 28 行'], ['Bash', 'docker compose up -d', 'Container app-mysql   Started\nContainer app-redis   Started\nContainer app-api     Healthy\nContainer app-web     Started'], ['Bash', 'docker compose ps', 'NAME         STATUS    PORTS\napp-api      running   0.0.0.0:3000->3000/tcp']],
    [['docker-compose.yml', 'yaml', `services:
  web:
    build: ./web
    ports:
      - "8080:80"
    depends_on:
      api:
        condition: service_healthy
    networks:
      - appnet
  api:
    build: ./api
    environment:
      - NODE_ENV=development
      - DB_HOST=mysql
      - REDIS_HOST=redis
    env_file:
      - ./api/.env.local
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://127.0.0.1:3000/health"]
      interval: 10s
      timeout: 3s
      retries: 5
    networks:
      - appnet
  mysql:
    image: mysql:8.0
    environment:
      MYSQL_ROOT_PASSWORD_FILE: /run/secrets/db_root
    volumes:
      - db_data:/var/lib/mysql
    networks:
      - appnet
  redis:
    image: redis:7-alpine
    command: redis-server --appendonly yes
    volumes:
      - redis_data:/data
    networks:
      - appnet
networks:
  appnet:
    driver: bridge
volumes:
  db_data:
  redis_data:
secrets:
  db_root:
    file: ./secrets/db_root.txt
`]]],

  ['ops-image-prune-cleanup', '悬空镜像清理', ['清理悬空镜像', 'docker 占满磁盘', 'image prune', '镜像堆积', 'build cache 清理'],
    ['服务器磁盘被 docker 占满了', '怎么清理没用的镜像', 'build 缓存太多怎么办', 'dangling images 怎么删', 'docker 空间回收'],
    ['磁盘被镜像占满，先分清悬空镜像、未用镜像和构建缓存。', 'dangling 用 image prune，长期未用用 image prune -a，构建缓存用 builder prune。', '加 --filter until 可以限时间，避免误删正在使用的中间层。'],
    '先 docker system df 看占用分布。悬空镜像 docker image prune，未被容器引用的镜像 docker image prune -a，构建缓存 docker builder prune。想自动化就加 --filter until=24h 配合定时任务，回收前确认没有靠旧层加速的构建。',
    [[['先看 docker system df -v 定位是哪一类占用。', '再按风险从低到高依次 prune。'], '先用 docker system df 看清是镜像、容器卷还是构建缓存占的。清理顺序：dangling 镜像、未被使用的镜像、构建缓存，每步都用 until 过滤兜底。'],
     [['删除前务必确认没有依赖旧层的构建。', 'prune -a 会连带删掉未运行容器用的镜像。'], 'prune -a 会删掉未运行容器的镜像，先 docker ps -a 确认没有需要保留的实例，再执行，避免误删。']],
    1,
    [['Bash', 'docker system df', 'TYPE            TOTAL     SIZE\nImages          42        9.8GB\nContainers      6         210MB\nBuild Cache     128       5.1GB'], ['Bash', 'docker image prune -f', 'Deleted Images:\nuntagged: node:20-alpine@sha256:9f...\ndeleted: sha256:9f3a...'], ['Bash', 'docker builder prune -f', 'Total reclaimed space: 4.3GB']],
    [['cleanup.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail

echo "== before =="
docker system df

# 悬空镜像
docker image prune -f

# 24 小时前的构建缓存
docker builder prune -f --filter until=24h

# 未被任何容器引用的镜像
docker image prune -a -f --filter until=48h

# 已退出的容器
docker container prune -f

echo "== after =="
docker system df
`]]],

  ['ops-docker-layer-cache', '构建缓存排序优化', ['docker 构建缓存', '层缓存失效', '重复构建慢', 'dockerfile 层优化', 'ci 构建慢'],
    ['为什么改了最后一行整个镜像要重构建', 'docker 构建缓存怎么利用', 'ci 每次都要重装依赖', 'dockerfile 顺序影响构建速度吗', '怎么让依赖安装这层不失效'],
    ['缓存命中靠指令顺序，凡是被改动的层之后全部失效。', '把变动最少的 COPY package.json 放前面，变动最多的源码放后面。', '依赖层单独 COPY，源码改动就不会让 npm ci 重跑。'],
    'Dockerfile 里越靠前的层越应该稳定。标准做法：先 COPY package.json 和 lock 文件，跑 npm ci，再 COPY 源码。这样改业务代码时依赖层命中缓存；另外 CI 里可以用 BuildKit 的 cache-from/cache-to 把缓存导出到仓库或 S3，跨机器复用。',
    [[['缓存失效是从改动层往后全部重算。', '所以把高频变动的指令往后放。'], '缓存是从改动那层往后全部失效。把 COPY package.json + npm ci 放在 COPY . . 之前，业务代码改动就不会触发重装依赖，构建时间能省一半以上。'],
     [['本机缓存不够，CI 每次都是冷构建。', '用 BuildKit 远程缓存把层导出去。'], 'CI 冷构建可以用 BuildKit 的 cache-to/cache-from，把镜像层推到镜像仓库或对象存储，后续构建直接拉回来命中。']],
    1.1,
    [['Read', 'Dockerfile', '读取 12 行'], ['Edit', 'Dockerfile', '调整 COPY 顺序'], ['Bash', 'DOCKER_BUILDKIT=1 docker build --cache-to type=registry,ref=reg/app:cache .', '#8 exporting layers\n#8 exporting done\n#9 writing image done']],
    [['Dockerfile', 'dockerfile', `# syntax=docker/dockerfile:1
FROM node:20-alpine
WORKDIR /app

# 先拷依赖描述，命中缓存的关键
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci

# 再拷源码，改代码不会让上面这层失效
COPY . .
RUN npm run build

FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev
COPY --from=0 /app/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
`]]],

  ['ops-docker-healthcheck-cmd', '健康检查写法', ['容器健康检查', 'healthcheck 不生效', '服务假死', 'restart unhealthy', '健康探针'],
    ['容器还在但接口已经卡死了', '怎么判断容器真的可用', 'healthcheck 一直 unhealthy', '服务挂了自动重启', 'k8s 之外怎么做存活探测'],
    ['进程活着不等于服务可用，需要应用层探针。', 'HEALTHCHECK 用轻量命令探业务端口或 /health 接口。', '注意探测命令要装在最终镜像里，且 interval/retries 要留足启动时间。'],
    '给容器加 HEALTHCHECK：用镜像里已有的工具探 /health，比如 wget 或 curl，设置 interval 10s、timeout 3s、retries 5、start_period 20s。compose 里也可以写 test 字段。当探针连续失败，容器标记 unhealthy，配合 restart 策略或编排层的重启机制就能自愈。',
    [[['先确认镜像里有可用的探测工具。', 'alpine 系一般有 wget，debian 系可能只有 bash。'], '先确认镜像里有 wget 或 curl。alpine 自带 busybox wget，debian 系需要 apk/apt 装一下，否则探针会因为命令不存在而永远失败。'],
     [['探针失败不等于服务挂了，可能是启动慢。', '用 start_period 给足冷启动窗口。'], '启动慢会被误判为 unhealthy，给 start_period 留缓冲，或用 retry 次数配合更长的观察窗口。']],
    1,
    [['Read', 'Dockerfile', '读取 9 行'], ['Write', 'Dockerfile', '写入 14 行'], ['Bash', 'docker inspect --format "{{json .State.Health }}" app', '{"Status":"healthy","FailingStreak":0,"Log":[]}']],
    [['Dockerfile', 'dockerfile', `FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY ./dist ./dist
USER node
EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=3s --start-period=25s --retries=4 \\
  CMD wget -qO- http://127.0.0.1:3000/health || exit 1

CMD ["node", "dist/main.js"]
`]]],

  ['ops-docker-nonroot-user', '非 root 运行容器', ['容器内 root', '非 root 用户', '镜像安全基线', 'user namespace', '容器权限收紧'],
    ['容器里进程是 root 安全吗', '怎么让容器不用 root 跑', '镜像扫描报权限问题', '容器逃逸风险怎么防', '安全基线怎么过'],
    ['容器默认 root 是高风险基线项。', '在镜像里建普通用户并 USER 切换，运行时也可用 --user 指定。', '注意文件属主、端口与挂载目录写权限。'],
    '镜像里 adduser 建 uid 10001 的用户，chown 应用目录后 USER 切换。如果要在运行时指定，用 --user 10001:10001，但记得提前准备好 .ssh/config 之类需要写权限的路径，或者干脆只读根文件系统加 --read-only。这样镜像扫描的权限类告警能清掉大半。',
    [[['先建用户再切目录属主，顺序反了会丢权限。', 'EXPOSE 的端口如果低于 1024 需要额外能力。'], '先 adduser 再 chown 应用目录，最后 USER 切换。注意 80 这类低端口 root 之外的进程绑不了，交给 nginx 反代即可。'],
     [['只读根文件系统更稳，但写入路径要提前规划。', '用 tmpfs 或 volume 承接临时文件。'], '加 --read-only 能防住多数篡改，但 /tmp 和上传目录要给 tmpfs 或 volume，否则运行时报写失败。']],
    1,
    [['Bash', 'docker exec app id', 'uid=0(root) gid=0(root) groups=0(root)'], ['Write', 'Dockerfile', '写入 13 行'], ['Bash', 'docker run --rm app id', 'uid=10001(app) gid=10001(app) groups=10001(app)']],
    [['Dockerfile', 'dockerfile', `FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY ./dist ./dist

RUN addgroup -g 10001 -S appgroup && \\
    adduser -u 10001 -S appuser -G appgroup && \\
    mkdir -p /app/tmp /app/uploads && \\
    chown -R appuser:appgroup /app

USER appuser
EXPOSE 3000
CMD ["node", "dist/main.js"]
`]]],

  ['ops-volume-persist-data', '数据卷持久化', ['容器数据丢失', 'volume 持久化', '数据库数据保存', '重建容器保留数据', '挂载目录'],
    ['容器删了数据就没了', 'mysql 数据怎么持久化', '重建镜像后配置还在吗', '怎么把日志写到宿主机', '数据卷和绑定挂载选哪个'],
    ['容器可写层随容器消失，数据必须落在 volume 或绑定挂载。', '数据库、上传文件、配置这些有状态数据放命名卷。', '调试用的本地代码用 bind mount 更方便热更新。'],
    '有状态数据一律放命名卷或绑定挂载：mysql 的 /var/lib/mysql、redis 的 /data、应用上传目录各自独立 volume，并在 compose 的顶层 volumes 里声明。重建容器时数据仍在；要迁移就把卷整个备份，别只复制容器内部文件。',
    [[['先分清哪些目录是有状态的。', '只把必要路径挂出来，不要把整个容器目录映射。'], '先列出所有会写入的路径，再逐个映射到命名卷：数据库目录、上传目录、缓存目录分开。整目录映射会掩盖镜像里的初始化逻辑，容易出问题。'],
     [['named volume 方便管理但路径难找。', 'bind mount 直观但依赖宿主机目录结构。'], '本地调试用 bind mount 直连源码，生产用 named volume 交给 Docker 管理，备份时用临时容器挂载卷再 tar。']],
    1.1,
    [['Bash', 'docker volume ls', 'DRIVER    VOLUME NAME\nlocal     app_db_data\nlocal     app_uploads'], ['Write', 'docker-compose.yml', '写入 22 行'], ['Bash', 'docker compose down && docker compose up -d', 'Container app-db   Started\nContainer app-api  Started']],
    [['docker-compose.yml', 'yaml', `services:
  db:
    image: mysql:8.0
    environment:
      MYSQL_DATABASE: shop
    volumes:
      - db_data:/var/lib/mysql
      - ./init.sql:/docker-entrypoint-initdb.d/init.sql:ro
  api:
    build: ./api
    volumes:
      - uploads:/app/uploads
      - ./src:/app/src
    depends_on:
      - db

volumes:
  db_data:
  uploads:
`]]],

  ['ops-container-network-dns', '容器间网络互通', ['容器之间连不上', 'docker network', '服务名解析', '网络隔离', 'compose 网络'],
    ['容器里访问不了另一个容器的服务', '为什么 ping 不通服务名', 'compose 默认网络是什么', '多个项目网络冲突', '容器怎么访问宿主机'],
    ['同一 compose 项目的服务默认共享桥接网络，用服务名解析。', '跨项目要用 external 网络或links。', '访问宿主机用 host.docker.internal 或 gateway 地址，不是 localhost。'],
    '容器间通信用服务名而不是 IP：同一 compose 网络内 DNS 会自动解析。跨项目就在顶层声明 external: true 的网络，两边都接入。容器访问宿主机服务用 host.docker.internal；反过来宿主访问容器走映射端口。连不上先 docker network inspect 看是否在同一网络。',
    [[['localhost 在容器里指的是容器自己。', '这是最常见的连不上原因。'], '容器里 localhost 指向自身，访问不到宿主或其他容器。把地址换成服务名或 host.docker.internal，问题就通了。'],
     [['多个 compose 项目用了同名默认网络会冲突。', '显式定义 external 网络隔开。'], '给每个项目固定 name 字段，或建一个 external 网络共享，避免默认网络名随机导致的路由混乱。']],
    1,
    [['Bash', 'docker network ls', 'NETWORK ID     NAME               DRIVER\n1a2b3c4d5e6f   app_appnet        bridge\n7g8h9i0j1k2l   other_default     bridge'], ['Bash', 'docker network inspect app_appnet', 'Name: app_appnet\nContainers: 3'], ['Bash', 'docker exec app-api getent hosts app-db', '172.22.0.3      app-db']],
    [['docker-compose.yml', 'yaml', `networks:
  shared:
    name: team-shared
    driver: bridge

services:
  api:
    build: ./api
    networks:
      - shared
      - internal
  worker:
    build: ./worker
    networks:
      - shared
  internal-db:
    image: postgres:16-alpine
    networks:
      - internal

networks:
  internal:
    internal: true
`]]],

  ['ops-log-driver-rotation', '容器日志轮转', ['容器日志撑爆磁盘', 'json-file 无限制', '日志驱动配置', 'docker 日志太大', 'log rotation'],
    ['服务器磁盘被容器日志占满', 'docker 日志一直涨怎么办', '怎么限制单个容器日志大小', '容器日志在哪看', '日志要不要送到外面'],
    ['默认 json-file 驱动不轮转，日志会无限增长。', 'daemon.json 里设 max-size/max-file 全局兜底。', '长期方案是把日志送 Loki/ES，容器只管标准输出。'],
    '在 /etc/docker/daemon.json 配置日志驱动上限：max-size 设 10m、max-file 设 3，然后 systemctl restart docker。单个容器可在 compose 的 logging 里覆盖。要长期留存就接 Loki 或 journald 驱动，让日志进入统一收集链路，磁盘压力转到专门的日志盘。',
    [[['改 daemon.json 后必须重启 docker 才生效。', '这会影响正在运行的容器，需要选窗口。'], 'daemon.json 的 logging 配置要重启 dockerd 才生效，而重启会短暂影响所有容器。建议在低峰执行，或先在单个容器上用 logging 字段验证。'],
     [['日志送出去之前先确认采集端容量。', '否则只是把磁盘问题转移。'], '接 Loki 时同时评估存储周期和索引量，给日志也设保留期，别把问题从一台机器搬到另一台。']],
    1,
    [['Bash', 'du -sh /var/lib/docker/containers/*/*-json.log', '2.3G    /var/lib/docker/containers/a1b2/json.log'], ['Write', '/etc/docker/daemon.json', '写入 6 行'], ['Bash', 'systemctl restart docker && docker info --format "{{.LoggingDriver}}"', 'json-file']],
    [['daemon.json', 'json', `{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "3",
    "compress": "true",
    "labels": "app,env"
  },
  "storage-driver": "overlay2"
}
`]]],

  ['ops-port-bind-conflict', '端口映射排查', ['端口被占用', 'docker 端口映射', 'port already allocated', '宿主端口冲突', '容器端口不通'],
    ['容器起来了但访问不了', 'docker run -p 一直报端口占用', '怎么查谁占了 8080', '容器内能通外面不行', '映射端口后 curl 拒绝连接'],
    ['端口冲突先分清是宿主机被占还是容器没监听。', 'ss -lntp 看宿主监听，docker exec 里 curl 127.0.0.1 看容器内。', '还要确认应用监听 0.0.0.0 而不是 127.0.0.1。'],
    '三段排查：宿主 ss -lntp | grep 8080 看是否被占；容器内 curl 127.0.0.1:3000 看应用是否起来；最后确认应用监听的是 0.0.0.0。很多情况是应用只绑了本地回环，映射出去自然不通。改绑定地址或用 --network host 验证。',
    [[['宿主能通说明映射没问题，问题在容器外链路。', '容器内能通则问题在映射或防火墙。'], '分段定位：容器内自测通过说明应用正常，接着查映射与防火墙；容器内就不通，就是应用绑定地址或启动失败。'],
     [['应用监听 127.0.0.1 是最常见的坑。', '容器内的回环和宿主不是同一个。'], '容器里的 127.0.0.1 只属于容器自己，映射到宿主必然连不上。让应用监听 0.0.0.0，这个问题就消失。']],
    1,
    [['Bash', 'ss -lntp | grep 8080', 'LISTEN 0 128 *:8080 *:* users:(("nginx",pid=812,fd=6))'], ['Bash', 'docker exec app curl -sS 127.0.0.1:3000/health', 'ok'], ['Bash', 'docker port app', '3000/tcp -> 0.0.0.0:8080']],
    [['check-port.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

PORT="\${1:-8080}"
CONTAINER="\${2:-app}"

echo "-- 1. 宿主监听 --"
ss -lntp | grep -w "$PORT" || echo "宿主无监听"

echo "-- 2. 容器内自测 --"
docker exec "$CONTAINER" sh -c \\
  "wget -qO- http://127.0.0.1:3000/health || echo FAIL"

echo "-- 3. 映射关系 --"
docker port "$CONTAINER"

echo "-- 4. 宿主访问 --"
curl -sS -o /dev/null -w "%{http_code}\\n" \\
  "http://127.0.0.1:$PORT/"
`]]],

  ['ops-exec-debug-container', '进容器排查故障', ['进容器看日志', 'docker exec 调试', '容器里没日志', 'exec 报错', '进入运行中的容器'],
    ['容器起来就退出怎么排查', '想进容器看看文件', '容器里没有我需要的命令', 'exec 提示 no such file', '怎么拿到容器的 shell'],
    ['容器退出先看 logs 与退出码，再决定进不进。', '临时排查用 docker exec -it，没 shell 的镜像用 nsenter 或临时 sidecar。', '别忘了容器可能随时被重建，调试结论要落到镜像或配置里。'],
    '退出类问题先 docker logs --tail 100 和 inspect 看 ExitCode。排查用 docker exec -it <name> sh。镜像太精简没有 shell 时，用临时容器挂同 pid namespace，nsenter -t 1 -m -u -i -n sh。调试结果要固化到 Dockerfile 或健康检查，不然下次重建又丢。',
    [[['先看日志再进容器，多数崩溃日志已经说明原因。', 'ExitCode 137 通常是内存超限被杀。'], '先 docker logs 和 inspect ExitCode。137 多为 OOM，139 多为段错误，明确后再进容器，别一上来就盲查。'],
     [['镜像里没 shell 也能调试。', '用 nsenter 借宿主权限进命名空间。'], 'distroless 或 scratch 镜像可以用 nsenter -t 1 -m -u -i -n -p 进入命名空间排查，无需改动镜像。']],
    1,
    [['Bash', 'docker logs --tail 50 app', 'Error: ECONNREFUSED 127.0.0.1:6379'], ['Bash', 'docker inspect --format "{{.State.ExitCode}}" app', '1'], ['Bash', 'docker exec -it app sh', '/app # ']],
    [['debug.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

NAME="\${1:-app}"

echo "== 最近日志 =="
docker logs --tail 80 "$NAME" 2>&1

echo "== 退出码与重启次数 =="
docker inspect --format 'exit={{.State.ExitCode}} restarts={{.RestartCount}}' "$NAME"

echo "== 进入容器 =="
if docker exec "$NAME" sh -c 'command -v sh' >/dev/null 2>&1; then
  docker exec -it "$NAME" sh
else
  PID=$(docker inspect --format '{{.State.Pid}}' "$NAME")
  sudo nsenter -t "$PID" -m -u -i -n -p sh
fi
`]]],

  ['ops-build-arg-secret', '构建参数用法', ['docker build arg', '构建时传参', 'build secret', '不同环境镜像', 'ARG 和 ENV'],
    ['同一个镜像想在测试和生产用不同配置', '构建时能不能注入变量', '密码怎么安全地进构建', 'docker build 传参怎么传', 'ARG 和 ENV 有什么区别'],
    ['ARG 只在构建期有效，ENV 会留在镜像里。', '密钥不要用 ARG 明文传递，用 BuildKit 的 --secret。', '不同环境配置最好在运行时注入，而不是构建多份镜像。'],
    'ARG 用于构建期替换，ENV 会持久化进镜像层，别把密钥写 ENV。构建时用 --build-arg VERSION=1.2.3；敏感文件用 BuildKit 的 --secret id=mytoken,src=./token。更好的做法是镜像只打一份，配置在运行时通过环境变量或配置中心注入。',
    [[['ARG 不会出现在运行时的环境里。', 'ENV 才会，所以密钥别用 ENV。'], 'ARG 构建完就消失，ENV 会写进镜像层。密钥一律走 --secret 或运行时注入，避免 docker history 泄露。'],
     [['给每个环境打不同镜像容易漂移。', '一个镜像多环境配置更可靠。'], '建议一套镜像走天下，环境差异放运行时配置，发布时只换配置不改镜像，回滚也更简单。']],
    1,
    [['Bash', 'docker build --build-arg VERSION=1.2.3 -t app:1.2.3 .', '#5 [builder 3/4] RUN echo build $VERSION\n1.2.3'], ['Write', 'Dockerfile', '写入 11 行'], ['Bash', 'docker history app:1.2.3 --no-trunc | head -5', 'sha256:...  ARG VERSION=1.2.3']],
    [['Dockerfile', 'dockerfile', `# syntax=docker/dockerfile:1
FROM node:20-alpine AS builder
ARG VERSION=dev
ARG NPM_REGISTRY=https://registry.npmjs.org
ENV npm_config_registry=$NPM_REGISTRY
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && echo "$VERSION" > dist/version.txt

FROM node:20-alpine
ARG VERSION=dev
ENV APP_VERSION=$VERSION
COPY --from=builder /app/dist ./dist
USER node
CMD ["node", "dist/main.js"]
`]]],

  ['ops-registry-login-push', '私有仓库推送', ['docker 私有仓库', 'push 被拒绝', 'registry 登录', '镜像推不上去', 'unauthorized'],
    ['怎么把镜像推到公司仓库', 'docker push 报未授权', 'harbor 登录失败', '内网镜像仓库怎么用', '推送镜像需要什么权限'],
    ['push 前先确认登录态和仓库地址。', 'login 用带仓库域名的完整地址，token 走凭据助手而不是写进 config。', 'tag 必须包含仓库前缀，否则会推到默认 docker.io。'],
    '先 docker login registry.example.com，凭据存进凭据助手。打标签必须是 registry.example.com/team/app:1.0，前缀不对会尝试推 docker.io 而失败。harbor 这类仓库还要确认项目存在且有 push 权限；CI 里用短期 robot account，别用个人 token。',
    [[['tag 缺仓库前缀是最常见的失败原因。', '先 retag 再 push。'], 'docker push 前先检查 tag 是否带完整仓库地址。缺前缀时 docker 会去找 docker.io，报 unauthorized 或 repository does not exist。'],
     [['CI 里用个人账号容易过期失效。', '换成 robot account 或 OIDC。'], 'CI 推送建议用仓库的 robot account 或OIDC，权限最小化并设过期时间，避免个人凭据泄露。']],
    1,
    [['Bash', 'docker login registry.example.com', 'Login Succeeded'], ['Bash', 'docker tag app:1.0 registry.example.com/team/app:1.0', ''], ['Bash', 'docker push registry.example.com/team/app:1.0', '1.0: digest: sha256:a1b2c3 size: 528']],
    [['ci-push.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail

REG="registry.example.com"
PROJECT="team"
APP="app"
VER="$(git describe --tags --always)"

echo "$REG_TOKEN" | docker login "$REG" \\
  --username "$REG_USER" --password-stdin

docker build -t "$REG/$PROJECT/$APP:$VER" .
docker tag "$REG/$PROJECT/$APP:$VER" "$REG/$PROJECT/$APP:latest"

docker push "$REG/$PROJECT/$APP:$VER"
docker push "$REG/$PROJECT/$APP:latest"

docker logout "$REG"
echo "pushed $REG/$PROJECT/$APP:$VER"
`]]],

  ['ops-restart-policy-unless-stopped', '重启策略选择', ['docker 重启策略', '容器自动重启', 'restart always', '开机自启容器', '退出后不重启'],
    ['容器挂了希望自动拉起', '服务器重启后容器没起来', 'restart 用哪个合适', '想让某个容器不自动重启', 'on-failure 和 always 区别'],
    ['restart 决定守护进程如何对待退出。', '生产服务用 unless-stopped 或 always，调试容器不要设。', '配合健康检查和编排层重启，形成多层兜底。'],
    '生产长期服务用 unless-stopped，它会在手动 stop 后不再自动拉起，比 always 更可控；希望失败后重试用 on-failure:5。本地一次性任务不要设 restart，否则容器反复重启刷日志。宿主机重启后 dockerd 会自动带上这些策略，无需额外 systemd。',
    [[['always 会在你手动 stop 后仍被 daemon 拉起。', '想保留手动停机状态就用 unless-stopped。'], 'always 在 dockerd 重启后也会重新拉起被手动停掉的容器，容易误伤维护操作。unless-stopped 更适合生产服务。'],
     [['进程正常退出但退出码非 0，on-failure 才会重启。', '退出码 0 表示主动结束，不会触发。'], 'on-failure 只在非 0 退出时生效。程序正常 return 0 结束不会被拉起，这是预期行为，不是配置失效。']],
    1,
    [['Bash', 'docker inspect --format "{{.HostConfig.RestartPolicy.Name}}" app', 'unless-stopped'], ['Write', 'docker-compose.yml', '写入 9 行'], ['Bash', 'docker compose up -d', 'Container app   Running']],
    [['docker-compose.yml', 'yaml', `services:
  api:
    image: registry.example.com/team/api:1.0
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://127.0.0.1:3000/health"]
      interval: 15s
      retries: 3
  migration:
    image: registry.example.com/team/api:1.0
    restart: "no"
    command: ["npm", "run", "migrate"]
`]]],

  ['ops-resource-limit-oom', '资源限额与 OOM', ['容器内存限制', 'docker oom', 'memory limit', 'cpu 限额', '容器被 kill'],
    ['容器跑着跑着就被杀了', '怎么限制容器最多用多少内存', 'docker stats 看什么', '限制 cpu 防止抢占', 'oom killer 和容器关系'],
    ['容器被杀先看是否触发 cgroup 限额。', '用 --memory/--memory-swap 和 --cpus 约束，配合 reserves 保底。', '限额要略大于应用峰值，否则正常波动也会被杀。'],
    '用 --memory 512m 与 --memory-swap 512m 限制内存，--cpus 1.5 限制 CPU。被杀时 dmesg | grep -i oom 看是不是 cgroup 限额触发的。JVM 类应用要留出堆外内存，Node 要留意 V8 堆上限与容器限额的差距，必要时加 --max-old-space-size。',
    [[['容器 OOM 与节点 OOM 是两回事。', 'cgroup 限额触发不会体现在系统日志的 oom 记录里。'], '容器被 cgroup 限制杀掉时，宿主 dmesg 往往看不到系统级 OOM。优先 docker inspect 看 OOMKilled 字段，再对照 memory limit。'],
     [['限额贴得太紧会把正常峰值当异常。', '按峰值的 1.3 倍左右设。'], '内存限额建议留出峰值三成的余量，尤其 GC 型语言会有瞬时分配，卡太紧会周期性被杀。']],
    1.1,
    [['Bash', 'docker inspect --format "{{.State.OOMKilled}}" app', 'true'], ['Bash', 'docker stats --no-stream app', 'app  1.2%CPU  480MiB / 512MiB  93.75%'], ['Bash', 'docker update --memory 1g app', 'app']],
    [['docker-compose.yml', 'yaml', `services:
  api:
    image: registry.example.com/team/api:1.0
    deploy:
      resources:
        limits:
          cpus: "1.50"
          memory: 1g
        reservations:
          cpus: "0.50"
          memory: 256m
    environment:
      NODE_OPTIONS: "--max-old-space-size=768"
    restart: unless-stopped
`]]],

  ['ops-compose-env-file', 'env_file 管理配置', ['env_file 用法', 'compose 环境变量', '多环境配置', 'env 文件入库', '配置优先级'],
    ['compose 里环境变量写哪里比较好', '测试和生产配置怎么隔离', 'env_file 会覆盖 environment 吗', '怎么防止 .env 提交到 git', '配置到底以谁为准'],
    ['environment 与 env_file 同时存在时，environment 优先。', '敏感值放 env_file 并加进 .gitignore，公共默认值可以提交。', '多环境用多个 env 文件，CI 里用变量注入。'],
    'compose 里 environment 的优先级高于 env_file。建议公共非敏感默认值写在 environment，敏感值放 env_file 且不入库。多环境各建 .env.dev、.env.prod，启动时 --env-file 指定。密钥类最终应落 vault 或云 KMS，env 文件只过渡。',
    [[['两份配置来源并存时顺序容易踩坑。', '记住 environment 覆盖 env_file。'], '同时写 environment 和 env_file 时，environment 赢。想让 env_file 生效就别在 environment 里重复同名字段，避免困惑。'],
     [['env 文件权限也要收。', 'chmod 600 并限制目录访问。'], 'env 文件常含数据库密码，除了 .gitignore，还要 chmod 600，并确认备份任务不会把它同步到公开位置。']],
    1,
    [['Bash', 'docker compose config', 'environment:\n  LOG_LEVEL: debug\n  DB_PASSWORD: "***"'], ['Write', 'api/.env.prod', '写入 7 行'], ['Bash', 'docker compose --env-file api/.env.prod up -d', 'Container app-api  Started']],
    [['.env.prod', 'ini', `NODE_ENV=production
LOG_LEVEL=info
DB_HOST=pg-primary.internal
DB_PORT=5432
DB_NAME=shop
DB_PASSWORD=change-me-in-vault
REDIS_URL=redis://:change-me@redis:6379/0
`]]],

  ['ops-compose-depends-condition', '启动顺序与就绪等待', ['depends_on 不生效', '服务启动顺序', 'service_healthy', '等数据库就绪', '容器依赖'],
    ['depends_on 写了还是启动失败', '怎么等服务真正可用再启动', 'condition 有哪几种', '数据库没初始化好应用就连了', '启动顺序控制'],
    ['depends_on 默认只等容器启动，不等服务就绪。', 'condition: service_healthy 配合 healthcheck 才是真正的就绪等待。', '初始化脚本可用 entrypoint 探活重试作为兜底。'],
    'depends_on 的短写法只保证容器创建顺序，不保证服务可用。改成长写法并设置 condition: service_healthy，同时给被依赖服务配置 healthcheck。对不支持健康检查的老服务，可以在应用入口加重试循环，避免竞态。',
    [[['condition 支持 service_started、service_healthy、service_completed_successfully。', '按场景选。'], '三种 condition 各有用途：service_healthy 等就绪，service_completed_successfully 用于一次性初始化任务，service_started 只等进程拉起。'],
     [['healthcheck 没配时 service_healthy 会一直挂起。', '要么配探针，要么退回短写法。'], 'condition: service_healthy 必须配合 healthcheck，否则 compose 会一直等待直到超时，反而拖慢启动。']],
    1.1,
    [['Bash', 'docker compose up -d', 'Container app-db     Healthy\nContainer app-api    Started'], ['Write', 'docker-compose.yml', '写入 21 行'], ['Bash', 'docker compose run --rm migrate', 'migrations applied: 12']],
    [['docker-compose.yml', 'yaml', `services:
  db:
    image: postgres:16-alpine
    volumes:
      - pg_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d shop"]
      interval: 5s
      timeout: 3s
      retries: 12
  migrate:
    image: registry.example.com/team/api:1.0
    command: ["npm", "run", "migrate"]
    depends_on:
      db:
        condition: service_healthy
  api:
    image: registry.example.com/team/api:1.0
    depends_on:
      db:
        condition: service_healthy
      migrate:
        condition: service_completed_successfully

volumes:
  pg_data:
`]]],

  ['ops-alpine-musl-dns', 'Alpine DNS 问题', ['alpine dns 解析失败', 'musl libc 区别', 'apk 源慢', '容器无法联网', 'getaddrinfo 失败'],
    ['alpine 镜像里域名解析不了', 'musl 和 glibc 有什么坑', 'apk add 特别慢', '容器里 ping 不通外网', 'dns 配置不生效'],
    ['alpine 用 musl，个别依赖的二进制行为与 glibc 不同。', 'DNS 问题先看 /etc/resolv.conf 与 ndots，再看是否被安全组拦 53 端口。', 'apk 慢换成国内镜像源并加缓存。'],
    'alpine 的 DNS 问题常见于 ndots 搜索域展开和 53 端口被防火墙限制。先看 cat /etc/resolv.conf，再用 nslookup 分别测 IP 直连和域名解析。apk 慢把源换成镜像站并加 --no-cache 之外的缓存卷。二进制依赖若报符号缺失，多半是 glibc 专用包，改用 alpine 版本或加 gcompat。',
    [[['ndots:5 会让带点的域名先走多次搜索域查询。', '表现为解析时快时慢。'], 'resolv.conf 里 ndots 过高会让某些域名先尝试多次拼接搜索域，造成解析抖动。调低 ndots 或用全限定域名尾加点可缓解。'],
     [['53 端口被安全组拦掉时，容器表现为完全不能解析。', '而容器间服务名解析走的是内置 DNS，不受影响。'], '内置 DNS 只负责服务名，外部域名要走宿主的 53 出口。安全组没放行时会只表现外部解析失败。']],
    1,
    [['Bash', 'docker exec app cat /etc/resolv.conf', 'nameserver 127.0.0.11\nsearch default.svc.cluster.local\noptions ndots:5'], ['Bash', 'docker exec app nslookup registry.example.com', 'Server: 127.0.0.11\nAddress: 127.0.0.11#53\nName: registry.example.com'], ['Bash', 'docker exec app apk add --no-cache curl', '(1/1) Installing curl (8.5.0)']],
    [['Dockerfile', 'dockerfile', `FROM node:20-alpine
RUN sed -i 's|dl-cdn.alpinelinux.org|mirrors.aliyun.com|g' \\
      /etc/apk/repositories \\
    && apk add --no-cache ca-certificates tzdata curl \\
    && addgroup -S appgroup \\
    && adduser -S appuser -G appgroup
WORKDIR /app
ENV TZ=Asia/Shanghai
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --chown=appuser:appgroup ./dist ./dist
USER appuser
ENTRYPOINT ["node", "dist/main.js"]
`]]],

  ['ops-image-save-load', '镜像离线迁移', ['docker save load', '离线传镜像', '镜像导出迁移', '没网的机器装镜像', 'tar 包镜像'],
    ['怎么把镜像拷到内网机器', 'docker save 怎么用', '两台机器之间迁移镜像', '离线环境怎么部署', '镜像打包成文件'],
    ['save/load 适合小规模离线迁移，保留完整层与历史。', '大量镜像迁移更适合搭临时 registry 或用 skopeo copy。', '注意镜像平台架构一致，arm 与 amd 不通用。'],
    'docker save app:1.0 | gzip > app-1.0.tar.gz，拷到目标机 docker load < app-1.0.tar.gz。目标机架构必须一致。批量迁移建议起一个临时 registry，用 skopeo copy 或 docker pull/push 流式传输，比逐张 save 更省磁盘。',
    [[['save 出来的包包含所有层和 history，体积大。', '管道接 gzip 能省一半。'], 'save 默认是未压缩 tar，管道接 gzip 或 pigz 能显著减小体积和传输时间，load 侧直接 docker load < 即可。'],
     [['跨架构迁移镜像会跑不起来。', '确认目标机 uname -m 一致。'], 'arm 与 amd 镜像不通用。迁移前对比 docker inspect 的 Architecture，不一致要用 buildx 重建。']],
    1,
    [['Bash', 'docker save app:1.0 | gzip > app-1.0.tar.gz', ''], ['Bash', 'ls -lh app-1.0.tar.gz', '-rw-r--r-- 1 user user 118M Jan 1 10:00 app-1.0.tar.gz'], ['Bash', 'docker load < app-1.0.tar.gz', 'Loaded image: app:1.0']],
    [['migrate-image.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail

IMAGE="\${1:?usage: migrate-image.sh IMAGE TAG}"
OUT="/tmp/$(echo "$IMAGE" | tr '/:' '__').tar.gz"

echo "== save =="
docker save "$IMAGE" | gzip -1 > "$OUT"
ls -lh "$OUT"

echo "== 传输 =="
scp "$OUT" "target:/tmp/"

echo "== load =="
ssh target "docker load < $OUT && rm -f $OUT"

echo "== verify =="
ssh target "docker image inspect $IMAGE --format '{{.Id}}'"
rm -f "$OUT"
`]]],
  // ---------------- CI / CD 流水线 ----------------
  ['ops-ci-gha-node-workflow', 'GitHub Actions 构建', ['github actions 跑测试', 'gha 工作流', 'node ci 配置', 'actions 缓存', 'ci 流水线 yaml'],
    ['帮我在 github 上配个 ci', 'push 之后自动跑测试怎么弄', 'actions 每次都重新装依赖很慢', 'nodejs 项目怎么自动构建', 'workflow 写法给我一份'],
    ['先看 package.json 的脚本和 Node 版本要求。', 'workflow 里固定版本、缓存依赖、按序跑 lint 与 test。', 'main 分支加保护规则，让 PR 必须通过检查才能合并。'],
    '给你一份 Node 项目的 GitHub Actions：push 与 pull_request 触发，用 setup-node 固定版本并缓存 npm，依次跑 npm ci、npm run lint、npm run test，最后 npm run build。再在仓库设置里给 main 开分支保护，要求状态检查通过，PR 就不会带病合并。',
    [[['先把本地能跑的脚本确认好，再搬进 workflow。', '缓存 key 用 lock 文件哈希，依赖变了才会失效。'], '先在本地确认 lint/test/build 脚本都能过，再搬进 workflow。缓存 key 用 package-lock.json 的哈希，依赖变化时自动失效，平时命中缓存能省一半时间。'],
     [['只有测试通过并不等于可发布。', '把构建也放进必过检查。'], '光跑测试不够，构建也要作为必过项。否则类型错误或产物缺失要到部署时才暴露。']],
    1.2,
    [['Read', 'package.json', '读取 1 个文件，确认 scripts'], ['Write', '.github/workflows/ci.yml', '写入 32 行'], ['Bash', 'gh run list --limit 3', '#128  CI  main  completed  success']],
    [['.github/workflows/ci.yml', 'yaml', `name: CI
on:
  push:
    branches: [main]
  pull_request:

jobs:
  build:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        node-version: [20.x]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: \${{ matrix.node-version }}
          cache: npm
      - run: npm ci
      - run: npm run lint
      - run: npm test -- --run
      - run: npm run build
      - uses: actions/upload-artifact@v4
        with:
          name: dist
          path: dist/
          retention-days: 7
`]]],

  ['ops-ci-gitlab-pipeline', 'GitLab CI 多阶段', ['gitlab ci 配置', 'pipeline stages', 'gitlab runner', '.gitlab-ci.yml', '流水线卡住'],
    ['gitlab 流水线怎么写', 'stages 一直 pending', 'runner 注册配置', '怎么分 test 和 deploy 阶段', 'artifacts 怎么传'],
    ['GitLab 用 stages 串行，job 通过 needs/artifacts 传递产物。', 'pending 多半是 runner 没匹配到标签或并发已满。', '敏感变量放 CI/CD Variables，并标记 protected。'],
    '用 stages 把 build、test、deploy 串起来，每个 job 只干一件事。产物用 artifacts 传递并设 expire_in；deploy 单独设 when: manual 与 environment。pending 先去 CI/CD Settings 看 runner 是否在线、tag 是否匹配，再调并发数。',
    [[['pending 先查 runner 状态而不是改 yaml。', 'tag 不匹配会让 job 永远排队。'], 'job 一直 pending，先看 runner 是否启用且标签匹配，再看并发上限。改 yaml 通常解决不了排队问题。'],
     [['产物默认会长期占用存储。', '给 artifacts 设过期时间。'], 'artifacts 会累积占空间，给不需要长期留的产物设 expire_in，比如 1 week。']],
    1.1,
    [['Read', '.gitlab-ci.yml', '读取 12 行'], ['Write', '.gitlab-ci.yml', '写入 30 行'], ['Bash', 'glab ci status', 'build  succeeded  12s\ntest   succeeded  48s\ndeploy manual']],
    [['.gitlab-ci.yml', 'yaml', `stages:
  - build
  - test
  - deploy

variables:
  NODE_VERSION: "20"

build:
  stage: build
  image: node:20-alpine
  script:
    - npm ci
    - npm run build
  artifacts:
    paths:
      - dist/
    expire_in: 1 week

test:
  stage: test
  image: node:20-alpine
  script:
    - npm ci
    - npm test -- --run
  coverage: '/All files[^|]*\\|[^|]*\\s([\\d\\.]+)/'

deploy_prod:
  stage: deploy
  image: node:20-alpine
  script:
    - bash scripts/deploy.sh
  environment: production
  when: manual
  only:
    - tags
`]]],

  ['ops-ci-deps-cache-key', '依赖缓存命中', ['依赖缓存', 'npm ci 缓存', '缓存 key', 'ci 每次重装依赖', 'cache action'],
    ['为什么 ci 每次都重新 npm install', '缓存 key 怎么取', 'lock 文件变了缓存会失效吗', '多包仓库怎么缓存', '缓存命中率怎么看'],
    ['缓存 key 要绑定 lock 文件哈希，代码改动不影响依赖层。', '恢复键用 restore-keys 做前缀兜底。', '命中失败常见于 key 拼错或路径不对。'],
    '用 lock 文件的哈希当 key：hashFiles("package-lock.json")，恢复时用 restore-keys 前缀兜底。缓存路径 npm 用 ~/.npm，pnpm 用 ~/.local/share/pnpm/store。依赖没变时 npm ci 直接走缓存；改了依赖则哈希变化自动失效，不会装到旧依赖。',
    [[['代码提交很频繁但依赖很少变，缓存收益最大。', '把安装步骤单独成一个 job 效果更好。'], '把依赖安装独立成 job 并缓存，后续 job 复用同一份缓存卷，即使代码天天提交也能秒级完成安装。'],
     [['缓存不会自动清理，注意容量。', '定期清理或用命名空间隔离。'], '缓存只增不减，建议给不同分支或不同 lock 版本分开命名，避免陈旧缓存堆满 runner 磁盘。']],
    1,
    [['Bash', 'gh run view 128 --log', 'Cache restored with key: node-cache-Linux-npm-8f3a...'], ['Write', '.github/workflows/ci.yml', '写入 18 行'], ['Bash', 'gh run list --limit 3', '#130 CI main success 38s\n#129 CI main success 31s']],
    [['.github/workflows/cache.yml', 'yaml', `name: deps-cache
on: [push, pull_request]

jobs:
  install:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - name: Cache npm
        id: npm-cache
        uses: actions/cache@v4
        with:
          path: ~/.npm
          key: npm-\${{ runner.os }}-\${{ hashFiles('package-lock.json') }}
          restore-keys: |
            npm-\${{ runner.os }}-
      - run: npm ci
        if: steps.npm-cache.outputs.cache-hit != 'true'
      - run: npm ci --prefer-offline
`]]],

  ['ops-ci-artifact-upload', '构建产物上传', ['上传构建产物', 'upload artifact', '构建产物归档', '下载 workflow 产物', '制品库'],
    ['怎么把打包结果下载下来', 'workflow 产物在哪里看', '构建完想留个 zip', '多个 job 之间怎么传文件', '产物能保留多久'],
    ['artifacts 适合临时留存，长期分发要用制品库。', 'upload-artifact 默认保留 90 天，可按需调整。', '跨 job 传递记得在同一个 workflow 里。'],
    '在构建 job 里用 actions/upload-artifact 把 dist 打包上传，Actions 页面即可下载。GitLab 用 artifacts:paths 传递，注意 expire_in。要给外部用就推到 Nexus、Harbor 或 OSS，artifacts 只适合调试与短期回溯。',
    [[['产物跨 job 共享需要显式声明路径。', 'download-artifact 可以按名字取回。'], '同一个 workflow 里，上游 upload 的产物下游用 download-artifact 取回，注意 name 要对应，否则拿不到文件。'],
     [['产物不宜当正式发布物。', '正式发布走不可变的镜像或包版本。'], 'artifacts 会被清理，别把它当发布渠道。正式发布用带版本号的镜像或 npm 包更可靠。']],
    1,
    [['Write', '.github/workflows/release.yml', '写入 26 行'], ['Bash', 'gh run download 130 -n web-dist', 'Downloaded  web-dist  12.4 MB'], ['Bash', 'ls -lh dist.zip', '-rw-r--r-- 1 user user 12M dist.zip']],
    [['.github/workflows/release.yml', 'yaml', `name: release-artifacts
on:
  push:
    tags: ["v*"]

jobs:
  bundle:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm ci
      - run: npm run build
      - run: tar -czf web-dist.tar.gz -C dist .
      - uses: actions/upload-artifact@v4
        with:
          name: web-dist
          path: web-dist.tar.gz
          if-no-files-found: error
          retention-days: 14
      - name: checksum
        run: sha256sum web-dist.tar.gz > web-dist.tar.gz.sha256
`]]],

  ['ops-ci-ssh-deploy-step', 'SSH 远程部署步骤', ['ssh 部署步骤', '远程执行部署', '部署脚本', '服务器自动发布', 'scp 发布'],
    ['构建完怎么自动发到服务器', '怎么用 ssh 在远程跑命令', '部署脚本大概什么结构', '怎么做到提交后自动上线', '发布到内网机器'],
    ['CI 里用专用部署账号与只读密钥，最小权限。', '发布流程固定为拉代码、装依赖、迁移、重启并健康检查。', '失败要有回滚动作，而不是停在半路。'],
    'CI 里存好 SSH 私钥与主机指纹，部署步骤用 ssh 执行远端脚本：备份当前版本、拉取新镜像或代码、执行迁移、重启 systemd 服务、curl 健康检查，失败就回滚到上一版。密钥只授予部署账号，禁止交互登录。',
    [[['部署脚本要有幂等性，失败重跑不能越搞越乱。', '每一步都要有成功判断。'], '部署脚本设计成可重复执行：每步判断返回码，任一步失败立即停止并回滚，避免半截状态留在服务器上。'],
     [['CI 里直接写密码最危险。', '用 secret 注入并开 masked。'], '密钥放 CI 的 secrets，日志里会被自动屏蔽；同时给该账号只允许必要的命令，降低误操作风险。']],
    1.1,
    [['Write', 'scripts/deploy.sh', '写入 24 行'], ['Write', '.github/workflows/deploy.yml', '写入 22 行'], ['Bash', 'gh run view 131 --log', 'deploy  succeeded  health check passed']],
    [['scripts/deploy.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail

APP_DIR=/opt/app
BACKUP_DIR=/opt/backups/$(date +%Y%m%d-%H%M%S)

cd "$APP_DIR"
mkdir -p "$BACKUP_DIR"
tar -czf "$BACKUP_DIR/app.tar.gz" . || true

git fetch --tags
git checkout "$DEPLOY_TAG"

npm ci --omit=dev
npm run migrate

sudo systemctl restart app-api
sleep 3

code=$(curl -s -o /dev/null -w "%{http_code}" \\
  http://127.0.0.1:3000/health)
if [ "$code" != "200" ]; then
  echo "health check failed: $code"
  git checkout -
  sudo systemctl restart app-api
  exit 1
fi
echo "deploy ok"
`]]],

  ['ops-ci-secret-injection', '流水线密钥注入', ['ci 密钥注入', 'secrets 管理', '流水线密码', 'github secrets', '环境变量 密钥'],
    ['数据库密码怎么进 ci', 'secret 会打印在日志里吗', '不同分支用不同密钥', '密钥轮换怎么做', '本地怎么模拟 secret'],
    ['密钥只从 secret 读，绝不写进仓库文件。', '日志要开遮蔽，并限制谁可以改 secrets。', '轮换时先加新值再切引用，最后删旧的。'],
    '把密钥放在 GitHub Secrets 或 GitLab CI/CD Variables，workflow 里通过 \${{ secrets.DB_PASSWORD }} 注入环境变量。给变量开启 masking，日志中自动打码。生产与测试用不同变量集，protected branches 才能用生产值，密钥定期轮换。',
    [[['日志遮蔽只对已知 secret 生效。', '自造的长随机串也会被识别。'], 'masking 只屏蔽平台登记的 secret，自己 echo 出来的内容不会自动打码。避免打印完整密钥，必要时只输出前后几位。'],
     [['一个密钥多处引用时轮换容易漏。', '集中到一处变量再引用。'], '把密钥统一收敛到一个变量名，各处引用它，轮换时只改一处，减少遗漏导致的发布失败。']],
    1,
    [['Write', '.github/workflows/deploy.yml', '写入 20 行'], ['Bash', 'gh secret list', 'PROD_DB_URL  Updated 2026-01-02\nPROD_SSH_KEY Updated 2026-01-02'], ['Bash', 'gh run view 132 --log', 'docker login ***  Login Succeeded']],
    [['.github/workflows/deploy.yml', 'yaml', `name: deploy
on:
  workflow_dispatch:
    inputs:
      env:
        type: choice
        options: [staging, production]

jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: \${{ github.event.inputs.env }}
    steps:
      - uses: actions/checkout@v4
      - name: load secrets
        env:
          REGISTRY_TOKEN: \${{ secrets.REGISTRY_TOKEN }}
          DB_URL: \${{ secrets.PROD_DB_URL }}
        run: |
          echo "registry token length: \${#REGISTRY_TOKEN}"
          echo "$DB_URL" | docker login registry.example.com \\
            --username deploy --password-stdin
      - name: remote deploy
        uses: appleboy/ssh-action@v1
        with:
          host: \${{ vars.DEPLOY_HOST }}
          username: deployer
          key: \${{ secrets.DEPLOY_SSH_KEY }}
          script: bash /opt/app/release.sh
`]]],

  ['ops-ci-matrix-multi-version', '矩阵构建', ['矩阵构建', 'matrix 策略', '多版本测试', '并行 job', 'fail-fast'],
    ['怎么一次测多个 node 版本', 'matrix 怎么写', '某个版本挂了其他还要不要跑', '并行任务怎么共享产物', '矩阵爆炸怎么控制'],
    ['matrix 用维度组合并行，注意组合数量爆炸。', 'fail-fast 默认 true，一挂全停；想看完所有结果就关掉。', '用 include/exclude 精确裁剪组合。'],
    'strategy.matrix 定义 node-version 与 os 两个维度，自动生成组合任务。默认 fail-fast 会在任一任务失败时取消其余；想收集全部结果设为 false。组合太多时用 exclude 去掉不需要的搭配，或改用 max-parallel 限流。',
    [[['矩阵不是越多越好，成本随维度相乘。', '挑关键版本与系统组合即可。'], '维度组合会相乘膨胀，挑代表性的 Node 版本与一个 Linux 加一个 Windows 就够，覆盖关键差异即可。'],
     [['想在一个任务里测完所有版本，可以串行写脚本。', '矩阵更适合需要隔离结果的场景。'], '如果只是兼容探测，用矩阵；如果要汇总成一张表，可以在一个 job 里循环执行并输出报告。']],
    1,
    [['Write', '.github/workflows/matrix.yml', '写入 24 行'], ['Bash', 'gh run list --limit 5', '#133 matrix 20.x ubuntu success\n#133 matrix 20.x windows success\n#133 matrix 22.x ubuntu success'], ['Bash', 'gh run view 133', '✓ build (20.x, ubuntu-latest)\n✓ build (22.x, windows-latest)']],
    [['.github/workflows/matrix.yml', 'yaml', `name: matrix
on: [pull_request]

jobs:
  build:
    runs-on: \${{ matrix.os }}
    strategy:
      fail-fast: false
      max-parallel: 4
      matrix:
        os: [ubuntu-latest, windows-latest]
        node: [20.x, 22.x]
        exclude:
          - os: windows-latest
            node: 22.x
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: \${{ matrix.node }}
          cache: npm
      - run: npm ci
      - run: npm test -- --run
      - run: npm run build
`]]],

  ['ops-ci-job-conditions', 'Job 条件执行', ['job 条件执行', 'if 条件', 'needs 依赖', '跳过 job', '只在主分支执行'],
    ['怎么只在打 tag 时部署', '前一个 job 失败还继续吗', 'if 里能写 branches 吗', '手动触发才跑的任务', '条件表达式怎么写'],
    ['needs 决定依赖关系，失败默认阻断下游。', 'if 支持 github.ref、needs.*.result 与 always() 组合。', '只想跳过单个 step 就用 step 级 if。'],
    '用 needs 声明前置 job，下游默认在前置成功后执行；前置失败可用 if: always() && needs.build.result == "failure" 做清理。分支判断用 if: github.ref == "refs/heads/main"，手动触发放进 workflow_dispatch。',
    [[['if 写在 job 级是整个 job 跳过。', '写在 step 级只跳过该步骤。'], 'job 级 if 会整段跳过，step 级只跳过单步。想保留后续清理逻辑，用 step 级配合 always() 更精细。'],
     [['always() 会掩盖取消状态。', '需要区分失败与取消时用 cancelled()。'], '用 always() 会把被取消的运行也当成继续，要区分就用 needs.x.result 判断 success/failure/cancelled。']],
    1,
    [['Write', '.github/workflows/conditional.yml', '写入 28 行'], ['Bash', 'gh run view 134 --log', 'deploy skipped: ref is not main'], ['Bash', 'gh run view 135 --log', 'notify  succeeded  always()']],
    [['.github/workflows/conditional.yml', 'yaml', `name: conditional
on:
  push:
    branches: [main]
  pull_request:
  workflow_dispatch:

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci && npm run build

  deploy:
    needs: build
    if: github.ref == 'refs/heads/main' && github.event_name != 'pull_request'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: bash scripts/deploy.sh

  notify:
    needs: [build, deploy]
    if: always()
    runs-on: ubuntu-latest
    steps:
      - run: |
          echo "build={{ needs.build.result }} deploy={{ needs.deploy.result }}"
`]]],

  ['ops-ci-blue-green-deploy', '蓝绿部署流水线', ['蓝绿部署', '蓝绿切换', '零停机发布', '流量切换', '回滚方案'],
    ['怎么做到发布时用户无感', '蓝绿两套环境怎么切', '新版本有问题怎么快速回退', '切流量会不会丢请求', '蓝绿和滚动更新区别'],
    ['蓝绿的核心是两套等价环境加一次性切换。', '切换点放在负载均衡或 DNS，回滚只需切回去。', '绿色环境预热后再切，避免冷启动抖动。'],
    '准备蓝绿两套环境，部署只更新空闲那套，跑完冒烟测试后切换 upstream 权重或 DNS。回滚就是把流量切回旧环境，秒级完成。注意数据库变更要兼容新旧两版，否则回滚后老代码会踩到新结构。',
    [[['切换前先在 green 上做真实流量回放或冒烟。', '别用内部 curl 代替。'], '切换前对 green 做一轮冒烟，覆盖核心链路，再用少量灰度流量验证，比直接全量切稳得多。'],
     [['数据库迁移是蓝绿最大的坑。', '采用可扩展的渐进式变更。'], '迁移要向后兼容：先加列、双写，再切代码，最后清理旧字段。这样回滚才不会因结构不匹配而失败。']],
    1.1,
    [['Read', 'nginx/upstream.conf', '读取 8 行'], ['Write', 'nginx/upstream.conf', '写入 12 行'], ['Bash', 'bash scripts/switch.sh green', 'upstream switched to green, smoke ok']],
    [['scripts/switch.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail

TARGET="\${1:?usage: switch.sh blue|green}"
CONF="/etc/nginx/conf.d/upstream.conf"

sudo sed -i "s/\\(server .*-\\).*;$/\\1\${TARGET};/" "$CONF"
sudo nginx -t
sudo nginx -s reload

for i in 1 2 3 4 5; do
  code=$(curl -s -o /dev/null -w "%{http_code}" \\
    https://example.com/api/health)
  if [ "$code" != "200" ]; then
    echo "smoke failed ($code), rollback"
    sudo sed -i "s/\\(server .*-\\).*;$/\\1blue;/" "$CONF"
    sudo nginx -s reload
    exit 1
  fi
  sleep 2
done
echo "switched to $TARGET"
`]]],

  ['ops-ci-rollback-tag', '回滚到上个版本', ['回滚上个版本', 'tag 回滚', '发版出问题', '回退镜像版本', 'revert tag'],
    ['刚发的版本出 bug 怎么退回去', '镜像回滚怎么操作', 'k8s 回滚命令', '怎么回退到上一个稳定版', '回滚需要重新构建吗'],
    ['能复用旧镜像就不要重新构建，回滚最快。', '容器场景用 kubectl rollout undo 或改 tag 指回旧镜像。', '代码回滚要保留事故记录，别强推历史。'],
    '容器化部署直接回滚镜像：把 deployment 的 image tag 改回上一个版本并 apply，或用 kubectl rollout undo deployment/app。虚拟机部署则切到上一份 release 目录并重启服务。回滚后确认健康检查与核心指标，再补写事故记录。',
    [[['回滚镜像最省事的前提是旧镜像还在仓库里。', '别急着清理未引用的 tag。'], '回滚靠旧镜像，所以发版后的镜像先别清理，至少保留最近几个版本，确保随时能退回去。'],
     [['数据库有迁移时回滚代码可能不兼容。', '优先用兼容式迁移。'], '如果新版本已经跑过破坏性迁移，单纯回滚代码会出错。设计上让迁移可逆，或回滚时一并回退数据。']],
    1.1,
    [['Bash', 'kubectl get deploy app -o jsonpath="{.spec.template.spec.containers[0].image}"', 'reg/team/app:1.4.0'], ['Bash', 'kubectl rollout history deploy/app', 'REVISION  CHANGE CAUSE\n1         -\n2         release 1.4.0'], ['Bash', 'kubectl rollout undo deploy/app', 'deployment.apps/app rolled back']],
    [['rollback.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail

APP="\${1:-app}"
NS="\${2:-production}"

current=$(kubectl -n "$NS" get deploy "$APP" \\
  -o jsonpath='{.spec.template.spec.containers[0].image}')

echo "current: $current"
kubectl -n "$NS" rollout history "deploy/$APP"

kubectl -n "$NS" rollout undo "deploy/$APP"
kubectl -n "$NS" rollout status "deploy/$APP" --timeout=120s

new=$(kubectl -n "$NS" get deploy "$APP" \\
  -o jsonpath='{.spec.template.spec.containers[0].image}')
echo "rolled back to: $new"
`]]],

  ['ops-ci-lint-test-gate', '质量门禁', ['lint 测试门禁', '合并前检查', '质量门禁', 'pr 卡点', '测试不通过不让合并'],
    ['怎么强制 pr 必须通过测试', '分支保护怎么设', 'lint 报错不让合并', '覆盖率下降就拦住', '多人协作怎么保证质量'],
    ['门禁的价值在于拦截而不是统计。', '必需检查要绑定到分支保护规则。', '阈值要逐步提高，一步到位容易被绕过。'],
    '在 CI 里跑 lint、typecheck、test 三项，然后在分支保护中把它们设为 required status checks。想让覆盖率只拦降低不拦存量，可加覆盖率门槛只比较本次增量。门禁太严会被开发绕过，建议配合 pre-commit 本地先跑一遍。',
    [[['门禁设在 CI 会拖慢反馈。', '本地钩子先挡一层更高效。'], '把 lint 和单测放到 pre-commit 与 IDE，CI 只做最终把关，开发者几秒内就知道问题，不用等几分钟流水线。'],
     [['覆盖率阈值容易变成刷数字游戏。', '配合变更行覆盖更有意义。'], '只看总覆盖率容易被稀释，改成关注新增代码的覆盖，或直接把门禁放在 lint 与构建正确性上更实在。']],
    1,
    [['Write', '.github/workflows/gate.yml', '写入 24 行'], ['Bash', 'gh api repos/o/r/branches/main/protection', 'required_status_checks: ci/lint, ci/test'], ['Bash', 'gh pr checks 21', '✓ ci/lint  ✓ ci/test  ✗ ci/build']],
    [['.github/workflows/gate.yml', 'yaml', `name: gate
on: [pull_request]

jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm ci
      - run: npm run lint

  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm ci
      - run: npm test -- --run --coverage
      - name: coverage threshold
        run: node scripts/check-coverage.js coverage/coverage-summary.json
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci && npm run build
`]]],

  ['ops-ci-docker-build-push', '镜像构建推送', ['ci 构建镜像推送', 'buildx push', '镜像自动推仓库', 'ci 打镜像', '推送到 harbor'],
    ['怎么在 ci 里打镜像并推上去', 'buildx 多平台镜像', '内网 harbor 推送', '镜像标签策略', 'ci 镜像构建慢'],
    ['CI 打镜像要用 BuildKit 缓存，跨机器复用层。', 'tag 用 git sha 加语义版本，保证可追溯。', '推送凭据用短时效 token，推完即失效。'],
    '用 docker/setup-buildx-action 建 builder，登录 Harbor，构建时用 cache-from/cache-to 走 registry 缓存，tag 打上 git sha 与 latest，push 到内网仓库。CI 里避免每次全量构建，缓存命中后通常几十秒就能完成。',
    [[['latest 标签不要用于生产部署。', '用 sha 或语义版本锁定。'], 'latest 会被覆盖，部署时用带 sha 的不可变标签，出问题能准确回滚到对应构建。'],
     [['多平台镜像构建会明显变慢。', '按目标机器架构裁剪。'], '没有多架构需求就别开 arm，构建时间与镜像体积都会成倍增加。']],
    1.1,
    [['Write', '.github/workflows/image.yml', '写入 34 行'], ['Bash', 'gh run view 136 --log', '#12 pushing manifest for harbor.local/team/app:sha-9f3a done'], ['Bash', 'docker pull harbor.local/team/app:sha-9f3a', 'sha-9f3a: Pulling from team/app  Status: Downloaded']],
    [['.github/workflows/image.yml', 'yaml', `name: image
on:
  push:
    branches: [main]

env:
  REGISTRY: harbor.local
  IMAGE: team/app

jobs:
  publish:
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@v4
      - uses: docker/setup-buildx-action@v3
      - uses: docker/login-action@v3
        with:
          registry: \${{ env.REGISTRY }}
          username: \${{ secrets.HARBOR_USER }}
          password: \${{ secrets.HARBOR_TOKEN }}
      - name: meta
        id: meta
        uses: docker/metadata-action@v5
        with:
          images: \${{ env.REGISTRY }}/\${{ env.IMAGE }}
          tags: |
            type=sha,format=short
            type=ref,event=branch
      - name: build and push
        uses: docker/build-push-action@v5
        with:
          context: .
          push: true
          tags: \${{ steps.meta.outputs.tags }}
          cache-from: type=registry,ref=\${{ env.REGISTRY }}/\${{ env.IMAGE }}:cache
          cache-to: type=registry,ref=\${{ env.REGISTRY }}/\${{ env.IMAGE }}:cache,mode=max
`]]],
  ['ops-ci-coverage-threshold', '覆盖率门禁', ['覆盖率阈值', 'coverage 卡口', '测试覆盖率下降', '增量覆盖率', 'codecov 配置'],
    ['怎么拦住覆盖率下降', '增量代码覆盖率统计', 'coverage 报告怎么上传', '总覆盖率被稀释怎么办', '覆盖率门槛放多少合适'],
    ['总覆盖率容易被历史代码稀释。', '更有意义的是看本次变更行的覆盖情况。', '阈值要逐步提高，一次性卡死会逼人刷数字。'],
    '用 Istanbul/nyc 或 Vitest coverage 产出 summary，脚本比较本次与基线，只有下降超过阈值才失败。想更精准就接 Codecov 的 patch coverage，只评判改动行。阈值建议从当前值起步，每次提升一点点，避免团队为了过门禁写无意义断言。',
    [[['只看总覆盖率会让新代码搭便车。', '按 patch 评估更公平。'], '存量代码覆盖率低时，新增几行代码对总数影响微乎其微。用 patch coverage 只看改动行，能真正约束新代码。'],
     [['阈值一步到位基本会被绕过。', '渐进式收紧更容易落地。'], '先设一个当前能接受的值，之后每次发版抬一点，并配合评审抽查，比一次拉到 90% 有效得多。']],
    1,
    [['Bash', 'npx vitest run --coverage', 'All files 82.4% statements'], ['Write', 'scripts/check-coverage.js', '写入 24 行'], ['Bash', 'node scripts/check-coverage.js coverage/coverage-summary.json', 'patch coverage 74.1% >= 70%  ok']],
    [['scripts/check-coverage.js', 'js', `const fs = require('fs');
const file = process.argv[2];
const MIN_TOTAL = Number(process.env.MIN_TOTAL || 70);
const MIN_PATCH = Number(process.env.MIN_PATCH || 70);

const summary = JSON.parse(fs.readFileSync(file, 'utf8'));
const total = summary.total || {};
const pct = (block) => (block && block.pct != null ? block.pct : 100);

const lines = pct(total.lines);
const statements = pct(total.statements);
const branches = pct(total.branches);

console.log('lines=' + lines + ' statements=' + statements + ' branches=' + branches);

const worst = Math.min(lines, statements, branches);
if (worst < MIN_TOTAL) {
  console.error('coverage too low: ' + worst + ' < ' + MIN_TOTAL);
  process.exit(1);
}

const base = process.env.BASE_SUMMARY;
if (base && fs.existsSync(base)) {
  const prev = JSON.parse(fs.readFileSync(base, 'utf8')).total.lines.pct || 0;
  if (lines < prev - 1) {
    console.error('coverage dropped: ' + lines + ' < ' + prev);
    process.exit(1);
  }
}
console.log('coverage gate passed');
`]]],

  ['ops-ci-nightly-schedule', '定时与夜间构建', ['定时流水线', 'nightly build', 'cron 触发', '每日构建', '定时跑回归'],
    ['怎么每天凌晨自动跑全量测试', 'github actions 定时触发', 'nightly 构建失败通知谁', '定时任务跑太久怎么办', '每周跑一次性能回归'],
    ['定时任务适合长耗时、低频的全量回归。', '与 PR 的快速检查分开，别让两者互相拖累。', '失败要有人收到通知，否则等于没跑。'],
    '用 schedule: cron: "0 2 * * *" 配 nightly 任务，跑全量单测、E2E、依赖漏洞扫描与性能基线，结果推送到群。耗时长所以不放在 PR 必经链路里；失败只在 nightly 频道告警，避免噪声淹没真正的合并门禁。',
    [[['定时任务失败无人处理就失去意义。', '必须有明确的通知渠道。'], '把 nightly 结果推到一个固定频道并 @ 值班人，否则连续失败一周都没人知道，基线数据也断了。'],
     [['cron 表达式是 UTC 时间。', '不要按本地时区想当然。'], 'GitHub Actions 的 schedule 按 UTC 计算。想要北京时间凌晨 2 点，需要写 18:00 前一天。']],
    1,
    [['Write', '.github/workflows/nightly.yml', '写入 26 行'], ['Bash', 'gh run list --workflow=nightly.yml --limit 3', '#98 nightly  scheduled  completed  success\n#97 nightly  scheduled  completed  failure'], ['Bash', 'gh run view 98 --log | tail -5', 'e2e: 412 passed  perf p95 0.31s']],
    [['.github/workflows/nightly.yml', 'yaml', `name: nightly
on:
  schedule:
    - cron: "0 18 * * *"
  workflow_dispatch:

jobs:
  full-suite:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm ci
      - run: npm test -- --run
      - run: npx playwright install --with-deps
      - run: npm run test:e2e

  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm audit --audit-level=high
      - name: report
        if: always()
        run: |
          echo "nightly finished at $(date -u)"
`]]],

  ['ops-ci-manual-approval', '手动审批发布', ['手动审批发布', 'environment 审批', '人工确认上线', 'required reviewers', '点击才继续'],
    ['生产发布前要有人点确认', 'github environment 审批怎么用', '怎么防止自动发到生产', '谁来审批比较合适', '审批记录在哪看'],
    ['把发布动作与审批解耦，审批通过后才执行真实部署。', 'protected environment 支持 required reviewers 与 wait timer。', '审批权限要收敛到少数负责人。'],
    '在仓库 Environments 里建 production，配置 Required reviewers 与保护规则（只允许 main 分支）。workflow 的 deploy job 指定 environment: production，运行时会暂停等待审批，通过后继续执行部署，审批记录与日志都留在 Actions 页面可追溯。',
    [[['审批人不能同时是发布人更稳妥。', '至少两人知情。'], '发布与审批分开会形成基本制衡。小团队至少让审查者与执行者不是同一人，降低误操作直接上生产的概率。'],
     [['wait timer 超时后行为要明确。', '默认是一直等待。'], '设置了等待计时器但未配置超时策略时，任务可能长期挂起。要么去掉计时器，要么明确超时后的处理。']],
    1,
    [['Write', '.github/workflows/release.yml', '写入 24 行'], ['Bash', 'gh run view 99', 'deploy  waiting for reviewers'], ['Bash', 'gh run watch 99', '✓ deploy  production  approved by alice']],
    [['.github/workflows/release.yml', 'yaml', `name: release
on:
  workflow_dispatch:
    inputs:
      tag:
        description: image tag
        required: true

jobs:
  package:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: docker build -t app:\${{ github.event.inputs.tag }} .

  deploy:
    needs: package
    runs-on: ubuntu-latest
    environment:
      name: production
      url: https://example.com
    steps:
      - uses: actions/checkout@v4
      - name: deploy image
        env:
          TAG: \${{ github.event.inputs.tag }}
        run: ssh deploy@prod "cd /opt/app && ./upgrade.sh $TAG"
      - name: smoke
        run: |
          sleep 5
          curl -sf https://example.com/api/health
`]]],

  ['ops-ci-path-filter-trigger', '路径过滤触发', ['路径过滤触发', 'paths filter', '只改前端才跑前端', '忽略文档改动', '变更检测'],
    ['改文档不想触发全部流水线', 'monorepo 怎么按需构建', 'paths ignore 不生效', '怎么跳过 ci', '只影响一个包时要跑哪些任务'],
    ['路径过滤能显著减少无关任务，但判断条件本身要可靠。', '忽略根配置文件的改动容易出事故。', 'monorepo 建议按包目录映射任务。'],
    '在 on.pull_request.paths 里列出触发路径，用 paths-ignore 排除文档与样式。job 级再配合 dorny/paths-filter 之类的 Action 判断实际变更文件，决定跑哪些子项目。注意不要忽略 lock、构建配置与 CI 自身文件，否则会出现该跑没跑。',
    [[['忽略 lock 文件会漏掉依赖升级。', '这类文件必须始终触发。'], 'package-lock.json、构建配置、Dockerfile 被 ignore 后，依赖或构建变化不会触发任何检查，风险很大，应显式排除在 ignore 之外。'],
     [['路径匹配不支持复杂逻辑。', '需要组合判断时在 job 内做。'], 'on.paths 只能做 glob。要表达“改了 A 且改了 B”这类条件，进 job 后用 git diff 判断更灵活。']],
    1,
    [['Write', '.github/workflows/filtered.yml', '写入 28 行'], ['Bash', 'gh run list --limit 3', '#101 docs update skipped\n#100 web change  success'], ['Bash', 'git diff --name-only origin/main...HEAD', 'web/src/App.tsx\nweb/package-lock.json']],
    [['.github/workflows/filtered.yml', 'yaml', `name: filtered
on:
  pull_request:
    paths:
      - "web/**"
      - "api/**"
      - "!**/*.md"
      - "!**/docs/**"

jobs:
  changes:
    runs-on: ubuntu-latest
    outputs:
      web: \${{ steps.filter.outputs.web }}
      api: \${{ steps.filter.outputs.api }}
    steps:
      - uses: actions/checkout@v4
      - uses: dorny/paths-filter@v3
        id: filter
        with:
          filters: |
            web: ["web/**", "!**/*.md"]
            api: ["api/**"]

  web:
    needs: changes
    if: needs.changes.outputs.web == 'true'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: cd web && npm ci && npm run build

  api:
    needs: changes
    if: needs.changes.outputs.api == 'true'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: cd api && npm ci && npm test -- --run
`]]],

  ['ops-ci-selfhosted-runner', '自建 Runner', ['自建 runner', 'self-hosted', 'arm 构建机', 'runner 标签', '内网构建机'],
    ['公司内网怎么跑 github actions', '需要 arm 机器构建怎么办', 'runner 注册配置', 'runner 一直 busy 怎么办', '自托管 runner 安全吗'],
    ['自托管 runner 适合特殊硬件与内网依赖。', '公共仓库不要用自托管 runner 跑不受信代码。', '用标签区分能力，并按标签路由任务。'],
    '在目标机装 actions-runner，配置到仓库或组织，启动为服务。给 runner 打自定义标签（如 arm64、gpu），workflow 用 runs-on: [self-hosted, arm64] 路由。内网仓库可用它访问内部依赖；公开仓库务必只用 ephemeral runner，避免 PR 代码污染机器。',
    [[['长期运行的共享 runner 容易被恶意 PR 利用。', '公共仓库使用一次性 ephemeral。'], '公共仓库的 PR 可以执行任意脚本，共享 runner 等于把机器暴露出去。开启 ephemeral 让每个任务用完即销。'],
     [['runner 磁盘与缓存要定期清理。', '容器层与依赖会越积越多。'], '自托管 runner 的 _work 目录会持续膨胀，加定时清理或每次任务结束重置工作目录。']],
    1,
    [['Bash', 'sudo ./svc.sh install && sudo ./svc.sh start', 'Actions Runner service started'], ['Bash', './config.sh remove || true; ./config.sh --url https://github.com/org/repo --token xxx --labels arm64', 'Runner registered successfully'], ['Bash', 'gh run list --limit 3', '#102 arm build  self-hosted,arm64  success']],
    [['register-runner.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail

ORG="\${1:?usage: register-runner.sh ORG REPO TOKEN}"
REPO="\${2:?missing repo}"
TOKEN="\${3:?missing registration token}"
DIR="\${RUNNER_DIR:-/opt/actions-runner}"

mkdir -p "$DIR"
cd "$DIR"

if [ ! -f "$DIR/config.sh" ]; then
  curl -o actions-runner.tar.gz -L \\
    https://github.com/actions/runner/releases/download/v2.319.1/actions-runner-linux-x64-2.319.1.tar.gz
  tar xzf actions-runner.tar.gz
fi

./config.sh --unattended \\
  --url "https://github.com/$ORG/$REPO" \\
  --token "$TOKEN" \\
  --name "$(hostname)-arm64" \\
  --labels "self-hosted,linux,arm64,docker" \\
  --ephemeral

sudo ./svc.sh install
sudo ./svc.sh start
echo "runner online"
`]]],

  ['ops-ci-yaml-anchor', 'YAML 锚点复用', ['yaml 锚点', 'yaml alias', '复用步骤', 'anchors 展开', '减少重复配置'],
    ['ci 里很多重复步骤怎么复用', 'yaml 锚点怎么写', '<< merge 是干什么的', '多个 job 共享配置', 'anchor 为什么报错'],
    ['锚点与别名能消除重复，但 GitHub Actions 支持有限。', '复杂展开语法在 Actions 里可能不被接受。', '更稳妥的复用方式是可复用 workflow 与 composite action。'],
    '标准 YAML 用 &anchor 定义、*alias 引用，<<: *base 合并映射。但 GitHub Actions 对合并键支持不稳定，实际项目里更常用可复用 workflow（workflow_call）或 composite action 来共享步骤。锚点留作简单场景，复杂结构还是显式写更可控。',
    [[['Actions 对 << 合并键支持很差。', '别把关键逻辑压在 anchor 上。'], 'GitHub 对 YAML 1.1 的合并键处理并不一致，写在 steps 里可能直接报错。跨 job 复用优先用 workflow_call。'],
     [['复合 Action 比锚点更可读。', '版本也更好管理。'], '把重复步骤封装成 composite action，语义清晰、可单独测试，还能按 tag 发布版本，比隐式合并好维护。']],
    1,
    [['Write', '.github/workflows/anchor.yml', '写入 26 行'], ['Bash', 'actionlint .github/workflows/anchor.yml', ''], ['Bash', 'gh run view 103 --log', 'restore cache  install  lint  all ok']],
    [['.github/workflows/anchor.yml', 'yaml', `name: anchor-demo
on: [pull_request]

x-common: &common
  os: ubuntu-latest
  node: 20

x-steps: &setup
  - uses: actions/checkout@v4
  - uses: actions/setup-node@v4
    with:
      node-version: 20
      cache: npm

jobs:
  lint:
    runs-on: \${{ matrix.os }}
    strategy:
      matrix:
        os: [ubuntu-latest]
    steps:
      - *setup
      - run: npm ci && npm run lint

  test:
    runs-on: ubuntu-latest
    steps:
      - *setup
      - run: npm ci && npm test -- --run
`]]],

  ['ops-ci-fail-fast-control', '失败中止策略', ['失败快速中止', 'job 失败停止', 'continue-on-error', 'job 依赖失败', '流程中断'],
    ['某个 job 挂了要不要继续跑其它', '矩阵任务一个失败全部取消', 'continue-on-error 用法', '前置失败下游还跑吗', '想收集全部失败结果'],
    ['fail-fast 与 continue-on-error 控制失败传播范围。', '快速失败省资源，收集全部利于一次看清问题。', '下游默认被阻断，需要清理时用 always()。'],
    'matrix 里 fail-fast: false 能让所有组合跑完，便于一次性看到兼容性差异；单 job 里某步容错用 continue-on-error: true，再用 if 判断 steps.x.outcome 决定是否阻断。下游 job 默认被 needs 失败阻断，需要收尾动作就加 if: always()。',
    [[['continue-on-error 会掩盖真实失败。', '要在后续步骤显式判断。'], '用了 continue-on-error 后 job 整体仍是成功。必须在后面读 steps.id.outcome 或 conclusion，否则错误就被吞掉了。'],
     [['always() 也会在取消时执行。', '区分失败与取消用 outcome。'], 'always() 不区分 cancelled，清理动作会在你手动取消时也跑。按 needs.x.outcome 判断才能精确处理。']],
    1,
    [['Write', '.github/workflows/failfast.yml', '写入 24 行'], ['Bash', 'gh run view 104', '✗ lint  ✓ build  (lint failed but build kept running)'], ['Bash', 'gh run view 105 --log | grep cleanup', 'cleanup ran: conclusion=failure']],
    [['.github/workflows/failfast.yml', 'yaml', `name: failfast
on: [pull_request]

jobs:
  check:
    runs-on: ubuntu-latest
    strategy:
      fail-fast: false
      matrix:
        suite: [unit, integration, e2e]
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - name: test
        continue-on-error: true
        run: npm run test:\${{ matrix.suite }}
      - name: mark
        if: always()
        run: |
          echo "suite=\${{ matrix.suite }} outcome=\${{ steps.test.outcome }}"

  notify:
    needs: check
    if: always()
    runs-on: ubuntu-latest
    steps:
      - run: |
          echo "check result: \${{ needs.check.result }}"
          echo "check conclusion: \${{ needs.check.conclusion }}"
`]]],

  ['ops-ci-release-notes-gen', '发版说明生成', ['自动生成发版说明', 'release notes', 'changelog 生成', 'tag 对比', '发版日志'],
    ['怎么自动生成 changelog', '根据 commit 生成发版说明', '两个 tag 之间有哪些改动', '怎么归类功能与修复', '发版说明模板'],
    ['把 commit 按 conventional commits 分类最省事。', '用 tag 区间或时间区间圈定范围。', '生成的结果仍要人工删减敏感与琐碎内容。'],
    '用 conventional commits 规范提交信息，然后按 type（feat/fix/perf/docs）分组生成 changelog。工具可选 standard-version、release-drafter 或自写脚本比较两个 tag 之间的 merge commit。生成后人工筛掉内部事务，补上升级注意事项与破坏性变更。',
    [[['自动生成的说明往往太长太碎。', '按用户影响重写摘要。'], '把内部重构、工具升级这类用户无感的条目收进折叠区，正文只留功能、修复与破坏性变更。'],
     [['tag 区间漏掉 merge commit 会导致条目缺失。', '统一用 merge commit 或 squash。'], '如果历史里有大量 merge commit，直接 git log tagA..tagB 会混入重复。用 --no-merges 或规范化分支策略更干净。']],
    1,
    [['Bash', 'git log --pretty=format:"%s" v1.3.0..v1.4.0 | head -10', 'feat(order): 支持批量退款\nfix(api): 修正空指针'], ['Write', 'scripts/release-note.js', '写入 26 行'], ['Bash', 'node scripts/release-note.js v1.3.0 v1.4.0', '## Features\n- 支持批量退款 (#128)\n## Bug Fixes\n- 修正空指针 (#131)']],
    [['scripts/release-note.js', 'js', `const { execSync } = require('child_process');

const [from, to] = process.argv.slice(2);
const TYPES = {
  feat: '## Features',
  fix: '## Bug Fixes',
  perf: '## Performance',
  refactor: '## Refactor',
  docs: '## Docs',
};

const raw = execSync(
  'git log --pretty=format:%s ' + from + '..' + to,
  { encoding: 'utf8' }
).trim();

const groups = {};
for (const line of raw.split('\\n')) {
  const m = line.match(/^(\\w+)(\\(.*\\))?!?:\\s*(.+?)(?:\\s*\\(#\\d+\\))?$/);
  if (!m) continue;
  const [, type, scope, subject] = m;
  const key = TYPES[type] || '## Other';
  groups[key] = groups[key] || [];
  groups[key].push('- ' + subject + (scope ? ' (' + scope + ')' : ''));
}

let out = '# Release ' + to + '\\n\\n';
for (const key of Object.keys(groups)) {
  out += key + '\\n' + groups[key].join('\\n') + '\\n\\n';
}
process.stdout.write(out);
`]]],

  ['ops-ci-workflow-debug', '流水线调试', ['workflow 调试', 'actions 日志排查', 'step 失败定位', 'act 本地运行', 'gh run 重跑'],
    ['workflow 老是失败但看不出原因', '怎么本地跑 actions', '只重跑失败的 job', '打印上下文变量', 'actions 日志能保留多久'],
    ['先看失败步骤的完整日志，再看表达式与上下文。', 'act 能在本地复现，但环境差异要留意。', '重跑时区分仅失败 job 与完整重跑。'],
    '点开失败 step 展开日志，重点看 set -e 退出前的最后一行。用 gh run view --log-failed 只取失败部分。需要打印上下文时用 toJSON(github) 输出。本地复现可用 act，但它不支持所有 Action 与缓存行为。重跑用 gh run rerun --failed 只跑失败 job。',
    [[['日志里的表达式求值结果经常误导。', '注意 secrets 被遮蔽。'], 'secrets 在日志中显示为 ***，看起来像值为空。判断问题要把密钥长度等间接信息打出来。'],
     [['act 的 runner 环境与云端不同。', '网络、镜像版本与权限都有差异。'], 'act 本地能过不代表云端能过。遇到不一致时，先在 workflow 里加诊断步骤打印系统信息与版本。']],
    1,
    [['Bash', 'gh run view 106 --log-failed | tail -20', 'Error: Process completed with exit code 1.'], ['Bash', 'gh run rerun 106 --failed', '✓ Re-run completed'], ['Write', '.github/workflows/debug.yml', '写入 18 行'], ['Bash', 'gh run watch 107', '✓ debug  succeeded']],
    [['.github/workflows/debug.yml', 'yaml', `name: debug
on: workflow_dispatch

jobs:
  inspect:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: context
        run: |
          echo "\${{ toJSON(github.event) }}" | head -c 500
          echo
          node -v
          npm -v
          df -h .
      - name: env keys only
        run: |
          env | cut -d= -f1 | sort
      - name: failure sample
        continue-on-error: true
        run: exit 1
      - name: after failure
        if: always()
        run: echo "previous outcome: \${{ steps.failure_sample.outcome }}"
`]]],

  // ---------------- Nginx 配置 ----------------
  ['ops-nginx-reverse-proxy', '反向代理与上游', ['反向代理配置', 'nginx 代理接口', 'proxy_pass', '跨域转发', '上游服务'],
    ['nginx 怎么把请求转给后端', '前后端分离怎么配 nginx', 'proxy_pass 写对了但 502', '接口跨域用 nginx 解决', '多个后端服务怎么分发'],
    ['先确认后端监听地址与端口，容器场景用服务名。', 'location 匹配到 /api/ 时 proxy_pass 转发，注意结尾斜杠决定路径是否保留。', '补上 Host、X-Forwarded-For 等头，后端才能拿到真实信息。'],
    '用 location /api/ 配合 proxy_pass http://127.0.0.1:3000/ 转发，结尾斜杠会把 /api 前缀去掉。加上 proxy_set_header Host、X-Real-IP、X-Forwarded-Proto，并设置读超时。跨域可以直接在 nginx 加 CORS 头，比后端逐个接口处理省事。',
    [[['proxy_pass 带不带结尾斜杠语义完全不同。', '带斜杠会替换掉 location 匹配的前缀。'], 'location /api/ 配 proxy_pass http://backend/ 会把 /api/user 变成 /user；想保留前缀就把 proxy_pass 的结尾斜杠去掉。这是最容易踩的坑。'],
     [['后端拿到的 IP 全是 nginx 的地址。', '靠 X-Real-IP 与 X-Forwarded-For 还原。'], '不加 X-Real-IP 时后端日志里全是 127.0.0.1。补上这几个头，日志和限流才能基于真实客户端。']],
    1.2,
    [['Read', '/etc/nginx/conf.d/app.conf', '读取 18 行'], ['Write', '/etc/nginx/conf.d/app.conf', '写入 24 行'], ['Bash', 'nginx -t && systemctl reload nginx', 'syntax is ok\nconfiguration file test is successful']],
    [['/etc/nginx/conf.d/app.conf', 'nginx', `server {
    listen 80;
    server_name example.com;

    location /api/ {
        proxy_pass http://127.0.0.1:3000/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_connect_timeout 5s;
        proxy_read_timeout 60s;
    }

    location / {
        root /var/www/app/dist;
        try_files $uri $uri/ /index.html;
    }
}
`]]],

  ['ops-nginx-static-root-alias', '静态站点目录', ['静态站点部署', 'nginx 根目录', 'root 与 alias', '静态资源 404', '默认首页'],
    ['前端打包完怎么放 nginx', 'root 和 alias 区别', '刷新页面 404 怎么办', '静态文件路径不对', '怎么指定 index.html'],
    ['root 是拼接，alias 是替换，混用容易 404。', 'SPA 必须 try_files 回落到 index.html。', '资源路径检查 base 与实际目录是否一致。'],
    '静态站点把 root 指向 dist 目录，index 设 index.html。子目录部署用 alias 并把路径写全，结尾斜杠要一致。SPA 加 try_files $uri $uri/ /index.html，否则刷新子路由会 404。上线前先本地 curl 验证资源路径。',
    [[['root 与 alias 的差别只在路径拼接方式。', '子路径部署优先 alias。'], 'root 会把 location 路径拼到目录后，alias 直接替换。同一层级用 root，子目录用 alias，并保证两边都带或不带结尾斜杠。'],
     [['构建产物用了绝对路径，放到子目录必然 404。', '改 base 或加子路径前缀。'], '打包时 publicPath 是 /，放到 /app/ 下资源会去根找。要么改构建配置，要么让 nginx 做路径重写。']],
    1.1,
    [['Read', '/etc/nginx/conf.d/static.conf', '读取 12 行'], ['Write', '/etc/nginx/conf.d/static.conf', '写入 18 行'], ['Bash', 'curl -I https://example.com/assets/index.js', 'HTTP/2 200']],
    [['/etc/nginx/conf.d/static.conf', 'nginx', `server {
    listen 80;
    server_name example.com;

    root /var/www/app/dist;
    index index.html;

    gzip on;
    gzip_types text/css application/javascript image/svg+xml;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    location ~* \\.(js|css|png|jpg|svg)$ {
        add_header X-Content-Type-Options nosniff;
    }
}
`]]],

  ['ops-nginx-gzip-brotli', '响应压缩配置', ['gzip 压缩', 'brotli 配置', '响应压缩', '传输体积', '开启压缩'],
    ['nginx 怎么开 gzip', 'brotli 比 gzip 强多少', '压缩哪些类型合适', '图片要不要压', '压缩后体积还是很大'],
    ['文本类资源压缩收益最大，图片视频already 压过就别重复。', 'gzip 兼容性最好，brotli 需要额外模块。', '记得别压太小的文件，反而增加开销。'],
    '在 http 或 server 块打开 gzip：gzip on、gzip_types 覆盖文本与字体、gzip_min_length 设 1k、gzip_comp_level 5。装了 brotli 模块再开 brotli，压缩率更高。图片视频这类已压缩格式不要进 gzip_types，白费 CPU。',
    [[['压缩等级不是越高越好。', 'level 5 附近性价比最高。'], 'comp_level 拉到 9 只会多烧 CPU，体积几乎不降。生产用 5，高并发场景甚至可以关掉动态压缩改走预压缩。'],
     [['brotli 需要运行时模块。', 'Debian 系通常要装 libnginx-mod-brotli。'], 'brotli 不是 nginx 内置，需要先装模块并 load_module，否则配置报错。没有模块就用 gzip 足够。']],
    1,
    [['Bash', 'nginx -V 2>&1 | tr " " "\\n" | grep brotli', '--with-http_gzip_static_module'], ['Write', '/etc/nginx/nginx.conf', '写入 16 行'], ['Bash', 'curl -H "Accept-Encoding: gzip" -sI https://example.com/app.js', 'content-encoding: gzip']],
    [['/etc/nginx/conf.d/compress.conf', 'nginx', `gzip on;
gzip_vary on;
gzip_proxied any;
gzip_comp_level 5;
gzip_min_length 1024;
gzip_disable "msie6";
gzip_types
    text/plain
    text/css
    text/xml
    application/json
    application/javascript
    application/xml
    image/svg+xml
    font/woff2;

brotli on;
brotli_comp_level 6;
brotli_min_length 512;
brotli_types text/plain text/css application/json application/javascript image/svg+xml;
`]]],

  ['ops-nginx-cache-header', '缓存响应头', ['缓存响应头', 'nginx cache-control 配置', '静态资源缓存', 'no-cache 设置', '静态缓存头'],
    ['怎么让浏览器缓存静态资源', 'cache-control 怎么写', '改了文件用户看不到更新', '接口要不要缓存', '强缓存和协商缓存'],
    ['带 hash 的资源可以长缓存加 immutable。', 'HTML 入口文件不能长缓存，否则发版看不到。', '接口按业务决定，通常 no-store 或短缓存加校验。'],
    '给 /assets/ 这类带内容 hash 的文件设 Cache-Control: public, max-age=31536000, immutable。index.html 用 no-cache 或短 max-age，保证发版后能拿到新入口。API 返回按需设置，含用户数据的一律 no-store，避免串号。',
    [[['只缓存 HTML 不缓存资源，发版照样出问题。', '入口文件必须短缓存。'], 'HTML 是唯一入口，必须让它每次都校验；真正长缓存的是带 hash 的 js/css，文件名变即失效。'],
     [['immutable 会让用户即使在 max-age 内也不回源。', '只对不可变文件名使用。'], 'immutable 适合 hash 命名文件。如果资源会被覆盖同名，就不要加，否则只能等过期。']],
    1.1,
    [['Write', '/etc/nginx/conf.d/cache.conf', '写入 17 行'], ['Bash', 'curl -I https://example.com/index.html', 'cache-control: no-cache'], ['Bash', 'curl -I https://example.com/assets/app.9f3a.js', 'cache-control: public, max-age=31536000, immutable']],
    [['/etc/nginx/conf.d/cache.conf', 'nginx', `map $sent_http_content_type $cache_control {
    default                          "no-cache";
    ~image/                          "public, max-age=86400";
    ~font/                           "public, max-age=31536000, immutable";
    ~application/javascript          "public, max-age=31536000, immutable";
    ~text/css                        "public, max-age=31536000, immutable";
}

server {
    listen 80;
    server_name example.com;

    add_header Cache-Control $cache_control always;

    location = /index.html {
        add_header Cache-Control "no-cache, must-revalidate";
    }

    location /api/ {
        add_header Cache-Control "no-store";
        proxy_pass http://127.0.0.1:3000;
    }
}
`]]],

  ['ops-nginx-websocket-proxy', 'WebSocket 代理', ['websocket 转发', 'ws 代理', 'upgrade 头', '长连接 代理', 'socket.io nginx'],
    ['websocket 走 nginx 就断', 'ws 连接一会儿就掉', 'socket.io 要配 nginx 吗', 'upgrade 头怎么传', '长连接超时设置'],
    ['WS 需要把 HTTP/1.1 与 Upgrade 头透传给后端。', '默认 proxy_read_timeout 60s 会切断空闲连接。', '长连接场景要调大超时或加心跳。'],
    '在 location 里加 proxy_http_version 1.1、Upgrade 与 Connection 头，并把 proxy_read_timeout 调到几小时。socket.io 还要加 proxy_buffering off。没有这几行，握手能成功但很快被 nginx 断开。',
    [[['Connection 头要用 map 动态生成。', '写死 upgrade 会让普通请求异常。'], '用 map 根据 $http_upgrade 决定 Connection 的值，写死 "upgrade" 会让不带升级的普通请求带上多余头。'],
     [['光调超时治标不治本。', '应用层加 ping/pong 心跳更稳。'], '客户端或服务端定期发心跳包，既保活又能及时发现断链，比单纯延长超时可靠。']],
    1.1,
    [['Read', '/etc/nginx/conf.d/ws.conf', '读取 14 行'], ['Write', '/etc/nginx/conf.d/ws.conf', '写入 19 行'], ['Bash', 'curl -i -N -H "Upgrade: websocket" http://127.0.0.1/ws', 'HTTP/1.1 101 Switching Protocols']],
    [['/etc/nginx/conf.d/ws.conf', 'nginx', `map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

server {
    listen 80;
    server_name ws.example.com;

    location /ws {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_buffering off;
        proxy_read_timeout 8h;
        proxy_send_timeout 8h;
    }
}
`]]],

  ['ops-nginx-rate-limit', '限流配置', ['nginx 限流', 'rate limit', 'limit_req', '防刷', '请求频率限制'],
    ['接口被人刷怎么挡', 'nginx 限流怎么写', 'limit_req_zone 参数含义', '按 ip 限速', '突发流量怎么放行'],
    ['限流用共享内存区计数，zone 的 rate 是平均速率。', 'burst 允许突发排队，nodelay 决定立即处理还是排队。', '只靠 nginx 限流不够，登录与验证码也要做防护。'],
    '先在 http 块定义 limit_req_zone $binary_remote_addr zone=api:10m rate=10r/s，再在 location 里 limit_req zone=api burst=20 nodelay。注意用 $binary_remote_addr 而不是 $remote_addr 省内存。返回码可用 limit_req_status 429，配合前端友好提示。',
    [[['rate 是平均速率，不是允许的峰值。', '峰值由 rate 乘突发窗口近似决定。'], 'rate=10r/s 表示长期平均 10 次每秒，配合 burst 才允许短时超过。想要严格上限就要减小 burst。'],
     [['按 IP 限流会误伤 NAT 后的用户。', '关键场景叠加账号维度。'], '公司或校园网出口 IP 相同，按 IP 限流可能一片用户被拦。核心接口再叠加账号或 token 维度。']],
    1,
    [['Write', '/etc/nginx/conf.d/ratelimit.conf', '写入 18 行'], ['Bash', 'ab -n 200 -c 50 https://example.com/api/', 'Status codes: 200 x 140, 429 x 60'], ['Bash', 'tail -20 /var/log/nginx/error.log', 'limiting requests, excess: 20 by zone "api"']],
    [['/etc/nginx/conf.d/ratelimit.conf', 'nginx', `limit_req_zone $binary_remote_addr zone=api:10m rate=10r/s;
limit_req_zone $binary_remote_addr zone=login:10m rate=1r/s;
limit_conn_zone $binary_remote_addr zone=addr:10m;

server {
    listen 80;
    server_name example.com;

    limit_req_status 429;
    limit_conn_status 503;

    location /api/ {
        limit_req zone=api burst=20 nodelay;
        limit_conn addr 10;
        proxy_pass http://127.0.0.1:3000;
    }

    location /login {
        limit_req zone=login burst=5 nodelay;
        proxy_pass http://127.0.0.1:3000;
    }
}
`]]],

  ['ops-nginx-rewrite-rules', 'Rewrite 与跳转', ['rewrite 规则', 'url 重写', '301 跳转', '路由重定向', '正则匹配路径'],
    ['怎么把旧链接跳到新地址', 'rewrite 和 return 301 区别', 'nginx 伪静态怎么写', '去掉 url 里的 index.php', '批量重定向规则'],
    ['永久跳转用 return 301，性能优于 rewrite 正则。', 'rewrite 适合改写给后端，redirect/permanent 控制是否回显。', '规则放在 server 块可避免 location 循环。'],
    '纯跳转用 return 301 https://$host$request_uri，简单又不会丢参数。需要改写路径再交给后端用 rewrite ^/old/(.*)$ /new/$1 last。last 会重新走 location 匹配，break 则留在当前块，选错会出现循环。',
    [[['return 比 rewrite 正则快得多。', '只是换地址就用 return。'], 'return 301 在 server 级匹配效率高，还自动带上 $request_uri。只有真正需要改路径时才用 rewrite 正则。'],
     [['last 与 break 的区别在于是否重新匹配 location。', '用错会死循环。'], 'last 重新进入 location 匹配，break 停在当前 rewrite 模块。需要再次路由选 last，只想改URI选 break。']],
    1,
    [['Write', '/etc/nginx/conf.d/rewrite.conf', '写入 19 行'], ['Bash', 'nginx -t && systemctl reload nginx', 'syntax is ok'], ['Bash', 'curl -I http://example.com/old/product/12', 'HTTP/1.1 301 Moved Permanently']],
    [['/etc/nginx/conf.d/rewrite.conf', 'nginx', `server {
    listen 80;
    server_name example.com;

    # 永久跳转：带参数一起走
    location /old/ {
        return 301 /new$request_uri;
    }

    # 内部改写后再交给后端
    location /blog {
        rewrite ^/blog/(\\\\d+)/(\\\\w+)$ /post/$1/$2 break;
        proxy_pass http://127.0.0.1:3000;
    }

    # 去掉尾斜杠统一规范
    rewrite ^/(.*)/$ /$1 permanent;

    location / {
        root /var/www/app/dist;
        try_files $uri $uri/ /index.html;
    }
}
`]]],

  ['ops-nginx-upstream-balancing', '负载均衡策略', ['负载均衡 upstream', '轮询策略', 'ip_hash', '故障转移', '健康检查 upstream'],
    ['nginx 怎么把流量分给多台机器', 'upstream 配置写法', '想让同一用户固定到一台机器', '某台机器挂了会不会还转发', '加权轮询怎么用'],
    ['默认轮询加权重，配置简单且够用。', 'max_fails 与 fail_timeout 实现被动故障转移。', '会话保持可选 ip_hash 或 cookie，代价是分布不均。'],
    'upstream 里列出后端并设置 weight，默认轮询。加 max_fails=3 fail_timeout=30s 后，连续失败会被短暂摘除。需要会话保持用 ip_hash，但要注意它按 IP 前三段哈希，NAT 场景会倾斜；更均匀的做法是用 cookie 或把状态外置到 redis。',
    [[['被动健康检查要等真实请求失败才知道。', '高可用建议加主动检查。'], 'max_fails 是被动探测，出错几次后才摘除，期间仍有用户受影响。要求更高就上 active health check 或 Service Mesh。'],
     [['ip_hash 分布不均很常见。', '会话状态尽量外置。'], '同一出口 IP 会全部落到一台机器。把登录态放进 redis，比 ip_hash 更可靠也更均匀。']],
    1.1,
    [['Read', '/etc/nginx/conf.d/upstream.conf', '读取 10 行'], ['Write', '/etc/nginx/conf.d/upstream.conf', '写入 20 行'], ['Bash', 'for i in 1 2 3 4; do curl -s https://example.com/api/ping; done', 'web-1\nweb-2\nweb-1\nweb-2']],
    [['/etc/nginx/conf.d/upstream.conf', 'nginx', `upstream app_cluster {
    least_conn;
    server 10.0.0.11:3000 weight=3 max_fails=3 fail_timeout=30s;
    server 10.0.0.12:3000 weight=1 max_fails=3 fail_timeout=30s;
    server 10.0.0.13:3000 backup;
    keepalive 32;
}

server {
    listen 80;
    server_name example.com;

    location /api/ {
        proxy_pass http://app_cluster;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
        proxy_next_upstream error timeout http_502;
    }
}
`]]],

  ['ops-nginx-custom-error-page', '自定义错误页', ['自定义错误页', '404 页面', '502 页面', 'error_page', '错误页美化'],
    ['怎么换掉 nginx 默认错误页', '502 时显示友好页面', 'error_page 配置写法', '错误页要不要带状态码', '后端挂了的兜底页'],
    ['error_page 能把状态码映射到自有页面或内部 location。', '带 = 可以改写最终状态码，便于前端处理。', '兜底静态页不要依赖后端，否则后端挂了照样打不开。'],
    '在 server 或 location 里写 error_page 404 /404.html，再给一个内部 location 指向静态文件。502/503 建议配一个纯静态兜底页，因为这时后端已经不可用。写成 error_page 502 503 =2 /50x.html 可以保留原始语义给前端。',
    [[['兜底页必须是纯静态。', '如果它也走后端，故障时会一起失败。'], '错误页要用 nginx 直接读文件，不要 proxy 给应用，否则后端故障时错误页也出不来，用户只看到空白。'],
     [['带 = 号会改写响应码。', '前端若依赖状态码要留意。'], 'error_page 404 =2 /404.html 会把最终状态改成 200，前端 fetch 就看不出错了。想保留语义就别加等号。']],
    1,
    [['Write', '/etc/nginx/conf.d/errors.conf', '写入 22 行'], ['Bash', 'curl -I https://example.com/not-exist', 'HTTP/2 404'], ['Bash', 'curl -s https://example.com/not-exist | head -3', '<!doctype html><html><body>页面不存在</body></html>']],
    [['/etc/nginx/conf.d/errors.conf', 'nginx', `server {
    listen 80;
    server_name example.com;

    root /var/www/app/dist;
    error_page 404 /errors/404.html;
    error_page 500 502 503 504 /errors/50x.html;

    location /errors/ {
        internal;
        alias /var/www/static/errors/;
        ssi off;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /healthz {
        access_log off;
        return 200 "ok\\n";
        add_header Content-Type text/plain;
    }
}
`]]],

  ['ops-nginx-upload-body-size', '上传大小限制', ['上传大小限制', 'client_max_body_size', '413 错误', '文件上传失败', 'body 限制'],
    ['用户传大文件报 413', 'nginx 上传限制在哪改', '怎么允许 100M 上传', '改了多少才会生效', '接口超时和 body 有关吗'],
    ['413 基本就是 client_max_body_size 卡住。', '可以设在 http、server 或 location，按需放宽。', '只调 nginx 不够，后端与超时也要一起放开。'],
    '在对应 location 加 client_max_body_size 100m。注意它是针对请求体，不含 multipart 边界开销。同时检查后端的 body 解析限制与 proxy_read_timeout，否则放大了 nginx 仍在下游报错。全局放开风险大，尽量只在使用上传的 location 放宽。',
    [[['全局放宽会让所有接口都接受大请求。', '按上传位置单独设置更安全。'], '不要把 client_max_body_size 写在 http 块最宽口径，容易被当成攻击面。只在上传接口所在 location 放宽。'],
     [['放大限制后还要看临时文件磁盘。', '超大 body 会落盘。'], '超过 client_body_buffer_size 的 body 会写到临时文件，磁盘满或目录不可写都会导致上传失败。']],
    1,
    [['Write', '/etc/nginx/conf.d/upload.conf', '写入 16 行'], ['Bash', 'curl -F "file=@big.zip" https://example.com/upload', 'HTTP/2 200  uploaded 96MB'], ['Bash', 'nginx -T | grep client_max_body_size', 'client_max_body_size 100m;']],
    [['/etc/nginx/conf.d/upload.conf', 'nginx', `server {
    listen 80;
    server_name example.com;

    client_max_body_size 1m;

    location /upload {
        client_max_body_size 100m;
        client_body_timeout 120s;
        proxy_request_buffering on;
        proxy_read_timeout 180s;
        proxy_pass http://127.0.0.1:3000;
    }

    location /api/ {
        client_max_body_size 2m;
        proxy_pass http://127.0.0.1:3000;
    }
}
`]]],

  ['ops-nginx-server-name-match', '域名匹配顺序', ['泛域名配置', 'server_name 通配', '子域名匹配', '多站点 server', '默认 server'],
    ['nginx 怎么同时托管多个域名', '通配符和正则优先级', '访问域名没走到正确站点', 'server_name 匹配规则', '泛域名证书配哪个 server'],
    ['匹配优先级：精确 > 最长通配前缀 > 最长通配后缀 > 正则。', '第一个 server 块是默认站点，容易误命中。', '泛域名只支持一段通配，*.example.com 不匹配多级。'],
    'server_name 支持精确、*.example.com、www.* 与正则（以 ~ 开头）。通配只匹配一级标签，*.example.com 不会匹配 a.b.example.com。没有命中任何 server 时走 default_server，建议显式指定，避免把未知域名导到业务站。',
    [[['泛域名不能跨多级。', '需要多级匹配得写正则。'], '*.example.com 只匹配 a.example.com，不匹配 b.a.example.com。要覆盖多级用 ~^.*\\.example\\.com$。'],
     [['正则 server_name 按书写顺序匹配。', '放得晚会永远轮不到。'], '带 ~ 的正则按配置文件出现顺序逐个尝试，放太靠后会被前面的通配截胡，注意排序。']],
    1,
    [['Write', '/etc/nginx/conf.d/multi.conf', '写入 26 行'], ['Bash', 'curl -H "Host: api.example.com" -sI http://127.0.0.1/', 'HTTP/1.1 200 OK'], ['Bash', 'curl -H "Host: unknown.test" -sI http://127.0.0.1/', 'HTTP/1.1 444']],
    [['/etc/nginx/conf.d/multi.conf', 'nginx', `# 默认站点：未匹配的 Host 一律拒绝
server {
    listen 80 default_server;
    server_name _;
    return 444;
}

server {
    listen 80;
    server_name example.com www.example.com;
    root /var/www/main;
    try_files $uri $uri/ /index.html;
}

server {
    listen 80;
    server_name ~^api\\\\.example\\\\.com$;
    proxy_pass http://127.0.0.1:3000;
}

server {
    listen 80;
    server_name *.static.example.com;
    root /var/www/static;
    expires 7d;
}
`]]],

  ['ops-nginx-log-format-json', '访问日志格式', ['nginx 日志格式', 'log_format', 'json 日志', '访问日志字段', '自定义日志'],
    ['怎么让 nginx 日志输出 json', '日志里想看耗时和真实 ip', 'log_format 变量有哪些', '日志字段太多怎么裁剪', 'json 日志怎么采集'],
    ['log_format 自定义字段要用到内置变量。', '$request_time 是总耗时，$upstream_response_time 是后端耗时。', 'JSON 要注意引号转义，可用 escape=json。'],
    '在 http 块定义 log_format json escape=json，把 time_iso8601、remote_addr、request、status、request_time、upstream_response_time、http_user_agent 打成一行 JSON，再在 server 里 access_log 指向它。这样日志系统能直接解析，排查时能区分是 nginx 慢还是后端慢。',
    [[['request_time 包含客户端传输时间。', '判断后端性能要看 upstream_response_time。'], 'request_time 减去 upstream_response_time 的差值反映网络与下载耗时。排查慢请求先看这两个字段的差距。'],
     [['JSON 里带引号的 UA 需要转义。', 'escape=json 会自动处理。'], '不加 escape=json，UA 里的引号和反斜杠会破坏 JSON 结构，采集端解析失败。']],
    1,
    [['Write', '/etc/nginx/nginx.conf', '写入 22 行'], ['Bash', 'tail -1 /var/log/nginx/access.json', '{"time":"2026-01-02T10:00:01+08:00","status":"200","rt":0.012,"urt":0.011}'], ['Bash', 'jq -s "map(.urt) | add / length" /var/log/nginx/access.json', '0.023']],
    [['/etc/nginx/conf.d/logging.conf', 'nginx', `log_format json escape=json
    '{"time":"$time_iso8601",'
    '"remote_addr":"$remote_addr",'
    '"host":"$host",'
    '"method":"$request_method",'
    '"uri":"$request_uri",'
    '"status":$status,'
    '"bytes":$body_bytes_sent,'
    '"rt":$request_time,'
    '"urt":$upstream_response_time,'
    '"ua":"$http_user_agent"}';

server {
    listen 80;
    server_name example.com;

    access_log /var/log/nginx/access.json json buffer=32k flush=5s;
    error_log /var/log/nginx/error.log warn;

    location /healthz {
        access_log off;
        return 200 "ok\\n";
    }
}
`]]],

  ['ops-nginx-ip-deny-list', 'IP 黑白名单', ['ip 黑名单', '封禁 ip', 'deny all', 'allow 白名单', '限制访问来源'],
    ['怎么屏蔽某个 ip 段', '只允许内网访问后台', 'nginx allow deny 顺序', '封了还能访问', '白名单配错会怎样'],
    ['allow/deny 按顺序匹配，第一条命中即生效。', '默认策略要显式写 deny all 或 allow all。', '真实来源可能被 CDN 代理，需从 XFF 取。'],
    '在 location 里按顺序写 allow 10.0.0.0/8、deny all，只做白名单。封单个 IP 直接 deny 1.2.3.4。前面挂了 CDN 时，$remote_addr 是 CDN 节点，需要用 real_ip 模块从 X-Forwarded-For 还原真实客户端，否则封禁会失效。',
    [[['顺序错误会让 allow 失效。', 'deny all 必须放在最后。'], '规则自上而下匹配，deny all 提前会把后续 allow 全部挡掉。习惯写法是先列 allow，最后 deny all。'],
     [['CDN 后面封 IP 要开 real_ip。', '否则封的是 CDN 节点。'], '开了 real_ip_recursive 与 set_real_ip_from 之后，$remote_addr 才是真实来源，黑名单才有意义。']],
    1,
    [['Write', '/etc/nginx/conf.d/admin.conf', '写入 18 行'], ['Bash', 'curl -s -o /dev/null -w "%{http_code}" -H "X-Forwarded-For: 1.2.3.4" http://example.com/admin', '403'], ['Bash', 'tail -5 /var/log/nginx/error.log', 'access forbidden by rule, client: 1.2.3.4']],
    [['/etc/nginx/conf.d/admin.conf', 'nginx', `geo $blocked {
    default 0;
    1.2.3.4 1;
    45.0.0.0/8 1;
}

server {
    listen 80;
    server_name example.com;

    real_ip_header X-Forwarded-For;
    real_ip_recursive on;
    set_real_ip_from 10.0.0.0/8;

    location /admin {
        if ($blocked) {
            return 403;
        }
        allow 10.0.0.0/8;
        allow 192.168.0.0/16;
        deny all;
        proxy_pass http://127.0.0.1:3000;
    }
}
`]]],

  ['ops-nginx-proxy-timeout', '超时与缓冲', ['代理超时', 'proxy_read_timeout', '504 网关超时', '超时时间', '长请求超时'],
    ['接口偶尔 504', 'nginx 超时时间在哪调', '下载大文件总是断', 'proxy_buffering 影响什么', '超时应该设多大'],
    ['504 通常是后端处理超过 proxy_read_timeout。', '超时不是越大越好，会拖住连接。', '长任务应改成异步任务加回调，而不是硬延长时间。'],
    '给下载类 location 单独调大 proxy_read_timeout 与 proxy_send_timeout，一般 300s 足够；普通 API 保持 30~60s。proxy_buffering off 适合 SSE、流式输出与实时进度。超时只是兜底，根本解法是把长耗时操作异步化。',
    [[['全局调大会掩盖性能问题。', '按 location 分开设置。'], '把所有接口超时都拉到十分钟，只是让用户等更久。慢接口应定位原因或改成异步任务，而不是无限延长。'],
     [['SSE 必须关缓冲。', '否则事件会被攒着一次性下发。'], '开了 buffering 时 nginx 会攒响应，SSE 推送看起来像卡住。流式场景要 proxy_buffering off 并关 gzip。']],
    1,
    [['Write', '/etc/nginx/conf.d/timeout.conf', '写入 20 行'], ['Bash', 'curl -N https://example.com/events', 'data: tick\ndata: tick'], ['Bash', 'curl -o /dev/null -w "%{http_code} %{size_download}" https://example.com/export', '200 18432000']],
    [['/etc/nginx/conf.d/timeout.conf', 'nginx', `proxy_connect_timeout 5s;
proxy_send_timeout 60s;
proxy_read_timeout 60s;

server {
    listen 80;
    server_name example.com;

    location /api/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_buffering on;
        proxy_read_timeout 60s;
    }

    location /export/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_buffering off;
        proxy_read_timeout 300s;
        proxy_cache off;
    }

    location /events {
        proxy_pass http://127.0.0.1:3000;
        proxy_buffering off;
        proxy_cache off;
        chunked_transfer_encoding on;
    }
}
`]]],

  ['ops-nginx-spa-history-route', 'SPA 路由回落', ['spa 路由', 'try_files', 'history 模式', '刷新 404', '前端路由 nginx'],
    ['vue react 项目刷新就 404', 'history 模式 nginx 怎么配', 'try_files 怎么写', '带参数的路由也失效', 'hash 模式和 history 区别'],
    ['history 模式把路由交给前端，服务器必须回落到 index.html。', '带 hash 的资源不能被 try_files 回落，否则样式丢失。', 'API 路径要放在回落规则之前，避免被吞。'],
    'location / 里用 try_files $uri $uri/ /index.html，所有未命中的路径都回到入口由前端路由处理。注意把 /api、/assets 这类真实路径单独声明在回落之前，否则接口会被当成路由返回 HTML。静态资源已存在时优先直出，不会被回落影响。',
    [[['回落规则会吞掉不存在的后端路径。', 'API 的 location 要写在前面。'], '如果 /api 没单独配 location，它会命中 / 的 try_files 并返回 index.html，接口看起来像通了实际拿到 HTML。'],
     [['二级目录部署时 uri 要去掉前缀。', '配合 alias 使用。'], '放在 /app/ 下时回落目标要写 /app/index.html，并让打包的 base 与之一致，否则刷新仍 404。']],
    1.1,
    [['Read', '/etc/nginx/conf.d/spa.conf', '读取 14 行'], ['Write', '/etc/nginx/conf.d/spa.conf', '写入 19 行'], ['Bash', 'curl -s -o /dev/null -w "%{http_code}" https://example.com/user/42', '200']],
    [['/etc/nginx/conf.d/spa.conf', 'nginx', `server {
    listen 80;
    server_name example.com;

    root /var/www/app/dist;
    index index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:3000;
    }

    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
        try_files $uri =404;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
`]]],

  ['ops-nginx-ssl-terminate', 'HTTPS 终止配置', ['tls 卸载', 'https 终止', 'ssl 配置', '证书路径', '443 监听'],
    ['nginx 怎么配 https', '证书放哪里', 'tls 版本怎么设', 'https 访问报错', '负载均衡到 http 后端'],
    ['TLS 在 nginx 终结，后端走内网 http 更省事。', '证书链要完整，中间证书别漏。', '启用 OCSP stapling 与 HSTS 前确认业务兼容性。'],
    '把证书与私钥放进 /etc/nginx/ssl，server 监听 443 ssl，配置 ssl_certificate 与 ssl_certificate_key，协议限 TLSv1.2/1.3，套件用 Mozilla 推荐的中等强度。后端继续 http，注意把 X-Forwarded-Proto 传给应用，否则生成的链接还是 http。',
    [[['缺中间证书会导致部分客户端报错。', '用 fullchain 而不是单证书。'], 'ssl_certificate 应指向包含站点证书与中间证书的 fullchain 文件。只给站点证书时，部分浏览器或老客户端会报不受信任。'],
     [['后端以为自己在 http 上。', '靠 X-Forwarded-Proto 识别。'], 'TLS 在 nginx 卸载后，后端看到的 scheme 是 http，重定向和绝对链接会写错。传入 X-Forwarded-Proto 并在框架里信任它。']],
    1.1,
    [['Bash', 'openssl s_client -connect example.com:443 -servername example.com </dev/null', 'Verify return code: 0 (ok)'], ['Write', '/etc/nginx/conf.d/tls.conf', '写入 24 行'], ['Bash', 'curl -I https://example.com/api/health', 'HTTP/2 200']],
    [['/etc/nginx/conf.d/tls.conf', 'nginx', `server {
    listen 80;
    server_name example.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name example.com;

    ssl_certificate     /etc/nginx/ssl/example.com.fullchain.pem;
    ssl_certificate_key /etc/nginx/ssl/example.com.key;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES256-GCM-SHA384;
    ssl_prefer_server_ciphers off;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 1d;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Forwarded-Port 443;
    }
}
`]]],

  ['ops-nginx-cors-headers', '跨域响应头', ['cors 头', '跨域头', 'preflight', 'access-control', 'options 请求'],
    ['接口跨域怎么解', 'nginx 加 cors 头', 'options 预检 405', '带 cookie 跨域', '允许多个域名跨域'],
    ['简单请求只需响应头，复杂请求要先答预检。', '带凭据时必须回显具体 Origin，不能用 *。', ' ACAO 头要按请求动态返回。'],
    '用 map 根据 $http_origin 判断是否在白名单，是则把 Origin 回写到 Access-Control-Allow-Origin，并设置 Allow-Credentials。预检 OPTIONS 直接在 nginx 返回 204，带上传耗时设 24h。避免把 Access-Control-Allow-Origin 写死 * 又开凭据，浏览器会拒绝。',
    [[['静态写 * 与 credentials 冲突。', '按请求动态回显 Origin。'], 'Allow-Credentials 为 true 时，ACAO 不能是 *。用 map 校验 $http_origin 后回显具体值，安全又兼容。'],
     [['预检失败常见于 Allow-Headers 不全。', '把客户端实际会发的头列全。'], '自定义头如 authorization、x-request-id 必须写进 Allow-Headers，否则预检被拒，请求根本发不出去。']],
    1,
    [['Write', '/etc/nginx/conf.d/cors.conf', '写入 28 行'], ['Bash', 'curl -i -X OPTIONS -H "Origin: https://a.com" -H "Access-Control-Request-Method: POST" https://example.com/api/', 'HTTP/2 204\naccess-control-allow-origin: https://a.com'], ['Bash', 'curl -i -H "Origin: https://evil.com" https://example.com/api/', 'HTTP/2 200 (no ACAO header)']],
    [['/etc/nginx/conf.d/cors.conf', 'nginx', `map $http_origin $cors_origin {
    default "";
    "~^https://(a|b)\\\\.example\\\\.com$" $http_origin;
    "https://app.example.com" $http_origin;
}

server {
    listen 80;
    server_name api.example.com;

    location /api/ {
        add_header Access-Control-Allow-Origin $cors_origin always;
        add_header Access-Control-Allow-Credentials true always;
        add_header Vary Origin always;

        if ($request_method = OPTIONS) {
            add_header Access-Control-Allow-Methods "GET,POST,PUT,DELETE,OPTIONS" always;
            add_header Access-Control-Allow-Headers "authorization,content-type,x-request-id" always;
            add_header Access-Control-Max-Age 86400 always;
            return 204;
        }
        proxy_pass http://127.0.0.1:3000;
    }
}
`]]],

  ['ops-nginx-security-headers', '安全响应头', ['安全响应头', 'hsts', 'x-frame-options', 'content-security-policy', '点击劫持防护'],
    ['怎么给站点加安全头', 'hsts 怎么开', 'iframe 被嵌套怎么防', 'csp 报错资源加载不了', 'xss 防护头有哪些'],
    ['安全头是低成本高收益的防护。', 'CSP 要逐步收紧，一步到位会打挂页面。', 'HSTS 一旦开启撤回困难，先用短 max-age 试。'],
    '常规加 X-Content-Type-Options nosniff、X-Frame-Options SAMEORIGIN、Referrer-Policy strict-origin-when-cross-origin、Permissions-Policy 限制不需要的特性。CSP 先用 report-only 观察上报，稳定后再改成强制。HSTS 从 max-age=300 起步，确认没问题再拉长并考虑 preload。',
    [[['CSP 直接强了会白屏。', 'report-only 是必经阶段。'], 'CSP 一刀切容易拦掉第三方脚本与内联样式。先 Content-Security-Policy-Report-Only 收违规报告，按业务逐个加白名单，再转正式策略。'],
     [['HSTS 开启后短期内无法回退到 http。', '先用小 max-age 观察。'], 'max-age 从几分钟开始，确认全站资源都能走 https、没有混合内容后再拉长。直接设一年风险较大。']],
    1,
    [['Write', '/etc/nginx/conf.d/security.conf', '写入 22 行'], ['Bash', 'curl -sI https://example.com/ | grep -i strict-transport', 'strict-transport-security: max-age=31536000; includeSubDomains'], ['Bash', 'securityheaders.com scan', 'rating: A']],
    [['/etc/nginx/conf.d/security.conf', 'nginx', `add_header X-Content-Type-Options nosniff always;
add_header X-Frame-Options SAMEORIGIN always;
add_header Referrer-Policy strict-origin-when-cross-origin always;
add_header Permissions-Policy "geolocation=(), microphone=()" always;
add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

add_header Content-Security-Policy-Report-Only
    "default-src 'self'; img-src 'self' data: https:; script-src 'self'; style-src 'self' 'unsafe-inline'; report-uri /csp-report" always;

server {
    listen 80;
    server_name example.com;

    location / {
        root /var/www/app/dist;
        try_files $uri $uri/ /index.html;
    }
}
`]]],

  ['ops-nginx-basic-auth', 'Basic 认证保护', ['basic auth', '密码保护后台', 'htpasswd', '访问口令', '认证站点'],
    ['怎么给后台加个密码', 'nginx basic auth 配置', 'htpasswd 怎么生成', '临时维护页面加密码', '认证输了还是能访问'],
    ['basic auth 只挡一道门，安全性弱于登录体系。', '密码文件要用 htpasswd 生成 bcrypt，别存明文。', '记得限制失败次数，防止暴力枚举。'],
    '用 htpasswd -nbB admin 密码 生成条目写入 /etc/nginx/.htpasswd，然后在 location 里加 auth_basic 与 auth_basic_user_file。密码文件权限设为 600 且放在 web 根之外。它适合临时维护页、内部工具，不适合正式用户体系，且一定要在 HTTPS 后使用。',
    [[['.htpasswd 放进网站目录可能被下载。', '放到 web 根之外并收紧权限。'], '把密码文件放在 /etc/nginx 之类非公开路径，权限 600。放到站点目录下，配置失误时就可能被直接下载。'],
     [['basic auth 没有锁定机制。', '叠加限流与 HTTPS。'], '基础认证可以无限次尝试，前面加 limit_req 限制频率，并且只在 HTTPS 下开启，避免凭证明文传输。']],
    1,
    [['Bash', 'htpasswd -nbB admin Str0ngPass', 'admin:$2y$05$9l3m...'], ['Write', '/etc/nginx/conf.d/auth.conf', '写入 14 行'], ['Bash', 'curl -u admin:Str0ngPass -sI https://example.com/admin', 'HTTP/2 200']],
    [['/etc/nginx/conf.d/auth.conf', 'nginx', `server {
    listen 80;
    server_name example.com;

    location /admin {
        auth_basic "Admin Only";
        auth_basic_user_file /etc/nginx/.htpasswd;
        limit_req zone=login burst=5 nodelay;
        proxy_pass http://127.0.0.1:3000;
    }

    location /healthz {
        auth_basic off;
        return 200 "ok\\n";
    }

    location / {
        root /var/www/app/dist;
        try_files $uri $uri/ /index.html;
    }
}
`]]],

  ['ops-nginx-stream-tcp', '四层 TCP 转发', ['tcp 转发', 'stream 模块', '四层代理', 'mysql 代理', 'udp 转发'],
    ['nginx 能转发 mysql 吗', 'stream 模块怎么配', '四层负载均衡', '数据库只暴露给 nginx', 'udp 服务代理'],
    ['stream 工作在四层，与 http 块平级，需要单独模块。', '用它暴露数据库或做端口收敛，后端无需改配置。', '四层转发拿不到应用层信息，日志只能记连接级别。'],
    '在 nginx.conf 顶层加 stream 块，定义 upstream 指向数据库，再用 server 监听 3307 反向代理。这样数据库不用对外暴露，客户端连 nginx 即可。DNS、邮件、游戏服这类 TCP/UDP 服务同样适用，注意负载均衡策略只用轮询、least_conn、hash。',
    [[['stream 与 http 同级，不能放进 http 块。', '需要 --with-stream 编译参数。'], 'stream 块要写在 events 之后、http 之前的同级位置，且 nginx 需编译了 stream 模块，否则启动报错。'],
     [['四层看不到 SQL 内容。', '排障要靠后端日志。'], '四层只做字节转发，无法按 SQL 或路径分流。要做应用层治理得上七层或专门的数据库代理。']],
    1,
    [['Bash', 'nginx -V 2>&1 | grep -o "with-stream"', '--with-stream'], ['Write', '/etc/nginx/nginx.conf', '追加 stream 块'], ['Bash', 'nc -zv example.com 3307', 'Connection to example.com 3307 port [tcp/*] succeeded']],
    [['/etc/nginx/stream-db.conf', 'nginx', `stream {
    upstream db_cluster {
        least_conn;
        server 10.0.0.21:3306 weight=2;
        server 10.0.0.22:3306 weight=1;
    }

    server {
        listen 3307;
        proxy_pass db_cluster;
        proxy_timeout 30s;
        proxy_connect_timeout 5s;
        allow 10.0.0.0/8;
        deny all;
    }

    upstream dns_upstream {
        server 10.0.0.31:53;
        server 10.0.0.32:53;
    }

    server {
        listen 53 udp;
        proxy_pass dns_upstream;
        proxy_responses 1;
    }
}
`]]],
  // ---------------- 服务器部署与守护 ----------------
  ['ops-systemd-service-unit', 'systemd 守护服务', ['systemd 服务', 'service 文件', '进程守护', '开机启动项', 'systemctl'],
    ['怎么让 node 服务一直运行', '服务器重启后服务自动起来', 'systemd unit 怎么写', '服务启动失败看什么', '怎么优雅停止服务'],
    ['长期运行的服务交给 systemd，比 nohup 可靠。', 'Restart=on-failure 配合 RestartSec 控制重试节奏。', '日志用 journalctl -u 查看，StandardOutput 别再写文件。'],
    '写一份 /etc/systemd/system/app.service：WorkingDirectory、EnvironmentFile、ExecStart、Restart=on-failure、RestartSec=5，然后 daemon-reload 并 enable。环境变量走 EnvironmentFile 并设 600 权限。查问题用 journalctl -u app -f，停止时先停服务再维护，避免被自动拉起。',
    [[['enable 才会开机启动，start 只是本次启动。', '两个命令经常漏掉前者。'], 'systemctl enable 负责开机自启，start 只影响当前。配完一定要 enable，否则重启机器服务就没了。'],
     [['Restart=always 会把主动停机也拉起来。', '需要维护时用 stop 或维护模式。'], '维护前 systemctl stop，否则重启指令会被 always 策略立刻拉起。也可以临时用 systemd-run 或改 KillSignal 处理收尾。']],
    1.1,
    [['Read', '/etc/systemd/system/app.service', '读取 14 行'], ['Write', '/etc/systemd/system/app.service', '写入 20 行'], ['Bash', 'systemctl status app', '● app.service - App API\n   Active: active (running)']],
    [['/etc/systemd/system/app.service', 'ini', `[Unit]
Description=App API service
After=network.target postgresql.service
Wants=postgresql.service

[Service]
Type=simple
User=appuser
Group=appgroup
WorkingDirectory=/opt/app
EnvironmentFile=/opt/app/.env
ExecStart=/usr/bin/node /opt/app/dist/main.js
ExecReload=/bin/kill -HUP $MAINPID
KillSignal=SIGTERM
TimeoutStopSec=30
Restart=on-failure
RestartSec=5
LimitNOFILE=65535

[Install]
WantedBy=multi-user.target
`]]],

  ['ops-pm2-cluster-mode', 'PM2 集群模式', ['pm2 集群', 'pm2 配置文件', 'nodejs 进程守护', 'cluster 模式', 'ecosystem.config.js'],
    ['node 服务怎么用 pm2 跑', '怎么利用多核 cpu', 'pm2 内存超限自动重启', 'pm2 日志在哪', '零停机重启 pm2'],
    ['PM2 的 cluster 模式按 CPU 核数起实例。', 'max_memory_restart 能防内存泄漏把机器拖垮。', 'reload 是平滑重启，比 restart 少丢请求。'],
    '用 ecosystem.config.js 描述应用：exec_mode 设为 cluster、instances 设为 max、max_memory_restart 设 800M、env 与 env_production 分开。启动 pm2 startOrReload ecosystem.config.js --env production 可平滑重载。日志默认在 ~/.pm2/logs，记得配 logrotate。',
    [[['instances 不是越多越好。', '留一核给系统与 IO。'], 'cluster 实例数一般等于逻辑核数减一，过多会增加上下文切换与内存总占用，反而更慢。'],
     [['reload 只对 cluster 生效。', 'fork 模式下还是 restart。'], '平滑重载依赖 cluster 模式逐个替换进程。fork 模式用 reload 实际是整体重启，仍会断连接。']],
    1,
    [['Bash', 'pm2 list', '│ id │ name │ mode │ status │\n│ 0  │ api  │ cluster │ online │'], ['Write', 'ecosystem.config.js', '写入 22 行'], ['Bash', 'pm2 reload api', '[PM2] Applying action reloadProcessId on app [api](ids: [ 0, 1 ])']],
    [['ecosystem.config.js', 'js', `module.exports = {
  apps: [
    {
      name: 'api',
      script: 'dist/main.js',
      instances: 'max',
      exec_mode: 'cluster',
      max_memory_restart: '800M',
      kill_timeout: 5000,
      wait_ready: true,
      listen_timeout: 8000,
      env: {
        NODE_ENV: 'development',
        PORT: 3000,
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
      error_file: '/var/log/pm2/api-error.log',
      out_file: '/var/log/pm2/api-out.log',
      merge_logs: true,
      time: true,
    },
  ],
};
`]]],

  ['ops-supervisor-program', 'Supervisor 托管进程', ['supervisor 托管', '进程管理', 'supervisord', '程序崩了自动拉起', '队列 worker 守护'],
    ['python 脚本怎么后台常驻', 'supervisor 配置写法', '进程退出后自动重启', '怎么看进程状态', '多个 worker 怎么管'],
    [' Supervisor 适合管一批异构进程，比 systemd 更轻。', 'autorestart 与 startretries 控制重启策略。', '日志按进程拆分，方便定位是哪一个挂了。'],
    '在 /etc/supervisor/conf.d/worker.conf 里定义 program：command、directory、user、autostart、autorestart、startretries、stderr_logfile。改完 supervisorctl reread && update。用它管队列消费者、定时脚本、OctoPrint 这类工具很顺手，也能同时管 Python 与其他语言进程。',
    [[['startretries 用尽后进入 FATAL 状态。', '需要手动 start 才恢复。'], '连续失败超过 startretries 后 supervisor 会把程序标记为 FATAL，不再自动重试。此时要先修问题再 supervisorctl start。'],
     [['子进程不会自动被收养。', '要么不 fork，要么配合进程组。'], '程序自己 daemon 化后 supervisor 看不到真实进程，容易误判退出。这类程序要么关掉自身 fork，要么用 systemd 的 Type=forking。']],
    1,
    [['Read', '/etc/supervisor/conf.d/worker.conf', '读取 12 行'], ['Write', '/etc/supervisor/conf.d/worker.conf', '写入 16 行'], ['Bash', 'supervisorctl status', 'worker:worker_00   RUNNING   pid 8123, uptime 2:14:03']],
    [['/etc/supervisor/conf.d/worker.conf', 'ini', `[program:worker]
command=/opt/app/venv/bin/python -m worker --queue default
directory=/opt/app
user=appuser
autostart=true
autorestart=true
startsecs=5
startretries=5
stopwaitsecs=20
stdout_logfile=/var/log/app/worker.out.log
stderr_logfile=/var/log/app/worker.err.log
stdout_logfile_maxbytes=50MB
stdout_logfile_backups=5
environment=NODE_ENV="production",LANG="C.UTF-8"
numprocs=2
process_name=%(program_name)s_%(process_num)02d
`]]],

  ['ops-rsync-deploy-sync', 'rsync 增量发布', ['rsync 同步', '增量发布', '远程拷贝', '免密传输', '增量同步'],
    ['怎么只同步改动过的文件到服务器', 'rsync 排除目录', '发布会不会覆盖服务器上的配置', '怎么保留文件权限', '同步前先预览'],
    ['rsync 只传差异，适合静态站与小项目发布。', '-a 保留权限，-z 压缩，--delete 要小心。', '上线前先用 --dry-run 看清将要发生什么。'],
    '用 rsync -az --delete --exclude .env --exclude node_modules ./dist/ deploy@host:/var/www/app/ 发布。关键两点：先 --dry-run 预览；不要用 --delete 对着含上传文件的目录，否则用户数据会被清空。配合 ssh 密钥免密，CI 可直接调用。',
    [[['--delete 是最危险的参数。', '它会按源目录镜像目标。'], '源目录没有的文件会在目标被删。上传目录、运行时生成的缓存千万别纳入同步范围，或者用 --delete-excluded 明确保护。'],
     [['rsync 默认不断点续传。', '加 --partial 支持续传。'], '大文件中断默认丢弃已传部分。加 --partial --progress 可以保留并续传，网络不稳时尤其有用。']],
    1.1,
    [['Write', 'scripts/sync.sh', '写入 18 行'], ['Bash', 'bash scripts/sync.sh --dry-run', 'building file list ... done\n./index.html\n./assets/app.9f3a.js'], ['Bash', 'bash scripts/sync.sh', 'sent 1.2M bytes  received 84 bytes  1.05M bytes/sec']],
    [['scripts/sync.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail

SRC="\${1:-./dist/}"
DEST="\${DEPLOY_HOST:-deploy@example.com}:\${DEPLOY_PATH:-/var/www/app/}"

OPTS=(-az --partial --human-readable --itemize-changes)
EXCLUDES=(--exclude=.env --exclude=node_modules --exclude=.git)

if [ "\${DRY_RUN:-0}" = "1" ]; then
  OPTS+=(--dry-run --info=progress2)
fi

rsync "\${OPTS[@]}" "\${EXCLUDES[@]}" "$SRC" "$DEST"

if [ "\${DRY_RUN:-0}" != "1" ]; then
  ssh "$DEPLOY_HOST" "sudo systemctl reload nginx"
fi
echo "sync done -> $DEST"
`]]],

  ['ops-zero-downtime-restart', '零停机重启', ['零停机切换', '平滑重启', '连接 draining', '旧连接排空', '无缝发布'],
    ['重启服务会不会丢正在处理的请求', 'nginx reload 是平滑的吗', '怎么让长连接用户不受影响', 'pm2 reload 和 restart 区别', '发版期间保持可用'],
    ['零停机的关键是先起新进程再退旧进程。', '负载均衡场景先摘流量再等待存量请求结束。', '数据库迁移要兼容新旧版本，否则回滚困难。'],
    '无状态服务用 nginx upstream 把节点权重调零，等存量请求结束再重启，然后恢复权重。单机场景用 PM2 reload 或 systemd 的 ExecReload 做优雅退出：内核会等 keep-alive 连接处理完。有 WebSocket 或长轮询时要额外等待或主动通知客户端重连。',
    [[['优雅退出不等于零感知。', '长连接必须显式处理。'], '短请求靠内核与 upstream 排空就够了，WebSocket 这类长连接需要先发关闭帧或引导客户端重连，否则仍会看到中断。'],
     [['摘流量后要给足够等待窗口。', '太长会拖慢发布，太短会丢请求。'], '观察正常请求时长分布，把 drain 时间设为 P99 的两倍左右，再配合强制超时兜底。']],
    1.1,
    [['Read', 'scripts/drain.sh', '读取 12 行'], ['Write', 'scripts/drain.sh', '写入 20 行'], ['Bash', 'bash scripts/drain.sh web-1', 'weight=0, waited 12s, in-flight=0']],
    [['scripts/drain.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail

NODE="\${1:?usage: drain.sh NODE}"
CONF="/etc/nginx/conf.d/upstream.conf"

echo "== 摘除流量 =="
sudo sed -i "s/\\(server .*\${NODE}.*:\\)[0-9]*;/\\10;/" "$CONF"
sudo nginx -t && sudo nginx -s reload

echo "== 等待存量请求 =="
for i in $(seq 1 30); do
  inflight=$(ss -tn state established "( sport = :80 )" | wc -l)
  echo "in-flight=$inflight"
  [ "$inflight" -le 2 ] && break
  sleep 1
done

sudo systemctl restart app-api
sleep 3
curl -sf http://127.0.0.1:3000/health

echo "== 恢复流量 =="
sudo sed -i "s/\\(server .*\${NODE}.*:\\)0;/\\11;/" "$CONF"
sudo nginx -s reload
echo "drain complete"
`]]],

  ['ops-keepalived-vip', 'Keepalived 主备', ['keepalived', '虚拟 ip', 'vip 漂移', '双机热备', '高可用切换'],
    ['两台服务器怎么做故障切换', '虚拟 ip 怎么配', 'keepalived 检查脚本', '主挂了多久切过去', '脑裂怎么避免'],
    ['Keepalived 用 VRRP 决定谁持有 VIP。', '健康检查失败会降低优先级，触发漂移。', '两台要时钟一致、组播可达，避免双主。'],
    '两台机器装 keepalived，一台 MASTER 一台 BACKUP，配 virtual_router_id、priority 与 virtual_ipaddress。用 vrrp_script 定期检查应用端口，check 失败则 weight 减扣，优先级低于对端即发生漂移。注意安全组放行 VRRP 协议（112）与组播地址。',
    [[['安全组不放行 VRRP 会导致双主。', '协议号 112 与组播都要放行。'], 'VRRP 使用 IP 协议号 112 与 224.0.0.18。云安全组只放 TCP/UDP 会导致两台都认为对方挂了，出现双主。'],
     [['检查脚本只看进程存在不够。', '要探真实端口与健康接口。'], 'vrrp_script 应该 curl 健康接口或探测端口，而不是 ps 看进程。进程假死时仍持有 VIP，故障无法转移。']],
    1,
    [['Read', '/etc/keepalived/keepalived.conf', '读取 18 行'], ['Write', '/etc/keepalived/keepalived.conf', '写入 26 行'], ['Bash', 'ip addr show eth0 | grep inet', 'inet 10.0.0.100/24 brd 10.0.0.255 scope global eth0']],
    [['/etc/keepalived/keepalived.conf', 'conf', `global_defs {
  router_id app_lb_1
  enable_script_security
}

vrrp_script chk_app {
  script "/usr/local/bin/check-app.sh"
  interval 2
  weight -30
  fall 3
  rise 2
}

vrrp_instance VI_APP {
  state MASTER
  interface eth0
  virtual_router_id 51
  priority 100
  advert_int 1
  authentication {
    auth_type PASS
    auth_pass change-me
  }
  virtual_ipaddress {
    10.0.0.100/24 dev eth0 label eth0:vip
  }
  track_script {
    chk_app
  }
  notify_master "/usr/local/bin/vip-up.sh"
  notify_backup "/usr/local/bin/vip-down.sh"
}
`]]],

  ['ops-ufw-firewall-open', '防火墙放行', ['ufw 放行', '防火墙规则', '端口开放', '云安全组', 'iptables 基础'],
    ['服务器端口开了却访问不了', 'ufw 怎么放行 443', '云主机安全组和 ufw 都要配吗', '怎么查看当前规则', '封禁端口怎么做'],
    ['云服务器通常有安全组与系统防火墙两层。', '先查安全组再查 ufw，别只改一层。', '规则按最小必要开放，数据库端口绝不暴露公网。'],
    '排查顺序：云控制台安全组 → 系统 ufw/iptables → 应用是否监听 0.0.0.0。放行用 sudo ufw allow 443/tcp，限制来源可写 from 1.2.3.4 to any port 22。MySQL、Redis 这类只允许内网或指定 IP，绝不对 0.0.0.0 开放。',
    [[['安全组和系统防火墙是叠加关系。', '任意一层拦住都访问不通。'], '云安全组、ufw、应用绑定地址三者都可能拦。排查看监听地址、本机 curl、外部 curl 三个层次，能快速定位是哪一层。'],
     [['直接开放数据库公网端口风险极高。', '只给应用所在机器授权。'], '数据库端口开公网容易被扫描爆破。只在安全组里放通应用服务器的 IP，或用内网地址加跳板机。']],
    1,
    [['Bash', 'ufw status verbose', 'Status: active\n443/tcp ALLOW IN Anywhere\n22/tcp  ALLOW IN 1.2.3.4'], ['Write', 'docs/firewall.md', '写入 10 行'], ['Bash', 'ufw reload', 'Firewall reloaded']],
    [['setup-firewall.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail

ufw --force reset
ufw default deny incoming
ufw default allow outgoing

ufw allow from 1.2.3.4 to any port 22 proto tcp
ufw allow 80/tcp
ufw allow 443/tcp

# 数据库只对内网开放
ufw allow from 10.0.0.0/8 to any port 3306 proto tcp

ufw --force enable
ufw status numbered
`]]],

  ['ops-swap-space-setup', 'Swap 交换分区', ['swap 扩容', '内存不足', '交换分区', 'swapoff', '内存告警'],
    ['服务器内存快满了怎么办', '怎么加 swap', 'swap 会影响性能吗', 'oom 之前能不能顶一下', '容器宿主机需要 swap 吗'],
    ['Swap 是内存耗尽前的缓冲，不是扩容替代品。', '生产建议 swappiness 设低，避免频繁换页拖慢响应。', '数据库主机一般关掉 swap 或严格控制使用。'],
    '用 fallocate 建 4G 文件，chmod 600 后 mkswap、swapon，并写入 /etc/fstab 持久化。把 vm.swappiness 调到 10~30，减少无谓换页。Swap 只能防止突发 OOM，长期还是得加内存或优化进程；MySQL 这类延迟敏感服务最好禁用。',
    [[['swappiness=0 不等于完全不用 swap。', '内核仍可能在内存紧张时使用。'], 'swappiness 是换页倾向而非开关。要彻底禁用用 swapoff -a，但对多数业务不建议。'],
     [[' Swap 放在机械盘上会很慢。', '优先 SSD，并监控 si/so。'], '频繁换入换出在机械盘上是灾难。用 vmstat 看 si/so 判断是否真的在抖动，必要时直接加内存。']],
    1,
    [['Bash', 'free -h', '              total  used  free  swap\nMem:          3.7Gi  3.4Gi  120Mi  0B'], ['Bash', 'sudo fallocate -l 4G /swapfile && sudo mkswap /swapfile', 'Setting up swapspace version 1, size = 4 GiB'], ['Bash', 'sudo swapon /swapfile && free -h', 'Swap:         4.0Gi  0B   4.0Gi']],
    [['setup-swap.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail

SIZE_GB="\${1:-4}"

if [ -f /swapfile ]; then
  echo "swap already exists"
  exit 0
fi

fallocate -l "\${SIZE_GB}G" /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile

grep -q '/swapfile' /etc/fstab || \\
  echo '/swapfile none swap sw 0 0' >> /etc/fstab

sysctl -w vm.swappiness=20 >/dev/null
echo 'vm.swappiness=20' > /etc/sysctl.d/99-swap.conf

free -h
`]]],

  ['ops-lvm-expand-disk', '磁盘在线扩容', ['磁盘扩容', 'lvm 扩展', '分区扩容', '云盘扩容', '空间不足'],
    ['云服务器磁盘满了怎么扩', 'lvextend 怎么用', '扩容后 df 没变', '分区和文件系统一起扩', '扩容会丢数据吗'],
    ['扩容分三步：扩大块设备、扩展逻辑卷、扩展文件系统。', 'df 没变通常是漏了 resize2fs/xfs_growfs。', '操作前快照备份，虽然在线扩容一般安全。'],
    '先在云控制台扩容云盘，然后在系统里 rescan SCSI 设备，lvextend -l +100%FREE /dev/vg/root，最后按文件系统选 resize2fs 或 xfs_growfs。df 立即变大。操作前做快照，扩容过程中不要强制重启。',
    [[['扩容块设备后分区表不会自动跟上。', '需要 parted 调整分区或直接扩 LV。'], '云盘容量增加后，lsblk 能看到但 fdisk 分区没变。若使用 LVM，直接 lvextend 即可；无 LVM 要先扩分区。'],
     [['xfs 用 xfs_growfs，ext4 用 resize2fs。', '命令用错会报错但不损坏数据。'], '两种文件系统扩容命令不同：ext 系在线 resize2fs，xfs 必须挂载状态下 xfs_growfs，别混用。']],
    1,
    [['Bash', 'df -h /', '/dev/mapper/vg-root  98G  95G  3.0G  97% /'], ['Bash', 'lsblk', 'vda  110G\n└─vda1 110G'], ['Bash', 'lvextend -l +100%FREE /dev/vg/root && resize2fs /dev/vg/root', 'Resizing filesystem  Size of the filesystem is now 274877906944 bytes.']],
    [['expand-disk.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail

echo "== 重新扫描 SCSI 设备 =="
echo 1 | tee /sys/class/block/vda/device/rescan

echo "== 扩展物理卷 =="
pvresize /dev/vda1

echo "== 扩展逻辑卷 =="
lvextend -l +100%FREE /dev/vg/root

echo "== 扩展文件系统 =="
FSTYPE=$(lsblk -no FSTYPE /dev/vg/root)
case "$FSTYPE" in
  ext4) resize2fs /dev/vg/root ;;
  xfs)  xfs_growfs / ;;
  *)    echo "unknown fs: $FSTYPE"; exit 1 ;;
esac

df -h /
`]]],

  ['ops-deploy-user-permission', '部署用户与属主', ['部署用户权限', 'chown 属主', 'sudo 免密', '目录权限', 'www-data'],
    ['网站目录应该属于谁', 'nginx 读不到文件', '给部署账号最小权限', 'chown -R 会不会太危险', '上传目录不可执行怎么设'],
    ['运行用户与部署用户分开，权限各自最小化。', 'web 根只读给服务账号，上传目录给写权限但禁止执行。', 'sudo 只放行必要的重载命令。'],
    '建 deploy 用户用于发布，应用以 appuser 运行，web 根 chown appuser:appgroup 且 755。nginx 用 www-data 时需要读权限，上传目录单独 770 并去掉执行位。sudoers 只给 deploy 用户免密执行 systemctl reload nginx，其它命令一律拒绝。',
    [[['chown -R 到站点根会把配置也改掉。', '只改需要的目录。'], '不要对整个站点递归 chown，容易把 nginx 配置与日志目录的属主也改掉。按目录分别设置，并保持与进程运行用户一致。'],
     [['上传目录给了执行权限风险极大。', '去掉 x 位并单独 location 处理。'], '上传目录一旦可执行，被植入脚本就能被直接访问执行。去掉执行权限，并在 nginx 里对该路径关闭脚本解析。']],
    1,
    [['Bash', 'ls -ld /var/www/app', 'drwxr-xr-x 5 root root root 4096 app'], ['Write', 'scripts/fix-perms.sh', '写入 18 行'], ['Bash', 'bash scripts/fix-perms.sh', 'perms fixed']],
    [['scripts/fix-perms.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail

ROOT="/var/www/app"
USER_APP="appuser"
GROUP_APP="appgroup"

install -d -m 750 -o "$USER_APP" -g "$GROUP_APP" "$ROOT"
chown -R "$USER_APP":"$GROUP_APP" "$ROOT/dist" "$ROOT/tmp"
chown root:"$GROUP_APP" "$ROOT/.env"
chmod 640 "$ROOT/.env"

find "$ROOT/uploads" -type d -exec chmod 770 {} +
find "$ROOT/uploads" -type f -exec chmod 660 {} +

chmod 755 "$ROOT"
echo "perms fixed"
`]]],

  ['ops-env-file-permission', '服务器 env 文件安全', ['服务器 env 权限', 'env 文件泄露', '密钥文件权限', '配置注入', '.env 被读取'],
    ['服务器上的 .env 该谁可读', '怎么防止配置被别的进程读', 'env 文件会不会被打包发布', '密钥存在文件里安全吗', '环境变量泄露排查'],
    ['env 文件权限要收紧到服务账号，目录也不能全局可读。', '构建产物里不要带 .env，否则可能被静态托管出去。', '真正的密钥应放 KMS 或 vault。'],
    '把 .env 放到 web 根之外，属主设为服务账号、权限 600，父目录 700。Docker 场景不要把 .env COPY 进镜像，改用 env_file 或 secret。部署脚本里输出配置前先过滤敏感字段，日志中统一脱敏，定期轮换泄露风险高的凭据。',
    [[['web 根下的 .env 可能被直接下载。', '解析器故障时会当纯文本返回。'], 'PHP 或前端静态服务器配置失误时，.env 可能作为静态文件被访问。务必放到 web 根之外并禁止相应 location。'],
     [['打进镜像的密钥会随镜像分发。', '用 secret 或运行时挂载。'], 'COPY .env 进镜像后，任何能拿到镜像的人都能解出密钥。用 BuildKit secret 或运行时挂载更合适。']],
    1,
    [['Bash', 'ls -l /opt/app/.env', '-rw-r--r-- 1 root root 1.2K .env'], ['Write', 'scripts/secure-env.sh', '写入 14 行'], ['Bash', 'bash scripts/secure-env.sh', '-rw------- 1 appuser appgroup /opt/app/.env']],
    [['scripts/secure-env.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail

FILE="\${1:-/opt/app/.env}"
OWNER="\${2:-appuser:appgroup}"

chown "$OWNER" "$FILE"
chmod 600 "$FILE"

DIR=$(dirname "$FILE")
chown root:root "$DIR"
chmod 700 "$DIR"

if command -v git >/dev/null && [ -d .git ]; then
  grep -q '^\\.env$' .gitignore || echo '.env' >> .gitignore
fi

ls -l "$FILE"
`]]],

  ['ops-logrotate-nginx', '日志切割配置', ['日志切割', 'logrotate 配置', 'nginx 日志归档', '日志压缩', '旧日志清理'],
    ['nginx 日志一直涨怎么切', 'logrotate 每天执行吗', '切割后 nginx 还在写旧文件', '怎么保留 30 天日志', '切割要重启服务吗'],
    ['logrotate 靠 cron 定时触发，配合 copytruncate 或信号重开。', 'nginx 用 reopen 信号而不是 restart。', '压缩与保留份数要权衡磁盘。'],
    '写 /etc/logrotate.d/app：daily、rotate 30、compress、missingok、notifempty，动作用 create 重建并用 postrotate 执行 nginx -s reopen。用 copytruncate 可以不通知应用但可能丢几行，关键日志优先用信号方式。',
    [[['切割瞬间日志可能丢几行。', '用信号 reopen 而不是 copytruncate。'], 'copytruncate 会先复制再清空，期间写入的日志可能丢失。用 nginx -s reopen 让它重新打开文件更稳妥。'],
     [['compress 会延迟一个周期才压缩。', '磁盘紧张时去掉 delaycompress。'], '默认 compress 配合 delaycompress，最新一份不压缩。磁盘吃紧可以去掉 delaycompress，让切割后立即压缩。']],
    1,
    [['Bash', 'logrotate -d /etc/logrotate.d/app', 'considering log /var/log/app/access.log\n  log does not need rotating'], ['Write', '/etc/logrotate.d/app', '写入 18 行'], ['Bash', 'logrotate -vf /etc/logrotate.d/app', 'rotating pattern: /var/log/app/*.log  daily (30 rotations)']],
    [['/etc/logrotate.d/app', 'conf', `/var/log/app/*.log {
    daily
    rotate 30
    missingok
    notifempty
    compress
    delaycompress
    dateext
    dateformat -%Y%m%d
    sharedscripts
    create 0640 appuser appgroup
    postrotate
        if [ -f /run/nginx.pid ]; then
            kill -USR1 "$(cat /run/nginx.pid)"
        fi
        systemctl reload app-api >/dev/null 2>&1 || true
    endscript
}
`]]],

  ['ops-crontab-backup-job', '定时备份任务', ['定时备份任务', 'crontab 配置', '备份脚本', '凌晨执行', 'cron 环境变量'],
    ['每天凌晨备份数据库怎么配', 'crontab 怎么写', 'cron 执行的脚本没效果', '备份要保留多少份', '怎么确认定时任务真的跑了'],
    ['cron 的环境变量与交互 shell 完全不同。', '脚本里用绝对路径，并显式加载 PATH。', '要有日志与退出码告警，否则静默失败。'],
    '用 crontab -e 写 0 3 * * * /opt/scripts/backup.sh >> /var/log/backup.log 2>&1。脚本首行 set -euo pipefail，所有命令用绝对路径。加锁防止上一次没跑完又启动，结束后校验备份文件并发告警，最后按保留策略删除旧备份。',
    [[['cron 没有继承你的 shell 配置。', 'PATH 与变量都要显式给。'], 'cron 启动的进程几乎不带环境变量，which 出来的命令也可能找不到。脚本里 export PATH 并全部使用绝对路径。'],
     [['任务静默失败最难发现。', '记录退出码并告警。'], '每次运行把退出码与耗时写入日志，非 0 时发消息，并加 flock 避免并发重入。']],
    1.1,
    [['Bash', 'crontab -l', '0 3 * * * /opt/scripts/backup.sh >> /var/log/backup.log 2>&1'], ['Write', '/opt/scripts/backup.sh', '写入 26 行'], ['Bash', 'tail -5 /var/log/backup.log', '2026-01-02 03:00:03 backup ok, size=482M, keep=14']],
    [['/opt/scripts/backup.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

LOCK=/var/run/app-backup.lock
exec 9>"$LOCK"
flock -n 9 || { echo "another backup running"; exit 1; }

DATE=$(date +%Y%m%d-%H%M%S)
OUT=/backup/db-$DATE.sql.gz
mkdir -p /backup

echo "[$DATE] start"
mysqldump --single-transaction --routines --triggers \\
  -h 127.0.0.1 -u backup -p"$DB_PASS" shop | gzip > "$OUT"

test -s "$OUT"
echo "[$DATE] backup ok, size=$(du -h "$OUT" | cut -f1)"

find /backup -name 'db-*.sql.gz' -mtime +14 -delete
echo "[$DATE] done"
`]]],

  ['ops-ssh-key-login', '密钥登录加固', ['密钥登录', 'ssh 免密', 'disable password', 'authorized_keys', 'ssh 加固'],
    ['怎么禁用密码登录', 'ssh 密钥怎么配', 'authorized_keys 权限', '换了电脑怎么登录', '服务器登录慢'],
    ['公钥登录比密码安全得多，密码登录应关闭。', '私钥不能给任何人，公钥放 authorized_keys。', '改 PasswordAuthentication 前先确认密钥可登录。'],
    '本地 ssh-keygen -t ed25519 生成密钥，ssh-copy-id 把公钥写入服务器。确认能登录后，再在 sshd_config 设 PasswordAuthentication no、PermitRootLogin no，重启 sshd。改之前一定要另开一个会话验证，否则容易把自己锁在外面。',
    [[['改 sshd 前必须保留一个可用会话。', '否则配置错误会被关在门外。'], '先在另一个终端确认密钥能登录，再改 PasswordAuthentication。云服务器还要确认控制台可用，以备救急。'],
     [['ed25519 比 rsa 更短更安全。', '老系统不支持时才退回 rsa。'], '新密钥用 ed25519，兼容性有问题再用 rsa 4096。私钥设置密码短语并通过 agent 管理。']],
    1,
    [['Bash', 'ssh-copy-id -i ~/.ssh/id_ed25519.pub user@host', 'Number of key(s) added: 1'], ['Read', '/etc/ssh/sshd_config', '读取 8 行'], ['Bash', 'ssh -o PreferredAuthentications=publickey user@host whoami', 'user']],
    [['hardening-sshd.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail

cp /etc/ssh/sshd_config /etc/ssh/sshd_config.bak

sed -i 's/^#*PasswordAuthentication.*/PasswordAuthentication no/' \\
  /etc/ssh/sshd_config
sed -i 's/^#*PermitRootLogin.*/PermitRootLogin prohibit-password/' \\
  /etc/ssh/sshd_config
sed -i 's/^#*PubkeyAuthentication.*/PubkeyAuthentication yes/' \\
  /etc/ssh/sshd_config

echo 'Port 22' > /etc/ssh/sshd_config.d/00-port.conf
sshd -t
systemctl reload sshd
echo "sshd hardened, keep current session open"
`]]],

  ['ops-ssh-port-change', '修改 SSH 端口', ['改 ssh 端口', 'ssh port', '22 端口扫描', '自定义端口', 'ssh 连接被拒'],
    ['怎么换 ssh 端口', '22 被打要不要换', '换了端口连不上', '防火墙要一起改吗', '改端口真能防攻击吗'],
    ['改端口只能减少噪音，真正防护靠密钥与 fail2ban。', '改的时候要同步安全组与 ufw，否则连不上。', '先验证新端口可用再断开旧会话。'],
    '改 sshd_config 的 Port 2222，同时放行防火墙与安全组，reload sshd，另开会话验证后再退出。务必备好控制台救援途径。更有效的做法是禁用密码登录、限制来源 IP、装 fail2ban，改端口本身收益有限。',
    [[['安全组没放行新端口等于自我封锁。', '两处都要改。'], '云安全组和系统防火墙必须同步放行新端口。只改一处会导致既不能用新端口，也可能旧端口已关而失联。'],
     [['端口改了但暴力破解依旧。', '安全靠认证方式与限流。'], '扫描器很快会找到新端口。真正的防护是关闭密码登录、使用密钥，并配合 fail2ban 或安全组来源限制。']],
    1,
    [['Bash', 'sshd -T | grep -E "^port|^passwordauthentication"', 'port 2222\npasswordauthentication no'], ['Bash', 'ufw allow 2222/tcp', 'Rule added'], ['Bash', 'nc -zv example.com 2222', 'Connection to example.com 2222 port [tcp/ssh] succeeded']],
    [['change-ssh-port.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail

NEW_PORT="\${1:-2222}"

echo "current port: $(sshd -T | awk '/^port /{print $2}')"

printf '\nPort %s\n' "$NEW_PORT" > /etc/ssh/sshd_config.d/10-port.conf

ufw allow "$NEW_PORT"/tcp
firewall-cmd --add-port="$NEW_PORT"/tcp --permanent 2>/dev/null || true

sshd -t
systemctl reload sshd

echo "verify with: ssh -p $NEW_PORT user@host"
echo "do NOT close this session until the new port works"
`]]],

  ['ops-timezone-ntp-sync', '时区与时间同步', ['时区设置', '时间不同步', 'ntp 配置', '服务器时间快了', '定时任务时间错'],
    ['服务器时间和本地差 8 小时', '时区怎么改成上海', 'ntp 不同步会怎样', '证书校验报时间错误', '容器里时间不对'],
    ['时区与时钟是两件事，要分别处理。', '系统时区用 timedatectl 设置，时钟用 chrony 同步。', '时间偏差大会导致证书、签名与定时任务异常。'],
    '用 timedatectl set-timezone Asia/Shanghai 改时区，装 chrony 并让它同步公共 NTP，检查 timedatectl status 中 System clock synchronized 为 yes。容器一般继承宿主时区，如需固定可在 compose 挂载 /etc/localtime 或设 TZ。',
    [[['时间偏差超过证书容忍范围会直接握手失败。', '症状常表现为部分请求莫名报错。'], 'HTTPS 证书校验对时间敏感，偏差几分钟就可能报 certificate has expired 或 not yet valid。先对时再看其它问题。'],
     [['容器时间漂移常见于笔记本休眠。', '宿主校时后重启容器或挂载 localtime。'], '开发机休眠后 Docker Desktop 时钟常滞后，容器内时间跟着错。同步宿主并重启容器即可。']],
    1,
    [['Bash', 'timedatectl status', 'Local time: Fri 2026-01-02 18:05:11 CST\nSystem clock synchronized: yes'], ['Bash', 'chronyc tracking', 'Reference ID    : C2EE130B (ntp1.example.com)\nSystem time     : 0.000123456 seconds fast'], ['Bash', 'date', 'Fri Jan  2 18:05:12 CST 2026']],
    [['fix-time.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail

timedatectl set-timezone Asia/Shanghai
timedatectl set-ntp true

apt-get install -y chrony || yum install -y chrony
systemctl enable --now chronyd || systemctl enable --now chrony

sleep 2
chronyc makestep || true
chronyc tracking
timedatectl status
`]]],

  ['ops-hosts-override-test', 'hosts 解析测试', ['hosts 解析', '域名指向测试', '本地 hosts', '改 hosts 生效', '解析不生效'],
    ['怎么在不改 dns 的情况下测试域名', 'hosts 改了没用', '访问的还是旧服务器', 'hosts 和 dns 谁优先', 'curl 指定解析'],
    ['hosts 是本地最高优先级解析，改完立即生效但可能被 DNS 缓存绕过。', '浏览器有自己的 DNS 缓存，curl 也会受 nscd 影响。', '临时测试更推荐用 curl --resolve。'],
    '在 /etc/hosts 加 1.2.3.4 new.example.com 可强制解析，改完立即生效；不生效通常是拼写、多空格或浏览器/系统 DNS 缓存，清缓存或重启对应服务。临时测试不想改文件，用 curl --resolve new.example.com:443:1.2.3.4 https://... 更干净。',
    [[['改 hosts 后浏览器仍连旧地址。', '可能是 DoH 或浏览器缓存。'], '浏览器开启 DNS over HTTPS 后会绕过系统 hosts。测试时用 curl 或关闭 DoH，否则会误判配置没生效。'],
     [['curl --resolve 是最干净的临时解析手段。', '不动系统文件，也不会污染他人。'], '用 curl --resolve host:port:ip 直接指定解析，测完即失效，比改 hosts 更适合一次性验证。']],
    1,
    [['Bash', 'getent hosts example.com', '1.2.3.4        example.com'], ['Bash', 'curl --resolve example.com:443:10.0.0.5 -skI https://example.com/', 'HTTP/2 200'], ['Bash', 'ipconfig /flushdns', 'Successfully flushed the DNS Resolver Cache.']],
    [['switch-dns-entry.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail

HOST="example.com"
IP="\${1:?usage: switch-dns-entry.sh IP}"
LINE="$IP $HOST"

cp /etc/hosts /etc/hosts.bak
grep -vE "^[^#]*\\s$HOST(\\s|$)" /etc/hosts > /tmp/hosts.new
echo "$LINE" >> /tmp/hosts.new
install -m 644 /tmp/hosts.new /etc/hosts

getent hosts "$HOST"
curl -sk -o /dev/null -w "%{http_code}\\n" "https://$HOST/"
`]]],

  ['ops-load-average-triage', '负载过高排查', ['负载过高', 'load average', 'cpu 跑满', '负载和 cpu 关系', '服务器卡顿'],
    ['load 很高但 cpu 不高', 'load average 三列含义', '怎么找出吃 cpu 的进程', 'io 等待算负载吗', '负载多少算正常'],
    ['load 表示可运行与不可中断任务数，不只是 CPU。', 'IO wait、D 状态进程都会抬高 load。', '先看 load 与核数比例，再看 top/iostat 定位类型。'],
    'load 与 CPU 核数比较：8 核机器 load 8 算满载。load 高但 CPU 空闲通常是 IO 等待或大量 D 状态进程，用 iostat -x 1 与 ps -eo stat 看。CPU 型用 top -c 找占用进程，内存型结合 free 与 vmstat 的 si/so。定位后再决定扩容、优化还是限流。',
    [[['load 会算上不可中断的 IO 进程。', '所以它高不一定代表 CPU 忙。'], '磁盘卡死时进程处于 D 状态，load 飙升但 CPU 使用率很低。先看 iostat 的 %util 与 await。'],
     [['三列是 1、5、15 分钟均值。', '趋势比单点更有意义。'], '1 分钟高而 15 分钟低说明刚起峰值；三项都高才是持续过载，需要继续拆分原因。']],
    1.1,
    [['Bash', 'uptime', 'load average: 18.42, 12.10, 7.33'], ['Bash', 'ps -eo stat,pid,comm | grep -c "^D"', '9'], ['Bash', 'iostat -x 1 2', 'Device  util  await  sda  98.2  412.5']],
    [['triage-load.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

echo "== load / cores =="
uptime
echo "cores: $(nproc)"

echo "== top cpu =="
ps -eo pid,ppid,pcpu,pmem,comm --sort=-pcpu | head -8

echo "== uninterruptible (D) =="
ps -eo stat,pid,wchan:20,comm | awk '$1 ~ /D/'

echo "== io =="
iostat -x 1 2 | tail -20

echo "== memory / swap =="
free -h
vmstat 1 3 | tail -3
`]]],

  ['ops-service-autostart-check', '重启后自启排查', ['重启后服务恢复', '自启顺序', '服务没起来', '开机启动失败', '依赖服务未就绪'],
    ['服务器重启后网站打不开', '为什么有的服务没自启', '服务启动早于数据库', '自启排错看哪里', '怎么确保依赖顺序'],
    ['先看 enabled 状态，再看 journal 里的启动失败原因。', '依赖未就绪常见于网络与数据库，用 After/Wants 声明。', '失败重启策略与启动超时也要检查。'],
    '确认 systemctl is-enabled app，再看 systemctl status 与 journalctl -u app -b 定位上次启动失败原因。依赖未就绪就补 After=postgresql.service 与 Restart=on-failure；数据库没起来时应用重试几次通常能恢复。网络类服务加 After=network-online.target。',
    [[['重启后偶发不自启，多为启动太快。', '加 Wants/After 或 Restart 策略。'], '应用与数据库同时启动时容易抢跑。给应用配 Restart=on-failure 与 RestartSec，即使首次连不上也会自动重试。'],
     [['enabled 不代表现在 running。', '两者状态要分开确认。'], 'is-enabled 只说明会开机启动，当前是否在跑要看 is-active。排查时两个命令都要执行。']],
    1,
    [['Bash', 'systemctl is-enabled app', 'enabled'], ['Bash', 'journalctl -u app -b --no-pager | tail -15', 'connect ECONNREFUSED 127.0.0.1:5432'], ['Bash', 'systemctl list-dependencies app', 'app.service\n├─postgresql.service\n└─network.target']],
    [['enable-dependency.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail

UNIT="\${1:-app.service}"

systemctl daemon-reload
systemctl enable "$UNIT"
systemctl add-wants multi-user.target postgresql.service || true

systemctl cat "$UNIT"
systemctl restart "$UNIT"
sleep 3
systemctl --no-pager --full status "$UNIT" | head -12
`]]],
  // ---------------- 日志排查 ----------------
  ['ops-journalctl-service', 'journalctl 查服务', ['journalctl 查询', '服务日志查看', 'journal 日志', 'systemd 日志', '按时间查日志'],
    ['怎么查 systemd 服务的日志', ' journalctl 怎么用', '服务崩溃前的日志在哪', '怎么看最近一小时报错', '日志太多怎么过滤'],
    ['journalctl 是 systemd 系统的统一日志入口。', '-u 按服务过滤，--since/--until 限时间，-p err 只看错误。', '配合 -f 实时跟踪，排查完记得退出避免占用。'],
    '用 journalctl -u app -p err --since "1 hour ago" 看最近一小时的错误；加 -n 200 控制条数，-o cat 只输出正文。实时跟踪用 journalctl -fu app。日志量大时先用 -S/-U 精确时间段，比翻全量快得多。',
    [[['-p 接受优先级名或数字。', 'err 等价于 3。'], 'journalctl -p 可以按优先级筛选，err、warning、info 都能用，也可以写数字。组合 -u 与时间范围能很快缩小到可疑区间。'],
     [['默认只显示当前启动周期的日志。', '跨重启要看 -b -1。'], '不带 -b 只查本次开机后的记录。服务上次重启前崩溃的日志要用 journalctl -b -1 -u app。']],
    1,
    [['Bash', 'journalctl -u app -p err --since "1 hour ago"', '-- Logs begin at ...\nJan 02 09:14:02 app[812]: ECONNREFUSED 127.0.0.1:6379'], ['Write', 'scripts/log-check.sh', '写入 16 行'], ['Bash', 'bash scripts/log-check.sh app', 'errors in last 60m: 17']],
    [['scripts/log-check.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

UNIT="\${1:-app}"
SINCE="\${2:-1 hour ago}"

echo "== 错误统计 =="
journalctl -u "$UNIT" -p err --since "$SINCE" --no-pager | wc -l

echo "== 最近 20 条 =="
journalctl -u "$UNIT" -p warning --since "$SINCE" -n 20 --no-pager -o cat

echo "== 重启历史 =="
journalctl -u "$UNIT" --no-pager | grep -E "Started|Stopped|Failed" | tail -10
`]]],

  ['ops-dmesg-kernel-ring', '内核日志分析', ['dmesg 内核日志', '内核环形缓冲区', '硬件报错', '驱动加载失败', 'dmesg 被清空'],
    ['服务器卡死看什么日志', 'dmesg 里有无硬件错误', '磁盘 io 报错在哪看', '驱动加载失败怎么查', '为什么 dmesg 是空的'],
    ['dmesg 读的是内核环形缓冲区，容量有限会被冲掉。', '硬件、文件系统、OOM 的线索都在里面。', '持久化要依赖 journald 或独立日志文件。'],
    '用 dmesg -T --level=err,warn 看带人类可读时间的错误与告警，重点找 I/O error、EXT4-fError、call trace、out of memory。缓冲区被冲掉时改用 journalctl -k。排查硬件故障要结合 smartctl 与 IPMI 日志交叉验证。',
    [[['dmesg 默认输出的时间是开机秒数。', '-T 转成可读时间。'], 'dmesg -T 把时间戳转为本地时间，便于与业务日志对齐。没有 -T 时要结合 uptime 换算。'],
     [['环形缓冲区容量有限。', '重要内核日志应配置持久化。'], '机器长期运行后早期消息会被覆盖。把内核日志交给 journald 或 rsyslog 落盘，才能回溯更早的问题。']],
    1,
    [['Bash', 'dmesg -T --level=err,warn | tail -20', '[Fri Jan  2 09:14:02 2026] sd 0:0:0:0: [sda] Unrecoverable read error'], ['Bash', 'journalctl -k --no-pager | grep -i oom | tail -5', 'Out of memory: Killed process 8123 (node)'], ['Bash', 'smartctl -a /dev/sda | grep -i reallocated', '5 Reallocated_Sector_Ct   100   100   001    Pre-fail  Always   0']],
    [['kernel-log-check.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

echo "== dmesg 错误 =="
dmesg -T --level=err,warn | tail -30

echo "== 持久化内核日志 =="
journalctl -k --since "1 day ago" --no-pager | \\
  grep -Ei 'error|fail|oom|I/O|call trace' | tail -20

echo "== 磁盘健康 =="
for d in /dev/sd?; do
  echo "-- $d"
  smartctl -H "$d" 2>/dev/null | grep -E 'result|SMART'
done
`]]],

  ['ops-nginx-4xx-spike', '4xx 突增分析', ['4xx 突增', '大量 404', '扫描器请求', '错误状态码统计', '接口 403 增多'],
    ['突然一堆 404 是什么', '日志里全是扫描器怎么办', '403 变多是被封了吗', '4xx 和 5xx 分开看', '哪些 404 要处理'],
    ['先区分正常业务错误与扫描噪音。', '按路径与 IP 聚合，判断是外部扫描还是自身链接失效。', '真问题通常是少数路径高频出现。'],
    '从 access log 里筛 status 字段，按 uri 与 remote_addr 分别 top。集中在奇怪路径且 UA 像 curl/python 的多半是扫描器，加 WAF 或 deny；集中在你自己的页面路径则说明前端生成了坏链接，要修代码而不是封 IP。',
    [[['扫描器噪音会淹没真实告警。', '先过滤已知 UA 与路径。'], '把常见扫描路径和非常规 UA 先排除，再看剩下的 4xx，否则每次告警都是一堆噪音，容易漏掉真实坏链。'],
     [['封 IP 之前确认不是 NAT 出口。', '误伤会影响真实用户。'], '同一 IP 大量 404 可能只是校园网出口。先看请求的路径是否集中在扫描特征，再决定封禁。']],
    1.1,
    [['Write', 'scripts/analyze-4xx.sh', '写入 24 行'], ['Bash', 'bash scripts/analyze-4xx.sh /var/log/nginx/access.log', 'TOP URI\n  1820 /wp-login.php\n   940 /favicon.ico\n   120 /api/user/404path'], ['Bash', 'bash scripts/analyze-4xx.sh | head -3', 'TOP IP\n  1.2.3.4  2100']],
    [['scripts/analyze-4xx.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

LOG="\${1:-/var/log/nginx/access.log}"

echo "== TOP IP =="
awk '$9 ~ /^4/ {print $1}' "$LOG" | sort | uniq -c | sort -rn | head -5

echo "== TOP URI =="
awk '$9 ~ /^4/ {print $7}' "$LOG" | sort | uniq -c | sort -rn | head -10

echo "== TOP UA =="
awk '$9 ~ /^4/ {print $12}' "$LOG" | sort | uniq -c | sort -rn | head -5

echo "== 状态码分布 =="
awk '{print $9}' "$LOG" | cut -c1 | sort | uniq -c
`]]],

  ['ops-app-error-stack', '应用报错定位', ['应用报错定位', '错误堆栈分析', '异常聚合', '日志里找 bug', '堆栈看不清'],
    ['只有一句 error 没有堆栈', '怎么从日志里找出错位置', '线上偶发异常怎么查', '异常太多怎么归类', '错误日志要去哪里看'],
    ['先看异常类型与第一条业务帧，后面多为框架调用链。', '按异常类名聚合去重，避免同一问题刷屏。', '偶发问题往往要配合 traceId 与上下文参数。'],
    '定位时抓第一条 ERROR 的完整堆栈，找到最靠上的业务包名帧，那就是出错点；下面的框架帧通常只是调用路径。按异常类名聚合日志能快速看出是集中在某类问题还是全面崩溃。偶发异常在日志里带上请求参数与 traceId，否则复盘无从下手。',
    [[['堆栈最后一行不一定是根因。', '优先看最外层业务帧与 caused by。'], '框架会把异常层层包装，最后一帧可能是数据库驱动。要找 caused by 链条里最早的业务异常。'],
     [['相同异常刷屏会挤爆磁盘。', '聚合后再采样输出。'], '给日志加异常指纹，同类异常限流打印，配合告警只通知一次，既省空间又不漏报。']],
    1.1,
    [['Bash', 'grep -n "ERROR" /var/log/app/app.log | tail -20', '1024: ERROR OrderService - payment failed: timeout'], ['Write', 'scripts/agg-errors.sh', '写入 20 行'], ['Bash', 'bash scripts/agg-errors.sh', 'TimeoutException    812\nNullPointerException  17']],
    [['scripts/agg-errors.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

LOG="\${1:-/var/log/app/app.log}"

grep "ERROR" "$LOG" | \\
  sed -E 's/.*(ERROR|WARN)[^:]*: ([A-Za-z.]+Exception[A-Za-z]*).*/\\2/' | \\
  sort | uniq -c | sort -rn | head -10

echo "== 样例堆栈 =="
grep -n -m1 -A 12 "ERROR" "$LOG"

echo "== 错误发生时刻 =="
grep "ERROR" "$LOG" | awk '{print $1, $2}' | cut -c1-16 | \\
  uniq -c | tail -10
`]]],

  ['ops-json-log-jq', 'JSON 日志解析', ['json 日志解析', 'jq 过滤日志', '日志字段提取', '结构化日志查询', '按状态码统计'],
    ['怎么从 json 日志里筛错误', 'jq 基本用法', '统计每种状态码数量', '日志字段太多怎么只看关键', 'jq 性能怎么样'],
    ['结构化日志让检索从文本匹配变成字段查询。', 'jq 适合命令行，复杂统计可换 SQL 型日志库。', '大文件先用流式处理避免内存爆掉。'],
    '把日志统一成 JSON 后，用 jq 做字段过滤：jq -c "select(.status>=500)" access.json；分组统计用 group_by 加 map。实时排查可直接 tail -f | jq，注意 jq 每条都要解析，超大流量下建议先采样或用专门日志系统。',
    [[['jq 处理 gzip 需要管道解压。', '用 zcat 或 --raw-input。'], '压缩日志先 zcat 再交给 jq。直接对 .gz 用 jq 会把二进制当文本，结果不可用。'],
     [['字段缺失会让 select 报错。', '用 // 提供默认值。'], '.status 不存在时 select 会失败。写成 (.status // 0) >= 500 更稳。']],
    1,
    [['Bash', 'head -2 /var/log/app/access.json', '{"time":"2026-01-02T10:00:01+08:00","status":200,"uri":"/api/me"}'], ['Bash', 'jq -r ".status" /var/log/app/access.json | sort | uniq -c', '  1820 200\n    120 404\n     42 500'], ['Bash', 'jq -s "group_by(.status)|map({s:.[0].status,n:length})" /var/log/app/access.json', '[{"s":200,"n":1820},{"s":404,"n":120}]']],
    [['parse-access.jq', 'jq', `. as $line
| ($line.status // 0) as $status
| select($status >= 500)
| {
    time: $line.time,
    method: $line.method,
    uri: $line.uri,
    status: $status,
    rt: $line.rt,
    ip: $line.remote_addr,
    trace: ($line.trace_id // "-")
  }
`]]],

  ['ops-multiline-stacktrace', '多行堆栈采集', ['多行堆栈合并', 'java 栈换行', '日志多行合并', '异常跨行', 'multiline 采集'],
    ['堆栈被拆成多条日志', '怎么把多行异常合成一条', 'filebeat multiline 配置', '日志里 at 开头怎么归并', 'python traceback 采集'],
    ['多行日志必须先合并再进索引，否则检索会散。', '用首行正则加后续行归属规则。', '合并后行数巨大时注意单条日志长度上限。'],
    '采集端配 multiline：以时间戳或日志级别开头的行作为新事件起点，缩进行与 at ... 行并入上一条。Filebeat 用 multiline.pattern 加 negate/ match，Fluent Bit 用 multiline.parser python_java。合并后再进 ES，检索才完整。',
    [[['规则太宽会把无关日志粘在一起。', '用严格的首行正则。'], 'pattern 写成 ^\\\\d{4}-\\\\d{2}-\\\\d{2} 这种明确格式，配合 negate 与 match after，只合并不以时间开头的续行。'],
     [['单条日志有长度上限。', '超长要截断或拆分。'], '消息队列与 ES 对单条大小都有限制，深递归栈可能被截断。必要时只保留头部与 caused by。']],
    1,
    [['Read', '/etc/filebeat/filebeat.yml', '读取 30 行'], ['Write', '/etc/filebeat/filebeat.yml', '写入 40 行'], ['Bash', 'filebeat test config', 'Config OK']],
    [['/etc/filebeat/filebeat.yml', 'yaml', `filebeat.inputs:
  - type: filestream
    id: app-logs
    paths:
      - /var/log/app/*.log
    multiline.type: pattern
    multiline.pattern: '^\\[[0-9]{4}-[0-9]{2}-[0-9]{2}'
    multiline.negate: true
    multiline.match: after
    multiline.max_lines: 200
    fields:
      app: shop
    fields_under_root: true

processors:
  - drop_event.when.equals.status: 200
  - add_host_metadata: ~
  - add_fields:
      target: env
      fields:
        name: production

output.elasticsearch:
  hosts: ["http://es.internal:9200"]
  index: "app-%{+yyyy.MM.dd}"
setup.template.name: app
setup.template.pattern: app-*
`]]],

  ['ops-access-log-report', '访问日志统计', ['访问日志统计', '请求量统计', '状态码分布', 'top 访问 ip', '慢请求排行'],
    ['怎么统计接口访问量', '日志分析出报表', '哪些请求最慢', '访问量突然暴涨', '统计 uv pv'],
    ['先按维度聚合，再决定下钻方向。', '状态码分布能快速判断整体健康度。', '慢请求看 P95 而不是平均值。'],
    '用 awk 或 GoAccess 统计：按 URI 聚合求 QPS，按状态码前缀看分布，按 upstream_response_time 排序取最慢请求。访问量暴涨先看来源 IP 与 UA，区分活动推广、爬虫与攻击。报告给出去之前先明确时间窗口。',
    [[['平均耗时会掩盖长尾。', '用 P95/P99 描述体验。'], '平均值容易被大量快请求拉低，真正影响用户的是尾部。输出 P95、P99 以及超过阈值的请求数。'],
     [['统计脚本本身会吃掉 IO。', '大文件抽样或离线跑。'], '几百 MB 的日志直接 awk 没问题，几十 GB 就要抽样或放到专门的日志平台，避免影响线上机器。']],
    1.1,
    [['Bash', 'wc -l /var/log/nginx/access.log', '4820031 /var/log/nginx/access.log'], ['Write', 'scripts/log-report.sh', '写入 28 行'], ['Bash', 'bash scripts/log-report.sh', 'p95=0.214s  p99=1.830s  slow>3s=12']],
    [['scripts/log-report.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

LOG="\${1:-/var/log/nginx/access.log}"

echo "== 总量 / 状态码 =="
awk '{c[substr($9,1,1)]++; total++}
END{for(k in c) printf "%sxx %d\\n", k, c[k]; print "total " total}' "$LOG" | sort

echo "== TOP 接口 =="
awk '{print $7}' "$LOG" | cut -d? -f1 | sort | uniq -c | sort -rn | head -8

echo "== 耗时分位 =="
awk '{print $NF*1000}' "$LOG" | sort -n | \\
  awk '{a[NR]=$1} END{printf "p50=%dms p95=%dms p99=%dms\\n", a[int(NR*0.5)], a[int(NR*0.95)], a[int(NR*0.99)]}'

echo "== 慢请求 TOP =="
sort -k11 -nr "$LOG" | head -5 | awk '{print $7, $NF}'
`]]],

  ['ops-remote-syslog-forward', '日志集中外送', ['远程 syslog', '日志集中收集', 'rsyslog 转发', '日志外送', 'syslog 服务器'],
    ['怎么把日志送到一台服务器', 'rsyslog 转发配置', '多个项目日志汇总', '日志实时收集方案', '容器日志怎么出来'],
    ['集中日志的前提是统一格式与时间。', 'UDP 便宜但会丢包，重要日志用 TCP 或 RELP。', '量大时前面加消息队列缓冲。'],
    '在业务机配 rsyslog：用 @@ 表示 TCP 转发到日志服务器，模板里固定字段格式。日志服务器按主机名分目录存储，方便检索。生产建议 Filebeat/Fluent Bit 直采文件，比 syslog 更可控，也能保留元数据与多行上下文。',
    [[['UDP 转发在流量高峰会丢日志。', '重要日志用 TCP 或 RELP。'], 'UDP 无确认机制，队列溢出就丢。审计类日志必须用可靠传输，并关注发送队列积压。'],
     [['所有机器时间不一致会让日志错乱。', '先统一 NTP。'], '集中日志的时间戳必须可信，先保证各节点时钟同步，否则排序与告警都会失真。']],
    1,
    [['Read', '/etc/rsyslog.d/30-forward.conf', '读取 6 行'], ['Write', '/etc/rsyslog.d/30-forward.conf', '写入 12 行'], ['Bash', 'logger -t test hello && ssh logserver "tail -1 /var/log/remote/app.log"', 'Jan  2 10:00:01 app test: hello']],
    [['/etc/rsyslog.d/30-forward.conf', 'conf', `$template Remote,"%timestamp:::date-rfc3339% %HOSTNAME% %syslogtag%%msg%\\n"
$ActionQueueType LinkedList
$ActionQueueFileName fwd-app
$ActionResumeRetryCount -1

*.* action(
    type="omfwd"
    target="log.example.com"
    port="514"
    protocol="tcp"
    template="Remote"
)
`]]],

  ['ops-dynamic-log-level', '动态日志级别', ['动态日志级别', '不改配置调 level', '日志太啰嗦', '临时 debug 日志', 'log level 热更新'],
    ['能不能不重启就打开 debug', '线上日志太多想关掉', '动态修改日志级别', '某个模块日志单独开', 'actuator loggers 用法'],
    ['动态调级能在不发版的情况下拿到现场。', '通过 actuator、信号或配置中心热更新。', '用完记得调回，debug 日志很占磁盘。'],
    'Spring Boot 用 actuator 的 /actuator/loggers 端点按类名改级别；Node 可在运行时改 winston/pino 的 level；通用做法是把级别放到配置中心，监听变更回调。调试完及时恢复 info，并把端点保护起来，别暴露公网。',
    [[['动态调级只影响输出量，不影响代码路径。', '真正慢的逻辑还得靠埋点。'], 'debug 日志能帮你看清分支走向，但加日志本身有开销。高并发下打开全局 debug 可能直接把磁盘打满。'],
     [['管理端点一定要鉴权。', '否则任何人都能改配置。'], '/actuator/loggers 能改行为，务必要加认证并限制内网访问，最好只在临时维护窗口开放。']],
    1,
    [['Bash', 'curl -s localhost:8080/actuator/loggers/com.example.order', '{"configuredLevel":"INFO","effectiveLevel":"INFO"}'], ['Bash', 'curl -s -X POST -H "Content-Type: application/json" -d \'{"configuredLevel":"DEBUG"}\' localhost:8080/actuator/loggers/com.example.order', ''], ['Bash', 'tail -f /var/log/app/app.log | grep -c DEBUG', '412']],
    [['set-level.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail

APP="\${1:?usage: set-level.sh CLASS LEVEL}"
LEVEL="\${2:-DEBUG}"
URL="\${ACTUATOR_URL:-http://127.0.0.1:8080/actuator/loggers}"

current=$(curl -s "$URL/$APP" | sed -n 's/.*"configuredLevel":"\\([^"]*\\)".*/\\1/p')
echo "before: $current"

curl -s -X POST "$URL/$APP" \\
  -H "Content-Type: application/json" \\
  -d "{\\"configuredLevel\\":\\"$LEVEL\\"}"

sleep 1
curl -s "$URL/$APP"
echo
echo "remember to restore: $0 $APP $current"
`]]],

  ['ops-oom-kill-investigate', 'OOM 排查', ['oom 排查', '进程被杀', 'oom killer', '内存耗尽', 'dmesg oom'],
    ['服务半夜被杀了', '怎么确认是不是 oom', 'oom killer 怎么选目标', '容器内存超限', 'java 进程突然没了'],
    ['先看 OOMKilled 或内核 oom 记录，再看内存增长曲线。', 'cgroup 限额触发与系统 OOM 是两条不同链路。', '只加内存不一定治本，要找到泄漏点。'],
    '容器场景 docker inspect 看 OOMKilled，宿主机 dmesg/journalctl -k 找 Out of memory 记录，能看到被杀进程与内存申请大小。系统级还要看 swap 使用与进程 RSS 趋势。Java 可加 HeapDumpOnOutOfMemoryError 事后分析；Node 用 --max-old-space-size 只是兜底。',
    [[['OOMKilled=true 说明是 cgroup 限制，不是系统内存不足。', '此时宿主可能还很空。'], '容器被自己 limit 杀掉时，机器整体内存可能宽裕。调大 limit 前先确认应用实际峰值需求。'],
     [['kill 发生在流量高峰，先怀疑突发分配。', '看 GC 日志或 heap 快照。'], '平稳运行后突然被杀，多半是某个请求触发了大对象分配。保留 heap dump 能定位到具体对象。']],
    1.1,
    [['Bash', 'dmesg -T | grep -i "out of memory" | tail -5', '[Fri Jan  2 03:12:01 2026] Out of memory: Killed process 8123 (node)'], ['Bash', 'docker inspect --format "{{.State.OOMKilled}} {{.HostConfig.Memory}}" app', 'true 536870912'], ['Bash', 'free -h', 'Mem: 15Gi  total  3.1Gi used  9.2Gi free']],
    [['oom-report.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

echo "== 内核 oom 记录 =="
journalctl -k --since "2 days ago" --no-pager | \\
  grep -iE 'out of memory|oom-kill' | tail -10

echo "== cgroup 内存事件 =="
cat /sys/fs/cgroup/memory.events 2>/dev/null || true
cat /sys/fs/cgroup/memory.max 2>/dev/null || true

echo "== 当前占用 TOP =="
ps -eo pid,rss,pmem,comm --sort=-rss | head -8

echo "== 可用内存 =="
free -h
`]]],

  ['ops-connection-reset', '连接重置排查', ['连接重置', 'connection reset', 'tcp 连接断开', '上游提前关闭', 'curl connection reset'],
    ['请求到一半断了', 'connection reset by peer 什么原因', '为什么长连接会被断', '负载均衡 idle 超时', '下载大文件中断'],
    ['reset 意味着对端直接发了 RST，不是正常四次挥手。', '常见原因是后端超时关闭、连接池复用失效连接、中间设备掐断。', '先确定是客户端侧还是服务端侧。'],
    '用 ss 看连接状态，抓包看 RST 来自哪一端。后端应用超时关闭、keep-alive 复用已关闭连接、LB idle timeout 小于应用超时，是最常见的三类原因。对照三边超时配置：LB、网关、应用，让它们依次递减通常能消除大半问题。',
    [[['客户端主动断开会留下 CLOSE_WAIT。', '服务端主动关闭则常见 TIME_WAIT。'], 'ss -tan | awk 按状态计数，CLOSE_WAIT 堆积说明应用没有正确关闭 socket，多半是连接泄漏。'],
     [['长连接被中间设备静默丢弃。', '需要心跳保活。'], 'NAT 或防火墙会清掉空闲连接表项。应用层加 ping，或把 keep-alive 超时调小让其自然重连。']],
    1,
    [['Bash', 'ss -tan state close-wait | wc -l', '1832'], ['Bash', 'tcpdump -ni any -c 20 tcp and host 10.0.0.11', 'flags [R], seq 1, ack 1'], ['Write', 'scripts/conn-report.sh', '写入 16 行'], ['Bash', 'bash scripts/conn-report.sh', 'ESTAB 842  CLOSE-WAIT 1832  TIME-WAIT 92']],
    [['scripts/conn-report.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

echo "== 状态分布 =="
ss -tan | awk 'NR>1 {print $1}' | sort | uniq -c | sort -rn

echo "== CLOSE-WAIT 本地端口 =="
ss -tan state close-wait | awk 'NR>1 {print $4}' | \\
  cut -d: -f2 | sort | uniq -c | sort -rn | head -5

echo "== TIME-WAIT 对端 =="
ss -tan state time-wait | awk 'NR>1 {print $5}' | \\
  cut -d: -f1 | sort | uniq -c | sort -rn | head -5

echo "== keepalive 设置 =="
sysctl net.ipv4.tcp_keepalive_time net.ipv4.tcp_keepalive_intvl
`]]],

  ['ops-timeout-chain-trace', '超时链路分解', ['超时链路', '请求耗时分解', '慢在哪个环节', '超时定位', '链路耗时'],
    ['一个请求慢在哪一步', '怎么拆解耗时', '数据库慢还是应用慢', '全链路耗时统计', '慢请求根因'],
    ['先把一次请求切成接入、应用、下游、返回几段。', '用 traceId 串联，对比各段耗时占比。', '只测平均值会漏掉长尾。'],
    '给每个请求生成 traceId 并在 nginx、应用、数据库客户端分别打点，算出 request_time 减 upstream_response_time 得到接入开销，再在应用内部细分到 SQL 与外部调用。可视化后一眼看出瓶颈段，比凭感觉优化有效得多。',
    [[['第一段就先看 nginx 与应用的差值。', '差值大说明网络或排队。'], 'request_time 远大于 upstream_response_time 时，时间花在 nginx 到后端之间或响应传输上，常见于大响应体或客户端带宽不足。'],
     [['一次慢请求不代表全局。', '看分位数与采样。'], '用 P95/P99 评估，并对慢请求采样落库，避免全量埋点把性能拖垮。']],
    1.1,
    [['Bash', 'jq -s "map(.rt-.urt)|sort|.[length/2]" /var/log/nginx/access.json', '0.412'], ['Write', 'scripts/latency-breakdown.sh', '写入 24 行'], ['Bash', 'bash scripts/latency-breakdown.sh', 'ingress_p95=0.42s app_db_p95=1.91s']],
    [['scripts/latency-breakdown.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

LOG="\${1:-/var/log/app/access.json}"

echo "== 接入层耗时 =="
jq -r '[.rt - (.urt // 0)]' -s "$LOG" | tr -d '[]\\n' | tr ',' '\\n' | \\
  sort -n | awk '{a[NR]=$1} END{printf "p50=%.3f p95=%.3f p99=%.3f\\n", a[int(NR*.5)], a[int(NR*.95)], a[int(NR*.99)]}'

echo "== 后端耗时 TOP =="
jq -r 'select(.urt != null) | [.urt, .uri] | @tsv' "$LOG" | \\
  sort -nr | head -8

echo "== 数据库耗时 =="
grep -h '"db_ms"' /var/log/app/app.log | \\
  sed -E 's/.*"db_ms":([0-9]+).*/\\1/' | sort -n | \\
  awk '{a[NR]=$1} END{printf "p95=%dms p99=%dms\\n", a[int(NR*.95)], a[int(NR*.99)]}'
`]]],

  ['ops-log-split-large-file', '大日志切割', ['按大小切割日志', '日志文件过大', '单个日志几十 g', '大文件日志处理', 'split 日志'],
    ['一个日志文件几十 G 打不开', '怎么切分现有日志', '切割不影响正在写', '大文件 grep 太慢', '历史日志归档'],
    ['正在写的日志切割要用 copytruncate 或 reopen，不能直接 mv。', '历史文件可按大小或日期切分压缩。', '检索大文件前先切分能显著提速。'],
    '历史大文件用 split -l 或按大小切分再 gzip；线上正在写的日志优先配 logrotate 的 maxsize，动作用 create 加 reopen 信号。临时分析可用 grep -m 限制条数，或用 rg 并行检索。切分时保持命名带序号，方便按顺序还原。',
    [[['直接 mv 正在写的日志，进程还往旧 inode 写。', '必须通知重开。'], 'mv 后应用仍持有原 inode，新文件不会出现内容。要么 copytruncate，要么发信号让它重新打开路径。'],
     [['split 出来的文件没有原始时间序。', '命名里保留偏移或时间。'], '切分后按文件名顺序拼接即还原。命名带上起始偏移，能快速定位某一行属于哪一段。']],
    1,
    [['Bash', 'ls -lh /var/log/app/app.log', '-rw-r--r-- 1 appuser appgroup 28G Jan  2 10:00 app.log'], ['Bash', 'split -l 1000000 -d --additional-suffix=.log app.log part.', ''], ['Bash', 'gzip -9 part.00.log && ls -lh part.00.log.gz', '-rw-r--r-- 1 user user 214M part.00.log.gz']],
    [['split-big-log.sh', 'bash', `#!/usr/bin/env bash
set -euo pipefail

FILE="\${1:?usage: split-big-log.sh FILE}"
LINES="\${2:-1000000}"
OUT="\${FILE}.parts"
mkdir -p "$OUT"

if pgrep -f ">> *$FILE" >/dev/null 2>&1; then
  echo "warn: file may still be written, use logrotate instead"
fi

split -l "$LINES" -d --additional-suffix=.log \\
  "$FILE" "$OUT/part."

for f in "$OUT"/part.*.log; do
  gzip -9 "$f"
  echo "$(basename "$f").gz $(du -h "$f.gz" | cut -f1)"
done

sha256sum "$FILE" > "$OUT/original.sha256"
echo "parts in $OUT"
`]]],

  ['ops-elasticsearch-log-query', 'ES 日志检索', ['elasticsearch 查询', 'es 日志检索', 'kibana 查询语句', 'lucene 语法', '索引保留策略'],
    ['怎么在 es 里搜日志', 'kibana query 语法', '按 traceid 查全部日志', '索引太多占空间', 'es 分片规划'],
    ['日志检索效率取决于索引设计与字段映射。', 'keyword 与 text 的区别决定能否精确匹配与聚合。', '按天建索引再加 ILM 自动滚动最省心。'],
    '按天建索引 app-2026.01.02，关键字段设 keyword 便于 term 查询与聚合。KQL 写 status:500 AND uri:"/api/order"。用 trace_id 做 terms 查询串起整条链路。给索引配 ILM：热数据保留 7 天，之后 force merge 并转到冷节点，超期删除。',
    [[['text 字段不能直接 terms 聚合。', '要用 .keyword 子字段。'], '默认分词字段做 terms 会拆词导致统计错乱。需要精确匹配与聚合时用 .keyword，或者 mapping 直接定义 keyword。'],
     [['索引太多会增加集群管理开销。', '用 ILM 自动滚动。'], '每天一个索引在量大时会产生大量小分片。按周或按月滚动并设置分片大小阈值更合理。']],
    1.1,
    [['Bash', 'curl -s es.internal:9200/_cat/indices/app-*?v | head -5', 'health status index            docs.count store.size\nyellow open   app-2026.01.02   1820341  1.2gb'], ['Write', 'scripts/es-query.sh', '写入 22 行'], ['Bash', 'bash scripts/es-query.sh trace abc123', 'hits: 24']],
    [['scripts/es-query.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

ES="\${ES_URL:-http://es.internal:9200}"
INDEX="\${INDEX:-app-*}"
QUERY="\${1:-status:500}"

curl -s -G "$ES/$INDEX/_search" \\
  --data-urlencode "q=$QUERY" \\
  --data-urlencode "size=20" \\
  --data-urlencode "sort=@timestamp:desc" \\
  --data-urlencode "_source=@timestamp,level,trace_id,message,status,uri" | \\
  jq -r '.hits.total.value as $t | "hits: \\($t)",
    (.hits.hits[]._source | to_entries | map("\\(.key)=\\(.value)") | join(" "))'
`]]],

  ['ops-fluent-bit-pipeline', '日志采集管道', ['fluent bit 采集', '日志采集器', '容器日志收集', 'fluentd 配置', '日志管道'],
    ['怎么收集 docker 日志到 es', 'fluent bit 配置', '容器 stdout 采集', '日志采集丢了', '多行日志采集配置'],
    ['容器日志先落到 json 文件，再由采集器读取。', '采集器要处理多行、标签与缓冲，否则检索质量差。', '发送失败要有重试与本地缓冲。'],
    '用 Fluent Bit 的 tail 输入读 /var/lib/docker/containers/*/*-json.log，加 docker 过滤器补镜像与容器名，多行解析器合并堆栈，再输出到 ES 或 Loki。配置重试与内存/文件缓冲，防止日志系统抖动丢数据。',
    [[['容器日志轮转参数太小会导致丢行。', 'max-size 至少 10m。'], 'docker 的 json-file 默认不轮转，日志大了容易被截断。给 daemon.json 设 max-size 与 max-file。'],
     [['采集器缓冲满会丢日志。', '磁盘缓冲加限流并重试。'], '输出端不可用时用 filesystem 缓冲落盘，恢复后续传。只放内存缓冲在进程重启时会丢。']],
    1,
    [['Read', '/etc/fluent-bit/fluent-bit.conf', '读取 20 行'], ['Write', '/etc/fluent-bit/fluent-bit.conf', '写入 34 行'], ['Bash', 'systemctl restart fluent-bit && fluent-bit --dry-run', 'configuration test is ok']],
    [['/etc/fluent-bit/fluent-bit.conf', 'ini', `[SERVICE]
    Flush         5
    Daemon        off
    Log_Level     warn
    storage.path  /var/log/fluent-bit-buffer/

[INPUT]
    Name              tail
    Path              /var/lib/docker/containers/*/*-json.log
    Parser            docker
    Tag               docker.*
    Refresh_Interval  5
    Mem_Buf_Limit     128MB
    storage.type      filesystem

[FILTER]
    Name                  parser
    Match                 docker.*
    Key_Name              log
    Parser                multiline
    Reserve_Data          On

[OUTPUT]
    Name            es
    Match           docker.*
    Host            es.internal
    Port            9200
    Index           logs-%Y.%m.%d
    Retry_Limit     False
    buffer_size     128MB
`]]],

  ['ops-500-error-hunt', '500 错误排查', ['500 错误排查', '接口 500', '服务端异常', '报错无信息', '空指针 500'],
    ['线上接口一直 500', '为什么报错没详细信息', '怎么定位 500 来源', 'nginx 502 和应用 500 区别', '偶发 500 怎么复现'],
    ['500 先看应用日志，502 通常是进程不在或启动失败。', '找不到日志说明进程根本没收到请求，要往前查。', '生产不要暴露详细堆栈，但要留内部错误码。'],
    '分清 500 与 502：500 是应用接了请求但抛异常，502 是 nginx 连不上后端。拿到 traceId 后按时间窗过滤日志，看异常堆栈第一行业务帧。若日志没有，检查日志级别与输出路径；复现不了就把请求参数与上下文落库，等下次触发。',
    [[['生产环境别把堆栈返回给前端。', '统一错误码加内部 traceId。'], '把详细异常返给客户端既泄露实现又没用处。返回简洁错误加 traceId，详情只在日志里。'],
     [['没有日志的 500 要怀疑进程假死或被前置吞掉。', '逐级 curl 定位断点。'], '从客户端到 nginx 再到应用逐段 curl，看哪一层开始变化，能快速判断是应用内部还是链路问题。']],
    1.2,
    [['Bash', 'curl -s -o /dev/null -w "%{http_code}" https://example.com/api/order', '500'], ['Bash', 'jq -c "select(.status==500)" /var/log/app/app.log | head -3', '{"trace":"a1b2","msg":"NullPointerException at OrderService.java:88"}'], ['Write', 'scripts/hunt-500.sh', '写入 20 行'], ['Bash', 'bash scripts/hunt-500.sh a1b2', 'a1b2  500  /api/order  NPE at OrderService.java:88']],
    [['scripts/hunt-500.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

TRACE="\${1:?usage: hunt-500.sh TRACE_ID}"

echo "== 应用日志 =="
grep -h "$TRACE" /var/log/app/*.log | tail -20

echo "== nginx 侧 =="
grep -h "$TRACE" /var/log/nginx/access.json | \\
  jq -c '{time,status,uri,rt,urt}'

echo "== 进程状态 =="
systemctl is-active app-api
pgrep -af "node|java" | head -5
`]]],

  ['ops-tail-live-multi', '实时日志跟踪', ['实时看日志', 'tail 跟踪', '日志滚动', '边发版边看日志', '多文件同时跟踪'],
    ['怎么实时看日志', 'tail -f 多个文件', '发版时盯日志', '过滤实时日志', '日志太多看不过来'],
    ['tail -f 是最低成本的实时观察手段。', '多文件用 multitail 或 tail -F 带通配。', '实时过滤配合 grep --line-buffered 才有即时效果。'],
    '用 tail -F 跟踪，-F 能在日志轮转后继续跟新文件；多文件直接 tail -F a.log b.log 会带文件头。实时过滤用 grep --line-buffered，否则输出会被缓冲延迟。发版时把错误级别单独开个窗口，比全量日志更快发现问题。',
    [[['-f 与 -F 的差别就在轮转后是否跟随。', '生产用 -F 更稳。'], '-f 跟随 inode，日志一切换就断。-F 按文件名重开，轮转场景必须用它。'],
     [['grep 不加 --line-buffered 会攒一批才输出。', '实时性立刻变差。'], '管道里 grep 默认块缓冲，看起来像卡住。加 --line-buffered 才会逐行输出。']],
    1,
    [['Bash', 'tail -F /var/log/app/app.log | grep --line-buffered ERROR', '2026-01-02 10:00:01 ERROR order timeout'], ['Bash', 'which multitail || echo missing', 'missing'], ['Write', 'scripts/watch.sh', '写入 14 行'], ['Bash', 'bash scripts/watch.sh app', 'watching /var/log/app/*.log']],
    [['scripts/watch.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

PATTERN="\${1:-ERROR}"

tail -Fn 100 /var/log/app/*.log 2>/dev/null | \\
  grep --line-buffered -E "$PATTERN" | \\
  while IFS= read -r line; do
    printf '%s %s\\n' "$(date +%H:%M:%S)" "$line"
  done
`]]],

  ['ops-compressed-log-search', '压缩日志检索', ['压缩日志搜索', 'zgrep 用法', 'zgrep 正则', '历史日志排查', 'gz 日志分析'],
    ['历史日志都是 gz 怎么搜', 'zgrep 怎么用', '压缩日志里找关键字', '怎么不解压就统计', 'zgrep 多文件'],
    ['zgrep/zcat 能直接读 gzip，省掉解压步骤。', '多个文件用通配或 find -exec 并行更快。', '日志已删的另一个去处是对象存储的归档。'],
    '直接用 zgrep -H "ERROR" /var/log/app/*.gz 检索压缩日志，用 zcat *.gz | grep 做管道统计。文件很多时用 find 加 xargs -P 并行，速度提升明显。若日志已轮转进对象存储，用 s3 select 或下载到冷存储再分析。',
    [[['zgrep 其实会调用 grep，兼容大部分参数。', '但 --include 之类需用 find。'], 'zgrep 支持常用正则参数，需要按文件名过滤时改成 find ... -exec zgrep。'],
     [['gzip 文件只能顺序读。', '并行按文件切分。'], '单个大 gz 无法并行解压。把任务拆到多个文件上用 xargs -P 才能真正加速。']],
    1,
    [['Bash', 'zgrep -c "ERROR" /var/log/app/app.log.*.gz', '/var/log/app/app.log.1.gz:1820\n/var/log/app/app.log.2.gz:42'], ['Bash', 'find /var/log/app -name "*.gz" | xargs -P 4 -I{} zgrep -l "OutOfMemory"', '/var/log/app/app.log.3.gz'], ['Write', 'scripts/search-gz.sh', '写入 16 行'], ['Bash', 'bash scripts/search-gz.sh timeout', 'matches: 312 across 4 files']],
    [['scripts/search-gz.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

PATTERN="\${1:?usage: search-gz.sh PATTERN}"
DIR="\${2:-/var/log/app}"

find "$DIR" -name '*.gz' -type f -print0 | \\
  xargs -0 -P 4 -I{} sh -c \\
  'n=$(zgrep -c "'"$PATTERN"'" "{}" 2>/dev/null); [ "\${n:-0}" -gt 0 ] && echo "{}:$n"'

echo "done"
`]]],

  ['ops-trace-id-correlation', 'traceId 串联日志', ['traceid 串联', '全链路追踪', '请求 id 关联日志', '分布式排障', 'traceId 透传'],
    ['怎么把一次请求的所有日志串起来', 'traceid 怎么生成传递', '微服务日志分散怎么办', 'header 里传 trace', '日志平台按 trace 查询'],
    ['链路排查的核心是让每个环节共享同一个 ID。', '入口生成，跨进程放 header，异步线程要手动透传。', '光有 ID 不够，各段还要记录关键耗时与状态。'],
    '在网关或应用入口生成 traceId（UUID 或 snowflake），放进 MDC 与日志格式，跨服务通过 X-Trace-Id 传递，消息队列把它写进消息头。异步线程池用装饰器复制 MDC。日志平台按 traceId 聚合，就能看到完整调用链与每段耗时。',
    [[['异步线程最容易丢 traceId。', '线程池要包装或传递 MDC。'], 'CompletableFuture、@Async、自建线程池默认不继承 MDC。用 TaskDecorator 或 TransmittableThreadLocal 解决。'],
     [['ID 只有唯一还不够，需要层级关系。', '加上 spanId 才能还原树状结构。'], '单靠一个扁平 ID 看不出父子调用。引入 traceId + spanId 才能画调用树，定位到具体哪一跳慢。']],
    1.1,
    [['Bash', 'curl -si https://example.com/api/order | grep -i x-trace-id', 'X-Trace-Id: 9f3a1c2e4b7d'], ['Bash', 'jq -c "select(.trace_id==\\"9f3a1c2e4b7d\\")" /var/log/app/*.json | wc -l', '24'], ['Write', 'scripts/trace-dump.sh', '写入 18 行'], ['Bash', 'bash scripts/trace-dump.sh 9f3a1c2e4b7d', 'gateway 0.02s -> order 1.91s -> db 1.72s']],
    [['scripts/trace-dump.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

TRACE="\${1:?usage: trace-dump.sh TRACE_ID}"
ES="\${ES_URL:-http://es.internal:9200}"

curl -s -G "$ES/logs-*/_search" \\
  --data-urlencode "q=trace_id:$TRACE" \\
  --data-urlencode "size=100" \\
  --data-urlencode "sort=@timestamp:asc" | \\
  jq -r '.hits.hits[]._source |
    [.service // "-", .span // "-", (.rt // 0), (.level // "-"), (.message // "")] |
    @tsv'
`]]],

  ['ops-disk-full-by-logs', '日志打满磁盘', ['日志打满磁盘', 'inode 用完', 'no space left', '磁盘写满', 'df 显示 100%'],
    ['服务器突然写不了东西', 'df 100% 但找不到大文件', 'inode 满了怎么查', '日志把磁盘吃光了', '删了文件空间没释放'],
    ['空间满先 df -h，再看 inode，最后定位目录。', '删除仍被进程占用的文件不会立即释放空间。', '根治靠轮转、保留策略与容量告警。'],
    '先 df -h 与 df -i 分清是容量满还是 inode 满。找大文件用 du -xh --max-depth=2 / | sort -rh。如果删了文件空间没回来，用 lsof +L1 找仍持有已删文件的进程并重启它。最后补 logrotate、保留策略与磁盘水位告警。',
    [[['du 看不到已删除但被占用的文件。', '用 lsof +L1 抓。'], 'rm 之后进程仍持有文件句柄，空间不释放。lsof +L1 能列出这类文件，重启对应进程即可回收。'],
     [['inode 满通常是海量小文件。', '删文件比扩盘有效。'], 'df -h 有空间但 df -i 100% 时，是文件数超限。打包合并小文件或清理过期缓存。']],
    1.1,
    [['Bash', 'df -h /', '/dev/vda1  100G  100G  0  100% /'], ['Bash', 'lsof +L1 | head -5', 'node 8123 appuser 3w REG 253,0 4.2G /var/log/app/app.log (deleted)'], ['Write', 'scripts/find-big.sh', '写入 18 行'], ['Bash', 'bash scripts/find-big.sh /', '/var/lib/docker: 48G\n/var/log: 22G']],
    [['scripts/find-big.sh', 'bash', `#!/usr/bin/env bash
set -uo pipefail

ROOT="\${1:-/}"

echo "== 容量 / inode =="
df -h "$ROOT"
df -i "$ROOT"

echo "== 目录占用 =="
du -xh --max-depth=2 "$ROOT" 2>/dev/null | sort -rh | head -10

echo "== 已删除仍占用 =="
lsof +L1 2>/dev/null | head -10

echo "== 最大文件 =="
find "$ROOT" -xdev -type f -size +500M -printf '%s %p\\n' 2>/dev/null | \\
  sort -rn | head -10
`]]],
];
