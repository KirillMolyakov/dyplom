// client/src/pos/utils/useShop.js
import { useEffect, useState } from "react";
import { getShopId as getGlobalShopId, setShopId as setGlobalShopId } from '../api.js';

/**
 * Глобальный хук текущего магазина.
 * - читает shop_id из localStorage при инициализации
 * - реагирует на кастомное событие "shop-change" (см. api.js)
 * - реагирует на событие window.storage (смена в другой вкладке)
 * Возвращает { shopId, setShopId }.
 */
export function useShop() {
    const [shopId, setShopIdState] = useState(() => getGlobalShopId());

    useEffect(() => {
        const onShopChange = (e) => {
            const sid = Number(e?.detail?.shop_id ?? getGlobalShopId());
            setShopIdState(sid);
        };
        const onStorage = (e) => {
            if (e.key === "shop_id") {
                setShopIdState(getGlobalShopId());
            }
        };

        window.addEventListener("shop-change", onShopChange);
        window.addEventListener("storage", onStorage);
        return () => {
            window.removeEventListener("shop-change", onShopChange);
            window.removeEventListener("storage", onStorage);
        };
    }, []);

    // локальный сеттер прокидывает в глобальный и триггерит событие из api.js
    const setShopId = (id) => setGlobalShopId(id);

    return { shopId, setShopId };
}

/**
 * Back-compat: простой хук только для чтения shopId.
 * Можно постепенно заменить на useShop() в коде.
 */
export function useShopId() {
    const { shopId } = useShop();
    return shopId;
}
