export function Row({ k, v }) {
    return (
        <div className="flex items-center justify-between gap-3 py-1 border-b border-zinc-800">
            <div className="text-white/60">{k}</div>
            <div className="font-medium">{v}</div>
        </div>
    );
}
