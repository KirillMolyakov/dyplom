// src/pos/inventory.js
import { storage } from "./storage.js";

// простые виртуальные остатки (по средней себестоимости)
export const LS_INV = {
    stock:  "inv:stock",   // [{ key, name, qty, avg_cost }]
    ledger: "inv:ledger",  // [{ id, ts, type:'PURCHASE'|'SALE', key, name, qty, unit_cost }]
};

const load = (k, fb) => storage.load(k, fb);
const save = (k, v)   => storage.save(k, v);

function getStockArray()   { return load(LS_INV.stock, []); }
function putStockArray(arr){ save(LS_INV.stock, arr); }

function pushLedger(rec) {
    const led = load(LS_INV.ledger, []);
    const nextId = led.length ? Math.max(...led.map(r => r.id ?? 0)) + 1 : 1;
    led.push({ id: nextId, ...rec });
    save(LS_INV.ledger, led);
}

// публичные геттеры
export function allStock()  { return getStockArray(); }
export function qtyOf(key)  { return getStockArray().find(x => x.key === key)?.qty ?? 0; }
export function avgCostOf(key){ return getStockArray().find(x => x.key === key)?.avg_cost ?? 0; }

/** Увеличить остаток (приёмка): пересчёт средней себестоимости */
export function increaseStock({ key, name, qty, unit_cost }) {
    qty = Number(qty) || 0;
    unit_cost = Number(unit_cost) || 0;

    const map = new Map(getStockArray().map(s => [s.key, { ...s }]));
    const cur = map.get(key) || { key, name, qty: 0, avg_cost: 0 };

    const totalCost = cur.qty * cur.avg_cost + qty * unit_cost;
    const newQty    = cur.qty + qty;
    const newAvg    = newQty > 0 ? totalCost / newQty : 0;

    map.set(key, { key, name, qty: newQty, avg_cost: newAvg });
    putStockArray([...map.values()]);

    pushLedger({ ts: new Date().toISOString(), type: "PURCHASE", key, name, qty, unit_cost });
}

/** Списание по продаже: qty уходит в минус допустимо (виртуальные остатки). Возвращаем COGS. */
export function consumeStock({ key, name, qty }) {
    qty = Number(qty) || 0;

    const map = new Map(getStockArray().map(s => [s.key, { ...s }]));
    const cur = map.get(key) || { key, name, qty: 0, avg_cost: 0 };
    const unit_cost = cur.avg_cost;

    const newQty = cur.qty - qty;
    map.set(key, { key, name, qty: newQty, avg_cost: cur.avg_cost });
    putStockArray([...map.values()]);

    pushLedger({ ts: new Date().toISOString(), type: "SALE", key, name, qty: -qty, unit_cost });
    return unit_cost * qty;
}
