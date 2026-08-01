"use strict"; 
/* ── Constants ──────────────────────────────────────────────── */
const STORAGE_KEY_TASKS = "todo_tasks_v2";
const STORAGE_KEY_FILTER = "todo_filter";

const PRIORITY_CONFIG = {
  high: { label: "High", dotClass: "", cssClass: "priority-high" },
  medium: { label: "Medium", dotClass: "", cssClass: "priority-med" },
  low: { label: "Low", dotClass: "", cssClass: "priority-low" },
  none: null,
};

/* ── State ──────────────────────────────────────────────────── */
let tasks = [];
let filter = "all";

/* ── DOM References ─────────────────────────────────────────── */
const $ = (id) => document.getElementById(id);
const $$ = (sel) => document.querySelectorAll(sel);

const dom = {
  taskList: $("task-list"),
  emptyState: $("empty-state"),
  taskInput: $("task-input"),
  prioritySel: $("priority-select"),
  addBtn: $("add-btn"),
  themeToggle: $("theme-toggle"),
  clearDone: $("clear-done"),
  dateLabel: $("date-label"),
  statTotal: $("stat-total"),
  statActive: $("stat-active"),
  statDone: $("stat-done"),
  progressFill: $("progress-fill"),
  progressPct: $("progress-pct"),
  toastCont: $("toast-container"),
};

/* ── Persistence ────────────────────────────────────────────── */
function loadState() {
  try {
    tasks = JSON.parse(localStorage.getItem(STORAGE_KEY_TASKS) || "[]");
    filter = localStorage.getItem(STORAGE_KEY_FILTER) || "all";
  } catch {
    tasks = [];
    filter = "all";
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY_TASKS, JSON.stringify(tasks));
  localStorage.setItem(STORAGE_KEY_FILTER, filter);
}

/* ── ID Generator ───────────────────────────────────────────── */
function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/* ── HTML Escape ────────────────────────────────────────────── */
function escHtml(str) {
  const map = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };
  return str.replace(/[&<>"']/g, (c) => map[c]);
}

/* ── Stats & Progress ───────────────────────────────────────── */
function updateStats() {
  const total = tasks.length;
  const done = tasks.filter((t) => t.done).length;
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);

  dom.statTotal.textContent = total;
  dom.statActive.textContent = total - done;
  dom.statDone.textContent = done;
  dom.progressFill.style.width = `${pct}%`;
  dom.progressPct.textContent = `${pct}%`;
}

/* ── Filter Buttons ─────────────────────────────────────────── */
function setFilter(newFilter) {
  filter = newFilter;
  saveState();

  $$(".filter-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.filter === filter);
  });

  render();
}

function initFilters() {
  $$(".filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => setFilter(btn.dataset.filter));
    btn.classList.toggle("active", btn.dataset.filter === filter);
  });
}

/* ── Build Task DOM Element ─────────────────────────────────── */
function buildTaskItem(task) {
  const el = document.createElement("div");
  el.className = `task-item${task.done ? " completed" : ""}`;
  el.dataset.id = task.id;
  el.setAttribute("role", "listitem");

  const cfg = PRIORITY_CONFIG[task.priority];
  const badgeHtml = cfg
    ? `<span class="priority-badge ${cfg.cssClass}" aria-label="${cfg.label} priority">
         <span class="priority-dot"></span>${cfg.label}
       </span>`
    : "";

  el.innerHTML = `
    <input
      type="checkbox"
      class="task-checkbox"
      id="chk-${escHtml(task.id)}"
      ${task.done ? "checked" : ""}
      aria-label="Mark task as ${task.done ? "incomplete" : "complete"}"
    />
    <label
      for="chk-${escHtml(task.id)}"
      class="task-text${task.done ? " done-text" : ""}"
    >${escHtml(task.text)}</label>
    ${badgeHtml}
    <button
      class="delete-btn"
      aria-label="Delete task"
      title="Delete task"
    >
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"
           stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M18 6L6 18M6 6l12 12"/>
      </svg>
    </button>
  `;

  el.querySelector(".task-checkbox").addEventListener("change", () =>
    toggleTask(task.id),
  );
  el.querySelector(".delete-btn").addEventListener("click", () =>
    removeTask(task.id, el),
  );

  return el;
}

/* ── Render ─────────────────────────────────────────────────── */
function render() {
  const visible = tasks.filter((t) => {
    if (filter === "active") return !t.done;
    if (filter === "done") return t.done;
    return true;
  });

  dom.taskList.innerHTML = "";

  if (visible.length === 0) {
    dom.emptyState.classList.add("visible");
  } else {
    dom.emptyState.classList.remove("visible");
    const frag = document.createDocumentFragment();
    visible.forEach((t) => frag.appendChild(buildTaskItem(t)));
    dom.taskList.appendChild(frag);
  }

  updateStats();
}

/* ── Actions ────────────────────────────────────────────────── */
function addTask() {
  const text = dom.taskInput.value.trim();
  if (!text) {
    dom.taskInput.focus();
    dom.taskInput.classList.add("shake");
    dom.taskInput.addEventListener(
      "animationend",
      () => dom.taskInput.classList.remove("shake"),
      { once: true },
    );
    return;
  }

  const priority = dom.prioritySel.value;
  tasks.unshift({
    id: uid(),
    text,
    done: false,
    priority,
    createdAt: Date.now(),
  });

  dom.taskInput.value = "";
  dom.prioritySel.value = "none";
  dom.taskInput.focus();

  saveState();
  render();
  toast("Task added");
}

function toggleTask(id) {
  const task = tasks.find((t) => t.id === id);
  if (!task) return;

  task.done = !task.done;
  task.doneAt = task.done ? Date.now() : null;

  saveState();
  render();

  if (task.done) {
    const remaining = tasks.filter((t) => !t.done).length;
    if (remaining === 0 && tasks.length > 0) {
      toast("All tasks complete! 🎉");
    }
  }
}

function removeTask(id, el) {
  el.classList.add("removing");
  el.addEventListener(
    "animationend",
    () => {
      tasks = tasks.filter((t) => t.id !== id);
      saveState();
      render();
    },
    { once: true },
  );
}

function clearDone() {
  const count = tasks.filter((t) => t.done).length;
  if (count === 0) return;

  tasks = tasks.filter((t) => !t.done);
  saveState();
  render();
  toast(`Cleared ${count} completed task${count > 1 ? "s" : ""}`);
}

/* ── Toast Notifications ────────────────────────────────────── */
function toast(message, duration = 2400) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  dom.toastCont.appendChild(el);

  setTimeout(() => {
    el.classList.add("out");
    el.addEventListener("animationend", () => el.remove(), { once: true });
  }, duration);
}

/* ── Date Label ─────────────────────────────────────────────── */
function initDateLabel() {
  dom.dateLabel.textContent = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

/* ── Keyboard Shortcuts ─────────────────────────────────────── */
function initKeyboardShortcuts() {
  document.addEventListener("keydown", (e) => {
    // Ctrl/Cmd + Enter anywhere → add task
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      addTask();
    }
    // / → focus input (when not already focused in an input)
    if (
      e.key === "/" &&
      document.activeElement !== dom.taskInput &&
      document.activeElement.tagName !== "INPUT"
    ) {
      e.preventDefault();
      dom.taskInput.focus();
    }
    // Escape → blur input
    if (e.key === "Escape" && document.activeElement === dom.taskInput) {
      dom.taskInput.blur();
    }
  });

  // Enter in input field
  dom.taskInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addTask();
    }
  });
}

/* ── Event Listeners ────────────────────────────────────────── */
function initEvents() {
  dom.addBtn.addEventListener("click", addTask);
  dom.themeToggle.addEventListener("click", toggleTheme);
  dom.clearDone.addEventListener("click", clearDone);
}

/* ── Init ───────────────────────────────────────────────────── */
function init() {
  initTheme();
  loadState();
  initDateLabel();
  initFilters();
  initEvents();
  initKeyboardShortcuts();
  render();
}

document.addEventListener("DOMContentLoaded", init);
