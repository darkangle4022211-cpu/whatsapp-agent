import { saveFact, getFacts, initDb } from './db.js';

async function testRAG() {
    try {
        console.log("Initializing DB...");
        await initDb();
        console.log("Saving fact for user 2...");
        await saveFact(2, "My company is NexaTech.");
        console.log("Fetching facts for user 2...");
        const facts = await getFacts(2);
        console.log("Retrieved facts:", facts);
        process.exit(0);
    } catch (e) {
        console.error("Test failed:", e);
        process.exit(1);
    }
}

testRAG();
