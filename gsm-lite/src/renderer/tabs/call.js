let callTimer = null;
let callSeconds = 0;
let callLogs = [];

const btnDial   = document.getElementById('btn-dial');
const btnHangup = document.getElementById('btn-hangup');
const statusBox = document.getElementById('call-status-box');
const statusTxt = document.getElementById('call-status-text');
const timerEl   = document.getElementById('call-timer');
const ringPopup = document.getElementById('ring-popup');

btnDial.addEventListener('click', async () => {
  const number = document.getElementById('call-number').value.trim();
  if (!number) return;
  const result = await gsm.dial(number);
  if (result.ok) {
    startCallUI('Đang đổ chuông...', number, 'out');
  } else {
    alert('Lỗi: ' + result.error);
  }
});

btnHangup.addEventListener('click', async () => {
  const result = await gsm.hangup();
  endCallUI(result.duration || 0);
});

document.getElementById('btn-answer').addEventListener('click', async () => {
  ringPopup.classList.add('hidden');
  const result = await gsm.answer();
  if (result.ok) {
    startCallUI('Đang nghe...', document.getElementById('ring-number').textContent, 'in');
  }
});

document.getElementById('btn-reject').addEventListener('click', async () => {
  ringPopup.classList.add('hidden');
  await gsm.hangup();
  logCall(document.getElementById('ring-number').textContent, 'in', 0, 'missed');
});

gsm.on('call:ring', (data) => {
  const number = (data && data.number) || 'Số ẩn';
  document.getElementById('ring-number').textContent = number;
  ringPopup.classList.remove('hidden');
  // Auto-dismiss after 30s
  setTimeout(() => ringPopup.classList.add('hidden'), 30000);
});

function startCallUI(label, number, dir) {
  callSeconds = 0;
  statusBox.classList.remove('hidden');
  statusTxt.textContent = label;
  timerEl.textContent = '00:00';
  btnDial.disabled = true;
  btnHangup.disabled = false;
  if (callTimer) clearInterval(callTimer);
  callTimer = setInterval(() => {
    callSeconds++;
    timerEl.textContent = formatDuration(callSeconds);
    if (callSeconds > 3) statusTxt.textContent = dir === 'out' ? '📞 Đang nghe...' : '📞 Đang nghe...';
  }, 1000);
}

function endCallUI(duration) {
  clearInterval(callTimer);
  callTimer = null;
  statusBox.classList.add('hidden');
  btnDial.disabled = false;
  btnHangup.disabled = true;
  timerEl.textContent = '00:00';
}

function logCall(number, dir, duration, status) {
  const record = { number, direction: dir, duration, status, timestamp: new Date().toISOString() };
  callLogs.unshift(record);
  renderCallLog();
}

function renderCallLog() {
  const list = document.getElementById('call-list');
  if (callLogs.length === 0) {
    list.innerHTML = '<div class="empty-hint">Chưa có lịch sử cuộc gọi.</div>';
    return;
  }
  list.innerHTML = callLogs.map(c => {
    const icon = c.direction === 'in' ? (c.status === 'missed' ? '📵' : '📲') : '📞';
    const color = c.status === 'missed' ? '#ef4444' : (c.direction === 'in' ? '#22c55e' : '#4f8ef7');
    return `
      <div class="msg-item ${c.direction}">
        <div class="msg-header">
          <span class="msg-number" style="color:${color}">${icon} ${c.number}</span>
          <span class="msg-time">${formatTime(c.timestamp)}</span>
        </div>
        <div class="msg-preview">${c.status === 'missed' ? 'Nhỡ' : formatDuration(c.duration)}</div>
      </div>`;
  }).join('');
}

function formatDuration(s) {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m.toString().padStart(2,'0')}:${sec.toString().padStart(2,'0')}`;
}

function formatTime(ts) {
  if (!ts) return '';
  try {
    const d = new Date(ts);
    return `${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')} ${d.getDate()}/${d.getMonth()+1}`;
  } catch { return ts; }
}
