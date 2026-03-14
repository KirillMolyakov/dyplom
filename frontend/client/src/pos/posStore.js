// client/src/pos/posStore.js
import { api } from "./api.js";

// 🔹 Настройки POS
export function getSettings() {
    return { maxEmployeeDiscountPercent: 10 };
}

/* ---------------- In-memory drafts (для офлайн/локального UI) ---------------- */
let _sales = [];
let _nextId = 1;
const nowIso = () => new Date().toISOString();

export function listSales(filter = {}) {
    return _sales.filter((s) => {
        if (filter.shift_id && s.shift_id !== filter.shift_id) return false;
        if (filter.status && s.status !== filter.status) return false;
        return true;
    });
}

export function newDraftSale(userEmail, shiftId) {
    const createdBy = (userEmail || "").trim();
    // Требуем created_by — так же, как сервер
    if (!createdBy) throw new Error("created_by обязателен (нет email пользователя)");

    const sale = {
        id: _nextId++,
        shift_id: Number(shiftId),
        created_by: createdBy,
        created_at: nowIso(),
        items: [], // { key(=product_id строкой), name, price, qty, discountAbs }
        orderDiscountAbs: 0,
        payments: [], // { method:'CASH'|'CARD', amount }
        totals: { subtotal: 0, discount: 0, total: 0 },
        status: "DRAFT",
    };
    _sales.push(sale);
    return sale;
}

export function getSale(id) {
    return _sales.find((s) => s.id === id);
}

export function saveSale(sale) {
    const i = _sales.findIndex((x) => x.id === sale.id);
    if (i === -1) _sales.push(sale);
    else _sales[i] = sale;
}

/** Пересчёт итогов чека */
export function computeTotals(sale) {
    const subtotal = sale.items.reduce(
        (sum, it) => sum + Number(it.price || 0) * Number(it.qty || 0),
        0
    );
    const itemsDiscount = sale.items.reduce(
        (sum, it) => sum + Math.max(0, Number(it.discountAbs || 0)),
        0
    );
    const order = Math.max(0, Number(sale.orderDiscountAbs || 0));
    const discount = Math.min(subtotal, itemsDiscount + order);
    const total = Math.max(0, subtotal - discount);
    sale.totals = { subtotal, discount, total };
    return sale;
}

export function addItemToSale(saleId, item) {
    const sale = getSale(saleId);
    if (!sale) throw new Error("Чек не найден");
    const found = sale.items.find((it) => it.key === item.key);
    if (found) found.qty = Number(found.qty) + 1;
    else {
        sale.items.push({
            key: item.key, // product_id как строка
            name: item.name,
            price: Number(item.price) || 0,
            qty: 1,
            discountAbs: 0,
        });
    }
    computeTotals(sale);
    saveSale(sale);
    return sale;
}

export function updateItem(saleId, key, patch) {
    const sale = getSale(saleId);
    if (!sale) throw new Error("Чек не найден");
    const idx = sale.items.findIndex((i) => i.key === key);
    if (idx === -1) return sale;
    Object.assign(sale.items[idx], patch);
    if (Number(sale.items[idx].qty) <= 0) sale.items.splice(idx, 1);
    computeTotals(sale);
    saveSale(sale);
    return sale;
}

export function setOrderDiscount(saleId, discountAbs) {
    const sale = getSale(saleId);
    if (!sale) throw new Error("Чек не найден");
    sale.orderDiscountAbs = Math.max(0, Number(discountAbs) || 0);
    computeTotals(sale);
    saveSale(sale);
    return sale;
}

export function setPayments(saleId, payments) {
    const sale = getSale(saleId);
    if (!sale) throw new Error("Чек не найден");
    sale.payments = payments.map((p) => ({
        method: String(p.method) === "CARD" ? "CARD" : "CASH",
        amount: Math.max(0, Number(p.amount) || 0),
    }));
    saveSale(sale);
    return sale;
}

/**
 * Провести чек: всё уходит на сервер.
 * ВАЖНО: sale.created_by должен быть заполнен (email пользователя).
 */
export async function chargeSale(saleId) {
    const sale = getSale(saleId);
    if (!sale || sale.status !== "DRAFT") {
        throw new Error("Невозможно провести: чек не найден или уже проведён");
    }
    if (!sale.items?.length) throw new Error("Чек пустой — добавьте товары");
    if (!sale.created_by) throw new Error("created_by обязателен");

    computeTotals(sale);

    const paidCash = sale.payments
        .filter((p) => p.method === "CASH")
        .reduce((s, p) => s + Number(p.amount || 0), 0);
    const paidCard = sale.payments
        .filter((p) => p.method === "CARD")
        .reduce((s, p) => s + Number(p.amount || 0), 0);

    const payload = {
        shift_id: sale.shift_id,
        created_by: sale.created_by, // ← ОБЯЗАТЕЛЬНО
        items: sale.items.map((it) => ({
            product_id: Number(it.key),
            qty: Number(it.qty || 0),
            price: Number(it.price || 0),
            discount_abs: Math.max(0, Number(it.discountAbs || 0)),
        })),
        order_discount_abs: Math.max(0, Number(sale.orderDiscountAbs || 0)),
        payments: [
            ...(paidCard > 0 ? [{ method: "CARD", amount: paidCard }] : []),
            ...(paidCash > 0 ? [{ method: "CASH", amount: paidCash }] : []),
        ],
    };

    await api("/sales/charge", { method: "POST", body: JSON.stringify(payload) });

    sale.status = "COMPLETED";
    sale.completed_at = nowIso();
    saveSale(sale);
    return sale;
}

/* ---------- Сводка по смене (кеш) ---------- */
const _shiftSummaryCache = Object.create(null);

export function shiftTotals(shiftId) {
    const id = Number(shiftId);
    if (!id) return { cash: 0, card: 0, turnover: 0, expectedCash: 0 };

    api(`/shifts/${id}/summary`)
        .then((r) => {
            _shiftSummaryCache[id] = {
                cash: Number(r?.cash || 0),
                card: Number(r?.card || 0),
                turnover: Number(r?.turnover || 0),
                expectedCash: Number(r?.expectedCash || 0),
            };
        })
        .catch(() => {});

    return _shiftSummaryCache[id] || {
        cash: 0,
        card: 0,
        turnover: 0,
        expectedCash: 0,
    };
}
