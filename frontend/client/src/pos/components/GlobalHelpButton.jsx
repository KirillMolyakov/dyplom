// client/src/pos/components/HelpGuideModal.jsx
import { useEffect, useRef } from "react";

const violet = "#b026ff";

export default function HelpGuideModal({ open, onClose, focus = "#tips" }) {
    const panelRef = useRef(null);
    const scrollRef = useRef(null);

    // Закрытие по Esc
    useEffect(() => {
        if (!open) return;
        const onKey = (e) => e.key === "Escape" && onClose?.();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open, onClose]);

    // Проскролл к нужному разделу
    useEffect(() => {
        if (!open) return;
        const el = document.querySelector(focus);
        const scroller = scrollRef.current;
        if (el && scroller) {
            // таймаут — дождаться рендера содержимого
            setTimeout(() => {
                const rect = el.getBoundingClientRect();
                const base = scroller.getBoundingClientRect();
                scroller.scrollTo({ top: scroller.scrollTop + (rect.top - base.top) - 12, behavior: "smooth" });
            }, 0);
        }
    }, [open, focus]);

    if (!open) return null;

    const stop = (e) => e.stopPropagation();

    return (
        <div
            className="fixed inset-0 z-50 print:hidden"
            role="dialog"
            aria-modal="true"
            onClick={onClose}
        >
            {/* фон */}
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />

            {/* панель: мобильный bottom-sheet, на md+ — центрированный диалог */}
            <div
                className="absolute inset-x-0 bottom-0 md:inset-auto md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2
                   w-full md:w-[900px] rounded-t-3xl md:rounded-3xl border bg-zinc-950"
                style={{ borderColor: violet, boxShadow: "0 0 20px rgba(176, 38, 255, 0.4)" }}
                onClick={stop}
                ref={panelRef}
            >
                {/* шапка */}
                <div className="px-4 md:px-6 py-3 md:py-4 border-b flex items-center gap-3 rounded-t-3xl"
                     style={{ borderColor: violet }}>
                    <h3 className="text-lg md:text-xl font-semibold">Справка по POS</h3>
                    <div className="ml-auto flex items-center gap-2">
                        <a href="#tips" className="text-sm text-white/70 hover:text-white">Подсказки</a>
                        <a href="#sales" className="text-sm text-white/70 hover:text-white">Продажа</a>
                        <a href="#receiving" className="text-sm text-white/70 hover:text-white hidden sm:inline">Приёмка</a>
                        <a href="#dicts" className="text-sm text-white/70 hover:text-white hidden sm:inline">Справочники</a>
                        <a href="#products" className="text-sm text-white/70 hover:text-white hidden sm:inline">Товары</a>
                        <button
                            onClick={onClose}
                            className="ml-2 px-3 py-1.5 rounded-xl border hover:bg-white/5"
                            style={{ borderColor: violet }}
                            aria-label="Закрыть"
                        >
                            Закрыть
                        </button>
                    </div>
                </div>

                {/* контент — прокручиваемый */}
                <div
                    ref={scrollRef}
                    className="px-4 md:px-6 py-4 max-h-[88vh] md:max-h-[80vh] overflow-y-auto space-y-6"
                >
                    <section id="tips">
                        <h4 className="text-base md:text-lg font-semibold mb-2">Быстрые подсказки</h4>
                        <ul className="list-disc pl-5 space-y-1 text-white/80">
                            <li>Чтобы всё отображалось корректно, откройте смену в разделе <b>Смены</b>.</li>
                            <li>Вводите SKU и названия без лишних пробелов — поиск умный, но точный.</li>
                            <li>На телефоне интерфейс ужимается: используйте прокрутку, основные действия — внизу.</li>
                        </ul>
                    </section>

                    <section id="sales">
                        <h4 className="text-base md:text-lg font-semibold mb-2">Продажа</h4>
                        <ol className="list-decimal pl-5 space-y-1 text-white/80">
                            <li>Нажмите <b>Новый чек</b>.</li>
                            <li>Выберите категорию, бренд/вкус и добавляйте позиции кнопкой по строке товара.</li>
                            <li>Количество меняйте «− / +» прямо в чеке; система не даст превысить остаток.</li>
                            <li>Оплата: кнопки «Наличные» / «Картой» выставляют полную сумму; можно разделить.</li>
                            <li>Если нужна скидка по карте — нажмите «Карта постоянного клиента» и введите номер.</li>
                            <li>Кнопка <b>Провести</b> спишет остатки и сохранит чек; сдача считается автоматически.</li>
                        </ol>
                    </section>

                    <section id="receiving">
                        <h4 className="text-base md:text-lg font-semibold mb-2">Приёмка</h4>
                        <ul className="list-disc pl-5 space-y-1 text-white/80">
                            <li>Создайте приёмку, выберите поставщика, добавьте позиции и цены закупки.</li>
                            <li>Проведённая приёмка увеличит остатки и попадёт в отчёты.</li>
                        </ul>
                    </section>

                    <section id="dicts">
                        <h4 className="text-base md:text-lg font-semibold mb-2">Справочники: Поставщики / Бренды / Вкусы</h4>
                        <p className="text-white/80">
                            Сначала добавьте <b>бренд</b>, затем его <b>вкусы</b>. Эти словари используются в товарах и фильтрах.
                        </p>
                    </section>

                    <section id="products">
                        <h4 className="text-base md:text-lg font-semibold mb-2">Товары и цены</h4>
                        <ul className="list-disc pl-5 space-y-1 text-white/80">
                            <li>Для жидкостей/одноразок указывайте связку «Бренд → Вкус», для расходников — совместимость.</li>
                            <li>Цена продажи применяется в чеке сразу после добавления товара.</li>
                            <li>SKU помогает в поиске и сверке поставок.</li>
                        </ul>
                    </section>

                    <div className="pb-2" />
                </div>
            </div>
        </div>
    );
}
