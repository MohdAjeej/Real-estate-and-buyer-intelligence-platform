"use strict";
(function (root) {
  const keys = [
    "name",
    "email",
    "phone",
    "budget",
    "area",
    "type",
    "beds",
    "baths",
    "size",
    "parking",
    "amenities",
    "timing",
    "finance",
    "assignee",
  ];
  function encode(rows, columns = keys) {
    function cell(v) {
      let s = String(v ?? "");
      if (/^\s*[=+\-@]/.test(s)) s = "'" + s;
      return '"' + s.replaceAll('"', '""') + '"';
    }
    return (
      [columns, ...rows.map((row) => columns.map((k) => row[k]))]
        .map((row) => row.map(cell).join(","))
        .join("\r\n") + "\r\n"
    );
  }
  function parse(input) {
    const text = input.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
    const rows = [];
    let quoted = false,
      row = [],
      field = "";
    for (let i = 0; i <= text.length; i++) {
      const ch = text[i] ?? "\n";
      if (ch === '"') {
        if (quoted && text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = !quoted;
      } else if (!quoted && (ch === "," || ch === "\n")) {
        row.push(field.trim());
        field = "";
        if (ch === "\n") {
          if (row.some(Boolean)) rows.push(row);
          row = [];
        }
      } else field += ch;
    }
    if (quoted) throw Error("Unclosed quotation mark");
    const headers = rows.shift() || [];
    if (!headers.includes("email")) throw Error("Use the CSV template headers");
    return rows.map((row, i) => {
      if (row.length !== headers.length)
        throw Error("Wrong column count in row " + (i + 2));
      return Object.fromEntries(
        keys.map((k) => [
          k,
          (row[headers.indexOf(k)] || "").replace(/^'(?=[=+\-@])/, ""),
        ]),
      );
    });
  }
  const api = { encode, parse, keys };
  if (typeof module === "object") module.exports = api;
  else root.CSV = api;
})(globalThis);
