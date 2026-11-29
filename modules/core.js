/* ==========================================================================
   ZEN DECK - UTILIDADES Y HELPERS COMPARTIDOS (modules/core.js)
   ========================================================================== */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function localDayISO(dateInput) {
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function uid(prefix = 'id') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function isUUID(val) {
  return typeof val === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
}

function escapeHTML(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMoney(amount, currency = 'HNL') {
  const num = Number(amount) || 0;
  return `${currency} ${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function convertCurrency(amount, from, to) {
  const val = Number(amount) || 0;
  if (from === to) return val;
  const fromRate = (typeof state !== 'undefined' && state.ratesUSD?.[from]) || (typeof FALLBACK_RATES_USD !== 'undefined' && FALLBACK_RATES_USD[from]) || 1;
  const toRate = (typeof state !== 'undefined' && state.ratesUSD?.[to]) || (typeof FALLBACK_RATES_USD !== 'undefined' && FALLBACK_RATES_USD[to]) || 1;
  return (val / fromRate) * toRate;
}

function showToast(message, options = {}) {
  const existing = $('.zen-toast');
  if (existing) existing.remove();
  const toast = document.createElement('div');
  toast.className = 'zen-toast';
  toast.style.display = 'flex';
  toast.style.alignItems = 'center';
  toast.style.gap = '0.65rem';

  const msgSpan = document.createElement('span');
  msgSpan.textContent = message;
  toast.appendChild(msgSpan);

  let dismissed = false;
  const dismissToast = () => {
    if (dismissed) return;
    dismissed = true;
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(8px)';
    toast.style.transition = 'all 200ms ease';
    setTimeout(() => toast.remove(), 220);
  };

  if (options && typeof options.onUndo === 'function') {
    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.className = 'zen-toast-undo-btn';
    undoBtn.textContent = options.undoLabel || 'Deshacer';
    undoBtn.addEventListener('click', async () => {
      dismissToast();
      await options.onUndo();
    });
    toast.appendChild(undoBtn);
  }

  document.body.appendChild(toast);
  const duration = options && typeof options.onUndo === 'function' ? 6000 : 2800;
  setTimeout(dismissToast, duration);
}

function spawnParticles(x, y, color = '#38bdf8') {
  for (let i = 0; i < 10; i++) {
    const p = document.createElement('span');
    p.className = 'zen-particle';
    const angle = (Math.PI * 2 * i) / 10 + Math.random() * 0.4;
    const dist = 28 + Math.random() * 34;
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;
    p.style.color = color;
    p.style.background = color;
    p.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    p.style.setProperty('--dy', `${Math.sin(angle) * dist}px`);
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 580);
  }
}

function openModal(modalEl) {
  if (!modalEl) return;
  modalEl.classList.remove('closing', 'hidden');
}

function closeModal(modalEl) {
  if (!modalEl || modalEl.classList.contains('hidden')) return;
  modalEl.classList.add('closing');
  setTimeout(() => {
    modalEl.classList.add('hidden');
    modalEl.classList.remove('closing');
  }, 175);
}

function downloadJsonBackup(filename, payloadObj) {
  const blob = new Blob([JSON.stringify(payloadObj, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}