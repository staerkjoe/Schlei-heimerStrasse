
async function persistTransaction(txn, items) {
  // 1. Sofort lokal hinzufügen für verzögerungsfreie UX
  appState.transactions.unshift(txn);
  if (Array.isArray(items) && items.length > 0) {
    appState.items.unshift(...items);
  }
  saveCache();
  renderApp();

  // 2. An Backend senden falls konfiguriert
  if (!appState.config.isDemo && appState.config.scriptUrl) {
    try {
      const res = await callBackend('saveTransaction', {
        transaction: txn,
        items: items
      });
      if (!res.success) throw new Error(res.error || 'Serverfehler beim Speichern');
    } catch (e) {
      console.error('Backend Save Error:', e);
      showToast('Konnte nicht mit Google Sheets synchronisieren: ' + e.message);
    }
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
