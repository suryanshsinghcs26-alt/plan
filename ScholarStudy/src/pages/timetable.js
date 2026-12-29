import { getSampleScanPreview, scanTimetableImage, validateTimetableFile } from '../lib/ai.js';
import { icons } from '../lib/icons.js';
import { store } from '../lib/storage.js';
import { esc, showToast, WEEKDAYS_SHORT } from '../lib/utils.js';
import { openSettingsModal } from '../components/shell.js';

let scanState = {
  loading: false,
  error: '',
  needsKey: false,
  previewSubjects: null, // [{ name, emoji, target_percentage, slots: [{ weekday, period }] }]
  activeReviewIdx: 0,
};

let activeAssignSubjectId = '';

export function renderTimetablePage() {
  const { subjects, timetable_slots } = store.data;
  if (!activeAssignSubjectId || !subjects.some((s) => s.id === activeAssignSubjectId)) {
    activeAssignSubjectId = subjects[0]?.id || '';
  }
  const subMap = Object.fromEntries(subjects.map((s) => [s.id, s]));

  return `
    <div class="page-header animate-in">
      <div>
        <h1 class="page-title">Subjects & Timetable</h1>
        <p class="page-subtitle">Scan a photo of your timetable with AI or build your weekly grid manually</p>
      </div>
    </div>

    <!-- Scan my timetable from a photo -->
    <section class="card animate-in stagger-1" style="margin-bottom:20px;border-left:4px solid var(--accent)">
      <div class="card-header">
        <div>
          <h2 class="card-title">${icons.camera} Scan Timetable Photo</h2>
          <p class="page-subtitle">Upload or snap your printed timetable — AI extracts subjects & weekly slots for you to review</p>
        </div>
        <button class="btn btn-sm btn-ghost" id="btn-sample-scan">Try Sample Preview</button>
      </div>

      ${
        scanState.loading
          ? `<div class="empty-state" style="padding:26px">
              <div class="emoji-bounce" style="font-size:32px;margin-bottom:8px">🔍</div>
              <strong>Reading your timetable...</strong>
              <div style="font-size:13px;color:var(--ink-muted);margin-top:4px">Detecting subjects, weekdays, and period slots</div>
            </div>`
          : scanState.previewSubjects
          ? renderScanReviewSheet()
          : `
            <label class="dropzone" style="display:block">
              <input type="file" id="timetable-photo-input" accept="image/jpeg,image/png,image/webp,image/*" hidden />
              <div style="font-size:26px;margin-bottom:6px">📸</div>
              <strong>Tap to upload or take a photo of your timetable</strong>
              <div style="font-size:12.5px;color:var(--ink-muted);margin-top:4px">JPEG, PNG, or WEBP up to 6 MB · Photo is never stored</div>
            </label>
            ${
              scanState.error
                ? `<div class="card card-tint row" style="margin-top:12px;padding:12px;justify-content:space-between;border-color:var(--coral)">
                    <span style="color:var(--coral);font-size:13.5px">${esc(scanState.error)}</span>
                    ${
                      scanState.needsKey
                        ? `<button class="btn btn-sm btn-primary" id="btn-scan-open-settings">Add Gemini Key</button>`
                        : ''
                    }
                  </div>`
                : ''
            }
          `
      }
    </section>

    <div class="grid-timetable">
      <!-- Manual Add Subject & List -->
      <section class="card animate-in stagger-2">
        <div class="card-header">
          <h2 class="card-title">📚 Subjects (${subjects.length})</h2>
        </div>

        <form id="add-subject-form" class="stack" style="gap:10px;margin-bottom:16px">
          <div class="row" style="gap:8px;flex-wrap:nowrap">
            <input class="input" id="sub-emoji" type="text" value="📘" maxlength="4" style="width:58px;text-align:center" title="Emoji" />
            <input class="input" id="sub-name" type="text" placeholder="Subject name (e.g. Algorithms)" required />
          </div>
          <div class="row" style="justify-content:space-between">
            <div class="row" style="gap:6px">
              <label class="label" style="margin:0">Target %:</label>
              <input class="input mono" id="sub-target" type="number" min="1" max="100" value="75" style="width:74px;padding:5px 8px" />
              <button type="button" class="pill-btn" data-preset-target="75" style="padding:4px 9px;font-size:12px">75%</button>
              <button type="button" class="pill-btn" data-preset-target="85" style="padding:4px 9px;font-size:12px">85%</button>
              <button type="button" class="pill-btn" data-preset-target="90" style="padding:4px 9px;font-size:12px">90%</button>
            </div>
            <button class="btn btn-primary btn-sm" type="submit">${icons.plus} Add Subject</button>
          </div>
        </form>

        <div class="stack" style="gap:8px">
          ${
            !subjects.length
              ? `<div class="empty-state">No subjects yet. Add one above or scan a timetable photo.</div>`
              : subjects
                  .map(
                    (s) => `
                  <div class="list-item">
                    <div class="row" style="gap:8px">
                      <span style="font-size:20px">${esc(s.emoji)}</span>
                      <div>
                        <strong style="font-size:14px">${esc(s.name)}</strong>
                        <div style="font-size:12px;color:var(--ink-muted)">Target: <span class="mono">${s.target_percentage}%</span></div>
                      </div>
                    </div>
                    <button class="btn btn-ghost btn-icon btn-sm" data-del-subject="${esc(s.id)}" title="Delete subject">${icons.trash}</button>
                  </div>
                `
                  )
                  .join('')
          }
        </div>
      </section>

      <!-- Weekly Timetable Grid -->
      <section class="card animate-in stagger-3">
        <div class="card-header">
          <div>
            <h2 class="card-title">🗓️ Weekly Timetable Grid</h2>
            <p class="page-subtitle">Pick a subject below, then tap any period cell to place or clear it</p>
          </div>
        </div>

        ${
          subjects.length
            ? `<div class="pill-group" style="margin-bottom:14px">
                ${subjects
                  .map(
                    (s) => `
                  <button class="pill-btn ${activeAssignSubjectId === s.id ? 'active' : ''}" data-pick-assign="${esc(s.id)}">
                    ${esc(s.emoji)} ${esc(s.name)}
                  </button>
                `
                  )
                  .join('')}
              </div>`
            : ''
        }

        <div class="timetable-scroll">
          <table class="timetable-table">
            <thead>
              <tr>
                <th>Period</th>
                ${WEEKDAYS_SHORT.map((d) => `<th>${d}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
              ${[1, 2, 3, 4, 5, 6, 7, 8]
                .map(
                  (period) => `
                <tr>
                  <td class="period-col">P${period}</td>
                  ${[0, 1, 2, 3, 4, 5, 6]
                    .map((wd) => {
                      const slot = timetable_slots.find((sl) => sl.weekday === wd && sl.period === period);
                      const sub = slot ? subMap[slot.subject_id] : null;
                      return `
                        <td>
                          <button class="slot-cell ${sub ? 'filled' : ''}" data-slot-wd="${wd}" data-slot-pd="${period}">
                            ${
                              sub
                                ? `<span style="font-size:16px">${esc(sub.emoji)}</span><span style="line-height:1.15">${esc(sub.name)}</span>`
                                : `<span style="color:var(--ink-faint)">+</span>`
                            }
                          </button>
                        </td>
                      `;
                    })
                    .join('')}
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `;
}

function renderScanReviewSheet() {
  const list = scanState.previewSubjects || [];
  if (scanState.activeReviewIdx >= list.length) scanState.activeReviewIdx = 0;
  const active = list[scanState.activeReviewIdx];

  return `
    <div class="stack" style="gap:14px">
      <div class="row" style="justify-content:space-between">
        <strong>Review detected subjects (${list.length}) — click cells below to toggle slots</strong>
        <div class="row">
          <button class="btn btn-sm" id="btn-scan-discard">Discard</button>
          <button class="btn btn-sm btn-primary" id="btn-scan-save">Save Timetable</button>
        </div>
      </div>

      <div class="stack" style="gap:8px">
        ${list
          .map(
            (sub, idx) => `
          <div class="list-item" style="${idx === scanState.activeReviewIdx ? 'border-color:var(--accent);background:var(--accent-soft)' : ''}">
            <div class="row" style="gap:8px;flex:1">
              <input class="input" data-rev-emoji="${idx}" value="${esc(sub.emoji)}" style="width:50px;text-align:center;padding:5px" />
              <input class="input" data-rev-name="${idx}" value="${esc(sub.name)}" style="max-width:220px;padding:6px 10px" />
              <label class="label" style="margin:0">Target%</label>
              <input class="input mono" type="number" min="1" max="100" data-rev-target="${idx}" value="${sub.target_percentage}" style="width:68px;padding:6px 8px" />
              <span class="badge mono">${sub.slots.length} slots</span>
            </div>
            <div class="row">
              <button class="btn btn-sm ${idx === scanState.activeReviewIdx ? 'btn-primary' : ''}" data-rev-edit="${idx}">
                ${idx === scanState.activeReviewIdx ? 'Editing Grid' : 'Edit Slots'}
              </button>
              <button class="btn btn-ghost btn-icon btn-sm" data-rev-remove="${idx}">${icons.trash}</button>
            </div>
          </div>
        `
          )
          .join('')}
      </div>

      ${
        active
          ? `<div class="timetable-scroll">
              <table class="timetable-table">
                <thead>
                  <tr>
                    <th>Grid for ${esc(active.emoji)} ${esc(active.name)}</th>
                    ${WEEKDAYS_SHORT.map((d) => `<th>${d}</th>`).join('')}
                  </tr>
                </thead>
                <tbody>
                  ${[1, 2, 3, 4, 5, 6, 7, 8]
                    .map(
                      (pd) => `
                    <tr>
                      <td class="period-col">P${pd}</td>
                      ${[0, 1, 2, 3, 4, 5, 6]
                        .map((wd) => {
                          const ownerIdx = list.findIndex((s) =>
                            s.slots.some((sl) => sl.weekday === wd && sl.period === pd)
                          );
                          const owner = ownerIdx >= 0 ? list[ownerIdx] : null;
                          const isCurrent = ownerIdx === scanState.activeReviewIdx;
                          return `
                            <td>
                              <button class="slot-cell ${owner ? 'filled' : ''}"
                                style="${isCurrent ? 'border-color:var(--accent);background:var(--accent-soft)' : ''}"
                                data-rev-cell-wd="${wd}" data-rev-cell-pd="${pd}">
                                ${owner ? `${esc(owner.emoji)} ${esc(owner.name)}` : '+'}
                              </button>
                            </td>
                          `;
                        })
                        .join('')}
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
          : ''
      }
    </div>
  `;
}

export function bindTimetableEvents(root) {
  root.querySelectorAll('[data-preset-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      root.querySelector('#sub-target').value = btn.dataset.presetTarget;
    });
  });

  root.querySelector('#add-subject-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    store.saveSubject({
      name: root.querySelector('#sub-name').value,
      emoji: root.querySelector('#sub-emoji').value,
      target_percentage: root.querySelector('#sub-target').value,
    });
    showToast('Subject added!', '📚');
  });

  root.querySelectorAll('[data-del-subject]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.deleteSubject(btn.dataset.delSubject);
      showToast('Subject removed.', '🗑️');
    });
  });

  root.querySelectorAll('[data-pick-assign]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeAssignSubjectId = btn.dataset.pickAssign;
      store.notify();
    });
  });

  root.querySelectorAll('[data-slot-wd]').forEach((cell) => {
    cell.addEventListener('click', () => {
      const wd = Number(cell.dataset.slotWd);
      const pd = Number(cell.dataset.slotPd);
      const existing = store.data.timetable_slots.find((sl) => sl.weekday === wd && sl.period === pd);
      if (!activeAssignSubjectId) {
        showToast('Add or select a subject first.', '📚');
        return;
      }
      if (existing && existing.subject_id === activeAssignSubjectId) {
        store.setTimetableSlot(wd, pd, '');
      } else {
        store.setTimetableSlot(wd, pd, activeAssignSubjectId);
      }
    });
  });

  root.querySelector('#btn-sample-scan')?.addEventListener('click', () => {
    const sample = getSampleScanPreview();
    scanState.previewSubjects = sample.subjects;
    scanState.activeReviewIdx = 0;
    scanState.error = '';
    store.notify();
  });

  root.querySelector('#btn-scan-open-settings')?.addEventListener('click', openSettingsModal);

  root.querySelector('#timetable-photo-input')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      validateTimetableFile(file);
    } catch (err) {
      scanState.error = err.message;
      scanState.needsKey = false;
      store.notify();
      return;
    }

    scanState.loading = true;
    scanState.error = '';
    scanState.needsKey = false;
    store.notify();

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await scanTimetableImage(String(reader.result), file.type);
        if (!res.subjects.length) {
          scanState.error = res.reason || 'Could not read timetable. Please upload a clearer photo.';
          scanState.previewSubjects = null;
        } else {
          scanState.previewSubjects = res.subjects;
          scanState.activeReviewIdx = 0;
        }
      } catch (err) {
        const msg = String(err.message || 'Scan failed');
        scanState.needsKey = msg.startsWith('NO_API_KEY:');
        scanState.error = msg.replace('NO_API_KEY: ', '');
      } finally {
        scanState.loading = false;
        store.notify();
      }
    };
    reader.readAsDataURL(file);
  });

  // Review sheet handlers
  root.querySelectorAll('[data-rev-emoji]').forEach((inp) => {
    inp.addEventListener('input', () => {
      scanState.previewSubjects[Number(inp.dataset.revEmoji)].emoji = inp.value;
    });
  });
  root.querySelectorAll('[data-rev-name]').forEach((inp) => {
    inp.addEventListener('input', () => {
      scanState.previewSubjects[Number(inp.dataset.revName)].name = inp.value;
    });
  });
  root.querySelectorAll('[data-rev-target]').forEach((inp) => {
    inp.addEventListener('input', () => {
      scanState.previewSubjects[Number(inp.dataset.revTarget)].target_percentage = Number(inp.value);
    });
  });
  root.querySelectorAll('[data-rev-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      scanState.activeReviewIdx = Number(btn.dataset.revEdit);
      store.notify();
    });
  });
  root.querySelectorAll('[data-rev-remove]').forEach((btn) => {
    btn.addEventListener('click', () => {
      scanState.previewSubjects.splice(Number(btn.dataset.revRemove), 1);
      if (!scanState.previewSubjects.length) scanState.previewSubjects = null;
      store.notify();
    });
  });
  root.querySelectorAll('[data-rev-cell-wd]').forEach((cell) => {
    cell.addEventListener('click', () => {
      const wd = Number(cell.dataset.revCellWd);
      const pd = Number(cell.dataset.revCellPd);
      const list = scanState.previewSubjects;
      const cur = list[scanState.activeReviewIdx];
      if (!cur) return;
      const hadIt = cur.slots.some((s) => s.weekday === wd && s.period === pd);
      for (const s of list) {
        s.slots = s.slots.filter((sl) => !(sl.weekday === wd && sl.period === pd));
      }
      if (!hadIt) cur.slots.push({ weekday: wd, period: pd });
      store.notify();
    });
  });

  root.querySelector('#btn-scan-discard')?.addEventListener('click', () => {
    scanState.previewSubjects = null;
    store.notify();
  });

  root.querySelector('#btn-scan-save')?.addEventListener('click', () => {
    const res = store.importScannedTimetable(scanState.previewSubjects || []);
    scanState.previewSubjects = null;
    showToast(`Saved! Added ${res.addedSubjects} new subjects & ${res.addedSlots} slots.`, '🎉');
  });
}
