import { esc } from './utils.js';

export function renderProgressRing(percent, { size = 132, stroke = 10, color = 'var(--accent)', label = '', timeText = '' } = {}) {
  const p = Math.min(100, Math.max(0, percent));
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (p / 100) * circ;

  return `
    <div class="ring-wrap" style="width:${size}px;height:${size}px">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="transform:rotate(-90deg)">
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--bg-subtle)" stroke-width="${stroke}" />
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}"
          stroke-linecap="round" stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"
          style="transition: stroke-dashoffset 0.35s ease" />
      </svg>
      <div class="ring-center">
        <div class="ring-time">${esc(timeText)}</div>
        ${label ? `<div class="ring-label">${esc(label)}</div>` : ''}
      </div>
    </div>
  `;
}

/**
 * Interactive SVG bar or line chart with dynamic hover tooltip.
 * items: [{ label, value, tooltip }]
 */
export function mountCartesianChart(container, items, { type = 'bar', color = 'var(--accent)', unit = '', height = 220, yMax = null } = {}) {
  if (!container) return;
  if (!items.length) {
    container.innerHTML = `<div class="empty-state">No data for this period yet.</div>`;
    return;
  }

  const width = Math.max(520, container.clientWidth || 640);
  const padL = 38;
  const padR = 14;
  const padT = 16;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const maxVal = yMax ?? Math.max(10, ...items.map((i) => i.value)) * 1.15;

  const yTicks = [0, 0.5, 1].map((t) => ({
    val: Math.round(maxVal * t),
    y: padT + plotH * (1 - t),
  }));

  const stepX = plotW / items.length;
  const barW = Math.max(4, Math.min(26, stepX * 0.62));

  let svgSeries = '';
  const points = [];

  items.forEach((item, idx) => {
    const cx = padL + stepX * idx + stepX / 2;
    const h = Math.max(0, (item.value / maxVal) * plotH);
    const y = padT + plotH - h;
    points.push({ cx, y, item, idx });

    if (type === 'bar') {
      svgSeries += `
        <rect class="chart-bar" data-idx="${idx}"
          x="${(cx - barW / 2).toFixed(1)}" y="${y.toFixed(1)}"
          width="${barW.toFixed(1)}" height="${Math.max(2, h).toFixed(1)}"
          rx="4" fill="${item.value > 0 ? color : 'var(--border)'}"
          opacity="${item.value > 0 ? '0.9' : '0.45'}"
          style="cursor:pointer;transition:opacity .15s" />
      `;
    }
  });

  if (type === 'line') {
    const pathD = points
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.cx.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(' ');
    const areaD = `${pathD} L ${points[points.length - 1].cx.toFixed(1)} ${padT + plotH} L ${points[0].cx.toFixed(1)} ${padT + plotH} Z`;
    svgSeries += `
      <path d="${areaD}" fill="${color}" opacity="0.12" />
      <path d="${pathD}" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
    `;
    for (const pt of points) {
      svgSeries += `
        <circle class="chart-bar" data-idx="${pt.idx}"
          cx="${pt.cx.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${pt.item.value > 0 ? 4.2 : 2.5}"
          fill="${pt.item.value > 0 ? color : 'var(--border)'}" stroke="var(--surface)" stroke-width="1.5"
          style="cursor:pointer" />
      `;
    }
  }

  const labelStep = items.length > 16 ? Math.ceil(items.length / 8) : 1;
  const xLabels = points
    .filter((_, i) => i % labelStep === 0)
    .map(
      (pt) => `<text x="${pt.cx.toFixed(1)}" y="${height - 8}" text-anchor="middle" font-size="11" fill="var(--ink-muted)">${esc(pt.item.label)}</text>`
    )
    .join('');

  const gridLines = yTicks
    .map(
      (t) => `
      <line x1="${padL}" y1="${t.y.toFixed(1)}" x2="${width - padR}" y2="${t.y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3 3" />
      <text x="${padL - 7}" y="${(t.y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="var(--ink-muted)">${t.val}${esc(unit)}</text>
    `
    )
    .join('');

  container.innerHTML = `
    <div class="chart-wrap">
      <div class="chart-tooltip"></div>
      <svg viewBox="0 0 ${width} ${height}" width="100%" height="${height}" style="overflow:visible;display:block">
        ${gridLines}
        ${svgSeries}
        ${xLabels}
      </svg>
    </div>
  `;

  const tooltip = container.querySelector('.chart-tooltip');
  const wrap = container.querySelector('.chart-wrap');
  container.querySelectorAll('.chart-bar').forEach((node) => {
    node.addEventListener('mouseenter', (e) => {
      const idx = Number(node.dataset.idx);
      const item = items[idx];
      if (!item) return;
      tooltip.textContent = item.tooltip || `${item.label}: ${item.value}${unit}`;
      tooltip.style.opacity = '1';
      const rect = wrap.getBoundingClientRect();
      const targetRect = e.target.getBoundingClientRect();
      tooltip.style.left = `${Math.max(4, targetRect.left - rect.left - 24)}px`;
      tooltip.style.top = `${Math.max(0, targetRect.top - rect.top - 34)}px`;
    });
    node.addEventListener('mouseleave', () => {
      tooltip.style.opacity = '0';
    });
  });
}

export function renderHeatmapHTML(cells) {
  return `
    <div class="heatmap-grid" title="Daily coding activity">
      ${cells
        .map((c) => {
          const level = c.count === 0 ? 0 : c.count === 1 ? 1 : c.count === 2 ? 2 : c.count <= 4 ? 3 : 4;
          return `<div class="heat-cell ${level ? `heat-${level}` : ''}" title="${esc(c.date)}: ${c.count} solved"></div>`;
        })
        .join('')}
    </div>
  `;
}
