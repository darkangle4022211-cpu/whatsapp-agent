import sqlite3 from 'sqlite3';

const db = new sqlite3.Database('database.sqlite');

db.get("SELECT zernio_api_key FROM users WHERE id = 2", async (err, row) => {
    if (err) throw err;
    const apiKey = row.zernio_api_key;
    
    const accountsRes = await fetch("https://zernio.com/api/v1/accounts", {
        headers: { "Authorization": `Bearer ${apiKey}` }
    });
    const accountsData = await accountsRes.json();
    const instagramAcc = accountsData.accounts.find(a => a.platform === 'instagram');
    
    if (!instagramAcc) return console.log("No IG account");

    const basePayload = {
        content: "Test post for debugging media payload",
        platforms: [{ platform: 'instagram', accountId: instagramAcc._id }],
        publishNow: true
    };

    const url = "https://image.pollinations.ai/prompt/test";

    // Format 1: mediaItems array of objects
    try {
        const payload1 = { ...basePayload, mediaItems: [{ type: "image", url: url }] };
        const res1 = await fetch("https://zernio.com/api/v1/posts", {
            method: "POST",
            headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
            body: JSON.stringify(payload1)
        });
        const data1 = await res1.json();
        console.log("mediaItems array of objects:", data1);
    } catch(e) {}
});
