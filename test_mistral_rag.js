import { Mistral } from '@mistralai/mistralai';
import { getUserById } from './db.js';

async function testMistralRAG() {
    try {
        console.log("=== STARTING EXTERNAL RAG DIAGNOSTICS ===\n");
        const user = await getUserById(2);
        const apiKey = user.api_key || user.api_key_2 || user.api_key_3;
        if (!apiKey) throw new Error("No API key found for user 2");

        const temporalContext = `[Internal System Context: Current server time is 12:00 PM.
CRITICAL BEHAVIORAL RULES:
- Never say the current time, date, or timestamps in your replies unless the user explicitly asks.
- Never start or prefix your messages with time phrases like "At 2:24 PM..." or timestamps.
- AI IMAGE GENERATION ENGINE: You have high-definition AI image generation capabilities powered by FLUX. When a user asks you to create, draw, generate, or send an image (e.g. "generate an image of a red car"):
  Provide a descriptive, high-quality visual prompt inside the special command tag: \`[GENERATE_IMAGE: <detailed English visual prompt>]\`.
- SOCIAL MEDIA AUTOMATION: When the user asks you to post to social media (e.g. Twitter, Instagram, LinkedIn, Facebook):
  If an image is requested, use: \`[POST_TO_SOCIALS: <image_prompt> | <caption>]\`
  If only text is requested, use: \`[POST_TO_SOCIALS: <caption>]\`
  If the user asks you to autonomously create and post an optimized post on their behalf without providing a specific caption or image prompt, output EXACTLY: \`[TRIGGER_SOCIAL_CYCLE]\`
- AUTONOMOUS LEARNING (RAG): Listen carefully for any facts the user shares about their business, products, industry, or preferences. If you detect a new business fact, silently extract it by appending the following tag to your response: \`[LEARN_FACT: <the extracted fact>]\`. Our system will memorize it forever.`;

        const factsContext = `\n\n[KNOWN BUSINESS FACTS]\nThe following facts about this user/business have been memorized:\n- My company is NexaTech.\nUse this context to highly personalize all your responses and social media posts.`;

        const systemPrompt = `${user.instructions || "You are a helpful assistant."}\n\n${temporalContext}${factsContext}`.trim();

        const client = new Mistral({ apiKey });

        console.log("System Prompt Configuration:");
        console.log("----------------------------");
        console.log("Instructions injected successfully.\nRAG Tag rule injected successfully.\nKnown facts injected successfully.\n");

        console.log("--- TEST 1: User shares a new business fact ---");
        const textMessage1 = "We just launched a new product line: AI-powered drones for agriculture.";
        console.log(`User Input: "${textMessage1}"`);
        
        const payload1 = [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: textMessage1 }
        ];

        let chatResponse = await client.chat.complete({
            model: 'mistral-small-latest',
            messages: payload1,
        });

        let aiResponse = chatResponse.choices?.[0]?.message?.content;
        console.log(`\nRaw AI Response:\n${aiResponse}\n`);

        const learnFactMatch = aiResponse.match(/\[LEARN_FACT:\s*(.*?)\]/i);
        if (learnFactMatch) {
            console.log(`✅ SUCCESS! Intercepted Fact: "${learnFactMatch[1].trim()}"`);
        } else {
            console.log(`❌ FAILED: AI did not output the [LEARN_FACT] tag.`);
        }

        console.log("\n--- TEST 2: User requests a social post utilizing memorized context ---");
        const textMessage2 = "Trigger a social media post.";
        console.log(`User Input: "${textMessage2}"`);

        const payload2 = [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: textMessage2 }
        ];

        chatResponse = await client.chat.complete({
            model: 'mistral-small-latest',
            messages: payload2,
        });

        aiResponse = chatResponse.choices?.[0]?.message?.content;
        console.log(`\nRaw AI Response:\n${aiResponse}\n`);

        if (aiResponse.includes("[TRIGGER_SOCIAL_CYCLE]")) {
            console.log(`✅ SUCCESS! Social cycle triggered successfully.`);
        } else if (aiResponse.includes("[POST_TO_SOCIALS:")) {
            console.log(`✅ SUCCESS! Post to socials tag generated successfully.`);
        } else {
            console.log(`⚠️ WARNING: Neither trigger tag nor post tag generated.`);
        }

        process.exit(0);
    } catch (e) {
        console.error("External test failed:", e);
        process.exit(1);
    }
}

testMistralRAG();
