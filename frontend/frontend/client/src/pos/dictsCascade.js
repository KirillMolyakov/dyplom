// src/pos/dictsCascade.js
import { LS, storage } from "./storage.js";

// все продуктовые таблицы
const PRODUCT_KEYS = [
    LS.vapes, LS.liquids, LS.disposables,
    LS.coils, LS.cartridges, LS.pouches, LS.snus,
];

/** Каскад по бренду: сам бренд, все его вкусы, и все товары под этим брендом
 *  + товары, которые используют вкусы этого бренда (например, одноразки).
 */
export function cascadeBrandActive(brandId, active) {
    brandId = Number(brandId);
    // 1) Вкусы бренда
    const flavors = storage.load(LS.flavors, []);
    const affectedFlavorIds = [];
    for (const f of flavors) {
        if (Number(f.brand_id) === brandId) {
            f.active = !!active;
            affectedFlavorIds.push(Number(f.id));
        }
    }
    storage.save(LS.flavors, flavors);

    // 2) Товары по бренду и/или по вкусам бренда
    for (const key of PRODUCT_KEYS) {
        const arr = storage.load(key, []);
        const updated = arr.map(r => {
            const byBrand  = ("brand_id"  in r) && Number(r.brand_id)  === brandId;
            const byFlavor = ("flavor_id" in r) && affectedFlavorIds.includes(Number(r.flavor_id));
            return (byBrand || byFlavor) ? { ...r, active: !!active } : r;
        });
        storage.save(key, updated);
    }

    // 3) Сообщим остальным вкладкам
    try { window?.dispatchEvent(new StorageEvent("storage", { key: "cascade:brand" })); } catch {}
}

/** Каскад по вкусу: сам вкус и все товары, использующие его */
export function cascadeFlavorActive(flavorId, active) {
    flavorId = Number(flavorId);

    // 1) Сам вкус (если вызываем отсюда — синхронизируем)
    {
        const flavors = storage.load(LS.flavors, []);
        const i = flavors.findIndex(f => Number(f.id) === flavorId);
        if (i !== -1) {
            flavors[i].active = !!active;
            storage.save(LS.flavors, flavors);
        }
    }

    // 2) Товары, в которых есть flavor_id
    for (const key of [LS.liquids, LS.disposables, LS.pouches, LS.snus]) {
        const arr = storage.load(key, []);
        const updated = arr.map(r =>
            Number(r.flavor_id) === flavorId ? { ...r, active: !!active } : r
        );
        storage.save(key, updated);
    }

    // 3) Сообщим остальным вкладкам
    try { window?.dispatchEvent(new StorageEvent("storage", { key: "cascade:flavor" })); } catch {}
}
