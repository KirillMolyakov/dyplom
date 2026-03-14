import { useEffect, useId, useRef, useState } from "react";

const violet = "#b026ff";

export function HintIcon({ text, title = "Подсказка", side = "right" }) {
    const id = useId();
    const wrapRef = useRef(null);
    const [open, setOpen] = useState(false);

    useEffect(() => {
        const onDown = (e) => {
            if (!open) return;
            if (!wrapRef.current) return;
            if (!wrapRef.current.contains(e.target)) setOpen(false);
        };
        window.addEventListener("mousedown", onDown);
        return () => window.removeEventListener("mousedown", onDown);
    }, [open]);

    const pos =
        side === "right"
            ? "left-full ml-2 top-1/2 -translate-y-1/2"
            : side === "left"
                ? "right-full mr-2 top-1/2 -translate-y-1/2"
                : side === "top"
                    ? "bottom-full mb-2 left-1/2 -translate-x-1/2"
                    : "top-full mt-2 left-1/2 -translate-x-1/2";

    return (
        <span ref={wrapRef} className="relative inline-flex items-center">
      <button
          type="button"
          aria-label="Подсказка"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
          className="ml-2 inline-flex h-5 w-5 items-center justify-center rounded-full border text-[11px] font-semibold
                   text-white/80 hover:text-white hover:bg-white/5 active:scale-[0.98]"
          style={{ borderColor: violet }}
      >
        ?
      </button>

            {open && (
                <div
                    id={id}
                    role="dialog"
                    className={`absolute z-50 ${pos} w-[260px] rounded-xl border bg-zinc-950/95 p-3 shadow-lg backdrop-blur`}
                    style={{
                        borderColor: violet,
                        boxShadow: "0 0 24px rgba(176,38,255,0.18)",
                    }}
                >
                    <div className="text-xs font-semibold text-white/90">{title}</div>
                    <div className="mt-1 text-xs text-white/70 leading-relaxed">{text}</div>
                    <div className="mt-2 text-[11px] text-white/40">
                        Нажмите вне окна — чтобы закрыть
                    </div>
                </div>
            )}
    </span>
    );
}
