CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY, uid TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount=1000),
  status TEXT NOT NULL, mul_no TEXT UNIQUE, payurl TEXT, created INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS one_pass ON orders(uid)
  WHERE status IN ('opening','pending','paid','review');
CREATE TABLE IF NOT EXISTS cosmetic_orders (
  id TEXT PRIMARY KEY, uid TEXT NOT NULL, sku TEXT NOT NULL CHECK(sku <> 'badge'),
  amount INTEGER NOT NULL CHECK(amount >= 1000), status TEXT NOT NULL,
  mul_no TEXT UNIQUE, payurl TEXT, created INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS one_cosmetic ON cosmetic_orders(uid,sku)
  WHERE status IN ('opening','pending','paid','review');
CREATE VIEW IF NOT EXISTS boutique_orders AS
  SELECT id,uid,'badge' AS sku,amount,status,mul_no,payurl,created FROM orders
  UNION ALL SELECT id,uid,sku,amount,status,mul_no,payurl,created FROM cosmetic_orders;
