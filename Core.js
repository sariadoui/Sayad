import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
export const sb = createClient('https://tqnowuhnfytlqyxjbmce.supabase.co', 'sb_publishable_uNQ0vMEV3Tr0bQmQy9oSEg_oaDZTryQ');
export const app = {};

export const $ = s => document.querySelector(s);
export const ST = {idea:'فكرة',shortlist:'قائمة مختصرة',testing:'قيد الاختبار',winner:'رابح',rejected:'مرفوض'};
export const SRC = {aliexpress:'AliExpress',google_trends:'Google Trends',tiktok:'TikTok',meta_ads:'إعلانات Meta',amazon:'Amazon',temu:'Temu',other:'آخر'};
export const MET = {orders:'عدد الطلبات',ad_age_days:'عمر الإعلان (يوم)',trend_index:'مؤشر الترند',views:'المشاهدات',ads_count:'عدد الإعلانات'};
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const url = u => /^https?:\/\//i.test(u || '') ? esc(u) : '';
export const num = v => v == null || v === '' ? '—' : String(Math.round(Number(v) * 100) / 100);
export const pct = v => v == null ? '—' : Math.round(v * 100) + '%';
export const opts = (o, sel) => Object.entries(o).map(([k,t]) => `<option value="${k}" ${k===sel?'selected':''}>${t}</option>`).join('');
export const link = u => url(u) ? `<a href="${url(u)}" target="_blank" rel="noopener">فتح ↗</a>` : '';
export const color = s => s >= 70 ? 'var(--ok)' : s >= 50 ? 'var(--warn)' : 'var(--bad)';

export function formObj(form){
  const o = {};
  for (const el of form.elements){
    if (!el.name || el.tagName === 'BUTTON') continue;
    if (el.type === 'checkbox') o[el.name] = el.checked;
    else if (el.type === 'number') o[el.name] = el.value === '' ? null : Number(el.value);
    else o[el.name] = el.value.trim() === '' ? null : el.value.trim();
  }
  return o;
                    }
