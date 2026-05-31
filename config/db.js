const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();

const databaseDir = path.join(__dirname, '..', 'database');
const databasePath = path.join(databaseDir, 'ecommerce.db');
const schemaPath = path.join(databaseDir, 'schema.sql');

fs.mkdirSync(databaseDir, { recursive: true });

const sqlite = new sqlite3.Database(databasePath);

const ready = new Promise((resolve, reject) => {
  sqlite.serialize(() => {
    sqlite.run('PRAGMA foreign_keys = ON');

    fs.readFile(schemaPath, 'utf8', (readError, schema) => {
      if (readError) {
        reject(readError);
        return;
      }

      sqlite.exec(schema, (execError) => {
        if (execError) {
          reject(execError);
          return;
        }

        resolve();
      });
    });
  });
});

function run(sql, params = []) {
  return ready.then(
    () =>
      new Promise((resolve, reject) => {
        sqlite.run(sql, params, function (error) {
          if (error) {
            reject(error);
            return;
          }

          resolve({
            id: this.lastID,
            changes: this.changes
          });
        });
      })
  );
}

function get(sql, params = []) {
  return ready.then(
    () =>
      new Promise((resolve, reject) => {
        sqlite.get(sql, params, (error, row) => {
          if (error) {
            reject(error);
            return;
          }

          resolve(row);
        });
      })
  );
}

function all(sql, params = []) {
  return ready.then(
    () =>
      new Promise((resolve, reject) => {
        sqlite.all(sql, params, (error, rows) => {
          if (error) {
            reject(error);
            return;
          }

          resolve(rows);
        });
      })
  );
}

async function exec(sql) {
  await ready;

  return new Promise((resolve, reject) => {
    sqlite.exec(sql, (error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

async function transaction(callback) {
  await run('BEGIN IMMEDIATE TRANSACTION');

  try {
    const result = await callback({ run, get, all });
    await run('COMMIT');
    return result;
  } catch (error) {
    await run('ROLLBACK');
    throw error;
  }
}

module.exports = {
  databasePath,
  ready,
  run,
  get,
  all,
  exec,
  transaction
};
