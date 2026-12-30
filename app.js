'use strict';
// Spouští se z lock.js až po odemčení heslem. openMedia(jméno) vrací Promise s adresou dešifrovaného souboru.
function startApp({date: DATA_DATE, questions: QUESTIONS}, openMedia, lock) {
const app = document.getElementById('app');
const byId = new Map(QUESTIONS.map(q => [q.id, q]));
// n = počet otázek z okruhu ve zkoušce; body otázek jsou v datech (dohromady vždy 50)
const TOPICS = [
  {s: 9, n: 10, name: 'Pravidla provozu', icon: 'main'},
  {s: 11, n: 3, name: 'Dopravní značky', icon: 'stop'},
  {s: 12, n: 3, name: 'Dopravní situace', icon: 'cross'},
  {s: 10, n: 4, name: 'Bezpečná jízda', icon: 'warn'},
  {s: 14, n: 2, name: 'Související předpisy', icon: 'info'},
  {s: 13, n: 2, name: 'Podmínky provozu vozidel', icon: 'car'},
  {s: 15, n: 1, name: 'Zdravotní příprava', icon: 'aid'},
];
const EXAM_MS = 30 * 60e3, PASS = 43, MAX = 50;
const ICONS = {
  main: '<path d="M32 3 61 32 32 61 3 32z" fill="#fff" stroke="#14202b" stroke-width="2"/><path d="M32 14 50 32 32 50 14 32z" fill="#f5b800"/>',
  stop: '<path d="M20 3h24l17 17v24L44 61H20L3 44V20z" fill="#d8232a" stroke="#fff" stroke-width="2"/><path d="M12 38c2 2 6 1 6-2s-6-3-6-6 4-4 6-2m3-1h8m-4 0v12m21 0V27h4a3 3 0 0 1 0 7h-4" fill="none" stroke="#fff" stroke-width="3"/><ellipse cx="36" cy="33" rx="4" ry="6" fill="none" stroke="#fff" stroke-width="3"/>',
  cross: '<path d="M32 5 62 58H2z" fill="#fff" stroke="#d8232a" stroke-width="6" stroke-linejoin="round"/><path d="m24 31 16 19m0-19L24 50" stroke="#14202b" stroke-width="5"/>',
  warn: '<path d="M32 5 62 58H2z" fill="#fff" stroke="#d8232a" stroke-width="6" stroke-linejoin="round"/><path d="M32 24v17m0 5v5" stroke="#14202b" stroke-width="6"/>',
  info: '<rect x="3" y="3" width="58" height="58" rx="6" fill="#0b4ea2" stroke="#fff" stroke-width="2"/><path d="M32 13v7m0 6v25" stroke="#fff" stroke-width="7"/>',
  car: '<circle cx="32" cy="32" r="29" fill="#0b4ea2" stroke="#fff" stroke-width="2"/><path d="m14 32 5-1 5-9h16l5 9 5 1v12h-5v4h-6v-4H25v4h-6v-4h-5z" fill="#fff"/><path d="M27 25h10l3 6H24z" fill="#0b4ea2"/>',
  aid: '<rect x="3" y="3" width="58" height="58" rx="6" fill="#0b4ea2" stroke="#fff" stroke-width="2"/><rect x="13" y="13" width="38" height="38" fill="#fff"/><path d="M32 18v28M18 32h28" stroke="#d8232a" stroke-width="9"/>',
};
const icon = k => `<svg viewBox="0 0 64 64" aria-hidden="true">${ICONS[k]}</svg>`;
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const plural = (n, a, b, c) => n === 1 ? a : n > 1 && n < 5 ? b : c;
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/* ---------- uložený pokrok (jen v tomto prohlížeči) ---------- */
// know[id] = 2 umím, 1 opravená chyba (ještě jednou správně), 0 chyba
const KEY = 'autoskola-b';
const fresh = () => ({know: {}, exams: [], run: null});
let db = fresh();
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && typeof d.know === 'object' && d.know && Array.isArray(d.exams)) db = {...fresh(), ...d};
    if (db.run && !(db.run.items || []).every(x => byId.has(x.id))) db.run = null;
  } catch { /* poškozená nebo nedostupná data: začneme znovu */ }
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* soukromý režim */ } };
load();
addEventListener('storage', e => { if (e.key === KEY && (!location.hash || location.hash === '#/')) { load(); home(); } });

function learn(id, good) {
  const k = db.know[id];
  db.know[id] = !good ? 0 : k === 0 ? 1 : 2;
  save();
}
const mistakes = () => QUESTIONS.filter(q => db.know[q.id] < 2);
const count = qs => ({all: qs.length, ok: qs.filter(q => db.know[q.id] === 2).length, bad: qs.filter(q => db.know[q.id] < 2).length});
const bar = c => `<div class="bar"><i style="width:${c.ok / c.all * 100}%"></i><i style="width:${c.bad / c.all * 100}%"></i></div>`;

/* ---------- společné kusy ---------- */
let timer = 0, keys = null;
const urls = new Map(); // jméno → {p: Promise, url}
const lost = m => {
  const p = m.closest('.media');
  if (p) { p.classList.add('lost'); p.textContent = 'Obrázek nebo video se nepodařilo načíst. Zkontrolujte připojení a obnovte stránku.'; }
  else m.replaceWith('Obrázek se nenačetl');
};
function fill(m) {
  const name = m.dataset.m;
  let e = urls.get(name);
  if (!e) {
    e = {url: null}; urls.set(name, e);
    e.p = openMedia(name).then(u => { if (urls.get(name) === e) e.url = u; else URL.revokeObjectURL(u); });
    e.p.catch(() => { if (urls.get(name) === e) urls.delete(name); });
  }
  if (e.url) m.src = e.url;
  else e.p.then(() => { if (m.isConnected && e.url) m.src = e.url; }, () => { if (m.isConnected) lost(m); });
}
const near = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { near.unobserve(e.target); fill(e.target); } }, {rootMargin: '400px'});
function hydrate(clean) {
  const els = [...app.querySelectorAll('[data-m]')];
  if (clean) { // uvolnit soubory z předchozí obrazovky
    near.disconnect();
    const keep = new Set(els.map(m => m.dataset.m));
    for (const [n, e] of urls) if (!keep.has(n)) { if (e.url) URL.revokeObjectURL(e.url); urls.delete(n); }
  }
  for (const m of els) if (!m.src) {
    m.addEventListener('error', () => lost(m));
    if (urls.get(m.dataset.m)?.url) fill(m); else near.observe(m);
  }
}
function show(html, scroll = true) {
  app.innerHTML = html;
  hydrate(true);
  if (scroll) { scrollTo(0, 0); app.focus({preventScroll: true}); }
}
const on = (sel, fn) => app.querySelectorAll(sel).forEach(el => el.addEventListener('click', () => fn(el)));
const go = h => { if (location.hash === h) route(); else location.hash = h; };
const still = matchMedia('(prefers-reduced-motion: reduce)');
const mediaHTML = (m, play) => !m ? '' : `<div class="media">${m.endsWith('.mp4')
  ? `<video data-m="${esc(m)}" controls muted playsinline ${play && !still.matches ? 'autoplay' : ''}></video>`
  : `<img data-m="${esc(m)}" alt="Obrázek k otázce">`}</div>`;
const metaHTML = q => `${esc(TOPICS.find(t => t.s === q.s).name)}, ${q.p} ${plural(q.p, 'bod', 'body', 'bodů')}`;
/* order = pořadí id odpovědí, pick = zvolená, reveal = ukázat správnou */
function answersHTML(q, order, pick, reveal) {
  return `<ol class="answers ${q.a.some(a => a[2]) ? 'pics' : ''}">${order.map((id, i) => {
    const a = q.a.find(x => x[0] === id), right = id === q.c;
    const cls = reveal ? (right ? 'right' : id === pick ? 'wrong' : '') : id === pick ? 'sel' : '';
    const mark = reveal && right ? '✓' : reveal && id === pick ? '✕' : 'ABC'[i];
    const note = reveal && right ? 'Správná odpověď' : reveal && id === pick ? 'Vaše špatná odpověď' : '';
    return `<li><button type="button" class="${cls}" data-a="${id}" ${reveal ? 'disabled' : ''} aria-pressed="${id === pick}" ${note || !a[1] ? `aria-label="${esc((note ? note + ': ' : '') + (a[1] || 'obrázek ' + 'ABC'[i]))}"` : ''}><i>${mark}</i>${a[2] ? `<img data-m="${esc(a[2])}" alt="">` : ''}${a[1] ? `<span>${esc(a[1])}</span>` : ''}</button></li>`;
  }).join('')}</ol>`;
}
function ask(title, text, yes, fn) {
  const d = document.createElement('dialog');
  d.innerHTML = `<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row"><button class="btn" value="1">${esc(yes)}</button><button class="btn alt" value="0">Zpět</button></div>`;
  d.addEventListener('click', e => { const b = e.target.closest('button'); if (b) d.close(b.value); });
  d.addEventListener('close', () => { d.remove(); if (d.returnValue === '1') fn(); });
  document.body.append(d); d.showModal();
}

/* ---------- úvod ---------- */
const SCENE = `<svg viewBox="0 0 1200 600" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
<path d="M0 400Q180 300 400 370T820 350T1200 380V600H0z" fill="#8fc58c"/><path d="M0 450Q300 380 620 440T1200 420V600H0z" fill="#5da565"/>
<path d="M575 425h50L900 600H300z" fill="#4b555e"/><path d="M575 425h7L330 600H300zM618 425h7L900 600H870z" fill="#fff"/>
<path d="M598 432h4l1 18h-6zM596 462h8l2 26h-12zM593 502h14l3 36h-20zM589 555h22l4 45h-30z" fill="#fff"/>
<g transform="translate(690 505)"><ellipse cx="42" cy="66" rx="56" ry="8" fill="#2f373e"/><path d="M6 52h16v16H6zM62 52h16v16H62z" fill="#14202b"/><path d="M0 28 14 22 22 2Q42-4 62 2l8 20 14 6v32H0z" fill="#d8232a"/><path d="M60 0 70 22 84 28v32H62z" fill="#a9151b"/><path d="M25 6q17-4 34 0l6 16H19z" fill="#cfe9f7"/><path d="M4 34h13v8H4zM67 34h13v8H67z" fill="#ffd9a0"/><path d="M27 44h30v10H27z" fill="#fff"/><path d="M34-19h16v15H34z" fill="#0b4ea2" stroke="#fff" stroke-width="2"/><path d="M39-16v9h7" fill="none" stroke="#fff" stroke-width="2.5"/></g>
<g fill="#2f7a45"><path d="M90 470q-46-20-22-62 4-46 42-40 40 0 36 44 22 44-26 58z"/><path d="M1080 450q-40-14-20-54 2-40 40-36 36 0 32 40 18 38-24 50z"/></g><path d="M100 440h10v50h-10zM1090 425h9v45h-9z" fill="#6b4a32"/></svg>`;
function home() {
  const c = count(QUESTIONS), bad = c.bad, run = db.run;
  show(`<header class="hero">${SCENE}<div class="gantry"><div><h1>Autoškola B</h1>
    <p>${run ? 'Máte rozdělaný test, čas mezitím běží.' : 'Zkouška nanečisto: 25 otázek, 30 minut, na úspěch potřebujete 43 bodů z 50.'}</p>
    <div class="row"><button class="btn main" id="exam">${run ? 'Pokračovat v testu' : 'Spustit test'}</button><button class="btn alt" id="all">Procvičovat vše</button></div></div></div></header>
  <section class="wrap"><h2>Váš pokrok</h2>${bar(c)}<div class="stats"><span><b>${c.ok}</b> umíte</span><span><b>${bad}</b> ${plural(bad, 'chyba', 'chyby', 'chyb')} k opravě</span><span><b>${c.all - c.ok - bad}</b> vás ještě čeká</span></div></section>
  <div class="miss"><div class="wrap"><div><h2>Opakování chyb</h2><p>${bad ? `${plural(bad, 'Čeká', 'Čekají', 'Čeká')} na vás ${bad} ${plural(bad, 'otázka', 'otázky', 'otázek')}. Chyba zmizí po dvou správných odpovědích.` : 'Zatím žádné chyby. Otázky, které zkazíte, se objeví tady.'}</p></div><button class="btn" id="miss" ${bad ? '' : 'disabled'}>Opakovat chyby</button></div></div>
  <section class="wrap"><h2>Procvičování podle témat</h2><ul class="topics">${TOPICS.map(t => { const k = count(QUESTIONS.filter(q => q.s === t.s)); return `<li><button data-s="${t.s}">${icon(t.icon)}<b>${t.name}</b><span>${k.ok} z ${k.all}</span>${bar(k)}</button></li>`; }).join('')}</ul></section>
  ${db.exams.length ? `<section class="wrap"><h2>Poslední testy</h2><ol class="hist">${db.exams.slice(-8).reverse().map(e => `<li><span>${new Date(e.at).toLocaleString('cs-CZ', {day: 'numeric', month: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit'})}</span><span>${Number(e.pts)} z ${MAX}</span><span class="${e.pts >= PASS ? 'ok' : 'bad'}">${e.pts >= PASS ? '✓ Prospěl(a)' : '✕ Neprospěl(a)'}</span></li>`).join('')}</ol></section>` : ''}
  <footer class="wrap"><p>Neoficiální pomůcka. Otázky pocházejí z databáze eTesty Ministerstva dopravy ČR, stav k ${esc(DATA_DATE)}. Rozhodující je vždy <a href="https://etesty.md.gov.cz" rel="noopener">oficiální web eTesty</a>.</p><p>Pokrok se ukládá jen v tomto prohlížeči a nikam se neodesílá.</p><button id="reset">Smazat můj pokrok</button> &nbsp; <button id="lock">Zamknout aplikaci</button></footer>`);
  on('#exam', () => { if (!db.run) startExam(); go('#/test'); });
  on('#all', () => go('#/procvicovani'));
  on('#miss', () => go('#/chyby'));
  on('[data-s]', b => go('#/tema/' + b.dataset.s));
  on('#lock', lock);
  on('#reset', () => ask('Smazat pokrok?', 'Smažou se naučené otázky, chyby i výsledky testů. Nejde to vrátit.', 'Smazat', () => { db = fresh(); save(); home(); }));
}

/* ---------- procvičování ---------- */
function practice(title, pool, onlyMistakes) {
  let last = 0, q, order, pick, right = 0, total = 0;
  const next = () => {
    let p = pool().filter(x => x.id !== last);
    if (!p.length) p = pool();
    if (!p.length) return done();
    if (!onlyMistakes) { // nejdřív nové, mezi ně občas chyba, nakonec opakování známých
      const neu = p.filter(x => !(x.id in db.know)), bad = p.filter(x => db.know[x.id] < 2);
      p = bad.length && (!neu.length || Math.random() < .2) ? bad : neu.length ? neu : p;
    }
    q = p[Math.floor(Math.random() * p.length)]; last = q.id;
    order = shuffle(q.a.map(a => a[0])); pick = null; draw(true);
  };
  const done = () => { keys = null; show(`<header class="result"><div class="wrap narrow"><h1>Všechny chyby opravené</h1><p>Teď si můžete zkusit test nanečisto.</p><button class="btn" id="home">Zpět na úvod</button></div></header>`); on('#home', () => go('#/')); };
  const choose = id => {
    if (pick !== null) return;
    pick = id; total++; const good = id === q.c; if (good) right++;
    learn(q.id, good);
    const y = scrollY, list = app.querySelector('.answers'); // video nepřekreslujeme, ať hraje dál
    list.outerHTML = answersHTML(q, order, pick, true);
    app.querySelector('.dock .wrap').innerHTML = `<p class="${good ? 'ok' : 'bad'}" role="status">${good ? '✓ Správně' : '✕ Špatně'}</p><button class="btn" id="next">Další otázka</button>`;
    app.querySelector('#score').textContent = `${right} z ${total}`;
    hydrate(); on('#next', next); scrollTo(0, y); app.querySelector('#next').focus({preventScroll: true});
  };
  const draw = () => {
    show(`<div class="top"><div class="wrap narrow"><button id="back">← Konec</button><span>${esc(title)}</span><strong id="score" aria-label="Správně">${right} z ${total}</strong></div></div>
    <article class="q wrap narrow"><p class="meta">${metaHTML(q)}</p><h1>${esc(q.t)}</h1>${mediaHTML(q.m, true)}${answersHTML(q, order, null, false)}</article>
    <div class="dock"><div class="wrap narrow"><p>Vyberte odpověď</p><button class="btn alt" id="skip">Přeskočit</button></div></div>`);
    on('#back', () => go('#/')); on('#skip', next); on('[data-a]', b => choose(+b.dataset.a));
  };
  keys = e => { const i = '123'.indexOf(e.key); if (i >= 0 && order[i] !== undefined) choose(order[i]); };
  next();
}

/* ---------- test nanečisto ---------- */
function startExam() {
  const items = [9, 10, 11, 12, 13, 14, 15].flatMap(s =>
    shuffle(QUESTIONS.filter(q => q.s === s)).slice(0, TOPICS.find(t => t.s === s).n).map(q => ({id: q.id, o: shuffle(q.a.map(a => a[0])), pick: null})));
  db.run = {end: Date.now() + EXAM_MS, at: 0, items}; save();
}
function exam() {
  const run = db.run;
  if (!run) return go('#/');
  const left = () => run.end - Date.now();
  if (left() <= 0) return finish();
  const tick = () => {
    if (db.run !== run) return clearInterval(timer);
    const ms = left(), el = app.querySelector('#clock');
    if (ms <= 0) return finish();
    const s = Math.ceil(ms / 1000);
    if (el) { el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; el.classList.toggle('late', s <= 120); }
  };
  const move = i => { if (i < 0 || i >= run.items.length) return; run.at = i; save(); draw(); };
  const nav = () => run.items.map((x, i) => `<button data-i="${i}" class="${x.pick !== null ? 'done' : ''} ${i === run.at ? 'now' : ''}" aria-label="Otázka ${i + 1}${x.pick !== null ? ', zodpovězená' : ''}" ${i === run.at ? 'aria-current="true"' : ''}>${i + 1}</button>`).join('');
  const bind = () => { on('[data-a]', b => choose(+b.dataset.a)); on('[data-i]', b => move(+b.dataset.i)); };
  const choose = id => {
    const it = run.items[run.at], q = byId.get(it.id);
    it.pick = id; save();
    app.querySelector('.answers').outerHTML = answersHTML(q, it.o, id, false);
    hydrate(); app.querySelector('.nav').innerHTML = nav(); bind();
    app.querySelector('.answers .sel').focus({preventScroll: true});
  };
  const end = () => {
    const n = run.items.filter(x => x.pick === null).length;
    ask('Odevzdat test?', n ? `Bez odpovědi ${plural(n, 'zbývá', 'zbývají', 'zbývá')} ${n} ${plural(n, 'otázka', 'otázky', 'otázek')}. Počítají se jako špatně.` : 'Všechny otázky máte zodpovězené.', 'Odevzdat', () => { if (db.run === run) finish(); });
  };
  const draw = () => {
    const it = run.items[run.at], q = byId.get(it.id), fin = run.at === run.items.length - 1;
    show(`<div class="top"><div class="wrap narrow"><button id="end">Odevzdat</button><span>Otázka ${run.at + 1} z ${run.items.length}</span><strong id="clock" role="timer"></strong></div></div>
    <article class="q wrap narrow"><p class="meta">${metaHTML(q)}</p><h1>${esc(q.t)}</h1>${mediaHTML(q.m, true)}${answersHTML(q, it.o, it.pick, false)}<nav class="nav" aria-label="Přehled otázek">${nav()}</nav></article>
    <div class="dock"><div class="wrap narrow"><button class="btn alt" id="prev" ${run.at ? '' : 'disabled'}>Předchozí</button><button class="btn" id="next">${fin ? 'Odevzdat test' : 'Další'}</button></div></div>`);
    bind(); on('#end', end); on('#prev', () => move(run.at - 1)); on('#next', () => fin ? end() : move(run.at + 1)); tick();
  };
  keys = e => {
    const i = '123'.indexOf(e.key), o = run.items[run.at].o;
    if (i >= 0 && o[i] !== undefined) choose(o[i]);
    else if (e.target.closest?.('video')) return;
    else if (e.key === 'ArrowRight') move(run.at + 1); else if (e.key === 'ArrowLeft') move(run.at - 1);
  };
  draw(); timer = setInterval(tick, 500);
}
let lastRun = null;
function finish() {
  const run = db.run; if (!run) return;
  clearInterval(timer);
  document.querySelectorAll('dialog').forEach(d => d.close('0'));
  let pts = 0;
  for (const x of run.items) { const q = byId.get(x.id), good = x.pick === q.c; if (good) pts += q.p; learn(q.id, good); }
  db.exams.push({at: Date.now(), pts}); db.exams = db.exams.slice(-50);
  db.run = null; save(); lastRun = {items: run.items, pts, late: Date.now() >= run.end};
  go('#/vysledek');
}
function result() {
  if (!lastRun) return go('#/');
  const {items, pts, late} = lastRun, pass = pts >= PASS;
  const wrong = items.filter(x => x.pick !== byId.get(x.id).c), good = items.filter(x => !wrong.includes(x));
  const one = x => { const q = byId.get(x.id); return `<article class="review"><p class="meta">${metaHTML(q)}${x.pick === null ? ', <b>bez odpovědi</b>' : ''}</p><h3>${esc(q.t)}</h3>${mediaHTML(q.m)}${answersHTML(q, x.o, x.pick, true)}</article>`; };
  show(`<header class="result ${pass ? '' : 'fail'}"><div class="wrap narrow"><h1>${pass ? 'Prospěl(a) jste' : 'Tentokrát to nevyšlo'}</h1><p>${late ? 'Čas vypršel. ' : ''}Získali jste ${pts} z ${MAX} bodů, potřeba je ${PASS}. Správně ${good.length} z ${items.length} otázek.</p><div class="row"><button class="btn" id="again">Nový test</button><button class="btn alt" id="home">Zpět na úvod</button></div></div></header>
  ${wrong.length ? `<section class="wrap narrow"><h2>Co bylo špatně</h2>${wrong.map(one).join('')}</section>` : ''}
  ${good.length ? `<section class="wrap narrow"><h2>Co bylo správně</h2>${good.map(one).join('')}</section>` : ''}`);
  on('#again', () => { startExam(); go('#/test'); }); on('#home', () => go('#/'));
}

/* ---------- navigace ---------- */
function route() {
  clearInterval(timer); keys = null;
  document.querySelectorAll('dialog').forEach(d => d.close('0'));
  const [, page, arg] = location.hash.split('/');
  const topic = page === 'tema' && TOPICS.find(t => t.s === +arg);
  if (page === 'test') exam();
  else if (page === 'vysledek') result();
  else if (page === 'chyby') practice('Opakování chyb', mistakes, true);
  else if (page === 'procvicovani') practice('Všechny otázky', () => QUESTIONS, false);
  else if (topic) practice(topic.name, () => QUESTIONS.filter(q => q.s === topic.s), false);
  else home();
}
addEventListener('hashchange', route);
addEventListener('keydown', e => { if (keys && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector('dialog')) keys(e); });
route();
}
