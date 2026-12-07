/* ==========================================================================
   ZEN DECK — MONITOR SLA CLOUD DE ENDPOINTS Y ATAJOS EJECUTIVOS
   ========================================================================== */
(() => {
  'use strict';

  const SLA_STORAGE_KEY = 'zen_enterprise_sla_endpoints_v1';

  const DEFAULT_ENDPOINTS = [
    { id: 'ep-supabase', name: 'Supabase Cloud Core', url: 'https://supabase.com', env: 'PROD', status: 'PENDING', httpCode: null, latencyMs: null, lastCheck: null },
    { id: 'ep-github', name: 'GitHub Pages / CI Pipeline', url: 'https://github.com', env: 'PROD', status: 'PENDING', httpCode: null, latencyMs: null, lastCheck: null }
  ];

  function loadLocalSlaEndpoints() {
    try {
      const raw = JSON.parse(localStorage.getItem(SLA_STORAGE_KEY) || 'null');
      if (Array.isArray(raw) && raw.length) return raw;
    } catch (_) {}
    return [...DEFAULT_ENDPOINTS];
  }

  function saveLocalSlaEndpoints(list) {
    try {
      localStorage.setItem(SLA_STORAGE_KEY, JSON.stringify(list));
    } catch (_) {}
  }

  let slaEndpoints = loadLocalSlaEndpoints();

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
        const httpTag = ep.httpCode ? `HTTP ${ep.httpCode} · ` : '';
        const statusLabel =
          ep.status === 'OPERATIONAL'
            ? `${httpTag}${ep.latencyMs || 1}ms`
            : ep.status === 'DEGRADED'
              ? `${ep.httpCode ? `HTTP ${ep.httpCode}` : 'TIMEOUT / ERROR'}`
              : 'SIN VERIFICAR';

        const lastTime = ep.lastCheck
          ? ` · ${new Date(ep.lastCheck).toLocaleTimeString('es-HN', { hour: '2-digit', minute: '2-digit' })}`
          : '';

        return `
          <li class="glass-list-item" style="display:flex; justify-content:space-between; align-items:center; gap:0.6rem; flex-wrap:wrap;">
            <div style="min-width:180px;">
              <div style="display:flex; align-items:center; gap:0.45rem;">
                <strong>${escapeHTML(ep.name)}</strong>
                <span class="glass-pill" style="font-size:0.68rem;">${escapeHTML(ep.env || 'PROD')}</span>
                ${isUUID(String(ep.id)) ? '<span class="glass-pill" style="font-size:0.64rem;">Cloud Push</span>' : ''}
              </div>
              <div class="muted-text" style="font-size:0.75rem; font-family:var(--font-mono);">${escapeHTML(ep.url)}${escapeHTML(lastTime)}</div>
            </div>
            <div style="display:flex; align-items:center; gap:0.4rem;">
              <span class="${badgeClass}">${statusLabel}</span>
              <button type="button" class="icon-btn" data-ping-endpoint="${escapeHTML(String(ep.id))}" title="Verificar latencia">↻</button>
              <button type="button" class="icon-btn" data-del-endpoint="${escapeHTML(String(ep.id))}" title="Quitar servicio">✕</button>
            </div>
          </li>
        `;
      })
      .join('');
  }

  async function syncSlaEndpointsFromCloud() {
    if (typeof state === 'undefined' || !state.user || typeof sb === 'undefined') return;
    try {
      const { data, error } = await sb
        .from('sla_endpoints')
        .select('*')
        .eq('user_id', state.user.id)
        .order('created_at', { ascending: false });

      if (error) return;
      if (Array.isArray(data) && data.length > 0) {
        slaEndpoints = data.map((row) => ({
          id: row.id,
          name: row.name,
          url: row.url,
          env: row.env || 'PROD',
          status: row.status || 'PENDING',
          httpCode: row.http_code ?? null,
          latencyMs: row.latency_ms ?? null,
          lastCheck: row.last_check || null
        }));
        saveLocalSlaEndpoints(slaEndpoints);
        renderSlaEndpoints();
      } else if (Array.isArray(data) && data.length === 0 && slaEndpoints.length > 0) {
        const rowsToSeed = slaEndpoints.map((ep) => ({
          user_id: state.user.id,
          name: ep.name,
          url: ep.url,
          env: ep.env || 'PROD',
          status: ep.status || 'PENDING'
        }));
        const { data: inserted } = await sb.from('sla_endpoints').insert(rowsToSeed).select();
        if (Array.isArray(inserted) && inserted.length) {
          slaEndpoints = inserted.map((row) => ({
            id: row.id,
            name: row.name,
            url: row.url,
            env: row.env || 'PROD',
            status: row.status || 'PENDING',
            httpCode: row.http_code ?? null,
            latencyMs: row.latency_ms ?? null,
            lastCheck: row.last_check || null
          }));
          saveLocalSlaEndpoints(slaEndpoints);
          renderSlaEndpoints();
        }
      }
    } catch (_) {}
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

    if (typeof state !== 'undefined' && state.user && typeof sb !== 'undefined' && isUUID(String(ep.id))) {
      try {
        await sb
          .from('sla_endpoints')
          .update({
            status: ep.status,
            latency_ms: ep.latencyMs,
            last_check: ep.lastCheck
          })
          .eq('id', ep.id);
      } catch (_) {}
    }
  }

  async function pingAllSlaEndpoints(silent = false) {
    if (!slaEndpoints.length) return;
    await Promise.all(slaEndpoints.map((ep) => probeEndpoint(ep)));
    saveLocalSlaEndpoints(slaEndpoints);
    renderSlaEndpoints();
    if (!silent && typeof window.showToast === 'function') {
      window.showToast('Verificación SLA de servicios completada.');
    }
  }

  function initEnterpriseOps() {
    renderSlaEndpoints();
    syncSlaEndpointsFromCloud().then(() => pingAllSlaEndpoints(true));
    setTimeout(syncSlaEndpointsFromCloud, 3500);

    document.getElementById('sla-endpoint-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = (document.getElementById('sla-name-input')?.value || '').trim();
      const url = (document.getElementById('sla-url-input')?.value || '').trim();
      const env = document.getElementById('sla-env-select')?.value || 'PROD';
      if (!name || !url) return;

      const newEp = { id: `ep-${Date.now()}`, name, url, env, status: 'PENDING', httpCode: null, latencyMs: null, lastCheck: null };
      if (typeof state !== 'undefined' && state.user && typeof sb !== 'undefined') {
        try {
          const { data } = await sb
            .from('sla_endpoints')
            .insert({ user_id: state.user.id, name, url, env, status: 'PENDING' })
            .select()
            .single();
          if (data?.id) newEp.id = data.id;
        } catch (_) {}
      }

      slaEndpoints.unshift(newEp);
      saveLocalSlaEndpoints(slaEndpoints);
      e.target.reset();
      renderSlaEndpoints();
      await probeEndpoint(newEp);
      saveLocalSlaEndpoints(slaEndpoints);
      renderSlaEndpoints();
      if (typeof window.showToast === 'function') {
        window.showToast(`Servicio "${name}" sincronizado con alerta Push.`);
      }
    });

    document.getElementById('sla-ping-all-btn')?.addEventListener('click', () => {
      pingAllSlaEndpoints(false);
    });

    document.addEventListener('click', async (e) => {
      const pingBtn = e.target.closest('[data-ping-endpoint]');
      if (pingBtn) {
        const ep = slaEndpoints.find((item) => String(item.id) === String(pingBtn.dataset.pingEndpoint));
        if (!ep) return;
        await probeEndpoint(ep);
        saveLocalSlaEndpoints(slaEndpoints);
        renderSlaEndpoints();
        return;
      }

      const delBtn = e.target.closest('[data-del-endpoint]');
      if (delBtn) {
        const id = delBtn.dataset.delEndpoint;
        if (typeof state !== 'undefined' && state.user && typeof sb !== 'undefined' && isUUID(String(id))) {
          try {
            await sb.from('sla_endpoints').delete().eq('id', id);
          } catch (_) {}
        }
        slaEndpoints = slaEndpoints.filter((item) => String(item.id) !== String(id));
        saveLocalSlaEndpoints(slaEndpoints);
        renderSlaEndpoints();
        return;
      }

      if (e.target.closest('#open-cmd-palette-btn')) {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
      }
    });
  }

  window.syncSlaEndpointsFromCloud = syncSlaEndpointsFromCloud;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initEnterpriseOps);
  } else {
    initEnterpriseOps();
  }
})();