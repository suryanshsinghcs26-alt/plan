import { addDaysISO, todayISO, uid } from './utils.js';

const AUTH_KEY = 'scholar_study_session_v1';
const USERS_KEY = 'scholar_study_users_v1';
const CONFIG_KEY = 'scholar_study_config_v1';
const THEME_KEY = 'scholar_study_theme_v1';
const DB_PREFIX = 'scholar_study_data_v1_';

const IDB_NAME = 'scholar_study_media';
const IDB_STORE = 'screenshots';

function openMediaDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveScreenshotBlob(key, dataUrl) {
  const db = await openMediaDB();
  if (!db) return;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(dataUrl, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getScreenshotBlob(key) {
  if (!key) return null;
  const db = await openMediaDB();
  if (!db) return null;
  return new Promise((resolve) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => resolve(null);
  });
}

export async function deleteScreenshotBlob(key) {
  if (!key) return;
  const db = await openMediaDB();
  if (!db) return;
  return new Promise((resolve) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export function getAppConfig() {
  try {
    return JSON.parse(localStorage.getItem(CONFIG_KEY) || '{}');
  } catch {
    return {};
  }
}

export function saveAppConfig(cfg) {
  localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
}

export function getTheme() {
  return localStorage.getItem(THEME_KEY) || 'light';
}

export function setTheme(theme) {
  localStorage.setItem(THEME_KEY, theme);
  document.documentElement.setAttribute('data-theme', theme === 'dark' ? 'dark' : 'light');
}

export function getAuthSession() {
  try {
    return JSON.parse(localStorage.getItem(AUTH_KEY) || 'null');
  } catch {
    return null;
  }
}

export function setAuthSession(session) {
  if (session) {
    try { sessionStorage.removeItem('scholar_preview_logged_out'); } catch {}
    localStorage.setItem(AUTH_KEY, JSON.stringify(session));
  } else {
    localStorage.removeItem(AUTH_KEY);
  }
}

function getLocalUsers() {
  try {
    return JSON.parse(localStorage.getItem(USERS_KEY) || '[]');
  } catch {
    return [];
  }
}

function saveLocalUsers(users) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

export function registerLocalUser({ email, password, name }) {
  const cleanEmail = email.trim().toLowerCase();
  const users = getLocalUsers();
  if (users.some((u) => u.email === cleanEmail)) {
    throw new Error('An account with this email already exists.');
  }
  const user = {
    id: uid('usr'),
    email: cleanEmail,
    name: (name || cleanEmail.split('@')[0]).trim(),
    passwordHash: btoa(unescape(encodeURIComponent(password))),
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  saveLocalUsers(users);
  const session = { userId: user.id, email: user.email, name: user.name, mode: 'local' };
  setAuthSession(session);
  return session;
}

export function loginLocalUser({ email, password }) {
  const cleanEmail = email.trim().toLowerCase();
  const users = getLocalUsers();
  const hash = btoa(unescape(encodeURIComponent(password)));
  const found = users.find((u) => u.email === cleanEmail && u.passwordHash === hash);
  if (!found) {
    throw new Error('Invalid email or password.');
  }
  const session = { userId: found.id, email: found.email, name: found.name, mode: 'local' };
  setAuthSession(session);
  return session;
}

export function loginDemoUser() {
  const session = {
    userId: 'demo_scholar',
    email: 'scholar@demo.local',
    name: 'Demo Scholar',
    mode: 'demo',
  };
  setAuthSession(session);
  const existing = localStorage.getItem(`${DB_PREFIX}${session.userId}`);
  if (!existing) {
    saveUserData(session.userId, createSeedDemoData());
  }
  return session;
}

export const HABIT_SHEET_DEFAULT_URL =
  'https://docs.google.com/spreadsheets/d/1P_63ySXiww_s_TVcyqfl1aCA3DWwGOYCycewmZGcjKU/htmlview?gid=151';

export function defaultHabitsTemplate() {
  return [
    { id: 'hab_walk', name: '20-min Walk', area: 'Mind', frequency: 'weekly', target: 7, allow_over_100: false, note: 'Outdoor walk to reset clarity' },
    { id: 'hab_attention', name: 'Attention - Matiks', area: 'Mind', frequency: 'weekly', target: 7, allow_over_100: false, note: 'Train daily focus' },
    { id: 'hab_reading', name: 'Reading', area: 'Mind', frequency: 'weekly', target: 7, allow_over_100: false, note: 'Daily reading session' },
    { id: 'hab_fitness', name: 'Fitness', area: 'Body', frequency: 'weekly', target: 3, allow_over_100: true, note: 'Workout 3+ days/week' },
    { id: 'hab_sleep', name: 'Sleep', area: 'Body', frequency: 'weekly', target: 5, allow_over_100: true, note: 'Good 7-8h sleep' },
    { id: 'hab_food', name: 'Food', area: 'Body', frequency: 'weekly', target: 5, allow_over_100: true, note: 'Clean meals' },
    { id: 'hab_depth', name: 'Depth', area: 'Career', frequency: 'weekly', target: 5, allow_over_100: true, note: 'Main studies, job, or deep coding' },
    { id: 'hab_breadth', name: 'Breadth', area: 'Career', frequency: 'weekly', target: 2, allow_over_100: true, note: 'New skill or side project' },
    { id: 'hab_ai', name: 'Try AI Tools & Arsenal', area: 'AI', frequency: 'monthly', target: 1, allow_over_100: false, note: 'Try new AI tools & add 1+ to arsenal' },
  ];
}

export function createSeedDemoHabitLogs(today = todayISO()) {
  const logs = {};
  const setDay = (delta, ids) => {
    const d = addDaysISO(today, delta);
    logs[d] = {};
    for (const id of ids) logs[d][id] = 1;
  };
  setDay(0, ['hab_walk', 'hab_attention', 'hab_reading', 'hab_sleep', 'hab_depth']); // 5 -> green!
  setDay(-1, ['hab_walk', 'hab_attention', 'hab_fitness', 'hab_sleep', 'hab_food', 'hab_depth']); // 6 -> green!
  setDay(-2, ['hab_walk', 'hab_reading', 'hab_sleep', 'hab_food', 'hab_depth', 'hab_breadth']); // 6 -> green!
  setDay(-3, ['hab_walk', 'hab_attention', 'hab_fitness', 'hab_depth']);
  setDay(-4, ['hab_walk', 'hab_attention', 'hab_reading', 'hab_sleep', 'hab_food', 'hab_depth', 'hab_ai']); // 7 -> green!
  setDay(-5, ['hab_walk', 'hab_reading', 'hab_fitness', 'hab_food', 'hab_breadth']); // 5 -> green!
  setDay(-6, ['hab_attention', 'hab_sleep', 'hab_depth']);
  return logs;
}

export function defaultEmptyData() {
  return {
    subjects: [],
    timetable_slots: [],
    attendance_records: [],
    tasks: [],
    study_sessions: [],
    daily_quotes: [],
    coding_topics: ['Array', 'String', 'Maths', 'Recursion'],
    coding_solutions: [],
    habits: defaultHabitsTemplate(),
    habit_logs: {},
    habit_notes: {},
    habit_sync: {
      sheetUrl: HABIT_SHEET_DEFAULT_URL,
      webhookUrl: '',
      autoSync: true,
      pollIntervalSec: 30,
      lastSyncedAt: null,
      lastSyncStatus: 'Cross-tab live sync active',
    },
    exam_settings: {
      name: 'Semester Exams',
      date: addDaysISO(todayISO(), 30),
      criteria_mode: 'global', // 'global' | 'subject'
      global_criteria: 75,
    },
    timer: {
      mode: 'stopwatch',
      running: false,
      startedAt: null,
      accumulatedSec: 0,
      targetSec: 1500, // 25m default for pomodoro
      subjectId: '',
    },
  };
}

export function createSeedDemoData() {
  const today = todayISO();
  const subjects = [
    { id: 'sub_dsa', name: 'Data Structures', emoji: '🌳', target_percentage: 75, color: '#2F6B55' },
    { id: 'sub_dbms', name: 'Database Systems', emoji: '🗄️', target_percentage: 80, color: '#4B5694' },
    { id: 'sub_os', name: 'Operating Systems', emoji: '⚙️', target_percentage: 75, color: '#B76E1D' },
    { id: 'sub_math', name: 'Discrete Maths', emoji: '📐', target_percentage: 85, color: '#8C4A63' },
    { id: 'sub_se', name: 'Software Engg', emoji: '🧭', target_percentage: 75, color: '#2D6D7A' },
  ];

  // Ensure today's weekday definitely has classes in the demo timetable
  const todayWd = new Date().getDay();
  const slots = [
    // Mon..Fri typical schedule
    { id: uid('slot'), subject_id: 'sub_dsa', weekday: 1, period: 1 },
    { id: uid('slot'), subject_id: 'sub_dbms', weekday: 1, period: 2 },
    { id: uid('slot'), subject_id: 'sub_math', weekday: 1, period: 3 },
    { id: uid('slot'), subject_id: 'sub_os', weekday: 2, period: 1 },
    { id: uid('slot'), subject_id: 'sub_dsa', weekday: 2, period: 2 },
    { id: uid('slot'), subject_id: 'sub_se', weekday: 2, period: 4 },
    { id: uid('slot'), subject_id: 'sub_dbms', weekday: 3, period: 1 },
    { id: uid('slot'), subject_id: 'sub_math', weekday: 3, period: 2 },
    { id: uid('slot'), subject_id: 'sub_os', weekday: 3, period: 3 },
    { id: uid('slot'), subject_id: 'sub_dsa', weekday: 4, period: 1 },
    { id: uid('slot'), subject_id: 'sub_se', weekday: 4, period: 2 },
    { id: uid('slot'), subject_id: 'sub_dbms', weekday: 4, period: 3 },
    { id: uid('slot'), subject_id: 'sub_math', weekday: 5, period: 1 },
    { id: uid('slot'), subject_id: 'sub_os', weekday: 5, period: 2 },
    { id: uid('slot'), subject_id: 'sub_se', weekday: 5, period: 3 },
  ];

  // If user opens demo on Sat (6) or Sun (0), add light weekend seminar/lab slots so Today screen isn't empty
  if (todayWd === 0 || todayWd === 6) {
    slots.push(
      { id: uid('slot'), subject_id: 'sub_dsa', weekday: todayWd, period: 1 },
      { id: uid('slot'), subject_id: 'sub_dbms', weekday: todayWd, period: 2 },
      { id: uid('slot'), subject_id: 'sub_math', weekday: todayWd, period: 3 }
    );
  }

  const attendance_records = [];
  const pushRec = (subId, deltaDays, period, status) => {
    attendance_records.push({
      id: uid('att'),
      subject_id: subId,
      date: addDaysISO(today, deltaDays),
      period,
      status,
    });
  };

  // DSA: 11/13 = 84.6% (On target >= 75%)
  for (let i = 1; i <= 11; i++) pushRec('sub_dsa', -i * 2, 1, 'present');
  pushRec('sub_dsa', -5, 2, 'absent');
  pushRec('sub_dsa', -9, 2, 'absent');

  // DBMS: 8/10 = 80.0% (Close to line == 80%)
  for (let i = 1; i <= 8; i++) pushRec('sub_dbms', -i * 2 - 1, 1, 'present');
  pushRec('sub_dbms', -4, 3, 'absent');
  pushRec('sub_dbms', -12, 3, 'absent');

  // OS: 6/10 = 60.0% (Below target 75% -> needs 6 consecutive classes!)
  for (let i = 1; i <= 6; i++) pushRec('sub_os', -i * 2, 2, 'present');
  for (let i = 1; i <= 4; i++) pushRec('sub_os', -i * 3, 3, 'absent');

  // Discrete Maths: 9/10 = 90.0% (On target >= 85%)
  for (let i = 1; i <= 9; i++) pushRec('sub_math', -i * 2, 1, 'present');
  pushRec('sub_math', -6, 2, 'absent');

  // SE: 7/9 = 77.8% (Close to line 75%)
  for (let i = 1; i <= 7; i++) pushRec('sub_se', -i * 2 - 1, 2, 'present');
  pushRec('sub_se', -8, 3, 'absent');
  pushRec('sub_se', -14, 3, 'absent');
  pushRec('sub_se', -3, 3, 'cancelled');

  const tasks = [
    { id: uid('tsk'), title: 'Revise Binary Search Trees & AVL rotations', date: addDaysISO(today, -1), done: false, priority: 'high', subject_id: 'sub_dsa' },
    { id: uid('tsk'), title: 'Complete DBMS Normalization (3NF & BCNF) worksheet', date: today, done: true, priority: 'normal', subject_id: 'sub_dbms' },
    { id: uid('tsk'), title: 'Solve 2 Array sliding window problems', date: today, done: false, priority: 'high', subject_id: 'sub_dsa' },
    { id: uid('tsk'), title: 'Read OS Deadlock Banker’s Algorithm notes', date: today, done: false, priority: 'normal', subject_id: 'sub_os' },
    { id: uid('tsk'), title: 'Review graph recurrence proofs', date: addDaysISO(today, -2), done: true, priority: 'low', subject_id: 'sub_math' },
  ];

  const study_sessions = [
    { id: uid('ses'), subject_id: 'sub_dsa', started_at: new Date().toISOString(), duration_seconds: 3900, date: today, mode: 'pomodoro' },
    { id: uid('ses'), subject_id: 'sub_dbms', started_at: new Date().toISOString(), duration_seconds: 2700, date: addDaysISO(today, -1), mode: 'stopwatch' },
    { id: uid('ses'), subject_id: 'sub_os', started_at: new Date().toISOString(), duration_seconds: 5400, date: addDaysISO(today, -2), mode: 'stopwatch' },
    { id: uid('ses'), subject_id: 'sub_math', started_at: new Date().toISOString(), duration_seconds: 3300, date: addDaysISO(today, -3), mode: 'pomodoro' },
    { id: uid('ses'), subject_id: 'sub_dsa', started_at: new Date().toISOString(), duration_seconds: 6300, date: addDaysISO(today, -4), mode: 'stopwatch' },
    { id: uid('ses'), subject_id: 'sub_se', started_at: new Date().toISOString(), duration_seconds: 2400, date: addDaysISO(today, -6), mode: 'stopwatch' },
    { id: uid('ses'), subject_id: 'sub_dsa', started_at: new Date().toISOString(), duration_seconds: 4800, date: addDaysISO(today, -8), mode: 'pomodoro' },
  ];

  const coding_solutions = [
    {
      id: uid('cod'),
      topic_name: 'Array',
      problem_name: 'Maximum Subarray (Kadane’s Algorithm)',
      solved_date: today,
      difficulty: 'Medium',
      language: 'C++',
      problem_url: 'https://leetcode.com/problems/maximum-subarray/',
      notes: 'Reset running sum when negative; track global max in O(n) time and O(1) space.',
      code: `int maxSubArray(vector<int>& nums) {\n  int curr = nums[0], best = nums[0];\n  for (int i = 1; i < nums.size(); i++) {\n    curr = max(nums[i], curr + nums[i]);\n    best = max(best, curr);\n  }\n  return best;\n}`,
      screenshot_key: null,
      order_index: 1,
    },
    {
      id: uid('cod'),
      topic_name: 'String',
      problem_name: 'Longest Substring Without Repeating Characters',
      solved_date: addDaysISO(today, -1),
      difficulty: 'Medium',
      language: 'Python',
      problem_url: 'https://leetcode.com/problems/longest-substring-without-repeating-characters/',
      notes: 'Sliding window with last-seen character index map.',
      code: `def length_of_longest_substring(s: str) -> int:\n    seen = {}\n    left = best = 0\n    for right, ch in enumerate(s):\n        if ch in seen and seen[ch] >= left:\n            left = seen[ch] + 1\n        seen[ch] = right\n        best = max(best, right - left + 1)\n    return best`,
      screenshot_key: null,
      order_index: 2,
    },
    {
      id: uid('cod'),
      topic_name: 'Maths',
      problem_name: 'Sieve of Eratosthenes',
      solved_date: addDaysISO(today, -2),
      difficulty: 'Easy',
      language: 'JavaScript',
      problem_url: '',
      notes: 'Mark multiples starting from p*p in O(n log log n).',
      code: `function countPrimes(n) {\n  const isPrime = new Uint8Array(n).fill(1);\n  for (let p = 2; p * p < n; p++) {\n    if (isPrime[p]) {\n      for (let m = p * p; m < n; m += p) isPrime[m] = 0;\n    }\n  }\n  return isPrime.slice(2).reduce((a, b) => a + b, 0);\n}`,
      screenshot_key: null,
      order_index: 3,
    },
    {
      id: uid('cod'),
      topic_name: 'Recursion',
      problem_name: 'Generate All Subsets (Power Set)',
      solved_date: addDaysISO(today, -4),
      difficulty: 'Medium',
      language: 'Java',
      problem_url: 'https://leetcode.com/problems/subsets/',
      notes: 'Include / exclude branching with backtracking.',
      code: `void dfs(int i, int[] nums, List<Integer> cur, List<List<Integer>> res) {\n  if (i == nums.length) { res.add(new ArrayList<>(cur)); return; }\n  cur.add(nums[i]);\n  dfs(i + 1, nums, cur, res);\n  cur.remove(cur.size() - 1);\n  dfs(i + 1, nums, cur, res);\n}`,
      screenshot_key: null,
      order_index: 4,
    },
  ];

  return {
    ...defaultEmptyData(),
    subjects,
    timetable_slots: slots,
    attendance_records,
    tasks,
    study_sessions,
    coding_solutions,
    habits: defaultHabitsTemplate(),
    habit_logs: createSeedDemoHabitLogs(today),
    habit_notes: {
      [today]: 'Focused on Deep Work + Mind walk before evening coding.',
    },
  };
}

export function loadUserData(userId) {
  if (!userId) return defaultEmptyData();
  try {
    const raw = localStorage.getItem(`${DB_PREFIX}${userId}`);
    if (!raw) {
      const fresh = defaultEmptyData();
      saveUserData(userId, fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw);
    const hasHabitsProp = Array.isArray(parsed.habits);
    const isDemo = userId === 'demo_scholar';
    const hasAnyHabitLogs = parsed.habit_logs && Object.keys(parsed.habit_logs).length > 0;

    return {
      ...defaultEmptyData(),
      ...parsed,
      coding_topics: Array.isArray(parsed.coding_topics) && parsed.coding_topics.length
        ? parsed.coding_topics
        : ['Array', 'String', 'Maths', 'Recursion'],
      habits: hasHabitsProp ? parsed.habits : defaultHabitsTemplate(),
      habit_logs: hasAnyHabitLogs
        ? parsed.habit_logs
        : isDemo && !hasHabitsProp
        ? createSeedDemoHabitLogs()
        : parsed.habit_logs || {},
      habit_notes: parsed.habit_notes || {},
      habit_sync: {
        ...defaultEmptyData().habit_sync,
        ...(parsed.habit_sync || {}),
      },
      exam_settings: {
        ...defaultEmptyData().exam_settings,
        ...(parsed.exam_settings || {}),
      },
      timer: {
        ...defaultEmptyData().timer,
        ...(parsed.timer || {}),
      },
    };
  } catch {
    return defaultEmptyData();
  }
}

export function saveUserData(userId, data) {
  if (!userId) return;
  localStorage.setItem(`${DB_PREFIX}${userId}`, JSON.stringify(data));
}

class Store {
  constructor() {
    this.listeners = new Set();
    this.syncListeners = new Set();
    this.session = getAuthSession();
    this.data = this.session ? loadUserData(this.session.userId) : defaultEmptyData();
    this.channel = typeof BroadcastChannel !== 'undefined'
      ? new BroadcastChannel('scholar_study_live_sync')
      : null;

    if (this.channel) {
      this.channel.addEventListener('message', (ev) => {
        if (ev.data?.type === 'DATA_UPDATED' && this.session && ev.data.userId === this.session.userId) {
          this.data = loadUserData(this.session.userId);
          this.notify();
        }
      });
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (ev) => {
        if (this.session && ev.key === `${DB_PREFIX}${this.session.userId}`) {
          this.data = loadUserData(this.session.userId);
          this.notify();
        }
      });
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onHabitChange(fn) {
    this.syncListeners.add(fn);
    return () => this.syncListeners.delete(fn);
  }

  notify() {
    for (const fn of this.listeners) fn(this);
  }

  refreshSession() {
    this.session = getAuthSession();
    this.data = this.session ? loadUserData(this.session.userId) : defaultEmptyData();
    this.notify();
  }

  update(mutator, { broadcast = true, habitEvent = null } = {}) {
    mutator(this.data);
    if (this.session) {
      saveUserData(this.session.userId, this.data);
      if (broadcast && this.channel) {
        try {
          this.channel.postMessage({ type: 'DATA_UPDATED', userId: this.session.userId });
        } catch {}
      }
    }
    this.notify();
    if (habitEvent) {
      for (const fn of this.syncListeners) fn(habitEvent, this);
    }
  }

  logout() {
    try { sessionStorage.setItem('scholar_preview_logged_out', '1'); } catch {}
    setAuthSession(null);
    this.session = null;
    this.data = defaultEmptyData();
    this.notify();
  }

  // Subject & Timetable Actions
  saveSubject({ id, name, emoji, target_percentage, color }) {
    const cleanName = name.trim();
    if (!cleanName) throw new Error('Subject name is required.');
    const target = Math.min(100, Math.max(1, Number(target_percentage) || 75));
    let savedId = id;
    this.update((d) => {
      if (id) {
        const sub = d.subjects.find((s) => s.id === id);
        if (sub) {
          sub.name = cleanName;
          sub.emoji = emoji || '📚';
          sub.target_percentage = target;
          if (color) sub.color = color;
        }
      } else {
        savedId = uid('sub');
        d.subjects.push({
          id: savedId,
          name: cleanName,
          emoji: emoji || '📚',
          target_percentage: target,
          color: color || '#2F6B55',
        });
      }
    });
    return savedId;
  }

  deleteSubject(subjectId) {
    this.update((d) => {
      d.subjects = d.subjects.filter((s) => s.id !== subjectId);
      d.timetable_slots = d.timetable_slots.filter((sl) => sl.subject_id !== subjectId);
      d.attendance_records = d.attendance_records.filter((r) => r.subject_id !== subjectId);
    });
  }

  setTimetableSlot(weekday, period, subjectId) {
    this.update((d) => {
      d.timetable_slots = d.timetable_slots.filter(
        (sl) => !(sl.weekday === weekday && sl.period === period)
      );
      if (subjectId) {
        d.timetable_slots.push({
          id: uid('slot'),
          subject_id: subjectId,
          weekday,
          period,
        });
      }
    });
  }

  importScannedTimetable(scannedSubjects) {
    const palette = ['#2F6B55', '#4B5694', '#B76E1D', '#8C4A63', '#2D6D7A', '#6D597A'];
    let addedSubjects = 0;
    let addedSlots = 0;

    this.update((d) => {
      for (const item of scannedSubjects) {
        const cleanName = item.name.trim();
        if (!cleanName) continue;
        let existing = d.subjects.find(
          (s) => s.name.toLowerCase() === cleanName.toLowerCase()
        );
        if (!existing) {
          existing = {
            id: uid('sub'),
            name: cleanName,
            emoji: item.emoji || '📚',
            target_percentage: Math.min(100, Math.max(1, Number(item.target_percentage) || 90)),
            color: palette[d.subjects.length % palette.length],
          };
          d.subjects.push(existing);
          addedSubjects += 1;
        }
        for (const slot of item.slots || []) {
          const wd = Number(slot.weekday);
          const pd = Number(slot.period);
          if (wd < 0 || wd > 6 || pd < 1 || pd > 8) continue;
          d.timetable_slots = d.timetable_slots.filter(
            (sl) => !(sl.weekday === wd && sl.period === pd)
          );
          d.timetable_slots.push({
            id: uid('slot'),
            subject_id: existing.id,
            weekday: wd,
            period: pd,
          });
          addedSlots += 1;
        }
      }
    });

    return { addedSubjects, addedSlots };
  }

  // Attendance Actions (unique per subject_id + date + period so edits overwrite)
  markAttendance({ subject_id, date, period, status }) {
    this.update((d) => {
      const idx = d.attendance_records.findIndex(
        (r) => r.subject_id === subject_id && r.date === date && r.period === period
      );
      if (!status) {
        if (idx >= 0) d.attendance_records.splice(idx, 1);
        return;
      }
      if (idx >= 0) {
        d.attendance_records[idx].status = status;
      } else {
        d.attendance_records.push({
          id: uid('att'),
          subject_id,
          date,
          period,
          status,
        });
      }
    });
  }

  // Task Actions
  addTask({ title, date, priority = 'normal', subject_id = '' }) {
    const clean = title.trim();
    if (!clean) return;
    this.update((d) => {
      d.tasks.unshift({
        id: uid('tsk'),
        title: clean,
        date: date || todayISO(),
        done: false,
        priority,
        subject_id,
      });
    });
  }

  toggleTask(taskId) {
    let becameDone = false;
    this.update((d) => {
      const t = d.tasks.find((x) => x.id === taskId);
      if (t) {
        t.done = !t.done;
        becameDone = t.done;
      }
    });
    return becameDone;
  }

  moveTaskToDate(taskId, newDate) {
    this.update((d) => {
      const t = d.tasks.find((x) => x.id === taskId);
      if (t) t.date = newDate;
    });
  }

  deleteTask(taskId) {
    this.update((d) => {
      d.tasks = d.tasks.filter((x) => x.id !== taskId);
    });
  }

  // Timer & Study Session Actions
  getElapsedTimerSeconds() {
    const t = this.data.timer;
    let sec = Number(t.accumulatedSec || 0);
    if (t.running && t.startedAt) {
      sec += Math.max(0, Math.floor((Date.now() - t.startedAt) / 1000));
    }
    return sec;
  }

  startTimer() {
    this.update((d) => {
      if (!d.timer.running) {
        d.timer.running = true;
        d.timer.startedAt = Date.now();
      }
    });
  }

  pauseTimer() {
    this.update((d) => {
      if (d.timer.running && d.timer.startedAt) {
        d.timer.accumulatedSec += Math.max(0, Math.floor((Date.now() - d.timer.startedAt) / 1000));
        d.timer.running = false;
        d.timer.startedAt = null;
      }
    });
  }

  setTimerConfig({ mode, targetSec, subjectId }) {
    this.update((d) => {
      if (mode !== undefined) d.timer.mode = mode;
      if (targetSec !== undefined) d.timer.targetSec = Math.max(60, Number(targetSec));
      if (subjectId !== undefined) d.timer.subjectId = subjectId;
    });
  }

  stopAndLogTimer() {
    const elapsed = this.getElapsedTimerSeconds();
    const { mode, subjectId } = this.data.timer;
    this.update((d) => {
      if (elapsed >= 5) {
        d.study_sessions.push({
          id: uid('ses'),
          subject_id: subjectId || null,
          started_at: new Date(Date.now() - elapsed * 1000).toISOString(),
          duration_seconds: elapsed,
          date: todayISO(),
          mode: mode || 'stopwatch',
        });
      }
      d.timer.running = false;
      d.timer.startedAt = null;
      d.timer.accumulatedSec = 0;
    });
    return elapsed;
  }

  resetTimer() {
    this.update((d) => {
      d.timer.running = false;
      d.timer.startedAt = null;
      d.timer.accumulatedSec = 0;
    });
  }

  // Exam Settings Actions
  updateExamSettings(patch) {
    this.update((d) => {
      d.exam_settings = {
        ...defaultEmptyData().exam_settings,
        ...(d.exam_settings || {}),
        ...patch,
      };
    });
  }

  // Habit Tracker Actions
  saveHabit({ id, name, area, frequency, target, allow_over_100, note }) {
    const cleanName = String(name || '').trim();
    if (!cleanName) throw new Error('Habit name is required.');
    const safeArea = ['Mind', 'Body', 'Career', 'AI'].includes(area) ? area : 'Career';
    const safeFreq = frequency === 'monthly' ? 'monthly' : 'weekly';
    const maxTarget = safeFreq === 'monthly' ? 31 : 7;
    const safeTarget = Math.min(maxTarget, Math.max(1, Math.round(Number(target) || 5)));

    let habitId = id;
    this.update(
      (d) => {
        if (!Array.isArray(d.habits)) d.habits = defaultHabitsTemplate();
        if (id) {
          const existing = d.habits.find((h) => h.id === id);
          if (existing) {
            existing.name = cleanName;
            existing.area = safeArea;
            existing.frequency = safeFreq;
            existing.target = safeTarget;
            existing.allow_over_100 = Boolean(allow_over_100);
            existing.note = String(note || '').trim();
          }
        } else {
          habitId = uid('hab');
          d.habits.push({
            id: habitId,
            name: cleanName,
            area: safeArea,
            frequency: safeFreq,
            target: safeTarget,
            allow_over_100: Boolean(allow_over_100),
            note: String(note || '').trim(),
          });
        }
      },
      { habitEvent: { type: 'habit_saved', habitId } }
    );
    return habitId;
  }

  deleteHabit(habitId) {
    this.update(
      (d) => {
        d.habits = (d.habits || []).filter((h) => h.id !== habitId);
        for (const day of Object.keys(d.habit_logs || {})) {
          if (d.habit_logs[day] && d.habit_logs[day][habitId]) {
            delete d.habit_logs[day][habitId];
          }
        }
      },
      { habitEvent: { type: 'habit_deleted', habitId } }
    );
  }

  toggleHabitLog(habitId, date = todayISO()) {
    let ticked = false;
    this.update(
      (d) => {
        if (!d.habit_logs) d.habit_logs = {};
        if (!d.habit_logs[date]) d.habit_logs[date] = {};
        if (d.habit_logs[date][habitId]) {
          delete d.habit_logs[date][habitId];
          if (!Object.keys(d.habit_logs[date]).length) delete d.habit_logs[date];
          ticked = false;
        } else {
          d.habit_logs[date][habitId] = 1;
          ticked = true;
        }
      },
      { habitEvent: { type: 'log_toggled', habitId, date } }
    );
    return ticked;
  }

  setHabitNote(date, note) {
    this.update(
      (d) => {
        if (!d.habit_notes) d.habit_notes = {};
        if (!String(note || '').trim()) delete d.habit_notes[date];
        else d.habit_notes[date] = String(note);
      },
      { habitEvent: { type: 'note_updated', date } }
    );
  }

  updateHabitSyncConfig(patch) {
    this.update((d) => {
      d.habit_sync = {
        ...defaultEmptyData().habit_sync,
        ...(d.habit_sync || {}),
        ...patch,
      };
    });
  }

  applySyncedHabitData({ importedHabits = [], logsByDate = {}, replaceMonthPrefix = null, statusText = '' }) {
    let mergedTicks = 0;
    let addedHabits = 0;
    this.update((d) => {
      if (!Array.isArray(d.habits)) d.habits = defaultHabitsTemplate();
      if (!d.habit_logs) d.habit_logs = {};

      const habitByLower = new Map(d.habits.map((h) => [h.name.toLowerCase(), h]));
      const incomingIdToLocalId = new Map();

      for (const ih of importedHabits) {
        const key = String(ih.name || '').trim().toLowerCase();
        if (!key) continue;
        let local = habitByLower.get(key);
        if (!local) {
          local = {
            id: ih.id || uid('hab'),
            name: ih.name.trim(),
            area: ih.area || 'Career',
            frequency: ih.frequency || 'weekly',
            target: ih.target || 5,
            allow_over_100: Boolean(ih.allow_over_100),
            note: ih.note || '',
          };
          d.habits.push(local);
          habitByLower.set(key, local);
          addedHabits += 1;
        }
        incomingIdToLocalId.set(ih.id || ih.name, local.id);
      }

      if (replaceMonthPrefix) {
        for (const dt of Object.keys(d.habit_logs)) {
          if (dt.startsWith(replaceMonthPrefix)) delete d.habit_logs[dt];
        }
      }

      for (const [date, map] of Object.entries(logsByDate)) {
        if (!d.habit_logs[date]) d.habit_logs[date] = {};
        for (const [k, val] of Object.entries(map || {})) {
          if (!val) continue;
          const localId = incomingIdToLocalId.get(k) || k;
          if (!d.habit_logs[date][localId]) {
            d.habit_logs[date][localId] = 1;
            mergedTicks += 1;
          }
        }
      }

      d.habit_sync = {
        ...defaultEmptyData().habit_sync,
        ...(d.habit_sync || {}),
        lastSyncedAt: new Date().toISOString(),
        lastSyncStatus: statusText || `Synced ${mergedTicks} ticks`,
      };
    });
    return { mergedTicks, addedHabits };
  }

  // Coding Library Actions
  addCodingTopic(name) {
    const clean = name.trim();
    if (!clean) return;
    this.update((d) => {
      if (!d.coding_topics.some((t) => t.toLowerCase() === clean.toLowerCase())) {
        d.coding_topics.push(clean);
      }
    });
  }

  async addCodingSolution(payload, screenshotDataUrl = null) {
    const id = uid('cod');
    const screenshotKey = screenshotDataUrl && this.session
      ? `${this.session.userId}/${id}`
      : null;
    if (screenshotKey && screenshotDataUrl) {
      await saveScreenshotBlob(screenshotKey, screenshotDataUrl);
    }
    this.update((d) => {
      const nextOrder = d.coding_solutions.reduce((m, x) => Math.max(m, x.order_index || 0), 0) + 1;
      if (!d.coding_topics.some((t) => t.toLowerCase() === payload.topic_name.toLowerCase())) {
        d.coding_topics.push(payload.topic_name);
      }
      d.coding_solutions.unshift({
        id,
        topic_name: payload.topic_name,
        problem_name: payload.problem_name.trim(),
        solved_date: payload.solved_date || todayISO(),
        difficulty: payload.difficulty || 'Medium',
        language: payload.language || 'C++',
        problem_url: (payload.problem_url || '').trim(),
        notes: (payload.notes || '').trim(),
        code: payload.code || '',
        screenshot_key: screenshotKey,
        order_index: nextOrder,
      });
    });
    return id;
  }

  async deleteCodingSolution(id) {
    const target = this.data.coding_solutions.find((c) => c.id === id);
    if (target?.screenshot_key) {
      await deleteScreenshotBlob(target.screenshot_key);
    }
    this.update((d) => {
      d.coding_solutions = d.coding_solutions.filter((c) => c.id !== id);
    });
  }

  exportJSON() {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        user: this.session?.email,
        data: this.data,
      },
      null,
      2
    );
  }

  importJSON(raw) {
    const parsed = JSON.parse(raw);
    const incoming = parsed.data || parsed;
    if (!incoming || !Array.isArray(incoming.subjects)) {
      throw new Error('Invalid ScholarStudy backup file.');
    }
    this.update((d) => {
      Object.assign(d, defaultEmptyData(), incoming);
    });
  }

  exportAttendanceCSV() {
    const lines = ['Date,Subject,Period,Status'];
    const subMap = Object.fromEntries(this.data.subjects.map((s) => [s.id, s.name]));
    for (const r of this.data.attendance_records) {
      const name = (subMap[r.subject_id] || r.subject_id).replaceAll('"', '""');
      lines.push(`${r.date},"${name}",${r.period},${r.status}`);
    }
    return lines.join('\n');
  }
}

export const store = new Store();
