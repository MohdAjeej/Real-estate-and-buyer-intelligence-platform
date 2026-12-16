import test from "node:test";
import assert from "node:assert/strict";
import { extract, where } from "../lib/search";
import { intake, score, estimate, listing, policy, tax } from "../lib/rules";
import { access } from "../lib/data";
import { site } from "../lib/db";
const buyer = {
  name: "Example",
  email: "TEST@example.org",
  kind: "Buyer",
  consent: true,
};
test("parse money, rooms and location", () => {
  assert.deepEqual(extract("two bed condo in Toronto under $875k"), {
    beds: "2",
    type: "Condo",
    city: "Toronto",
    max: "875000",
  });
  assert.deepEqual(extract("louer 3 chambres à Barrie moins de 2500"), {
    purpose: "Rent",
    beds: "3",
    city: "Barrie",
    max: "2500",
  });
  assert.equal(extract("Detached under 1.4 million").max, "1400000");
});
test("inventory filters cannot select drafts, deleted homes or another office", () => {
  const q = where({
    site: "bad",
    status: "Draft",
    deleted: "false",
    min: "1",
    max: "900000",
  });
  assert.equal(q.site, site);
  assert.equal(q.status, "Active");
  assert.equal(q.deleted, null);
  assert.equal(where({ status: "Sold" }).status, "Sold");
  assert.deepEqual(q.AND, [{ price: { gte: 1 } }, { price: { lte: 900000 } }]);
});
test("contact consent, appointment and budget validation", () => {
  for (const fields of [
    { consent: false },
    { min: 100, max: 50 },
    { when: "2000-01-01" },
    { email: "bad" },
  ])
    assert.equal(intake.safeParse({ ...buyer, ...fields }).success, false);
  assert.equal(intake.parse(buyer).email, "test@example.org");
  assert.equal(listing.safeParse({ authorized: false }).success, false);
});
test("lead score follows disclosed factors", () => {
  const lead = intake.parse({
    ...buyer,
    city: "Toronto",
    timing: "Within 30 days",
    max: 900000,
    mortgage: "Cash",
  });
  const result = score(lead);
  assert.equal(result.score, 85);
  assert.equal(result.temperature, "Hot");
  assert.equal(score(intake.parse(buyer)).score, 15);
});
test("Ontario marginal transfer tax and mortgage edge cases", () => {
  assert.equal(tax(400000, policy.provincial), 4475);
  const free = estimate(400000, 100000, 0, 25, 1000, 2500, 500, 1200, true);
  assert.equal(free.mortgage, 1000);
  assert.equal(free.city, 4475);
  assert.equal(free.flow, 1000);
  assert.equal(free.affordability, 400000);
  const outside = estimate(500000, 100000, 5, 25, 3000, 0, 0, 0, false);
  assert.equal(outside.city, 0);
  assert.equal(Math.round(outside.mortgage), 2326);
});
test("role boundaries", () => {
  assert.equal(access("Agent").manager, false);
  assert.equal(access("Buyer").staff, false);
  assert.equal(access("Marketing Manager").crm, false);
  assert.equal(access("Manager").admin, false);
  assert.equal(access("Super Admin").admin, true);
});
