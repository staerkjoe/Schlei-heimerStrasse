let reviewSplitEditor = null;

function openReviewModal(parsedData) {
  const modal = document.getElementById('reviewModal');
  const merchantInput = document.getElementById('reviewMerchant');
  const totalInput = document.getElementById('reviewTotal');
  const dateInput = document.getElementById('reviewDate');
  const categoryInput = document.getElementById('reviewCategory');
  const payerInput = document.getElementById('reviewPayer');

  merchantInput.value = parsedData.merchant || 'Einkauf';
  totalInput.value = (Number(parsedData.totalAmount) || 0).toFixed(2);
  dateInput.value = parsedData.date || localDateStr();
  const knownCategory = Array.from(categoryInput.options).some(opt => opt.value === parsedData.category);
  categoryInput.value = knownCategory ? parsedData.category : 'Sonstiges';

  if (parsedData.suggestedPayer && (parsedData.suggestedPayer === appState.config.userA || parsedData.suggestedPayer === appState.config.userB)) {
    payerInput.value = parsedData.suggestedPayer;
  } else {
    payerInput.value = appState.config.activeUser;
  }

  applySplitMethod(reviewSplitEditor, normalizeSuggestedSplit(parsedData.suggestedSplit, parsedData.customParts));

  appState.reviewItems = Array.isArray(parsedData.items) ? [...parsedData.items] : [];
  renderReviewItemsTable();

  modal.classList.add('open');
}

function closeReviewModal() {
  const modal = document.getElementById('reviewModal');
  if (modal) modal.classList.remove('open');
}

function renderReviewItemsTable() {
  const tbody = document.getElementById('reviewItemsTbody');
  if (!tbody) return;

  if (appState.reviewItems.length === 0) {
    tbody.innerHTML = `<tr><td colspan="3" style="text-align: center; color: var(--text-muted); padding: 12px;">Keine Einzelposten vorhanden.</td></tr>`;
    return;
  }

  tbody.innerHTML = appState.reviewItems.map((item, idx) => `
    <tr>
      <td>
        <input type="text" value="${escapeHtml(item.name || '')}" onchange="updateReviewItemName(${idx}, this.value)" placeholder="Artikelname">
      </td>
      <td>
        <input type="number" step="0.01" value="${Number(item.price || 0).toFixed(2)}" onchange="updateReviewItemPrice(${idx}, this.value)" style="text-align: right;">
      </td>
      <td style="text-align: center;">
        <button onclick="removeReviewItem(${idx})" style="background: none; border: none; color: var(--accent-rose); font-size: 16px; cursor: pointer;">✕</button>
      </td>
    </tr>
  `).join('');
}

window.updateReviewItemName = (idx, val) => {
  if (appState.reviewItems[idx]) appState.reviewItems[idx].name = val;
};

window.updateReviewItemPrice = (idx, val) => {
  if (appState.reviewItems[idx]) {
    const oldPrice = Number(appState.reviewItems[idx].price) || 0;
    const newPrice = parseFloat(val) || 0;
    const diff = newPrice - oldPrice;
    appState.reviewItems[idx].price = newPrice;

    adjustReviewTotal(diff);
  }
};

window.removeReviewItem = (idx) => {
  if (idx >= 0 && idx < appState.reviewItems.length) {
    adjustReviewTotal(-(Number(appState.reviewItems[idx].price) || 0));
    appState.reviewItems.splice(idx, 1);
    renderReviewItemsTable();
  }
};

function addReviewItemRow() {
  const newItemPrice = 1.00;
  appState.reviewItems.push({
    name: 'Neuer Artikel',
    price: newItemPrice,
    quantity: 1,
    category: document.getElementById('reviewCategory').value
  });
  adjustReviewTotal(newItemPrice);
  renderReviewItemsTable();
}

function adjustReviewTotal(diff) {
  const totalInput = document.getElementById('reviewTotal');
  const currentTotal = parseFloat(totalInput.value) || 0;
  totalInput.value = Math.max(0, Math.round((currentTotal + diff) * 100) / 100).toFixed(2);
  renderSplitEditor(reviewSplitEditor);
}

async function handleConfirmSaveReview() {
  const merchant = document.getElementById('reviewMerchant').value.trim() || 'Einkauf';
  const total = parseFloat(document.getElementById('reviewTotal').value);
  const date = document.getElementById('reviewDate').value || localDateStr();
  const category = document.getElementById('reviewCategory').value;
  const paidBy = document.getElementById('reviewPayer').value;
  const split = readSplitMethod(reviewSplitEditor);

  if (isNaN(total) || total <= 0) {
    showToast('Bitte gültigen Betrag eingeben');
    return;
  }

  const { shareA, shareB } = computeShares(total, paidBy, split);

  const txnId = 'txn_' + Date.now();
  const txn = {
    id: txnId,
    date: date,
    description: merchant,
    category: category,
    paidBy: paidBy,
    amount: total,
    splitMethod: split,
    shareA: shareA,
    shareB: shareB,
    type: 'EXPENSE',
    createdAt: new Date().toISOString()
  };

  const items = appState.reviewItems.map((it, idx) => ({
    id: `item_${Date.now()}_${idx}`,
    transactionId: txnId,
    name: it.name || merchant,
    quantity: it.quantity || 1,
    price: Number(it.price) || 0,
    assignedTo: 'GEMEINSAM',
    category: it.category || category,
    date: date,
    paidBy: paidBy,
    store: merchant
  }));

  const btn = document.getElementById('btnConfirmSaveReview');
  btn.disabled = true;
  const res = (await persistTransaction(txn, items)) || { success: true };
  btn.disabled = false;
  if (!res.success) {
    showToast(res.error || 'Speichern fehlgeschlagen');
    return;
  }
  closeReviewModal();
  switchTab('tab-saldo');
  showToast('Transaktion erfolgreich gespeichert! 🎉');
}

function initReviewListeners() {
  document.getElementById('btnCloseReview').addEventListener('click', closeReviewModal);
  document.getElementById('btnCancelReview').addEventListener('click', closeReviewModal);
  document.getElementById('btnConfirmSaveReview').addEventListener('click', handleConfirmSaveReview);
  document.getElementById('btnAddReviewItem').addEventListener('click', addReviewItemRow);
  reviewSplitEditor = setupSplitEditor({ select: 'reviewSplit', payer: 'reviewPayer', amount: 'reviewTotal', parts: 'reviewParts' });
}
