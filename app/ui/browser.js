const address = document.querySelector('#address');
const tabs = document.querySelector('#tabs');
const tabElements = new Map();
const back = document.querySelector('#back');
const forward = document.querySelector('#forward');
const reload = document.querySelector('#reload');
const home = document.querySelector('#home');
const errorPanel = document.querySelector('#error');
let activeTab;
let currentAddress = '';

function navigate(value) {
  address.value = value;
  address.blur();
  window.browser.command('navigate', value);
}

document.querySelector('#toolbar').addEventListener('submit', event => {
  event.preventDefault();
  navigate(address.value);
});
address.addEventListener('blur', () => { address.value = currentAddress; });
address.addEventListener('keydown', event => {
  if (event.key === 'Escape') { address.value = currentAddress; address.select(); }
});
document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (button?.dataset.action) window.browser.command(button.dataset.action);
  if (button?.dataset.url) navigate(button.dataset.url);
});

function createTab(id) {
  const element = document.createElement('div');
  element.className = 'tab';
  const title = document.createElement('button');
  title.className = 'tab-title';
  title.setAttribute('role', 'tab');
  title.addEventListener('click', () => window.browser.command('select-tab', id));
  const close = document.createElement('button');
  close.className = 'tab-close';
  close.textContent = '×';
  close.setAttribute('aria-label', 'Закрыть вкладку');
  close.addEventListener('click', () => window.browser.command('close-tab', id));
  element.append(title, close);
  tabs.append(element);
  return { element, title };
}

window.browser.onState(state => {
  const editing = document.hasFocus() && document.activeElement === address;
  if (activeTab !== state.active || !editing) address.value = state.address;
  currentAddress = state.address;
  document.querySelector('#insecure').hidden = !state.address.startsWith('http:') || Boolean(state.error);
  back.disabled = !state.back;
  forward.disabled = !state.forward;
  reload.disabled = !state.address;
  reload.dataset.action = state.loading ? 'stop' : 'reload';
  reload.textContent = state.loading ? '×' : '↻';
  reload.title = state.loading ? 'Остановить' : 'Обновить (⌘R)';
  reload.setAttribute('aria-label', reload.title);
  home.hidden = Boolean(state.address || state.error);
  errorPanel.hidden = !state.error;
  if (state.error) {
    document.querySelector('#error-title').textContent = state.error.certificate
      ? 'Не удалось проверить сертификат' : 'Не удалось открыть страницу';
    document.querySelector('#error-description').textContent = state.error.certificate
      ? 'Браузер завершил соединение. Проверьте адрес сайта, дату и время на Mac.'
      : 'Проверьте адрес сайта и подключение к интернету.';
    document.querySelector('#error-code').textContent = state.error.code;
  }

  const live = new Set(state.tabs.map(tab => tab.id));
  for (const [id, { element }] of tabElements) {
    if (!live.has(id)) { element.remove(); tabElements.delete(id); }
  }
  for (const tab of state.tabs) {
    if (!tabElements.has(tab.id)) tabElements.set(tab.id, createTab(tab.id));
    const { element, title } = tabElements.get(tab.id);
    const selected = state.active === tab.id;
    element.dataset.active = String(selected);
    title.setAttribute('aria-selected', String(selected));
    title.textContent = tab.loading ? `⟳ ${tab.title}` : tab.title;
    title.title = tab.title;
    if (selected && activeTab !== state.active) element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  activeTab = state.active;
});
window.browser.onFocusAddress(() => { address.focus(); address.select(); });
