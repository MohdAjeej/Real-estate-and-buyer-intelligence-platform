"use strict";
const D = window.Harbour,
  demo = location.protocol === "file:" || location.pathname === "/demo";
const $ = (s) => document.querySelector(s),
  app = $("#app"),
  modal = $("#modal");
let db = D.empty(),
  user = null,
  ai = false,
  whatsapp = null,
  timer,
  memory = false,
  prefill = {},
  query = {},
  filters = {},
  dragged;
const key = "harbour-v1",
  uid = () =>
    Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const value = (s) => (s == null || s === "" ? "Not disclosed" : esc(s));
const money = (n) =>
  n == null
    ? "Not disclosed"
    : new Intl.NumberFormat("en-CA", {
        style: "currency",
        currency: "CAD",
        maximumFractionDigits: 0,
      }).format(n);
const date = (s) =>
  new Date(s).toLocaleString("en-CA", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const brand = `<a class="brand" href="#home"><img src="./public/mark.svg" width="37" height="34" alt="">Harbour</a>`;
const empty = (msg) => `<div class="empty">${esc(msg)}</div>`;
const checked = (b) => (b ? " checked" : "");
function toast(msg) {
  clearTimeout(timer);
  $("#toast").textContent = msg;
  timer = setTimeout(() => ($("#toast").textContent = ""), 4500);
}
function show(title, html) {
  modal.innerHTML = `<header><h2>${esc(title)}</h2>${btn("×", "close", "", "icon")}</header>${html}`;
  if (!modal.open) modal.showModal();
}
function go(page) {
  if (location.hash === "#" + page) render();
  else location.hash = page;
}
function btn(label, action, id = "", style = "secondary") {
  return `<button type="button" ${action === "close" ? 'aria-label="Close"' : ""} class="${style}" data-act="${action}" data-id="${esc(id)}">${esc(label)}</button>`;
}
function field(
  name,
  label,
  v = "",
  type = "text",
  attrs = 'maxlength="100"',
  cls = "",
) {
  return `<label class="${cls}">${label}<input name="${name}" type="${type}" value="${esc(v)}" ${attrs}></label>`;
}
const num = (k, l, v, req = false) =>
  field(k, l, v, "number", `min="0" ${req ? "required" : ""}`);
function select(name, label, list, v, blank = "Not disclosed") {
  return `<label>${label}<select name="${name}">${blank ? `<option value="">${blank}</option>` : ""}${list.map((x) => `<option${v === x ? " selected" : ""}>${esc(x)}</option>`).join("")}</select></label>`;
}
const check = (key, label, v, required = false) =>
  `<label class="check wide"><input type="checkbox" name="${key}"${checked(v)} ${required ? "required" : ""}>${label}</label>`;
const area = (k, l, max = 1800, req = false) =>
  `<label class="wide">${l}<textarea name="${k}" maxlength="${max}" ${req ? "required" : ""}></textarea></label>`;
function form(kind, html, label, id = "") {
  return `<form data-form="${kind}" data-id="${esc(id)}"><div class="grid">${html}</div><p role="alert"></p><button class="primary">${label}</button></form>`;
}
function specs(l = {}, req = false) {
  return (
    select("area", "Area", D.areas, l.area, req ? "" : "Any area") +
    select("type", "Home type", D.types, l.type, req ? "" : "Any type") +
    num("beds", req ? "Bedrooms" : "Min. bedrooms", l.beds, req) +
    num("baths", req ? "Bathrooms" : "Min. bathrooms", l.baths, req) +
    num("size", req ? "Size (sq ft)" : "Min. size (sq ft)", l.size) +
    num("parking", req ? "Parking spaces" : "Min. parking", l.parking) +
    field(
      "amenities",
      "Amenities (comma-separated)",
      l.amenities,
      "text",
      'maxlength="300"',
    )
  );
}
function details(l = {}, internal = false) {
  return (
    field("name", "Full name", l.name) +
    field(
      "email",
      "Email *",
      l.email,
      "email",
      'autocomplete="email" maxlength="254" required',
    ) +
    field("phone", "Phone", l.phone, "tel", 'maxlength="30"') +
    num("budget", "Max. budget (CAD)", l.budget) +
    specs(l) +
    select("timing", "Timeline", D.timing, l.timing) +
    select("finance", "Financing", D.finance, l.finance) +
    (internal && D.admin(user)
      ? field("assignee", "Agent email", l.assignee, "email", 'maxlength="254"')
      : "") +
    check(
      "intent",
      internal ? "Purchase intent confirmed" : "I am looking to buy a home",
      l.intent,
    )
  );
}
async function api(path, p) {
  const r = await fetch(
    "/api/" + path,
    p === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Harbour": "1" },
          body: JSON.stringify(p),
        },
  );
  const data = await r.json();
  if (r.status === 401) {
    db = D.empty();
    user = null;
    go("login");
  }
  if (!r.ok) throw Error(data.error || "Request failed");
  return data;
}
async function sync() {
  if (demo) return;
  const s = await api("session");
  user = s.user;
  ai = s.ai;
  whatsapp = s.whatsapp;
  db = user
    ? (await api("workspace")).db
    : { ...D.empty(), ...(await api("public")) };
}
async function change(action, data) {
  if (demo) {
    const copy = structuredClone(db);
    const id = D.command(
      copy,
      action,
      data,
      action === "inquiry" ? { role: "public", email: "Website" } : user,
      uid,
    );
    db = copy;
    try {
      localStorage.setItem(key, JSON.stringify(db));
    } catch {
      memory = true;
    }
    return id;
  }
  if (action === "inquiry") {
    await api("inquiries", data);
    if (user) await sync();
    return;
  }
  const r = await api("commands", { action, data, revision: db.revision });
  db = r.db;
  return r.id;
}
function saved(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || [];
  } catch {
    return [];
  }
}
let favourites = saved("favourites");
const navPublic = () =>
  `<nav class="public">${brand}<div><a href="#homes">Properties</a><a href="#guide">Buyer guide</a><a href="#calculator">Mortgage calculator</a><a class="secondary" href="#dashboard">${demo ? "Open demo" : "Agent workspace"} →</a></div></nav>`;
const footer = () =>
  `<footer><span>Harbour · Toronto, Ontario</span><div class="row"><a href="#homes">Properties</a><a href="#guide">Resources</a><a href="#request/Consultation">Consultation</a><a href="#privacy">Privacy & terms</a>${whatsapp ? `<a href="https://wa.me/${whatsapp}">WhatsApp</a>` : ""}</div></footer>`;
function home() {
  return `<section class="hero"><div class="heroText"><small>Toronto • Buyer services</small><h1>Find your place<br>in Toronto.</h1>
<p>Share your budget, neighbourhood and timeline. We’ll help you plan a shortlist and decide which homes to visit.</p>
<div class="row"><a href="#request" class="primary">Start my search <span>→</span></a><a class="link" href="#homes">Browse properties</a></div></div>
<img src="./public/toronto.svg" class="sky" alt="Toronto skyline and a sailboat on Lake Ontario at sunset"></section>
<section class="steps">${[
    [
      "01",
      "Set your budget",
      "Estimate monthly principal and interest before touring.",
      "calculator",
    ],
    [
      "02",
      "Choose an area",
      "Narrow your search to a neighbourhood and home type.",
      "homes",
    ],
    [
      "03",
      "Meet an agent",
      "Share a preferred time to talk through your next steps.",
      "request/Consultation",
    ],
  ]
    .map(
      ([n, t, p, page]) =>
        `<a href="#${page}"><small>${n}</small><h3>${t} →</h3><p>${p}</p></a>`,
    )
    .join("")}</section>
<div class="assistant">${btn("✦  Search assistant", "chat", "", "primary")}</div>`;
}
function market() {
  return db.signals.length
    ? db.signals
        .slice(0, 8)
        .map(
          (x) =>
            `<p>${esc(x.name)} · ${esc(x.value)}% <small>${esc(x.source)} · ${esc(x.date)}</small></p>`,
        )
        .join("")
    : empty("No market observations imported yet.");
}
function cards(items, mode = "public", lead = null) {
  return items.length
    ? `<div class="cards">${items
        .map((x) => {
          const m = lead ? D.match(lead, x) : null;
          const fav = favourites.includes(x.id);
          return `<article><small>${esc(x.area)} · ${x.active ? "Available" : "Off market"}</small><h3>${esc(x.address)}</h3><strong>${money(x.price)}</strong>
<p>${esc(x.type)} · ${x.beds} bd · ${x.baths} ba</p>
<details><summary>Property details</summary><p>Square feet · ${value(x.size)}<br>Parking · ${value(x.parking)}<br>Amenities · ${value(x.amenities)}</p><a class="link" rel="noopener noreferrer" target="_blank" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(x.address + ", " + x.area + ", Ontario")}">View map →</a></details>
<small>${esc(x.reference)} · ${date(x.updated)}</small>
${
  m
    ? `<p><b>${m.score === null ? "Criteria needed" : m.score + "% match"}</b><br>Fits · ${esc(m.yes.join(", ") || "—")}<br>Missing · ${esc(m.no.join(", ") || "—")}</p>${btn(lead.shortlist.includes(x.id) ? "Remove from shortlist" : "Shortlist", "shortlist", x.id)}`
    : mode === "admin"
      ? `${D.admin(user) && !x.feedId ? `<div class="row pad">${btn("Edit", "listing", x.id)}${btn(x.active ? "Archive" : "Activate", "availability", x.id, "link")}</div>` : ""}`
      : `<div class="row pad">${btn(fav ? "♥ Saved" : "♡ Save", "fav", x.id)}${btn("Request viewing", "view", x.id, "link")}</div>`
}</article>`;
        })
        .join("")}</div>`
    : empty(
        "No matching properties. New authorized listings will appear here.",
      );
}
function homeResults() {
  return cards(
    db.listings.filter(
      (x) =>
        x.active &&
        (!query.min || x.price >= +query.min) &&
        (!query.saved || favourites.includes(x.id)) &&
        !D.match(query, x).no.length,
    ),
  );
}
function publicPage(page, id) {
  if (page === "home") return home();
  let title, content;
  if (page === "homes") {
    title = "Search properties";
    content =
      form(
        "search",
        num("min", "Minimum price", query.min) +
          num("budget", "Maximum price", query.budget) +
          specs(query) +
          check("saved", "Compare saved homes only", query.saved),
        "Search",
      ) +
      `<div id="results">${homeResults()}</div><p><a class="link" href="#request">Request a custom shortlist →</a></p>`;
  } else if (page === "calculator") {
    title = "Monthly mortgage";
    content =
      form(
        "payment",
        num("price", "Home price (CAD)", 800000, true) +
          num("down", "Down payment (CAD)", 160000, true) +
          field(
            "rate",
            "Annual interest (%)",
            4.5,
            "number",
            'step="0.01" min="0" max="100" required',
          ) +
          num("years", "Amortization (years)", 25, true),
        "Calculate",
      ) +
      `<output id="result">${money(D.payment(800000, 160000, 4.5, 25))} / month</output><p>Illustrative fixed-rate principal and interest with semi-annual compounding. Excludes taxes, insurance, fees and closing costs. This is not a loan approval.</p><a class="link" href="#request">Start a search →</a>`;
  } else if (page === "request") {
    const appointment = ["Viewing", "Consultation"].includes(id);
    title = appointment ? "Request a " + id.toLowerCase() : "Your home search";
    content =
      `<p>Share as much as you like. Fields marked * are required. ${appointment ? "An agent must confirm your appointment." : ""}</p>${id === "Viewing" ? `<h3>${esc(prefill.address)}</h3>` : ""}` +
      form(
        "inquiry",
        details(prefill) +
          (appointment
            ? field(
                "when",
                "Preferred time *",
                "",
                "datetime-local",
                "required",
              )
            : "") +
          area("message", "What else matters?", 1400) +
          '<input type="text" name="website" hidden tabindex="-1" autocomplete="off"><a href="#privacy" class="link wide" target="_blank">How we use your information →</a>' +
          check(
            "consent",
            "I agree to be contacted about this request. *",
            false,
            true,
          ),
        demo ? "Save test request" : "Send request",
        appointment ? id : id === "Chat" ? "Chat" : "Website",
      );
  } else if (page === "login") {
    title = "Sign in";
    content =
      `<p>Your real estate workspace</p>` +
      form(
        "login",
        field(
          "email",
          "Email *",
          "",
          "email",
          'autocomplete="username" required',
          "wide",
        ) +
          field(
            "password",
            "Password *",
            "",
            "password",
            'autocomplete="current-password" required',
            "wide",
          ) +
          field(
            "code",
            "Authenticator code (if enabled)",
            "",
            "text",
            'inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code"',
            "wide",
          ),
        "Sign in",
      ) +
      "<details><summary>Forgot password?</summary><p>Ask the workspace owner to run the server reset command. There is no default account.</p></details>";
  } else if (page === "thanks") {
    title = demo ? "Test request saved" : "Request received";
    content = demo
      ? '<p>No message was sent. The request is in your local CRM.</p><a href="#dashboard" class="primary">Open demo →</a>'
      : "<p>Thank you. An agent can now review your request.</p>";
  } else if (page === "guide") {
    title = "Buyer guide";
    content = `<h2>Buying your first home</h2><p>Start with a monthly budget. Set aside funds for closing costs, maintenance, land transfer taxes and any condo fees. Ask a licensed mortgage professional what you can borrow.</p><a class="link" href="#calculator">Estimate payments →</a><h3>Explore a neighbourhood</h3><p>Visit at different times, try your commute and review building records with your agent. Use your own priorities to narrow down an area.</p>${select("area", "Toronto & GTA", D.areas, null, "Any area")}<div class="pad">${btn("Search this area", "neighbourhood")}</div><h2>Market observations</h2>${market()}${db.posts
      .filter((x) => x.published)
      .map(
        (x) =>
          `<article><h2>${esc(x.title)}</h2><p class="pre">${esc(x.body)}</p></article>`,
      )
      .join("")}`;
  } else {
    title = "Privacy & terms";
    content = `<p>${demo ? "This demo stores test records locally in your browser. Use Clear demo to remove them." : "The operating team stores the contact details and preferences you choose to share to review a request, match homes and respond. Contact the agent who shared this site to withdraw consent, correct a record or request deletion."}</p>
<p>Requests do not subscribe you to marketing. Saved homes remain in your browser. Property details must be confirmed with the listing provider before you rely on them.</p>
<p>${ai ? "An authorized agent may send area, type, bedroom count, stage, timeline, financing category and match count to a configured AI provider for suggestions. Direct identifiers, exact budget and notes stay out of this request." : "Suggestions use local rules."}</p>`;
  }
  return `<section class="paper ${page === "login" ? "login" : ""}"><a class="link" href="#home">← Home</a><h1>${title}</h1>${content}</section>`;
}

const person = (id) => D.get(db.leads, id);
const openLeads = () => db.leads.filter((l) => !D.closed(l));
const todo = () =>
  db.tasks.filter((t) => !t.done).sort((a, b) => a.due.localeCompare(b.due));
const rank = (l) => D.priority(l, db.weights);
const badge = (l) =>
  `<span class="badge ${rank(l).tier.split(" ")[0]}">${rank(l).tier} · ${rank(l).score}</span>`;
const who = (l) =>
  `<a class="who" href="#buyer/${l.id}"><span class="avatar">${esc((l.name || l.email)[0].toUpperCase())}</span><span>${esc(l.name || l.email)}<small>${value(l.area)}</small></span></a>`;
const stat = (label, n) =>
  `<article class="metric"><small>${esc(label)}</small><b>${esc(n)}</b></article>`;
function table(rows) {
  if (!rows.length)
    return empty("No buyers here yet. Add a buyer or share the search form.");
  return `<div class="scroll"><table><thead><tr><th>Buyer</th><th>Budget</th><th>Stage</th><th>Priority</th><th>Outreach</th></tr></thead><tbody>${rows.map((l) => `<tr><td>${who(l)}</td><td>${money(l.budget)}</td><td>${l.stage}</td><td>${badge(l)}</td><td>${D.allowed(l) ? "Ready" : "Paused"}</td></tr>`).join("")}</tbody></table></div>`;
}
function tasks(rows, detail = false) {
  return rows.length
    ? rows
        .map((t) => {
          const l = person(t.leadId);
          return `<div class="task"><button type="button" class="tick" data-act="toggle" data-id="${t.id}" aria-label="${t.done ? "Reopen" : "Complete"} task">${t.done ? "✓" : ""}</button><div><b>${esc(t.title)}</b><small class="${!t.done && Date.parse(t.due) < Date.now() ? "overdue" : ""}">${t.kind} · ${date(t.due)}</small>
${detail ? "" : `<a class="link" href="#buyer/${l.id}">${esc(l.name || l.email)}</a>`}${D.allowed(l) ? "" : "<small>Outreach paused</small>"}</div></div>`;
        })
        .join("")
    : empty("No tasks here.");
}
function overview() {
  const rows = openLeads(),
    pending = todo();
  return `<div class="metrics">${stat("Active buyers", rows.length)}${stat("Ready for outreach", rows.filter(D.allowed).length)}${stat("Open tasks", pending.length)}${stat("Active homes", db.listings.filter((x) => x.active).length)}</div>
<div class="split"><section><header><h2>Priority buyers</h2><a class="link" href="#buyers">View all →</a></header>
${table(rows.sort((a, b) => rank(b).score - rank(a).score).slice(0, 6))}
<div class="callout"><h3>Bring in new enquiries</h3><p>${demo ? "Submit a test request and see it appear here." : "Share your intake form and track campaign results in Reports."}</p>
<div class="row"><a class="secondary" href="#request">Open form →</a>${demo ? "" : btn("Campaign link", "share")}</div></div></section>
<section><header><h2>Next up</h2><a href="#tasks" class="link">All tasks</a></header>${tasks(pending.slice(0, 5))}</section></div>`;
}
function filtered() {
  const { q = "", stage, tier, order, ready } = filters;
  return db.leads
    .filter(
      (l) =>
        [
          l.name,
          l.email,
          l.phone,
          l.area,
          l.type,
          l.assignee,
          l.source,
          l.campaign,
        ]
          .join(" ")
          .toLowerCase()
          .includes(q.trim().toLowerCase()) &&
        (!stage || stage === l.stage) &&
        (!tier || tier === rank(l).tier) &&
        (!ready || D.allowed(l)),
    )
    .sort((a, b) =>
      order === "Newest"
        ? b.created.localeCompare(a.created)
        : order === "Budget"
          ? b.budget - a.budget
          : rank(b).score - rank(a).score,
    );
}
function buyers() {
  return `<section><div class="toolbar" id="filters">${field("q", "Search buyers", filters.q, "search", 'placeholder="Name, email, area, source…"')}${select("stage", "Stage", D.stages, filters.stage, "All stages")}${select("tier", "Priority", ["Hot", "Warm", "Needs qualification", "Low priority"], filters.tier, "All scores")}${select("order", "Sort by", ["Highest score", "Newest", "Budget"], filters.order, "")}${check("ready", "Outreach ready only", filters.ready)}</div>
<div id="records">${table(filtered())}</div>
${D.admin(user) ? `<div class="row pad">${btn("Import CSV", "import")}${btn("Export results", "export")}${demo ? "" : '<a class="secondary" href="/api/export.xlsx" download>Excel workbook</a>'}</div>` : ""}</section>`;
}
function pipeline() {
  return `<div class="board">${D.stages
    .map((stage) => {
      const list = db.leads.filter((l) => l.stage === stage);
      return `<div data-stage="${stage}"><header><h3>${stage}</h3><span>${list.length}</span></header>${list.map((l) => `<article draggable="true" data-drag="${l.id}">${who(l)}<p>${money(l.budget)} · ${value(l.type)}</p>${badge(l)}<div>${btn("Move →", "move", l.id, "link")}</div></article>`).join("")}</div>`;
    })
    .join("")}</div>`;
}
function buyer(l) {
  const info = [
    ["Email", l.email],
    ["Phone", l.phone],
    ["Area", l.area],
    ["Max budget", money(l.budget)],
    ["Type", l.type],
    ["Bedrooms", l.beds],
    ["Bathrooms", l.baths],
    ["Size (sq ft)", l.size],
    ["Parking", l.parking],
    ["Amenities", l.amenities],
    ["Timeline", l.timing],
    ["Financing", l.finance],
    ["Assigned to", l.assignee || "Unassigned"],
    ["Source", [l.source, l.campaign].filter(Boolean).join(" · ")],
    ["Purchase intent", l.intent ? "Confirmed" : "Unconfirmed"],
    ["Permission", l.consent ? "Yes" : "No"],
    ["Contact", l.verified ? "Verified" : "Unverified"],
    ["Marketing", l.marketing ? "Opted in" : "Off"],
  ];
  const items = D.matches(l, db.listings)
    .map((x) => x.item)
    .sort(
      (a, b) =>
        Number(l.shortlist.includes(b.id)) - Number(l.shortlist.includes(a.id)),
    );
  return `<div class="row pad"><a href="#buyers" class="link">← Buyers</a>${btn(l.stage + " · Move", "move", l.id)}${btn("Edit profile", "edit", l.id)}${btn("Permissions", "consent", l.id)}${D.admin(user) ? btn("Review", "review", l.id) + btn("Delete", "delete", l.id, "danger") : ""}</div>
<div class="split"><div class="stack"><section><header><h2>Buyer brief</h2>${badge(l)}</header>
<dl>${info.map(([k, v]) => `<div><dt>${k}</dt><dd>${value(v)}</dd></div>`).join("")}</dl>
<div class="callout"><h3>Suggested next step</h3><p>${esc(D.advice(l, db.listings))}</p>
${ai && D.allowed(l) ? btn("Generate AI draft", "analyse", l.id) : ""}<div id="draft" class="pre" aria-live="polite"></div>
<details><summary>How the score works</summary>${rank(l)
    .factors.map(([k, v]) => `<p>${k} +${v}</p>`)
    .join("")}</details></div></section>
<section><header><h2>Matches & alternatives</h2><a href="#listings" class="link">Inventory</a></header>${cards(items, "detail", l)}</section></div>
<div class="stack"><section><header><h2>Open tasks</h2>${D.closed(l) ? "" : btn("+ Task", "task", l.id)}</header>${tasks(
    todo().filter((t) => t.leadId === l.id),
    true,
  )}</section>
<section><h2>Activity</h2>${form("note", area("text", "Note", 2500, true), "Save note", l.id)}
${db.events
  .filter((e) => e.leadId === l.id)
  .map(
    (e) =>
      `<article class="event"><small>${esc(e.kind)} · ${date(e.at)} · ${esc(e.actor)}</small><div class="pre">${esc(e.text)}</div></article>`,
  )
  .join("")}</section></div></div>`;
}
function reports() {
  const rows = db.leads;
  function bars(label, property) {
    const names = [...new Set(rows.map((l) => l[property] || "Unspecified"))];
    return `<section><h2>${label}</h2>${
      names
        .map((name) => {
          const count = rows.filter(
            (l) => (l[property] || "Unspecified") === name,
          ).length;
          return `<p class="bar"><span>${esc(name)}</span><meter min="0" max="${rows.length}" value="${count}"></meter><b>${count}</b></p>`;
        })
        .join("") || empty("No data yet.")
    }</section>`;
  }
  const reviewed = rows.filter((l) => l.review?.predicted),
    precision = reviewed.length
      ? Math.round(
          (100 *
            reviewed.filter((l) => l.review.verdict === "Qualified").length) /
            reviewed.length,
        ) + "%"
      : "—";
  return `<div class="metrics">${stat("Enquiries", db.totals?.count ?? rows.length)}${stat("Won", db.totals?.won ?? rows.filter((l) => l.stage === "Closed Won").length)}${stat("Active properties", db.listings.filter((l) => l.active).length)}${stat("Market observations", db.signals.length)}</div>
<div class="grid"><section><h2>Market observations</h2>${market()}</section>
<section><h2>Source history</h2>${user.role === "owner" && !demo ? `<div class="row pad">${btn("Bank of Canada", "refreshSource", "market")}${btn("Property feed", "refreshSource", "inventory")}</div>` : ""}
${
  db.jobs
    .slice(0, 8)
    .map(
      (j) =>
        `<p>${j.kind} · ${j.status} · ${j.count}<small>${date(j.at)}</small></p>`,
    )
    .join("") || empty("No refreshes yet.")
}</section>
${D.staff(user) ? bars("Lead sources", "source") + bars("Campaigns", "campaign") + bars("Pipeline", "stage") + bars("Area demand", "area") + `<section><h2>Qualification review</h2><p>Precision among reviewed hot predictions · ${precision}</p><p>Sample size · ${reviewed.length}. Target · 80%.</p><small>Internal review only. Independent validation requires a representative labelled sample.</small></section>` : ""}</div>`;
}
function content() {
  return `<div class="grid"><section><h2>Write a resource</h2>${ai ? form("draft", select("area", "Area", D.areas, null, "Toronto"), "Draft with AI") : ""}
${form("post", field("title", "Title", "", "text", 'maxlength="140" required', "wide") + area("body", "Article", 6000, true), "Save for review")}</section>
<section><h2>Resource library</h2>${db.posts.map((x) => `<article class="event"><h3>${esc(x.title)}</h3><p class="pre">${esc(x.body)}</p>${btn(x.published ? "Unpublish" : "Publish to guide", "publish", x.id)}</article>`).join("") || empty("No articles yet.")}</section></div>`;
}
function settings() {
  return `<section><h2>Workspace</h2><p>${esc(user.email)} · ${user.role}</p><p>${demo ? "Offline demo. Use test details only." : "Provision individual accounts and reset credentials on the server."}</p>
<h3>Buyer intelligence</h3><p>${ai ? "AI drafts enabled. Review every result before use." : "Local rules active. No external AI requests."}</p>
<div class="row"><a href="#home" class="link">Public site</a>${btn(demo ? "Clear demo" : "Sign out", demo ? "reset" : "logout")}</div>
${
  D.admin(user)
    ? `<details><summary>Scoring and follow-ups</summary>${form(
        "configure",
        Object.entries(db.weights)
          .map(([k, v]) => num(k, k, v, true))
          .join("") +
          check(
            "auto",
            "Create weekly reviews for inactive files (server only)",
            db.auto,
          ),
        "Save settings",
      )}</details>
<details><summary>Audit log</summary>${
        db.audit
          .slice(0, 100)
          .map(
            (x) =>
              `<p>${esc(x.action)} · ${esc(x.actor)}<small>${date(x.at)}</small></p>`,
          )
          .join("") || empty("No logged activity.")
      }</details>`
    : ""
}</section>`;
}
function workspace(page, id) {
  const nav = {
    ...(D.staff(user)
      ? {
          dashboard: "Overview",
          buyers: "Buyers",
          pipeline: "Pipeline",
          tasks: "Tasks",
        }
      : {}),
    listings: "Properties",
    reports: "Reports",
    ...(D.editor(user) ? { content: "Content" } : {}),
    settings: "Settings",
  };
  const l = page === "buyer" && db.leads.find((x) => x.id === id);
  if (!Object.hasOwn(nav, page) && !l) page = "reports";
  const pages = {
    dashboard: overview,
    buyers,
    pipeline,
    tasks: () =>
      `<div class="grid"><section><h2>Open</h2>${tasks(todo())}</section><section><h2>Completed</h2>${tasks(db.tasks.filter((t) => t.done).slice(0, 50))}</section></div>`,
    listings: () => cards(db.listings, "admin"),
    reports,
    content,
    settings,
    buyer: () => buyer(l),
  };
  const icons = {
    dashboard: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
    buyers:
      "M3 21v-2a6 6 0 0 1 12 0v2M9 3a4 4 0 1 0 .01 8A4 4 0 1 0 9 3M16 4q7 3 0 7m1 3q5 1 4 7",
    pipeline: "M4 4v16M12 4v10M20 4v6",
    tasks: "M4 4h16v16H4zM8 12l3 3 5-6",
    listings: "M3 10l9-7 9 7v11h-7v-7h-4v7H3z",
    reports: "M3 20h18M5 16v-5m7 5V4m7 12V8",
    settings: "M4 7h6m4 0h6M4 17h10m4 0h2M10 5h4v4h-4zm4 10h4v4h-4z",
    content: "M3 21l2-6L17 3l4 4L9 19zM14 6l4 4",
  };
  return `<div class="shell"><aside>${brand}<nav>${Object.entries(nav)
    .map(
      ([k, v]) =>
        `<a href="#${k}" class="${k === (l ? "buyers" : page) ? "selected" : ""}"><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="${icons[k]}"/></svg>${v}</a>`,
    )
    .join("")}</nav>
<div class="bottom"><small>${esc(user.email)}</small>${demo ? '<a href="#home">View website →</a>' : btn("Sign out", "logout", "", "link")}</div></aside>
<div class="content"><header class="top"><div><small>Toronto / Workspace</small><h1>${esc(l ? l.name || l.email : nav[page])}</h1></div>
<div class="row">${demo ? "" : btn("Refresh", "refresh")}${page === "listings" && D.admin(user) ? btn("+ Property", "listing", "", "primary") : D.staff(user) ? btn("+ Buyer", "create", "", "primary") : ""}</div></header>${pages[page]()}</div></div>`;
}
function render() {
  if (modal.open) modal.close();
  const [page, id] = (
    location.hash.slice(1) ||
    (location.pathname === "/admin" ? "dashboard" : "home")
  ).split("/");
  const website = [
    "home",
    "homes",
    "calculator",
    "guide",
    "privacy",
    "request",
    "thanks",
    "login",
  ].includes(page);
  app.innerHTML =
    (demo
      ? `<div class="banner">Local demo · ${memory ? "In memory only" : "This browser only"} · Use test data ${btn("Clear demo", "reset", "", "link")}</div>`
      : "") +
    (website || !user
      ? navPublic() + publicPage(website ? page : "login", id) + footer()
      : workspace(page, id));
  document.title =
    (app.querySelector("h1")?.textContent || "Toronto") + " · Harbour";
}

function popup(action, id) {
  const l = id && action !== "listing" ? person(id) : {};
  switch (action) {
    case "create":
    case "edit":
      return show(
        id ? "Edit buyer" : "New buyer",
        form(
          action,
          details(l, true) +
            (id
              ? '<p class="wide">Changing phone or email clears previous permissions.</p>'
              : select("source", "Source", D.sources, "Referral", "") +
                field("campaign", "Campaign") +
                check("consent", "Buyer permitted a reply")),
          "Save buyer",
          id,
        ),
      );
    case "consent":
      return show(
        "Contact permissions",
        form(
          action,
          check("consent", "Buyer permits a reply", l.consent) +
            check("verified", "I verified the contact details", l.verified) +
            check(
              "marketing",
              "Separate marketing opt-in documented",
              l.marketing,
            ) +
            field(
              "reason",
              "Evidence or reason for change",
              "",
              "text",
              'maxlength="300" required',
              "wide",
            ),
          "Record change",
          id,
        ),
      );
    case "review":
      return show(
        "Manual validation",
        form(
          action,
          select(
            "verdict",
            "Your assessment",
            ["Qualified", "Not qualified"],
            l.review?.verdict,
            "",
          ) +
            '<p class="wide">Judge actual purchase readiness independently of the score.</p>',
          "Record review",
          id,
        ),
      );
    case "move":
      return show(
        "Move buyer",
        form(
          "stage",
          select("stage", "Pipeline stage", D.stages, l.stage, "") +
            '<p class="wide">Closing a file completes its remaining tasks.</p>',
          "Update stage",
          id,
        ),
      );
    case "task":
      return show(
        "Schedule a task",
        form(
          action,
          field(
            "title",
            "Description",
            "",
            "text",
            'required maxlength="180"',
            "wide",
          ) +
            select(
              "kind",
              "Type",
              D.allowed(l)
                ? ["Follow-up", "Showing", "Call", "Review"]
                : ["Review"],
              null,
              "",
            ) +
            field("due", "Due (local time)", "", "datetime-local", "required"),
          "Add task",
          id,
        ),
      );
    case "delete":
      return show(
        "Delete buyer?",
        form(
          action,
          `<p class="wide">Permanently remove ${esc(l.name || l.email)}, their tasks and activity history. Withdrawn permission stays on the suppression list.</p>`,
          "Delete permanently",
          id,
        ),
      );
    case "listing": {
      const x = id ? D.get(db.listings, id) : {};
      return show(
        id ? "Edit property" : "Add property",
        form(
          action,
          field(
            "address",
            "Address",
            x.address,
            "text",
            'required maxlength="180"',
            "wide",
          ) +
            num("price", "Price (CAD)", x.price, true) +
            specs(x, true) +
            field(
              "reference",
              "Public source / listing ID",
              x.reference,
              "text",
              'required maxlength="150"',
            ) +
            check(
              "authorized",
              "I have permission to publish this listing.",
              false,
              true,
            ),
          "Save property",
          id,
        ),
      );
    }
    case "import":
      return show(
        "Import buyers",
        form(
          action,
          `<p class="wide">Use exact options from the buyer form. Import up to 250 rows at once. Permissions start off. A duplicate or invalid row cancels the whole import.</p>${btn("CSV template", "template")}<label class="wide">CSV file<input type="file" name="upload" accept=".csv" required></label>`,
          "Import",
        ),
      );
    case "share":
      return show(
        "Campaign link",
        form(
          action,
          field(
            "campaign",
            "Campaign name",
            "",
            "text",
            'required maxlength="100"',
            "wide",
          ),
          "Generate link",
        ) + '<div id="generated"></div>',
      );
    case "reset":
      return show(
        "Clear local demo?",
        form(
          action,
          '<p class="wide">Remove all demo records and favourites from this browser?</p>',
          "Clear records",
        ),
      );
    case "chat":
      return show(
        "Search assistant",
        form(
          action,
          area(
            "text",
            "Describe your home search without contact details",
            1000,
            true,
          ) +
            '<small class="wide">Try “2 bedroom condo in North York under $800k”. Uses local keyword matching.</small>',
          "Find criteria",
        ) + '<div id="answer"></div>',
      );
  }
}
function download(name, content) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([content], { type: "text/csv;charset=utf-8" }),
  );
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
}
document.addEventListener("click", async (event) => {
  const el = event.target.closest("button[data-act]");
  if (!el) return;
  const { act, id } = el.dataset;
  el.disabled = true;
  try {
    switch (act) {
      case "close":
        modal.close();
        break;
      case "refresh":
        await sync();
        render();
        toast("Workspace refreshed");
        break;
      case "logout":
        await api("logout", {});
        db = D.empty();
        user = null;
        filters = {};
        await sync();
        go("home");
        break;
      case "export":
        download(
          "harbour-buyers.csv",
          CSV.encode(filtered(), [
            ...CSV.keys,
            "stage",
            "source",
            "campaign",
            "consent",
            "verified",
            "marketing",
            "created",
          ]),
        );
        break;
      case "template":
        download("harbour-template.csv", CSV.encode([]));
        break;
      case "toggle":
      case "availability":
      case "publish":
        await change(act, { id });
        render();
        break;
      case "shortlist":
        await change(act, { id: location.hash.split("/")[1], property: id });
        render();
        break;
      case "analyse": {
        const box = $("#draft");
        box.textContent = "Preparing a draft…";
        try {
          const r = await api("analyse", { id });
          box.textContent = r.source + "\n" + r.text;
        } catch (e) {
          box.textContent = e.message;
        }
        break;
      }
      case "refreshSource":
        try {
          await api("refresh", { kind: id });
        } finally {
          await sync();
          render();
        }
        break;
      case "neighbourhood":
        query = { area: $('select[name="area"]').value };
        go("homes");
        break;
      case "fav":
        favourites = favourites.includes(id)
          ? favourites.filter((x) => x !== id)
          : [...favourites, id];
        try {
          localStorage.setItem("favourites", JSON.stringify(favourites));
        } catch {
          toast("Saved in memory only");
        }
        $("#results").innerHTML = homeResults();
        break;
      case "view": {
        const item = D.get(db.listings, id);
        prefill = { ...item, budget: item.price };
        go("request/Viewing");
        break;
      }
      case "use":
        go("request/Chat");
        break;
      default:
        popup(act, id);
    }
  } catch (e) {
    toast(e.message);
  } finally {
    el.disabled = false;
  }
});
document.addEventListener("input", (e) => {
  if (e.target.closest("#filters")) {
    filters[e.target.name] =
      e.target.type === "checkbox" ? e.target.checked : e.target.value;
    $("#records").innerHTML = table(filtered());
  }
});
document.addEventListener("dragstart", (e) => {
  dragged = e.target.closest("[data-drag]")?.dataset.drag;
  if (dragged) e.dataTransfer.setData("text/plain", dragged);
});
document.addEventListener("dragover", (e) => {
  if (dragged && e.target.closest("[data-stage]")) e.preventDefault();
});
document.addEventListener("dragend", () => {
  dragged = null;
});
document.addEventListener("drop", async (e) => {
  const stage = e.target.closest("[data-stage]")?.dataset.stage;
  if (!stage || !dragged) return;
  e.preventDefault();
  try {
    await change("stage", { id: dragged, stage });
    render();
  } catch (err) {
    toast(err.message);
  }
});
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  const el = e.target,
    { form: action, id } = el.dataset;
  const data = Object.fromEntries(new FormData(el));
  const alert = el.querySelector("[role=alert]"),
    button = el.querySelector(".primary");
  alert.textContent = "";
  if (button.disabled) return;
  button.disabled = true;
  try {
    for (const box of el.querySelectorAll("[type=checkbox]"))
      data[box.name] = box.checked;
    if (action === "payment") {
      $("#result").textContent =
        money(D.payment(+data.price, +data.down, +data.rate, +data.years)) +
        " / month";
      return;
    }
    if (action === "search") {
      query = data;
      $("#results").innerHTML = homeResults();
      return;
    }
    if (action === "chat") {
      const fields = demo
        ? D.extract(data.text)
        : (await api("chat", data)).fields;
      prefill = fields;
      const summary = Object.entries(fields)
        .filter(([, v]) => v != null)
        .map(([k, v]) => `${k} · ${esc(v)}`)
        .join("<br>");
      const count = D.matches(fields, db.listings).filter(
        (x) => x.score === 100,
      ).length;
      $("#answer").innerHTML = summary
        ? `<p>${summary}</p><p>${count} active homes match these criteria. Check your details before submitting.</p>${btn("Use in my search", "use")}`
        : empty(
            "Try a home type, an area or a price written with a dollar sign.",
          );
      return;
    }
    if (action === "reset" && demo) {
      db = D.empty();
      favourites = [];
      prefill = {};
      query = {};
      filters = {};
      try {
        localStorage.removeItem(key);
        localStorage.removeItem("favourites");
      } catch {}
      render();
      return;
    }
    if (action === "share") {
      const url = new URL("/", location.origin);
      url.searchParams.set("utm_campaign", data.campaign);
      url.hash = "request";
      $("#generated").innerHTML = field(
        "generated",
        "Copy link",
        url.href,
        "url",
        "readonly",
      );
      $("#generated input").select();
      return;
    }
    if (action === "draft") {
      const r = await api("draft", data);
      $("textarea[name=body]").value = r.text;
      toast(r.source);
      return;
    }
    if (action === "login") {
      if (!demo) {
        await api("login", data);
        await sync();
      }
      go("dashboard");
      return;
    }
    if (action === "inquiry") {
      data.source = id;
      data.campaign = (
        new URLSearchParams(location.search).get("utm_campaign") || ""
      ).slice(0, 100);
      if (data.when)
        data.message = `Requested ${id} · ${new Date(data.when).toISOString()} · ${id === "Viewing" ? prefill.address || "" : ""}\n${data.message}`;
      await change(action, data);
      prefill = {};
      go("thanks");
      return;
    }
    if (id) data.id = id;
    if (action === "task") data.due = new Date(data.due).toISOString();
    if (action === "import") {
      if (data.upload.size > 400000) throw Error("Choose a file under 400 KB");
      data.rows = CSV.parse(await data.upload.text());
      delete data.upload;
    }
    const next = await change(action, data);
    modal.close();
    if (action === "create") go("buyer/" + next);
    else if (action === "delete") go("buyers");
    else render();
    toast("Saved");
  } catch (err) {
    alert.textContent = err.message;
  } finally {
    button.disabled = false;
  }
});
async function boot() {
  if (demo) {
    user = { email: "Local demo", role: "owner" };
    try {
      db = JSON.parse(localStorage.getItem(key)) || D.empty();
    } catch {
      memory = true;
    }
  } else await sync();
  window.addEventListener("hashchange", () => {
    render();
    window.scrollTo(0, 0);
  });
  render();
}
boot().catch(() => {
  app.innerHTML =
    '<section class="paper"><h2>Could not reach Harbour</h2><p>Start the server with npm start and reload. For the local demo open index.html directly from the extracted ZIP.</p></section>';
});
