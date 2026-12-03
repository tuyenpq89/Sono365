let allMessages = [];
let currentFilter = 'all';

const smsBody = document.getElementById('sms-body');
const charCount = document.getElementById('sms-charcount');

smsBody.addEventListener('input', () => {
  const remaining = 70 - smsBody.value.length;
  charCount.textContent = remaining;
  charCount.style.color = remaining < 10 ? '#ef4444' : remaining < 20 ? '#f59e0b' : '#94a3b8';
});

document.getElementById('btn-send-sms').addEventListener('click', async () => {
  const to = document.getElementById('sms-to').value.trim();
  const body = smsBody.value.trim();
  if (!to || !body) return;

  const btn = document.getElementById('btn-send-sms');
  btn.disabled = true;
  btn.textContent = '⏳ Đang gửi...';

  const result = await gsm.sendSMS(to, body);
  btn.disabled = false;
  btn.textContent = '📤 Gửi SMS';

  if (result.ok) {
    addMessage({ direction: 'out', number: to, content: body, timestamp: new Date().toISOString(), status: 'sent' });
    smsBody.value = '';
    charCount.textContent = '70';
  } else {
    addMessage({ direction: 'out', number: to, content: body, timestamp: new Date().toISOString(), status: 'failed' });
    alert('Gửi thất bại: ' + result.error);
  }
});

document.getElementById('btn-refresh-sms').addEventListener('click', loadSMS);

window.loadSMS = async function() {
  const result = await gsm.listSMS();
  allMessages = [...(result.modem || []), ...(result.local || [])];
  // Deduplicate by content+number+approximate time
  renderSMS();
};

function addMessage(msg) {
  allMessages.unshift(msg);
  renderSMS();
}

function renderSMS() {
  const list = document.getElementById('sms-list');
  const filtered = currentFilter === 'all' ? allMessages
    : allMessages.filter(m => m.direction === currentFilter);

  if (filtered.length === 0) {
    list.innerHTML = '<div class="empty-hint">Không có tin nhắn nào.</div>';
    return;
  }

  list.innerHTML = filtered.map(m => {
    const time = formatTime(m.timestamp);
    const icon = m.direction === 'in' ? '📩' : '📤';
    const statusHtml = m.direction === 'out'
      ? `<div class="msg-status ${m.status}">${m.status === 'sent' ? '✓ Đã gửi' : '✗ Thất bại'}</div>` : '';
    return `
      <div class="msg-item ${m.direction}">
        <div class="msg-header">
          <span class="msg-number">${icon} ${m.number}</span>
          <span class="msg-time">${time}</span>
        </div>
        <div class="msg-preview">${escHtml(m.content)}</div>
        ${statusHtml}
      </div>`;
  }).join('');
}

// Filter buttons
document.querySelectorAll('.filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.filter;
    renderSMS();
  });
});

// New incoming SMS
gsm.on('sms:received', (msg) => {
  addMessage(msg);
  // Flash inbox zone title
  const title = document.querySelector('.zone-inbox .zone-title');
  if (title) {
    title.style.color = '#22c55e';
    setTimeout(() => title.style.color = '', 1500);
  }
});

function formatTime(ts) {
  if (!ts) return '';
  try {
    const d = new Date(ts);
    return `${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')} ${d.getDate()}/${d.getMonth()+1}`;
  } catch { return ts; }
}

function escHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
