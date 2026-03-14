// client/src/pos/pages/Shifts/tour.jsx
import { driver } from "driver.js";
import "driver.js/dist/driver.css";

export function startShiftsTour() {
    const drv = driver({
        overlayOpacity: 0.75,
        allowClose: true,
        showProgress: true,
        showButtons: true,
        nextBtnText: "Дальше",
        prevBtnText: "Назад",
        doneBtnText: "Готово",
        // если хочешь, можно включить анимацию прокрутки
        // smoothScroll: true,
        steps: [
            {
                // заголовок страницы
                element: '[data-tour="shifts-header"]',
                popover: {
                    title: "Смены и касса",
                    description:
                        "Здесь вы видите статус текущей смены и можете запустить быстрый тур по управлению кассой.",
                    position: "bottom",
                },
            },
            {
                // блок открытия смены
                element: '[data-tour="shifts-open-block"]',
                popover: {
                    title: "Открытие смены",
                    description:
                        "Укажите стартовую наличность в кассе. Она будет записана как движение CASH_IN «Открытие смены».",
                    position: "right",
                },
            },
            {
                // блок внесения/выемки
                element: '[data-tour="shifts-io-block"]',
                popover: {
                    title: "Внесение / выемка",
                    description:
                        "Через этот блок оформляются внесения и выемки наличных: размен, инкассация, служебные расходы.",
                    position: "left",
                },
            },
            {
                // блок закрытия смены
                element: '[data-tour="shifts-close-block"]',
                popover: {
                    title: "Закрытие смены",
                    description:
                        "При закрытии смены укажи фактическую сумму в кассе — система зафиксирует выемку и закроет смену.",
                    position: "left",
                },
            },
            {
                // сверка кассы
                element: '[data-tour="shifts-recon-block"]',
                popover: {
                    title: "X/Z-сверка",
                    description:
                        "Сверка кассы сравнивает расчётную и фактическую наличность. Z-сверка может создать корректирующее движение.",
                    position: "top",
                },
            },
            {
                // история сверок
                element: '[data-tour="shifts-recon-history"]',
                popover: {
                    title: "История сверок",
                    description:
                        "Здесь хранятся все X/Z-отчёты со временем, факт/ожиданием и комментариями.",
                    position: "top",
                },
            },
            {
                // операции кассы
                element: '[data-tour="shifts-moves"]',
                popover: {
                    title: "Операции кассы",
                    description:
                        "Полный журнал операций по кассе за смену: внесения, выемки и автокоррекции.",
                    position: "top",
                },
            },
        ],
    });

    drv.drive();
}