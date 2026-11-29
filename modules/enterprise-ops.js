/* ==========================================================================
   ZEN DECK — MONITOR SLA DE ENDPOINTS Y ATAJOS EJECUTIVOS
   ========================================================================== */
(() => {
  'use strict';

  const SLA_STORAGE_KEY = 'zen_enterprise_sla_endpoints_v1';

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
    if (!silent && typeof window.showToast === 'function') {
      window.showToast('Verificación SLA de servicios completada.');
    }
  }

  function initEnterpriseOps() {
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

      if (e.target.closest('#open-cmd-palette-btn')) {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initEnterpriseOps);
  } else {
    initEnterpriseOps();
  }
})();