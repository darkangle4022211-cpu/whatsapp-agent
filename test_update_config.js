import { updateClientConfig, initDb, getUserById } from './db.js';

async function testUpdate() {
    try {
        console.log("Initializing DB...");
        await initDb();
        console.log("Updating config for user 2...");
        await updateClientConfig(
            2, 
            "Test instructions", // instructions
            undefined, // apiKey
            undefined, // apiKey2
            undefined, // apiKey3
            undefined, // voice
            undefined, // zernioApiKey
            undefined, // geminiApiKey
            undefined, // geminiApiKey2
            undefined, // designatedSocialNumber
            "Test social instructions" // socialPostingInstructions
        );
        console.log("Fetching updated user...");
        const user = await getUserById(2);
        console.log("User social instructions:", user.social_posting_instructions);
        process.exit(0);
    } catch (e) {
        console.error("Test failed:", e);
        process.exit(1);
    }
}

testUpdate();
