import { mountCartesianChart } from '../lib/charts.js';
import { store } from '../lib/storage.js';
import { esc, formatHoursMinutes, formatMonthTitle, getDaysInMonth } from '../lib/utils.js';

let statsYear = new Date().getFullYear();
let statsMonth = new Date().getMonth();
let studyChartType = 'bar';

export function renderStatsPage() {
  const { study_sessions, tasks, attendance_records, subjects } = store.data;
  const monthPrefix = `${statsYear}-${String(statsMonth + 1).padStart(2, '0')}`;
  const days = getDaysInMonth(statsYear, statsMonth);

  const monthSessions = study_sessions.filter((s) => s.date.startsWith(monthPrefix));
  const totalSec = monthSessions.reduce((acc, s) => acc + s.duration_seconds, 0);

  const secsByDay = {};
  for (const s of monthSessions) {
    secsByDay[s.date] = (secsByDay[s.date] || 0) + s.duration_seconds;
  }

  let bestDay = null;
  let bestSec = 0;
  for (const [d, sec] of Object.entries(secsByDay)) {
    if (sec > bestSec) {
      bestSec = sec;
      bestDay = d;
    }
  }

  const avgPerDaySec = days.length ? totalSec / days.length : 0;

  const monthAtt = attendance_records.filter((r) => r.date.startsWith(monthPrefix));
  const attPresent = monthAtt.filter((r) => r.status === 'present').length;
  const attAbsent = monthAtt.filter((r) => r.status === 'absent').length;
  const attTotal = attPresent + attAbsent;
  const attPct = attTotal > 0 ? (attPresent / attTotal) * 100 : null;

  // Subject study breakdown
  const subMap = Object.fromEntries(subjects.map((s) => [s.id, s]));
  const secsBySub = {};
  for (const s of monthSessions) {
    const key = s.subject_id || '_general';
    secsBySub[key] = (secsBySub[key] || 0) + s.duration_seconds;
  }
  const subBreakdown = Object.entries(secsBySub).sort((a, b) => b[1] - a[1]);

  return `
    <div class="page-header animate-in">
      <div>
        <h1 class="page-title">Monthly Stats</h1>
        <p class="page-subtitle">Study hours trend, daily task completion, and monthly totals</p>
      </div>
      <div class="row">
        <button class="btn btn-sm" id="stats-prev-month">← Prev</button>
        <strong class="serif" style="min-width:140px;text-align:center">${esc(formatMonthTitle(statsYear, statsMonth))}</strong>
        <button class="btn btn-sm" id="stats-next-month">Next →</button>
      </div>
    </div>

    <div class="grid-4 animate-in stagger-1" style="margin-bottom:20px">
      <div class="kpi-card">
        <div class="kpi-label">Total Study Time</div>
        <div class="kpi-value">${esc(formatHoursMinutes(totalSec))}</div>
        <div class="kpi-sub">${monthSessions.length} session${monthSessions.length === 1 ? '' : 's'}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Best Day</div>
        <div class="kpi-value">${bestDay ? esc(formatHoursMinutes(bestSec)) : '—'}</div>
        <div class="kpi-sub">${bestDay ? esc(bestDay) : 'No sessions logged'}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Daily Average</div>
        <div class="kpi-value">${esc(formatHoursMinutes(avgPerDaySec))}</div>
        <div class="kpi-sub">Across ${days.length} days</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Month Attendance</div>
        <div class="kpi-value" ${attPct !== null ? `data-count-to="${attPct.toFixed(1)}" data-decimals="1" data-suffix="%"` : ''}>
          ${attPct === null ? '—' : `${attPct.toFixed(1)}%`}
        </div>
        <div class="kpi-sub">${attPresent}/${attTotal} classes attended</div>
      </div>
    </div>

    <div class="stack">
      <section class="card animate-in stagger-2">
        <div class="card-header">
          <div>
            <h2 class="card-title">📈 Daily Study Minutes</h2>
            <p class="page-subtitle">Minutes studied each day in ${esc(formatMonthTitle(statsYear, statsMonth))}</p>
          </div>
          <div class="pill-group">
            <button class="pill-btn ${studyChartType === 'bar' ? 'active' : ''}" data-chart-type="bar" style="padding:4px 10px;font-size:12px">Bar</button>
            <button class="pill-btn ${studyChartType === 'line' ? 'active' : ''}" data-chart-type="line" style="padding:4px 10px;font-size:12px">Line</button>
          </div>
        </div>
        <div id="chart-study-minutes"></div>
      </section>

      <div class="grid-2">
        <section class="card animate-in stagger-3">
          <div class="card-header">
            <div>
              <h2 class="card-title">✅ Daily Task Completion</h2>
              <p class="page-subtitle">Completed share (%) per day</p>
            </div>
          </div>
          <div id="chart-task-completion"></div>
        </section>

        <section class="card animate-in stagger-4">
          <div class="card-header">
            <h2 class="card-title">📚 Study Time by Subject</h2>
          </div>
          ${
            !subBreakdown.length
              ? `<div class="empty-state">Start the timer with a tagged subject to see subject distribution.</div>`
              : `<div class="stack" style="gap:10px">
                  ${subBreakdown
                    .map(([id, sec]) => {
                      const sub = subMap[id];
                      const share = totalSec > 0 ? Math.round((sec / totalSec) * 100) : 0;
                      return `
                        <div>
                          <div class="row" style="justify-content:space-between;margin-bottom:4px">
                            <span style="font-weight:600;font-size:13.5px">${sub ? `${esc(sub.emoji)} ${esc(sub.name)}` : '📖 General Study'}</span>
                            <span class="mono" style="font-size:12.5px">${esc(formatHoursMinutes(sec))} (${share}%)</span>
                          </div>
                          <div class="progress-track">
                            <div class="progress-fill" style="width:${share}%;background:${sub?.color || 'var(--accent)'}"></div>
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>`
          }
        </section>
      </div>
    </div>
  `;
}

export function bindStatsEvents(root) {
  const { study_sessions, tasks } = store.data;
  const monthPrefix = `${statsYear}-${String(statsMonth + 1).padStart(2, '0')}`;
  const days = getDaysInMonth(statsYear, statsMonth);

  const studyItems = days.map((iso) => {
    const mins = Math.round(
      study_sessions
        .filter((s) => s.date === iso)
        .reduce((acc, s) => acc + s.duration_seconds, 0) / 60
    );
    return {
      label: String(Number(iso.slice(-2))),
      value: mins,
      tooltip: `${iso}: ${mins} min`,
    };
  });

  mountCartesianChart(root.querySelector('#chart-study-minutes'), studyItems, {
    type: studyChartType,
    color: 'var(--accent)',
    unit: 'm',
    height: 220,
  });

  const taskItems = days.map((iso) => {
    const dayTasks = tasks.filter((t) => t.date === iso);
    const done = dayTasks.filter((t) => t.done).length;
    const pct = dayTasks.length ? Math.round((done / dayTasks.length) * 100) : 0;
    return {
      label: String(Number(iso.slice(-2))),
      value: pct,
      tooltip: dayTasks.length ? `${iso}: ${done}/${dayTasks.length} (${pct}%)` : `${iso}: no tasks`,
    };
  });

  mountCartesianChart(root.querySelector('#chart-task-completion'), taskItems, {
    type: 'bar',
    color: 'var(--indigo)',
    unit: '%',
    height: 200,
    yMax: 100,
  });

  root.querySelector('#stats-prev-month')?.addEventListener('click', () => {
    statsMonth -= 1;
    if (statsMonth < 0) {
      statsMonth = 11;
      statsYear -= 1;
    }
    store.notify();
  });

  root.querySelector('#stats-next-month')?.addEventListener('click', () => {
    statsMonth += 1;
    if (statsMonth > 11) {
      statsMonth = 0;
      statsYear += 1;
    }
    store.notify();
  });

  root.querySelectorAll('[data-chart-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      studyChartType = btn.dataset.chartType;
      store.notify();
    });
  });
}
