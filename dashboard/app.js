(function () {
  "use strict";

  const STATUSES = ["done", "blocked", "pr-created", "needs-review"];
  const STATUS_LABELS = {
    all: "全部",
    done: "已完成",
    blocked: "阻塞",
    "pr-created": "已建 PR",
    "needs-review": "待审查",
    unknown: "未知"
  };
  const STATUS_ALIASES = {
    "已完成": "done",
    完成: "done",
    阻塞: "blocked",
    被阻塞: "blocked",
    "已建-pr": "pr-created",
    "已建pr": "pr-created",
    "已创建-pr": "pr-created",
    "已创建pr": "pr-created",
    "待审查": "needs-review",
    待审核: "needs-review",
    待复核: "needs-review"
  };
  const REQUIRED_COLUMN_LABELS = {
    taskId: "任务 ID",
    status: "状态",
    repo: "仓库",
    worktree: "工作树",
    branch: "分支",
    commit: "提交",
    pr: "PR",
    nextStep: "下一步"
  };
  const REQUIRED_COLUMNS = {
    taskId: ["task id", "task", "id", "任务 id", "任务", "编号"],
    status: ["status", "状态"],
    repo: ["repo", "repository", "仓库", "代码库"],
    worktree: ["worktree", "工作树"],
    branch: ["branch", "分支"],
    commit: ["commit", "提交"],
    pr: ["pr", "pull request"],
    nextStep: ["next step", "next", "next action", "下一步", "后续动作"]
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
      renderEmpty(error.message || "无法解析 Markdown 表格。");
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
        els.sourceNote.textContent = "来源：" + file.name;
        render();
      } catch (error) {
        state.tasks = [];
        els.sourceNote.textContent = "来源：" + file.name;
        renderEmpty(error.message || "无法解析所选 Markdown 文件。");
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
    els.sourceNote.textContent = "来源：内置示例";
    return document.getElementById("embeddedSample").textContent;
  }

  function parseTaskIndex(markdown) {
    const rows = markdown
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.startsWith("|") && line.endsWith("|"));

    if (rows.length < 2) {
      throw new Error("未找到 Markdown 表格。");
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
        throw new Error("Markdown 表格有表头，但没有任务行。");
      }

      return tasks;
    }

    throw new Error("Markdown 表格分隔行无效。");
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
        throw new Error("缺少必需表格列：" + REQUIRED_COLUMN_LABELS[field]);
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
    if (Object.prototype.hasOwnProperty.call(STATUS_ALIASES, normalized)) {
      return STATUS_ALIASES[normalized];
    }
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
      renderEmpty("未找到任务行。");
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
      return "暂无任务行。请选择包含任务表格的 INDEX.md 文件。";
    }
    return "当前筛选下没有“" + formatStatus(filter) + "”任务。";
  }

  function formatStatus(status) {
    return STATUS_LABELS[status] || status || STATUS_LABELS.unknown;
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
    pill.textContent = formatStatus(status);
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
    els.emptyTitle.textContent = "无法读取任务表格";
    els.emptyMessage.textContent = "请确认 Markdown 文件包含任务 ID、状态、仓库、工作树、分支、提交、PR 和下一步列。详情：" + message;
  }
})();
