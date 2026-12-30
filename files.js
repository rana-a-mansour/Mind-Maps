"use strict";
const fs = require("fs");
const path = require("path");

const EXT = ".mindmap";
// Formats a map can be opened from and saved to; pictures can only be saved.
const DOCS = ["mindmap", "json", "xmind", "mm", "opml", "md", "txt", "csv", "html"];
const PICTURES = ["png", "svg", "pdf"];
const extOf = (p) => path.extname(String(p)).slice(1).toLowerCase();

// A map's name becomes its file name, so make it safe for Windows.
function safeName(name) {
  let s = String(name == null ? "Map" : name)
    .replace(/[<>:"\/\\|?*\u0000-\u001f]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/, "");
  if (!s) s = "Map";
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s)) s = "_" + s;
  return s.slice(0, 80);
}

// Maps kept as real files. A map stays in the file it was saved to: same folder, same name, same format.
function createFiles(settings, defaultRoot) {
  const currentRoot = () => path.resolve(settings.get().root || defaultRoot);
  const roots = () =>
    [defaultRoot, settings.get().root, ...(settings.get().roots || [])].filter(Boolean).map((r) => path.resolve(r));
  const inside = (p) => roots().some((r) => p === r || p.startsWith(r + path.sep));
  // Only files the person chose (in a dialog, by double-click or by dropping them) can be touched.
  const allowed = (p) => inside(p) || (settings.get().files || []).includes(p);
  const assertFile = (p) => {
    if (!allowed(p) || ![...DOCS, ...PICTURES].includes(extOf(p))) throw new Error("That file is not one of your maps.");
  };
  const revOf = (st) => String(Math.round(st.mtimeMs));

  return {
    currentRoot,
    addRoot(p) {
      const list = new Set([...(settings.get().roots || []), path.resolve(p)]);
      settings.set({ roots: [...list] });
    },
    allow(p) {
      const full = path.resolve(p);
      const list = new Set([...(settings.get().files || []), full]);
      settings.set({ files: [...list] });
      return full;
    },
    read(rid) {
      const file = path.resolve(rid);
      assertFile(file);
      const st = fs.statSync(file);
      const rev = revOf(st);
      const ext = extOf(file);
      // "own": this program wrote the file and nothing else has changed it since.
      const own = ext === "mindmap" || (settings.get().written || {})[file] === rev;
      return { data: fs.readFileSync(file), rev, ext, own, name: path.basename(file, path.extname(file)), t: st.mtimeMs };
    },
    // fresh: the person has just picked this file in "Save As".
    write({ rid, data, rev, fresh }) {
      const file = path.resolve(rid);
      assertFile(file);
      if (!fresh) {
        if (fs.existsSync(file)) {
          const st = fs.statSync(file);
          if (rev && revOf(st) !== String(rev)) return { conflict: true, remote: { t: st.mtimeMs } };
        } else if (rev) {
          throw new Error("The file was moved or deleted. Use Save As.");
        }
      }
      const tmp = file + ".tmp";
      fs.writeFileSync(tmp, data);
      fs.renameSync(tmp, file);
      const st = fs.statSync(file);
      settings.set({ written: { ...(settings.get().written || {}), [file]: revOf(st) } });
      return { rid: file, rev: revOf(st), t: st.mtimeMs };
    },
  };
}

module.exports = { createFiles, safeName, extOf, EXT, DOCS, PICTURES };
