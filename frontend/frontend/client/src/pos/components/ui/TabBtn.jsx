const violet = "#b026ff";
export function TabBtn({ active, onClick, children }) {
    return (
        <button
            onClick={onClick}
            className={`px-3 py-1.5 rounded-2xl border ${active ? "bg-black/60" : "hover:bg-black/40"}`}
            style={{ borderColor: violet }}
        >
            {children}
        </button>
    );
}
