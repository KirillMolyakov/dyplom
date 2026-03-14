const violet = "#b026ff";

export default function IoTypeToggle({ value, onChange }) {
    const isIn = value === "CASH_IN";
    const isOut = value === "CASH_OUT";

    const baseBtn =
        "flex-1 px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg border text-sm sm:text-base transition-colors";
    const inBtn = isIn
        ? "bg-emerald-900/40 border-emerald-500 text-emerald-300"
        : "border-transparent text-white/80 hover:bg-black/30";
    const outBtn = isOut
        ? "bg-amber-900/40 border-amber-500 text-amber-300"
        : "border-transparent text-white/80 hover:bg-black/30";

    return (
        <div
            className="inline-flex w-full sm:w-auto items-center gap-1 p-1 rounded-xl border bg-zinc-900/40"
            style={{ borderColor: violet }}
            role="tablist"
            aria-label="Выбор операции"
        >
            <button
                type="button"
                className={`${baseBtn} ${inBtn}`}
                aria-pressed={isIn}
                onClick={() => onChange("CASH_IN")}
                title="Внесение наличных"
            >
                <span className="mr-1">＋</span> Внесение
            </button>

            <button
                type="button"
                className={`${baseBtn} ${outBtn}`}
                aria-pressed={isOut}
                onClick={() => onChange("CASH_OUT")}
                title="Выемка наличных"
            >
                <span className="mr-1">−</span> Выемка
            </button>
        </div>
    );
}
