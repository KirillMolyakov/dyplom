export const today = () => new Date().toISOString().slice(0, 10);
export const daysAgo = (d) => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10);

// утилы для календаря
export function startOfMonthISO(dateStr) {
    const d = dateStr ? new Date(dateStr) : new Date();
    const s = new Date(d.getFullYear(), d.getMonth(), 1);
    return s.toISOString().slice(0, 10);
}
export function endOfMonthISO(dateStr) {
    const d = dateStr ? new Date(dateStr) : new Date();
    const e = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    e.setHours(23, 59, 59, 999);
    return e.toISOString().slice(0, 10);
}
