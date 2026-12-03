const termOutput = document.getElementById('terminal-output');
const termInput  = document.getElementById('terminal-input');
let cmdHistory = [];
let historyIdx = -1;

function termLog(text, type = 'resp') {
  const line = document.createElement('div');
  line.className = `terminal-line ${type}`;
  line.textContent = text;
  termOutput.appendChild(line);
  termOutput.scrollTop = termOutput.scrollHeight;
}

termLog('GSM Lite Terminal — kết nối modem để bắt đầu', 'info');
termLog('Gõ lệnh AT và nhấn Enter hoặc nút Gửi', 'info');

async function sendAT() {
  const cmd = termInput.value.trim();
  if (!cmd) return;

  cmdHistory.unshift(cmd);
  if (cmdHistory.length > 50) cmdHistory.pop();
  historyIdx = -1;

  termLog(`> ${cmd}`, 'cmd');
  termInput.value = '';

  const result = await gsm.sendAT(cmd);
  if (result.ok) {
    result.response.split('\n')
      .map(l => l.trim())
      .filter(l => l)
      .forEach(l => termLog(l, l.includes('ERROR') ? 'err' : 'resp'));
  } else {
    termLog('ERROR: ' + result.error, 'err');
  }
}

document.getElementById('btn-send-at').addEventListener('click', sendAT);
termInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') { sendAT(); return; }
  if (e.key === 'ArrowUp') {
    historyIdx = Math.min(historyIdx + 1, cmdHistory.length - 1);
    termInput.value = cmdHistory[historyIdx] || '';
    e.preventDefault();
  }
  if (e.key === 'ArrowDown') {
    historyIdx = Math.max(historyIdx - 1, -1);
    termInput.value = historyIdx >= 0 ? cmdHistory[historyIdx] : '';
    e.preventDefault();
  }
});

document.getElementById('btn-clear-terminal').addEventListener('click', () => {
  termOutput.innerHTML = '';
  termLog('Terminal đã được xóa.', 'info');
});

// Preset buttons
document.querySelectorAll('.preset-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    termInput.value = btn.dataset.cmd;
    termInput.focus();
    sendAT();
  });
});

// AT responses streamed from main
gsm.on('at:response', ({ cmd, response }) => {
  termLog(`> ${cmd}`, 'cmd');
  if (response) termLog(response, 'resp');
});
