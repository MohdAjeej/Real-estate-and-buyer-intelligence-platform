"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { request, useNotice } from "./site";
import { Cards } from "./market";
import {
  access,
  roles,
  stages,
  types,
  cities,
  money,
  sections,
} from "@/lib/data";
import Link from "next/link";
type Row = Record<string, any>;
const date = (x: string) => new Date(x).toLocaleString("en-CA");
const field = (
  name: string,
  label: string,
  v: any = "",
  type = "text",
  required = false,
) => (
  <label key={name}>
    {label}
    <input
      name={name}
      type={type}
      defaultValue={v ?? ""}
      required={required}
      step={type === "number" ? "any" : undefined}
    />
  </label>
);
const area = (name: string, label: string, v = "") => (
  <label className="full">
    {label}
    <textarea name={name} defaultValue={v} />
  </label>
);
const select = (name: string, options: string[], v?: string) => (
  <label className="capitalize">
    {name}
    <select name={name} defaultValue={v}>
      {options.map((x) => (
        <option key={x}>{x}</option>
      ))}
    </select>
  </label>
);
const tick = (k: string, label: string, v = false) => (
  <label className="flex gap-2 items-center" key={k}>
    <input type="checkbox" name={k} defaultChecked={v} />
    {label}
  </label>
);
const list = (x: string) =>
  x
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
export function Board({ data }: { data: Row }) {
  const {
    u,
    content,
    prefs,
    users,
    leads,
    inventory,
    integrations,
    campaigns,
    messages,
    audit,
  } = data;
  const a = access(u.role),
    router = useRouter(),
    say = useNotice((s) => s.say);
  const tabs = [
    "Overview",
    ...(a.crm
      ? ["Properties", "Leads", "Pipeline", "Tasks", "Appointments", "Deals"]
      : ["Progress", "Appointments"]),
    ...(a.admin ? ["Team", "Audit", "Integrations", "Settings"] : []),
    ...(a.marketing ? ["Content", "Campaigns"] : []),
    "Saved",
    "Compare",
    "Searches",
    "Recent",
    "Notifications",
    "Documents",
    "Chats",
    "Profile",
  ];
  const [tab, choose] = useState("Overview"),
    [filter, find] = useState(""),
    [edit, set] = useState<Row>({}),
    [leadId, pick] = useState(""),
    [secret, challenge] = useState(""),
    [busy, wait] = useState(false);
  function go(name: string) {
    choose(name);
    find("");
    pick("");
    set({});
    history.replaceState(null, "", "?tab=" + name);
  }
  useEffect(() => {
    const name = new URLSearchParams(location.search).get("tab");
    if (name && tabs.includes(name)) choose(name);
  }, []);
  const rows = (items: Row[]) =>
    items.filter((x) =>
      JSON.stringify(x).toLowerCase().includes(filter.toLowerCase()),
    );
  const lead = leads.find((l: Row) => l.id === leadId);
  const activities = leads.flatMap((l: Row) =>
    l.rowsActivitylead.map((t: Row) => ({ ...t, customer: l.name || l.kind })),
  );
  const agent = (v: string) => (
    <label>
      Agent
      <select name="agentId" defaultValue={v}>
        <option value="">Unassigned</option>
        {users
          .filter((x: Row) => x.role === "Agent" && x.active)
          .map((x: Row) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
      </select>
    </label>
  );
  async function act(key: string, p: Row) {
    wait(true);
    try {
      const r = await request(key, p);
      if (r.secret) challenge(r.secret);
      else if (r.url) window.location.assign(r.url);
      else {
        say("Saved");
        router.refresh();
        set({});
        if (key === "mfa") window.location.assign("/login");
      }
      return true;
    } catch (e: any) {
      say(e.message);
      return false;
    } finally {
      wait(false);
    }
  }
  function form(
    key: string,
    children: React.ReactNode,
    convert: (d: Row) => Row = (x) => x,
    label = "Save",
  ) {
    return (
      <form
        key={key + (edit.id || "")}
        className="panel my-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const el = e.currentTarget;
          const d = Object.fromEntries(new FormData(el));
          try {
            if (await act(key, convert(d))) el.reset();
          } catch (e: any) {
            say(e.message);
          }
        }}
      >
        <div className="fields">{children}</div>
        <button className="btn" disabled={busy}>
          {label}
        </button>
      </form>
    );
  }
  const checklist = [
    "garage",
    "basement",
    "furnished",
    "luxury",
    "featured",
    "authorized",
  ];
  const more = [
    "Taxes",
    "Monthly fees",
    "Builder",
    "Units",
    "Completion",
    "Deposit",
    "Schools",
    "Parks",
    "Transit",
    "Hospitals",
    "History",
    "Authorized sale price",
    "Video",
    "Tour",
    "Floor plan",
    "Brochure",
  ];
  const leadCard = (l: Row) => (
    <button
      draggable
      onDragStart={(e) => e.dataTransfer.setData("text/plain", l.id)}
      className="record"
      key={l.id}
      onClick={() => {
        choose("Leads");
        pick(l.id);
      }}
    >
      <b>{l.name}</b>
      <small>
        {l.kind} · {l.city || "No location"} · {l.temperature} {l.score}
      </small>
      <small>{l.stage}</small>
    </button>
  );
  const status = (l: Row) => (
    <select
      aria-label="Change stage"
      value={l.stage}
      onChange={(e) => act("move", { id: l.id, stage: e.target.value })}
    >
      {stages.map((t) => (
        <option key={t}>{t}</option>
      ))}
    </select>
  );
  const calendar = (t: Row) => {
    const fmt = (n: number) =>
      new Date(n).toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
    const when = Date.parse(t.due);
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Harbour//Appointments//EN",
      "BEGIN:VEVENT",
      "UID:" + t.id + "@harbour",
      "DTSTAMP:" + fmt(Date.now()),
      "DTSTART:" + fmt(when),
      "DTEND:" + fmt(when + 1800000),
      "SUMMARY:Harbour appointment",
      "END:VEVENT",
      "END:VCALENDAR",
      "",
    ].join("\r\n");
    return (
      <a
        className="outline-btn"
        download="appointment.ics"
        href={"data:text/calendar;charset=utf-8," + encodeURIComponent(ics)}
      >
        Add to calendar · 30 min
      </a>
    );
  };
  const task = (t: Row) => (
    <article key={t.id} className="record">
      <b>
        {t.action} · {t.customer}
      </b>
      <small>
        {date(t.due || t.created)} {t.done ? " · Completed" : ""}
      </small>
      <p>{t.text}</p>
      {t.amount && (
        <span>
          {money(t.amount)} · Commission {money(t.commission || 0)}
        </span>
      )}
      {t.due && !t.done && t.action === "Appointment" && calendar(t)}
      {t.due && !t.done && a.crm && (
        <button
          className="outline-btn"
          onClick={() => act("complete", { id: t.leadId, item: t.id })}
        >
          Complete
        </button>
      )}
    </article>
  );
  const selected = inventory.filter((x: Row) =>
    prefs.some((p: Row) => p.kind === tab && p.key === x.id),
  );
  return (
    <div className="dash">
      <aside>
        <strong>{u.name}</strong>
        <small>{u.role}</small>
        {tabs.map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => go(t)}>
            {t}
          </button>
        ))}
      </aside>
      <div className="space">
        <div className="between">
          <h2>{tab}</h2>
          <button onClick={() => router.refresh()}>Refresh ↻</button>
        </div>
        {[
          "Leads",
          "Properties",
          "Pipeline",
          "Team",
          "Audit",
          "Tasks",
          "Appointments",
          "Chats",
          "Content",
          "Deals",
        ].includes(tab) && (
          <input
            type="search"
            placeholder="Filter records…"
            value={filter}
            onChange={(e) => find(e.target.value)}
          />
        )}
        {tab === "Overview" && (
          <>
            <div className="cards">
              {Object.entries({
                Enquiries: leads.length,
                "Open appointments": activities.filter(
                  (t: Row) => !t.done && t.action === "Appointment",
                ).length,
                "Saved homes": prefs.filter((p: Row) => p.kind === "Saved")
                  .length,
              }).map(([k, v]) => (
                <div key={k} className="panel">
                  <small>{k}</small>
                  <h2>{v}</h2>
                </div>
              ))}
            </div>
            {a.crm ? (
              <>
                <h3 className="mt-8">Results by source</h3>
                <div className="panel mt-3">
                  {[
                    ...new Set<string>(
                      leads.map((l: Row) => l.campaign || l.source),
                    ),
                  ].map((name) => {
                    const group = leads.filter(
                      (l: Row) => (l.campaign || l.source) === name,
                    );
                    const won = group.filter(
                      (l: Row) => l.stage === "Closed Won",
                    ).length;
                    return (
                      <p key={name}>
                        {name} · {group.length} enquiries · {won} won (
                        {Math.round((100 * won) / group.length)}%)
                      </p>
                    );
                  })}
                  {!leads.length && "No enquiries yet."}
                </div>
                <h3 className="mt-8">Pipeline activity</h3>
                <div className="panel mt-3">
                  <ResponsiveContainer width="100%" height={270}>
                    <BarChart
                      data={stages.map((stage) => ({
                        stage,
                        total: leads.filter((l: Row) => l.stage === stage)
                          .length,
                      }))}
                    >
                      <CartesianGrid vertical={false} />
                      <XAxis dataKey="stage" fontSize={10} />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="total" fill="#ba904e" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <h3 className="mt-8">Up next</h3>
                {activities
                  .filter((t: Row) => t.due && !t.done)
                  .sort((x: Row, y: Row) => x.due.localeCompare(y.due))
                  .slice(0, 8)
                  .map(task)}
              </>
            ) : (
              <>
                <h3 className="mt-8">Homes in your areas</h3>
                <Cards items={inventory.slice(0, 6)} />
              </>
            )}
          </>
        )}
        {tab === "Properties" && (
          <>
            <div className="tools">
              <button className="btn" onClick={() => set({ new: true })}>
                Add property
              </button>
              {a.admin && integrations.Feed && (
                <button className="outline-btn" onClick={() => act("sync", {})}>
                  Sync inventory
                </button>
              )}
            </div>
            {(edit.new || edit.id) &&
              form(
                "properties",
                <>
                  {[
                    "title",
                    "reference",
                    "address",
                    "area",
                    "postal",
                    "mls",
                  ].map((k, i) => field(k, k, edit[k], "text", i < 3))}
                  {select("city", Object.keys(cities), edit.city)}
                  {select("type", types, edit.type)}
                  {select(
                    "purpose",
                    ["Buy", "Rent", "Pre-construction"],
                    edit.purpose,
                  )}
                  {select(
                    "status",
                    ["Active", "Pending", "Sold", "Leased", "Draft"],
                    edit.status,
                  )}
                  {["price", "beds", "baths", "size", "parking", "age"].map(
                    (k, i) => field(k, k, edit[k], "number", i !== 5),
                  )}
                  {field(
                    "amenities",
                    "Amenities, comma separated",
                    edit.amenities?.join(","),
                  )}
                  {field(
                    "openAt",
                    "Open house (local time)",
                    edit.openAt
                      ? new Date(
                          Date.parse(edit.openAt) -
                            new Date(edit.openAt).getTimezoneOffset() * 60000,
                        )
                          .toISOString()
                          .slice(0, 16)
                      : "",
                    "datetime-local",
                  )}
                  {area(
                    "photos",
                    "Authorized HTTPS photo URLs, one per line",
                    edit.photos?.join("\n"),
                  )}
                  {area("description", "Description", edit.description)}
                  {more.map((k) => field(k, k, edit.detail?.[k]))}
                  {a.manager && agent(edit.agentId)}
                  {a.admin && (
                    <label>
                      Client with access to listing status
                      <select name="ownerId" defaultValue={edit.ownerId || ""}>
                        <option value="">Unlinked</option>
                        {users
                          .filter(
                            (x: Row) =>
                              ["Seller", "Landlord"].includes(x.role) &&
                              x.active,
                          )
                          .map((x: Row) => (
                            <option key={x.id} value={x.id}>
                              {x.name} · {x.email}
                            </option>
                          ))}
                      </select>
                    </label>
                  )}
                  {checklist.map((k) =>
                    tick(
                      k,
                      k === "authorized" ? "I have publication rights" : k,
                      !!edit[k],
                    ),
                  )}
                </>,
                (d) => ({
                  ...d,
                  id: edit.id,
                  age: d.age || undefined,
                  photos: d.photos.trim().split(/\s+/),
                  amenities: list(d.amenities),
                  openAt: d.openAt ? new Date(d.openAt).toISOString() : null,
                  detail: Object.fromEntries(more.map((k) => [k, d[k]])),
                  ...Object.fromEntries(checklist.map((k) => [k, !!d[k]])),
                }),
              )}
            {!inventory.length && <p>No properties yet.</p>}
            {rows(inventory).map((x) => (
              <div className="record" key={x.id}>
                <b>
                  {x.title} · {money(x.price)}
                </b>
                {x.status} {x.demo ? "· Example" : ""}
                <div className="tools">
                  <button
                    onClick={() => {
                      set(x);
                      window.scrollTo(0, 0);
                    }}
                  >
                    Edit
                  </button>
                  <button
                    onClick={() =>
                      confirm("Archive property?") &&
                      act("properties", { id: x.id, remove: true })
                    }
                  >
                    Archive
                  </button>
                </div>
              </div>
            ))}
          </>
        )}
        {tab === "Pipeline" && (
          <div className="kanban">
            {stages.map((stage) => (
              <div
                key={stage}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  act("move", {
                    id: e.dataTransfer.getData("text/plain"),
                    stage,
                  });
                }}
              >
                <b>{stage}</b>
                {rows(leads)
                  .filter((l) => l.stage === stage)
                  .map((l) => (
                    <div key={l.id}>
                      {leadCard(l)}
                      {status(l)}
                    </div>
                  ))}
              </div>
            ))}
          </div>
        )}
        {tab === "Leads" && (
          <>
            {a.manager && (
              <div className="tools">
                <a href="/api/v1/export">Export CSV</a>
                <a href="/api/v1/export?format=xlsx">Excel</a>
                <label>
                  Import authorized leads
                  <input
                    type="file"
                    accept=".csv,.xlsx"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      try {
                        let records: Row[] = [];
                        if (f.name.endsWith(".csv"))
                          records = (
                            await import("papaparse")
                          ).default.parse<Row>(await f.text(), {
                            header: true,
                            skipEmptyLines: true,
                          }).data;
                        else {
                          const { Workbook } = await import("exceljs");
                          const b = new Workbook();
                          await b.xlsx.load(await f.arrayBuffer());
                          const values =
                            b.worksheets[0].getSheetValues() as any[];
                          records = values
                            .slice(2)
                            .map((row) =>
                              Object.fromEntries(
                                values[1]
                                  .slice(1)
                                  .map((key: string, i: number) => [
                                    key,
                                    String(row[i + 1] || ""),
                                  ]),
                              ),
                            );
                        }
                        await act("import", {
                          rows: records.map((x) => ({
                            ...x,
                            consent: String(x.consent).toLowerCase() === "true",
                            kind: x.kind || "Buyer",
                          })),
                        });
                      } catch {
                        say("Check the import headers and file type.");
                      }
                    }}
                  />
                </label>
              </div>
            )}
            {!lead ? (
              rows(leads).map(leadCard)
            ) : (
              <>
                <button className="my-4" onClick={() => pick("")}>
                  ← Back
                </button>
                <div className="panel">
                  <h3>{lead.name}</h3>
                  <p>
                    {lead.email} · {lead.phone} · {lead.kind} · {lead.city}
                  </p>
                  <p>
                    Budget {lead.min && money(lead.min)} –{" "}
                    {lead.max && money(lead.max)} · {lead.source}{" "}
                    {lead.campaign}
                  </p>
                  <b>
                    {lead.temperature} · {lead.score}/100
                  </b>
                  <p>
                    {Object.entries(lead.factors)
                      .map(([k, v]) => k + " +" + v)
                      .join(" · ")}
                  </p>
                  {status(lead)}
                  {lead.consent ? (
                    <button onClick={() => act("withdraw", { id: lead.id })}>
                      Record consent withdrawal
                    </button>
                  ) : (
                    "Outreach paused"
                  )}
                </div>
                {a.manager &&
                  form(
                    "assign",
                    agent(lead.agentId),
                    (d) => ({ ...d, id: lead.id }),
                    "Assign",
                  )}
                {form(
                  "note",
                  <>
                    {select("action", [
                      "Note",
                      "Task",
                      "Appointment",
                      "Call",
                      "Deal",
                      "Recommendation",
                    ])}
                    {field("due", "Due time", "", "datetime-local")}
                    {area(
                      "text",
                      "Details (recommendations and appointments visible to linked client)",
                    )}
                    {field("amount", "Offer amount", "", "number")}
                    {field("commission", "Commission", "", "number")}
                  </>,
                  (d) => ({
                    ...d,
                    id: lead.id,
                    due: d.due ? new Date(d.due).toISOString() : null,
                  }),
                  "Log activity",
                )}
                {lead.rowsActivitylead.map(task)}
              </>
            )}
            {!leads.length && <p>No enquiries yet.</p>}
          </>
        )}

        {["Appointments", "Deals", "Tasks"].includes(tab) && (
          <>
            <p>
              {activities.filter((t: Row) => t.action + "s" === tab).length}{" "}
              records
            </p>
            {rows(activities)
              .filter((t) => t.action + "s" === tab)
              .sort((x, y) =>
                (x.due || x.created).localeCompare(y.due || y.created),
              )
              .map(task)}
          </>
        )}
        {tab === "Settings" &&
          form(
            "brand",
            field("name", "Brokerage name", data.brand?.name, "text", true),
          )}
        {tab === "Notifications" && (
          <>
            <h3>Upcoming and overdue</h3>
            {activities
              .filter((t: Row) => t.due && !t.done)
              .sort((x: Row, y: Row) => x.due.localeCompare(y.due))
              .map(task)}
            {!activities.some((t: Row) => t.due && !t.done) && (
              <p>Nothing scheduled.</p>
            )}
            <h3>Recommendations</h3>
            {activities
              .filter((t: Row) => t.action === "Recommendation")
              .map(task)}
            {!activities.some((t: Row) => t.action === "Recommendation") && (
              <p>No new recommendations.</p>
            )}
          </>
        )}
        {tab === "Progress" &&
          data.owned.map((x: Row) => (
            <article className="record" key={x.id}>
              <b>{x.title}</b>
              <p>
                {x.address} · {x.status} · {money(x.price)}
              </p>
              <Link href="/contact">Request a listing update →</Link>
            </article>
          ))}
        {tab === "Progress" && (
          <>
            {leads.map((l: Row) => (
              <div className="record" key={l.id}>
                {l.kind} · {l.stage}
                {l.rowsActivitylead.map(task)}
              </div>
            ))}
            {!leads.length && (
              <p>
                Requests submitted while signed in with this account appear
                here.
              </p>
            )}
          </>
        )}
        {["Saved", "Compare", "Recent"].includes(tab) && (
          <>
            <Cards items={selected} />
            {tab === "Compare" && selected.length > 0 && (
              <div className="overflow-auto">
                <table>
                  <tbody>
                    {[
                      "address",
                      "price",
                      "beds",
                      "baths",
                      "size",
                      "parking",
                      "type",
                      "city",
                    ].map((k) => (
                      <tr key={k}>
                        <th>{k}</th>
                        {selected.map((x: Row) => (
                          <td className="p-3" key={x.id}>
                            {x[k]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
        {tab === "Searches" && (
          <>
            <p>Save a search on the properties page.</p>
            {prefs
              .filter((p: Row) => p.kind === "Search")
              .map((p: Row) => (
                <Link
                  className="record"
                  key={p.id}
                  href={"/properties?" + new URLSearchParams(p.data)}
                >
                  {p.key}
                </Link>
              ))}
          </>
        )}
        {tab === "Team" && (
          <>
            {form(
              "users",
              <>
                {field("name", "Name", edit.name)}
                {field("email", "Email", edit.email, "email")}
                {!edit.id &&
                  field(
                    "password",
                    "Initial password (14+ characters)",
                    "",
                    "password",
                  )}
                {select(
                  "role",
                  u.role === "Super Admin" ? roles : roles.slice(2),
                  edit.role || "Agent",
                )}
                {edit.id && tick("active", "Active", edit.active)}
              </>,
              (d) => ({ ...d, id: edit.id, active: !!d.active }),
              edit.id ? "Update" : "Create user",
            )}
            {rows(users).map((x) => (
              <button className="record" key={x.id} onClick={() => set(x)}>
                {x.email} · {x.role} · {x.active ? "Active" : "Disabled"}
              </button>
            ))}
          </>
        )}
        {tab === "Content" && (
          <>
            <p>
              Use the same slug to update a record. Publish a Hide entry with a
              section title to hide it on the homepage.
            </p>
            <details>
              <summary>Section titles</summary>
              {sections.join(" · ")}
            </details>
            {form(
              "content",
              <>
                {select(
                  "kind",
                  [
                    "Page",
                    "Hero",
                    "Blog",
                    "Testimonial",
                    "FAQ",
                    "Community",
                    "Insight",
                    "Hide",
                  ],
                  edit.kind,
                )}
                {field("title", "Title", edit.title)}
                {field("slug", "Page slug", edit.slug)}
                {field("image", "Image URL", edit.image)}
                {area("body", "Content", edit.body)}
                {tick("published", "Publish", edit.published)}
              </>,
              (d) => ({ ...d, published: !!d.published }),
            )}
            {rows(content).map((x) => (
              <button
                key={x.id}
                className="record"
                onClick={() => {
                  set(x);
                  window.scrollTo(0, 0);
                }}
              >
                {x.kind} · {x.title} · {x.published ? "Published" : "Draft"}
              </button>
            ))}
          </>
        )}
        {tab === "Campaigns" && (
          <>
            <p>
              Only opted-in recipients are eligible. Delivery requires
              configured providers and the Redis worker.
            </p>
            {form(
              "campaign",
              <>
                {field("title", "Campaign title")}
                {select("trigger", [
                  "Scheduled",
                  "Signup",
                  "New listing",
                  "Price change",
                ])}
                {select("segment", [
                  "All",
                  "Buyer",
                  "Seller",
                  "Tenant",
                  "Investor",
                ])}
                {field("delay", "Delay in minutes", 0, "number")}
                {field("start", "Start time", "", "datetime-local", true)}
                {select("channel", ["Email", "SMS", "WhatsApp"])}
                {area("body", "Message")}
              </>,
              (d) => ({ ...d, start: new Date(d.start).toISOString() }),
              "Schedule campaign",
            )}
            {campaigns.map((x: Row) => (
              <article key={x.id} className="record">
                {x.title} · {x.trigger} · {x.channel} · {date(x.start)}
                <small>
                  {x.rowsDeliverycampaign.length} queued ·{" "}
                  {
                    x.rowsDeliverycampaign.filter(
                      (d: Row) => d.state === "Accepted",
                    ).length
                  }{" "}
                  accepted ·{" "}
                  {
                    x.rowsDeliverycampaign.filter(
                      (d: Row) => d.state === "Failed",
                    ).length
                  }{" "}
                  failed ·{" "}
                  {
                    x.rowsDeliverycampaign.filter(
                      (d: Row) => d.state === "Skipped",
                    ).length
                  }{" "}
                  skipped
                </small>
                {x.active ? (
                  <button onClick={() => act("pause", { id: x.id })}>
                    Stop campaign
                  </button>
                ) : (
                  <small>Stopped</small>
                )}
              </article>
            ))}
          </>
        )}
        {tab === "Chats" && (
          <>
            <p>{messages.length} recent interactions</p>
            {rows(messages).map((x) => (
              <article className="record" key={x.id}>
                <small>{date(x.created)}</small>
                {x.question}
                <p>{x.answer}</p>
              </article>
            ))}
          </>
        )}
        {tab === "Audit" &&
          rows(audit).map((x) => (
            <article className="record" key={x.id}>
              {x.action} · {x.target}
              <small>
                {date(x.created)} · {x.actor}
              </small>
            </article>
          ))}
        {tab === "Integrations" &&
          Object.entries(integrations).map(([k, v]) => (
            <div className="record" key={k}>
              {k} · {v ? "Configured" : "Disconnected"}
            </div>
          ))}
        {tab === "Documents" &&
          (integrations.Storage ? (
            <>
              <label>
                Private PDF up to 650 KB
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    if (f.size > 650000) return say("File too large");
                    const reader = new FileReader();
                    reader.onload = () =>
                      act("document", {
                        name: f.name,
                        bytes: String(reader.result).split(",")[1],
                      });
                    reader.readAsDataURL(f);
                  }}
                />
              </label>
              {prefs
                .filter((x: Row) => x.kind === "Document")
                .map((x: Row) => (
                  <button
                    className="record"
                    key={x.id}
                    onClick={() => act("download?id=" + x.id, undefined as any)}
                  >
                    {x.data.name}
                  </button>
                ))}
            </>
          ) : (
            <p>
              Private storage is disconnected. Contact the brokerage before
              sending documents.
            </p>
          ))}
        {tab === "Profile" && (
          <div className="tools">
            <a href="/api/v1/personal" className="outline-btn">
              Export my data
            </a>
            <button
              className="outline-btn"
              onClick={async () => {
                if (
                  confirm(
                    "Erase your saved properties, comparisons, searches, recent views and chats?",
                  ) &&
                  (await act("clear", { confirm: true }))
                )
                  location.reload();
              }}
            >
              Clear saved items and chats
            </button>
          </div>
        )}
        {tab === "Profile" && (
          <>
            {form(
              "profile",
              <>
                {field("name", "Name", u.name)}
                {area("bio", "Profile", u.profile?.bio)}
                {u.role === "Agent" &&
                  field(
                    "availability",
                    "Public availability",
                    u.profile?.availability,
                  )}
              </>,
            )}
            <p>
              Use an authenticator app for two-step sign-in. Enabling it
              requires a password login.
            </p>
            {secret ? (
              form(
                "mfa",
                <>
                  <span className="full">{secret}</span>
                  {field("code", "Time-based code")}
                </>,
                (d) => ({ ...d, secret }),
                "Verify",
              )
            ) : (
              <button className="outline-btn" onClick={() => act("mfa", {})}>
                Set up authenticator
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
