(function () {
  const BUCKETS = ["submitted", "rejected", "interview", "assessment", "offer"];
  const BUCKET_LABEL = {
    submitted: "Submitted",
    rejected: "Rejected",
    interview: "Interview",
    assessment: "Assessment",
    offer: "Offer",
  };
  const TILES = [
    ["submitted", "Submitted", "tile-submitted"],
    ["rejected", "Rejected", "tile-rejected"],
    ["interview", "Interviews", "tile-interview"],
    ["assessment", "Assessments", "tile-assessment"],
    ["offer", "Offers", "tile-offer"],
  ];

  const els = {
    stats: document.getElementById("stats"),
    error: document.getElementById("error"),
    presets: document.getElementById("presets"),
    month: document.getElementById("month-label"),
    grid: document.getElementById("cal-grid"),
    from: document.getElementById("from"),
    to: document.getElementById("to"),
    period: document.getElementById("period"),
    chart: document.getElementById("chart"),
    chips: document.getElementById("chips"),
    rows: document.getElementById("rows"),
    rowcount: document.getElementById("rowcount"),
    search: document.getElementById("search"),
    sortMark: document.getElementById("sort-mark"),
  };

  const state = {
    apps: [],
    query: "",
    range: "all",
    day: null,
    month: null,
    sources: new Set(),
    appliers: new Set(),
    statuses: new Set(),
    sort: "desc",
  };

  function todayET() {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const get = (t) => parts.find((p) => p.type === t).value;
    return get("year") + "-" + get("month") + "-" + get("day");
  }

  function addDays(iso, n) {
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + n));
    const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(dt.getUTCDate()).padStart(2, "0");
    return dt.getUTCFullYear() + "-" + mm + "-" + dd;
  }

  function dateKey(app) {
    const d = String((app && app.date) || "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
    const m = String((app && app.submitted_at) || "").match(/\d{4}-\d{2}-\d{2}/);
    return m ? m[0] : "unknown";
  }

  function siteLabel(site) {
    const raw = String(site || "").trim();
    if (!raw) return "Unknown";
    const known = { greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby", workday: "Workday" };
    return known[raw.toLowerCase()] || raw;
  }

  function applierLabel(value) {
    const raw = String(value || "").trim();
    return raw || "Unknown";
  }

  function bucket(app) {
    const blob = (String(app.status || "") + " " + String(app.reply_status || "")).toLowerCase();
    if (/offer/.test(blob)) return "offer";
    if (/assess|take[- ]?home|coding test|\boa\b|hackerrank/.test(blob)) return "assessment";
    if (/interview|phone screen|onsite|on-site/.test(blob)) return "interview";
    if (/reject|declin|not selected/.test(blob)) return "rejected";
    return "submitted";
  }

  function statusText(app) {
    const reply = String(app.reply_status || "").trim();
    const raw = String(app.status || "").trim();
    if (bucket(app) !== "submitted" && reply) return reply;
    return raw || BUCKET_LABEL[bucket(app)];
  }

  function minutes(app) {
    const m = String(app.submitted_at || "").match(/(\d{1,2}):(\d{2})/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
  }

  function shortDate(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "—";
    const [y, m, d] = iso.split("-").map(Number);
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(y, m - 1, d)));
  }

  function monthTitle(y, m) {
    return new Intl.DateTimeFormat("en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(y, m, 1)));
  }

  function safeUrl(url) {
    try {
      const u = new URL(String(url || "").trim());
      if (u.protocol === "http:" || u.protocol === "https:") return u.href;
    } catch (e) { /* ignore */ }
    return "";
  }

  function inRange(key) {
    if (state.range === "all") return true;
    if (key === "unknown") return false;
    const today = todayET();
    if (state.range === "today") return key === today;
    if (state.range === "yesterday") return key === addDays(today, -1);
    if (state.range === "week") return key >= addDays(today, -6) && key <= today;
    if (state.range === "day") return key === state.day;
    if (state.range === "custom") {
      if (els.from.value && key < els.from.value) return false;
      if (els.to.value && key > els.to.value) return false;
      if (!els.from.value && !els.to.value) return true;
      return true;
    }
    return true;
  }

  function matchesQuery(app) {
    const q = state.query.trim().toLowerCase();
    if (!q) return true;
    return [app.company, app.role, app.job_id, siteLabel(app.site), app.applied_by, app.status, app.reply_status]
      .join("\n")
      .toLowerCase()
      .includes(q);
  }

  function passes(app, skip) {
    if (!inRange(dateKey(app)) || !matchesQuery(app)) return false;
    if (skip !== "source" && state.sources.size && !state.sources.has(siteLabel(app.site))) return false;
    if (skip !== "by" && state.appliers.size && !state.appliers.has(applierLabel(app.applied_by))) return false;
    if (skip !== "status" && state.statuses.size && !state.statuses.has(bucket(app))) return false;
    return true;
  }

  function visible() {
    return state.apps.filter((app) => passes(app, null)).sort(compareRows);
  }

  function compareRows(a, b) {
    const da = dateKey(a);
    const db = dateKey(b);
    if (da === "unknown" && db !== "unknown") return 1;
    if (db === "unknown" && da !== "unknown") return -1;
    const dir = state.sort === "asc" ? 1 : -1;
    if (da !== db) return da < db ? -dir : dir;
    return (minutes(a) - minutes(b)) * dir;
  }

  function counts(skip, pick) {
    const map = new Map();
    state.apps.forEach((app) => {
      if (!passes(app, skip)) return;
      const key = pick(app);
      map.set(key, (map.get(key) || 0) + 1);
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }

  function clearRangeInputs() {
    els.from.value = "";
    els.to.value = "";
  }

  function setRange(range) {
    state.range = range;
    state.day = null;
    clearRangeInputs();
    render();
  }

  function render() {
    const rows = visible();
    renderStats(rows);
    renderPresets();
    renderCalendar();
    renderPeriod(rows);
    renderChart(rows);
    renderChips();
    renderTable(rows);
  }

  function renderStats(rows) {
    const tally = Object.fromEntries(BUCKETS.map((b) => [b, 0]));
    rows.forEach((app) => { tally[bucket(app)] += 1; });
    els.stats.replaceChildren();
    TILES.forEach(([key, label, cls]) => {
      const tile = document.createElement("article");
      tile.className = "tile " + cls;
      const num = document.createElement("b");
      num.textContent = String(tally[key]);
      const name = document.createElement("span");
      name.textContent = label;
      tile.append(num, name);
      els.stats.appendChild(tile);
    });
  }

  function renderPresets() {
    els.presets.querySelectorAll("button").forEach((btn) => {
      btn.setAttribute("aria-pressed", btn.dataset.range === state.range ? "true" : "false");
    });
  }

  function dayCounts() {
    const map = new Map();
    state.apps.forEach((app) => {
      const key = dateKey(app);
      if (key === "unknown") return;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }

  function dayClass(iso) {
    const today = todayET();
    if (state.range === "today" && iso === today) return " on";
    if (state.range === "yesterday" && iso === addDays(today, -1)) return " on";
    if (state.range === "day" && iso === state.day) return " on";
    if (state.range === "week" && iso >= addDays(today, -6) && iso <= today) return " in";
    if (state.range === "custom") {
      const from = els.from.value;
      const to = els.to.value;
      if ((from && iso < from) || (to && iso > to)) return "";
      if (from || to) return " in";
    }
    return "";
  }

  function renderCalendar() {
    if (!state.month) {
      const today = todayET();
      const keys = state.apps.map(dateKey).filter((k) => k !== "unknown").sort();
      const focus = keys.includes(today) ? today : (keys[keys.length - 1] || today);
      state.month = { y: Number(focus.slice(0, 4)), m: Number(focus.slice(5, 7)) - 1 };
    }
    const y = state.month.y;
    const m = state.month.m;
    els.month.textContent = monthTitle(y, m);
    const first = new Date(Date.UTC(y, m, 1)).getUTCDay();
    const count = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const badges = dayCounts();
    els.grid.replaceChildren();
    for (let i = 0; i < first; i++) {
      const blank = document.createElement("span");
      els.grid.appendChild(blank);
    }
    for (let d = 1; d <= count; d++) {
      const iso = y + "-" + String(m + 1).padStart(2, "0") + "-" + String(d).padStart(2, "0");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "day" + dayClass(iso);
      btn.dataset.date = iso;
      btn.textContent = String(d);
      const n = badges.get(iso) || 0;
      if (n) {
        const badge = document.createElement("span");
        badge.className = "badge";
        badge.textContent = String(n);
        btn.appendChild(badge);
      }
      els.grid.appendChild(btn);
    }
  }

  function periodLabel() {
    const dates = state.apps.map(dateKey).filter((d) => d !== "unknown").sort();
    const today = todayET();
    if (state.range === "all") return dates.length ? "All days since " + shortDate(dates[0]) : "All days";
    if (state.range === "today") return "Today, " + shortDate(today);
    if (state.range === "yesterday") return "Yesterday, " + shortDate(addDays(today, -1));
    if (state.range === "week") return "Last 7 days";
    if (state.range === "day") return shortDate(state.day);
    const from = els.from.value;
    const to = els.to.value;
    if (from && to) return shortDate(from) + " – " + shortDate(to);
    if (from) return "From " + shortDate(from);
    if (to) return "Through " + shortDate(to);
    return "All days";
  }

  function renderPeriod(rows) {
    const tally = { submitted: 0, rejected: 0, interview: 0 };
    rows.forEach((app) => {
      const b = bucket(app);
      if (b in tally) tally[b] += 1;
    });
    els.period.replaceChildren();
    const h = document.createElement("h2");
    h.textContent = "Selected period";
    const sub = document.createElement("p");
    sub.className = "period-title";
    sub.textContent = periodLabel();
    els.period.append(h, sub);
    [["Submitted", tally.submitted], ["Rejections", tally.rejected], ["Interviews", tally.interview]].forEach(([label, n]) => {
      const line = document.createElement("div");
      line.className = "stat-line";
      const name = document.createElement("span");
      name.textContent = label;
      const num = document.createElement("b");
      num.textContent = String(n);
      line.append(name, num);
      els.period.appendChild(line);
    });
  }

  function chartKeys(rows) {
    const today = todayET();
    if (state.range === "week") {
      const keys = [];
      for (let i = 6; i >= 0; i--) keys.push(addDays(today, -i));
      return keys;
    }
    if (state.range === "custom" && els.from.value && els.to.value && els.from.value <= els.to.value) {
      const keys = [];
      let k = els.from.value;
      while (k <= els.to.value && keys.length < 31) {
        keys.push(k);
        k = addDays(k, 1);
      }
      return keys;
    }
    if (state.range === "today") return [today];
    if (state.range === "yesterday") return [addDays(today, -1)];
    if (state.range === "day" && state.day) return [state.day];
    return Array.from(new Set(rows.map(dateKey).filter((k) => k !== "unknown"))).sort();
  }

  function renderChart(rows) {
    els.chart.replaceChildren();
    const h = document.createElement("h2");
    h.textContent = "Submissions per day";
    els.chart.appendChild(h);
    const keys = chartKeys(rows);
    const counts = new Map();
    rows.forEach((app) => {
      const key = dateKey(app);
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    if (!keys.length) {
      const p = document.createElement("p");
      p.className = "empty";
      p.textContent = "No submissions in this period.";
      els.chart.appendChild(p);
      return;
    }
    const max = Math.max(1, ...keys.map((k) => counts.get(k) || 0));
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 300 130");
    svg.setAttribute("class", "chart-svg");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Submissions per day");
    const n = keys.length;
    const gap = n > 14 ? 2 : 6;
    const left = 8;
    const barW = Math.max(2, Math.min(36, (284 - gap * Math.max(n - 1, 0)) / n));
    keys.forEach((key, i) => {
      const value = counts.get(key) || 0;
      const bh = Math.round((value / max) * 78);
      const x = left + i * (barW + gap);
      const y = 90 - bh;
      const rect = document.createElementNS(svgNS, "rect");
      rect.setAttribute("x", String(x));
      rect.setAttribute("y", String(y));
      rect.setAttribute("width", String(barW));
      rect.setAttribute("height", String(Math.max(bh, value ? 2 : 0)));
      rect.setAttribute("rx", "3");
      rect.setAttribute("fill", "#3b82f6");
      svg.appendChild(rect);
      if (value) {
        const label = document.createElementNS(svgNS, "text");
        label.setAttribute("x", String(x + barW / 2));
        label.setAttribute("y", String(y - 4));
        label.setAttribute("text-anchor", "middle");
        label.setAttribute("fill", "#cbd5e1");
        label.setAttribute("font-size", "10");
        label.textContent = String(value);
        svg.appendChild(label);
      }
      const day = document.createElementNS(svgNS, "text");
      day.setAttribute("x", String(x + barW / 2));
      day.setAttribute("y", "112");
      day.setAttribute("text-anchor", "middle");
      day.setAttribute("fill", "#8b9bb3");
      day.setAttribute("font-size", "9");
      day.textContent = shortDate(key).replace(/, \d{4}$/, "");
      svg.appendChild(day);
    });
    els.chart.appendChild(svg);
  }

  function renderChips() {
    els.chips.replaceChildren();
    const groups = [
      ["SOURCE", "source", state.sources, counts("source", (app) => siteLabel(app.site))],
      ["APPLIED BY", "by", state.appliers, counts("by", (app) => applierLabel(app.applied_by))],
      ["STATUS", "status", state.statuses, statusEntries()],
    ];
    groups.forEach(([title, group, selected, entries]) => {
      const wrap = document.createElement("div");
      wrap.className = "group";
      const p = document.createElement("p");
      p.textContent = title;
      const row = document.createElement("div");
      row.className = "chip-row";
      entries.forEach(([key, n]) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "chip";
        btn.dataset.group = group;
        btn.dataset.value = key;
        btn.setAttribute("aria-pressed", selected.has(key) ? "true" : "false");
        btn.append(document.createTextNode(group === "status" ? BUCKET_LABEL[key] : key));
        const count = document.createElement("i");
        count.textContent = String(n);
        btn.appendChild(count);
        row.appendChild(btn);
      });
      wrap.append(p, row);
      els.chips.appendChild(wrap);
    });
  }

  function statusEntries() {
    const map = new Map(counts("status", bucket));
    return BUCKETS.filter((key) => map.get(key) || state.statuses.has(key)).map((key) => [key, map.get(key) || 0]);
  }

  function renderTable(rows) {
    els.sortMark.textContent = state.sort === "asc" ? "▲" : "▼";
    els.rowcount.textContent = rows.length + (rows.length === 1 ? " row" : " rows");
    els.rows.replaceChildren();
    if (!rows.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 7;
      td.className = "empty";
      td.textContent = state.apps.length ? "No applications match." : "No applications yet.";
      tr.appendChild(td);
      els.rows.appendChild(tr);
      return;
    }
    rows.forEach((app) => {
      const tr = document.createElement("tr");
      tr.append(
        cell(dateKey(app) === "unknown" ? "—" : shortDate(dateKey(app)).replace(/, \d{4}$/, "")),
        cell(String(app.company || "").trim() || "—"),
        roleCell(app),
        idCell(app),
        cell(siteLabel(app.site)),
        cell(applierLabel(app.applied_by)),
        statusCell(app)
      );
      els.rows.appendChild(tr);
    });
  }

  function cell(text) {
    const td = document.createElement("td");
    td.textContent = text;
    return td;
  }

  function roleCell(app) {
    const td = document.createElement("td");
    const href = safeUrl(app.url);
    const label = String(app.role || "").trim() || "—";
    if (!href) {
      td.textContent = label;
      return td;
    }
    const a = document.createElement("a");
    a.className = "role";
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = label;
    td.appendChild(a);
    return td;
  }

  function idCell(app) {
    const td = document.createElement("td");
    td.className = "jid";
    const id = String(app.job_id || "").trim();
    td.append(document.createTextNode(id || "—"));
    if (id) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "copy";
      btn.dataset.copy = id;
      btn.textContent = "Copy";
      td.appendChild(btn);
    }
    return td;
  }

  function statusCell(app) {
    const td = document.createElement("td");
    const pill = document.createElement("span");
    pill.className = "pill pill-" + bucket(app);
    pill.textContent = statusText(app);
    td.appendChild(pill);
    return td;
  }

  function csvCell(value) {
    let s = String(value == null ? "" : value);
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function exportCsv() {
    const header = ["date", "company", "role", "job_id", "url", "site", "status", "submitted_at", "applied_by", "reply_status"];
    const lines = [header.join(",")];
    visible().forEach((app) => {
      lines.push([
        dateKey(app) === "unknown" ? "" : dateKey(app),
        app.company, app.role, app.job_id, app.url, app.site, app.status, app.submitted_at, app.applied_by, app.reply_status,
      ].map(csvCell).join(","));
    });
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "applications.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function toggleSet(set, value) {
    if (set.has(value)) set.delete(value);
    else set.add(value);
  }

  els.presets.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-range]");
    if (!btn) return;
    setRange(btn.dataset.range);
  });

  document.getElementById("prev-month").addEventListener("click", () => {
    if (!state.month) return;
    state.month.m -= 1;
    if (state.month.m < 0) { state.month.m = 11; state.month.y -= 1; }
    renderCalendar();
  });
  document.getElementById("next-month").addEventListener("click", () => {
    if (!state.month) return;
    state.month.m += 1;
    if (state.month.m > 11) { state.month.m = 0; state.month.y += 1; }
    renderCalendar();
  });

  els.grid.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-date]");
    if (!btn) return;
    const iso = btn.dataset.date;
    if (state.range === "day" && state.day === iso) setRange("all");
    else {
      state.range = "day";
      state.day = iso;
      clearRangeInputs();
      render();
    }
  });

  function onRangeInput() {
    state.range = els.from.value || els.to.value ? "custom" : "all";
    state.day = null;
    render();
  }
  els.from.addEventListener("change", onRangeInput);
  els.to.addEventListener("change", onRangeInput);

  els.search.addEventListener("input", () => {
    state.query = els.search.value;
    render();
  });

  els.chips.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-group]");
    if (!btn) return;
    const sets = { source: state.sources, by: state.appliers, status: state.statuses };
    toggleSet(sets[btn.dataset.group], btn.dataset.value);
    render();
  });

  document.getElementById("reset").addEventListener("click", () => {
    state.query = "";
    els.search.value = "";
    state.sources.clear();
    state.appliers.clear();
    state.statuses.clear();
    state.sort = "desc";
    setRange("all");
  });

  document.getElementById("sort-date").addEventListener("click", () => {
    state.sort = state.sort === "desc" ? "asc" : "desc";
    render();
  });

  document.getElementById("export").addEventListener("click", exportCsv);

  els.rows.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-copy]");
    if (!btn) return;
    const text = btn.dataset.copy;
    const done = () => {
      btn.textContent = "Copied";
      setTimeout(() => { btn.textContent = "Copy"; }, 1200);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else fallbackCopy(text, done);
  });

  function fallbackCopy(text, done) {
    const area = document.createElement("textarea");
    area.value = text;
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
    done();
  }

  fetch("data/applications.json", { cache: "no-store" })
    .then((res) => {
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    })
    .then((data) => {
      const list = data && Array.isArray(data.applications) ? data.applications : [];
      state.apps = list.filter((app) => app && typeof app === "object");
      render();
    })
    .catch(() => {
      els.error.hidden = false;
      els.error.textContent = "Could not load data/applications.json.";
      render();
    });
})();
