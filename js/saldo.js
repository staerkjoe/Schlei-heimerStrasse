
function calculateBalanceLocally(transactions) {
  let netBalance = 0; // > 0: userB schuldet userA; < 0: userA schuldet userB

  transactions.forEach(t => {
    const payer = payerKey(t.paidBy);
    if (!payer) return;
    if (t.type === 'SETTLEMENT') {
      const amount = Number(t.amount) || 0;
      netBalance += payer === 'A' ? amount : -amount;
    } else {
      const { shareA, shareB } = storedShares(t);
      netBalance += payer === 'A' ? shareB : -shareA;
    }
  });

  return {
    netAmount: Math.round(netBalance * 100) / 100,
    userA: appState.config.userA,
    userB: appState.config.userB
  };
}
function renderSaldo() {
  appState.balance = calculateBalanceLocally(appState.transactions);

  const net = appState.balance.netAmount;
  const userA = appState.config.userA;
  const userB = appState.config.userB;
  const activeKey = appState.config.activeUser;

  const amountEl = document.getElementById('saldoAmount');
  const subtextEl = document.getElementById('saldoSubtext');
  const badgeEl = document.getElementById('saldoBadge');

  if (!amountEl || !subtextEl) return;

  // Perspektive je nach aktivem Nutzer:
  // net > 0 bedeutet: userB schuldet userA
  // net < 0 bedeutet: userA schuldet userB
  if (Math.abs(net) < 0.01) {
    amountEl.textContent = '0,00 €';
    amountEl.className = 'saldo-amount saldo-zero';
    subtextEl.textContent = 'Ihr seid aktuell quitt! 🎉';
    badgeEl.textContent = 'Ausgeglichen';
    badgeEl.style.background = 'rgba(255, 255, 255, 0.1)';
    badgeEl.style.color = '#fff';
  } else if (activeKey === 'A') {
    if (net > 0) {
      amountEl.textContent = `+${formatEuro(net)}`;
      amountEl.className = 'saldo-amount saldo-positive';
      subtextEl.textContent = `${userB} schuldet dir Geld`;
      badgeEl.textContent = 'Guthaben';
      badgeEl.style.background = 'var(--accent-green-bg)';
      badgeEl.style.color = 'var(--accent-green)';
    } else {
      amountEl.textContent = `-${formatEuro(Math.abs(net))}`;
      amountEl.className = 'saldo-amount saldo-negative';
      subtextEl.textContent = `Du schuldest ${userB} Geld`;
      badgeEl.textContent = 'Schulden';
      badgeEl.style.background = 'var(--accent-rose-bg)';
      badgeEl.style.color = 'var(--accent-rose)';
    }
  } else {
    // aktiver Nutzer ist userB
    if (net < 0) {
      amountEl.textContent = `+${formatEuro(Math.abs(net))}`;
      amountEl.className = 'saldo-amount saldo-positive';
      subtextEl.textContent = `${userA} schuldet dir Geld`;
      badgeEl.textContent = 'Guthaben';
      badgeEl.style.background = 'var(--accent-green-bg)';
      badgeEl.style.color = 'var(--accent-green)';
    } else {
      amountEl.textContent = `-${formatEuro(net)}`;
      amountEl.className = 'saldo-amount saldo-negative';
      subtextEl.textContent = `Du schuldest ${userA} Geld`;
      badgeEl.textContent = 'Schulden';
      badgeEl.style.background = 'var(--accent-rose-bg)';
      badgeEl.style.color = 'var(--accent-rose)';
    }
  }

  // Monats-Statistik auf Saldo-Card
  const thisMonthTxs = filterByTimeframe(appState.transactions, 'this_month');
  let monthlyTotal = 0;
  let myShareTotal = 0;

  thisMonthTxs.forEach(t => {
    if (t.type !== 'SETTLEMENT') {
      const { shareA, shareB } = storedShares(t);
      monthlyTotal += Number(t.amount) || 0;
      myShareTotal += activeKey === 'A' ? shareA : shareB;
    }
  });

  const mTotalEl = document.getElementById('monthlyTotalStat');
  const mShareEl = document.getElementById('monthlyMyShareStat');
  if (mTotalEl) mTotalEl.textContent = formatEuro(monthlyTotal);
  if (mShareEl) mShareEl.textContent = formatEuro(myShareTotal);
}

function renderTransactions() {
  const listEl = document.getElementById('transactionList');
  const badgeEl = document.getElementById('txnCountBadge');
  if (!listEl) return;

  const txs = appState.transactions;
  if (badgeEl) badgeEl.textContent = `${txs.length} Einträge`;

  if (txs.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">🧾</div>
        <p>Noch keine Ausgaben erfasst.<br>Scanne deinen ersten Kassenbon im Tab <strong>Erfassen</strong>!</p>
      </div>
    `;
    return;
  }

  const pendingIds = new Set(loadQueue().filter(op => op.type === 'create').map(op => op.txn.id));
  listEl.innerHTML = txs.map(t => {
    const isSettlement = t.type === 'SETTLEMENT';
    const icon = isSettlement ? '🤝' : getCategoryEmoji(t.category);
    const dateFormatted = formatDatePretty(t.date);
    const amountFormatted = formatEuro(t.amount);

    return `
      <div class="txn-card" data-txn-id="${escapeHtml(t.id)}">
        <div class="txn-left">
          <div class="txn-icon ${isSettlement ? 'settlement' : ''}">${icon}</div>
          <div class="txn-info">
            <div class="txn-title">${escapeHtml(t.description || 'Einkauf')}${pendingIds.has(t.id) ? ' <span class="txn-pending" style="font-size:11px;color:#f59e0b;font-weight:600;">⏳ ausstehend</span>' : ''}</div>
            <div class="txn-meta">
              <span>${dateFormatted}</span>
              <span>•</span>
              <span class="txn-tag">${escapeHtml(userName(t.paidBy))}</span>
            </div>
          </div>
        </div>
        <div class="txn-right">
          <div class="txn-amount ${isSettlement ? 'saldo-positive' : ''}">${isSettlement ? '' : ''}${amountFormatted}</div>
          <div class="txn-share">${isSettlement ? 'Ausgleich' : escapeHtml(getSplitShortLabel(t.splitMethod, t.paidBy))}</div>
        </div>
      </div>
    `;
  }).join('');
}

function normalizePaypalName(input) {
  let value = String(input == null ? '' : input).trim();
  const url = value.match(/paypal\.me\/([^/?#\s]+)/i);
  if (url) value = url[1];
  value = value.replace(/[^A-Za-z0-9]/g, '');
  return value;
}

function buildPaypalLink(name, amount) {
  const clean = normalizePaypalName(name);
  const value = Number(amount);
  if (!clean || !isFinite(value) || value <= 0) return null;
  return `https://paypal.me/${clean}/${value.toFixed(2)}EUR`;
}

function paypalNameOf(key) {
  return normalizePaypalName(key === 'A' ? appState.config.paypalA : appState.config.paypalB);
}

function updatePaypalSection() {
  const section = document.getElementById('settlePaypal');
  if (!section) return;
  const net = appState.balance.netAmount;
  const debtor = net < 0 ? 'A' : 'B';
  const creditor = otherKey(debtor);
  const amount = Math.abs(net);
  const confirm = document.getElementById('settlePaypalConfirm');
  const btn = document.getElementById('btnPaypalPay');
  const hint = document.getElementById('settlePaypalHint');
  confirm.hidden = true;
  btn.hidden = true;
  hint.hidden = true;
  if (amount < 0.01 || appState.config.activeUser !== debtor) {
    section.hidden = true;
    return;
  }
  section.hidden = false;
  const link = buildPaypalLink(paypalNameOf(creditor), amount);
  if (link) {
    btn.hidden = false;
    btn.dataset.link = link;
    btn.dataset.name = paypalNameOf(creditor);
    btn.textContent = `Mit PayPal zahlen (${formatEuro(amount)})`;
  } else {
    hint.hidden = false;
    hint.innerHTML = `${escapeHtml(userName(creditor))} hat noch keinen PayPal.me-Namen hinterlegt. <a href="#" id="linkPaypalSettings">In den Einstellungen eintragen</a>`;
    document.getElementById('linkPaypalSettings').addEventListener('click', event => {
      event.preventDefault();
      closeSettleModal();
      openSettingsModal();
    });
  }
}

function refreshPaypalLabel() {
  const btn = document.getElementById('btnPaypalPay');
  const amount = parseFloat(document.getElementById('settleAmount').value);
  if (btn.hidden || !isFinite(amount) || amount <= 0) return;
  btn.textContent = `Mit PayPal zahlen (${formatEuro(amount)})`;
}

function handlePaypalPay() {
  const btn = document.getElementById('btnPaypalPay');
  const link = buildPaypalLink(btn.dataset.name, parseFloat(document.getElementById('settleAmount').value));
  if (!link) {
    showToast('Bitte gültigen Betrag eingeben');
    return;
  }
  window.open(link, '_blank', 'noopener');
  document.getElementById('settlePaypalConfirm').hidden = false;
}

function openSettleModal() {
  const modal = document.getElementById('settleModal');
  const net = appState.balance.netAmount;

  const descEl = document.getElementById('settleDescription');
  const amountDisp = document.getElementById('settleSuggestedAmount');
  const amountInput = document.getElementById('settleAmount');
  const payerSelect = document.getElementById('settlePayer');

  // Wer schuldet wem?
  const debtor = net < 0 ? 'A' : 'B';
  const absAmount = Math.abs(net);

  if (absAmount < 0.01) {
    descEl.textContent = 'Ihr seid quitt! Freie Ausgleichszahlung buchen:';
    amountDisp.textContent = '0,00 €';
    amountInput.value = '10.00';
    payerSelect.value = appState.config.activeUser;
  } else {
    descEl.textContent = `${userName(debtor)} gleicht offene Schulden an ${userName(otherKey(debtor))} aus:`;
    amountDisp.textContent = formatEuro(absAmount);
    amountInput.value = absAmount.toFixed(2);
    payerSelect.value = debtor;
  }

  setTodayInDateFields(['settleDate']);
  updatePaypalSection();
  modal.classList.add('open');
}

function closeSettleModal() {
  const modal = document.getElementById('settleModal');
  if (modal) modal.classList.remove('open');
}

async function handleConfirmSettle() {
  const payer = document.getElementById('settlePayer').value;
  const amount = parseFloat(document.getElementById('settleAmount').value);
  const date = document.getElementById('settleDate').value || localDateStr();
  const note = document.getElementById('settleNote').value.trim() || 'Schuldenausgleich';

  if (isNaN(amount) || amount <= 0) {
    showToast('Bitte gültigen Betrag eingeben');
    return;
  }

  const txn = {
    id: 'txn_' + Date.now(),
    date: date,
    description: note,
    category: 'Ausgleich',
    paidBy: payer,
    amount: amount,
    splitMethod: 'SETTLEMENT',
    shareA: 0,
    shareB: 0,
    type: 'SETTLEMENT',
    createdAt: new Date().toISOString()
  };

  closeSettleModal();
  await persistTransaction(txn, []);
  showToast('Schuldenausgleich gebucht! ✨');
}


let currentDetailTxnId = null;

function openDetailModal(txnId) {
  currentDetailTxnId = txnId;
  const txn = appState.transactions.find(t => t.id === txnId);
  if (!txn) return;

  const modal = document.getElementById('detailModal');
  const body = document.getElementById('detailBody');

  const relatedItems = appState.items.filter(it => it.transactionId === txnId);
  const isSettlement = txn.type === 'SETTLEMENT';

  body.innerHTML = `
    <div style="background: var(--bg-surface-elevated); border-radius: var(--radius-md); padding: 16px; margin-bottom: 16px;">
      <div style="font-size: 20px; font-weight: 800; margin-bottom: 4px;">${escapeHtml(txn.description)}</div>
      <div style="font-size: 13px; color: var(--text-secondary); margin-bottom: 12px;">${formatDatePretty(txn.date)} • Gezahlt von <strong>${escapeHtml(userName(txn.paidBy))}</strong></div>
      
      <div style="display: flex; justify-content: space-between; align-items: baseline; border-top: 1px solid var(--border-subtle); padding-top: 10px;">
        <span style="font-size: 14px; color: var(--text-muted);">Gesamtbetrag</span>
        <span style="font-size: 22px; font-weight: 800; color: ${isSettlement ? 'var(--accent-green)' : '#fff'};">${formatEuro(txn.amount)}</span>
      </div>
      <div style="display: flex; justify-content: space-between; font-size: 12px; color: var(--text-secondary); margin-top: 4px;">
        <span>Aufteilung</span>
        <span>${isSettlement ? 'Schuldenausgleich' : escapeHtml(getSplitShortLabel(txn.splitMethod, txn.paidBy))}</span>
      </div>
    </div>

    ${!isSettlement && relatedItems.length > 0 ? `
      <div style="font-size: 14px; font-weight: 700; margin-bottom: 8px;">Kassenbon-Posten (${relatedItems.length}):</div>
      <div style="display: flex; flex-direction: column; gap: 6px; margin-bottom: 16px;">
        ${relatedItems.map(it => `
          <div style="display: flex; justify-content: space-between; background: rgba(255,255,255,0.03); padding: 8px 12px; border-radius: 8px; font-size: 13px;">
            <span>${escapeHtml(it.name)}</span>
            <span style="font-weight: 600;">${formatEuro(it.price)}</span>
          </div>
        `).join('')}
      </div>
    ` : ''}
  `;

  modal.classList.add('open');
}

function closeDetailModal() {
  const modal = document.getElementById('detailModal');
  if (modal) modal.classList.remove('open');
  currentDetailTxnId = null;
}

async function handleDeleteCurrentTxn() {
  if (!currentDetailTxnId) return;

  if (!confirm('Möchtest du diese Transaktion wirklich unwiderruflich löschen?')) {
    return;
  }

  const id = currentDetailTxnId;
  closeDetailModal();
  const res = await deleteTransaction(id);
  showToast(res.success ? 'Transaktion gelöscht' : 'Gelöscht, wird synchronisiert sobald das Netz wieder da ist');
}

function initSaldoListeners() {
  document.getElementById('transactionList').addEventListener('click', e => {
    const card = e.target.closest('.txn-card');
    if (card) openDetailModal(card.dataset.txnId);
  });

  document.getElementById('btnOpenSettle').addEventListener('click', openSettleModal);
  document.getElementById('btnCloseSettle').addEventListener('click', closeSettleModal);
  document.getElementById('btnCancelSettle').addEventListener('click', closeSettleModal);
  document.getElementById('btnConfirmSettle').addEventListener('click', handleConfirmSettle);
  document.getElementById('btnPaypalPay').addEventListener('click', handlePaypalPay);
  document.getElementById('settleAmount').addEventListener('input', refreshPaypalLabel);
  document.getElementById('btnPaypalBooked').addEventListener('click', handleConfirmSettle);

  document.getElementById('btnCloseDetail').addEventListener('click', closeDetailModal);
  document.getElementById('btnDoneDetail').addEventListener('click', closeDetailModal);
  document.getElementById('btnDeleteTxn').addEventListener('click', handleDeleteCurrentTxn);
}
