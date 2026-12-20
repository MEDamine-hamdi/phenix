import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import { PAIRS } from './words.js';

const MIN = +process.env.MIN_PLAYERS || 5, MAX = 12;
const app = express();
app.get('/health', (_, res) => res.send('ok'));
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: process.env.ORIGIN ? process.env.ORIGIN.split(',') : '*' } });
const rooms = new Map();

const pick = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const alive = r => [...r.players.values()].filter(p => p.alive);
const newCode = () => { let c; do c = Array.from({ length: 4 }, () => pick([...'ABCDEFGHJKLMNPQRSTUVWXYZ'])).join(''); while (rooms.has(c)); return c; };

function view(r, pid) {
  const me = r.players.get(pid), over = r.phase === 'over';
  return {
    code: r.code, phase: r.phase, round: r.round, host: r.host, min: MIN,
    me: me && { id: pid, word: me.word, alive: me.alive },
    players: [...r.players.values()].map(p => ({ id: p.id, name: p.name, hue: p.hue, alive: p.alive, on: p.on, revived: p.revived })),
    turn: r.phase === 'clues' ? r.order[r.turn] : null,
    clues: r.clues, voted: Object.keys(r.votes).length, myVote: r.votes[pid],
    left: r.deadline ? Math.max(0, r.deadline - Date.now()) : 0,
    burned: r.burned, note: r.note, claps: Object.keys(r.claps).length, tally: r.tally,
    result: over ? { winner: r.winner, imposter: r.imposter, a: r.pair[0], b: r.pair[1] } : null,
  };
}
function push(r) { for (const p of r.players.values()) if (p.sid && p.on) io.to(p.sid).emit('state', view(r, p.id)); }
function phase(r, name, ms, onEnd) {
  clearTimeout(r.timer); r.phase = name; r.deadline = ms ? Date.now() + ms : 0;
  if (ms) r.timer = setTimeout(onEnd, ms);
  push(r);
}

function startRound(r, note = null) {
  r.round++; r.votes = {}; r.claps = {}; r.burned = null; r.tally = {}; r.turn = 0; r.note = note;
  r.order = shuffle(alive(r).map(p => p.id));
  phase(r, 'clues', 20000, () => skipTurn(r));
}
function nextTurn(r) {
  if (++r.turn >= r.order.length) return phase(r, 'vote', 45000, () => tallyVotes(r));
  phase(r, 'clues', 20000, () => skipTurn(r));
}
function skipTurn(r) { r.clues.push({ round: r.round, id: r.order[r.turn], text: '…' }); nextTurn(r); }
function finish(r, winner) { r.winner = winner; phase(r, 'over', 0); }
function next(r, note) { alive(r).length <= 2 ? finish(r, 'imposter') : startRound(r, note); }

function tallyVotes(r) {
  const t = {};
  for (const v of Object.values(r.votes)) t[v] = (t[v] || 0) + 1;
  const max = Math.max(0, ...Object.values(t));
  const top = Object.keys(t).filter(k => t[k] === max);
  if (!max || top.length > 1) return startRound(r, 'tie');
  r.tally = t; burn(r, top[0]);
}
function burn(r, id) {
  r.burned = id; const p = r.players.get(id);
  if (id === r.imposter) return phase(r, 'guess', 25000, () => finish(r, 'innocents'));
  const out = () => { p.alive = false; next(r, 'burned'); };
  if (p.revived) return out(); // one rebirth per player
  phase(r, 'defense', 12000, () => {
    if (Object.keys(r.claps).length > (r.players.size - 1) / 2) { p.revived = true; next(r, 'revived'); } else out();
  });
}

io.on('connection', s => {
  let r, pid;
  const ok = ph => r && r.phase === ph && r.players.get(pid)?.alive;

  s.on('join', ({ code, name, pid: id, create }, ack) => {
    name = String(name || '').trim().slice(0, 14); id = String(id || '').slice(0, 40);
    if (!name || !id) return ack?.({ error: 'Entre ton prénom.' });
    let room = create ? null : rooms.get(String(code || '').toUpperCase());
    if (create) {
      room = { code: newCode(), host: id, phase: 'lobby', players: new Map(), round: 0, clues: [], votes: {}, claps: {}, tally: {}, order: [], turn: 0 };
      rooms.set(room.code, room);
    }
    if (!room) return ack?.({ error: 'Salle introuvable. Vérifie le code.' });
    let p = room.players.get(id);
    if (!p) {
      if (room.phase !== 'lobby') return ack?.({ error: 'La partie a déjà commencé.' });
      if (room.players.size >= MAX) return ack?.({ error: 'Salle pleine (12 max).' });
      p = { id, name, hue: (room.players.size * 47) % 360, alive: true, revived: false };
      room.players.set(id, p);
    }
    p.sid = s.id; p.on = true; r = room; pid = id; clearTimeout(room.gc);
    ack?.({ code: room.code }); push(room);
  });

  s.on('start', () => {
    if (!r || r.host !== pid || r.phase !== 'lobby' || r.players.size < MIN) return;
    r.pair = pick(PAIRS); r.clues = []; r.round = 0;
    r.imposter = pick([...r.players.keys()]);
    for (const p of r.players.values()) { p.alive = true; p.revived = false; p.word = p.id === r.imposter ? r.pair[1] : r.pair[0]; }
    startRound(r);
  });
  s.on('clue', t => {
    if (!ok('clues') || r.order[r.turn] !== pid) return;
    t = String(t || '').trim().split(/\s+/)[0]?.slice(0, 20);
    if (!t) return;
    if (norm(t) === norm(r.players.get(pid).word) || r.clues.some(c => norm(c.text) === norm(t))) return s.emit('warn', 'Mot interdit ou déjà utilisé.');
    r.clues.push({ round: r.round, id: pid, text: t }); nextTurn(r);
  });
  s.on('vote', t => {
    if (!ok('vote') || t === pid || !r.players.get(t)?.alive) return;
    r.votes[pid] = t;
    if (Object.keys(r.votes).length >= alive(r).length) { clearTimeout(r.timer); tallyVotes(r); } else push(r);
  });
  s.on('clap', () => { if (r?.phase === 'defense' && pid !== r.burned && r.players.has(pid)) { r.claps[pid] = 1; push(r); } });
  s.on('guess', t => { if (r?.phase === 'guess' && pid === r.imposter) finish(r, norm(t) === norm(r.pair[0]) ? 'imposter' : 'innocents'); });
  s.on('again', () => { if (r?.host === pid && r.phase === 'over') { r.clues = []; r.note = null; r.tally = {}; phase(r, 'lobby', 0); } });

  s.on('disconnect', () => {
    if (!r) return;
    const p = r.players.get(pid); if (!p || p.sid !== s.id) return;
    p.on = false;
    if (r.phase === 'lobby') {
      r.players.delete(pid);
      if (r.host === pid) r.host = r.players.keys().next().value;
    }
    if (![...r.players.values()].some(x => x.on)) { const room = r; room.gc = setTimeout(() => { clearTimeout(room.timer); rooms.delete(room.code); }, 600000); }
    else push(r);
  });
});

server.listen(process.env.PORT || 3001, () => console.log('PHÉNIX server up'));
