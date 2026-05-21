import * as SQLite from 'expo-sqlite';

let db;
let initPromise;

const initDatabase = async () => {
  if (db) return db;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const database = await SQLite.openDatabaseAsync('FoodJournal.db');
    await database.execAsync('PRAGMA journal_mode = WAL;');
    await database.execAsync(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS journals (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        userId INTEGER NOT NULL,
        image TEXT NOT NULL,
        description TEXT NOT NULL,
        date TEXT NOT NULL,
        category TEXT NOT NULL,
        FOREIGN KEY(userId) REFERENCES users(id) ON DELETE CASCADE
      );
    `);
    db = database;
    console.log('Database initialized');
    return db;
  })();

  return initPromise;
};

const getDb = async () => {
  if (!db) await initDatabase();
  return db;
};

const getAll = async (sql, params = []) => {
  const database = await getDb();
  return database.getAllAsync(sql, params);
};

const getFirst = async (sql, params = []) => {
  const database = await getDb();
  return database.getFirstAsync(sql, params);
};

const run = async (sql, params = []) => {
  const database = await getDb();
  return database.runAsync(sql, params);
};

export { initDatabase, getAll, getFirst, run };
