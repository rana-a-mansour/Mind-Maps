"use strict";
const crypto = require("crypto");
const http = require("http");
const { safeName, extOf, DOCS } = require("./files");

const SCOPE = "https://www.googleapis.com/auth/drive.file";
const FOLDER_NAME = "Mind Maps";
const MIME_FOLDER = "application/vnd.google-apps.folder";
const API = "https://www.googleapis.com/drive/v3/files";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";

const b64url = (buf) => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

function multipart(meta, content) {
  const boundary = "mm" + crypto.randomBytes(8).toString("hex");
  const body = Buffer.concat([
    Buffer.from(
      "--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(meta) +
        "\r\n--" + boundary + "\r\nContent-Type: application/octet-stream\r\n\r\n"
    ),
    Buffer.from(content),
    Buffer.from("\r\n--" + boundary + "--"),
  ]);
  return { body, type: "multipart/related; boundary=" + boundary };
}

const page = (msg) =>
  "<!doctype html><meta charset=utf-8><title>Mind Maps</title><body style=\"font-family:sans-serif;padding:48px;text-align:center\"><h2>" +
  msg + "</h2></body>";

// Google Drive for the installed app. Uses the narrow "drive.file" permission: the program can only see the
// files it created itself (inside a folder called "Mind Maps"), never the rest of the user's Drive.
function createDrive({ settings, fetch, openExternal, protect, unprotect }) {
  let access = null;
  let expires = 0;
  const cfg = () => settings.get().drive || {};
  const keep = (patch) => settings.set({ drive: { ...cfg(), ...patch } });
  const status = () => {
    const c = cfg();
    return { hasCreds: !!(c.clientId && c.clientSecret), connected: !!c.refresh, email: c.email || "" };
  };

  async function token() {
    if (access && Date.now() < expires - 30000) return access;
    const c = cfg();
    if (!c.refresh) throw new Error("Google Drive is not connected. Open File, then Storage, and connect it.");
    const r = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: c.clientId,
        client_secret: c.clientSecret,
        refresh_token: unprotect(c.refresh),
        grant_type: "refresh_token",
      }).toString(),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) {
      if (j.error === "invalid_grant") {
        keep({ refresh: "" });
        throw new Error("Google Drive access has expired. Connect it again in File, then Storage.");
      }
      throw new Error(j.error_description || j.error || "Could not sign in to Google Drive.");
    }
    access = j.access_token;
    expires = Date.now() + (j.expires_in || 3600) * 1000;
    return access;
  }

  async function api(url, opts = {}, retry = true) {
    const t = await token();
    const r = await fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: "Bearer " + t } });
    if (r.status === 401 && retry) {
      access = null;
      return api(url, opts, false);
    }
    return r;
  }

  async function json(r) {
    if (r.ok) return r.json();
    let msg = "";
    try {
      const j = await r.json();
      msg = (j.error && (j.error.message || j.error)) || "";
    } catch (e) {
      msg = "";
    }
    const err = new Error(String(msg || "Google Drive error " + r.status));
    err.status = r.status;
    throw err;
  }

  function saveCreds(clientId, clientSecret) {
    keep({ clientId: String(clientId || "").trim(), clientSecret: String(clientSecret || "").trim(), refresh: "", email: "", folderId: "" });
    access = null;
    return status();
  }

  async function connect() {
    const c = cfg();
    if (!(c.clientId && c.clientSecret)) throw new Error("Enter the Google client ID and client secret first.");
    const verifier = b64url(crypto.randomBytes(48));
    const challenge = b64url(crypto.createHash("sha256").update(verifier).digest());
    const state = b64url(crypto.randomBytes(16));
    let redirect = "";
    const code = await new Promise((resolve, reject) => {
      let timer = null;
      const srv = http.createServer((req, res) => {
        const u = new URL(req.url, "http://127.0.0.1");
        if (u.pathname !== "/") {
          res.writeHead(404);
          res.end();
          return;
        }
        const ok = u.searchParams.get("state") === state && u.searchParams.get("code");
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(page(ok ? "Connected. You can close this window and go back to Mind Maps." : "The connection was not completed. You can close this window and try again."));
        clearTimeout(timer);
        srv.close();
        if (ok) resolve(u.searchParams.get("code"));
        else reject(new Error(u.searchParams.get("error") || "The connection was cancelled."));
      });
      timer = setTimeout(() => {
        srv.close();
        reject(new Error("Google did not answer in time. Try again."));
      }, 180000);
      srv.on("error", (e) => {
        clearTimeout(timer);
        reject(e);
      });
      srv.listen(0, "127.0.0.1", () => {
        redirect = "http://127.0.0.1:" + srv.address().port;
        const q = new URLSearchParams({
          client_id: c.clientId,
          redirect_uri: redirect,
          response_type: "code",
          scope: SCOPE,
          code_challenge: challenge,
          code_challenge_method: "S256",
          access_type: "offline",
          prompt: "select_account consent",
          state,
        });
        openExternal("https://accounts.google.com/o/oauth2/v2/auth?" + q.toString());
      });
    });
    const r = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: c.clientId,
        client_secret: c.clientSecret,
        redirect_uri: redirect,
        grant_type: "authorization_code",
        code_verifier: verifier,
      }).toString(),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.refresh_token) throw new Error(j.error_description || j.error || "Google did not give access.");
    access = j.access_token || null;
    expires = Date.now() + (j.expires_in || 3600) * 1000;
    keep({ refresh: protect(j.refresh_token), folderId: "", email: "" });
    try {
      const a = await json(await api("https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)"));
      keep({ email: (a.user && (a.user.emailAddress || a.user.displayName)) || "" });
    } catch (e) {
      /* the name is only for display */
    }
    return status();
  }

  function disconnect() {
    keep({ refresh: "", email: "", folderId: "" });
    access = null;
    return status();
  }

  async function ensureFolder() {
    const c = cfg();
    if (c.folderId) {
      const r = await api(API + "/" + encodeURIComponent(c.folderId) + "?fields=id,trashed");
      if (r.ok) {
        const j = await r.json();
        if (!j.trashed) return c.folderId;
      }
    }
    const q = "name='" + FOLDER_NAME + "' and mimeType='" + MIME_FOLDER + "' and trashed=false";
    const found = await json(await api(API + "?" + new URLSearchParams({ q, fields: "files(id)", pageSize: "1" }).toString()));
    let id = found.files && found.files[0] && found.files[0].id;
    if (!id) {
      const created = await json(
        await api(API + "?fields=id", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: FOLDER_NAME, mimeType: MIME_FOLDER }),
        })
      );
      id = created.id;
    }
    keep({ folderId: id });
    return id;
  }

  const fileUrl = (id) => API + "/" + encodeURIComponent(id);
  const bare = (name) => name.replace(/\.[^.]+$/, "");

  async function list() {
    const q = "mimeType!='" + MIME_FOLDER + "' and trashed=false";
    const j = await json(
      await api(API + "?" + new URLSearchParams({ q, fields: "files(id,name,modifiedTime,version)", orderBy: "modifiedTime desc", pageSize: "200" }).toString())
    );
    return (j.files || [])
      .filter((x) => DOCS.includes(extOf(x.name)))
      .map((x) => ({ rid: x.id, name: extOf(x.name) === "mindmap" ? bare(x.name) : x.name, t: Date.parse(x.modifiedTime) || 0, rev: String(x.version) }));
  }

  async function read(id) {
    const m = await json(await api(fileUrl(id) + "?fields=id,name,version,modifiedTime,trashed"));
    if (m.trashed) throw new Error("This map is in the Google Drive trash.");
    const r = await api(fileUrl(id) + "?alt=media");
    if (!r.ok) await json(r);
    return { data: new Uint8Array(await r.arrayBuffer()), rev: String(m.version), ext: extOf(m.name), own: true, name: bare(m.name), t: Date.parse(m.modifiedTime) || 0 };
  }

  // Edits go into the same Drive file: its name, folder and format stay as they are.
  async function write({ rid, name, data, rev, folder }) {
    let meta = {};
    if (rid) {
      const mr = await api(fileUrl(rid) + "?fields=id,version,modifiedTime,trashed");
      if (mr.status === 404) throw new Error("The file is no longer in Google Drive. Use Save As.");
      const m = await json(mr);
      if (m.trashed) throw new Error("The file is in the Google Drive trash. Use Save As.");
      if (rev && String(m.version) !== String(rev)) return { conflict: true, remote: { t: Date.parse(m.modifiedTime) || 0 } };
    } else {
      const ext = extOf(name);
      meta = { name: safeName(name.slice(0, -(ext.length + 1))) + "." + ext, parents: [folder || (await ensureFolder())] };
    }
    const mp = multipart(meta, data);
    const url = (rid ? UPLOAD + "/" + encodeURIComponent(rid) : UPLOAD) + "?uploadType=multipart&fields=id,version,modifiedTime";
    const j = await json(await api(url, { method: rid ? "PATCH" : "POST", headers: { "Content-Type": mp.type }, body: mp.body }));
    return { rid: j.id, rev: String(j.version), t: Date.parse(j.modifiedTime) || 0 };
  }

  // The full folder path of a file, for Properties.
  async function location(id) {
    let m = await json(await api(fileUrl(id) + "?fields=name,parents,webViewLink"));
    const link = m.webViewLink || "";
    const parts = [m.name];
    for (let i = 0; i < 12 && m.parents && m.parents[0]; i++) {
      const r = await api(fileUrl(m.parents[0]) + "?fields=name,parents");
      if (!r.ok) break; // "My Drive" itself is outside what this program may see
      m = await r.json();
      if (m.name !== "My Drive") parts.unshift(m.name);
    }
    return { path: ["Google Drive", "My Drive", ...parts].join("/"), link };
  }

  // Adds an editor (when an email is given) and returns the file's link.
  async function share(id, email) {
    const url = API + "/" + encodeURIComponent(id);
    if (email) {
      await json(
        await api(url + "/permissions?sendNotificationEmail=true", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "user", role: "writer", emailAddress: String(email) }),
        })
      );
    }
    return (await json(await api(url + "?fields=webViewLink"))).webViewLink;
  }

  async function folders() {
    const q = "mimeType='" + MIME_FOLDER + "' and trashed=false";
    const j = await json(await api(API + "?" + new URLSearchParams({ q, fields: "files(id,name)", pageSize: "100" }).toString()));
    return j.files || [];
  }

  // Reuses a folder of the same name, otherwise creates it.
  async function makeFolder(name) {
    const found = (await folders()).find((f) => f.name === name);
    if (found) return found.id;
    const made = await json(
      await api(API + "?fields=id", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: String(name), mimeType: MIME_FOLDER }),
      })
    );
    return made.id;
  }

  const useFolder = (id) => {
    keep({ folderId: id });
    return true;
  };

  return { folders, makeFolder, useFolder, share, status, saveCreds, connect, disconnect, list, read, write, location };
}

module.exports = { createDrive };
