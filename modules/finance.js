/* ==========================================================================
   11. ASESOR FINANCIERO PERSONAL (PRESUPUESTOS, TRANSFERENCIAS Y PROYECCIÓN)
   ========================================================================== */
function exportTransactionsCSV() {
  const txs = getFilteredTransactions();
  if (!txs.length) {
    showToast('No hay movimientos en este periodo para exportar.');
    return;
  }

  const headers = ['Fecha', 'Tipo', 'Descripción', 'Categoría', 'Cuenta', 'Monto', 'Moneda', 'Recurrente'];
  const rows = txs.map((tx) => {
    const cat = state.categories.find((c) => c.id === tx.categoryId)?.name || 'General';
    const acc = state.accounts.find((a) => a.id === tx.accountId)?.name || 'Cuenta';
    return [
      tx.date,
      tx.type === 'income' ? 'Ingreso' : 'Gasto',
      `"${String(tx.description || '').replace(/"/g, '""')}"`,
      `"${String(cat).replace(/"/g, '""')}"`,
      `"${String(acc).replace(/"/g, '""')}"`,
      Number(tx.amount || 0).toFixed(2),
      tx.currency || 'HNL',
      tx.recurring ? 'Sí' : 'No'
    ].join(',');
  });

  const csv = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `zen-deck-movimientos-${todayISO()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
  showToast('Movimientos exportados a CSV.');
}

function injectFinanceBackupControls() {
  const bar = $('#finance-period-filters');
  if (!bar) return;

  if (!$('#fin-export-json-btn')) {
    const exportBtn = document.createElement('button');
    exportBtn.type = 'button';
    exportBtn.id = 'fin-export-json-btn';
    exportBtn.className = 'nav-pill';
    exportBtn.title = 'Exportar estado financiero en JSON';
    exportBtn.textContent = 'Exportar JSON';
    exportBtn.addEventListener('click', () => {
      const backup = {
        exportedAt: new Date().toISOString(),
        financeCurrency: state.financeCurrency,
        accounts: state.accounts,
        categories: state.categories,
        transactions: state.transactions,
        plannedPayments: state.plannedPayments,
        categoryBudgets: state.categoryBudgets,
        savingsGoal: state.savingsGoal
      };
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `zen-deck-finanzas-${todayISO()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Respaldo financiero exportado.');
    });
    bar.appendChild(exportBtn);
  }

  if (!$('#fin-export-csv-btn')) {
    const csvBtn = document.createElement('button');
    csvBtn.type = 'button';
    csvBtn.id = 'fin-export-csv-btn';
    csvBtn.className = 'nav-pill';
    csvBtn.title = 'Exportar movimientos en CSV (Excel)';
    csvBtn.textContent = 'Exportar CSV';
    csvBtn.addEventListener('click', exportTransactionsCSV);
    bar.appendChild(csvBtn);
  }
}

function computeBudgetAlerts(dispCur) {
  const monthPrefix = todayISO().slice(0, 7);
  const monthExpenses = state.transactions.filter(
    (t) => t.type === 'expense' && String(t.date || '').startsWith(monthPrefix)
  );

  const spentByCatName = {};
  monthExpenses.forEach((tx) => {
    const catName = state.categories.find((c) => c.id === tx.categoryId)?.name || 'General';
    const val = convertCurrency(tx.amount, tx.currency || 'HNL', dispCur);
    spentByCatName[catName] = (spentByCatName[catName] || 0) + val;
  });

  const rows = [];
  Object.entries(state.categoryBudgets || {}).forEach(([catName, cfg]) => {
    const limitDisp = convertCurrency(cfg.limit, cfg.currency || dispCur, dispCur);
    if (limitDisp <= 0) return;
    const spentDisp = spentByCatName[catName] || 0;
    const pct = Math.round((spentDisp / limitDisp) * 100);
    rows.push({
      catName,
      spentDisp,
      limitDisp,
      origLimit: cfg.limit,
      origCurrency: cfg.currency || dispCur,
      pct,
      remainingDisp: limitDisp - spentDisp
    });
  });

  return rows.sort((a, b) => b.pct - a.pct);
}

function renderFinanceProSuite() {
  const suite = $('#fin-pro-suite');
  if (!suite) return;

  const dispCur = state.financeCurrency || 'HNL';
  const expenseCats = state.categories.filter((c) => c.type === 'expense');
  const budgetRows = computeBudgetAlerts(dispCur);

  // 1. Presupuestos por categoría
  const budgetCatSel = $('#fin-budget-cat');
  if (budgetCatSel) {
    const prev = budgetCatSel.value;
    budgetCatSel.innerHTML = expenseCats
      .map((c) => `<option value="${escapeHTML(c.name)}">${escapeHTML(c.name)}</option>`)
      .join('');
    if (prev) budgetCatSel.value = prev;
  }

  const budgetListEl = $('#fin-budgets-list');
  if (budgetListEl) {
    if (!budgetRows.length) {
      budgetListEl.innerHTML =
        '<li class="muted-text">Define un límite mensual por categoría para controlar tus topes de gasto.</li>';
    } else {
      budgetListEl.innerHTML = budgetRows
        .map((b) => {
          const barWidth = Math.min(100, b.pct);
          const isOver = b.pct >= 100;
          const isWarn = b.pct >= 80 && !isOver;
          const barColor = isOver ? '#f43f5e' : isWarn ? '#fbbf24' : '#10b981';
          const statusLabel = isOver
            ? `Excedido (${b.pct}%)`
            : isWarn
              ? `Alerta (${b.pct}%)`
              : `${b.pct}% usado`;

          return `
            <li style="flex-direction:column; align-items:stretch; gap:0.35rem;">
              <div style="display:flex; align-items:center; justify-content:space-between; gap:0.5rem;">
                <div style="display:flex; align-items:center; gap:0.45rem; min-width:0;">
                  <strong style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHTML(b.catName)}</strong>
                  <span class="glass-pill" style="border-color:${barColor}; color:${barColor};">${statusLabel}</span>
                </div>
                <div style="display:flex; align-items:center; gap:0.35rem;">
                  <span style="font-size:0.78rem; font-weight:600;">${formatMoney(b.spentDisp, dispCur)} / ${formatMoney(b.limitDisp, dispCur)}</span>
                  <button type="button" class="icon-btn" data-del-budget="${escapeHTML(b.catName)}" title="Quitar presupuesto">${ICONS.close}</button>
                </div>
              </div>
              <div class="prob-bar-bg" style="height:6px;">
                <div class="prob-bar-fill" style="width:${barWidth}%; background:${barColor};"></div>
              </div>
            </li>
          `;
        })
        .join('');
    }
  }

  // 2. Transferencia entre cuentas
  const fromSel = $('#fin-xfer-from');
  const toSel = $('#fin-xfer-to');
  if (fromSel && toSel) {
    const prevFrom = fromSel.value;
    const prevTo = toSel.value;
    const opts = state.accounts.length
      ? state.accounts
          .map((a) => `<option value="${a.id}">${escapeHTML(a.name)} (${formatMoney(a.balance, a.currency)})</option>`)
          .join('')
      : '<option value="">Crea al menos 2 cuentas</option>';
    fromSel.innerHTML = opts;
    toSel.innerHTML = opts;
    if (prevFrom && state.accounts.some((a) => a.id === prevFrom)) fromSel.value = prevFrom;
    if (prevTo && state.accounts.some((a) => a.id === prevTo)) {
      toSel.value = prevTo;
    } else if (state.accounts.length >= 2) {
      toSel.value = state.accounts[1].id;
    }
    updateTransferPreview();
  }

  // 3. Simulador de meta y proyección a 6 meses
  const goal = state.savingsGoal || { title: 'Fondo de Emergencia', target: 25000, currency: dispCur };
  if ($('#fin-goal-title') && document.activeElement !== $('#fin-goal-title')) {
    $('#fin-goal-title').value = goal.title;
  }
  if ($('#fin-goal-target') && document.activeElement !== $('#fin-goal-target')) {
    $('#fin-goal-target').value = goal.target;
  }
  if ($('#fin-goal-currency') && document.activeElement !== $('#fin-goal-currency')) {
    $('#fin-goal-currency').value = goal.currency || dispCur;
  }

  const netWorthDisp = state.accounts.reduce(
    (sum, acc) => sum + convertCurrency(acc.balance, acc.currency || 'HNL', dispCur),
    0
  );

  // Flujo recurrente mensual estimado desde pagos planificados
  const freqMultiplier = {
    quincenal: 2,
    mensual: 1,
    trimestral: 1 / 3,
    semestral: 1 / 6,
    anual: 1 / 12
  };
  let recurringMonthlyNet = 0;
  state.plannedPayments.forEach((p) => {
    const monthlyAmt =
      convertCurrency(p.amount, p.currency || 'USD', dispCur) * (freqMultiplier[p.frequency] || 1);
    recurringMonthlyNet += p.type === 'income' ? monthlyAmt : -monthlyAmt;
  });

  // Promedio histórico reciente (últimos 60 días)
  const cutoff60 = Date.now() - 60 * 86400000;
  const recentTxs = state.transactions.filter((t) => new Date(`${t.date}T12:00:00`).getTime() >= cutoff60);
  let histNet = 0;
  recentTxs.forEach((t) => {
    const val = convertCurrency(t.amount, t.currency || 'HNL', dispCur);
    histNet += t.type === 'income' ? val : -val;
  });
  const avgHistMonthly = recentTxs.length ? histNet / 2 : 0;

  const estimatedMonthlySavings =
    recurringMonthlyNet !== 0 && avgHistMonthly !== 0
      ? (recurringMonthlyNet + avgHistMonthly) / 2
      : recurringMonthlyNet || avgHistMonthly;

  const goalTargetDisp = convertCurrency(goal.target, goal.currency || dispCur, dispCur);
  const progressPct = goalTargetDisp > 0 ? Math.max(0, Math.min(100, Math.round((netWorthDisp / goalTargetDisp) * 100))) : 0;
  const missingDisp = Math.max(0, goalTargetDisp - netWorthDisp);

  let etaText = 'Meta alcanzada 🎉';
  if (missingDisp > 0) {
    if (estimatedMonthlySavings > 0) {
      const monthsNeeded = Math.ceil(missingDisp / estimatedMonthlySavings);
      const targetDate = new Date();
      targetDate.setMonth(targetDate.getMonth() + monthsNeeded);
      const dateStr = targetDate.toLocaleDateString('es-HN', { month: 'short', year: 'numeric' });
      etaText = `~${monthsNeeded} mes${monthsNeeded === 1 ? '' : 'es'} (${dateStr})`;
    } else {
      etaText = 'Aumenta tu superávit mensual';
    }
  }

  const projMonths = [];
  for (let m = 1; m <= 6; m++) {
    const d = new Date();
    d.setMonth(d.getMonth() + m);
    const label = d.toLocaleDateString('es-HN', { month: 'short' });
    const projected = netWorthDisp + estimatedMonthlySavings * m;
    projMonths.push({ label, projected });
  }

  const summaryBox = $('#fin-goal-projection-output');
  if (summaryBox) {
    summaryBox.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:0.5rem; margin-bottom:0.35rem;">
        <span style="font-size:0.82rem; font-weight:600;">${escapeHTML(goal.title)} · ${progressPct}%</span>
        <span class="glass-pill">${escapeHTML(etaText)}</span>
      </div>
      <div class="prob-bar-bg" style="height:8px; margin-bottom:0.5rem;">
        <div class="prob-bar-fill income-fill" style="width:${progressPct}%;"></div>
      </div>
      <div class="muted-text" style="font-size:0.76rem; margin-bottom:0.55rem;">
        Patrimonio: <strong>${formatMoney(netWorthDisp, dispCur)}</strong> / Meta: <strong>${formatMoney(goalTargetDisp, dispCur)}</strong> · Flujo est.: <strong>${estimatedMonthlySavings >= 0 ? '+' : '-'}${formatMoney(Math.abs(estimatedMonthlySavings), dispCur)}/mes</strong>
      </div>
      <div class="zen-proj-strip">
        ${projMonths
          .map(
            (pm) => `
          <div class="nested-glass-card" style="padding:0.42rem 0.5rem; text-align:center;">
            <div class="muted-text" style="font-size:0.68rem; text-transform:uppercase;">${escapeHTML(pm.label)}</div>
            <div style="font-size:0.74rem; font-weight:700; margin-top:0.1rem;">${formatMoney(pm.projected, dispCur)}</div>
          </div>`
          )
          .join('')}
      </div>
    `;
  }
}

function updateTransferPreview() {
  const preview = $('#fin-xfer-preview');
  if (!preview) return;
  const fromAcc = state.accounts.find((a) => a.id === $('#fin-xfer-from')?.value);
  const toAcc = state.accounts.find((a) => a.id === $('#fin-xfer-to')?.value);
  const amt = parseFloat($('#fin-xfer-amount')?.value) || 0;

  if (!fromAcc || !toAcc) {
    preview.textContent = '';
    return;
  }
  if (fromAcc.id === toAcc.id) {
    preview.textContent = 'Selecciona dos cuentas distintas.';
    return;
  }
  if (amt <= 0) {
    preview.textContent = `Origen: ${fromAcc.currency} → Destino: ${toAcc.currency}`;
    return;
  }
  const converted = convertCurrency(amt, fromAcc.currency, toAcc.currency);
  preview.textContent =
    fromAcc.currency === toAcc.currency
      ? `Se acreditarán ${formatMoney(amt, toAcc.currency)} en ${toAcc.name}.`
      : `Conversión: ${formatMoney(amt, fromAcc.currency)} → ${formatMoney(converted, toAcc.currency)} en ${toAcc.name}.`;
}

function initFinanceProFeatures() {
  if (!document.getElementById('zen-finance-pro-style')) {
    const st = document.createElement('style');
    st.id = 'zen-finance-pro-style';
    st.textContent = `
      .zen-fin-pro-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
        gap: 1rem;
        margin-top: 1rem;
      }
      .zen-proj-strip {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 0.4rem;
      }
      .zen-history-toolbar {
        display: flex;
        flex-wrap: wrap;
        gap: 0.45rem;
        align-items: center;
        margin-bottom: 0.55rem;
      }
    `;
    document.head.appendChild(st);
  }

  // Barra de búsqueda y filtros en el Historial de Movimientos
  const histList = $('#fin-transactions-list');
  if (histList && !$('#fin-history-toolbar')) {
    const toolbar = document.createElement('div');
    toolbar.id = 'fin-history-toolbar';
    toolbar.className = 'zen-history-toolbar';
    toolbar.innerHTML = `
      <input type="search" id="fin-history-search" placeholder="Buscar movimiento o categoría..." style="flex:1; min-width:150px;" />
      <div class="segmented-control" id="fin-history-type-filters">
        <button type="button" class="seg-btn active" data-htype="ALL">Todos</button>
        <button type="button" class="seg-btn" data-htype="income">Ingresos</button>
        <button type="button" class="seg-btn" data-htype="expense">Gastos</button>
      </div>
    `;
    histList.parentElement?.insertBefore(toolbar, histList);

    $('#fin-history-search')?.addEventListener('input', (e) => {
      state.historySearch = e.target.value;
      renderFinanceModule();
    });

    $('#fin-history-type-filters')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-htype]');
      if (!btn) return;
      $$('#fin-history-type-filters .seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.historyTypeFilter = btn.dataset.htype;
      renderFinanceModule();
    });
  }

  // Suite Pro de Finanzas: Presupuestos, Transferencias y Meta/Proyección
  const finSec = $('#finance-module');
  if (finSec && !$('#fin-pro-suite')) {
    const suite = document.createElement('section');
    suite.id = 'fin-pro-suite';
    suite.className = 'zen-fin-pro-grid';

    const curOptions = SUPPORTED_CURRENCIES.map(
      (c) => `<option value="${c.code}">${c.code}</option>`
    ).join('');

    suite.innerHTML = `
      <article class="glass-card widget-card hover-glass">
        <div class="widget-header">
          <div class="header-title-group">
            <h3>Presupuestos Mensuales</h3>
            <span class="glass-pill">Topes</span>
          </div>
        </div>
        <form id="fin-budget-form" class="inline-form" style="flex-wrap:wrap; gap:0.45rem;">
          <select id="fin-budget-cat" style="flex:1; min-width:130px;"></select>
          <input type="number" id="fin-budget-limit" step="0.01" min="1" placeholder="Tope mensual" required style="width:115px;" />
          <select id="fin-budget-currency" style="width:82px;">${curOptions}</select>
          <button type="submit" class="glass-btn primary">Fijar</button>
        </form>
        <ul class="glass-list" id="fin-budgets-list" style="max-height:210px;"></ul>
      </article>

      <article class="glass-card widget-card hover-glass">
        <div class="widget-header">
          <div class="header-title-group">
            <h3>Transferir entre Cuentas</h3>
            <span class="glass-pill">Multi-divisa</span>
          </div>
        </div>
        <form id="fin-transfer-form" style="display:flex; flex-direction:column; gap:0.5rem;">
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.45rem;">
            <div>
              <label class="muted-text" style="font-size:0.72rem;">Cuenta Origen</label>
              <select id="fin-xfer-from"></select>
            </div>
            <div>
              <label class="muted-text" style="font-size:0.72rem;">Cuenta Destino</label>
              <select id="fin-xfer-to"></select>
            </div>
          </div>
          <div class="inline-form" style="gap:0.45rem;">
            <input type="number" id="fin-xfer-amount" step="0.01" min="0.01" placeholder="Monto en moneda origen" required style="flex:1;" />
            <button type="submit" class="glass-btn primary">Transferir</button>
          </div>
          <div id="fin-xfer-preview" class="muted-text" style="font-size:0.75rem;"></div>
        </form>
      </article>

      <article class="glass-card widget-card hover-glass">
        <div class="widget-header">
          <div class="header-title-group">
            <h3>Meta y Proyección 6 Meses</h3>
            <span class="glass-pill">Simulador</span>
          </div>
        </div>
        <form id="fin-goal-form" class="inline-form" style="flex-wrap:wrap; gap:0.45rem;">
          <input type="text" id="fin-goal-title" placeholder="Nombre de meta" style="flex:1; min-width:120px;" required />
          <input type="number" id="fin-goal-target" step="1" min="1" placeholder="Objetivo" style="width:105px;" required />
          <select id="fin-goal-currency" style="width:82px;">${curOptions}</select>
          <button type="submit" class="glass-btn primary">Guardar</button>
        </form>
        <div id="fin-goal-projection-output"></div>
      </article>
    `;

    finSec.appendChild(suite);

    // Eventos de Presupuestos
    $('#fin-budget-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const catName = $('#fin-budget-cat').value;
      const limit = parseFloat($('#fin-budget-limit').value);
      const currency = $('#fin-budget-currency').value || state.financeCurrency || 'HNL';
      if (!catName || !limit || limit <= 0) return;

      state.categoryBudgets[catName] = { limit, currency };
      syncProfileToSupabase();
      $('#fin-budget-limit').value = '';
      renderFinanceModule();
      showToast(`Presupuesto fijado para ${catName}.`);
    });

    $('#fin-budgets-list')?.addEventListener('click', (e) => {
      const del = e.target.closest('[data-del-budget]');
      if (!del) return;
      delete state.categoryBudgets[del.dataset.delBudget];
      syncProfileToSupabase();
      renderFinanceModule();
      showToast('Presupuesto eliminado.');
    });

    // Eventos de Transferencias entre cuentas
    $('#fin-xfer-from')?.addEventListener('change', updateTransferPreview);
    $('#fin-xfer-to')?.addEventListener('change', updateTransferPreview);
    $('#fin-xfer-amount')?.addEventListener('input', updateTransferPreview);

    $('#fin-transfer-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fromId = $('#fin-xfer-from').value;
      const toId = $('#fin-xfer-to').value;
      const amount = parseFloat($('#fin-xfer-amount').value);

      if (!fromId || !toId || fromId === toId) {
        showToast('Elige dos cuentas diferentes para transferir.');
        return;
      }
      if (!amount || amount <= 0) return;

      const fromAcc = state.accounts.find((a) => a.id === fromId);
      const toAcc = state.accounts.find((a) => a.id === toId);
      if (!fromAcc || !toAcc) return;

      const credited = convertCurrency(amount, fromAcc.currency, toAcc.currency);
      fromAcc.balance = Number((Number(fromAcc.balance) - amount).toFixed(2));
      toAcc.balance = Number((Number(toAcc.balance) + credited).toFixed(2));

      if (state.user) {
        if (isUUID(fromAcc.id)) {
          await sb.from('finance_accounts').update({ balance: fromAcc.balance }).eq('id', fromAcc.id);
        }
        if (isUUID(toAcc.id)) {
          await sb.from('finance_accounts').update({ balance: toAcc.balance }).eq('id', toAcc.id);
        }
      }

      $('#fin-xfer-amount').value = '';
      renderFinanceModule();
      showToast(`Transferido: ${formatMoney(amount, fromAcc.currency)} → ${formatMoney(credited, toAcc.currency)}`);
    });

    // Eventos de Meta de Ahorro
    $('#fin-goal-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = $('#fin-goal-title').value.trim() || 'Meta de Ahorro';
      const target = parseFloat($('#fin-goal-target').value) || 10000;
      const currency = $('#fin-goal-currency').value || state.financeCurrency || 'HNL';
      state.savingsGoal = { title, target, currency };
      syncProfileToSupabase();
      renderQuickExpensePresets();
  renderMonthOverMonthComparison(dispCur);
  renderRule503020(txs, income, dispCur);
  renderFinanceProSuite();
      showToast('Meta de ahorro actualizada.');
    });
  }
}

async function ensureValidCategoryId(catId, type = 'expense') {
  if (isUUID(catId)) return catId;
  const catObj = state.categories.find((c) => c.id === catId);
  if (!catObj || !state.user) return null;

  try {
    const { data, error } = await sb
      .from('finance_categories')
      .insert({
        user_id: state.user.id,
        name: catObj.name,
        type: catObj.type || type,
        color: catObj.color || '#38bdf8'
      })
      .select()
      .single();

    if (!error && data) {
      catObj.id = data.id;
      return data.id;
    }
  } catch (_) {}
  return null;
}

function getFilteredTransactions() {
  const days = state.financePeriod;
  if (days === 'ALL') return [...state.transactions];
  const cutoff = Date.now() - Number(days) * 86400000;
  return state.transactions.filter((tx) => new Date(`${tx.date}T12:00:00`).getTime() >= cutoff);
}

function renderFinanceModule() {
  initFinanceProFeatures();

  const dispCur = state.financeCurrency || 'HNL';
  if ($('#finance-display-currency')) $('#finance-display-currency').value = dispCur;

  $$('#finance-period-filters .nav-pill[data-days]').forEach((b) => {
    b.classList.toggle('active', b.dataset.days === String(state.financePeriod));
  });

  const periodLabels = {
    '7': 'ÚLTIMOS 7D',
    '30': 'ÚLTIMOS 30D',
    '90': 'ÚLTIMOS 90D',
    '365': 'ÚLTIMO AÑO',
    ALL: 'HISTÓRICO'
  };
  const pLabel = periodLabels[state.financePeriod] || 'ÚLTIMOS 30D';
  $('#fin-cashflow-period-label').textContent = pLabel;
  $('#fin-donut-period-label').textContent = pLabel;

  const netWorth = state.accounts.reduce(
    (sum, acc) => sum + convertCurrency(acc.balance, acc.currency || 'HNL', dispCur),
    0
  );
  const byCurrency = {};
  state.accounts.forEach((acc) => {
    const c = acc.currency || 'HNL';
    byCurrency[c] = (byCurrency[c] || 0) + (Number(acc.balance) || 0);
  });
  const breakdownStr = Object.entries(byCurrency)
    .map(([c, val]) => formatMoney(val, c))
    .join(' · ');

  $('#fin-kpi-accounts-count').textContent = breakdownStr
    ? `${state.accounts.length} cuentas · ${breakdownStr}`
    : `${state.accounts.length} cuentas`;
  $('#fin-kpi-networth').textContent = formatMoney(netWorth, dispCur);
  renderNetWorthChart(netWorth, dispCur);

  const txs = getFilteredTransactions();
  let income = 0;
  let expense = 0;
  txs.forEach((tx) => {
    const amt = convertCurrency(tx.amount, tx.currency || 'HNL', dispCur);
    if (tx.type === 'income') income += amt;
    else expense += amt;
  });

  const netFlow = income - expense;
  $('#fin-cashflow-net').textContent = `${netFlow >= 0 ? '+' : '-'}${formatMoney(Math.abs(netFlow), dispCur)}`;
  $('#fin-cashflow-income-val').textContent = formatMoney(income, dispCur);
  $('#fin-cashflow-expense-val').textContent = formatMoney(expense, dispCur);

  const maxBar = Math.max(income, expense, 1);
  $('#fin-cashflow-income-bar').style.width = `${Math.round((income / maxBar) * 100)}%`;
  $('#fin-cashflow-expense-bar').style.width = `${Math.round((expense / maxBar) * 100)}%`;

  let plannedImpact = 0;
  state.plannedPayments.forEach((p) => {
    const val = convertCurrency(p.amount, p.currency || 'USD', dispCur);
    plannedImpact += p.type === 'income' ? val : -val;
  });
  const projectedNet = netWorth + plannedImpact;
  $('#fin-prev-compare-badge').textContent = `${txs.length} mov.`;
  $('#fin-perspective-val').textContent = `${plannedImpact >= 0 ? '+' : '-'}${formatMoney(Math.abs(plannedImpact), dispCur)}`;
  $('#fin-perspective-sub').textContent = `Impacto de ${state.plannedPayments.length} planificados · Proyección: ${formatMoney(projectedNet, dispCur)}`;
  $('#fin-prev-compare-val').textContent = formatMoney(income, dispCur);

  const budgetAlerts = computeBudgetAlerts(dispCur).filter((b) => b.pct >= 80);
  if (budgetAlerts.length) {
    const top = budgetAlerts[0];
    $('#fin-advisor-tip').textContent =
      top.pct >= 100
        ? `⚠️ Excediste el presupuesto de ${top.catName} (${top.pct}%: ${formatMoney(top.spentDisp, dispCur)} / ${formatMoney(top.limitDisp, dispCur)}).`
        : `⚠️ Estás al ${top.pct}% de tu tope mensual en ${top.catName} (restan ${formatMoney(top.remainingDisp, dispCur)}).`;
  } else if (income > 0) {
    const savingsRate = Math.round(((income - expense) / income) * 100);
    $('#fin-advisor-tip').textContent =
      savingsRate >= 20
        ? `Tasa de ahorro saludable (${savingsRate}%). Mantienes margen positivo.`
        : `Tasa de ahorro actual: ${savingsRate}%. Revisa tus gastos recurrentes.`;
  } else if (expense > 0) {
    $('#fin-advisor-tip').textContent = `Gastos del periodo: ${formatMoney(expense, dispCur)} sin ingresos registrados aún.`;
  } else {
    $('#fin-advisor-tip').textContent = 'Registra tus cuentas y movimientos para recibir métricas.';
  }

  renderExpenseDonut(txs, dispCur);
  populateFinanceSelects();

  const accList = $('#fin-accounts-list');
  accList.innerHTML = '';
  state.accounts.forEach((acc) => {
    const li = document.createElement('li');
    li.innerHTML = `
      <div style="min-width:0; flex:1;">
        <div style="font-weight:600;">${escapeHTML(acc.name)}</div>
        <div class="muted-text" style="font-size:0.76rem;">${escapeHTML(acc.type)} · ${escapeHTML(acc.currency)}</div>
      </div>
      <strong>${formatMoney(acc.balance, acc.currency)}</strong>
      <button type="button" class="icon-btn" data-acc-edit="${acc.id}" title="Ajustar saldo">${ICONS.edit}</button>
      <button type="button" class="icon-btn" data-acc-del="${acc.id}" title="Eliminar cuenta">${ICONS.close}</button>
    `;
    accList.appendChild(li);
  });

  const catList = $('#fin-categories-manage-list');
  catList.innerHTML = '';
  state.categories
    .filter((c) => isUUID(c.id))
    .forEach((c) => {
      const li = document.createElement('li');
      li.innerHTML = `
        <span>${escapeHTML(c.name)} <small class="muted-text">(${c.type === 'income' ? 'Ingreso' : 'Gasto'})</small></span>
        <button type="button" class="icon-btn" data-cat-del="${c.id}">${ICONS.close}</button>
      `;
      catList.appendChild(li);
    });

  renderPlannedPayments();

  const histList = $('#fin-transactions-list');
  const qHist = (state.historySearch || '').trim().toLowerCase();
  const sortedTxs = [...txs]
    .filter((tx) => state.historyTypeFilter === 'ALL' || tx.type === state.historyTypeFilter)
    .filter((tx) => {
      if (!qHist) return true;
      const catName = (state.categories.find((c) => c.id === tx.categoryId)?.name || 'General').toLowerCase();
      const accName = (state.accounts.find((a) => a.id === tx.accountId)?.name || '').toLowerCase();
      return (
        String(tx.description || '').toLowerCase().includes(qHist) ||
        catName.includes(qHist) ||
        accName.includes(qHist)
      );
    })
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  $('#fin-history-count').textContent = String(sortedTxs.length);
  histList.innerHTML = '';

  if (!sortedTxs.length) {
    histList.innerHTML = '<li class="muted-text">No hay movimientos que coincidan con el filtro actual.</li>';
  } else {
    sortedTxs.forEach((tx) => {
      const cat = state.categories.find((c) => c.id === tx.categoryId)?.name || 'General';
      const acc = state.accounts.find((a) => a.id === tx.accountId)?.name || 'Cuenta';
      const isInc = tx.type === 'income';
      const li = document.createElement('li');
      li.innerHTML = `
        <div style="min-width:0; flex:1;">
          <div style="font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHTML(tx.description)}</div>
          <div class="muted-text" style="font-size:0.76rem;">${escapeHTML(cat)} · ${escapeHTML(acc)} · ${escapeHTML(tx.date)}</div>
        </div>
        <strong class="${isInc ? 'amt-income' : 'amt-expense'}">${isInc ? '+' : '-'}${formatMoney(tx.amount, tx.currency || 'HNL')}</strong>
        <button type="button" class="icon-btn" data-tx-del="${tx.id}">${ICONS.trash}</button>
      `;
      histList.appendChild(li);
    });
  }

  renderQuickExpensePresets();
  renderMonthOverMonthComparison(dispCur);
  renderRule503020(txs, income, dispCur);
  renderFinanceProSuite();
  updatePulseWidget();
  renderLifeDailyBriefing();
}

function renderNetWorthChart(currentVal, dispCur) {
  const svg = $('#fin-trend-svg');
  if (!svg) return;

  const sortedDesc = [...state.transactions].sort((a, b) => new Date(b.date) - new Date(a.date));
  const snapshots = [currentVal];
  let running = currentVal;

  sortedDesc.slice(0, 8).forEach((tx) => {
    const val = convertCurrency(tx.amount, tx.currency || 'HNL', dispCur);
    running = tx.type === 'income' ? running - val : running + val;
    snapshots.unshift(Math.max(0, running));
  });

  while (snapshots.length < 6) {
    snapshots.unshift(snapshots[0] ?? currentVal);
  }

  const minV = Math.min(...snapshots);
  const maxV = Math.max(...snapshots);
  const span = Math.max(maxV - minV, 1);

  const pts = snapshots.map((v, i) => {
    const x = Math.round((i / (snapshots.length - 1)) * 540);
    const norm = maxV === minV ? 0.55 : (v - minV) / span;
    const y = currentVal <= 0 ? 138 : Math.round(132 - norm * 92);
    return { x, y };
  });

  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const area = `${line} L 540 160 L 0 160 Z`;

  svg.innerHTML = `
    <defs>
      <linearGradient id="zenNetGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.34" />
        <stop offset="100%" stop-color="var(--accent)" stop-opacity="0.0" />
      </linearGradient>
    </defs>
    <path d="${area}" fill="url(#zenNetGrad)" />
    <path d="${line}" fill="none" stroke="var(--accent)" stroke-width="2.6" stroke-linecap="round" />
  `;
}

function renderExpenseDonut(txs, dispCur) {
  const svg = $('#fin-donut-svg');
  const legend = $('#fin-donut-legend');
  const totalEl = $('#fin-donut-total');
  if (!svg || !legend || !totalEl) return;

  const expenses = txs.filter((t) => t.type === 'expense');
  const groups = {};

  expenses.forEach((tx) => {
    const val = convertCurrency(tx.amount, tx.currency || 'HNL', dispCur);
    const key =
      state.donutMode === 'recurring'
        ? tx.recurring
          ? 'Recurrentes'
          : 'Variables'
        : state.categories.find((c) => c.id === tx.categoryId)?.name || 'Otros';
    groups[key] = (groups[key] || 0) + val;
  });

  const entries = Object.entries(groups).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((s, [, v]) => s + v, 0);
  totalEl.textContent = formatMoney(total, dispCur);

  const palette = ['#38bdf8', '#10b981', '#fbbf24', '#818cf8', '#f43f5e', '#2dd4bf'];
  const r = 74;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  if (!entries.length || total <= 0) {
    svg.innerHTML = `<circle cx="100" cy="100" r="${r}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="22" />`;
    legend.innerHTML = '<span class="muted-text" style="grid-column:1/-1; text-align:center;">Sin gastos en este periodo</span>';
    return;
  }

  svg.innerHTML = entries
    .map(([, val], idx) => {
      const dash = (val / total) * circ;
      const color = palette[idx % palette.length];
      const seg = `<circle cx="100" cy="100" r="${r}" fill="none" stroke="${color}" stroke-width="22" stroke-dasharray="${dash} ${circ - dash}" stroke-dashoffset="${-offset}" />`;
      offset += dash;
      return seg;
    })
    .join('');

  legend.innerHTML = entries
    .slice(0, 6)
    .map(([name, val], idx) => {
      const pct = Math.round((val / total) * 100);
      const color = palette[idx % palette.length];
      return `
        <div class="donut-legend-item">
          <span style="display:flex; align-items:center; gap:0.35rem; min-width:0;">
            <i class="legend-dot" style="background:${color};"></i>
            <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHTML(name)}</span>
          </span>
          <strong>${pct}%</strong>
        </div>
      `;
    })
    .join('');
}

function populateFinanceSelects() {
  const txType = $('#fin-tx-type')?.value || 'expense';
  const filteredCats = state.categories.filter((c) => c.type === txType);
  const catOpts = filteredCats
    .map((c) => `<option value="${c.id}">${escapeHTML(c.name)}</option>`)
    .join('');

  if ($('#fin-tx-category')) $('#fin-tx-category').innerHTML = catOpts || '<option value="">Sin categoría</option>';
  if ($('#fin-plan-category')) {
    $('#fin-plan-category').innerHTML = state.categories
      .map((c) => `<option value="${c.id}">${escapeHTML(c.name)}</option>`)
      .join('');
  }

  const accOpts = state.accounts.length
    ? state.accounts.map((a) => `<option value="${a.id}">${escapeHTML(a.name)} (${a.currency})</option>`).join('')
    : '<option value="">Crea una cuenta primero</option>';

  if ($('#fin-tx-account')) $('#fin-tx-account').innerHTML = accOpts;
  if ($('#fin-plan-account')) $('#fin-plan-account').innerHTML = accOpts;
  if ($('#confirm-plan-account')) $('#confirm-plan-account').innerHTML = accOpts;
}

function renderPlannedPayments() {
  const list = $('#fin-planned-list');
  if (!list) return;

  const filtered = state.plannedPayments
    .filter((p) => state.plannedTypeFilter === 'ALL' || p.type === state.plannedTypeFilter)
    .filter((p) => !state.plannedSearch || p.title.toLowerCase().includes(state.plannedSearch.toLowerCase()))
    .sort((a, b) => new Date(a.nextDate) - new Date(b.nextDate));

  list.innerHTML = '';
  if (!filtered.length) {
    list.innerHTML = '<li class="muted-text">No hay pagos o ingresos planificados.</li>';
    return;
  }

  filtered.forEach((p) => {
    const isInc = p.type === 'income';
    const li = document.createElement('li');
    li.innerHTML = `
      <div style="min-width:0; flex:1;">
        <div style="font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHTML(p.title)}</div>
        <div class="muted-text" style="font-size:0.75rem;">${escapeHTML(p.frequency)} · Próx: ${escapeHTML(p.nextDate)}</div>
      </div>
      <strong class="${isInc ? 'amt-income' : 'amt-expense'}">${formatMoney(p.amount, p.currency)}</strong>
      <button type="button" class="icon-btn" data-plan-confirm="${p.id}" title="Aplicar ahora">${ICONS.check}</button>
      <button type="button" class="icon-btn" data-plan-del="${p.id}" title="Eliminar">${ICONS.close}</button>
    `;
    list.appendChild(li);
  });
}

function updateConfirmConversionPreview() {
  const plan = state.plannedPayments.find((p) => p.id === $('#confirm-plan-id').value);
  const noteEl = $('#confirm-plan-conversion-note');
  if (!plan || !noteEl) return;

  const realAmt = parseFloat($('#confirm-plan-real-amount').value) || plan.amount;
  const acc = state.accounts.find((a) => a.id === $('#confirm-plan-account').value);
  if (!acc || acc.currency === plan.currency) {
    noteEl.textContent = '';
    return;
  }
  const converted = convertCurrency(realAmt, plan.currency, acc.currency);
  noteEl.textContent = `Se aplicarán ${formatMoney(converted, acc.currency)} en la cuenta ${acc.name}.`;
}

function advancePlannedDate(dateStr, freq) {
  const d = new Date(`${dateStr}T12:00:00`);
  if (isNaN(d.getTime())) return todayISO();
  if (freq === 'quincenal') d.setDate(d.getDate() + 15);
  else if (freq === 'trimestral') d.setMonth(d.getMonth() + 3);
  else if (freq === 'semestral') d.setMonth(d.getMonth() + 6);
  else if (freq === 'anual') d.setFullYear(d.getFullYear() + 1);
  else d.setMonth(d.getMonth() + 1);
  return d.toISOString().slice(0, 10);
}


// --- MEJORAS FINANZAS: PLANTILLAS 1 TOQUE, CSV IMPORTER Y REGLA 50/30/20 ---
const QUICK_EXPENSE_PRESETS = [
  { label: '⛽ Combustible', desc: 'Combustible', catHint: 'transporte' },
  { label: '🛒 Súper', desc: 'Supermercado', catHint: 'aliment' },
  { label: '🍔 Comida', desc: 'Almuerzo / Cena', catHint: 'comida' },
  { label: '📱 Suscripciones', desc: 'Suscripción mensual', catHint: 'servicio' },
  { label: '☕ Café', desc: 'Café / Snack', catHint: 'otro' }
];

function renderQuickExpensePresets() {
  const bar = $('#fin-quick-expense-bar');
  if (!bar) return;
  bar.innerHTML = QUICK_EXPENSE_PRESETS.map((p, idx) =>
    `<button type="button" class="nav-pill" style="padding:0.24rem 0.62rem; font-size:0.74rem;" data-quick-preset="${idx}">${escapeHTML(p.label)}</button>`
  ).join('') +
  `<div style="display:flex; gap:0.35rem; margin-left:auto;"><button type="button" id="open-fin-csv-btn" class="glass-btn" style="padding:0.24rem 0.62rem; font-size:0.74rem;">Importar desde Excel / CSV</button><button type="button" id="export-fin-backup-btn" class="glass-btn" style="padding:0.24rem 0.62rem; font-size:0.74rem;">Respaldo JSON</button></div>`;
}

document.addEventListener('click', (e) => {
  const presetBtn = e.target.closest('[data-quick-preset]');
  if (presetBtn) {
    const preset = QUICK_EXPENSE_PRESETS[Number(presetBtn.dataset.quickPreset)];
    if (!preset) return;
    if ($('#fin-tx-type')) {
      $('#fin-tx-type').value = 'expense';
      populateFinanceSelects();
    }
    const catSel = $('#fin-tx-category');
    if (catSel) {
      const match = state.categories.find((c) => c.type === 'expense' && c.name.toLowerCase().includes(preset.catHint));
      if (match) catSel.value = match.id;
    }
    if ($('#fin-tx-desc')) $('#fin-tx-desc').value = preset.desc;
    $('#fin-tx-amount')?.focus();
    showToast(`Plantilla aplicada: ${preset.desc}`);
  }
  if (e.target.closest('#open-fin-csv-btn')) {
    const sel = $('#fin-csv-account-select');
    if (sel) {
      sel.innerHTML = state.accounts.map((a) => `<option value="${a.id}">${escapeHTML(a.name)} (${a.currency})</option>`).join('');
    }
    $('#fin-csv-modal')?.classList.remove('hidden');
  }
});

function renderRule503020(txs, incomeDisp, dispCur) {
  const box = $('#fin-rule-503020');
  if (!box) return;
  let needs = 0;
  let wants = 0;
  txs.filter((t) => t.type !== 'income').forEach((t) => {
    const amt = convertCurrency(t.amount, t.currency || 'HNL', dispCur);
    const catName = (state.categories.find((c) => c.id === t.categoryId)?.name || t.description || '').toLowerCase();
    if (/(vivienda|alquiler|renta|servicio|luz|agua|internet|super|aliment|salud|farmacia|transporte|combustible|educaci)/i.test(catName)) {
      needs += amt;
    } else {
      wants += amt;
    }
  });
  const base = Math.max(incomeDisp, needs + wants, 1);
  const savings = Math.max(0, incomeDisp - (needs + wants));
  const rows = [
    { label: 'Necesidades (Meta 50%)', val: needs, pct: Math.round((needs / base) * 100), target: 50, color: '#38bdf8' },
    { label: 'Gustos (Meta 30%)', val: wants, pct: Math.round((wants / base) * 100), target: 30, color: '#a855f7' },
    { label: 'Ahorro (Meta 20%)', val: savings, pct: incomeDisp > 0 ? Math.round((savings / incomeDisp) * 100) : 0, target: 20, color: '#10b981' }
  ];
  box.innerHTML = rows.map((r) => `
    <div>
      <div class="bar-label-row" style="font-size:0.73rem; margin-bottom:0.16rem;">
        <span class="muted-text">${r.label}</span>
        <strong>${r.pct}% · ${formatMoney(r.val, dispCur)}</strong>
      </div>
      <div class="prob-bar-bg" style="height:5px;">
        <div class="prob-bar-fill" style="width:${Math.min(100, r.pct)}%; background:${r.pct > r.target && r.target !== 20 ? '#f43f5e' : r.color};"></div>
      </div>
    </div>
  `).join('');
}

let parsedCsvRows = [];
window.setFinanceImportRows = (rows) => { parsedCsvRows = Array.isArray(rows) ? rows : []; };

$('#close-fin-csv-btn')?.addEventListener('click', () => $('#fin-csv-modal')?.classList.add('hidden'));
$('#fin-csv-file-input')?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const text = await file.text();
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) {
    showToast('El archivo CSV no tiene filas suficientes.');
    return;
  }
  const sep = lines[0].includes(';') ? ';' : ',';
  const defaultCat = state.categories.find((c) => c.type === 'expense')?.id || '';
  parsedCsvRows = lines.slice(1).map((line, idx) => {
    const cols = line.split(sep).map((c) => c.replace(/^"|"$/g, '').trim());
    const dateRaw = cols[0] || todayISO();
    const dateMatch = dateRaw.match(/(\d{4}-\d{2}-\d{2})|(\d{2})[\/\-](\d{2})[\/\-](\d{4})/);
    const date = dateMatch
      ? (dateMatch[1] || `${dateMatch[4]}-${dateMatch[3]}-${dateMatch[2]}`)
      : todayISO();
    const desc = cols[1] || `Movimiento CSV #${idx + 1}`;
    const rawNum = parseFloat((cols[2] || '0').replace(/[^0-9.-]/g, ''));
    const type = rawNum < 0 ? 'expense' : (cols[3] && /cr[eé]dito|abono|ingreso/i.test(cols[3]) ? 'income' : 'expense');
    const amount = Math.abs(rawNum);
    return { date, desc, amount, type, categoryId: defaultCat, selected: amount > 0 };
  }).filter((r) => r.amount > 0);

  $('#fin-csv-count-pill').textContent = `${parsedCsvRows.length} filas`;
  const list = $('#fin-csv-preview-list');
  const catOpts = state.categories.map((c) => `<option value="${c.id}">${escapeHTML(c.name)}</option>`).join('');
  list.innerHTML = parsedCsvRows.map((r, i) => `
    <li style="gap:0.45rem; flex-wrap:wrap;">
      <input type="checkbox" data-csv-chk="${i}" checked />
      <span style="font-size:0.75rem; min-width:82px;">${escapeHTML(r.date)}</span>
      <span style="flex:1; min-width:120px; font-size:0.78rem;">${escapeHTML(r.desc)}</span>
      <select data-csv-cat="${i}" style="max-width:135px; padding:0.2rem 0.4rem; font-size:0.74rem;">${catOpts}</select>
      <strong class="${r.type === 'income' ? 'amt-income' : 'amt-expense'}">${formatMoney(r.amount, $('#fin-csv-currency-select')?.value || 'HNL')}</strong>
    </li>
  `).join('');
  $('#fin-csv-confirm-btn').disabled = parsedCsvRows.length === 0;
});

$('#fin-csv-confirm-btn')?.addEventListener('click', async () => {
  const accId = $('#fin-csv-account-select')?.value || state.accounts[0]?.id || '';
  const currency = $('#fin-csv-currency-select')?.value || 'HNL';
  const selected = parsedCsvRows.filter((r, idx) => {
    const chk = document.querySelector(`[data-csv-chk="${idx}"]`);
    const catSel = document.querySelector(`[data-csv-cat="${idx}"]`);
    if (catSel) r.categoryId = catSel.value;
    return chk ? chk.checked : r.selected;
  });
  if (!selected.length) return;

  for (const r of selected) {
    let id = uid('tx');
    if (state.user) {
      const { data } = await sb.from('finance_transactions').insert({
        user_id: state.user.id,
        account_id: isUUID(accId) ? accId : null,
        category_id: isUUID(r.categoryId) ? r.categoryId : null,
        type: r.type,
        amount: r.amount,
        currency,
        description: r.desc,
        tx_date: r.date
      }).select().single();
      if (data?.id) id = data.id;
    }
    state.transactions.unshift({
      id,
      accountId: accId,
      categoryId: r.categoryId,
      type: r.type,
      amount: r.amount,
      currency,
      description: r.desc,
      date: r.date
    });
  }
  $('#fin-csv-modal')?.classList.add('hidden');
  renderFinanceModule();
  showToast(`${selected.length} movimientos importados desde CSV.`);
});

window.renderFinanceModule = renderFinanceModule;
// Exportación global automática
window.exportTransactionsCSV = exportTransactionsCSV;
window.injectFinanceBackupControls = injectFinanceBackupControls;
window.computeBudgetAlerts = computeBudgetAlerts;
window.renderFinanceProSuite = renderFinanceProSuite;
window.updateTransferPreview = updateTransferPreview;
window.initFinanceProFeatures = initFinanceProFeatures;
window.ensureValidCategoryId = ensureValidCategoryId;
window.getFilteredTransactions = getFilteredTransactions;
window.renderFinanceModule = renderFinanceModule;
window.renderNetWorthChart = renderNetWorthChart;
window.renderExpenseDonut = renderExpenseDonut;
window.populateFinanceSelects = populateFinanceSelects;
window.renderPlannedPayments = renderPlannedPayments;
window.updateConfirmConversionPreview = updateConfirmConversionPreview;
window.advancePlannedDate = advancePlannedDate;
window.renderQuickExpensePresets = renderQuickExpensePresets;
window.renderRule503020 = renderRule503020;

function renderMonthOverMonthComparison(dispCur) {
  const box = $('#fin-mom-comparison');
  if (!box) return;
  const now = new Date();
  const curYM = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevYM = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

  const sumMonth = (ym) => {
    let inc = 0;
    let exp = 0;
    state.transactions.forEach((t) => {
      if (!String(t.date || '').startsWith(ym)) return;
      const amt = convertCurrency(t.amount, t.currency || 'HNL', dispCur);
      if (t.type === 'income') inc += amt;
      else exp += amt;
    });
    return { inc, exp };
  };

  const cur = sumMonth(curYM);
  const prev = sumMonth(prevYM);
  const expDiffPct = prev.exp > 0 ? Math.round(((cur.exp - prev.exp) / prev.exp) * 100) : 0;
  const incDiffPct = prev.inc > 0 ? Math.round(((cur.inc - prev.inc) / prev.inc) * 100) : 0;
  const expBadgeColor = expDiffPct > 0 ? '#f43f5e' : '#10b981';
  const incBadgeColor = incDiffPct >= 0 ? '#10b981' : '#f43f5e';

  box.innerHTML = `
    <div class="bar-label-row" style="font-size:0.75rem;">
      <span class="muted-text">Gasto mes actual vs. anterior</span>
      <span>
        <strong>${formatMoney(cur.exp, dispCur)}</strong>
        <span style="color:${expBadgeColor}; font-weight:600; margin-left:0.25rem;">
          (${expDiffPct >= 0 ? '+' : ''}${expDiffPct}%)
        </span>
      </span>
    </div>
    <div class="bar-label-row" style="font-size:0.75rem; margin-top:0.2rem;">
      <span class="muted-text">Ingreso mes actual vs. anterior</span>
      <span>
        <strong>${formatMoney(cur.inc, dispCur)}</strong>
        <span style="color:${incBadgeColor}; font-weight:600; margin-left:0.25rem;">
          (${incDiffPct >= 0 ? '+' : ''}${incDiffPct}%)
        </span>
      </span>
    </div>
  `;
}

document.addEventListener('click', (e) => {
  if (e.target.closest('#export-fin-backup-btn')) {
    const payload = {
      exportedAt: new Date().toISOString(),
      currency: state.financeCurrency,
      accounts: state.accounts,
      categories: state.categories,
      transactions: state.transactions,
      plannedPayments: state.plannedPayments,
      categoryBudgets: state.categoryBudgets,
      savingsGoal: state.savingsGoal
    };
    downloadJsonBackup(`zen-deck-finanzas-${todayISO()}.json`, payload);
    showToast('Respaldo financiero JSON descargado.');
  }
});
window.renderMonthOverMonthComparison = renderMonthOverMonthComparison;

// --- DISPONIBLE DIARIO EN CABECERA DE FINANZAS ---
function computeDailyBurnRate(dispCur = state.financeCurrency || 'HNL') {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const remainingDays = Math.max(1, daysInMonth - now.getDate() + 1);

  const totalBalance = (state.accounts || []).reduce(
    (acc, a) => acc + convertCurrency(Number(a.balance) || 0, a.currency || 'HNL', dispCur),
    0
  );

  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  const pendingPlannedExpenses = (state.plannedPayments || [])
    .filter((p) => p.type === 'expense' && String(p.nextDate || '').startsWith(monthPrefix))
    .reduce((acc, p) => acc + convertCurrency(Number(p.amount) || 0, p.currency || 'USD', dispCur), 0);

  const savingsReserve = convertCurrency(
    (Number(state.savingsGoal?.target) || 0) * 0.1,
    state.savingsGoal?.currency || 'HNL',
    dispCur
  );

  const netSpendable = Math.max(0, totalBalance - pendingPlannedExpenses - savingsReserve);
  return {
    dailyAvailable: netSpendable / remainingDays,
    remainingDays,
    netSpendable
  };
}

// --- PROYECCIÓN DE QUINCENA (CORTE DÍA 15 / FIN DE MES) ---
function computeQuincenaSnapshot(dispCur = state.financeCurrency || 'HNL') {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();
  const lastDayOfMonth = new Date(year, month + 1, 0).getDate();

  const cutoffDay = day <= 15 ? 15 : lastDayOfMonth;
  const remainingDays = Math.max(1, cutoffDay - day + 1);
  const cutoffDate = new Date(year, month, cutoffDay, 23, 59, 59);
  const cutoffISO = `${year}-${String(month + 1).padStart(2, '0')}-${String(cutoffDay).padStart(2, '0')}`;
  const cutoffLabel = cutoffDate.toLocaleDateString('es-HN', { day: 'numeric', month: 'short' });

  const totalBalance = (state.accounts || []).reduce(
    (acc, a) => acc + convertCurrency(Number(a.balance) || 0, a.currency || 'HNL', dispCur),
    0
  );

  const todayStr = todayISO();
  const dueBeforeCutoff = (state.plannedPayments || []).filter((p) => {
    const d = String(p.nextDate || '');
    return d >= todayStr && d <= cutoffISO;
  });

  let pendingExpenses = 0;
  let pendingExpensesCount = 0;
  let pendingIncome = 0;

  dueBeforeCutoff.forEach((p) => {
    const amt = convertCurrency(Number(p.amount) || 0, p.currency || 'USD', dispCur);
    if (p.type === 'income') {
      pendingIncome += amt;
    } else {
      pendingExpenses += amt;
      pendingExpensesCount += 1;
    }
  });

  const projectedBalance = totalBalance + pendingIncome - pendingExpenses;
  const availablePct = totalBalance > 0
    ? Math.max(0, Math.min(100, Math.round((projectedBalance / totalBalance) * 100)))
    : 0;
  const dailyUntilCutoff = Math.max(0, projectedBalance) / remainingDays;

  return {
    cutoffLabel,
    remainingDays,
    projectedBalance,
    pendingExpensesCount,
    availablePct,
    dailyUntilCutoff
  };
}

function renderQuincenaCard(dispCur = state.financeCurrency || 'HNL') {
  const valEl = $('#fin-quincena-val');
  if (!valEl) return;

  const q = computeQuincenaSnapshot(dispCur);
  setSafeText($('#fin-quincena-badge'), `Corte ${q.cutoffLabel}`);
  setSafeText(valEl, formatMoney(q.projectedBalance, dispCur));
  valEl.className = `big-metric ${q.projectedBalance < 0 ? 'amt-expense' : ''}`;

  setSafeText(
    $('#fin-quincena-sub'),
    `Estimado al ${q.cutoffLabel}, tras ${q.pendingExpensesCount} pago${q.pendingExpensesCount === 1 ? '' : 's'} planificado${q.pendingExpensesCount === 1 ? '' : 's'}`
  );
  setSafeText(
    $('#fin-quincena-days'),
    `Falta${q.remainingDays === 1 ? '' : 'n'} ${q.remainingDays} día${q.remainingDays === 1 ? '' : 's'}`
  );
  setSafeText($('#fin-quincena-pct'), `${q.availablePct}% disponible`);
  setSafeText($('#fin-quincena-daily'), `${formatMoney(q.dailyUntilCutoff, dispCur)}/día`);

  const barEl = $('#fin-quincena-bar');
  if (barEl) {
    barEl.style.width = `${q.availablePct}%`;
    barEl.style.background = q.availablePct < 25 ? '#f43f5e' : q.availablePct < 50 ? '#fbbf24' : '#10b981';
  }
}

const _origRenderFinanceModule = renderFinanceModule;
renderFinanceModule = function () {
  _origRenderFinanceModule();
  const dispCur = state.financeCurrency || 'HNL';
  renderQuincenaCard(dispCur);

  const burn = computeDailyBurnRate(dispCur);
  const headerTarget = $('#finance-module .banner-top-row, #finance-module .module-header');
  if (headerTarget) {
    let pill = $('#daily-burn-rate-pill');
    if (!pill) {
      pill = document.createElement('div');
      pill.id = 'daily-burn-rate-pill';
      pill.className = 'glass-pill';
      headerTarget.appendChild(pill);
    }
    setSafeText(
      pill,
      `Disponible mes: ${formatMoney(burn.dailyAvailable, dispCur)}/día (${burn.remainingDays}d)`
    );
  }
};
window.computeQuincenaSnapshot = computeQuincenaSnapshot;
window.renderQuincenaCard = renderQuincenaCard;
window.renderFinanceModule = renderFinanceModule;

// --- MEJORAS FINANZAS: SOBRES / METAS DE AHORRO + CALCULADORA ISV & RETENCIONES ---
const FINANCE_GOALS_LOCAL_KEY = 'zen_finance_goals_v1';
state.financeGoals = (() => {
  try {
    const raw = JSON.parse(localStorage.getItem(FINANCE_GOALS_LOCAL_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch (_) {
    return [];
  }
})();

function saveLocalFinanceGoals() {
  try {
    localStorage.setItem(FINANCE_GOALS_LOCAL_KEY, JSON.stringify(state.financeGoals));
  } catch (_) {}
}

async function loadFinanceGoalsFromCloud() {
  if (!state.user || typeof sb === 'undefined') return;
  try {
    const { data, error } = await sb
      .from('finance_goals')
      .select('*')
      .eq('user_id', state.user.id)
      .order('created_at', { ascending: false });
    if (!error && Array.isArray(data)) {
      state.financeGoals = data.map((r) => ({
        id: r.id,
        title: r.title,
        targetAmount: Number(r.target_amount) || 0,
        currentAmount: Number(r.current_amount) || 0,
        currency: r.currency || 'HNL',
        accountId: r.account_id || '',
        deadline: r.deadline || ''
      }));
      saveLocalFinanceGoals();
      renderFinanceGoalsEnvelopes();
    }
  } catch (_) {}
}

function renderFinanceGoalsEnvelopes() {
  const listEl = $('#fin-envelopes-list');
  const accSel = $('#fin-env-account');
  if (accSel) {
    const prev = accSel.value;
    accSel.innerHTML =
      '<option value="">Sin cuenta vinculada</option>' +
      (state.accounts || [])
        .map((a) => `<option value="${escapeHTML(String(a.id))}">${escapeHTML(a.name)} (${escapeHTML(a.currency)})</option>`)
        .join('');
    if (prev) accSel.value = prev;
  }

  if (!listEl) return;
  if (!state.financeGoals.length) {
    listEl.innerHTML = '<li class="muted-text">Crea un sobre de ahorro (ej. Fondo Emergencia, Auto, PC) para seguir tu avance.</li>';
    return;
  }

  listEl.innerHTML = state.financeGoals
    .map((g) => {
      const target = Math.max(0.01, Number(g.targetAmount) || 0);
      const current = Math.max(0, Number(g.currentAmount) || 0);
      const pct = Math.min(100, Math.round((current / target) * 100));
      const rem = Math.max(0, target - current);
      const linkedAcc = (state.accounts || []).find((a) => String(a.id) === String(g.accountId));

      return `
        <li class="glass-list-item" style="flex-direction:column; align-items:stretch; gap:0.4rem;">
          <div class="bar-label-row">
            <div>
              <strong>${escapeHTML(g.title)}</strong>
              ${linkedAcc ? `<span class="glass-pill" style="font-size:0.66rem; margin-left:0.35rem;">${escapeHTML(linkedAcc.name)}</span>` : ''}
            </div>
            <div style="display:flex; align-items:center; gap:0.35rem;">
              <span class="glass-pill">${pct}%</span>
              <button type="button" class="glass-btn primary" style="padding:0.18rem 0.5rem; font-size:0.72rem;" data-deposit-goal="${escapeHTML(String(g.id))}">+ Abonar</button>
              <button type="button" class="icon-btn" data-del-goal="${escapeHTML(String(g.id))}" title="Eliminar sobre">✕</button>
            </div>
          </div>
          <div style="height:6px; border-radius:999px; background:rgba(255,255,255,0.1); overflow:hidden;">
            <div style="height:100%; width:${pct}%; background:${pct >= 100 ? '#10b981' : '#38bdf8'}; transition:width 250ms ease;"></div>
          </div>
          <div class="bar-label-row muted-text" style="font-size:0.74rem;">
            <span>Ahorrado: <strong>${formatMoney(current, g.currency)}</strong> / ${formatMoney(target, g.currency)}</span>
            <span>Falta: ${formatMoney(rem, g.currency)}</span>
          </div>
        </li>
      `;
    })
    .join('');
}

function updateTaxCalculatorUI() {
  const rawAmount = parseFloat($('#fin-tax-amount')?.value || '0') || 0;
  const mode = $('#fin-tax-mode')?.value || 'add';
  const isvRate = parseFloat($('#fin-tax-isv')?.value || '0.15') || 0;
  const retRate = parseFloat($('#fin-tax-ret')?.value || '0') || 0;
  const cur = state.financeCurrency || 'HNL';

  let subtotal = rawAmount;
  let isv = 0;

  if (mode === 'included' && isvRate > 0) {
    subtotal = rawAmount / (1 + isvRate);
    isv = rawAmount - subtotal;
  } else {
    subtotal = rawAmount;
    isv = subtotal * isvRate;
  }

  const retention = subtotal * retRate;
  const netTotal = subtotal + isv - retention;

  const outEl = $('#fin-tax-breakdown');
  if (outEl) {
    outEl.innerHTML = `
      <div class="bar-label-row"><span>Subtotal gravable:</span><strong>${formatMoney(subtotal, cur)}</strong></div>
      <div class="bar-label-row"><span>ISV (${Math.round(isvRate * 100)}%):</span><strong>+${formatMoney(isv, cur)}</strong></div>
      <div class="bar-label-row"><span>Retención (${(retRate * 100).toFixed(1)}%):</span><strong>-${formatMoney(retention, cur)}</strong></div>
      <div class="bar-label-row" style="margin-top:0.3rem; padding-top:0.3rem; border-top:1px solid rgba(255,255,255,0.12);">
        <span>Total Neto:</span><strong style="color:var(--accent); font-size:0.95rem;">${formatMoney(netTotal, cur)}</strong>
      </div>
    `;
  }
  return { subtotal, isv, retention, netTotal, isvRate, retRate };
}

function injectFinanceEnvelopesAndTaxCards() {
  const suite = $('#fin-pro-suite');
  if (!suite || $('#fin-envelopes-card')) return;

  const curOptions = SUPPORTED_CURRENCIES.map(
    (c) => `<option value="${c.code}">${c.code}</option>`
  ).join('');

  const envelopesCard = document.createElement('article');
  envelopesCard.id = 'fin-envelopes-card';
  envelopesCard.className = 'glass-card widget-card hover-glass';
  envelopesCard.innerHTML = `
    <div class="widget-header">
      <div class="header-title-group">
        <h3>Sobres y Metas de Ahorro</h3>
        <span class="glass-pill">Apartados</span>
      </div>
    </div>
    <form id="fin-envelope-form" class="glass-form">
      <div class="inline-form">
        <input type="text" id="fin-env-title" placeholder="Meta (ej. Fondo Emergencia)" style="flex:1.6;" required />
        <input type="number" id="fin-env-target" step="0.01" min="1" placeholder="Objetivo" style="flex:1;" required />
        <select id="fin-env-currency" style="max-width:82px;">${curOptions}</select>
      </div>
      <div class="inline-form">
        <select id="fin-env-account" style="flex:1;"></select>
        <button type="submit" class="glass-btn primary">+ Crear Sobre</button>
      </div>
    </form>
    <ul id="fin-envelopes-list" class="glass-list" style="max-height:220px;"></ul>
  `;

  const taxCard = document.createElement('article');
  taxCard.id = 'fin-tax-card';
  taxCard.className = 'glass-card widget-card hover-glass';
  taxCard.innerHTML = `
    <div class="widget-header">
      <div class="header-title-group">
        <h3>Calculadora ISV y Retenciones</h3>
        <span class="glass-pill">SAR HN</span>
      </div>
    </div>
    <div class="glass-form">
      <div class="inline-form">
        <input type="number" id="fin-tax-amount" step="0.01" min="0" placeholder="Monto base o total" style="flex:1.4;" />
        <select id="fin-tax-mode" style="flex:1;">
          <option value="add">+ Sumar ISV</option>
          <option value="included">ISV Incluido</option>
        </select>
      </div>
      <div class="inline-form">
        <select id="fin-tax-isv" style="flex:1;">
          <option value="0.15">ISV 15% (General)</option>
          <option value="0.18">ISV 18% (Bebidas/Tabaco)</option>
          <option value="0">Exento (0%)</option>
        </select>
        <select id="fin-tax-ret" style="flex:1;">
          <option value="0">Sin Retención</option>
          <option value="0.01">Retención 1%</option>
          <option value="0.125">Retención ISR 12.5%</option>
        </select>
      </div>
      <div id="fin-tax-breakdown" class="nested-glass-card" style="font-size:0.78rem;"></div>
      <button type="button" id="fin-tax-apply-btn" class="glass-btn primary" style="justify-content:center;">Usar Total en Movimiento</button>
    </div>
  `;

  suite.appendChild(envelopesCard);
  suite.appendChild(taxCard);

  $('#fin-envelope-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = ($('#fin-env-title')?.value || '').trim();
    const targetAmount = parseFloat($('#fin-env-target')?.value || '0') || 0;
    const currency = $('#fin-env-currency')?.value || 'HNL';
    const accountId = $('#fin-env-account')?.value || '';
    if (!title || targetAmount <= 0) return;

    const goal = {
      id: uid('goal'),
      title,
      targetAmount,
      currentAmount: 0,
      currency,
      accountId,
      deadline: ''
    };

    if (state.user && typeof sb !== 'undefined') {
      try {
        const { data } = await sb
          .from('finance_goals')
          .insert({
            user_id: state.user.id,
            title,
            target_amount: targetAmount,
            current_amount: 0,
            currency,
            account_id: accountId || null
          })
          .select()
          .single();
        if (data?.id) goal.id = data.id;
      } catch (_) {}
    }

    state.financeGoals.unshift(goal);
    saveLocalFinanceGoals();
    e.target.reset();
    renderFinanceGoalsEnvelopes();
    showToast(`Sobre "${title}" creado.`);
  });

  ['fin-tax-amount', 'fin-tax-mode', 'fin-tax-isv', 'fin-tax-ret'].forEach((id) => {
    document.getElementById(id)?.addEventListener('input', updateTaxCalculatorUI);
    document.getElementById(id)?.addEventListener('change', updateTaxCalculatorUI);
  });

  $('#fin-tax-apply-btn')?.addEventListener('click', () => {
    const res = updateTaxCalculatorUI();
    if (res.netTotal <= 0) {
      showToast('Ingresa un monto en la calculadora primero.');
      return;
    }
    const amtInp = $('#fin-tx-amount');
    const descInp = $('#fin-tx-desc');
    if (amtInp) amtInp.value = res.netTotal.toFixed(2);
    if (descInp && !descInp.value.trim()) {
      descInp.value = `Factura (Sub: ${res.subtotal.toFixed(2)} + ISV: ${res.isv.toFixed(2)})`;
    }
    amtInp?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    descInp?.focus();
    showToast('Monto calculado cargado en Registrar Movimiento.');
  });

  updateTaxCalculatorUI();
  renderFinanceGoalsEnvelopes();
}

document.addEventListener('click', async (e) => {
  const depBtn = e.target.closest('[data-deposit-goal]');
  if (depBtn) {
    const id = depBtn.dataset.depositGoal;
    const goal = state.financeGoals.find((g) => String(g.id) === String(id));
    if (!goal) return;
    const raw = window.prompt(`¿Cuánto deseas abonar a "${goal.title}" (${goal.currency})?`, '500');
    const addVal = parseFloat(raw || '0');
    if (!addVal || addVal <= 0) return;

    goal.currentAmount = Number(((Number(goal.currentAmount) || 0) + addVal).toFixed(2));
    saveLocalFinanceGoals();

    if (state.user && typeof sb !== 'undefined' && isUUID(String(goal.id))) {
      try {
        await sb.from('finance_goals').update({ current_amount: goal.currentAmount }).eq('id', goal.id);
      } catch (_) {}
    }

    if (goal.accountId) {
      const acc = (state.accounts || []).find((a) => String(a.id) === String(goal.accountId));
      if (acc) {
        const deducted = convertCurrency(addVal, goal.currency, acc.currency);
        acc.balance = Number(((Number(acc.balance) || 0) - deducted).toFixed(2));
        if (state.user && isUUID(String(acc.id))) {
          sb.from('finance_accounts').update({ balance: acc.balance }).eq('id', acc.id).then(() => {});
        }
      }
    }

    renderFinanceGoalsEnvelopes();
    if (typeof renderFinanceModule === 'function') renderFinanceModule();
    showToast(`+${formatMoney(addVal, goal.currency)} abonados a ${goal.title}.`);
    return;
  }

  const delGoalBtn = e.target.closest('[data-del-goal]');
  if (delGoalBtn) {
    const id = delGoalBtn.dataset.delGoal;
    if (state.user && typeof sb !== 'undefined' && isUUID(String(id))) {
      try {
        await sb.from('finance_goals').delete().eq('id', id);
      } catch (_) {}
    }
    state.financeGoals = state.financeGoals.filter((g) => String(g.id) !== String(id));
    saveLocalFinanceGoals();
    renderFinanceGoalsEnvelopes();
    showToast('Sobre eliminado.');
  }
});

const _prevRenderFinanceWithGoals = renderFinanceModule;
renderFinanceModule = function () {
  _prevRenderFinanceWithGoals();
  injectFinanceEnvelopesAndTaxCards();
  renderFinanceGoalsEnvelopes();
  updateTaxCalculatorUI();
};
window.renderFinanceModule = renderFinanceModule;
setTimeout(loadFinanceGoalsFromCloud, 1800);
