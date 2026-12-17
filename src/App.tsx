import { useState, useEffect } from "react";
import { installAudioUnlock, isSoundOn, setSoundOn, playRight, playWrong, playWin, playSoftDone } from "./sound";
import { CONCEPTS, LESSONS } from "./concepts";
import type { Concept, DiagramStep, LessonId } from "./concepts";

type F = "mc" | "sc" | "vt" | "vf" | "tip";
type Mood = "happy" | "normal" | "sad";
type Item = { cid: number; f: F; k: number; retry: boolean; label: string; q: string; opts: string[]; a: string; hint: string; d?: DiagramStep };
type Screen = "home" | "play" | "end" | "exam" | "examEnd";
type ExamQ = { cid: number; u: LessonId; q: string; opts: string[]; a: string; e: string; d?: DiagramStep };
type ExamModal = "none" | "exit" | "blank";
type Saved = { xp: number; mastery: Record<number, number>; misses: Record<number, number> };

const PURPLE = "#8E5BFF";
const PURPLE_D = "#6A3FD9";
const GREEN = "#58CC02";
const GREEN_D = "#46A302";
const RED = "#FF4B4B";
const RED_D = "#D93636";
const YELLOW = "#FFC800";
const YELLOW_D = "#E0A800";
const INK = "#3C2A55";
const INK2 = "#7A6A92";
const BG = "#F6F1FF";

const byId = (id: number): Concept => CONCEPTS.find((c: Concept) => c.id === id) as Concept;
const lessonOf = (u: LessonId) => LESSONS.find((l) => l.id === u) || LESSONS[0];

function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = a[i];
    a[i] = a[j];
    a[j] = t;
  }
  return a;
}

let KEY = 0;
function makeItem(c: Concept, f: F, retry: boolean): Item {
  KEY += 1;
  const base = { cid: c.id, f, k: KEY, retry, hint: "" };
  if (f === "vt") return { ...base, label: "True or false?", q: c.vt, opts: ["True", "False"], a: "True" };
  if (f === "vf") return { ...base, label: "True or false?", q: c.vf, opts: ["True", "False"], a: "False" };
  if (f === "sc") return { ...base, label: "Apply what you know", q: c.sq, opts: shuffle([c.sa, ...c.sw]), a: c.sa, d: c.d };
  if (f === "tip") return { ...base, label: "Study Tip", q: c.tq, opts: shuffle([c.ta, ...c.tw]), a: c.ta, hint: c.tip, d: c.d };
  return { ...base, label: "Choose the best answer", q: c.q, opts: shuffle([c.a, ...c.w]), a: c.a, d: c.d };
}

// New concepts start on real 4-option multiple choice or thoughtful true/false. No giveaway forms.
function formFor(m: number): F {
  const r = Math.random();
  if (m <= 0) return r < 0.65 ? "mc" : r < 0.82 ? "vt" : "vf";
  if (m === 1) return r < 0.45 ? "sc" : r < 0.7 ? "mc" : r < 0.85 ? "vt" : "vf";
  return r < 0.6 ? "sc" : r < 0.8 ? "mc" : r < 0.9 ? "vt" : "vf";
}
// After a miss, the later challenge comes in a different form.
const REASK: Record<F, F> = { mc: "sc", sc: "mc", vt: "sc", vf: "mc", tip: "sc" };

const EXAM_PER_LESSON = 8;
const EXAM_N = EXAM_PER_LESSON * LESSONS.length; // 24
const EXAM_XP = 20;
// 24 questions: 8 from each of the 3 lessons, no repeated concepts, 4-option multiple choice only.
function buildExam(): ExamQ[] {
  const out: ExamQ[] = [];
  for (const l of LESSONS) {
    const pool = shuffle(CONCEPTS.filter((c: Concept) => c.u === l.id));
    // Make sure diagram-labeling concepts appear in the exam when the lesson has them.
    const withD = pool.filter((c: Concept) => c.d);
    const rest = pool.filter((c: Concept) => !c.d);
    const chosen = [...withD.slice(0, 2), ...rest].slice(0, EXAM_PER_LESSON);
    for (const c of chosen) {
      if (Math.random() < 0.5) out.push({ cid: c.id, u: c.u, q: c.q, opts: shuffle([c.a, ...c.w]), a: c.a, e: c.e, d: c.d });
      else out.push({ cid: c.id, u: c.u, q: c.sq, opts: shuffle([c.sa, ...c.sw]), a: c.sa, e: c.e, d: c.d });
    }
  }
  return shuffle(out);
}

const STORE = "sci5-progress-v1";
function load(): Saved {
  try {
    const raw = window.localStorage.getItem(STORE);
    if (raw) {
      const s = JSON.parse(raw) as Saved;
      return { xp: s.xp || 0, mastery: s.mastery || {}, misses: s.misses || {} };
    }
  } catch (_e) {
    // no storage
  }
  return { xp: 0, mastery: {}, misses: {} };
}

// Agile the eagle: kawaii, gender-neutral.
export function Mascot({ mood, size }: { mood: Mood; size: number }) {
  const eye = "#3A2A1E";
  const BODY = "#B5743A";
  const BODY_D = "#8E5526";
  const WING = "#9C6030";
  const HEAD = "#FFFDF7";
  const HEAD_D = "#E9E1D2";
  const BEAK = "#FFC21A";
  const BEAK_D = "#E89B00";
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-label="Agile the eagle" role="img" data-mascot="agile">
      {/* tail */}
      <path d="M44 100 L38 116 L50 110 L60 118 L70 110 L82 116 L76 100 Z" fill={BODY_D} />
      {/* wings */}
      <path d="M26 66 Q6 72 10 98 Q20 96 30 90 Z" fill={WING} />
      <path d="M94 66 Q114 72 110 98 Q100 96 90 90 Z" fill={WING} />
      {/* body */}
      <ellipse cx="60" cy="82" rx="36" ry="32" fill={BODY} />
      <ellipse cx="60" cy="90" rx="22" ry="20" fill="#E8C28E" />
      {/* talons */}
      <g fill={BEAK}>
        <ellipse cx="48" cy="112" rx="7" ry="3.5" />
        <ellipse cx="72" cy="112" rx="7" ry="3.5" />
      </g>
      {/* crown feathers */}
      <path d="M52 22 Q50 10 56 6 Q58 14 58 22 Z" fill={HEAD} stroke={HEAD_D} strokeWidth="1.5" />
      <path d="M58 20 Q60 6 66 4 Q66 13 64 21 Z" fill={HEAD} stroke={HEAD_D} strokeWidth="1.5" />
      <path d="M64 22 Q70 12 76 12 Q72 19 68 24 Z" fill={HEAD} stroke={HEAD_D} strokeWidth="1.5" />
      {/* head */}
      <circle cx="60" cy="48" r="34" fill={HEAD} stroke={HEAD_D} strokeWidth="2" />
      {/* eyes */}
      {mood === "happy" ? (
        <g fill="none" stroke={eye} strokeWidth="4" strokeLinecap="round">
          <path d="M38 48 Q46 37 54 48" />
          <path d="M66 48 Q74 37 82 48" />
        </g>
      ) : (
        <g>
          {mood === "sad" && (
            <g fill="none" stroke={eye} strokeWidth="3" strokeLinecap="round">
              <path d="M36 36 Q45 33 53 38" />
              <path d="M84 36 Q75 33 67 38" />
            </g>
          )}
          <circle cx="46" cy={mood === "sad" ? 50 : 47} r="8.5" fill={eye} />
          <circle cx="74" cy={mood === "sad" ? 50 : 47} r="8.5" fill={eye} />
          <circle cx="49" cy={mood === "sad" ? 47 : 44} r="3" fill="#FFFFFF" />
          <circle cx="77" cy={mood === "sad" ? 47 : 44} r="3" fill="#FFFFFF" />
          <circle cx="43.5" cy={mood === "sad" ? 53 : 50} r="1.4" fill="#FFFFFF" opacity="0.8" />
          <circle cx="71.5" cy={mood === "sad" ? 53 : 50} r="1.4" fill="#FFFFFF" opacity="0.8" />
        </g>
      )}
      {mood === "sad" && <path d="M34 56 Q30 64 34 68 Q38 64 34 56z" fill="#5CC8FF" />}
      {/* cheeks */}
      <ellipse cx="34" cy="60" rx="6.5" ry="3.8" fill="#FF8FA8" opacity="0.8" />
      <ellipse cx="86" cy="60" rx="6.5" ry="3.8" fill="#FF8FA8" opacity="0.8" />
      {/* beak */}
      <path d="M52 56 Q60 51 68 56 Q67 66 60 72 Q53 66 52 56 Z" fill={BEAK} stroke={BEAK_D} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M56 60 Q60 62 64 60" fill="none" stroke={BEAK_D} strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function Face({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g>
      <ellipse cx={cx - 10} cy={cy} rx="3.4" ry="4.4" fill={INK} />
      <ellipse cx={cx + 10} cy={cy} rx="3.4" ry="4.4" fill={INK} />
      <circle cx={cx - 9} cy={cy - 2} r="1.3" fill="#FFFFFF" />
      <circle cx={cx + 11} cy={cy - 2} r="1.3" fill="#FFFFFF" />
      <ellipse cx={cx - 18} cy={cy + 7} rx="4.6" ry="2.8" fill="#FF8FC8" opacity="0.9" />
      <ellipse cx={cx + 18} cy={cy + 7} rx="4.6" ry="2.8" fill="#FF8FC8" opacity="0.9" />
      <path d={"M" + (cx - 4) + " " + (cy + 6) + " Q" + cx + " " + (cy + 11) + " " + (cx + 4) + " " + (cy + 6)} fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
    </g>
  );
}

function LessonIcon({ u, size }: { u: LessonId; size: number }) {
  let shape;
  if (u === "l5") {
    // kawaii Earth with spheres
    shape = (
      <g>
        <circle cx="50" cy="52" r="36" fill="#1CB0F6" />
        <path d="M28 40 Q36 28 50 34 Q52 46 42 50 Q30 52 28 40z" fill="#58CC02" />
        <path d="M56 58 Q70 52 76 62 Q72 78 60 76 Q52 70 56 58z" fill="#7ED957" />
        <circle cx="70" cy="32" r="7" fill="#FFFFFF" opacity="0.85" />
        <Face cx={48} cy={56} />
      </g>
    );
  } else if (u === "l6") {
    // kawaii water drop with cycle arrows
    shape = (
      <g>
        <path d="M14 50 A36 36 0 0 1 80 26" fill="none" stroke="#46A302" strokeWidth="6" strokeLinecap="round" />
        <path d="M86 50 A36 36 0 0 1 20 74" fill="none" stroke="#46A302" strokeWidth="6" strokeLinecap="round" />
        <polygon points="80,16 92,28 76,32" fill="#46A302" />
        <polygon points="20,84 8,72 24,68" fill="#46A302" />
        <path d="M50 20 Q72 48 72 60 A22 22 0 1 1 28 60 Q28 48 50 20z" fill="#1CB0F6" />
        <Face cx={50} cy={62} />
      </g>
    );
  } else {
    // kawaii sun with energy arrow to a leaf
    shape = (
      <g>
        <g stroke="#FFC800" strokeWidth="5" strokeLinecap="round">
          <path d="M36 8 V16" /><path d="M12 32 H20" /><path d="M18 14 L24 20" /><path d="M54 14 L48 20" /><path d="M60 32 H66" />
        </g>
        <circle cx="36" cy="32" r="16" fill="#FFC800" />
        <Face cx={36} cy={32} />
        <path d="M52 62 Q66 50 86 54" fill="none" stroke="#DB7F00" strokeWidth="5" strokeLinecap="round" />
        <path d="M58 84 Q58 58 90 56 Q92 84 62 88 Z" fill="#58CC02" />
        <path d="M62 86 L86 60" stroke="#46A302" strokeWidth="2.5" />
      </g>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      {shape}
    </svg>
  );
}

// Small water-cycle diagram. The marked step is shown as "?".
function WaterDiagram({ mark }: { mark: DiagramStep }) {
  const lab = (step: DiagramStep, text: string, x: number, y: number, color: string) => {
    const on = mark === step;
    return (
      <g data-diagram-step={step}>
        <rect x={x - 46} y={y - 12} width="92" height="24" rx="12" fill={on ? "#FFC800" : "#FFFFFF"} stroke={on ? "#E0A800" : color} strokeWidth="2.5" />
        <text x={x} y={y + 5} textAnchor="middle" fontSize={on ? 17 : 12.5} fontWeight="800" fill={on ? INK : color} fontFamily="Nunito, sans-serif">
          {on ? "?" : text}
        </text>
      </g>
    );
  };
  const A = "#5A6B8A";
  return (
    <svg viewBox="0 0 360 230" width="100%" className="sci-diagram" style={{ maxWidth: 420, display: "block", margin: "0 auto 14px" }} role="img" aria-label="Water cycle diagram" data-water-diagram={mark}>
      <rect x="0" y="0" width="360" height="230" rx="18" fill="#DFF3FF" />
      {/* sun */}
      <circle cx="32" cy="32" r="17" fill="#FFC800" />
      <g stroke="#FFC800" strokeWidth="3" strokeLinecap="round">
        <path d="M32 7 V11" /><path d="M32 53 V57" /><path d="M7 32 H11" /><path d="M53 32 H57" /><path d="M14 14 L17 17" /><path d="M47 47 L50 50" /><path d="M14 50 L17 47" /><path d="M47 17 L50 14" />
      </g>
      {/* mountains */}
      <polygon points="236,196 300,100 364,196" fill="#9AA7B8" />
      <polygon points="287,120 300,100 313,120 306,116 300,122 294,115" fill="#FFFFFF" />
      <polygon points="196,196 240,140 284,196" fill="#7E8DA3" />
      {/* land, lake, stream */}
      <path d="M0 178 Q90 170 180 180 Q270 190 360 176 V230 H0 Z" fill="#8ED16B" />
      <path d="M262 184 Q220 214 150 204" fill="none" stroke="#1CB0F6" strokeWidth="7" strokeLinecap="round" />
      <ellipse cx="76" cy="204" rx="66" ry="17" fill="#1CB0F6" />
      {/* trees */}
      <g>
        <rect x="150" y="176" width="6" height="16" fill="#8E5526" />
        <polygon points="153,140 136,178 170,178" fill="#3E9B2D" />
        <rect x="182" y="178" width="6" height="14" fill="#8E5526" />
        <polygon points="185,148 170,180 200,180" fill="#4CAF3A" />
      </g>
      {/* cloud */}
      <g fill="#FFFFFF" stroke="#C9D8EA" strokeWidth="1.5">
        <ellipse cx="236" cy="52" rx="42" ry="20" />
        <ellipse cx="210" cy="58" rx="24" ry="15" />
        <ellipse cx="262" cy="58" rx="24" ry="15" />
        <circle cx="236" cy="40" r="18" />
      </g>
      {/* rain */}
      <g stroke="#1C7ED6" strokeWidth="3" strokeLinecap="round">
        <path d="M222 76 L218 86" /><path d="M238 78 L234 88" /><path d="M254 76 L250 86" />
      </g>
      {/* arrows */}
      <g fill="none" stroke={A} strokeWidth="4" strokeLinecap="round">
        <path d="M58 182 Q50 150 62 118" />
        <path d="M168 136 Q164 112 176 92" />
        <path d="M92 104 Q130 80 188 66" />
        <path d="M282 70 Q300 90 306 112" />
        <path d="M262 196 Q236 208 206 208" />
      </g>
      <g fill={A}>
        <polygon points="62,110 55,124 70,123" />
        <polygon points="178,84 170,97 184,97" />
        <polygon points="196,64 182,60 185,73" />
        <polygon points="308,120 300,108 313,107" />
        <polygon points="198,208 211,202 211,214" />
      </g>
      {/* labels */}
      {lab("condensation", "Condensation", 236, 16, "#5A6B8A")}
      {lab("evaporation", "Evaporation", 58, 146, "#1C7ED6")}
      {lab("transpiration", "Transpiration", 128, 116, "#2F7D1F")}
      {lab("precipitation", "Precipitation", 312, 134, "#1C7ED6")}
      {lab("runoff", "Runoff", 300, 212, "#1592CF")}
    </svg>
  );
}

const CHEERS = ["Awesome job!", "You nailed it!", "Sharp thinking!", "Way to soar!", "Great scientist!", "Spot on!", "Brilliant!"];
const OOPS = ["Not quite. Read the explanation, and Agile will bring this one back.", "Almost! Let's learn from this one together.", "Good try! Every scientist learns from mistakes."];
const CONFETTI = ["#FFC800", "#FF7AC6", "#1CB0F6", "#58CC02", "#FF9600", "#8E5BFF"];

export default function App() {
  const font = '"Nunito", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const [saved, setSaved] = useState<Saved>(() => load());
  const [screen, setScreen] = useState<Screen>("home");
  const [lessonName, setLessonName] = useState<string>("");
  const [lessonKey, setLessonKey] = useState<string>("all");
  const [queue, setQueue] = useState<Item[]>([]);
  const [idx, setIdx] = useState<number>(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [streak, setStreak] = useState<number>(0);
  const [bestStreak, setBestStreak] = useState<number>(0);
  const [right, setRight] = useState<number>(0);
  const [wrong, setWrong] = useState<number>(0);
  const [gained, setGained] = useState<number>(0);
  const [cheer, setCheer] = useState<string>("");
  const [missed, setMissed] = useState<number[]>([]);
  const [exam, setExam] = useState<ExamQ[]>([]);
  const [exIdx, setExIdx] = useState<number>(0);
  const [exAns, setExAns] = useState<(string | null)[]>([]);
  const [exModal, setExModal] = useState<ExamModal>("none");
  const [showRight, setShowRight] = useState<boolean>(false);
  const [soundOn, setSound] = useState<boolean>(() => isSoundOn());

  useEffect(() => {
    installAudioUnlock();
  }, []);

  const toggleSound = () => {
    const on = !soundOn;
    setSoundOn(on);
    setSound(on);
  };

  const soundToggle = (
    <button
      type="button"
      className="sci-sound-btn"
      data-sound-toggle={soundOn ? "on" : "off"}
      onClick={toggleSound}
      aria-label={soundOn ? "Mute sounds" : "Unmute sounds"}
      aria-pressed={!soundOn}
      title={soundOn ? "Sound on" : "Sound off"}
      style={{
        width: 40,
        height: 40,
        borderRadius: 12,
        border: "2px solid " + (soundOn ? "#D9CBFA" : "#E2D9F0"),
        borderBottom: "4px solid " + (soundOn ? "#C3AEEF" : "#D2C6E6"),
        background: soundOn ? "#FFFFFF" : "#EFEAF7",
        color: soundOn ? PURPLE : "#9A90AD",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        cursor: "pointer",
        padding: 0,
        flexShrink: 0,
      }}
    >
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 9.5 V14.5 H7.5 L12.5 18.5 V5.5 L7.5 9.5 Z" fill="currentColor" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
        {soundOn ? (
          <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M15.5 9 Q17 12 15.5 15" />
            <path d="M18 6.8 Q21 12 18 17.2" />
          </g>
        ) : (
          <g fill="none" stroke="#E5484D" strokeWidth="2.2" strokeLinecap="round">
            <path d="M16 9.5 L21 14.5" />
            <path d="M21 9.5 L16 14.5" />
          </g>
        )}
      </svg>
    </button>
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(STORE, JSON.stringify(saved));
    } catch (_e) {
      // no storage
    }
  }, [saved]);

  const m = (id: number): number => saved.mastery[id] || 0;

  const startExam = () => {
    const qs = buildExam();
    setExam(qs);
    setExIdx(0);
    setExAns(qs.map(() => null));
    setExModal("none");
    setShowRight(false);
    setScreen("exam");
    window.scrollTo(0, 0);
  };

  const finishExam = () => {
    const misses = { ...saved.misses };
    const mastery = { ...saved.mastery };
    exam.forEach((q: ExamQ, i: number) => {
      if (exAns[i] !== q.a) {
        misses[q.cid] = (misses[q.cid] || 0) + 1;
        mastery[q.cid] = Math.max(0, (mastery[q.cid] || 0) - 1);
      }
    });
    setSaved({ ...saved, xp: saved.xp + EXAM_XP, misses, mastery });
    const correct = exam.filter((q: ExamQ, i: number) => exAns[i] === q.a).length;
    if (Math.round((correct / exam.length) * 100) >= 70) playWin();
    else playSoftDone();
    setExModal("none");
    setScreen("examEnd");
    window.scrollTo(0, 0);
  };

  // Pick concepts with the lowest mastery first; for mixed practice, balance across the 3 lessons.
  const lowest = (pool: Concept[], n: number): Concept[] =>
    shuffle(pool)
      .sort((x: Concept, y: Concept) => m(x.id) - m(y.id))
      .slice(0, n);

  const start = (key: string, name: string) => {
    let chosen: Concept[] = [];
    if (key === "all") {
      for (const l of LESSONS) chosen.push(...lowest(CONCEPTS.filter((c: Concept) => c.u === l.id), 2));
      chosen = shuffle(chosen);
    } else if (key === "weak") {
      const pool = CONCEPTS.filter((c: Concept) => (saved.misses[c.id] || 0) > 0 && m(c.id) < 4);
      chosen = lowest(pool.length ? pool : CONCEPTS, 6);
    } else {
      chosen = lowest(CONCEPTS.filter((c: Concept) => c.u === key), 6);
    }
    const pass1 = chosen.map((c: Concept) => makeItem(c, formFor(m(c.id)), false));
    const pass2 = shuffle(chosen).map((c: Concept) => makeItem(c, formFor(m(c.id) + 1), false));
    setQueue([...pass1, ...pass2]);
    setLessonKey(key);
    setLessonName(name);
    setIdx(0);
    setPicked(null);
    setStreak(0);
    setBestStreak(0);
    setRight(0);
    setWrong(0);
    setGained(0);
    setMissed([]);
    setScreen("play");
    window.scrollTo(0, 0);
  };

  const item: Item | undefined = queue[idx];

  const choose = (opt: string) => {
    if (picked !== null || !item) return;
    setPicked(opt);
    const c = byId(item.cid);
    const cur = m(c.id);
    if (opt === item.a) {
      const s = streak + 1;
      playRight(s);
      setStreak(s);
      if (s > bestStreak) setBestStreak(s);
      setRight(right + 1);
      const pts = s >= 5 ? 15 : 10;
      setGained(gained + pts);
      setCheer(s >= 3 ? s + " in a row! " + CHEERS[s % CHEERS.length] : CHEERS[Math.floor(Math.random() * CHEERS.length)]);
      const misses = { ...saved.misses };
      const nm = Math.min(4, cur + 1);
      if (nm >= 4) delete misses[c.id];
      setSaved({ ...saved, xp: saved.xp + pts, mastery: { ...saved.mastery, [c.id]: nm }, misses });
    } else {
      playWrong();
      setStreak(0);
      setWrong(wrong + 1);
      setCheer(OOPS[Math.floor(Math.random() * OOPS.length)]);
      if (!missed.includes(c.id)) setMissed([...missed, c.id]);
      setSaved({
        ...saved,
        mastery: { ...saved.mastery, [c.id]: Math.max(0, cur - 1) },
        misses: { ...saved.misses, [c.id]: (saved.misses[c.id] || 0) + 1 },
      });
      const q = queue.slice();
      // Study Tip version 2 questions later, then a different-format challenge 5 questions later.
      q.splice(Math.min(idx + 2, q.length), 0, makeItem(c, "tip", true));
      q.splice(Math.min(idx + 5, q.length), 0, makeItem(c, REASK[item.f], true));
      setQueue(q);
    }
  };

  const next = () => {
    if (idx + 1 >= queue.length) {
      playWin();
      setScreen("end");
      window.scrollTo(0, 0);
      return;
    }
    setIdx(idx + 1);
    setPicked(null);
    window.scrollTo(0, 0);
  };

  const styles = (
    <style>{"\n      @keyframes bob { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-6px) } }\n      @keyframes pop { 0% { transform: translateY(30px); opacity: 0 } 100% { transform: translateY(0); opacity: 1 } }\n      @keyframes fall { 0% { transform: translateY(-20px) rotate(0deg); opacity: 1 } 100% { transform: translateY(620px) rotate(540deg); opacity: 0 } }\n      @keyframes shake { 0%,100% { transform: translateX(0) } 25% { transform: translateX(-6px) } 75% { transform: translateX(6px) } }\n      .sci-btn:active { transform: translateY(2px); }\n    "}</style>
  );

  const page = {
    fontFamily: font,
    color: INK,
    background: BG,
    minHeight: "100vh",
    boxSizing: "border-box" as const,
  };
  const inner = {};
  const bigBtn = (bg: string, dark: string) => ({
    width: "100%",
    padding: "15px 16px",
    borderRadius: 16,
    border: "none",
    borderBottom: "5px solid " + dark,
    background: bg,
    color: "#FFFFFF",
    fontFamily: font,
    fontSize: 18,
    fontWeight: 800,
    letterSpacing: "0.02em",
    cursor: "pointer",
  });

  const topicStars = (u: LessonId): number => {
    const cs = CONCEPTS.filter((c: Concept) => c.u === u);
    const avg = cs.reduce((s: number, c: Concept) => s + m(c.id), 0) / (cs.length * 4);
    return Math.round(avg * 3);
  };
  const weakCount = CONCEPTS.filter((c: Concept) => (saved.misses[c.id] || 0) > 0 && m(c.id) < 4).length;

  if (screen === "home") {
    return (
      <div className="sci-page" style={page}>
        {styles}
        <div className="sci-inner sci-inner-home" style={inner}>
          <div className="sci-topbar" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontWeight: 800 }}>
            <span style={{ color: PURPLE }}>5th Grade Science</span>
            <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ background: "#FFF4CC", color: "#B07D00", padding: "6px 12px", borderRadius: 999 }}>★ {saved.xp} XP</span>
              {soundToggle}
            </span>
          </div>
          <div className="sci-hero" style={{ display: "flex", alignItems: "center", gap: 12, margin: "14px 0 18px" }}>
            <div className="sci-hero-mascot" style={{ animation: "bob 2.4s ease-in-out infinite", flexShrink: 0 }}>
              <Mascot mood="happy" size={110} />
            </div>
            <div className="sci-hero-bubble" style={{ background: "#FFFFFF", borderRadius: 18, padding: "12px 14px", border: "2px solid #E6DCFA", fontSize: 16, fontWeight: 700, lineHeight: "22px" }}>
              Hi! I'm Agile. Ready to soar through 5th Grade Science?
            </div>
          </div>
          <div className={weakCount > 0 ? "sci-actions sci-actions-3" : "sci-actions"}>
          <button className="sci-btn" style={bigBtn(PURPLE, PURPLE_D)} onClick={() => start("all", "Mixed practice: Lessons 5, 6, and 7")}>
            START LESSON
          </button>
          <div>
            <button className="sci-btn" style={{ ...bigBtn(YELLOW, YELLOW_D), color: INK }} onClick={startExam}>
              EXAM MODE
            </button>
            <div className="sci-exam-note" style={{ textAlign: "center", fontSize: 13, color: INK2, fontWeight: 700, marginTop: 6 }}>{EXAM_N} multiple-choice questions</div>
          </div>
          {weakCount > 0 && (
            <div>
              <button className="sci-btn" style={bigBtn("#FF7AC6", "#E05AA8")} onClick={() => start("weak", "Review my mistakes")}>
                REVIEW MY MISTAKES ({weakCount})
              </button>
            </div>
          )}
          </div>
          <div className="sci-section-title" style={{ fontSize: 14, color: INK2, fontWeight: 800, margin: "26px 0 12px", letterSpacing: "0.06em" }}>SCIENCE LESSONS</div>
          <div className="sci-lessons">
            {LESSONS.map((t) => {
              const stars = topicStars(t.id);
              const count = CONCEPTS.filter((c: Concept) => c.u === t.id).length;
              return (
                <button
                  key={t.id}
                  className="sci-btn sci-lesson-card"
                  onClick={() => start(t.id, t.short + ": " + t.name)}
                  style={{
                    background: "#FFFFFF",
                    border: "2px solid " + t.color,
                    borderBottom: "6px solid " + t.dark,
                    borderRadius: 20,
                    padding: "10px 14px",
                    cursor: "pointer",
                    fontFamily: font,
                    color: INK,
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    textAlign: "left",
                  }}
                >
                  <LessonIcon u={t.id} size={64} />
                  <div style={{ flex: 1 }}>
                    <div className="sci-lesson-kicker" style={{ fontWeight: 900, fontSize: 13, color: t.dark, letterSpacing: "0.05em" }}>{t.short.toUpperCase()}</div>
                    <div className="sci-lesson-name" style={{ fontWeight: 800, fontSize: 16, lineHeight: "20px" }}>{t.name}</div>
                    <div className="sci-lesson-count" style={{ fontSize: 12, color: INK2, fontWeight: 700, marginTop: 2 }}>{count} key concepts</div>
                  </div>
                  <div className="sci-lesson-stars" style={{ fontSize: 18, letterSpacing: 2 }}>
                    {[0, 1, 2].map((i: number) => (
                      <span key={i} style={{ color: i < stars ? YELLOW : "#E2D9F0" }}>★</span>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
          <div className="sci-foot" style={{ fontSize: 13, color: INK2, marginTop: 20, lineHeight: "19px" }}>
            Lessons 5, 6, and 7 plus the Q2 Study Guide words. If you miss a question, Agile explains why and brings it back with a Study Tip, then asks it again in a new way. Earn stars in each lesson!
          </div>
        </div>
      </div>
    );
  }

  if (screen === "exam" || screen === "examEnd") {
    const modal = (title: string, body: string, yes: string, no: string, onYes: () => void, onNo: () => void) => (
      <div
        role="dialog"
        aria-modal="true"
        style={{ position: "fixed", inset: 0, background: "rgba(60,42,85,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, zIndex: 10 }}
      >
        <div style={{ background: "#FFFFFF", borderRadius: 22, padding: "22px 18px", maxWidth: 380, width: "100%", textAlign: "center", border: "2px solid #E6DCFA", animation: "pop 200ms ease-out" }}>
          <Mascot mood="normal" size={80} />
          <div style={{ fontSize: 21, fontWeight: 900, color: INK, marginTop: 6 }}>{title}</div>
          <div style={{ fontSize: 15, color: INK2, fontWeight: 700, marginTop: 6, lineHeight: "21px" }}>{body}</div>
          <div style={{ height: 16 }} />
          <button className="sci-btn" style={bigBtn(PURPLE, PURPLE_D)} onClick={onNo}>
            {no}
          </button>
          <div style={{ height: 10 }} />
          <button className="sci-btn" style={{ ...bigBtn("#FFFFFF", "#E2D9F0"), color: INK2, border: "2px solid #E2D9F0" }} onClick={onYes}>
            {yes}
          </button>
        </div>
      </div>
    );

    if (screen === "exam") {
      const q = exam[exIdx];
      if (!q) return <div style={page} />;
      const sel = exAns[exIdx];
      const last = exIdx === exam.length - 1;
      const blank = exAns.filter((a: string | null) => a === null).length;
      const pick = (o: string) => {
        const a = exAns.slice();
        a[exIdx] = o;
        setExAns(a);
      };
      const go = (i: number) => {
        setExIdx(i);
        window.scrollTo(0, 0);
      };
      const trySubmit = () => {
        if (blank > 0) setExModal("blank");
        else finishExam();
      };
      const navBtn = (bg: string, dark: string, disabled: boolean) => ({
        ...bigBtn(bg, dark),
        fontSize: 16,
        opacity: disabled ? 0.45 : 1,
        cursor: disabled ? "default" : "pointer",
      });
      return (
        <div className="sci-page" style={{ ...page, paddingBottom: 40 }}>
          {styles}
          <div className="sci-inner" style={inner}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <button
                onClick={() => setExModal("exit")}
                aria-label="Exit exam"
                style={{ border: "none", background: "transparent", color: INK2, fontSize: 28, cursor: "pointer", padding: 0, fontFamily: font, lineHeight: 1 }}
              >
                ×
              </button>
              <div style={{ flex: 1, height: 16, borderRadius: 999, background: "#E6DCFA", overflow: "hidden" }}>
                <div style={{ width: ((exIdx + 1) / exam.length) * 100 + "%", height: "100%", background: PURPLE, borderRadius: 999, transition: "width 400ms ease" }} />
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "14px 0 6px" }}>
              <span style={{ fontWeight: 900, fontSize: 18, color: PURPLE }}>
                Question {exIdx + 1} of {exam.length}
              </span>
              <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ fontWeight: 800, fontSize: 13, background: YELLOW, color: INK, padding: "4px 10px", borderRadius: 999 }}>Exam Mode</span>
                {soundToggle}
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "flex-end", gap: 10, margin: "10px 0 16px" }}>
              <div className="sci-play-mascot" style={{ flexShrink: 0 }}>
                <Mascot mood="normal" size={84} />
              </div>
              <div data-exam-q className="sci-q" style={{ background: "#FFFFFF", border: "2px solid #E6DCFA", borderRadius: 18, padding: "12px 14px", fontSize: 19, fontWeight: 800, lineHeight: "26px", flex: 1 }}>
                {q.q}
              </div>
            </div>
            {q.d && <WaterDiagram mark={q.d} />}

            <div className="sci-opts">
              {q.opts.map((o: string) => {
                const on = sel === o;
                return (
                  <button
                    key={o}
                    className="sci-btn"
                    data-exam-opt
                    onClick={() => pick(o)}
                    aria-pressed={on}
                    style={{
                      width: "100%",
                      padding: "14px 16px",
                      borderRadius: 18,
                      border: "2px solid " + (on ? PURPLE : "#E2D9F0"),
                      borderBottom: "5px solid " + (on ? PURPLE_D : "#D2C6E6"),
                      background: on ? "#EFE6FF" : "#FFFFFF",
                      color: on ? PURPLE_D : INK,
                      fontFamily: font,
                      fontSize: 16,
                      fontWeight: 700,
                      textAlign: "left",
                      lineHeight: "22px",
                      cursor: "pointer",
                    }}
                  >
                    {o}
                  </button>
                );
              })}
            </div>

            <div className="sci-nav" style={{ display: "flex", gap: 12, marginTop: 22 }}>
              <button
                className="sci-btn"
                disabled={exIdx === 0}
                style={{ ...navBtn("#FFFFFF", "#D2C6E6", exIdx === 0), color: INK, border: "2px solid #E2D9F0", flex: 1 }}
                onClick={() => exIdx > 0 && go(exIdx - 1)}
              >
                Back
              </button>
              {last ? (
                <button className="sci-btn" style={{ ...navBtn(GREEN, GREEN_D, false), flex: 1.4 }} onClick={trySubmit}>
                  Submit Exam
                </button>
              ) : (
                <button className="sci-btn" style={{ ...navBtn(PURPLE, PURPLE_D, false), flex: 1 }} onClick={() => go(exIdx + 1)}>
                  Next
                </button>
              )}
            </div>
            <div style={{ textAlign: "center", fontSize: 13, color: INK2, fontWeight: 700, marginTop: 14 }}>
              Answered: {exam.length - blank} of {exam.length}
            </div>
          </div>

          {exModal === "exit" &&
            modal(
              "Leave the exam?",
              "If you leave, your answers for this exam will be lost.",
              "Leave",
              "Keep going",
              () => {
                setExModal("none");
                setScreen("home");
              },
              () => setExModal("none"),
            )}
          {exModal === "blank" &&
            modal(
              blank === 1 ? "You have 1 unanswered question" : "You have " + blank + " unanswered questions",
              "Unanswered questions count as incorrect. Do you want to submit the exam?",
              "Submit anyway",
              "Back to exam",
              finishExam,
              () => setExModal("none"),
            )}
        </div>
      );
    }

    const correct = exam.filter((q: ExamQ, i: number) => exAns[i] === q.a).length;
    const grade = Math.round((correct / exam.length) * 100);
    const msg = grade >= 90 ? "Outstanding, science star!" : grade >= 70 ? "Great work! Keep soaring!" : grade >= 50 ? "Good effort! Keep practicing!" : "Let's review together and try again!";
    const good = grade >= 70;
    const wrongIdx = exam.map((_q: ExamQ, i: number) => i).filter((i: number) => exAns[i] !== exam[i].a);
    const rightIdx = exam.map((_q: ExamQ, i: number) => i).filter((i: number) => exAns[i] === exam[i].a);
    const card = (i: number, ok: boolean) => {
      const q = exam[i];
      const t = lessonOf(q.u);
      return (
        <div key={i} data-review={ok ? "right" : "wrong"} style={{ background: "#FFFFFF", borderRadius: 18, padding: "12px 14px", border: "2px solid #E6DCFA", marginBottom: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 800, color: INK2, marginBottom: 4 }}>
            <span>Question {i + 1}</span>
            <span style={{ color: t.dark }}>{t.short}</span>
          </div>
          <div style={{ fontWeight: 800, fontSize: 16, lineHeight: "22px" }}>{q.q}</div>
          {ok ? (
            <div style={{ marginTop: 6, fontWeight: 800, color: "#2F7A00" }}>✓ {q.a}</div>
          ) : (
            <div style={{ marginTop: 6 }}>
              <div style={{ fontWeight: 800, color: "#D12A2A" }}>{exAns[i] === null ? "✗ No answer" : "✗ Your answer: " + exAns[i]}</div>
              <div style={{ fontWeight: 800, color: "#2F7A00", marginTop: 2 }}>✓ Correct answer: {q.a}</div>
              <div style={{ marginTop: 6, fontSize: 14, lineHeight: "20px", color: INK2 }}>{q.e}</div>
            </div>
          )}
        </div>
      );
    };
    return (
      <div className="sci-page" style={page}>
        {styles}
        {good && (
          <div data-confetti style={{ position: "fixed", inset: 0, pointerEvents: "none", overflow: "hidden" }}>
            {Array.from({ length: 36 }).map((_x: unknown, i: number) => (
              <span
                key={i}
                style={{
                  position: "absolute",
                  top: -20,
                  left: ((i * 37) % 100) + "%",
                  width: 10,
                  height: 14,
                  borderRadius: 3,
                  background: CONFETTI[i % CONFETTI.length],
                  animation: "fall " + (1.6 + (i % 5) * 0.3) + "s ease-in " + (i % 7) * 0.15 + "s forwards",
                }}
              />
            ))}
          </div>
        )}
        <div className="sci-inner" style={{ ...inner, textAlign: "center" }}>
          <div className="sci-big-mascot" style={{ animation: "bob 2s ease-in-out infinite", display: "inline-block", marginTop: 10 }}>
            <Mascot mood={good ? "happy" : "normal"} size={130} />
          </div>
          <div data-grade={grade} style={{ fontSize: 56, fontWeight: 900, color: good ? GREEN_D : grade >= 50 ? "#FF9600" : RED, lineHeight: 1.1, marginTop: 4 }}>
            {grade}/100
          </div>
          <div style={{ fontSize: 26, fontWeight: 900, color: "#FFB000", marginTop: 4 }}>{msg}</div>
          <div style={{ color: INK2, fontWeight: 800, marginTop: 6, fontSize: 17 }}>
            Correct: {correct} of {exam.length}
          </div>
          <div style={{ color: INK2, fontWeight: 700, marginTop: 2, fontSize: 13 }}>+{EXAM_XP} XP for finishing the exam</div>

          <div style={{ textAlign: "left", marginTop: 22 }}>
            <div style={{ fontWeight: 900, color: PURPLE, fontSize: 20, marginBottom: 10 }}>Review</div>
            {wrongIdx.length === 0 && <div style={{ fontWeight: 700, color: INK2, marginBottom: 10 }}>All correct! 🎉</div>}
            <div className="sci-review-grid">{wrongIdx.map((i: number) => card(i, false))}</div>
            {rightIdx.length > 0 && (
              <button
                className="sci-btn"
                onClick={() => setShowRight(!showRight)}
                style={{ ...bigBtn("#FFFFFF", "#D2C6E6"), color: PURPLE, border: "2px solid #E2D9F0", fontSize: 16, marginBottom: 10 }}
              >
                {showRight ? "Hide correct answers" : "Show correct answers (" + rightIdx.length + ")"}
              </button>
            )}
            {showRight && <div className="sci-review-grid">{rightIdx.map((i: number) => card(i, true))}</div>}
          </div>

          <div className="sci-stack" style={{ marginTop: 12 }}>
          {wrongIdx.length > 0 && (
              <button className="sci-btn" style={bigBtn("#FF7AC6", "#E05AA8")} onClick={() => start("weak", "Review my mistakes")}>
                Review My Mistakes
              </button>
          )}
          <button className="sci-btn" style={{ ...bigBtn(YELLOW, YELLOW_D), color: INK }} onClick={startExam}>
            New Exam
          </button>
          <div style={{ height: 12 }} />
          <button className="sci-btn" style={bigBtn(PURPLE, PURPLE_D)} onClick={() => setScreen("home")}>
            Home
          </button>
          </div>
        </div>
      </div>
    );
  }

  if (screen === "end") {
    const total = right + wrong;
    const pct = total ? Math.round((right / total) * 100) : 0;
    return (
      <div className="sci-page" style={page}>
        {styles}
        <div data-confetti style={{ position: "fixed", inset: 0, pointerEvents: "none", overflow: "hidden" }}>
          {Array.from({ length: 36 }).map((_x: unknown, i: number) => (
            <span
              key={i}
              style={{
                position: "absolute",
                top: -20,
                left: (i * 37) % 100 + "%",
                width: 10,
                height: 14,
                borderRadius: 3,
                background: CONFETTI[i % CONFETTI.length],
                animation: "fall " + (1.6 + (i % 5) * 0.3) + "s ease-in " + (i % 7) * 0.15 + "s forwards",
              }}
            />
          ))}
        </div>
        <div className="sci-inner" style={{ ...inner, textAlign: "center" }}>
          <div className="sci-big-mascot" style={{ animation: "bob 2s ease-in-out infinite", display: "inline-block", marginTop: 20 }}>
            <Mascot mood="happy" size={150} />
          </div>
          <div style={{ fontSize: 30, fontWeight: 900, color: "#FFB000", marginTop: 8 }}>Lesson complete!</div>
          <div style={{ color: INK2, fontWeight: 700, marginTop: 4 }}>{lessonName}</div>
          <div className="sci-stats" style={{ display: "flex", gap: 10, margin: "22px 0" }}>
            {[
              ["+" + gained, "XP", YELLOW],
              [pct + "%", "correct", GREEN],
              [String(bestStreak), "best streak", "#FF9600"],
            ].map(([v, l, col]: string[]) => (
              <div key={l} style={{ flex: 1, border: "3px solid " + col, borderRadius: 18, background: "#FFFFFF", padding: "12px 4px" }}>
                <div style={{ fontSize: 26, fontWeight: 900, color: col }}>{v}</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: INK2 }}>{l}</div>
              </div>
            ))}
          </div>
          {missed.length > 0 && (
            <div style={{ textAlign: "left", background: "#FFFFFF", borderRadius: 18, padding: "14px 16px", border: "2px solid #E6DCFA", marginBottom: 18 }}>
              <div style={{ fontWeight: 800, color: PURPLE, marginBottom: 6 }}>Remember this</div>
              {missed.map((id: number) => (
                <div key={id} style={{ padding: "8px 0", borderTop: "1px solid #F0E9FC", fontSize: 15, lineHeight: "21px" }}>
                  <b>{byId(id).name}:</b> {byId(id).e}
                </div>
              ))}
            </div>
          )}
          <div className="sci-stack">
          {weakCount > 0 && (
              <button className="sci-btn" style={bigBtn("#FF7AC6", "#E05AA8")} onClick={() => start("weak", "Review my mistakes")}>
                REVIEW MY MISTAKES ({weakCount})
              </button>
          )}
          <button className="sci-btn" style={bigBtn(GREEN, GREEN_D)} onClick={() => start(lessonKey, lessonName)}>
            ANOTHER LESSON
          </button>
          <div style={{ height: 12 }} />
          <button className="sci-btn" style={bigBtn(PURPLE, PURPLE_D)} onClick={() => setScreen("home")}>
            HOME
          </button>
          </div>
        </div>
      </div>
    );
  }

  if (!item) return <div className="sci-page" style={page} />;
  const c = byId(item.cid);
  const topic = lessonOf(c.u);
  const ok = picked !== null && picked === item.a;
  const progress = queue.length ? idx / queue.length : 0;
  const isTF = item.f === "vt" || item.f === "vf";

  return (
    <div className="sci-page" style={page}>
      {styles}
      <div className="sci-inner" style={inner}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button
            onClick={() => setScreen("home")}
            aria-label="Exit lesson"
            style={{ border: "none", background: "transparent", color: INK2, fontSize: 28, cursor: "pointer", padding: 0, fontFamily: font, lineHeight: 1 }}
          >
            ×
          </button>
          <div style={{ flex: 1, height: 16, borderRadius: 999, background: "#E6DCFA", overflow: "hidden" }}>
            <div style={{ width: Math.max(4, progress * 100) + "%", height: "100%", background: GREEN, borderRadius: 999, transition: "width 400ms ease" }} />
          </div>
          <span style={{ fontWeight: 900, color: "#FF9600", minWidth: 44, textAlign: "right" }}>{streak > 0 ? "🔥 " + streak : ""}</span>
          {soundToggle}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "16px 0 10px", flexWrap: "wrap" }}>
          <LessonIcon u={c.u} size={44} />
          <span
            data-label
            style={{
              fontWeight: 800,
              fontSize: 14,
              color: item.retry ? "#FFFFFF" : INK,
              background: item.retry ? (item.f === "tip" ? "#FF9600" : "#FF7AC6") : topic.color,
              padding: "5px 12px",
              borderRadius: 999,
            }}
          >
            {item.f === "tip" ? "💡 Study Tip" : item.retry ? "Again, in a new way!" : item.label}
          </span>
          <span style={{ fontWeight: 800, fontSize: 12, color: topic.dark }}>{topic.short}</span>
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", gap: 10, marginBottom: 16 }}>
          <div className="sci-play-mascot" style={{ flexShrink: 0, animation: picked === null ? "bob 2.4s ease-in-out infinite" : ok ? "bob 0.6s ease-in-out 2" : "shake 0.4s ease-in-out 1" }}>
            <Mascot mood={picked === null ? "normal" : ok ? "happy" : "sad"} size={84} />
          </div>
          <div data-q data-cid={c.id} data-form={item.f} className="sci-q" style={{ background: "#FFFFFF", border: "2px solid #E6DCFA", borderRadius: 18, padding: "12px 14px", fontSize: 19, fontWeight: 800, lineHeight: "26px", flex: 1 }}>
            {item.q}
          </div>
        </div>

        {item.f === "tip" && (
          <div data-tip className="sci-tip" style={{ background: "#FFF4CC", border: "2px solid " + YELLOW, borderRadius: 16, padding: "10px 14px", marginBottom: 14, fontSize: 15, fontWeight: 700, lineHeight: "21px", color: "#7A5A00" }}>
            <b>Study Tip:</b> {item.hint}
          </div>
        )}
        {item.d && <WaterDiagram mark={item.d} />}

        <div className={isTF ? "sci-opts-tf" : "sci-opts"}>
          {item.opts.map((o: string) => {
            const isPicked = picked === o;
            const isAnswer = o === item.a;
            let border = "#E2D9F0";
            let bottom = "#D2C6E6";
            let bg = "#FFFFFF";
            let color = INK;
            let opacity = 1;
            if (picked !== null) {
              if (isAnswer) {
                border = GREEN;
                bottom = GREEN_D;
                bg = "#D7FFB8";
                color = "#2F6E00";
              } else if (isPicked) {
                border = RED;
                bottom = RED_D;
                bg = "#FFDFE0";
                color = "#B32020";
              } else {
                opacity = 0.6;
              }
            }
            return (
              <button
                key={o}
                className="sci-btn"
                data-opt
                onClick={() => choose(o)}
                style={{
                  width: "100%",
                  padding: isTF ? "22px 10px" : "14px 16px",
                  borderRadius: 18,
                  border: "2px solid " + border,
                  borderBottom: "5px solid " + bottom,
                  background: bg,
                  color,
                  opacity,
                  fontFamily: font,
                  fontSize: isTF ? 19 : 16,
                  fontWeight: 700,
                  textAlign: isTF ? "center" : "left",
                  lineHeight: "22px",
                  cursor: picked === null ? "pointer" : "default",
                }}
              >
                {o}
              </button>
            );
          })}
        </div>
      </div>

      {picked !== null && (
        <div
          data-feedback={ok ? "right" : "wrong"}
          style={{
            position: "fixed",
            left: 0,
            right: 0,
            bottom: 0,
            background: ok ? "#D7FFB8" : "#FFDFE0",
            padding: "16px 16px 20px",
            animation: "pop 250ms ease-out",
            boxShadow: "0 -2px 0 rgba(0,0,0,0.04)",
            maxHeight: "55vh",
            overflowY: "auto",
          }}
        >
          <div className="sci-feedback-inner" style={{ maxWidth: 540, margin: "0 auto" }}>
            <div style={{ fontWeight: 900, fontSize: 21, color: ok ? "#3D8F00" : "#D12A2A" }}>{cheer}</div>
            {!ok && (
              <div style={{ marginTop: 4, fontSize: 15, color: "#B32020", fontWeight: 700 }}>
                Correct answer: {item.a}
              </div>
            )}
            <div data-expl style={{ marginTop: 4, fontSize: 15, lineHeight: "21px", color: ok ? "#2F6E00" : "#8F1F1F", fontWeight: 600 }}>
              <b>{ok ? "Why: " : "Why: "}</b>
              {c.e}
            </div>
            {!ok && (
              <div style={{ marginTop: 4, fontSize: 13, color: "#8F1F1F", fontWeight: 700 }}>Agile will bring this back with a Study Tip, then ask it again in a new way.</div>
            )}
            <div style={{ height: 12 }} />
            <button className="sci-btn" style={ok ? bigBtn(GREEN, GREEN_D) : bigBtn(RED, RED_D)} onClick={next}>
              CONTINUE
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
