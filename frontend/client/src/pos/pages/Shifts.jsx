// client/src/pos/pages/Shifts.jsx
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../AuthContext.jsx";
import { api } from "../api.js";
import { HelpButton } from "../components/HelpModal.jsx";
import { HintIcon } from "../components/HintIcon.jsx";

import IoTypeToggle from "./Shifts/io/IoTypeToggle.jsx";
import { fmtDT, fmtMoney, label } from "./Shifts/ui/Money.jsx";
import { startShiftsTour } from "./Shifts/tour.jsx";
import {
    loadCurrent,
    loadMovements,
    loadReconciliations,
    loadSummary,
} from "./Shifts/hooks.jsx";

// единый слой уведомлений
import {
    notifySuccess,
    notifyError,
    notifyInfo,
} from "../utils/notify.js";

const violet = "#b026ff";

export default function Shifts() {
    const { user } = useAuth();

    const [open, setOpen] = useState(null);

    // формы
    const [openingCash, setOpeningCash] = useState("");
    const [ioAmount, setIoAmount] = useState("");
    const [ioComment, setIoComment] = useState("");
    const [ioType, setIoType] = useState("CASH_IN");
    const [actualCash, setActualCash] = useState("");

    // сверка (X/Z)
    const [reconType, setReconType] = useState("Z");
    const [reconActual, setReconActual] = useState("");
    const [reconComment, setReconComment] = useState("");
    const [reconList, setReconList] = useState([]);

    // отчёты
    const [totals, setTotals] = useState(null);
    const [moves, setMoves] = useState([]);

    const expectedCash = useMemo(() => {
        const v = Number(totals?.expectedCash ?? open?.opening_cash ?? 0);
        return Number.isFinite(v) ? Math.max(0, v) : 0;
    }, [totals?.expectedCash, open?.opening_cash]);

    useEffect(() => {
        if (open?.id) setActualCash(expectedCash.toFixed(2));
        else setActualCash("");
    }, [open?.id, expectedCash]);

    const canSubmitIO = useMemo(() => {
        if (!open?.id) return false;
        const n = Number(ioAmount);
        if (!Number.isFinite(n) || n <= 0) return false;
        if (ioType === "CASH_OUT" && n > expectedCash) return false;
        return true;
    }, [open?.id, ioAmount, ioType, expectedCash]);

    const tooMuchCashOut =
        ioType === "CASH_OUT" &&
        Number.isFinite(Number(ioAmount)) &&
        Number(ioAmount) > 0 &&
        Number(ioAmount) > expectedCash;

    const canSaveRecon = useMemo(() => {
        if (!open?.id) return false;
        const n = Number(reconActual);
        return Number.isFinite(n) && n >= 0;
    }, [open?.id, reconActual]);

    // первичная загрузка смены
    useEffect(() => {
        loadCurrent(api, setOpen, setTotals, setMoves, setReconList).catch(console.error);
    }, []);

    // пересчёт при смене магазина
    useEffect(() => {
        const h = () => loadCurrent(api, setOpen, setTotals, setMoves, setReconList).catch(console.error);
        window.addEventListener("shop-change", h);
        return () => window.removeEventListener("shop-change", h);
    }, []);

    // ===== ОТКРЫТЬ СМЕНУ — openingCash пишем ТОЛЬКО как движение, opening_cash = 0 =====
    const onOpen = async () => {
        try {
            const opening = Number(openingCash) || 0;

            const s = await api(`/shifts/open`, {
                method: "POST",
                body: {
                    opening_cash: 0,
                    opened_by: user?.email || user?.login || user?.name || user?.id || "unknown",
                },
            });

            if (opening > 0) {
                try {
                    await api(`/shifts/${s.id}/cash`, {
                        method: "POST",
                        body: { type: "CASH_IN", amount: opening, comment: "Открытие смены" },
                    });
                } catch (e) {
                    console.warn("failed to write opening CASH_IN", e);
                    notifyInfo("Смена открыта", "Но стартовая наличность не записалась. Проверьте движения кассы.");
                }
            }

            setOpeningCash("");
            setOpen(s);

            await Promise.all([
                loadSummary(api, s.id, setTotals),
                loadMovements(api, s.id, setMoves),
                loadReconciliations(api, s.id, setReconList),
            ]);

            notifySuccess(
                "Смена открыта",
                opening > 0
                    ? `Стартовая наличность: ${opening.toFixed(2)} BYN`
                    : "Можно принимать продажи.",
            );
        } catch (e) {
            notifyError(
                "Не удалось открыть смену",
                e?.message || "Проверьте соединение и права доступа.",
            );
        }
    };

    // ===== ВНЕСЕНИЕ / ВЫЕМКА =====
    const onIO = async () => {
        if (!open?.id) return;

        const amount = Number(ioAmount);
        if (!Number.isFinite(amount) || amount <= 0) {
            notifyInfo("Проверьте сумму", "Сумма должна быть больше 0.");
            return;
        }
        if (ioType === "CASH_OUT" && amount > expectedCash) {
            notifyError("Недостаточно наличности", "Выемка не может превышать расчётную наличность.");
            return;
        }

        try {
            await api(`/shifts/${open.id}/cash`, {
                method: "POST",
                body: { type: ioType, amount, comment: ioComment || "" },
            });

            setIoAmount("");
            setIoComment("");

            await Promise.all([
                loadSummary(api, open.id, setTotals),
                loadMovements(api, open.id, setMoves),
            ]);

            notifySuccess(
                ioType === "CASH_IN" ? "Внесение выполнено" : "Выемка выполнена",
                `${amount.toFixed(2)} BYN`,
            );
        } catch (e) {
            notifyError("Операция не выполнена", e?.message || "Попробуйте ещё раз.");
        }
    };

    // ===== ЗАКРЫТИЕ СМЕНЫ =====
    const onClose = async () => {
        if (!open?.id) return;

        let closing = Number(actualCash);
        if (!Number.isFinite(closing) || closing < 0) closing = 0;
        closing = Math.min(closing, expectedCash);

        try {
            if (closing > 0) {
                await api(`/shifts/${open.id}/cash`, {
                    method: "POST",
                    body: { type: "CASH_OUT", amount: closing, comment: "Закрытие смены" },
                });
            }

            await api(`/shifts/${open.id}/close`, {
                method: "POST",
                body: { closing_cash: closing, closed_by: user?.email || "" },
            });

            notifySuccess("Смена закрыта", `Финальная наличность: ${closing.toFixed(2)} BYN`);

            setActualCash("");
            setOpen(null);
            setTotals(null);
            setMoves([]);
            setReconList([]);
        } catch (e) {
            notifyError("Не удалось закрыть смену", e?.message || "Проверьте данные и повторите.");
        }
    };

    // ===== СВЕРКА КАССЫ (X/Z) =====
    const onSaveRecon = async () => {
        if (!open?.id) return;

        const n = Number(reconActual);
        if (!Number.isFinite(n) || n < 0) {
            notifyInfo("Некорректная сумма", "Введите фактическую наличность (0 или больше).");
            return;
        }

        try {
            await api(`/shifts/${open.id}/reconcile`, {
                method: "POST",
                body: { type: reconType, actual_cash: n, comment: reconComment || "" },
            });

            setReconComment("");

            await Promise.all([
                loadSummary(api, open.id, setTotals),
                loadMovements(api, open.id, setMoves),
                loadReconciliations(api, open.id, setReconList),
            ]);

            setActualCash(expectedCash.toFixed(2));

            notifySuccess(`${reconType}-сверка сохранена`, `Факт: ${n.toFixed(2)} BYN`);
        } catch (e) {
            notifyError("Не удалось сохранить сверку", e?.message || "Попробуйте ещё раз.");
        }
    };

    return (
        <div className="p-6 text-white">
            <div className="flex items-center gap-2 mb-4">
                <h1
                    className="text-2xl font-bold flex items-center gap-2"
                    data-tour="shifts-header"
                >
                    Смены и касса
                    <HelpButton scope="SHIFTS" />
                </h1>

                <button
                    type="button"
                    onClick={startShiftsTour}
                    className="ml-auto px-3 py-1.5 rounded-xl border text-xs hover:bg-white/5"
                    style={{ borderColor: violet }}
                >
                    Быстрый тур
                </button>
            </div>

            {!open ? (
                <div className="grid md:grid-cols-2 gap-6">
                    <div
                        className="p-4 rounded-xl border bg-zinc-900/40"
                        style={{ borderColor: violet }}
                        data-tour="shifts-open-block"
                    >
                        <h2 className="text-lg font-semibold mb-2">Открыть смену</h2>

                        <label className="block text-sm text-white/70 mb-1">
                            Сумма в кассе (начало)
                            <HintIcon
                                title="Стартовая наличность"
                                text="Это деньги в кассе на момент открытия. Запишется как CASH_IN «Открытие смены»."
                            />
                        </label>

                        <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={openingCash}
                            onChange={(e) => setOpeningCash(e.target.value)}
                            className="w-full px-3 py-2 rounded bg-black/60 border text-white"
                            style={{ borderColor: violet }}
                        />

                        <p className="text-xs text-white/60 mt-2">
                            Эта сумма будет записана как движение <b>CASH_IN</b> «Открытие смены».
                        </p>

                        <button
                            type="button"
                            onClick={onOpen}
                            className="mt-3 px-4 py-2 rounded-xl border hover:bg-white/5"
                            style={{ borderColor: violet }}
                        >
                            Открыть смену
                        </button>
                    </div>

                    <div className="p-4 rounded-xl border bg-zinc-900/40" style={{ borderColor: violet }}>
                        <p className="text-white/80">
                            Смена закрыта. Откройте смену, чтобы принимать оплату и оформлять продажи.
                        </p>
                    </div>
                </div>
            ) : (
                <>
                    <div className="grid md:grid-cols-3 gap-6">
                        {/* ===== Текущая смена ===== */}
                        <div className="p-4 rounded-xl border bg-zinc-900/40" style={{ borderColor: violet }}>
                            <h2 className="text-lg font-semibold">Текущая смена</h2>
                            <p className="text-white/70 mt-1">
                                Открыта: {open.opened_at ? new Date(open.opened_at).toLocaleString() : "—"}
                            </p>
                            <p className="text-white/70">Открыл: {open.opened_by}</p>

                            <div className="mt-3 rounded-lg bg-black/40 p-3">
                                <p>
                                    Наличные (продажи): <b>{fmtMoney(totals?.cash)} BYN</b>
                                </p>
                                <p>
                                    Карта (продажи): <b>{fmtMoney(totals?.card)} BYN</b>
                                </p>
                                <p className="mt-1">
                                    Оборот: <b>{fmtMoney(totals?.turnover)} BYN</b>
                                </p>
                                <p className="mt-1">
                                    Расчётная наличность: <b>{fmtMoney(expectedCash)} BYN</b>
                                </p>
                            </div>
                        </div>

                        {/* ===== Внесение/Выемка ===== */}
                        <div
                            className="p-4 rounded-xl border bg-zinc-900/40"
                            style={{ borderColor: violet }}
                            data-tour="shifts-io-block"
                        >
                            <h2 className="text-lg font-semibold mb-2">Внесение/Выемка</h2>

                            <IoTypeToggle value={ioType} onChange={setIoType} />

                            <div className="mt-2 text-xs text-white/60">
                                Доступно к выемке: <b>{fmtMoney(expectedCash)} BYN</b>
                            </div>

                            <label className="block text-sm text-white/70 mb-1 mt-3">
                                Сумма
                                <HintIcon
                                    title="Сумма операции"
                                    text="Внесение увеличивает наличность, выемка уменьшает. Выемка не может быть больше расчётной наличности."
                                />
                            </label>
                            <input
                                type="number"
                                min="0.01"
                                step="0.01"
                                {...(ioType === "CASH_OUT"
                                    ? { max: Math.max(expectedCash, 0).toFixed(2) }
                                    : {})}
                                value={ioAmount}
                                onChange={(e) => setIoAmount(e.target.value)}
                                className="w-full px-3 py-2 rounded bg-black/60 border text-white"
                                style={{ borderColor: violet }}
                            />

                            <label className="block text-sm text-white/70 mb-1 mt-2">
                                Комментарий
                                <HintIcon
                                    title="Комментарий"
                                    text="Необязательно, но полезно: причина внесения/выемки (размен, инкассация, расходы)."
                                />
                            </label>
                            <input
                                value={ioComment}
                                onChange={(e) => setIoComment(e.target.value)}
                                className="w-full px-3 py-2 rounded bg-black/60 border text-white"
                                style={{ borderColor: violet }}
                            />

                            <button
                                type="button"
                                onClick={onIO}
                                disabled={!canSubmitIO}
                                className={`mt-3 px-4 py-2 rounded-xl border hover:bg-white/5 ${
                                    !canSubmitIO ? "opacity-50 cursor-not-allowed" : ""
                                }`}
                                style={{ borderColor: violet }}
                            >
                                {ioType === "CASH_IN" ? "Внести" : "Сделать выемку"}
                            </button>

                            {!canSubmitIO && (
                                <p className="text-xs text-white/60 mt-2">
                                    {Number(ioAmount) <= 0
                                        ? "Укажите сумму больше 0."
                                        : tooMuchCashOut
                                            ? "Сумма выемки не может превышать наличность в кассе."
                                            : "Заполните поля корректно."}
                                </p>
                            )}
                        </div>

                        {/* ===== Закрыть смену ===== */}
                        <div
                            className="p-4 rounded-xl border bg-zinc-900/40"
                            style={{ borderColor: violet }}
                            data-tour="shifts-close-block"
                        >
                            <h2 className="text-lg font-semibold mb-2">Закрыть смену</h2>

                            <label className="block text-sm text-white/70 mb-1">
                                Наличность по факту (конец)
                                <HintIcon
                                    title="Закрытие смены"
                                    text="Укажите, сколько денег реально осталось в кассе. Система зафиксирует итог и закроет смену."
                                />
                            </label>

                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={actualCash}
                                onChange={(e) => setActualCash(e.target.value)}
                                className="w-full px-3 py-2 rounded bg-black/60 border text-white"
                                style={{ borderColor: violet }}
                            />

                            <p className="text-xs text-white/60 mt-1">
                                Сумма автоматически подставляется из расчётной наличности.
                            </p>

                            <button
                                type="button"
                                onClick={onClose}
                                className="mt-3 px-4 py-2 rounded-xl border hover:bg-white/5"
                                style={{ borderColor: violet }}
                            >
                                Закрыть смену
                            </button>

                            <p className="text-xs text-white/60 mt-2">
                                При закрытии вся указанная наличность фиксируется как выемка и смена помечается
                                закрытой.
                            </p>
                        </div>
                    </div>

                    {/* ===== Сверка кассы (X/Z) + история ===== */}
                    <div className="grid md:grid-cols-2 gap-6 mt-6">
                        {/* ===== Сверка ===== */}
                        <div
                            className="p-4 rounded-xl border bg-zinc-900/40"
                            style={{ borderColor: violet }}
                            data-tour="shifts-recon-block"
                        >
                            <h2 className="text-lg font-semibold mb-2">Сверка кассы (X/Z)</h2>

                            <div className="grid sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-sm text-white/70 mb-1">
                                        Тип
                                        <HintIcon
                                            title="Тип сверки"
                                            text="X — промежуточная фиксация. Z — финальная сверка (может создать автокоррекцию по расхождению)."
                                        />
                                    </label>

                                    <select
                                        value={reconType}
                                        onChange={(e) => setReconType(e.target.value)}
                                        className="w-full px-3 py-2 rounded bg-black/60 border text-white"
                                        style={{ borderColor: violet }}
                                    >
                                        <option value="X">X — промежуточная</option>
                                        <option value="Z">Z — финальная</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-sm text-white/70 mb-1">
                                        Фактическая наличность (пересчёт), BYN
                                        <HintIcon
                                            title="Фактическая сумма"
                                            text="Пересчитайте деньги в кассе и внесите сумму. Её сравнят с расчётной наличностью."
                                        />
                                    </label>

                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={reconActual}
                                        onChange={(e) => setReconActual(e.target.value)}
                                        placeholder={expectedCash.toFixed(2)}
                                        className="w-full px-3 py-2 rounded bg-black/60 border text-white"
                                        style={{ borderColor: violet }}
                                    />
                                </div>
                            </div>

                            <label className="block text-sm text-white/70 mb-1 mt-3">
                                Комментарий (причина расхождений)
                                <HintIcon
                                    title="Комментарий"
                                    text="Если есть расхождение — укажите причину: ошибка, сдача, мелкие расходы, пересчёт и т.д."
                                />
                            </label>

                            <input
                                value={reconComment}
                                onChange={(e) => setReconComment(e.target.value)}
                                className="w-full px-3 py-2 rounded bg-black/60 border text-white"
                                style={{ borderColor: violet }}
                            />

                            <button
                                type="button"
                                onClick={onSaveRecon}
                                disabled={!canSaveRecon}
                                className={`mt-3 px-4 py-2 rounded-xl border hover:bg-white/5 ${
                                    !canSaveRecon ? "opacity-50 cursor-not-allowed" : ""
                                }`}
                                style={{ borderColor: violet }}
                            >
                                Сохранить {reconType}-отчёт
                            </button>

                            <p className="text-xs text-white/60 mt-2">
                                Расчётная наличность сейчас: <b>{expectedCash.toFixed(2)} BYN</b>. При Z-сверке
                                система автоматически добавит корректирующее движение (излишек → внесение, недостача →
                                выемка).
                            </p>
                        </div>

                        {/* ===== История сверок ===== */}
                        <div
                            className="p-4 rounded-xl border bg-zinc-900/40"
                            style={{ borderColor: violet }}
                            data-tour="shifts-recon-history"
                        >
                            <h2 className="text-lg font-semibold mb-2">История сверок</h2>

                            <div
                                className="hidden md:block overflow-auto rounded-xl border"
                                style={{ borderColor: violet }}
                            >
                                <table className="min-w-full text-sm">
                                    <thead className="bg-zinc-900/60">
                                    <tr>
                                        <th className="text-left p-3">Тип</th>
                                        <th className="text-left p-3">Дата</th>
                                        <th className="text-left p-3">Факт</th>
                                        <th className="text-left p-3">Ожид.</th>
                                        <th className="text-left p-3">Расх.</th>
                                        <th className="text-left p-3">Комментарий</th>
                                    </tr>
                                    </thead>

                                    <tbody>
                                    {reconList.length === 0 && (
                                        <tr>
                                            <td className="p-3 text-white/60" colSpan={6}>
                                                Сверок пока нет
                                            </td>
                                        </tr>
                                    )}

                                    {reconList.map((r) => (
                                        <tr key={r.id} className="border-t border-zinc-800">
                                            <td className="p-3">{r.type}</td>
                                            <td className="p-3">{fmtDT(r.created_at)}</td>
                                            <td className="p-3">{fmtMoney(r.actual_cash)} BYN</td>
                                            <td className="p-3">{fmtMoney(r.expected_cash)} BYN</td>
                                            <td
                                                className={`p-3 ${
                                                    Number(r.diff) === 0
                                                        ? "text-white/70"
                                                        : r.diff > 0
                                                            ? "text-emerald-300"
                                                            : "text-amber-300"
                                                }`}
                                            >
                                                {r.diff > 0 ? "+" : ""}
                                                {fmtMoney(r.diff)}
                                            </td>
                                            <td className="p-3">{r.comment || "—"}</td>
                                        </tr>
                                    ))}
                                    </tbody>
                                </table>
                            </div>

                            {/* mobile cards */}
                            <div className="md:hidden space-y-3">
                                {reconList.length === 0 && (
                                    <div
                                        className="rounded-xl border bg-zinc-900/40 p-3 text-white/60"
                                        style={{ borderColor: violet }}
                                    >
                                        Сверок пока нет
                                    </div>
                                )}

                                {reconList.map((r) => (
                                    <div
                                        key={r.id}
                                        className="rounded-xl border bg-zinc-900/40 p-3"
                                        style={{ borderColor: violet }}
                                    >
                                        <div className="flex items-center gap-2">
                                            <span className="px-2 py-0.5 rounded-lg border text-xs border-white/30">
                                                {r.type}
                                            </span>
                                            <div className="text-white/60 text-xs">{fmtDT(r.created_at)}</div>
                                            <div className="ml-auto text-sm">
                                                {fmtMoney(r.actual_cash)} / {fmtMoney(r.expected_cash)} BYN
                                            </div>
                                        </div>

                                        <div
                                            className={`${
                                                Number(r.diff) === 0
                                                    ? "text-white/60"
                                                    : r.diff > 0
                                                        ? "text-emerald-300"
                                                        : "text-amber-300"
                                            } text-sm mt-1`}
                                        >
                                            Расхождение: {r.diff > 0 ? "+" : ""}
                                            {fmtMoney(r.diff)}
                                        </div>

                                        {r.comment && (
                                            <div className="mt-1 text-white/80 text-sm break-words">
                                                {r.comment}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* ===== Операции кассы ===== */}
                    <div className="mt-6" data-tour="shifts-moves">
                        <h3 className="text-lg font-semibold mb-2">Операции кассы</h3>

                        {/* DESKTOP/TABLET */}
                        <div
                            className="hidden md:block overflow-auto rounded-xl border"
                            style={{ borderColor: violet }}
                        >
                            <table className="min-w-full text-sm">
                                <thead className="bg-zinc-900/60">
                                <tr>
                                    <th className="text-left p-3">Время</th>
                                    <th className="text-left p-3">Тип</th>
                                    <th className="text-left p-3">Сумма</th>
                                    <th className="text-left p-3">Комментарий</th>
                                </tr>
                                </thead>

                                <tbody>
                                {moves.map((m) => (
                                    <tr key={m.id} className="border-t border-zinc-800">
                                        <td className="p-3">{fmtDT(m.ts)}</td>
                                        <td className="p-3">{label(m.type)}</td>
                                        <td className="p-3">{fmtMoney(m.amount)} BYN</td>
                                        <td className="p-3">{m.comment || "—"}</td>
                                    </tr>
                                ))}

                                {moves.length === 0 && (
                                    <tr>
                                        <td className="p-4 text-white/60" colSpan={4}>
                                            Пока нет операций
                                        </td>
                                    </tr>
                                )}
                                </tbody>
                            </table>
                        </div>

                        {/* MOBILE */}
                        <div className="md:hidden space-y-3">
                            {moves.length === 0 && (
                                <div
                                    className="rounded-xl border bg-zinc-900/40 p-3 text-white/60"
                                    style={{ borderColor: violet }}
                                >
                                    Пока нет операций
                                </div>
                            )}

                            {moves.map((m) => {
                                const badge =
                                    m.type === "CASH_IN"
                                        ? "border-green-500 text-green-300"
                                        : m.type === "CASH_OUT"
                                            ? "border-amber-500 text-amber-300"
                                            : "border-white/30 text-white/70";

                                return (
                                    <div
                                        key={m.id}
                                        className="rounded-xl border bg-zinc-900/40 p-3"
                                        style={{ borderColor: violet }}
                                    >
                                        <div className="flex items-center gap-2">
                                            <span
                                                className={`px-2 py-0.5 rounded-lg border text-xs ${badge}`}
                                            >
                                                {label(m.type)}
                                            </span>
                                            <div className="text-white/60 text-xs">{fmtDT(m.ts)}</div>
                                            <div className="ml-auto text-sm font-medium">
                                                {fmtMoney(m.amount)} BYN
                                            </div>
                                        </div>

                                        {m.comment ? (
                                            <div className="mt-2 text-white/80 text-sm break-words">
                                                {m.comment}
                                            </div>
                                        ) : null}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}