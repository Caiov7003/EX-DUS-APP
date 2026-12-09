// Processo principal do EXÔDUS para Windows (Electron). A interface é a mesma do
// app Android: www/ é servido localmente e carregado numa janela.
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const {
  app, BrowserWindow, dialog, ipcMain, nativeTheme, net, protocol, shell
} = require('electron');
const lib = require('./lib.cjs');

const PORT = 47831;
const www = app.isPackaged ? path.join(process.resourcesPath, 'www') : path.join(__dirname, '..', 'www');

// Teclas de mídia e controles do Windows usam a MediaSession da página.
app.commandLine.appendSwitch('enable-features', 'HardwareMediaKeyHandling,MediaSessionService');
protocol.registerSchemesAsPrivileged([{
  scheme: lib.SCHEME,
  privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, bypassCSP: true }
}]);
nativeTheme.themeSource = 'dark';

if (!app.requestSingleInstanceLock()) app.quit();

let window = null;

function oauthConfig() {
  let file = {};
  try {
    file = JSON.parse(fs.readFileSync(path.join(__dirname, 'oauth.json'), 'utf8'));
  } catch {
    // sem arquivo: usa as variáveis de ambiente (modo de desenvolvimento)
  }
  // Espaço ou quebra de linha colados junto do segredo fazem o Google recusar.
  const clean = value => (typeof value === 'string' ? value.trim() : value);
  return {
    clientId: clean(process.env.EXODUS_GOOGLE_CLIENT_ID || file.clientId),
    clientSecret: clean(process.env.EXODUS_GOOGLE_CLIENT_SECRET || file.clientSecret)
  };
}

function registerIpc() {
  ipcMain.handle('exodus:google-sign-in', () =>
    lib.googleSignIn({ ...oauthConfig(), openBrowser: url => shell.openExternal(url) }));

  // Sem etiquetas lidas, a pasta do arquivo faz o papel de álbum.
  const toTracks = files => files.map(file => ({
    url: lib.toFileUrl(file),
    name: path.basename(file),
    album: path.basename(path.dirname(file))
  }));

  ipcMain.handle('exodus:pick-files', async () => {
    const { filePaths } = await dialog.showOpenDialog(window, {
      title: 'Escolher músicas',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Áudio', extensions: lib.AUDIO_EXTENSIONS }]
    });
    return { tracks: toTracks(filePaths.filter(lib.isAudioPath)) };
  });

  ipcMain.handle('exodus:pick-folder', async () => {
    const { filePaths } = await dialog.showOpenDialog(window, {
      title: 'Escolher pasta de músicas',
      properties: ['openDirectory']
    });
    return { tracks: filePaths[0] ? toTracks(lib.scanFolder(filePaths[0])) : [] };
  });
}

function registerFileProtocol() {
  // Só entrega arquivos de áudio; o Range (avançar/voltar na faixa) segue junto.
  protocol.handle(lib.SCHEME, request => {
    const file = lib.fromFileUrl(request.url);
    if (!file || !lib.isAudioPath(file)) return new Response('', { status: 403 });
    return net.fetch(pathToFileURL(file).toString(), {
      headers: request.headers,
      bypassCustomProtocolHandlers: true
    });
  });
}

async function createWindow() {
  const port = await lib.listen(lib.createStaticServer(www), PORT);
  const mica = lib.supportsMica(process.platform, os.release());
  window = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 420,
    minHeight: 640,
    // Windows 11: janela com Mica (translúcida). Nas demais versões, fundo escuro sólido.
    ...(mica ? { backgroundMaterial: 'mica', backgroundColor: '#00000000' } : { backgroundColor: '#0D0D0D' }),
    title: 'EXÔDUS',
    icon: path.join(__dirname, 'build', 'icon.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      autoplayPolicy: 'no-user-gesture-required',
      backgroundThrottling: false // o áudio e os temporizadores seguem com a janela minimizada
    }
  });
  window.removeMenu();
  if (mica) {
    window.webContents.on('did-finish-load', () => {
      window?.webContents.executeJavaScript("document.documentElement.classList.add('native-translucent')").catch(() => {});
    });
  }
  window.loadURL(`http://127.0.0.1:${port}/index.html`);

  // Links externos (Audius, termos) abrem no navegador, nunca dentro do app.
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`http://127.0.0.1:${port}/`)) event.preventDefault();
  });
  window.on('closed', () => { window = null; });
}

app.on('second-instance', () => {
  if (!window) return;
  if (window.isMinimized()) window.restore();
  window.focus();
});

app.whenReady().then(() => {
  registerIpc();
  registerFileProtocol();
  return createWindow();
});

app.on('window-all-closed', () => app.quit());
