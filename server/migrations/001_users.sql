-- users table + seed
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
                                     id          BIGSERIAL PRIMARY KEY,
                                     name        TEXT        NOT NULL,
                                     email       TEXT        NOT NULL UNIQUE,
                                     role        TEXT        NOT NULL CHECK (role IN ('OWNER','EMPLOYEE')),
    pin_hash    TEXT        NOT NULL,
    active      BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    );

-- сидим тестовые учётки, если таблица пуста
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM users) THEN
    INSERT INTO users (name,email,role,pin_hash)
    VALUES
      ('Owner',  'owner@shop.com',  'OWNER',    crypt('owner123', gen_salt('bf'))),
      ('Seller', 'seller@shop.com', 'EMPLOYEE', crypt('seller123', gen_salt('bf')));
END IF;
END$$;
