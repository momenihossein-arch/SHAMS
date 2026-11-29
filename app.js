/* شلم‌نویس — منطق و رابط کاربری برنامه (Vanilla JS، بدون وابستگی) */
'use strict';

/* =====================================================================
 * ۱. ثابت‌ها و منطق امتیاز (توابع خالص — در tests.js هم استفاده می‌شوند)
 * ===================================================================== */

const STORAGE_KEY = 'shelem.v1';
const TARGET = 1600;
/** قرعه‌کشی تیم: حداقل و حداکثر تعداد نفرات */
const RANDOM_MIN = 4;
const RANDOM_MAX = 12;
/** ترتیب چرخش پخش‌کننده: هر نفر → نفر سمت راستِ خودش */
const SEATS = ['bottom', 'right', 'top', 'left'];
const TEAM_OF = { bottom: 0, top: 0, right: 1, left: 1 };
const SEAT_LABEL = { bottom: 'پایین', right: 'راست', top: 'بالا', left: 'چپ' };

function teamOfSeat(seat) {
  return TEAM_OF[seat];
}

/** پخش‌کننده‌ی دست بعد = نفر سمت راست پخش‌کننده‌ی فعلی */
function nextDealer(seat) {
  return SEATS[(SEATS.indexOf(seat) + 1) % SEATS.length];
}

/**
 * نتیجه‌ی یک دست را از روی اعلام و امتیاز تیم اعلام‌کننده حساب می‌کند.
 * @param {{bidder:string, bidType:'normal'|'kafShelem', bid:number|null, bidderTeamPoints:number}} hand
 * @param {object} [seats] برای سازگاری با امضای سند؛ لازم نیست.
 */
// eslint-disable-next-line no-unused-vars
function computeHandResult(hand, seats) {
  const bt = TEAM_OF[hand.bidder];
  const opp = 1 - bt;
  const x = hand.bidderTeamPoints;
  const y = 200 - x;

  if (hand.bidType === 'kafShelem') {
    if (x === 200) {
      return { scoringTeam: bt, points: 1600, outcome: 'kafShelemWin', endsGame: true, gameWinner: bt };
    }
    return { scoringTeam: null, points: 0, outcome: 'kafShelemLose', endsGame: true, gameWinner: opp };
  }

  const B = hand.bid;
  if (x === 200) return { scoringTeam: bt, points: 800, outcome: 'shelem', endsGame: false, gameWinner: null };
  if (x >= B) return { scoringTeam: bt, points: x, outcome: 'made', endsGame: false, gameWinner: null };
  if (y > 100) return { scoringTeam: opp, points: 400, outcome: 'set400', endsGame: false, gameWinner: null };
  return { scoringTeam: opp, points: y + B, outcome: 'set', endsGame: false, gameWinner: null };
}

/**
 * جمع‌ها و برنده را از اول، از روی کل دست‌ها حساب می‌کند.
 * دست‌هایی که بعد از دستِ پایان‌دهنده آمده‌اند در جمع حساب نمی‌شوند.
 */
function computeTotals(game) {
  const totals = [0, 0];
  let winner = null;
  let endIndex = null;
  const results = [];
  game.hands.forEach((hand, i) => {
    const r = computeHandResult(hand, game.seats);
    results.push(r);
    if (winner !== null) return;
    if (r.scoringTeam !== null) totals[r.scoringTeam] += r.points;
    if (r.endsGame) {
      winner = r.gameWinner;
      endIndex = i;
    } else if (r.scoringTeam !== null && totals[r.scoringTeam] >= TARGET) {
      winner = r.scoringTeam;
      endIndex = i;
    }
  });
  const ignoredHands = endIndex === null ? 0 : game.hands.length - endIndex - 1;
  return { totals, winner, endIndex, results, ignoredHands };
}

function isValidBid(n) {
  return Number.isInteger(n) && n >= 100 && n <= 200 && n % 5 === 0;
}
function isValidPoints(n) {
  return Number.isInteger(n) && n >= 0 && n <= 200 && n % 5 === 0;
}

/* =====================================================================
 * ۲. ابزارهای عمومی
 * ===================================================================== */

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

/** نمایش عدد با ارقام فارسی */
function fa(n) {
  return String(n).replace(/\d/g, (d) => FA_DIGITS[d]);
}

/** تبدیل ورودی (ارقام فارسی، عربی یا انگلیسی) به عدد صحیح؛ در صورت نامعتبر بودن null */
function parseNum(str) {
  const s = String(str)
    .trim()
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  if (!/^\d+$/.test(s)) return null;
  return parseInt(s, 10);
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function clone(o) {
  return JSON.parse(JSON.stringify(o));
}

/* =====================================================================
 * ۳. وضعیت و ذخیره‌سازی
 * ===================================================================== */

function defaultState() {
  return { version: 1, currentGame: null, history: [], lastSetup: null, lastRandom: null };
}

function isSeatKey(s) {
  return SEATS.includes(s);
}

function sanitizeHand(h) {
  if (!h || !isSeatKey(h.dealer) || !isSeatKey(h.bidder)) return null;
  const bidType = h.bidType === 'kafShelem' ? 'kafShelem' : 'normal';
  const bid = bidType === 'normal' ? Number(h.bid) : null;
  if (bidType === 'normal' && !isValidBid(bid)) return null;
  const out = { dealer: h.dealer, bidder: h.bidder, bidType, bid };
  if ('bidderTeamPoints' in h) {
    const x = Number(h.bidderTeamPoints);
    if (!isValidPoints(x)) return null;
    out.bidderTeamPoints = x;
  }
  return out;
}

function sanitizeGame(g) {
  if (!g || typeof g !== 'object' || !Array.isArray(g.hands)) return null;
  if (!Array.isArray(g.teams) || g.teams.length !== 2 || !g.seats) return null;
  const game = {
    id: String(g.id || uid()),
    createdAt: Number(g.createdAt) || Date.now(),
    teams: [{ name: String(g.teams[0]?.name ?? '') }, { name: String(g.teams[1]?.name ?? '') }],
    seats: {
      bottom: String(g.seats.bottom ?? ''),
      top: String(g.seats.top ?? ''),
      right: String(g.seats.right ?? ''),
      left: String(g.seats.left ?? ''),
    },
    hands: [],
    pendingHand: null,
    winner: null,
    finishedAt: Number(g.finishedAt) || null,
  };
  for (const h of g.hands) {
    const s = sanitizeHand(h);
    if (!s || !('bidderTeamPoints' in s)) return null;
    game.hands.push(s);
  }
  if (g.pendingHand) {
    const p = sanitizeHand(g.pendingHand);
    if (p) {
      delete p.bidderTeamPoints;
      game.pendingHand = p;
    }
  }
  recomputeGame(game);
  return game;
}

function sanitizeState(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const st = defaultState();
  if (raw.currentGame) {
    st.currentGame = sanitizeGame(raw.currentGame);
    if (!st.currentGame) return null;
  }
  if (raw.history !== undefined && !Array.isArray(raw.history)) return null;
  for (const g of raw.history || []) {
    const s = sanitizeGame(g);
    if (s && s.winner !== null) st.history.push(s);
  }
  if (raw.lastSetup && Array.isArray(raw.lastSetup.teams) && raw.lastSetup.seats) {
    st.lastSetup = { teams: raw.lastSetup.teams.map((t) => ({ name: String(t?.name ?? '') })), seats: { ...raw.lastSetup.seats } };
  }
  if (raw.lastRandom && Array.isArray(raw.lastRandom.names)) {
    const names = raw.lastRandom.names.slice(0, RANDOM_MAX).map((n) => String(n ?? ''));
    const count = Math.min(RANDOM_MAX, Math.max(RANDOM_MIN, Number(raw.lastRandom.count) || RANDOM_MIN));
    st.lastRandom = { count, names };
  }
  return st;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    return sanitizeState(JSON.parse(raw)) || defaultState();
  } catch (e) {
    console.error('loadState', e);
    return defaultState();
  }
}

/** نتیجه‌ی هر دست و برنده‌ی بازی را از نو حساب می‌کند. */
function recomputeGame(game) {
  const t = computeTotals(game);
  game.hands.forEach((h, i) => (h.result = t.results[i]));
  const prevWinner = game.winner;
  game.winner = t.winner;
  if (game.winner === null) game.finishedAt = null;
  else if (!game.finishedAt) game.finishedAt = Date.now();
  return { ...t, justFinished: prevWinner === null && t.winner !== null };
}

/* =====================================================================
 * ۴. رابط کاربری
 * ===================================================================== */

let state;
let app;

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.error('save', e);
    toast('ذخیره‌سازی انجام نشد! حافظه‌ی مرورگر در دسترس نیست.');
  }
}

/** بازی جاری را در تاریخچه به‌روز می‌کند (اگر تمام شده) یا از آن حذف می‌کند (اگر دوباره جاری شده). */
function syncHistory() {
  const g = state.currentGame;
  if (!g) return;
  state.history = state.history.filter((h) => h.id !== g.id);
  if (g.winner !== null) {
    const copy = clone(g);
    copy.pendingHand = null;
    state.history.push(copy);
  }
}

/** بعد از هر تغییر در بازی جاری صدا زده می‌شود. */
function commit() {
  const g = state.currentGame;
  let info = null;
  if (g) {
    info = recomputeGame(g);
    if (g.winner !== null) g.pendingHand = null;
    syncHistory();
  }
  save();
  render();
  return info;
}

const teamName = (game, t) => game.teams[t].name;
const seatName = (game, s) => game.seats[s];
function teamSpan(game, t) {
  return `<span class="tc t${t}">${esc(teamName(game, t))}</span>`;
}
function bidText(h) {
  return h.bidType === 'kafShelem' ? 'کف و شلم' : fa(h.bid);
}

/* ---------- قفل اسکرول و مودال‌ها ---------- */

let scrollLockCount = 0;
function lockScroll() {
  if (scrollLockCount++ === 0) document.body.classList.add('modal-open');
}
function unlockScroll() {
  if (--scrollLockCount <= 0) {
    scrollLockCount = 0;
    document.body.classList.remove('modal-open');
  }
}

let currentSheet = null;

/** یک bottom sheet باز می‌کند. فقط یک sheet در هر لحظه باز است. */
function openSheet({ html, onMount, className = '' }) {
  closeSheet();
  const backdrop = document.createElement('div');
  backdrop.className = 'backdrop';
  const sheet = document.createElement('div');
  sheet.className = 'sheet ' + className;
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.innerHTML = `<div class="sheet-grip" aria-hidden="true"></div>${html}`;
  backdrop.appendChild(sheet);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeSheet();
  });
  document.getElementById('modal-root').appendChild(backdrop);
  lockScroll();
  currentSheet = backdrop;
  requestAnimationFrame(() => backdrop.classList.add('show'));
  sheet.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => closeSheet()));
  if (onMount) onMount(sheet);
  return sheet;
}

function closeSheet() {
  if (!currentSheet) return;
  const el = currentSheet;
  currentSheet = null;
  el.remove();
  unlockScroll();
}

/** مودال تأیید داخل برنامه (به جای confirm مرورگر) */
function confirmDialog({ title, message = '', okText = 'تأیید', cancelText = 'انصراف', danger = false }) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'backdrop confirm-backdrop';
    wrap.innerHTML = `
      <div class="dialog" role="alertdialog" aria-modal="true">
        <h3>${esc(title)}</h3>
        ${message ? `<p>${message}</p>` : ''}
        <div class="dialog-actions">
          <button type="button" class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(okText)}</button>
          <button type="button" class="btn ghost" data-cancel>${esc(cancelText)}</button>
        </div>
      </div>`;
    const done = (v) => {
      wrap.remove();
      unlockScroll();
      resolve(v);
    };
    wrap.querySelector('[data-ok]').addEventListener('click', () => done(true));
    wrap.querySelector('[data-cancel]').addEventListener('click', () => done(false));
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap) done(false);
    });
    document.getElementById('modal-root').appendChild(wrap);
    lockScroll();
    requestAnimationFrame(() => wrap.classList.add('show'));
  });
}

let toastTimer;
function toast(msg) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

/* ---------- اجزای مشترک: میز، stepper، انتخاب اعلام ---------- */

/** میز چهارنفره — همین شکل در راه‌اندازی، مودال اعلام و کارت دست جاری تکرار می‌شود. */
function pickTableHTML(game, selected, marks = {}) {
  const seat = (s) => `
    <button type="button" class="seat seat-${s} t${teamOfSeat(s)} ${selected === s ? 'selected' : ''}" data-seat="${s}" aria-pressed="${selected === s}">
      <span class="seat-name">${esc(seatName(game, s))}</span>
      ${marks[s] ? `<span class="seat-mark">${marks[s]}</span>` : ''}
    </button>`;
  return `<div class="card-table">${SEATS.map(seat).join('')}<div class="felt"></div></div>`;
}

function miniTableHTML(game, dealer, bidder) {
  const seat = (s) => `
    <div class="seat seat-${s} t${teamOfSeat(s)} ${bidder === s ? 'selected' : ''}">
      <span class="seat-name">${esc(seatName(game, s))}</span>
      ${dealer === s ? '<span class="seat-mark">پخش</span>' : ''}
    </div>`;
  return `<div class="card-table mini" aria-hidden="true">${SEATS.map(seat).join('')}<div class="felt"></div></div>`;
}

/**
 * مودال مرحله‌ای: فقط مرحله‌ی جاری باز است؛ مرحله‌های دیگر به‌صورت یک خط خلاصه نمایش داده می‌شوند
 * و با زدن روی آن‌ها دوباره باز می‌شوند.
 * هر مرحله: { title, summary(): string|null, html, mount(body, api), paint?() }
 */
function bindSteps(root, steps, startAt) {
  const holder = root.querySelector('[data-steps]');
  holder.innerHTML = steps
    .map(
      (st, i) => `
      <section class="step" data-i="${i}">
        <button type="button" class="step-head" data-head="${i}">
          <span class="step-title">${st.title}</span>
          <span class="step-sum"></span>
        </button>
        <div class="step-body">${st.html}</div>
      </section>`
    )
    .join('');
  const secs = [...holder.querySelectorAll('.step')];
  let cur = startAt;
  const api = {
    get current() {
      return cur;
    },
    go(i) {
      cur = Math.max(0, Math.min(steps.length - 1, i));
      api.refresh();
    },
    refresh() {
      steps.forEach((st, i) => {
        st.paint?.();
        const sum = st.summary();
        secs[i].classList.toggle('open', i === cur);
        secs[i].classList.toggle('done', sum != null);
        secs[i].querySelector('.step-sum').innerHTML = i === cur ? '' : sum ?? 'انتخاب نشده';
      });
    },
  };
  holder.addEventListener('click', (e) => {
    const h = e.target.closest('[data-head]');
    if (h) api.go(Number(h.dataset.head));
  });
  steps.forEach((st, i) => st.mount(secs[i].querySelector('.step-body'), api));
  api.refresh();
  return api;
}

function seatStep(game, draft, key, title, onChange) {
  const st = {
    title,
    summary: () => (draft[key] ? esc(seatName(game, draft[key])) : null),
    html: '<div data-pick></div>',
    mount(body, api) {
      st.paint = () => {
        const marks = key === 'bidder' && draft.dealer ? { [draft.dealer]: 'پخش' } : {};
        body.querySelector('[data-pick]').innerHTML = pickTableHTML(game, draft[key], marks);
      };
      body.addEventListener('click', (e) => {
        const b = e.target.closest('[data-seat]');
        if (!b) return;
        draft[key] = b.dataset.seat;
        onChange();
        api.go(api.current + 1);
      });
    },
  };
  return st;
}

function bidStep(draft, onChange) {
  return {
    title: '۳. چند خوند؟',
    summary: () => (draft.bidType === 'kafShelem' ? 'کف و شلم' : draft.bid != null ? fa(draft.bid) : null),
    html: bidPickerHTML(),
    mount(body) {
      bindBidPicker(body, draft, onChange);
    },
  };
}

function pointsStep(game, draft, onChange) {
  const st = {
    title: '۴. تیم اعلام‌کننده چند گرفت؟',
    summary: () => (draft.bidderTeamPoints != null ? fa(draft.bidderTeamPoints) : null),
    html: pointsHTML(),
    mount(body) {
      st.paint = bindPoints(body, game, draft, onChange).paint;
    },
  };
  return st;
}

function stepperHTML(key, quick) {
  return `
    <div class="stepper" data-stepper="${key}">
      <div class="stepper-row">
        <button type="button" class="step-btn" data-step="5" aria-label="پنج تا بیشتر"><span dir="ltr">+۵</span></button>
        <input class="step-input" type="text" inputmode="numeric" autocomplete="off" enterkeyhint="done" placeholder="—">
        <button type="button" class="step-btn" data-step="-5" aria-label="پنج تا کمتر"><span dir="ltr">−۵</span></button>
      </div>
      <div class="stepper-err" hidden></div>
      <div class="chips">${quick.map((q) => `<button type="button" class="chip" data-quick="${q}">${fa(q)}</button>`).join('')}</div>
    </div>`;
}

/**
 * @param opts.get / opts.set  خواندن/نوشتن مقدار (null یعنی خالی یا نامعتبر)
 * @param opts.start           مقدار شروع وقتی خالی است و ±۵ زده می‌شود
 */
function bindStepper(root, key, { min, max, get, set, start }) {
  const el = root.querySelector(`[data-stepper="${key}"]`);
  const input = el.querySelector('input');
  const err = el.querySelector('.stepper-err');
  const showErr = (msg) => {
    err.textContent = msg;
    err.hidden = !msg;
    el.classList.toggle('invalid', !!msg);
  };
  const markChips = () => {
    const v = get();
    el.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', Number(c.dataset.quick) === v));
  };
  const api = {
    sync() {
      const v = get();
      input.value = v == null ? '' : fa(v);
      showErr('');
      markChips();
    },
    setDisabled(d) {
      el.classList.toggle('disabled', d);
      el.querySelectorAll('button, input').forEach((b) => (b.disabled = d));
    },
  };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.step) {
      const v = get();
      const nv = v == null ? start() : Math.min(max, Math.max(min, v + Number(b.dataset.step)));
      set(nv);
      api.sync();
    } else if (b.dataset.quick) {
      set(Number(b.dataset.quick));
      api.sync();
    }
  });
  input.addEventListener('input', () => {
    const raw = input.value.trim();
    if (raw === '') {
      set(null);
      showErr('');
    } else {
      const n = parseNum(raw);
      if (n === null || n % 5 !== 0 || n < min || n > max) {
        set(null);
        showErr(`عدد باید بین ${fa(min)} و ${fa(max)} و مضرب ۵ باشد.`);
      } else {
        set(n);
        showErr('');
      }
    }
    markChips();
  });
  input.addEventListener('blur', () => {
    if (get() != null) input.value = fa(get());
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') input.blur();
  });
  api.sync();
  return api;
}

function bidPickerHTML() {
  return `
    ${stepperHTML('bid', [100, 120, 140, 160, 180, 200])}
    <button type="button" class="btn kaf-btn" data-kaf>کف و شلم</button>`;
}

function bindBidPicker(root, draft, onChange) {
  const kafBtn = root.querySelector('[data-kaf]');
  const stepper = bindStepper(root, 'bid', {
    min: 100,
    max: 200,
    get: () => (draft.bidType === 'normal' ? draft.bid : null),
    set: (v) => {
      draft.bidType = 'normal';
      draft.bid = v;
      paint();
      onChange();
    },
    start: () => 100,
  });
  const paint = () => {
    const kaf = draft.bidType === 'kafShelem';
    kafBtn.classList.toggle('active', kaf);
    kafBtn.setAttribute('aria-pressed', String(kaf));
    root.querySelector('[data-stepper="bid"]').classList.toggle('muted', kaf);
  };
  kafBtn.addEventListener('click', () => {
    if (draft.bidType === 'kafShelem') {
      draft.bidType = 'normal';
    } else {
      draft.bidType = 'kafShelem';
      draft.bid = null;
    }
    stepper.sync();
    paint();
    onChange();
  });
  paint();
  return stepper;
}

function pointsHTML() {
  return `
    <div class="field-label" data-points-label></div>
    ${stepperHTML('pts', [0, 50, 100, 150, 200])}
    <div class="opp-line" data-opp-line></div>`;
}

function bindPoints(root, game, draft, onChange) {
  const label = root.querySelector('[data-points-label]');
  const opp = root.querySelector('[data-opp-line]');
  const paint = () => {
    if (!draft.bidder) {
      label.textContent = 'امتیاز تیم اعلام‌کننده';
      opp.innerHTML = '';
      return;
    }
    const bt = teamOfSeat(draft.bidder);
    label.innerHTML = `امتیاز تیم ${teamSpan(game, bt)}`;
    const x = draft.bidderTeamPoints;
    opp.innerHTML = `تیم ${teamSpan(game, 1 - bt)}: <b>${x == null ? '—' : fa(200 - x)}</b> <small>(۲۰۰ − ${x == null ? 'x' : fa(x)})</small>`;
  };
  const stepper = bindStepper(root, 'pts', {
    min: 0,
    max: 200,
    get: () => draft.bidderTeamPoints,
    set: (v) => {
      draft.bidderTeamPoints = v;
      paint();
      onChange();
    },
    start: () => (draft.bidType === 'kafShelem' ? 200 : draft.bid ?? 100),
  });
  paint();
  return { stepper, paint };
}

/** جمله‌ی پیش‌نمایش نتیجه */
function previewHTML(game, h, extra = '') {
  if (!h.bidder || (h.bidType === 'normal' && h.bid == null)) return '<span class="muted-text">اعلام کامل نیست.</span>';
  if (h.bidderTeamPoints == null) return '<span class="muted-text">امتیاز را وارد کن تا نتیجه را ببینی.</span>';
  const r = computeHandResult(h, game.seats);
  const bt = teamOfSeat(h.bidder);
  const opp = 1 - bt;
  const B = teamSpan(game, bt);
  const O = teamSpan(game, opp);
  let txt;
  switch (r.outcome) {
    case 'made':
      txt = `${B} امتیازش را گرفت ← <b dir="ltr">+${fa(r.points)}</b> برای ${B}`;
      break;
    case 'set':
      txt = `${B} نتوانست ← <b dir="ltr">+${fa(r.points)}</b> برای ${O}`;
      break;
    case 'set400':
      txt = `${O} بیشتر از ۱۰۰ گرفت ← <b dir="ltr">+۴۰۰</b> برای ${O}`;
      break;
    case 'shelem':
      txt = `شلم! ← <b dir="ltr">+۸۰۰</b> برای ${B}`;
      break;
    case 'kafShelemWin':
      txt = `کف و شلم موفق ← ${B} برنده‌ی بازی`;
      break;
    case 'kafShelemLose':
      txt = `کف و شلم ناموفق ← ${O} برنده‌ی بازی`;
      break;
  }
  const good = ['made', 'shelem', 'kafShelemWin'].includes(r.outcome);
  return `<span class="pv-icon ${good ? 'ok' : 'bad'}">${good ? '✓' : '✗'}</span><span>${txt}${extra}</span>`;
}

/* ---------- صفحه‌ی راه‌اندازی ---------- */

function renderSetup() {
  const pre = state.lastSetup || { teams: [{ name: '' }, { name: '' }], seats: { bottom: '', top: '', right: '', left: '' } };
  const seatField = (s) => {
    const t = teamOfSeat(s);
    return `
      <label class="seat seat-${s} t${t} setup-seat">
        <span class="seat-team" data-team-label="${t}"></span>
        <input type="text" data-seat-input="${s}" value="${esc(pre.seats[s])}" placeholder="${SEAT_LABEL[s]}" autocomplete="off" enterkeyhint="next" maxlength="20">
      </label>`;
  };
  app.innerHTML = `
    <div class="setup-screen">
      <header class="setup-head">
        <h1>شلم‌نویس</h1>
        <button type="button" class="icon-btn" data-menu aria-label="منو">☰</button>
      </header>
      <section class="team-fields">
        <label class="team-field t0"><span>اسم تیم ۱</span><input type="text" data-team-input="0" value="${esc(pre.teams[0].name)}" autocomplete="off" maxlength="20" placeholder="مثلاً آبی‌ها"></label>
        <label class="team-field t1"><span>اسم تیم ۲</span><input type="text" data-team-input="1" value="${esc(pre.teams[1].name)}" autocomplete="off" maxlength="20" placeholder="مثلاً نارنجی‌ها"></label>
      </section>
      <p class="hint">اسم هر بازیکن را سر جای واقعی‌اش دور میز بنویس. روبه‌رویی‌ها هم‌تیمی‌اند.</p>
      <button type="button" class="btn ghost random-btn" data-random>قرعه‌کشی تیم‌ها از بین چند نفر</button>
      <div class="card-table setup-table">
        ${SEATS.map(seatField).join('')}
        <div class="felt"></div>
      </div>
      <button type="button" class="btn primary big" data-start disabled>شروع بازی</button>
    </div>`;

  const inputs = [...app.querySelectorAll('input')];
  const startBtn = app.querySelector('[data-start]');
  const update = () => {
    for (const t of [0, 1]) {
      const v = app.querySelector(`[data-team-input="${t}"]`).value.trim();
      app.querySelectorAll(`[data-team-label="${t}"]`).forEach((el) => (el.textContent = v || `تیم ${fa(t + 1)}`));
    }
    startBtn.disabled = !inputs.every((i) => i.value.trim());
  };
  inputs.forEach((i, idx) => {
    i.addEventListener('input', update);
    i.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const next = inputs[idx + 1];
        if (next) next.focus();
        else i.blur();
      }
    });
  });
  startBtn.addEventListener('click', () => {
    const teams = [0, 1].map((t) => ({ name: app.querySelector(`[data-team-input="${t}"]`).value.trim() }));
    const seats = {};
    SEATS.forEach((s) => (seats[s] = app.querySelector(`[data-seat-input="${s}"]`).value.trim()));
    startNewGame(teams, seats);
  });
  app.querySelector('[data-menu]').addEventListener('click', openMenu);
  app.querySelector('[data-random]').addEventListener('click', () => openRandomTeams(applyDraw));
  update();

  /** نتیجه‌ی قرعه‌کشی را در فیلدهای میز می‌نویسد. اسم تیم‌ها فقط اگر خالی باشند پر می‌شوند. */
  function applyDraw(draw) {
    const setVal = (sel, v) => {
      const el = app.querySelector(sel);
      if (el) el.value = v;
    };
    SEATS.forEach((s) => setVal(`[data-seat-input="${s}"]`, draw.seats[s]));
    [0, 1].forEach((t) => {
      const el = app.querySelector(`[data-team-input="${t}"]`);
      if (el && !el.value.trim()) {
        const [a, b] = t === 0 ? [draw.seats.bottom, draw.seats.top] : [draw.seats.right, draw.seats.left];
        el.value = `${a} و ${b}`;
      }
    });
    update();
  }
}

function startNewGame(teams, seats, openBid = true) {
  state.lastSetup = { teams: clone(teams), seats: { ...seats } };
  state.currentGame = {
    id: uid(),
    createdAt: Date.now(),
    teams: clone(teams),
    seats: { ...seats },
    hands: [],
    pendingHand: null,
    winner: null,
    finishedAt: null,
  };
  commit();
  if (openBid) openBidModal();
}

/* ---------- جدول روند بازی ---------- */

function handsTableHTML(game, { readonly = false } = {}) {
  const t = computeTotals(game);
  const rows = game.hands
    .map((h, i) => {
      const r = t.results[i];
      const ignored = t.endIndex !== null && i > t.endIndex;
      const cell = (team) =>
        r.scoringTeam === team ? `<span class="pts" dir="ltr">+${fa(r.points)}</span>` : '<span class="dash">—</span>';
      const good = ['made', 'shelem', 'kafShelemWin'].includes(r.outcome);
      const tag =
        r.outcome === 'shelem' ? '<span class="tag shelem">شلم</span>' : r.outcome === 'set400' ? '<span class="tag four">۴۰۰</span>' : '';
      const bt = teamOfSeat(h.bidder);
      return `
        <tr class="${ignored ? 'ignored' : ''} ${readonly ? '' : 'tappable'}" ${readonly ? '' : `data-hand="${i}"`}>
          <td class="tcol t0">${cell(0)}</td>
          <td class="mid">
            <span class="hn">${fa(i + 1)}</span>
            <div class="bid-line">
              <span class="mark ${good ? 'ok' : 'bad'}">${good ? '✓' : '✗'}</span>
              <span>${bidText(h)} <span class="tc t${bt}">(${esc(seatName(game, h.bidder))})</span></span>
              ${tag}
            </div>
            <div class="dealer-line">پخش: ${esc(seatName(game, h.dealer))}</div>
          </td>
          <td class="tcol t1">${cell(1)}</td>
        </tr>`;
    })
    .join('');
  return `
    <table class="hands-table">
      <thead>
        <tr>
          <th class="tcol t0">${esc(teamName(game, 0))}</th>
          <th class="mid">امتیاز خوانده‌شده</th>
          <th class="tcol t1">${esc(teamName(game, 1))}</th>
        </tr>
      </thead>
      <tbody>
        ${rows || `<tr class="empty"><td colspan="3">برای شروع، دکمه‌ی شروع دست رو بزن</td></tr>`}
      </tbody>
      <tfoot>
        <tr>
          <td class="tcol t0">${fa(t.totals[0])}</td>
          <td class="mid">جمع کل</td>
          <td class="tcol t1">${fa(t.totals[1])}</td>
        </tr>
      </tfoot>
    </table>`;
}

/* ---------- صفحه‌ی بازی ---------- */

function renderGame() {
  const g = state.currentGame;
  const t = computeTotals(g);
  const scoreBox = (team) => `
    <div class="score t${team} ${g.winner === team ? 'won' : ''}">
      <div class="score-name">${esc(teamName(g, team))}</div>
      <div class="score-total">${fa(t.totals[team])}</div>
      ${g.winner === team ? '<div class="score-tag">برنده</div>' : ''}
      <div class="bar"><i style="width:${Math.min(100, (t.totals[team] / TARGET) * 100)}%"></i></div>
    </div>`;

  let warning = '';
  if (t.ignoredHands > 0) {
    warning = `<div class="warn">بازی در دست ${fa(t.endIndex + 1)} تمام شده است؛ ${fa(t.ignoredHands)} دست بعد از آن در جمع حساب نمی‌شود. اگر لازم نیست، حذفشان کن.</div>`;
  }

  let action;
  if (g.winner !== null) {
    action = `
      <div class="winner-bar">
        <div>${teamSpan(g, g.winner)} برنده شد</div>
        <div class="winner-actions">
          <button type="button" class="btn primary" data-same>بازی جدید با همین تیم‌ها</button>
          <button type="button" class="btn ghost" data-new>تیم‌های جدید</button>
        </div>
      </div>`;
  } else if (g.pendingHand) {
    const p = g.pendingHand;
    const bt = teamOfSeat(p.bidder);
    action = `
      <div class="pending-card">
        ${miniTableHTML(g, p.dealer, p.bidder)}
        <div class="pending-info">
          <div class="sub">دست ${fa(g.hands.length + 1)}</div>
          <div><span class="tc t${bt}">${esc(seatName(g, p.bidder))}</span> خوند: <b>${bidText(p)}</b></div>
          <div class="sub">پخش: ${esc(seatName(g, p.dealer))}</div>
        </div>
        <button type="button" class="btn small ghost" data-edit-bid>ویرایش اعلام</button>
      </div>
      <button type="button" class="btn primary big" data-enter>وارد کردن امتیازها</button>`;
  } else {
    action = `<button type="button" class="btn primary big" data-deal>شروع دست${g.hands.length ? ` ${fa(g.hands.length + 1)}` : ''}</button>`;
  }

  app.innerHTML = `
    <div class="game-screen">
      <header class="game-head">
        ${scoreBox(0)}
        <button type="button" class="icon-btn menu-btn" data-menu aria-label="منو">☰</button>
        ${scoreBox(1)}
      </header>
      <main class="game-main">
        ${warning}
        ${
          g.hands.length
            ? handsTableHTML(g)
            : `<p class="empty-hint">${g.pendingHand ? 'حالا دکمه‌ی وارد کردن امتیازها رو بزن' : 'برای شروع، دکمه‌ی شروع دست رو بزن'}</p>`
        }
      </main>
      <footer class="action-bar">${action}</footer>
    </div>`;

  app.querySelector('[data-menu]').addEventListener('click', openMenu);
  app.querySelector('[data-deal]')?.addEventListener('click', () => openBidModal());
  app.querySelector('[data-edit-bid]')?.addEventListener('click', () => openBidModal());
  app.querySelector('[data-enter]')?.addEventListener('click', openScoreModal);
  app.querySelector('[data-same]')?.addEventListener('click', newGameSameTeams);
  app.querySelector('[data-new]')?.addEventListener('click', newGameNewTeams);
  app.querySelectorAll('tr[data-hand]').forEach((tr) =>
    tr.addEventListener('click', () => openEditModal(Number(tr.dataset.hand)))
  );
}

function render() {
  if (state.currentGame) renderGame();
  else renderSetup();
}

/* ---------- مودال ۱: اعلام ---------- */

function suggestedDealer(game) {
  const last = game.hands[game.hands.length - 1];
  return last ? nextDealer(last.dealer) : null;
}

function openBidModal() {
  const g = state.currentGame;
  const p = g.pendingHand;
  const draft = p
    ? { dealer: p.dealer, bidder: p.bidder, bidType: p.bidType, bid: p.bid }
    : { dealer: suggestedDealer(g), bidder: null, bidType: 'normal', bid: null };
  const startAt = p ? 2 : draft.dealer ? 1 : 0;

  openSheet({
    html: `
      <h2>${p ? 'ویرایش اعلام' : `اعلام دست ${fa(g.hands.length + 1)}`}</h2>
      <div data-steps></div>
      <div class="sheet-actions">
        <button type="button" class="btn primary" data-ok disabled>تأیید</button>
        <button type="button" class="btn ghost" data-close>انصراف</button>
      </div>
      ${p ? '<button type="button" class="btn text-danger" data-cancel-hand>لغو این دست</button>' : ''}`,
    onMount(sheet) {
      const ok = sheet.querySelector('[data-ok]');
      let steps;
      const update = () => {
        ok.disabled = !(draft.dealer && draft.bidder && (draft.bidType === 'kafShelem' || isValidBid(draft.bid)));
        steps?.refresh();
      };
      steps = bindSteps(
        sheet,
        [
          seatStep(g, draft, 'dealer', '۱. کی کارت‌ها رو پخش می‌کنه؟', update),
          seatStep(g, draft, 'bidder', '۲. کی امتیاز خوند؟', update),
          bidStep(draft, update),
        ],
        startAt
      );
      update();
      ok.addEventListener('click', () => {
        g.pendingHand = {
          dealer: draft.dealer,
          bidder: draft.bidder,
          bidType: draft.bidType,
          bid: draft.bidType === 'normal' ? draft.bid : null,
        };
        closeSheet();
        commit();
        const already = p && p.bidder === draft.bidder && p.bidType === 'normal' && p.bid === EASTER_BID;
        if (!already) maybeEasterEgg(g, g.pendingHand);
      });
      sheet.querySelector('[data-cancel-hand]')?.addEventListener('click', async () => {
        if (await confirmDialog({ title: 'این دست لغو شود؟', message: 'اعلام این دست پاک می‌شود.', okText: 'لغو دست', danger: true })) {
          g.pendingHand = null;
          closeSheet();
          commit();
        }
      });
    },
  });
}

/* ---------- مودال ۲: وارد کردن امتیازها ---------- */

function openScoreModal() {
  const g = state.currentGame;
  const p = g.pendingHand;
  if (!p) return;
  const draft = { ...p, bidderTeamPoints: null };
  const bt = teamOfSeat(p.bidder);

  openSheet({
    html: `
      <h2>وارد کردن امتیازها</h2>
      <div class="summary">اعلام: <span class="tc t${bt}">${esc(seatName(g, p.bidder))}</span> (${teamSpan(g, bt)}) — <b>${bidText(p)}</b></div>
      ${pointsHTML()}
      <div class="preview" data-preview></div>
      <div class="sheet-actions">
        <button type="button" class="btn primary" data-ok disabled>ثبت</button>
        <button type="button" class="btn ghost" data-back>برگشت</button>
      </div>`,
    onMount(sheet) {
      const ok = sheet.querySelector('[data-ok]');
      const pv = sheet.querySelector('[data-preview]');
      const update = () => {
        let extra = '';
        if (draft.bidderTeamPoints != null) {
          const test = { ...g, hands: [...g.hands, { ...draft }] };
          const t = computeTotals(test);
          if (t.winner !== null && t.endIndex === g.hands.length) {
            extra = ` <span class="ends">— پایان بازی!</span>`;
          }
        }
        pv.innerHTML = previewHTML(g, draft, extra);
        ok.disabled = draft.bidderTeamPoints == null;
      };
      bindPoints(sheet, g, draft, update);
      update();
      sheet.querySelector('[data-back]').addEventListener('click', () => {
        closeSheet();
        openBidModal();
      });
      ok.addEventListener('click', () => {
        g.hands.push({
          dealer: p.dealer,
          bidder: p.bidder,
          bidType: p.bidType,
          bid: p.bid,
          bidderTeamPoints: draft.bidderTeamPoints,
        });
        g.pendingHand = null;
        closeSheet();
        const info = commit();
        if (info?.justFinished) showCelebration();
      });
    },
  });
}

/* ---------- ویرایش و حذف دست ---------- */

function openEditModal(index) {
  const g = state.currentGame;
  const h = g.hands[index];
  if (!h) return;
  const draft = {
    dealer: h.dealer,
    bidder: h.bidder,
    bidType: h.bidType,
    bid: h.bid,
    bidderTeamPoints: h.bidderTeamPoints,
  };
  openSheet({
    html: `
      <h2>ویرایش دست ${fa(index + 1)}</h2>
      <div data-steps></div>
      <div class="preview" data-preview></div>
      <div class="sheet-actions">
        <button type="button" class="btn primary" data-ok>ذخیره‌ی تغییرات</button>
        <button type="button" class="btn ghost" data-close>انصراف</button>
      </div>
      <button type="button" class="btn text-danger" data-del>حذف این دست</button>`,
    onMount(sheet) {
      const ok = sheet.querySelector('[data-ok]');
      const pv = sheet.querySelector('[data-preview]');
      let steps;
      const update = () => {
        steps?.refresh();
        pv.innerHTML = previewHTML(g, draft);
        ok.disabled = !(
          draft.dealer &&
          draft.bidder &&
          (draft.bidType === 'kafShelem' || isValidBid(draft.bid)) &&
          isValidPoints(draft.bidderTeamPoints)
        );
      };
      steps = bindSteps(
        sheet,
        [
          seatStep(g, draft, 'dealer', '۱. کی کارت‌ها رو پخش کرد؟', update),
          seatStep(g, draft, 'bidder', '۲. کی امتیاز خوند؟', update),
          bidStep(draft, update),
          pointsStep(g, draft, update),
        ],
        3
      );
      update();
      ok.addEventListener('click', () => {
        g.hands[index] = {
          dealer: draft.dealer,
          bidder: draft.bidder,
          bidType: draft.bidType,
          bid: draft.bidType === 'normal' ? draft.bid : null,
          bidderTeamPoints: draft.bidderTeamPoints,
        };
        closeSheet();
        const info = commit();
        toast('تغییرات ذخیره شد.');
        if (info?.justFinished) showCelebration();
      });
      sheet.querySelector('[data-del]').addEventListener('click', async () => {
        if (
          await confirmDialog({
            title: `دست ${fa(index + 1)} حذف شود؟`,
            message: 'جمع امتیازها از اول حساب می‌شود.',
            okText: 'حذف',
            danger: true,
          })
        ) {
          g.hands.splice(index, 1);
          closeSheet();
          const info = commit();
          toast('دست حذف شد.');
          if (info?.justFinished) showCelebration();
        }
      });
    },
  });
}

async function undoLastHand() {
  const g = state.currentGame;
  if (!g || !g.hands.length) return;
  const n = g.hands.length;
  // اعلام دست فقط وقتی به حالت «در انتظار امتیاز» برمی‌گردد که بعد از حذف، بازی هنوز جاری باشد.
  const restore = !g.pendingHand && computeTotals({ ...g, hands: g.hands.slice(0, -1) }).winner === null;
  const ok = await confirmDialog({
    title: `دست ${fa(n)} برگردانده شود؟`,
    message: restore
      ? 'امتیاز آخرین دست پاک می‌شود و اعلامش دوباره در انتظار ثبت امتیاز قرار می‌گیرد.'
      : 'آخرین دست ثبت‌شده حذف می‌شود.',
    okText: 'برگرداندن',
    danger: true,
  });
  if (!ok) return;
  const h = g.hands.pop();
  if (restore) g.pendingHand = { dealer: h.dealer, bidder: h.bidder, bidType: h.bidType, bid: h.bid };
  closeSheet();
  commit();
  toast('آخرین دست برگردانده شد.');
}

/* ---------- پایان بازی ---------- */

function showCelebration() {
  const g = state.currentGame;
  if (!g || g.winner === null) return;
  const t = computeTotals(g);
  openSheet({
    className: 'celebrate',
    html: `
      <h2>${teamSpan(g, g.winner)} برنده شد</h2>
      <div class="final-scores">
        <div class="t0"><span>${esc(teamName(g, 0))}</span><b>${fa(t.totals[0])}</b></div>
        <div class="t1"><span>${esc(teamName(g, 1))}</span><b>${fa(t.totals[1])}</b></div>
      </div>
      <p class="muted-text">${fa(t.endIndex + 1)} دست بازی شد.</p>
      <div class="sheet-actions vertical">
        <button type="button" class="btn primary" data-same>بازی جدید با همین تیم‌ها</button>
        <button type="button" class="btn ghost" data-new>بازی جدید با تیم‌های جدید</button>
        <button type="button" class="btn ghost" data-close>مشاهده‌ی جدول</button>
      </div>`,
    onMount(sheet) {
      sheet.querySelector('[data-same]').addEventListener('click', newGameSameTeams);
      sheet.querySelector('[data-new]').addEventListener('click', newGameNewTeams);
    },
  });
}

/** آیا بازی جاری داده‌ای دارد که با شروع بازی جدید از بین می‌رود؟ */
function hasUnfinishedData() {
  const g = state.currentGame;
  return !!g && g.winner === null && (g.hands.length > 0 || !!g.pendingHand);
}

async function confirmDiscard() {
  if (!hasUnfinishedData()) return true;
  return confirmDialog({
    title: 'بازی جاری تمام نشده است',
    message: 'با شروع بازی جدید، امتیازهای بازی جاری پاک می‌شود و در تاریخچه نمی‌ماند.',
    okText: 'شروع بازی جدید',
    danger: true,
  });
}

async function newGameSameTeams() {
  const g = state.currentGame;
  const src = g || state.lastSetup;
  if (!src) return newGameNewTeams();
  if (!(await confirmDiscard())) return;
  closeSheet();
  startNewGame(clone(src.teams), { ...src.seats });
}

async function newGameNewTeams() {
  if (!(await confirmDiscard())) return;
  closeSheet();
  state.currentGame = null;
  save();
  render();
  window.scrollTo(0, 0);
}

/* ---------- قرعه‌کشی تیم ---------- */

/** عدد تصادفی یکنواخت در [0, n) — با crypto اگر در دسترس باشد. */
function randInt(n) {
  try {
    const a = new Uint32Array(1);
    const lim = Math.floor(0x100000000 / n) * n;
    do crypto.getRandomValues(a);
    while (a[0] >= lim);
    return a[0] % n;
  } catch (e) {
    return Math.floor(Math.random() * n);
  }
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** از بین اسم‌ها ۴ نفر را تصادفی برمی‌دارد و دو به دو تیم می‌کند. */
function drawTeams(names) {
  const s = shuffle(names);
  return {
    seats: { bottom: s[0], top: s[1], right: s[2], left: s[3] },
    out: s.slice(4),
  };
}

function drawTableHTML(seats) {
  const seat = (s) => `
    <div class="seat seat-${s} t${teamOfSeat(s)}">
      <span class="seat-team">تیم ${fa(teamOfSeat(s) + 1)}</span>
      <span class="seat-name" data-draw-seat="${s}">${esc(seats[s])}</span>
    </div>`;
  return `<div class="card-table draw-table">${SEATS.map(seat).join('')}<div class="felt"></div></div>`;
}

/**
 * مودال قرعه‌کشی: تعداد نفرات ← اسم‌ها ← نتیجه.
 * @param {(draw:{seats:object,out:string[]}) => void} onAccept
 */
function openRandomTeams(onAccept) {
  const prev = state.lastRandom || { count: RANDOM_MIN, names: [] };
  const draft = { count: prev.count, names: prev.names.slice() };

  const namesHTML = () =>
    Array.from({ length: draft.count }, (_, i) => `
      <label class="pool-field">
        <span class="pool-num">${fa(i + 1)}</span>
        <input type="text" data-pool="${i}" value="${esc(draft.names[i] || '')}" placeholder="اسم نفر ${fa(i + 1)}" autocomplete="off" enterkeyhint="next" maxlength="20">
      </label>`).join('');

  openSheet({
    className: 'tall random-sheet',
    html: `
      <h2>قرعه‌کشی تیم‌ها</h2>
      <div data-form>
        <p class="field-label">چند نفرید؟</p>
        <div class="count-row">
          <button type="button" class="step-btn" data-count="1" aria-label="یک نفر بیشتر">+</button>
          <div class="count-val" data-count-val></div>
          <button type="button" class="step-btn" data-count="-1" aria-label="یک نفر کمتر">−</button>
        </div>
        <p class="field-label pool-label">اسم‌ها</p>
        <div class="pool" data-pool-list></div>
        <p class="stepper-err" data-pool-err hidden></p>
        <div class="sheet-actions">
          <button type="button" class="btn ghost" data-close>انصراف</button>
          <button type="button" class="btn primary" data-draw disabled>قرعه‌کشی</button>
        </div>
      </div>
      <div data-result hidden>
        <div data-result-table></div>
        <div class="bench" data-bench></div>
        <div class="sheet-actions">
          <button type="button" class="btn ghost" data-redraw>دوباره قرعه بکش</button>
          <button type="button" class="btn primary" data-accept>همین خوبه</button>
        </div>
        <button type="button" class="btn text-danger back-link" data-back>ویرایش اسم‌ها</button>
      </div>`,
    onMount(sheet) {
      const form = sheet.querySelector('[data-form]');
      const result = sheet.querySelector('[data-result]');
      const list = sheet.querySelector('[data-pool-list]');
      const drawBtn = sheet.querySelector('[data-draw]');
      const err = sheet.querySelector('[data-pool-err]');
      let current = null;

      const persist = () => {
        state.lastRandom = { count: draft.count, names: draft.names.slice(0, RANDOM_MAX) };
        save();
      };
      const validate = () => {
        const names = draft.names.slice(0, draft.count).map((n) => (n || '').trim());
        const filled = names.every(Boolean);
        const dup = filled && new Set(names).size !== names.length;
        err.hidden = !dup;
        err.textContent = dup ? 'دو نفر نمی‌توانند اسم یکسان داشته باشند.' : '';
        drawBtn.disabled = !filled || dup;
        return filled && !dup ? names : null;
      };
      const paintCount = () => {
        sheet.querySelector('[data-count-val]').textContent = `${fa(draft.count)} نفر`;
        sheet.querySelector('[data-count="1"]').disabled = draft.count >= RANDOM_MAX;
        sheet.querySelector('[data-count="-1"]').disabled = draft.count <= RANDOM_MIN;
        list.innerHTML = namesHTML();
        validate();
      };
      list.addEventListener('input', (e) => {
        const i = e.target.dataset.pool;
        if (i == null) return;
        draft.names[Number(i)] = e.target.value;
        validate();
      });
      list.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const inputs = [...list.querySelectorAll('input')];
        const next = inputs[inputs.indexOf(e.target) + 1];
        if (next) next.focus();
        else e.target.blur();
      });
      sheet.querySelectorAll('[data-count]').forEach((b) =>
        b.addEventListener('click', () => {
          draft.count = Math.min(RANDOM_MAX, Math.max(RANDOM_MIN, draft.count + Number(b.dataset.count)));
          paintCount();
          persist();
        })
      );

      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const showDraw = (names) => {
        current = drawTeams(names);
        form.hidden = true;
        result.hidden = false;
        sheet.querySelector('[data-result-table]').innerHTML = drawTableHTML(current.seats);
        const bench = sheet.querySelector('[data-bench]');
        bench.innerHTML = current.out.length
          ? `<span class="bench-title">این بازی بیرون:</span> ${current.out.map((n) => `<span class="bench-chip">${esc(n)}</span>`).join('')}`
          : '';
        const btns = result.querySelectorAll('button');
        if (reduce) return;
        // چند لحظه اسم‌ها روی صندلی‌ها می‌چرخند و بعد روی نتیجه می‌ایستند
        btns.forEach((b) => (b.disabled = true));
        const cells = [...result.querySelectorAll('[data-draw-seat]')];
        const tableEl = result.querySelector('.draw-table');
        tableEl.classList.add('rolling');
        bench.style.visibility = 'hidden';
        let ticks = 0;
        const timer = setInterval(() => {
          cells.forEach((c) => (c.textContent = names[randInt(names.length)]));
          if (++ticks >= 9) {
            clearInterval(timer);
            cells.forEach((c) => (c.textContent = current.seats[c.dataset.drawSeat]));
            tableEl.classList.remove('rolling');
            bench.style.visibility = '';
            btns.forEach((b) => (b.disabled = false));
          }
        }, 70);
      };

      drawBtn.addEventListener('click', () => {
        const names = validate();
        if (!names) return;
        persist();
        showDraw(names);
      });
      sheet.querySelector('[data-redraw]').addEventListener('click', () => {
        const names = validate();
        if (names) showDraw(names);
      });
      sheet.querySelector('[data-back]').addEventListener('click', () => {
        result.hidden = true;
        form.hidden = false;
      });
      sheet.querySelector('[data-accept]').addEventListener('click', () => {
        const d = current;
        closeSheet();
        if (d) {
          onAccept(d);
          toast('حالا هر کس سر جای خودش بنشیند');
        }
      });
      paintCount();
    },
  });
}

/* ---------- انیمیشن «معین ۴۵» ---------- */

const EASTER_NAME = 'معین';
const EASTER_BID = 145;

/** یکسان‌سازی اسم: ی/ک عربی، نیم‌فاصله و فاصله‌های اضافه. */
function normName(s) {
  return String(s || '')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[‌‏‎]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function maybeEasterEgg(game, hand) {
  if (!hand || hand.bidType !== 'normal' || hand.bid !== EASTER_BID) return;
  const name = seatName(game, hand.bidder);
  if (normName(name) !== EASTER_NAME) return;
  playMoein45(name, teamOfSeat(hand.bidder));
}

/** صدای کوتاه ساخته‌شده با Web Audio: یک «بوم» و یک «دینگ» فلزی. */
function easterSound() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const out = ctx.createGain();
    out.gain.value = 0.55;
    out.connect(ctx.destination);
    const boom = (t, f0, f1, dur, vol) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + dur);
    };
    const ding = (t, f, dur, vol) => {
      [1, 2.76, 5.4].forEach((m, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.value = f * m;
        g.gain.setValueAtTime(vol / (i + 1), t);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur / (i + 1));
        o.connect(g).connect(out);
        o.start(t);
        o.stop(t + dur);
      });
    };
    const now = ctx.currentTime + 0.02;
    boom(now + 0.12, 140, 38, 0.5, 0.9);
    boom(now + 0.55, 180, 45, 0.6, 1);
    ding(now + 0.56, 880, 1.2, 0.35);
    setTimeout(() => ctx.close?.(), 2500);
  } catch (e) {
    /* بی‌صدا ادامه بده */
  }
}

function playMoein45(name, team) {
  document.querySelector('.egg')?.remove();
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const el = document.createElement('div');
  el.className = `egg t${team}${reduce ? ' calm' : ''}`;
  el.setAttribute('role', 'alert');

  const rnd = (a, b) => a + Math.random() * (b - a);
  const suits = ['♠', '♥', '♣', '♦'];
  let parts = '';
  if (!reduce) {
    for (let i = 0; i < 26; i++) {
      const ang = rnd(0, Math.PI * 2);
      const dist = rnd(140, 330);
      const suit = suits[i % 4];
      parts += `<span class="egg-card ${suit === '♥' || suit === '♦' ? 'red' : ''}" style="--x:${Math.cos(ang) * dist}px;--y:${
        Math.sin(ang) * dist - 120
      }px;--r:${rnd(-540, 540)}deg;--d:${rnd(0, 0.12)}s">${suit}</span>`;
    }
    for (let i = 0; i < 40; i++) {
      const ang = rnd(0, Math.PI * 2);
      const dist = rnd(80, 260);
      parts += `<i class="egg-bit" style="--x:${Math.cos(ang) * dist}px;--y:${Math.sin(ang) * dist - 160}px;--r:${rnd(
        -720,
        720
      )}deg;--d:${rnd(0, 0.15)}s;--h:${Math.round(rnd(38, 52))}"></i>`;
    }
  }

  el.innerHTML = `
    <div class="egg-rays"></div>
    <div class="egg-ring r1"></div><div class="egg-ring r2"></div>
    <div class="egg-burst">${parts}</div>
    <div class="egg-stage">
      <div class="egg-name">${esc(name)}</div>
      <div class="egg-num">${fa(45)}</div>
    </div>
    <div class="egg-skip">برای بستن بزن</div>`;
  document.body.appendChild(el);

  if (!reduce) {
    easterSound();
    try {
      navigator.vibrate?.([60, 340, 120]);
    } catch (e) {
      /* */
    }
  }
  const close = () => {
    if (!el.isConnected) return;
    el.classList.add('out');
    setTimeout(() => el.remove(), 350);
  };
  el.addEventListener('click', close);
  setTimeout(close, reduce ? 2200 : 4200);
}

/* ---------- منو ---------- */

function openMenu() {
  const g = state.currentGame;
  const canUndo = !!g && g.hands.length > 0;
  openSheet({
    html: `
      <h2>منو</h2>
      <nav class="menu-list">
        ${g ? '<button type="button" class="menu-item" data-same>بازی جدید با همین تیم‌ها</button>' : ''}
        ${g ? '<button type="button" class="menu-item" data-new>بازی جدید با تیم‌های جدید</button>' : ''}
        ${g ? '<button type="button" class="menu-item" data-new-random>بازی جدید با قرعه‌کشی تیم‌ها</button>' : ''}
        ${g ? `<button type="button" class="menu-item" data-undo ${canUndo ? '' : 'disabled'}>برگرداندن آخرین دست</button>` : ''}
        <button type="button" class="menu-item" data-history>تاریخچه‌ی بازی‌ها</button>
        <button type="button" class="menu-item" data-backup>پشتیبان‌گیری و بازیابی</button>
      </nav>
      <div class="sheet-actions"><button type="button" class="btn ghost" data-close>بستن</button></div>`,
    onMount(sheet) {
      sheet.querySelector('[data-same]')?.addEventListener('click', newGameSameTeams);
      sheet.querySelector('[data-new]')?.addEventListener('click', newGameNewTeams);
      sheet.querySelector('[data-new-random]')?.addEventListener('click', async () => {
        if (!state.currentGame) return;
        await newGameNewTeams();
        if (!state.currentGame) app.querySelector('[data-random]')?.click();
      });
      sheet.querySelector('[data-undo]')?.addEventListener('click', undoLastHand);
      sheet.querySelector('[data-history]').addEventListener('click', openHistory);
      sheet.querySelector('[data-backup]').addEventListener('click', openBackup);
    },
  });
}

/* ---------- تاریخچه ---------- */

const dateFmt = (() => {
  try {
    return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return new Intl.DateTimeFormat('fa-IR');
  }
})();

function openHistory() {
  const list = [...state.history].sort((a, b) => (b.finishedAt || 0) - (a.finishedAt || 0));
  const item = (g) => {
    const t = computeTotals(g);
    return `
      <button type="button" class="history-item" data-id="${esc(g.id)}">
        <div class="h-date">${esc(dateFmt.format(new Date(g.finishedAt || g.createdAt)))}</div>
        <div class="h-teams">
          <span class="tc t0 ${g.winner === 0 ? 'win' : ''}">${esc(teamName(g, 0))} ${fa(t.totals[0])}</span>
          <span class="vs">–</span>
          <span class="tc t1 ${g.winner === 1 ? 'win' : ''}">${esc(teamName(g, 1))} ${fa(t.totals[1])}</span>
        </div>
        <div class="h-winner">برنده: ${esc(teamName(g, g.winner))}</div>
      </button>`;
  };
  openSheet({
    html: `
      <h2>تاریخچه‌ی بازی‌ها</h2>
      <div class="history-list">${list.length ? list.map(item).join('') : '<p class="muted-text center">هنوز بازی تمام‌شده‌ای نیست.</p>'}</div>
      <div class="sheet-actions"><button type="button" class="btn ghost" data-close>بستن</button></div>`,
    onMount(sheet) {
      sheet.querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', () => openHistoryGame(b.dataset.id)));
    },
  });
}

function openHistoryGame(id) {
  const g = state.history.find((h) => h.id === id);
  if (!g) return;
  openSheet({
    className: 'tall',
    html: `
      <h2>${esc(teamName(g, 0))} – ${esc(teamName(g, 1))}</h2>
      <p class="muted-text center">${esc(dateFmt.format(new Date(g.finishedAt || g.createdAt)))} · برنده: ${teamSpan(g, g.winner)}</p>
      <div class="history-table">${handsTableHTML(g, { readonly: true })}</div>
      <div class="sheet-actions">
        <button type="button" class="btn ghost" data-back>بازگشت</button>
        <button type="button" class="btn danger" data-del>حذف از تاریخچه</button>
      </div>`,
    onMount(sheet) {
      sheet.querySelector('[data-back]').addEventListener('click', openHistory);
      sheet.querySelector('[data-del]').addEventListener('click', async () => {
        if (await confirmDialog({ title: 'این بازی از تاریخچه حذف شود؟', okText: 'حذف', danger: true })) {
          state.history = state.history.filter((h) => h.id !== id);
          save();
          openHistory();
          toast('بازی از تاریخچه حذف شد.');
        }
      });
    },
  });
}

/* ---------- پشتیبان‌گیری و بازیابی ---------- */

function openBackup() {
  openSheet({
    html: `
      <h2>پشتیبان‌گیری و بازیابی</h2>
      <p class="muted-text">همه‌ی داده‌ها فقط روی همین دستگاه ذخیره می‌شوند. اگر برنامه را از صفحه‌ی اصلی پاک کنی، داده‌ها هم پاک می‌شوند؛ پس گاهی فایل پشتیبان بگیر.</p>
      <div class="sheet-actions vertical">
        <button type="button" class="btn primary" data-download>دانلود فایل پشتیبان</button>
        <label class="btn ghost file-btn">بازیابی از فایل<input type="file" accept="application/json,.json" data-file hidden></label>
        <button type="button" class="btn ghost" data-close>بستن</button>
      </div>`,
    onMount(sheet) {
      sheet.querySelector('[data-download]').addEventListener('click', downloadBackup);
      sheet.querySelector('[data-file]').addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        e.target.value = '';
        if (f) restoreBackup(f);
      });
    },
  });
}

function downloadBackup() {
  try {
    const data = { app: 'shelem-nevis', exportedAt: new Date().toISOString(), state };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const d = new Date();
    const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    a.href = url;
    a.download = `shelem-backup-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  } catch (e) {
    console.error(e);
    toast('ساختن فایل پشتیبان انجام نشد.');
  }
}

function restoreBackup(file) {
  const reader = new FileReader();
  reader.onload = async () => {
    let parsed;
    try {
      const raw = JSON.parse(String(reader.result));
      parsed = sanitizeState(raw && raw.state ? raw.state : raw);
    } catch (e) {
      parsed = null;
    }
    if (!parsed) {
      toast('این فایل پشتیبان معتبر نیست.');
      return;
    }
    const ok = await confirmDialog({
      title: 'بازیابی از فایل؟',
      message: `همه‌ی داده‌های فعلی (بازی جاری و تاریخچه) با محتوای فایل جایگزین می‌شود.<br>فایل شامل ${fa(parsed.history.length)} بازی در تاریخچه${parsed.currentGame ? ' و یک بازی جاری' : ''} است.`,
      okText: 'بازیابی',
      danger: true,
    });
    if (!ok) return;
    state = parsed;
    closeSheet();
    save();
    render();
    toast('بازیابی انجام شد.');
  };
  reader.onerror = () => toast('خواندن فایل انجام نشد.');
  reader.readAsText(file);
}

/* ---------- راه‌اندازی ---------- */

function init() {
  app = document.getElementById('app');
  state = loadState();
  render();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW', e));
    });
  }
}

/* خروجی برای تست در Node */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { computeHandResult, computeTotals, nextDealer, teamOfSeat, parseNum, fa, sanitizeState, SEATS, TARGET };
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}
