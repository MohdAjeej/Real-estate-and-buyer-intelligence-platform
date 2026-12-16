"use strict";
process.umask(0o077);
const { connect } = require("./database");
const { work } = require("./services");
connect()
  .then(async (store) => {
    try {
      await work(store);
    } finally {
      await store.close();
    }
  })
  .catch(() => {
    console.error(
      "Worker failed. Check the PostgreSQL connection and worker settings.",
    );
    process.exitCode = 1;
  });
