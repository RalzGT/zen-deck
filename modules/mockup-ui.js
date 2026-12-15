/* ==========================================================================
   ZEN DECK — ADAPTADOR UI, DATOS REALES Y EFECTOS VISUALES
   ========================================================================== */
(function initZenMockupUI() {
  let activeDashboardMailFilter = 'ALL';
  let cachedParleysData = null;
  let lastForecastKey = '';
  const animatedNumbers = new Map();

  const fmtLempira = (num) => {
    const val = Number(num) || 0;
    return 'L ' + val.toLocaleString('es-HN', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  };

  function animateLempiraValue(el, targetValue) {
    if (!el) return;
    const nextVal = Math.round(Number(targetValue) || 0);
    const prevVal = animatedNumbers.get(el.id);

    if (prevVal === nextVal) {
      el.textContent = fmtLempira(nextVal);
      return;
    }

    const startVal = typeof prevVal === 'number' ? prevVal : Math.round(nextVal * 0.72);
    animatedNumbers.set(el.id, nextVal);

    if (el._zdCountRaf) cancelAnimationFrame(el._zdCountRaf);
    const duration = 520;
    const startTime = performance.now();

    function step(now) {
      const t = Math.min(1, (now - startTime) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      const current = Math.round(startVal + (nextVal - startVal) * ease);
      el.textContent = fmtLempira(current);
      if (t < 1) {
        el._zdCountRaf = requestAnimationFrame(step);
      } else {
        el.textContent = fmtLempira(nextVal);
      }
    }
    el._zdCountRaf = requestAnimationFrame(step);
  }

  const esc = (str = '') =>
    String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  function getGreetingByHour() {
    const h = new Date().getHours();
    if (h < 12) return 'Buenos días, Ralz';
    if (h < 19) return 'Buenas tardes, Ralz';
    return 'Buenas noches, Ralz';
  }

  function toHNL(amount, currency = 'HNL') {
    if (typeof convertCurrency === 'function') {
      return convertCurrency(Number(amount) || 0, currency || 'HNL', 'HNL');
    }
    return Number(amount) || 0;
  }

  function updateHeaderAndSubtitle() {
    const titleEl = document.getElementById('welcome-user');
    if (titleEl && (!titleEl.textContent || titleEl.textContent.includes('Espacio'))) {
      titleEl.textContent = getGreetingByHour();
    }

    const now = new Date();
    const dateStr = now.toLocaleDateString('es-HN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long'
    });
    const capitalizedDate = dateStr.charAt(0).toUpperCase() + dateStr.slice(1);

    const eventsCount = (typeof state !== 'undefined' && Array.isArray(state.calendarEvents))
      ? state.calendarEvents.filter((ev) => new Date(ev.start || ev.date).getTime() >= Date.now() - 3600000).length
      : 0;

    const dueBillsCount = (typeof state !== 'undefined' && Array.isArray(state.plannedPayments))
      ? state.plannedPayments.filter((p) => p.type === 'expense').length
      : 0;

    const subEl = document.getElementById('current-date');
    if (subEl) {
      subEl.textContent = `${capitalizedDate} · ${eventsCount} eventos y ${dueBillsCount} pagos planificados`;
    }
  }

  function syncNetworthCard() {
    if (typeof state === 'undefined' || !Array.isArray(state.accounts)) return;

    const totalHNL = state.accounts.reduce(
      (sum, acc) => sum + toHNL(acc.balance, acc.currency || 'HNL'),
      0
    );

    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    let monthIncome = 0;
    let monthExpense = 0;

    (state.transactions || []).forEach((tx) => {
      if (!String(tx.date || '').startsWith(ym)) return;
      const val = toHNL(tx.amount, tx.currency || 'HNL');
      if (tx.type === 'income') monthIncome += val;
      else monthExpense += val;
    });

    const monthSavings = Math.max(0, monthIncome - monthExpense);
    const prevBase = Math.max(1, totalHNL - (monthIncome - monthExpense));
    const diffPct = totalHNL > 0 ? (((totalHNL - prevBase) / prevBase) * 100).toFixed(1) : '0.0';

    const targetNet = document.getElementById('zd-networth-val');
    const elInc = document.getElementById('zd-net-income');
    const elExp = document.getElementById('zd-net-expense');
    const elSav = document.getElementById('zd-net-savings');
    const badgeEl = document.querySelector('[data-widget-id="networth-overview"] .zd-pill');

    if (targetNet) animateLempiraValue(targetNet, totalHNL);
    if (elInc) elInc.textContent = `Ingresos ${fmtLempira(monthIncome)}`;
    if (elExp) elExp.textContent = `Gastos ${fmtLempira(monthExpense)}`;
    if (elSav) elSav.textContent = `Ahorro ${fmtLempira(monthSavings)}`;
    if (badgeEl) {
      const sign = Number(diffPct) >= 0 ? '+' : '';
      badgeEl.textContent = `${sign}${diffPct} % este mes`;
      badgeEl.className = `zd-pill ${Number(diffPct) >= 0 ? 'zd-pill-success' : 'zd-pill-danger'}`;
    }

    const card = document.querySelector('[data-widget-id="networth-overview"]');
    const poly = card?.querySelector('polyline');
    const area = card?.querySelector('polygon');
    if (poly && area && (state.transactions || []).length > 0) {
      const sorted = [...state.transactions].sort((a, b) => new Date(b.date) - new Date(a.date));
      const ptsVal = [totalHNL];
      let cursor = totalHNL;
      sorted.slice(0, 5).forEach((tx) => {
        const val = toHNL(tx.amount, tx.currency || 'HNL');
        cursor = tx.type === 'income' ? cursor - val : cursor + val;
        ptsVal.unshift(Math.max(0, cursor));
      });
      while (ptsVal.length < 6) ptsVal.unshift(ptsVal[0] || 0);

      const minV = Math.min(...ptsVal);
      const maxV = Math.max(...ptsVal);
      const span = Math.max(1, maxV - minV);
      const coords = ptsVal.map((v, i) => {
        const x = Math.round((i / 5) * 300);
        const y = maxV === minV ? 36 : Math.round(58 - ((v - minV) / span) * 44);
        return `${x},${y}`;
      });
      poly.setAttribute('points', coords.join(' '));
      area.setAttribute('points', `0,70 ${coords.join(' ')} 300,70`);
    }
  }

  function syncQuincenaCard() {
    if (typeof state === 'undefined' || !Array.isArray(state.accounts)) return;

    const now = new Date();
    const day = now.getDate();
    const year = now.getFullYear();
    const month = now.getMonth();
    const lastDay = new Date(year, month + 1, 0).getDate();
    const targetDay = day <= 15 ? 15 : lastDay;
    const daysLeft = Math.max(0, targetDay - day);
    const monthShort = now.toLocaleDateString('es-HN', { month: 'short' });

    const totalLiquidHNL = state.accounts.reduce(
      (sum, acc) => sum + toHNL(acc.balance, acc.currency || 'HNL'),
      0
    );

    const periodStart = day <= 15 ? 1 : 16;
    const totalWindowDays = Math.max(1, targetDay - periodStart + 1);
    const pctTimeLeft = Math.max(5, Math.min(100, Math.round(((daysLeft + 1) / totalWindowDays) * 100)));

    let dueExpensesHNL = 0;
    let dueBillsCount = 0;
    (state.plannedPayments || []).forEach((p) => {
      if (p.type !== 'expense' || !p.nextDate) return;
      const d = new Date(`${p.nextDate}T12:00:00`);
      if (d.getFullYear() === year && d.getMonth() === month && d.getDate() >= day && d.getDate() <= targetDay) {
        dueExpensesHNL += toHNL(p.amount, p.currency || 'USD');
        dueBillsCount += 1;
      }
    });

    const disponibleQuincena = Math.max(0, totalLiquidHNL - dueExpensesHNL);

    const valEl = document.getElementById('zd-quincena-val');
    const subEl = document.getElementById('zd-quincena-sub');
    const barEl = document.getElementById('zd-quincena-bar');
    const daysEl = document.getElementById('zd-quincena-days');
    const pctEl = document.getElementById('zd-quincena-pct');

    if (valEl) animateLempiraValue(valEl, disponibleQuincena);
    if (subEl) {
      subEl.textContent = dueBillsCount > 0
        ? `Estimado al ${targetDay} de ${monthShort}, tras ${dueBillsCount} pago${dueBillsCount === 1 ? '' : 's'} planificado${dueBillsCount === 1 ? '' : 's'}`
        : `Disponible neto al ${targetDay} de ${monthShort}`;
    }
    if (barEl) barEl.style.width = `${pctTimeLeft}%`;
    if (daysEl) daysEl.textContent = daysLeft === 0 ? 'Corte hoy' : `Faltan ${daysLeft} días`;
    if (pctEl) pctEl.textContent = `${pctTimeLeft} % del periodo`;
  }

  function syncTuDiaCard() {
    const card = document.querySelector('[data-widget-id="pulse"]');
    if (!card || typeof state === 'undefined') return;

    const items = [];
    const now = Date.now();

    (state.calendarEvents || [])
      .filter((ev) => new Date(ev.start || ev.date).getTime() >= now - 1800000)
      .sort((a, b) => new Date(a.start || a.date) - new Date(b.start || b.date))
      .slice(0, 2)
      .forEach((ev) => {
        const dt = new Date(ev.start || ev.date);
        const timeStr = dt.toLocaleTimeString('es-HN', { hour: '2-digit', minute: '2-digit' });
        const diffHrs = Math.max(0, Math.round((dt.getTime() - now) / 3600000));
        items.push({
          title: ev.title || 'Evento programado',
          sub: `${ev.source || 'Calendario'} · ${timeStr}`,
          pill: diffHrs === 0 ? 'Ahora' : diffHrs < 24 ? `En ${diffHrs} h` : dt.toLocaleDateString('es-HN', { day: 'numeric', month: 'short' }),
          pillClass: 'zd-pill'
        });
      });

    (state.plannedPayments || [])
      .filter((p) => p.type === 'expense' && p.nextDate)
      .sort((a, b) => new Date(a.nextDate) - new Date(b.nextDate))
      .slice(0, 2)
      .forEach((p) => {
        const dt = new Date(`${p.nextDate}T12:00:00`);
        const diffDays = Math.ceil((dt.getTime() - now) / 86400000);
        if (diffDays <= 7) {
          items.push({
            title: `${p.title} · ${fmtLempira(toHNL(p.amount, p.currency || 'USD'))}`,
            sub: `Planificado · ${p.nextDate}`,
            pill: diffDays <= 0 ? 'Vence hoy' : diffDays === 1 ? 'Mañana' : `En ${diffDays} d`,
            pillClass: 'zd-pill zd-pill-warning'
          });
        }
      });

    (state.todos || [])
      .filter((t) => !t.done && t.text)
      .slice(0, 2)
      .forEach((t) => {
        items.push({
          title: t.text,
          sub: 'Tarea pendiente',
          pill: 'Tarea',
          pillClass: 'zd-pill'
        });
      });

    const headerHTML = card.querySelector('.widget-header')?.outerHTML || '';
    if (!items.length) {
      card.innerHTML = `${headerHTML}
        <div class="zd-muted" style="padding:8px 0; margin:auto 0;">
          Todo al día · Sin eventos, pagos próximos ni tareas pendientes.
        </div>`;
      return;
    }

    const rowsHTML = items.slice(0, 3).map((it) => `
      <div class="zd-row">
        <div style="min-width:0; flex:1;">
          <div style="font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(it.title)}</div>
          <div class="zd-muted" style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(it.sub)}</div>
        </div>
        <span class="${it.pillClass}">${esc(it.pill)}</span>
      </div>
    `).join('');

    card.innerHTML = headerHTML + rowsHTML;
  }

  function syncUnifiedInboxCard() {
    const listEl = document.getElementById('zd-unified-inbox-list');
    if (!listEl) return;

    const allMails = (typeof state !== 'undefined' && Array.isArray(state.mails)) ? state.mails : [];
    const matching = allMails.filter((m) => {
      const src = (m.source || 'gmail').toLowerCase();
      return activeDashboardMailFilter === 'ALL' || src === activeDashboardMailFilter;
    });

    if (!matching.length) {
      const filterLabel = activeDashboardMailFilter === 'ALL' ? 'Gmail u Outlook' : activeDashboardMailFilter.toUpperCase();
      listEl.innerHTML = `
        <div class="nested-glass-card" style="display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap;">
          <div>
            <div style="font-weight:600; font-size:13px;">Sin correos reales en ${esc(filterLabel)}</div>
            <div class="zd-muted">Conecta o sincroniza tu bandeja en Panel de Vida para mostrar mensajes reales.</div>
          </div>
          <button type="button" class="glass-btn" data-jump-module="life-module" style="padding:6px 12px; font-size:12px;">Ir a Panel de Vida</button>
        </div>`;
      return;
    }

    listEl.innerHTML = allMails.slice(0, 5).map((mail, idx) => {
      const src = (mail.source || 'gmail').toLowerCase();
      const sender = mail.from || 'Remitente';
      const initial = sender.replace(/["<]/g, '').trim().charAt(0).toUpperCase() || 'M';
      const subject = mail.subject || '(Sin asunto)';
      const billInfo = typeof detectBillInMail === 'function' ? detectBillInMail(mail) : null;
      const visible = activeDashboardMailFilter === 'ALL' || src === activeDashboardMailFilter;

      return `
        <div class="zd-row zd-inbox-item" data-source="${esc(src)}" data-zd-mail-idx="${idx}" style="display:${visible ? 'flex' : 'none'}; cursor:pointer;">
          <div style="display:flex; gap:12px; align-items:center; min-width:0; flex:1;">
            <div class="zd-avatar-circle">${esc(initial)}</div>
            <div style="min-width:0; flex:1;">
              <div style="font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(sender)}</div>
              <div class="zd-muted" style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(subject)}</div>
            </div>
          </div>
          ${
            billInfo
              ? `<span class="zd-pill zd-pill-warning">Cobro · ${billInfo.currency === 'USD' ? '$' : 'L '}${billInfo.amount}</span>`
              : `<span class="zd-muted">${esc(mail.date ? String(mail.date).slice(0, 10) : src.toUpperCase())}</span>`
          }
        </div>
      `;
    }).join('');
  }

  function syncUpcomingBillsCard() {
    const listEl = document.getElementById('zd-upcoming-bills-list');
    const totalEl = document.getElementById('zd-upcoming-bills-total');
    if (!listEl || typeof state === 'undefined') return;

    const now = Date.now();
    const upcoming = (state.plannedPayments || [])
      .filter((p) => p.type === 'expense' && p.nextDate)
      .map((p) => {
        const dt = new Date(`${p.nextDate}T12:00:00`);
        const diffDays = Math.ceil((dt.getTime() - now) / 86400000);
        const amountHNL = toHNL(p.amount, p.currency || 'HNL');
        return { ...p, diffDays, amountHNL };
      })
      .filter((p) => p.diffDays >= -2 && p.diffDays <= 15)
      .sort((a, b) => a.diffDays - b.diffDays);

    const sumHNL = upcoming.reduce((acc, it) => acc + it.amountHNL, 0);
    if (totalEl) totalEl.textContent = formatMoneyGlobal(sumHNL);

    if (!upcoming.length) {
      listEl.innerHTML = '<div class="zd-muted" style="margin:auto 0;">Sin obligaciones programadas en los próximos 15 días.</div>';
      return;
    }

    listEl.innerHTML = upcoming.slice(0, 3).map((p) => {
      const badge = p.diffDays <= 0 ? 'Hoy' : p.diffDays === 1 ? 'Mañana' : `En ${p.diffDays} d`;
      const cls = p.diffDays <= 2 ? 'zd-pill zd-pill-danger' : 'zd-pill zd-pill-warning';
      return `
        <div class="zd-row">
          <div style="min-width:0; flex:1;">
            <div style="font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(p.title)}</div>
            <div class="zd-muted">${esc(formatMoneyGlobal(p.amountHNL))} · ${esc(p.nextDate)}</div>
          </div>
          <span class="${cls}">${esc(badge)}</span>
        </div>`;
    }).join('');
  }

  function syncDailyScoreCard() {
    const valEl = document.getElementById('zd-daily-score-val');
    const pillEl = document.getElementById('zd-daily-score-pill');
    const barEl = document.getElementById('zd-daily-score-bar');
    const subEl = document.getElementById('zd-daily-score-sub');
    const metaEl = document.getElementById('zd-daily-score-meta');
    if (!valEl || typeof state === 'undefined') return;

    const todos = state.todos || [];
    const todoRatio = todos.length ? todos.filter((t) => t.done).length / todos.length : 0.5;
    const habits = state.habits || [];
    const habitRatio = habits.length ? habits.filter((h) => h.done).length / habits.length : 0.5;
    const pomoSessions = Number(state.pomodoro?.sessionsToday) || 0;
    const pomoRatio = Math.min(1, pomoSessions / 2);

    const cfg = getAppSettings();
    const limitHNL = Math.max(1, Number(cfg.dailyBudget) || 500);
    const todayStr = new Date().toISOString().slice(0, 10);
    let spentToday = 0;
    (state.transactions || []).forEach((tx) => {
      if (tx.type === 'expense' && String(tx.date || '').startsWith(todayStr)) {
        spentToday += toHNL(tx.amount, tx.currency || 'HNL');
      }
    });
    const budgetRatio = spentToday <= limitHNL ? 1 : Math.max(0, 1 - (spentToday - limitHNL) / limitHNL);

    const score = Math.round((todoRatio * 30) + (habitRatio * 25) + (pomoRatio * 20) + (budgetRatio * 25));
    valEl.textContent = `${score} / 100`;
    if (pillEl) {
      pillEl.textContent = `${score} %`;
      pillEl.className = `zd-pill ${score >= 70 ? 'zd-pill-success' : score >= 45 ? 'zd-pill-warning' : 'zd-pill-danger'}`;
    }
    if (barEl) barEl.style.width = `${score}%`;
    if (subEl) {
      const doneT = todos.filter((t) => t.done).length;
      const doneH = habits.filter((h) => h.done).length;
      subEl.textContent = `Tareas ${doneT}/${todos.length} · Hábitos ${doneH}/${habits.length}`;
    }
    if (metaEl) metaEl.textContent = `${pomoSessions} sesión(es) enfoque hoy`;
  }

  function initNewDashboardWidgets() {
    if (window.__zdNewWidgetsBound) return;
    window.__zdNewWidgetsBound = true;

    document.querySelectorAll('[data-zd-mail-filter]').forEach((chip) => {
      chip.addEventListener('click', () => syncUnifiedInboxCard());
    });

    document.getElementById('zd-open-immersive-focus-btn')?.addEventListener('click', () => {
      if (typeof openFocusMode === 'function') openFocusMode();
      else document.getElementById('open-focus-mode-btn')?.click();
    });

    const kindSel = document.getElementById('zd-qc-kind');
    const amtInp = document.getElementById('zd-qc-amount');
    kindSel?.addEventListener('change', () => {
      const needsAmount = kindSel.value === 'expense' || kindSel.value === 'income';
      if (amtInp) amtInp.style.display = needsAmount ? '' : 'none';
    });

    document.getElementById('zd-quick-capture-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const kind = kindSel?.value || 'todo';
      const text = document.getElementById('zd-qc-text')?.value.trim() || '';
      const rawAmount = parseFloat(amtInp?.value || '0');
      if (!text) return;

      if (kind === 'todo') {
        const todoInp = document.getElementById('todo-input');
        const todoForm = document.getElementById('todo-form');
        if (todoInp && todoForm) {
          todoInp.value = text;
          todoForm.requestSubmit();
        }
      } else if (kind === 'note') {
        const pad = document.getElementById('quick-scratchpad-input');
        if (pad) {
          pad.value = (pad.value ? `${pad.value}\n` : '') + `• ${text}`;
          pad.dispatchEvent(new Event('input'));
          if (typeof showToast === 'function') showToast('Nota guardada y sincronizada.');
        }
      } else if (kind === 'expense' || kind === 'income') {
        if (!rawAmount || rawAmount <= 0) {
          if (typeof showToast === 'function') showToast('Ingresa un monto válido.');
          return;
        }
        const cur = getAppSettings().baseCurrency || 'HNL';
        const acc = (state.accounts || []).find((a) => a.currency === cur) || state.accounts?.[0] || null;
        const cat = (state.categories || []).find((c) => c.type === kind) || state.categories?.[0] || null;
        const finalCur = acc?.currency || cur;
        const finalAmt = (acc && acc.currency !== cur && typeof convertCurrency === 'function')
          ? convertCurrency(rawAmount, cur, acc.currency)
          : rawAmount;
        const txDate = new Date().toISOString().slice(0, 10);
        let txId = `tx-${Date.now()}`;

        if (typeof sb !== 'undefined' && state.user) {
          const { data } = await sb.from('finance_transactions').insert({
            user_id: state.user.id,
            account_id: (acc && typeof isUUID === 'function' && isUUID(acc.id)) ? acc.id : null,
            category_id: (cat && typeof isUUID === 'function' && isUUID(cat.id)) ? cat.id : null,
            type: kind,
            amount: finalAmt,
            currency: finalCur,
            description: text,
            tx_date: txDate,
            is_recurring: false
          }).select().single();
          if (data?.id) txId = data.id;
        }
        if (acc) {
          acc.balance = Number(acc.balance || 0) + (kind === 'income' ? finalAmt : -finalAmt);
          if (typeof sb !== 'undefined' && state.user && typeof isUUID === 'function' && isUUID(acc.id)) {
            await sb.from('finance_accounts').update({ balance: acc.balance }).eq('id', acc.id);
          }
        }
        state.transactions.unshift({
          id: txId,
          accountId: acc?.id || '',
          categoryId: cat?.id || '',
          type: kind,
          amount: finalAmt,
          currency: finalCur,
          description: text,
          recurring: false,
          date: txDate
        });
        if (typeof renderFinanceModule === 'function') renderFinanceModule();
        if (typeof showToast === 'function') showToast(`${kind === 'income' ? 'Ingreso' : 'Gasto'} registrado en Supabase.`);
      }

      e.target.reset();
      if (amtInp) amtInp.style.display = (kindSel?.value === 'todo' || kindSel?.value === 'note') ? 'none' : '';
      runAllSyncs();
    });
  }

  async function syncParleysTodayCard() {
    const card = document.querySelector('[data-widget-id="parleys-today"]');
    if (!card) return;

    let matches = (typeof state !== 'undefined' && Array.isArray(state.parleysMatches) && state.parleysMatches.length)
      ? state.parleysMatches
      : cachedParleysData;

    if (!matches) {
      try {
        const res = await fetch('./data/parleys.json', { cache: 'no-store' });
        if (res.ok) {
          const json = await res.json();
          matches = Array.isArray(json) ? json : (json.matches || json.games || []);
          cachedParleysData = matches;
        }
      } catch (_) {}
    }

    if (!Array.isArray(matches) || !matches.length) return;

    const topPicks = matches.slice(0, 2);
    const rowsHTML = topPicks.map((m) => {
      const home = m.homeTeam || m.home || 'Local';
      const away = m.awayTeam || m.away || 'Visita';
      const league = m.league || 'Liga';
      const pick = m.bestPick || m.pick || '1X';
      const odd = Number(m.bestOdd || m.odd || 1.5).toFixed(2);
      const isMarket = Boolean(m.isMarketOdd || m.oddSource === 'market');

      return `
        <div class="zd-row">
          <div style="min-width:0; flex:1;">
            <div style="font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(home)} – ${esc(away)}</div>
            <div class="zd-muted">${esc(league)} · ${esc(pick)}</div>
          </div>
          <div style="text-align:right;">
            <strong>${odd}</strong>
            <div><span class="zd-pill ${isMarket ? 'zd-pill-success' : 'zd-pill-warning'}">${isMarket ? 'Mercado' : 'Estimada'}</span></div>
          </div>
        </div>
      `;
    }).join('');

    card.innerHTML = `
      <div class="zd-row">
        <h3 class="zd-section-label">Parleys · hoy</h3>
        <span class="zd-muted" style="font-size:11px;">Top picks del día</span>
      </div>
      ${rowsHTML}
      <div class="zd-muted" style="font-size:11px; margin-top:auto;">Estimada: calculada por Zen Deck, no es cuota de casa.</div>
    `;
  }

  function syncCurrencyCard() {
    const rateText = document.getElementById('exchange-rate-value')?.textContent || '';
    const match = rateText.match(/([\d.]+)/);
    if (match) {
      const usdHnl = parseFloat(match[1]);
      if (usdHnl > 0) {
        const usdEl = document.getElementById('zd-rate-usd');
        const eurEl = document.getElementById('zd-rate-eur');
        const mxnEl = document.getElementById('zd-rate-mxn');
        if (usdEl) usdEl.textContent = `L ${usdHnl.toFixed(2)}`;
        if (eurEl) eurEl.textContent = `L ${(usdHnl * 1.064).toFixed(2)}`;
        if (mxnEl) mxnEl.textContent = `L ${(usdHnl * 0.055).toFixed(2)}`;
      }
    }
    const updEl = document.getElementById('zd-rates-updated');
    if (updEl) {
      const now = new Date();
      updEl.textContent = `Actualizado a las ${String(now.getHours()).padStart(2, '0')}:00`;
    }
  }

  async function syncWeatherCard() {
    const tempText = document.getElementById('weather-temp')?.textContent || '';
    const descText = document.getElementById('weather-desc')?.textContent || '';
    const cleanTemp = tempText.replace('C', '').trim();
    if (cleanTemp && cleanTemp !== '--°') {
      const tempTarget = document.getElementById('zd-weather-temp');
      if (tempTarget) tempTarget.textContent = cleanTemp;
    }
    if (descText && !descText.includes('Cargando')) {
      const descTarget = document.getElementById('zd-weather-desc');
      if (descTarget) descTarget.textContent = descText;
    }

    const city = typeof state !== 'undefined' && state.weatherCity ? state.weatherCity : { lat: 15.5042, lon: -88.025 };
    const fKey = `${city.lat},${city.lon}`;
    if (lastForecastKey === fKey) return;

    try {
      const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&daily=temperature_2m_max&forecast_days=4&timezone=auto`);
      if (!res.ok) return;
      const data = await res.json();
      const times = data?.daily?.time || [];
      const maxTemps = data?.daily?.temperature_2m_max || [];
      if (times.length >= 4 && maxTemps.length >= 4) {
        lastForecastKey = fKey;
        const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
        const summary = [1, 2, 3].map((i) => {
          const d = new Date(`${times[i]}T12:00:00`);
          return `${dayNames[d.getDay()]} ${Math.round(maxTemps[i])}°`;
        }).join(' · ');

        const weatherCard = document.querySelector('[data-widget-id="weather"]');
        const footerLine = weatherCard?.querySelector(':scope > .zd-muted');
        if (footerLine && summary) footerLine.textContent = summary;
      }
    } catch (_) {}
  }

  function ensureAmbientOrbs() {
    const shell = document.getElementById('app-view');
    if (!shell || shell.querySelector('.orb.o1')) return;
    const o1 = document.createElement('div');
    o1.className = 'orb o1';
    o1.setAttribute('aria-hidden', 'true');
    const o2 = document.createElement('div');
    o2.className = 'orb o2';
    o2.setAttribute('aria-hidden', 'true');
    shell.prepend(o2);
    shell.prepend(o1);
  }

function bindCardSpotlight() {
    const cardSelector = '.zen-widget, .match-card, .auto-parley-card, .catra-boost-card, .slip-card, .module-banner-card, .parleys-header-card';
    let lastCard = null;

    document.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const card = e.target.closest(cardSelector);
      if (lastCard && lastCard !== card) {
        lastCard.style.removeProperty('--rx');
        lastCard.style.removeProperty('--ry');
      }
      lastCard = card;
      if (!card || card.classList.contains('dragging')) return;

      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      card.style.setProperty('--mx', `${Math.round(x)}px`);
      card.style.setProperty('--my', `${Math.round(y)}px`);

      // Tilt 3D sutil (máximo ±2.2 grados)
      const px = (x / Math.max(1, rect.width)) - 0.5;
      const py = (y / Math.max(1, rect.height)) - 0.5;
      card.style.setProperty('--rx', `${(-py * 4.4).toFixed(2)}deg`);
      card.style.setProperty('--ry', `${(px * 4.4).toFixed(2)}deg`);
    }, { passive: true });
  }

  function initThemeToggle() {
    if (window.__zdThemeBound) return;
    window.__zdThemeBound = true;

    const applyTheme = (mode) => {
      document.body.setAttribute('data-theme', mode);
      localStorage.setItem('zd_color_theme', mode);
    };

    const saved = localStorage.getItem('zd_color_theme') || 'dark';
    applyTheme(saved);

    document.addEventListener('click', (e) => {
      if (!e.target.closest('#zd-theme-toggle-btn')) return;
      const next = document.body.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      applyTheme(next);
      if (typeof showToast === 'function') {
        showToast(next === 'light' ? 'Modo claro activado' : 'Modo oscuro activado');
      }
    });
  }

  function injectInitialSkeletons() {
    if (typeof state !== 'undefined' && state.hydrationComplete) return;
    ['#zd-tu-dia-list', '#zd-unified-inbox-list'].forEach((sel) => {
      const box = document.querySelector(sel);
      if (box && !box.children.length) {
        box.innerHTML = `
          <div class="zd-skeleton zd-skeleton-line w-80"></div>
          <div class="zd-skeleton zd-skeleton-line w-60"></div>
          <div class="zd-skeleton zd-skeleton-line w-40"></div>
        `;
      }
    });
  }

  function initMobileSheetAndSwipes() {
    if (window.__zdTouchGesturesBound) return;
    window.__zdTouchGesturesBound = true;

    // 1. Arrastre hacia abajo para cerrar el Bottom Sheet en iPhone
    const sheet = document.getElementById('mobile-more-sheet');
    const card = sheet?.querySelector('.mobile-sheet-card');
    if (sheet && card) {
      let startY = 0;
      let deltaY = 0;
      card.addEventListener('touchstart', (e) => {
        if (card.scrollTop > 0) return;
        startY = e.touches[0].clientY;
        deltaY = 0;
        card.style.transition = 'none';
      }, { passive: true });

      card.addEventListener('touchmove', (e) => {
        if (!startY) return;
        deltaY = Math.max(0, e.touches[0].clientY - startY);
        card.style.setProperty('--sheet-dy', `${deltaY}px`);
      }, { passive: true });

      card.addEventListener('touchend', () => {
        card.style.transition = '';
        if (deltaY > 95) {
          sheet.classList.add('hidden');
        }
        card.style.removeProperty('--sheet-dy');
        startY = 0;
        deltaY = 0;
      });
    }

    // 2. Swipe horizontal en tareas para completar rápido en móvil
    let swipeEl = null;
    let sx = 0;
    let sy = 0;
    let dx = 0;

    document.addEventListener('touchstart', (e) => {
      const row = e.target.closest('#todo-list li, .zd-inbox-item');
      if (!row) return;
      swipeEl = row;
      swipeEl.classList.add('zd-swipe-item');
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      dx = 0;
    }, { passive: true });

    document.addEventListener('touchmove', (e) => {
      if (!swipeEl) return;
      const curX = e.touches[0].clientX - sx;
      const curY = e.touches[0].clientY - sy;
      if (Math.abs(curY) > Math.abs(curX)) return;
      dx = Math.max(-90, Math.min(90, curX));
      swipeEl.style.transform = `translateX(${dx}px)`;
    }, { passive: true });

    document.addEventListener('touchend', () => {
      if (!swipeEl) return;
      const target = swipeEl;
      target.style.transform = '';
      if (dx > 68) {
        const cb = target.querySelector('input[type="checkbox"]');
        if (cb) cb.click();
      } else if (dx < -68) {
        const del = target.querySelector('.icon-btn, button');
        if (del) del.click();
      }
      swipeEl = null;
      dx = 0;
    });
  }

  function syncNotificationBadge() {
    const notifBtn = document.getElementById('zd-notifications-btn');
    if (!notifBtn || typeof state === 'undefined') return;
    const pendingReminders = (state.reminders || []).filter((r) => !r.done).length;
    const dueBills = (state.plannedPayments || []).filter((p) => p.type === 'expense').length;
    const totalAlerts = pendingReminders + dueBills;
    notifBtn.setAttribute(
      'aria-label',
      totalAlerts > 0 ? `Notificaciones, ${totalAlerts} pendientes` : 'Sin notificaciones pendientes'
    );
    const dot = notifBtn.querySelector('.zd-notif-dot');
    if (dot) dot.style.display = totalAlerts > 0 ? 'block' : 'none';
  }

  function initSidebarToggle() {
    if (window.__zdSidebarToggleBound) return;
    window.__zdSidebarToggleBound = true;

    const applySidebarState = (collapsed) => {
      document.body.classList.toggle('zd-sidebar-collapsed', collapsed);
      const btn = document.getElementById('zd-toggle-sidebar-btn');
      if (btn) {
        const label = collapsed ? 'Mostrar barra lateral' : 'Ocultar barra lateral';
        btn.setAttribute('title', label);
        btn.setAttribute('aria-label', label);
      }
    };

    const saved = localStorage.getItem('zd_sidebar_collapsed') === '1';
    applySidebarState(saved);

    document.addEventListener('click', (e) => {
      const toggleBtn = e.target.closest('#zd-toggle-sidebar-btn');
      if (!toggleBtn) return;
      const next = !document.body.classList.contains('zd-sidebar-collapsed');
      localStorage.setItem('zd_sidebar_collapsed', next ? '1' : '0');
      applySidebarState(next);
    });
  }

  function ensureWidgetResizeButtons() {
    document.querySelectorAll('.bento-grid .zen-widget').forEach((widget) => {
      if (widget.querySelector('.resize-btn')) return;
      const header = widget.querySelector('.widget-header, :scope > .zd-row:first-child');
      if (!header) return;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'resize-btn zd-auto-resize';
      btn.title = 'Cambiar tamaño del panel';
      btn.setAttribute('aria-label', 'Cambiar tamaño del panel');
      btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';

      const actionsWrap = header.querySelector('.widget-actions');
      if (actionsWrap) {
        actionsWrap.prepend(btn);
      } else {
        header.appendChild(btn);
      }
    });
  }

  function bindNavigationAndActions() {
    document.getElementById('zd-search-trigger-btn')?.addEventListener('click', () => {
      document.getElementById('open-cmd-palette-btn')?.click();
    });

    document.getElementById('zd-new-action-btn')?.addEventListener('click', () => {
      document.getElementById('open-widget-modal-btn')?.click();
    });

    document.getElementById('zd-mobile-fab-btn')?.addEventListener('click', () => {
      document.getElementById('open-widget-modal-btn')?.click();
    });

    document.getElementById('zd-unified-inbox-list')?.addEventListener('click', (e) => {
      const row = e.target.closest('[data-zd-mail-idx]');
      if (!row || typeof state === 'undefined' || !Array.isArray(state.mails)) return;
      const idx = Number(row.getAttribute('data-zd-mail-idx'));
      const mail = state.mails[idx];
      if (mail && typeof openMailPreviewModal === 'function') {
        openMailPreviewModal(mail);
      }
    });

    document.querySelectorAll('[data-zd-mail-filter]').forEach((chip) => {
      chip.addEventListener('click', () => {
        activeDashboardMailFilter = chip.getAttribute('data-zd-mail-filter') || 'ALL';
        document.querySelectorAll('[data-zd-mail-filter]').forEach((c) => {
          c.classList.remove('active');
          c.classList.add('zd-pill-outline');
        });
        chip.classList.add('active');
        chip.classList.remove('zd-pill-outline');

        document.querySelectorAll('#zd-unified-inbox-list .zd-inbox-item').forEach((row) => {
          const itemSrc = row.getAttribute('data-source') || 'gmail';
          row.style.display = (activeDashboardMailFilter === 'ALL' || itemSrc === activeDashboardMailFilter) ? 'flex' : 'none';
        });
      });
    });

    document.getElementById('zd-dashboard-add-task-btn')?.addEventListener('click', () => {
      const input = document.getElementById('todo-input');
      if (input) {
        input.scrollIntoView({ behavior: 'smooth', block: 'center' });
        input.focus();
      }
    });

    document.querySelectorAll('.zd-mob-tab[data-mob-target]').forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.getAttribute('data-mob-target');
        if (target === 'MORE') {
          document.getElementById('mobile-more-sheet')?.classList.remove('hidden');
          return;
        }
        const desktopNavBtn = document.querySelector(`.zd-sidebar-nav .nav-pill[data-target="${target}"]`);
        if (desktopNavBtn) desktopNavBtn.click();

        document.querySelectorAll('.zd-mob-tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
      });
    });

    document.querySelectorAll('.zd-sidebar-nav .nav-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        const target = pill.getAttribute('data-target');
        document.querySelectorAll('.zd-mob-tab').forEach((t) => {
          t.classList.toggle('active', t.getAttribute('data-mob-target') === target);
        });
      });
    });
  }

  function hookLiveRenderers() {
    ['updatePulseWidget', 'renderLifeModule', 'renderFinanceModule'].forEach((fnName) => {
      const orig = window[fnName];
      if (typeof orig === 'function' && !orig.__zdHooked) {
        const wrapped = function (...args) {
          const res = orig.apply(this, args);
          runAllSyncs();
          return res;
        };
        wrapped.__zdHooked = true;
        window[fnName] = wrapped;
      }
    });
  }

  /* ==========================================================================
     FASE 2 — BLOQUE A: NOTIFICACIONES, ALERTA AUTOMÁTICA, PRESUPUESTO DIARIO,
     DISEÑOS GUARDADOS Y AJUSTES DE MONEDA / IDIOMA / FECHA
     ========================================================================== */
  const DEFAULT_APP_SETTINGS = {
    baseCurrency: 'HNL',
    locale: 'es-HN',
    dateFormat: 'dd/MM/yyyy',
    dailyBudget: 500,
    parleyMonthlyCap: 2000,
    favoriteTeams: []
  };

  const DEFAULT_PRESET_LAYOUTS = {
    default: { hidden: [] },
    trabajo: { hidden: ['parleys-today'] },
    casa: { hidden: ['currency'] },
    finde: { hidden: ['currency', 'unified-inbox'] }
  };

  function getAppSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem('zd_app_settings') || '{}');
      return { ...DEFAULT_APP_SETTINGS, ...saved };
    } catch {
      return { ...DEFAULT_APP_SETTINGS };
    }
  }

  function saveAppSettings(nextPartial) {
    const updated = { ...getAppSettings(), ...nextPartial };
    localStorage.setItem('zd_app_settings', JSON.stringify(updated));
    window.zdAppSettings = updated;

    if (typeof sb !== 'undefined' && typeof state !== 'undefined' && state.user?.id) {
      sb.from('profiles')
        .update({ app_settings: updated })
        .eq('id', state.user.id)
        .then(() => {})
        .catch(() => {});
    }
    runAllSyncs();
    return updated;
  }

  function formatMoneyGlobal(amountHNL) {
    const cfg = getAppSettings();
    const targetCur = cfg.baseCurrency || 'HNL';
    let val = Number(amountHNL) || 0;
    if (targetCur !== 'HNL' && typeof convertCurrency === 'function') {
      val = convertCurrency(val, 'HNL', targetCur);
    }
    const symMap = { HNL: 'L ', USD: '$', EUR: '€', MXN: 'MX$' };
    const prefix = symMap[targetCur] || `${targetCur} `;
    return prefix + val.toLocaleString(cfg.locale || 'es-HN', {
      minimumFractionDigits: targetCur === 'HNL' ? 0 : 2,
      maximumFractionDigits: targetCur === 'HNL' ? 0 : 2
    });
  }

  function formatDateGlobal(dateInput) {
    const cfg = getAppSettings();
    const d = dateInput ? new Date(dateInput) : new Date();
    if (Number.isNaN(d.getTime())) return String(dateInput || '');
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    if (cfg.dateFormat === 'MM/dd/yyyy') return `${mm}/${dd}/${yyyy}`;
    if (cfg.dateFormat === 'yyyy-MM-dd') return `${yyyy}-${mm}-${dd}`;
    return `${dd}/${mm}/${yyyy}`;
  }

  window.zdFormatMoney = formatMoneyGlobal;
  window.zdFormatDate = formatDateGlobal;
  window.zdGetAppSettings = getAppSettings;

  function getStoredNotifications() {
    try {
      return JSON.parse(localStorage.getItem('zd_notif_history') || '[]');
    } catch {
      return [];
    }
  }

  function pushAppNotification({ category = 'system', title, body, module = 'dashboard-module', dedupeKey = '' }) {
    const list = getStoredNotifications();
    if (dedupeKey && list.some((n) => n.dedupeKey === dedupeKey)) return;

    const item = {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      dedupeKey,
      category,
      title,
      body,
      module,
      is_read: false,
      created_at: new Date().toISOString()
    };

    const next = [item, ...list].slice(0, 60);
    localStorage.setItem('zd_notif_history', JSON.stringify(next));
    syncNotificationBadge();

    if (typeof sb !== 'undefined' && typeof state !== 'undefined' && state.user?.id) {
      sb.from('app_notifications')
        .insert({
          user_id: state.user.id,
          category,
          title,
          body,
          module,
          is_read: false
        })
        .then(() => {})
        .catch(() => {});
    }
  }

  window.pushZenNotification = pushAppNotification;

  async function checkAutomationHealth() {
    try {
      const resp = await fetch(`./data/parleys.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      const todayTag = new Date().toISOString().slice(0, 10);

      if (data.stale === true || Number(data.total_matches || 0) === 0) {
        pushAppNotification({
          category: 'automation_error',
          title: 'Fallo en actualización automática de Parleys',
          body: `El scraper reportó datos desactualizados o sin partidos (${data.updated_at || 'sin fecha'}). Revisa ODDS_API_KEY o GitHub Actions.`,
          module: 'parleys-module',
          dedupeKey: `parleys-stale-${todayTag}`
        });
      }
    } catch (err) {
      const todayTag = new Date().toISOString().slice(0, 10);
      pushAppNotification({
        category: 'automation_error',
        title: 'Error al leer datos automáticos',
        body: `No se pudo cargar data/parleys.json (${err.message}).`,
        module: 'parleys-module',
        dedupeKey: `parleys-fetch-err-${todayTag}`
      });
    }
  }

  function renderNotificationHistory(filter = 'ALL') {
    const container = document.getElementById('zd-notif-history-list');
    if (!container) return;

    const all = getStoredNotifications();
    const filtered = filter === 'ALL' ? all : all.filter((n) => n.category === filter);

    if (!filtered.length) {
      container.innerHTML = '<div class="zd-muted" style="text-align:center; padding:24px 8px;">No hay notificaciones registradas en esta categoría.</div>';
      return;
    }

    container.innerHTML = filtered.map((n) => `
      <div class="zd-notif-item ${n.is_read ? '' : 'unread'} ${n.category === 'automation_error' ? 'error' : ''}" data-notif-id="${esc(n.id)}" data-notif-mod="${esc(n.module || 'dashboard-module')}">
        <div style="min-width:0; flex:1;">
          <div style="display:flex; align-items:center; gap:6px; margin-bottom:3px;">
            <strong style="font-size:13px;">${esc(n.title)}</strong>
            ${n.category === 'automation_error' ? '<span class="zd-pill zd-pill-danger">Fallo auto</span>' : ''}
          </div>
          <div class="zd-muted" style="line-height:1.4;">${esc(n.body)}</div>
          <div class="zd-muted" style="font-size:11px; margin-top:4px;">${esc(formatDateGlobal(n.created_at))}</div>
        </div>
        <button type="button" class="glass-btn" data-open-notif-mod="${esc(n.module || 'dashboard-module')}" style="padding:4px 9px; font-size:11px;">Ir</button>
      </div>
    `).join('');
  }

  function syncNotificationBadge() {
    const notifBtn = document.getElementById('zd-notifications-btn');
    const badge = document.getElementById('zd-notif-badge');
    if (!notifBtn) return;

    const unreadCount = getStoredNotifications().filter((n) => !n.is_read).length;
    if (badge) {
      badge.textContent = unreadCount > 9 ? '9+' : String(unreadCount);
      badge.classList.toggle('hidden', unreadCount === 0);
    }
    notifBtn.setAttribute(
      'aria-label',
      unreadCount > 0 ? `Notificaciones (${unreadCount} sin leer)` : 'Centro de notificaciones'
    );
  }

  function syncDailyBudgetCard() {
    const cfg = getAppSettings();
    const dailyLimitHNL = Math.max(1, Number(cfg.dailyBudget) || 500);
    const todayStr = new Date().toISOString().slice(0, 10);

    let spentTodayHNL = 0;
    let txCount = 0;
    if (typeof state !== 'undefined' && Array.isArray(state.transactions)) {
      state.transactions.forEach((tx) => {
        if (tx.type !== 'expense') return;
        if (!String(tx.date || '').startsWith(todayStr)) return;
        spentTodayHNL += toHNL(tx.amount, tx.currency || 'HNL');
        txCount += 1;
      });
    }

    const pct = Math.min(100, Math.round((spentTodayHNL / dailyLimitHNL) * 100));
    const remainingHNL = Math.max(0, dailyLimitHNL - spentTodayHNL);

    const valEl = document.getElementById('zd-daily-spent-val');
    const subEl = document.getElementById('zd-daily-budget-sub');
    const barEl = document.getElementById('zd-daily-budget-bar');
    const countEl = document.getElementById('zd-daily-tx-count');
    const pctEl = document.getElementById('zd-daily-budget-pct');
    const badgeEl = document.getElementById('zd-daily-budget-badge');

    if (valEl) valEl.textContent = formatMoneyGlobal(spentTodayHNL);
    if (subEl) {
      subEl.textContent = `Presupuesto: ${formatMoneyGlobal(dailyLimitHNL)} · Disponible: ${formatMoneyGlobal(remainingHNL)}`;
    }
    if (barEl) {
      barEl.style.width = `${pct}%`;
      barEl.style.background = pct >= 100 ? '#EF4444' : pct >= 80 ? '#F59E0B' : '';
    }
    if (countEl) countEl.textContent = `${txCount} movimiento(s) hoy`;
    if (pctEl) pctEl.textContent = `${pct} % usado`;
    if (badgeEl) {
      if (spentTodayHNL > dailyLimitHNL) {
        badgeEl.textContent = 'Excedido';
        badgeEl.className = 'zd-pill zd-pill-danger';
      } else if (pct >= 80) {
        badgeEl.textContent = 'Cerca del límite';
        badgeEl.className = 'zd-pill zd-pill-warning';
      } else {
        badgeEl.textContent = 'Dentro de meta';
        badgeEl.className = 'zd-pill zd-pill-success';
      }
    }
  }

  function applyDashboardPreset(presetKey) {
    let presets = { ...DEFAULT_PRESET_LAYOUTS };
    try {
      presets = { ...presets, ...JSON.parse(localStorage.getItem('zd_saved_presets') || '{}') };
    } catch {}

    const target = presets[presetKey] || { hidden: [] };
    const hiddenSet = new Set(target.hidden || []);
    const grid = document.querySelector('#dashboard-module .bento-grid');
    if (!grid) return;

    grid.querySelectorAll('.zen-widget').forEach((w) => {
      const id = w.getAttribute('data-widget-id');
      if (['pomodoro', 'habits', 'scratchpad', 'links', 'reminders'].includes(id)) return;
      w.style.display = hiddenSet.has(id) ? 'none' : '';
    });

    if (Array.isArray(target.order)) {
      target.order.forEach((id) => {
        const el = grid.querySelector(`.zen-widget[data-widget-id="${id}"]`);
        if (el) grid.appendChild(el);
      });
    }

    localStorage.setItem('zd_active_preset', presetKey);
    document.querySelectorAll('.zd-preset-chip').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-preset-name') === presetKey);
    });
  }

  function initPhase2BlockA() {
    if (window.__zdPhase2ABound) return;
    window.__zdPhase2ABound = true;

    // 1. Cargar valores actuales en los controles de ajustes regionales
    const cfg = getAppSettings();
    const curSel = document.getElementById('zd-setting-currency');
    const locSel = document.getElementById('zd-setting-locale');
    const dfSel = document.getElementById('zd-setting-date-format');
    const dbInput = document.getElementById('zd-setting-daily-budget');

    if (curSel) {
      curSel.value = cfg.baseCurrency;
      curSel.addEventListener('change', () => saveAppSettings({ baseCurrency: curSel.value }));
    }
    if (locSel) {
      locSel.value = cfg.locale;
      locSel.addEventListener('change', () => saveAppSettings({ locale: locSel.value }));
    }
    if (dfSel) {
      dfSel.value = cfg.dateFormat;
      dfSel.addEventListener('change', () => saveAppSettings({ dateFormat: dfSel.value }));
    }
    if (dbInput) {
      dbInput.value = cfg.dailyBudget;
      dbInput.addEventListener('change', () => saveAppSettings({ dailyBudget: Math.max(0, Number(dbInput.value) || 0) }));
    }

    // 2. Centro de notificaciones
    let activeNotifFilter = 'ALL';
    document.getElementById('zd-notifications-btn')?.addEventListener('click', () => {
      renderNotificationHistory(activeNotifFilter);
      document.getElementById('zd-notif-center-modal')?.classList.remove('hidden');
    });

    document.getElementById('zd-close-notif-modal-btn')?.addEventListener('click', () => {
      document.getElementById('zd-notif-center-modal')?.classList.add('hidden');
    });

    document.getElementById('zd-notif-mark-all-btn')?.addEventListener('click', () => {
      const updated = getStoredNotifications().map((n) => ({ ...n, is_read: true }));
      localStorage.setItem('zd_notif_history', JSON.stringify(updated));
      syncNotificationBadge();
      renderNotificationHistory(activeNotifFilter);
    });

    document.getElementById('zd-notif-clear-btn')?.addEventListener('click', () => {
      localStorage.setItem('zd_notif_history', '[]');
      syncNotificationBadge();
      renderNotificationHistory(activeNotifFilter);
    });

    document.querySelectorAll('[data-notif-filter]').forEach((chip) => {
      chip.addEventListener('click', () => {
        activeNotifFilter = chip.getAttribute('data-notif-filter') || 'ALL';
        document.querySelectorAll('[data-notif-filter]').forEach((c) => {
          c.classList.remove('active');
          c.classList.add('zd-pill-outline');
        });
        chip.classList.add('active');
        chip.classList.remove('zd-pill-outline');
        renderNotificationHistory(activeNotifFilter);
      });
    });

    document.getElementById('zd-notif-history-list')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-open-notif-mod]');
      if (!btn) return;
      const mod = btn.getAttribute('data-open-notif-mod');
      document.getElementById('zd-notif-center-modal')?.classList.add('hidden');
      if (typeof switchModule === 'function' && mod) switchModule(mod);
    });

    // 3. Diseños guardados del Panel Principal
    document.querySelectorAll('.zd-preset-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const name = chip.getAttribute('data-preset-name') || 'default';
        applyDashboardPreset(name);
      });
    });

    document.getElementById('zd-save-current-preset-btn')?.addEventListener('click', () => {
      const activeKey = localStorage.getItem('zd_active_preset') || 'default';
      const grid = document.querySelector('#dashboard-module .bento-grid');
      if (!grid) return;

      const order = [];
      const hidden = [];
      grid.querySelectorAll('.zen-widget').forEach((w) => {
        const id = w.getAttribute('data-widget-id');
        if (!id || ['pomodoro', 'habits', 'scratchpad', 'links', 'reminders'].includes(id)) return;
        order.push(id);
        if (w.style.display === 'none' || w.classList.contains('hidden')) hidden.push(id);
      });

      let presets = { ...DEFAULT_PRESET_LAYOUTS };
      try {
        presets = { ...presets, ...JSON.parse(localStorage.getItem('zd_saved_presets') || '{}') };
      } catch {}
      presets[activeKey] = { order, hidden };
      localStorage.setItem('zd_saved_presets', JSON.stringify(presets));

      if (typeof sb !== 'undefined' && typeof state !== 'undefined' && state.user?.id) {
        sb.from('profiles')
          .update({ saved_presets: presets })
          .eq('id', state.user.id)
          .then(() => {})
          .catch(() => {});
      }
      if (typeof showToast === 'function') {
        showToast(`Distribución "${activeKey}" guardada`);
      }
    });

    const savedPreset = localStorage.getItem('zd_active_preset') || 'default';
    applyDashboardPreset(savedPreset);
    checkAutomationHealth();
  }

  function runAllSyncs() {
    updateHeaderAndSubtitle();
    syncWeatherCard();
    syncCurrencyCard();
    syncNetworthCard();
    syncQuincenaCard();
    syncDailyBudgetCard();
    syncTuDiaCard();
    syncUnifiedInboxCard();
    syncParleysTodayCard();
    syncUpcomingBillsCard();
    syncDailyScoreCard();
  }

  window.syncZenMockupDashboard = runAllSyncs;

  function bootMockupUI() {
    if (window.__zdMockupBooted) return;
    window.__zdMockupBooted = true;

    ensureAmbientOrbs();
    initSidebarToggle();
    initThemeToggle();
    injectInitialSkeletons();
    initMobileSheetAndSwipes();
    ensureWidgetResizeButtons();
    bindCardSpotlight();
    bindNavigationAndActions();
    initPhase2BlockA();
    initNewDashboardWidgets();
    hookLiveRenderers();
    runAllSyncs();
    syncNotificationBadge();
    setTimeout(() => {
      ensureWidgetResizeButtons();
      hookLiveRenderers();
      runAllSyncs();
      syncNotificationBadge();
    }, 1200);
    setTimeout(() => {
      ensureWidgetResizeButtons();
      runAllSyncs();
    }, 3200);
    setInterval(() => {
      runAllSyncs();
      syncNotificationBadge();
    }, 15000);
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', bootMockupUI);
  } else {
    bootMockupUI();
  }
})();

