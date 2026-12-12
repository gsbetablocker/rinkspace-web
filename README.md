# RinkScience Lab · Scientia in Glacie

RinkSpace 的双语花样滑冰节目资料库。首页、目录的「在此回放」和节目详情使用同一个三维播放器。目录先加载节目封面，逐帧分析数据在展开时加载。

## 冈田芽衣 · 2026 安卡拉短节目

回放使用 RinkSpace 于 2026-12-03 指定的 `a2257c1c` 暂定版。源登记为 `events/ankara_2026/programmes/okada_mei_sp/fit_v11/local_review_a2257c1c.json`，运动参数 SHA-256 为 `a2257c1ca4c2dcbd83f8a5fbf3b9685f11f7e904135a4f676118317f50e860ed`。

| 项目 | 网页数据 |
| --- | --- |
| 源时钟 | 50 fps，8,329 帧，S01–S09。第 0 帧为原片 0:22.120，第 8,328 帧为 3:08.680。PTS 时基为 1/12800，每帧间隔 256 |
| 人体 | 22 个主要关节的原生旋转和骨盆世界轨迹，驱动经重映射与足部裁剪适配的 NAVER Anny（Apache-2.0，基于 MakeHuman CC0 1.0 拓扑）解剖素模，搭配自建刚性鞋靴与高光钢刃 |
| 双鞋刀 | 左右鞋使用各自的世界位姿，钢刃按结果中的刀身中心线绘制 |
| 坐标与速度 | 分析坐标为冰场 XYZ，Z 向上，单位为米。冰面轨迹与速度均采用人体模型质心（按体积与鞋质量近似估算，非实测质心）的投影与水平速度分量。模型尺度尚待独立验证 |
| 逐帧分析 | 22 个关节、双刀各 3 个固定材料点与人体模型质心（`model_com`），保留源时间、切镜、源观测缺失与推断标记。动作导航取自该节目的动作时间表 |
| 结果限制 | 回放 0:28 附近 3T 落冰左膝瞬变、1:10 与 1:25 局部穿模、2:40 附近抓脚深度仍有剩余偏差（均为回放时间，回放 0:00 = 原片 0:22.12）。真实接冰、单机位深度与绝对精度尚待验证 |

播放器支持跟随、全场、俯视、侧视、拖动旋转与缩放、播放倍率和逐帧。跟随视角只跟随位置。通过「复制当前帧链接」保存版本、帧号和当前视角。以下链接片段定位到第二个镜头的首帧。

```text
#/program/okada-mei-ankara-2026-sp?v=a2257c1ca4c2&frame=1143&view=follow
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
- 播放器冰场为通用模板（`web/rink-template.js`，默认 60 × 30 m、圆角 R 8.5 m，原点在中圈），不再读取场馆重建的场地线；干净白冰、中圈 RinkScience Lab 标志、夜场灯光与看台均由程序生成。「冰面参考线」图层按 IIHF 标准位置示意，非场馆实测。清单可选填 `rink_template: { length_m, width_m, corner_radius_m }` 覆盖模板尺寸；`rink.*.glb` 仅作研究存档，播放器不再下载。
- `scripts/render_poster.py` 用同一模板和分析数据中的 `model_com` 重绘节目封面：`python scripts/render_poster.py dist/programs/<id>/<version>/manifest.json`。该图如实绘制质心轨迹，作为播放器加载前的占位图。
- `scripts/render_cover.py` 生成目录卡片与社交分享用的插画版封面 `cover.webp`（目录记录的 `cover` 字段）：轨迹约 0.4 秒平滑、旋转收为圆环标记、跳跃在质心高度峰值处加点、步法着色，颜色与播放器时间轴一致。仅作展示，不用于测量：`python scripts/render_cover.py dist/programs/<id>/<version>/manifest.json`。
- `dist/assets/replay.js` 管理播放时钟、逐帧、图层、按需加载和分享。浏览器使用同一组原生时间戳播放骨架和双鞋刀。切到后台会暂停。
- `dist/data/catalog.json` 绑定节目、结果版本、封面与清单。`dist/programs/` 下各版本的清单记录时间、场地身份、资源哈希、分析点顺序和模型状态。分析文件按帧、点、XYZ 排列，采用小端 Float32。
- `scripts/check_replays.mjs` 用 Three.js 重新读取发布包，核对全部帧的 GLB 关节及刀身材料点、分析数据和文件哈希。
- 原合成示例的分享地址 `#/program/synthetic-study-001` 和 [示例数据契约](docs/DATA_CONTRACT.md) 保留供旧链接与格式测试使用。

### 从 RinkSpace 重新导出

导出器只读访问登记及其绑定的回放结果、冻结冰场、动作时间表。需要 Python 3.11+、NumPy、SciPy、Pillow 以及登记指向的本地 RinkSpace 数据。

```sh
python scripts/export_web_replay.py ../RinkSpace/events/ankara_2026/programmes/okada_mei_sp/fit_v11/local_review_a2257c1c.json
node scripts/check_replays.mjs
```

更新版本时，将目录记录指向新的参数哈希目录并保留已分享的旧版。站点资源包含派生的运动数据、自建冰场与鞋刀几何，以及改编自 NAVER Anny（Apache-2.0）的三维人体素模；比赛原片与非商业受限人体模板（如 SMPL / SMPL-X）留在研究项目中。

## 发布到 GitHub Pages

1. 将本地 `main` 分支推送到目标 GitHub 仓库。
2. 在 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
3. 每次准备发布时，在 **Actions → Deploy GitHub Pages → Run workflow** 选择 `main`。工作流会校验节目数据，然后部署 `dist/`。发布仅由手动操作触发。

所有资源路径均相对站点入口，适用于仓库子路径。站点沿用 `noindex,nofollow` 搜索索引设置。首次上线的操作见 [GitHub Pages 发布设置](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。
