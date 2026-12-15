(function (global) {
  'use strict';
  const commands = [];
  let isOpen = false;
  let activeIndex = 0;
  let filtered = [];
  let els = {};

  function norm(str) {
    return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  async function openModuleView(key) {
    if (global.ZenLazy) {
      try { await global.ZenLazy.load(key); } catch (e) { console.warn(e); }
    }
    const selector = [
      `[data-view="${key}"]`, `[data-tab="${key}"]`, `[data-section="${key}"]`,
      `[data-zen-module="${key}"]`, `a[href="#${key}"]`, `#tab-${key}`, `#nav-${key}`
    ].join(',');
    const btn = document.querySelector(selector);
    if (btn) btn.click();
    global.dispatchEvent(new CustomEvent('zen:navigate', { detail: { view: key } }));
  }

  function register(cmd) {
    if (!cmd || !cmd.id || !cmd.title) return;
    const idx = commands.findIndex((c) => c.id === cmd.id);
    if (idx >= 0) commands[idx] = cmd;
    else commands.push(cmd);
  }

  function seedDefaults() {
    [
      { id: 'nav-finance', title: 'Ir a Finanzas', hint: 'Módulo Finance', keywords: 'dinero gastos ingresos balance', run: () => openModuleView('finance') },
      { id: 'nav-parleys', title: 'Ir a Parleys', hint: 'Módulo Parleys', keywords: 'apuestas picks deportes historial', run: () => openModuleView('parleys') },
      { id: 'nav-life', title: 'Ir a Vida y Agenda', hint: 'Módulo Life', keywords: 'calendario ics habitos tareas', run: () => openModuleView('life') },
      { id: 'nav-gaming', title: 'Ir a Gaming', hint: 'Módulo Gaming', keywords: 'juegos backlog partidas', run: () => openModuleView('gaming') },
      { id: 'nav-snippets', title: 'Ir a Snippets', hint: 'Módulo Snippets', keywords: 'codigo notas fragmentos', run: () => openModuleView('snippets') },
      { id: 'nav-ops', title: 'Ir a Enterprise Ops', hint: 'Operaciones', keywords: 'operaciones metricas sync', run: () => openModuleView('enterprise-ops') },
      { id: 'nav-ux', title: 'Abrir Asistente UX', hint: 'Asistente', keywords: 'ayuda ia asistente ux', run: () => openModuleView('ux-assistant') },
      { id: 'act-theme', title: 'Alternar Tema Claro / Oscuro', hint: 'Apariencia', keywords: 'dark light modo tema', run: () => document.body.classList.toggle('light-theme') }
    ].forEach(register);
  }

  function renderList(query = '') {
    const q = norm(query.trim());
    filtered = q
      ? commands.filter((c) => norm(`${c.title} ${c.hint || ''} ${c.keywords || ''}`).includes(q))
      : commands.slice();
    activeIndex = 0;
    els.list.innerHTML = '';
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'zen-cmd-empty';
      empty.textContent = 'Sin comandos coincidentes';
      els.list.appendChild(empty);
      return;
    }
    filtered.forEach((cmd, idx) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'zen-cmd-item' + (idx === activeIndex ? ' is-active' : '');
      const titleSpan = document.createElement('span');
      titleSpan.className = 'zen-cmd-title';
      titleSpan.textContent = cmd.title;
      const hintSpan = document.createElement('span');
      hintSpan.className = 'zen-cmd-hint';
      hintSpan.textContent = cmd.hint || '';
      item.append(titleSpan, hintSpan);
      item.addEventListener('click', () => execute(idx));
      els.list.appendChild(item);
    });
  }

  function updateHighlight() {
    const nodes = els.list.querySelectorAll('.zen-cmd-item');
    nodes.forEach((n, i) => n.classList.toggle('is-active', i === activeIndex));
    nodes[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }

  function execute(index) {
    const cmd = filtered[index];
    close();
    if (cmd && typeof cmd.run === 'function') cmd.run();
  }

  function open() {
    if (!els.backdrop) mount();
    isOpen = true;
    els.backdrop.hidden = false;
    els.input.value = '';
    renderList('');
    requestAnimationFrame(() => els.input.focus());
  }

  function close() {
    if (!els.backdrop) return;
    isOpen = false;
    els.backdrop.hidden = true;
  }

  function mount() {
    const backdrop = document.createElement('div');
    backdrop.className = 'zen-cmd-backdrop';
    backdrop.hidden = true;
    backdrop.innerHTML = `
      <div class="zen-cmd-dialog" role="dialog" aria-modal="true" aria-label="Paleta de comandos">
        <div class="zen-cmd-header">
          <input type="search" class="zen-cmd-input" placeholder="Escribe un comando o sección... (Esc para cerrar)" autocomplete="off" />
        </div>
        <div class="zen-cmd-list"></div>
      </div>`;
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
    document.body.appendChild(backdrop);
    els = {
      backdrop,
      input: backdrop.querySelector('.zen-cmd-input'),
      list: backdrop.querySelector('.zen-cmd-list')
    };
    els.input.addEventListener('input', (e) => renderList(e.target.value));
    els.input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' && filtered.length) { e.preventDefault(); activeIndex = (activeIndex + 1) % filtered.length; updateHighlight(); }
      else if (e.key === 'ArrowUp' && filtered.length) { e.preventDefault(); activeIndex = (activeIndex - 1 + filtered.length) % filtered.length; updateHighlight(); }
      else if (e.key === 'Enter' && filtered.length) { e.preventDefault(); execute(activeIndex); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
    });

    const fab = document.createElement('button');
    fab.type = 'button';
    fab.className = 'zen-fab-cmd';
    fab.setAttribute('aria-label', 'Abrir paleta de comandos');
    fab.textContent = '⌘K';
    fab.addEventListener('click', () => (isOpen ? close() : open()));
    document.body.appendChild(fab);
  }

  function init() {
    seedDefaults();
    mount();
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        isOpen ? close() : open();
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();

  global.ZenCommandPalette = { open, close, register };
})(window);