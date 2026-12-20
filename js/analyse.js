
function filterByTimeframe(transactions, range) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth(); // 0-indexed

  return transactions.filter(t => {
    const d = new Date(t.date || t.createdAt);
    if (isNaN(d.getTime())) return false;

    if (range === 'this_month') {
      return d.getFullYear() === currentYear && d.getMonth() === currentMonth;
    } else if (range === 'last_month') {
      const lastMonthDate = new Date(currentYear, currentMonth - 1, 1);
      return d.getFullYear() === lastMonthDate.getFullYear() && d.getMonth() === lastMonthDate.getMonth();
    } else if (range === 'ytd') {
      return d.getFullYear() === currentYear;
    }
    return true; // 'all'
  });
}

function countMonthsInRange(transactions) {
  const now = new Date();
  let earliest = null;
  transactions.forEach(t => {
    const d = new Date(t.date || t.createdAt);
    if (!isNaN(d.getTime()) && (earliest === null || d < earliest)) earliest = d;
  });
  if (earliest === null) return 1;
  const months = (now.getFullYear() - earliest.getFullYear()) * 12 + now.getMonth() - earliest.getMonth() + 1;
  return Math.max(1, months);
}

const CATEGORY_COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#64748B', '#EF4444', '#14B8A6', '#F97316', '#6366F1'];

function categoryColors(count) {
  return Array.from({ length: count }, (_, i) => CATEGORY_COLORS[i % CATEGORY_COLORS.length]);
}

function renderAnalytics() {
  const txs = filterByTimeframe(appState.transactions, appState.activeTimeframe);
  const userA = appState.config.userA;
  const userB = appState.config.userB;

  // Begleichungen (SETTLEMENT) ausschließen für echte Konsumanalyse!
  const consumptionTxs = txs.filter(t => t.type !== 'SETTLEMENT');

  let totalExpenses = 0;
  let paidByUserA = 0;
  let paidByUserB = 0;
  const categoryTotals = {};

  consumptionTxs.forEach(t => {
    const amt = Number(t.amount) || 0;
    totalExpenses += amt;
    const payer = payerKey(t.paidBy);
    if (payer === 'A') paidByUserA += amt;
    else if (payer === 'B') paidByUserB += amt;

    const cat = t.category || 'Sonstiges';
    categoryTotals[cat] = (categoryTotals[cat] || 0) + amt;
  });

  // KPI UI
  document.getElementById('statsTotalExpenses').textContent = formatEuro(totalExpenses);
  document.getElementById('statUserAAmount').textContent = formatEuro(paidByUserA);
  document.getElementById('statUserBAmount').textContent = formatEuro(paidByUserB);

  // Monatsdurchschnitt
  let monthsCount = 1;
  if (appState.activeTimeframe === 'ytd') {
    monthsCount = Math.max(1, new Date().getMonth() + 1);
  } else if (appState.activeTimeframe === 'all') {
    monthsCount = countMonthsInRange(consumptionTxs);
  }
  const monthlyAvg = totalExpenses / monthsCount;
  document.getElementById('statsMonthlyAvg').textContent = formatEuro(monthlyAvg);
  document.getElementById('statsPeriodCount').textContent = `über ${monthsCount} Monat${monthsCount > 1 ? 'e' : ''}`;

  renderCategoryChart(categoryTotals);
  renderMonthlyTrendChart();
}

function renderCategoryChart(categoryTotals) {
  const canvas = document.getElementById('categoryChart');
  if (!canvas || typeof Chart === 'undefined') return;

  const categories = Object.keys(categoryTotals);
  const dataValues = categories.map(c => categoryTotals[c]);

  if (categories.length === 0) {
    categories.push('Keine Ausgaben');
    dataValues.push(1);
  }

  if (appState.categoryChartInstance) {
    appState.categoryChartInstance.destroy();
  }

  appState.categoryChartInstance = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: categories,
      datasets: [{
        data: dataValues,
        backgroundColor: categoryColors(categories.length),
        borderWidth: 0,
        hoverOffset: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'right',
          labels: {
            color: '#94A3B8',
            font: { size: 11, family: '-apple-system, sans-serif' },
            boxWidth: 12,
            padding: 10
          }
        }
      },
      cutout: '70%'
    }
  });
}

function renderMonthlyTrendChart() {
  const canvas = document.getElementById('monthlyTrendChart');
  if (!canvas || typeof Chart === 'undefined') return;

  // Letzte 4 Monate vorbereiten
  const monthLabels = [];
  const monthKeys = [];
  const now = new Date();

  for (let i = 3; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const label = d.toLocaleDateString('de-DE', { month: 'short' });
    monthLabels.push(label);
    monthKeys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }

  const monthlySums = monthKeys.map(key => {
    return appState.transactions
      .filter(t => t.type !== 'SETTLEMENT' && (t.date || '').startsWith(key))
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
  });

  if (appState.monthlyChartInstance) {
    appState.monthlyChartInstance.destroy();
  }

  appState.monthlyChartInstance = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: monthLabels,
      datasets: [{
        label: 'Ausgaben (€)',
        data: monthlySums,
        backgroundColor: '#3B82F6',
        borderRadius: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: '#94A3B8', font: { size: 12 } }
        },
        y: {
          grid: { color: 'rgba(255, 255, 255, 0.05)' },
          ticks: { color: '#94A3B8', font: { size: 11 }, callback: val => `${val}€` }
        }
      },
      plugins: {
        legend: { display: false }
      }
    }
  });
}

let chatBusy = false;

function setChatBusy(busy) {
  chatBusy = busy;
  const controls = [
    document.getElementById('chatInput'),
    document.getElementById('btnSendChat'),
    ...document.querySelectorAll('#botChips .chip')
  ];
  controls.forEach(el => {
    if (el) el.disabled = busy;
  });
}

async function handleSendChatMessage() {
  if (chatBusy) return;
  const input = document.getElementById('chatInput');
  const question = input ? input.value.trim() : '';
  if (!question) return;

  setChatBusy(true);
  input.value = '';
  appendChatBubble(question, 'user');

  const loadingBubble = appendChatBubble('Gemini überlegt... 💭', 'assistant');

  try {
    let answer = '';

    if (appState.config.isDemo || !appState.config.scriptUrl) {
      await sleep(1400);
      answer = generateMockBotAnswer(question);
    } else {
      const res = await callBackend('askBot', { question: question });
      if (!res.success) throw new Error(res.error || 'Fehler beim Abfragen des Bots');
      answer = res.answer;
    }

    loadingBubble.innerHTML = answer && String(answer).trim() ? formatMarkdown(answer) : 'Keine Antwort';
  } catch (err) {
    console.error('Chatbot-Fehler:', err);
    loadingBubble.innerHTML = `⚠️ Entschuldige, ich konnte die Frage nicht beantworten: ${escapeHtml(err.message)}`;
  } finally {
    setChatBusy(false);
  }
}

function appendChatBubble(text, role) {
  const container = document.getElementById('chatMessages');
  if (!container) return null;

  const bubble = document.createElement('div');
  bubble.className = `chat-bubble ${role}`;
  bubble.innerHTML = escapeHtml(text);
  container.appendChild(bubble);
  container.scrollTop = container.scrollHeight;
  return bubble;
}

function generateMockBotAnswer(question) {
  const q = question.toLowerCase();
  if (q.includes('olivenöl')) {
    return '🫒 Ihr habt am **' + getRelativeDateStr(0) + '** zuletzt **Natives Bio-Olivenöl Extra** bei **Rewe City Schwabing** für **6,99 €** gekauft (gezahlt von Johannes).';
  } else if (q.includes('restaurant') || q.includes('essen')) {
    return '🍽️ Euer teuerster Restaurantbesuch der letzten Zeit war die **Takumi Ramen Bar** mit **38,00 €** am ' + getRelativeDateStr(-5) + '.';
  } else if (q.includes('wer hat mehr') || q.includes('ausgelegt')) {
    return '⚖️ Aktuell hat **' + appState.config.userA + '** etwas mehr ausgelegt. Der aktuelle Saldo beträgt **' + formatEuro(Math.abs(appState.balance.netAmount)) + '** zugunsten von ' + appState.config.userA + '.';
  } else if (q.includes('klopapier') || q.includes('toilettenpapier')) {
    return '🧻 Toilettenpapier (3-lagig 8er) wurde vor 2 Tagen am **' + getRelativeDateStr(-2) + '** bei **dm Drogeriemarkt** für **3,95 €** von ' + appState.config.userB + ' besorgt.';
  }
  return '💡 In diesem Monat habt ihr bisher ca. **' + formatEuro(appState.transactions.reduce((s, t) => s + (t.type !== 'SETTLEMENT' ? t.amount : 0), 0)) + '** für WG-Konsum ausgegeben. Alles liegt im grünen Bereich!';
}

function initAnalyseListeners() {
  document.querySelectorAll('#timeframeFilter .segment-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#timeframeFilter .segment-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      appState.activeTimeframe = btn.getAttribute('data-range');
      renderAnalytics();
    });
  });

  document.getElementById('btnSendChat').addEventListener('click', handleSendChatMessage);
  document.getElementById('chatInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') handleSendChatMessage();
  });
  document.querySelectorAll('#botChips .chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const prompt = chip.getAttribute('data-prompt');
      const input = document.getElementById('chatInput');
      if (input) input.value = prompt;
      handleSendChatMessage();
    });
  });
}
