// The screens on a computer: the approved desktop prototype. The parts are in ui.js, the state and the words in app.js. Each page is 1200 x 680, and size() scales it to the window.
const WIDE = (() => {
  const CARD = 330, GAME = 740;                                     // the film on the left, the game on the right
  const pg = (x, s = '') => `<div class="pg" style="${s}">${x}</div>`;
  const col = (w, x, s = '') => `<div class="col" style="width:${w}px;${s}">${x}</div>`;
  const down = (...x) => `<div class="down">${x.join('')}</div>`;   // stays at the bottom of its column
  const pair = (a, b) => `<div class="pair">${a}${b}</div>`;
  const hero = (k, m, w, r) => `<div aria-hidden="true" style="align-self:center;margin:0 auto;transform:rotate(${r}deg)">${face(k, m, w)}</div>`;
  const bigList = (x) => `<div style="zoom:1.12">${list(x, 0)}</div>`;
  const letters = (x, maxH, seed, w, tag = 'span', s = '') => `<${tag} aria-label="${x}" style="display:block;margin:0;${s}">${fit(x, maxH, seed, w)}</${tag}>`;
  const say = (a, b) => box(h(a, 25, 0, 'h2') + t(b, 19, 500, 6), 0, 0, '20px 24px 22px');
  const ruler = document.createElement('canvas').getContext('2d');
  function oneLine(name, w, max) {                                  // the size of a name on one line. A name with many wide letters is smaller than usual
    ruler.font = "700 100px 'Zilla Slab',serif";
    return Math.min(max, Math.round(w / (name.length * .54) * 2) / 2, w / ruler.measureText(name).width * 100);
  }

  // ---------- parts of the game
  function card(f) {                                                // the same place and the same size on the question and on the result
    const n = f.t.length;
    if (!f.img) return col(CARD, `<div style="background:#fff;height:495px;padding:44px 28px;clip-path:polygon(0 1.5%,98.5% 0,100% 98%,1.5% 100%);overflow-wrap:anywhere">${h(esc(f.t), n < 31 ? 54 : n < 90 ? 36 : 24)}${t(f.y, 30, 500, 16)}</div>`);
    return col(CARD, poster(f, CARD) + `<h1 style="margin:12px 0 0;font-size:${n < 31 ? 27 : n < 50 ? 22 : 18}px;line-height:1.08;letter-spacing:-.4px;font-weight:700">${esc(f.t)} <span style="font-weight:500">${f.y}</span></h1>`);
  }
  const ask = (a, b, after = '', w = 570) => `<h2 aria-label="${a} ${b.toLowerCase()} ${after}" style="margin:0;font-size:36px;line-height:1;font-weight:700;letter-spacing:-.6px">${a}<span style="display:flex;align-items:center;gap:14px;margin:10px 0 0 -4px">${fit(b, 96, 3, w)}${after && `<span style="white-space:nowrap">${after}</span>`}</span></h2>`;
  function strip(i, name, k, on, absent, H, fw) {
    return `<button type="button" class="tap paper" data-a="pick:${i}" aria-pressed="${on}" style="height:${H}px"><span class="cut" style="position:absolute;inset:9px 0 0 0;background:${on ? '#000' : '#fff'};clip-path:${CUTS[i % 4]};rotate:${[-.8, .7, .6, -.7, -.5, .9, .7, -.6][i]}deg"></span><span style="position:relative;margin-left:4px;width:${fw}px;flex:none;transform:rotate(${absent ? 0 : [-6, 5, 4, -5, -4, 6, -5, 4][i]}deg)">${absent ? gone(fw - 6) : face(k, on ? 'shout' : 'calm', fw)}</span><span style="position:relative;flex:1;padding:8px 0 0 14px;text-align:left;font-weight:700;font-size:${oneLine(name, 310 - fw, 27)}px;line-height:1;letter-spacing:-.4px;white-space:nowrap;color:${on ? '#fff' : '#000'}">${name}${absent ? '<span style="display:block;font-size:17px;font-weight:500;margin-top:4px">' + _('absent') + '</span>' : ''}</span>${on ? `<span style="position:absolute;right:14px;bottom:10px">${cross(18)}</span>` : ''}</button>`;
  }
  const plain = (i, name, k, sub, m) => `<li style="position:relative;height:78px;display:flex;align-items:center"><span style="position:absolute;inset:7px 0 0 0;background:#fff;clip-path:${CUTS[i % 4]};transform:rotate(${[-1, .8, .8, -.8, -.6, 1, 1, -.8][i] * .6}deg)"></span><span style="position:relative;margin-left:4px;width:66px;flex:none">${face(k, m, 66)}</span><span style="position:relative;padding:7px 0 0 12px;font-weight:700;font-size:${oneLine(name, 222, 23)}px;line-height:1;letter-spacing:-.4px;white-space:nowrap">${name}${sub && `<span style="display:block;font-size:17px;font-weight:500;letter-spacing:-.2px;margin-top:3px">${sub}</span>`}</span></li>`;
  const DUOS = [[0, 26, 350, 278, DUO[0][4], -1.8, 196, -9, '44%', -3], [382, 0, 358, 310, DUO[1][4], 1.6, 216, 7, '53%', 2]];
  function duo(p, i, name, k, on, still) {
    const [x, y, w, H, cut, a, hw, ha, nl, na] = DUOS[p], tag = still ? 'div' : 'button';
    return `<${tag} ${still ? '' : `type="button" class="tap paper" data-a="duo:${i}" aria-pressed="${on}"`} style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${H}px"><span class="cut" style="position:absolute;inset:22px 0 0 0;background:${on ? '#000' : '#fff'};clip-path:${cut};rotate:${a}deg"></span><span style="position:absolute;left:${nl};top:${[0, -4][p]}px;margin-left:${-hw / 2}px;width:${hw}px;transform:rotate(${ha}deg)">${face(k, on ? 'shout' : 'calm', hw)}</span><span style="position:absolute;left:${nl};bottom:${[26, 32][p]}px;transform:translateX(-50%) rotate(${na}deg);font-weight:700;font-size:${Math.min(480 / name.length, oneLine(name, 262, 30))}px;line-height:1.2;letter-spacing:-.4px;white-space:nowrap;color:${on ? '#fff' : '#000'}">${name}</span></${tag}>`;
  }
  const clock = () => tiles(String(seconds()), 84, 4).svg.replace('width:100%;height:auto', 'width:138px;height:98px').replace('<svg', '<svg preserveAspectRatio="xMaxYMid"');
  const pause = () => box(h(_('The game is paused'), 25, 0, 'h2') + t(_('It continues when one more player is here.'), 18, 500, 3), 0, 0, '12px 22px 14px');

  // ---------- screens that do not change much
  const logo = () => `<h1 aria-label="Who rated this?" style="margin:0 0 0 -6px">${fit('WHO', 400, 5, 344)}${fit('RATED', 400, 8, 490, 'margin:5px 0 0 42px')}${fit('THIS?', 400, 11, 428, 'margin:5px 0 0 168px')}</h1>`;
  const audience = () => `<div aria-hidden="true" style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:auto">${[[0, 14], [5, 0], [1, 22], [4, 6], [2, 18], [3, 0], [6, 20], [7, 8]].map(([k, y]) => `<div style="margin-bottom:${y}px">${live(k, 128, 2)}</div>`).join('')}</div>`;
  const section = (a, b, c) => `<div style="border-top:2px solid #000;padding:22px 0 26px;display:grid;grid-template-columns:minmax(0,1fr) 230px;gap:28px;align-items:center"><div>${h(a, 25, 0, 'h2')}${t(b, 18, 500, 5)}</div>${c}</div>`;
  const deleteMine = (x) => section(_('Delete my data'), ME.playing ? _('You can do this when your game has ended.') : x, small(_('Delete my data#button'), 'delete').replace('<button', `<button ${ME.playing ? 'disabled style="opacity:.45"' : ''}`));
  const number = (x, l, k) => `<div><div style="height:98px;display:flex;align-items:flex-end">${digits(x, 88, k, 258)}</div>${t(l, 23, 700, 8)}</div>`;

  const steps = () => [[_('Open Letterboxd'), t(_('Log in there if it asks you.'), 19, 500, 4) + `<div style="margin-top:12px;width:300px">${small(_('Open the data page'), 'https://letterboxd.com/settings/data/')}</div>`], [_('Click &quot;Export your data&quot;'), t(_('Your computer saves a ZIP file. Do not open it.'), 19, 500, 4)], [_('Come back and select the ZIP'), t(_('It is in your Downloads folder. Its name starts with &quot;letterboxd&quot;.'), 19, 500, 4)]];
  function dropped() {                                              // the place for the file, or what is wrong with the last one
    const few = S.bad?.state === 'few', select = (x) => `<div style="width:340px;margin-top:16px">${big(x, 'select')}</div>`;
    if (!S.bad) return `<div style="transform:rotate(6deg)">${face(3, 'win', 170)}</div>${h(_('Drop your ZIP file here'), 31, 22, 'h2')}${t(_('or'), 19, 500, 12)}${select(_('Select my ZIP file'))}`;
    return `<div role="alert" style="padding:0 36px;display:flex;flex-direction:column;align-items:center">${face(few ? 7 : 2, few ? 'huh' : 'lose', 130)}${h(few ? _('You need 20 rated films') : _('This is not a Letterboxd export'), 29, 14, 'h2')}${t(few ? _('Your file has {0} of {1}. Rate more films on Letterboxd, then export your data again.', S.bad.counts.ratings, HALF) : _('Select the ZIP file whose name starts with &quot;letterboxd&quot;. If your computer made a folder from it, export the file again.'), 18, 500, 10)}</div>${select(_('Select a different file'))}`;
  }

  // ---------- lobby
  const started = () => pg(t(_('Room code'), 21, 700) + letters(R.code, 170, 6, 700, 'h1', 'margin:8px 0 0 -6px') + h(_('The game started without you'), 46, 40) + t(_('You can play in the next game. Keep this page open: you come into the lobby automatically.'), 21, 500, 14, 'max-width:640px')
    + `<div style="margin-top:36px">${box(`<div style="display:flex;justify-content:space-between;align-items:center"><div>${h(_('Question {0} of {1}', R.i + 1, R.total), 31, 0, 'h2')}${t(plural(n(), 'player'), 21, 500, 6)}</div><span style="display:flex;gap:12px">${range0().map((i) => face(headOf(i), 'calm', n() > 7 ? 84 : 92)).join('')}</span></div>`, 0, 0, '16px 32px 18px')}</div>` + down(`<div style="width:300px">${small(_('Leave the room'), 'leave')}</div>`), 'flex-direction:column');
  function lobby() {
    const host = isHost(), many = freeHeads().length > 1, no = blocked();
    const side = (a, lab, d) => many ? `<button type="button" class="side" data-a="${a}" aria-label="${lab}" style="clip-path:${a === 'prev' ? 'polygon(6% 0,100% 5%,94% 100%,0 93%)' : 'polygon(0 6%,95% 0,100% 94%,5% 100%)'}"><svg aria-hidden="true" width="24" height="28" viewBox="0 0 24 28"><path d="${d}" fill="#fff"/></svg></button>` : '';
    const me = `<div style="margin-top:16px;height:122px;background:#fff;clip-path:polygon(0 3%,99.5% 0,100% 96%,.7% 100%);display:flex;align-items:center;gap:14px;padding:0 24px 0 20px">${side('prev', _('Previous character'), 'M17 1 2 15 19 27 16 14Z')}<span role="img" aria-label="${_('{0} character', _(COLOR[headOf(0)]))}" style="flex:none;width:104px">${face(headOf(0), moodOf(L[0]), 104)}</span>${side('next', _('Next character'), 'M6 2 22 13 5 27 9 14Z')}<div style="min-width:0;padding-left:12px"><div style="font-weight:700;font-size:${oneLine(L[0].name, many ? 290 : 440, 29)}px;letter-spacing:-.4px;line-height:1.05">${L[0].name}</div><div style="font-size:20px;font-weight:500;line-height:1.15;margin-top:5px">${host ? _('you, host') : _('you')}${many ? '' : _('. All 8 characters are in use.')}</div></div></div>`;
    const radios = `<fieldset style="border:0;margin:0;padding:0"><legend style="font-size:21px;font-weight:700;padding:0;margin-bottom:8px">${_('Number of questions')}</legend><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">${[10, 15, 20].map((x, k) => `<label class="num${x === R.count ? ' on' : ''}" style="clip-path:${CUTS[k]}"><input type="radio" name="n" value="${x}" ${x === R.count ? 'checked' : ''}>${x}</label>`).join('')}</div></fieldset>`;
    const slot = !host ? box(t(_('Waiting for {0} to start the game.', `<b>${R.hostName}</b>`), 21), 0) : no ? box(h(no[0], 23, 0, 'h2') + t(no[1], 18, 500, 4), 0, 0, '14px 20px 16px') : start();
    return pg(col(440, t(_('Room code'), 21, 700) + `<div style="height:124px;margin-top:8px">${letters(R.code, 118, 6, 440, 'h1', 'margin-left:-5px')}</div>` + `<div id="share">${small(S.shared || _('Copy the link'), 'share')}</div>` + `<div style="margin-top:44px">${host ? radios : t(plural(R.count, 'question'), 25, 700)}</div>` + down(`<div class="slot">${slot}</div><div style="margin-top:12px">${small(_('Leave the room'), 'leave')}</div>`))
      + col(630, h(n() === 1 ? _('You are the first player') : _('{0} players are here', n()), 31, 0, 'h2') + me + `<ul style="list-style:none;padding:0;margin:14px 0 0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 14px;grid-auto-rows:78px">${range0().slice(1).map((i) => plain(i, L[i].name, headOf(i), L[i].id === R.host ? _('host') : '', moodOf(L[i]))).join('')}</ul>`));
  }

  // ---------- question
  function question() {
    const P = names(), sel = G.sel, N = n(), still = !mayVote();
    let top, body;
    if (G.type === 4) {
      const r = sel[0] || 0;
      top = ask(_(G.who ? 'What rating did' : 'What rating did#you'), G.who === 0 ? _('YOU#rating') : P[G.who].toUpperCase(), _('give this film?'), 330);
      body = `<div style="height:336px;display:flex;align-items:center;justify-content:space-between"><span style="flex:none;width:170px;transform:rotate(-5deg)">${face(headOf(G.who), ratingMood(r), 170)}</span><div style="width:548px">${rate(r)}</div></div>`;
    } else if (G.type === 5) {
      const [a, b] = G.pair[1] === 0 ? [0, G.pair[0]] : G.pair;
      top = ask(still ? _('You and {0} disagree.', P[b]) : _('They disagree on this film.'), _('WHO LIKED IT MORE?'));
      body = `<div style="position:relative;height:310px">${duo(0, a, you(a), headOf(a), sel[0] === a, still)}${duo(1, b, you(b), headOf(b), sel[0] === b, still)}</div>`;
    } else {
      top = { 1: () => ask(_('Who gave this film'), starWords(G.v) + _('?')), 2: () => ask(_('Who has watched'), _('THIS FILM?')), 6: () => ask(_('Who gave this film'), _('A LIKE?')) }[G.type]();
      const H = N > 6 ? 78 : N > 4 ? 104 : 140, fw = N > 6 ? 68 : N > 4 ? 90 : 122;
      body = `<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:${N > 6 ? 9 : 14}px 14px">${range(N).map((i) => strip(i, P[i], headOf(i), sel.includes(i), G.absent.includes(i), H, fw)).join('')}</div>`;
    }
    if (G.conf || G.paused !== null) body = body.replace(/type="button"/g, 'type="button" disabled');   // the answers stay where they are
    const act = G.paused !== null ? pause() : still ? box(h(_('You do not vote on this one'), 25, 0, 'h2') + '<p id="others" style="margin:3px 0 0;font-size:18px"></p>', 0, 0, '12px 22px 14px') : G.conf ? '<div id="wait"></div>' : big(sel.length ? _('Confirm vote') : _('Confirm no vote'), 'confirm') + note('');
    return pg(card(G.film) + col(GAME, `<div class="top"><div>${top}</div><div style="text-align:right;font-size:18px;font-weight:500;line-height:1.3;white-space:nowrap"><div role="timer" aria-label="${_('seconds left')}" id="clock">${clock()}</div>${_('seconds left')}<br>${_('Question {0} of {1}', G.i + 1, G.total)}</div></div>${body}<div class="act" id="act">${act}</div>`));
  }

  // ---------- reveal
  function row(k, x, oldAt, H) {
    const i = x.i, name = names()[i], p = G.pts[i] || 0, w = Math.min(44, H - 6), notes = notesOf(i), size = oneLine(name, 172, 20), d = (oldAt - k) * H;
    return `<li class="${d ? 'mv' : ''}" style="--d:${d}px;position:relative;z-index:${d > 0 ? 2 : 1};background:var(--answer);display:grid;grid-template-columns:56px 178px minmax(0,1fr) auto 46px 38px;gap:9px;align-items:center;height:${H}px;border-top:2px solid #000"><span style="display:flex;justify-content:center">${G.absent.includes(i) ? gone(H - 8) : face(headOf(i), p > 0 ? 'win' : p < 0 ? 'lose' : 'calm', H - 8)}</span><div style="white-space:nowrap;line-height:1.1"><div style="font-weight:700;font-size:${size}px;letter-spacing:-.3px">${several() && G.ans.includes(i) ? `<span style="background:#fff;padding:0 6px 2px;margin-left:-6px;clip-path:${CUTS[k % 4]}">${name}</span>` : name}</div>${notes && `<div style="font-size:15px;font-weight:500">${notes}</div>`}</div><div style="display:flex;align-items:center;font-size:18px;font-weight:500;letter-spacing:-.2px;white-space:nowrap">${voted(i, { guess: '0 9px 0 7px', star: 20, gap: 7, heads: [w, 36, 28] })}</div><div>${chip(p, k)}</div><div style="text-align:right;font-weight:700;font-size:25px">${minus(x.total)}</div><div>${arrow(oldAt - k)}</div></li>`;
  }
  function revealed() {
    const P = names(), ans = G.ans, nameOr = (i) => i === 0 ? _('YOU') : P[i].toUpperCase(), M = 'margin:10px 0 0 -4px', H1 = (x) => h(x, 36, 0, 'h2');
    const two = (l, m) => `<div aria-hidden="true" style="display:flex">${l.map((i, k) => `<span style="margin-left:${k ? -4 : 0}px;transform:rotate(${k % 2 ? 6 : -7}deg)">${face(headOf(i), m, 108)}</span>`).join('')}</div>`;
    let a, b = '';
    if (G.type === 4) { a = H1(_(G.who ? '{0} gave it {1}' : 'You gave it {1}', P[G.who], num(ans))) + `<div style="display:flex;align-items:center;gap:26px;margin-top:12px">${fit(num(ans), 88, 4, 150, 'margin-left:-4px')}${stars(ans, 56)}</div>`; b = two([G.who], 'win'); }
    else if (G.type === 5) { a = H1(_(ans ? '{0} liked it more' : 'You liked it more', P[ans])) + letters(nameOr(ans), 92, 12, 490, 'p', M); b = `<div style="display:flex;gap:10px">${[ans, G.pair.find((p) => p !== ans)].map((i, k) => `<div style="width:112px;text-align:center">${face(headOf(i), k ? 'lose' : 'win', 88, 'margin:0 auto')}<div style="margin-top:6px">${stars(G.stars[i], 20)}</div></div>`).join('')}</div>`; }
    else {
      const { c, found, head, line } = told();
      const shown = c === 1 ? letters(nameOr(ans[0]), found ? 92 : 66, 6, 500, 'p', M) : c === 2 ? `<p aria-label="${P[ans[0]]}, ${P[ans[1]]}" style="${M};display:flex;gap:12px;align-items:center">${fit(nameOr(ans[0]), 62, 6, 235)}${fit(nameOr(ans[1]), 62, 12, 235)}</p>` : '';
      if (!found) { a = H1(head) + shown + t(line, 22, 700, 8); b = two([0, 2], 'lose'); }
      else if (c < 3) { a = H1(head) + shown; b = two(ans, 'shout'); }
      else a = H1(head) + `<div aria-hidden="true" style="display:flex;gap:4px;margin:8px 0 0 -6px">${ans.map((i) => face(headOf(i), 'shout', Math.min(94, 660 / c))).join('')}</div>`;
    }
    const H = n() > 6 ? 44 : n() > 4 ? 58 : 72;
    return pg(card(G.film) + col(GAME, `<div class="top" style="margin-bottom:8px"><div>${a}</div>${b}<span style="position:absolute;right:47px;bottom:0;font-size:18px;font-weight:500">${_('Total')}</span></div><ol style="list-style:none;margin:0;padding:0;border-bottom:2px solid #000">${G.ranking.map((x, k) => row(k, x, G.old.indexOf(x.i), H)).join('')}</ol><div class="act" id="act">${G.paused !== null ? pause() : G.ready ? '<div id="wait"></div>' : big(_('Continue'), 'continue') + note('')}</div>`));
  }

  // ---------- end
  function end() {
    const P = names(), r = R.ranking.map((x) => ({ ...x, i: place(x.id) })), win = r.filter((x) => x.place === 1), w = win.length, last = r.at(-1).place, H = n() > 6 ? 56 : n() > 4 ? 72 : 84;
    const top = w === 1 ? h(win[0].i ? _('The winner is') : _('You win!'), 46) + letters(P[win[0].i].toUpperCase(), 130, 5, 440, 'p', 'margin:16px 0 0 -5px') + t(pts(win[0].total), 27, 700, 16) + `<div style="margin:auto auto 26px">${dance(headOf(win[0].i), 250)}</div>`
      : h(winners(w), 46) + (w === 2 ? `<p aria-label="${P[win[0].i]}, ${P[win[1].i]}" style="margin:20px 0 0 -5px">${fit(P[win[0].i].toUpperCase(), 90, 6, 380)}${fit(P[win[1].i].toUpperCase(), 90, 12, 380, 'margin:12px 0 0 60px')}</p>` : '') + `<div aria-hidden="true" style="display:flex;flex-wrap:wrap;justify-content:center;gap:36px ${w === 2 ? 56 : 40}px;margin:auto">${win.map((x) => dance(headOf(x.i), w === 2 ? 172 : w < 5 ? 150 : 105)).join('')}</div>`;
    const lobbyButton = small(_('Back to the lobby'), 'relobby'), again = R.starting || S.starting ? big(_('Starting...'), 'none').replace('<button', '<button disabled') : big(_('Play again'), 'again');
    return pg(col(440, top) + col(630, `<ol style="list-style:none;margin:0;padding:0;border-bottom:2px solid #000">${r.map((x, k) => `<li style="display:grid;grid-template-columns:62px 76px minmax(0,1fr) auto;gap:12px;align-items:center;height:${H}px;border-top:2px solid #000"><span style="display:flex;justify-content:center">${tile(String(x.place), Math.min(50, H - 14), k + 40)}</span>${face(headOf(x.i), x.place < 3 ? 'win' : x.place < last ? 'calm' : 'lose', H - 12)}<div style="font-weight:700;font-size:25px;letter-spacing:-.3px;white-space:nowrap">${P[x.i]}${x.i ? '' : ' <span style="font-weight:500">(' + _('you') + ')</span>'}</div><b style="font-size:32px">${minus(x.total)}</b></li>`).join('')}</ol>`
      + down(isHost() ? pair(again, lobbyButton) + `<div style="margin-top:12px">${note(_('A new game uses new films first.'))}</div>` : pair(box(t(_('Waiting for {0}, the host, to start a new game.', `<b>${R.hostName}</b>`), 19), 0, 0, '12px 18px 13px'), lobbyButton))));
  }

  return {
    home: () => `<svg id="rays" aria-hidden="true" viewBox="-480 -300 960 600" preserveAspectRatio="xMidYMid slice"><path d="${RAYS}" fill="#fbcf45"/></svg>`
      + pg(`${dot()}${languages()}<div style="display:flex;justify-content:space-between;align-items:center"><div>${logo()}</div><div style="width:420px">${big(_('Create a game'), 'create')}<div style="display:flex;gap:10px;align-items:flex-end;margin-top:24px"><div style="flex:1">${field('code', _(S.note || 'Room code'), S.code, _('6 letters'), 'text-transform:uppercase;letter-spacing:2px')}</div><div style="width:122px" class="join">${small(_('Join'), 'join', true)}</div></div>`
      + `<div style="display:flex;justify-content:space-between;align-items:center;margin-top:24px"><div style="width:288px">${ME ? small(`${face(myHead(), 'win', 42, 'margin-right:10px')}${_('My profile')}`, 'profile') : small(_('I played before'), 'name')}</div>${link(_('Credits'), 'credits')}</div></div></div>${audience()}`, 'flex-direction:column'),
    name: () => pg(col(600, back(...before()) + h(_('What is your Letterboxd username?'), 46, 34) + t(_('We get your films from your public profile. No password and no file are necessary.'), 21, 500, 14) + `<div style="margin:30px 0 26px">${username()}</div>` + box(t(_('Everybody can use any public username. Use your own: the game shows this name.'), 18), 0, 1) + down(`<div style="width:340px">${big(_('Get my films'), 'films')}</div>`)) + hero(7, 'wink', 340, -7)),
    getting: () => { const cancel = down(`<div style="display:flex;align-items:center;gap:22px"><div style="width:220px">${small(_('Cancel'), 'cancel')}</div>${t(_('Keep this page open.'), 19)}</div>`);
      return S.job?.state === 'queued' ? pg(col(600, h(queue()[0], 46, 64) + t(queue()[1], 21, 500, 14) + cancel) + `<div aria-hidden="true" style="display:flex;gap:20px;align-self:center;margin:0 auto">${face(1, 'calm', 200)}${live(5, 230, 1.5, THINKING)}</div>`)
        : pg(col(660, t(_('We get the films of'), 23) + `<div style="margin-top:8px">${letters(esc(S.typed.toUpperCase()), 130, 7, 660, 'h1', 'margin-left:-6px')}</div>` + bar(58) + `<div style="height:24px"></div>${bigList(progress())}` + cancel) + `<div aria-hidden="true" style="align-self:center;margin:0 auto;transform:rotate(4deg)">${live(5, 330, 1.5, READING)}</div>`); },
    ready: () => pg(t(_('These are the films of'), 23) + `<div style="height:168px;margin-top:8px">${letters(S.job.name.toUpperCase(), 164, 7, 1112, 'h1', 'margin-left:-6px')}</div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin-top:26px">${number(S.job.films, _('films'), 3)}${number(S.job.ratings, _('ratings'), 5)}${number(S.job.hearts, _('likes'), 12)}</div>`
      + `<div style="display:grid;grid-template-columns:1fr 1fr;gap:50px;align-items:end;margin-top:auto">${say(_('You are ready to play'), _('To play on your phone, type this username there.'))}<div style="display:grid;gap:12px">${big(_('Continue'), 'mine')}${small(_('This is not me'), 'notme')}</div></div>`, 'flex-direction:column'),
    failed: () => { const [a, b] = reason(), [k, m] = REASONS[S.job.error] || [2, 'lose'];
      return pg(col(600, back(...before()) + h(a, 46, 34) + '<div style="height:30px"></div>' + (few() ? bigList(has()) : S.after === 'profile' ? '' : username()) + `<div style="margin-top:30px">${say(_('What to do'), byFile() ? `${b} ${_('Or use the file that you can export from Letterboxd.')}` : b)}</div>` + down(byFile() ? pair(big(_('Try again'), 'films'), small(_('Use my Letterboxd file'), 'file')) : `<div style="width:340px">${big(_('Try again'), 'films')}</div>`)) + hero(k, m, 340, 8)); },
    file: () => pg(col(600, back(_('Back'), 'failed') + h(_('Get your films from a file'), 42, 20) + t(_('Use a computer for this: the Letterboxd export does not work on phones.'), 21, 500, 10) + `<ol style="list-style:none;margin:14px 0 0;padding:0">${steps().map(([a, b], i) => `<li style="display:grid;grid-template-columns:76px 1fr;gap:16px;margin-top:26px"><span aria-hidden="true">${tile(String(i + 1), 76, i + 4)}</span><div style="padding-top:4px">${h(a, 27, 0, 'h2')}${b}</div></li>`).join('')}</ol>`)
      + col(450, `<div id="drop">${dropped()}</div>` + down(t(_('Or try the normal import again in 5 minutes: go back and select &quot;Try again&quot;.'), 18, 700) + t(_('Only your username, film titles, years, ratings and likes leave your computer.'), 18, 500, 8)))),
    profile: () => pg(col(420, back(_('Home'), 'home') + `<div style="margin:26px 0 0 -8px">${face(myHead(), 'calm', 220)}</div>` + letters(ME.name.toUpperCase(), 90, 7, 420, 'h1', 'margin:22px 0 0 -4px') + t(counts(), 21, 700, 18) + `<div style="margin-top:24px">${small(_('Open my library'), 'library', true)}</div>`)
      + col(630, `<div style="border-bottom:2px solid #000;margin-top:54px">${section(_('Update my films'), updateText(), updateButton())}${deleteMine(_('This removes all your films from the server.'))}</div>`)),
    delete: () => pg(col(600, back(_('Profile'), 'profile') + h(_('Delete all your data?'), 46, 34) + '<div style="height:28px"></div>' + bigList(check(_('Your films'), _('deleted'), false) + check(_('Your ratings and likes'), _('deleted'), false) + check(_('Your username'), _('deleted'), false)) + t(_('You cannot undo this. To play again, type your username again. Your Letterboxd account does not change.'), 21, 500, 26) + down(pair(big(_('Keep my data'), 'profile'), small(_('Delete everything'), 'wipe')))) + hero(myHead(), 'lose', 340, -6)),
    library: () => pg(back(_('Profile'), 'profile') + `<div style="display:flex;justify-content:space-between;align-items:flex-end;margin:16px 0 22px"><div>${h(_('My library'), 46)}${t(_('{0}. Only you can see this list.', plural(S.films.length, 'film')), 21, 500, 8)}</div><div style="display:flex;gap:8px;align-items:center;font-size:18px;font-weight:500">${HEART} ${_('liked')}</div></div><ul class="${S.films.length > 300 ? 'long' : ''}" style="list-style:none;margin:0;padding:0;columns:2;column-gap:50px">${S.films.map(([a, y, r, he]) => `<li style="break-inside:avoid;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:14px;align-items:center;min-height:56px;padding:4px 0;border-top:2px solid #000"><div style="font-size:${a.length > 50 ? 16 : 19}px;font-weight:700;line-height:1.1;letter-spacing:-.2px;overflow-wrap:anywhere">${esc(a)} <span style="font-weight:500">${y ?? ''}</span></div><div style="display:flex;align-items:center;gap:8px;font-size:18px;font-weight:500">${r ? stars(r / 2, 18) : _('Not rated')}<span style="width:19px;display:flex">${he ? HEART : ''}</span></div></li>`).join('')}</ul>`, 'flex-direction:column;justify-content:flex-start;height:auto;min-height:600px'),
    closed: () => pg(col(640, back(_('Profile'), 'profile') + letters(_('CLOSED'), 190, 9, 640, 'h1', 'margin:40px 0 0 -6px') + h(_('Your library shows the answers'), 42, 40, 'h2') + t(_('You are in a game now. The library opens again when the game ends.'), 21, 500, 14) + down(`<div style="width:400px">${big(_('Back to the game'), 'togame')}</div>`)) + hero(4, 'shout', 350, 6)),
    credits: () => pg(col(440, back(_('Home'), 'home') + `<div style="background:#0d253f;margin-top:34px;height:400px;display:flex;align-items:center;justify-content:center;clip-path:${CUTS[0]}"><svg role="img" aria-label="TMDB, The Movie Database" width="280" height="280" viewBox="0 0 24 24"><path d="${TMDB}" fill="#01b4e4"/></svg></div>`) + col(610, h(_('Credits'), 46, 78) + t('This product uses the TMDB API but is not endorsed or certified by TMDB.', 30, 700, 26) + t(_('The film posters come from TMDB.'), 21, 500, 26) + t(_('The film lists come from the public Letterboxd profile of each player.'), 21, 500, 10))),
    missing: () => pg(col(560, `<div style="margin-top:120px">${ask(_('Who lost'), _('THIS PAGE?'), '', 540)}</div>` + t(_('Nobody found it. The address is wrong, or the page does not exist any more.'), 23, 500, 24) + `<div style="width:340px;margin-top:44px">${goodbye()}</div>`) + `<h1 aria-label="404" style="display:flex;align-items:center;gap:12px;margin:0 0 0 auto">${lostPage()}</h1>`),
    room: () => ({ lobby, started, end, game: () => G.phase === 'question' ? question() : revealed() })[R.screen](),

    clock,
    waiting: (l, x) => box(`<div style="display:flex;align-items:center;justify-content:space-between;gap:20px;height:100%"><div>${h(_('Waiting for {0}', plural(l.length, 'player')), 25, 0, 'h2')}${t(x, 18, 500, 3)}</div><span style="display:flex">${l.map((i) => face(headOf(i), 'calm', 48, 'margin-right:-3px')).join('')}</span></div>`, 0, 0, '6px 22px'),
    last: `display:inline-block;background:#fff;padding:6px 12px 7px;margin:-6px 0 -7px -12px;clip-path:${CUTS[0]}`,   // the last 5 seconds: same height as the note, so nothing moves
    lost: () => `<div><div>${h(_('No connection'), 27, 0, 'h2')}${t(_('Your computer tries again every few seconds. Your score is safe.'), 19, 500, 4)}</div><div style="width:260px">${small(_('Try again now'), 'retry')}</div></div>`,
  };
})();
