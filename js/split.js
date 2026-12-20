const FIXED_SPLIT_METHODS = ['50_50', '100_USER_A', '100_USER_B'];
const MAX_SPLIT_PARTS = 99;

function parseSplitMethod(splitMethod) {
  if (FIXED_SPLIT_METHODS.includes(splitMethod)) return { kind: splitMethod };
  const match = /^CUSTOM:(\d{1,2}):(\d{1,2})$/.exec(String(splitMethod ?? ''));
  if (!match) return null;
  const a = Number(match[1]);
  const b = Number(match[2]);
  return a + b > 0 ? { kind: 'CUSTOM', a, b } : null;
}

function customSplitMethod(a, b) {
  return `CUSTOM:${a}:${b}`;
}

function normalizeSuggestedSplit(suggestedSplit, customParts) {
  if (suggestedSplit === 'CUSTOM' && customParts) {
    const method = customSplitMethod(customParts.a, customParts.b);
    if (parseSplitMethod(method)) return method;
  }
  return parseSplitMethod(suggestedSplit) ? suggestedSplit : '50_50';
}

function otherUser(name) {
  const { userA, userB } = appState.config;
  return name === userA ? userB : userA;
}

function computeShares(amount, paidBy, splitMethod) {
  const total = Number(amount) || 0;
  const payerIsA = paidBy === appState.config.userA;
  const roundCent = v => Math.round(v * 100) / 100;
  const split = parseSplitMethod(splitMethod) || { kind: '50_50' };

  let shareA;
  if (split.kind === '100_USER_A') {
    shareA = payerIsA ? total : 0;
  } else if (split.kind === '100_USER_B') {
    shareA = payerIsA ? 0 : total;
  } else if (split.kind === 'CUSTOM') {
    shareA = roundCent(total * split.a / (split.a + split.b));
  } else {
    shareA = roundCent(total / 2);
  }

  return { shareA, shareB: roundCent(total - shareA) };
}

function storedShares(t) {
  const amount = Number(t.amount) || 0;
  const missing = v => v === undefined || v === null || v === '';
  return {
    shareA: missing(t.shareA) ? amount / 2 : Number(t.shareA) || 0,
    shareB: missing(t.shareB) ? amount / 2 : Number(t.shareB) || 0
  };
}

function getSplitShortLabel(splitMethod, paidBy) {
  if (splitMethod === 'SETTLEMENT') return 'Ausgleich';
  const split = parseSplitMethod(splitMethod);
  if (!split) return 'Individuell';
  if (split.kind === '50_50') return '50 / 50';
  if (split.kind === '100_USER_A') return `Alles ${paidBy}`;
  if (split.kind === '100_USER_B') return `Alles ${otherUser(paidBy)}`;
  return `${split.a} : ${split.b}`;
}

function setupSplitEditor(ids) {
  const el = id => document.getElementById(id);
  const editor = {
    select: el(ids.select),
    payer: el(ids.payer),
    amount: el(ids.amount),
    parts: el(ids.parts),
    counts: { a: 1, b: 1 }
  };

  const rerender = () => renderSplitEditor(editor);
  editor.select.addEventListener('change', rerender);
  editor.select.addEventListener('focus', rerender);
  editor.payer.addEventListener('change', rerender);
  editor.amount.addEventListener('input', rerender);
  editor.parts.addEventListener('click', e => {
    const btn = e.target.closest('[data-step]');
    if (!btn) return;
    const key = btn.dataset.user;
    const next = editor.counts[key] + Number(btn.dataset.step);
    const other = key === 'a' ? editor.counts.b : editor.counts.a;
    if (next < 0 || next > MAX_SPLIT_PARTS || next + other === 0) return;
    editor.counts[key] = next;
    rerender();
  });

  rerender();
  return editor;
}

function applySplitMethod(editor, splitMethod) {
  const split = parseSplitMethod(splitMethod) || { kind: '50_50' };
  editor.select.value = split.kind;
  editor.counts = split.kind === 'CUSTOM' ? { a: split.a, b: split.b } : { a: 1, b: 1 };
  renderSplitEditor(editor);
}

function readSplitMethod(editor) {
  return editor.select.value === 'CUSTOM'
    ? customSplitMethod(editor.counts.a, editor.counts.b)
    : editor.select.value;
}

function renderSplitEditor(editor) {
  const { userA, userB } = appState.config;
  const payer = editor.payer.value || appState.config.activeUser;
  const labels = {
    '50_50': 'Halbe-Halbe',
    '100_USER_A': `Alles ${payer}`,
    '100_USER_B': `Alles ${otherUser(payer)}`,
    CUSTOM: 'Nach Teilen…'
  };
  Array.from(editor.select.options).forEach(opt => {
    if (labels[opt.value]) opt.textContent = labels[opt.value];
  });

  const isCustom = editor.select.value === 'CUSTOM';
  editor.parts.hidden = !isCustom;
  if (!isCustom) return;

  const names = { a: userA, b: userB };
  ['a', 'b'].forEach(key => {
    const other = key === 'a' ? editor.counts.b : editor.counts.a;
    editor.parts.querySelector(`.split-parts-name[data-user="${key}"]`).textContent = names[key];
    editor.parts.querySelector(`.split-parts-count[data-user="${key}"]`).textContent = editor.counts[key];
    editor.parts.querySelector(`[data-user="${key}"][data-step="-1"]`).disabled = editor.counts[key] === 0 || (editor.counts[key] === 1 && other === 0);
    editor.parts.querySelector(`[data-user="${key}"][data-step="1"]`).disabled = editor.counts[key] >= MAX_SPLIT_PARTS;
  });

  const { shareA, shareB } = computeShares(parseFloat(editor.amount.value) || 0, payer, readSplitMethod(editor));
  editor.parts.querySelector('.split-parts-preview').textContent = `${userA} ${formatEuro(shareA)} · ${userB} ${formatEuro(shareB)}`;
}
