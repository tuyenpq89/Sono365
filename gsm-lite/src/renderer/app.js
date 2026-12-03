// ── State ─────────────────────────────────────────
let activePort = null;
let portDataMap = {}; // path → { signal, simNumber, carrier }
let allPorts    = []; // last known port list

// ── Port Rows ──────────────────────────────────────
async function loadPorts() {
  allPorts = await gsm.listPorts();
  renderPortRows(allPorts);
  document.getElementById('driver-hint').classList.toggle('hidden', allPorts.length > 0);
}

function renderPortRows(ports) {
  const container = document.getElementById('port-rows');
  if (ports.length === 0) {
    container.innerHTML = '<div class="port-empty">Không tìm thấy cổng COM — kiểm tra kết nối modem.</div>';
    return;
  }
  container.innerHTML = ports.map(buildPortRowHtml).join('');
  container.querySelectorAll('.btn-port-action').forEach(btn => {
    btn.addEventListener('click', () => {
      const path = btn.dataset.path;
      if (activePort === path) {
        doDisconnect();
      } else {
        doConnect(path, btn);
      }
    });
  });
}

function buildPortRowHtml(p) {
  const data = portDataMap[p.path] || {};
  const isActive = activePort === p.path;
  const isRecon  = isActive && data.reconnecting;
  const rowCls   = isActive ? (isRecon ? 'reconnecting' : 'active') : '';
  const statusTx = isActive ? (isRecon ? `🔄 Kết nối lại... (${data.attempt || 0})` : '🟢 Đã kết nối') : '⭕ --';
  const statusCls = isActive ? (isRecon ? 're' : 'ok') : '';
  const btnTx    = isActive ? '🔴 Ngắt' : '🔌 Kết nối';
  const btnCls   = isActive ? 'btn-disconnect-sm' : 'btn-connect-sm';
  const desc     = p.manufacturer || p.friendlyName || p.pnpId || '--';

  return `
  <div class="port-row ${rowCls}" data-path="${p.path}">
    <span class="pc pc-path">${p.path}</span>
    <span class="pc pc-desc" title="${desc}">${desc}</span>
    <span class="pc pc-signal">${data.signal || '--'}</span>
    <span class="pc pc-sim">${data.simNumber || '--'}</span>
    <span class="pc pc-carrier">${data.carrier || '--'}</span>
    <span class="pc pc-status ${statusCls}">${statusTx}</span>
    <span class="pc pc-btn">
      <button class="${btnCls} btn-port-action" data-path="${p.path}"${isRecon ? ' disabled' : ''}>${btnTx}</button>
    </span>
  </div>`;
}

function refreshActiveRow() {
  if (!activePort) return;
  const p = allPorts.find(x => x.path === activePort) || { path: activePort };
  const container = document.getElementById('port-rows');
  const existing  = container.querySelector(`.port-row[data-path="${activePort}"]`);
  if (!existing) return;
  const newRow = document.createElement('div');
  newRow.innerHTML = buildPortRowHtml(p);
  const rowEl = newRow.firstElementChild;
  existing.replaceWith(rowEl);
  rowEl.querySelector('.btn-port-action')?.addEventListener('click', () => {
    if (activePort === rowEl.dataset.path) doDisconnect(); else doConnect(rowEl.dataset.path);
  });
}

// ── Connect / Disconnect ───────────────────────────
async function doConnect(path, btn) {
  if (btn) { btn.textContent = '⏳...'; btn.disabled = true; }
  const result = await gsm.connect(path);
  if (result.ok) {
    activePort = path;
    portDataMap[path] = portDataMap[path] || {};
    setAppStatus('connected');
    refreshActiveRow();
    setTimeout(() => window.loadSMS && window.loadSMS(), 1200);
  } else {
    if (btn) { btn.textContent = '🔌 Kết nối'; btn.disabled = false; }
    alert('Lỗi kết nối: ' + result.error);
    document.getElementById('driver-hint').classList.remove('hidden');
  }
}

async function doDisconnect() {
  await gsm.disconnect();
  activePort = null;
  setAppStatus('disconnected');
  renderPortRows(allPorts);
}

// ── App Status Badge ───────────────────────────────
function setAppStatus(state, detail) {
  const el = document.getElementById('app-status');
  if (state === 'connected') {
    el.textContent = '🟢 Đã kết nối';
    el.className   = 'app-status connected';
  } else if (state === 'reconnecting') {
    const sec = detail ? Math.round(detail.delay / 1000) : '?';
    el.textContent = `🔄 Kết nối lại... ${sec}s`;
    el.className   = 'app-status reconnecting';
  } else {
    el.textContent = '⭕ Chưa kết nối';
    el.className   = 'app-status disconnected';
  }
}

// ── COM events from main process ───────────────────
gsm.on('com:status', s => {
  if (s.state === 'reconnected' || s.state === 'connected') {
    activePort = s.port || activePort;
    setAppStatus('connected');
    portDataMap[activePort] = portDataMap[activePort] || {};
    delete portDataMap[activePort].reconnecting;
    refreshActiveRow();
  } else if (s.state === 'reconnecting') {
    if (activePort) {
      portDataMap[activePort] = portDataMap[activePort] || {};
      portDataMap[activePort].reconnecting = true;
      portDataMap[activePort].attempt = s.attempt;
    }
    setAppStatus('reconnecting', s);
    refreshActiveRow();
  } else if (s.state === 'disconnected') {
    setAppStatus('disconnected');
    refreshActiveRow();
  }
});

gsm.on('sim:updated', info => {
  if (!activePort || !info) return;
  portDataMap[activePort] = portDataMap[activePort] || {};
  if (info.signalPct) portDataMap[activePort].signal  = info.signalPct + '%';
  if (info.phoneNumber) portDataMap[activePort].simNumber = info.phoneNumber;
  if (info.carrier)   portDataMap[activePort].carrier = info.carrier;
  refreshActiveRow();
});

gsm.on('signal:update', ({ pct }) => {
  if (!activePort) return;
  portDataMap[activePort] = portDataMap[activePort] || {};
  portDataMap[activePort].signal = pct + '%';
  refreshActiveRow();
});

gsm.on('sim:removed', () => {
  if (!activePort) return;
  portDataMap[activePort] = { ...portDataMap[activePort], simNumber: null, carrier: null };
  refreshActiveRow();
});

// ── GSM Control buttons ────────────────────────────
document.querySelectorAll('.gsm-ctrl-btn').forEach(btn => {
  btn.addEventListener('click', async () => {
    const cmd    = btn.dataset.at;
    const output = document.getElementById('gsm-ctrl-output');
    output.style.color = '';
    output.textContent = `> ${cmd}`;
    btn.disabled = true;
    const result = await gsm.sendAT(cmd);
    btn.disabled = false;
    if (result.ok) {
      output.textContent = result.response || 'OK';
    } else {
      output.textContent = 'ERR: ' + result.error;
      output.style.color = '#f87171';
    }
  });
});

// ── Drive ──────────────────────────────────────────
(async function checkDrive() {
  const s  = await gsm.getDriveStatus();
  const el = document.getElementById('drive-status-mini');
  if (s.connected) {
    el.textContent = '☁ Drive ✓';
    el.classList.add('ok');
  } else if (s.queuedItems > 0) {
    el.textContent = `☁ ${s.queuedItems} chờ`;
  }
})();

document.getElementById('btn-drive-auth-mini').addEventListener('click', async () => {
  const el = document.getElementById('drive-status-mini');
  el.textContent = '⏳ Đang đăng nhập...';
  const result = await gsm.authDrive();
  el.textContent = result.ok ? '☁ Drive ✓' : '☁ Lỗi';
  if (result.ok) el.classList.add('ok');
});

// ── Refresh port list ──────────────────────────────
document.getElementById('btn-refresh-ports').addEventListener('click', loadPorts);

// ── Driver hint buttons ────────────────────────────
document.querySelectorAll('.driver-btn').forEach(btn => {
  btn.addEventListener('click', () => gsm.openDriverUrl(btn.dataset.key));
});
document.getElementById('btn-driver-drive').addEventListener('click', () => gsm.openDriverDrive());

// ── SIM events visual flash ────────────────────────
gsm.on('sim:removed', () => {
  const el = document.getElementById('app-status');
  el.style.boxShadow = '0 0 0 2px #ef4444';
  setTimeout(() => el.style.boxShadow = '', 2500);
});
gsm.on('sim:inserted', () => {
  const el = document.getElementById('app-status');
  el.style.boxShadow = '0 0 0 2px #22c55e';
  setTimeout(() => el.style.boxShadow = '', 2500);
});

// ── Init ───────────────────────────────────────────
loadPorts();
