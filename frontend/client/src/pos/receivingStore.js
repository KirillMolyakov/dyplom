import { api } from "./api.js";

/** Список документов по статусу */
export async function listPurchases({ status, created_by } = {}) {
    const p = new URLSearchParams();
    if (status) p.set("status", status);
    if (created_by) p.set("created_by", created_by);
    return await api(`/purchases?${p.toString()}`);
}

/** Создать черновик */
export async function createDraft(created_by) {
    return await api(`/purchases`, {
        method: "POST",
        body: { created_by }, // <- объект, НЕ строка
    });
}

/** Получить документ целиком */
export async function getPurchase(id) {
    return await api(`/purchases/${id}`);
}

/** Поставщик */
export async function setSupplier(id, supplier_id) {
    await api(`/purchases/${id}/supplier`, {
        method: "PATCH",
        body: { supplier_id }, // <- объект
    });
}

/** Добавить существующий товар в документ (qty +1) */
export async function addLine(id, product) {
    await api(`/purchases/${id}/items`, {
        method: "POST",
        body: { product_id: product.id, qty: 1 }, // <- объект
    });
}

/** Изменить строку: { qty } или { purchase_price } */
export async function updateLine(id, key, patch) {
    await api(`/purchases/${id}/items/${key}`, {
        method: "PATCH",
        body: patch, // <- объект
    });
}

/** Удалить черновик */
export async function removeDraft(id) {
    await api(`/purchases/${id}`, { method: "DELETE" });
}

/** Отправить владельцу */
export async function submitDraft(id) {
    await api(`/purchases/${id}/submit`, { method: "POST" });
}

/** Установить закупочную цену по строке */
export async function setLinePrice(id, key, price) {
    await api(`/purchases/${id}/items/${key}`, {
        method: "PATCH",
        body: { purchase_price: Number(price) }, // <- объект
    });
}

/** Подтвердить документ */
export async function confirmPurchase(id, confirmed_by) {
    await api(`/purchases/${id}/confirm`, {
        method: "POST",
        body: { confirmed_by }, // <- объект
    });
}

/** Добавить строку «новый товар» */
export async function addNewLine(id, new_item, qty = 1) {
    await api(`/purchases/${id}/items/new`, {
        method: "POST",
        body: { new_item, qty }, // <- объект
    });
}

/** Патч полей у «нового товара» в строке */
export async function patchNewItem(id, key, patch) {
    await api(`/purchases/${id}/items/${key}`, {
        method: "PATCH",
        body: { new_item_patch: patch }, // <- объект
    });
}
