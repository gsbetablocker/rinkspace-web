const REPO = 'https://github.com/gsbetablocker/RinkSpace';
const DOC = path => `${REPO}/blob/rebuild/${path}`;
// Featured RinkSpace program linked from the editorial pages.
const FEATURED_PROGRAM = '/program/okada-mei-ankara-2026-sp';
const FEATURED_COVER = 'programs/okada-mei-ankara-2026-sp/b30704a0b485/cover.webp';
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
  const featuredReportHref = link(`${FEATURED_PROGRAM}/report`);

  if (route === '/guide') {
    return `<div class="wrap info-page ed-page">
      <header class="ed-header">
        <div class="page-kicker">${tr('RinkSpace 数据解读指南', 'RINKSPACE / READING THE DATA')}</div>
        <h1>${phrases(tr('如何看懂|节目页里的|滑行与动作数据', 'How to read the 3D skating and element metrics'))}</h1>
        <p class="page-lead">${tr(
          '在三维回放下方和详细运动学报告里，RinkSpace 把一套节目的滑行速度、冰面路线、跳跃抛物线、旋转定心圆和步法用刃整理成了直观的图表。这一页用最通俗的图解说明每个数字量的是什么、为什么有些物理数值会和肉眼直觉不同，以及单机位转播重建的可靠边界在哪里。',
          'Below each 3D replay and in the full kinematics report, RinkSpace turns a program into speed maps, jump arcs, spin centering plots, and edgework timelines. This guide explains in plain visual terms what each number measures, why physical measurements sometimes surprise the naked eye, and where single-camera broadcast tracking draws its boundary.'
        )}</p>
        <div class="km-pills" style="margin-top:20px">
          <a class="km-pill" href="#speed-coverage">01 · ${tr('滑速与冰面覆盖', 'Speed & Coverage')}</a>
          <a class="km-pill" href="#jump-height">02 · ${tr('跳跃重心 vs 冰刀高度', 'Jump Height')}</a>
          <a class="km-pill" href="#air-rotation">03 · ${tr('空中实转周数', 'Air Rotation')}</a>
          <a class="km-pill" href="#edges-spins">04 · ${tr('单双足、用刃与旋转定心', 'Edges & Spins')}</a>
          <a class="km-pill" href="#tiers">05 · ${tr('T1–T4 置信度分级', 'T1–T4 Tiers')}</a>
        </div>
      </header>

      <section class="ed-section" id="speed-coverage">
        <div class="ed-sec-head">
          <span class="section-number">01 / ${tr('滑行速度与空间覆盖', 'SPEED, DISTANCE & ICE COVERAGE')}</span>
          <h2>${tr('身体重心滑速、纯滑行均速与 1.5 米几何覆盖', 'Center-of-mass speed, active gliding, and 1.5 m ice coverage')}</h2>
        </div>
        <div class="tech-stack">
          <article class="stack-card">
            <div class="stack-tags"><span>${tr('身体重心投影', 'CoM Ice Projection')}</span><span>T1</span></div>
            <h3>${tr('为什么测「重心」而不是测手脚？', 'Why track the body’s center of mass?')}</h3>
            <p>${tr(
              '选手滑行时会挥动手臂、转头或抬起浮腿。如果追踪单个关节，摆臂就会被误算成加速。RinkSpace 根据人体模型各部位体积与两只冰鞋位置算出全身重心在冰面上的投影，反映真实的整人推进速度，并与 3D 播放器左上角滑速表完全同源。',
              'Skaters constantly swing their arms, turn their heads, and lift the free leg. Tracking a single joint would mistake an arm swing for acceleration. RinkSpace projects the whole body model’s center of mass onto the ice, matching the 3D player’s speed HUD frame for frame.'
            )}</p>
          </article>
          <article class="stack-card">
            <div class="stack-tags"><span>${tr('纯滑行口径', 'Active Gliding')}</span><span>${tr('巡航 vs 接续步', 'Cruising vs StSq')}</span></div>
            <h3>${tr('为什么要区分「纯滑行」与「接续步」？', 'Why separate spins, poses, and step sequences?')}</h3>
            <p>${tr(
              '一套短节目约有 15%–20% 的时间处于原地旋转或开场、结尾定姿。剔除这些原地时段后的「纯滑行均速」更能体现真实的冰上推进。同样，后半程接续步（StSq）包含密集转体与停顿造型，均速自然低于大开大合的助滑巡航，详细报告因此会把「开阔冰面巡航均速」与「接续步窗口」分开对照。',
              'Roughly 15%–20% of a short program is spent spinning in place or holding opening and ending poses. Excluding those stationary phases reveals true active gliding speed. Likewise, dense turns and upper-body choreography inside a Step Sequence (StSq) naturally run slower than open-ice crossovers, so the full report compares open-ice cruising separately from StSq.'
            )}</p>
          </article>
          <article class="stack-card">
            <div class="stack-tags"><span>60 × 30 m</span><span>r = 1.5 m</span></div>
            <h3>${tr('冰面几何覆盖率是怎么算的？', 'How is geometric ice coverage measured?')}</h3>
            <p>${tr(
              '不同网格大小会让传统「方格打卡覆盖率」随意跳动。我们沿选手的有效滑行轨迹扫掠一条半径 1.5 米（约一步展臂宽度）的连续走廊，直接计算它占标准圆角冰场总面积（约 1,738 m²）的真实几何百分比。在 2D 冰面图上切换「前半程 / 后半程 / 接续步」，还能滤除多圈轨迹的视觉遮挡。',
              'Grid-cell coverage changes arbitrarily whenever you resize the grid. Instead, RinkSpace sweeps a continuous 1.5 m radius ribbon (roughly one skating stride and arm span) along the active path and divides its geometric area by the 1,738 m² rounded-corner rink. Segment pills on the 2D map let you isolate the 1st half, 2nd half, or StSq without overlapping laps.'
            )}</p>
          </article>
        </div>
      </section>

      <section class="ed-section" id="jump-height">
        <div class="ed-sec-head">
          <span class="section-number">02 / ${tr('跳跃高度与连跳弧线', 'JUMP HEIGHT & COMBINATIONS')}</span>
          <h2>${tr('为什么「重心腾空高度」往往比肉眼感觉低十几厘米？', 'Why center-of-mass jump height looks lower than what your eyes see on TV')}</h2>
        </div>
        <p class="ed-note" style="margin-top:0;max-width:820px">${tr(
          '一旦冰刀离冰，人体重心就严格遵循抛体运动定律：滞空 0.56 秒的跳跃，重心最高只能抬升约 38.4 厘米（Δh = ⅛ gT²）。观众在转播里觉得选手「飞得更高」，往往是因为选手在最高点微屈膝踝，把两只冰刀提到了离冰 50–60 厘米以上的高度；反之，采用笔直紧绷空中轴姿（几乎不蜷腿）的选手，其最低冰刀离冰峰值则会与重心抬升高度几乎持平（约 40–45 厘米）。RinkSpace 同时给出这两项数值，把纯粹的弹跳滞空与空中腿部姿态清楚分开。',
          'Once the blade leaves the ice, gravity alone governs the body’s center of mass: a 0.56 s flight time physically lifts the center of mass by ~38.4 cm (Δh = ⅛ gT²). Jumps often look higher on TV when skaters tuck their knees and ankles at the apex, lifting both blades 50–60+ cm above the ice; conversely, skaters with a straight, pencil-tight air position show blade clearance nearly equal to their CoM rise (~40–45 cm). RinkSpace reports both numbers side by side.'
        )}</p>
        <div class="guide-diagram-card">
          <svg viewBox="0 0 680 230" role="img" aria-label="${tr('跳跃重心抬升高度与最低冰刀离冰高度对比示意图', 'Diagram comparing center-of-mass jump rise against lowest blade ice clearance')}">
            <rect x="0" y="0" width="680" height="230" rx="10" fill="#f8fbff"/>
            <!-- Ice surface -->
            <line x1="40" y1="188" x2="640" y2="188" stroke="#9ec0de" stroke-width="2.5"/>
            <text x="44" y="180" fill="#5b728a" font-size="11" font-weight="600">${tr('冰面 z = 0 m', 'Ice z = 0 m')}</text>
            <!-- On-ice glide before/after -->
            <line x1="55" y1="122" x2="150" y2="122" stroke="#94a3b8" stroke-width="2" stroke-dasharray="4 3"/>
            <line x1="510" y1="126" x2="615" y2="126" stroke="#94a3b8" stroke-width="2" stroke-dasharray="4 3"/>
            <!-- CoM takeoff reference baseline -->
            <line x1="150" y1="122" x2="510" y2="124" stroke="#cbd5e1" stroke-width="1.3" stroke-dasharray="3 3"/>
            <!-- CoM ballistic parabola (orange/blue) -->
            <path d="M 150 122 Q 330 22 510 124" fill="none" stroke="#175cff" stroke-width="3.2"/>
            <!-- Lowest blade clearance curve (amber) -->
            <path d="M 150 188 Q 330 68 510 188" fill="none" stroke="#e8950c" stroke-width="2.6" stroke-dasharray="6 4"/>
            <!-- Takeoff & Landing markers -->
            <circle cx="150" cy="188" r="4.5" fill="#175cff"/>
            <circle cx="510" cy="188" r="4.5" fill="#175cff"/>
            <text x="150" y="208" text-anchor="middle" fill="#1e3a5f" font-size="11" font-weight="600">${tr('起跳离冰', 'Liftoff')}</text>
            <text x="510" y="208" text-anchor="middle" fill="#1e3a5f" font-size="11" font-weight="600">${tr('落冰触冰', 'Touchdown')}</text>
            <!-- Vertical callout 1: CoM Rise (~38 cm) -->
            <line x1="295" y1="73" x2="295" y2="123" stroke="#175cff" stroke-width="2"/>
            <polygon points="295,72 291,79 299,79" fill="#175cff"/>
            <polygon points="295,123 291,116 299,116" fill="#175cff"/>
            <rect x="132" y="34" width="198" height="30" rx="6" fill="#ffffff" stroke="#bdd3f7"/>
            <text x="231" y="53" text-anchor="middle" fill="#175cff" font-size="11.5" font-weight="650">${tr('重心抛物线抬升 Δh ≈ 35–44 cm', 'CoM Ballistic Rise Δh ≈ 35–44 cm')}</text>
            <!-- Vertical callout 2: Lowest Blade Clearance (~54 cm) -->
            <line x1="368" y1="128" x2="368" y2="187" stroke="#d97706" stroke-width="2"/>
            <polygon points="368,128 364,135 372,135" fill="#d97706"/>
            <polygon points="368,187 364,180 372,180" fill="#d97706"/>
            <rect x="382" y="138" width="242" height="32" rx="6" fill="#fffaf0" stroke="#f3d19e"/>
            <text x="503" y="158" text-anchor="middle" fill="#b45309" font-size="11.5" font-weight="650">${tr('最低冰刀离冰峰值 ≈ 48–62 cm（含屈膝收腿）', 'Blade Clearance ≈ 48–62 cm (includes leg tuck)')}</text>
          </svg>
        </div>
        <div class="guide-callout">
          <strong>${tr('连跳（如 3F+3T）如何阅读：', 'Reading combination jumps (such as 3F+3T):')}</strong>
          ${tr(
            '节目页和报告将连跳合并在同一张双拱抛物线图中。两座空中抛物线仅在真实腾空帧内绘制（绝不穿入冰面以下），中间平缓段展示第一跳落冰到第二跳起跳之间的冰上衔接滑行时长、滑距以及「进入 → 衔接 → 滑出」三级速度保持率。',
            'Combination jumps appear together in one dual-arch chart. Ballistic arcs are drawn strictly during airborne frames, while the middle bridge shows the exact on-ice transition time, glide distance, and the 3-stage Entry → Transition → Exit speed chain.'
          )}
        </div>
      </section>

      <section class="ed-section" id="air-rotation">
        <div class="ed-sec-head">
          <span class="section-number">03 / ${tr('空中旋转与帧率边界', 'AIRBORNE ROTATION & 50 FPS')}</span>
          <h2>${tr('为什么干净的三周跳，「空中实转」通常是 2.2 到 2.6 圈？', 'Why clean triple jumps physically rotate 2.2 to 2.6 revolutions in the air')}</h2>
        </div>
        <p class="ed-note" style="margin-top:0;max-width:820px">${tr(
          '规则名义上的「三周跳（1080°）」并不是从离冰那一刻才开始从零转起。无论是刃跳还是点冰跳，选手在起跳离冰前都会在冰面上自然完成约 120°–180°（约 0.35–0.5 圈）的起跳预转弧；离冰后通过收紧双臂与浮腿降低转动惯量（I_zz），在空中以每秒 5–6 圈的高速转过约 2.3–2.6 圈后落冰。因此，空中实转 2.4 圈正是高质量足周三周跳的正常物理特征，绝不是「存周」。',
          'A nominal triple jump (1,080° = 3.0 rev) never starts rotating from zero at the instant of liftoff. Every edge and toe jump naturally pivots ~120°–180° (0.35–0.50 rev) on the ice during the takeoff vault, then spins ~2.3–2.6 revolutions in mid-air at 5–6 rev/s as the skater pulls arms and free leg inward to compress rotational inertia (I_zz). Measuring 2.4 airborne revolutions is normal physics for a clean triple—not an under-rotation.'
        )}</p>
        <div class="guide-diagram-card">
          <svg viewBox="0 0 680 155" role="img" aria-label="${tr('三周跳冰上预转、空中实转与50帧采样间隔示意图', 'Timeline diagram of on-ice takeoff pivot, airborne revolutions, and 50 fps frame spacing')}">
            <rect x="0" y="0" width="680" height="155" rx="10" fill="#f8fbff"/>
            <!-- Segmented horizontal bar -->
            <rect x="44" y="42" width="142" height="40" rx="7" fill="#e2ecf7" stroke="#b9cde3"/>
            <rect x="192" y="42" width="356" height="40" rx="7" fill="#dbeafe" stroke="#60a5fa" stroke-width="1.6"/>
            <rect x="554" y="42" width="82" height="40" rx="7" fill="#fef3c7" stroke="#f59e0b"/>
            <text x="115" y="60" text-anchor="middle" fill="#2c4663" font-size="11.5" font-weight="650">${tr('冰上起跳弧', 'On-Ice Pivot')}</text>
            <text x="115" y="75" text-anchor="middle" fill="#526b84" font-size="10.5">~120°–180° (0.35–0.5 rev)</text>
            <text x="370" y="60" text-anchor="middle" fill="#1e40af" font-size="12" font-weight="700">${tr('纯腾空实测旋转（离冰帧 → 触冰帧）', 'Measured Airborne Rotation (Liftoff → Touchdown)')}</text>
            <text x="370" y="75" text-anchor="middle" fill="#1d4ed8" font-size="10.5">~830°–950° (2.30–2.65 rev) · ω_max ≈ 5.2–6.2 rev/s</text>
            <text x="595" y="60" text-anchor="middle" fill="#92400e" font-size="11" font-weight="650">${tr('落冰缓冲弧', 'Landing Arc')}</text>
            <text x="595" y="75" text-anchor="middle" fill="#b45309" font-size="10">${tr('冰刀吃冰滑出', 'Edge check')}</text>
            <!-- 50fps sampling note -->
            <line x1="192" y1="98" x2="548" y2="98" stroke="#64748b" stroke-width="1.2"/>
            <line x1="192" y1="93" x2="192" y2="103" stroke="#64748b" stroke-width="1.5"/>
            <line x1="548" y1="93" x2="548" y2="103" stroke="#64748b" stroke-width="1.5"/>
            <text x="370" y="120" text-anchor="middle" fill="#334e68" font-size="11" font-weight="600">${tr('50 fps 转播帧间隔 = 20 毫秒/帧（高速旋转时每帧之间身体已转过约 38°–44°）', '50 fps broadcast spacing = 20 ms/frame (~38°–44° of rotation between two adjacent frames)')}</text>
            <text x="370" y="139" text-anchor="middle" fill="#627d98" font-size="10.5">${tr('RinkScience Lab 只报告连续物理曲线，绝不替代技术组作 q / < / << 周数或 e / ! 错刃判罚', 'RinkScience Lab reports continuous physical curves only and never makes ISU q / < / << or e / ! calls')}</text>
          </svg>
        </div>
      </section>

      <section class="ed-section" id="edges-spins">
        <div class="ed-sec-head">
          <span class="section-number">04 / ${tr('用刃、支撑与旋转定心', 'FOOT SUPPORT, EDGE LEAN & SPIN CENTERING')}</span>
          <h2>${tr('单双足过渡、两种用刃倾角与旋转前掌定心圆', 'Crossovers, two ways to measure edge lean, and the spin rocker circle')}</h2>
        </div>
        <div class="km-two-col">
          <article class="stack-card">
            <div class="stack-tags"><span>${tr('单足 / 压步过渡 / 双足', '1-Foot / Crossovers / 2-Foot')}</span><span>${tr('用刃深度', 'Edge Lean')}</span></div>
            <h3>${tr('压步过渡与内外刃倾角', 'Crossovers and deep edges')}</h3>
            <p>${tr(
              '花滑压步（Crossovers）在换足瞬间会有两只冰刀同时贴近冰面完成重心交接，报告将其单列为「压步与双刀近冰」，与纯粹的单足滑行和双足并行区分开。用刃深度则提供两套互为印证的视角：一是由滑速和转弯半径决定的「轨迹向心倾角」（arctan(v²κ/g)，T1），二是从三维冰鞋姿态直接读取的「冰刀几何横滚角」（区分左/右、前/后、内/外八刃，T2）。',
              'During crossovers, both blades briefly stay near the ice as weight transfers from one foot to the other; reports group these as Crossovers & Dual Near-Ice alongside pure one-foot and two-foot gliding. Edge depth is shown from two complementary angles: kinematic centripetal lean arctan(v²κ/g) (T1, set by speed and curve radius) and 3D skate roll angle across all eight edges (LFI/LFO/LBI/LBO/RFI/RFO/RBI/RBO, T2).'
            )}</p>
          </article>
          <article class="stack-card">
            <div class="stack-tags"><span>B_rocker</span><span>15 cm / 30 cm</span></div>
            <h3>${tr('旋转定心圆为什么用虚线和彩线区分？', 'Why spin centering plots separate entry from steady holds')}</h3>
            <p>${tr(
              '旋转时冰刀真正的支点不在刀刃正中，而在刀齿后方的「前掌旋转弧甜点区（B_rocker）」。入转借力、跳进落冰和换足变姿时，支点会滑出一段宽弧线（图中以浅灰虚线标出）；进入各保持姿态后，彩色实线围绕该姿态自身的稳态轴心画出定心轨迹（15 cm 内属于极紧凑的轴心控制）。此外，比赛中的四级难度姿态（燕式、面包圈、躬身、贝尔曼、直立劈叉）因肢体大幅外展、转动惯量大，稳态转速通常在 1.3–2.8 圈/秒，明显低于双臂双腿紧抱胸前的表演高速直立转（4–5+ 圈/秒）。',
              'Spins pivot on the curved front rocker sweet spot (B_rocker) just behind the toe pick rather than the middle of the blade. Entries and foot changes sweep wider arcs (dashed gray), while colored solid rings align each verified hold to its own steady axis against the 15 cm and 30 cm circles. Note also that ISU Level-4 difficult variations (Camel, Donut, Layback, Biellmann, I-Spin) extend the limbs far from the spin axis and typically turn at 1.3–2.8 rev/s—naturally slower than a tightly closed two-arm exhibition Scratch Spin (4–5+ rev/s).'
            )}</p>
          </article>
        </div>
      </section>

      <section class="ed-section" id="tiers">
        <div class="ed-sec-head">
          <span class="section-number">05 / ${tr('置信度分级与单目边界', 'CONFIDENCE TIERS & SINGLE-CAMERA LIMITS')}</span>
          <h2>${tr('T1–T4 四级标签代表什么？', 'What the T1–T4 badges mean across every chart')}</h2>
        </div>
        <div class="tech-table-wrap">
          <table class="tech-table">
            <thead>
              <tr>
                <th>${tr('分级标签', 'Tier Badge')}</th>
                <th>${tr('物理依据与代表指标', 'Physical Basis & Representative Metrics')}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><span class="km-tier km-tier-T1">T1 · ${tr('稳健测量', 'Robust')}</span></td>
                <td>${tr(
                  '由多帧连续轨迹结合冰场标准几何或重力抛体定律直接锚定，对局部姿态抖动不敏感。代表指标：纯滑行均速、最高滑速、有效滑行距离、1.5 m 冰面覆盖率、跳跃滞空时间与重心抛物线抬升、跳跃空中跨距（相机横向分量为主时）、旋转总圈数与转速。',
                  'Anchored directly by multi-frame trajectories, rink geometry, or gravity physics. Examples: active gliding speed, top speed, active distance, 1.5 m ice coverage, jump flight time and CoM ballistic rise, jump distance, and spin revolutions/rate.'
                )}</td>
              </tr>
              <tr>
                <td><span class="km-tier km-tier-T2">T2 · ${tr('模型反演', 'Modeled')}</span></td>
                <td>${tr(
                  '由三维人体模型、刚体冰鞋与冰面接触约束联合求解，整体分布与趋势可靠，单帧存在毫米至厘米级平滑余量。代表指标：单双足支撑时长占比、八刃时间分布与三维冰刀倾角、跳跃进出速度保持率、旋转分姿态定心半径与专属 3D 姿态几何角、ISU 步法转体识别。',
                  'Jointly inferred from the 3D body model, rigid skates, and ice-contact constraints. Examples: one/two-foot support ratios, 8-edge distribution and 3D blade roll, jump speed retention, per-hold spin centering radius and 3D posture angles, and ISU turn detection.'
                )}</td>
              </tr>
              <tr>
                <td><span class="km-tier km-tier-T3">T3 · ${tr('实验探索', 'Exploratory')}</span></td>
                <td>${tr(
                  '受 50 fps 离散曝光间隔（±20 ms）或单机位视线景深方向不确定度影响，提供有价值的运动学规律参考，但带明显物理误差带。代表指标：跳跃离冰至触冰空中实转周数、空中转动惯量压缩比、落冰重心与膝角缓冲行程、压步推进占比估计。',
                  'Subject to 50 fps frame spacing (±20 ms) or monocular depth uncertainty along the camera’s line of sight; informative for biomechanical patterns with wider uncertainty bounds. Examples: airborne revolutions, rotational inertia compression, landing cushion travel, and crossover ratio.'
                )}</td>
              </tr>
              <tr>
                <td><span class="km-tier km-tier-T4">T4 · ${tr('边界探针', 'Boundary Probe')}</span></td>
                <td>${tr(
                  '逼近 1080p50 单机位转播的观测极限（如起跳最后 0.15 秒的冰刀横滚角、触冰瞬间的刀身吃冰方位角）。仅在详细报告中作为连续物理探针展示，绝不作二值化的裁判用刃或周数判定。',
                  'At the observability limit of single-camera 1080p50 broadcast video (such as blade roll in the last 0.15 s before takeoff or blade azimuth at touchdown). Shown strictly as continuous physical curves in the detailed report—never converted into binary judging calls.'
                )}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="ed-note">${tr(
          '单机位视角提示：在平行于电视画面的方向（横向）上，像素直接对应冰面位移，定位精度最高；在顺着镜头视线望向远端的景深方向上，主要依靠冰面接触和人体比例约束，因此当某记跳跃或旋转主要沿镜头景深方向展开时，系统会自动记录视线分量或下调置信度等级。',
          'Single-camera note: motion parallel to the broadcast image plane is constrained directly by pixel displacement, whereas motion along the camera’s viewing ray relies on ice-contact and body-scale constraints. Whenever an element aligns mostly with the camera’s depth axis, RinkSpace explicitly flags the depth component or lowers its confidence tier.'
        )}</p>
      </section>

      <div class="page-bottom-link">
        <a class="button primary" href="${replayHref}">${tr('查看节目三维回放与精简看板', 'Explore a 3D Program & Dashboard')} <span>→</span></a>
        <a href="${featuredReportHref}" class="text-link">${tr('阅读示例详细运动学报告', 'Read a Full Kinematics Report')} →</a>
      </div>
    </div>`;
  }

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
