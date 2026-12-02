/* ============================================================
   BROMAR OPS — SHARED UTILITIES
   V1.01 — added notify(msg, type) + warning toast style
   V1.02 — added fetchAll(buildQuery) to page past Supabase's 1,000-row limit
   V1.03 — added saveState/loadState (per-page UI state in localStorage)
   V1.04 — added PO_ACCEPT, uploadPO(sb, jobNumber, file), openPO(sb, path) for job purchase-order files
   Exposed as window.BromarUtils.
   Pages should use these helpers rather than reinventing them.
   ============================================================ */

(function () {
  'use strict';

  /* ── DATE HELPERS ── */
  function parseISO(s) {
    if (!s) return null;
    if (s instanceof Date) return s;
    const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
    if (!m) return new Date(s);
    const [, y, mo, d, h = 0, mi = 0] = m;
    return new Date(+y, +mo - 1, +d, +h, +mi);
  }

  function formatDate(d, opts) {
    opts = opts || {};
    const date = d instanceof Date ? d : parseISO(d);
    if (!date || isNaN(date)) return '';
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const day = date.getDate();
    const mo = months[date.getMonth()];
    const yr = date.getFullYear();
    if (opts.withTime) {
      const h = String(date.getHours()).padStart(2, '0');
      const mi = String(date.getMinutes()).padStart(2, '0');
      return `${day} ${mo} ${yr} ${h}:${mi}`;
    }
    return `${day} ${mo} ${yr}`;
  }

  function toISODate(d) {
    const date = d instanceof Date ? d : parseISO(d);
    if (!date || isNaN(date)) return '';
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
  }

  /* ── FORMATTERS ── */
  function formatCurrency(n, currency) {
    if (n == null || isNaN(n)) return '';
    return new Intl.NumberFormat('en-AU', { style: 'currency', currency: currency || 'AUD' }).format(n);
  }

  function formatNumber(n, decimals) {
    if (n == null || isNaN(n)) return '';
    return Number(n).toLocaleString('en-AU', {
      minimumFractionDigits: decimals || 0,
      maximumFractionDigits: decimals != null ? decimals : 2
    });
  }

  /* ── JSON ── */
  function safeJSON(value, fallback) {
    if (value == null) return fallback !== undefined ? fallback : null;
    if (typeof value !== 'string') return value;
    try { return JSON.parse(value); }
    catch (_) { return fallback !== undefined ? fallback : null; }
  }

  /* ── DOM ── */
  function escHtml(s) {
    if (s == null) return '';
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ── TOAST ── */
  let toastContainer = null;
  function ensureToastContainer() {
    if (toastContainer) return toastContainer;
    toastContainer = document.createElement('div');
    toastContainer.id = 'bromar-toast-container';
    toastContainer.style.cssText = 'position:fixed;top:calc(1rem + env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:9999;display:flex;flex-direction:column;gap:0.5rem;pointer-events:none;';
    document.body.appendChild(toastContainer);
    return toastContainer;
  }

  function showToast(message, type, ms) {
    const container = ensureToastContainer();
    const el = document.createElement('div');
    const bg = {
      success: 'linear-gradient(135deg,#15803d,#22c55e)',
      error:   'linear-gradient(135deg,#dc2626,#ef4444)',
      warning: 'linear-gradient(135deg,#b45309,#f59e0b)',
      info:   'linear-gradient(135deg,#ea580c,#fb923c)'
    }[type || 'info'];
    el.style.cssText = `background:${bg};color:#fff;padding:0.75rem 1.25rem;border-radius:10px;font-family:'Outfit',sans-serif;font-weight:500;font-size:0.9rem;box-shadow:0 8px 24px rgba(0,0,0,0.15);pointer-events:auto;animation:bromar-toast-in 0.3s ease-out;max-width:90vw;`;
    el.textContent = message;
    container.appendChild(el);

    if (!document.getElementById('bromar-toast-css')) {
      const s = document.createElement('style');
      s.id = 'bromar-toast-css';
      s.textContent = `@keyframes bromar-toast-in{from{opacity:0;transform:translateY(-8px);}to{opacity:1;transform:translateY(0);}}@keyframes bromar-toast-out{to{opacity:0;transform:translateY(-8px);}}`;
      document.head.appendChild(s);
    }

    setTimeout(() => {
      el.style.animation = 'bromar-toast-out 0.25s ease-in forwards';
      setTimeout(() => el.remove(), 250);
    }, ms || 3000);
  }

  /* notify(msg, type): user-facing message. type = success | info | warning | error.
     Errors and warnings stay on screen longer so they are not missed. */
  function notify(message, type, ms) {
    type = type || 'info';
    showToast(message, type, ms || (type === 'error' ? 7000 : type === 'warning' ? 5000 : 3000));
  }

  /* ── CONFIRM DIALOG ── */
  function confirmDialog(cfg) {
    cfg = typeof cfg === 'string' ? { message: cfg } : (cfg || {});
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.5);z-index:9999;display:flex;align-items:center;justify-content:center;padding:1rem;';
      overlay.innerHTML = `
        <div style="background:var(--bg-secondary,#fafafa);border:1px solid var(--border,rgba(0,0,0,0.09));border-radius:16px;padding:1.5rem;max-width:400px;width:100%;box-shadow:0 12px 40px rgba(0,0,0,0.25);">
          <h3 style="font-family:'Outfit',sans-serif;font-size:1.1rem;font-weight:700;margin-bottom:0.5rem;color:var(--text-primary,#1a1a1e);">${escHtml(cfg.title || 'Are you sure?')}</h3>
          <p style="font-family:'Outfit',sans-serif;font-size:0.9rem;color:var(--text-secondary,#636369);margin-bottom:1.25rem;line-height:1.5;">${escHtml(cfg.message || '')}</p>
          <div style="display:flex;gap:0.5rem;justify-content:flex-end;">
            <button data-choice="cancel" style="padding:0.6rem 1.2rem;border:1px solid var(--border,rgba(0,0,0,0.09));border-radius:10px;background:transparent;color:var(--text-secondary,#636369);font-family:'Outfit',sans-serif;font-weight:600;font-size:0.9rem;cursor:pointer;">${escHtml(cfg.cancelLabel || 'Cancel')}</button>
            <button data-choice="ok" style="padding:0.6rem 1.2rem;border:none;border-radius:10px;background:${cfg.danger ? 'linear-gradient(135deg,#dc2626,#ef4444)' : 'linear-gradient(135deg,#ea580c,#fb923c)'};color:#fff;font-family:'Outfit',sans-serif;font-weight:600;font-size:0.9rem;cursor:pointer;">${escHtml(cfg.okLabel || 'Confirm')}</button>
          </div>
        </div>
      `;
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) { overlay.remove(); resolve(false); }
      });
      overlay.querySelectorAll('button').forEach((b) => {
        b.addEventListener('click', () => {
          overlay.remove();
          resolve(b.dataset.choice === 'ok');
        });
      });
      document.body.appendChild(overlay);
    });
  }

  /* ── SPINNER OVERLAY ── */
  function showSpinner(message) {
    const el = document.createElement('div');
    el.id = 'bromar-spinner-overlay';
    el.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.4);z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1rem;';
    el.innerHTML = `<div class="spinner"></div>${message ? `<div style="font-family:'Outfit',sans-serif;font-weight:500;color:#fff;">${escHtml(message)}</div>` : ''}`;
    document.body.appendChild(el);
    return el;
  }

  function hideSpinner() {
    document.getElementById('bromar-spinner-overlay')?.remove();
  }

  /* ── SUPABASE HELPER ── */
  async function bromarQuery(label, queryFn) {
    try {
      const { data, error } = await queryFn();
      if (error) {
        console.error(`[${label}] Supabase error:`, error);
        showToast(`Could not load ${label}`, 'error');
        return null;
      }
      return data;
    } catch (err) {
      console.error(`[${label}] fetch failed:`, err);
      showToast(`Network error loading ${label}`, 'error');
      return null;
    }
  }

  /* ── PER-PAGE UI STATE (localStorage) ── */
  const STATE_PREFIX = 'bromar_ops_state_';

  function saveState(page, obj) {
    try { localStorage.setItem(STATE_PREFIX + page, JSON.stringify(obj || {})); }
    catch (_) { /* storage full or blocked — non-critical */ }
  }

  function loadState(page) {
    try {
      const v = JSON.parse(localStorage.getItem(STATE_PREFIX + page));
      return v && typeof v === 'object' ? v : {};
    } catch (_) { return {}; }
  }

  /* Supabase/PostgREST returns at most 1,000 rows per request. fetchAll pages
     through with .range() until a short page comes back.
     buildQuery() must return a NEW query each call, with a stable order, e.g.
       await BromarUtils.fetchAll(() => sb.from('t').select('*').order('created_at').order('id'))
     Returns { data, error } like a normal supabase call. */
  async function fetchAll(buildQuery, pageSize) {
    const size = pageSize || 1000;
    const out = [];
    for (let from = 0; ; from += size) {
      const { data, error } = await buildQuery().range(from, from + size - 1);
      if (error) return { data: null, error };
      out.push(...(data || []));
      if (!data || data.length < size) break;
    }
    return { data: out, error: null };
  }

  /* Job purchase-order files: private bucket 'purchase-orders', path <job_number>/<timestamp>-<filename>.
     uploadPO returns the job_number_register patch (path, name, time, user); caller saves it.
     openPO opens the file via a 60-second signed URL. */
  const PO_ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp,.heic,.eml,.msg,application/pdf,image/*';
  const PO_MAX_BYTES = 20 * 1024 * 1024;
  async function uploadPO(sb, jobNumber, file) {
    if (!file) return null;
    if (file.size > PO_MAX_BYTES) throw new Error('PO file is over 20 MB.');
    const path = `${jobNumber}/${Date.now()}-${file.name.replace(/[^A-Za-z0-9._-]+/g, '_')}`;
    const { error } = await sb.storage.from('purchase-orders').upload(path, file, { contentType: file.type || undefined, upsert: false });
    if (error) throw error;
    let who = null;
    try {
      const emp = window.BromarAuth && await window.BromarAuth.employee();
      const u = window.BromarAuth && window.BromarAuth.user();
      who = (emp && emp.full_name) || (u && u.email) || null;
    } catch (e) {}
    return { po_file_path: path, po_file_name: file.name, po_uploaded_at: new Date().toISOString(), po_uploaded_by: who };
  }
  async function openPO(sb, path) {
    const w = window.open('', '_blank');   // open synchronously so popup blockers allow it
    const { data, error } = await sb.storage.from('purchase-orders').createSignedUrl(path, 60);
    if (error || !data) { if (w) w.close(); throw error || new Error('Could not open PO'); }
    if (w) w.location.href = data.signedUrl; else window.location.href = data.signedUrl;
  }

  window.BromarUtils = {
    version: 'V1.04',
    PO_ACCEPT,
    uploadPO,
    openPO,
    fetchAll,
    saveState,
    loadState,
    parseISO,
    formatDate,
    toISODate,
    formatCurrency,
    formatNumber,
    safeJSON,
    escHtml,
    showToast,
    notify,
    confirmDialog,
    showSpinner,
    hideSpinner,
    bromarQuery
  };
})();
