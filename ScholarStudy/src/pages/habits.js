import { mountCartesianChart } from '../lib/charts.js';
import { APPS_SCRIPT_TEMPLATE, pullFromGoogleSheet, pushHabitEventToCloud } from '../lib/habit-sync.js';
import { icons } from '../lib/icons.js';
import { HABIT_SHEET_DEFAULT_URL, store } from '../lib/storage.js';
import {
  computeHabitMonthStats,
  computeHabitYearStats,
  esc,
  formatMonthTitle,
  HABIT_AREAS,
  parseISO,
  showToast,
  todayISO,
} from '../lib/utils.js';

let habitYear = new Date().getFullYear();
let habitMonth = new Date().getMonth();
let habitTab = 'grid'; // 'grid' | 'today' | 'year' | 'guide'
let habitGraphScope = 'week'; // 'week' | 'month'
let habitGraphType = 'line'; // 'line' | 'bar'
let syncingNow = false;
let syncPollTimer = null;

function gradeBadgeClass(tone) {
  if (tone === 'indigo') return 'badge-indigo';
  if (tone === 'sage') return 'badge-sage';
  if (tone === 'amber') return 'badge-amber';
  if (tone === 'coral') return 'badge-coral';
  return '';
}

export function renderHabitsPage() {
  const { habits, habit_logs, habit_sync } = store.data;
  const today = todayISO();
  const monthStats = computeHabitMonthStats(habits, habit_logs, habitYear, habitMonth, today);
  const syncCfg = habit_sync || {};
  const todayPulse = monthStats.dailyPulse[today] || {
    count: habits.reduce((acc, h) => acc + (habit_logs?.[today]?.[h.id] ? 1 : 0), 0),
  };

  return `
    <div class="page-header animate-in">
      <div>
        <h1 class="page-title">Habit Tracker</h1>
        <p class="page-subtitle">Mind (20%) · Body (20%) · Career (50%) · AI (10%) — tick daily, hit 5+ for a green day</p>
      </div>
      <div class="row">
        <span class="live-sync-pill" title="${esc(syncCfg.lastSyncStatus || 'Cross-tab live sync active')}">
          <span class="live-dot ${syncingNow ? 'syncing' : ''}"></span>
          <span>${syncingNow ? 'Syncing…' : syncCfg.webhookUrl ? 'Live Sync · Sheet + Tabs' : 'Live Sync · Cross-Tab'}</span>
        </span>
        <button class="btn btn-sm" id="btn-habit-sync-now" ${syncingNow ? 'disabled' : ''}>
          ${icons.cloudSync} Sync Sheet
        </button>
        <button class="btn btn-sm" id="btn-habit-sync-settings">${icons.settings} Sync Setup</button>
        <button class="btn btn-primary" id="btn-open-write-habit">${icons.plus} Write Habit</button>
      </div>
    </div>

    <!-- Overall & 4 Areas Scoreboard -->
    <div class="habit-scoreboard animate-in stagger-1">
      <section class="card habit-overall-card">
        <div class="kpi-label">${esc(formatMonthTitle(habitYear, habitMonth))} · Overall Score</div>
        <div class="row" style="justify-content:space-between;align-items:baseline;margin-top:8px">
          <div class="mono" style="font-size:34px;font-weight:700" data-count-to="${monthStats.overallScore.toFixed(0)}" data-decimals="0" data-suffix="%">
            ${monthStats.overallScore.toFixed(0)}%
          </div>
          <span class="badge ${gradeBadgeClass(monthStats.overallGrade.tone)}">${esc(monthStats.overallGrade.label)}</span>
        </div>
        <div class="progress-track" style="margin:10px 0 8px">
          <div class="progress-fill" style="width:${Math.min(100, monthStats.overallScore)}%"></div>
        </div>
        <div class="row" style="justify-content:space-between;font-size:12.5px;color:var(--ink-muted)">
          <span>🟢 <strong>${monthStats.greenDays}</strong> green day${monthStats.greenDays === 1 ? '' : 's'} (5+ habits)</span>
          <span>Today: <strong class="mono">${todayPulse.count}/${habits.length}</strong></span>
        </div>
      </section>

      <div class="habit-areas-grid">
        ${HABIT_AREAS.map((area) => {
          const res = monthStats.areaResults[area.key] || { score: 0, grade: { label: 'NOT STARTED', tone: 'neutral' } };
          return `
            <article class="card habit-area-card" style="padding:14px">
              <div class="row" style="justify-content:space-between;margin-bottom:6px">
                <strong style="font-size:13px;letter-spacing:0.04em">${esc(area.label)} <span style="color:var(--ink-muted);font-weight:500">(${area.weight}%)</span></strong>
                <span class="mono" style="font-weight:700;font-size:16px">${res.score.toFixed(0)}%</span>
              </div>
              <div class="progress-track" style="margin-bottom:8px;height:7px">
                <div class="progress-fill" style="width:${Math.min(100, res.score)}%;background:${area.color}"></div>
              </div>
              <span class="badge ${gradeBadgeClass(res.grade.tone)}" style="font-size:10.5px">${esc(res.grade.label)}</span>
            </article>
          `;
        }).join('')}
      </div>
    </div>

    <!-- Week by Week Strip -->
    <div class="habit-weeks-strip animate-in stagger-2">
      ${monthStats.weekStats
        .map(
          (wk) => `
        <div class="habit-week-pill">
          <div class="row" style="justify-content:space-between;margin-bottom:4px">
            <strong style="font-size:12px">${esc(wk.label)}</strong>
            <span class="mono" style="font-weight:700;font-size:13px">${wk.score.toFixed(0)}%</span>
          </div>
          <div style="font-size:11px;color:var(--ink-muted);margin-bottom:6px">${esc(wk.rangeLabel)}</div>
          <span class="badge ${gradeBadgeClass(wk.grade.tone)}" style="font-size:10px">${esc(wk.grade.label)}</span>
        </div>
      `
        )
        .join('')}
    </div>

    <!-- Improvement Graph (Weekly or Monthly) -->
    ${(() => {
      let deltaText = '';
      let deltaTone = '';
      if (habitGraphScope === 'week') {
        const activeWks = monthStats.weekStats.filter((w) => w.grade.label !== 'NOT STARTED');
        if (activeWks.length >= 2) {
          const prev = activeWks[activeWks.length - 2];
          const curr = activeWks[activeWks.length - 1];
          const diff = Math.round(curr.score - prev.score);
          deltaText = `${diff >= 0 ? '+' : ''}${diff}% vs ${prev.label}`;
          deltaTone = diff > 0 ? 'badge-sage' : diff < 0 ? 'badge-coral' : '';
        }
      } else {
        const yStats = computeHabitYearStats(habits, habit_logs, habitYear, today);
        const started = yStats.months.filter((m) => m.started);
        if (started.length >= 2) {
          const prev = started[started.length - 2];
          const curr = started[started.length - 1];
          const diff = Math.round(curr.score - prev.score);
          deltaText = `${diff >= 0 ? '+' : ''}${diff}% vs ${prev.monthName.slice(0, 3)}`;
          deltaTone = diff > 0 ? 'badge-sage' : diff < 0 ? 'badge-coral' : '';
        }
      }
      return `
        <section class="card animate-in stagger-2" style="margin-top:16px">
          <div class="card-header" style="margin-bottom:10px">
            <div>
              <h2 class="card-title">📈 Habit Improvement Graph</h2>
              <p class="page-subtitle">
                ${
                  habitGraphScope === 'week'
                    ? `Week-by-week score progression in ${esc(formatMonthTitle(habitYear, habitMonth))}`
                    : `Month-by-month score progression across ${habitYear}`
                }
              </p>
            </div>
            <div class="row" style="gap:8px">
              ${deltaText ? `<span class="badge ${deltaTone} tabular">${esc(deltaText)}</span>` : ''}
              <div class="pill-group">
                <button class="pill-btn ${habitGraphScope === 'week' ? 'active' : ''}" data-hgraph-scope="week" style="padding:4px 10px;font-size:12px">Every Week</button>
                <button class="pill-btn ${habitGraphScope === 'month' ? 'active' : ''}" data-hgraph-scope="month" style="padding:4px 10px;font-size:12px">Every Month</button>
              </div>
              <div class="pill-group">
                <button class="pill-btn ${habitGraphType === 'line' ? 'active' : ''}" data-hgraph-type="line" style="padding:4px 9px;font-size:12px">Line</button>
                <button class="pill-btn ${habitGraphType === 'bar' ? 'active' : ''}" data-hgraph-type="bar" style="padding:4px 9px;font-size:12px">Bar</button>
              </div>
            </div>
          </div>
          <div id="habit-improvement-chart"></div>
        </section>
      `;
    })()}

    <!-- Controls & View Tabs -->
    <div class="row animate-in stagger-2" style="justify-content:space-between;margin:18px 0 16px">
      <div class="pill-group">
        <button class="pill-btn ${habitTab === 'grid' ? 'active' : ''}" data-habit-tab="grid">Month Habit Grid</button>
        <button class="pill-btn ${habitTab === 'today' ? 'active' : ''}" data-habit-tab="today">Today & Write Notes</button>
        <button class="pill-btn ${habitTab === 'year' ? 'active' : ''}" data-habit-tab="year">${habitYear} Year View</button>
        <button class="pill-btn ${habitTab === 'guide' ? 'active' : ''}" data-habit-tab="guide">Scoring & Sheet Guide</button>
      </div>

      <div class="row" style="gap:6px">
        <button class="btn btn-sm" id="hab-prev-month">← Prev</button>
        <strong class="serif" style="min-width:132px;text-align:center">${esc(formatMonthTitle(habitYear, habitMonth))}</strong>
        <button class="btn btn-sm" id="hab-next-month">Next →</button>
      </div>
    </div>

    ${
      habitTab === 'grid'
        ? renderMonthGridTab(habits, habit_logs, monthStats, today)
        : habitTab === 'today'
        ? renderTodayWriteTab(habits, habit_logs, today)
        : habitTab === 'year'
        ? renderYearViewTab(habits, habit_logs, today)
        : renderGuideTab(syncCfg)
    }
  `;
}

function renderMonthGridTab(habits, habitLogs, monthStats, today) {
  const { days, dailyPulse } = monthStats;

  return `
    <section class="card animate-in stagger-3" style="padding:16px">
      <div class="card-header" style="margin-bottom:10px">
        <div>
          <h2 class="card-title">📅 Daily Habits Matrix — Click any cell to toggle ●</h2>
          <p class="page-subtitle">5 or more habits ticked in a day turns that date green in Daily Pulse</p>
        </div>
        <span class="badge mono">${habits.length} habits tracked</span>
      </div>

      <div class="habit-matrix-scroll">
        <table class="habit-matrix">
          <thead>
            <tr>
              <th class="habit-sticky-col" style="text-align:left">DAILY HABITS</th>
              ${days
                .map((iso) => {
                  const dNum = Number(iso.slice(-2));
                  const wd = parseISO(iso).toLocaleDateString('en-US', { weekday: 'narrow' });
                  const isToday = iso === today;
                  return `<th class="${isToday ? 'is-today' : ''}">
                    <div>${dNum}</div>
                    <div style="font-weight:500;font-size:10px;color:var(--ink-faint)">${wd}</div>
                  </th>`;
                })
                .join('')}
              <th style="min-width:56px">Total</th>
            </tr>
            <tr class="habit-pulse-row">
              <th class="habit-sticky-col" style="text-align:left;font-size:11px;color:var(--ink-muted)">DAILY PULSE (5+ 🟢)</th>
              ${days
                .map((iso) => {
                  const p = dailyPulse[iso] || { count: 0, green: false };
                  return `<td>
                    <div class="pulse-pill ${p.green ? 'green' : p.count > 0 ? 'partial' : ''}" title="${esc(iso)}: ${p.count} habits">
                      ${p.count || '·'}
                    </div>
                  </td>`;
                })
                .join('')}
              <td class="mono" style="text-align:center;font-size:11.5px;font-weight:700">${monthStats.greenDays}d</td>
            </tr>
          </thead>
          <tbody>
            ${HABIT_AREAS.map((area) => {
              const areaHabits = habits.filter((h) => h.area === area.key);
              const areaRes = monthStats.areaResults[area.key];
              return `
                <tr class="habit-area-divider">
                  <td class="habit-sticky-col">
                    <div class="row" style="justify-content:space-between;padding:4px 0">
                      <div class="row" style="gap:7px">
                        <span style="width:9px;height:9px;border-radius:50%;background:${area.color};display:inline-block;flex-shrink:0"></span>
                        <strong style="font-size:12px;letter-spacing:0.06em">${esc(area.label)} (${area.weight}%)</strong>
                      </div>
                      <span class="mono" style="font-size:12px;font-weight:700">${areaRes ? areaRes.score.toFixed(0) : 0}%</span>
                    </div>
                  </td>
                  <td colspan="${days.length + 1}" style="text-align:left;padding:4px 10px;font-size:11.5px;color:var(--ink-muted);background:var(--bg-subtle);border-radius:0 8px 8px 0">
                    ${esc(area.subtitle)}
                  </td>
                </tr>
                ${
                  !areaHabits.length
                    ? `<tr><td class="habit-sticky-col" colspan="${days.length + 2}" style="color:var(--ink-faint);font-size:12.5px;padding:8px 10px">No habits in ${esc(area.label)} yet — click Write Habit to add one.</td></tr>`
                    : areaHabits
                        .map((h) => {
                          let monthCount = 0;
                          for (const iso of days) {
                            if (habitLogs[iso]?.[h.id]) monthCount += 1;
                          }
                          return `
                            <tr>
                              <td class="habit-sticky-col">
                                <div class="habit-name-cell">
                                  <div style="min-width:0">
                                    <div class="habit-name-text" title="${esc(h.note || h.name)}">${esc(h.name)}</div>
                                    <div style="font-size:10.5px;color:var(--ink-faint)">
                                      Target: ${h.target}/${h.frequency === 'monthly' ? 'mo' : 'wk'}${h.allow_over_100 ? ' · >100% ok' : ''}
                                    </div>
                                  </div>
                                  <div class="habit-row-actions">
                                    <button class="btn btn-ghost btn-icon btn-sm" data-edit-habit="${esc(h.id)}" title="Edit habit" style="padding:3px 5px">✏️</button>
                                    <button class="btn btn-ghost btn-icon btn-sm" data-del-habit="${esc(h.id)}" title="Delete habit" style="padding:3px 5px">${icons.trash}</button>
                                  </div>
                                </div>
                              </td>
                              ${days
                                .map((iso) => {
                                  const checked = Boolean(habitLogs[iso]?.[h.id]);
                                  const isToday = iso === today;
                                  return `
                                    <td class="${isToday ? 'is-today' : ''}">
                                      <button type="button"
                                        class="habit-dot-btn ${checked ? 'checked' : ''}"
                                        style="${checked ? `background:${area.color};border-color:${area.color}` : ''}"
                                        data-toggle-habit="${esc(h.id)}"
                                        data-habit-date="${iso}"
                                        title="${esc(h.name)} · ${iso}">
                                        ${checked ? '●' : ''}
                                      </button>
                                    </td>
                                  `;
                                })
                                .join('')}
                              <td class="mono" style="text-align:center;font-weight:700;font-size:12px">${monthCount}</td>
                            </tr>
                          `;
                        })
                        .join('')
                }
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderTodayWriteTab(habits, habitLogs, today) {
  const todayLogs = habitLogs[today] || {};
  const todayCount = habits.reduce((acc, h) => acc + (todayLogs[h.id] ? 1 : 0), 0);
  const todayNote = store.data.habit_notes?.[today] || '';

  return `
    <div class="grid-dashboard animate-in stagger-3">
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">✅ Today’s Habits (${esc(today)})</h2>
            <p class="page-subtitle">Tap to log 1 / ● for today — reach 5+ habits to turn today green</p>
          </div>
          <span class="badge ${todayCount >= 5 ? 'badge-sage' : 'badge-amber'} tabular">
            ${todayCount}/${habits.length} ${todayCount >= 5 ? '🟢 Green Day!' : `(need ${Math.max(0, 5 - todayCount)} more)`}
          </span>
        </div>

        <div class="stack" style="gap:14px">
          ${HABIT_AREAS.map((area) => {
            const areaHabits = habits.filter((h) => h.area === area.key);
            if (!areaHabits.length) return '';
            return `
              <div>
                <div class="row" style="gap:6px;margin-bottom:8px">
                  <span style="width:9px;height:9px;border-radius:50%;background:${area.color}"></span>
                  <strong style="font-size:12.5px;letter-spacing:0.04em">${esc(area.label)} (${area.weight}%)</strong>
                </div>
                <div class="stack" style="gap:8px">
                  ${areaHabits
                    .map((h) => {
                      const done = Boolean(todayLogs[h.id]);
                      return `
                        <button type="button" class="list-item" style="text-align:left;width:100%;${done ? 'border-color:var(--accent);background:var(--accent-soft)' : ''}"
                          data-toggle-habit="${esc(h.id)}" data-habit-date="${today}">
                          <div class="row" style="gap:10px">
                            <span class="habit-dot-btn ${done ? 'checked' : ''}" style="${done ? `background:${area.color};border-color:${area.color}` : ''}">${done ? '●' : ''}</span>
                            <div>
                              <strong style="font-size:14px">${esc(h.name)}</strong>
                              ${h.note ? `<div style="font-size:12px;color:var(--ink-muted)">${esc(h.note)}</div>` : ''}
                            </div>
                          </div>
                          <span class="badge mono">${h.target}/${h.frequency === 'monthly' ? 'mo' : 'wk'}</span>
                        </button>
                      `;
                    })
                    .join('')}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <div class="stack">
        <section class="card">
          <div class="card-header">
            <h2 class="card-title">✍️ Write Custom Habit</h2>
          </div>
          <form id="inline-write-habit-form" class="stack" style="gap:10px">
            <div>
              <label class="label">Habit Name</label>
              <input class="input" id="hw-name" type="text" placeholder="e.g. Solve 2 LeetCode Problems, Meditate 10m" required />
            </div>
            <div style="display:grid;grid-template-columns:1.25fr 1fr 0.85fr;gap:8px">
              <div>
                <label class="label">Area</label>
                <select class="select" id="hw-area" style="white-space:nowrap">
                  <option value="Mind">Mind (20%)</option>
                  <option value="Body">Body (20%)</option>
                  <option value="Career" selected>Career (50%)</option>
                  <option value="AI">AI (10%)</option>
                </select>
              </div>
              <div>
                <label class="label">Frequency</label>
                <select class="select" id="hw-freq">
                  <option value="weekly" selected>Per Week</option>
                  <option value="monthly">Per Month</option>
                </select>
              </div>
              <div>
                <label class="label">Target Days</label>
                <input class="input mono" id="hw-target" type="number" min="1" max="31" value="5" required />
              </div>
            </div>
            <div>
              <label class="label">Note / Cue (Optional)</label>
              <input class="input" id="hw-note" type="text" placeholder="When or how you'll do this habit..." />
            </div>
            <label class="row" style="font-size:13px;cursor:pointer">
              <input type="checkbox" id="hw-over100" checked />
              <span>Allow extra days to push score past 100%</span>
            </label>
            <button class="btn btn-primary" type="submit">${icons.plus} Add Habit to Tracker</button>
          </form>
        </section>

        <section class="card">
          <div class="card-header">
            <h2 class="card-title">📝 Daily Habit Reflection (${esc(today)})</h2>
          </div>
          <form id="habit-note-form" class="stack" style="gap:10px">
            <textarea class="textarea" id="habit-daily-note" rows="4" placeholder="Write how today's habits went, blockers, or tomorrow's focus...">${esc(todayNote)}</textarea>
            <button class="btn" type="submit">Save Daily Note</button>
          </form>
        </section>
      </div>
    </div>
  `;
}

function renderYearViewTab(habits, habitLogs, today) {
  const yearStats = computeHabitYearStats(habits, habitLogs, habitYear, today);

  return `
    <div class="stack animate-in stagger-3">
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">🏆 ${habitYear} Year View — Annual Average</h2>
            <p class="page-subtitle">Average of started months across Mind, Body, Career & AI</p>
          </div>
          <div class="row">
            <span class="badge badge-sage tabular">🟢 ${yearStats.totalGreenDays} green days in ${habitYear}</span>
            <span class="badge ${gradeBadgeClass(yearStats.yearGrade.tone)}">${esc(yearStats.yearGrade.label)}</span>
            <strong class="mono" style="font-size:24px">${yearStats.yearScore.toFixed(0)}%</strong>
          </div>
        </div>
      </section>

      <div class="grid-3">
        ${yearStats.months
          .map(
            (m) => `
          <article class="card" style="cursor:pointer" data-jump-month="${m.monthIndex}">
            <div class="card-header" style="margin-bottom:8px">
              <strong>${esc(m.monthName)}</strong>
              <span class="badge ${gradeBadgeClass(m.grade.tone)}" style="font-size:10.5px">${esc(m.grade.label)}</span>
            </div>
            <div class="row" style="justify-content:space-between;align-items:baseline;margin-bottom:8px">
              <div class="mono" style="font-size:24px;font-weight:700">${m.score.toFixed(0)}%</div>
              <span style="font-size:12px;color:var(--ink-muted)">🟢 ${m.greenDays} green days</span>
            </div>
            <div class="progress-track" style="margin-bottom:10px">
              <div class="progress-fill" style="width:${Math.min(100, m.score)}%"></div>
            </div>
            <div class="row" style="justify-content:space-between;font-size:11.5px;color:var(--ink-muted)">
              <span>Mind ${m.areaResults.Mind?.score.toFixed(0) ?? 0}%</span>
              <span>Body ${m.areaResults.Body?.score.toFixed(0) ?? 0}%</span>
              <span>Career ${m.areaResults.Career?.score.toFixed(0) ?? 0}%</span>
              <span>AI ${m.areaResults.AI?.score.toFixed(0) ?? 0}%</span>
            </div>
          </article>
        `
          )
          .join('')}
      </div>
    </div>
  `;
}

function renderGuideTab(syncCfg) {
  return `
    <div class="grid-2 animate-in stagger-3">
      <section class="card stack" style="gap:12px">
        <h2 class="card-title">📖 Weekly Targets & Scoring (From Your Sheet)</h2>
        <div class="list-item"><div><strong>MIND (20%)</strong><div style="font-size:12.5px;color:var(--ink-muted)">20-min Walk, Attention - Matiks, Reading · all 7 days (caps at 100%)</div></div></div>
        <div class="list-item"><div><strong>BODY (20%)</strong><div style="font-size:12.5px;color:var(--ink-muted)">Fitness (3d), Sleep (5d), Food (5d) · extra days go past 100%</div></div></div>
        <div class="list-item"><div><strong>CAREER (50%)</strong><div style="font-size:12.5px;color:var(--ink-muted)">Depth (5d) & Breadth (2d) · extra days go past 100%</div></div></div>
        <div class="list-item"><div><strong>AI (10%)</strong><div style="font-size:12.5px;color:var(--ink-muted)">Try new AI tools & add 1+ to your long-term AI Arsenal (1 tick/month)</div></div></div>
      </section>

      <section class="card stack" style="gap:10px">
        <h2 class="card-title">🏅 Grade Scale & Live Google Sheet Link</h2>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <span class="badge badge-indigo">SUPERHUMAN ≥150%</span>
          <span class="badge badge-sage">OVERACHIEVER 101–149%</span>
          <span class="badge badge-sage">TARGET ACHIEVED 100%</span>
          <span class="badge badge-sage">STRONG 75–99%</span>
          <span class="badge badge-amber">ON TRACK &lt;75%</span>
          <span class="badge badge-coral">YOU NEED TO WORK HARD</span>
        </div>
        <p style="font-size:13px;color:var(--ink-muted);margin:4px 0">
          Linked Google Sheet:
          <a href="${esc(syncCfg.sheetUrl || HABIT_SHEET_DEFAULT_URL)}" target="_blank" rel="noopener noreferrer" style="color:var(--accent);text-decoration:underline">Open Source Google Sheet ${icons.external}</a>
        </p>
        <div class="row">
          <button class="btn btn-sm btn-primary" id="guide-open-sync">Configure 2-Way Sheet Live Sync</button>
        </div>
      </section>
    </div>
  `;
}

export function bindHabitsEvents(root) {
  const { habits, habit_logs } = store.data;
  const today = todayISO();

  const chartEl = root.querySelector('#habit-improvement-chart');
  if (chartEl) {
    let items = [];
    if (habitGraphScope === 'week') {
      const mStats = computeHabitMonthStats(habits, habit_logs, habitYear, habitMonth, today);
      items = mStats.weekStats.map((wk) => ({
        label: `${wk.label.replace('WEEK ', 'W')} (${wk.rangeLabel})`,
        value: Math.round(wk.score),
        tooltip: `${wk.label} (${wk.rangeLabel}): ${wk.score.toFixed(0)}% · ${wk.grade.label}`,
      }));
    } else {
      const yStats = computeHabitYearStats(habits, habit_logs, habitYear, today);
      items = yStats.months.map((m) => ({
        label: m.monthName.slice(0, 3),
        value: Math.round(m.score),
        tooltip: `${m.monthName} ${habitYear}: ${m.score.toFixed(0)}% · ${m.greenDays} green days`,
      }));
    }
    const maxScore = Math.max(100, ...items.map((i) => i.value));
    mountCartesianChart(chartEl, items, {
      type: habitGraphType,
      color: 'var(--accent)',
      unit: '%',
      height: 195,
      yMax: Math.ceil(maxScore / 25) * 25,
    });
  }

  root.querySelectorAll('[data-hgraph-scope]').forEach((btn) => {
    btn.addEventListener('click', () => {
      habitGraphScope = btn.dataset.hgraphScope;
      store.notify();
    });
  });

  root.querySelectorAll('[data-hgraph-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      habitGraphType = btn.dataset.hgraphType;
      store.notify();
    });
  });

  root.querySelectorAll('[data-habit-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      habitTab = btn.dataset.habitTab;
      store.notify();
    });
  });

  root.querySelector('#hab-prev-month')?.addEventListener('click', () => {
    habitMonth -= 1;
    if (habitMonth < 0) {
      habitMonth = 11;
      habitYear -= 1;
    }
    store.notify();
  });

  root.querySelector('#hab-next-month')?.addEventListener('click', () => {
    habitMonth += 1;
    if (habitMonth > 11) {
      habitMonth = 0;
      habitYear += 1;
    }
    store.notify();
  });

  root.querySelectorAll('[data-jump-month]').forEach((card) => {
    card.addEventListener('click', () => {
      habitMonth = Number(card.dataset.jumpMonth);
      habitTab = 'grid';
      store.notify();
    });
  });

  root.querySelectorAll('[data-toggle-habit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.toggleHabit;
      const date = btn.dataset.habitDate;
      const ticked = store.toggleHabitLog(id, date);
      if (ticked) {
        const logs = store.data.habit_logs?.[date] || {};
        const count = store.data.habits.reduce((acc, h) => acc + (logs[h.id] ? 1 : 0), 0);
        if (count === 5) {
          showToast('5 habits completed today — Daily Pulse turned green! 🟢', '🎉');
        }
      }
    });
  });

  root.querySelector('#btn-open-write-habit')?.addEventListener('click', () => openWriteHabitModal());

  root.querySelectorAll('[data-edit-habit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const habit = store.data.habits.find((h) => h.id === btn.dataset.editHabit);
      if (habit) openWriteHabitModal(habit);
    });
  });

  root.querySelectorAll('[data-del-habit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.deleteHabit(btn.dataset.delHabit);
      showToast('Habit removed.', '🗑️');
    });
  });

  root.querySelector('#inline-write-habit-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    store.saveHabit({
      name: root.querySelector('#hw-name').value,
      area: root.querySelector('#hw-area').value,
      frequency: root.querySelector('#hw-freq').value,
      target: root.querySelector('#hw-target').value,
      allow_over_100: root.querySelector('#hw-over100').checked,
      note: root.querySelector('#hw-note').value,
    });
    showToast('New habit added to tracker!', '🔥');
  });

  root.querySelector('#habit-note-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    store.setHabitNote(todayISO(), root.querySelector('#habit-daily-note').value);
    showToast('Daily habit reflection saved!', '📝');
  });

  root.querySelector('#btn-habit-sync-now')?.addEventListener('click', async () => {
    await runManualSheetSync();
  });

  root.querySelector('#btn-habit-sync-settings')?.addEventListener('click', openLiveSyncModal);
  root.querySelector('#guide-open-sync')?.addEventListener('click', openLiveSyncModal);

  // Set up auto-poll when a webhook or autoSync is configured
  if (syncPollTimer) {
    clearInterval(syncPollTimer);
    syncPollTimer = null;
  }
  const syncCfg = store.data.habit_sync || {};
  if (syncCfg.autoSync && syncCfg.webhookUrl) {
    const ms = Math.max(15000, Number(syncCfg.pollIntervalSec || 30) * 1000);
    syncPollTimer = setInterval(() => {
      if (!syncingNow && window.location.pathname === '/habits') {
        pullFromGoogleSheet(habitYear, habitMonth).catch(() => {});
      }
    }, ms);
  }
}

async function runManualSheetSync() {
  if (syncingNow) return;
  syncingNow = true;
  store.notify();
  try {
    const res = await pullFromGoogleSheet(habitYear, habitMonth);
    showToast(`Synced! ${res.addedHabits} habits, ${res.mergedTicks} new ticks imported.`, '🔄');
  } catch (err) {
    showToast(err.message, '⚠️');
  } finally {
    syncingNow = false;
    store.notify();
  }
}

function openWriteHabitModal(editing = null) {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="habit-modal-backdrop">
      <div class="modal-panel" role="dialog" aria-modal="true" style="max-width:520px">
        <div class="card-header">
          <h2 class="card-title">🔥 ${editing ? 'Edit Habit' : 'Write New Habit'}</h2>
          <button class="btn btn-ghost btn-icon" id="close-habit-modal">${icons.x}</button>
        </div>

        <form id="modal-habit-form" class="stack" style="gap:12px">
          <div>
            <label class="label">Habit Name</label>
            <input class="input" id="mh-name" type="text" value="${esc(editing?.name || '')}" placeholder="e.g. Solve 2 DSA Problems" required />
          </div>

          <div class="grid-3" style="gap:10px">
            <div>
              <label class="label">Area</label>
              <select class="select" id="mh-area">
                ${['Mind', 'Body', 'Career', 'AI']
                  .map((a) => `<option value="${a}" ${editing?.area === a ? 'selected' : ''}>${a}</option>`)
                  .join('')}
              </select>
            </div>
            <div>
              <label class="label">Frequency</label>
              <select class="select" id="mh-freq">
                <option value="weekly" ${editing?.frequency !== 'monthly' ? 'selected' : ''}>Weekly</option>
                <option value="monthly" ${editing?.frequency === 'monthly' ? 'selected' : ''}>Monthly</option>
              </select>
            </div>
            <div>
              <label class="label">Target Days</label>
              <input class="input mono" id="mh-target" type="number" min="1" max="31" value="${editing?.target ?? 5}" required />
            </div>
          </div>

          <div>
            <label class="label">Note / Cue (Optional)</label>
            <input class="input" id="mh-note" type="text" value="${esc(editing?.note || '')}" placeholder="Daily reminder or goal..." />
          </div>

          <label class="row" style="font-size:13px;cursor:pointer">
            <input type="checkbox" id="mh-over100" ${editing ? (editing.allow_over_100 ? 'checked' : '') : 'checked'} />
            <span>Count extra days past 100% (like Body & Career in the sheet)</span>
          </label>

          <div class="row" style="justify-content:flex-end">
            <button type="button" class="btn" id="cancel-habit-modal">Cancel</button>
            <button type="submit" class="btn btn-primary">${editing ? 'Save Changes' : 'Add Habit'}</button>
          </div>
        </form>
      </div>
    </div>
  `;

  const close = () => {
    modalRoot.innerHTML = '';
  };
  modalRoot.querySelector('#close-habit-modal').addEventListener('click', close);
  modalRoot.querySelector('#cancel-habit-modal').addEventListener('click', close);
  modalRoot.querySelector('#habit-modal-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'habit-modal-backdrop') close();
  });

  modalRoot.querySelector('#modal-habit-form').addEventListener('submit', (e) => {
    e.preventDefault();
    store.saveHabit({
      id: editing?.id,
      name: modalRoot.querySelector('#mh-name').value,
      area: modalRoot.querySelector('#mh-area').value,
      frequency: modalRoot.querySelector('#mh-freq').value,
      target: modalRoot.querySelector('#mh-target').value,
      allow_over_100: modalRoot.querySelector('#mh-over100').checked,
      note: modalRoot.querySelector('#mh-note').value,
    });
    showToast(editing ? 'Habit updated!' : 'Habit added!', '🔥');
    close();
  });
}

function openLiveSyncModal() {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;
  const syncCfg = store.data.habit_sync || {};

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="sync-modal-backdrop">
      <div class="modal-panel" role="dialog" aria-modal="true" style="max-width:680px">
        <div class="card-header">
          <h2 class="card-title">${icons.cloudSync} Habit Live Sync (Google Sheets + Cross-Tab)</h2>
          <button class="btn btn-ghost btn-icon" id="close-sync-modal">${icons.x}</button>
        </div>

        <div class="stack" style="gap:14px">
          <div class="card card-tint" style="padding:14px">
            <div style="font-weight:700;margin-bottom:6px">1. Cross-Tab & Local Live Sync (Always On)</div>
            <div style="font-size:13px;color:var(--ink-muted)">
              Every habit tick and custom habit broadcasts instantaneously across all open ScholarStudy tabs via <code>BroadcastChannel</code> + Storage Events.
              ${syncCfg.lastSyncStatus ? `<div style="margin-top:6px;color:var(--accent)">Status: ${esc(syncCfg.lastSyncStatus)}</div>` : ''}
            </div>
          </div>

          <div>
            <label class="label">Google Sheet URL (Your Copy or Reference Sheet)</label>
            <input class="input" id="sync-sheet-url" type="url" value="${esc(syncCfg.sheetUrl || HABIT_SHEET_DEFAULT_URL)}" />
          </div>

          <div>
            <label class="label">Optional 2-Way Google Apps Script Web App URL (Live Push + Auto-Poll)</label>
            <input class="input" id="sync-webhook-url" type="url" value="${esc(syncCfg.webhookUrl || '')}" placeholder="https://script.google.com/macros/s/.../exec" />
            <div style="font-size:12px;color:var(--ink-muted);margin-top:4px">
              Make a copy of the Google Sheet → <strong>Extensions → Apps Script</strong> → paste the script below → <strong>Deploy → Web app (Anyone)</strong> → paste URL here.
            </div>
          </div>

          <div class="row" style="justify-content:space-between">
            <label class="row" style="font-size:13px;cursor:pointer">
              <input type="checkbox" id="sync-auto-poll" ${syncCfg.autoSync !== false ? 'checked' : ''} />
              <span>Auto-sync every 30s when webhook is set</span>
            </label>
            <button type="button" class="btn btn-sm" id="btn-copy-apps-script">${icons.copy} Copy Apps Script Code</button>
          </div>

          <pre class="code-block" style="max-height:170px;font-size:11.5px"><code>${esc(APPS_SCRIPT_TEMPLATE)}</code></pre>

          <div class="row" style="justify-content:flex-end">
            <button type="button" class="btn" id="btn-sync-pull-test">Test Pull Now</button>
            <button type="button" class="btn btn-primary" id="btn-save-sync-cfg">Save Live Sync</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const close = () => {
    modalRoot.innerHTML = '';
  };
  modalRoot.querySelector('#close-sync-modal').addEventListener('click', close);
  modalRoot.querySelector('#sync-modal-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'sync-modal-backdrop') close();
  });

  modalRoot.querySelector('#btn-copy-apps-script').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_TEMPLATE);
      showToast('Apps Script copied! Paste in Extensions -> Apps Script.', '📋');
    } catch {
      showToast('Could not access clipboard.', '⚠️');
    }
  });

  const saveFields = () => {
    store.updateHabitSyncConfig({
      sheetUrl: modalRoot.querySelector('#sync-sheet-url').value.trim() || HABIT_SHEET_DEFAULT_URL,
      webhookUrl: modalRoot.querySelector('#sync-webhook-url').value.trim(),
      autoSync: modalRoot.querySelector('#sync-auto-poll').checked,
    });
  };

  modalRoot.querySelector('#btn-save-sync-cfg').addEventListener('click', () => {
    saveFields();
    showToast('Live sync settings saved!', '✅');
    close();
  });

  modalRoot.querySelector('#btn-sync-pull-test').addEventListener('click', async () => {
    saveFields();
    close();
    await runManualSheetSync();
  });
}

// Subscribe once to push habit changes live when webhook/Supabase is configured
store.onHabitChange((event) => {
  pushHabitEventToCloud(event);
});
