// HearthLedger application: hash-routed views over the ledger in data.js.
// Everything runs locally; state persists in local storage.
'use strict';

var state = HL.loadState();
var selectedMonth = HL.monthKey(new Date());
var txFilter = { q: '', type: 'all', category: 'all', member: 'all' };

var fmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
var fmt0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

function money(v) { return fmt.format(v); }
function money0(v) { return fmt0.format(v); }
function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function $(id) { return document.getElementById(id); }
function uid(prefix) { return prefix + Date.now().toString(36) + Math.floor(Math.random() * 999); }

function save() { HL.saveState(state); }

/* ---------------- ledger maths ---------------- */

function monthKeys() {
  var seen = {};
  state.transactions.forEach(function (t) { seen[t.date.slice(0, 7)] = true; });
  seen[HL.monthKey(new Date())] = true;
  return Object.keys(seen).sort();
}

function monthTx(key) {
  return state.transactions.filter(function (t) { return t.date.slice(0, 7) === key; });
}

function totals(key) {
  var income = 0, expense = 0;
  monthTx(key).forEach(function (t) {
    if (t.type === 'income') income += t.amount; else expense += t.amount;
  });
  var saved = income - expense;
  return { income: income, expense: expense, saved: saved, rate: income > 0 ? (saved / income) * 100 : 0 };
}

function spentByCategory(key) {
  var map = {};
  monthTx(key).forEach(function (t) {
    if (t.type === 'expense') map[t.category] = (map[t.category] || 0) + t.amount;
  });
  return map;
}

function lastSixMonths() {
  var keys = monthKeys();
  return keys.slice(-6).map(function (k) {
    var t = totals(k);
    return { key: k, label: HL.shortMonth(k), income: t.income, expense: t.expense, saved: t.saved, rate: t.rate };
  });
}

function fmtDate(iso) {
  var p = iso.split('-');
  var names = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return parseInt(p[2], 10) + ' ' + names[parseInt(p[1], 10) - 1] + ' ' + p[0];
}

function budgetStatus(spent, limit) {
  if (!limit) return { cls: '', pill: '', label: 'No limit set' };
  var pct = (spent / limit) * 100;
  if (spent > limit) return { cls: 'over', pill: 'over', label: 'Over budget by ' + money0(spent - limit) };
  if (spent === limit) return { cls: '', pill: '', label: 'Exactly on plan' };
  if (pct >= 85) return { cls: 'warn', pill: 'warn', label: 'Close to limit — ' + money0(limit - spent) + ' left' };
  return { cls: '', pill: '', label: money0(limit - spent) + ' left' };
}

function goalEta(goal) {
  var remaining = goal.target - goal.saved;
  if (remaining <= 0) return 'Reached — nicely done!';
  if (!goal.monthly || goal.monthly <= 0) return 'Add a monthly contribution to see an estimate';
  var months = Math.ceil(remaining / goal.monthly);
  var d = new Date();
  d.setMonth(d.getMonth() + months);
  var names = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  return 'At ' + money0(goal.monthly) + '/month you reach it around ' + names[d.getMonth()] + ' ' + d.getFullYear() + ' (' + months + ' month' + (months === 1 ? '' : 's') + ')';
}

function billDueDate(bill, key) {
  var p = key.split('-');
  var y = parseInt(p[0], 10), m = parseInt(p[1], 10) - 1;
  var last = new Date(y, m + 1, 0).getDate();
  return new Date(y, m, Math.min(bill.day, last));
}

function billStatus(bill, key) {
  var paidKey = bill.id + ':' + key;
  if (state.paidBills[paidKey]) return { label: 'Paid', pill: '' };
  var due = billDueDate(bill, key);
  var today = new Date(); today.setHours(0, 0, 0, 0);
  var thisKey = HL.monthKey(today);
  if (key < thisKey) return { label: 'Overdue', pill: 'over' };
  if (key === thisKey && due < today) return { label: 'Overdue', pill: 'over' };
  if (key === thisKey && due.getTime() - today.getTime() <= 7 * 86400000) return { label: 'Due soon', pill: 'warn' };
  return { label: 'Scheduled', pill: 'terra' };
}

/* ---------------- shared chrome ---------------- */

var ROUTES = {
  dashboard:    { title: 'Dashboard',     sub: 'The household money picture for the month.' },
  transactions: { title: 'Transactions',  sub: 'Every pound in and out — add, edit, search and filter.' },
  budgets:      { title: 'Budgets',       sub: 'A monthly limit for each kind of spending, with warnings before you overshoot.' },
  goals:        { title: 'Savings goals', sub: 'What the household is saving towards, and when you get there.' },
  bills:        { title: 'Bills',         sub: 'Recurring bills, due dates and what is already paid.' },
  reports:      { title: 'Reports',       sub: 'Breakdowns, trends and the savings rate over time.' }
};

function currentRoute() {
  var h = (location.hash || '#/').replace(/^#\/?/, '');
  return ROUTES[h] ? h : 'dashboard';
}

function renderChrome() {
  var route = currentRoute();
  $('page-title').textContent = ROUTES[route].title;
  $('page-subtitle').textContent = ROUTES[route].sub + ' Showing ' + HL.monthLabel(selectedMonth) + '.';
  document.querySelectorAll('.nav a').forEach(function (a) {
    a.classList.toggle('active', a.getAttribute('data-route') === route);
  });

  var sel = $('month-select');
  var keys = monthKeys().slice().reverse();
  sel.innerHTML = keys.map(function (k) {
    return '<option value="' + k + '"' + (k === selectedMonth ? ' selected' : '') + '>' + HL.monthLabel(k) + '</option>';
  }).join('');

  var t = totals(selectedMonth);
  $('side-summary').innerHTML =
    '<div class="side-row"><span>Income</span><b>' + money0(t.income) + '</b></div>' +
    '<div class="side-row"><span>Spending</span><b>' + money0(t.expense) + '</b></div>' +
    '<div class="side-row"><span>Saved</span><b>' + money0(t.saved) + '</b></div>' +
    '<div class="side-row"><span>Savings rate</span><b>' + t.rate.toFixed(0) + '%</b></div>';
}

function txRow(t, withActions) {
  var cat = HL.categoryById(t.category);
  var sign = t.type === 'income' ? '+' : '−';
  var cls = t.type === 'income' ? 'pos' : '';
  var actions = withActions
    ? '<td class="row-actions"><button class="btn btn-small" data-edit-tx="' + t.id + '">Edit</button>' +
      '<button class="btn btn-small btn-danger" data-del-tx="' + t.id + '">Delete</button></td>'
    : '';
  return '<tr>' +
    '<td>' + fmtDate(t.date) + '</td>' +
    '<td><span class="cat-dot" style="background:' + cat.color + '"></span>' + esc(t.desc) +
      '<div class="muted" style="font-size:12px">' + esc(cat.name) + ' · ' + esc(t.member) + ' · ' + esc(t.method) + '</div></td>' +
    '<td class="num ' + cls + '">' + sign + money(t.amount) + '</td>' + actions + '</tr>';
}

/* ---------------- views ---------------- */

function viewDashboard() {
  var t = totals(selectedMonth);
  var spent = spentByCategory(selectedMonth);
  var donutItems = Object.keys(spent).map(function (id) {
    var c = HL.categoryById(id);
    return { label: c.name, value: spent[id], color: c.color };
  }).sort(function (a, b) { return b.value - a.value; });

  var alertList = [];
  Object.keys(state.budgets).forEach(function (id) {
    var s = spent[id] || 0, limit = state.budgets[id];
    if (limit && s > limit) {
      alertList.push('<div class="alert over"><strong>' + esc(HL.categoryById(id).name) + ' is over budget</strong> — ' + money(s) + ' spent of a ' + money0(limit) + ' limit (' + money0(s - limit) + ' over). <a href="#/budgets">Review budgets</a></div>');
    } else if (limit && s < limit && s / limit >= 0.85) {
      alertList.push('<div class="alert"><strong>' + esc(HL.categoryById(id).name) + ' is close to its limit</strong> — ' + money0(limit - s) + ' left of ' + money0(limit) + '.</div>');
    }
  });
  var unpaidSoon = state.bills.filter(function (b) {
    var st = billStatus(b, selectedMonth);
    return st.label === 'Due soon' || st.label === 'Overdue';
  });
  unpaidSoon.forEach(function (b) {
    var st = billStatus(b, selectedMonth);
    alertList.push('<div class="alert' + (st.label === 'Overdue' ? ' over' : '') + '"><strong>' + esc(b.name) + '</strong> (' + money(b.amount) + ') is ' + st.label.toLowerCase() + ' — due ' + fmtDate(billDueDate(b, selectedMonth).toISOString().slice(0, 10)) + '. <a href="#/bills">Open bills</a></div>');
  });
  var alerts;
  if (!alertList.length) {
    alerts = '<div class="alert good">All budgets are on track and no bills are pressing. Steady as she goes.</div>';
  } else if (alertList.length > 4) {
    alerts = alertList.slice(0, 4).join('') + '<div class="alert">And ' + (alertList.length - 4) + ' more — see <a href="#/budgets">Budgets</a> and <a href="#/bills">Bills</a>.</div>';
  } else {
    alerts = alertList.join('');
  }

  var recent = monthTx(selectedMonth).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 7);

  var topBudgets = Object.keys(state.budgets).map(function (id) {
    return { id: id, spent: spent[id] || 0, limit: state.budgets[id] };
  }).filter(function (b) { return b.limit > 0; })
    .sort(function (a, b) { return (b.spent / b.limit) - (a.spent / a.limit); }).slice(0, 4);

  var goalMini = state.goals.slice(0, 3).map(function (g) {
    var pct = Math.min(100, Math.round((g.saved / g.target) * 100));
    return '<div class="budget-row"><div class="budget-head"><span class="budget-name">' + esc(g.name) + '</span>' +
      '<span class="budget-figs"><b>' + money0(g.saved) + '</b> of ' + money0(g.target) + ' · ' + pct + '%</span></div>' +
      '<div class="bar"><span style="width:' + pct + '%"></span></div></div>';
  }).join('');

  return '' +
  '<section class="grid grid-4" style="margin-bottom:16px">' +
    '<div class="card stat"><span class="stat-label">Income</span><span class="stat-value pos">' + money0(t.income) + '</span><span class="stat-note">in ' + HL.monthLabel(selectedMonth) + '</span></div>' +
    '<div class="card stat"><span class="stat-label">Spending</span><span class="stat-value">' + money0(t.expense) + '</span><span class="stat-note">across ' + Object.keys(spent).length + ' categories</span></div>' +
    '<div class="card stat"><span class="stat-label">Saved</span><span class="stat-value ' + (t.saved >= 0 ? 'pos' : 'neg') + '">' + money0(t.saved) + '</span><span class="stat-note">' + (t.saved >= 0 ? 'kept back this month' : 'more out than in — check budgets') + '</span></div>' +
    '<div class="card stat"><span class="stat-label">Savings rate</span><span class="stat-value">' + t.rate.toFixed(0) + '%</span><span class="stat-note">of income kept (aim: 20%+)</span></div>' +
  '</section>' +
  alerts +
  '<section class="grid grid-3-2" style="margin-top:16px">' +
    '<div class="card"><h2>Income vs spending — last 6 months</h2><p class="card-sub">Bars show money in and out; the gold line is what stayed saved.</p>' +
      '<div class="chart-wrap">' + HLCharts.monthlyTrend(lastSixMonths()) + '</div></div>' +
    '<div class="card"><h2>Where it went</h2><p class="card-sub">Spending by category, ' + HL.monthLabel(selectedMonth) + '.</p>' +
      '<div class="chart-wrap">' + HLCharts.donut(donutItems, 'total spending', money0(t.expense)) + '</div>' +
      '<ul class="legend">' + donutItems.slice(0, 6).map(function (it) {
        return '<li><span><span class="cat-dot" style="background:' + it.color + '"></span>' + esc(it.label) + '</span><span class="amt">' + money0(it.value) + ' · ' + Math.round((it.value / (t.expense || 1)) * 100) + '%</span></li>';
      }).join('') + '</ul></div>' +
  '</section>' +
  '<section class="grid grid-2" style="margin-top:16px">' +
    '<div class="card"><h2>Recent transactions</h2><p class="card-sub">Latest activity in ' + HL.monthLabel(selectedMonth) + '. <a href="#/transactions">See all</a></p>' +
      (recent.length ? '<table><tbody>' + recent.map(function (x) { return txRow(x, false); }).join('') + '</tbody></table>' : '<p class="empty">Nothing recorded yet this month.</p>') + '</div>' +
    '<div>' +
      '<div class="card" style="margin-bottom:16px"><h2>Budget watch</h2><p class="card-sub">Categories nearest their limit. <a href="#/budgets">All budgets</a></p>' +
        topBudgets.map(function (b) {
          var st = budgetStatus(b.spent, b.limit);
          var pct = Math.min(100, Math.round((b.spent / b.limit) * 100));
          return '<div class="budget-row"><div class="budget-head"><span class="budget-name">' + esc(HL.categoryById(b.id).name) + '</span>' +
            '<span class="budget-figs"><b>' + money0(b.spent) + '</b> / ' + money0(b.limit) + '</span></div>' +
            '<div class="bar ' + st.cls + '"><span style="width:' + pct + '%"></span></div>' +
            '<span class="pill ' + st.pill + '" style="margin-top:6px">' + st.label + '</span></div>';
        }).join('') + '</div>' +
      '<div class="card"><h2>Savings goals</h2><p class="card-sub">Progress so far. <a href="#/goals">All goals</a></p>' + goalMini + '</div>' +
    '</div>' +
  '</section>';
}

function viewTransactions() {
  var cats = HL.CATEGORIES;
  var rows = monthTx(selectedMonth).filter(function (t) {
    if (txFilter.type !== 'all' && t.type !== txFilter.type) return false;
    if (txFilter.category !== 'all' && t.category !== txFilter.category) return false;
    if (txFilter.member !== 'all' && t.member !== txFilter.member) return false;
    if (txFilter.q && (t.desc + ' ' + HL.categoryById(t.category).name).toLowerCase().indexOf(txFilter.q.toLowerCase()) === -1) return false;
    return true;
  }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });

  var inSum = 0, outSum = 0;
  rows.forEach(function (t) { if (t.type === 'income') inSum += t.amount; else outSum += t.amount; });

  return '<section class="card">' +
    '<h2>Transactions — ' + HL.monthLabel(selectedMonth) + '</h2>' +
    '<p class="card-sub">Search, filter, then add or correct anything. Changes save on this device.</p>' +
    '<div class="toolbar">' +
      '<span class="grow"><input type="search" id="tx-search" placeholder="Search descriptions or categories…" value="' + esc(txFilter.q) + '"></span>' +
      '<select id="tx-f-type"><option value="all">All types</option><option value="income"' + (txFilter.type === 'income' ? ' selected' : '') + '>Income</option><option value="expense"' + (txFilter.type === 'expense' ? ' selected' : '') + '>Expenses</option></select>' +
      '<select id="tx-f-cat"><option value="all">All categories</option>' + cats.map(function (c) { return '<option value="' + c.id + '"' + (txFilter.category === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select>' +
      '<select id="tx-f-member"><option value="all">Everyone</option>' + HL.MEMBERS.map(function (m) { return '<option' + (txFilter.member === m ? ' selected' : '') + '>' + esc(m) + '</option>'; }).join('') + '</select>' +
      '<button class="btn btn-primary" id="tx-add">+ Add transaction</button>' +
    '</div>' +
    (rows.length
      ? '<table><thead><tr><th>Date</th><th>Description</th><th class="num">Amount</th><th></th></tr></thead><tbody>' +
        rows.map(function (t) { return txRow(t, true); }).join('') + '</tbody></table>'
      : '<p class="empty">No transactions match. Try clearing the search, or add the first one.</p>') +
    '<p class="muted" style="margin:12px 0 0">Showing ' + rows.length + ' entries · in <strong class="pos">' + money(inSum) + '</strong> · out <strong>' + money(outSum) + '</strong> · net <strong>' + money(inSum - outSum) + '</strong></p>' +
  '</section>';
}

function viewBudgets() {
  var spent = spentByCategory(selectedMonth);
  var expenseCats = HL.CATEGORIES.filter(function (c) { return c.kind === 'expense'; });
  var totalLimit = 0, totalSpent = 0;
  expenseCats.forEach(function (c) { totalLimit += state.budgets[c.id] || 0; totalSpent += spent[c.id] || 0; });

  var rows = expenseCats.map(function (c) {
    var s = spent[c.id] || 0;
    var limit = state.budgets[c.id] || 0;
    var st = budgetStatus(s, limit);
    var pct = limit ? Math.min(100, Math.round((s / limit) * 100)) : 0;
    return '<div class="budget-row">' +
      '<div class="budget-head"><span class="budget-name"><span class="cat-dot" style="background:' + c.color + '"></span>' + esc(c.name) + '</span>' +
      '<span class="budget-figs"><b>' + money(s) + '</b> spent of ' +
      '<input type="number" min="0" step="10" value="' + limit + '" data-budget="' + c.id + '" style="width:96px;padding:4px 8px" aria-label="Monthly limit for ' + esc(c.name) + '"> limit</span></div>' +
      '<div class="bar ' + st.cls + '"><span style="width:' + pct + '%"></span></div>' +
      '<div style="margin-top:6px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="pill ' + st.pill + '">' + st.label + '</span>' +
      '<span class="muted" style="font-size:12.5px">' + (limit ? pct + '% of limit used' : 'Set a limit to track this category') + '</span></div></div>';
  }).join('');

  var over = expenseCats.filter(function (c) { return (spent[c.id] || 0) > (state.budgets[c.id] || 0) && state.budgets[c.id]; });

  return '<section class="card">' +
    '<h2>Category budgets — ' + HL.monthLabel(selectedMonth) + '</h2>' +
    '<p class="card-sub">Type a new monthly limit and it saves straight away. Bars turn amber at 85% and red over the limit.</p>' +
    (over.length ? '<div class="alert over"><strong>' + over.length + ' categor' + (over.length === 1 ? 'y is' : 'ies are') + ' over budget:</strong> ' + over.map(function (c) { return esc(c.name); }).join(', ') + '.</div>' : '<div class="alert good">Every category is within its limit this month.</div>') +
    '<p style="margin:4px 0 8px">Total planned <strong>' + money0(totalLimit) + '</strong> · spent so far <strong>' + money(totalSpent) + '</strong> · ' + money0(Math.max(totalLimit - totalSpent, 0)) + ' of plan remaining.</p>' +
    rows +
  '</section>';
}

function viewGoals() {
  var cards = state.goals.map(function (g) {
    var pct = Math.min(100, Math.round((g.saved / g.target) * 100));
    return '<div class="card goal-card">' +
      '<div class="goal-head"><h3 style="margin:0">' + esc(g.name) + '</h3><span class="pill">' + pct + '% saved</span></div>' +
      '<div class="bar"><span style="width:' + pct + '%"></span></div>' +
      '<p style="margin:0"><strong>' + money0(g.saved) + '</strong> of ' + money0(g.target) + ' · ' + money0(Math.max(g.target - g.saved, 0)) + ' to go</p>' +
      '<p class="goal-eta">' + goalEta(g) + (g.date ? ' · target date ' + fmtDate(g.date) : '') + '</p>' +
      '<div class="contribute"><input type="number" min="1" step="1" placeholder="Add $…" data-contrib="' + g.id + '" aria-label="Contribution to ' + esc(g.name) + '">' +
      '<button class="btn btn-primary btn-small" data-add-goal="' + g.id + '">Add</button></div>' +
      '<div><button class="btn btn-small" data-edit-goal="' + g.id + '">Edit</button> ' +
      '<button class="btn btn-small btn-danger" data-del-goal="' + g.id + '">Delete</button></div>' +
    '</div>';
  }).join('');

  var totalSaved = state.goals.reduce(function (a, g) { return a + g.saved; }, 0);
  var totalTarget = state.goals.reduce(function (a, g) { return a + g.target; }, 0);
  var totalMonthly = state.goals.reduce(function (a, g) { return a + (g.monthly || 0); }, 0);

  return '<section class="card" style="margin-bottom:16px"><h2>Savings goals</h2>' +
    '<p class="card-sub">Together: <strong>' + money0(totalSaved) + '</strong> saved of ' + money0(totalTarget) + ' across ' + state.goals.length + ' goals, with ' + money0(totalMonthly) + ' a month going in.</p>' +
    '<button class="btn btn-primary" id="goal-add">+ Add a goal</button></section>' +
    '<section class="grid grid-2">' + (cards || '<div class="card empty">No goals yet — add the first one above.</div>') + '</section>';
}

function viewBills() {
  var sorted = state.bills.slice().sort(function (a, b) { return a.day - b.day; });
  var monthlyTotal = 0;
  sorted.forEach(function (b) {
    monthlyTotal += b.freq === 'monthly' ? b.amount : b.freq === 'quarterly' ? b.amount / 3 : b.amount / 12;
  });

  var rows = sorted.map(function (b) {
    var st = billStatus(b, selectedMonth);
    var due = billDueDate(b, selectedMonth);
    var paid = !!state.paidBills[b.id + ':' + selectedMonth];
    return '<tr>' +
      '<td><strong>' + esc(b.name) + '</strong><div class="muted" style="font-size:12px">' + esc(HL.categoryById(b.category).name) + ' · ' + b.freq + '</div></td>' +
      '<td>' + fmtDate(due.toISOString().slice(0, 10)) + '</td>' +
      '<td class="num">' + money(b.amount) + '</td>' +
      '<td><span class="pill ' + st.pill + '">' + st.label + '</span></td>' +
      '<td class="row-actions"><button class="btn btn-small" data-toggle-bill="' + b.id + '">' + (paid ? 'Mark unpaid' : 'Mark paid') + '</button>' +
      '<button class="btn btn-small" data-edit-bill="' + b.id + '">Edit</button>' +
      '<button class="btn btn-small btn-danger" data-del-bill="' + b.id + '">Delete</button></td></tr>';
  }).join('');

  return '<section class="card">' +
    '<h2>Recurring bills — ' + HL.monthLabel(selectedMonth) + '</h2>' +
    '<p class="card-sub">The regulars add up to about <strong>' + money0(monthlyTotal) + ' a month</strong> (quarterly and yearly bills spread out). Mark each one paid as it leaves the account.</p>' +
    '<div class="toolbar"><button class="btn btn-primary" id="bill-add">+ Add a bill</button></div>' +
    '<table><thead><tr><th>Bill</th><th>Due</th><th class="num">Amount</th><th>Status</th><th></th></tr></thead><tbody>' + rows + '</tbody></table>' +
  '</section>';
}

function viewReports() {
  var t = totals(selectedMonth);
  var spent = spentByCategory(selectedMonth);
  var breakdown = Object.keys(spent).map(function (id) {
    var c = HL.categoryById(id);
    return { name: c.name, color: c.color, value: spent[id], limit: state.budgets[id] || 0 };
  }).sort(function (a, b) { return b.value - a.value; });

  var six = lastSixMonths();
  var top = monthTx(selectedMonth).filter(function (x) { return x.type === 'expense'; })
    .sort(function (a, b) { return b.amount - a.amount; }).slice(0, 5);

  var byMember = {};
  monthTx(selectedMonth).forEach(function (x) {
    if (x.type !== 'expense') return;
    byMember[x.member] = (byMember[x.member] || 0) + x.amount;
  });

  return '' +
  '<section class="grid grid-2" style="margin-bottom:16px">' +
    '<div class="card"><h2>Savings rate — last 6 months</h2><p class="card-sub">The share of income the household kept. 20% is a healthy rule of thumb.</p>' +
      '<div class="chart-wrap">' + HLCharts.savingsRate(six.map(function (m) { return { label: m.label, rate: m.rate }; })) + '</div></div>' +
    '<div class="card"><h2>Month by month</h2><p class="card-sub">Income, spending and what was saved.</p>' +
      '<table><thead><tr><th>Month</th><th class="num">Income</th><th class="num">Spending</th><th class="num">Saved</th><th class="num">Rate</th></tr></thead><tbody>' +
      six.slice().reverse().map(function (m) {
        return '<tr><td>' + HL.monthLabel(m.key) + '</td><td class="num pos">' + money0(m.income) + '</td><td class="num">' + money0(m.expense) + '</td>' +
          '<td class="num ' + (m.saved >= 0 ? 'pos' : 'neg') + '">' + money0(m.saved) + '</td><td class="num">' + m.rate.toFixed(0) + '%</td></tr>';
      }).join('') + '</tbody></table></div>' +
  '</section>' +
  '<section class="grid grid-2">' +
    '<div class="card"><h2>Category breakdown — ' + HL.monthLabel(selectedMonth) + '</h2><p class="card-sub">Every category against its budget.</p>' +
      '<table><thead><tr><th>Category</th><th class="num">Spent</th><th class="num">Share</th><th class="num">Budget</th></tr></thead><tbody>' +
      breakdown.map(function (b) {
        return '<tr><td><span class="cat-dot" style="background:' + b.color + '"></span>' + esc(b.name) + '</td>' +
          '<td class="num">' + money(b.value) + '</td><td class="num">' + Math.round((b.value / (t.expense || 1)) * 100) + '%</td>' +
          '<td class="num">' + (b.limit ? money0(b.limit) : '—') + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
    '<div>' +
      '<div class="card" style="margin-bottom:16px"><h2>Biggest expenses this month</h2><p class="card-sub">The five largest single outgoings.</p>' +
        (top.length ? '<table><tbody>' + top.map(function (x) { return txRow(x, false); }).join('') + '</tbody></table>' : '<p class="empty">No spending recorded.</p>') + '</div>' +
      '<div class="card"><h2>Who spent what</h2><p class="card-sub">Spending recorded under each household member, ' + HL.monthLabel(selectedMonth) + '.</p>' +
        '<ul class="legend">' + Object.keys(byMember).sort(function (a, b) { return byMember[b] - byMember[a]; }).map(function (m) {
          return '<li><span>' + esc(m) + '</span><span class="amt">' + money(byMember[m]) + ' · ' + Math.round((byMember[m] / (t.expense || 1)) * 100) + '%</span></li>';
        }).join('') + '</ul></div>' +
    '</div>' +
  '</section>';
}

/* ---------------- dialogs ---------------- */

function fillCategorySelect(el, kind) {
  el.innerHTML = HL.CATEGORIES.filter(function (c) { return !kind || c.kind === kind; })
    .map(function (c) { return '<option value="' + c.id + '">' + esc(c.name) + '</option>'; }).join('');
}

function openTxDialog(tx) {
  $('tx-form-title').textContent = tx ? 'Edit transaction' : 'Add transaction';
  $('tx-id').value = tx ? tx.id : '';
  $('tx-type').value = tx ? tx.type : 'expense';
  fillCategorySelect($('tx-category'), $('tx-type').value);
  $('tx-category').value = tx ? tx.category : $('tx-category').value;
  $('tx-amount').value = tx ? tx.amount : '';
  $('tx-date').value = tx ? tx.date : new Date().toISOString().slice(0, 10);
  $('tx-desc').value = tx ? tx.desc : '';
  $('tx-member').innerHTML = HL.MEMBERS.map(function (m) { return '<option' + (tx && tx.member === m ? ' selected' : '') + '>' + esc(m) + '</option>'; }).join('');
  $('tx-method').value = tx ? tx.method : 'Card';
  $('tx-dialog').showModal();
}

function openGoalDialog(goal) {
  $('goal-form-title').textContent = goal ? 'Edit savings goal' : 'Add savings goal';
  $('goal-id').value = goal ? goal.id : '';
  $('goal-name').value = goal ? goal.name : '';
  $('goal-target').value = goal ? goal.target : '';
  $('goal-saved').value = goal ? goal.saved : 0;
  $('goal-monthly').value = goal ? goal.monthly : 100;
  $('goal-date').value = goal ? (goal.date || '') : '';
  $('goal-dialog').showModal();
}

function openBillDialog(bill) {
  $('bill-form-title').textContent = bill ? 'Edit recurring bill' : 'Add recurring bill';
  $('bill-id').value = bill ? bill.id : '';
  $('bill-name').value = bill ? bill.name : '';
  $('bill-amount').value = bill ? bill.amount : '';
  $('bill-day').value = bill ? bill.day : 1;
  fillCategorySelect($('bill-category'), 'expense');
  $('bill-category').value = bill ? bill.category : 'utilities';
  $('bill-freq').value = bill ? bill.freq : 'monthly';
  $('bill-dialog').showModal();
}

/* ---------------- wiring ---------------- */

function render() {
  renderChrome();
  var route = currentRoute();
  var views = { dashboard: viewDashboard, transactions: viewTransactions, budgets: viewBudgets, goals: viewGoals, bills: viewBills, reports: viewReports };
  $('view').innerHTML = views[route]();
  bindView(route);
}

function bindView(route) {
  if (route === 'transactions') {
    var search = $('tx-search');
    search.addEventListener('input', function () { txFilter.q = search.value; render(); var s = $('tx-search'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); });
    $('tx-f-type').addEventListener('change', function (e) { txFilter.type = e.target.value; render(); });
    $('tx-f-cat').addEventListener('change', function (e) { txFilter.category = e.target.value; render(); });
    $('tx-f-member').addEventListener('change', function (e) { txFilter.member = e.target.value; render(); });
    $('tx-add').addEventListener('click', function () { openTxDialog(null); });
  }
  if (route === 'budgets') {
    document.querySelectorAll('[data-budget]').forEach(function (input) {
      input.addEventListener('change', function () {
        var v = parseFloat(input.value);
        state.budgets[input.getAttribute('data-budget')] = isNaN(v) ? 0 : Math.max(0, v);
        save(); render();
      });
    });
  }
  if (route === 'goals') {
    $('goal-add').addEventListener('click', function () { openGoalDialog(null); });
    document.querySelectorAll('[data-add-goal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-add-goal');
        var input = document.querySelector('[data-contrib="' + id + '"]');
        var v = parseFloat(input.value);
        if (isNaN(v) || v <= 0) { input.focus(); return; }
        var g = state.goals.find(function (x) { return x.id === id; });
        if (g) { g.saved = Math.round((g.saved + v) * 100) / 100; save(); render(); }
      });
    });
    document.querySelectorAll('[data-edit-goal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openGoalDialog(state.goals.find(function (x) { return x.id === btn.getAttribute('data-edit-goal'); }));
      });
    });
    document.querySelectorAll('[data-del-goal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.goals = state.goals.filter(function (x) { return x.id !== btn.getAttribute('data-del-goal'); });
        save(); render();
      });
    });
  }
  if (route === 'bills') {
    $('bill-add').addEventListener('click', function () { openBillDialog(null); });
    document.querySelectorAll('[data-toggle-bill]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.getAttribute('data-toggle-bill') + ':' + selectedMonth;
        if (state.paidBills[key]) delete state.paidBills[key]; else state.paidBills[key] = true;
        save(); render();
      });
    });
    document.querySelectorAll('[data-edit-bill]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openBillDialog(state.bills.find(function (x) { return x.id === btn.getAttribute('data-edit-bill'); }));
      });
    });
    document.querySelectorAll('[data-del-bill]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.bills = state.bills.filter(function (x) { return x.id !== btn.getAttribute('data-del-bill'); });
        save(); render();
      });
    });
  }
  // transaction edit/delete buttons appear on the transactions view
  document.querySelectorAll('[data-edit-tx]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      openTxDialog(state.transactions.find(function (x) { return x.id === btn.getAttribute('data-edit-tx'); }));
    });
  });
  document.querySelectorAll('[data-del-tx]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.transactions = state.transactions.filter(function (x) { return x.id !== btn.getAttribute('data-del-tx'); });
      save(); render();
    });
  });
}

function init() {
  $('month-select').addEventListener('change', function (e) { selectedMonth = e.target.value; render(); });
  $('quick-add').addEventListener('click', function () { openTxDialog(null); });

  $('tx-type').addEventListener('change', function (e) { fillCategorySelect($('tx-category'), e.target.value); });
  $('tx-cancel').addEventListener('click', function () { $('tx-dialog').close(); });
  $('tx-form').addEventListener('submit', function () {
    var id = $('tx-id').value;
    var tx = {
      id: id || uid('t'),
      type: $('tx-type').value,
      amount: Math.round(parseFloat($('tx-amount').value) * 100) / 100,
      date: $('tx-date').value,
      category: $('tx-category').value,
      desc: $('tx-desc').value.trim(),
      member: $('tx-member').value,
      method: $('tx-method').value
    };
    if (id) {
      var i = state.transactions.findIndex(function (x) { return x.id === id; });
      if (i >= 0) state.transactions[i] = tx;
    } else {
      state.transactions.push(tx);
    }
    selectedMonth = tx.date.slice(0, 7);
    save(); render();
  });

  $('goal-cancel').addEventListener('click', function () { $('goal-dialog').close(); });
  $('goal-form').addEventListener('submit', function () {
    var id = $('goal-id').value;
    var goal = {
      id: id || uid('g'),
      name: $('goal-name').value.trim(),
      target: parseFloat($('goal-target').value) || 0,
      saved: parseFloat($('goal-saved').value) || 0,
      monthly: parseFloat($('goal-monthly').value) || 0,
      date: $('goal-date').value || ''
    };
    if (id) {
      var i = state.goals.findIndex(function (x) { return x.id === id; });
      if (i >= 0) state.goals[i] = goal;
    } else {
      state.goals.push(goal);
    }
    save(); render();
  });

  $('bill-cancel').addEventListener('click', function () { $('bill-dialog').close(); });
  $('bill-form').addEventListener('submit', function () {
    var id = $('bill-id').value;
    var bill = {
      id: id || uid('b'),
      name: $('bill-name').value.trim(),
      amount: Math.round(parseFloat($('bill-amount').value) * 100) / 100,
      day: Math.min(31, Math.max(1, parseInt($('bill-day').value, 10) || 1)),
      category: $('bill-category').value,
      freq: $('bill-freq').value
    };
    if (id) {
      var i = state.bills.findIndex(function (x) { return x.id === id; });
      if (i >= 0) state.bills[i] = bill;
    } else {
      state.bills.push(bill);
    }
    save(); render();
  });

  window.addEventListener('hashchange', render);
  render();
}

document.addEventListener('DOMContentLoaded', init);
