// client/src/pos/api.js

/* ============================ База URL ============================ */
// Если домен продовый — достраиваем API по домену, иначе в деве всегда через Vite proxy (/api)
const guessProdApi =
    typeof window !== "undefined" &&
    /chillout-vapeshop\.by$/i.test(window.location.hostname)
        ? "https://api.chillout-vapeshop.by"
        : "/api";

/** База API: в dev всегда '/api', в prod — VITE_POS_API или guessProdApi */
export const API_BASE = import.meta.env.DEV
    ? "/api"
    : (import.meta.env?.VITE_POS_API || guessProdApi);

/* ============================ Магазин ============================ */
const SHOP_KEY = "shop_id";

/** Текущий магазин из localStorage */
export function getShopId() {
    const v = Number(localStorage.getItem(SHOP_KEY) || "0");
    return Number.isInteger(v) && v > 0 ? v : 1; // по умолчанию 1
}

/** Установка магазина: localStorage + cookie + событие для подписчиков */
export function setShopId(id) {
    const sid = Number(id) || 1;
    localStorage.setItem(SHOP_KEY, String(sid));
    // cookie для бэка, чтобы injectShopId мог увидеть на первом же запросе
    document.cookie = `shop_id=${sid}; Path=/; Max-Age=31536000; SameSite=Lax`;
    // уведомим UI
    window.dispatchEvent(new CustomEvent("shop-change", { detail: { shop_id: sid } }));
}

/* ============================ Утилиты ============================ */
function joinUrl(base, path) {
    const b = (base || "").replace(/\/+$/, "");
    const p = String(path || "");
    return p.startsWith("http") ? p : `${b}${p.startsWith("/") ? "" : "/"}${p}`;
}
function looksLikeHtml(text, contentType) {
    if (contentType && /text\/html/i.test(contentType)) return true;
    const s = (text || "").trim().slice(0, 64);
    return s.startsWith("<!DOCTYPE") || s.startsWith("<html");
}
function parseJsonSafe(text) {
    if (!text) return null;
    try { return JSON.parse(text); } catch { return null; }
}

/* ============================ DEV helpers ============================ */
/**
 * В DEV можно притвориться владельцем без логина:
 * devAssumeOwner("owner@local.dev")
 * devClearAssume()
 */
export function devAssumeOwner(email = "owner@local.dev") {
    if (!import.meta.env.DEV) return;
    localStorage.setItem("X-User-Role", "OWNER");
    localStorage.setItem("X-User-Email", email);
}
export function devClearAssume() {
    if (!import.meta.env.DEV) return;
    localStorage.removeItem("X-User-Role");
    localStorage.removeItem("X-User-Email");
}

/* ============================ Основной fetch-wrapper ============================ */
export async function api(path, opt = {}) {
    const url1 = joinUrl(API_BASE, path);

    // --- заголовки
    const headers = new Headers(opt.headers || {});
    if (!headers.has("Accept")) headers.set("Accept", "application/json");

    // JSON body
    let body = opt.body;
    if (body && typeof body === "object" && !(body instanceof FormData)) {
        if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
        body = JSON.stringify(body);
    }

    // shop_id шлём всегда
    const sid = getShopId();
    if (sid && !headers.has("X-Shop-Id")) headers.set("X-Shop-Id", String(sid));

    // В DEV пробрасываем роль/емейл через заголовки (если положили в localStorage),
    // это нужно после рестарта бэка, когда in-memory сессия пустая
    if (import.meta.env.DEV) {
        const devRole  = (localStorage.getItem("X-User-Role")  || "").trim();
        const devEmail = (localStorage.getItem("X-User-Email") || "").trim();
        if (devRole && !headers.has("X-User-Role"))   headers.set("X-User-Role", devRole);
        if (devEmail && !headers.has("X-User-Email")) headers.set("X-User-Email", devEmail);
    }

    const req = {
        method: opt.method || "GET",
        headers,
        body,
        credentials: "include",
    };

    // --- первая попытка (обычно /api в dev через Vite proxy; в проде — реальный API_BASE)
    let res = await fetch(url1, req);
    let text = await res.text();
    let data = parseJsonSafe(text);

    // --- dev fallback: если вдруг попали на Vite index.html (или 404 html), повторим на локальный бэк
    if (
        import.meta.env.DEV &&
        (res.status === 404 || res.status === 200) &&
        looksLikeHtml(text, res.headers.get("Content-Type"))
    ) {
        const url2 = joinUrl("http://localhost:4040/api", path);
        res = await fetch(url2, req);
        text = await res.text();
        data = parseJsonSafe(text);
    }

    // --- обработка ошибок
    if (!res.ok) {
        const msg =
            (data && (data.error || data.message)) ||
            `HTTP ${res.status}`;
        const error = new Error(msg);
        // добавим чуть контекста для дебага
        error.status = res.status;
        error.path = path;
        throw error;
    }

    return data;
}

/* ============================ Шорткаты ============================ */
export const get  = (u, o)    => api(u, { ...(o || {}), method: "GET" });
export const post = (u, b, o) => api(u, { ...(o || {}), method: "POST",  body: b });
export const put  = (u, b, o) => api(u, { ...(o || {}), method: "PUT",   body: b });
export const patch= (u, b, o) => api(u, { ...(o || {}), method: "PATCH", body: b });
export const del  = (u, o)    => api(u, { ...(o || {}), method: "DELETE" });
