const { app, BrowserWindow, WebContentsView, Menu, ipcMain, protocol, net, session, dialog, shell } = require('electron');
const { spawn } = require('node:child_process');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { installNationalTrust } = require('./trust.cjs');

const UI_URL = 'monkey://browser/';
const UI_FILES = new Map([['/', 'index.html'], ['/browser.css', 'browser.css'], ['/browser.js', 'browser.js']]);
const WEB_PREFERENCES = { sandbox: true, contextIsolation: true, nodeIntegration: false };
const BROWSER_PARTITION = 'persist:sites';
const TOOLBAR_HEIGHT = 106;
const MAX_TABS = 32;
const GOOGLE = new Map([
  ['google-login', ['Войти в Google', 'https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fmyaccount.google.com%2F']],
  ['google-gmail', ['Gmail', 'https://mail.google.com/']],
  ['google-drive', ['Диск', 'https://drive.google.com/']],
  ['google-docs', ['Документы', 'https://docs.google.com/']],
  ['google-youtube', ['YouTube', 'https://www.youtube.com/']],
]);

// Keep sign-in and service tabs together in a full browser. Never move cookies
// or forward a renderer-provided URL into the companion process.
function openGoogle(action) {
  const [, url] = GOOGLE.get(action);
  const report = () => dialog.showErrorBox('Monkey Browser', 'Не удалось открыть сервис Google.');
  if (!app.isPackaged) {
    shell.openExternal(url).catch(report);
    return;
  }
  const executable = path.join(process.resourcesPath, 'Monkey Browser Google.app', 'Contents', 'MacOS', 'MonkeyBrowserGoogle');
  const child = spawn(executable, [url], { detached: true, stdio: 'ignore' });
  child.once('error', report);
  child.unref();
}

// Keep IPv4 available when an IPv6 TCP connection fails during TLS.
const enabledFeatures = app.commandLine.getSwitchValue('enable-features');
app.commandLine.appendSwitch('enable-features', [enabledFeatures, 'HappyEyeballsV3'].filter(Boolean).join(','));
app.enableSandbox();
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => {
  if (!window) return;
  if (window.isMinimized()) window.restore();
  window.focus();
});
protocol.registerSchemesAsPrivileged([
  { scheme: 'monkey', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

let window;
let activeTab;
let nextId = 1;
const tabs = [];

function isWebURL(value) {
  try {
    return ['https:', 'http:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function addressToURL(input) {
  const value = input.trim();
  if (!value || value.length > 8192) return null;
  if (/^https?:\/\//i.test(value)) return isWebURL(value) ? new URL(value).href : null;
  if (/^(localhost|\[[a-f\d:]+\]|[^\s/:]+\.[^\s/:]+)(:\d+)?([/?#].*)?$/i.test(value)) {
    const url = `https://${value}`;
    return isWebURL(url) ? new URL(url).href : null;
  }
  if (/^[a-z][a-z\d+.-]*:/i.test(value)) return null;
  return `https://www.google.com/search?q=${encodeURIComponent(value)}`;
}

function publishState() {
  if (!window || window.isDestroyed()) return;
  const contents = activeTab?.view?.webContents;
  window.webContents.send('browser:state', {
    active: activeTab?.id,
    address: activeTab?.address || '',
    back: contents?.navigationHistory.canGoBack() ?? false,
    forward: contents?.navigationHistory.canGoForward() ?? false,
    loading: activeTab?.loading ?? false,
    error: activeTab?.error,
    tabs: tabs.map(({ id, title, loading }) => ({ id, title, loading })),
  });
}

function focusAddress() {
  if (!window || window.isDestroyed()) return;
  window.webContents.focus();
  window.webContents.send('browser:focus-address');
}

function layoutView() {
  const view = activeTab?.view;
  if (!view || window.isDestroyed()) return;
  const { width, height } = window.getContentBounds();
  view.setBounds({ x: 0, y: TOOLBAR_HEIGHT, width, height: Math.max(0, height - TOOLBAR_HEIGHT) });
}

function showTab(tab, focus = false) {
  const previous = activeTab;
  const previousView = previous?.view;
  if (previousView && window.contentView.children.includes(previousView)) {
    window.contentView.removeChildView(previousView);
  }
  activeTab = tab;
  if (activeTab?.view && !activeTab.error) {
    window.contentView.addChildView(activeTab.view);
    layoutView();
    if (focus) activeTab.view.webContents.focus();
  } else if (focus && !activeTab?.error) {
    focusAddress();
  }
  publishState();
}

function makeTab({ select = true, focus = true } = {}) {
  if (tabs.length >= MAX_TABS) return null;
  const tab = { id: nextId++, title: 'Новая вкладка', address: '', loading: false, error: null, view: null };
  tabs.push(tab);
  if (select) showTab(tab, focus);
  else publishState();
  return tab;
}

function closeTab(tab) {
  const index = tabs.indexOf(tab);
  if (index < 0) return;
  tabs.splice(index, 1);
  if (tab === activeTab) {
    const replacement = tabs[index] || tabs[index - 1];
    if (replacement) showTab(replacement, true);
    else showTab(makeTab({ select: false }), true);
  }
  const contents = tab.view?.webContents;
  if (contents && !contents.isDestroyed()) contents.close({ waitForBeforeUnload: false });
  publishState();
}

function onNavigationFailure(tab, code, description, url) {
  if (code === -3) return;
  tab.address = url || tab.address;
  tab.title = 'Ошибка загрузки';
  tab.error = { code: description, certificate: code <= -200 && code >= -299 };
  tab.loading = false;
  if (tab === activeTab) showTab(tab);
  else publishState();
}

function attachView(tab, options = {}) {
  const view = new WebContentsView({
    ...(options.webContents ? { webContents: options.webContents } : {}),
    webPreferences: {
      ...options.webPreferences,
      ...WEB_PREFERENCES,
      preload: undefined,
      partition: BROWSER_PARTITION,
      webviewTag: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });
  tab.view = view;
  const contents = view.webContents;

  const guardPage = (event, destination) => {
    const url = typeof destination === 'string' ? destination : event.url;
    if (!isWebURL(url) && url !== 'about:blank') event.preventDefault();
  };
  contents.on('will-navigate', guardPage);
  contents.on('will-redirect', guardPage);
  contents.on('will-attach-webview', event => event.preventDefault());
  contents.setWindowOpenHandler(({ url, disposition }) => {
    if ((!isWebURL(url) && url !== 'about:blank') || tabs.length >= MAX_TABS) return { action: 'deny' };
    return {
      action: 'allow',
      createWindow: options => {
        const popup = makeTab({ select: false });
        const popupContents = attachView(popup, options);
        if (disposition !== 'background-tab') showTab(popup, true);
        return popupContents;
      },
    };
  });
  contents.on('close', () => closeTab(tab));
  contents.on('destroyed', () => closeTab(tab));
  contents.on('did-start-navigation', ({ url, isMainFrame }) => {
    if (!isMainFrame) return;
    tab.address = url === 'about:blank' ? '' : url;
    if (tab.error) {
      tab.error = null;
      if (tab === activeTab) showTab(tab);
    }
    publishState();
  });
  contents.on('did-start-loading', () => { tab.loading = true; publishState(); });
  contents.on('did-stop-loading', () => {
    tab.loading = false;
    const title = contents.getTitle();
    if (title && !tab.error) tab.title = title.slice(0, 200);
    publishState();
  });
  contents.on('did-navigate', (_event, url) => {
    if (tab.error) return;
    tab.address = url === 'about:blank' ? '' : url;
    tab.title = new URL(url).hostname || 'Новая вкладка';
    publishState();
  });
  contents.on('did-navigate-in-page', (_event, url, mainFrame) => {
    if (mainFrame) { tab.address = url; publishState(); }
  });
  contents.on('page-title-updated', (_event, title) => {
    if (title && !tab.error) { tab.title = title.slice(0, 200); publishState(); }
  });
  contents.on('did-fail-load', (_event, code, description, url, mainFrame) => {
    if (mainFrame) onNavigationFailure(tab, code, description, url);
  });
  contents.on('render-process-gone', () => onNavigationFailure(tab, -2, 'RENDERER_GONE', tab.address));
  contents.on('context-menu', (_event, params) => showPageMenu(tab, params));
  return contents;
}

function navigate(tab, url) {
  if (!tab || !isWebURL(url)) return;
  const contents = tab.view?.webContents || attachView(tab);
  tab.address = url;
  tab.error = null;
  if (tab === activeTab) showTab(tab, true);
  contents.loadURL(url).catch(() => {}); // did-fail-load renders the error for this navigation.
}

function showPageMenu(tab, params) {
  const contents = tab.view.webContents;
  const navigation = contents.navigationHistory;
  const items = [
    { label: 'Назад', enabled: navigation.canGoBack(), click: () => navigation.goBack() },
    { label: 'Вперёд', enabled: navigation.canGoForward(), click: () => navigation.goForward() },
    { label: 'Обновить', click: () => contents.reload() },
  ];
  if (isWebURL(params.linkURL)) {
    items.unshift({ label: 'Открыть ссылку в новой вкладке', click: () => navigate(makeTab(), params.linkURL) });
  }
  if (params.isEditable) items.push({ type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' });
  else if (params.selectionText) items.push({ type: 'separator' }, { role: 'copy' });
  Menu.buildFromTemplate(items).popup({ window });
}

function browserCommand(action, value) {
  if (GOOGLE.has(action)) return openGoogle(action);
  const web = activeTab?.view?.webContents;
  switch (action) {
    case 'new-tab': makeTab(); break;
    case 'select-tab': {
      const target = tabs.find(tab => tab.id === value);
      if (target) showTab(target, true);
      break;
    }
    case 'close-tab': closeTab(value === undefined ? activeTab : tabs.find(tab => tab.id === value)); break;
    case 'focus-address': focusAddress(); break;
    case 'navigate': if (typeof value === 'string') navigate(activeTab, addressToURL(value)); break;
    case 'back': if (web?.navigationHistory.canGoBack()) web.navigationHistory.goBack(); break;
    case 'forward': if (web?.navigationHistory.canGoForward()) web.navigationHistory.goForward(); break;
    case 'reload': if (activeTab?.error) navigate(activeTab, activeTab.address); else web?.reload(); break;
    case 'stop': web?.stop(); break;
    case 'zoom-in': if (web) web.setZoomLevel(Math.min(5, web.getZoomLevel() + 0.5)); break;
    case 'zoom-out': if (web) web.setZoomLevel(Math.max(-4, web.getZoomLevel() - 0.5)); break;
    case 'zoom-reset': web?.setZoomLevel(0); break;
  }
}

function menuAction(label, accelerator, action) {
  return { label, accelerator, click: () => browserCommand(action) };
}

function createWindow() {
  window = new BrowserWindow({
    width: 1260, height: 840, minWidth: 500, minHeight: 400,
    title: 'Monkey Browser', titleBarStyle: 'hidden', trafficLightPosition: { x: 16, y: 18 },
    backgroundColor: '#121925',
    webPreferences: { ...WEB_PREFERENCES, preload: path.join(__dirname, 'preload.cjs') },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', event => event.preventDefault());
  window.webContents.on('will-redirect', event => event.preventDefault());
  window.on('resize', layoutView);
  window.on('closed', () => {
    for (const tab of tabs.splice(0)) tab.view?.webContents?.close({ waitForBeforeUnload: false });
    activeTab = null;
    window = null;
  });
  makeTab({ focus: false });
  window.webContents.once('did-finish-load', () => { publishState(); focusAddress(); });
  window.loadURL(UI_URL);
}

app.whenReady().then(() => {
  protocol.handle('monkey', request => {
    const url = new URL(request.url);
    const file = url.hostname === 'browser' && !url.port && UI_FILES.get(url.pathname);
    if (!file) return new Response(null, { status: 404 });
    return net.fetch(pathToFileURL(path.join(__dirname, 'ui', file)).href);
  });
  const sites = session.fromPartition(BROWSER_PARTITION);
  sites.setPermissionCheckHandler(() => false);
  sites.setPermissionRequestHandler((_contents, _permission, done) => done(false));
  sites.setDevicePermissionHandler(() => false);
  const verifier = app.isPackaged ? path.join(process.resourcesPath, 'verify-tls') : undefined;
  installNationalTrust(sites, verifier);

  ipcMain.on('browser:command', (event, action, value) => {
    if (window && event.sender === window.webContents && event.senderFrame?.url === UI_URL) {
      browserCommand(action, value);
    }
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'appMenu', label: 'Monkey Browser' },
    { label: 'Файл', submenu: [menuAction('Новая вкладка', 'Cmd+T', 'new-tab'), menuAction('Закрыть вкладку', 'Cmd+W', 'close-tab')] },
    { role: 'editMenu', label: 'Правка' },
    { label: 'Google', submenu: Array.from(GOOGLE, ([action, [label]]) =>
      menuAction(label, action === 'google-login' ? 'Cmd+Alt+G' : undefined, action)) },
    { label: 'Вид', submenu: [
      menuAction('Адресная строка', 'Cmd+L', 'focus-address'), menuAction('Обновить', 'Cmd+R', 'reload'),
      menuAction('Назад', 'Cmd+[', 'back'), menuAction('Вперёд', 'Cmd+]', 'forward'),
      { type: 'separator' }, menuAction('Увеличить', 'Cmd+=', 'zoom-in'),
      menuAction('Уменьшить', 'Cmd+-', 'zoom-out'), menuAction('Исходный размер', 'Cmd+0', 'zoom-reset'),
      { role: 'togglefullscreen' },
    ] },
    { role: 'windowMenu', label: 'Окно' },
  ]));
  createWindow();
  app.on('activate', () => { if (!window) createWindow(); });
}).catch(error => { console.error(error); app.exit(1); });
