"use client";
import { useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import { motion } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import { Crown, Skull, Send, Eye, EyeOff, Hand, RotateCcw, Flame } from "lucide-react";

type P = { id: string; name: string; hue: number; alive: boolean; on: boolean; revived: boolean };
type S = {
  code: string; phase: string; round: number; host: string; min: number;
  me?: { id: string; word?: string; alive: boolean }; players: P[]; turn: string | null;
  clues: { round: number; id: string; text: string }[]; voted: number; myVote?: string;
  left: number; deadline: number; burned: string | null; note?: string | null; claps: number;
  tally: Record<string, number>; result: null | { winner: string; imposter: string; a: string; b: string };
};

const Logo = ({ s = 96 }: { s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 100 100" className="flame drop-shadow-[0_0_18px_#f97316]" aria-hidden>
    <defs><linearGradient id="g" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#dc2626" /><stop offset=".6" stopColor="#f97316" /><stop offset="1" stopColor="#fde047" /></linearGradient></defs>
    <path d="M50 6C58 24 80 36 80 60a30 30 0 0 1-60 0c0-14 8-22 14-30 2 8 6 12 10 14C42 34 44 18 50 6Z" fill="url(#g)" />
    <path d="M50 44c4 8 12 12 12 22a12 12 0 0 1-24 0c0-6 4-10 7-14 1 3 3 4 5 5-1-4 0-8 0-13Z" fill="#fff7d6" opacity=".85" />
    <path d="M47 72h6l-1 20h-4z" fill="#3f3f46" /><circle cx="50" cy="71" r="5" fill="#52525b" />
  </svg>
);

const Av = ({ p, size = 40, dim = false }: { p: P; size?: number; dim?: boolean }) => (
  <div className="grid shrink-0 place-items-center rounded-full font-bold text-white" style={{
    width: size, height: size, fontSize: size / 2.3, opacity: dim ? 0.35 : 1, filter: dim ? "grayscale(1)" : undefined,
    background: `conic-gradient(from 200deg, hsl(${p.hue} 85% 55%), hsl(${(p.hue + 50) % 360} 90% 40%), hsl(${p.hue} 85% 55%))`,
  }}>{p.name[0]?.toUpperCase()}</div>
);

function useLeft(deadline: number) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!deadline) { setN(0); return; }
    const f = () => setN(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    f(); const i = setInterval(f, 250); return () => clearInterval(i);
  }, [deadline]);
  return n;
}

function Send1({ ph, on }: { ph: string; on: (t: string) => void }) {
  const [t, setT] = useState("");
  return (
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (t.trim()) { on(t.trim()); setT(""); } }}>
      <input className="input" dir="auto" autoFocus placeholder={ph} value={t} maxLength={24} onChange={(e) => setT(e.target.value)} />
      <button className="btn !w-auto" aria-label="Envoyer"><Send size={20} /></button>
    </form>
  );
}

function Word({ w }: { w?: string }) {
  const [show, setShow] = useState(false);
  return (
    <button onClick={() => setShow(!show)} className="card flex w-full items-center justify-between px-4 py-3">
      <span className="text-sm opacity-70">Ton mot secret</span>
      <span dir="auto" className="text-xl font-bold text-orange-300">{show ? w : "••••••"}</span>
      {show ? <EyeOff size={18} /> : <Eye size={18} />}
    </button>
  );
}

export default function Page() {
  const [s, setS] = useState<S | null>(null);
  const [err, setErr] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const sock = useRef<Socket | null>(null);
  const pid = useRef("");
  const left = useLeft(s?.deadline ?? 0);

  useEffect(() => {
    pid.current = localStorage.getItem("pid") || crypto.randomUUID();
    localStorage.setItem("pid", pid.current);
    setName(localStorage.getItem("name") || "");
    const c = new URLSearchParams(location.search).get("room");
    if (c) setCode(c.toUpperCase());
    const so = io(process.env.NEXT_PUBLIC_SERVER_URL || "http://localhost:3001");
    sock.current = so;
    so.on("state", (st: S) => setS({ ...st, deadline: st.left ? Date.now() + st.left : 0 }));
    so.on("warn", (m: string) => { setErr(m); setTimeout(() => setErr(""), 2500); });
    so.on("connect", () => {
      const r = sessionStorage.getItem("room"), n = localStorage.getItem("name");
      if (r && n) so.emit("join", { code: r, name: n, pid: pid.current }, (a: { error?: string }) => { if (a?.error) sessionStorage.removeItem("room"); });
    });
    return () => { so.disconnect(); };
  }, []);

  const emit = (e: string, d?: unknown) => sock.current?.emit(e, d);
  const go = (create: boolean) => {
    if (!name.trim()) return setErr("Entre ton prénom.");
    localStorage.setItem("name", name.trim());
    sock.current?.emit("join", { create, code, name, pid: pid.current }, (a: { error?: string; code?: string }) => {
      if (a.error) { setErr(a.error); return; }
      sessionStorage.setItem("room", a.code!); setErr("");
    });
  };

  if (!s) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="my-auto space-y-6 text-center">
        <div className="mx-auto w-fit"><Logo s={120} /></div>
        <div>
          <h1 className="bg-gradient-to-b from-yellow-200 to-orange-500 bg-clip-text text-5xl font-black tracking-widest text-transparent">PHÉNIX</h1>
          <p className="mt-1 text-orange-200/70">Le jeu de l'imposteur. Thème : loisirs.</p>
        </div>
        <div className="card space-y-3 p-4">
          <input className="input" placeholder="Ton prénom" maxLength={14} value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn" onClick={() => go(true)}>Créer une salle</button>
          <div className="flex gap-2">
            <input className="input text-center uppercase tracking-widest" placeholder="CODE" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
            <button className="btn !w-auto" onClick={() => go(false)}>Rejoindre</button>
          </div>
        </div>
        {err && <p role="alert" className="text-red-400">{err}</p>}
      </motion.div>
    );
  }

  const me = s.me, mine = s.turn === me?.id, spectator = !me?.alive;
  const P_ = (id: string | null) => s.players.find((p) => p.id === id);
  const burned = P_(s.burned), turnP = P_(s.turn);
  const aliveN = s.players.filter((p) => p.alive).length;
  const url = `${location.origin}?room=${s.code}`;
  const notes: Record<string, string> = { tie: "Égalité : personne n'est brûlé. Nouveau tour d'indices.", burned: "Un innocent a été brûlé. La partie continue.", revived: "Il renaît de ses cendres ! Nouveau tour d'indices." };

  const Tally = () => (
    <ul className="space-y-1 text-sm">
      {s.players.filter((p) => s.tally[p.id]).map((p) => <li key={p.id} className="flex justify-between"><span>{p.name}</span><span>{s.tally[p.id]} vote{s.tally[p.id] > 1 ? "s" : ""}</span></li>)}
    </ul>
  );

  return (
    <motion.div key={s.phase} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-1 flex-col gap-4">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2"><Logo s={32} /><b className="tracking-widest">PHÉNIX</b></div>
        <div className="flex items-center gap-2 text-sm">
          <span className="card px-3 py-1 font-mono">{s.code}</span>
          {s.deadline > 0 && <span className={`card px-3 py-1 font-mono ${left <= 5 ? "text-red-400" : ""}`}>{left}s</span>}
        </div>
      </header>
      {err && <p role="alert" className="text-center text-red-400">{err}</p>}

      {s.phase === "lobby" && (<>
        <div className="card space-y-3 p-4 text-center">
          <div className="mx-auto w-fit rounded-2xl bg-white p-3"><QRCodeSVG value={url} size={150} /></div>
          <p className="text-sm opacity-70">Scanne ou entre le code</p>
          <p className="text-4xl font-black tracking-[.3em]">{s.code}</p>
        </div>
        <ul className="card space-y-3 p-4">
          {s.players.map((p) => (
            <li key={p.id} className="flex items-center gap-3"><Av p={p} /><span>{p.name}</span>
              {p.id === s.host && <Crown size={16} className="text-yellow-400" />}
              {!p.on && <span className="text-xs opacity-50">hors ligne</span>}</li>
          ))}
        </ul>
        {s.host === me?.id
          ? <button className="btn" disabled={s.players.length < s.min} onClick={() => emit("start")}>{s.players.length < s.min ? `Il faut ${s.min} joueurs (${s.players.length})` : "Allumer le feu"}</button>
          : <p className="text-center opacity-70">En attente du lancement par l'hôte…</p>}
      </>)}

      {["clues", "vote"].includes(s.phase) && !spectator && <Word w={me?.word} />}
      {spectator && s.phase !== "lobby" && s.phase !== "over" && <p className="card p-3 text-center text-sm">Tu es éliminé. Tu regardes la suite.</p>}
      {s.note && s.phase === "clues" && <p className="card p-3 text-center text-sm text-orange-300">{notes[s.note]}</p>}

      {s.phase === "clues" && (<>
        <div className="card space-y-3 p-4 text-center">
          <p className="text-sm opacity-70">Tour {s.round}</p>
          {mine ? <><p className="text-lg font-bold text-orange-300">À toi ! Un seul mot.</p><Send1 ph="Ton indice" on={(t) => emit("clue", t)} /></>
            : <p>C'est au tour de <b>{turnP?.name}</b></p>}
        </div>
        <ul className="space-y-2">
          {s.clues.map((c, i) => { const p = P_(c.id); return p && (
            <li key={i} className="flex items-center gap-3"><Av p={p} size={30} dim={!p.alive} /><span className="opacity-70">{p.name}</span>
              <span dir="auto" className="ml-auto rounded-full bg-orange-500/20 px-3 py-1 font-bold">{c.text}</span></li>); })}
        </ul>
      </>)}

      {s.phase === "vote" && (<>
        <p className="text-center">Qui est l'imposteur ? <span className="opacity-60">({s.voted}/{aliveN} ont voté)</span></p>
        <div className="grid grid-cols-2 gap-2">
          {s.players.filter((p) => p.alive && p.id !== me?.id).map((p) => (
            <button key={p.id} disabled={spectator} onClick={() => emit("vote", p.id)}
              className={`card flex items-center gap-2 p-3 ${s.myVote === p.id ? "!border-orange-400 bg-orange-500/30" : ""}`}>
              <Av p={p} size={32} />{p.name}</button>
          ))}
        </div>
      </>)}

      {s.phase === "defense" && burned && (
        <div className="card space-y-4 p-5 text-center">
          <Skull className="mx-auto text-orange-400" size={44} />
          <p className="text-xl font-bold">{burned.name} est brûlé !</p><Tally />
          {burned.id === me?.id
            ? <p className="text-orange-300">Défends ton loisir préféré, tu as 5 secondes. Si la classe applaudit, tu renais.</p>
            : <button className="btn" onClick={() => emit("clap")}><Hand className="mr-2 inline" size={18} />Applaudir ({s.claps})</button>}
        </div>
      )}

      {s.phase === "guess" && burned && (
        <div className="card space-y-4 p-5 text-center">
          <Flame className="mx-auto text-orange-400" size={44} />
          <p className="text-xl font-bold">{burned.name} était l'imposteur !</p><Tally />
          {burned.id === me?.id
            ? <><p className="text-orange-300">Dernière chance : devine le mot des autres.</p><Send1 ph="Le mot des innocents" on={(t) => emit("guess", t)} /></>
            : <p className="opacity-80">Il tente de deviner votre mot…</p>}
        </div>
      )}

      {s.phase === "over" && s.result && (
        <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} className="card space-y-4 p-5 text-center">
          <Logo s={90} />
          <p className="text-2xl font-black">{s.result.winner === "imposter" ? "Le clou a survécu !" : "Le clou est brûlé !"}</p>
          <p>L'imposteur était <b>{P_(s.result.imposter)?.name}</b></p>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-white/10 p-3"><p className="text-xs opacity-60">Innocents</p><p dir="auto" className="text-xl font-bold">{s.result.a}</p></div>
            <div className="rounded-xl bg-orange-500/20 p-3"><p className="text-xs opacity-60">Imposteur</p><p dir="auto" className="text-xl font-bold">{s.result.b}</p></div>
          </div>
          {s.host === me?.id ? <button className="btn" onClick={() => emit("again")}><RotateCcw className="mr-2 inline" size={18} />Rejouer</button>
            : <p className="text-sm opacity-70">L'hôte peut relancer une partie.</p>}
        </motion.div>
      )}
    </motion.div>
  );
}
