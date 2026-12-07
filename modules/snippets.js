state.techSnippets = Array.isArray(state.techSnippets) ? state.techSnippets : [];
state.snippetTagFilter = state.snippetTagFilter || 'ALL';
state.snippetSearch = state.snippetSearch || '';
state.editingSnippetId = null;

// --- 15C. BITÁCORA TÉCNICA & SNIPPETS PARAMETRIZADOS ({{variable=default}}) ---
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
  const map = new Map();
  const re = /\{\{\s*([a-zA-Z0-9_.-]+)(?:=([^}]*))?\s*\}\}/g;
  let m;
  while ((m = re.exec(String(code || ''))) !== null) {
    const name = m[1];
    const defaultVal = m[2] !== undefined ? m[2].trim() : '';
    if (!map.has(name) || (!map.get(name).defaultVal && defaultVal)) {
      map.set(name, { name, defaultVal });
    }
  }
  return Array.from(map.values());
}

function resolveSnippetCode(sn, cardEl) {
  let output = String(sn.code || '');
  const vars = extractTemplateVars(output);
  vars.forEach((v) => {
    const inp = cardEl ? cardEl.querySelector(`[data-snip-var="${CSS.escape(v.name)}"]`) : null;
    const rawVal = inp ? inp.value.trim() : v.defaultVal;
    const finalVal = rawVal !== '' ? rawVal : v.defaultVal;
    if (finalVal !== '') {
      const escapedName = v.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`\\{\\{\\s*${escapedName}(?:=[^}]*)?\\s*\\}\\}`, 'g');
      output = output.replace(re, finalVal);
    }
  });
  return output;
}

function resetSnippetEditorForm() {
  state.editingSnippetId = null;
  const form = $('#snippet-add-form');
  if (form) form.reset();
  const submitBtn = $('#snippet-submit-btn');
  if (submitBtn) submitBtn.textContent = 'Guardar Plantilla';
  $('#snippet-cancel-edit-btn')?.classList.add('hidden');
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
    const initialResolved = resolveSnippetCode(sn, null);

    card.innerHTML = `
      <div class="bar-label-row">
        <div style="display:flex; align-items:center; gap:0.4rem; flex-wrap:wrap;">
          <strong style="font-size:0.88rem;">${escapeHTML(sn.title)}</strong>
          <span class="glass-pill" style="font-size:0.7rem;">${escapeHTML(sn.tag)}</span>
          ${vars.length ? `<span class="glass-pill" style="font-size:0.68rem;">${vars.length} var</span>` : ''}
        </div>
        <div style="display:flex; align-items:center; gap:0.3rem; flex-wrap:wrap;">
          <button type="button" class="glass-btn primary" style="padding:0.2rem 0.55rem; font-size:0.74rem;" data-copy-snippet="${escapeHTML(String(sn.id))}">Copiar</button>
          <button type="button" class="glass-btn" style="padding:0.2rem 0.5rem; font-size:0.72rem;" data-pin-snippet="${escapeHTML(String(sn.id))}" title="Fijar tarjeta en el Panel Principal">Fijar</button>
          <button type="button" class="icon-btn" data-edit-snippet="${escapeHTML(String(sn.id))}" title="Editar plantilla">✎</button>
          <button type="button" class="icon-btn" data-del-snippet="${escapeHTML(String(sn.id))}" title="Eliminar">✕</button>
        </div>
      </div>
      ${vars.length ? `
        <div class="inline-form" style="flex-wrap:wrap; margin:0.35rem 0;">
          ${vars.map((v) => `<input type="text" data-snip-var="${escapeHTML(v.name)}" value="${escapeHTML(v.defaultVal)}" placeholder="{{${escapeHTML(v.name)}}}" style="flex:1; min-width:110px; padding:0.25rem 0.5rem; font-size:0.76rem;" />`).join('')}
        </div>
      ` : ''}
      <pre class="snippet-code-block"><code>${escapeHTML(initialResolved)}</code></pre>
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

  if (state.editingSnippetId) {
    const idx = state.techSnippets.findIndex((s) => String(s.id) === String(state.editingSnippetId));
    if (idx !== -1) {
      const target = state.techSnippets[idx];
      target.title = title;
      target.tag = tag;
      target.code = code;
      target.notes = notes;

      if (state.user && isUUID(String(target.id))) {
        try {
          await sb
            .from('tech_snippets')
            .update({ title, tag, code, notes })
            .eq('id', target.id);
        } catch (_) {}
      }
      saveLocalSnippets();
      resetSnippetEditorForm();
      renderSnippetsModule();
      showToast('Plantilla actualizada.');
      return;
    }
  }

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
  resetSnippetEditorForm();
  renderSnippetsModule();
  showToast('Snippet guardado en tu bitácora.');
});

$('#snippet-cancel-edit-btn')?.addEventListener('click', () => {
  resetSnippetEditorForm();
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
    return;
  }

  const editSnipBtn = e.target.closest('[data-edit-snippet]');
  if (editSnipBtn) {
    const id = editSnipBtn.dataset.editSnippet;
    const sn = state.techSnippets.find((s) => String(s.id) === String(id));
    if (!sn) return;
    state.editingSnippetId = sn.id;
    if ($('#snippet-title-input')) $('#snippet-title-input').value = sn.title;
    if ($('#snippet-tag-select')) $('#snippet-tag-select').value = sn.tag || 'PowerShell';
    if ($('#snippet-code-input')) $('#snippet-code-input').value = sn.code;
    if ($('#snippet-notes-input')) $('#snippet-notes-input').value = sn.notes || '';
    const submitBtn = $('#snippet-submit-btn');
    if (submitBtn) submitBtn.textContent = 'Actualizar Plantilla';
    $('#snippet-cancel-edit-btn')?.classList.remove('hidden');
    $('#snippet-title-input')?.focus();
    return;
  }

  const pinSnipBtn = e.target.closest('[data-pin-snippet]');
  if (pinSnipBtn) {
    const id = pinSnipBtn.dataset.pinSnippet;
    const sn = state.techSnippets.find((s) => String(s.id) === String(id));
    if (!sn) return;
    const card = pinSnipBtn.closest('.snippet-card');
    const resolved = resolveSnippetCode(sn, card);

    const cw = {
      id: uid('cw'),
      title: sn.title,
      type: 'copycard',
      tag: sn.tag || 'Bitácora',
      module: 'dashboard-module',
      content: resolved,
      size: '1x1'
    };

    if (state.user) {
      try {
        const serialized = typeof serializeCustomWidgetContent === 'function'
          ? serializeCustomWidgetContent(cw)
          : resolved;
        const { data } = await sb
          .from('custom_widgets')
          .insert({
            user_id: state.user.id,
            title: cw.title,
            type: 'copycard',
            tag: cw.tag,
            content: serialized,
            size: '1x1'
          })
          .select()
          .single();
        if (data?.id) cw.id = data.id;
      } catch (_) {}
    }

    state.customWidgets = Array.isArray(state.customWidgets) ? state.customWidgets : [];
    state.customWidgets.push(cw);
    if (typeof saveLocalCustomWidgets === 'function') saveLocalCustomWidgets();
    if (typeof renderCustomWidgets === 'function') renderCustomWidgets();
    if (typeof applySavedLayout === 'function') applySavedLayout();
    showToast(`"${sn.title}" fijado en el Panel Principal.`);
    return;
  }

  if (e.target.closest('#export-snippets-btn')) {
    downloadJsonBackup(`zen-deck-snippets-${todayISO()}.json`, {
      exportedAt: new Date().toISOString(),
      total: state.techSnippets.length,
      snippets: state.techSnippets
    });
    showToast('Respaldo de snippets JSON descargado.');
    return;
  }

  if (e.target.closest('#import-snippets-btn')) {
    $('#import-snippets-file')?.click();
    return;
  }

  const delSnpBtn = e.target.closest('[data-del-snippet]');
  if (delSnpBtn) {
    const id = delSnpBtn.dataset.delSnippet;
    if (state.user && isUUID(id)) {
      await sb.from('tech_snippets').delete().eq('id', id);
    }
    state.techSnippets = (state.techSnippets || []).filter((s) => String(s.id) !== String(id));
    if (String(state.editingSnippetId) === String(id)) resetSnippetEditorForm();
    saveLocalSnippets();
    renderSnippetsModule();
  }
});

$('#import-snippets-file')?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const items = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.snippets) ? parsed.snippets : [];
    if (!items.length) {
      showToast('El archivo JSON no contiene snippets válidos.');
      return;
    }

    const existingKeys = new Set(state.techSnippets.map((s) => `${s.title.trim()}::${s.code.trim()}`));
    let importedCount = 0;

    for (const raw of items) {
      const title = String(raw.title || '').trim();
      const code = String(raw.code || '').trim();
      const tag = String(raw.tag || 'PowerShell').trim() || 'PowerShell';
      const notes = String(raw.notes || '').trim();
      if (!title || !code) continue;

      const key = `${title}::${code}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);

      const sn = { id: uid('snp'), title, tag, code, notes };
      if (state.user) {
        try {
          const { data } = await sb
            .from('tech_snippets')
            .insert({ user_id: state.user.id, title, tag, code, notes })
            .select()
            .single();
          if (data?.id) sn.id = data.id;
        } catch (_) {}
      }
      state.techSnippets.unshift(sn);
      importedCount += 1;
    }

    saveLocalSnippets();
    renderSnippetsModule();
    showToast(importedCount ? `${importedCount} plantilla(s) importada(s).` : 'Todas las plantillas ya existían.');
  } catch (_) {
    showToast('Error leyendo el archivo JSON.');
  } finally {
    e.target.value = '';
  }
});

window.saveLocalSnippets = saveLocalSnippets;
window.loadTechSnippets = loadTechSnippets;
window.extractTemplateVars = extractTemplateVars;
window.resolveSnippetCode = resolveSnippetCode;
window.renderSnippetsModule = renderSnippetsModule;