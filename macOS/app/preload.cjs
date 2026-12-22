const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('browser', {
  command: (action, value) => ipcRenderer.send('browser:command', action, value),
  onState: listener => ipcRenderer.on('browser:state', (_event, state) => listener(state)),
  onFocusAddress: listener => ipcRenderer.on('browser:focus-address', () => listener()),
});
