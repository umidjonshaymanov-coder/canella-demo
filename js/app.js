/* CANELLA Coffee & Patisserie: site application (no framework, no build step). */
(() => {
  "use strict";
  const MENU = window.CANELLA_MENU, DICT = window.CANELLA_I18N;
  const LANGS = ["uz", "ru", "en"];
  const PHONE = "+998 97 130 50 30";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const store = {
    get(k, d) { try { const v = localStorage.getItem("canella." + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem("canella." + k, JSON.stringify(v)); } catch { /* storage unavailable */ } }
  };
  const ITEMS = MENU.items, BY_ID = Object.fromEntries(ITEMS.map(i => [i.id, i]));
  const CATS = MENU.categories, CAT = Object.fromEntries(CATS.map(c => [c.id, c]));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const state = {
    lang: LANGS.includes(store.get("lang")) ? store.get("lang") : "uz",
    cat: "all", q: "",
    cart: sanitizeCart(store.get("cart", {})),
    mode: store.get("mode", "pickup") === "delivery" ? "delivery" : "pickup",
    table: null
  };
  /* table number: from the QR link (?table=N or #table=N), else from this browser session */
  const TABLE_MAX = 99;
  const validTable = v => { const n = parseInt(v, 10); return n >= 1 && n <= TABLE_MAX ? n : null; };
  const sess = {
    get(k) { try { return sessionStorage.getItem("canella." + k); } catch { return null; } },
    set(k, v) { try { if (v == null) sessionStorage.removeItem("canella." + k); else sessionStorage.setItem("canella." + k, String(v)); } catch { /* storage unavailable */ } }
  };
  const tableFromLink = validTable(new URLSearchParams(location.search).get("table") ?? (location.hash.match(/table=(\d{1,3})/) || [])[1]);
  state.table = tableFromLink ?? validTable(sess.get("table"));
  if (state.table) { state.mode = "table"; sess.set("table", state.table); }
  function sanitizeCart(c) { const o = {}; if (c && typeof c === "object") for (const [k, v] of Object.entries(c)) if (BY_ID[k] && Number.isInteger(v) && v > 0 && v < 100) o[k] = v; return o; }

  /* ---------- i18n helpers ---------- */
  const t = (k, vars) => { let s = (DICT[state.lang] && DICT[state.lang][k]) ?? DICT.uz[k] ?? k; if (vars) for (const [a, b] of Object.entries(vars)) s = s.replace("{" + a + "}", b); return s; };
  const nm = i => i.name[state.lang];
  const cn = id => CAT[id].name[state.lang];
  const group = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, state.lang === "en" ? "," : " ");
  const price = n => t("price", { p: group(n) });
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = s => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[ʻʼ'’‘`´"«»“”]/g, "").replace(/ё/g, "е").replace(/\s+/g, " ").trim();
  const SEARCH = ITEMS.map(i => ({ id: i.id, s: norm([i.name.uz, i.name.ru, i.name.en, ...Object.values(CAT[i.cat].name)].join(" ")) }));

  function applyI18n() {
    const L = state.lang;
    document.documentElement.lang = L;
    document.title = t("meta.title");
    $('meta[name="description"]').setAttribute("content", t("meta.desc"));
    $$("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
    $$("[data-i18n-ph]").forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
    $$("[data-i18n-aria]").forEach(el => { el.setAttribute("aria-label", t(el.dataset.i18nAria)); });
    $$(".lang button").forEach((b, i) => { const on = b.dataset.lang === L; b.setAttribute("aria-pressed", on); if (on) $(".lang__pill").style.transform = `translateX(${b.offsetLeft - 4}px)`; });
    $(".num-dec").textContent = L === "en" ? "4.0" : "4,0";
    renderStrip(); renderChips(); renderMenu(); renderFeatured(); renderGallery(); renderCart(); heroShow(heroIdx, true);
    renderServices();
    if (modalItem) fillModal();
    if (lbIndex >= 0) lbShow(lbIndex, true);
    refreshDoneTexts();
  }
  function setLang(l) { if (!LANGS.includes(l) || l === state.lang) return; state.lang = l; store.set("lang", l); applyI18n(); }

  /* ---------- product card ---------- */
  const CARD_SIZES = "(max-width: 380px) 46vw, (max-width: 640px) 46vw, (max-width: 1080px) 31vw, 300px";
  const srcset = i => `${esc(i.img)} ${i.w}w, ${esc(i.img2x)} ${i.w * 2}w`;
  const imgTag = (i, { lazy = true, sizes = CARD_SIZES } = {}) =>
    `<img src="${esc(i.img)}" srcset="${srcset(i)}" sizes="${sizes}" alt="${esc(nm(i))}" width="${i.w}" height="${i.h}" ${lazy ? 'loading="lazy"' : ""} decoding="async">`;
  const plus = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  function card(i) {
    const q = state.cart[i.id] || 0;
    return `<article class="pcard" data-id="${i.id}">
      ${q ? `<span class="qtybadge" aria-hidden="true">×${q}</span>` : ""}
      <button type="button" class="pcard__img" style="--bg:${i.bg}" data-open="${i.id}" aria-label="${esc(nm(i))}: ${esc(t("card.view"))}">${imgTag(i)}</button>
      <div class="pcard__body">
        <h4 class="pcard__name">${esc(nm(i))}</h4>
        <div class="pcard__row"><span class="price">${price(i.price)}</span>
        <button type="button" class="addbtn" data-add="${i.id}" aria-label="${esc(t("modal.add"))}: ${esc(nm(i))}">${plus}<span>${esc(t("card.add"))}</span></button></div>
      </div></article>`;
  }

  /* ---------- strip ---------- */
  function renderStrip() {
    const words = [t("strip.open"), "Coffee & Patisserie", t("strip.items"), t("strip.address"), ...CATS.slice(0, 7).map(c => cn(c.id))];
    const html = words.map(w => `<span>${esc(w)}</span>`).join("");
    $("#strip").innerHTML = html + html;
  }

  /* ---------- hero ---------- */
  const HERO = ["breakfast-02", "coffee-01", "hot-07", "breakfast-01", "refreshments-06", "pasta-04"].map(id => BY_ID[id]);
  let heroIdx = 0, heroTimer = null;
  function heroShow(n, instant) {
    heroIdx = (n + HERO.length) % HERO.length;
    const i = HERO[heroIdx], wrap = $("#heroImgWrap"), img = $("#heroImg");
    const apply = () => {
      img.src = i.img2x; img.alt = nm(i); wrap.style.setProperty("--bg", i.bg);
      $("#heroName").textContent = nm(i); $("#heroPrice").textContent = price(i.price);
      $$("#heroDots b").forEach((d, k) => d.classList.toggle("on", k === heroIdx));
    };
    if (instant || reduced) { apply(); return; }
    wrap.classList.add("swap");
    setTimeout(() => { apply(); img.decode?.().catch(() => {}).finally(() => wrap.classList.remove("swap")); }, 380);
  }
  function heroInit() {
    $("#heroDots").innerHTML = HERO.map(() => "<b></b>").join("");
    const b1 = BY_ID["breakfast-15"], b2 = BY_ID["coffee-14"];
    $("#heroBack1").src = b1.img2x; $("#heroBack2").src = b2.img2x;
    heroShow(0, true);
    const start = () => { if (!reduced) heroTimer = setInterval(() => heroShow(heroIdx + 1), 5200); };
    start();
    const stage = $("#heroStage");
    stage.addEventListener("mouseenter", () => clearInterval(heroTimer));
    stage.addEventListener("mouseleave", () => { clearInterval(heroTimer); start(); });
    $("#heroExplore").addEventListener("click", () => openModal(HERO[heroIdx].id));
  }

  /* ---------- featured ---------- */
  const FEAT_DISH = ["breakfast-01", "breakfast-02", "hot-07", "hot-03", "pasta-04", "soups-02", "salads-01", "breakfast-15"];
  const FEAT_COF = ["coffee-01", "coffee-07", "coffee-06", "coffee-14", "coffee-05", "coffee-04"];
  function renderFeatured() {
    $("#featDishes").innerHTML = FEAT_DISH.map(id => card(BY_ID[id])).join("");
    $("#featCoffee").innerHTML = FEAT_COF.map(id => card(BY_ID[id])).join("");
  }

  /* ---------- menu ---------- */
  function renderChips() {
    const all = [{ id: "all", n: ITEMS.length, label: t("menu.all") }, ...CATS.map(c => ({ id: c.id, n: ITEMS.filter(i => i.cat === c.id).length, label: cn(c.id) }))];
    $("#chips").innerHTML = all.map(c => `<button type="button" class="chip" role="tab" data-cat="${c.id}" aria-selected="${state.cat === c.id}">${esc(c.label)} <small>${c.n}</small></button>`).join("");
  }
  function visibleItems() {
    let list = state.cat === "all" ? ITEMS : ITEMS.filter(i => i.cat === state.cat);
    const q = norm(state.q);
    if (q) { const ok = new Set(SEARCH.filter(s => q.split(" ").every(w => s.s.includes(w))).map(s => s.id)); list = list.filter(i => ok.has(i.id)); }
    return list;
  }
  function renderMenu() {
    const list = visibleItems(), box = $("#menuList");
    $("#searchClear").hidden = !state.q;
    $("#menuStatus").textContent = state.q ? t("menu.results", { n: list.length }) : "";
    if (!list.length) { box.innerHTML = `<div class="empty"><b>—</b>${esc(t("menu.empty"))}</div>`; return; }
    const cats = state.cat === "all" ? CATS.map(c => c.id) : [state.cat];
    box.innerHTML = cats.map(cid => {
      const its = list.filter(i => i.cat === cid);
      if (!its.length) return "";
      return `<section class="mgroup" id="cat-${cid}" aria-label="${esc(cn(cid))}">
        <div class="mgroup__head"><h3>${esc(cn(cid))}</h3><i></i><span>${its.length}</span></div>
        <div class="grid">${its.map(card).join("")}</div></section>`;
    }).join("");
  }
  function setCat(c, scroll) {
    state.cat = c; renderChips(); renderMenu();
    const chip = $(`.chip[data-cat="${c}"]`); chip?.scrollIntoView({ block: "nearest", inline: "center", behavior: reduced ? "auto" : "smooth" });
    if (scroll) { const top = $("#menuStatus").getBoundingClientRect().top + scrollY - 140; if (scrollY > top + 10 || scrollY < top - 600) window.scrollTo({ top, behavior: reduced ? "auto" : "smooth" }); }
  }

  /* ---------- gallery + lightbox ---------- */
  const GAL = ["breakfast-01", "coffee-04", "salads-04", "hot-06", "refreshments-01", "soups-02", "tea-02", "pasta-02", "pizza-02", "breakfast-12", "burgers-02", "coffee-03", "refreshments-07", "hot-05", "sides-03", "restaurant-02", "national-01", "breakfast-02"].map(id => BY_ID[id]);
  let galObs;
  function renderGallery() {
    $("#galleryGrid").innerHTML = GAL.map((i, k) => `<button type="button" class="gitem" style="--bg:${i.bg}" data-lb="${k}" aria-label="${esc(nm(i))}">${imgTag(i, { sizes: "(max-width: 640px) 50vw, 310px" })}<span>${esc(nm(i))}</span></button>`).join("");
    galObs?.disconnect();
    galObs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); galObs.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
    $$(".gitem").forEach(g => galObs.observe(g));
  }
  let lbIndex = -1, lbReturn = null;
  function lbShow(n, instant) {
    lbIndex = (n + GAL.length) % GAL.length;
    const i = GAL[lbIndex], img = $("#lbImg");
    const apply = () => { img.src = i.img2x; img.alt = nm(i); img.width = i.w; img.height = i.h; $("#lbCap").innerHTML = `${esc(nm(i))}<small>${esc(cn(i.cat))} · ${price(i.price)} · ${lbIndex + 1}/${GAL.length}</small>`; };
    if (instant || reduced) { apply(); return; }
    img.classList.add("swap"); setTimeout(() => { apply(); img.decode?.().catch(() => {}).finally(() => img.classList.remove("swap")); }, 220);
  }
  function lbOpen(n) { lbReturn = document.activeElement; const lb = $("#lb"); lb.hidden = false; lbShow(n, true); requestAnimationFrame(() => lb.classList.add("open")); lockScroll(true); $("#lbNext").focus(); }
  function lbClose() { const lb = $("#lb"); lb.classList.remove("open"); setTimeout(() => { lb.hidden = true; }, 300); lbIndex = -1; lockScroll(false); lbReturn?.focus(); }

  /* ---------- overlays ---------- */
  let openOverlay = null, returnFocus = null;
  function lockScroll(on) { document.documentElement.style.overflow = on ? "hidden" : ""; }
  function showOverlay(el) {
    returnFocus = document.activeElement; openOverlay = el; el.hidden = false; lockScroll(true);
    requestAnimationFrame(() => { el.classList.add("open"); (el.querySelector("[data-autofocus]") || el.querySelector("button, a, input"))?.focus({ preventScroll: true }); });
  }
  function hideOverlay(el = openOverlay) {
    if (!el) return; el.classList.remove("open"); lockScroll(false);
    setTimeout(() => { el.hidden = true; if (el.id === "resm") restoreReserve(); }, 380); openOverlay = null; modalItem = null; returnFocus?.focus?.({ preventScroll: true });
  }
  function trapTab(e, root) {
    const f = $$('button:not([disabled]), a[href], input, textarea, select, [tabindex]:not([tabindex="-1"])', root).filter(x => x.offsetParent !== null);
    if (!f.length) return; const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
    else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
  }

  /* ---------- product modal ---------- */
  let modalItem = null, modalQty = 1;
  function fillModal() {
    const i = modalItem;
    $("#pmImgWrap").style.setProperty("--bg", i.bg);
    const img = $("#pmImg"); img.src = i.img2x; img.alt = nm(i); img.width = i.w; img.height = i.h;
    $("#pmCat").textContent = cn(i.cat); $("#pmName").textContent = nm(i); $("#pmPrice").textContent = price(i.price);
    $("#pmOrig").textContent = i.name.ru; $("#pmQty").textContent = modalQty; $("#pmSum").textContent = price(i.price * modalQty);
  }
  function openModal(id) { modalItem = BY_ID[id]; if (!modalItem) return; modalQty = 1; fillModal(); showOverlay($("#pModal")); }

  /* ---------- cart ---------- */
  const cartCount = () => Object.values(state.cart).reduce((a, b) => a + b, 0);
  const cartTotal = () => Object.entries(state.cart).reduce((a, [id, q]) => a + BY_ID[id].price * q, 0);
  function saveCart() { store.set("cart", state.cart); }
  function addToCart(id, q = 1, btn) {
    state.cart[id] = Math.min(99, (state.cart[id] || 0) + q); saveCart(); renderCart(); refreshBadges(id);
    toast(t("toast.added", { name: nm(BY_ID[id]) }));
    const cb = $("#cartOpen"); cb.classList.remove("bump"); void cb.offsetWidth; cb.classList.add("bump");
    if (btn) { btn.classList.add("ok"); const s = btn.querySelector("span"); const prev = s?.textContent; if (s) s.textContent = "✓"; setTimeout(() => { btn.classList.remove("ok"); if (s) s.textContent = prev; }, 1100); }
  }
  function setQty(id, q) { if (q <= 0) delete state.cart[id]; else state.cart[id] = Math.min(99, q); saveCart(); renderCart(); refreshBadges(id); }
  function refreshBadges(id) {
    $$(`.pcard[data-id="${id}"]`).forEach(c => { c.querySelector(".qtybadge")?.remove(); const q = state.cart[id]; if (q) c.insertAdjacentHTML("afterbegin", `<span class="qtybadge" aria-hidden="true">×${q}</span>`); });
  }
  let cartView = "list";
  function renderCart() {
    const n = cartCount(), total = cartTotal();
    const cc = $("#cartCount"); cc.textContent = n; cc.classList.toggle("on", n > 0);
    $("#fab").hidden = n === 0; $("#fabCount").textContent = n; $("#fabTotal").textContent = price(total);
    $("#cartItemsLbl").textContent = n ? t("cart.items", { n }) : "";
    const body = $("#cartBody"), foot = $("#cartFoot");
    if (cartView === "done") return;
    if (!n) {
      body.innerHTML = `<div class="cempty"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 8Z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/></svg><b>${esc(t("cart.empty"))}</b><p>${esc(t("cart.emptySub"))}</p><a class="btn btn--wine" href="#menu" data-close>${esc(t("cart.toMenu"))}</a></div>`;
      foot.innerHTML = ""; return;
    }
    body.innerHTML = Object.entries(state.cart).map(([id, q]) => { const i = BY_ID[id]; return `<div class="citem">
      <img src="${esc(i.img)}" alt="" width="${i.w}" height="${i.h}" loading="lazy" style="--bg:${i.bg}">
      <div><p class="citem__name">${esc(nm(i))}</p><span class="citem__price">${price(i.price)}</span></div>
      <div class="citem__ctl"><span class="citem__sum">${price(i.price * q)}</span>
        <div class="mini"><button type="button" data-q="${id}" data-d="-1" aria-label="${esc(t(q === 1 ? "cart.remove" : "cart.dec"))}: ${esc(nm(i))}">${q === 1 ? "×" : "−"}</button><span>${q}</span><button type="button" data-q="${id}" data-d="1" aria-label="${esc(t("cart.inc"))}: ${esc(nm(i))}">+</button></div></div></div>`; }).join("");
    const tableMode = state.mode === "table" && !!state.table;
    const keep = id => esc($("#" + id)?.value ?? store.get("draft", {})[id] ?? "");
    foot.innerHTML = `
      <div class="demo"><span class="demo__tag">${esc(t("demo.badge"))}</span><p>${esc(t(tableMode ? "demo.table" : "demo.order"))}</p></div>
      <span class="lbl">${esc(t("cart.mode"))}</span>
      <div class="seg${state.table ? " seg--3" : ""}" role="group" aria-label="${esc(t("cart.mode"))}">${state.table ? `<button type="button" data-mode="table" aria-pressed="${tableMode}">${esc(t("tb.table", { n: state.table }))}</button>` : ""}<button type="button" data-mode="pickup" aria-pressed="${state.mode === "pickup"}">${esc(t("cart.pickup"))}</button><button type="button" data-mode="delivery" aria-pressed="${state.mode === "delivery"}">${esc(t("cart.delivery"))}</button></div>
      <form id="orderForm" class="cform" novalidate>
        ${tableMode ? `<div class="field"><label for="oTable">${esc(t("tb.pick"))}</label><input id="oTable" type="number" min="1" max="${TABLE_MAX}" inputmode="numeric" required value="${state.table}"><small class="err"></small></div>` : `
        <div class="field"><label for="oName">${esc(t("res.name"))}</label><input id="oName" autocomplete="name" required maxlength="60" value="${keep("oName")}"><small class="err"></small></div>
        <div class="field"><label for="oPhone">${esc(t("res.phone"))}</label><input id="oPhone" type="tel" inputmode="tel" autocomplete="tel" required placeholder="+998 __ ___ __ __" value="${keep("oPhone")}"><small class="err"></small></div>`}
        ${state.mode === "delivery" ? `<div class="field"><label for="oAddr">${esc(t("cart.address"))}</label><input id="oAddr" autocomplete="street-address" required maxlength="160" value="${keep("oAddr")}"><small class="err"></small></div>` : ""}
        <div class="field"><label for="oNote">${esc(t("cart.comment"))}</label><input id="oNote" maxlength="200" value="${keep("oNote")}"></div>
        <div class="ctotal"><span>${esc(t("cart.subtotal"))}</span><b>${price(total)}</b></div>
        ${state.mode === "delivery" ? `<p class="cnote">${esc(t("cart.deliveryNote"))}</p>` : ""}
        <button class="btn btn--wine btn--block" type="submit">${esc(t("cart.checkout"))} <span class="demo__tag demo__tag--in">${esc(t("demo.badge"))}</span></button>
      </form>
      <button type="button" class="clear" id="cartClear">${esc(t("cart.clear"))}</button>`;
  }
  function saveDraft() { const d = {}; ["oName", "oPhone", "oAddr", "oNote"].forEach(id => { const el = $("#" + id); if (el) d[id] = el.value; }); store.set("draft", { ...store.get("draft", {}), ...d }); }
  function orderText() {
    const lines = Object.entries(state.cart).map(([id, q]) => `• ${nm(BY_ID[id])} × ${q} = ${price(BY_ID[id].price * q)}`);
    const d = store.get("draft", {});
    return [`Canella Coffee & Patisserie — ${t("cart.title")}`, "", ...lines, "", `${t("cart.subtotal")}: ${price(cartTotal())}`,
      `${t("cart.mode")}: ${state.mode === "table" ? t("tb.table", { n: state.table }) : t(state.mode === "delivery" ? "cart.delivery" : "cart.pickup")}`,
      ...(state.mode === "table" ? [] : [`${t("res.name")}: ${d.oName || ""}`, `${t("res.phone")}: ${d.oPhone || ""}`]),
      state.mode === "delivery" ? `${t("cart.address")}: ${d.oAddr || ""}` : "", d.oNote ? `${t("cart.comment")}: ${d.oNote}` : ""].filter((l, k, a) => l !== "" || a[k - 1] !== "").join("\n").trim();
  }
  function showOrderDone() {
    cartView = "done";
    $("#cartBody").innerHTML = `<div class="done" tabindex="-1" id="orderDone"><div class="done__ic" aria-hidden="true">!</div><h3 class="h3">${esc(t(state.mode === "table" ? "order.tDoneTitle" : "order.doneTitle"))}</h3><p>${esc(t(state.mode === "table" ? "order.tDoneText" : "order.doneText"))}</p><pre class="done__txt" id="orderTxt">${esc(orderText())}</pre>
      <div class="done__act"><a class="btn btn--wine" href="tel:+998971305030">${esc(t("act.call"))} · ${PHONE}</a><button type="button" class="btn btn--line-dark" data-copy="orderTxt">${esc(t("act.copy"))}</button><a class="btn btn--line-dark" href="https://www.instagram.com/canella.cafe/" target="_blank" rel="noopener">${esc(t("act.ig"))}</a><button type="button" class="btn btn--text" id="orderBack">${esc(t("act.back"))}</button></div></div>`;
    $("#cartFoot").innerHTML = ""; $("#orderDone").focus();
  }

  /* ---------- forms ---------- */
  const digits = s => s.replace(/\D/g, "");
  function fieldErr(input, msg) { const f = input.closest(".field"); f.classList.toggle("bad", !!msg); f.querySelector(".err").textContent = msg || ""; input.setAttribute("aria-invalid", msg ? "true" : "false"); return !msg; }
  function checkPhone(el) { const d = digits(el.value); return fieldErr(el, !el.value.trim() ? t("err.req") : d.length < 9 || d.length > 12 ? t("err.phone") : ""); }
  function checkReq(el) { return fieldErr(el, el.value.trim() ? "" : t("err.req")); }
  function phoneMask(el) {
    el.addEventListener("input", () => {
      let d = digits(el.value); if (!d) { el.value = ""; return; }
      if (!d.startsWith("998") && d.length <= 9) d = "998" + d; d = d.slice(0, 12);
      const p = [d.slice(0, 3), d.slice(3, 5), d.slice(5, 8), d.slice(8, 10), d.slice(10, 12)].filter(Boolean);
      el.value = "+" + p.join(" ");
    });
  }
  const pad = n => String(n).padStart(2, "0");
  const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  let resData = null;
  function resText() {
    if (!resData) return "";
    const r = resData;
    return [`Canella Coffee & Patisserie — ${t("res.title")}`, "", `${t("res.name")}: ${r.name}`, `${t("res.phone")}: ${r.phone}`, `${t("res.date")}: ${r.date}`, `${t("res.time")}: ${r.time}`, `${t("res.guests")}: ${r.guests}`, r.notes ? `${t("res.notes")}: ${r.notes}` : ""].filter(Boolean).join("\n");
  }
  function refreshDoneTexts() { if (resData) $("#resText").textContent = resText(); if (cartView === "done" && $("#orderTxt")) showOrderDone(); }
  function initReservation() {
    const f = $("#resForm"), date = $("#rDate"), time = $("#rTime"), guests = $("#rGuests");
    date.min = todayISO(); phoneMask($("#rPhone"));
    f.addEventListener("click", e => { const b = e.target.closest("[data-step]"); if (!b) return; guests.value = Math.max(1, Math.min(30, (parseInt(guests.value, 10) || 0) + +b.dataset.step)); });
    f.addEventListener("submit", e => {
      e.preventDefault();
      let ok = checkReq($("#rName")); ok = checkPhone($("#rPhone")) && ok;
      ok = checkReq(date) && ok; ok = checkReq(time) && ok;
      if (date.value && time.value) { const when = new Date(`${date.value}T${time.value}`); if (when < new Date()) ok = fieldErr(time, t("err.past")) && ok; }
      const g = parseInt(guests.value, 10); ok = fieldErr(guests, g >= 1 && g <= 30 ? "" : t("err.guests")) && ok;
      if (!ok) { f.querySelector('[aria-invalid="true"]')?.focus(); return; }
      resData = { name: $("#rName").value.trim(), phone: $("#rPhone").value.trim(), date: date.value, time: time.value, guests: g, notes: $("#rNotes").value.trim() };
      $("#resText").textContent = resText(); f.hidden = true; const d = $("#resDone"); d.hidden = false; d.focus();
    });
    f.addEventListener("input", e => { if (e.target.closest(".field.bad")) fieldErr(e.target, ""); });
    $("#resBack").addEventListener("click", () => { $("#resDone").hidden = true; f.hidden = false; $("#rName").focus(); });
  }

  /* ---------- toast / copy ---------- */
  let toastT;
  function toast(msg) { const el = $("#toast"); el.textContent = msg; el.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("on"), 2400); }
  async function copyFrom(id, btn) {
    const txt = $("#" + id)?.textContent || "";
    try { await navigator.clipboard.writeText(txt); }
    catch { const r = document.createRange(); r.selectNodeContents($("#" + id)); const s = getSelection(); s.removeAllRanges(); s.addRange(r); try { document.execCommand("copy"); } catch { /* user can copy the selection */ } }
    const old = btn.textContent; btn.textContent = "✓ " + t("act.copied"); setTimeout(() => { btn.textContent = old; }, 1600);
  }

  /* ---------- header / nav / reveal ---------- */
  function initChrome() {
    const hdr = $(".hdr"); const onScroll = () => hdr.classList.toggle("is-solid", scrollY > 30);
    addEventListener("scroll", onScroll, { passive: true }); onScroll();
    const nav = $("#nav"), burger = $("#navToggle");
    const setNav = open => { nav.classList.toggle("open", open); burger.setAttribute("aria-expanded", open); burger.setAttribute("aria-label", t(open ? "nav.close" : "nav.open")); lockScroll(open); };
    burger.addEventListener("click", () => setNav(!nav.classList.contains("open")));
    nav.addEventListener("click", e => { if (e.target.closest("a") && nav.classList.contains("open")) setNav(false); });
    const links = $$(".nav a"); const secs = links.map(a => $(a.getAttribute("href")));
    const spy = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(a => a.classList.toggle("is-active", a.getAttribute("href") === "#" + e.target.id)); }), { rootMargin: "-45% 0px -50% 0px" });
    secs.forEach(s => s && spy.observe(s));
    const rev = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); rev.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
    $$(".reveal").forEach(el => rev.observe(el));
    $("#year").textContent = new Date().getFullYear();
    const a1 = BY_ID["breakfast-11"], a2 = BY_ID["coffee-11"];
    [[$("#aboutImg1"), a1], [$("#aboutImg2"), a2]].forEach(([img, i]) => { img.src = i.img2x; img.parentElement.style.setProperty("--bg", i.bg); });
    // Google Maps embed: shown when the site runs top-level on its own domain (sandboxed previews block third-party frames).
    let framed = true; try { framed = window.self !== window.top; } catch { framed = true; }
    if (!framed) {
      const m = $("#map"), f = document.createElement("iframe");
      f.title = "Google Maps: Canella Coffee & Patisserie"; f.loading = "lazy"; f.referrerPolicy = "no-referrer-when-downgrade";
      f.src = "https://www.google.com/maps?q=" + encodeURIComponent("Canella Coffee & Patisserie, Mirobod ko'chasi 12, Toshkent") + "&z=17&output=embed";
      f.addEventListener("load", () => m.classList.add("has-embed")); m.appendChild(f);
    }
  }

  /* ---------- services: reserve · order online · order from table · events ---------- */
  function openCart() { cartView = "list"; renderCart(); showOverlay($("#cart")); }
  // close the open dialog (if any), then open the next one once it has faded
  function swapOverlay(next) { if (openOverlay) { hideOverlay(openOverlay); setTimeout(next, 260); } else next(); }
  const svcIcon = name => $(`.svcard[data-svc="${name}"] .svcard__ic svg`)?.outerHTML || "";
  const defaultMode = () => store.get("mode", "pickup") === "delivery" ? "delivery" : "pickup";

  // reservation: the existing form card is shown inside the modal while it is open, then returned to its section
  function goReserve() {
    const cf = $("#reserve .card-form");
    if (cf) { $("#resmBody").appendChild(cf); cf.classList.add("in"); }
    showOverlay($("#resm"));
    setTimeout(() => ($("#resForm").hidden ? $("#resDone") : $("#rName")).focus({ preventScroll: true }), 60);
  }
  function restoreReserve() { const cf = $("#resmBody .card-form"); if (cf) $("#reserve .reserve__grid").appendChild(cf); }

  /* table mode */
  function setTable(n) {
    state.table = n; sess.set("table", n);
    if (n) state.mode = "table"; else if (state.mode === "table") state.mode = defaultMode();
    renderTableUI(); if (cartView !== "done") renderCart();
  }
  function renderTableUI() {
    const n = state.table;
    $("#tableBar").hidden = !n; if (n) $("#tbBarNo").textContent = t("tb.table", { n });
    $("#tbOn").hidden = !n; $("#tbForm").hidden = !!n; if (n) $("#tbNo").textContent = n;
  }
  const siteBase = () => location.href.split(/[?#]/)[0];
  const tableURL = n => `${siteBase()}?table=${n}`;
  function qrSvg(text) {
    if (typeof window.qrcode !== "function") return "";
    const q = window.qrcode(0, "M"); q.addData(text); q.make();
    return q.createSvgTag({ cellSize: 4, margin: 16, scalable: true });
  }
  const qrCount = () => Math.max(1, Math.min(60, parseInt($("#tbCount").value, 10) || 10));
  function renderQR() {
    $("#qrGrid").innerHTML = Array.from({ length: qrCount() }, (_, k) => {
      const n = k + 1, svg = qrSvg(tableURL(n));
      return `<figure class="qr"><a href="data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}" download="canella-table-${n}.svg" aria-label="${esc(t("tb.dl", { n }))}" title="${esc(tableURL(n))}">${svg}</a><figcaption>${esc(t("tb.table", { n }))}</figcaption></figure>`;
    }).join("");
  }
  function printQR() {
    $("#qrPrint").innerHTML = Array.from({ length: qrCount() }, (_, k) => `<figure>${qrSvg(tableURL(k + 1))}<figcaption>${esc(t("tb.table", { n: k + 1 }))}</figcaption><small>Canella Coffee &amp; Patisserie</small></figure>`).join("");
    const root = document.documentElement, done = () => { root.classList.remove("print-qr"); removeEventListener("afterprint", done); };
    root.classList.add("print-qr"); addEventListener("afterprint", done);
    try { window.print(); } catch { done(); }
  }
  let lastWaiter = null;
  const waiterHTML = kind => `<b>${esc(t(kind === "bill" ? "tb.billTitle" : "tb.callTitle"))}</b>${state.table ? esc(t("tb.table", { n: state.table })) + ". " : ""}${esc(t("tb.callText"))} <a href="tel:+998971305030">${PHONE}</a>`;
  function callWaiter(kind, fromPick) {
    lastWaiter = kind;
    const show = id => { const m = $(id); m.innerHTML = waiterHTML(kind); m.hidden = false; };
    if (fromPick) { show("#pkMsg"); return; }
    if (openOverlay === $("#tbl")) show("#tbMsg"); else swapOverlay(() => { openTable(); if (state.table) show("#tbMsg"); });
  }
  function openTable() { renderTableUI(); renderQR(); $("#tbMsg").hidden = true; showOverlay($("#tbl")); }

  /* order picker: all 111 items, shared cart */
  let pkMode = "online", pkCat = "all", pkQ = "";
  function openPick(mode) {
    pkMode = mode === "table" && state.table ? "table" : "online";
    state.mode = pkMode === "table" ? "table" : (state.mode === "table" ? defaultMode() : state.mode);
    pkCat = "all"; pkQ = ""; $("#pkSearch").value = "";
    renderPick(); showOverlay($("#pick")); $("#pkList").scrollTop = 0;
  }
  function pkCtl(i) {
    const q = state.cart[i.id] || 0, n = esc(nm(i));
    return q ? `<div class="mini"><button type="button" data-pq="${i.id}" data-d="-1" aria-label="${esc(t(q === 1 ? "cart.remove" : "cart.dec"))}: ${n}">${q === 1 ? "×" : "−"}</button><span aria-live="polite">${q}</span><button type="button" data-pq="${i.id}" data-d="1" aria-label="${esc(t("cart.inc"))}: ${n}">+</button></div>`
      : `<button type="button" class="padd" data-pq="${i.id}" data-d="1" aria-label="${esc(t("modal.add"))}: ${n}">${plus}${esc(t("pk.add"))}</button>`;
  }
  const pkRow = i => `<div class="prow${state.cart[i.id] ? " on" : ""}" data-pid="${i.id}"><img src="${esc(i.img)}" srcset="${srcset(i)}" sizes="56px" alt="" width="${i.w}" height="${i.h}" loading="lazy" decoding="async" style="--bg:${i.bg}"><div><p class="prow__name">${esc(nm(i))}</p><span class="prow__price">${price(i.price)}</span></div><div class="prow__ctl">${pkCtl(i)}</div></div>`;
  function pkItems() {
    let list = pkCat === "all" ? ITEMS : ITEMS.filter(i => i.cat === pkCat);
    const q = norm(pkQ);
    if (q) { const ok = new Set(SEARCH.filter(s => q.split(" ").every(w => s.s.includes(w))).map(s => s.id)); list = list.filter(i => ok.has(i.id)); }
    return list;
  }
  function renderPickList() {
    const list = pkItems(), cats = pkCat === "all" ? CATS.map(c => c.id) : [pkCat];
    $("#pkChips").innerHTML = [{ id: "all", n: ITEMS.length, label: t("menu.all") }, ...CATS.map(c => ({ id: c.id, n: ITEMS.filter(i => i.cat === c.id).length, label: cn(c.id) }))]
      .map(c => `<button type="button" class="chip" role="tab" data-pcat="${c.id}" aria-selected="${pkCat === c.id}">${esc(c.label)} <small>${c.n}</small></button>`).join("");
    $("#pkList").innerHTML = list.length ? cats.map(cid => { const its = list.filter(i => i.cat === cid); return its.length ? `<section class="pgroup" aria-label="${esc(cn(cid))}"><h3>${esc(cn(cid))} <small>${its.length}</small></h3><div class="prows">${its.map(pkRow).join("")}</div></section>` : ""; }).join("")
      : `<div class="empty"><b>—</b>${esc(t("menu.empty"))}</div>`;
  }
  function renderPickFoot() {
    const n = cartCount(), old = $("#pkMsg"), msg = old && !old.hidden ? waiterHTML(lastWaiter) : "";
    $("#pkFoot").innerHTML = `<div class="wmsg" id="pkMsg" role="status" ${msg ? "" : "hidden"}>${msg}</div>
      <div class="pick__sum"><span>${esc(n ? t("cart.items", { n }) : t("pk.none"))}</span><b>${price(cartTotal())}</b></div>
      ${pkMode === "table" ? `<button type="button" class="btn btn--line-dark" data-waiter="call">${esc(t("tb.waiter"))}</button>` : ""}
      <button type="button" class="btn btn--wine" id="pkGo" ${n ? "" : "disabled"}>${esc(t("pk.checkout"))} →</button>`;
  }
  function renderPick() {
    $("#pkTitle").textContent = pkMode === "table" ? t("pk.table", { n: state.table }) : t("pk.online");
    $("#pkIc").innerHTML = svcIcon(pkMode === "table" ? "table" : "order");
    renderPickList(); renderPickFoot();
  }
  function updatePkRow(id) {
    const row = $(`.prow[data-pid="${id}"]`); if (!row) return;
    row.classList.toggle("on", !!state.cart[id]); row.querySelector(".prow__ctl").innerHTML = pkCtl(BY_ID[id]); renderPickFoot();
  }

  /* event planning */
  let evData = null;
  const EV_TYPES = { birthday: "ev.birthday", family: "ev.family", business: "ev.business", other: "ev.other" };
  function evText() {
    if (!evData) return ""; const r = evData;
    return [`Canella Coffee & Patisserie — ${t("ev.title")}`, "", `${t("ev.type")}: ${t(EV_TYPES[r.type])}`, `${t("res.name")}: ${r.name}`, `${t("res.phone")}: ${r.phone}`,
      `${t("res.date")}: ${r.date}`, `${t("res.time")}: ${r.time}`, `${t("res.guests")}: ${r.guests}`, r.req ? `${t("ev.req")}: ${r.req}` : ""].filter(Boolean).join("\n");
  }
  function openEvent() { if (!evData) { $("#evDone").hidden = true; $("#evForm").hidden = false; } showOverlay($("#evm")); }
  function initEvent() {
    const f = $("#evForm"), date = $("#eDate"), time = $("#eTime"), guests = $("#eGuests"), radios = $$('input[name="evType"]', f);
    date.min = todayISO(); phoneMask($("#ePhone"));
    f.addEventListener("click", e => { const b = e.target.closest("[data-step]"); if (b) guests.value = Math.max(1, Math.min(200, (parseInt(guests.value, 10) || 0) + +b.dataset.step)); });
    f.addEventListener("change", e => { if (e.target.name === "evType") fieldErr(radios[0], ""); });
    f.addEventListener("input", e => { if (e.target.closest(".field.bad")) fieldErr(e.target, ""); });
    f.addEventListener("submit", e => {
      e.preventDefault();
      const ty = radios.find(r => r.checked);
      let ok = fieldErr(radios[0], ty ? "" : t("err.evType"));
      ok = checkReq($("#eName")) && ok; ok = checkPhone($("#ePhone")) && ok;
      ok = checkReq(date) && ok; ok = checkReq(time) && ok;
      if (date.value && time.value && new Date(`${date.value}T${time.value}`) < new Date()) ok = fieldErr(time, t("err.past")) && ok;
      const g = parseInt(guests.value, 10); ok = fieldErr(guests, g >= 1 && g <= 200 ? "" : t("err.evGuests")) && ok;
      if (!ok) { f.querySelector('[aria-invalid="true"]')?.focus(); return; }
      evData = { type: ty.value, name: $("#eName").value.trim(), phone: $("#ePhone").value.trim(), date: date.value, time: time.value, guests: g, req: $("#eReq").value.trim() };
      $("#evText").textContent = evText(); f.hidden = true; const d = $("#evDone"); d.hidden = false; d.focus();
      $("#evm .dialog").scrollTop = 0;
    });
    $("#evBack").addEventListener("click", () => { evData = null; $("#evDone").hidden = true; f.hidden = false; $("#eName").focus(); });
  }

  function renderServices() {
    if (!$("#tbl").hidden) { renderQR(); if (!$("#tbMsg").hidden) $("#tbMsg").innerHTML = waiterHTML(lastWaiter); }
    renderTableUI();
    if (!$("#pick").hidden) { const st = $("#pkList").scrollTop; renderPick(); $("#pkList").scrollTop = st; }
    if (evData) $("#evText").textContent = evText();
  }
  function initServices() {
    document.addEventListener("click", e => {
      const s = e.target.closest("[data-svc]");
      if (s) { const k = s.dataset.svc; if (k === "reserve") goReserve(); else if (k === "order") openPick("online"); else if (k === "table") openTable(); else if (k === "event") openEvent(); return; }
      const tb = e.target.closest("[data-tb]");
      if (tb) {
        const a = tb.dataset.tb;
        if (a === "menu") swapOverlay(() => openPick("table"));
        else if (a === "leave") { setTable(null); toast(t("tb.leave") + " ✓"); }
        else if (a === "change") { $("#tbOn").hidden = true; $("#tbForm").hidden = false; const i = $("#tbInput"); i.value = state.table || ""; i.focus(); }
        return;
      }
      const w = e.target.closest("[data-waiter]"); if (w) callWaiter(w.dataset.waiter, !!w.closest("#pick"));
    });
    $("#tbForm").addEventListener("submit", e => {
      e.preventDefault(); const inp = $("#tbInput"), n = validTable(inp.value);
      if (!fieldErr(inp, n ? "" : t("err.table"))) { inp.focus(); return; }
      setTable(n); $("#tbMsg").hidden = true; $('#tbOn [data-tb="menu"]').focus();
    });
    $("#tbInput").addEventListener("input", e => fieldErr(e.target, ""));
    let qt; $("#tbCount").addEventListener("input", () => { clearTimeout(qt); qt = setTimeout(renderQR, 200); });
    $("#tbPrint").addEventListener("click", printQR);
    const pick = $("#pick");
    pick.addEventListener("click", e => {
      const b = e.target.closest("[data-pq]");
      if (b) {
        const id = b.dataset.pq, d = b.dataset.d; setQty(id, (state.cart[id] || 0) + +d); updatePkRow(id);
        ($(`.prow[data-pid="${id}"] [data-pq][data-d="${d}"]`) || $(`.prow[data-pid="${id}"] [data-pq]`))?.focus();
        return;
      }
      const c = e.target.closest("[data-pcat]");
      if (c) { pkCat = c.dataset.pcat; renderPickList(); $("#pkList").scrollTop = 0; $(`[data-pcat="${pkCat}"]`)?.focus(); return; }
      if (e.target.closest("#pkGo") && cartCount()) swapOverlay(openCart);
    });
    let ps; $("#pkSearch").addEventListener("input", e => { clearTimeout(ps); ps = setTimeout(() => { pkQ = e.target.value; renderPickList(); $("#pkList").scrollTop = 0; }, 120); });
    initEvent(); renderTableUI();
  }

  /* ---------- events ---------- */
  function bind() {
    $(".lang").addEventListener("click", e => { const b = e.target.closest("[data-lang]"); if (b) setLang(b.dataset.lang); });
    document.addEventListener("click", e => {
      const add = e.target.closest("[data-add]"); if (add) { addToCart(add.dataset.add, 1, add); return; }
      const op = e.target.closest("[data-open]"); if (op) { openModal(op.dataset.open); return; }
      const lb = e.target.closest("[data-lb]"); if (lb) { lbOpen(+lb.dataset.lb); return; }
      const cp = e.target.closest("[data-copy]"); if (cp) { copyFrom(cp.dataset.copy, cp); return; }
      const cl = e.target.closest("[data-close]"); if (cl) { if (cl.closest("#lb")) lbClose(); else hideOverlay(cl.closest(".overlay")); return; }
      if (e.target.classList?.contains("overlay")) hideOverlay(e.target);
    });
    $("#chips").addEventListener("click", e => { const c = e.target.closest("[data-cat]"); if (c) setCat(c.dataset.cat, true); });
    let st; $("#search").addEventListener("input", e => { clearTimeout(st); st = setTimeout(() => { state.q = e.target.value; renderMenu(); }, 120); });
    $("#searchClear").addEventListener("click", () => { $("#search").value = ""; state.q = ""; renderMenu(); $("#search").focus(); });
    // modal
    $("#pmDec").addEventListener("click", () => { modalQty = Math.max(1, modalQty - 1); fillModal(); });
    $("#pmInc").addEventListener("click", () => { modalQty = Math.min(20, modalQty + 1); fillModal(); });
    $("#pmAdd").addEventListener("click", () => { addToCart(modalItem.id, modalQty); hideOverlay($("#pModal")); });
    // cart
    $("#cartOpen").addEventListener("click", openCart); $("#fab").addEventListener("click", openCart);
    const cartEl = $("#cart");
    cartEl.addEventListener("click", e => {
      const q = e.target.closest("[data-q]"); if (q) { setQty(q.dataset.q, (state.cart[q.dataset.q] || 0) + +q.dataset.d); return; }
      const m = e.target.closest("[data-mode]"); if (m) { saveDraft(); state.mode = m.dataset.mode; if (state.mode !== "table") store.set("mode", state.mode); renderCart(); $(`[data-mode="${state.mode}"]`)?.focus(); return; }
      if (e.target.closest("#cartClear")) { state.cart = {}; saveCart(); renderCart(); ITEMS.forEach(i => refreshBadges(i.id)); return; }
      if (e.target.closest("#orderBack")) { cartView = "list"; renderCart(); }
    });
    cartEl.addEventListener("input", e => { if (e.target.id === "oPhone" && !e.target.dataset.masked) { e.target.dataset.masked = 1; } if (e.target.closest(".field.bad")) fieldErr(e.target, ""); saveDraft(); });
    cartEl.addEventListener("focusin", e => { if (e.target.id === "oPhone" && !e.target.dataset.m) { e.target.dataset.m = 1; phoneMask(e.target); } });
    cartEl.addEventListener("submit", e => {
      e.preventDefault(); saveDraft();
      let ok = true;
      if ($("#oTable")) { const n = validTable($("#oTable").value); ok = fieldErr($("#oTable"), n ? "" : t("err.table")); if (n) setTable(n, false); }
      else { ok = checkReq($("#oName")); ok = checkPhone($("#oPhone")) && ok; }
      if ($("#oAddr")) ok = checkReq($("#oAddr")) && ok;
      if (!ok) { cartEl.querySelector('[aria-invalid="true"]')?.focus(); return; }
      showOrderDone();
    });
    // lightbox
    $("#lbPrev").addEventListener("click", () => lbShow(lbIndex - 1)); $("#lbNext").addEventListener("click", () => lbShow(lbIndex + 1));
    let sx = null; const lb = $("#lb");
    lb.addEventListener("touchstart", e => { sx = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener("touchend", e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 40) lbShow(lbIndex + (dx < 0 ? 1 : -1)); sx = null; });
    lb.addEventListener("click", e => { if (e.target === lb || e.target.classList.contains("lb__fig")) lbClose(); });
    document.addEventListener("keydown", e => {
      if (lbIndex >= 0) { if (e.key === "Escape") lbClose(); else if (e.key === "ArrowRight") lbShow(lbIndex + 1); else if (e.key === "ArrowLeft") lbShow(lbIndex - 1); else if (e.key === "Tab") trapTab(e, lb); return; }
      if (openOverlay) { if (e.key === "Escape") hideOverlay(); else if (e.key === "Tab") trapTab(e, openOverlay); return; }
      if (e.key === "Escape" && $("#nav").classList.contains("open")) $("#navToggle").click();
    });
    addEventListener("resize", () => { const b = $(`.lang button[aria-pressed="true"]`); if (b) $(".lang__pill").style.transform = `translateX(${b.offsetLeft - 4}px)`; });
  }

  /* ---------- boot ---------- */
  document.documentElement.classList.remove("no-js");
  if (ITEMS.length !== 111 || CATS.length !== 13) console.warn("Canella menu: expected 111 items / 13 categories, got", ITEMS.length, CATS.length);
  // logo entrance: plays once per browser session, after the logo image is ready (never blocks the page)
  (() => {
    const root = document.documentElement; if (!root.classList.contains("lg-wait")) return;
    const im = new Image(); im.src = "img/logo-canella-gold-wide.png";
    let done = false; const go = ok => { if (done) return; done = true; if (ok) { root.classList.add("lg-play"); try { sessionStorage.setItem("canella.lgPlayed", "1"); } catch { /* ignore */ } } root.classList.remove("lg-wait"); };
    (im.decode ? im.decode() : Promise.resolve()).then(() => go(true), () => go(false));
    setTimeout(() => go(false), 1200);
  })();
  heroInit(); bind(); initChrome(); initReservation(); initServices(); applyI18n();
  if (tableFromLink) setTimeout(() => openTable(), 350);
  document.fonts?.ready.then(() => { const b = $(`.lang button[aria-pressed="true"]`); if (b) $(".lang__pill").style.transform = `translateX(${b.offsetLeft - 4}px)`; });
})();
