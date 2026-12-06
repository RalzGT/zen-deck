/* ==========================================================================
   ZEN DECK — ASISTENTE DE EXPERIENCIA INTUITIVA Y ACCESIBILIDAD
   (Bloqueo de diseño, Arranque en 1 clic, Pegado Excel/Banco, Ayudas ?,
    Editor visual de plantillas, Escala de lectura y Tour guiado de 4 pasos)
   ========================================================================== */
(() => {
  'use strict';

  const LOCK_KEY = 'zen_layout_locked_v1';
  const SCALE_KEY = 'zen_reading_scale_v1';
  const STARTER_DISMISSED_KEY = 'zen_starter_dismissed_v1';

  const WIDGET_HELP_MAP = {
    pulse: 'Resumen rápido de tus pendientes de hoy, hábitos completados y estado general del día. Ejemplo: revisarlo cada mañana en 10 segundos.',
    weather: 'Consulta la temperatura y condiciones climáticas actuales de tu ciudad antes de salir a reuniones o traslados.',
    currency: 'Convierte montos entre Lempiras (HNL), Dólares (USD), Euros y otras monedas con tipo de cambio actualizado.',
    pomodoro: 'Temporizador de concentración por bloques de 25 minutos con pausas cortas. Ejemplo: úsalo para redactar un informe sin distracciones.',
    habits: 'Lista de rutinas diarias para marcar con un toque. Ejemplo: "Revisar correo a las 8:30 AM" o "Hacer cierre diario".',
    scratchpad: 'Bloc de notas libre que se guarda automáticamente mientras escribes. Ideal para apuntes rápidos durante una llamada.',
    links: 'Botones de acceso directo a tus páginas o sistemas frecuentes. Ejemplo: portal bancario, ERP o correo.',
    todos: 'Lista de tareas pendientes por hacer. Si borras una por error, puedes recuperarla con el botón "Deshacer".',
    reminders: 'Recordatorios con fecha y hora para citas, vencimientos o entregas importantes.',
    'fin-networth': 'Suma total del dinero disponible en todas tus cuentas registradas, convertido a la moneda que elijas arriba.',
    'fin-quincena': 'Calcula tu saldo proyectado al corte del día 15 o fin de mes descontando los pagos planificados pendientes y muestra tu ritmo diario disponible.',
    'fin-cashflow': 'Compara cuánto dinero entró frente a cuánto salió en el período seleccionado (7, 30 o 90 días).',
    'fin-perspective': 'Proyección estimada de tu saldo al cierre del mes considerando tus ingresos y pagos programados.',    'fin-donut': 'Gráfico visual que muestra en qué categorías se concentra la mayor parte de tus gastos.',
    'fin-accounts': 'Administra tus cuentas bancarias, efectivo o tarjetas y crea categorías personalizadas de ingreso o gasto.',
    'fin-register': 'Registra un ingreso o gasto nuevo, o usa "Importar desde Excel / CSV" para pegar movimientos copiados de tu banco.',
    'fin-planned': 'Agenda pagos fijos o cobros futuros (renta, servicios, suscripciones) para que no se te pase ninguna fecha.',
    'fin-history': 'Listado detallado de todos tus movimientos registrados con buscador y filtros por tipo.',
    'snippets-editor': 'Crea plantillas de mensajes, correos o procedimientos. Usa los botones "+ Nombre" o "+ Fecha" para dejar espacios rellenables.',
    'snippets-vault': 'Guarda y reutiliza tus plantillas o comandos con un clic en "Copiar". Si tiene campos como {{nombre}}, rellénalos antes de copiar.',
    'snippets-sla-monitor': 'Verifica si tus páginas web o sistemas empresariales están en línea y cuánto tardan en responder.'
  };

  /* --------------------------------------------------------------------------
     1. BLOQUEO DE DISEÑO (EVITA MOVIMIENTOS ACCIDENTALES DE WIDGETS)
     -------------------------------------------------------------------------- */
  function isLayoutLocked() {
    return localStorage.getItem(LOCK_KEY) === 'true';
  }

  function syncWidgetsDraggableAttr(locked) {
    document.querySelectorAll('.zen-widget').forEach((w) => {
      w.setAttribute('draggable', locked ? 'false' : 'true');
    });
  }

  function applyLayoutLockState(locked) {
    document.body.classList.toggle('layout-locked', locked);
    syncWidgetsDraggableAttr(locked);
    if (locked) {
      document.dispatchEvent(new Event('dragend'));
    }

    const btn = document.getElementById('toggle-layout-lock-btn');
    if (btn) {
      btn.classList.toggle('is-locked', locked);
      btn.title = locked
        ? 'Vista bloqueada (haz clic para permitir mover widgets)'
        : 'Bloquear posición de widgets para evitar movimientos accidentales';
      const label = btn.querySelector('span');
      if (label) label.textContent = locked ? 'Vista Fija' : 'Fijar Vista';
    }

    const mobileLockLabel = document.getElementById('mobile-lock-label');
    if (mobileLockLabel) {
      mobileLockLabel.textContent = locked ? 'Desbloquear vista' : 'Fijar vista (evitar mover)';
    }
  }

  function initLayoutLock() {
    applyLayoutLockState(isLayoutLocked());

    document.addEventListener('click', (e) => {
      if (e.target.closest('#toggle-layout-lock-btn')) {
        const next = !isLayoutLocked();
        localStorage.setItem(LOCK_KEY, String(next));
        applyLayoutLockState(next);
        if (typeof showToast === 'function') {
          showToast(
            next
              ? 'Vista fijada: los paneles ya no se moverán por accidente.'
              : 'Vista desbloqueada: ya puedes arrastrar y reordenar paneles.'
          );
        }
      }
    });

    // Bloquear dragstart y touchstart en drag-handle en fase de captura cuando está bloqueado
    document.addEventListener(
      'dragstart',
      (e) => {
        if (isLayoutLocked() && e.target.closest('.zen-widget')) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      true
    );

    document.addEventListener(
      'touchstart',
      (e) => {
        if (isLayoutLocked() && e.target.closest('.drag-handle')) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      { capture: true, passive: false }
    );
  }

  /* --------------------------------------------------------------------------
     2. ARRANQUE EN 1 CLIC (CERO PANTALLAS EN BLANCO)
     -------------------------------------------------------------------------- */
  function getDismissedStarters() {
    try {
      return JSON.parse(localStorage.getItem(STARTER_DISMISSED_KEY) || '{}');
    } catch (_) {
      return {};
    }
  }

  function dismissStarter(key) {
    const cur = getDismissedStarters();
    cur[key] = true;
    localStorage.setItem(STARTER_DISMISSED_KEY, JSON.stringify(cur));
  }

  async function applyFinanceStarterPack() {
    if (typeof state === 'undefined') return;
    const defaultAccounts = [
      { name: 'Banco Principal', type: 'bank', currency: 'HNL', balance: 0 },
      { name: 'Efectivo / Caja Chica', type: 'cash', currency: 'HNL', balance: 0 },
      { name: 'Tarjeta Corporativa', type: 'credit', currency: 'USD', balance: 0 }
    ];
    const defaultCategories = [
      { name: 'Alimentación', type: 'expense' },
      { name: 'Transporte y Combustible', type: 'expense' },
      { name: 'Servicios y Telefonía', type: 'expense' },
      { name: 'Insumos de Oficina', type: 'expense' },
      { name: 'Nómina / Honorarios', type: 'income' },
      { name: 'Ventas / Servicios', type: 'income' }
    ];

    for (const acc of defaultAccounts) {
      let id = uid('acc');
      if (state.user && typeof sb !== 'undefined') {
        const { data } = await sb
          .from('finance_accounts')
          .insert({ user_id: state.user.id, name: acc.name, type: acc.type, currency: acc.currency, balance: acc.balance })
          .select()
          .single();
        if (data?.id) id = data.id;
      }
      state.accounts.push({ id, ...acc });
    }

    for (const cat of defaultCategories) {
      let id = uid('cat');
      if (state.user && typeof sb !== 'undefined') {
        const { data } = await sb
          .from('finance_categories')
          .insert({ user_id: state.user.id, name: cat.name, type: cat.type })
          .select()
          .single();
        if (data?.id) id = data.id;
      }
      state.categories.push({ id, ...cat });
    }

    dismissStarter('finance');
    document.getElementById('starter-pack-finance')?.remove();
    if (typeof populateFinanceSelects === 'function') populateFinanceSelects();
    if (typeof renderFinanceModule === 'function') renderFinanceModule();
    if (typeof showToast === 'function') {
      showToast('Cuentas y categorías base creadas. ¡Listo para registrar movimientos!');
    }
  }

  async function applyDashboardStarterPack() {
    if (typeof state === 'undefined') return;
    const starterHabits = [
      'Revisar agenda y correos prioritarios',
      'Completar 1 bloque de trabajo enfocado',
      'Hacer cierre de pendientes del día'
    ];
    const starterTodos = [
      'Configurar mis cuentas iniciales en Finanzas',
      'Guardar mi primera plantilla de correo frecuente'
    ];

    for (const title of starterHabits) {
      let id = uid('hab');
      if (state.user && typeof sb !== 'undefined') {
        const { data } = await sb
          .from('habits')
          .insert({ user_id: state.user.id, title })
          .select()
          .single();
        if (data?.id) id = data.id;
      }
      state.habits.push({ id, title, completedDates: [] });
    }

    for (const text of starterTodos) {
      let id = uid('td');
      if (state.user && typeof sb !== 'undefined') {
        const { data } = await sb
          .from('todos')
          .insert({ user_id: state.user.id, text, completed: false })
          .select()
          .single();
        if (data?.id) id = data.id;
      }
      state.todos.push({ id, text, completed: false });
    }

    dismissStarter('dashboard');
    document.getElementById('starter-pack-dashboard')?.remove();
    if (typeof renderHabits === 'function') renderHabits();
    if (typeof renderTodos === 'function') renderTodos();
    if (typeof updatePulseWidget === 'function') updatePulseWidget();
    if (typeof showToast === 'function') {
      showToast('Rutina y tareas iniciales agregadas.');
    }
  }

  function evaluateStarterBanners() {
    if (typeof state === 'undefined') return;
    const dismissed = getDismissedStarters();

    // Banner de inicio rápido en Finanzas
    const finSection = document.getElementById('finance-module');
    if (finSection && !dismissed.finance && Array.isArray(state.accounts) && state.accounts.length === 0) {
      if (!document.getElementById('starter-pack-finance')) {
        const card = document.createElement('div');
        card.id = 'starter-pack-finance';
        card.className = 'glass-card starter-pack-card';
        card.innerHTML = `
          <div>
            <strong>Configuración Inicial Recomendada</strong>
            <p class="muted-text" style="margin-top:0.2rem;">Crea automáticamente tus cuentas base (<em>Banco Principal</em>, <em>Efectivo</em>, <em>Tarjeta</em>) y categorías estándar con un solo clic.</p>
          </div>
          <div style="display:flex; gap:0.45rem; flex-wrap:wrap;">
            <button type="button" id="apply-fin-starter-btn" class="glass-btn primary">Crear cuentas y categorías base</button>
            <button type="button" id="dismiss-fin-starter-btn" class="glass-btn">Omitir</button>
          </div>
        `;
        const grid = finSection.querySelector('.bento-grid');
        if (grid) finSection.insertBefore(card, grid);
      }
    }

    // Banner de inicio rápido en Resumen Ejecutivo
    const dashSection = document.getElementById('dashboard-module');
    if (
      dashSection &&
      !dismissed.dashboard &&
      Array.isArray(state.habits) &&
      state.habits.length === 0 &&
      Array.isArray(state.todos) &&
      state.todos.length === 0
    ) {
      if (!document.getElementById('starter-pack-dashboard')) {
        const card = document.createElement('div');
        card.id = 'starter-pack-dashboard';
        card.className = 'glass-card starter-pack-card';
        card.innerHTML = `
          <div>
            <strong>¿Primera vez aquí? Empieza en 1 clic</strong>
            <p class="muted-text" style="margin-top:0.2rem;">Carga 3 hábitos diarios recomendados y tareas de ejemplo para comenzar sin pantallas en blanco.</p>
          </div>
          <div style="display:flex; gap:0.45rem; flex-wrap:wrap;">
            <button type="button" id="apply-dash-starter-btn" class="glass-btn primary">Cargar rutina inicial</button>
            <button type="button" id="dismiss-dash-starter-btn" class="glass-btn">Omitir</button>
          </div>
        `;
        const grid = dashSection.querySelector('.bento-grid');
        if (grid) dashSection.insertBefore(card, grid);
      }
    }
  }

  /* --------------------------------------------------------------------------
     3. PEGADO DIRECTO DESDE EXCEL O BANCA EN LÍNEA
     -------------------------------------------------------------------------- */
  function parsePastedSpreadsheetRows(rawText) {
    const lines = String(rawText || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) return [];

    const defaultCat = (typeof state !== 'undefined' && state.categories?.find((c) => c.type === 'expense')?.id) || '';
    const rows = [];

    lines.forEach((line, idx) => {
      // Detectar separador: Tabulación (Excel/Web), Punto y coma, o Coma
      const sep = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
      const cols = line.split(sep).map((c) => c.replace(/^"|"$/g, '').trim()).filter((c) => c !== '');
      if (cols.length < 2) return;

      // Omitir fila de encabezado si contiene palabras como "fecha" y "monto"
      if (idx === 0 && /fecha|date/i.test(cols[0]) && /monto|importe|amount|valor|descrip/i.test(cols.join(' '))) {
        return;
      }

      // Buscar fecha en cualquiera de las columnas
      let date = todayISO();
      let dateColIdx = -1;
      for (let i = 0; i < cols.length; i++) {
        const m = cols[i].match(/(\d{4}-\d{2}-\d{2})|(\d{2})[\/\-](\d{2})[\/\-](\d{4})/);
        if (m) {
          date = m[1] || `${m[4]}-${m[3]}-${m[2]}`;
          dateColIdx = i;
          break;
        }
      }

      // Buscar columna numérica de monto (preferir la última columna con número)
      let amount = 0;
      let rawNum = 0;
      let amountColIdx = -1;
      for (let i = cols.length - 1; i >= 0; i--) {
        if (i === dateColIdx) continue;
        const cleaned = cols[i].replace(/[^\d.,-]/g, '').replace(/,(?=\d{3}(\D|$))/g, '');
        if (cleaned && /\d/.test(cleaned)) {
          const parsed = parseFloat(cleaned.replace(',', '.'));
          if (!isNaN(parsed) && parsed !== 0) {
            rawNum = parsed;
            amount = Math.abs(parsed);
            amountColIdx = i;
            break;
          }
        }
      }

      if (amount <= 0) return;

      // Descripción: unir las columnas restantes
      const descParts = cols.filter((_, i) => i !== dateColIdx && i !== amountColIdx);
      const desc = descParts.join(' · ') || `Movimiento #${rows.length + 1}`;
      const fullRowText = cols.join(' ');
      const type =
        rawNum < 0
          ? 'expense'
          : /cr[eé]dito|abono|dep[oó]sito|ingreso|n[oó]mina/i.test(fullRowText)
            ? 'income'
            : 'expense';

      rows.push({
        date,
        desc,
        amount,
        type,
        categoryId: defaultCat,
        selected: true
      });
    });

    return rows;
  }

  function renderImportPreviewTable(rows) {
    if (typeof window.setFinanceImportRows === 'function') {
      window.setFinanceImportRows(rows);
    }
    const pill = document.getElementById('fin-csv-count-pill');
    if (pill) pill.textContent = `${rows.length} fila${rows.length === 1 ? '' : 's'}`;

    const list = document.getElementById('fin-csv-preview-list');
    const confirmBtn = document.getElementById('fin-csv-confirm-btn');
    if (!list) return;

    if (!rows.length) {
      list.innerHTML = '<li class="muted-text">Pega filas desde Excel o tu banca en línea (Fecha, Descripción y Monto) para previsualizarlas aquí.</li>';
      if (confirmBtn) confirmBtn.disabled = true;
      return;
    }

    const cur = document.getElementById('fin-csv-currency-select')?.value || 'HNL';
    const catOpts = (state.categories || [])
      .map((c) => `<option value="${c.id}">${escapeHTML(c.name)}</option>`)
      .join('');

    list.innerHTML = rows
      .map(
        (r, i) => `
        <li style="gap:0.45rem; flex-wrap:wrap;">
          <input type="checkbox" data-csv-chk="${i}" checked />
          <span style="font-size:0.75rem; min-width:82px; font-family:var(--font-mono);">${escapeHTML(r.date)}</span>
          <span style="flex:1; min-width:130px; font-size:0.79rem;">${escapeHTML(r.desc)}</span>
          <select data-csv-cat="${i}" style="max-width:145px; padding:0.22rem 0.45rem; font-size:0.75rem;">${catOpts}</select>
          <strong class="${r.type === 'income' ? 'amt-income' : 'amt-expense'}">${formatMoney(r.amount, cur)}</strong>
        </li>
      `
      )
      .join('');

    if (confirmBtn) confirmBtn.disabled = false;
  }

  function initExcelPasteMode() {
    document.addEventListener('click', (e) => {
      const tabBtn = e.target.closest('[data-import-tab]');
      if (tabBtn) {
        const mode = tabBtn.dataset.importTab;
        document.querySelectorAll('[data-import-tab]').forEach((b) => {
          b.classList.toggle('active', b.dataset.importTab === mode);
        });
        document.getElementById('fin-paste-pane')?.classList.toggle('hidden', mode !== 'paste');
        document.getElementById('fin-file-pane')?.classList.toggle('hidden', mode !== 'file');
      }
    });

    document.getElementById('fin-paste-excel-input')?.addEventListener('input', (e) => {
      const rows = parsePastedSpreadsheetRows(e.target.value);
      renderImportPreviewTable(rows);
    });
  }

  /* --------------------------------------------------------------------------
     4. AYUDAS CONTEXTUALES (?) EN CADA WIDGET
     -------------------------------------------------------------------------- */
  function injectWidgetHelpButtons() {
    document.querySelectorAll('.zen-widget').forEach((widget) => {
      const wid = widget.dataset.widgetId;
      const helpText = WIDGET_HELP_MAP[wid];
      if (!helpText) return;
      const controls = widget.querySelector('.header-controls');
      if (!controls || controls.querySelector('.widget-help-btn')) return;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'icon-btn widget-help-btn hover-glass';
      btn.textContent = '?';
      btn.title = helpText;
      btn.setAttribute('aria-label', 'Explicación de esta tarjeta');
      btn.dataset.widgetHelpText = helpText;
      btn.dataset.widgetHelpTitle = widget.dataset.widgetTitle || 'Ayuda';
      controls.insertBefore(btn, controls.firstChild);
    });
  }

  function showHelpPopover(anchorBtn) {
    document.getElementById('zen-help-popover')?.remove();
    const pop = document.createElement('div');
    pop.id = 'zen-help-popover';
    pop.className = 'glass-card zen-help-popover';
    pop.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; margin-bottom:0.3rem;">
        <strong style="font-size:0.83rem;">${escapeHTML(anchorBtn.dataset.widgetHelpTitle || 'Ayuda')}</strong>
        <button type="button" class="icon-btn" style="width:22px; height:22px; min-width:22px;" onclick="this.closest('#zen-help-popover').remove()">✕</button>
      </div>
      <p class="muted-text" style="font-size:0.79rem; line-height:1.45;">${escapeHTML(anchorBtn.dataset.widgetHelpText || '')}</p>
    `;
    document.body.appendChild(pop);

    const rect = anchorBtn.getBoundingClientRect();
    const top = Math.min(window.innerHeight - 150, rect.bottom + 8);
    const left = Math.max(12, Math.min(window.innerWidth - 312, rect.right - 290));
    pop.style.top = `${top}px`;
    pop.style.left = `${left}px`;
  }

  /* --------------------------------------------------------------------------
     5. EDITOR VISUAL DE PLANTILLAS (INSERTAR CAMPOS CON 1 CLIC)
     -------------------------------------------------------------------------- */
  function insertFieldAtCursor(textarea, token) {
    if (!textarea) return;
    const start = textarea.selectionStart ?? textarea.value.length;
    const end = textarea.selectionEnd ?? textarea.value.length;
    const before = textarea.value.slice(0, start);
    const after = textarea.value.slice(end);
    textarea.value = `${before}${token}${after}`;
    const nextPos = start + token.length;
    textarea.focus();
    textarea.setSelectionRange(nextPos, nextPos);
  }

  /* --------------------------------------------------------------------------
     6. ESCALA DE LECTURA (ACCESIBILIDAD VISUAL) Y TOUR GUIADO DE 4 PASOS
     -------------------------------------------------------------------------- */
  function applyReadingScale(scale) {
    const isComfort = scale === 'comfort';
    document.documentElement.classList.toggle('reading-scale-comfort', isComfort);
    document.querySelectorAll('[data-reading-scale]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.readingScale === (isComfort ? 'comfort' : 'standard'));
    });
  }

  const TOUR_STEPS = [
    {
      step: 'Paso 1 de 4 · Navegación',
      title: 'Todo organizado por áreas claras',
      body: 'Usa las pestañas superiores para moverte entre tu Resumen Ejecutivo, Agenda y Correo, Finanzas y Tesorería, y tu Biblioteca de Plantillas.'
    },
    {
      step: 'Paso 2 de 4 · Finanzas sin complicaciones',
      title: 'Pega directo desde Excel o tu banco',
      body: 'En Finanzas y Tesorería, abre "Importar desde Excel / CSV", copia las filas de tu estado de cuenta y pégalas con Ctrl+V. El sistema detecta fechas y montos automáticamente.'
    },
    {
      step: 'Paso 3 de 4 · Sin miedo a equivocarte',
      title: 'Vista fija y botón "Deshacer"',
      body: 'Activa "Fijar Vista" en la barra superior para evitar mover paneles por accidente. Si eliminas una tarea o movimiento por error, haz clic en "Deshacer" en el aviso inferior.'
    },
    {
      step: 'Paso 4 de 4 · A tu medida',
      title: 'Letra más grande y ayuda en cada tarjeta',
      body: 'Haz clic en "?" en cualquier tarjeta para ver para qué sirve con un ejemplo, o entra a "Vista" para activar el tamaño de lectura Cómodo (+15%).'
    }
  ];

  let currentTourIndex = 0;

  function renderTourStep() {
    const data = TOUR_STEPS[currentTourIndex] || TOUR_STEPS[0];
    const stepEl = document.getElementById('tour-step-badge');
    const titleEl = document.getElementById('tour-step-title');
    const bodyEl = document.getElementById('tour-step-body');
    const prevBtn = document.getElementById('tour-prev-btn');
    const nextBtn = document.getElementById('tour-next-btn');

    if (stepEl) stepEl.textContent = data.step;
    if (titleEl) titleEl.textContent = data.title;
    if (bodyEl) bodyEl.textContent = data.body;
    if (prevBtn) prevBtn.disabled = currentTourIndex === 0;
    if (nextBtn) {
      nextBtn.textContent = currentTourIndex === TOUR_STEPS.length - 1 ? 'Finalizar' : 'Siguiente';
    }
  }

  function openGuidedTour() {
    currentTourIndex = 0;
    renderTourStep();
    document.getElementById('guided-tour-modal')?.classList.remove('hidden');
  }


  /* --------------------------------------------------------------------------
     7. NAVEGACIÓN MÓVIL INFERIOR Y MENÚ RÁPIDO EN CELULAR
     -------------------------------------------------------------------------- */
  const MOBILE_TAB_META = {
    'dashboard-module': {
      label: 'Inicio',
      icon: '<svg class="zen-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/></svg>'
    },
    'life-module': {
      label: 'Agenda',
      icon: '<svg class="zen-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>'
    },
    'finance-module': {
      label: 'Finanzas',
      icon: '<svg class="zen-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>'
    },
    'snippets-module': {
      label: 'Plantillas',
      icon: '<svg class="zen-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8"/></svg>'
    },
    'parleys-module': {
      label: 'Deportes',
      icon: '<svg class="zen-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>'
    },
    'gaming-module': {
      label: 'Sala',
      icon: '<svg class="zen-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="4"/><path d="M6 12h4M8 10v4M15 11h.01M18 13h.01"/></svg>'
    }
  };

  function syncMobileBottomNav() {
    const bar = document.getElementById('mobile-bottom-nav');
    const topNav = document.querySelector('.module-nav');
    if (!bar || !topNav) return;

    const pills = Array.from(topNav.querySelectorAll('.nav-pill')).filter((p) => !p.classList.contains('hidden'));
    bar.innerHTML = pills
      .map((p) => {
        const target = p.dataset.target;
        const meta = MOBILE_TAB_META[target] || { label: p.textContent.trim(), icon: '' };
        const isActive = p.classList.contains('active');
        return `
          <button type="button" class="mobile-tab-btn ${isActive ? 'active' : ''}" data-mobile-target="${target}">
            ${meta.icon}
            <span>${meta.label}</span>
          </button>
        `;
      })
      .join('');
  }

  function initMobileExperience() {
    syncMobileBottomNav();

    const topNav = document.querySelector('.module-nav');
    if (topNav) {
      const obs = new MutationObserver(() => syncMobileBottomNav());
      obs.observe(topNav, { attributes: true, subtree: true, attributeFilter: ['class'] });
    }

    // Re-sincronizar draggable después de cargas diferidas
    setTimeout(() => syncWidgetsDraggableAttr(isLayoutLocked()), 800);
    setTimeout(() => syncWidgetsDraggableAttr(isLayoutLocked()), 2500);

    document.addEventListener('click', (e) => {
      const tabBtn = e.target.closest('[data-mobile-target]');
      if (tabBtn) {
        const targetId = tabBtn.dataset.mobileTarget;
        const desktopPill = document.querySelector(`.module-nav .nav-pill[data-target="${targetId}"]`);
        if (desktopPill) desktopPill.click();
        syncMobileBottomNav();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      if (e.target.closest('#mobile-more-menu-btn')) {
        document.getElementById('mobile-more-sheet')?.classList.toggle('hidden');
        return;
      }

      const sheetAction = e.target.closest('[data-mobile-proxy]');
      if (sheetAction) {
        const targetSelector = sheetAction.dataset.mobileProxy;
        document.getElementById('mobile-more-sheet')?.classList.add('hidden');
        document.querySelector(targetSelector)?.click();
        return;
      }

      if (e.target.id === 'mobile-more-sheet') {
        e.target.classList.add('hidden');
      }
    });
  }
  function initUxAssistant() {
    initMobileExperience();
    initLayoutLock();
    initExcelPasteMode();
    injectWidgetHelpButtons();

    const savedScale = localStorage.getItem(SCALE_KEY) || 'standard';
    applyReadingScale(savedScale);

    // Evaluar banners de arranque en 1 clic tras la carga inicial de datos
    setTimeout(evaluateStarterBanners, 1200);
    setTimeout(evaluateStarterBanners, 3200);

    document.addEventListener('click', (e) => {
      // Ayuda contextual ?
      const helpBtn = e.target.closest('.widget-help-btn');
      if (helpBtn) {
        e.stopPropagation();
        showHelpPopover(helpBtn);
        return;
      }
      if (!e.target.closest('#zen-help-popover')) {
        document.getElementById('zen-help-popover')?.remove();
      }

      // Botones de arranque en 1 clic
      if (e.target.closest('#apply-fin-starter-btn')) {
        applyFinanceStarterPack();
        return;
      }
      if (e.target.closest('#dismiss-fin-starter-btn')) {
        dismissStarter('finance');
        document.getElementById('starter-pack-finance')?.remove();
        return;
      }
      if (e.target.closest('#apply-dash-starter-btn')) {
        applyDashboardStarterPack();
        return;
      }
      if (e.target.closest('#dismiss-dash-starter-btn')) {
        dismissStarter('dashboard');
        document.getElementById('starter-pack-dashboard')?.remove();
        return;
      }

      // Botones visuales de inserción de campos en plantillas
      const insertFieldBtn = e.target.closest('[data-insert-field]');
      if (insertFieldBtn) {
        const token = insertFieldBtn.dataset.insertField;
        insertFieldAtCursor(document.getElementById('snippet-code-input'), token);
        return;
      }

      // Selector de escala de lectura
      const scaleBtn = e.target.closest('[data-reading-scale]');
      if (scaleBtn) {
        const scale = scaleBtn.dataset.readingScale;
        localStorage.setItem(SCALE_KEY, scale);
        applyReadingScale(scale);
        if (typeof showToast === 'function') {
          showToast(scale === 'comfort' ? 'Tamaño de lectura cómodo (+15%) activado.' : 'Tamaño de lectura estándar activado.');
        }
        return;
      }

      // Tour guiado de 4 pasos
      if (e.target.closest('#open-guided-tour-btn')) {
        openGuidedTour();
        return;
      }
      if (e.target.closest('#close-guided-tour-btn')) {
        document.getElementById('guided-tour-modal')?.classList.add('hidden');
        return;
      }
      if (e.target.closest('#tour-prev-btn')) {
        if (currentTourIndex > 0) {
          currentTourIndex--;
          renderTourStep();
        }
        return;
      }
      if (e.target.closest('#tour-next-btn')) {
        if (currentTourIndex < TOUR_STEPS.length - 1) {
          currentTourIndex++;
          renderTourStep();
        } else {
          document.getElementById('guided-tour-modal')?.classList.add('hidden');
        }
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initUxAssistant);
  } else {
    initUxAssistant();
  }
})();