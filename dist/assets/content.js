const REPO = 'https://github.com/gsbetablocker/RinkSpace';
const DOC = path => `${REPO}/blob/rebuild/${path}`;
// Featured RinkSpace program linked from the editorial pages.
const FEATURED_PROGRAM = '/program/okada-mei-ankara-2026-sp';
const FEATURED_COVER = 'programs/okada-mei-ankara-2026-sp/25c5cd00ff7c/cover.webp';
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
  const cover = ctx.coverHref || asset;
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
          '先看路线和整体节奏，再跳到具体片段读技术指标。五套安卡拉短节目来自单路转播，身体、质心与冰刀均由模型估计。场地尺度尚未独立复测，距离和速度随尺度变化。每个等级都只针对当前项目和计算条件。',
          'Start with the route and pace, then inspect individual moments. All five Ankara short programs use a single broadcast feed. Body pose, center of mass and skates are model estimates. Distances and speeds depend on a rink scale that has yet to be independently surveyed. Tiers apply to individual metrics under the stated assumptions.'
        )}</p>
        <div class="km-pills" style="margin-top:20px">
          <a class="km-pill" href="#speed-coverage">01 · ${tr('滑速与冰面覆盖', 'Speed & Coverage')}</a>
          <a class="km-pill" href="#jump-height">02 · ${tr('跳跃重心 vs 冰刀高度', 'Jump Height')}</a>
          <a class="km-pill" href="#air-rotation">03 · ${tr('骨盆净转角', 'Air Rotation')}</a>
          <a class="km-pill" href="#edges-spins">04 · ${tr('单双足、用刃与旋转定心', 'Edges & Spins')}</a>
          <a class="km-pill" href="#tiers">05 · ${tr('T1–T4 证据等级', 'T1–T4 Tiers')}</a>
        </div>
      </header>

      <section class="ed-section" id="speed-coverage">
        <div class="ed-sec-head">
          <span class="section-number">01 / ${tr('滑行速度与空间覆盖', 'SPEED, DISTANCE & ICE COVERAGE')}</span>
          <h2>${tr('从原片时钟到行进距离', 'From source time to distance')}</h2>
        </div>
        <div class="tech-stack">
          <article class="stack-card">
            <div class="stack-tags"><span>${tr('身体重心投影', 'CoM Ice Projection')}</span><span>T1</span></div>
            <h3>${tr('速度表追踪哪一个点？', 'What does the speed display track?')}</h3>
            <p>${tr(
              '按身体各段和冰鞋的质量假设计算质心，取其在冰面上的投影。先平滑位置（高斯 σ 0.08 秒），按原片整数时间戳求水平速度，再平滑速率（σ 0.14 秒）。轴线、图表和回放沿用原片时钟。',
              'A mass model for the body segments and skates gives a projected center of mass (CoM). We smooth position with a Gaussian of σ 0.08 s, differentiate on source presentation timestamps, then smooth speed with σ 0.14 s. Charts and replay use the original clock.'
            )}</p>
          </article>
          <article class="stack-card">
            <div class="stack-tags"><span>${tr('行进段', 'Moving intervals')}</span><span>${tr('巡航 vs 接续步', 'Cruising vs StSq')}</span></div>
            <h3>${tr('均速与峰值选了哪些时段？', 'Which samples count?')}</h3>
            <p>${tr(
              '行进段排除登记旋转和判为原地的时段，包含跳跃腾空。均速和距离保留整段估计。平滑速度全程显示。浅黄色背景标记下肢推断、姿态或身份存疑、疑似异常时间步前后各 0.32 秒等片段。峰值只在其余行进段中选取。图像位移突增未必代表漏帧，计算不额外加时。',
              'Moving time excludes registered spins and detected stationary intervals. It includes jump flights. Mean and distance cover the full moving interval. Smoothed speed is shown throughout. Pale yellow marks inferred legs, uncertain poses or identity, and 0.32 s on either side of suspect steps. Peak selection excludes those samples. Unusual displacement alone cannot establish missing frames, so no time is added.'
            )}</p>
          </article>
          <article class="stack-card">
            <div class="stack-tags"><span>60 × 30 m</span><span>r = 1.5 m</span></div>
            <h3>${tr('冰面几何覆盖率是怎么算的？', 'How is geometric ice coverage measured?')}</h3>
            <p>${tr(
              '沿全片平滑质心路线约每 0.15 米取点。在圆角冰场内铺 0.25 米网格，统计格心距任一轨迹样点不超过 1.5 米的比例。半径和格距都会影响这个近似值。',
              'Sample the full smoothed CoM path about every 0.15 m. On a 0.25 m grid inside the rounded rink, count cell centers within 1.5 m of any sample. Both radius and grid spacing affect the estimate.'
            )}</p>
          </article>
        </div>
      </section>

      <section class="ed-section" id="jump-height">
        <div class="ed-sec-head">
          <span class="section-number">02 / ${tr('跳跃高度与连跳弧线', 'JUMP HEIGHT & COMBINATIONS')}</span>
          <h2>${tr('重心抬升与刀刃离冰高度', 'CoM rise and blade clearance')}</h2>
        </div>
        <p class="ed-note" style="margin-top:0;max-width:820px">${tr(
          '在登记起落窗口附近，按两只冰鞋钢刃和刀齿最低点跨过 10 毫米的时刻插值。屈膝收腿可以提高冰刀，却未必提高质心。只有忽略空气阻力且起落质心等高时，理想弹道抬升才是 gT²/8。弹道残差衡量模型内部吻合程度。',
          'Near the registered jump boundaries, we interpolate crossings of 10 mm by the lowest steel or pick vertex across both skates. Tucking can raise the blades without raising the CoM. The ideal rise gT²/8 assumes equal takeoff and landing CoM heights and negligible drag. Ballistic residuals measure agreement within the model.'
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
            <text x="150" y="208" text-anchor="middle" fill="#1e3a5f" font-size="11" font-weight="600">${tr('上穿阈值', 'Up-crossing')}</text>
            <text x="510" y="208" text-anchor="middle" fill="#1e3a5f" font-size="11" font-weight="600">${tr('下穿阈值', 'Down-crossing')}</text>
            <!-- Vertical callout 1: CoM Rise (~38 cm) -->
            <line x1="295" y1="73" x2="295" y2="123" stroke="#175cff" stroke-width="2"/>
            <polygon points="295,72 291,79 299,79" fill="#175cff"/>
            <polygon points="295,123 291,116 299,116" fill="#175cff"/>
            <rect x="132" y="34" width="198" height="30" rx="6" fill="#ffffff" stroke="#bdd3f7"/>
            <text x="231" y="53" text-anchor="middle" fill="#175cff" font-size="11.5" font-weight="650">${tr('质心抬升（示意）', 'CoM rise (illustrative)')}</text>
            <!-- Vertical callout 2: Lowest Blade Clearance (~54 cm) -->
            <line x1="368" y1="128" x2="368" y2="187" stroke="#d97706" stroke-width="2"/>
            <polygon points="368,128 364,135 372,135" fill="#d97706"/>
            <polygon points="368,187 364,180 372,180" fill="#d97706"/>
            <rect x="382" y="138" width="242" height="32" rx="6" fill="#fffaf0" stroke="#f3d19e"/>
            <text x="503" y="158" text-anchor="middle" fill="#b45309" font-size="11.5" font-weight="650">${tr('最低刀刃距冰（示意）', 'Blade clearance (illustrative)')}</text>
          </svg>
        </div>
        <div class="guide-callout">
          <strong>${tr('连跳（如 3F+3T）如何阅读：', 'Reading combination jumps (such as 3F+3T):')}</strong>
          ${tr(
            '两段腾空分别计算，中间保留冰上衔接。进速取起跳前 0.45 至 0.12 秒，连跳衔接较短时缩短窗口。出速取落冰后 0.05 至 0.32 秒内连续单足滑出段。合格样本不足时，标为“均速·存疑”的读数包含对应时间窗内的全部估计，可能包含换脚或蹬冰，不计算保持率。下载报告中的 5、10、15、20 毫米结果可用来检查时刻和时长对阈值的敏感性。',
            'Each flight is computed separately, with the transition retained. Entry averages 0.45 to 0.12 s before takeoff, shortened for a close combination. Exit uses continuous one-foot flow 0.05 to 0.32 s after landing. With too few usable samples, “window avg · review” includes the full window, possibly a step or push. Retention is then omitted. The report data include 5, 10, 15 and 20 mm scenarios for timing sensitivity.'
          )}
        </div>
      </section>

      <section class="ed-section" id="air-rotation">
        <div class="ed-sec-head">
          <span class="section-number">03 / ${tr('空中旋转与帧率边界', 'AIRBORNE ROTATION & 50 FPS')}</span>
          <h2>${tr('骨盆在腾空窗口内转了多少？', 'How far did the pelvis turn?')}</h2>
        </div>
        <p class="ed-note" style="margin-top:0;max-width:820px">${tr(
          '用过阈起止时刻之间的骨盆净转角除以 360°，同时列出肩轴结果和边界各挪一帧的变化范围。每秒 5 圈时，20 毫秒就对应 36°。身体各段和刀向会错开，不能用动作名义圈数减去这个数来判断周数或预转。',
          'Net pelvis yaw between the two crossings, divided by 360°, gives the estimate. Compare the shoulder axis and the range from shifting the boundaries by one frame. At five revolutions per second, 20 ms spans 36°. Pelvis, shoulders and blades can turn differently. Subtracting this estimate from nominal revolutions cannot establish pre-rotation or under-rotation.'
        )}</p>
        <div class="guide-diagram-card">
          <svg viewBox="0 0 680 155" role="img" aria-label="${tr('过阈和旋转测量窗口示意','Rotation window between crossings')}">
            <rect x="0" y="0" width="680" height="155" rx="10" fill="#f8fbff"/>
            <!-- Segmented horizontal bar -->
            <rect x="44" y="42" width="142" height="40" rx="7" fill="#e2ecf7" stroke="#b9cde3"/>
            <rect x="192" y="42" width="356" height="40" rx="7" fill="#dbeafe" stroke="#60a5fa" stroke-width="1.6"/>
            <rect x="554" y="42" width="82" height="40" rx="7" fill="#fef3c7" stroke="#f59e0b"/>
            <text x="115" y="60" text-anchor="middle" fill="#2c4663" font-size="11.5" font-weight="650">${tr('起跳前', 'Approach')}</text>
            <text x="115" y="75" text-anchor="middle" fill="#526b84" font-size="10.5">${tr('低于阈值', 'Below threshold')}</text>
            <text x="370" y="60" text-anchor="middle" fill="#1e40af" font-size="12" font-weight="700">${tr('骨盆净转角', 'Net pelvis yaw')}</text>
            <text x="370" y="75" text-anchor="middle" fill="#1d4ed8" font-size="10.5">${tr('上穿至下穿', 'Between crossings')}</text>
            <text x="595" y="60" text-anchor="middle" fill="#92400e" font-size="11" font-weight="650">${tr('滑出', 'Exit')}</text>
            <text x="595" y="75" text-anchor="middle" fill="#b45309" font-size="10">${tr('低于阈值', 'Below threshold')}</text>
            <!-- 50fps sampling note -->
            <line x1="192" y1="98" x2="548" y2="98" stroke="#64748b" stroke-width="1.2"/>
            <line x1="192" y1="93" x2="192" y2="103" stroke="#64748b" stroke-width="1.5"/>
            <line x1="548" y1="93" x2="548" y2="103" stroke="#64748b" stroke-width="1.5"/>
            <text x="370" y="120" text-anchor="middle" fill="#334e68" font-size="11" font-weight="600">${tr('50 帧/秒 · 相邻曝光相隔 20 毫秒', '50 fps · 20 ms between exposures')}</text>
            <text x="370" y="139" text-anchor="middle" fill="#627d98" font-size="10.5">${tr('帧间插值依赖模型，刀向和身体转角需分开看', 'Interpolated pose, blade yaw and body rotation differ')}</text>
          </svg>
        </div>
      </section>

      <section class="ed-section" id="edges-spins">
        <div class="ed-sec-head">
          <span class="section-number">04 / ${tr('用刃、支撑与旋转定心', 'FOOT SUPPORT, EDGE LEAN & SPIN CENTERING')}</span>
          <h2>${tr('单足、倾角和旋转定心的判读条件', 'Reading support, lean and spin centering')}</h2>
        </div>
        <div class="km-two-col">
          <article class="stack-card">
            <div class="stack-tags"><span>${tr('单足 / 过渡 / 双足', '1-Foot / Transition / 2-Foot')}</span><span>${tr('用刃深度', 'Edge Lean')}</span></div>
            <h3>${tr('怎样区分支撑与近冰？', 'When is support ambiguous?')}</h3>
            <p>${tr(
              '仅在可判读的非腾空滑行段估算支撑。单足要求支撑刀近冰且浮脚明确离冰。两刀近冰可能处于交接，不能直接认定双足承重。情景范围反映存疑帧的不同归类。转体和压步只列几何候选，步法串只在登记段内筛查。',
              'Support estimates use eligible skating time outside flight. One blade must be near the ice and the other clearly lifted for clear one-foot support. Two blades nearby may indicate a transfer. Scenarios vary how ambiguous frames are assigned. Turns and crossovers are geometric candidates. Clusters are screened inside registered step sequences.'
            )}</p>
          </article>
          <article class="stack-card">
            <h3>${tr('倾角和刃别量的是什么？','Lean, roll and edge side')}</h3>
            <p>${tr('等效倾角由轨迹速度和曲率推算，鞋刀横滚来自三维姿态。四刃是结合身体侧倾和刀向的候选分类。侧向与视线夹角过小时保留未判定，不靠弯道方向补符号。','Equivalent lean uses speed and curvature. Skate roll comes from the 3D pose. Edge candidates use body lean and blade direction. Lean into camera depth remains unresolved without substituting curve direction.')}</p>
          </article>
          <article class="stack-card">
            <div class="stack-tags"><span>B_rocker</span><span>65% + 35%</span></div>
            <h3>${tr('为什么定心要分姿态看？', 'Why split centering by pose?')}</h3>
            <p>${tr(
              '圈数按登记窗口内的骨盆净转角计算。定心取刀身前部参考点（前站 65% 加中站 35%），分姿态选择稳态核心并分别定中心。总览加权平均各段半径中位数，段间中心移动可能被掩盖。请同时看分段漂移和视线方向散布。',
              'Revolutions use net pelvis yaw over the registered window. A rocker proxy combines 65% front and 35% middle blade stations. Each steady hold gets its own center. The summary weights the median radii of those holds, which can conceal shifts between centers. Check drift and depth spread as well.'
            )}</p>
          </article>
        </div>
      </section>

      <section class="ed-section" id="tiers">
        <div class="ed-sec-head">
          <span class="section-number">05 / ${tr('证据等级与单目边界', 'EVIDENCE TIERS & SINGLE-CAMERA LIMITS')}</span>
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
                <td><span class="km-tier km-tier-T1">T1 · ${tr('条件稳健', 'Conditional')}</span></td>
                <td>${tr(
                  '给定冰场尺度、分段与滤波设置后相对稳定。例如行进距离、均速、可判读段平滑峰值与几何覆盖。',
                  'Relatively stable under the chosen scale, segmentation and smoothing. Examples include moving distance, mean speed, eligible smoothed peak and geometric coverage.'
                )}</td>
              </tr>
              <tr>
                <td><span class="km-tier km-tier-T2">T2 · ${tr('模型反演', 'Modeled')}</span></td>
                <td>${tr(
                  '依赖姿态、人体质量分布、相机与接触模型。例如质心抬升、姿态高度和部分旋转统计。',
                  'Depends on posture, segment masses, camera or contact assumptions, as with CoM rise, vertical levels and some spin statistics.'
                )}</td>
              </tr>
              <tr>
                <td><span class="km-tier km-tier-T3">T3 · ${tr('实验探索', 'Exploratory')}</span></td>
                <td>${tr(
                  '易受视线、时间窗、遮挡和局部修正影响。例如骨盆空中圈数、支撑分类、刃别、推进与转体候选。疑段会单独降级。',
                  'Sensitive to viewing angle, timing, occlusion and local correction. Examples include airborne pelvis turns, support, edge side, propulsion and turn candidates. Flagged segments can be downgraded.'
                )}</td>
              </tr>
              <tr>
                <td><span class="km-tier km-tier-T4">T4 · ${tr('边界探针', 'Boundary Probe')}</span></td>
                <td>${tr(
                  '起跳前刀身横滚与落冰附近刀向只作复查探针。以实际采样相对过阈的时间标注，最大相邻角差描述变化量。',
                  'Approach roll and landing blade yaw are review probes. Times are relative to threshold crossings. The largest adjacent angular change describes variation in these samples.'
                )}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="ed-note">${tr(
          'T1–T4 表示证据来源与敏感性。所有原片观测都参与还原，原片复核与导出回读只能检查同源拟合和数据一致性。尚无独立三维真值标定绝对误差或统计覆盖率。较大的姿态修正、双靴出画和未判定的左右身份需结合原画查看。',
          'T1–T4 describe evidence and sensitivity. All source observations contribute to the fit. Source review and readback check fit and serialization. Independent 3D reference data would be needed to calibrate absolute errors or statistical coverage. Review large pose corrections, off-screen boots and unresolved left/right identity against the video.'
        )}</p>
        <p class="ed-note">${tr(
          '本次核查覆盖五套节目的 42,164 帧，557 帧标记下肢推断，1,287 帧标记姿态存疑，两类可重叠。AI 逐段核对了前版 873 帧、14 次标记跳跃的起落及衔接，并检查新增标记，共 1,594 帧。新标记保留了原有范围，并涵盖较大修正及相邻曝光。0.1 毫秒是模型几何检查的采样间隔，原片相邻曝光相隔 20 毫秒。',
          'Across 42,164 exposures in the five programs, 557 carry an inferred lower-body flag and 1,287 a pose-review flag. The flags can overlap. AI review covered 1,594 source frames including the previous 873, the 14 flagged jumps and transitions, and new flags around larger corrections. The geometry check sampled the models every 0.1 ms. Source exposures are 20 milliseconds apart.'
        )}</p>
        <p class="ed-note">${tr(
          '将 20 次计分跳跃的 40 段起落画面打乱顺序，由 AI 在同一原片上估读接触区间。7 段看不清。模型的 10 毫米过阈时刻有 22 次落在可见区间内，11 次偏出至多一帧。选段和修正均参考过同一批画面。金晨曦 3Lz 的右刀调整后，10 毫米情景的腾空时长约为 0.487 秒，改用 5 至 20 毫米时约为 0.460 至 0.527 秒。',
          'An AI review estimated contact windows in shuffled source images for 40 takeoffs and landings across 20 scored jumps. Seven were unclear. The model’s 10 mm crossing fell inside 22 visible windows and up to one frame outside 11. The same footage informed clip selection and corrections. After refitting Chen Xi Jin’s right skate for the 3Lz, estimated flight time is 0.487 s at 10 mm. It ranges from roughly 0.460 to 0.527 s for thresholds from 5 to 20 mm.'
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
          '这五套节目使用单路转播。镜头会切换、摇移、变焦。我们从同一份原片估计场地、分镜头相机、人体与冰鞋轨迹，再由浏览器渲染。自由观察视角展示的是一套可能的三维解。',
          'These five programs use a single broadcast feed with cuts, pans and zooms. We estimate the rink, per-shot cameras, pose and skates from the same source. Free viewpoints display one plausible 3D solution.'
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
              '按原片的时间戳，分镜头估计相机朝向和变焦，并在回投时考虑传感器逐行读出的时间差。',
              'We estimate camera orientation and zoom per shot using the original timestamps. Reprojection accounts for the time it takes the sensor to read successive rows.'
            )}</p>
          </article>
          <article class="tech-card">
            <span class="tech-step">03</span>
            <h3>${tr('选手', 'The skater')}</h3>
            <p>${tr(
              '保留全片原始观测拟合，按原片时间对局部姿态施加骨段连续、踝鞋刚性绑定和鞋刀净空约束。出画段依赖推断，遮挡下的左右身份和深度仍有歧义。',
              'We retain the full observation fit and constrain local pose continuity, rigid ankle mounts and skate clearance on the original clock. Off-screen legs are inferred. Occlusion can leave side and depth ambiguous.'
            )}</p>
          </article>
          <article class="tech-card">
            <span class="tech-step">04</span>
            <h3>${tr('浏览器', 'Your browser')}</h3>
            <p>${tr(
              '网页使用简化人体与重建鞋面，按原片曝光播放。逐帧读回关节和刀身参考点，另以 0.1 毫秒网格检查原生模型与网页插值的双鞋、部分骨轴和冰面。采样间隙、软组织和三维绝对位置仍有限制。',
              'The player uses a simplified body and reconstructed boots at source exposures. We read back joints and blade references, then sample the native and interpolated web models every 0.1 ms for skate, selected limb-axis and ice conflicts. Sub-sample contacts, soft tissue and absolute 3D positions remain uncertain.'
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
              '相机优化使用 C++ Levenberg–Marquardt 求解器、CUDA 和 NVIDIA cuDSS。局部姿态修正还使用 CPU 上的约束优化，处理骨段与鞋刀相交等问题。',
              'Camera fitting uses a C++ Levenberg–Marquardt solver, CUDA and NVIDIA cuDSS. Local pose corrections also use constrained optimization on the CPU to resolve intersections involving limbs and skates.'
            )}</p>
          </article>
          <article class="stack-card">
            <div class="stack-tags"><span>Python 3.11</span><span>Native PTS</span><span>Reprojection QA</span></div>
            <h3>${tr('原片回投复核', 'Source reprojection checks')}</h3>
            <p>${tr(
              '按原片整数时间戳将模型投回画面，比较肩、腕、膝、踝与自动读点的位置，并抽查遮挡和快速运动片段。读点可能错侧，像素差也无法直接换算成三维位置误差。',
              'We reproject the model at the original integer timestamps, compare shoulders, wrists, knees and ankles with automated detections, and inspect selected occlusions and fast motion. Detections can swap sides. Pixel differences alone cannot determine 3D position errors.'
            )}</p>
          </article>
          <article class="stack-card">
            <div class="stack-tags"><span>Three.js</span><span>WebGL2</span><span>glTF 2.0</span></div>
            <h3>${tr('纯静态网站', 'A fully static site')}</h3>
            <p>${tr(
              '浏览器从静态文件加载三维回放和分析数据。本次发布核对了文件哈希，并逐帧比较回放和分析文件的关节与刀身参考点。',
              'The browser loads static replay and analysis files. For this release we checked file hashes and compared joint and blade reference points in the two files at every exposure.'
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
                  '按身体分段和冰鞋的质量假设估算质心，显示其冰面投影和平滑后的水平速度。切镜处用连续运动模型衔接。',
                  'The path and smoothed horizontal speed use an estimated center of mass based on assumed body segment and skate masses. A continuous motion model bridges camera cuts.'
                )}</td>
              </tr>
              <tr>
                <td><strong>${tr('选手与冰鞋', 'Skater & skates')}</strong></td>
                <td>${tr(
                  '每一帧的关节旋转驱动人体模型。新版五套回放将冰鞋固定在对应踝关节，鞋面与原生模型存在差异。',
                  'Per-frame joint rotations drive the body. The five updated replays attach each skate to its ankle. Boot geometry differs from the native model.'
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
          <img src="${cover(FEATURED_COVER)}" alt="${tr('RinkSpace 节目滑行路线插图', 'Illustrated skating route from a RinkSpace program')}" loading="lazy" decoding="async">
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
