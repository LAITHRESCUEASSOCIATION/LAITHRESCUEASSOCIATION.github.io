/* الموقع العام — ليث V33 */
(() => {
const C = window.LAITH || {};
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const url = v => /^https?:\/\//i.test(v || '') ? esc(v) : '';
const fmt = v => v ? new Date(v).toLocaleString('ar-SA-u-ca-gregory-nu-latn', {dateStyle:'medium', timeStyle:'short'}) : '';
const digits = v => String(v || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[\s-]/g, '');
const STATUS = {new:'جديد', reviewing:'قيد المراجعة', accepted:'مقبول', in_progress:'جارٍ التعامل معه', assigned:'تم إسناده لفريق', completed:'مكتمل', rejected:'مرفوض', closed:'مغلق'};
const sb = C.SUPABASE_URL && C.SUPABASE_KEY && window.supabase ? window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KEY) : null;

// القائمة الجانبية
const drawer = $('.drawer');
$('.menu-btn')?.addEventListener('click', () => drawer.classList.add('open'));
drawer?.addEventListener('click', e => { if (e.target === drawer || e.target.closest('a,button')) drawer.classList.remove('open'); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') drawer?.classList.remove('open'); });

// ظهور ناعم
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }));
  $$('.reveal').forEach(el => io.observe(el));
} else $$('.reveal').forEach(el => el.classList.add('in'));

// خلفية شبكة الاتصال
const cv = $('.hero canvas');
if (cv && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const x = cv.getContext('2d'); let pts = [], w, h, on = true;
  const size = () => { w = cv.width = cv.offsetWidth; h = cv.height = cv.offsetHeight;
    pts = Array.from({length: Math.min(45, w / 18 | 0)}, () => ({x:Math.random()*w, y:Math.random()*h, a:Math.random()-.5, b:Math.random()-.5})); };
  const draw = () => { if (!on) return; x.clearRect(0,0,w,h);
    pts.forEach((p,i) => { p.x += p.a*.35; p.y += p.b*.35; if (p.x<0||p.x>w) p.a*=-1; if (p.y<0||p.y>h) p.b*=-1;
      x.fillStyle='#9fd0ee'; x.fillRect(p.x-1.5,p.y-1.5,3,3);
      for (let j=i+1;j<pts.length;j++){ const q=pts[j], d=Math.hypot(p.x-q.x,p.y-q.y); if (d<120){ x.strokeStyle=`rgba(159,208,238,${(1-d/120)*.5})`; x.beginPath(); x.moveTo(p.x,p.y); x.lineTo(q.x,q.y); x.stroke(); } } });
    requestAnimationFrame(draw); };
  size(); addEventListener('resize', size);
  new IntersectionObserver(([e]) => { const was = on; on = e.isIntersecting; if (on && !was) draw(); }).observe(cv);
  draw();
}

// ---------- المحتوى ----------
const empty = t => `<div class="empty">${esc(t)}</div>`;
const KIND = {first_place:'مركز أول', honor:'تكريم', achievement:'إنجاز'};
const cards = {
  services: s => `<article class="card"><h3>${esc(s.title)}</h3><p>${esc(s.description)}</p></article>`,
  news: n => `<article class="card">${url(n.image_url)?`<img class="cover" loading="lazy" src="${url(n.image_url)}" alt="">`:''}<span class="muted">${esc(fmt(n.publish_at))}</span><h3>${esc(n.title)}</h3><p class="prose">${esc(n.body)}</p></article>`,
  achievements: a => `<article class="card">${url(a.image_url)?`<img class="cover" loading="lazy" src="${url(a.image_url)}" alt="">`:''}<span class="badge s-reviewing">${esc(KIND[a.kind])}</span><h3>${esc(a.title)}</h3><p>${esc(a.description)}</p><span class="muted">${esc(a.achieved_on)}</span></article>`,
  partners: p => `<article class="card" style="text-align:center">${url(p.logo_url)?`<img class="logo" loading="lazy" src="${url(p.logo_url)}" alt="${esc(p.name)}">`:''}<h3>${url(p.website)?`<a href="${url(p.website)}" target="_blank" rel="noopener">${esc(p.name)}</a>`:esc(p.name)}</h3></article>`,
  teams: t => `<article class="card"><h3>${esc(t.name)}</h3><p>${esc(t.description)}</p><span class="badge">${esc(t.region || 'كل المناطق')}</span> <span class="badge">${Number(t.members)} عضو</span></article>`
};
const NONE = {services:'ستُضاف خدمات الجمعية قريباً.', news:'لا توجد أخبار منشورة حتى الآن.', achievements:'ستُعرض الإنجازات والتكريمات بعد إضافتها.', partners:'ستُعرض قائمة الشركاء بعد إضافتها.', teams:'ستُعرض الفرق التطوعية بعد إضافتها.'};
async function loadLists() {
  for (const box of $$('[data-list]')) {
    const kind = box.dataset.list, limit = Number(box.dataset.limit) || 100;
    if (!sb) { if (!box.children.length) box.innerHTML = empty(NONE[kind]); continue; }
    let q;
    if (kind === 'teams') q = sb.rpc('public_teams');
    else {
      q = sb.from(kind).select('*');
      if (kind === 'news') { q = q.eq('published', true).lte('publish_at', new Date().toISOString()).order('publish_at', {ascending:false}); if (box.dataset.limit) q = q.eq('featured', true); }
      else { q = q.eq('published', true); q = kind === 'achievements' ? q.order('achieved_on', {ascending:false}) : q.order('sort'); }
      q = q.limit(limit);
    }
    const {data, error} = await q;
    if (error) { box.innerHTML = empty('تعذر تحميل المحتوى. حدّث الصفحة أو حاول لاحقاً.'); continue; }
    box.innerHTML = data.length ? data.slice(0, limit).map(cards[kind]).join('') : empty(NONE[kind]);
  }
}
function renderStats(s) {
  const box = $('#stats'); if (!box || !s) return;
  box.innerHTML = s.items.map(i => `<div class="stat"><b>${Number(i.n).toLocaleString('en')}+</b><span>${esc(i.label)}</span></div>`).join('');
  $('#statsNote').hidden = !!s.approved;
}
async function loadSettings() {
  if (!sb) return;
  const {data} = await sb.from('site_settings').select('key,value');
  if (!data) return;
  const S = Object.fromEntries(data.map(r => [r.key, r.value]));
  renderStats(S.stats);
  $$('[data-text]').forEach(el => { const [k, f] = el.dataset.text.split('.'); const v = S[k]?.[f]; if (v) el.textContent = v; });
  const hero = S.home?.image; if (url(hero) && $('#heroImg')) { $('#heroImg').src = hero; $('#heroImg').hidden = false; }
  const logo = S.home?.logo; if (url(logo)) $$('img[data-logo]').forEach(i => i.src = logo);
  const c = S.contact || {};
  const items = [];
  if (c.phone) items.push(`<li>الهاتف: <a href="tel:${esc(c.phone)}" dir="ltr">${esc(c.phone)}</a></li>`);
  if (c.whatsapp) items.push(`<li><a href="https://wa.me/${esc(c.whatsapp.replace(/\D/g,''))}" target="_blank" rel="noopener">واتساب</a></li>`);
  if (c.email) items.push(`<li><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></li>`);
  if (c.address) items.push(`<li>${esc(c.address)}</li>`);
  for (const [k, l] of [['x','منصة X'],['instagram','إنستقرام'],['snapchat','سناب شات'],['tiktok','تيك توك'],['youtube','يوتيوب']])
    if (url(c[k])) items.push(`<li><a href="${url(c[k])}" target="_blank" rel="noopener">${l}</a></li>`);
  if (items.length) $$('[data-contact]').forEach(el => el.innerHTML = items.join(''));
}

// ---------- النماذج ----------
function wire(form, run) {
  if (!form) return;
  const msg = $('.msg', form), btn = $('button[type=submit]', form);
  if (!sb) { btn.disabled = true; msg.className = 'msg err'; msg.textContent = 'النموذج غير مفعّل بعد: لم تُربط قاعدة البيانات، ولن يصل أي إرسال.'; return; }
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (btn.disabled) return;
    btn.disabled = true; msg.className = 'msg'; msg.textContent = 'جاري الإرسال...';
    try { await run(form, msg); }
    catch (err) { msg.className = 'msg err'; msg.textContent = /[؀-ۿ]/.test(err?.message) ? err.message : 'تعذر الإرسال. تحقق من الاتصال وحاول مرة أخرى.'; }
    btn.disabled = false;
  });
}
const val = (f, n) => f.elements[n].value.trim();
const call = async (fn, args) => { const {data, error} = await sb.rpc(fn, args); if (error) throw error; return data; };

async function shrink(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 600000) return file;
  try {
    const bmp = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = Object.assign(document.createElement('canvas'), {width: bmp.width*k, height: bmp.height*k});
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .82));
    return new File([blob], 'photo.jpg', {type:'image/jpeg'});
  } catch { return file; }
}

const reportForm = $('#reportForm');
if (reportForm) {
  let lat = null, lng = null, map, marker;
  const setPos = (a, b, move) => { lat = +a.toFixed(6); lng = +b.toFixed(6); $('#coords').textContent = `الإحداثيات: ${lat}, ${lng}`;
    if (map) { marker ? marker.setLatLng([lat,lng]) : marker = L.circleMarker([lat,lng], {radius:10, color:'#b3261e'}).addTo(map); if (move) map.setView([lat,lng], 16); } };
  if (window.L) { map = L.map('map').setView([24.7136, 46.6753], 5);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom:19, attribution:'&copy; OpenStreetMap'}).addTo(map);
    map.on('click', e => setPos(e.latlng.lat, e.latlng.lng)); }
  else $('#map').outerHTML = '<p class="note">تعذر تحميل الخريطة. اكتب وصف الموقع، أو استخدم زر تحديد موقعي.</p>';
  $('#locate').addEventListener('click', () => {
    $('#coords').textContent = 'جاري تحديد الموقع...';
    if (!navigator.geolocation) return $('#coords').textContent = 'جهازك لا يدعم تحديد الموقع.';
    navigator.geolocation.getCurrentPosition(p => setPos(p.coords.latitude, p.coords.longitude, true),
      () => $('#coords').textContent = 'تعذر تحديد الموقع. اسمح بالوصول للموقع أو اختر من الخريطة.', {enableHighAccuracy:true, timeout:15000});
  });
  if (sb) sb.from('report_types').select('id,name').eq('active', true).order('sort').then(({data, error}) => {
    const sel = reportForm.elements.type;
    if (error || !data?.length) { $('.msg', reportForm).textContent = 'تعذر تحميل أنواع البلاغات. حدّث الصفحة.'; return; }
    sel.innerHTML = '<option value="">اختر نوع البلاغ</option>' + data.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('');
  });
  wire(reportForm, async (f, msg) => {
    const files = [...f.elements.files.files];
    if (files.length > 5) throw new Error('الحد الأقصى 5 ملفات.');
    if (files.some(x => !/^(image\/(jpeg|png|webp|heic)|video\/(mp4|quicktime)|application\/pdf)$/.test(x.type))) throw new Error('المسموح: صور، فيديو MP4 أو MOV، أو PDF.');
    const ready = await Promise.all(files.map(shrink));
    if (ready.some(x => x.size > 10 * 1024 * 1024)) throw new Error('حجم كل ملف يجب ألا يتجاوز 10 ميجابايت.');
    const when = val(f, 'when');
    const r = await call('submit_report', {p_name: val(f,'name'), p_phone: digits(val(f,'phone')), p_type_id: Number(val(f,'type')),
      p_description: val(f,'description'), p_location: val(f,'location'), p_lat: lat, p_lng: lng,
      p_contact: val(f,'contact'), p_incident_at: when ? new Date(when).toISOString() : null});
    if (!r?.report_number) throw new Error('لم يتأكد حفظ البلاغ. اتصل بنا أو حاول مرة أخرى.');
    let failed = 0;
    for (const [i, x] of ready.entries()) {
      msg.textContent = `تم حفظ البلاغ. جاري رفع الملف ${i+1} من ${ready.length}...`;
      const ext = (x.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
      const {error} = await sb.storage.from('report-files').upload(`${r.upload_token}/${i+1}.${ext}`, x, {contentType: x.type});
      if (error) failed++;
    }
    f.hidden = true;
    const done = $('#done'); done.hidden = false;
    done.innerHTML = `<h2>تم استلام بلاغك</h2><p>رقم المتابعة:</p><code>${esc(r.report_number)}</code><p>وقت التقديم: ${esc(fmt(r.created_at))}</p><p>احتفظ بالرقم لمتابعة الحالة.</p>${failed ? `<p class="msg err">تنبيه: لم يُرفع ${failed} من المرفقات.</p>` : ''}<div class="actions" style="justify-content:center;margin-top:12px"><a class="btn" href="track.html?n=${encodeURIComponent(r.report_number)}">متابعة البلاغ</a></div>`;
    done.scrollIntoView({block:'center'});
  });
}

const trackForm = $('#trackForm');
wire(trackForm, async (f, msg) => {
  const out = $('#trackResult'); out.innerHTML = '';
  const r = await call('track_report', {p_number: val(f, 'number')});
  msg.textContent = '';
  if (!r) { msg.className = 'msg err'; msg.textContent = 'لا يوجد بلاغ بهذا الرقم.'; return; }
  out.innerHTML = `<div class="card" style="max-width:720px;margin:14px auto"><h3 dir="ltr" style="text-align:right">${esc(r.report_number)}</h3><p>${esc(r.type)} · ${esc(fmt(r.created_at))}</p><p>الحالة الحالية: <span class="badge s-${esc(r.status)}">${esc(STATUS[r.status])}</span></p><ul class="timeline">${r.updates.map(u => `<li><b>${esc(STATUS[u.status])}</b><br><span class="muted">${esc(fmt(u.at))}</span>${u.note ? `<br>${esc(u.note)}` : ''}</li>`).join('')}</ul></div>`;
});
const qn = new URLSearchParams(location.search).get('n');
if (trackForm && qn) { trackForm.elements.number.value = qn; if (sb) trackForm.requestSubmit(); }

wire($('#joinForm'), async (f, msg) => {
  if (!f.elements.consent.checked) throw new Error('وافق على سياسة الخصوصية أولاً.');
  await call('submit_volunteer', {p_name: val(f,'name'), p_phone: digits(val(f,'phone')), p_city: val(f,'city'), p_email: val(f,'email') || null, p_specialty: val(f,'specialty') || null, p_experience: val(f,'experience') || null});
  f.reset(); msg.className = 'msg ok'; msg.textContent = 'تم استلام طلبك، وسيتواصل معك المشرف بعد المراجعة.';
});
wire($('#contactForm'), async (f, msg) => {
  await call('submit_contact', {p_name: val(f,'name'), p_phone: digits(val(f,'phone')), p_message: val(f,'message')});
  f.reset(); msg.className = 'msg ok'; msg.textContent = 'وصلت رسالتك. شكراً لك.';
});

loadSettings(); loadLists();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
})();
