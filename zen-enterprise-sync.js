/* ==========================================================================
   ZEN DECK ENTERPRISE LAYER (zen-enterprise-sync.js)
   1. Verificación obligatoria de correo electrónico al registrarse/iniciar sesión
   2. Onboarding de selección de módulos en el primer acceso de cada cuenta
   3. Perfil Ejecutivo vs. Completo sincronizado por usuario
   4. Arrastre libre 2D de widgets en toda la cuadrícula (Desktop + Móvil)
   5. Motor único de Sincronización Multidispositivo (Realtime + Visibility)
   ========================================================================== */
(() => {
  'use strict';

  const EXECUTIVE_DEFAULT_HIDDEN = ['parleys-module', 'gaming-module'];
  const ENTERPRISE_ONBOARDING_MODULES = [
    {
      id: 'dashboard-module',
      label: 'Resumen Ejecutivo',
      desc: 'Clima, divisas, enfoque Pomodoro, notas, tareas y recordatorios.'
    },
    {
      id: 'life-module',
      label: 'Agenda y Correo',
      desc: 'Calendario unificado, agenda diaria, Google/Outlook y enlaces .ics.'
    },
    {
      id: 'finance-module',
      label: 'Finanzas y Tesorería',
      desc: 'Cuentas multi-divisa, movimientos, presupuestos y metas.'
    },
    {
      id: 'snippets-module',
      label: 'Base Técnica',
      desc: 'Comandos, consultas SQL, scripts y notas técnicas.'
    },
    {
      id: 'parleys-module',
      label: 'Modelado Probabilístico',
      desc: 'Cuotas diarias, probabilidades calculadas y simulador.'
    },
    {
      id: 'gaming-module',
      label: 'Integración de Equipos',
      desc: 'Biblioteca de juegos, sesiones en grupo y ruleta.'
    }
  ];

  let realtimeChannel = null;
  let realtimeUserId = null;
  let pendingVerificationEmail = '';
  let resendCooldownTimer = null;
  let syncDebounceTimer = null;
  let isPullingCloud = false;

  /* ------------------------------------------------------------------------
     1. INDICADOR VISUAL DE ESTADO DE SINCRONIZACIÓN
     ------------------------------------------------------------------------ */
  function ensureMobileSyncPill() {
    if (!document.getElementById('zen-sync-pill-style')) {
      const st = document.createElement('style');
      st.id = 'zen-sync-pill-style';
      st.textContent = `
        #zen-mobile-sync-pill { display: none; align-items: center; gap: 6px; height: 36px; padding: 0 10px; border-radius: 999px; border: 1px solid var(--zd-border); background: var(--zd-bg-surface); color: var(--zd-text-secondary); font: 600 11px var(--zd-font-sans); cursor: pointer; }
        #zen-mobile-sync-pill .zd-mob-sync-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--zd-success-text); flex-shrink: 0; }
        @media (max-width: 960px) { #zen-mobile-sync-pill { display: inline-flex; } }
      `;
      document.head.appendChild(st);
    }

    const syncCard = document.querySelector('.zd-sync-card');
    if (syncCard && !syncCard.dataset.manualSyncBound) {
      syncCard.dataset.manualSyncBound = '1';
      syncCard.style.cursor = 'pointer';
      syncCard.title = 'Clic para sincronizar ahora con Supabase';
      syncCard.addEventListener('click', (e) => {
        if (e.target.closest('#logout-btn')) return;
        pullFullCloudSnapshot(false);
        if (typeof window.showToast === 'function') window.showToast('Sincronizando con Supabase...');
      });
    }

    let mobPill = document.getElementById('zen-mobile-sync-pill');
    const controls = document.querySelector('.zd-topbar-controls');
    if (!mobPill && controls) {
      mobPill = document.createElement('button');
      mobPill.type = 'button';
      mobPill.id = 'zen-mobile-sync-pill';
      mobPill.title = 'Estado de sincronización (toca para actualizar)';
      mobPill.innerHTML = '<span class="zd-mob-sync-dot"></span><span id="zen-mobile-sync-label">Online</span>';
      mobPill.addEventListener('click', () => {
        pullFullCloudSnapshot(false);
        if (typeof window.showToast === 'function') window.showToast('Sincronizando con Supabase...');
      });
      controls.prepend(mobPill);
    }
    return mobPill;
  }

  function setSyncIndicator(status, label) {
    const mobPill = ensureMobileSyncPill();
    const textEl = document.getElementById('zen-sync-text');
    const subEl = document.querySelector('.zd-sync-card .zd-muted');
    const dotEl = document.querySelector('.zd-sync-dot');
    const mobDot = mobPill?.querySelector('.zd-mob-sync-dot');
    const mobLbl = document.getElementById('zen-mobile-sync-label');

    const color = status === 'offline' ? '#FFB257' : status === 'syncing' ? '#38BDF8' : 'var(--zd-success-text)';
    if (dotEl) dotEl.style.background = color;
    if (mobDot) mobDot.style.background = color;
    if (textEl) textEl.textContent = label;

    const nowTime = new Date().toLocaleTimeString('es-HN', { hour: '2-digit', minute: '2-digit' });
    if (subEl) {
      subEl.textContent =
        status === 'offline'
          ? 'Modo local sin red'
          : status === 'syncing'
            ? 'Enviando a Supabase...'
            : `Supabase · ${nowTime}`;
    }
    if (mobLbl) {
      mobLbl.textContent = status === 'offline' ? 'Offline' : status === 'syncing' ? 'Sync...' : 'Online';
    }
  }

  /* ------------------------------------------------------------------------
     2. BLOQUEO ESTRICTO DE VERIFICACIÓN DE CORREO ELECTRÓNICO
     ------------------------------------------------------------------------ */
  function isUserEmailVerified(user) {
    if (!user) return false;
    return Boolean(user.email_confirmed_at || user.confirmed_at);
  }

  function showVerifyEmailGate(email) {
    pendingVerificationEmail = String(email || '').trim();
    const authView = document.getElementById('auth-view');
    const appView = document.getElementById('app-view');
    const verifyView = document.getElementById('verify-email-view');
    const targetEmailEl = document.getElementById('verify-target-email');

    if (authView) authView.classList.add('hidden');
    if (appView) appView.classList.add('hidden');
    if (verifyView) verifyView.classList.remove('hidden');
    if (targetEmailEl && pendingVerificationEmail) {
      targetEmailEl.textContent = pendingVerificationEmail;
    }
  }

  function hideVerifyEmailGateToLogin() {
    const authView = document.getElementById('auth-view');
    const appView = document.getElementById('app-view');
    const verifyView = document.getElementById('verify-email-view');

    if (verifyView) verifyView.classList.add('hidden');
    if (appView) appView.classList.add('hidden');
    if (authView) authView.classList.remove('hidden');
  }

  function startResendCooldown(seconds = 60) {
    const btn = document.getElementById('resend-verification-btn');
    if (!btn) return;
    clearInterval(resendCooldownTimer);
    let remaining = seconds;
    btn.disabled = true;
    btn.textContent = `Reenviar disponible en ${remaining}s`;

    resendCooldownTimer = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearInterval(resendCooldownTimer);
        btn.disabled = false;
        btn.textContent = 'Reenviar correo de verificación';
      } else {
        btn.textContent = `Reenviar disponible en ${remaining}s`;
      }
    }, 1000);
  }

  /* ------------------------------------------------------------------------
     3. ONBOARDING DE MÓDULOS (SOLO USUARIOS NUEVOS O SIN CONFIGURAR EN NUBE)
     ------------------------------------------------------------------------ */
  function getOnboardingStorageKey(user) {
    const uidVal = user?.id || state.user?.id || 'guest';
    return `zen_onboarding_done_${uidVal}`;
  }

  function renderEnterpriseOnboardingModal(defaultHidden = EXECUTIVE_DEFAULT_HIDDEN) {
    const modal = document.getElementById('onboarding-modal');
    const grid = document.getElementById('onboarding-modules-grid');
    if (!modal || !grid) return;

    const hiddenSet = new Set(defaultHidden);
    grid.innerHTML = ENTERPRISE_ONBOARDING_MODULES.map(
      (m) => `
      <label class="onboarding-module-option">
        <input type="checkbox" name="onboard-mod" value="${m.id}" ${!hiddenSet.has(m.id) ? 'checked' : ''} />
        <div>
          <span class="onboarding-module-title">${m.label}</span>
          <span class="onboarding-module-desc">${m.desc}</span>
        </div>
      </label>
    `
    ).join('');

    modal.classList.remove('hidden');
  }

  async function persistOnboardingStateToCloud(newHidden, workspaceMode) {
    if (!state.user) return;

    // 1. Guardar en user_metadata de Supabase Auth (persiste aunque no exista fila en profiles)
    try {
      await sb.auth.updateUser({
        data: {
          zen_onboarding_done: true,
          zen_hidden_modules: newHidden,
          zen_workspace_mode: workspaceMode
        }
      });
    } catch (_) {}

    // 2. Guardar directamente en profiles.widget_sizes._prefs (sin debounce)
    try {
      const { data: existing } = await sb
        .from('profiles')
        .select('widget_sizes')
        .eq('id', state.user.id)
        .maybeSingle();

      const currentWs =
        existing?.widget_sizes && typeof existing.widget_sizes === 'object'
          ? existing.widget_sizes
          : { ...(state.widgetLayout || {}) };

      const updatedWs = {
        ...currentWs,
        _prefs: {
          ...(currentWs._prefs || {}),
          onboardingDone: true,
          hiddenModules: newHidden,
          workspaceMode
        }
      };

      const { error: updateErr } = await sb
        .from('profiles')
        .update({
          widget_sizes: updatedWs,
          updated_at: new Date().toISOString()
        })
        .eq('id', state.user.id);

      if (updateErr) {
        await sb.from('profiles').upsert(
          {
            id: state.user.id,
            widget_sizes: updatedWs,
            updated_at: new Date().toISOString()
          },
          { onConflict: 'id' }
        );
      }
    } catch (_) {}
  }

  async function evaluateAndShowFirstTimeOnboarding() {
    if (!state.user) return;

    const uid = state.user.id;
    const localDone = localStorage.getItem(getOnboardingStorageKey(state.user)) === '1';
    const metaDone = state.user.user_metadata?.zen_onboarding_done === true;

    // Si ya consta en memoria, caché local o metadatos de Auth, no volver a mostrar
    if (state.onboardingDone === true || localDone || metaDone) {
      state.onboardingDone = true;
      try {
        localStorage.setItem(getOnboardingStorageKey(state.user), '1');
      } catch (_) {}

      if (metaDone && Array.isArray(state.user.user_metadata?.zen_hidden_modules)) {
        state.hiddenModules = state.user.user_metadata.zen_hidden_modules;
        if (state.user.user_metadata?.zen_workspace_mode) {
          state.workspaceMode = state.user.user_metadata.zen_workspace_mode;
        }
        try {
          localStorage.setItem(getUserModulesStorageKey(), JSON.stringify(state.hiddenModules));
        } catch (_) {}
        applyWorkspaceModeUI();
      }
      return;
    }

    // Consultar Supabase profiles antes de decidir si mostrar el formulario
    try {
      const { data } = await sb
        .from('profiles')
        .select('widget_sizes')
        .eq('id', uid)
        .maybeSingle();

      const prefs = data?.widget_sizes?._prefs;
      if (prefs?.onboardingDone === true) {
        state.onboardingDone = true;
        if (Array.isArray(prefs.hiddenModules)) {
          state.hiddenModules = prefs.hiddenModules;
          localStorage.setItem(getUserModulesStorageKey(), JSON.stringify(prefs.hiddenModules));
        }
        if (prefs.workspaceMode) {
          state.workspaceMode = prefs.workspaceMode;
        }
        localStorage.setItem(getOnboardingStorageKey(state.user), '1');
        applyWorkspaceModeUI();
        return;
      }
    } catch (_) {}

    // Solo llega aquí si es usuario nuevo o usuario antiguo que nunca lo ha llenado
    const initialHidden =
      Array.isArray(state.hiddenModules) && state.hiddenModules.length
        ? state.hiddenModules
        : EXECUTIVE_DEFAULT_HIDDEN;

    renderEnterpriseOnboardingModal(initialHidden);
  }

  const onboardingForm = document.getElementById('onboarding-modules-form');
  if (onboardingForm) {
    onboardingForm.addEventListener(
      'submit',
      async (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();

        const checkedIds = Array.from(
          onboardingForm.querySelectorAll('input[name="onboard-mod"]:checked')
        ).map((el) => el.value);

        if (!checkedIds.length) {
          if (typeof window.showToast === 'function') {
            window.showToast('Selecciona al menos un módulo para comenzar.');
          }
          return;
        }

        const newHidden = ENTERPRISE_ONBOARDING_MODULES
          .map((m) => m.id)
          .filter((id) => !checkedIds.includes(id));

        const nextMode = newHidden.length === 0 ? 'full' : 'executive';

        state.hiddenModules = newHidden;
        state.onboardingDone = true;
        state.workspaceMode = nextMode;

        try {
          localStorage.setItem(getUserModulesStorageKey(), JSON.stringify(newHidden));
          localStorage.setItem(getOnboardingStorageKey(state.user), '1');
          if (state.user?.email) {
            localStorage.removeItem(`zen_pending_onboarding_${state.user.email.toLowerCase()}`);
          }
        } catch (_) {}

        applyWorkspaceModeUI();

        const modal = document.getElementById('onboarding-modal');
        if (modal) modal.classList.add('hidden');
        if (typeof window.showToast === 'function') {
          window.showToast(`Espacio configurado con ${checkedIds.length} módulo(s) activo(s).`);
        }

        await persistOnboardingStateToCloud(newHidden, nextMode);
        window.syncProfileToSupabase();
      },
      true
    );
  }

  document.getElementById('onboarding-select-all-btn')?.addEventListener('click', () => {
    document.querySelectorAll('#onboarding-modules-grid input[name="onboard-mod"]').forEach((cb) => {
      cb.checked = true;
    });
  });

  document.getElementById('onboarding-select-exec-btn')?.addEventListener('click', () => {
    const execSet = new Set(EXECUTIVE_DEFAULT_HIDDEN);
    document.querySelectorAll('#onboarding-modules-grid input[name="onboard-mod"]').forEach((cb) => {
      cb.checked = !execSet.has(cb.value);
    });
  });

  /* ------------------------------------------------------------------------
     4. GUARDIA DE ENTRADA + INTERCEPCIÓN DE REGISTRO/LOGIN
     ------------------------------------------------------------------------ */
  if (typeof window.enterApp === 'function') {
    const originalEnterApp = window.enterApp;
    window.enterApp = async function guardedEnterApp(user) {
      if (!user) return;

      if (!isUserEmailVerified(user)) {
        try {
          await sb.auth.signOut({ scope: 'local' });
        } catch (_) {}
        showVerifyEmailGate(user.email);
        return;
      }

      const verifyView = document.getElementById('verify-email-view');
      if (verifyView) verifyView.classList.add('hidden');

      await originalEnterApp(user);
      applyWorkspaceModeUI();
      setupRealtimeSync(user.id);
      initCollapsibleWidgetForms();
      await evaluateAndShowFirstTimeOnboarding();
    };
  }

  const authForm = document.getElementById('auth-form');
  if (authForm) {
    authForm.addEventListener(
      'submit',
      async (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();

        const email = (document.getElementById('email')?.value || '').trim();
        const password = document.getElementById('password')?.value || '';
        const fullName = (document.getElementById('full-name')?.value || '').trim();
        const errEl = document.getElementById('auth-error');
        const okEl = document.getElementById('auth-success');
        const btn = document.getElementById('auth-submit-btn');

        if (errEl) errEl.classList.add('hidden');
        if (okEl) okEl.classList.add('hidden');
        if (btn) btn.disabled = true;

        const redirectTo = `${window.location.origin}${window.location.pathname}`;

        try {
          if (state.authMode === 'register') {
            const { data, error } = await sb.auth.signUp({
              email,
              password,
              options: {
                emailRedirectTo: redirectTo,
                data: {
                  full_name: fullName || email.split('@')[0],
                  workspace_mode: 'executive'
                }
              }
            });
            if (error) throw error;

            try {
              localStorage.setItem(`zen_pending_onboarding_${email.toLowerCase()}`, '1');
            } catch (_) {}

            if (data?.user && isUserEmailVerified(data.user) && data?.session) {
              await window.enterApp(data.user);
            } else {
              try {
                await sb.auth.signOut({ scope: 'local' });
              } catch (_) {}
              showVerifyEmailGate(email);
              startResendCooldown(60);
            }
          } else {
            const { data, error } = await sb.auth.signInWithPassword({ email, password });
            if (error) {
              if (/email not confirmed/i.test(error.message || '')) {
                showVerifyEmailGate(email);
                return;
              }
              throw error;
            }
            if (data?.user && !isUserEmailVerified(data.user)) {
              try {
                await sb.auth.signOut({ scope: 'local' });
              } catch (_) {}
              showVerifyEmailGate(email);
              return;
            }
            if (data?.user) {
              await window.enterApp(data.user);
            }
          }
        } catch (err) {
          if (errEl) {
            errEl.textContent = err.message || 'No se pudo autenticar. Verifica tus credenciales.';
            errEl.classList.remove('hidden');
          }
        } finally {
          if (btn) btn.disabled = false;
        }
      },
      true
    );
  }

  document.getElementById('resend-verification-btn')?.addEventListener('click', async () => {
    const okEl = document.getElementById('verify-feedback-msg');
    const errEl = document.getElementById('verify-error-msg');
    if (okEl) okEl.classList.add('hidden');
    if (errEl) errEl.classList.add('hidden');

    if (!pendingVerificationEmail) return;
    try {
      const redirectTo = `${window.location.origin}${window.location.pathname}`;
      const { error } = await sb.auth.resend({
        type: 'signup',
        email: pendingVerificationEmail,
        options: { emailRedirectTo: redirectTo }
      });
      if (error) throw error;
      if (okEl) {
        okEl.textContent = 'Nuevo enlace enviado. Revisa tu bandeja de entrada o carpeta de spam.';
        okEl.classList.remove('hidden');
      }
      startResendCooldown(60);
    } catch (err) {
      if (errEl) {
        errEl.textContent = err.message || 'No se pudo reenviar el correo.';
        errEl.classList.remove('hidden');
      }
    }
  });

  document.getElementById('check-verified-btn')?.addEventListener('click', async () => {
    const errEl = document.getElementById('verify-error-msg');
    if (errEl) errEl.classList.add('hidden');

    try {
      const { data, error } = await sb.auth.getUser();
      if (!error && data?.user && isUserEmailVerified(data.user)) {
        await window.enterApp(data.user);
        return;
      }
      hideVerifyEmailGateToLogin();
      const emailInput = document.getElementById('email');
      if (emailInput && pendingVerificationEmail) emailInput.value = pendingVerificationEmail;
      const okEl = document.getElementById('auth-success');
      if (okEl) {
        okEl.textContent = 'Si ya hiciste clic en el enlace de tu correo, inicia sesión para entrar.';
        okEl.classList.remove('hidden');
      }
    } catch (_) {
      hideVerifyEmailGateToLogin();
    }
  });

  document.getElementById('verify-back-login-btn')?.addEventListener('click', () => {
    hideVerifyEmailGateToLogin();
  });

  /* ------------------------------------------------------------------------
     5. MODO EJECUTIVO VS. COMPLETO + LIMPIEZA VISUAL DE FORMULARIOS
     ------------------------------------------------------------------------ */
  function getUserModulesStorageKey() {
    return state.user?.id ? `zen_hidden_modules_${state.user.id}` : 'zen_hidden_modules_guest';
  }

  function applyWorkspaceModeUI() {
    const mode = state.workspaceMode || 'executive';
    const isExecutive = mode === 'executive';

    if (!Array.isArray(state.hiddenModules)) {
      try {
        const stored = JSON.parse(localStorage.getItem(getUserModulesStorageKey()) || 'null');
        state.hiddenModules = Array.isArray(stored)
          ? stored
          : isExecutive
            ? [...EXECUTIVE_DEFAULT_HIDDEN]
            : [];
      } catch (_) {
        state.hiddenModules = isExecutive ? [...EXECUTIVE_DEFAULT_HIDDEN] : [];
      }
    }

    const hiddenSet = new Set(state.hiddenModules);
    document.querySelectorAll('.module-nav .nav-pill[data-target]').forEach((pill) => {
      const modId = pill.dataset.target;
      pill.classList.toggle('hidden', hiddenSet.has(modId));
    });

    const toggleBtn = document.getElementById('workspace-mode-toggle-btn');
    if (toggleBtn) {
      const labelTxt = isExecutive ? 'Modo Ejecutivo' : 'Vista Completa';
      const spanEl = toggleBtn.querySelector('span');
      if (spanEl) spanEl.textContent = labelTxt;
      else toggleBtn.textContent = labelTxt;
    }

    if (hiddenSet.has(state.activeModule) && typeof window.switchModule === 'function') {
      const firstVisible = ENTERPRISE_ONBOARDING_MODULES.find((m) => !hiddenSet.has(m.id));
      if (firstVisible) window.switchModule(firstVisible.id);
    }
  }

  document.getElementById('workspace-mode-toggle-btn')?.addEventListener('click', () => {
    const nextMode = (state.workspaceMode || 'executive') === 'executive' ? 'full' : 'executive';
    state.workspaceMode = nextMode;
    state.hiddenModules = nextMode === 'executive' ? [...EXECUTIVE_DEFAULT_HIDDEN] : [];
    try {
      localStorage.setItem(getUserModulesStorageKey(), JSON.stringify(state.hiddenModules));
    } catch (_) {}
    applyWorkspaceModeUI();
    window.syncProfileToSupabase();
    if (typeof window.showToast === 'function') {
      window.showToast(
        nextMode === 'executive'
          ? 'Modo Ejecutivo activado (4 módulos principales).'
          : 'Vista Completa activada (todos los módulos visibles).'
      );
    }
  });

  function initCollapsibleWidgetForms() {
    const formIds = ['habit-form', 'link-form', 'todo-form', 'reminder-form'];
    formIds.forEach((id) => {
      const form = document.getElementById(id);
      if (!form || form.dataset.zenCollapsibleReady === '1') return;
      form.dataset.zenCollapsibleReady = '1';
      form.classList.add('zen-collapsible-form', 'is-collapsed');

      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'zen-inline-add-trigger';
      trigger.innerHTML = '<span>+ Nuevo registro</span>';
      trigger.addEventListener('click', () => {
        const collapsed = form.classList.toggle('is-collapsed');
        trigger.innerHTML = collapsed ? '<span>+ Nuevo registro</span>' : '<span>Ocultar formulario</span>';
        if (!collapsed) form.querySelector('input')?.focus();
      });

      form.parentNode.insertBefore(trigger, form);
    });
  }

  /* ------------------------------------------------------------------------
     6. MOTOR DE ARRASTRE LIBRE 2D EN TODA LA CUADRÍCULA (BENTO GRID)
     ------------------------------------------------------------------------ */
  function initFree2DBentoDragAndDrop() {
    if (window.__zenFree2DDndInstalled) return;
    window.__zenFree2DDndInstalled = true;

    const INTERACTIVE_SELECTOR = [
      'button',
      'a',
      'input',
      'select',
      'textarea',
      'label',
      '[contenteditable="true"]',
      '.odd-chip',
      '.resize-btn',
      '.hide-widget-btn',
      '.no-drag'
    ].join(',');

    const dragState = {
      pending: false,
      active: false,
      pointerId: null,
      widget: null,
      zone: null,
      ghost: null,
      startX: 0,
      startY: 0,
      offsetX: 0,
      offsetY: 0,
      lastX: 0,
      lastY: 0,
      swapCooldownUntil: 0,
      scrollRaf: null
    };

    function purgeGhosts() {
      document.querySelectorAll('.zen-touch-ghost').forEach((el) => el.remove());
    }

    function runAutoScroll() {
      if (!dragState.active) return;
      const edge = 75;
      const vh = window.innerHeight;
      if (dragState.lastY < edge) {
        window.scrollBy(0, -14);
      } else if (dragState.lastY > vh - edge) {
        window.scrollBy(0, 14);
      }
      dragState.scrollRaf = requestAnimationFrame(runAutoScroll);
    }

    function cleanupDrag(commit = false) {
      if (dragState.scrollRaf) cancelAnimationFrame(dragState.scrollRaf);
      if (dragState.ghost) dragState.ghost.remove();
      purgeGhosts();

      if (dragState.widget) {
        dragState.widget.classList.remove('dragging');
        if (dragState.active) {
          dragState.widget.classList.add('drop-settle');
          const settled = dragState.widget;
          setTimeout(() => settled.classList.remove('drop-settle'), 360);
        }
      }

      if (dragState.zone) {
        dragState.zone.classList.remove('dropzone-active', 'is-reordering');
        if (commit && dragState.active && typeof window.persistModuleLayout === 'function') {
          window.persistModuleLayout(dragState.zone);
        }
      }

      dragState.pending = false;
      dragState.active = false;
      dragState.pointerId = null;
      dragState.widget = null;
      dragState.zone = null;
      dragState.ghost = null;
      dragState.swapCooldownUntil = 0;
      dragState.scrollRaf = null;
    }

    function findTargetInsertion(zone, draggedWidget, clientX, clientY) {
      const directEl = document.elementFromPoint(clientX, clientY)?.closest('.zen-widget');
      if (!directEl || directEl === draggedWidget || directEl.parentElement !== zone) {
        return null;
      }

      const rect = directEl.getBoundingClientRect();
      // Solo dispara intercambio cuando el puntero entra en el cuerpo central de la tarjeta destino
      const inInnerX = Math.abs(clientX - (rect.left + rect.width / 2)) < rect.width * 0.42;
      const inInnerY = Math.abs(clientY - (rect.top + rect.height / 2)) < rect.height * 0.42;
      if (!inInnerX || !inInnerY) return null;

      const visibleCards = Array.from(zone.querySelectorAll(':scope > .zen-widget:not(.hidden)'));
      const dragIdx = visibleCards.indexOf(draggedWidget);
      const targetIdx = visibleCards.indexOf(directEl);
      if (dragIdx === -1 || targetIdx === -1 || dragIdx === targetIdx) return null;

      return { ref: directEl, after: dragIdx < targetIdx };
    }

    document.addEventListener(
      'pointerdown',
      (e) => {
        if (e.button !== 0) return;
        const isMobile = window.innerWidth <= 768;
        if (isMobile && !document.body.classList.contains('board-edit-mode')) return;

        const widget = e.target.closest('.zen-widget');
        const zone = widget?.closest('.module-dropzone');
        if (!widget || !zone) return;
        if (e.target.closest(INTERACTIVE_SELECTOR)) return;

        e.stopImmediatePropagation();
        cleanupDrag(false);

        dragState.pending = true;
        dragState.pointerId = e.pointerId;
        dragState.widget = widget;
        dragState.zone = zone;
        dragState.startX = e.clientX;
        dragState.startY = e.clientY;
        dragState.lastX = e.clientX;
        dragState.lastY = e.clientY;
      },
      true
    );

    document.addEventListener(
      'pointermove',
      (e) => {
        if ((!dragState.pending && !dragState.active) || e.pointerId !== dragState.pointerId) return;
        e.stopImmediatePropagation();

        if (dragState.pending && !dragState.active) {
          const dist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
          if (dist < 8) return;

          window.getSelection?.()?.removeAllRanges();
          purgeGhosts();

          const rect = dragState.widget.getBoundingClientRect();
          const ghost = dragState.widget.cloneNode(true);
          ghost.removeAttribute('id');
          ghost.classList.remove('dragging', 'drop-settle');
          ghost.classList.add('zen-touch-ghost');
          Object.assign(ghost.style, {
            position: 'fixed',
            left: `${rect.left}px`,
            top: `${rect.top}px`,
            width: `${rect.width}px`,
            height: `${rect.height}px`,
            margin: '0',
            animation: 'none',
            transition: 'none',
            pointerEvents: 'none',
            zIndex: '9999'
          });
          document.body.appendChild(ghost);

          dragState.pending = false;
          dragState.active = true;
          dragState.ghost = ghost;
          dragState.offsetX = dragState.startX - rect.left;
          dragState.offsetY = dragState.startY - rect.top;

          dragState.widget.classList.add('dragging');
          dragState.zone.classList.add('dropzone-active', 'is-reordering');
          dragState.scrollRaf = requestAnimationFrame(runAutoScroll);
        }

        if (!dragState.active || !dragState.ghost) return;
        e.preventDefault();

        dragState.lastX = e.clientX;
        dragState.lastY = e.clientY;
        dragState.ghost.style.left = `${e.clientX - dragState.offsetX}px`;
        dragState.ghost.style.top = `${e.clientY - dragState.offsetY}px`;

        if (performance.now() < dragState.swapCooldownUntil) return;

        const placement = findTargetInsertion(dragState.zone, dragState.widget, e.clientX, e.clientY);
        if (!placement || !placement.ref) return;

        const desiredNextSibling = placement.after ? placement.ref.nextSibling : placement.ref;
        if (desiredNextSibling !== dragState.widget && dragState.widget.nextSibling !== desiredNextSibling) {
          dragState.zone.insertBefore(dragState.widget, desiredNextSibling);
          dragState.swapCooldownUntil = performance.now() + 180;
        }
      },
      true
    );

    document.addEventListener(
      'pointerup',
      (e) => {
        if ((dragState.pending || dragState.active) && e.pointerId === dragState.pointerId) {
          e.stopImmediatePropagation();
          cleanupDrag(true);
        }
      },
      true
    );

    document.addEventListener(
      'pointercancel',
      (e) => {
        if ((dragState.pending || dragState.active) && e.pointerId === dragState.pointerId) {
          e.stopImmediatePropagation();
          cleanupDrag(false);
        }
      },
      true
    );

    window.addEventListener('blur', () => cleanupDrag(false));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && (dragState.pending || dragState.active)) {
        cleanupDrag(false);
      }
    });
  }

  /* ------------------------------------------------------------------------
     7. SINCRONIZACIÓN ATÓMICA DE PERFIL (ELIMINA RACE CONDITIONS EN profiles)
     ------------------------------------------------------------------------ */
  let realtimePullTimer = null;

  window.syncProfileToSupabase = function unifiedAtomicProfileSync() {
    if (typeof window.saveLocalPrefs === 'function') window.saveLocalPrefs();
    if (!state.user || !state.hydrationComplete) return;

    setSyncIndicator('syncing', 'Sincronizando...');
    clearTimeout(syncDebounceTimer);

    syncDebounceTimer = setTimeout(async () => {
      try {
        const dashLayout = state.widgetLayout?.['dashboard-module'] || {};
        const remoteIcsSources = (state.icsSources || [])
          .filter((s) => s.url)
          .map(({ id, name, url }) => ({ id, name, url }));

        const unifiedWidgetSizes = {
          ...(state.widgetLayout || {}),
          _prefs: {
            outlookClientId: state.outlookClientId || '',
            financePeriod: state.financePeriod || '30',
            financeCurrency: state.financeCurrency || 'HNL',
            categoryBudgets: state.categoryBudgets || {},
            savingsGoal: state.savingsGoal || {
              title: 'Fondo de Emergencia',
              target: 25000,
              currency: 'HNL'
            },
            icsSources: remoteIcsSources,
            customLifeEvents: (state.customLifeEvents || []).slice(-60),
            appearance: state.appearance || {},
            reminders: state.reminders || [],
            onboardingDone: Boolean(state.onboardingDone),
            defaultStartupModule: state.defaultStartupModule || 'dashboard-module',
            lastVisitedModule: state.lastVisitedModule || state.activeModule || 'dashboard-module',
            hiddenModules: state.hiddenModules || EXECUTIVE_DEFAULT_HIDDEN,
            workspaceMode: state.workspaceMode || 'executive',
            rouletteManual: state.rouletteManualItems || [],
            rouletteHistory: (state.rouletteHistory || []).slice(0, 20),
            gamingSessionHistory: (state.gamingSessionHistory || []).slice(0, 30),
            gamingProfiles: (state.gamingProfiles || []).slice(0, 40),
            gamingSquad: state.gamingSquad || {},
            favoriteTeams: state.favoriteTeams || [],
            placedParleys: (state.placedParleys || []).slice(0, 50)
          }
        };

        const payload = {
          weather_city: state.weatherCity?.name || 'San Pedro Sula, HN',
          weather_lat: state.weatherCity?.lat ?? 15.5042,
          weather_lon: state.weatherCity?.lon ?? -88.025,
          currency_from: state.currencyFrom || 'USD',
          currency_to: state.currencyTo || 'HNL',
          google_client_id: state.googleClientId || null,
          widget_order: dashLayout.order || [],
          hidden_widgets: dashLayout.hidden || [],
          widget_sizes: unifiedWidgetSizes,
          layout_desktop: state.widgetLayoutDesktop || {},
          layout_mobile: state.widgetLayoutMobile || {},
          habits: state.habits || [],
          habits_date: state.habitsDate || new Date().toISOString().slice(0, 10),
          scratchpad: state.scratchpad || '',
          updated_at: new Date().toISOString()
        };

        const { error } = await sb
          .from('profiles')
          .update(payload)
          .eq('id', state.user.id);

        if (error) {
          const { error: upsertErr } = await sb
            .from('profiles')
            .upsert({ id: state.user.id, ...payload }, { onConflict: 'id' });
          if (upsertErr) throw upsertErr;
        }

        setSyncIndicator('synced', 'Sincronizado');
        const padStatus = document.getElementById('scratchpad-status');
        if (padStatus) padStatus.textContent = 'Sincronizado';
      } catch (_) {
        setSyncIndicator(navigator.onLine ? 'synced' : 'offline', navigator.onLine ? 'Sincronizado' : 'Sin conexión');
      }
    }, 550);
  };

  /* ------------------------------------------------------------------------
     8. CONCILIACIÓN COMPLETA MULTIDISPOSITIVO (INCLUYE BORRADOS Y REALTIME)
     ------------------------------------------------------------------------ */
  async function pullFullCloudSnapshot(silent = true) {
    if (!state.user || isPullingCloud || !navigator.onLine) return;
    isPullingCloud = true;
    if (!silent) setSyncIndicator('syncing', 'Actualizando...');

    const uidVal = state.user.id;
    try {
      const [profRes, accRes, txRes, planRes, todoRes, remRes, linkRes, gameRes, snipRes, goalRes] = await Promise.all([
        sb.from('profiles').select('*').eq('id', uidVal).maybeSingle(),
        sb.from('finance_accounts').select('*').eq('user_id', uidVal).order('created_at', { ascending: true }),
        sb.from('finance_transactions').select('*').eq('user_id', uidVal).order('tx_date', { ascending: false }),
        sb.from('finance_planned').select('*').eq('user_id', uidVal).order('next_date', { ascending: true }),
        sb.from('todos').select('*').eq('user_id', uidVal).order('created_at', { ascending: false }),
        sb.from('reminders').select('*').eq('user_id', uidVal),
        sb.from('quick_links').select('*').eq('user_id', uidVal),
        sb.from('gaming_items').select('*').eq('user_id', uidVal).order('created_at', { ascending: false }),
        sb.from('tech_snippets').select('*').eq('user_id', uidVal).order('created_at', { ascending: false }),
        sb.from('finance_goals').select('*').eq('user_id', uidVal).order('created_at', { ascending: false })
      ]);

      if (profRes?.data) {
        const pr = profRes.data;
        const prefs = pr.widget_sizes?._prefs || {};
        if (typeof pr.scratchpad === 'string') state.scratchpad = pr.scratchpad;
        if (Array.isArray(pr.habits) && pr.habits.length) state.habits = pr.habits;
        if (prefs.workspaceMode) state.workspaceMode = prefs.workspaceMode;
        if (typeof prefs.onboardingDone === 'boolean') state.onboardingDone = prefs.onboardingDone;
        if (Array.isArray(prefs.hiddenModules)) {
          state.hiddenModules = prefs.hiddenModules;
          localStorage.setItem(getUserModulesStorageKey(), JSON.stringify(prefs.hiddenModules));
        }
        if (Array.isArray(prefs.gamingProfiles) && prefs.gamingProfiles.length) {
          state.gamingProfiles = prefs.gamingProfiles;
        }
        if (Array.isArray(prefs.favoriteTeams) && prefs.favoriteTeams.length) {
          state.favoriteTeams = prefs.favoriteTeams;
        }
        if (Array.isArray(prefs.placedParleys) && prefs.placedParleys.length && !(state.placedParleys || []).length) {
          state.placedParleys = prefs.placedParleys;
        }
        applyWorkspaceModeUI();
      }

      if (Array.isArray(accRes?.data)) {
        state.accounts = accRes.data.map((a) => ({
          id: a.id,
          name: a.name,
          type: a.account_type || 'Banco',
          currency: a.currency || 'HNL',
          balance: Number(a.balance) || 0
        }));
      }

      if (Array.isArray(txRes?.data)) {
        state.transactions = txRes.data.map((t) => ({
          id: t.id,
          accountId: t.account_id || '',
          categoryId: t.category_id || '',
          type: t.type === 'income' ? 'income' : 'expense',
          amount: Number(t.amount) || 0,
          currency: t.currency || 'HNL',
          description: t.description || 'Movimiento',
          recurring: Boolean(t.is_recurring),
          date: String(t.tx_date || '').slice(0, 10)
        }));
      }

      if (Array.isArray(planRes?.data)) {
        state.plannedPayments = planRes.data.map((p) => ({
          id: p.id,
          accountId: p.account_id || '',
          categoryId: p.category_id || '',
          type: p.type === 'income' ? 'income' : 'expense',
          title: p.title || 'Pago planificado',
          amount: Number(p.amount) || 0,
          currency: p.currency || 'USD',
          frequency: p.frequency || 'mensual',
          nextDate: String(p.next_date || '').slice(0, 10)
        }));
      }

      if (Array.isArray(todoRes?.data)) {
        state.todos = todoRes.data.map((t) => ({
          id: t.id,
          text: t.title || '',
          done: Boolean(t.completed)
        }));
      }

      if (Array.isArray(remRes?.data)) {
        state.reminders = remRes.data.map((r) => ({
          id: r.id,
          title: r.title || '',
          date: r.remind_at || r.due_date || r.date || ''
        }));
      }

      if (Array.isArray(linkRes?.data)) {
        state.links = linkRes.data.map((l) => ({
          id: l.id,
          title: l.title || l.url,
          url: l.url || '#'
        }));
      }

      if (!gameRes?.error && Array.isArray(gameRes?.data)) {
        state.gamingItems = gameRes.data.map((r) => ({
          id: r.id,
          title: r.title,
          mode: r.mode || 'Co-Op',
          status: r.status || 'playing',
          hoursPlayed: Number(r.hours_played) || 0,
          notes: r.notes || ''
        }));
      }

      if (!snipRes?.error && Array.isArray(snipRes?.data)) {
        state.techSnippets = snipRes.data.map((r) => ({
          id: r.id,
          title: r.title,
          tag: r.tag || 'PowerShell',
          code: r.code || '',
          notes: r.notes || ''
        }));
      }

      if (!goalRes?.error && Array.isArray(goalRes?.data)) {
        state.financeGoals = goalRes.data.map((r) => ({
          id: r.id,
          title: r.title,
          targetAmount: Number(r.target_amount) || 0,
          currentAmount: Number(r.current_amount) || 0,
          currency: r.currency || 'HNL',
          accountId: r.account_id || '',
          deadline: r.deadline || ''
        }));
      }

      if (typeof window.renderTodos === 'function') window.renderTodos();
      if (typeof window.renderReminders === 'function') window.renderReminders();
      if (typeof window.renderLinks === 'function') window.renderLinks();
      if (typeof window.renderHabits === 'function') window.renderHabits();
      if (typeof window.renderScratchpad === 'function') window.renderScratchpad();
      if (typeof window.renderFinanceModule === 'function') window.renderFinanceModule();
      if (typeof window.renderGamingModule === 'function') window.renderGamingModule();
      if (typeof window.renderSnippetsModule === 'function') window.renderSnippetsModule();
      if (typeof window.updatePulseWidget === 'function') window.updatePulseWidget();
      if (typeof window.syncZenMockupDashboard === 'function') window.syncZenMockupDashboard();

      setSyncIndicator('synced', 'Sincronizado');
    } catch (_) {
      setSyncIndicator(navigator.onLine ? 'synced' : 'offline', navigator.onLine ? 'Sincronizado' : 'Sin conexión');
    } finally {
      isPullingCloud = false;
    }
  }

  window.forceZenCloudSync = () => pullFullCloudSnapshot(false);

  function setupRealtimeSync(userId) {
    if (!userId || realtimeUserId === userId) return;
    if (realtimeChannel) {
      sb.removeChannel(realtimeChannel);
      realtimeChannel = null;
    }

    realtimeUserId = userId;
    const tables = [
      'profiles',
      'finance_accounts',
      'finance_transactions',
      'finance_planned',
      'finance_goals',
      'todos',
      'reminders',
      'quick_links',
      'custom_widgets',
      'gaming_items',
      'tech_snippets'
    ];

    let channel = sb.channel(`zen-sync-${userId}`);
    tables.forEach((tbl) => {
      const filterCol = tbl === 'profiles' ? 'id' : 'user_id';
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: tbl, filter: `${filterCol}=eq.${userId}` },
        () => {
          clearTimeout(realtimePullTimer);
          realtimePullTimer = setTimeout(() => pullFullCloudSnapshot(true), 450);
        }
      );
    });

    realtimeChannel = channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        setSyncIndicator('synced', 'Sincronizado');
      }
    });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.user) {
      pullFullCloudSnapshot(false);
    }
  });

  window.addEventListener('online', () => {
    setSyncIndicator('syncing', 'Reconectando...');
    if (state.user) pullFullCloudSnapshot(false);
  });

  window.addEventListener('offline', () => {
    setSyncIndicator('offline', 'Sin conexión · Local');
  });

  document.getElementById('logout-btn')?.addEventListener('click', () => {
    if (realtimeChannel) {
      sb.removeChannel(realtimeChannel);
      realtimeChannel = null;
      realtimeUserId = null;
    }
  });
})();
