"use strict";
// This file runs via file://. It never submits enquiries or stores contact data.
const $ = (selector) => document.querySelector(selector);
const all = (selector) => Array.from(document.querySelectorAll(selector));
const money = (n) =>
  new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    maximumFractionDigits: 0,
  }).format(n);
const photo = (n) => "./public/photos/" + n + ".webp";
const cities = [
  "Toronto",
  "Mississauga",
  "Brampton",
  "Vaughan",
  "Markham",
  "Richmond Hill",
];
const types = [
  "Detached",
  "Condo",
  "Townhouse",
  "Detached",
  "Bungalow",
  "Apartment",
];
const homes = [5, 6, 0, 3, 7, 13, 4, 9, 1, 10, 2, 12].map((image, id) => {
  const purpose = ["Buy", "Rent", "Buy", "Buy", "Buy", "Pre-construction"][
    id % 6
  ];
  return {
    id,
    image,
    purpose,
    city: cities[id % 6],
    type: types[id % 6],
    beds: 2 + (id % 4),
    area: 1100 + 198 * id,
    price: purpose === "Rent" ? 3200 + 50 * id : 890000 + 135000 * id,
  };
});
cities.forEach((x) => $("#places").append(new Option(x, x)));
new Set(types).forEach((x) => $("#type").append(new Option(x, x)));
let slide = 0,
  mode = "Buy",
  filter = "All",
  keyword = "",
  houseType = "";
const saved = new Set();
all(".controls button").forEach(
  (button, i) =>
    (button.onclick = () => {
      slide = (slide + (i ? 1 : 2)) % 3;
      $("#cover").src = photo([3, 2, 8][slide]);
      $("#cover").alt = [
        "Modern home at dusk",
        "Living space",
        "Toronto skyline",
      ][slide];
      $("#number").textContent = "0" + (slide + 1);
      $("progress").value = slide + 1;
    }),
);
function showHelp(sell = false) {
  if ($("#details").open) $("#details").close();
  $("#helpTitle").textContent = sell
    ? "Request a home valuation"
    : "Start the full website";
  $("#help").showModal();
}
all(".start").forEach((b) => (b.onclick = () => showHelp()));
const menu = $("header .mobile");
function toggleMenu(open) {
  $("nav").classList.toggle("expanded", open);
  menu.setAttribute("aria-expanded", String(open));
}
menu.onclick = () => toggleMenu(!$("nav").classList.contains("expanded"));
document.addEventListener("click", (e) => {
  if (e.target !== menu) toggleMenu(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") toggleMenu(false);
});
function switchTab(button) {
  mode = button.textContent;
  all(".tabs button").forEach((t) =>
    t.setAttribute("aria-pressed", String(t === button)),
  );
  const sell = mode === "Sell";
  $("#type").hidden = sell;
  $(".finder input").hidden = sell;
  $(".finder>svg").style.display = sell ? "none" : "block";
  $(".finder span").textContent = sell
    ? "How to request a valuation"
    : "Search";
}
all(".tabs button").forEach((b) => (b.onclick = () => switchTab(b)));
function title(h) {
  return h.type + " in " + h.city;
}
function price(h) {
  return money(h.price) + (h.purpose === "Rent" ? " / mo" : "");
}
function specs(h) {
  return (
    h.beds + " beds · 2 baths · " + h.area.toLocaleString("en-CA") + " ft²"
  );
}
function showDetails(h) {
  $("#photo").src = photo(h.image);
  $("#photo").alt = title(h);
  $("#title").textContent = title(h);
  $("#spec").textContent = price(h) + " · " + specs(h) + " · EXAMPLE-" + h.id;
  $("#estimate").hidden = h.purpose === "Rent";
  $("#estimate").onclick = () => {
    $("#price").value = h.price;
    $("#deposit").value = Math.round(h.price * 0.2);
    calculate();
    $("#details").close();
    $("#budget").scrollIntoView();
  };
  $("#details").showModal();
}
function render() {
  const rows = homes.filter(
    (h) =>
      (filter === "All" ||
        filter === h.purpose ||
        (filter === "Saved" && saved.has(h.id))) &&
      (!houseType || houseType === h.type) &&
      (title(h) + " EXAMPLE-" + h.id).toLowerCase().includes(keyword),
  );
  $("#cards").replaceChildren();
  $("#count").textContent = saved.size || "";
  $("#results").textContent =
    filter === "Saved"
      ? "Your shortlist"
      : filter === "Rent"
        ? "Homes for rent"
        : filter === "Buy"
          ? "Homes for sale"
          : filter === "All"
            ? "The collection"
            : filter;
  $("#summary").textContent = rows.length
    ? rows.length +
      " illustrative " +
      (rows.length === 1 ? "home" : "homes") +
      " · For preview only"
    : filter === "Saved"
      ? "Use the heart on a home to save it until this page is closed."
      : "No matching examples. Try All homes to reset your search.";
  all("button[data-sort]").forEach((b) =>
    b.setAttribute(
      "aria-pressed",
      String(b.dataset.sort === filter && !keyword && !houseType),
    ),
  );
  for (const h of rows) {
    const card = document.createElement("article");
    card.className = "property";
    // All markup fields below come from the fixed example data.
    card.innerHTML = `<div class="picture"><button aria-label="View ${title(h)}"><img src="${photo(h.image)}" alt="${title(h)}" loading="lazy"><span class="flag">Demo · ${h.purpose === "Buy" ? "For sale" : h.purpose}</span></button><button class="round" aria-label="Save ${title(h)}" aria-pressed="${saved.has(h.id)}">${saved.has(h.id) ? "♥" : "♡"}</button></div><div class="prop-info"><h3>${price(h)}</h3><p>${title(h)}<br>${specs(h)}</p><button class="more">View details →</button></div>`;
    card.querySelector(".picture button").onclick = card.querySelector(
      ".more",
    ).onclick = () => showDetails(h);
    card.querySelector(".round").onclick = () => {
      if (saved.has(h.id)) saved.delete(h.id);
      else saved.add(h.id);
      render();
    };
    $("#cards").append(card);
  }
}
all("[data-sort]").forEach(
  (b) =>
    (b.onclick = () => {
      filter = b.dataset.sort;
      keyword = "";
      houseType = "";
      $(".finder").reset();
      render();
    }),
);
$(".finder").onsubmit = (e) => {
  e.preventDefault();
  if (mode === "Sell") return showHelp(true);
  filter = mode;
  keyword = $(".finder input").value.trim().toLowerCase();
  houseType = $("#type").value;
  render();
  $("#collection").scrollIntoView();
};
function calculate() {
  const price = Number($("#price").value),
    down = Number($("#deposit").value),
    months = 12 * Number($("#years").value);
  const r = (1 + Number($("#rate").value) / 200) ** (1 / 6) - 1;
  const payment =
    (price - down) * (r ? r / (1 - (1 + r) ** -months) : 1 / months);
  $("#monthly").textContent =
    $("#loan").checkValidity() && price >= down && Number.isFinite(payment)
      ? money(payment) + " / mo"
      : "Check amounts";
}
$("#loan").oninput = calculate;
$("#loan").onsubmit = (e) => e.preventDefault();
calculate();
render();
