/* Fox Motor Spares — offline quotations, invoices, job sheets and receipts.
   Plain JavaScript, no server. Data is kept in IndexedDB on the device (see db.js). */
'use strict';

const APP_VERSION = '2.0.0';

/* ---------------- helpers ---------------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
const num = v => { const n = parseFloat(String(v ?? '').replace(/,/g, '')); return isFinite(n) ? n : 0; };
const fmtN = n => (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtQ = n => { n = Number(n) || 0; return Number.isInteger(n) ? String(n) : n.toLocaleString('en-US', { maximumFractionDigits: 3 }); };
const sym = cur => CURRENCIES[cur] || cur || '';
const money = (n, cur) => `${sym(cur)} ${fmtN(n)}`;
const todayISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const addDays = (iso, days) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + Number(days || 0)); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtDate = iso => { if (!iso) return '—'; const [y, m, d] = iso.slice(0, 10).split('-'); return `${+d} ${MONTHS[+m - 1]} ${y}`; };
const logoSrc = () => (S.settings && S.settings.logoDataUrl) || 'images/logo.png';

const TYPES = {
  quotation: { label: 'Quotation', plural: 'Quotations', prefix: 'prefixQuotation', icon: 'Q' },
  invoice: { label: 'Invoice', plural: 'Invoices', prefix: 'prefixInvoice', icon: 'I' },
  jobsheet: { label: 'Job Sheet', short: 'Job Sheet', plural: 'Job Sheets', prefix: 'prefixJobsheet', icon: 'J' },
  receipt: { label: 'Receipt', plural: 'Receipts', prefix: 'prefixReceipt', icon: 'R' }
};
const typeShort = t => TYPES[t].short || TYPES[t].label;

const STATUSES = {
  quotation: ['draft', 'sent', 'accepted', 'declined', 'converted'],
  invoice: ['draft', 'sent', 'cancelled'],
  jobsheet: ['draft', 'final'],
  receipt: ['issued']
};
const STATUS_LABEL = { draft: 'Draft', sent: 'Sent', accepted: 'Accepted', declined: 'Declined', converted: 'Converted to invoice',
  expired: 'Expired', paid: 'Paid', partial: 'Part paid', overdue: 'Overdue', cancelled: 'Cancelled', final: 'Final', issued: 'Issued' };
const STATUS_CLASS = { draft: 'grey', sent: 'blue', accepted: 'green', declined: 'red', converted: 'green', expired: 'amber',
  paid: 'green', partial: 'amber', overdue: 'red', cancelled: 'red', final: 'green', issued: 'green' };
const PAY_METHODS = ['Cash', 'Bank transfer', 'EcoCash', 'InnBucks', 'OneMoney', 'Swipe / card', 'Cheque', 'Other'];

/* ---------------- state ---------------- */
const S = { settings: {}, clients: [], docs: [], rates: [] };

async function loadAll() {
  const [clients, docs, rates, settingsRows] = await Promise.all(['clients', 'docs', 'rates', 'settings'].map(s => DB.all(s)));
  S.clients = clients; S.docs = docs; S.rates = rates;
  const row = settingsRows.find(r => r.key === 'app');
  S.settings = Object.assign({}, DEFAULT_SETTINGS, row ? row.value : {});
  if (!row) await DB.put('settings', { key: 'app', value: S.settings });
  if (!rates.length && !(row && row.value.ratesSeeded)) await seedRates();
  applyBrandLogo();
}

function applyBrandLogo() {
  const mark = $('.topmark'); if (mark) mark.src = logoSrc();
}

async function seedRates() {
  S.rates = DEFAULT_RATES.map(([category, description, unit, rate], i) => ({ id: uid(), category, description, unit, rate, sort: i }));
  await DB.putMany('rates', S.rates);
  S.settings.ratesSeeded = true;
  await DB.put('settings', { key: 'app', value: S.settings });
}

async function saveSettings(changed = true) {
  if (changed) S.settings.lastChangeAt = new Date().toISOString();
  await DB.put('settings', { key: 'app', value: S.settings });
}
async function touch() { S.settings.lastChangeAt = new Date().toISOString(); await DB.put('settings', { key: 'app', value: S.settings }); }

async function saveDoc(doc) {
  doc.updatedAt = new Date().toISOString();
  await DB.put('docs', doc);
  const i = S.docs.findIndex(d => d.id === doc.id);
  if (i >= 0) S.docs[i] = doc; else S.docs.push(doc);
  await touch();
  return doc;
}
async function deleteDoc(id) { await DB.del('docs', id); S.docs = S.docs.filter(d => d.id !== id); await touch(); }
async function saveClient(c) {
  c.updatedAt = new Date().toISOString();
  await DB.put('clients', c);
  const i = S.clients.findIndex(x => x.id === c.id);
  if (i >= 0) S.clients[i] = c; else S.clients.push(c);
  await touch();
  return c;
}
async function saveRate(r) {
  await DB.put('rates', r);
  const i = S.rates.findIndex(x => x.id === r.id);
  if (i >= 0) S.rates[i] = r; else S.rates.push(r);
  await touch();
}

/* ---------------- document maths ---------------- */
function calc(doc) {
  if (doc.type === 'receipt') return { subtotal: r2(doc.amount), discount: 0, vat: 0, total: r2(doc.amount) };
  const subtotal = r2((doc.items || []).filter(i => i.kind !== 'section').reduce((s, i) => s + r2(num(i.qty) * num(i.rate)), 0));
  let discount = 0;
  if (doc.discountType === 'percent') discount = r2(subtotal * num(doc.discountValue) / 100);
  else if (doc.discountType === 'amount') discount = r2(num(doc.discountValue));
  const net = r2(subtotal - discount);
  const vat = doc.vatOn ? r2(net * num(doc.vatRate) / 100) : 0;
  return { subtotal, discount, net, vat, total: r2(net + vat) };
}
const receiptsFor = inv => S.docs.filter(d => d.type === 'receipt' && d.invoiceId === inv.id);
const paidFor = inv => r2(receiptsFor(inv).reduce((s, r) => s + num(r.amount), 0));

function displayStatus(doc) {
  if (doc.type === 'invoice') {
    if (doc.status === 'cancelled') return 'cancelled';
    const total = calc(doc).total, paid = paidFor(doc);
    if (paid > 0 && paid >= total - 0.005) return 'paid';
    if (doc.status !== 'draft' && doc.dueDate && doc.dueDate < todayISO()) return 'overdue';
    if (paid > 0) return 'partial';
    return doc.status;
  }
  if (doc.type === 'quotation' && ['draft', 'sent'].includes(doc.status) && doc.dueDate && doc.dueDate < todayISO()) return 'expired';
  return doc.status;
}
const pill = st => `<span class="pill ${STATUS_CLASS[st] || 'grey'}">${esc(STATUS_LABEL[st] || st)}</span>`;

function nextNumber(type, dateISO) {
  const year = Number((dateISO || todayISO()).slice(0, 4));
  const seq = S.docs.filter(d => d.type === type && d.year === year).reduce((m, d) => Math.max(m, d.seq || 0), 0) + 1;
  const prefix = S.settings[TYPES[type].prefix] || type.toUpperCase();
  return { year, seq, number: `${prefix}-${year}-${String(seq).padStart(4, '0')}` };
}

function newDoc(type) {
  const s = S.settings, issue = todayISO();
  return {
    id: uid(), type, number: '', seq: 0, year: 0, isNew: true,
    clientId: null, client: { name: '', contact: '', phone: '', email: '', address: '' },
    project: '', issueDate: issue,
    dueDate: type === 'quotation' ? addDays(issue, s.quoteValidDays) : type === 'invoice' ? addDays(issue, s.invoiceDueDays) : '',
    status: 'draft', currency: s.currency || 'USD',
    items: [], discountType: 'none', discountValue: 0,
    vatOn: !!s.vatEnabled, vatRate: s.vatRate,
    notes: '', terms: type === 'quotation' ? s.termsQuotation : type === 'invoice' ? s.termsInvoice : type === 'jobsheet' ? s.termsJobsheet : '',
    sourceId: null, sourceNumber: '', createdAt: new Date().toISOString()
  };
}

/* ---------------- UI primitives ---------------- */
function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
}

function modal(html, { wide = false } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
  document.body.appendChild(wrap);
  document.body.classList.add('noscroll');
  const close = () => { wrap.remove(); if (!$('.modal-wrap')) document.body.classList.remove('noscroll'); };
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
  return { el: $('.modal', wrap), close };
}

function closeAllModals() {
  $$('.modal-wrap').forEach(m => m.parentNode.removeChild(m));
  document.body.classList.remove('noscroll');
}

function confirmBox(message, { ok = 'Yes', danger = false } = {}) {
  return new Promise(resolve => {
    const m = modal(`<div class="mbody"><p class="confirm-msg">${esc(message)}</p></div>
      <div class="mfoot"><button class="btn ghost" data-close>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" id="cOk">${esc(ok)}</button></div>`);
    $('#cOk', m.el).onclick = () => { m.close(); resolve(true); };
    m.el.parentElement.addEventListener('click', e => { if (e.target.closest('[data-close]') || e.target === m.el.parentElement) resolve(false); });
  });
}

function setTop(title, back) {
  $('#topTitle').textContent = title;
  const b = $('#backBtn');
  if (back) { b.hidden = false; b.onclick = () => (back === true ? history.back() : (location.hash = back)); }
  else b.hidden = true;
  document.title = title + ' · Fox Motor Spares';
}
function setNav(key) { $$('.bnav a').forEach(a => a.classList.toggle('on', a.dataset.nav === key)); }

/* ---------------- router ---------------- */
const view = () => $('#view');
async function route() {
  const hash = location.hash.replace(/^#\/?/, '');
  const [pathPart, query] = hash.split('?');
  const parts = pathPart.split('/').filter(Boolean);
  const q = new URLSearchParams(query || '');
  window.scrollTo(0, 0);
  closeAllModals();
  try {
    switch (parts[0] || '') {
      case '': return renderHome();
      case 'list': return renderList(parts[1]);
      case 'doc': return renderDocView(parts[1]);
      case 'new': return renderEditor(null, parts[1], q);
      case 'edit': return renderEditor(parts[1]);
      case 'clients': return renderClients();
      case 'client': return renderClientEdit(parts[1]);
      case 'rates': return renderRates();
      case 'reports': return renderReports(q);
      case 'settings': return renderSettings();
      case 'backup': return renderBackup();
      case 'more': return renderMore();
      default: location.hash = '#/';
    }
  } catch (err) {
    console.error(err);
    view().innerHTML = `<div class="card"><h2>Something went wrong</h2><p class="muted">${esc(err.message)}</p><a class="btn" href="#/">Go home</a></div>`;
  }
}

/* ---------------- Home ---------------- */
function backupBanner() {
  const s = S.settings;
  const hasData = S.docs.length > 0;
  if (!hasData) return '';
  const last = s.lastBackupAt ? new Date(s.lastBackupAt) : null;
  const changedSince = !last || (s.lastChangeAt && new Date(s.lastChangeAt) > last);
  const days = last ? Math.floor((Date.now() - last) / 86400000) : null;
  if (!changedSince) return '';
  if (last && days < 3) return '';
  return `<a class="banner warn" href="#/backup"><b>Back up your work.</b> ${last ? `Last backup was ${days} day${days === 1 ? '' : 's'} ago.` : 'You have not made a backup yet.'} Everything is stored only on this phone. Tap to save a backup file.</a>`;
}

function renderHome() {
  setTop('Fox Motor Spares'); setNav('home');
  const cur = S.settings.currency || 'USD';
  const ym = todayISO().slice(0, 7);
  const inMonth = d => d.issueDate && d.issueDate.slice(0, 7) === ym && d.currency === cur;
  const quoted = S.docs.filter(d => d.type === 'quotation' && inMonth(d)).reduce((s, d) => s + calc(d).total, 0);
  const invoiced = S.docs.filter(d => d.type === 'invoice' && d.status !== 'cancelled' && inMonth(d)).reduce((s, d) => s + calc(d).total, 0);
  const received = S.docs.filter(d => d.type === 'receipt' && inMonth(d)).reduce((s, d) => s + num(d.amount), 0);
  const openInv = S.docs.filter(d => d.type === 'invoice' && d.currency === cur && !['draft', 'cancelled', 'paid'].includes(displayStatus(d)));
  const outstanding = openInv.reduce((s, d) => s + calc(d).total - paidFor(d), 0);
  const overdue = S.docs.filter(d => d.type === 'invoice' && displayStatus(d) === 'overdue');
  const recent = S.docs.filter(d => d.type !== 'receipt').sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')).slice(0, 6);

  view().innerHTML = `
    ${backupBanner()}
    <div class="hero">
      <img src="${esc(logoSrc())}" alt="Fox Motor Spares">
    </div>
    <div class="quick">
      <a class="qbtn" href="#/new/quotation"><span class="qi">+</span><span>New<br><b>Quotation</b></span></a>
      <a class="qbtn" href="#/new/invoice"><span class="qi">+</span><span>New<br><b>Invoice</b></span></a>
      <a class="qbtn" href="#/new/jobsheet"><span class="qi">+</span><span>New<br><b>Job Sheet</b></span></a>
    </div>
    <h3 class="sec-h">This month <span class="muted">(${esc(cur)})</span></h3>
    <div class="stats">
      <div class="stat"><span>Quoted</span><b>${money(quoted, cur)}</b></div>
      <div class="stat"><span>Invoiced</span><b>${money(invoiced, cur)}</b></div>
      <div class="stat"><span>Received</span><b>${money(received, cur)}</b></div>
      <div class="stat hi"><span>Owed to you</span><b>${money(outstanding, cur)}</b></div>
    </div>
    ${overdue.length ? `<h3 class="sec-h red">Overdue invoices</h3><div class="list">${overdue.map(docRow).join('')}</div>` : ''}
    <h3 class="sec-h">Recent work</h3>
    ${recent.length ? `<div class="list">${recent.map(docRow).join('')}</div>` :
      `<div class="empty"><p><b>Welcome!</b> Start by creating your first quotation.</p><p class="muted">Tip: use <b>From price list</b> inside a document to add parts and labour quickly from your own prices.</p></div>`}
  `;
}

function docRow(d) {
  const st = displayStatus(d);
  const total = calc(d).total;
  let extra = '';
  if (d.type === 'invoice' && ['partial', 'overdue'].includes(st)) extra = `<div class="sub">Balance ${money(total - paidFor(d), d.currency)}</div>`;
  if (d.type === 'receipt') extra = `<div class="sub">For ${esc(d.invoiceNumber || '')} · ${esc(d.method || '')}</div>`;
  return `<a class="row" href="#/doc/${d.id}">
    <div class="ic t-${d.type}">${TYPES[d.type].icon}</div>
    <div class="mid"><div class="t1">${esc(d.client?.name || 'No client')}</div>
      <div class="sub">${esc(d.number || 'Unsaved')}${d.project ? ' · ' + esc(d.project) : ''}</div>${extra}</div>
    <div class="end"><div class="amt">${money(total, d.currency)}</div>${pill(st)}<div class="sub">${fmtDate(d.issueDate)}</div></div>
  </a>`;
}

/* ---------------- Lists ---------------- */
function renderList(type) {
  if (!TYPES[type]) { location.hash = '#/'; return; }
  setTop(TYPES[type].plural, type === 'receipt' ? '#/more' : null); setNav(type === 'receipt' ? 'more' : type);
  const filters = type === 'invoice' ? ['all', 'draft', 'sent', 'overdue', 'partial', 'paid', 'cancelled']
    : type === 'quotation' ? ['all', 'draft', 'sent', 'accepted', 'expired', 'converted', 'declined']
    : type === 'jobsheet' ? ['all', 'draft', 'final'] : ['all'];
  const state = { f: 'all', q: '' };
  view().innerHTML = `
    <div class="toolbar">
      <input type="search" id="lq" placeholder="Search client, number or vehicle/job ref">
    </div>
    ${filters.length > 1 ? `<div class="chips">${filters.map(f => `<button class="chip ${f === 'all' ? 'on' : ''}" data-f="${f}">${f === 'all' ? 'All' : esc(STATUS_LABEL[f])}</button>`).join('')}</div>` : ''}
    <div class="list" id="lst"></div>
    ${type !== 'receipt' ? `<a class="fab" href="#/new/${type}">+ New ${esc(typeShort(type))}</a>` : ''}`;
  const draw = () => {
    const ql = state.q.toLowerCase();
    const list = S.docs.filter(d => d.type === type)
      .filter(d => state.f === 'all' || displayStatus(d) === state.f)
      .filter(d => !ql || [d.number, d.client?.name, d.project, d.invoiceNumber].join(' ').toLowerCase().includes(ql))
      .sort((a, b) => (b.issueDate || '').localeCompare(a.issueDate || '') || (b.seq || 0) - (a.seq || 0));
    $('#lst').innerHTML = list.length ? list.map(docRow).join('') :
      `<div class="empty"><p>No ${esc(TYPES[type].plural.toLowerCase())} ${state.f !== 'all' || state.q ? 'match' : 'yet'}.</p>${type === 'receipt' ? '<p class="muted">Receipts are made when you record a payment on an invoice.</p>' : ''}</div>`;
  };
  $('#lq').oninput = e => { state.q = e.target.value; draw(); };
  $$('.chip').forEach(c => c.onclick = () => { $$('.chip').forEach(x => x.classList.remove('on')); c.classList.add('on'); state.f = c.dataset.f; draw(); });
  draw();
}

/* ---------------- Document view ---------------- */
function previewHTML(d) {
  const s = S.settings, c = calc(d), cur = d.currency;
  const isR = d.type === 'receipt';
  const title = TYPES[d.type].label.toUpperCase();
  let rows = '';
  if (!isR) {
    let n = 0, secTotal = null, secName = '';
    const flush = () => { if (secTotal !== null && secName) rows += `<tr class="subt"><td colspan="5">Subtotal: ${esc(secName)}</td><td class="r">${fmtN(secTotal)}</td></tr>`; };
    (d.items || []).forEach(it => {
      if (it.kind === 'section') { flush(); secName = it.title; secTotal = 0; rows += `<tr class="sec"><td colspan="6">${esc(it.title)}</td></tr>`; return; }
      const amt = r2(num(it.qty) * num(it.rate)); if (secTotal !== null) secTotal = r2(secTotal + amt);
      rows += `<tr><td class="c">${++n}</td><td>${esc(it.desc)}</td><td class="r">${fmtQ(num(it.qty))}</td><td class="c">${esc(it.unit)}</td><td class="r">${fmtN(it.rate)}</td><td class="r b">${fmtN(amt)}</td></tr>`;
    });
    flush();
  }
  const paid = d.type === 'invoice' ? paidFor(d) : 0;
  const details = [];
  details.push(['Date', fmtDate(d.issueDate)]);
  if (d.type === 'quotation') details.push(['Valid until', fmtDate(d.dueDate)]);
  if (d.type === 'invoice') details.push(['Due date', fmtDate(d.dueDate)]);
  if (d.sourceNumber) details.push([d.type === 'receipt' ? 'Invoice' : 'Ref', d.sourceNumber]);
  if (isR) { details.push(['Paid by', d.method || '—']); if (d.reference) details.push(['Reference', d.reference]); }
  details.push(['Currency', cur]);
  return `<div class="paper">
    <div class="pbar"></div>
    <div class="phead">
      <div><img src="${esc(logoSrc())}" alt=""><div class="pco">${esc(s.address)}<br>${esc([s.phone1, s.phone2].filter(Boolean).join('  /  '))}${s.email ? '<br>' + esc(s.email) : ''}</div></div>
      <div class="ptitle"><div class="big">${title}</div><div class="no">${esc(d.number || 'Not saved yet')}</div></div>
    </div>
    <div class="prule"></div>
    <div class="pcards">
      <div class="pcard cl"><div class="lbl">${isR ? 'Received from' : d.type === 'jobsheet' ? 'Prepared for' : 'Bill to'}</div>
        <div class="cname">${esc(d.client?.name || '—')}</div>
        ${['contact', 'address', 'phone', 'email'].map(k => d.client?.[k] ? `<div>${esc(d.client[k])}</div>` : '').join('')}
        ${d.project ? `<div class="proj"><span>Vehicle / job ref</span><b>${esc(d.project)}</b></div>` : ''}
      </div>
      <div class="pcard"><div class="lbl">Details</div>${details.map(([k, v]) => `<div class="kv"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>
    </div>
    ${isR ? `<div class="rcpt"><span>Amount received</span><b>${money(d.amount, cur)}</b></div>` : `
    <div class="tw"><table class="pt"><thead><tr><th class="c">#</th><th>Description</th><th class="r">Qty</th><th class="c">Unit</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="6" class="c muted">No items</td></tr>'}</tbody></table></div>
    <div class="ptot">
      <div class="kv"><span>Subtotal</span><b>${money(c.subtotal, cur)}</b></div>
      ${c.discount ? `<div class="kv"><span>Discount${d.discountType === 'percent' ? ` (${fmtQ(num(d.discountValue))}%)` : ''}</span><b>− ${money(c.discount, cur)}</b></div>` : ''}
      ${d.vatOn ? `<div class="kv"><span>VAT (${fmtQ(num(d.vatRate))}%)</span><b>${money(c.vat, cur)}</b></div>` : ''}
      <div class="totbar"><span>TOTAL</span><span>${money(c.total, cur)}</span></div>
      ${d.type === 'invoice' && paid > 0 ? `<div class="kv"><span>Paid</span><b>${money(paid, cur)}</b></div><div class="kv due"><span>Balance due</span><b>${money(c.total - paid, cur)}</b></div>` : ''}
    </div>`}
    ${d.notes ? `<div class="pnotes"><div class="lbl">Notes</div><div class="pre">${esc(d.notes)}</div></div>` : ''}
    ${d.terms ? `<div class="pnotes"><div class="lbl">${d.type === 'jobsheet' ? 'Job notes' : 'Terms'}</div><div class="pre small">${esc(d.terms)}</div></div>` : ''}
    <div class="pbar bottom"></div>
  </div>`;
}

function renderDocView(id) {
  const d = S.docs.find(x => x.id === id);
  if (!d) { view().innerHTML = '<div class="empty">This document was not found.</div>'; return; }
  setTop(d.number || TYPES[d.type].label, true); setNav(d.type === 'receipt' ? 'more' : d.type);
  const st = displayStatus(d);
  const c = calc(d);
  const paid = d.type === 'invoice' ? paidFor(d) : 0;
  const source = d.sourceId ? S.docs.find(x => x.id === d.sourceId) : null;
  const children = S.docs.filter(x => x.sourceId === d.id || (x.type === 'receipt' && x.invoiceId === d.id));
  const statusOpts = STATUSES[d.type];

  view().innerHTML = `
    <div class="docbar">
      <div><div class="dtype">${esc(TYPES[d.type].label)}</div><div class="dnum">${esc(d.number)}</div><div class="muted">${esc(d.client?.name || '')}</div></div>
      <div class="dright"><div class="damt">${money(c.total, d.currency)}</div>${pill(st)}</div>
    </div>
    ${d.type === 'invoice' && paid > 0 && st !== 'paid' ? `<div class="banner info">Paid ${money(paid, d.currency)} · Balance ${money(c.total - paid, d.currency)}</div>` : ''}
    <div class="actions">
      <button class="btn primary big" id="aShare">Share PDF</button>
      <button class="btn big" id="aDown">Download PDF</button>
      ${d.type !== 'receipt' ? `<a class="btn" href="#/edit/${d.id}">Edit</a>` : ''}
      ${d.type === 'invoice' && !['paid', 'cancelled'].includes(st) ? `<button class="btn accent" id="aPay">Record payment</button>` : ''}
      ${d.type === 'quotation' && d.status !== 'converted' ? `<button class="btn accent" id="aConv">Convert to invoice</button>` : ''}
      ${d.type === 'jobsheet' ? `<a class="btn accent" href="#/new/quotation?from=${d.id}">Make quotation</a><a class="btn" href="#/new/invoice?from=${d.id}">Make invoice</a>` : ''}
      ${d.type !== 'receipt' ? `<a class="btn" href="#/new/${d.type}?copy=${d.id}">Duplicate</a>` : ''}
      <button class="btn ghost danger-t" id="aDel">Delete</button>
    </div>
    ${statusOpts.length > 1 ? `<div class="card slim"><label class="inline">Status
      <select id="aStatus">${statusOpts.map(s => `<option value="${s}" ${d.status === s ? 'selected' : ''}>${esc(STATUS_LABEL[s])}</option>`).join('')}</select></label>
      ${d.type === 'invoice' ? '<p class="muted small">Paid, part paid and overdue are worked out automatically from payments and the due date.</p>' : ''}</div>` : ''}
    ${source || children.length ? `<div class="card slim"><b>Linked documents</b><div class="list tight">${[source, ...children].filter(Boolean).map(docRow).join('')}</div></div>` : ''}
    ${previewHTML(d)}
  `;
  $('#aShare').onclick = () => exportPdf(d, 'share');
  $('#aDown').onclick = () => exportPdf(d, 'download');
  if ($('#aPay')) $('#aPay').onclick = () => paymentModal(d);
  if ($('#aConv')) $('#aConv').onclick = () => { location.hash = `#/new/invoice?from=${d.id}`; };
  if ($('#aStatus')) $('#aStatus').onchange = async e => { d.status = e.target.value; await saveDoc(d); toast('Status updated'); renderDocView(d.id); };
  $('#aDel').onclick = async () => {
    const rc = d.type === 'invoice' ? receiptsFor(d) : [];
    const ok = await confirmBox(`Delete ${d.number}?${rc.length ? ` Its ${rc.length} receipt(s) will be deleted too.` : ''} This cannot be undone.`, { ok: 'Delete', danger: true });
    if (!ok) return;
    for (const r of rc) await deleteDoc(r.id);
    await deleteDoc(d.id);
    toast('Deleted');
    location.hash = `#/list/${d.type}`;
  };
}

async function exportPdf(d, mode) {
  try {
    toast('Preparing PDF…', 1500);
    const ctx = { settings: S.settings, calc: calc(d), paid: d.type === 'invoice' ? paidFor(d) : 0,
      receipts: d.type === 'invoice' ? receiptsFor(d) : [] };
    const blob = await PDF.build(d, ctx);
    const name = `${d.client?.name || 'Walk-in Customer'} - ${d.number || 'document'}`.trim().replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ') + '.pdf';
    const file = new File([blob], name, { type: 'application/pdf' });
    if (mode === 'share' && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: name, text: `${TYPES[d.type].label} ${d.number} from ${S.settings.companyName}` });
        if (d.type !== 'receipt' && d.status === 'draft' && d.type !== 'jobsheet') { d.status = 'sent'; await saveDoc(d); renderDocView(d.id); }
        return;
      } catch (e) { if (e.name === 'AbortError') return; }
    }
    downloadBlob(blob, name);
    if (mode === 'share') toast('Sharing is not available here, so the PDF was downloaded instead.');
  } catch (err) { console.error(err); toast('Could not make the PDF: ' + err.message, 5000); }
}

function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 4000);
}

function paymentModal(inv) {
  const bal = r2(calc(inv).total - paidFor(inv));
  const m = modal(`<div class="mhead"><h3>Record payment</h3><button class="x" data-close>×</button></div>
    <div class="mbody">
      <p class="muted">${esc(inv.number)} · balance ${money(bal, inv.currency)}</p>
      <label>Amount received (${esc(inv.currency)})<input id="pAmt" type="number" inputmode="decimal" step="0.01" value="${bal}"></label>
      <label>Date<input id="pDate" type="date" value="${todayISO()}"></label>
      <label>Paid by<select id="pMeth">${PAY_METHODS.map(x => `<option>${esc(x)}</option>`).join('')}</select></label>
      <label>Reference (optional)<input id="pRef" placeholder="e.g. bank ref or EcoCash code"></label>
    </div>
    <div class="mfoot"><button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="pSave">Save &amp; make receipt</button></div>`);
  $('#pSave', m.el).onclick = async () => {
    const amount = r2(num($('#pAmt', m.el).value));
    if (amount <= 0) { toast('Enter the amount received'); return; }
    if (amount > bal + 0.005 && !(await confirmBox(`This is more than the balance of ${money(bal, inv.currency)}. Save anyway?`))) return;
    const date = $('#pDate', m.el).value || todayISO();
    const n = nextNumber('receipt', date);
    const r = { id: uid(), type: 'receipt', ...n, issueDate: date, status: 'issued', currency: inv.currency,
      clientId: inv.clientId, client: { ...inv.client }, project: inv.project,
      invoiceId: inv.id, invoiceNumber: inv.number, sourceId: inv.id, sourceNumber: inv.number,
      amount, method: $('#pMeth', m.el).value, reference: $('#pRef', m.el).value.trim(),
      notes: '', terms: '', items: [], createdAt: new Date().toISOString() };
    await saveDoc(r);
    if (inv.status === 'draft') { inv.status = 'sent'; await saveDoc(inv); }
    m.close();
    toast(`Receipt ${r.number} saved`);
    renderDocView(inv.id);
  };
}

/* ---------------- Editor ---------------- */
let draft = null;

function renderEditor(id, type, q = new URLSearchParams()) {
  if (id) {
    const d = S.docs.find(x => x.id === id);
    if (!d) { location.hash = '#/'; return; }
    draft = JSON.parse(JSON.stringify(d)); type = d.type;
  } else {
    if (!TYPES[type] || type === 'receipt') { location.hash = '#/'; return; }
    draft = newDoc(type);
    const from = q.get('from') && S.docs.find(x => x.id === q.get('from'));
    const copy = q.get('copy') && S.docs.find(x => x.id === q.get('copy'));
    const src = from || copy;
    if (src) {
      ['clientId', 'project', 'currency', 'discountType', 'discountValue', 'vatOn', 'vatRate', 'notes'].forEach(k => { draft[k] = src[k]; });
      draft.client = { ...src.client };
      draft.items = JSON.parse(JSON.stringify(src.items || []));
      if (copy) draft.terms = src.terms;
      if (from) { draft.sourceId = from.id; draft.sourceNumber = from.number; }
    }
    const pc = q.get('client') && S.clients.find(x => x.id === q.get('client'));
    if (pc) { draft.clientId = pc.id; draft.client = { name: pc.name, contact: pc.contact || '', phone: pc.phone || '', email: pc.email || '', address: pc.address || '' }; }
  }
  const T = TYPES[type];
  setTop((draft.isNew ? 'New ' : 'Edit ') + typeShort(type), true); setNav(type);
  const s = S.settings;
  view().innerHTML = `
    ${draft.sourceNumber && draft.isNew ? `<div class="banner info">Copied from ${esc(draft.sourceNumber)}. Check the items, then save.</div>` : ''}
    <div class="card">
      <h3 class="step"><span>1</span>Client &amp; vehicle</h3>
      <label>Client name
        <input id="cName" list="clientList" autocomplete="off" placeholder="Type a name or pick a saved client" value="${esc(draft.client.name)}">
        <datalist id="clientList">${S.clients.map(c => `<option value="${esc(c.name)}">`).join('')}</datalist>
      </label>
      <div class="grid2">
        <label>Phone<input id="cPhone" type="tel" value="${esc(draft.client.phone)}"></label>
        <label>Email<input id="cEmail" type="email" value="${esc(draft.client.email)}"></label>
      </div>
      <label>Address<input id="cAddr" value="${esc(draft.client.address)}"></label>
      <label>Contact person (optional)<input id="cContact" value="${esc(draft.client.contact)}"></label>
      <label>Vehicle / job reference<input id="dProject" placeholder="e.g. Toyota Hilux 2010, reg ABC 1234" value="${esc(draft.project)}"></label>
      <div class="grid2">
        <label>Date<input id="dIssue" type="date" value="${esc(draft.issueDate)}"></label>
        ${type === 'quotation' ? `<label>Valid until<input id="dDue" type="date" value="${esc(draft.dueDate)}"></label>` :
          type === 'invoice' ? `<label>Due date<input id="dDue" type="date" value="${esc(draft.dueDate)}"></label>` :
          `<label>Currency<select id="dCur2">${Object.keys(CURRENCIES).map(c => `<option ${draft.currency === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>`}
      </div>
      ${type !== 'jobsheet' ? `<label>Currency<select id="dCur">${Object.keys(CURRENCIES).map(c => `<option ${draft.currency === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>` : ''}
    </div>

    <div class="card">
      <h3 class="step"><span>2</span>Items</h3>
      <div class="itools">
        <button class="btn accent" id="iPick">From price list</button>
        <button class="btn" id="iAdd">+ Blank item</button>
        <button class="btn ghost" id="iSec">+ Section heading</button>
      </div>
      <div id="items"></div>
    </div>

    <div class="card">
      <h3 class="step"><span>3</span>Totals &amp; terms</h3>
      <div class="grid2">
        <label>Discount<select id="dDiscT">
          <option value="none" ${draft.discountType === 'none' ? 'selected' : ''}>No discount</option>
          <option value="percent" ${draft.discountType === 'percent' ? 'selected' : ''}>Percent %</option>
          <option value="amount" ${draft.discountType === 'amount' ? 'selected' : ''}>Fixed amount</option></select></label>
        <label>Discount value<input id="dDiscV" type="number" inputmode="decimal" step="0.01" value="${esc(draft.discountValue)}"></label>
      </div>
      <label class="check"><input type="checkbox" id="dVat" ${draft.vatOn ? 'checked' : ''}> Add VAT at <input id="dVatR" class="mini" type="number" step="0.01" value="${esc(draft.vatRate)}">%</label>
      <div id="totals" class="totals"></div>
      <label>Notes (optional, printed)<textarea id="dNotes" rows="2" placeholder="e.g. Price includes fitting at our workshop">${esc(draft.notes)}</textarea></label>
      <details><summary>Terms &amp; conditions</summary><textarea id="dTerms" rows="7">${esc(draft.terms)}</textarea></details>
    </div>
    <div class="savebar">
      <button class="btn ghost" id="eCancel">Cancel</button>
      <button class="btn primary big" id="eSave">Save ${esc(typeShort(type).toLowerCase())}</button>
    </div>`;

  const bind = (sel, fn) => { const el = $(sel); if (el) el.addEventListener('input', () => { fn(el); drawTotals(); }); };
  bind('#cName', el => {
    draft.client.name = el.value;
    const c = S.clients.find(x => x.name.toLowerCase() === el.value.trim().toLowerCase());
    if (c) {
      draft.clientId = c.id;
      draft.client = { name: c.name, contact: c.contact || '', phone: c.phone || '', email: c.email || '', address: c.address || '' };
      $('#cPhone').value = draft.client.phone; $('#cEmail').value = draft.client.email; $('#cAddr').value = draft.client.address; $('#cContact').value = draft.client.contact;
    } else draft.clientId = null;
  });
  bind('#cPhone', el => draft.client.phone = el.value);
  bind('#cEmail', el => draft.client.email = el.value);
  bind('#cAddr', el => draft.client.address = el.value);
  bind('#cContact', el => draft.client.contact = el.value);
  bind('#dProject', el => draft.project = el.value);
  bind('#dIssue', el => {
    const old = draft.issueDate; draft.issueDate = el.value;
    if (draft.isNew && $('#dDue') && el.value) {
      const days = type === 'quotation' ? s.quoteValidDays : s.invoiceDueDays;
      if (!draft.dueDate || draft.dueDate === addDays(old, days)) { draft.dueDate = addDays(el.value, days); $('#dDue').value = draft.dueDate; }
    }
  });
  bind('#dDue', el => draft.dueDate = el.value);
  ['#dCur', '#dCur2'].forEach(sel => { const el = $(sel); if (el) el.onchange = () => { draft.currency = el.value; drawItems(); drawTotals(); }; });
  $('#dDiscT').onchange = e => { draft.discountType = e.target.value; drawTotals(); };
  bind('#dDiscV', el => draft.discountValue = num(el.value));
  $('#dVat').onchange = e => { draft.vatOn = e.target.checked; drawTotals(); };
  bind('#dVatR', el => draft.vatRate = num(el.value));
  bind('#dNotes', el => draft.notes = el.value);
  bind('#dTerms', el => draft.terms = el.value);

  $('#iAdd').onclick = () => { draft.items.push({ kind: 'item', desc: '', qty: 1, unit: 'each', rate: 0 }); drawItems(true); };
  $('#iSec').onclick = () => { draft.items.push({ kind: 'section', title: '' }); drawItems(true); };
  $('#iPick').onclick = () => ratePicker(r => { draft.items.push({ kind: 'item', desc: r.description, qty: 1, unit: r.unit, rate: r.rate }); drawItems(); drawTotals(); toast('Added: ' + r.description); });
  $('#eCancel').onclick = () => history.back();
  $('#eSave').onclick = saveDraft;

  drawItems(); drawTotals();
}

function drawItems(focusLast = false) {
  const box = $('#items'); if (!box) return;
  const cur = sym(draft.currency);
  if (!draft.items.length) {
    box.innerHTML = `<div class="empty small">No items yet. Use <b>From price list</b> to add parts and labour from your own prices, or add items one by one.</div>`;
    return;
  }
  let n = 0;
  box.innerHTML = draft.items.map((it, i) => {
    const mv = `<div class="mv"><button data-up="${i}" title="Move up" ${i === 0 ? 'disabled' : ''}>↑</button><button data-dn="${i}" title="Move down" ${i === draft.items.length - 1 ? 'disabled' : ''}>↓</button><button data-rm="${i}" class="rm" title="Remove">✕</button></div>`;
    if (it.kind === 'section') return `<div class="irow sec">
      <input data-i="${i}" data-k="title" list="secList" placeholder="Section heading, e.g. Parts" value="${esc(it.title)}">${mv}</div>`;
    return `<div class="irow">
      <div class="inum">${++n}</div>
      <div class="ifields">
        <textarea data-i="${i}" data-k="desc" rows="1" placeholder="Description">${esc(it.desc)}</textarea>
        <div class="iline">
          <label>Qty<input data-i="${i}" data-k="qty" type="number" inputmode="decimal" step="any" value="${esc(it.qty)}"></label>
          <label>Unit<input data-i="${i}" data-k="unit" list="unitList" value="${esc(it.unit)}"></label>
          <label>Rate (${esc(cur)})<input data-i="${i}" data-k="rate" type="number" inputmode="decimal" step="0.01" value="${esc(it.rate)}"></label>
          <div class="iamt"><span>Amount</span><b data-amt="${i}">${fmtN(num(it.qty) * num(it.rate))}</b></div>
        </div>
      </div>${mv}</div>`;
  }).join('') + `<datalist id="unitList">${UNITS.map(u => `<option value="${esc(u)}">`).join('')}</datalist>
    <datalist id="secList">${SECTIONS.map(u => `<option value="${esc(u)}">`).join('')}</datalist>`;

  $$('[data-k]', box).forEach(el => el.addEventListener('input', () => {
    const it = draft.items[+el.dataset.i], k = el.dataset.k;
    it[k] = (k === 'qty' || k === 'rate') ? el.value : el.value;
    if (k === 'qty' || k === 'rate') { const a = $(`[data-amt="${el.dataset.i}"]`, box); if (a) a.textContent = fmtN(num(it.qty) * num(it.rate)); drawTotals(); }
    if (el.tagName === 'TEXTAREA') autoGrow(el);
  }));
  $$('textarea', box).forEach(autoGrow);
  $$('[data-up]', box).forEach(b => b.onclick = () => { const i = +b.dataset.up; [draft.items[i - 1], draft.items[i]] = [draft.items[i], draft.items[i - 1]]; drawItems(); });
  $$('[data-dn]', box).forEach(b => b.onclick = () => { const i = +b.dataset.dn; [draft.items[i + 1], draft.items[i]] = [draft.items[i], draft.items[i + 1]]; drawItems(); });
  $$('[data-rm]', box).forEach(b => b.onclick = () => { draft.items.splice(+b.dataset.rm, 1); drawItems(); drawTotals(); });
  if (focusLast) { const els = $$('.irow', box); const last = els[els.length - 1]; const f = last && $('textarea, input', last); if (f) { f.focus(); last.scrollIntoView({ block: 'center' }); } }
}
function autoGrow(el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }

function drawTotals() {
  const box = $('#totals'); if (!box) return;
  const c = calc(draft), cur = draft.currency;
  box.innerHTML = `<div class="kv"><span>Subtotal</span><b>${money(c.subtotal, cur)}</b></div>
    ${c.discount ? `<div class="kv"><span>Discount</span><b>− ${money(c.discount, cur)}</b></div>` : ''}
    ${draft.vatOn ? `<div class="kv"><span>VAT</span><b>${money(c.vat, cur)}</b></div>` : ''}
    <div class="totbar"><span>TOTAL</span><span>${money(c.total, cur)}</span></div>`;
}

async function saveDraft() {
  const d = draft;
  if (!d.client.name.trim()) { toast('Please enter the client name'); $('#cName').focus(); return; }
  d.items = d.items.filter(it => it.kind === 'section' ? (it.title || '').trim() : ((it.desc || '').trim() || num(it.rate)));
  if (!d.items.some(it => it.kind !== 'section')) { toast('Add at least one item'); drawItems(); return; }
  d.items.forEach(it => { if (it.kind !== 'section') { it.qty = num(it.qty); it.rate = r2(it.rate); it.kind = 'item'; } });
  // save / link client
  d.client.name = d.client.name.trim();
  let client = d.clientId && S.clients.find(c => c.id === d.clientId);
  if (!client) {
    client = { id: uid(), name: d.client.name, contact: d.client.contact, phone: d.client.phone, email: d.client.email, address: d.client.address, notes: '', createdAt: new Date().toISOString() };
    await saveClient(client);
    d.clientId = client.id;
  } else {
    // fill in blanks on the saved client, never overwrite
    let changed = false;
    ['contact', 'phone', 'email', 'address'].forEach(k => { if (!client[k] && d.client[k]) { client[k] = d.client[k]; changed = true; } });
    if (changed) await saveClient(client);
  }
  if (d.isNew) {
    Object.assign(d, nextNumber(d.type, d.issueDate));
    delete d.isNew;
    if (d.sourceId && d.type === 'invoice') {
      const src = S.docs.find(x => x.id === d.sourceId);
      if (src && src.type === 'quotation') { src.status = 'converted'; await saveDoc(src); }
    }
  }
  await saveDoc(d);
  toast(`${d.number} saved`);
  draft = null;
  location.replace(`#/doc/${d.id}`);
}

/* Price list picker */
function ratePicker(onPick) {
  const m = modal(`<div class="mhead"><h3>Price list</h3><button class="x" data-close>×</button></div>
    <div class="mbody"><input type="search" id="rpq" placeholder="Search items"><div id="rpl" class="plist"></div>
    <p class="muted small">Tap an item to add it. Edit prices under More → Price list.</p></div>`, { wide: true });
  const draw = () => {
    const q = $('#rpq', m.el).value.toLowerCase();
    const groups = {};
    S.rates.filter(r => !q || (r.description + ' ' + r.category).toLowerCase().includes(q))
      .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)).forEach(r => (groups[r.category] = groups[r.category] || []).push(r));
    $('#rpl', m.el).innerHTML = Object.entries(groups).map(([g, list]) => `<div class="pg">${esc(g)}</div>` +
      list.map(r => `<button class="pi" data-id="${r.id}"><span>${esc(r.description)}</span><b>${money(r.rate, 'USD')}/${esc(r.unit)}</b></button>`).join('')).join('') || '<p class="muted">Nothing found.</p>';
    $$('.pi', m.el).forEach(b => b.onclick = () => { onPick(S.rates.find(r => r.id === b.dataset.id)); b.classList.add('added'); });
  };
  $('#rpq', m.el).oninput = draw; draw();
}

/* ---------------- Clients ---------------- */
function renderClients() {
  setTop('Clients', '#/more'); setNav('more');
  view().innerHTML = `<div class="toolbar"><input type="search" id="cq" placeholder="Search clients"></div><div class="list" id="cl"></div>
    <a class="fab" href="#/client/new">+ New client</a>`;
  const draw = () => {
    const q = $('#cq').value.toLowerCase();
    const list = S.clients.filter(c => !q || [c.name, c.phone, c.email, c.address].join(' ').toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name));
    $('#cl').innerHTML = list.map(c => {
      const docs = S.docs.filter(d => d.clientId === c.id && d.type === 'invoice');
      const owed = docs.filter(d => !['draft', 'cancelled'].includes(d.status)).reduce((s, d) => s + Math.max(0, calc(d).total - paidFor(d)), 0);
      return `<a class="row" href="#/client/${c.id}"><div class="ic t-client">${esc((c.name[0] || '?').toUpperCase())}</div>
        <div class="mid"><div class="t1">${esc(c.name)}</div><div class="sub">${esc([c.phone, c.address].filter(Boolean).join(' · '))}</div></div>
        <div class="end">${owed > 0.005 ? `<div class="sub">Owes</div><div class="amt">${fmtN(owed)}</div>` : ''}</div></a>`;
    }).join('') || '<div class="empty">No clients yet. They are saved automatically when you make a document.</div>';
  };
  $('#cq').oninput = draw; draw();
}

function renderClientEdit(id) {
  const isNew = id === 'new';
  const c = isNew ? { id: uid(), name: '', contact: '', phone: '', email: '', address: '', notes: '', createdAt: new Date().toISOString() } : S.clients.find(x => x.id === id);
  if (!c) { location.hash = '#/clients'; return; }
  setTop(isNew ? 'New client' : c.name, '#/clients'); setNav('more');
  const docs = S.docs.filter(d => d.clientId === c.id).sort((a, b) => (b.issueDate || '').localeCompare(a.issueDate || ''));
  view().innerHTML = `<div class="card">
      <label>Name<input id="kName" value="${esc(c.name)}"></label>
      <div class="grid2"><label>Phone<input id="kPhone" type="tel" value="${esc(c.phone)}"></label><label>Email<input id="kEmail" type="email" value="${esc(c.email)}"></label></div>
      <label>Address<input id="kAddr" value="${esc(c.address)}"></label>
      <label>Contact person<input id="kContact" value="${esc(c.contact)}"></label>
      <label>Notes<textarea id="kNotes" rows="2">${esc(c.notes)}</textarea></label>
      <div class="row-btns"><button class="btn primary" id="kSave">Save client</button>
      ${!isNew ? `<a class="btn" href="#/new/quotation?client=${c.id}" id="kQuote">New quotation</a>${c.phone ? `<a class="btn" href="tel:${esc(c.phone.replace(/\s/g, ''))}">Call</a>` : ''}` : ''}
      ${!isNew && !docs.length ? '<button class="btn ghost danger-t" id="kDel">Delete</button>' : ''}</div>
      <p class="muted small">Changing a client here does not change documents already made.</p>
    </div>
    ${docs.length ? `<h3 class="sec-h">Documents</h3><div class="list">${docs.map(docRow).join('')}</div>` : ''}`;
  $('#kSave').onclick = async () => {
    const name = $('#kName').value.trim(); if (!name) { toast('Enter a name'); return; }
    Object.assign(c, { name, phone: $('#kPhone').value.trim(), email: $('#kEmail').value.trim(), address: $('#kAddr').value.trim(), contact: $('#kContact').value.trim(), notes: $('#kNotes').value });
    await saveClient(c); toast('Client saved'); location.replace('#/client/' + c.id);
  };
  if ($('#kDel')) $('#kDel').onclick = async () => {
    if (!(await confirmBox(`Delete ${c.name}?`, { ok: 'Delete', danger: true }))) return;
    await DB.del('clients', c.id); S.clients = S.clients.filter(x => x.id !== c.id); await touch(); location.hash = '#/clients';
  };
}

/* ---------------- Price list ---------------- */
function renderRates() {
  setTop('Price list', '#/more'); setNav('more');
  view().innerHTML = `<div class="banner info">These rates are used by the "From price list" button when building documents. The starting rates are <b>samples</b>: set your own prices.</div>
    <div class="toolbar"><input type="search" id="rq" placeholder="Search"></div><div id="rl"></div>
    <div class="row-btns"><button class="btn ghost" id="rReset">Reset to sample list</button></div>
    <button class="fab" id="rNew">+ New item</button>`;
  const draw = () => {
    const q = $('#rq').value.toLowerCase(); const groups = {};
    S.rates.filter(r => !q || (r.description + r.category).toLowerCase().includes(q)).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
      .forEach(r => (groups[r.category] = groups[r.category] || []).push(r));
    $('#rl').innerHTML = Object.entries(groups).map(([g, l]) => `<h3 class="sec-h">${esc(g)}</h3><div class="list">${l.map(r =>
      `<button class="row" data-id="${r.id}"><div class="mid"><div class="t1">${esc(r.description)}</div></div><div class="end"><div class="amt">${fmtN(r.rate)}</div><div class="sub">per ${esc(r.unit)}</div></div></button>`).join('')}</div>`).join('');
    $$('#rl .row').forEach(b => b.onclick = () => rateEdit(S.rates.find(r => r.id === b.dataset.id), draw));
  };
  $('#rq').oninput = draw; draw();
  $('#rNew').onclick = () => rateEdit(null, draw);
  $('#rReset').onclick = async () => {
    if (!(await confirmBox('Replace the whole price list with the sample list? Your own prices will be lost.', { ok: 'Reset', danger: true }))) return;
    await DB.clear('rates'); await seedRates(); draw(); toast('Price list reset');
  };
}
function rateEdit(r, after) {
  const isNew = !r; r = r || { id: uid(), category: 'Sundries', description: '', unit: 'each', rate: 0, sort: S.rates.length };
  const cats = [...new Set([...SECTIONS, ...S.rates.map(x => x.category)])];
  const m = modal(`<div class="mhead"><h3>${isNew ? 'New item' : 'Edit item'}</h3><button class="x" data-close>×</button></div>
    <div class="mbody"><label>Description<input id="reD" value="${esc(r.description)}"></label>
    <label>Group<input id="reC" list="catL" value="${esc(r.category)}"><datalist id="catL">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
    <div class="grid2"><label>Unit<input id="reU" list="unitL2" value="${esc(r.unit)}"><datalist id="unitL2">${UNITS.map(u => `<option value="${esc(u)}">`).join('')}</datalist></label>
    <label>Rate (USD)<input id="reR" type="number" inputmode="decimal" step="0.01" value="${esc(r.rate)}"></label></div></div>
    <div class="mfoot">${!isNew ? '<button class="btn ghost danger-t" id="reDel">Delete</button>' : ''}<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="reS">Save</button></div>`);
  $('#reS', m.el).onclick = async () => {
    const d = $('#reD', m.el).value.trim(); if (!d) { toast('Enter a description'); return; }
    Object.assign(r, { description: d, category: $('#reC', m.el).value.trim() || 'Sundries', unit: $('#reU', m.el).value.trim(), rate: r2($('#reR', m.el).value) });
    await saveRate(r); m.close(); after(); toast('Saved');
  };
  if ($('#reDel', m.el)) $('#reDel', m.el).onclick = async () => { await DB.del('rates', r.id); S.rates = S.rates.filter(x => x.id !== r.id); await touch(); m.close(); after(); };
}

/* ---------------- Reports ---------------- */
function renderReports(q) {
  setTop('Reports', '#/more'); setNav('more');
  const years = [...new Set(S.docs.map(d => Number((d.issueDate || '').slice(0, 4))).filter(Boolean)), new Date().getFullYear()].sort((a, b) => b - a);
  const year = Number(q.get('y')) || years[0];
  const cur = q.get('c') || S.settings.currency || 'USD';
  const inY = d => d.currency === cur && (d.issueDate || '').startsWith(String(year));
  const rows = MONTHS.map((m, i) => {
    const mm = `${year}-${String(i + 1).padStart(2, '0')}`;
    const f = t => S.docs.filter(d => d.type === t && d.currency === cur && (d.issueDate || '').startsWith(mm));
    return { m, quoted: f('quotation').reduce((s, d) => s + calc(d).total, 0),
      invoiced: f('invoice').filter(d => d.status !== 'cancelled').reduce((s, d) => s + calc(d).total, 0),
      received: f('receipt').reduce((s, d) => s + num(d.amount), 0) };
  });
  const T = k => rows.reduce((s, r) => s + r[k], 0);
  const open = S.docs.filter(d => d.type === 'invoice' && d.currency === cur && !['draft', 'cancelled', 'paid'].includes(displayStatus(d)));
  const byClient = {};
  S.docs.filter(d => d.type === 'invoice' && d.status !== 'cancelled' && inY(d)).forEach(d => { const k = d.client?.name || '—'; byClient[k] = (byClient[k] || 0) + calc(d).total; });
  const quotes = S.docs.filter(d => d.type === 'quotation' && inY(d));
  const won = quotes.filter(d => ['accepted', 'converted'].includes(d.status)).length;
  view().innerHTML = `
    <div class="card slim grid2">
      <label>Year<select id="ry">${years.map(y => `<option ${y === year ? 'selected' : ''}>${y}</option>`).join('')}</select></label>
      <label>Currency<select id="rc">${Object.keys(CURRENCIES).map(c => `<option ${c === cur ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
    </div>
    <div class="stats">
      <div class="stat"><span>Invoiced ${year}</span><b>${money(T('invoiced'), cur)}</b></div>
      <div class="stat"><span>Received ${year}</span><b>${money(T('received'), cur)}</b></div>
      <div class="stat hi"><span>Owed now</span><b>${money(open.reduce((s, d) => s + calc(d).total - paidFor(d), 0), cur)}</b></div>
      <div class="stat"><span>Quotes won</span><b>${won} of ${quotes.length}</b></div>
    </div>
    <div class="card"><h3>By month</h3><div class="tw"><table class="rt"><thead><tr><th>Month</th><th class="r">Quoted</th><th class="r">Invoiced</th><th class="r">Received</th></tr></thead>
      <tbody>${rows.map(r => `<tr><td>${r.m}</td><td class="r">${fmtN(r.quoted)}</td><td class="r">${fmtN(r.invoiced)}</td><td class="r">${fmtN(r.received)}</td></tr>`).join('')}
      <tr class="tot"><td>Total</td><td class="r">${fmtN(T('quoted'))}</td><td class="r">${fmtN(T('invoiced'))}</td><td class="r">${fmtN(T('received'))}</td></tr></tbody></table></div></div>
    ${Object.keys(byClient).length ? `<div class="card"><h3>Invoiced by client</h3>${Object.entries(byClient).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="kv"><span>${esc(k)}</span><b>${money(v, cur)}</b></div>`).join('')}</div>` : ''}
    ${open.length ? `<h3 class="sec-h">Unpaid invoices</h3><div class="list">${open.map(docRow).join('')}</div>` : ''}
    <div class="row-btns"><button class="btn" id="rCsv">Export all documents to Excel (CSV)</button></div>`;
  const go = () => { location.hash = `#/reports?y=${$('#ry').value}&c=${$('#rc').value}`; };
  $('#ry').onchange = go; $('#rc').onchange = go;
  $('#rCsv').onclick = exportCsv;
}

function exportCsv() {
  const cell = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = ['Type', 'Number', 'Date', 'Due / valid until', 'Client', 'Vehicle / job ref', 'Status', 'Currency', 'Subtotal', 'Discount', 'VAT', 'Total', 'Paid', 'Balance', 'Linked'];
  const lines = [head.join(',')];
  S.docs.slice().sort((a, b) => (a.issueDate || '').localeCompare(b.issueDate || '')).forEach(d => {
    const c = calc(d), paid = d.type === 'invoice' ? paidFor(d) : (d.type === 'receipt' ? num(d.amount) : 0);
    lines.push([TYPES[d.type].label, d.number, d.issueDate, d.dueDate || '', d.client?.name, d.project, STATUS_LABEL[displayStatus(d)],
      d.currency, c.subtotal, c.discount, c.vat, c.total, d.type === 'invoice' ? paid : '', d.type === 'invoice' ? r2(c.total - paid) : '', d.sourceNumber || ''].map(cell).join(','));
  });
  downloadBlob(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' }), `fox-motor-spares-documents-${todayISO()}.csv`);
}

/* ---------------- Settings ---------------- */
function renderSettings() {
  setTop('Settings', '#/more'); setNav('more');
  const s = S.settings;
  const f = (k, label, type = 'text', extra = '') => `<label>${label}<input data-s="${k}" type="${type}" value="${esc(s[k])}" ${extra}></label>`;
  const t = (k, label, rows = 4) => `<label>${label}<textarea data-s="${k}" rows="${rows}">${esc(s[k])}</textarea></label>`;
  view().innerHTML = `
    <div class="card"><h3>Logo</h3>
      <div style="display:flex;align-items:center;gap:14px;margin-bottom:10px;">
        <img src="${esc(logoSrc())}" alt="" style="height:48px;max-width:160px;object-fit:contain;background:#fff;border:1px solid var(--line);border-radius:8px;padding:4px;">
        <div class="row-btns" style="margin:0;">
          <button class="btn btn-small" id="sLogoPick">Upload logo</button>
          ${s.logoDataUrl ? '<button class="btn ghost btn-small" id="sLogoClear">Use default logo</button>' : ''}
        </div>
      </div>
      <input type="file" id="sLogoFile" accept="image/*" hidden>
      <p class="muted small">Shown on the home screen, in the app bar and on exported PDFs.</p>
    </div>
    <div class="card"><h3>Company details</h3>
      ${f('companyName', 'Company name')}${f('address', 'Address')}
      <div class="grid2">${f('phone1', 'Phone 1', 'tel')}${f('phone2', 'Phone 2', 'tel')}</div>
      <div class="grid2">${f('email', 'Email', 'email')}${f('website', 'Website')}</div>
      <div class="grid3">${f('regNo', 'Reg. number')}${f('tin', 'TIN')}${f('vatNo', 'VAT number')}</div>
      <p class="muted small">Reg., TIN and VAT numbers print on documents only when filled in.</p>
    </div>
    <div class="card"><h3>Banking details</h3>${t('bankDetails', 'Printed on quotations and invoices (leave blank to hide)', 4)}
      <p class="muted small">Example: Bank: CBZ · Account name: Fox Motor Spares · Account no: … · Branch: …</p></div>
    <div class="card"><h3>Money &amp; numbering</h3>
      <div class="grid2"><label>Default currency<select data-s="currency">${Object.keys(CURRENCIES).map(c => `<option ${s.currency === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      <label class="check pad"><input type="checkbox" data-s="vatEnabled" ${s.vatEnabled ? 'checked' : ''}> Add VAT by default</label></div>
      <div class="grid2">${f('vatRate', 'VAT rate %', 'number', 'step="0.01"')}${f('quoteValidDays', 'Quotation valid for (days)', 'number')}</div>
      <div class="grid2">${f('invoiceDueDays', 'Invoice due after (days)', 'number')}</div>
      <div class="grid4">${f('prefixQuotation', 'Quote prefix')}${f('prefixInvoice', 'Invoice prefix')}${f('prefixJobsheet', 'Job sheet prefix')}${f('prefixReceipt', 'Receipt prefix')}</div>
    </div>
    <div class="card"><h3>Default terms</h3>${t('termsQuotation', 'Quotation terms', 6)}${t('termsInvoice', 'Invoice terms', 4)}${t('termsJobsheet', 'Job sheet notes', 3)}${f('footerNote', 'Thank-you line at the bottom of documents')}</div>
    <div class="savebar"><button class="btn primary big" id="sSave">Save settings</button></div>
    <p class="muted small center">Fox Motor Spares v${APP_VERSION} · works fully offline</p>`;
  $('#sLogoPick').onclick = () => $('#sLogoFile').click();
  $('#sLogoFile').onchange = e => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 500;
        const scale = Math.min(1, maxW / img.width);
        const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        s.logoDataUrl = canvas.toDataURL('image/png');
        saveSettings().then(() => { applyBrandLogo(); toast('Logo updated'); renderSettings(); });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };
  if ($('#sLogoClear')) $('#sLogoClear').onclick = async () => { s.logoDataUrl = ''; await saveSettings(); applyBrandLogo(); toast('Using default logo'); renderSettings(); };
  $('#sSave').onclick = async () => {
    $$('[data-s]').forEach(el => {
      const k = el.dataset.s;
      if (el.type === 'checkbox') s[k] = el.checked;
      else if (el.type === 'number') s[k] = num(el.value);
      else s[k] = el.value.trim();
    });
    await saveSettings(); toast('Settings saved');
  };
}

/* ---------------- Backup ---------------- */
function backupData() {
  return { app: 'fox-motor-spares-docs', format: 1, appVersion: APP_VERSION, exportedAt: new Date().toISOString(),
    settings: S.settings, clients: S.clients, docs: S.docs, rates: S.rates };
}
async function makeBackup(mode) {
  const data = JSON.stringify(backupData(), null, 1);
  const name = `fox-motor-spares-backup-${todayISO()}.json`;
  const blob = new Blob([data], { type: 'application/json' });
  let done = false;
  if (mode === 'share') {
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); done = true; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
  }
  if (!done) downloadBlob(blob, name);
  S.settings.lastBackupAt = new Date().toISOString();
  await saveSettings(false);
  toast(mode === 'share' && done ? 'Backup shared' : 'Backup file saved to Downloads');
  if (location.hash.startsWith('#/backup')) renderBackup();
}

function renderBackup() {
  setTop('Backup & restore', '#/more'); setNav('more');
  const s = S.settings;
  const count = t => S.docs.filter(d => d.type === t).length;
  view().innerHTML = `
    <div class="card"><h3>Your data</h3>
      <p>Everything is saved <b>only on this phone</b>. If the phone is lost, reset or the app is uninstalled, the data is gone unless you have a backup file.</p>
      <div class="kv"><span>Quotations / Invoices / Job sheets / Receipts</span><b>${count('quotation')} / ${count('invoice')} / ${count('jobsheet')} / ${count('receipt')}</b></div>
      <div class="kv"><span>Clients</span><b>${S.clients.length}</b></div>
      <div class="kv"><span>Last backup</span><b>${s.lastBackupAt ? fmtDate(s.lastBackupAt.slice(0, 10)) : 'Never'}</b></div>
      <div class="kv"><span>Storage protection</span><b id="persist">checking…</b></div>
    </div>
    <div class="card"><h3>Make a backup</h3>
      <p class="muted">Send the backup to Google Drive, email or WhatsApp so it is kept off the phone. Do this at least once a week.</p>
      <div class="row-btns"><button class="btn primary big" id="bShare">Share backup file</button><button class="btn big" id="bDown">Save to Downloads</button></div>
    </div>
    <div class="card"><h3>Restore from a backup</h3>
      <p class="muted">Use this on a new phone, or to bring back lost work.</p>
      <label class="check"><input type="radio" name="rmode" value="merge" checked> <span><b>Add to what is here</b> (keeps the newer copy of anything in both)</span></label>
      <label class="check"><input type="radio" name="rmode" value="replace"> <span><b>Replace everything</b> on this phone with the backup</span></label>
      <input type="file" id="bFile" accept=".json,application/json" hidden>
      <div class="row-btns"><button class="btn accent" id="bPick">Choose backup file…</button></div>
    </div>`;
  $('#bShare').onclick = () => makeBackup('share');
  $('#bDown').onclick = () => makeBackup('download');
  $('#bPick').onclick = () => $('#bFile').click();
  $('#bFile').onchange = e => { const f = e.target.files[0]; if (f) restoreBackup(f, $('input[name=rmode]:checked').value); e.target.value = ''; };
  (async () => {
    let txt = 'Not available';
    if (navigator.storage && navigator.storage.persisted) {
      let p = await navigator.storage.persisted();
      if (!p && navigator.storage.persist) p = await navigator.storage.persist();
      txt = p ? 'On (phone will not auto-delete)' : 'Off (install the app to turn on)';
    }
    const el = $('#persist'); if (el) el.textContent = txt;
  })();
}

async function restoreBackup(file, mode) {
  let data;
  try { data = JSON.parse(await file.text()); } catch { toast('That file is not a valid backup', 4000); return; }
  if (!data || data.app !== 'fox-motor-spares-docs' || !Array.isArray(data.docs)) { toast('That file is not a Fox Motor Spares backup', 4000); return; }
  const msg = mode === 'replace'
    ? `Replace everything on this phone with the backup from ${fmtDate((data.exportedAt || '').slice(0, 10))}? (${data.docs.length} documents, ${data.clients.length} clients)`
    : `Add ${data.docs.length} documents and ${data.clients.length} clients from the backup of ${fmtDate((data.exportedAt || '').slice(0, 10))}?`;
  if (!(await confirmBox(msg, { ok: 'Restore', danger: mode === 'replace' }))) return;
  // safety copy of the current data first
  if (S.docs.length) downloadBlob(new Blob([JSON.stringify(backupData())], { type: 'application/json' }), `fox-motor-spares-before-restore-${todayISO()}.json`);
  const newer = (a, b) => (a.updatedAt || a.createdAt || '') >= (b.updatedAt || b.createdAt || '');
  if (mode === 'replace') {
    for (const st of ['clients', 'docs', 'rates']) await DB.clear(st);
    await DB.putMany('clients', data.clients || []);
    await DB.putMany('docs', data.docs || []);
    await DB.putMany('rates', data.rates || []);
    S.settings = Object.assign({}, DEFAULT_SETTINGS, data.settings || {}, { lastBackupAt: new Date().toISOString() });
  } else {
    for (const [st, list] of [['clients', data.clients || []], ['docs', data.docs || []]]) {
      const have = new Map(S[st].map(x => [x.id, x]));
      await DB.putMany(st, list.filter(x => !have.has(x.id) || newer(x, have.get(x.id))));
    }
    const haveR = new Set(S.rates.map(r => r.id));
    await DB.putMany('rates', (data.rates || []).filter(r => !haveR.has(r.id)));
  }
  await saveSettings();
  await loadAll();
  toast('Backup restored');
  location.hash = '#/';
}

/* ---------------- More ---------------- */
function renderMore() {
  setTop('More'); setNav('more');
  view().innerHTML = `<div class="menu">
    <a href="#/clients"><b>Clients</b><span>${S.clients.length} saved</span></a>
    <a href="#/list/receipt"><b>Receipts</b><span>Payments received</span></a>
    <a href="#/rates"><b>Price list</b><span>Your rates for parts and labour</span></a>
    <a href="#/reports"><b>Reports</b><span>Monthly totals and unpaid invoices</span></a>
    <a href="#/backup"><b>Backup &amp; restore</b><span>${S.settings.lastBackupAt ? 'Last backup ' + fmtDate(S.settings.lastBackupAt.slice(0, 10)) : 'No backup yet'}</span></a>
    <a href="#/settings"><b>Settings</b><span>Company details, logo, bank details, VAT, terms</span></a>
  </div>
  <div class="about"><img src="${esc(logoSrc())}" alt=""><p>${esc(S.settings.address)}<br>${esc([S.settings.phone1, S.settings.phone2].filter(Boolean).join(' / '))}</p><p class="muted small">Fox Motor Spares v${APP_VERSION}</p></div>`;
}

/* ---------------- start ---------------- */
window.addEventListener('hashchange', route);

(async function start() {
  try {
    await loadAll();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    route();
  } catch (err) {
    console.error(err);
    $('#view').innerHTML = `<div class="card"><h2>Storage is not available</h2><p>${esc(err.message)}</p><p class="muted">Private / incognito browsing blocks storage. Open the app normally.</p></div>`;
  }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('service-worker.js').then(reg => {
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        nw && nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) toast('App updated. Close and reopen to use the new version.', 5000);
        });
      });
    }).catch(() => {});
  }
})();
