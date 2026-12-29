import { bindShellEvents, getTimerDisplayClock, renderShell } from './components/shell.js';
import { renderProgressRing } from './lib/charts.js';
import { resolveGuardedRoute, setOnNavigate } from './lib/router.js';
import { getTheme, loginDemoUser, setTheme, store } from './lib/storage.js';
import { animateCounters, formatClock } from './lib/utils.js';
import { bindAttendanceHistoryEvents, renderAttendanceHistoryPage } from './pages/attendance-history.js';
import { bindAttendanceEvents, renderAttendancePage } from './pages/attendance.js';
import { bindAuthEvents, renderAuthPage } from './pages/auth.js';
import { bindCodingEvents, renderCodingPage } from './pages/coding.js';
import { bindHabitsEvents, renderHabitsPage } from './pages/habits.js';
import { bindStatsEvents, renderStatsPage } from './pages/stats.js';
import { bindTasksEvents, renderTasksPage } from './pages/tasks.js';
import { bindTimetableEvents, renderTimetablePage } from './pages/timetable.js';
import { bindTodayEvents, renderTodayPage } from './pages/today.js';

const PAGES = {
  '/': { render: renderTodayPage, bind: bindTodayEvents },
  '/attendance': { render: renderAttendancePage, bind: bindAttendanceEvents },
  '/attendance/history': { render: renderAttendanceHistoryPage, bind: bindAttendanceHistoryEvents },
  '/timetable': { render: renderTimetablePage, bind: bindTimetableEvents },
  '/tasks': { render: renderTasksPage, bind: bindTasksEvents },
  '/stats': { render: renderStatsPage, bind: bindStatsEvents },
  '/coding': { render: renderCodingPage, bind: bindCodingEvents },
  '/habits': { render: renderHabitsPage, bind: bindHabitsEvents },
};

function renderApp() {
  const app = document.getElementById('app');
  if (!app) return;

  const path = resolveGuardedRoute();
  if (path === '/auth') {
    app.innerHTML = renderAuthPage();
    bindAuthEvents(app);
    return;
  }

  const page = PAGES[path] || PAGES['/'];
  app.innerHTML = renderShell(path, page.render());
  bindShellEvents(app);
  page.bind(app);
  animateCounters(app);
}

// Smooth 1-second live timer tick without destroying focused inputs
setInterval(() => {
  if (!store.session || !store.data.timer.running) return;
  const clockText = getTimerDisplayClock();

  const miniClock = document.getElementById('mini-timer-clock');
  if (miniClock) miniClock.textContent = clockText;

  const mobileBadge = document.getElementById('mobile-timer-badge');
  if (mobileBadge) mobileBadge.textContent = clockText;

  const todayRing = document.getElementById('today-timer-ring');
  if (todayRing) {
    const t = store.data.timer;
    const elapsed = store.getElapsedTimerSeconds();
    let pct = ((elapsed % 3600) / 3600) * 100;
    let timeText = formatClock(elapsed);
    let label = 'Focusing';
    if (t.mode === 'pomodoro' || t.mode === 'custom') {
      const target = t.targetSec || 1500;
      const rem = Math.max(0, target - elapsed);
      pct = Math.min(100, (elapsed / target) * 100);
      timeText = formatClock(rem);
      label = rem === 0 ? 'Complete!' : t.mode === 'pomodoro' ? 'Pomodoro' : 'Focus';
    }
    todayRing.innerHTML = renderProgressRing(pct, { timeText, label });
  }
}, 1000);

if (window.__SCHOLAR_PREVIEW_AUTO_DEMO__ && !store.session && !sessionStorage.getItem('scholar_preview_logged_out')) {
  loginDemoUser();
  store.refreshSession();
}

setTheme(getTheme());
setOnNavigate(() => renderApp());
window.addEventListener('popstate', () => renderApp());
window.addEventListener('hashchange', () => renderApp());
store.subscribe(() => renderApp());

renderApp();
