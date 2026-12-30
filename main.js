"use strict";
const { app, BrowserWindow, ipcMain, shell, Menu, dialog, safeStorage } = require("electron");
const path = require("path");
const fs = require("fs");
const { autoUpdater } = require("electron-updater");
const { registerStore } = require("./store");
const { extOf, DOCS } = require("./files");

// Map files named on the command line: this is how a double-click in Explorer arrives.
const filesIn = (argv, cwd) =>
  argv
    .slice(1)
    .filter((a) => !a.startsWith("-") && DOCS.includes(extOf(a)))
    .map((a) => path.resolve(cwd, a))
    .filter((p) => fs.existsSync(p));

app.setAppUserModelId("com.mindmaps.app");

// Only one copy at a time, so two windows never fight over the same saved maps.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let win = null;
  let pending = filesIn(process.argv, process.cwd());

  const send = (state) => {
    if (win && !win.isDestroyed()) win.webContents.send("update:status", state);
  };

  function createWindow() {
    win = new BrowserWindow({
      width: 1280,
      height: 820,
      minWidth: 900,
      minHeight: 600,
      show: false,
      title: "Mind Maps",
      backgroundColor: "#12151c",
      icon: path.join(__dirname, "build", "icon.ico"),
      webPreferences: {
        preload: path.join(__dirname, "preload.js"),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
      },
    });
    win.once("ready-to-show", () => win.show());
    win.loadFile(path.join(__dirname, "app", "index.html"));

    // Web links open in the normal browser; documents saved inside notes open in a small window.
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (/^(https?:|mailto:)/i.test(url)) {
        shell.openExternal(url);
        return { action: "deny" };
      }
      if (/^blob:/i.test(url)) return { action: "allow" };
      return { action: "deny" };
    });
    win.webContents.on("will-navigate", (event, url) => {
      if (!url.startsWith("file:")) {
        event.preventDefault();
        if (/^(https?:|mailto:)/i.test(url)) shell.openExternal(url);
      }
    });
    win.on("closed", () => {
      win = null;
    });
  }

  app.on("second-instance", (_event, argv, cwd) => {
    pending.push(...filesIn(argv, cwd));
    if (win) {
      win.webContents.send("open:pending");
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  // ---- automatic updates from the GitHub release ----
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on("checking-for-update", () => send({ state: "checking" }));
  autoUpdater.on("update-available", (i) => send({ state: "available", version: i.version }));
  autoUpdater.on("update-not-available", () => send({ state: "none" }));
  autoUpdater.on("download-progress", (p) => send({ state: "downloading", percent: Math.round(p.percent) }));
  autoUpdater.on("update-downloaded", (i) => send({ state: "ready", version: i.version }));
  autoUpdater.on("error", (e) => send({ state: "error", message: String((e && e.message) || e) }));

  ipcMain.on("app:version", (event) => {
    event.returnValue = app.getVersion();
  });
  ipcMain.handle("update:check", async () => {
    if (!app.isPackaged) {
      send({ state: "dev" });
      return;
    }
    try {
      await autoUpdater.checkForUpdates();
    } catch (e) {
      send({ state: "error", message: String((e && e.message) || e) });
    }
  });
  ipcMain.handle("update:install", () => {
    autoUpdater.quitAndInstall(true, true);
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    registerStore({ app, ipcMain, dialog, shell, safeStorage, getWindow: () => win, takePending: () => pending.splice(0) });
    createWindow();
    if (app.isPackaged) setTimeout(() => autoUpdater.checkForUpdates().catch(() => {}), 4000);
  });

  app.on("window-all-closed", () => app.quit());
}
