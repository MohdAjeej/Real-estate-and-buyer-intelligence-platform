"use strict";
const test = require("node:test"),
  assert = require("node:assert/strict"),
  D = require("../public/domain");
const p = {
  email: "test@example.invalid",
  beds: 2,
  area: "North York",
  type: "Condo",
  budget: 800000,
  finance: "Cash",
  timing: "Within 30 days",
  consent: true,
  intent: true,
  verified: true,
};
const owner = { role: "owner", email: "owner@example.invalid" };
function fixture() {
  const db = D.empty();
  let n = 0;
  const run = (a, data, user = owner) =>
    D.command(db, a, data, user, () => String(++n));
  const id = run("inquiry", p, { role: "public", email: "Website" });
  return { db, id, run, l: db.leads[0] };
}
test("a high score cannot bypass contact permission or verification", () => {
  const { run, id, l, db } = fixture();
  assert.equal(D.priority(l).score, 85);
  assert.equal(l.verified, false);
  assert.throws(() => run("stage", { id, stage: "Contacted" }));
  run("consent", { id, verified: true, consent: true, reason: "Confirmed" });
  assert.equal(D.priority(l).score, 100);
  run("stage", { id, stage: "Contacted" });
  run("consent", { id, consent: false, reason: "Opt out" });
  assert.equal(l.stage, "Contact Verification");
  assert.equal(db.suppressed.length, 1);
  assert.equal(D.allowed(l), false);
});
test("duplicate public intake never overwrites a profile", () => {
  const { db, run, l } = fixture();
  run(
    "inquiry",
    { ...p, email: "TEST@example.invalid", budget: 1 },
    { role: "public", email: "Website" },
  );
  assert.equal(db.leads.length, 1);
  assert.equal(db.tasks.length, 1);
  assert.equal(l.budget, p.budget);
  assert.throws(() =>
    run(
      "inquiry",
      { ...p, consent: false },
      { role: "public", email: "Website" },
    ),
  );
});
test("assigned agent visibility and deletion", () => {
  const { db, id, run } = fixture();
  const agent = { role: "agent", email: "agent@example.invalid" };
  assert.equal(D.view(db, agent).leads.length, 0);
  assert.throws(() => run("note", { id, text: "Test" }, agent));
  run("edit", { ...p, id, assignee: agent.email });
  run("note", { id, text: "Test" }, agent);
  assert.equal(D.view(db, agent).leads.length, 1);
  assert.throws(() => run("delete", { id }, agent));
  run("delete", { id });
  assert.equal(db.events.length + db.tasks.length + db.leads.length, 0);
});
test("property matching explains trade-offs and ignores archived homes", () => {
  const { db, run, l } = fixture();
  const x = {
    ...p,
    reference: "Test",
    address: "Test property",
    price: 800000,
    baths: 2,
    authorized: true,
  };
  run("listing", x);
  run("listing", { ...x, price: 810000 });
  const matches = D.matches(l, db.listings);
  assert.equal(matches[0].score, 100);
  assert.deepEqual(matches[1].no, ["Price"]);
  run("availability", { id: matches[0].item.id });
  assert.equal(D.matches(l, db.listings).length, 1);
});
test("mortgage and extraction", () => {
  assert.equal(D.payment(120000, 0, 0, 10), 1000);
  assert.ok(Math.abs(D.payment(800000, 160000, 4.5, 25) - 3542.23) < 0.01);
  assert.throws(() => D.payment(100, 200, 2, 10));
  assert.deepEqual(D.extract("2 bed condo in North York under 800k"), {
    area: "North York",
    beds: 2,
    baths: null,
    budget: 800000,
    type: "Condo",
  });
});
