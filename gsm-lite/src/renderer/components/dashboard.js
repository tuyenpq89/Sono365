gsm.on('sim:updated', updateDashboard);
gsm.on('sim:removed', clearSimFields);
gsm.on('sim:inserted', () => {
  document.getElementById('query-spinner').classList.remove('hidden');
  document.getElementById('d-balance').textContent = '-- Đang tra cứu...';
});

function updateDashboard(info) {
  if (!info) return;

  // Signal
  const pct = info.signalPct || 0;
  const bars = Math.ceil(pct / 20);
  document.querySelectorAll('.signal-bars .bar').forEach((b, i) => {
    b.classList.toggle('active', i < bars);
  });
  document.getElementById('dash-signal-pct').textContent = pct ? pct + '%' : '--%';
  document.getElementById('dash-carrier').textContent    = info.carrier ? `📶 ${info.carrier}` : '📶 --';

  // SIM fields
  if (info.phoneNumber) setField('d-phone', info.phoneNumber);
  if (info.iccid)       setField('d-iccid', info.iccid);
  if (info.imei)        setField('d-imei',  info.imei);

  // Sim type badge
  const typeMap = { prepaid: '🟢 Trả trước', postpaid: '🔵 Trả sau', kit: '⚪ KIT', unknown: '--' };
  if (info.simType) setField('d-simtype', typeMap[info.simType] || info.simType);

  if (info.simType === 'kit') {
    setField('d-balance', 'KIT — Không tra cứu');
    document.getElementById('d-balance').style.color = '#94a3b8';
    document.getElementById('row-expiry').style.display  = 'none';
    document.getElementById('row-charges').style.display = 'none';
    hideSpinner();
    return;
  }

  if (info.balance) {
    setField('d-balance', info.balance);
    document.getElementById('d-balance').style.color = '#22c55e';
    hideSpinner();
  }
  if (info.expiry) {
    setField('d-expiry', info.expiry);
    document.getElementById('row-expiry').style.display  = 'flex';
    document.getElementById('row-charges').style.display = 'none';
  }
  if (info.charges) {
    setField('d-charges', info.charges);
    document.getElementById('row-charges').style.display = 'flex';
    document.getElementById('row-expiry').style.display  = 'none';
    // Âm → màu cam
    document.getElementById('d-charges').style.color =
      info.charges.startsWith('-') ? '#f59e0b' : '#e2e8f0';
  }
}

// Rút SIM → xóa tất cả trường SIM ngay lập tức
function clearSimFields() {
  ['d-phone', 'd-iccid', 'd-simtype', 'd-balance', 'd-expiry', 'd-charges'].forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.textContent = '--'; el.style.color = ''; }
  });
  hideSpinner();
  document.getElementById('row-expiry').style.display  = 'none';
  document.getElementById('row-charges').style.display = 'none';
  // Flash đỏ
  document.querySelector('.dashboard').style.borderLeft = '3px solid #ef4444';
  setTimeout(() => document.querySelector('.dashboard').style.borderLeft = '', 2000);
}

function setField(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

function showSpinner() { document.getElementById('query-spinner').classList.remove('hidden'); }
function hideSpinner()  { document.getElementById('query-spinner').classList.add('hidden'); }

// Refresh account
document.getElementById('btn-refresh-account').addEventListener('click', async () => {
  showSpinner();
  setField('d-balance', '--');
  setField('d-expiry', '--');
  await gsm.refreshAccount();
});

// Drive status
(async function checkDrive() {
  const s = await gsm.getDriveStatus();
  const el = document.getElementById('drive-status');
  if (s.connected) {
    el.textContent = '🟢 Drive đã kết nối';
    el.style.color  = '#22c55e';
  }
  if (s.queuedItems > 0)
    el.textContent = `🟡 ${s.queuedItems} mục chờ sync`;
})();
