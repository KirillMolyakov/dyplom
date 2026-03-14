export function KV({ k, v, full = false, vClass = "" }) {
    return (
        <div className={`flex items-center justify-between gap-3 ${full ? "col-span-2" : ""}`}>
            <div className="text-white/60">{k}</div>
            <div className={`font-medium ${vClass}`}>{v}</div>
        </div>
    );
}
