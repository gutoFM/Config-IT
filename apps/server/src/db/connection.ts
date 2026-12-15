import { Database } from "bun:sqlite";

const MIGRATIONS: string[] = [
  `CREATE TABLE agents (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    key_hash TEXT NOT NULL UNIQUE,
    key_prefix TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    last_used_at INTEGER,
    revoked_at INTEGER
  );
  CREATE TABLE activity (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent_id TEXT NOT NULL REFERENCES agents(id),
    tool TEXT NOT NULL,
    ok INTEGER NOT NULL,
    duration_ms INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX activity_created_at ON activity(created_at DESC);`,
  // Alvo da chamada (ex.: nome da skill lida), para contar uso por item.
  `ALTER TABLE activity ADD COLUMN target TEXT;`,
  // Memória compartilhada. created_by/updated_by nulos = escrita pelo app.
  `CREATE TABLE memories (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    tags TEXT NOT NULL DEFAULT '[]',
    pinned INTEGER NOT NULL DEFAULT 0,
    created_by TEXT REFERENCES agents(id),
    updated_by TEXT REFERENCES agents(id),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX memories_updated_at ON memories(pinned DESC, updated_at DESC);`,
  // Ferramentas passaram a ter nome em inglês: o histórico acompanha para não zerar as contagens.
  `UPDATE activity SET tool = CASE tool
     WHEN 'skills_listar' THEN 'skills_list' WHEN 'skill_ler' THEN 'skill_read'
     WHEN 'memoria_buscar' THEN 'memory_search' WHEN 'memoria_ler' THEN 'memory_read'
     WHEN 'memoria_salvar' THEN 'memory_save' WHEN 'memoria_apagar' THEN 'memory_delete'
     ELSE tool END;`,
];

export function openDatabase(path: string): Database {
  const db = new Database(path, { create: true, strict: true });
  db.run("PRAGMA journal_mode = WAL");
  db.run("PRAGMA foreign_keys = ON");
  migrate(db);
  return db;
}

function migrate(db: Database): void {
  const { user_version: current } = db.query<{ user_version: number }, []>("PRAGMA user_version").get() ?? {
    user_version: 0,
  };
  for (let version = current; version < MIGRATIONS.length; version++) {
    db.transaction(() => {
      db.run(MIGRATIONS[version] as string);
      db.run(`PRAGMA user_version = ${version + 1}`);
    })();
  }
}
