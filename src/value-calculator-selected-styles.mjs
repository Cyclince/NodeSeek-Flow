import { day } from './value-calculator-core.mjs';
const SANS = '-apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
const MONO = 'ui-monospace,"SF Mono",Menlo,Monaco,Consolas,"PingFang SC",monospace';
const SERIF = '"Songti SC","STSong","Noto Serif SC",Georgia,"Times New Roman",serif';

const METHOD_NAMES = { original: '原邮', email: '改邮', push: 'PUSH', exchange: '交易所', root: 'ROOT', other: '其他' };

const fmt = v => (v == null || v === '' || !Number.isFinite(Number(v))
  ? '—'
  : Number(v).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const cny = v => (v == null ? '—' : `¥ ${fmt(v)}`);
const fmtDate = v => (Number.isFinite(day(v)) ? v : '—');
const methodText = v => METHOD_NAMES[v.method] || '—';

function normalizeModel(v, r) {
  const ready = !!r;
  const res = r ?? {
    days: Number(v.period === 'custom' ? v.days : v.period) || null,
    left: null,
    value: null,
    original: null,
    sale: null,
    premium: null,
    finalPrice: null,
    feeTotal: null,
    daily: null,
  };
  const fees = ready
    ? (res.fees || [])
    : (v.fees || []).filter(f => Number(f.amount) > 0).map(f => ({ ...f, amount: null, value: null }));
  const mediator = v.mediatorEnabled === true || v.mediatorEnabled === 'on';
  const progress = ready && res.days > 0 ? Math.max(0, Math.min(1, res.left / res.days)) : 0;
  const pct = ready && res.days > 0 ? `${(progress * 100).toFixed(1)}%` : '—';
  const meta = [
    ['续费金额', `${fmt(v.price)} ${v.currency} / ${res.days ?? '—'} 天`],
    ['交付方式', methodText(v)],
    ['交易日期', fmtDate(v.trade)],
    ['到期日期', fmtDate(v.expiry)],
  ];
  return { ready, r: res, fees, hasFees: fees.length > 0, mediator, progress, pct, meta };
}

function makeCtx(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d');

  const fitText = (value, x, y, {
    size = 26, color = '#1e293b', weight = 400, max = width - 112, align = 'left', family = SANS, minSize = 13,
  } = {}) => {
    c.save();
    c.textAlign = align;
    c.fillStyle = color;
    let chosen = size;
    c.font = `${weight} ${chosen}px ${family}`;
    const str = String(value);
    while (c.measureText(str).width > max && chosen > minSize) {
      chosen -= 1;
      c.font = `${weight} ${chosen}px ${family}`;
    }
    c.fillText(str, x, y);
    const measured = c.measureText(str).width;
    c.restore();
    return measured;
  };

  const rect = (x, y, w, h, fill, radius = 0, stroke = null, lineWidth = 1) => {
    c.save();
    c.beginPath();
    c.roundRect(x, y, w, h, radius);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = lineWidth;
      c.stroke();
    }
    c.restore();
  };

  const line = (x1, y1, x2, y2, color, widthPx = 1, dash = []) => {
    c.save();
    c.strokeStyle = color;
    c.lineWidth = widthPx;
    c.setLineDash(dash);
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
    c.restore();
  };

  const pill = (text, x, y, {
    size = 20, weight = 500, color = '#334155', fill = '#eef2f7', stroke = null,
    padX = 16, h = 36, radius = 999, align = 'left', family = SANS,
  } = {}) => {
    c.save();
    c.font = `${weight} ${size}px ${family}`;
    const tw = c.measureText(String(text)).width;
    const w = Math.ceil(tw + padX * 2);
    const left = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    const top = y - h / 2;
    rect(left, top, w, h, fill, radius, stroke, 1);
    c.fillStyle = color;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(text), left + w / 2, y + 1);
    c.restore();
    return { left, width: w };
  };

  const signature = (brand, right, baseline, color = '#64748b', family = SANS) => {
    c.save();
    c.font = `400 20px ${family}`;
    c.fillStyle = color;
    c.textAlign = 'left';
    const prefix = '由';
    const caption = 'NodeSeek Flow 插件生成';
    const pw = c.measureText(prefix).width;
    const cw = c.measureText(caption).width;
    const left = right - pw - 38 - cw;
    c.fillText(prefix, left, baseline);
    if (brand) c.drawImage(brand, left + pw + 6, baseline - 21, 26, 26);
    c.fillText(caption, left + pw + 38, baseline);
    c.restore();
  };

  return { canvas, c, fitText, rect, line, pill, signature };
}

function premiumTint(premium, pos, neg, neutral) {
  if (premium > 0) return pos;
  if (premium < 0) return neg;
  return neutral;
}

function drawEquation(ctx, d, {
  left, right, labelY, valY, subY, hasFees,
  ink, muted, pos, neg, finalColor = ink,
  termSize, finalSize, family = SANS, numFamily = SANS,
  mediatorPill = null,
}) {
  const { r } = d;
  const pColor = premiumTint(r.premium, pos, neg, muted);
  const sign = r.premium < 0 ? '−' : '+';
  const span = right - left;

  if (!hasFees) {
    const valW = Math.floor(span * 0.27);
    const op1X = left + Math.floor(span * 0.305);
    const premX = left + Math.floor(span * 0.35);
    const premW = Math.floor(span * 0.25);
    const eqX = left + Math.floor(span * 0.635);
    const finalW = Math.floor(span * 0.33);

    ctx.fitText('剩余价值', left, labelY, { size: 22, color: muted, family, max: valW });
    ctx.fitText(cny(r.value), left, valY, { size: termSize, color: ink, weight: 600, family: numFamily, max: valW });

    ctx.fitText(sign, op1X, valY - 4, { size: 32, color: pColor, weight: 500, align: 'center', family: numFamily, max: 36 });

    ctx.fitText(r.premium < 0 ? '折价' : '溢价', premX, labelY, { size: 22, color: pColor, family, max: premW });
    ctx.fitText(r.premium == null ? '—' : cny(Math.abs(r.premium)), premX, valY, { size: termSize, color: pColor, weight: 600, family: numFamily, max: premW });

    ctx.fitText('=', eqX, valY - 4, { size: 32, color: muted, weight: 500, align: 'center', family: numFamily, max: 36 });

    ctx.fitText('最终交易金额', right, labelY, { size: 22, color: muted, align: 'right', family, max: finalW });
    ctx.fitText(cny(r.finalPrice), right, valY, { size: finalSize, color: finalColor, weight: 700, align: 'right', family: numFamily, max: finalW });
  } else {
    const valW = Math.floor(span * 0.21);
    const op1X = left + Math.floor(span * 0.23);
    const premX = left + Math.floor(span * 0.26);
    const premW = Math.floor(span * 0.19);
    const op2X = left + Math.floor(span * 0.475);
    const feeX = left + Math.floor(span * 0.505);
    const feeW = Math.floor(span * 0.175);
    const eqX = left + Math.floor(span * 0.705);
    const finalW = Math.floor(span * 0.265);

    ctx.fitText('剩余价值', left, labelY, { size: 21, color: muted, family, max: valW });
    ctx.fitText(cny(r.value), left, valY, { size: termSize - 8, color: ink, weight: 600, family: numFamily, max: valW });

    ctx.fitText(sign, op1X, valY - 4, { size: 28, color: pColor, weight: 500, align: 'center', family: numFamily, max: 32 });

    ctx.fitText(r.premium < 0 ? '折价' : '溢价', premX, labelY, { size: 21, color: pColor, family, max: premW });
    ctx.fitText(r.premium == null ? '—' : cny(Math.abs(r.premium)), premX, valY, { size: termSize - 8, color: pColor, weight: 600, family: numFamily, max: premW });

    ctx.fitText('+', op2X, valY - 4, { size: 28, color: muted, weight: 500, align: 'center', family: numFamily, max: 32 });

    ctx.fitText('其他费用', feeX, labelY, { size: 21, color: muted, family, max: feeW });
    ctx.fitText(cny(r.feeTotal), feeX, valY, { size: termSize - 8, color: ink, weight: 600, family: numFamily, max: feeW });

    ctx.fitText('=', eqX, valY - 4, { size: 28, color: muted, weight: 500, align: 'center', family: numFamily, max: 32 });

    ctx.fitText('最终交易金额', right, labelY, { size: 21, color: muted, align: 'right', family, max: finalW });
    ctx.fitText(cny(r.finalPrice), right, valY, { size: finalSize - 10, color: finalColor, weight: 700, align: 'right', family: numFamily, max: finalW });
  }

  const medLabel = d.mediator ? '含中介费' : '不含中介费';
  if (mediatorPill) {
    ctx.pill(medLabel, right, subY - 6, { ...mediatorPill, align: 'right' });
  } else {
    ctx.fitText(medLabel, right, subY, { size: 20, color: muted, align: 'right', family, max: 360 });
  }
}

function drawObsidian(v, r, rateNotes, brand) {
  const d = normalizeModel(v, r);
  const feeH = d.hasFees ? 48 + d.fees.length * 42 : 0;
  const rateH = Math.max(1, rateNotes.length) * 30;
  const quoteTop = 446 + feeH;
  const footerY = quoteTop + 194;
  const height = footerY + rateH + 94;
  const ctx = makeCtx(1400, height);
  const { c, rect, line, fitText, pill, signature } = ctx;

  const bg = c.createLinearGradient(0, 0, 1400, height);
  bg.addColorStop(0, '#17161a');
  bg.addColorStop(0.45, '#101012');
  bg.addColorStop(1, '#191714');
  rect(0, 0, 1400, height, bg);

  const sheen = c.createRadialGradient(340, 110, 10, 340, 110, 620);
  sheen.addColorStop(0, 'rgba(218,188,125,0.10)');
  sheen.addColorStop(1, 'rgba(218,188,125,0)');
  rect(0, 0, 1400, height, sheen);

  const goldBorder = c.createLinearGradient(0, 0, 1400, height);
  goldBorder.addColorStop(0, '#dfc084');
  goldBorder.addColorStop(0.5, '#6e5a37');
  goldBorder.addColorStop(1, '#dfc084');
  rect(14, 14, 1372, height - 28, null, 18, goldBorder, 2);
  rect(24, 24, 1352, height - 48, null, 13, 'rgba(218,188,125,0.20)', 1);

  const ivory = '#f5f0e6';
  const gold = '#e1c282';
  const muted = '#b5a88f';

  c.save();
  c.fillStyle = gold;
  c.translate(76, 74);
  c.rotate(Math.PI / 4);
  c.fillRect(-7, -7, 14, 14);
  c.restore();
  fitText('VPS 剩余价值', 100, 84, { size: 30, color: ivory, weight: 600, max: 480 });

  const goldRule = c.createLinearGradient(68, 0, 1332, 0);
  goldRule.addColorStop(0, 'rgba(225,194,130,0.45)');
  goldRule.addColorStop(0.5, 'rgba(225,194,130,0.18)');
  goldRule.addColorStop(1, 'rgba(225,194,130,0.45)');
  rect(68, 114, 1264, 1, goldRule);

  fitText('剩余价值 · CNY', 68, 162, { size: 22, color: muted });
  fitText(cny(d.r.value), 64, 246, { size: 82, color: ivory, weight: 600, max: 780 });
  fitText(`${fmt(d.r.original)} ${v.currency}`, 68, 286, { size: 22, color: muted });

  fitText('剩余天数', 1332, 162, { size: 22, color: muted, align: 'right' });
  fitText(`${d.r.left ?? '—'} 天`, 1332, 236, { size: 58, color: gold, weight: 600, align: 'right', max: 360 });
  fitText(`/ ${d.r.days ?? '—'} 天  ·  ${d.pct}`, 1332, 278, { size: 22, color: muted, align: 'right', max: 360 });

  rect(68, 310, 1264, 6, '#26231e', 3);
  if (d.progress > 0) {
    const pGrad = c.createLinearGradient(68, 0, 1332, 0);
    pGrad.addColorStop(0, '#9c7c44');
    pGrad.addColorStop(1, '#f0d79f');
    rect(68, 310, Math.max(8, 1264 * d.progress), 6, pGrad, 3);
  }

  d.meta.forEach(([label, val], i) => {
    const x = 68 + i * 320;
    fitText(label, x, 362, { size: 20, color: muted, max: 290 });
    fitText(val, x, 400, { size: 25, color: ivory, weight: 500, max: 296 });
  });

  if (d.hasFees) {
    rect(68, 430, 1264, 1, 'rgba(225,194,130,0.20)');
    fitText('其他费用', 68, 468, { size: 20, color: muted });
    d.fees.forEach((fee, i) => {
      const y = 468 + i * 42;
      fitText(fee.name || '其他费用', 230, y, { size: 22, color: ivory, max: 440 });
      fitText(`${fmt(fee.amount)} ${fee.currency} · 折合 ${cny(fee.value)}`, 1332, y, { size: 21, color: muted, align: 'right', max: 560 });
    });
  }

  rect(68, quoteTop, 1264, 170, '#18161a', 14, 'rgba(225,194,130,0.34)', 1.2);
  drawEquation(ctx, d, {
    left: 104, right: 1296,
    labelY: quoteTop + 46, valY: quoteTop + 116, subY: quoteTop + 150,
    hasFees: d.hasFees,
    ink: ivory, muted, pos: '#e57373', neg: '#5bc49f', finalColor: '#edd093',
    termSize: 44, finalSize: 68,
    mediatorPill: { size: 17, color: gold, fill: 'rgba(225,194,130,0.10)', stroke: 'rgba(225,194,130,0.28)', h: 28, padX: 12 },
  });

  rect(68, footerY, 1264, 1, 'rgba(225,194,130,0.20)');
  rateNotes.forEach((n, i) => fitText(n, 68, footerY + 38 + i * 30, { size: 18, color: muted, max: 1264 }));
  signature(brand, 1332, footerY + rateH + 50, muted);
  return ctx.canvas;
}

function drawBoarding(v, r, rateNotes, brand) {
  const d = normalizeModel(v, r);
  const feeH = d.hasFees ? 56 + d.fees.length * 42 : 0;
  const rateH = Math.max(1, rateNotes.length) * 30;
  const minBodyH = Math.max(560, 520 + feeH + rateH);
  const height = 24 + 88 + minBodyH + 24;
  const ctx = makeCtx(1400, height);
  const { c, rect, line, fitText, pill, signature } = ctx;

  rect(0, 0, 1400, height, '#e9e4d9');

  const tx = 24;
  const ty = 24;
  const tw = 1352;
  const th = height - 48;
  const splitX = 948;
  const notchR = 16;

  const ticketPath = () => {
    c.beginPath();
    c.moveTo(tx + 18, ty);
    c.lineTo(splitX - notchR, ty);
    c.arc(splitX, ty, notchR, Math.PI, 0, true);
    c.lineTo(tx + tw - 18, ty);
    c.quadraticCurveTo(tx + tw, ty, tx + tw, ty + 18);
    c.lineTo(tx + tw, ty + th - 18);
    c.quadraticCurveTo(tx + tw, ty + th, tx + tw - 18, ty + th);
    c.lineTo(splitX + notchR, ty + th);
    c.arc(splitX, ty + th, notchR, 0, Math.PI, true);
    c.lineTo(tx + 18, ty + th);
    c.quadraticCurveTo(tx, ty + th, tx, ty + th - 18);
    c.lineTo(tx, ty + 18);
    c.quadraticCurveTo(tx, ty, tx + 18, ty);
    c.closePath();
  };

  c.save();
  ticketPath();
  c.fillStyle = '#fcfaf2';
  c.fill();
  c.clip();

  const navy = '#1b365d';
  const cream = '#fcfaf2';
  const ink = '#192638';
  const muted = '#647080';
  const edge = '#d8d0bf';

  rect(tx, ty, tw, 88, navy);

  rect(tx, ty + 88, tw, 4, '#c7a45c');

  fitText('VPS 剩余价值', tx + 44, ty + 54, { size: 30, color: '#ffffff', weight: 700, max: 360 });

  fitText('最终结算', splitX + 36, ty + 54, { size: 24, color: '#ffffff', weight: 600, max: 180 });

  rect(splitX, ty + 92, tx + tw - splitX, th - 92, '#f5f1e4');

  line(splitX, ty + 20, splitX, ty + th - 20, '#c3b9a4', 2, [8, 8]);

  const lx = tx + 44;
  const lr = splitX - 36;

  fitText('剩余价值 · CNY', lx, ty + 148, { size: 21, color: muted, weight: 500 });
  fitText(cny(d.r.value), lx - 4, ty + 228, { size: 74, color: ink, weight: 700, max: 520 });
  fitText(`${fmt(d.r.original)} ${v.currency}`, lx, ty + 266, { size: 22, color: muted });

  fitText('剩余天数', lr, ty + 148, { size: 21, color: muted, weight: 500, align: 'right' });
  fitText(`${d.r.left ?? '—'} / ${d.r.days ?? '—'} 天`, lr, ty + 218, { size: 42, color: navy, weight: 700, align: 'right', max: 310 });
  fitText(`剩余比例 ${d.pct}`, lr, ty + 258, { size: 20, color: muted, align: 'right', max: 260 });

  const barW = lr - lx;
  rect(lx, ty + 286, barW, 8, '#e6dfd0', 4);
  if (d.progress > 0) {
    const fillW = Math.max(8, barW * d.progress);
    rect(lx, ty + 286, fillW, 8, navy, 4);
    rect(lx + fillW - 7, ty + 283, 14, 14, '#b84038', 7);
  }

  const gridY = ty + 324;
  const col2X = lx + 430;
  const [m0, m1, m2, m3] = d.meta;
  [
    [m0, lx, gridY], [m1, col2X, gridY],
    [m2, lx, gridY + 86], [m3, col2X, gridY + 86],
  ].forEach(([[label, val], x, y]) => {
    fitText(label, x, y + 22, { size: 19, color: muted, max: 390 });
    fitText(val, x, y + 58, { size: 26, color: ink, weight: 600, max: 400 });
  });
  line(lx, gridY + 76, lr, gridY + 76, edge, 1);

  if (d.hasFees) {
    const fy = gridY + 172;
    line(lx, fy - 14, lr, fy - 14, edge, 1.5, [6, 6]);
    fitText('其他费用', lx, fy + 22, { size: 20, color: muted, weight: 500 });
    d.fees.forEach((fee, i) => {
      const y = fy + 58 + i * 42;
      fitText(fee.name || '其他费用', lx, y, { size: 22, color: ink, max: 380 });
      fitText(`${fmt(fee.amount)} ${fee.currency} · 折合 ${cny(fee.value)}`, lr, y, { size: 21, color: muted, align: 'right', max: 440 });
    });
  }

  const leftFootY = ty + th - rateH - 78;
  line(lx, leftFootY, lr, leftFootY, edge, 1);
  rateNotes.forEach((n, i) => fitText(n, lx, leftFootY + 34 + i * 30, { size: 17, color: muted, max: lr - lx }));
  signature(brand, lr, leftFootY + rateH + 42, muted);

  const sx = splitX + 36;
  const sr = tx + tw - 36;
  const sw = sr - sx;

  fitText('最终交易金额', sx, ty + 148, { size: 21, color: muted, weight: 500 });
  fitText(cny(d.r.finalPrice), sx, ty + 222, { size: 58, color: navy, weight: 700, max: sw });
  pill(d.mediator ? '含中介费' : '不含中介费', sx, ty + 258, {
    size: 17, color: navy, fill: '#e6ebf3', stroke: '#cad5e6', h: 30, padX: 14, align: 'left',
  });

  line(sx, ty + 294, sr, ty + 294, edge, 1.5, [6, 6]);

  const pColor = premiumTint(d.r.premium, '#b84038', '#1f6e58', muted);
  const items = [
    ['剩余价值', cny(d.r.value), ink],
    [d.r.premium < 0 ? '− 折价' : '+ 溢价', d.r.premium == null ? '—' : cny(Math.abs(d.r.premium)), pColor],
  ];
  if (d.hasFees) items.push(['+ 其他费用', cny(d.r.feeTotal), ink]);

  items.forEach(([lbl, val, col], i) => {
    const y = ty + 336 + i * 44;
    fitText(lbl, sx, y, { size: 20, color: col === ink ? muted : col, max: 140 });
    fitText(val, sr, y, { size: 23, color: col, weight: 600, align: 'right', max: 210 });
  });

  const bcBottom = ty + th - 30;
  const bcTop = bcBottom - 70;
  line(sx, bcTop - 16, sr, bcTop - 16, edge, 1);
  const pattern = [3, 2, 6, 2, 2, 4, 2, 5, 3, 2, 7, 2, 3, 2, 2, 5, 3, 4, 2, 6, 2, 3, 2, 5, 2, 4, 3, 2, 6, 2, 3, 2, 4, 3, 5, 2, 3];
  const totalUnits = pattern.reduce((sum, n) => sum + n, 0);
  const scale = sw / totalUnits;
  let bx = sx;
  for (let i = 0; i < pattern.length; i++) {
    const w = pattern[i] * scale;
    if (i % 2 === 0) rect(bx, bcTop, w, 44, '#24344c');
    bx += w;
  }
  fitText(`交易凭条 · ${fmtDate(v.trade)}`, (sx + sr) / 2, bcBottom, {
    size: 14, color: muted, family: MONO, align: 'center', max: sw,
  });

  c.restore();

  c.save();
  ticketPath();
  c.strokeStyle = '#c8bfae';
  c.lineWidth = 1.5;
  c.stroke();
  c.restore();

  return ctx.canvas;
}

function drawAirmail(v, r, rateNotes, brand) {
  const d = normalizeModel(v, r);
  const feeH = d.hasFees ? 50 + d.fees.length * 42 : 0;
  const rateH = Math.max(1, rateNotes.length) * 30;
  const quoteTop = 486 + feeH;
  const footerY = quoteTop + 190;
  const height = footerY + rateH + 124;
  const ctx = makeCtx(1400, height);
  const { c, rect, line, fitText, pill, signature } = ctx;

  rect(0, 0, 1400, height, '#e2dfd7');

  const sx = 28, sy = 28, sw = 1344, sh = height - 56;
  const rHole = 10;
  const step = 34;

  const stampPath = () => {
    c.beginPath();
    c.moveTo(sx, sy);

    const topCount = Math.floor((sw - 40) / step);
    const topStart = sx + (sw - (topCount - 1) * step) / 2;
    for (let i = 0; i < topCount; i++) {
      const cx = topStart + i * step;
      c.lineTo(cx - rHole, sy);
      c.arc(cx, sy, rHole, Math.PI, 0, true);
    }
    c.lineTo(sx + sw, sy);

    const sideCount = Math.floor((sh - 40) / step);
    const sideStart = sy + (sh - (sideCount - 1) * step) / 2;
    for (let i = 0; i < sideCount; i++) {
      const cy = sideStart + i * step;
      c.lineTo(sx + sw, cy - rHole);
      c.arc(sx + sw, cy, rHole, -Math.PI / 2, Math.PI / 2, true);
    }
    c.lineTo(sx + sw, sy + sh);

    for (let i = topCount - 1; i >= 0; i--) {
      const cx = topStart + i * step;
      c.lineTo(cx + rHole, sy + sh);
      c.arc(cx, sy + sh, rHole, 0, Math.PI, true);
    }
    c.lineTo(sx, sy + sh);

    for (let i = sideCount - 1; i >= 0; i--) {
      const cy = sideStart + i * step;
      c.lineTo(sx, cy + rHole);
      c.arc(sx, cy, rHole, Math.PI / 2, -Math.PI / 2, true);
    }
    c.closePath();
  };

  c.save();
  c.shadowColor = 'rgba(30, 35, 45, 0.14)';
  c.shadowBlur = 16;
  c.shadowOffsetY = 5;
  stampPath();
  c.fillStyle = '#fdfaf2';
  c.fill();
  c.restore();

  const bx = sx + 22, by = sy + 22, bw = sw - 44, bh = sh - 44;
  c.save();
  c.beginPath();
  c.roundRect(bx, by, bw, bh, 4);
  c.clip();
  const stripeW = 28;
  for (let x = bx - bh; x < bx + bw + bh; x += stripeW * 2) {
    c.fillStyle = '#c43e3b';
    c.beginPath();
    c.moveTo(x, by); c.lineTo(x + stripeW, by);
    c.lineTo(x + stripeW - bh, by + bh); c.lineTo(x - bh, by + bh);
    c.closePath(); c.fill();

    c.fillStyle = '#254a7a';
    c.beginPath();
    c.moveTo(x + stripeW + 10, by); c.lineTo(x + stripeW * 2 - 4, by);
    c.lineTo(x + stripeW * 2 - 4 - bh, by + bh); c.lineTo(x + stripeW + 10 - bh, by + bh);
    c.closePath(); c.fill();
  }
  c.restore();

  const ix = bx + 13, iy = by + 13, iw = bw - 26, ih = bh - 26;
  rect(ix, iy, iw, ih, '#fdfaf1', 2, '#d9d0be', 1.2);

  const navy = '#1e3f6b';
  const red = '#b93836';
  const ink = '#212b36';
  const muted = '#677483';

  c.save();
  c.strokeStyle = 'rgba(30, 63, 107, 0.20)';
  c.lineWidth = 2;
  for (let k = 0; k < 4; k++) {
    c.beginPath();
    const baseY = iy + 36 + k * 14;
    for (let x = ix + iw - 330; x <= ix + iw - 128; x += 12) {
      const wy = baseY + Math.sin((x - ix) / 14) * 4;
      if (x === ix + iw - 330) c.moveTo(x, wy);
      else c.lineTo(x, wy);
    }
    c.stroke();
  }
  c.translate(ix + iw - 82, iy + 58);
  c.rotate(-0.18);
  c.strokeStyle = 'rgba(30, 63, 107, 0.34)';
  c.fillStyle = 'rgba(30, 63, 107, 0.42)';
  c.lineWidth = 2;
  c.beginPath(); c.arc(0, 0, 38, 0, Math.PI * 2); c.stroke();
  c.lineWidth = 1;
  c.beginPath(); c.arc(0, 0, 30, 0, Math.PI * 2); c.stroke();
  c.font = `700 11px ${MONO}`;
  c.textAlign = 'center';
  c.fillText('交易凭证', 0, -6);
  c.font = `600 10px ${MONO}`;
  c.fillText(fmtDate(v.trade), 0, 11);
  c.restore();

  const padX = ix + 44;
  const padR = ix + iw - 44;
  fitText('VPS 剩余价值', padX, iy + 72, { size: 34, color: navy, weight: 700, family: SERIF, max: 480 });
  line(padX, iy + 108, padR, iy + 108, '#d4cab6', 1.5, [6, 6]);

  fitText('剩余价值 · CNY', padX, iy + 154, { size: 21, color: muted });
  fitText(cny(d.r.value), padX - 4, iy + 236, { size: 80, color: ink, weight: 700, max: 720 });
  fitText(`折合原币 ${fmt(d.r.original)} ${v.currency}`, padX, iy + 276, { size: 22, color: muted });

  fitText('剩余天数', padR, iy + 154, { size: 21, color: muted, align: 'right' });
  fitText(`${d.r.left ?? '—'} / ${d.r.days ?? '—'} 天`, padR, iy + 228, { size: 46, color: navy, weight: 700, align: 'right', max: 380 });

  rect(padR - 350, iy + 258, 350, 10, '#e8e0cf', 5);
  if (d.progress > 0) rect(padR - 350, iy + 258, Math.max(8, 350 * d.progress), 10, navy, 5);
  fitText(`剩余 ${d.pct}`, padR, iy + 292, { size: 18, color: muted, align: 'right', family: MONO });

  line(padX, iy + 314, padR, iy + 314, '#d4cab6', 1.5, [6, 6]);

  const colW = (padR - padX) / 4;
  d.meta.forEach(([label, val], i) => {
    const x = padX + i * colW;
    fitText(label, x, iy + 354, { size: 19, color: muted, max: colW - 20 });
    fitText(val, x, iy + 392, { size: 25, color: ink, weight: 600, max: colW - 20 });
  });

  if (d.hasFees) {
    const fy = iy + 418;
    line(padX, fy, padR, fy, '#d4cab6', 1, [6, 6]);
    fitText('其他费用', padX, fy + 36, { size: 20, color: navy, weight: 600 });
    d.fees.forEach((fee, i) => {
      const y = fy + 36 + i * 42;
      fitText(fee.name || '其他费用', padX + 140, y, { size: 21, color: ink, max: 440 });
      fitText(`${fmt(fee.amount)} ${fee.currency} · 折合 ${cny(fee.value)}`, padR, y, { size: 20, color: muted, align: 'right', max: 540 });
    });
  }

  rect(padX, quoteTop, padR - padX, 166, '#f4efe2', 8, '#cfc4ad', 1.5);
  drawEquation(ctx, d, {
    hasFees: d.hasFees,
    left: padX + 36, right: padR - 36,
    labelY: quoteTop + 44, valY: quoteTop + 114, subY: quoteTop + 146,
    ink, muted, pos: red, neg: '#1f6f54', finalColor: navy,
    termSize: 44, finalSize: 66,
    mediatorPill: { size: 17, color: navy, fill: '#e6ecf5', stroke: '#c4d3e6', h: 28, padX: 12 },
  });

  line(padX, footerY, padR, footerY, '#d9d0be', 1);
  rateNotes.forEach((n, i) => fitText(n, padX, footerY + 34 + i * 30, { size: 17, color: muted, max: padR - padX }));
  signature(brand, padR, footerY + rateH + 46, muted);

  c.save();
  stampPath();
  c.strokeStyle = '#cbc3b2';
  c.lineWidth = 1.4;
  c.stroke();
  c.restore();

  return ctx.canvas;
}


const renderers = {obsidian:drawObsidian, airmail:drawAirmail, boarding:drawBoarding};
export function drawSelectedCard(v,r,notes,brand,style){return renderers[style]?.(v,r,notes,brand) || null;}
