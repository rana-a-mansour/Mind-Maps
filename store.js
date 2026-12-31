"use strict";
const path = require("path");
const { createSettings } = require("./settings");
const { createFiles, safeName, extOf, DOCS, PICTURES } = require("./files");
const { createDrive } = require("./drive");

// Connects the page to the folder and Google Drive storage. Every answer is {ok,value} or {ok:false,error}.
function registerStore({ app, ipcMain, dialog, shell, safeStorage, getWindow, takePending }) {
  const settings = createSettings(path.join(app.getPath("userData"), "settings.json"));
  const defaultRoot = path.join(app.getPath("documents"), "Mind Maps");
  const files = createFiles(settings, defaultRoot);

  const protect = (s) => {
    try {
      if (safeStorage && safeStorage.isEncryptionAvailable()) return "enc:" + safeStorage.encryptString(s).toString("base64");
    } catch (e) {
      /* fall back below */
    }
    return "raw:" + s;
  };
  const unprotect = (s) => {
    if (!s) return "";
    if (s.startsWith("enc:")) return safeStorage.decryptString(Buffer.from(s.slice(4), "base64"));
    return s.replace(/^raw:/, "");
  };
  const drive = createDrive({ settings, fetch: (...a) => fetch(...a), openExternal: (u) => shell.openExternal(u), protect, unprotect });

  const google = require("./google-config");
  if (google.clientId && (settings.get().drive || {}).clientId !== google.clientId) drive.saveCreds(google.clientId, google.clientSecret);

  const handle = (name, fn) =>
    ipcMain.handle(name, async (_event, ...args) => {
      try {
        return { ok: true, value: await fn(...args) };
      } catch (e) {
        return { ok: false, error: String((e && e.message) || e) };
      }
    });

  handle("store:info", () => ({ defaultSrc: settings.get().defaultSrc || "folder", root: files.currentRoot(), drive: drive.status() }));
  handle("store:setDefault", (kind) => {
    if (!["browser", "folder", "drive"].includes(kind)) throw new Error("Unknown place.");
    settings.set({ defaultSrc: kind });
    return true;
  });
  handle("store:chooseFolder", async (makeDefault) => {
    const r = await dialog.showOpenDialog(getWindow(), { title: "Choose a folder for your maps", properties: ["openDirectory", "createDirectory"] });
    if (r.canceled || !r.filePaths[0]) return null;
    files.addRoot(r.filePaths[0]);
    if (makeDefault) settings.set({ root: r.filePaths[0], defaultSrc: "folder" });
    return r.filePaths[0];
  });
  handle("store:openFolder", () => shell.openPath(files.currentRoot()));
  handle("store:list", () => drive.list());
  handle("store:read", (src, rid) => (src === "drive" ? drive.read(rid) : files.read(rid)));
  handle("store:write", (src, payload) => (src === "drive" ? drive.write(payload) : files.write(payload)));
  // One window where the person picks the folder, the name and the format together.
  handle("store:saveDialog", async ({ name, formats, current }) => {
    const known = [...DOCS, ...PICTURES];
    const list = formats.filter(([ext]) => known.includes(ext));
    list.sort((a, b) => (b[0] === current) - (a[0] === current));
    const dir = settings.get().lastDir || files.currentRoot();
    require("fs").mkdirSync(files.currentRoot(), { recursive: true });
    const r = await dialog.showSaveDialog(getWindow(), {
      title: "Save As",
      defaultPath: path.join(dir, safeName(name)),
      filters: list.map(([ext, label]) => ({ name: label, extensions: [ext] })),
    });
    if (r.canceled || !r.filePath) return null;
    const file = known.includes(extOf(r.filePath)) ? r.filePath : r.filePath + "." + list[0][0];
    settings.set({ lastDir: path.dirname(file) });
    return { path: files.allow(file), ext: extOf(file) };
  });
  handle("store:openDialog", async () => {
    const r = await dialog.showOpenDialog(getWindow(), {
      title: "Open maps",
      defaultPath: settings.get().lastDir || files.currentRoot(),
      properties: ["openFile", "multiSelections"],
      filters: [{ name: "Maps", extensions: DOCS }, { name: "All files", extensions: ["*"] }],
    });
    return r.canceled ? [] : r.filePaths.map((p) => files.allow(p));
  });
  // Files dropped on the window, and files double-clicked in Explorer.
  const usable = (list) => list.filter((p) => p && DOCS.includes(extOf(p))).map((p) => files.allow(p));
  handle("store:dropped", (list) => usable(list));
  handle("store:pending", () => usable(takePending()));
  handle("store:showItem", (file) => shell.showItemInFolder(path.resolve(file)));
  handle("store:driveLocation", (id) => drive.location(id));
  // Spelling and grammar for one topic's text. LanguageTool checks it over the internet.
  handle("proof:check", async ({ text, type }) => {
    const body = new URLSearchParams({ text: String(text).slice(0, 20000), language: "auto", enabledOnly: "false" });
    const r = await fetch("https://api.languagetool.org/v2/check", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    if (!r.ok) throw new Error("The spelling service did not answer. Check the internet connection.");
    const j = await r.json();
    return (j.matches || [])
      .filter((m) => type === "ALL" || (m.rule && m.rule.category && m.rule.category.id === type))
      .map((m) => ({
        offset: m.offset,
        length: m.length,
        message: m.message,
        replacements: (m.replacements || []).slice(0, 5).map((x) => x.value),
      }));
  });
  handle("store:driveFolders", () => drive.folders());
  handle("store:driveMakeFolder", (name) => drive.makeFolder(name));
  handle("store:driveUseFolder", (id) => drive.useFolder(id));
  handle("store:share", (rid, email) => drive.share(rid, email));
  handle("store:driveSaveCreds", (id, secret) => drive.saveCreds(id, secret));
  handle("store:driveConnect", () => drive.connect());
  handle("store:driveDisconnect", () => drive.disconnect());
}

module.exports = { registerStore };
