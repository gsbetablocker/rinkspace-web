const REPO = 'https://github.com/gsbetablocker/RinkSpace';
const DOC = path => `${REPO}/blob/rebuild/${path}`;
// Featured RinkSpace program linked from the editorial pages.
const FEATURED_PROGRAM = '/program/okada-mei-ankara-2026-sp';
const FEATURED_COVER = 'programs/okada-mei-ankara-2026-sp/a2257c1ca4c2/cover.webp';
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
    // About = the Lab (an independent research lab, voice "we"); RinkSpace is presented as its project.
    return `<div class="wrap about-page ed-page">
      <div class="about-hero">
        <div class="about-hero-copy">
          <span class="page-kicker">${tr('关于 RinkScience Lab', 'ABOUT RINKSCIENCE LAB')}</span>
          <h1>${phrases(tr('用空间几何，|重新看懂|花样滑冰', 'Seeing figure skating in three dimensions'))}</h1>
          <p class="page-lead">${tr(
            'RinkScience Lab 是一家独立研究机构，用计算机视觉和三维几何研究花样滑冰的空间运动：选手在冰面上滑过的路线、速度的起伏，以及身体和冰刀的姿态。我们的格言 Scientia in Glacie，意思是「冰上的科学」。',
            'RinkScience Lab is an independent research lab studying how figure skating moves through space: the paths skaters trace on the ice, how their speed rises and falls, and how their body and blades are positioned. Our motto, Scientia in Glacie, means “science on ice.”'
          )}</p>
        </div>
      </div>

      <section class="about-project">
        <div class="about-project-copy">
          <span class="section-number">${tr('我们的项目', 'OUR PROJECT')}</span>
          <h2>${rinkSpaceMark()}</h2>
          <p>${tr(
            'RinkSpace 是我们的花样滑冰三维回放数据库。它从比赛转播中还原整块冰场、选手的身体姿态和两只冰鞋的运动，你可以随意旋转、拉近，逐帧回看每一套节目。',
            'RinkSpace is our 3D replay database for figure skating. It rebuilds the rink, the skater’s body and both skates from broadcast video, so you can orbit, zoom and step through every program frame by frame.'
          )}</p>
          <div class="about-cta-row">
            <a class="button primary" href="${replayHref}">${tr('打开三维回放', 'Open the 3D replay')} <span>→</span></a>
            <a class="text-link" href="${link('/technical')}">${tr('RinkSpace 技术说明', 'How RinkSpace works')} →</a>
          </div>
        </div>
        <a class="about-project-art" href="${replayHref}" aria-label="${tr('打开 RinkSpace 三维回放', 'Open the RinkSpace 3D replay')}">
          <img src="${asset(FEATURED_COVER)}" alt="${tr('RinkSpace 节目滑行路线插图', 'Illustrated skating route from a RinkSpace program')}" loading="lazy" decoding="async">
        </a>
      </section>

      <section class="about-pillars">
        <article>
          <span class="section-number">01 / ${tr('研究方向', 'WHAT WE STUDY')}</span>
          <h2>${tr('转播画面里丢失的空间', 'The space a broadcast leaves out')}</h2>
          <p>${tr(
            '看比赛视频时，很难判断一段步法覆盖了多大的冰面、起跳前速度怎样累积、落冰时冰刀和躯干朝向哪里。我们研究的，就是这些被转播画框压扁的空间信息。',
            'From video alone it’s hard to tell how much ice a step sequence covers, how speed builds into a jump, or where the blade and torso point on landing. That spatial information, flattened by the broadcast frame, is what we study.'
          )}</p>
        </article>
        <article>
          <span class="section-number">02 / ${tr('工作方式', 'HOW WE WORK')}</span>
          <h2>${tr('可以复查的结果', 'Results you can check')}</h2>
          <p>${tr(
            '我们用自研的 C++ / CUDA 求解器，严格按原片时间戳和相机几何计算。发布的每个节目都附带可下载的逐帧三维坐标，任何人都可以拿去复查。',
            'We use our own C++/CUDA solver and follow each video’s timestamps and camera geometry exactly. Every published program comes with downloadable per-frame 3D coordinates that anyone can check.'
          )}</p>
        </article>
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
          <span class="section-number">${tr('联系我们', 'CONTACT')}</span>
          <h2>${tr('欢迎来信', 'Get in touch')}</h2>
          <p>${tr(
            '对数据有疑问、发现回放里的问题，或者想聊聊合作，都可以写信给我们。',
            'Questions about the data, a problem in a replay, or an idea for working together? We’d like to hear from you.'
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
