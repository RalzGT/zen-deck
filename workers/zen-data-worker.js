'use strict';

function normalize(str) {
  return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function analyzeFinance(payload = {}) {
  const items = Array.isArray(payload.transactions) ? payload.transactions : [];
  const query = normalize(payload.query);
  const month = payload.month || '';
  let income = 0;
  let expense = 0;
  const byCategory = {};
  const filtered = [];

  for (let i = 0; i < items.length; i++) {
    const tx = items[i];
    const dateStr = String(tx.date || tx.created_at || '');
    if (month && !dateStr.startsWith(month)) continue;
    if (query) {
      const hay = normalize(`${tx.title || tx.concept || ''} ${tx.category || ''} ${tx.notes || ''}`);
      if (!hay.includes(query)) continue;
    }
    const amount = Number(tx.amount) || 0;
    const type = String(tx.type || '').toLowerCase();
    const isExpense = type === 'expense' || type === 'gasto' || amount < 0;
    const absAmount = Math.abs(amount);
    if (isExpense) {
      expense += absAmount;
    } else {
      income += absAmount;
    }
    const cat = tx.category || 'Sin categoría';
    byCategory[cat] = (byCategory[cat] || 0) + (isExpense ? -absAmount : absAmount);
    filtered.push(tx);
  }
  return { income, expense, net: income - expense, byCategory, filtered, totalCount: filtered.length };
}

function filterParleys(payload = {}) {
  const list = Array.isArray(payload.parleys) ? payload.parleys : [];
  const statusFilter = normalize(payload.status);
  const sportFilter = normalize(payload.sport);
  const query = normalize(payload.query);
  let won = 0;
  let lost = 0;
  let pending = 0;
  const results = [];

  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    const st = normalize(item.status || item.result || 'pending');
    const sp = normalize(item.sport || item.league || '');
    if (statusFilter && st !== statusFilter) continue;
    if (sportFilter && !sp.includes(sportFilter)) continue;
    if (query && !normalize(JSON.stringify(item)).includes(query)) continue;
    if (st === 'won' || st === 'ganado' || st === 'win') won++;
    else if (st === 'lost' || st === 'perdido' || st === 'loss') lost++;
    else pending++;
    results.push(item);
  }
  const settled = won + lost;
  const winRate = settled > 0 ? Number(((won / settled) * 100).toFixed(2)) : 0;
  return { results, stats: { total: results.length, won, lost, pending, winRate } };
}

const HANDLERS = {
  ANALYZE_FINANCE: analyzeFinance,
  FILTER_PARLEYS: filterParleys
};

self.addEventListener('message', (event) => {
  const { id, action, payload } = event.data || {};
  const handler = HANDLERS[action];
  if (!handler) {
    self.postMessage({ id, ok: false, error: `Acción no soportada: ${action}` });
    return;
  }
  try {
    const data = handler(payload);
    self.postMessage({ id, ok: true, data });
  } catch (err) {
    self.postMessage({ id, ok: false, error: err?.message || String(err) });
  }
});