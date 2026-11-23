# RinkScience Lab · Scientia in Glacie

RinkScience Lab 的双语品牌网站与 RinkSpace 节目资料库框架。

**此版本仅包含合成数据。** 任何画面、人体、速度与坐标均不是对真实选手的测量，也不证明 RinkSpace 研究求解器已经完成或达到精度目标。

## 从这里开始

- docs/PRODUCT_STRATEGY.md：品牌、访客体验、资料库、发布与持续运营的产品方案。
- docs/ROADMAP.md：阶段验收与第一份真实数据的交接范围。
- docs/DATA_CONTRACT.md：公开数据契约、字段和发布边界。
- schema/program.schema.json、schema/frame.schema.json：数据结构规范。
- scripts/validate_public_release.py：人工决定记录与明确资产白名单的导出检查。

本项目独立于研究求解仓库。没有改动 RinkSpace 求解器、训练、拟合或现有审核结果。

## 运行

网站无需安装依赖或构建，dist/ 是可直接部署的静态目录。ES modules 与 JSON 读取需要 HTTP 服务，不能直接双击 index.html 使用 file://。

在普通本地开发环境：

    python -m http.server 8080 --directory dist

然后访问 http://localhost:8080/。

检查语法与示例契约：

    npm run check
    python scripts/validate_public_release.py schema/demo.manifest.json

## 发布到 GitHub Pages

本仓库从 RinkScience Lab 的 Sites 第 4 版导入。网页、节目目录和回放器位于 `dist/`，可以直接编辑。资源使用相对路径，分享链接使用 hash 路由，因此仓库名可以更改。

1. 在 GitHub 创建空的公开仓库，将本地 `main` 分支推送到该仓库。
2. 在仓库的 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
3. 在 **Actions → Deploy GitHub Pages → Run workflow** 选择 `main` 并运行一次。此后每次推送到 `main` 都会自动校验并部署 `dist/`。

部署成功后可在 **Settings → Pages** 查看网址。普通项目仓库的网址格式为 `https://<账号或组织>.github.io/<仓库名>/`。例如，在站点地址末尾加上 `#/program/synthetic-study-001?t=29.00&view=top&mode=inspect`，即可直接打开指定时刻的回放。[GitHub Pages 发布设置](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## 代码分工

| 文件 | 职责 |
| --- | --- |
| dist/index.html | 页面入口、元信息 |
| dist/assets/app.js | 路由、首页、目录、节目页、交互、下载 |
| dist/assets/content.js | 产品、方法、品牌、愿景、札记与政策的双语文案 |
| dist/assets/viewer.js | 无第三方运行依赖的 Canvas 三维投影与合成帧序 |
| dist/assets/style.css | 响应式研究图版设计 |
| dist/data/catalog.json | 当前目录记录 |

当前使用 hash 路由，支持时间、视角、阅读模式的分享链接：

    #/program/synthetic-study-001?t=29.00&view=top&mode=inspect

## 已实现的交互

- 中文 / English 文案切换，偏好保存在本地浏览器。
- 搜索与数据状态筛选，真实测量目录保留诚实空状态。
- 3D 投影的冰场、轨迹与几何示意人体；拖动旋转、缩放与复位。
- 空间、俯视、跟随三种相机视角。
- 播放/暂停、四档速度、时间轴、逐帧和键盘操作。
- 同步坐标/平面速度、可见图层、速度图跳转。
- 普通探索/专业检查两种阅读层次。
- 缺测区间内清空位置/速度/人体，轨迹与速度图保持断开。
- 数据护照、4,500 帧合成 JSON 与 CSV 下载。
- 一刻的时间/相机模式/阅读模式深链接。

默认不自动播放；不加载外部字体、第三方分析脚本、视频或远程模型。

## 两类示例的区别

浏览器 viewer.js 生成完整 4,500 帧交互序列，90 秒、50 fps，第 1400–1549 帧缺测。播放器下载包含完整序列。

schema/demo.frames.sample.json 是 **8 条格式样本**，配套 demo.manifest.json 明确为 illustrative_sample。它服务接入说明，位置不承诺与浏览器曲线相同，不能替代完整序列。浏览器下载目前使用 rinkscience.viewer-demo.v0.1 格式，也不冒充正式节目发布包。

## 下一步：接真实数据

当前回放器仍绑定合成序列，**尚未完成 manifest 驱动的真实节目数据适配器**。不能仅替换 catalog.json 就认为已发布真实结果。

建议下一次开发按以下顺序：

1. 固定第一份经用户审核、允许公开的真实发布包。
2. 以 program.schema.json 和 frame.schema.json 导出数据，明确缺测、尺度、代表点和全部镜头。
3. 为 viewer 增加数据源接口，例如 loadRelease(manifest, frameChunks, scene)；保留播放器控制，不改动研究求解逻辑。
4. 从 manifest 创建页面文案、时间轴、图层能力和数据护照；不允许硬编码演示值泄漏到真实节目。
5. 真实记录不使用合成示意人体代替未知姿态。未发布人体能力时禁用并解释图层。
6. 对一份固定版本做逐帧对应和缺测校验，再纳入资料库。
7. 规模增加后，生成真实路径的独立 HTML 页面与目录索引，之后按维护需要引入数据库。

若接入 glTF/GLB，世界坐标 z-up 与 glTF 坐标约定应显式转换；骨骼/mesh 时间插值仅属于显示层，研究读数必须来自原始发布帧。人体资产须先完成具体许可核验。

## 发布和匿名边界

GitHub Pages 版本用于公开展示合成演示。页面沿用原站的 `noindex,nofollow` 设置，访客可以通过链接访问，遵守该设置的搜索引擎会跳过收录。接入真实节目时，按 [公开数据契约](docs/DATA_CONTRACT.md) 核验发布范围与许可。

站点自动地址可能带既有账号别名，存在交叉关联。文案不含真实姓名、个人 GitHub、ORCID、雇主或虚构机构。公开源码/下载时还应检查作者信息、文件路径、日志和资产 metadata。

发布检查器只能验证记录与白名单一致性，不能自动审核精度、认定素材权利或授予许可。真实人体资产和完整节目可复演数据需要单独审批其发布范围。

## 实现范围

这是产品与网站框架，不是在线重建服务；无账号体系、投稿、评论、付费、数据库或研究任务执行后端。身体由程序生成的线段和关节点表示，不是已训练/已验证的人体模型。未来能力通过明确的阶段验收逐项加入。
