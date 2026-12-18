/* Free business card maker — all processing happens in this browser. */
(() => {
'use strict';
const APP = document.documentElement.dataset.app || 'ko';
const L = window.CARD_I18N[APP];
const T = L.t;
const CL = window.CARD_LANG;
const KEY = 'free-card-v1-' + APP;
const HEAD_TYPES = ['reading', 'name', 'company', 'title', 'dept', 'slogan'];
const CONTACT_TYPES = ['mobile', 'tel', 'fax', 'email', 'address', 'web', 'insta', 'kakao', 'line', 'hours', 'custom'];
const COPY_TYPES = ['mobile', 'tel', 'fax', 'email', 'web', 'insta', 'kakao', 'line'];
const MM_IN = 25.4;
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let uidN = Date.now() % 100000;
const uid = () => 'i' + (uidN++).toString(36);
const clone = o => JSON.parse(JSON.stringify(o));

/* ---------- state ---------- */
const CATS = window.CARD_CATS;
const ART = window.CARD_ART;
const BASE = (document.documentElement.dataset.sw || 'sw.js').replace('sw.js', '');
const artURL = k => BASE + 'art/' + k + '.png';
const blankBack = () => ({ layers: [], qr: { on: false, url: '', size: 15, x: 100, y: 100 } });
function makeItems(types, onList) {
  return types.map(t => ({ id: uid(), t, v: '', on: onList.includes(t), lb: '', cn: '', cs: true }));
}
/* design templates: d = look, art = layers to add (cx, cy are centres as fractions of the trimmed card, s = long side in mm or 'h' fraction) */
function tplDesign(tpl, cat, orient) {
  const c = CATS.find(x => x.id === cat) || CATS[0];
  const [bg, ac, tx, font] = c.p || ['#ffffff', '#1f3a5f', '#1d2430', 'sans'];
  const base = { bg: { style: 'solid', color: bg, art: '' }, accent: ac, text: tx, border: 'none', layout: { h: 'left', v: 'left' }, font, scale: 100, ls: 'abbr', sep: ' ', lb: true, la: true, ah: 'left', ac: 'left', vm: 'spread', div: false };
  const V = orient === 'v'; const ic = 'icon_' + cat, sc = 'scene_' + cat;
  const D = (o, kind, art) => ({ d: Object.assign(base, o), kind, art: art || [] });
  switch (tpl) {
    case 'clean': return D({ bg: { style: 'solid', color: '#ffffff', art: '' }, accent: '#1f3a5f', text: '#1d2430' }, 'person');
    case 'band': return D({ bg: { style: 'band', color: '#ffffff', art: '' }, accent: '#2563a6', text: '#1c2b3d', ls: 'word', sep: ' : ' }, 'shop');
    case 'bottom': return D({ bg: { style: 'bottom', color: '#22262b', art: '' }, accent: '#f2c14e', text: '#f4f4f2', ls: 'en', sep: '  ', lb: false }, 'person');
    case 'diag': return D({ bg: { style: 'diag', color: '#ffffff', art: '' }, accent: '#e4572e', text: '#1f1f1f', ls: 'enUp', sep: '  ' }, 'person');
    case 'circle': return D({ bg: { style: 'circle', color: '#fbeef0', art: '' }, accent: '#b5506a', text: '#4a2b33', font: 'round', ls: 'icon', lb: false, ah: 'center', ac: 'center', vm: 'compact', layout: { h: 'center', v: 'center' } }, 'shop');
    case 'luxe': return D({ bg: { style: 'solid', color: '#1b1b1f', art: '' }, accent: '#c9a45c', text: '#f3ede4', border: 'double', font: 'classic', ls: 'enUp', sep: '  ', lb: false, ah: 'center', ac: 'center', vm: 'compact', layout: { h: 'center', v: 'center' }, div: true }, 'shop');
    case 'icon': return D({ bg: { style: 'leftbar', color: bg, art: '' }, ls: 'abbr' }, 'person', [{ art: ic, cx: V ? .78 : .86, cy: V ? .14 : .24, s: V ? 13 : 14, tint: 'accent', fade: 0 }]);
    case 'panel': return D({ layout: { h: 'split', v: 'split' }, ls: 'enUp', sep: '  ', lb: true }, 'person', [{ art: sc, cx: V ? .5 : .18, cy: V ? .16 : .5, s: V ? 24 : 26, tint: 'white', fade: 0 }]);
    case 'scene': return D({ ls: 'word', sep: ' ', lb: false, div: true }, 'shop', [{ art: sc, cx: V ? .62 : .78, cy: V ? .8 : .66, s: V ? 40 : 38, tint: 'accent', fade: 72 }]);
    case 'pattern': return D({ bg: { style: 'pattern', color: bg, art: ic }, border: 'line', ls: 'icon', lb: false, ah: 'center', ac: 'center', vm: 'compact', layout: { h: 'center', v: 'center' } }, 'shop', [{ art: ic, cx: .5, cy: V ? .2 : .2, s: 9, tint: 'accent', fade: 0 }]);
  }
}
const TPLS = { basic: ['clean', 'band', 'bottom', 'diag', 'circle', 'luxe'], cat: ['icon', 'panel', 'scene', 'pattern'] };
function artLayer(spec, key) {
  const ar = ART[spec.art] || 1; const { W, H } = dims(key); const b = +S.bleed || 0;
  const w = ar >= 1 ? spec.s : spec.s * ar, h = ar >= 1 ? spec.s / ar : spec.s;
  const left = b + spec.cx * W - w / 2, top = b + spec.cy * H - h / 2;
  const TW = W + 2 * b, TH = H + 2 * b;
  return { id: uid(), kind: 'art', art: spec.art, ar, size: spec.s, x: TW - w ? Math.round(left / (TW - w) * 1000) / 10 : 50, y: TH - h ? Math.round(top / (TH - h) * 1000) / 10 : 50, fade: spec.fade || 0, tint: spec.tint || 'accent', fromDesign: true };
}
function applyDesign(side, key, cat, tpl) {
  const des = tplDesign(tpl, cat, orientOf(key));
  side.d = des.d; side.d.preset = cat + ':' + tpl; if (!side.coupon) side.kind = des.kind;
  side.items.forEach(i => delete i.x);
  side.layers = (side.layers || []).filter(l => !l.fromDesign).concat(side.coupon ? [] : des.art.map(a => artLayer(a, key)));
}
function relayDesign() {
  const fix = (side, key) => { if (!side || side.coupon || !side.d || !side.d.preset) return; const [cat, tpl] = side.d.preset.split(':'); const des = tplDesign(tpl, cat, orientOf(key)); side.layers = side.layers.filter(l => !l.fromDesign).concat(des.art.map(a => artLayer(a, key))); };
  fix(S.front, 'front'); if (S.backType !== 'none') fix(backSide(false), 'back');
}
function newFront() {
  const f = { lang: L.cardLang, orient: 'h', kind: 'person', items: makeItems(L.frontItems, L.frontOn), d: null, layers: [], qr: { on: false, url: '', size: 15, x: 100, y: 100 } };
  return f;
}
function sizeById(id) { return L.sizes.find(s => s.id === id) || L.sizes[0]; }
function newState() {
  const sz = sizeById(L.defaultSize);
  const st = { v: 1, sizeId: sz.id, w: sz.w, h: sz.h, bleed: 2, safe: 4, front: newFront(), backType: 'none', backLang: L.backLangs[0], backs: { lang: {}, free: null, coupon: null }, backOrientMode: 'same', backOrient: 'h', guides: true, step: 'front' };
  return st;
}
/* move drafts made before image layers existed */
function migrateSide(s) {
  if (!s) return;
  if (!s.layers) {
    s.layers = [];
    for (const k of ['logo', 'photo', 'bgi']) {
      const o = s[k]; if (!o || !o.src) continue;
      const ar = (o.w || 1) / (o.h || 1);
      s.layers.push({ id: uid(), kind: 'upload', src: o.src, w: o.w, h: o.h, ar, size: k === 'bgi' ? 0 : (o.size || 14), x: k === 'logo' ? 0 : 100, y: 0, fade: 0, tint: 'none', cover: k === 'bgi' });
    }
  }
  delete s.logo; delete s.photo; delete s.bgi;
  if (s.d && s.d.bg && s.d.bg.style === 'image') s.d.bg.style = 'solid';
  if (s.d && s.d.bg && s.d.bg.art === undefined) s.d.bg.art = '';
  if (!s.qr) s.qr = { on: false, url: '', size: 15 };
  if (s.qr.x === undefined) { s.qr.x = 100; s.qr.y = 100; }
  if (s.qr.size < 15) s.qr.size = 15;
}
let S;
try { S = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { S = null; }
if (!S || S.v !== 1 || !S.front) S = newState();
if (!L.frontItems.includes('reading')) S.front.items = S.front.items.filter(i => i.t !== 'reading' || String(i.v).trim());
migrateSide(S.front); Object.values(S.backs.lang || {}).forEach(migrateSide); migrateSide(S.backs.free); migrateSide(S.backs.coupon);
if (!S.front.d) applyDesign(S.front, 'front', 'basic', 'clean');
/* cover-sized layers migrated from the old background image */
function fixCover(side, key) { (side.layers || []).forEach(l => { if (l.cover) { l.size = maxLayerSize(l, key); l.x = 50; l.y = 50; delete l.cover; } }); }

let saveTimer = 0, draftWarned = false;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(S)); }
    catch (e) { if (!draftWarned) { draftWarned = true; toast(T.draftFail); } }
  }, 350);
}

function langBackFromFront(lang) {
  const f = S.front;
  const items = f.items.map(it => ({ id: uid(), t: it.t, v: COPY_TYPES.includes(it.t) ? it.v : '', on: it.on, lb: '', cn: '', cs: it.cs, src: it.id }));
  if (lang === 'ja' && !items.some(i => i.t === 'reading')) items.unshift({ id: uid(), t: 'reading', v: '', on: false, lb: '', cn: '', cs: true });
  return { lang, kind: f.kind, items, d: clone(f.d), layers: clone(f.layers), qr: clone(f.qr), fromFront: true };
}
function freeBack() {
  const f = S.front;
  return Object.assign({ lang: L.cardLang, kind: 'none', items: makeItems(L.frontItems.filter(t => t !== 'reading'), []), d: clone(f.d) }, blankBack());
}
function couponBack() {
  const f = S.front;
  return Object.assign({ lang: L.cardLang, kind: 'none', items: [], d: clone(f.d) }, blankBack(), {
    coupon: { type: 'stamp', count: 10, shape: 'circle', num: true, last: true, lastText: '', title: '', reward: '', period: '', terms: '', nameOn: false, nameLabel: '', disc: '' } });
}
function backSide(create = true) {
  const t = S.backType;
  if (t === 'lang') { if (!S.backs.lang[S.backLang] && create) S.backs.lang[S.backLang] = langBackFromFront(S.backLang); return S.backs.lang[S.backLang] || null; }
  if (t === 'free') { if (!S.backs.free && create) S.backs.free = freeBack(); return S.backs.free; }
  if (t === 'coupon') { if (!S.backs.coupon && create) S.backs.coupon = couponBack(); return S.backs.coupon; }
  return null;
}
function getSide(k) { return k === 'front' ? S.front : backSide(); }
function orientOf(k) { return k === 'front' ? S.front.orient : (S.backOrientMode === 'same' ? S.front.orient : S.backOrient); }
function dims(k) {
  const o = orientOf(k); const a = Math.max(S.w, S.h), b = Math.min(S.w, S.h);
  return o === 'h' ? { W: a, H: b, o } : { W: b, H: a, o };
}
function layerWH(l) { const ar = l.ar || 1; return ar >= 1 ? [l.size, l.size / ar] : [l.size * ar, l.size]; }
function maxLayerSize(l, key) {
  const { W, H } = dims(key); const b = +S.bleed || 0; const TW = W + 2 * b, TH = H + 2 * b; const ar = l.ar || 1;
  return Math.ceil(ar >= 1 ? Math.max(TW, TH * ar) : Math.max(TH, TW / ar));
}
function qrMax(key) { const { W, H } = dims(key); return Math.floor(Math.min(W, H) - 2 * (+S.safe || 0)); }
fixCover(S.front, 'front');

/* ---------- images ---------- */
const IMG = new Map();
function getImg(src) {
  if (!src) return Promise.resolve(null);
  if (IMG.has(src)) return IMG.get(src);
  const p = new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  IMG.set(src, p); return p;
}
async function fileToData(file, kind) {
  const url = URL.createObjectURL(file);
  const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  const max = 2600;
  const sc = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
  const w = Math.round(im.naturalWidth * sc), h = Math.round(im.naturalHeight * sc);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(im, 0, 0, w, h);
  URL.revokeObjectURL(url);
  const png = /png|gif|webp|svg/.test(file.type);
  return { src: c.toDataURL(png ? 'image/png' : 'image/jpeg', 0.92), w, h, ow: im.naturalWidth, oh: im.naturalHeight };
}

/* ---------- fonts ---------- */
function famOf(side) { return (CL.fonts[side.d.font] || CL.fonts.sans)[side.lang] || 'Noto Sans KR'; }
function stackOf(side) {
  const f = famOf(side); const base = CL.fonts.sans[side.lang];
  const list = [f, base, 'Noto Sans KR', 'Noto Sans JP', 'Noto Sans TC', 'Noto Sans SC'].filter((x, i, a) => a.indexOf(x) === i);
  return list.map(x => `"${x}"`).join(', ') + ', sans-serif';
}
function sideText(side) {
  let s = side.items.map(i => i.v + i.lb + i.cn).join('');
  if (side.coupon) { const c = side.coupon; s += c.title + c.reward + c.period + c.terms + c.nameLabel + c.disc + c.lastText; }
  s += Object.values(CL.word[side.lang] || {}).join('') + 'MTFEAWIGKLH0123456789:|·.';
  return s;
}
async function ensureFonts(side) {
  if (!document.fonts || !document.fonts.load) return;
  const text = sideText(side) || 'A';
  const fams = [famOf(side), CL.fonts.sans[side.lang], 'Noto Sans KR', 'Noto Sans JP'];
  const jobs = [];
  for (const f of new Set(fams)) for (const w of ['400', '700']) jobs.push(document.fonts.load(`${w} 24px "${f}"`, text).catch(() => {}));
  await Promise.race([Promise.all(jobs), new Promise(r => setTimeout(r, 6000))]);
}

/* ---------- drawing helpers ---------- */
function hexA(hex, a) {
  const h = hex.replace('#', ''); const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
}
function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function drawIcon(ctx, key, x, y, sz, color) {
  // x: left, y: center, sz: size in px
  ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = Math.max(1, sz * 0.1); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const s = sz, l = x, t = y - sz / 2;
  ctx.beginPath();
  switch (key) {
    case 'mobile': roundRect(ctx, l + s * .25, t + s * .05, s * .5, s * .9, s * .1); ctx.stroke(); ctx.beginPath(); ctx.arc(l + s * .5, t + s * .78, s * .04, 0, 7); ctx.fill(); break;
    case 'tel': ctx.moveTo(l + s * .22, t + s * .12); ctx.quadraticCurveTo(l + s * .05, t + s * .3, l + s * .3, t + s * .62); ctx.quadraticCurveTo(l + s * .62, t + s * .95, l + s * .85, t + s * .78); ctx.lineTo(l + s * .7, t + s * .6); ctx.lineTo(l + s * .58, t + s * .68); ctx.quadraticCurveTo(l + s * .4, t + s * .56, l + s * .32, t + s * .38); ctx.lineTo(l + s * .4, t + s * .27); ctx.closePath(); ctx.stroke(); break;
    case 'fax': ctx.rect(l + s * .28, t + s * .08, s * .44, s * .3); ctx.moveTo(l + s * .1, t + s * .38); ctx.lineTo(l + s * .9, t + s * .38); ctx.lineTo(l + s * .9, t + s * .74); ctx.lineTo(l + s * .1, t + s * .74); ctx.closePath(); ctx.rect(l + s * .28, t + s * .6, s * .44, s * .32); ctx.stroke(); break;
    case 'email': ctx.rect(l + s * .08, t + s * .2, s * .84, s * .6); ctx.moveTo(l + s * .08, t + s * .22); ctx.lineTo(l + s * .5, t + s * .55); ctx.lineTo(l + s * .92, t + s * .22); ctx.stroke(); break;
    case 'address': ctx.moveTo(l + s * .5, t + s * .95); ctx.bezierCurveTo(l + s * .15, t + s * .55, l + s * .15, t + s * .05, l + s * .5, t + s * .05); ctx.bezierCurveTo(l + s * .85, t + s * .05, l + s * .85, t + s * .55, l + s * .5, t + s * .95); ctx.stroke(); ctx.beginPath(); ctx.arc(l + s * .5, t + s * .38, s * .12, 0, 7); ctx.stroke(); break;
    case 'web': ctx.arc(l + s * .5, t + s * .5, s * .42, 0, 7); ctx.moveTo(l + s * .08, t + s * .5); ctx.lineTo(l + s * .92, t + s * .5); ctx.moveTo(l + s * .5, t + s * .08); ctx.bezierCurveTo(l + s * .25, t + s * .3, l + s * .25, t + s * .7, l + s * .5, t + s * .92); ctx.moveTo(l + s * .5, t + s * .08); ctx.bezierCurveTo(l + s * .75, t + s * .3, l + s * .75, t + s * .7, l + s * .5, t + s * .92); ctx.stroke(); break;
    case 'insta': roundRect(ctx, l + s * .1, t + s * .1, s * .8, s * .8, s * .24); ctx.stroke(); ctx.beginPath(); ctx.arc(l + s * .5, t + s * .5, s * .19, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(l + s * .72, t + s * .28, s * .045, 0, 7); ctx.fill(); break;
    case 'kakao': case 'line': ctx.ellipse(l + s * .5, t + s * .45, s * .42, s * .32, 0, 0, 7); ctx.moveTo(l + s * .32, t + s * .7); ctx.lineTo(l + s * .25, t + s * .92); ctx.lineTo(l + s * .48, t + s * .76); ctx.stroke(); break;
    case 'hours': ctx.arc(l + s * .5, t + s * .5, s * .42, 0, 7); ctx.moveTo(l + s * .5, t + s * .24); ctx.lineTo(l + s * .5, t + s * .5); ctx.lineTo(l + s * .7, t + s * .62); ctx.stroke(); break;
    default: ctx.arc(l + s * .5, t + s * .5, s * .16, 0, 7); ctx.fill();
  }
  ctx.restore();
}
function qrMatrix(text) {
  try {
    const q = window.qrcode(0, 'M'); q.addData(unescape(encodeURIComponent(text)), 'Byte'); q.make();
    const n = q.getModuleCount(); const m = []; for (let r = 0; r < n; r++) { m.push([]); for (let c = 0; c < n; c++) m[r].push(q.isDark(r, c)); } return m;
  } catch (e) { return null; }
}
function drawQR(ctx, text, x, y, size) {
  const m = qrMatrix(text); if (!m) return;
  const n = m.length, q = 2, cell = size / (n + q * 2);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, size, size); ctx.fillStyle = '#111111';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (m[r][c]) ctx.fillRect(x + (c + q) * cell, y + (r + q) * cell, cell + 0.4, cell + 0.4);
}
function drawImgBox(ctx, im, x, y, w, h, shape) {
  ctx.save();
  if (shape === 'circle') { ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, 7); ctx.clip(); }
  else if (shape === 'round') { roundRect(ctx, x, y, w, h, Math.min(w, h) * .16); ctx.clip(); }
  if (shape) { const sc = Math.max(w / im.naturalWidth, h / im.naturalHeight); const dw = im.naturalWidth * sc, dh = im.naturalHeight * sc; ctx.drawImage(im, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); }
  else ctx.drawImage(im, x, y, w, h);
  ctx.restore();
}
function labelFor(side, it) {
  const d = side.d;
  if (it.t === 'custom') return it.cs && it.cn ? { text: it.cn } : null;
  if (it.lb) return { text: it.lb };
  switch (d.ls) {
    case 'abbr': return { text: CL.abbr[it.t] };
    case 'word': return { text: (CL.word[side.lang] || CL.word.en)[it.t] };
    case 'en': return { text: CL.word.en[it.t] };
    case 'enUp': return { text: CL.word.en[it.t].toUpperCase() };
    case 'icon': return { icon: it.t === 'mobile' ? 'mobile' : it.t };
    default: return null;
  }
}
function typeName(it) { return it.t === 'custom' ? (it.cn || L.types.custom[0]) : L.types[it.t][0]; }

/* ---------- card renderer ---------- */
async function prepare(side) {
  await ensureFonts(side); const ims = {};
  for (const l of side.layers || []) ims[l.id] = await getImg(l.kind === 'art' ? artURL(l.art) : l.src);
  if (side.d.bg.style === 'pattern' && side.d.bg.art) ims._pattern = await getImg(artURL(side.d.bg.art));
  return ims;
}
const TINT = new Map();
function tinted(im, color) {
  const k = im.src + '|' + color; if (TINT.has(k)) return TINT.get(k);
  const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
  const x = c.getContext('2d'); x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  TINT.set(k, c); return c;
}
function tintColor(side, t) { return t === 'white' ? '#ffffff' : t === 'text' ? side.d.text : t === 'black' ? '#111111' : t === 'none' ? null : side.d.accent; }

function renderCard(canvas, side, key, ppmm, opt = {}, ims = {}) {
  const { W, H } = dims(key); const b = +S.bleed || 0, sf = +S.safe || 0;
  const TW = W + 2 * b, TH = H + 2 * b;
  canvas.width = Math.round(TW * ppmm); canvas.height = Math.round(TH * ppmm);
  const ctx = canvas.getContext('2d'); const P = v => v * ppmm;
  const d = side.d; const rep = { warn: [], marks: [], text: [], ypos: {} }; const sideName = key === 'front' ? T.front : T.back;
  const stack = stackOf(side);
  const font = (w, mm) => `${w} ${P(mm)}px ${stack}`;
  const horiz = W >= H; const layout = d.layout[horiz ? 'h' : 'v'];
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  /* background */
  ctx.fillStyle = d.bg.color || '#fff'; ctx.fillRect(0, 0, P(TW), P(TH));
  let box = { x: b + sf, y: b + sf, w: W - 2 * sf, h: H - 2 * sf };
  const st = d.bg.style;
  if (st === 'band') { ctx.fillStyle = d.accent; ctx.fillRect(0, 0, P(TW), P(b + H * 0.2)); }
  else if (st === 'leftbar') { ctx.fillStyle = d.accent; ctx.fillRect(0, 0, P(b + 2.6), P(TH)); }
  else if (st === 'bottom') { ctx.fillStyle = d.accent; ctx.fillRect(0, P(b + H * 0.82), P(TW), P(TH)); }
  else if (st === 'diag') { ctx.fillStyle = d.accent; ctx.beginPath(); ctx.moveTo(P(b + W * .7), 0); ctx.lineTo(P(TW), 0); ctx.lineTo(P(TW), P(TH)); ctx.lineTo(P(b + W * .5), P(TH)); ctx.closePath(); ctx.fill(); }
  else if (st === 'circle') { ctx.fillStyle = hexA(d.accent, .16); ctx.beginPath(); ctx.arc(P(b + W), P(b + H), P(Math.min(W, H) * .62), 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(P(b), P(b), P(Math.min(W, H) * .3), 0, 7); ctx.fill(); }
  else if (st === 'dots') { ctx.fillStyle = hexA(d.accent, .16); for (let y = 1.6; y < TH; y += 3.2) for (let x = (Math.round(y / 3.2) % 2) * 1.6 + 1.6; x < TW; x += 3.2) { ctx.beginPath(); ctx.arc(P(x), P(y), P(.34), 0, 7); ctx.fill(); } }
  else if (st === 'lines') { ctx.strokeStyle = hexA(d.accent, .14); ctx.lineWidth = P(.25); for (let x = -TH; x < TW; x += 2.6) { ctx.beginPath(); ctx.moveTo(P(x), P(TH)); ctx.lineTo(P(x + TH), 0); ctx.stroke(); } }
  else if (st === 'pattern' && ims._pattern) {
    const im = ims._pattern; const tc = tinted(im, d.accent); const ar = im.naturalWidth / im.naturalHeight; const s = 6.5; const w = ar >= 1 ? s : s * ar, h = ar >= 1 ? s / ar : s;
    ctx.save(); ctx.globalAlpha = .13; let row = 0;
    for (let y = 2; y < TH + 6; y += 10, row++) for (let x = (row % 2) * 6 - 2; x < TW + 6; x += 12) { ctx.save(); ctx.translate(P(x), P(y)); ctx.rotate(((row * 7 + Math.round(x)) % 5 - 2) * .1); ctx.drawImage(tc, P(-w / 2), P(-h / 2), P(w), P(h)); ctx.restore(); }
    ctx.restore();
  }
  if (st === 'band') { const bh = H * 0.2; box.y = b + bh + 2.6; box.h = H - bh - 2.6 - sf; }
  if (st === 'leftbar') { box.x += 1.5; box.w -= 1.5; }
  if (st === 'bottom') { box.h = H * .82 - sf - 2.2; }
  if (st === 'diag') { box.w = W * .5 - sf - 1; }
  if (layout === 'split') {
    if (horiz) { const pw = W * 0.36; ctx.fillStyle = d.accent; ctx.fillRect(0, 0, P(b + pw), P(TH)); box.x = b + pw + sf; box.w = W - pw - 2 * sf; }
    else { const ph = H * 0.32; ctx.fillStyle = d.accent; ctx.fillRect(0, 0, P(TW), P(b + ph)); box.y = b + ph + sf; box.h = H - ph - 2 * sf; }
  }
  /* image layers (behind text) */
  for (const l of side.layers || []) {
    const im = ims[l.id]; if (!im) continue;
    l.ar = l.ar || im.naturalWidth / im.naturalHeight;
    const [w, h] = layerWH(l); const x = (TW - w) * (l.x / 100), y = (TH - h) * (l.y / 100);
    const col = l.kind === 'art' ? tintColor(side, l.tint) : null;
    ctx.save(); ctx.globalAlpha = 1 - (l.fade || 0) / 100;
    ctx.drawImage(col ? tinted(im, col) : im, P(x), P(y), P(w), P(h)); ctx.restore();
    if (l.kind === 'upload') { const ppi = Math.round(im.naturalWidth / (w / MM_IN)); if (ppi < 200) rep.warn.push(T.wLowRes(sideName, T.layerUp, ppi)); }
  }
  /* border */
  if (d.border !== 'none') {
    ctx.strokeStyle = d.accent; const ins = 2.8;
    if (d.border === 'line') { ctx.lineWidth = P(.3); ctx.strokeRect(P(b + ins), P(b + ins), P(W - 2 * ins), P(H - 2 * ins)); }
    if (d.border === 'double') { ctx.lineWidth = P(.22); ctx.strokeRect(P(b + 2.4), P(b + 2.4), P(W - 4.8), P(H - 4.8)); ctx.strokeRect(P(b + 3.1), P(b + 3.1), P(W - 6.2), P(H - 6.2)); }
    if (d.border === 'corner') { ctx.lineWidth = P(.45); const L2 = 6; for (const [cx, cy, sx, sy] of [[b + ins, b + ins, 1, 1], [b + W - ins, b + ins, -1, 1], [b + ins, b + H - ins, 1, -1], [b + W - ins, b + H - ins, -1, -1]]) { ctx.beginPath(); ctx.moveTo(P(cx + sx * L2), P(cy)); ctx.lineTo(P(cx), P(cy)); ctx.lineTo(P(cx), P(cy + sy * L2)); ctx.stroke(); } }
  }
  if (side.coupon) { drawCoupon(ctx, side, box, P, font, rep, sideName); return finish(); }

  /* text */
  const on = side.items.filter(i => i.on && String(i.v).trim());
  let head = null;
  if (side.kind === 'person') head = on.find(i => i.t === 'name') || null;
  else if (side.kind === 'shop') head = on.find(i => i.t === 'company') || null;
  const reading = head && head.t === 'name' ? on.find(i => i.t === 'reading') : null;
  const subs = on.filter(i => HEAD_TYPES.includes(i.t) && i !== head && i !== reading);
  const contacts = on.filter(i => CONTACT_TYPES.includes(i.t));
  const hasQR = !!(side.qr.on && side.qr.url.trim());
  if (side.qr.on && !side.qr.url.trim()) rep.warn.push(T.wQrEmpty(sideName));
  const ah = d.ah || (layout === 'center' ? 'center' : 'left');
  const ac = d.ac || (layout === 'center' ? 'center' : 'left');
  const spread = (d.vm || (layout === 'center' ? 'compact' : 'spread')) === 'spread';
  const A2P = a => a === 'center' ? 50 : a === 'right' ? 100 : 0;
  const posOf = (v, a) => (v === undefined || v === null || v === '') ? A2P(a) : +v;
  const PX = (pos, w, maxW) => box.x + (maxW - w) * pos / 100;
  const sc = (d.scale || 100) / 100;
  const base = { r: 2.1, h: 4.6, s: 2.6, c: 2.3 };
  const KS = it => Math.max(0.3, Math.min(6, (+it.s || 100) / 100));
  const pinned = it => it.yp !== undefined && it.yp !== null && it.yp !== '';
  const placeY = (it, autoY, h) => { const room = Math.max(0.01, box.h - h); rep.ypos[it.id] = Math.round(Math.max(0, Math.min(100, (autoY - box.y) / room * 100))); return pinned(it) ? box.y + room * (+it.yp) / 100 : autoY; };
  const onlyHead = !!head && !reading && !subs.length && !contacts.length;
  const cLines = contacts.reduce((a, i) => a + String(i.v).split('\n').length, 0);
  const divH = d.div && (head || subs.length) && contacts.length ? 2.6 : 0;
  const meas = f => {
    let top = 0;
    if (reading) top += base.r * sc * f * 1.35 * KS(reading); if (head) top += base.h * sc * f * 1.25 * KS(head); for (const it of subs) top += base.s * sc * f * 1.5 * KS(it); top += divH;
    let bot = 0; for (const it of contacts) bot += String(it.v).split('\n').length * base.c * sc * f * 1.55 * KS(it);
    const gap = top > 0 && bot > 0 ? (spread ? 2 : 3) : 0;
    return { top, bot, need: top + bot + gap, gap };
  };
  let f = 1, m = meas(1);
  const manual = on.some(i => (+i.s && +i.s !== 100) || pinned(i));
  while (!manual && m.need > box.h && f > 0.72) { f -= 0.02; m = meas(f); }
  if (!manual && m.need > box.h + 0.01) { rep.warn.push(T.wFit(sideName)); rep.marks.push({ x: box.x, y: box.y, w: box.w, h: box.h }); }
  if (!head && !subs.length && !contacts.length && !(side.layers || []).length && !hasQR && key === 'front') rep.warn.push(T.wEmpty);
  const textAt = (txt, wgt, mm, color, y, lh, item, a) => {
    let size = mm; ctx.font = font(wgt, size); let w = ctx.measureText(txt).width / ppmm;
    while (w > box.w && size > mm * 0.72) { size *= 0.97; ctx.font = font(wgt, size); w = ctx.measureText(txt).width / ppmm; }
    const x = PX(posOf(item.x, a), w, box.w);
    if (w > box.w + 0.05) { rep.warn.push(T.wOverflow(sideName, typeName(item))); rep.marks.push({ x, y, w, h: lh }); }
    const y0 = y; y = placeY(item, y, lh);
    ctx.fillStyle = color; ctx.textBaseline = 'middle'; ctx.fillText(txt, P(x), P(y + lh / 2));
    rep.text.push({ x, y: y + lh * .15, w, h: lh * .7 });
    return { x, w, dy: y - y0 };
  };
  let y = (spread && contacts.length) ? box.y : box.y + (box.h - m.need) / 2;
  let lastHead = null;
  if (reading) { const k = KS(reading), lh = base.r * sc * f * 1.35 * k; lastHead = textAt(String(reading.v).trim(), '400', base.r * sc * f * k, hexA(d.text, .75), y, lh, reading, ah); y += lh; }
  if (head) { const k = KS(head), lh = base.h * sc * f * 1.25 * k; lastHead = textAt(String(head.v).trim(), '700', base.h * sc * f * k, d.text, y, lh, head, onlyHead && (head.x === undefined || head.x === null || head.x === '') ? 'center' : ah); y += lh; }
  for (const it of subs) { const k = KS(it), lh = base.s * sc * f * 1.5 * k; lastHead = textAt(String(it.v).trim(), it.t === 'title' ? '700' : '400', base.s * sc * f * k, it.t === 'title' || it.t === 'company' ? d.accent : hexA(d.text, .85), y, lh, it, ah); y += lh; }
  if (divH && lastHead) {
    const lw = 16, pos = head ? posOf(head.x, ah) : A2P(ah); const lx = box.x + (box.w - lw) * pos / 100;
    ctx.strokeStyle = d.accent; ctx.lineWidth = P(.3); const dyv = lastHead && lastHead.dy || 0; ctx.beginPath(); ctx.moveTo(P(lx), P(y + 1.2 + dyv)); ctx.lineTo(P(lx + lw), P(y + 1.2 + dyv)); ctx.stroke(); y += divH;
  }
  y = spread ? box.y + box.h - m.bot : y + m.gap;
  for (const it of contacts) {
    const cs = base.c * sc * f * KS(it), clh = cs * 1.55, nL = String(it.v).split('\n').length, dy = placeY(it, y, clh * nL) - y;
    const lab = labelFor(side, it); const lines = String(it.v).split('\n').map(s => s.trim());
    const lblColor = d.la ? d.accent : d.text; const lw8 = d.lb ? '700' : '400';
    let labW = 0, labTxt = '';
    if (lab && lab.text) { labTxt = lab.text + (d.sep === ' ' ? ' ' : d.sep); ctx.font = font(lw8, cs); labW = ctx.measureText(labTxt).width / ppmm; }
    if (lab && lab.icon) labW = cs * 1.0 + 1.0;
    lines.forEach((ln, li) => {
      let size = cs; ctx.font = font('400', size); let vw = ctx.measureText(ln).width / ppmm;
      const avail = box.w - labW;
      while (vw > avail && size > cs * 0.72) { size *= 0.97; ctx.font = font('400', size); vw = ctx.measureText(ln).width / ppmm; }
      const total = labW + vw;
      const x0 = PX(posOf(it.x, ac), total, box.w);
      const cy = y + dy + clh / 2;
      if (li === 0 && lab) {
        if (lab.icon) drawIcon(ctx, lab.icon, P(x0), P(cy), P(cs * 1.0), lblColor);
        else { ctx.font = font(lw8, cs); ctx.fillStyle = lblColor; ctx.textBaseline = 'middle'; ctx.fillText(labTxt, P(x0), P(cy)); }
      }
      ctx.font = font('400', size); ctx.fillStyle = d.text; ctx.textBaseline = 'middle'; ctx.fillText(ln, P(x0 + labW), P(cy));
      rep.text.push({ x: x0, y: y + dy + clh * .15, w: total, h: clh * .7 });
      if (vw > avail + 0.05) { rep.warn.push(T.wOverflow(sideName, typeName(it))); rep.marks.push({ x: x0, y: y + dy, w: total, h: clh }); }
      y += clh;
    });
  }
  /* QR (free position inside the safe area) */
  if (hasQR) {
    const q = Math.max(15, Math.min(+side.qr.size || 15, qrMax(key)));
    const qx = b + sf + (W - 2 * sf - q) * (side.qr.x / 100), qy = b + sf + (H - 2 * sf - q) * (side.qr.y / 100);
    drawQR(ctx, side.qr.url.trim(), P(qx), P(qy), P(q));
    if (rep.text.some(r => r.x < qx + q && r.x + r.w > qx && r.y < qy + q && r.y + r.h > qy)) { rep.warn.push(T.wQrOverlap(sideName)); rep.marks.push({ x: qx, y: qy, w: q, h: q }); }
  }
  return finish();

  function finish() {
    if (opt.guides) {
      ctx.save(); ctx.setLineDash([P(.8), P(.6)]); ctx.lineWidth = Math.max(1, P(.12));
      ctx.strokeStyle = 'rgba(220,38,38,.9)'; ctx.strokeRect(P(b), P(b), P(W), P(H));
      ctx.strokeStyle = 'rgba(37,99,235,.85)'; ctx.strokeRect(P(b + sf), P(b + sf), P(W - 2 * sf), P(H - 2 * sf));
      ctx.setLineDash([]); ctx.fillStyle = 'rgba(220,38,38,.22)';
      for (const r of rep.marks) ctx.fillRect(P(r.x), P(r.y), P(r.w), P(r.h));
      ctx.restore();
    }
    rep.warn = [...new Set(rep.warn)];
    return rep;
  }
}

function drawCoupon(ctx, side, box, P, font, rep, sideName) {
  const c = side.coupon, d = side.d, sc = (d.scale || 100) / 100;
  const ppmm = P(1);
  const center = (txt, wgt, mm, color, y) => {
    let size = mm; ctx.font = font(wgt, size); let w = ctx.measureText(txt).width / ppmm;
    while (w > box.w && size > mm * .72) { size *= .97; ctx.font = font(wgt, size); w = ctx.measureText(txt).width / ppmm; }
    ctx.fillStyle = color; ctx.textBaseline = 'middle'; ctx.fillText(txt, P(box.x + (box.w - w) / 2), P(y));
    if (w > box.w + .05) { rep.warn.push(T.wOverflow(sideName, txt.slice(0, 12))); rep.marks.push({ x: box.x, y: y - mm / 2, w: box.w, h: mm }); }
  };
  let top = box.y, bot = box.y + box.h;
  const hs = 3.6 * sc, ss = 2.5 * sc, cs = 2.1 * sc;
  if (c.title.trim()) { center(c.title.trim(), '700', hs, d.accent, top + hs * .6); top += hs * 1.35; }
  if (c.reward.trim() && c.type === 'stamp') { center(c.reward.trim(), '400', ss, d.text, top + ss * .7); top += ss * 1.6; }
  const bottoms = [];
  if (c.nameOn) bottoms.push('name');
  if (c.terms.trim()) bottoms.push('terms');
  if (c.period.trim()) bottoms.push('period');
  for (const k of bottoms) {
    const lh = cs * 1.7;
    if (k === 'name') {
      const lbl = c.nameLabel.trim(); ctx.font = font('400', cs); const lw = lbl ? ctx.measureText(lbl + ' ').width / ppmm : 0;
      const tw = Math.min(box.w, Math.max(30, lw + 26)); const x0 = box.x + (box.w - tw) / 2;
      if (lbl) { ctx.fillStyle = d.text; ctx.textBaseline = 'middle'; ctx.fillText(lbl, P(x0), P(bot - lh / 2)); }
      ctx.strokeStyle = hexA(d.text, .6); ctx.lineWidth = P(.18); ctx.beginPath(); ctx.moveTo(P(x0 + lw), P(bot - lh * .22)); ctx.lineTo(P(x0 + tw), P(bot - lh * .22)); ctx.stroke();
    } else center(k === 'terms' ? c.terms.trim() : c.period.trim(), '400', cs, hexA(d.text, .85), bot - lh / 2);
    bot -= lh;
  }
  const gy = top + 1, gh = bot - top - 2;
  if (c.type === 'discount') {
    if (c.disc.trim()) center(c.disc.trim(), '700', Math.min(gh * .55, 7.5 * sc), d.accent, gy + gh / 2 - (c.reward.trim() ? ss : 0));
    if (c.reward.trim()) center(c.reward.trim(), '400', ss, d.text, gy + gh / 2 + Math.min(gh * .3, 4.6));
    return;
  }
  const n = Math.max(1, Math.min(30, +c.count || 10));
  let best = null;
  for (let r = 1; r <= 5; r++) { const cols = Math.ceil(n / r); const cell = Math.min(box.w / cols, gh / r); if (!best || cell > best.cell + .01) best = { r, cols, cell }; }
  const { r, cols, cell } = best; const dia = cell * .82;
  if (dia < 8) rep.warn.push(T.wStamp(Math.round(dia * 10) / 10));
  const gx = box.x + (box.w - cols * cell) / 2, gy2 = gy + (gh - r * cell) / 2;
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols), col = i % cols;
    const inRow = row === r - 1 ? n - cols * (r - 1) : cols; const off = (cols - inRow) * cell / 2;
    const cx = gx + off + col * cell + cell / 2, cy = gy2 + row * cell + cell / 2;
    const last = c.last && i === n - 1;
    ctx.save(); ctx.strokeStyle = last ? d.accent : hexA(d.text, .55); ctx.lineWidth = P(last ? .4 : .25);
    ctx.fillStyle = last ? hexA(d.accent, .14) : 'rgba(255,255,255,0)';
    ctx.beginPath();
    if (c.shape === 'square') roundRect(ctx, P(cx - dia / 2), P(cy - dia / 2), P(dia), P(dia), P(dia * .2));
    else if (c.shape === 'heart') { const s = dia; const x = cx, y = cy - s * .05; ctx.moveTo(P(x), P(y + s * .42)); ctx.bezierCurveTo(P(x - s * .62), P(y), P(x - s * .4), P(y - s * .48), P(x), P(y - s * .2)); ctx.bezierCurveTo(P(x + s * .4), P(y - s * .48), P(x + s * .62), P(y), P(x), P(y + s * .42)); ctx.closePath(); }
    else ctx.arc(P(cx), P(cy), P(dia / 2), 0, 7);
    ctx.fill(); ctx.stroke(); ctx.restore();
    if (last && c.lastText.trim()) { let size = dia * .3; ctx.font = font('700', size); while (ctx.measureText(c.lastText.trim()).width / ppmm > dia * .86 && size > 1) { size *= .94; ctx.font = font('700', size); } ctx.fillStyle = d.accent; ctx.textBaseline = 'middle'; const w = ctx.measureText(c.lastText.trim()).width / ppmm; ctx.fillText(c.lastText.trim(), P(cx - w / 2), P(cy)); }
    else if (c.num) { const size = Math.min(dia * .3, 2.2); ctx.font = font('400', size); ctx.fillStyle = hexA(d.text, .35); ctx.textBaseline = 'middle'; const t = String(i + 1); const w = ctx.measureText(t).width / ppmm; ctx.fillText(t, P(cx - w / 2), P(cy)); }
  }
}

/* ---------- PDF ---------- */
async function makePDF(pages) {
  const enc = new TextEncoder(); const parts = []; let len = 0; const offs = [];
  const push = x => { const u = typeof x === 'string' ? enc.encode(x) : x; parts.push(u); len += u.length; };
  const pt = mm => (mm * 72 / MM_IN).toFixed(3);
  push('%PDF-1.4\n'); push(new Uint8Array([37, 226, 227, 207, 211, 10]));
  const n = pages.length; const obj = (i, body) => { offs[i] = len; push(`${i} 0 obj\n`); if (typeof body === 'string') push(body); else body(); push('\nendobj\n'); };
  const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Kids [${kids}] /Count ${n} >>`);
  pages.forEach((p, i) => {
    const pid = 3 + i * 3, iid = pid + 1, cid = pid + 2;
    const W = pt(p.wmm), H = pt(p.hmm);
    obj(pid, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /TrimBox [${pt(p.b)} ${pt(p.b)} ${pt(p.wmm - p.b)} ${pt(p.hmm - p.b)}] /BleedBox [0 0 ${W} ${H}] /Resources << /XObject << /Im${i} ${iid} 0 R >> >> /Contents ${cid} 0 R >>`);
    obj(iid, () => { push(`<< /Type /XObject /Subtype /Image /Width ${p.px} /Height ${p.py} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpg.length} >>\nstream\n`); push(p.jpg); push('\nendstream'); });
    const cs = `q ${W} 0 0 ${H} 0 0 cm /Im${i} Do Q`;
    obj(cid, `<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`);
  });
  const xref = len; const total = 3 + n * 3;
  push(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let i = 1; i < total; i++) push(String(offs[i]).padStart(10, '0') + ' 00000 n \n');
  push(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
const toBlob = (c, type, q) => new Promise(r => c.toBlob(r, type, q));
function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
function fileBase() {
  const nm = (S.front.items.find(i => i.on && i.v.trim() && (i.t === (S.front.kind === 'shop' ? 'company' : 'name'))) || {}).v || '';
  const safe = nm.trim().replace(/[^\p{L}\p{N} _.-]/gu, '').slice(0, 24);
  return (APP === 'ja' ? '名刺' : '명함') + (safe ? '_' + safe : '');
}
async function exportPNG(key) {
  const side = getSide(key); const ims = await prepare(side); const c = document.createElement('canvas');
  renderCard(c, side, key, 300 / MM_IN, {}, ims);
  download(await toBlob(c, 'image/png'), `${fileBase()}_${key === 'front' ? T.front : T.back}.png`);
}
async function exportPDF() {
  const keys = S.backType === 'none' ? ['front'] : ['front', 'back']; const pages = [];
  for (const k of keys) {
    const side = getSide(k); const ims = await prepare(side); const c = document.createElement('canvas');
    renderCard(c, side, k, 600 / MM_IN, {}, ims);
    const { W, H } = dims(k); const b = +S.bleed || 0;
    const jpg = new Uint8Array(await (await toBlob(c, 'image/jpeg', 0.95)).arrayBuffer());
    pages.push({ jpg, px: c.width, py: c.height, wmm: W + 2 * b, hmm: H + 2 * b, b });
  }
  download(await makePDF(pages), `${fileBase()}.pdf`);
}

/* ---------- UI ---------- */
const app = $('#app');
let drawToken = 0;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(t._h); t._h = setTimeout(() => t.hidden = true, 3200); }
function seg(name, opts, cur, sideKey, rebuild = true) {
  return `<div class="seg" role="group">` + opts.map(([v, lbl]) => `<button type="button" data-side="${sideKey}" data-set="${name}" data-val="${esc(v)}" ${rebuild ? 'data-rebuild="1"' : ''} aria-pressed="${String(cur) === String(v)}">${esc(lbl)}</button>`).join('') + `</div>`;
}
const swatches = ['#ffffff', '#f6efe4', '#fbeef0', '#eef4ee', '#eaf1f8', '#fff7d6', '#22262b', '#1f3a5f', '#3f6b4f', '#7a4a2a', '#b5506a', '#2563a6', '#c2410c', '#111111'];
function colorRow(sideKey, path, cur) {
  return `<div class="sw">` + swatches.map(c => `<button type="button" class="dot" style="background:${c}" data-side="${sideKey}" data-set="${path}" data-val="${c}" aria-label="${c}" aria-pressed="${cur === c}"></button>`).join('') + `<input type="color" data-side="${sideKey}" data-bind="${path}" value="${esc(cur)}" aria-label="color"></div>`;
}
function get(o, path) { return path.split('.').reduce((a, k) => a == null ? a : a[k], o); }
function set(o, path, v) { const ks = path.split('.'); const last = ks.pop(); const t = ks.reduce((a, k) => a[k], o); t[last] = v; }

function itemsBlock(sideKey, side) {
  const isLang = sideKey === 'back' && S.backType === 'lang';
  const front = S.front.items;
  const rows = side.items.map((it, idx) => {
    const tn = L.types[it.t]; const src = isLang && it.src ? front.find(f => f.id === it.src) : null;
    const ph = isLang && L.intlPh && L.intlPh[it.t] ? L.intlPh[it.t] : tn[1];
    const multi = ['address', 'slogan', 'hours', 'custom'].includes(it.t);
    const input = multi ? `<textarea rows="1" data-side="${sideKey}" data-item="${it.id}" data-ib="v" placeholder="${esc(ph)}">${esc(it.v)}</textarea>`
      : `<input type="text" data-side="${sideKey}" data-item="${it.id}" data-ib="v" value="${esc(it.v)}" placeholder="${esc(ph)}">`;
    const custom = it.t === 'custom' ? `<div class="cust"><input type="text" data-side="${sideKey}" data-item="${it.id}" data-ib="cn" value="${esc(it.cn)}" placeholder="${esc(T.customName)}"><label class="chk"><input type="checkbox" data-side="${sideKey}" data-item="${it.id}" data-ib="cs" ${it.cs ? 'checked' : ''}> ${T.customShow}</label></div>` : '';
    const lbo = CONTACT_TYPES.includes(it.t) && it.t !== 'custom' ? `<details class="lbo"><summary>${T.labelOverride}</summary><input type="text" data-side="${sideKey}" data-item="${it.id}" data-ib="lb" value="${esc(it.lb)}" placeholder="${esc(labelFor(side, Object.assign({}, it, { lb: '' }))?.text || '')}"></details>` : '';
    const canDup = it.t !== 'custom';
    return `<div class="item ${it.on ? 'on' : ''}" data-row="${it.id}">
      <label class="tg"><input type="checkbox" data-side="${sideKey}" data-item="${it.id}" data-ib="on" ${it.on ? 'checked' : ''}><span></span></label>
      <div class="ib"><div class="it">${esc(it.t === 'custom' ? (it.cn || tn[0]) : tn[0])}</div>${input}${src && src.v.trim() ? `<div class="orig">${T.frontWas}: ${esc(src.v)}</div>` : ''}${custom}${lbo}</div>
      <div class="ia"><button type="button" class="ic" data-side="${sideKey}" data-act="up" data-id="${it.id}" aria-label="${T.up}" ${idx === 0 ? 'disabled' : ''}>▲</button><button type="button" class="ic" data-side="${sideKey}" data-act="down" data-id="${it.id}" aria-label="${T.down}" ${idx === side.items.length - 1 ? 'disabled' : ''}>▼</button>${canDup ? `<button type="button" class="ic plus" data-side="${sideKey}" data-act="dup" data-id="${it.id}" title="${T.addMore}" aria-label="${T.addMore}">＋</button>` : ''}${it.dup || it.t === 'custom' ? `<button type="button" class="ic" data-side="${sideKey}" data-act="del" data-id="${it.id}" aria-label="${T.del}">✕</button>` : ''}</div>
    </div>`;
  }).join('');
  return `<section class="card"><div class="ch"><h2>${T.items}</h2><button type="button" class="btn line small" data-act="resetSide" data-side="${sideKey}">${sideKey === 'front' ? T.resetFront : T.resetBack}</button></div><p class="hint">${T.itemsHint}</p>
    ${isLang && side.lang.startsWith('zh') ? `<p class="hint">${T.zhNote}</p>` : ''}
    <label>${T.kind}</label>${seg('kind', [['person', T.kindPerson], ['shop', T.kindShop], ['none', T.kindNone]], side.kind, sideKey, false)}
    <div class="items">${rows}</div><button type="button" class="btn line" data-side="${sideKey}" data-act="addCustom">${T.addCustom}</button></section>`;
}
let layOpen = false;
const YPOS = {};
const pinned0 = it => it.yp !== undefined && it.yp !== null && it.yp !== '';
function layoutBlock(sideKey, side, lk) {
  const d = side.d; const lay = d.layout[lk];
  const ah = d.ah || (lay === 'center' ? 'center' : 'left'), ac = d.ac || (lay === 'center' ? 'center' : 'left');
  const a2p = a => a === 'center' ? 50 : a === 'right' ? 100 : 0;
  const pv = (v, a) => (v === undefined || v === null || v === '') ? a2p(a) : +v;
  const rows = [];
  for (const it of side.items) if (it.on) rows.push([it.id, typeName(it) + (String(it.v).trim() ? ' · ' + String(it.v).trim().split('\n')[0].slice(0, 18) : ''), pv(it.x, HEAD_TYPES.includes(it.t) ? ah : ac), 'item', pinned0(it) ? +it.yp : (YPOS[sideKey] && YPOS[sideKey][it.id] !== undefined ? YPOS[sideKey][it.id] : 50), +it.s || 100]);
  const sl = r => r[3] === 'item'
    ? `<div class="lrow"><span class="ln">${esc(r[1])}</span>
      <label>${T.lpX}</label><input type="range" min="0" max="100" data-side="${sideKey}" data-item="${r[0]}" data-ib="x" value="${r[2]}" aria-label="${esc(r[1])} ${T.lpX}">
      <label>${T.lpY}</label><input type="range" min="0" max="100" data-side="${sideKey}" data-item="${r[0]}" data-ib="yp" value="${r[4]}" aria-label="${esc(r[1])} ${T.lpY}">
      <label>${T.lpS} <b class="v">${r[5]}%</b></label><input type="range" min="50" max="400" step="5" data-side="${sideKey}" data-item="${r[0]}" data-ib="s" data-unit="%" value="${r[5]}" aria-label="${esc(r[1])} ${T.lpS}"></div>`
    : `<div class="lrow"><span>${esc(r[1])}</span><input type="range" min="0" max="100" data-side="${sideKey}" data-bind="${r[0]}" value="${r[2]}" aria-label="${esc(r[1])}"></div>`;
  return `<details class="lay" ${layOpen ? 'open' : ''}><summary>${T.layout}</summary>
    <label class="chk"><input type="checkbox" data-side="${sideKey}" data-act2="split" ${lay === 'split' ? 'checked' : ''}> ${T.lSplit}</label>
    <label>${T.vmode}</label>${seg('d.vm', [['spread', T.vmSpread], ['compact', T.vmCompact]], d.vm || (lay === 'center' ? 'compact' : 'spread'), sideKey, false)}
    <label>${T.linePos}</label><p class="hint">${T.linePosHint}</p>
    <div class="allpos">${T.allTo} <button type="button" class="btn line small" data-side="${sideKey}" data-act="allpos" data-val="0">${T.aLeft}</button><button type="button" class="btn line small" data-side="${sideKey}" data-act="allpos" data-val="50">${T.aCenter}</button><button type="button" class="btn line small" data-side="${sideKey}" data-act="allpos" data-val="100">${T.aRight}</button> <button type="button" class="btn line small" data-side="${sideKey}" data-act="lineReset">${T.lineReset}</button></div>
    <div class="lrows">${rows.map(sl).join('')}</div></details>`;
}
function decoBlock(sideKey, side) {
  const d = side.d; const o = orientOf(sideKey); const lk = o === 'h' ? 'h' : 'v';
  const isCoupon = !!side.coupon;
  return `<section class="card" data-col="c"><h2>${T.deco}</h2>
    <label>${T.bg}</label>${seg('d.bg.style', [['solid', T.bgSolid], ['band', T.bgBand], ['leftbar', T.bgLeftbar], ['bottom', T.bgBottom], ['diag', T.bgDiag], ['circle', T.bgCircle], ['dots', T.bgDots], ['lines', T.bgLines], ['pattern', T.bgPattern]], d.bg.style, sideKey)}
    ${d.bg.style === 'pattern' ? `<label>${T.patternArt}</label><select data-side="${sideKey}" data-act="patArt">${Object.keys(ART).filter(k => !k.startsWith('scene_')).map(k => `<option value="${k}" ${k === d.bg.art ? 'selected' : ''}>${esc(k.startsWith('icon_') ? catName(CATS.find(c => 'icon_' + c.id === k) || CATS[0]) : T.artDecos + ' · ' + k.slice(5))}</option>`).join('')}</select>` : ''}
    <label>${T.bgColor}</label>${colorRow(sideKey, 'd.bg.color', d.bg.color)}
    <label>${T.accent}</label>${colorRow(sideKey, 'd.accent', d.accent)}
    <label>${T.textColor}</label>${colorRow(sideKey, 'd.text', d.text)}
    <label>${T.border}</label>${seg('d.border', [['none', T.bNone], ['line', T.bLine], ['double', T.bDouble], ['corner', T.bCorner]], d.border, sideKey, false)}
    ${isCoupon ? '' : layoutBlock(sideKey, side, lk)}
    ${isCoupon ? '' : `<label class="chk"><input type="checkbox" data-side="${sideKey}" data-bind="d.div" ${d.div ? 'checked' : ''}> ${T.divider}</label>`}
    <label>${T.font}</label>${seg('d.font', [['sans', T.fSans], ['serif', T.fSerif], ['round', T.fRound], ['classic', T.fClassic]], d.font, sideKey, false)}
    <label>${T.fontScale} <span class="v">${d.scale}%</span></label><input type="range" min="70" max="160" data-side="${sideKey}" data-bind="d.scale" value="${d.scale}">
    ${isCoupon ? '' : `<label>${T.labelStyle}</label>${seg('d.ls', [['abbr', T.lsAbbr], ['word', T.lsWord], ['en', T.lsEn], ['enUp', T.lsEnUp], ['icon', T.lsIcon], ['none', T.lsNone]], d.ls, sideKey)}
    ${['abbr', 'word', 'en', 'enUp'].includes(d.ls) ? `<label>${T.sep}</label>${seg('d.sep', [[' ', 'M 010'], ['. ', 'M. 010'], [' : ', 'M : 010'], [' | ', 'M | 010'], ['  ', 'M  010']], d.sep, sideKey, false)}` : ''}
    <label class="chk"><input type="checkbox" data-side="${sideKey}" data-bind="d.lb" ${d.lb ? 'checked' : ''}> ${T.labelBold}</label>
    <label class="chk"><input type="checkbox" data-side="${sideKey}" data-bind="d.la" ${d.la ? 'checked' : ''}> ${T.labelAccent}</label>`}
  </section>`;
}
function layersBlock(sideKey, side) {
  const rows = (side.layers || []).map((l, i) => {
    const mx = maxLayerSize(l, sideKey); const nm = l.kind === 'art' ? T.layerArt : T.layerUp;
    const thumb = l.kind === 'art' ? artURL(l.art) : l.src;
    const rg = (k, min, max, step, unit, label) => `<label>${label} <span class="v">${Math.round(l[k] * 10) / 10}${unit}</span></label><input type="range" min="${min}" max="${max}" step="${step}" data-side="${sideKey}" data-bind="layers.${i}.${k}" data-unit="${unit}" value="${l[k]}">`;
    return `<div class="layer"><div class="imgh"><img src="${thumb}" alt=""><b>${nm} ${i + 1}</b>
      <button type="button" class="btn line small" data-side="${sideKey}" data-act="fill" data-i="${i}">${T.fill}</button>
      ${i < side.layers.length - 1 ? `<button type="button" class="btn line small" data-side="${sideKey}" data-act="toFront" data-i="${i}">${T.toFront}</button>` : ''}
      <button type="button" class="btn line small" data-side="${sideKey}" data-act="rmLayer" data-i="${i}">${T.remove}</button></div>
      <div class="sub">${rg('x', 0, 100, 0.5, '%', T.posX)}${rg('y', 0, 100, 0.5, '%', T.posY)}${rg('size', 6, mx, 0.5, 'mm', T.size)}${rg('fade', 0, 90, 1, '%', T.fade)}
      ${l.kind === 'art' ? `<label>${T.tint}</label>${seg(`layers.${i}.tint`, [['accent', T.tAccent], ['text', T.tText], ['white', T.tWhite], ['black', T.tBlack]], l.tint, sideKey, false)}` : ''}</div></div>`;
  }).join('');
  const full = (side.layers || []).length >= 6;
  return `<section class="card" data-col="b"><h2>${T.images}</h2><p class="hint">${T.imgHint}</p><p class="note">${T.imgRec}</p>
    <div class="addrow">${full ? `<p class="hint">${T.maxLayers}</p>` : `<label class="btn line small">${T.addUpload}<input type="file" accept="image/*" data-side="${sideKey}" data-upload="layer" hidden></label><button type="button" class="btn line small" data-side="${sideKey}" data-act="addArt">${T.addArt}</button>`}</div>
    ${rows}</section>`;
}
function qrBlock(sideKey, side) {
  const q = side.qr; const mx = qrMax(sideKey);
  return `<section class="card" data-col="b"><h2>${T.qr}</h2><label class="chk"><input type="checkbox" data-side="${sideKey}" data-bind="qr.on" data-rebuild="1" ${q.on ? 'checked' : ''}> ${T.qrOn}</label>
  ${q.on ? `<label>${T.qrUrl}</label><input type="url" data-side="${sideKey}" data-bind="qr.url" value="${esc(q.url)}" placeholder="${esc(T.qrPh)}">
    <label>${T.posX} <span class="v">${q.x}%</span></label><input type="range" min="0" max="100" step="0.5" data-side="${sideKey}" data-bind="qr.x" data-unit="%" value="${q.x}">
    <label>${T.posY} <span class="v">${q.y}%</span></label><input type="range" min="0" max="100" step="0.5" data-side="${sideKey}" data-bind="qr.y" data-unit="%" value="${q.y}">
    <label>${T.size} <span class="v">${Math.min(q.size, mx)}mm</span></label><input type="range" min="15" max="${mx}" step="0.5" data-side="${sideKey}" data-bind="qr.size" data-unit="mm" value="${Math.min(q.size, mx)}">
    <p class="hint">${T.qrNote}</p>` : ''}</section>`;
}
function catName(c) { return c[APP] || c.ko; }
function designBlock(sideKey, side) {
  const [cur, tpl] = String(side.d.preset || 'basic:clean').split(':'); const c = CATS.find(x => x.id === cur) || CATS[0];
  return `<section class="card"><h2>${T.design}</h2><p class="hint">${T.designPick}</p><div class="cats">` +
    CATS.map(x => `<button type="button" class="cat" data-side="${sideKey}" data-act="cat" data-cat="${x.id}" aria-pressed="${x.id === cur}">${x.id === 'basic' ? '' : `<img src="${artURL('icon_' + x.id)}" alt="">`}${esc(catName(x))}</button>`).join('') +
    `</div><p class="note">${T.designNow}: ${esc(catName(c))} · ${esc(T.tplNames[tpl] || '')}</p></section>`;
}
function sizeBlock() {
  const f = S.front; const sz = sizeById(S.sizeId);
  return `<section class="card"><h2>${T.sizeTitle}</h2>${seg('orient', [['h', T.horiz], ['v', T.vert]], f.orient, 'front')}
    <label>${T.sizeSel}</label><select data-act="size">${L.sizes.map(s => `<option value="${s.id}" ${s.id === S.sizeId ? 'selected' : ''}>${esc(s.n)}</option>`).join('')}</select>
    ${sz.id === 'custom' ? `<div class="two"><div><label>${T.wmm}</label><input type="number" min="40" max="120" step="0.1" data-gbind="w" value="${S.w}"></div><div><label>${T.hmm}</label><input type="number" min="25" max="120" step="0.1" data-gbind="h" value="${S.h}"></div></div>` : ''}
    <div class="two"><div><label>${T.bleed}</label><input type="number" min="0" max="5" step="0.5" data-gbind="bleed" value="${S.bleed}"></div><div><label>${T.safe}</label><input type="number" min="0" max="8" step="0.5" data-gbind="safe" value="${S.safe}"></div></div>
    <p class="hint">${T.sizeNote}</p></section>`;
}
function frontPanel() {
  const f = S.front;
  return designBlock('front', f) + sizeBlock() + itemsBlock('front', f) + decoBlock('front', f) + layersBlock('front', f) + qrBlock('front', f);
}
/* ---------- pickers ---------- */
function sampleSide(side) {
  const s = clone(side);
  s.items.forEach(i => { if (i.on && !String(i.v).trim()) { const ph = (L.types[i.t] || ['', ''])[1]; i.v = ph.replace(/^(예|例)\s*[:：]\s*/, ''); } });
  return s;
}
function closePicker() { const p = $('#picker'); if (p) p.remove(); }
function pickerShell(title, inner) {
  closePicker();
  const p = document.createElement('div'); p.id = 'picker'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-modal', 'true');
  p.innerHTML = `<div class="pbox"><div class="ph"><h3>${esc(title)}</h3><button type="button" class="btn line small" data-act="closePicker">${T.close}</button></div><div class="pbody">${inner}</div></div>`;
  app.appendChild(p); return p;
}
async function openDesignPicker(sideKey, cat) {
  const side = getSide(sideKey); const tpls = cat === 'basic' ? TPLS.basic : TPLS.cat; const c = CATS.find(x => x.id === cat);
  const p = pickerShell(T.designPickTitle(catName(c)), `<div class="dgrid">` + tpls.map(t => `<button type="button" class="dpick" data-act="pickDesign" data-side="${sideKey}" data-cat="${cat}" data-tpl="${t}"><canvas></canvas><span>${esc(T.tplNames[t])}</span></button>`).join('') + `</div>`);
  const { W, H } = dims(sideKey); const b = +S.bleed || 0;
  for (const btn of p.querySelectorAll('.dpick')) {
    const tmp = sampleSide(side); applyDesign(tmp, sideKey, cat, btn.dataset.tpl);
    const ims = await prepare(tmp); if (!document.body.contains(btn)) return;
    const cv = btn.querySelector('canvas'); const cssW = Math.min(300, btn.clientWidth - 16 || 260) * ((W + 2 * b) < (H + 2 * b) ? .6 : 1);
    renderCard(cv, tmp, sideKey, cssW / (W + 2 * b) * Math.min(2, devicePixelRatio || 1), {}, ims); cv.style.width = cssW + 'px';
  }
}
function openArtPicker(sideKey) {
  const keys = Object.keys(ART);
  const grp = (pre, title) => `<h4>${title}</h4><div class="agrid">` + keys.filter(k => k.startsWith(pre)).map(k => `<button type="button" class="apick" data-act="pickArt" data-side="${sideKey}" data-art="${k}"><img src="${artURL(k)}" alt="" loading="lazy"></button>`).join('') + `</div>`;
  pickerShell(T.artTitle, grp('icon_', T.artIcons) + grp('scene_', T.artScenes) + grp('deco_', T.artDecos));
}
function placeLayer(l, key, cx, cy) {
  const { W, H } = dims(key); const b = +S.bleed || 0; const [w, h] = layerWH(l); const TW = W + 2 * b, TH = H + 2 * b;
  const left = b + cx * W - w / 2, top = b + cy * H - h / 2;
  l.x = TW - w ? Math.max(0, Math.min(100, Math.round(left / (TW - w) * 1000) / 10)) : 50; l.y = TH - h ? Math.max(0, Math.min(100, Math.round(top / (TH - h) * 1000) / 10)) : 50;
}
function couponBlock(side) {
  const c = side.coupon; const k = 'back';
  const inp = (key, ph) => `<input type="text" data-side="${k}" data-bind="coupon.${key}" value="${esc(c[key])}" placeholder="${esc(ph)}">`;
  return `<section class="card"><div class="ch"><h2>${T.coupon}</h2><button type="button" class="btn line small" data-act="resetSide" data-side="back">${T.resetBack}</button></div><label>${T.cType}</label>${seg('coupon.type', [['stamp', T.cStamp], ['discount', T.cDiscount]], c.type, k)}
    <label>${T.cTitle}</label>${inp('title', T.phTitle)}
    ${c.type === 'stamp' ? `<label>${T.cCount} <span class="v">${c.count}</span></label><input type="range" min="3" max="20" data-side="${k}" data-bind="coupon.count" value="${c.count}">
      <label>${T.cShape}</label>${seg('coupon.shape', [['circle', T.csCircle], ['square', T.csSquare], ['heart', T.csHeart]], c.shape, k, false)}
      <label class="chk"><input type="checkbox" data-side="${k}" data-bind="coupon.num" ${c.num ? 'checked' : ''}> ${T.cNumbers}</label>
      <label class="chk"><input type="checkbox" data-side="${k}" data-bind="coupon.last" data-rebuild="1" ${c.last ? 'checked' : ''}> ${T.cLast}</label>
      ${c.last ? `<label>${T.cLastText}</label>${inp('lastText', T.phLast)}` : ''}` : `<label>${T.cDiscountText}</label>${inp('disc', T.phDiscount)}`}
    <label>${T.cReward}</label>${inp('reward', T.phReward)}
    <label>${T.cPeriod}</label>${inp('period', T.phPeriod)}
    <label>${T.cTerms}</label>${inp('terms', T.phTerms)}
    <label class="chk"><input type="checkbox" data-side="${k}" data-bind="coupon.nameOn" data-rebuild="1" ${c.nameOn ? 'checked' : ''}> ${T.cName}</label>
    ${c.nameOn ? `<label>${T.cNameLabel}</label>${inp('nameLabel', T.phNameLabel)}` : ''}
    <p class="hint">${T.wCouponPaper}</p></section>`;
}
function backPanel() {
  const types = [['none', T.backNone, T.backNoneHint], ['lang', T.backLang, T.backLangHint], ['free', T.backFree, T.backFreeHint], ['coupon', T.backCoupon, T.backCouponHint]];
  let h = `<section class="card"><h2>${T.backTitle}</h2><div class="btype">` + types.map(([v, n, hint]) => `<button type="button" data-act="btype" data-val="${v}" aria-pressed="${S.backType === v}"><b>${n}</b><small>${hint}</small></button>`).join('') + `</div></section>`;
  if (S.backType === 'none') return h;
  const side = backSide();
  h += `<section class="card"><h2>${T.backOrient}</h2>${seg('backOrientMode', [['same', T.sameAsFront], ['own', T.ownOrient]], S.backOrientMode, 'g')}
    ${S.backOrientMode === 'own' ? seg('backOrient', [['h', T.horiz], ['v', T.vert]], S.backOrient, 'g') : ''}</section>`;
  if (S.backType === 'lang') {
    h += `<section class="card"><h2>${T.backLangSel}</h2><select data-act="blang">${L.backLangs.map(l => `<option value="${l}" ${l === S.backLang ? 'selected' : ''}>${T.langName[l]}</option>`).join('')}</select>
      <button type="button" class="btn line small" data-act="refront">${T.resetFromFront}</button></section>` + designBlock('back', side) + itemsBlock('back', side) + decoBlock('back', side) + layersBlock('back', side) + qrBlock('back', side);
  } else if (S.backType === 'free') h += designBlock('back', side) + itemsBlock('back', side) + decoBlock('back', side) + layersBlock('back', side) + qrBlock('back', side);
  else h += couponBlock(side) + decoBlock('back', side) + layersBlock('back', side);
  return h;
}
function savePanel() {
  const b = +S.bleed || 0; const dF = dims('front');
  const w = +(dF.W + 2 * b).toFixed(1), hh = +(dF.H + 2 * b).toFixed(1);
  const px = Math.round(w * 300 / MM_IN), py = Math.round(hh * 300 / MM_IN);
  const two = S.backType !== 'none';
  return `<section class="card"><h2>${T.saveTitle}</h2><p>${T.saveLead}</p><p class="hint">${T.fileInfo(w, hh, px, py)}</p>
    <div class="warn" id="warn"></div>
    <div class="savebtns"><button type="button" class="btn" data-act="png" data-k="front">${T.savePngF}</button>
    ${two ? `<button type="button" class="btn" data-act="png" data-k="back">${T.savePngB}</button>` : ''}
    <button type="button" class="btn dark" data-act="pdf">${two ? T.savePdfDouble : T.savePdfSingle}</button></div>
    ${T.printLink ? `<div class="printad"><p class="adnote">${T.printAdNote}</p><a class="btn line" href="${T.printLink}" target="_blank" rel="sponsored noopener">🖨 ${T.printLinkText}</a><p class="hint">${T.printLinkHint}</p></div>` : ''}
    <p class="hint">${T.draftNote}</p><button type="button" class="btn line small" data-act="resetAll">${T.resetAll}</button></section>`;
}
function build() {
  const st = S.step;
  document.body.dataset.step = st;
  $('#steps').innerHTML = [['front', T.stepFront], ['back', T.stepBack], ['save', T.stepSave]].map(([k, n]) => `<button type="button" data-act="step" data-val="${k}" aria-current="${st === k ? 'step' : 'false'}">${n}</button>`).join('');
  $('#panel').innerHTML = st === 'front' ? frontPanel() : st === 'back' ? backPanel() : savePanel();
  $('#hact').innerHTML = (st !== 'front' ? `<button type="button" class="btn line" data-act="step" data-val="${st === 'save' ? 'back' : 'front'}">${T.prevArrow}</button>` : '') +
    (st === 'front' ? `<button type="button" class="btn" data-act="step" data-val="back">${T.nextBack}</button>` : st === 'back' ? `<button type="button" class="btn" data-act="step" data-val="save">${T.nextSave}</button>` : `<button type="button" class="btn dark" data-act="pdf">${T.savePdf}</button>`);
  const pb = $('#panelB'), pc = $('#panelC'); pb.innerHTML = ''; pc.innerHTML = '';
  const mode = layoutMode();
  if (mode !== 'mobile') {
    $('#panel').querySelectorAll('[data-col="b"]').forEach(el => pb.appendChild(el));
    $('#panel').querySelectorAll('[data-col="c"]').forEach(el => (mode === 'wide' ? pc : pb).appendChild(el));
  }
  lastDesk = mode;
  app.querySelectorAll('textarea').forEach(autoGrow);
  draw();
}
const layoutMode = () => innerWidth >= 1200 ? 'wide' : innerWidth >= 900 ? 'mid' : 'mobile';
let lastDesk = null;
function autoGrow(t) { t.style.height = 'auto'; t.style.height = (t.scrollHeight + 2) + 'px'; }

async function draw() {
  const tok = ++drawToken;
  const keys = S.step === 'save' ? (S.backType === 'none' ? ['front'] : ['front', 'back']) : [S.step === 'back' && S.backType !== 'none' ? 'back' : 'front'];
  const pv = $('#pv');
  if (pv.dataset.keys !== keys.join()) { pv.innerHTML = keys.map(k => `<figure><canvas data-k="${k}"></canvas><figcaption>${k === 'front' ? T.front : T.back}</figcaption></figure>`).join(''); pv.dataset.keys = keys.join(); }
  pv.classList.toggle('dim', S.step === 'back' && S.backType === 'none');
  const warns = [];
  for (const k of keys) {
    const side = getSide(k); const ims = await prepare(side); if (tok !== drawToken) return;
    const cv = pv.querySelector(`canvas[data-k="${k}"]`);
    const { W, H } = dims(k); const b = +S.bleed || 0;
    const desk = innerWidth >= 900; const pad = desk ? 40 : 0;
    const boxW = (pv.clientWidth - pad) / (keys.length > 1 && !desk && innerWidth > 700 ? 2 : 1) - 8;
    const maxH = desk ? (keys.length > 1 ? innerHeight * 0.3 : innerHeight * 0.4) : Math.min(230, innerHeight * 0.3);
    const cssW = Math.min(boxW, maxH * (W + 2 * b) / (H + 2 * b));
    const ppmm = cssW / (W + 2 * b) * Math.min(3, devicePixelRatio || 1);
    const rep = renderCard(cv, side, k, ppmm, { guides: S.guides && S.step !== 'save' }, ims);
    YPOS[k] = rep.ypos;
    document.querySelectorAll(`input[data-ib="yp"][data-side="${k}"]`).forEach(inp => { const it = side.items.find(x => x.id === inp.dataset.item); if (it && !pinned0(it) && rep.ypos[it.id] !== undefined && document.activeElement !== inp) inp.value = rep.ypos[it.id]; });
    cv.style.width = cssW + 'px';
    warns.push(...rep.warn);
  }
  if (S.backType !== 'none' && orientOf('back') !== orientOf('front')) warns.push(T.wOrient);
  if (S.backType === 'coupon' && S.backs.coupon && S.backs.coupon.coupon.type === 'stamp') warns.push(T.wCouponPaper);
  if (S.step === 'save' && S.backType !== 'none') { const bs = backSide(); const r = renderCard(document.createElement('canvas'), bs, 'back', 2, {}, await prepare(bs)); r.warn.forEach(w => warns.includes(w) || warns.push(w)); }
  const list = [...new Set(warns)].filter(w => S.step === 'save' || w !== T.wEmpty);
  const wEl = $('#warn'); if (wEl) wEl.innerHTML = list.length ? `<b>${T.warnTitle}</b><ul>${list.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : `<p class="ok">✓ ${T.noWarn}</p>`;
  const lw = $('#livewarn'); if (lw) { lw.innerHTML = S.step !== 'save' && list.length ? `<ul>${list.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''; }
}
let drawRaf = 0;
function redraw() { cancelAnimationFrame(drawRaf); drawRaf = requestAnimationFrame(() => draw()); }

function modal(title, body, buttons) {
  return new Promise(res => {
    const m = $('#modal'); m.innerHTML = `<div class="mbox"><h3>${esc(title)}</h3><p>${esc(body)}</p><div class="mbtns">${buttons.map((b, i) => `<button type="button" class="btn ${b[2] || ''}" data-i="${i}">${esc(b[0])}</button>`).join('')}</div></div>`;
    m.hidden = false; m.onclick = e => { const t = e.target.closest('button'); if (!t) return; m.hidden = true; res(buttons[+t.dataset.i][1]); };
  });
}
function hasBackContent() {
  const s = backSide(false); if (!s) return false;
  if (s.coupon) { const c = s.coupon; return !!(c.title + c.reward + c.period + c.terms + c.disc + c.lastText + c.nameLabel).trim(); }
  return s.items.some(i => i.v.trim()) || (s.layers || []).some(l => l.kind === 'upload');
}

app.addEventListener('click', async e => {
  const b = e.target.closest('button,[data-act]'); if (!b || b.tagName === 'SELECT') return;
  const act = b.dataset.act;
  if (b.dataset.set) {
    const v = b.dataset.val; const key = b.dataset.side;
    if (key === 'g') S[b.dataset.set] = v; else if (b.dataset.set === 'orient') S.front.orient = v; else set(getSide(key), b.dataset.set, v);
    if (b.dataset.set === 'orient' || b.dataset.set === 'backOrient' || b.dataset.set === 'backOrientMode') relayDesign();
    if (b.dataset.set === 'd.bg.style' && v === 'pattern') { const dd = getSide(key).d; if (!dd.bg.art) dd.bg.art = 'icon_' + ((dd.preset || '').split(':')[0] === 'basic' ? 'office' : (dd.preset || 'office').split(':')[0]); }
    if (b.dataset.set.startsWith('d.layout.')) { const dd = getSide(key).d; const c = v === 'center'; dd.ah = dd.ac = c ? 'center' : 'left'; dd.vm = c ? 'compact' : 'spread'; }
    persist(); if (b.dataset.rebuild || key === 'g' || b.dataset.set === 'orient') build(); else { b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); redraw(); }
    return;
  }
  if (!act) return;
  const side = b.dataset.side ? getSide(b.dataset.side) : null;
  if (act === 'step') { S.step = b.dataset.val; persist(); build(); window.scrollTo({ top: 0, behavior: 'smooth' }); app.querySelectorAll('.wrap>*').forEach(c => c.scrollTop = 0); }
  else if (act === 'cat') openDesignPicker(b.dataset.side, b.dataset.cat);
  else if (act === 'pickDesign') { applyDesign(side, b.dataset.side, b.dataset.cat, b.dataset.tpl); closePicker(); persist(); build(); }
  else if (act === 'closePicker') closePicker();
  else if (act === 'addArt') openArtPicker(b.dataset.side);
  else if (act === 'pickArt') {
    if (side.layers.length >= 6) { toast(T.maxLayers); return; }
    const k = b.dataset.art; const l = { id: uid(), kind: 'art', art: k, ar: ART[k] || 1, size: k.startsWith('scene_') ? 26 : 14, x: 50, y: 50, fade: 0, tint: 'accent' };
    placeLayer(l, b.dataset.side, .78, .32); side.layers.push(l); closePicker(); persist(); build();
  }
  else if (act === 'fill') { const l = side.layers[+b.dataset.i]; l.size = maxLayerSize(l, b.dataset.side); l.x = 50; l.y = 50; persist(); build(); }
  else if (act === 'rmLayer') { side.layers.splice(+b.dataset.i, 1); persist(); build(); }
  else if (act === 'toFront') { const [l] = side.layers.splice(+b.dataset.i, 1); side.layers.push(l); persist(); build(); } else if (act === 'up' || act === 'down') {
    const i = side.items.findIndex(x => x.id === b.dataset.id); const j = act === 'up' ? i - 1 : i + 1;
    if (j >= 0 && j < side.items.length) { [side.items[i], side.items[j]] = [side.items[j], side.items[i]]; persist(); build(); }
  } else if (act === 'dup') {
    const i = side.items.findIndex(x => x.id === b.dataset.id); const src = side.items[i];
    side.items.splice(i + 1, 0, { id: uid(), t: src.t, v: '', on: true, lb: '', cn: '', cs: true, dup: true }); persist(); build();
  } else if (act === 'del') { side.items = side.items.filter(x => x.id !== b.dataset.id); persist(); build(); }
  else if (act === 'addCustom') { side.items.push({ id: uid(), t: 'custom', v: '', on: true, lb: '', cn: '', cs: true }); persist(); build(); }
  else if (act === 'btype') {
    const v = b.dataset.val;
    if (v === 'none' && S.backType !== 'none' && hasBackContent()) {
      const r = await modal(T.keepAsk, T.keepAskBody, [[T.keepYes, 'keep'], [T.keepNo, 'del', 'line'], [T.cancel, null, 'line']]);
      if (!r) return;
      if (r === 'del') { if (S.backType === 'lang') delete S.backs.lang[S.backLang]; else S.backs[S.backType] = null; }
    }
    S.backType = v; persist(); build();
  } else if (act === 'refront') { const s = backSide(); const f = S.front; s.d = clone(f.d); s.kind = f.kind; s.layers = clone(f.layers); s.qr = clone(f.qr); persist(); build(); }
  else if (act === 'png') { b.disabled = true; try { await exportPNG(b.dataset.k); toast(T.saved); } finally { b.disabled = false; } }
  else if (act === 'pdf') { b.disabled = true; try { await exportPDF(); toast(T.saved); } finally { b.disabled = false; } }
  else if (act === 'allpos') { const v = +b.dataset.val; side.items.forEach(i => i.x = v); persist(); build(); }
  else if (act === 'lineReset') { side.items.forEach(i => { delete i.x; delete i.yp; delete i.s; }); persist(); build(); }
  else if (act === 'resetSide') {
    const front = b.dataset.side === 'front';
    const r = await modal(front ? T.resetFront : T.resetBack, front ? T.resetFrontAsk : T.resetBackAsk, [[T.resetConfirm, true, 'dark'], [T.cancel, false, 'line']]);
    if (!r) return;
    if (front) { const f = S.front; f.items = makeItems(L.frontItems, L.frontOn); f.layers = f.layers.filter(l => l.fromDesign); f.qr.url = ''; f.qr.on = false; }
    else if (S.backType === 'lang') { const old = backSide(); const n = langBackFromFront(S.backLang); n.d = old.d; S.backs.lang[S.backLang] = n; }
    else if (S.backType === 'free') { const old = backSide(); const n = freeBack(); n.d = old.d; S.backs.free = n; }
    else if (S.backType === 'coupon') { const bs = backSide(); const c = bs.coupon; Object.assign(c, { title: '', reward: '', period: '', terms: '', nameLabel: '', disc: '', lastText: '' }); bs.layers = []; }
    persist(); build();
  }
  else if (act === 'resetAll') { const r = await modal(T.resetAll, T.resetAsk, [[T.resetYes, true, 'dark'], [T.cancel, false, 'line']]); if (r) { S = newState(); applyDesign(S.front, 'front', 'basic', 'clean'); persist(); build(); } }
});
app.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.act2 === 'split') { const side = getSide(t.dataset.side); const lk = orientOf(t.dataset.side) === 'h' ? 'h' : 'v'; side.d.layout[lk] = t.checked ? 'split' : 'left'; persist(); build(); return; }
  if (t.dataset.item) {
    const side = getSide(t.dataset.side); const it = side.items.find(x => x.id === t.dataset.item); if (!it) return;
    const k = t.dataset.ib; it[k] = t.type === 'checkbox' ? t.checked : t.type === 'range' ? +t.value : t.value;
    if (k === 'on') { persist(); build(); return; }
    if (k === 'on') t.closest('.item').classList.toggle('on', t.checked);
    if (k === 'cn') { const h = t.closest('.item').querySelector('.it'); if (h) h.textContent = t.value || L.types.custom[0]; }
    if (t.tagName === 'TEXTAREA') autoGrow(t);
    if (k === 's') { const v = t.previousElementSibling && t.previousElementSibling.querySelector('.v'); if (v) v.textContent = t.value + '%'; }
    persist(); redraw(); return;
  }
  if (t.dataset.bind) {
    const side = getSide(t.dataset.side); let v = t.type === 'checkbox' ? t.checked : t.type === 'range' || t.type === 'number' ? +t.value : t.value;
    set(side, t.dataset.bind, v);
    const sp = t.previousElementSibling && t.previousElementSibling.querySelector && t.previousElementSibling.querySelector('.v');
    if (sp && t.type === 'range') sp.textContent = v + (t.dataset.unit !== undefined ? t.dataset.unit : t.dataset.bind === 'd.scale' ? '%' : t.dataset.bind === 'coupon.count' ? '' : 'mm');
    if (t.type === 'color') t.parentElement.querySelectorAll('.dot').forEach(x => x.setAttribute('aria-pressed', 'false'));
    persist(); if (t.dataset.rebuild) build(); else redraw(); return;
  }
  if (t.dataset.gbind) { const v = +t.value; if (!isNaN(v) && t.value !== '') { S[t.dataset.gbind] = v; persist(); redraw(); } }
});
app.addEventListener('change', async e => {
  const t = e.target;
  if (t.dataset.act === 'size') { const s = sizeById(t.value); S.sizeId = s.id; if (s.id !== 'custom') { S.w = s.w; S.h = s.h; } persist(); build(); }
  else if (t.dataset.act === 'blang') { S.backLang = t.value; persist(); build(); }
  else if (t.dataset.act === 'patArt') { getSide(t.dataset.side).d.bg.art = t.value; persist(); redraw(); }
  else if (t.dataset.upload && t.files && t.files[0]) {
    const side = getSide(t.dataset.side);
    if (side.layers.length >= 6) { toast(T.maxLayers); return; }
    try { const r = await fileToData(t.files[0]); const l = { id: uid(), kind: 'upload', src: r.src, w: r.w, h: r.h, ar: r.w / r.h, size: 16, x: 50, y: 50, fade: 0, tint: 'none' }; placeLayer(l, t.dataset.side, .8, .3); side.layers.push(l); persist(); build(); } catch (err) { toast('⚠️'); }
  }
  else if (t.dataset.bind && (t.type === 'checkbox')) { /* handled on input */ }
});
app.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('lay')) layOpen = e.target.open; }, true);
$('#guides').addEventListener('change', e => { S.guides = e.target.checked; persist(); redraw(); });
addEventListener('resize', () => { if (layoutMode() !== lastDesk) build(); else redraw(); });

/* shell texts */
document.title = T.title + ' | ' + L.blog.name;
$('#blog').innerHTML = `${L.blog.pre}<a href="${L.blog.href}" target="_blank" rel="noopener">${esc(L.blog.name)}</a>${L.blog.post}`;
$('#h1').innerHTML = `${esc(T.title)} <small class="disc">${esc(T.disc)}</small>`; $('#lead').textContent = T.lead;
$('#guides').checked = S.guides; $('#guidesLbl').textContent = T.guides; $('#guideNote').textContent = T.guideNote;
$('#foot').textContent = T.footer;
if (document.fonts && document.fonts.ready) document.fonts.ready.then(redraw);
build();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register(document.documentElement.dataset.sw || 'sw.js').catch(() => {});
})();
