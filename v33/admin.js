/* لوحة التحكم — الواجهة تُخفي ما لا يخص الدور، والمنع الحقيقي في قاعدة البيانات (RLS) */
(() => {
const C = window.LAITH || {};
const $ = (s, el = document) => el.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = v => v ? new Date(v).toLocaleString('ar-SA-u-ca-gregory-nu-latn', {dateStyle:'medium', timeStyle:'short'}) : '';
const sb = C.SUPABASE_URL && C.SUPABASE_KEY && window.supabase ? window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KEY) : null;
const R = {new:'جديد', reviewing:'قيد المراجعة', accepted:'مقبول', in_progress:'جارٍ التعامل معه', assigned:'تم إسناده لفريق', completed:'مكتمل', rejected:'مرفوض', closed:'مغلق'};
const V = {pending:'طلب جديد', accepted:'مقبول', active:'نشط', inactive:'غير نشط', rejected:'مرفوض'};
const ROLES = {admin:'مدير النظام', reports_manager:'مدير البلاغات', volunteers_supervisor:'مشرف المتطوعين', content_editor:'محرر المحتوى', teams_supervisor:'مشرف الفرق'};
const CONTACT = {phone:'اتصال', whatsapp:'واتساب', sms:'رسالة نصية'};
const app = $('#app'), dlg = $('#dlg');
let me = null;

const toast = (t, bad) => { const el = $('#toast'); el.textContent = t; el.className = 'msg ' + (bad ? 'err' : 'ok'); el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 6000); };
const q = async p => { const {data, error} = await p; if (error) throw error; return data; };
// تعديل أو حذف لم يصب أي صف يعني أنه لم يُنفَّذ
const changed = async p => { const d = await q(p.select()); if (!d.length) throw new Error('لم يُنفَّذ التغيير: لا تملك الصلاحية أو السجل غير موجود.'); return d; };
const guard = fn => async (...a) => { try { await fn(...a); } catch (e) { console.error(e); const m = 'تعذر التنفيذ: ' + (e.message || e); const d = dlg.open && $('.msg', dlg); if (d) { d.className = 'msg err'; d.textContent = m; } else toast(m, true); } };
const can = (...roles) => me.role === 'admin' || roles.includes(me.role);
const badge = (map, s) => `<span class="badge s-${esc(s)}">${esc(map[s] || s)}</span>`;
const opts = (map, sel) => Object.entries(map).map(([k, v]) => `<option value="${esc(k)}" ${String(k) === String(sel ?? '') ? 'selected' : ''}>${esc(v)}</option>`).join('');
const table = (heads, rows, none = 'لا توجد سجلات.') => rows.length
  ? `<div class="table"><table><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td data-l="${heads[i]}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
  : `<div class="empty">${none}</div>`;
const btn = (label, id, act, cls = '') => `<button class="btn sm ${cls}" data-act="${act}" data-id="${esc(id)}">${label}</button>`;
const actions = (el, map) => el.onclick = e => { const b = e.target.closest('[data-act]'); if (b && map[b.dataset.act]) guard(map[b.dataset.act])(b.dataset.id, b); };

function modal(html) { dlg.innerHTML = `<div style="text-align:left"><button class="btn sm light" data-close>إغلاق</button></div>${html}<p class="msg"></p>`; $('[data-close]', dlg).onclick = () => dlg.close(); if (!dlg.open) dlg.showModal(); }

async function all(build) { const out = []; for (let i = 0; ; i += 1000) { const d = await q(build().range(i, i + 999)); out.push(...d); if (d.length < 1000) return out; } }

function csv(name, heads, rows) {
  // منع تنفيذ الصيغ عند فتح الملف في Excel
  const cell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
  const blob = new Blob(['﻿' + [heads, ...rows].map(r => r.map(cell).join(',')).join('\r\n')], {type:'text/csv;charset=utf-8'});
  const a = Object.assign(document.createElement('a'), {href: URL.createObjectURL(blob), download: `${name}-${new Date().toISOString().slice(0,10)}.csv`});
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- نموذج عام للإضافة والتعديل ----------
const field = ([k, label, type = 'text', extra], v) => {
  const req = extra === true ? 'required' : '';
  if (type === 'bool') return `<label><input type="checkbox" name="${k}" ${v ? 'checked' : ''}> ${label}</label>`;
  if (type === 'area') return `<label>${label}<textarea name="${k}" ${req}>${esc(v)}</textarea></label>`;
  if (type === 'select') return `<label>${label}<select name="${k}">${opts(extra, v)}</select></label>`;
  if (type === 'image') return `<label>${label} (رابط)<input name="${k}" value="${esc(v)}" dir="ltr"></label><label>أو ارفع صورة<input type="file" data-for="${k}" accept="image/jpeg,image/png,image/webp"></label>`;
  if (type === 'datetime') { const d = v ? new Date(v) : new Date(); return `<label>${label}<input type="datetime-local" name="${k}" value="${new Date(d - d.getTimezoneOffset()*60000).toISOString().slice(0,16)}"></label>`; }
  return `<label>${label}<input type="${type}" name="${k}" value="${esc(v)}" ${req} ${type === 'number' ? 'step="any"' : ''}></label>`;
};
async function readForm(form, fields) {
  const out = {};
  for (const [k, , type = 'text'] of fields) {
    const el = form.elements[k];
    if (type === 'image') {
      const file = $(`[data-for="${k}"]`, form).files[0];
      if (file) {
        if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 5*1024*1024) throw new Error('الصورة يجب أن تكون JPG أو PNG أو WebP وبحجم أقل من 5 ميجابايت.');
        const path = `${Date.now()}.${file.type.split('/')[1]}`;
        await q(sb.storage.from('site-media').upload(path, file, {contentType: file.type}));
        out[k] = sb.storage.from('site-media').getPublicUrl(path).data.publicUrl; continue;
      }
    }
    out[k] = type === 'bool' ? el.checked : type === 'datetime' ? new Date(el.value).toISOString() : type === 'number' ? Number(el.value || 0) : (el.value.trim() || null);
  }
  return out;
}
function edit(title, fields, row, save) {
  modal(`<h3>${title}</h3><form>${fields.map(f => field(f, row[f[0]])).join('')}<button class="btn" type="submit">حفظ</button></form>`);
  $('form', dlg).onsubmit = e => { e.preventDefault(); const b = e.submitter; b.disabled = true;
    guard(async () => { await save(await readForm(e.target, fields)); dlg.close(); toast('تم الحفظ'); })().finally(() => b.disabled = false); };
}

const CRUD = {
  news: {title:'خبر', order:'publish_at', fields:[['title','العنوان','text',true],['body','النص','area',true],['image_url','الصورة','image'],['publish_at','تاريخ النشر','datetime'],['published','منشور (غير محدد = مسودة)','bool'],['featured','يظهر في الصفحة الرئيسية','bool']], list:r => [esc(r.title), fmt(r.publish_at), r.published ? 'منشور' : 'مسودة'], heads:['العنوان','التاريخ','الحالة']},
  services: {title:'خدمة', order:'sort', fields:[['title','الاسم','text',true],['description','الوصف','area',true],['sort','الترتيب','number'],['published','منشورة','bool']], list:r => [esc(r.title), r.published ? 'منشورة' : 'مخفية'], heads:['الخدمة','الحالة']},
  partners: {title:'شريك', order:'sort', fields:[['name','الاسم','text',true],['logo_url','الشعار','image'],['website','الموقع','url'],['sort','الترتيب','number'],['published','منشور','bool']], list:r => [esc(r.name), r.published ? 'منشور' : 'مخفي'], heads:['الشريك','الحالة']},
  achievements: {title:'إنجاز', order:'achieved_on', fields:[['title','العنوان','text',true],['kind','التصنيف','select',{first_place:'مركز أول',honor:'تكريم',achievement:'إنجاز'}],['description','الوصف','area'],['image_url','الصورة','image'],['achieved_on','التاريخ','date'],['published','منشور','bool']], list:r => [esc(r.title), esc(r.achieved_on)], heads:['العنوان','التاريخ']},
  report_types: {title:'نوع بلاغ', order:'sort', noDelete:true, fields:[['name','الاسم','text',true],['sort','الترتيب','number'],['active','مفعّل','bool']], list:r => [esc(r.name), r.active ? 'مفعّل' : 'موقوف'], heads:['النوع','الحالة']}
};
async function crud(el, name) {
  const d = CRUD[name];
  const rows = await q(sb.from(name).select('*').order(d.order, {ascending: !['news','achievements'].includes(name)}));
  el.innerHTML = `<div class="toolbar"><button class="btn" data-act="add">إضافة ${d.title}</button></div>` +
    table([...d.heads, 'إجراءات'], rows.map(r => [...d.list(r), btn('تعديل', r.id, 'edit') + (d.noDelete ? '' : ' ' + btn('حذف', r.id, 'del', 'alert'))]));
  const open = row => edit(row.id ? `تعديل ${d.title}` : `إضافة ${d.title}`, d.fields, row, async v => {
    if (row.id) await changed(sb.from(name).update(v).eq('id', row.id)); else await changed(sb.from(name).insert(v));
    await crud(el, name); });
  actions(el, {
    add: () => open({published:true, active:true, featured:true, sort:0, kind:'achievement'}),
    edit: id => open(rows.find(r => String(r.id) === id)),
    del: async id => { if (!confirm('تأكيد الحذف النهائي؟')) return; await changed(sb.from(name).delete().eq('id', id)); toast('تم الحذف'); await crud(el, name); }
  });
}

// ---------- الملخص ----------
async function overview(el) {
  const o = await q(sb.rpc('admin_overview'));
  const bars = d => { if (!d.length) return '<p class="muted">لا توجد بيانات بعد.</p>'; const max = Math.max(...d.map(x => x.n));
    return `<div class="bars">${d.map(x => `<div title="${x.label}: ${x.n}"><b>${x.n}</b><i style="height:${x.n/max*75}%"></i><span>${x.label}</span></div>`).join('')}</div>`; };
  const notes = can('reports_manager','volunteers_supervisor') ? await q(sb.from('notifications').select('*').eq('read', false).order('created_at', {ascending:false}).limit(20)) : [];
  el.innerHTML = `<div class="stats">${[['reports_total','إجمالي البلاغات'],['reports_new','بلاغات جديدة'],['reports_open','قيد المعالجة'],['reports_done','مكتملة'],['volunteers_total','إجمالي المتطوعين'],['volunteers_active','متطوعون نشطون'],['volunteers_pending','طلبات تطوع'],['teams','الفرق']].map(([k,l]) => `<div class="stat"><b>${o[k]}</b><span>${l}</span></div>`).join('')}</div>
  <div class="grid" style="margin-top:14px"><div class="card"><h3>البلاغات شهرياً</h3>${bars(o.monthly)}</div><div class="card"><h3>البلاغات سنوياً</h3>${bars(o.yearly)}</div></div>
  <div class="card" style="margin-top:14px"><h3>الإشعارات الجديدة (${notes.length})</h3>${notes.map(n => `<p>${esc(n.title)} <span class="muted">${fmt(n.created_at)}</span> ${btn('تمت القراءة', n.id, 'read', 'light')}</p>`).join('') || '<p class="muted">لا توجد.</p>'}</div>`;
  actions(el, {read: async id => { await changed(sb.from('notifications').update({read:true}).eq('id', id)); await overview(el); }});
}

// ---------- البلاغات ----------
async function reports(el) {
  const types = await q(sb.from('report_types').select('*').order('sort'));
  const teams = await q(sb.from('volunteer_teams').select('id,name').order('name'));
  const typeName = id => types.find(t => t.id === id)?.name || '';
  const teamName = id => teams.find(t => t.id === id)?.name || '';
  el.innerHTML = `<div class="toolbar"><label>بحث<input id="fq" placeholder="رقم البلاغ أو اسم المبلغ"></label><label>الحالة<select id="fs"><option value="">الكل</option>${opts(R)}</select></label><label>النوع<select id="ft"><option value="">الكل</option>${types.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select></label><label>من<input type="date" id="f1"></label><label>إلى<input type="date" id="f2"></label><button class="btn light" data-act="csv">تصدير Excel</button><button class="btn light" data-act="print">طباعة / PDF</button></div><div id="list"></div>`;
  let rows = [];
  const build = () => {
    let x = sb.from('reports').select('*').order('created_at', {ascending:false});
    const s = $('#fq', el).value.replace(/[,()%*\\"]/g, ' ').trim();
    if (s) x = x.or(`report_number.ilike.%${s}%,reporter_name.ilike.%${s}%`);
    if ($('#fs', el).value) x = x.eq('status', $('#fs', el).value);
    if ($('#ft', el).value) x = x.eq('type_id', $('#ft', el).value);
    if ($('#f1', el).value) x = x.gte('created_at', new Date($('#f1', el).value + 'T00:00:00').toISOString());
    if ($('#f2', el).value) x = x.lte('created_at', new Date($('#f2', el).value + 'T23:59:59').toISOString());
    return x;
  };
  let seq = 0;
  const load = guard(async () => {
    const mine = ++seq, data = await q(build().range(0, 199));
    if (mine !== seq) return;
    rows = data;
    $('#list', el).innerHTML = table(['الرقم','المبلغ','النوع','الحالة','الفريق','التاريخ',''], rows.map(r => [`<span dir="ltr">${esc(r.report_number)}</span>`, esc(r.reporter_name), esc(typeName(r.type_id)), badge(R, r.status), esc(teamName(r.team_id)) || '—', fmt(r.created_at), btn('عرض', r.id, 'open')]), 'لا توجد بلاغات مطابقة.') + (rows.length === 200 ? '<p class="muted">تُعرض أحدث 200 نتيجة. ضيّق الفلترة لرؤية الأقدم.</p>' : '');
  });
  el.querySelectorAll('.toolbar input, .toolbar select').forEach(i => i.oninput = () => { clearTimeout(load.t); load.t = setTimeout(load, 350); });
  const open = async id => {
    const r = await q(sb.from('reports').select('*').eq('id', id).single());
    const ups = await q(sb.from('report_updates').select('*').eq('report_id', id).order('created_at'));
    const files = await q(sb.storage.from('report-files').list(r.upload_token));
    const links = [];
    for (const f of files) { const s = await q(sb.storage.from('report-files').createSignedUrl(`${r.upload_token}/${f.name}`, 600)); links.push(`<a class="btn sm light" target="_blank" rel="noopener" href="${esc(s.signedUrl)}">مرفق ${esc(f.name)}</a>`); }
    modal(`<h3 dir="ltr" style="text-align:right">${esc(r.report_number)}</h3><dl><dt>المبلغ</dt><dd>${esc(r.reporter_name)}</dd><dt>الجوال</dt><dd><a dir="ltr" href="tel:${esc(r.reporter_phone)}">${esc(r.reporter_phone)}</a></dd><dt>التواصل المفضل</dt><dd>${CONTACT[r.preferred_contact]}</dd><dt>النوع</dt><dd>${esc(typeName(r.type_id))}</dd><dt>الوصف</dt><dd style="white-space:pre-line">${esc(r.description)}</dd><dt>الموقع</dt><dd>${esc(r.location_text)}${r.latitude != null ? `<br><a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${Number(r.latitude)},${Number(r.longitude)}">فتح على الخريطة (${Number(r.latitude)}, ${Number(r.longitude)})</a>` : ''}</dd><dt>وقت الحالة</dt><dd>${fmt(r.incident_at) || '—'}</dd><dt>قُدّم</dt><dd>${fmt(r.created_at)}</dd></dl><div class="actions">${links.join('') || '<span class="muted">لا مرفقات</span>'}</div>
    <form style="margin-top:14px"><div class="row2"><label>الحالة<select name="status">${opts(R, r.status)}</select></label><label>الفريق<select name="team"><option value="">بدون</option>${teams.map(t => `<option value="${t.id}" ${t.id === r.team_id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label></div><label>تحديث يراه مقدم البلاغ<textarea name="pub"></textarea></label><label>ملاحظة إدارية داخلية<textarea name="int"></textarea></label><button class="btn" type="submit">حفظ التحديث</button></form>
    <h3 style="margin-top:16px">سجل التحديثات</h3><ul class="timeline">${ups.map(u => `<li>${badge(R, u.status)} <span class="muted">${fmt(u.created_at)}</span>${u.public_note ? `<br>للمبلغ: ${esc(u.public_note)}` : ''}${u.internal_note ? `<br>داخلي: ${esc(u.internal_note)}` : ''}</li>`).join('')}</ul>`);
    $('form', dlg).onsubmit = e => { e.preventDefault(); const f = e.target, b = e.submitter; b.disabled = true;
      guard(async () => { await q(sb.rpc('admin_update_report', {p_id: r.id, p_status: f.elements.status.value, p_team_id: Number(f.elements.team.value) || null, p_public_note: f.elements.pub.value, p_internal_note: f.elements.int.value}));
        toast('تم تحديث البلاغ'); await open(id); await load(); })().finally(() => b.disabled = false); };
  };
  actions(el, {open, print: () => window.print(),
    csv: async () => { const d = await all(build); csv('reports', ['الرقم','المبلغ','الجوال','النوع','الحالة','الفريق','الموقع','الوصف','التاريخ'], d.map(r => [r.report_number, r.reporter_name, r.reporter_phone, typeName(r.type_id), R[r.status], teamName(r.team_id), r.location_text, r.description, fmt(r.created_at)])); }});
  await load();
}

// ---------- المتطوعون ----------
const VFIELDS = [['full_name','الاسم','text',true],['phone','الجوال','tel',true],['email','البريد','email'],['city','المدينة','text',true],['specialty','التخصص'],['category','التصنيف'],['status','الحالة','select',V],['experience','الخبرات','area'],['notes','ملاحظات','area']];
async function volunteers(el) {
  const rows = await all(() => sb.from('volunteers').select('*').order('created_at', {ascending:false}));
  const teams = await q(sb.from('volunteer_teams').select('id,name').order('name'));
  const links = await q(sb.from('team_members').select('*'));
  const teamsOf = id => links.filter(l => l.volunteer_id === id).map(l => teams.find(t => t.id === l.team_id)?.name).filter(Boolean).join('، ');
  const manage = can('volunteers_supervisor');
  el.innerHTML = `<div class="toolbar"><label>بحث<input id="vq" placeholder="الاسم أو المدينة"></label><label>الحالة<select id="vs"><option value="">الكل</option>${opts(V)}</select></label>${manage ? '<button class="btn" data-act="add">إضافة متطوع</button>' : ''}<button class="btn light" data-act="csv">تصدير Excel</button><button class="btn light" data-act="print">طباعة / PDF</button></div><div id="list"></div>`;
  let shown = rows;
  const draw = () => { const s = $('#vq', el).value.trim(), st = $('#vs', el).value;
    shown = rows.filter(v => (!st || v.status === st) && (!s || `${v.full_name} ${v.city}`.includes(s)));
    $('#list', el).innerHTML = table(['الاسم','الجوال','المدينة','التصنيف','الفرق','الحالة','إجراءات'], shown.map(v => [esc(v.full_name), `<span dir="ltr">${esc(v.phone)}</span>`, esc(v.city), esc(v.category) || '—', esc(teamsOf(v.id)) || '—', badge(V, v.status),
      !manage ? '—' : (v.status === 'pending' ? btn('قبول', v.id, 'ok') + ' ' + btn('رفض', v.id, 'no', 'alert') + ' ' : '') + btn('تعديل', v.id, 'edit', 'light') + ' ' + btn('الفرق والمشاركات', v.id, 'log', 'light') + (me.role === 'admin' ? ' ' + btn('حذف', v.id, 'del', 'alert') : '')])); };
  $('#vq', el).oninput = $('#vs', el).oninput = draw; draw();
  const status = (s, t) => async id => { await changed(sb.from('volunteers').update({status:s}).eq('id', id)); toast(t); await volunteers(el); };
  const form = row => edit('بيانات المتطوع', VFIELDS, row, async v => { if (row.id) await changed(sb.from('volunteers').update(v).eq('id', row.id)); else await changed(sb.from('volunteers').insert(v)); await volunteers(el); });
  const log = async id => {
    const v = rows.find(r => String(r.id) === id);
    const acts = await q(sb.from('volunteer_activities').select('*').eq('volunteer_id', id).order('activity_date', {ascending:false}));
    const mine = (await q(sb.from('team_members').select('*').eq('volunteer_id', id))).map(l => l.team_id);
    modal(`<h3>${esc(v.full_name)}</h3><h3>الفرق</h3>${teams.map(t => `<label><input type="checkbox" data-team="${t.id}" ${mine.includes(t.id) ? 'checked' : ''}> ${esc(t.name)}</label>`).join('') || '<p class="muted">لا توجد فرق بعد.</p>'}
    <h3>سجل المشاركات (${acts.reduce((n, a) => n + Number(a.hours), 0)} ساعة)</h3>${table(['النشاط','التاريخ','الساعات'], acts.map(a => [esc(a.title), esc(a.activity_date), Number(a.hours)]))}
    <form><div class="row2"><label>النشاط<input name="title" required></label><label>التاريخ<input type="date" name="date" required></label></div><label>الساعات<input type="number" name="hours" min="0" step="0.5" required></label><button class="btn" type="submit">إضافة مشاركة</button></form>`);
    dlg.querySelectorAll('[data-team]').forEach(c => c.onchange = guard(async () => {
      const team_id = Number(c.dataset.team);
      try { if (c.checked) await changed(sb.from('team_members').insert({team_id, volunteer_id: v.id})); else await changed(sb.from('team_members').delete().eq('team_id', team_id).eq('volunteer_id', v.id)); }
      catch (e) { c.checked = !c.checked; throw e; }
      toast('تم تحديث الفرق'); await volunteers(el);
    }));
    $('form', dlg).onsubmit = e => { e.preventDefault(); const f = e.target; guard(async () => { await changed(sb.from('volunteer_activities').insert({volunteer_id: v.id, title: f.elements.title.value, activity_date: f.elements.date.value, hours: Number(f.elements.hours.value)})); await log(id); })(); };
  };
  actions(el, {ok: status('accepted','تم قبول الطلب'), no: status('rejected','تم رفض الطلب'), add: () => form({status:'accepted'}), edit: id => form(rows.find(r => String(r.id) === id)), log,
    del: async id => { if (!confirm('حذف المتطوع وسجل مشاركاته نهائياً؟')) return; await changed(sb.from('volunteers').delete().eq('id', id)); toast('تم الحذف'); await volunteers(el); },
    print: () => window.print(),
    csv: () => csv('volunteers', ['الاسم','الجوال','البريد','المدينة','التخصص','التصنيف','الفرق','الحالة','تاريخ الطلب'], shown.map(v => [v.full_name, v.phone, v.email, v.city, v.specialty, v.category, teamsOf(v.id), V[v.status], fmt(v.created_at)]))});
}

// ---------- الفرق ----------
async function teams(el) {
  const rows = await q(sb.from('volunteer_teams').select('*').order('name'));
  const stats = await q(sb.rpc('team_stats'));
  const people = can('teams_supervisor','volunteers_supervisor') ? await all(() => sb.from('volunteers').select('id,full_name,status').order('full_name')) : [];
  const eligible = people.filter(p => ['accepted','active'].includes(p.status));
  const manage = can('teams_supervisor');
  const st = id => stats.find(s => s.team_id === id) || {members:0, reports_total:0, reports_done:0};
  const leader = id => people.find(p => p.id === id)?.full_name || '—';
  el.innerHTML = `<div class="toolbar">${manage ? '<button class="btn" data-act="add">إضافة فريق</button>' : ''}<button class="btn light" data-act="csv">تصدير Excel</button><button class="btn light" data-act="print">طباعة / PDF</button></div>` +
    table(['الفريق','المنطقة','القائد','الأعضاء','البلاغات','المكتملة','إجراءات'], rows.map(t => [esc(t.name), esc(t.region), esc(leader(t.leader_id)), st(t.id).members, st(t.id).reports_total, st(t.id).reports_done, manage ? btn('تعديل', t.id, 'edit') + ' ' + btn('الأعضاء', t.id, 'members', 'light') + ' ' + btn('حذف', t.id, 'del', 'alert') : '—']));
  const form = row => edit('بيانات الفريق', [['name','اسم الفريق','text',true],['region','المنطقة / نطاق العمل'],['description','الوصف','area'],['leader_id','قائد الفريق','select',Object.assign({'':'بدون'}, Object.fromEntries(eligible.map(p => [p.id, p.full_name])))],['is_public','يظهر في الموقع العام','bool']], row, async v => {
    if (row.id) await changed(sb.from('volunteer_teams').update(v).eq('id', row.id)); else await changed(sb.from('volunteer_teams').insert(v)); await teams(el); });
  const members = async id => {
    const mine = (await q(sb.from('team_members').select('*').eq('team_id', id))).map(l => l.volunteer_id);
    modal(`<h3>أعضاء الفريق</h3>${eligible.map(p => `<label><input type="checkbox" data-v="${p.id}" ${mine.includes(p.id) ? 'checked' : ''}> ${esc(p.full_name)}</label>`).join('') || '<p class="muted">لا يوجد متطوعون مقبولون بعد.</p>'}`);
    dlg.querySelectorAll('[data-v]').forEach(c => c.onchange = guard(async () => {
      const volunteer_id = Number(c.dataset.v);
      try { if (c.checked) await changed(sb.from('team_members').insert({team_id: Number(id), volunteer_id})); else await changed(sb.from('team_members').delete().eq('team_id', id).eq('volunteer_id', volunteer_id)); }
      catch (e) { c.checked = !c.checked; throw e; }
      toast('تم التحديث'); await teams(el);
    }));
  };
  actions(el, {add: () => form({is_public:true}), edit: id => form(rows.find(r => String(r.id) === id)), members,
    del: async id => { if (!confirm('حذف الفريق؟')) return; await changed(sb.from('volunteer_teams').delete().eq('id', id)); await teams(el); },
    print: () => window.print(),
    csv: () => csv('teams-performance', ['الفريق','المنطقة','القائد','الأعضاء','البلاغات','المكتملة','نسبة الإنجاز %'], rows.map(t => { const s = st(t.id); return [t.name, t.region, leader(t.leader_id), s.members, s.reports_total, s.reports_done, s.reports_total ? Math.round(s.reports_done / s.reports_total * 100) : 0]; }))});
}

// ---------- التقارير ----------
async function analytics(el) {
  el.innerHTML = `<div class="toolbar"><label>الفترة<select id="per"><option value="month">شهرية</option><option value="year">سنوية</option></select></label><label>القيمة<input type="month" id="val"></label><button class="btn light" data-act="csv">تصدير Excel</button><button class="btn light" data-act="print">طباعة / PDF</button></div><div id="out"></div>`;
  const types = await q(sb.from('report_types').select('id,name'));
  const now = new Date(); $('#val', el).value = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
  let table1 = [];
  const run = guard(async () => {
    const v = $('#val', el).value; if (!v) return;
    const [y, m] = v.split('-').map(Number), year = $('#per', el).value === 'year';
    const from = new Date(y, year ? 0 : m-1, 1), to = new Date(year ? y+1 : y, year ? 0 : m, 1);
    const d = await all(() => sb.from('reports').select('status,type_id,created_at,updated_at').gte('created_at', from.toISOString()).lt('created_at', to.toISOString()).order('created_at'));
    const count = (key, name) => Object.entries(d.reduce((a, r) => (a[r[key]] = (a[r[key]] || 0) + 1, a), {})).map(([k, n]) => [name(k), n]);
    const done = d.filter(r => ['completed','closed'].includes(r.status));
    const hours = done.length ? (done.reduce((a, r) => a + (new Date(r.updated_at) - new Date(r.created_at)), 0) / done.length / 36e5).toFixed(1) : '—';
    table1 = [['الإجمالي', d.length], ['المكتملة والمغلقة', done.length], ['نسبة الإنجاز %', d.length ? Math.round(done.length/d.length*100) : 0], ['متوسط ساعات الإنجاز (حتى آخر تحديث)', hours],
      ...count('status', k => 'الحالة: ' + R[k]), ...count('type_id', k => 'النوع: ' + (types.find(t => String(t.id) === k)?.name || k))];
    $('#out', el).innerHTML = `<h3>تقرير البلاغات والأداء — ${year ? y : v}</h3>` + table(['المؤشر','القيمة'], table1.map(r => [esc(r[0]), r[1]]));
  });
  $('#per', el).onchange = $('#val', el).onchange = run;
  actions(el, {print: () => window.print(), csv: () => csv('performance', ['المؤشر','القيمة'], table1)});
  await run();
}

// ---------- المحتوى والإعدادات ----------
const SETTINGS = {
  home: ['الصفحة الرئيسية والشعار', [['title','العنوان الرئيسي'],['text','الوصف','area'],['image','صورة الواجهة','image'],['logo','الشعار','image']]],
  about: ['من نحن والرؤية', [['text','من نحن','area'],['vision','الرؤية','area'],['mission','الرسالة','area'],['goals','الأهداف (هدف في كل سطر)','area']]],
  contact: ['التواصل والروابط', [['phone','الهاتف','tel'],['whatsapp','واتساب (بمفتاح الدولة)','tel'],['email','البريد','email'],['address','العنوان'],['x','رابط X','url'],['instagram','رابط إنستقرام','url'],['snapchat','رابط سناب','url'],['tiktok','رابط تيك توك','url'],['youtube','رابط يوتيوب','url']]],
  legal: ['الخصوصية والشروط (اتركها فارغة للنص الافتراضي)', [['privacy','سياسة الخصوصية','area'],['terms','الشروط والأحكام','area']]]
};
async function settings(el) {
  const S = Object.fromEntries((await q(sb.from('site_settings').select('*'))).map(r => [r.key, r.value]));
  const st = S.stats || {approved:false, items:[]};
  el.innerHTML = `<div class="grid">${Object.entries(SETTINGS).map(([k, [t]]) => `<div class="card"><h3>${t}</h3>${btn('تعديل', k, 'edit')}</div>`).join('')}<div class="card"><h3>إحصائيات الموقع</h3><p>${st.approved ? 'معتمدة' : 'أولية غير معتمدة'}</p>${btn('تعديل', 'stats', 'stats')}</div></div>`;
  const save = async (key, value) => { await changed(sb.from('site_settings').upsert({key, value, updated_at: new Date().toISOString()})); await settings(el); };
  actions(el, {
    edit: key => edit(SETTINGS[key][0], SETTINGS[key][1], S[key] || {}, v => save(key, v)),
    stats: () => edit('إحصائيات الموقع', [...st.items.map((x, i) => ['n' + i, x.label, 'number']), ['approved','أؤكد أن هذه الأرقام معتمدة من الجمعية','bool']],
      Object.assign({approved: st.approved}, ...st.items.map((x, i) => ({['n' + i]: x.n}))),
      v => save('stats', {approved: v.approved, items: st.items.map((x, i) => ({...x, n: v['n' + i]}))}))
  });
}

async function messages(el) {
  const rows = await q(sb.from('contact_messages').select('*').order('created_at', {ascending:false}).limit(300));
  el.innerHTML = table(['الاسم','الجوال','الرسالة','التاريخ',''], rows.map(m => [esc(m.name), `<span dir="ltr">${esc(m.phone)}</span>`, esc(m.message), fmt(m.created_at), m.handled ? 'تمت المتابعة' : btn('تمت المتابعة', m.id, 'done')]), 'لا توجد رسائل.');
  actions(el, {done: async id => { await changed(sb.from('contact_messages').update({handled:true}).eq('id', id)); await messages(el); }});
}

async function users(el) {
  const rows = await q(sb.from('profiles').select('*').order('created_at'));
  el.innerHTML = `<p class="note">لإضافة مستخدم: من Supabase ← Authentication ← Add user، ثم عيّن دوره هنا. من لا دور له لا يرى شيئاً.</p>` +
    table(['المستخدم','البريد','الدور'], rows.map(u => [esc(u.full_name) || '—', esc(u.email), `<select data-u="${u.id}"><option value="">بلا صلاحية</option>${opts(ROLES, u.role)}</select>`]));
  el.querySelectorAll('[data-u]').forEach(s => s.onchange = guard(async () => {
    try { await changed(sb.from('profiles').update({role: s.value || null}).eq('id', s.dataset.u)); toast('تم تحديث الصلاحية'); }
    finally { await users(el); }
  }));
}

async function audit(el) {
  const rows = await q(sb.from('audit_logs').select('*').order('created_at', {ascending:false}).limit(200));
  const people = await q(sb.from('profiles').select('id,email'));
  const op = {INSERT:'إضافة', UPDATE:'تعديل', DELETE:'حذف'};
  el.innerHTML = table(['الوقت','المستخدم','العملية','الجدول','السجل'], rows.map(a => [fmt(a.created_at), esc(people.find(p => p.id === a.actor)?.email || a.actor), op[a.action], esc(a.table_name), esc(a.row_key)]));
}

// ---------- الهيكل والدخول ----------
const SECTIONS = [
  ['overview','الملخص', overview, null],
  ['reports','البلاغات', reports, ['reports_manager']],
  ['volunteers','المتطوعون', volunteers, ['volunteers_supervisor','teams_supervisor']],
  ['teams','الفرق', teams, ['teams_supervisor','volunteers_supervisor','reports_manager']],
  ['analytics','التقارير', analytics, ['reports_manager']],
  ['messages','الرسائل', messages, ['reports_manager']],
  ['report_types','أنواع البلاغات', el => crud(el, 'report_types'), ['reports_manager']],
  ['news','الأخبار', el => crud(el, 'news'), ['content_editor']],
  ['services','الخدمات', el => crud(el, 'services'), ['content_editor']],
  ['achievements','الإنجازات', el => crud(el, 'achievements'), ['content_editor']],
  ['partners','الشركاء', el => crud(el, 'partners'), ['content_editor']],
  ['settings','المحتوى والإعدادات', settings, ['content_editor']],
  ['users','المستخدمون', users, []],
  ['audit','سجل العمليات', audit, []]
];
function shell() {
  const mine = SECTIONS.filter(s => s[3] === null || can(...s[3]));
  app.innerHTML = `<p class="muted">${esc(me.full_name || me.email)} — ${ROLES[me.role]}</p><div class="tabs" role="tablist">${mine.map(s => `<button role="tab" data-tab="${s[0]}">${s[1]}</button>`).join('')}</div><div id="view"></div>`;
  const show = guard(async name => {
    app.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === name));
    const view = document.createElement('div'); view.id = 'view'; view.innerHTML = '<p class="muted">جاري التحميل...</p>'; $('#view').replaceWith(view);
    await mine.find(s => s[0] === name)[2](view);
  });
  app.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => show(b.dataset.tab));
  $('#logout').hidden = false;
  show('overview');
}
function login(message = '') {
  $('#logout').hidden = true;
  app.innerHTML = `<form class="card login"><h2>دخول الإدارة</h2><label>البريد الإلكتروني<input type="email" name="email" required autocomplete="username"></label><label>كلمة المرور<input type="password" name="password" required autocomplete="current-password"></label><button class="btn" type="submit" style="width:100%">دخول</button><p class="msg err">${esc(message)}</p></form>`;
  $('form', app).onsubmit = async e => { e.preventDefault(); const f = e.target, b = e.submitter; b.disabled = true;
    const {error} = await sb.auth.signInWithPassword({email: f.elements.email.value.trim(), password: f.elements.password.value});
    if (error) { $('.msg', f).textContent = 'بيانات الدخول غير صحيحة أو تعذر الاتصال.'; b.disabled = false; } else await start(); };
}
async function start() {
  const {data:{session}} = await sb.auth.getSession();
  if (!session) return login();
  const {data, error} = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
  if (error || !data?.role) { await sb.auth.signOut(); return login(error ? 'تعذر التحقق من الصلاحية.' : 'هذا الحساب لا يملك صلاحية دخول.'); }
  me = data; shell();
}
$('#logout').onclick = async () => { await sb.auth.signOut(); me = null; dlg.close(); login(); };
if (!sb) app.innerHTML = '<div class="card login"><h2>لوحة التحكم غير مفعّلة</h2><p>أضف رابط مشروع Supabase ومفتاحه العام في ملف config.js ثم أعد التحميل.</p></div>';
else start();
})();
