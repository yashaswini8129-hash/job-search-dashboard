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
    ["submitted", "Submitted", "tile-submitted", "M3 12l18-9-7 18-2.2-8.2L3 12z"],
    ["rejected", "Rejected", "tile-rejected", "M6 6l12 12M18 6L6 18"],
    ["interview", "Interviews", "tile-interview", "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c.6-2.6 2.6-4 5-4s4.4 1.4 5 4M16 11a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM16 15c2.2.2 3.8 1.4 4.4 4"],
    ["assessment", "Assessments", "tile-assessment", "M8 4h8a2 2 0 0 1 2 2v14l-6-3-6 3V6a2 2 0 0 1 2-2z"],
    ["offer", "Offers", "tile-offer", "M12 3l2.4 5.2L20 9.2l-4 3.8.9 5.8L12 16.8 7.1 18.8 8 13 4 9.2l5.6-1z"],
  ];
  const COPY_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10" fill="none" stroke="currentColor" stroke-width="2"/></svg>';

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
    cards: document.getElementById("cards"),
    rowcount: document.getElementById("rowcount"),
    search: document.getElementById("search"),
    sortMark: document.getElementById("sort-mark"),
    updated: document.getElementById("updated"),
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
    if (/reject|declin|not selected|\bclosed\b/.test(blob)) return "rejected";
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
    TILES.forEach(([key, label, cls, path]) => {
      const tile = document.createElement("article");
      tile.className = "tile " + cls;
      const icon = document.createElement("div");
      icon.className = "tile-icon";
      icon.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="' + path + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      const text = document.createElement("div");
      const num = document.createElement("b");
      num.textContent = String(tally[key]);
      const name = document.createElement("span");
      name.textContent = label;
      text.append(num, name);
      tile.append(icon, text);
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
      const n = badges.get(iso) || 0;
      const btn = document.createElement("button");
      btn.type = "button";
      const classes = ["day"];
      if (n) classes.push("has");
      if (iso === todayET()) classes.push("today");
      const mark = dayClass(iso).trim();
      if (mark) classes.push(mark);
      btn.className = classes.join(" ");
      btn.dataset.date = iso;
      const num = document.createElement("span");
      num.className = "dnum";
      num.textContent = String(d);
      btn.appendChild(num);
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

  function chartKeys() {
    const today = todayET();
    const keys = [];
    for (let i = 13; i >= 0; i--) keys.push(addDays(today, -i));
    return keys;
  }

  function renderChart(rows) {
    els.chart.replaceChildren();
    const h = document.createElement("h2");
    h.textContent = "Submissions per day";
    els.chart.appendChild(h);
    const keys = chartKeys();
    const counts = new Map();
    rows.forEach((app) => {
      const key = dateKey(app);
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    const peak = Math.max(0, ...keys.map((k) => counts.get(k) || 0));
    const max = peak <= 4 ? 4 : Math.ceil(peak / 4) * 4;
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 320 168");
    svg.setAttribute("class", "chart-svg");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Submissions over the last 14 days");
    const left = 28;
    const top = 14;
    const plotW = 284;
    const plotH = 112;
    const base = top + plotH;
    [max, max / 2, 0].forEach((tick) => {
      const y = base - (tick / max) * plotH;
      const line = document.createElementNS(svgNS, "line");
      line.setAttribute("x1", String(left));
      line.setAttribute("x2", String(left + plotW));
      line.setAttribute("y1", String(y));
      line.setAttribute("y2", String(y));
      line.setAttribute("stroke", "#243049");
      line.setAttribute("stroke-dasharray", tick === 0 ? "0" : "3 3");
      svg.appendChild(line);
      const label = document.createElementNS(svgNS, "text");
      label.setAttribute("x", "2");
      label.setAttribute("y", String(y + 3));
      label.setAttribute("fill", "#8b9bb3");
      label.setAttribute("font-size", "9");
      label.textContent = String(Math.round(tick));
      svg.appendChild(label);
    });
    const n = keys.length;
    const gap = 4;
    const barW = (plotW - gap * (n - 1)) / n;
    keys.forEach((key, i) => {
      const value = counts.get(key) || 0;
      const bh = (value / max) * plotH;
      const x = left + i * (barW + gap);
      const y = base - bh;
      if (value) {
        const rect = document.createElementNS(svgNS, "rect");
        rect.setAttribute("x", String(x));
        rect.setAttribute("y", String(y));
        rect.setAttribute("width", String(barW));
        rect.setAttribute("height", String(Math.max(bh, 2)));
        rect.setAttribute("rx", "2");
        rect.setAttribute("fill", "#3b82f6");
        svg.appendChild(rect);
        const label = document.createElementNS(svgNS, "text");
        label.setAttribute("x", String(x + barW / 2));
        label.setAttribute("y", String(y - 3));
        label.setAttribute("text-anchor", "middle");
        label.setAttribute("fill", "#e2e8f0");
        label.setAttribute("font-size", "9");
        label.textContent = String(value);
        svg.appendChild(label);
      }
      const day = document.createElementNS(svgNS, "text");
      day.setAttribute("x", String(x + barW / 2));
      day.setAttribute("y", String(base + 14));
      day.setAttribute("text-anchor", "middle");
      day.setAttribute("fill", "#8b9bb3");
      day.setAttribute("font-size", "8");
      day.textContent = String(Number(key.slice(8)));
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
      renderCards(rows);
      return;
    }
    rows.forEach((app) => {
      const tr = document.createElement("tr");
      tr.append(
        cell(dateKey(app) === "unknown" ? "—" : shortDate(dateKey(app)).replace(/, \d{4}$/, "")),
        companyCell(app),
        roleCell(app),
        idCell(app),
        cell(siteLabel(app.site)),
        cell(applierLabel(app.applied_by)),
        statusCell(app)
      );
      els.rows.appendChild(tr);
    });
    renderCards(rows);
  }

  function renderCards(rows) {
    els.cards.replaceChildren();
    if (!rows.length) {
      const p = document.createElement("p");
      p.className = "empty";
      p.textContent = state.apps.length ? "No applications match." : "No applications yet.";
      els.cards.appendChild(p);
      return;
    }
    rows.forEach((app) => {
      const card = document.createElement("article");
      card.className = "result-card";
      const top = document.createElement("div");
      top.className = "result-top";
    top.appendChild(logoImg(app));
      const company = document.createElement("span");
      company.textContent = String(app.company || "").trim() || "—";
      top.appendChild(company);
      const role = roleLink(app);
      const meta = document.createElement("div");
      meta.className = "result-meta";
      meta.append(idPill(app), statusPill(app));
      const source = document.createElement("div");
      source.className = "hint";
      source.textContent = siteLabel(app.site);
      card.append(top, role, meta, source);
      els.cards.appendChild(card);
    });
  }

  function cell(text) {
    const td = document.createElement("td");
    td.textContent = text;
    td.title = text;
    return td;
  }

  function companyCell(app) {
    const td = document.createElement("td");
    const name = String(app.company || "").trim() || "—";
    td.title = name;
    const wrap = document.createElement("div");
    wrap.className = "company-cell";
    wrap.appendChild(logoImg(app));
    const span = document.createElement("span");
    span.textContent = name;
    wrap.appendChild(span);
    td.appendChild(wrap);
    return td;
  }

  const ATS_HOSTS = [
    "ashbyhq.com", "lever.co", "greenhouse.io", "myworkdayjobs.com", "workday.com",
    "smartrecruiters.com", "icims.com", "jobvite.com", "taleo.net", "successfactors.com",
    "breezy.hr", "recruitee.com", "bamboohr.com", "workable.com", "careerpuck.com",
    "eightfold.ai", "comeet.co", "pinpointhq.com", "teamtailor.com",
  ];
  const COMPANY_DOMAINS = {
    amplitude: "amplitude.com",
    snowflake: "snowflake.com",
    rula: "rula.com",
    reddit: "reddit.com",
    "gen digital": "gendigital.com",
    outset: "outset.ai",
    lyft: "lyft.com",
    block: "block.xyz",
    mongodb: "mongodb.com",
    ripple: "ripple.com",
    stripe: "stripe.com",
  };

  function isAtsHost(hostname) {
    const host = String(hostname || "").replace(/^www\./, "").toLowerCase();
    return ATS_HOSTS.some((domain) => host === domain || host.endsWith("." + domain));
  }

  function logoDomain(app) {
    const href = safeUrl(app.url);
    let host = "";
    try { host = new URL(href).hostname.replace(/^www\./, ""); } catch (e) { /* no url */ }
    if (host && !isAtsHost(host)) return host;
    const company = String(app.company || "").trim();
    if (!company) return host;
    const mapped = COMPANY_DOMAINS[company.toLowerCase()];
    if (mapped) return mapped;
    return company.toLowerCase().replace(/\s+/g, "") + ".com";
  }

  function logoColor(name) {
    const colors = ["#2563eb", "#7c3aed", "#db2777", "#ea580c", "#059669", "#0891b2", "#4f46e5", "#b45309"];
    let hash = 0;
    const text = String(name || "");
    for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
    return colors[hash % colors.length];
  }

  function logoFallback(company) {
    const mark = document.createElement("span");
    mark.className = "logo-fallback";
    mark.textContent = (String(company || "?").trim()[0] || "?").toUpperCase();
    mark.style.background = logoColor(company);
    return mark;
  }

  function logoImg(app) {
    const domain = logoDomain(app);
    if (!domain) return logoFallback(app.company);
    const img = document.createElement("img");
    img.src = "https://www.google.com/s2/favicons?domain=" + encodeURIComponent(domain) + "&sz=64";
    img.alt = "";
    img.width = 18;
    img.height = 18;
    img.addEventListener("error", () => img.replaceWith(logoFallback(app.company)));
    return img;
  }

  function roleLink(app) {
    const href = safeUrl(app.url);
    const label = String(app.role || "").trim() || "—";
    if (!href) {
      const span = document.createElement("span");
      span.textContent = label;
      return span;
    }
    const a = document.createElement("a");
    a.className = "role";
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = label;
    a.title = label;
    return a;
  }

  function roleCell(app) {
    const td = document.createElement("td");
    td.className = "role-cell";
    td.appendChild(roleLink(app));
    return td;
  }

  function shortId(id) {
    return id.length > 8 ? id.slice(0, 8) + "…" : id;
  }

  function idPill(app) {
    const id = String(app.job_id || "").trim();
    const pill = document.createElement("span");
    pill.className = "id-pill";
    if (!id) {
      pill.textContent = "—";
      return pill;
    }
    pill.title = id;
    const text = document.createElement("span");
    text.textContent = shortId(id);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "copy";
    btn.dataset.copy = id;
    btn.setAttribute("aria-label", "Copy job ID");
    btn.title = "Copy job ID";
    btn.innerHTML = COPY_ICON;
    pill.append(text, btn);
    return pill;
  }

  function idCell(app) {
    const td = document.createElement("td");
    const id = String(app.job_id || "").trim();
    td.title = id;
    td.appendChild(idPill(app));
    return td;
  }

  function statusPill(app) {
    const pill = document.createElement("span");
    pill.className = "pill pill-" + bucket(app);
    pill.textContent = statusText(app);
    return pill;
  }

  function statusCell(app) {
    const td = document.createElement("td");
    td.appendChild(statusPill(app));
    return td;
  }

  function formatUpdated(value) {
    const raw = String(value || "").trim();
    const match = raw.match(/^(\d{4}-\d{2}-\d{2})(?:\s+(\d{1,2}):(\d{2}))?\s*(.*)$/);
    if (!match) return raw || "Unknown";
    let text = shortDate(match[1]);
    if (match[2]) {
      let hour = Number(match[2]);
      const suffix = hour >= 12 ? "PM" : "AM";
      hour = hour % 12 || 12;
      text += " · " + hour + ":" + match[3] + " " + suffix;
    }
    if (match[4]) text += " " + match[4].trim();
    return text;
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

  function onCopyClick(event) {
    const btn = event.target.closest("button[data-copy]");
    if (!btn) return;
    const text = btn.dataset.copy;
    const done = () => {
      btn.classList.add("copied");
      btn.textContent = "Copied";
      setTimeout(() => {
        btn.classList.remove("copied");
        btn.innerHTML = COPY_ICON;
      }, 1200);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else fallbackCopy(text, done);
  }
  els.rows.addEventListener("click", onCopyClick);
  els.cards.addEventListener("click", onCopyClick);

  document.getElementById("filters-toggle").addEventListener("click", () => {
    const filters = document.getElementById("filters");
    const open = filters.classList.toggle("open");
    const toggle = document.getElementById("filters-toggle");
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    toggle.textContent = open ? "Hide" : "Show";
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
      els.updated.textContent = formatUpdated(data && data.updated);
      render();
    })
    .catch(() => {
      els.error.hidden = false;
      els.error.textContent = "Could not load data/applications.json.";
      render();
    });
})();
