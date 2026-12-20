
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

const QUEUE_KEY = 'wg_kasse_queue_v1';
let flushPromise = null;
let seqCounter = 0;

function nextSeq() {
  seqCounter += 1;
  return Date.now() * 1000 + (seqCounter % 1000);
}

function loadQueue() {
  try {
    const q = JSON.parse(localStorage.getItem(QUEUE_KEY));
    return Array.isArray(q) ? q : [];
  } catch (e) {
    return [];
  }
}

function saveQueue(queue) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
}

function enqueueCreate(txn, items) {
  const all = loadQueue();
  const previous = all.find(op => op.type === 'create' && op.txn.id === txn.id);
  const queue = all.filter(op => op !== previous && !(op.type === 'create' && op.txn.id === txn.id));
  queue.push({ type: 'create', txn: txn, items: items || [], attempted: !!(previous && previous.attempted), seq: nextSeq() });
  saveQueue(queue);
}

function enqueueDelete(id) {
  const queue = loadQueue();
  const pending = queue.find(op => op.type === 'create' && op.txn.id === id);
  const rest = queue.filter(op => !((op.type === 'create' && op.txn.id === id) || (op.type === 'delete' && op.id === id)));
  if (!pending || pending.attempted) rest.push({ type: 'delete', id: id, seq: nextSeq() });
  saveQueue(rest);
}

function isPending(id) {
  return loadQueue().some(op => (op.type === 'create' ? op.txn.id : op.id) === id);
}

async function sendQueuedOps() {
  for (;;) {
    const queue = loadQueue();
    if (queue.length === 0) return { success: true };
    const op = queue[0];
    try {
      if (op.type === 'create') {
        op.attempted = true;
        saveQueue(queue);
      }
      const res = op.type === 'create'
        ? await callBackend('saveTransaction', { transaction: withPayerKey(op.txn), items: op.items.map(withPayerKey) })
        : await callBackend('deleteTransaction', { id: op.id });
      if (!res || !res.success) throw new Error((res && res.error) || 'Serverfehler beim Speichern');
    } catch (e) {
      return { success: false, error: e.message };
    }
    saveQueue(loadQueue().filter(q => q.seq !== op.seq));
  }
}

function flushQueue() {
  if (!flushPromise) {
    flushPromise = (async () => {
      try {
        let res;
        do {
          res = await sendQueuedOps();
        } while (res.success && loadQueue().length > 0);
        return res;
      } finally {
        flushPromise = null;
      }
    })();
  }
  return flushPromise;
}

function mergePending(serverTransactions, serverItems) {
  const queue = loadQueue();
  const deleted = new Set(queue.filter(op => op.type === 'delete').map(op => op.id));
  const seen = new Set();
  const transactions = serverTransactions.filter(t => {
    if (deleted.has(t.id) || seen.has(t.id)) return false;
    seen.add(t.id);
    return true;
  });
  const items = serverItems.filter(it => !deleted.has(it.transactionId));
  queue.filter(op => op.type === 'create' && !seen.has(op.txn.id)).reverse().forEach(op => {
    transactions.unshift(op.txn);
    items.unshift(...op.items);
  });
  return { transactions, items };
}

function applyServerData(res) {
  const merged = mergePending(res.transactions || [], res.items || []);
  appState.transactions = merged.transactions.map(withPayerKey);
  appState.items = merged.items.map(withPayerKey);
  appState.balance = calculateBalanceLocally(appState.transactions);
}

async function persistTransaction(txn, items) {
  appState.transactions = appState.transactions.filter(t => t.id !== txn.id);
  appState.transactions.unshift(txn);
  if (Array.isArray(items) && items.length > 0) {
    appState.items = appState.items.filter(it => it.transactionId !== txn.id);
    appState.items.unshift(...items);
  }
  const queued = !appState.config.isDemo && !!appState.config.scriptUrl;
  try {
    if (!appState.config.isDemo) {
      if (queued) enqueueCreate(txn, items);
      saveCache();
    }
    renderApp();
  } catch (e) {
    console.error('Lokales Speichern fehlgeschlagen:', e);
    return { success: false, error: e.message };
  }

  if (!queued) return { success: true };

  const res = await flushQueue();
  renderApp();
  if (!res.success) {
    console.error('Backend Save Error:', res.error);
    setSyncStatus('offline');
    showToast('Konnte nicht mit Google Sheets synchronisieren: ' + res.error);
    return { success: false, error: res.error };
  }
  setSyncStatus('online');
  return { success: true };
}

async function deleteTransaction(id) {
  appState.transactions = appState.transactions.filter(t => t.id !== id);
  appState.items = appState.items.filter(it => it.transactionId !== id);
  const queued = !appState.config.isDemo && !!appState.config.scriptUrl;
  if (queued) enqueueDelete(id);
  if (!appState.config.isDemo) saveCache();
  renderApp();
  if (!queued) return { success: true };
  const res = await flushQueue();
  setSyncStatus(res.success ? 'online' : 'offline');
  renderApp();
  return res;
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
