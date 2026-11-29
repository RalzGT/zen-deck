/* ==========================================================================
   ZEN DECK ENTERPRISE — OPERACIONES GLOBALES, MONITOR SLA Y AUDITORÍA
   ========================================================================== */
(() => {
  'use strict';

  const SLA_STORAGE_KEY = 'zen_enterprise_sla_endpoints_v1';
  const AUDIT_LOG_KEY = 'zen_enterprise_audit_log_v1';

  const DEFAULT_ENDPOINTS = [
    { id: 'ep-supabase', name: 'Supabase Cloud Core', url: 'https://supabase.com', env: 'PROD', status: 'PENDING', latencyMs: null, lastCheck: null },
    { id: 'ep-github', name: 'GitHub Pages / CI Pipeline', url: 'https://github.com', env: 'PROD', status: 'PENDING', latencyMs: null, lastCheck: null }
  ];

  function loadSlaEndpoints() {
    try {
      const raw = JSON.parse(localStorage.getItem(SLA_STORAGE_KEY) || 'null');
      if (Array.isArray(raw) && raw.length) return raw;
    } catch (_) {}
    return [...DEFAULT_ENDPOINTS];
  }

  function saveSlaEndpoints(list) {
    try {
      localStorage.setItem(SLA_STORAGE_KEY, JSON.stringify(list));
    } catch (_) {}
  }

  function recordAuditEvent(action, detail = '') {
    try {
      const current = JSON.parse(localStorage.getItem(AUDIT_LOG_KEY) || '[]');
      const entry = {
        timestamp: new Date().toISOString(),
        actor: state?.user?.email || 'executive-session',
        module: state?.activeModule || 'dashboard-module',
        action,
        detail
      };
      const updated = [entry, ...(Array.isArray(current) ? current : [])].slice(0, 150);
      localStorage.setItem(AUDIT_LOG_KEY, JSON.stringify(updated));
    } catch (_) {}
  }

  /* ------------------------------------------------------------------------
     1. RELOJ CORPORATIVO MULTI-HUSO HORARIO EN VIVO (CST / EST / UTC)
     ------------------------------------------------------------------------ */
  function updateEnterpriseWorldClocks() {
    const now = new Date();
    const fmtLocal = new Intl.DateTimeFormat('es-HN', { hour: '2-digit', minute: '2-digit', hour12: false });
    const fmtNyc = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hour12: false });
    const fmtLon = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', hour12: false });

    const elLocal = document.getElementById('tz-clock-local');
    const elNyc = document.getElementById('tz-clock-nyc');
    const elLon = document.getElementById('tz-clock-lon');

    if (elLocal) elLocal.textContent = fmtLocal.format(now);
    if (elNyc) elNyc.textContent = fmtNyc.format(now);
    if (elLon) elLon.textContent = fmtLon.format(now);
  }

  /* ------------------------------------------------------------------------
     2. MONITOR SLA & SALUD DE ENDPOINTS (INGENIERÍA & RUNBOOKS)
     ------------------------------------------------------------------------ */
  let slaEndpoints = loadSlaEndpoints();

  function renderSlaEndpoints() {
    const listEl = document.getElementById('sla-endpoints-list');
    const pillEl = document.getElementById('sla-summary-pill');
    if (!listEl) return;

    const healthy = slaEndpoints.filter((e) => e.status === 'OPERATIONAL').length;
    if (pillEl) {
      pillEl.textContent = `${healthy}/${slaEndpoints.length} operativos`;
    }

    if (!slaEndpoints.length) {
      listEl.innerHTML = '<li class="muted-text">No hay endpoints configurados para monitoreo SLA.</li>';
      return;
    }

    listEl.innerHTML = slaEndpoints
      .map((ep) => {
        const badgeClass =
          ep.status === 'OPERATIONAL'
            ? 'sla-badge is-ok'
            : ep.status === 'DEGRADED'
              ? 'sla-badge is-down'
              : 'sla-badge';
        const statusLabel =
          ep.status === 'OPERATIONAL'
            ? `OPERATIONAL · ${ep.latencyMs}ms`
            : ep.status === 'DEGRADED'
              ? 'TIMEOUT / ERROR'
              : 'SIN VERIFICAR';

        return `
          <li class="glass-list-item" style="display:flex; justify-content:space-between; align-items:center; gap:0.6rem; flex-wrap:wrap;">
            <div style="min-width:180px;">
              <div style="display:flex; align-items:center; gap:0.45rem;">
                <strong>${escapeHTML(ep.name)}</strong>
                <span class="glass-pill" style="font-size:0.68rem;">${escapeHTML(ep.env || 'PROD')}</span>
              </div>
              <div class="muted-text" style="font-size:0.75rem; font-family:var(--font-mono);">${escapeHTML(ep.url)}</div>
            </div>
            <div style="display:flex; align-items:center; gap:0.4rem;">
              <span class="${badgeClass}">${statusLabel}</span>
              <button type="button" class="icon-btn" data-ping-endpoint="${escapeHTML(ep.id)}" title="Verificar latencia">↻</button>
              <button type="button" class="icon-btn" data-del-endpoint="${escapeHTML(ep.id)}" title="Quitar servicio">✕</button>
            </div>
          </li>
        `;
      })
      .join('');
  }

  async function probeEndpoint(ep) {
    const start = performance.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      await fetch(ep.url, { mode: 'no-cors', cache: 'no-store', signal: controller.signal });
      clearTimeout(timer);
      ep.latencyMs = Math.max(1, Math.round(performance.now() - start));
      ep.status = 'OPERATIONAL';
    } catch (_) {
      clearTimeout(timer);
      ep.latencyMs = null;
      ep.status = 'DEGRADED';
    }
    ep.lastCheck = new Date().toISOString();
  }

  async function pingAllSlaEndpoints(silent = false) {
    if (!slaEndpoints.length) return;
    await Promise.all(slaEndpoints.map((ep) => probeEndpoint(ep)));
    saveSlaEndpoints(slaEndpoints);
    renderSlaEndpoints();
    recordAuditEvent('SLA_HEALTH_CHECK', `Verificados ${slaEndpoints.length} endpoints corporativos`);
    if (!silent && typeof window.showToast === 'function') {
      window.showToast('Verificación SLA de servicios completada.');
    }
  }

  /* ------------------------------------------------------------------------
     3. EXPORTACIÓN DE SNAPSHOT EJECUTIVO AUDITADO + REPORTE PDF
     ------------------------------------------------------------------------ */
  function exportExecutiveSnapshot() {
    let auditLog = [];
    try {
      auditLog = JSON.parse(localStorage.getItem(AUDIT_LOG_KEY) || '[]');
    } catch (_) {}

    const snapshot = {
      schema: 'zen-deck-enterprise-snapshot/v1',
      exportedAt: new Date().toISOString(),
      organization: 'Zen Deck Enterprise Workspace',
      operator: {
        id: state?.user?.id || null,
        email: state?.user?.email || null,
        workspaceMode: state?.workspaceMode || 'executive'
      },
      kpis: {
        accountsCount: (state?.financeAccounts || []).length,
        transactionsCount: (state?.financeTransactions || []).length,
        plannedObligationsCount: (state?.financePlanned || []).length,
        pendingDeliverables: (state?.todos || []).filter((t) => !t.completed).length,
        runbooksCount: (state?.techSnippets || []).length,
        monitoredServices: slaEndpoints.length
      },
      treasury: {
        baseCurrency: state?.financeCurrency || 'HNL',
        accounts: state?.financeAccounts || [],
        transactions: state?.financeTransactions || [],
        plannedPayments: state?.financePlanned || []
      },
      operations: {
        todos: state?.todos || [],
        reminders: state?.reminders || [],
        runbooks: state?.techSnippets || [],
        slaEndpoints
      },
      auditTrail: auditLog
    };

    recordAuditEvent('EXPORT_EXECUTIVE_SNAPSHOT', 'Descarga de snapshot corporativo JSON');
    const filename = `zen-enterprise-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
    if (typeof window.downloadJsonBackup === 'function') {
      window.downloadJsonBackup(filename, snapshot);
    } else {
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    }
    if (typeof window.showToast === 'function') {
      window.showToast('Snapshot Ejecutivo auditado descargado.');
    }
  }

  /* ------------------------------------------------------------------------
     4. INICIALIZACIÓN DE EVENTOS CORPORATIVOS
     ------------------------------------------------------------------------ */
  function initEnterpriseLayer() {
    updateEnterpriseWorldClocks();
    setInterval(updateEnterpriseWorldClocks, 15000);

    renderSlaEndpoints();
    pingAllSlaEndpoints(true);

    document.getElementById('sla-endpoint-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = (document.getElementById('sla-name-input')?.value || '').trim();
      const url = (document.getElementById('sla-url-input')?.value || '').trim();
      const env = document.getElementById('sla-env-select')?.value || 'PROD';
      if (!name || !url) return;

      const newEp = { id: `ep-${Date.now()}`, name, url, env, status: 'PENDING', latencyMs: null, lastCheck: null };
      slaEndpoints.unshift(newEp);
      saveSlaEndpoints(slaEndpoints);
      e.target.reset();
      renderSlaEndpoints();
      await probeEndpoint(newEp);
      saveSlaEndpoints(slaEndpoints);
      renderSlaEndpoints();
      recordAuditEvent('SLA_ENDPOINT_ADDED', `${name} (${url})`);
      if (typeof window.showToast === 'function') {
        window.showToast(`Servicio "${name}" agregado al monitor SLA.`);
      }
    });

    document.getElementById('sla-ping-all-btn')?.addEventListener('click', () => {
      pingAllSlaEndpoints(false);
    });

    document.addEventListener('click', async (e) => {
      const pingBtn = e.target.closest('[data-ping-endpoint]');
      if (pingBtn) {
        const ep = slaEndpoints.find((item) => item.id === pingBtn.dataset.pingEndpoint);
        if (!ep) return;
        await probeEndpoint(ep);
        saveSlaEndpoints(slaEndpoints);
        renderSlaEndpoints();
        return;
      }

      const delBtn = e.target.closest('[data-del-endpoint]');
      if (delBtn) {
        slaEndpoints = slaEndpoints.filter((item) => item.id !== delBtn.dataset.delEndpoint);
        saveSlaEndpoints(slaEndpoints);
        renderSlaEndpoints();
        return;
      }

      if (e.target.closest('#export-executive-snapshot-btn')) {
        exportExecutiveSnapshot();
        return;
      }

      if (e.target.closest('#print-executive-report-btn')) {
        recordAuditEvent('PRINT_EXECUTIVE_REPORT', `Impresión de reporte en ${state?.activeModule || 'dashboard-module'}`);
        window.print();
        return;
      }

      if (e.target.closest('#open-cmd-palette-btn')) {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
      }
    });

    recordAuditEvent('ENTERPRISE_SESSION_READY', 'Capa corporativa inicializada');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initEnterpriseLayer);
  } else {
    initEnterpriseLayer();
  }
})();