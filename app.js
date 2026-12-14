/* ===== صيّاد المنتجات — منطق الموقع ===== */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

/* ---------- الاتصال بقاعدة البيانات ----------
   المفتاح العام (publishable) آمن للموقع: البيانات محمية بقواعد RLS في Supabase. */
const SUPABASE_URL = 'https://tqnowuhnfytlqyxjbmce.supabase.co';
const SUPABASE_KEY = 'sb_publishable_uNQ0vMEV3Tr0bQmQy9oSEg_oaDZTryQ';
const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

/* ---------- النصوص الثابتة ---------- */
const ST  = { idea:'فكرة', shortlist:'قائمة مختصرة', testing:'قيد الاختبار', winner:'رابح', rejected:'مرفوض' };
const SRC = { aliexpress:'AliExpress', google_trends:'Google Trends', tiktok:'TikTok', meta_ads:'إعلانات Meta', amazon:'Amazon', temu:'Temu', other:'آخر' };
const MET = { orders:'عدد الطلبات', ad_age_days:'عمر الإعلان (يوم)', trend_index:'مؤشر الترند', views:'المشاهدات', ads_count:'عدد الإعلانات' };
const PLATFORMS = { meta:'Meta', tiktok:'TikTok', other:'أخرى' };
const SUPPLIERS = { import:'استيراد', local:'مورّد محلي' };
const DEFAULT_SETTINGS = { delivery_fee: 8, return_fee: 6, confirm_rate: .8, delivery_rate: .75 };

/* ---------- أدوات مساعدة ---------- */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const url = u => /^https?:\/\//i.test(u || '') ? esc(u) : '';
const num = v => v == null || v === '' ? '—' : String(Math.round(Number(v) * 100) / 100);
const pct = v => v == null ? '—' : Math.round(v * 100) + '%';
const opts = (o, sel) => Object.entries(o).map(([k, t]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${t}</option>`).join('');
const link = u => url(u) ? `<a href="${url(u)}" target="_blank" rel="noopener">فتح ↗</a>` : '';
const color = s => s >= 70 ? 'var(--ok)' : s >= 50 ? 'var(--warn)' : 'var(--bad)';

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

/* ================= الدخول والخروج ================= */
$('#authForm').addEventListener('submit', async e => {
  e.preventDefault();
  const { email, password } = formObj(e.target);
  const up = e.submitter?.value === 'up';
  const msg = $('#authMsg');
  msg.className = 'msg mut'; msg.textContent = '…';

  const { data, error } = up
    ? await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } })
    : await sb.auth.signInWithPassword({ email, password });

  if (error) { msg.className = 'msg bad'; msg.textContent = error.message; return; }
  if (up && !data.session) { msg.className = 'msg ok'; msg.textContent = 'تم إنشاء الحساب. أكّد بريدك الإلكتروني ثم ادخل.'; return; }
  msg.textContent = '';
  e.target.reset();
});

// يُظهر صفحة الدخول أو التطبيق حسب حالة الجلسة
sb.auth.onAuthStateChange((event, session) => setTimeout(() => {
  $('#auth').hidden = !!session;
  $('#app').hidden = !session;
  if (session && (event === 'INITIAL_SESSION' || event === 'SIGNED_IN')) loadProducts();
}, 0));

$('#out').onclick = () => sb.auth.signOut();

/* ================= التنقل بين الصفحات ================= */
document.querySelectorAll('nav button').forEach(b => b.onclick = () => {
  document.querySelectorAll('nav button').forEach(x => x.classList.toggle('on', x === b));
  $('#v-products').hidden = b.dataset.v !== 'products';
  $('#v-settings').hidden = b.dataset.v !== 'settings';
  if (b.dataset.v === 'settings') loadSettings();
});

/* ================= قائمة المنتجات ================= */
let all = [];
$('#fs').insertAdjacentHTML('beforeend', opts(ST));

async function loadProducts() {
  const { data, error } = await sb.from('product_scores').select('*').order('total_score', { ascending: false });
  if (error) return alert(error.message);
  all = data;
  renderKpis();
  renderRows();
}

function renderKpis() {
  const c = k => all.filter(p => p.status === k).length;
  $('#kpis').innerHTML = [
    ['إجمالي المنتجات', all.length],
    ['القائمة المختصرة', c('shortlist')],
    ['قيد الاختبار', c('testing')],
    ['منتجات رابحة', c('winner')],
  ].map(([t, v]) => `<div class="card kpi"><span>${t}</span><b>${v}</b></div>`).join('');
}

function renderRows() {
  const q = $('#q').value.trim().toLowerCase(), f = $('#fs').value;
  const list = all.filter(p => (!f || p.status === f) && (!q || (p.name + ' ' + (p.category || '')).toLowerCase().includes(q)));
  $('#rows').innerHTML = list.length ? list.map(p => {
    const s = Number(p.total_score) || 0;
    const img = url(p.image_url) ? `<img class="thumb" src="${url(p.image_url)}" alt="">` : '<span class="thumb"></span>';
    const cpaClass = p.max_cpa == null ? '' : p.max_cpa > 0 ? 'ok' : 'bad';
    return `<tr class="row" data-id="${esc(p.id)}">
      <td><div class="prod">${img}<div><b>${esc(p.name)}</b><div class="mut">${esc(p.category)}</div></div></div></td>
      <td><div class="score"><b style="color:${color(s)}">${Math.round(s)}</b><div class="meter"><i style="width:${s}%;background:${color(s)}"></i></div></div></td>
      <td>${num(p.sell_price)}</td>
      <td>${num(p.unit_margin)}</td>
      <td class="${cpaClass}"><b>${num(p.max_cpa)}</b></td>
      <td>${p.competitors ?? 0}</td>
      <td><span class="badge b-${esc(p.status)}">${ST[p.status] ?? esc(p.status)}</span></td></tr>`;
  }).join('') : `<tr><td colspan="7" class="empty">لا توجد منتجات بعد. ابدأ بإضافة أول فكرة.</td></tr>`;
}

$('#rows').onclick = e => { const tr = e.target.closest('tr.row'); if (tr) openView(tr.dataset.id); };
$('#q').oninput = renderRows;
$('#fs').onchange = renderRows;
$('#add').onclick = () => openForm();

/* ================= نافذة إضافة / تعديل منتج ================= */
const dlgF = $('#dlgForm'), dlgV = $('#dlgView');

function openForm(p = {}) {
  const v = k => esc(p[k] ?? '');
  dlgF.innerHTML = `<form id="pf">
  <div class="dh"><b>${p.id ? 'تعديل المنتج' : 'منتج جديد'}</b><button type="button" class="btn ghost sm" data-close>✕</button></div>
  <div class="db grid">
    <div class="full"><label>اسم المنتج *</label><input name="name" required value="${v('name')}"></div>
    <div><label>الصنف</label><input name="category" value="${v('category')}"></div>
    <div><label>الحالة</label><select name="status">${opts(ST, p.status)}</select></div>
    <div><label>تكلفة الوحدة واصلة (د.ت)</label><input name="unit_cost" type="number" step="0.001" min="0" value="${v('unit_cost')}"></div>
    <div><label>سعر البيع (د.ت)</label><input name="sell_price" type="number" step="0.001" min="0" value="${v('sell_price')}"></div>
    <div><label>المورّد</label><select name="supplier_type">${opts(SUPPLIERS, p.supplier_type)}</select></div>
    <div><label>الوزن (غرام)</label><input name="weight_g" type="number" min="0" value="${v('weight_g')}"></div>
    <div><label>عامل الإبهار (0–10)</label><input name="wow_score" type="number" min="0" max="10" value="${v('wow_score')}"></div>
    <div class="chk"><input type="checkbox" name="fragile" id="c1" ${p.fragile ? 'checked' : ''}><label for="c1" style="margin:0">قابل للكسر</label></div>
    <div class="chk"><input type="checkbox" name="has_sizes" id="c2" ${p.has_sizes ? 'checked' : ''}><label for="c2" style="margin:0">فيه مقاسات</label></div>
    <div class="full"><label>رابط صورة</label><input name="image_url" type="url" dir="ltr" value="${v('image_url')}"></div>
    <div class="full"><label>رابط المصدر</label><input name="source_url" type="url" dir="ltr" value="${v('source_url')}"></div>
    <div class="full"><label>ملاحظات</label><textarea name="notes" rows="3">${v('notes')}</textarea></div>
    <div class="full"><button class="btn">حفظ</button> <span class="msg bad" id="pfMsg"></span></div>
  </div></form>`;

  dlgF.querySelector('[data-close]').onclick = () => dlgF.close();
  dlgF.querySelector('#pf').onsubmit = async e => {
    e.preventDefault();
    const o = formObj(e.target);
    const { error } = p.id
      ? await sb.from('products').update(o).eq('id', p.id)
      : await sb.from('products').insert(o);
    if (error) return $('#pfMsg').textContent = error.message;
    dlgF.close();
    await loadProducts();
    if (p.id) openView(p.id);
  };
  dlgF.showModal();
}

/* ================= نافذة تفاصيل المنتج ================= */
// جدول صغير مع زر حذف لكل سطر
function table(rows, cols, tname) {
  if (!rows.length) return '<p class="mut">لا توجد بيانات بعد.</p>';
  return `<div class="wrap"><table class="tbl"><thead><tr>${cols.map(c => `<th>${c[0]}</th>`).join('')}<th></th></tr></thead>
  <tbody>${rows.map(r => `<tr>${cols.map(c => `<td>${c[1](r) ?? ''}</td>`).join('')}<td><button type="button" class="btn ghost sm" data-del="${tname}:${esc(r.id)}">حذف</button></td></tr>`).join('')}</tbody></table></div>`;
}

async function openView(id) {
  const res = await Promise.all([
    sb.from('products').select('*').eq('id', id).single(),
    sb.from('product_scores').select('*').eq('id', id).single(),
    sb.from('signals').select('*').eq('product_id', id).order('observed_at', { ascending: false }),
    sb.from('local_market').select('*').eq('product_id', id).order('observed_at', { ascending: false }),
    sb.from('ad_test_results').select('*').eq('product_id', id).order('created_at', { ascending: false }),
  ]);
  const bad = res.find(r => r.error);
  if (bad) return alert(bad.error.message);
  const [P, S, sig, loc, tst] = res.map(r => r.data);
  const s = Number(S.total_score) || 0;

  dlgV.innerHTML = `<div class="dh"><b>${esc(P.name)}</b>
    <div style="display:flex;gap:.4rem"><button type="button" class="btn ghost sm" id="ed">تعديل</button><button type="button" class="btn ghost sm" id="del">حذف</button><button type="button" class="btn ghost sm" data-close>✕</button></div></div>
  <div class="db">
    <div style="display:flex;gap:1.2rem;align-items:center;flex-wrap:wrap">
      <div style="font-size:44px;font-weight:700;color:${color(s)}">${Math.round(s)}<span class="mut" style="font-size:14px"> /100</span></div>
      <div><span class="badge b-${esc(P.status)}">${ST[P.status] ?? esc(P.status)}</span>
        <div class="mut" style="margin-top:.4rem">هامش الوحدة: <b>${num(S.unit_margin)}</b> د.ت · أقصى تكلفة لكل طلبية: <b class="${S.max_cpa > 0 ? 'ok' : 'bad'}">${num(S.max_cpa)}</b> د.ت</div>
        ${link(P.source_url)}</div>
    </div>
    <div class="parts sec">${[['الهامش', S.margin_pts, 30], ['الطلب', S.demand_pts, 25], ['المنافسة', S.competition_pts, 20], ['اللوجستيك', S.logistics_pts, 15], ['الإبهار', S.wow_pts, 10]]
      .map(([t, v, m]) => `<div><b>${num(v)}</b><span>${t} /${m}</span></div>`).join('')}</div>
    ${P.notes ? `<p class="mut">${esc(P.notes)}</p>` : ''}

    <div class="sec"><h3>إشارات الطلب من الأسواق</h3>
      ${table(sig, [['المصدر', r => SRC[r.source]], ['السوق', r => esc(r.market)], ['المؤشر', r => esc(MET[r.metric] || r.metric)], ['القيمة', r => num(r.value)], ['التاريخ', r => esc(r.observed_at)], ['', r => link(r.url)]], 'signals')}
      <form class="inline" data-t="signals">
        <div><label>المصدر</label><select name="source">${opts(SRC)}</select></div>
        <div><label>السوق</label><input name="market" placeholder="MA, DZ, SA…" dir="ltr"></div>
        <div><label>المؤشر</label><select name="metric">${opts(MET)}</select></div>
        <div><label>القيمة</label><input name="value" type="number" step="any" required></div>
        <div><label>الرابط</label><input name="url" type="url" dir="ltr"></div>
        <button class="btn sm">إضافة</button>
      </form></div>

    <div class="sec"><h3>المنافسة في تونس</h3>
      ${table(loc, [['المنافس', r => esc(r.competitor_name)], ['السعر', r => num(r.price)], ['إعلانات نشطة', r => num(r.active_ads)], ['التاريخ', r => esc(r.observed_at)], ['', r => link(r.url)]], 'local_market')}
      <form class="inline" data-t="local_market">
        <div><label>الصفحة / المتجر</label><input name="competitor_name" required></div>
        <div><label>السعر (د.ت)</label><input name="price" type="number" step="0.001" min="0"></div>
        <div><label>إعلانات نشطة</label><input name="active_ads" type="number" min="0"></div>
        <div><label>الرابط</label><input name="url" type="url" dir="ltr"></div>
        <button class="btn sm">إضافة</button>
      </form></div>

    <div class="sec"><h3>الاختبارات الإعلانية</h3>
      ${table(tst, [['المنصة', r => esc(PLATFORMS[r.platform] || r.platform)], ['المصروف', r => num(r.spend)], ['طلبيات', r => num(r.leads)], ['تكلفة الطلبية', r => num(r.cost_per_lead)], ['التأكيد', r => pct(r.confirm_rate)], ['التسليم', r => pct(r.delivery_rate)],
        ['النتيجة', r => r.profitable == null ? '—' : r.profitable ? '<b class="ok">مربح</b>' : '<b class="bad">خاسر</b>']], 'ad_tests')}
      <form class="inline" data-t="ad_tests">
        <div><label>المنصة</label><select name="platform">${opts(PLATFORMS)}</select></div>
        <div><label>المصروف (د.ت)</label><input name="spend" type="number" step="0.001" min="0" required></div>
        <div><label>الطلبيات</label><input name="leads" type="number" min="0" required></div>
        <div><label>المؤكَّدة</label><input name="confirmed" type="number" min="0" required></div>
        <div><label>المسلَّمة</label><input name="delivered" type="number" min="0" required></div>
        <div><label>المرفوضة</label><input name="returned" type="number" min="0" required></div>
        <button class="btn sm">إضافة</button>
      </form></div>
  </div>`;

  dlgV.querySelector('[data-close]').onclick = () => dlgV.close();
  dlgV.querySelector('#ed').onclick = () => { dlgV.close(); openForm(P); };
  dlgV.querySelector('#del').onclick = async () => {
    if (!confirm('حذف هذا المنتج وكل بياناته؟')) return;
    const { error } = await sb.from('products').delete().eq('id', id);
    if (error) return alert(error.message);
    dlgV.close();
    loadProducts();
  };
  // إضافة سطر جديد (إشارة، منافس، اختبار)
  dlgV.querySelectorAll('form[data-t]').forEach(f => f.onsubmit = async e => {
    e.preventDefault();
    const { error } = await sb.from(f.dataset.t).insert({ ...formObj(f), product_id: id });
    if (error) return alert(error.message);
    await loadProducts();
    openView(id);
  });
  // حذف سطر
  dlgV.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    const [t, rid] = b.dataset.del.split(':');
    const { error } = await sb.from(t).delete().eq('id', rid);
    if (error) return alert(error.message);
    await loadProducts();
    openView(id);
  });
  if (!dlgV.open) dlgV.showModal();
}

/* ================= الإعدادات ================= */
async function loadSettings() {
  const { data: { user } } = await sb.auth.getUser();
  const { data } = await sb.from('settings').select('*').eq('user_id', user.id).maybeSingle();
  const s = data || DEFAULT_SETTINGS;
  const f = $('#setForm');
  f.delivery_fee.value = s.delivery_fee;
  f.return_fee.value = s.return_fee;
  f.confirm_rate.value = Math.round(s.confirm_rate * 100);
  f.delivery_rate.value = Math.round(s.delivery_rate * 100);
}

$('#setForm').onsubmit = async e => {
  e.preventDefault();
  const o = formObj(e.target);
  o.confirm_rate /= 100;
  o.delivery_rate /= 100;
  const { data: { user } } = await sb.auth.getUser();
  const { error } = await sb.from('settings').upsert({ ...o, user_id: user.id });
  $('#setMsg').className = 'msg ' + (error ? 'bad' : 'ok');
  $('#setMsg').textContent = error ? error.message : 'تم الحفظ ✓';
  if (!error) loadProducts();
};
