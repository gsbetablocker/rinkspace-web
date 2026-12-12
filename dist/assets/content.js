const REPO = 'https://github.com/gsbetablocker/RinkSpace';
const DOC = path => `${REPO}/blob/rebuild/${path}`;
// Split headline copy on `|` into no-wrap phrases so Chinese titles break between words only.
const phrases = text => (text.includes('|') ? text.split('|').map(p => `<span class="nw">${p}</span>`).join('') : text);

export function renderEditorial(route, tr, ctx = {}) {
  const link = ctx.routeHref || (r => `#${r}`);
  const asset = ctx.assetHref || (p => `./${String(p).replace(/^\.\//, '')}`);
  if (route === '/technical' || route === '/method' || route === '/policy') {
    return `<div class="wrap info-page ed-page">
      <header class="ed-header">
        <div class="page-kicker">${tr('技术架构', 'RINKSPACE / TECHNICAL ARCHITECTURE')}</div>
        <h1>${phrases(tr('从单机位|比赛转播，|重建完整的|三维冰场|与滑行运动', 'Reconstructing full 3D rink and skating motion from single-camera broadcast video'))}</h1>
        <p class="page-lead">${tr(
          '花样滑冰赛场没有多机位动捕棚，也没有穿戴式传感器——留存下来的只有持续摇移和变焦的转播画面。我们通过自研几何建模与 GPU 数值求解管线，从单机位比赛视频恢复统一的三维冰场、逐帧物理相机、连续三维人体与双脚冰刀轨迹，并在浏览器中自由视角回放。',
          'Figure skating competitions have no multi-camera mocap rig and no wearable sensors—only broadcast video that continuously pans and zooms. Our custom geometric modeling and GPU numerical solver pipeline recovers a shared 3D rink, frame-accurate physical cameras, continuous 3D body motion and both skate blades straight from broadcast footage for interactive browser replay.'
        )}</p>
      </header>

      <section class="ed-section">
        <div class="ed-sec-head">
          <span class="section-number">01 / ${tr('重建链路', 'RECONSTRUCTION PIPELINE')}</span>
          <h2>${tr('四阶段端到端管线', 'Four-stage reconstruction pipeline')}</h2>
        </div>
        <div class="tech-pipeline">
          <article class="tech-card">
            <span class="tech-step">01</span>
            <h3>${tr('共享三维冰场建模', 'Shared 3D rink geometry')}</h3>
            <p>${tr(
              '利用冰面标线、争球圆、连续闭合围板与广告边界建立统一的三维场地模型，让同一赛场的所有镜头与节目共用一套空间基准。',
              'Builds a unified 3D arena model from ice markings, faceoff circles, continuous rink boards and board artwork so every shot and program shares one spatial reference.'
            )}</p>
          </article>
          <article class="tech-card">
            <span class="tech-step">02</span>
            <h3>${tr('物理云台与滚动快门相机', 'Physical PTZ & rolling shutter')}</h3>
            <p>${tr(
              '严格对齐原片原生时间戳，对真实云台的摇移、俯仰、变焦与滚动快门逐镜求解连续运动，切镜处自然断开，不靠事后平滑伪造连贯性。',
              'Driven strictly by native source timestamps, solving continuous pan, tilt, zoom and rolling-shutter exposure per camera shot while breaking cleanly across cuts.'
            )}</p>
          </article>
          <article class="tech-card">
            <span class="tech-step">03</span>
            <h3>${tr('连续人体与刚性双鞋刀', 'Continuous body & twin skates')}</h3>
            <p>${tr(
              '在三维冰场与相机约束下联合拟合全节目连续人体姿态与刚性装配的双滑冰靴和钢刃，并同步导出人体模型质心（COM）的冰面投影与水平滑速。',
              'Jointly solves full-program continuous body kinematics and rigid ankle-mounted skates and blades under rink and camera constraints, alongside model center-of-mass (COM) projection and speed.'
            )}</p>
          </article>
          <article class="tech-card">
            <span class="tech-step">04</span>
            <h3>${tr('全帧校验与浏览器渲染', 'Verified browser delivery')}</h3>
            <p>${tr(
              '将验证后的关节运动、原生鞋刀几何与质心轨迹打包为轻量化静态 glTF 资产，经全帧自动回读校验后，在浏览器端驱动适配 Anny（Apache-2.0）的人体素模与纹理冰场实时呈现。',
              'Packages verified joint motion, native skate geometry and COM paths into lightweight static glTF bundles checked across every frame, rendered live in the browser with an adapted Anny (Apache-2.0) body mesh and textured ice.'
            )}</p>
          </article>
        </div>
      </section>

      <section class="ed-section">
        <div class="ed-sec-head">
          <span class="section-number">02 / ${tr('底层求解栈', 'CORE SOLVER STACK')}</span>
          <h2>${tr('专用 GPU 稀疏优化与工程架构', 'Custom GPU sparse optimization & software stack')}</h2>
        </div>
        <div class="tech-stack">
          <article class="stack-card">
            <div class="stack-tags"><span>C++17</span><span>CUDA</span><span>NVIDIA cuDSS</span></div>
            <h3>${tr('GPU 驻留稀疏求解核心', 'GPU-resident sparse solver')}</h3>
            <p>${tr(
              '自研 C++ 阻尼 Levenberg–Marquardt 控制器与 CUDA 核函数，将几何投影、滚动快门求导、局部消元与稀疏线性系统求解（NVIDIA cuDSS）全部留在 GPU 端完成，兼顾大规模联合优化的精度与速度。',
              'A custom C++ damped Levenberg–Marquardt controller drives GPU-resident CUDA kernels and NVIDIA cuDSS sparse solves—keeping projection, rolling-shutter derivatives, local elimination and linear solves entirely on the GPU.'
            )}</p>
          </article>
          <article class="stack-card">
            <div class="stack-tags"><span>Python 3.11</span><span>Native PTS</span><span>Reprojection QA</span></div>
            <h3>${tr('前向一致性与原片回投核验', 'Projection parity & source review')}</h3>
            <p>${tr(
              'Python 层负责原片原生时间戳解码、观测准备、人体/鞋刀拟合编排与网页导出；数值优化与原片回投审阅共享完全一致的几何投影实现，确保画面叠加与三维结果严格同源。',
              'Python orchestrates native-timestamp decoding, observation preparation, body/skate fitting and web export, sharing the exact same forward projection code between optimization residuals and source-video reprojection review.'
            )}</p>
          </article>
          <article class="stack-card">
            <div class="stack-tags"><span>Three.js</span><span>WebGL2</span><span>glTF 2.0</span></div>
            <h3>${tr('零后端负担的静态三维交付', 'Zero-backend static 3D delivery')}</h3>
            <p>${tr(
              '网站直接加载带哈希校验的静态三维资源，不依赖服务端视频推流或实时 GPU 推理；每次构建自动核验脚本、文件完整性与全帧坐标一致性，在桌面与手机浏览器均能流畅交互。',
              'The site serves content-hashed static 3D assets directly with no server-side render stream. Automated checks verify scripts, asset integrity and full-frame coordinate parity on every build for smooth desktop and mobile playback.'
            )}</p>
          </article>
        </div>
      </section>

      <section class="ed-section">
        <div class="ed-sec-head">
          <span class="section-number">03 / ${tr('数据口径与边界', 'DATA DEFINITIONS & SCOPE')}</span>
          <h2>${tr('画面中每一层数据代表什么', 'What each layer on screen represents')}</h2>
        </div>
        <div class="tech-table-wrap">
          <table class="tech-table">
            <thead>
              <tr>
                <th>${tr('页面图层 / 指标', 'Layer / Metric')}</th>
                <th>${tr('实际定义与口径', 'Definition & Scope')}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>${tr('冰面轨迹与滑速（km/h）', 'Ice path & speed (km/h)')}</strong></td>
                <td>${tr(
                  '采用人体模型质心（COM，按分段体积与刚性冰鞋质量近似估算，非现场实测质心）向冰面的垂直投影与水平速度分量，全节目跨切镜连续展示。',
                  'Vertical ice projection and horizontal speed of the model center of mass (approximated from body segment volumes and rigid skates, not measured subject mass), rendered continuously across camera cuts.'
                )}</td>
              </tr>
              <tr>
                <td><strong>${tr('三维滑手与双鞋刀', '3D skater & twin skates')}</strong></td>
                <td>${tr(
                  '原生三维关节旋转与双四元数蒙皮（DQS）驱动经 22 关节重映射与足部裁剪的 NAVER Anny（Apache-2.0，基于 MakeHuman CC0 1.0 拓扑）解剖素模，搭配项目自建的刚性鞋靴与高光钢刃几何按独立世界位姿同步播放。',
                  'Native 3D joint rotations and Dual-Quaternion Skinning (DQS) drive a 22-joint-remapped, boot-trimmed NAVER Anny (Apache-2.0; MakeHuman CC0 1.0 topology) anatomical mesh, paired with project-built rigid boot and steel blade geometry animated in independent world poses.'
                )}</td>
              </tr>
              <tr>
                <td><strong>${tr('动作时间轴与坐标下载', 'Element timeline & downloads')}</strong></td>
                <td>${tr(
                  '进度条上的技术元素区间对照赛事官方技术表与原片时序划定，便于快速定位与慢放；每个节目页底部均开放清单、三维模型与逐帧三维坐标下载。',
                  'Element markers on the timeline follow official ISU protocols and source timing for quick jumps and slow-motion review; every program page provides downloadable manifests, 3D models and frame-by-frame coordinates.'
                )}</td>
              </tr>
              <tr>
                <td><strong>${tr('单机位边界与资产合规', 'Single-view scope & licensing')}</strong></td>
                <td>${tr(
                  '单机位视觉重建在遮挡深度、绝对现场尺度标定及物理接冰力学上仍有固有边界。本站不托管原片视频，也不分发仅限非商业用途的第三方人体模板（如 SMPL / SMPL-X）。三维人体素模改编自 NAVER Anny（',
                  'Single-view reconstruction carries inherent boundaries in occluded depth, independent metric calibration and measured ice-contact forces. Broadcast footage and non-commercial restricted templates (such as SMPL / SMPL-X) are never redistributed. The 3D body adapts NAVER Anny ('
                )}<a class="inline-link" href="${asset('assets/anny-LICENSE.txt')}" target="_blank" rel="noreferrer">Apache-2.0</a>${tr('，MakeHuman CC0 1.0 拓扑），浏览器端集成 Three.js（', ', MakeHuman CC0 1.0 topology) and the viewer bundles Three.js (')}<a class="inline-link" href="${asset('assets/three-LICENSE.txt')}" target="_blank" rel="noreferrer">MIT</a>${tr('），详见 ', '); see ')}<a class="inline-link" href="${link('/about')}#licensing">${tr('开源许可说明', 'open-source notices')}</a>${tr(' 与 GitHub ', ' and GitHub ')}<a class="inline-link" href="${DOC('LICENSE.md')}" target="_blank" rel="noreferrer">LICENSE.md ↗</a>${tr('。', '.')}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="ed-section">
        <div class="ed-sec-head">
          <span class="section-number">04 / ${tr('代码与公开文档', 'CODE & DOCUMENTATION')}</span>
          <h2>${tr('在 GitHub 查阅详细推导、核验标准与许可', 'Explore full math, validation criteria and licensing on GitHub')}</h2>
        </div>
        <div class="tech-links">
          <a class="tech-link-card" href="${REPO}" target="_blank" rel="noreferrer">
            <strong>RinkSpace ${tr('核心仓库', 'Core Repository')}</strong>
            <span>${tr('Python / C++17 / CUDA 源码与赛事数据登记', 'Python / C++17 / CUDA engine and event registrations')}</span>
            <b>github.com ↗</b>
          </a>
          <a class="tech-link-card" href="${DOC('docs/SOLVER.md')}" target="_blank" rel="noreferrer">
            <strong>${tr('数值求解与相机模型', 'Solver & Camera Model')}</strong>
            <span>${tr('GPU 稀疏 LM、cuDSS、超椭圆围挡与隐式滚动快门推导', 'GPU sparse LM, cuDSS, superellipse boards & rolling shutter')}</span>
            <b>SOLVER.md ↗</b>
          </a>
          <a class="tech-link-card" href="${DOC('docs/ARCHITECTURE.md')}" target="_blank" rel="noreferrer">
            <strong>${tr('系统架构与模块边界', 'System Architecture')}</strong>
            <span>${tr('模块职责、数据所有权与原生核心接口', 'Module boundaries, data ownership & native C ABI')}</span>
            <b>ARCHITECTURE.md ↗</b>
          </a>
          <a class="tech-link-card" href="${DOC('docs/VALIDATION.md')}" target="_blank" rel="noreferrer">
            <strong>${tr('核验与结果判定标准', 'Validation Criteria')}</strong>
            <span>${tr('原生曝光时钟、同源回投复核与双刀全程核查', 'Native PTS clock, source reprojection & full-blade review')}</span>
            <b>VALIDATION.md ↗</b>
          </a>
          <a class="tech-link-card" href="${DOC('LICENSE.md')}" target="_blank" rel="noreferrer">
            <strong>${tr('项目许可与第三方声明', 'Licensing & Third-Party Rights')}</strong>
            <span>${tr('项目自有资产条款及全部上游开源组件归属', 'Project terms and upstream open-source attributions')}</span>
            <b>LICENSE.md ↗</b>
          </a>
        </div>
      </section>

      <div class="page-bottom-link">
        <a class="button primary" href="${link('/program/okada-mei-ankara-2026-sp')}">${tr('体验三维空间回放', 'Explore 3D replay')} <span>→</span></a>
        <a href="${link('/about')}" class="text-link">${tr('关于 RinkScience Lab', 'About RinkScience Lab')} →</a>
      </div>
    </div>`;
  }

  if (['/about', '/lab', '/vision', '/notes', '/rinkspace'].includes(route)) {
    return `<div class="wrap about-page ed-page">
      <div class="about-hero">
        <div class="about-hero-copy">
          <span class="page-kicker">${tr('关于 RinkScience Lab', 'ABOUT RINKSCIENCE LAB')}</span>
          <h1>${phrases(tr('用空间几何，|重新看懂|花样滑冰', 'Seeing figure skating in three dimensions'))}</h1>
          <p class="page-lead">${tr(
            'RinkScience Lab 是一个专注花样滑冰空间运动分析的独立研究项目。我们用计算机视觉与三维几何重建，把平时只能透过摇移转播镜头瞥见的冰上路线、滑行速度与身体姿态，放进同一块可以自由旋转、拉近、逐帧回看的真实三维冰场里。',
            'RinkScience Lab is an independent research project focused on spatial movement analysis in figure skating. Using computer vision and 3D geometric reconstruction, we bring the skating paths, speed changes and body mechanics normally flattened inside moving broadcast shots into a unified 3D rink you can orbit, zoom and inspect frame by frame.'
          )}</p>
          <div class="about-cta-row">
            <a class="button primary" href="${link('/program/okada-mei-ankara-2026-sp')}">${tr('体验三维空间回放', 'Explore 3D replay')} <span>→</span></a>
            <a class="text-link" href="${link('/technical')}">${tr('阅读技术架构与求解栈', 'Read the technical architecture')} →</a>
          </div>
        </div>

        <aside class="about-snapshot" aria-label="${tr('项目概况', 'Project snapshot')}">
          <div class="snap-kicker">RINKSCIENCE LAB · SCIENTIA IN GLACIE</div>
          <dl class="snap-list">
            <div>
              <dt>${tr('核心产品', 'Product')}</dt>
              <dd>${tr('RinkSpace 花样滑冰三维空间回放数据库', 'RinkSpace 3D Spatial Replay Database')}</dd>
            </div>
            <div>
              <dt>${tr('技术开源与文档', 'Open Documentation')}</dt>
              <dd><a href="${REPO}" target="_blank" rel="noreferrer">github.com/gsbetablocker/RinkSpace ↗</a></dd>
            </div>
            <div>
              <dt>${tr('联系邮箱', 'Contact')}</dt>
              <dd><a href="mailto:contact@rinksciencelab.org">contact@rinksciencelab.org</a></dd>
            </div>
          </dl>
        </aside>
      </div>

      <section class="about-pillars">
        <article>
          <span class="section-number">01 / ${tr('为什么做 RinkSpace', 'WHY RINKSPACE')}</span>
          <h2>${tr('补上转播画面缺失的空间视角', 'Restoring the spatial view missing from broadcast')}</h2>
          <p>${tr(
            '花样滑冰是一项极度依赖冰面弧线、节奏加速与三维身体姿态的运动，但单机位电视转播天然把空间压扁在不断摇移和变焦的画框里——看视频时很难直观判断一套步法究竟覆盖了多大冰面、起跳前后的速度如何变化，或者落冰瞬间双刀与躯干在冰场中的真实朝向。RinkSpace 并不是要替代比赛视频，而是为观众、教练与研究者补上一层可自由探索的三维空间视图。',
            'Figure skating lives in ice coverage, acceleration and 3D body geometry, yet single-camera broadcasts flatten those cues inside a constantly panning, zooming frame. Watching video alone makes it hard to judge how much rink a step sequence actually spans, how speed builds into a jump, or how skates and torso align at landing. RinkSpace adds that missing spatial layer without replacing the broadcast itself.'
          )}</p>
        </article>

        <article>
          <span class="section-number">02 / ${tr('工程原则', 'HOW WE BUILD')}</span>
          <h2>${tr('把复杂留给求解器，把直觉留给观众', 'Hard math underneath, effortless playback on top')}</h2>
          <p>${tr(
            '在底层，我们用自研 C++17 / CUDA / cuDSS 求解器严格对齐原片整数时间戳与物理相机几何，并在每个节目页开放逐帧三维坐标和核验版本，确保数据经得起复查。在前台，我们把这些结果打磨成打开即播、随手可转、支持全屏与真冰面质感的网页播放器——不必先学摄影测量术语，任何人都可以直接感受到冰上运动的力学美感。',
            'Under the hood, our C++17 / CUDA / cuDSS solver respects native integer video timestamps and physical camera geometry, and every published program exposes versioned 3D coordinates for inspection. On the surface, we craft an immediate, low-glare interactive 3D player with fullscreen and free-camera controls—so anyone can feel the mechanics of skating without first reading a photogrammetry paper.'
          )}</p>
        </article>

        <article id="licensing">
          <span class="section-number">03 / ${tr('许可与资产边界', 'RIGHTS & LICENSING')}</span>
          <h2>${tr('透明的来源与分项许可', 'Clear provenance and layered licensing')}</h2>
          <p>${tr(
            '本站仅分发由研究管线派生的运动数据、冰场几何与自建刚性鞋靴/冰刀，不托管比赛原片视频或仅限非商业用途的人体模板。三维人体素模基于',
            'This site distributes derived motion data, rink geometry and project-built rigid skates—never broadcast video files or non-commercial restricted body models. The 3D body mesh adapts'
          )} <a class="inline-link" href="https://github.com/naver/anny" target="_blank" rel="noreferrer">NAVER LABS Anny ↗</a>${tr('（', ' (')}<a class="inline-link" href="${asset('assets/anny-LICENSE.txt')}" target="_blank" rel="noreferrer">Apache-2.0</a>${tr('，底层拓扑源自 ', ', built on ')}<a class="inline-link" href="https://static.makehumancommunity.org/" target="_blank" rel="noreferrer">MakeHuman / MPFB2 ↗</a>${tr(' CC0 1.0），经 22 关节重映射与足部裁剪适配；前端渲染集成 ', ' CC0 1.0 topology) via 22-joint remapping and boot trimming; browser rendering bundles ')}<a class="inline-link" href="https://threejs.org/" target="_blank" rel="noreferrer">Three.js ↗</a>${tr('（', ' (')}<a class="inline-link" href="${asset('assets/three-LICENSE.txt')}" target="_blank" rel="noreferrer">MIT</a>${tr('）。完整项目条款见 GitHub ', '). Full project terms live in ')}<a class="inline-link" href="${DOC('LICENSE.md')}" target="_blank" rel="noreferrer">LICENSE.md ↗</a>${tr('。', ' on GitHub.')}</p>
        </article>
      </section>

      <section class="about-contact">
        <div>
          <span class="section-number">${tr('联系我们', 'CONTACT')}</span>
          <h2>${tr('欢迎交流与合作', 'Get in touch')}</h2>
          <p>${tr(
            '无论你是花样滑冰爱好者、教练与运动员、体育数据分析师，还是计算机视觉与图形学研究者——如果你对数据细节有疑问、发现回放问题，或对后续合作与研究方向感兴趣，欢迎随时来信。',
            'Whether you are a figure skating fan, coach, athlete, sports analyst, or computer vision and graphics researcher—if you have questions about the data, spot an issue, or want to discuss collaborations, we would love to hear from you.'
          )}</p>
        </div>
        <div class="about-contact-actions">
          <a class="button primary" href="mailto:contact@rinksciencelab.org">contact@rinksciencelab.org</a>
          <a class="button secondary" href="${REPO}" target="_blank" rel="noreferrer">GitHub · RinkSpace ↗</a>
        </div>
      </section>
    </div>`;
  }
  return null;
}
