"use strict";
const path = require("path");
const { createSettings } = require("./settings");
const { createFiles, safeName } = require("./files");
const { createDrive } = require("./drive");

// Connects the page to the folder and Google Drive storage. Every answer is {ok,value} or {ok:false,error}.
function registerStore({ app, ipcMain, dialog, shell, safeStorage, getWindow }) {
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
  handle("store:list", (src, root) => (src === "drive" ? drive.list() : files.list(root)));
  handle("store:read", (src, rid) => (src === "drive" ? drive.read(rid) : files.read(rid)));
  handle("store:write", (src, payload) => (src === "drive" ? drive.write(payload) : files.write(payload)));
  handle("store:saveDialog", async (name) => {
    const r = await dialog.showSaveDialog(getWindow(), {
      title: "Save As",
      defaultPath: path.join(files.currentRoot(), safeName(name) + ".mindmap"),
      filters: [{ name: "Mind Map", extensions: ["mindmap"] }],
    });
    if (r.canceled || !r.filePath) return null;
    files.addRoot(path.dirname(r.filePath));
    // Keep the file name the user typed, even when the map has another title.
    settings.set({ keep: [...(settings.get().keep || []), path.resolve(r.filePath)] });
    return r.filePath;
  });
  handle("store:driveUpload", (name, data, folder) => drive.upload(name, data, folder));
  handle("store:driveFolders", () => drive.folders());
  handle("store:driveMakeFolder", (name) => drive.makeFolder(name));
  handle("store:driveUseFolder", (id) => drive.useFolder(id));
  handle("store:share", (rid, email) => drive.share(rid, email));
  handle("store:driveSaveCreds", (id, secret) => drive.saveCreds(id, secret));
  handle("store:driveConnect", () => drive.connect());
  handle("store:driveDisconnect", () => drive.disconnect());
}

module.exports = { registerStore };
