// server/routes/sales/helpers/promo.js
export class HttpError extends Error {
    constructor(status, message){ super(message); this.status = status; }
}

/**
 * Применяет кампанию к draft-чеку с учётом shop_id.
 * @param {PoolClient} client
 * @param {object} saleDraft - объект с полями totals_subtotal / totals_discount (как раньше)
 * @param {object} promo     - { campaign_id }
 * @param {number} shopId
 */
export async function applyPromoIfAny(client, saleDraft, promo, shopId = 1) {
    if (!promo?.campaign_id) return saleDraft;

    const { rows: [camp] } = await client.query(`
        SELECT c.*, p.id AS partner_id, p.status AS partner_status
        FROM collab_campaigns c
                 JOIN partners p ON p.id = c.partner_id
        WHERE c.id = $1 AND c.shop_id = $2
    `, [promo.campaign_id, shopId]);

    if (!camp) throw new HttpError(400, "Кампания не найдена");
    if (camp.partner_status !== 'ACTIVE') throw new HttpError(400, "Партнёр не активен");
    const today = new Date().toISOString().slice(0,10);
    if (!(camp.is_active && String(camp.date_start) <= today && today <= String(camp.date_end))) {
        throw new HttpError(400, "Кампания вне дат или выключена");
    }

    const allowedKinds = new Set(['CROSS_DISCOUNT']);
    if (!allowedKinds.has(camp.kind)) return saleDraft;

    let discountAbs = 0;
    if (camp.discount_type === 'PERCENT') {
        const base = Number(saleDraft.totals_subtotal || 0);
        discountAbs = Math.max(0, Math.round(base * Number(camp.discount_value) / 100 * 100) / 100);
    } else if (camp.discount_type === 'ABS') {
        discountAbs = Math.max(0, Number(camp.discount_value));
    }

    const MAX_TOTAL_DISCOUNT_PERCENT = 40;
    const currentDiscountAbs = Number(saleDraft.totals_discount || 0);
    const capAbs = Math.round(Number(saleDraft.totals_subtotal || 0) * MAX_TOTAL_DISCOUNT_PERCENT / 100 * 100) / 100;
    const allowedExtra = Math.max(0, capAbs - currentDiscountAbs);
    const appliedAbs = Math.min(discountAbs, allowedExtra);

    saleDraft.totals_discount = Math.round((currentDiscountAbs + appliedAbs) * 100) / 100;
    saleDraft.totals_total = Math.max(0, Math.round((Number(saleDraft.totals_subtotal || 0) - saleDraft.totals_discount) * 100) / 100);

    saleDraft.collab_campaign_id = camp.id;
    saleDraft.collab_partner_id  = camp.partner_id;
    saleDraft._promo_applied = { scope: 'ORDER', type: camp.discount_type, value: camp.discount_value, appliedAbs };

    return saleDraft;
}
