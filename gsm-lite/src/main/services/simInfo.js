const at = require('../connection/atEngine');

async function getSimInfo() {
  const info = {
    phoneNumber: '', iccid: '', imei: '',
    signal: 0, signalPct: 0, carrier: '',
    simType: 'unknown', balance: '', expiry: '', charges: '',
    lastQueried: null
  };

  try {
    // IMEI
    const imeiRes = await at.send('AT+CGSN', 3000);
    const imeiMatch = imeiRes.match(/(\d{15})/);
    if (imeiMatch) info.imei = imeiMatch[1];
  } catch {}

  try {
    // ICCID (SIM serial, starts with 8401 for Mobifone)
    let iccidRes = await at.send('AT+ICCID', 3000);
    if (!iccidRes.match(/8401\d+/)) {
      iccidRes = await at.send('AT+CCID', 3000);
    }
    const iccidMatch = iccidRes.match(/(8401\d{12,})/);
    if (iccidMatch) info.iccid = iccidMatch[1].slice(0, 16);
  } catch {}

  try {
    // Phone number
    const cnumRes = await at.send('AT+CNUM', 3000);
    const cnumMatch = cnumRes.match(/\+CNUM:[^,]*,"([^"]+)"/);
    if (cnumMatch) info.phoneNumber = cnumMatch[1];
  } catch {}

  try {
    // Signal strength AT+CSQ → 0-31, 99=unknown
    const csqRes = await at.send('AT+CSQ', 2000);
    const csqMatch = csqRes.match(/\+CSQ:\s*(\d+)/);
    if (csqMatch) {
      const rssi = parseInt(csqMatch[1]);
      info.signal = rssi;
      if (rssi !== 99 && rssi > 0) {
        info.signalPct = Math.min(100, Math.round((rssi / 31) * 100));
      }
    }
  } catch {}

  try {
    // Carrier / network operator
    const copsRes = await at.send('AT+COPS?', 3000);
    const copsMatch = copsRes.match(/\+COPS:\s*\d+,\d+,"([^"]+)"/);
    if (copsMatch) info.carrier = copsMatch[1];
  } catch {}

  return info;
}

// Parse *101# response (Mobifone prepaid)
// Example: "Tai khoan chinh: 50,000d. Han su dung: 23:59 31/12/2025"
function parseBalance101(ussdText) {
  const result = { simType: 'prepaid', balance: '', expiry: '' };

  // Try to detect KIT
  if (/kit|miễn phí|free/i.test(ussdText)) {
    result.simType = 'kit';
    return result;
  }

  // Balance: grab digits+comma before "d" or "đ" or "dong" or "VND"
  const balMatch = ussdText.match(/([\d,\.]+)\s*[dđ](?:ong)?/i);
  if (balMatch) result.balance = balMatch[1].replace(/\./g, ',') + ' đ';

  // Expiry: HH:MM DD/MM/YYYY or DD/MM/YYYY
  const expiryMatch = ussdText.match(/(\d{1,2}:\d{2})\s+(\d{1,2}\/\d{1,2}\/\d{4})/);
  if (expiryMatch) {
    result.expiry = `${expiryMatch[1]} ${expiryMatch[2]}`;
  } else {
    const dateMatch = ussdText.match(/(\d{1,2}\/\d{1,2}\/\d{4})/);
    if (dateMatch) result.expiry = dateMatch[1];
  }

  return result;
}

// Parse *112# response (Mobifone postpaid)
// Example: "Cuoc phat sinh: -15,000 VND" or "So du: 100,000 VND"
function parseBalance112(ussdText) {
  const result = { simType: 'postpaid', charges: '' };

  // Extract number (possibly negative) before VND
  const chargesMatch = ussdText.match(/(-?[\d,\.]+)\s*VND/i);
  if (chargesMatch) {
    result.charges = chargesMatch[1] + ' VND';
  }

  return result;
}

module.exports = { getSimInfo, parseBalance101, parseBalance112 };
