(function () {
  const datesEl = document.getElementById("dates");
  const jobsEl = document.getElementById("jobs");
  const heading = document.getElementById("heading");
  const searchEl = document.getElementById("search");
  const errorEl = document.getElementById("error");
  const state = { apps: [], query: "", date: "all" };

  function text(value) {
    const s = String(value == null ? "" : value).trim();
    return s || "—";
  }

  function dateKey(app) {
    const d = String(app.date || "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
    const m = String(app.submitted_at || "").match(/\d{4}-\d{2}-\d{2}/);
    return m ? m[0] : "unknown";
  }

  function siteLabel(site) {
    const raw = String(site || "").trim();
    if (!raw) return "Unknown";
    const known = { greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby", workday: "Workday" };
    return known[raw.toLowerCase()] || raw;
  }

  function todayET() {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const get = (type) => parts.find((p) => p.type === type).value;
    return get("year") + "-" + get("month") + "-" + get("day");
  }

  function formatDay(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "Unknown date";
    const [y, m, d] = iso.split("-").map(Number);
    return new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(y, m - 1, d)));
  }

  function formatUpdated(value) {
    const raw = String(value || "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      const [y, m, d] = raw.split("-").map(Number);
      return new Intl.DateTimeFormat("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(Date.UTC(y, m - 1, d)));
    }
    return raw || "Unknown";
  }

  function safeUrl(url) {
    try {
      const u = new URL(String(url || "").trim());
      if (u.protocol === "http:" || u.protocol === "https:") return u.href;
    } catch (e) { /* ignore bad urls */ }
    return "";
  }

  function minutes(app) {
    const m = String(app.submitted_at || "").match(/(\d{1,2}):(\d{2})/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
  }

  function matches(app) {
    const q = state.query.trim().toLowerCase();
    if (!q) return true;
    return [app.company, app.role, app.job_id].join("\n").toLowerCase().includes(q);
  }

  function selectedFromHash() {
    const raw = decodeURIComponent(location.hash.replace(/^#/, "")).trim();
    return !raw || raw === "all" ? "all" : raw;
  }

  function render() {
    const filtered = state.apps.filter(matches);
    const byDate = new Map();
    state.apps.forEach((app) => {
      const key = dateKey(app);
      if (!byDate.has(key)) byDate.set(key, []);
      byDate.get(key).push(app);
    });
    const keys = Array.from(byDate.keys()).sort((a, b) => {
      if (a === "unknown") return 1;
      if (b === "unknown") return -1;
      return b.localeCompare(a);
    });

    datesEl.replaceChildren();
    const allBtn = document.createElement("button");
    allBtn.type = "button";
    allBtn.dataset.date = "all";
    allBtn.setAttribute("aria-pressed", state.date === "all" ? "true" : "false");
    allBtn.innerHTML = "All dates <span class=\"count\">" + filtered.length + "</span>";
    datesEl.appendChild(allBtn);

    keys.forEach((key) => {
      const count = byDate.get(key).filter(matches).length;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.date = key;
      btn.setAttribute("aria-pressed", state.date === key ? "true" : "false");
      const label = document.createElement("span");
      label.textContent = formatDay(key);
      const num = document.createElement("span");
      num.className = "count";
      num.textContent = String(count);
      btn.append(label, num);
      datesEl.appendChild(btn);
    });

    const shownKeys = state.date === "all" ? keys : keys.filter((k) => k === state.date);
    heading.textContent = state.date === "all" ? "All dates" : formatDay(state.date);
    jobsEl.replaceChildren();

    let shown = 0;
    shownKeys.forEach((key) => {
      const dayApps = byDate.get(key).filter(matches).slice().sort((a, b) => minutes(b) - minutes(a));
      if (!dayApps.length) return;
      if (state.date === "all") {
        const h = document.createElement("p");
        h.className = "day";
        h.textContent = formatDay(key) + " · " + dayApps.length;
        jobsEl.appendChild(h);
      }
      dayApps.forEach((app) => {
        shown += 1;
        jobsEl.appendChild(jobCard(app));
      });
    });

    if (!shown) {
      const p = document.createElement("p");
      p.className = "empty";
      p.textContent = state.apps.length ? "No applications match." : "No applications yet.";
      jobsEl.appendChild(p);
    }
  }

  function jobCard(app) {
    const card = document.createElement("article");
    card.className = "job";

    const top = document.createElement("div");
    top.className = "job-top";
    const titles = document.createElement("div");
    const h = document.createElement("h3");
    h.textContent = text(app.company);
    const role = document.createElement("p");
    role.className = "role";
    role.textContent = text(app.role);
    titles.append(h, role);
    const site = document.createElement("span");
    site.className = "pill";
    site.textContent = siteLabel(app.site);
    top.append(titles, site);

    const meta = document.createElement("dl");
    meta.className = "meta";
    meta.append(
      row("Job ID", text(app.job_id), "job-id"),
      row("Submitted", text(app.submitted_at)),
      row("Status", text(app.status))
    );
    const reply = String(app.reply_status || "").trim();
    if (reply) meta.append(row("Reply", reply));

    card.append(top, meta);
    const href = safeUrl(app.url);
    if (href) {
      const a = document.createElement("a");
      a.className = "posting";
      a.href = href;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = "View posting";
      card.appendChild(a);
    } else {
      const p = document.createElement("p");
      p.className = "empty";
      p.textContent = "No posting link";
      card.appendChild(p);
    }
    return card;
  }

  function row(label, value, extra) {
    const wrap = document.createElement("div");
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    if (extra) dd.className = extra;
    dd.textContent = value;
    wrap.append(dt, dd);
    return wrap;
  }

  function summarize(updated) {
    document.getElementById("updated").textContent = formatUpdated(updated);
    document.getElementById("total").textContent = String(state.apps.length);
    const today = todayET();
    const todayCount = state.apps.filter((app) => dateKey(app) === today).length;
    document.getElementById("today").textContent = String(todayCount);
    const sites = new Map();
    state.apps.forEach((app) => {
      const name = siteLabel(app.site);
      sites.set(name, (sites.get(name) || 0) + 1);
    });
    const box = document.getElementById("sites");
    box.replaceChildren();
    Array.from(sites.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).forEach(([name, count]) => {
      const chip = document.createElement("span");
      chip.className = "chip";
      chip.textContent = name + " " + count;
      box.appendChild(chip);
    });
    if (!sites.size) box.textContent = "—";
  }

  datesEl.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-date]");
    if (!btn) return;
    const date = btn.dataset.date;
    if (date === "all") {
      if (location.hash) location.hash = "all";
      else {
        state.date = "all";
        render();
      }
      return;
    }
    location.hash = encodeURIComponent(date);
  });

  window.addEventListener("hashchange", () => {
    state.date = selectedFromHash();
    render();
  });

  searchEl.addEventListener("input", () => {
    state.query = searchEl.value;
    render();
  });

  state.date = selectedFromHash();

  fetch("data/applications.json", { cache: "no-store" })
    .then((res) => {
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    })
    .then((data) => {
      const list = data && Array.isArray(data.applications) ? data.applications : [];
      state.apps = list.filter((app) => app && typeof app === "object");
      summarize(data && data.updated);
      render();
    })
    .catch(() => {
      errorEl.hidden = false;
      errorEl.textContent = "Could not load data/applications.json.";
      summarize("");
      render();
    });
})();
