// server/middleware/setShop.js
export function setShop(req, _res, next) {
    const fromHeader = Number(req.header("X-Shop-Id"));
    const fromUser = req.user?.shopId ? Number(req.user.shopId) : null;
    req.ctx = req.ctx || {};
    req.ctx.shopId = fromHeader || fromUser || 1; // fallback на Chill Out
    next();
}
