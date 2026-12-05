CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY, uid TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount=1000),
  status TEXT NOT NULL, mul_no TEXT UNIQUE, payurl TEXT, created INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS one_pass ON orders(uid)
  WHERE status IN ('opening','pending','paid','review');
