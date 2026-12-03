const { EventEmitter } = require('events');
const at = require('./atEngine');
const { getSimInfo } = require('../services/simInfo');
const account = require('../services/accountQuery');

const BASE_BACKOFF = 2000;
const MAX_BACKOFF  = 30000;
const SIGNAL_POLL_INTERVAL = 10000;

class ConnectionManager extends EventEmitter {
  constructor() {
    super();
    this.lastPort    = null;
    this.lastBaud    = 115200;
    this.connected   = false;
    this.autoRecon   = false;  // only after first successful connect
    this._attempt    = 0;
    this._reconTimer = null;
    this._sigTimer   = null;
    this._wiring();
  }

  // ── Wire AT engine events ──────────────────────────
  _wiring() {
    at.on('com:status', (s) => {
      if (s === 'disconnected') {
        this.connected = false;
        this._stopSignalPoll();
        if (this.autoRecon && this.lastPort) {
          this._scheduleReconnect();
        }
      }
    });

    at.on('error', () => {
      if (this.autoRecon && this.lastPort) this._scheduleReconnect();
    });

    at.on('sim:removed', () => {
      account.stopAutoQuery();
      this.emit('sim:removed');
    });

    at.on('sim:inserted', () => {
      this.emit('sim:inserted');
      setTimeout(() => this._querySimAndAccount(), 1500);
    });
  }

  // ── Public API ─────────────────────────────────────
  async connect(portPath, baud = 115200) {
    clearTimeout(this._reconTimer);
    this._attempt  = 0;
    this.lastPort  = portPath;
    this.lastBaud  = baud;
    this.autoRecon = false;

    await at.connect(portPath, baud);
    await this._initModem();
    this.connected = true;
    this.autoRecon = true;
    this._startSignalPoll();
    await this._querySimAndAccount();
  }

  async disconnect() {
    this.autoRecon = false;
    clearTimeout(this._reconTimer);
    this._stopSignalPoll();
    account.stopAutoQuery();
    await at.close();
    this.connected = false;
  }

  isConnected() { return this.connected; }

  // ── Modem init ─────────────────────────────────────
  async _initModem() {
    const cmds = [
      'ATE0',              // echo off
      'AT+CMGF=0',         // PDU mode
      'AT+CNMI=2,1,0,0,0',// SMS unsolicited
      'AT+CLIP=1',         // caller ID on RING
      'AT+CUSD=1',         // USSD result code
      // SIM status notifications (vendor-specific, ignore errors)
      'AT+QSIMDET=1,1',    // Quectel
      'AT^PORTSEL=1',      // Huawei
    ];
    for (const cmd of cmds) {
      await at.send(cmd, 2000).catch(() => {});
    }
  }

  // ── Auto-reconnect ─────────────────────────────────
  _scheduleReconnect() {
    if (this._reconTimer) return; // already scheduled
    const delay = Math.min(BASE_BACKOFF * Math.pow(2, this._attempt), MAX_BACKOFF);
    this._attempt++;
    this.emit('reconnecting', { attempt: this._attempt, delay });

    this._reconTimer = setTimeout(async () => {
      this._reconTimer = null;
      try {
        await at.connect(this.lastPort, this.lastBaud);
        await this._initModem();
        this.connected = true;
        this._attempt  = 0;
        this._startSignalPoll();
        this.emit('reconnected');
        await this._querySimAndAccount();
      } catch {
        // still can't connect, try again
        if (this.autoRecon) this._scheduleReconnect();
      }
    }, delay);
  }

  // ── Signal polling ─────────────────────────────────
  _startSignalPoll() {
    this._stopSignalPoll();
    this._sigTimer = setInterval(async () => {
      try {
        const res = await at.send('AT+CSQ', 2000);
        const m   = res.match(/\+CSQ:\s*(\d+)/);
        if (!m) return;
        const rssi = parseInt(m[1]);
        const pct  = (rssi !== 99 && rssi > 0)
          ? Math.min(100, Math.round((rssi / 31) * 100)) : 0;
        this.emit('signal:update', { signal: rssi, signalPct: pct });
      } catch {}
    }, SIGNAL_POLL_INTERVAL);
  }

  _stopSignalPoll() {
    if (this._sigTimer) { clearInterval(this._sigTimer); this._sigTimer = null; }
  }

  // ── SIM / Account query ────────────────────────────
  async _querySimAndAccount() {
    try {
      const info = await getSimInfo();
      this.emit('sim:info', info);
      account.setSimType(info.simType || 'unknown');
      if (info.simType !== 'kit') account.startAutoQuery();
      else this.emit('sim:kit');
    } catch {}
  }
}

module.exports = new ConnectionManager();
