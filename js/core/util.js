
function formatEuro(amount) {
  const num = Number(amount) || 0;
  return num.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
}

function formatDatePretty(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function localDateStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function setTodayInDateFields(ids) {
  const todayStr = localDateStr();
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = todayStr;
  });
}

function getRelativeDateStr(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return localDateStr(d);
}

function getTimeAgo(dateStr) {
  if (!dateStr) return 'Unbekannt';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;

  const diffMs = new Date() - d;
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays <= 0) return 'Heute';
  if (diffDays === 1) return 'Gestern';
  if (diffDays < 7) return `vor ${diffDays} Tagen`;
  if (diffDays < 14) return 'vor 1 Woche';
  if (diffDays < 30) return `vor ${Math.floor(diffDays / 7)} Wochen`;
  if (diffDays < 60) return 'vor 1 Monat';
  if (diffDays < 365) return `vor ${Math.floor(diffDays / 30)} Monaten`;
  const years = Math.floor(diffDays / 365);
  return years === 1 ? 'vor 1 Jahr' : `vor ${years} Jahren`;
}

function getCategoryEmoji(category) {
  switch (category) {
    case 'Lebensmittel': return '🛒';
    case 'Restaurant/Café': return '🍽️';
    case 'Haushalt/Drogerie': return '🧴';
    case 'Freizeit/Bar': return '🍻';
    case 'Ausgleich': return '💸';
    default: return '📦';
  }
}

function getSplitShortLabel(splitMethod) {
  switch (splitMethod) {
    case '50_50': return '50 / 50';
    case '100_USER_A': return '100% Zahler';
    case '100_USER_B': return '100% Mitbewohner';
    case 'SETTLEMENT': return 'Ausgleich';
    default: return 'Individuell';
  }
}

function showToast(message) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2800);
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatMarkdown(text) {
  if (!text) return '';
  let formatted = escapeHtml(text);
  formatted = formatted.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  formatted = formatted.replace(/\*(.*?)\*/g, '<em>$1</em>');
  formatted = formatted.replace(/\n/g, '<br>');
  return formatted;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
