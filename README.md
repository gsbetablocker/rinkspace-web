# RinkScience Lab · Scientia in Glacie

RinkSpace 的双语花样滑冰节目资料库。首页、目录的「在此回放」和节目详情使用同一个三维播放器。目录先加载节目封面，逐帧分析数据在展开时加载。

## 2026 安卡拉短节目资料

当前数据库收录以下五套 JGP Ankara 2026 青年组女单短节目暂定最终版三维轨迹：

| 选手 | 节目 ID | 版本 | 源登记 | 源时钟与镜头 |
| --- | --- | --- | --- | --- |
| 冈田芽衣 (JPN) | `okada-mei-ankara-2026-sp` | `25c5cd00ff7c` | `events/ankara_2026/programmes/okada_mei_sp/body_provisional_final_1217b.json` | 50 fps，8,329 帧，S01–S09（原片 0:22.120–3:08.680） |
| 高娜妍 (KOR) | `ko-nayeon-ankara-2026-sp` | `75bd2c0d8bdb` | `events/ankara_2026/programmes/nayeon_ko_sp/body_provisional_final_1217b.json` | 50 fps，8,382 帧，S02–S10（原片 0:20.800–3:08.420） |
| 金书贤 (CHN) | `jin-shuxian-ankara-2026-sp` | `442be0589802` | `events/ankara_2026/programmes/jin_shuxian_sp/body_provisional_final_1217b.json` | 50 fps，8,422 帧，S01–S24（原片 0:32.300–3:20.720） |
| 金晨曦 (CHN) | `jin-chenxi-ankara-2026-sp` | `ebb16917d38c` | `events/ankara_2026/programmes/chen_xi_jin_sp/body_provisional_final_1217b.json` | 50 fps，8,555 帧，S01–S20（原片 0:27.040–3:18.120） |
| Stefania Gladki (FRA) | `gladki-stefania-ankara-2026-sp` | `d85468f84b52` | `events/ankara_2026/programmes/stefania_gladki_sp/body_provisional_final_1217b.json` | 50 fps，8,476 帧，S02–S10（原片 0:36.240–3:25.740） |

| 项目 | 网页数据 |
| --- | --- |
| 源时钟 | 均为 50 fps，PTS 时基为 1/12800，每帧间隔 256 |
| 人体 | 22 个主要关节的原生旋转和骨盆世界轨迹，驱动经重映射与足部裁剪适配的 NAVER Anny（Apache-2.0，基于 MakeHuman CC0 1.0 拓扑）解剖素模，搭配自建刚性鞋靴与高光钢刃 |
| 双鞋刀 | 左右鞋使用各自的世界位姿，钢刃按结果中的刀身中心线绘制 |
| 坐标与速度 | 分析坐标为冰场 XYZ，Z 向上，单位为米。冰面轨迹与速度均采用人体模型质心（按体积与鞋质量近似估算，非实测质心）的投影与水平速度分量。模型尺度尚待独立验证 |
| 逐帧分析 | 22 个关节、双刀各 3 个固定材料点与人体模型质心（`model_com`），保留源时间、切镜、源观测缺失与推断标记。动作导航取自 ISU 官方技术表与节目动作时间范围 |
| 结果限制 | 五套节目均为单目相机标定几何约束下的暂定重建版（`status: provisional_reconstruction`），真实接冰、单机位视线盲轴深度与绝对米制尺度尚待独立验证 |

回放、图表和峰值定位统一读取报告的原片时钟平滑速度。位置和速率分别按 0.08、0.14 秒的高斯标准差平滑。行进段含腾空，峰值排除异常时间步前后 0.32 秒、下肢推断和局部复查样本。回放和两种速度图全程显示。浅黄色背景标注存疑区间，speed_valid 只用于分析筛选，valid 只标记能否播放。source_identity_unknown 提示未逐帧确认身份，geometry_review_mask 标出较大修正或需复查的片段。接触仅在原拟合支撑先验、实体刀具高度及可判读性均允许时标记 inferred。T1–T4 反映证据与敏感性，统计覆盖率尚未校准。

播放器支持跟随、全场、俯视、侧视、拖动旋转与缩放、播放倍率和逐帧。跟随视角只跟随位置。通过「复制当前帧链接」保存版本、帧号和当前视角。以下链接片段定位到第二个镜头的首帧。

```text
#/program/okada-mei-ankara-2026-sp?v=5d7fa230fbf2&frame=1143&view=follow
```

## 本地运行

在本目录执行以下命令，打开 [本地首页](http://localhost:8080/)。

```sh
python -m http.server 8080 --directory dist
```

`dist/` 包含完整静态站点及 Three.js 运行包，可直接部署。浏览器通过 HTTP 加载 ES 模块和二进制文件。

## 开发与校验

```sh
npm ci
npm run build
npm run check
npm run check:site
node scripts/check_replays.mjs
python scripts/validate_public_release.py schema/demo.manifest.json
```

- `scripts/build_site.mjs` 根据 `dist/data/catalog.json` 与共享模板 `dist/assets/site-ui.js` / `dist/assets/content.js` 预渲染英文根路径（`/`）与中文路径（`/zh/`）的全部静态 HTML 页面与 `404.html`；`npm run check:site` 校验所有静态页的多语言元数据、资源相对路径与预渲染结构。
- `web/replay-scene.js` 实现场景、相机、流式进度加载与人体动画。修改后运行 `npm run build` 更新浏览器包与静态页面。Three.js 许可见 [three-LICENSE.txt](dist/assets/three-LICENSE.txt)，人体素模 NAVER Anny 许可与改动说明见 [anny-LICENSE.txt](dist/assets/anny-LICENSE.txt)。
- WebGL 回放统一使用「夜场滑出」训练服配色。着色器按人体静止姿态的局部坐标绘制衣片与滚边，随骨骼变形。服装仅作示意，不代表选手的实际比赛服。无需加载服装模型或贴图，回放数据与分析结果保持原样。
- 播放器冰场为通用模板（`web/rink-template.js`，默认 60 × 30 m、圆角 R 8.5 m，原点在中圈），不再读取场馆重建的场地线；干净白冰、中圈 RinkScience Lab 标志、夜场灯光与看台均由程序生成。「冰面参考线」图层按 IIHF 标准位置示意，非场馆实测。清单可选填 `rink_template: { length_m, width_m, corner_radius_m }` 覆盖模板尺寸；`rink.*.glb` 仅作研究存档，播放器不再下载。
- `scripts/render_poster.py` 用同一模板和分析数据中的 `model_com` 重绘原始质心轨迹图 `poster.webp`：`python scripts/render_poster.py dist/programs/<id>/<version>/manifest.json`。该图如实绘制未平滑的质心轨迹，随清单归档保存。
- `scripts/render_cover.py` 生成目录卡片、播放器载入占位背景与社交分享用的插画版封面 `cover.webp`（目录记录的 `cover` 字段）：轨迹约 0.4 秒平滑、旋转收为圆环标记、跳跃在质心高度峰值处加点、步法着色，颜色与播放器时间轴一致。仅作展示，不用于测量：`python scripts/render_cover.py dist/programs/<id>/<version>/manifest.json`。同一命令会在旁边生成 1200×630 的社交分享卡 `share.png`（加 `--share-only` 只重绘分享卡）；构建时页面的 `og:image` / `twitter:image` 优先使用它，并附带内容哈希 `?v=`，图片一改地址就变，避免 X、搜索引擎沿用旧缓存。
- `dist/assets/replay.js` 管理播放时钟、逐帧、图层、按需加载和分享。浏览器使用同一组原生时间戳播放骨架和双鞋刀。切到后台会暂停。
- `dist/data/catalog.json` 绑定节目、结果版本、封面与清单。`dist/programs/` 下各版本的清单记录时间、场地身份、资源哈希、分析点顺序和模型状态。分析文件按帧、点、XYZ 排列，采用小端 Float32。
- `scripts/check_replays.mjs` 用 Three.js 重新读取发布包，核对全部帧的 GLB 关节及刀身材料点、分析数据和文件哈希。
- 原合成示例的分享地址 `#/program/synthetic-study-001` 和 [示例数据契约](docs/DATA_CONTRACT.md) 保留供旧链接与格式测试使用。

### 从 RinkSpace 重新导出

导出器只读访问登记及其绑定的回放结果、冻结冰场、动作时间表。需要 Python 3.11+、NumPy、SciPy、Pillow 以及登记指向的本地 RinkSpace 数据。

```sh
python scripts/export_web_replay.py ../RinkSpace/events/ankara_2026/programmes/okada_mei_sp/body_provisional_final_1217b.json
python scripts/export_web_replay.py ../RinkSpace/events/ankara_2026/programmes/nayeon_ko_sp/body_provisional_final_1217b.json
python scripts/export_web_replay.py ../RinkSpace/events/ankara_2026/programmes/jin_shuxian_sp/body_provisional_final_1217b.json
python scripts/export_web_replay.py ../RinkSpace/events/ankara_2026/programmes/chen_xi_jin_sp/body_provisional_final_1217b.json
python scripts/export_web_replay.py ../RinkSpace/events/ankara_2026/programmes/stefania_gladki_sp/body_provisional_final_1217b.json
node scripts/check_replays.mjs
```

更新版本时，将目录记录指向新的参数哈希目录并保留已分享的旧版。站点资源包含派生的运动数据、自建冰场与鞋刀几何，以及改编自 NAVER Anny（Apache-2.0）的三维人体素模；比赛原片与非商业受限人体模板（如 SMPL / SMPL-X）留在研究项目中。

## 发布到 GitHub Pages

1. 将本地 `main` 分支推送到目标 GitHub 仓库。
2. 在 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
3. 每次准备发布时，在 **Actions → Deploy GitHub Pages → Run workflow** 选择 `main`。工作流会校验节目数据，然后部署 `dist/`。发布仅由手动操作触发。

所有资源路径均相对站点入口，适用于仓库子路径。站点默认允许搜索收录（`index,follow`，并自动生成 `dist/robots.txt` 与 `dist/sitemap.xml`；如需临时屏蔽收录，可在构建时设置 `SITE_INDEXABLE=0`），并默认在静态页面注入 Cloudflare Web Analytics 统计脚本（构建时设置 `CF_WEB_ANALYTICS_TOKEN=0` 可关闭，或设置为新 token 覆盖）。首次上线的操作见 [GitHub Pages 发布设置](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。
