"use strict";
const { zipSync, strToU8 } = require("fflate");
const { keys } = require("./public/csv");
const xml = (v) =>
  String(v ?? "")
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
function workbook(db) {
  const docs =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const rel = "http://schemas.openxmlformats.org/package/2006/relationships";
  const sheet = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const types = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
  const tables = [
    [
      "Buyers",
      [
        ...keys,
        "source",
        "campaign",
        "stage",
        "verified",
        "consent",
        "marketing",
        "created",
      ],
      db.leads,
    ],
    [
      "Properties",
      [
        "address",
        "reference",
        "price",
        "type",
        "area",
        "beds",
        "baths",
        "updated",
        "active",
      ],
      db.listings,
    ],
    ["Tasks", ["leadId", "title", "kind", "due", "done"], db.tasks],
    ["Market", ["series", "name", "source", "date", "value"], db.signals],
    ["Sources", ["at", "kind", "status", "count"], db.jobs],
  ];
  tables[0][1].unshift("id");
  const files = {};
  const set = (p, s) =>
    (files[p] = strToU8('<?xml version="1.0" encoding="UTF-8"?>' + s));
  const map = (fn) => tables.map(([name], i) => fn(i + 1, name)).join("");
  set(
    "[Content_Types].xml",
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="${types}sheet.main+xml"/>${map((n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="${types}worksheet+xml"/>`)}</Types>`,
  );
  set(
    "_rels/.rels",
    `<Relationships xmlns="${rel}"><Relationship Id="rId1" Type="${docs}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  );
  set(
    "xl/workbook.xml",
    `<workbook xmlns="${sheet}" xmlns:r="${docs}"><sheets>${map((n, name) => `<sheet name="${name}" sheetId="${n}" r:id="rId${n}"/>`)}</sheets></workbook>`,
  );
  set(
    "xl/_rels/workbook.xml.rels",
    `<Relationships xmlns="${rel}">${map((n) => `<Relationship Id="rId${n}" Type="${docs}/worksheet" Target="worksheets/sheet${n}.xml"/>`)}</Relationships>`,
  );
  tables.forEach(([, cols, rows], i) => {
    const data = [cols, ...rows.map((x) => cols.map((k) => x[k]))];
    set(
      `xl/worksheets/sheet${i + 1}.xml`,
      `<worksheet xmlns="${sheet}"><sheetData>${data.map((row, j) => `<row r="${j + 1}">${row.map((v, k) => `<c r="${String.fromCharCode(65 + k)}${j + 1}" ` + (typeof v === "number" ? `t="n"><v>${v}</v>` : `t="inlineStr"><is><t>${xml(v)}</t></is>`) + `</c>`).join("")}</row>`).join("")}</sheetData></worksheet>`,
    );
  });
  return Buffer.from(zipSync(files));
}
module.exports = workbook;
