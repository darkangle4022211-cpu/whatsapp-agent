import { Mistral } from '@mistralai/mistralai';
import dotenv from 'dotenv';

dotenv.config();

const apiKey = process.env.MISTRAL_API_KEY;

let client = null;
if (apiKey && apiKey !== 'your_mistral_api_key_here') {
    client = new Mistral({ apiKey });
}

export async function generateResponse(messages) {
    if (!client) {
        return "System error: Mistral API key is not configured. Please add it to the .env file.";
    }

    try {
        const chatResponse = await client.chat.complete({
            model: 'mistral-small-latest',
            messages: messages,
        });

        return chatResponse.choices[0].message.content;
    } catch (error) {
        console.error("Error communicating with Mistral AI:", error);
        return "Sorry, I am having trouble connecting to my brain right now.";
    }
}
