import { getAppConfig, HABIT_SHEET_DEFAULT_URL, store } from './storage.js';
import { syncTableToSupabase } from './supabase.js';

// Known tab GIDs from the user's reference Google Sheet
const SHEET_MONTH_GIDS = {
  0: '301', // January
  1: '402', // February
  2: '403', // March
  3: '404', // April
  4: '405', // May
  5: '406', // June
  6: '407', // July
  7: '408', // August
  8: '409', // September
  9: '410', // October
  10: '411', // November
  11: '412', // December
};

export function extractSpreadsheetId(urlOrId) {
  const raw = String(urlOrId || '').trim();
  if (!raw) return '';
  const match = raw.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match) return match[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(raw)) return raw;
  return '';
}

export function parseCsvRows(csvText) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    if (inQuotes) {
      if (ch === '"' && csvText[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && csvText[i + 1] === '\n') i += 1;
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }
  return rows;
}

/**
 * Parses a month tab CSV matching the Mind/Body/Career/AI sheet format.
 */
export function parseHabitMonthCsv(csvText, year, monthIndex) {
  const rows = parseCsvRows(csvText);
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const monthPrefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;

  // Locate header row containing day numbers 1, 2, 3...
  let dayColStart = -1;
  for (const r of rows.slice(0, 12)) {
    const idx1 = r.findIndex((cell) => cell === '1');
    if (idx1 >= 0 && r[idx1 + 1] === '2' && r[idx1 + 2] === '3') {
      dayColStart = idx1;
      break;
    }
  }
  if (dayColStart === -1) {
    throw new Error('Could not find day columns (1, 2, 3...) in this Google Sheet tab.');
  }

  let currentArea = 'Mind';
  const importedHabits = [];
  const logsByDate = {};
  const defaultTargets = {
    '20-min walk': 7,
    'attention - matiks': 7,
    reading: 7,
    fitness: 3,
    sleep: 5,
    food: 5,
    depth: 5,
    breadth: 2,
  };

  for (const r of rows) {
    const label = (r[1] || r[0] || '').trim();
    if (!label) continue;
    const upper = label.toUpperCase();
    if (upper === 'MIND' || upper === 'BODY' || upper === 'CAREER' || upper === 'AI') {
      currentArea = upper === 'AI' ? 'AI' : upper[0] + upper.slice(1).toLowerCase();
      continue;
    }
    if (
      upper.startsWith('JANUARY') ||
      upper.startsWith('DAILY') ||
      upper.startsWith('PRESS ') ||
      upper.startsWith('JAN ') ||
      upper.startsWith('FEB ') ||
      upper.startsWith('MAR ')
    ) {
      continue;
    }

    // Check if row represents a habit (either known area below header or has ticks)
    const cleanName = label.replace(/\s*\(click here\)/i, '').trim();
    const lower = cleanName.toLowerCase();
    const isAi = currentArea === 'AI';
    const habitName = lower.includes('did you try 20 tools') ? 'Try AI Tools & Arsenal' : cleanName;

    importedHabits.push({
      name: habitName,
      area: currentArea,
      frequency: isAi ? 'monthly' : 'weekly',
      target: isAi ? 1 : defaultTargets[lower] || 5,
      allow_over_100: currentArea === 'Body' || currentArea === 'Career',
    });

    for (let d = 1; d <= daysInMonth; d++) {
      const val = (r[dayColStart + d - 1] || '').trim();
      if (val === '1' || val === '●' || val.toLowerCase() === 'true' || val.toLowerCase() === 'yes') {
        const iso = `${monthPrefix}-${String(d).padStart(2, '0')}`;
        if (!logsByDate[iso]) logsByDate[iso] = {};
        logsByDate[iso][habitName] = 1;
      }
    }
  }

  return { importedHabits, logsByDate };
}

export async function pullFromGoogleSheet(year, monthIndex) {
  const syncCfg = store.data.habit_sync || {};
  const webhook = (syncCfg.webhookUrl || '').trim();

  // 1. Prefer 2-way Apps Script Webhook if configured
  if (webhook) {
    const res = await fetch(`${webhook}${webhook.includes('?') ? '&' : '?'}action=pull&year=${year}&month=${monthIndex + 1}`, {
      method: 'GET',
    });
    if (!res.ok) throw new Error(`Apps Script webhook returned HTTP ${res.status}`);
    const payload = await res.json();
    const result = store.applySyncedHabitData({
      importedHabits: payload.habits || [],
      logsByDate: payload.logsByDate || {},
      replaceMonthPrefix: `${year}-${String(monthIndex + 1).padStart(2, '0')}`,
      statusText: `Live synced with Google Sheet (${new Date().toLocaleTimeString()})`,
    });
    return { source: 'webhook', ...result };
  }

  // 2. Otherwise pull public Google Sheet CSV for the selected month tab
  const sheetId = extractSpreadsheetId(syncCfg.sheetUrl || HABIT_SHEET_DEFAULT_URL);
  if (!sheetId) throw new Error('Invalid Google Sheet URL or ID.');

  const monthName = new Date(year, monthIndex, 1).toLocaleDateString('en-US', { month: 'long' });
  const gid = SHEET_MONTH_GIDS[monthIndex] || '301';
  const candidates = [
    `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(monthName)}`,
    `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`,
  ];

  let csvText = null;
  let lastErr = null;
  for (const url of candidates) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        csvText = await res.text();
        break;
      }
      lastErr = new Error(`HTTP ${res.status}`);
    } catch (err) {
      lastErr = err;
    }
  }

  if (!csvText) {
    throw new Error(
      `Could not fetch Google Sheet directly (${lastErr?.message || 'CORS/network blocked'}). Add a Google Apps Script Web App URL in Live Sync Settings for guaranteed 2-way sync.`
    );
  }

  const parsed = parseHabitMonthCsv(csvText, year, monthIndex);
  const result = store.applySyncedHabitData({
    importedHabits: parsed.importedHabits,
    logsByDate: parsed.logsByDate,
    statusText: `Pulled ${monthName} from Google Sheet (${new Date().toLocaleTimeString()})`,
  });
  return { source: 'csv', ...result };
}

export async function pushHabitEventToCloud(event) {
  const syncCfg = store.data.habit_sync || {};
  const webhook = (syncCfg.webhookUrl || '').trim();
  const cfg = getAppConfig();

  // Push to Google Apps Script webhook if configured
  if (webhook) {
    try {
      const habitMap = Object.fromEntries((store.data.habits || []).map((h) => [h.id, h]));
      const date = event?.date;
      const habit = event?.habitId ? habitMap[event.habitId] : null;
      const ticked = date && event?.habitId ? Boolean(store.data.habit_logs?.[date]?.[event.habitId]) : false;

      await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'toggle',
          date,
          habitName: habit?.name || '',
          area: habit?.area || '',
          value: ticked ? 1 : '',
          habits: store.data.habits,
          habitLogs: store.data.habit_logs,
        }),
      });
      store.updateHabitSyncConfig({
        lastSyncedAt: new Date().toISOString(),
        lastSyncStatus: `Live pushed to Google Sheet (${new Date().toLocaleTimeString()})`,
      });
    } catch {
      store.updateHabitSyncConfig({
        lastSyncStatus: 'Saved locally · Sheet webhook unreachable',
      });
    }
  }

  // Push to Supabase if configured & signed in with access token
  if (cfg.supabaseUrl && cfg.supabaseAnonKey && store.session?.accessToken) {
    try {
      const userId = store.session.userId;
      const habitRows = (store.data.habits || []).map((h, idx) => ({
        id: h.id,
        user_id: userId,
        name: h.name,
        area: h.area,
        frequency: h.frequency,
        target: h.target,
        allow_over_100: Boolean(h.allow_over_100),
        note: h.note || '',
        sort_order: idx,
      }));
      await syncTableToSupabase('habits', habitRows, store.session.accessToken);
    } catch {
      // Keep local edits intact even if cloud sync fails transiently
    }
  }
}

export const APPS_SCRIPT_TEMPLATE = `// Paste into Extensions -> Apps Script in your Google Sheet copy, then Deploy -> Web app (Anyone)
function doGet(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  var mIdx = Math.max(0, Math.min(11, Number(e.parameter.month || 1) - 1));
  var year = Number(e.parameter.year || new Date().getFullYear());
  var sheet = ss.getSheetByName(monthNames[mIdx]) || ss.getActiveSheet();
  var values = sheet.getDataRange().getValues();
  var logsByDate = {};
  var headerRow = -1, dayStart = -1;
  for (var r = 0; r < Math.min(12, values.length); r++) {
    for (var c = 0; c < values[r].length; c++) {
      if (String(values[r][c]).trim() === '1' && String(values[r][c+1]).trim() === '2') {
        headerRow = r; dayStart = c; break;
      }
    }
    if (headerRow >= 0) break;
  }
  if (headerRow >= 0) {
    var mStr = String(mIdx + 1).padStart(2, '0');
    for (var r = headerRow + 2; r < values.length; r++) {
      var name = String(values[r][1] || values[r][0] || '').trim();
      if (!name || ['MIND','BODY','CAREER','AI'].indexOf(name.toUpperCase()) >= 0) continue;
      for (var d = 1; d <= 31; d++) {
        var v = String(values[r][dayStart + d - 1] || '').trim();
        if (v === '1' || v === '●') {
          var iso = year + '-' + mStr + '-' + String(d).padStart(2, '0');
          logsByDate[iso] = logsByDate[iso] || {};
          logsByDate[iso][name] = 1;
        }
      }
    }
  }
  return ContentService.createTextOutput(JSON.stringify({ logsByDate: logsByDate }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var body = JSON.parse(e.postData.contents || '{}');
  if (!body.date || !body.habitName) return ContentService.createTextOutput('{"ok":true}');
  var parts = body.date.split('-');
  var mIdx = Number(parts[1]) - 1, day = Number(parts[2]);
  var monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(monthNames[mIdx]);
  if (!sheet) return ContentService.createTextOutput('{"ok":false}');
  var values = sheet.getDataRange().getValues();
  var dayStart = -1;
  for (var r = 0; r < 12; r++) {
    for (var c = 0; c < values[r].length; c++) {
      if (String(values[r][c]).trim() === '1' && String(values[r][c+1]).trim() === '2') { dayStart = c; break; }
    }
    if (dayStart >= 0) break;
  }
  for (var r = 0; r < values.length && dayStart >= 0; r++) {
    var name = String(values[r][1] || values[r][0] || '').trim();
    if (name.toLowerCase().indexOf(body.habitName.toLowerCase()) >= 0) {
      sheet.getRange(r + 1, dayStart + day).setValue(body.value === 1 ? 1 : '');
      break;
    }
  }
  return ContentService.createTextOutput('{"ok":true}').setMimeType(ContentService.MimeType.JSON);
}`;
