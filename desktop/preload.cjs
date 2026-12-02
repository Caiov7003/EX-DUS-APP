// Ponte mínima e segura entre a página e o processo principal.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('exodusDesktop', {
  platform: process.platform,
  googleSignIn: () => ipcRenderer.invoke('exodus:google-sign-in'),
  pickAudioFiles: () => ipcRenderer.invoke('exodus:pick-files'),
  pickAudioFolder: () => ipcRenderer.invoke('exodus:pick-folder')
});
