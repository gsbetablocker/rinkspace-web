/**
 * Shared Light-Glacial Bilingual Kinematics Templates & Interactive Canvas Charts
 * Used by:
 *   1. scripts/build_site.mjs (Node SSG prerender for /program/<id>/ and /program/<id>/report/)
 *   2. dist/assets/app.js (Programme page compact dashboard + 50fps 3D player sync + in-place EN/ZH switch)
 *   3. dist/assets/report-page.js (Standalone zero-3D detailed kinematics report page)
 */
import {
  elementKindLabel,
  esc,
  fmtTime,
  formatAthleteLabel,
  formatEventSegment,
  makeTr,
  routeHref,
} from './site-ui.js?v=20261217y';

const fmtCount = n => Number(n || 0).toLocaleString('en-US');
const fmtNum = (v, d = 1) => (v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v).toFixed(d) : '—');

/** High-contrast 5-stop perceptual speed colormap optimized for light glacial-white ice (#f8fcff). */
const SPEED_STOPS = [
  [0, [148, 168, 190]],   // slate-ice
  [9, [31, 154, 196]],    // cerulean teal
  [15.5, [28, 95, 212]],  // royal cobalt
  [20.5, [234, 88, 12]],  // vivid flame-orange
  [26, [185, 28, 28]],    // deep crimson
];

export function glacialSpeedColor(kmh, alpha = 1) {
  const v = Math.max(0, Math.min(27, Number(kmh) || 0));
  let c0 = SPEED_STOPS[0];
  let c1 = SPEED_STOPS[SPEED_STOPS.length - 1];
  for (let i = 0; i < SPEED_STOPS.length - 1; i++) {
    if (v >= SPEED_STOPS[i][0] && v <= SPEED_STOPS[i + 1][0]) {
      c0 = SPEED_STOPS[i];
      c1 = SPEED_STOPS[i + 1];
      break;
    }
  }
  const span = Math.max(1e-6, c1[0] - c0[0]);
  const u = Math.max(0, Math.min(1, (v - c0[0]) / span));
  const r = Math.round(c0[1][0] + (c1[1][0] - c0[1][0]) * u);
  const g = Math.round(c0[1][1] + (c1[1][1] - c0[1][1]) * u);
  const b = Math.round(c0[1][2] + (c1[1][2] - c0[1][2]) * u);
  return alpha >= 0.999 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha})`;
}

const HOLD_COLORS = ['#175cff', '#8f6cf5', '#0d9488', '#e8950c', '#db2777'];
const SUPPORT_3_COLORS = ['#e8950c', '#0284c7', '#e11d48', '#7c8ea6'];

const TIER_LABELS = {
  T1: { zh: '条件稳健', en: 'Conditional' },
  T2: { zh: '模型反演', en: 'Modeled' },
  T3: { zh: '实验探索', en: 'Exploratory' },
  T4: { zh: '边界探针', en: 'Boundary Probe' },
};

const TIER_SUMMARIES = {
  T1: {
    zh: '给定尺度、分段和滤波条件下较稳定，绝对误差未标定。',
    en: 'Relatively stable at the stated scale, segmentation and smoothing. Absolute errors are uncalibrated.',
  },
  T2: {
    zh: '依赖三维人体、鞋刀模型或接触假设。',
    en: 'Depends on model geometry, posture or contact assumptions.',
  },
  T3: {
    zh: '对视角、阈值或局部姿态敏感，适合定位复查。',
    en: 'Sensitive to viewpoint, thresholds or local pose. Use for review.',
  },
  T4: {
    zh: '展示方向变化等边界探针，无法据此判罚。',
    en: 'Directional probes at the resolution limit. Insufficient for judging.',
  },
};

const TURN_KIND_LABELS = {
  twizzle: { zh: '捻转步 Twizzle', en: 'Twizzle' },
  rocker: { zh: '摇滚步 Rocker', en: 'Rocker' },
  counter: { zh: '反括弧步 Counter', en: 'Counter' },
  bracket: { zh: '括弧步 Bracket', en: 'Bracket' },
  loop: { zh: '结环步 Loop', en: 'Loop' },
  three_turn: { zh: '三字步 3-Turn', en: 'Three-Turn' },
  choctaw: { zh: '乔克塔步 Choctaw', en: 'Choctaw' },
  mohawk: { zh: '莫霍克步 Mohawk', en: 'Mohawk' },
  step_turn_flat: { zh: '浅刃换足转步', en: 'Flat Step-Turn' },
  multi_turn_or_slow_twizzle: { zh: '连续单足旋转步', en: 'Multi-Turn' },
  multi_turn_or_pivot: { zh: '低速轴转 / 出转步', en: 'Low-Speed Pivot' },
  unclassified_turn: { zh: '其他急转过渡', en: 'Other Turn' },
};

const STAT_ROLE_LABELS = {
  opening_hold_or_dance: { zh: '开场定姿与原地起势', en: 'Opening pose' },
  mid_in_place_dance: { zh: '中段原地编排造型', en: 'In-place choreo hold' },
  post_spin_exit_hold: { zh: '旋转结束定姿', en: 'Post-spin hold' },
  closing_hold: { zh: '结尾定格', en: 'Ending pose' },
};

export function renderTierBadge(tier, lang, root = './', linkToGuide = true) {
  if (!TIER_LABELS[tier]) return '';
  const t = tier;
  const label = `${t} · ${TIER_LABELS[t][lang === 'zh' ? 'zh' : 'en']}`;
  if (!linkToGuide) {
    return `<span class="km-tier km-tier-${t}">${esc(label)}</span>`;
  }
  const href = `${routeHref('/guide', lang, root)}#tiers`;
  return `<a class="km-tier km-tier-${t}" href="${esc(href)}" title="${esc(TIER_SUMMARIES[t][lang === 'zh' ? 'zh' : 'en'])}">${esc(label)}</a>`;
}

export function footName(foot, lang) {
  const tr = makeTr(lang);
  const f = String(foot || '').toLowerCase();
  if (f === 'l' || f === 'left') return tr('左足', 'Left');
  if (f === 'r' || f === 'right') return tr('右足', 'Right');
  return String(foot || '—');
}

/**
 * Extract a lean (~40 KB) compact dashboard payload for embedding in /program/<id>/ bootstrap.
 */
export function extractCompactReport(rep, glbStats = null) {
  if (!rep || !rep.overview) return null;
  const jumpsById = new Map((rep.jumps || []).map(j => [j.id, j]));
  const jumpElements = (rep.jump_elements || []).map(je => {
    const parts = (je.part_ids || [])
      .map(pid => jumpsById.get(pid))
      .filter(Boolean)
      .map(j => ({
        id: j.id,
        code: j.neutral_code || j.name,
        title_zh: j.title_zh || j.name,
        title_en: j.title_en || j.name,
        takeoff_foot: j.takeoff_foot,
        landing_foot: j.landing_foot,
        takeoff_frame: j.takeoff_frame,
        landing_frame: j.landing_frame,
        t_prog_takeoff_s: j.t_prog_takeoff_s,
        t_prog_landing_s: j.t_prog_landing_s,
        takeoff_xy_m: j.takeoff_xy_m,
        landing_xy_m: j.landing_xy_m,
        ballistic_rms_mm: j.ballistic_rms_mm,
        flight_time_s: j.metrics?.flight_time?.value ?? null,
        com_rise_cm: j.metrics?.com_height_rise?.value ?? null,
        theoretical_gT2_cm: j.metrics?.com_height_rise?.theoretical_gT2_cm ?? null,
        blade_peak_cm: j.metrics?.com_height_rise?.lowest_blade_peak_cm ?? null,
        distance_m: j.metrics?.horizontal_distance?.value ?? null,
        distance_tier: j.metrics?.horizontal_distance?.tier,
        review: Boolean(j.quality_flags?.length),
        takeoff_angle_deg: j.metrics?.takeoff_angle_deg?.value ?? null,
        peak_rps: j.metrics?.peak_rotational_speed?.value ?? null,
        mean_rps: j.metrics?.peak_rotational_speed?.mean_rps ?? null,
        entry_kmh: j.metrics?.entry_exit_speed?.entry_kmh ?? null,
        approach_window_kmh: j.metrics?.entry_exit_speed?.approach_window_kmh ?? null,
        landing_window_kmh: j.metrics?.entry_exit_speed?.landing_window_kmh ?? null,
        exit_kmh: j.metrics?.entry_exit_speed?.exit_kmh ?? null,
        retention_pct: j.metrics?.entry_exit_speed?.value ?? null,
      }));
    return {
      id: je.id,
      code: je.code,
      title_zh: je.title_zh,
      title_en: je.title_en,
      is_combo: Boolean(je.is_combo),
      seek_frame: je.seek_frame,
      takeoff_frame: je.takeoff_frame,
      landing_frame: je.landing_frame,
      t_prog_start_s: je.t_prog_start_s,
      t_prog_end_s: je.t_prog_end_s,
      takeoff_xy_m: je.takeoff_xy_m,
      landing_xy_m: je.landing_xy_m,
      total_air_time_s: je.total_air_time_s,
      total_air_distance_m: je.total_air_distance_m,
      total_arc_distance_m: je.total_arc_distance_m,
      end_to_end_span_m: je.end_to_end_span_m,
      transition_duration_s: je.transition_duration_s,
      transition_glide_distance_m: je.transition_glide_distance_m,
      speed_chain_kmh: je.speed_chain_kmh,
      combo_profile: {
        s_arc_m: je.combo_profile?.s_arc_m || [],
        com_z_m: je.combo_profile?.com_z_m || [],
        ballistic_air_z_m: je.combo_profile?.ballistic_air_z_m || [],
        blade_min_z_m: je.combo_profile?.blade_min_z_m || [],
        arches: je.combo_profile?.arches || [],
      },
      parts,
    };
  });

  const spins = (rep.spins || []).map(s => ({
    id: s.id,
    code: s.code || s.name,
    title_zh: s.title_zh || s.name,
    title_en: s.title_en || s.name,
    frame_range: s.frame_range || [0, 0],
    t_prog_range: s.t_prog_range,
    duration_s: s.duration_s,
    center_xy_m: s.center_xy_m || [0, 0],
    total_revs: s.metrics?.total_revolutions?.value ?? null,
    holds_revs: s.metrics?.total_revolutions?.holds_sum_revolutions ?? null,
    mean_rps: s.metrics?.mean_rps?.value ?? null,
    peak_rps: s.metrics?.mean_rps?.peak_rps ?? null,
    centering_cm: s.metrics?.steady_centering_p50?.value ?? null,
    centering_tier: s.metrics?.steady_centering_p50?.tier,
    holds: (s.holds || []).map(h => ({
      label_zh: h.label_zh || h.name,
      label_en: h.label_en || h.name,
      support_foot: h.support_foot,
      revolutions: h.revolutions,
      mean_rps: h.mean_rps,
    })),
  }));

  const tl = rep.timeline || {};
  return {
    version_sha12: String(rep.provenance?.parameter_sha256 || '').slice(0, 12),
    duration_s: rep.provenance?.duration_s || 0,
    frames: rep.provenance?.frames || 0,
    fps: rep.provenance?.native_fps || 50,
    tiers: Object.fromEntries(Object.entries(rep.overview).map(([k,v]) => [k,v?.tier])),
    rink_geometry_m: rep.provenance?.rink_geometry_m || { length: 60, width: 30, corner_radius: 8.5 },
    judges_side_y_sign: rep.spatial_and_3d_expression?.facing_judges_pct?.judges_side_y_sign ?? -1,
    segmentation: {
      total_duration_s: rep.segmentation?.total_duration_s || 0,
      active_skating_duration_s: rep.segmentation?.active_skating_duration_s || 0,
      spin_duration_s: rep.segmentation?.spin_duration_s || 0,
      stationary_duration_s: rep.segmentation?.stationary_duration_s || 0,
      spin_intervals: rep.segmentation?.spin_intervals || [],
      stationary_intervals: rep.segmentation?.stationary_intervals || [],
    },
    overview: {
      active_avg_kmh: rep.overview.active_average_speed?.value ?? null,
      all_mean_kmh: rep.overview.active_average_speed?.all_programme_mean_kmh ?? null,
      hud_peak_kmh: rep.overview.peak_speed?.value ?? null,
      hud_peak_frame: rep.overview.peak_speed?.frame ?? null,
      smooth_peak_kmh: rep.overview.peak_speed?.value ?? 0,
      smooth_peak_frame: rep.overview.peak_speed?.frame ?? 0,
      active_dist_m: rep.overview.active_distance?.value ?? null,
      total_dist_m: rep.overview.active_distance?.total_distance_m ?? null,
      coverage_r15_pct: rep.overview.ice_coverage_geometric?.value ?? null,
      high_speed_ratio_pct: rep.overview.high_speed_ratio?.value ?? null,
    },
    stsq_window: rep.pacing_and_distribution?.open_ice_pacing?.dense_footwork_window || null,
    jump_elements: jumpElements,
    spins,
    timeline: {
      count: tl.count || 0,
      frame_idx: tl.frame_idx || [],
      t_prog_s: tl.t_prog_s || [],
      com_x_m: tl.com_x_m || [],
      com_y_m: tl.com_y_m || [],
      speed_kmh: tl.speed_kmh || [],
      speed_valid: tl.speed_valid || [],
      speed_review: tl.speed_review || [],
      phase: tl.phase || [],
    },
  };
}

/**
 * Strip bulky method_card prose from deep report JSON for lightweight client hydration on /report/.
 */
export function extractReportClientPayload(rep, glbStats = null) {
  const stripCards = obj => {
    if (Array.isArray(obj)) return obj.map(stripCards);
    if (obj && typeof obj === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(obj)) {
        if (k === 'method_card') continue;
        out[k] = stripCards(v);
      }
      return out;
    }
    return obj;
  };
  const clean = stripCards(rep);
  clean._compact = extractCompactReport(rep, glbStats);
  return clean;
}

/** Render inside of a single jump element tab (shared by Compact Dashboard prerender & client tab switch). */
export function renderCompactJumpTabHtml(je, lang, root = './') {
  const tr = makeTr(lang);
  if (!je) return '';
  const title = lang === 'zh' ? je.title_zh : je.title_en;
  const sc = je.speed_chain_kmh || {};
  const seekTime = fmtTime(je.t_prog_start_s);

  let statsTop = '';
  let partsBottom = '';
  if (je.is_combo) {
    const chainStr = `${jumpFlowReading(sc, 'entry', tr)} → ${fmtNum(sc.transition_kmh, 1)} → ${jumpFlowReading(sc, 'exit', tr)} km/h`;
    statsTop = `<div class="km-combo-chain">
      <div class="km-mini-tile">
        <span>${tr('两跳合计空中跨越', 'Combined airborne span')}</span>
        <strong>${fmtNum(je.total_air_distance_m, 2)} m</strong>
        <small>${tr(`首跳起跳至次跳落冰总跨距 ${fmtNum(je.end_to_end_span_m, 2)} m`, `End-to-end span ${fmtNum(je.end_to_end_span_m, 2)} m`)}</small>
      </div>
      <div class="km-mini-tile">
        <span>${tr('冰上连接时长 / 滑距', 'On-ice transition')}</span>
        <strong>${fmtNum(je.transition_duration_s, 2)} s</strong>
        <small>${tr(`连跳中间滑行 ${fmtNum(je.transition_glide_distance_m, 2)} m · 总滞空 ${fmtNum(je.total_air_time_s, 2)} s`, `${fmtNum(je.transition_glide_distance_m, 2)} m glide · ${fmtNum(je.total_air_time_s, 2)} s total air`)}</small>
      </div>
      <div class="km-mini-tile">
        <span>${tr('进速 → 连接 → 滑出速度链', 'Entry → Transition → Exit speed')}</span>
        <strong>${esc(chainStr)}</strong>
        <small>${sc.retention_pct ? tr(`连跳整体速度保持率 ${fmtNum(sc.retention_pct, 0)}%`, `Overall speed retention ${fmtNum(sc.retention_pct, 0)}%`) : ''}</small>
      </div>
    </div>`;

    partsBottom = `<div class="km-jump-parts-grid">
      ${je.parts
        .map(
          (p, idx) => `<div class="km-part-box">
            <div class="km-part-head">
              <span>${tr(`第 ${idx + 1} 跳`, `Jump ${idx + 1}`)} · ${esc(p.code)}</span>
              <small>${p.review ? tr('局部需复查','Review flagged') : tr('分项等级见详报','See tiers in full report')}</small>
            </div>
            <dl class="km-part-dl">
              <div><dt>${tr('重心腾空高度', 'CoM height rise')}</dt><dd>${fmtNum(p.com_rise_cm, 1)} cm</dd></div>
              <div><dt>${tr('单跳水平远度', 'Horizontal span')}</dt><dd>${fmtNum(p.distance_m, 2)} m</dd></div>
              <div><dt>${tr('腾空滞空时长', 'Flight time')}</dt><dd>${fmtNum(p.flight_time_s, 3)} s</dd></div>
              <div><dt>${tr('峰值空中转速', 'Peak air spin')}</dt><dd>${fmtNum(p.peak_rps, 2)} rev/s</dd></div>
            </dl>
          </div>`
        )
        .join('')}
    </div>`;
  } else {
    const p = je.parts?.[0] || {};
    statsTop = `<div class="km-jump-solo-grid">
      ${p.review ? `<small style="grid-column:1/-1" class="km-kpi-note">${tr('此跳有局部复查标记','Local review flag')}</small>` : ''}
      <div class="km-mini-tile">
        <span>${tr('重心腾空高度', 'CoM height rise')}</span>
        <strong>${fmtNum(p.com_rise_cm, 1)} cm</strong>
        <small>${tr(`最低冰刀离冰峰值 ${fmtNum(p.blade_peak_cm, 0)} cm`, `Blade clearance peak ${fmtNum(p.blade_peak_cm, 0)} cm`)}</small>
      </div>
      <div class="km-mini-tile">
        <span>${tr('水平跨越远度', 'Horizontal span')}</span>
        <strong>${fmtNum(p.distance_m, 2)} m</strong>
        <small>${p.takeoff_angle_deg ? tr(`起跳仰角 ${fmtNum(p.takeoff_angle_deg, 1)}°`, `Takeoff angle ${fmtNum(p.takeoff_angle_deg, 1)}°`) : ''}</small>
      </div>
      <div class="km-mini-tile">
        <span>${tr('腾空滞空时长', 'Flight time')}</span>
        <strong>${fmtNum(p.flight_time_s, 3)} s</strong>
        <small>${tr(`峰值转速 ${fmtNum(p.peak_rps, 2)} rev/s`, `Peak spin ${fmtNum(p.peak_rps, 2)} rev/s`)}</small>
      </div>
      <div class="km-mini-tile">
        <span>${tr('起跳进速 → 落冰出速', 'Entry → Exit speed')}</span>
        <strong>${jumpFlowReading(p, 'entry', tr)} → ${jumpFlowReading(p, 'exit', tr)}</strong>
        <small>${p.retention_pct ? tr(`km/h · 保持率 ${fmtNum(p.retention_pct, 0)}%`, `km/h · ${fmtNum(p.retention_pct, 0)}% retained`) : 'km/h'}</small>
      </div>
    </div>`;
  }

  return `<div class="km-jump-header">
      <div>
        <div class="km-jump-name">${esc(title)}</div>
        <div class="km-card-sub">${
          je.is_combo
            ? tr('蓝线：模型质心轨迹 · 绿虚线：两段过阈窗口重力抛物线 · 橙线：最低冰刀距冰高度', 'Blue: 3D CoM trajectory · Green dashed: airborne gravity arches · Amber: lowest blade clearance')
            : tr('蓝线：模型质心轨迹 · 绿虚线：过阈窗口重力抛物线 · 橙线：最低冰刀距冰高度', 'Blue: 3D CoM trajectory · Green dashed: airborne gravity parabola · Amber: lowest blade clearance')
        }</div>
      </div>
      <button type="button" class="km-seek-pill" data-moment-frame="${je.seek_frame}" title="${esc(tr('在上方三维播放器中观看此跳', 'Watch this jump in the 3D player above'))}">▸ ${tr('在 3D 中回看', 'Watch in 3D')} · ${seekTime}</button>
    </div>
    ${statsTop}
    <div class="km-canvas-box">
      <canvas data-km-jump-canvas width="640" height="205" aria-label="${esc(title)}"></canvas>
    </div>
    ${partsBottom}`;
}

/**
 * Prerender the Programme Page Compact Dashboard below the 3D stage.
 */
export function renderProgramDashboard(row, lang, root = './', { version = null, overview = null, compactReport = null } = {}) {
  const tr = makeTr(lang);
  const isCurrent = (version || row.version) === row.version;
  const kinds = overview?.kinds || {};
  const kindParts = ['jump', 'spin', 'seq', 'other']
    .filter(k => kinds[k])
    .map(k => `<span class="is-${k}"><i aria-hidden="true"></i>${esc(elementKindLabel(k, lang))} ${kinds[k]}</span>`)
    .join('');
  const elementTotal = Object.values(kinds).reduce((a, b) => a + b, 0);
  const videoHost = /youtu\.?be/.test(row.source_url || '') ? 'YouTube' : '';
  const reportHref = routeHref(`/program/${row.id}/report`, lang, root);
  const guideHref = routeHref('/guide', lang, root);

  const facts = [
    [tr('组别', 'Category'), esc(row.category?.[lang] || '')],
    [tr('赛事', 'Event'), esc(formatEventSegment(row, lang))],
    [tr('时长', 'Duration'), fmtTime(row.duration_seconds)],
    elementTotal ? [tr('技术动作', 'Elements'), `${elementTotal}<span class="po-kinds">${kindParts}</span>`] : null,
    row.source_url
      ? [
          tr('比赛视频', 'Video'),
          `<a href="${esc(row.source_url)}" target="_blank" rel="noreferrer">${esc(
            videoHost ? tr(`在 ${videoHost} 观看`, `Watch on ${videoHost}`) : tr('观看比赛视频', 'Watch broadcast')
          )} ↗</a>${
            Number(row.source_start) > 0
              ? ` <span class="po-muted">(${esc(tr(`${fmtTime(row.source_start)} 起`, `starts ${fmtTime(row.source_start)}`))})</span>`
              : ''
          }`,
        ]
      : null,
  ].filter(Boolean);

  // Fallback for older archived ?v=<hash> versions without a 1216 kinematics report
  if (!isCurrent || !compactReport) {
    return `<section class="km-dashboard" data-program-overview aria-label="${esc(tr('节目概览', 'Program overview'))}">
      <div class="km-meta-bar">
        <dl class="km-facts-inline">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>
        <div class="km-meta-actions">
          <a class="km-btn km-btn-ghost" href="${esc(guideHref)}">${tr('数据解读指南', 'Reading the Data')}</a>
        </div>
      </div>
    </section>`;
  }

  const cr = compactReport;
  const ov = cr.overview;
  const seg = cr.segmentation;
  const totS = Math.max(1e-3, seg.total_duration_s);
  const pGlide = ((seg.active_skating_duration_s / totS) * 100).toFixed(1);
  const pSpin = ((seg.spin_duration_s / totS) * 100).toFixed(1);
  const pPose = ((seg.stationary_duration_s / totS) * 100).toFixed(1);
  const fps = cr.fps || 50;

  const segButtons = [
    ['all', tr('全程路线', 'Full Program')],
    ['h1', tr('前半程', '1st Half')],
    ['h2', tr('后半程', '2nd Half')],
    ...(cr.stsq_window ? [['stsq', tr('接续步 StSq', 'Step Seq (StSq)')]] : []),
  ];

  const firstJump = cr.jump_elements[0] || null;

  return `<section class="km-dashboard" data-program-overview data-km-compact aria-label="${esc(tr('节目滑行与技术动作精简看板', 'Program skating & technical elements dashboard'))}">
    <div class="km-meta-bar">
      <dl class="km-facts-inline">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>
      <div class="km-meta-actions">
        <a class="km-btn km-btn-ghost" href="${esc(guideHref)}">${tr('如何解读这些数据？', 'Reading the Data')}</a>
        <a class="km-btn km-btn-primary" href="${esc(reportHref)}">${tr('查看详细运动学报告', 'Full Kinematics Report')} →</a>
      </div>
    </div>

    <p class="km-card-sub">${tr('单机位三维估计，米制尺度待外部校核。行进段含腾空。速度全程显示。浅黄色标记出画推断、姿态存疑和异常步附近的估计。','Single-camera estimates with unverified scale. Moving time includes flights. Speed is continuous. Pale yellow marks estimates involving inferred legs, uncertain poses or suspect steps.')}</p>
    <div class="km-kpi-grid">
      <div class="km-kpi">
        <div class="km-kpi-top">
          <span class="km-kpi-label">${tr('行进段均速', 'Moving average speed')}</span>
          ${renderTierBadge(compactReport.tiers?.active_average_speed, lang, root)}
        </div>
        <div class="km-kpi-val"><span class="km-kpi-approx">≈</span><strong>${fmtNum(ov.active_avg_kmh, 1)}</strong><span class="km-kpi-unit">km/h</span></div>
        <div class="km-kpi-note">${tr(`已剔除旋转与定姿（含全片为 ${fmtNum(ov.all_mean_kmh, 1)} km/h）`, `Excludes spins & holds (${fmtNum(ov.all_mean_kmh, 1)} km/h overall)`)}</div>
      </div>

      <div class="km-kpi">
        <div class="km-kpi-top">
          <span class="km-kpi-label">${tr('有效段平滑峰值', 'Filtered active peak')}</span>${renderTierBadge(compactReport.tiers?.peak_speed, lang, root)}
          <button type="button" class="km-seek-pill" data-moment-frame="${ov.hud_peak_frame}" title="${esc(tr('跳到最高速度这一刻', 'Jump to peak speed moment'))}">▸ ${fmtTime(ov.hud_peak_frame / fps)}</button>
        </div>
        <div class="km-kpi-val"><span class="km-kpi-approx">≈</span><strong>${fmtNum(ov.hud_peak_kmh, 1)}</strong><span class="km-kpi-unit">km/h</span></div>
        <div class="km-kpi-note">${tr('排除下肢推断、姿态复查和异常步前后各 0.32 秒','Excludes inferred legs, pose review and ±0.32 s around suspect steps.')}</div>
      </div>

      <div class="km-kpi">
        <div class="km-kpi-top">
          <span class="km-kpi-label">${tr('行进段距离', 'Active distance')}</span>
          ${renderTierBadge(compactReport.tiers?.active_distance, lang, root)}
        </div>
        <div class="km-kpi-val"><span class="km-kpi-approx">≈</span><strong>${fmtCount(Math.round(ov.active_dist_m))}</strong><span class="km-kpi-unit">${tr('米', 'm')}</span></div>
        <div class="km-kpi-note">${tr(`高速滑行 (≥18 km/h) 占 ${fmtNum(ov.high_speed_ratio_pct, 1)}%`, `${fmtNum(ov.high_speed_ratio_pct, 1)}% skated at ≥18 km/h`)}</div>
      </div>

      <div class="km-kpi">
        <div class="km-kpi-top">
          <span class="km-kpi-label">${tr('冰面几何覆盖', 'Ice coverage')}</span>
          ${renderTierBadge(compactReport.tiers?.ice_coverage_geometric, lang, root)}
        </div>
        <div class="km-kpi-val"><strong>${fmtNum(ov.coverage_r15_pct, 1)}</strong><span class="km-kpi-unit">%</span></div>
        <div class="km-kpi-note">${tr('重心轨迹 1.5 m 扫掠面积占标准冰场比例', '1.5 m sweep around CoM path across 60×30 m rink')}</div>
      </div>

      <div class="km-kpi">
        <div class="km-kpi-top">
          <span class="km-kpi-label">${tr('节目时间构成', 'Time breakdown')}</span>
          <span class="km-kpi-note">${fmtTime(seg.total_duration_s)}</span>
        </div>
        <div class="km-mini-stack" role="img" aria-label="${esc(tr(`滑行 ${pGlide}%, 旋转 ${pSpin}%, 定姿 ${pPose}%`, `Gliding ${pGlide}%, Spins ${pSpin}%, Holds ${pPose}%`))}">
          <span style="width:${pGlide}%;background:#1c7ed6"></span>
          <span style="width:${pSpin}%;background:#8f6cf5"></span>
          <span style="width:${pPose}%;background:#94a3b8"></span>
        </div>
        <div class="km-legend-inline">
          <span><i class="km-dot" style="background:#1c7ed6"></i>${tr('滑行', 'Glide')} ${Math.round(seg.active_skating_duration_s)}s</span>
          <span><i class="km-dot" style="background:#8f6cf5"></i>${tr('旋转', 'Spin')} ${Math.round(seg.spin_duration_s)}s</span>
          <span><i class="km-dot" style="background:#94a3b8"></i>${tr('定格', 'Pose')} ${Math.round(seg.stationary_duration_s)}s</span>
        </div>
      </div>
    </div>

    <div class="km-rink-stage">
      <div class="km-card">
        <div class="km-card-head">
          <div>
            <h2 class="km-card-title">${tr('二维冰面滑行速度与动作落位图', '2D Ice Speed Map & Element Layout')}</h2>
            <div class="km-card-sub">${tr('点击冰面轨迹或切换分段可滤除路线重叠，同步定位上方 3D 画面', 'Filter segments to declutter overlapping laps, or click any path point to seek 3D')}</div>
          </div>
          <div class="km-pills" role="group" aria-label="${esc(tr('路线分段筛选', 'Route segment filter'))}">
            ${segButtons
              .map(
                ([val, label], idx) =>
                  `<button type="button" class="km-pill${idx === 0 ? ' is-active' : ''}" data-km-seg="${val}" aria-pressed="${idx === 0}">${esc(label)}</button>`
              )
              .join('')}
          </div>
        </div>
        <div class="km-canvas-box">
          <canvas data-km-rink width="720" height="378" aria-label="${esc(tr('二维俯视冰面轨迹速度图', 'Top-down 2D skating speed map'))}"></canvas>
        </div>
        <div class="km-colorbar-row">
          <div class="km-colorbar">
            <span>${tr('慢', 'Slow')} 0</span>
            <span class="km-colorbar-grad" aria-hidden="true"></span>
            <span>26+ km/h ${tr('快', 'Fast')}</span>
          </div>
          <div class="km-legend-inline">
            <span><i class="km-dot" style="background:#e8950c;border-radius:50%"></i>${tr('技术跳跃跨越矢量', 'Jump span')}</span>
            <span><i class="km-dot" style="background:#8f6cf5;border-radius:50%"></i>${tr('旋转中心', 'Spin center')}</span>
          </div>
        </div>
      </div>

      <div class="km-card">
        <div class="km-card-head">
          <div>
            <h2 class="km-card-title">${tr('全片滑速起伏与动作时间轴', 'Full-Program Speed & Element Timeline')}</h2>
            <div class="km-card-sub">${tr('点击或拖动可跳转 · 浅黄色背景标记存疑时段，速度全程显示', 'Click or drag to seek · Pale yellow marks estimates to review')}</div>
          </div>
          <div class="km-legend-inline">
            <span><i class="km-dot" style="background:#0d9488"></i>${tr(`行进段均速 ${fmtNum(ov.active_avg_kmh, 1)} km/h`, `Active mean ${fmtNum(ov.active_avg_kmh, 1)} km/h`)}</span>
          </div>
        </div>
        <div class="km-canvas-box">
          <canvas data-km-timeline width="660" height="330" aria-label="${esc(tr('全片滑行速度时间轴', 'Full-program speed timeline'))}"></canvas>
        </div>
        <div class="km-readout-bar" data-km-readout>
          <div class="km-readout-items">
            <span><b>${tr('时间', 'Time')}</b> <span data-km-ro-time>0:00.00</span></span>
            <span><b>${tr('平滑滑速', 'Speed')}</b> <span data-km-ro-spd>—</span></span>
            <span><b>${tr('状态', 'Phase')}</b> <span data-km-ro-phase>${tr('播放或移动光标查看', 'Play or hover to inspect')}</span></span>
          </div>
        </div>
      </div>
    </div>

    <div class="km-elements-grid">
      <div class="km-card">
        <div class="km-card-head">
          <div>
            <h2 class="km-card-title">${tr('技术跳跃动作剖析', 'Technical Jumps')}</h2>
            <div class="km-card-sub">${tr('仅展示计分技术跳跃，连跳合并展示完整双抛物线与速度链', 'Scored technical jumps only, with combinations unified into one dual-arch profile')}</div>
          </div>
          <div class="km-pills" role="tablist" aria-label="${esc(tr('选择技术跳跃', 'Select technical jump'))}">
            ${cr.jump_elements
              .map(
                (je, idx) =>
                  `<button type="button" role="tab" class="km-pill${idx === 0 ? ' is-active' : ''}" data-km-jump-tab="${idx}" aria-selected="${idx === 0}">${esc(je.code)}</button>`
              )
              .join('')}
          </div>
        </div>
        <div data-km-jump-panel>${renderCompactJumpTabHtml(firstJump, lang, root)}</div>
      </div>

      <div class="km-card">
        <div class="km-card-head">
          <div>
            <h2 class="km-card-title">${tr('旋转动作概览', 'Scored Spins')}</h2>
            <div class="km-card-sub">${tr('登记窗口骨盆净转圈数、平均/峰值转速与前掌旋转弧分段加权定心半径', 'Net pelvis turns, spin speed, and per-hold rocker radius')}</div>
          </div>
        </div>
        <div class="km-spin-list">
          ${cr.spins
            .map(sp => {
              const spTitle = lang === 'zh' ? sp.title_zh : sp.title_en;
              const holdTags = sp.holds
                .map(h => `<span class="km-hold-chip">${esc(lang === 'zh' ? h.label_zh : h.label_en)}</span>`)
                .join('<span aria-hidden="true">→</span>');
              return `<div class="km-spin-item">
                <div class="km-spin-top">
                  <span class="km-spin-title"><i aria-hidden="true"></i>${esc(spTitle)}</span>
                  <button type="button" class="km-seek-pill" data-moment-frame="${sp.frame_range[0]}" title="${esc(tr('在 3D 播放器中观看此旋转', 'Watch this spin in 3D'))}">▸ ${fmtTime(sp.t_prog_range[0])}</button>
                </div>
                <div class="km-spin-holds-tags">${holdTags}</div>
                <div class="km-spin-metrics">
                  <div><span>${tr('骨盆净圈数', 'Net pelvis revs')}</span><strong>${fmtNum(sp.total_revs, 1)} ${tr('圈', 'rev')}</strong></div>
                  <div><span>${tr('均速 / 峰值转速', 'Mean / Peak')}</span><strong>${fmtNum(sp.mean_rps, 2)} / ${fmtNum(sp.peak_rps, 2)} <small>rps</small></strong></div>
                  <div><span>${tr('分段加权定心半径', 'Weighted centering')}</span><strong>${sp.centering_cm !== null ? `${fmtNum(sp.centering_cm, 1)} cm` : '—'}</strong></div>
                </div>
              </div>`;
            })
            .join('')}
        </div>
      </div>
    </div>

    <div class="km-cta-banner">
      <div class="km-cta-copy">
        <strong>${tr('探索完整单节目三维运动学报告', 'Explore the Full Single-Program 3D Kinematics Report')}</strong>
        <p>${tr(
          '查看分段速度、等效倾角、空中惯量、分姿态定心与步法候选明细。',
          'Inspect pace, equivalent lean, inertia, per-hold centering and turn candidates.'
        )}</p>
      </div>
      <div class="km-meta-actions">
        <a class="km-btn km-btn-ghost" href="${esc(guideHref)}">${tr('数据解读指南', 'Reading the Data')}</a>
        <a class="km-btn km-btn-primary" href="${esc(reportHref)}">${tr('查看详细运动学报告', 'View Full Kinematics Report')} →</a>
      </div>
    </div>
  </section>`;
}

/* -------------------------------------------------------------------------- */
/* HiDPI Canvas Setup & Shared Chart Engines                                  */
/* -------------------------------------------------------------------------- */

function setupHiDpiCanvas(canvas, logicalW, logicalH) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = canvas.clientWidth || logicalW;
  const scale = cssW > 40 ? cssW / logicalW : 1;
  const w = Math.round(logicalW * scale);
  const h = Math.round(logicalH * scale);
  const targetW = Math.round(w * dpr);
  const targetH = Math.round(h * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
  return { ctx, W: logicalW, H: logicalH };
}

function roundedRinkPath(ctx, ox, oy, rx, ry, rr) {
  ctx.beginPath();
  ctx.moveTo(ox - rx + rr, oy - ry);
  ctx.lineTo(ox + rx - rr, oy - ry);
  ctx.quadraticCurveTo(ox + rx, oy - ry, ox + rx, oy - ry + rr);
  ctx.lineTo(ox + rx, oy + ry - rr);
  ctx.quadraticCurveTo(ox + rx, oy + ry, ox + rx - rr, oy + ry);
  ctx.lineTo(ox - rx + rr, oy + ry);
  ctx.quadraticCurveTo(ox - rx, oy + ry, ox - rx, oy + ry - rr);
  ctx.lineTo(ox - rx, oy - ry + rr);
  ctx.quadraticCurveTo(ox - rx, oy - ry, ox - rx + rr, oy - ry);
  ctx.closePath();
}

function drawArrowSegment(ctx, x0, y0, x1, y1, color, width = 2.5) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 3) return;
  // White halo underneath
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.94)';
  ctx.lineWidth = width + 2.6;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();

  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();

  // Takeoff dot
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x0, y0, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Arrowhead at landing
  const ang = Math.atan2(dy, dx);
  const ah = Math.min(7.5, Math.max(5.2, len * 0.28));
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - ah * Math.cos(ang - 0.45), y1 - ah * Math.sin(ang - 0.45));
  ctx.lineTo(x1 - ah * Math.cos(ang + 0.45), y1 - ah * Math.sin(ang + 0.45));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPillTag(ctx, text, x, y, { fg = '#101d33', bg = 'rgba(255,255,255,0.92)', border = '#cbd8e6', bold = true } = {}) {
  ctx.save();
  ctx.font = `${bold ? '650' : '550'} 10.5px Inter, -apple-system, "PingFang SC", sans-serif`;
  const m = ctx.measureText(text);
  const pw = m.width + 10;
  const ph = 17;
  const rx = x - pw / 2;
  const ry = y - ph / 2;
  ctx.fillStyle = bg;
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(rx, ry, pw, ph, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
  ctx.restore();
  return { x: rx, y: ry, w: pw, h: ph };
}

/**
 * Draw the Light-Glacial 2D Rink Canvas (used by both Compact Dashboard & Detailed Report).
 */
export function drawGlacialRinkCanvas(canvas, data, state) {
  if (!canvas || !data?.timeline?.count) return null;
  const { ctx, W, H } = setupHiDpiCanvas(canvas, 720, 378);
  const tr = makeTr(state.lang || 'en');
  ctx.clearRect(0, 0, W, H);

  const padX = 24;
  const padY = 26;
  const rg = data.rink_geometry_m || { length: 60, width: 30, corner_radius: 8.5 };
  const L = rg.length || 60;
  const B = rg.width || 30;
  const cr = rg.corner_radius || 8.5;
  const sc = Math.min((W - 2 * padX) / L, (H - 2 * padY) / B);
  const ox = W / 2;
  const oy = H / 2;
  const X = xm => ox + xm * sc;
  const Y = ym => oy - ym * sc;
  const rx = (L / 2) * sc;
  const ry = (B / 2) * sc;
  const rr = cr * sc;

  // Outer ice rink fill
  ctx.save();
  roundedRinkPath(ctx, ox, oy, rx, ry, rr);
  const iceGrad = ctx.createLinearGradient(0, oy - ry, 0, oy + ry);
  iceGrad.addColorStop(0, '#f4f9fe');
  iceGrad.addColorStop(0.5, '#fbfdff');
  iceGrad.addColorStop(1, '#f2f8fd');
  ctx.fillStyle = iceGrad;
  ctx.fill();
  ctx.clip();

  // Optional Dwell Heatmap (5x5m cells) in Detailed Report
  if (state.layer === 'dwell' && data.dwellGrid) {
    const g = data.dwellGrid;
    const flat = g.flat();
    const maxV = Math.max(1e-3, ...flat);
    for (let r = 0; r < g.length; r++) {
      for (let c = 0; c < g[r].length; c++) {
        const val = g[r][c];
        if (val <= 0) continue;
        const a = Math.min(0.72, Math.sqrt(val / maxV) * 0.72);
        ctx.fillStyle = `rgba(23, 92, 255, ${a.toFixed(3)})`;
        const x0 = -L / 2 + c * 5;
        const y0 = -B / 2 + r * 5;
        ctx.fillRect(X(x0), Y(y0 + 5), 5 * sc, 5 * sc);
      }
    }
  }

  // Subtle IIHF reference markings (center line, blue lines, center circle)
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(220, 68, 68, 0.22)';
  ctx.beginPath();
  ctx.moveTo(X(0), Y(-B / 2));
  ctx.lineTo(X(0), Y(B / 2));
  ctx.stroke();

  ctx.strokeStyle = 'rgba(37, 114, 198, 0.20)';
  ctx.beginPath();
  ctx.moveTo(X(-7.5), Y(-B / 2));
  ctx.lineTo(X(-7.5), Y(B / 2));
  ctx.moveTo(X(7.5), Y(-B / 2));
  ctx.lineTo(X(7.5), Y(B / 2));
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(X(0), Y(0), 4.5 * sc, 0, Math.PI * 2);
  ctx.stroke();

  const tl = data.timeline;
  const dur = Math.max(1e-3, data.duration_s || tl.t_prog_s[tl.count - 1] || 1);
  const stsq = data.stsq_window;

  // Determine segment filter window
  let segT0 = 0;
  let segT1 = dur + 1;
  if (state.segment === 'h1') {
    segT1 = dur * 0.5;
  } else if (state.segment === 'h2') {
    segT0 = dur * 0.5;
  } else if (state.segment === 'stsq' && stsq) {
    segT0 = stsq.t_prog_range[0];
    segT1 = stsq.t_prog_range[1];
  } else if (state.spotlightRange) {
    segT0 = state.spotlightRange[0];
    segT1 = state.spotlightRange[1];
  }
  const hasFilter = state.segment !== 'all' || Boolean(state.spotlightRange);

  // Build spin-collapsed display coordinates so spins don't scribble chaotic loops on the 2D map
  const dispX = new Float64Array(tl.count);
  const dispY = new Float64Array(tl.count);
  for (let i = 0; i < tl.count; i++) {
    dispX[i] = tl.com_x_m[i];
    dispY[i] = tl.com_y_m[i];
  }
  for (const sp of data.spins || []) {
    const [ta, tb] = sp.t_prog_range;
    const [cx, cy] = sp.center_xy_m || [0, 0];
    for (let i = 0; i < tl.count; i++) {
      if (tl.t_prog_s[i] >= ta && tl.t_prog_s[i] <= tb) {
        dispX[i] = cx;
        dispY[i] = cy;
      }
    }
  }

  const segColorAt = i => {
    const layer = state.layer || 'speed';
    if (layer === 'support') {
      const st = tl.support_display_state ? tl.support_display_state[i] : 3;
      return SUPPORT_3_COLORS[st] || '#94a3b8';
    }
    if (layer === 'edge') {
      if (tl.edge_valid?.[i] === false) return '#94a3b8';
      const deg = tl.signed_lean_deg ? tl.signed_lean_deg[i] : 0;
      if (Math.abs(deg) < 8) return 'rgba(130, 148, 168, 0.65)';
      const a = 0.45 + 0.55 * Math.min(1, Math.abs(deg) / 28);
      return deg > 0 ? `rgba(2, 132, 199, ${a.toFixed(2)})` : `rgba(219, 39, 119, ${a.toFixed(2)})`;
    }
    if (layer === 'dwell') {
      return 'rgba(16, 29, 51, 0.34)';
    }
    return glacialSpeedColor(tl.speed_kmh[i]);
  };

  // Pass 1: Ghost background path when segment filter is active
  if (hasFilter) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(148, 168, 190, 0.22)';
    ctx.beginPath();
    for (let i = 0; i < tl.count; i++) {
      const px = X(dispX[i]);
      const py = Y(dispY[i]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // Pass 2: White separation halo under active trajectory segments
  if (state.layer !== 'dwell') {
    ctx.lineCap = 'round';
    ctx.lineWidth = 4.6;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    let pen = false;
    for (let i = 0; i < tl.count; i++) {
      const ti = tl.t_prog_s[i];
      const active = ti >= segT0 && ti <= segT1 && tl.phase[i] !== 1;
      if (!active) {
        pen = false;
        continue;
      }
      const px = X(dispX[i]);
      const py = Y(dispY[i]);
      if (!pen) {
        ctx.moveTo(px, py);
        pen = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.stroke();
  }

  // Pass 3: Colored active trajectory segments
  ctx.lineCap = 'round';
  ctx.lineWidth = state.layer === 'dwell' ? 1.7 : 2.75;
  for (let i = 1; i < tl.count; i++) {
    const ti = tl.t_prog_s[i];
    if (ti < segT0 || ti > segT1) continue;
    if (tl.phase[i] === 1 && tl.phase[i - 1] === 1) continue;
    ctx.strokeStyle = segColorAt(i);
    ctx.beginPath();
    ctx.moveTo(X(dispX[i - 1]), Y(dispY[i - 1]));
    ctx.lineTo(X(dispX[i]), Y(dispY[i]));
    ctx.stroke();
  }

  // Draw Collapsed Spin Center Rings
  const placedBoxes = [];
  const placeLabel = (text, px, py, style) => {
    const offsets = [
      [0, -16],
      [0, 17],
      [26, -10],
      [-26, -10],
      [28, 12],
      [-28, 12],
    ];
    for (const [dx, dy] of offsets) {
      const lx = Math.max(ox - rx + 26, Math.min(ox + rx - 26, px + dx));
      const ly = Math.max(oy - ry + 14, Math.min(oy + ry - 14, py + dy));
      ctx.font = '650 10.5px Inter, -apple-system, sans-serif';
      const w = ctx.measureText(text).width + 10;
      const h = 17;
      const box = { x: lx - w / 2, y: ly - h / 2, w, h };
      const clash = placedBoxes.some(
        b => box.x < b.x + b.w + 3 && b.x < box.x + box.w + 3 && box.y < b.y + b.h + 2 && b.y < box.y + box.h + 2
      );
      if (!clash) {
        placedBoxes.push(drawPillTag(ctx, text, lx, ly, style));
        return;
      }
    }
    placedBoxes.push(drawPillTag(ctx, text, px, Math.max(oy - ry + 14, py - 16), style));
  };

  for (const sp of data.spins || []) {
    const midT = 0.5 * (sp.t_prog_range[0] + sp.t_prog_range[1]);
    if (hasFilter && (midT < segT0 - 1 || midT > segT1 + 1)) continue;
    const [cx, cy] = sp.center_xy_m || [0, 0];
    const px = X(cx);
    const py = Y(cy);
    ctx.save();
    ctx.fillStyle = 'rgba(143, 108, 245, 0.16)';
    ctx.beginPath();
    ctx.arc(px, py, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#8f6cf5';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(px, py, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8f6cf5';
    ctx.beginPath();
    ctx.arc(px, py, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    placeLabel(sp.code, px, py, { fg: '#5b35c5', bg: 'rgba(248,245,255,0.95)', border: '#cbbaf9' });
  }

  // Draw Technical Jump Span Vectors (●──▶)
  for (let ji = 0; ji < (data.jump_elements || []).length; ji++) {
    const je = data.jump_elements[ji];
    if (hasFilter && (je.t_prog_end_s < segT0 - 0.5 || je.t_prog_start_s > segT1 + 0.5)) continue;
    const isSel = state.selectedJumpIdx === ji;
    const col = isSel ? '#c2410c' : '#e8950c';
    const parts = je.parts?.length ? je.parts : [je];
    for (const p of parts) {
      if (!p.takeoff_xy_m || !p.landing_xy_m) continue;
      drawArrowSegment(
        ctx,
        X(p.takeoff_xy_m[0]),
        Y(p.takeoff_xy_m[1]),
        X(p.landing_xy_m[0]),
        Y(p.landing_xy_m[1]),
        col,
        isSel ? 3.2 : 2.5
      );
    }
    const anchor = parts[0]?.takeoff_xy_m || je.takeoff_xy_m;
    if (anchor) {
      placeLabel(je.code, X(anchor[0]), Y(anchor[1]), {
        fg: isSel ? '#9a3412' : '#925406',
        bg: isSel ? '#ffedd5' : 'rgba(255,251,235,0.95)',
        border: isSel ? '#f97316' : '#f4c97a',
      });
    }
  }

  // Live Playhead / Hover Skater Beacon
  const curIdx = state.cursorIdx ?? -1;
  if (curIdx >= 0 && curIdx < tl.count) {
    const px = X(tl.com_x_m[curIdx]);
    const py = Y(tl.com_y_m[curIdx]);
    ctx.save();
    ctx.fillStyle = 'rgba(23, 92, 255, 0.22)';
    ctx.beginPath();
    ctx.arc(px, py, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#175cff';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(px, py, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();

  // Crisp Rink Board Outline
  ctx.save();
  roundedRinkPath(ctx, ox, oy, rx, ry, rr);
  ctx.strokeStyle = '#96b1c9';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Explicit Judges Long-Side Marker
  const jSign = data.judges_side_y_sign === 1 ? 1 : -1;
  const jy = jSign < 0 ? oy + ry + 13 : oy - ry - 13;
  ctx.save();
  ctx.font = '650 10px Inter, -apple-system, "PingFang SC", sans-serif';
  ctx.fillStyle = '#536b83';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(tr('▲ 裁判席长边 · JUDGES SIDE ▲', '▲ JUDGES SIDE ▲'), ox, jy);
  ctx.restore();

  return { X, Y, ox, oy, sc, L, B };
}

/**
 * Draw Synchronized Speed & Element Timeline (1-track for Compact Dashboard, 3-track for Detailed Report).
 */
function jumpFlowReading(flow, side, tr) {
  const qualified = flow?.[side + '_kmh'];
  if (Number.isFinite(qualified)) return fmtNum(qualified, 1);
  const mean = flow?.[side === 'entry' ? 'approach_window_kmh' : 'landing_window_kmh'];
  if (!Number.isFinite(mean)) return '—';
  return fmtNum(mean, 1) + tr('（均速·存疑）', ' (window avg · review)');
}

function speedNeedsReview(tl, i) {
  return tl.speed_review?.[i] ?? (tl.speed_valid?.[i] === false);
}

export function speedReadout(tl, i, tr) {
  const suffix = speedNeedsReview(tl, i) ? tr(' · 存疑', ' · Review') : '';
  return `${fmtNum(tl.speed_kmh[i], 1)} km/h${suffix}`;
}

export function drawGlacialTimelineCanvas(canvas, data, state) {
  if (!canvas || !data?.timeline?.count) return null;
  const multiTrack = Boolean(state.multiTrack);
  const logicalW = 660;
  const logicalH = multiTrack ? 378 : 330;
  const { ctx, W, H } = setupHiDpiCanvas(canvas, logicalW, logicalH);
  const tr = makeTr(state.lang || 'en');
  ctx.clearRect(0, 0, W, H);

  const tl = data.timeline;
  const dur = Math.max(1e-3, data.duration_s || tl.t_prog_s[tl.count - 1] || 1);
  const pl = 38;
  const pr = 14;
  const pt = 24;
  const pb = 22;
  const plotW = W - pl - pr;
  const speedH = multiTrack ? 202 : H - pt - pb;
  const tx = t => pl + (Math.max(0, Math.min(dur, t)) / dur) * plotW;
  const maxV = Math.max(28, Math.ceil(Math.max(25, ...tl.speed_kmh) / 5) * 5);
  const vy = v => pt + speedH - (Math.max(0, Math.min(maxV, v)) / maxV) * speedH;

  // Plot background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(pl, pt, plotW, speedH);

  // Shaded Element & Phase Bands (StSq, Spins, Stationary Holds)
  if (data.stsq_window) {
    const [sa, sb] = data.stsq_window.t_prog_range;
    ctx.fillStyle = 'rgba(31, 180, 124, 0.08)';
    ctx.fillRect(tx(sa), pt, Math.max(2, tx(sb) - tx(sa)), speedH);
  }
  for (const sp of data.spins || []) {
    const [sa, sb] = sp.t_prog_range;
    ctx.fillStyle = 'rgba(143, 108, 245, 0.11)';
    ctx.fillRect(tx(sa), pt, Math.max(2, tx(sb) - tx(sa)), speedH);
  }
  for (const st of data.segmentation?.stationary_intervals || []) {
    const [sa, sb] = st.t_prog_range;
    ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.fillRect(tx(sa), pt, Math.max(2, tx(sb) - tx(sa)), speedH);
  }

  // Horizontal speed gridlines
  ctx.strokeStyle = '#e8eff6';
  ctx.lineWidth = 1;
  ctx.fillStyle = '#73889e';
  ctx.font = '550 10px Inter, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  for (let v = 0; v <= maxV; v += 5) {
    const y = vy(v);
    ctx.beginPath();
    ctx.moveTo(pl, y);
    ctx.lineTo(W - pr, y);
    ctx.stroke();
    ctx.fillText(String(v), pl - 6, y + 3.5);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = '#7c90a4';
  ctx.font = '600 9.5px Inter, -apple-system, sans-serif';
  ctx.fillText('km/h', 6, pt - 8);

  // Active Gliding Mean dashed reference line
  const activeAvg = data.overview?.active_avg_kmh || 0;
  if (activeAvg > 0) {
    const ay = vy(activeAvg);
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = 'rgba(13, 148, 136, 0.8)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(pl, ay);
    ctx.lineTo(W - pr, ay);
    ctx.stroke();
    ctx.restore();
  }

  // All samples carry an estimate. Mark the review runs behind the curve.
  ctx.fillStyle = 'rgba(202, 138, 4, .13)';
  for (let i = 0; i < tl.count; i++) {
    if (!speedNeedsReview(tl, i)) continue;
    const start = i;
    while (i + 1 < tl.count && speedNeedsReview(tl, i + 1)) i++;
    const x0 = tx(start ? (tl.t_prog_s[start - 1] + tl.t_prog_s[start]) / 2 : 0);
    const x1 = tx(i + 1 < tl.count ? (tl.t_prog_s[i] + tl.t_prog_s[i + 1]) / 2 : dur);
    ctx.fillRect(x0, pt, Math.max(1, x1 - x0), speedH);
  }
  ctx.lineCap = 'round';
  // Draw every adjacent pair, including estimates flagged for review.
  ctx.lineWidth = 2.0;
  ctx.lineJoin = 'round';
  for (let i = 1; i < tl.count; i++) {
    ctx.strokeStyle = glacialSpeedColor(tl.speed_kmh[i]);
    ctx.beginPath();
    ctx.moveTo(tx(tl.t_prog_s[i - 1]), vy(tl.speed_kmh[i - 1]));
    ctx.lineTo(tx(tl.t_prog_s[i]), vy(tl.speed_kmh[i]));
    ctx.stroke();
  }

  // Technical Jump vertical markers + top-aligned non-overlapping element labels
  const topLabels = [];
  for (let ji = 0; ji < (data.jump_elements || []).length; ji++) {
    const je = data.jump_elements[ji];
    const x0 = tx(je.t_prog_start_s);
    const x1 = tx(je.t_prog_end_s);
    ctx.fillStyle = 'rgba(232, 149, 12, 0.16)';
    ctx.fillRect(x0, pt, Math.max(2.5, x1 - x0), speedH);
    ctx.strokeStyle = 'rgba(232, 149, 12, 0.78)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(x0, pt);
    ctx.lineTo(x0, pt + speedH);
    ctx.stroke();
    topLabels.push({ x: x0 + 3, align: 'left', text: je.code, color: '#b45309', bold: true });
  }
  if (data.stsq_window) {
    const [sa, sb] = data.stsq_window.t_prog_range;
    topLabels.push({
      x: (tx(sa) + tx(sb)) / 2,
      align: 'center',
      text: data.stsq_window.code || 'StSq',
      color: '#158058',
      bold: false,
    });
  }
  for (const sp of data.spins || []) {
    const [sa, sb] = sp.t_prog_range;
    topLabels.push({
      x: (tx(sa) + tx(sb)) / 2,
      align: 'center',
      text: sp.code,
      color: '#6d48d6',
      bold: false,
    });
  }
  topLabels.sort((a, b) => a.x - b.x);
  const placedTop = [];
  for (const lb of topLabels) {
    ctx.font = `${lb.bold ? '700 10px' : '650 9.5px'} Inter, -apple-system, sans-serif`;
    const tw = ctx.measureText(lb.text).width;
    const rawX = lb.align === 'center' ? lb.x - tw / 2 : lb.x;
    const lx = Math.max(pl + 3, Math.min(W - pr - tw - 3, rawX));
    let rowIdx = 0;
    while (
      rowIdx < 2 &&
      placedTop.some(p => p.row === rowIdx && lx < p.x1 + 5 && lx + tw > p.x0 - 5)
    ) {
      rowIdx++;
    }
    const ly = pt + 12 + rowIdx * 14;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.fillRect(lx - 2, ly - 9.5, tw + 4, 12.5);
    ctx.fillStyle = lb.color;
    ctx.textAlign = 'left';
    ctx.fillText(lb.text, lx, ly);
    placedTop.push({ row: rowIdx, x0: lx - 2, x1: lx + tw + 2 });
  }

  let bottomY = pt + speedH;

  // Optional Tracks 2 & 3 on Detailed Report Page (Support Ribbon + Signed Edge Lean)
  if (multiTrack) {
    const gap = 14;
    const supY = pt + speedH + gap;
    const supH = 20;
    ctx.fillStyle = '#5e7389';
    ctx.font = '600 9.5px Inter, -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(tr('支撑', 'Foot'), 4, supY + 13);
    const segW = Math.max(1.2, plotW / Math.max(1, tl.count));
    for (let i = 0; i < tl.count; i++) {
      const ph = tl.phase[i];
      let col = '#cbd5e1';
      if (ph === 1) col = '#a78bfa';
      else if (ph === 2) col = '#94a3b8';
      else {
        const st = tl.support_display_state ? tl.support_display_state[i] : 3;
        col = SUPPORT_3_COLORS[st] || '#94a3b8';
      }
      ctx.fillStyle = col;
      ctx.fillRect(tx(tl.t_prog_s[i]), supY, segW + 0.5, supH);
    }

    const edY = supY + supH + gap;
    const edH = 74;
    const edMid = edY + edH / 2;
    ctx.fillStyle = '#5e7389';
    ctx.fillText(tr('倾角', 'Lean'), 4, edMid + 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(pl, edY, plotW, edH);
    ctx.strokeStyle = '#dce7ef';
    ctx.strokeRect(pl, edY, plotW, edH);
    ctx.strokeStyle = '#cbd8e6';
    ctx.beginPath();
    ctx.moveTo(pl, edMid);
    ctx.lineTo(W - pr, edMid);
    ctx.stroke();

    if (tl.signed_lean_deg) {
      for (let i = 0; i < tl.count; i++) {
        if (tl.edge_valid?.[i] === false) continue;
        const d = Math.max(-38, Math.min(38, tl.signed_lean_deg[i] || 0));
        const bh = (d / 38) * (edH / 2 - 2);
        ctx.fillStyle = d >= 0 ? 'rgba(2, 132, 199, 0.75)' : 'rgba(219, 39, 119, 0.75)';
        ctx.fillRect(tx(tl.t_prog_s[i]), d >= 0 ? edMid - bh : edMid, segW + 0.4, Math.abs(bh));
      }
    }
    bottomY = edY + edH;
  }

  // Time Axis Ticks along bottom
  ctx.fillStyle = '#6b8196';
  ctx.font = '550 10px Inter, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  const stepSec = dur > 140 ? 30 : 20;
  for (let s = 0; s <= dur; s += stepSec) {
    ctx.fillText(fmtTime(s), tx(s), bottomY + 15);
  }
  ctx.textAlign = 'left';

  // Playhead / Hover Vertical Hairline
  const curIdx = state.cursorIdx ?? -1;
  if (curIdx >= 0 && curIdx < tl.count) {
    const cx = tx(tl.t_prog_s[curIdx]);
    ctx.save();
    ctx.strokeStyle = '#175cff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, pt);
    ctx.lineTo(cx, bottomY);
    ctx.stroke();
    const cy = vy(tl.speed_kmh[curIdx]);
    ctx.fillStyle = '#175cff';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  return { pl, pr, plotW, dur };
}

/**
 * Draw Single-Arch or Continuous Dual-Arch Jump Flight Profile (Ballistic curve strictly clipped to airborne!).
 */
export function drawJumpFlightCanvas(canvas, je, lang = 'en') {
  const prof = je?.combo_profile;
  if (!canvas || !prof?.s_arc_m?.length) return;
  const { ctx, W, H } = setupHiDpiCanvas(canvas, 640, 205);
  const tr = makeTr(lang);
  ctx.clearRect(0, 0, W, H);

  const pl = 42;
  const pr = 16;
  const pt = 18;
  const pb = 24;
  const plotW = W - pl - pr;
  const plotH = H - pt - pb;

  const xs = prof.s_arc_m;
  const sMin = Math.min(...xs);
  const sMax = Math.max(...xs, sMin + 0.5);
  const zMax = Math.max(1.45, ...prof.com_z_m) + 0.12;
  const X = s => pl + ((s - sMin) / (sMax - sMin)) * plotW;
  const Y = z => pt + plotH - (Math.max(0, z) / zMax) * plotH;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(pl, pt, plotW, plotH);

  // Shaded airborne arch columns
  for (const arch of prof.arches || []) {
    const ax0 = X(arch.s_arc_start_m);
    const ax1 = X(arch.s_arc_end_m);
    ctx.fillStyle = 'rgba(232, 149, 12, 0.10)';
    ctx.fillRect(ax0, pt, Math.max(2, ax1 - ax0), plotH);
    ctx.fillStyle = '#b45309';
    ctx.font = '700 10.5px Inter, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${arch.code} ${tr('腾空', 'Air')}`, 0.5 * (ax0 + ax1), pt + 13);
  }
  ctx.textAlign = 'left';

  // Horizontal height gridlines + ice surface line
  ctx.strokeStyle = '#e9f0f7';
  ctx.lineWidth = 1;
  ctx.fillStyle = '#73889e';
  ctx.font = '550 10px Inter, -apple-system, sans-serif';
  for (const zv of [0, 0.5, 1.0, 1.4]) {
    if (zv > zMax) continue;
    const y = Y(zv);
    ctx.beginPath();
    ctx.moveTo(pl, y);
    ctx.lineTo(W - pr, y);
    ctx.stroke();
    ctx.fillText(`${zv.toFixed(1)}m`, 6, y + 3.5);
  }
  // Ice surface highlight at z = 0
  ctx.strokeStyle = '#bdd0e2';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pl, Y(0));
  ctx.lineTo(W - pr, Y(0));
  ctx.stroke();

  const drawCurve = (ys, color, width = 2.2, dash = []) => {
    ctx.save();
    ctx.setLineDash(dash);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    let pen = false;
    for (let i = 0; i < xs.length; i++) {
      const yVal = ys[i];
      if (yVal === null || yVal === undefined || !Number.isFinite(yVal)) {
        pen = false;
        continue;
      }
      const px = X(xs[i]);
      const py = Y(yVal);
      if (!pen) {
        ctx.moveTo(px, py);
        pen = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.stroke();
    ctx.restore();
  };

  // 1. Lowest blade clearance (amber)
  drawCurve(prof.blade_min_z_m, '#e8950c', 1.9);
  // 2. Real 3D CoM trajectory (glacial blue)
  drawCurve(prof.com_z_m, '#175cff', 2.4);
  // 3. Strictly airborne gravity parabola arches (emerald dashed — never dives below 0m!)
  drawCurve(prof.ballistic_air_z_m, '#059669', 2.3, [5, 4]);

  // X-axis travel labels
  ctx.fillStyle = '#6b8196';
  ctx.font = '550 10px Inter, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  const sStep = sMax - sMin > 5 ? 2 : 1;
  for (let sv = Math.ceil(sMin); sv <= Math.floor(sMax); sv += sStep) {
    ctx.fillText(`${sv >= 0 ? '+' : ''}${sv} m`, X(sv), H - 7);
  }
  ctx.textAlign = 'left';
}

/**
 * Draw Jump Rotational Rate (rev/s) vs Vertical Moment of Inertia I_zz (m^2) on Detailed Report Page.
 */
export function drawJumpSpinInertiaCanvas(canvas, je, lang = 'en') {
  const prof = je?.combo_profile;
  if (!canvas || !prof?.t_rel_s?.length || !prof?.omega_hip_rps?.length) return;
  const { ctx, W, H } = setupHiDpiCanvas(canvas, 580, 205);
  const tr = makeTr(lang);
  ctx.clearRect(0, 0, W, H);

  const pl = 40;
  const pr = 44;
  const pt = 18;
  const pb = 24;
  const plotW = W - pl - pr;
  const plotH = H - pt - pb;
  const ts = prof.t_rel_s;
  const tMin = ts[0];
  const tMax = Math.max(tMin + 0.2, ts[ts.length - 1]);
  const oMax = Math.max(5.5, ...prof.omega_hip_rps) * 1.12;
  const iMax = Math.max(0.025, ...prof.I_zz_m2) * 1.15;
  const X = t => pl + ((t - tMin) / (tMax - tMin)) * plotW;
  const Yo = o => pt + plotH - (Math.max(0, o) / oMax) * plotH;
  const Yi = iz => pt + plotH - (Math.max(0, iz) / iMax) * plotH;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(pl, pt, plotW, plotH);

  for (const arch of prof.arches || []) {
    const ax0 = X(arch.t_rel_start_s);
    const ax1 = X(arch.t_rel_end_s);
    ctx.fillStyle = 'rgba(23, 92, 255, 0.07)';
    ctx.fillRect(ax0, pt, Math.max(2, ax1 - ax0), plotH);
  }

  ctx.strokeStyle = '#e9f0f7';
  for (let k = 0; k <= 3; k++) {
    const y = pt + (k / 3) * plotH;
    ctx.beginPath();
    ctx.moveTo(pl, y);
    ctx.lineTo(W - pr, y);
    ctx.stroke();
  }

  // Omega curve (blue)
  ctx.strokeStyle = '#175cff';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ts.forEach((t, i) => {
    const x = X(t);
    const y = Yo(prof.omega_hip_rps[i]);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  // I_zz curve (rose-magenta)
  ctx.strokeStyle = '#db2777';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ts.forEach((t, i) => {
    const x = X(t);
    const y = Yi(prof.I_zz_m2[i]);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  ctx.font = '650 10px Inter, -apple-system, sans-serif';
  ctx.fillStyle = '#175cff';
  ctx.fillText(`${tr('转速', 'Spin')} (0–${oMax.toFixed(1)} rps)`, pl, pt - 5);
  ctx.fillStyle = '#db2777';
  ctx.textAlign = 'right';
  ctx.fillText(`${tr('比惯量', 'Specific inertia')} k_zz²`, W - pr, pt - 5);
  ctx.fillStyle = '#6b8196';
  ctx.textAlign = 'center';
  ctx.fillText('0.0 s (Takeoff)', X(0), H - 7);
  ctx.textAlign = 'left';
}

/**
 * Draw Spin Rate Curve & Phase-Colored B_rocker Centering Circle Plot on Detailed Report Page.
 */
export function drawSpinCharts(rpsCanvas, xyCanvas, spin, lang = 'en') {
  const p = spin?.profile;
  if (!p?.t_rel_s?.length) return;
  const tr = makeTr(lang);

  if (rpsCanvas) {
    const { ctx, W, H } = setupHiDpiCanvas(rpsCanvas, 560, 215);
    ctx.clearRect(0, 0, W, H);
    const pl = 38;
    const pr = 14;
    const pt = 18;
    const pb = 24;
    const plotW = W - pl - pr;
    const plotH = H - pt - pb;
    const tMax = Math.max(1, ...p.t_rel_s);
    const rMax = Math.max(3.5, ...p.rps) * 1.15;
    const X = t => pl + (t / tMax) * plotW;
    const Y = r => pt + plotH - (r / rMax) * plotH;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(pl, pt, plotW, plotH);

    // Shade each hold interval in its matching HOLD_COLORS hue
    const t0Spin = spin.t_prog_range[0];
    (spin.holds || []).forEach((h, hi) => {
      const col = HOLD_COLORS[hi % HOLD_COLORS.length];
      const hx0 = X(Math.max(0, h.t_prog_range[0] - t0Spin));
      const hx1 = X(Math.min(tMax, h.t_prog_range[1] - t0Spin));
      ctx.fillStyle = col + '14';
      ctx.fillRect(hx0, pt, Math.max(2, hx1 - hx0), plotH);
    });

    ctx.strokeStyle = '#e9f0f7';
    ctx.fillStyle = '#73889e';
    ctx.font = '550 10px Inter, -apple-system, sans-serif';
    for (let rv = 0; rv <= Math.floor(rMax); rv += 1) {
      const y = Y(rv);
      ctx.beginPath();
      ctx.moveTo(pl, y);
      ctx.lineTo(W - pr, y);
      ctx.stroke();
      ctx.fillText(`${rv}`, 12, y + 3.5);
    }

    ctx.strokeStyle = '#7c3aed';
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    p.t_rel_s.forEach((t, i) => {
      const x = X(t);
      const y = Y(p.rps[i]);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    ctx.fillStyle = '#6b8196';
    ctx.fillText('rev/s', 6, pt - 5);
    ctx.textAlign = 'center';
    ctx.fillText(`${tMax.toFixed(1)} s`, X(tMax), H - 6);
    ctx.textAlign = 'left';
  }

  if (xyCanvas && p.blade_xy_rel_cm?.length) {
    const { ctx, W, H } = setupHiDpiCanvas(xyCanvas, 560, 215);
    ctx.clearRect(0, 0, W, H);
    const pts = p.blade_xy_rel_cm;
    const hIdx = p.hold_index || pts.map(() => 0);
    const cFlg = p.is_steady_core || pts.map(() => 1);
    const sFoot = p.support_foot_idx || pts.map(() => 0);
    const corePts = pts.filter((_, i) => cFlg[i] === 1);
    const refPts = corePts.length >= 5 ? corePts : pts;
    const maxCoord = Math.max(22, ...refPts.map(q => Math.max(Math.abs(q[0]), Math.abs(q[1]))));
    const maxR = Math.min(75, Math.max(36, maxCoord * 1.38));
    const sc = (H - 28) / (2 * maxR);
    const ox = W / 2;
    const oy = H / 2;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    // Reference centering circles (15 cm, 30 cm, 50 cm) with non-overlapping quadrant labels
    ctx.strokeStyle = '#dfe9f3';
    ctx.lineWidth = 1;
    ctx.font = '550 9.5px Inter, -apple-system, sans-serif';
    for (const rCm of [15, 30, 50]) {
      if (rCm >= maxR) continue;
      ctx.beginPath();
      ctx.arc(ox, oy, rCm * sc, 0, Math.PI * 2);
      ctx.stroke();
      let lx = ox + rCm * sc + 4;
      let ly = oy - 3;
      if (rCm === 15) {
        lx = ox + 4;
        ly = oy - rCm * sc - 3;
      } else if (rCm === 50) {
        lx = ox - rCm * sc - 30;
        ly = oy - 3;
      }
      ctx.save();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.strokeText(`${rCm} cm`, lx, ly);
      ctx.fillStyle = '#6c8298';
      ctx.fillText(`${rCm} cm`, lx, ly);
      ctx.restore();
    }
    ctx.strokeStyle = '#edf2f7';
    ctx.beginPath();
    ctx.moveTo(ox - maxR * sc, oy);
    ctx.lineTo(ox + maxR * sc, oy);
    ctx.moveTo(ox, oy - maxR * sc);
    ctx.lineTo(ox, oy + maxR * sc);
    ctx.stroke();

    // Draw entry/transition/exit in light dashed slate gray, and each steady hold in its distinct HOLD_COLORS color!
    for (let i = 1; i < pts.length; i++) {
      if (sFoot[i] !== sFoot[i - 1] || (hIdx[i] !== hIdx[i - 1] && hIdx[i] >= 0 && hIdx[i - 1] >= 0)) continue;
      const x0 = ox + pts[i - 1][0] * sc;
      const y0 = oy - pts[i - 1][1] * sc;
      const x1 = ox + pts[i][0] * sc;
      const y1 = oy - pts[i][1] * sc;
      const hi = hIdx[i];
      const isCore = cFlg[i] === 1 && hi >= 0;
      ctx.save();
      if (!isCore) {
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
        ctx.lineWidth = 1.25;
      } else {
        ctx.strokeStyle = HOLD_COLORS[hi % HOLD_COLORS.length];
        ctx.lineWidth = 2.15;
      }
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = '#5e7389';
    ctx.font = '550 10px Inter, -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(tr('灰虚线：入转/变姿滑移 · 彩线：各稳态姿态定心轨迹', 'Dashed gray: entry/exit glide · Colored: steady hold centering'), 10, H - 7);
  }
}

/* -------------------------------------------------------------------------- */
/* Client Hydration for Compact Dashboard on /program/<id>/                   */
/* -------------------------------------------------------------------------- */

export function mountProgramDashboard(containerEl, compactReport, { lang = 'en', root = './', onSeekFrame = null } = {}) {
  if (!containerEl || !compactReport?.timeline?.count) return null;
  const tr = makeTr(lang);
  const tl = compactReport.timeline;
  const rinkCanvas = containerEl.querySelector('[data-km-rink]');
  const tlCanvas = containerEl.querySelector('[data-km-timeline]');
  const jumpPanel = containerEl.querySelector('[data-km-jump-panel]');
  const roTime = containerEl.querySelector('[data-km-ro-time]');
  const roSpd = containerEl.querySelector('[data-km-ro-spd]');
  const roPhase = containerEl.querySelector('[data-km-ro-phase]');

  const state = {
    lang,
    layer: 'speed',
    segment: 'all',
    selectedJumpIdx: 0,
    cursorIdx: 0,
  };

  const PHASE_LABELS = [
    tr('滑行推进', 'Active gliding'),
    tr('旋转动作', 'Spin'),
    tr('原地定姿', 'Choreo pose'),
    tr('跳跃腾空', 'Airborne jump'),
  ];

  function tlIndexForFrame(frame) {
    const fArr = tl.frame_idx;
    if (!fArr?.length) return 0;
    let lo = 0;
    let hi = fArr.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (fArr[mid] < frame) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0 && Math.abs(fArr[lo - 1] - frame) < Math.abs(fArr[lo] - frame)) return lo - 1;
    return lo;
  }

  let rinkProj = null;
  let tlGeom = null;

  function syncReadout(idx) {
    if (idx < 0 || idx >= tl.count) return;
    if (roTime) roTime.textContent = fmtTime(tl.t_prog_s[idx], true);
    if (roSpd) roSpd.textContent = speedReadout(tl, idx, tr);
    if (roPhase) roPhase.textContent = PHASE_LABELS[tl.phase[idx]] || PHASE_LABELS[0];
  }

  function redrawAll() {
    rinkProj = drawGlacialRinkCanvas(rinkCanvas, compactReport, state);
    tlGeom = drawGlacialTimelineCanvas(tlCanvas, compactReport, state);
    const jumpCanvas = jumpPanel?.querySelector('[data-km-jump-canvas]');
    if (jumpCanvas && compactReport.jump_elements[state.selectedJumpIdx]) {
      drawJumpFlightCanvas(jumpCanvas, compactReport.jump_elements[state.selectedJumpIdx], lang);
    }
    syncReadout(state.cursorIdx);
  }

  // Segment buttons
  containerEl.querySelectorAll('[data-km-seg]').forEach(btn => {
    btn.onclick = () => {
      state.segment = btn.dataset.kmSeg;
      containerEl.querySelectorAll('[data-km-seg]').forEach(b => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      redrawAll();
    };
  });

  // Jump tabs
  containerEl.querySelectorAll('[data-km-jump-tab]').forEach(btn => {
    btn.onclick = () => {
      const idx = Number(btn.dataset.kmJumpTab) || 0;
      state.selectedJumpIdx = idx;
      containerEl.querySelectorAll('[data-km-jump-tab]').forEach(b => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      if (jumpPanel && compactReport.jump_elements[idx]) {
        jumpPanel.innerHTML = renderCompactJumpTabHtml(compactReport.jump_elements[idx], lang, root);
      }
      redrawAll();
    };
  });

  // Timeline hover & click/drag scrubbing -> seeks 3D player!
  let draggingTl = false;
  function pickTimelineAt(clientX, shouldSeek) {
    if (!tlCanvas || !tlGeom) return;
    const rect = tlCanvas.getBoundingClientRect();
    const xLogical = ((clientX - rect.left) / Math.max(1, rect.width)) * 660;
    const ratio = Math.max(0, Math.min(1, (xLogical - tlGeom.pl) / Math.max(1, tlGeom.plotW)));
    const tTarget = ratio * tlGeom.dur;
    let best = 0;
    for (let i = 1; i < tl.count; i++) {
      if (Math.abs(tl.t_prog_s[i] - tTarget) < Math.abs(tl.t_prog_s[best] - tTarget)) best = i;
    }
    state.cursorIdx = best;
    rinkProj = drawGlacialRinkCanvas(rinkCanvas, compactReport, state);
    tlGeom = drawGlacialTimelineCanvas(tlCanvas, compactReport, state);
    syncReadout(best);
    if (shouldSeek && onSeekFrame && tl.frame_idx?.[best] !== undefined) {
      onSeekFrame(tl.frame_idx[best]);
    }
  }

  if (tlCanvas) {
    tlCanvas.addEventListener('pointerdown', e => {
      draggingTl = true;
      tlCanvas.setPointerCapture?.(e.pointerId);
      pickTimelineAt(e.clientX, true);
    });
    tlCanvas.addEventListener('pointermove', e => {
      pickTimelineAt(e.clientX, draggingTl);
    });
    tlCanvas.addEventListener('pointerup', () => {
      draggingTl = false;
    });
    tlCanvas.addEventListener('pointercancel', () => {
      draggingTl = false;
    });
  }

  // Click on 2D Rink nearest visible trajectory point -> seeks 3D player!
  if (rinkCanvas) {
    rinkCanvas.addEventListener('click', e => {
      if (!rinkProj) return;
      const rect = rinkCanvas.getBoundingClientRect();
      const lx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 720;
      const ly = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 378;
      const mx = (lx - rinkProj.ox) / rinkProj.sc;
      const my = (rinkProj.oy - ly) / rinkProj.sc;
      let best = -1;
      let bestD2 = Infinity;
      for (let i = 0; i < tl.count; i++) {
        const d2 = (tl.com_x_m[i] - mx) ** 2 + (tl.com_y_m[i] - my) ** 2;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = i;
        }
      }
      if (best >= 0 && bestD2 <= 25) {
        state.cursorIdx = best;
        redrawAll();
        if (onSeekFrame && tl.frame_idx?.[best] !== undefined) {
          onSeekFrame(tl.frame_idx[best]);
        }
      }
    });
  }

  let ro = null;
  let resizeRaf = 0;
  let lastWidth = Math.round(containerEl.clientWidth || 0);
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => {
      const w = Math.round(containerEl.clientWidth || 0);
      if (!w || w === lastWidth) return;
      lastWidth = w;
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => redrawAll());
    });
    ro.observe(containerEl);
  }
  redrawAll();

  return {
    setFrame(frame) {
      if (draggingTl) return;
      const nextIdx = tlIndexForFrame(frame);
      if (nextIdx !== state.cursorIdx) {
        state.cursorIdx = nextIdx;
        rinkProj = drawGlacialRinkCanvas(rinkCanvas, compactReport, state);
        tlGeom = drawGlacialTimelineCanvas(tlCanvas, compactReport, state);
        syncReadout(nextIdx);
      }
    },
    dispose() {
      cancelAnimationFrame(resizeRaf);
      ro?.disconnect();
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Standalone Detailed Kinematics Report (/program/<slug>/report/)            */
/* -------------------------------------------------------------------------- */

function deep3dHref(rowId, frame, lang, root, view = 'follow') {
  const base = routeHref(`/program/${rowId}`, lang, root);
  return `${base}?frame=${Math.max(0, Math.round(Number(frame) || 0))}&view=${view}`;
}

export function renderDetailedJumpTabHtml(je, jumpsById, rowId, lang, root) {
  const tr = makeTr(lang);
  if (!je) return '';
  const title = lang === 'zh' ? je.title_zh : je.title_en;
  const sc = je.speed_chain_kmh || {};
  const rawParts = (je.part_ids || []).map(id => jumpsById.get(id)).filter(Boolean);
  const guideAirHref = `${routeHref('/guide', lang, root)}#air-rotation`;

  const comboSummary = je.is_combo
    ? `<div class="km-combo-chain">
        <div class="km-mini-tile">
          <span>${tr('两跳合计空中跨越远度', 'Combined airborne distance')}</span>
          <strong>${fmtNum(je.total_air_distance_m, 2)} m</strong>
          <small>${tr(`首跳起跳至次跳落冰直线跨距 ${fmtNum(je.end_to_end_span_m, 2)} m（轨迹弧长 ${fmtNum(je.total_arc_distance_m, 2)} m）`, `End-to-end span ${fmtNum(je.end_to_end_span_m, 2)} m (arc ${fmtNum(je.total_arc_distance_m, 2)} m)`)}</small>
        </div>
        <div class="km-mini-tile">
          <span>${tr('冰上连接时长与滑行距离', 'On-ice combo transition')}</span>
          <strong>${fmtNum(je.transition_duration_s, 2)} s · ${fmtNum(je.transition_glide_distance_m, 2)} m</strong>
          <small>${tr(`两跳合计滞空时长 ${fmtNum(je.total_air_time_s, 3)} s`, `Combined flight time ${fmtNum(je.total_air_time_s, 3)} s`)}</small>
        </div>
        <div class="km-mini-tile">
          <span>${tr('三段水平速度链（进速 → 连接 → 滑出）', '3-stage speed chain (Entry → Mid → Exit)')}</span>
          <strong>${jumpFlowReading(sc, 'entry', tr)} → ${fmtNum(sc.transition_kmh, 1)} → ${jumpFlowReading(sc, 'exit', tr)} km/h</strong>
          <small>${sc.retention_pct ? tr(`整体滑出速度保持率 ${fmtNum(sc.retention_pct, 1)}%`, `Overall exit speed retention ${fmtNum(sc.retention_pct, 1)}%`) : ''}</small>
        </div>
      </div>`
    : '';

  const partDetailsHtml = rawParts
    .map((j, idx) => {
      const m = j.metrics || {};
      const code = j.neutral_code || j.name;
      const partHeading = je.is_combo
        ? `<div class="km-part-head" style="margin-top:0.85rem;margin-bottom:0.55rem;">
            <span style="font-size:0.9rem;">${tr(`第 ${idx + 1} 跳详细参数`, `Jump ${idx + 1} Breakdown`)} · ${esc(lang === 'zh' ? j.title_zh : j.title_en)}</span>
            <a class="km-seek-pill" href="${esc(deep3dHref(rowId, j.seek_frame ?? j.takeoff_frame, lang, root))}">▸ ${tr('在 3D 回放打开', 'Open in 3D')} (${fmtTime(j.t_prog_takeoff_s)})</a>
          </div>`
        : '';

      const airRev = m.air_revolutions?.value ?? null;
      const airDeg = airRev == null ? '—' : Math.round(airRev * 360);
      const pmBand = m.air_revolutions?.pm1_frame_band || [airRev, airRev];
      const losDeg = m.horizontal_distance?.flight_vs_los_deg;
      const ic = m.inertia_compression_ratio || {};
      const cushCm = m.landing_equiv_g_force?.com_cushion_cm;
      const cushDeg = m.landing_equiv_g_force?.knee_cushion_deg;
      const prepVal = m.prep_telegraphing_time?.value;
      const comboTr = m.prep_telegraphing_time?.combo_transition_s;

      const toProbe = j.profile?.takeoff_blade_roll_probe || {};
      const laProbe = j.profile?.landing_yaw_probe || {};
      const glFoot = footName(toProbe.gliding_foot, lang);
      const glDir =
        toProbe.glide_direction === 'forward' ? tr('前滑', 'forward') : tr('后滑', 'backward');
      const edgeSeq = (toProbe.signed_edge_deg || []).map((v,i) => `${fmtNum(toProbe.t_rel_to_s?.[i] * 1000,0)} ms / ${v > 0 ? '+' : ''}${v}°`).join(', ');
      const laSeq = (laProbe.blade_vs_exit_axis_deg || []).map((v,i) => `${fmtNum(laProbe.t_rel_land_s?.[i]*1000,0)} ms / ${v}°`).join(', ');

      return `${partHeading}
      <div class="km-kpi-note">${tr('双刀均越过 10 mm 为腾空。变更阈值后时长会变化。缺少足够样本时留空。','Flight requires both blades above 10 mm. Duration varies with the threshold. Insufficient samples appear as dashes.')}</div>
      <div class="km-kpi-note">${tr('阈值敏感性','Threshold sensitivity')} · ${[5,10,15,20].map(mm => `${mm} mm / ${fmtNum(j.threshold_sensitivity_s?.[mm],3)} s`).join(' · ')}</div>
      ${j.quality_flags?.length ? `<p class="km-kpi-note">${tr('需复查','Review')} · ${j.quality_flags.map(f => esc(({local_pose:tr('局部姿态修正或左右身份存疑','Pose correction or side ambiguity'),image_step:tr('图像时间步异常','Suspect image step'),visibility:tr('下肢推断','Inferred lower body'), identity:tr('左右身份存疑','Side uncertain'), no_clear_crossing:tr('未定位过阈，使用登记窗','No clear crossing, registered window used')})[f] || f)).join(' · ')}</p>` : ''}
      <div class="km-three-col">
        <div class="km-part-box">
          <div class="km-part-head"><span>${tr('重心腾空抬升', 'CoM Height Rise')}</span>${renderTierBadge(m.com_height_rise?.tier, lang, root)}</div>
          <div class="km-kpi-val"><strong>${fmtNum(m.com_height_rise?.value, 1)}</strong><span class="km-kpi-unit">cm</span></div>
          <div class="km-kpi-note">${tr(
            `重力理论 1/8gT² = ${fmtNum(m.com_height_rise?.theoretical_gT2_cm, 1)} cm · 最低冰刀离冰峰值 ${fmtNum(m.com_height_rise?.lowest_blade_peak_cm, 1)} cm · 模型内弹道残差 ${fmtNum(j.ballistic_rms_mm, 1)} mm`,
            `Theoretical 1/8gT² = ${fmtNum(m.com_height_rise?.theoretical_gT2_cm, 1)} cm · Peak blade clearance ${fmtNum(m.com_height_rise?.lowest_blade_peak_cm, 1)} cm · 3D parabola RMS ${fmtNum(j.ballistic_rms_mm, 1)} mm`
          )}</div>
        </div>

        <div class="km-part-box">
          <div class="km-part-head"><span>${tr('水平远度与起跳仰角', 'Horizontal Span & Angle')}</span>${renderTierBadge(m.horizontal_distance?.tier, lang, root)}</div>
          <div class="km-kpi-val"><strong>${fmtNum(m.horizontal_distance?.value, 2)}</strong><span class="km-kpi-unit">m</span></div>
          <div class="km-kpi-note">${tr(
            `滞空 ${fmtNum(m.flight_time?.value, 3)} s · 起跳仰角 ${fmtNum(m.takeoff_angle_deg?.value, 1)}°${losDeg !== undefined ? ` · 与相机视线夹角 ${fmtNum(losDeg, 1)}°` : ''}`,
            `Flight ${fmtNum(m.flight_time?.value, 3)} s · Elevation ${fmtNum(m.takeoff_angle_deg?.value, 1)}°${losDeg !== undefined ? ` · ${fmtNum(losDeg, 1)}° vs camera ray` : ''}`
          )}</div>
          ${m.flight_time?.value != null ? `<small>${tr('滞空','Flight')} ${renderTierBadge(m.flight_time.tier, lang, root)}</small>` : ''}
          <small>${tr('仰角','Angle')} ${renderTierBadge(m.takeoff_angle_deg?.tier, lang, root)}</small>
        </div>

        <div class="km-part-box">
          <div class="km-part-head"><span>${tr('进出滑速与助滑准备', 'Entry–Exit Speed & Setup')}</span>${renderTierBadge(m.entry_exit_speed?.tier, lang, root)}</div>
          <div class="km-kpi-val"><strong>${jumpFlowReading(m.entry_exit_speed, 'entry', tr)} → ${jumpFlowReading(m.entry_exit_speed, 'exit', tr)}</strong><span class="km-kpi-unit">km/h</span></div>
          <div class="km-kpi-note">${[
            m.entry_exit_speed?.value != null
              ? tr(`落冰速度保持率 ${fmtNum(m.entry_exit_speed?.value, 1)}%`, `Speed retention ${fmtNum(m.entry_exit_speed?.value, 1)}%`)
              : '',
            comboTr
              ? tr(`连跳前跳落冰后连接 ${fmtNum(comboTr, 2)} s`, `${fmtNum(comboTr, 2)} s combo transition`)
              : prepVal !== null && prepVal !== undefined
                ? tr(`稳态进跳助滑 ${fmtNum(prepVal, 2)} s`, `${fmtNum(prepVal, 2)} s steady approach`)
                : '',
          ]
            .filter(Boolean)
            .join(' · ')}</div>
          ${m.prep_telegraphing_time?.value != null ? `<small>${tr('助滑','Setup')} ${renderTierBadge(m.prep_telegraphing_time.tier, lang, root)}</small>` : ''}
        </div>

        <div class="km-part-box">
          <div class="km-part-head"><span>${tr('骨盆转速与惯量比', 'Peak pelvis rate and inertia ratio')}</span>${renderTierBadge(m.peak_rotational_speed?.tier, lang, root)}</div>
          <div class="km-kpi-val"><strong>${fmtNum(m.peak_rotational_speed?.value, 2)}</strong><span class="km-kpi-unit">rev/s</span></div>
          <div class="km-kpi-note">${tr(
            `空中均速 ${fmtNum(m.peak_rotational_speed?.mean_rps, 2)} rev/s · 转动惯量压缩 ${fmtNum(ic.value, 2)}×（离冰后 ${fmtNum(ic.time_to_tight_air_ms, 0)} ms 收紧到位）`,
            `Mean ${fmtNum(m.peak_rotational_speed?.mean_rps, 2)} rev/s · Inertia compression ${fmtNum(ic.value, 2)}× (tight air in ${fmtNum(ic.time_to_tight_air_ms, 0)} ms)`
          )}</div>
          ${m.inertia_compression_ratio?.value != null ? `<small>${tr('收紧','Inertia')} ${renderTierBadge(m.inertia_compression_ratio.tier, lang, root)}</small>` : ''}
        </div>

        <div class="km-part-box">
          <div class="km-part-head"><span>${tr('过阈窗口骨盆净转角', 'Pelvis rotation in flight window')}</span>${renderTierBadge(m.air_revolutions?.tier, lang, root)}</div>
          <div class="km-kpi-val"><strong>${fmtNum(airRev, 2)}</strong><span class="km-kpi-unit">${tr('圈', 'rev')} (≈${airDeg}°)</span></div>
          <div class="km-kpi-note">${tr(
            `±1 帧区间 [${fmtNum(pmBand[0], 2)}, ${fmtNum(pmBand[1], 2)}] 圈 · 肩轴净转角 ${fmtNum(m.air_revolutions?.shoulder_rev, 2)} 圈 · `,
            `±1-frame band [${fmtNum(pmBand[0], 2)}, ${fmtNum(pmBand[1], 2)}] rev · Shoulders ${fmtNum(m.air_revolutions?.shoulder_rev, 2)} rev · `
           )}<a class="inline-link" href="${esc(guideAirHref)}">${tr('如何理解过阈窗口内的骨盆转角？', 'How is pelvis rotation defined?')}</a></div>
        </div>

        <div class="km-part-box">
          <div class="km-part-head"><span>${tr('空中轴倾与落冰姿态变化', 'Axis Tilt & Landing Cushion')}</span>${renderTierBadge(m.air_axis_tilt?.tier, lang, root)}</div>
          <div class="km-kpi-val"><strong>${fmtNum(m.air_axis_tilt?.value, 1)}°</strong><span class="km-kpi-unit">${tr('平均轴倾', 'mean tilt')}</span></div>
          <div class="km-kpi-note">${tr(
            `最大轴倾 ${fmtNum(m.air_axis_tilt?.max_deg, 1)}° · 落冰重心缓冲下沉 ${fmtNum(cushCm, 1)} cm（支撑膝屈曲缓冲 +${fmtNum(cushDeg, 1)}°）`,
            `Max tilt ${fmtNum(m.air_axis_tilt?.max_deg, 1)}° · Landing CoM cushion ${fmtNum(cushCm, 1)} cm (+${fmtNum(cushDeg, 1)}° knee bend)`
          )}</div>
          ${m.landing_equiv_g_force?.value != null ? `<small>${tr('缓冲代理','Landing proxy')} ${renderTierBadge(m.landing_equiv_g_force.tier, lang, root)}</small>` : ''}
        </div>
      </div>

      ${j.quality_flags?.length ? '' : `      <div class="km-probe-box" style="margin-top:0.65rem;">
        <div class="km-probe-head">
          <span>${esc(code)} · ${tr('相对 10 mm 过阈时刻的刀向探针，仅供复查', 'Blade probes relative to the 10 mm crossings, for review')}</span>
          ${renderTierBadge('T4', lang, root)}
        </div>
        <div><strong>${tr('点冰/离冰前单足进跳刃倾角序列', 'Pre-pick / pre-liftoff approach edge roll')} (${esc(glFoot)} · ${esc(glDir)} · ${tr('外刃为 + / 内刃为 −', 'Outside + / Inside −')}):</strong> ${esc(edgeSeq || '—')}</div>
        <div style="margin-top:0.22rem;"><strong>${tr('刀向相对约六帧后质心反向速度', 'Blade vs reversed CoM velocity about six frames later')} (${tr(`最大相邻角差 ${fmtNum(laProbe.single_frame_quantization_deg, 0)}°`, `Largest adjacent step ${fmtNum(laProbe.single_frame_quantization_deg, 0)}°`)}):</strong> ${
          laProbe.touchdown_blade_vs_exit_deg !== undefined
            ? `${tr('过阈插值', 'Interpolated crossing')} ${fmtNum(laProbe.touchdown_blade_vs_exit_deg, 1)}° · `
            : ''
        }[${esc(laSeq)}]</div>
      </div>`}`;
    })
    .join('');

  return `<div class="km-jump-header">
      <div>
        <div class="km-jump-name">${esc(title)}</div>
        <div class="km-card-sub">${tr(
          `节目时间 ${fmtTime(je.t_prog_start_s)} – ${fmtTime(je.t_prog_end_s)} · 左图：重心与过阈窗口重力抛物线 · 右图：转速与转动惯量收紧曲线`,
          `Program time ${fmtTime(je.t_prog_start_s)} – ${fmtTime(je.t_prog_end_s)} · Left: CoM & airborne gravity arch · Right: spin rate & inertia compression`
        )}</div>
      </div>
      <a class="km-seek-pill" href="${esc(deep3dHref(rowId, je.seek_frame, lang, root))}">▸ ${tr('在 3D 空间回放中查看', 'Open in 3D Spatial Replay')} · ${fmtTime(je.t_prog_start_s)}</a>
    </div>
    ${comboSummary}
    <div class="km-two-col">
      <div class="km-canvas-box"><canvas data-rep-jump-flight width="640" height="205"></canvas></div>
      <div class="km-canvas-box"><canvas data-rep-jump-spin width="580" height="205"></canvas></div>
    </div>
    ${partDetailsHtml}`;
}

export function renderDetailedSpinTabHtml(sp, rowId, lang, root) {
  const tr = makeTr(lang);
  if (!sp) return '';
  const title = lang === 'zh' ? sp.title_zh || sp.name : sp.title_en || sp.name;
  const m = sp.metrics || {};

  const holdRows = (sp.holds || [])
    .map((h, hi) => {
      const col = HOLD_COLORS[hi % HOLD_COLORS.length];
      const lbl = lang === 'zh' ? h.label_zh || h.name : h.label_en || h.name;
      const postureTxt =
        lang === 'zh'
          ? h.posture_display_zh || `${h.posture_metrics?.trunk_tilt_from_vertical_p50_deg ?? '—'}°`
          : h.posture_display_en || `${h.posture_metrics?.trunk_tilt_from_vertical_p50_deg ?? '—'}°`;
      const los = h.los_decomposition_cm;
      const losTxt = los
        ? tr(
            `横向 ${fmtNum(los.transverse_std_cm, 1)} / 视线深 ${fmtNum(los.los_std_cm, 1)} cm`,
            `Trans ${fmtNum(los.transverse_std_cm, 1)} / Depth ${fmtNum(los.los_std_cm, 1)} cm`
          )
        : `PCA ${(h.pca_std_cm || []).join(' / ')} cm`;
      const seekF = h.frame_range?.[0] ?? sp.frame_range?.[0] ?? 0;
      return `<tr>
        <td><a class="km-seek-pill" href="${esc(deep3dHref(rowId, seekF, lang, root))}">▸ ${fmtTime(h.t_prog_range[0])}</a></td>
        <td><span class="km-dot" style="background:${col};border-radius:50%"></span><strong>${esc(lbl)}</strong></td>
        <td>${esc(footName(h.support_foot, lang))}</td>
        <td>${fmtNum(h.duration_s, 2)} s · <strong>${fmtNum(h.revolutions, 2)}</strong> ${tr('圈', 'rev')}</td>
        <td><strong>${fmtNum(h.mean_rps, 2)}</strong> <span class="po-muted">(${tr('峰', 'pk')} ${fmtNum(h.peak_rps, 2)})</span> rps</td>
        <td>${fmtNum(h.centering_p50_cm, 1)} / ${fmtNum(h.centering_p90_cm, 1)} cm<br><small>${tr('净漂移','Net drift')} ${fmtNum(h.net_drift_cm, 1)} cm</small></td>
        <td>${esc(losTxt)} ${renderTierBadge(h.centering_tier, lang, root)}</td>
        <td>${esc(postureTxt)}</td>
      </tr>`;
    })
    .join('');

  return `<div class="km-jump-header">
      <div>
        <div class="km-jump-name">${esc(title)}</div>
        <div class="km-card-sub">${tr(
          `节目时间 ${fmtTime(sp.t_prog_range[0])} – ${fmtTime(sp.t_prog_range[1])}（持续 ${fmtNum(sp.duration_s, 2)} s）· 前掌参考点 B_rocker 估算，分姿态定中心`,
          `Program time ${fmtTime(sp.t_prog_range[0])} – ${fmtTime(sp.t_prog_range[1])} (${fmtNum(sp.duration_s, 2)} s) · Rocker proxy with separate centers for each hold`
        )}</div>
      </div>
      <a class="km-seek-pill" href="${esc(deep3dHref(rowId, sp.frame_range?.[0] ?? 0, lang, root))}">▸ ${tr('在 3D 空间回放中查看', 'Open in 3D Spatial Replay')} · ${fmtTime(sp.t_prog_range[0])}</a>
    </div>

    <div class="km-three-col" style="margin-bottom:0.85rem;">
      <div class="km-part-box">
        <div class="km-part-head"><span>${tr('登记窗口骨盆净转圈数', 'Net pelvis turns in registered window')}</span>${renderTierBadge(m.total_revolutions?.tier, lang, root)}</div>
        <div class="km-kpi-val"><strong>${fmtNum(m.total_revolutions?.value, 2)}</strong><span class="km-kpi-unit">${tr('圈', 'rev')}</span></div>
        <div class="km-kpi-note">${tr(
          `两端各收 0.1 秒 ${fmtNum(m.mean_rps?.window_inner_revs,2)} 圈 · 肩轴 ${fmtNum(m.mean_rps?.shoulder_revs,2)} 圈 · 分姿态累计 ${fmtNum(m.total_revolutions?.holds_sum_revolutions, 2)} 圈 · 高速段(≥1.2 rps) ${fmtNum(m.total_revolutions?.sustained_gt1p2rps_revolutions, 2)} 圈`,
          `${fmtNum(m.total_revolutions?.holds_sum_revolutions, 2)} rev across holds · Trimmed 0.1 s per end ${fmtNum(m.mean_rps?.window_inner_revs,2)} rev · Shoulders ${fmtNum(m.mean_rps?.shoulder_revs,2)} rev · ${fmtNum(m.total_revolutions?.sustained_gt1p2rps_revolutions, 2)} rev at ≥1.2 rps`
        )}</div>
      </div>
      <div class="km-part-box">
        <div class="km-part-head"><span>${tr('平均与峰值转速', 'Mean & Peak Spin Rate')}</span>${renderTierBadge(m.mean_rps?.tier, lang, root)}</div>
        <div class="km-kpi-val"><strong>${fmtNum(m.mean_rps?.value, 2)}</strong><span class="km-kpi-unit">rev/s</span></div>
        <div class="km-kpi-note">${tr(
          `平滑 P98 与均速取大 ${fmtNum(m.mean_rps?.peak_rps, 2)} rev/s · 换姿顺时提速比 ${fmtNum(m.mean_rps?.acceleration_ratio, 2)}×`,
          `Higher of smoothed P98 and mean ${fmtNum(m.mean_rps?.peak_rps, 2)} rev/s · Posture acceleration ratio ${fmtNum(m.mean_rps?.acceleration_ratio, 2)}×`
        )}</div>
      </div>
      <div class="km-part-box">
        <div class="km-part-head"><span>${tr('各姿态定心半径中位数的加权均值', 'Weighted mean of per-hold median radii')}</span>${renderTierBadge(m.steady_centering_p50?.tier, lang, root)}</div>
        <div class="km-kpi-val"><strong>${fmtNum(m.steady_centering_p50?.value, 1)}</strong><span class="km-kpi-unit">cm</span></div>
        <div class="km-kpi-note">${
          m.steady_centering_p50?.transverse_std_cm !== null && m.steady_centering_p50?.transverse_std_cm !== undefined
            ? tr(
                `横向 σ ≈ ${fmtNum(m.steady_centering_p50.transverse_std_cm, 1)} cm · 相机视线景深轴 σ ≈ ${fmtNum(m.steady_centering_p50.los_std_cm, 1)} cm`,
                `Transverse σ ≈ ${fmtNum(m.steady_centering_p50.transverse_std_cm, 1)} cm · Camera depth axis σ ≈ ${fmtNum(m.steady_centering_p50.los_std_cm, 1)} cm`
              )
            : tr('已剔除入转减速与出转滑移段', 'Entry deceleration and exit glide trimmed')
        }</div>
      </div>
    </div>

    <div class="km-two-col" style="margin-bottom:0.85rem;">
      <div>
        <div class="km-card-sub" style="margin-bottom:0.35rem;">${tr('瞬时旋转角速度曲线 (rev/s，底色对应各保持姿态)', 'Instantaneous spin rate (rev/s, shaded by hold position)')}</div>
        <div class="km-canvas-box"><canvas data-rep-spin-rps width="560" height="215"></canvas></div>
      </div>
      <div>
        <div class="km-card-sub" style="margin-bottom:0.35rem;">${tr('前掌旋转弧 B_rocker 相对各姿态稳态轴心定心轨迹（15 / 30 cm 参考环）', 'Per-hold blade rocker centering around each hold’s steady axis (15 / 30 cm rings)')}</div>
        <div class="km-canvas-box"><canvas data-rep-spin-xy width="560" height="215"></canvas></div>
      </div>
    </div>

    <div class="km-table-wrap">
      <table class="km-table">
        <thead>
          <tr>
            <th>${tr('3D 跳转', '3D Moment')}</th>
            <th>${tr('核验子姿态', 'Verified Hold Position')}</th>
            <th>${tr('支撑足', 'Skating Foot')}</th>
            <th>${tr('时长 / 圈数', 'Duration / Revs')}</th>
            <th>${tr('均速 (峰值)', 'Mean (Peak)')}</th>
            <th>${tr('定心半径 P50/P90', 'Weighted centering/P90')}</th>
            <th>${tr('横向 vs 景深轴分解', 'Transverse vs Camera Depth')}</th>
            <th>${tr('专属 3D 姿态几何指标', '3D Posture Geometry')}</th>
          </tr>
        </thead>
        <tbody>${holdRows}</tbody>
      </table>
    </div>`;
}

export function renderFootworkTableRows(events, filterMode, stsqWin, rowId, lang, root) {
  const tr = makeTr(lang);
  const filtered = (events || []).filter(ev => {
    if (filterMode === 'difficult') return Boolean(ev.is_difficult_candidate);
    if (filterMode === 'stsq') {
      return stsqWin ? ev.t_prog_s >= stsqWin.t_prog_range[0] && ev.t_prog_s <= stsqWin.t_prog_range[1] && ev.kind !== 'unclassified_turn' : ev.kind !== 'unclassified_turn';
    }
    if (filterMode === 'foot_change') return ev.foot_mode === 'foot_change';
    // 'classified' default full view: hides noisy unclassified_turn transitions
    return ev.kind !== 'unclassified_turn';
  });

  if (!filtered.length) {
    return `<tr><td colspan="7" style="text-align:center;color:#6b8196;padding:1.2rem;">${tr('当前筛选条件下无步法记录', 'No turn events match this filter')}</td></tr>`;
  }

  return filtered
    .map(ev => {
      const kindObj = TURN_KIND_LABELS[ev.kind] || { zh: ev.kind, en: ev.kind };
      const lbl = lang === 'zh' ? kindObj.zh : kindObj.en;
      const geom =
        ev.foot_mode === 'foot_change'
          ? ev.edge_change_detected
            ? tr('换足换刃', 'Foot + edge change')
            : tr('换足保刃', 'Foot change, same edge')
          : ev.curve_change_detected
            ? tr('S 形反弯 · 保同刃', 'S-curve · same edge')
            : ev.edge_change_detected
              ? tr('C 形同弯 · 换内外刃', 'C-curve · edge change')
              : tr('单足旋转 / 平弧', 'Continuous / flat arc');
      return `<tr>
        <td><a class="km-seek-pill" href="${esc(deep3dHref(rowId, ev.frame ?? Math.round(ev.t_prog_s * 50), lang, root))}">▸ ${fmtTime(ev.t_prog_s, true)}</a></td>
        <td><strong style="color:${ev.is_difficult_candidate ? '#1652ad' : '#1e2f42'}">${esc(lbl)}</strong></td>
        <td>${esc(ev.foot)}</td>
        <td class="mono">${esc(ev.entry_edge || '—')} → ${esc(ev.exit_edge || '—')}</td>
        <td>${esc(ev.direction)} ${fmtNum(ev.turn_deg, 0)}° <span class="po-muted">(${fmtNum(ev.peak_dps, 0)}°/s)</span></td>
        <td>${fmtNum(ev.speed_kmh, 1)} km/h · <span class="po-muted">${esc(geom)}</span></td>
        <td>${renderTierBadge(ev.tier, lang, root)}</td>
      </tr>`;
    })
    .join('');
}

/**
 * Prerender the full Standalone Detailed Kinematics Report Page (/program/<slug>/report/).
 */
export function renderDetailedReportPage(row, lang, root, rep, glbStats = null) {
  const tr = makeTr(lang);
  const compact = extractCompactReport(rep, glbStats);
  const ov = compact.overview;
  const seg = rep.segmentation || {};
  const pac = rep.pacing_and_distribution || {};
  const hp = pac.halves_profile || {};
  const oip = pac.open_ice_pacing || {};
  const stsq = oip.dense_footwork_window || null;
  const sq = rep.skating_quality || {};
  const fs = sq.foot_support || {};
  const fs4 = fs.four_state_active_pct || {};
  const ed = sq.edgework || {};
  const sr = ed.skate_geometric_roll || {};
  const fe = ed.four_edges_pct || {};
  const ef = sq.efficiency || {};
  const cr = ef.crossover_ratio_t3 || {};
  const fw = sq.footwork_and_turns || {};
  const sp3 = rep.spatial_and_3d_expression || {};
  const vl = sp3.vertical_levels?.levels_pct || {};
  const fj = sp3.facing_judges_pct || null;
  const prov = rep.provenance || {};

  const replayHref = routeHref(`/program/${row.id}`, lang, root);
  const guideHref = routeHref('/guide', lang, root);
  const dbHref = routeHref('/database', lang, root);

  const totS = Math.max(1e-3, seg.total_duration_s || 1);
  const pGlide = (((seg.active_skating_duration_s || 0) / totS) * 100).toFixed(1);
  const pSpin = (((seg.spin_duration_s || 0) / totS) * 100).toFixed(1);
  const pPose = (((seg.stationary_duration_s || 0) / totS) * 100).toFixed(1);

  const jumpsById = new Map((rep.jumps || []).map(j => [j.id, j]));
  const firstJe = (rep.jump_elements || [])[0] || null;
  const firstSp = (rep.spins || [])[0] || null;

  const turnEvents = fw.events || [];
  const diffCount = turnEvents.filter(e => e.is_difficult_candidate).length;
  const stsqCount = stsq
    ? turnEvents.filter(e => e.t_prog_s >= stsq.t_prog_range[0] && e.t_prog_s <= stsq.t_prog_range[1] && e.kind !== 'unclassified_turn').length
    : 0;
  const fcCount = turnEvents.filter(e => e.foot_mode === 'foot_change').length;
  const classifiedCount = turnEvents.filter(e => e.kind !== 'unclassified_turn').length;

  const segButtons = [
    ['all', tr('全程', 'Full')],
    ['h1', tr('前半程', '1st Half')],
    ['h2', tr('后半程', '2nd Half')],
    ...(stsq ? [['stsq', tr('接续步 StSq', 'Step Seq')]] : []),
  ];

  const layerButtons = [
    ['speed', tr('平滑滑速', 'Filtered speed')],
    ['support', tr('支撑推断', 'Inferred support')],
    ['edge', tr('等效倾角', 'Equivalent lean')],
    ['dwell', tr('区域停留热力', 'Dwell Heatmap')],
  ];

  return `<article class="wrap km-report-page" data-km-report-root data-program-id="${esc(row.id)}">
    <div class="breadcrumbs">
      <a href="${esc(dbHref)}">${tr('比赛数据库', 'Database')}</a>
      <span>/</span>
      <a href="${esc(replayHref)}">${esc(formatAthleteLabel(row, lang))}</a>
      <span>/</span>
      <span>${tr('详细运动学报告', 'Kinematics Report')}</span>
    </div>

    <header class="km-report-hero">
      <div>
        <span class="km-sec-kicker">${tr('单节目三维运动学深度报告', 'SINGLE-PROGRAM 3D KINEMATICS REPORT')}</span>
        <h1>${esc(formatAthleteLabel(row, lang))} · ${tr('三维滑行与技术动作分析', '3D Skating & Element Analysis')}</h1>
        <p class="km-report-sub">${esc(formatEventSegment(row, lang))} · ${fmtTime(row.duration_seconds)} · ${fmtCount(prov.frames)} ${tr('帧原生 50 fps 时钟重建', 'native 50 fps exposures')}</p>
      </div>
      <div class="km-meta-actions">
        <a class="km-btn km-btn-ghost" href="${esc(guideHref)}">${tr('数据解读指南', 'Reading the Data')}</a>
        <a class="km-btn km-btn-primary" href="${esc(replayHref)}">← ${tr('返回三维空间回放', 'Back to 3D Replay')}</a>
      </div>
    </header>

    <nav class="km-report-nav" data-km-report-nav aria-label="${esc(tr('报告章节导航', 'Report sections'))}">
      <div class="km-pills">
        <a class="km-pill is-active" href="#pacing">01 · ${tr('概览与节奏', 'Pacing')}</a>
        <a class="km-pill" href="#rink-map">02 · ${tr('轨迹与时间轴', 'Rink & Timeline')}</a>
        <a class="km-pill" href="#jumps">03 · ${tr('跳跃动力学', 'Jumps')}</a>
        <a class="km-pill" href="#spins">04 · ${tr('旋转与定心', 'Spins')}</a>
        <a class="km-pill" href="#skating-quality">05 · ${tr('滑行与步法', 'Footwork')}</a>
      </div>
    </nav>

    <p class="ed-note">${tr(
      `单机位重建 · 条件米制 · 行进段含腾空。下肢推断 ${prov.lower_body_inferred_count} 帧，姿态复查 ${prov.geometry_review_count} 帧。原片时钟保持不变，${prov.stream_drop_frames_count} 个疑似异常步附近的速度标为存疑。全程绘制速度，存疑段不参与峰值筛选。T1–T4 表示证据来源与敏感性，尚无统计置信水平。`,
      `Single-camera reconstruction with unverified scale. Moving time includes flights. Inferred legs in ${prov.lower_body_inferred_count} frames and pose review in ${prov.geometry_review_count}. The original clock is unchanged. Speed is continuous. Estimates near ${prov.stream_drop_frames_count} suspect steps are flagged and excluded from peak selection. Tiers describe evidence and sensitivity. Probabilities are uncalibrated.`
    )}</p>
    <div class="km-tier-strip" aria-label="${esc(tr('证据与敏感性分级', 'Evidence and sensitivity tiers'))}">
      ${['T1', 'T2', 'T3', 'T4']
        .map(
          t => `<div class="km-tier-card">
            <div class="km-tier-card-top">
              ${renderTierBadge(t, lang, root)}
            </div>
            <div>${esc(TIER_SUMMARIES[t][lang === 'zh' ? 'zh' : 'en'])}</div>
          </div>`
        )
        .join('')}
    </div>

    <!-- Section 01: Core Skating & Pacing Structure -->
    <section class="km-sec" id="pacing">
      <div class="km-sec-head">
        <div>
          <span class="km-sec-kicker">01 / ${tr('滑行概览与体能节奏', 'OVERVIEW & PACING')}</span>
          <h2>${tr('核心滑行指标与前后半程节奏拆解', 'Core Skating Metrics & Half-by-Half Pacing')}</h2>
        </div>
      </div>

      <div class="km-kpi-grid">
        <div class="km-kpi">
          <div class="km-kpi-top"><span class="km-kpi-label">${tr('行进段均速', 'Moving average speed')}</span>${renderTierBadge(rep.overview.active_average_speed?.tier, lang, root)}</div>
          <div class="km-kpi-val"><strong>${fmtNum(ov.active_avg_kmh, 2)}</strong><span class="km-kpi-unit">km/h</span></div>
          <div class="km-kpi-note">${tr(`含旋转与定姿的全片均速 ${fmtNum(ov.all_mean_kmh, 2)} km/h`, `Overall mean incl. spins/holds: ${fmtNum(ov.all_mean_kmh, 2)} km/h`)}</div>
        </div>
        <div class="km-kpi">
          <div class="km-kpi-top"><span class="km-kpi-label">${tr('有效段平滑峰值', 'Filtered active peak')}</span>${renderTierBadge(rep.overview.peak_speed?.tier, lang, root)}<a class="km-seek-pill" href="${esc(deep3dHref(row.id, ov.hud_peak_frame, lang, root))}">▸ ${fmtTime(ov.hud_peak_frame / (prov.native_fps || 50))}</a></div>
          <div class="km-kpi-val"><span class="km-kpi-approx">≈</span><strong>${fmtNum(ov.hud_peak_kmh, 1)}</strong><span class="km-kpi-unit">km/h</span></div>
          <div class="km-kpi-note">${tr('排除下肢推断、姿态复查和异常步前后各 0.32 秒','Excludes inferred legs, pose review and ±0.32 s around suspect steps.')}</div>
        </div>
        <div class="km-kpi">
          <div class="km-kpi-top"><span class="km-kpi-label">${tr('行进段距离', 'Moving distance')}</span>${renderTierBadge(rep.overview.active_distance?.tier, lang, root)}</div>
          <div class="km-kpi-val"><strong>${fmtNum(ov.active_dist_m, 1)}</strong><span class="km-kpi-unit">m</span></div>
          <div class="km-kpi-note">${tr(`全片重心总轨迹 ${fmtNum(ov.total_dist_m, 1)} m`, `Total CoM path ${fmtNum(ov.total_dist_m, 1)} m`)}</div>
        </div>
        <div class="km-kpi">
          <div class="km-kpi-top"><span class="km-kpi-label">${tr('几何冰面覆盖 (r=1.5m)', 'Ice coverage (r=1.5m)')}</span>${renderTierBadge(rep.overview.ice_coverage_geometric?.tier, lang, root)}</div>
          <div class="km-kpi-val"><strong>${fmtNum(ov.coverage_r15_pct, 1)}</strong><span class="km-kpi-unit">%</span></div>
          <div class="km-kpi-note">${tr(`近围板 3m 利用率 ${fmtNum(rep.overview?.ice_coverage_geometric?.near_board_3m_pct, 1)}% · 四象限均衡熵 ${fmtNum(rep.overview?.ice_coverage_geometric?.quadrant_balance_entropy, 2)}`, `Near-board (≤3m) ${fmtNum(rep.overview?.ice_coverage_geometric?.near_board_3m_pct, 1)}% · Quadrant balance ${fmtNum(rep.overview?.ice_coverage_geometric?.quadrant_balance_entropy, 2)}`)}</div>
        </div>
        <div class="km-kpi">
          <div class="km-kpi-top"><span class="km-kpi-label">${tr('高速滑行占比 (≥18 km/h)', 'High-speed share (≥18 km/h)')}</span>${renderTierBadge(rep.overview.high_speed_ratio?.tier, lang, root)}</div>
          <div class="km-kpi-val"><strong>${fmtNum(ov.high_speed_ratio_pct, 1)}</strong><span class="km-kpi-unit">%</span></div>
          <div class="km-kpi-note">${tr(`高速冰面扫掠覆盖 ${fmtNum(rep.overview?.ice_coverage_geometric?.high_speed_sweep_r15_pct, 1)}%`, `High-speed ice sweep ${fmtNum(rep.overview?.ice_coverage_geometric?.high_speed_sweep_r15_pct, 1)}%`)}</div>
        </div>
      </div>

      <div class="km-two-col">
        <div class="km-card">
          <div class="km-card-head">
            <h3 class="km-card-title">${tr('时间构成与原地定姿识别', 'Time Breakdown & Choreographic Holds')}</h3>
            <span class="km-card-sub">${tr(`总时长 ${fmtNum(seg.total_duration_s, 2)} s`, `Total ${fmtNum(seg.total_duration_s, 2)} s`)}</span>
          </div>
          <div class="km-stack-lg">
            <span style="width:${pGlide}%;background:#1c7ed6">${Number(pGlide) >= 14 ? `${tr('滑行', 'Glide')} ${fmtNum(seg.active_skating_duration_s, 1)}s (${pGlide}%)` : ''}</span>
            <span style="width:${pSpin}%;background:#8f6cf5">${Number(pSpin) >= 11 ? `${tr('旋转', 'Spin')} ${fmtNum(seg.spin_duration_s, 1)}s` : ''}</span>
            ${Number(pPose) > 0 ? `<span style="width:${pPose}%;background:#7c90a4">${Number(pPose) >= 12 ? `${tr('定姿', 'Pose')} ${fmtNum(seg.stationary_duration_s, 1)}s` : ''}</span>` : ''}
          </div>
          <div class="km-legend-inline" style="margin-top:0.55rem;">
            <span><i class="km-dot" style="background:#1c7ed6"></i>${tr('有效滑行', 'Active gliding')} ${fmtNum(seg.active_skating_duration_s, 1)}s (${pGlide}%)</span>
            <span><i class="km-dot" style="background:#8f6cf5"></i>${tr('旋转动作', 'Spins')} ${fmtNum(seg.spin_duration_s, 1)}s (${pSpin}%)</span>
            <span><i class="km-dot" style="background:#7c90a4"></i>${tr('原地定姿', 'Choreo holds')} ${fmtNum(seg.stationary_duration_s, 1)}s (${pPose}%)</span>
          </div>
          <div class="km-legend-inline" style="margin-top:0.6rem;">
            ${
              (seg.stationary_intervals || []).length
                ? (seg.stationary_intervals || [])
                    .map(iv => {
                      const rl = STAT_ROLE_LABELS[iv.role]?.[lang === 'zh' ? 'zh' : 'en'] || iv.role;
                      const f0 = iv.frame_range?.[0] ?? Math.round(iv.t_prog_range[0] * 50);
                      return `<a class="km-seek-pill" href="${esc(deep3dHref(row.id, f0, lang, root))}">▸ ${esc(rl)} (${fmtTime(iv.t_prog_range[0])}–${fmtTime(iv.t_prog_range[1])}, ${fmtNum(iv.duration_s, 1)}s)</a>`;
                    })
                    .join('')
                : `<span>${tr('未检出 ≥0.5 s 的完全静止定格段', 'No stationary holds ≥ 0.5 s detected')}</span>`
            }
          </div>

          <h3 class="km-card-title" style="margin-top:1.1rem;margin-bottom:0.55rem;">${tr('前后半程与开放冰面巡航对比', '1st vs 2nd Half & Open-Ice Cruising')}</h3>
          <div class="km-table-wrap">
            <table class="km-table">
              <thead>
                <tr>
                  <th>${tr('统计口径', 'Window')}</th>
                  <th>${tr('前半程均速', '1st Half')}</th>
                  <th>${tr('后半程均速', '2nd Half')}</th>
                  <th>${tr('后/前半程保持比', '2nd / 1st Ratio')}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>${tr('全部有效滑行', 'All active skating')}</strong></td>
                  <td>${fmtNum(hp.first_half?.active_mean_kmh, 2)} km/h</td>
                  <td>${fmtNum(hp.second_half?.active_mean_kmh, 2)} km/h</td>
                  <td><strong>${hp.second_to_first_speed_ratio ? `${(hp.second_to_first_speed_ratio * 100).toFixed(1)}%` : '—'}</strong></td>
                </tr>
                ${
                  oip.open_ice_halves_kmh
                    ? `<tr>
                        <td><strong>${tr('开放冰面巡航（剔除旋转进出与接续步）', 'Open-ice cruising (excl. spin I/O & StSq)')}</strong></td>
                        <td>${fmtNum(oip.open_ice_halves_kmh[0], 2)} km/h</td>
                        <td>${fmtNum(oip.open_ice_halves_kmh[1], 2)} km/h</td>
                        <td><strong>${oip.open_ice_second_to_first_ratio ? `${(oip.open_ice_second_to_first_ratio * 100).toFixed(1)}%` : '—'}</strong></td>
                      </tr>`
                    : ''
                }
                ${
                  oip.cruising_p75_halves_kmh
                    ? `<tr>
                        <td>${tr('开放巡航 P75 高速分位', 'Open-ice P75 cruising speed')}</td>
                        <td>${fmtNum(oip.cruising_p75_halves_kmh[0], 2)} km/h</td>
                        <td>${fmtNum(oip.cruising_p75_halves_kmh[1], 2)} km/h</td>
                        <td>${fmtNum((oip.cruising_p75_halves_kmh[1] / Math.max(1e-3, oip.cruising_p75_halves_kmh[0])) * 100, 1)}%</td>
                      </tr>`
                    : ''
                }
              </tbody>
            </table>
          </div>
          ${
            stsq
              ? `<div class="km-card-sub" style="margin-top:0.55rem;">${tr(
                  `注：后半程包含高密度接续步窗口 ${stsq.code || 'StSq'}（${fmtTime(stsq.t_prog_range[0])}–${fmtTime(stsq.t_prog_range[1])}，检出 ${stsq.turn_count} 次步法急转，均速 ${fmtNum(stsq.active_mean_kmh, 1)} km/h），密集转体控刃会自然拉低后半程整体均速。`,
                  `Note: The 2nd half includes the dense step sequence ${stsq.code || 'StSq'} (${fmtTime(stsq.t_prog_range[0])}–${fmtTime(stsq.t_prog_range[1])}, ${stsq.turn_count} turns, mean ${fmtNum(stsq.active_mean_kmh, 1)} km/h), which naturally lowers raw 2nd-half averages.`
                )}</div>`
              : ''
          }
        </div>

        <div class="km-card">
          <div class="km-card-head">
            <h3 class="km-card-title">${tr('有效滑行速度区间分布', 'Active Skating Speed Distribution')}</h3>

          </div>
          <div class="km-hist">
            ${(pac.speed_histogram_kmh || [])
              .map(b => {
                const label = b.range_kmh[1] >= 35 ? `${b.range_kmh[0]}+ km/h` : `${b.range_kmh[0]}–${b.range_kmh[1]} km/h`;
                return `<div class="km-hist-row">
                  <span>${esc(label)}</span>
                  <div class="km-hist-track"><div class="km-hist-fill" style="width:${Math.min(100, b.pct * 2.1).toFixed(1)}%"></div></div>
                  <strong>${fmtNum(b.pct, 1)}%</strong>
                </div>`;
              })
              .join('')}
          </div>
        </div>
      </div>
    </section>

    <!-- Section 02: Multi-Layer 2D Rink & 3-Track Synchronized Timeline -->
    <section class="km-sec" id="rink-map">
      <div class="km-sec-head">
        <div>
          <span class="km-sec-kicker">02 / ${tr('空间路线与多轨联动', 'SPATIAL MAP & MULTI-TRACK TIMELINE')}</span>
          <h2>${tr('多图层二维冰面轨迹与三轨联动时间轴', 'Multi-Layer 2D Rink Map & 3-Track Timeline')}</h2>
        </div>
      </div>

      <div class="km-rink-stage">
        <div class="km-card">
          <div class="km-card-head">
            <div class="km-pills" role="group" aria-label="${esc(tr('地图着色图层', 'Map coloring layer'))}">
              ${layerButtons
                .map(
                  ([val, label], idx) =>
                    `<button type="button" class="km-pill${idx === 0 ? ' is-active' : ''}" data-rep-layer="${val}" aria-pressed="${idx === 0}">${esc(label)}</button>`
                )
                .join('')}
            </div>
            <div class="km-pills" role="group" aria-label="${esc(tr('节目分段筛选', 'Segment filter'))}">
              ${segButtons
                .map(
                  ([val, label], idx) =>
                    `<button type="button" class="km-pill${idx === 0 ? ' is-active' : ''}" data-rep-seg="${val}" aria-pressed="${idx === 0}">${esc(label)}</button>`
                )
                .join('')}
            </div>
          </div>
          <div class="km-canvas-box">
            <canvas data-rep-rink width="720" height="378"></canvas>
          </div>
          <div class="km-colorbar-row" data-rep-map-legend>
            <div class="km-colorbar">
              <span>${tr('慢', 'Slow')} 0</span>
              <span class="km-colorbar-grad" aria-hidden="true"></span>
              <span>26+ km/h ${tr('快', 'Fast')}</span>
            </div>
            <div class="km-legend-inline">
              <span><i class="km-dot" style="background:#e8950c;border-radius:50%"></i>${tr('跳跃跨越矢量', 'Jump vector')}</span>
              <span><i class="km-dot" style="background:#8f6cf5;border-radius:50%"></i>${tr('旋转定心环', 'Spin center')}</span>
            </div>
          </div>
        </div>

        <div class="km-card">
          <div class="km-card-head">
            <div>
              <h3 class="km-card-title">${tr('滑速 + 单双足支撑 + 刃倾角三轨时间轴', 'Speed + Foot Support + Edge Lean Timeline')}</h3>
              <div class="km-card-sub">${tr('悬停查看冰面位置 · 浅黄色背景标记存疑时段，速度全程显示', 'Hover to inspect the rink · Pale yellow marks estimates to review')}</div>
            </div>
          </div>
          <div class="km-canvas-box">
            <canvas data-rep-timeline width="660" height="378"></canvas>
          </div>
          <div class="km-readout-bar">
            <div class="km-readout-items" data-rep-readout>
              <span><b>${tr('时刻', 'Time')}</b> <span data-rep-ro-time>0:00.00</span></span>
              <span><b>${tr('滑速', 'Speed')}</b> <span data-rep-ro-spd>—</span></span>
              <span><b>${tr('支撑', 'Support')}</b> <span data-rep-ro-sup>—</span></span>
              <span><b>${tr('倾角', 'Lean')}</b> <span data-rep-ro-lean>—</span></span>
            </div>
            <a class="km-seek-pill" data-rep-ro-link href="${esc(deep3dHref(row.id, 0, lang, root))}">▸ ${tr('在 3D 中打开此帧', 'Open frame in 3D')}</a>
          </div>
        </div>
      </div>
    </section>

    <!-- Section 03: Deep Technical Jump Dynamics -->
    <section class="km-sec" id="jumps">
      <div class="km-sec-head">
        <div>
          <span class="km-sec-kicker">03 / ${tr('技术跳跃动力学', 'TECHNICAL JUMP DYNAMICS')}</span>
          <h2>${tr('技术跳跃弹道、转动惯量收紧与连续边界探针', 'Jump Ballistics, Inertia Compression & Boundary Probes')}</h2>
        </div>
        <div class="km-pills" role="tablist">
          ${(rep.jump_elements || [])
            .map(
              (je, idx) =>
                `<button type="button" role="tab" class="km-pill${idx === 0 ? ' is-active' : ''}" data-rep-jump-tab="${idx}" aria-selected="${idx === 0}">${esc(je.code)}</button>`
            )
            .join('')}
        </div>
      </div>
      <div class="km-card" data-rep-jump-panel>${renderDetailedJumpTabHtml(firstJe, jumpsById, row.id, lang, root)}</div>
    </section>

    <!-- Section 04: Spin Sub-Posture Biomechanics & B_rocker Centering -->
    <section class="km-sec" id="spins">
      <div class="km-sec-head">
        <div>
          <span class="km-sec-kicker">04 / ${tr('旋转运动学与定心', 'SPIN BIOMECHANICS & CENTERING')}</span>
          <h2>${tr('旋转分姿态转速、专属几何指标与前掌定心轨迹', 'Per-Hold Spin Speeds, 3D Posture Geometry & Rocker Centering')}</h2>
        </div>
        <div class="km-pills" role="tablist">
          ${(rep.spins || [])
            .map(
              (sp, idx) =>
                `<button type="button" role="tab" class="km-pill${idx === 0 ? ' is-active' : ''}" data-rep-spin-tab="${idx}" aria-selected="${idx === 0}">${esc(lang === 'zh' ? sp.title_zh : sp.title_en)}</button>`
            )
            .join('')}
        </div>
      </div>
      <div class="km-card" data-rep-spin-panel>${renderDetailedSpinTabHtml(firstSp, row.id, lang, root)}</div>
    </section>

    <!-- Section 05: Skating Quality, Merged Edgework, 3D Space & ISU Footwork -->
    <section class="km-sec" id="skating-quality">
      <div class="km-sec-head">
        <div>
          <span class="km-sec-kicker">05 / ${tr('滑行质量、步法与三维表现', 'SKATING SKILLS, FOOTWORK & 3D EXPRESSION')}</span>
          <h2>${tr('支撑、等效倾角与转体候选', 'Support, equivalent lean and turn candidates')}</h2>
        </div>
      </div>

      <div class="km-two-col">
        <div class="km-card">
          <div class="km-card-head">
            <h3 class="km-card-title">${tr('平刃单双足支撑构成', 'Flat-Blade Foot Support Distribution')}</h3>
            ${renderTierBadge(fs?.tier, lang, root)}
          </div>
          <div class="km-kpi-val"><strong>${fmtNum(fs.value, 1)}%</strong><span class="km-kpi-unit">${tr('明确单足滑行', 'clear one-foot gliding')}</span></div>
          <div class="km-kpi-note" style="margin-bottom:0.65rem;">${tr(
            `单足分类情景 [${fmtNum(fs.one_foot_scenario_pct?.[0], 1)}%, ${fmtNum(fs.one_foot_scenario_pct?.[1], 1)}%] · 左右单足均衡 ${fmtNum(fs.left_share_of_clear_one_foot_pct, 1)}% / ${fmtNum(100 - (fs.left_share_of_clear_one_foot_pct || 50), 1)}%`,
            `One-foot scenarios [${fmtNum(fs.one_foot_scenario_pct?.[0], 1)}%, ${fmtNum(fs.one_foot_scenario_pct?.[1], 1)}%] · L/R balance ${fmtNum(fs.left_share_of_clear_one_foot_pct, 1)}% / ${fmtNum(100 - (fs.left_share_of_clear_one_foot_pct || 50), 1)}%`
          )}</div>
        <p class="km-kpi-note">${tr(`以可判读滑行 ${fmtNum(fs.eligible_duration_s,1)} 秒为分母。第二种情景把存疑双刀近冰全部归入单足。`, `Based on ${fmtNum(fs.eligible_duration_s,1)} eligible seconds. The upper scenario assigns ambiguous two-blade proximity to one foot.`)}</p>
          <div class="km-stack-lg">
            <span style="width:${fs4.clear_one_foot_left || 0}%;background:#0284c7">${tr('左', 'L')} ${fmtNum(fs4.clear_one_foot_left, 0)}%</span>
            <span style="width:${fs4.clear_one_foot_right || 0}%;background:#e11d48">${tr('右', 'R')} ${fmtNum(fs4.clear_one_foot_right, 0)}%</span>
            <span style="width:${fs4.transition_low_free_foot || 0}%;background:#94a3b8">${fmtNum(fs4.transition_low_free_foot, 0)}%</span>
            ${(fs4.unverified_near_ice_two_foot || 0) > 1 ? `<span style="width:${fs4.unverified_near_ice_two_foot}%;background:#f59e0b">${fmtNum(fs4.unverified_near_ice_two_foot, 0)}%</span>` : ''}
            ${(fs4.sustained_two_foot || 0) > 1 ? `<span style="width:${fs4.sustained_two_foot}%;background:#10b981">${fmtNum(fs4.sustained_two_foot, 0)}%</span>` : ''}
          </div>
          <div class="km-legend-inline" style="margin-top:0.55rem;">
            <span><i class="km-dot" style="background:#0284c7"></i>${tr('明确左足', 'Left 1-foot')} ${fmtNum(fs4.clear_one_foot_left, 1)}%</span>
            <span><i class="km-dot" style="background:#e11d48"></i>${tr('明确右足', 'Right 1-foot')} ${fmtNum(fs4.clear_one_foot_right, 1)}%</span>
            <span><i class="km-dot" style="background:#94a3b8"></i>${tr('换足低浮过渡', 'Step transition')} ${fmtNum(fs4.transition_low_free_foot, 1)}%</span>
            <span><i class="km-dot" style="background:#f59e0b"></i>${tr('双刀近冰存疑', 'Ambiguous near-ice')} ${fmtNum(fs4.unverified_near_ice_two_foot, 1)}%</span>
            <span><i class="km-dot" style="background:#10b981"></i>${tr('稳态双足滑行', 'Sustained two-foot')} ${fmtNum(fs4.sustained_two_foot, 1)}%</span>
          </div>
          ${
            fs.longest_one_foot_glide
              ? `<div style="margin-top:0.75rem;padding-top:0.65rem;border-top:1px solid #e7eff7;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.5rem;">
                  <span class="km-kpi-note"><strong>${tr('按距离最长的连续单足段', 'Longest one-foot segment by distance')}:</strong> ${esc(footName(fs.longest_one_foot_glide.foot, lang))} · ${fmtNum(fs.longest_one_foot_glide.distance_m, 1)} m (${fmtNum(fs.longest_one_foot_glide.duration_s, 2)} s, ${fmtNum(fs.longest_one_foot_glide.mean_kmh, 1)} km/h)</span>
                  <a class="km-seek-pill" href="${esc(deep3dHref(row.id, fs.longest_one_foot_glide.frame_range?.[0] ?? Math.round(fs.longest_one_foot_glide.t_prog_range[0] * 50), lang, root))}">▸ ${fmtTime(fs.longest_one_foot_glide.t_prog_range[0])}</a>
                </div>`
              : ''
          }
        </div>

        <div class="km-card">
          <div class="km-card-head">
            <h3 class="km-card-title">${tr('轨迹等效倾角、鞋刀横滚与四刃候选', 'Equivalent lean, skate roll and edge candidates')}</h3>
            ${renderTierBadge(ed?.tier, lang, root)}
          </div>
          <div class="km-two-col" style="gap:0.65rem;margin-bottom:0.65rem;">
            <div class="km-mini-tile">
              <span>${tr('轨迹向心等效倾角 (≥20°)', 'Kinematic centripetal lean ≥20°')}</span>
              <strong>${fmtNum(ed.value, 1)}%</strong>
              <small>P95 = ${fmtNum(ed.lean_p95_deg, 1)}° · ≥25° ${fmtNum(ed.deep_edge_gt25_pct, 1)}%</small>
            </div>
            <div class="km-mini-tile">
              <span>${tr('模型鞋刀横滚 (≥20°)', '3D skate geometric roll ≥20°')}</span> ${renderTierBadge(sr.tier, lang, root)}
              <strong>${fmtNum(sr.value, 1)}%</strong>
              <small>P95 = ${fmtNum(sr.boot_lean_p95_deg, 1)}° · r = ${fmtNum(ed.physics_consistency?.corr_theory_vs_boot_lean, 2)}</small>
            </div>
          </div>
          <div class="km-kpi-note" style="margin-bottom:0.55rem;">${tr(
            `前滑 ${fmtNum(ed.forward_vs_backward_pct?.forward, 1)}% / 后滑 ${fmtNum(ed.forward_vs_backward_pct?.backward, 1)}% · 深刃(>10°)轨迹与三维冰鞋符号一致率 ${fmtNum(ed.physics_consistency?.deep_edge_gt10deg_boot_sign_agreement_pct, 1)}%`,
            `Forward ${fmtNum(ed.forward_vs_backward_pct?.forward, 1)}% / Backward ${fmtNum(ed.forward_vs_backward_pct?.backward, 1)}% · >10° kinematic vs 3D skate sign agreement ${fmtNum(ed.physics_consistency?.deep_edge_gt10deg_boot_sign_agreement_pct, 1)}%`
          )}</div>
          <div class="km-legend-inline">
            <span><strong>FO</strong> ${tr('前外', 'Fwd Out')} ${fmtNum(fe.FO, 1)}%</span>
            <span><strong>FI</strong> ${tr('前内', 'Fwd In')} ${fmtNum(fe.FI, 1)}%</span>
            <span><strong>BO</strong> ${tr('后外', 'Bwd Out')} ${fmtNum(fe.BO, 1)}%</span>
            <span><strong>BI</strong> ${tr('后内', 'Bwd In')} ${fmtNum(fe.BI, 1)}%</span>
            <span class="po-muted">${tr('转体过渡', 'Turning')} ${fmtNum(fe.in_turn_transition, 1)}%</span>
                <span class="po-muted">${tr('浅 / 存疑', 'Shallow / unresolved')} ${fmtNum(fe.neutral_or_flat, 1)}%</span>
          </div>
        <p class="km-kpi-note">${tr(`可判读单足移动中有 ${fmtNum(ed.los_unresolved_pct,1)}% 的横向倾斜沿视线，内外刃留空。轨迹等效倾角由速度和曲率推算，鞋刀横滚由三维模型估计。`, `For ${fmtNum(ed.los_unresolved_pct,1)}% of eligible one-foot motion the lean points into depth. Edge side is left unresolved. Equivalent lean uses speed and curvature. Skate roll comes from the pose model.`)}</p>
        </div>

        <div class="km-card">
          <div class="km-card-head">
            <h3 class="km-card-title">${tr('推进事件与交叉压步候选', 'Propulsion and crossover candidates')}</h3>
            ${renderTierBadge(ef?.tier, lang, root)}
          </div>
          <div class="km-two-col" style="gap:0.65rem;">
            <div class="km-mini-tile">
              <span>${tr('行进距离 / 推进候选次数', 'Distance per candidate')}</span>
              <strong>${fmtNum(ef.value, 1)} m/push</strong>
              <small>${
                ef.accel_surges_count !== undefined
                  ? tr(
                      `全片检出 ${ef.pushes_count ?? 0} 次推进候选（含强加速脉冲 ${ef.accel_surges_count} 次）`,
                      `${ef.pushes_count ?? 0} propulsion candidates (${ef.accel_surges_count} power surges)`
                    )
                  : tr(`全片检出 ${ef.pushes_count ?? 0} 次冰刀验证推蹬`, `${ef.pushes_count ?? 0} blade-verified pushes`)
              }</small>
            </div>
            <div class="km-mini-tile">
              <span>${tr('膝屈角 P10–P90', 'Knee flexion P10–P90')}</span>
              <strong>${fmtNum(ef.knee_bend_p10_p90_deg?.[0], 0)}° – ${fmtNum(ef.knee_bend_p10_p90_deg?.[1], 0)}°</strong>
              <small>${tr(`P10–P90 动态幅度 ${fmtNum(ef.knee_action_range_deg, 1)}°`, `P10–P90 pumping range ${fmtNum(ef.knee_action_range_deg, 1)}°`)}</small>
            </div>
          </div>
          <div class="km-kpi-note" style="margin-top:0.65rem;">${tr(
            `几何压步候选时间占比 ${fmtNum(cr.value, 1)}%（正压步 ${cr.forward_strokes_count ?? 0} 次 / 倒压步 ${cr.backward_strokes_count ?? 0} 次，连续压步串 ${cr.multi_stroke_runs_count ?? 0} 组，均速 ${fmtNum(cr.mean_crossover_kmh, 1)} km/h）`,
            `Geometric crossovers: ${fmtNum(cr.value, 1)}% of active time (${cr.forward_strokes_count ?? 0} forward / ${cr.backward_strokes_count ?? 0} backward strokes across ${cr.multi_stroke_runs_count ?? 0} runs, mean ${fmtNum(cr.mean_crossover_kmh, 1)} km/h)`
          )}</div>
        </div>

        <div class="km-card">
          <div class="km-card-head">
            <h3 class="km-card-title">${tr('三维垂直空间层次与肢体展幅', '3D Vertical Levels & Kinesphere')}</h3>
            ${renderTierBadge(sp3.vertical_levels?.tier, lang, root)}
          </div>
          <div class="km-two-col" style="gap:0.65rem;margin-bottom:0.65rem;">
            <div class="km-mini-tile">
              <span>${tr('身体重心高度变化全幅', 'Total CoM vertical range')}</span>
              <strong>${fmtNum(sp3.vertical_levels?.value, 2)} m</strong>
              <small>[${fmtNum(sp3.vertical_levels?.com_z_range_m?.[0], 2)}, ${fmtNum(sp3.vertical_levels?.com_z_range_m?.[1], 2)}] m</small>
            </div>
            <div class="km-mini-tile">
              <span>${tr('五末端肢体空间展幅半径', '5-limb kinesphere radius')}</span>
              <strong>${fmtNum(sp3.kinesphere?.value, 2)} m</strong>
              <small>${tr(`张合比 P90/P10 = ${fmtNum(sp3.kinesphere?.expansion_contrast_p90_p10, 2)}×`, `Expansion P90/P10 = ${fmtNum(sp3.kinesphere?.expansion_contrast_p90_p10, 2)}×`)}</small>
            </div>
          </div>
          <div class="km-legend-inline">
            <span>${tr('高姿舒展', 'Upright')} ${fmtNum(vl.upright_high, 1)}%</span>
            <span>· ${tr('标准屈膝滑行', 'Athletic bend')} ${fmtNum(vl.athletic_knee_bend, 1)}%</span>
            <span>· ${tr('低蹲/弓步', 'Low sit/lunge')} ${fmtNum(vl.low_sit_or_lunge, 1)}%</span>
            <span>· ${tr('近冰跪滑', 'Ice-level')} ${fmtNum(vl.ice_level_kneel_or_slide, 1)}%</span>
            <span>· ${tr('腾空', 'Air')} ${fmtNum(vl.airborne, 1)}%</span>
          </div>
          ${
            fj
              ? `<div class="km-kpi-note" style="margin-top:0.48rem;">${tr(
                  `非旋转段胸廓正面朝向裁判席长边占比：${fmtNum(fj.value, 1)}%（滑行段 ${fmtNum(fj.gliding_facing_pct, 1)}%）`,
                  `Torso facing judges side (non-spin): ${fmtNum(fj.value, 1)}% (${fmtNum(fj.gliding_facing_pct, 1)}% while gliding)`
                )}</div>`
              : ''
          }
        </div>
      </div>

      <!-- ISU Footwork & Clusters Card -->
      <div class="km-card">
        <div class="km-card-head">
          <div>
            <h3 class="km-card-title">${tr('转体候选与单足连续串', 'Turn candidates and one-foot sequences')}</h3>
            <div class="km-card-sub">${tr(
                  `全片已分类 ${classifiedCount} 次，难度候选 ${diffCount} 次，其中登记步法段内 ${fw.step_sequence_candidate_count} 次。单足看刀向，换足看骨盆。下表供逐项回看，无法据此认定干净刃或技术等级。`,
                  `${classifiedCount} classified turns. Of ${diffCount} difficult-turn candidates, ${fw.step_sequence_candidate_count} fall in the registered step sequence. Uses blade yaw on one foot and pelvis yaw across foot changes. Edge quality and levels require review.`
            )}</div>
          </div>
          <div class="km-pills" role="group" aria-label="${esc(tr('步法筛选', 'Turn filter'))}">
            <button type="button" class="km-pill is-active" data-rep-fw-filter="difficult" aria-pressed="true">${tr('难度候选', 'Difficult candidates')} (${diffCount})</button>
            ${stsq ? `<button type="button" class="km-pill" data-rep-fw-filter="stsq" aria-pressed="false">${tr('接续步 StSq', 'StSq Window')} (${stsqCount})</button>` : ''}
            <button type="button" class="km-pill" data-rep-fw-filter="foot_change" aria-pressed="false">${tr('换足转步', 'Foot-Change')} (${fcCount})</button>
            <button type="button" class="km-pill" data-rep-fw-filter="classified" aria-pressed="false">${tr('全部已分类步法', 'All Classified')} (${classifiedCount})</button>
          </div>
        </div>

        ${
          (fw.one_foot_difficult_clusters || []).length
            ? `<div class="km-two-col" style="margin-bottom:0.85rem;">
                ${(fw.one_foot_difficult_clusters || [])
                  .map(
                    (c, idx) => `<div class="km-part-box">
                      <div class="km-part-head">
                        <span>${tr(`候选单足串 #${idx + 1}`, `Candidate one-foot sequence #${idx + 1}`)} · ${esc(footName(c.foot, lang))}</span>
                        <a class="km-seek-pill" href="${esc(deep3dHref(row.id, c.frame_range?.[0] ?? Math.round(c.t_prog_range[0] * 50), lang, root))}">▸ ${fmtTime(c.t_prog_range[0])}</a>
                      </div>
                      <div style="font-size:0.86rem;font-weight:650;color:#1652ad;margin:0.2rem 0;" class="mono">${esc(c.sequence.join(' → '))}</div>
                      <div class="km-kpi-note">${tr(`持续 ${fmtNum(c.duration_s, 2)} s · 均速 ${fmtNum(c.mean_kmh, 1)} km/h`, `Duration ${fmtNum(c.duration_s, 2)} s · Mean ${fmtNum(c.mean_kmh, 1)} km/h`)}</div>
                    </div>`
                  )
                  .join('')}
              </div>`
            : ''
        }

        <div class="km-table-wrap" style="max-height:420px;overflow-y:auto;">
          <table class="km-table">
            <thead>
              <tr>
                <th>${tr('3D 回看', '3D Replay')}</th>
                <th>${tr('步法类型', 'Turn Type')}</th>
                <th>${tr('承重足', 'Foot')}</th>
                <th>${tr('入刃 → 出刃', 'Entry → Exit Edge')}</th>
                <th>${tr('转向与角度', 'Direction & Angle')}</th>
                <th>${tr('滑速与弧线性质', 'Speed & Curve')}</th>
                <th>${tr('证据等级', 'Tier')}</th>
              </tr>
            </thead>
            <tbody data-rep-fw-tbody>${renderFootworkTableRows(turnEvents, 'difficult', stsq, row.id, lang, root)}</tbody>
          </table>
        </div>
      </div>
    </section>

    <details class="km-provenance">
      <summary>
        <span>${tr('数据溯源、原片时钟与单目重建说明', 'Data Provenance, Clock Integrity & Single-Camera Scope')}</span>
        <span class="po-muted">SHA-256 · ${esc(String(prov.parameter_sha256 || '').slice(0, 12))}</span>
      </summary>
      <div class="km-provenance-body">
        <div class="km-prov-grid">
          <div><strong>${tr('节目与版本', 'Program & Version')}:</strong> <code>${esc(row.id)}@${esc(String(prov.parameter_sha256 || '').slice(0, 12))}</code></div>
          <div><strong>${tr('原生时钟', 'Native Clock')}:</strong> <code>${fmtCount(prov.frames)} frames @ ${prov.native_fps || 50} fps (PTS ${esc(prov.time_base?.join('/') || '—')})</code></div>
          <div><strong>${tr('人体模型参考高', 'Model Barefoot Stature')}:</strong> <code>${fmtNum((prov.stature_barefoot_m || 0) * 100, 1)} cm</code></div>
          <div><strong>${tr('疑似异常时间步（未加时）', 'Suspect steps, no added time')}:</strong> <code>${prov.stream_drop_frames_count ?? '—'}</code></div>
          <div><strong>${tr('参数包 SHA-256', 'Parameter SHA-256')}:</strong> <code>${esc(String(prov.parameter_sha256 || '—').slice(0, 24))}…</code></div>
          <div><strong>${tr('相机标定 SHA-256', 'Camera SHA-256')}:</strong> <code>${esc(String(prov.camera_sha256 || '—').slice(0, 24))}…</code></div>
        </div>
        <p style="margin:0;">${tr(
          '本报告基于公开单机位比赛转播的逐帧三维重建自动计算，仅描述该场节目的物理运动估计，不作跨节目排名，亦不替代 ISU 技术组与裁判判罚。关于质心高度、窗口内骨盆净转角及 T1–T4 分级的详细物理含义，请参阅 ',
          'Computed from single-camera broadcast 3D reconstruction for this performance alone. It does not support cross-program rankings or ISU judging calls. For plain-language explanations of center-of-mass jump height, pelvis rotation, and T1–T4 evidence tiers, see '
        )}<a class="inline-link" href="${esc(guideHref)}">${tr('数据解读指南', 'Reading the Data')}</a>${tr('。', '.')}</p>
      </div>
    </details>
  </article>`;
}

/**
 * Hydrate all interactive canvases, tabs, and filters on the Standalone Detailed Report Page.
 */
export function mountDetailedReportPage(containerEl, rep, { lang = 'en', root = './', programId = '' } = {}) {
  if (!containerEl || !rep?.timeline?.count) return null;
  const tr = makeTr(lang);
  const compact = rep._compact || extractCompactReport(rep);
  const rinkData = {
    ...compact,
    dwellGrid: rep.overview?.ice_coverage_geometric?.dwell_grid_6x12_s || null,
    timeline: rep.timeline,
  };

  const rinkCanvas = containerEl.querySelector('[data-rep-rink]');
  const tlCanvas = containerEl.querySelector('[data-rep-timeline]');
  const mapLegend = containerEl.querySelector('[data-rep-map-legend]');
  const jumpPanel = containerEl.querySelector('[data-rep-jump-panel]');
  const spinPanel = containerEl.querySelector('[data-rep-spin-panel]');
  const fwTbody = containerEl.querySelector('[data-rep-fw-tbody]');
  const roTime = containerEl.querySelector('[data-rep-ro-time]');
  const roSpd = containerEl.querySelector('[data-rep-ro-spd]');
  const roSup = containerEl.querySelector('[data-rep-ro-sup]');
  const roLean = containerEl.querySelector('[data-rep-ro-lean]');
  const roLink = containerEl.querySelector('[data-rep-ro-link]');

  const jumpsById = new Map((rep.jumps || []).map(j => [j.id, j]));
  const stsq = rep.pacing_and_distribution?.open_ice_pacing?.dense_footwork_window || null;
  const tl = rep.timeline;

  const state = {
    lang,
    layer: 'speed',
    segment: 'all',
    multiTrack: true,
    selectedJumpIdx: 0,
    selectedSpinIdx: 0,
    cursorIdx: 0,
  };

  const SUP_DISP_NAMES = [
    tr('腾空', 'Airborne'),
    tr('明确左足', 'Left 1-foot'),
    tr('明确右足', 'Right 1-foot'),
    tr('双足 / 过渡', 'Two-foot / transition'),
  ];
  const EDGE_CODES = [
    tr('浅或存疑', 'Shallow or unresolved'),
    'FO',
    'FI',
    'BO',
    'BI',
  ];

  function updateLegend() {
    if (!mapLegend) return;
    if (state.layer === 'speed') {
      mapLegend.innerHTML = `<div class="km-colorbar"><span>${tr('慢', 'Slow')} 0</span><span class="km-colorbar-grad"></span><span>26+ km/h ${tr('快', 'Fast')}</span></div>
        <div class="km-legend-inline"><span><i class="km-dot" style="background:#e8950c;border-radius:50%"></i>${tr('跳跃矢量', 'Jump span')}</span><span><i class="km-dot" style="background:#8f6cf5;border-radius:50%"></i>${tr('旋转中心', 'Spin center')}</span></div>`;
    } else if (state.layer === 'support') {
      mapLegend.innerHTML = `<div class="km-legend-inline">
        <span><i class="km-dot" style="background:#0284c7"></i>${tr('明确左足', 'Left foot')}</span>
        <span><i class="km-dot" style="background:#e11d48"></i>${tr('明确右足', 'Right foot')}</span>
        <span><i class="km-dot" style="background:#7c8ea6"></i>${tr('双足与交叉压步', 'Two-foot & crossovers')}</span>
        <span><i class="km-dot" style="background:#e8950c"></i>${tr('跳跃腾空', 'Airborne')}</span>
      </div>`;
    } else if (state.layer === 'edge') {
      mapLegend.innerHTML = `<div class="km-legend-inline">
        <span><i class="km-dot" style="background:#0284c7"></i>${tr('左倾 / 逆时针深弧', 'Left / CCW lean')}</span>
        <span><i class="km-dot" style="background:#db2777"></i>${tr('右倾 / 顺时针深弧', 'Right / CW lean')}</span>
        <span><i class="km-dot" style="background:#8294a8"></i>${tr('浅刃 (<8°)', 'Shallow (<8°)')}</span>
      </div>`;
    } else {
      mapLegend.innerHTML = `<div class="km-legend-inline"><span><i class="km-dot" style="background:#175cff"></i>${tr('有效滑行区域停留时长热力 (5×5 m 网格)', 'Active skating dwell time density (5×5 m cells)')}</span></div>`;
    }
  }

  function syncReadout(idx) {
    if (idx < 0 || idx >= tl.count) return;
    if (roTime) roTime.textContent = fmtTime(tl.t_prog_s[idx], true);
    if (roSpd) roSpd.textContent = speedReadout(tl, idx, tr);
    const st = tl.support_display_state ? tl.support_display_state[idx] : 3;
    if (roSup) roSup.textContent = tl.phase[idx] === 1 ? tr('旋转', 'Spin') : SUP_DISP_NAMES[st] || '—';
    const ec = EDGE_CODES[tl.edge_code?.[idx] || 0] || '';
    if (roLean) roLean.textContent = tl.edge_valid?.[idx] === false ? "—" : `${tl.signed_lean_deg?.[idx] ?? 0}° (${ec})`;
    if (roLink) {
      const f = tl.frame_idx ? tl.frame_idx[idx] : Math.round(tl.t_prog_s[idx] * 50);
      roLink.href = deep3dHref(programId, f, lang, root);
    }
  }

  let rinkProj = null;
  let tlGeom = null;

  function redrawMapAndTl() {
    rinkProj = drawGlacialRinkCanvas(rinkCanvas, rinkData, state);
    tlGeom = drawGlacialTimelineCanvas(tlCanvas, rinkData, state);
    syncReadout(state.cursorIdx);
  }

  function redrawJumpCharts() {
    const je = (rep.jump_elements || [])[state.selectedJumpIdx];
    if (!je || !jumpPanel) return;
    drawJumpFlightCanvas(jumpPanel.querySelector('[data-rep-jump-flight]'), je, lang);
    drawJumpSpinInertiaCanvas(jumpPanel.querySelector('[data-rep-jump-spin]'), je, lang);
  }

  function redrawSpinCharts() {
    const sp = (rep.spins || [])[state.selectedSpinIdx];
    if (!sp || !spinPanel) return;
    drawSpinCharts(
      spinPanel.querySelector('[data-rep-spin-rps]'),
      spinPanel.querySelector('[data-rep-spin-xy]'),
      sp,
      lang
    );
  }

  containerEl.querySelectorAll('[data-rep-layer]').forEach(btn => {
    btn.onclick = () => {
      state.layer = btn.dataset.repLayer;
      containerEl.querySelectorAll('[data-rep-layer]').forEach(b => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      updateLegend();
      redrawMapAndTl();
    };
  });

  containerEl.querySelectorAll('[data-rep-seg]').forEach(btn => {
    btn.onclick = () => {
      state.segment = btn.dataset.repSeg;
      containerEl.querySelectorAll('[data-rep-seg]').forEach(b => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      redrawMapAndTl();
    };
  });

  containerEl.querySelectorAll('[data-rep-jump-tab]').forEach(btn => {
    btn.onclick = () => {
      const idx = Number(btn.dataset.repJumpTab) || 0;
      state.selectedJumpIdx = idx;
      containerEl.querySelectorAll('[data-rep-jump-tab]').forEach(b => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      if (jumpPanel && rep.jump_elements?.[idx]) {
        jumpPanel.innerHTML = renderDetailedJumpTabHtml(rep.jump_elements[idx], jumpsById, programId, lang, root);
        redrawJumpCharts();
      }
      redrawMapAndTl();
    };
  });

  containerEl.querySelectorAll('[data-rep-spin-tab]').forEach(btn => {
    btn.onclick = () => {
      const idx = Number(btn.dataset.repSpinTab) || 0;
      state.selectedSpinIdx = idx;
      containerEl.querySelectorAll('[data-rep-spin-tab]').forEach(b => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      if (spinPanel && rep.spins?.[idx]) {
        spinPanel.innerHTML = renderDetailedSpinTabHtml(rep.spins[idx], programId, lang, root);
        redrawSpinCharts();
      }
    };
  });

  containerEl.querySelectorAll('[data-rep-fw-filter]').forEach(btn => {
    btn.onclick = () => {
      const mode = btn.dataset.repFwFilter;
      containerEl.querySelectorAll('[data-rep-fw-filter]').forEach(b => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      if (fwTbody) {
        fwTbody.innerHTML = renderFootworkTableRows(
          rep.skating_quality?.footwork_and_turns?.events || [],
          mode,
          stsq,
          programId,
          lang,
          root
        );
      }
    };
  });

  function pickTl(clientX) {
    if (!tlCanvas || !tlGeom) return;
    const rect = tlCanvas.getBoundingClientRect();
    const xLogical = ((clientX - rect.left) / Math.max(1, rect.width)) * 660;
    const ratio = Math.max(0, Math.min(1, (xLogical - tlGeom.pl) / Math.max(1, tlGeom.plotW)));
    const tTarget = ratio * tlGeom.dur;
    let best = 0;
    for (let i = 1; i < tl.count; i++) {
      if (Math.abs(tl.t_prog_s[i] - tTarget) < Math.abs(tl.t_prog_s[best] - tTarget)) best = i;
    }
    state.cursorIdx = best;
    redrawMapAndTl();
  }

  if (tlCanvas) {
    tlCanvas.addEventListener('pointermove', e => pickTl(e.clientX));
    tlCanvas.addEventListener('pointerdown', e => pickTl(e.clientX));
  }
  if (rinkCanvas) {
    rinkCanvas.addEventListener('click', e => {
      if (!rinkProj) return;
      const rect = rinkCanvas.getBoundingClientRect();
      const lx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 720;
      const ly = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 378;
      const mx = (lx - rinkProj.ox) / rinkProj.sc;
      const my = (rinkProj.oy - ly) / rinkProj.sc;
      let best = 0;
      let bestD2 = Infinity;
      for (let i = 0; i < tl.count; i++) {
        const d2 = (tl.com_x_m[i] - mx) ** 2 + (tl.com_y_m[i] - my) ** 2;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = i;
        }
      }
      state.cursorIdx = best;
      redrawMapAndTl();
    });
  }

  let reportResizeRaf = 0;
  let lastReportWidth = Math.round(containerEl.clientWidth || 0);
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      const w = Math.round(containerEl.clientWidth || 0);
      if (!w || w === lastReportWidth) return;
      lastReportWidth = w;
      cancelAnimationFrame(reportResizeRaf);
      reportResizeRaf = requestAnimationFrame(() => {
        redrawMapAndTl();
        redrawJumpCharts();
        redrawSpinCharts();
      });
    });
    ro.observe(containerEl);
  }

  const reportNav = containerEl.querySelector('[data-km-report-nav]');
  if (reportNav) {
    const navLinks = [...reportNav.querySelectorAll('a[href^="#"]')];
    const setActiveNav = id => {
      navLinks.forEach(a => {
        const active = a.getAttribute('href') === `#${id}`;
        a.classList.toggle('is-active', active);
        if (active) a.setAttribute('aria-current', 'location');
        else a.removeAttribute('aria-current');
      });
    };
    navLinks.forEach(a => {
      a.addEventListener('click', () => {
        const id = a.getAttribute('href')?.slice(1);
        if (id) setActiveNav(id);
      });
    });
    if (typeof IntersectionObserver !== 'undefined') {
      const secs = navLinks.map(a => document.getElementById(a.getAttribute('href').slice(1))).filter(Boolean);
      const io = new IntersectionObserver(
        entries => {
          const hit = entries.filter(en => en.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
          if (hit?.target?.id) setActiveNav(hit.target.id);
        },
        { rootMargin: '-72px 0px -60% 0px', threshold: 0 }
      );
      secs.forEach(s => io.observe(s));
    }
  }

  redrawMapAndTl();
  redrawJumpCharts();
  redrawSpinCharts();
}
