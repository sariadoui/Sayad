/* ===== صيّاد المنتجات — منطق الموقع ===== */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

/* ---------- الاتصال بقاعدة البيانات ----------
   المفتاح العام (publishable) آمن للموقع: البيانات محمية بقواعد RLS في Supabase. */
const SUPABASE_URL = 'https://tqnowuhnfytlqyxjbmce.supabase.co';
const SUPABASE_KEY = 'sb_publishable_uNQ0vMEV3Tr0bQmQy9oSEg_oaDZTryQ';
const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

/* =====================================================
   1. الثوابت
   ===================================================== */
const STAGES = { idea: 'فكرة', testing: 'قيد الاختبار', winner: 'رابح', rejected: 'مرفوض' };
const STAGE_HELP = {
  idea: 'منتجات أضفتها ولم تختبرها بعد. النقطة تساعدك تختار أيها تختبر أولاً.',
  testing: 'تصرف عليها إعلاناً صغيراً (50 إلى 100 د.ت) لتعرف هل تبيع فعلاً.',
  winner: 'أثبت الاختبار أنها تربح. هذه التي تضعها في متجرك وتزيد إعلاناتها.',
  rejected: 'خسرت في الاختبار أو نقطتها ضعيفة. تبقى هنا حتى لا تعيد تجربتها.',
};
const SRC = { aliexpress: 'AliExpress', google_trends: 'Google Trends', tiktok: 'TikTok', meta_ads: 'إعلانات Meta', amazon: 'Amazon', temu: 'Temu', other: 'مصدر آخر' };
const MET = { orders: 'عدد الطلبات', ad_age_days: 'عمر الإعلان (يوم)', trend_index: 'مؤشر الترند', views: 'المشاهدات', ads_count: 'عدد الإعلانات' };
const PLATFORMS = { meta: 'Meta', tiktok: 'TikTok', other: 'منصة أخرى' };
const SUPPLIERS = { import: 'استيراد', local: 'مورّد محلي' };
const DEFAULT_SETTINGS = {
  delivery_fee: 8, return_fee: 6, confirm_rate: 0.8, delivery_rate: 0.75,
  auto_categories: ['15', '6', '509', '44', '66', '1501', '26', '18', '34', '39'],
  auto_max_price_usd: 200, auto_min_orders: 100, ship_cost_tnd: 10, customs_pct: 0.3, price_multiplier: 2.5,
};
// الأصناف الرئيسية في AliExpress (المعرّف ← الاسم بالعربية)
const ALI_CATS = {
  '15': 'المنزل والحديقة', '6': 'الأجهزة المنزلية', '509': 'الهواتف وملحقاتها', '44': 'الإلكترونيات',
  '66': 'الجمال والصحة', '1501': 'الأم والطفل', '26': 'الألعاب والهوايات', '18': 'الرياضة والترفيه',
  '34': 'السيارات والدراجات', '39': 'الإنارة', '13': 'تجهيزات المنزل', '1420': 'العدّة والأدوات',
  '7': 'الحاسوب والمكتب', '36': 'المجوهرات والإكسسوارات', '1524': 'الحقائب', '1511': 'الساعات',
};
// المعايير الخمسة: [الحقل، الاسم، الحد الأقصى، اللون، الشرح]
const PARTS = [
  ['margin_pts', 'الهامش', 30, 'c1', 'يُحسب من أقصى تكلفة للطلبية'],
  ['demand_pts', 'الطلب', 25, 'c2', 'من إشارات الطلب في الأسواق الأخرى'],
  ['competition_pts', 'ضعف المنافسة', 20, 'c3', 'يرتفع كلما قلّ المنافسون في تونس'],
  ['logistics_pts', 'اللوجستيك', 15, 'c4', 'الوزن، قابلية الكسر، المقاسات'],
  ['wow_pts', 'الإبهار', 10, 'c5', 'تقييمك أنت من 0 إلى 10'],
];
const NAV = [
  ['dashboard', 'لوحة التحكم', 'الرئيسية', 'grid', true],
  ['suggestions', 'الاقتراحات', 'الاقتراحات', 'sparkles', true],
  ['products', 'المنتجات', 'المنتجات', 'box', true],
  ['tests', 'الاختبارات الإعلانية', 'الاختبارات', 'megaphone', true],
  ['competitors', 'المنافسون في تونس', 'المنافسون', 'users', false],
  ['settings', 'الإعدادات', 'الإعدادات', 'sliders', true],
];

/* =====================================================
   2. أدوات مساعدة
   ===================================================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = u => /^https?:\/\//i.test(u || '') ? esc(u) : '';
const isNum = v => v !== null && v !== undefined && v !== '' && !isNaN(v);
const fmt = v => isNum(v) ? Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 }) : '—';
const money = v => isNum(v) ? `<span dir="ltr">${fmt(v)}</span> د.ت` : '—';
const pct = v => isNum(v) ? Math.round(v * 100) + '%' : '—';
const scoreOf = p => Number(p?.total_score) || 0;
const tone = s => s >= 70 ? 'ok' : s >= 50 ? 'warn' : 'bad';
const stageOf = p => p?.status === 'shortlist' ? 'idea' : p?.status;
const isReady = p => stageOf(p) === 'idea' && scoreOf(p) >= 70;
const opts = (o, sel) => Object.entries(o).map(([k, t]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(t)}</option>`).join('');
const dateTxt = d => { if (!d) return '—'; const [y, m, dd] = String(d).slice(0, 10).split('-'); return `${+dd}/${+m}/${y}`; };
const firstWord = s => String(s || '').trim().split(/\s+/)[0] || '';
function competitorsTxt(n) {
  n = Number(n) || 0;
  if (n === 0) return 'لا منافس له';
  if (n === 1) return 'منافس واحد';
  if (n === 2) return 'منافسان';
  if (n <= 10) return `${n} منافسين`;
  return `${n} منافساً`;
}
function plural(n, one, two, few, many) {
  n = Number(n) || 0;
  if (n === 1) return one;
  if (n === 2) return two;
  return `${n} ${n >= 3 && n <= 10 ? few : many}`;
}
function weakest(p) {
  let w = null;
  for (const [k, name, max] of PARTS) { const r = (Number(p[k]) || 0) / max; if (!w || r < w.r) w = { r, name }; }
  return w?.name;
}

// الأيقونات (خطوط SVG)
const ICONS = {
  grid: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  box: '<path d="M21 16V8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="M3.3 7 12 12l8.7-5M12 22V12"/>',
  megaphone: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  sliders: '<path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4"/>',
  bulb: '<path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V16h8v-1.3A7 7 0 0 0 12 2z"/>',
  trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.7V17c0 .6-.5 1-1 1.2C7.9 18.8 7 20.2 7 22M14 14.7V17c0 .6.5 1 1 1.2 1.1.6 2 2 2 3.8M18 2H6v7a6 6 0 0 0 12 0V2z"/>',
  xcircle: '<circle cx="12" cy="12" r="9"/><path d="m15 9-6 6M9 9l6 6"/>',
  chevron: '<path d="m15 18-6-6 6-6"/>',
  back: '<path d="M5 12h14M12 5l7 7-7 7"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  link: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  filter: '<path d="M22 3H2l8 9.5V19l4 2v-8.5L22 3z"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  flag: '<path d="M4 22V4h13l-2 4 2 4H4"/>',
  sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 3v4M17 5h4M5 17v4M3 19h4"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
};
const icon = (n, s = 18) => `<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ICONS[n] || ''}</svg>`;

// صورة المنتج: الصورة الحقيقية إن وُجد رابطها، وإلا أيقونة ملوّنة حسب اسم المنتج
const TINTS = [['#EEF0FF', '#4F46E5'], ['#FFF1DB', '#B45309'], ['#E0F2FE', '#0369A1'], ['#FCE7F3', '#BE185D'], ['#DCFCE7', '#047857'], ['#EDE9FE', '#6D28D9']];
function tintOf(name) { let h = 0; for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return TINTS[h % TINTS.length]; }
function thumb(p, size = 44, cls = '') {
  const [bg, fg] = tintOf(p?.name);
  const u = safeUrl(p?.image_url);
  return `<span class="thumb ${cls}" style="width:${size}px;height:${size}px;background:${bg};color:${fg}">${icon('box', Math.round(size * 0.5))}${u ? `<img src="${u}" alt="" loading="lazy" referrerpolicy="no-referrer" data-fallback>` : ''}</span>`;
}
// إذا فشل تحميل صورة، نحذفها فتظهر الأيقونة التي تحتها
document.addEventListener('error', e => { if (e.target?.matches?.('img[data-fallback]')) e.target.remove(); }, true);

function chip(p) {
  if (isReady(p)) return '<span class="chip st-ready">جاهزة للاختبار</span>';
  const s = stageOf(p);
  return `<span class="chip st-${esc(s)}">${esc(STAGES[s] ?? s)}</span>`;
}
function dna(p) {
  return `<span class="dna">${PARTS.map(([k, , max, c]) => {
    const w = Math.max(0, Math.min(100, (Number(p[k]) || 0) / max * 100));
    return `<span class="seg" style="flex:${max}"><i style="width:${w}%;background:var(--${c})"></i></span>`;
  }).join('')}</span>`;
}
function scoreCell(p) {
  const s = scoreOf(p);
  return `<div class="score"><b class="t-${tone(s)}">${Math.round(s)}</b>${dna(p)}</div>`;
}
const legend = () => `<div class="legend"><span>الألوان تحت النقطة:</span>${PARTS.map(([, n, , c]) => `<span><i style="background:var(--${c})"></i>${n}</span>`).join('')}</div>`;
const pageHead = (title, sub, actions = '') => `<div class="page-head"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;

let toastTimer;
function toast(text, kind = '') {
  const t = $('#toast');
  t.textContent = text; t.className = kind; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 3500);
}
function fail(error) { toast(error?.message || 'حدث خطأ، حاول مرة أخرى.', 'bad'); }

// يحوّل حقول النموذج إلى كائن جاهز للحفظ (الحقول الفارغة تصبح null)
function formObj(form) {
  const o = {};
  for (const el of form.elements) {
    if (!el.name || el.tagName === 'BUTTON') continue;
    if (el.type === 'checkbox') o[el.name] = el.checked;
    else if (el.type === 'number') o[el.name] = el.value === '' ? null : Number(el.value);
    else o[el.name] = el.value.trim() === '' ? null : el.value.trim();
  }
  return o;
}

/* ---------- قائمة منسدلة بتصميم الموقع ----------
   items: [{ value, text, btn?, badge? }] — btn هو النص الظاهر في الخانة، badge رقم صغير في القائمة */
function ddHtml(id, items, value, label, ic) {
  const cur = items.find(i => i.value === value) || items[0];
  return `<div class="dd" id="${id}">
    <button type="button" class="dd-btn" aria-haspopup="listbox" aria-expanded="false" aria-label="${esc(label)}: ${esc(cur.btn || cur.text)}">
      <span class="dd-ic">${icon(ic, 16)}</span><span class="dd-val">${esc(cur.btn || cur.text)}</span><span class="dd-ic dd-arrow">${icon('down', 18)}</span>
    </button>
    <ul class="dd-list" role="listbox" aria-label="${esc(label)}" hidden>${items.map(i => `<li role="option" tabindex="-1" data-value="${esc(i.value)}" aria-selected="${i.value === cur.value}">
      <span class="dd-text">${esc(i.text)}</span>${i.badge != null ? `<span class="dd-badge">${esc(i.badge)}</span>` : ''}<span class="dd-check">${icon('check', 16)}</span></li>`).join('')}</ul>
  </div>`;
}
function ddBind(id, onChange) {
  const root = document.getElementById(id); if (!root) return;
  const btn = $('.dd-btn', root), list = $('.dd-list', root);
  const opts = () => $$('[role=option]', list);
  const open = () => {
    list.hidden = false; btn.setAttribute('aria-expanded', 'true');
    (opts().find(o => o.getAttribute('aria-selected') === 'true') || opts()[0]).focus();
  };
  const close = (back = true) => { list.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (back) btn.focus(); };
  btn.onclick = () => (list.hidden ? open() : close());
  btn.onkeydown = e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(); } };
  list.onclick = e => {
    const li = e.target.closest('[role=option]'); if (!li) return;
    close();
    if (li.getAttribute('aria-selected') !== 'true') onChange(li.dataset.value);
  };
  list.onkeydown = e => {
    const o = opts(), i = o.indexOf(document.activeElement);
    const go = n => { e.preventDefault(); o[Math.max(0, Math.min(o.length - 1, n))].focus(); };
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(o.length - 1);
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); document.activeElement.click(); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Tab') close(false);
  };
}
// الضغط خارج أي قائمة مفتوحة يغلقها
document.addEventListener('click', e => {
  $$('.dd-list:not([hidden])').forEach(l => {
    if (!l.parentElement.contains(e.target)) { l.hidden = true; l.parentElement.querySelector('.dd-btn').setAttribute('aria-expanded', 'false'); }
  });
});

/* =====================================================
   3. البيانات
   ===================================================== */
const S = { user: null, products: [], tests: [], settings: null, q: '', filter: 'all', newCount: 0, lastRun: null, fx: null };
const byId = id => S.products.find(p => p.id === id);
const latestTest = id => S.tests.find(t => t.product_id === id);   // الاختبارات مرتبة من الأحدث
const settings = () => ({ ...DEFAULT_SETTINGS, ...(S.settings || {}) });

async function loadAll() {
  const [p, t, s, c, r, fx] = await Promise.all([
    sb.from('product_scores').select('*').order('total_score', { ascending: false }),
    sb.from('ad_test_results').select('*').order('created_at', { ascending: false }),
    sb.from('settings').select('*').maybeSingle(),
    sb.from('candidates').select('id', { count: 'exact', head: true }).eq('status', 'new'),
    sb.from('fetch_runs').select('*').order('started_at', { ascending: false }).limit(1),
    sb.from('fetch_runs').select('usd_tnd').not('usd_tnd', 'is', null).order('started_at', { ascending: false }).limit(1),
  ]);
  const bad = [p, t, s].find(x => x.error);
  if (bad) fail(bad.error);
  S.products = p.data || [];
  S.tests = t.data || [];
  S.settings = s.data || null;
  S.newCount = c.count || 0;
  S.lastRun = r.data?.[0] || null;
  S.fx = Number(fx.data?.[0]?.usd_tnd) || null;
  renderSideSettings();
  renderNavBadges();
}

/* =====================================================
   4. الدخول والخروج
   ===================================================== */
const AUTH_ERRORS = {
  'Invalid login credentials': 'البريد أو كلمة السر غير صحيحة.',
  'Email not confirmed': 'أكّد بريدك الإلكتروني أولاً من الرسالة التي وصلتك.',
};
$('#authForm').addEventListener('submit', async e => {
  e.preventDefault();
  const { email, password } = formObj(e.target);
  const msg = $('#authMsg');
  msg.className = 'msg mut'; msg.textContent = 'جارٍ الدخول…';
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) { msg.className = 'msg t-bad'; msg.textContent = AUTH_ERRORS[error.message] || error.message; return; }
  msg.textContent = '';
  e.target.reset();
});

sb.auth.onAuthStateChange((event, session) => setTimeout(async () => {
  S.user = session?.user ?? null;
  $('#auth').hidden = !!session;
  $('#app').hidden = !session;
  if (session && (event === 'INITIAL_SESSION' || event === 'SIGNED_IN')) {
    renderAccount();
    $('#view').innerHTML = '<p class="empty">جارٍ التحميل…</p>';
    await loadAll();
    route();
  }
}, 0));

$('#out').onclick = () => sb.auth.signOut();

/* =====================================================
   5. الهيكل: القوائم، البحث، التنقل
   ===================================================== */
$('#sideNav').innerHTML = NAV.map(([k, t, , ic]) => `<a href="#/${k}" data-nav="${k}">${icon(ic, 19)}${t}<span class="nav-badge" data-badge="${k}" hidden></span></a>`).join('');
$('#tabNav').innerHTML = NAV.filter(n => n[4]).map(([k, , t, ic]) => `<a href="#/${k}" data-nav="${k}"><span class="pill">${icon(ic, 20)}<span class="nav-dot" data-badge="${k}" hidden></span></span>${t}</a>`).join('');
function renderNavBadges() {
  $$('[data-badge="suggestions"]').forEach(b => {
    b.hidden = !S.newCount;
    if (b.classList.contains('nav-badge')) b.textContent = S.newCount > 99 ? '99+' : S.newCount;
    b.setAttribute('aria-label', `${S.newCount} اقتراحات جديدة`);
  });
}

function renderAccount() {
  const email = S.user?.email || '';
  $('#userEmail').textContent = email;
  $('#avatar').textContent = (email[0] || '؟').toUpperCase();
}
function renderSideSettings() {
  const s = settings();
  $('#sideSet').innerHTML = `<span class="t">أرقام الحساب</span><span class="side-grid">
    <span>التوصيل <b>${fmt(s.delivery_fee)} د.ت</b></span><span>الإرجاع <b>${fmt(s.return_fee)} د.ت</b></span>
    <span>التأكيد <b>${pct(s.confirm_rate)}</b></span><span>التسليم <b>${pct(s.delivery_rate)}</b></span></span>`;
}

$('#q').addEventListener('input', () => {
  S.q = $('#q').value.trim();
  if (S.q) S.filter = 'all';   // البحث يشمل كل المراحل
  if (!location.hash.startsWith('#/products')) location.hash = '#/products';
  else viewProducts();
});
$('#add').onclick = () => openForm();

const VIEWS = { dashboard: viewDashboard, suggestions: viewSuggestions, products: viewProducts, tests: viewTests, competitors: viewCompetitors, settings: viewSettings };
function route() {
  if (!S.user) return;
  const [, name = 'dashboard', id] = location.hash.split('/');
  const nav = name === 'product' ? 'products' : (VIEWS[name] ? name : 'dashboard');
  $$('[data-nav]').forEach(a => {
    const on = a.dataset.nav === nav;
    a.classList.toggle('on', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  if (name === 'product' && id) return viewProduct(id);
  (VIEWS[name] || viewDashboard)();
}
window.addEventListener('hashchange', () => { route(); window.scrollTo(0, 0); });

// الضغط على أي سطر منتج في الجداول يفتح صفحته
document.addEventListener('click', e => {
  const tr = e.target.closest('tr[data-href]');
  if (tr && !e.target.closest('a,button')) location.hash = tr.dataset.href;
});

/* =====================================================
   6. لوحة التحكم
   ===================================================== */
function viewDashboard() {
  const ps = S.products;
  const head = pageHead('لوحة التحكم', 'أين وصلت منتجاتك، وأيها يستحق أن تصرف عليه في الإعلانات.');
  if (!ps.length) { $('#view').innerHTML = head + welcome(); $('#welcomeAdd').onclick = () => openForm(); return; }

  const count = s => ps.filter(p => stageOf(p) === s).length;
  const stage = (k, ic, num) => `<a href="#/products" data-filter="${k}" class="stage ${k}">
      <span class="top-line"><span class="ic">${icon(ic, 20)}</span><span class="name">${num ? num + '. ' : ''}${STAGES[k]}</span><b class="n">${count(k)}</b></span>
      <p>${STAGE_HELP[k]}</p></a>`;
  const arrow = `<span class="stage-arrow" aria-hidden="true">${icon('chevron', 20)}</span>`;
  const best = ps.filter(p => stageOf(p) !== 'rejected').sort((a, b) => scoreOf(b) - scoreOf(a))[0];

  $('#view').innerHTML = head + `
  <section class="card pad">
    <div class="card-head"><div class="grow"><h2>مراحل المنتج</h2><p>كل منتج يمر بهذه المراحل بالترتيب. أنت تنقله من مرحلة لأخرى حسب نتيجة الاختبار.</p></div></div>
    <div class="stages">${stage('idea', 'bulb', 1)}${arrow}${stage('testing', 'megaphone', 2)}${arrow}${stage('winner', 'trophy', 3)}${stage('rejected', 'xcircle')}</div>
  </section>
  <div class="row">
    <section class="card pad main">
      <div class="card-head"><div class="grow"><h2>كم تدفع في الإعلان لكل طلبية؟</h2><p>كل عمود هو أقصى مبلغ تدفعه لتحصل على طلبية واحدة دون خسارة. العمود الأطول أفضل.</p></div></div>
      ${chart(ps)}
    </section>
    <section class="card pad aside">
      <div class="card-head"><h2>ماذا تفعل الآن؟</h2></div>
      ${todosHtml()}
    </section>
  </div>
  <div class="row">
    <section class="card main">
      <div class="card-head" style="padding:16px 16px 0"><h2 class="grow">منتجاتك مرتبة حسب النقطة</h2><a href="#/products" style="font-size:13px;font-weight:700">عرض الكل</a></div>
      ${productTable(ps.slice(0, 6))}
      <div class="card-foot">${legend()}</div>
    </section>
    ${best ? `<section class="card aside">${bestCard(best)}</section>` : ''}
  </div>`;
  $$('.stage[data-filter]').forEach(a => a.onclick = () => { S.filter = a.dataset.filter; });
}

function welcome() {
  return `<section class="card welcome">
    <div class="grow">
      <h2>ابدأ بإضافة أول فكرة منتج</h2>
      <p class="mut" style="margin:0">الأداة تعطي كل منتج نقطة من 100، وتحسب أقصى ما يمكنك دفعه في الإعلان لكل طلبية دون خسارة.</p>
      <ol class="steps">
        <li><span>1</span><div>أضف فكرة منتج بنفسك، أو اخترها من <a href="#/suggestions">الاقتراحات</a> التي تجلبها الأداة كل صباح من AliExpress.</div></li>
        <li><span>2</span><div>سجّل إشارات الطلب من الأسواق الأخرى والمنافسين في تونس، لتصبح النقطة أدق.</div></li>
        <li><span>3</span><div>اختبر أفضل المنتجات بإعلان صغير، وسجّل النتيجة لتعرف هل هو رابح.</div></li>
      </ol>
      <button type="button" class="btn" id="welcomeAdd">${icon('plus', 16)}إضافة فكرة منتج</button>
    </div>
  </section>`;
}

function chart(ps) {
  const list = ps.filter(p => stageOf(p) !== 'rejected').slice(0, 8);
  const shown = list.length ? list : ps.slice(0, 8);
  const vals = shown.map(p => isNum(p.max_cpa) ? Number(p.max_cpa) : null);
  const max = Math.max(5, ...vals.filter(v => v != null));
  const top = Math.ceil(max / 5) * 5;
  const ticks = [0, 1, 2, 3, 4, 5].map(i => [fmt(top * i / 5), i * 20]);
  const best = Math.max(...vals.filter(v => v != null), -Infinity);
  const bars = shown.map((p, i) => {
    const v = vals[i];
    const label = `${p.name}: ${v == null ? 'غير محسوب' : fmt(v) + ' د.ت'}`;
    if (v == null) return `<a href="#/product/${esc(p.id)}" class="bar none" title="${esc(label)}" aria-label="${esc(label)}"></a>`;
    if (v <= 0) return `<a href="#/product/${esc(p.id)}" class="bar neg" title="${esc(label)}" aria-label="${esc(label)}"></a>`;
    const isTop = v === best;
    return `<a href="#/product/${esc(p.id)}" class="bar ${isTop ? 'top' : ''}" style="height:${(v / top * 100).toFixed(1)}%" title="${esc(label)}" aria-label="${esc(label)}">${isTop ? `<span class="tip">${fmt(v)} د.ت</span>` : ''}</a>`;
  }).join('');
  const names = shown.map(p => `<span title="${esc(p.name)}" class="${isNum(p.max_cpa) && p.max_cpa <= 0 ? 't-bad' : ''}">${esc(firstWord(p.name))}</span>`).join('');
  return `<div class="chart"><div class="y" aria-hidden="true">${ticks.map(([t, b]) => `<span style="bottom:${b}%">${t}</span>`).join('')}</div>
    <div class="plot"><div class="area">${bars}</div><div class="x">${names}</div></div></div>`;
}

function todos() {
  const out = [];
  if (S.newCount) out.push(['pri', 'sparkles', `${S.newCount} ${S.newCount === 1 ? 'اقتراح جديد' : 'اقتراحات جديدة'} من AliExpress`, 'منتجات تبيع الآن وتُشحن إلى تونس. راجعها وأضف ما يعجبك.', 'راجع', null, '#/suggestions']);
  const live = S.products.filter(p => stageOf(p) !== 'rejected');
  for (const p of live.filter(p => !isNum(p.sell_price) || !isNum(p.unit_cost)).slice(0, 1))
    out.push(['pri', 'edit', `أكمل بيانات ${p.name}`, 'بدون سعر البيع والتكلفة لا يمكن حساب الهامش ولا أقصى تكلفة للطلبية.', 'أكمل', p.id]);
  for (const p of live.filter(p => stageOf(p) === 'testing')) {
    const t = latestTest(p.id);
    if (!t) out.push(['warn', 'clock', `سجّل نتيجة اختبار ${p.name}`, 'لم تسجّل أي نتيجة لهذا الاختبار بعد.', 'سجّل', p.id]);
    else if (t.profitable) out.push(['ok', 'check', `${p.name}: الاختبار مربح`, `الطلبية كلّفت ${fmt(t.cost_per_lead)} د.ت والحد ${fmt(t.max_cpa)} د.ت. انقله إلى رابح إذا استمر.`, 'افتح', p.id]);
    else if (t.profitable === false) out.push(['bad', 'alert', `${p.name}: الاختبار خاسر`, `الطلبية كلّفت ${fmt(t.cost_per_lead)} د.ت، أكثر من الحد ${fmt(t.max_cpa)} د.ت.`, 'افتح', p.id]);
  }
  for (const p of live.filter(isReady).slice(0, 2))
    out.push(['pri', 'megaphone', `اختبر ${p.name}`, `نقطته ${Math.round(scoreOf(p))}، و${competitorsTxt(p.competitors)} في تونس.`, 'ابدأ', p.id]);
  for (const p of live.filter(p => isNum(p.max_cpa) && p.max_cpa <= 0).slice(0, 1))
    out.push(['bad', 'alert', `${p.name} لا يربح بهذا السعر`, 'الهامش لا يغطي مصاريف الطرد المرفوض. ارفع السعر أو ابحث عن مورّد أرخص.', 'راجع', p.id]);
  for (const p of live.filter(p => stageOf(p) === 'idea' && scoreOf(p) < 40).slice(0, 1))
    out.push(['bad', 'alert', `راجع ${p.name}`, `نقطته ${Math.round(scoreOf(p))} منخفضة، الأفضل تركه.`, 'راجع', p.id]);
  return out.slice(0, 4);
}
function todosHtml() {
  const list = todos();
  if (!list.length) return '<p class="empty"><b>لا شيء عاجل الآن</b>أضف أفكاراً جديدة أو سجّل إشارات الطلب لمنتجاتك.</p>';
  return `<div class="todos">${list.map(([t, ic, title, text, cta, id, href]) => `<a class="todo" href="${href || `#/product/${esc(id)}`}">
    <span class="ic ${t}">${icon(ic, 18)}</span><span class="tx"><b>${esc(title)}</b><small>${esc(text)}</small></span><span class="go">${cta}</span></a>`).join('')}</div>`;
}

function bestCard(p) {
  const t = latestTest(p.id);
  const [bg, fg] = tintOf(p.name);
  const u = safeUrl(p.image_url);
  const s = scoreOf(p);
  let note = '';
  if (t?.profitable) note = `<div class="note ok">${icon('check', 16)}الاختبار مربح: الطلبية كلّفت ${fmt(t.cost_per_lead)} د.ت</div>`;
  else if (t?.profitable === false) note = `<div class="note bad">${icon('alert', 16)}الاختبار خاسر: الطلبية كلّفت ${fmt(t.cost_per_lead)} د.ت</div>`;
  else if (isReady(p)) note = `<div class="note info">${icon('megaphone', 16)}جاهز لاختبار إعلاني</div>`;
  return `<div class="best">
    <div class="img" style="background:${bg};color:${fg}">${icon('box', 72)}${u ? `<img src="${u}" alt="" loading="lazy" referrerpolicy="no-referrer" data-fallback>` : ''}<span class="tag">الأعلى نقطة</span></div>
    <div style="display:flex;align-items:flex-start;gap:10px;padding:0 4px">
      <div style="flex:1;min-width:0"><h2 style="font-size:18px;font-weight:800">${esc(p.name)}</h2><div class="mut" style="font-size:13px">${esc(p.category || 'بدون صنف')}، ${esc(isReady(p) ? 'جاهزة للاختبار' : STAGES[stageOf(p)])}</div></div>
      <b class="t-${tone(s)}" style="font-size:30px;font-weight:800;line-height:1.2">${Math.round(s)}</b>
    </div>
    <div class="dark-box"><div style="flex:1"><small>أقصى تكلفة للطلبية</small><b>${money(p.max_cpa)}</b></div>
      ${t ? `<div style="text-align:end"><small>تكلفتها في آخر اختبار</small><b style="font-size:18px;color:var(--ok-l)">${money(t.cost_per_lead)}</b></div>` : ''}</div>
    ${note}
    <a href="#/product/${esc(p.id)}" class="btn soft">فتح صفحة المنتج</a>
  </div>`;
}

/* =====================================================
   7. جدول المنتجات وصفحة المنتجات
   ===================================================== */
function productTable(list, { full = false } = {}) {
  if (!list.length) return '<p class="empty"><b>لا توجد منتجات هنا</b>جرّب مرحلة أخرى أو بحثاً آخر.</p>';
  return `<div class="table-wrap"><table class="t resp">
    <thead><tr><th scope="col" style="width:${full ? 30 : 34}%">المنتج</th><th scope="col" style="width:24%">النقطة من 100</th>
      <th scope="col" class="c-hide" style="width:11%">الهامش</th><th scope="col" style="width:14%">أقصى تكلفة للطلبية</th>
      ${full ? '<th scope="col" class="c-hide" style="width:8%">منافسون</th>' : ''}<th scope="col" style="width:${full ? 13 : 17}%">المرحلة</th></tr></thead>
    <tbody>${list.map(p => `<tr data-href="#/product/${esc(p.id)}">
      <th scope="row" class="c-prod" style="font-weight:400"><div class="prod">${thumb(p)}<span><a href="#/product/${esc(p.id)}">${esc(p.name)}</a><small>${esc(p.category || 'بدون صنف')}</small></span></div></th>
      <td class="c-score">${scoreCell(p)}</td>
      <td class="c-hide">${money(p.unit_margin)}</td>
      <td class="c-cpa" style="font-weight:700"><span class="${isNum(p.max_cpa) && p.max_cpa <= 0 ? 't-bad' : ''}">${money(p.max_cpa)}</span></td>
      ${full ? `<td class="c-hide">${fmt(p.competitors)}</td>` : ''}
      <td class="c-st">${chip(p)}</td></tr>`).join('')}</tbody></table></div>`;
}

const FILTERS = [['all', 'الكل'], ['idea', 'فكرة'], ['ready', 'جاهزة للاختبار'], ['testing', 'قيد الاختبار'], ['winner', 'رابح'], ['rejected', 'مرفوض']];
function matchFilter(p, f) { return f === 'all' || (f === 'ready' ? isReady(p) : stageOf(p) === f); }

function viewProducts() {
  const q = S.q.toLowerCase();
  const list = S.products.filter(p => matchFilter(p, S.filter) && (!q || `${p.name} ${p.category || ''}`.toLowerCase().includes(q)));
  const filterBox = ddHtml('stageFilter', FILTERS.map(([k, t]) => {
    const n = S.products.filter(p => matchFilter(p, k)).length, text = k === 'all' ? 'كل المراحل' : t;
    return { value: k, text, btn: `${text} (${n})`, badge: n };
  }), S.filter, 'تصفية حسب المرحلة', 'filter');
  $('#view').innerHTML = pageHead('المنتجات', S.products.length ? `${plural(S.products.length, 'منتج واحد', 'منتجان', 'منتجات', 'منتجاً')} مرتبة حسب النقطة. اضغط على أي منتج لترى تفاصيله.` : 'لم تضف أي منتج بعد.', filterBox) + `
    <a href="#/competitors" class="back mobile-only">${icon('users', 16)}المنافسون في تونس</a>
    ${S.q ? `<p class="mut" style="margin:0">نتائج البحث عن «${esc(S.q)}»: ${list.length}. <a href="#/products" id="clearQ">مسح البحث</a></p>` : ''}
    ${S.products.length ? `<section class="card">${productTable(list, { full: true })}<div class="card-foot">${legend()}</div></section>` : welcome()}`;
  ddBind('stageFilter', v => { S.filter = v; viewProducts(); $('#stageFilter .dd-btn').focus(); });
  const c = $('#clearQ'); if (c) c.onclick = e => { e.preventDefault(); S.q = ''; $('#q').value = ''; viewProducts(); };
  const w = $('#welcomeAdd'); if (w) w.onclick = () => openForm();
}

/* =====================================================
   8. صفحة المنتج
   ===================================================== */
async function viewProduct(id) {
  const res = await Promise.all([
    sb.from('products').select('*').eq('id', id).maybeSingle(),
    sb.from('signals').select('*').eq('product_id', id).order('observed_at', { ascending: false }),
    sb.from('local_market').select('*').eq('product_id', id).order('observed_at', { ascending: false }),
  ]);
  const bad = res.find(r => r.error); if (bad) return fail(bad.error);
  if (location.hash !== `#/product/${id}`) return;   // انتقل المستخدم لصفحة أخرى أثناء التحميل
  const [P, sig, loc] = res.map(r => r.data);
  const S0 = byId(id);
  if (!P || !S0) { $('#view').innerHTML = `<a href="#/products" class="back">${icon('back', 16)}المنتجات</a><p class="empty"><b>هذا المنتج غير موجود</b>ربما حُذف.</p>`; return; }
  const tests = S.tests.filter(t => t.product_id === id);
  const s = scoreOf(S0), st = stageOf(P);
  const set = settings();
  const cpaText = isNum(S0.max_cpa)
    ? (S0.max_cpa > 0 ? 'فوقها تخسر في الإعلان' : 'الهامش لا يغطي مصاريف الإرجاع')
    : 'أدخل السعر والتكلفة لحسابها';
  const unit = v => isNum(v) ? `<span dir="ltr">${fmt(v)}</span><span class="u"> د.ت</span>` : '—';
  const ringLen = (2 * Math.PI * 36 * Math.max(0, Math.min(100, s)) / 100).toFixed(1);
  const ringColor = { ok: '#059669', warn: '#D97706', bad: '#DC2626' }[tone(s)];
  const vTitle = s >= 70 ? 'قوي' : s >= 50 ? 'متوسط' : 'ضعيف';
  const vText = s >= 70 ? 'يستحق اختباراً إعلانياً.' : s >= 50 ? 'راجع نقاط ضعفه قبل الاختبار.' : 'الأفضل تركه أو تحسين نقاط ضعفه.';
  const srcLink = safeUrl(P.source_url) ? `، <a href="${safeUrl(P.source_url)}" target="_blank" rel="noopener">رابط المصدر ${icon('link', 13)}</a>` : '';

  $('#view').innerHTML = `
  <a href="#/products" class="back">${icon('back', 16)}كل المنتجات</a>
  <section class="card prod-hero">
    <div class="ph-left">
      <div class="ph-id">
        ${thumb(P, 84, 'lg')}
        <div class="grow"><h1>${esc(P.name)}</h1><small>${esc(P.category || 'بدون صنف')}${srcLink}</small></div>
        <div class="ph-icons">
          <button type="button" class="btn ghost sq" data-act="edit" aria-label="تعديل المنتج">${icon('edit', 16)}</button>
          <button type="button" class="btn danger sq" data-act="delete" aria-label="حذف المنتج">${icon('trash', 16)}</button>
        </div>
      </div>
      <div class="ph-actions">
        ${ddHtml('stageSel', Object.entries(STAGES).map(([k, t]) => ({ value: k, text: t, btn: `المرحلة: ${t}` })), st, 'مرحلة المنتج', 'flag')}
        <button type="button" class="btn ghost ph-wide" data-act="edit">${icon('edit', 15)}تعديل</button>
        <button type="button" class="btn danger ph-wide" data-act="delete">${icon('trash', 15)}حذف</button>
      </div>
    </div>
    <div class="ph-right">
      <div class="ring-row">
        <div class="ring">
          <svg role="img" aria-label="النقطة ${Math.round(s)} من 100" viewBox="0 0 88 88"><circle cx="44" cy="44" r="36" fill="none" stroke="#F1F2F7" stroke-width="9"/><circle cx="44" cy="44" r="36" fill="none" stroke="${ringColor}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${ringLen} 226.2" transform="rotate(-90 44 44)"/></svg>
          <span><b class="t-${tone(s)}">${Math.round(s)}</b><small>من 100</small></span>
        </div>
        <div class="verdict"><b class="t-${tone(s)}">${vTitle}</b><p>${vText} أضعف نقطة: <strong>${esc(weakest(S0))}</strong>.</p></div>
      </div>
      <div class="boxes">
        <div class="mbox pri"><small>أقصى تكلفة للطلبية</small><b class="${isNum(S0.max_cpa) && S0.max_cpa <= 0 ? 't-bad' : ''}">${unit(S0.max_cpa)}</b><p>${cpaText}</p></div>
        <div class="mbox"><small>هامش الوحدة</small><b>${unit(S0.unit_margin)}</b><p>بعد التكلفة والتوصيل (${fmt(set.delivery_fee)} د.ت)</p></div>
      </div>
    </div>
  </section>

  <div class="row">
    <div class="stack main">
      <section class="card pad">
        <div class="card-head"><div class="grow"><h2>مكوّنات النقطة</h2><p>النقطة من 100 مجموع هذه المعايير الخمسة.</p></div></div>
        <div class="parts">${PARTS.map(([k, n, max, c, help]) => `<div class="part"><span>${n}</span><span class="bar"><i style="width:${Math.max(0, Math.min(100, (Number(S0[k]) || 0) / max * 100))}%;background:var(--${c})"></i></span><b>${fmt(S0[k])}/${max}</b><small>${help}</small></div>`).join('')}</div>
      </section>

      <section class="card pad">
        <div class="card-head"><div class="grow"><h2>الاختبارات الإعلانية</h2><p>سجّل نتيجة كل اختبار لتعرف هل المنتج رابح.</p></div></div>
        ${tests.length ? tests.map(t => `<div class="test">
          <div class="test-head"><b>${esc(PLATFORMS[t.platform] || t.platform)}</b><span class="mut" style="font-size:13px">${dateTxt(t.created_at)}</span><span class="grow"></span>
            ${t.profitable == null ? '' : t.profitable ? '<span class="chip st-winner">مربح</span>' : '<span class="chip st-rejected">خاسر</span>'}
            <button type="button" class="icon-btn" data-del="ad_tests:${esc(t.id)}" aria-label="حذف هذا الاختبار">${icon('trash', 16)}</button></div>
          <div class="stats"><div><small>المصروف</small><b>${money(t.spend)}</b></div><div><small>الطلبيات</small><b>${fmt(t.leads)}</b></div>
            <div><small>تكلفة الطلبية</small><b>${money(t.cost_per_lead)}</b></div><div><small>المسلَّمة</small><b>${fmt(t.delivered)} من ${fmt(t.confirmed)}</b></div></div>
        </div>`).join('') : '<p class="empty" style="padding:12px">لم تسجّل أي اختبار لهذا المنتج بعد.</p>'}
        <details class="add"><summary>+ تسجيل نتيجة اختبار</summary>
          <form class="form-grid" data-t="ad_tests">
            <div><label>المنصة</label><select name="platform">${opts(PLATFORMS)}</select></div>
            <div><label>المصروف (د.ت)</label><input name="spend" type="number" step="0.001" min="0" required></div>
            <div><label>الطلبيات</label><input name="leads" type="number" min="0" required></div>
            <div><label>المؤكَّدة</label><input name="confirmed" type="number" min="0" required></div>
            <div><label>المسلَّمة</label><input name="delivered" type="number" min="0" required></div>
            <div><label>المرفوضة</label><input name="returned" type="number" min="0" required></div>
            <div class="full"><button class="btn">حفظ النتيجة</button></div>
          </form></details>
      </section>

      <section class="card pad">
        <div class="card-head"><div class="grow"><h2>إشارات الطلب</h2><p>ما يدلّ أن المنتج يبيع في أسواق أخرى. كل إشارة ترفع نقطة الطلب.</p></div></div>
        <div class="list">${sig.length ? sig.map(r => `<div class="item"><span class="grow"><b>${esc(SRC[r.source] || r.source)}</b>${r.market ? ` <span class="mut">(${esc(r.market)})</span>` : ''}<small>${esc(MET[r.metric] || r.metric)}: ${fmt(r.value)}، ${dateTxt(r.observed_at)}</small></span>
          ${safeUrl(r.url) ? `<a href="${safeUrl(r.url)}" target="_blank" rel="noopener" class="icon-btn" aria-label="فتح الرابط">${icon('link', 16)}</a>` : ''}
          <button type="button" class="icon-btn" data-del="signals:${esc(r.id)}" aria-label="حذف هذه الإشارة">${icon('trash', 16)}</button></div>`).join('') : '<p class="empty" style="padding:12px">لا توجد إشارات بعد.</p>'}</div>
        <details class="add"><summary>+ إضافة إشارة</summary>
          <form class="form-grid" data-t="signals">
            <div><label>المصدر</label><select name="source">${opts(SRC)}</select></div>
            <div><label>السوق</label><input name="market" placeholder="MA، FR، SA…" dir="ltr"></div>
            <div><label>المؤشر</label><select name="metric">${opts(MET)}</select></div>
            <div><label>القيمة</label><input name="value" type="number" step="any" required></div>
            <div class="full"><label>الرابط</label><input name="url" type="url" dir="ltr"></div>
            <div class="full"><button class="btn">إضافة</button></div>
          </form></details>
      </section>

      <section class="card pad">
        <div class="card-head"><div class="grow"><h2>المنافسون في تونس</h2><p>الصفحات والمتاجر التونسية التي تبيع نفس المنتج.</p></div></div>
        <div class="list">${loc.length ? loc.map(r => `<div class="item"><span class="grow"><b>${esc(r.competitor_name)}</b><small>السعر ${money(r.price)}، إعلانات نشطة ${fmt(r.active_ads)}، ${dateTxt(r.observed_at)}</small></span>
          ${safeUrl(r.url) ? `<a href="${safeUrl(r.url)}" target="_blank" rel="noopener" class="icon-btn" aria-label="فتح الرابط">${icon('link', 16)}</a>` : ''}
          <button type="button" class="icon-btn" data-del="local_market:${esc(r.id)}" aria-label="حذف هذا المنافس">${icon('trash', 16)}</button></div>`).join('') : '<p class="empty" style="padding:12px">لم تسجّل أي منافس بعد.</p>'}</div>
        <details class="add"><summary>+ إضافة منافس</summary>
          <form class="form-grid" data-t="local_market">
            <div class="full"><label>اسم الصفحة أو المتجر</label><input name="competitor_name" required></div>
            <div><label>سعرهم (د.ت)</label><input name="price" type="number" step="0.001" min="0"></div>
            <div><label>إعلانات نشطة</label><input name="active_ads" type="number" min="0"></div>
            <div class="full"><label>الرابط</label><input name="url" type="url" dir="ltr"></div>
            <div class="full"><button class="btn">إضافة</button></div>
          </form></details>
      </section>
    </div>

    <aside class="stack aside">
      <section class="card pad">
        <div class="card-head"><h2>بيانات المنتج</h2></div>
        <dl class="facts">
          <div><dt>سعر البيع</dt><dd>${money(P.sell_price)}</dd></div>
          <div><dt>تكلفة الوحدة واصلة</dt><dd>${money(P.unit_cost)}</dd></div>
          <div><dt>المورّد</dt><dd>${esc(SUPPLIERS[P.supplier_type] || '—')}</dd></div>
          <div><dt>الوزن</dt><dd>${isNum(P.weight_g) ? fmt(P.weight_g) + ' غ' : '—'}</dd></div>
          <div><dt>قابل للكسر</dt><dd>${P.fragile ? 'نعم' : 'لا'}</dd></div>
          <div><dt>فيه مقاسات</dt><dd>${P.has_sizes ? 'نعم' : 'لا'}</dd></div>
          <div><dt>الإبهار</dt><dd>${isNum(P.wow_score) ? fmt(P.wow_score) + ' من 10' : '—'}</dd></div>
          <div><dt>أُضيف في</dt><dd>${dateTxt(P.created_at)}</dd></div>
        </dl>
        ${P.notes ? `<p style="margin:16px 0 0;font-size:14px;white-space:pre-line">${esc(P.notes)}</p>` : ''}
      </section>
    </aside>
  </div>`;

  $$('[data-act=edit]').forEach(b => b.onclick = () => openForm(P));
  $$('[data-act=delete]').forEach(b => b.onclick = async () => {
    if (!confirm(`حذف «${P.name}» وكل بياناته (الاختبارات، الإشارات، المنافسين)؟ لا يمكن التراجع.`)) return;
    const { error } = await sb.from('products').delete().eq('id', id);
    if (error) return fail(error);
    await loadAll(); toast('حُذف المنتج'); location.hash = '#/products';
  });
  ddBind('stageSel', async to => {
    const btn = $('#stageSel .dd-btn'); btn.disabled = true;
    const { error } = await sb.from('products').update({ status: to }).eq('id', id);
    btn.disabled = false;
    if (error) return fail(error);
    await loadAll(); toast(`نُقل المنتج إلى: ${STAGES[to]}`); viewProduct(id);
  });
  $$('form[data-t]').forEach(f => f.onsubmit = async e => {
    e.preventDefault();
    const btn = f.querySelector('button'); btn.disabled = true;
    const { error } = await sb.from(f.dataset.t).insert({ ...formObj(f), product_id: id });
    btn.disabled = false;
    if (error) return fail(error);
    await loadAll(); toast('تم الحفظ'); viewProduct(id);
  });
  $$('[data-del]').forEach(b => b.onclick = async () => {
    if (!confirm('حذف هذا السطر؟')) return;
    const [t, rid] = b.dataset.del.split(':');
    const { error } = await sb.from(t).delete().eq('id', rid);
    if (error) return fail(error);
    await loadAll(); toast('حُذف'); viewProduct(id);
  });
}

/* =====================================================
   8ب. الاقتراحات (من AliExpress)
   ===================================================== */
const catLabel = c => ALI_CATS[c.category_id] || c.category_name || 'صنف آخر';
const keywordsOf = t => String(t || '').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean).slice(0, 4).join(' ');
const tnLinks = c => {
  const k = encodeURIComponent(keywordsOf(c.title));
  return {
    ads: `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=TN&q=${k}&search_type=keyword_unordered`,
    trends: `https://trends.google.com/trends/explore?geo=TN&q=${k}`,
  };
};

// التكلفة التقديرية وسعر البيع المقترح وأقصى تكلفة للطلبية، من أرقام الإعدادات
function estimate(c) {
  const s = settings();
  if (!isNum(c.price_usd) || !S.fx) return null;
  const priceTnd = c.price_usd * S.fx;
  const cost = priceTnd * (1 + Number(s.customs_pct)) + Number(s.ship_cost_tnd);
  const sell = Math.ceil(cost * Number(s.price_multiplier));
  const margin = sell - cost - Number(s.delivery_fee);
  const cpa = s.confirm_rate * s.delivery_rate * margin - s.confirm_rate * (1 - s.delivery_rate) * s.return_fee;
  const marginPts = Math.max(0, Math.min(30, cpa * 30 / 25));
  const o = c.orders_recent || 0;
  const demandPts = o >= 5000 ? 25 : o >= 1000 ? 20 : o >= 300 ? 15 : o >= 100 ? 10 : 5;
  return { priceTnd, cost, sell, margin, cpa, pre: Math.round(marginPts + demandPts) };
}
// نمو الطلبات خلال 7 أيام تقريباً، من القراءات اليومية المحفوظة
function growth(c) {
  const h = Array.isArray(c.history) ? c.history.filter(x => x && x.d) : [];
  if (h.length < 2) return null;
  const last = h[h.length - 1];
  const limit = new Date(last.d); limit.setDate(limit.getDate() - 7);
  const base = [...h].reverse().find(x => new Date(x.d) <= limit) || h[0];
  if (!base || base === last || !base.o) return null;
  return (last.o - base.o) / base.o;
}
const median = a => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y); const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const dateTime = d => { if (!d) return '—'; const x = new Date(d); return `${x.getDate()}/${x.getMonth() + 1} ${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`; };

const SUG = { status: 'new', cat: 'all', sort: 'pre', shown: 24, rows: [], keys: undefined };
const SUG_SORTS = [['pre', 'الأعلى نقطة أولية'], ['orders', 'الأكثر طلبات'], ['growth', 'الأسرع نمواً'], ['cpa', 'الأعلى في حد الطلبية'], ['cheap', 'الأرخص']];
const SUG_STATUS = [['new', 'جديدة'], ['added', 'أُضيفت إلى منتجاتي'], ['dismissed', 'مستبعدة']];

async function viewSuggestions() {
  $('#view').innerHTML = sugHead() + '<p class="empty">جارٍ التحميل…</p>';
  const [c, st] = await Promise.all([
    sb.from('candidates').select('*').order('orders_recent', { ascending: false }).limit(1000),
    sb.functions.invoke('fetch-products', { body: { action: 'status' } }).catch(() => ({ data: null })),
  ]);
  if (!location.hash.startsWith('#/suggestions')) return;
  if (c.error) return fail(c.error);
  SUG.rows = c.data || [];
  SUG.keys = st?.data ? !!st.data.aliexpress : undefined;
  renderSuggestions();
}

function sugHead() {
  return pageHead('الاقتراحات', 'منتجات تبيع الآن في AliExpress وتُشحن إلى تونس. الأداة تجلبها كل صباح، وأنت تختار ما تضيفه إلى منتجاتك.',
    `<button type="button" class="btn" id="runNow">${icon('refresh', 16)}<span>تحديث الآن</span></button>`);
}

function runStatus() {
  const r = S.lastRun;
  const next = 'التحديث التلقائي كل يوم على الساعة 05:00.';
  if (SUG.keys === false) return `<section class="card pad setup">
    <div class="card-head"><span class="ic pri" style="width:40px;height:40px;border-radius:11px;display:flex;align-items:center;justify-content:center">${icon('sparkles', 20)}</span><div class="grow"><h2>اربط حساب AliExpress لتبدأ الاقتراحات</h2><p>الربط مجاني، ويتم مرة واحدة فقط.</p></div></div>
    <ol class="steps" style="margin:0">
      <li><span>1</span><div>سجّل في برنامج الأفلييت على <a href="https://portals.aliexpress.com" target="_blank" rel="noopener">portals.aliexpress.com</a> بحساب AliExpress عادي، وأنشئ «Tracking ID».</div></li>
      <li><span>2</span><div>على <a href="https://openservice.aliexpress.com" target="_blank" rel="noopener">openservice.aliexpress.com</a> أنشئ تطبيقاً من نوع Affiliate API، وانتظر الموافقة عليه.</div></li>
      <li><span>3</span><div>انسخ App Key وApp Secret من صفحة التطبيق.</div></li>
      <li><span>4</span><div>أضف القيم الثلاث في Supabase: Edge Functions ← Secrets، بالأسماء <code dir="ltr">ALI_APP_KEY</code> و<code dir="ltr">ALI_APP_SECRET</code> و<code dir="ltr">ALI_TRACKING_ID</code>. ثم اضغط «تحديث الآن».</div></li>
    </ol></section>`;
  if (!r) return `<div class="note info">${icon('clock', 16)}لم يعمل الجلب بعد. ${next}</div>`;
  if (r.status === 'running') return `<div class="note info">${icon('clock', 16)}التحديث يعمل الآن. أعد تحميل الصفحة بعد دقيقة.</div>`;
  if (r.status === 'error') return `<div class="note bad">${icon('alert', 16)}آخر محاولة (${dateTime(r.started_at)}) لم تنجح: ${esc(r.message || 'خطأ غير معروف')}</div>`;
  return `<div class="note ok">${icon('check', 16)}آخر تحديث ${dateTime(r.finished_at || r.started_at)}. ${esc(r.message || '')} ${next}</div>`;
}

function catCompare(rows) {
  const groups = new Map();
  for (const c of rows) { if (!groups.has(c.category_id)) groups.set(c.category_id, []); groups.get(c.category_id).push(c); }
  if (groups.size < 2) return '';
  const lines = [...groups.entries()].map(([id, list]) => {
    const est = list.map(estimate).filter(Boolean);
    return {
      name: catLabel(list[0]), n: list.length,
      pre: est.length ? Math.round(est.reduce((a, e) => a + e.pre, 0) / est.length) : null,
      orders: median(list.map(c => c.orders_recent || 0)),
      cpa: median(est.map(e => e.cpa)),
      good: est.filter(e => e.pre >= 35).length,
    };
  }).sort((a, b) => (b.pre ?? -1) - (a.pre ?? -1));
  return `<section class="card">
    <div class="card-head" style="padding:16px 16px 0"><div class="grow"><h2>أي صنف أفضل؟</h2><p>مقارنة الأصناف التي تراقبها، من المنتجات التي وجدتها الأداة. الأفضل في الأعلى.</p></div></div>
    <div class="table-wrap"><table class="t cmp">
      <thead><tr><th scope="col">الصنف</th><th scope="col">المنتجات</th><th scope="col">متوسط النقطة الأولية</th><th scope="col">طلبات منتج عادي</th><th scope="col">أقصى تكلفة للطلبية لمنتج عادي</th><th scope="col">منتجات قوية</th></tr></thead>
      <tbody>${lines.map((l, i) => `<tr><th scope="row" style="font-weight:700">${i === 0 ? `<span class="chip st-winner" style="margin-inline-end:6px">الأفضل</span>` : ''}${esc(l.name)}</th>
        <td data-l="المنتجات">${fmt(l.n)}</td><td data-l="متوسط النقطة"><b class="t-${l.pre >= 35 ? 'ok' : l.pre >= 25 ? 'warn' : 'bad'}">${l.pre ?? '—'}</b> <span class="mut">من 55</span></td>
        <td data-l="طلبات منتج عادي">${fmt(Math.round(l.orders))}</td><td data-l="أقصى تكلفة للطلبية">${money(l.cpa == null ? null : Math.round(l.cpa * 10) / 10)}</td><td data-l="منتجات قوية">${fmt(l.good)}</td></tr>`).join('')}</tbody>
    </table></div>
    <div class="card-foot mut" style="font-size:12px">«منتج عادي» يعني الوسط: نصف المنتجات أعلى منه ونصفها أقل. «منتجات قوية» نقطتها الأولية 35 أو أكثر.</div>
  </section>`;
}

function sugCard(c) {
  const e = estimate(c);
  const g = growth(c);
  const u = safeUrl(c.image_url);
  const L = tnLinks(c);
  const actions = c.status === 'added'
    ? `<a class="btn soft" href="#/product/${esc(c.product_id || '')}">فتح المنتج</a>`
    : `<button type="button" class="btn" data-sug-add="${esc(c.id)}">${icon('plus', 16)}أضف إلى منتجاتي</button>
       ${c.status === 'dismissed'
         ? `<button type="button" class="btn ghost sq" data-sug-restore="${esc(c.id)}" aria-label="إرجاع إلى الجديدة" title="إرجاع">${icon('undo', 16)}</button>`
         : `<button type="button" class="btn ghost sq" data-sug-dismiss="${esc(c.id)}" aria-label="استبعاد هذا الاقتراح" title="استبعاد">${icon('x', 16)}</button>`}`;
  return `<article class="card sug">
    <a class="sug-img" href="${safeUrl(c.product_url) || '#'}" target="_blank" rel="noopener" aria-label="فتح المنتج في AliExpress">
      ${icon('box', 48)}${u ? `<img src="${u}" alt="" loading="lazy" referrerpolicy="no-referrer" data-fallback>` : ''}
      ${e ? `<span class="sug-score t-${e.pre >= 35 ? 'ok' : e.pre >= 25 ? 'warn' : 'bad'}">${e.pre}<small> / 55</small></span>` : ''}
    </a>
    <div class="sug-body">
      <h3 title="${esc(c.title)}" dir="auto">${esc(c.title)}</h3>
      <div class="sug-meta">${esc(catLabel(c))}${isNum(c.rating_pct) ? `، تقييم ${fmt(c.rating_pct)}%` : ''}</div>
      <div class="sug-stats">
        <div><small>طلبات حديثة</small><b>${fmt(c.orders_recent)}</b>${g != null ? `<span class="${g >= 0 ? 't-ok' : 't-bad'}">${g >= 0 ? '↑' : '↓'} ${Math.abs(Math.round(g * 100))}% في أسبوع</span>` : '<span>أول قراءة</span>'}</div>
        <div><small>سعر AliExpress</small><b dir="ltr">$${fmt(c.price_usd)}</b><span>${e ? `≈ ${fmt(Math.round(e.priceTnd * 10) / 10)} د.ت` : ''}</span></div>
        <div><small>التكلفة التقديرية</small><b>${e ? money(Math.round(e.cost)) : '—'}</b><span>مع الشحن والديوانة</span></div>
        <div><small>سعر بيع مقترح</small><b>${e ? money(e.sell) : '—'}</b></div>
      </div>
      ${e ? `<div class="sug-cpa ${e.cpa > 0 ? 'ok' : 'bad'}">أقصى تكلفة للطلبية: <b>${money(Math.round(e.cpa * 10) / 10)}</b></div>` : ''}
      <div class="sug-actions">${actions}</div>
      <div class="sug-links"><a href="${L.ads}" target="_blank" rel="noopener">إعلانات تونس ${icon('link', 12)}</a><a href="${L.trends}" target="_blank" rel="noopener">Google Trends ${icon('link', 12)}</a></div>
    </div>
  </article>`;
}

function renderSuggestions() {
  const rows = SUG.rows;
  const byStatus = k => rows.filter(c => c.status === k);
  const pool = byStatus(SUG.status);
  const cats = [...new Set(pool.map(c => c.category_id))];
  if (SUG.cat !== 'all' && !cats.includes(SUG.cat)) SUG.cat = 'all';
  let list = pool.filter(c => SUG.cat === 'all' || c.category_id === SUG.cat);
  const keyed = list.map(c => ({ c, e: estimate(c), g: growth(c) }));
  const by = {
    pre: (a, b) => (b.e?.pre ?? -1) - (a.e?.pre ?? -1) || (b.c.orders_recent || 0) - (a.c.orders_recent || 0),
    orders: (a, b) => (b.c.orders_recent || 0) - (a.c.orders_recent || 0),
    growth: (a, b) => (b.g ?? -9) - (a.g ?? -9),
    cpa: (a, b) => (b.e?.cpa ?? -999) - (a.e?.cpa ?? -999),
    cheap: (a, b) => (a.c.price_usd ?? 1e9) - (b.c.price_usd ?? 1e9),
  }[SUG.sort];
  list = keyed.sort(by).map(x => x.c);

  const ddStatus = ddHtml('sugStatus', SUG_STATUS.map(([k, t]) => { const n = byStatus(k).length; return { value: k, text: t, btn: `${t} (${n})`, badge: n }; }), SUG.status, 'حالة الاقتراحات', 'filter');
  const ddCat = ddHtml('sugCat', [{ value: 'all', text: 'كل الأصناف', btn: `كل الأصناف (${pool.length})`, badge: pool.length },
    ...cats.map(id => { const n = pool.filter(c => c.category_id === id).length, t = catLabel(pool.find(c => c.category_id === id)); return { value: id, text: t, btn: `${t} (${n})`, badge: n }; })], SUG.cat, 'الصنف', 'box');
  const ddSort = ddHtml('sugSort', SUG_SORTS.map(([k, t]) => ({ value: k, text: t, btn: `الترتيب: ${t}` })), SUG.sort, 'الترتيب', 'sliders');

  const empty = !rows.length
    ? (SUG.keys === false ? '' : '<section class="card"><p class="empty"><b>لا توجد اقتراحات بعد</b>اضغط «تحديث الآن» أو انتظر التحديث التلقائي صباح الغد.</p></section>')
    : !list.length ? `<section class="card"><p class="empty"><b>لا توجد اقتراحات هنا</b>${SUG.status === 'new' ? 'راجعت كل الاقتراحات الجديدة. ستصل غيرها مع التحديث القادم.' : 'جرّب حالة أو صنفاً آخر.'}</p></section>` : '';

  $('#view').innerHTML = sugHead() + runStatus() +
    (rows.length ? catCompare(rows.filter(c => c.status !== 'dismissed')) : '') +
    (rows.length ? `<div class="filters-row">${ddStatus}${ddCat}${ddSort}</div>
      <p class="mut" style="margin:0;font-size:13px">«النقطة الأولية» من 55: الهامش (30) والطلب (25) فقط. المنافسة في تونس واللوجستيك والإبهار تكملها أنت بعد إضافة المنتج، فتصبح النقطة من 100. التكلفة وسعر البيع تقديريان من <a href="#/settings">الإعدادات</a>.</p>` : '') +
    (empty || `<div class="sug-grid">${list.slice(0, SUG.shown).map(sugCard).join('')}</div>
      ${list.length > SUG.shown ? `<button type="button" class="btn ghost" id="sugMore" style="align-self:center">عرض المزيد (${list.length - SUG.shown})</button>` : ''}`);

  ddBind('sugStatus', v => { SUG.status = v; SUG.shown = 24; renderSuggestions(); });
  ddBind('sugCat', v => { SUG.cat = v; SUG.shown = 24; renderSuggestions(); });
  ddBind('sugSort', v => { SUG.sort = v; renderSuggestions(); });
  const more = $('#sugMore'); if (more) more.onclick = () => { SUG.shown += 24; renderSuggestions(); };
  $('#runNow').onclick = runNow;
  $$('[data-sug-add]').forEach(b => b.onclick = () => addCandidate(SUG.rows.find(c => c.id === b.dataset.sugAdd), b));
  $$('[data-sug-dismiss]').forEach(b => b.onclick = () => setCandidate(b.dataset.sugDismiss, 'dismissed', 'استُبعد الاقتراح'));
  $$('[data-sug-restore]').forEach(b => b.onclick = () => setCandidate(b.dataset.sugRestore, 'new', 'أُرجع إلى الاقتراحات الجديدة'));
}

async function runNow() {
  const b = $('#runNow'); b.disabled = true; $('span', b).textContent = 'جارٍ الجلب… قد يستغرق دقيقة';
  const { data, error } = await sb.functions.invoke('fetch-products', { body: { action: 'run' } });
  if (error && !data) fail(error); else toast(data?.message || 'انتهى التحديث', data?.ok === false ? 'bad' : '');
  await loadAll();
  if (location.hash.startsWith('#/suggestions')) viewSuggestions();
}

async function setCandidate(id, status, msg) {
  const { error } = await sb.from('candidates').update({ status }).eq('id', id);
  if (error) return fail(error);
  const c = SUG.rows.find(x => x.id === id); if (c) c.status = status;
  S.newCount = SUG.rows.filter(x => x.status === 'new').length; renderNavBadges();
  toast(msg); renderSuggestions();
}

async function addCandidate(c, btn) {
  if (!c) return;
  btn.disabled = true;
  const e = estimate(c);
  const { data, error } = await sb.from('products').insert({
    name: c.title.split(/\s+/).slice(0, 10).join(' ').slice(0, 120),
    category: catLabel(c), image_url: c.image_url, source_url: c.product_url,
    unit_cost: e ? Math.round(e.cost * 10) / 10 : null, sell_price: e ? e.sell : null,
    supplier_type: 'import', status: 'idea',
    notes: `أُضيف من اقتراحات AliExpress.\nالاسم الأصلي: ${c.title}\nالتكلفة وسعر البيع تقديريان: راجعهما قبل الاختبار.`,
  }).select('id').single();
  if (error) { btn.disabled = false; return fail(error); }
  await Promise.all([
    sb.from('signals').insert({ product_id: data.id, source: 'aliexpress', market: 'GLOBAL', metric: 'orders', value: c.orders_recent || 0, url: c.product_url }),
    sb.from('candidates').update({ status: 'added', product_id: data.id }).eq('id', c.id),
  ]);
  await loadAll();
  toast('أُضيف إلى منتجاتك. أكمل بياناته لتصبح النقطة من 100.');
  location.hash = `#/product/${data.id}`;
}

/* =====================================================
   9. صفحة الاختبارات وصفحة المنافسين
   ===================================================== */
function viewTests() {
  const rows = S.tests;
  $('#view').innerHTML = pageHead('الاختبارات الإعلانية', 'كل الاختبارات التي سجّلتها، الأحدث أولاً. الاختبار مربح إذا كانت تكلفة الطلبية أقل من الحد.') + `
  <section class="card">${rows.length ? `<div class="table-wrap"><table class="t">
    <thead><tr><th scope="col">المنتج</th><th scope="col">المنصة</th><th scope="col">التاريخ</th><th scope="col">المصروف</th><th scope="col">الطلبيات</th><th scope="col">تكلفة الطلبية</th><th scope="col">الحد</th><th scope="col">النتيجة</th></tr></thead>
    <tbody>${rows.map(t => { const p = byId(t.product_id) || { name: '—' }; return `<tr data-href="#/product/${esc(t.product_id)}">
      <th scope="row" style="font-weight:400"><div class="prod">${thumb(p, 36)}<a href="#/product/${esc(t.product_id)}">${esc(p.name)}</a></div></th>
      <td>${esc(PLATFORMS[t.platform] || t.platform)}</td><td>${dateTxt(t.created_at)}</td><td>${money(t.spend)}</td><td>${fmt(t.leads)}</td>
      <td style="font-weight:700">${money(t.cost_per_lead)}</td><td>${money(t.max_cpa)}</td>
      <td>${t.profitable == null ? '—' : t.profitable ? '<span class="chip st-winner">مربح</span>' : '<span class="chip st-rejected">خاسر</span>'}</td></tr>`; }).join('')}</tbody></table></div>`
    : '<p class="empty"><b>لا توجد اختبارات بعد</b>افتح صفحة منتج، ثم سجّل نتيجة اختباره الإعلاني.</p>'}</section>`;
}

async function viewCompetitors() {
  $('#view').innerHTML = pageHead('المنافسون في تونس', 'كل الصفحات والمتاجر التي سجّلتها، مع مقارنة سعرهم بسعرك.') + '<p class="empty">جارٍ التحميل…</p>';
  const { data, error } = await sb.from('local_market').select('*').order('observed_at', { ascending: false });
  if (error) return fail(error);
  if (!location.hash.startsWith('#/competitors')) return;
  const rows = data || [];
  $('#view').innerHTML = pageHead('المنافسون في تونس', 'كل الصفحات والمتاجر التي سجّلتها، مع مقارنة سعرهم بسعرك.') + `
  <section class="card">${rows.length ? `<div class="table-wrap"><table class="t">
    <thead><tr><th scope="col">المنتج</th><th scope="col">الصفحة أو المتجر</th><th scope="col">سعرهم</th><th scope="col">سعرك</th><th scope="col">إعلانات نشطة</th><th scope="col">التاريخ</th><th scope="col">الرابط</th></tr></thead>
    <tbody>${rows.map(r => { const p = byId(r.product_id) || { name: '—' }; const diff = isNum(r.price) && isNum(p.sell_price) ? r.price - p.sell_price : null; return `<tr data-href="#/product/${esc(r.product_id)}">
      <th scope="row" style="font-weight:400"><div class="prod">${thumb(p, 36)}<a href="#/product/${esc(r.product_id)}">${esc(p.name)}</a></div></th>
      <td>${esc(r.competitor_name)}</td>
      <td style="font-weight:700">${money(r.price)}${diff == null || diff === 0 ? '' : `<small class="${diff < 0 ? 't-bad' : 't-ok'}" style="display:block;font-size:12px">${diff < 0 ? 'أرخص منك بـ' : 'أغلى منك بـ'} ${fmt(Math.abs(diff))} د.ت</small>`}</td>
      <td>${money(p.sell_price)}</td><td>${fmt(r.active_ads)}</td><td>${dateTxt(r.observed_at)}</td>
      <td>${safeUrl(r.url) ? `<a href="${safeUrl(r.url)}" target="_blank" rel="noopener">فتح</a>` : '—'}</td></tr>`; }).join('')}</tbody></table></div>`
    : '<p class="empty"><b>لم تسجّل أي منافس بعد</b>افتح صفحة منتج، ثم أضف الصفحات التونسية التي تبيعه.</p>'}</section>`;
}

/* =====================================================
   10. الإعدادات
   ===================================================== */
function viewSettings() {
  const s = settings();
  $('#view').innerHTML = pageHead('الإعدادات', 'هذه الأرقام تدخل في حساب الهامش وأقصى تكلفة للطلبية لكل المنتجات. حدّثها من نتائجك الحقيقية.') + `
  <div class="row">
    <section class="card pad main">
      <form id="setForm" class="form-grid">
        <div><label for="s1">سعر التوصيل (د.ت)</label><input id="s1" name="delivery_fee" type="number" step="0.001" min="0" required value="${esc(s.delivery_fee)}"><p class="hint">ما تدفعه لشركة التوصيل عن كل طرد.</p></div>
        <div><label for="s2">مصاريف الطرد المرفوض (د.ت)</label><input id="s2" name="return_fee" type="number" step="0.001" min="0" required value="${esc(s.return_fee)}"><p class="hint">ما تخسره عندما يرفض الزبون الطرد.</p></div>
        <div><label for="s3">نسبة التأكيد (%)</label><input id="s3" name="confirm_rate" type="number" min="0" max="100" required value="${Math.round(s.confirm_rate * 100)}"><p class="hint">من كل 100 طلبية، كم يؤكّدها الزبون بالهاتف.</p></div>
        <div><label for="s4">نسبة التسليم (%)</label><input id="s4" name="delivery_rate" type="number" min="0" max="100" required value="${Math.round(s.delivery_rate * 100)}"><p class="hint">من كل 100 طرد مؤكَّد، كم يستلمه الزبون فعلاً.</p></div>
        <div class="full dlg-foot"><button class="btn">حفظ الأرقام</button></div>
      </form>
    </section>
    <section class="card pad aside">
      <div class="card-head"><h2>كيف تُستعمل هذه الأرقام؟</h2></div>
      <div class="formula">أقصى تكلفة للطلبية =<br>(التأكيد × التسليم × هامش الوحدة) − (التأكيد × نسبة الرفض × مصاريف الطرد المرفوض)</div>
      <p class="mut" style="font-size:13px;margin:12px 0 0">هامش الوحدة = سعر البيع − تكلفة الوحدة − سعر التوصيل. إذا دفعت في الإعلان أكثر من «أقصى تكلفة للطلبية» لكل طلبية، فأنت تخسر.</p>
    </section>
  </div>
  <section class="card pad">
    <div class="card-head"><div class="grow"><h2>الجلب التلقائي من AliExpress</h2><p>كل صباح تبحث الأداة في هذه الأصناف عن المنتجات الأكثر مبيعاً التي تُشحن إلى تونس، وتضعها في <a href="#/suggestions">الاقتراحات</a>.</p></div><span id="keyStatus" class="chip st-idea">جارٍ التحقق من الربط…</span></div>
    <form id="autoForm" class="form-grid">
      <fieldset class="full cats"><legend>الأصناف التي تراقبها</legend>
        ${Object.entries(ALI_CATS).map(([id, name]) => `<label class="check"><input type="checkbox" name="cat_${id}" value="${id}" ${(s.auto_categories || []).includes(id) ? 'checked' : ''}>${name}</label>`).join('')}
      </fieldset>
      <div><label for="a1">أقصى سعر شراء ($)</label><input id="a1" name="auto_max_price_usd" type="number" min="1" step="1" required value="${esc(s.auto_max_price_usd)}"><p class="hint">المنتجات الأغلى لا تُقترح.</p></div>
      <div><label for="a2">أقل عدد طلبات</label><input id="a2" name="auto_min_orders" type="number" min="0" step="1" required value="${esc(s.auto_min_orders)}"><p class="hint">المنتجات الأقل طلباً في AliExpress لا تُقترح.</p></div>
      <div><label for="a3">شحن القطعة (د.ت)</label><input id="a3" name="ship_cost_tnd" type="number" min="0" step="0.5" required value="${esc(s.ship_cost_tnd)}"><p class="hint">تقدير، يدخل في التكلفة.</p></div>
      <div><label for="a4">الديوانة والرسوم (%)</label><input id="a4" name="customs_pct" type="number" min="0" max="200" step="1" required value="${Math.round(s.customs_pct * 100)}"><p class="hint">نسبة تُضاف على سعر AliExpress.</p></div>
      <div><label for="a5">معامل سعر البيع</label><input id="a5" name="price_multiplier" type="number" min="1" max="10" step="0.1" required value="${esc(s.price_multiplier)}"><p class="hint">سعر البيع المقترح = التكلفة × هذا الرقم.</p></div>
      <div class="full dlg-foot"><button class="btn">حفظ إعدادات الجلب</button><span class="mut" style="font-size:13px">التغيير في الأصناف يظهر من التحديث القادم.</span></div>
    </form>
  </section>`;
  $('#setForm').onsubmit = async e => {
    e.preventDefault();
    const o = formObj(e.target);
    o.confirm_rate /= 100; o.delivery_rate /= 100;
    const { error } = await sb.from('settings').upsert({ ...o, user_id: S.user.id });
    if (error) return fail(error);
    await loadAll(); toast('تم حفظ الأرقام، وأُعيد حساب كل المنتجات');
  };
  $('#autoForm').onsubmit = async e => {
    e.preventDefault();
    const f = e.target;
    const cats = $$('input[name^="cat_"]', f).filter(x => x.checked).map(x => x.value);
    if (!cats.length) return toast('اختر صنفاً واحداً على الأقل.', 'bad');
    const o = {
      auto_categories: cats,
      auto_max_price_usd: Number(f.auto_max_price_usd.value), auto_min_orders: Number(f.auto_min_orders.value),
      ship_cost_tnd: Number(f.ship_cost_tnd.value), customs_pct: Number(f.customs_pct.value) / 100,
      price_multiplier: Number(f.price_multiplier.value),
    };
    const { error } = await sb.from('settings').upsert({ ...o, user_id: S.user.id });
    if (error) return fail(error);
    await loadAll(); toast('حُفظت إعدادات الجلب');
  };
  sb.functions.invoke('fetch-products', { body: { action: 'status' } }).then(({ data }) => {
    const k = $('#keyStatus'); if (!k) return;
    if (!data) { k.textContent = 'تعذّر التحقق من الربط'; return; }
    k.className = 'chip ' + (data.aliexpress ? 'st-winner' : 'st-testing');
    k.textContent = data.aliexpress ? 'AliExpress مربوط' : 'AliExpress غير مربوط بعد';
  }).catch(() => {});
}

/* =====================================================
   11. نافذة إضافة / تعديل منتج
   ===================================================== */
const dlg = $('#dlgForm');
function openForm(p = {}) {
  const v = k => esc(p[k] ?? '');
  const st = stageOf(p) || 'idea';
  dlg.innerHTML = `<form id="pf">
  <div class="dlg-head"><h2 id="dlgTitle">${p.id ? 'تعديل المنتج' : 'إضافة فكرة منتج'}</h2><button type="button" class="icon-btn" data-close aria-label="إغلاق">${icon('x', 20)}</button></div>
  <div class="dlg-body">
    <div class="full"><label for="f-name">اسم المنتج *</label><input id="f-name" name="name" required value="${v('name')}"></div>
    <div><label for="f-cat">الصنف</label><input id="f-cat" name="category" value="${v('category')}" placeholder="مثلاً: مطبخ"></div>
    <div><label for="f-st">المرحلة</label><select id="f-st" name="status">${opts(STAGES, st)}</select></div>
    <div><label for="f-cost">تكلفة الوحدة واصلة (د.ت)</label><input id="f-cost" name="unit_cost" type="number" step="0.001" min="0" value="${v('unit_cost')}"><p class="hint">ثمن الشراء مع الشحن والديوانة.</p></div>
    <div><label for="f-price">سعر البيع (د.ت)</label><input id="f-price" name="sell_price" type="number" step="0.001" min="0" value="${v('sell_price')}"><p class="hint">السعر الذي سيدفعه الزبون.</p></div>
    <div><label for="f-sup">المورّد</label><select id="f-sup" name="supplier_type">${opts(SUPPLIERS, p.supplier_type)}</select></div>
    <div><label for="f-w">الوزن (غرام)</label><input id="f-w" name="weight_g" type="number" min="0" value="${v('weight_g')}"></div>
    <div><label for="f-wow">الإبهار (من 0 إلى 10)</label><input id="f-wow" name="wow_score" type="number" min="0" max="10" value="${v('wow_score')}"><p class="hint">هل يلفت الانتباه في فيديو قصير؟</p></div>
    <div class="checks"><label class="check"><input type="checkbox" name="fragile" ${p.fragile ? 'checked' : ''}>قابل للكسر</label>
    <label class="check"><input type="checkbox" name="has_sizes" ${p.has_sizes ? 'checked' : ''}>فيه مقاسات</label></div>
    <div class="full"><label for="f-img">رابط صورة المنتج</label>
      <div class="img-preview"><span id="imgPrev">${thumb(p, 56)}</span><div style="flex:1"><input id="f-img" name="image_url" type="url" dir="ltr" value="${v('image_url')}" placeholder="https://…"><p class="hint">من AliExpress مثلاً: اضغط على الصورة بالزر الأيمن واختر «نسخ عنوان الصورة».</p></div></div></div>
    <div class="full"><label for="f-src">رابط المصدر</label><input id="f-src" name="source_url" type="url" dir="ltr" value="${v('source_url')}" placeholder="https://…"></div>
    <div class="full"><label for="f-notes">ملاحظات</label><textarea id="f-notes" name="notes">${v('notes')}</textarea></div>
    <div class="full dlg-foot"><button class="btn">${p.id ? 'حفظ التعديلات' : 'إضافة المنتج'}</button><button type="button" class="btn ghost" data-close>إلغاء</button><span class="msg t-bad" id="pfMsg" role="alert"></span></div>
  </div></form>`;
  $$('[data-close]', dlg).forEach(b => b.onclick = () => dlg.close());
  $('#f-img', dlg).oninput = e => { $('#imgPrev', dlg).innerHTML = thumb({ name: $('#f-name', dlg).value || p.name, image_url: e.target.value }, 56); };
  $('#pf', dlg).onsubmit = async e => {
    e.preventDefault();
    const btn = e.submitter; if (btn) btn.disabled = true;
    const o = formObj(e.target);
    const { data, error } = p.id
      ? await sb.from('products').update(o).eq('id', p.id).select('id').single()
      : await sb.from('products').insert(o).select('id').single();
    if (btn) btn.disabled = false;
    if (error) { $('#pfMsg', dlg).textContent = error.message; return; }
    dlg.close();
    await loadAll();
    toast(p.id ? 'حُفظت التعديلات' : 'أُضيف المنتج');
    const target = `#/product/${data.id}`;
    if (location.hash === target) viewProduct(data.id); else location.hash = target;
  };
  dlg.showModal();
  $('#f-name', dlg).focus();
}
