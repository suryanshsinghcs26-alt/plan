import { icons } from '../lib/icons.js';
import { store } from '../lib/storage.js';
import { addDaysISO, esc, formatDateHuman, showToast, todayISO } from '../lib/utils.js';

let selectedTaskDate = todayISO();
let taskFilter = 'all';

export function renderTasksPage() {
  const { tasks, subjects } = store.data;
  const subMap = Object.fromEntries(subjects.map((s) => [s.id, s]));
  const today = todayISO();

  const dayTasks = tasks.filter((t) => t.date === selectedTaskDate);
  const filteredDayTasks = dayTasks.filter((t) =>
    taskFilter === 'pending' ? !t.done : taskFilter === 'done' ? t.done : true
  );

  const carriedTasks = tasks.filter((t) => t.date < selectedTaskDate && !t.done);
  const doneCount = dayTasks.filter((t) => t.done).length;
  const pct = dayTasks.length ? Math.round((doneCount / dayTasks.length) * 100) : 0;

  return `
    <div class="page-header animate-in">
      <div>
        <h1 class="page-title">Daily Tasks</h1>
        <p class="page-subtitle">${esc(formatDateHuman(selectedTaskDate))}</p>
      </div>
      <div class="row">
        <button class="btn btn-sm" id="task-prev-day">← Prev</button>
        <input class="input" type="date" id="task-date-picker" value="${esc(selectedTaskDate)}" style="width:auto;padding:6px 10px" />
        <button class="btn btn-sm" id="task-next-day">Next →</button>
        ${
          selectedTaskDate !== today
            ? `<button class="btn btn-sm btn-primary" id="task-jump-today">Today</button>`
            : ''
        }
      </div>
    </div>

    <div class="grid-dashboard">
      <section class="card animate-in stagger-1">
        <div class="card-header">
          <h2 class="card-title">✅ Tasks for ${selectedTaskDate === today ? 'Today' : esc(selectedTaskDate)}</h2>
          <span class="badge ${pct === 100 && dayTasks.length ? 'badge-sage' : ''} tabular">
            ${doneCount}/${dayTasks.length} (${pct}%)
          </span>
        </div>

        <div class="progress-track" style="margin-bottom:14px">
          <div class="progress-fill" style="width:${pct}%"></div>
        </div>

        <form id="full-task-form" class="stack" style="gap:10px;margin-bottom:16px">
          <div class="row" style="gap:8px;flex-wrap:nowrap">
            <input class="input" id="full-task-title" type="text" placeholder="Write a task..." required />
            <button class="btn btn-primary" type="submit">${icons.plus} Add</button>
          </div>
          <div class="row" style="gap:8px">
            <select class="select" id="full-task-priority" style="width:auto">
              <option value="normal">Normal priority</option>
              <option value="high">High priority</option>
              <option value="low">Low priority</option>
            </select>
            <select class="select" id="full-task-subject" style="width:auto">
              <option value="">No subject tag</option>
              ${subjects.map((s) => `<option value="${esc(s.id)}">${esc(s.emoji)} ${esc(s.name)}</option>`).join('')}
            </select>
            <div class="spacer"></div>
            <div class="pill-group">
              ${['all', 'pending', 'done']
                .map(
                  (f) => `
                <button type="button" class="pill-btn ${taskFilter === f ? 'active' : ''}" data-task-filter="${f}" style="padding:4px 10px;font-size:12px">
                  ${f[0].toUpperCase() + f.slice(1)}
                </button>
              `
                )
                .join('')}
            </div>
          </div>
        </form>

        ${
          !filteredDayTasks.length
            ? `<div class="empty-state">No ${taskFilter === 'all' ? '' : taskFilter + ' '}tasks on this date.</div>`
            : `<div class="stack" style="gap:8px">
                ${filteredDayTasks
                  .map((t) => {
                    const sub = t.subject_id ? subMap[t.subject_id] : null;
                    return `
                      <div class="task-row ${t.done ? 'done' : ''}">
                        <input type="checkbox" class="task-check" data-ft-toggle="${esc(t.id)}" ${t.done ? 'checked' : ''} />
                        <div style="flex:1;min-width:0">
                          <div class="task-title" style="font-weight:500">${esc(t.title)}</div>
                          <div class="row" style="gap:6px;margin-top:2px">
                            ${t.priority === 'high' ? '<span class="badge badge-coral">High</span>' : ''}
                            ${sub ? `<span class="badge">${esc(sub.emoji)} ${esc(sub.name)}</span>` : ''}
                          </div>
                        </div>
                        <button class="btn btn-ghost btn-icon btn-sm" data-ft-del="${esc(t.id)}">${icons.trash}</button>
                      </div>
                    `;
                  })
                  .join('')}
              </div>`
        }
      </section>

      <section class="card animate-in stagger-2">
        <div class="card-header">
          <div>
            <h2 class="card-title">📌 Carried Over (${carriedTasks.length})</h2>
            <p class="page-subtitle">Unfinished tasks from earlier days so nothing gets lost</p>
          </div>
        </div>

        ${
          !carriedTasks.length
            ? `<div class="empty-state">All past tasks are cleared! 🎉</div>`
            : `<div class="stack" style="gap:8px">
                ${carriedTasks
                  .map(
                    (t) => `
                  <div class="task-row">
                    <input type="checkbox" class="task-check" data-ft-toggle="${esc(t.id)}" />
                    <div style="flex:1;min-width:0">
                      <div class="task-title">${esc(t.title)}</div>
                      <div style="font-size:12px;color:var(--ink-muted)">From ${esc(t.date)}</div>
                    </div>
                    <button class="btn btn-sm" data-move-date="${esc(t.id)}">Move here</button>
                  </div>
                `
                  )
                  .join('')}
              </div>`
        }
      </section>
    </div>
  `;
}

export function bindTasksEvents(root) {
  root.querySelector('#task-prev-day')?.addEventListener('click', () => {
    selectedTaskDate = addDaysISO(selectedTaskDate, -1);
    store.notify();
  });
  root.querySelector('#task-next-day')?.addEventListener('click', () => {
    selectedTaskDate = addDaysISO(selectedTaskDate, 1);
    store.notify();
  });
  root.querySelector('#task-jump-today')?.addEventListener('click', () => {
    selectedTaskDate = todayISO();
    store.notify();
  });
  root.querySelector('#task-date-picker')?.addEventListener('change', (e) => {
    if (e.target.value) {
      selectedTaskDate = e.target.value;
      store.notify();
    }
  });

  root.querySelectorAll('[data-task-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      taskFilter = btn.dataset.taskFilter;
      store.notify();
    });
  });

  root.querySelector('#full-task-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const titleEl = root.querySelector('#full-task-title');
    store.addTask({
      title: titleEl.value,
      date: selectedTaskDate,
      priority: root.querySelector('#full-task-priority').value,
      subject_id: root.querySelector('#full-task-subject').value,
    });
    titleEl.value = '';
  });

  root.querySelectorAll('[data-ft-toggle]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const done = store.toggleTask(cb.dataset.ftToggle);
      if (done) {
        const list = store.data.tasks.filter((t) => t.date === selectedTaskDate);
        if (list.length && list.every((t) => t.done)) {
          showToast('100% of tasks completed for this day! 🎉', '🎉');
        }
      }
    });
  });

  root.querySelectorAll('[data-ft-del]').forEach((btn) => {
    btn.addEventListener('click', () => store.deleteTask(btn.dataset.ftDel));
  });

  root.querySelectorAll('[data-move-date]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.moveTaskToDate(btn.dataset.moveDate, selectedTaskDate);
      showToast(`Moved task to ${selectedTaskDate}.`, '📌');
    });
  });
}
