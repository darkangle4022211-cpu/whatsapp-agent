import sqlite3 from 'sqlite3';

const db = new sqlite3.Database('database.sqlite');

db.get("SELECT zernio_api_key FROM users WHERE id = 2", async (err, row) => {
    if (err) throw err;
    const apiKey = row.zernio_api_key;
    console.log("Got API Key for user 2:", apiKey ? "Yes" : "No");
    
    // 1. Try to fetch accounts
    try {
        const res = await fetch("https://zernio.com/api/v1/accounts", {
            headers: { "Authorization": `Bearer ${apiKey}` }
        });
        console.log("Accounts status:", res.status);
        const data = await res.json();
        console.log("Accounts:", JSON.stringify(data, null, 2));
    } catch(e) { console.error("Accounts error", e); }
});
