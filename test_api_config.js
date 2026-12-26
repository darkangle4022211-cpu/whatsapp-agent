
import { getUserById } from './db.js';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-jwt-key-replace-in-production';

async function testFetch() {
    try {
        const token = jwt.sign({ id: 2, username: 'testuser', role: 'client' }, JWT_SECRET, { expiresIn: '24h' });
        
        console.log("Sending POST /api/config...");
        const res = await fetch('http://localhost:3001/api/config', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({
                instructions: "My Instructions",
                apiKey: "••••••••••••••••••••••••",
                apiKey2: "",
                apiKey3: "",
                voice: "en_paul_neutral",
                zernioApiKey: "••••••••••••••••••••••••",
                geminiApiKey: "••••••••••••••••••••••••",
                geminiApiKey2: "",
                designatedSocialNumber: "1234567890",
                socialPostingInstructions: "My social instructions"
            })
        });

        console.log("Status:", res.status);
        const data = await res.json();
        console.log("Response:", data);

        const user = await getUserById(2);
        console.log("User in DB after API:", {
            instructions: user.instructions,
            api_key: user.api_key,
            zernio_api_key: user.zernio_api_key,
            gemini_api_key: user.gemini_api_key,
            social_posting_instructions: user.social_posting_instructions
        });
        process.exit(0);
    } catch (e) {
        console.error("Test failed:", e);
        process.exit(1);
    }
}

testFetch();
