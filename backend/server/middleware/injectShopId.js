// server/middleware/injectShopId.js

/**
 * Источники shop_id (по приоритету):
 * 1) ?shop_id= в query
 * 2) X-Shop-Id в заголовке
 * 3) cookie shop_id
 * 4) defaultShopId
 *
 * Для EMPLOYEE жёстко фиксируем sid из сессии (u.shop_id).
 * Кука выставляется с доменом/secure, чтобы делиться между поддоменами.
 */
export function makeInjectShopId({
                                     defaultShopId = 1,
                                     cookieName = "shop_id",
                                     headerName = "x-shop-id",
                                     cookieDomain,       // например ".chillout-vapeshop.by"
                                     cookieSecure = false,
                                 } = {}) {
    const DEF = Number(defaultShopId) || 1;

    return function injectShopId(req, res, next) {
        if (!req.ctx) req.ctx = {};

        // 1) query
        let sid =
            req.query?.shop_id != null ? Number(req.query.shop_id) : null;

        // 2) header
        if (sid == null) {
            const h = req.get(headerName) || req.get(headerName.toUpperCase());
            if (h != null && h !== "") {
                const n = Number(h);
                if (!Number.isNaN(n)) sid = n;
            }
        }

        // 3) cookie
        if (sid == null) {
            const c = req.cookies?.[cookieName];
            if (c != null && c !== "") {
                const n = Number(c);
                if (!Number.isNaN(n)) sid = n;
            }
        }

        // 4) default
        if (sid == null || !Number.isInteger(sid) || sid <= 0) sid = DEF;

        // ---- EMPLOYEE: только свой магазин из сессии
        const u = req.session?.user;
        if (u && u.role === "EMPLOYEE" && u.shop_id) {
            sid = Number(u.shop_id);
        }

        // Синхронизируем cookie, чтобы клиент и API были в одном контексте
        const cookieOpts = {
            sameSite: "lax",
            secure: cookieSecure,
            httpOnly: false, // фронт может читать
            maxAge: 365 * 24 * 3600 * 1000,
        };
        if (cookieDomain) cookieOpts.domain = cookieDomain;

        if (String(req.cookies?.[cookieName]) !== String(sid)) {
            res.cookie(cookieName, String(sid), cookieOpts);
        }

        req.ctx.shopId = sid;
        res.locals.shopId = sid;
        next();
    };
}
