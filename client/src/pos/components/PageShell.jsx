export default function PageShell({
                                      children,
                                      primary = "#b026ff",
                                      glow = "0 0 20px rgba(176, 38, 255, 0.7), 0 0 40px rgba(176, 38, 255, 0.6), 0 0 80px rgba(176, 38, 255, 0.5)",
                                  }) {
    // Никаких своих header/фоновых цветов — ничего не трогаем.
    // Просто прозрачный обёртчик, чтобы не ломать твою неоновую шапку.
    return <div className="min-h-screen">{children}</div>;
}
