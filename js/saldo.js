
function calculateBalanceLocally(transactions) {
  const userA = appState.config.userA || 'Johannes';
  const userB = appState.config.userB || 'David';

  let netBalance = 0; // > 0: userB schuldet userA; < 0: userA schuldet userB

  transactions.forEach(t => {
    const amount = Number(t.amount) || 0;
    if (t.type === 'SETTLEMENT') {
      if (t.paidBy === userB) {
        netBalance -= amount;
      } else if (t.paidBy === userA) {
        netBalance += amount;
      }
    } else {
      const { shareA, shareB } = storedShares(t);

      if (t.paidBy === userA) {
        netBalance += shareB;
      } else if (t.paidBy === userB) {
        netBalance -= shareA;
      }
    }
  });

  return {
    netAmount: Math.round(netBalance * 100) / 100,
    userA: userA,
    userB: userB
  };
}
function renderSaldo() {
  appState.balance = calculateBalanceLocally(appState.transactions);

  const net = appState.balance.netAmount;
  const userA = appState.config.userA;
  const userB = appState.config.userB;
  const activeUser = appState.config.activeUser;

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
  } else if (activeUser === userA) {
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
      myShareTotal += activeUser === userA ? shareA : shareB;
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
            <div class="txn-title">${escapeHtml(t.description || 'Einkauf')}</div>
            <div class="txn-meta">
              <span>${dateFormatted}</span>
              <span>•</span>
              <span class="txn-tag">${escapeHtml(t.paidBy)}</span>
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

function openSettleModal() {
  const modal = document.getElementById('settleModal');
  const userA = appState.config.userA;
  const userB = appState.config.userB;
  const net = appState.balance.netAmount;

  const descEl = document.getElementById('settleDescription');
  const amountDisp = document.getElementById('settleSuggestedAmount');
  const amountInput = document.getElementById('settleAmount');
  const payerSelect = document.getElementById('settlePayer');

  // Wer schuldet wem?
  let debtor = userB;
  let creditor = userA;
  let absAmount = Math.abs(net);

  if (net < 0) {
    debtor = userA;
    creditor = userB;
  }

  if (absAmount < 0.01) {
    descEl.textContent = 'Ihr seid quitt! Freie Ausgleichszahlung buchen:';
    amountDisp.textContent = '0,00 €';
    amountInput.value = '10.00';
    payerSelect.value = appState.config.activeUser;
  } else {
    descEl.textContent = `${debtor} gleicht offene Schulden an ${creditor} aus:`;
    amountDisp.textContent = formatEuro(absAmount);
    amountInput.value = absAmount.toFixed(2);
    payerSelect.value = debtor;
  }

  setTodayInDateFields(['settleDate']);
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
      <div style="font-size: 13px; color: var(--text-secondary); margin-bottom: 12px;">${formatDatePretty(txn.date)} • Gezahlt von <strong>${escapeHtml(txn.paidBy)}</strong></div>
      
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
  const btn = document.getElementById('btnDeleteTxn');
  btn.disabled = true;
  const res = await deleteTransactionRemote(id);
  btn.disabled = false;
  if (!res.success) {
    showToast('Löschen fehlgeschlagen: ' + (res.error || 'Serverfehler'));
    return;
  }

  closeDetailModal();
  appState.transactions = appState.transactions.filter(t => t.id !== id);
  appState.items = appState.items.filter(it => it.transactionId !== id);
  saveCache();
  renderApp();
  showToast('Transaktion gelöscht');
}

async function deleteTransactionRemote(id) {
  if (appState.config.isDemo || !appState.config.scriptUrl) return { success: true };
  try {
    const res = await callBackend('deleteTransaction', { id: id });
    return res && res.success ? { success: true } : { success: false, error: res && res.error };
  } catch (e) {
    return { success: false, error: e.message };
  }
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

  document.getElementById('btnCloseDetail').addEventListener('click', closeDetailModal);
  document.getElementById('btnDoneDetail').addEventListener('click', closeDetailModal);
  document.getElementById('btnDeleteTxn').addEventListener('click', handleDeleteCurrentTxn);
}
