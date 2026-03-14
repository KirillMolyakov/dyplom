const violet = "#b026ff";

export function Card({ children, className = "" }) {
    return (
        <div
            className={`p-4 rounded-xl border bg-zinc-900/40 ${className}`}
            style={{ borderColor: violet }}
        >
            {children}
        </div>
    );
}

// чтобы поддержать и default-импорт
export default Card;
