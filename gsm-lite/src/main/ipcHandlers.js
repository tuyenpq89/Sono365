const { shell } = require('electron');
const cm    = require('./connection/connectionManager');
const at    = require('./connection/atEngine');
const sms   = require('./services/smsHandler');
const drive = require('./services/driveSync');
const account = require('./services/accountQuery');

// Driver info stored on Google Drive — user uploads once, everyone benefits
const DRIVER_LINKS = {
  ch340:    { name: 'CH340 / CH341 (most USB modems)', url: 'https://www.wch-ic.com/downloads/CH341SER_EXE.html' },
  prolific: { name: 'Prolific PL2303',                 url: 'https://www.prolific.com.tw/US/ShowProduct.aspx?p_id=225&pcid=41' },
  huawei:   { name: 'Huawei Mobile Broadband',         url: 'https://consumer.huawei.com/en/support/' },
  quectel:  { name: 'Quectel USB Driver',              url: 'https://www.quectel.com/download-zone/' },
};
// Drive folder ID where user stores driver files (optional)
let driverDriveFolderId = null;

let simCache = {};
let mainWin  = null;

function emit(ch, data) {
  if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send(ch, data);
}

module.exports = function register(ipcMain, store, mainWindow) {
  mainWin = mainWindow;

  // ── COM ────────────────────────────────────────────
  ipcMain.handle('com:list', async () => {
    try { return await at.listPorts(); }
    catch { return []; }
  });

  ipcMain.handle('com:connect', async (_, portPath) => {
    try {
      await cm.connect(portPath);
      store.set('lastPort', portPath);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });

  ipcMain.handle('com:disconnect', async () => {
    await cm.disconnect();
    return { ok: true };
  });

  // ── AT Terminal ───────────────────────────────────
  ipcMain.handle('at:send', async (_, cmd) => {
    try {
      const response = await at.send(cmd.trim(), 10000);
      return { ok: true, response };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });

  // ── SMS ───────────────────────────────────────────
  ipcMain.handle('sms:send', async (_, number, text) => {
    try {
      await sms.sendSMS(number, text);
      const rec = { direction: 'out', number, content: text,
                    timestamp: new Date().toISOString(), status: 'sent' };
      store.set('sms', [...(store.get('sms') || []), rec]);
      drive.logSMS(rec).catch(() => {});
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });

  ipcMain.handle('sms:list', async () => {
    try {
      const modemSMS = await sms.listSMS();
      return { ok: true, modem: modemSMS, local: store.get('sms') || [] };
    } catch {
      return { ok: false, modem: [], local: store.get('sms') || [] };
    }
  });

  ipcMain.handle('sms:delete', async (_, idx) => {
    try { await sms.deleteSMS(idx); return { ok: true }; }
    catch (e) { return { ok: false, error: e.message }; }
  });

  // ── Call ──────────────────────────────────────────
  let callStart = null;

  ipcMain.handle('call:dial', async (_, number) => {
    try {
      await at.send(`ATD${number};`, 5000);
      callStart = Date.now();
      return { ok: true };
    } catch (e) { return { ok: false, error: e.message }; }
  });

  ipcMain.handle('call:answer', async () => {
    try {
      await at.send('ATA', 5000);
      callStart = Date.now();
      return { ok: true };
    } catch (e) { return { ok: false, error: e.message }; }
  });

  ipcMain.handle('call:hangup', async () => {
    try {
      const duration = callStart ? Math.round((Date.now() - callStart) / 1000) : 0;
      callStart = null;
      await at.send('ATH', 3000);
      return { ok: true, duration };
    } catch (e) { return { ok: false, error: e.message }; }
  });

  // ── USSD ──────────────────────────────────────────
  ipcMain.handle('ussd:send', async (_, code) => {
    return new Promise((resolve) => {
      const tid = setTimeout(() => {
        at.removeListener('ussd:raw', h);
        resolve({ ok: false, error: 'Timeout 15 giây' });
      }, 15000);

      const h = (text) => { clearTimeout(tid); resolve({ ok: true, response: text }); };
      at.once('ussd:raw', h);

      at.send(`AT+CUSD=1,"${code}",15`, 15000).catch((e) => {
        clearTimeout(tid);
        at.removeListener('ussd:raw', h);
        resolve({ ok: false, error: e.message });
      });
    });
  });

  // ── SIM ───────────────────────────────────────────
  ipcMain.handle('sim:info',    () => ({ ok: true, info: simCache }));
  ipcMain.handle('sim:refresh', async () => {
    account.stopAutoQuery();
    account.setSimType('unknown');
    simCache = { ...simCache, balance: '', expiry: '', charges: '', simType: 'unknown' };
    emit('sim:updated', simCache);
    account.startAutoQuery();
    return { ok: true };
  });

  // ── Drive ─────────────────────────────────────────
  ipcMain.handle('drive:auth',   async () => drive.auth());
  ipcMain.handle('drive:status', () => drive.getStatus());

  // ── Drivers ───────────────────────────────────────
  ipcMain.handle('driver:list',     () => DRIVER_LINKS);
  ipcMain.handle('driver:open-url', (_, key) => {
    const link = DRIVER_LINKS[key];
    if (link) shell.openExternal(link.url);
  });
  ipcMain.handle('driver:open-drive-folder', () => {
    const fid = store.get('driverDriveFolderId');
    if (fid) shell.openExternal(`https://drive.google.com/drive/folders/${fid}`);
  });
  ipcMain.handle('driver:set-drive-folder', (_, folderId) => {
    store.set('driverDriveFolderId', folderId);
    driverDriveFolderId = folderId;
    return { ok: true };
  });

  // ── ConnectionManager events → renderer ───────────
  cm.on('reconnecting', ({ attempt, delay }) => {
    emit('com:status', { state: 'reconnecting', attempt, delay });
  });

  cm.on('reconnected', () => {
    emit('com:status', { state: 'connected' });
  });

  cm.on('signal:update', ({ signal, signalPct }) => {
    simCache = { ...simCache, signal, signalPct };
    emit('sim:updated', simCache);
  });

  cm.on('sim:info', (info) => {
    simCache = { ...simCache, ...info };
    emit('sim:updated', simCache);
  });

  cm.on('sim:removed', () => {
    // Clear only SIM-specific fields; keep modem fields (IMEI, signal)
    simCache = {
      ...simCache,
      phoneNumber: '', iccid: '', simType: 'unknown',
      balance: '', expiry: '', charges: '', lastQueried: null,
    };
    emit('sim:removed', {});
    emit('sim:updated', simCache);
  });

  cm.on('sim:inserted', () => {
    emit('sim:inserted', {});
  });

  cm.on('sim:kit', () => {
    simCache = { ...simCache, simType: 'kit', balance: '', expiry: '' };
    emit('sim:updated', simCache);
  });

  // ── AT engine unsolicited events ──────────────────
  at.on('call:ring',    ()    => emit('call:ring', {}));
  at.on('com:status',   (s)   => emit('com:status', { state: s }));
  at.on('ussd:raw',     (txt) => emit('ussd:response', { text: txt }));

  at.on('sms:newindex', async (index) => {
    try {
      const all = await sms.listSMS();
      const msg = all.find(m => m.index === index);
      if (!msg) return;
      store.set('sms', [...(store.get('sms') || []), msg]);
      drive.logSMS(msg).catch(() => {});
      emit('sms:received', msg);
    } catch {}
  });

  // ── Account query callback ─────────────────────────
  account.setCallback((data) => {
    simCache = { ...simCache, ...data };
    emit('sim:updated', simCache);
  });
};
