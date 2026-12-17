-- Run once in the private D1 database console. Non-destructive.
CREATE TABLE IF NOT EXISTS auth_accounts (
 email TEXT PRIMARY KEY, subject TEXT UNIQUE, project TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('viewer','editor')), menus TEXT NOT NULL,
 active INTEGER NOT NULL CHECK(active IN (0,1)), revision TEXT NOT NULL, updated TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS auth_bootstrap (email TEXT PRIMARY KEY, subject TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS auth_sessions (token_hash TEXT PRIMARY KEY, email TEXT NOT NULL, subject TEXT NOT NULL, revision TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS auth_sessions_expiry ON auth_sessions(expires);
CREATE TABLE IF NOT EXISTS auth_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, actor TEXT NOT NULL,target TEXT NOT NULL,project TEXT NOT NULL,role TEXT NOT NULL,menus TEXT NOT NULL,active INTEGER NOT NULL,revision TEXT NOT NULL UNIQUE,at TEXT NOT NULL);
