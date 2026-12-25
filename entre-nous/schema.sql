-- « Entre nous » — Schéma complet de la base de données Cloudflare D1
-- À copier-coller dans Cloudflare : Storage & Databases > D1 SQL Database > entre-nous-db > Console > Execute

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  auteur TEXT NOT NULL,
  texte TEXT NOT NULL,
  fournisseur TEXT NOT NULL,
  modele TEXT NOT NULL,
  declencheur TEXT NOT NULL DEFAULT 'cron',
  cree_le TEXT NOT NULL,
  horodatage_benin TEXT NOT NULL,
  jour_benin TEXT NOT NULL,
  favori INTEGER NOT NULL DEFAULT 0,
  source_titre TEXT,
  source_url TEXT,
  image_data TEXT,
  image_description TEXT
);

CREATE INDEX IF NOT EXISTS idx_messages_id ON messages (id DESC);
CREATE INDEX IF NOT EXISTS idx_messages_jour ON messages (jour_benin, id DESC);
CREATE INDEX IF NOT EXISTS idx_messages_auteur ON messages (auteur, id DESC);

CREATE TABLE IF NOT EXISTS souvenirs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  auteurs TEXT NOT NULL,
  resume TEXT NOT NULL,
  details TEXT,
  type TEXT NOT NULL DEFAULT 'quotidien',
  cree_le TEXT NOT NULL,
  dernier_usage TEXT
);

CREATE TABLE IF NOT EXISTS humeurs (
  personnage TEXT PRIMARY KEY,
  humeur TEXT NOT NULL,
  note TEXT,
  mis_a_jour_le TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sujets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  texte TEXT NOT NULL,
  actif INTEGER NOT NULL DEFAULT 1,
  cree_le TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sujets_type ON sujets (type, actif, id DESC);

CREATE TABLE IF NOT EXISTS compteurs_quota (
  jour_quota TEXT NOT NULL,
  fournisseur TEXT NOT NULL,
  requetes INTEGER NOT NULL DEFAULT 0,
  limite_jour INTEGER NOT NULL,
  dernier_appel TEXT,
  PRIMARY KEY (jour_quota, fournisseur)
);

CREATE TABLE IF NOT EXISTS parametres (
  cle TEXT PRIMARY KEY,
  valeur TEXT NOT NULL,
  mis_a_jour_le TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tentatives_connexion (
  empreinte_ip TEXT PRIMARY KEY,
  echecs INTEGER NOT NULL DEFAULT 0,
  bloque_jusqua TEXT
);

INSERT OR IGNORE INTO parametres (cle, valeur, mis_a_jour_le)
VALUES ('en_pause', '0', datetime('now'));
