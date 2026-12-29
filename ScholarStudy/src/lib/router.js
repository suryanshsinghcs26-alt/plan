import { store } from './storage.js';

export const ROUTE_META = {
  '/': {
    title: 'Today — ScholarStudy',
    description: 'Daily motivation quote, live focus timer, today’s classes, and tasks with carry-over.',
  },
  '/attendance': {
    title: 'Attendance & Bunk Impact — ScholarStudy',
    description: 'Live subject attendance percentages, safe-to-bunk buffer, 1-3 class skip simulator, and recovery calculator.',
  },
  '/attendance/history': {
    title: 'Attendance History — ScholarStudy',
    description: 'Calendar view to inspect and edit past attendance records across any day or month.',
  },
  '/timetable': {
    title: 'Subjects & Timetable — ScholarStudy',
    description: 'Manage subjects, targets, weekly class timetable, and AI timetable photo scanner.',
  },
  '/tasks': {
    title: 'Daily Tasks — ScholarStudy',
    description: 'Plan daily study tasks, track completion progress, and carry unfinished work forward.',
  },
  '/stats': {
    title: 'Monthly Stats — ScholarStudy',
    description: 'Monthly study hours chart, task completion trends, best day, and attendance summary.',
  },
  '/coding': {
    title: 'Coding Library — ScholarStudy',
    description: 'Save solved DSA & coding problems by topic, inspect code & VS Code screenshots, and track daily streaks.',
  },
  '/habits': {
    title: 'Habit Tracker — ScholarStudy',
    description: 'Mind, Body, Career & AI daily habit tracker with weekly targets, area grades, year view, and Google Sheets live sync.',
  },
  '/auth': {
    title: 'Sign In — ScholarStudy',
    description: 'Sign in or create your private ScholarStudy workspace.',
  },
};

export function isHashRouting() {
  return (
    window.location.protocol === 'file:' ||
    window.location.hostname.endsWith('.github.io')
  );
}

export function getCurrentPath() {
  if (isHashRouting()) {
    const raw = (window.location.hash || '#/').replace(/^#/, '') || '/';
    return ROUTE_META[raw] ? raw : '/';
  }
  const path = window.location.pathname || '/';
  return ROUTE_META[path] ? path : '/';
}

export function applyRouteMeta(path) {
  const meta = ROUTE_META[path] || ROUTE_META['/'];
  document.title = meta.title;
  const setMeta = (selector, val) => {
    const el = document.querySelector(selector);
    if (el) el.setAttribute('content', val);
  };
  setMeta('meta[name="description"]', meta.description);
  setMeta('meta[property="og:title"]', meta.title);
  setMeta('meta[property="og:description"]', meta.description);
  setMeta('meta[name="twitter:title"]', meta.title);
  setMeta('meta[name="twitter:description"]', meta.description);
}

let onNavigateCallback = () => {};

export function setOnNavigate(fn) {
  onNavigateCallback = fn;
}

export function navigate(path) {
  const target = ROUTE_META[path] ? path : '/';
  if (isHashRouting()) {
    if (window.location.hash !== `#${target}`) {
      window.location.hash = `#${target}`;
    } else {
      onNavigateCallback(target);
    }
  } else {
    if (window.location.pathname !== target) {
      window.history.pushState({}, '', target);
    }
    onNavigateCallback(target);
  }
  applyRouteMeta(target);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

export function resolveGuardedRoute() {
  const path = getCurrentPath();
  const isAuthed = Boolean(store.session);
  if (!isAuthed && path !== '/auth') {
    if (isHashRouting()) window.location.hash = '#/auth';
    else window.history.replaceState({}, '', '/auth');
    applyRouteMeta('/auth');
    return '/auth';
  }
  if (isAuthed && path === '/auth') {
    if (isHashRouting()) window.location.hash = '#/';
    else window.history.replaceState({}, '', '/');
    applyRouteMeta('/');
    return '/';
  }
  applyRouteMeta(path);
  return path;
}
