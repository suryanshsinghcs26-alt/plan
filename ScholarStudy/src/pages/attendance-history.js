import { icons } from '../lib/icons.js';
import { store } from '../lib/storage.js';
import {
  esc,
  formatDateHuman,
  formatMonthTitle,
  getDaysInMonth,
  getWeekdayFromISO,
  parseISO,
  todayISO,
  WEEKDAYS_SHORT,
} from '../lib/utils.js';

let viewYear = new Date().getFullYear();
let viewMonth = new Date().getMonth();
let selectedDate = todayISO();

export function renderAttendanceHistoryPage() {
  const { subjects, timetable_slots, attendance_records } = store.data;
  const subMap = Object.fromEntries(subjects.map((s) => [s.id, s]));
  const days = getDaysInMonth(viewYear, viewMonth);
  const firstOffset = parseISO(days[0]).getDay(); // 0=Sun..6=Sat
  const today = todayISO();

  const recByDate = {};
  for (const r of attendance_records) {
    if (!recByDate[r.date]) recByDate[r.date] = [];
    recByDate[r.date].push(r);
  }

  // Slots for selected date + any extra recorded entries on that date
  const selWeekday = getWeekdayFromISO(selectedDate);
  const scheduled = timetable_slots
    .filter((sl) => sl.weekday === selWeekday && subMap[sl.subject_id])
    .sort((a, b) => a.period - b.period)
    .map((sl) => ({ subject_id: sl.subject_id, period: sl.period }));

  const selRecords = recByDate[selectedDate] || [];
  const mergedRows = [...scheduled];
  for (const r of selRecords) {
    if (!mergedRows.some((x) => x.subject_id === r.subject_id && x.period === r.period)) {
      mergedRows.push({ subject_id: r.subject_id, period: r.period });
    }
  }
  mergedRows.sort((a, b) => a.period - b.period);

  return `
    <div class="page-header animate-in">
      <div>
        <h1 class="page-title">Attendance History</h1>
        <p class="page-subtitle">Pick any past date or month to inspect and edit attendance</p>
      </div>
      <div class="row">
        <button class="btn btn-sm" id="hist-prev-month">← Prev</button>
        <strong class="serif" style="min-width:140px;text-align:center">${esc(formatMonthTitle(viewYear, viewMonth))}</strong>
        <button class="btn btn-sm" id="hist-next-month">Next →</button>
      </div>
    </div>

    <div class="grid-dashboard">
      <section class="card animate-in stagger-1">
        <div class="calendar-grid" style="margin-bottom:8px">
          ${WEEKDAYS_SHORT.map((d) => `<div class="cal-head">${d}</div>`).join('')}
        </div>
        <div class="calendar-grid">
          ${Array.from({ length: firstOffset })
            .map(() => `<div class="cal-day muted"></div>`)
            .join('')}
          ${days
            .map((iso) => {
              const dayNum = Number(iso.slice(-2));
              const recs = recByDate[iso] || [];
              return `
                <button class="cal-day ${iso === selectedDate ? 'selected' : ''} ${iso === today ? 'today' : ''}" data-pick-date="${iso}">
                  <span class="mono" style="font-size:13px;font-weight:700">${dayNum}</span>
                  <div class="cal-dots">
                    ${recs
                      .slice(0, 6)
                      .map((r) => {
                        const color =
                          r.status === 'present'
                            ? 'var(--sage)'
                            : r.status === 'absent'
                            ? 'var(--coral)'
                            : 'var(--ink-faint)';
                        return `<span class="cal-dot" style="background:${color}" title="${esc(subMap[r.subject_id]?.name || '')}: ${r.status}"></span>`;
                      })
                      .join('')}
                  </div>
                </button>
              `;
            })
            .join('')}
        </div>
      </section>

      <section class="card animate-in stagger-2">
        <div class="card-header">
          <div>
            <h2 class="card-title">📝 ${esc(formatDateHuman(selectedDate))}</h2>
            <p class="page-subtitle">Edits overwrite the record for that subject & period</p>
          </div>
        </div>

        ${
          !mergedRows.length
            ? `<div class="empty-state" style="margin-bottom:14px">No scheduled or logged classes on this date.</div>`
            : `<div class="stack" style="gap:10px;margin-bottom:16px">
                ${mergedRows
                  .map((row) => {
                    const sub = subMap[row.subject_id];
                    if (!sub) return '';
                    const rec = selRecords.find(
                      (r) => r.subject_id === row.subject_id && r.period === row.period
                    );
                    const st = rec?.status || '';
                    return `
                      <div class="list-item">
                        <div class="row" style="gap:8px">
                          <span>${esc(sub.emoji)}</span>
                          <strong>${esc(sub.name)}</strong>
                          <span class="badge mono">P${row.period}</span>
                        </div>
                        <div class="status-taps">
                          <button class="tap-btn ${st === 'present' ? 'active-present' : ''}"
                            data-hist-mark data-sub="${esc(sub.id)}" data-period="${row.period}" data-status="present">Present</button>
                          <button class="tap-btn ${st === 'absent' ? 'active-absent' : ''}"
                            data-hist-mark data-sub="${esc(sub.id)}" data-period="${row.period}" data-status="absent">Absent</button>
                          <button class="tap-btn ${st === 'cancelled' ? 'active-cancelled' : ''}"
                            data-hist-mark data-sub="${esc(sub.id)}" data-period="${row.period}" data-status="cancelled">Cancelled</button>
                        </div>
                      </div>
                    `;
                  })
                  .join('')}
              </div>`
        }

        ${
          subjects.length
            ? `<form id="hist-add-extra" class="card card-tint stack" style="padding:14px;gap:10px">
                <div style="font-weight:700;font-size:13.5px">Log Extra / Makeup Class on ${esc(selectedDate)}</div>
                <div class="grid-3" style="gap:8px">
                  <select class="select" id="extra-sub">
                    ${subjects.map((s) => `<option value="${esc(s.id)}">${esc(s.emoji)} ${esc(s.name)}</option>`).join('')}
                  </select>
                  <select class="select" id="extra-period">
                    ${[1, 2, 3, 4, 5, 6, 7, 8].map((p) => `<option value="${p}">Period ${p}</option>`).join('')}
                  </select>
                  <select class="select" id="extra-status">
                    <option value="present">Present</option>
                    <option value="absent">Absent</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
                <button class="btn btn-sm btn-primary" type="submit">${icons.plus} Save Record</button>
              </form>`
            : ''
        }
      </section>
    </div>
  `;
}

export function bindAttendanceHistoryEvents(root) {
  root.querySelector('#hist-prev-month')?.addEventListener('click', () => {
    viewMonth -= 1;
    if (viewMonth < 0) {
      viewMonth = 11;
      viewYear -= 1;
    }
    store.notify();
  });

  root.querySelector('#hist-next-month')?.addEventListener('click', () => {
    viewMonth += 1;
    if (viewMonth > 11) {
      viewMonth = 0;
      viewYear += 1;
    }
    store.notify();
  });

  root.querySelectorAll('[data-pick-date]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedDate = btn.dataset.pickDate;
      store.notify();
    });
  });

  root.querySelectorAll('[data-hist-mark]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const subject_id = btn.dataset.sub;
      const period = Number(btn.dataset.period);
      const status = btn.dataset.status;
      const existing = store.data.attendance_records.find(
        (r) => r.subject_id === subject_id && r.date === selectedDate && r.period === period
      );
      store.markAttendance({
        subject_id,
        date: selectedDate,
        period,
        status: existing?.status === status ? '' : status,
      });
    });
  });

  root.querySelector('#hist-add-extra')?.addEventListener('submit', (e) => {
    e.preventDefault();
    store.markAttendance({
      subject_id: root.querySelector('#extra-sub').value,
      date: selectedDate,
      period: Number(root.querySelector('#extra-period').value),
      status: root.querySelector('#extra-status').value,
    });
  });
}
