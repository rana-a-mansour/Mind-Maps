"use strict";
const fs = require("fs");
const path = require("path");

// Small JSON file for the program's own settings (chosen folder, Google sign-in, ...).
function createSettings(file) {
  let data = {};
  try {
    data = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    data = {};
  }
  return {
    get: () => data,
    set(patch) {
      data = { ...data, ...patch };
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(data, null, 2));
      return data;
    },
  };
}

module.exports = { createSettings };
