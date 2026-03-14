export function label(t) {
    return (
        {
            OPEN: "Открытие",
            CASH_IN: "Внесение",
            CASH_OUT: "Выемка",
            CLOSE: "Закрытие (факт)",
        }[t] || t
    );
}

export function fmtMoney(n) {
    const v = Number(n || 0);
    return Number.isFinite(v) ? v.toFixed(2) : "0.00";
}

export function fmtDT(iso) {
    if (!iso) return "—";
    try {
        return new Date(iso).toLocaleString();
    } catch {
        return "—";
    }
}
