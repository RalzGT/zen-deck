/* ==========================================================================
   10. PANEL DE VIDA (GMAIL, OUTLOOK, APPLE .ICS, AGENDA AGRUPADA Y BRIEFING)
   ========================================================================== */
function getEventTimeRange(ev) {
  const startMs = new Date(ev.start).getTime();
  if (!Number.isFinite(startMs)) return null;
  if (ev.isAllDay) {
    return { startMs, endMs: startMs + 86400000, isAllDay: true };
  }
  let endMs = ev.end ? new Date(ev.end).getTime() : NaN;
  if (!Number.isFinite(endMs) || endMs <= startMs) {
    endMs = startMs + 3600000;
  }
  return { startMs, endMs, isAllDay: false };
}

function detectCalendarOverlaps(events) {
  const timed = events
    .map((ev) => ({ ev, range: getEventTimeRange(ev) }))
    .filter((item) => item.range && !item.range.isAllDay)
    .sort((a, b) => a.range.startMs - b.range.startMs);

  const overlapMap = new Map();
  let pairCount = 0;

  for (let i = 0; i < timed.length; i++) {
    for (let j = i + 1; j < timed.length; j++) {
      const a = timed[i];
      const b = timed[j];
      if (b.range.startMs >= a.range.endMs) break;
      pairCount++;
      if (!overlapMap.has(a.ev.id)) overlapMap.set(a.ev.id, new Set());
      if (!overlapMap.has(b.ev.id)) overlapMap.set(b.ev.id, new Set());
      overlapMap.get(a.ev.id).add(b.ev.title);
      overlapMap.get(b.ev.id).add(a.ev.title);
    }
  }

  return { overlapMap, pairCount };
}

function formatICSDateUTC(dateObj) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${dateObj.getUTCFullYear()}${pad(dateObj.getUTCMonth() + 1)}${pad(dateObj.getUTCDate())}` +
    `T${pad(dateObj.getUTCHours())}${pad(dateObj.getUTCMinutes())}${pad(dateObj.getUTCSeconds())}Z`
  );
}

function escapeICSValue(str = '') {
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function downloadEventAsICS(ev) {
  const startDt = new Date(ev.start);
  if (isNaN(startDt.getTime())) {
    showToast('Fecha de evento inválida para exportar.');
    return;
  }
  const range = getEventTimeRange(ev);
  const endDt = new Date(range ? range.endMs : startDt.getTime() + 3600000);
  const stamp = formatICSDateUTC(new Date());

  let dtLines = [];
  if (ev.isAllDay) {
    const dayCompact = localDayISO(startDt).replace(/-/g, '');
    const nextDay = new Date(startDt.getTime() + 86400000);
    const nextCompact = localDayISO(nextDay).replace(/-/g, '');
    dtLines = [`DTSTART;VALUE=DATE:${dayCompact}`, `DTEND;VALUE=DATE:${nextCompact}`];
  } else {
    dtLines = [`DTSTART:${formatICSDateUTC(startDt)}`, `DTEND:${formatICSDateUTC(endDt)}`];
  }

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Zen Deck by Ralz//Agenda//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${ev.id || uid('zen-ev')}@zendeck.ralz`,
    `DTSTAMP:${stamp}`,
    ...dtLines,
    `SUMMARY:${escapeICSValue(ev.title || 'Evento Zen Deck')}`,
    ev.location ? `LOCATION:${escapeICSValue(ev.location)}` : '',
    'DESCRIPTION:Exportado desde Zen Deck',
    'END:VEVENT',
    'END:VCALENDAR'
  ].filter(Boolean);

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const slug = (ev.title || 'evento')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32) || 'evento';
  a.href = url;
  a.download = `${slug}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  showToast('Archivo .ics descargado (listo para Apple Calendar).');
}

function renderLifeDailyBriefing() {
  const container = $('#life-daily-briefing');
  if (!container) return;

  const todayStr = todayISO();
  const in3DaysMs = Date.now() + 3 * 86400000;

  const todayEvents = state.calendarEvents
    .filter((ev) => localDayISO(ev.start) === todayStr)
    .sort((a, b) => new Date(a.start) - new Date(b.start));

  const { pairCount: todayOverlaps } = detectCalendarOverlaps(todayEvents);

  const nowMs = Date.now();
  const nextTodayEv = todayEvents.find((ev) => {
    const r = getEventTimeRange(ev);
    return r && r.endMs >= nowMs;
  }) || todayEvents[0];

  const todayEvSub = nextTodayEv
    ? `Próx: ${nextTodayEv.title} (${
        nextTodayEv.isAllDay
          ? 'Todo el día'
          : new Date(nextTodayEv.start).toLocaleTimeString('es-HN', { hour: '2-digit', minute: '2-digit' })
      })`
    : 'Sin compromisos hoy';

  const activeReminders = state.reminders
    .filter((r) => {
      const t = new Date(r.date).getTime();
      return Number.isFinite(t) && (localDayISO(r.date) === todayStr || t >= nowMs - 3600000);
    })
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  const remSub = activeReminders.length
    ? `Próx: ${activeReminders[0].title}`
    : 'Todo despejado';

  const dueTodayPlans = state.plannedPayments.filter((p) => p.nextDate === todayStr);
  const soonPlans = state.plannedPayments.filter((p) => {
    const t = new Date(`${p.nextDate}T12:00:00`).getTime();
    return Number.isFinite(t) && p.nextDate >= todayStr && t <= in3DaysMs;
  });

  const targetPlans = dueTodayPlans.length ? dueTodayPlans : soonPlans;
  const dispCur = state.financeCurrency || 'HNL';
  const totalPlanVal = targetPlans.reduce(
    (sum, p) => sum + convertCurrency(p.amount, p.currency || 'USD', dispCur),
    0
  );

  const finHeadline = dueTodayPlans.length
    ? `${dueTodayPlans.length} vencen hoy (${formatMoney(totalPlanVal, dispCur)})`
    : soonPlans.length
      ? `${soonPlans.length} en 3 días (${formatMoney(totalPlanVal, dispCur)})`
      : 'Sin vencimientos';

  const finSub = targetPlans.length
    ? `${targetPlans[0].title} (${formatMoney(targetPlans[0].amount, targetPlans[0].currency)})`
    : 'Pagos planificados al día';

  container.innerHTML = `
    <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:0.5rem; margin-bottom:0.75rem;">
      <div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap;">
        <strong style="font-size:0.95rem;">Briefing Diario Unificado</strong>
        <span class="glass-pill">${escapeHTML(todayStr)}</span>
        ${
          todayOverlaps > 0
            ? `<span class="zen-overlap-badge">⚠️ ${todayOverlaps} traslape${todayOverlaps > 1 ? 's' : ''} hoy</span>`
            : ''
        }
      </div>
      <div style="display:flex; align-items:center; gap:0.45rem;">
        <button type="button" class="glass-btn primary" id="briefing-new-ics-btn">+ Evento .ics</button>
      </div>
    </div>
    <div class="zen-briefing-grid">
      <div class="nested-glass-card">
        <div class="muted-text" style="font-size:0.74rem;">Agenda de Hoy</div>
        <div style="font-weight:700; font-size:0.95rem; margin:0.15rem 0;">${todayEvents.length} evento${todayEvents.length === 1 ? '' : 's'}</div>
        <div class="muted-text" style="font-size:0.76rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHTML(todayEvSub)}</div>
      </div>
      <div class="nested-glass-card">
        <div class="muted-text" style="font-size:0.74rem;">Recordatorios Activos</div>
        <div style="font-weight:700; font-size:0.95rem; margin:0.15rem 0;">${activeReminders.length} pendiente${activeReminders.length === 1 ? '' : 's'}</div>
        <div class="muted-text" style="font-size:0.76rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHTML(remSub)}</div>
      </div>
      <div class="nested-glass-card" style="cursor:pointer;" data-jump-module="finance-module" title="Ver en Asesor Financiero">
        <div class="muted-text" style="font-size:0.74rem;">Pagos / Ingresos Próximos</div>
        <div style="font-weight:700; font-size:0.95rem; margin:0.15rem 0;">${escapeHTML(finHeadline)}</div>
        <div class="muted-text" style="font-size:0.76rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHTML(finSub)}</div>
      </div>
    </div>
  `;
}

function initLifeProFeatures() {
  if (!document.getElementById('zen-life-pro-style')) {
    const st = document.createElement('style');
    st.id = 'zen-life-pro-style';
    st.textContent = `
      .zen-briefing-card {
        margin-bottom: 1rem;
        padding: 1rem 1.15rem;
      }
      .zen-briefing-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
        gap: 0.65rem;
      }
      .zen-overlap-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        padding: 0.55rem 0.75rem;
        border-radius: 10px;
        background: rgba(245, 158, 11, 0.14);
        border: 1px solid rgba(245, 158, 11, 0.45);
        color: #fcd34d;
        font-size: 0.78rem;
        font-weight: 600;
        margin-bottom: 0.55rem;
      }
      .zen-overlap-badge {
        display: inline-flex;
        align-items: center;
        gap: 0.25rem;
        padding: 0.14rem 0.48rem;
        border-radius: 999px;
        font-size: 0.7rem;
        font-weight: 600;
        background: rgba(245, 158, 11, 0.18);
        border: 1px solid rgba(245, 158, 11, 0.5);
        color: #fcd34d;
      }
      .zen-cal-group-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0.32rem 0.55rem;
        margin-top: 0.35rem;
        border-radius: 8px;
        background: rgba(255, 255, 255, 0.05);
        font-size: 0.74rem;
        font-weight: 700;
        letter-spacing: 0.03em;
        text-transform: uppercase;
        color: var(--accent, #38bdf8);
      }
      .zen-cal-group-header:first-child {
        margin-top: 0;
      }
      .zen-cal-item-conflict {
        border-color: rgba(245, 158, 11, 0.52) !important;
        background: rgba(245, 158, 11, 0.07) !important;
      }
      .badge-local {
        background: rgba(45, 212, 191, 0.18);
        color: #5eead4;
        border: 1px solid rgba(45, 212, 191, 0.4);
      }
      .zen-ics-creator-box {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        margin-bottom: 0.65rem;
        padding: 0.75rem;
      }
      .zen-ics-creator-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
        gap: 0.45rem;
      }
    `;
    document.head.appendChild(st);
  }

  const lifeSec = $('#life-module');
  const lifeDropzone = lifeSec?.querySelector('.module-dropzone');
  if (lifeSec && lifeDropzone && !$('#life-daily-briefing')) {
    const briefing = document.createElement('section');
    briefing.id = 'life-daily-briefing';
    briefing.className = 'glass-card zen-briefing-card';
    lifeSec.insertBefore(briefing, lifeDropzone);
  }

  const calList = $('#calendar-events-list');
  const calCard = calList?.closest('.widget-card') || calList?.parentElement;
  if (calCard && !$('#zen-ics-creator-panel')) {
    const countPill = $('#calendar-count-pill');
    if (countPill && !$('#toggle-ics-creator-btn')) {
      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.id = 'toggle-ics-creator-btn';
      addBtn.className = 'glass-btn';
      addBtn.style.cssText = 'padding:0.25rem 0.6rem; font-size:0.75rem;';
      addBtn.textContent = '+ .ics';
      addBtn.title = 'Crear evento y descargar archivo .ics';
      countPill.parentElement?.insertBefore(addBtn, countPill);
    }

    const creator = document.createElement('form');
    creator.id = 'zen-ics-creator-panel';
    creator.className = 'nested-glass-card zen-ics-creator-box hidden';
    creator.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between;">
        <strong style="font-size:0.82rem;">Nuevo Evento (Compatible Apple Calendar .ics)</strong>
        <button type="button" class="icon-btn" id="close-ics-creator-btn" title="Cerrar">${ICONS.close}</button>
      </div>
      <input type="text" id="zen-ev-title" placeholder="Título del evento (ej. Reunión cliente, Gym)" required />
      <div class="zen-ics-creator-grid">
        <input type="date" id="zen-ev-date" value="${todayISO()}" required />
        <input type="time" id="zen-ev-time" value="09:00" />
        <select id="zen-ev-duration">
          <option value="30">30 min</option>
          <option value="60" selected>1 hora</option>
          <option value="90">1.5 horas</option>
          <option value="120">2 horas</option>
          <option value="allday">Todo el día</option>
        </select>
        <input type="text" id="zen-ev-location" placeholder="Ubicación (opcional)" />
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:0.45rem; justify-content:flex-end;">
        <button type="button" class="glass-btn" id="zen-ev-save-only-btn">Solo Guardar</button>
        <button type="submit" class="glass-btn primary">Guardar y Descargar .ics</button>
      </div>
    `;
    calCard.insertBefore(creator, calList);

    const toggleCreator = () => {
      creator.classList.toggle('hidden');
      if (!creator.classList.contains('hidden')) {
        if (!$('#zen-ev-date').value) $('#zen-ev-date').value = todayISO();
        $('#zen-ev-title')?.focus();
      }
    };

    document.addEventListener('click', (e) => {
      if (e.target.closest('#toggle-ics-creator-btn') || e.target.closest('#briefing-new-ics-btn')) {
        toggleCreator();
      } else if (e.target.closest('#close-ics-creator-btn')) {
        creator.classList.add('hidden');
      }
    });

    const saveLocalCalendarEvent = (alsoDownloadICS) => {
      const title = $('#zen-ev-title').value.trim();
      const dateStr = $('#zen-ev-date').value || todayISO();
      const timeStr = $('#zen-ev-time').value || '09:00';
      const durVal = $('#zen-ev-duration').value;
      const location = $('#zen-ev-location').value.trim();

      if (!title) {
        showToast('Escribe el título del evento.');
        return;
      }

      const isAllDay = durVal === 'allday';
      const startIso = isAllDay ? `${dateStr}T00:00:00` : `${dateStr}T${timeStr}:00`;
      const startDt = new Date(startIso);
      const mins = isAllDay ? 1440 : Number(durVal) || 60;
      const endIso = new Date(startDt.getTime() + mins * 60000).toISOString();

      const newEv = {
        id: uid('loc-ev'),
        source: 'local',
        title,
        start: startIso,
        end: endIso,
        isAllDay,
        location
      };

      state.customLifeEvents.push(newEv);
      state.calendarEvents.push(newEv);
      syncProfileToSupabase();
      renderLifeModule();

      if (alsoDownloadICS) {
        downloadEventAsICS(newEv);
      } else {
        showToast('Evento guardado en tu agenda.');
      }

      creator.reset();
      $('#zen-ev-date').value = todayISO();
      $('#zen-ev-time').value = '09:00';
      creator.classList.add('hidden');
    };

    creator.addEventListener('submit', (e) => {
      e.preventDefault();
      saveLocalCalendarEvent(true);
    });

    $('#zen-ev-save-only-btn')?.addEventListener('click', () => {
      saveLocalCalendarEvent(false);
    });
  }

  $('#calendar-events-list')?.addEventListener('click', (e) => {
    const expBtn = e.target.closest('[data-export-ics]');
    if (expBtn) {
      const ev = state.calendarEvents.find((item) => item.id === expBtn.dataset.exportIcs);
      if (ev) downloadEventAsICS(ev);
      return;
    }

    const delBtn = e.target.closest('[data-del-local-ev]');
    if (delBtn) {
      const id = delBtn.dataset.delLocalEv;
      state.customLifeEvents = state.customLifeEvents.filter((item) => item.id !== id);
      state.calendarEvents = state.calendarEvents.filter((item) => item.id !== id);
      syncProfileToSupabase();
      renderLifeModule();
      showToast('Evento eliminado.');
    }
  });
}

function renderLifeModule() {
  initLifeProFeatures();
  renderLifeDailyBriefing();

  const googleClientInput = $('#google-client-id-input');
  if (googleClientInput) googleClientInput.value = state.googleClientId || '';
  $('#outlook-client-id-input').value = state.outlookClientId || '';

  $('#google-status-pill').textContent = state.googleToken ? 'Google · Conectado' : 'Google · Desconectado';
  $('#outlook-status-pill').textContent = state.outlookToken ? 'Outlook · Conectado' : 'Outlook · Desconectado';
  $('#ics-status-pill').textContent = state.icsSources.length
    ? `Apple .ics · ${state.icsSources.length} vinculado(s)`
    : 'Apple .ics · Sin vincular';

  $('#sync-google-btn').classList.toggle('hidden', !state.googleToken && !state.outlookToken && !state.icsSources.length);

  const icsList = $('#ics-sources-list');
  icsList.innerHTML = '';
  state.icsSources.forEach((src) => {
    const li = document.createElement('li');
    li.innerHTML = `
      <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1;">${escapeHTML(src.name || src.url)}</span>
      <button type="button" class="icon-btn" data-ics-del="${src.id}">${ICONS.close}</button>
    `;
    icsList.appendChild(li);
  });

  const mailList = $('#gmail-list');
  const filteredMails = state.mails.filter(
    (m) => state.mailFilter === 'ALL' || m.source === state.mailFilter
  );
  mailList.innerHTML = '';
  if (!filteredMails.length) {
    renderDetectedBillsBanner();
    mailList.innerHTML = '<li class="muted-text">Conecta Gmail o Outlook para ver tus mensajes recientes.</li>';
  } else {
    renderDetectedBillsBanner();
    filteredMails.forEach((m, idx) => {
      const badgeCls = m.source === 'outlook' ? 'badge-outlook' : 'badge-gmail';
      const li = document.createElement('li');
      li.dataset.mailIdx = String(idx);
      li.style.cursor = 'pointer';
      li.innerHTML = `
        <div style="min-width:0; flex:1;">
          <div style="display:flex; align-items:center; gap:0.4rem; margin-bottom:0.15rem;">
            <span class="source-badge ${badgeCls}">${escapeHTML(m.source)}</span>
            <strong style="font-size:0.82rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHTML(m.from)}</strong>
          </div>
          <div class="muted-text" style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHTML(m.subject)}</div>
        </div>
      `;
      mailList.appendChild(li);
    });
  }

  const calList = $('#calendar-events-list');
  const todayStr = todayISO();
  const nowCutoff = new Date(`${todayStr}T00:00:00`).getTime();

  const filteredEvents = state.calendarEvents
    .filter((ev) => {
      const r = getEventTimeRange(ev);
      return r ? r.endMs >= nowCutoff : false;
    })
    .filter((ev) => state.calFilter === 'ALL' || ev.source === state.calFilter || (state.calFilter === 'apple' && ev.source === 'local'))
    .sort((a, b) => new Date(a.start) - new Date(b.start));

  $('#calendar-count-pill').textContent = `${filteredEvents.length} próximos`;
  calList.innerHTML = '';

  if (!filteredEvents.length) {
    calList.innerHTML = '<li class="muted-text">Sin eventos próximos. Vincula Google, Outlook, tu enlace .ics o crea uno con "+ .ics".</li>';
    updatePulseWidget();
    return;
  }

  const { overlapMap, pairCount } = detectCalendarOverlaps(filteredEvents);
  if (pairCount > 0) {
    const warnLi = document.createElement('li');
    warnLi.className = 'zen-overlap-banner';
    warnLi.innerHTML = `
      <span>⚠️ Se detectaron ${pairCount} traslape${pairCount > 1 ? 's' : ''} de horario en tu agenda.</span>
    `;
    calList.appendChild(warnLi);
  }

  const tmrStr = localDayISO(Date.now() + 86400000);
  const weekCutoffMs = nowCutoff + 7 * 86400000;

  const groups = [
    { key: 'today', label: 'Hoy', items: [] },
    { key: 'tomorrow', label: 'Mañana', items: [] },
    { key: 'week', label: 'Esta semana', items: [] },
    { key: 'later', label: 'Más adelante', items: [] }
  ];

  filteredEvents.slice(0, 35).forEach((ev) => {
    const dayStr = localDayISO(ev.start);
    const startMs = new Date(ev.start).getTime();
    if (dayStr === todayStr) groups[0].items.push(ev);
    else if (dayStr === tmrStr) groups[1].items.push(ev);
    else if (startMs <= weekCutoffMs) groups[2].items.push(ev);
    else groups[3].items.push(ev);
  });

  const badgeMap = {
    apple: 'badge-apple',
    outlook: 'badge-outlook',
    google: 'badge-google',
    local: 'badge-local'
  };

  groups.forEach((grp) => {
    if (!grp.items.length) return;

    const headerLi = document.createElement('li');
    headerLi.className = 'zen-cal-group-header';
    headerLi.innerHTML = `<span>${grp.label}</span><span>${grp.items.length}</span>`;
    calList.appendChild(headerLi);

    grp.items.forEach((ev) => {
      const dt = new Date(ev.start);
      const range = getEventTimeRange(ev);
      let timeStr = '';

      if (isNaN(dt.getTime())) {
        timeStr = ev.start;
      } else if (ev.isAllDay) {
        timeStr =
          grp.key === 'today' || grp.key === 'tomorrow'
            ? 'Todo el día'
            : `${dt.toLocaleDateString('es-HN', { weekday: 'short', day: '2-digit', month: 'short' })} · Todo el día`;
      } else {
        const startTime = dt.toLocaleTimeString('es-HN', { hour: '2-digit', minute: '2-digit' });
        const endTime = range
          ? new Date(range.endMs).toLocaleTimeString('es-HN', { hour: '2-digit', minute: '2-digit' })
          : '';
        const dayPrefix =
          grp.key === 'today' || grp.key === 'tomorrow'
            ? ''
            : `${dt.toLocaleDateString('es-HN', { weekday: 'short', day: '2-digit', month: 'short' })} · `;
        timeStr = `${dayPrefix}${startTime}${endTime ? ` - ${endTime}` : ''}`;
      }

      const conflicts = overlapMap.get(ev.id);
      const conflictNames = conflicts ? Array.from(conflicts).join(', ') : '';

      const li = document.createElement('li');
      li.dataset.mailIdx = String(idx);
      li.style.cursor = 'pointer';
      if (conflicts) li.classList.add('zen-cal-item-conflict');
      li.innerHTML = `
        <div style="min-width:0; flex:1;">
          <div style="display:flex; align-items:center; gap:0.45rem; flex-wrap:wrap;">
            <span class="source-badge ${badgeMap[ev.source] || 'badge-google'}">${escapeHTML(ev.source)}</span>
            <strong style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHTML(ev.title)}</strong>
            ${conflicts ? `<span class="zen-overlap-badge" title="Choca con: ${escapeHTML(conflictNames)}">⚠️ Traslape</span>` : ''}
          </div>
          <div class="muted-text" style="font-size:0.76rem; margin-top:0.15rem;">
            ${escapeHTML(timeStr)}${ev.location ? ` · ${escapeHTML(ev.location)}` : ''}
          </div>
          ${conflicts ? `<div style="font-size:0.72rem; color:#fcd34d; margin-top:0.12rem;">Coincide con: ${escapeHTML(conflictNames)}</div>` : ''}
        </div>
        <div style="display:flex; align-items:center; gap:0.25rem;">
          <button type="button" class="icon-btn" data-export-ics="${escapeHTML(ev.id)}" title="Descargar .ics para Apple Calendar">${ICONS.download}</button>
          ${ev.source === 'local' ? `<button type="button" class="icon-btn" data-del-local-ev="${escapeHTML(ev.id)}" title="Eliminar evento">${ICONS.close}</button>` : ''}
        </div>
      `;
      calList.appendChild(li);
    });
  });

  updatePulseWidget();
}

function connectGoogleAccount() {
  if (!state.googleClientId) {
    showToast('Falta configurar el Client ID de Google en app.js.');
    return;
  }
  if (!window.google?.accounts?.oauth2) {
    showToast('Cargando librería de Google, intenta en 2 segundos.');
    return;
  }

  const client = window.google.accounts.oauth2.initTokenClient({
    client_id: state.googleClientId,
    scope: 'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/calendar.readonly',
    callback: async (resp) => {
      if (resp && resp.access_token) {
        state.googleToken = resp.access_token;
        saveOAuthSession('google', resp.access_token, resp.expires_in || 3500);
        try {
          localStorage.setItem(getGoogleLinkedKey(), '1');
        } catch (_) {}
        await syncGoogleData();
        renderLifeModule();
        showToast('Google conectado. Se actualizará solo al entrar.');
      }
    }
  });
  client.requestAccessToken({ prompt: 'consent' });
}

function connectOutlookAccount() {
  if (!state.outlookClientId) {
    $('#google-config-panel').classList.remove('hidden');
    showToast('Configura primero el Application (Client) ID de Outlook.');
    return;
  }

  const redirectUri = `${window.location.origin}${window.location.pathname}`;
  const scopes = encodeURIComponent('openid profile User.Read Mail.Read Calendars.Read');
  const oauthState = uid('ms');
  const authUrl =
    `https://login.microsoftonline.com/common/oauth2/v2.0/authorize` +
    `?client_id=${encodeURIComponent(state.outlookClientId)}` +
    `&response_type=token` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&scope=${scopes}` +
    `&response_mode=fragment` +
    `&prompt=select_account` +
    `&state=${encodeURIComponent(oauthState)}`;

  const width = 520;
  const height = 640;
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
  const popup = window.open(
    authUrl,
    'zen_outlook_oauth',
    `width=${width},height=${height},left=${left},top=${top},popup=yes`
  );

  if (!popup) {
    showToast('Habilita las ventanas emergentes para conectar Outlook.');
    return;
  }

  const pollTimer = setInterval(async () => {
    try {
      if (popup.closed) {
        clearInterval(pollTimer);
        return;
      }
      if (popup.location.origin === window.location.origin && popup.location.hash) {
        const params = new URLSearchParams(popup.location.hash.replace(/^#/, ''));
        const token = params.get('access_token');
        const expiresIn = params.get('expires_in') || '3500';
        const errDesc = params.get('error_description') || params.get('error');
        popup.close();
        clearInterval(pollTimer);

        if (token) {
          state.outlookToken = token;
          saveOAuthSession('outlook', token, Number(expiresIn));
          try { localStorage.setItem(`zen_outlook_linked_${state.user?.id || 'anon'}`, '1'); } catch (_) {}
          await syncOutlookData();
          renderLifeModule();
          showToast('Microsoft Outlook conectado y sincronizado.');
        } else if (errDesc) {
          showToast(`Error Outlook: ${decodeURIComponent(errDesc).slice(0, 70)}`);
        }
      }
    } catch (_) {
      // Cross-origin mientras el usuario sigue en login.microsoftonline.com
    }
  }, 400);
}

async function syncOutlookData() {
  if (!state.outlookToken) return;
  const headers = { Authorization: `Bearer ${state.outlookToken}` };

  try {
    const mailRes = await fetch(
      'https://graph.microsoft.com/v1.0/me/messages?$top=8&$select=id,subject,from,receivedDateTime,bodyPreview&$orderby=receivedDateTime%20desc',
      { headers }
    );
    if (mailRes.status === 401) {
      state.outlookToken = '';
      saveOAuthSession('outlook', '');
      renderLifeModule();
      return;
    }
    if (mailRes.ok) {
      const mailData = await mailRes.json();
      const fetchedMails = (mailData.value || []).map((m) => ({
        id: m.id,
        source: 'outlook',
        from: m.from?.emailAddress?.name || m.from?.emailAddress?.address || 'Outlook',
        subject: m.subject || '(Sin asunto)',
        snippet: m.bodyPreview || '',
        body: m.bodyPreview || '',
        date: m.receivedDateTime || ''
      }));
      state.mails = [...state.mails.filter((m) => m.source !== 'outlook'), ...fetchedMails];
    }
  } catch (_) {}

  try {
    const startDt = new Date().toISOString();
    const endDt = new Date(Date.now() + 30 * 86400000).toISOString();
    const calRes = await fetch(
      `https://graph.microsoft.com/v1.0/me/calendarView?startDateTime=${encodeURIComponent(startDt)}&endDateTime=${encodeURIComponent(endDt)}&$top=25&$orderby=start/dateTime`,
      { headers }
    );
    if (calRes.ok) {
      const calData = await calRes.json();
      const evs = (calData.value || []).map((ev) => ({
        id: ev.id,
        source: 'outlook',
        title: ev.subject || 'Evento Outlook',
        start: ev.start?.dateTime ? `${ev.start.dateTime}Z` : '',
        end: ev.end?.dateTime ? `${ev.end.dateTime}Z` : '',
        isAllDay: Boolean(ev.isAllDay),
        location: ev.location?.displayName || ''
      }));
      state.calendarEvents = [...state.calendarEvents.filter((e) => e.source !== 'outlook'), ...evs];
    }
  } catch (_) {}
}

async function syncGoogleData() {
  if (!state.googleToken) return;
  const headers = { Authorization: `Bearer ${state.googleToken}` };

  try {
    const listRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=8', { headers });
    if (listRes.status === 401) { state.googleToken = ''; saveOAuthSession('google', ''); renderLifeModule(); return; }
    const listData = await listRes.json();
    const msgs = listData.messages || [];
    const fetchedMails = [];
    for (const m of msgs.slice(0, 6)) {
      const detailRes = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=full`,
        { headers }
      );
      const detail = await detailRes.json();
      const hdrs = detail.payload?.headers || [];
      const from = hdrs.find((h) => h.name === 'From')?.value || 'Remitente';
      const subject = hdrs.find((h) => h.name === 'Subject')?.value || '(Sin asunto)';
      const body = extractPlainBodyFromPayload(detail.payload) || detail.snippet || '';
      const dateHdr = hdrs.find((h) => h.name === 'Date')?.value || '';
      fetchedMails.push({ id: m.id, source: 'gmail', from: from.replace(/<.*>/, '').trim(), subject, snippet: detail.snippet || '', body, date: dateHdr });
    }
    state.mails = [...state.mails.filter((m) => m.source !== 'gmail'), ...fetchedMails];
  } catch (_) {}

  try {
    const timeMin = new Date().toISOString();
    const calRes = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(timeMin)}&maxResults=25&singleEvents=true&orderBy=startTime`,
      { headers }
    );
    const calData = await calRes.json();
    const evs = (calData.items || []).map((item) => {
      const isAllDay = Boolean(item.start?.date && !item.start?.dateTime);
      return {
        id: item.id,
        source: 'google',
        title: item.summary || 'Evento sin título',
        start: item.start?.dateTime || item.start?.date || '',
        end: item.end?.dateTime || item.end?.date || '',
        isAllDay,
        location: item.location || ''
      };
    });
    state.calendarEvents = [...state.calendarEvents.filter((e) => e.source !== 'google'), ...evs];
  } catch (_) {}
}

function parseICSTimestamp(raw) {
  const clean = String(raw || '').trim();
  const m = clean.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
  if (!m) return { iso: clean, isAllDay: false };
  const [, y, mo, d, h, mi, s, z = ''] = m;
  if (!h) {
    return { iso: `${y}-${mo}-${d}T00:00:00`, isAllDay: true };
  }
  return { iso: `${y}-${mo}-${d}T${h}:${mi}:${s}${z}`, isAllDay: false };
}

function parseICSContent(icsText, sourceLabel = 'apple') {
  const events = [];
  const blocks = icsText.split('BEGIN:VEVENT').slice(1);

  blocks.forEach((blk, idx) => {
    const endIdx = blk.indexOf('END:VEVENT');
    const body = endIdx !== -1 ? blk.slice(0, endIdx) : blk;
    const unfolded = body.replace(/\r?\n[ \t]/g, '');

    const summaryMatch = unfolded.match(/SUMMARY(?:;[^:]*)?:([^\r\n]+)/i);
    const startMatch = unfolded.match(/DTSTART(?:;[^:]*)?:([^\r\n]+)/i);
    const endMatch = unfolded.match(/DTEND(?:;[^:]*)?:([^\r\n]+)/i);
    const locMatch = unfolded.match(/LOCATION(?:;[^:]*)?:([^\r\n]+)/i);

    if (summaryMatch && startMatch) {
      const parsedStart = parseICSTimestamp(startMatch[1]);
      const parsedEnd = endMatch ? parseICSTimestamp(endMatch[1]) : null;
      events.push({
        id: `ics-${idx}-${Date.now()}`,
        source: sourceLabel,
        title: summaryMatch[1].replace(/\\,/g, ',').replace(/\\n/g, ' ').trim(),
        start: parsedStart.iso,
        end: parsedEnd ? parsedEnd.iso : '',
        isAllDay: parsedStart.isAllDay,
        location: locMatch ? locMatch[1].replace(/\\,/g, ',').trim() : ''
      });
    }
  });

  return events;
}

async function refreshIcsSources() {
  if (!state.icsSources.length) return;
  let allParsed = [];

  for (const src of state.icsSources) {
    if (src.rawText) {
      allParsed.push(...parseICSContent(src.rawText, 'apple'));
      continue;
    }
    if (!src.url) continue;
    const cleanUrl = src.url.replace(/^webcal:\/\//i, 'https://');
    const candidates = [
      cleanUrl,
      `https://corsproxy.io/?${encodeURIComponent(cleanUrl)}`,
      `https://api.allorigins.win/raw?url=${encodeURIComponent(cleanUrl)}`
    ];
    for (const u of candidates) {
      try {
        const res = await fetch(u, { cache: 'no-store' });
        if (res.ok) {
          const text = await res.text();
          if (text.includes('BEGIN:VCALENDAR')) {
            allParsed.push(...parseICSContent(text, 'apple'));
            break;
          }
        }
      } catch (_) {}
    }
  }

  state.calendarEvents = [...state.calendarEvents.filter((e) => e.source !== 'apple'), ...allParsed];
  renderLifeModule();
}


// --- MEJORAS PANEL DE VIDA: VISTA PREVIA MAIL, DETECTOR COBROS Y OUTLOOK SILENT ---
function decodeBase64UrlUtf8(b64) {
  try {
    const norm = String(b64 || '').replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(norm);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  } catch (_) {
    return '';
  }
}

function extractPlainBodyFromPayload(payload) {
  if (!payload) return '';
  if (payload.mimeType === 'text/plain' && payload.body?.data) {
    return decodeBase64UrlUtf8(payload.body.data);
  }
  if (Array.isArray(payload.parts)) {
    for (const part of payload.parts) {
      const found = extractPlainBodyFromPayload(part);
      if (found) return found;
    }
  }
  if (payload.body?.data) {
    return decodeBase64UrlUtf8(payload.body.data).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  return '';
}

function detectBillInMail(mail) {
  const blob = `${mail.subject || ''} ${mail.snippet || ''} ${mail.body || ''}`;
  if (!/(factura|recibo|estado de cuenta|vencimiento|cobro|pago|cargo|comprobante|suscripci[oó]n|invoice|billing)/i.test(blob)) {
    return null;
  }
  const m = blob.match(/(HNL|LPS\.?|L\.?|USD|\$)\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/i);
  if (!m) return null;
  const rawCur = m[1].toUpperCase();
  const currency = rawCur.startsWith('USD') || rawCur === '$' ? 'USD' : 'HNL';
  const amount = parseFloat(m[2].replace(/,/g, ''));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return { amount, currency, label: `${mail.from}: ${mail.subject}` };
}

function renderDetectedBillsBanner() {
  const box = $('#life-detected-bills');
  if (!box) return;
  const bills = state.mails
    .map((m) => ({ mail: m, bill: detectBillInMail(m) }))
    .filter((x) => x.bill);

  if (!bills.length) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  box.classList.remove('hidden');
  box.innerHTML = `
    <div class="bar-label-row" style="margin-bottom:0.35rem;">
      <strong style="font-size:0.78rem; color:#fbbf24;">💡 Cobros / Facturas detectadas en correo (${bills.length})</strong>
    </div>
    <div style="display:flex; flex-direction:column; gap:0.32rem;">
      ${bills.slice(0, 3).map(({ mail, bill }) => `
        <div class="bar-label-row" style="gap:0.4rem;">
          <span style="font-size:0.76rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1;">
            <strong>${escapeHTML(mail.from)}</strong> · ${formatMoney(bill.amount, bill.currency)}
          </span>
          <button type="button" class="glass-btn primary" style="padding:0.18rem 0.5rem; font-size:0.72rem;"
            data-bill-to-fin-amt="${bill.amount}"
            data-bill-to-fin-desc="${escapeHTML(bill.label.slice(0, 80))}">
            Registrar Gasto
          </button>
        </div>
      `).join('')}
    </div>
  `;
}

let activePreviewMail = null;

function openMailPreviewModal(mail) {
  if (!mail) return;
  activePreviewMail = mail;
  const modal = $('#mail-preview-modal');
  if (!modal) return;
  $('#mail-preview-source').textContent = mail.source;
  $('#mail-preview-source').className = `source-badge ${mail.source === 'outlook' ? 'badge-outlook' : 'badge-gmail'}`;
  $('#mail-preview-subject').textContent = mail.subject || '(Sin asunto)';
  $('#mail-preview-meta').textContent = `De: ${mail.from}${mail.date ? ` · ${mail.date}` : ''}`;
  $('#mail-preview-body').textContent = (mail.body || mail.snippet || 'Sin contenido adicional disponible.').slice(0, 4000);

  const bill = detectBillInMail(mail);
  const billBanner = $('#mail-preview-bill-banner');
  if (bill && billBanner) {
    billBanner.classList.remove('hidden');
    billBanner.innerHTML = `💰 <strong>Cobro detectado:</strong> ${formatMoney(bill.amount, bill.currency)} — listo para registrar en Finanzas.`;
  } else if (billBanner) {
    billBanner.classList.add('hidden');
  }
  modal.classList.remove('hidden');
}

$('#close-mail-preview-btn')?.addEventListener('click', () => $('#mail-preview-modal')?.classList.add('hidden'));
$('#mail-preview-modal')?.addEventListener('click', (e) => {
  if (e.target.id === 'mail-preview-modal') e.target.classList.add('hidden');
});

$('#gmail-list')?.addEventListener('click', (e) => {
  const idxEl = e.target.closest('[data-mail-idx]');
  if (!idxEl) return;
  const filteredMails = state.mails.filter((m) => state.mailFilter === 'ALL' || m.source === state.mailFilter);
  const mail = filteredMails[Number(idxEl.dataset.mailIdx)];
  if (mail) openMailPreviewModal(mail);
});

document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-bill-to-fin-amt]');
  if (!btn) return;
  const amt = btn.dataset.billToFinAmt;
  const desc = btn.dataset.billToFinDesc || 'Pago desde correo';
  switchModule('finance-module');
  setTimeout(() => {
    if ($('#fin-tx-type')) $('#fin-tx-type').value = 'expense';
    if ($('#fin-tx-amount')) $('#fin-tx-amount').value = amt;
    if ($('#fin-tx-desc')) $('#fin-tx-desc').value = desc;
    $('#fin-tx-amount')?.focus();
    showToast('Datos del cobro cargados en Finanzas.');
  }, 180);
});

$('#mail-to-todo-btn')?.addEventListener('click', async () => {
  if (!activePreviewMail) return;
  const title = `Revisar correo: ${activePreviewMail.subject} (${activePreviewMail.from})`;
  let id = uid('td');
  if (state.user) {
    const { data } = await sb.from('todos').insert({ user_id: state.user.id, title, done: false }).select().single();
    if (data?.id) id = data.id;
  }
  state.todos.unshift({ id, title, done: false });
  renderTodos();
  $('#mail-preview-modal')?.classList.add('hidden');
  showToast('Correo convertido en tarea pendiente.');
});

$('#mail-to-reminder-btn')?.addEventListener('click', async () => {
  if (!activePreviewMail) return;
  const tmr = new Date(Date.now() + 86400000);
  tmr.setHours(9, 0, 0, 0);
  const title = `Seguimiento correo: ${activePreviewMail.subject}`;
  const remindAt = tmr.toISOString();
  let id = uid('rem');
  if (state.user) {
    const { data } = await sb.from('reminders').insert({ user_id: state.user.id, title, remind_at: remindAt }).select().single();
    if (data?.id) id = data.id;
  }
  state.reminders.push({ id, title, remindAt, notified: false });
  renderReminders();
  $('#mail-preview-modal')?.classList.add('hidden');
  showToast('Recordatorio programado para mañana a las 9:00 AM.');
});

$('#mail-to-expense-btn')?.addEventListener('click', () => {
  if (!activePreviewMail) return;
  const bill = detectBillInMail(activePreviewMail);
  $('#mail-preview-modal')?.classList.add('hidden');
  switchModule('finance-module');
  setTimeout(() => {
    if ($('#fin-tx-type')) $('#fin-tx-type').value = 'expense';
    if ($('#fin-tx-amount') && bill) $('#fin-tx-amount').value = bill.amount;
    if ($('#fin-tx-desc')) $('#fin-tx-desc').value = `${activePreviewMail.from}: ${activePreviewMail.subject}`.slice(0, 80);
    $('#fin-tx-amount')?.focus();
  }, 180);
});

// Auto-renovación silenciosa para Outlook (prompt=none)
window.autoRefreshOutlookSession = function () {
  if (state.outlookToken || !state.outlookClientId) return;
  if (localStorage.getItem(`zen_outlook_linked_${state.user?.id || 'anon'}`) !== '1') return;

  const redirectUri = `${window.location.origin}${window.location.pathname}`;
  const scopes = encodeURIComponent('openid profile User.Read Mail.Read Calendars.Read');
  const authUrl =
    `https://login.microsoftonline.com/common/oauth2/v2.0/authorize` +
    `?client_id=${encodeURIComponent(state.outlookClientId)}` +
    `&response_type=token` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&scope=${scopes}` +
    `&response_mode=fragment` +
    `&prompt=none`;

  const iframe = document.createElement('iframe');
  iframe.style.display = 'none';
  iframe.src = authUrl;
  document.body.appendChild(iframe);

  const iv = setInterval(async () => {
    try {
      if (iframe.contentWindow?.location?.origin === window.location.origin && iframe.contentWindow.location.hash) {
        const params = new URLSearchParams(iframe.contentWindow.location.hash.replace(/^#/, ''));
        const token = params.get('access_token');
        const expiresIn = Number(params.get('expires_in') || 3500);
        clearInterval(iv);
        iframe.remove();
        if (token) {
          state.outlookToken = token;
          saveOAuthSession('outlook', token, expiresIn);
          await syncOutlookData();
          renderLifeModule();
        }
      }
    } catch (_) {}
  }, 400);

  setTimeout(() => {
    clearInterval(iv);
    iframe.remove();
  }, 10000);
};

window.renderLifeModule = renderLifeModule;
window.syncGoogleData = syncGoogleData;
window.syncOutlookData = syncOutlookData;
window.refreshIcsSources = refreshIcsSources;
window.connectGoogleAccount = connectGoogleAccount;
window.connectOutlookAccount = connectOutlookAccount;
// Exportación global automática
window.getEventTimeRange = getEventTimeRange;
window.detectCalendarOverlaps = detectCalendarOverlaps;
window.formatICSDateUTC = formatICSDateUTC;
window.escapeICSValue = escapeICSValue;
window.downloadEventAsICS = downloadEventAsICS;
window.renderLifeDailyBriefing = renderLifeDailyBriefing;
window.initLifeProFeatures = initLifeProFeatures;
window.renderLifeModule = renderLifeModule;
window.connectGoogleAccount = connectGoogleAccount;
window.connectOutlookAccount = connectOutlookAccount;
window.syncOutlookData = syncOutlookData;
window.syncGoogleData = syncGoogleData;
window.parseICSTimestamp = parseICSTimestamp;
window.parseICSContent = parseICSContent;
window.refreshIcsSources = refreshIcsSources;
window.decodeBase64UrlUtf8 = decodeBase64UrlUtf8;
window.extractPlainBodyFromPayload = extractPlainBodyFromPayload;
window.detectBillInMail = detectBillInMail;
window.renderDetectedBillsBanner = renderDetectedBillsBanner;
window.openMailPreviewModal = openMailPreviewModal;
