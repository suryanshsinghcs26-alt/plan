export const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function uid(prefix = 'id') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function todayISO() {
  return toLocalISO(new Date());
}

export function toLocalISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDaysISO(iso, delta) {
  const dt = parseISO(iso);
  dt.setDate(dt.getDate() + delta);
  return toLocalISO(dt);
}

export function getWeekdayFromISO(iso) {
  return parseISO(iso).getDay(); // 0=Sunday..6=Saturday
}

export function formatDateHuman(iso) {
  const dt = parseISO(iso);
  return dt.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatMonthTitle(year, monthIndex) {
  return new Date(year, monthIndex, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

export function getDaysInMonth(year, monthIndex) {
  const count = new Date(year, monthIndex + 1, 0).getDate();
  const list = [];
  for (let d = 1; d <= count; d++) {
    list.push(toLocalISO(new Date(year, monthIndex, d)));
  }
  return list;
}

export function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatHoursMinutes(totalSeconds) {
  const mins = Math.round(Math.max(0, totalSeconds) / 60);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h 0m`;
  return `${h}h ${m}m`;
}

export function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function classifyPercentage(pct, target) {
  if (pct === null) return 'on';
  if (pct < target) return 'below';
  if (pct < target + 5) return 'close';
  return 'on';
}

/**
 * Computes attendance metrics, bunk simulation (1..3 skips),
 * safe-to-bunk buffer, and exact recovery count N.
 */
export function computeSubjectStats(subject, records) {
  const target = Number(subject.target_percentage ?? 75);
  const targetRatio = target / 100;
  const mine = records.filter((r) => r.subject_id === subject.id);

  let attended = 0;
  let absent = 0;
  let cancelled = 0;

  for (const r of mine) {
    if (r.status === 'present') attended += 1;
    else if (r.status === 'absent') absent += 1;
    else if (r.status === 'cancelled') cancelled += 1;
  }

  const total = attended + absent;
  const pct = total > 0 ? (attended / total) * 100 : null;
  const status = classifyPercentage(pct, target);

  // Recovery: smallest integer N >= 0 where (attended + N)/(total + N) >= targetRatio
  let recoveryNeeded = 0;
  if (total > 0 && pct < target) {
    if (target >= 100 && absent > 0) {
      recoveryNeeded = Infinity;
    } else {
      let n = Math.max(0, Math.ceil((targetRatio * total - attended) / (1 - targetRatio)));
      while ((attended + n) / (total + n) + 1e-12 < targetRatio && n < 10000) {
        n += 1;
      }
      recoveryNeeded = n;
    }
  }

  // Safe to bunk: largest integer K >= 0 where attended / (total + K) >= targetRatio
  let safeToBunk = 0;
  if (total > 0 && pct >= target && targetRatio > 0) {
    let k = Math.max(0, Math.floor(attended / targetRatio - total));
    while (k > 0 && attended / (total + k) + 1e-12 < targetRatio) {
      k -= 1;
    }
    while (attended / (total + k + 1) + 1e-12 >= targetRatio && k < 10000) {
      k += 1;
    }
    safeToBunk = k;
  }

  const bunkPreview = [1, 2, 3].map((skip) => {
    const nextTotal = total + skip;
    const nextPct = nextTotal > 0 ? (attended / nextTotal) * 100 : 0;
    return {
      skip,
      pct: nextPct,
      status: classifyPercentage(nextPct, target),
    };
  });

  return {
    attended,
    absent,
    cancelled,
    total,
    pct,
    target,
    status,
    recoveryNeeded,
    safeToBunk,
    bunkPreview,
  };
}

export function diffDaysISO(fromISO, toISO) {
  const a = parseISO(fromISO);
  const b = parseISO(toISO);
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

/**
 * Counts scheduled timetable classes for a subject from today up to (examDate - 1),
 * avoiding double-counting slots already marked today in attendance_records.
 */
export function countRemainingClassesBeforeExam(subjectId, timetableSlots, attendanceRecords, examDate, today) {
  if (!examDate || examDate <= today) return 0;
  const subSlots = timetableSlots.filter((sl) => sl.subject_id === subjectId);
  if (!subSlots.length) return 0;

  const slotsByWeekday = [0, 0, 0, 0, 0, 0, 0];
  for (const sl of subSlots) {
    if (sl.weekday >= 0 && sl.weekday <= 6) slotsByWeekday[sl.weekday] += 1;
  }

  // Count unmarked scheduled slots for today
  const todayMarkedPeriods = new Set(
    attendanceRecords
      .filter((r) => r.subject_id === subjectId && r.date === today)
      .map((r) => r.period)
  );
  const todayWd = getWeekdayFromISO(today);
  let count = subSlots.filter((sl) => sl.weekday === todayWd && !todayMarkedPeriods.has(sl.period)).length;

  // Count all scheduled slots from tomorrow until examDate (exclusive)
  let cursor = addDaysISO(today, 1);
  let guard = 0;
  while (cursor < examDate && guard < 400) {
    count += slotsByWeekday[getWeekdayFromISO(cursor)];
    cursor = addDaysISO(cursor, 1);
    guard += 1;
  }
  return count;
}

/**
 * Computes whether a subject can match the semester exam attendance criteria
 * before examDate using the weekly timetable + current attendance records.
 */
export function computeExamSubjectPlan(subject, timetableSlots, attendanceRecords, examSettings, today = todayISO()) {
  const stats = computeSubjectStats(subject, attendanceRecords);
  const criteriaPct =
    examSettings?.criteria_mode === 'subject'
      ? Number(subject.target_percentage ?? 75)
      : Math.min(100, Math.max(1, Number(examSettings?.global_criteria ?? 75)));
  const ratio = criteriaPct / 100;
  const examDate = examSettings?.date || addDaysISO(today, 30);
  const daysLeft = diffDaysISO(today, examDate);
  const remainingClasses = countRemainingClassesBeforeExam(
    subject.id,
    timetableSlots,
    attendanceRecords,
    examDate,
    today
  );

  const finalTotal = stats.total + remainingClasses;
  const maxAttended = stats.attended + remainingClasses;
  const maxPossiblePct = finalTotal > 0 ? (maxAttended / finalTotal) * 100 : null;
  const minPossiblePct = finalTotal > 0 ? (stats.attended / finalTotal) * 100 : null;

  let mustAttend = 0;
  if (finalTotal > 0) {
    mustAttend = Math.max(0, Math.ceil(ratio * finalTotal - stats.attended));
    while (mustAttend <= finalTotal && (stats.attended + mustAttend) / finalTotal + 1e-12 < ratio) {
      mustAttend += 1;
    }
  }

  const canMatch = finalTotal === 0 ? true : mustAttend <= remainingClasses;
  const canBunkBeforeExam = canMatch ? Math.max(0, remainingClasses - mustAttend) : 0;

  // Extra classes needed beyond scheduled timetable if shortfall exists
  let extraClassesNeeded = 0;
  if (!canMatch) {
    if (ratio >= 1) {
      extraClassesNeeded = stats.absent > 0 ? Infinity : 0;
    } else {
      let ex = Math.max(1, Math.ceil((ratio * finalTotal - maxAttended) / (1 - ratio)));
      while ((maxAttended + ex) / (finalTotal + ex) + 1e-12 < ratio && ex < 10000) {
        ex += 1;
      }
      extraClassesNeeded = ex;
    }
  }

  // Consecutive classes needed right now (before skipping any) to hit criteriaPct
  let consecutiveNeeded = 0;
  if (stats.total > 0 && stats.pct < criteriaPct) {
    if (ratio >= 1) consecutiveNeeded = Infinity;
    else {
      let n = Math.max(0, Math.ceil((ratio * stats.total - stats.attended) / (1 - ratio)));
      while ((stats.attended + n) / (stats.total + n) + 1e-12 < ratio && n < 10000) {
        n += 1;
      }
      consecutiveNeeded = n;
    }
  }

  const alreadyEligible = stats.pct !== null && stats.pct >= criteriaPct;
  const willStayEligibleIfSkipAll = minPossiblePct !== null && minPossiblePct >= criteriaPct;

  let state = 'ontrack'; // 'safe' | 'ontrack' | 'tight' | 'risk' | 'noslots'
  if (daysLeft <= 0) {
    state = alreadyEligible || stats.pct === null ? 'safe' : 'risk';
  } else if (remainingClasses === 0 && !alreadyEligible && stats.total > 0) {
    state = 'noslots';
  } else if (!canMatch) {
    state = 'risk';
  } else if (willStayEligibleIfSkipAll) {
    state = 'safe';
  } else if (canBunkBeforeExam <= 2 || !alreadyEligible) {
    state = 'tight';
  }

  return {
    stats,
    criteriaPct,
    daysLeft,
    remainingClasses,
    finalTotal,
    mustAttend,
    canBunkBeforeExam,
    canMatch,
    maxPossiblePct,
    minPossiblePct,
    extraClassesNeeded,
    consecutiveNeeded,
    alreadyEligible,
    willStayEligibleIfSkipAll,
    state,
  };
}

/**
 * Computes LeetCode-style coding streak metrics from solutions list.
 */
export function computeCodingStreakStats(solutions, today = todayISO()) {
  const countsByDate = {};
  for (const s of solutions) {
    countsByDate[s.solved_date] = (countsByDate[s.solved_date] || 0) + 1;
  }

  const activeDates = Object.keys(countsByDate).sort();
  let currentStreak = 0;
  let cursor = countsByDate[today] ? today : addDaysISO(today, -1);
  while (countsByDate[cursor]) {
    currentStreak += 1;
    cursor = addDaysISO(cursor, -1);
  }

  let maxStreak = 0;
  let run = 0;
  let prev = null;
  for (const d of activeDates) {
    if (prev && addDaysISO(prev, 1) === d) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > maxStreak) maxStreak = run;
    prev = d;
  }

  const solvedToday = countsByDate[today] || 0;
  return {
    countsByDate,
    activeDays: activeDates.length,
    totalSolves: solutions.length,
    currentStreak,
    maxStreak,
    solvedToday,
    streakAliveToday: solvedToday > 0,
  };
}

/**
 * Lightweight single-pass syntax highlighter returning safe escaped HTML spans.
 */
export function highlightCode(code) {
  if (!code) return '';
  const tokenRe =
    /(\/\/[^\n]*|#[^\n]*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\b(const|let|var|function|return|if|else|for|while|switch|case|break|continue|class|public|private|static|void|int|long|double|float|bool|boolean|char|string|vector|def|import|from|export|async|await|try|catch|new|true|false|null|None|self|this)\b|\b(\d+(?:\.\d+)?)\b/g;

  let out = '';
  let lastIndex = 0;
  for (const m of code.matchAll(tokenRe)) {
    out += esc(code.slice(lastIndex, m.index));
    const [full, cmt, str, kw, num] = m;
    if (cmt) out += `<span class="tok-cmt">${esc(cmt)}</span>`;
    else if (str) out += `<span class="tok-str">${esc(str)}</span>`;
    else if (kw) out += `<span class="tok-kw">${esc(kw)}</span>`;
    else if (num) out += `<span class="tok-num">${esc(num)}</span>`;
    else out += esc(full);
    lastIndex = m.index + full.length;
  }
  out += esc(code.slice(lastIndex));
  return out;
}

export function animateCounters(root = document) {
  const els = root.querySelectorAll('[data-count-to]');
  for (const el of els) {
    const target = Number(el.dataset.countTo);
    if (!Number.isFinite(target)) continue;
    const decimals = Number(el.dataset.decimals ?? 0);
    const suffix = el.dataset.suffix ?? '';
    const prefix = el.dataset.prefix ?? '';
    const duration = 520;
    const start = performance.now();

    const step = (now) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const val = target * eased;
      el.textContent = `${prefix}${val.toFixed(decimals)}${suffix}`;
      if (p < 1) requestAnimationFrame(step);
      else el.textContent = `${prefix}${target.toFixed(decimals)}${suffix}`;
    };
    requestAnimationFrame(step);
  }
}

export function showToast(message, emoji = '✨') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span>${esc(emoji)}</span><span>${esc(message)}</span>`;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(6px)';
    el.style.transition = 'all 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, 2900);
}

export const HABIT_AREAS = [
  { key: 'Mind', label: 'MIND', weight: 20, color: '#4B5694', subtitle: '20% · Walk, Focus & Reading (7d)' },
  { key: 'Body', label: 'BODY', weight: 20, color: '#2F6B55', subtitle: '20% · Fitness (3d), Sleep (5d), Food (5d)' },
  { key: 'Career', label: 'CAREER', weight: 50, color: '#B76E1D', subtitle: '50% · Depth (5d) & Breadth (2d)' },
  { key: 'AI', label: 'AI', weight: 10, color: '#8C4A63', subtitle: '10% · New AI Tools & Arsenal (1/mo)' },
];

export function getHabitGrade(scorePct, { isArea = false, notStarted = false, missedWeek = false, keepingUp = false } = {}) {
  if (notStarted) return { label: 'NOT STARTED', tone: 'neutral' };
  if (missedWeek) return { label: 'YOU MISSED THE WEEK', tone: 'coral' };
  if (scorePct >= 150) return { label: 'SUPERHUMAN', tone: 'indigo' };
  if (scorePct >= 101) return { label: 'OVERACHIEVER', tone: 'sage' };
  if (Math.round(scorePct) === 100 || (scorePct >= 99.5 && scorePct < 101)) {
    return { label: 'TARGET ACHIEVED', tone: 'sage' };
  }
  if (scorePct >= 75) return { label: 'STRONG', tone: 'sage' };
  if (keepingUp && scorePct > 0) return { label: 'ON TRACK', tone: 'amber' };
  return {
    label: isArea ? 'YOU NEED TO WORK ON THIS' : 'YOU NEED TO WORK HARD',
    tone: 'coral',
  };
}

function getMonthWeekBuckets(year, monthIndex) {
  const days = getDaysInMonth(year, monthIndex);
  const ranges = [
    [1, 7],
    [8, 14],
    [15, 21],
    [22, 28],
    [29, days.length],
  ];
  return ranges
    .filter(([start, end]) => start <= days.length && end >= start)
    .map(([start, end], idx) => ({
      index: idx + 1,
      label: `WEEK ${idx + 1}`,
      rangeLabel: `${new Date(year, monthIndex, 1).toLocaleDateString('en-US', { month: 'short' })} ${start}–${end}`,
      days: days.slice(start - 1, end),
    }));
}

export function computeHabitMonthStats(habits, habitLogs, year, monthIndex, today = todayISO()) {
  const days = getDaysInMonth(year, monthIndex);
  const weeks = getMonthWeekBuckets(year, monthIndex);
  const monthPrefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  const isCurrentMonth = today.startsWith(monthPrefix);
  const isFutureMonth = days[0] > today;

  const dailyPulse = {};
  let greenDays = 0;
  for (const iso of days) {
    const map = habitLogs[iso] || {};
    const count = habits.reduce((acc, h) => acc + (map[h.id] ? 1 : 0), 0);
    dailyPulse[iso] = { count, green: count >= 5 };
    if (count >= 5) greenDays += 1;
  }

  // Monthly target per habit = weeklyTarget * (daysInMonth / 7), or monthly target directly
  const scoreForPeriod = (periodDays, isWeek = false) => {
    const len = periodDays.length;
    const areaResults = {};
    let totalWeighted = 0;
    let activeWeightSum = 0;

    for (const area of HABIT_AREAS) {
      const areaHabits = habits.filter((h) => h.area === area.key);
      if (!areaHabits.length) {
        areaResults[area.key] = { score: 0, ticks: 0, grade: getHabitGrade(0, { isArea: true, notStarted: true }) };
        continue;
      }

      let ratioSum = 0;
      let areaTicks = 0;
      for (const h of areaHabits) {
        let ticks = 0;
        for (const iso of periodDays) {
          if (habitLogs[iso]?.[h.id]) ticks += 1;
        }
        // For AI monthly habit in a week view, credit if ticked in the month so weekly score reflects it
        if (isWeek && h.frequency === 'monthly' && ticks === 0) {
          const monthHasTick = days.some((iso) => habitLogs[iso]?.[h.id]);
          if (monthHasTick) ticks = h.target;
        }
        areaTicks += ticks;
        const scaledTarget =
          h.frequency === 'monthly'
            ? Math.max(1, h.target)
            : Math.max(0.25, (h.target * len) / 7);
        let ratio = ticks / scaledTarget;
        if (!h.allow_over_100) ratio = Math.min(1, ratio);
        ratioSum += ratio;
      }

      const areaPct = (ratioSum / areaHabits.length) * 100;
      areaResults[area.key] = {
        score: areaPct,
        ticks: areaTicks,
        grade: getHabitGrade(areaPct, { isArea: true, notStarted: isFutureMonth }),
      };
      totalWeighted += areaPct * area.weight;
      activeWeightSum += area.weight;
    }

    const overall = activeWeightSum > 0 ? totalWeighted / activeWeightSum : 0;
    return { overall, areaResults };
  };

  const monthCalc = scoreForPeriod(days, false);
  const elapsedFraction = isCurrentMonth
    ? Math.max(1, Number(today.slice(-2))) / days.length
    : days[days.length - 1] <= today
    ? 1
    : 0;
  const monthKeepingUp = elapsedFraction > 0 && monthCalc.overall >= 50 * elapsedFraction;
  const overallGrade = getHabitGrade(monthCalc.overall, {
    notStarted: isFutureMonth,
    keepingUp: monthKeepingUp,
  });

  const weekStats = weeks.map((wk) => {
    const firstDay = wk.days[0];
    const lastDay = wk.days[wk.days.length - 1];
    const notStarted = firstDay > today;
    const ended = lastDay < today;
    const calc = scoreForPeriod(wk.days, true);
    const coreTicks =
      (calc.areaResults.Mind?.ticks || 0) +
      (calc.areaResults.Body?.ticks || 0) +
      (calc.areaResults.Career?.ticks || 0);
    const missedWeek = ended && coreTicks === 0;
    const wkKeepingUp = !notStarted && !ended && calc.overall >= 35;

    return {
      ...wk,
      score: calc.overall,
      grade: getHabitGrade(calc.overall, { notStarted, missedWeek, keepingUp: wkKeepingUp }),
      areaResults: calc.areaResults,
    };
  });

  return {
    days,
    dailyPulse,
    greenDays,
    overallScore: monthCalc.overall,
    overallGrade,
    areaResults: monthCalc.areaResults,
    weekStats,
  };
}

export function computeHabitYearStats(habits, habitLogs, year, today = todayISO()) {
  const months = [];
  let sumScores = 0;
  let startedMonths = 0;
  let totalGreenDays = 0;

  for (let m = 0; m < 12; m++) {
    const stats = computeHabitMonthStats(habits, habitLogs, year, m, today);
    const monthName = new Date(year, m, 1).toLocaleDateString('en-US', { month: 'long' });
    const started = stats.days[0] <= today;
    if (started) {
      sumScores += stats.overallScore;
      startedMonths += 1;
    }
    totalGreenDays += stats.greenDays;
    months.push({
      monthIndex: m,
      monthName,
      score: stats.overallScore,
      grade: stats.overallGrade,
      greenDays: stats.greenDays,
      areaResults: stats.areaResults,
      started,
    });
  }

  const yearScore = startedMonths > 0 ? sumScores / startedMonths : 0;
  return {
    yearScore,
    yearGrade: getHabitGrade(yearScore, { notStarted: startedMonths === 0, keepingUp: yearScore >= 40 }),
    totalGreenDays,
    months,
  };
}
