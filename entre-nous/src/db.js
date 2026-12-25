// Accès base de données Cloudflare D1 (messages, souvenirs, humeurs, sujets, quotas, paramètres).

const schemasInitialises = new WeakSet();

const INSTRUCTIONS_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS messages (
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
  )`,
  `CREATE INDEX IF NOT EXISTS idx_messages_id ON messages (id DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_messages_jour ON messages (jour_benin, id DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_messages_auteur ON messages (auteur, id DESC)`,
  `CREATE TABLE IF NOT EXISTS souvenirs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    auteurs TEXT NOT NULL,
    resume TEXT NOT NULL,
    details TEXT,
    type TEXT NOT NULL DEFAULT 'quotidien',
    cree_le TEXT NOT NULL,
    dernier_usage TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS humeurs (
    personnage TEXT PRIMARY KEY,
    humeur TEXT NOT NULL,
    note TEXT,
    mis_a_jour_le TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sujets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    texte TEXT NOT NULL,
    actif INTEGER NOT NULL DEFAULT 1,
    cree_le TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sujets_type ON sujets (type, actif, id DESC)`,
  `CREATE TABLE IF NOT EXISTS compteurs_quota (
    jour_quota TEXT NOT NULL,
    fournisseur TEXT NOT NULL,
    requetes INTEGER NOT NULL DEFAULT 0,
    limite_jour INTEGER NOT NULL,
    dernier_appel TEXT,
    PRIMARY KEY (jour_quota, fournisseur)
  )`,
  `CREATE TABLE IF NOT EXISTS parametres (
    cle TEXT PRIMARY KEY,
    valeur TEXT NOT NULL,
    mis_a_jour_le TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS tentatives_connexion (
    empreinte_ip TEXT PRIMARY KEY,
    echecs INTEGER NOT NULL DEFAULT 0,
    bloque_jusqua TEXT
  )`,
];

export async function assurerSchema(db) {
  if (!db) throw new Error('Base de données D1 (liaison DB) non configurée.');
  if (schemasInitialises.has(db)) return;

  for (const sql of INSTRUCTIONS_SCHEMA) {
    await db.prepare(sql).run();
  }
  await db
    .prepare(
      `INSERT OR IGNORE INTO parametres (cle, valeur, mis_a_jour_le) VALUES ('en_pause', '0', ?)`,
    )
    .bind(new Date().toISOString())
    .run();

  schemasInitialises.add(db);
}

export async function listerMessages(db, limite = 80) {
  await assurerSchema(db);
  const limiteSûre = Math.max(1, Math.min(200, Number(limite) || 80));
  const res = await db
    .prepare(
      `SELECT id, auteur, texte, fournisseur, modele, declencheur, cree_le, horodatage_benin, jour_benin, favori, source_titre, source_url, image_data, image_description
       FROM messages
       ORDER BY id DESC
       LIMIT ?`,
    )
    .bind(limiteSûre)
    .all();

  const lignes = Array.isArray(res && res.results) ? res.results : [];
  return lignes.reverse();
}

export async function listerContexteMessages(db, limite = 10) {
  return listerMessages(db, limite);
}

export async function compterMessagesDuJour(db, jourBenin) {
  await assurerSchema(db);
  const ligne = await db
    .prepare('SELECT COUNT(*) AS total FROM messages WHERE jour_benin = ?')
    .bind(jourBenin)
    .first();
  return ligne ? Number(ligne.total) || 0 : 0;
}

export async function insererMessage(db, message) {
  await assurerSchema(db);
  const res = await db
    .prepare(
      `INSERT INTO messages (auteur, texte, fournisseur, modele, declencheur, cree_le, horodatage_benin, jour_benin, favori, source_titre, source_url, image_data, image_description)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
    )
    .bind(
      message.auteur,
      message.texte,
      message.fournisseur,
      message.modele,
      message.declencheur || 'cron',
      message.creeLe,
      message.horodatageBenin,
      message.jourBenin,
      message.sourceTitre || null,
      message.sourceUrl || null,
      message.imageData || null,
      message.imageDescription || null,
    )
    .run();

  return {
    id: res && res.meta ? res.meta.last_row_id : null,
    auteur: message.auteur,
    texte: message.texte,
    fournisseur: message.fournisseur,
    modele: message.modele,
    declencheur: message.declencheur || 'cron',
    cree_le: message.creeLe,
    horodatage_benin: message.horodatageBenin,
    jour_benin: message.jourBenin,
    favori: 0,
    source_titre: message.sourceTitre || null,
    source_url: message.sourceUrl || null,
    image_data: message.imageData || null,
    image_description: message.imageDescription || null,
  };
}

export async function estEnPause(db) {
  await assurerSchema(db);
  const ligne = await db
    .prepare(`SELECT valeur FROM parametres WHERE cle = 'en_pause'`)
    .first();
  return Boolean(ligne && ligne.valeur === '1');
}

export async function definirPause(db, enPause) {
  await assurerSchema(db);
  const valeur = enPause ? '1' : '0';
  await db
    .prepare(
      `INSERT INTO parametres (cle, valeur, mis_a_jour_le) VALUES ('en_pause', ?, ?)
       ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur, mis_a_jour_le = excluded.mis_a_jour_le`,
    )
    .bind(valeur, new Date().toISOString())
    .run();
  return Boolean(enPause);
}

export async function lireEtatQuota(db, { jourQuota, fournisseur, limiteJour }) {
  await assurerSchema(db);
  const ligne = await db
    .prepare(
      `SELECT requetes, limite_jour, dernier_appel
       FROM compteurs_quota
       WHERE jour_quota = ? AND fournisseur = ?`,
    )
    .bind(jourQuota, fournisseur)
    .first();

  const requetes = ligne ? Number(ligne.requetes) || 0 : 0;
  return {
    jourQuota,
    fournisseur,
    requetes,
    limiteJour,
    dernierAppel: ligne ? ligne.dernier_appel : null,
    atteint: requetes >= limiteJour,
  };
}

export async function incrementerQuota(db, { jourQuota, fournisseur, limiteJour, maintenantIso }) {
  await assurerSchema(db);
  await db
    .prepare(
      `INSERT INTO compteurs_quota (jour_quota, fournisseur, requetes, limite_jour, dernier_appel)
       VALUES (?, ?, 1, ?, ?)
       ON CONFLICT(jour_quota, fournisseur)
       DO UPDATE SET
         requetes = requetes + 1,
         limite_jour = excluded.limite_jour,
         dernier_appel = excluded.dernier_appel`,
    )
    .bind(jourQuota, fournisseur, limiteJour, maintenantIso)
    .run();

  return lireEtatQuota(db, { jourQuota, fournisseur, limiteJour });
}
