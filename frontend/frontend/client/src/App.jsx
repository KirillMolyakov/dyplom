import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import PageShell from "./pos/components/PageShell.jsx";

/* ---------- Бренд ---------- */
const BRAND = {
  name: "Чилл Аут Vape Shop",
  primary: "#b026ff",
  glow:
      "0 0 16px rgba(176,38,255,0.7), 0 0 36px rgba(176,38,255,0.55), 0 0 72px rgba(176,38,255,0.45)",
};

/* ---------- Эффект неонового следа ---------- */
function NeonTrail() {
  const [segments, setSegments] = useState([]);
  const [vis, setVis] = useState(false);

  useEffect(() => {
    const p = { x: -9999, y: -9999 };
    let angle = 0, raf;

    const onMove = (e) => { p.x = e.clientX; p.y = e.clientY; setVis(true); };
    const onLeave = () => setVis(false);

    const tick = () => {
      setSegments((arr) => {
        const last = arr[arr.length - 1];
        const prev = last ? { x: last.x, y: last.y } : { x: p.x, y: p.y };
        const dx = p.x - prev.x, dy = p.y - prev.y;
        const len = Math.hypot(dx, dy);
        if (len > 0.1) angle = (Math.atan2(dy, dx) * 180) / Math.PI;
        const midX = isFinite((p.x + prev.x) / 2) ? (p.x + prev.x) / 2 : p.x;
        const midY = isFinite((p.y + prev.y) / 2) ? (p.y + prev.y) / 2 : p.y;
        const seg = { id: crypto.randomUUID(), x: midX, y: midY, angle, len: Math.max(len, 18) };
        const next = [...arr.slice(-9), seg];
        return vis ? next : next.slice(-3);
      });
      raf = requestAnimationFrame(tick);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseleave", onLeave);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseleave", onLeave);
    };
  }, [vis]);

  return (
      <div className="pointer-events-none fixed inset-0 z-10 hidden md:block" aria-hidden="true">
        {segments.map((s, i) => {
          const t = (i + 1) / segments.length;
          const opacity = (vis ? 0.18 : 0.08) * t;
          return (
              <div
                  key={s.id}
                  className="absolute"
                  style={{
                    left: s.x - s.len / 2,
                    top: s.y - 6,
                    width: s.len,
                    height: 12,
                    transform: `rotate(${s.angle}deg)`,
                    transformOrigin: "center",
                    opacity,
                    mixBlendMode: "screen",
                  }}
              >
                <div
                    className="absolute inset-0 rounded-full"
                    style={{
                      background:
                          "linear-gradient(90deg, rgba(176,38,255,0) 0%, rgba(176,38,255,0.5) 15%, rgba(176,38,255,0.85) 50%, rgba(176,38,255,0.5) 85%, rgba(176,38,255,0) 100%)",
                      filter: "blur(4px)",
                    }}
                />
                <div
                    className="absolute left-0 right-0 rounded-full"
                    style={{
                      top: 5, height: 2,
                      background:
                          "linear-gradient(90deg, rgba(176,38,255,0) 0%, #b026ff 50%, rgba(176,38,255,0) 100%)",
                      boxShadow: "0 0 12px rgba(176,38,255,0.9)",
                    }}
                />
              </div>
          );
        })}
      </div>
  );
}

/* ---------- Микро-«пасхалка»: смена слогана по клику ---------- */
const SLOGANS = [
  "Неон. Вкус. Спокойствие.",
  "Glow up и вперёд.",
  "Вкус — на максимум, шум — на минимум.",
  "Чилл здесь. Стресс — мимо.",
];

export default function LandingMinimal() {
  const [i, setI] = useState(0);
  const next = () => setI((v) => (v + 1) % SLOGANS.length);

  return (
      <PageShell primary={BRAND.primary} glow={BRAND.glow}>
        {/* фон — лёгкая «дымка» */}
        <div
            className="fixed inset-0 -z-10"
            style={{
              background:
                  "radial-gradient(60vw 60vh at 20% 20%, rgba(176,38,255,0.10), transparent 60%), radial-gradient(50vw 50vh at 80% 70%, rgba(176,38,255,0.08), transparent 60%), #0a0a0a",
            }}
        />
        {/* верхняя тонкая неоновая линия */}
        <div
            className="fixed left-0 right-0 top-0 h-[2px] -z-10"
            style={{
              background: `linear-gradient(90deg, transparent, ${BRAND.primary}, transparent)`,
              filter: "blur(0.6px)",
            }}
        />

        {/*<header className="px-5 py-4 border-b backdrop-blur-md bg-black/30"*/}
        {/*        style={{ borderColor: BRAND.primary }}>*/}
          {/*<div className="mx-auto max-w-6xl flex items-center gap-3">*/}
          {/*  <div className="h-9 w-9 rounded-full border flex items-center justify-center"*/}
          {/*       style={{ borderColor: BRAND.primary, boxShadow: BRAND.glow }}>*/}
          {/*    <span className="text-xs font-bold" style={{ color: BRAND.primary }}>CO</span>*/}
          {/*  </div>*/}
          {/*  /!*<div className="font-semibold text-white/90">Чилл Аут</div>*!/*/}
          {/*/!*  <span className="ml-auto text-xs px-2 py-0.5 rounded-full border"*!/*/}
          {/*/!*        style={{ color: BRAND.primary, borderColor: BRAND.primary }}>*!/*/}
          {/*/!*  витрина скоро обновится*!/*/}
          {/*/!*</span>*!/*/}
          {/*</div>*/}
        {/*</header>*/}

        <main className="min-h-[calc(100vh-64px)] grid place-items-center px-4">
          <div className="text-center max-w-3xl">
            <motion.h1
                initial={{ y: 16, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ type: "spring", stiffness: 120, damping: 12 }}
                className="text-4xl md:text-6xl font-extrabold tracking-wide select-none"
                style={{ color: BRAND.primary, textShadow: BRAND.glow }}
            >
              Chill Out Vape Shop
            </motion.h1>

            <AnimatePresence mode="wait">
              <motion.p
                  key={i}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.25 }}
                  className="mt-3 text-white/70"
              >
                {SLOGANS[i]}
              </motion.p>
            </AnimatePresence>

            <div className="mt-8 flex items-center justify-center gap-3">
              <a
                  href="/pos/login"
                  className="px-5 py-3 rounded-2xl border font-semibold"
                  style={{
                    color: "#fff",
                    borderColor: BRAND.primary,
                    boxShadow: BRAND.glow,
                    background:
                        "linear-gradient(90deg, rgba(176,38,255,0.18), rgba(176,38,255,0.08) 60%, rgba(176,38,255,0.18))",
                  }}
              >
                Вход для сотрудников
              </a>
              <button
                  onClick={next}
                  className="px-4 py-3 rounded-2xl border text-white/80 hover:text-white hover:bg-white/5 transition"
                  style={{ borderColor: BRAND.primary }}
                  title="Поменять слоган"
              >
                Сменить слоган
              </button>
            </div>

            <p className="mt-6 text-xs text-white/40">
              {/*Каталог временно скрыт. Осталась только служебная кнопка и неоновая магия ✨*/}
            </p>
          </div>
        </main>

        {/* прикольный, но лёгкий эффект */}
        <NeonTrail />
      </PageShell>
  );
}
