import { getOrGenerateDailyQuote } from '../lib/ai.js';
import { renderProgressRing } from '../lib/charts.js';
import { icons } from '../lib/icons.js';
import { navigate } from '../lib/router.js';
import { store } from '../lib/storage.js';
import {
  computeSubjectStats,
  esc,
  formatClock,
  formatDateHuman,
  formatHoursMinutes,
  getWeekdayFromISO,
  todayISO,
} from '../lib/utils.js';
import { showToast } from '../lib/utils.js';

let quoteLoading = false;

export function renderTodayPage() {
  const today = todayISO();
  const weekday = getWeekdayFromISO(today);
  const { subjects, timetable_slots, attendance_records, tasks, study_sessions, timer } = store.data;

  // Ensure a daily quote exists
  const cachedQuote = store.data.daily_quotes.find((q) => q.date === today);
  if (!cachedQuote && !quoteLoading) {
    quoteLoading = true;
    getOrGenerateDailyQuote(false).finally(() => {
      quoteLoading = false;
      store.notify();
    });
  }

  // Today's classes ordered by period
  const subMap = Object.fromEntries(subjects.map((s) => [s.id, s]));
  const todaySlots = timetable_slots
    .filter((sl) => sl.weekday === weekday && subMap[sl.subject_id])
    .sort((a, b) => a.period - b.period);

  // Today's study total
  const todayLoggedSec = study_sessions
    .filter((s) => s.date === today)
    .reduce((acc, s) => acc + s.duration_seconds, 0);

  // Timer computation
  const elapsedSec = store.getElapsedTimerSeconds();
  let ringPercent = ((elapsedSec % 3600) / 3600) * 100;
  let ringTime = formatClock(elapsedSec);
  let ringLabel = timer.running ? 'Focusing' : elapsedSec > 0 ? 'Paused' : 'Ready';
  if (timer.mode === 'pomodoro' || timer.mode === 'custom') {
    const target = timer.targetSec || 1500;
    const remaining = Math.max(0, target - elapsedSec);
    ringPercent = Math.min(100, (elapsedSec / target) * 100);
    ringTime = formatClock(remaining);
    ringLabel = remaining === 0 ? 'Complete!' : timer.mode === 'pomodoro' ? 'Pomodoro' : 'Focus';
  }

  // Tasks: today's tasks + unfinished tasks from past dates
  const todayTasks = tasks.filter((t) => t.date === today);
  const carriedTasks = tasks.filter((t) => t.date < today && !t.done);
  const visibleTasks = [...carriedTasks, ...todayTasks];
  const doneCount = todayTasks.filter((t) => t.done).length;
  const totalTodayCount = todayTasks.length;
  const sharePct = totalTodayCount > 0 ? Math.round((doneCount / totalTodayCount) * 100) : 0;

  return `
    <div class="page-header animate-in">
      <div>
        <h1 class="page-title">Today</h1>
        <p class="page-subtitle">${esc(formatDateHuman(today))}</p>
      </div>
      <div class="row">
        <div class="badge badge-sage tabular">⏱️ Studied today: <strong id="today-study-total">${esc(formatHoursMinutes(todayLoggedSec))}</strong></div>
        <button class="btn btn-sm" data-nav="/timetable">${icons.camera} Scan Timetable</button>
      </div>
    </div>

    <div class="quote-banner animate-in stagger-1">
      <div>
        ${
          cachedQuote?.shlok
            ? `<div class="quote-shlok">“${esc(cachedQuote.shlok)}”</div>`
            : ''
        }
        <p class="quote-text">${cachedQuote ? esc(cachedQuote.text) : 'Preparing today’s thought...'}</p>
        <div class="quote-meta">
          <span>${cachedQuote?.shlok ? 'Bhagavad Gita Shlok (Hinglish)' : 'Daily Motivation'}</span>
          ${cachedQuote?.reference ? `<span class="badge badge-amber">📖 ${esc(cachedQuote.reference)}</span>` : ''}
          ${cachedQuote?.source === 'gemini' ? '<span class="badge badge-indigo">AI</span>' : ''}
        </div>
      </div>
      <div class="row" style="gap:10px;flex-shrink:0">
        <span class="emoji-float" style="font-size:28px">${esc(cachedQuote?.emoji || '✨')}</span>
        <button class="btn btn-ghost btn-icon btn-sm" id="btn-refresh-quote" title="Refresh for Bhagavad Gita Shlok (Hinglish)">
          ${icons.refresh}
        </button>
      </div>
    </div>

    <div class="grid-dashboard">
      <div class="stack">
        <!-- Today's Classes -->
        <section class="card animate-in stagger-2">
          <div class="card-header">
            <h2 class="card-title">📅 Today’s Classes (${todaySlots.length})</h2>
            <div class="row" style="gap:6px">
              ${
                todaySlots.length
                  ? `<button class="btn btn-sm" id="btn-mark-all-present">Mark All Present</button>`
                  : ''
              }
              <button class="btn btn-sm btn-ghost" data-nav="/attendance">View %</button>
            </div>
          </div>

          ${
            !todaySlots.length
              ? `<div class="empty-state">
                  <div style="font-size:24px;margin-bottom:6px">🌤️</div>
                  No classes scheduled for today in your timetable.
                  <div style="margin-top:10px">
                    <button class="btn btn-sm btn-primary" data-nav="/timetable">Set Weekly Timetable</button>
                  </div>
                </div>`
              : `<div class="stack" style="gap:10px">
                  ${todaySlots
                    .map((slot) => {
                      const sub = subMap[slot.subject_id];
                      const stats = computeSubjectStats(sub, attendance_records);
                      const rec = attendance_records.find(
                        (r) => r.subject_id === sub.id && r.date === today && r.period === slot.period
                      );
                      const status = rec?.status || '';
                      const badgeClass =
                        stats.status === 'below'
                          ? 'badge-coral'
                          : stats.status === 'close'
                          ? 'badge-amber'
                          : 'badge-sage';
                      return `
                        <div class="list-item">
                          <div style="min-width:0">
                            <div class="row" style="gap:8px">
                              <span style="font-size:20px">${esc(sub.emoji)}</span>
                              <strong style="font-size:14.5px">${esc(sub.name)}</strong>
                              <span class="badge mono">P${slot.period}</span>
                              <span class="badge ${badgeClass} tabular">
                                ${stats.pct === null ? 'New' : `${stats.pct.toFixed(0)}%`}
                              </span>
                            </div>
                          </div>
                          <div class="status-taps">
                            <button class="tap-btn ${status === 'present' ? 'active-present' : ''}"
                              data-mark-att data-sub="${esc(sub.id)}" data-period="${slot.period}" data-status="present">Present</button>
                            <button class="tap-btn ${status === 'absent' ? 'active-absent' : ''}"
                              data-mark-att data-sub="${esc(sub.id)}" data-period="${slot.period}" data-status="absent">Absent</button>
                            <button class="tap-btn ${status === 'cancelled' ? 'active-cancelled' : ''}"
                              data-mark-att data-sub="${esc(sub.id)}" data-period="${slot.period}" data-status="cancelled">Cancelled</button>
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>`
          }
        </section>

        <!-- Daily Task Bar -->
        <section class="card animate-in stagger-3">
          <div class="card-header">
            <h2 class="card-title">✅ Daily Tasks</h2>
            <span class="badge tabular ${sharePct === 100 && totalTodayCount > 0 ? 'badge-sage' : ''}">
              ${doneCount}/${totalTodayCount} today (${sharePct}%)
              ${sharePct === 100 && totalTodayCount > 0 ? '<span class="emoji-bounce">🎉</span>' : ''}
            </span>
          </div>

          <div class="progress-track" style="margin-bottom:14px">
            <div class="progress-fill" style="width:${sharePct}%"></div>
          </div>

          <form id="today-task-form" class="row" style="margin-bottom:14px;flex-wrap:nowrap">
            <input class="input" id="today-task-input" type="text" placeholder="Add a study task for today..." required />
            <button class="btn btn-primary" type="submit">${icons.plus} Add</button>
          </form>

          ${
            !visibleTasks.length
              ? `<div class="empty-state">Add your first study goal above to build momentum.</div>`
              : `<div class="stack" style="gap:8px">
                  ${visibleTasks
                    .map((t) => {
                      const isCarried = t.date < today;
                      return `
                        <div class="task-row ${t.done ? 'done' : ''}">
                          <input type="checkbox" class="task-check" data-toggle-task="${esc(t.id)}" ${t.done ? 'checked' : ''} />
                          <span class="task-title" style="flex:1">${esc(t.title)}</span>
                          ${isCarried ? `<span class="badge badge-amber">Carried from ${esc(t.date.slice(5))}</span>` : ''}
                          <button class="btn btn-ghost btn-icon btn-sm" data-del-task="${esc(t.id)}" title="Delete">${icons.trash}</button>
                        </div>
                      `;
                    })
                    .join('')}
                </div>`
          }
        </section>
      </div>

      <!-- Right Column: Study Stopwatch + Quick Summary -->
      <div class="stack">
        <section class="card animate-in stagger-2">
          <div class="card-header">
            <h2 class="card-title">⏱️ Study Timer</h2>
            <div class="pill-group">
              <button class="pill-btn ${timer.mode === 'stopwatch' ? 'active' : ''}" data-timer-mode="stopwatch" style="padding:4px 9px;font-size:12px">Stopwatch</button>
              <button class="pill-btn ${timer.mode === 'pomodoro' ? 'active' : ''}" data-timer-mode="pomodoro" style="padding:4px 9px;font-size:12px">Pomodoro 25m</button>
              <button class="pill-btn ${timer.mode === 'custom' ? 'active' : ''}" data-timer-mode="custom" style="padding:4px 9px;font-size:12px">45m Focus</button>
            </div>
          </div>

          <div class="timer-widget">
            <div id="today-timer-ring">
              ${renderProgressRing(ringPercent, { timeText: ringTime, label: ringLabel })}
            </div>
            <div class="stack" style="flex:1;min-width:180px;gap:10px">
              <div>
                <label class="label">Tag Subject (Optional)</label>
                <select class="select" id="timer-subject-select">
                  <option value="">General Study</option>
                  ${subjects
                    .map(
                      (s) =>
                        `<option value="${esc(s.id)}" ${timer.subjectId === s.id ? 'selected' : ''}>${esc(s.emoji)} ${esc(s.name)}</option>`
                    )
                    .join('')}
                </select>
              </div>
              <div class="row">
                <button class="btn ${timer.running ? '' : 'btn-primary'}" id="today-timer-toggle" style="flex:1">
                  ${timer.running ? `${icons.pause} Pause` : `${icons.play} Start`}
                </button>
                <button class="btn" id="today-timer-stop" title="Stop and log to today's total">
                  ${icons.stop} Save
                </button>
              </div>
              <div style="font-size:12px;color:var(--ink-muted)">
                Timer keeps running across tabs and refreshes.
              </div>
            </div>
          </div>
        </section>

        <section class="card animate-in stagger-4">
          <div class="card-header">
            <h2 class="card-title">🔥 Today’s Habit Pulse</h2>
            <button class="btn btn-sm btn-ghost" data-nav="/habits">Open Matrix →</button>
          </div>
          ${(() => {
            const habits = store.data.habits || [];
            const todayMap = store.data.habit_logs?.[today] || {};
            const doneCnt = habits.reduce((acc, h) => acc + (todayMap[h.id] ? 1 : 0), 0);
            if (!habits.length) return `<div class="empty-state">Add habits in the Habits tab.</div>`;
            return `
              <div class="row" style="justify-content:space-between;margin-bottom:10px;font-size:12.5px;color:var(--ink-muted)">
                <span>Tick 5+ to turn today green</span>
                <span class="badge ${doneCnt >= 5 ? 'badge-sage' : 'badge-amber'} tabular">${doneCnt}/${habits.length} ${doneCnt >= 5 ? '🟢 Green' : ''}</span>
              </div>
              <div class="pill-group">
                ${habits
                  .map((h) => {
                    const checked = Boolean(todayMap[h.id]);
                    return `<button type="button" class="pill-btn ${checked ? 'active' : ''}" data-today-habit="${esc(h.id)}" style="padding:5px 10px;font-size:12px">
                      ${checked ? '● ' : ''}${esc(h.name)}
                    </button>`;
                  })
                  .join('')}
              </div>
            `;
          })()}
        </section>

        <section class="card animate-in stagger-5">
          <div class="card-header">
            <h2 class="card-title">🎯 Subject Pulse</h2>
            <button class="btn btn-sm btn-ghost" data-nav="/attendance">Bunk Simulator →</button>
          </div>
          ${
            !subjects.length
              ? `<div class="empty-state">Add subjects in Timetable to see attendance pulse.</div>`
              : `<div class="stack" style="gap:9px">
                  ${subjects
                    .slice(0, 5)
                    .map((sub) => {
                      const st = computeSubjectStats(sub, attendance_records);
                      const badgeCls =
                        st.status === 'below' ? 'badge-coral' : st.status === 'close' ? 'badge-amber' : 'badge-sage';
                      return `
                        <div class="row" style="justify-content:space-between">
                          <div class="row" style="gap:8px">
                            <span>${esc(sub.emoji)}</span>
                            <span style="font-weight:600;font-size:13.5px">${esc(sub.name)}</span>
                          </div>
                          <div class="row" style="gap:8px">
                            <span class="mono" style="font-size:12px;color:var(--ink-muted)">${st.attended}/${st.total}</span>
                            <span class="badge ${badgeCls} tabular">${st.pct === null ? '—' : `${st.pct.toFixed(1)}%`}</span>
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

export function bindTodayEvents(root) {
  const today = todayISO();

  root.querySelectorAll('[data-today-habit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ticked = store.toggleHabitLog(btn.dataset.todayHabit, today);
      if (ticked) {
        const todayMap = store.data.habit_logs?.[today] || {};
        const doneCnt = (store.data.habits || []).reduce((acc, h) => acc + (todayMap[h.id] ? 1 : 0), 0);
        if (doneCnt === 5) showToast('5 habits ticked — today turned green! 🟢', '🔥');
      }
    });
  });

  root.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', () => navigate(el.dataset.nav));
  });

  root.querySelector('#btn-refresh-quote')?.addEventListener('click', async () => {
    const q = await getOrGenerateDailyQuote(true);
    store.notify();
    showToast(q?.reference ? `${q.reference}` : 'Bhagavad Gita shlok refreshed!', q?.emoji || '🪷');
  });

  root.querySelectorAll('[data-mark-att]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const subject_id = btn.dataset.sub;
      const period = Number(btn.dataset.period);
      const status = btn.dataset.status;
      const existing = store.data.attendance_records.find(
        (r) => r.subject_id === subject_id && r.date === today && r.period === period
      );
      store.markAttendance({
        subject_id,
        date: today,
        period,
        status: existing?.status === status ? '' : status,
      });
    });
  });

  root.querySelector('#btn-mark-all-present')?.addEventListener('click', () => {
    const weekday = getWeekdayFromISO(today);
    const slots = store.data.timetable_slots.filter((sl) => sl.weekday === weekday);
    for (const sl of slots) {
      store.markAttendance({
        subject_id: sl.subject_id,
        date: today,
        period: sl.period,
        status: 'present',
      });
    }
    showToast('All today’s classes marked Present!', '🎉');
  });

  root.querySelector('#today-task-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = root.querySelector('#today-task-input');
    store.addTask({ title: input.value, date: today });
    input.value = '';
  });

  root.querySelectorAll('[data-toggle-task]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const done = store.toggleTask(cb.dataset.toggleTask);
      if (done) {
        const todayTasks = store.data.tasks.filter((t) => t.date === today);
        if (todayTasks.length && todayTasks.every((t) => t.done)) {
          showToast('All tasks for today completed! 🎉', '🎉');
        }
      }
    });
  });

  root.querySelectorAll('[data-del-task]').forEach((btn) => {
    btn.addEventListener('click', () => store.deleteTask(btn.dataset.delTask));
  });

  root.querySelectorAll('[data-timer-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.timerMode;
      const targetSec = mode === 'pomodoro' ? 1500 : mode === 'custom' ? 2700 : 0;
      store.setTimerConfig({ mode, targetSec });
    });
  });

  root.querySelector('#timer-subject-select')?.addEventListener('change', (e) => {
    store.setTimerConfig({ subjectId: e.target.value });
  });

  root.querySelector('#today-timer-toggle')?.addEventListener('click', () => {
    if (store.data.timer.running) store.pauseTimer();
    else store.startTimer();
  });

  root.querySelector('#today-timer-stop')?.addEventListener('click', () => {
    const secs = store.stopAndLogTimer();
    if (secs >= 5) {
      showToast(`Saved ${formatHoursMinutes(secs)} to today’s study time!`, '🎉');
    } else {
      showToast('Timer reset.', '⏱️');
    }
  });
}
