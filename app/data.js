// HearthLedger data layer: categories, household members, the seed ledger
// (six months of realistic example figures, generated relative to today so
// the site always opens on a living month) and local-storage persistence.
'use strict';

var HL = window.HL || (window.HL = {});

HL.STORAGE_KEY = 'hearthledger-v1';

HL.CATEGORIES = [
  { id: 'groceries',    name: 'Groceries',       color: '#4c9a6c', kind: 'expense' },
  { id: 'housing',      name: 'Housing',         color: '#8a6d4f', kind: 'expense' },
  { id: 'utilities',    name: 'Utilities',       color: '#d9a441', kind: 'expense' },
  { id: 'transport',    name: 'Transport',       color: '#5b8db8', kind: 'expense' },
  { id: 'dining',       name: 'Dining out',      color: '#c96f4a', kind: 'expense' },
  { id: 'health',       name: 'Health',          color: '#b23b6b', kind: 'expense' },
  { id: 'kids',         name: 'Kids & school',   color: '#7a6fc0', kind: 'expense' },
  { id: 'entertainment',name: 'Entertainment',   color: '#3aa6a0', kind: 'expense' },
  { id: 'shopping',     name: 'Shopping',        color: '#d97b9f', kind: 'expense' },
  { id: 'subscriptions',name: 'Subscriptions',   color: '#8f9aa3', kind: 'expense' },
  { id: 'pets',         name: 'Pets',            color: '#a3b86b', kind: 'expense' },
  { id: 'other-exp',    name: 'Other spending',  color: '#b0a696', kind: 'expense' },
  { id: 'salary',       name: 'Salary',          color: '#1f4d3a', kind: 'income' },
  { id: 'side-income',  name: 'Side income',     color: '#2e7d5b', kind: 'income' },
  { id: 'other-inc',    name: 'Other income',    color: '#57a773', kind: 'income' }
];

HL.MEMBERS = ['Alex', 'Jordan', 'Household'];

HL.categoryById = function (id) {
  for (var i = 0; i < HL.CATEGORIES.length; i++) {
    if (HL.CATEGORIES[i].id === id) return HL.CATEGORIES[i];
  }
  return { id: id, name: id, color: '#999999', kind: 'expense' };
};

// Small deterministic RNG so the example ledger is stable between visits
// before anything is saved.
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pad2(n) { return (n < 10 ? '0' : '') + n; }

HL.monthKey = function (d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1); };

HL.monthLabel = function (key) {
  var p = key.split('-');
  var names = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  return names[parseInt(p[1], 10) - 1] + ' ' + p[0];
};

HL.shortMonth = function (key) {
  var p = key.split('-');
  var names = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return names[parseInt(p[1], 10) - 1];
};

function isoDate(y, m, d) { return y + '-' + pad2(m + 1) + '-' + pad2(d); }

HL.buildSeed = function () {
  var rnd = mulberry32(20261126);
  var now = new Date();
  var txs = [];
  var n = 0;

  function add(y, m, d, type, category, amount, desc, member, method) {
    var last = new Date(y, m + 1, 0).getDate();
    if (d > last) d = last;
    n += 1;
    txs.push({
      id: 't' + n,
      date: isoDate(y, m, d),
      type: type,
      category: category,
      amount: Math.round(amount * 100) / 100,
      desc: desc,
      member: member || 'Household',
      method: method || 'Card'
    });
  }

  function between(a, b) { return a + rnd() * (b - a); }
  function pick(arr) { return arr[Math.floor(rnd() * arr.length)]; }

  var groceryShops = ['Weekly groceries — Market Basket', 'Groceries — Fresh Mart', 'Big shop — Warehouse Club', 'Groceries — corner store top-up', 'Weekly groceries — Green Grocer'];
  var diningSpots = ['Pizza night with the kids', 'Sushi takeaway', 'Coffee & cake at Maple Café', 'Burger place after football', 'Thai takeaway', 'Brunch with grandparents'];
  var funThings = ['Cinema tickets (4)', 'Board game for family night', 'Streaming rental — movie night', 'Zoo entry for the kids', 'New novel & magazine'];
  var shopThings = ['School shoes for Mia', 'Household bits — storage boxes', 'Winter jackets (sale)', 'Kitchen towels & pans', 'Birthday gift for Grandma'];

  // Six months: five full months behind us plus the current one.
  for (var back = 5; back >= 0; back--) {
    var base = new Date(now.getFullYear(), now.getMonth() - back, 1);
    var y = base.getFullYear(), m = base.getMonth();
    var isCurrent = back === 0;
    var today = now.getDate();
    function day(d) { return isCurrent ? Math.min(d, today) : d; }

    // Income
    add(y, m, day(1), 'income', 'salary', 2850, 'Salary — Alex (Northwind Studio)', 'Alex', 'Bank transfer');
    add(y, m, day(15), 'income', 'salary', 2340, 'Salary — Jordan (City Clinic)', 'Jordan', 'Bank transfer');
    if (rnd() > 0.35) {
      add(y, m, day(20 + Math.floor(rnd() * 6)), 'income', 'side-income', Math.round(between(140, 420)), 'Freelance design work — Alex', 'Alex', 'Bank transfer');
    }
    if (back === 3) add(y, m, day(9), 'income', 'other-inc', 75, 'Sold the old stroller', 'Jordan', 'Cash');

    // Housing & bills
    add(y, m, day(1), 'expense', 'housing', 1450, 'Rent — Maple Street flat', 'Household', 'Direct debit');
    add(y, m, day(12), 'expense', 'utilities', Math.round(between(96, 138) * 100) / 100, 'Electricity bill', 'Household', 'Direct debit');
    add(y, m, day(18), 'expense', 'utilities', Math.round(between(42, 54) * 100) / 100, 'Water bill', 'Household', 'Direct debit');
    add(y, m, day(8), 'expense', 'utilities', 59.99, 'Internet — fibre broadband', 'Household', 'Direct debit');
    add(y, m, day(5), 'expense', 'transport', 132, 'Car insurance (monthly)', 'Household', 'Direct debit');
    add(y, m, day(15), 'expense', 'subscriptions', 27.98, 'Streaming bundle', 'Household', 'Card');
    add(y, m, day(21), 'expense', 'subscriptions', 12.99, 'Music streaming — family plan', 'Alex', 'Card');
    add(y, m, day(3), 'expense', 'health', 39, 'Gym membership — Jordan', 'Jordan', 'Direct debit');

    // Groceries: about one shop a week
    var shops = 4 + Math.floor(rnd() * 2);
    for (var s = 0; s < shops; s++) {
      add(y, m, day(2 + s * 7 + Math.floor(rnd() * 3)), 'expense', 'groceries',
        Math.round(between(78, 168) * 100) / 100, pick(groceryShops), pick(['Alex', 'Jordan']), 'Card');
    }

    // Transport
    add(y, m, day(6), 'expense', 'transport', Math.round(between(44, 68) * 100) / 100, 'Fuel', 'Alex', 'Card');
    add(y, m, day(19), 'expense', 'transport', Math.round(between(40, 64) * 100) / 100, 'Fuel', 'Jordan', 'Card');
    add(y, m, day(2), 'expense', 'transport', 68, 'Monthly transit pass — Jordan', 'Jordan', 'Card');

    // Dining out — deliberately lively this month so the budget warning shows
    var meals = isCurrent ? 6 : 3 + Math.floor(rnd() * 3);
    for (var e = 0; e < meals; e++) {
      add(y, m, day(3 + e * 4 + Math.floor(rnd() * 3)), 'expense', 'dining',
        Math.round(between(18, 64) * 100) / 100, pick(diningSpots), pick(['Alex', 'Jordan', 'Household']), 'Card');
    }

    // Kids, health, fun, shopping, pets
    add(y, m, day(7), 'expense', 'kids', 55, 'School lunches — Mia & Leo', 'Household', 'Card');
    if (rnd() > 0.3) add(y, m, day(16), 'expense', 'kids', Math.round(between(24, 72) * 100) / 100, pick(['Art supplies for school project', 'Football club fees — Leo', 'New school backpack — Mia']), 'Jordan', 'Card');
    add(y, m, day(10), 'expense', 'health', Math.round(between(12, 46) * 100) / 100, 'Pharmacy', pick(['Alex', 'Jordan']), 'Card');
    if (back === 2) add(y, m, day(22), 'expense', 'health', 120, 'Dentist — check-up & clean (Alex)', 'Alex', 'Card');
    var funs = 1 + Math.floor(rnd() * 3);
    for (var f = 0; f < funs; f++) {
      add(y, m, day(5 + f * 9 + Math.floor(rnd() * 4)), 'expense', 'entertainment',
        Math.round(between(14, 48) * 100) / 100, pick(funThings), 'Household', 'Card');
    }
    var buys = 1 + Math.floor(rnd() * 2);
    for (var b = 0; b < buys; b++) {
      add(y, m, day(9 + b * 11 + Math.floor(rnd() * 5)), 'expense', 'shopping',
        Math.round(between(32, 128) * 100) / 100, pick(shopThings), pick(['Alex', 'Jordan']), 'Card');
    }
    add(y, m, day(11), 'expense', 'pets', 38.5, 'Cat food & litter — Biscuit', 'Jordan', 'Card');
    if (back === 4) add(y, m, day(24), 'expense', 'pets', 85, 'Vet visit — Biscuit (vaccinations)', 'Alex', 'Card');
    if (rnd() > 0.5) add(y, m, day(14), 'expense', 'other-exp', Math.round(between(9, 38) * 100) / 100, pick(['Postage & parcels', 'Haircut — Alex', 'Light bulbs & batteries']), pick(['Alex', 'Jordan']), 'Cash');
  }

  txs.sort(function (a, b) { return a.date < b.date ? -1 : 1; });

  // Bills are marked paid for the five finished months, and for the current
  // month too — except Electricity, left unpaid so the overdue warning shows.
  var paidBills = {};
  var billIds = ['b1','b2','b3','b4','b5','b6','b7','b8','b9','b10'];
  for (var pb = 5; pb >= 1; pb--) {
    var pbase = new Date(now.getFullYear(), now.getMonth() - pb, 1);
    var pkey = HL.monthKey(pbase);
    billIds.forEach(function (id) { paidBills[id + ':' + pkey] = true; });
  }
  var curKey = HL.monthKey(now);
  billIds.forEach(function (id) { if (id !== 'b5') paidBills[id + ':' + curKey] = true; });

  return {
    transactions: txs,
    budgets: {
      'groceries': 650, 'housing': 1450, 'utilities': 250, 'transport': 320,
      'dining': 180, 'health': 150, 'kids': 200, 'entertainment': 120,
      'shopping': 200, 'subscriptions': 60, 'pets': 80, 'other-exp': 100
    },
    goals: [
      { id: 'g1', name: 'Emergency fund', target: 6000, saved: 2450, monthly: 300, date: '' },
      { id: 'g2', name: 'Summer holiday by the sea', target: 2400, saved: 860, monthly: 200, date: '' },
      { id: 'g3', name: 'New boiler before winter', target: 1800, saved: 1320, monthly: 150, date: '' },
      { id: 'g4', name: 'Bikes for Mia & Leo', target: 450, saved: 210, monthly: 60, date: '' }
    ],
    bills: [
      { id: 'b1', name: 'Rent — Maple Street flat', amount: 1450, day: 1, category: 'housing', freq: 'monthly' },
      { id: 'b2', name: 'Gym membership — Jordan', amount: 39, day: 3, category: 'health', freq: 'monthly' },
      { id: 'b3', name: 'Car insurance', amount: 132, day: 5, category: 'transport', freq: 'monthly' },
      { id: 'b4', name: 'Internet — fibre broadband', amount: 59.99, day: 8, category: 'utilities', freq: 'monthly' },
      { id: 'b5', name: 'Electricity', amount: 118, day: 12, category: 'utilities', freq: 'monthly' },
      { id: 'b6', name: 'Streaming bundle', amount: 27.98, day: 15, category: 'subscriptions', freq: 'monthly' },
      { id: 'b7', name: 'Water', amount: 47, day: 18, category: 'utilities', freq: 'monthly' },
      { id: 'b8', name: 'Mobile phones (2 lines)', amount: 74, day: 21, category: 'utilities', freq: 'monthly' },
      { id: 'b9', name: 'Home contents insurance', amount: 186, day: 14, category: 'housing', freq: 'quarterly' },
      { id: 'b10', name: 'Car service & MOT', amount: 240, day: 9, category: 'transport', freq: 'yearly' }
    ],
    paidBills: paidBills
  };
};

HL.loadState = function () {
  try {
    var raw = localStorage.getItem(HL.STORAGE_KEY);
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && parsed.transactions && parsed.budgets && parsed.goals && parsed.bills) return parsed;
    }
  } catch (e) { /* fall through to seed */ }
  var seed = HL.buildSeed();
  HL.saveState(seed);
  return seed;
};

HL.saveState = function (state) {
  try { localStorage.setItem(HL.STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* storage full/blocked: keep working in memory */ }
};
