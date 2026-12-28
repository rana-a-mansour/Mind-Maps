"use strict";
const fs = require("fs");
const path = require("path");

const EXT = ".mindmap";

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

// Maps kept as real files in a folder (the default "Documents\Mind Maps" or one the user picked).
function createFiles(settings, defaultRoot) {
  const currentRoot = () => path.resolve(settings.get().root || defaultRoot);
  const roots = () =>
    [defaultRoot, settings.get().root, ...(settings.get().roots || [])].filter(Boolean).map((r) => path.resolve(r));
  const inside = (p) => {
    const full = path.resolve(p);
    return roots().some((r) => full === r || full.startsWith(r + path.sep));
  };
  const assertDir = (dir) => {
    if (!inside(dir)) throw new Error("That folder is not one of your Mind Maps folders.");
  };
  const assertFile = (file) => {
    if (!inside(file) || path.extname(file).toLowerCase() !== EXT) throw new Error("That file is not one of your maps.");
  };
  const revOf = (st) => String(Math.round(st.mtimeMs));
  const unique = (dir, base, self) => {
    let p = path.join(dir, base + EXT);
    let i = 2;
    while (fs.existsSync(p) && path.resolve(p) !== self) {
      p = path.join(dir, base + " (" + i + ")" + EXT);
      i++;
    }
    return p;
  };

  return {
    currentRoot,
    addRoot(p) {
      const s = settings.get();
      const list = new Set([...(s.roots || []), path.resolve(p)]);
      settings.set({ roots: [...list] });
    },
    list(root) {
      const dir = path.resolve(root || currentRoot());
      assertDir(dir);
      fs.mkdirSync(dir, { recursive: true });
      return fs
        .readdirSync(dir)
        .filter((f) => f.toLowerCase().endsWith(EXT))
        .map((f) => {
          const full = path.join(dir, f);
          const st = fs.statSync(full);
          return { rid: full, name: f.slice(0, -EXT.length), t: st.mtimeMs, rev: revOf(st) };
        })
        .sort((a, b) => b.t - a.t);
    },
    read(rid) {
      assertFile(rid);
      const st = fs.statSync(rid);
      return { data: fs.readFileSync(rid, "utf8"), rev: revOf(st), name: path.basename(rid, EXT), t: st.mtimeMs };
    },
    write({ rid, name, data, rev, root }) {
      const dir = rid ? path.dirname(path.resolve(rid)) : path.resolve(root || currentRoot());
      assertDir(dir);
      fs.mkdirSync(dir, { recursive: true });
      const base = safeName(name);
      let target;
      if (rid) {
        const cur = path.resolve(rid);
        assertFile(cur);
        if (fs.existsSync(cur)) {
          const st = fs.statSync(cur);
          if (rev && revOf(st) !== String(rev)) return { conflict: true, remote: { t: st.mtimeMs } };
        }
        const wanted = path.join(dir, base + EXT);
        const kept = (settings.get().keep || []).includes(cur);
        target = kept || path.resolve(wanted) === cur ? cur : unique(dir, base, cur);
      } else {
        target = unique(dir, base);
      }
      const tmp = target + ".tmp";
      fs.writeFileSync(tmp, data);
      fs.renameSync(tmp, target);
      if (rid && path.resolve(rid) !== path.resolve(target) && fs.existsSync(rid)) fs.unlinkSync(rid);
      const st = fs.statSync(target);
      return { rid: target, rev: revOf(st), t: st.mtimeMs };
    },
  };
}

module.exports = { createFiles, safeName, EXT };
