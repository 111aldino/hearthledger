// HearthLedger charts: small hand-rolled SVG builders (no library, no network).
// Each returns an SVG string the views drop into the page.
'use strict';

var HLCharts = {};

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function moneyShort(v) {
  if (Math.abs(v) >= 1000) return '$' + (v / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  return '$' + Math.round(v);
}

// Donut of spending share. items: [{label, value, color}]
HLCharts.donut = function (items, centerLabel, centerValue) {
  var total = 0;
  items.forEach(function (it) { total += it.value; });
  var size = 210, r = 78, cx = size / 2, cy = size / 2, stroke = 30;
  var circ = 2 * Math.PI * r;
  var svg = '<svg viewBox="0 0 ' + size + ' ' + size + '" width="' + size + '" height="' + size + '" role="img" aria-label="Spending by category">';
  if (total <= 0) {
    svg += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="#efe7d8" stroke-width="' + stroke + '"/>';
  } else {
    var offset = 0;
    items.forEach(function (it) {
      var frac = it.value / total;
      var len = frac * circ;
      svg += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + it.color + '" stroke-width="' + stroke + '"' +
        ' stroke-dasharray="' + Math.max(len - 2, 0).toFixed(2) + ' ' + (circ - Math.max(len - 2, 0)).toFixed(2) + '"' +
        ' stroke-dashoffset="' + (-offset).toFixed(2) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')">' +
        '<title>' + esc(it.label) + ': $' + it.value.toFixed(2) + ' (' + Math.round(frac * 100) + '%)</title></circle>';
      offset += len;
    });
  }
  svg += '<text x="' + cx + '" y="' + (cy - 4) + '" text-anchor="middle" font-size="21" font-weight="700" fill="#22302a" font-family="Georgia, serif">' + esc(centerValue) + '</text>';
  svg += '<text x="' + cx + '" y="' + (cy + 16) + '" text-anchor="middle" font-size="11" fill="#6d7a72">' + esc(centerLabel) + '</text>';
  svg += '</svg>';
  return svg;
};

// Six-month trend: income vs spending bars with the amount saved as a line.
// months: [{label, income, expense}]
HLCharts.monthlyTrend = function (months) {
  var w = 560, h = 250, padL = 46, padR = 12, padT = 18, padB = 30;
  var plotW = w - padL - padR, plotH = h - padT - padB;
  var max = 0;
  months.forEach(function (m) { max = Math.max(max, m.income, m.expense); });
  if (max <= 0) max = 1;
  max = Math.ceil(max / 1000) * 1000;
  var n = months.length;
  var slot = plotW / n;
  var barW = Math.min(20, slot / 3);
  var svg = '<svg viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" role="img" aria-label="Income versus spending by month">';

  // gridlines
  for (var g = 0; g <= 4; g++) {
    var gv = (max / 4) * g;
    var gy = padT + plotH - (gv / max) * plotH;
    svg += '<line x1="' + padL + '" y1="' + gy + '" x2="' + (w - padR) + '" y2="' + gy + '" stroke="#e6dccb" stroke-width="1"/>';
    svg += '<text x="' + (padL - 6) + '" y="' + (gy + 4) + '" text-anchor="end" font-size="10.5" fill="#6d7a72">' + moneyShort(gv) + '</text>';
  }

  var points = [];
  months.forEach(function (m, i) {
    var cxSlot = padL + slot * i + slot / 2;
    var ih = (m.income / max) * plotH;
    var eh = (m.expense / max) * plotH;
    var base = padT + plotH;
    svg += '<rect x="' + (cxSlot - barW - 2) + '" y="' + (base - ih) + '" width="' + barW + '" height="' + ih + '" rx="3" fill="#1f4d3a"><title>' + esc(m.label) + ' income $' + m.income.toFixed(2) + '</title></rect>';
    svg += '<rect x="' + (cxSlot + 2) + '" y="' + (base - eh) + '" width="' + barW + '" height="' + eh + '" rx="3" fill="#c96f4a"><title>' + esc(m.label) + ' spending $' + m.expense.toFixed(2) + '</title></rect>';
    svg += '<text x="' + cxSlot + '" y="' + (h - 10) + '" text-anchor="middle" font-size="11" fill="#6d7a72">' + esc(m.label) + '</text>';
    var saved = m.income - m.expense;
    var sy = padT + plotH - (Math.max(saved, 0) / max) * plotH;
    points.push(cxSlot + ',' + sy.toFixed(1));
  });

  svg += '<polyline points="' + points.join(' ') + '" fill="none" stroke="#d9a441" stroke-width="2.5" stroke-linejoin="round"/>';
  months.forEach(function (m, i) {
    var p = points[i].split(',');
    svg += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3.5" fill="#d9a441" stroke="#fff" stroke-width="1.5"><title>' + esc(m.label) + ' saved $' + (m.income - m.expense).toFixed(2) + '</title></circle>';
  });

  // legend
  svg += '<rect x="' + padL + '" y="2" width="10" height="10" rx="2" fill="#1f4d3a"/><text x="' + (padL + 14) + '" y="11" font-size="11" fill="#22302a">Income</text>';
  svg += '<rect x="' + (padL + 74) + '" y="2" width="10" height="10" rx="2" fill="#c96f4a"/><text x="' + (padL + 88) + '" y="11" font-size="11" fill="#22302a">Spending</text>';
  svg += '<line x1="' + (padL + 160) + '" y1="7" x2="' + (padL + 178) + '" y2="7" stroke="#d9a441" stroke-width="2.5"/><text x="' + (padL + 182) + '" y="11" font-size="11" fill="#22302a">Saved</text>';
  svg += '</svg>';
  return svg;
};

// Savings-rate line (percent of income kept each month).
// points: [{label, rate}] rate in percent, may be negative.
HLCharts.savingsRate = function (points) {
  var w = 560, h = 220, padL = 44, padR = 12, padT = 16, padB = 30;
  var plotW = w - padL - padR, plotH = h - padT - padB;
  var max = 10, min = 0;
  points.forEach(function (p) { max = Math.max(max, p.rate); min = Math.min(min, p.rate); });
  max = Math.ceil(max / 10) * 10;
  min = Math.floor(min / 10) * 10;
  var span = max - min || 1;
  function yOf(v) { return padT + plotH - ((v - min) / span) * plotH; }
  var svg = '<svg viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" role="img" aria-label="Savings rate by month">';

  for (var gv = min; gv <= max; gv += 10) {
    var gy = yOf(gv);
    svg += '<line x1="' + padL + '" y1="' + gy + '" x2="' + (w - padR) + '" y2="' + gy + '" stroke="' + (gv === 0 ? '#c9bda3' : '#e6dccb') + '" stroke-width="1"/>';
    svg += '<text x="' + (padL - 6) + '" y="' + (gy + 4) + '" text-anchor="end" font-size="10.5" fill="#6d7a72">' + gv + '%</text>';
  }

  var n = points.length;
  var coords = points.map(function (p, i) {
    var x = padL + (n === 1 ? plotW / 2 : (plotW / (n - 1)) * i);
    return { x: x, y: yOf(p.rate), rate: p.rate, label: p.label };
  });
  var line = coords.map(function (c) { return c.x.toFixed(1) + ',' + c.y.toFixed(1); }).join(' ');
  svg += '<polyline points="' + line + '" fill="none" stroke="#1f4d3a" stroke-width="2.5" stroke-linejoin="round"/>';
  coords.forEach(function (c) {
    svg += '<circle cx="' + c.x + '" cy="' + c.y + '" r="3.5" fill="#1f4d3a" stroke="#fff" stroke-width="1.5"><title>' + esc(c.label) + ': ' + c.rate.toFixed(1) + '% saved</title></circle>';
    svg += '<text x="' + c.x + '" y="' + (h - 10) + '" text-anchor="middle" font-size="11" fill="#6d7a72">' + esc(c.label) + '</text>';
    svg += '<text x="' + c.x + '" y="' + (c.y - 9) + '" text-anchor="middle" font-size="11" font-weight="600" fill="#1f4d3a">' + c.rate.toFixed(0) + '%</text>';
  });
  svg += '</svg>';
  return svg;
};
