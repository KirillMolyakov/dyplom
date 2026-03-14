// client/src/pos/components/HelpGuideModal.jsx
import { useEffect, useRef } from "react";

const violet = "#b026ff";

export default function HelpGuideModal({ open, onClose, focus = "#receiving" }) {
    const boxRef = useRef(null);

    // закрытие по ESC
    useEffect(() => {
        if (!open) return;
        const onKey = (e) => e.key === "Escape" && onClose?.();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open, onClose]);

    // проскроллить к секции внутри модалки
    useEffect(() => {
        if (!open || !focus) return;
        const el = document.querySelector(focus);
        if (el) el.scrollIntoView({ block: "start", behavior: "smooth" });
    }, [open, focus]);

    if (!open) return null;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            aria-modal="true"
            role="dialog"
            onClick={(e) => e.target === e.currentTarget && onClose?.()}
            style={{ backgroundColor: "rgba(0,0,0,.6)" }}
        >
            <div
                ref={boxRef}
                className="w-full max-w-3xl rounded-2xl border bg-zinc-900 text-white shadow-xl"
                style={{ borderColor: violet }}
            >
                <div className="flex items-center gap-3 p-4 border-b" style={{ borderColor: violet }}>
                    <h3 className="text-lg font-semibold">Как работать: справочники, товары и приёмка</h3>
                    <button
                        onClick={onClose}
                        className="ml-auto px-3 py-1 rounded-lg border hover:bg-black/40"
                        style={{ borderColor: violet }}
                        aria-label="Закрыть"
                    >
                        Закрыть
                    </button>
                </div>

                <div className="p-4 max-h-[80vh] overflow-auto space-y-6 text-sm leading-6">
                    <Intro />

                    <Section id="dicts" title="1) Справочники: Поставщики, Бренды, Вкусы">
                        <ul className="list-disc pl-5 space-y-2">
                            <li><b>Поставщики</b> — создай хотя бы одного активного.</li>
                            <li><b>Бренды</b> — привязаны к категории.</li>
                            <li><b>Вкусы</b> — нужны для: Жидкости, Одноразки, Паучи, Снюс. Всегда привязаны к бренду.</li>
                            <li>Архивация бренда/вкуса скрывает связанные товары из каталога.</li>
                        </ul>
                    </Section>

                    <Section id="products" title="2) Товары и цены: как заполнять карточку">
                        <ul className="list-disc pl-5 space-y-2">
                            <li><b>Цена</b> — это <u>продажная</u> цена. Закупка вводится только в приёмке.</li>
                            <li>
                                Поле «Название» <u>не обязательно</u> для категорий: Жидкости, Одноразки, Паучи, Снюс
                                (имя соберётся из бренда/вкуса/параметров). Для Вейпов/Испарителей/Картриджей — осмысленное имя/модель.
                            </li>
                            <li className="opacity-80">
                                Жидкости: объём(мл), крепость(мг) • Одноразки: затяжки, крепость(мг) •
                                Вейпы: цвет • Испарители: сопротивление(Ω) • Картриджи: модель
                            </li>
                            <li>В списке видны остаток и <b>себестоимость</b> (средняя из приёмок).</li>
                        </ul>
                    </Section>

                    <Section id="receiving" title="3) Приёмка: пошагово">
                        <ol className="list-decimal pl-5 space-y-2">
                            <li>Создай <b>Черновик</b> и выбери <b>Поставщика</b>.</li>
                            <li>Добавляй позиции из <b>Каталога</b> или через <b>Новый товар</b>.</li>
                            <li>Нажми «Отправить владельцу».</li>
                            <li><b>Владелец</b> на этапе <i>Отправлено</i> ставит закупочные цены (и продажу для новых).</li>
                            <li>
                                «Подтвердить приёмку» — остатки увеличатся, <b>avg_cost</b> пересчитается:
                                <div className="p-2 rounded border mt-1 text-xs" style={{ borderColor: violet }}>
                                    <code>newAvg = (oldQty * oldAvg + qty * purchasePrice) / (oldQty + qty)</code>
                                </div>
                            </li>
                        </ol>
                    </Section>

                    <Section id="tips" title="4) Подсказки">
                        <ul className="list-disc pl-5 space-y-2">
                            <li>Поиск каталога — по имени и SKU.</li>
                            <li>Удалить строку приёмки: количество = 0 (или «Удалить»).</li>
                            <li>Архивный товар не виден в каталоге приёмки.</li>
                        </ul>
                    </Section>
                </div>
            </div>
        </div>
    );
}

function Intro() {
    return (
        <div className="rounded-lg border p-3" style={{ borderColor: violet }}>
            <p className="opacity-80">
                Сначала настраиваем справочники, потом товары, затем оформляем приёмки. Ниже — краткая инструкция.
            </p>
        </div>
    );
}

function Section({ id, title, children }) {
    return (
        <details id={id} className="rounded-lg border" style={{ borderColor: violet }} open>
            <summary className="cursor-pointer select-none px-3 py-2 font-medium bg-black/40">
                {title}
            </summary>
            <div className="px-3 py-3">{children}</div>
        </details>
    );
}
