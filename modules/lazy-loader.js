(function (global) {
  'use strict';
  const MODULE_MAP = {
    finance: 'modules/finance.js',
    parleys: 'modules/parleys.js',
    gaming: 'modules/gaming.js',
    life: 'modules/life.js',
    snippets: 'modules/snippets.js',
    'enterprise-ops': 'modules/enterprise-ops.js',
    'ux-assistant': 'modules/ux-assistant.js'
  };
  const loaded = new Set();
  const inflight = new Map();
  const prefetched = new Set();

  function isAlreadyInDom(src) {
    return Boolean(document.querySelector(`script[src$="${src}"], script[src="./${src}"]`));
  }

  function load(name) {
    const src = MODULE_MAP[name] || name;
    if (loaded.has(src) || isAlreadyInDom(src)) {
      loaded.add(src);
      return Promise.resolve(true);
    }
    if (inflight.has(src)) return inflight.get(src);

    const promise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.defer = true;
      script.onload = () => {
        loaded.add(src);
        inflight.delete(src);
        global.dispatchEvent(new CustomEvent('zen:module-loaded', { detail: { name, src } }));
        resolve(true);
      };
      script.onerror = () => {
        inflight.delete(src);
        reject(new Error(`No se pudo cargar ${src}`));
      };
      document.head.appendChild(script);
    });

    inflight.set(src, promise);
    return promise;
  }

  function prefetch(name) {
    const src = MODULE_MAP[name];
    if (!src || loaded.has(src) || prefetched.has(src) || isAlreadyInDom(src)) return;
    prefetched.add(src);
    const link = document.createElement('link');
    link.rel = 'prefetch';
    link.as = 'script';
    link.href = src;
    document.head.appendChild(link);
  }

  function bindTriggers() {
    const getKey = (el) => el?.dataset?.zenModule || el?.dataset?.view || el?.dataset?.tab || el?.dataset?.section || '';
    document.addEventListener('pointerover', (e) => {
      const key = getKey(e.target.closest('[data-zen-module],[data-view],[data-tab],[data-section]'));
      if (MODULE_MAP[key]) prefetch(key);
    }, { passive: true });
    document.addEventListener('click', (e) => {
      const key = getKey(e.target.closest('[data-zen-module],[data-view],[data-tab],[data-section]'));
      if (MODULE_MAP[key]) load(key).catch(console.error);
    }, true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindTriggers, { once: true });
  } else {
    bindTriggers();
  }

  global.ZenLazy = { load, prefetch, MODULE_MAP };
})(window);