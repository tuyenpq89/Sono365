const iconv = require('iconv-lite');
const at = require('../connection/atEngine');

// Encode text to UCS2 hex string
function toUCS2(text) {
  const buf = iconv.encode(text, 'ucs2');
  // iconv returns little-endian, we need big-endian for GSM
  const be = Buffer.alloc(buf.length);
  for (let i = 0; i < buf.length; i += 2) {
    be[i] = buf[i + 1];
    be[i + 1] = buf[i];
  }
  return be.toString('hex').toUpperCase();
}

// Decode UCS2 hex string to text
function fromUCS2(hex) {
  try {
    const buf = Buffer.from(hex, 'hex');
    // Convert big-endian to little-endian for iconv
    const le = Buffer.alloc(buf.length);
    for (let i = 0; i < buf.length; i += 2) {
      le[i] = buf[i + 1];
      le[i + 1] = buf[i];
    }
    return iconv.decode(le, 'ucs2');
  } catch {
    return hex;
  }
}

// Build PDU for UCS2 SMS (simplified, no SMSC prefix = use default)
function buildPDU(number, text) {
  // Strip + from number
  const num = number.replace(/^\+/, '');
  const isIntl = number.startsWith('+');

  // Phone number in semi-octet format
  const toa = isIntl ? '91' : 'A1'; // 91=international, A1=domestic
  const numHex = encodePhoneNumber(num);
  const numLen = num.length;

  // UCS2 encoded text
  const textHex = toUCS2(text);
  const textLen = textHex.length / 2; // bytes

  // PDU fields
  const smscLen = '00'; // use default SMSC
  const firstOctet = '11'; // SMS-SUBMIT, VP present
  const mr = '00'; // message reference
  const pid = '00'; // protocol id
  const dcs = '08'; // UCS2
  const vp = 'AA'; // validity 1 day

  const pdu = `${smscLen}${firstOctet}${mr}${String(numLen).padStart(2, '0')}${toa}${numHex}${pid}${dcs}${vp}${String(textLen).padStart(2, '0')}${textHex}`;
  return { pdu, pduLen: (pdu.length / 2) - 1 }; // -1 for SMSC octet
}

function encodePhoneNumber(num) {
  // Pad to even length
  const padded = num.length % 2 === 0 ? num : num + 'F';
  let result = '';
  for (let i = 0; i < padded.length; i += 2) {
    result += padded[i + 1] + padded[i];
  }
  return result.toUpperCase();
}

async function sendSMS(number, text) {
  await at.send('AT+CMGF=0'); // PDU mode
  const { pdu, pduLen } = buildPDU(number, text);
  const r1 = await at.send(`AT+CMGS=${pduLen}`, 3000);
  if (!r1.includes('>') && !r1 === '') {
    // Some modems respond with > immediately
  }
  // Send PDU followed by Ctrl+Z (0x1A)
  const response = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('SMS send timeout')), 30000);
    at.port.write(`${pdu}\x1A`, (err) => {
      if (err) { clearTimeout(timeout); reject(err); return; }
    });
    // Listen for +CMGS response
    const handler = (data) => {
      const str = data.toString();
      if (str.includes('+CMGS:') || str.includes('OK')) {
        clearTimeout(timeout);
        at.port.removeListener('data', handler);
        resolve(str);
      } else if (str.includes('ERROR')) {
        clearTimeout(timeout);
        at.port.removeListener('data', handler);
        reject(new Error('SMS send error: ' + str));
      }
    };
    at.port.on('data', handler);
  });
  return response;
}

async function listSMS() {
  await at.send('AT+CMGF=0'); // PDU mode
  const response = await at.send('AT+CMGL=4', 10000); // 4 = all messages
  return parsePDUList(response);
}

function parsePDUList(raw) {
  const messages = [];
  const lines = raw.split('\n').map(l => l.trim());
  for (let i = 0; i < lines.length; i++) {
    const header = lines[i].match(/\+CMGL:\s*(\d+),(\d+),,(\d+)/);
    if (header && lines[i + 1]) {
      const index = parseInt(header[1]);
      const status = parseInt(header[2]); // 0=received unread, 1=received read, 2=sent unsent, 3=sent
      const pdu = lines[i + 1];
      try {
        const msg = parsePDU(pdu, index, status);
        if (msg) messages.push(msg);
      } catch (e) {
        // skip malformed PDU
      }
      i++;
    }
  }
  return messages;
}

function parsePDU(pdu, index, status) {
  if (!pdu || pdu.length < 20) return null;
  let pos = 0;

  // Skip SMSC
  const smscLen = parseInt(pdu.substr(pos, 2), 16) * 2;
  pos += 2 + smscLen;

  const firstOctet = parseInt(pdu.substr(pos, 2), 16);
  pos += 2;
  const isSMS_DELIVER = (firstOctet & 0x03) === 0x00;

  if (!isSMS_DELIVER) return null; // only parse received for now

  // Sender number
  const senderLen = parseInt(pdu.substr(pos, 2), 16);
  pos += 2;
  const senderTOA = pdu.substr(pos, 2);
  pos += 2;
  const senderHexLen = senderLen % 2 === 0 ? senderLen : senderLen + 1;
  const senderHex = pdu.substr(pos, senderHexLen);
  pos += senderHexLen;
  const senderNumber = decodePhoneNumber(senderHex, senderLen, senderTOA);

  pos += 2; // PID
  const dcs = parseInt(pdu.substr(pos, 2), 16);
  pos += 2;

  // Timestamp (7 bytes semi-octet)
  const tsHex = pdu.substr(pos, 14);
  pos += 14;
  const timestamp = decodeSCTS(tsHex);

  const udl = parseInt(pdu.substr(pos, 2), 16);
  pos += 2;

  let content = '';
  const isUCS2 = (dcs & 0x08) !== 0;
  if (isUCS2) {
    content = fromUCS2(pdu.substr(pos, udl * 2));
  } else {
    content = pdu.substr(pos);
  }

  return { index, direction: 'in', number: senderNumber, content, timestamp, status };
}

function decodePhoneNumber(hex, len, toa) {
  let num = '';
  for (let i = 0; i < hex.length; i += 2) {
    num += hex[i + 1] !== 'F' ? hex[i + 1] : '';
    num += hex[i] !== 'F' ? hex[i] : '';
  }
  num = num.slice(0, len);
  return toa === '91' ? '+' + num : num;
}

function decodeSCTS(hex) {
  const swap = (h) => h[1] + h[0];
  const yr = swap(hex.substr(0, 2));
  const mo = swap(hex.substr(2, 2));
  const dy = swap(hex.substr(4, 2));
  const hr = swap(hex.substr(6, 2));
  const mn = swap(hex.substr(8, 2));
  const sc = swap(hex.substr(10, 2));
  return `20${yr}-${mo}-${dy} ${hr}:${mn}:${sc}`;
}

async function deleteSMS(index) {
  return at.send(`AT+CMGD=${index}`);
}

module.exports = { sendSMS, listSMS, deleteSMS };
