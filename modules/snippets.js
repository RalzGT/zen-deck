state.techSnippets = Array.isArray(state.techSnippets) ? state.techSnippets : [];
state.snippetTagFilter = state.snippetTagFilter || 'ALL';
state.snippetSearch = state.snippetSearch || '';
// --- 15C. BITÁCORA TÉCNICA & SNIPPETS PARAMETRIZADOS ({{variable}}) ---
function saveLocalSnippets() {
  try {
    localStorage.setItem(SNIPPETS_LOCAL_KEY, JSON.stringify(state.techSnippets));
  } catch (_) {}
}

async function loadTechSnippets() {
  try {
    const local = JSON.parse(localStorage.getItem(SNIPPETS_LOCAL_KEY) || '[]');
    if (Array.isArray(local)) state.techSnippets = local;
  } catch (_) {}

  if (state.user) {
    try {
      const { data, error } = await sb
        .from('tech_snippets')
        .select('*')
        .eq('user_id', state.user.id)
        .order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) {
        state.techSnippets = data.map((r) => ({
          id: r.id,
          title: r.title,
          tag: r.tag || 'PowerShell',
          code: r.code || '',
          notes: r.notes || ''
        }));
        saveLocalSnippets();
      }
    } catch (_) {}
  }
  renderSnippetsModule();
}

function extractTemplateVars(code) {
  const found = new Set();
  const re = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;
  let m;
  while ((m = re.exec(String(code || ''))) !== null) {
    found.add(m[1]);
  }
  return Array.from(found);
}

function resolveSnippetCode(sn, cardEl) {
  let output = String(sn.code || '');
  if (!cardEl) return output;
  cardEl.querySelectorAll('[data-snip-var]').forEach((inp) => {
    const vName = inp.dataset.snipVar;
    const val = inp.value.trim();
    if (val) {
      const re = new RegExp(`\\{\\{\\s*${vName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\}\\}`, 'g');
      output = output.replace(re, val);
    }
  });
  return output;
}

function renderSnippetsModule() {
  const container = $('#snippets-list');
  const countPill = $('#snippets-count-pill');
  if (!container) return;

  if (countPill) {
    countPill.textContent = `${state.techSnippets.length} item${state.techSnippets.length === 1 ? '' : 's'}`;
  }

  $$('#snippet-tag-filters .nav-pill').forEach((b) => {
    b.classList.toggle('active', b.dataset.stag === state.snippetTagFilter);
  });

  const q = (state.snippetSearch || '').trim().toLowerCase();
  const filtered = state.techSnippets.filter((sn) => {
    const tagOk = state.snippetTagFilter === 'ALL' || sn.tag === state.snippetTagFilter;
    const textOk =
      !q ||
      sn.title.toLowerCase().includes(q) ||
      sn.code.toLowerCase().includes(q) ||
      (sn.notes || '').toLowerCase().includes(q) ||
      sn.tag.toLowerCase().includes(q);
    return tagOk && textOk;
  });

  container.innerHTML = '';
  if (!filtered.length) {
    container.innerHTML = '<p class="muted-text">No hay snippets registrados para este filtro.</p>';
    return;
  }

  filtered.forEach((sn) => {
    const vars = extractTemplateVars(sn.code);
    const card = document.createElement('div');
    card.className = 'snippet-card';
    card.dataset.snippetId = String(sn.id);
    card.innerHTML = `
      <div class="bar-label-row">
        <div style="display:flex; align-items:center; gap:0.4rem; flex-wrap:wrap;">
          <strong style="font-size:0.88rem;">${escapeHTML(sn.title)}</strong>
          <span class="glass-pill" style="font-size:0.7rem;">${escapeHTML(sn.tag)}</span>
          ${vars.length ? `<span class="glass-pill" style="font-size:0.68rem;">${vars.length} var</span>` : ''}
        </div>
        <div style="display:flex; align-items:center; gap:0.3rem;">
          <button type="button" class="glass-btn primary" style="padding:0.2rem 0.55rem; font-size:0.74rem;" data-copy-snippet="${escapeHTML(String(sn.id))}">Copiar</button>
          <button type="button" class="icon-btn" data-del-snippet="${escapeHTML(String(sn.id))}" title="Eliminar">✕</button>
        </div>
      </div>
      ${vars.length ? `
        <div class="inline-form" style="flex-wrap:wrap; margin:0.35rem 0;">
          ${vars.map((v) => `<input type="text" data-snip-var="${escapeHTML(v)}" placeholder="{{${escapeHTML(v)}}}" style="flex:1; min-width:110px; padding:0.25rem 0.5rem; font-size:0.76rem;" />`).join('')}
        </div>
      ` : ''}
      <pre class="snippet-code-block"><code>${escapeHTML(sn.code)}</code></pre>
      ${sn.notes ? `<div class="muted-text" style="font-size:0.76rem;">${escapeHTML(sn.notes)}</div>` : ''}
    `;

    if (vars.length) {
      card.addEventListener('input', () => {
        const codeEl = card.querySelector('code');
        if (codeEl) codeEl.textContent = resolveSnippetCode(sn, card);
      });
    }
    container.appendChild(card);
  });
}

$('#snippet-add-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = ($('#snippet-title-input')?.value || '').trim();
  const tag = $('#snippet-tag-select')?.value || 'PowerShell';
  const code = ($('#snippet-code-input')?.value || '').trim();
  const notes = ($('#snippet-notes-input')?.value || '').trim();
  if (!title || !code) return;

  const snip = { id: uid('snp'), title, tag, code, notes };
  if (state.user) {
    try {
      const { data } = await sb
        .from('tech_snippets')
        .insert({ user_id: state.user.id, title, tag, code, notes })
        .select()
        .single();
      if (data?.id) snip.id = data.id;
    } catch (_) {}
  }

  state.techSnippets.unshift(snip);
  saveLocalSnippets();
  $('#snippet-add-form').reset();
  renderSnippetsModule();
  showToast('Snippet guardado en tu bitácora.');
});

$('#snippet-tag-filters')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-stag]');
  if (!btn) return;
  state.snippetTagFilter = btn.dataset.stag;
  renderSnippetsModule();
});

$('#snippet-search-input')?.addEventListener('input', (e) => {
  state.snippetSearch = e.target.value || '';
  renderSnippetsModule();
});

document.addEventListener('click', async (e) => {
  const copySnipBtn = e.target.closest('[data-copy-snippet]');
  if (copySnipBtn) {
    const id = copySnipBtn.dataset.copySnippet;
    const sn = state.techSnippets.find((s) => String(s.id) === String(id));
    if (!sn) return;
    const card = copySnipBtn.closest('.snippet-card');
    const resolved = resolveSnippetCode(sn, card);
    try {
      await navigator.clipboard.writeText(resolved);
      showToast('Comando copiado al portapapeles.');
    } catch (_) {
      showToast('No se pudo copiar automáticamente.');
    }
  }
});

window.renderSnippetsModule = renderSnippetsModule;
window.loadTechSnippets = loadTechSnippets;
// Exportación global automática
window.saveLocalSnippets = saveLocalSnippets;
window.loadTechSnippets = loadTechSnippets;
window.extractTemplateVars = extractTemplateVars;
window.resolveSnippetCode = resolveSnippetCode;
window.renderSnippetsModule = renderSnippetsModule;

document.addEventListener('click', (e) => {
  if (e.target.closest('#export-snippets-btn')) {
    downloadJsonBackup(`zen-deck-snippets-${todayISO()}.json`, {
      exportedAt: new Date().toISOString(),
      total: state.techSnippets.length,
      snippets: state.techSnippets
    });
    showToast('Respaldo de snippets JSON descargado.');
  }
});
document.addEventListener('click', async (e) => {
  const delSnpBtn = e.target.closest('[data-del-snippet]');
  if (delSnpBtn) {
    const id = delSnpBtn.dataset.delSnippet;
    if (state.user && isUUID(id)) {
      await sb.from('tech_snippets').delete().eq('id', id);
    }
    state.techSnippets = (state.techSnippets || []).filter((s) => String(s.id) !== String(id));
    saveLocalSnippets();
    renderSnippetsModule();
  }
});