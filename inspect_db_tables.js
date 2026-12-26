import fs from 'fs';
import sqlite3 from 'sqlite3';
const db = new sqlite3.Database('databases/database.sqlite');

db.all("SELECT name FROM sqlite_master WHERE type='table';", (err, rows) => {
    if (err) {
        console.error("Error:", err);
    } else {
        console.log("Tables in DB:");
        rows.forEach(r => console.log(r.name));
    }
    db.close();
});
