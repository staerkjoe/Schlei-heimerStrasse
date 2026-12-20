let reviewSplitEditor = null;

function reviewLineTotal(item) {
  return (Number(item.price) || 0) * (Number(item.quantity) || 1);
}

function reviewItemsSum(items) {
  const sum = items.reduce((acc, it) => acc + reviewLineTotal(it), 0);
  return Math.round(sum * 100) / 100;
}

function buildReviewItems(items, ctx) {
  return items.map((it, idx) => {
    const item = {
      id: `item_${ctx.stamp}_${idx}`,
      transactionId: ctx.txnId,
      name: it.name || ctx.merchant,
      quantity: Number(it.quantity) || 1,
      price: Number(it.price) || 0,
      assignedTo: 'GEMEINSAM',
      category: it.category || ctx.category,
      date: ctx.date,
      paidBy: ctx.paidBy,
      store: ctx.merchant
    };
    if (it.pantryCategory !== undefined) item.pantryCategory = it.pantryCategory;
    return item;
  });
}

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

  appState.reviewItems = Array.isArray(parsedData.items) ? parsedData.items.map(it => ({ ...it })) : [];
  renderReviewItemsTable();

  modal.classList.add('open');
}

function closeReviewModal() {
  const modal = document.getElementById('reviewModal');
  if (modal) modal.classList.remove('open');
  appState.reviewItems = [];
}

function renderReviewItemsTable() {
  const tbody = document.getElementById('reviewItemsTbody');
  if (!tbody) return;
  const headRow = tbody.parentElement && tbody.parentElement.querySelector('thead tr');
  if (headRow) {
    headRow.innerHTML = `
      <th>Artikel</th>
      <th style="width: 48px;">Menge</th>
      <th style="width: 70px;">Preis €</th>
      <th style="width: 30px;"></th>`;
  }

  if (appState.reviewItems.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--text-muted); padding: 12px;">Keine Einzelposten vorhanden.</td></tr>`;
    return;
  }

  tbody.innerHTML = appState.reviewItems.map((item, idx) => `
    <tr>
      <td>
        <input type="text" value="${escapeHtml(item.name || '')}" onchange="updateReviewItemName(${idx}, this.value)" placeholder="Artikelname">
      </td>
      <td>
        <input type="number" min="1" step="1" value="${Number(item.quantity) || 1}" onchange="updateReviewItemQuantity(${idx}, this.value)" style="text-align: center;">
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
  const item = appState.reviewItems[idx];
  if (item) {
    const before = reviewLineTotal(item);
    item.price = parseFloat(val) || 0;
    adjustReviewTotal(reviewLineTotal(item) - before);
  }
};

window.updateReviewItemQuantity = (idx, val) => {
  const item = appState.reviewItems[idx];
  if (item) {
    const before = reviewLineTotal(item);
    const qty = parseInt(val, 10);
    item.quantity = qty > 0 ? qty : 1;
    adjustReviewTotal(reviewLineTotal(item) - before);
    renderReviewItemsTable();
  }
};

window.removeReviewItem = (idx) => {
  if (idx >= 0 && idx < appState.reviewItems.length) {
    adjustReviewTotal(-reviewLineTotal(appState.reviewItems[idx]));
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

  const items = buildReviewItems(appState.reviewItems, { txnId, merchant, category, date, paidBy, stamp: Date.now() });

  const btn = document.getElementById('btnConfirmSaveReview');
  btn.disabled = true;
  const res = (await persistTransaction(txn, items)) || { success: true };
  btn.disabled = false;
  if (!res.success) {
    showToast(res.error || 'Speichern fehlgeschlagen');
    return;
  }
  removeImagePreview();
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
