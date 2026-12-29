import { mountCartesianChart } from '../lib/charts.js';
import { icons } from '../lib/icons.js';
import { getScreenshotBlob, store } from '../lib/storage.js';
import {
  addDaysISO,
  computeCodingStreakStats,
  esc,
  formatMonthTitle,
  getDaysInMonth,
  highlightCode,
  parseISO,
  showToast,
  todayISO,
  toLocalISO,
} from '../lib/utils.js';

let activeTopicFilter = 'All';
let activeDifficultyFilter = 'All';
let selectedCalendarDate = '';
let searchQuery = '';
let sortMode = 'numbered'; // 'numbered' | 'alpha'
let codingTab = 'library'; // 'library' | 'charts' | 'history'
let pendingScreenshotDataUrl = null;
let chartMonthYear = new Date().getFullYear();
let chartMonthIndex = new Date().getMonth();
let calMonthYear = new Date().getFullYear();
let calMonthIndex = new Date().getMonth();

export function renderCodingPage() {
  const { coding_topics, coding_solutions } = store.data;
  const today = todayISO();
  const streakStats = computeCodingStreakStats(coding_solutions, today);

  const filtered = coding_solutions
    .filter((item) => activeTopicFilter === 'All' || item.topic_name === activeTopicFilter)
    .filter((item) => activeDifficultyFilter === 'All' || item.difficulty === activeDifficultyFilter)
    .filter((item) => !selectedCalendarDate || item.solved_date === selectedCalendarDate)
    .filter(
      (item) =>
        !searchQuery ||
        item.problem_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.topic_name.toLowerCase().includes(searchQuery.toLowerCase())
    )
    .slice()
    .sort((a, b) => {
      if (sortMode === 'alpha') return a.problem_name.localeCompare(b.problem_name);
      return (a.order_index || 0) - (b.order_index || 0);
    });

  return `
    <div class="page-header animate-in">
      <div>
        <h1 class="page-title">Coding Library</h1>
        <p class="page-subtitle">Organize solved problems by topic, track your LeetCode-style calendar & daily streak</p>
      </div>
      <div class="row">
        <span class="badge ${streakStats.streakAliveToday ? 'badge-sage' : 'badge-amber'} tabular">
          🔥 ${streakStats.currentStreak}d streak · Max ${streakStats.maxStreak}d
        </span>
        <button class="btn btn-primary" id="btn-open-add-solve">${icons.plus} Log Problem</button>
      </div>
    </div>

    ${renderLeetCodeCalendarSection(streakStats, today)}

    <!-- View Tabs -->
    <div class="row animate-in stagger-1" style="justify-content:space-between;margin-bottom:16px">
      <div class="pill-group">
        <button class="pill-btn ${codingTab === 'library' ? 'active' : ''}" data-coding-tab="library">Problem Library</button>
        <button class="pill-btn ${codingTab === 'charts' ? 'active' : ''}" data-coding-tab="charts">Weekly & Monthly Charts</button>
        <button class="pill-btn ${codingTab === 'history' ? 'active' : ''}" data-coding-tab="history">Daily History</button>
      </div>

      <form id="add-topic-form" class="row" style="gap:6px;flex-wrap:nowrap">
        <input class="input" id="new-topic-input" type="text" placeholder="New topic (e.g. DP, Graphs)" style="width:225px;padding:6px 10px" />
        <button class="btn btn-sm" type="submit">${icons.plus} Topic</button>
      </form>
    </div>

    ${
      codingTab === 'library'
        ? renderLibraryTab(coding_topics, filtered)
        : codingTab === 'charts'
        ? renderChartsTab(coding_solutions, streakStats)
        : renderDailyHistoryTab(coding_solutions)
    }
  `;
}

function renderLeetCodeCalendarSection(streakStats, today) {
  const { countsByDate } = streakStats;

  // Build 12-month rolling LeetCode-style heatmap grouped by month
  const todayDt = parseISO(today);
  const months = [];
  let yearSolves = 0;
  let yearActiveDays = 0;

  for (let mOffset = 11; mOffset >= 0; mOffset--) {
    const dt = new Date(todayDt.getFullYear(), todayDt.getMonth() - mOffset, 1);
    const y = dt.getFullYear();
    const m = dt.getMonth();
    const monthName = dt.toLocaleDateString('en-US', { month: 'short' });
    const days = getDaysInMonth(y, m);
    const firstWd = parseISO(days[0]).getDay(); // 0=Sun..6=Sat

    const weeks = [];
    let currentWeek = Array(firstWd).fill(null);
    for (const iso of days) {
      const isFuture = iso > today;
      const count = isFuture ? 0 : countsByDate[iso] || 0;
      if (!isFuture && count > 0) {
        yearSolves += count;
        yearActiveDays += 1;
      }
      currentWeek.push({ iso, count, isFuture });
      if (currentWeek.length === 7) {
        weeks.push(currentWeek);
        currentWeek = [];
      }
    }
    if (currentWeek.length) {
      while (currentWeek.length < 7) currentWeek.push(null);
      weeks.push(currentWeek);
    }
    months.push({ monthName, weeks });
  }

  // Monthly daily check-in calendar (like LeetCode's Daily Challenge widget)
  const calDays = getDaysInMonth(calMonthYear, calMonthIndex);
  const calFirstOffset = parseISO(calDays[0]).getDay();
  const monthSolvedCount = calDays.filter((d) => (countsByDate[d] || 0) > 0).length;

  return `
    <div class="grid-coding-cal animate-in stagger-1">
      <section class="card">
        <div class="card-header" style="margin-bottom:12px">
          <div>
            <h2 class="card-title">🟩 ${yearSolves} submissions in the past year</h2>
            <div class="row" style="gap:12px;margin-top:4px;font-size:12.5px;color:var(--ink-muted)">
              <span>Active days: <strong class="mono">${yearActiveDays}</strong></span>
              <span>Current streak: <strong class="mono" style="color:var(--accent)">${streakStats.currentStreak}d</strong></span>
              <span>Max streak: <strong class="mono">${streakStats.maxStreak}d</strong></span>
            </div>
          </div>
          ${
            selectedCalendarDate
              ? `<button class="btn btn-sm" id="btn-clear-cal-filter">Date: ${esc(selectedCalendarDate)} ×</button>`
              : `<span class="badge ${streakStats.streakAliveToday ? 'badge-sage' : 'badge-amber'}">
                  ${streakStats.streakAliveToday ? `✅ ${streakStats.solvedToday} solved today` : '⏳ Solve 1 today'}
                </span>`
          }
        </div>

        <div class="lc-heatmap-scroll">
          <div class="lc-months-row">
            ${months
              .map(
                (m) => `
              <div class="lc-month-block">
                <div class="lc-month-weeks">
                  ${m.weeks
                    .map(
                      (wk) => `
                    <div class="lc-week-col">
                      ${wk
                        .map((cell) => {
                          if (!cell) return `<span class="lc-cell empty"></span>`;
                          const lvl =
                            cell.count === 0
                              ? ''
                              : cell.count === 1
                              ? 'heat-1'
                              : cell.count === 2
                              ? 'heat-2'
                              : cell.count <= 4
                              ? 'heat-3'
                              : 'heat-4';
                          const sel = selectedCalendarDate === cell.iso ? 'selected' : '';
                          const title = cell.isFuture
                            ? cell.iso
                            : `${cell.iso}: ${cell.count} problem${cell.count === 1 ? '' : 's'} solved`;
                          return `<button type="button" class="lc-cell ${lvl} ${sel}" data-cal-pick="${cell.iso}" title="${esc(title)}" ${cell.isFuture ? 'disabled style="opacity:0.35"' : ''}></button>`;
                        })
                        .join('')}
                    </div>
                  `
                    )
                    .join('')}
                </div>
                <div class="lc-month-label">${esc(m.monthName)}</div>
              </div>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="lc-legend">
          <span>Click any square to filter problems by date</span>
          <div class="lc-legend-scale">
            <span>Less</span>
            <span class="lc-cell" style="pointer-events:none"></span>
            <span class="lc-cell heat-1" style="pointer-events:none"></span>
            <span class="lc-cell heat-2" style="pointer-events:none"></span>
            <span class="lc-cell heat-3" style="pointer-events:none"></span>
            <span class="lc-cell heat-4" style="pointer-events:none"></span>
            <span>More</span>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-header" style="margin-bottom:10px">
          <div>
            <h2 class="card-title">🔥 ${esc(formatMonthTitle(calMonthYear, calMonthIndex))}</h2>
            <p class="page-subtitle">${monthSolvedCount} active coding day${monthSolvedCount === 1 ? '' : 's'} this month</p>
          </div>
          <div class="row" style="gap:4px">
            <button class="btn btn-sm" id="lc-cal-prev" title="Previous month">←</button>
            <button class="btn btn-sm" id="lc-cal-next" title="Next month">→</button>
          </div>
        </div>

        <div class="lc-mini-cal-grid" style="margin-bottom:6px">
          ${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d) => `<div class="lc-mini-head">${d}</div>`).join('')}
        </div>
        <div class="lc-mini-cal-grid">
          ${Array.from({ length: calFirstOffset })
            .map(() => `<div class="lc-mini-day muted"></div>`)
            .join('')}
          ${calDays
            .map((iso) => {
              const dayNum = Number(iso.slice(-2));
              const count = countsByDate[iso] || 0;
              const isToday = iso === today;
              const isSel = iso === selectedCalendarDate;
              return `
                <button type="button"
                  class="lc-mini-day ${count > 0 ? 'solved' : ''} ${isToday ? 'today' : ''} ${isSel ? 'selected' : ''}"
                  data-cal-pick="${iso}"
                  title="${esc(iso)}: ${count} solved">
                  <span>${dayNum}</span>
                  ${count > 1 ? `<span class="lc-count-dot">${count}</span>` : ''}
                </button>
              `;
            })
            .join('')}
        </div>
      </section>
    </div>
  `;
}

function renderLibraryTab(topics, filtered) {
  return `
    <div class="card animate-in stagger-2" style="margin-bottom:16px">
      <div class="stack" style="gap:12px">
        <div class="pill-group">
          <button class="pill-btn ${activeTopicFilter === 'All' ? 'active' : ''}" data-topic-filter="All">All Topics</button>
          ${topics
            .map(
              (t) => `
            <button class="pill-btn ${activeTopicFilter === t ? 'active' : ''}" data-topic-filter="${esc(t)}">${esc(t)}</button>
          `
            )
            .join('')}
        </div>

        <div class="row" style="gap:10px">
          <input class="input" id="coding-search" type="search" value="${esc(searchQuery)}" placeholder="Search problem name..." style="flex:1;min-width:180px" />
          <select class="select" id="coding-diff-filter" style="width:auto">
            <option value="All" ${activeDifficultyFilter === 'All' ? 'selected' : ''}>All Difficulties</option>
            <option value="Easy" ${activeDifficultyFilter === 'Easy' ? 'selected' : ''}>Easy</option>
            <option value="Medium" ${activeDifficultyFilter === 'Medium' ? 'selected' : ''}>Medium</option>
            <option value="Hard" ${activeDifficultyFilter === 'Hard' ? 'selected' : ''}>Hard</option>
          </select>
          <div class="pill-group">
            <button class="pill-btn ${sortMode === 'numbered' ? 'active' : ''}" data-sort-mode="numbered" style="padding:6px 10px;font-size:12.5px"># Numbered</button>
            <button class="pill-btn ${sortMode === 'alpha' ? 'active' : ''}" data-sort-mode="alpha" style="padding:6px 10px;font-size:12.5px">A–Z</button>
          </div>
        </div>
      </div>
    </div>

    ${
      !filtered.length
        ? `<div class="empty-state animate-in">
            ${
              selectedCalendarDate
                ? `No problems logged on <strong>${esc(selectedCalendarDate)}</strong>.`
                : `No solved problems match this filter yet. Click <strong>Log Problem</strong> to add one!`
            }
          </div>`
        : `<div class="stack" style="gap:10px">
            ${filtered
              .map((sol, idx) => {
                const displayNum = sortMode === 'numbered' ? `#${sol.order_index || idx + 1}` : `${idx + 1}.`;
                const diffBadge =
                  sol.difficulty === 'Hard'
                    ? 'badge-coral'
                    : sol.difficulty === 'Medium'
                    ? 'badge-amber'
                    : 'badge-sage';
                return `
                  <article class="list-item animate-in">
                    <div style="min-width:0;flex:1">
                      <div class="row" style="gap:8px">
                        <span class="mono" style="color:var(--ink-muted);font-weight:700">${displayNum}</span>
                        <strong style="font-size:15px">${esc(sol.problem_name)}</strong>
                        <span class="badge">${esc(sol.topic_name)}</span>
                        <span class="badge ${diffBadge}">${esc(sol.difficulty)}</span>
                        <span class="badge badge-indigo mono">${esc(sol.language)}</span>
                      </div>
                      <div class="row" style="gap:10px;margin-top:4px;font-size:12.5px;color:var(--ink-muted)">
                        <span>Solved on <span class="mono">${esc(sol.solved_date)}</span></span>
                        ${sol.code ? '<span>· 📄 Code saved</span>' : ''}
                        ${sol.screenshot_key ? '<span>· 🖼️ VS Code screenshot</span>' : ''}
                      </div>
                    </div>
                    <div class="row">
                      <button class="btn btn-sm" data-view-solve="${esc(sol.id)}">View Solution</button>
                      <button class="btn btn-ghost btn-icon btn-sm" data-del-solve="${esc(sol.id)}" title="Delete">${icons.trash}</button>
                    </div>
                  </article>
                `;
              })
              .join('')}
          </div>`
    }
  `;
}

function renderChartsTab(solutions, streakStats) {
  return `
    <div class="stack animate-in stagger-2">
      <div class="grid-4">
        <div class="kpi-card">
          <div class="kpi-label">Total Solved</div>
          <div class="kpi-value">${streakStats.totalSolves}</div>
          <div class="kpi-sub">All topics</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Current Streak</div>
          <div class="kpi-value">${streakStats.currentStreak}d</div>
          <div class="kpi-sub">${streakStats.streakAliveToday ? 'Active today 🔥' : 'Solve 1 today'}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Max Streak</div>
          <div class="kpi-value">${streakStats.maxStreak}d</div>
          <div class="kpi-sub">Personal record</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Active Days</div>
          <div class="kpi-value">${streakStats.activeDays}</div>
          <div class="kpi-sub">Days with ≥1 solve</div>
        </div>
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card-header">
            <h2 class="card-title">📅 Last 7 Days</h2>
          </div>
          <div id="coding-weekly-chart"></div>
        </section>

        <section class="card">
          <div class="card-header">
            <h2 class="card-title">📊 ${esc(formatMonthTitle(chartMonthYear, chartMonthIndex))}</h2>
            <div class="row" style="gap:4px">
              <button class="btn btn-sm" id="cod-prev-month">←</button>
              <button class="btn btn-sm" id="cod-next-month">→</button>
            </div>
          </div>
          <div id="coding-monthly-chart"></div>
        </section>
      </div>
    </div>
  `;
}

function renderDailyHistoryTab(solutions) {
  const byDate = {};
  for (const s of solutions) {
    if (!byDate[s.solved_date]) byDate[s.solved_date] = [];
    byDate[s.solved_date].push(s);
  }
  const dates = Object.keys(byDate).sort((a, b) => b.localeCompare(a));

  if (!dates.length) {
    return `<div class="empty-state animate-in">No solved problems logged yet.</div>`;
  }

  return `
    <div class="stack animate-in stagger-2">
      ${dates
        .map(
          (d) => `
        <section class="card">
          <div class="card-header" style="margin-bottom:10px">
            <h3 class="card-title mono">${esc(d)}</h3>
            <span class="badge badge-sage">${byDate[d].length} solved</span>
          </div>
          <div class="stack" style="gap:8px">
            ${byDate[d]
              .map(
                (s) => `
              <div class="list-item">
                <div class="row" style="gap:8px">
                  <strong>${esc(s.problem_name)}</strong>
                  <span class="badge">${esc(s.topic_name)}</span>
                  <span class="badge badge-indigo mono">${esc(s.language)}</span>
                </div>
                <button class="btn btn-sm" data-view-solve="${esc(s.id)}">Open</button>
              </div>
            `
              )
              .join('')}
          </div>
        </section>
      `
        )
        .join('')}
    </div>
  `;
}

export function bindCodingEvents(root) {
  const heatmapScroll = root.querySelector('.lc-heatmap-scroll');
  if (heatmapScroll) {
    heatmapScroll.scrollLeft = heatmapScroll.scrollWidth;
  }

  root.querySelectorAll('[data-coding-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      codingTab = btn.dataset.codingTab;
      store.notify();
    });
  });

  root.querySelector('#lc-cal-prev')?.addEventListener('click', () => {
    calMonthIndex -= 1;
    if (calMonthIndex < 0) {
      calMonthIndex = 11;
      calMonthYear -= 1;
    }
    store.notify();
  });

  root.querySelector('#lc-cal-next')?.addEventListener('click', () => {
    calMonthIndex += 1;
    if (calMonthIndex > 11) {
      calMonthIndex = 0;
      calMonthYear += 1;
    }
    store.notify();
  });

  root.querySelectorAll('[data-cal-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const picked = btn.dataset.calPick;
      selectedCalendarDate = selectedCalendarDate === picked ? '' : picked;
      codingTab = 'library';
      store.notify();
    });
  });

  root.querySelector('#btn-clear-cal-filter')?.addEventListener('click', () => {
    selectedCalendarDate = '';
    store.notify();
  });

  root.querySelector('#add-topic-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = root.querySelector('#new-topic-input');
    if (inp.value.trim()) {
      store.addCodingTopic(inp.value.trim());
      showToast(`Topic "${inp.value.trim()}" added!`, '🏷️');
      inp.value = '';
    }
  });

  root.querySelectorAll('[data-topic-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTopicFilter = btn.dataset.topicFilter;
      store.notify();
    });
  });

  root.querySelector('#coding-search')?.addEventListener('input', (e) => {
    searchQuery = e.target.value;
    store.notify();
    const el = document.querySelector('#coding-search');
    if (el) {
      el.focus();
      el.setSelectionRange(searchQuery.length, searchQuery.length);
    }
  });

  root.querySelector('#coding-diff-filter')?.addEventListener('change', (e) => {
    activeDifficultyFilter = e.target.value;
    store.notify();
  });

  root.querySelectorAll('[data-sort-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sortMode = btn.dataset.sortMode;
      store.notify();
    });
  });

  root.querySelector('#btn-open-add-solve')?.addEventListener('click', openAddSolveModal);

  root.querySelectorAll('[data-del-solve]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await store.deleteCodingSolution(btn.dataset.delSolve);
      showToast('Problem entry deleted.', '🗑️');
    });
  });

  root.querySelectorAll('[data-view-solve]').forEach((btn) => {
    btn.addEventListener('click', () => openViewSolveModal(btn.dataset.viewSolve));
  });

  if (codingTab === 'charts') {
    const today = todayISO();
    const weeklyItems = [];
    for (let i = 6; i >= 0; i--) {
      const d = addDaysISO(today, -i);
      const count = store.data.coding_solutions.filter((s) => s.solved_date === d).length;
      weeklyItems.push({ label: d.slice(5), value: count, tooltip: `${d}: ${count} solved` });
    }
    mountCartesianChart(root.querySelector('#coding-weekly-chart'), weeklyItems, {
      type: 'bar',
      color: 'var(--accent)',
      height: 200,
    });

    const days = getDaysInMonth(chartMonthYear, chartMonthIndex);
    const monthlyItems = days.map((d) => {
      const count = store.data.coding_solutions.filter((s) => s.solved_date === d).length;
      return {
        label: String(Number(d.slice(-2))),
        value: count,
        tooltip: `${d}: ${count} solved`,
      };
    });
    mountCartesianChart(root.querySelector('#coding-monthly-chart'), monthlyItems, {
      type: 'bar',
      color: 'var(--indigo)',
      height: 200,
    });

    root.querySelector('#cod-prev-month')?.addEventListener('click', () => {
      chartMonthIndex -= 1;
      if (chartMonthIndex < 0) {
        chartMonthIndex = 11;
        chartMonthYear -= 1;
      }
      store.notify();
    });
    root.querySelector('#cod-next-month')?.addEventListener('click', () => {
      chartMonthIndex += 1;
      if (chartMonthIndex > 11) {
        chartMonthIndex = 0;
        chartMonthYear += 1;
      }
      store.notify();
    });
  }
}

function openAddSolveModal() {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;
  pendingScreenshotDataUrl = null;
  const topics = store.data.coding_topics;

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="solve-backdrop">
      <div class="modal-panel">
        <div class="card-header">
          <h2 class="card-title">💻 Log Solved Coding Problem</h2>
          <button class="btn btn-ghost btn-icon" id="close-solve-modal">${icons.x}</button>
        </div>

        <form id="add-solve-form" class="stack" style="gap:12px">
          <div class="grid-2" style="gap:10px">
            <div>
              <label class="label">Problem Name</label>
              <input class="input" id="sol-name" type="text" placeholder="e.g. Two Sum" required />
            </div>
            <div>
              <label class="label">Date Solved</label>
              <input class="input" id="sol-date" type="date" value="${selectedCalendarDate || todayISO()}" required />
            </div>
          </div>

          <div class="grid-3" style="gap:10px">
            <div>
              <label class="label">Topic</label>
              <select class="select" id="sol-topic">
                ${topics.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="label">Difficulty</label>
              <select class="select" id="sol-diff">
                <option value="Easy">Easy</option>
                <option value="Medium" selected>Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </div>
            <div>
              <label class="label">Language</label>
              <select class="select" id="sol-lang">
                <option value="C++">C++</option>
                <option value="Python">Python</option>
                <option value="Java">Java</option>
                <option value="JavaScript">JavaScript</option>
                <option value="TypeScript">TypeScript</option>
                <option value="Go">Go</option>
              </select>
            </div>
          </div>

          <div>
            <label class="label">Problem URL (Optional)</label>
            <input class="input" id="sol-url" type="url" placeholder="https://leetcode.com/problems/..." />
          </div>

          <div>
            <label class="label">Approach Notes (Optional)</label>
            <input class="input" id="sol-notes" type="text" placeholder="Time/Space complexity or key intuition..." />
          </div>

          <div>
            <label class="label">Paste Solution Code (Optional)</label>
            <textarea class="textarea mono" id="sol-code" rows="6" placeholder="// Paste your accepted solution..."></textarea>
          </div>

          <div>
            <label class="label">VS Code Screenshot (Optional — stored privately in your browser)</label>
            <input class="input" id="sol-screenshot" type="file" accept="image/*" />
            <div id="sol-preview-wrap" style="margin-top:8px"></div>
          </div>

          <div class="row" style="justify-content:flex-end">
            <button type="button" class="btn" id="cancel-solve-modal">Cancel</button>
            <button type="submit" class="btn btn-primary">Save Solution</button>
          </div>
        </form>
      </div>
    </div>
  `;

  const close = () => {
    modalRoot.innerHTML = '';
  };
  modalRoot.querySelector('#close-solve-modal').addEventListener('click', close);
  modalRoot.querySelector('#cancel-solve-modal').addEventListener('click', close);
  modalRoot.querySelector('#solve-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'solve-backdrop') close();
  });

  modalRoot.querySelector('#sol-screenshot').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) {
      pendingScreenshotDataUrl = null;
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      pendingScreenshotDataUrl = String(reader.result);
      modalRoot.querySelector('#sol-preview-wrap').innerHTML = `
        <img src="${pendingScreenshotDataUrl}" alt="Screenshot preview" style="max-height:150px;border-radius:10px;border:1px solid var(--border)" />
      `;
    };
    reader.readAsDataURL(file);
  });

  modalRoot.querySelector('#add-solve-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    await store.addCodingSolution(
      {
        problem_name: modalRoot.querySelector('#sol-name').value,
        solved_date: modalRoot.querySelector('#sol-date').value,
        topic_name: modalRoot.querySelector('#sol-topic').value,
        difficulty: modalRoot.querySelector('#sol-diff').value,
        language: modalRoot.querySelector('#sol-lang').value,
        problem_url: modalRoot.querySelector('#sol-url').value,
        notes: modalRoot.querySelector('#sol-notes').value,
        code: modalRoot.querySelector('#sol-code').value,
      },
      pendingScreenshotDataUrl
    );
    showToast('Problem saved to your Coding Library!', '🎉');
    close();
  });
}

async function openViewSolveModal(id) {
  const sol = store.data.coding_solutions.find((s) => s.id === id);
  if (!sol) return;
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;
  const screenshotDataUrl = sol.screenshot_key ? await getScreenshotBlob(sol.screenshot_key) : null;

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="view-solve-backdrop">
      <div class="modal-panel" style="max-width:760px">
        <div class="card-header">
          <div>
            <h2 class="card-title">${esc(sol.problem_name)}</h2>
            <div class="row" style="gap:6px;margin-top:6px">
              <span class="badge">${esc(sol.topic_name)}</span>
              <span class="badge badge-indigo mono">${esc(sol.language)}</span>
              <span class="badge">${esc(sol.difficulty)}</span>
              <span class="badge mono">${esc(sol.solved_date)}</span>
            </div>
          </div>
          <button class="btn btn-ghost btn-icon" id="close-view-solve">${icons.x}</button>
        </div>

        <div class="stack" style="gap:14px">
          ${sol.notes ? `<div class="card card-tint" style="padding:12px;font-size:13.5px"><strong>Notes:</strong> ${esc(sol.notes)}</div>` : ''}

          ${
            sol.problem_url
              ? `<div><a class="btn btn-sm" href="${esc(sol.problem_url)}" target="_blank" rel="noopener noreferrer">${icons.external} Open Problem Link</a></div>`
              : ''
          }

          ${
            sol.code
              ? `<div>
                  <div class="row" style="justify-content:space-between;margin-bottom:6px">
                    <strong>Solution Code</strong>
                    <button class="btn btn-sm" id="btn-copy-code">${icons.copy} Copy Code</button>
                  </div>
                  <pre class="code-block"><code>${highlightCode(sol.code)}</code></pre>
                </div>`
              : ''
          }

          ${
            screenshotDataUrl
              ? `<div>
                  <strong style="display:block;margin-bottom:6px">VS Code Screenshot</strong>
                  <img src="${screenshotDataUrl}" alt="VS Code screenshot for ${esc(sol.problem_name)}" style="width:100%;border-radius:12px;border:1px solid var(--border)" />
                </div>`
              : ''
          }
        </div>
      </div>
    </div>
  `;

  const close = () => {
    modalRoot.innerHTML = '';
  };
  modalRoot.querySelector('#close-view-solve').addEventListener('click', close);
  modalRoot.querySelector('#view-solve-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'view-solve-backdrop') close();
  });

  modalRoot.querySelector('#btn-copy-code')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(sol.code);
      showToast('Code copied to clipboard!', '📋');
    } catch {
      showToast('Clipboard permission unavailable.', '⚠️');
    }
  });
}
