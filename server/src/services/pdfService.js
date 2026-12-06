const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const { sortEvents } = require('./eventOrderService');

function formatMeetHeading(settings) {
  const raw = (settings?.meet_name || 'All India Inter NIT Calicut 26-27').trim();
  if (raw.toLowerCase().startsWith('all india inter nit athletics meet')) {
    return 'All India Inter NIT Calicut 26-27';
  }
  return raw;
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
        .text('ATHLETICS EVENT START LIST / PARTICIPANT REPORT', 50, 82, { align: 'center', width: 495 });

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
 * Generate Institute-Wise Athletics Participant Report PDF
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

      doc.rect(40, 40, 515, 60).fill('#0f273d');
      doc.fillColor('#FFFFFF').fontSize(13).font('Helvetica-Bold')
        .text(meetTitle, 50, 50, { align: 'center', width: 495 });
      doc.fontSize(9.5).font('Helvetica')
        .text(`HOST: ${hostName}`, 50, 67, { align: 'center', width: 495 });
      doc.fontSize(8.5).fillColor('#94c0df')
        .text('OFFICIAL ATHLETICS INSTITUTE DELEGATION ENTRY LIST', 50, 82, { align: 'center', width: 495 });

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
 * Generate Institute-Wise Yoga Participant Report PDF
 */
function generateYogaInstitutePdf({ nit, participants, settings }) {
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

      doc.rect(40, 40, 515, 60).fill('#134e4a');
      doc.fillColor('#FFFFFF').fontSize(13).font('Helvetica-Bold')
        .text(meetTitle, 50, 50, { align: 'center', width: 495 });
      doc.fontSize(9.5).font('Helvetica')
        .text(`HOST: ${hostName}`, 50, 67, { align: 'center', width: 495 });
      doc.fontSize(8.5).fillColor('#99f6e4')
        .text('OFFICIAL YOGA INSTITUTE DELEGATION ENTRY LIST', 50, 82, { align: 'center', width: 495 });

      let currentY = 115;
      doc.rect(40, currentY, 515, 52).strokeColor('#cbd5e1').fillAndStroke('#f8fafc', '#cbd5e1');

      doc.fillColor('#0f273d').fontSize(12).font('Helvetica-Bold')
        .text(nit.name, 50, currentY + 8);

      const maleCount = participants.filter(p => p.gender === 'M').length;
      const femaleCount = participants.filter(p => p.gender === 'F').length;

      doc.fontSize(9).font('Helvetica').fillColor('#475569')
        .text(`Code: ${nit.code} | Yoga Participants: ${participants.length} (Men: ${maleCount}, Women: ${femaleCount})`, 50, currentY + 25);
      doc.text(`Generated: ${nowIst}`, 320, currentY + 37, { align: 'right', width: 225 });

      currentY += 65;

      function drawTableHeader(y) {
        doc.rect(40, y, 515, 22).fill('#0f766e');
        doc.fillColor('#FFFFFF').fontSize(9).font('Helvetica-Bold');
        doc.text('Sl.', 48, y + 6);
        doc.text('Participant Name', 80, y + 6);
        doc.text('Category', 255, y + 6);
        doc.text('Date of Birth', 325, y + 6);
        doc.text('Athlete ID', 420, y + 6);
        return y + 22;
      }

      currentY = drawTableHeader(currentY);

      if (participants.length === 0) {
        doc.fillColor('#64748b').fontSize(10).font('Helvetica-Oblique')
          .text('No Yoga participants registered for this institute yet.', 50, currentY + 20, { align: 'center', width: 495 });
      } else {
        participants.forEach((p, index) => {
          if (currentY > 740) {
            doc.addPage();
            currentY = 50;
            currentY = drawTableHeader(currentY);
          }

          const rowBg = index % 2 === 0 ? '#ffffff' : '#f8fafc';
          doc.rect(40, currentY, 515, 22).fill(rowBg);

          doc.fillColor('#1e293b').fontSize(9).font('Helvetica');
          doc.text(String(index + 1), 48, currentY + 6);
          doc.font('Helvetica-Bold').text(p.name || '', 80, currentY + 6, { width: 168, ellipsis: true });
          doc.font('Helvetica').fillColor('#475569').text(p.gender === 'M' ? 'Men' : 'Women', 255, currentY + 6);
          doc.text(p.date_of_birth || '—', 325, currentY + 6, { width: 85 });
          doc.font('Helvetica-Bold').fillColor('#0f273d').text(p.athlete_id || '—', 420, currentY + 6, { width: 125, ellipsis: true });

          doc.strokeColor('#e2e8f0').lineWidth(0.5).moveTo(40, currentY + 22).lineTo(555, currentY + 22).stroke();
          currentY += 22;
        });
      }

      const pages = doc.bufferedPageRange();
      for (let i = 0; i < pages.count; i++) {
        doc.switchToPage(i);
        doc.strokeColor('#cbd5e1').lineWidth(0.5).moveTo(40, 790).lineTo(555, 790).stroke();
        doc.fontSize(8).font('Helvetica').fillColor('#64748b')
          .text(`${formatMeetHeading(settings)} (Yoga) | ${nit.name}`, 40, 796);
        doc.text(`Page ${i + 1} of ${pages.count}`, 450, 796, { align: 'right', width: 105 });
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Draw unified sports-themed ID Card at (x, y) for:
 * - cardType = 'athletics': participant with Bib Number
 * - cardType = 'yoga': participant WITHOUT Bib Number (shows Name, Photo, Institute, Category, Athlete ID)
 * - cardType = 'official': Manager or Staff WITHOUT Bib Number (shows Name, Photo, Institute, Manager/Staff designation)
 */
function drawUnifiedIdCard(doc, {
  record,
  nit,
  cardType = 'athletics',
  sportLabel = 'Athletics',
  photosDir,
  logoPath,
  x,
  y,
  w,
  h
}) {
  doc.save();

  // Sport-specific athletic color palette
  const isOfficial = cardType === 'official';
  const isYoga = cardType === 'yoga';
  const isManager = isOfficial && record.role === 'manager';

  const theme = isYoga
    ? {
        primary: '#115e59',
        secondary: '#0d9488',
        highlight: '#f59e0b',
        labelBg: '#0f766e',
        barBg: '#134e4a',
        barBorder: '#0f766e',
        barLabel: '#99f6e4',
        trackStroke: '#0d9488',
        passTag: 'YOGA'
      }
    : isOfficial
      ? {
          primary: '#1e293b',
          secondary: isManager ? '#d97706' : '#2563eb',
          highlight: '#fbbf24',
          labelBg: isManager ? '#0f172a' : '#1e3a8a',
          barBg: isManager ? '#1e293b' : '#334155',
          barBorder: '#0f172a',
          barLabel: '#cbd5e1',
          trackStroke: isManager ? '#d97706' : '#3b82f6',
          passTag: isManager ? 'MANAGER' : 'STAFF'
        }
      : {
          primary: '#0f273d',
          secondary: '#ea580c',
          highlight: '#f59e0b',
          labelBg: '#1e3a5f',
          barBg: '#0f273d',
          barBorder: '#0f273d',
          barLabel: '#bae6fd',
          trackStroke: '#ea580c',
          passTag: 'ATHLETICS'
        };

  // Outer card background & crisp border
  doc.roundedRect(x, y, w, h, 7).fillAndStroke('#ffffff', theme.primary);

  const headerH = 46;

  // Clip decorative sports graphics cleanly inside card body
  doc.save();
  doc.roundedRect(x + 0.5, y + 0.5, w - 1, h - 1, 6.5).clip();

  // Subtle stadium running-track concentric lane arcs in lower-right card body
  doc.save();
  doc.rect(x, y + headerH, w, h - headerH).clip();
  doc.opacity(0.085);
  [68, 78, 88, 98, 108].forEach((r, idx) => {
    doc.strokeColor(idx % 2 === 0 ? theme.trackStroke : theme.primary)
      .lineWidth(1.4)
      .circle(x + w + 8, y + h - 22, r)
      .stroke();
  });
  // Subtle diagonal speed lines behind body
  doc.opacity(0.045);
  doc.strokeColor(theme.primary).lineWidth(3);
  doc.moveTo(x + w - 85, y + h).lineTo(x + w, y + headerH + 25).stroke();
  doc.moveTo(x + w - 65, y + h).lineTo(x + w + 10, y + headerH + 40).stroke();
  doc.restore();

  // Left edge vertical sport track-lane stripe bars below header
  doc.rect(x, y + headerH, 3.5, h - headerH).fill(theme.primary);
  doc.rect(x + 4, y + headerH, 1.5, h - headerH).fill(theme.secondary);
  doc.rect(x + 6, y + headerH, 0.8, h - headerH).fill(theme.highlight);

  // Subtle dimmed NIT Calicut crest watermark in card body
  if (logoPath && fs.existsSync(logoPath)) {
    try {
      doc.save();
      doc.opacity(0.065);
      const wmSize = 112;
      doc.image(logoPath, x + (w - wmSize) / 2 + 4, y + 58, {
        fit: [wmSize, wmSize],
        align: 'center',
        valign: 'center'
      });
      doc.restore();
    } catch (e) {
      // skip watermark on unsupported format
    }
  }

  // Crisp White High-Contrast Header Band + Top Racing Trim + Right Velocity Stripes
  doc.rect(x, y, w, headerH).fill('#ffffff');

  // Top dual-tone sports accent strip with centered lanyard punch notch
  doc.rect(x, y, w, 5).fill(theme.primary);
  doc.rect(x, y + 5, w, 1.5).fill(theme.highlight);
  doc.roundedRect(x + w / 2 - 12, y + 1.5, 24, 2.2, 1.1).fill('#ffffff');

  // Dynamic diagonal athletic racing ribbons on right edge of header (keeps left logo zone pure white)
  doc.polygon(
    [x + w - 42, y + 6.5],
    [x + w, y + 6.5],
    [x + w, y + headerH],
    [x + w - 64, y + headerH]
  ).fill(theme.primary);
  doc.polygon(
    [x + w - 47, y + 6.5],
    [x + w - 42, y + 6.5],
    [x + w - 64, y + headerH],
    [x + w - 69, y + headerH]
  ).fill(theme.secondary);
  doc.polygon(
    [x + w - 50.5, y + 6.5],
    [x + w - 47.5, y + 6.5],
    [x + w - 69.5, y + headerH],
    [x + w - 72.5, y + headerH]
  ).fill(theme.highlight);

  // Sport label rotated/set cleanly in right navy wedge
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(6.5)
    .text(sportLabel.toUpperCase(), x + w - 48, y + 23, { width: 42, align: 'right' });
  doc.fillColor(theme.highlight).font('Helvetica-Bold').fontSize(5.2)
    .text(isOfficial ? 'OFFICIAL' : 'MEET PASS', x + w - 52, y + 32, { width: 46, align: 'right' });

  // Bottom border line of header
  doc.strokeColor('#cbd5e1').lineWidth(0.75).moveTo(x, y + headerH).lineTo(x + w, y + headerH).stroke();

  // Bottom card accent bar
  doc.rect(x, y + h - 3.5, w, 3.5).fill(theme.primary);
  doc.rect(x, y + h - 5, w, 1.5).fill(theme.secondary);

  doc.restore(); // end inner card clip

  // Top-left official NIT Calicut logo box (only renders if actual logoPath exists)
  const hasLogo = Boolean(logoPath && fs.existsSync(logoPath));
  if (hasLogo) {
    try {
      doc.image(logoPath, x + 9, y + 9, {
        fit: [30, 30],
        align: 'center',
        valign: 'center'
      });
    } catch (e) {
      // ignore invalid image
    }
  }

  const headTextX = hasLogo ? x + 43 : x + 12;
  const headTextW = hasLogo ? w - 108 : w - 76;

  doc.fillColor(theme.primary).font('Helvetica-Bold').fontSize(8.5)
    .text('NIT CALICUT', headTextX, y + 9.5, { width: headTextW, align: hasLogo ? 'left' : 'center' });
  doc.fillColor('#1e3a8a').font('Helvetica-Bold').fontSize(7.5)
    .text('AIINIT CALICUT 26-27', headTextX, y + 20, { width: headTextW, align: hasLogo ? 'left' : 'center' });

  // Clean Sport Accreditation Pill (NO "TEMPORARY ID CARD")
  const pillW = Math.min(82, headTextW);
  doc.roundedRect(headTextX, y + 31, pillW, 11, 2.5).fill(theme.primary);
  doc.fillColor(theme.highlight).font('Helvetica-Bold').fontSize(6)
    .text(`${theme.passTag} • ID CARD`, headTextX + 3, y + 33.8, { width: pillW - 6, align: 'center' });

  // Left: Sport-Framed Passport Photo Holder
  const photoX = x + 14;
  const photoY = y + headerH + 10;
  const photoW = 68;
  const photoH = 84;

  doc.rect(photoX - 1.5, photoY - 1.5, photoW + 3, photoH + 3).fillAndStroke('#ffffff', '#cbd5e1');
  doc.rect(photoX, photoY, photoW, photoH).fillAndStroke('#f8fafc', '#94a3b8');
  // Top accent bar on photo frame
  doc.rect(photoX - 1.5, photoY - 1.5, photoW + 3, 2.5).fill(theme.secondary);

  let imageDrawn = false;
  if (record.photo_filename && photosDir) {
    const safeName = path.basename(record.photo_filename);
    const fullPath = path.join(photosDir, safeName);
    if (fs.existsSync(fullPath)) {
      try {
        doc.image(fullPath, photoX + 1, photoY + 2, {
          fit: [photoW - 2, photoH - 3],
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
    const cx = photoX + photoW / 2;
    const cy = photoY + 32;
    doc.circle(cx, cy, 11).fill('#cbd5e1');
    doc.roundedRect(cx - 17, cy + 13, 34, 20, 8).fill('#cbd5e1');
    doc.fillColor('#64748b').font('Helvetica-Bold').fontSize(6.5)
      .text('NO PHOTO', photoX, photoY + photoH - 13, { width: photoW, align: 'center' });
  }

  // Right details column
  const infoX = photoX + photoW + 12;
  const infoW = w - (photoW + 36);
  let infoY = photoY - 1;

  const nameHeading = isOfficial ? 'OFFICIAL NAME' : 'CANDIDATE NAME';
  doc.fillColor(theme.secondary).font('Helvetica-Bold').fontSize(6)
    .text(nameHeading, infoX, infoY);
  infoY += 8;

  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(10.5)
    .text(record.name || 'Unnamed', infoX, infoY, { width: infoW, height: 26, ellipsis: true });
  const nameHeight = doc.heightOfString(record.name || 'Unnamed', { width: infoW, fontSize: 10.5 });
  infoY += Math.min(26, Math.max(14, nameHeight)) + 5;

  doc.fillColor(theme.secondary).font('Helvetica-Bold').fontSize(6)
    .text('INSTITUTE REPRESENTED', infoX, infoY);
  infoY += 8;

  const instLabel = nit?.name || nit?.short_name || '';
  doc.fillColor('#1e293b').font('Helvetica-Bold').fontSize(8)
    .text(instLabel, infoX, infoY, { width: infoW, height: 22, ellipsis: true });
  const instHeight = doc.heightOfString(instLabel, { width: infoW, fontSize: 8 });
  infoY += Math.min(22, Math.max(11, instHeight)) + 5;

  if (cardType === 'athletics' || cardType === 'yoga') {
    doc.fillColor('#475569').font('Helvetica-Bold').fontSize(7.5)
      .text(`Category: ${record.gender === 'M' ? 'Men' : 'Women'}  |  ${nit?.code || ''}`, infoX, infoY, { width: infoW });
  } else {
    doc.fillColor('#475569').font('Helvetica-Bold').fontSize(7.5)
      .text(`Sport: ${sportLabel}  |  ${nit?.code || ''}`, infoX, infoY, { width: infoW });
  }

  // Bottom highlight bar with angled racing split:
  // - Athletics: Bib Number
  // - Yoga: Athlete ID (NO Bib Number!)
  // - Official: Designation MANAGER / STAFF (NO Bib Number!)
  const barX = x + 14;
  const barY = y + h - 55;
  const barW = w - 26;
  const barH = 26;

  doc.save();
  doc.roundedRect(barX, barY, barW, barH, 4.5).clip();
  doc.rect(barX, barY, barW, barH).fill(theme.barBg);

  // Slanted left zone + athletic accent stripe dividing label from credential value
  doc.polygon(
    [barX, barY],
    [barX + 90, barY],
    [barX + 78, barY + barH],
    [barX, barY + barH]
  ).fill(theme.labelBg);
  doc.polygon(
    [barX + 90, barY],
    [barX + 93.5, barY],
    [barX + 81.5, barY + barH],
    [barX + 78, barY + barH]
  ).fill(theme.highlight);
  doc.restore();

  doc.roundedRect(barX, barY, barW, barH, 4.5).strokeColor(theme.barBorder).lineWidth(0.75).stroke();

  if (cardType === 'athletics') {
    doc.fillColor(theme.barLabel).font('Helvetica-Bold').fontSize(6.5)
      .text('BIB NUMBER', barX + 9, barY + 9);

    const bibText = record.chess_number || 'UNASSIGNED';
    doc.fillColor(record.chess_number ? '#fbbf24' : '#fca5a5')
      .font('Helvetica-Bold')
      .fontSize(record.chess_number ? 13 : 9.5)
      .text(bibText, barX + 96, barY + (record.chess_number ? 6 : 8.5), {
        width: barW - 104,
        align: 'right',
        ellipsis: true
      });
  } else if (cardType === 'yoga') {
    doc.fillColor(theme.barLabel).font('Helvetica-Bold').fontSize(6.5)
      .text('ATHLETE ID', barX + 9, barY + 9);
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(10.5)
      .text(record.athlete_id || '—', barX + 96, barY + 7.5, {
        width: barW - 104,
        align: 'right',
        ellipsis: true
      });
  } else {
    doc.fillColor(theme.barLabel).font('Helvetica-Bold').fontSize(6.5)
      .text('DESIGNATION', barX + 9, barY + 9);
    doc.fillColor(isManager ? '#fbbf24' : '#ffffff').font('Helvetica-Bold').fontSize(11)
      .text(isManager ? 'MANAGER' : 'STAFF', barX + 96, barY + 7.5, {
        width: barW - 104,
        align: 'right'
      });
  }

  // Footer verification strip (NO 2026, NO TEMPORARY)
  const footerY = y + h - 24;
  doc.strokeColor('#e2e8f0').lineWidth(0.5).moveTo(x + 14, footerY).lineTo(x + w - 12, footerY).stroke();
  doc.fillColor('#64748b').font('Helvetica-Bold').fontSize(6)
    .text('ALL INDIA INTER NIT MEET  •  OFFICIAL VERIFICATION PASS  •  NIT CALICUT', x + 12, footerY + 6, { width: w - 20, align: 'center' });

  doc.restore();
}

function renderCardSheet({ records, nit, cardType, sportLabel, photosDir, logoPath, singleCard, sheetSubtitle }) {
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

      if (!records || records.length === 0) {
        doc.fontSize(12).fillColor('#475569')
          .text(`No ${sheetSubtitle.toLowerCase()} found for ${nit?.name || 'this institute'}.`, 50, 120, { align: 'center', width: 495 });
        doc.end();
        return;
      }

      if (singleCard && records.length === 1) {
        const cardW = 280;
        const cardH = 225;
        const startX = (595 - cardW) / 2;
        const startY = 90;

        doc.fontSize(11).font('Helvetica-Bold').fillColor('#0f273d')
          .text(`AIINIT CALICUT 26-27 — ${sheetSubtitle}`, 40, 42, { align: 'center', width: 515 });
        doc.fontSize(8.5).font('Helvetica').fillColor('#64748b')
          .text('Print at 100% scale and cut along the card border.', 40, 58, { align: 'center', width: 515 });

        drawUnifiedIdCard(doc, {
          record: records[0],
          nit,
          cardType,
          sportLabel,
          photosDir,
          logoPath,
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

      function drawSheetHeader() {
        doc.fillColor('#0f273d').font('Helvetica-Bold').fontSize(11)
          .text(`AIINIT CALICUT 26-27 — ${sheetSubtitle}`, 35, 28, { width: 525 });
        doc.fillColor('#475569').font('Helvetica').fontSize(8.5)
          .text(`Institute: ${nit.name} (${nit.code})  |  Total Cards: ${records.length}`, 35, 44, { width: 525 });
        doc.strokeColor('#cbd5e1').lineWidth(0.75).moveTo(35, 60).lineTo(560, 60).stroke();
      }

      drawSheetHeader();

      records.forEach((rec, idx) => {
        const posOnPage = idx % 6;
        if (idx > 0 && posOnPage === 0) {
          doc.addPage();
          drawSheetHeader();
        }

        const col = posOnPage % 2;
        const row = Math.floor(posOnPage / 2);
        const x = startX + col * (cardW + colGap);
        const y = startY + row * (cardH + rowGap);

        drawUnifiedIdCard(doc, {
          record: rec,
          nit,
          cardType,
          sportLabel,
          photosDir,
          logoPath,
          x,
          y,
          w: cardW,
          h: cardH
        });
      });

      const pages = doc.bufferedPageRange();
      for (let i = 0; i < pages.count; i++) {
        doc.switchToPage(i);
        doc.fontSize(8).font('Helvetica').fillColor('#64748b')
          .text(`Official ID Cards • ${nit.short_name || nit.name}`, 35, 804);
        doc.text(`Page ${i + 1} of ${pages.count}`, 450, 804, { align: 'right', width: 110 });
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

function generateIdCardsPdf({ nit, participants, photosDir, logoPath, singleCard = false }) {
  return renderCardSheet({
    records: participants,
    nit,
    cardType: 'athletics',
    sportLabel: 'Athletics',
    photosDir,
    logoPath,
    singleCard,
    sheetSubtitle: 'Athletics ID Cards'
  });
}

function generateYogaIdCardsPdf({ nit, participants, photosDir, logoPath, singleCard = false }) {
  return renderCardSheet({
    records: participants,
    nit,
    cardType: 'yoga',
    sportLabel: 'Yoga',
    photosDir,
    logoPath,
    singleCard,
    sheetSubtitle: 'Yoga ID Cards'
  });
}

function generateOfficialIdCardsPdf({ nit, officials, sport = 'athletics', photosDir, logoPath, singleCard = false }) {
  const sportLabel = sport === 'yoga' ? 'Yoga' : 'Athletics';
  return renderCardSheet({
    records: officials,
    nit,
    cardType: 'official',
    sportLabel,
    photosDir,
    logoPath,
    singleCard,
    sheetSubtitle: `${sportLabel} Manager & Staff ID Cards`
  });
}

module.exports = {
  generateEventPdf,
  generateInstitutePdf,
  generateYogaInstitutePdf,
  generateIdCardsPdf,
  generateYogaIdCardsPdf,
  generateOfficialIdCardsPdf
};
