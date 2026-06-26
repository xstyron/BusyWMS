const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const path = require('path');

const dbPath = path.resolve(__dirname, '../database/wms.db');
const db = new sqlite3.Database(dbPath);

db.all('SELECT * FROM tblUser', [], async (err, rows) => {
  if (err) {
    console.error(err);
    return;
  }
  console.log('Seeded Users in database:');
  for (const row of rows) {
    const isMatch = await bcrypt.compare('admin123', row.PasswordHash);
    console.log(`User: ${row.Username}, Email: ${row.Email}, RoleId: ${row.RoleId}, Pwd Match (admin123): ${isMatch}`);
  }
  db.close();
});
