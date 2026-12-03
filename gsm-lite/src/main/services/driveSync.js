const { google } = require('googleapis');
const { shell } = require('electron');
const http = require('http');
const url = require('url');
const fs = require('fs');
const path = require('path');

const SCOPES = ['https://www.googleapis.com/auth/drive.file'];
const TOKEN_PATH = path.join(require('os').homedir(), '.gsm-lite-token.json');
const CREDS_PATH = path.join(__dirname, '../../credentials/oauth2.json');

let drive = null;
let rootFolderId = null;
let offlineQueue = [];

async function auth() {
  if (!fs.existsSync(CREDS_PATH)) {
    return { ok: false, error: 'Chưa có file credentials/oauth2.json. Vui lòng tạo OAuth2 credentials từ Google Cloud Console.' };
  }

  const creds = JSON.parse(fs.readFileSync(CREDS_PATH));
  const { client_id, client_secret, redirect_uris } = creds.installed || creds.web;
  const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, 'http://localhost:9999/callback');

  // Try saved token
  if (fs.existsSync(TOKEN_PATH)) {
    try {
      const token = JSON.parse(fs.readFileSync(TOKEN_PATH));
      oAuth2Client.setCredentials(token);
      drive = google.drive({ version: 'v3', auth: oAuth2Client });
      await _ensureRootFolder();
      return { ok: true };
    } catch {}
  }

  // OAuth flow
  const authUrl = oAuth2Client.generateAuthUrl({ access_type: 'offline', scope: SCOPES });
  shell.openExternal(authUrl);

  // Local server to catch callback
  const code = await new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const parsed = url.parse(req.url, true);
      if (parsed.pathname === '/callback' && parsed.query.code) {
        res.end('<h2>✅ Đăng nhập thành công! Bạn có thể đóng tab này.</h2>');
        server.close();
        resolve(parsed.query.code);
      } else {
        res.end('Đang chờ...');
      }
    });
    server.listen(9999);
    setTimeout(() => { server.close(); reject(new Error('OAuth timeout')); }, 120000);
  });

  const { tokens } = await oAuth2Client.getToken(code);
  oAuth2Client.setCredentials(tokens);
  fs.writeFileSync(TOKEN_PATH, JSON.stringify(tokens));

  drive = google.drive({ version: 'v3', auth: oAuth2Client });
  await _ensureRootFolder();
  return { ok: true };
}

async function _ensureRootFolder() {
  const res = await drive.files.list({
    q: "name='GSM-Lite' and mimeType='application/vnd.google-apps.folder' and trashed=false",
    fields: 'files(id,name)',
  });
  if (res.data.files.length > 0) {
    rootFolderId = res.data.files[0].id;
  } else {
    const folder = await drive.files.create({
      resource: { name: 'GSM-Lite', mimeType: 'application/vnd.google-apps.folder' },
      fields: 'id',
    });
    rootFolderId = folder.data.id;
  }
}

async function _ensureSubfolder(name) {
  const res = await drive.files.list({
    q: `name='${name}' and '${rootFolderId}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`,
    fields: 'files(id)',
  });
  if (res.data.files.length > 0) return res.data.files[0].id;
  const folder = await drive.files.create({
    resource: { name, mimeType: 'application/vnd.google-apps.folder', parents: [rootFolderId] },
    fields: 'id',
  });
  return folder.data.id;
}

async function appendRecord(subfolder, filename, record) {
  if (!drive) {
    offlineQueue.push({ subfolder, filename, record });
    return { ok: false, queued: true };
  }
  try {
    const folderId = await _ensureSubfolder(subfolder);
    const res = await drive.files.list({
      q: `name='${filename}' and '${folderId}' in parents and trashed=false`,
      fields: 'files(id)',
    });

    const line = JSON.stringify(record) + '\n';

    if (res.data.files.length > 0) {
      // Append by downloading + re-uploading (Drive doesn't support append natively)
      const fileId = res.data.files[0].id;
      const existing = await drive.files.get({ fileId, alt: 'media' });
      const content = (existing.data || '') + line;
      await drive.files.update({
        fileId,
        media: { mimeType: 'text/plain', body: content },
      });
    } else {
      await drive.files.create({
        resource: { name: filename, parents: [folderId] },
        media: { mimeType: 'text/plain', body: line },
        fields: 'id',
      });
    }

    // Flush offline queue
    if (offlineQueue.length > 0) {
      const q = [...offlineQueue];
      offlineQueue = [];
      for (const item of q) await appendRecord(item.subfolder, item.filename, item.record);
    }

    return { ok: true };
  } catch (err) {
    offlineQueue.push({ subfolder, filename, record });
    return { ok: false, error: err.message, queued: true };
  }
}

function getStatus() {
  return { connected: !!drive, queuedItems: offlineQueue.length };
}

function getTodayFilename() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}.json`;
}

async function logSMS(record) {
  return appendRecord('SMS', getTodayFilename(), record);
}

async function logCall(record) {
  return appendRecord('Calls', getTodayFilename(), record);
}

module.exports = { auth, logSMS, logCall, getStatus };
