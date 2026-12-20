
const SYNC_STATUS = {
  syncing: { text: 'Synchronisiere...', offline: false, color: '' },
  online: { text: 'Online', offline: false, color: '' },
  offline: { text: 'Offline/Fehler', offline: true, color: '' },
  demo: { text: 'Demo-Modus', offline: false, color: '#f59e0b' }
};

function setSyncStatus(kind) {
  const status = SYNC_STATUS[kind];
  const statusDot = document.getElementById('statusDot');
  const statusText = document.getElementById('statusText');
  if (statusDot) {
    statusDot.className = status.offline ? 'status-dot offline' : 'status-dot';
    statusDot.style.background = status.color;
  }
  if (statusText) statusText.textContent = status.text;
}

async function persistTransaction(txn, items) {
  appState.transactions.unshift(txn);
  if (Array.isArray(items) && items.length > 0) {
    appState.items.unshift(...items);
  }
  try {
    if (!appState.config.isDemo) saveCache();
    renderApp();
  } catch (e) {
    console.error('Lokales Speichern fehlgeschlagen:', e);
    return { success: false, error: e.message };
  }

  if (appState.config.isDemo || !appState.config.scriptUrl) {
    return { success: true };
  }

  try {
    const res = await callBackend('saveTransaction', {
      transaction: txn,
      items: items
    });
    if (!res.success) throw new Error(res.error || 'Serverfehler beim Speichern');
    setSyncStatus('online');
    return { success: true };
  } catch (e) {
    console.error('Backend Save Error:', e);
    setSyncStatus('offline');
    showToast('Konnte nicht mit Google Sheets synchronisieren: ' + e.message);
    return { success: false, error: e.message };
  }
}

async function callBackend(action, payload) {
  const url = appState.config.scriptUrl;
  const token = appState.config.secretToken;

  if (!url) {
    throw new Error('Google Apps Script URL ist noch nicht konfiguriert.');
  }

  const response = await fetch(url, {
    method: 'POST',
    mode: 'cors',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8' // text/plain verhindert störende CORS-Preflights bei Google Apps Script
    },
    body: JSON.stringify({
      token: token,
      action: action,
      ...payload
    }),
    redirect: 'follow'
  });

  const responseText = await response.text();
  let data;
  try {
    data = JSON.parse(responseText);
  } catch (err) {
    console.error('Ungültige Server-Antwort:', responseText);
    throw new Error('Ungültige Antwort vom Server (Google Apps Script). Bitte prüfe, ob die Web-App aktuell bereitgestellt ist.');
  }
  return data;
}
