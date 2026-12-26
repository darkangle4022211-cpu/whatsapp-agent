import fs from 'fs';
import sqlite3 from 'sqlite3';
const db = new sqlite3.Database('databases/database.sqlite');

db.all("PRAGMA table_info(users);", (err, rows) => {
    if (err) {
        console.error("Error:", err);
    } else {
        console.log("Columns in 'users' table:");
        rows.forEach(r => console.log(r.name));
    }
    db.close();
});
