const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const { sortEvents } = require('./eventOrderService');

function formatMeetHeading(settings) {
  const meetName = (settings?.meet_name || 'All India Inter NIT Athletics Meet').trim();
  const meetYear = (settings?.meet_year || '').trim();
  if (meetYear && !meetName.includes(meetYear)) {
    return `${meetName} ${meetYear}`;
  }
  return meetName;
}

/**
 * Generate Event-Wise Participant PDF
 * Note: Category and Status columns are completely omitted from the table.
 * Category is mentioned once in the header meta box.
 */
function generateEventPdf({ event, participants, settings }) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        margin: 40,
        size: 'A4',
        bufferPages: true,
      });

      const buffers = [];
      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => {
        resolve(Buffer.concat(buffers));
      });

      const nowIst = new Date().toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'medium',
        timeStyle: 'medium'
      }) + ' IST';

      const meetTitle = formatMeetHeading(settings).toUpperCase();
      const hostName = (settings?.host_institute || 'National Institute of Technology Calicut').toUpperCase();
      const categoryLabel = event.category === 'M' ? 'Men' : 'Women';

      // Header Banner
      doc.rect(40, 40, 515, 60).fill('#0f273d');
      doc.fillColor('#FFFFFF').fontSize(13).font('Helvetica-Bold')
        .text(meetTitle, 50, 50, { align: 'center', width: 495 });
      doc.fontSize(9.5).font('Helvetica')
        .text(`HOST: ${hostName}`, 50, 67, { align: 'center', width: 495 });
      doc.fontSize(8.5).fillColor('#94c0df')
        .text('EVENT START LIST / PARTICIPANT REPORT', 50, 82, { align: 'center', width: 495 });

      doc.fillColor('#111827');

      // Event Meta Box — Category mentioned ONCE here
      let currentY = 115;
      doc.rect(40, currentY, 515, 45).strokeColor('#cbd5e1').fillAndStroke('#f8fafc', '#cbd5e1');

      doc.fillColor('#0f273d').fontSize(12).font('Helvetica-Bold')
        .text(`Event: ${event.name}`, 50, currentY + 8);

      doc.fontSize(9).font('Helvetica').fillColor('#475569')
        .text(`Category: ${categoryLabel}  |  Type: ${event.type === 'relay' ? 'Relay' : 'Individual'}  |  Total Entries: ${participants.length}`, 50, currentY + 26);
      doc.text(`Generated: ${nowIst}`, 335, currentY + 26, { align: 'right', width: 210 });

      currentY += 58;

      // Table Header: Sl., Bib Number, Candidate Name, Institute (NO Category or Status columns)
      function drawTableHeader(y) {
        doc.rect(40, y, 515, 22).fill('#1b4162');
        doc.fillColor('#FFFFFF').fontSize(9).font('Helvetica-Bold');
        doc.text('Sl.', 48, y + 6);
        doc.text('Bib Number', 80, y + 6);
        doc.text('Candidate Name', 175, y + 6);
        doc.text('Institute', 365, y + 6);
        return y + 22;
      }

      currentY = drawTableHeader(currentY);

      if (participants.length === 0) {
        doc.fillColor('#64748b').fontSize(10).font('Helvetica-Oblique')
          .text('No participants registered for this event yet.', 50, currentY + 20, { align: 'center', width: 495 });
      } else {
        participants.forEach((p, index) => {
          if (currentY > 740) {
            doc.addPage();
            currentY = 50;
            currentY = drawTableHeader(currentY);
          }

          const rowBg = index % 2 === 0 ? '#ffffff' : '#f8fafc';
          doc.rect(40, currentY, 515, 21).fill(rowBg);

          doc.fillColor('#1e293b').fontSize(9).font('Helvetica');
          doc.text(String(index + 1), 48, currentY + 6);

          if (p.chess_number) {
            doc.font('Helvetica-Bold').fillColor('#0f273d').text(p.chess_number, 80, currentY + 6, { width: 88, ellipsis: true });
          } else {
            doc.font('Helvetica-Oblique').fillColor('#b91c1c').text('Unassigned', 80, currentY + 6);
          }

          const displayName = event.type === 'relay' && p.is_reserve ? `${p.name} (Reserve)` : p.name;
          doc.font('Helvetica-Bold').fillColor('#1e293b').text(displayName, 175, currentY + 6, { width: 180, ellipsis: true });
          doc.font('Helvetica').fillColor('#334155').text(p.nit_short_name || p.nit_name, 365, currentY + 6, { width: 182, ellipsis: true });

          doc.strokeColor('#e2e8f0').lineWidth(0.5).moveTo(40, currentY + 21).lineTo(555, currentY + 21).stroke();

          currentY += 21;
        });
      }

      // Page numbering across all pages
      const pages = doc.bufferedPageRange();
      for (let i = 0; i < pages.count; i++) {
        doc.switchToPage(i);
        doc.strokeColor('#cbd5e1').lineWidth(0.5).moveTo(40, 790).lineTo(555, 790).stroke();
        doc.fontSize(8).font('Helvetica').fillColor('#64748b')
          .text(`${formatMeetHeading(settings)} | NIT Calicut Sports Council`, 40, 796);
        doc.text(`Page ${i + 1} of ${pages.count}`, 450, 796, { align: 'right', width: 105 });
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Generate Institute-Wise Participant Report PDF
 */
function generateInstitutePdf({ nit, participants, settings }) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        margin: 40,
        size: 'A4',
        bufferPages: true,
      });

      const buffers = [];
      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => {
        resolve(Buffer.concat(buffers));
      });

      const nowIst = new Date().toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'medium',
        timeStyle: 'medium'
      }) + ' IST';

      const meetTitle = formatMeetHeading(settings).toUpperCase();
      const hostName = (settings?.host_institute || 'National Institute of Technology Calicut').toUpperCase();

      // Header Banner
      doc.rect(40, 40, 515, 60).fill('#0f273d');
      doc.fillColor('#FFFFFF').fontSize(13).font('Helvetica-Bold')
        .text(meetTitle, 50, 50, { align: 'center', width: 495 });
      doc.fontSize(9.5).font('Helvetica')
        .text(`HOST: ${hostName}`, 50, 67, { align: 'center', width: 495 });
      doc.fontSize(8.5).fillColor('#94c0df')
        .text('OFFICIAL INSTITUTE DELEGATION ENTRY LIST', 50, 82, { align: 'center', width: 495 });

      // Institute Meta Box
      let currentY = 115;
      doc.rect(40, currentY, 515, 52).strokeColor('#cbd5e1').fillAndStroke('#f8fafc', '#cbd5e1');

      doc.fillColor('#0f273d').fontSize(12).font('Helvetica-Bold')
        .text(nit.name, 50, currentY + 8);

      const maleCount = participants.filter(p => p.gender === 'M').length;
      const femaleCount = participants.filter(p => p.gender === 'F').length;

      doc.fontSize(9).font('Helvetica').fillColor('#475569')
        .text(`Code: ${nit.code} | Athletes: ${participants.length} (Men: ${maleCount}, Women: ${femaleCount})`, 50, currentY + 25);
      doc.text(`Generated: ${nowIst}`, 320, currentY + 37, { align: 'right', width: 225 });

      currentY += 65;

      function drawTableHeader(y) {
        doc.rect(40, y, 515, 22).fill('#1b4162');
        doc.fillColor('#FFFFFF').fontSize(9).font('Helvetica-Bold');
        doc.text('Sl.', 48, y + 6);
        doc.text('Bib Number', 75, y + 6);
        doc.text('Candidate Name', 155, y + 6);
        doc.text('Cat.', 280, y + 6);
        doc.text('Registered Events', 320, y + 6);
        return y + 22;
      }

      currentY = drawTableHeader(currentY);

      if (participants.length === 0) {
        doc.fillColor('#64748b').fontSize(10).font('Helvetica-Oblique')
          .text('No athletes registered for this institute yet.', 50, currentY + 20, { align: 'center', width: 495 });
      } else {
        participants.forEach((p, index) => {
          const sortedEvs = sortEvents(p.events || []);
          const eventListText = sortedEvs.length > 0
            ? sortedEvs.map(e => `${e.name}${e.is_reserve ? ' (R)' : ''}`).join(', ')
            : 'No events selected';

          const eventTextHeight = doc.heightOfString(eventListText, { width: 225, fontSize: 8 });
          const rowHeight = Math.max(24, eventTextHeight + 10);

          if (currentY + rowHeight > 740) {
            doc.addPage();
            currentY = 50;
            currentY = drawTableHeader(currentY);
          }

          const rowBg = index % 2 === 0 ? '#ffffff' : '#f8fafc';
          doc.rect(40, currentY, 515, rowHeight).fill(rowBg);

          doc.fillColor('#1e293b').fontSize(9).font('Helvetica');
          doc.text(String(index + 1), 48, currentY + 6);

          if (p.chess_number) {
            doc.font('Helvetica-Bold').fillColor('#0f273d').text(p.chess_number, 75, currentY + 6, { width: 75, ellipsis: true });
          } else {
            doc.font('Helvetica-Oblique').fillColor('#b91c1c').text('Unassigned', 75, currentY + 6);
          }

          doc.font('Helvetica-Bold').fillColor('#1e293b').text(p.name, 155, currentY + 6, { width: 120, ellipsis: true });
          doc.font('Helvetica').fillColor('#475569').text(p.gender === 'M' ? 'Men' : 'Women', 280, currentY + 6);

          doc.fontSize(8).font('Helvetica').fillColor('#1b4162')
            .text(eventListText, 320, currentY + 6, { width: 225 });

          doc.strokeColor('#e2e8f0').lineWidth(0.5).moveTo(40, currentY + rowHeight).lineTo(555, currentY + rowHeight).stroke();

          currentY += rowHeight;
        });
      }

      // Page numbering across all pages
      const pages = doc.bufferedPageRange();
      for (let i = 0; i < pages.count; i++) {
        doc.switchToPage(i);
        doc.strokeColor('#cbd5e1').lineWidth(0.5).moveTo(40, 790).lineTo(555, 790).stroke();
        doc.fontSize(8).font('Helvetica').fillColor('#64748b')
          .text(`${formatMeetHeading(settings)} | ${nit.name}`, 40, 796);
        doc.text(`Page ${i + 1} of ${pages.count}`, 450, 796, { align: 'right', width: 105 });
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Draw a single Temporary ID Card at (x, y) with width w and height h
 */
function drawSingleIdCard(doc, { participant, nit, meetName, meetYear, photosDir, x, y, w, h }) {
  doc.save();

  // Outer card background & crisp cut border
  doc.roundedRect(x, y, w, h, 6).fillAndStroke('#ffffff', '#334155');

  // Top Header Banner (Navy)
  const headerH = 38;
  doc.save();
  doc.roundedRect(x, y, w, headerH, 6).clip();
  doc.rect(x, y, w, headerH).fill('#0f273d');
  doc.restore();
  // Square off bottom of header strip
  doc.rect(x, y + headerH - 6, w, 6).fill('#0f273d');

  // Meet Name + Year in header
  const meetHeaderStr = meetYear && !meetName.includes(meetYear) ? `${meetName} (${meetYear})` : meetName;
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(8)
    .text(meetHeaderStr.toUpperCase(), x + 8, y + 6, { width: w - 16, align: 'center', ellipsis: true });

  // Prominent TEMPORARY ID CARD ribbon inside header
  doc.roundedRect(x + 34, y + 20, w - 68, 13, 3).fill('#f59e0b');
  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(7)
    .text(`TEMPORARY ID CARD${meetYear ? ` • ${meetYear}` : ''}`, x + 36, y + 23.5, { width: w - 72, align: 'center' });

  // Left: Passport-size Photo Box (3.5:4.5 ratio -> 66 x 84 pt)
  const photoX = x + 12;
  const photoY = y + headerH + 14;
  const photoW = 68;
  const photoH = 86;

  doc.rect(photoX, photoY, photoW, photoH).fillAndStroke('#f1f5f9', '#94a3b8');

  let imageDrawn = false;
  if (participant.photo_filename && photosDir) {
    const safeName = path.basename(participant.photo_filename);
    const fullPath = path.join(photosDir, safeName);
    if (fs.existsSync(fullPath)) {
      try {
        doc.image(fullPath, photoX + 1, photoY + 1, {
          fit: [photoW - 2, photoH - 2],
          align: 'center',
          valign: 'center'
        });
        imageDrawn = true;
      } catch (e) {
        imageDrawn = false;
      }
    }
  }

  if (!imageDrawn) {
    // Draw clean placeholder silhouette & NO PHOTO label
    const cx = photoX + photoW / 2;
    const cy = photoY + 32;
    doc.circle(cx, cy, 11).fill('#cbd5e1');
    doc.roundedRect(cx - 17, cy + 13, 34, 20, 8).fill('#cbd5e1');
    doc.fillColor('#64748b').font('Helvetica-Bold').fontSize(6.5)
      .text('NO PHOTO', photoX, photoY + photoH - 13, { width: photoW, align: 'center' });
  }

  // Right side: Candidate Name, Institute Represented, Category, Bib Number
  const infoX = photoX + photoW + 12;
  const infoW = w - (photoW + 34);
  let infoY = photoY - 2;

  doc.fillColor('#64748b').font('Helvetica-Bold').fontSize(6)
    .text('CANDIDATE NAME', infoX, infoY);
  infoY += 8;

  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(10.5)
    .text(participant.name || 'Unnamed', infoX, infoY, { width: infoW, height: 26, ellipsis: true });
  const nameHeight = doc.heightOfString(participant.name || 'Unnamed', { width: infoW, fontSize: 10.5 });
  infoY += Math.min(26, Math.max(14, nameHeight)) + 6;

  doc.fillColor('#64748b').font('Helvetica-Bold').fontSize(6)
    .text('INSTITUTE REPRESENTED', infoX, infoY);
  infoY += 8;

  const instLabel = nit?.name || nit?.short_name || '';
  doc.fillColor('#1e293b').font('Helvetica-Bold').fontSize(8)
    .text(instLabel, infoX, infoY, { width: infoW, height: 22, ellipsis: true });
  const instHeight = doc.heightOfString(instLabel, { width: infoW, fontSize: 8 });
  infoY += Math.min(22, Math.max(11, instHeight)) + 5;

  doc.fillColor('#475569').font('Helvetica').fontSize(7.5)
    .text(`Category: ${participant.gender === 'M' ? 'Men (M)' : 'Women (F)'}  |  Code: ${nit?.code || ''}`, infoX, infoY, { width: infoW });

  // Prominent Bib Number Box at bottom-right/bottom
  const bibBoxY = y + h - 58;
  const bibBoxW = w - 24;
  doc.roundedRect(x + 12, bibBoxY, bibBoxW, 28, 4).fillAndStroke('#0f273d', '#0f273d');

  doc.fillColor('#94c0df').font('Helvetica-Bold').fontSize(6.5)
    .text('BIB NUMBER', x + 20, bibBoxY + 9);

  const bibText = participant.chess_number || 'UNASSIGNED';
  doc.fillColor(participant.chess_number ? '#fbbf24' : '#fca5a5')
    .font('Helvetica-Bold')
    .fontSize(participant.chess_number ? 13 : 10)
    .text(bibText, x + 78, bibBoxY + (participant.chess_number ? 7 : 9), { width: bibBoxW - 76, align: 'right', ellipsis: true });

  // Bottom verification strip
  const footerY = y + h - 22;
  doc.strokeColor('#e2e8f0').lineWidth(0.5).moveTo(x + 10, footerY).lineTo(x + w - 10, footerY).stroke();
  doc.fillColor('#64748b').font('Helvetica-Oblique').fontSize(6.5)
    .text('TEMPORARY ID CARD — Valid for Meet Verification Only • NIT Calicut', x + 8, footerY + 6, { width: w - 16, align: 'center' });

  doc.restore();
}

/**
 * Generate Print-Ready Temporary ID Cards PDF
 * Arranges 6 crisp cards per A4 page (2 columns x 3 rows) for an institute,
 * or 1 centered card when singleCard=true.
 */
function generateIdCardsPdf({ nit, participants, settings, photosDir, singleCard = false }) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        margin: 30,
        size: 'A4',
        bufferPages: true,
      });

      const buffers = [];
      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => {
        resolve(Buffer.concat(buffers));
      });

      const meetName = (settings?.meet_name || 'All India Inter NIT Athletics Meet').trim();
      const meetYear = (settings?.meet_year || '2026').trim();

      if (!participants || participants.length === 0) {
        doc.fontSize(12).fillColor('#475569')
          .text(`No participants found for ${nit?.name || 'this institute'}.`, 50, 120, { align: 'center', width: 495 });
        doc.end();
        return;
      }

      if (singleCard && participants.length === 1) {
        const cardW = 280;
        const cardH = 225;
        const startX = (595 - cardW) / 2;
        const startY = 90;

        doc.fontSize(11).font('Helvetica-Bold').fillColor('#0f273d')
          .text(`${meetName}${meetYear && !meetName.includes(meetYear) ? ` (${meetYear})` : ''} — Temporary Participant ID Card`, 40, 42, { align: 'center', width: 515 });
        doc.fontSize(8.5).font('Helvetica').fillColor('#64748b')
          .text('Print at 100% scale and cut along the card border.', 40, 58, { align: 'center', width: 515 });

        drawSingleIdCard(doc, {
          participant: participants[0],
          nit,
          meetName,
          meetYear,
          photosDir,
          x: startX,
          y: startY,
          w: cardW,
          h: cardH
        });

        doc.end();
        return;
      }

      // Batch grid: 2 columns x 3 rows = 6 cards per A4 page
      const cardW = 254;
      const cardH = 220;
      const colGap = 17;
      const rowGap = 16;
      const startX = 35;
      const startY = 76;

      function drawSheetHeader(pageNum) {
        doc.fillColor('#0f273d').font('Helvetica-Bold').fontSize(11)
          .text(`${meetName}${meetYear && !meetName.includes(meetYear) ? ` (${meetYear})` : ''} — Temporary Participant ID Cards`, 35, 28, { width: 525 });
        doc.fillColor('#475569').font('Helvetica').fontSize(8.5)
          .text(`Institute: ${nit.name} (${nit.code})  |  Total Cards: ${participants.length}`, 35, 44, { width: 525 });
        doc.strokeColor('#cbd5e1').lineWidth(0.75).moveTo(35, 60).lineTo(560, 60).stroke();
      }

      drawSheetHeader(1);

      participants.forEach((p, idx) => {
        const posOnPage = idx % 6;
        if (idx > 0 && posOnPage === 0) {
          doc.addPage();
          drawSheetHeader(Math.floor(idx / 6) + 1);
        }

        const col = posOnPage % 2;
        const row = Math.floor(posOnPage / 2);
        const x = startX + col * (cardW + colGap);
        const y = startY + row * (cardH + rowGap);

        drawSingleIdCard(doc, {
          participant: p,
          nit,
          meetName,
          meetYear,
          photosDir,
          x,
          y,
          w: cardW,
          h: cardH
        });
      });

      // Page numbers
      const pages = doc.bufferedPageRange();
      for (let i = 0; i < pages.count; i++) {
        doc.switchToPage(i);
        doc.fontSize(8).font('Helvetica').fillColor('#64748b')
          .text(`Temporary ID Cards • ${nit.short_name || nit.name}`, 35, 804);
        doc.text(`Page ${i + 1} of ${pages.count}`, 450, 804, { align: 'right', width: 110 });
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = {
  generateEventPdf,
  generateInstitutePdf,
  generateIdCardsPdf
};
