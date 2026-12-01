const sb = supabase.createClient(CONFIG.url, CONFIG.key);
const EMAIL = u => u.trim().toLowerCase() + '@nabd.app';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => Number(n || 0).toLocaleString('ar-EG-u-nu-latn', {maximumFractionDigits: 2});
const num = n => Number(n || 0).toLocaleString('ar-EG-u-nu-latn', {maximumFractionDigits: 2});
const tm = d => d ? new Date(d).toLocaleTimeString('ar-EG-u-nu-latn', {hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Cairo'}) : '-';
const dt = d => new Date(d).toLocaleString('ar-EG-u-nu-latn', {dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Cairo'});
const ROLE = {admin: 'مدير', manager: 'مشرف', employee: 'موظف'};
const IC = {
  home: '<path d="M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l3 12h11l2-8H6"/>',
  box: '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v9"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6"/><path d="M17 4a3.5 3.5 0 0 1 0 7M22 21c0-3-2-5-5-5.7"/>',
  file: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>'
};
const ico = n => `<svg viewBox="0 0 24 24">${IC[n]}</svg>`;
const LOGO = '<img src="logo-mark.png" alt="أطلس" class="mark">';
const LOGOFULL = '<img src="logo-full.png" alt="أطلس للتعدين" class="full">';

let S = {user: null, prof: null, route: 'home', cart: [], cust: null, products: [], q: ''};

/* ---------- speed: in-memory cache + shell built once ---------- */
const C = {};
const peek = k => (C[k] ? C[k].v : null);
const keep = (k, v) => { C[k] = {v, t: Date.now()}; };
const bust = (...ks) => ks.forEach(k => delete C[k]);
let shellUp = false;
function navState() { document.querySelectorAll('.nav a, .tabs a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + S.route)); }
const WAIT = '<div class="mut">...</div>';

function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 3000); }
async function rpc(fn, args) { const {data, error} = await sb.rpc(fn, args); if (error) { toast(error.message); throw error; } return data; }
async function q(p) { const {data, error} = await p; if (error) { toast(error.message); throw error; } return data; }
function modal(html) { const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div class="in">${html}</div>`; m.addEventListener('click', e => { if (e.target === m) m.remove(); }); document.body.appendChild(m); return m; }
const isMgr = () => S.prof && ['admin', 'manager'].includes(S.prof.role);
const isAdm = () => S.prof && S.prof.role === 'admin';

/* ---------- auth ---------- */
function loginView(mode = 'in', msg = '') {
  shellUp = false;
  $('#app').innerHTML = `<div class="login"><div class="box">
  <div class="logo">${LOGOFULL}</div><h1>أطلس للتعدين</h1><p>${mode === 'first' ? 'إنشاء حساب المدير الأول' : 'نظام إدارة الشركة'}</p>
  ${msg ? `<div class="pill bad" style="display:block;margin-bottom:10px;text-align:center">${esc(msg)}</div>` : ''}
  <form id="lf">${mode === 'first' ? '<label>الاسم</label><input id="ln" required>' : ''}
  <label>اسم المستخدم</label><input id="lu" autocomplete="username" autocapitalize="none" dir="ltr" required>
  <label>كلمة السر</label><input id="lp" type="password" autocomplete="current-password" dir="ltr" minlength="6" required>
  <div style="height:14px"></div><button class="btn block">${mode === 'first' ? 'إنشاء الحساب' : 'دخول'}</button></form>
  <p style="margin-top:14px;font-size:12px"><a href="#" id="sw">${mode === 'first' ? 'رجوع لتسجيل الدخول' : 'أول تشغيل؟ أنشئ حساب المدير'}</a></p></div></div>`;
  $('#sw').onclick = e => { e.preventDefault(); loginView(mode === 'first' ? 'in' : 'first'); };
  $('#lf').onsubmit = async e => {
    e.preventDefault(); const u = $('#lu').value, p = $('#lp').value;
    if (!/^[a-z0-9._-]+$/i.test(u)) return loginView(mode, 'اسم المستخدم حروف إنجليزية وأرقام فقط');
    let r;
    if (mode === 'first') r = await sb.auth.signUp({email: EMAIL(u), password: p, options: {data: {name: $('#ln').value}}});
    else r = await sb.auth.signInWithPassword({email: EMAIL(u), password: p});
    if (r.error) return loginView(mode, mode === 'in' ? 'بيانات الدخول غير صحيحة' : r.error.message);
    boot();
  };
}
async function boot() {
  const {data: {session}} = await sb.auth.getSession();
  if (!session) return loginView();
  S.user = session.user;
  const {data: prof} = await sb.from('profiles').select('*').eq('id', S.user.id).single();
  S.prof = prof;
  if (!prof || !prof.approved || !prof.active) {
    $('#app').innerHTML = `<div class="login"><div class="box"><div class="logo">${LOGO}</div><h1>بانتظار التفعيل</h1><p>حسابك لم يُفعّل بعد. تواصل مع المدير.</p><button class="btn block ghost" id="lo">خروج</button></div></div>`;
    $('#lo').onclick = async () => { await sb.auth.signOut(); loginView(); }; return;
  }
  S.route = location.hash.slice(1) || 'home';
  render();
}
window.addEventListener('hashchange', () => { if (S.prof) { S.route = location.hash.slice(1) || 'home'; render(); } });

/* ---------- shell ---------- */
function pages() {
  const p = [['home', 'الرئيسية', 'home'], ['pos', 'بيع', 'cart'], ['stock', 'المخزن', 'box'], ['customers', 'العملاء', 'users'], ['invoices', 'الفواتير', 'file'], ['attendance', 'الحضور', 'clock']];
  if (isAdm()) p.push(['team', 'الفريق', 'shield']);
  return p;
}
function shell(inner) {
  const nav = pages().map(([k, l, i]) => `<a href="#${k}" class="${S.route === k ? 'on' : ''}">${ico(i)}<span>${l}</span></a>`).join('');
  const tabs = pages().map(([k, l, i]) => `<a href="#${k}" class="${S.route === k ? 'on' : ''}">${ico(i)}<span>${l}</span></a>`).join('');
  $('#app').innerHTML = `<div class="shell"><aside class="side"><div class="brand">${LOGO}<div>أطلس للتعدين<small>نظام إدارة الشركة</small></div></div><nav class="nav">${nav}</nav>
  <div class="me"><b>${esc(S.prof.name)}</b>${ROLE[S.prof.role]}<div class="row" style="margin-top:8px"><button class="btn ghost sm" id="th">🌓</button><button class="btn ghost sm" id="out">خروج</button></div></div></aside>
  <main class="main"><div class="topbar">${LOGO}<span>أطلس للتعدين</span><span class="sp"></span><button class="btn ghost sm" id="th2">🌓</button><button class="btn ghost sm" id="out2">خروج</button></div><div id="page">${inner}</div></main><nav class="tabs">${tabs}</nav></div>`;
  const th = () => { const d = document.documentElement; d.dataset.theme = d.dataset.theme === 'light' ? '' : 'light'; localStorage.theme = d.dataset.theme; };
  const out = async () => { await sb.auth.signOut(); S = {user: null, prof: null, route: 'home', cart: [], cust: null, products: [], q: ''}; bust('home', 'posdata', 'stockdata', 'customers', 'invoices', 'attendance'); loginView(); };
  $('#th').onclick = $('#th2').onclick = th; $('#out').onclick = $('#out2').onclick = out;
}
async function render() {
  if (!shellUp) { shell(WAIT); shellUp = true; } else { navState(); }
  const R = {home, pos, stock, customers, invoices, attendance, team}[S.route] || home;
  try { await R(); } catch (e) { console.error(e); }
}
const page = h => { $('#page').innerHTML = h; };

/* ---------- dashboard ---------- */
async function home() {
  const load = () => Promise.all([rpc('dash'), rpc('team_board'), q(sb.from('attendance').select('*').eq('user_id', S.user.id).order('day', {ascending: false}).limit(1))]);
  const paint = ([d, board, att]) => {
    const today = new Date().toLocaleDateString('en-CA', {timeZone: 'Africa/Cairo'});
    const a = att[0] && att[0].day === today ? att[0] : null;
    const mx = Math.max(1, ...d.week.map(w => +w.total));
    const bars = d.week.map((w, i) => { const h = Math.round(+w.total / mx * 90); const x = i * 48 + 6;
      return `<rect x="${x}" y="${100 - h}" width="38" height="${h}" rx="7" fill="url(#g)"/><text x="${x + 19}" y="${96 - h}" font-size="9.5" fill="currentColor" text-anchor="middle" opacity=".7">${+w.total ? Math.round(+w.total) : ''}</text><text x="${x + 19}" y="118" font-size="10" fill="currentColor" text-anchor="middle" opacity=".6">${new Date(w.day).toLocaleDateString('ar-EG-u-nu-latn', {weekday: 'short'})}</text>`; }).join('');
    const lm = Math.max(1, ...d.leaders.map(l => +l.total));
    page(`<h2>أهلاً ${esc(S.prof.name)} 👋</h2>
    <div class="card row"><div><div class="big">${a ? (a.t_out ? 'انتهى يومك ✔' : 'أنت متواجد الآن') : 'لم تسجل حضورك اليوم'}</div><div class="mut">${a ? 'حضور ' + tm(a.t_in) + (a.t_out ? ' • انصراف ' + tm(a.t_out) : '') + (a.late ? ' • متأخر' : '') : 'سجل حضورك من تبويب الحضور'}</div></div><span class="sp"></span><a class="btn" href="#attendance">${a && !a.t_out ? 'تسجيل الانصراف' : 'تسجيل الحضور'}</a></div>
    <div class="grid" style="margin-bottom:14px"><div class="kpi"><small>${isMgr() ? 'مبيعات اليوم' : 'مبيعاتك اليوم'}</small><div class="v">${money(d.today_total)} <span>ج.م</span></div></div>
    <div class="kpi"><small>عدد الفواتير</small><div class="v">${num(d.today_count)}</div></div>
    <div class="kpi"><small>المتواجدون الآن</small><div class="v">${num(d.present)} <span>من ${num(d.staff)}</span></div></div>
    ${isMgr() ? `<div class="kpi"><small>قيمة المخزون (بالتكلفة)</small><div class="v">${money(d.stock_value)}</div></div><div class="kpi"><small>مستحقات عند العملاء</small><div class="v">${money(d.receivables)}</div></div>` : ''}</div>
    <div class="g2"><div class="card"><h3>📈 آخر 7 أيام</h3><svg viewBox="0 0 336 124" width="100%"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd77a"/><stop offset="1" stop-color="#f0b942"/></linearGradient></defs>${bars}</svg></div>
    <div class="card"><h3>🟢 الفريق الآن</h3><div class="team">${board.map(b => `<span><i class="dot ${b.t_in && !b.t_out ? 'on' : ''}"></i>${esc(b.name)}${b.t_in ? ` <small class="mut">&nbsp;${tm(b.t_in)}</small>` : ''}</span>`).join('') || '<span class="mut">لا أحد</span>'}</div></div>
    <div class="card"><h3>🔮 توقع نفاد المخزون</h3>${d.runout.length ? `<table>${d.runout.map(r => `<tr><td>${esc(r.name)}</td><td>${num(r.qty)}</td><td><span class="pill ${r.days != null && r.days < 4 ? 'bad' : 'warn'}">${r.days != null ? 'يكفي ' + num(r.days) + ' يوم' : 'مخزون قليل'}</span></td></tr>`).join('')}</table>` : '<div class="mut">المخزون مطمئن ✅</div>'}<div class="mut" style="font-size:12px;margin-top:6px">محسوب من متوسط مبيعات آخر 14 يوم</div></div>
    <div class="card"><h3>🏆 أفضل البائعين هذا الشهر</h3>${d.leaders.map(l => `<div style="margin-bottom:9px"><div class="row"><b>${esc(l.name)}</b><span class="sp"></span><span class="mut">${money(l.total)} • ${num(l.n)} فاتورة</span></div><div class="bar"><i style="width:${Math.round(l.total / lm * 100)}%"></i></div></div>`).join('') || '<div class="mut">لا مبيعات بعد</div>'}</div>
    <div class="card"><h3>⚡ آخر النشاط</h3>${d.recent.map(r => `<div class="row" style="padding:5px 0"><span>${esc(r.name)} • فاتورة #${r.id}</span><span class="sp"></span><b>${money(r.total)}</b><small class="mut">${tm(r.created_at)}</small></div>`).join('') || '<div class="mut">لا نشاط</div>'}</div></div>`);
  };
  const c = peek('home');
  if (c) { paint(c); load().then(v => { keep('home', v); if (S.route === 'home') paint(v); }).catch(e => console.error(e)); return; }
  page(WAIT);
  const v = await load(); keep('home', v); if (S.route === 'home') paint(v);
}

/* ---------- POS ---------- */
async function pos() {
  const load = () => Promise.all([q(sb.from('products').select('*').order('name')), q(sb.from('customers').select('id,name,phone,balance').order('name'))]);
  const setup = (products, custs) => {
    S.products = products;
    const draw = () => {
      const f = S.q.trim().toLowerCase();
      const list = S.products.filter(p => !f || p.name.toLowerCase().includes(f) || (p.sku || '').toLowerCase().includes(f));
      const total = S.cart.reduce((s, l) => s + l.price * l.qty, 0);
      $('#tiles').innerHTML = list.map(p => `<button class="tile" data-id="${p.id}" ${p.qty <= 0 ? 'disabled style="opacity:.4"' : ''}><b>${esc(p.name)}</b><div>${money(p.price)}</div><small>متاح ${num(p.qty)}</small></button>`).join('') || '<div class="mut">لا أصناف</div>';
      $('#cart').innerHTML = S.cart.map((l, i) => `<div class="cartline"><div class="sp"><b>${esc(l.name)}</b><div class="mut">${money(l.price)}</div></div><div class="qty"><button data-m="${i}">−</button><b>${num(l.qty)}</b><button data-p="${i}">+</button></div><b style="min-width:70px;text-align:left">${money(l.price * l.qty)}</b></div>`).join('') || '<div class="mut" style="padding:20px 0;text-align:center">السلة فارغة</div>';
      $('#tot').textContent = money(total); $('#paid').placeholder = money(total);
      document.querySelectorAll('.tile').forEach(b => b.onclick = () => { const p = S.products.find(x => x.id == b.dataset.id); const l = S.cart.find(x => x.id === p.id); if (l) { if (l.qty < p.qty) l.qty++; else toast('وصلت للكمية المتاحة'); } else S.cart.push({id: p.id, name: p.name, price: +p.price, qty: 1}); draw(); });
      document.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { const l = S.cart[b.dataset.m]; l.qty--; if (l.qty <= 0) S.cart.splice(b.dataset.m, 1); draw(); });
      document.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { const l = S.cart[b.dataset.p]; const p = S.products.find(x => x.id === l.id); if (l.qty < p.qty) l.qty++; else toast('وصلت للكمية المتاحة'); draw(); });
    };
    page(`<h2>بيع جديد</h2><div class="pos"><div class="card"><input id="sq" placeholder="🔍 ابحث عن صنف أو كود" value="${esc(S.q)}"><div style="height:10px"></div><div class="tiles" id="tiles"></div></div>
    <div class="card"><h3>🧾 الفاتورة</h3><div id="cart"></div>
    <label>العميل</label><select id="cs"><option value="">عميل نقدي</option>${custs.map(c => `<option value="${c.id}" ${S.cust == c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
    <div class="row"><div class="sp"><label>طريقة الدفع</label><select id="pm"><option value="cash">نقدي</option><option value="card">فيزا</option><option value="transfer">تحويل</option></select></div><div class="sp"><label>المدفوع (اتركه فارغاً = بالكامل)</label><input id="paid" type="number" step="any" inputmode="decimal"></div></div>
    <div class="row" style="margin:14px 0"><span class="big">الإجمالي</span><span class="sp"></span><span class="big" id="tot">0</span></div><button class="btn block" id="go">إصدار الفاتورة</button></div></div>`);
    $('#sq').oninput = e => { S.q = e.target.value; draw(); $('#sq').focus(); };
    $('#cs').onchange = e => S.cust = e.target.value;
    $('#go').onclick = async () => {
      if (!S.cart.length) return toast('السلة فارغة');
      const total = S.cart.reduce((s, l) => s + l.price * l.qty, 0); const pv = $('#paid').value;
      const paid = pv === '' ? total : +pv;
      if (paid < total && !S.cust) return toast('البيع الآجل يحتاج اختيار عميل');
      $('#go').disabled = true;
      try {
        const id = await rpc('create_invoice', {p_customer: S.cust ? +S.cust : null, p_items: S.cart.map(l => ({id: l.id, qty: l.qty})), p_paid: paid, p_method: $('#pm').value});
        S.cart.forEach(l => { const p = S.products.find(x => x.id === l.id); if (p) p.qty = Math.max(0, p.qty - l.qty); });
        keep('posdata', [S.products, (peek('posdata') || [[], []])[1]]);
        bust('invoices', 'home', 'stockdata');
        S.cart = []; S.cust = null; toast('تم إصدار الفاتورة #' + id); showInvoice(id);
        S.route = 'pos'; pos();
      } catch (e) { $('#go').disabled = false; }
    };
    draw();
  };
  const c = peek('posdata');
  if (c) { setup(c[0], c[1]); load().then(v => keep('posdata', v)).catch(() => {}); return; }
  page(WAIT);
  const v = await load(); keep('posdata', v); if (S.route === 'pos') setup(v[0], v[1]);
}
async function showInvoice(id) {
  const [[inv], items, coRows] = await Promise.all([
    q(sb.from('invoices').select('*, customers(name,phone), profiles(name)').eq('id', id)),
    q(sb.from('invoice_items').select('*').eq('invoice_id', id)),
    q(sb.from('settings').select('*').eq('key', 'company'))]);
  const co = coRows[0]?.value || '';
  let ph = (inv.customers?.phone || '').replace(/\D/g, ''); if (ph.startsWith('0')) ph = '2' + ph;
  const text = `${co}\nفاتورة رقم ${inv.id}\n` + items.map(i => `${i.name} × ${num(i.qty)} = ${money(i.qty * i.price)}`).join('\n') + `\nالإجمالي: ${money(inv.total)}\nالمدفوع: ${money(inv.paid)}` + (inv.total > inv.paid ? `\nالمتبقي: ${money(inv.total - inv.paid)}` : '') + '\nشكراً لتعاملكم معنا';
  modal(`<div style="text-align:center"><img src="logo-full.png" style="width:110px;height:auto;margin-bottom:6px" alt=""><h2 style="margin:0">${esc(co)}</h2><div class="mut">فاتورة رقم ${inv.id} • ${dt(inv.created_at)}</div><div class="mut">العميل: ${esc(inv.customers?.name || 'نقدي')} • البائع: ${esc(inv.profiles?.name || '')}</div></div><hr style="border:0;border-top:1px dashed var(--line);margin:14px 0">
  <table>${items.map(i => `<tr><td>${esc(i.name)}</td><td>${num(i.qty)} × ${money(i.price)}</td><td><b>${money(i.qty * i.price)}</b></td></tr>`).join('')}</table>
  <div class="row" style="margin-top:12px"><span class="big">الإجمالي</span><span class="sp"></span><span class="big">${money(inv.total)}</span></div>
  <div class="row mut"><span>المدفوع</span><span class="sp"></span><span>${money(inv.paid)}</span></div>${inv.total > inv.paid ? `<div class="row"><span class="pill bad">متبقي ${money(inv.total - inv.paid)}</span></div>` : ''}
  <div class="row noprint" style="margin-top:16px"><button class="btn sm" onclick="print()">🖨 طباعة</button><a class="btn sm ghost" target="_blank" href="https://wa.me/${ph}?text=${encodeURIComponent(text)}">واتساب</a></div>`);
}

/* ---------- stock ---------- */
async function stock() {
  const load = async () => {
    const [ps, cs] = await Promise.all([q(sb.from('products').select('*').order('name')), isMgr() ? q(sb.from('product_costs').select('*')) : Promise.resolve([])]);
    if (isMgr()) ps.forEach(p => p.cost = (cs.find(c => c.product_id === p.id) || {}).cost || 0);
    return ps;
  };
  const paint = ps => {
    const keepFilter = $('#fs') ? $('#fs').value : '';
    page(`<div class="row"><h2 class="sp">المخزن</h2>${isMgr() ? '<button class="btn" id="add">+ صنف</button>' : ''}</div>
    <div class="card"><input id="fs" placeholder="🔍 بحث"><div class="scroll" style="margin-top:8px"><table><tr><th>الصنف</th><th>الكود</th><th>السعر</th>${isMgr() ? '<th>التكلفة</th>' : ''}<th>المتاح</th>${isMgr() ? '<th></th>' : ''}</tr><tbody id="tb"></tbody></table></div></div>`);
    $('#fs').value = keepFilter;
    const draw = () => { const f = $('#fs').value.toLowerCase(); $('#tb').innerHTML = ps.filter(p => p.name.toLowerCase().includes(f) || (p.sku || '').toLowerCase().includes(f)).map(p => `<tr><td><b>${esc(p.name)}</b><div class="mut">${esc(p.category || '')}</div></td><td>${esc(p.sku || '')}</td><td>${money(p.price)}</td>${isMgr() ? `<td>${money(p.cost)}</td>` : ''}<td><span class="pill ${p.qty <= p.min_qty ? 'bad' : 'ok'}">${num(p.qty)}</span></td>${isMgr() ? `<td><button class="btn ghost sm" data-adj="${p.id}">± كمية</button> <button class="btn ghost sm" data-ed="${p.id}">تعديل</button></td>` : ''}</tr>`).join('');
      document.querySelectorAll('[data-adj]').forEach(b => b.onclick = () => adjust(ps.find(p => p.id == b.dataset.adj)));
      document.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => prodForm(ps.find(p => p.id == b.dataset.ed))); };
    $('#fs').oninput = draw; draw();
    if (isMgr()) $('#add').onclick = () => prodForm();
  };
  const c = peek('stockdata');
  if (c) { paint(c); load().then(v => { keep('stockdata', v); if (S.route === 'stock') paint(v); }).catch(() => {}); return; }
  page(WAIT);
  const v = await load(); keep('stockdata', v); if (S.route === 'stock') paint(v);
}
function prodForm(p) {
  const m = modal(`<h3>${p ? 'تعديل صنف' : 'صنف جديد'}</h3><form id="pf"><label>الاسم</label><input id="a1" required value="${esc(p?.name || '')}"><div class="row"><div class="sp"><label>الكود</label><input id="a2" value="${esc(p?.sku || '')}"></div><div class="sp"><label>التصنيف</label><input id="a3" value="${esc(p?.category || '')}"></div></div>
  <div class="row"><div class="sp"><label>سعر البيع</label><input id="a4" type="number" step="any" required value="${p?.price ?? ''}"></div><div class="sp"><label>التكلفة</label><input id="a5" type="number" step="any" value="${p?.cost ?? 0}"></div></div>
  <div class="row"><div class="sp"><label>${p ? 'الكمية (تعديل من ± كمية)' : 'الكمية الافتتاحية'}</label><input id="a6" type="number" step="any" value="${p?.qty ?? 0}" ${p ? 'disabled' : ''}></div><div class="sp"><label>حد التنبيه</label><input id="a7" type="number" step="any" value="${p?.min_qty ?? 5}"></div></div>
  <div style="height:12px"></div><button class="btn block">حفظ</button></form>`);
  m.querySelector('#pf').onsubmit = async e => { e.preventDefault();
    const row = {name: $('#a1').value, sku: $('#a2').value, category: $('#a3').value, price: +$('#a4').value, min_qty: +$('#a7').value}; let pid = p?.id;
    if (p) await q(sb.from('products').update(row).eq('id', p.id)); else { row.qty = +$('#a6').value; pid = (await q(sb.from('products').insert(row).select().single())).id; }
    await q(sb.from('product_costs').upsert({product_id: pid, cost: +$('#a5').value}));
    bust('stockdata', 'posdata', 'home');
    m.remove(); stock(); };
}
function adjust(p) {
  const m = modal(`<h3>تعديل كمية: ${esc(p.name)}</h3><div class="mut">المتاح الآن ${num(p.qty)}</div><form id="af"><label>الكمية (+ إضافة / − خصم)</label><input id="d" type="number" step="any" required><label>السبب</label><input id="r" placeholder="توريد، جرد، تالف..."><div style="height:12px"></div><button class="btn block">حفظ</button></form>`);
  m.querySelector('#af').onsubmit = async e => { e.preventDefault(); await rpc('adjust_stock', {p_id: p.id, p_delta: +$('#d').value, p_reason: $('#r').value}); bust('stockdata', 'posdata', 'home'); m.remove(); stock(); };
}

/* ---------- customers ---------- */
async function customers() {
  const load = () => Promise.all([q(sb.from('customers').select('*').order('name')), q(sb.from('profiles').select('id,name').eq('approved', true))]);
  const paint = ([cs, ps]) => {
    page(`<div class="row"><h2 class="sp">العملاء</h2><button class="btn" id="add">+ عميل</button></div><div class="card scroll"><table><tr><th>الكود</th><th>العميل</th><th>الشركة</th><th>الصناعة</th><th>الدفع</th><th>المسؤول</th><th>التليفون</th><th>المستحق</th><th></th></tr>${cs.map(c => `<tr><td dir="ltr" style="text-align:right"><span class="pill">${esc(c.code || '-')}</span></td><td><b>${esc(c.name)}</b><div class="mut">${esc(c.address || '')}</div></td><td>${esc(c.company || '-')}</td><td>${esc(c.industry || '-')}</td><td>${esc(c.payment || '-')}</td><td>${esc(c.rep || '-')}</td><td dir="ltr" style="text-align:right">${esc(c.phone || '')}</td><td>${c.balance > 0 ? `<span class="pill bad">${money(c.balance)}</span>` : '<span class="pill ok">0</span>'}</td><td>${isMgr() ? `<button class="btn ghost sm" data-ed="${c.id}">تعديل</button> ` : ''}${isMgr() && c.balance > 0 ? `<button class="btn ghost sm" data-pay="${c.id}">تحصيل</button>` : ''}</td></tr>`).join('')}</table></div>`);
    const fields = c => `<label>الاسم</label><input id="c1" required value="${esc(c?.name || '')}"><label>اسم الشركة</label><input id="c4" value="${esc(c?.company || '')}"><label>نوع الصناعة</label><input id="c5" value="${esc(c?.industry || '')}" placeholder="مقاولات، أغذية، مواد بناء..."><label>الدفع</label><input id="c6" list="pays" value="${esc(c?.payment || '')}" placeholder="كاش، آجل، تحويل..."><datalist id="pays"><option value="كاش"></option><option value="آجل"></option><option value="آجل 30 يوم"></option><option value="تحويل بنكي"></option><option value="إنستاباي"></option></datalist><label>الموظف المسؤول</label><input id="c7" list="reps" value="${esc(c?.rep || '')}"><datalist id="reps">${ps.map(p => `<option value="${esc(p.name)}"></option>`).join('')}</datalist><label>التليفون</label><input id="c2" inputmode="tel" value="${esc(c?.phone || '')}"><label>العنوان</label><input id="c3" value="${esc(c?.address || '')}">${c ? '' : '<div class="mut">كود العميل بيتسجل تلقائيًا</div>'}<div style="height:12px"></div><button class="btn block">حفظ</button>`;
    const vals = () => ({name: $('#c1').value, company: $('#c4').value, industry: $('#c5').value, payment: $('#c6').value, rep: $('#c7').value, phone: $('#c2').value, address: $('#c3').value});
    $('#add').onclick = () => { const m = modal(`<h3>عميل جديد</h3><form id="cf">${fields()}</form>`);
      m.querySelector('#cf').onsubmit = async e => { e.preventDefault(); await q(sb.from('customers').insert(vals())); bust('customers', 'home', 'posdata'); m.remove(); customers(); }; };
    document.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => { const c = cs.find(x => x.id == b.dataset.ed);
      const m = modal(`<h3>تعديل ${esc(c.name)} <span class="mut" dir="ltr">${esc(c.code || '')}</span></h3><form id="cf">${fields(c)}</form>`);
      m.querySelector('#cf').onsubmit = async e => { e.preventDefault(); await q(sb.from('customers').update(vals()).eq('id', c.id)); bust('customers', 'home', 'posdata'); m.remove(); customers(); }; });
    document.querySelectorAll('[data-pay]').forEach(b => b.onclick = () => { const c = cs.find(x => x.id == b.dataset.pay);
      const m = modal(`<h3>تحصيل من ${esc(c.name)}</h3><div class="mut">المستحق ${money(c.balance)}</div><form id="pf2"><label>المبلغ</label><input id="am" type="number" step="any" required max="${c.balance}"><div style="height:12px"></div><button class="btn block">تأكيد</button></form>`);
      m.querySelector('#pf2').onsubmit = async e => { e.preventDefault(); await rpc('pay_customer', {p_id: c.id, p_amount: +$('#am').value}); bust('customers', 'home', 'posdata'); m.remove(); customers(); }; });
  };
  const c = peek('customers');
  if (c) { paint(c); load().then(v => { keep('customers', v); if (S.route === 'customers') paint(v); }).catch(() => {}); return; }
  page(WAIT);
  const v = await load(); keep('customers', v); if (S.route === 'customers') paint(v);
}

/* ---------- invoices ---------- */
async function invoices() {
  const load = () => q(sb.from('invoices').select('*, customers(name), profiles(name)').order('id', {ascending: false}).limit(200));
  const paint = rows => {
    page(`<h2>الفواتير</h2><div class="card scroll"><table><tr><th>#</th><th>التاريخ</th><th>العميل</th><th>البائع</th><th>الإجمالي</th><th></th></tr>${rows.map(r => `<tr><td>${r.id}</td><td>${dt(r.created_at)}</td><td>${esc(r.customers?.name || 'نقدي')}</td><td>${esc(r.profiles?.name || '')}</td><td><b>${money(r.total)}</b>${r.total > r.paid ? ` <span class="pill bad">متبقي ${money(r.total - r.paid)}</span>` : ''}</td><td><button class="btn ghost sm" data-v="${r.id}">عرض</button></td></tr>`).join('') || '<tr><td class="mut">لا فواتير</td></tr>'}</table></div>`);
    document.querySelectorAll('[data-v]').forEach(b => b.onclick = () => showInvoice(+b.dataset.v));
  };
  const c = peek('invoices');
  if (c) { paint(c); load().then(v => { keep('invoices', v); if (S.route === 'invoices') paint(v); }).catch(() => {}); return; }
  page(WAIT);
  const v = await load(); keep('invoices', v); if (S.route === 'invoices') paint(v);
}

/* ---------- attendance ---------- */
async function attendance() {
  const today = new Date().toLocaleDateString('en-CA', {timeZone: 'Africa/Cairo'});
  const month = today.slice(0, 7);
  const load = () => q(sb.from('attendance').select('*, profiles(name)').gte('day', month + '-01').order('day', {ascending: false}).order('t_in', {ascending: false}));
  const paint = rows => {
    const mine = rows.find(r => r.user_id === S.user.id && r.day === today);
    const per = {}; rows.forEach(r => { const n = r.profiles?.name || '?'; per[n] = per[n] || {d: 0, h: 0, late: 0}; per[n].d++; if (r.late) per[n].late++; if (r.t_out) per[n].h += (new Date(r.t_out) - new Date(r.t_in)) / 36e5; });
    page(`<h2>الحضور والانصراف</h2><div class="card" style="text-align:center;padding:30px"><div class="mut" style="margin-bottom:18px">${new Date().toLocaleDateString('ar-EG-u-nu-latn', {weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Cairo'})}</div>
    ${!mine ? '<button class="pulsebtn" id="ci">تسجيل<br>حضور</button>' : !mine.t_out ? `<button class="pulsebtn out" id="co">تسجيل<br>انصراف</button><div style="margin-top:18px" class="mut">حضرت ${tm(mine.t_in)}${mine.late ? ' • متأخر' : ''}</div>` : `<div class="big">انتهى يومك ✔</div><div class="mut">${tm(mine.t_in)} → ${tm(mine.t_out)}</div>`}
    <div class="mut" style="margin-top:14px;font-size:12px">يُسجَّل موقعك وقت الحضور إن سمحت به</div></div>
    ${isMgr() ? `<div class="card scroll"><h3>ملخص الشهر</h3><table><tr><th>الموظف</th><th>أيام الحضور</th><th>ساعات العمل</th><th>مرات التأخير</th></tr>${Object.entries(per).map(([n, v]) => `<tr><td>${esc(n)}</td><td>${v.d}</td><td>${v.h.toFixed(1)}</td><td>${v.late ? `<span class="pill warn">${v.late}</span>` : 0}</td></tr>`).join('')}</table></div>` : ''}
    <div class="card scroll"><h3>السجل</h3><table><tr><th>اليوم</th>${isMgr() ? '<th>الموظف</th>' : ''}<th>حضور</th><th>انصراف</th><th>الموقع</th></tr>${rows.map(r => `<tr><td>${r.day}</td>${isMgr() ? `<td>${esc(r.profiles?.name || '')}</td>` : ''}<td>${tm(r.t_in)} ${r.late ? '<span class="pill warn">متأخر</span>' : ''}</td><td>${tm(r.t_out)}</td><td>${r.lat ? `<a target="_blank" href="https://maps.google.com/?q=${r.lat},${r.lon}">خريطة</a>` : '-'}</td></tr>`).join('')}</table></div>`);
    const ci = $('#ci'), co = $('#co');
    if (ci) ci.onclick = async () => { ci.disabled = true;
      const pos = await new Promise(res => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => res(p.coords), () => res(null), {timeout: 6000}) : res(null));
      await rpc('check_in', {p_lat: pos?.latitude ?? null, p_lon: pos?.longitude ?? null}); bust('attendance', 'home'); toast('تم تسجيل الحضور'); attendance(); };
    if (co) co.onclick = async () => { await rpc('check_out'); bust('attendance', 'home'); toast('تم تسجيل الانصراف'); attendance(); };
  };
  const c = peek('attendance');
  if (c) { paint(c); load().then(v => { keep('attendance', v); if (S.route === 'attendance') paint(v); }).catch(() => {}); return; }
  page(WAIT);
  const v = await load(); keep('attendance', v); if (S.route === 'attendance') paint(v);
}

/* ---------- team ---------- */
async function team() {
  if (!isAdm()) return home();
  const [ps, co] = await Promise.all([q(sb.from('profiles').select('*').order('created_at')), q(sb.from('settings').select('*'))]);
  const get = k => co.find(x => x.key === k)?.value || '';
  page(`<div class="row"><h2 class="sp">الفريق</h2><button class="btn" id="add">+ موظف</button></div>
  <div class="card scroll"><table><tr><th>الاسم</th><th>المستخدم</th><th>الصلاحية</th><th>الحالة</th></tr>${ps.map(p => `<tr><td><b>${esc(p.name)}</b></td><td dir="ltr" style="text-align:right">${esc(p.username)}</td><td><select data-r="${p.id}" ${p.id === S.user.id ? 'disabled' : ''}>${Object.entries(ROLE).map(([k, v]) => `<option value="${k}" ${p.role === k ? 'selected' : ''}>${v}</option>`).join('')}</select></td><td>${!p.approved ? `<button class="btn sm" data-ap="${p.id}">تفعيل</button>` : p.id === S.user.id ? '<span class="pill ok">أنت</span>' : `<button class="btn ghost sm" data-ac="${p.id}">${p.active ? 'إيقاف' : 'تشغيل'}</button>`}</td></tr>`).join('')}</table></div>
  <div class="card"><h3>إعدادات الشركة</h3><div class="row"><div class="sp"><label>اسم الشركة (يظهر في الفاتورة)</label><input id="s1" value="${esc(get('company'))}"></div><div class="sp"><label>بداية الدوام</label><input id="s2" type="time" value="${esc(get('work_start'))}"></div></div><div style="height:10px"></div><button class="btn" id="sv">حفظ</button><div class="mut" style="font-size:12px;margin-top:6px">التأخير يُحتسب بعد 15 دقيقة من بداية الدوام</div></div>`);
  document.querySelectorAll('[data-r]').forEach(s => s.onchange = async () => { await q(sb.from('profiles').update({role: s.value}).eq('id', s.dataset.r)); toast('تم'); });
  document.querySelectorAll('[data-ap]').forEach(b => b.onclick = async () => { await q(sb.from('profiles').update({approved: true}).eq('id', b.dataset.ap)); team(); });
  document.querySelectorAll('[data-ac]').forEach(b => b.onclick = async () => { const p = ps.find(x => x.id === b.dataset.ac); await q(sb.from('profiles').update({active: !p.active}).eq('id', p.id)); team(); });
  $('#sv').onclick = async () => { await q(sb.from('settings').update({value: $('#s1').value}).eq('key', 'company')); await q(sb.from('settings').update({value: $('#s2').value}).eq('key', 'work_start')); toast('تم الحفظ'); };
  $('#add').onclick = () => { const m = modal(`<h3>موظف جديد</h3><form id="ef"><label>الاسم</label><input id="e1" required><label>اسم المستخدم (إنجليزي)</label><input id="e2" dir="ltr" required pattern="[A-Za-z0-9._-]+" autocapitalize="none"><label>كلمة السر (6 أحرف على الأقل)</label><input id="e3" dir="ltr" minlength="6" required><label>الصلاحية</label><select id="e4"><option value="employee">موظف</option><option value="manager">مشرف</option></select><div style="height:12px"></div><button class="btn block">إنشاء</button></form>`);
    m.querySelector('#ef').onsubmit = async e => { e.preventDefault();
      const tmp = supabase.createClient(CONFIG.url, CONFIG.key, {auth: {persistSession: false, autoRefreshToken: false, storageKey: 'tmp'}});
      const r = await tmp.auth.signUp({email: EMAIL($('#e2').value), password: $('#e3').value, options: {data: {name: $('#e1').value}}});
      if (r.error) return toast(r.error.message);
      await q(sb.from('profiles').update({approved: true, role: $('#e4').value}).eq('id', r.data.user.id));
      m.remove(); toast('تم إنشاء الموظف'); team(); }; };
}

if (localStorage.theme) document.documentElement.dataset.theme = localStorage.theme;
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js');
sb.auth.onAuthStateChange(() => {});
boot();
