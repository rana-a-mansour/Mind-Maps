"use strict";
const { contextBridge, ipcRenderer, webUtils } = require("electron");

// Every call to the main program answers {ok,value} or {ok:false,error}; this turns that into a normal result or error.
const call = async (channel, ...args) => {
  const r = await ipcRenderer.invoke(channel, ...args);
  if (!r || !r.ok) throw new Error((r && r.error) || "Something went wrong.");
  return r.value;
};

// The only things the page may ask the installed program to do.
contextBridge.exposeInMainWorld("mmApp", {
  version: ipcRenderer.sendSync("app:version"),
  check: () => ipcRenderer.invoke("update:check"),
  install: () => ipcRenderer.invoke("update:install"),
  onUpdate: (callback) => {
    ipcRenderer.on("update:status", (_event, state) => callback(state));
  },
  // Spelling and grammar check of one topic's text.
  proof: { check: (text, type) => call("proof:check", { text, type }) },
  // Saving maps in a folder or in Google Drive.
  store: {
    info: () => call("store:info"),
    setDefault: (kind) => call("store:setDefault", kind),
    chooseFolder: (makeDefault) => call("store:chooseFolder", !!makeDefault),
    openFolder: () => call("store:openFolder"),
    saveDialog: (options) => call("store:saveDialog", options),
    openDialog: () => call("store:openDialog"),
    // Takes the dropped File objects themselves, so the page cannot name arbitrary paths.
    dropped: (list) => call("store:dropped", Array.from(list, (f) => webUtils.getPathForFile(f))),
    pending: () => call("store:pending"),
    onPending: (callback) => {
      ipcRenderer.on("open:pending", () => callback());
    },
    showItem: (file) => call("store:showItem", file),
    driveLocation: (id) => call("store:driveLocation", id),
    driveFolders: () => call("store:driveFolders"),
    driveMakeFolder: (name) => call("store:driveMakeFolder", name),
    driveUseFolder: (id) => call("store:driveUseFolder", id),
    share: (rid, email) => call("store:share", rid, email),
    list: () => call("store:list"),
    read: (src, rid) => call("store:read", src, rid),
    write: (src, payload) => call("store:write", src, payload),
    driveSaveCreds: (id, secret) => call("store:driveSaveCreds", id, secret),
    driveConnect: () => call("store:driveConnect"),
    driveDisconnect: () => call("store:driveDisconnect"),
  },
});
