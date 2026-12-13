/* ==========================================================================
   Sandunga — app.js
   Core toolkit + page modules. Plain JavaScript, no dependencies.
   The same file ships in every role folder; behaviour adapts to
   <body data-role="readonly|admin|superadmin" data-page="...">.
   ========================================================================== */
(function () {
  "use strict";
  const D = window.SANDUNGA_DATA;
  const ROLE = document.body.dataset.role;
  const PAGE = document.body.dataset.page;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const qs = new URLSearchParams(location.search);

  /* ---------- Storage (wrapped: storage can be unavailable) ---------- */
  function mkStore(area, prefix) {
    let ok = true;
    try { const k = "__sandunga_probe"; window[area].setItem(k, "1"); window[area].removeItem(k); } catch (e) { ok = false; }
    const mem = {};
    return {
      ok,
      get(k, d) {
        try { const v = ok ? window[area].getItem(prefix + k) : mem[k]; return v == null ? d : JSON.parse(v); } catch (e) { return d; }
      },
      set(k, v) { const s = JSON.stringify(v); try { if (ok) window[area].setItem(prefix + k, s); else mem[k] = s; } catch (e) { mem[k] = s; } },
      del(k) { try { if (ok) window[area].removeItem(prefix + k); else delete mem[k]; } catch (e) { /* ignore */ } }
    };
  }
  const store = mkStore("localStorage", "sandunga." + ROLE + ".");   // per-role (bookmarks, drafts…)
  const localShared = mkStore("localStorage", "sandunga.shared.");   // local fallback / cache
  const sharedMem = {};
  const sharedPrefix = "sandunga.shared.";
  function pushShared(payload) {
    if (location.protocol === "file:") return;
    try {
      fetch("/api/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true
      }).catch(() => {});
    } catch (e) { /* ignore offline */ }
  }
  const shared = {
    ok: localShared.ok,
    dbConnected: false,
    get(k, d) {
      if (Object.prototype.hasOwnProperty.call(sharedMem, k)) return sharedMem[k];
      return localShared.get(k, d);
    },
    set(k, v) {
      sharedMem[k] = v;
      localShared.set(k, v);
      pushShared({ key: k, value: v, role: ROLE });
    },
    del(k) {
      delete sharedMem[k];
      localShared.del(k);
      pushShared({ deleteKey: k, role: ROLE });
    },
    async syncFromServer() {
      if (location.protocol === "file:") return false;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 2500);
      try {
        const res = await fetch("/api/state", { cache: "no-store", signal: ctrl.signal });
        if (!res.ok) return false;
        const data = await res.json();
        if (!data || !data.ok || !data.connected || !data.state) return false;
        shared.dbConnected = true;
        if (localShared.ok) {
          Object.keys(window.localStorage).forEach((fullKey) => {
            if (fullKey.startsWith(sharedPrefix)) window.localStorage.removeItem(fullKey);
          });
        }
        Object.keys(sharedMem).forEach((k) => delete sharedMem[k]);
        Object.entries(data.state).forEach(([k, v]) => {
          sharedMem[k] = v;
          localShared.set(k, v);
        });
        return true;
      } catch (e) {
        return false;
      } finally {
        clearTimeout(timer);
      }
    },
    async resetDemo() {
      if (location.protocol !== "file:") {
        try { await fetch("/api/state", { method: "DELETE" }); } catch (e) { /* ignore */ }
      }
      Object.keys(sharedMem).forEach((k) => delete sharedMem[k]);
      if (localShared.ok) {
        Object.keys(window.localStorage).forEach((fullKey) => {
          if (fullKey.startsWith("sandunga.")) window.localStorage.removeItem(fullKey);
        });
      }
      location.reload();
    }
  };
  const sess = mkStore("sessionStorage", "sandunga.session.");

  /* ---------- Dates (prototype "today" is fixed so data stays coherent) ---------- */
  const TODAY_ISO = "2026-12-12";
  const parse = (iso) => { const [y, m, d] = String(iso).split("-").map(Number); return new Date(y, (m || 1) - 1, d || 1); };
  const iso = (dt) => dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0") + "-" + String(dt.getDate()).padStart(2, "0");
  const addDays = (isoStr, n) => { const d = parse(isoStr); d.setDate(d.getDate() + n); return iso(d); };
  const addMonths = (isoStr, n) => { const d = parse(isoStr); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); return iso(d); };
  const fmtDate = (isoStr, opts) => isoStr ? parse(isoStr).toLocaleDateString("en-US", opts || { month: "short", day: "2-digit", year: "numeric" }) : "—";
  const dayDiff = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
  const nowTime = () => new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

  function holidays(region) {
    const extra = shared.get("holidays", null);
    const base = extra && extra[region] ? extra[region] : D.config.holidays[region] || D.config.holidays.US;
    return base;
  }
  const isWeekend = (isoStr) => { const g = parse(isoStr).getDay(); return g === 0 || g === 6; };
  const isHoliday = (isoStr, region) => holidays(region).includes(isoStr);
  function nextWorkingDay(isoStr, region) {
    let d = isoStr, n = 0;
    while ((isWeekend(d) || isHoliday(d, region)) && n < 30) { d = addDays(d, 1); n++; }
    return { date: d, shifted: n };
  }

  /* ---------- Money (integer cents → exact precision) ---------- */
  const CUR = { USD: "USD", EUR: "EUR", GBP: "GBP", MXN: "MXN" };
  const money = (cents, cur) => new Intl.NumberFormat("en-US", { style: "currency", currency: CUR[cur] || "USD" }).format((cents || 0) / 100);
  const toCents = (v) => { const n = parseFloat(String(v).replace(/[^0-9.\-]/g, "")); return isNaN(n) ? NaN : Math.round(n * 100); };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (n) => new Intl.NumberFormat("en-US").format(n);

  /* ---------- Config (Super-Admin changes in UC-28 are shared) ---------- */
  function config() {
    const c = JSON.parse(JSON.stringify(D.config));
    const o = shared.get("config", null);
    if (o) Object.assign(c, o, { thresholds: Object.assign({}, c.thresholds, o.thresholds || {}), targets: Object.assign({}, c.targets, o.targets || {}) });
    return c;
  }

  /* ---------- Data access with shared overlays ---------- */
  const user = (id) => D.users.find((u) => u.id === id) || { name: "Unknown", title: "" };
  const me = user(D.credentials[ROLE].userId);
  function plans() {
    const o = shared.get("plans", {});
    const extra = shared.get("newPlans", []);
    return D.plans.map((p) => Object.assign({}, p, o[p.id] || {})).concat(extra.map((p) => Object.assign({}, p, o[p.id] || {})));
  }
  const plan = (id) => plans().find((p) => p.id === id);
  function customers() {
    const extra = shared.get("customers", []);
    const subs = shared.get("subscriptions", {});
    return D.customers.concat(extra).map((c) => Object.assign({}, c, subs[c.id] || {}));
  }
  const cust = (id) => customers().find((c) => c.id === id);
  const inScope = (c) => !!c && (ROLE !== "readonly" || c.owner === me.id);
  const scopedCustomers = () => customers().filter(inScope);
  function contacts() {
    const edits = shared.get("contactEdits", {});
    const extra = shared.get("contacts", []);
    return D.contacts.concat(extra).map((c) => Object.assign({}, c, edits[c.id] || {}));
  }
  function invoices() {
    const st = shared.get("invStatus", {});
    const extra = shared.get("invoices", []);
    return D.invoices.concat(extra).map((i) => Object.assign({}, i, st[i.id] || {}));
  }
  const inv = (id) => invoices().find((i) => i.id === id);
  function invTotals(i) {
    let sub = 0, tax = 0;
    (i.lines || []).forEach((l) => { const line = Math.round(l[1] * l[2]); sub += line; tax += Math.round(line * ((l[3] != null ? l[3] : i.taxRate) || 0) / 100); });
    return { sub, tax, total: sub + tax };
  }
  function withStatus(list, key) {
    const st = shared.get(key, {});
    return list.map((x) => Object.assign({}, x, st[x.id] || {}));
  }
  const exceptions = () => withStatus(D.exceptions.concat(shared.get("exceptions", [])), "exStatus");
  const cancellations = () => withStatus(D.cancellations.concat(shared.get("cancellations", [])), "canStatus");
  const overrides = () => withStatus(D.overrides.concat(shared.get("overrides", [])), "ovrStatus");
  const priceRequests = () => withStatus(D.priceRequests, "prStatus");
  const reviewsOpen = () => { const done = shared.get("reviewsDone", {}); return D.priceReviews.filter((r) => !done[r.customer]); };
  const unmatchedOpen = () => { const res = shared.get("unmatchedResolved", {}); return D.unmatched.filter((t) => !res[t.id] || res[t.id].decision === "pending").map((t) => Object.assign({}, t, res[t.id] ? { note: res[t.id].reason } : {})); };
  function periods() {
    const locks = shared.get("periodLocks", {});
    return D.periods.map((p) => Object.assign({}, p, locks[p.id] || {}));
  }
  const periodOf = (isoStr) => periods().find((p) => p.id === isoStr.slice(0, 7));
  function addTimeline(custId, text, kind) {
    const t = shared.get("timeline", {});
    (t[custId] = t[custId] || []).unshift([fmtDate(TODAY_ISO), text, kind || "info"]);
    shared.set("timeline", t);
  }
  function timeline(custId) {
    const t = shared.get("timeline", {})[custId] || [];
    const base = D.timelines[custId] || [["May 2025", "Registration — customer profile created", "info"]];
    return t.concat(base);
  }
  const pendingEx = () => exceptions().filter((e) => e.status === "Pending Approval" || e.status === "Escalated to Super-Administrator");
  const myLimit = () => (ROLE === "superadmin" ? config().thresholds.super : ROLE === "admin" ? config().thresholds.admin : 0);
  function exLevel(pct) {
    const t = config().thresholds;
    if (pct <= t.admin) return { level: "Administrator", tier: pct <= t.base ? `Within Account Manager limit (≤${t.base}%) — Administrator acknowledgement` : `Administrator Authorization Level (${t.base}% – ${t.admin}% discount range)` };
    if (pct <= t.super) return { level: "Super-Administrator", tier: `Super-Administrator Authorization Level (${t.admin}% – ${t.super}% range)` };
    return { level: "Super-Administrator", tier: `Above ${t.super}% — Super-Administrator with board / override log` };
  }
  function exPct(e) {
    if (e.type === "Free Period / Trial") return 100;
    if (e.type === "Waive Initial Prorated Charge") return 0;
    return e.pct;
  }

  /* ---------- Status badges ---------- */
  const BADGE = {
    "paid": "success", "active": "success", "active / paid": "success", "sent": "info", "issued": "info", "ready to issue": "purple", "draft": "neutral",
    "overdue": "danger", "partially reconciled": "warning", "pending review": "warning", "pending approval": "warning", "pending activation": "info",
    "unpaid": "danger", "trialing": "neutral", "inactive": "neutral", "approved": "success", "rejected": "danger", "locked": "neutral", "open": "info",
    "cancelled": "neutral", "up-to-date": "success", "pending payment": "warning", "partially paid": "warning", "missing data": "danger", "in dispute": "danger",
    "escalated to super-administrator": "purple", "authorized": "success", "pending": "warning", "ready": "success", "replaced": "neutral", "processing": "info",
    "scheduled": "info", "expired": "danger", "awaiting justification": "warning", "completed with errors": "danger", "test": "purple"
  };
  const badge = (text, kind) => `<span class="badge ${kind || BADGE[String(text).toLowerCase()] || "neutral"}">${esc(text)}</span>`;
  const cap = (s) => String(s).replace(/(^|\s|\/)\S/g, (m) => m.toUpperCase());

  /* ---------- Icons used from JS ---------- */
  const ICONS = {
    star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M16 10h.01M8 10h.01"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    file: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><path d="M14 2v6h6M16 13H8M16 17H8"/>',
    check: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/>',
    alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    more: '<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>',
    printer: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
    send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    paperclip: '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
    at: '<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/>',
    bold: '<path d="M6 4h8a4 4 0 0 1 0 8H6zM6 12h9a4 4 0 0 1 0 8H6z"/>',
    italic: '<path d="M19 4h-9M14 20H5M15 4 9 20"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    percent: '<path d="M19 5 5 19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
    userx: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m17 8 5 5M22 8l-5 5"/>',
    repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    arrow: '<path d="M5 12h14M12 5l7 7-7 7"/>',
    eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    eyeoff: '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61M2 2l20 20"/>',
    key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>'
  };
  const ic = (n, s) => `<svg width="${s || 16}" height="${s || 16}" viewBox="0 0 24 24" fill="${n === "star-on" ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n === "star-on" ? "star" : n]}</svg>`;

  /* ---------- Toasts / modals / confirm ---------- */
  function toast(msg, type, ms) {
    const box = $("#toasts"); if (!box) return;
    const t = document.createElement("div");
    t.className = "toast " + (type || "");
    t.setAttribute("role", type === "error" ? "alert" : "status");
    t.innerHTML = `<span>${msg}</span><button aria-label="Dismiss">×</button>`;
    t.querySelector("button").onclick = () => t.remove();
    box.appendChild(t);
    setTimeout(() => t.remove(), ms || (type === "error" ? 7000 : 4500));
  }
  let lastFocus = null;
  function openModal(id) {
    const m = typeof id === "string" ? $("#" + id) : id; if (!m) return;
    lastFocus = document.activeElement;
    m.classList.add("open");
    const f = m.querySelector("input:not([type=hidden]):not([disabled]), textarea, select, button.btn-primary, button");
    if (f) setTimeout(() => f.focus(), 30);
  }
  function closeModal(id) {
    const m = typeof id === "string" ? $("#" + id) : id; if (!m) return;
    m.classList.remove("open");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  document.addEventListener("click", (e) => {
    const c = e.target.closest("[data-close]");
    if (c) { const m = c.closest(".modal-backdrop"); if (m) closeModal(m); }
    if (e.target.classList && e.target.classList.contains("modal-backdrop")) closeModal(e.target);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      $$(".modal-backdrop.open").forEach(closeModal);
      $$(".dropdown.open").forEach((d) => d.classList.remove("open"));
      closeDrawer();
    }
  });
  function confirmDialog(o) {
    return new Promise((resolve) => {
      const m = $("#confirm-modal");
      $("#confirm-title").textContent = o.title || "Confirm";
      $("#confirm-body").innerHTML = o.html || "";
      const ok = $("#confirm-ok"), cancel = $("#confirm-cancel");
      ok.textContent = o.okText || "Confirm";
      ok.className = "btn " + (o.okClass || "btn-primary");
      cancel.textContent = o.cancelText || "Cancel";
      let done = false;
      const finish = (v) => { if (done) return; done = true; obs.disconnect(); closeModal(m); resolve(v); };
      ok.onclick = () => {
        if (o.validate && !o.validate($("#confirm-body"))) return;
        const val = o.collect ? o.collect($("#confirm-body")) : true;
        finish(val);
      };
      const obs = new MutationObserver(() => { if (!m.classList.contains("open")) finish(false); });
      openModal(m);
      obs.observe(m, { attributes: true, attributeFilter: ["class"] });
    });
  }

  /* ---------- Drawer ---------- */
  function openDrawer(id) { const d = $("#" + id); if (!d) return; d.classList.add("open"); const bg = $("#" + id + "-bg"); if (bg) bg.classList.add("open"); setTimeout(() => { const f = d.querySelector("input"); if (f) f.focus(); }, 60); }
  function closeDrawer() { $$(".drawer.open").forEach((d) => { d.classList.remove("open"); const bg = $("#" + d.id + "-bg"); if (bg) bg.classList.remove("open"); }); }
  document.addEventListener("click", (e) => { if (e.target.closest("[data-drawer-close]") || e.target.classList.contains("drawer-backdrop")) closeDrawer(); });

  /* ---------- Dropdowns ---------- */
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-dd-toggle]");
    $$(".dropdown.open").forEach((d) => { if (!t || d !== t.closest(".dropdown")) d.classList.remove("open"); });
    if (t) { e.preventDefault(); t.closest(".dropdown").classList.toggle("open"); }
    else if (!e.target.closest(".menu")) $$(".dropdown.open").forEach((d) => d.classList.remove("open"));
  });

  /* ---------- Tabs ([data-tabs] with data-tab → panel id) ---------- */
  function initTabs(root) {
    $$("[data-tabs]", root).forEach((bar) => {
      bar.addEventListener("click", (e) => {
        const b = e.target.closest("[data-tab]"); if (!b) return;
        $$("[data-tab]", bar).forEach((x) => x.classList.toggle("active", x === b));
        $$("[data-tab]", bar).forEach((x) => { const p = document.getElementById(x.dataset.tab); if (p) p.classList.toggle("active", x === b); });
        bar.dispatchEvent(new CustomEvent("tabchange", { detail: b.dataset.tab }));
      });
    });
  }

  /* ---------- Forms ---------- */
  function setInvalid(el, bad, msg) {
    if (!el) return !bad;
    el.classList.toggle("is-invalid", !!bad);
    const f = el.closest(".field");
    if (f) {
      f.classList.toggle("invalid", !!bad);
      const em = f.querySelector(".error-msg");
      if (em && msg) em.textContent = msg;
    }
    if (bad) el.setAttribute("aria-invalid", "true"); else el.removeAttribute("aria-invalid");
    return !bad;
  }
  const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim());
  function validateRequired(form) {
    let ok = true, first = null;
    $$("[required]", form).forEach((el) => {
      let bad = !String(el.value || "").trim();
      if (!bad && el.type === "email") bad = !emailOk(el.value);
      if (!setInvalid(el, bad)) { ok = false; first = first || el; }
    });
    if (first) first.focus();
    return ok;
  }
  document.addEventListener("input", (e) => { if (e.target.classList && e.target.classList.contains("is-invalid")) setInvalid(e.target, false); });
  function initCounters() {
    $$("textarea[data-counter]").forEach((ta) => {
      const c = document.createElement("div"); c.className = "counter";
      const f = ta.closest(".field") || ta.parentNode;
      f.appendChild(c);
      const upd = () => { c.textContent = ta.value.length + " / " + (ta.maxLength > 0 ? ta.maxLength : "∞") + " characters"; };
      ta.addEventListener("input", upd); upd();
    });
  }
  function initGates() {
    $$("[data-gates]").forEach((cb) => {
      const upd = () => $$(cb.dataset.gates).forEach((b) => { b.disabled = !cb.checked; });
      cb.addEventListener("change", upd); upd();
    });
  }
  function debounce(fn, ms) { let t; return function () { clearTimeout(t); const a = arguments; t = setTimeout(() => fn.apply(null, a), ms || 300); }; }

  /* ---------- File upload with simulated malware scan (NFR-5.5) ---------- */
  const DANGEROUS = /\.(exe|bat|cmd|com|scr|js|vbs|ps1|msi|jar|sh|dll|docm|xlsm)$/i;
  function initDropzone(zone, input, list, opts) {
    opts = opts || {};
    const files = opts.initial ? opts.initial.slice() : [];
    const render = () => {
      list.innerHTML = files.map((f, i) => `<div class="file-row">${ic("file")}<span class="name">${esc(f.name)} <span class="muted">(${f.size})</span></span>
        ${f.state === "scanning" ? '<span class="badge info"><span class="spinner" style="width:11px;height:11px"></span> Scanning…</span>' : '<span class="badge success">Scanned / Clean</span>'}
        <button type="button" class="icon-btn" data-rm="${i}" aria-label="Remove file" style="width:30px;height:30px">${ic("trash")}</button></div>`).join("");
      if (opts.onChange) opts.onChange(files);
    };
    list.addEventListener("click", (e) => { const b = e.target.closest("[data-rm]"); if (b) { files.splice(+b.dataset.rm, 1); render(); } });
    const add = (fl) => {
      Array.from(fl).forEach((f) => {
        if (DANGEROUS.test(f.name)) { toast(`<strong>${esc(f.name)}</strong> was rejected without being opened: potentially dangerous file type (NFR-5.5).`, "error"); return; }
        if (opts.accept && !opts.accept.test(f.name)) { toast(`<strong>${esc(f.name)}</strong>: only ${opts.acceptLabel} files are allowed.`, "error"); return; }
        if (f.size > 10 * 1024 * 1024) { toast(`<strong>${esc(f.name)}</strong> exceeds the 10 MB limit.`, "error"); return; }
        const item = { name: f.name, size: (f.size / 1024 / 1024 >= 1 ? (f.size / 1024 / 1024).toFixed(1) + " MB" : Math.max(1, Math.round(f.size / 1024)) + " KB"), state: "scanning" };
        files.push(item); render();
        setTimeout(() => { item.state = "clean"; render(); }, 900);
      });
    };
    zone.addEventListener("click", () => input.click());
    zone.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } });
    input.addEventListener("change", () => { add(input.files); input.value = ""; });
    zone.addEventListener("dragover", (e) => { e.preventDefault(); zone.classList.add("drag"); });
    zone.addEventListener("dragleave", () => zone.classList.remove("drag"));
    zone.addEventListener("drop", (e) => { e.preventDefault(); zone.classList.remove("drag"); add(e.dataTransfer.files); });
    render();
    return files;
  }

  /* ---------- Downloads ---------- */
  function download(name, content, mime) {
    const blob = new Blob(["﻿" + content], { type: (mime || "text/csv") + ";charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  const csv = (rows) => rows.map((r) => r.map((v) => { const s = String(v == null ? "" : v); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(",")).join("\r\n");

  function invoicePaperHTML(i, opts) {
    opts = opts || {};
    const c = cust(i.customer) || {};
    const t = invTotals(i);
    const bc = contacts().find((x) => x.customer === c.id && x.primaryBilling && x.active);
    const rows = (i.lines || []).map((l) => `<div class="line"><span>${esc(l[0])}${l[1] > 1 ? " × " + l[1] : ""}</span><span class="num">${money(Math.round(l[1] * l[2]), c.currency)}</span></div>`).join("");
    return `${opts.tag ? `<div class="paper-tag">${esc(opts.tag)}</div>` : ""}
      <div class="row" style="flex-wrap:nowrap"><svg width="34" height="34" viewBox="0 0 40 40"><rect width="40" height="40" rx="10" fill="#1d3a5f"/><path d="M8 15c4-5 8-5 12 0s8 5 12 0M8 22c4-5 8-5 12 0s8 5 12 0M8 29c4-5 8-5 12 0s8 5 12 0" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg><div><strong style="font-size:1.15rem">Sandunga</strong><div class="small" style="color:#64748b">Subscription Management &amp; Invoicing</div></div></div><hr>
      <div><strong>Invoice Ref:</strong><br>${esc(opts.ref || i.id)}<br><span class="small">Date: ${fmtDate(i.issue)} | Due: ${fmtDate(i.due)}</span></div><hr>
      <div class="grid grid-2" style="gap:12px"><div><strong>Bill To:</strong><br>${esc(c.legal || c.name)}<br>${esc(c.address || "")}<br>${esc(c.city || "")}</div>
      <div><strong>Tax ID:</strong><br>${esc(c.taxId || "— missing —")}<br><strong>Contact:</strong><br>${bc ? esc(bc.name) + "<br>(" + esc(bc.email) + ")" : "— no active billing contact —"}</div></div><hr>
      <strong>Line Items</strong>${rows}
      <div class="totals"><div class="line"><span>Subtotal:</span><span class="num">${money(t.sub, c.currency)}</span></div><div class="line"><span>Tax:</span><span class="num">${money(t.tax, c.currency)}</span></div><div class="line grand"><span>Total:</span><span class="num">${money(t.total, c.currency)}</span></div></div>`;
  }
  function printInvoice(i) {
    const w = window.open("", "_blank");
    if (!w) { toast("Your browser blocked the PDF window. Allow pop-ups for this page and try again.", "warning"); return; }
    w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(i.id)}</title><link rel="stylesheet" href="css/styles.css"><style>body{background:#fff;padding:30px}.paper{box-shadow:none;max-width:760px;margin:auto}</style></head><body><div class="paper">${invoicePaperHTML(i)}</div><p class="foot-note center">Use “Save as PDF” in the print dialog. Special characters are preserved (UTF-8, NFR-2.6).</p><script>setTimeout(function(){window.print()},300)<\/script></body></html>`);
    w.document.close();
  }

  window.S = { D, ROLE, PAGE, $, $$, qs, store, shared, sess, TODAY_ISO, parse, iso, addDays, addMonths, fmtDate, dayDiff, nowTime, holidays, isWeekend, isHoliday,
    nextWorkingDay, money, toCents, esc, num, config, user, me, plans, plan, customers, cust, inScope, scopedCustomers, contacts, invoices, inv, invTotals,
    exceptions, cancellations, overrides, priceRequests, reviewsOpen, unmatchedOpen, periods, periodOf, addTimeline, timeline, pendingEx, myLimit, exLevel, exPct,
    badge, cap, ic, toast, openModal, closeModal, confirmDialog, openDrawer, closeDrawer, initTabs, setInvalid, emailOk, validateRequired, initCounters, initGates,
    debounce, initDropzone, download, csv, invoicePaperHTML, printInvoice, pages: {} };
})();

/* ---------- App shell: auth guard, navigation, notifications, session timeout ---------- */
(function () {
  "use strict";
  const S = window.S;
  const { $, $$, ROLE, PAGE, store, shared, sess, toast, esc } = S;

  const SESSION_KEY = ROLE;
  function getSession() { return sess.get(SESSION_KEY, null) || S.store.get("persistentSession", null); }
  function clearSession() { sess.del(SESSION_KEY); S.store.del("persistentSession"); }
  S.getSession = getSession;
  S.logout = function (reason) { clearSession(); location.href = "index.html?" + (reason || "logout=1"); };

  S.initShell = function () {
    if (PAGE === "login") return;
    // Auth guard (UC-01): no session → back to login. Skipped only if browser storage is unavailable.
    if (sess.ok && !getSession()) {
      location.replace("index.html?next=" + encodeURIComponent(location.pathname.split("/").pop() + location.search));
      return false;
    }
    // Active nav link
    const here = location.pathname.split("/").pop() || "dashboard.html";
    const type = new URLSearchParams(location.search).get("type");
    const key = here + (here === "dashboard.html" && type ? "?type=" + type : "");
    $$(".nav-link").forEach((a) => { if (a.dataset.nav === key) a.classList.add("active"); });
    const alias = { "customer.html": "dashboard.html?type=companies", "invoice.html": "dashboard.html?type=invoices", "approval-exception.html": "approvals.html", "anonymize.html": "dashboard.html?type=companies", "override.html": "override.html" };
    if (!$(".nav-link.active") && alias[here]) $$(".nav-link").forEach((a) => { if (a.dataset.nav === alias[here]) a.classList.add("active"); });

    // Mobile nav
    const mt = $("#menu-toggle");
    if (mt) mt.onclick = () => document.body.classList.toggle("nav-open");

    // Queue counters in sidebar
    const counts = {
      approvals: S.pendingEx().filter((e) => ROLE === "superadmin" || S.exPct(e) <= S.myLimit()).length + S.cancellations().filter((c) => c.status === "Pending Review").length,
      reviews: S.reviewsOpen().length,
      unmatched: S.unmatchedOpen().length,
      cancellations: S.cancellations().filter((c) => c.status === "Pending Review").length,
      pricereq: S.priceRequests().filter((p) => !p.status || p.status === "Pending").length,
      overrides: S.overrides().filter((o) => o.status === "Pending").length
    };
    $$("[data-count]").forEach((el) => { const n = counts[el.dataset.count] || 0; el.textContent = n; el.style.display = n ? "" : "none"; });

    // Notifications
    const read = store.get("notifRead", false);
    const list = S.D.notifications[ROLE] || [];
    const cnt = $("#notif-count");
    if (cnt) { cnt.textContent = list.length; cnt.style.display = read ? "none" : ""; }
    const menu = $("#notif-menu");
    if (menu) {
      menu.innerHTML = `<div class="menu-head row between"><strong style="color:var(--text)">Notifications</strong><button class="btn btn-sm btn-ghost" id="notif-read" style="width:auto">Mark all read</button></div>` +
        list.map((n) => `<a class="notif-item" href="${n[1]}">${esc(n[0])}<div class="when">${esc(n[2])}</div></a>`).join("");
      $("#notif-read").onclick = (e) => { e.stopPropagation(); store.set("notifRead", true); cnt.style.display = "none"; };
    }
    $$("[data-logout]").forEach((b) => (b.onclick = () => S.logout()));
    const help = $("[data-help]");
    if (help) help.onclick = (e) => { e.preventDefault(); toast("Each screen is tagged with the use case it implements (e.g. <strong>UC-03</strong>). Hover over disabled actions to see why they are unavailable for your role.", "", 7000); };
    const gs = $("#global-search");
    if (gs) gs.onsubmit = (e) => { e.preventDefault(); const q = gs.q.value.trim(); location.href = "dashboard.html?q=" + encodeURIComponent(q); };

    // Inactivity timeout (FR-7.5.1)
    const timeoutMs = S.config().sessionTimeoutMin * 60000;
    let last = Date.now(), warned = false;
    ["click", "keydown", "mousemove", "scroll", "touchstart"].forEach((ev) => document.addEventListener(ev, () => { last = Date.now(); warned = false; }, { passive: true }));
    setInterval(() => {
      const idle = Date.now() - last;
      if (idle > timeoutMs) S.logout("expired=1");
      else if (!warned && idle > timeoutMs - 60000) { warned = true; toast("You'll be logged out in 1 minute due to inactivity. Move the mouse or press a key to stay signed in.", "warning", 15000); }
    }, 15000);
    return true;
  };

  /* ---------- UC-01 Log in ---------- */
  S.pages.login = function () {
    const cfg = S.config();
    $$("[data-cfg=timeout]").forEach((e) => (e.textContent = cfg.sessionTimeoutMin));
    $$("[data-cfg=lockout]").forEach((e) => (e.textContent = cfg.lockoutMin));
    $$("[data-cfg=attempts]").forEach((e) => (e.textContent = cfg.maxFailedLogins));
    const p = new URLSearchParams(location.search);
    const info = (t) => { $("#login-info-text").innerHTML = t; $("#login-info").classList.remove("hidden"); };
    if (p.get("expired")) info(`Your session ended after ${cfg.sessionTimeoutMin} minutes of inactivity. Please log in again.`);
    if (p.get("logout")) info("You have been logged out securely.");
    if (getSession()) { location.replace(p.get("next") || "dashboard.html"); return; }

    const form = $("#login-form"), email = $("#email"), pw = $("#password"), err = $("#login-error"), btn = $("#login-btn");
    const showErr = (t) => { $("#login-error-text").innerHTML = t; err.classList.remove("hidden"); };
    $("#toggle-pw").onclick = () => { const show = pw.type === "password"; pw.type = show ? "text" : "password"; $("#toggle-pw").innerHTML = S.ic(show ? "eye" : "eyeoff"); $("#toggle-pw").setAttribute("aria-label", show ? "Hide password" : "Show password"); };
    $("#fill-demo").onclick = () => { email.value = S.D.credentials[ROLE].email; pw.value = S.D.demoPassword; email.dispatchEvent(new Event("input")); };
    $("#forgot").onclick = (e) => { e.preventDefault(); toast("If an account exists for that email, a password reset link has been sent."); };
    $("#sso-btn").onclick = () => toast("Corporate SSO is not configured in this prototype. Use your corporate email and password.", "warning");

    let timer = null;
    function lockInfo(addr) { const l = shared.get("loginLocks", {})[addr.toLowerCase()]; return l || { fails: 0, until: 0 }; }
    function setLock(addr, v) { const all = shared.get("loginLocks", {}); all[addr.toLowerCase()] = v; shared.set("loginLocks", all); }
    function countdown(addr) {
      clearInterval(timer);
      const tick = () => {
        const l = lockInfo(addr), left = l.until - Date.now();
        if (left <= 0) { clearInterval(timer); err.classList.add("hidden"); btn.disabled = false; return; }
        const m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
        showErr(`Too many failed attempts. This account is temporarily blocked. Try again in <strong>${m}:${String(s).padStart(2, "0")}</strong>.`);
        btn.disabled = true;
      };
      tick(); timer = setInterval(tick, 1000);
    }

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      err.classList.add("hidden");
      const okE = S.setInvalid(email, !S.emailOk(email.value));
      const okP = S.setInvalid(pw, !pw.value);
      if (!okE || !okP) { (okE ? pw : email).focus(); return; }
      const addr = email.value.trim().toLowerCase();
      const l = lockInfo(addr);
      if (l.until > Date.now()) { countdown(addr); return; }
      btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Verifying…';

      const u = S.D.users.find((x) => x.email === addr);
      if (u && !u.active) {
        btn.disabled = false; btn.innerHTML = "Log in to Dashboard " + S.ic("arrow");
        showErr("This account is not active. Contact your administrator.");
        return;
      }

      const cred = S.D.credentials[ROLE];
      let authenticated = false;
      if (addr === cred.email) {
        if (shared.dbConnected && location.protocol !== "file:") {
          try {
            const res = await fetch("/api/domain?action=authenticate", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ email: addr, password: pw.value })
            });
            if (res.ok) {
              const data = await res.json();
              authenticated = Boolean(data && data.authenticated);
            } else {
              authenticated = pw.value === S.D.demoPassword;
            }
          } catch (errAuth) {
            authenticated = pw.value === S.D.demoPassword;
          }
        } else {
          authenticated = pw.value === S.D.demoPassword;
        }
      }

      btn.disabled = false; btn.innerHTML = "Log in to Dashboard " + S.ic("arrow");
      if (authenticated) {
        setLock(addr, { fails: 0, until: 0 });
        const s = { user: cred.userId, at: Date.now() };
        sess.set(ROLE, s);
        if ($("#remember").checked) S.store.set("persistentSession", s);
        const prefs = (function () { try { return JSON.parse(localStorage.getItem("sandunga.prefs." + ROLE) || "{}"); } catch (x) { return {}; } })();
        location.href = p.get("next") || prefs.view || "dashboard.html";
        return;
      }
      const fails = (l.until && l.until <= Date.now() ? 0 : l.fails) + 1;
      if (fails >= cfg.maxFailedLogins) { setLock(addr, { fails: 0, until: Date.now() + cfg.lockoutMin * 60000 }); countdown(addr); }
      else { setLock(addr, { fails, until: 0 }); showErr("Incorrect email or password."); pw.value = ""; pw.focus(); }
    });
  };
})();

/* ---------- Pages available to every role ---------- */
(function () {
  "use strict";
  const S = window.S;
  const { $, $$, ROLE, qs, store, shared, esc, money, badge, ic, toast, fmtDate, me } = S;
  const isAdmin = ROLE !== "readonly";

  function pushRecent(kind, id, label) {
    const r = store.get("recent", null) || defaultRecent();
    const next = [{ kind, id, label }].concat(r.filter((x) => x.id !== id)).slice(0, 6);
    store.set("recent", next);
  }
  function defaultRecent() {
    return ROLE === "readonly"
      ? [{ kind: "company", id: "CUST-4102", label: "Apex Logistics Inc." }, { kind: "invoice", id: "INV-2026-5210", label: "Invoice INV-2026-5210" }, { kind: "contact", id: "C-301", label: "Contact: Marcus Chen" }]
      : [{ kind: "company", id: "CUST-4102", label: "Apex Logistics Inc." }, { kind: "contact", id: "C-101", label: "Contact: Sarah Jenkins" }, { kind: "invoice", id: "INV-2026-5122", label: "Invoice INV-2026-5122" }, { kind: "company", id: "CUST-6104", label: "Zenith Tech" }];
  }
  const recLink = (r) => r.kind === "invoice" ? "invoice.html?id=" + r.id : r.kind === "company" ? "customer.html?id=" + r.id : "customer.html?id=" + ((S.contacts().find((c) => c.id === r.id) || {}).customer || "") + "&tab=contacts";
  const recIcon = (k) => ic(k === "invoice" ? "file" : k === "company" ? "building" : "user");
  S.pushRecent = pushRecent;
  function bookmarks() { return store.get("bookmarks", ROLE === "readonly" ? ["CUST-8942", "INV-2026-4892", "CUST-3211"] : ["CUST-8942", "CUST-3390", "INV-2026-4892", "CUST-6104"]); }
  function toggleBookmark(id) { const b = bookmarks(); const i = b.indexOf(id); if (i >= 0) b.splice(i, 1); else b.unshift(id); store.set("bookmarks", b); return i < 0; }
  S.bookmarks = bookmarks; S.toggleBookmark = toggleBookmark;

  /* ========== UC-03 Dashboard & search ========== */
  S.pages.dashboard = function () {
    const h = new Date().getHours();
    $("#greeting").textContent = (h < 12 ? "Good morning" : h < 19 ? "Good afternoon" : "Good evening") + ", " + me.name.split(" ")[0];
    const custs = S.scopedCustomers();
    const ids = new Set(custs.map((c) => c.id));
    const invs = S.invoices().filter((i) => ids.has(i.customer));
    const cons = S.contacts().filter((c) => ids.has(c.customer));
    const unpaid = invs.filter((i) => ["sent", "overdue", "partially reconciled", "issued"].includes(i.status));
    const overdue = invs.filter((i) => i.status === "overdue");

    if (ROLE === "readonly") {
      $("#k-accounts").textContent = custs.length;
      $("#k-outstanding").textContent = money(unpaid.reduce((a, i) => a + S.invTotals(i).total, 0));
      $("#k-outstanding-meta").textContent = unpaid.length + " open invoices";
      $("#k-overdue").textContent = overdue.length;
      const mine = S.exceptions().filter((e) => e.by === me.id && /Pending|Escalated/.test(e.status)).length + S.cancellations().filter((c) => c.by === me.id && c.status === "Pending Review").length;
      $("#k-requests").textContent = mine;
    } else {
      $("#k-arr").textContent = "$14,280,400";
      $("#k-mrr").textContent = "$1.19M"; $("#k-out").textContent = "$142,500"; $("#k-over").textContent = "$34,800";
      const parts = [["Commercial exceptions", S.pendingEx().length], ["Unmatched payments", S.unmatchedOpen().length], ["Price reviews", S.reviewsOpen().length], ["Cancellations", S.cancellations().filter((c) => c.status === "Pending Review").length], ["Billing failures", 2]];
      if (ROLE === "superadmin") parts.push(["Overrides", S.overrides().filter((o) => o.status === "Pending").length]);
      $("#k-pending").textContent = parts.reduce((a, p) => a + p[1], 0);
      $("#k-pending-meta").textContent = parts.filter((p) => p[1]).map((p) => p[0] + " (" + p[1] + ")").join(" · ");
    }

    // Needs attention (FR-6.2)
    const items = [];
    if (ROLE === "readonly") {
      overdue.forEach((i) => items.push(["danger", `${i.id} is overdue (${S.cust(i.customer).name})`, "invoice.html?id=" + i.id]));
      items.push(["info", "@Sarah Chen mentioned you on INV-2026-4892", "invoice.html?id=INV-2026-4892"]);
      S.exceptions().filter((e) => e.by === me.id && /Pending|Escalated/.test(e.status)).forEach((e) => items.push(["warning", `Your exception ${e.id} is ${e.status.toLowerCase()}`, "customer.html?id=" + e.customer]));
    } else {
      S.pendingEx().forEach((e) => items.push(["warning", `Exception ${e.id} · ${S.cust(e.customer).name} (${S.exPct(e)}%)`, "approval-exception.html?id=" + e.id]));
      if (S.unmatchedOpen().length) items.push(["danger", S.unmatchedOpen().length + " unmatched bank transactions", "unmatched.html"]);
      if (S.reviewsOpen().length) items.push(["warning", S.reviewsOpen().length + " prices flagged for review", "price-review.html"]);
      S.cancellations().filter((c) => c.status === "Pending Review").forEach((c) => items.push(["danger", `Cancellation request · ${S.cust(c.customer).name}`, "cancellation-process.html?id=" + c.id]));
      items.push(["danger", "Nova Labs Ltd is missing a verified tax ID", "customer.html?id=CUST-2401"]);
      if (ROLE === "superadmin") {
        S.overrides().filter((o) => o.status === "Pending").forEach((o) => items.push(["warning", `Override ${o.id} for ${o.period}`, "override.html?id=" + o.id]));
        S.priceRequests().filter((p) => !p.status || p.status === "Pending").forEach((p) => items.push(["warning", `Non-standard price ${p.id}`, "price-request.html?id=" + p.id]));
      }
    }
    $("#attn-count").textContent = items.length;
    const dot = { danger: "var(--danger)", warning: "var(--warning)", info: "var(--accent)" };
    setTimeout(() => {
      $("#attention-list").innerHTML = items.length ? items.slice(0, 7).map((x) => `<a class="queue-item" href="${x[2]}" style="color:var(--text);text-decoration:none"><span style="width:8px;height:8px;border-radius:50%;background:${dot[x[0]]};flex:none"></span><span class="grow small">${esc(x[1])}</span>${ic("arrow", 14)}</a>`).join("") : '<div class="empty-state small">Nothing needs your attention right now.</div>';
    }, 300);

    function renderSide() {
      const bm = bookmarks().map((id) => id.startsWith("INV") ? S.inv(id) && { kind: "invoice", id, label: "Invoice " + id, ok: ids.has(S.inv(id).customer) } : S.cust(id) && { kind: "company", id, label: S.cust(id).name, ok: S.inScope(S.cust(id)) }).filter((x) => x && x.ok);
      $("#bookmark-list").innerHTML = bm.length ? bm.map((r) => `<a class="queue-item" href="${recLink(r)}" style="color:var(--text);text-decoration:none"><span style="color:#e3a008">${ic("star-on", 15)}</span><span class="grow small">${esc(r.label)}</span></a>`).join("") : '<div class="empty-state small">Star a record to bookmark it.</div>';
      const rec = (store.get("recent", null) || defaultRecent()).filter((r) => r.kind !== "company" || S.inScope(S.cust(r.id))).filter((r) => r.kind !== "invoice" || (S.inv(r.id) && ids.has(S.inv(r.id).customer))).filter((r) => r.kind !== "contact" || cons.some((c) => c.id === r.id));
      $("#recent-list").innerHTML = rec.length ? rec.map((r) => `<a class="queue-item" href="${recLink(r)}" style="color:var(--text);text-decoration:none"><span class="muted">${recIcon(r.kind)}</span><span class="grow small">${esc(r.label)}</span></a>`).join("") : '<div class="empty-state small">No recently viewed records.</div>';
    }
    renderSide();

    // Directory
    const records = [];
    custs.forEach((c) => records.push({ kind: "companies", id: c.id, name: c.name, sub: "Company · " + c.sector, status: c.status, metric: money(c.price * 12) + " / yr", owner: S.user(c.owner).name, activity: c.lastActivity, href: "customer.html?id=" + c.id, sector: c.sector }));
    cons.forEach((c) => records.push({ kind: "contacts", id: c.id, name: c.name, sub: "Contact · " + S.cust(c.customer).name, status: c.active ? "Active" : "Inactive", metric: c.email, owner: S.user(S.cust(c.customer).owner).name, activity: "—", href: "customer.html?id=" + c.customer + "&tab=contacts" }));
    invs.forEach((i) => records.push({ kind: "invoices", id: i.id, name: i.id, sub: "Invoice · " + S.cust(i.customer).name, status: S.cap(i.status), rawStatus: i.status, type: i.type, issue: i.issue, due: i.due, metric: money(S.invTotals(i).total, S.cust(i.customer).currency), owner: i.type === "Recurring" ? "Billing Auto" : S.user(S.cust(i.customer).owner).name, activity: fmtDate(i.issue), href: "invoice.html?id=" + i.id }));
    const count = (k) => k === "all" ? records.length : records.filter((r) => r.kind === k).length;
    $$("[data-tcount]").forEach((e) => (e.textContent = "(" + count(e.dataset.tcount) + ")"));

    const prefs = (function () { try { return JSON.parse(localStorage.getItem("sandunga.prefs." + ROLE) || "{}"); } catch (e) { return {}; } })();
    let type = ["companies", "contacts", "invoices"].includes(qs.get("type")) ? qs.get("type") : "all";
    let page = 1;
    const f = { q: qs.get("q") || "" };
    if (type === "invoices" && prefs.filters) { if (prefs.filters.includes("overdue")) f.status = "overdue"; else if (prefs.filters.includes("unpaid")) f.status = "unpaid"; if (prefs.filters.includes("month")) f.issueFrom = "2026-12-01"; }
    const sectors = Array.from(new Set(custs.map((c) => c.sector))).sort();
    function filterBar() {
      let h = `<div class="input-icon" style="min-width:220px;flex:1;max-width:320px"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg><input type="search" data-f="q" placeholder="${type === "contacts" ? "Filter by contact name…" : "Search by name or ID…"}" value="${esc(f.q)}" aria-label="Search"></div>`;
      if (type === "companies") {
        h += `<select data-f="sector" style="width:auto" aria-label="Business domain / sector"><option value="">Sector: All</option>${sectors.map((s) => `<option ${f.sector === s ? "selected" : ""}>${esc(s)}</option>`).join("")}</select>`;
        h += `<select data-f="status" style="width:auto" aria-label="Status"><option value="">Status: All</option>${["Active", "Trialing", "Pending Activation", "Cancelled"].map((s) => `<option ${f.status === s ? "selected" : ""}>${s}</option>`).join("")}</select>`;
      } else if (type === "invoices") {
        h += `<select data-f="status" style="width:auto" aria-label="Invoice status"><option value="">Status: All</option><option value="unpaid" ${f.status === "unpaid" ? "selected" : ""}>Unpaid / Pending</option>${["draft", "ready to issue", "issued", "sent", "overdue", "paid", "partially reconciled"].map((s) => `<option value="${s}" ${f.status === s ? "selected" : ""}>${S.cap(s)}</option>`).join("")}</select>`;
        h += `<select data-f="itype" style="width:auto" aria-label="Type"><option value="">Type: All</option><option ${f.itype === "Recurring" ? "selected" : ""}>Recurring</option><option value="One-off" ${f.itype === "One-off" ? "selected" : ""}>One-off</option></select>`;
        h += `<label class="small" style="margin:0">Issued</label><input type="date" data-f="issueFrom" value="${f.issueFrom || ""}" style="width:auto" aria-label="Issued from"><span class="muted">–</span><input type="date" data-f="issueTo" value="${f.issueTo || ""}" style="width:auto" aria-label="Issued to">`;
        h += `<label class="small" style="margin:0">Due</label><input type="date" data-f="dueFrom" value="${f.dueFrom || ""}" style="width:auto" aria-label="Due from"><span class="muted">–</span><input type="date" data-f="dueTo" value="${f.dueTo || ""}" style="width:auto" aria-label="Due to">`;
      } else if (type === "all") {
        h += `<select data-f="status" style="width:auto" aria-label="Status"><option value="">Status: All</option>${["Active", "Overdue", "Paid", "Sent", "Inactive"].map((s) => `<option ${f.status === s ? "selected" : ""}>${s}</option>`).join("")}</select>`;
      }
      h += `<button class="btn btn-sm" id="clear-filters">Clear Filters</button>`;
      $("#dir-filters").innerHTML = h;
      $$("[data-f]").forEach((el) => el.addEventListener("input", () => { f[el.dataset.f] = el.value; page = 1; renderTable(); }));
      $("#clear-filters").onclick = () => { Object.keys(f).forEach((k) => (f[k] = "")); page = 1; filterBar(); renderTable(); };
    }
    function filtered() {
      return records.filter((r) => {
        if (type !== "all" && r.kind !== type) return false;
        if (f.q) { const q = f.q.toLowerCase(); if (!(r.name + " " + r.id + " " + r.sub + " " + r.metric).toLowerCase().includes(q)) return false; }
        if (f.sector && r.sector !== f.sector) return false;
        if (f.status) {
          if (type === "invoices") { if (f.status === "unpaid" ? !["sent", "overdue", "partially reconciled", "issued"].includes(r.rawStatus) : r.rawStatus !== f.status) return false; }
          else if (r.status.toLowerCase() !== f.status.toLowerCase()) return false;
        }
        if (f.itype && r.type !== f.itype) return false;
        if (f.issueFrom && (!r.issue || r.issue < f.issueFrom)) return false;
        if (f.issueTo && (!r.issue || r.issue > f.issueTo)) return false;
        if (f.dueFrom && (!r.due || r.due < f.dueFrom)) return false;
        if (f.dueTo && (!r.due || r.due > f.dueTo)) return false;
        return true;
      });
    }
    function renderTable() {
      const rows = filtered();
      const per = +$("#dir-per").value;
      const pages = Math.max(1, Math.ceil(rows.length / per));
      page = Math.min(page, pages);
      const slice = rows.slice((page - 1) * per, page * per);
      const bm = bookmarks();
      $("#dir-table thead").innerHTML = `<tr><th style="width:40px"><span class="sr-only">Bookmark</span>${ic("star", 14)}</th><th>Record Name &amp; Type</th><th>Status</th><th>${type === "contacts" ? "Email" : type === "invoices" ? "Amount" : "Primary Metric / Value"}</th>${type === "invoices" ? "<th>Due</th>" : ""}<th>Owner / Assigned</th><th>Last Activity</th><th></th></tr>`;
      $("#dir-table tbody").innerHTML = slice.length ? slice.map((r) => {
        const on = bm.includes(r.id), canStar = r.kind !== "contacts";
        return `<tr><td>${canStar ? `<button class="star-btn ${on ? "on" : ""}" data-star="${r.id}" aria-label="${on ? "Remove bookmark" : "Bookmark"}" aria-pressed="${on}">${ic(on ? "star-on" : "star")}</button>` : ""}</td>
          <td><div class="row" style="flex-wrap:nowrap;gap:9px"><span class="muted">${recIcon(r.kind === "companies" ? "company" : r.kind === "contacts" ? "contact" : "invoice")}</span><span><a href="${r.href}" style="color:var(--text);font-weight:600">${esc(r.name)}</a><span class="sub">${esc(r.sub)}</span></span></div></td>
          <td>${badge(r.status)}</td><td class="num">${esc(r.metric)}</td>${type === "invoices" ? `<td>${fmtDate(r.due)}</td>` : ""}<td>${esc(r.owner)}</td><td class="muted">${esc(r.activity)}</td>
          <td class="right"><a class="btn btn-sm" href="${r.href}">View Details</a></td></tr>`;
      }).join("") : `<tr><td colspan="8"><div class="empty-state"><h3>No records match these filters</h3><p>Try clearing or relaxing the filters.</p><button class="btn btn-sm" id="empty-clear">Clear filters</button></div></td></tr>`;
      const ec = $("#empty-clear"); if (ec) ec.onclick = () => $("#clear-filters").click();
      $("#dir-showing").textContent = rows.length ? `Showing ${(page - 1) * per + 1}–${Math.min(page * per, rows.length)} of ${rows.length} records` : "0 records";
      let pg = `<button ${page === 1 ? "disabled" : ""} data-pg="${page - 1}" aria-label="Previous page">‹</button>`;
      for (let i = 1; i <= pages; i++) pg += `<button class="${i === page ? "active" : ""}" data-pg="${i}">${i}</button>`;
      pg += `<button ${page === pages ? "disabled" : ""} data-pg="${page + 1}" aria-label="Next page">›</button>`;
      $("#dir-pager").innerHTML = pg;
    }
    $("#dir-pager").addEventListener("click", (e) => { const b = e.target.closest("[data-pg]"); if (b && !b.disabled) { page = +b.dataset.pg; renderTable(); } });
    $("#dir-per").onchange = () => { page = 1; renderTable(); };
    $("#dir-table").addEventListener("click", (e) => {
      const b = e.target.closest("[data-star]"); if (!b) return;
      const on = toggleBookmark(b.dataset.star);
      toast(on ? "Added to bookmarks" : "Removed from bookmarks");
      renderTable(); renderSide();
    });
    $("#dir-tabs").addEventListener("click", (e) => {
      const t = e.target.closest("[data-type]"); if (!t) return;
      type = t.dataset.type; page = 1;
      ["status", "sector", "itype", "issueFrom", "issueTo", "dueFrom", "dueTo"].forEach((k) => (f[k] = ""));
      $$("#dir-tabs .tab").forEach((x) => x.classList.toggle("active", x === t));
      history.replaceState(null, "", type === "all" ? "dashboard.html" : "dashboard.html?type=" + type);
      filterBar(); renderTable();
    });
    $$("#dir-tabs .tab").forEach((x) => x.classList.toggle("active", x.dataset.type === type));
    const ex = $("#export-csv");
    if (ex) ex.onclick = () => {
      const rows = filtered();
      S.download("sandunga-records-" + type + ".csv", S.csv([["ID", "Name", "Type", "Status", "Metric", "Owner"]].concat(rows.map((r) => [r.id, r.name, r.kind, r.status, r.metric, r.owner]))));
      toast(`Exported ${rows.length} records (filters and requesting user logged, FR-6.4.1).`, "success");
    };
    filterBar();
    // Progressive loading indicator (NFR-1.4)
    $("#dir-table tbody").innerHTML = Array.from({ length: 4 }).map(() => '<tr><td colspan="8"><div class="skeleton"></div></td></tr>').join("");
    setTimeout(renderTable, 350);
    if (qs.get("type") || qs.get("q")) setTimeout(() => $("#directory").scrollIntoView({ behavior: "smooth" }), 400);
  };

  /* ========== UC-03 step 8 · Company detail + UC-06 contacts ========== */
  function accessDenied(root, what) {
    root.innerHTML = `<div class="access-denied"><div class="icon">${ic("lock", 28)}</div><h2>Access denied</h2><p class="text-2 mt-sm">You don't have permission to view this ${what}. The attempt has been recorded (FR-6.8, NFR-5.6).</p><a class="btn mt" href="dashboard.html">Back to dashboard</a></div>`;
    const log = shared.get("accessLog", []); log.unshift({ user: me.id, what, url: location.search, at: Date.now() }); shared.set("accessLog", log.slice(0, 50));
  }
  S.accessDenied = accessDenied;

  S.pages.customer = function () {
    const root = $("#customer-root");
    const id = qs.get("id") || (S.scopedCustomers()[0] || {}).id;
    const c = S.cust(id);
    if (!c) { root.innerHTML = '<div class="empty-state"><h3>Customer not found</h3><a class="btn" href="dashboard.html?type=companies">Back to customers</a></div>'; return; }
    if (!S.inScope(c)) { accessDenied(root, "customer"); return; }
    pushRecent("company", c.id, c.name);
    const p = S.plan(c.plan) || {};
    const tab = qs.get("tab") || "overview";
    const bmOn = bookmarks().includes(c.id);
    const pendingCan = S.cancellations().find((x) => x.customer === c.id && x.status === "Pending Review");
    const actions = `<button class="btn ${bmOn ? "" : ""}" id="c-star" aria-pressed="${bmOn}"><span style="color:${bmOn ? "#e3a008" : "inherit"}">${ic(bmOn ? "star-on" : "star")}</span> ${bmOn ? "Bookmarked" : "Bookmark"}</button>
      <a class="btn" href="propose-exception.html?customer=${c.id}">${ic("percent")} Propose Exception</a>
      ${pendingCan ? `<span class="badge warning lg" title="${pendingCan.id}">Cancellation pending review</span>` : `<a class="btn" href="request-cancellation.html?customer=${c.id}">${ic("userx")} Request Cancellation</a>`}
      ${isAdmin ? `<div class="dropdown"><button class="btn btn-primary" data-dd-toggle>Actions ${ic("more")}</button><div class="menu"><a href="subscription-setup.html?customer=${c.id}">${ic("repeat")} Set up / modify subscription</a><a href="invoice-new.html?customer=${c.id}">${ic("file")} New ad-hoc invoice</a><button data-add-contact>${ic("plus")} Add contact</button></div></div>` : ""}`;
    root.innerHTML = `
      <nav class="breadcrumbs"><a href="dashboard.html?type=companies">Customers</a><span class="sep">/</span><span class="current">${esc(c.name)}</span></nav>
      <div class="page-head"><div class="titles"><h1>${esc(c.name)} ${badge(c.status)}</h1>
        <div class="row mt-sm gap-sm"><span class="chip">ID: ${c.id}</span><span class="chip">Tax ID: ${c.taxId ? esc(c.taxId) : '<span class="danger-text">missing</span>'}</span><span class="chip">Plan: ${esc(p.name || "—")}</span><span class="chip">Standing: ${esc(c.standing)}</span>${c.flagged ? badge("Pending Review") : ""}</div></div>
        <div class="page-actions">${actions}</div></div>
      ${!isAdmin ? `<div class="readonly-banner">${ic("eye")}<span>Read-only view. You can comment on invoices, propose commercial exceptions and request cancellation for your assigned accounts.</span></div>` : ""}
      <div class="card"><div class="tabs" data-tabs id="c-tabs">
        <button class="tab" data-tab="t-overview">Overview</button><button class="tab" data-tab="t-sub">Subscription</button><button class="tab" data-tab="t-inv">Invoices</button><button class="tab" data-tab="t-contacts"><span>Contacts (<span id="c-ccount"></span>)</span></button><button class="tab" data-tab="t-timeline">History &amp; Timeline</button></div>
        <div class="card-body">
          <div class="tab-panel" id="t-overview"><div class="split even" style="gap:28px"><dl class="kv">
            <dt>Commercial name</dt><dd>${esc(c.name)}</dd><dt>Trading name</dt><dd>${esc(c.trading)}</dd><dt>Legal name</dt><dd>${esc(c.legal)}</dd>
            <dt>NIF / Tax ID</dt><dd>${c.taxId ? esc(c.taxId) + (c.taxVerified ? " " + badge("Verified", "success") : "") : '<span class="danger-text">Missing — recurring billing blocked (FR-2.9)</span>'}</dd>
            <dt>Tax address</dt><dd>${esc(c.address)}<span class="sub">${esc(c.city)}</span></dd><dt>Country</dt><dd>${esc(c.country)}</dd><dt>Working currency</dt><dd>${esc(c.currency)}</dd></dl>
            <dl class="kv"><dt>Account owner</dt><dd>${esc(S.user(c.owner).name)}</dd><dt>Account standing</dt><dd>${badge(c.standing)}</dd><dt>Outstanding balance</dt><dd class="num">${money(c.balance, c.currency)}</dd>
            <dt>Annual value</dt><dd class="num">${money(c.price * 12, c.currency)}</dd><dt>Tags</dt><dd>${(c.tags || []).map((t) => `<span class="chip">${esc(t)}</span>`).join(" ")}</dd><dt>Business calendar</dt><dd>${c.calendar === "EU" ? "Europe (EU)" : "North America (US)"}</dd></dl></div></div>
          <div class="tab-panel" id="t-sub"><dl class="kv" style="max-width:640px"><dt>Plan</dt><dd>${esc(p.name || "—")} <span class="sub">${esc(p.id || "")}</span></dd><dt>Current price</dt><dd class="num">${money(c.price, c.currency)} / month <span class="sub">Standard ${money(p.price || 0)} · range ${money(p.min || 0)} – ${money(p.max || 0)}</span></dd>
            <dt>Status</dt><dd>${badge(c.status)}</dd><dt>Billing anchor</dt><dd>${esc(c.anchor)}</dd><dt>Payment terms</dt><dd>${esc(c.terms)}</dd>
            <dt>Active exceptions</dt><dd>${S.exceptions().filter((e) => e.customer === c.id).map((e) => `${esc(e.id)} · ${esc(e.type)} ${e.type.includes("Discount") ? e.pct + "%" : ""} ${badge(e.status)}`).join("<br>") || "None"}</dd></dl>
            <div class="row mt"><a class="btn" href="propose-exception.html?customer=${c.id}">${ic("percent")} Propose commercial exception</a>${isAdmin ? `<a class="btn btn-primary" href="subscription-setup.html?customer=${c.id}">Modify subscription</a>` : ""}</div></div>
          <div class="tab-panel" id="t-inv"><div class="table-wrap bordered"><table class="table"><thead><tr><th>Invoice</th><th>Type</th><th>Issued</th><th>Due</th><th>Status</th><th class="right">Total</th></tr></thead><tbody>
            ${S.invoices().filter((i) => i.customer === c.id).map((i) => `<tr><td><a href="invoice.html?id=${i.id}">${i.id}</a></td><td>${i.type}</td><td>${fmtDate(i.issue)}</td><td>${fmtDate(i.due)}</td><td>${badge(S.cap(i.status))}</td><td class="right num">${money(S.invTotals(i).total, c.currency)}</td></tr>`).join("") || '<tr><td colspan="6" class="muted">No invoices yet.</td></tr>'}</tbody></table></div></div>
          <div class="tab-panel" id="t-contacts"><div id="contacts-area"></div></div>
          <div class="tab-panel" id="t-timeline"><p class="small muted">Chronological lifecycle events for this company (FR-6.7.2).</p><ul class="timeline mt">${S.timeline(c.id).map((e) => `<li class="${e[2]}"><div class="when">${esc(e[0])}</div><div class="what">${esc(e[1])}</div></li>`).join("")}</ul></div>
        </div></div>`;
    S.initTabs(root);
    const map = { overview: "t-overview", subscription: "t-sub", invoices: "t-inv", contacts: "t-contacts", timeline: "t-timeline" };
    const btn = $(`[data-tab="${map[tab] || "t-overview"}"]`); if (btn) btn.click();
    $("#c-star").onclick = () => { const on = toggleBookmark(c.id); toast(on ? "Added to bookmarks" : "Removed from bookmarks"); S.pages.customer(); };
    renderContacts(c);
    const add = $("[data-add-contact]"); if (add) add.onclick = () => { $("#c-tabs [data-tab=t-contacts]").click(); openContact(c, null); };
  };

  function renderContacts(c) {
    const list = S.contacts().filter((x) => x.customer === c.id);
    $("#c-ccount").textContent = list.length;
    const area = $("#contacts-area");
    area.innerHTML = `<div class="row between mb"><div><h3>Manage Customer Contacts</h3><p class="small muted" style="margin:0">${isAdmin ? "Add, edit or deactivate contacts. " : ""}At least one active billing contact is required to sustain recurring invoicing (FR-1.6).</p></div>${isAdmin ? `<button class="btn btn-primary" id="add-contact">${ic("plus")} Add New Contact</button>` : ""}</div>
      ${!list.some((x) => x.primaryBilling && x.active) ? `<div class="alert danger mb">${ic("alert")}<span>No active billing contact. Recurring invoicing for this customer is blocked until one is assigned.</span></div>` : ""}
      <div class="table-wrap bordered"><table class="table"><thead><tr><th>Name / Email</th><th>Role &amp; Department</th><th>Status</th><th>Historical Invoices</th><th>Permissions / Consent</th>${isAdmin ? '<th class="right">Actions</th>' : ""}</tr></thead><tbody>
      ${list.map((x) => `<tr><td><div class="row" style="flex-wrap:nowrap"><span class="avatar">${esc(x.name.split(/[\s_]+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase())}</span><span><strong>${esc(x.name)}</strong><span class="sub">${esc(x.email || "—")}</span>${x.primaryBilling ? '<span class="badge info" style="margin-top:3px">Primary Billing</span>' : ""}</span></div></td>
        <td>${esc(x.role)}</td><td>${x.anonymized ? badge("Anonymized", "neutral") : badge(x.active ? "Active" : "Inactive")}</td><td>${x.invoices} invoices linked${x.invoices ? '<span class="sub">audit preserved</span>' : ""}</td><td class="small">${esc(x.consent)}</td>
        ${isAdmin ? `<td class="right nowrap">${x.anonymized ? '<span class="muted small">Erased</span>' : `<button class="btn btn-sm" data-edit="${x.id}">${ic("edit")} Edit</button>
          <div class="dropdown"><button class="btn btn-sm" data-dd-toggle>Options ${ic("more")}</button><div class="menu">${x.active ? `<button data-deact="${x.id}">Mark inactive</button>` : `<button data-react="${x.id}">Reactivate</button>`}<a href="anonymize.html?contact=${x.id}" class="danger">Request data erasure / anonymize</a></div></div>`}</td>` : ""}</tr>`).join("")}
      </tbody></table></div>`;
    if (!isAdmin) return;
    $("#add-contact").onclick = () => openContact(c, null);
    area.onclick = (e) => {
      const ed = e.target.closest("[data-edit]"), de = e.target.closest("[data-deact]"), re = e.target.closest("[data-react]");
      if (ed) openContact(c, S.contacts().find((x) => x.id === ed.dataset.edit));
      if (de) {
        const x = S.contacts().find((k) => k.id === de.dataset.deact);
        if (onlyBilling(c, x)) { toast(`<strong>Blocked:</strong> ${esc(x.name)} is the only active billing contact of an active customer. Assign another billing contact first (FR-1.6).`, "error"); return; }
        S.confirmDialog({ title: "Mark contact inactive?", html: `<p>${esc(x.name)} will no longer receive notices. Historical invoices stay linked to this contact (FR-1.3.2).</p>`, okText: "Mark inactive" }).then((ok) => {
          if (!ok) return; saveContact(x.id, { active: false }); S.addTimeline(c.id, `Contact ${x.name} marked inactive by ${me.name}`); toast("Contact marked inactive.", "success"); renderContacts(c);
        });
      }
      if (re) { const x = S.contacts().find((k) => k.id === re.dataset.react); saveContact(x.id, { active: true }); S.addTimeline(c.id, `Contact ${x.name} reactivated`); toast("Contact reactivated.", "success"); renderContacts(c); }
    };
  }
  function onlyBilling(c, x) {
    if (!x.primaryBilling || !x.active || c.status === "Cancelled") return false;
    return !S.contacts().some((k) => k.customer === c.id && k.id !== x.id && k.primaryBilling && k.active);
  }
  function saveContact(id, patch) {
    const ex = shared.get("contacts", []);
    const i = ex.findIndex((k) => k.id === id);
    if (i >= 0) { Object.assign(ex[i], patch); shared.set("contacts", ex); return; }
    const ed = shared.get("contactEdits", {}); ed[id] = Object.assign(ed[id] || {}, patch); shared.set("contactEdits", ed);
  }
  function openContact(c, x) {
    $("#contact-drawer-title").textContent = x ? "Edit Contact: " + x.name : "Add New Contact";
    $("#cf-name").value = x ? x.name : ""; $("#cf-email").value = x ? x.email : ""; $("#cf-phone").value = x ? x.phone : "";
    $("#cf-role").value = x ? x.role : "Billing & Accounts Payable";
    $("#cf-primary").checked = x ? x.primaryBilling : false; $("#cf-active").checked = x ? x.active : true;
    $("#cf-marketing").checked = false; $("#cf-consent-wrap").classList.add("hidden"); $("#cf-consent").value = "";
    $("#cf-warning").classList.toggle("hidden", !(x && onlyBilling(c, x)));
    $("#cf-erasure").onclick = (e) => { e.preventDefault(); if (x) location.href = "anonymize.html?contact=" + x.id; else toast("Save the contact first.", "warning"); };
    $("#cf-marketing").onchange = () => $("#cf-consent-wrap").classList.toggle("hidden", !$("#cf-marketing").checked);
    $$("#contact-form .is-invalid").forEach((el) => S.setInvalid(el, false));
    $("#cf-save").onclick = () => {
      if (!S.validateRequired($("#contact-form"))) return;
      if ($("#cf-marketing").checked && !$("#cf-consent").value.trim()) { S.setInvalid($("#cf-consent"), true); return; }
      const patch = { name: $("#cf-name").value.trim(), email: $("#cf-email").value.trim(), phone: $("#cf-phone").value.trim(), role: $("#cf-role").value, primaryBilling: $("#cf-primary").checked, active: $("#cf-active").checked };
      if (x && onlyBilling(c, x) && (!patch.primaryBilling || !patch.active)) { toast("<strong>Blocked:</strong> assign another active billing contact before changing or deactivating this one (FR-1.6).", "error"); return; }
      if (x) { saveContact(x.id, patch); S.addTimeline(c.id, `Contact ${patch.name} updated by ${me.name}`); }
      else {
        const list = shared.get("contacts", []);
        list.push(Object.assign({ id: "C-N" + Date.now().toString().slice(-5), customer: c.id, invoices: 0, consent: $("#cf-marketing").checked ? "Marketing (consent " + $("#cf-consent").value + ")" : "Billing Notices", title: "" }, patch));
        shared.set("contacts", list); S.addTimeline(c.id, `Contact ${patch.name} added by ${me.name}`);
      }
      S.closeDrawer(); toast("Contact changes saved and recorded in the customer timeline.", "success"); renderContacts(c);
    };
    S.openDrawer("contact-drawer");
  }

  /* ========== UC-04 View invoice & comments ========== */
  S.pages.invoice = function () {
    const root = $("#invoice-root");
    const i = S.inv(qs.get("id") || "INV-2026-4892");
    if (!i) { root.innerHTML = '<div class="empty-state"><h3>Invoice not found</h3><a class="btn" href="dashboard.html?type=invoices">Back to invoices</a></div>'; return; }
    const c = S.cust(i.customer);
    if (!S.inScope(c)) { accessDenied(root, "invoice"); return; }
    pushRecent("invoice", i.id, "Invoice " + i.id);
    const t = S.invTotals(i);
    const editable = ["draft", "ready to issue"].includes(i.status);
    const bc = S.contacts().find((x) => x.customer === c.id && x.primaryBilling && x.active);
    const adminActions = isAdmin ? `
      ${["sent", "overdue", "partially reconciled"].includes(i.status) ? `<button class="btn" id="i-remind">${ic("mail")} Send Reminder</button>` : ""}
      ${editable ? `<a class="btn" href="invoice-new.html?id=${i.id}">${ic("edit")} Edit Invoice</a><a class="btn btn-primary" href="invoice-issue.html?id=${i.id}">${ic("send")} Issue &amp; Send</a>` : `<button class="btn" disabled title="Issued invoices can never be edited or deleted (FR-2.3.2)">${ic("lock")} Edit Invoice</button>`}` : "";
    root.innerHTML = `
      <nav class="breadcrumbs"><a href="dashboard.html?type=invoices">Invoices</a><span class="sep">/</span><span class="current">${i.id}</span></nav>
      <div class="page-head"><div class="titles"><h1>Invoice ${i.id} ${badge(S.cap(i.status))} <span class="uc-tag">UC-04</span></h1><p class="subtitle">Subscription: ${esc(i.subscription)} &nbsp;·&nbsp; Billing period: ${esc(i.period)}</p></div>
        <div class="page-actions"><button class="btn" id="i-pdf">${ic("download")} Download PDF</button>${adminActions}</div></div>
      <div class="split">
        <div class="stack">
          <div class="card"><div class="card-head"><h3>Invoice Summary</h3></div><div class="card-body"><div class="facts"><div><div class="label">Invoice date</div><div class="val">${fmtDate(i.issue)}</div></div><div><div class="label">Due date</div><div class="val">${fmtDate(i.due)}</div></div><div><div class="label">Payment method</div><div class="val">${esc(i.payment)}</div></div><div><div class="label">Type</div><div class="val">${esc(i.type)}</div></div></div></div></div>
          <div class="card"><div class="card-head"><h3>Customer Details</h3></div><div class="card-body"><div class="facts"><div><div class="label">Customer</div><div class="val"><a href="customer.html?id=${c.id}">${esc(c.name)}</a></div></div><div><div class="label">Billing address</div><div class="val" style="font-weight:400">${esc(c.address)}<br>${esc(c.city)}</div></div><div><div class="label">Contact</div><div class="val" style="font-weight:400">${bc ? esc(bc.email) : '<span class="danger-text">No active billing contact</span>'}</div></div></div></div></div>
          <div class="card"><div class="card-head"><h3>Line Items</h3></div><div class="card-body">
            <div class="table-wrap bordered"><table class="table compact"><thead><tr><th>Item &amp; Description</th><th class="right">Qty</th><th class="right">Unit Price</th><th class="right">Amount</th></tr></thead><tbody>
              ${i.lines.map((l) => `<tr><td>${esc(l[0])}</td><td class="right">${l[1]}</td><td class="right num">${money(l[2], c.currency)}</td><td class="right num">${money(Math.round(l[1] * l[2]), c.currency)}</td></tr>`).join("")}</tbody></table></div>
            <div class="row between mt" style="align-items:flex-start"><div class="row"><button class="btn btn-primary btn-sm" id="i-pdf2">${ic("download")} Download PDF</button><button class="btn btn-ghost btn-sm" id="i-print">${ic("printer")} Print</button></div>
            <div class="totals" style="min-width:260px"><div class="line"><span class="muted">Subtotal</span><span class="num">${money(t.sub, c.currency)}</span></div><div class="line"><span class="muted">Tax (VAT ${i.taxRate}%)</span><span class="num">${money(t.tax, c.currency)}</span></div><div class="line grand"><span>${i.status === "paid" ? "Total Paid" : "Total Due"}</span><span class="num">${money(t.total, c.currency)}</span></div></div></div>
            ${i.attachments && i.attachments.length ? `<h3 class="section-title mt">Attachments</h3>${i.attachments.map((a) => `<div class="file-row">${ic("paperclip")}<span class="name">${esc(a)}</span></div>`).join("")}` : ""}
          </div></div>
        </div>
        <div class="card" style="position:sticky;top:76px"><div class="card-head"><h3>${ic("user")} Internal Collaboration</h3></div>
          <div class="tabs" data-tabs><button class="tab active" data-tab="i-comments"><span><span id="i-ccount"></span> Comments</span></button><button class="tab" data-tab="i-activity">Activity Log</button></div>
          <div class="card-body">
            <div class="tab-panel active" id="i-comments"><div id="i-thread" style="max-height:420px;overflow:auto"></div>
              <div class="composer mt" id="i-composer"><div class="mention-list" id="i-mentions" role="listbox"></div>
                <textarea id="i-text" placeholder="Write a comment… use @ to mention teammates" aria-label="Comment"></textarea>
                <div class="composer-bar"><button class="icon-btn" type="button" data-fmt="**" aria-label="Bold" style="width:30px;height:30px">${ic("bold", 14)}</button><button class="icon-btn" type="button" data-fmt="_" aria-label="Italic" style="width:30px;height:30px">${ic("italic", 14)}</button><button class="icon-btn" type="button" id="i-attach" aria-label="Attach file" style="width:30px;height:30px">${ic("paperclip", 14)}</button><button class="icon-btn" type="button" id="i-at" aria-label="Mention" style="width:30px;height:30px">${ic("at", 14)}</button><span style="flex:1"></span><button class="btn btn-primary btn-sm" id="i-post">Post Comment</button></div></div>
              <div class="error-msg" id="i-err" style="display:none"></div></div>
            <div class="tab-panel" id="i-activity"><ul class="timeline">
              <li class="info"><div class="when">${fmtDate(i.issue)}</div><div class="what">Invoice created (${i.type === "Recurring" ? "recurring billing run" : "ad-hoc by Administrator"})</div></li>
              ${["issued", "sent", "overdue", "paid", "partially reconciled"].includes(i.status) ? `<li class="info"><div class="when">${fmtDate(i.issue)}</div><div class="what">Issued, PDF generated and sent to billing contact</div></li>` : ""}
              ${i.status === "overdue" ? `<li class="danger"><div class="when">${fmtDate(S.addDays(i.due, 1))}</div><div class="what">Marked overdue — periodic reminders active</div></li>` : ""}
              ${i.status === "paid" ? `<li class="success"><div class="when">${fmtDate(S.addDays(i.issue, 5))}</div><div class="what">Payment reconciled — reminders cancelled</div></li>` : ""}
              ${i.status === "partially reconciled" ? `<li class="warning"><div class="when">${fmtDate(S.TODAY_ISO)}</div><div class="what">Partial payment matched — balance outstanding</div></li>` : ""}</ul></div>
          </div></div>
      </div>`;
    S.initTabs(root);
    ["#i-pdf", "#i-pdf2", "#i-print"].forEach((s) => ($(s).onclick = () => S.printInvoice(i)));
    const rm = $("#i-remind"); if (rm) rm.onclick = () => toast(`Reminder queued for ${bc ? esc(bc.email) : "billing contact"} via the Notification Gateway (UC-23).`, "success");
    $("#i-attach").onclick = () => toast("Attachments on comments are not part of this prototype.", "warning");
    setupComments(i);
  };

  function setupComments(i) {
    const thread = $("#i-thread"), ta = $("#i-text"), list = $("#i-mentions"), err = $("#i-err");
    const all = () => (S.D.comments[i.id] || []).concat((shared.get("comments", {})[i.id]) || []);
    const fmt = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/_(.+?)_/g, "<em>$1</em>").replace(/@([A-Z][a-z]+ [A-Z][a-z]+)/g, '<span class="mention">@$1</span>');
    function render() {
      const cs = all();
      $("#i-ccount").textContent = cs.length;
      thread.innerHTML = cs.length ? cs.map((c) => { const u = S.user(c.by); return `<div class="comment"><span class="avatar sm">${u.name.split(" ").map((w) => w[0]).join("")}</span><div class="body"><div class="row" style="flex-wrap:nowrap"><span class="who">${esc(u.name)} <span class="muted" style="font-weight:400">(${esc(u.title)})</span></span><span class="when">${esc(c.when)}</span></div><div class="text">${fmt(c.text)}</div></div></div>`; }).join("") : '<p class="muted small">No comments yet. Start the conversation — mention a teammate with @.</p>';
      thread.scrollTop = thread.scrollHeight;
    }
    render();
    const people = S.D.users.filter((u) => u.id !== me.id);
    let active = 0, matches = [];
    function tokenBefore() { const v = ta.value.slice(0, ta.selectionStart); const m = v.match(/@([A-Za-z]*(?: [A-Za-z]*)?)$/); return m ? m : null; }
    function showList() {
      const m = tokenBefore(); if (!m) { list.classList.remove("open"); return; }
      const q = m[1].toLowerCase();
      matches = people.filter((u) => u.active && u.name.toLowerCase().startsWith(q)).slice(0, 6);
      if (!matches.length) { list.classList.remove("open"); return; }
      active = 0;
      list.innerHTML = '<div class="small muted" style="padding:4px 10px">@mention autocomplete</div>' + matches.map((u, k) => `<button type="button" role="option" data-u="${k}" class="${k === 0 ? "active" : ""}">@${esc(u.name)} <span class="muted">(${esc(u.title)})</span></button>`).join("");
      list.classList.add("open");
    }
    function pick(k) {
      const m = tokenBefore(); if (!m) return;
      const u = matches[k]; const pos = ta.selectionStart - m[0].length;
      ta.value = ta.value.slice(0, pos) + "@" + u.name + " " + ta.value.slice(ta.selectionStart);
      ta.selectionStart = ta.selectionEnd = pos + u.name.length + 2; list.classList.remove("open"); ta.focus();
    }
    ta.addEventListener("input", () => { err.style.display = "none"; ta.closest(".composer").style.borderColor = ""; showList(); });
    ta.addEventListener("keydown", (e) => {
      if (!list.classList.contains("open")) { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) post(); return; }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); active = (active + (e.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length; $$("button", list).forEach((b, k) => b.classList.toggle("active", k === active)); }
      else if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); pick(active); }
      else if (e.key === "Escape") list.classList.remove("open");
    });
    list.addEventListener("mousedown", (e) => { const b = e.target.closest("[data-u]"); if (b) { e.preventDefault(); pick(+b.dataset.u); } });
    $("#i-at").onclick = () => { const p = ta.selectionStart; ta.value = ta.value.slice(0, p) + "@" + ta.value.slice(p); ta.selectionStart = ta.selectionEnd = p + 1; ta.focus(); showList(); };
    $$("[data-fmt]").forEach((b) => (b.onclick = () => { const m = b.dataset.fmt, s = ta.selectionStart, e = ta.selectionEnd; ta.value = ta.value.slice(0, s) + m + (ta.value.slice(s, e) || "text") + m + ta.value.slice(e); ta.focus(); }));
    function fail(msg) { err.innerHTML = msg; err.style.display = "block"; ta.closest(".composer").style.borderColor = "var(--danger)"; }
    function post() {
      const text = ta.value.trim();
      if (!text) { fail("A comment can't be empty."); return; }
      const mentioned = Array.from(text.matchAll(/@([A-Z][a-z]+ [A-Z][a-z]+)/g)).map((m) => m[1]);
      const bad = mentioned.filter((n) => { const u = S.D.users.find((x) => x.name === n); return !u || !u.active; });
      if (bad.length) { fail("Can't notify " + bad.map((n) => `<span class="mention">@${esc(n)}</span>`).join(", ") + " — user doesn't exist or is inactive. Correct the mention to continue."); return; }
      const all2 = shared.get("comments", {}); (all2[i.id] = all2[i.id] || []).push({ by: me.id, when: "Just now", text }); shared.set("comments", all2);
      ta.value = ""; render();
      toast(mentioned.length ? `Comment posted · ${mentioned.length} user${mentioned.length > 1 ? "s" : ""} notified (${mentioned.map(esc).join(", ")})` : "Comment posted.", "success");
    }
    $("#i-post").onclick = post;
  }

  /* ========== UC-02 Preferences ========== */
  S.pages.preferences = function () {
    const KEY = "sandunga.prefs." + ROLE;
    const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; } };
    const defaults = { lang: "en-US", theme: "light", fontSize: 14, contrast: false, view: "dashboard.html", filters: [], notif: ["toast", "banner"] };
    let saved = Object.assign({}, defaults, read());
    $("#profile-email").textContent = S.D.credentials[ROLE].email;
    $$("[data-pref-section]").forEach((b) => (b.onclick = () => { $$("[data-pref-section]").forEach((x) => x.classList.toggle("active", x === b)); $$("[data-pref-panel]").forEach((p) => p.classList.toggle("hidden", p.dataset.prefPanel !== b.dataset.prefSection)); }));
    function fill(p) {
      $("#p-lang").value = p.lang; $$("[name=p-theme]").forEach((r) => (r.checked = r.value === p.theme));
      $$("[name=p-font]").forEach((r) => (r.checked = +r.value === +p.fontSize)); $("#p-contrast").checked = !!p.contrast;
      $("#p-view").value = p.view; $$("[name=p-filter]").forEach((c) => (c.checked = p.filters.includes(c.value)));
      $$("[name=p-notif]").forEach((c) => (c.checked = p.notif.includes(c.value)));
    }
    function collect() {
      return { lang: $("#p-lang").value, theme: ($("[name=p-theme]:checked") || {}).value || "light", fontSize: +(($("[name=p-font]:checked") || {}).value || 14), contrast: $("#p-contrast").checked,
        view: $("#p-view").value, filters: $$("[name=p-filter]:checked").map((c) => c.value), notif: $$("[name=p-notif]:checked").map((c) => c.value) };
    }
    function apply(p) {
      const r = document.documentElement;
      let t = p.theme; if (t === "system") t = window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
      r.setAttribute("data-theme", t); if (p.contrast) r.setAttribute("data-contrast", "high"); else r.removeAttribute("data-contrast");
      r.style.fontSize = p.fontSize + "px";
    }
    fill(saved);
    const form = $("#prefs-form");
    form.addEventListener("change", () => { apply(collect()); $("#prefs-dirty").classList.toggle("hidden", JSON.stringify(collect()) === JSON.stringify(saved)); });
    $("#prefs-cancel").onclick = () => { fill(saved); apply(saved); $("#prefs-dirty").classList.add("hidden"); toast("Changes discarded — previous preferences kept."); };
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const p = collect();
      if (![12, 14, 16, 18].includes(p.fontSize)) { toast("Unsupported font size.", "error"); return; }
      if (p.filters.includes("unpaid") && p.filters.includes("overdue")) { toast("Choose either “Unpaid / Pending” or “Overdue only”, not both.", "error"); return; }
      try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (x) { toast("Couldn't save preferences in this browser — your previous preferences remain in force.", "error"); return; }
      saved = p; apply(p); $("#prefs-dirty").classList.add("hidden");
      toast("Preferences saved and applied. Global system configuration is unchanged (FR-6.9).", "success");
    });
  };

  /* ========== shared: customer context selector ========== */
  function ctxCustomer(onChange) {
    const sel = $("#ctx-customer");
    const list = S.scopedCustomers().filter((c) => c.status !== "Cancelled");
    const want = qs.get("customer");
    sel.innerHTML = list.map((c) => `<option value="${c.id}">${esc(c.name)} (${c.id})</option>`).join("");
    if (want) {
      if (!S.inScope(S.cust(want))) { accessDenied($("#main .container"), "customer"); return null; }
      sel.value = want;
    }
    sel.onchange = () => { history.replaceState(null, "", location.pathname.split("/").pop() + "?customer=" + sel.value); onChange(S.cust(sel.value)); };
    onChange(S.cust(sel.value));
    return sel;
  }
  S.ctxCustomer = ctxCustomer;

  /* ========== UC-09 Propose commercial exception ========== */
  S.pages["propose-exception"] = function () {
    let c = null;
    const form = $("#pe-form");
    const pct = $("#pe-pct"), amt = $("#pe-amt"), dur = $("#pe-duration"), start = $("#pe-start"), end = $("#pe-end"), just = $("#pe-just");
    const type = () => $("[name=pe-type]:checked").value;
    function setHead() {
      $("#pe-head").innerHTML = `<nav class="breadcrumbs"><a href="dashboard.html?type=companies">Customers</a><span class="sep">/</span><a href="customer.html?id=${c.id}">${esc(c.name)}</a><span class="sep">/</span><a href="customer.html?id=${c.id}&tab=subscription">Subscription</a><span class="sep">/</span><span class="current">Propose Commercial Exception</span></nav>
        <div class="page-head"><div class="titles"><h1>Propose Commercial Exception <span class="uc-tag">UC-09</span></h1><p class="subtitle">Request non-standard commercial conditions for ${esc(c.name)}'s subscription (${esc((S.plan(c.plan) || {}).name)}, current ${money(c.price, c.currency)}/mo).</p></div></div>`;
      $("#pe-cancel").href = "customer.html?id=" + c.id + "&tab=subscription";
      $("#pe-back-customer").href = "customer.html?id=" + c.id + "&tab=subscription";
    }
    function syncEnd() { if (dur.value !== "custom") end.value = S.addDays(S.addMonths(start.value, +dur.value), -1); end.readOnly = dur.value !== "custom"; }
    function calc() {
      const std = c.price, t = type();
      let p = parseFloat(pct.value), newPrice;
      pct.disabled = amt.disabled = false;
      $("#pe-value-label").textContent = t === "custom" ? "Proposed Custom Base Price" : "Proposed Discount Value";
      if (t === "free") { p = 100; pct.value = 100; amt.value = (std / 100).toFixed(2); pct.disabled = amt.disabled = true; newPrice = 0; }
      else if (t === "waive") { p = 0; pct.value = ""; amt.value = ""; pct.disabled = amt.disabled = true; newPrice = std; }
      else if (t === "custom") { pct.disabled = true; const v = S.toCents(amt.value); newPrice = isNaN(v) ? std : v; p = Math.round((std - newPrice) / std * 10000) / 100; pct.value = p; }
      else { newPrice = Math.round(std * (1 - (isNaN(p) ? 0 : p) / 100)); if (document.activeElement !== amt) amt.value = isNaN(p) ? "" : ((std - newPrice) / 100).toFixed(2); }
      $("#pe-effective").value = t === "waive" ? "Initial prorated charge waived — billing starts next month" : money(newPrice, c.currency) + " / mo";
      return { p, newPrice };
    }
    function routing() {
      const { p, newPrice } = calc();
      const months = dur.value === "custom" ? Math.max(1, Math.round(S.dayDiff(start.value, end.value) / 30.4)) : +dur.value;
      const t = type();
      const eff = t === "waive" ? 0 : Math.max(0, p);
      const lv = S.exLevel(t === "waive" ? 5 : eff);
      const conc = t === "waive" ? "one prorated period" : money(Math.max(0, c.price - newPrice) * months, c.currency) + " total concession value";
      const primary = lv.level === "Administrator" ? "Alex Morgan (Administrator)" : "Elena Rostova (Super-Administrator)";
      const subst = lv.level === "Administrator" ? "Sarah Lin (Administrator) — Elena Rostova during Dec 20 – Jan 05" : "None configured";
      $("#pe-routing-body").innerHTML = `<strong>Approval routing evaluation</strong><ul>
        <li>${t === "waive" ? "Waive initial prorated charge (defer billing to following month)" : t === "custom" ? `Custom price ${money(newPrice, c.currency)}/mo (${p >= 0 ? p + "% below" : Math.abs(p) + "% above"} current)` : `${t === "free" ? "Free period" : "Discount"} proposed: ${eff}% (${money(Math.max(0, c.price - newPrice), c.currency)}/mo)`} · ${conc}</li>
        <li>Threshold tier: ${esc(lv.tier)}</li><li>Assigned primary approver: <strong>${primary}</strong></li><li>Alternate / substitute approver: ${subst}</li></ul>`;
      return { p: eff, newPrice, months, level: lv.level };
    }
    function validate() {
      const t = type(); let ok = true;
      if (t === "discount") { const v = parseFloat(pct.value); ok = S.setInvalid(pct, isNaN(v) || v <= 0 || v > 100, "Discount must be greater than 0% and no more than 100%.") && ok; }
      if (t === "custom") { const v = S.toCents(amt.value); ok = S.setInvalid(amt, isNaN(v) || v < 0, "Enter a valid custom price.") && ok; if (!isNaN(v) && v === c.price) { S.setInvalid(amt, true, "The custom price equals the current price."); ok = false; } $("#pe-value-err").textContent = "Enter a valid custom price different from the current price."; }
      ok = S.setInvalid(end, !end.value || end.value <= start.value) && ok;
      ok = S.setInvalid(start, !start.value) && ok;
      ok = S.setInvalid(just, just.value.trim().length < 10, "Add a business justification (at least 10 characters).") && ok;
      return ok;
    }
    [pct, amt, dur, start, end].forEach((el) => el.addEventListener("input", () => { if (el === dur || el === start) syncEnd(); if (el === amt && type() === "discount") { const v = S.toCents(amt.value); if (!isNaN(v)) pct.value = Math.round(v / c.price * 10000) / 100; } routing(); }));
    $$("[name=pe-type]").forEach((r) => r.addEventListener("change", () => { if (type() === "discount" && !pct.value) pct.value = 20; if (type() === "custom") amt.value = (c.price * 0.9 / 100).toFixed(2); routing(); }));
    ctxCustomer((cc) => { c = cc; setHead(); syncEnd(); routing(); });
    if (!c) return;
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!validate()) { toast("Please fix the highlighted fields.", "error"); return; }
      const r = routing();
      const typeLabel = { discount: "Temporary Volume Discount", free: "Free Period / Trial", custom: "Custom Base Price", waive: "Waive Initial Prorated Charge" }[type()];
      S.confirmDialog({ title: "Submit proposal for approval?", html: `<dl class="kv compact"><dt>Customer</dt><dd>${esc(c.name)}</dd><dt>Type</dt><dd>${typeLabel}</dd><dt>Value</dt><dd>${type() === "waive" ? "—" : r.p + "% · " + money(r.newPrice, c.currency) + "/mo"}</dd><dt>Validity</dt><dd>${fmtDate(start.value)} – ${fmtDate(end.value)}</dd><dt>Routed to</dt><dd>${r.level}</dd></dl><p class="small muted mt-sm">The exception has no effect on billing until it is approved (UC-10).</p>`, okText: "Submit Proposal" }).then((ok) => {
        if (!ok) return;
        const list = shared.get("exceptions", []);
        const id = "EXP-2026-" + (410 + list.length);
        list.push({ id, customer: c.id, type: typeLabel, pct: r.p, newPrice: r.newPrice, months: r.months, start: start.value, end: end.value, by: me.id, submitted: fmtDate(S.TODAY_ISO) + ", " + S.nowTime(), status: "Pending Approval", justification: just.value.trim() });
        shared.set("exceptions", list);
        S.addTimeline(c.id, `Commercial exception ${id} proposed by ${me.name} (${typeLabel})`, "warning");
        form.classList.add("hidden"); $("#ctx-customer").closest(".card").classList.add("hidden");
        $("#pe-success-text").innerHTML = `Proposal <strong>${id}</strong> is now <strong>Pending Approval</strong> and has been routed to the ${r.level}. Standard pricing remains in effect until it is approved.`;
        $("#pe-success").classList.remove("hidden");
        toast("Proposal submitted for approval.", "success");
      });
    });
    $("#pe-new").onclick = () => location.reload();
  };

  /* ========== UC-25 Request account cancellation ========== */
  S.pages["request-cancellation"] = function () {
    const form = $("#rc-form");
    let c = null;
    $("#rc-date").min = S.TODAY_ISO;
    ctxCustomer((cc) => {
      c = cc;
      $("#rc-head").innerHTML = `<nav class="breadcrumbs"><a href="dashboard.html?type=companies">Customers</a><span class="sep">/</span><a href="customer.html?id=${c.id}">${esc(c.name)}</a><span class="sep">/</span><span class="current">Request Cancellation</span></nav>
        <div class="page-head"><div class="titles"><h1>Request Account Cancellation <span class="uc-tag">UC-25</span></h1><p class="subtitle">Initiate a cancellation request for this customer's subscription. Subject to formal Administrator review and approval (FR-5.3.1).</p></div></div>`;
      $("#rc-cancel").href = "customer.html?id=" + c.id;
      const open = S.invoices().filter((i) => i.customer === c.id && ["sent", "overdue", "partially reconciled"].includes(i.status));
      const bal = open.reduce((a, i) => a + S.invTotals(i).total, 0);
      $("#rc-facts").innerHTML = `<div><div class="label">Customer</div><div class="val">${esc(c.name)}</div><div class="small muted">${c.id}</div></div>
        <div><div class="label">Active plan</div><div class="val">${esc((S.plan(c.plan) || {}).name)}</div><div class="small muted">${money(c.price, c.currency)}/mo</div></div>
        <div><div class="label">Account status</div><div class="val">${esc(c.status)}</div><div class="small muted">Billing anchor: ${esc(c.anchor)}</div></div>
        <div><div class="label">Outstanding balance</div><div class="val">${money(bal, c.currency)}</div><div class="small muted">${open.map((i) => i.id).join(", ") || "No open invoices"}</div></div>`;
      const eom = S.iso(new Date(S.parse(S.TODAY_ISO).getFullYear(), S.parse(S.TODAY_ISO).getMonth() + 1, 0));
      if (!$("#rc-date").value) $("#rc-date").value = eom;
      const existing = S.cancellations().find((x) => x.customer === c.id && x.status === "Pending Review");
      $("#rc-existing").classList.toggle("hidden", !existing);
      $$("input,select,textarea,button", form).forEach((el) => { if (el.id !== "rc-submit") el.disabled = !!existing; });
      if (existing) {
        $("#rc-existing-body").innerHTML = `<strong>A cancellation request is already pending for ${esc(c.name)}.</strong> ${existing.id} was submitted by ${esc(S.user(existing.by).name)} on ${esc(existing.date)} (effective ${fmtDate(existing.effective)}). A new request can't be created until it is processed.`;
        $("#rc-submit").disabled = true;
      } else { $("#rc-ack").dispatchEvent(new Event("change")); }
    });
    if (!c) return;
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      let ok = S.validateRequired(form);
      ok = S.setInvalid($("#rc-date"), !$("#rc-date").value || $("#rc-date").value < S.TODAY_ISO) && ok;
      if (!ok) return;
      S.confirmDialog({ title: "Submit cancellation request?", html: `<p>This sends the request for <strong>${esc(c.name)}</strong> (effective ${fmtDate($("#rc-date").value)}) to the responsible Administrator. Billing continues normally until it's approved.</p>`, okText: "Confirm & Submit" }).then((go) => {
        if (!go) return;
        const list = shared.get("cancellations", []);
        const id = "REQ-CAN-" + c.id.slice(5) + (list.length ? "-" + list.length : "");
        list.push({ id, customer: c.id, by: me.id, date: fmtDate(S.TODAY_ISO), effective: $("#rc-date").value, reason: $("#rc-reason").value, details: $("#rc-details").value.trim(), retention: $("#rc-retention").value.trim(), status: "Pending Review" });
        shared.set("cancellations", list);
        S.addTimeline(c.id, `Cancellation requested by ${me.name} (effective ${fmtDate($("#rc-date").value)})`, "danger");
        form.innerHTML = `<div class="card-body center" style="padding:40px"><div class="access-denied" style="margin:0 auto"><div class="icon" style="background:var(--success-soft);color:var(--success)">${ic("check", 30)}</div><h2>Request sent for review</h2><p class="text-2 mt-sm">${id} is in <strong>Pending Review</strong>. Alex Morgan (Administrator) has been notified via UC-23. Billing remains active until the request is processed.</p><a class="btn mt" href="customer.html?id=${c.id}">Back to customer</a></div></div>`;
        toast("Cancellation request submitted.", "success");
      });
    });
  };
})();

/* ---------- Admin / Super-admin: customers, subscriptions, approvals, pricing ---------- */
(function () {
  "use strict";
  const S = window.S;
  const { $, $$, ROLE, qs, store, shared, esc, money, badge, ic, toast, fmtDate, me } = S;

  /* ========== UC-05 Register customer ========== */
  S.pages["customer-new"] = function () {
    const form = $("#cn-form");
    const fields = ["cn-name", "cn-trading", "cn-legal", "cn-tax", "cn-address", "cn-city", "cn-country", "cn-currency", "cn-cname", "cn-ctitle", "cn-cemail", "cn-cphone"];
    let tags = [];
    const renderTags = () => {
      $$("#cn-tags .chip").forEach((x) => x.remove());
      tags.forEach((t, i) => { const s = document.createElement("span"); s.className = "chip"; s.innerHTML = `${esc(t)} <button type="button" aria-label="Remove ${esc(t)}" data-tag="${i}">×</button>`; $("#cn-tags").insertBefore(s, $("#cn-tag-input")); });
    };
    $("#cn-tags").addEventListener("click", (e) => { const b = e.target.closest("[data-tag]"); if (b) { tags.splice(+b.dataset.tag, 1); renderTags(); saveDraft(); } else $("#cn-tag-input").focus(); });
    $("#cn-tag-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === ",") { e.preventDefault(); const v = e.target.value.trim(); if (v && !tags.includes(v)) { tags.push(v); renderTags(); saveDraft(); } e.target.value = ""; }
      if (e.key === "Backspace" && !e.target.value && tags.length) { tags.pop(); renderTags(); }
    });
    const files = S.initDropzone($("#cn-drop"), $("#cn-file"), $("#cn-files"), { accept: /\.(pdf|png)$/i, acceptLabel: "PDF/PNG" });

    // Draft restore & autosave (NFR-1.5)
    const draft = store.get("customerDraft", null);
    if (draft) { fields.forEach((f) => { if (draft[f] != null) $("#" + f).value = draft[f]; }); tags = draft.tags || []; renderTags(); $("#cn-draft").textContent = "Draft restored · " + draft.time; $("#cn-draft").className = "badge info"; toast("Unsaved draft restored. Use “Clear form” to start over."); }
    const saveDraft = S.debounce(() => {
      const d = { tags, time: S.nowTime() }; fields.forEach((f) => (d[f] = $("#" + f).value));
      store.set("customerDraft", d); $("#cn-draft").textContent = "Draft auto-saved · " + d.time; $("#cn-draft").className = "badge neutral";
    }, 500);
    form.addEventListener("input", saveDraft);
    $("#cn-clear").onclick = () => { store.del("customerDraft"); fields.forEach((f) => ($("#" + f).value = "")); tags = []; renderTags(); $("#cn-draft").textContent = "Draft cleared"; dupCheck(); };

    // Fuzzy duplicate detection (FR-1.4)
    const norm = (s) => String(s || "").toLowerCase().replace(/\b(inc|llc|ltd|gmbh|corp|corporation|incorporated|limited|solutions|group|the)\b/g, "").replace(/[^a-z0-9]/g, "");
    function sim(a, b) {
      a = norm(a); b = norm(b); if (!a || !b) return 0; if (a === b) return 1;
      const grams = (s) => { const g = new Set(); for (let i = 0; i < s.length - 1; i++) g.add(s.slice(i, i + 2)); return g; };
      const A = grams(a), B = grams(b); let inter = 0; A.forEach((x) => { if (B.has(x)) inter++; });
      return (2 * inter) / (A.size + B.size || 1);
    }
    let dups = [];
    function dupCheck() {
      const name = $("#cn-name").value, legal = $("#cn-legal").value, tax = $("#cn-tax").value.trim().toUpperCase();
      const box = $("#cn-dup");
      if (!name && !tax) { box.className = "alert info mt"; box.innerHTML = ic("info") + "<span>Duplicate check runs as you type the name and Tax ID (FR-1.4).</span>"; dups = []; return; }
      const exact = tax ? S.customers().filter((c) => c.taxId && c.taxId.toUpperCase() === tax) : [];
      const similar = S.customers().filter((c) => !exact.includes(c) && (sim(c.name, name) > 0.55 || sim(c.legal, legal || name) > 0.6));
      dups = exact.concat(similar);
      if (!dups.length) { box.className = "alert success mt"; box.innerHTML = ic("check") + `<span><strong>Duplicate check:</strong> no matching customers found${tax ? " for Tax ID " + esc(tax) : ""}.</span>`; return; }
      box.className = "alert " + (exact.length ? "danger" : "warning") + " mt";
      box.innerHTML = ic("alert") + `<span><strong>Duplicate check:</strong> ${exact.length} exact Tax ID match${exact.length === 1 ? "" : "es"}, ${similar.length} similar name${similar.length === 1 ? "" : "s"}.<br>${dups.map((c) => `<a href="customer.html?id=${c.id}">${esc(c.name)} (${c.id})</a>`).join(" · ")}</span>`;
    }
    ["cn-name", "cn-legal", "cn-tax"].forEach((f) => $("#" + f).addEventListener("input", S.debounce(dupCheck, 250)));
    dupCheck();

    let next = "profile";
    $$("[data-next]", form).forEach((b) => b.addEventListener("click", () => (next = b.dataset.next)));
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!S.validateRequired(form)) { toast("Please complete the mandatory fields highlighted in red.", "error"); return; }
      if (files.some((f) => f.state === "scanning")) { toast("Wait for the attachment scan to finish.", "warning"); return; }
      if (dups.length) {
        const ok = await S.confirmDialog({ title: "Potential duplicate detected", html: `<p>These existing customers look similar:</p><ul>${dups.map((c) => `<li><a href="customer.html?id=${c.id}">${esc(c.name)}</a> — ${esc(c.taxId || "no tax ID")}</li>`).join("")}</ul><p>The new record will be flagged for review. Confirm this is a <strong>different customer</strong>, or cancel and open the existing one.</p>`, okText: "It's a different customer", okClass: "btn-primary" });
        if (!ok) return;
      }
      const id = "CUST-" + (9000 + shared.get("customers", []).length + Math.floor(Math.random() * 90));
      const c = { id, name: $("#cn-name").value.trim(), trading: $("#cn-trading").value.trim() || $("#cn-name").value.trim(), legal: $("#cn-legal").value.trim(), taxId: $("#cn-tax").value.trim(), taxVerified: false,
        address: $("#cn-address").value.trim(), city: $("#cn-city").value.trim(), country: $("#cn-country").value, currency: $("#cn-currency").value, sector: tags[0] || "General", tags,
        plan: "", price: 0, status: "Pending Activation", standing: "Up-to-Date", owner: me.id, anchor: "—", terms: "—", arr: 0, balance: 0, lastActivity: "Just now", calendar: ["Spain", "France", "Germany", "United Kingdom"].includes($("#cn-country").value) ? "EU" : "US", reviewFlag: dups.length > 0 };
      const cs = shared.get("customers", []); cs.push(c); shared.set("customers", cs);
      const ct = shared.get("contacts", []); ct.push({ id: "C-N" + Date.now().toString().slice(-6), customer: id, name: $("#cn-cname").value.trim(), email: $("#cn-cemail").value.trim(), phone: $("#cn-cphone").value.trim(), role: "Billing & Accounts Payable", title: $("#cn-ctitle").value.trim(), primaryBilling: $("#cn-primary").checked, active: true, invoices: 0, consent: "Billing Notices" }); shared.set("contacts", ct);
      S.addTimeline(id, `Registration — customer profile created by ${me.name}`);
      store.del("customerDraft");
      const verify = $("#cn-verify").checked;
      toast(`Customer <strong>${esc(c.name)}</strong> created (${id}). ` + (verify ? "Verification email sent to " + esc($("#cn-cemail").value) + "." : "<br><strong>Verification not sent</strong> — email marked “pending verification”."), verify ? "success" : "warning", 7000);
      setTimeout(() => { location.href = next === "subscription" ? "subscription-setup.html?customer=" + id : "customer.html?id=" + id; }, 900);
    });
  };

  /* ========== UC-07 Anonymize contact ========== */
  S.pages.anonymize = function () {
    const x = S.contacts().find((k) => k.id === (qs.get("contact") || "C-103"));
    if (!x) { $("#an-card").innerHTML = '<div class="empty-state"><h3>Contact not found</h3></div>'; return; }
    const c = S.cust(x.customer);
    $("#an-head").innerHTML = `<nav class="breadcrumbs"><a href="dashboard.html?type=companies">Customers</a><span class="sep">/</span><a href="customer.html?id=${c.id}">${esc(c.name)}</a><span class="sep">/</span><a href="customer.html?id=${c.id}&tab=contacts">Contacts</a><span class="sep">/</span><span class="current">Anonymize Contact Data</span></nav>
      <div class="page-head"><div class="titles"><h1>Request Right to Erasure: Anonymize Contact Data <span class="uc-tag">UC-07</span></h1><p class="subtitle">Permanently erase personal data for ${esc(x.name)} (${esc(x.role)}) while preserving statutory financial audit trails.</p></div></div>`;
    $("#an-cancel").href = "customer.html?id=" + c.id + "&tab=contacts";
    const others = S.contacts().filter((k) => k.customer === c.id && k.id !== x.id && k.primaryBilling && k.active);
    const blocked = x.primaryBilling && x.active && c.status !== "Cancelled" && !others.length;
    $("#an-contact").innerHTML = `<strong>${esc(x.name)}</strong> (${esc(x.email)} | ${esc(x.phone || "no phone")})`;
    $("#an-verify").innerHTML = `<strong>Contact is ${x.active ? "Active" : "Inactive"}.</strong> Verification: ${blocked ? `<span class="danger-text">This is the only active billing contact for ${esc(c.name)} (FR-1.6).</span>` : `Not the sole billing contact for ${esc(c.name)} (Rule FR-1.6 satisfied${others[0] ? ": " + esc(others[0].name) + " is the active billing contact" : ""}).`}`;
    const anonId = "8942_" + x.id.replace(/\D/g, "").slice(-1);
    $("#an-map").innerHTML = [["Name", x.name, "ANONYMIZED_CONTACT_" + anonId], ["Email", x.email, "anon_" + anonId + "@erased.internal"], ["Phone", x.phone || "—", "[ REMOVED ]"], ["Job title", x.title || x.role, "[ REMOVED ]"], ["Avatar & notes", "—", "Purged from operational database"]]
      .map((r) => `<tr><td><strong>${r[0]}:</strong> ${esc(r[1])}</td><td>→</td><td class="mono">${esc(r[2])}</td></tr>`).join("");
    if (x.anonymized) { $("#an-blocked").classList.remove("hidden"); $("#an-blocked-body").textContent = "This contact has already been anonymized."; $("#an-ack").disabled = $("#an-typed").disabled = true; return; }
    if (blocked) {
      $("#an-blocked").classList.remove("hidden");
      $("#an-blocked-body").innerHTML = `<strong>Anonymization blocked.</strong> ${esc(x.name)} is the only billing contact of an active customer. <a href="customer.html?id=${c.id}&tab=contacts">Assign another billing contact first</a>, then retry.`;
      $("#an-ack").disabled = $("#an-typed").disabled = true; return;
    }
    const upd = () => { $("#an-submit").disabled = !($("#an-ack").checked && $("#an-typed").value.trim() === "CONFIRM ANONYMIZE"); };
    $("#an-ack").onchange = upd; $("#an-typed").oninput = upd;
    $("#an-submit").onclick = () => {
      S.confirmDialog({ title: "Final confirmation", html: `<p>Anonymize <strong>${esc(x.name)}</strong> now? This cannot be undone. Either the whole anonymization is applied or nothing is changed.</p>`, okText: "Anonymize permanently", okClass: "btn-danger" }).then((ok) => {
        if (!ok) return;
        $("#an-submit").disabled = true; $("#an-submit").innerHTML = '<span class="spinner"></span> Anonymizing…';
        setTimeout(() => {
          const ed = shared.get("contactEdits", {});
          ed[x.id] = Object.assign(ed[x.id] || {}, { name: "ANONYMIZED_CONTACT_" + anonId, email: "anon_" + anonId + "@erased.internal", phone: "", title: "", active: false, anonymized: true, consent: "—" });
          shared.set("contactEdits", ed);
          const log = shared.get("auditLog", []); log.unshift({ action: "Contact Anonymized", contact: x.id, by: me.name, at: new Date().toISOString(), reason: $("#an-reason").value }); shared.set("auditLog", log);
          S.addTimeline(c.id, `Contact ${x.id} anonymized (right to erasure) by ${me.name}`);
          toast("Contact anonymized and deactivated. Invoice PDFs and audit trails were preserved.", "success");
          setTimeout(() => (location.href = "customer.html?id=" + c.id + "&tab=contacts"), 900);
        }, 900);
      });
    };
  };

  /* ========== UC-08 Set up subscription ========== */
  S.pages["subscription-setup"] = function () {
    let c = null, sel = null, rate = null;
    const start = $("#ss-start"), anchor = $("#ss-anchor"), terms = $("#ss-terms");
    function renderPlans() {
      $("#ss-plans").innerHTML = S.plans().map((p) => `<div class="plan-card ${sel && sel.id === p.id ? "selected" : ""}" data-plan="${p.id}" tabindex="0" role="button" aria-pressed="${sel && sel.id === p.id}">
        <div class="row between"><strong>${esc(p.name)}${sel && sel.id === p.id ? " (Selected)" : ""}</strong>${p.recommended ? badge("Recommended", "info") : ""}</div>
        <div class="price">${money(p.price)} <small>/ month</small></div><div class="small muted">Standard range: ${money(p.min)} – ${money(p.max)}</div>
        <div class="small text-2">Scope: ${esc(p.scope)}</div>
        ${sel && sel.id === p.id ? `<div class="row mt-sm" style="flex-wrap:nowrap"><label for="ss-rate" class="small" style="margin:0;white-space:nowrap">Customized base rate</label><div class="input-group"><span class="addon">$</span><input type="number" id="ss-rate" step="0.01" min="0" value="${(rate / 100).toFixed(2)}"><span class="addon">/mo</span></div></div><div class="small muted">Standard: ${money(p.price)}</div>` : `<button type="button" class="btn btn-block mt-sm">Select Plan</button>`}</div>`).join("");
      const r = $("#ss-rate"); if (r) r.addEventListener("input", () => { rate = S.toCents(r.value); check(); });
    }
    $("#ss-plans").addEventListener("click", (e) => { const card = e.target.closest("[data-plan]"); if (!card || e.target.id === "ss-rate") return; if (sel && sel.id === card.dataset.plan) return; sel = S.plan(card.dataset.plan); rate = sel.price; renderPlans(); check(); });
    function firstInvoice() {
      const a = +anchor.value, s = S.parse(start.value);
      let d = new Date(s.getFullYear(), s.getMonth(), a); if (d < s) d = new Date(s.getFullYear(), s.getMonth() + 1, a);
      return S.iso(d);
    }
    function check() {
      if (!sel) return;
      const out = isNaN(rate) || rate < sel.min || rate > sel.max;
      $("#ss-range").classList.toggle("hidden", !out);
      $("#ss-range-text").innerHTML = `Rate ${isNaN(rate) ? "—" : money(rate)} is outside the configured range (${money(sel.min)} – ${money(sel.max)}). The price will be saved as <strong>Pending Review</strong> and handled in UC-12, or <a href="propose-exception.html?customer=${c.id}">propose a commercial exception</a>.`;
      const future = start.value > S.TODAY_ISO;
      $("#ss-start-hint").innerHTML = future ? `${ic("clock", 13)} Future start date — Pending Activation until ${fmtDate(start.value)}` : "Starts immediately — Active";
      const fi = firstInvoice(); const due = S.addDays(fi, +terms.value);
      const nw = S.nextWorkingDay(due, c.calendar);
      const prorated = S.parse(start.value).getDate() !== +anchor.value;
      $("#ss-summary").innerHTML = `<dt>Selected plan</dt><dd>${esc(sel.name)}<span class="sub">${isNaN(rate) ? "—" : money(rate)} / month</span></dd><dt>First scheduled invoice</dt><dd>${fmtDate(fi)}</dd>
        <dt>Payment due</dt><dd>${fmtDate(nw.date)}<span class="sub">${terms.options[terms.selectedIndex].text}${nw.shifted ? " · moved +" + nw.shifted + "d to working day" : ""}</span></dd>
        <dt>Prorated initial period</dt><dd>${prorated ? fmtDate(start.value) + " → " + fmtDate(fi) : "None"}<span class="sub">${prorated ? "Charged on first invoice" : "Start aligned with anchor date"}</span></dd>
        <dt>Status on save</dt><dd>${future ? badge("Pending Activation") : badge("Active")}${out ? " " + badge("Pending Review") : ""}</dd>
        <dt>Annual estimated value</dt><dd>${isNaN(rate) ? "—" : money(rate * 12)}</dd>`;
      $$(".stepper .step").forEach((s) => { s.classList.toggle("done", +s.dataset.step === 1); s.classList.toggle("active", +s.dataset.step === 2); });
    }
    [start, anchor, terms].forEach((el) => el.addEventListener("input", check));
    const ctx = S.ctxCustomer((cc) => {
      c = cc; sel = S.plan(c.plan) || S.plans()[1]; rate = c.price || sel.price;
      $("#ss-head").innerHTML = `<nav class="breadcrumbs"><a href="dashboard.html?type=companies">Customers</a><span class="sep">/</span><a href="customer.html?id=${c.id}">${esc(c.name)}</a><span class="sep">/</span><span class="current">Set Up Subscription</span></nav>
        <div class="page-head"><div class="titles"><h1>Set Up Subscription Plan <span class="uc-tag">UC-08</span></h1><p class="subtitle">${esc(c.name)} · ID: ${c.id} · Fiscal Tax ID: ${esc(c.taxId || "missing")} · Country: ${esc(c.country)}</p></div></div>`;
      $("#ss-exception").href = "propose-exception.html?customer=" + c.id;
      const missing = [];
      if (!c.taxId) missing.push("NIF / Tax ID"); if (!c.address) missing.push("tax address");
      if (!S.contacts().some((k) => k.customer === c.id && k.primaryBilling && k.active)) missing.push("active billing contact");
      $("#ss-taxblock").classList.toggle("hidden", !missing.length);
      $("#ss-taxblock-body").innerHTML = `<strong>Recurring billing can't be activated.</strong> Missing mandatory data: ${missing.join(", ")} (FR-2.9). Administrators have been alerted. <a href="customer.html?id=${c.id}">Complete customer data</a> and restart.`;
      $("#ss-submit").disabled = missing.length > 0;
      $("#ss-tax").innerHTML = c.taxId ? `${badge(c.taxVerified ? "Verified" : "Pending verification", c.taxVerified ? "success" : "warning")} <span class="small">${esc(c.taxId)}</span> <span class="small success-text">${c.taxVerified ? "Mandatory tax validation complete" : ""}</span>` : badge("Missing tax data", "danger");
      renderPlans(); check();
    });
    if (!ctx) return;
    $("#ss-form").addEventListener("submit", (e) => {
      e.preventDefault();
      if (!sel || isNaN(rate) || rate <= 0) { toast("Select a plan and a valid base rate.", "error"); return; }
      if (!start.value) { S.setInvalid(start, true); return; }
      const future = start.value > S.TODAY_ISO, out = rate < sel.min || rate > sel.max;
      $$(".stepper .step").forEach((s) => { s.classList.toggle("done", +s.dataset.step < 3); s.classList.toggle("active", +s.dataset.step === 3); });
      S.confirmDialog({ title: "Review & schedule subscription", html: `<dl class="kv compact">${$("#ss-summary").innerHTML}</dl>${out ? '<div class="alert warning mt">Price outside range — it will be flagged “Pending Review” (UC-12).</div>' : ""}`, okText: future ? "Confirm & Schedule" : "Confirm & Activate" }).then((ok) => {
        if (!ok) { check(); return; }
        const subs = shared.get("subscriptions", {});
        const prev = c.price;
        subs[c.id] = { plan: sel.id, price: rate, status: future ? "Pending Activation" : "Active", anchor: anchor.options[anchor.selectedIndex].text.split(" - ")[0], terms: terms.options[terms.selectedIndex].text, flagged: out };
        shared.set("subscriptions", subs);
        S.addTimeline(c.id, `Subscription ${future ? "scheduled" : "activated"}: ${sel.name} at ${money(rate)}/mo${prev && prev !== rate ? " (was " + money(prev) + ", logged in pricing audit trail)" : ""}`, "success");
        toast(`Subscription saved as <strong>${future ? "Pending Activation" : "Active"}</strong>${out ? " · price flagged Pending Review" : ""}. ${future ? "No invoices or reminders until " + fmtDate(start.value) + "." : ""}`, "success", 6000);
        setTimeout(() => (location.href = "customer.html?id=" + c.id + "&tab=subscription"), 1200);
      });
    });
  };

  /* ========== Approval queue hub ========== */
  S.pages.approvals = function () {
    let filter = "all";
    function rows() {
      const r = [];
      S.pendingEx().forEach((e) => {
        const p = S.exPct(e), lv = S.exLevel(p).level, mine = p <= S.myLimit();
        r.push({ kind: "exception", ref: e.id, type: "Commercial exception", cust: S.cust(e.customer).name, sum: `${e.type}${e.type.includes("Discount") ? " " + p + "%" : ""} · ${e.months} mo`, by: S.user(e.by).name, level: lv, status: e.status === "Pending Approval" && !mine ? "Escalated" : e.status, href: "approval-exception.html?id=" + e.id, actionable: mine });
      });
      S.cancellations().filter((x) => x.status === "Pending Review").forEach((x) => r.push({ kind: "cancellation", ref: x.id, type: "Account cancellation", cust: S.cust(x.customer).name, sum: "Effective " + fmtDate(x.effective) + " · " + x.reason, by: S.user(x.by).name, level: "Administrator", status: "Pending Review", href: "cancellation-process.html?id=" + x.id, actionable: true }));
      if (ROLE === "superadmin") {
        S.priceRequests().filter((p) => !p.status || p.status === "Pending" || p.status === "Awaiting justification").forEach((p) => r.push({ kind: "price", ref: p.id, type: "Non-standard price", cust: S.cust(p.customer).name, sum: money(p.price) + "/mo for " + p.months + " months", by: S.user(p.by).name, level: "Super-Administrator", status: p.status || "Pending", href: "price-request.html?id=" + p.id, actionable: true }));
        S.overrides().filter((o) => o.status === "Pending").forEach((o) => r.push({ kind: "override", ref: o.id, type: "Locked-period override", cust: S.cust(o.customer).name, sum: o.operation + " · " + o.period, by: S.user(o.by).name, level: "Super-Administrator", status: "Pending", href: "override.html?id=" + o.id, actionable: true }));
      }
      return r;
    }
    function render() {
      const r = rows().filter((x) => filter === "all" || x.kind === filter);
      $("#aq-body").innerHTML = r.length ? r.map((x) => `<tr><td><a href="${x.href}"><strong>${x.ref}</strong></a></td><td>${x.type}</td><td>${esc(x.cust)}</td><td class="small">${esc(x.sum)}</td><td>${esc(x.by)}</td><td>${badge(x.level, x.level === "Administrator" ? "info" : "purple")}</td><td>${badge(x.status, x.status === "Escalated" ? "purple" : "warning")}</td><td class="right"><a class="btn btn-sm ${x.actionable ? "btn-primary" : ""}" href="${x.href}">${x.actionable ? "Review" : "View"}</a></td></tr>`).join("")
        : `<tr><td colspan="8"><div class="empty-state"><h3>Queue is clear</h3><p>Nothing is waiting for your decision.</p></div></td></tr>`;
    }
    $("#aq-tabs").addEventListener("click", (e) => { const t = e.target.closest("[data-filter]"); if (!t) return; filter = t.dataset.filter; $$("#aq-tabs .tab").forEach((x) => x.classList.toggle("active", x === t)); render(); });
    render();
  };

  /* ========== UC-10 Approve commercial exception ========== */
  S.pages["approval-exception"] = function () {
    const all = S.exceptions();
    const e = all.find((x) => x.id === qs.get("id")) || S.pendingEx()[0] || all[0];
    const c = S.cust(e.customer);
    const p = S.exPct(e), lv = S.exLevel(p), limit = S.myLimit();
    const newPrice = e.newPrice != null ? e.newPrice : Math.round(c.price * (1 - p / 100));
    const pending = e.status === "Pending Approval" || e.status === "Escalated to Super-Administrator";
    $("#ax-head").innerHTML = `<nav class="breadcrumbs"><a href="approvals.html">Approval Queue</a><span class="sep">/</span><span class="current">Commercial Exception #${e.id}</span></nav>
      <div class="page-head"><div class="titles"><h1>Review Commercial Exception Request ${badge(e.status, e.status.startsWith("Escalated") ? "purple" : undefined)} <span class="uc-tag">UC-10</span></h1><p class="subtitle">Submitted by ${esc(S.user(e.by).name)} (${esc(S.user(e.by).title)}) · ${esc(e.submitted)} · Target customer: <a href="customer.html?id=${c.id}">${esc(c.name)}</a></p></div></div>`;
    const pl = S.plan(c.plan) || {};
    $("#ax-proposal").innerHTML = `<dt>Customer</dt><dd>${esc(c.name)} (${c.id})</dd><dt>Subscription</dt><dd>${esc(pl.name)} (${money(c.price, c.currency)} / mo current)</dd><dt>Exception type</dt><dd>${esc(e.type)}${e.type.includes("Discount") ? " (" + p + "%)" : ""}</dd>
      <dt>Proposed rate</dt><dd>${money(newPrice, c.currency)} / month<span class="sub">Reduction of ${money(c.price - newPrice, c.currency)} / mo</span></dd><dt>Duration</dt><dd>${e.months} month${e.months > 1 ? "s" : ""} (${fmtDate(e.start)} to ${fmtDate(e.end)})</dd>
      <dt>Total concession value</dt><dd>${money((c.price - newPrice) * e.months, c.currency)}</dd><dt>Target start date</dt><dd>${fmtDate(e.start)}</dd>`;
    $("#ax-just").textContent = e.justification;
    const per = S.periodOf(e.start);
    const locked = per && per.status === "Locked";
    $("#ax-impact").innerHTML = `<dt>Threshold tier</dt><dd>${esc(lv.tier)}</dd><dt>Audit trail impact</dt><dd>Will log pricing change from ${money(c.price, c.currency)} to ${money(newPrice, c.currency)} for ${e.months} cycles. No retroactive impact on issued invoices.</dd>
      <dt>Financial period</dt><dd>${locked ? `<span class="danger-text">${esc(per.name)} is LOCKED</span> — change applies from the next open period or requires an override (UC-17).` : `${fmtDate(e.start, { month: "short", year: "numeric" })} is OPEN (no period lock override required).`}</dd>`;
    const over = p > limit;
    $("#ax-limit").classList.toggle("hidden", !over || !pending);
    $("#ax-limit-text").innerHTML = ROLE === "admin" ? `<strong>${p}% exceeds your Administrator authorization (${limit}%).</strong> You can't approve this proposal; escalate it to a Super-Administrator (FR-2.6.3).` : `<strong>${p}% exceeds the Super-Administrator limit (${limit}%).</strong> Approval requires a board decision recorded in the override log.`;
    $("#ax-approve").disabled = over || !pending;
    if (over) $("#ax-approve").title = "Above your authorization level";
    $("#ax-escalate").classList.toggle("hidden", ROLE !== "admin" || !pending || e.status.startsWith("Escalated"));
    $("#ax-reject").disabled = !pending || (ROLE === "admin" && e.status.startsWith("Escalated"));
    $("#ax-audit").textContent = `Audit trail: submitted ${e.submitted} by ${S.user(e.by).name} · Automated policy check: no duplicate exceptions active.`;
    if (!pending) { $("#ax-result").classList.remove("hidden"); $("#ax-result-text").innerHTML = `This proposal is <strong>${esc(e.status)}</strong>${e.decidedBy ? " by " + esc(e.decidedBy) : ""}.`; $("#ax-notes").disabled = true; }
    if (ROLE === "admin" && e.status.startsWith("Escalated")) { $("#ax-result").classList.remove("hidden"); $("#ax-result").className = "alert info mt"; $("#ax-result-text").textContent = "Escalated — waiting for a Super-Administrator decision."; }
    function decide(status, extra) {
      const st = shared.get("exStatus", {}); st[e.id] = Object.assign({ status, decidedBy: me.name, decidedAt: new Date().toISOString(), notes: $("#ax-notes").value.trim() }, extra || {}); shared.set("exStatus", st);
    }
    $("#ax-approve").onclick = () => {
      S.confirmDialog({ title: "Approve & apply exception?", html: `<p>The subscription for <strong>${esc(c.name)}</strong> will be billed at ${money(newPrice, c.currency)}/mo from ${fmtDate(e.start)} to ${fmtDate(e.end)}. The pricing audit trail records user, timestamp, previous and new price (FR-2.6.4).</p>`, okText: "Approve & Apply", okClass: "btn-success" }).then((ok) => {
        if (!ok) return;
        decide("Approved");
        S.addTimeline(c.id, `Rate change approved (${e.id}): ${money(c.price, c.currency)} → ${money(newPrice, c.currency)} for ${e.months} months by ${me.name}`, "success");
        toast(`Exception ${e.id} approved. ${esc(S.user(e.by).name)} has been notified.`, "success");
        setTimeout(() => location.reload(), 700);
      });
    };
    $("#ax-reject").onclick = () => {
      if (!S.setInvalid($("#ax-notes"), !$("#ax-notes").value.trim())) { $("#ax-notes").focus(); toast("Enter the rejection reason in the notes field.", "error"); return; }
      S.confirmDialog({ title: "Reject proposal?", html: "<p>The existing standard conditions are kept and the proposer is notified with your reason.</p>", okText: "Reject Proposal", okClass: "btn-danger" }).then((ok) => {
        if (!ok) return; decide("Rejected"); S.addTimeline(c.id, `Commercial exception ${e.id} rejected by ${me.name}`, "danger"); toast(`Exception ${e.id} rejected.`, "warning"); setTimeout(() => location.reload(), 700);
      });
    };
    $("#ax-escalate").onclick = () => { decide("Escalated to Super-Administrator"); toast("Escalated to Elena Rostova (Super-Administrator).", "success"); setTimeout(() => location.reload(), 700); };
  };

  /* ========== UC-12 Review flagged prices ========== */
  S.pages["price-review"] = function () {
    let q = "";
    let current = qs.get("customer");
    function list() { return S.reviewsOpen().filter((r) => !q || S.cust(r.customer).name.toLowerCase().includes(q)); }
    function renderQueue() {
      const l = list();
      const all = S.reviewsOpen();
      $("#pr-pending").textContent = "Pending Reviews: " + all.length;
      $("#pr-pending-meta").textContent = all.filter((r) => /Annual/.test(r.reason)).length + " annual schedule, " + all.filter((r) => !/Annual/.test(r.reason)).length + " inconsistent flag";
      if (!l.find((r) => r.customer === current)) current = (l[0] || {}).customer;
      $("#pr-queue").innerHTML = l.length ? l.map((r) => { const c = S.cust(r.customer), p = S.plan(c.plan); return `<div class="queue-item ${r.customer === current ? "active" : ""}" data-c="${r.customer}" tabindex="0"><div class="grow"><div class="title">${esc(c.name)}</div><div class="tags">${badge(p.name.split(" ")[0], "info")}${badge(r.reasonShort, /Annual/.test(r.reason) ? "neutral" : "danger")}${r.dev ? badge((r.dev > 0 ? "+" : "-") + money(Math.abs(r.dev)).replace(".00", "") + " dev", "warning") : ""}${r.inRange ? badge("In-Range", "success") : ""}${r.noData ? badge("No verified data", "neutral") : ""}</div></div><button class="btn btn-sm ${r.customer === current ? "btn-accent" : ""}">${r.customer === current ? "Reviewing" : "Open"}</button></div>`; }).join("")
        : '<div class="empty-state"><h3>Review queue is empty</h3><p>All accounts are validated for this period.</p></div>';
      renderPanel();
    }
    $("#pr-queue").addEventListener("click", (e) => { const it = e.target.closest("[data-c]"); if (it) { current = it.dataset.c; renderQueue(); } });
    $("#pr-search").addEventListener("input", (e) => { q = e.target.value.toLowerCase(); renderQueue(); });
    function renderPanel() {
      const r = S.reviewsOpen().find((x) => x.customer === current);
      const panel = $("#pr-panel");
      if (!r) { panel.innerHTML = '<div class="empty-state"><h3>Nothing to review</h3><p>Pick an account from the queue.</p></div>'; return; }
      const c = S.cust(r.customer), p = S.plan(c.plan);
      const below = c.price < p.min, above = c.price > p.max;
      const suggested = below ? p.min + 5000 : above ? p.max : c.price;
      panel.innerHTML = `<div class="card-head tinted"><h2>Reviewing Account: ${esc(c.name)} (${c.id})</h2>${badge(r.reason, /Annual/.test(r.reason) ? "neutral" : "danger")}<span class="small">Priority: <strong class="${r.priority === "High" ? "danger-text" : ""}">${r.priority}</strong></span></div>
        <div class="card-body">
          <h3>${esc(p.name)} • Current: ${money(c.price)} / month</h3>
          <p class="small text-2">Valid range: ${money(p.min)} – ${money(p.max)} / month${below || above ? ` &nbsp; Deviation: <span class="danger-text">${below ? "-" + money(p.min - c.price) : "+" + money(c.price - p.max)} / mo ${below ? "below minimum" : "above maximum"}</span>` : ' &nbsp; <span class="success-text">Within range</span>'}</p>
          <hr class="divider"><h3 class="section-title">Annual Revenue Tier Data</h3>
          <ul class="small text-2"><li>Customer reported ARR: ${esc(r.reportedArr)} (Tier: ${esc(r.tier)})</li><li>Data sources: ${esc(r.sources)}</li></ul>
          <hr class="divider">
          <div class="row" style="align-items:flex-end"><div class="field" style="margin:0"><label for="pr-price">Proposed new base price</label><div class="input-group" style="width:200px"><span class="addon">$</span><input type="number" id="pr-price" step="0.01" min="0" value="${(suggested / 100).toFixed(2)}"><span class="addon">/mo</span></div></div>
            <span class="muted" style="padding-bottom:8px">or</span><label class="check" style="padding-bottom:4px"><input type="checkbox" id="pr-keep"> Maintain current ${money(c.price)} with exception request</label></div>
          <div class="alert warning mt hidden" id="pr-out">${ic("alert")}<span></span></div>
          <div class="field mt"><label class="req" for="pr-source">Data source / justification</label><input type="text" id="pr-source" placeholder="e.g. Adjusted to tier minimum per signed amendment #2"><div class="error-msg">A data source is mandatory (FR-6.6.2).</div></div>
          <p class="small muted">Pricing history: ${esc(r.history)}. Past invoices will NOT be adjusted retroactively (FR-6.6.2).</p>
          <div class="row mt"><button class="btn" id="pr-postpone">Postpone Review</button><button class="btn btn-accent" id="pr-validate">Validate &amp; Apply Price</button><span class="small">${ic("arrow", 14)} Next cycle: <strong>${fmtDate(S.addMonths(S.TODAY_ISO.slice(0, 8) + "01", 1))}</strong></span></div>
        </div>`;
      const price = $("#pr-price"), keep = $("#pr-keep"), out = $("#pr-out"), btn = $("#pr-validate");
      const evalOut = () => {
        const v = keep.checked ? c.price : S.toCents(price.value);
        price.disabled = keep.checked;
        const o = isNaN(v) || v < p.min || v > p.max;
        out.classList.toggle("hidden", !o);
        $("span", out).innerHTML = isNaN(v) ? "Enter a valid price." : `${money(v)} is outside the configured range. A commercial exception (UC-09) must be approved before it can be applied.`;
        btn.textContent = o ? "Request Commercial Exception (UC-09)" : "Validate & Apply Price";
        return { v, o };
      };
      price.oninput = evalOut; keep.onchange = evalOut; evalOut();
      $("#pr-postpone").onclick = () => { toast(`${esc(c.name)} postponed — it stays in the review queue as pending.`); const l = list(); const i = l.findIndex((x) => x.customer === current); current = (l[(i + 1) % l.length] || {}).customer; renderQueue(); };
      btn.onclick = () => {
        const { v, o } = evalOut();
        if (!S.setInvalid($("#pr-source"), !$("#pr-source").value.trim())) return;
        if (o) { location.href = "propose-exception.html?customer=" + c.id; return; }
        S.confirmDialog({ title: "Validate price", html: `<p>${v === c.price ? "Validate the current price of " + money(c.price) : "Change price from " + money(c.price) + " to <strong>" + money(v) + "</strong>"} for ${esc(c.name)}, effective from the next billing cycle. Recorded in the pricing audit trail with data source, user and timestamp.</p>`, okText: "Validate & Apply" }).then((ok) => {
          if (!ok) return;
          const done = shared.get("reviewsDone", {}); done[c.id] = { by: me.name, price: v, source: $("#pr-source").value.trim() }; shared.set("reviewsDone", done);
          S.addTimeline(c.id, `Annual pricing review closed by ${me.name}: ${money(c.price)} → ${money(v)} from next cycle`, "info");
          toast(`Review closed for ${esc(c.name)}.`, "success"); renderQueue();
        });
      };
    }
    renderQueue();
  };

  /* ========== UC-12a Non-standard price request (Super-admin) ========== */
  S.pages["price-request"] = function () {
    const r = S.priceRequests().find((x) => x.id === qs.get("id")) || S.priceRequests()[0];
    const c = S.cust(r.customer), p = S.plan(r.plan);
    const status = r.status || "Pending Super-Admin Review";
    $("#px-head").innerHTML = `<nav class="breadcrumbs"><a href="approvals.html">Approval Queue</a><span class="sep">/</span><span class="current">Price Review #${r.id}</span></nav>
      <div class="page-head"><div class="titles"><h1>Review Non-Standard Price Request <span class="uc-tag">UC-12 · UC-10</span></h1><p class="subtitle">Request for a price outside the configured range for ${esc(c.name)} (${esc(p.name)}).</p></div><div class="page-actions">${badge(status, "warning")}</div></div>`;
    const dev = p.min - r.price;
    $("#px-overview").innerHTML = `<dt>Customer</dt><dd>${esc(c.name)} (${c.id})</dd><dt>Subscription plan</dt><dd>${esc(p.name)} (${p.id})</dd><dt>Proposed custom price</dt><dd>${money(r.price)} / month</dd><dt>Configured standard range</dt><dd>${money(p.min)} – ${money(p.max)} / month</dd>
      <dt>Deviation</dt><dd>-${money(dev)} below standard minimum<span class="sub">(-${Math.round(dev / p.min * 100)}% below min, -${Math.round((p.price - r.price) / p.price * 100)}% below baseline)</span></dd><dt>Requested duration</dt><dd>${r.months} months (${r.start} – ${r.end})</dd><dt>Proposer</dt><dd>${esc(S.user(r.by).name)} (${esc(S.user(r.by).title)})</dd><dt>Date submitted</dt><dd>${esc(r.submitted)}</dd>`;
    $("#px-just").textContent = r.justification;
    $("#px-checks").innerHTML = `<li>${ic("alert", 16).replace("<svg", '<svg class="warning-text"')}<span>Flagged: price is below authorized minimum range (${money(p.min)}). Requires Super-Administrator approval.</span></li><li>${ic("check", 16).replace("<svg", '<svg class="success-text"')}<span>Customer tax verification: ${c.taxVerified ? "Verified (" + esc(c.taxId) + ")" : '<span class="danger-text">Not verified</span>'}</span></li><li>${ic("check", 16).replace("<svg", '<svg class="success-text"')}<span>Previous exceptions: ${S.exceptions().filter((e) => e.customer === c.id && e.status === "Approved").length || "None"} active.</span></li>`;
    $("#px-impact").textContent = `If approved: subscription will activate at ${money(r.price)}/mo for ${r.months} months. Logged to the pricing audit trail as Super-Admin Override.`;
    const decided = r.status && !["Pending", "Awaiting justification"].includes(r.status);
    if (decided) { $("#px-result").classList.remove("hidden"); $("#px-result-text").innerHTML = `Decision recorded: <strong>${esc(r.status)}</strong>.`; ["#px-reject", "#px-approve", "#px-more", "#px-notes"].forEach((s) => ($(s).disabled = true)); }
    function decide(st, msg, kind) {
      if (!S.setInvalid($("#px-notes"), !$("#px-notes").value.trim())) { $("#px-notes").focus(); return; }
      S.confirmDialog({ title: st, html: `<p>${msg}</p>`, okText: st, okClass: kind === "danger" ? "btn-danger" : "btn-success" }).then((ok) => {
        if (!ok) return;
        const m = shared.get("prStatus", {}); m[r.id] = { status: st === "Request Additional Justification" ? "Awaiting justification" : st === "Approve" ? "Approved" : "Rejected", notes: $("#px-notes").value.trim(), by: me.name }; shared.set("prStatus", m);
        if (st === "Approve") S.addTimeline(c.id, `Super-Admin price override approved: ${money(r.price)}/mo for ${r.months} months`, "success");
        toast("Decision recorded and the proposer has been notified.", "success"); setTimeout(() => location.reload(), 700);
      });
    }
    $("#px-approve").onclick = () => decide("Approve", `Authorize ${money(r.price)}/mo for ${esc(c.name)} for ${r.months} months?`, "success");
    $("#px-reject").onclick = () => decide("Reject", "Reject this non-standard price request? Standard pricing stays in effect.", "danger");
    $("#px-more").onclick = () => decide("Request Additional Justification", "Send the request back to the proposer asking for more justification?", "success");
  };

  /* ========== UC-11 Standard pricing & targets ========== */
  S.pages.pricing = function () {
    S.initTabs(document);
    const cfg = S.config();
    const history = [["v4.0", "Jan 10, 2026", "Elena Rostova", "Initial 2026 configuration", 0], ["v4.1", "Jun 02, 2026", "Elena Rostova", "Enterprise range set to $1,500 – $2,500", 0], ["v4.2", "Nov 15, 2026", "Elena Rostova", "Annual indexation of Enterprise tier", 2]].concat(shared.get("pricingHistory", []));
    const version = () => history[history.length - 1][0];
    function fill() {
      $("#pc-plan-rows").innerHTML = S.plans().map((p) => `<tr data-plan="${p.id}"><td><strong>${esc(p.name)}</strong></td>
        <td><div class="input-group" style="max-width:180px"><span class="addon">$</span><input type="number" step="0.01" min="0" data-k="price" value="${(p.price / 100).toFixed(2)}" aria-label="${esc(p.name)} standard price"><span class="addon">/mo</span></div></td>
        <td><div class="input-group" style="max-width:160px"><span class="addon">$</span><input type="number" step="0.01" min="0" data-k="min" value="${(p.min / 100).toFixed(2)}" aria-label="${esc(p.name)} tier min"></div></td>
        <td><div class="input-group" style="max-width:160px"><span class="addon">$</span><input type="number" step="0.01" min="0" data-k="max" value="${(p.max / 100).toFixed(2)}" aria-label="${esc(p.name)} tier max"></div></td><td class="muted">${esc(p.revRange)}</td></tr>`).join("");
      $("#pc-t-base").value = cfg.thresholds.base; $("#pc-t-admin").value = cfg.thresholds.admin; $("#pc-t-super").value = cfg.thresholds.super;
      $("#pc-g-mrr").value = (cfg.targets.mrr / 100).toFixed(2); $("#pc-g-inv").value = (cfg.targets.invoiced / 100).toFixed(2); $("#pc-g-col").value = cfg.targets.collection; $("#pc-g-rec").value = cfg.targets.reconciliation;
      $("#pc-history-rows").innerHTML = history.slice().reverse().map((h) => `<tr><td><strong>${h[0]}</strong></td><td>${h[1]}</td><td>${esc(h[2])}</td><td>${esc(h[3])}</td><td>${h[4]}</td></tr>`).join("");
      $("#pc-version").textContent = `${version()} (last saved ${history[history.length - 1][1]} by ${history[history.length - 1][2]})`;
      impact();
    }
    function read() {
      const plans = $$("#pc-plan-rows tr").map((tr) => ({ id: tr.dataset.plan, price: S.toCents($("[data-k=price]", tr).value), min: S.toCents($("[data-k=min]", tr).value), max: S.toCents($("[data-k=max]", tr).value), tr }));
      return { plans, th: { base: +$("#pc-t-base").value, admin: +$("#pc-t-admin").value, super: +$("#pc-t-super").value },
        targets: { mrr: S.toCents($("#pc-g-mrr").value), invoiced: S.toCents($("#pc-g-inv").value), collection: +$("#pc-g-col").value, reconciliation: +$("#pc-g-rec").value } };
    }
    function changes(r) {
      const planChanged = r.plans.some((x) => { const p = S.plan(x.id); return x.price !== p.price || x.min !== p.min || x.max !== p.max; });
      const thChanged = r.th.base !== cfg.thresholds.base || r.th.admin !== cfg.thresholds.admin || r.th.super !== cfg.thresholds.super;
      const tgChanged = JSON.stringify(r.targets) !== JSON.stringify(cfg.targets);
      return { planChanged, thChanged, tgChanged };
    }
    function affected(r) { return S.customers().filter((c) => { const x = r.plans.find((p) => p.id === c.plan); return x && c.status !== "Cancelled" && (c.price < x.min || c.price > x.max); }); }
    const nextV = () => "v4." + (3 + shared.get("pricingHistory", []).length);
    function impact() {
      const r = read(), ch = changes(r), box = $("#pc-impact");
      if (!ch.planChanged && !ch.thChanged && !ch.tgChanged) { box.className = "alert"; $("#pc-impact-text").textContent = "No changes yet. Edit prices, ranges, thresholds or targets to preview the impact."; return; }
      if (!ch.planChanged && !ch.thChanged) { box.className = "alert info"; $("#pc-impact-text").innerHTML = "<strong>Only informational targets changed.</strong> They will be saved without impact analysis or review flagging and never alter billing (FR-6.5)."; return; }
      const a = affected(r);
      box.className = "alert warning";
      $("#pc-impact-text").innerHTML = `<strong>Preview impact:</strong> saving will version this configuration as ${nextV()}. ${a.length} active subscription${a.length === 1 ? "" : "s"} currently fall outside these ranges and will be flagged as ‘Pending Review’ in UC-12${a.length ? ": " + a.map((c) => esc(c.name)).join(", ") : ""}. Changes apply to future invoices only.`;
    }
    function validate(r) {
      let ok = true;
      r.plans.forEach((x) => { ["price", "min", "max"].forEach((k) => { const el = $(`[data-k=${k}]`, x.tr); const bad = isNaN(x[k]) || x[k] <= 0 || (k === "min" && x.min > x.max) || (k === "max" && x.max < x.min) || (k === "price" && (x.price < x.min || x.price > x.max)); el.classList.toggle("is-invalid", bad); if (bad) ok = false; }); });
      const thBad = !(r.th.base >= 0 && r.th.base <= r.th.admin && r.th.admin <= r.th.super && r.th.super <= 100);
      $("#pc-t-err").style.display = thBad ? "block" : "none"; ["#pc-t-base", "#pc-t-admin", "#pc-t-super"].forEach((s) => $(s).classList.toggle("is-invalid", thBad));
      if (thBad) ok = false;
      const tgBad = isNaN(r.targets.mrr) || isNaN(r.targets.invoiced) || r.targets.collection < 0 || r.targets.collection > 100 || r.targets.reconciliation < 0 || r.targets.reconciliation > 100;
      if (tgBad) ok = false;
      return ok;
    }
    $("#pc-form").addEventListener("input", impact);
    $("#pc-cancel").onclick = () => { fill(); toast("Changes discarded — configuration unchanged."); };
    $("#pc-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const r = read(), ch = changes(r);
      if (!validate(r)) { toast("Fix the inconsistent values: minimum ≤ standard ≤ maximum, positive amounts, thresholds increasing.", "error"); return; }
      if (!ch.planChanged && !ch.thChanged && !ch.tgChanged) { toast("Nothing to save."); return; }
      const a = ch.planChanged || ch.thChanged ? affected(r) : [];
      S.confirmDialog({ title: "Save new pricing configuration?", html: `<p>${ch.planChanged || ch.thChanged ? `This creates configuration <strong>${nextV()}</strong>, logged with your user and timestamp. <strong>${a.length}</strong> subscription(s) will be flagged Pending Review. Issued invoices are never modified.` : "Only informational targets change. No subscriptions are flagged."}</p>`, okText: "Save & Apply" }).then((ok) => {
        if (!ok) return;
        const po = shared.get("plans", {}); r.plans.forEach((x) => { po[x.id] = Object.assign(po[x.id] || {}, { price: x.price, min: x.min, max: x.max }); }); shared.set("plans", po);
        const co = shared.get("config", {}); co.thresholds = r.th; co.targets = r.targets; shared.set("config", co);
        if (ch.planChanged || ch.thChanged) {
          const h = shared.get("pricingHistory", []); h.push([nextV(), fmtDate(S.TODAY_ISO), me.name, [ch.planChanged && "Plan prices / ranges", ch.thChanged && "Approval thresholds", ch.tgChanged && "Targets"].filter(Boolean).join(", "), a.length]); shared.set("pricingHistory", h);
        }
        toast("Pricing configuration saved" + (a.length ? `; ${a.length} subscription(s) flagged for review` : "") + ".", "success");
        setTimeout(() => location.reload(), 800);
      });
    });
    fill();
  };

  /* ========== UC-11 Pricing plans ========== */
  S.pages["pricing-plans"] = function () {
    let cur = S.plans()[1].id;
    const audit = () => [["Dec 10, 2026", "Base price updated from $1,800 to $1,850 by Alex Morgan (Super-Admin). Reason: annual indexation."], ["Sep 14, 2026", "Over-quota API fee adjusted by Sarah Lin."], ["Jun 02, 2026", "Authorized range set to $1,500 – $2,500."]];
    function renderCards() {
      $("#pp-cards").innerHTML = S.plans().map((p) => `<div class="plan-card ${p.id === cur ? "selected" : ""}" data-p="${p.id}" tabindex="0" role="button"><strong>${esc(p.name)}</strong><div class="price">${money(p.price).replace(".00", "")}<small>/mo</small></div><div class="small muted">Range: ${money(p.min).replace(".00", "")} – ${money(p.max).replace(".00", "")} • ${p.subs || 0} active subscribers</div></div>`).join("");
    }
    function fill(p) {
      $("#pp-edit-title").textContent = p ? "Edit Plan: " + p.name : "New Plan";
      $("#pp-name").value = p ? p.name : ""; $("#pp-code").value = p ? p.id : ""; $("#pp-code").readOnly = !!p;
      $("#pp-price").value = p ? (p.price / 100).toFixed(2) : ""; $("#pp-min").value = p ? (p.min / 100).toFixed(2) : ""; $("#pp-max").value = p ? (p.max / 100).toFixed(2) : "";
      $("#pp-users").value = p ? p.users : ""; $("#pp-over-user").value = p ? p.overUser : ""; $("#pp-api").value = p ? p.api : ""; $("#pp-over-api").value = p ? p.overApi : ""; $("#pp-storage").value = p ? p.storage : ""; $("#pp-tax").value = p ? p.tax : "";
      const extra = (shared.get("planAudit", {})[p ? p.id : ""] || []);
      $("#pp-audit").innerHTML = extra.concat(p && p.id === "PLAN-ENT-002" ? audit() : [["Jan 10, 2026", "Plan configuration created."]]).map((a) => `<li><div class="when">${esc(a[0])}</div><div class="what">${esc(a[1])}</div></li>`).join("");
      const exc = S.exceptions().filter((e) => e.status === "Approved" && S.cust(e.customer).plan === (p && p.id)).length;
      $("#pp-breakdown").innerHTML = p ? `<p><strong>${p.subs || 0}</strong> total subscriptions</p><p><strong>${Math.max(0, (p.subs || 0) - 16 - exc)}</strong> on standard pricing (${money(p.price)})</p><p><strong>${16 + exc}</strong> on approved exceptions</p>` : "<p class='muted'>New plan — no subscriptions yet.</p>";
    }
    $("#pp-cards").addEventListener("click", (e) => { const c = e.target.closest("[data-p]"); if (!c) return; cur = c.dataset.p; renderCards(); fill(S.plan(cur)); });
    $("#pp-new").onclick = () => { cur = null; renderCards(); fill(null); $("#pp-name").focus(); };
    $("#pp-cancel").onclick = () => fill(cur ? S.plan(cur) : null);
    $("#pp-form").addEventListener("submit", (e) => {
      e.preventDefault();
      if (!S.validateRequired($("#pp-form"))) return;
      const price = S.toCents($("#pp-price").value), min = S.toCents($("#pp-min").value), max = S.toCents($("#pp-max").value);
      const bad = [price, min, max].some((v) => isNaN(v) || v <= 0) || min > price || price > max;
      $("#pp-range-err").style.display = bad ? "block" : "none"; [$("#pp-min"), $("#pp-max")].forEach((el) => el.classList.toggle("is-invalid", bad));
      if (bad) { toast("Check the price and range: minimum ≤ standard price ≤ maximum.", "error"); return; }
      const code = $("#pp-code").value.trim();
      if (!cur && S.plans().some((p) => p.id === code)) { S.setInvalid($("#pp-code"), true, "This plan code already exists."); return; }
      const patch = { name: $("#pp-name").value.trim(), price, min, max, users: +$("#pp-users").value || 0, overUser: $("#pp-over-user").value, api: $("#pp-api").value, overApi: $("#pp-over-api").value, storage: $("#pp-storage").value, tax: $("#pp-tax").value };
      const before = cur ? S.plan(cur) : null;
      if (cur) { const po = shared.get("plans", {}); po[cur] = Object.assign(po[cur] || {}, patch); shared.set("plans", po); }
      else { const np = shared.get("newPlans", []); np.push(Object.assign({ id: code, revRange: "—", subs: 0, scope: "Custom plan" }, patch)); shared.set("newPlans", np); cur = code; }
      const pa = shared.get("planAudit", {}); (pa[cur] = pa[cur] || []).unshift([fmtDate(S.TODAY_ISO), before ? (before.price !== price ? `Base price updated from ${money(before.price)} to ${money(price)} by ${me.name}.` : `Plan details updated by ${me.name}.`) : `Plan created by ${me.name}.`]); shared.set("planAudit", pa);
      toast("Plan configuration saved and versioned. Applies to future invoices only.", "success");
      renderCards(); fill(S.plan(cur));
    });
    renderCards(); fill(S.plan(cur));
  };
})();

/* ---------- Admin / Super-admin: invoicing, periods, exports, calendar, payments ---------- */
(function () {
  "use strict";
  const S = window.S;
  const { $, $$, ROLE, qs, store, shared, esc, money, badge, ic, toast, fmtDate, me } = S;

  function animate(bar, ms, done) {
    const wrap = bar.closest(".progress") || bar; wrap.classList.remove("hidden");
    const span = $("span", wrap); span.style.width = "0";
    let p = 0; const t = setInterval(() => { p = Math.min(100, p + 100 / (ms / 120)); span.style.width = p + "%"; if (p >= 100) { clearInterval(t); setTimeout(() => { wrap.classList.add("hidden"); done && done(); }, 250); } }, 120);
  }

  /* ========== UC-13 Recurring billing monitor ========== */
  S.pages["jobs-billing"] = function () {
    const st = { Success: "success", Skipped: "neutral", Failed: "danger" };
    const rows = () => S.D.billingRun.concat(shared.get("billingExtra", []));
    const render = () => ($("#jb-log").innerHTML = rows().map((r) => `<tr><td class="nowrap">${r[0]}</td><td>${esc(r[1])}</td><td>${r[2]}</td><td>${esc(r[3])}</td><td>${badge(r[4] === "Failed" ? "FAILED / LOGGED" : r[4], st[r[4]])}</td><td>${r[5]}</td><td class="right num">${money(r[6])}${r[4] === "Failed" ? '<span class="sub danger-text">(Alert sent)</span>' : ""}</td></tr>`).join(""));
    render();
    $("#jb-csv").onclick = () => { S.download("batch-log-RUN-2026-12-12.csv", S.csv([["Timestamp", "Customer", "Plan", "Action", "Status", "Invoice", "Amount"]].concat(rows().map((r) => r.slice(0, 6).concat([(r[6] / 100).toFixed(2)]))))); toast("Batch log downloaded.", "success"); };
    $("#jb-run").onclick = () => S.confirmDialog({ title: "Trigger manual batch run?", html: "<p>The run is idempotent: subscriptions already invoiced for this cycle are skipped, so no duplicate invoice is ever created. Locked periods are never written to.</p>", okText: "Run now" }).then((ok) => {
      if (!ok) return;
      $("#jb-run").disabled = true; $("#jb-status").innerHTML = '<span class="spinner"></span> RUNNING (manual run)';
      animate($("#jb-progress"), 2600, () => {
        $("#jb-run").disabled = false;
        $("#jb-status").innerHTML = '<span class="success-text">COMPLETED</span> (Manual Run #RUN-2026-12-12-M)';
        const ex = shared.get("billingExtra", []); ex.unshift([S.nowTime(), "Manual run (1,482 subscriptions)", "—", "0 new · 1,480 skipped (already invoiced) · 2 still failing", "Skipped", "—", 0]); shared.set("billingExtra", ex);
        render(); toast("Manual run finished: 0 new invoices, 1,480 skipped as already invoiced, 2 failures still need data.", "success", 7000);
      });
    });
  };

  /* ========== UC-14 Ad-hoc & test invoices ========== */
  S.pages["invoice-new"] = function () {
    const custSel = $("#in-customer"), date = $("#in-date"), due = $("#in-due"), per = $("#in-period"), lines = $("#in-lines");
    custSel.innerHTML = '<option value="">Search or select customer…</option>' + S.customers().filter((c) => c.status !== "Cancelled").map((c) => `<option value="${c.id}">${esc(c.name)} (${c.id})</option>`).join("");
    per.innerHTML = S.periods().filter((p) => !p.id.includes("Q")).map((p) => `<option value="${p.id}">${p.name} (${p.status === "Locked" ? "Locked" : "Open Period"})</option>`).join("") + '<option value="2027-01">January 2027 (Open Period)</option>';
    let files;
    const editId = qs.get("id");
    let existing = editId ? S.inv(editId) : null;
    if (existing && !["draft", "ready to issue"].includes(existing.status)) {
      $("#in-issued").classList.remove("hidden"); $$("#in-form input, #in-form select, #in-form button, #in-form textarea").forEach((el) => (el.disabled = true));
    }
    const draft = existing ? { customer: existing.customer, date: existing.issue, lines: existing.lines.map((l) => [l[0], l[1], l[2], l[3] != null ? l[3] : existing.taxRate]), test: existing.type === "Test", type: "adhoc" } : store.get("invoiceDraft", null);
    if (existing) { $("#in-crumb").textContent = "Edit " + existing.id; $("#in-title").textContent = "Edit Draft Invoice " + existing.id; }
    function addLine(l) {
      l = l || ["", 1, 0, 8.5];
      const tr = document.createElement("tr");
      tr.innerHTML = `<td><input type="text" data-l="desc" value="${esc(l[0])}" placeholder="Item or service description" aria-label="Description"></td><td><input type="number" data-l="qty" min="0" step="1" value="${l[1]}" aria-label="Quantity"></td>
        <td><div class="input-group"><span class="addon">$</span><input type="number" data-l="price" min="0" step="0.01" value="${l[2] ? (l[2] / 100).toFixed(2) : ""}" aria-label="Unit price"></div></td>
        <td><select data-l="tax" aria-label="Tax rate">${[0, 8.5, 10, 19, 20, 21].map((t) => `<option value="${t}" ${+l[3] === t ? "selected" : ""}>${t}%</option>`).join("")}</select></td><td class="right num strong" data-l="total"></td>
        <td><button type="button" class="icon-btn" data-rm aria-label="Remove line" style="width:32px;height:32px">${ic("trash")}</button></td>`;
      lines.appendChild(tr);
    }
    function readLines() { return $$("tr", lines).map((tr) => [$("[data-l=desc]", tr).value.trim(), parseFloat($("[data-l=qty]", tr).value) || 0, S.toCents($("[data-l=price]", tr).value) || 0, +$("[data-l=tax]", tr).value, tr]); }
    function totals() {
      const c = S.cust(custSel.value) || { currency: "USD" };
      let sub = 0, tax = 0;
      const byRate = {};
      readLines().forEach((l) => { const t = Math.round(l[1] * l[2]); const tx = Math.round(t * l[3] / 100); sub += t; tax += tx; byRate[l[3]] = (byRate[l[3]] || 0) + tx; $("[data-l=total]", l[4]).textContent = money(t + tx, c.currency); });
      $("#in-totals").innerHTML = `<dt>Subtotal</dt><dd class="num">${money(sub, c.currency)}</dd>` + Object.keys(byRate).filter((r) => +r).map((r) => `<dt>Taxes &amp; VAT (${r}%)</dt><dd class="num">${money(byRate[r], c.currency)}</dd>`).join("") + `<dt style="font-size:1.05rem">Total Invoice Amount</dt><dd class="num" style="font-size:1.05rem">${money(sub + tax, c.currency)}</dd>`;
      return { sub, tax, total: sub + tax };
    }
    function onCustomer() {
      const c = S.cust(custSel.value);
      const bc = c && S.contacts().find((k) => k.customer === c.id && k.primaryBilling && k.active);
      $("#in-contact").value = c ? (bc ? `${bc.name} (${bc.email})` : "⚠ No active billing contact") : "";
      $("#in-taxid").value = c ? (c.taxId || "⚠ Missing") : "";
      if (c) $("#in-currency").value = c.currency;
      const days = c && /\d+/.test(c.terms) ? +c.terms.match(/\d+/)[0] : 30;
      due.value = S.addDays(date.value, days); $("#in-terms").textContent = `(Net ${days} days)`;
      totals();
    }
    function onDate() {
      const p = S.periodOf(date.value);
      per.value = date.value.slice(0, 7);
      const locked = p && p.status === "Locked";
      $("#in-locked").classList.toggle("hidden", !locked);
      if (locked) $("#in-locked-text").textContent = `${p.name} was locked by ${p.closedBy || "an Administrator"}. Invoices can't be created, edited or deleted in this period without an audited Super-Administrator override.`;
      onCustomer();
      return !locked;
    }
    // load
    if (draft) { custSel.value = draft.customer || ""; date.value = draft.date || S.TODAY_ISO; (draft.lines && draft.lines.length ? draft.lines : [null]).forEach(addLine); $("#in-test").checked = !!draft.test; if (!existing) toast("Draft restored from your last session."); }
    else { custSel.value = qs.get("customer") || ""; addLine(["Onboarding & Setup Consulting Service", 1, 150000, 8.5]); addLine(["Custom API Integration Workshop", 1, 85000, 8.5]); }
    onDate();
    files = S.initDropzone($("#in-drop"), $("#in-file"), $("#in-files"));
    const save = (manual) => {
      if (existing) return;
      store.set("invoiceDraft", { customer: custSel.value, date: date.value, lines: readLines().map((l) => l.slice(0, 4)), test: $("#in-test").checked, time: S.nowTime() });
      $("#in-autosave").textContent = (manual ? "Draft saved" : "Auto-saved draft") + " · " + S.nowTime();
    };
    const autosave = S.debounce(() => save(false), 700);
    $("#in-form").addEventListener("input", () => { totals(); autosave(); });
    custSel.addEventListener("change", onCustomer); date.addEventListener("change", onDate);
    per.addEventListener("change", () => { const p = S.periods().find((x) => x.id === per.value); date.value = p ? (S.TODAY_ISO.slice(0, 7) === per.value ? S.TODAY_ISO : per.value + "-28") : per.value + "-01"; onDate(); });
    $("#in-add-line").onclick = () => { addLine(); totals(); $("tr:last-child [data-l=desc]", lines).focus(); };
    lines.addEventListener("click", (e) => { if (e.target.closest("[data-rm]")) { e.target.closest("tr").remove(); totals(); autosave(); } });
    $("#in-test").onchange = () => { $("#in-autosave").className = $("#in-test").checked ? "badge purple" : "badge neutral"; };
    $("#in-req-override").onclick = () => {
      const c = S.cust(custSel.value);
      const p = S.periodOf(date.value);
      const list = shared.get("overrides", []);
      const id = "REQ-2026-0" + (43 + list.length);
      list.push({ id, period: p.name, periodNote: "Locked by " + (p.closedBy || "Administrator"), operation: "Create & issue ad-hoc invoice", customer: c ? c.id : "CUST-8942", invoice: "Draft (" + (c ? c.name : "—") + ")", value: totals().total, valueNote: readLines()[0] ? readLines()[0][0] : "", by: me.id, requested: fmtDate(S.TODAY_ISO) + ", " + S.nowTime(), status: "Pending", reason: "Requested from the ad-hoc invoice form for a date inside a locked period." });
      shared.set("overrides", list);
      toast(`Override request ${id} sent to the Super-Administrator. You'll be notified when it's decided.`, "success");
    };
    function validLines() {
      const ls = readLines();
      let ok = ls.length > 0;
      ls.forEach((l) => { const bad = !l[0] || l[1] <= 0 || l[2] <= 0; $$("input", l[4]).forEach((i) => i.classList.toggle("is-invalid", bad && !i.value)); if (bad) ok = false; });
      $("#in-lines-err").style.display = ok ? "none" : "block";
      return ok;
    }
    $("#in-save").onclick = () => { if (!S.setInvalid(custSel, !custSel.value)) return; save(true); toast("Draft saved. The action is recorded in the audit log (FR-2.3.2).", "success"); };
    $("#in-delete").onclick = () => S.confirmDialog({ title: "Delete draft?", html: "<p>This unissued draft will be deleted and the deletion logged in the audit trail. Issued invoices can never be deleted.</p>", okText: "Delete draft", okClass: "btn-danger" }).then((ok) => {
      if (!ok) return; store.del("invoiceDraft");
      if (existing) { const st = shared.get("invStatus", {}); st[existing.id] = { status: "deleted" }; shared.set("invStatus", st); }
      toast("Draft deleted and logged.", "success"); setTimeout(() => (location.href = "dashboard.html?type=invoices"), 700);
    });
    $("#in-preview").onclick = () => {
      if (!custSel.value) { S.setInvalid(custSel, true); return; }
      const t = { id: "PREVIEW", customer: custSel.value, issue: date.value, due: due.value, lines: readLines().map((l) => [l[0], l[1], l[2], l[3]]), taxRate: 0 };
      $("#preview-body").innerHTML = `<div class="paper">${S.invoicePaperHTML(t, { tag: $("#in-test").checked ? "TEST INVOICE — NOT IN OFFICIAL SEQUENCE" : "PREVIEW — DRAFT", ref: "DRAFT (number assigned on issuance)" })}</div>`;
      S.openModal("preview-modal");
    };
    $("#in-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const okC = S.setInvalid(custSel, !custSel.value);
      const okL = validLines();
      if (!okC || !okL) { toast("Complete the customer and line items.", "error"); return; }
      if (!onDate()) { toast("The invoice date is in a locked period. Request an override or choose an open period.", "error"); return; }
      if (files.some((f) => f.state === "scanning")) { toast("Wait for the attachment scan to finish.", "warning"); return; }
      const c = S.cust(custSel.value);
      const ls = readLines().map((l) => [l[0], l[1], l[2], l[3]]);
      let id = existing ? existing.id : null;
      const invs = shared.get("invoices", []);
      if (!id) { id = "INV-2026-DRAFT-" + (9000 + invs.length + 1); invs.push({ id, customer: c.id, type: $("#in-test").checked ? "Test" : "One-off", status: "ready to issue", issue: date.value, due: due.value, period: per.options[per.selectedIndex].text.split(" (")[0], subscription: "—", payment: "Bank transfer", taxRate: 0, lines: ls, attachments: files.map((f) => f.name) }); shared.set("invoices", invs); }
      else { const st = shared.get("invStatus", {}); st[id] = Object.assign(st[id] || {}, { lines: ls, issue: date.value, due: due.value, taxRate: 0, status: "ready to issue" }); shared.set("invStatus", st); }
      store.del("invoiceDraft");
      location.href = "invoice-issue.html?id=" + id;
    });
  };

  /* ========== UC-15 Issue & send ========== */
  S.pages["invoice-issue"] = function () {
    const ready = S.invoices().filter((i) => ["ready to issue", "issued", "sent"].includes(i.status) && (i.status === "ready to issue" || shared.get("issued", {})[i.id]));
    const pick = $("#ii-pick");
    const want = qs.get("id");
    pick.innerHTML = ready.map((i) => `<option value="${i.id}">${i.id} — ${esc(S.cust(i.customer).name)} (${S.cap(i.status)})</option>`).join("") || "<option>No invoices ready to issue</option>";
    if (want) pick.value = want;
    pick.onchange = () => (location.href = "invoice-issue.html?id=" + pick.value);
    const i = S.inv(pick.value);
    $("#ii-head").innerHTML = `<nav class="breadcrumbs"><a href="dashboard.html?type=invoices">Invoices</a><span class="sep">/</span>${i ? `<a href="invoice.html?id=${i.id}">${i.id}</a><span class="sep">/</span>` : ""}<span class="current">Issue &amp; Send</span></nav>
      <div class="page-head"><div class="titles"><h1>Issue &amp; Send Invoice <span class="uc-tag">UC-15</span></h1><p class="subtitle">Review the invoice preview and finalize issuance. Issuance is a legally irreversible action (FR-2.4, NFR-1.5).</p></div></div>`;
    if (!i) { $("#ii-paper").innerHTML = '<p class="muted">Nothing to issue. Create an invoice first.</p>'; $("#ii-confirm").disabled = true; return; }
    const c = S.cust(i.customer);
    const bc = S.contacts().find((k) => k.customer === c.id && k.primaryBilling && k.active);
    const issuedMap = shared.get("issued", {});
    const issued = issuedMap[i.id];
    $("#ii-back").href = "invoice-new.html?id=" + i.id;
    $("#ii-paper").innerHTML = S.invoicePaperHTML(i, { tag: issued ? "ISSUED" : "PREVIEW — DRAFT", ref: issued ? issued.number : `DRAFT (sequential number will be assigned upon issuance)` });
    $("#ii-to").textContent = bc ? `${bc.name} <${bc.email}>` : "—";
    $("#ii-contact-badge").innerHTML = bc ? badge("✓ Primary billing contact verified", "success") : badge("No active billing contact", "danger");
    const p = S.periodOf(i.issue);
    $("#ii-period").innerHTML = p ? `${esc(p.name)} (${p.status === "Locked" ? '<span class="danger-text">LOCKED</span>' : "OPEN"})` : fmtDate(i.issue, { month: "long", year: "numeric" }) + " (OPEN)";
    $("#ii-state").innerHTML = badge(S.cap(issued ? issued.state : i.status));
    const problems = [];
    if (!bc) problems.push(`No active billing contact for ${esc(c.name)} — <a href="customer.html?id=${c.id}&tab=contacts">assign one</a>.`);
    if (!c.taxId) problems.push("Customer tax ID is missing (mandatory invoice information).");
    if (p && p.status === "Locked") problems.push(`${esc(p.name)} is locked (FR-2.7). A Super-Administrator override is required (UC-17).`);
    if (problems.length && !issued) { $("#ii-block").classList.remove("hidden"); $("#ii-block-text").innerHTML = "<strong>Issuance blocked.</strong><br>" + problems.join("<br>"); $("#ii-confirm").disabled = true; }
    function showDone(st) {
      $("#ii-warn").classList.add("hidden"); $("#ii-confirm").disabled = true; $("#ii-back").classList.add("hidden");
      $("#ii-done").classList.remove("hidden"); $("#ii-done").className = "alert " + (st.state === "sent" ? "success" : "warning") + " mt";
      const r1 = S.nextWorkingDay(S.addDays(st.date, 3), c.calendar), r2 = S.nextWorkingDay(S.addDays(st.date, 5), c.calendar);
      $("#ii-done-text").innerHTML = st.state === "sent" ? `<strong>Issued as ${st.number} and sent</strong> to ${esc(bc.email)}. Administrators were notified. Follow-up reminders scheduled for ${fmtDate(r1.date)} and ${fmtDate(r2.date)}${r1.shifted || r2.shifted ? " (moved to working days)" : ""}. <a href="dashboard.html?type=invoices">Back to invoices</a>`
        : `<strong>Invoice was issued (${st.number}) but could not be sent.</strong> The invoice remains “Issued”; delivery has been queued for retry and the failure is visible in the system health dashboard (NFR-1.6).`;
      $("#ii-state").innerHTML = badge(S.cap(st.state));
    }
    if (issued) { showDone(issued); toast("This invoice was already issued — it won't be issued twice (NFR-1.5)."); }
    let busy = false;
    $("#ii-confirm").onclick = () => {
      if (busy) return;
      S.confirmDialog({ title: "Confirm issuance", html: `<div class="alert warning">${ic("alert")}<span>Issuing <strong>${i.id}</strong> for ${money(S.invTotals(i).total, c.currency)} is legally irreversible. It will receive the next sequential number and can no longer be edited or deleted.</span></div>`, okText: "Issue & Send", okClass: "btn-primary" }).then((ok) => {
        if (!ok) return;
        busy = true; $("#ii-confirm").disabled = true; $("#ii-confirm").innerHTML = '<span class="spinner"></span> Issuing…';
        const seq = shared.get("invSeq", 5108); const number = "INV-2026-" + seq; shared.set("invSeq", seq + 1);
        const fail = $("#ii-simfail").checked;
        const st = { number, date: S.TODAY_ISO, state: "issued" };
        issuedMap[i.id] = st; shared.set("issued", issuedMap); // persisted before sending → reload-safe
        const ss = shared.get("invStatus", {}); ss[i.id] = Object.assign(ss[i.id] || {}, { status: "issued" }); shared.set("invStatus", ss);
        animate($("#ii-progress"), 1800, () => {
          st.state = fail ? "issued" : "sent"; issuedMap[i.id] = st; shared.set("issued", issuedMap);
          ss[i.id].status = st.state; shared.set("invStatus", ss);
          $("#ii-paper").innerHTML = S.invoicePaperHTML(i, { tag: "ISSUED", ref: number });
          $("#ii-confirm").innerHTML = ic("send") + " Confirm Issuance &amp; Send Invoice";
          showDone(st); toast(fail ? "Invoice was issued but could not be sent. Retry queued." : `${number} issued and sent.`, fail ? "warning" : "success", 7000);
        });
      });
    };
  };

  /* ========== UC-16 Lock period ========== */
  S.pages.periods = function () {
    function render() {
      $("#pd-rows").innerHTML = S.periods().map((p) => `<tr><td><strong>${esc(p.name)}</strong></td><td>${badge(p.status)}</td><td>${S.num(p.issued)}</td><td>${p.drafts ? `<span class="warning-text">${p.drafts} drafts</span>` : "0 drafts"}</td><td class="right num">${money(p.total)}</td><td>${esc(p.closedBy || "—")}</td>
        <td class="right nowrap">${p.status === "Open" ? `<button class="btn btn-sm btn-primary" data-lock="${p.id}">${ic("lock")} Lock Period</button>` : `<button class="btn btn-sm" disabled>${ic("lock")} Locked</button>${ROLE === "admin" ? ` <button class="btn btn-sm" data-ovr="${p.id}">${ic("key")} Request Override</button>` : ` <a class="btn btn-sm" href="override.html">${ic("key")} Overrides</a>`}`}</td></tr>`).join("");
    }
    render();
    let target = null;
    $("#pd-rows").addEventListener("click", (e) => {
      const l = e.target.closest("[data-lock]"), o = e.target.closest("[data-ovr]");
      if (l) {
        target = S.periods().find((p) => p.id === l.dataset.lock);
        $("#lock-title").textContent = "Lock Period Confirmation: " + target.name;
        $("#lock-summary").innerHTML = `<dt>Period</dt><dd>${target.range}</dd><dt>Total issued invoices</dt><dd>${S.num(target.issued)}</dd><dt>Total invoiced amount</dt><dd>${money(target.total)}</dd><dt>Open drafts / unissued</dt><dd>${target.drafts ? `<span class="warning-text">${target.drafts} pending drafts</span>` : "0 pending drafts (clear to close)"}</dd>`;
        $("#lock-drafts").classList.toggle("hidden", !target.drafts);
        $("#lock-drafts-text").innerHTML = `<strong>${target.drafts} drafts are still unissued</strong> (e.g. INV-2026-DRAFT-8942). Resolve them first, or lock anyway — pending drafts will be blocked.`;
        $("#lock-warning").innerHTML = `<strong>Warning:</strong> locking administratively closes ${esc(target.name)}. No user will be able to create, edit or delete invoices in this period. Further modifications require an audited Super-Administrator override (UC-17).`;
        $("#lock-ack-text").textContent = target.drafts ? `I understand ${target.drafts} drafts will be blocked and confirm locking ${target.name} anyway.` : `I confirm that ${target.name} financial records are complete and verified for external accounting export.`;
        $("#lock-ack").checked = false; $("#lock-ok").disabled = true;
        S.openModal("lock-modal");
      }
      if (o) { target = S.periods().find((p) => p.id === o.dataset.ovr); $("#ovr-period").innerHTML = `Request a one-time exception for <strong>${esc(target.name)}</strong>. The period stays locked for every other operation.`; S.openModal("ovr-modal"); }
    });
    $("#lock-ok").onclick = () => {
      const locks = shared.get("periodLocks", {}); locks[target.id] = { status: "Locked", closedBy: me.name + " (" + fmtDate(S.TODAY_ISO, { month: "short", day: "2-digit" }) + ")" }; shared.set("periodLocks", locks);
      S.closeModal("lock-modal"); render(); toast(`${target.name} locked. Logged with your ID, timestamp and totals.`, "success");
    };
    $("#ovr-send").onclick = () => {
      let ok = S.setInvalid($("#ovr-inv"), !$("#ovr-inv").value.trim()); ok = S.setInvalid($("#ovr-reason"), !$("#ovr-reason").value.trim()) && ok; if (!ok) return;
      const list = shared.get("overrides", []); const id = "REQ-2026-0" + (43 + list.length);
      list.push({ id, period: target.name, periodNote: "Locked by " + target.closedBy, operation: $("#ovr-op").value, customer: "CUST-8942", invoice: $("#ovr-inv").value.trim(), value: 0, valueNote: "", by: me.id, requested: fmtDate(S.TODAY_ISO) + ", " + S.nowTime(), status: "Pending", reason: $("#ovr-reason").value.trim() });
      shared.set("overrides", list); S.closeModal("ovr-modal"); toast(`Override request ${id} sent to the Super-Administrator.`, "success");
    };
  };

  /* ========== UC-17 Override locked period ========== */
  S.pages.override = function () {
    const all = S.overrides();
    const o = all.find((x) => x.id === qs.get("id")) || all.find((x) => x.status === "Pending") || all[0];
    $("#ov-crumb").textContent = o.id;
    const c = S.cust(o.customer);
    $("#ov-details").innerHTML = `<dt>Request ID</dt><dd>${o.id} ${badge(o.status === "Pending" ? "Pending Super-Admin Authorization" : o.status, o.status === "Pending" ? "warning" : undefined)}</dd><dt>Target locked period</dt><dd>${esc(o.period)}<span class="sub">${esc(o.periodNote)}</span></dd><dt>Requested operation</dt><dd>${esc(o.operation)}</dd>
      <dt>Target customer</dt><dd>${esc(c.name)} (${c.id})</dd><dt>Invoice</dt><dd>${esc(o.invoice)}${o.value ? " · " + money(o.value) : ""}${o.valueNote ? `<span class="sub">${esc(o.valueNote)}</span>` : ""}</dd><dt>Requested by</dt><dd>${esc(S.user(o.by).name)} (${esc(S.user(o.by).title)})</dd><dt>Date requested</dt><dd>${esc(o.requested)}</dd>`;
    $("#ov-reason").textContent = o.reason;
    $("#ov-impact").innerHTML = `<li>${ic("lock", 16)}<span><strong>Period status:</strong> ${esc(o.period)} remains LOCKED for all other operations.</span></li><li>${ic("check", 16)}<span><strong>Scope:</strong> single one-time override limited ONLY to ${esc(o.invoice)}.</span></li><li>${ic("alert", 16)}<span><strong>Export impact:</strong> the ${esc(o.period)} accounting package will be marked “Outdated / Requires Regeneration” (UC-18, FR-6.3.2).</span></li>`;
    if (all.filter((x) => x.status === "Pending").length > 1) $("#ov-impact").insertAdjacentHTML("afterend", `<p class="small muted mt-sm">Other pending requests: ${all.filter((x) => x.status === "Pending" && x.id !== o.id).map((x) => `<a href="override.html?id=${x.id}">${x.id}</a>`).join(", ")}</p>`);
    if (o.status !== "Pending") { $("#ov-result").classList.remove("hidden"); $("#ov-result-text").innerHTML = `Decision recorded: <strong>${esc(o.status)}</strong>${o.just ? " — “" + esc(o.just) + "”" : ""}.`; ["#ov-auth", "#ov-reject", "#ov-just"].forEach((s) => ($(s).disabled = true)); }
    function decide(status) {
      if (!S.setInvalid($("#ov-just"), !$("#ov-just").value.trim())) { $("#ov-just").focus(); return; }
      S.confirmDialog({ title: status === "Authorized" ? "Authorize single-invoice override?" : "Reject override request?", html: `<p>${status === "Authorized" ? `A one-time exception will allow only “${esc(o.operation)}” for ${esc(o.invoice)} in ${esc(o.period)}. The override is logged with your user, timestamp and justification, and the period's accounting package is marked for regeneration.` : "The blocked operation is cancelled and the requester is notified with your reason."}</p>`, okText: status === "Authorized" ? "Authorize Override" : "Reject Request", okClass: status === "Authorized" ? "btn-primary" : "btn-danger" }).then((ok) => {
        if (!ok) return;
        const m = shared.get("ovrStatus", {}); m[o.id] = { status, just: $("#ov-just").value.trim(), by: me.name }; shared.set("ovrStatus", m);
        if (status === "Authorized") { const out = shared.get("exportsOutdated", {}); out[o.period] = true; shared.set("exportsOutdated", out); }
        toast(status === "Authorized" ? "Override authorized. The requesting Administrator has been notified and the export marked for regeneration." : "Override rejected. The requester has been notified.", status === "Authorized" ? "success" : "warning", 6000);
        setTimeout(() => location.reload(), 800);
      });
    }
    $("#ov-auth").onclick = () => decide("Authorized");
    $("#ov-reject").onclick = () => decide("Rejected");
  };

  /* ========== UC-18 Export accounting package ========== */
  S.pages.exports = function () {
    const periodInfo = { "2026-11": { name: "November 2026", count: 1483, total: 124825000, modified: true }, "2026-10": { name: "October 2026", count: 1420, total: 119040000 }, "2026-Q4": { name: "Q4 2026", count: 4379, total: 328110000 }, "2026-12": { name: "December 2026", count: 1476, total: 84245000, open: true }, "2027-01": { name: "January 2027", count: 0, total: 0 } };
    const hist = () => shared.get("exports", []).concat(S.D.exportsHist.map((x) => Object.assign({}, x)));
    const fmtLabel = { zip: "ZIP (CSV + VeriFactu)", csv: "CSV (UTF-8)", verifactu: "VeriFactu XML" };
    function versions(periodName) { return hist().filter((h) => h.period === periodName).length; }
    function note() {
      const k = $("#ex-period").value, pi = periodInfo[k], n = versions(pi.name), box = $("#ex-note");
      if (!pi.count) { box.className = "alert danger"; $("#ex-note-text").innerHTML = `<strong>No issued invoices in ${pi.name}.</strong> There is nothing to export.`; return; }
      const outdated = pi.modified || shared.get("exportsOutdated", {})[pi.name];
      if (n && outdated) { box.className = "alert warning"; $("#ex-note-text").innerHTML = `<strong>Note:</strong> ${pi.name} was modified after the initial lock (UC-17). Generating will create <strong>“Regenerated – V${n + 1}”</strong> with a visual marker (FR-6.3.2).`; }
      else if (n) { box.className = "alert info"; $("#ex-note-text").innerHTML = `A package for ${pi.name} already exists (V${n}) and data hasn't changed. Regenerating creates V${n + 1}.`; }
      else if (pi.open) { box.className = "alert warning"; $("#ex-note-text").innerHTML = `${pi.name} is still open — figures may change until the period is locked (UC-16).`; }
      else { box.className = "alert info"; $("#ex-note-text").innerHTML = `First package for ${pi.name}. ${S.num(pi.count)} issued invoices will be included.`; }
    }
    function render() {
      $("#ex-rows").innerHTML = hist().map((h) => `<tr><td><strong>${h.id}</strong></td><td>${esc(h.period)}</td><td>${esc(h.format)}</td><td>${badge(h.version, /Regenerated/.test(h.version) ? "warning" : "neutral")}${h.outdated ? '<span class="sub">(Outdated)</span>' : /Regenerated/.test(h.version) ? '<span class="sub">FR-6.3.2</span>' : ""}</td><td class="small">${esc(h.date)}</td><td>${esc(h.by)}</td><td class="small">${S.num(h.count)} invoices<span class="sub">${money(h.total)}</span></td><td>${h.size || "—"}</td>
        <td>${h.status === "Processing" || h.status === "Pending" ? `<span class="badge info"><span class="spinner" style="width:11px;height:11px"></span> ${h.status}</span>` : badge(h.status)}</td><td class="right"><button class="btn btn-sm" data-dl="${h.id}" ${h.status === "Ready" || h.status === "Replaced" ? "" : "disabled"}>${ic("download")} Download</button></td></tr>`).join("");
    }
    $("#ex-period").onchange = note; note(); render();
    $("#ex-rows").addEventListener("click", (e) => {
      const b = e.target.closest("[data-dl]"); if (!b) return;
      const h = hist().find((x) => x.id === b.dataset.dl);
      const rows = [["invoice_number", "customer", "tax_id", "issue_date", "subtotal", "tax", "total", "currency"]].concat(S.invoices().filter((i) => ["paid", "sent", "overdue", "partially reconciled"].includes(i.status)).map((i) => { const t = S.invTotals(i); const c = S.cust(i.customer); return [i.id, c.legal, c.taxId, i.issue, (t.sub / 100).toFixed(2), (t.tax / 100).toFixed(2), (t.total / 100).toFixed(2), c.currency]; }));
      S.download(h.id + ".csv", S.csv(rows));
      toast(`Downloaded ${h.id} (sample CSV in this prototype). Download logged with user and timestamp (FR-6.4.1).` + (h.count >= 1000 ? " <strong>Mass download alert sent to administrators (FR-6.4.2).</strong>" : ""), h.count >= 1000 ? "warning" : "success", 6500);
    });
    $("#ex-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const k = $("#ex-period").value, pi = periodInfo[k];
      if (!pi.count) { toast(`No issued invoices in ${pi.name} — nothing to export.`, "error"); return; }
      const n = versions(pi.name);
      const id = "PKG-" + k + "-V" + (n + 1);
      const list = shared.get("exports", []);
      S.D.exportsHist.concat(list).forEach((x) => { if (x.period === pi.name && x.status === "Ready") { x.status = "Replaced"; x.outdated = true; } });
      const item = { id, period: pi.name, format: fmtLabel[$("#ex-format").value], version: n ? "Regenerated - V" + (n + 1) : "Original - V1", date: fmtDate(S.TODAY_ISO) + " " + S.nowTime(), by: me.name, count: pi.count, total: pi.total, size: "", status: "Pending", filters: $("#ex-type").value };
      list.unshift(item); shared.set("exports", list.map((x) => x)); render();
      toast(`Export ${id} started as a background task. You can leave this page — status is kept across sessions (NFR-1.4).`);
      setTimeout(() => { item.status = "Processing"; shared.set("exports", list); render(); }, 900);
      setTimeout(() => {
        item.status = "Ready"; item.size = (pi.count / 105).toFixed(1) + " MB"; shared.set("exports", list);
        const out = shared.get("exportsOutdated", {}); delete out[pi.name]; shared.set("exportsOutdated", out);
        render(); note();
        toast(`${id} is ready for download.` + (pi.count >= 1000 ? " Bulk export — administrators were alerted (FR-6.4.2)." : ""), "success", 6000);
      }, 3200);
    });
  };

  /* ========== UC-19 Business calendar & date adjustment ========== */
  S.pages.calendar = function () {
    let ym = [2026, 11], region = "US", target = null, result = null, editing = false;
    const grid = $("#cal-grid");
    $("#sim-customer").innerHTML = S.customers().map((c) => `<option value="${c.id}">${esc(c.name)} (${c.calendar === "EU" ? "EU" : "US"} calendar)</option>`).join("");
    function render() {
      const first = new Date(ym[0], ym[1], 1), days = new Date(ym[0], ym[1] + 1, 0).getDate();
      $("#cal-title").textContent = first.toLocaleDateString("en-US", { month: "long", year: "numeric" });
      let h = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => `<div class="dow">${d}</div>`).join("");
      const lead = (first.getDay() + 6) % 7;
      for (let i = 0; i < lead; i++) h += '<div class="day blank"></div>';
      for (let d = 1; d <= days; d++) {
        const iso = S.iso(new Date(ym[0], ym[1], d));
        const hol = S.isHoliday(iso, region), we = S.isWeekend(iso);
        const cls = ["day", we ? "off" : "", hol ? "holiday" : "", iso === target ? "target" : "", iso === result ? "result" : ""].join(" ");
        h += `<div class="${cls}" data-d="${iso}" ${editing && !we ? 'tabindex="0" role="button"' : ""}>${d}${hol ? '<span class="lbl">Holiday</span>' : ""}${iso === result && target !== result ? '<span class="lbl">Next working day</span>' : ""}</div>`;
      }
      const tail = (7 - ((lead + days) % 7)) % 7; for (let i = 0; i < tail; i++) h += '<div class="day blank"></div>';
      grid.innerHTML = h;
    }
    $("#cal-prev").onclick = () => { ym = ym[1] ? [ym[0], ym[1] - 1] : [ym[0] - 1, 11]; render(); };
    $("#cal-next").onclick = () => { ym = ym[1] < 11 ? [ym[0], ym[1] + 1] : [ym[0] + 1, 0]; render(); };
    $("#cal-region").onchange = (e) => { region = e.target.value; render(); };
    const editBtn = $("#cal-edit");
    if (editBtn) editBtn.onclick = () => { editing = !editing; grid.classList.toggle("editable", editing); editBtn.innerHTML = editing ? "Done editing" : ic("edit") + " Edit Business Calendar"; toast(editing ? "Click a weekday to toggle it as a " + region + " holiday." : "Calendar changes saved as a new configuration version."); render(); };
    if (editBtn) grid.classList.remove("editable");
    grid.addEventListener("click", (e) => {
      if (!editing) return;
      const d = e.target.closest("[data-d]"); if (!d || S.isWeekend(d.dataset.d)) return;
      const all = shared.get("holidays", { US: S.D.config.holidays.US.slice(), EU: S.D.config.holidays.EU.slice() });
      const list = all[region]; const i = list.indexOf(d.dataset.d); if (i >= 0) list.splice(i, 1); else list.push(d.dataset.d);
      shared.set("holidays", all); render();
      toast(`${fmtDate(d.dataset.d)} ${i >= 0 ? "removed from" : "added to"} ${region} holidays.`);
    });
    const log = [["Dec 12 run: Invoice #INV-2026-5104 (Apex Logistics)", "2026-12-25"], ["Dec 12 run: Invoice #INV-2026-5112 (Zenith Corp)", "2027-01-01"], ["Dec 12 run: Reminder #REM-2026-89 (Global Tech)", "2026-12-26"]];
    function renderLog() {
      $("#sim-log").innerHTML = log.map((l) => { const r = S.nextWorkingDay(l[1], "US"); return `<tr><td class="small">${esc(l[0])}</td><td class="small right nowrap">${fmtDate(l[1], { month: "short", day: "numeric" })} → ${fmtDate(r.date, { month: "short", day: "numeric" })} ${r.shifted ? `(+${r.shifted}d)` : "(unchanged)"}</td></tr>`; }).join("");
    }
    function sim() {
      const d = $("#sim-date").value; if (!d) { S.setInvalid($("#sim-date"), true); return; }
      const c = S.cust($("#sim-customer").value); region = c.calendar === "EU" ? "EU" : "US"; $("#cal-region").value = region;
      const r = S.nextWorkingDay(d, region); target = d; result = r.date; ym = [S.parse(d).getFullYear(), S.parse(d).getMonth()]; render();
      const why = S.isHoliday(d, region) ? "Public holiday" : S.isWeekend(d) ? "Weekend" : "Working day";
      $("#sim-result").innerHTML = `<p><strong>Calculated:</strong> ${fmtDate(d, { weekday: "long", month: "short", day: "numeric", year: "numeric" })} → ${badge(why === "Working day" ? "WORKING DAY" : "Non-working day / " + why, why === "Working day" ? "success" : "warning")}</p>
        <p><strong>Adjusted result:</strong> ${fmtDate(r.date, { weekday: "long", month: "short", day: "numeric", year: "numeric" })} → ${badge("WORKING DAY", "success")}</p>
        <p style="margin:0"><strong>${r.shifted ? `Adjustment applied: +${r.shifted} day${r.shifted > 1 ? "s" : ""} postponed (FR-4.4.2)` : "No adjustment needed — original date returned"}</strong>. Dates are never moved earlier.</p>`;
      if (r.shifted) { log.unshift(["Manual test by " + me.name + " (" + c.name + ")", d]); renderLog(); }
    }
    $("#sim-run").onclick = sim;
    render(); renderLog(); sim();
  };

  /* ========== UC-20 Reconciliation ========== */
  S.pages.reconciliation = function () {
    const extra = [];
    function render() {
      const map = { Paid: "success", "Partially Reconciled": "warning", Ambiguous: "danger" };
      $("#rc-rows").innerHTML = extra.concat(S.D.transactions).map((t) => `<tr><td class="mono">${t.id}</td><td class="small nowrap">${t.date}</td><td class="small">${esc(t.ref)}</td><td class="right num">${money(t.amount)}</td><td class="small">${esc(t.invoice)}</td><td>${badge(t.status === "Ambiguous" ? "Ambiguous — Pending UC-22" : t.status, map[t.status])}</td><td class="small">${esc(t.conf)}<span class="sub">${esc(t.confNote)}</span></td></tr>`).join("");
      const q = S.unmatchedOpen();
      $("#rc-flagged").textContent = q.length + " Unmatched";
      $("#rc-queue").innerHTML = q.length ? q.map((t) => `<div class="queue-item" style="cursor:default"><div class="grow"><div class="row between"><strong class="mono">${t.id}</strong><strong class="num">${money(t.amount)}</strong></div><div class="small text-2">${esc(t.summary)}</div>${t.note ? `<div class="small warning-text">Pending: ${esc(t.note)}</div>` : ""}</div><a class="btn btn-sm" href="unmatched.html?id=${t.id}">Review &amp; Match</a></div>`).join("") : '<div class="empty-state small">No ambiguous transactions.</div>';
    }
    render();
    $("#rc-audit").onclick = () => S.openModal("audit-modal");
    $("#rc-sync").onclick = () => {
      const b = $("#rc-sync"); b.disabled = true; b.innerHTML = '<span class="spinner"></span> Syncing…';
      setTimeout(() => {
        b.disabled = false; b.innerHTML = ic("repeat") + " Run Bank Sync (UC-21)";
        extra.unshift({ id: "TXN-2026-98" + (47 + extra.length), date: "Dec 12 " + S.nowTime().replace(/ [AP]M/, ""), ref: "Nova Corp INV-2026-5140", amount: 380000, invoice: "INV-2026-5140", status: "Paid", conf: "100%", confNote: "Exact Reference" });
        $("#rc-synced").textContent = (143 + extra.length - 1) + " Today"; $("#rc-last").textContent = "Last run: " + S.nowTime();
        render(); toast("Bank sync complete: 1 new transaction fetched and auto-matched. Already-processed transactions were skipped (NFR-2.2).", "success", 6000);
      }, 1500);
    };
  };

  /* ========== UC-21 Fetch bank transactions ========== */
  S.pages["bank-sync"] = function () {
    const rows = S.D.fetchLog.slice();
    const render = () => ($("#bs-rows").innerHTML = rows.map((r) => `<tr><td class="nowrap small">${r[0]}</td><td class="mono small">${r[1]}</td><td class="small">${esc(r[2])}</td><td class="right num">${money(r[3])}</td><td>USD</td><td class="small">Saved / Checkpoint Updated</td><td>${badge("Pending Reconcile", "neutral")}</td></tr>`).join(""));
    render();
    $("#bs-auto").onchange = (e) => toast(e.target.checked ? "Automated sync every 15 minutes enabled." : "Automated sync paused. Use manual fetch.", e.target.checked ? "success" : "warning");
    $("#bs-fetch").onclick = () => {
      const b = $("#bs-fetch"); b.disabled = true; $("#bs-state").className = "badge info"; $("#bs-state").textContent = "FETCHING…";
      animate($("#bs-progress"), 2000, () => {
        b.disabled = false;
        if ($("#bs-simfail").checked) {
          $("#bs-state").className = "badge danger"; $("#bs-state").textContent = "INTEGRATION ERROR";
          $("#bs-summary").textContent = "Banking API timeout after 3 retries. Checkpoint NOT advanced — no transaction lost. Administrators alerted (FR-4.2.2).";
          toast("Bank API unavailable: retried 3 times, checkpoint unchanged. Will retry on the next run.", "error"); return;
        }
        const t = S.nowTime();
        rows.unshift([t, "STRIPE-TX-9842", "Nova Corp - INV-2026-5140", 380000], [t, "STRIPE-TX-9841", "Zenith Tech partial", 200000]);
        render();
        $("#bs-state").className = "badge success"; $("#bs-state").textContent = "IDLE / SYNCED";
        $("#bs-checkpoint").innerHTML = `Dec 12, 2026, ${t} UTC<span class="sub">Last Txn ID: STRIPE-TX-9842</span>`;
        $("#bs-summary").textContent = "3 transactions returned, 1 duplicate discarded, 2 added to pending reconciliation.";
        $("#bs-foot").textContent = `Showing last batch. Checkpoint updated to Dec 12, ${t}. Duplicate filtering active (1 duplicate discarded).`;
        toast("Fetched 2 new transactions (1 duplicate discarded). Checkpoint advanced.", "success");
      });
    };
  };

  /* ========== UC-22 Review unmatched payment ========== */
  S.pages.unmatched = function () {
    const open = S.unmatchedOpen();
    if (!open.length) { $("#um-body").classList.add("hidden"); $("#um-empty").classList.remove("hidden"); $("#um-head").innerHTML = '<div class="page-head"><div class="titles"><h1>Review Unmatched Payment <span class="uc-tag">UC-22</span></h1></div></div>'; return; }
    const t = open.find((x) => x.id === qs.get("id")) || open[0];
    $("#um-head").innerHTML = `<nav class="breadcrumbs"><a href="reconciliation.html">Invoices</a><span class="sep">/</span><a href="reconciliation.html">Unmatched Payments</a><span class="sep">/</span><span class="current">${t.id}</span></nav>
      <div class="page-head"><div class="titles"><h1>Review Unmatched Payment <span class="uc-tag">UC-22</span></h1><p class="subtitle">Manually resolve ambiguous, delayed or unreferenced bank transactions. Assign to invoices or mark as duplicate / unrelated (UR-2.4, FR-3.3).</p></div></div>`;
    $("#um-tabs").innerHTML = open.map((x) => `<a class="tab ${x.id === t.id ? "active" : ""}" href="unmatched.html?id=${x.id}">${x.id} · ${money(x.amount)}</a>`).join("");
    $("#um-details").innerHTML = `<dt>Transaction ID</dt><dd class="mono">${t.id}</dd><dt>Date received</dt><dd>${t.received}</dd><dt>Amount</dt><dd>${money(t.amount)} USD</dd><dt>Sender / payer</dt><dd>${esc(t.payer)}</dd><dt>Bank reference</dt><dd class="mono">${esc(t.bankRef)}</dd><dt>Flag reason</dt><dd>${esc(t.reason)}</dd><dt>Metadata</dt><dd class="small">${esc(t.meta)}</dd>${t.note ? `<dt>Previous comment</dt><dd class="warning-text">${esc(t.note)}</dd>` : ""}`;
    const openInv = S.invoices().filter((i) => ["sent", "overdue", "partially reconciled"].includes(i.status));
    const cand = t.candidates.map((c) => ({ inv: S.inv(c[0]), score: c[1], why: c[2] })).filter((c) => c.inv);
    const assign = {};
    let q = "";
    function list() {
      if (!q) return cand;
      const extra = openInv.filter((i) => !cand.some((c) => c.inv.id === i.id) && (i.id + " " + S.cust(i.customer).name + " " + (S.invTotals(i).total / 100)).toLowerCase().includes(q)).map((i) => ({ inv: i, score: 0, why: "Search result" }));
      return cand.filter((c) => (c.inv.id + " " + S.cust(c.inv.customer).name).toLowerCase().includes(q)).concat(extra);
    }
    function render() {
      const l = list();
      $("#um-candidates").innerHTML = l.length ? l.map((c) => { const i = c.inv, tot = S.invTotals(i).total, on = assign[i.id] != null; const cls = c.score >= 80 ? "high" : c.score >= 40 ? "mid" : "low";
        return `<div class="candidate ${on ? "selected" : ""}"><div class="grow"><div>${c.score ? `<span class="score ${cls}">Match ${c.score}%</span> — ` : ""}${esc(c.why)}</div><div class="small text-2 mt-sm">Invoice <a href="invoice.html?id=${i.id}">${i.id}</a> · Date ${fmtDate(i.issue)} · Amount ${money(tot)} ${badge(S.cap(i.status))}</div><div class="small muted">Customer: ${esc(S.cust(i.customer).name)}</div></div>
          <div style="width:170px"><div class="input-group mb-sm"><span class="addon">$</span><input type="number" min="0" step="0.01" data-amt="${i.id}" value="${on ? (assign[i.id] / 100).toFixed(2) : ""}" placeholder="0.00" ${on ? "" : "disabled"} aria-label="Amount to assign to ${i.id}"></div><label class="check small" style="margin:0"><input type="checkbox" data-pick="${i.id}" ${on ? "checked" : ""}> Assign to this invoice</label></div></div>`; }).join("")
        : '<div class="empty-state small">No candidate invoices. Search by number, amount or customer name, or use an alternative option.</div>';
      sums();
    }
    function sums() {
      const total = Object.values(assign).reduce((a, v) => a + (v || 0), 0);
      const rem = t.amount - total;
      $("#um-total").textContent = money(t.amount); $("#um-assigned").textContent = money(total);
      $("#um-remaining").innerHTML = rem < 0 ? `<span class="danger-text">${money(rem)} (exceeds transaction)</span>` : money(rem);
      const alt = $("[name=um-alt]:checked").value;
      if (alt !== "assign") { $("#um-preview").textContent = alt === "pending" ? "Transaction stays in the queue with your comment; the account is marked “In Dispute” (FR-2.5.1)." : `Transaction will be marked “${alt === "duplicate" ? "Duplicate" : "Not related"}” and closed. No invoice status changes.`; $("#um-confirm").disabled = false; return; }
      const ids = Object.keys(assign).filter((k) => assign[k] > 0);
      $("#um-preview").innerHTML = ids.length ? ids.map((k) => { const i = S.inv(k); const paid = i.status === "partially reconciled" ? false : assign[k] >= S.invTotals(i).total; return `${k} will be marked <strong>${paid ? "PAID" : "PARTIALLY RECONCILED"}</strong>${paid ? ", reminders cancelled" : ""}`; }).join("<br>") + ". Account standing updated (FR-2.5.2)." : "Select at least one invoice and an amount.";
      $("#um-confirm").disabled = !ids.length || rem < 0;
      $("#um-confirm").textContent = rem < 0 ? "Assigned amount exceeds transaction" : "Confirm Assignment";
    }
    $("#um-candidates").addEventListener("change", (e) => {
      const p = e.target.closest("[data-pick]");
      if (p) { const i = S.inv(p.dataset.pick); if (p.checked) { const used = Object.values(assign).reduce((a, v) => a + v, 0); assign[i.id] = Math.max(0, Math.min(S.invTotals(i).total, t.amount - used)); } else delete assign[i.id]; render(); }
    });
    $("#um-candidates").addEventListener("input", (e) => { const a = e.target.closest("[data-amt]"); if (a) { assign[a.dataset.amt] = S.toCents(a.value) || 0; sums(); } });
    $("#um-search").addEventListener("input", (e) => { q = e.target.value.toLowerCase(); render(); });
    $$("[name=um-alt]").forEach((r) => r.addEventListener("change", () => {
      const alt = $("[name=um-alt]:checked").value;
      $("#um-alt-reason-wrap").classList.toggle("hidden", alt === "assign");
      $("#um-candidates").style.opacity = alt === "assign" ? 1 : 0.45; $("#um-candidates").style.pointerEvents = alt === "assign" ? "" : "none";
      $("#um-confirm").textContent = { assign: "Confirm Assignment", duplicate: "Mark as Duplicate", unrelated: "Mark as Unrelated", pending: "Save Comment & Leave Pending" }[alt];
      sums();
    }));
    $("#um-confirm").onclick = () => {
      const alt = $("[name=um-alt]:checked").value;
      if (alt !== "assign" && !S.setInvalid($("#um-alt-reason"), !$("#um-alt-reason").value.trim())) return;
      const ids = Object.keys(assign).filter((k) => assign[k] > 0);
      S.confirmDialog({ title: "Confirm decision", html: `<p>${alt === "assign" ? $("#um-preview").innerHTML : $("#um-preview").textContent}</p><p class="small muted">The decision is logged with your user and timestamp.</p>`, okText: "Confirm" }).then((ok) => {
        if (!ok) return;
        const res = shared.get("unmatchedResolved", {}); res[t.id] = { decision: alt, reason: $("#um-alt-reason").value.trim(), by: me.name, assign }; shared.set("unmatchedResolved", res);
        if (alt === "assign") { const st = shared.get("invStatus", {}); ids.forEach((k) => { const i = S.inv(k); st[k] = Object.assign(st[k] || {}, { status: assign[k] >= S.invTotals(i).total && i.status !== "partially reconciled" ? "paid" : "partially reconciled" }); }); shared.set("invStatus", st); }
        toast(alt === "pending" ? "Comment saved — the transaction stays pending and the account is marked In Dispute." : `${t.id} resolved and removed from the review queue.`, "success");
        const next = S.unmatchedOpen().filter((x) => x.id !== t.id)[0];
        setTimeout(() => (location.href = next ? "unmatched.html?id=" + next.id : "unmatched.html"), 800);
      });
    };
    render();
  };

  /* ========== UC-23 Notification dispatch ========== */
  S.pages["jobs-notifications"] = function () {
    const rows = S.D.dispatchLog.map((r) => r.slice());
    const cls = (s) => /Sent|Delivered/.test(s) ? "success" : s === "Skipped" ? "neutral" : s === "Postponed" ? "warning" : "warning";
    const render = () => { const f = $("#nd-filter").value; $("#nd-rows").innerHTML = rows.filter((r) => !f || r[6].startsWith(f)).map((r) => `<tr><td class="nowrap small">${r[0]}</td><td class="small">${esc(r[1])}</td><td class="small">${esc(r[2])}</td><td class="small">${esc(r[3])}</td><td class="small">${r[4]}</td><td>${r[5]}</td><td>${badge(r[6], cls(r[6]))}</td></tr>`).join(""); };
    $("#nd-filter").onchange = render; render();
    $("#nd-csv").onclick = () => { S.download("dispatch-log-2026-12-12.csv", S.csv([["Timestamp", "Recipient", "Customer", "Trigger", "Invoice", "Channel", "Status"]].concat(rows))); toast("Dispatch log downloaded.", "success"); };
    $("#nd-run").onclick = () => {
      const b = $("#nd-run"); b.disabled = true; b.innerHTML = '<span class="spinner"></span> Dispatching…';
      setTimeout(() => {
        b.disabled = false; b.innerHTML = ic("send") + " Dispatch Pending Queue Now";
        rows.forEach((r) => { if (r[6].startsWith("Retrying")) r[6] = "Delivered"; });
        $("#nd-sent").textContent = "143"; $("#nd-failed").textContent = "0"; render();
        toast("Pending queue dispatched: 1 retry delivered. No notification was sent twice for the same event.", "success", 6000);
      }, 1600);
    };
  };

  /* ========== UC-24 Notification triggers ========== */
  S.pages["notification-rules"] = function () {
    let editing = null;
    const rules = () => { const ov = shared.get("ruleState", {}); return S.D.rules.concat(shared.get("rules", [])).filter((r) => !(ov[r.id] && ov[r.id].deleted)).map((r) => Object.assign({}, r, ov[r.id] || {})); };
    function render() {
      $("#nr-list").innerHTML = rules().map((r) => `<div class="rule-card"><div class="row" style="flex-wrap:nowrap"><span class="title">${esc(r.name)}</span>${badge(r.core ? "System Core" : "Custom", r.core ? "neutral" : "info")}
        <label class="switch" title="${r.core ? "Legally required — cannot be disabled" : "Enable / disable"}"><input type="checkbox" data-toggle="${r.id}" ${r.enabled ? "checked" : ""} ${r.core ? "disabled" : ""}><span class="track"></span><span class="sr-only">Enabled</span></label></div>
        <div class="small text-2">${r.desc}</div>${r.core ? "" : `<div class="row mt-sm"><button class="btn btn-sm" data-edit="${r.id}">${ic("edit")} Edit</button><button class="btn btn-sm btn-ghost danger-text" data-del="${r.id}">${ic("trash")} Delete</button></div>`}</div>`).join("");
    }
    $("#nr-list").addEventListener("change", (e) => { const t = e.target.closest("[data-toggle]"); if (!t) return; const ov = shared.get("ruleState", {}); ov[t.dataset.toggle] = Object.assign(ov[t.dataset.toggle] || {}, { enabled: t.checked }); shared.set("ruleState", ov); toast(`Rule ${t.checked ? "enabled" : "disabled"}. Change logged.`, "success"); });
    $("#nr-list").addEventListener("click", (e) => {
      const ed = e.target.closest("[data-edit]"), del = e.target.closest("[data-del]");
      if (ed) { const r = rules().find((x) => x.id === ed.dataset.edit); editing = r.id; $("#nr-form-title").textContent = "Edit Rule: " + r.name; $("#nr-name").value = r.name; if (r.cond) { $("#nr-cond").value = r.cond; $("#nr-days").value = r.days; $("#nr-amount").value = r.amount; } $("#nr-save").textContent = "Save Changes"; cond(); preview(); $("#nr-name").focus(); }
      if (del) S.confirmDialog({ title: "Delete rule?", html: "<p>The rule stops being evaluated from the next run. The deletion is logged.</p>", okText: "Delete", okClass: "btn-danger" }).then((ok) => { if (!ok) return; const ov = shared.get("ruleState", {}); ov[del.dataset.del] = { deleted: true }; shared.set("ruleState", ov); render(); toast("Rule deleted.", "success"); });
    });
    function cond() {
      const v = $("#nr-cond").value;
      $("#nr-thresholds").style.display = v === "standing" ? "none" : "";
      $("#nr-days").style.display = v === "balance" ? "none" : ""; $("#nr-amount").style.display = v === "overdue" ? "none" : "";
      $("#nr-and").textContent = v === "overdue_balance" ? "AND outstanding balance is greater than $" : v === "balance" ? "Outstanding balance is greater than $" : "";
      $("#nr-thresholds").firstChild.textContent = v === "balance" ? "" : "If invoice is overdue by ";
    }
    function preview() {
      const v = $("#nr-cond").value, days = +$("#nr-days").value || 0, amt = S.toCents($("#nr-amount").value) || 0;
      const matches = S.customers().filter((c) => {
        const od = S.invoices().filter((i) => i.customer === c.id && i.status === "overdue" && S.dayDiff(i.due, S.TODAY_ISO) > days);
        if (v === "overdue") return od.length > 0;
        if (v === "balance") return c.balance > amt;
        if (v === "standing") return c.standing === "In Dispute";
        return od.length > 0 && c.balance > amt;
      });
      const ch = $$("[name=nr-ch]:checked").length || 1, rc = $$("[name=nr-rcpt]:checked").length || 1;
      $("#nr-preview-text").innerHTML = `<strong>Live preview:</strong> ${matches.length} account${matches.length === 1 ? "" : "s"} currently match this condition${matches.length ? " (" + matches.map((c) => esc(c.name)).join(", ") + ")" : ""}. Estimated ${matches.length * ch * rc} notifications on next run.`;
    }
    $("#nr-cond").onchange = () => { cond(); preview(); };
    $("#nr-form").addEventListener("input", preview);
    $("#nr-new").onclick = $("#nr-cancel").onclick = () => { editing = null; $("#nr-form").reset(); $("#nr-form-title").textContent = "Create Custom Notification Trigger Rule"; $("#nr-save").textContent = "Save & Activate Rule"; $("#nr-name").value = ""; cond(); preview(); $("#nr-name").focus(); };
    $("#nr-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = $("#nr-name").value.trim(), v = $("#nr-cond").value;
      let ok = S.setInvalid($("#nr-name"), !name, "Rule name is required.");
      if (name && rules().some((r) => r.name.toLowerCase() === name.toLowerCase() && r.id !== editing)) ok = S.setInvalid($("#nr-name"), true, "A rule with this name already exists (duplicated rule).");
      const days = +$("#nr-days").value, amt = parseFloat($("#nr-amount").value);
      const thBad = (v !== "balance" && v !== "standing" && !(days > 0)) || (v !== "overdue" && v !== "standing" && !(amt >= 0));
      $("#nr-th-err").style.display = thBad ? "block" : "none"; if (thBad) ok = false;
      const chs = $$("[name=nr-ch]:checked").map((c) => c.value), rcs = $$("[name=nr-rcpt]:checked").map((c) => c.value);
      $("#nr-ch-err").style.display = chs.length ? "none" : "block"; $("#nr-rcpt-err").style.display = rcs.length ? "none" : "block";
      if (!chs.length || !rcs.length) ok = false;
      if (!ok) return;
      const dup = rules().find((r) => r.cond === v && +r.days === days && +r.amount === amt && r.id !== editing);
      if (dup) { toast(`An identical condition already exists in “${esc(dup.name)}”.`, "error"); return; }
      const desc = `<b>Condition:</b> ${v === "standing" ? "Account standing becomes “In Dispute”" : (v !== "balance" ? "Invoice > " + days + " days overdue" : "") + (v === "overdue_balance" ? " and " : "") + (v !== "overdue" ? "balance > " + money(Math.round(amt * 100)) : "")}.<br><b>Trigger:</b> ${chs.join(" + ")} to ${rcs.join(", ")}, ${$("#nr-freq").value.toLowerCase()}.`;
      S.confirmDialog({ title: editing ? "Save rule changes?" : "Activate rule?", html: `<p><strong>${esc(name)}</strong></p><p class="small">${desc}</p><p class="small">${$("#nr-preview-text").innerHTML}</p><p class="small muted">The rule is evaluated by UC-23 from its next execution.</p>`, okText: editing ? "Save" : "Activate" }).then((go) => {
        if (!go) return;
        const r = { id: editing || "R-C" + Date.now(), name, core: false, enabled: true, desc, cond: v, days, amount: amt };
        if (editing && S.D.rules.some((x) => x.id === editing)) { const ov = shared.get("ruleState", {}); ov[editing] = Object.assign(ov[editing] || {}, r); shared.set("ruleState", ov); }
        else { const list = shared.get("rules", []).filter((x) => x.id !== editing); list.push(r); shared.set("rules", list); }
        render(); toast(editing ? "Rule updated and logged." : "Rule saved and activated.", "success"); $("#nr-new").click();
      });
    });
    $("#nr-name").value = "15-Day Overdue High-Balance Notice";
    cond(); preview(); render();
  };

  /* ========== UC-26 Process cancellation ========== */
  S.pages["cancellation-process"] = function () {
    const all = S.cancellations();
    const r = all.find((x) => x.id === qs.get("id")) || all.find((x) => x.status === "Pending Review");
    if (!r) { $("#cp-body").classList.add("hidden"); $("#cp-empty").classList.remove("hidden"); $("#cp-head").innerHTML = '<div class="page-head"><div class="titles"><h1>Process Account Cancellation <span class="uc-tag">UC-26</span></h1></div></div>'; return; }
    const c = S.cust(r.customer);
    $("#cp-head").innerHTML = `<nav class="breadcrumbs"><a href="approvals.html">Cancellation Requests</a><span class="sep">/</span><span>${r.id}</span><span class="sep">/</span><span class="current">Process Request</span></nav>
      <div class="page-head"><div class="titles"><h1>Process Account Cancellation ${badge(r.status)} <span class="uc-tag">UC-26</span></h1><p class="subtitle">Administrator review. Freeze recurring billing while preserving outstanding debt collection and statutory records (UR-2.6, FR-5.1, FR-5.2, FR-5.3).</p></div></div>`;
    const pl = S.plan(c.plan) || {};
    $("#cp-request").innerHTML = `<dt>Customer</dt><dd>${esc(c.name)} (${c.id}) · ${esc(pl.name)} (${money(c.price, c.currency)}/mo)</dd><dt>Requested by</dt><dd>${esc(S.user(r.by).name)} (${esc(S.user(r.by).title)}) · ${esc(r.date)}</dd><dt>Requested effective date</dt><dd>${fmtDate(r.effective)}</dd><dt>Reason</dt><dd>${esc(r.reason)}</dd><dt>Details</dt><dd class="small">${esc(r.details)}</dd>${r.retention ? `<dt>Retention effort</dt><dd class="small">${esc(r.retention)}</dd>` : ""}`;
    const open = S.invoices().filter((i) => i.customer === c.id && ["sent", "overdue", "partially reconciled"].includes(i.status));
    const bal = open.reduce((a, i) => a + S.invTotals(i).total, 0);
    $("#cp-obligations").innerHTML = `<dt>Current outstanding balance</dt><dd class="strong num">${money(bal, c.currency)}</dd><dt>Unpaid invoices</dt><dd>${open.map((i) => `<a href="invoice.html?id=${i.id}">${i.id}</a> · ${money(S.invTotals(i).total, c.currency)} · due ${fmtDate(i.due)} ${badge(i.status === "sent" ? "Payment Pending" : S.cap(i.status), "warning")}`).join("<br>") || "None"}</dd><dt>Accrued unbilled usage</dt><dd>${money(0, c.currency)}</dd>`;
    $("#cp-date").value = r.effective; $("#cp-date").min = S.TODAY_ISO;
    $("#cp-timeline-note").innerHTML = `<strong>Timeline impact:</strong> the decision is logged in the ${esc(c.name)} timeline and requester ${esc(S.user(r.by).name)} is notified.`;
    function upd() {
      const approve = $("[name=cp-outcome]:checked").value === "approve";
      $("#cp-date-wrap").classList.toggle("hidden", !approve);
      $("#cp-notes-label").innerHTML = approve ? "Administrator Notes / Comments" : 'Rejection reason <span class="danger-text">*</span>';
      const d = $("#cp-date").value, future = d > S.TODAY_ISO;
      $("#cp-date-hint").textContent = future ? `Subscription remains active until ${fmtDate(d)}; cancellation is scheduled and no new invoices are generated after this date.` : "Cancellation takes effect today; recurring invoice generation stops immediately.";
      $("#cp-warn").className = "alert " + (approve ? "warning" : "info");
      $("#cp-warn-text").innerHTML = approve ? `<strong>Warning:</strong> approving freezes future recurring invoice generation on the ${esc(pl.name)} as of ${fmtDate(d)}. ${bal ? `Overdue reminders continue for ${money(bal, c.currency)} outstanding (FR-5.2).` : "No outstanding balance — account standing becomes “Up-to-Date” and no reminders are kept."} Historical PDFs, payment records and timeline audit logs cannot be deleted (FR-5.4).` : "Rejecting keeps the account active with normal billing. The requester is notified with your reason.";
      $("#cp-submit-text").textContent = approve ? "Approve & Confirm Cancellation" : "Reject Request";
      $("#cp-submit").className = "btn " + (approve ? "btn-primary" : "btn-danger");
    }
    $$("[name=cp-outcome]").forEach((x) => (x.onchange = upd)); $("#cp-date").oninput = upd; upd();
    if (r.status !== "Pending Review") { $("#cp-result").classList.remove("hidden"); $("#cp-result-text").innerHTML = `This request is <strong>${esc(r.status)}</strong>${r.decidedBy ? " by " + esc(r.decidedBy) : ""}.`; $("#cp-submit").disabled = true; }
    $("#cp-submit").onclick = () => {
      const approve = $("[name=cp-outcome]:checked").value === "approve";
      if (approve && !S.setInvalid($("#cp-date"), !$("#cp-date").value || $("#cp-date").value < S.TODAY_ISO)) return;
      if (!approve && !S.setInvalid($("#cp-notes"), !$("#cp-notes").value.trim())) { $("#cp-notes").focus(); return; }
      S.confirmDialog({ title: approve ? "Confirm cancellation" : "Reject cancellation request", html: `<p>${$("#cp-warn-text").innerHTML}</p>`, okText: approve ? "Approve Cancellation" : "Reject Request", okClass: approve ? "btn-primary" : "btn-danger" }).then((ok) => {
        if (!ok) return;
        const future = $("#cp-date").value > S.TODAY_ISO;
        const st = shared.get("canStatus", {}); st[r.id] = { status: approve ? (future ? "Approved (scheduled)" : "Cancelled") : "Rejected", decidedBy: me.name, notes: $("#cp-notes").value.trim() }; shared.set("canStatus", st);
        if (approve) { const subs = shared.get("subscriptions", {}); subs[c.id] = Object.assign(subs[c.id] || {}, future ? { cancelOn: $("#cp-date").value } : { status: "Cancelled", standing: bal ? c.standing : "Up-to-Date" }); shared.set("subscriptions", subs); }
        S.addTimeline(c.id, approve ? `Cancellation approved by ${me.name}, effective ${fmtDate($("#cp-date").value)}` : `Cancellation request rejected by ${me.name}`, approve ? "danger" : "info");
        toast(approve ? `Cancellation ${future ? "scheduled for " + fmtDate($("#cp-date").value) : "applied"}. ${esc(S.user(r.by).name)} has been notified.` : "Request rejected; the account stays active.", "success", 6000);
        setTimeout(() => location.reload(), 900);
      });
    };
  };

  /* ========== UC-27 Permissions & delegation ========== */
  S.pages.permissions = function () {
    S.initTabs(document);
    const staff = S.D.users.filter((u) => !(shared.get("deactivated", {})[u.id]));
    const roleName = { readonly: "Base User", admin: "Administrator", superadmin: "Super-Administrator" };
    const scopes = shared.get("scopes", {});
    const sections = ["Invoices", "Reports & Exports", "Approvals", "Reconciliation", "Pricing configuration", "System administration"];
    const restricted = ["Pricing configuration", "System administration"];
    function renderStaff() {
      const deact = shared.get("deactivated", {});
      $("#pm-staff").innerHTML = S.D.users.map((u) => {
        const own = S.customers().filter((c) => c.owner === u.id).map((c) => c.name);
        const extra = (scopes[u.id] && scopes[u.id].customers) || [];
        const custs = Array.from(new Set(own.concat(extra.map((id) => S.cust(id).name))));
        const higher = ROLE === "admin" && u.role === "superadmin";
        const inactive = !u.active || deact[u.id];
        return `<tr><td><div class="row" style="flex-wrap:nowrap"><span class="avatar sm">${u.name.split(" ").map((w) => w[0]).join("")}</span><span><strong>${esc(u.name)}</strong><span class="sub">${esc(u.email)}</span></span></div></td><td>${badge(roleName[u.role], u.role === "superadmin" ? "purple" : u.role === "admin" ? "success" : "info")}</td>
          <td class="small">${custs.length ? custs.map(esc).join(", ") : '<span class="muted">All customers (role-wide)</span>'}${scopes[u.id] && scopes[u.id].sections && scopes[u.id].sections.length ? `<span class="sub">Sections: ${scopes[u.id].sections.map(esc).join(", ")}</span>` : ""}</td><td>${inactive ? badge("Inactive") : badge("Active")}</td>
          <td class="right nowrap">${higher ? `<span class="small muted" title="Requires a Super-Administrator (FR-7.7)">${ic("lock", 14)} Super-Admin only</span>` : u.id === me.id ? '<span class="small muted">You</span>' : inactive ? "" : `<button class="btn btn-sm" data-scope="${u.id}">Edit scope</button> <button class="btn btn-sm btn-outline-danger" data-revoke="${u.id}">Revoke / deactivate</button>`}</td></tr>`;
      }).join("");
    }
    let editing = null;
    $("#pm-staff").addEventListener("click", (e) => {
      const s = e.target.closest("[data-scope]"), r = e.target.closest("[data-revoke]");
      if (s) {
        editing = S.user(s.dataset.scope);
        const cur = scopes[editing.id] || { customers: S.customers().filter((c) => c.owner === editing.id).map((c) => c.id), sections: ["Invoices"] };
        $("#scope-title").textContent = "Edit scoped permissions: " + editing.name;
        $("#scope-customers").innerHTML = S.customers().map((c) => `<label class="check"><input type="checkbox" value="${c.id}" ${cur.customers.includes(c.id) ? "checked" : ""}> ${esc(c.name)}</label>`).join("");
        $("#scope-sections").innerHTML = sections.map((x) => { const lock = ROLE === "admin" && restricted.includes(x); return `<label class="check ${lock ? "disabled" : ""}" title="${lock ? "Exceeds your own permissions (FR-7.7)" : ""}"><input type="checkbox" value="${x}" ${cur.sections.includes(x) ? "checked" : ""} ${lock ? "data-restricted" : ""}> ${x}${lock ? " " + ic("lock", 12) : ""}</label>`; }).join("");
        $("#scope-err").classList.add("hidden");
        S.openModal("scope-modal");
      }
      if (r) {
        const u = S.user(r.dataset.revoke);
        S.confirmDialog({ title: "Revoke access?", html: `<p>${esc(u.name)}'s active sessions will be terminated immediately and their permissions revoked (FR-7.5.2). Their account assignments are preserved for reassignment.</p>`, okText: "Revoke & Deactivate", okClass: "btn-danger" }).then((ok) => {
          if (!ok) return; const d = shared.get("deactivated", {}); d[u.id] = true; shared.set("deactivated", d); renderStaff(); toast(`${esc(u.name)} deactivated; active sessions terminated. Logged in the audit trail.`, "success");
        });
      }
    });
    $("#scope-save").onclick = () => {
      const secs = $$("#scope-sections input:checked");
      if (secs.some((x) => x.hasAttribute("data-restricted"))) { $("#scope-err").classList.remove("hidden"); $("span", $("#scope-err")).textContent = "You can't grant permissions higher than your own. A Super-Administrator is required (FR-7.7, UC-28)."; return; }
      scopes[editing.id] = { customers: $$("#scope-customers input:checked").map((x) => x.value), sections: secs.map((x) => x.value) };
      shared.set("scopes", scopes); S.closeModal("scope-modal"); renderStaff(); toast(`Scoped permissions updated for ${esc(editing.name)}. Global role unchanged; change logged.`, "success");
    };
    // Delegations & substitutes
    const dl = () => S.D.delegations.concat(shared.get("delegations", [])).map((d, i) => Object.assign({ idx: i }, d, (shared.get("delegState", {})[i]) || {}));
    const stBadge = (s) => badge(s, s === "Active" ? "info" : s === "Scheduled" ? "info" : s === "Revoked" ? "neutral" : "danger");
    function renderDeleg() {
      $("#pm-deleg-rows").innerHTML = dl().filter((d) => d.kind === "Delegation").map((d) => `<tr><td>${esc(d.from)}<span class="sub">${esc(d.fromRole)}</span></td><td>→</td><td>${esc(d.to)}<span class="sub">${esc(d.toRole)}</span></td><td>${esc(d.scope)}<span class="sub">${esc(d.scopeSub)}</span></td><td class="small">${esc(d.period)}</td><td>${stBadge(d.status)}</td><td>${d.status === "Active" || d.status === "Scheduled" ? `<button class="btn btn-sm" data-revoke-d="${d.idx}">Revoke</button>` : `<button class="btn btn-sm" data-hist="${d.idx}">History</button>`}</td></tr>`).join("");
      $("#pm-subs-rows").innerHTML = dl().filter((d) => d.kind === "Substitute").map((d) => `<tr><td>${esc(d.from)}<span class="sub">${esc(d.fromRole)}</span></td><td>→</td><td>${esc(d.to)}<span class="sub">${esc(d.toRole)}</span></td><td>${esc(d.scope)}</td><td class="small">${esc(d.period)}</td><td>${stBadge(d.status)}</td></tr>`).join("");
    }
    document.addEventListener("click", (e) => {
      const r = e.target.closest("[data-revoke-d]"), h = e.target.closest("[data-hist]");
      if (r) { const st = shared.get("delegState", {}); st[r.dataset.revokeD] = { status: "Revoked" }; shared.set("delegState", st); renderDeleg(); toast("Delegation revoked. Original assignment restored.", "success"); }
      if (h) toast("Delegation history: created by Alex Morgan, auto-expired at period end. Original assignment preserved (FR-7.3.2).");
    });
    const staffOpts = S.D.users.filter((u) => u.active).map((u) => `<option value="${u.id}">${esc(u.name)} (${roleName[u.role]})</option>`).join("");
    $$(".staff-select").forEach((s) => (s.innerHTML = staffOpts)); $("#dl-to").value = "u1"; $("#dl-from").value = "u2";
    $$(".approver-select").forEach((s) => (s.innerHTML = S.D.users.filter((u) => u.active && u.role !== "readonly" && !(ROLE === "admin" && u.role === "superadmin" && s.id === "sb-from")).map((u) => `<option value="${u.id}">${esc(u.name)} (${roleName[u.role]})</option>`).join("")));
    $("#sb-from").value = "u8"; $("#sb-to").value = "u2";
    $("#dl-account").innerHTML = S.customers().map((c) => `<option value="${c.id}">${esc(c.name)} (${c.id})</option>`).join("");
    const period = (a, b) => fmtDate(a, { month: "short", day: "2-digit" }) + " – " + fmtDate(b);
    function addDeleg(kind, from, to, start, end, scope, scopeSub, form) {
      let ok = S.setInvalid($(to), $(from).value === $(to).value);
      ok = S.setInvalid($(end), !$(end).value || $(end).value <= $(start).value) && ok;
      if (!ok) return;
      const list = shared.get("delegations", []);
      const fu = S.user($(from).value), tu = S.user($(to).value);
      list.push({ from: fu.name, fromRole: roleName[fu.role], to: tu.name, toRole: kind === "Substitute" ? "Sub Approver" : roleName[tu.role], scope, scopeSub, period: period($(start).value, $(end).value), status: $(start).value <= S.TODAY_ISO ? "Active" : "Scheduled", kind });
      shared.set("delegations", list); renderDeleg();
      toast(kind === "Substitute" ? `Approvals for ${esc(fu.name)} will route to ${esc(tu.name)} during this period. Reassignment logged.` : `Delegation created. ${esc(fu.name)}'s original assignment is preserved and the delegation ends automatically.`, "success", 6000);
    }
    $("#pm-deleg-form").addEventListener("submit", (e) => { e.preventDefault(); const c = S.cust($("#dl-account").value); addDeleg("Delegation", "#dl-from", "#dl-to", "#dl-start", "#dl-end", c.name, c.id); });
    $("#pm-subs-form").addEventListener("submit", (e) => { e.preventDefault(); addDeleg("Substitute", "#sb-from", "#sb-to", "#sb-start", "#sb-end", "All Commercial Exceptions", ""); });
    // Guests
    $("#gu-scope").innerHTML = '<option value="all">All customers (read-only)</option>' + S.customers().map((c) => `<option value="${c.id}">Specific customer: ${esc(c.name)}</option>`).join("");
    $("#gu-scope").value = "CUST-8942";
    const guests = () => S.D.guests.concat(shared.get("guests", [])).map((g, i) => Object.assign({ idx: i }, g, (shared.get("guestState", {})[i]) || {}));
    function renderGuests() {
      $("#pm-guest-rows").innerHTML = guests().map((g) => `<tr><td>${esc(g.name)}<span class="sub">${esc(g.email)}</span></td><td class="small">${esc(g.profile.split(" — ")[0])}</td><td class="small">${esc(g.scope)}</td><td class="small">${fmtDate(g.expires)}</td><td>${badge(g.status, g.status === "Active" ? "success" : g.status === "Invitation queued" ? "warning" : "neutral")}</td><td>${g.status !== "Revoked" ? `<button class="btn btn-sm" data-grevoke="${g.idx}">Revoke</button>` : ""}</td></tr>`).join("");
    }
    $("#pm-guest-rows").addEventListener("click", (e) => { const b = e.target.closest("[data-grevoke]"); if (!b) return; const st = shared.get("guestState", {}); st[b.dataset.grevoke] = { status: "Revoked" }; shared.set("guestState", st); renderGuests(); toast("Guest access revoked immediately.", "success"); });
    const expHint = () => { const d = S.dayDiff(S.TODAY_ISO, $("#gu-exp").value); $("#gu-exp-hint").textContent = d > 0 ? `Expires automatically in ${d} days.` : ""; };
    $("#gu-exp").oninput = expHint; expHint();
    $("#pm-guest-form").addEventListener("submit", (e) => {
      e.preventDefault();
      let ok = S.setInvalid($("#gu-email"), !S.emailOk($("#gu-email").value));
      ok = S.setInvalid($("#gu-name"), !$("#gu-name").value.trim()) && ok;
      const d = S.dayDiff(S.TODAY_ISO, $("#gu-exp").value);
      ok = S.setInvalid($("#gu-exp"), !(d > 0 && d <= 90)) && ok;
      if (!ok) return;
      const undeliverable = /@(example|invalid)\./i.test($("#gu-email").value);
      const list = shared.get("guests", []);
      list.push({ email: $("#gu-email").value.trim(), name: $("#gu-name").value.trim(), profile: $("#gu-profile").value, scope: $("#gu-scope").options[$("#gu-scope").selectedIndex].text.replace("Specific customer: ", ""), expires: $("#gu-exp").value, status: undeliverable ? "Invitation queued" : "Active" });
      shared.set("guests", list); renderGuests(); $("#pm-guest-form").reset(); expHint();
      toast(undeliverable ? "Guest account created, but the invitation couldn't be delivered. It's queued for retry and you've been alerted (FR-4.2.2)." : "Guest account provisioned with minimum privileges. Invitation sent via UC-23; access expires automatically.", undeliverable ? "warning" : "success", 6500);
    });
    renderStaff(); renderDeleg(); renderGuests();
  };

  /* ========== UC-28 Roles & system rules ========== */
  S.pages["system-admin"] = function () {
    const roles = Object.assign({}, S.D.roles, shared.get("roles", {}));
    const labels = { superadmin: "Super-Administrator", admin: "Administrator", readonly: "Base User", guest: "Guest" };
    const usersOf = (r) => S.D.users.filter((u) => u.role === r && u.active);
    const tests = {};
    const cfg = S.config();
    let version = cfg.version || "v5.1";
    $("#sa-version").textContent = `Configuration version: ${version} · Applied immediately to all active sessions (FR-7.5.2) · Enforced equally on API and UI (NFR-2.8).`;
    function fillRoles(sel) {
      $("#sa-role").innerHTML = Object.keys(roles).map((r) => `<option value="${r}">${esc(labels[r] || r)}</option>`).join("");
      $("#sa-role").value = sel || "admin"; showRole();
    }
    function showRole() {
      const r = $("#sa-role").value;
      const u = usersOf(r);
      $("#sa-role-users").value = u.length ? u.map((x) => x.name).join(", ") : "No users assigned";
      $("#sa-perms").innerHTML = S.D.permissionCatalog.map((p) => `<label class="check"><input type="checkbox" value="${p[0]}" ${roles[r].includes(p[0]) ? "checked" : ""}> ${esc(p[1])}</label>`).join("");
      $("#sa-role-err").classList.add("hidden");
    }
    $("#sa-role").onchange = showRole;
    $("#sa-save-role").onclick = () => {
      const r = $("#sa-role").value, perms = $$("#sa-perms input:checked").map((x) => x.value);
      const err = (m) => { $("#sa-role-err").classList.remove("hidden"); $("span", $("#sa-role-err")).textContent = m; };
      if (r === "superadmin" && !perms.includes("system")) return err("Blocked: this change would leave the system without any active Super-Administrator able to manage roles (UC-28 5a).");
      if (perms.includes("approve25") && perms.includes("approve50")) return err("Inconsistent permissions: choose one approval limit (25% or 50%).");
      if (r === "guest" && perms.some((p) => !["viewReports", "view"].includes(p))) return err("Guest roles may only hold read-only permissions (FR-7.4).");
      const before = roles[r].length > perms.length;
      roles[r] = perms; const o = shared.get("roles", {}); o[r] = perms; shared.set("roles", o);
      $("#sa-role-err").classList.add("hidden");
      toast(`Role “${esc(labels[r] || r)}” saved and applied to ${usersOf(r).length} user(s) immediately.${before ? " Reduced permissions: in-progress actions requiring revoked permissions will be rejected." : ""}`, "success", 6500);
    };
    $("#sa-new-role").onclick = () => S.confirmDialog({ title: "Create role", html: '<div class="field"><label class="req" for="nr-role">Role name</label><input type="text" id="nr-role" placeholder="e.g. Collections Specialist"><div class="error-msg">Role names must be unique and non-empty.</div></div>', okText: "Create",
      validate: (b) => { const v = $("#nr-role", b).value.trim(); const bad = !v || Object.keys(roles).concat(Object.values(labels)).some((k) => k.toLowerCase() === v.toLowerCase()); S.setInvalid($("#nr-role", b), bad); return !bad; },
      collect: (b) => $("#nr-role", b).value.trim() }).then((name) => { if (!name) return; roles[name] = ["view"]; labels[name] = name; const o = shared.get("roles", {}); o[name] = ["view"]; shared.set("roles", o); fillRoles(name); toast(`Role “${esc(name)}” created. Select its permissions and save.`, "success"); });
    // nav
    $$("#sa-nav [data-sa]").forEach((b) => (b.onclick = () => { $$("#sa-nav [data-sa]").forEach((x) => x.classList.toggle("active", x === b)); const p = $(`[data-sa-panel=${b.dataset.sa}]`); p.scrollIntoView({ behavior: "smooth", block: "start" }); p.style.boxShadow = "0 0 0 2px var(--accent)"; setTimeout(() => (p.style.boxShadow = ""), 1200); }));
    if (location.hash) { const b = $(`[data-sa=${location.hash.slice(1)}]`); if (b) setTimeout(() => b.click(), 200); }
    // values
    function fillCfg() {
      const c = S.config();
      $("#sa-timeout").value = c.sessionTimeoutMin; $("#sa-attempts").value = c.maxFailedLogins; $("#sa-lockout").value = c.lockoutMin;
      $("#sa-th-base").value = c.thresholds.base; $("#sa-th-admin").value = c.thresholds.admin; $("#sa-th-super").value = c.thresholds.super;
      renderHolidays();
    }
    function renderHolidays() {
      const all = shared.get("holidays", { US: S.D.config.holidays.US.slice(), EU: S.D.config.holidays.EU.slice() });
      $("#sa-holidays").innerHTML = ["US", "EU"].map((r) => all[r].slice().sort().map((d) => `<span class="chip">${r} · ${fmtDate(d)} <button type="button" data-hrm="${r}|${d}" aria-label="Remove">×</button></span>`).join("")).join("");
    }
    $("#sa-holidays").addEventListener("click", (e) => { const b = e.target.closest("[data-hrm]"); if (!b) return; const [r, d] = b.dataset.hrm.split("|"); const all = shared.get("holidays", { US: S.D.config.holidays.US.slice(), EU: S.D.config.holidays.EU.slice() }); all[r] = all[r].filter((x) => x !== d); shared.set("holidays", all); renderHolidays(); });
    $("#sa-add-holiday").onclick = () => { const d = $("#sa-holiday").value; if (!d) { S.setInvalid($("#sa-holiday"), true); return; } const r = $("#sa-holiday-region").value; const all = shared.get("holidays", { US: S.D.config.holidays.US.slice(), EU: S.D.config.holidays.EU.slice() }); if (!all[r].includes(d)) all[r].push(d); shared.set("holidays", all); renderHolidays(); toast(`${fmtDate(d)} added to ${r} holidays (used by UC-19).`, "success"); };
    $$("[data-test]").forEach((b) => (b.onclick = () => {
      const k = b.dataset.test, out = $(`[data-test-result=${k}]`);
      out.innerHTML = '<span class="spinner"></span> Testing…'; b.disabled = true;
      setTimeout(() => {
        b.disabled = false;
        const ok = k === "bank" ? /^https:\/\/[^\s/]+\.[^\s/]+/.test($("#sa-bank").value) : /^[a-z0-9.-]+\.[a-z]{2,}:\d{2,5}$/i.test($("#sa-smtp").value) || /^[a-z0-9.-]+:\d{2,5}$/i.test($("#sa-smtp").value);
        tests[k] = ok;
        out.innerHTML = ok ? badge(k === "bank" ? "Success (200 OK)" : "Success — test message accepted", "success") : badge(k === "bank" ? "Failed — connection refused / invalid HTTPS endpoint" : "Failed — gateway unreachable", "danger");
      }, 900);
    }));
    ["#sa-bank", "#sa-smtp"].forEach((s) => $(s).addEventListener("input", () => { const k = s === "#sa-bank" ? "bank" : "smtp"; delete tests[k]; $(`[data-test-result=${k}]`).textContent = "Not tested since last change."; }));
    $("#sa-discard").onclick = () => { fillCfg(); fillRoles($("#sa-role").value); toast("Changes discarded. Previous configuration remains in force."); };
    $("#sa-save").onclick = async () => {
      const t = +$("#sa-timeout").value, a = +$("#sa-attempts").value, l = +$("#sa-lockout").value;
      let ok = S.setInvalid($("#sa-timeout"), !(t >= 1 && t <= 240));
      ok = S.setInvalid($("#sa-attempts"), !(a >= 1 && a <= 10)) && ok;
      ok = S.setInvalid($("#sa-lockout"), !(l >= 1 && l <= 1440)) && ok;
      const th = { base: +$("#sa-th-base").value, admin: +$("#sa-th-admin").value, super: +$("#sa-th-super").value };
      const thBad = !(th.base >= 0 && th.base <= th.admin && th.admin <= th.super && th.super <= 100);
      $("#sa-th-err").style.display = thBad ? "block" : "none"; if (thBad) ok = false;
      const remBad = !/^\s*\d+(\s*,\s*\d+)*\s*$/.test($("#sa-reminders").value);
      ok = S.setInvalid($("#sa-reminders"), remBad) && ok;
      if (!ok) { toast("Invalid values were not saved. Fix the highlighted fields — the previous configuration stays in force.", "error"); return; }
      const failed = Object.keys(tests).filter((k) => tests[k] === false);
      if (failed.length) {
        const go = await S.confirmDialog({ title: "Connection test failed", html: `<div class="alert warning">${ic("alert")}<span>The ${failed.map((k) => (k === "bank" ? "Banking API" : "Notification Gateway")).join(" and ")} connection test failed. The previous integration settings will be kept unless you explicitly confirm.</span></div>`, okText: "Save anyway", okClass: "btn-danger", cancelText: "Keep previous settings" });
        if (!go) return;
      }
      const n = (parseFloat(version.slice(1)) + 0.1).toFixed(1);
      version = "v" + n;
      const o = shared.get("config", {}); Object.assign(o, { sessionTimeoutMin: t, maxFailedLogins: a, lockoutMin: l, thresholds: th, version }); shared.set("config", o);
      $("#sa-version").textContent = `Configuration version: ${version} (saved by ${me.name}) · Applied immediately to all active sessions (FR-7.5.2) · Enforced equally on API and UI (NFR-2.8).`;
      toast(`Configuration ${version} saved and applied. Previous and new values are logged.`, "success");
    };
    fillRoles(); fillCfg();
  };
})();

/* ---------- Boot ---------- */
(function () {
  "use strict";
  const S = window.S;
  async function boot() {
    if (S.shared && typeof S.shared.syncFromServer === "function") {
      await S.shared.syncFromServer();
    }
    if (S.initShell() === false) return;
    S.initTabs(document);
    S.initCounters();
    S.initGates();
    const fn = S.pages[S.PAGE];
    if (fn) {
      try { fn(); } catch (e) { console.error(e); S.toast("Something went wrong loading this screen. Reload to try again.", "error"); }
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();

