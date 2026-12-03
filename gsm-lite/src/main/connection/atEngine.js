const { SerialPort } = require('serialport');
const { EventEmitter } = require('events');

class ATEngine extends EventEmitter {
  constructor() {
    super();
    this.port = null;
    this.queue = [];
    this.busy = false;
    this.buffer = '';
    this.currentResolve = null;
    this.currentReject = null;
    this.currentTimeout = null;
  }

  async listPorts() {
    const ports = await SerialPort.list();
    // Filter likely modem ports (USB serial, Prolific, Huawei, ZTE, etc.)
    const modemKeywords = ['usb', 'prolific', 'ch340', 'huawei', 'zte', 'modem', 'wwan', 'at interface'];
    const sorted = ports
      .filter(p => {
        const desc = (p.manufacturer || p.pnpId || p.friendlyName || '').toLowerCase();
        // Include all COM ports on Windows, modem likely ones first
        return true;
      })
      .sort((a, b) => {
        const aScore = this._modemScore(a);
        const bScore = this._modemScore(b);
        return bScore - aScore;
      });
    return sorted;
  }

  _modemScore(port) {
    const text = `${port.manufacturer || ''} ${port.pnpId || ''} ${port.friendlyName || ''}`.toLowerCase();
    const keywords = ['huawei', 'zte', 'quectel', 'simcom', 'modem', 'at interface', 'wwan', 'prolific'];
    return keywords.reduce((score, kw) => text.includes(kw) ? score + 1 : score, 0);
  }

  async connect(portPath, baudRate = 115200) {
    if (this.port && this.port.isOpen) await this.close();

    return new Promise((resolve, reject) => {
      this.port = new SerialPort({ path: portPath, baudRate, autoOpen: false });

      this.port.on('data', (data) => this._onData(data));
      this.port.on('error', (err) => this.emit('error', err));
      this.port.on('close', () => this.emit('com:status', 'disconnected'));

      this.port.open((err) => {
        if (err) return reject(err);
        this.emit('com:status', 'connected');
        resolve(true);
      });
    });
  }

  async close() {
    if (this.port && this.port.isOpen) {
      return new Promise((res) => this.port.close(() => res()));
    }
  }

  _onData(data) {
    this.buffer += data.toString();

    // Check for unsolicited messages
    if (this.buffer.includes('\r\nRING\r\n') || this.buffer.includes('\nRING\n')) {
      this.emit('call:ring');
      this.buffer = this.buffer.replace(/[\r\n]RING[\r\n]/g, '');
    }

    // Incoming SMS notification +CMTI
    const cmtiMatch = this.buffer.match(/\+CMTI:\s*"[^"]+",(\d+)/);
    if (cmtiMatch) {
      this.emit('sms:newindex', parseInt(cmtiMatch[1]));
      this.buffer = this.buffer.replace(/\+CMTI:[^\r\n]+[\r\n]*/g, '');
    }

    // USSD response
    const cusdMatch = this.buffer.match(/\+CUSD:\s*\d+,"([\s\S]*?)",\d+/);
    if (cusdMatch) {
      this.emit('ussd:raw', cusdMatch[1]);
      this.buffer = this.buffer.replace(/\+CUSD:[^\r\n]+[\r\n]*/g, '');
    }

    // SIM removed — multi-vendor: Huawei ^SIMST:0, Quectel +QSIMSTAT:x,0, standard +CPIN: NOT READY
    if (/\+CPIN:\s*(NOT READY|NOT INSERTED|SIM FAILURE)|\^SIMST:\s*0|\+QSIMSTAT:\s*\d,0/i.test(this.buffer)) {
      this.emit('sim:removed');
      this.buffer = this.buffer.replace(/[^\r\n]*(CPIN|SIMST|QSIMSTAT)[^\r\n]*/g, '');
    }

    // SIM inserted / ready again
    if (/\+CPIN:\s*READY|\^SIMST:\s*1|\+QSIMSTAT:\s*\d,1/i.test(this.buffer)) {
      this.emit('sim:inserted');
      this.buffer = this.buffer.replace(/[^\r\n]*(CPIN|SIMST|QSIMSTAT)[^\r\n]*/g, '');
    }

    // Check if current command got response
    if (this.currentResolve) {
      const terminal = /OK[\r\n]|ERROR[\r\n]|\+CME ERROR|\+CMS ERROR|NO CARRIER/.test(this.buffer);
      if (terminal) {
        clearTimeout(this.currentTimeout);
        const response = this.buffer.trim();
        this.buffer = '';
        const resolve = this.currentResolve;
        this.currentResolve = null;
        this.currentReject = null;
        this.busy = false;
        resolve(response);
        this._next();
      }
    }
  }

  send(command, timeout = 5000) {
    return new Promise((resolve, reject) => {
      this.queue.push({ command, resolve, reject, timeout });
      if (!this.busy) this._next();
    });
  }

  _next() {
    if (this.queue.length === 0 || this.busy) return;
    const { command, resolve, reject, timeout } = this.queue.shift();
    this.busy = true;
    this.buffer = '';
    this.currentResolve = resolve;
    this.currentReject = reject;

    this.currentTimeout = setTimeout(() => {
      this.busy = false;
      this.currentResolve = null;
      this.currentReject = null;
      this.buffer = '';
      reject(new Error(`Timeout: ${command}`));
      this._next();
    }, timeout);

    this.port.write(`${command}\r\n`, (err) => {
      if (err) {
        clearTimeout(this.currentTimeout);
        this.busy = false;
        reject(err);
        this._next();
      }
    });
  }
}

module.exports = new ATEngine();
