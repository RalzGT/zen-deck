(function (global) {
  'use strict';
  let worker = null;
  let seq = 0;
  const pending = new Map();

  function getWorker() {
    if (worker || typeof Worker === 'undefined') return worker;
    try {
      worker = new Worker('workers/zen-data-worker.js');
      worker.addEventListener('message', (event) => {
        const { id, ok, data, error } = event.data || {};
        const entry = pending.get(id);
        if (!entry) return;
        clearTimeout(entry.timer);
        pending.delete(id);
        if (ok) entry.resolve(data);
        else entry.reject(new Error(error || 'Error en worker'));
      });
      worker.addEventListener('error', (err) => {
        console.warn('[ZenWorker] Fallback o error:', err.message);
      });
    } catch (err) {
      console.warn('[ZenWorker] No disponible en este contexto:', err.message);
      worker = null;
    }
    return worker;
  }

  function run(action, payload = {}, timeoutMs = 8000) {
    const instance = getWorker();
    if (!instance) {
      return Promise.reject(new Error('Web Worker no disponible'));
    }
    const id = ++seq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`Timeout en ZenWorker (${action})`));
      }, timeoutMs);
      pending.set(id, { resolve, reject, timer });
      instance.postMessage({ id, action, payload });
    });
  }

  global.ZenWorker = {
    run,
    analyzeFinance: (payload) => run('ANALYZE_FINANCE', payload),
    filterParleys: (payload) => run('FILTER_PARLEYS', payload)
  };
})(window);