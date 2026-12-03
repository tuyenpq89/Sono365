const at = require('../connection/atEngine');
const { parseBalance101, parseBalance112 } = require('./simInfo');

class AccountQuery {
  constructor() {
    this.retryTimer = null;
    this.simType = 'unknown';
    this.onUpdate = null; // callback(accountInfo)
  }

  setCallback(cb) { this.onUpdate = cb; }

  setSimType(type) { this.simType = type; }

  // Start auto-query loop, retries every 7s until data received
  startAutoQuery() {
    this.stopAutoQuery();
    this._doQuery();
  }

  stopAutoQuery() {
    if (this.retryTimer) {
      clearInterval(this.retryTimer);
      this.retryTimer = null;
    }
  }

  async _doQuery() {
    if (this.simType === 'kit') {
      // KIT: no USSD query
      if (this.onUpdate) this.onUpdate({ simType: 'kit', balance: '', expiry: '', charges: '' });
      return;
    }

    const result = await this.query();
    if (result && (result.balance || result.charges)) {
      this.stopAutoQuery(); // Got data, stop retrying
      if (this.onUpdate) this.onUpdate(result);
    } else {
      // No data yet, schedule retry
      if (!this.retryTimer) {
        this.retryTimer = setInterval(() => this._doQuery(), 7000);
      }
    }
  }

  async query() {
    try {
      // Auto-detect: try *101# first (prepaid), if fails try *112#
      if (this.simType === 'unknown' || this.simType === 'prepaid') {
        const result = await this._sendUSSD('*101#');
        if (result) {
          const parsed = parseBalance101(result);
          if (parsed.simType === 'kit') {
            this.simType = 'kit';
            return parsed;
          }
          if (parsed.balance || parsed.expiry) {
            this.simType = 'prepaid';
            return parsed;
          }
        }
      }

      if (this.simType === 'unknown' || this.simType === 'postpaid') {
        const result = await this._sendUSSD('*112#');
        if (result) {
          const parsed = parseBalance112(result);
          if (parsed.charges) {
            this.simType = 'postpaid';
            return parsed;
          }
        }
      }

      return null;
    } catch (err) {
      return null;
    }
  }

  async _sendUSSD(code) {
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        at.removeListener('ussd:raw', handler);
        resolve(null);
      }, 15000);

      const handler = (text) => {
        clearTimeout(timeout);
        resolve(text);
      };

      at.once('ussd:raw', handler);
      at.send(`AT+CUSD=1,"${code}",15`).catch(() => {
        clearTimeout(timeout);
        at.removeListener('ussd:raw', handler);
        resolve(null);
      });
    });
  }
}

module.exports = new AccountQuery();
