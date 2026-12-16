"use strict";
(function (root, build) {
  if (typeof module === "object") module.exports = build();
  else root.Harbour = build();
})(globalThis, function () {
  const areas = [
    "Downtown",
    "West End",
    "East End",
    "Midtown",
    "North York",
    "Etobicoke",
    "Scarborough",
    "York",
    "East York",
    "Mississauga",
    "Brampton",
    "Vaughan",
    "Markham",
    "Richmond Hill",
    "Oakville",
    "Pickering",
    "Ajax",
    "Whitby",
    "Oshawa",
    "Burlington",
    "Milton",
    "Other GTA",
  ];
  const types = [
    "Condo",
    "Townhouse",
    "Semi-detached",
    "Detached",
    "Duplex",
    "Other",
  ];
  const stages = [
    "New Inquiry",
    "Contact Verification",
    "Qualification",
    "Qualified Buyer",
    "Contacted",
    "Property Recommended",
    "Viewing Scheduled",
    "Negotiation",
    "Offer Submitted",
    "Closed Won",
    "Closed Lost",
    "Not Interested",
  ];
  const timing = [
    "Within 30 days",
    "1–3 months",
    "3–6 months",
    "6+ months",
    "Exploring",
  ];
  const finance = ["Pre-approved", "Cash", "Need advice", "Not started"];
  const sources = [
    "Website",
    "Consultation",
    "Viewing",
    "Referral",
    "Open house",
    "Phone",
    "Import",
    "Chat",
    "Other",
  ];
  const weights = {
    "Purchase intent": 25,
    "GTA preference": 15,
    "Budget disclosed": 15,
    "Verified contact": 15,
    Timeline: 15,
    "Home type": 5,
    "Financing ready": 5,
    "Recent enquiry": 5,
  };
  const admin = (u) => ["owner", "admin"].includes(u?.role);
  const staff = (u) => admin(u) || u?.role === "agent";
  const editor = (u) => admin(u) || u?.role === "marketing";
  const closed = (l) => stages.indexOf(l.stage) >= 9;
  const allowed = (l) => l.consent && l.verified && l.intent && !closed(l);
  const empty = () => ({
    revision: 0,
    leads: [],
    tasks: [],
    events: [],
    listings: [],
    signals: [],
    posts: [],
    jobs: [],
    audit: [],
    weights: { ...weights },
    suppressed: [],
    auto: true,
  });
  function check(ok, msg) {
    if (!ok) throw Error(msg);
  }
  function clean(x, max = 100, required = false) {
    check(x == null || typeof x === "string", "Expected text");
    const v = (x || "").trim();
    check(!required || v, "Complete all required fields");
    check(
      v.length <= max && !/[\0-\x08\x0b\x0c\x0e-\x1f]/.test(v),
      "Invalid or oversized text",
    );
    return v || null;
  }
  function num(x, max = 100000000, min = 0, req = false) {
    if (!req && (x == null || x === "")) return null;
    check(
      ((typeof x === "string" && x.trim()) || typeof x === "number") &&
        Number.isInteger(+x) &&
        +x >= min &&
        +x <= max,
      `Enter a whole number between ${min} and ${max}`,
    );
    return +x;
  }
  function pick(x, list, required = false) {
    if (!required && !x) return null;
    check(list.includes(x), "Choose a valid option");
    return x;
  }
  function email(x) {
    const v = clean(x, 254, true).toLowerCase();
    check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Check the email address");
    return v;
  }
  function home(p, required = false) {
    return {
      area: pick(p.area, areas, required),
      type: pick(p.type, types, required),
      beds: num(p.beds, 30, 0, required),
      baths: num(p.baths, 30, 0, required),
      size: num(p.size, 100000, 1),
      parking: num(p.parking, 30),
      amenities: clean(p.amenities, 300),
    };
  }
  function profile(p) {
    const phone = clean(p.phone, 30);
    check(
      !phone ||
        (/^[+()\d .-]+$/.test(phone) && phone.replace(/\D/g, "").length >= 7),
      "Check phone number",
    );
    return {
      ...home(p),
      name: clean(p.name, 100),
      email: email(p.email),
      phone,
      budget: num(p.budget, 100000000, 1),
      timing: pick(p.timing, timing),
      finance: pick(p.finance, finance),
      intent: p.intent === true,
    };
  }
  function priority(l, w = weights, now = Date.now()) {
    const flags = [
      l.intent,
      l.area,
      l.budget,
      l.verified,
      l.timing && l.timing !== "Exploring",
      l.type,
      ["Pre-approved", "Cash"].includes(l.finance),
      now - Date.parse(l.created) < 7 * 86400000,
    ];
    const factors = Object.keys(weights).map((k, i) => [
      k,
      flags[i] ? w[k] : 0,
    ]);
    const score = factors.reduce((s, [, v]) => s + v, 0);
    return {
      score,
      factors,
      tier:
        score >= 80
          ? "Hot"
          : score >= 60
            ? "Warm"
            : score >= 40
              ? "Needs qualification"
              : "Low priority",
    };
  }
  const words = (x) =>
    (x || "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
  function match(l, x) {
    const yes = [],
      no = [];
    function test(label, has, ok) {
      if (has != null && has !== "") (ok ? yes : no).push(label);
    }
    test("Price", l.budget, x.price <= l.budget);
    test("Area", l.area, x.area === l.area);
    test("Type", l.type, x.type === l.type);
    for (const k of ["beds", "baths", "size", "parking"])
      test(k, l[k], x[k] != null && x[k] >= l[k]);
    for (const a of words(l.amenities))
      test(a, a, words(x.amenities).includes(a));
    return {
      item: x,
      yes,
      no,
      score:
        yes.length + no.length
          ? Math.round((100 * yes.length) / (yes.length + no.length))
          : null,
    };
  }
  const matches = (l, items) =>
    items
      .filter((x) => x.active)
      .map((x) => match(l, x))
      .sort((a, b) => b.score - a.score || a.item.price - b.item.price);
  function advice(l, items) {
    if (closed(l))
      return "File closed. Review the activity history before reopening.";
    if (!allowed(l))
      return "Outreach paused. Confirm purchase intent, permission and ownership of the contact details before following up.";
    const missing = ["area", "type", "budget", "timing"].filter((k) => !l[k]);
    if (missing.length)
      return (
        "Ask about " + missing.join(", ") + " before preparing a shortlist."
      );
    const count = matches(l, items).filter((m) => m.score === 100).length;
    return count
      ? `${count} active ${count === 1 ? "property matches" : "properties match"} all stated criteria. Check availability before proposing a tour.`
      : "No full match yet. Review the alternatives and ask which preferences are flexible.";
  }
  function payment(price, down, rate, years) {
    check(
      [price, down, rate, years].every(Number.isFinite) &&
        price > 0 &&
        down >= 0 &&
        down <= price &&
        rate >= 0 &&
        rate <= 100 &&
        years > 0 &&
        years <= 50,
      "Check the purchase price, down payment, rate and term",
    );
    const r = (1 + rate / 200) ** (1 / 6) - 1;
    return r
      ? ((price - down) * r) / (1 - (1 + r) ** (-12 * years))
      : (price - down) / (12 * years);
  }
  function extract(text) {
    const s = clean(text, 2000, true).toLowerCase();
    const find = (list) =>
      [...list]
        .sort((a, b) => b.length - a.length)
        .find((x) => new RegExp("\\b" + x.toLowerCase() + "s?\\b").test(s)) ||
      null;
    const m = s
      .replaceAll(",", "")
      .match(
        /(?:\$|budget (?:of )?|under |up to )\s*(\d+(?:\.\d+)?)\s*(million|[mk])?\b|\b(\d+(?:\.\d+)?)\s*(million|[mk])\b/,
      );
    const units = m?.[2] || m?.[4];
    const count = (re) => s.match(re)?.[1];
    return {
      area: find(areas),
      type: find(types),
      budget: m
        ? Math.round(
            Number(m[1] || m[3]) * (units === "k" ? 1000 : units ? 1000000 : 1),
          )
        : null,
      beds: Number(count(/(\d+)[ -]*(?:bed|br)/)) || null,
      baths: Number(count(/(\d+)[ -]*bath/)) || null,
    };
  }
  function get(rows, id) {
    const x = rows.find((x) => x.id === id);
    check(x, "Record not found");
    return x;
  }
  function listing(p) {
    return {
      ...home(p, true),
      price: num(p.price, 1e8, 1, true),
      reference: clean(p.reference, 150, true),
      address: clean(p.address, 180, true),
    };
  }
  function view(db, user) {
    const out = { ...db, suppressed: undefined };
    if (!admin(user)) out.audit = [];
    if (!staff(user)) {
      out.leads = [];
      out.tasks = [];
      out.events = [];
      out.totals = {
        count: db.leads.length,
        won: db.leads.filter((x) => x.stage === "Closed Won").length,
      };
    } else if (!admin(user)) {
      out.leads = db.leads.filter((l) => l.assignee === user.email);
      const ids = new Set(out.leads.map((l) => l.id));
      out.tasks = db.tasks.filter((t) => ids.has(t.leadId));
      out.events = db.events.filter((t) => ids.has(t.leadId));
    }
    return out;
  }
  function command(db, action, p, user, id, now = new Date().toISOString()) {
    const actor = user.email;
    const log = (leadId, text, kind = "Change") =>
      db.events.unshift({ id: id(), leadId, at: now, actor, kind, text });
    const lead = () => {
      const l = get(db.leads, p.id);
      check(
        admin(user) || (user.role === "agent" && l.assignee === actor),
        "Access denied",
      );
      return l;
    };
    function task(l, title, due, kind) {
      check(
        typeof due === "string" && Number.isFinite(Date.parse(due)),
        "Choose a date",
      );
      db.tasks.unshift({
        id: id(),
        leadId: l.id,
        title: clean(title, 180, true),
        due: new Date(due).toISOString(),
        kind: pick(kind, ["Review", "Call", "Showing", "Follow-up"], true),
        done: false,
      });
    }
    function add(row, incoming) {
      const fields = profile(row);
      if (incoming)
        check(row.consent === true, "Permission to respond is required");
      const existing = db.leads.find((x) => x.email === fields.email);
      if (incoming && existing) {
        log(
          existing.id,
          "Repeat request. Verify the sender before making changes.",
          "Intake",
        );
        return;
      }
      check(!existing, "This buyer email already exists");
      const message = clean(row.message, 1800);
      const l = {
        ...fields,
        id: id(),
        created: now,
        updated: now,
        stage: stages[0],
        source: incoming
          ? pick(row.source, sources.slice(0, 3).concat("Chat")) || "Website"
          : pick(row.source, sources, true),
        campaign: clean(row.campaign),
        consent: row.consent === true && !db.suppressed.includes(fields.email),
        verified: false,
        marketing: false,
        assignee: incoming
          ? null
          : user.role === "agent"
            ? actor
            : row.assignee
              ? email(row.assignee)
              : null,
        shortlist: [],
        review: null,
      };
      db.leads.unshift(l);
      log(
        l.id,
        `${l.source} · Reply ${l.consent ? "permitted" : "paused"} · Contact unverified`,
        "Intake",
      );
      if (message) log(l.id, message, "Note");
      task(
        l,
        "Review enquiry and verify contact",
        new Date(Date.parse(now) + 86400000).toISOString(),
        "Review",
      );
      return l.id;
    }
    let result;
    if (action === "inquiry") {
      check(user.role === "public", "Use the public intake");
      result = add(p, true);
    } else if (action === "create") {
      check(staff(user), "Access denied");
      result = add(p, false);
    } else if (action === "import") {
      check(
        admin(user) &&
          Array.isArray(p.rows) &&
          p.rows.length > 0 &&
          p.rows.length <= 250,
        "Import 1–250 rows as an administrator",
      );
      for (const [i, row] of p.rows.entries()) {
        try {
          add(
            { ...row, source: "Import", consent: false, intent: false },
            false,
          );
        } catch (e) {
          throw Error(`Row ${i + 2} — ${e.message}`);
        }
      }
    } else if (action === "listing" || action === "availability") {
      check(admin(user), "Administrator required");
      if (action === "listing") {
        check(p.authorized === true, "Confirm permission to publish");
        const item = { ...listing(p), updated: now };
        if (p.id) Object.assign(get(db.listings, p.id), item);
        else db.listings.unshift({ ...item, id: id(), active: true });
      } else {
        const x = get(db.listings, p.id);
        x.active = !x.active;
        x.updated = now;
      }
    } else if (action === "post" || action === "publish") {
      check(editor(user), "Content permission required");
      if (action === "post")
        db.posts.unshift({
          id: id(),
          title: clean(p.title, 140, true),
          body: clean(p.body, 6000, true),
          updated: now,
          published: false,
        });
      else {
        const x = get(db.posts, p.id);
        x.published = !x.published;
        x.updated = now;
      }
    } else if (action === "configure") {
      check(admin(user), "Administrator required");
      const w = Object.fromEntries(
        Object.keys(weights).map((k) => [k, num(p[k], 100, 0, true)]),
      );
      check(
        Object.values(w).reduce((s, v) => s + v, 0) === 100,
        "Weights must total 100",
      );
      db.weights = w;
      db.auto = p.auto === true;
    } else if (action === "reminders") {
      check(user.role === "worker", "Access denied");
      if (!db.auto) return;
      const count = db.tasks.length;
      for (const l of db.leads) {
        if (
          !allowed(l) ||
          db.tasks.some((t) => !t.done && t.leadId === l.id) ||
          Date.parse(now) - Date.parse(l.updated) < 604800000
        )
          continue;
        task(l, "Review inactive file", now, "Review");
        log(l.id, "Weekly review due", "Task");
      }
      if (count === db.tasks.length) return;
    } else if (action === "toggle") {
      const t = get(db.tasks, p.id);
      p.id = t.leadId;
      const l = lead();
      check(!closed(l), "File is closed");
      t.done = !t.done;
      l.updated = now;
      log(l.id, (t.done ? "Completed — " : "Reopened — ") + t.title, "Task");
    } else {
      const l = lead();
      function pause() {
        if (!allowed(l) && !closed(l) && stages.indexOf(l.stage) >= 3)
          l.stage = stages[1];
      }
      switch (action) {
        case "edit": {
          const fields = profile(p);
          check(
            !db.leads.some((x) => x.id !== l.id && x.email === fields.email),
            "Duplicate buyer",
          );
          if (l.email !== fields.email || l.phone !== fields.phone) {
            Object.assign(l, {
              verified: false,
              consent: false,
              marketing: false,
            });
            log(
              l.id,
              "Contact details changed. Verify permissions again.",
              "Consent",
            );
          }
          Object.assign(l, fields);
          if (admin(user)) l.assignee = p.assignee ? email(p.assignee) : null;
          pause();
          log(l.id, "Profile updated");
          break;
        }
        case "consent": {
          const reason = clean(p.reason, 300, true);
          if (p.consent === true && db.suppressed.includes(l.email))
            check(admin(user), "An administrator must document new permission");
          l.consent = p.consent === true;
          l.verified = p.verified === true;
          l.marketing = l.consent && l.verified && p.marketing === true;
          db.suppressed = db.suppressed.filter((x) => x !== l.email);
          if (!l.consent) db.suppressed.push(l.email);
          pause();
          log(
            l.id,
            `Reply ${l.consent ? "yes" : "no"} · Verified ${l.verified ? "yes" : "no"} · Marketing ${l.marketing ? "yes" : "no"} · ${reason}`,
            "Consent",
          );
          break;
        }
        case "stage": {
          const s = pick(p.stage, stages, true);
          if (stages.indexOf(s) >= 3 && stages.indexOf(s) <= 9)
            check(
              l.intent && l.consent && l.verified,
              "Confirm purchase intent, consent and verified contact first",
            );
          log(l.id, `${l.stage} → ${s}`, "Stage");
          l.stage = s;
          if (closed(l))
            db.tasks
              .filter((t) => t.leadId === l.id)
              .forEach((t) => (t.done = true));
          break;
        }
        case "note":
          log(l.id, clean(p.text, 2500, true), "Note");
          break;
        case "review":
          check(admin(user), "Administrator required");
          l.review = {
            verdict: pick(p.verdict, ["Qualified", "Not qualified"], true),
            predicted: priority(l, db.weights, Date.parse(now)).score >= 80,
            actor,
            at: now,
          };
          log(l.id, "Manual review recorded", "Review");
          break;
        case "task":
          check(
            !closed(l) && (p.kind === "Review" || allowed(l)),
            "Only internal reviews are allowed until permission and verification are recorded",
          );
          task(l, p.title, p.due, p.kind);
          log(l.id, p.kind + " scheduled — " + p.title, "Task");
          break;
        case "shortlist": {
          const item = get(db.listings, p.property);
          l.shortlist = l.shortlist.includes(item.id)
            ? l.shortlist.filter((x) => x !== item.id)
            : [...l.shortlist, item.id];
          log(l.id, "Shortlist updated — " + item.address);
          break;
        }
        case "delete":
          check(admin(user), "Administrator required");
          db.leads = db.leads.filter((x) => x.id !== l.id);
          db.tasks = db.tasks.filter((x) => x.leadId !== l.id);
          db.events = db.events.filter((x) => x.leadId !== l.id);
          break;
        default:
          throw Error("Unknown action");
      }
      l.updated = now;
    }
    db.audit.unshift({ at: now, actor, action });
    db.audit.length = Math.min(500, db.audit.length);
    db.revision++;
    return result;
  }
  return {
    areas,
    types,
    stages,
    finance,
    timing,
    sources,
    empty,
    check,
    email,
    clean,
    priority,
    match,
    matches,
    advice,
    home,
    listing,
    extract,
    profile,
    payment,
    get,
    admin,
    staff,
    editor,
    closed,
    allowed,
    view,
    command,
  };
});
