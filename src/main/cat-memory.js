const fs = require('node:fs');
const initSql = require('sql.js');

async function openMemory(file, legacy) {
  const SQL = await initSql();
  const existing = fs.existsSync(file);
  let db = new SQL.Database(existing ? fs.readFileSync(file) : undefined);
  db.run(`CREATE TABLE IF NOT EXISTS cats (id INTEGER PRIMARY KEY, name TEXT NOT NULL, state TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS memories (
      id INTEGER PRIMARY KEY, cat INTEGER NOT NULL, time INTEGER NOT NULL, note TEXT NOT NULL
    );`);

  function flush() {
    try {
      fs.writeFileSync(file + '.tmp', db.export());
      fs.renameSync(file + '.tmp', file);
    } catch (error) {
      if (fs.existsSync(file)) {
        const previous = new SQL.Database(fs.readFileSync(file));
        db.close();
        db = previous;
      }
      throw error;
    }
  }
  function rows(sql, params = []) {
    const statement = db.prepare(sql);
    try {
      statement.bind(params);
      const result = [];
      while (statement.step()) result.push(statement.getAsObject());
      return result;
    } finally {
      statement.free();
    }
  }
  function adopt(name, state = {}) {
    db.run('INSERT INTO cats (name, state) VALUES (?, ?)', [name, JSON.stringify(state)]);
    const id = rows('SELECT last_insert_rowid() AS id')[0].id;
    flush();
    return id;
  }
  if (!existing) adopt('มะลิ', legacy);

  return {
    adopt,
    cats: () => rows('SELECT id, name FROM cats ORDER BY id'),
    load(id) {
      const row = rows('SELECT * FROM cats WHERE id = ?', [id])[0];
      return row && { ...row, state: JSON.parse(row.state) };
    },
    recent: (id) => rows('SELECT time, note FROM memories WHERE cat = ? ORDER BY id DESC LIMIT 12', [id]),
    save(id, state, notes) {
      db.run('BEGIN');
      try {
        db.run('UPDATE cats SET state = ? WHERE id = ?', [JSON.stringify(state), id]);
        for (const note of notes) {
          db.run('INSERT INTO memories (cat, time, note) VALUES (?, ?, ?)', [id, Date.now(), note]);
        }
        db.run('COMMIT');
      } catch (error) {
        db.run('ROLLBACK');
        throw error;
      }
      flush();
    },
  };
}

module.exports = { openMemory };
