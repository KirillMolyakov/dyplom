import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import session from "express-session";
import { pool } from "./db.js";

/* ---------- ROUTERS & MIDDLEWARE ---------- */
import { makeInjectShopId } from "./middleware/injectShopId.js";
import { makeAuthRouter }            from "./routes/auth/auth.js";
import { makeUsersRouter }           from "./routes/users/users.js";
import { makeBrandsRouter }          from "./routes/brands/brands.js";
import { makeFlavorsRouter }         from "./routes/flavors/flavors.js";
import { makeProductsRouter }        from "./routes/products/products.js";
import { makePurchasesRouter }       from "./routes/purchases/purchases.js";
import { makeShiftsRouter }          from "./routes/shifts/shifts.js";
import { makeSalesRouter }           from "./routes/sales/sales.js";
import { makeSuppliersRouter }       from "./routes/suppliers/suppliers.js";
import { makeLoyaltyRouter }         from "./routes/loyalty/loyalty.js";
import { makeReportsRouter }         from "./routes/reports/reports.js";
import { makeReconciliationsRouter } from "./routes/reconciliations/reconciliations.js";
import { makeDashboardRouter }       from "./routes/dashboard/dashboard.js";
import { makeAnalyticsRouter }       from "./routes/analytics/analytics.js";
import { makeReplenishmentRouter }   from "./routes/replenishment/replenishment.js";
import { makeCatalogRouter }         from "./routes/catalog/catalog.js";
import { makeAdminRouter }           from "./routes/admin.js";
import { makeShopsRouter, makePosShopRouter } from "./routes/shops/shops.js";
import makeCategoriesRouter from "./routes/categories/categories.js";
import dashboardCharts from "./routes/dashboardCharts/dashboardCharts.js";
import seasonalityRouter from "./routes/dashboard/seasonality.js";

console.log("[BUILD] index v2025-10-09a");

/* ---------- DB boot log ---------- */
console.log("[DB] using config:", process.env.DATABASE_URL ? "DATABASE_URL" : "ENV_FIELDS");
pool
    .query("select current_database() db")
    .then((r) => console.log("[DB] connected to:", r.rows?.[0]?.db))
    .catch((e) => console.error("[DB] connect error:", e.message));

const app = express();

/* ---------- PROD flags ---------- */
const PROD = process.env.NODE_ENV === "production";
const COOKIE_DOMAIN = PROD ? ".chillout-vapeshop.by" : undefined;

/* ---------- trust proxy ---------- */
app.set("trust proxy", 1);

/* ---------- CORE MIDDLEWARE ---------- */
const corsOptions = {
    origin: ["http://localhost:5173","http://127.0.0.1:5173","https://chillout-vapeshop.by"],
    methods: ["GET","POST","PATCH","PUT","DELETE","OPTIONS"],
    allowedHeaders: ["Content-Type","Authorization","X-User-Email","X-User-Role","X-Shop-Id"],
    credentials: true,
};
app.use(cors(corsOptions));
app.options("*", cors(corsOptions));

app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());

app.use(session({
    secret: process.env.SESSION_SECRET || "dev-secret-change-me",
    resave: false, saveUninitialized: false,
    cookie: { domain: COOKIE_DOMAIN, sameSite: "lax", secure: PROD, httpOnly: true, maxAge: 365*24*3600*1000 }
}));

/* ---------- USER SHIM ---------- */
app.use((req, _res, next) => {
    const u = req.session?.user;
    if (u) {
        req.user = { id: u.id, email: u.email, role: u.role, shop_id: u.shop_id ?? null };
    } else {
        const email = (req.get("x-user-email") || "").trim();
        const role  = (req.get("x-user-role") || "").trim().toUpperCase();
        req.user = { email: email || null, role: role || null, shop_id: null };
    }
    next();
});

/* ---------- requireOwner / requireAuth ---------- */
export function requireOwner(req, res, next) {
    if (req._allowNonOwnerForCardCreate) return next();
    if ((req.user?.role || "") !== "OWNER") return res.status(403).json({ error: "Только для владельца" });
    next();
}
export function requireAuth(_req, _res, next) { next(); }

/* ---------- SHOP CONTEXT ---------- */
app.use(makeInjectShopId({
    defaultShopId: 1,
    cookieName: "shop_id",
    headerName: "x-shop-id",
    cookieDomain: COOKIE_DOMAIN,
    cookieSecure: PROD,
}));

/* ---------- CTX BRIDGE (FIX FOR SALES USER) ---------- */
app.use((req, _res, next) => {
    req.ctx = req.ctx || {};

    // shopId уже кладётся injectShopId'ом в req.shopId
    if (req.shopId != null) {
        req.ctx.shopId = req.shopId;
    }

    // переносим user в ctx
    if (req.user && req.user.id) {
        req.ctx.user = { id: req.user.id };
    } else {
        req.ctx.user = null;
    }

    next();
});

/* ---------- ROUTES MOUNT ---------- */
app.use("/api/auth",    makeAuthRouter());
app.use("/api/admin",   makeAdminRouter());

app.use("/api/users",    makeUsersRouter());
app.use("/api/brands",   makeBrandsRouter());
app.use("/api/flavors",  makeFlavorsRouter());
app.use("/api/products", makeProductsRouter());

app.use("/api/purchases", makePurchasesRouter());
app.use("/api/shifts",    makeShiftsRouter());
app.use("/api/sales",     makeSalesRouter(pool));
app.use("/api/suppliers", makeSuppliersRouter());

app.use("/api/pos/shop", makePosShopRouter());
app.use("/api/shops",    makeShopsRouter());
app.use("/api/categories", makeCategoriesRouter());


// послабление для создания карты лояльности
app.use((req, res, next) => {
    if (req.method === "POST" && req.path === "/api/loyalty/cards") {
        if (!req.user?.email) return res.status(401).json({ error: "Требуется авторизация" });
        req._allowNonOwnerForCardCreate = true;
    }
    next();
});
app.use("/api/loyalty", makeLoyaltyRouter({ requireAuth }));

app.use("/api",               makeReconciliationsRouter());
app.use("/api/dashboard",     makeDashboardRouter());
app.use("/api/analytics",     makeAnalyticsRouter());
app.use("/api/replenishment", makeReplenishmentRouter());
app.use("/api/catalog",       makeCatalogRouter());
app.use("/api/dashboard/charts", dashboardCharts);
app.use("/api/dashboard/seasonality", seasonalityRouter);
/* ---------- HEALTH & DIAG ---------- */
app.get("/healthz", (_req, res) => res.json({ ok: true }));
app.get("/api/_dbinfo", async (_req, res) => {
    try {
        const { rows } = await pool.query(`
      SELECT current_database() AS db,
             current_user AS usr,
             inet_server_addr()::text AS srv_ip,
             version() AS pgver
    `);
        res.json({ used_config: process.env.DATABASE_URL ? "DATABASE_URL" : "ENV_FIELDS", dbinfo: rows[0] || null, now: new Date().toISOString() });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get("/api/inventory", async (req, res) => {
    try{
        const { shop_id, product_id } = req.query;
        const { rows } = await pool.query(
            `SELECT product_id, shop_id, qty, avg_cost
         FROM public.inventory
        WHERE ($1::int    IS NULL OR shop_id=$1)
          AND ($2::bigint IS NULL OR product_id=$2)
        ORDER BY product_id, shop_id
        LIMIT 1000`,
            [shop_id || null, product_id || null]
        );
        res.json(rows);
    }catch(e){
        res.status(500).json({ error: e.message });
    }
});


app.get("/api/_whoami", (req, res) => res.json({ at: "index", seen_user: req.user || null, now: new Date().toISOString() }));
// JSON 404 для всех API-путей (после монтирования всех /api-роутов)
app.use("/api", (req, res) => {
    res.status(404).json({ error: "Not Found", method: req.method, path: req.originalUrl });
});

/* ---------- ERROR HANDLER ---------- */
app.use((err, _req, res, _next) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";
    if (status >= 500) console.error("API error:", err);
    res.status(status).json({ error: message });
});



/* ---------- START ---------- */
const PORT = Number(process.env.PORT || 4040);
app.listen(PORT, () => console.log(`✅ POS backend on http://localhost:${PORT}`));
