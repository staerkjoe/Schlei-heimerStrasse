
function openSettingsModal() {
  const modal = document.getElementById('settingsModal');
  document.getElementById('settingAppUrl').value = appState.config.scriptUrl || '';
  document.getElementById('settingSecret').value = appState.config.secretToken || '';
  document.getElementById('settingUserA').value = appState.config.userA || 'Johannes';
  document.getElementById('settingUserB').value = appState.config.userB || 'David';
  document.getElementById('settingPaypalA').value = appState.config.paypalA || '';
  document.getElementById('settingPaypalB').value = appState.config.paypalB || '';
  document.getElementById('settingDemoToggle').checked = appState.config.isDemo;

  refreshPaypalLabels();
  updateUserSelectors();
  modal.classList.add('open');
}

function closeSettingsModal() {
  const modal = document.getElementById('settingsModal');
  if (modal) modal.classList.remove('open');
}

function handleSaveSettings() {
  const url = document.getElementById('settingAppUrl').value.trim();
  const secret = document.getElementById('settingSecret').value.trim();
  const userA = document.getElementById('settingUserA').value.trim() || 'Johannes';
  const userB = document.getElementById('settingUserB').value.trim() || 'David';
  const activeUser = document.getElementById('settingActiveUser').value;
  const paypalA = normalizePaypalName(document.getElementById('settingPaypalA').value);
  const paypalB = normalizePaypalName(document.getElementById('settingPaypalB').value);
  const isDemo = document.getElementById('settingDemoToggle').checked;

  if (!isDemo && !url) {
    showToast('Demo-Modus aus: Bitte zuerst die Web-App-URL eingeben');
    return;
  }

  const demoChanged = isDemo !== appState.config.isDemo;
  const changedPaypal = {};
  if (paypalA !== normalizePaypalName(appState.config.paypalA)) changedPaypal.paypalA = paypalA;
  if (paypalB !== normalizePaypalName(appState.config.paypalB)) changedPaypal.paypalB = paypalB;

  saveConfig({
    scriptUrl: url,
    secretToken: secret,
    ...renamedUsers(userA, userB),
    paypalA,
    paypalB,
    activeUser: activeUser,
    isDemo: isDemo
  });

  if (demoChanged) swapDataset(isDemo);

  updateUserSelectors();
  initUI();
  renderApp();
  closeSettingsModal();
  showToast('Einstellungen gespeichert');

  if (isDemo) {
    setSyncStatus('demo');
  } else {
    (Object.keys(changedPaypal).length ? saveSharedConfig(changedPaypal) : Promise.resolve(true)).then(saved => {
      if (saved) syncWithBackend();
      else showToast('PayPal-Namen nur auf diesem Gerät gespeichert (Sheet nicht erreichbar)');
    });
  }
}

async function saveSharedConfig(values) {
  try {
    const res = await callBackend('saveConfig', values);
    return !!res.success;
  } catch (err) {
    console.warn('PayPal-Namen nicht im Sheet gespeichert:', err);
    return false;
  }
}

function swapDataset(toDemo) {
  if (toDemo) {
    appState.transactions = [...MOCK_DATA.transactions];
    appState.items = [...MOCK_DATA.items];
    appState.balance = calculateBalanceLocally(appState.transactions);
    return;
  }
  let data = {};
  try {
    data = JSON.parse(localStorage.getItem(STORAGE_KEYS.CACHED_DATA)) || {};
  } catch (e) {
    console.warn('Cache ungültig:', e);
  }
  appState.transactions = (data.transactions || []).filter(t => !String(t.id).startsWith('txn_mock_'));
  appState.items = (data.items || []).filter(i => !String(i.id).startsWith('item_mock_'));
  appState.balance = calculateBalanceLocally(appState.transactions);
}

async function testConnectionAndSync() {
  const btn = document.getElementById('btnTestConnection');
  btn.textContent = 'Verbinde mit Google Apps Script...';
  btn.disabled = true;

  const url = document.getElementById('settingAppUrl').value.trim();
  const secret = document.getElementById('settingSecret').value.trim();

  if (!url) {
    showToast('Bitte Web-App-URL eingeben');
    btn.textContent = '🔄 Verbindung testen & synchronisieren';
    btn.disabled = false;
    return;
  }

  const wasDemo = appState.config.isDemo;
  saveConfig({ scriptUrl: url, secretToken: secret, isDemo: false });
  if (wasDemo) swapDataset(false);
  setSyncStatus('syncing');

  try {
    await flushQueue();
    const res = await callBackend('init', {});
    if (!res.success) throw new Error(res.error || 'Server lehnte Anfrage ab');

    if (res.config) {
      saveConfig({
        ...renamedUsers(res.config.userA || appState.config.userA, res.config.userB || appState.config.userB),
        isDemo: false
      });
    }
    applyServerData(res);
    adoptServerPaypal(res.config);

    saveCache();
    updateUserSelectors();
    initUI();
    renderApp();

    setSyncStatus('online');
    showToast('Erfolgreich mit Google Sheets verbunden! 🚀');
    closeSettingsModal();

  } catch (err) {
    console.error('Verbindungsfehler:', err);
    setSyncStatus('offline');
    showToast('Verbindung fehlgeschlagen: ' + err.message);
  } finally {
    btn.textContent = '🔄 Verbindung testen & synchronisieren';
    btn.disabled = false;
  }
}

async function syncWithBackend() {
  if (appState.config.isDemo) {
    setSyncStatus('demo');
    return;
  }
  try {
    setSyncStatus('syncing');
    await flushQueue();
    const res = await callBackend('init', {});
    if (!res.success) throw new Error(res.error || 'Server lehnte Anfrage ab');
    if (appState.config.isDemo) return;
    applyServerData(res);
    adoptServerPaypal(res.config);
    saveCache();
    renderApp();
    setSyncStatus('online');
  } catch (err) {
    console.warn('Hintergrund-Sync fehlgeschlagen:', err);
    setSyncStatus('offline');
  }
}

function adoptServerPaypal(serverConfig) {
  if (!serverConfig) return;
  const result = {};
  ['paypalA', 'paypalB'].forEach(field => {
    const name = normalizePaypalName(serverConfig[field]);
    if (name) result[field] = name;
  });
  if (Object.keys(result).length) saveConfig(result);
}

function refreshPaypalLabels() {
  const userA = document.getElementById('settingUserA').value.trim() || 'Johannes';
  const userB = document.getElementById('settingUserB').value.trim() || 'David';
  document.getElementById('labelPaypalA').textContent = `PayPal.me von ${userA}`;
  document.getElementById('labelPaypalB').textContent = `PayPal.me von ${userB}`;
}

function refreshActiveUserOptions() {
  const select = document.getElementById('settingActiveUser');
  const userA = document.getElementById('settingUserA').value.trim() || 'Johannes';
  const userB = document.getElementById('settingUserB').value.trim() || 'David';
  setUserOptions(select, userA, userB, select.value || appState.config.activeUser);
  refreshPaypalLabels();
}

function initSettingsListeners() {
  if (appState.config.isDemo) setSyncStatus('demo');
  document.getElementById('settingUserA').addEventListener('input', refreshActiveUserOptions);
  document.getElementById('settingUserB').addEventListener('input', refreshActiveUserOptions);
  document.getElementById('openSettingsBtn').addEventListener('click', openSettingsModal);
  document.getElementById('btnCloseSettings').addEventListener('click', closeSettingsModal);
  document.getElementById('btnSaveSettings').addEventListener('click', handleSaveSettings);
  document.getElementById('btnTestConnection').addEventListener('click', testConnectionAndSync);
  document.getElementById('demoBannerBtn').addEventListener('click', openSettingsModal);
}
