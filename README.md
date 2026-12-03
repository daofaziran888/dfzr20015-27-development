# 田间巡检记录助手

农技员在田间进行作物长势巡检、病虫害调查和农事记录，支持离线拍摄、GPS定位标记和恢复草稿，返回工作站后同步上传巡检成果。

界面使用 Vue 3 + Vite + TypeScript。业务数据由
`frontend/src/data/` 下的本地数据层提供：首次打开用示例数据播种，之后的登记、筛选与状态流转
结果都持久化在浏览器 `localStorage` 里，刷新或重开浏览器都还在。dev server 已关掉自动打开页面，
启动后按终端打印的地址手工打开。

## 目录结构

```text
.
├── frontend/                 Vue 3 + Vite + TypeScript 前端（唯一运行单元）
│   ├── src/views/WorkbenchView.vue|tsx  全部模块共享工作台
│   ├── src/domain/           每个模块独立数据计算与状态逻辑
│   ├── src/api/local-service.ts   本地数据服务：列表、筛选、动作流转、导出
│   ├── src/data/             模块元数据 / 示例数据 / localStorage 持久化
│   └── vite.config.ts        dev server 配置（open: false，无 /api 代理）
├── .gitignore
└── docker-compose.yml
```

## 启动

```bash
cd frontend
npm ci
npm run dev
```

前端默认监听 `http://127.0.0.1:5173/`，dev server 不会自动打开浏览器，需要自己访问。

生产构建：

```bash
cd frontend
npm run build
```

## 业务模块

| 模块 | 目录 | 业务对象 | 主要字段 |
| --- | --- | --- | --- |
| 地块档案 | `plot` | 地块 | 地块编号、种植作物、播种日期 |
| 田间巡检 | `inspection` | 巡检记录 | 巡检日期、作物阶段、长势评分 |
| 病虫害记录 | `pest` | 虫害记录 | 发现日期、病虫种类、发生程度 |
| 植保措施 | `treatment` | 防治记录 | 药剂名称、施药用量、施用日期 |
| 施肥管理 | `fertilizer` | 施肥记录 | 肥料名称、施肥方式、用量公斤 |
| 灌溉记录 | `irrigation` | 浇灌记录 | 灌溉方式、水量立方、灌溉日期 |
| 生长监测 | `growth` | 监测数据 | 株高厘米、叶片数量、果穗状态 |
| 播种记录 | `sowing` | 播种档案 | 种子品种、播种方式、播种密度 |
| 土壤检测 | `soil` | 检测报告 | 取样地点、pH值、有机质 |
| 收割测产 | `harvest` | 测产记录 | 地块编号、理论亩产、实际亩产 |
| 离线草稿 | `draft` | 草稿箱 | 草稿类型、创建时间、最后编辑 |
| 同步队列 | `sync_queue` | 待同步 | 记录类型、数据大小、创建时间 |
| 设备管理 | `equipment` | 设备档案 | 设备名称、设备型号、购置日期 |
| 任务派发 | `task_assign` | 巡检任务 | 任务内容、执行人员、截止日期 |
| GPS标点 | `marker` | 坐标标记 | 经度坐标、纬度坐标、标记描述 |
| 影像相册 | `photo_album` | 照片记录 | 拍摄时间、拍摄地点、影像描述 |
| 总结报告 | `report` | 巡检报告 | 报告周期、覆盖地块、问题汇总 |
| 离线缓存 | `offline_cache` | 缓存数据 | 数据模块、缓存时间、数据大小 |

## 约定

- 所有模块共享 `frontend/src/views/WorkbenchView.vue|tsx`，读写统一走
  `frontend/src/api/local-service.ts`。
- 字段、状态、动作与流转目标集中在 `frontend/src/data/modules.ts`；示例数据在
  `frontend/src/data/seed.ts`。
- 状态流转由 `local-service.ts` 统一落盘，模块级字段校验和动作规则在
  `frontend/src/domain/<模块>.ts`，共享页面不写业务判断。
- 想回到初始数据：清掉浏览器里 `field-patrol:entries` 这一项，或调用 `resetModule(模块)`。

## 收割测产 · 样方核认（手机端零实收 / 缺报 / 复称 / 汇总）

入口：手机 PWA `/desk/index.html` 顶部「样方核认」按钮、侧边导航「样方核认」、
或收割测产页（`/harvest`）顶部横幅，直达 `/harvest-verify`
（`frontend/src/views/HarvestQuadratView.vue`，移动端优先）。

领域规则全部在 `frontend/src/domain/harvest-quadrat.ts`（纯函数、可单测），
持久化在 `frontend/src/api/harvest-quadrat-service.ts`，独立 localStorage 键
`field-patrol:harvest-quadrat:v1`，演示剧本在
`frontend/src/data/harvest-quadrat-seed.ts`。

- **零实收核认**：被水淹的样方先登记零产（`registerZeroYield`），但「实收为零」
  必须有已确认的零称重单（净重 0）或已确认的现场说明；证据不足时
  `verifyZeroHarvest` 拒绝核认，列表停在「零产待核认」。
- **待报与实收缺报说明**：没有称重资料（未过磅/未上报）的样方显示「待报」并说明
  原因；`registerMissingNote` 登记实收缺报说明（水淹绝收/尚未过磅/未上报/漏报/
  面积缺失/其他），报告人员据此办理汇总。
- **缺面积防护**：`parseAreaMu` 把空值/0/非法面积解析为 `null`，
  `computeYieldPerMu(重量, 面积)` 在面积缺失时返回 `null`，绝不按零面积求亩产。
- **有效复称来源链**：`addReweigh` 要求存在旧称重单；新单写入旧测值快照
  `previous` 与旧来源，旧单只置为「已被替代」并保留全部字段，称重链
  （`weighingChain`）可逐单核对，旧测值不会无记录消失。
- **汇总与迟到复称补发**：`confirmSummary` 先做预检（零产未核认、待报无缺报
  说明都会拦截），确认瞬间由同一手机（`phone.deviceId`）补发 `deliverAt:
  summary-confirm` 的迟到复称工单（`deliverLateReweighs`，记为「迟到复称/同机
  补发」），再按最新称重链生成汇总快照；`checkLateAttribution` 核对工单、复称单、
  样方、手机四者归属一致。
- **报告关联与复核**：`linkMissingNotes` 把实收缺报说明关联到总结报告并按原因
  生成复核候选（补磅/零实收/面积核实），`openReview` 决定报告开放哪一笔；
  `buildReportPacket` 输出取数依据（全部称重单、复称快照、说明、汇总编号）、
  零实收核对、迟到称重归属、缺报办理与下一次复核事项（含汇总后新增复称提示）。

种子剧本包含：`QF-A02-Z01` 水淹真零收（已确认零称重 `W-Z01-01` + 现场说明
`STMT-Z01-01` + 同机迟到工单 `LATE-REW-001`）、`QF-A01-M01` 尚未过磅缺报
（无称重单，关联草稿 `HARV-0005`）、`QF-B02-A01` 缺面积已过磅、
`QF-A01-N02` 正常样方（61.58kg/0.1 亩 = 615.8 公斤/亩），以及关联既有报告
`REPO-0004` 的报告链接。重置：页面「重置演示数据」按钮或
`resetHarvestQuadratData()`。

验证：`npm test` 中 `src/__tests__/harvest-quadrat.test.ts`（21 个领域/服务
剧本用例）与 `harvest-quadrat-view.test.ts`（3 个真实组件点击的手机剧本用例）
覆盖上述全部规则与端到端流程。

## 工作台使用

移动入口 /desk/index.html。使用 HTTPS 或 localhost 首次在线打开。草稿存于 localStorage，确认的日志存于 IndexedDB。支持定位、离线重开及 JSON 导出，数据按设备及站点保留。
