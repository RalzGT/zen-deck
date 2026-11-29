state.customMatchOptions = state.customMatchOptions || {};
state.customOpenMatches = state.customOpenMatches || {};

PARLEY_MARKETS.splice(
  0,
  PARLEY_MARKETS.length,
  { key: '1X2', label: '1X2 (Ganador)' },
  { key: 'DC', label: 'Doble Oportunidad' },
  { key: 'OU15', label: 'Goles +/- 1.5' },
  { key: 'OU25', label: 'Goles +/- 2.5' },
  { key: 'OU35', label: 'Goles +/- 3.5' },
  { key: 'BTTS', label: 'Ambos Anotan' },
  { key: 'COMBO', label: 'Combos Partido' },
  { key: 'ALL', label: 'Todos los mercados' }
);

const EXCLUSIVE_MARKET_GROUPS = {
  '1': '1X2', 'X': '1X2', '2': '1X2',
  '1X': 'DC', '12': 'DC', 'X2': 'DC',
  'O15': 'OU15', 'U15': 'OU15',
  'O25': 'OU25', 'U25': 'OU25',
  'O35': 'OU35', 'U35': 'OU35',
  'BTTS_Y': 'BTTS', 'BTTS_N': 'BTTS'
};

/* ==========================================================================
   12. PARLEYS & PROBABILIDADES (20+ LIGAS, 4 MERCADOS Y COMBINADAS PRO)
   ========================================================================== */
function injectParleysMarketBar() {
  const dateFiltersEl = $('#date-filters');
  if (dateFiltersEl && !$('#market-filters')) {
    const wrapper = document.createElement('div');
    wrapper.id = 'market-filters';
    wrapper.style.cssText = 'display:flex; flex-wrap:wrap; align-items:center; gap:0.45rem; margin-top:0.55rem;';
    wrapper.innerHTML = `
      <span class="muted-text" style="font-size:0.78rem; font-weight:600; margin-right:0.25rem;">Mercado:</span>
      ${PARLEY_MARKETS.map(
        (mk) =>
          `<button type="button" class="nav-pill ${state.selectedMarket === mk.key ? 'active' : ''}" data-market-filter="${mk.key}">${mk.label}</button>`
      ).join('')}
    `;
    dateFiltersEl.parentElement?.insertBefore(wrapper, dateFiltersEl.nextSibling);
  }

  const clearBtn = $('#clear-slip-btn');
  if (clearBtn && !$('#copy-slip-btn')) {
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.id = 'copy-slip-btn';
    copyBtn.className = 'glass-btn primary';
    copyBtn.textContent = 'Copiar Boleto';
    copyBtn.addEventListener('click', copySlipToClipboard);
    clearBtn.parentElement?.insertBefore(copyBtn, clearBtn);
  }
}

function copySlipToClipboard() {
  if (!state.slip.length) {
    showToast('Tu boleto está vacío.');
    return;
  }
  const stake = parseFloat($('#slip-stake').value) || 0;
  const cur = $('#slip-currency').value || 'HNL';
  const totalOdd = state.slip.reduce((acc, l) => acc * (Number(l.odd) || 1), 1);
  const payout = stake * totalOdd;

  const lines = [
    `🎯 *ZEN DECK PARLEY (${state.slip.length} selecciones)*`,
    ...state.slip.map((l, i) => `${i + 1}. ${l.matchLabel} → *${l.pickLabel}* (${Number(l.odd).toFixed(2)}x)`),
    `📊 Momio total: *${totalOdd.toFixed(2)}x*`,
    `💵 Apuesta: ${formatMoney(stake, cur)} | Pago est.: *${formatMoney(payout, cur)}*`
  ];

  navigator.clipboard
    ?.writeText(lines.join('\n'))
    .then(() => showToast('Boleto copiado para compartir.'))
    .catch(() => showToast('No se pudo copiar el boleto.'));
}

function buildMatchMarkets(match) {
  const pHome = Number(match.probabilities?.home) || 40;
  const pDraw = Number(match.probabilities?.draw) || 27;
  const pAway = Number(match.probabilities?.away) || 33;

  const toOdd = (prob) => Number(Math.max(1.08, (100 / Math.max(prob, 8)) * 0.94).toFixed(2));

  const p1X = Math.min(92, pHome + pDraw);
  const p12 = Math.min(92, pHome + pAway);
  const pX2 = Math.min(92, pDraw + pAway);

  const pOver25 = Number(match.probabilities?.over25) || Math.min(72, Math.max(38, Math.round(44 + Math.abs(pHome - pAway) * 0.45)));
  const pUnder25 = Math.max(28, 100 - pOver25);

  const pBttsYes = Number(match.probabilities?.bttsYes) || Math.min(70, Math.max(36, Math.round(62 - Math.abs(pHome - pAway) * 0.35)));
  const pBttsNo = Math.max(30, 100 - pBttsYes);

  return {
    '1X2': [
      { code: '1', short: `1 · ${match.home}`, label: `Gana ${match.home}`, prob: pHome, odd: Number(match.odds?.home) || toOdd(pHome) },
      { code: 'X', short: 'X · Empate', label: 'Empate', prob: pDraw, odd: Number(match.odds?.draw) || toOdd(pDraw) },
      { code: '2', short: `2 · ${match.away}`, label: `Gana ${match.away}`, prob: pAway, odd: Number(match.odds?.away) || toOdd(pAway) }
    ],
    DC: [
      { code: '1X', short: '1X · Local/Emp.', label: `Doble Op: ${match.home} o Empate`, prob: p1X, odd: toOdd(p1X) },
      { code: '12', short: '12 · Cualquiera', label: `Doble Op: ${match.home} o ${match.away}`, prob: p12, odd: toOdd(p12) },
      { code: 'X2', short: 'X2 · Visita/Emp.', label: `Doble Op: Empate o ${match.away}`, prob: pX2, odd: toOdd(pX2) }
    ],
    OU25: [
      { code: 'O25', short: '+2.5 Goles', label: 'Más de 2.5 Goles', prob: pOver25, odd: toOdd(pOver25) },
      { code: 'U25', short: '-2.5 Goles', label: 'Menos de 2.5 Goles', prob: pUnder25, odd: toOdd(pUnder25) }
    ],
    BTTS: [
      { code: 'BTTS_Y', short: 'Ambos Marcan: Sí', label: 'Ambos Equipos Anotan: Sí', prob: pBttsYes, odd: toOdd(pBttsYes) },
      { code: 'BTTS_N', short: 'Ambos Marcan: No', label: 'Ambos Equipos Anotan: No', prob: pBttsNo, odd: toOdd(pBttsNo) }
    ]
  };
}

function parseWinRateFromRecord(recordSummary) {
  if (!recordSummary || typeof recordSummary !== 'string') return null;
  const parts = recordSummary.split('-').map((n) => parseInt(n, 10));
  if (parts.length < 2 || parts.some((n) => isNaN(n))) return null;
  const wins = parts[0] || 0;
  const draws = parts.length >= 3 ? (parts[1] || 0) : 0;
  const losses = parts.length >= 3 ? (parts[2] || 0) : (parts[1] || 0);
  const total = wins + draws + losses;
  if (total <= 0) return null;
  return (wins + draws * 0.4) / total;
}

async function fetchJsonWithProxyFallback(targetUrl) {
  const candidates = [
    targetUrl,
    `https://corsproxy.io/?${encodeURIComponent(targetUrl)}`,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`
  ];

  for (const url of candidates) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) continue;
      const data = await res.json();
      if (data && Array.isArray(data.events)) return data;
    } catch (_) {}
  }
  return null;
}

async function loadParleys() {
  const updEl = $('#parleys-last-update');
  if (updEl) updEl.textContent = 'Sincronizando partidos y cuotas...';

  let loadedMatches = [];
  let loadedAuto = [];
  let updatedLabel = '';

  const jsonCandidates = [`./data/parleys.json?t=${Date.now()}`, `./parleys.json?t=${Date.now()}`];
  for (const jUrl of jsonCandidates) {
    try {
      const res = await fetch(jUrl, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        const rawMatches = Array.isArray(json.matches) ? json.matches : [];
        const cutoff = Date.now() - 6 * 3600000;
        loadedMatches = rawMatches.filter((m) => {
          const ts = new Date(m.date || m.kickoff || m.startTime).getTime();
          return Number.isFinite(ts) && ts >= cutoff;
        });
        loadedAuto = Array.isArray(json.auto_parleys) ? json.auto_parleys : (Array.isArray(json.recommended_parleys) ? json.recommended_parleys : []);
        updatedLabel = json.updated_at || '';
        if (loadedMatches.length) break;
      }
    } catch (_) {}
  }

  if (!loadedMatches.length) {
    loadedMatches = await fetchLiveFixturesFromESPN();
    updatedLabel = new Date().toLocaleString('es-HN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  state.parleysMatches = loadedMatches.map((m) => ({
    ...m,
    markets: buildMatchMarkets(m)
  }));
  state.autoParleys = loadedAuto.length ? loadedAuto : buildSmartAutoParleys(state.parleysMatches);
  state.parleysUpdatedAt = updatedLabel;

  if (updEl) {
    updEl.textContent = `Actualizado: ${updatedLabel || new Date().toLocaleString('es-HN')} · ${state.parleysMatches.length} partidos`;
  }

  renderParleysModule();
}

async function fetchLiveFixturesFromESPN() {
  const fmtDay = (offsetDays) => {
    const d = new Date(Date.now() + offsetDays * 86400000);
    return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  };

  const dayQueries = ['', `?dates=${fmtDay(0)}`, `?dates=${fmtDay(1)}`, `?dates=${fmtDay(4)}`, `?dates=${fmtDay(5)}`];
  const cutoffMs = Date.now() - 3 * 3600000;

  const parseEvents = (events, leagueName) =>
    (events || [])
      .filter((ev) => {
        if (ev.status?.type?.state === 'post') return false;
        const ts = new Date(ev.date).getTime();
        return Number.isFinite(ts) && ts >= cutoffMs;
      })
      .map((ev) => {
        const comp = ev.competitions?.[0];
        const competitors = comp?.competitors || [];
        const home = competitors.find((c) => c.homeAway === 'home') || competitors[0];
        const away = competitors.find((c) => c.homeAway === 'away') || competitors[1];
        if (!home || !away) return null;

        const homeName = home.team?.shortDisplayName || home.team?.displayName || 'Local';
        const awayName = away.team?.shortDisplayName || away.team?.displayName || 'Visita';

        const homeWr = parseWinRateFromRecord(home.records?.[0]?.summary);
        const awayWr = parseWinRateFromRecord(away.records?.[0]?.summary);

        let pHome;
        let pDraw;
        let pAway;

        if (homeWr !== null && awayWr !== null) {
          const diff = homeWr - awayWr;
          pHome = Math.min(72, Math.max(18, Math.round(44 + diff * 34)));
          pAway = Math.min(68, Math.max(15, Math.round(31 - diff * 32)));
          pDraw = Math.max(16, 100 - pHome - pAway);
        } else {
          const seed = (homeName.length * 7 + awayName.length * 5) % 24;
          pHome = 36 + seed;
          pDraw = 26;
          pAway = Math.max(15, 100 - pHome - pDraw);
        }

        const toOdd = (prob) => Number(Math.max(1.12, (100 / Math.max(prob, 8)) * 0.94).toFixed(2));

        return {
          id: String(ev.id),
          league: leagueName,
          date: ev.date,
          home: homeName,
          away: awayName,
          homeRecord: home.records?.[0]?.summary || '',
          awayRecord: away.records?.[0]?.summary || '',
          odds: { home: toOdd(pHome), draw: toOdd(pDraw), away: toOdd(pAway) },
          probabilities: { home: pHome, draw: pDraw, away: pAway }
        };
      })
      .filter(Boolean);

  const activeLeagues = ESPN_LEAGUES.slice(0, 14);
  const requests = activeLeagues.flatMap((lg) =>
    dayQueries.map(async (q) => {
      const targetUrl = `https://site.api.espn.com/apis/site/v2/sports/soccer/${lg.slug}/scoreboard${q}`;
      const data = await fetchJsonWithProxyFallback(targetUrl);
      return data ? parseEvents(data.events, lg.name) : [];
    })
  );

  const nested = await Promise.all(requests);
  const flat = nested.flat();
  const seen = new Set();

  return flat
    .filter((m) => {
      if (seen.has(m.id)) return false;
      seen.add(m.id);
      return true;
    })
    .sort((a, b) => new Date(a.date) - new Date(b.date));
}

function buildSmartAutoParleys(matches) {
  if (matches.length < 2) return [];

  const safeLegs = matches.map((m) => {
    const mk = m.markets || buildMatchMarkets(m);
    const dcHome = mk.DC[0];
    const dcAway = mk.DC[2];
    const best = dcHome.prob >= dcAway.prob ? dcHome : dcAway;
    return {
      matchId: m.id,
      matchLabel: `${m.home} vs ${m.away}`,
      pick: best.code,
      pickLabel: best.label,
      odd: best.odd,
      prob: best.prob
    };
  });

  const goalsLegs = matches.map((m) => {
    const mk = m.markets || buildMatchMarkets(m);
    const over = mk.OU25[0];
    const btts = mk.BTTS[0];
    const best = over.prob >= btts.prob ? over : btts;
    return {
      matchId: m.id,
      matchLabel: `${m.home} vs ${m.away}`,
      pick: best.code,
      pickLabel: best.label,
      odd: best.odd,
      prob: best.prob
    };
  });

  const winnerLegs = matches.map((m) => {
    const mk = m.markets || buildMatchMarkets(m);
    const h = mk['1X2'][0];
    const a = mk['1X2'][2];
    const best = h.prob >= a.prob ? h : a;
    return {
      matchId: m.id,
      matchLabel: `${m.home} vs ${m.away}`,
      pick: best.code,
      pickLabel: best.label,
      odd: best.odd,
      prob: best.prob
    };
  });

  const buildPack = (title, tag, legs) => {
    if (!legs.length) return null;
    const odd = legs.reduce((acc, l) => acc * l.odd, 1);
    const prob = Math.round(legs.reduce((acc, l) => acc * (l.prob / 100), 1) * 100);
    return { title, tag, odd: Number(odd.toFixed(2)), prob, legs };
  };

  return [
    buildPack('Doble Oportunidad Segura', 'Conservador', [...safeLegs].sort((a, b) => b.prob - a.prob).slice(0, 3)),
    buildPack('Festival de Goles (+2.5 / BTTS)', 'Goles', [...goalsLegs].sort((a, b) => b.prob - a.prob).slice(0, 3)),
    buildPack('Combinada Directa 1X2', 'Alta Cuota', [...winnerLegs].sort((a, b) => b.prob - a.prob).slice(0, 4))
  ].filter(Boolean);
}

function renderDynamicLeaguePills() {
  const bar = $('#league-filters');
  if (!bar) return;

  const counts = {};
  state.parleysMatches.forEach((m) => {
    counts[m.league] = (counts[m.league] || 0) + 1;
  });

  const baseLeagues = [
    'Selecciones / FIFA',
    'Eliminatorias',
    'Premier League',
    'LaLiga',
    'Serie A',
    'Bundesliga',
    'Ligue 1',
    'Champions League',
    'Europa League',
    'Liga MX',
    'Copa Libertadores'
  ];

  const allLeagueNames = Array.from(new Set([...Object.keys(counts), ...baseLeagues]));

  bar.innerHTML = `
    <button type="button" class="nav-pill ${state.selectedLeague === 'ALL' ? 'active' : ''}" data-league="ALL">
      Todas (${state.parleysMatches.length})
    </button>
    ${allLeagueNames
      .map((lg) => {
        const cnt = counts[lg] || 0;
        const active = state.selectedLeague === lg ? 'active' : '';
        return `<button type="button" class="nav-pill ${active}" data-league="${escapeHTML(lg)}">${escapeHTML(lg)}${cnt ? ` (${cnt})` : ''}</button>`;
      })
      .join('')}
  `;
}

function filterParleyMatches() {
  const now = new Date();
  const todayStr = todayISO();
  const tmr = new Date(now.getTime() + 86400000);
  const tomorrowStr = `${tmr.getFullYear()}-${String(tmr.getMonth() + 1).padStart(2, '0')}-${String(tmr.getDate()).padStart(2, '0')}`;
  const weekCutoff = now.getTime() + 7 * 86400000;

  return state.parleysMatches.filter((m) => {
    if (state.selectedLeague !== 'ALL' && m.league !== state.selectedLeague) return false;
    const dt = new Date(m.date);
    if (isNaN(dt.getTime())) return true;
    const localDay = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;

    if (state.customParleyDate) return localDay === state.customParleyDate;
    if (state.selectedDateFilter === 'TODAY') return localDay === todayStr;
    if (state.selectedDateFilter === 'TOMORROW') return localDay === tomorrowStr;
    if (state.selectedDateFilter === 'WEEK') return dt.getTime() <= weekCutoff;
    return true;
  });
}

function renderMarketGroupHTML(matchId, groupTitle, options, selectedCode) {
  return `
    <div style="margin-top:0.35rem;">
      ${groupTitle ? `<div class="muted-text" style="font-size:0.72rem; margin-bottom:0.25rem; font-weight:600;">${escapeHTML(groupTitle)}</div>` : ''}
      <div class="odds-row">
        ${options
          .map(
            (opt) => `
          <button type="button" class="odd-chip ${selectedCode === opt.code ? 'selected' : ''}" data-pick-match="${matchId}" data-pick="${opt.code}">
            <span>${escapeHTML(opt.short)} (${opt.prob}%)</span>
            <strong class="odd-val">${Number(opt.odd).toFixed(2)}</strong>
          </button>`
          )
          .join('')}
      </div>
    </div>
  `;
}

function renderParleysModule() {
  injectParleysMarketBar();
  renderDynamicLeaguePills();

  $$('#market-filters .nav-pill').forEach((b) => {
    b.classList.toggle('active', b.dataset.marketFilter === state.selectedMarket);
  });

  const autoGrid = $('#auto-parleys-grid');
  autoGrid.innerHTML = '';
  state.autoParleys.forEach((ap, idx) => {
    const card = document.createElement('article');
    card.className = 'glass-card parley-card hover-glass';
    card.innerHTML = `
      <div class="widget-header">
        <strong>${escapeHTML(ap.title)}</strong>
        <span class="glass-pill high-prob">${escapeHTML(ap.tag)}</span>
      </div>
      <ul class="glass-list" style="max-height:135px;">
        ${ap.legs
          .map(
            (l) => `
          <li>
            <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHTML(l.matchLabel)} · <strong>${escapeHTML(l.pickLabel)}</strong></span>
            <span class="odd-val">${Number(l.odd).toFixed(2)}x</span>
          </li>`
          )
          .join('')}
      </ul>
      <div class="bar-label-row">
        <span class="muted-text">Prob: <strong>${ap.prob}%</strong> · Momio: <strong class="odd-val">${ap.odd}x</strong></span>
        <button type="button" class="glass-btn primary" data-load-autoparley="${idx}">Cargar</button>
      </div>
    `;
    autoGrid.appendChild(card);
  });

  const grid = $('#matches-list-grid');
  const matches = filterParleyMatches();
  grid.innerHTML = '';

  if (!matches.length) {
    grid.innerHTML = `
      <div class="glass-card match-card" style="grid-column:1/-1;">
        <p class="muted-text">No hay partidos disponibles para esta liga o fecha seleccionada.</p>
      </div>
    `;
  } else {
    matches.forEach((m) => {
      const dt = new Date(m.date);
      const timeLabel = isNaN(dt.getTime())
        ? ''
        : dt.toLocaleString('es-HN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

      const sel = state.slip.find((s) => s.matchId === m.id);
      const mk = m.markets || buildMatchMarkets(m);
      const isExpanded = Boolean(state.expandedMatches[m.id]) || state.selectedMarket === 'ALL';

      let marketsHTML = '';
      if (isExpanded) {
        marketsHTML = [
          renderMarketGroupHTML(m.id, 'Resultado Final (1X2)', mk['1X2'], sel?.pick),
          renderMarketGroupHTML(m.id, 'Doble Oportunidad', mk.DC, sel?.pick),
          renderMarketGroupHTML(m.id, 'Total de Goles', mk.OU25, sel?.pick),
          renderMarketGroupHTML(m.id, 'Ambos Equipos Anotan', mk.BTTS, sel?.pick)
        ].join('');
      } else {
        const activeGroup = mk[state.selectedMarket] || mk['1X2'];
        marketsHTML = renderMarketGroupHTML(m.id, '', activeGroup, sel?.pick);
      }

      const recBadge =
        m.homeRecord || m.awayRecord
          ? `<span class="muted-text" style="font-size:0.72rem;">(${escapeHTML(m.homeRecord || '-')} vs ${escapeHTML(m.awayRecord || '-')})</span>`
          : '';

      const card = document.createElement('article');
      card.className = 'glass-card match-card hover-glass';
      card.innerHTML = `
        <div class="bar-label-row">
          <span class="glass-pill">${escapeHTML(m.league)}</span>
          <div style="display:flex; align-items:center; gap:0.4rem;">
            <span class="muted-text" style="font-size:0.76rem;">${escapeHTML(timeLabel)}</span>
            ${
              state.selectedMarket !== 'ALL'
                ? `<button type="button" class="icon-btn" style="font-size:0.72rem; padding:0.15rem 0.45rem; height:auto;" data-toggle-match-markets="${m.id}">${isExpanded ? 'Menos' : '+ Mercados'}</button>`
                : ''
            }
          </div>
        </div>
        <div style="font-weight:700; font-size:0.95rem;">
          ${escapeHTML(m.home)} <span class="muted-text">vs</span> ${escapeHTML(m.away)} ${recBadge}
        </div>
        ${marketsHTML}
      `;
      grid.appendChild(card);
    });
  }

  renderSlip();
}

function renderSlip() {
  const list = $('#slip-legs-list');
  list.innerHTML = '';

  if (!state.slip.length) {
    list.innerHTML = '<li class="muted-text">Selecciona cuotas de los partidos para armar tu boleto.</li>';
    $('#slip-prob').textContent = '0%';
    $('#slip-odd').textContent = '1.00x';
    const cur = $('#slip-currency').value || 'HNL';
    $('#slip-payout').textContent = formatMoney(0, cur);
    return;
  }

  let totalOdd = 1;
  let combinedProb = 1;

  state.slip.forEach((leg) => {
    totalOdd *= Number(leg.odd) || 1;
    combinedProb *= (Number(leg.prob) || 40) / 100;

    const li = document.createElement('li');
    li.innerHTML = `
      <div style="min-width:0; flex:1;">
        <div style="font-weight:600; font-size:0.8rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHTML(leg.matchLabel)}</div>
        <div class="muted-text" style="font-size:0.75rem;">${escapeHTML(leg.pickLabel)} · <span class="odd-val">${Number(leg.odd).toFixed(2)}x</span></div>
      </div>
      <button type="button" class="icon-btn" data-remove-leg="${leg.matchId}">${ICONS.close}</button>
    `;
    list.appendChild(li);
  });

  const stake = parseFloat($('#slip-stake').value) || 0;
  const cur = $('#slip-currency').value || 'HNL';
  const payout = stake * totalOdd;
  const probPct = Math.round(combinedProb * 100);

  $('#slip-prob').textContent = `${probPct}%`;
  $('#slip-odd').textContent = `${totalOdd.toFixed(2)}x`;
  $('#slip-payout').textContent = formatMoney(payout, cur);
}


/* ==========================================================================
   18. VISTA DETALLE ESTILO CATRAPLAY CON SLIDERS DE GOLES Y MULTI-MERCADO
   ========================================================================== */
state.activeMatchDetailId = null;
state.catraTab = 'ALL';
state.catraStatsOpen = false;
state.catraBoostsOpen = true;
state.goalSliderLines = state.goalSliderLines || {};
state.collapsedCatraSections = state.collapsedCatraSections || {};

const TOTAL_GOAL_LINES = [0.5, 1.5, 2.5, 3.5, 4.5, 5.5];
const TEAM_GOAL_LINES = [0.5, 1.5, 2.5, 3.5];

Object.assign(EXCLUSIVE_MARKET_GROUPS, {
  DNB_1: 'DNB',
  DNB_2: 'DNB',
  FG_1: 'FG',
  FG_0: 'FG',
  FG_2: 'FG'
});

function getMatchExclusionGroup(pickCode) {
  if (EXCLUSIVE_MARKET_GROUPS[pickCode]) return EXCLUSIVE_MARKET_GROUPS[pickCode];
  if (pickCode.startsWith('OU_TOTAL_')) return 'OU_TOTAL';
  if (pickCode.startsWith('OU_HOME_')) return 'OU_HOME';
  if (pickCode.startsWith('OU_AWAY_')) return 'OU_AWAY';
  return null;
}

function estimateMatchPoissonLambdas(match) {
  const pHome = Number(match.probabilities?.home) || 40;
  const pAway = Number(match.probabilities?.away) || 33;
  const pOver25 = Number(match.probabilities?.over25) || 52;

  let bestLambda = 2.65;
  let bestDiff = Infinity;
  const targetO25 = Math.max(0.18, Math.min(0.86, pOver25 / 100));

  for (let i = 12; i <= 48; i += 1) {
    const L = i * 0.1;
    const pLe2 = Math.exp(-L) * (1 + L + (L * L) / 2);
    const pGe3 = 1 - pLe2;
    const diff = Math.abs(pGe3 - targetO25);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestLambda = L;
    }
  }

  const strengthSum = Math.max(1, pHome + pAway);
  const homeShare = Math.max(0.22, Math.min(0.78, (pHome / strengthSum) * 1.04));
  const lambdaHome = Number((bestLambda * homeShare).toFixed(2));
  const lambdaAway = Number(Math.max(0.35, bestLambda - lambdaHome).toFixed(2));
  return { lambdaHome, lambdaAway, lambdaTotal: Number((lambdaHome + lambdaAway).toFixed(2)) };
}

function computePoissonOverUnder(lambdaVal, line) {
  const kMax = Math.floor(line);
  let cdf = 0;
  let fact = 1;
  for (let k = 0; k <= kMax; k += 1) {
    if (k > 1) fact *= k;
    cdf += (Math.exp(-lambdaVal) * Math.pow(lambdaVal, k)) / fact;
  }
  const probUnder = Math.min(94, Math.max(6, Math.round(cdf * 100)));
  const probOver = 100 - probUnder;
  const oddOver = Number(Math.max(1.04, (100 / Math.max(probOver, 5)) * 0.94).toFixed(2));
  const oddUnder = Number(Math.max(1.04, (100 / Math.max(probUnder, 5)) * 0.94).toFixed(2));
  return { line, probOver, probUnder, oddOver, oddUnder };
}

function getSliderLineForMatch(matchId, scope = 'TOTAL') {
  const key = `${matchId}_${scope}`;
  if (typeof state.goalSliderLines[key] === 'number') return state.goalSliderLines[key];
  return scope === 'TOTAL' ? 2.5 : 1.5;
}

function buildCatraplayMarkets(match) {
  const base = buildMatchMarkets(match);
  const { lambdaHome, lambdaAway, lambdaTotal } = estimateMatchPoissonLambdas(match);

  const pHome = Number(match.probabilities?.home) || 40;
  const pDraw = Number(match.probabilities?.draw) || 27;
  const pAway = Number(match.probabilities?.away) || 33;
  const toOdd = (prob) => Number(Math.max(1.04, (100 / Math.max(prob, 5)) * 0.94).toFixed(2));

  // Apuesta sin empate (DNB)
  const dnbDenom = Math.max(1, pHome + pAway);
  const pDnb1 = Math.min(92, Math.max(8, Math.round((pHome / dnbDenom) * 100)));
  const pDnb2 = 100 - pDnb1;

  // Primer gol
  const pNoGoal = Math.min(26, Math.max(4, Math.round(Math.exp(-lambdaTotal) * 100)));
  const remGoal = 100 - pNoGoal;
  const pFg1 = Math.max(10, Math.round(remGoal * (lambdaHome / Math.max(0.2, lambdaTotal))));
  const pFg2 = Math.max(10, remGoal - pFg1);

  const dnbOptions = [
    { code: 'DNB_1', short: `${match.home} (Sin empate)`, label: `Apuesta sin empate: ${match.home}`, prob: pDnb1, odd: toOdd(pDnb1) },
    { code: 'DNB_2', short: `${match.away} (Sin empate)`, label: `Apuesta sin empate: ${match.away}`, prob: pDnb2, odd: toOdd(pDnb2) }
  ];

  const firstGoalOptions = [
    { code: 'FG_1', short: match.home, label: `Primer gol: ${match.home}`, prob: pFg1, odd: toOdd(pFg1) },
    { code: 'FG_0', short: 'Ninguno', label: 'Primer gol: Ninguno (0-0)', prob: pNoGoal, odd: toOdd(pNoGoal) },
    { code: 'FG_2', short: match.away, label: `Primer gol: ${match.away}`, prob: pFg2, odd: toOdd(pFg2) }
  ];

  const ou25 = computePoissonOverUnder(lambdaTotal, 2.5);
  const bttsYes = base.BTTS[0];

  const boosts = [
    {
      id: `BOOST_${match.id}_1`,
      tag: 'CUOTA CATRA',
      legs: [
        { code: '1', label: `${match.home} · 1x2`, odd: base['1X2'][0].odd, prob: base['1X2'][0].prob },
        { code: 'OU_TOTAL_2.5_O', label: 'Más de 2.5 · Total', odd: ou25.oddOver, prob: ou25.probOver }
      ]
    },
    {
      id: `BOOST_${match.id}_2`,
      tag: 'CUOTA CATRA',
      legs: [
        { code: '2', label: `${match.away} · 1x2`, odd: base['1X2'][2].odd, prob: base['1X2'][2].prob },
        { code: 'BTTS_Y', label: 'Ambos marcan · Sí', odd: bttsYes.odd, prob: bttsYes.prob }
      ]
    },
    {
      id: `BOOST_${match.id}_3`,
      tag: 'CUOTA MEJORADA',
      legs: [
        { code: '1X', label: `${match.home} o Empate · Doble Op.`, odd: base.DC[0].odd, prob: base.DC[0].prob },
        { code: 'OU_TOTAL_1.5_O', label: 'Más de 1.5 · Total', odd: computePoissonOverUnder(lambdaTotal, 1.5).oddOver, prob: computePoissonOverUnder(lambdaTotal, 1.5).probOver }
      ]
    }
  ].map((b) => {
    const baseOdd = Number(b.legs.reduce((acc, l) => acc * l.odd, 1).toFixed(2));
    const boostedOdd = Number((baseOdd * 1.08).toFixed(2));
    return { ...b, baseOdd, boostedOdd };
  });

  return {
    ...base,
    DNB: dnbOptions,
    FG: firstGoalOptions,
    boosts,
    lambdas: { lambdaHome, lambdaAway, lambdaTotal }
  };
}

function resolveDynamicMatchOption(match, code) {
  const fullMk = buildCatraplayMarkets(match);
  const flatStatic = [
    ...fullMk['1X2'],
    ...fullMk.DC,
    ...fullMk.OU15,
    ...fullMk.OU25,
    ...fullMk.OU35,
    ...fullMk.BTTS,
    ...fullMk.COMBO,
    ...fullMk.DNB,
    ...fullMk.FG,
    ...(state.customMatchOptions[String(match.id)] || [])
  ];
  const found = flatStatic.find((o) => o.code === code);
  if (found) return found;

  // Resolver líneas dinámicas de slider: OU_TOTAL_4.5_O / OU_HOME_1.5_O / OU_AWAY_2.5_U
  const mSlider = /^OU_(TOTAL|HOME|AWAY)_(\d+\.\d+)_(O|U)$/.exec(code);
  if (mSlider) {
    const [, scope, lineStr, dir] = mSlider;
    const line = parseFloat(lineStr);
    const { lambdaHome, lambdaAway, lambdaTotal } = fullMk.lambdas;
    const lam = scope === 'HOME' ? lambdaHome : scope === 'AWAY' ? lambdaAway : lambdaTotal;
    const calc = computePoissonOverUnder(lam, line);
    const isOver = dir === 'O';
    const scopeLabel =
      scope === 'HOME' ? `Goles ${match.home}` : scope === 'AWAY' ? `Goles ${match.away}` : 'Total Goles';
    return {
      code,
      short: `${isOver ? 'Más de' : 'Menos de'} ${line.toFixed(1)}`,
      label: `${scopeLabel}: ${isOver ? 'Más de' : 'Menos de'} ${line.toFixed(1)}`,
      prob: isOver ? calc.probOver : calc.probUnder,
      odd: isOver ? calc.oddOver : calc.oddUnder
    };
  }

  return null;
}

function getTeamMonogram(name) {
  const words = String(name || 'EQ').trim().split(/\s+/);
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function renderGoalSliderBlockHTML(match, scope, selectedCodes) {
  const mKey = String(match.id);
  const lines = scope === 'TOTAL' ? TOTAL_GOAL_LINES : TEAM_GOAL_LINES;
  const currentLine = getSliderLineForMatch(mKey, scope);
  const idx = Math.max(0, lines.indexOf(currentLine));
  const { lambdaHome, lambdaAway, lambdaTotal } = estimateMatchPoissonLambdas(match);
  const lam = scope === 'HOME' ? lambdaHome : scope === 'AWAY' ? lambdaAway : lambdaTotal;
  const calc = computePoissonOverUnder(lam, lines[idx]);

  const overCode = `OU_${scope}_${lines[idx].toFixed(1)}_O`;
  const underCode = `OU_${scope}_${lines[idx].toFixed(1)}_U`;
  const pct = (idx / (lines.length - 1)) * 100;

  return `
    <div class="catra-slider-container" data-slider-match="${escapeHTML(mKey)}" data-slider-scope="${scope}">
      <div class="catra-odds-grid cols-2">
        <button type="button" class="catra-odd-bar ${selectedCodes.has(overCode) ? 'selected' : ''}" data-slider-btn="over" data-pick-match="${escapeHTML(mKey)}" data-pick="${overCode}">
          <span class="catra-odd-label" data-slider-over-label>Más de ${lines[idx].toFixed(1)}</span>
          <span class="catra-odd-right">
            <span class="catra-odd-prob" data-slider-over-prob>${calc.probOver}%</span>
            <strong class="catra-odd-num" data-slider-over-odd>${calc.oddOver.toFixed(2)}</strong>
          </span>
        </button>
        <button type="button" class="catra-odd-bar ${selectedCodes.has(underCode) ? 'selected' : ''}" data-slider-btn="under" data-pick-match="${escapeHTML(mKey)}" data-pick="${underCode}">
          <span class="catra-odd-label" data-slider-under-label>Menos de ${lines[idx].toFixed(1)}</span>
          <span class="catra-odd-right">
            <span class="catra-odd-prob" data-slider-under-prob>${calc.probUnder}%</span>
            <strong class="catra-odd-num" data-slider-under-odd>${calc.oddUnder.toFixed(2)}</strong>
          </span>
        </button>
      </div>
      <div class="catra-slider-wrap">
        <span class="catra-slider-bubble" data-slider-bubble style="left: calc(${pct}% + ${(0.5 - pct / 100) * 14}px);">${lines[idx].toFixed(1)}</span>
        <input
          type="range"
          class="catra-range"
          min="0"
          max="${lines.length - 1}"
          step="1"
          value="${idx}"
          data-goal-slider="${escapeHTML(mKey)}"
          data-goal-scope="${scope}"
          aria-label="Línea de goles"
        />
        <div class="catra-slider-ticks">
          ${lines.map((l) => `<span>${l.toFixed(1)}</span>`).join('')}
        </div>
      </div>
    </div>
  `;
}

function renderCatraMarketSection(matchId, secKey, title, bodyHTML, badgeText = 'SGP') {
  const collapseKey = `${matchId}_${secKey}`;
  const isCollapsed = Boolean(state.collapsedCatraSections[collapseKey]);
  return `
    <div class="catra-market-box ${isCollapsed ? 'collapsed' : ''}">
      <div class="catra-market-head" data-toggle-catra-sec="${escapeHTML(collapseKey)}">
        <div class="catra-market-title">
          <span style="color:#38bdf8;">☆</span>
          <span>${escapeHTML(title)}</span>
        </div>
        <div style="display:flex; align-items:center; gap:0.4rem;">
          ${badgeText ? `<span class="catra-tag-bb">${escapeHTML(badgeText)}</span>` : ''}
          <span class="muted-text" style="font-weight:800; font-size:0.95rem;">${isCollapsed ? '+' : '−'}</span>
        </div>
      </div>
      <div class="catra-market-body">
        ${bodyHTML}
      </div>
    </div>
  `;
}

function renderCatraBarsHTML(matchId, options, cols, selectedCodes) {
  const mKey = escapeHTML(String(matchId));
  return `
    <div class="catra-odds-grid cols-${cols}">
      ${options
        .map(
          (opt) => `
        <button type="button" class="catra-odd-bar ${selectedCodes.has(opt.code) ? 'selected' : ''}" data-pick-match="${mKey}" data-pick="${escapeHTML(opt.code)}">
          <span class="catra-odd-label">${escapeHTML(opt.short)}</span>
          <span class="catra-odd-right">
            <span class="catra-odd-prob">${opt.prob}%</span>
            <strong class="catra-odd-num">${Number(opt.odd).toFixed(2)}</strong>
          </span>
        </button>`
        )
        .join('')}
    </div>
  `;
}

function renderCatraplayMatchDetail(match, allMatches) {
  const mKey = String(match.id);
  const mk = buildCatraplayMarkets(match);
  const matchSelections = state.slip.filter((s) => String(s.matchId) === mKey);
  const selectedCodes = new Set(matchSelections.map((s) => s.pick));
  const customOpts = state.customMatchOptions[mKey] || [];

  const dt = new Date(match.date);
  const dayStr = isNaN(dt.getTime())
    ? 'Próximo'
    : dt.toLocaleDateString('es-HN', { weekday: 'short', day: '2-digit', month: 'short' });
  const timeStr = isNaN(dt.getTime())
    ? '--:--'
    : dt.toLocaleTimeString('es-HN', { hour: '2-digit', minute: '2-digit', hour12: false });

  const pH = Number(match.probabilities?.home) || 40;
  const pD = Number(match.probabilities?.draw) || 27;
  const pA = Number(match.probabilities?.away) || 33;

  const statsDrawerHTML = state.catraStatsOpen
    ? `
      <div class="catra-stats-drawer">
        <div class="bar-label-row" style="font-size:0.76rem;">
          <span><strong>${escapeHTML(match.home)}</strong> (${pH}%)</span>
          <span>Empate (${pD}%)</span>
          <span><strong>${escapeHTML(match.away)}</strong> (${pA}%)</span>
        </div>
        <div class="catra-prob-bar">
          <div style="width:${pH}%; background:#38bdf8;"></div>
          <div style="width:${pD}%; background:#64748b;"></div>
          <div style="width:${pA}%; background:#10b981;"></div>
        </div>
        <div class="bar-label-row" style="font-size:0.75rem; color:var(--text-secondary);">
          <span>xG estimado: <strong>${mk.lambdas.lambdaHome}</strong> vs <strong>${mk.lambdas.lambdaAway}</strong> (Total: ${mk.lambdas.lambdaTotal})</span>
          <span>Ambos marcan: <strong>${mk.BTTS[0].prob}%</strong></span>
        </div>
      </div>
    `
    : '';

  const boostsHTML = state.catraBoostsOpen
    ? `
      <div class="catra-boosts-row">
        ${mk.boosts
          .map((b, bIdx) => {
            const allIn = b.legs.every((l) => selectedCodes.has(l.code));
            return `
              <div class="catra-boost-card">
                <div class="catra-boost-tags">
                  <span class="catra-tag-bb">BB</span>
                  <span class="catra-tag-boost">${escapeHTML(b.tag)}</span>
                </div>
                <div class="catra-boost-legs">
                  ${b.legs.map((l) => `<div>• ${escapeHTML(l.label)}</div>`).join('')}
                </div>
                <button type="button" class="catra-boost-btn ${allIn ? 'selected' : ''}" data-apply-catra-boost="${escapeHTML(mKey)}" data-boost-idx="${bIdx}">
                  <span style="text-decoration:line-through; opacity:0.6; font-size:0.74rem;">${b.baseOdd.toFixed(2)}</span>
                  <span>»</span>
                  <span>${b.boostedOdd.toFixed(2)}</span>
                </button>
              </div>
            `;
          })
          .join('')}
      </div>
    `
    : '';

  const tabs = [
    { key: 'ALL', label: 'Todas' },
    { key: 'MAIN', label: 'Principal' },
    { key: 'GOALS', label: 'Goles / Sliders' },
    { key: 'DC_DNB', label: 'Doble Op. / Sin Empate' },
    { key: 'COMBO', label: 'Combinadas' },
    { key: 'CUSTOM', label: '+ Personalizar' }
  ];

  const showSection = (group) => state.catraTab === 'ALL' || state.catraTab === group;

  const sectionsHTML = [
    showSection('MAIN')
      ? renderCatraMarketSection(mKey, '1X2', '1x2', renderCatraBarsHTML(mKey, mk['1X2'], 3, selectedCodes), 'SGP')
      : '',
    showSection('GOALS')
      ? renderCatraMarketSection(mKey, 'TOTAL_SLIDER', 'Total (Goles del Partido)', renderGoalSliderBlockHTML(match, 'TOTAL', selectedCodes), 'SLIDER')
      : '',
    showSection('GOALS')
      ? renderCatraMarketSection(
          mKey,
          'TEAM_SLIDERS',
          'Total Goles por Equipo',
          `
            <div style="font-size:0.76rem; font-weight:700; color:#cbd5e1;">Total Goles · ${escapeHTML(match.home)}</div>
            ${renderGoalSliderBlockHTML(match, 'HOME', selectedCodes)}
            <div style="font-size:0.76rem; font-weight:700; color:#cbd5e1; margin-top:0.35rem;">Total Goles · ${escapeHTML(match.away)}</div>
            ${renderGoalSliderBlockHTML(match, 'AWAY', selectedCodes)}
          `,
          'SLIDER'
        )
      : '',
    showSection('MAIN')
      ? renderCatraMarketSection(mKey, 'FG', 'Primer gol', renderCatraBarsHTML(mKey, mk.FG, 3, selectedCodes), 'SGP')
      : '',
    showSection('DC_DNB')
      ? renderCatraMarketSection(mKey, 'DC', 'Doble oportunidad', renderCatraBarsHTML(mKey, mk.DC, 3, selectedCodes), 'SGP')
      : '',
    showSection('MAIN')
      ? renderCatraMarketSection(mKey, 'BTTS', 'Ambos equipos marcan', renderCatraBarsHTML(mKey, mk.BTTS, 2, selectedCodes), 'SGP')
      : '',
    showSection('DC_DNB')
      ? renderCatraMarketSection(mKey, 'DNB', 'Apuesta sin empate', renderCatraBarsHTML(mKey, mk.DNB, 2, selectedCodes), 'SGP')
      : '',
    showSection('COMBO')
      ? renderCatraMarketSection(mKey, 'COMBO', 'Combinadas Resultado + Goles', renderCatraBarsHTML(mKey, mk.COMBO, 2, selectedCodes), 'SGP')
      : '',
    showSection('CUSTOM')
      ? renderCatraMarketSection(
          mKey,
          'CUSTOM',
          'Opciones Personalizadas del Partido',
          `
            ${customOpts.length ? renderCatraBarsHTML(mKey, customOpts, 2, selectedCodes) : '<p class="muted-text" style="font-size:0.78rem;">Agrega cualquier mercado manual (córners, tarjetas, goleador) con su cuota.</p>'}
            <div class="custom-pick-box" data-custom-box="${escapeHTML(mKey)}">
              <input type="text" class="custom-pick-label" placeholder="Ej. +9.5 Tiros de Esquina / Gol Local" />
              <input type="number" class="custom-pick-odd" step="0.05" min="1.05" max="100" value="1.85" placeholder="Cuota" />
              <button type="button" class="glass-btn primary" data-add-custom-pick="${escapeHTML(mKey)}">+ Agregar</button>
            </div>
          `,
          'MANUAL'
        )
      : ''
  ].join('');

  return `
    <div class="catra-detail-wrap">
      <div class="catra-topbar">
        <button type="button" class="glass-btn" data-close-match-detail>← Volver a partidos</button>
        <span class="catra-crumb">Fútbol › ${escapeHTML(match.league)}</span>
        <select class="catra-match-select" data-switch-match-detail aria-label="Cambiar partido">
          ${allMatches
            .map(
              (item) =>
                `<option value="${escapeHTML(String(item.id))}" ${String(item.id) === mKey ? 'selected' : ''}>${escapeHTML(item.home)} vs ${escapeHTML(item.away)} (${escapeHTML(item.league)})</option>`
            )
            .join('')}
        </select>
        ${
          matchSelections.length
            ? `<span class="glass-pill high-prob" style="margin-left:auto;">${matchSelections.length} opción(es) en boleto</span>`
            : ''
        }
      </div>

      <div class="catra-hero">
        <div class="catra-hero-league">${escapeHTML(match.league)}</div>
        <div class="catra-hero-teams">
          <div class="catra-team-col">
            <div class="catra-crest">${escapeHTML(getTeamMonogram(match.home))}</div>
            <div class="catra-team-name">${escapeHTML(match.home)}</div>
            ${match.homeRecord ? `<span class="muted-text" style="font-size:0.72rem;">${escapeHTML(match.homeRecord)}</span>` : ''}
          </div>
          <div class="catra-kickoff-box">
            <span class="catra-kickoff-day">${escapeHTML(dayStr)}</span>
            <span class="catra-kickoff-time">${escapeHTML(timeStr)}</span>
          </div>
          <div class="catra-team-col">
            <div class="catra-crest">${escapeHTML(getTeamMonogram(match.away))}</div>
            <div class="catra-team-name">${escapeHTML(match.away)}</div>
            ${match.awayRecord ? `<span class="muted-text" style="font-size:0.72rem;">${escapeHTML(match.awayRecord)}</span>` : ''}
          </div>
        </div>
        <div class="catra-hero-actions">
          <button type="button" class="catra-action-pill" data-toggle-catra-stats>📊 Estadísticas y xG</button>
          <button type="button" class="catra-action-pill" data-toggle-catra-boosts>⚡ Combinadas Destacadas</button>
        </div>
        ${statsDrawerHTML}
      </div>

      <div class="pill-group" style="overflow-x:auto; flex-wrap:nowrap; padding-bottom:0.2rem;">
        ${tabs
          .map(
            (t) =>
              `<button type="button" class="nav-pill ${state.catraTab === t.key ? 'active' : ''}" data-catra-tab="${t.key}">${t.label}</button>`
          )
          .join('')}
      </div>

      ${boostsHTML}
      ${sectionsHTML}
    </div>
  `;
}

const _prevRenderParleysBeforeCatra = renderParleysModule;
renderParleysModule = function () {
  const matches = filterParleyMatches();
  if (state.activeMatchDetailId) {
    const activeMatch =
      matches.find((m) => String(m.id) === String(state.activeMatchDetailId)) ||
      state.parleysMatches.find((m) => String(m.id) === String(state.activeMatchDetailId));

    if (activeMatch) {
      renderDynamicLeaguePills();
      const grid = $('#matches-list-grid');
      if (grid) {
        grid.innerHTML = renderCatraplayMatchDetail(activeMatch, matches.length ? matches : state.parleysMatches);
      }
      renderSlip();
      return;
    }
    state.activeMatchDetailId = null;
  }

  _prevRenderParleysBeforeCatra();

  // Agregar acceso directo estilo Catraplay + mini slider rápido en cada tarjeta de la lista
  const grid = $('#matches-list-grid');
  if (!grid || !matches.length) return;
  const cards = grid.querySelectorAll('.match-card');
  cards.forEach((card, idx) => {
    const m = matches[idx];
    if (!m) return;
    const mKey = String(m.id);
    const matchSelections = state.slip.filter((s) => String(s.matchId) === mKey);
    const selectedCodes = new Set(matchSelections.map((s) => s.pick));

    const quickBox = document.createElement('div');
    quickBox.style.marginTop = '0.35rem';
    quickBox.innerHTML = `
      <div class="muted-text" style="font-size:0.71rem; font-weight:600; margin-bottom:0.25rem;">Total Goles (Desliza la línea)</div>
      ${renderGoalSliderBlockHTML(m, 'TOTAL', selectedCodes)}
      <button type="button" class="glass-btn primary" style="width:100%; justify-content:center; margin-top:0.45rem;" data-open-match-detail="${escapeHTML(mKey)}">
        Abrir mercados y sliders del partido ›
      </button>
    `;
    card.appendChild(quickBox);
  });
};

// Actualización fluida del slider sin perder foco al arrastrar
document.addEventListener('input', (e) => {
  const slider = e.target.closest('[data-goal-slider]');
  if (!slider) return;

  const mKey = String(slider.dataset.goalSlider);
  const scope = slider.dataset.goalScope || 'TOTAL';
  const match = state.parleysMatches.find((m) => String(m.id) === mKey);
  if (!match) return;

  const lines = scope === 'TOTAL' ? TOTAL_GOAL_LINES : TEAM_GOAL_LINES;
  const idx = Math.min(lines.length - 1, Math.max(0, Number(slider.value) || 0));
  const selectedLine = lines[idx];
  state.goalSliderLines[`${mKey}_${scope}`] = selectedLine;

  const { lambdaHome, lambdaAway, lambdaTotal } = estimateMatchPoissonLambdas(match);
  const lam = scope === 'HOME' ? lambdaHome : scope === 'AWAY' ? lambdaAway : lambdaTotal;
  const calc = computePoissonOverUnder(lam, selectedLine);

  const container = slider.closest('[data-slider-match]');
  if (!container) return;

  const overCode = `OU_${scope}_${selectedLine.toFixed(1)}_O`;
  const underCode = `OU_${scope}_${selectedLine.toFixed(1)}_U`;
  const selectedCodes = new Set(state.slip.filter((s) => String(s.matchId) === mKey).map((s) => s.pick));

  const overBtn = container.querySelector('[data-slider-btn="over"]');
  const underBtn = container.querySelector('[data-slider-btn="under"]');
  if (overBtn) {
    overBtn.dataset.pick = overCode;
    overBtn.classList.toggle('selected', selectedCodes.has(overCode));
    const lbl = overBtn.querySelector('[data-slider-over-label]');
    const prb = overBtn.querySelector('[data-slider-over-prob]');
    const odd = overBtn.querySelector('[data-slider-over-odd]');
    if (lbl) lbl.textContent = `Más de ${selectedLine.toFixed(1)}`;
    if (prb) prb.textContent = `${calc.probOver}%`;
    if (odd) odd.textContent = calc.oddOver.toFixed(2);
  }
  if (underBtn) {
    underBtn.dataset.pick = underCode;
    underBtn.classList.toggle('selected', selectedCodes.has(underCode));
    const lbl = underBtn.querySelector('[data-slider-under-label]');
    const prb = underBtn.querySelector('[data-slider-under-prob]');
    const odd = underBtn.querySelector('[data-slider-under-odd]');
    if (lbl) lbl.textContent = `Menos de ${selectedLine.toFixed(1)}`;
    if (prb) prb.textContent = `${calc.probUnder}%`;
    if (odd) odd.textContent = calc.oddUnder.toFixed(2);
  }

  const bubble = container.querySelector('[data-slider-bubble]');
  if (bubble) {
    const pct = (idx / (lines.length - 1)) * 100;
    bubble.textContent = selectedLine.toFixed(1);
    bubble.style.left = `calc(${pct}% + ${(0.5 - pct / 100) * 14}px)`;
  }
});

// Interacciones de la vista Catraplay y selección múltiple por partido
document.addEventListener(
  'click',
  (e) => {
    const openDetail = e.target.closest('[data-open-match-detail]');
    if (openDetail) {
      e.preventDefault();
      e.stopImmediatePropagation();
      state.activeMatchDetailId = String(openDetail.dataset.openMatchDetail);
      renderParleysModule();
      return;
    }

    if (e.target.closest('[data-close-match-detail]')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      state.activeMatchDetailId = null;
      renderParleysModule();
      return;
    }

    const tabBtn = e.target.closest('[data-catra-tab]');
    if (tabBtn) {
      e.preventDefault();
      e.stopImmediatePropagation();
      state.catraTab = tabBtn.dataset.catraTab;
      renderParleysModule();
      return;
    }

    if (e.target.closest('[data-toggle-catra-stats]')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      state.catraStatsOpen = !state.catraStatsOpen;
      renderParleysModule();
      return;
    }

    if (e.target.closest('[data-toggle-catra-boosts]')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      state.catraBoostsOpen = !state.catraBoostsOpen;
      renderParleysModule();
      return;
    }

    const secHead = e.target.closest('[data-toggle-catra-sec]');
    if (secHead) {
      e.preventDefault();
      e.stopImmediatePropagation();
      const key = secHead.dataset.toggleCatraSec;
      state.collapsedCatraSections[key] = !state.collapsedCatraSections[key];
      renderParleysModule();
      return;
    }

    const boostBtn = e.target.closest('[data-apply-catra-boost]');
    if (boostBtn) {
      e.preventDefault();
      e.stopImmediatePropagation();
      const mKey = String(boostBtn.dataset.applyCatraBoost);
      const bIdx = Number(boostBtn.dataset.boostIdx);
      const match = state.parleysMatches.find((m) => String(m.id) === mKey);
      if (!match) return;
      const mk = buildCatraplayMarkets(match);
      const boost = mk.boosts[bIdx];
      if (!boost) return;

      // Reemplaza selecciones previas de ese partido y carga la combinada destacada
      state.slip = state.slip.filter((s) => String(s.matchId) !== mKey);
      boost.legs.forEach((leg) => {
        const resolved = resolveDynamicMatchOption(match, leg.code);
        if (resolved) {
          state.slip.push({
            matchId: mKey,
            matchLabel: `${match.home} vs ${match.away}`,
            pick: resolved.code,
            pickLabel: resolved.label,
            odd: resolved.odd,
            prob: resolved.prob
          });
        }
      });
      renderParleysModule();
      showToast('Combinada agregada a Tu Boleto.');
      return;
    }

    const chip = e.target.closest('[data-pick-match]');
    if (chip) {
      e.preventDefault();
      e.stopImmediatePropagation();
      const matchId = String(chip.dataset.pickMatch);
      const pick = chip.dataset.pick;
      const match = state.parleysMatches.find((m) => String(m.id) === matchId);
      if (!match) return;

      const existingIdx = state.slip.findIndex((s) => String(s.matchId) === matchId && s.pick === pick);
      if (existingIdx !== -1) {
        state.slip.splice(existingIdx, 1);
      } else {
        const chosen = resolveDynamicMatchOption(match, pick);
        if (!chosen) return;

        const group = getMatchExclusionGroup(pick);
        if (group) {
          const conflictIdx = state.slip.findIndex(
            (s) => String(s.matchId) === matchId && getMatchExclusionGroup(s.pick) === group
          );
          if (conflictIdx !== -1) state.slip.splice(conflictIdx, 1);
        }

        state.slip.push({
          matchId,
          matchLabel: `${match.home} vs ${match.away}`,
          pick,
          pickLabel: chosen.label,
          odd: chosen.odd,
          prob: chosen.prob
        });
      }
      renderParleysModule();
    }
  },
  true
);

document.addEventListener('change', (e) => {
  const sw = e.target.closest('[data-switch-match-detail]');
  if (sw) {
    state.activeMatchDetailId = String(sw.value);
    renderParleysModule();
  }
});
window.loadParleys = loadParleys;

// Exportación global automática
window.injectParleysMarketBar = injectParleysMarketBar;
window.copySlipToClipboard = copySlipToClipboard;
window.buildMatchMarkets = buildMatchMarkets;
window.parseWinRateFromRecord = parseWinRateFromRecord;
window.fetchJsonWithProxyFallback = fetchJsonWithProxyFallback;
window.loadParleys = loadParleys;
window.fetchLiveFixturesFromESPN = fetchLiveFixturesFromESPN;
window.buildSmartAutoParleys = buildSmartAutoParleys;
window.renderDynamicLeaguePills = renderDynamicLeaguePills;
window.filterParleyMatches = filterParleyMatches;
window.renderMarketGroupHTML = renderMarketGroupHTML;
window.renderParleysModule = renderParleysModule;
window.renderSlip = renderSlip;
window.getMatchExclusionGroup = getMatchExclusionGroup;
window.estimateMatchPoissonLambdas = estimateMatchPoissonLambdas;
window.computePoissonOverUnder = computePoissonOverUnder;
window.getSliderLineForMatch = getSliderLineForMatch;
window.buildCatraplayMarkets = buildCatraplayMarkets;
window.resolveDynamicMatchOption = resolveDynamicMatchOption;
window.getTeamMonogram = getTeamMonogram;
window.renderGoalSliderBlockHTML = renderGoalSliderBlockHTML;
window.renderCatraMarketSection = renderCatraMarketSection;
window.renderCatraBarsHTML = renderCatraBarsHTML;
window.renderCatraplayMatchDetail = renderCatraplayMatchDetail;


// --- OVERRIDES DE MULTI-MERCADO Y SGP ---
buildMatchMarkets = function (match) {
  const mKey = String(match.id);
  const pHome = Number(match.probabilities?.home) || 40;
  const pDraw = Number(match.probabilities?.draw) || 27;
  const pAway = Number(match.probabilities?.away) || 33;

  const toOdd = (prob) => Number(Math.max(1.06, (100 / Math.max(prob, 6)) * 0.94).toFixed(2));

  const p1X = Math.min(92, pHome + pDraw);
  const p12 = Math.min(92, pHome + pAway);
  const pX2 = Math.min(92, pDraw + pAway);

  const pOver25 = Number(match.probabilities?.over25) || Math.min(72, Math.max(38, Math.round(44 + Math.abs(pHome - pAway) * 0.45)));
  const pUnder25 = Math.max(28, 100 - pOver25);

  const pOver15 = Math.min(88, Math.max(62, pOver25 + 22));
  const pUnder15 = Math.max(12, 100 - pOver15);

  const pOver35 = Math.min(54, Math.max(20, pOver25 - 21));
  const pUnder35 = Math.max(46, 100 - pOver35);

  const pBttsYes = Number(match.probabilities?.bttsYes) || Math.min(70, Math.max(36, Math.round(62 - Math.abs(pHome - pAway) * 0.35)));
  const pBttsNo = Math.max(30, 100 - pBttsYes);

  const odd1 = Number(match.odds?.home) || toOdd(pHome);
  const oddX = Number(match.odds?.draw) || toOdd(pDraw);
  const odd2 = Number(match.odds?.away) || toOdd(pAway);

  const p1AndO25 = Math.max(14, Math.round((pHome / 100) * (pOver25 / 100) * 108));
  const p1AndBtts = Math.max(14, Math.round((pHome / 100) * (pBttsYes / 100) * 108));
  const p2AndO25 = Math.max(12, Math.round((pAway / 100) * (pOver25 / 100) * 108));
  const p2AndBtts = Math.max(12, Math.round((pAway / 100) * (pBttsYes / 100) * 108));
  const p1XAndU35 = Math.min(76, Math.max(28, Math.round((p1X / 100) * (pUnder35 / 100) * 104)));
  const pX2AndU35 = Math.min(74, Math.max(25, Math.round((pX2 / 100) * (pUnder35 / 100) * 104)));

  return {
    '1X2': [
      { code: '1', short: `1 · ${match.home}`, label: `Gana ${match.home}`, prob: pHome, odd: odd1 },
      { code: 'X', short: 'X · Empate', label: 'Empate', prob: pDraw, odd: oddX },
      { code: '2', short: `2 · ${match.away}`, label: `Gana ${match.away}`, prob: pAway, odd: odd2 }
    ],
    DC: [
      { code: '1X', short: '1X · Local/Emp.', label: `Doble Op: ${match.home} o Empate`, prob: p1X, odd: toOdd(p1X) },
      { code: '12', short: '12 · Cualquiera', label: `Doble Op: ${match.home} o ${match.away}`, prob: p12, odd: toOdd(p12) },
      { code: 'X2', short: 'X2 · Visita/Emp.', label: `Doble Op: Empate o ${match.away}`, prob: pX2, odd: toOdd(pX2) }
    ],
    OU15: [
      { code: 'O15', short: '+1.5 Goles', label: 'Más de 1.5 Goles', prob: pOver15, odd: toOdd(pOver15) },
      { code: 'U15', short: '-1.5 Goles', label: 'Menos de 1.5 Goles', prob: pUnder15, odd: toOdd(pUnder15) }
    ],
    OU25: [
      { code: 'O25', short: '+2.5 Goles', label: 'Más de 2.5 Goles', prob: pOver25, odd: toOdd(pOver25) },
      { code: 'U25', short: '-2.5 Goles', label: 'Menos de 2.5 Goles', prob: pUnder25, odd: toOdd(pUnder25) }
    ],
    OU35: [
      { code: 'O35', short: '+3.5 Goles', label: 'Más de 3.5 Goles', prob: pOver35, odd: toOdd(pOver35) },
      { code: 'U35', short: '-3.5 Goles', label: 'Menos de 3.5 Goles', prob: pUnder35, odd: toOdd(pUnder35) }
    ],
    BTTS: [
      { code: 'BTTS_Y', short: 'Ambos Marcan: Sí', label: 'Ambos Equipos Anotan: Sí', prob: pBttsYes, odd: toOdd(pBttsYes) },
      { code: 'BTTS_N', short: 'Ambos Marcan: No', label: 'Ambos Equipos Anotan: No', prob: pBttsNo, odd: toOdd(pBttsNo) }
    ],
    COMBO: [
      { code: 'C_1_O25', short: `${match.home} y +2.5`, label: `Gana ${match.home} y +2.5 Goles`, prob: p1AndO25, odd: toOdd(p1AndO25) },
      { code: 'C_1_BTTS', short: `${match.home} y Ambos`, label: `Gana ${match.home} y Ambos Marcan`, prob: p1AndBtts, odd: toOdd(p1AndBtts) },
      { code: 'C_2_O25', short: `${match.away} y +2.5`, label: `Gana ${match.away} y +2.5 Goles`, prob: p2AndO25, odd: toOdd(p2AndO25) },
      { code: 'C_2_BTTS', short: `${match.away} y Ambos`, label: `Gana ${match.away} y Ambos Marcan`, prob: p2AndBtts, odd: toOdd(p2AndBtts) },
      { code: 'C_1X_U35', short: '1X y -3.5', label: `${match.home}/Empate y -3.5 Goles`, prob: p1XAndU35, odd: toOdd(p1XAndU35) },
      { code: 'C_X2_U35', short: 'X2 y -3.5', label: `Empate/${match.away} y -3.5 Goles`, prob: pX2AndU35, odd: toOdd(pX2AndU35) }
    ],
    CUSTOM: state.customMatchOptions[mKey] || []
  };
};

function getAllMatchOptions(match) {
  const mKey = String(match.id);
  const mk = match.markets || buildMatchMarkets(match);
  const customOpts = state.customMatchOptions[mKey] || [];
  return [
    ...(mk['1X2'] || []),
    ...(mk.DC || []),
    ...(mk.OU15 || []),
    ...(mk.OU25 || []),
    ...(mk.OU35 || []),
    ...(mk.BTTS || []),
    ...(mk.COMBO || []),
    ...customOpts
  ];
}

renderMarketGroupHTML = function (matchId, groupTitle, options, selectedCodes) {
  if (!options || !options.length) return '';
  const selectedSet = selectedCodes instanceof Set ? selectedCodes : new Set(selectedCodes ? [selectedCodes] : []);
  const mKey = escapeHTML(String(matchId));
  return `
    <div style="margin-top:0.35rem;">
      ${groupTitle ? `<div class="muted-text" style="font-size:0.72rem; margin-bottom:0.25rem; font-weight:600;">${escapeHTML(groupTitle)}</div>` : ''}
      <div class="odds-row">
        ${options
          .map(
            (opt) => `
          <button type="button" class="odd-chip ${selectedSet.has(opt.code) ? 'selected' : ''}" data-pick-match="${mKey}" data-pick="${escapeHTML(opt.code)}">
            <span>${escapeHTML(opt.short)} (${opt.prob}%)</span>
            <strong class="odd-val">${Number(opt.odd).toFixed(2)}</strong>
          </button>`
          )
          .join('')}
      </div>
    </div>
  `;
};

renderParleysModule = function () {
  injectParleysMarketBar();
  renderDynamicLeaguePills();

  $$('#market-filters .nav-pill').forEach((b) => {
    b.classList.toggle('active', b.dataset.marketFilter === state.selectedMarket);
  });

  const autoGrid = $('#auto-parleys-grid');
  if (autoGrid) {
    autoGrid.innerHTML = '';
    state.autoParleys.forEach((ap, idx) => {
      const card = document.createElement('article');
      card.className = 'glass-card parley-card hover-glass';
      card.innerHTML = `
        <div class="widget-header">
          <strong>${escapeHTML(ap.title)}</strong>
          <span class="glass-pill high-prob">${escapeHTML(ap.tag)}</span>
        </div>
        <ul class="glass-list" style="max-height:135px;">
          ${ap.legs
            .map(
              (l) => `
            <li>
              <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHTML(l.matchLabel)} · <strong>${escapeHTML(l.pickLabel)}</strong></span>
              <span class="odd-val">${Number(l.odd).toFixed(2)}x</span>
            </li>`
            )
            .join('')}
        </ul>
        <div class="bar-label-row">
          <span class="muted-text">Prob: <strong>${ap.prob}%</strong> · Momio: <strong class="odd-val">${ap.odd}x</strong></span>
          <button type="button" class="glass-btn primary" data-load-autoparley="${idx}">Cargar</button>
        </div>
      `;
      autoGrid.appendChild(card);
    });
  }

  const grid = $('#matches-list-grid');
  if (!grid) return;
  const matches = filterParleyMatches();
  grid.innerHTML = '';

  if (!matches.length) {
    grid.innerHTML = `
      <div class="glass-card match-card" style="grid-column:1/-1;">
        <p class="muted-text">No hay partidos disponibles para esta liga o fecha seleccionada.</p>
      </div>
    `;
  } else {
    matches.forEach((m) => {
      const mKey = String(m.id);
      if (!m.markets || !m.markets.OU15 || !m.markets.COMBO) {
        m.markets = buildMatchMarkets(m);
      }

      const dt = new Date(m.date);
      const timeLabel = isNaN(dt.getTime())
        ? ''
        : dt.toLocaleString('es-HN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

      const matchSelections = state.slip.filter((s) => String(s.matchId) === mKey);
      const selectedCodes = new Set(matchSelections.map((s) => s.pick));
      const mk = m.markets;
      const customOpts = state.customMatchOptions[mKey] || [];
      const isExpanded = Boolean(state.expandedMatches[mKey]) || state.selectedMarket === 'ALL';
      const isCustomOpen = Boolean(state.customOpenMatches[mKey]);

      let marketsHTML = '';
      if (isExpanded) {
        marketsHTML = [
          renderMarketGroupHTML(mKey, 'Resultado Final (1X2)', mk['1X2'], selectedCodes),
          renderMarketGroupHTML(mKey, 'Doble Oportunidad', mk.DC, selectedCodes),
          renderMarketGroupHTML(mKey, 'Goles +/- 1.5', mk.OU15, selectedCodes),
          renderMarketGroupHTML(mKey, 'Goles +/- 2.5', mk.OU25, selectedCodes),
          renderMarketGroupHTML(mKey, 'Goles +/- 3.5', mk.OU35, selectedCodes),
          renderMarketGroupHTML(mKey, 'Ambos Equipos Anotan', mk.BTTS, selectedCodes),
          renderMarketGroupHTML(mKey, 'Combinadas del Partido', mk.COMBO, selectedCodes),
          customOpts.length ? renderMarketGroupHTML(mKey, 'Opciones Personalizadas', customOpts, selectedCodes) : ''
        ].join('');
      } else {
        const activeGroup = mk[state.selectedMarket] || mk['1X2'];
        marketsHTML = [
          renderMarketGroupHTML(mKey, '', activeGroup, selectedCodes),
          customOpts.length ? renderMarketGroupHTML(mKey, 'Personalizadas', customOpts, selectedCodes) : ''
        ].join('');
      }

      const recBadge =
        m.homeRecord || m.awayRecord
          ? `<span class="muted-text" style="font-size:0.72rem;">(${escapeHTML(m.homeRecord || '-')} vs ${escapeHTML(m.awayRecord || '-')})</span>`
          : '';

      const selBadge =
        matchSelections.length > 0
          ? `<span class="glass-pill high-prob" style="font-size:0.7rem;">${matchSelections.length} sel.</span>`
          : '';

      const customBoxHTML = isCustomOpen
        ? `
          <div class="custom-pick-box" data-custom-box="${escapeHTML(mKey)}">
            <input type="text" class="custom-pick-label" placeholder="Ej. +9.5 Córners / Gol Local" />
            <input type="number" class="custom-pick-odd" step="0.05" min="1.05" max="100" value="1.85" placeholder="Cuota" />
            <button type="button" class="glass-btn primary" data-add-custom-pick="${escapeHTML(mKey)}">Agregar</button>
          </div>
        `
        : '';

      const card = document.createElement('article');
      card.className = 'glass-card match-card hover-glass';
      card.innerHTML = `
        <div class="bar-label-row">
          <div style="display:flex; align-items:center; gap:0.4rem; flex-wrap:wrap;">
            <span class="glass-pill">${escapeHTML(m.league)}</span>
            ${selBadge}
          </div>
          <div style="display:flex; align-items:center; gap:0.35rem; flex-wrap:wrap;">
            <span class="muted-text" style="font-size:0.76rem;">${escapeHTML(timeLabel)}</span>
            <button type="button" class="icon-btn" style="font-size:0.72rem; padding:0.15rem 0.45rem; height:auto;" data-toggle-custom-pick="${escapeHTML(mKey)}">+ Personalizar</button>
            ${
              state.selectedMarket !== 'ALL'
                ? `<button type="button" class="icon-btn" style="font-size:0.72rem; padding:0.15rem 0.45rem; height:auto;" data-toggle-match-markets="${escapeHTML(mKey)}">${isExpanded ? 'Ocultar' : '+ Mercados (7)'}</button>`
                : ''
            }
          </div>
        </div>
        <div style="font-weight:700; font-size:0.95rem;">
          ${escapeHTML(m.home)} <span class="muted-text">vs</span> ${escapeHTML(m.away)} ${recBadge}
        </div>
        ${marketsHTML}
        ${customBoxHTML}
      `;
      grid.appendChild(card);
    });
  }

  renderSlip();
};

renderSlip = function () {
  const list = $('#slip-legs-list');
  if (!list) return;
  list.innerHTML = '';

  if (!state.slip.length) {
    list.innerHTML = '<li class="muted-text">Selecciona una o varias cuotas de los partidos para armar tu boleto.</li>';
    $('#slip-prob').textContent = '0%';
    $('#slip-odd').textContent = '1.00x';
    const cur = $('#slip-currency')?.value || 'HNL';
    $('#slip-payout').textContent = formatMoney(0, cur);
    return;
  }

  const countByMatch = {};
  state.slip.forEach((l) => {
    const k = String(l.matchId);
    countByMatch[k] = (countByMatch[k] || 0) + 1;
  });

  let totalOdd = 1;
  let combinedProb = 1;

  state.slip.forEach((leg, idx) => {
    const mKey = String(leg.matchId);
    totalOdd *= Number(leg.odd) || 1;
    combinedProb *= (Number(leg.prob) || 40) / 100;
    const isSgp = countByMatch[mKey] > 1;

    const li = document.createElement('li');
    li.innerHTML = `
      <div style="min-width:0; flex:1;">
        <div style="font-weight:600; font-size:0.8rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
          ${escapeHTML(leg.matchLabel)}
          ${isSgp ? '<span class="glass-pill" style="font-size:0.65rem; margin-left:0.3rem; padding:0.05rem 0.35rem;">SGP</span>' : ''}
        </div>
        <div class="muted-text" style="font-size:0.75rem;">${escapeHTML(leg.pickLabel)} · <span class="odd-val">${Number(leg.odd).toFixed(2)}x</span></div>
      </div>
      <button type="button" class="icon-btn" data-remove-leg-idx="${idx}" data-remove-leg="${escapeHTML(mKey)}">✕</button>
    `;
    list.appendChild(li);
  });

  const stake = parseFloat($('#slip-stake')?.value) || 0;
  const cur = $('#slip-currency')?.value || 'HNL';
  const payout = stake * totalOdd;
  const probPct = Math.max(1, Math.round(combinedProb * 100));

  $('#slip-prob').textContent = `${probPct}%`;
  $('#slip-odd').textContent = `${totalOdd.toFixed(2)}x`;
  $('#slip-payout').textContent = formatMoney(payout, cur);
};

function addCustomOptionToMatch(matchId) {
  const mKey = String(matchId);
  const match = state.parleysMatches.find((m) => String(m.id) === mKey);
  const box = document.querySelector(`[data-custom-box="${CSS.escape(mKey)}"]`);
  if (!match || !box) return;

  const labelInput = box.querySelector('.custom-pick-label');
  const oddInput = box.querySelector('.custom-pick-odd');
  const rawLabel = (labelInput?.value || '').trim();
  const oddVal = Number(parseFloat(oddInput?.value || '0').toFixed(2));

  if (!rawLabel) {
    showToast('Escribe el nombre de tu opción personalizada.');
    labelInput?.focus();
    return;
  }
  if (!Number.isFinite(oddVal) || oddVal < 1.01) {
    showToast('Ingresa una cuota válida (mínimo 1.01).');
    oddInput?.focus();
    return;
  }

  const impliedProb = Math.min(92, Math.max(5, Math.round((0.94 / oddVal) * 100)));
  const customOpt = {
    code: `CUSTOM_${Date.now().toString(36)}`,
    short: rawLabel,
    label: rawLabel,
    prob: impliedProb,
    odd: oddVal
  };

  state.customMatchOptions[mKey] = [...(state.customMatchOptions[mKey] || []), customOpt];
  state.slip.push({
    matchId: mKey,
    matchLabel: `${match.home} vs ${match.away}`,
    pick: customOpt.code,
    pickLabel: customOpt.label,
    odd: customOpt.odd,
    prob: customOpt.prob
  });

  state.customOpenMatches[mKey] = false;
  renderParleysModule();
  showToast('Opción personalizada agregada al boleto.');
}

function renderLeagueAccuracySVG(leagueStats) {
  const entries = Object.entries(leagueStats || {})
    .filter(([, s]) => s && s.total > 0)
    .sort((a, b) => b[1].accuracy - a[1].accuracy)
    .slice(0, 6);

  if (!entries.length) return;

  const container = $('#parleys-module');
  if (!container) return;

  let card = $('#parleys-accuracy-card');
  if (!card) {
    card = document.createElement('div');
    card.id = 'parleys-accuracy-card';
    card.className = 'glass-card';
    card.style.marginBottom = '1rem';
    container.prepend(card);
  }

  const width = 460;
  const barHeight = 18;
  const gap = 10;
  const height = entries.length * (barHeight + gap) + 16;

  card.innerHTML = `
    <div class="widget-header" style="margin-bottom:0.5rem;">
      <h3>Efectividad Histórica por Liga</h3>
      <span class="glass-pill">Datos Reales</span>
    </div>
    <svg viewBox="0 0 ${width} ${height}" style="width:100%;height:auto;overflow:visible;">
      ${entries.map(([league, st], idx) => {
        const y = idx * (barHeight + gap) + 6;
        const targetW = Math.round((Math.min(100, st.accuracy) / 100) * 230);
        return `
          <text x="0" y="${y + 13}" fill="#cbd5e1" font-size="11">${escapeHTML(league)}</text>
          <rect x="155" y="${y}" width="230" height="${barHeight}" rx="6" fill="rgba(255,255,255,0.06)"/>
          <rect class="zen-acc-bar" data-target-w="${targetW}" x="155" y="${y}" width="0" height="${barHeight}" rx="6" fill="#10b981"/>
          <text x="394" y="${y + 13}" fill="#f1f5f9" font-size="11" font-weight="600">${st.accuracy}% (${st.hits}/${st.total})</text>
        `;
      }).join('')}
    </svg>
  `;

  requestAnimationFrame(() => {
    $$('.zen-acc-bar', card).forEach((rect) => {
      rect.setAttribute('width', rect.dataset.targetW || '0');
    });
  });
}

const _origLoadParleys = loadParleys;
loadParleys = async function () {
  await _origLoadParleys();
  try {
    const resp = await fetch(`./data/parleys.json?t=${Date.now()}`);
    if (!resp.ok) return;
    const payload = await resp.json();

    if (payload.stale) {
      const host = $('#parleys-module');
      if (host && !$('#parleys-stale-banner')) {
        const banner = document.createElement('div');
        banner.id = 'parleys-stale-banner';
        banner.className = 'parleys-stale-banner';
        setSafeText(
          banner,
          `Última actualización válida (${payload.stale_since || payload.updated_at || 'reciente'}). Algunas fuentes externas están temporalmente no disponibles.`
        );
        host.prepend(banner);
      }
    }

    if (payload.league_stats) {
      renderLeagueAccuracySVG(payload.league_stats);
    }
  } catch (_) {}
};

document.addEventListener(
  'click',
  (e) => {
    const chip = e.target.closest('[data-pick-match]');
    if (chip) {
      e.preventDefault();
      e.stopImmediatePropagation();
      const matchId = String(chip.dataset.pickMatch);
      const pick = chip.dataset.pick;
      const match = state.parleysMatches.find((m) => String(m.id) === matchId);
      if (!match) return;

      const existingIdx = state.slip.findIndex((s) => String(s.matchId) === matchId && s.pick === pick);
      if (existingIdx !== -1) {
        state.slip.splice(existingIdx, 1);
      } else {
        const chosen = getAllMatchOptions(match).find((o) => o.code === pick);
        if (!chosen) return;

        const group = EXCLUSIVE_MARKET_GROUPS[pick];
        if (group) {
          const conflictIdx = state.slip.findIndex(
            (s) => String(s.matchId) === matchId && EXCLUSIVE_MARKET_GROUPS[s.pick] === group
          );
          if (conflictIdx !== -1) state.slip.splice(conflictIdx, 1);
        }

        state.slip.push({
          matchId,
          matchLabel: `${match.home} vs ${match.away}`,
          pick,
          pickLabel: chosen.label,
          odd: chosen.odd,
          prob: chosen.prob
        });
      }
      renderParleysModule();
      return;
    }

    const expBtn = e.target.closest('[data-toggle-match-markets]');
    if (expBtn) {
      e.preventDefault();
      e.stopImmediatePropagation();
      const mId = String(expBtn.dataset.toggleMatchMarkets);
      state.expandedMatches[mId] = !state.expandedMatches[mId];
      renderParleysModule();
      return;
    }

    const customToggle = e.target.closest('[data-toggle-custom-pick]');
    if (customToggle) {
      e.preventDefault();
      e.stopImmediatePropagation();
      const mId = String(customToggle.dataset.toggleCustomPick);
      state.customOpenMatches[mId] = !state.customOpenMatches[mId];
      renderParleysModule();
      if (state.customOpenMatches[mId]) {
        document.querySelector(`[data-custom-box="${CSS.escape(mId)}"] .custom-pick-label`)?.focus();
      }
      return;
    }

    const addCustomBtn = e.target.closest('[data-add-custom-pick]');
    if (addCustomBtn) {
      e.preventDefault();
      e.stopImmediatePropagation();
      addCustomOptionToMatch(addCustomBtn.dataset.addCustomPick);
      return;
    }

    const remBtn = e.target.closest('[data-remove-leg-idx]');
    if (remBtn) {
      e.preventDefault();
      e.stopImmediatePropagation();
      const idx = Number(remBtn.dataset.removeLegIdx);
      if (!Number.isNaN(idx) && idx >= 0 && idx < state.slip.length) {
        state.slip.splice(idx, 1);
      }
      renderParleysModule();
    }
  },
  true
);

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  const customBox = e.target.closest('[data-custom-box]');
  if (customBox) {
    e.preventDefault();
    addCustomOptionToMatch(customBox.dataset.customBox);
  }
});
window.renderParleysModule = renderParleysModule;
window.loadParleys = loadParleys;
