// The screens and what the buttons do. The look is the approved prototype; the state comes from the server.
const PAGE = 'letterboxd.com/settings/data/', LIMIT = 30;
// On Android, the Letterboxd app takes this link, and it has no export. In Chrome, an intent that names Chrome stays in the browser. iOS never sends /settings to the app.
const CHROME = /Android.* Chrome\//.test(navigator.userAgent) && !/SamsungBrowser|EdgA|OPR|; wv/.test(navigator.userAgent);
const DATA = CHROME ? `intent://${PAGE}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent('https://' + PAGE)};end` : `https://${PAGE}`;
const app = document.getElementById('app'), el = (id) => document.getElementById(id);
const wide = matchMedia(el('wide').media);                          // a computer: the screens are in wide.js, and the limit is in app.blade.php
const put = (id, x) => { const e = el(id); if (e && e.now !== x) { e.now = x; e.innerHTML = x; } };

let ME = window.ACCOUNT;                                            // the player that this phone remembers, or null
let R = null, L = [], G = null;                                     // the room as the server sends it, its players (I am the first), the game
let S = { screen: 'home', after: '', code: '' };                    // the screen, and what comes after an import: '', create, join or profile
let mine = {};                                                      // my touches on this step that the server may not have yet
const moods = {};                                                   // lobby: a random expression for each player and character

// ---------- the game: players have a place in the list L, and I am always 0
const range0 = () => range(L.length), names = () => L.map((p) => p.name), n = () => L.length, headOf = (i) => L[i].head;
const place = (id) => L.findIndex((p) => p.id === id);
const you = (i) => i === 0 ? _('you') : L[i].name;
const isHost = () => R.host === R.me;
const mayVote = () => G.type !== 5 || !G.pair.includes(0);
const present = () => range0().filter((i) => !G.absent.includes(i));
const done = () => G.voters.filter((i) => i === 0 ? G.conf : G.confirmed.includes(i));
const readyList = () => present().filter((i) => i === 0 ? G.ready : G.continued.includes(i));

let offset = 0, best = 1e9;                                         // the clock of the server, from the fastest answers
const left = () => G.paused ?? Math.max(0, G.ends - Date.now() - offset);
const seconds = () => Math.min(LIMIT, Math.ceil(left() / 1000));

const stars1 = (type, v) => v === null || v === undefined ? null : type === 4 ? v / 2 : type === 5 ? place(v) : v.map(place).sort((a, b) => a - b);
function take(view, rtt = 0) {                                      // a new state of the room
  if (R && R.code === view.code && view.now < R.now) return;        // an old answer that came late
  const o = view.now + rtt / 2 - Date.now();
  if (rtt <= best + 30 || Math.abs(o - offset) > 1500) { offset = o; best = rtt; } else best += 5;

  const k = view.players.findIndex((p) => p.id === view.me), g = view.game;
  R = view; L = k < 0 ? view.players : [view.players[k], ...view.players.filter((_, i) => i !== k)];
  G = g && {
    ...g, v: g.v / 2, who: place(g.who), pair: g.pair?.map(place), film: { t: g.film.title, y: g.film.year ?? '', img: broken.has(g.film.poster) ? null : g.film.poster },
    absent: g.absent.map(place), voters: g.voters?.map(place), confirmed: g.confirmed?.map(place), continued: g.continued?.map(place),
    ans: stars1(g.type, g.answer), unrated: g.unrated?.map(place) || [], votes: each(g.votes, (v) => stars1(g.type, v)), pts: each(g.points), stars: each(g.ratings, (v) => v / 2),
    old: g.before?.map(place), ranking: g.ranking?.map((x) => ({ ...x, i: place(x.id) })),
  };
  if (view.game?.preload || view.preload) new Image().src = view.game?.preload || view.preload;
  if (S.screen !== 'room') return;
  if (fresh() !== S.fresh) { mine = {}; own(); draw(true); } else { own(); if (key() !== S.key) draw(); }
}
const each = (o, f = (x) => x) => Object.fromEntries(Object.entries(o || {}).map(([id, v]) => [place(+id), f(v)]));
function own() {                                                    // my newest touch is better than what the server knew
  if (!G) return;
  const s = G.selected, sel = s === null || s === undefined ? [] : G.type === 4 ? [s] : [].concat(s).map(place);
  G.sel = mine.sel || sel; G.conf = mine.conf || G.done; G.ready = mine.ready || G.continued?.includes(0);
}
const broken = new Set();                                           // posters that this phone could not load: title and year only
document.addEventListener('error', (e) => { const src = e.target.getAttribute?.('src'); if (e.target.tagName === 'IMG' && G?.film.img === src) { broken.add(src); G.film.img = null; draw(true); } }, true);
document.addEventListener('load', (e) => { const i = e.target; if (i.tagName === 'IMG' && app.contains(i) && Math.abs(i.naturalWidth / i.naturalHeight - 2 / 3) > .01) size(); }, true);

// ---------- the connection to the room
let turn = 0, sending = false;
const want = new Map();                                             // actions that wait: only the newest of each kind is sent
const inRoom = (code) => S.code === code && S.live;
async function follow(code) {                                         // asks for news about once per second
  const t = ++turn;
  while (inRoom(code) && t === turn) {
    if (!sending) {
      const r = await Net.ask('GET', `rooms/${code}`, undefined, () => inRoom(code) && t === turn);
      if (!r || !inRoom(code) || t !== turn) return;
      if (r.status !== 200) return thrown(r.status);
      if (!sending) take(r.data, r.rtt);
    }
    await Net.sleep(G && !G.paused ? Math.min(1000, Math.max(100, left() + 60)) : 1000);
  }
}
async function act(action, data = {}) {
  const code = S.code; want.set(action, data); if (sending) return;
  sending = true; let last;
  while (want.size && inRoom(code)) {
    const [[a, d]] = want; want.delete(a);
    const r = await Net.ask('POST', `rooms/${code}/${a}`, d, () => inRoom(code));
    if (r && r.status !== 200) { sending = false; want.clear(); thrown(r.status); return; }
    last = r;
  }
  sending = false; want.clear();
  if (last && inRoom(code)) take(last.data, last.rtt);
  return last?.data;
}
async function enter(code, how) {                                   // into a room, or back into it
  code = code.toUpperCase();
  const r = await Net.ask('POST', `rooms/${code}/join`, {});
  if (r.status !== 200) return thrown(r.status);
  stay(r, how);
}
function stay({ data, rtt }, how) {
  R = null; S.code = data.code; S.live = true; mine = {}; S.fresh = ''; S.shared = '';
  if (ME.ready) page('room', { after: '' }, how); else page('import', { after: 'join' }, how);
  take(data, rtt);
  follow(S.code);
}
function thrown(status) {                                           // the room or the player does not exist any more, or the room is full
  if (S.live && S.screen !== 'room') { S.live = false; return; }    // the player is at the import: do not interrupt
  S.note = status === 409 ? 'This room is full' : S.live ? 'This room is closed' : status === 404 ? 'No room has this code' : '';
  leave();
  if (status === 401) ME = null;
  page('home', {}, 'replaceState');
}
function leave() { if (S.live) S.code = ''; S.live = false; turn++; R = G = null; }   // a code from a link stays in the field

// ---------- pages, the address and the Back button of the phone
const PASSING = ['reading', 'summary', 'invalid', 'incomplete'];    // after a reload, these start again at the import
function page(screen, x = {}, how = 'pushState') {
  const same = S.screen === screen;
  Object.assign(S, x, { screen });
  const url = screen === 'home' || !S.code ? '/' : `/${S.code}`;
  if (how) history[same || PASSING.includes(screen) || PASSING.includes(history.state?.s) ? 'replaceState' : how]({ s: screen, after: S.after }, '', url);
  if (screen !== 'room') draw(true);
}
addEventListener('popstate', (e) => {
  const code = location.pathname.slice(1), s = e.state?.s || 'home';
  if (s === 'room' && code && ME) { enter(code, 'replaceState'); return; }
  if (S.screen === 'room') leave();
  S.code ||= code.toUpperCase();
  page(PASSING.includes(s) ? 'import' : !ME && ['profile', 'delete', 'library', 'closed'].includes(s) ? 'home' : s === 'library' ? 'profile' : s, { after: e.state?.after || '' }, null);
});

// ---------- screens that do not change much
const myHead = () => ME ? [...ME.name].reduce((s, c) => s + c.charCodeAt(0), 0) % 8 : 0;   // the app does not save a character: the name gives one
const logo = () => `<h1 aria-label="Who rated this?" style="margin:4px -4px 0;position:relative">${fit('WHO', 200, 5, 210)}${fit('RATED', 200, 8, 300, 'margin:3px 0 0 26px')}${fit('THIS?', 200, 11, 262, 'margin:3px 0 0 104px')}</h1>`;
const between = (a, b) => `<div style="display:flex;justify-content:space-between;align-items:center">${a}${b}</div>`;
const steps = [[_('Open Letterboxd'), t(_('Log in there if it asks you.'), 16, 500, 3) + `<div style="margin-top:8px">${small(_('Open the data page'), DATA)}</div>` + t(_('Does the Letterboxd app open? It has no export. Copy the link and paste it in your browser.'), 16, 500, 12) + `<div id="copy" style="margin-top:8px">${small(_('Copy the link'), 'copy')}</div>`], [_('Tap &quot;Export your data&quot;'), t(_('Your phone saves a ZIP file. Do not open it.'), 16, 500, 3)], [_('Come back and select the ZIP'), t(_('On iPhone, look in Files, then Downloads. On Android, look in Downloads.'), 16, 500, 3)]];
const section = (a, b, c) => `<div style="border-top:2px solid #000;padding:14px 0 16px">${h(a, 21, 0, 'h2')}${t(b, 16, 500, 3)}<div style="margin-top:10px">${c}</div></div>`;
const meTop = () => `${back(_('Home'), 'home')}<div style="display:flex;align-items:center;gap:10px;margin-top:4px"><span style="flex:none">${face(myHead(), 'calm', 96)}</span><h1 aria-label="${ME.name}" style="margin:0">${fit(ME.name.toUpperCase(), 60, 7, 256)}</h1></div>`;
const number = (x, l, k) => `<div><div style="height:58px;display:flex;align-items:flex-end">${digits(x, 52, k, 170)}</div>${t(l, 18, 700, 4)}</div>`;
const counts = () => `${plural(ME.films, 'film')}, ${plural(ME.ratings, 'rating')}, ${_(+ME.rewatches === 1 ? '{0} rewatch' : '{0} rewatches', ME.rewatches)}`;
const plural = (k, x) => _(`{0} ${x}${(FRENCH ? k < 2 : k === 1) ? '' : 's'}`, num(k));   // in French, 0 and 1.5 are singular
function feedLine() {
  if (S.feed) return _(S.feed);
  if (!ME.feedAt) return _('No update until now.');
  const d = new Date(ME.feedAt), day = d.toDateString() === new Date().toDateString() ? _('today') : d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' });
  return _('Last update: {0}, {1}. {2} added.', day, d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' }), plural(ME.added, 'film'));
}
function whatToDo(f) {
  const few = f.has.ratings && Import.MINIMUM - f.counts.ratings;
  return few > 0 ? _('Rate {0} on Letterboxd. Then export your data again and select the new ZIP file.', _(few === 1 ? '{0} more film' : '{0} more films', few)) : _('Export your data again and select the new ZIP file.');
}
const enough = (c) => _(c.ratings > Import.MINIMUM ? 'Your file is complete and you have more than 20 rated films.' : 'Your file is complete and you have 20 rated films.');
function complete({ counts: c, has }) {                              // what an incomplete file has, and what is missing
  const no = _('not in the file');
  return check(_('Watched films'), has.watched ? c.films : no, has.watched) + check(_('Ratings'), !has.ratings ? no : c.ratings < Import.MINIMUM ? _('{0} of {1}', c.ratings, Import.MINIMUM) : c.ratings, has.ratings && c.ratings >= Import.MINIMUM) + check(_('Diary'), has.diary ? _(c.entries === 1 ? '{0} entry' : '{0} entries', c.entries) : no, has.diary) + check(_('Hearts'), c.hearts);
}

const SCREENS = {
  home: () => `<svg aria-hidden="true" viewBox="-195 -430 390 844" preserveAspectRatio="xMidYMid slice" style="position:absolute;inset:0;width:100%;height:100%"><path d="${RAYS}" fill="#fbcf45"/></svg>${languages()}<div class="shrink" style="position:relative">${logo()}${crowd()}</div>`
    + foot(big(_('Create a game'), 'create'), `<div style="display:flex;gap:8px;align-items:flex-end;margin-top:4px"><div style="flex:1">${field('code', _(S.note || 'Room code'), S.code, _('6 letters'), 'text-transform:uppercase;letter-spacing:2px')}</div><div style="width:112px" class="join">${small(_('Join'), 'join', true)}</div></div>`,
      between(ME ? `<div style="width:236px">${small(`${face(myHead(), 'win', 42, 'margin-right:10px')}${_('My profile')}`, 'profile')}</div>` : `<div style="width:236px">${small(_('I played before'), 'login')}</div>`, link(_('Credits'), 'credits'))),
  login: () => back(_('Back'), 'home') + h(_('Welcome back'), 34, 10) + t(_('You already imported your films on another phone or computer. Your Letterboxd username is sufficient.'), 18, 500, 12) + `<div style="margin-top:26px">${field('user', _('Letterboxd username'), esc(S.typed || ''), '')}</div>`
    + `<div style="display:flow-root;height:126px">${S.typed ? box(h(_('No player has this name'), 22, 0, 'h2') + t(_('Check the spelling. If you never imported your films, do that first.'), 17, 500, 6), 18) : ''}</div>` + (S.typed ? one(6, 'huh', 170, 24, 8) : one(7, 'wink', 170, 24, -7)) + foot(big(_('Log in'), 'dologin'), small(_('I am new: import my films'), 'import')),
  import: () => back(_('Back'), S.after === 'profile' ? 'profile' : 'home') + h(_('Get your films from Letterboxd'), 32, 4) + t(_('You do this one time only.'), 18, 500, 8) + `<ol style="list-style:none;margin:0;padding:0">${steps.map(([a, b], i) => `<li style="display:grid;grid-template-columns:52px 1fr;gap:12px;margin-top:18px"><span aria-hidden="true">${tile(String(i + 1), 54, i + 4)}</span><div>${h(a, 21, 0, 'h2')}${b}</div></li>`).join('')}</ol>` + box(t(_('Only your username, film titles, years, ratings, rewatches and hearts leave your phone.'), 16), 22, 1) + foot(big(_('Select my ZIP file'), 'select')),
  reading: () => h(_('Reading your file'), 34, 40) + t(esc(S.fileName), 17, 500, 8, 'overflow-wrap:anywhere') + `<div role="progressbar" aria-label="${_('Reading your file')}" style="height:44px;background:#fff;margin-top:24px;clip-path:${CUTS[0]}"><div id="bar" style="width:0;height:44px;background:#000;clip-path:${CUTS[2]}"></div></div><div id="rows"></div>` + `<div aria-hidden="true" class="shrink" style="display:flex;justify-content:center;margin-top:44px">${live(5, 150, 1)}</div>` + foot(small(_('Cancel'), 'import'), note(_('Keep this page open.'))),
  summary: () => t(_('This file belongs to'), 18, 500, 26) + lett(S.file.name.toUpperCase(), 90, 7, 8, 'h1') + `<div style="display:grid;grid-template-columns:1fr 1fr;gap:26px 14px;margin-top:34px">${number(S.file.counts.films, _('films'), 3)}${number(S.file.counts.ratings, _('ratings'), 5)}${number(S.file.counts.rewatches, _('rewatches'), 9)}${number(S.file.counts.hearts, _('hearts'), 12)}</div>` + box(h(_('You are ready to play'), 22, 0, 'h2') + t(enough(S.file.counts), 17, 500, 6), 36) + foot(big(_('Yes, save my films'), 'saved'), small(_('Select a different file'), 'import')),
  invalid: () => back(_('Back'), 'import') + h(_('This is not a Letterboxd export'), 34, 10) + t(_('You selected {0}. It has no film list in it.', `<b>${esc(S.fileName)}</b>`), 18, 500, 12, 'overflow-wrap:anywhere') + box(h(_('What to do'), 22, 0, 'h2') + t(_('Select the ZIP file whose name starts with &quot;letterboxd&quot;. If your phone opened the ZIP and made a folder, export the file again.'), 17, 500, 6), 24) + one(2, 'lose', 170, 34, 7) + foot(big(_('Select a different file'), 'select'), small(_('Export again on Letterboxd'), DATA)),
  incomplete: () => back(_('Back'), 'import') + h(_('Something is missing'), 34, 10) + t(_('You cannot play with this file yet.'), 18, 500, 10) + list(complete(S.file), 22) + box(h(_('What to do'), 22, 0, 'h2') + t(whatToDo(S.file), 17, 500, 6), 26) + foot(big(_('Select a new ZIP file'), 'select'), small(_('Open Letterboxd#button'), DATA)),
  profile: () => meTop() + (ME.ready ? t(counts(), 18, 700, 14) + `<div style="margin:16px 0">${small(_('Open my library'), 'library', true)}</div>`
    + section(_('Add my recent films'), `${_('Reads the last entries of your public Letterboxd diary.')}<br><b id="feed">${feedLine()}</b>`, small(_('Update'), 'update')) + section(_('Import a new ZIP'), _('For all other changes, such as new ratings of old films.'), small(_('Select a ZIP file'), 'reimport')) + deleteMine(_('This removes all your films from the server.'))
    : t(_('No films yet'), 18, 700, 14) + box(h(_('Import your films first'), 24, 0, 'h2') + t(_('You need one complete ZIP file from Letterboxd before you can play. After that, you can add recent films here with one tap.'), 17, 500, 6), 22) + '<div style="height:26px"></div>' + deleteMine(_('This removes your username from the server.')) + foot(big(_('Import my films'), 'reimport'))),
  delete: () => back(_('Profile'), 'profile') + h(_('Delete all your data?'), 36, 14) + list(check(_('Your films'), _('deleted'), false) + check(_('Your ratings and hearts'), _('deleted'), false) + check(_('Your username'), _('deleted'), false), 22) + t(_('You cannot undo this. To play again, you must import your ZIP file again. Your Letterboxd account does not change.'), 18, 500, 20) + one(myHead(), 'lose', 150, 30, -6) + foot(big(_('Keep my data'), 'profile'), small(_('Delete everything'), 'wipe')),
  library: () => back(_('Profile'), 'profile') + h(_('My library'), 36, 2) + t(_('{0}. Only you can see this list.', plural(S.films.length, 'film')), 17, 500, 6) + `<div style="display:flex;gap:18px;margin:12px 0 10px;font-size:16px;font-weight:500"><span style="display:flex;gap:6px;align-items:center">${HEART} ${_('heart')}</span><span style="display:flex;gap:6px;align-items:center">${AGAIN} ${_('watched again')}</span></div><ul class="${S.films.length > 300 ? 'long' : ''}" style="list-style:none;margin:0;padding:0">${S.films.map(([a, y, r, ag, he]) => `<li style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center;min-height:54px;padding:5px 0;border-top:2px solid #000"><div style="font-size:18px;font-weight:700;line-height:1.08;letter-spacing:-.2px;overflow-wrap:anywhere">${esc(a)} <span style="font-weight:500">${y ?? ''}</span></div><div style="display:flex;align-items:center;gap:7px;font-size:16px;font-weight:500">${r ? stars(r / 2, 16) : _('Not rated')}<span style="width:19px;display:flex">${he ? HEART : ''}</span><span style="width:19px;display:flex">${ag ? AGAIN : ''}</span></div></li>`).join('')}</ul>`,
  closed: () => back(_('Profile'), 'profile') + lett(_('CLOSED'), 110, 9, 26, 'h1') + h(_('Your library shows the answers'), 30, 28, 'h2') + t(_('You are in a game now. The library opens again when the game ends.'), 18, 500, 12) + one(4, 'shout', 190, 44, 6) + foot(big(_('Back to the game'), 'togame')),
  credits: () => back(_('Home'), 'home') + h(_('Credits'), 36, 4) + `<div style="background:#0d253f;margin-top:22px;padding:28px 0;display:flex;justify-content:center;clip-path:${CUTS[0]}"><svg role="img" aria-label="TMDB, The Movie Database" width="190" height="190" viewBox="0 0 24 24"><path d="${TMDB}" fill="#01b4e4"/></svg></div>` + t('This product uses the TMDB API but is not endorsed or certified by TMDB.', 21, 700, 22) + t(_('The film posters come from TMDB.'), 18, 500, 12) + t(_('The film lists come from the Letterboxd file of each player.'), 18, 500, 12),
  room: () => ({ lobby, started, end, game: () => G.phase === 'question' ? question() : revealed() })[R.screen](),
};
const deleteMine = (x) => section(_('Delete my data'), ME.playing ? _('You can do this when your game has ended.') : x, small(_('Delete my data#button'), 'delete').replace('<button', `<button ${ME.playing ? 'disabled style="opacity:.45"' : ''}`));

// ---------- lobby
const started = () => t(_('Room code'), 17, 700) + lett(R.code, 110, 6, 5, 'h1') + h(_('The game started without you'), 34, 28) + t(_('You can play in the next game. Keep this page open: you come into the lobby automatically.'), 18, 500, 12) + box(between(`<div>${h(_('Question {0} of {1}', R.i + 1, R.total), 24, 0, 'h2')}${t(plural(n(), 'player'), 17, 500, 4)}</div>`, `<span style="display:flex${n() > 5 ? ';flex-wrap:wrap;justify-content:flex-end;width:152px' : ''}">${range0().map((i) => face(headOf(i), 'calm', n() > 5 ? 40 : 46, 'margin-right:-3px')).join('')}</span>`), 28) + foot(small(_('Leave the room'), 'leave'));
const freeHeads = () => range(8).filter((k) => !L.slice(1).some((p) => p.head === k));
function moodOf(p) {                                                // all six expressions are used; a new character gets a new one
  if (moods[p.id]?.head !== p.head) {
    const used = L.map((q) => moods[q.id]?.mood), free = MOODS.filter((m) => !used.includes(m));
    moods[p.id] = { head: p.head, mood: other(free.length ? free : MOODS, moods[p.id]?.mood) };
  }
  return moods[p.id].mood;
}
function blocked() {                                                 // why the host cannot start
  const late = range0().filter((i) => L[i].notReady);
  if (n() < 3) return [n() === 1 ? _('Two more players are necessary') : _('One more player is necessary'), _('The minimum is 3 players. Share the code or the link.')];
  if (late.length) return [late.length === 1 ? _('1 player is not ready') : _('{0} players are not ready', late.length), late.length > 2 ? _('They must import a complete file.') : late.length === 2 ? _('{0} and {1} must import a complete file.', ...late.map(you)) : _('{0} must import a complete file.', you(late[0]))];
  if (!(R.possible ?? R.count)) return [_('No question is possible'), _('The players have no film in common.')];
}
function start() {
  const max = R.possible ?? R.count;
  if (R.starting || S.starting) return big(_('Starting...'), 'none').replace('<button', '<button disabled');
  return big(max < R.count ? _('Start with {0}', plural(max, 'question')) : _('Start the game'), 'start') + (max < R.count ? note(_('Your films are sufficient for {0} only.', plural(max, 'question'))) : '');
}
function lobby() {
  const host = isHost(), many = freeHeads().length > 1, no = blocked();
  const side = (a, lab, d) => many ? `<button type="button" class="side" data-a="${a}" aria-label="${lab}" style="clip-path:${a === 'prev' ? 'polygon(6% 0,100% 5%,94% 100%,0 93%)' : 'polygon(0 6%,95% 0,100% 94%,5% 100%)'}"><svg aria-hidden="true" width="24" height="28" viewBox="0 0 24 28"><path d="${d}" fill="#fff"/></svg></button>` : '';
  const strip1 = `<div class="soft" style="margin-top:9px;height:78px;background:#fff;clip-path:polygon(0 3%,99.5% 0,100% 96%,.7% 100%);display:flex;align-items:center;gap:6px;padding:0 12px 0 10px">${side('prev', _('Previous character'), 'M17 1 2 15 19 27 16 14Z')}<span role="img" aria-label="${_('{0} character', _(COLOR[headOf(0)]))}" style="flex:none;width:70px">${face(headOf(0), moodOf(L[0]), 70)}</span>${side('next', _('Next character'), 'M6 2 22 13 5 27 9 14Z')}<div style="min-width:0;padding-left:6px"><div style="font-weight:700;font-size:18px;letter-spacing:-.4px;line-height:1.05">${br(L[0].name)}</div><div style="font-size:16px;font-weight:500;line-height:1.1;margin-top:3px">${host ? _('you, host') : _('you')}${many ? '' : _('. All 8 characters are in use.')}</div></div></div>`;
  const radios = `<fieldset class="soft" style="border:0;margin:12px 0 0;padding:0"><legend style="font-size:18px;font-weight:700;padding:0;margin-bottom:6px">${_('Number of questions')}</legend><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">${[10, 15, 20].map((x, k) => `<label class="num${x === R.count ? ' on' : ''}" style="clip-path:${CUTS[k]}"><input type="radio" name="n" value="${x}" ${x === R.count ? 'checked' : ''}>${x}</label>`).join('')}</div></fieldset>`;
  // one place with a fixed height for the button or the reason why there is no button
  const slot = !host ? box(t(_('Waiting for {0} to start the game.', `<b>${R.hostName}</b>`), 19), 0) : no ? box(h(no[0], 21, 0, 'h2') + t(no[1], 16, 500, 3), 0, 0, '11px 14px 12px') : start();
  return t(_('Room code'), 17, 700) + `<div class="shrink"><h1 aria-label="${R.code}" style="margin:5px -4px 0">${fit(R.code, 110, 6, 365)}</h1></div>` + `<div class="soft" style="margin-top:12px" id="share">${small(S.shared || _('Share the link'), 'share')}</div>` + h(n() === 1 ? _('You are the first player') : _('{0} players are here', n()), 22, 18, 'h2') + strip1 + `<div class="rows">` + grid(range0().slice(1).map((i) => plain(i, L[i].name, headOf(i), L[i].notReady ? _(L[i].notReady) : L[i].id === R.host ? _('host') : '', moodOf(L[i]))).join(''), 6, 9, 'ul') + '</div>' + (host ? radios : t(plural(R.count, 'question'), 20, 700, 20)) + foot(`<div class="act lob">${slot}</div>`) + tail(small(_('Leave the room'), 'leave'));
}

// ---------- question
const clock = () => { const s = String(seconds()); return tiles(s, 84, 4).svg.replace('width:100%;height:auto', 'width:104px;height:74px').replace('<svg', '<svg preserveAspectRatio="xMinYMid"'); };
const title = (x) => h(esc(x), x.length < 31 ? 28 : x.length < 50 ? 22 : 17);
function ask2(a, b, after = '', w = 366) { return `<h2 aria-label="${a} ${b.toLowerCase()} ${after}" style="margin:18px 0 0;font-size:27px;line-height:1;font-weight:700;letter-spacing:-.4px">${a}<span style="display:block;margin:7px -4px 0">${fit(b, 72, 3, w)}</span>${after && `<span style="display:block;margin-top:7px">${after}</span>`}</h2>`; }
const starWords = (v) => v === .5 ? _('HALF A STAR') : plural(v, 'star').toUpperCase();
const pause = () => box(h(_('The game is paused'), 21, 0, 'h2') + t(_('It continues when one more player is here.'), 16, 500, 3), 0, 0, '11px 14px 12px');
const ratingMood = (r) => !r ? 'calm' : r < 4 ? 'lose' : r < 7 ? 'calm' : r < 10 ? 'win' : 'shout';
function question() {
  const f = G.film, P = names(), sel = G.sel, pos = _('Question {0} of {1}', G.i + 1, G.total), tm = `<div role="timer" aria-label="${_('seconds left')}" id="clock">${clock()}</div><div style="font-size:16px;font-weight:500;margin-top:3px">${_('seconds left')}</div>`;
  const top = f.img ? `<div style="display:flex;gap:16px">${poster(f, 196)}<div class="soft" style="flex:1;min-width:0;display:flex;flex-direction:column;justify-content:space-between;gap:8px"><div>${tm}</div><div style="overflow-wrap:break-word">${title(f.t)}<div style="font-size:19px;font-weight:500;margin-top:6px">${f.y}</div></div><div style="font-size:16px;font-weight:500">${pos}</div></div></div>`
    : `<div class="soft" style="display:flex;justify-content:space-between;align-items:flex-start"><div>${tm}</div><div style="font-size:16px;font-weight:500">${pos}</div></div><div class="soft" style="background:#fff;margin-top:14px;padding:26px 20px 24px;clip-path:${CUTS[1]}">${h(esc(f.t), 40)}${t(f.y, 24, 500, 10)}</div>`;
  const big8 = n() > 6, ans = grid(range0().map((i) => strip(i, P[i], headOf(i), sel.includes(i), G.absent.includes(i), big8 ? 64 : 72, big8 ? 56 : 70)).join(''), big8 ? 7 : 9, big8 ? 8 : 14);
  const text = { 1: () => ask2(_('Who gave this film'), starWords(G.v) + _('?')), 2: () => ask2(_('Who has watched'), _('THIS FILM?')), 3: () => ask2(_('Who has watched this film'), _('MORE THAN ONCE?')), 6: () => ask2(_('Who gave this film'), _('A HEART?'), '', 300) }[G.type];
  let body;
  if (G.type === 4) {
    const r = sel[0] || 0, me = G.who === 0;
    body = `<div style="display:flex;align-items:center;gap:10px"><span style="flex:none;width:92px;transform:rotate(-5deg)">${face(headOf(G.who), ratingMood(r), 92)}</span>${ask2(_(me ? 'What rating did#you' : 'What rating did'), me ? _('YOU#rating') : P[G.who].toUpperCase(), _('give this film?'), me && !FRENCH ? 150 : 250)}</div>${rate(r)}`;
  } else if (G.type === 5) {
    const [a, b] = G.pair[1] === 0 ? [0, G.pair[0]] : G.pair, still = !mayVote();
    body = ask2(still ? _('You and {0} disagree.', P[b]) : _('They disagree on this film.'), _('WHO LIKED IT MORE?')) + `<div style="position:relative;width:358px;height:222px;margin:12px auto 0">${duo(0, a, you(a), headOf(a), sel[0] === a, still)}${duo(1, b, you(b), headOf(b), sel[0] === b, still)}</div>`;
  } else body = text() + ans;
  if (G.conf || G.paused !== null) body = body.replace(/type="button"/g, 'type="button" disabled');   // the answers stay where they are
  if (!mayVote()) return top + body + foot(G.paused !== null ? pause() : box(h(_('You do not vote on this one'), 21, 0, 'h2') + `<p id="others" style="margin:4px 0 0;font-size:17px"></p>`, 0));
  if (G.paused !== null) return top + body + foot(`<div class="act">${pause()}</div>`);
  if (G.conf) return top + body + foot('<div class="act" id="act"><div id="wait"></div></div>');
  return top + body + foot(`<div class="act" id="act">${big(sel.length ? _('Confirm vote') : _('Confirm no vote'), 'confirm')}${note('')}</div>`);
}

// ---------- reveal
const several = () => [1, 2, 3, 6].includes(G.type);                 // the answer is a list of players
function voted(i, z) {                                              // what this player did. z = the sizes for the phone or for the computer
  const v = G.votes[i], good = (y) => several() ? G.ans.includes(y) : y === G.ans, l = [].concat(v);
  if (G.absent.includes(i)) return _('can come back at any time');
  if (G.type === 5 && G.pair.includes(i)) return _('gave it {0}', plural(G.stars[i], 'star'));
  if (v === null || v === undefined) return _('did not vote');
  if (G.type === 4) return `${_('guessed')} <b style="margin:${z.guess}">${num(v)}</b>${stars(v, z.star)}`;
  return `<span style="margin-right:${z.gap}px">${_('voted')}</span>${l.map((y) => mini(headOf(y), good(y), z.heads[l.length < 5 ? 0 : l.length < 6 ? 1 : 2], names()[y])).join('')}`;
}
function notesOf(i) {
  const away = G.absent.includes(i);
  return [i === 0 && 'you', away && 'absent', !away && G.unrated.includes(i) && 'watched, not rated', G.type === 4 && G.pts[i] > 0 && (G.votes[i] === G.ans ? 'exact' : 'nearest')].filter(Boolean).map((x) => _(x)).join(', ');
}
function told() {                                                   // the words of a result with a list of players
  const c = G.ans.length, me = G.ans.includes(0), what = { 1: starWords(G.v).toLowerCase(), 6: _('a heart') }[G.type] || '';
  if (!Object.values(G.votes).some((v) => v && v.some((x) => G.ans.includes(x)))) {
    // after #: the French verb is different for he or she, you, they, and you with a friend
    const have = c > 1 || me ? 'have' : 'has', who = c > 2 ? 'they' : c === 2 ? (me ? 'both' : 'they') : me ? 'you' : 'one';
    const line = _(({ 2: `${have} watched this film.`, 3: `${have} watched it more than once.` }[G.type] || 'gave this film {0}.') + `#${who}`, what);
    return { c, head: _('Nobody found it'), line: c > 2 ? `${plural(c, 'player')} ${line}` : line };
  }
  const head = { 1: c > 2 ? _('{0} players gave it {1}', c, what) : _('{0} came from', what.charAt(0).toUpperCase() + what.slice(1)), 2: c === 1 ? _('Only one player watched it') : _('{0} players watched it', c), 3: c > 2 ? _('{0} players watched it more than once', c) : _('Watched more than once by'), 6: c > 2 ? _('{0} players gave it a heart', c) : c === 2 ? _('The hearts came from') : _('The heart came from') };
  return { c, found: true, head: head[G.type] };
}
const SMALL = { guess: '0 6px 0 5px', star: 15, gap: 3, heads: [31, 27, 19] };
function row(k, x, oldAt, long) {
  const i = x.i, P = names(), p = G.pts[i] || 0, away = G.absent.includes(i), H = long ? 65 : 57, info = voted(i, SMALL), notes = notesOf(i);
  const mark = several() && G.ans.includes(i), d = (oldAt - k) * (H + 2), size = P[i].length + notes.length > 27 ? 15 : 17;
  return `<li class="${d ? 'mv' : ''}" style="--d:${d}px;position:relative;z-index:${d > 0 ? 2 : 1};background:var(--answer);display:grid;grid-template-columns:46px minmax(0,1fr) auto 32px;gap:7px;align-items:center;height:${H}px;border-top:2px solid #000"><span>${away ? gone(44) : face(headOf(i), p > 0 ? 'win' : p < 0 ? 'lose' : 'calm', 46)}</span><div style="min-width:0"><div style="font-weight:700;font-size:${size}px;line-height:1.15;letter-spacing:-.3px;white-space:nowrap">${mark ? `<span style="background:#fff;padding:0 5px 1px;margin-left:-5px;clip-path:${CUTS[k % 4]}">${P[i]}</span>` : P[i]}${notes && ` <span style="font-weight:500;font-size:${size - 1}px">(${notes})</span>`}</div><div style="display:flex;align-items:center;font-size:15px;font-weight:500;height:29px;letter-spacing:-.2px;white-space:nowrap">${info}</div></div><div style="display:flex;justify-content:flex-end">${chip(p, k)}</div><div style="text-align:right;font-weight:700;font-size:21px;line-height:1.1">${minus(x.total)}${arrow(oldAt - k)}</div></li>`;
}
function revealed() {
  const f = G.film, P = names(), ans = G.ans, up = (i) => P[i].toUpperCase(), nameOr = (i) => i === 0 ? _('YOU') : up(i);
  const headTop = (x, right, w = 136) => `<div style="display:flex;gap:14px">${poster(f, w)}<div style="flex:1;min-width:0;display:flex;flex-direction:column;justify-content:space-between;gap:6px">${h(x, 27)}${right}<div style="font-size:${f.t.length > 50 ? 13 : 15}px;font-weight:500;line-height:1.1">${esc(f.t)}${f.y && `, ${f.y}`}</div></div></div>`;
  const two = (l, m, w = 112) => `<div aria-hidden="true" class="shrink" style="display:flex;margin-left:-8px">${l.map((i, k) => `<span style="margin-left:${k ? -6 : 0}px;transform:rotate(${k % 2 ? 6 : -7}deg)">${face(i, m, w)}</span>`).join('')}</div>`;
  let top;
  if (G.type === 4) top = headTop(_(G.who ? '{0} gave it {1}' : 'You gave it {1}', P[G.who], num(ans)), `<div aria-hidden="true" class="shrink" style="transform:rotate(-5deg);width:120px">${face(headOf(G.who), 'win', 120)}</div>`) + `<div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px">${fit(num(ans), 68, 4, 104)}${stars(ans, 44)}</div>`;
  else if (G.type === 5) top = headTop(_(ans ? '{0} liked it more' : 'You liked it more', P[ans]), `<div style="display:flex;margin-left:-6px">${[ans, G.pair.find((p) => p !== ans)].map((i, k) => `<div style="flex:1;text-align:center"><div class="shrink">${face(headOf(i), k ? 'lose' : 'win', 96, 'margin:0 auto')}</div><div style="margin-top:6px">${stars(G.stars[i], 19)}</div></div>`).join('')}</div>`) + lett(nameOr(ans), 70, 12, 10, 'h2');
  else {
    const { c, found, head, line } = told();
    const shown = c === 1 ? lett(nameOr(ans[0]), 70, 6, 10, 'h2') : c === 2 ? `<h2 aria-label="${P[ans[0]]}, ${P[ans[1]]}" style="margin:10px -4px 0;display:flex;flex-wrap:wrap;gap:4px;align-items:center">${fit(nameOr(ans[0]), 58, 6, 240)}${fit(nameOr(ans[1]), 58, 12, 270, 'margin-left:auto')}</h2>` : '';
    if (!found) top = headTop(head, two([headOf(0), headOf(2)], 'lose')) + shown + t(line, 19, 700, 6);
    else top = headTop(head,
      c < 3 ? two(ans.map(headOf), 'shout') : `<div aria-hidden="true" style="display:flex;flex-wrap:wrap;margin:4px 0 0 -5px">${ans.map((i) => `<span style="margin-right:-5px">${face(headOf(i), 'shout', c > 6 ? 38 : c > 5 ? 47 : c > 4 ? 56 : 66)}</span>`).join('')}</div>`) + shown;
  }
  return top + '<div style="text-align:right;font-size:15px;font-weight:500;margin:5px 0 2px">' + _('Total') + '</div>' + `<ol class="soft" style="list-style:none;margin:0;padding:0;border-bottom:2px solid #000">${G.ranking.map((x, k) => row(k, x, G.old.indexOf(x.i), n() > 6)).join('')}</ol>`
    + foot(G.paused !== null ? `<div class="act">${pause()}</div>` : `<div class="act" id="act">${G.ready ? '<div id="wait"></div>' : big(_('Continue'), 'continue') + note('')}</div>`);
}

// ---------- end
const pts = (x) => _(Math.abs(x) === 1 ? 'with {0} point' : 'with {0} points', minus(x));
const winners = (w) => _(`${['', '', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'][w]} winners`);
function end() {
  const P = names(), r = R.ranking.map((x) => ({ ...x, i: place(x.id) })), win = r.filter((x) => x.place === 1), w = win.length, long = n() > 6, many = w > 1, last = r.at(-1).place;
  const top = !many ? `<div style="display:flex;align-items:center;gap:6px"><span style="flex:none;margin:10px 26px 16px 18px">${dance(headOf(win[0].i), 118)}</span><div>${h(win[0].i ? _('The winner is') : _('You win!'), 26)}<div style="margin-top:8px">${fit(P[win[0].i].toUpperCase(), 84, 5, 188)}</div>${t(pts(win[0].total), 20, 700, 8)}</div></div>`
    : h(winners(w), 30) + `<div aria-hidden="true" style="display:flex;justify-content:center;gap:${w > 4 ? 6 : w > 2 ? 18 : 52}px;margin-top:16px">${win.map((x) => dance(headOf(x.i), w > 2 ? Math.min(90, 300 / w) : 116)).join('')}</div>` + (w === 2 ? `<h2 aria-label="${P[win[0].i]}, ${P[win[1].i]}" style="margin:20px -4px 0;display:flex;flex-wrap:wrap;gap:4px">${fit(P[win[0].i].toUpperCase(), 58, 6, 240)}${fit(P[win[1].i].toUpperCase(), 58, 12, 270, 'margin-left:auto')}</h2>` : '');
  const H = many || long ? 52 : 62;
  return top + `<ol class="soft" style="list-style:none;margin:14px 0 0;padding:0;border-bottom:2px solid #000">${r.map((x, k) => `<li style="display:grid;grid-template-columns:44px 50px minmax(0,1fr) auto;gap:8px;align-items:center;height:${H}px;border-top:2px solid #000"><span style="display:flex;justify-content:center">${tile(String(x.place), 38, k + 40)}</span>${face(headOf(x.i), x.place < 3 ? 'win' : x.place < last ? 'calm' : 'lose', H - 12)}<div style="font-weight:700;font-size:19px;letter-spacing:-.3px;white-space:nowrap">${P[x.i]}${x.i ? '' : ' <span style="font-weight:500">(' + _('you') + ')</span>'}</div><b style="font-size:26px">${minus(x.total)}</b></li>`).join('')}</ol>`
    + (!isHost() ? foot(box(t(_('Waiting for {0}, the host, to start a new game.', `<b>${R.hostName}</b>`), 17), 0, 0, '12px 14px 13px')) + tail(small(_('Back to the lobby'), 'relobby')) : foot(R.starting || S.starting ? big(_('Starting...'), 'none').replace('<button', '<button disabled') : big(_('Play again'), 'again')) + tail(small(_('Back to the lobby'), 'relobby') + note(_('A new game uses new films first.'))));
}

// ---------- draw and tick
const YELLOW = [[255, 220, 46], [232, 168, 12], [184, 122, 0]];   // 30 s, 15 s, 0 s
function paper() {
  const at = S.screen === 'room' ? R.screen === 'game' ? G.phase : R.screen : '';
  if (at === 'end' || at === 'reveal') return 'var(--answer)';
  if (at !== 'question') return 'var(--vote)';
  const p = Math.max(0, Math.min(1, 1 - left() / 1000 / LIMIT)) * 2, k = Math.min(1, Math.floor(p)), a = YELLOW[k], b = YELLOW[k + 1];
  return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * (p - k))).join(',')})`;
}
const fresh = () => [R.code, R.screen, G?.i, G?.phase].join();      // a new page
const key = () => JSON.stringify(G ? [G.absent, G.sel, G.conf, G.ready, G.paused !== null] : [L, R.host, R.count, R.possible, R.starting, R.i, R.total]);   // the same page with changed parts
function draw(anew) {
  if (S.screen === 'room') { S.key = key(); S.fresh = fresh(); }
  const focus = document.activeElement?.dataset?.a, y = scrollY;
  app.innerHTML = `<div class="in">${(wide.matches ? WIDE : SCREENS)[S.screen]()}</div>`;
  app.className = S.screen === 'room' ? R.screen : S.screen; if (!anew) app.classList.add('still');
  tick(); if (anew) size(); else fitted();
  if (anew) scrollTo(0, 0); else { scrollTo(0, y); if (focus) document.querySelector(`[data-a="${focus}"]`)?.focus({ preventScroll: true }); }
}
let fitted = () => {};   // puts the sizes of this page back after a new drawing, so that nothing moves
function size() {   // short phones: first the posters and large heads become smaller, then the footer, then the answers
  // svh is the screen height with the browser bars visible: it stays the same when the bars hide, so the page does not change during a scroll
  const root = document.documentElement, V = el('svh').offsetHeight || innerHeight;
  if (wide.matches) {                                               // each page is 1200 x 680 and scales with the window. Only the library is longer, and scrolls
    const k = Math.min(root.clientWidth / 1200, V / 680, 2.4);
    fitted = () => {}; app.style.zoom = ''; app.classList.remove('tight');
    root.style.setProperty('--z', k); root.style.setProperty('--h', `${Math.max(680, Math.floor(V / k))}px`); return;
  }
  const z = Math.min(root.clientWidth, 430) / 390, H = Math.floor(V / z) - 1, all = (c, k) => document.querySelectorAll(c).forEach((e) => { e.style.zoom = k; });
  const timed = S.screen === 'room' && R.screen === 'game';
  root.style.setProperty('--z', z);
  const fits = (a, b, tight, c = 1, whole = 1) => { fitted = () => { root.style.setProperty('--h', `${Math.floor(H / whole)}px`); app.style.zoom = whole; all('.in', c); all('.shrink', a); all('.soft', b); app.classList.toggle('tight', tight); }; fitted(); return document.body.offsetHeight <= V; };
  if (S.screen === 'library') { fits(1, 1, false); return; }   // a long list always scrolls: do not measure it many times
  for (let k = 1; k > .62; k -= .05) if (fits(k, 1, false)) return;
  for (let k = 1; k > .89; k -= .04) if (fits(.6, k, true)) return;
  for (let k = .95; k > .79; k -= .03) if (fits(.5, k, true)) return;
  for (let k = .97; k > .87; k -= .03) if (fits(.5, .8, true, k)) return;
  // very short screens: the whole page becomes smaller. Timed pages always fit; the other pages scroll before their text is too small
  for (let k = .98; k > (timed ? .79 : .93); k -= .02) if (fits(.5, .8, true, .88, k)) return;
  if (!timed) fits(.5, .9, true);   // this page scrolls: keep its text readable
}
const heads = (l, w) => `<span style="display:flex">${l.map((i) => face(headOf(i), 'calm', w, 'margin-right:-3px')).join('')}</span>`;
const waiting = (l, x) => wide.matches ? WIDE.waiting(l, x) : box(`<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;height:100%"><div style="white-space:nowrap">${h(_('Waiting for {0}', plural(l.length, 'player')), 21, 0, 'h2')}${t(x, 15, 500, 3)}</div>${l.length < 5 ? heads(l, l.length > 2 ? 30 : 44) : ''}</div>`, 0, 0, '8px 14px');
function tick() {
  if (Net.lost()) return;
  app.style.background = document.body.style.background = paper();
  if (S.screen === 'reading') {
    const s = (Date.now() - S.t0) / 1500, f = S.file, c = f?.counts, part = (a) => c && s >= a;
    el('bar').style.width = `${Math.min(100, (c ? s : Math.min(s, .2)) * 100)}%`;
    put('rows', list([[_('Watched films'), c?.films], [_('Ratings'), c?.ratings], [_('Diary'), c && _('{0} entries', c.entries)], [_('Hearts'), c?.hearts]].map(([a, x], k) => check(a, part((k + 1) / 4) ? x : k === 0 || part(k / 4) ? _('reading') : _('next'), part((k + 1) / 4) || null)).join(''), 26));
    if (f && (s > 1.15 || !c)) page(f.state === 'complete' ? 'summary' : f.state);
  } else if (S.screen === 'room' && G?.paused === null && G.phase === 'question') {
    const v = G.voters, ok = done(), s = seconds(), wait = v.filter((i) => !ok.includes(i));
    put('clock', (wide.matches ? WIDE : { clock }).clock()); put('others', _('The others vote about you. {0} of {1} have confirmed.', ok.length, v.length));
    if (G.conf) put('wait', waiting(wait, _('You cannot change your vote now.')));
    else put('note', s > 5 ? _('{0} of {1} players have confirmed', ok.length, v.length) : `<span style="${wide.matches ? WIDE.last : 'background:#fff;box-shadow:0 0 0 5px #fff'}"><b>${plural(s, 'second')}.</b> ${_('At 0, your selection is your vote.')}</span>`);   // same height: nothing moves
  } else if (S.screen === 'room' && G?.paused === null) {
    const all = present(), ok = readyList(), s = seconds(), then = G.i + 1 === G.total ? _('Final ranking') : _('Next question'), soon = _('{0} in {1} s.', then, s);
    put('note', `${_('{0} of {1} are ready.', ok.length, all.length)} ${soon}`);
    put('wait', waiting(all.filter((i) => !ok.includes(i)), soon));
  }
}

// ---------- actions
const account = async (method, path, body) => { const r = await Net.ask(method, path, body); if (r.status === 200) ME = r.data.player; return r; };
const goHome = () => { leave(); S.note = ''; page('home', { after: '' }); };
async function create() { const r = await Net.ask('POST', 'rooms', {}); if (r.status === 200) stay(r); else thrown(r.status); }
const vote = (sel) => { mine.sel = sel; send(false); };
function send(confirm) {
  own(); draw();
  const ids = G.sel.map((i) => G.type === 4 ? i : L[i].id);
  act('select', { i: G.i, value: !ids.length ? null : G.type === 4 || G.type === 5 ? ids[0] : ids, confirm });
}
async function begin() {
  S.starting = true; draw(); const v = await act('start'); S.starting = false;
  if (S.screen !== 'room' || !R) return;
  if (v?.screen === 'end' && !v.starting) act('lobby'); else if (G === null) draw();   // the lobby shows why a new game is not possible
}
async function turnHead(d) {
  const f = freeHeads(), k = f[(f.indexOf(L[0].head) + d + f.length) % f.length]; L[0].head = k; draw(); act('head', { head: k });
}
const DO = {
  lang: (x) => { try { localStorage.lang = x; } catch { /* no storage: the language does not change */ } location.reload(); },
  home: goHome, credits: () => page('credits'), delete: () => page('delete'), login: () => page('login', { typed: '' }), import: () => page('import'), reimport: () => page('import', { after: 'profile' }), none: () => {},
  profile: async () => { page('profile', { feed: '' }); const was = JSON.stringify(ME); await account('GET', 'me'); if (S.screen !== 'profile') return; if (!ME) goHome(); else if (JSON.stringify(ME) !== was) draw(); },
  create: () => ME?.ready ? create() : page('import', { after: 'create' }),
  join: async () => {
    const code = el('code').value.trim().toUpperCase(), say = (x) => { document.querySelector('label[for=code]').textContent = x; el('code').focus(); };
    if (!/^[A-Z]{6}$/.test(code)) return say(_('Type the 6 letters'));
    S.note = '';
    if (!ME) return page('import', { after: 'join', code });
    const r = await Net.ask('POST', `rooms/${code}/join`, {});
    if (r.status === 404) say(_('No room has this code')); else if (r.status === 409) say(_('This room is full')); else if (r.status === 200) stay(r); else thrown(r.status);
  },
  dologin: async () => {
    const name = el('user').value.trim().slice(0, 30); if (!name) return el('user').focus();
    const r = await account('POST', 'login', { name });
    if (r.status !== 200) { S.typed = name; draw(); } else if (S.code) enter(S.code); else page('home');
  },
  select: () => { el('file').value = ''; el('file').click(); },
  saved: async () => {
    const f = S.file, r = await account('POST', 'import', { name: f.name, exported: f.exported, missing: null, films: f.films.map((x) => [x.title, x.year, x.rating, x.rewatch, x.heart]) });
    S.file = null; if (r.status !== 200) return page('invalid');
    if (S.after === 'create') create(); else if (S.after === 'join' && S.code) enter(S.code); else page(S.after === 'profile' ? 'profile' : 'home', { after: '' });
  },
  update: async (arg, b) => {
    b.disabled = true; put('feed', _('Reading your diary...'));
    const r = await account('POST', 'me/update', {}); S.feed = { 502: 'Letterboxd did not answer. Try again later.', 429: 'Wait one minute, then try again.' }[r.status] || '';
    if (S.screen === 'profile') draw();
  },
  library: async () => {
    const r = await Net.ask('GET', 'me/library');
    if (r.status === 200) page('library', { films: r.data.films.sort((a, b) => a[0].localeCompare(b[0], 'en') || a[1] - b[1]) }); else if (r.status === 409) page('closed'); else thrown(r.status);
  },
  togame: async () => { await account('GET', 'me'); if (ME?.room) enter(ME.room); else goHome(); },
  wipe: async () => { const r = await account('DELETE', 'me'); if (r.status === 409) return DO.profile(); ME = null; goHome(); },
  leave: () => { fetch(`/api/rooms/${S.code}/leave`, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => {}); goHome(); },
  copy: async () => {
    let x = _('Copied. Paste it in your browser');
    try { await navigator.clipboard.writeText(`https://${PAGE}`); } catch { x = PAGE; }
    put('copy', small(x, 'copy'));
  },
  share: async () => {
    const url = `${location.origin}/${R.code}`, say = (x) => { S.shared = x; put('share', small(x, 'share')); };
    if (navigator.share && !wide.matches) { try { await navigator.share({ title: 'Who rated this?', text: `${_('Room code')}: ${R.code}`, url }); } catch { /* closed */ } return; }
    try { await navigator.clipboard.writeText(url); say(wide.matches ? _('Link copied. Send it to your friends') : _('Copied. Send it to your friends')); } catch { say(_('Tell your friends the code {0}', R.code)); }
  },
  prev: () => turnHead(-1), next: () => turnHead(1), start: begin, again: begin, relobby: () => act('lobby'),
  pick: (i) => { i = +i; vote(G.sel.includes(i) ? G.sel.filter((x) => x !== i) : [...G.sel, i]); },
  duo: (i) => vote([+i]), rate: (v) => vote([+v]),
  confirm: () => { mine.sel = G.sel; mine.conf = true; send(true); },
  continue: () => { mine.ready = true; own(); S.key = key(); el('act').innerHTML = '<div id="wait"></div>'; tick(); act('continue', { i: G.i }); },
  retry: () => Net.again(),
};
const lost = () => { el('net').innerHTML = wide.matches ? WIDE.lost() : `${h(_('No connection'), 24, 0, 'h2')}${t(_('Your phone tries again every few seconds. Your score is safe.'), 17, 500, 4)}<div style="margin-top:12px">${small(_('Try again now'), 'retry')}</div>`; };
lost();
Net.changed = () => { el('net').hidden = !Net.lost(); };

async function read(file) {
  const t0 = Date.now(); page('reading', { t0, file: null, fileName: file.name });
  let f; try { f = Import.readExport(new Uint8Array(await file.arrayBuffer()), file.name); } catch { f = { state: 'invalid' }; }
  if (S.screen !== 'reading' || S.t0 !== t0) return;   // cancelled
  S.file = f;
  if (f.state === 'incomplete') {                      // the username is known now: the friends in the lobby see what is missing
    await account('POST', 'import', { name: f.name, exported: f.exported, missing: f.missing, films: [] });
    if (S.after === 'join' && S.code && ME) Net.ask('POST', `rooms/${S.code}/join`, {}).then((r) => { if (r?.status === 200 && S.after === 'join') { S.live = true; follow(S.code); } });
  }
}
el('file').addEventListener('change', (e) => { if (e.target.files[0]) read(e.target.files[0]); });
// Drop the file on an import page.
const mayDrop = () => ['import', 'invalid', 'incomplete'].includes(S.screen) && !Net.lost(), over = (on) => el('drop')?.classList.toggle('over', on);
document.addEventListener('dragover', (e) => { e.preventDefault(); if (mayDrop()) over(true); else e.dataTransfer.dropEffect = 'none'; });
document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) over(false); });
document.addEventListener('drop', (e) => {
  e.preventDefault(); over(false); const f = e.dataTransfer.files[0]; if (!f || !mayDrop()) return;
  if (/\.zip$/i.test(f.name)) read(f); else page('invalid', { fileName: f.name });
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
  const [a, arg] = b.dataset.a.split(':'); if (Net.lost() && a !== 'retry') return;
  DO[a](arg, b);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('input.field')) DO[e.target.id === 'code' ? 'join' : 'dologin'](); });
document.addEventListener('change', (e) => { if (e.target.name === 'n') { R.count = +e.target.value; draw(); act('count', { count: R.count }); } });
// Slide a finger across the stars.
let sliding = false;
const slide = (e) => { const v = document.elementFromPoint(e.clientX, e.clientY)?.dataset?.v; if (v && !Net.lost() && G?.phase === 'question' && !G.conf && G.sel[0] !== +v) DO.rate(v); };
document.addEventListener('pointerdown', (e) => { sliding = !!e.target.closest('#rate'); });
// The stars are drawn again while the finger moves, so listen on the touched element itself: it gets the events also after it left the page.
document.addEventListener('touchstart', (e) => { if (e.target.closest('#rate')) e.target.addEventListener('touchmove', (m) => slide(m.touches[0]), { passive: true }); }, { passive: true });
document.addEventListener('pointermove', (e) => { if (sliding && e.pointerType === 'mouse' && e.buttons & 1) slide(e); });
let width = innerWidth;
addEventListener('resize', () => { if (innerWidth !== width || !document.activeElement?.matches('input')) { width = innerWidth; size(); } });
wide.addEventListener('change', () => { lost(); draw(true); });     // the window became wide or narrow
document.fonts?.ready.then(size);

// ---------- open the app: directly back to the room, or to the page that was open before a reload
{
  const code = location.pathname.slice(1).toUpperCase(), was = history.state?.s, after = history.state?.after || '';
  S.code = code; S.after = after;
  draw(true);
  if (ME && code && (ME.ready || was !== 'import')) enter(code, 'replaceState');
  else if (ME?.room && !code) enter(ME.room, 'replaceState');
  else if (was === 'import' || PASSING.includes(was)) page('import', { after }, 'replaceState');
  else if (was === 'credits' || was === 'login' && !ME || ME && ['profile', 'delete'].includes(was)) page(was, {}, 'replaceState');
}
setInterval(tick, 200);
