(function () {
  "use strict";

  const STATUSES = ["done", "blocked", "pr-created", "needs-review"];
  const REQUIRED_COLUMNS = {
    taskId: ["task id", "task", "id"],
    status: ["status"],
    repo: ["repo", "repository"],
    worktree: ["worktree"],
    branch: ["branch"],
    commit: ["commit"],
    pr: ["pr", "pull request"],
    nextStep: ["next step", "next", "next action"]
  };

  const state = {
    tasks: [],
    filter: "all"
  };

  const els = {
    rows: document.getElementById("taskRows"),
    taskPanel: document.getElementById("taskPanel"),
    emptyState: document.getElementById("emptyState"),
    emptyTitle: document.getElementById("emptyTitle"),
    emptyMessage: document.getElementById("emptyMessage"),
    sourceNote: document.getElementById("sourceNote"),
    indexFile: document.getElementById("indexFile"),
    filters: Array.from(document.querySelectorAll("[data-filter]")),
    filterCounts: {
      all: document.getElementById("filter-count-all"),
      done: document.getElementById("filter-count-done"),
      blocked: document.getElementById("filter-count-blocked"),
      "pr-created": document.getElementById("filter-count-pr-created"),
      "needs-review": document.getElementById("filter-count-needs-review")
    },
    stats: {
      total: document.getElementById("stat-total"),
      done: document.getElementById("stat-done"),
      blocked: document.getElementById("stat-blocked"),
      "pr-created": document.getElementById("stat-pr-created"),
      "needs-review": document.getElementById("stat-needs-review")
    }
  };

  document.addEventListener("DOMContentLoaded", init);

  async function init() {
    bindFilters();
    bindFileImport();

    try {
      const markdown = await loadMarkdown();
      state.tasks = parseTaskIndex(markdown);
      render();
    } catch (error) {
      state.tasks = [];
      renderEmpty(error.message || "The Markdown table could not be parsed.");
    }
  }

  function bindFilters() {
    els.filters.forEach((button) => {
      button.addEventListener("click", () => {
        setFilter(button.dataset.filter);
        renderRows();
      });
    });
  }

  function bindFileImport() {
    els.indexFile.addEventListener("change", async () => {
      const file = els.indexFile.files[0];
      if (!file) {
        return;
      }

      try {
        const markdown = await file.text();
        state.tasks = parseTaskIndex(markdown);
        setFilter("all");
        els.sourceNote.textContent = "Source: " + file.name;
        render();
      } catch (error) {
        state.tasks = [];
        els.sourceNote.textContent = "Source: " + file.name;
        renderEmpty(error.message || "The selected Markdown file could not be parsed.");
      } finally {
        els.indexFile.value = "";
      }
    });
  }

  function setFilter(filter) {
    state.filter = filter;
    els.filters.forEach((button) => {
      const isActive = button.dataset.filter === filter;
      button.classList.toggle("active", isActive);
      button.setAttribute("aria-pressed", String(isActive));
    });
  }

  async function loadMarkdown() {
    els.sourceNote.textContent = "Source: embedded sample";
    return document.getElementById("embeddedSample").textContent;
  }

  function parseTaskIndex(markdown) {
    const rows = markdown
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.startsWith("|") && line.endsWith("|"));

    if (rows.length < 2) {
      throw new Error("No Markdown table was found.");
    }

    for (let index = 0; index < rows.length - 1; index += 1) {
      const header = splitMarkdownRow(rows[index]);
      const separator = splitMarkdownRow(rows[index + 1]);

      if (!isSeparatorRow(separator)) {
        continue;
      }

      const columnMap = mapColumns(header);
      const bodyRows = rows.slice(index + 2);
      const tasks = bodyRows
        .map((row) => rowToTask(splitMarkdownRow(row), columnMap))
        .filter((task) => task.taskId || task.repo || task.nextStep);

      if (!tasks.length) {
        throw new Error("The Markdown table has headers but no task rows.");
      }

      return tasks;
    }

    throw new Error("The Markdown table separator row is invalid.");
  }

  function splitMarkdownRow(row) {
    return row
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split(/(?<!\\)\|/)
      .map((cell) => decodeEntities(stripMarkdown(cell.trim().replace(/\\\|/g, "|"))));
  }

  function isSeparatorRow(cells) {
    return cells.length > 1 && cells.every((cell) => /^:?-{3,}:?$/.test(cell.trim()));
  }

  function mapColumns(headers) {
    const normalizedHeaders = headers.map(normalizeHeader);
    const map = {};

    Object.keys(REQUIRED_COLUMNS).forEach((field) => {
      const names = REQUIRED_COLUMNS[field];
      const index = normalizedHeaders.findIndex((header) => names.includes(header));
      if (index === -1) {
        throw new Error("Missing required table column: " + names[0]);
      }
      map[field] = index;
    });

    return map;
  }

  function rowToTask(cells, map) {
    const status = normalizeStatus(cells[map.status] || "");

    return {
      taskId: cells[map.taskId] || "",
      status,
      repo: cells[map.repo] || "",
      worktree: cells[map.worktree] || "",
      branch: cells[map.branch] || "",
      commit: cells[map.commit] || "",
      pr: cells[map.pr] || "",
      nextStep: cells[map.nextStep] || ""
    };
  }

  function normalizeHeader(value) {
    return value.toLowerCase().replace(/\s+/g, " ").trim();
  }

  function normalizeStatus(value) {
    const normalized = value.toLowerCase().trim().replace(/_/g, "-").replace(/\s+/g, "-");
    return STATUSES.includes(normalized) ? normalized : normalized || "unknown";
  }

  function stripMarkdown(value) {
    return value
      .replace(/^\*\*(.*)\*\*$/, "$1")
      .replace(/^`(.*)`$/, "$1")
      .replace(/^\[(.*)\]\((.*)\)$/, "$2");
  }

  function decodeEntities(value) {
    const textarea = document.createElement("textarea");
    textarea.innerHTML = value;
    return textarea.value;
  }

  function render() {
    renderStats();

    if (!state.tasks.length) {
      renderEmpty("No task rows were found.");
      return;
    }

    els.emptyState.classList.add("hidden");
    els.taskPanel.classList.remove("hidden");
    renderRows();
  }

  function renderStats() {
    const totals = state.tasks.reduce(
      (acc, task) => {
        acc.total += 1;
        if (Object.prototype.hasOwnProperty.call(acc, task.status)) {
          acc[task.status] += 1;
        }
        return acc;
      },
      { total: 0, done: 0, blocked: 0, "pr-created": 0, "needs-review": 0 }
    );

    Object.keys(els.stats).forEach((key) => {
      els.stats[key].textContent = totals[key];
    });

    Object.keys(els.filterCounts).forEach((key) => {
      els.filterCounts[key].textContent = totals[key === "all" ? "total" : key];
    });
  }

  function renderRows() {
    const tasks = state.filter === "all"
      ? state.tasks
      : state.tasks.filter((task) => task.status === state.filter);

    els.rows.textContent = "";

    if (!tasks.length) {
      const row = document.createElement("tr");
      row.className = "no-results-row";
      const cell = document.createElement("td");
      cell.colSpan = 8;
      cell.textContent = getNoResultsMessage(state.filter);
      row.appendChild(cell);
      els.rows.appendChild(row);
      return;
    }

    tasks.forEach((task) => {
      const row = document.createElement("tr");
      row.className = "task-row " + task.status;

      appendTextCell(row, task.taskId);
      appendStatusCell(row, task.status);
      appendTextCell(row, task.repo);
      appendTextCell(row, task.worktree);
      appendTextCell(row, task.branch);
      appendTextCell(row, task.commit);
      appendPrCell(row, task.pr, task.status);
      appendTextCell(row, task.nextStep);

      els.rows.appendChild(row);
    });
  }

  function getNoResultsMessage(filter) {
    if (filter === "all") {
      return "No task rows are available yet. Choose an INDEX.md file with a task table to populate the dashboard.";
    }
    return "No " + formatStatus(filter) + " tasks match the current filter.";
  }

  function formatStatus(status) {
    return status
      .split("-")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ");
  }

  function appendTextCell(row, value) {
    const cell = document.createElement("td");
    cell.textContent = value || "-";
    row.appendChild(cell);
  }

  function appendStatusCell(row, status) {
    const cell = document.createElement("td");
    const pill = document.createElement("span");
    pill.className = "status-pill " + status;
    pill.textContent = status;
    cell.appendChild(pill);
    row.appendChild(cell);
  }

  function appendPrCell(row, value, status) {
    const cell = document.createElement("td");

    if (status === "pr-created" && value) {
      const link = document.createElement("a");
      link.href = value.startsWith("http") ? value : value;
      link.textContent = value;
      link.rel = "noreferrer";
      cell.appendChild(link);
    } else {
      cell.textContent = value || "-";
    }

    row.appendChild(cell);
  }

  function renderEmpty(message) {
    renderStats();
    els.rows.textContent = "";
    els.taskPanel.classList.add("hidden");
    els.emptyState.classList.remove("hidden");
    els.emptyTitle.textContent = "Could not read the task table";
    els.emptyMessage.textContent = "Check that the Markdown file includes a table with Task ID, Status, Repo, Worktree, Branch, Commit, PR, and Next Step columns. Details: " + message;
  }
})();
