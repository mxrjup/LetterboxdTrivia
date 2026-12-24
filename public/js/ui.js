// The parts of the approved design, the same as in the clickable prototype. Each function gives HTML text.
const HEADSET = ['lea', 'tom', 'paulo', 'nina', 'captain', 'zoe', 'rex', 'ida'];
const COLOR = ['Yellow', 'Green', 'Orange', 'Purple', 'Pink', 'Blue', 'Red', 'Teal'];
const rng = (a) => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const range = (n) => [...Array(n).keys()];
const esc = (x) => String(x).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);   // film titles and typed names are not our text
// One paper switch, as for the number of questions.
const languages = () => `<div id="lang" role="group" aria-label="Language, langue">${[['en', 'EN', 'English'], ['fr', 'FR', 'Fran\u00e7ais']].map(([l, x, name], k) => `<button type="button" class="num${(l === 'fr') === FRENCH ? ' on' : ''}" data-a="lang:${l}" lang="${l}" aria-label="${name}" aria-pressed="${(l === 'fr') === FRENCH}" style="clip-path:${CUTS[k]}">${x}</button>`).join('')}</div>`;
// The round button on the home screen: a cut letter, on a tile that somebody tried to cut round.
const dot = (s) => `<button type="button" id="dot" data-a="help" aria-label="${_('How to play')}" aria-haspopup="dialog" style="${s}"><svg aria-hidden="true" viewBox="0 0 100 100"><path d="M31 5 58 1 83 13 98 38 95 67 79 90 50 99 21 93 4 70 1 40 12 18Z" fill="#fff"/><path fill-rule="evenodd" transform="translate(28 15) rotate(5 22 35) scale(.097)" d="${GLYPHS['?'].p.map((l) => `M${l.join('L')}Z`).join('')}"/></svg></button>`;
const br = (n) => n.replace(/_/g, '_<wbr>');
const signed = (n) => n > 0 ? `+${n}` : n < 0 ? `\u2212${-n}` : '0';
const minus = (n) => String(n).replace('-', '\u2212');

document.body.insertAdjacentHTML('afterbegin', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${Object.entries(HEADS).map(([k, g]) => `<g id="h-${k}">${g}</g>`).join('')}</defs></svg>`);
const MOODS = ['calm', 'win', 'shout', 'lose', 'wink', 'huh'];
// Each expression has its own tilt and place: when a face changes, the head also moves a little. Odd characters lean to the other side.
const LEAN = { calm: [0, 0, 0], win: [6, 2, -2], shout: [-7, -1, -5], lose: [-4, -2, 4], wink: [8, 3, 0], huh: [-9, -3, 1] };
const face = (k, m, w, x = '') => { const [r, dx, dy] = LEAN[m], s = k % 2 ? -1 : 1; return `<svg aria-hidden="true" viewBox="-9 -9 138 148" style="display:block;width:${w}px;height:auto;overflow:visible;${x}"><use href="#h-${HEADSET[k]}-${m}" transform="translate(${s * dx} ${dy}) rotate(${s * r} 60 65)"/></svg>`; };
const other = (l, not) => { const f = l.filter((x) => x !== not); return f[Math.floor(Math.random() * f.length)]; };
const gone = (w) => `<svg aria-hidden="true" viewBox="-9 -9 138 148" style="display:block;width:${w}px;height:auto">${GONE}</svg>`;

// Three cut letters that only French needs, from the approved E and O.
const moved = (c, x, y) => GLYPHS[c].p.map((l) => l.map(([a, b]) => [a + x, b + y]));
GLYPHS['\u00c9'] = { w: 456, h: 890, p: [...moved('E', 0, 182), [[152, 146], [128, 122], [226, 0], [362, 16], [296, 92]]] };
GLYPHS['\u0152'] = { w: 906, h: 726, p: [...moved('O', 0, 0), ...moved('E', 450, 9)] };
GLYPHS[','] = { w: 150, h: 262, p: [[[0, 12], [138, 0], [150, 112], [62, 262], [16, 238], [54, 134], [6, 130]]] };
// Cut letters: each letter has its own crooked tile. maxH stops short words from becoming too tall.
function tiles(text, h, seed, fg = '#fff', bg = '#000') {
  const r = rng(seed), j = (a) => (r() * 2 - 1) * a, path = (q) => 'M' + q.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + 'Z';
  let x = 0, o = '';
  for (const ch of text) {
    if (ch === ' ' || ch === '\u00a0') { x += h * .2; continue; }
    const g = GLYPHS[ch]; if (!g) continue;
    let gh = h * .86, gw = g.w * gh / g.h * 1.02;
    if (ch === '_' || ch === '-') { gh = h * .16; gw = h * .4; } else if (ch === '.') { gh = h * .19; gw = h * .17; } else if (ch === ',') { gh = h * .27; gw = h * .17; } else if (ch === "'") { gh = h * .3; gw = h * .17; } else if (ch === '+') { gh = h * .6; gw = h * .52; }
    gw = Math.max(gw, h * .17);
    const pad = h * .075, tw = gw + 2 * pad, top = h * .045, fl = (r() < .5 ? -1 : 1) * h * .0225, sh = j(.05), oy = h * ({ _: .78, '.': .72, ',': .69, '-': .42, '+': .2 }[ch] || .07);
    o += `<path d="${path([[x + j(1) - fl, j(top)], [x + tw + j(1) + fl, j(top)], [x + tw + j(1) - fl, h + j(top)], [x + j(1) + fl, h + j(top)]])}" fill="${bg}"/>`;
    o += `<path d="${g.p.map((c) => path(c.map(([px, py]) => { const ny = py / g.h * gh; return [x + pad + px / g.w * gw + sh * (ny - gh / 2) + j(h * .006), oy + ny + j(h * .006)]; }))).join('')}" fill="${fg}" fill-rule="evenodd"/>`;
    x += tw + 1.5;
  }
  const m = h * .05, W = x + 2 * m;
  return { w: W, h: h + 2 * m, svg: `<svg aria-hidden="true" viewBox="${-m} ${-m} ${W.toFixed(1)} ${(h + 2 * m).toFixed(1)}" style="display:block;width:100%;height:auto">${o}</svg>` };
}
const tile = (t, h, seed, fg, bg) => { const q = tiles(t, h, seed, fg, bg); return `<span style="display:block;width:${q.w.toFixed(0)}px">${q.svg}</span>`; };
const digits = (x, h, seed, w) => tile(String(x), h * Math.min(1, w / tiles(String(x), h, seed).w), seed);   // a number in a column of width w
const fit = (t, maxH, seed, w, al = '') => { const q = tiles(t, 80, seed); return `<span style="display:block;width:${w === 366 && q.w * maxH / q.h > w ? '100%' : `${Math.min(w, q.w * maxH / q.h).toFixed(0)}px`};${al}">${q.svg}</span>`; };

const t = (x, size = 17, w = 500, mt = 0, s = '') => `<p style="margin:${mt}px 0 0;font-size:${size}px;font-weight:${w};line-height:1.25;${s}">${x}</p>`;
const h = (x, size = 30, mt = 0, tag = 'h1') => `<${tag} style="margin:${mt}px 0 0;font-size:${size}px;line-height:1.02;letter-spacing:-.6px;font-weight:700">${x}</${tag}>`;
const lett = (x, maxH = 84, seed = 3, mt = 0, tag = 'span') => `<${tag} aria-label="${x}" style="display:block;margin:${mt}px -4px 0">${fit(x, maxH, seed, 366)}</${tag}>`;
const big = (x, a, id = '') => `<button type="button" class="big" ${id && `id="${id}"`} data-a="${a}">${x}</button>`;
const small = (x, a, inv) => a.startsWith('https:') ? `<a class="small" href="${a}" target="_blank" rel="noopener">${x}</a>` : `<button type="button" class="small${inv ? ' inv' : ''}" data-a="${a}">${x}</button>`;
const link = (x, a) => `<button type="button" class="link" data-a="${a}">${x}</button>`;
const back = (x, a) => `<button type="button" class="link" style="gap:6px;margin-top:-8px" data-a="${a}"><svg aria-hidden="true" width="12" height="18" viewBox="0 0 12 18"><path d="M10 2 3 9l7 7" fill="none" stroke="#000" stroke-width="4"/></svg>${x}</button>`;
const tail = (x) => `</div><div class="tail">${x}`;                    // below the footer, visible at the end of the scroll
const foot = (...x) => `</div><div class="foot">${x.join('')}`;       // closes the content box and opens the footer
const note = (x, id = 'note') => `<div id="${id}" role="status" style="text-align:center;font-size:16px;font-weight:500">${x}</div>`;
const box = (x, mt = 16, white = 0, pad = '16px 16px 17px') => `<div style="margin-top:${mt}px;background:${white ? '#fff' : '#000'};color:${white ? '#000' : '#fff'};clip-path:${white ? 'polygon(1% 0,100% 3%,99% 100%,0 98%)' : 'polygon(0 2%,99% 0,100% 97%,1% 100%)'};padding:${pad}">${x}</div>`;
const field = (id, label, val, ph, x = '') => `<label for="${id}" style="display:block;font-size:17px;font-weight:700;margin-bottom:6px">${label}</label><input id="${id}" class="field" value="${val}" placeholder="${ph}" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" style="${x}">`;
const grid = (x, gap = 9, mt = 14, tag = 'div') => `<${tag} class="soft" style="list-style:none;padding:0;margin:${mt}px 0 0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:${gap}px 10px">${x}</${tag}>`;
const one = (k, m, w, mt, r) => `<div aria-hidden="true" class="shrink" style="display:flex;justify-content:center;margin-top:${mt}px"><span style="transform:rotate(${r}deg)">${face(k, m, w)}</span></div>`;
const cross = (s) => `<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 20 20" style="display:block"><path d="M2 2 18 18M17 1 3 19" stroke="#fff" stroke-width="5"/></svg>`;
const OK = '<svg aria-hidden="true" width="22" height="20" viewBox="0 0 22 20" style="flex:none"><path d="M2 10 9 17 20 2" fill="none" stroke="currentColor" stroke-width="5"/></svg>';
const NO = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" style="flex:none"><path d="M2 2 18 18M17 1 3 19" stroke="currentColor" stroke-width="5"/></svg>';
const HEART = '<svg role="img" aria-label="' + _('heart') + '" width="19" height="18" viewBox="0 0 20 19"><path d="M10 18 1 9C-1 4 4-1 9 3l1 2 2-2c5-4 9 1 7 6Z" fill="#000"/></svg>';
const check = (a, b, ok = true) => `<li style="display:flex;align-items:center;gap:12px;min-height:50px;border-top:2px solid #000;font-size:18px"><span style="width:24px">${ok === true ? OK : ok === false ? NO : ''}</span><b style="flex:1">${a}</b><span style="font-weight:500;text-align:right">${b}</span></li>`;
const list = (x, mt = 20) => `<ul style="list-style:none;margin:${mt}px 0 0;padding:0;border-bottom:2px solid #000">${x}</ul>`;

let uid = 0;
function stars(v, s = 20) {
  let o = ''; const lg = s > 24; uid++;
  for (const i of range(5)) {
    const k = v - i, q = `st${uid}x${i}`, S = lg ? STARBIG[i] : STAR[i];
    const on = lg ? `<path d="${TILES[i]}" fill="#000"/><path d="${S}" fill="#fff"/>` : `<path d="${S}" fill="#000" stroke="#000" stroke-width="2.4" stroke-linejoin="round"/>`;
    const off = (lg ? `<path d="${TILES[i]}" fill="#fff"/>` : '') + `<path d="${S}" fill="none" stroke="#000" stroke-width="2.6" stroke-linejoin="round"/>`;
    o += `<svg aria-hidden="true" width="${lg ? s * 1.08 : s}" height="${lg ? s * 1.3 : s}" viewBox="${lg ? '0 0 40 48' : '-1 3.5 42 42'}" style="${lg ? `margin-top:${[0, 4, -1, 3, 0][i]}px` : ''}">${k >= 1 ? on : k <= 0 ? off : halves(q, on, off, CUT)}</svg>`;
  }
  return `<span role="img" aria-label="${plural(v, 'star')}" style="display:inline-flex;gap:${lg ? 2 : 1}px">${o}</span>`;
}
const halves = (q, on, off, cut) => `<clipPath id="${q}a"><path d="${cut[0]}"/></clipPath><clipPath id="${q}b"><path d="${cut[1]}"/></clipPath><g clip-path="url(#${q}b)">${off}</g><g clip-path="url(#${q}a)">${on}</g>`;

// Stop motion: a new drawing now and then, with a random expression. sec = the time of one drawing.
const live = (k, w, sec, moods = MOODS, hop = '') => `<div class="live" data-k="${k}" data-w="${w}" data-sec="${sec}" data-moods="${moods}" data-hop="${hop}" style="flex:none;width:${w}px">${face(k, other(moods), w)}</div>`;
const HOP = [[-9, 3, -8], [0, -13, 0], [9, 3, 8], [0, -13, 0]];   // the winner: left, up, right, up
function redraw(e) {
  const d = e.dataset, w = +d.w, m = other(d.moods.split(','), d.m), n = (+d.n || 0) + 1, r = () => Math.random() * 2 - 1;
  const [x, y, a] = d.hop ? HOP[n % 4].map((v, i) => i < 2 ? v * w / 100 : v) : [r() * w * .04, r() * w * .05, r() * 6];
  d.m = m; d.n = n; d.at = Date.now() + d.sec * 1000 * (d.hop ? 1 : .75 + Math.random() * .5);
  e.innerHTML = face(+d.k, m, w); e.style.transform = `translate(${x}px,${y}px) rotate(${a}deg)`;
}
if (!matchMedia('(prefers-reduced-motion:reduce)').matches) setInterval(() => document.querySelectorAll('.live').forEach((e) => {
  if (!e.dataset.at) e.dataset.at = Date.now() + e.dataset.sec * 1000 * (e.dataset.hop ? 1 : Math.random());
  else if (Date.now() >= +e.dataset.at) redraw(e);
}), 100);
const dance = (k, w) => live(k, w, 1, ['win', 'shout', 'wink'], '1');
function crowd() {
  const row = (l, mt) => `<div style="display:flex;justify-content:center;margin:${mt}px -10px 0">${l.map(([k, y]) => `<div style="margin:${y}px -7px 0">${live(k, 96, 2)}</div>`).join('')}</div>`;
  return `<div aria-hidden="true">${row([[0, 10], [1, 0], [4, 12], [3, 2]], 20)}${row([[5, 4], [2, 10], [6, 0], [7, 10]], 8)}</div>`;
}

const poster = (f, w) => f.img ? `<div class="shrink" style="flex:none;width:${w}px"><img src="${f.img}" alt="${_('Poster of {0}', esc(f.t))}" width="500" height="750" style="display:block;width:100%;height:auto"></div>` : '';

const nameSize = (n, w, mx = 18) => { const L = Math.max(...n.split(/(?<=_)/).map((x) => x.length)); return Math.min(mx, Math.max(13, Math.round(w / (L * .53) * 2) / 2)); };
// A name strip that you can select.
function strip(i, n, k, on, absent, H = 72, fw = 70) {
  return `<button type="button" class="tap" data-a="pick:${i}" aria-pressed="${on}" style="height:${H}px"><span style="position:absolute;inset:8px 0 0 0;background:${on ? '#000' : '#fff'};clip-path:${CUTS[i % 4]};transform:rotate(${[-1.2, 1, .8, -1, -.6, 1.3, 1, -.8][i]}deg)"></span><span style="position:relative;margin-left:-3px;width:${fw}px;flex:none;transform:rotate(${absent ? 0 : [-6, 5, 4, -5, -4, 6, -5, 4][i]}deg)">${absent ? gone(fw - 6) : face(k, on ? 'shout' : 'calm', fw)}</span><span style="position:relative;flex:1;padding:8px 3px 0 3px;overflow-wrap:anywhere;text-align:left;font-weight:700;font-size:${nameSize(n, 169 - fw)}px;line-height:1;letter-spacing:-.4px;color:${on ? '#fff' : '#000'}">${br(n)}${absent ? '<span style="display:block;font-size:14px;font-weight:500;margin-top:2px">' + _('absent') + '</span>' : ''}</span>${on ? `<span style="position:absolute;right:7px;bottom:5px">${cross(13)}</span>` : ''}</button>`;
}
// A name strip that you can only read (lobby, no connection).
const plain = (i, n, k, sub = '', m = 'calm', H = 66, fw = 56) => `<li style="position:relative;height:${H}px;display:flex;align-items:center"><span style="position:absolute;inset:6px 0 0 0;background:#fff;clip-path:${CUTS[i % 4]};transform:rotate(${[-1, .8, .8, -.8, -.6, 1, 1, -.8][i]}deg)"></span><span style="position:relative;margin-left:-2px;width:${fw}px;flex:none">${face(k, m, fw)}</span><span style="position:relative;flex:1;padding:6px 3px 0 4px;overflow-wrap:anywhere;font-weight:700;font-size:${nameSize(n, 168 - fw)}px;line-height:1;letter-spacing:-.4px">${br(n)}${sub && `<span style="display:block;font-size:16px;font-weight:500;letter-spacing:-.2px;margin-top:2px">${sub}</span>`}</span></li>`;

// Five tall stars. r = 1 to 10 half stars, 0 = no selection.
function rate(r) {
  return `<div role="group" aria-label="${_('Your rating')}" id="rate" style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:3px;margin:32px -10px 0;touch-action:pan-y;cursor:pointer">${range(5).map((i) => {
    const on = `<path d="${TALL[i]}" fill="#000"/><path d="${TALLSTAR[i]}" fill="#fff"/>`, off = `<path d="${TALL[i]}" fill="#fff"/><path d="${TALLSTAR[i]}" fill="none" stroke="#000" stroke-width="1.9" stroke-linejoin="round"/>`;
    return `<div style="position:relative;margin-top:${[8, 18, 0, 14, 4][i]}px;transform:rotate(${[-2, 1.5, -1, 2, -1.5][i]}deg)"><svg aria-hidden="true" viewBox="0 0 40 90" style="display:block;width:100%;height:auto">${r >= 2 * i + 2 ? on : r === 2 * i + 1 ? halves('rb' + i, on, off, TCUT) : off}</svg>${[1, 2].map((k) => `<button type="button" data-a="rate:${2 * i + k}" data-v="${2 * i + k}" aria-pressed="${r === 2 * i + k}" aria-label="${plural((2 * i + k) / 2, 'star')}" style="position:absolute;top:-12px;bottom:0;left:${50 * (k - 1)}%;width:50%;border:0;padding:0;background:none"></button>`).join('')}</div>`;
  }).join('')}</div>`;
}

// The two boxes of "Who liked it more?": different on purpose.
const DUO = [[0, 20, 166, 186, 'polygon(5% 7%,58% 0,97% 11%,100% 94%,41% 100%,0 91%)', -2.5, 128, -9, '44%', -4], [172, 0, 186, 216, 'polygon(0 12%,69% 5%,100% 0,93% 88%,96% 97%,7% 100%)', 2, 146, 7, '53%', 3]];
function duo(p, i, name, k, on, still) {
  const [x, y, w, H, cut, a, hw, ha, nl, na] = DUO[p], tag = still ? 'div' : 'button';
  return `<${tag} ${still ? '' : `type="button" class="tap" data-a="duo:${i}" aria-pressed="${on}"`} style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${H}px"><span style="position:absolute;inset:16px 0 0 0;background:${on ? '#000' : '#fff'};clip-path:${cut};transform:rotate(${a}deg)"></span><span style="position:absolute;left:${nl};top:${[2, -4][p]}px;margin-left:${-hw / 2}px;width:${hw}px;transform:rotate(${ha}deg)">${face(k, on ? 'shout' : 'calm', hw)}</span><span style="position:absolute;left:${nl};bottom:${[17, 20][p]}px;transform:translateX(-50%) rotate(${na}deg);font-weight:700;font-size:${Math.min(21, 300 / name.length)}px;letter-spacing:-.4px;text-align:center;width:max-content;max-width:${w}px;overflow-wrap:anywhere;color:${on ? '#fff' : '#000'}">${name}</span></${tag}>`;
}

// Wrong vote: a black forbidden sign on the head.
const NOPE = 'M50 3 72 7 90 23 97 47 92 72 76 90 52 97 27 92 9 75 3 50 9 26 27 8Z';
function mini(k, ok, w, name) {
  const a = `<span role="img" aria-label="${name}, ${ok ? _('correct') : _('wrong')}" style="position:relative;flex:none;display:block;width:${w}px;margin:0 ${ok || w < 25 ? 1 : 3}px 0 ${w < 25 ? 1 : ok ? 0 : 3}px">`;
  if (ok) return a + face(k, 'calm', w) + '</span>';
  return a + `<span style="display:block;width:${w * .76}px;margin:${w * .09}px auto">${face(k, 'calm', w * .76)}</span><svg aria-hidden="true" viewBox="0 0 100 100" style="position:absolute;left:0;top:0;width:${w}px;height:${w}px;overflow:visible"><path d="M16 17 84 83" stroke="#000" stroke-width="10"/><path d="${NOPE}" fill="none" stroke="#000" stroke-width="10" stroke-linejoin="round"/></svg></span>`;
}
const UP = 'M8 0 17 9 11.5 8.5 12.5 17 4.5 16 5 9 0 10Z', DN = 'M5 0 12.5 1 11.5 8.5 17 8 9 17 0 7.5 5.5 8Z';
const arrow = (n) => n ? `<div class="ar" role="img" aria-label="${n > 0 ? _('up') : _('down')} ${Math.abs(n)}"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 17 17"><path d="${n > 0 ? UP : DN}" fill="${n > 0 ? '#000' : '#fff'}"/></svg>${Math.abs(n)}</div>` : '';
const chip = (p, k) => `<span role="img" aria-label="${_('{0} points', signed(p))}">${tile(p > 0 ? `+${p}` : String(p), 32, 20 + k, p > 0 ? '#fff' : '#000', p > 0 ? '#000' : '#fff')}</span>`;
