"use strict";
const { contextBridge, ipcRenderer } = require("electron");

// The only things the page may ask the installed program to do.
contextBridge.exposeInMainWorld("mmApp", {
  version: ipcRenderer.sendSync("app:version"),
  check: () => ipcRenderer.invoke("update:check"),
  install: () => ipcRenderer.invoke("update:install"),
  onUpdate: (callback) => {
    ipcRenderer.on("update:status", (_event, state) => callback(state));
  },
});
