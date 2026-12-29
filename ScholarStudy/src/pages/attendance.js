import { navigate } from '../lib/router.js';
import { store } from '../lib/storage.js';
import {
  addDaysISO,
  computeExamSubjectPlan,
  computeSubjectStats,
  diffDaysISO,
  esc,
  showToast,
  todayISO,
} from '../lib/utils.js';

let selectedSimSubjectId = '';

export function renderAttendancePage() {
  const { subjects, attendance_records, timetable_slots, exam_settings } = store.data;
  const today = todayISO();
  if (!selectedSimSubjectId || !subjects.some((s) => s.id === selectedSimSubjectId)) {
    selectedSimSubjectId = subjects[0]?.id || '';
  }

  const simSubject = subjects.find((s) => s.id === selectedSimSubjectId);
  const simStats = simSubject ? computeSubjectStats(simSubject, attendance_records) : null;

  const totalAttended = subjects.reduce(
    (sum, s) => sum + computeSubjectStats(s, attendance_records).attended,
    0
  );
  const totalClasses = subjects.reduce(
    (sum, s) => sum + computeSubjectStats(s, attendance_records).total,
    0
  );
  const overallPct = totalClasses > 0 ? (totalAttended / totalClasses) * 100 : null;

  const examSettings = exam_settings || {
    name: 'Semester Exams',
    date: addDaysISO(today, 30),
    criteria_mode: 'global',
    global_criteria: 75,
  };
  const daysUntilExam = diffDaysISO(today, examSettings.date);

  const examPlans = subjects.map((sub) => ({
    sub,
    plan: computeExamSubjectPlan(sub, timetable_slots, attendance_records, examSettings, today),
  }));
  const matchableCount = examPlans.filter((x) => x.plan.canMatch && x.plan.state !== 'noslots').length;
  const riskCount = examPlans.filter((x) => x.plan.state === 'risk').length;

  return `
    <div class="page-header animate-in">
      <div>
        <h1 class="page-title">Attendance & Bunk Impact</h1>
        <p class="page-subtitle">Live subject percentages, semester exam eligibility planner, and recovery calculator</p>
      </div>
      <div class="row">
        <span class="badge badge-sage tabular">Overall: ${overallPct === null ? '—' : `${overallPct.toFixed(1)}%`} (${totalAttended}/${totalClasses})</span>
        <button class="btn btn-sm" data-nav="/attendance/history">Open History Calendar</button>
      </div>
    </div>

    ${
      !subjects.length
        ? `<div class="empty-state animate-in">
            No subjects configured yet. Add your subjects and weekly timetable first.
            <div style="margin-top:12px">
              <button class="btn btn-primary" data-nav="/timetable">Go to Timetable</button>
            </div>
          </div>`
        : `
        <div class="grid-3 animate-in stagger-1" style="margin-bottom:22px">
          ${subjects
            .map((sub) => {
              const st = computeSubjectStats(sub, attendance_records);
              const badgeCls =
                st.status === 'below' ? 'badge-coral' : st.status === 'close' ? 'badge-amber' : 'badge-sage';
              const statusText =
                st.pct === null
                  ? 'No classes logged'
                  : st.status === 'below'
                  ? 'Below target'
                  : st.status === 'close'
                  ? 'Close to line'
                  : 'On target';
              const barColor =
                st.status === 'below' ? 'var(--coral)' : st.status === 'close' ? 'var(--amber)' : 'var(--sage)';

              return `
                <article class="card">
                  <div class="card-header" style="margin-bottom:10px">
                    <div class="row" style="gap:8px">
                      <span style="font-size:22px">${esc(sub.emoji)}</span>
                      <strong style="font-size:15px">${esc(sub.name)}</strong>
                    </div>
                    <span class="badge ${badgeCls}">${statusText}</span>
                  </div>

                  <div class="row" style="justify-content:space-between;align-items:baseline;margin-bottom:8px">
                    <div class="mono" style="font-size:28px;font-weight:700"
                      ${st.pct !== null ? `data-count-to="${st.pct.toFixed(1)}" data-decimals="1" data-suffix="%"` : ''}>
                      ${st.pct === null ? '—' : `${st.pct.toFixed(1)}%`}
                    </div>
                    <div class="mono" style="font-size:13px;color:var(--ink-muted)">
                      ${st.attended}/${st.total} · Target ${st.target}%
                    </div>
                  </div>

                  <div class="progress-track" style="margin-bottom:12px">
                    <div class="progress-fill" style="width:${st.pct ?? 0}%;background:${barColor}"></div>
                  </div>

                  <div style="font-size:12.5px;color:var(--ink-muted)">
                    ${
                      st.pct === null
                        ? 'Mark attendance on Today or History.'
                        : st.pct < st.target
                        ? st.recoveryNeeded === Infinity
                          ? `<span style="color:var(--coral)">Cannot reach 100% after an absence.</span>`
                          : `Attend the next <strong style="color:var(--coral)">${st.recoveryNeeded}</strong> class${st.recoveryNeeded === 1 ? '' : 'es'} to reach ${st.target}%.`
                        : `Safe to bunk <strong style="color:var(--sage)">${st.safeToBunk}</strong> class${st.safeToBunk === 1 ? '' : 'es'} and stay ≥ ${st.target}%.`
                    }
                  </div>
                </article>
              `;
            })
            .join('')}
        </div>

        <!-- Semester Exam Target & Before-Exam Criteria Match -->
        <section class="card animate-in stagger-2" style="margin-bottom:22px;border-left:4px solid var(--accent)">
          <div class="card-header">
            <div>
              <h2 class="card-title">🎓 Semester Exam Target — Before-Exam Criteria Match</h2>
              <p class="page-subtitle">Projects remaining timetable classes before your exam date to check eligibility</p>
            </div>
            <span class="badge ${daysUntilExam <= 0 ? 'badge-coral' : daysUntilExam <= 10 ? 'badge-amber' : 'badge-sage'} tabular">
              ${daysUntilExam > 0 ? `${daysUntilExam} day${daysUntilExam === 1 ? '' : 's'} left` : daysUntilExam === 0 ? 'Exam is today' : 'Exam date passed'}
            </span>
          </div>

          <div class="card card-tint" style="padding:14px;margin-bottom:16px">
            <div class="exam-controls-grid">
              <div>
                <label class="label">Exam Name</label>
                <input class="input" id="exam-name-input" type="text" value="${esc(examSettings.name)}" placeholder="e.g. End-Semester Exams" />
              </div>
              <div>
                <label class="label">Exam Start Date</label>
                <div class="row" style="gap:6px;flex-wrap:nowrap">
                  <input class="input" id="exam-date-input" type="date" value="${esc(examSettings.date)}" style="min-width:0" />
                  <button type="button" class="btn btn-sm" data-exam-offset="15" title="15 days from today">+15d</button>
                  <button type="button" class="btn btn-sm" data-exam-offset="30" title="30 days from today">+30d</button>
                </div>
              </div>
              <div>
                <label class="label">Exam Attendance Criteria</label>
                <div class="row" style="gap:6px;flex-wrap:nowrap">
                  <select class="select" id="exam-criteria-mode" style="flex:1;min-width:130px;white-space:nowrap">
                    <option value="global" ${examSettings.criteria_mode === 'global' ? 'selected' : ''}>Common %</option>
                    <option value="subject" ${examSettings.criteria_mode === 'subject' ? 'selected' : ''}>Subject Target</option>
                  </select>
                  ${
                    examSettings.criteria_mode === 'global'
                      ? `<input class="input mono" id="exam-criteria-pct" type="number" min="1" max="100" value="${examSettings.global_criteria}" style="width:66px;flex-shrink:0" />
                         <button type="button" class="pill-btn" data-exam-preset="75" style="padding:5px 9px;font-size:12px;flex-shrink:0">75%</button>
                         <button type="button" class="pill-btn" data-exam-preset="80" style="padding:5px 9px;font-size:12px;flex-shrink:0">80%</button>`
                      : ''
                  }
                </div>
              </div>
            </div>
          </div>

          <div class="row" style="justify-content:space-between;margin-bottom:14px;padding:10px 14px;border-radius:12px;background:var(--bg);border:1px solid var(--border)">
            <div style="font-size:13.5px">
              <strong>${esc(examSettings.name)}</strong> (${esc(examSettings.date)}):
              <strong style="color:var(--sage)">${matchableCount}/${subjects.length}</strong> subject${subjects.length === 1 ? '' : 's'} can match criteria before exam
              ${riskCount > 0 ? `· <strong style="color:var(--coral)">${riskCount} at shortfall risk</strong>` : '· All scheduled subjects on track!'}
            </div>
            <button class="btn btn-sm btn-ghost" data-nav="/timetable">Edit Timetable Slots →</button>
          </div>

          <div class="stack" style="gap:10px">
            ${examPlans
              .map(({ sub, plan }) => {
                const badgeCls =
                  plan.state === 'risk'
                    ? 'badge-coral'
                    : plan.state === 'tight' || plan.state === 'noslots'
                    ? 'badge-amber'
                    : 'badge-sage';
                const badgeLabel =
                  plan.state === 'safe'
                    ? '✅ Criteria Locked'
                    : plan.state === 'ontrack'
                    ? '🟢 On Track'
                    : plan.state === 'tight'
                    ? '🟡 Tight Margin'
                    : plan.state === 'noslots'
                    ? '📅 No Upcoming Slots'
                    : '🔴 Shortfall Risk';
                const fillColor =
                  plan.state === 'risk' ? 'var(--coral)' : plan.state === 'tight' ? 'var(--amber)' : 'var(--sage)';
                const maxPctDisplay = plan.maxPossiblePct === null ? '—' : `${plan.maxPossiblePct.toFixed(1)}%`;
                const curPctDisplay = plan.stats.pct === null ? '—' : `${plan.stats.pct.toFixed(1)}%`;

                let actionMessage = '';
                if (plan.daysLeft <= 0) {
                  actionMessage = plan.alreadyEligible
                    ? `Criteria matched (${curPctDisplay} ≥ ${plan.criteriaPct}%).`
                    : `Exam date reached at ${curPctDisplay} (criteria ${plan.criteriaPct}%).`;
                } else if (plan.remainingClasses === 0 && !plan.alreadyEligible && plan.stats.total > 0) {
                  actionMessage = `No scheduled classes left in timetable before ${examSettings.date}. Add classes in Timetable or adjust exam date.`;
                } else if (!plan.canMatch) {
                  actionMessage = `Even attending all <strong>${plan.remainingClasses}</strong> remaining classes reaches <strong>${maxPctDisplay}</strong> (&lt; ${plan.criteriaPct}%). Need <strong style="color:var(--coral)">${plan.extraClassesNeeded === Infinity ? 'extra' : plan.extraClassesNeeded}</strong> extra/makeup class${plan.extraClassesNeeded === 1 ? '' : 'es'}.`;
                } else if (plan.willStayEligibleIfSkipAll) {
                  actionMessage = `Even if you skip all <strong>${plan.remainingClasses}</strong> classes before exam, you stay at <strong>${plan.minPossiblePct.toFixed(1)}%</strong> (≥ ${plan.criteriaPct}%).`;
                } else {
                  actionMessage = `Attend at least <strong style="color:var(--accent)">${plan.mustAttend}</strong> of <strong>${plan.remainingClasses}</strong> remaining classes before exam (can bunk <strong>${plan.canBunkBeforeExam}</strong>). Max possible: <strong>${maxPctDisplay}</strong>.`;
                }

                return `
                  <div class="list-item" style="flex-direction:column;align-items:stretch;gap:8px">
                    <div class="row" style="justify-content:space-between">
                      <div class="row" style="gap:8px">
                        <span style="font-size:19px">${esc(sub.emoji)}</span>
                        <strong>${esc(sub.name)}</strong>
                        <span class="badge mono">${curPctDisplay} → max ${maxPctDisplay}</span>
                        <span class="badge">Criteria ${plan.criteriaPct}%</span>
                      </div>
                      <div class="row" style="gap:8px">
                        <span class="mono" style="font-size:12px;color:var(--ink-muted)">${plan.remainingClasses} left before exam</span>
                        <span class="badge ${badgeCls}">${badgeLabel}</span>
                      </div>
                    </div>

                    <div class="exam-meter" title="Current ${curPctDisplay} · Max before exam ${maxPctDisplay} · Criteria ${plan.criteriaPct}%">
                      <div class="exam-meter-fill" style="width:${Math.min(100, plan.maxPossiblePct ?? 0)}%;background:${fillColor};opacity:0.35;position:absolute;inset:0 auto 0 0"></div>
                      <div class="exam-meter-fill" style="width:${Math.min(100, plan.stats.pct ?? 0)}%;background:${fillColor};position:relative"></div>
                      <div class="exam-meter-target-line" style="left:${Math.min(99, plan.criteriaPct)}%"></div>
                    </div>

                    <div style="font-size:12.5px;color:var(--ink-muted)">
                      ${actionMessage}
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </section>

        <section class="card animate-in stagger-3">
          <div class="card-header">
            <div>
              <h2 class="card-title">🔮 “What if I bunk?” & Recovery Calculator</h2>
              <p class="page-subtitle">Pick a subject to preview skipping 1, 2, or 3 upcoming classes</p>
            </div>
            <div style="min-width:220px">
              <select class="select" id="sim-subject-select">
                ${subjects
                  .map(
                    (s) =>
                      `<option value="${esc(s.id)}" ${s.id === selectedSimSubjectId ? 'selected' : ''}>${esc(s.emoji)} ${esc(s.name)}</option>`
                  )
                  .join('')}
              </select>
            </div>
          </div>

          ${
            simStats
              ? `
              <div class="grid-3" style="margin-bottom:16px">
                ${simStats.bunkPreview
                  .map((b) => {
                    const bBadge =
                      b.status === 'below' ? 'badge-coral' : b.status === 'close' ? 'badge-amber' : 'badge-sage';
                    const drop = simStats.pct !== null ? simStats.pct - b.pct : 0;
                    return `
                      <div class="kpi-card">
                        <div class="kpi-label">Skip next ${b.skip} class${b.skip === 1 ? '' : 'es'}</div>
                        <div class="kpi-value tabular">${b.pct.toFixed(1)}%</div>
                        <div class="row" style="margin-top:6px;justify-content:space-between">
                          <span class="badge ${bBadge}">
                            ${b.status === 'below' ? 'Drops below target' : b.status === 'close' ? 'Close to line' : 'Still safe'}
                          </span>
                          <span class="mono" style="font-size:12px;color:var(--ink-muted)">
                            ${simStats.pct !== null ? `-${drop.toFixed(1)}%` : ''}
                          </span>
                        </div>
                      </div>
                    `;
                  })
                  .join('')}
              </div>

              <div class="card card-tint" style="padding:16px">
                ${
                  simStats.pct === null
                    ? `<strong>No recorded classes yet for ${esc(simSubject.name)}.</strong>`
                    : simStats.pct < simStats.target
                    ? simStats.recoveryNeeded === Infinity
                      ? `<strong>Recovery impossible for 100% target</strong> once an absence is recorded.`
                      : `<strong>Recovery answer:</strong> Attend the next <span class="badge badge-coral mono" style="font-size:14px">${simStats.recoveryNeeded}</span> consecutive class${simStats.recoveryNeeded === 1 ? '' : 'es'} of <strong>${esc(simSubject.name)}</strong> to get back to <strong>${simStats.target}%</strong> (${simStats.attended + simStats.recoveryNeeded}/${simStats.total + simStats.recoveryNeeded}).`
                    : `<strong>You are on track!</strong> You can bunk up to <span class="badge badge-sage mono" style="font-size:14px">${simStats.safeToBunk}</span> class${simStats.safeToBunk === 1 ? '' : 'es'} of <strong>${esc(simSubject.name)}</strong> and remain at or above <strong>${simStats.target}%</strong>.`
                }
              </div>
              `
              : ''
          }
        </section>
      `
    }
  `;
}

export function bindAttendanceEvents(root) {
  root.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', () => navigate(el.dataset.nav));
  });
  root.querySelector('#sim-subject-select')?.addEventListener('change', (e) => {
    selectedSimSubjectId = e.target.value;
    store.notify();
  });

  root.querySelector('#exam-name-input')?.addEventListener('change', (e) => {
    store.updateExamSettings({ name: e.target.value.trim() || 'Semester Exams' });
  });

  root.querySelector('#exam-date-input')?.addEventListener('change', (e) => {
    if (e.target.value) store.updateExamSettings({ date: e.target.value });
  });

  root.querySelectorAll('[data-exam-offset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const days = Number(btn.dataset.examOffset);
      store.updateExamSettings({ date: addDaysISO(todayISO(), days) });
      showToast(`Exam date set to +${days} days.`, '🎓');
    });
  });

  root.querySelector('#exam-criteria-mode')?.addEventListener('change', (e) => {
    store.updateExamSettings({ criteria_mode: e.target.value });
  });

  root.querySelector('#exam-criteria-pct')?.addEventListener('change', (e) => {
    const val = Math.min(100, Math.max(1, Number(e.target.value) || 75));
    store.updateExamSettings({ global_criteria: val });
  });

  root.querySelectorAll('[data-exam-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.updateExamSettings({ global_criteria: Number(btn.dataset.examPreset) });
    });
  });
}
