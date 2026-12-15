const REPO = 'https://github.com/gsbetablocker/RinkSpace';
const DOC = path => `${REPO}/blob/rebuild/${path}`;
// Featured RinkSpace program linked from the editorial pages.
const FEATURED_PROGRAM = '/program/okada-mei-ankara-2026-sp';
const FEATURED_COVER = 'programs/okada-mei-ankara-2026-sp/5d7fa230fbf2/cover.webp';
// Split headline copy on `|` into no-wrap phrases so Chinese titles break between words only.
const phrases = text => (text.includes('|') ? text.split('|').map(p => `<span class="nw">${p}</span>`).join('') : text);

/*
 * Copy guidelines for these pages (written for skating fans, not as a project log):
 * plain sentences, one idea each; no slogan pairs, no "whether you are A or B";
 * terms: 冰鞋 / 冰刀 (skates / blades), 人体模型 (body model), 重心 (center of mass).
 * Licensing lives in one place: the About page #licensing section.
 * Brand: RinkScience Lab is an independent research lab (the site owner, voice "we",
 * never translated in Chinese copy, no founder details); RinkSpace is its project.
 */
export function renderEditorial(route, tr, ctx = {}) {
  const link = ctx.routeHref || (r => `#${r}`);
  const asset = ctx.assetHref || (p => `./${String(p).replace(/^\.\//, '')}`);
  const rinkSpaceMark = ctx.rinkSpaceMark || (() => 'RinkSpace');
  const ext = (href, text) => `<a class="inline-link" href="${href}" target="_blank" rel="noreferrer">${text}</a>`;
  const replayHref = link(FEATURED_PROGRAM);

  if (route === '/technical' || route === '/method' || route === '/policy') {
    return `<div class="wrap info-page ed-page">
      <header class="ed-header">
        <div class="page-kicker">${tr('RinkSpace 技术架构', 'RINKSPACE / HOW IT WORKS')}</div>
        <h1>${phrases(tr('从一路|转播镜头，|还原三维的|冰上滑行', 'Rebuilding skating in 3D from a single broadcast camera'))}</h1>
        <p class="page-lead">${tr(
          '花样滑冰比赛没有动作捕捉，也没有穿戴传感器，能用的只有一路不停摇移、变焦的转播画面。RinkSpace 从这路画面里求出冰场的三维结构、每一帧的相机位置，以及选手的身体姿态和两只冰鞋的运动，再交给浏览器实时渲染。',
          'Figure skating competitions have no motion capture and no wearable sensors. All there is to work with is one broadcast camera that keeps panning and zooming. RinkSpace recovers the rink’s 3D layout, the camera pose in every frame, and the skater’s body and both skates from that footage, then renders the result live in your browser.'
        )}</p>
      </header>

      <section class="ed-section">
        <div class="ed-sec-head">
          <span class="section-number">01 / ${tr('重建流程', 'PIPELINE')}</span>
          <h2>${tr('四个步骤', 'Four steps')}</h2>
        </div>
        <div class="tech-pipeline">
          <article class="tech-card">
            <span class="tech-step">01</span>
            <h3>${tr('冰场', 'The rink')}</h3>
            <p>${tr(
              '利用冰面标线、圆圈和围板，建立整块冰场的三维模型。同一场馆的所有镜头和节目都对齐到这套坐标。',
              'Ice markings, circles and the boards define a 3D model of the whole rink. Every shot and every program from the venue lines up to the same coordinates.'
            )}</p>
          </article>
          <article class="tech-card">
            <span class="tech-step">02</span>
            <h3>${tr('相机', 'The camera')}</h3>
            <p>${tr(
              '按原片的逐帧时间戳，求出转播机位每一刻的摇移、俯仰、变焦和卷帘快门。镜头切换的地方重新开始计算，不做事后拼接。',
              'Using the video’s own frame timestamps, the solver recovers the broadcast camera’s pan, tilt, zoom and rolling shutter at every moment. Each camera cut starts a fresh segment instead of being stitched over.'
            )}</p>
          </article>
          <article class="tech-card">
            <span class="tech-step">03</span>
            <h3>${tr('选手', 'The skater')}</h3>
            <p>${tr(
              '在冰场和相机的约束下，拟合整套节目的身体姿态和两只冰鞋的位置与朝向，同时算出身体重心在冰面上的轨迹和速度。',
              'With the rink and camera fixed, the solver fits the skater’s body pose and the position and orientation of both skates across the whole program, along with the path and speed of the body’s center of mass on the ice.'
            )}</p>
          </article>
          <article class="tech-card">
            <span class="tech-step">04</span>
            <h3>${tr('浏览器', 'Your browser')}</h3>
            <p>${tr(
              '结果打包成轻量的 glTF 文件，逐帧核对后发布。浏览器用这些数据驱动人体模型和冰场，实时渲染。',
              'Results are packed into compact glTF files and checked frame by frame before release. Your browser uses them to drive the body model and the rink in real time.'
            )}</p>
          </article>
        </div>
      </section>

      <section class="ed-section">
        <div class="ed-sec-head">
          <span class="section-number">02 / ${tr('底层求解栈', 'UNDER THE HOOD')}</span>
          <h2>${tr('GPU 求解与工程栈', 'GPU solver and software stack')}</h2>
        </div>
        <div class="tech-stack">
          <article class="stack-card">
            <div class="stack-tags"><span>C++17</span><span>CUDA</span><span>NVIDIA cuDSS</span></div>
            <h3>${tr('GPU 稀疏求解', 'Sparse solving on the GPU')}</h3>
            <p>${tr(
              '自研的 C++ Levenberg–Marquardt 求解器配合 CUDA 核函数和 NVIDIA cuDSS，投影、求导和稀疏线性求解都在 GPU 上完成，一整套节目可以一起优化。',
              'A custom C++ Levenberg–Marquardt solver with CUDA kernels and NVIDIA cuDSS keeps projection, derivatives and sparse linear solves on the GPU, so a whole program can be optimized at once.'
            )}</p>
          </article>
          <article class="stack-card">
            <div class="stack-tags"><span>Python 3.11</span><span>Native PTS</span><span>Reprojection QA</span></div>
            <h3>${tr('同一套投影代码', 'One projection code path')}</h3>
            <p>${tr(
              'Python 负责解码时间戳、准备观测数据、组织拟合和导出网页数据。优化和人工复核用的是同一套投影代码，叠加在原片上看到的结果与三维数据一致。',
              'Python handles timestamp decoding, observation prep, fitting and web export. Optimization and visual review share the same projection code, so what you see overlaid on the video matches the 3D data.'
            )}</p>
          </article>
          <article class="stack-card">
            <div class="stack-tags"><span>Three.js</span><span>WebGL2</span><span>glTF 2.0</span></div>
            <h3>${tr('纯静态网站', 'A fully static site')}</h3>
            <p>${tr(
              '网站只加载带校验的静态文件，不需要服务器渲染，也没有视频推流。每次构建都会自动核对文件完整性和逐帧坐标。',
              'The site serves checksummed static files only, with no server rendering and no video streaming. Every build re-checks file integrity and per-frame coordinates.'
            )}</p>
          </article>
        </div>
      </section>

      <section class="ed-section">
        <div class="ed-sec-head">
          <span class="section-number">03 / ${tr('画面里的数据', 'WHAT YOU SEE')}</span>
          <h2>${tr('画面中每一层代表什么', 'What each layer shows')}</h2>
        </div>
        <div class="tech-table-wrap">
          <table class="tech-table">
            <thead>
              <tr>
                <th>${tr('图层', 'Layer')}</th>
                <th>${tr('含义', 'Meaning')}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>${tr('冰面轨迹与速度', 'Ice path & speed')}</strong></td>
                <td>${tr(
                  '身体重心在冰面上的投影和水平速度。重心由人体模型各部分的体积和冰鞋质量推算，轨迹在镜头切换处保持连续。',
                  'The body’s center of mass projected onto the ice, and its horizontal speed. The center of mass is computed from the body model’s segment volumes and the skates, and the path stays continuous across camera cuts.'
                )}</td>
              </tr>
              <tr>
                <td><strong>${tr('选手与冰鞋', 'Skater & skates')}</strong></td>
                <td>${tr(
                  '每一帧的关节旋转驱动人体模型，两只冰鞋按各自的位置和朝向同步播放。',
                  'Per-frame joint rotations drive the body model; each skate follows its own position and orientation.'
                )}</td>
              </tr>
              <tr>
                <td><strong>${tr('技术动作与下载', 'Elements & downloads')}</strong></td>
                <td>${tr(
                  '时间轴上的动作区间按官方技术分表和比赛视频划定，可以直接点击跳转。每个节目页的「研究数据与下载」提供清单、三维模型和逐帧坐标。',
                  'Element segments on the timeline follow the official protocol and the broadcast, and you can jump straight to them. Each program page offers the manifest, 3D model and per-frame coordinates under Research data & downloads.'
                )}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="ed-note">${tr('本站不托管比赛视频。所用开源组件见', 'No broadcast footage is hosted here. Open-source components are listed under')} <a class="inline-link" href="${link('/about')}#licensing">${tr('许可与致谢', 'Credits & licenses')}</a>${tr('。', '.')}</p>
      </section>

      <section class="ed-section">
        <div class="ed-sec-head">
          <span class="section-number">04 / ${tr('代码与文档', 'CODE & DOCS')}</span>
          <h2>${tr('在 GitHub 查看详细文档', 'Detailed docs on GitHub')}</h2>
        </div>
        <div class="tech-links">
          <a class="tech-link-card" href="${REPO}" target="_blank" rel="noreferrer">
            <strong>${tr('RinkSpace 代码仓库', 'RinkSpace repository')}</strong>
            <span>${tr('Python / C++17 / CUDA 源码与赛事数据', 'Python / C++17 / CUDA source and event data')}</span>
            <b>github.com ↗</b>
          </a>
          <a class="tech-link-card" href="${DOC('docs/SOLVER.md')}" target="_blank" rel="noreferrer">
            <strong>${tr('求解器与相机模型', 'Solver & camera model')}</strong>
            <span>${tr('GPU 稀疏求解、围板形状与卷帘快门的推导', 'GPU sparse solving, board shape and rolling-shutter math')}</span>
            <b>SOLVER.md ↗</b>
          </a>
          <a class="tech-link-card" href="${DOC('docs/ARCHITECTURE.md')}" target="_blank" rel="noreferrer">
            <strong>${tr('系统架构', 'Architecture')}</strong>
            <span>${tr('模块分工、数据归属与原生接口', 'Modules, data ownership and the native interface')}</span>
            <b>ARCHITECTURE.md ↗</b>
          </a>
          <a class="tech-link-card" href="${DOC('docs/VALIDATION.md')}" target="_blank" rel="noreferrer">
            <strong>${tr('核验方法', 'Validation')}</strong>
            <span>${tr('时间戳、原片回投与冰刀的核对方式', 'How timestamps, reprojection and blades are checked')}</span>
            <b>VALIDATION.md ↗</b>
          </a>
          <a class="tech-link-card" href="${DOC('LICENSE.md')}" target="_blank" rel="noreferrer">
            <strong>${tr('许可条款', 'License')}</strong>
            <span>${tr('本项目的使用条款与第三方组件', 'Project terms and third-party components')}</span>
            <b>LICENSE.md ↗</b>
          </a>
        </div>
      </section>

      <div class="page-bottom-link">
        <a class="button primary" href="${replayHref}">${tr('打开三维回放', 'Open the 3D replay')} <span>→</span></a>
        <a href="${link('/about')}" class="text-link">${tr('关于 RinkScience Lab', 'About RinkScience Lab')} →</a>
      </div>
    </div>`;
  }

  if (['/about', '/lab', '/vision', '/notes', '/rinkspace'].includes(route)) {
    // About = the Lab (an independent, non-commercial, not-for-profit research lab founded by skating fans).
    return `<div class="wrap about-page ed-page">
      <div class="about-hero">
        <div class="about-hero-copy">
          <h1>${tr('关于 RinkScience Lab', 'About RinkScience Lab')}</h1>
          <p class="page-lead">${tr(
            'RinkScience Lab 是一家由花样滑冰爱好者发起的独立、非营利研究机构。我们用计算机视觉与人工智能方法研究花样滑冰的冰上运动，把代码、数据与研究过程公开出来，让更多人能以更直观的方式看懂这项运动。',
            'RinkScience Lab is an independent, non-commercial, not-for-profit research lab founded by figure skating fans. We study figure skating with computer vision and AI, keeping our code, data, and methods open so more people can see and understand what happens on the ice.'
          )}</p>
        </div>
      </div>

      <section class="about-pillars">
        <article>
          <span class="section-number">01 / ${tr('开源与透明', 'OPEN & TRANSPARENT')}</span>
          <h2>${tr('推动花滑视觉与 AI 研究公开化', 'Open visual & AI research for skating')}</h2>
          <p>${tr(
            '花样滑冰的视觉分析与三维重建长期停留在封闭的转播特效或内部工具里。我们公开核心求解代码、核验方式和逐帧三维数据，希望推动这一方向的开源协作，让每一份结果都能被独立复查。',
            'Visual analysis and 3D tracking in figure skating have mostly stayed inside closed broadcast tools. We publish our solver code, validation workflow, and per-frame 3D data so research in this area stays open, reproducible, and easy to build on.'
          )}</p>
        </article>
        <article>
          <span class="section-number">02 / ${tr('面向观众', 'FOR EVERYDAY FANS')}</span>
          <h2>${tr('让普通爱好者也能看懂花滑', 'Helping fans see more of the skating')}</h2>
          <p>${tr(
            '电视转播只提供一个不断移动的镜头，冰面覆盖、滑行速度起伏、动作进出路线往往一闪而过。我们希望把这些平时难以察觉的冰上细节做成打开浏览器就能看懂的交互工具，而不必先掌握专业术语。',
            'A broadcast camera shows only one moving angle, so ice coverage, speed changes, and entry or exit paths pass by in a blink. We turn those details into browser tools anyone can explore directly—no technical background required.'
          )}</p>
        </article>
        <article>
          <span class="section-number">03 / ${tr('独立与克制', 'INDEPENDENT & NEUTRAL')}</span>
          <h2>${tr('只呈现数据，不替裁判打分', 'Neutral data, never judging')}</h2>
          <p>${tr(
            '我们不隶属 ISU 或任何滑冰协会、俱乐部与商业机构，也不对选手做主观评价或替代裁判打分。所有重建结果均基于公开比赛转播计算，如实标注来源、版本与单目视角的固有局限。',
            'We are not affiliated with the ISU, any skating federation, club, or commercial partner, and we never score programs or rank skaters. Every reconstruction is derived from public broadcast footage with its source, version, and single-camera limitations stated plainly.'
          )}</p>
        </article>
      </section>

      <section class="about-project">
        <div class="about-project-copy">
          <span class="section-number">${tr('当前项目', 'CURRENT PROJECT')}</span>
          <h2>${rinkSpaceMark()}</h2>
          <p>${tr(
            'RinkSpace 是我们面向花滑观众与研究者的开源三维空间回放数据库。它从比赛转播中还原三维冰场、身体姿态和双脚冰刀，支持自由旋转、缩放、逐帧查看与数据下载。',
            'RinkSpace is our open 3D spatial replay database for skating fans and researchers. It rebuilds the rink, body motion, and both skates from broadcast video, with free camera orbit, frame-by-frame scrubbing, and downloadable data.'
          )}</p>
          <div class="about-cta-row">
            <a class="button primary" href="${link('/database')}">${tr('浏览比赛数据库', 'Browse the database')} <span>→</span></a>
            <a class="text-link" href="${link('/technical')}">${tr('RinkSpace 技术说明', 'How RinkSpace works')} →</a>
          </div>
        </div>
        <a class="about-project-art" href="${replayHref}" aria-label="${tr('打开 RinkSpace 三维回放', 'Open the RinkSpace 3D replay')}">
          <img src="${asset(FEATURED_COVER)}" alt="${tr('RinkSpace 节目滑行路线插图', 'Illustrated skating route from a RinkSpace program')}" loading="lazy" decoding="async">
        </a>
      </section>

      <section class="about-credits" id="licensing">
        <span class="section-number">${tr('许可与致谢', 'CREDITS & LICENSES')}</span>
        <h2>${tr('用到的开源组件', 'Open-source components')}</h2>
        <ul>
          <li><strong>${tr('三维人体模型', '3D body model')}</strong><span>${tr('改编自', 'Adapted from')} ${ext('https://github.com/naver/anny', 'NAVER LABS Anny ↗')}${tr('（', ' (')}${ext(asset('assets/anny-LICENSE.txt'), 'Apache-2.0')}${tr('），拓扑来自', '), topology from')} ${ext('https://static.makehumancommunity.org/', 'MakeHuman / MPFB2 ↗')}${tr('（CC0 1.0）', ' (CC0 1.0)')}</span></li>
          <li><strong>${tr('浏览器渲染', 'Browser rendering')}</strong><span>${ext('https://threejs.org/', 'Three.js ↗')}${tr('（', ' (')}${ext(asset('assets/three-LICENSE.txt'), 'MIT')}${tr('）', ')')}</span></li>
          <li><strong>${tr('比赛视频', 'Broadcast video')}</strong><span>${tr('版权归原权利人所有，本站不托管视频文件。', 'Rights belong to their owners; no video files are hosted here.')}</span></li>
          <li><strong>${tr('本站代码与数据', 'Site code & data')}</strong><span>${tr('许可条款见 GitHub 上的', 'Terms are in')} ${ext(DOC('LICENSE.md'), 'LICENSE.md ↗')}${tr('。', ' on GitHub.')}</span></li>
        </ul>
      </section>

      <section class="about-contact">
        <div>
          <span class="section-number">${tr('联系与参与', 'CONTACT & CONTRIBUTE')}</span>
          <h2>${tr('欢迎来信，也欢迎一起参与', 'Get in touch or get involved')}</h2>
          <p>${tr(
            '发现回放里的问题、想补充节目动作时间轴，或者对花滑视觉分析与开源协作感兴趣，都欢迎写信或在 GitHub 上交流。',
            'Found an issue in a replay, want to help annotate programs, or interested in open-source visual analysis and AI for figure skating? Write to us or join us on GitHub.'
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
