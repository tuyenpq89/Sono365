const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('gsm', {
  listPorts:   ()           => ipcRenderer.invoke('com:list'),
  connect:     (port)       => ipcRenderer.invoke('com:connect', port),
  disconnect:  ()           => ipcRenderer.invoke('com:disconnect'),
  sendAT:      (cmd)        => ipcRenderer.invoke('at:send', cmd),
  sendSMS:     (num, text)  => ipcRenderer.invoke('sms:send', num, text),
  listSMS:     ()           => ipcRenderer.invoke('sms:list'),
  deleteSMS:   (idx)        => ipcRenderer.invoke('sms:delete', idx),
  dial:        (num)        => ipcRenderer.invoke('call:dial', num),
  answer:      ()           => ipcRenderer.invoke('call:answer'),
  hangup:      ()           => ipcRenderer.invoke('call:hangup'),
  sendUSSD:    (code)       => ipcRenderer.invoke('ussd:send', code),
  getSimInfo:  ()           => ipcRenderer.invoke('sim:info'),
  refreshAccount: ()        => ipcRenderer.invoke('sim:refresh'),
  authDrive:   ()           => ipcRenderer.invoke('drive:auth'),
  getDriveStatus: ()        => ipcRenderer.invoke('drive:status'),
  // Drivers
  listDrivers:          ()      => ipcRenderer.invoke('driver:list'),
  openDriverUrl:        (key)   => ipcRenderer.invoke('driver:open-url', key),
  openDriverDrive:      ()      => ipcRenderer.invoke('driver:open-drive-folder'),
  setDriverDriveFolder: (id)    => ipcRenderer.invoke('driver:set-drive-folder', id),

  on:  (ch, cb) => {
    const allowed = [
      'sms:received', 'call:ring', 'com:status',
      'sim:updated', 'sim:removed', 'sim:inserted',
      'ussd:response', 'drive:synced',
    ];
    if (allowed.includes(ch)) ipcRenderer.on(ch, (_, ...a) => cb(...a));
  },
  off: (ch, cb) => ipcRenderer.removeListener(ch, cb),
});
