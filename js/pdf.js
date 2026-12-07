/* Fox Motor Spares — branded A4 PDF output (jsPDF + AutoTable, bundled for offline use). */
'use strict';

const PDF = (() => {
  const ORANGE = [238, 93, 3];     // #EE5D03 Fox Orange
  const CHAR = [28, 28, 28];       // #1C1C1C Fox Charcoal (blocks/fills)
  const INK = [13, 13, 13];        // #0D0D0D Fox Black (body text)
  const GREY = [134, 134, 134];    // #868686 Fox Silver
  const LIGHT = [245, 245, 245];
  const LINE = [228, 228, 228];
  const TINT = [253, 231, 214];
  const M = 14, W = 210, H = 297;
  const imgCache = {};

  async function img(src) {
    if (imgCache[src]) return imgCache[src];
    const blob = await (await fetch(src)).blob();
    const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
    const dim = await new Promise(res => { const i = new Image(); i.onload = () => res([i.naturalWidth, i.naturalHeight]); i.src = data; });
    return (imgCache[src] = { data, w: dim[0], h: dim[1] });
  }

  async function resolveLogo(settings) {
    if (settings.logoDataUrl) {
      const dim = await new Promise(res => { const i = new Image(); i.onload = () => res([i.naturalWidth, i.naturalHeight]); i.src = settings.logoDataUrl; });
      return { data: settings.logoDataUrl, w: dim[0], h: dim[1] };
    }
    return img('images/logo-pdf.png');
  }

  // jsPDF's standard fonts cover Windows-1252 only, so swap characters they cannot show.
  const safe = s => String(s ?? '').replace(/[−–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/[^\x09\x0A\x0D\x20-\x7E -ÿ€•…]/g, '');
  const n2 = n => (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const q3 = n => { n = Number(n) || 0; return Number.isInteger(n) ? String(n) : n.toLocaleString('en-US', { maximumFractionDigits: 3 }); };
  const unitTxt = u => safe(u);
  const sanitizeForFilename = text => String(text ?? '').replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim();

  async function build(d, ctx) {
    const { jsPDF } = window.jspdf;
    const s = ctx.settings, c = ctx.calc;
    const cur = (CURRENCIES[d.currency] || d.currency);
    const money = v => `${cur} ${n2(v)}`;
    const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    const logo = await resolveLogo(s);
    const typeLabel = { quotation: 'QUOTATION', invoice: 'INVOICE', jobsheet: 'JOB SHEET', receipt: 'RECEIPT' }[d.type];

    const watermark = () => {
      const ww = 110, wh = ww * logo.h / logo.w;
      doc.saveGraphicsState();
      doc.setGState(new doc.GState({ opacity: 0.045 }));
      doc.addImage(logo.data, 'PNG', (W - ww) / 2, H / 2 - wh / 2 + 20, ww, wh, 'wm', 'FAST');
      doc.restoreGraphicsState();
    };
    const topBar = () => {
      doc.setFillColor(...CHAR); doc.rect(0, 0, W, 4, 'F');
      doc.setFillColor(...ORANGE); doc.rect(W - 62, 0, 40, 4, 'F');
    };
    let y;
    const newPage = () => { doc.addPage(); topBar(); y = 14; };
    const need = h => { if (y + h > H - 22) newPage(); };

    /* ---- letterhead ---- */
    topBar();
    const lw = 60, lh = lw * logo.h / logo.w;
    doc.addImage(logo.data, 'PNG', M - 1, 10, lw, lh, 'logo', 'FAST');
    let ly = 10 + lh + 5;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...GREY);
    const coLines = [s.address, [s.phone1, s.phone2].filter(Boolean).join('   |   '), [s.email, s.website].filter(Boolean).join('   |   '),
      [s.regNo && 'Reg: ' + s.regNo, s.tin && 'TIN: ' + s.tin, s.vatNo && 'VAT: ' + s.vatNo].filter(Boolean).join('   ·   ')].filter(Boolean);
    coLines.forEach(l => { doc.text(safe(l), M, ly); ly += 4; });

    doc.setFont('helvetica', 'bold'); doc.setTextColor(...CHAR);
    doc.setFontSize(d.type === 'jobsheet' ? 17 : 24);
    doc.text(typeLabel, W - M, 18, { align: 'right' });
    doc.setFontSize(11); doc.setTextColor(...INK);
    doc.text(safe('No. ' + (d.number || '')), W - M, 26, { align: 'right' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...GREY);
    doc.text(safe('Date: ' + fmtDate(d.issueDate)), W - M, 31, { align: 'right' });

    y = Math.max(ly, 36) + 1;
    doc.setDrawColor(...CHAR); doc.setLineWidth(0.4); doc.line(M, y, W - M, y);
    doc.setFillColor(...ORANGE); doc.rect(M, y - 1.2, 38, 2, 'F');
    y += 6;

    /* ---- client + details cards ---- */
    const cw = (W - 2 * M - 6) / 2;
    const clientLines = [];
    ['contact', 'address', 'phone', 'email'].forEach(k => { if (d.client?.[k]) clientLines.push(...doc.splitTextToSize(safe(d.client[k]), cw - 10)); });
    const details = [['Date', fmtDate(d.issueDate)]];
    if (d.type === 'quotation') details.push(['Valid until', fmtDate(d.dueDate)]);
    if (d.type === 'invoice') details.push(['Due date', fmtDate(d.dueDate)]);
    if (d.type === 'receipt') { details.push(['For invoice', d.invoiceNumber || '-']); details.push(['Paid by', d.method || '-']); if (d.reference) details.push(['Reference', d.reference]); }
    else if (d.sourceNumber) details.push(['Our ref', d.sourceNumber]);
    details.push(['Currency', d.currency]);
    if (d.type !== 'receipt' && d.type !== 'jobsheet') details.push(['VAT', d.vatOn ? `${q3(d.vatRate)}% included in total` : 'Not charged']);
    doc.setFontSize(9.5);
    const projLines = d.project ? doc.splitTextToSize(safe(d.project), cw - 10) : [];
    const clientH = 14 + clientLines.length * 4.4 + (projLines.length ? 7 + projLines.length * 4.4 : 0) + 3;
    const detH = 12 + details.length * 5.2 + 6;
    const ch = Math.max(clientH, detH, 30);

    doc.setFillColor(255, 255, 255); doc.setDrawColor(...LINE); doc.setLineWidth(0.25); doc.rect(M, y, cw, ch, 'FD');
    doc.setFillColor(...ORANGE); doc.rect(M, y, 1.6, ch, 'F');
    doc.setFillColor(...LIGHT); doc.rect(M + cw + 6, y, cw, ch, 'F');
    const label = (t, x, yy) => {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(...GREY);
      doc.text(t.toUpperCase(), x, yy, { charSpace: 0.3 });
      doc.setFillColor(...ORANGE); doc.rect(x, yy + 1.4, doc.getTextWidth(t.toUpperCase()) + t.length * 0.3, 0.8, 'F');
    };
    let cy = y + 6;
    label(d.type === 'receipt' ? 'Received from' : d.type === 'jobsheet' ? 'Prepared for' : 'Bill to', M + 5, cy);
    cy += 7; doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...CHAR);
    doc.text(safe(d.client?.name || '-'), M + 5, cy);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...INK);
    clientLines.forEach(l => { cy += 4.4; doc.text(l, M + 5, cy); });
    if (projLines.length) {
      cy += 6.5; doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(...GREY); doc.text('VEHICLE / JOB REF', M + 5, cy);
      doc.setFontSize(9.5); doc.setTextColor(...CHAR); projLines.forEach(l => { cy += 4.4; doc.text(l, M + 5, cy); });
    }
    const dx = M + cw + 11;
    let dy = y + 6; label('Details', dx, dy); dy += 6;
    doc.setFontSize(9.5);
    details.forEach(([k, v]) => {
      dy += 5.2; doc.setFont('helvetica', 'normal'); doc.setTextColor(...GREY); doc.text(safe(k), dx, dy);
      doc.setFont('helvetica', 'bold'); doc.setTextColor(...INK); doc.text(safe(v), W - M - 5, dy, { align: 'right' });
    });
    y += ch + 7;

    /* ---- body ---- */
    if (d.type === 'receipt') {
      doc.setFillColor(...CHAR); doc.rect(M, y, W - 2 * M, 18, 'F');
      doc.setFillColor(...ORANGE); doc.rect(M, y, 3, 18, 'F');
      doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
      doc.text('AMOUNT RECEIVED', M + 8, y + 11);
      doc.setFontSize(17); doc.text(safe(money(d.amount)), W - M - 6, y + 12, { align: 'right' });
      y += 26;
      const inv = S.docs.find(x => x.id === d.invoiceId);
      if (inv) {
        const it = calc(inv).total, pd = paidFor(inv);
        const rows = [['Invoice', inv.number], ['Invoice total', money(it)], ['Total paid to date', money(pd)], ['Balance remaining', money(Math.max(0, it - pd))]];
        doc.setFontSize(10);
        rows.forEach(([k, v], i) => {
          doc.setFont('helvetica', i === 3 ? 'bold' : 'normal'); doc.setTextColor(...(i === 3 ? CHAR : GREY)); doc.text(k, M, y);
          doc.setTextColor(...INK); doc.text(safe(v), M + 90, y, { align: 'right' }); y += 6;
        });
      }
      y += 4;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...GREY);
      doc.text('Payment received with thanks. Please keep this receipt for your records.', M, y); y += 14;
      doc.setDrawColor(...GREY); doc.line(M, y, M + 70, y);
      doc.setFontSize(8.5); doc.text(safe('For ' + s.companyName), M, y + 4.5);
      y += 10;
    } else {
      const body = [];
      let n = 0, secTotal = null, secName = '';
      const flush = () => { if (secTotal !== null && secName) body.push([{ content: safe('Subtotal: ' + secName), colSpan: 5, styles: { halign: 'right', fontStyle: 'bold', textColor: CHAR, fillColor: [255, 255, 255] } }, { content: n2(secTotal), styles: { halign: 'right', fontStyle: 'bold', textColor: CHAR, fillColor: [255, 255, 255] } }]); };
      (d.items || []).forEach(it => {
        if (it.kind === 'section') {
          flush(); secName = it.title; secTotal = 0;
          body.push([{ content: safe(it.title), colSpan: 6, styles: { fontStyle: 'bold', fontSize: 9.5, halign: 'left', fillColor: TINT, textColor: CHAR } }]);
          return;
        }
        const amt = Math.round((Number(it.qty) || 0) * (Number(it.rate) || 0) * 100) / 100;
        if (secTotal !== null) secTotal += amt;
        body.push([String(++n), safe(it.desc), q3(it.qty), unitTxt(it.unit), n2(it.rate), n2(amt)]);
      });
      flush();
      doc.autoTable({
        startY: y, margin: { left: M, right: M, top: 14, bottom: 22 },
        head: [['#', 'Description', 'Qty', 'Unit', `Rate (${safe(cur)})`, `Amount (${safe(cur)})`]],
        body,
        theme: 'grid',
        styles: { font: 'helvetica', fontSize: 9, cellPadding: 2.2, textColor: INK, lineColor: LINE, lineWidth: 0.2, valign: 'middle' },
        headStyles: { fillColor: CHAR, textColor: 255, fontStyle: 'bold', fontSize: 8.5, lineWidth: 0 },
        alternateRowStyles: { fillColor: [249, 250, 251] },
        columnStyles: { 0: { halign: 'center', cellWidth: 9, textColor: GREY }, 2: { halign: 'right', cellWidth: 16 }, 3: { halign: 'center', cellWidth: 14 },
          4: { halign: 'right', cellWidth: 25 }, 5: { halign: 'right', cellWidth: 29, fontStyle: 'bold' } },
        didParseCell: data => { if (data.section === 'head' && [2, 4, 5].includes(data.column.index)) data.cell.styles.halign = 'right'; if (data.section === 'head' && [0, 3].includes(data.column.index)) data.cell.styles.halign = 'center'; },
        didDrawCell: data => { if (data.section === 'head') { doc.setFillColor(...ORANGE); doc.rect(data.cell.x, data.cell.y + data.cell.height - 0.9, data.cell.width, 0.9, 'F'); } },
        willDrawPage: data => { if (data.pageNumber > 1) topBar(); }
      });
      y = doc.lastAutoTable.finalY + 6;

      /* Job sheet: summary of each section */
      const secs = [];
      let cursec = null;
      (d.items || []).forEach(it => {
        if (it.kind === 'section') { cursec = { name: it.title, total: 0 }; secs.push(cursec); return; }
        if (cursec) cursec.total += Math.round((Number(it.qty) || 0) * (Number(it.rate) || 0) * 100) / 100;
      });
      if (d.type === 'jobsheet' && secs.length > 1) {
        need(14 + secs.length * 7);
        label('Summary', M, y); y += 3;
        doc.autoTable({
          startY: y, margin: { left: M, right: M, top: 14, bottom: 22 },
          head: [['Section', `Amount (${safe(cur)})`]],
          body: secs.map(x => [safe(x.name), n2(x.total)]),
          theme: 'grid', styles: { fontSize: 9, cellPadding: 2, textColor: INK, lineColor: LINE, lineWidth: 0.2 },
          headStyles: { fillColor: CHAR, textColor: 255, fontStyle: 'bold' },
          columnStyles: { 1: { halign: 'right', cellWidth: 40, fontStyle: 'bold' } },
          didParseCell: data => { if (data.section === 'head' && data.column.index === 1) data.cell.styles.halign = 'right'; },
          willDrawPage: data => { if (data.pageNumber > 1) topBar(); }
        });
        y = doc.lastAutoTable.finalY + 6;
      }

      /* totals */
      const tw = 82, tx = W - M - tw;
      const trows = [['Subtotal', money(c.subtotal)]];
      if (c.discount) trows.push([`Discount${d.discountType === 'percent' ? ` (${q3(d.discountValue)}%)` : ''}`, '- ' + money(c.discount)]);
      if (d.vatOn) trows.push([`VAT (${q3(d.vatRate)}%)`, money(c.vat)]);
      const extra = d.type === 'invoice' && ctx.paid > 0 ? 2 : 0;
      need(trows.length * 6 + 16 + extra * 6);
      const ty0 = y;
      doc.setFillColor(...LIGHT); doc.rect(tx, y, tw, trows.length * 6 + 3, 'F');
      doc.setFontSize(9.5);
      trows.forEach(([k, v]) => { y += 6; doc.setFont('helvetica', 'normal'); doc.setTextColor(...GREY); doc.text(safe(k), tx + 4, y - 1); doc.setTextColor(...INK); doc.setFont('helvetica', 'bold'); doc.text(safe(v), W - M - 4, y - 1, { align: 'right' }); });
      y += 3;
      doc.setFillColor(...CHAR); doc.rect(tx, y, tw, 11, 'F'); doc.setFillColor(...ORANGE); doc.rect(tx, y, 3, 11, 'F');
      doc.setTextColor(255, 255, 255); doc.setFontSize(12); doc.text('TOTAL', tx + 7, y + 7.3); doc.text(safe(money(c.total)), W - M - 4, y + 7.3, { align: 'right' });
      y += 11;
      if (extra) {
        doc.setFontSize(9.5);
        y += 6; doc.setFont('helvetica', 'normal'); doc.setTextColor(...GREY); doc.text('Paid', tx + 4, y); doc.setTextColor(...INK); doc.text(safe(money(ctx.paid)), W - M - 4, y, { align: 'right' });
        y += 6; doc.setFont('helvetica', 'bold'); doc.setTextColor(...CHAR); doc.text('Balance due', tx + 4, y); doc.text(safe(money(c.total - ctx.paid)), W - M - 4, y, { align: 'right' });
      }
      const totEnd = y;

      /* banking details on the left of the totals */
      let ly2 = ty0;
      if (s.bankDetails && d.type !== 'jobsheet') {
        const bw = W - 2 * M - tw - 8;
        doc.setFontSize(8.8);
        const bl = doc.splitTextToSize(safe(s.bankDetails), bw - 8);
        const bh = 11 + bl.length * 4;
        doc.setDrawColor(...LINE); doc.setFillColor(255, 255, 255); doc.rect(M, ly2, bw, bh, 'FD');
        label('Banking details', M + 4, ly2 + 5.5);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8.8); doc.setTextColor(...INK);
        bl.forEach((l, i) => doc.text(l, M + 4, ly2 + 12 + i * 4));
        ly2 += bh;
      }
      y = Math.max(totEnd, ly2) + 8;
    }

    /* notes and terms */
    const block = (title, text, size = 8.8) => {
      if (!text || !text.trim()) return;
      doc.setFontSize(size);
      const lines = doc.splitTextToSize(safe(text.trim()), W - 2 * M);
      need(10 + Math.min(lines.length, 6) * 4);
      label(title, M, y); y += 6;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(size); doc.setTextColor(...INK);
      lines.forEach(l => { need(4.2); doc.text(l, M, y); y += size * 0.45; });
      y += 4;
    };
    block('Notes', d.notes, 9.2);
    block(d.type === 'jobsheet' ? 'Job notes' : 'Terms & conditions', d.terms, 8.3);

    if (d.type === 'quotation') {
      need(26);
      label('Acceptance', M, y); y += 6;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.8); doc.setTextColor(...INK);
      doc.text('I accept this quotation and the terms above.', M, y); y += 13;
      const fw = (W - 2 * M - 12) / 3;
      ['Name', 'Signature', 'Date'].forEach((t, i) => {
        const x = M + i * (fw + 6);
        doc.setDrawColor(...GREY); doc.setLineWidth(0.25); doc.line(x, y, x + fw, y);
        doc.setTextColor(...GREY); doc.setFontSize(8); doc.text(t, x, y + 4);
      });
      y += 8;
    }
    if (s.footerNote) {
      need(10); y += 2;
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...CHAR);
      doc.text(safe(s.footerNote), W / 2, y, { align: 'center' });
    }

    /* footer on every page */
    const pages = doc.getNumberOfPages();
    for (let p = 1; p <= pages; p++) {
      doc.setPage(p);
      watermark();
      doc.setDrawColor(...LINE); doc.setLineWidth(0.25); doc.line(M, H - 15, W - M, H - 15);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.8); doc.setTextColor(...GREY);
      doc.text(safe(`${s.companyName}  ·  ${[s.phone1, s.phone2].filter(Boolean).join(' / ')}`), M, H - 10.5);
      doc.text(safe(`${d.number}  ·  Page ${p} of ${pages}`), W - M, H - 10.5, { align: 'right' });
      doc.setFillColor(...CHAR); doc.rect(0, H - 5, W, 5, 'F');
      doc.setFillColor(...ORANGE); doc.rect(22, H - 5, 40, 5, 'F');
    }
    doc.setProperties({ title: `${typeLabel} ${d.number}`, author: s.companyName, creator: 'Fox Motor Spares' });
    return doc.output('blob');
  }

  return { build };
})();
