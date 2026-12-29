import { icons } from '../lib/icons.js';
import { navigate } from '../lib/router.js';
import {
  createSeedDemoData,
  getAppConfig,
  getTheme,
  saveAppConfig,
  setTheme,
  store,
} from '../lib/storage.js';
import { esc, formatClock, formatHoursMinutes, showToast } from '../lib/utils.js';

const NAV_ITEMS = [
  { path: '/', label: 'Today', icon: 'home' },
  { path: '/attendance', label: 'Attendance', icon: 'percent' },
  { path: '/attendance/history', label: 'History', icon: 'calendar' },
  { path: '/timetable', label: 'Timetable', icon: 'grid' },
  { path: '/tasks', label: 'Tasks', icon: 'checkSquare' },
  { path: '/stats', label: 'Stats', icon: 'barChart' },
  { path: '/coding', label: 'Coding', icon: 'code' },
  { path: '/habits', label: 'Habits', icon: 'flame' },
];

export function renderShell(currentPath, pageHtml) {
  const user = store.session;
  const theme = getTheme();
  const initial = (user?.name || user?.email || 'S')[0].toUpperCase();
  const timerRunning = store.data.timer.running;
  const timerDisplay = getTimerDisplayClock();

  return `
    <div class="app-shell">
      <aside class="sidebar">
        <div class="brand">
          <div class="brand-mark">S</div>
          <div class="brand-text">
            <strong>ScholarStudy</strong>
            <span>Personal Study Companion</span>
          </div>
        </div>

        <nav class="nav-list" aria-label="Main navigation">
          ${NAV_ITEMS.map(
            (item) => `
            <a href="${item.path}" class="nav-link ${currentPath === item.path ? 'active' : ''}" data-nav="${item.path}">
              ${icons[item.icon]}
              <span>${esc(item.label)}</span>
            </a>
          `
          ).join('')}
        </nav>

        <div class="mini-timer-card">
          <div class="mini-timer-top">
            <span>${store.data.timer.mode === 'pomodoro' ? 'Pomodoro' : store.data.timer.mode === 'custom' ? 'Focus' : 'Stopwatch'}</span>
            <span class="mini-timer-dot ${timerRunning ? 'running' : ''}" id="mini-timer-dot"></span>
          </div>
          <div class="mini-timer-clock" id="mini-timer-clock">${esc(timerDisplay)}</div>
          <div class="mini-timer-actions">
            <button class="btn btn-sm ${timerRunning ? '' : 'btn-primary'}" id="mini-timer-toggle" style="flex:1">
              ${timerRunning ? `${icons.pause} Pause` : `${icons.play} Start`}
            </button>
            <button class="btn btn-sm" id="mini-timer-stop" title="Stop & save session">
              ${icons.stop}
            </button>
          </div>
        </div>

        <div class="sidebar-footer">
          <div class="row" style="gap:6px">
            <button class="btn btn-sm" id="btn-theme-toggle" style="flex:1" title="Toggle light/dark paper theme">
              ${theme === 'dark' ? `${icons.sun} Light` : `${icons.moon} Dark`}
            </button>
            <button class="btn btn-sm" id="btn-open-settings" style="flex:1">
              ${icons.settings} Settings
            </button>
          </div>
          <div class="user-pill">
            <div class="row" style="gap:8px;min-width:0;flex:1">
              <div class="user-avatar">${esc(initial)}</div>
              <div style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                <div style="font-weight:600;overflow:hidden;text-overflow:ellipsis">${esc(user?.name || 'Scholar')}</div>
              </div>
            </div>
            <button class="btn btn-ghost btn-icon btn-sm" id="btn-logout" title="Sign out">
              ${icons.logout}
            </button>
          </div>
        </div>
      </aside>

      <div class="main-area">
        <header class="topbar-mobile">
          <div class="row" style="gap:8px">
            <div class="brand-mark" style="width:30px;height:30px;font-size:15px">S</div>
            <strong class="serif">ScholarStudy</strong>
          </div>
          <div class="row" style="gap:6px">
            <span class="badge mono" id="mobile-timer-badge">${esc(timerDisplay)}</span>
            <button class="btn btn-sm btn-icon" id="btn-theme-mobile">${theme === 'dark' ? icons.sun : icons.moon}</button>
            <button class="btn btn-sm btn-icon" id="btn-settings-mobile">${icons.settings}</button>
            <button class="btn btn-sm btn-icon" id="btn-logout-mobile">${icons.logout}</button>
          </div>
        </header>

        <main class="page-container">
          ${pageHtml}
        </main>
      </div>

      <nav class="bottom-nav-mobile" aria-label="Mobile navigation">
        ${[
          { path: '/', label: 'Today', icon: 'home' },
          { path: '/attendance', label: 'Attend', icon: 'percent' },
          { path: '/timetable', label: 'Schedule', icon: 'grid' },
          { path: '/tasks', label: 'Tasks', icon: 'checkSquare' },
          { path: '/stats', label: 'Stats', icon: 'barChart' },
          { path: '/coding', label: 'Coding', icon: 'code' },
          { path: '/habits', label: 'Habits', icon: 'flame' },
        ]
          .map(
            (item) => `
          <a href="${item.path}" class="${currentPath === item.path ? 'active' : ''}" data-nav="${item.path}">
            <span style="width:18px;height:18px;display:inline-flex">${icons[item.icon]}</span>
            <span>${esc(item.label)}</span>
          </a>
        `
          )
          .join('')}
      </nav>
    </div>
  `;
}

export function getTimerDisplayClock() {
  const t = store.data.timer;
  const elapsed = store.getElapsedTimerSeconds();
  if (t.mode === 'pomodoro' || t.mode === 'custom') {
    const remaining = Math.max(0, (t.targetSec || 1500) - elapsed);
    return formatClock(remaining);
  }
  return formatClock(elapsed);
}

export function bindShellEvents(root) {
  root.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      navigate(el.dataset.nav);
    });
  });

  const toggleTheme = () => {
    const next = getTheme() === 'dark' ? 'light' : 'dark';
    setTheme(next);
    store.notify();
  };
  root.querySelector('#btn-theme-toggle')?.addEventListener('click', toggleTheme);
  root.querySelector('#btn-theme-mobile')?.addEventListener('click', toggleTheme);

  const doLogout = () => {
    store.logout();
    navigate('/auth');
  };
  root.querySelector('#btn-logout')?.addEventListener('click', doLogout);
  root.querySelector('#btn-logout-mobile')?.addEventListener('click', doLogout);

  root.querySelector('#btn-open-settings')?.addEventListener('click', openSettingsModal);
  root.querySelector('#btn-settings-mobile')?.addEventListener('click', openSettingsModal);

  root.querySelector('#mini-timer-toggle')?.addEventListener('click', () => {
    if (store.data.timer.running) store.pauseTimer();
    else store.startTimer();
  });

  root.querySelector('#mini-timer-stop')?.addEventListener('click', () => {
    const secs = store.stopAndLogTimer();
    if (secs >= 5) {
      showToast(`Logged ${formatHoursMinutes(secs)} study session!`, '⏱️');
    } else {
      showToast('Timer reset (sessions under 5s are not saved).', '⏱️');
    }
  });
}

export function openSettingsModal() {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;
  const cfg = getAppConfig();

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="settings-backdrop">
      <div class="modal-panel">
        <div class="card-header">
          <h2 class="card-title" style="font-size:19px">${icons.settings} Settings, AI & Cloud Backup</h2>
          <button class="btn btn-ghost btn-icon" id="close-settings">${icons.x}</button>
        </div>

        <div class="stack">
          <div class="card card-tint" style="padding:14px">
            <div style="font-weight:700;margin-bottom:6px">AI Features (Optional Gemini Key)</div>
            <p style="font-size:13px;color:var(--ink-muted);margin:0 0 10px">
              Enables AI-generated daily quotes and AI timetable photo scanning. Stored only in your browser.
            </p>
            <div class="grid-2" style="gap:10px">
              <div>
                <label class="label">Gemini API Key</label>
                <input class="input" type="password" id="cfg-gemini-key" value="${esc(cfg.geminiApiKey || '')}" placeholder="AIza..." />
              </div>
              <div>
                <label class="label">Gemini Model</label>
                <input class="input" type="text" id="cfg-gemini-model" value="${esc(cfg.geminiModel || 'gemini-2.5-flash')}" />
              </div>
            </div>
          </div>

          <div class="card card-tint" style="padding:14px">
            <div style="font-weight:700;margin-bottom:6px">Cloud Sync (Optional Supabase)</div>
            <p style="font-size:13px;color:var(--ink-muted);margin:0 0 10px">
              Connect your Supabase project (see <code>supabase/migrations/001_initial_schema.sql</code>) for email/password cloud auth & sync.
            </p>
            <div class="grid-2" style="gap:10px">
              <div>
                <label class="label">Supabase Project URL</label>
                <input class="input" type="url" id="cfg-sb-url" value="${esc(cfg.supabaseUrl || '')}" placeholder="https://xyz.supabase.co" />
              </div>
              <div>
                <label class="label">Supabase Anon Key</label>
                <input class="input" type="password" id="cfg-sb-key" value="${esc(cfg.supabaseAnonKey || '')}" placeholder="eyJ..." />
              </div>
            </div>
          </div>

          <div class="card" style="padding:14px">
            <div style="font-weight:700;margin-bottom:8px">Data Backup & Export</div>
            <div class="row">
              <button class="btn btn-sm" id="btn-export-json">Export JSON Backup</button>
              <button class="btn btn-sm" id="btn-export-csv">Export Attendance CSV</button>
              <label class="btn btn-sm" style="cursor:pointer">
                Import JSON Backup
                <input type="file" id="input-import-json" accept=".json,application/json" hidden />
              </label>
              <button class="btn btn-sm btn-danger" id="btn-load-demo">Reset to Demo Data</button>
            </div>
          </div>

          <div class="row" style="justify-content:flex-end">
            <button class="btn" id="cancel-settings">Cancel</button>
            <button class="btn btn-primary" id="save-settings">Save Settings</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const close = () => {
    modalRoot.innerHTML = '';
  };

  modalRoot.querySelector('#close-settings').addEventListener('click', close);
  modalRoot.querySelector('#cancel-settings').addEventListener('click', close);
  modalRoot.querySelector('#settings-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'settings-backdrop') close();
  });

  modalRoot.querySelector('#save-settings').addEventListener('click', () => {
    saveAppConfig({
      geminiApiKey: modalRoot.querySelector('#cfg-gemini-key').value.trim(),
      geminiModel: modalRoot.querySelector('#cfg-gemini-model').value.trim() || 'gemini-2.5-flash',
      supabaseUrl: modalRoot.querySelector('#cfg-sb-url').value.trim(),
      supabaseAnonKey: modalRoot.querySelector('#cfg-sb-key').value.trim(),
    });
    showToast('Settings saved!', '⚙️');
    close();
  });

  modalRoot.querySelector('#btn-export-json').addEventListener('click', () => {
    downloadTextFile(`scholarstudy-backup-${new Date().toISOString().slice(0, 10)}.json`, store.exportJSON(), 'application/json');
    showToast('JSON backup downloaded.', '📦');
  });

  modalRoot.querySelector('#btn-export-csv').addEventListener('click', () => {
    downloadTextFile(`attendance-${new Date().toISOString().slice(0, 10)}.csv`, store.exportAttendanceCSV(), 'text/csv');
    showToast('Attendance CSV exported.', '📊');
  });

  modalRoot.querySelector('#input-import-json').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        store.importJSON(String(reader.result));
        showToast('Backup restored!', '✅');
        close();
      } catch (err) {
        showToast(err.message, '⚠️');
      }
    };
    reader.readAsText(file);
  });

  modalRoot.querySelector('#btn-load-demo').addEventListener('click', () => {
    store.update((d) => {
      Object.assign(d, createSeedDemoData());
    });
    showToast('Demo dataset loaded!', '🎓');
    close();
  });
}

function downloadTextFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
