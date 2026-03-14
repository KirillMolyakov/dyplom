-- базовые типы и таблицы

-- пользователи
CREATE TABLE IF NOT EXISTS users (
                                     id           BIGSERIAL PRIMARY KEY,
                                     name         TEXT NOT NULL,
                                     email        TEXT NOT NULL UNIQUE,
                                     role         TEXT NOT NULL CHECK (role IN ('OWNER','EMPLOYEE')),
    pin          TEXT NOT NULL,
    active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

-- поставщики
CREATE TABLE IF NOT EXISTS suppliers (
                                         id     BIGSERIAL PRIMARY KEY,
                                         name   TEXT NOT NULL UNIQUE,
                                         active BOOLEAN NOT NULL DEFAULT TRUE
);

-- бренды (включают category)
CREATE TABLE IF NOT EXISTS brands (
                                      id       BIGSERIAL PRIMARY KEY,
                                      name     TEXT NOT NULL,
                                      category TEXT NOT NULL CHECK (category IN ('liquids','vapes','disposables','coils','cartridges','pouches','snus')),
    active   BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE(name, category)
    );

-- вкусы (привязаны к бренду)
CREATE TABLE IF NOT EXISTS flavors (
                                       id        BIGSERIAL PRIMARY KEY,
                                       brand_id  BIGINT NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
    name      TEXT NOT NULL,
    active    BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE(brand_id, name)
    );

-- товары
CREATE TABLE IF NOT EXISTS products (
                                        id              BIGSERIAL PRIMARY KEY,
                                        category        TEXT NOT NULL CHECK (category IN ('liquids','vapes','disposables','coils','cartridges','pouches','snus')),
    name            TEXT,
    sku             TEXT,
    price           NUMERIC(12,2) NOT NULL DEFAULT 0,
    brand_id        BIGINT REFERENCES brands(id),
    flavor_id       BIGINT REFERENCES flavors(id),
    volume_ml       INTEGER,
    strength_mg     INTEGER,
    puff_count      INTEGER,
    resistance_ohm  TEXT,
    model           TEXT,
    color           TEXT,
    active          BOOLEAN NOT NULL DEFAULT TRUE,
    avg_cost        NUMERIC(12,2) NOT NULL DEFAULT 0,
    last_purchase_price NUMERIC(12,2),
    UNIQUE(sku)
    );

-- остатки
CREATE TABLE IF NOT EXISTS inventory (
                                         product_id BIGINT PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
    qty        INTEGER NOT NULL DEFAULT 0
    );

-- смены
CREATE TABLE IF NOT EXISTS shifts (
                                      id            BIGSERIAL PRIMARY KEY,
                                      opened_at     TIMESTAMPTZ NOT NULL,
                                      opened_by     TEXT,
                                      opening_cash  NUMERIC(12,2) NOT NULL DEFAULT 0,
    is_open       BOOLEAN NOT NULL DEFAULT TRUE,
    closed_at     TIMESTAMPTZ,
    closed_by     TEXT,
    closing_cash  NUMERIC(12,2)
    );

-- движения по кассе
CREATE TABLE IF NOT EXISTS cash_movements (
                                              id        BIGSERIAL PRIMARY KEY,
                                              shift_id  BIGINT NOT NULL REFERENCES shifts(id) ON DELETE CASCADE,
    type      TEXT NOT NULL CHECK (type IN ('OPEN','CASH_IN','CASH_OUT','CLOSE')),
    amount    NUMERIC(12,2) NOT NULL DEFAULT 0,
    ts        TIMESTAMPTZ NOT NULL,
    comment   TEXT
    );

-- продажи (чеки)
CREATE TABLE IF NOT EXISTS sales (
                                     id                BIGSERIAL PRIMARY KEY,
                                     shift_id          BIGINT NOT NULL REFERENCES shifts(id) ON DELETE RESTRICT,
    status            TEXT NOT NULL CHECK (status IN ('DRAFT','COMPLETED')) DEFAULT 'DRAFT',
    created_by        TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at      TIMESTAMPTZ,
    order_discount_abs NUMERIC(12,2) NOT NULL DEFAULT 0,
    totals_subtotal   NUMERIC(12,2),
    totals_discount   NUMERIC(12,2),
    totals_total      NUMERIC(12,2),
    change_abs        NUMERIC(12,2) DEFAULT 0
    );

-- строки чека
CREATE TABLE IF NOT EXISTS sale_items (
                                          id            BIGSERIAL PRIMARY KEY,
                                          sale_id       BIGINT NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    product_id    BIGINT NOT NULL REFERENCES products(id),
    name          TEXT NOT NULL,
    price         NUMERIC(12,2) NOT NULL,
    qty           INTEGER NOT NULL,
    discount_abs  NUMERIC(12,2) NOT NULL DEFAULT 0,
    cost_at_sale  NUMERIC(12,2) NOT NULL DEFAULT 0,
    UNIQUE(sale_id, product_id)
    );

-- оплаты
CREATE TABLE IF NOT EXISTS payments (
                                        id        BIGSERIAL PRIMARY KEY,
                                        sale_id   BIGINT NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    method    TEXT NOT NULL CHECK (method IN ('CASH','CARD')),
    amount    NUMERIC(12,2) NOT NULL
    );

-- приёмки
CREATE TABLE IF NOT EXISTS purchases (
                                         id            BIGSERIAL PRIMARY KEY,
                                         status        TEXT NOT NULL CHECK (status IN ('DRAFT','SUBMITTED','CONFIRMED')) DEFAULT 'DRAFT',
    supplier_id   BIGINT REFERENCES suppliers(id),
    created_by    TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    submitted_at  TIMESTAMPTZ,
    confirmed_at  TIMESTAMPTZ,
    confirmed_by  TEXT
    );

CREATE TABLE IF NOT EXISTS purchase_items (
                                              id              BIGSERIAL PRIMARY KEY,
                                              purchase_id     BIGINT NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
    product_id      BIGINT REFERENCES products(id),
    new_item_json   JSONB,
    qty             INTEGER NOT NULL DEFAULT 0,
    purchase_price  NUMERIC(12,2)
    );

-- история остатков (складской журнал)
CREATE TABLE IF NOT EXISTS stock_ledger (
                                            id         BIGSERIAL PRIMARY KEY,
                                            product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    ts         TIMESTAMPTZ NOT NULL,
    type       TEXT NOT NULL CHECK (type IN ('PURCHASE','SALE','ADJUST')),
    qty_change INTEGER NOT NULL,
    ref_table  TEXT,
    ref_id     BIGINT
    );

-- индексы по частому доступу
CREATE INDEX IF NOT EXISTS idx_products_active ON products(active);
CREATE INDEX IF NOT EXISTS idx_flavors_brand ON flavors(brand_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON sale_items(sale_id);
CREATE INDEX IF NOT EXISTS idx_payments_sale ON payments(sale_id);
CREATE INDEX IF NOT EXISTS idx_inventory_product ON inventory(product_id);
CREATE INDEX IF NOT EXISTS idx_cash_movements_shift ON cash_movements(shift_id);
