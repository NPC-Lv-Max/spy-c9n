CREATE TABLE games (code TEXT PRIMARY KEY, data TEXT NOT NULL, serial INTEGER NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX games_expiry ON games(expires);
--> statement-breakpoint
CREATE TABLE game_config (name TEXT PRIMARY KEY, value TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE entry_limits (bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires INTEGER NOT NULL);
