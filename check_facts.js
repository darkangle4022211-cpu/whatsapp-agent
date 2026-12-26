import sqlite3 from 'sqlite3';

const db = new sqlite3.Database('databases/client_2.sqlite');

db.all("SELECT * FROM knowledge_base", (err, rows) => {
    if (err) {
        console.error("Error:", err);
    } else {
        console.log("Facts for user 2:");
        console.log(rows);
    }
    db.close();
});
