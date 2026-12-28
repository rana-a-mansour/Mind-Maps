"use strict";
const { contextBridge, ipcRenderer } = require("electron");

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
  // Saving maps in a folder or in Google Drive.
  store: {
    info: () => call("store:info"),
    setDefault: (kind) => call("store:setDefault", kind),
    chooseFolder: (makeDefault) => call("store:chooseFolder", !!makeDefault),
    openFolder: () => call("store:openFolder"),
    saveDialog: (name) => call("store:saveDialog", name),
    driveUpload: (name, data, folder) => call("store:driveUpload", name, data, folder),
    driveFolders: () => call("store:driveFolders"),
    driveMakeFolder: (name) => call("store:driveMakeFolder", name),
    driveUseFolder: (id) => call("store:driveUseFolder", id),
    share: (rid, email) => call("store:share", rid, email),
    list: (src, root) => call("store:list", src, root || null),
    read: (src, rid) => call("store:read", src, rid),
    write: (src, payload) => call("store:write", src, payload),
    driveSaveCreds: (id, secret) => call("store:driveSaveCreds", id, secret),
    driveConnect: () => call("store:driveConnect"),
    driveDisconnect: () => call("store:driveDisconnect"),
  },
});
