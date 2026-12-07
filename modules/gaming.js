state.gamingItems = Array.isArray(state.gamingItems) ? state.gamingItems : [];
state.gamingFilter = state.gamingFilter || 'ALL';
// --- 15B. GAMING & CO-OP HUB ---
function saveLocalGamingItems() {
  try {
    localStorage.setItem(GAMING_LOCAL_KEY, JSON.stringify(state.gamingItems));
  } catch (_) {}
}

async function loadGamingItems() {
  try {
    const local = JSON.parse(localStorage.getItem(GAMING_LOCAL_KEY) || '[]');
    if (Array.isArray(local)) state.gamingItems = local;
  } catch (_) {}

  if (state.user) {
    try {
      const { data, error } = await sb
        .from('gaming_items')
        .select('*')
        .eq('user_id', state.user.id)
        .order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) {
        state.gamingItems = data.map((r) => ({
          id: r.id,
          title: r.title,
          mode: r.mode || 'Co-Op',
          status: r.status || 'playing',
          hoursPlayed: Number(r.hours_played) || 0,
          notes: r.notes || ''
        }));
        saveLocalGamingItems();
      }
    } catch (_) {}
  }
  renderGamingModule();
}

function renderGamingModule() {
  const list = $('#gaming-list');
  const countPill = $('#gaming-count-pill');
  const totalHoursPill = $('#gaming-total-hours-pill');
  const configsGrid = $('#gaming-configs-grid');
  const timerSelect = $('#gaming-timer-game-select');
  if (!list) return;

  if (countPill) {
    countPill.textContent = `${state.gamingItems.length} juego${state.gamingItems.length === 1 ? '' : 's'}`;
  }
  if (totalHoursPill) {
    const totalHours = state.gamingItems.reduce((acc, g) => acc + (Number(g.hoursPlayed) || 0), 0);
    totalHoursPill.textContent = `${totalHours.toFixed(1)}h total`;
  }

  $$('#gaming-status-filters .seg-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.gfilter === state.gamingFilter);
  });

  const filtered = state.gamingItems.filter(
    (g) => state.gamingFilter === 'ALL' || g.status === state.gamingFilter
  );

  list.innerHTML = '';
  if (!filtered.length) {
    list.innerHTML = '<li class="muted-text">No hay juegos en esta categoría. Agrega uno arriba.</li>';
  } else {
    const statusLabels = { playing: 'Jugando', queue: 'En cola', completed: 'Completado' };
    filtered.forEach((g) => {
      const li = document.createElement('li');
      li.innerHTML = `
        <div style="min-width:0; flex:1;">
          <div style="display:flex; align-items:center; gap:0.4rem; flex-wrap:wrap;">
            <strong style="font-size:0.86rem;">${escapeHTML(g.title)}</strong>
            <span class="glass-pill" style="font-size:0.68rem;">${escapeHTML(g.mode)}</span>
            <span class="gaming-status-pill ${escapeHTML(g.status)}">${statusLabels[g.status] || g.status}</span>
            <span class="muted-text" style="font-size:0.72rem;">${Number(g.hoursPlayed || 0).toFixed(1)}h</span>
          </div>
          ${g.notes ? `<div class="muted-text" style="font-size:0.74rem; margin-top:0.15rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHTML(g.notes)}</div>` : ''}
        </div>
        <div style="display:flex; align-items:center; gap:0.25rem;">
          <button type="button" class="icon-btn" data-cycle-game-status="${escapeHTML(String(g.id))}" title="Cambiar estado">↻</button>
          <button type="button" class="icon-btn" data-del-game="${escapeHTML(String(g.id))}" title="Eliminar">✕</button>
        </div>
      `;
      list.appendChild(li);
    });
  }

  if (timerSelect) {
    const prevVal = timerSelect.value || state.gamingTimer.selectedGameId;
    timerSelect.innerHTML =
      '<option value="">-- Selecciona juego activo --</option>' +
      state.gamingItems
        .map((g) => `<option value="${escapeHTML(String(g.id))}">${escapeHTML(g.title)} (${Number(g.hoursPlayed || 0).toFixed(1)}h)</option>`)
        .join('');
    if (prevVal && state.gamingItems.some((g) => String(g.id) === String(prevVal))) {
      timerSelect.value = prevVal;
    }
  }

  if (configsGrid) {
    const withNotes = state.gamingItems.filter((g) => g.notes && g.notes.trim());
    configsGrid.innerHTML = '';
    if (!withNotes.length) {
      configsGrid.innerHTML = '<p class="muted-text" style="grid-column:1/-1; font-size:0.8rem;">Agrega notas o parámetros (JVM args, TDP, mods, IP) al registrar un juego para copiarlos aquí en 1 clic.</p>';
    } else {
      withNotes.forEach((g) => {
        const card = document.createElement('div');
        card.className = 'snippet-card';
        card.innerHTML = `
          <div class="bar-label-row">
            <strong style="font-size:0.82rem;">${escapeHTML(g.title)}</strong>
            <button type="button" class="icon-btn" data-copy-text="${escapeHTML(g.notes)}" title="Copiar parámetro">Copiar</button>
          </div>
          <code class="snippet-code-block" style="padding:0.4rem 0.55rem; font-size:0.74rem;">${escapeHTML(g.notes)}</code>
        `;
        configsGrid.appendChild(card);
      });
    }
  }
}

$('#gaming-add-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = ($('#gaming-title-input')?.value || '').trim();
  const mode = $('#gaming-mode-select')?.value || 'Co-Op';
  const status = $('#gaming-status-select')?.value || 'playing';
  const notes = ($('#gaming-notes-input')?.value || '').trim();
  if (!title) return;

  const item = { id: uid('gm'), title, mode, status, hoursPlayed: 0, notes };
  if (state.user) {
    try {
      const { data } = await sb
        .from('gaming_items')
        .insert({ user_id: state.user.id, title, mode, status, hours_played: 0, notes })
        .select()
        .single();
      if (data?.id) item.id = data.id;
    } catch (_) {}
  }

  state.gamingItems.unshift(item);
  saveLocalGamingItems();
  $('#gaming-add-form').reset();
  renderGamingModule();
  showToast(`Juego agregado: ${title}`);
});

$('#gaming-status-filters')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-gfilter]');
  if (!btn) return;
  state.gamingFilter = btn.dataset.gfilter;
  renderGamingModule();
});

// Ruleta Co-Op (Biblioteca + Opciones Manuales)
const ROULETTE_MANUAL_KEY = 'zen_roulette_manual_v1';
state.rouletteManualItems = (() => {
  try {
    const raw = JSON.parse(localStorage.getItem(ROULETTE_MANUAL_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch (_) {
    return [];
  }
})();

function saveLocalRouletteManual() {
  try {
    localStorage.setItem(ROULETTE_MANUAL_KEY, JSON.stringify(state.rouletteManualItems));
  } catch (_) {}
}

function renderRouletteManualList() {
  const bar = $('#roulette-manual-bar');
  const listEl = $('#roulette-manual-list');
  const countEl = $('#roulette-manual-count');
  if (!bar || !listEl) return;

  const items = state.rouletteManualItems || [];
  bar.classList.toggle('hidden', items.length === 0);

  if (countEl) {
    const activeCount = items.filter((it) => it.active !== false).length;
    countEl.textContent = `${activeCount}/${items.length} activas`;
  }

  listEl.innerHTML = '';
  items.forEach((it) => {
    const isActive = it.active !== false;
    const chip = document.createElement('span');
    chip.className = `roulette-chip${isActive ? '' : ' excluded'}`;
    chip.dataset.toggleRouletteId = String(it.id);
    chip.title = isActive ? 'Clic para excluir de esta ronda' : 'Clic para volver a incluir';
    chip.innerHTML = `
      <span>${escapeHTML(it.title)}</span>
      <button type="button" data-del-roulette-id="${escapeHTML(String(it.id))}" title="Eliminar opción">✕</button>
    `;
    listEl.appendChild(chip);
  });
}

$('#roulette-manual-form')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('#roulette-manual-input');
  const raw = (input?.value || '').trim();
  if (!raw) return;

  const parts = raw
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  let added = 0;
  parts.forEach((title) => {
    const exists = state.rouletteManualItems.some(
      (it) => it.title.toLowerCase() === title.toLowerCase()
    );
    if (!exists) {
      state.rouletteManualItems.push({ id: uid('rl'), title, active: true });
      added += 1;
    }
  });

  if (input) input.value = '';
  if (!added) {
    showToast('Esa opción ya está en la ruleta.');
    return;
  }

  const poolSelect = $('#roulette-pool-select');
  if (poolSelect && !['MANUAL', 'MIXED'].includes(poolSelect.value)) {
    poolSelect.value = 'MANUAL';
  }

  saveLocalRouletteManual();
  renderRouletteManualList();
  syncProfileToSupabase();
  showToast(added === 1 ? 'Opción agregada a la ruleta.' : `${added} opciones agregadas.`);
});

$('#roulette-manual-list')?.addEventListener('click', (e) => {
  const delBtn = e.target.closest('[data-del-roulette-id]');
  if (delBtn) {
    e.stopPropagation();
    const id = delBtn.dataset.delRouletteId;
    state.rouletteManualItems = state.rouletteManualItems.filter((it) => String(it.id) !== String(id));
    saveLocalRouletteManual();
    renderRouletteManualList();
    syncProfileToSupabase();
    return;
  }

  const chip = e.target.closest('[data-toggle-roulette-id]');
  if (chip) {
    const id = chip.dataset.toggleRouletteId;
    const item = state.rouletteManualItems.find((it) => String(it.id) === String(id));
    if (!item) return;
    item.active = item.active === false;
    saveLocalRouletteManual();
    renderRouletteManualList();
    syncProfileToSupabase();
  }
});

$('#roulette-clear-manual-btn')?.addEventListener('click', () => {
  state.rouletteManualItems = [];
  saveLocalRouletteManual();
  renderRouletteManualList();
  syncProfileToSupabase();
  showToast('Opciones manuales limpiadas.');
});

$('#spin-roulette-btn')?.addEventListener('click', () => {
  const poolType = $('#roulette-pool-select')?.value || 'ACTIVE';
  const activeManual = (state.rouletteManualItems || [])
    .filter((it) => it.active !== false)
    .map((it) => ({ title: it.title, mode: 'Manual' }));

  let pool = [];
  if (poolType === 'MANUAL') {
    pool = activeManual;
  } else if (poolType === 'MIXED') {
    const libActive = state.gamingItems.filter((g) => g.status === 'playing' || g.status === 'queue');
    pool = [...libActive, ...activeManual];
  } else {
    pool = state.gamingItems.filter((g) => {
      if (poolType === 'COOP') return g.mode === 'Co-Op' || g.mode === 'Party';
      if (poolType === 'ACTIVE') return g.status === 'playing' || g.status === 'queue';
      return true;
    });
  }

  if (!pool.length) {
    showToast(
      poolType === 'MANUAL'
        ? 'Agrega o activa al menos una opción manual para girar.'
        : 'No hay opciones disponibles en ese filtro para girar.'
    );
    return;
  }

  const stage = $('#roulette-stage');
  const resEl = $('#roulette-result');
  const btn = $('#spin-roulette-btn');
  if (!stage || !resEl || !btn) return;

  btn.disabled = true;
  stage.classList.add('spinning');
  let ticks = 0;
  const maxTicks = 18;

  const spinIv = setInterval(() => {
    const randomPick = pool[Math.floor(Math.random() * pool.length)];
    resEl.textContent = randomPick.title;
    ticks += 1;
    if (ticks >= maxTicks) {
      clearInterval(spinIv);
      const winner = pool[Math.floor(Math.random() * pool.length)];
      resEl.textContent = `🎯 ${winner.title} (${winner.mode})`;
      stage.classList.remove('spinning');
      btn.disabled = false;
      if (typeof playZenChime === 'function') playZenChime('done');
      state.rouletteHistory.unshift({ title: winner.title, at: new Date().toLocaleTimeString('es-HN', { hour: '2-digit', minute: '2-digit' }) });
      state.rouletteHistory = state.rouletteHistory.slice(0, 20);
      localStorage.setItem(ROULETTE_HISTORY_KEY, JSON.stringify(state.rouletteHistory));
      if (typeof scheduleUnifiedPrefsSync === 'function') scheduleUnifiedPrefsSync();
      const matchedGame = state.gamingItems.find((g) => g.title.toLowerCase() === winner.title.toLowerCase());
      if (matchedGame && $('#gaming-timer-game-select')) $('#gaming-timer-game-select').value = String(matchedGame.id);
      renderCoopPollAndHistory();
      showToast(`Elegido: ${winner.title}`);
    }
  }, 75);
});

renderRouletteManualList();

// Temporizador de sesión de juego
function formatSessionHMS(totalSecs) {
  const h = String(Math.floor(totalSecs / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSecs % 3600) / 60)).padStart(2, '0');
  const s = String(totalSecs % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

document.addEventListener('click', (e) => {
  const addMinsBtn = e.target.closest('[data-add-timer-mins]');
  if (!addMinsBtn) return;
  const mins = Number(addMinsBtn.dataset.addTimerMins) || 0;
  state.gamingTimer.elapsedSecs += mins * 60;
  const disp = $('#gaming-timer-display');
  if (disp) disp.textContent = formatSessionHMS(state.gamingTimer.elapsedSecs);
  showToast(`+${mins} min añadidos al cronómetro.`);
});

$('#gaming-timer-toggle-btn')?.addEventListener('click', () => {
  const btn = $('#gaming-timer-toggle-btn');
  if (state.gamingTimer.running) {
    clearInterval(state.gamingTimer.intervalId);
    state.gamingTimer.running = false;
    if (btn) btn.textContent = 'Reanudar';
  } else {
    state.gamingTimer.running = true;
    if (btn) btn.textContent = 'Pausar';
    state.gamingTimer.intervalId = setInterval(() => {
      state.gamingTimer.elapsedSecs += 1;
      const disp = $('#gaming-timer-display');
      if (disp) disp.textContent = formatSessionHMS(state.gamingTimer.elapsedSecs);
    }, 1000);
  }
});

$('#gaming-timer-reset-btn')?.addEventListener('click', () => {
  clearInterval(state.gamingTimer.intervalId);
  state.gamingTimer.running = false;
  state.gamingTimer.elapsedSecs = 0;
  const disp = $('#gaming-timer-display');
  const btn = $('#gaming-timer-toggle-btn');
  if (disp) disp.textContent = '00:00:00';
  if (btn) btn.textContent = 'Iniciar';
});

$('#gaming-timer-save-btn')?.addEventListener('click', async () => {
  const gameId = $('#gaming-timer-game-select')?.value;
  if (!gameId) {
    showToast('Selecciona un juego antes de guardar el tiempo.');
    return;
  }
  if (state.gamingTimer.elapsedSecs < 60) {
    showToast('Registra al menos 1 minuto de sesión.');
    return;
  }

  const game = state.gamingItems.find((g) => String(g.id) === String(gameId));
  if (!game) return;

  const addedHours = Number((state.gamingTimer.elapsedSecs / 3600).toFixed(2));
  game.hoursPlayed = Number(((Number(game.hoursPlayed) || 0) + addedHours).toFixed(2));
  saveLocalGamingItems();

  if (state.user && isUUID(game.id)) {
    try {
      await sb.from('gaming_items').update({ hours_played: game.hoursPlayed }).eq('id', game.id);
    } catch (_) {}
  }

  state.gamingSessionHistory.unshift({ title: game.title, duration: `${addedHours.toFixed(2)}h`, date: todayISO() });
  state.gamingSessionHistory = state.gamingSessionHistory.slice(0, 30);
  localStorage.setItem(GAMING_SESSIONS_KEY, JSON.stringify(state.gamingSessionHistory));
  if (typeof scheduleUnifiedPrefsSync === 'function') scheduleUnifiedPrefsSync();
  renderCoopPollAndHistory();
  $('#gaming-timer-reset-btn')?.click();
  renderGamingModule();
  showToast(`+${addedHours.toFixed(2)}h sumadas a ${game.title}`);
});

// Sala Co-Op & Armador de Equipos
const GAMING_SQUAD_KEY = 'zen_gaming_squad_v1';
state.gamingSquad = (() => {
  try {
    const raw = JSON.parse(localStorage.getItem(GAMING_SQUAD_KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch (_) {
    return {};
  }
})();

function saveLocalGamingSquad() {
  try {
    localStorage.setItem(GAMING_SQUAD_KEY, JSON.stringify(state.gamingSquad));
  } catch (_) {}
}

function renderGamingSquad() {
  const gameInp = $('#squad-lobby-game');
  const codeInp = $('#squad-lobby-code');
  const playersInp = $('#squad-players-input');
  if (gameInp && state.gamingSquad.lobbyGame !== undefined) gameInp.value = state.gamingSquad.lobbyGame;
  if (codeInp && state.gamingSquad.lobbyCode !== undefined) codeInp.value = state.gamingSquad.lobbyCode;
  if (playersInp && state.gamingSquad.players !== undefined) playersInp.value = state.gamingSquad.players;
}

['squad-lobby-game', 'squad-lobby-code', 'squad-players-input'].forEach((id) => {
  document.getElementById(id)?.addEventListener('input', () => {
    state.gamingSquad = {
      lobbyGame: ($('#squad-lobby-game')?.value || '').trim(),
      lobbyCode: ($('#squad-lobby-code')?.value || '').trim(),
      players: ($('#squad-players-input')?.value || '').trim()
    };
    saveLocalGamingSquad();
    syncProfileToSupabase();
  });
});

$('#copy-squad-invite-btn')?.addEventListener('click', async () => {
  const game = ($('#squad-lobby-game')?.value || '').trim() || 'Sesión Co-Op';
  const code = ($('#squad-lobby-code')?.value || '').trim();
  const msg = code
    ? `🎮 Sala activa: ${game}\n🔑 Código / IP / Mods: ${code}\n¡Entren a Discord!`
    : `🎮 Sala activa: ${game} — ¡Entren a Discord!`;
  try {
    await navigator.clipboard.writeText(msg);
    showToast('Invitación lista para pegar en Discord.');
  } catch (_) {
    showToast('No se pudo acceder al portapapeles.');
  }
});

function getSquadPlayersList() {
  return ($('#squad-players-input')?.value || '')
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

$('#shuffle-teams-btn')?.addEventListener('click', () => {
  const players = getSquadPlayersList();
  if (players.length < 2) {
    showToast('Escribe al menos 2 jugadores separados por coma.');
    return;
  }
  const shuffled = [...players];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const mid = Math.ceil(shuffled.length / 2);
  const teamA = shuffled.slice(0, mid);
  const teamB = shuffled.slice(mid);
  const box = $('#squad-result-box');
  if (box) {
    box.classList.remove('muted-text');
    box.innerHTML = `
      <div><strong>🟦 Equipo A:</strong> ${escapeHTML(teamA.join(', '))}</div>
      <div style="margin-top:0.25rem;"><strong>🟥 Equipo B:</strong> ${escapeHTML(teamB.join(', '))}</div>
    `;
  }
});

$('#pick-host-btn')?.addEventListener('click', () => {
  const players = getSquadPlayersList();
  if (!players.length) {
    showToast('Escribe los nombres de los jugadores primero.');
    return;
  }
  const host = players[Math.floor(Math.random() * players.length)];
  const box = $('#squad-result-box');
  if (box) {
    box.classList.remove('muted-text');
    box.innerHTML = `👑 <strong>Host / Líder de sala elegido:</strong> ${escapeHTML(host)}`;
  }
});

renderGamingSquad();

// Delegación global de clics para copiar configs y gestionar biblioteca Gaming
document.addEventListener('click', async (e) => {
  const copyBtn = e.target.closest('[data-copy-text]');
  if (copyBtn) {
    const text = copyBtn.dataset.copyText || '';
    try {
      await navigator.clipboard.writeText(text);
      showToast('Copiado al portapapeles.');
    } catch (_) {
      showToast('No se pudo copiar automáticamente.');
    }
    return;
  }

  const cycleBtn = e.target.closest('[data-cycle-game-status]');
  if (cycleBtn) {
    const id = cycleBtn.dataset.cycleGameStatus;
    const game = (state.gamingItems || []).find((g) => String(g.id) === String(id));
    if (!game) return;
    const order = ['playing', 'queue', 'completed'];
    game.status = order[(order.indexOf(game.status) + 1) % order.length];
    saveLocalGamingItems();
    if (state.user && isUUID(game.id)) {
      sb.from('gaming_items').update({ status: game.status }).eq('id', game.id).then(() => {});
    }
    renderGamingModule();
    return;
  }

  const delGameBtn = e.target.closest('[data-del-game]');
  if (delGameBtn) {
    const id = delGameBtn.dataset.delGame;
    if (state.user && isUUID(id)) {
      await sb.from('gaming_items').delete().eq('id', id);
    }
    state.gamingItems = (state.gamingItems || []).filter((g) => String(g.id) !== String(id));
    saveLocalGamingItems();
    renderGamingModule();
  }
});
// --- MEJORAS GAMING: SALA CO-OP EN TIEMPO REAL (SUPABASE) + SYNC HISTORIAL ---
const COOP_POLL_KEY = 'zen_coop_poll_v1';
const ROULETTE_HISTORY_KEY = 'zen_roulette_history_v1';
const GAMING_SESSIONS_KEY = 'zen_gaming_sessions_v1';

state.coopRoomCode = (() => {
  const r = new URLSearchParams(window.location.search).get('room');
  return (r || localStorage.getItem('zen_coop_room_code') || 'squad-sps').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'squad-sps';
})();

state.coopPollVotes = (() => {
  try { return JSON.parse(localStorage.getItem(COOP_POLL_KEY) || '[]'); } catch (_) { return []; }
})();
state.rouletteHistory = (() => {
  try { return JSON.parse(localStorage.getItem(ROULETTE_HISTORY_KEY) || '[]'); } catch (_) { return []; }
})();
state.gamingSessionHistory = (() => {
  try { return JSON.parse(localStorage.getItem(GAMING_SESSIONS_KEY) || '[]'); } catch (_) { return []; }
})();

let coopRoomChannel = null;

async function syncCoopRoomToCloud() {
  localStorage.setItem(COOP_POLL_KEY, JSON.stringify(state.coopPollVotes));
  try {
    await sb.from('coop_rooms').upsert({
      room_code: state.coopRoomCode,
      votes: state.coopPollVotes
    });
  } catch (_) {}
}

async function initCoopRealtimeRoom(roomCodeInput) {
  if (roomCodeInput) {
    state.coopRoomCode = String(roomCodeInput).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'squad-sps';
    localStorage.setItem('zen_coop_room_code', state.coopRoomCode);
  }
  const badge = $('#coop-room-code-badge');
  if (badge) badge.textContent = `Sala: ${state.coopRoomCode}`;

  try {
    const { data } = await sb.from('coop_rooms').select('votes').eq('room_code', state.coopRoomCode).maybeSingle();
    if (data && Array.isArray(data.votes)) {
      state.coopPollVotes = data.votes;
      localStorage.setItem(COOP_POLL_KEY, JSON.stringify(state.coopPollVotes));
      renderCoopPollAndHistory();
    }
  } catch (_) {}

  if (coopRoomChannel) {
    try { sb.removeChannel(coopRoomChannel); } catch (_) {}
  }

  coopRoomChannel = sb
    .channel(`zen-coop-${state.coopRoomCode}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'coop_rooms', filter: `room_code=eq.${state.coopRoomCode}` },
      (payload) => {
        if (Array.isArray(payload?.new?.votes)) {
          state.coopPollVotes = payload.new.votes;
          localStorage.setItem(COOP_POLL_KEY, JSON.stringify(state.coopPollVotes));
          renderCoopPollAndHistory();
        }
      }
    )
    .subscribe();
}

function renderCoopPollAndHistory() {
  const badge = $('#coop-room-code-badge');
  if (badge) badge.textContent = `Sala: ${state.coopRoomCode}`;

  const votesList = $('#coop-poll-votes-list');
  if (votesList) {
    if (!state.coopPollVotes.length) {
      votesList.innerHTML = '<li class="muted-text">Aún nadie confirmó juegos hoy en esta sala. Comparte el enlace con el grupo.</li>';
    } else {
      votesList.innerHTML = state.coopPollVotes.map((v, idx) => `
        <li>
          <div style="min-width:0; flex:1;">
            <strong>${escapeHTML(v.name)}</strong> <span class="glass-pill" style="font-size:0.68rem;">${escapeHTML(v.time || '21:00')}</span>
            <div class="muted-text" style="font-size:0.75rem;">${escapeHTML((v.games || []).join(', '))}</div>
          </div>
          <button type="button" class="icon-btn" data-del-coop-vote="${idx}">✕</button>
        </li>
      `).join('');
    }
  }

  const streakBox = $('#roulette-streak-box');
  if (streakBox) {
    if (!state.rouletteHistory.length) {
      streakBox.textContent = 'Sin giros registrados hoy.';
    } else {
      const last = state.rouletteHistory[0];
      let streak = 1;
      for (let i = 1; i < state.rouletteHistory.length; i++) {
        if (state.rouletteHistory[i].title === last.title) streak++;
        else break;
      }
      streakBox.innerHTML = `Último: <strong>${escapeHTML(last.title)}</strong>${streak > 1 ? ` · 🔥 Racha ×${streak}` : ''} (${state.rouletteHistory.length} giros)`;
    }
  }

  const sessList = $('#gaming-session-history');
  if (sessList) {
    sessList.innerHTML = state.gamingSessionHistory.slice(0, 5).map((s) =>
      `<li><span>🎮 ${escapeHTML(s.title)}</span><span class="muted-text">${escapeHTML(s.duration)} · ${escapeHTML(s.date)}</span></li>`
    ).join('');
  }
}

$('#coop-poll-vote-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = ($('#coop-voter-name')?.value || '').trim();
  const time = $('#coop-voter-time')?.value || '21:00';
  const games = ($('#coop-voter-games')?.value || '').split(/[,;]+/).map((g) => g.trim()).filter(Boolean);
  if (!name || !games.length) return;
  state.coopPollVotes = state.coopPollVotes.filter((v) => v.name.toLowerCase() !== name.toLowerCase());
  state.coopPollVotes.push({ name, time, games });
  $('#coop-poll-vote-form').reset();
  renderCoopPollAndHistory();
  await syncCoopRoomToCloud();
  showToast(`Disponibilidad de ${name} sincronizada en sala ${state.coopRoomCode}.`);
});

document.addEventListener('click', async (e) => {
  const delVote = e.target.closest('[data-del-coop-vote]');
  if (delVote) {
    state.coopPollVotes.splice(Number(delVote.dataset.delCoopVote), 1);
    renderCoopPollAndHistory();
    await syncCoopRoomToCloud();
  }
});

$('#copy-coop-poll-link-btn')?.addEventListener('click', async () => {
  await syncCoopRoomToCloud();
  const url = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(state.coopRoomCode)}`;
  try {
    await navigator.clipboard.writeText(url);
    showToast(`Enlace en vivo copiado (?room=${state.coopRoomCode}).`);
  } catch (_) {
    showToast('No se pudo copiar el enlace.');
  }
});

renderCoopPollAndHistory();
initCoopRealtimeRoom();

window.renderGamingModule = renderGamingModule;
window.loadGamingItems = loadGamingItems;
window.renderCoopPollAndHistory = renderCoopPollAndHistory;
window.initCoopRealtimeRoom = initCoopRealtimeRoom;

// ============================================================================
// SALA CO-OP EN VIVO: VOTOS, VETOS Y RULETA SINCRONIZADA (SUPABASE REALTIME)
// ============================================================================
const DEFAULT_COOP_CANDIDATES = [
  { id: 'c-repo', title: 'REPO', votes: [], vetoes: [] },
  { id: 'c-peak', title: 'Peak', votes: [], vetoes: [] },
  { id: 'c-ow', title: 'Overwatch', votes: [], vetoes: [] },
  { id: 'c-rl', title: 'Rocket League', votes: [], vetoes: [] },
  { id: 'c-mc', title: 'Minecraft', votes: [], vetoes: [] },
  { id: 'c-lol', title: 'League of Legends', votes: [], vetoes: [] }
];

state.coopCandidates = Array.isArray(state.coopCandidates) && state.coopCandidates.length
  ? state.coopCandidates
  : JSON.parse(JSON.stringify(DEFAULT_COOP_CANDIDATES));
state.coopLastSpinId = state.coopLastSpinId || null;

function getCoopPlayerNick() {
  const inp = $('#coop-guest-nick-input') || $('#coop-voter-name');
  const raw = (inp?.value || localStorage.getItem('zen_coop_nick') || '').trim();
  if (raw) {
    localStorage.setItem('zen_coop_nick', raw);
    if ($('#coop-guest-nick-input') && !$('#coop-guest-nick-input').value) {
      $('#coop-guest-nick-input').value = raw;
    }
    return raw;
  }
  if (state.user?.email) {
    return state.user.email.split('@')[0];
  }
  return '';
}

function ensureCoopNick() {
  let nick = getCoopPlayerNick();
  if (nick) return nick;
  const typed = window.prompt('Escribe tu nombre o apodo para votar en la sala:');
  if (!typed || !typed.trim()) return '';
  nick = typed.trim().slice(0, 24);
  localStorage.setItem('zen_coop_nick', nick);
  if ($('#coop-guest-nick-input')) $('#coop-guest-nick-input').value = nick;
  return nick;
}

function getEligibleCoopPool() {
  return (state.coopCandidates || []).filter((c) => {
    const vetoes = Array.isArray(c.vetoes) ? c.vetoes : [];
    return vetoes.length === 0;
  });
}

function renderCoopLiveCandidates() {
  const listEl = $('#coop-candidates-list');
  const pill = $('#coop-live-room-pill');
  if (pill) pill.textContent = `Sala: ${state.coopRoomCode}`;
  if (!listEl) return;

  const nick = getCoopPlayerNick().toLowerCase();
  const candidates = state.coopCandidates || [];

  listEl.innerHTML = candidates
    .map((c) => {
      const votes = Array.isArray(c.votes) ? c.votes : [];
      const vetoes = Array.isArray(c.vetoes) ? c.vetoes : [];
      const isVetoed = vetoes.length > 0;
      const myVote = nick && votes.some((v) => v.toLowerCase() === nick);
      const myVeto = nick && vetoes.some((v) => v.toLowerCase() === nick);

      return `
        <div class="coop-cand-row ${isVetoed ? 'is-vetoed' : ''}">
          <div style="min-width:0; flex:1;">
            <strong style="font-size:0.81rem; ${isVetoed ? 'text-decoration:line-through; opacity:0.6;' : ''}">${escapeHTML(c.title)}</strong>
            <div class="muted-text" style="font-size:0.68rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
              ${isVetoed ? `🚫 Vetado por ${escapeHTML(vetoes.join(', '))}` : (votes.length ? `👍 ${escapeHTML(votes.join(', '))}` : 'Sin votos aún')}
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:0.25rem;">
            <button type="button" class="icon-btn coop-vote-btn ${myVote ? 'is-active' : ''}" data-coop-vote="${escapeHTML(String(c.id))}" title="Votar a favor">
              👍 ${votes.length}
            </button>
            <button type="button" class="icon-btn coop-veto-btn ${myVeto ? 'is-active' : ''}" data-coop-veto="${escapeHTML(String(c.id))}" title="Vetar opción en esta ronda">
              🚫 ${vetoes.length}
            </button>
          </div>
        </div>
      `;
    })
    .join('');
}

async function pushFullCoopRoomState(spinEvent = undefined) {
  localStorage.setItem(COOP_POLL_KEY, JSON.stringify(state.coopPollVotes || []));
  const payload = {
    room_code: state.coopRoomCode,
    votes: state.coopPollVotes || [],
    candidates: state.coopCandidates || []
  };
  if (spinEvent !== undefined) {
    payload.spin_event = spinEvent;
  }
  try {
    await sb.from('coop_rooms').upsert(payload);
  } catch (_) {}
}

function animateSynchronizedRoulette(winnerTitle, spunBy) {
  const stage = $('#roulette-stage');
  const resEl = $('#roulette-result');
  const btn = $('#spin-roulette-btn');
  if (!stage || !resEl) return;

  const pool = getEligibleCoopPool();
  const displayPool = pool.length ? pool : state.coopCandidates;

  if (btn) btn.disabled = true;
  stage.classList.add('spinning');
  let ticks = 0;

  const iv = setInterval(() => {
    const rnd = displayPool[Math.floor(Math.random() * displayPool.length)];
    if (rnd) resEl.textContent = rnd.title;
    ticks += 1;
    if (ticks >= 18) {
      clearInterval(iv);
      stage.classList.remove('spinning');
      if (btn) btn.disabled = false;
      resEl.textContent = `🎯 ${winnerTitle}${spunBy ? ` · giró ${spunBy}` : ''}`;
      if (typeof playZenChime === 'function') playZenChime('done');
      showToast(`🎯 ¡Salió ${winnerTitle}!`);
    }
  }, 75);
}

// Sobrescribir sync/init de sala para sincronizar candidatos, vetos y giros
syncCoopRoomToCloud = async function () {
  await pushFullCoopRoomState();
};

initCoopRealtimeRoom = async function (roomCodeInput) {
  if (roomCodeInput) {
    state.coopRoomCode = String(roomCodeInput).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'squad-sps';
    localStorage.setItem('zen_coop_room_code', state.coopRoomCode);
  }

  getCoopPlayerNick();
  renderCoopLiveCandidates();
  renderCoopPollAndHistory();

  try {
    const { data } = await sb
      .from('coop_rooms')
      .select('votes, candidates, spin_event')
      .eq('room_code', state.coopRoomCode)
      .maybeSingle();

    if (data) {
      if (Array.isArray(data.votes)) state.coopPollVotes = data.votes;
      if (Array.isArray(data.candidates) && data.candidates.length) {
        state.coopCandidates = data.candidates;
      } else {
        await pushFullCoopRoomState(null);
      }
      if (data.spin_event?.id) {
        state.coopLastSpinId = data.spin_event.id;
        if ($('#roulette-result') && data.spin_event.winner) {
          $('#roulette-result').textContent = `🎯 ${data.spin_event.winner}${data.spin_event.spunBy ? ` · giró ${data.spin_event.spunBy}` : ''}`;
        }
      }
      renderCoopLiveCandidates();
      renderCoopPollAndHistory();
    } else {
      await pushFullCoopRoomState(null);
    }
  } catch (_) {}

  if (coopRoomChannel) {
    try { sb.removeChannel(coopRoomChannel); } catch (_) {}
  }

  coopRoomChannel = sb
    .channel(`zen-coop-live-${state.coopRoomCode}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'coop_rooms', filter: `room_code=eq.${state.coopRoomCode}` },
      (payload) => {
        const row = payload?.new;
        if (!row) return;
        if (Array.isArray(row.votes)) state.coopPollVotes = row.votes;
        if (Array.isArray(row.candidates) && row.candidates.length) state.coopCandidates = row.candidates;
        renderCoopLiveCandidates();
        renderCoopPollAndHistory();

        if (row.spin_event?.id && row.spin_event.id !== state.coopLastSpinId) {
          state.coopLastSpinId = row.spin_event.id;
          animateSynchronizedRoulette(row.spin_event.winner, row.spin_event.spunBy);
        }
      }
    )
    .subscribe();
};

$('#coop-guest-nick-input')?.addEventListener('input', (e) => {
  localStorage.setItem('zen_coop_nick', e.target.value.trim());
  renderCoopLiveCandidates();
});

// Agregar opción compartida en vivo desde el input de la ruleta
$('#roulette-manual-form')?.addEventListener('submit', async (e) => {
  const input = $('#roulette-manual-input');
  const raw = (input?.value || '').trim();
  if (!raw) return;

  const parts = raw.split(/[,;]+/).map((s) => s.trim()).filter(Boolean);
  let changed = false;
  parts.forEach((title) => {
    const exists = (state.coopCandidates || []).some((c) => c.title.toLowerCase() === title.toLowerCase());
    if (!exists) {
      state.coopCandidates.push({ id: uid('cand'), title, votes: [], vetoes: [] });
      changed = true;
    }
  });
  if (changed) {
    renderCoopLiveCandidates();
    await pushFullCoopRoomState();
  }
});

// Delegación para votar, vetar, compartir sala y girar en tiempo real
document.addEventListener('click', async (e) => {
  const voteBtn = e.target.closest('[data-coop-vote]');
  if (voteBtn) {
    const nick = ensureCoopNick();
    if (!nick) return;
    const id = voteBtn.dataset.coopVote;
    const item = state.coopCandidates.find((c) => String(c.id) === String(id));
    if (!item) return;

    item.votes = Array.isArray(item.votes) ? item.votes : [];
    item.vetoes = Array.isArray(item.vetoes) ? item.vetoes : [];

    const idx = item.votes.findIndex((v) => v.toLowerCase() === nick.toLowerCase());
    if (idx >= 0) {
      item.votes.splice(idx, 1);
    } else {
      item.votes.push(nick);
      item.vetoes = item.vetoes.filter((v) => v.toLowerCase() !== nick.toLowerCase());
    }
    renderCoopLiveCandidates();
    await pushFullCoopRoomState();
    return;
  }

  const vetoBtn = e.target.closest('[data-coop-veto]');
  if (vetoBtn) {
    const nick = ensureCoopNick();
    if (!nick) return;
    const id = vetoBtn.dataset.coopVeto;
    const item = state.coopCandidates.find((c) => String(c.id) === String(id));
    if (!item) return;

    item.votes = Array.isArray(item.votes) ? item.votes : [];
    item.vetoes = Array.isArray(item.vetoes) ? item.vetoes : [];

    const idx = item.vetoes.findIndex((v) => v.toLowerCase() === nick.toLowerCase());
    if (idx >= 0) {
      item.vetoes.splice(idx, 1);
    } else {
      item.vetoes.push(nick);
      item.votes = item.votes.filter((v) => v.toLowerCase() !== nick.toLowerCase());
    }
    renderCoopLiveCandidates();
    await pushFullCoopRoomState();
    return;
  }

  if (e.target.closest('#coop-share-room-btn')) {
    await pushFullCoopRoomState();
    const shareUrl = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(state.coopRoomCode)}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Sala Co-Op · ${state.coopRoomCode}`,
          text: 'Entra a votar, vetar juegos y girar la ruleta en vivo:',
          url: shareUrl
        });
        return;
      } catch (_) {}
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast(`Enlace en vivo copiado (?room=${state.coopRoomCode}).`);
    } catch (_) {
      showToast(shareUrl);
    }
  }
});

// Interceptar botón Girar Ruleta en modo invitado o cuando haya candidatos en vivo
$('#spin-roulette-btn')?.addEventListener('click', async (e) => {
  const eligible = getEligibleCoopPool();
  if (!eligible.length) {
    e.stopImmediatePropagation();
    showToast('Todos los juegos están vetados. Quita al menos un veto para girar.');
    return;
  }

  // Ponderar ligeramente por votos (+1 boleto extra por voto)
  const weighted = [];
  eligible.forEach((c) => {
    const tickets = 1 + (Array.isArray(c.votes) ? c.votes.length : 0);
    for (let i = 0; i < tickets; i++) weighted.push(c.title);
  });

  const winner = weighted[Math.floor(Math.random() * weighted.length)];
  const spunBy = getCoopPlayerNick() || 'Grupo';
  const spinEvent = {
    id: uid('spin'),
    winner,
    spunBy,
    at: new Date().toISOString()
  };

  e.stopImmediatePropagation();
  state.coopLastSpinId = spinEvent.id;
  animateSynchronizedRoulette(winner, spunBy);
  await pushFullCoopRoomState(spinEvent);
}, true);

initCoopRealtimeRoom();

// --- MEJORAS GAMING: PERFILES COMPARTIBLES + DIVISOR DE GASTOS CO-OP ---
const GAMING_PROFILES_KEY = 'zen_gaming_profiles_v1';
state.gamingProfiles = (() => {
  try {
    const raw = JSON.parse(localStorage.getItem(GAMING_PROFILES_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch (_) {
    return [];
  }
})();

function saveLocalGamingProfiles() {
  try {
    localStorage.setItem(GAMING_PROFILES_KEY, JSON.stringify(state.gamingProfiles));
  } catch (_) {}
}

function renderGamingProfilesAndConfigs() {
  const configsGrid = $('#gaming-configs-grid');
  if (!configsGrid) return;

  const gameNotesCards = (state.gamingItems || [])
    .filter((g) => g.notes && g.notes.trim())
    .map((g) => ({
      id: `game-${g.id}`,
      title: g.title,
      category: g.mode || 'Juego',
      content: g.notes.trim(),
      isCustomProfile: false
    }));

  const customProfileCards = (state.gamingProfiles || []).map((p) => ({
    id: p.id,
    title: p.title,
    category: p.category || 'Modpack',
    content: p.content,
    isCustomProfile: true
  }));

  const allCards = [...customProfileCards, ...gameNotesCards];
  configsGrid.innerHTML = '';

  if (!allCards.length) {
    configsGrid.innerHTML = '<p class="muted-text" style="grid-column:1/-1; font-size:0.8rem;">Guarda un perfil de mods, JVM args o importa uno compartido por tus amigos.</p>';
    return;
  }

  allCards.forEach((item) => {
    const card = document.createElement('div');
    card.className = 'snippet-card';
    card.innerHTML = `
      <div class="bar-label-row">
        <div style="display:flex; align-items:center; gap:0.35rem; flex-wrap:wrap;">
          <strong style="font-size:0.82rem;">${escapeHTML(item.title)}</strong>
          <span class="glass-pill" style="font-size:0.66rem;">${escapeHTML(item.category)}</span>
        </div>
        <div style="display:flex; align-items:center; gap:0.25rem;">
          <button type="button" class="icon-btn" data-copy-text="${escapeHTML(item.content)}" title="Copiar parámetro">Copiar</button>
          <button type="button" class="icon-btn" data-share-gprofile="${escapeHTML(String(item.id))}" title="Copiar perfil compartible">Compartir</button>
          ${item.isCustomProfile ? `<button type="button" class="icon-btn" data-del-gprofile="${escapeHTML(String(item.id))}" title="Eliminar perfil">✕</button>` : ''}
        </div>
      </div>
      <code class="snippet-code-block" style="padding:0.4rem 0.55rem; font-size:0.74rem;">${escapeHTML(item.content)}</code>
    `;
    configsGrid.appendChild(card);
  });
}

$('#gaming-profile-form')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const title = ($('#gp-title-input')?.value || '').trim();
  const category = $('#gp-cat-select')?.value || 'Modpack';
  const content = ($('#gp-content-input')?.value || '').trim();
  if (!title || !content) return;

  state.gamingProfiles.unshift({
    id: uid('gp'),
    title,
    category,
    content
  });
  saveLocalGamingProfiles();
  e.target.reset();
  renderGamingProfilesAndConfigs();
  showToast(`Perfil "${title}" guardado.`);
});

$('#import-gaming-profile-btn')?.addEventListener('click', () => {
  const raw = window.prompt('Pega aquí el bloque [ZEN-PROFILE] compartido por tu grupo:');
  if (!raw || !raw.trim()) return;

  const clean = raw.trim();
  const match = /^\[ZEN-PROFILE\]\s*([^|\n]+?)(?:\s*\(([^)]+)\))?\s*\|\s*([\s\S]+)$/i.exec(clean);
  const title = match ? match[1].trim() : 'Perfil Importado';
  const category = match && match[2] ? match[2].trim() : 'Modpack';
  const content = match ? match[3].trim() : clean;

  state.gamingProfiles.unshift({
    id: uid('gp'),
    title,
    category,
    content
  });
  saveLocalGamingProfiles();
  renderGamingProfilesAndConfigs();
  showToast(`Perfil "${title}" importado.`);
});

function updateSquadSplitCalculator() {
  const concept = ($('#squad-split-concept')?.value || '').trim() || 'Pack Co-Op';
  const total = parseFloat($('#squad-split-total')?.value || '0') || 0;
  const currency = $('#squad-split-currency')?.value || 'USD';
  const players = getSquadPlayersList();
  const countInp = $('#squad-split-count');
  const count = Math.max(1, parseInt(countInp?.value || String(players.length || 4), 10) || 1);

  const perPerson = total / count;
  const pillEl = $('#squad-split-per-person');
  const sumEl = $('#squad-split-summary');
  if (pillEl) pillEl.textContent = `${formatMoney(perPerson, currency)} / persona`;
  if (sumEl) {
    const namesPreview = players.slice(0, count).join(', ');
    sumEl.textContent = total > 0
      ? `${concept}: ${formatMoney(total, currency)} ÷ ${count} jugadores = ${formatMoney(perPerson, currency)} c/u${namesPreview ? ` (${namesPreview})` : ''}`
      : 'Ingresa el monto total para calcular la cuota por jugador.';
  }
  return { concept, total, currency, count, perPerson, players };
}

['squad-split-concept', 'squad-split-total', 'squad-split-currency', 'squad-split-count', 'squad-players-input'].forEach((id) => {
  document.getElementById(id)?.addEventListener('input', updateSquadSplitCalculator);
  document.getElementById(id)?.addEventListener('change', updateSquadSplitCalculator);
});

$('#copy-squad-split-btn')?.addEventListener('click', async () => {
  const s = updateSquadSplitCalculator();
  if (s.total <= 0) {
    showToast('Ingresa el monto total antes de copiar el cobro.');
    return;
  }
  const namesLine = s.players.length ? `\n👥 Grupo: ${s.players.slice(0, s.count).join(', ')}` : '';
  const msg = `💸 División Co-Op · ${s.concept}\n💰 Total: ${formatMoney(s.total, s.currency)} entre ${s.count} personas\n✅ Cuota por jugador: ${formatMoney(s.perPerson, s.currency)}${namesLine}`;
  try {
    await navigator.clipboard.writeText(msg);
    showToast('Desglose de pago copiado para Discord.');
  } catch (_) {
    showToast('No se pudo copiar automáticamente.');
  }
});

document.addEventListener('click', async (e) => {
  const shareBtn = e.target.closest('[data-share-gprofile]');
  if (shareBtn) {
    const id = shareBtn.dataset.shareGprofile;
    const custom = state.gamingProfiles.find((p) => String(p.id) === String(id));
    const fromGame = !custom && id.startsWith('game-')
      ? (state.gamingItems || []).find((g) => `game-${g.id}` === id)
      : null;

    const title = custom ? custom.title : fromGame?.title;
    const cat = custom ? custom.category : fromGame?.mode || 'Config';
    const content = custom ? custom.content : fromGame?.notes;
    if (!title || !content) return;

    const payload = `[ZEN-PROFILE] ${title} (${cat}) | ${content}`;
    try {
      await navigator.clipboard.writeText(payload);
      showToast('Perfil compartible copiado al portapapeles.');
    } catch (_) {
      showToast('No se pudo copiar automáticamente.');
    }
    return;
  }

  const delBtn = e.target.closest('[data-del-gprofile]');
  if (delBtn) {
    const id = delBtn.dataset.delGprofile;
    state.gamingProfiles = state.gamingProfiles.filter((p) => String(p.id) !== String(id));
    saveLocalGamingProfiles();
    renderGamingProfilesAndConfigs();
    showToast('Perfil eliminado.');
  }
});

const _prevRenderGamingWithProfiles = renderGamingModule;
renderGamingModule = function () {
  _prevRenderGamingWithProfiles();
  renderGamingProfilesAndConfigs();
  updateSquadSplitCalculator();
};
window.renderGamingModule = renderGamingModule;
renderGamingProfilesAndConfigs();
updateSquadSplitCalculator();