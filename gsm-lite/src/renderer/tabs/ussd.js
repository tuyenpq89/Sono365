let ussdHistory = [];

const ussdInput = document.getElementById('ussd-input');
const ussdOutput = document.getElementById('ussd-output');

document.getElementById('btn-send-ussd').addEventListener('click', sendUSSD);
ussdInput.addEventListener('keydown', e => { if (e.key === 'Enter') sendUSSD(); });

// Quick buttons
document.querySelectorAll('.quick-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    ussdInput.value = btn.dataset.code;
    sendUSSD();
  });
});

async function sendUSSD() {
  const code = ussdInput.value.trim();
  if (!code) return;

  ussdOutput.innerHTML = '<span style="color:#94a3b8">⏳ Đang gửi lệnh USSD... (tối đa 15s)</span>';

  const result = await gsm.sendUSSD(code);

  if (result.ok) {
    ussdOutput.textContent = result.response;
    addHistory(code, result.response);
  } else {
    ussdOutput.innerHTML = `<span style="color:#ef4444">❌ Lỗi: ${result.error}</span>`;
  }
}

// USSD response also comes via event (async from modem)
gsm.on('ussd:response', ({ text }) => {
  ussdOutput.textContent = text;
});

function addHistory(code, response) {
  ussdHistory.unshift({ code, response, time: new Date() });
  if (ussdHistory.length > 20) ussdHistory.pop();
  renderHistory();
}

function renderHistory() {
  const el = document.getElementById('ussd-history');
  el.innerHTML = ussdHistory.map((h, i) => `
    <div class="ussd-hist-item" onclick="document.getElementById('ussd-input').value='${h.code}'">
      <span>${h.code}</span>
      <span style="font-size:10px;color:#64748b">${h.time.toLocaleTimeString('vi-VN')}</span>
    </div>
  `).join('');
}
