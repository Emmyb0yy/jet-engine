// Everything drawn around the engine: paper, frame, speed chip, rpm, the
// chapter card, balloons, controls and title block. One painter for the page
// and the video, so the film is the page itself. Returns hit boxes.
import { CHAPTERS, BUTTONS, PHASES } from './director.js';
import { SPEEDS, speedLabel, fmt, clamp, ease } from './sim.js';

export const PAL = {
  paper: '#f8f9fb', ink: '#161b26', ink2: '#4a5263', ink3: '#8a93a3', rule: '#cfd6e0', soft: '#e4e9f0',
  blue: '#2f7de1', ochre: '#d98e04', red: '#e5482f', grey: '#7b8494',
};
export const FONT = {
  serif: '"Instrument Serif", Georgia, serif',
  mono: '"IBM Plex Mono", ui-monospace, Menlo, monospace',
  sans: '"IBM Plex Sans Condensed", "Arial Narrow", Arial, sans-serif',
};
export const fontHook = { map: null };
export function font(ctx, size, fam, weight = 400, italic = false) {
  if (fontHook.map) { ctx.font = `${size}px ${fontHook.map(fam, weight, italic)}`; return; }
  ctx.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${fam}`;
}
function tracked(ctx, text, x, y, track, align = 'left') {
  if ('letterSpacing' in ctx) {
    const prev = ctx.letterSpacing; ctx.letterSpacing = `${track}px`;
    const w = ctx.measureText(text).width;
    const sx = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    const pa = ctx.textAlign; ctx.textAlign = 'left'; ctx.fillText(text, sx, y); ctx.textAlign = pa;
    ctx.letterSpacing = prev; return w;
  }
  let w = 0; for (const ch of text) w += ctx.measureText(ch).width + track;
  let cx = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
  const pa = ctx.textAlign; ctx.textAlign = 'left';
  for (const ch of text) { ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + track; }
  ctx.textAlign = pa; return w;
}
function tw(ctx, text, track) { return ctx.measureText(text).width + track * text.length; }
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// ---------- paper ----------
export function paintPaper(ctx, W, H) {
  ctx.fillStyle = PAL.paper; ctx.fillRect(0, 0, W, H);
  ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 20) {
    ctx.strokeStyle = x % 100 === 0 ? 'rgba(70,110,160,.11)' : 'rgba(70,110,160,.06)';
    ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); ctx.stroke();
  }
  for (let y = 0; y <= H; y += 20) {
    ctx.strokeStyle = y % 100 === 0 ? 'rgba(70,110,160,.11)' : 'rgba(70,110,160,.06)';
    ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); ctx.stroke();
  }
}

// ---------- layout ----------
export function layout(W, H) {
  const portrait = W / H < 1.05;
  const m = portrait ? 12 : 14;
  if (portrait) {
    const tb = 34, strip = 128;
    return {
      portrait, W, H, m,
      frame: { x: m, y: m, w: W - 2 * m, h: H - 2 * m },
      card: { x: m + 16, y: m + 46, w: Math.min(W - 2 * m - 32, 440) },
      rpm: { x: W - m - 16, y: m + 14 },
      strip: { x: m + 12, y: H - m - tb - strip, w: W - 2 * m - 24, h: strip },
      block: { x: m, y: H - m - tb, w: W - 2 * m, h: tb },
      stage: { x: m, y: m + 200, w: W - 2 * m, h: H - 2 * m - 200 - tb - strip },
      centre: [W * 0.5, m + 210 + (H - 2 * m - 200 - tb - strip) * 0.52],
    };
  }
  const tb = 34, strip = 50;
  return {
    portrait, W, H, m,
    frame: { x: m, y: m, w: W - 2 * m, h: H - 2 * m },
    card: { x: m + 18, y: m + 46, w: Math.min(430, W * 0.3) },
    rpm: { x: W - m - 18, y: m + 14 },
    strip: { x: m + 14, y: H - m - tb - strip, w: W - 2 * m - 28, h: strip },
    block: { x: m, y: H - m - tb, w: W - 2 * m, h: tb },
    stage: { x: m + 18 + Math.min(430, W * 0.3) + 10, y: m + 20, w: W - 2 * m - Math.min(430, W * 0.3) - 230, h: H - 2 * m - tb - strip - 30 },
    centre: [W * 0.6, (H - tb - strip) * 0.5 + 6],
  };
}

// ---------- the painter ----------
/**
 * ui: { eng, chapterId, chapterT, labels, labelAlpha, playing, touring, cut, apart, labelsOn, soundOn, hover, typing }
 */
export function paint(ctx, L, ui) {
  const hits = {};
  const { W, H } = L;
  const eng = ui.eng, st = eng.st;
  const ch = CHAPTERS[ui.chapterId] || CHAPTERS.wing;

  // frame and zone marks
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.5;
  ctx.strokeRect(L.frame.x + 0.75, L.frame.y + 0.75, L.frame.w - 1.5, L.frame.h - 1.5);
  font(ctx, 9, FONT.mono); ctx.fillStyle = PAL.ink3; ctx.textAlign = 'center';
  const nz = L.portrait ? 4 : 8;
  for (let i = 0; i < nz; i++) {
    const x = L.frame.x + (i + 0.5) * L.frame.w / nz;
    ctx.fillText(String(nz - i), x, L.frame.y - 3);
    ctx.fillText(String(nz - i), x, H - 3);
    if (i) { const xx = L.frame.x + i * L.frame.w / nz; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(xx, L.frame.y); ctx.lineTo(xx, L.frame.y + 6); ctx.moveTo(xx, H - L.m); ctx.lineTo(xx, H - L.m - 6); ctx.stroke(); }
  }
  ctx.textAlign = 'left';

  // speed chip
  {
    const label = speedLabel(st.slow);
    font(ctx, 10, FONT.mono, 600);
    const w = 26 + tw(ctx, label, 1.1) + 10, x = L.frame.x + (L.portrait ? 16 : 18), y = L.frame.y + 14;
    ctx.fillStyle = PAL.ink; rr(ctx, x, y, w, 20, 2); ctx.fill();
    ctx.fillStyle = st.slow < 1.05 ? PAL.red : PAL.blue;
    ctx.beginPath(); ctx.arc(x + 12, y + 10, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; tracked(ctx, label, x + 22, y + 14, 1.1);
    if (!st.playing) {
      const px = x + w + 8; font(ctx, 10, FONT.mono, 600);
      const pl = 'PAUSED', pw = tw(ctx, pl, 1.1) + 16;
      ctx.strokeStyle = PAL.red; ctx.lineWidth = 1.2; rr(ctx, px, y, pw, 20, 2); ctx.stroke();
      ctx.fillStyle = PAL.red; tracked(ctx, pl, px + 8, y + 14, 1.1);
    }
  }

  // rpm readout (as shown) and the live numbers
  {
    const { x, y } = L.rpm;
    const rpm = eng.shownRpm();
    ctx.fillStyle = 'rgba(248,249,251,0.88)'; ctx.fillRect(x - (L.portrait ? 170 : 206), y - 2, L.portrait ? 172 : 208, L.portrait ? 62 : 172);
    const big = rpm >= 100 ? fmt(rpm) : fmt(rpm, 1);
    font(ctx, L.portrait ? 26 : 30, FONT.mono, 600); ctx.fillStyle = PAL.ink; ctx.textAlign = 'right';
    font(ctx, 10, FONT.mono); const uw = ctx.measureText('RPM').width;
    font(ctx, L.portrait ? 26 : 30, FONT.mono, 600);
    ctx.fillText(big, x - uw - 5, y + 26);
    font(ctx, 10, FONT.mono); ctx.fillStyle = PAL.ink3; ctx.fillText('RPM', x, y + 26);
    // segments
    const n = 16, sw = 7, gap = 2.5, frac = clamp(st.n1 / 100);
    for (let i = 0; i < n; i++) {
      const sx = x - (n - i) * (sw + gap) + gap;
      const on = (i + 0.5) / n <= frac;
      ctx.fillStyle = on ? (i >= n - 2 ? PAL.red : PAL.ink) : PAL.soft;
      ctx.fillRect(sx, y + 34, sw, 5);
    }
    font(ctx, 9.5, FONT.mono); ctx.fillStyle = PAL.ink3;
    tracked(ctx, 'FAN, AS SHOWN', x, y + 52, 0.8, 'right');
    const rows = [
      ['N1 FAN', `${fmt(eng.n1Rpm())} rpm · ${fmt(st.n1)}%`, false],
      ['N2 CORE', `${fmt(eng.n2Rpm())} rpm · ${fmt(st.n2)}%`, false],
      ['EGT', `${fmt(eng.egt())} °C`, true],
      ['THRUST', `${fmt(Math.round(eng.thrust() / 100) * 100)} lbf`, true],
    ];
    if (!L.portrait) {
      let yy = y + 74;
      ctx.strokeStyle = PAL.soft; ctx.lineWidth = 1;
      for (const [k, v, mod] of rows) {
        font(ctx, 9.5, FONT.mono); ctx.fillStyle = PAL.ink3; ctx.textAlign = 'left';
        tracked(ctx, k, x - 196, yy, 0.8);
        font(ctx, 11.5, FONT.mono, 600); ctx.fillStyle = PAL.ink; ctx.textAlign = 'right';
        ctx.fillText(v, x - (mod ? 10 : 0), yy);
        if (mod) { ctx.fillStyle = PAL.ink3; font(ctx, 9, FONT.mono); ctx.fillText('*', x, yy - 2); }
        ctx.beginPath(); ctx.moveTo(x - 196, yy + 7.5); ctx.lineTo(x, yy + 7.5); ctx.stroke();
        yy += 19;
      }
      font(ctx, 9, FONT.mono); ctx.fillStyle = PAL.ink3; ctx.textAlign = 'right';
      ctx.fillText('* modelled, not published', x, yy + 2);
    }
    ctx.textAlign = 'left';
    hits.readouts = { x: x - 200, y, w: 200, h: 150 };
  }

  // chapter card with typed headline
  {
    const C = L.card, pad = 16;
    const typed = ui.typing ?? 1e9;
    const headSize = L.portrait ? 30 : 34;
    font(ctx, headSize, FONT.serif);
    const lines = layoutRich(ctx, ch.title, C.w - pad * 2, headSize);
    font(ctx, 10, FONT.mono);
    const subLines = wrapTracked(ctx, ch.sub.toUpperCase(), C.w - pad * 2, 1.1);
    const hasNum = !!ch.num;
    const chips = ch.phase !== undefined;
    const h = pad + (hasNum ? headSize * 0.05 : 0) + lines.length * headSize * 1.02 + 6 + subLines.length * 15 + (chips ? 32 : 0) + pad - 4;
    ctx.fillStyle = 'rgba(248,249,251,0.92)'; ctx.fillRect(C.x, C.y, C.w, h);
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2; ctx.strokeRect(C.x + 0.5, C.y + 0.5, C.w - 1, h - 1);
    const accent = chips ? PHASES[ch.phase].hue : PAL.ink;
    ctx.fillStyle = accent; ctx.fillRect(C.x, C.y, C.w, 3);
    let y = C.y + pad + headSize * 0.82;
    let budget = typed * 42; // characters typed so far
    lines.forEach((ln, li) => {
      let x = C.x + pad;
      if (li === 0 && hasNum) {
        font(ctx, headSize, FONT.serif, 400, true); ctx.fillStyle = accent;
        ctx.fillText(ch.num, x, y); x += ctx.measureText(ch.num + ' ').width;
      }
      for (const seg of ln) {
        if (budget <= 0) break;
        const txt = seg.t.slice(0, Math.max(0, Math.floor(budget)));
        budget -= seg.t.length;
        font(ctx, headSize, FONT.serif, 400, seg.em); ctx.fillStyle = seg.em ? PAL.red : PAL.ink;
        ctx.fillText(txt, x, y); x += ctx.measureText(txt).width;
      }
      y += headSize * 1.02;
    });
    // cursor block while typing
    const totalHead = lines.flat().reduce((a, s) => a + s.t.length, 0);
    y += 2;
    font(ctx, 10, FONT.mono); ctx.fillStyle = PAL.ink2;
    let sb = typed * 42 - totalHead - 4;
    subLines.forEach((s) => {
      if (sb > 0) tracked(ctx, s.slice(0, Math.floor(sb * 1.6)), C.x + pad, y, 1.1);
      sb -= s.length / 1.6;
      y += 15;
    });
    if (sb < 0 && typed < 6 && Math.floor(typed * 2.5) % 2 === 0) { ctx.fillStyle = PAL.ink; ctx.fillRect(C.x + pad, y - 25, 7, 11); }
    if (chips) {
      let cx = C.x + pad; const cy = y + 2;
      PHASES.forEach((p, i) => {
        font(ctx, 9.5, FONT.mono, 600);
        const label = p.name.toUpperCase(), w = 20 + tw(ctx, label, 1) + 8;
        const on = i === ch.phase;
        if (on) { ctx.fillStyle = p.hue; ctx.fillRect(cx, cy, w, 18); }
        ctx.fillStyle = on ? '#fff' : p.hue; ctx.beginPath(); ctx.arc(cx + 9, cy + 9, 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = on ? '#fff' : PAL.ink3; tracked(ctx, label, cx + 16, cy + 12.5, 1);
        cx += w + 6;
      });
    }
    hits.card = { x: C.x, y: C.y, w: C.w, h };
    L.cardBottom = C.y + h;
  }

  // balloons
  if (ui.labelsOn && ui.labels && ui.labels.length && ui.labelAlpha > 0.01) drawBalloons(ctx, L, ui.labels, ui.labelAlpha);

  // controls and title block
  drawStrip(ctx, L, ui, hits);
  drawTitleBlock(ctx, L);
  return hits;
}

// rich text: "<em>x</em>" segments, wrapped to width
function layoutRich(ctx, html, maxW, size) {
  const segs = [];
  html.split(/(<em>.*?<\/em>)/).forEach((s) => { if (!s) return; const em = s.startsWith('<em>'); segs.push({ t: s.replace(/<\/?em>/g, ''), em }); });
  const words = [];
  segs.forEach((s) => s.t.split(/(\s+)/).forEach((w) => { if (w) words.push({ t: w, em: s.em }); }));
  const lines = [[]]; let lw = 0;
  for (const w of words) {
    font(ctx, size, FONT.serif, 400, w.em);
    const ww = ctx.measureText(w.t).width;
    if (lw + ww > maxW && lw > 0 && w.t.trim()) { lines.push([]); lw = 0; }
    if (!lines[lines.length - 1].length && !w.t.trim()) continue;
    const ln = lines[lines.length - 1];
    const last = ln[ln.length - 1];
    if (last && last.em === w.em) last.t += w.t; else ln.push({ ...w });
    lw += ww;
  }
  return lines;
}
function wrapTracked(ctx, text, maxW, track) {
  const out = []; let line = '';
  for (const w of text.split(' ')) {
    const t = line ? line + ' ' + w : w;
    if (tw(ctx, t, track) > maxW && line) { out.push(line); line = w; } else line = t;
  }
  if (line) out.push(line);
  return out;
}

function drawBalloons(ctx, L, items, alpha) {
  const vis = items.filter((i) => !i.behind && i.x > -50 && i.x < L.W + 50);
  if (!vis.length) return;
  const midX = vis.reduce((a, i) => a + i.x, 0) / vis.length;
  const top = (L.cardBottom || 0) + 20, bottom = L.strip.y - 16;
  const colGap = L.portrait ? 30 : 34;
  const left = [], right = [];
  vis.forEach((i) => (i.x < midX || (vis.length === 1 && i.x < L.W * 0.55) ? left : right).push(i));
  if (!left.length && right.length > 2) left.push(right.shift());
  const place = (arr, side) => {
    arr.sort((a, b) => a.y - b.y);
    arr.forEach((it) => { it.ly = clamp(it.y - 40, side === 'L' && !L.portrait ? Math.max(top, L.m + 60) : top, bottom); });
    for (let k = 1; k < arr.length; k++) arr[k].ly = Math.max(arr[k].ly, arr[k - 1].ly + colGap);
    const over = arr.length ? arr[arr.length - 1].ly - bottom : 0;
    if (over > 0) arr.forEach((it) => { it.ly -= over; });
    const minX = Math.min(...arr.map((i) => i.x)), maxX = Math.max(...arr.map((i) => i.x));
    const reach = L.portrait ? 46 : 80;
    arr.forEach((it) => { it.lx = side === 'L' ? Math.max(L.m + 40, minX - reach - 40) : Math.min(L.W - L.m - 140, maxX + reach); it.side = side; });
  };
  place(left, 'L'); place(right, 'R');
  ctx.save(); ctx.globalAlpha = alpha;
  for (const it of [...left, ...right]) {
    const bx = it.side === 'L' ? it.lx + 0 : it.lx, by = it.ly;
    // leader
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(bx + (it.side === 'L' ? 10 : -10), by); ctx.lineTo(it.x, it.y); ctx.stroke();
    ctx.fillStyle = PAL.ink; ctx.beginPath(); ctx.arc(it.x, it.y, 2.4, 0, Math.PI * 2); ctx.fill();
    // balloon
    ctx.fillStyle = PAL.paper; ctx.beginPath(); ctx.arc(bx, by, 10, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 1.2; ctx.stroke();
    font(ctx, 10, FONT.mono, 600); ctx.fillStyle = PAL.ink; ctx.textAlign = 'center'; ctx.fillText(String(it.n), bx, by + 3.5);
    font(ctx, L.portrait ? 13 : 14, FONT.sans, 600);
    ctx.textAlign = it.side === 'L' ? 'right' : 'left';
    const tx = it.side === 'L' ? bx - 16 : bx + 16;
    const w = ctx.measureText(it.name).width;
    ctx.fillStyle = 'rgba(248,249,251,0.85)'; ctx.fillRect(it.side === 'L' ? tx - w - 3 : tx - 3, by - 10, w + 6, 19);
    ctx.fillStyle = PAL.ink; ctx.fillText(it.name, tx, by + 4.5);
  }
  ctx.restore(); ctx.textAlign = 'left';
}

function seg(ctx, x, y, items, h, hits, prefix, activeKey) {
  let cx = x;
  const out = [];
  items.forEach(([key, label, mono]) => {
    font(ctx, mono ? 11 : 12.5, mono ? FONT.mono : FONT.sans, mono ? 400 : 600);
    const w = ctx.measureText(label).width + 22;
    const on = key === activeKey;
    if (on) { ctx.fillStyle = PAL.ink; ctx.fillRect(cx, y, w, h); }
    ctx.fillStyle = on ? '#fff' : PAL.ink2; ctx.textBaseline = 'middle';
    ctx.fillText(label, cx + 11, y + h / 2 + 0.5); ctx.textBaseline = 'alphabetic';
    hits[prefix + key] = { x: cx, y, w, h };
    out.push(w); cx += w;
  });
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, cx - x - 1, h - 1);
  let sx = x; out.slice(0, -1).forEach((w) => { sx += w; ctx.beginPath(); ctx.moveTo(sx + 0.5, y); ctx.lineTo(sx + 0.5, y + h); ctx.stroke(); });
  return cx - x;
}
function toggle(ctx, x, y, on, label, h, hits, key) {
  font(ctx, 12.5, FONT.sans, 600);
  const w = 14 + 8 + ctx.measureText(label).width + 12;
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2; ctx.strokeRect(x + 6.5, y + h / 2 - 6.5, 13, 13);
  if (on) { ctx.fillStyle = PAL.ink; ctx.fillRect(x + 9, y + h / 2 - 4, 8, 8); }
  ctx.fillStyle = PAL.ink; ctx.textBaseline = 'middle'; ctx.fillText(label, x + 26, y + h / 2 + 0.5); ctx.textBaseline = 'alphabetic';
  hits['tg:' + key] = { x, y, w, h };
  return w;
}
function roundBtn(ctx, x, y, r, kind, hits, key, filled) {
  ctx.beginPath(); ctx.arc(x + r, y + r, r, 0, Math.PI * 2);
  ctx.fillStyle = filled ? PAL.ink : PAL.paper; ctx.fill(); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = filled ? '#fff' : PAL.ink;
  const cx = x + r, cy = y + r;
  if (kind === 'play') { ctx.beginPath(); ctx.moveTo(cx - 4, cy - 6); ctx.lineTo(cx + 6.5, cy); ctx.lineTo(cx - 4, cy + 6); ctx.closePath(); ctx.fill(); }
  else if (kind === 'pause') { ctx.fillRect(cx - 5, cy - 6, 3.5, 12); ctx.fillRect(cx + 1.5, cy - 6, 3.5, 12); }
  hits[key] = { x, y, w: 2 * r, h: 2 * r };
  return 2 * r;
}
function slider(ctx, x, y, w, frac, hits) {
  font(ctx, 9.5, FONT.mono); ctx.fillStyle = PAL.ink3;
  tracked(ctx, 'THROTTLE', x, y + 9, 1);
  ctx.textAlign = 'right'; ctx.fillText(frac < 0.02 ? 'IDLE' : frac > 0.98 ? 'TAKEOFF' : `${Math.round(frac * 100)}%`, x + w, y + 9); ctx.textAlign = 'left';
  const ty = y + 24;
  ctx.fillStyle = PAL.rule; ctx.fillRect(x, ty - 1.5, w, 3);
  ctx.fillStyle = PAL.ink; ctx.fillRect(x, ty - 1.5, w * frac, 3);
  for (let i = 0; i <= 4; i++) { ctx.fillStyle = PAL.ink3; ctx.fillRect(x + w * i / 4 - 0.5, ty + 5, 1, 4); }
  const tx = x + w * frac;
  ctx.fillStyle = PAL.paper; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.5;
  ctx.fillRect(tx - 6, ty - 9, 12, 18); ctx.strokeRect(tx - 6, ty - 9, 12, 18);
  ctx.fillStyle = PAL.red; ctx.fillRect(tx - 0.75, ty - 5, 1.5, 10);
  hits.throttle = { x: x - 6, y: ty - 12, w: w + 12, h: 24, track: { x, w, y: ty } };
}

function drawStrip(ctx, L, ui, hits) {
  const S = L.strip, eng = ui.eng, st = eng.st;
  const h = 30;
  const speedItems = SPEEDS.map((s) => [String(s), s === 1 ? 'Real' : `1/${s}`, true]);
  const activeSpeed = String(SPEEDS.reduce((a, b) => (Math.abs(Math.log(b / st.slowTarget)) < Math.abs(Math.log(a / st.slowTarget)) ? b : a)));
  const chItems = BUTTONS.map((id) => [id, (CHAPTERS[id].num ? CHAPTERS[id].num + ' ' : '') + CHAPTERS[id].btn, false]);
  const activeCh = BUTTONS.includes(ui.chapterId) ? ui.chapterId : null;
  if (!L.portrait) {
    const y = S.y + (S.h - h) / 2;
    let x = S.x;
    x += roundBtn(ctx, x, y - 1, 16, st.playing ? 'pause' : 'play', hits, 'play', true) + 10;
    x += seg(ctx, x, y, [['tour', ui.touring ? 'Film ●' : 'Film', false]], h, hits, '', ui.touring ? 'tour' : null) + 10;
    x += seg(ctx, x, y, chItems, h, hits, 'ch:', activeCh) + 10;
    x += seg(ctx, x, y, speedItems, h, hits, 'speed:', activeSpeed) + 16;
    const sw = Math.max(120, Math.min(200, S.x + S.w - x - 330));
    slider(ctx, x, y - 4, sw, st.throttle, hits); x += sw + 16;
    x += toggle(ctx, x, y, ui.cut, 'Cutaway', h, hits, 'cut');
    x += toggle(ctx, x, y, ui.apart, 'Take apart', h, hits, 'apart');
    x += toggle(ctx, x, y, ui.labelsOn, 'Labels', h, hits, 'labels');
    x += toggle(ctx, x, y, ui.soundOn, 'Sound', h, hits, 'sound');
  } else {
    let y = S.y + 2, x = S.x;
    x += roundBtn(ctx, x, y - 1, 16, st.playing ? 'pause' : 'play', hits, 'play', true) + 8;
    x += seg(ctx, x, y, [['tour', ui.touring ? 'Film ●' : 'Film', false]], h, hits, '', ui.touring ? 'tour' : null) + 8;
    x += seg(ctx, x, y, speedItems, h, hits, 'speed:', activeSpeed) + 14;
    slider(ctx, x, y - 4, S.x + S.w - x - 6, st.throttle, hits);
    y += h + 10;
    const short = BUTTONS.map((id) => [id, CHAPTERS[id].num || CHAPTERS[id].btn, true]);
    seg(ctx, S.x, y, short.map(([k, l], i) => [k, CHAPTERS[k].num ? `${l} ${CHAPTERS[k].btn}` : l, false]), h, hits, 'ch:', activeCh);
    y += h + 10; x = S.x;
    x += toggle(ctx, x, y, ui.cut, 'Cutaway', h, hits, 'cut');
    x += toggle(ctx, x, y, ui.apart, 'Take apart', h, hits, 'apart');
    x += toggle(ctx, x, y, ui.labelsOn, 'Labels', h, hits, 'labels');
    x += toggle(ctx, x, y, ui.soundOn, 'Sound', h, hits, 'sound');
  }
}

function drawTitleBlock(ctx, L) {
  const B = L.block;
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(B.x, B.y + 0.5); ctx.lineTo(B.x + B.w, B.y + 0.5); ctx.stroke();
  const cells = L.portrait
    ? [['FIG', '03', 40], ['TITLE', 'CFM56-7B turbofan · Boeing 737 NG', B.w - 40 - 120], ['DWG NO', 'JET-CFM567B-003', 120]]
    : [['FIG', '03', 52], ['TITLE', 'CFM56-7B high-bypass turbofan · Boeing 737 NG · cutaway', B.w - 52 - 170 - 150 - 200],
      ['DRAG', 'Drag to orbit · scroll to zoom', 200], ['SCALE', 'Not to scale', 150], ['DWG NO', 'JET-CFM567B-003', 170]];
  let x = B.x;
  cells.forEach(([k, v, w], i) => {
    if (i) { ctx.beginPath(); ctx.moveTo(x + 0.5, B.y); ctx.lineTo(x + 0.5, B.y + B.h); ctx.stroke(); }
    font(ctx, 8.5, FONT.mono); ctx.fillStyle = PAL.ink3; tracked(ctx, k, x + 8, B.y + 11, 0.8);
    font(ctx, 13.5, FONT.serif); ctx.fillStyle = PAL.ink; ctx.fillText(v, x + 8, B.y + 27);
    x += w;
  });
}

/** Which control sits under a point. */
export function hitTest(hits, x, y) {
  for (const [k, r] of Object.entries(hits)) {
    if (k === 'card' || k === 'readouts') continue;
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return k;
  }
  return null;
}
