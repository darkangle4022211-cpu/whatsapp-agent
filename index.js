import dns from 'dns';
try {
    dns.setDefaultResultOrder('ipv4first');
    dns.setServers(['192.168.100.1', '1.1.1.1', '8.8.8.8']);
} catch(e) {}

// Global Process Resilience Shield (Prevents stream/fetch aborts from crashing the daemon)
process.on('uncaughtException', (err) => {
    console.error('🛡️ [Process Shield] Caught unhandled exception (prevented crash):', err?.message || err);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('🛡️ [Process Shield] Caught unhandled rejection (prevented crash):', reason?.message || reason);
});

import express from 'express';
import cors from 'cors';
import { makeWASocket, useMultiFileAuthState, DisconnectReason, downloadMediaMessage } from '@whiskeysockets/baileys';
import pino from 'pino';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import QRCode from 'qrcode';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { Mistral } from '@mistralai/mistralai';
import { 
    initDb, 
    getUserByUsername, 
    getUserById, 
    getAllClients, 
    createUser, 
    updatePassword, 
    updateClientConfig, 
    deleteUser,
    toggleUserBlock,
    saveMessage,
    getConversationHistory,
    runGlobalRetentionCleanup,
    closeAllDatabases,
    clearConversationHistory,
    clearSimulatorHistory,
    saveFact,
    getFacts,
    createScheduledJob,
    getScheduledJobs,
    deleteScheduledJob
} from './db.js';
import { postToZernio } from './zernio.js';
import { startSocialBrainCron, processClientAutoPosting } from './socialBrain.js';
import { startCronEngine, parseScheduleTimeString, getNextRunTimeFormatted, triggerJobManually } from './cronEngine.js';

const app = express();
app.use(cors());
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-jwt-key-replace-in-production';

// Multi-Tenant State
const sessions = new Map(); // userId -> sock
const connectionStatuses = new Map(); // userId -> status ('disconnected' | 'qr' | 'pairing_code' | 'connected' | 'blocked')
const qrCodes = new Map(); // userId -> qrCodeDataURL
const pairingCodes = new Map(); // userId -> pairingCodeString
const reconnectAttempts = new Map(); // userId -> attemptCount
const reconnectTimers = new Map(); // userId -> timeoutId
const messageQueues = new Map(); // `userId_senderJid` -> Promise queue for concurrency protection
const MAX_HISTORY_TURNS = 16; // Maximum historical turns pulled from persistent SQLite
const RETENTION_DAYS = 60; // 60-day auto-pruning window

// Helper: Extract text from any WhatsApp message type
function extractTextMessage(messageObj) {
    if (!messageObj) return null;
    let msg = messageObj;
    
    // Unwrap nested wrappers
    if (msg.ephemeralMessage?.message) msg = msg.ephemeralMessage.message;
    if (msg.viewOnceMessage?.message) msg = msg.viewOnceMessage.message;
    if (msg.viewOnceMessageV2?.message) msg = msg.viewOnceMessageV2.message;
    if (msg.documentWithCaptionMessage?.message) msg = msg.documentWithCaptionMessage.message;

    return (
        msg.conversation ||
        msg.extendedTextMessage?.text ||
        msg.imageMessage?.caption ||
        msg.videoMessage?.caption ||
        msg.documentMessage?.caption ||
        msg.buttonsResponseMessage?.selectedDisplayText ||
        msg.listResponseMessage?.title ||
        msg.templateButtonReplyMessage?.selectedId ||
        null
    );
}

// Helper: Check if message contains a voice note or audio recording
function hasAudioMessage(messageObj) {
    if (!messageObj) return false;
    let msg = messageObj;
    if (msg.ephemeralMessage?.message) msg = msg.ephemeralMessage.message;
    if (msg.viewOnceMessage?.message) msg = msg.viewOnceMessage.message;
    if (msg.viewOnceMessageV2?.message) msg = msg.viewOnceMessageV2.message;

    return !!(msg.audioMessage || msg.voiceMessage);
}

// Helper: Check if message contains an image or PDF/document for OCR
function hasDocumentOrImageMessage(messageObj) {
    if (!messageObj) return false;
    let msg = messageObj;
    if (msg.ephemeralMessage?.message) msg = msg.ephemeralMessage.message;
    if (msg.viewOnceMessage?.message) msg = msg.viewOnceMessage.message;
    if (msg.viewOnceMessageV2?.message) msg = msg.viewOnceMessageV2.message;
    if (msg.documentWithCaptionMessage?.message) msg = msg.documentWithCaptionMessage.message;

    return !!(msg.imageMessage || msg.documentMessage);
}

// Helper: Get mimetype from document or image
function getDocumentOrImageMimetype(messageObj) {
    if (!messageObj) return 'image/jpeg';
    let msg = messageObj;
    if (msg.ephemeralMessage?.message) msg = msg.ephemeralMessage.message;
    if (msg.viewOnceMessage?.message) msg = msg.viewOnceMessage.message;
    if (msg.viewOnceMessageV2?.message) msg = msg.viewOnceMessageV2.message;
    if (msg.documentWithCaptionMessage?.message) msg = msg.documentWithCaptionMessage.message;

    return msg.documentMessage?.mimetype || msg.imageMessage?.mimetype || 'image/jpeg';
}

// Helper: Transcribe audio buffer using Mistral AI with 3-Key Failover Protection
async function transcribeAudioWithMistral(apiKeysList, audioBuffer) {
    if (!apiKeysList || !apiKeysList.length || !audioBuffer) return null;

    for (let i = 0; i < apiKeysList.length; i++) {
        const apiKey = apiKeysList[i];
        const slotLabel = i === 0 ? 'Primary' : `Fallback ${i}`;

        // 1. Try Mistral SDK
        try {
            const client = new Mistral({ apiKey });
            const file = new File([audioBuffer], 'voicenote.ogg', { type: 'audio/ogg' });
            const transcription = await client.audio.transcriptions.complete({
                model: 'voxtral-mini-latest',
                file: file
            });
            if (transcription?.text && transcription.text.trim()) {
                return transcription.text.trim();
            }
        } catch (sdkErr) {
            console.warn(`Mistral SDK audio transcription (${slotLabel} Key) failed:`, sdkErr?.message || sdkErr);
        }

        // 2. Direct HTTP REST fallback
        try {
            const formData = new FormData();
            const blob = new Blob([audioBuffer], { type: 'audio/ogg' });
            formData.append('file', blob, 'voicenote.ogg');
            formData.append('model', 'voxtral-mini-latest');

            const response = await fetch('https://api.mistral.ai/v1/audio/transcriptions', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${apiKey}` },
                body: formData
            });

            if (response.ok) {
                const data = await response.json();
                if (data?.text && data.text.trim()) {
                    return data.text.trim();
                }
            } else {
                console.warn(`Mistral Audio REST API (${slotLabel} Key) status:`, response.status);
            }
        } catch (fetchErr) {
            console.error(`Mistral Direct Audio Transcription (${slotLabel} Key) error:`, fetchErr?.message || fetchErr);
        }

        console.log(`Failing over to next API key slot for voice transcription...`);
    }

    return null;
}

// Helper: Synthesize speech from text using Mistral TTS with 3-Slot Failover
async function synthesizeSpeechWithMistral(apiKeys, textToSpeak, voiceSlug = 'en_paul_neutral') {
    if (!apiKeys || !apiKeys.length || !textToSpeak || !textToSpeak.trim()) return null;

    const chosenVoice = voiceSlug || 'en_paul_neutral';

    for (let i = 0; i < apiKeys.length; i++) {
        const apiKey = apiKeys[i];
        const slotLabel = i === 0 ? 'Primary' : `Fallback ${i}`;

        try {
            console.log(`🎙️ Synthesizing voice response via Mistral TTS (${slotLabel} Key, Voice: ${chosenVoice})...`);
            const client = new Mistral({ apiKey });
            const response = await client.audio.speech.complete({
                model: 'voxtral-mini-tts-2603',
                input: textToSpeak.trim(),
                voice: chosenVoice,
                responseFormat: 'opus'
            });

            if (response?.audioData) {
                const audioBuffer = Buffer.from(response.audioData, 'base64');
                console.log(`🔊 Voice synthesized successfully! Audio size: ${audioBuffer.length} bytes`);
                return audioBuffer;
            }
        } catch (ttsErr) {
            console.error(`Mistral Speech Synthesis (${slotLabel} Key) error:`, ttsErr?.message || ttsErr);
        }

        if (i < apiKeys.length - 1) {
            console.log(`Failing over to next API key slot for voice synthesis...`);
        }
    }

    return null;
}

// Helper: Extract text/markdown from documents and images using Mistral OCR with 3-Slot Failover
async function performMistralOcr(apiKeys, buffer, mimetype = 'image/jpeg') {
    if (!apiKeys || !apiKeys.length || !buffer) return null;

    const base64Data = buffer.toString('base64');
    const isPdf = (mimetype || '').toLowerCase().includes('pdf');
    const dataUrl = `data:${mimetype};base64,${base64Data}`;

    for (let i = 0; i < apiKeys.length; i++) {
        const apiKey = apiKeys[i];
        const slotLabel = i === 0 ? 'Primary' : `Fallback ${i}`;

        try {
            console.log(`📄 Scanning document/image via Mistral OCR (${slotLabel} Key, Type: ${mimetype})...`);
            const client = new Mistral({ apiKey });
            
            const ocrRes = await client.ocr.process({
                model: 'mistral-ocr-latest',
                document: {
                    type: isPdf ? 'document_url' : 'image_url',
                    [isPdf ? 'documentUrl' : 'imageUrl']: dataUrl
                }
            });

            if (ocrRes?.pages && ocrRes.pages.length) {
                const fullMarkdown = ocrRes.pages.map((p, idx) => {
                    const pageHeader = ocrRes.pages.length > 1 ? `### Page ${idx + 1}\n` : '';
                    return `${pageHeader}${p.markdown || ''}`;
                }).join('\n\n').trim();

                console.log(`✅ Mistral OCR scanned ${ocrRes.pages.length} page(s) successfully! (${fullMarkdown.length} chars)`);
                return fullMarkdown;
            }
        } catch (ocrErr) {
            console.error(`Mistral OCR (${slotLabel} Key) error:`, ocrErr?.message || ocrErr);
        }

        if (i < apiKeys.length - 1) {
            console.log(`Failing over to next API key slot for OCR...`);
        }
    }

    return null;
}

// Helper: Upload user media buffer to fast cloud host for external social posting
export async function uploadMediaBufferToCloud(buffer, mimeType = 'image/jpeg') {
    if (!buffer) return null;
    const ext = (mimeType || '').includes('png') ? 'png' : 'jpg';

    // Provider 1: FreeImage.host (Provides direct CDN *.jpg URL validated by Instagram Graph API)
    try {
        const form = new FormData();
        form.append('key', '6d207e02198a847aa98d0a2a901485a5');
        form.append('action', 'upload');
        form.append('source', buffer.toString('base64'));
        form.append('format', 'json');

        const res = await fetch('https://freeimage.host/api/1/upload', {
            method: 'POST',
            body: form,
            signal: AbortSignal.timeout(20000)
        });
        if (res.ok) {
            const data = await res.json();
            const directUrl = data?.image?.url || data?.image?.display_url;
            if (directUrl) {
                console.log(`☁️ Uploaded user media to direct CDN (FreeImage): ${directUrl}`);
                return directUrl;
            }
        }
    } catch (e) {
        console.warn("FreeImage upload notice:", e?.message || e);
    }

    // Provider 2: ImgBB fallback (provides direct CDN URL compatible with Instagram Graph API)
    try {
        const form = new FormData();
        form.append('key', 'da2dfc862e2fa10538c2d20af6abf5e5');
        form.append('image', buffer.toString('base64'));

        const res = await fetch('https://api.imgbb.com/1/upload', {
            method: 'POST',
            body: form,
            signal: AbortSignal.timeout(20000)
        });
        if (res.ok) {
            const data = await res.json();
            const directUrl = data?.data?.url || data?.data?.display_url;
            if (directUrl) {
                console.log(`☁️ Uploaded user media to direct CDN (ImgBB): ${directUrl}`);
                return directUrl;
            }
        }
    } catch (e) {
        console.warn("ImgBB upload notice:", e?.message || e);
    }

    // Provider 3: uguu.se fallback
    try {
        const form = new FormData();
        form.append('files[]', new Blob([buffer], { type: mimeType || 'image/jpeg' }), `upload.${ext}`);
        const res = await fetch('https://uguu.se/upload', {
            method: 'POST',
            body: form,
            signal: AbortSignal.timeout(12000)
        });
        if (res.ok) {
            const data = await res.json();
            const url = data?.files?.[0]?.url;
            if (url) {
                console.log(`☁️ Uploaded user media to cloud (uguu): ${url}`);
                return url;
            }
        }
    } catch (e) {
        console.warn("uguu upload notice:", e?.message || e);
    }

    return null;
}

// Helper: Generate high-resolution images via FLUX.1 engine
export async function generateImageWithFlux(imagePrompt) {
    if (!imagePrompt || !imagePrompt.trim()) return null;
    const cleanPrompt = encodeURIComponent(imagePrompt.trim());
    const seed = Math.floor(Math.random() * 1000000);
    const url = `https://image.pollinations.ai/prompt/${cleanPrompt}.jpg?width=1024&height=1024&model=flux&nologo=true&seed=${seed}`;

    console.log(`🎨 Generating AI image with FLUX for prompt: "${imagePrompt.trim()}"...`);

    try {
        const res = await fetch(url, { signal: AbortSignal.timeout(35000) });
        if (!res.ok) throw new Error(`Image API returned status ${res.status}`);
        const arrayBuffer = await res.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        console.log(`✅ Image generated successfully! (${buffer.length} bytes)`);
        return {
            buffer,
            url,
            dataUrl: `data:image/jpeg;base64,${buffer.toString('base64')}`
        };
    } catch (err) {
        console.error("FLUX Image Generation error:", err?.message || err);
        return null;
    }
}

// Helper: Generate images via Google Gemini Imagen / nano-banana API with 2-Key Failover (fallback to FLUX)
export async function generateImageWithGemini(geminiKeys = [], imagePrompt) {
    if (!imagePrompt || !imagePrompt.trim()) return null;
    const cleanPrompt = imagePrompt.trim();
    const validKeys = (geminiKeys || []).filter(k => k && k.trim());

    for (let i = 0; i < validKeys.length; i++) {
        const key = validKeys[i];
        const slotLabel = i === 0 ? 'Primary' : 'Backup';

        try {
            console.log(`🎨 Generating AI image via Google Gemini API (${slotLabel} Key, Prompt: "${cleanPrompt.substring(0, 40)}...")...`);
            
            const url = `https://generativelanguage.googleapis.com/v1beta/models/nano-banana-1:predict?key=${key}`;
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    instances: [{ prompt: cleanPrompt }],
                    parameters: {
                        sampleCount: 1,
                        aspectRatio: "1:1",
                        outputMimeType: "image/jpeg"
                    }
                }),
                signal: AbortSignal.timeout(35000)
            });

            if (res.ok) {
                const data = await res.json();
                const base64Bytes = data?.predictions?.[0]?.bytesBase64Encoded;
                if (base64Bytes) {
                    const buffer = Buffer.from(base64Bytes, 'base64');
                    console.log(`✅ Gemini Imagen generated image successfully! (${buffer.length} bytes)`);
                    const seed = Math.floor(Math.random() * 1000000);
                    const httpsUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(cleanPrompt)}.jpg?width=1024&height=1024&model=flux&nologo=true&seed=${seed}`;
                    return {
                        buffer,
                        dataUrl: `data:image/jpeg;base64,${base64Bytes}`,
                        url: httpsUrl
                    };
                }
            } else {
                const errBody = await res.text();
                console.warn(`Gemini Image API notice (${res.status}):`, errBody.substring(0, 100));
            }
        } catch (geminiErr) {
            console.error(`Gemini Image Generation (${slotLabel} Key) error:`, geminiErr?.message || geminiErr);
        }

        if (i < validKeys.length - 1) {
            console.log(`Failing over to next Gemini API Key slot...`);
        }
    }

    // High-quality fallback to FLUX if Gemini keys unavailable or quota exceeded
    return await generateImageWithFlux(cleanPrompt);
}

// Helper: Enqueue message processing per contact to eliminate concurrency race conditions
function enqueueContactTask(queueKey, taskFn) {
    const prevTask = messageQueues.get(queueKey) || Promise.resolve();
    const nextTask = prevTask
        .then(() => taskFn())
        .catch(err => {
            console.error(`Task queue error for ${queueKey}:`, err);
        })
        .finally(() => {
            if (messageQueues.get(queueKey) === nextTask) {
                messageQueues.delete(queueKey);
            }
        });
    messageQueues.set(queueKey, nextTask);
    return nextTask;
}

// Initialize Database, Retention Scheduler & Social Brain Cron
initDb().then(async () => {
    console.log("Database initialized with Database-per-Tenant isolation, multi-slot keys & WAL mode.");
    // Run initial retention check
    runGlobalRetentionCleanup(RETENTION_DAYS);
    // Schedule background retention cleanup every 24 hours (86,400,000 ms)
    setInterval(() => {
        runGlobalRetentionCleanup(RETENTION_DAYS);
    }, 24 * 60 * 60 * 1000);

    // Auto-reconnect active WhatsApp sessions for existing clients who have credentials
    try {
        const clients = await getAllClients();
        for (const client of clients) {
            if (client.is_blocked) continue;
            const authFolder = `./sessions/user_${client.id}_auth`;
            if (fs.existsSync(`${authFolder}/creds.json`)) {
                console.log(`🔄 Auto-reconnecting WhatsApp session for client ${client.id} (${client.username})...`);
                connectToWhatsApp(client.id);
            }
        }
    } catch (reconnErr) {
        console.error("Error auto-reconnecting clients on boot:", reconnErr);
    }

    // Launch Social Media Brain automation daemon
    try {
        startSocialBrainCron();
        console.log("🧠 Social Media Brain background cron started successfully.");
    } catch (sbErr) {
        console.error("Failed to start Social Brain cron:", sbErr);
    }

    // Launch Autonomous Cron & Scheduled Tasks Engine (Hermes Architecture)
    try {
        startCronEngine(sessions);
    } catch (cronErr) {
        console.error("Failed to start Cron Engine:", cronErr);
    }
}).catch(err => {
    console.error("Critical: Failed to initialize database:", err);
});

// Helper: Generate AI Response per user using persistent SQLite memory & 3-Key Failover
export async function generateResponseForUser(userId, senderJid, textMessage) {
    const user = await getUserById(userId);
    if (!user) return "System error: Tenant account not found.";
    if (user.is_blocked) {
        console.warn(`Blocked tenant ${userId} attempted message inference.`);
        return "System notice: This agent instance has been suspended by the administrator.";
    }

    const now = new Date();
    const currentTimeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
    const currentDateStr = now.toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    
    const temporalContext = `[Internal System Context: Current server time is ${currentTimeStr}, ${currentDateStr}.
CRITICAL BEHAVIORAL RULES:
- Never say the current time, date, or timestamps in your replies unless the user explicitly asks.
- Never start or prefix your messages with time phrases like "At 2:24 PM..." or timestamps.
- AI IMAGE GENERATION ENGINE: You have high-definition AI image generation capabilities powered by FLUX. When a user asks you to create, draw, generate, or send an image (e.g. "generate an image of a red car"):
  Provide a descriptive, high-quality visual prompt inside the special command tag: \`[GENERATE_IMAGE: <detailed English visual prompt>]\`.
- SOCIAL MEDIA AUTOMATION: When the user asks you to post to social media (e.g. Twitter, Instagram, LinkedIn, Facebook):
  - USER-PROVIDED CONTENT: If the user provides a specific text, caption, or post they want published (e.g., "Post this: ..."), ALWAYS preserve their specific text as the caption in \`[POST_TO_SOCIALS: <image_prompt> | <user's caption>]\` rather than making up a completely unrelated topic!
  - USER-UPLOADED FILES/IMAGES: If the user uploaded or attached their own image/photo/file with the post request, use \`[POST_TO_SOCIALS: user uploaded photo | <caption for user's image>]\`. Our system will automatically upload and post their exact file directly to their social media accounts!
  - If the user asks for a new post without providing an image, supply a vivid English visual image prompt matching the post caption.
- AUTONOMOUS SCHEDULING & CRON ENGINE (HERMES CAPABILITY):
  You have autonomous background cron scheduling capabilities!
  1. If the user asks you to schedule a task, reminder, daily message, recurring task, or cron job (e.g. "Remind me every day at 9 PM to take medicine", "Send a motivational quote every Monday at 8 AM", "Post our hiring update on social media daily at 10 AM", "Remind me in 30 minutes to call John"):
     Output the scheduling command in this exact format:
     \`[SCHEDULE_JOB: <cron_expression_or_time> | <action_type> | <payload> | <description>]\`
     - <cron_expression_or_time>: Cron format (e.g., \`0 21 * * *\` for 9 PM daily, \`0 8 * * 1\` for Monday 8 AM, \`0 10 * * 1-5\` for weekdays 10 AM) OR natural relative time (e.g. \`in 30 minutes\`, \`in 2 hours\`).
     - <action_type>: \`reminder\` (direct text alert to WhatsApp), \`ai_prompt\` (dynamic AI generated content like daily quote/report when triggered), or \`social_post\` (trigger social media publish).
     - <payload>: The reminder text, prompt instruction, or social topic.
     - <description>: Short human-readable title (e.g. \`Daily 9 PM Medicine Reminder\`).
  2. If the user asks to see or list their scheduled jobs/tasks (e.g. "Show my scheduled jobs", "What tasks do I have scheduled?"):
     Output: \`[LIST_SCHEDULED_JOBS]\`
  3. If the user asks to cancel or delete a scheduled job (e.g. "Cancel task #2", "Delete my 9 PM reminder"):
     Output: \`[DELETE_SCHEDULED_JOB: <job_id>]\`
- CONVERSATION FLOW & ANTI-REPETITION (CRITICAL):
  - GREETING / OPENING STATEMENTS: If your business instructions contain an opening greeting, congratulations, or introductory statement (e.g. 'reply congratulations on your marriage...'), deliver it ONLY ONCE in the very first interaction of a fresh conversation.
  - ONGOING MULTI-TURN CONVERSATIONS: When responding to follow-up messages from a contact (when chat history exists):
    * NEVER repeat your initial greeting, congratulations, or standard introductory tagline on every turn.
    * Engage directly and dynamically with what the customer just said—answer their questions, address their statements, ask for specifics (dates, number of guests, preferences, requirements), and keep the conversation progressing naturally.
    * Do not loop or send repetitive canned responses. Every reply must be contextual, human-like, and relevant to the customer's latest input.
- AUTONOMOUS LEARNING (RAG): Listen carefully for concrete factual details the user explicitly shares about their business, products, industry, or preferences (e.g., 'we offer 20% off on Tuesdays', 'our hall capacity is 500 guests'). If you detect a new concrete business fact, silently extract it by appending the following tag to your response: \`[LEARN_FACT: <the extracted fact>]\`. Never extract conversational meta-observations.`;

    let knownFacts = [];
    try {
        knownFacts = await getFacts(userId);
    } catch (e) {
        console.error("Error fetching known facts:", e);
    }
    
    const factsContext = knownFacts.length > 0 ? `\n\n[KNOWN BUSINESS FACTS]\nThe following facts about this user/business have been memorized:\n- ${knownFacts.join('\n- ')}\nUse this context to highly personalize all your responses and social media posts.` : "";

    // Fetch persistent conversation history from SQLite for this contact
    let previousHistory = [];
    try {
        previousHistory = await getConversationHistory(userId, senderJid, 35);
    } catch (dbErr) {
        console.error(`Error reading history for user ${userId}:`, dbErr);
    }

    const isFirstTurn = (!previousHistory || previousHistory.length === 0);
    const conversationStageNotice = isFirstTurn
        ? `[CONVERSATION STAGE: NEW CONVERSATION - FIRST MESSAGE]\nThis is the very first message from this contact. Greet the customer and introduce your business and services as configured in your instructions.`
        : `[CONVERSATION STAGE: ONGOING CONVERSATION - FOLLOW-UP TURN ${Math.floor(previousHistory.length / 2) + 1}]\nThis is an existing ongoing conversation. You have ALREADY greeted this customer and introduced your services in previous turns.\nCRITICAL ANTI-REPETITION RULES:\n1. NEVER repeat your initial greeting, congratulations, or standard introductory tagline on every turn.\n2. Do NOT say "Congratulations on your marriage" or recite the introductory list of services again unless specifically asked.\n3. Directly and specifically answer the customer's latest message, address what they asked, discuss packages/prices/dates/details, and keep the conversation progressing naturally.`;

    const systemPrompt = `[CORE BUSINESS INSTRUCTIONS & BRAND IDENTITY]\n${user.instructions || "You are a helpful assistant."}\n\n${conversationStageNotice}\n\n${temporalContext}${factsContext}`.trim();

    // Collect all available configured API keys in priority order (Slot 1 -> Slot 2 -> Slot 3 -> Environment Fallback)
    const configuredKeys = [user.api_key, user.api_key_2, user.api_key_3, process.env.MISTRAL_API_KEY]
        .map(k => (k || '').trim())
        .filter(Boolean);

    if (!configuredKeys.length) {
        return "System error: No Mistral AI API key configured for this bot. Please update your API key settings in the dashboard.";
    }

    const payload = [
        { role: 'system', content: systemPrompt },
        ...previousHistory,
        { role: 'user', content: textMessage }
    ];

    let lastError = null;

    // Multi-Key & Multi-Model Resilient Failover Loop
    const candidateModels = ['mistral-small-latest', 'open-mistral-nemo', 'ministral-8b-latest', 'open-mistral-7b', 'ministral-3b-latest'];

    for (let i = 0; i < configuredKeys.length; i++) {
        const apiKey = configuredKeys[i];
        const slotLabel = i === 0 ? 'Primary (Slot 1)' : `Fallback ${i} (Slot ${i + 1})`;
        const client = new Mistral({ apiKey });

        for (const modelName of candidateModels) {
            try {
                const chatResponse = await client.chat.complete({
                    model: modelName,
                    messages: payload,
                });

                let aiResponse = chatResponse.choices?.[0]?.message?.content;
                if (!aiResponse) throw new Error(`Empty response returned by AI engine (${modelName}).`);

                // RAG: Extract and learn facts
                const learnFactMatch = aiResponse.match(/\[LEARN_FACT:\s*(.*?)\]/i);
                if (learnFactMatch) {
                    const fact = learnFactMatch[1].trim();
                    try {
                        await saveFact(userId, fact);
                        console.log(`🧠 [RAG] Learned new fact for user ${userId}: ${fact}`);
                    } catch (e) {
                        console.error("Error saving RAG fact:", e);
                    }
                    aiResponse = aiResponse.replace(/\[LEARN_FACT:\s*.*?\]/ig, '').trim();
                }

                // Persist the user question and conversational assistant reply to SQLite
                try {
                    await saveMessage(userId, senderJid, 'user', textMessage);
                    const hasActionTag = /\[(?:POST_TO_SOCIALS|GENERATE_IMAGE|TRIGGER_SOCIAL_CYCLE)/i.test(aiResponse);
                    if (!hasActionTag) {
                        await saveMessage(userId, senderJid, 'assistant', aiResponse);
                    }
                } catch (saveErr) {
                    console.error(`Error saving message history for user ${userId}:`, saveErr);
                }

                return aiResponse;
            } catch (e) {
                lastError = e;
                console.warn(`[Failover Engine] Key ${slotLabel} with model '${modelName}' failed for user ${userId}:`, e?.message || e);
                // If authentication error (401/403), stop trying models on this key and move to next key
                if (e?.statusCode === 401 || e?.statusCode === 403) {
                    break;
                }
            }
        }

        if (i < configuredKeys.length - 1) {
            console.log(`[Failover Engine] Seamlessly switching to next fallback API key...`);
        }
    }

    console.error(`All ${configuredKeys.length} configured API keys and models failed for user ${userId}:`, lastError);
    return "Sorry, I am having trouble connecting to my neural engine right now. Please try again in a moment.";
}

// Connect a specific user to WhatsApp with robust error handling, voice listening, and backoff
export async function connectToWhatsApp(userId, phoneNumber = null) {
    const user = await getUserById(userId);
    if (user && user.is_blocked) {
        connectionStatuses.set(userId, 'blocked');
        console.log(`Skipping WhatsApp socket connection for blocked user ${userId}`);
        return;
    }

    // Cancel any pending reconnect timer for this user
    if (reconnectTimers.has(userId)) {
        clearTimeout(reconnectTimers.get(userId));
        reconnectTimers.delete(userId);
    }

    // Cleanly close and detach any existing active socket for this user
    if (sessions.has(userId)) {
        try {
            const oldSock = sessions.get(userId);
            oldSock.ev.removeAllListeners();
            oldSock.end();
        } catch (e) {}
        sessions.delete(userId);
    }

    const authFolder = `./sessions/user_${userId}_auth`;
    if (!fs.existsSync(authFolder)) {
        fs.mkdirSync(authFolder, { recursive: true });
    }

    const { state, saveCreds } = await useMultiFileAuthState(authFolder);
    
    const sock = makeWASocket({
        auth: state,
        printQRInTerminal: false,
        logger: pino({ level: 'silent' }),
        syncFullHistory: false,
        connectTimeoutMs: 60000,
        defaultQueryTimeoutMs: 60000
    });

    sessions.set(userId, sock);

    // Request Pairing Code if user provided a phone number and is not registered yet
    if (phoneNumber && !sock.authState.creds.registered) {
        const cleanNumber = String(phoneNumber).replace(/\D/g, '');
        if (cleanNumber) {
            setTimeout(async () => {
                try {
                    console.log(`📱 Requesting pairing code for user ${userId} (${cleanNumber})...`);
                    const code = await sock.requestPairingCode(cleanNumber);
                    const formattedCode = code?.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
                    pairingCodes.set(userId, formattedCode);
                    connectionStatuses.set(userId, 'pairing_code');
                    console.log(`🔑 Pairing Code generated for user ${userId}: ${formattedCode}`);
                } catch (codeErr) {
                    console.error(`Pairing code request error for user ${userId}:`, codeErr?.message || codeErr);
                }
            }, 2500);
        }
    }

    sock.ev.on('connection.update', async (update) => {
        // If this socket is no longer the active socket for this user, ignore updates
        if (sessions.get(userId) !== sock) return;

        const { connection, lastDisconnect, qr } = update;
        
        if (qr && !pairingCodes.has(userId)) {
            connectionStatuses.set(userId, 'qr');
            try {
                qrCodes.set(userId, await QRCode.toDataURL(qr));
            } catch (err) {
                console.error("QR Code generation error:", err);
            }
        }
        
        if (connection === 'close') {
            if (sessions.get(userId) === sock) {
                sessions.delete(userId);
            }

            const currentUser = await getUserById(userId);
            if (currentUser && currentUser.is_blocked) {
                connectionStatuses.set(userId, 'blocked');
                qrCodes.delete(userId);
                pairingCodes.delete(userId);
                return;
            }

            connectionStatuses.set(userId, 'disconnected');
            qrCodes.delete(userId);
            pairingCodes.delete(userId);

            const statusCode = lastDisconnect?.error?.output?.statusCode;
            const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

            console.log(`[WhatsApp] Connection closed for user ${userId} (Code: ${statusCode || 'none'}, Reason: ${lastDisconnect?.error?.message || 'unknown'}).`);

            if (shouldReconnect) {
                const attempts = reconnectAttempts.get(userId) || 0;
                const delay = Math.min(2000 * Math.pow(1.5, attempts), 15000); // Exponential backoff capped at 15s
                reconnectAttempts.set(userId, attempts + 1);

                console.log(`Reconnecting user ${userId} in ${Math.round(delay / 1000)}s (Attempt #${attempts + 1})...`);
                
                if (reconnectTimers.has(userId)) {
                    clearTimeout(reconnectTimers.get(userId));
                }
                const timerId = setTimeout(() => {
                    reconnectTimers.delete(userId);
                    connectToWhatsApp(userId);
                }, delay);
                reconnectTimers.set(userId, timerId);
            } else {
                reconnectAttempts.delete(userId);
                console.log(`User ${userId} logged out or session invalidated.`);
                if (fs.existsSync(authFolder)) {
                    try {
                        fs.rmSync(authFolder, { recursive: true, force: true });
                    } catch (e) {}
                }
            }
        } else if (connection === 'open') {
            connectionStatuses.set(userId, 'connected');
            qrCodes.delete(userId);
            pairingCodes.delete(userId);
            reconnectAttempts.delete(userId);
            if (reconnectTimers.has(userId)) {
                clearTimeout(reconnectTimers.get(userId));
                reconnectTimers.delete(userId);
            }
            console.log(`✅ User ${userId} connected to WhatsApp!`);
        }
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('messages.upsert', async (m) => {
        if (m.type !== 'notify' || !Array.isArray(m.messages)) return;

        for (const msg of m.messages) {
            if (!msg || !msg.message || msg.key?.fromMe) continue;

            const senderJid = msg.key.remoteJid;
            if (!senderJid || senderJid.endsWith('@g.us')) continue; // Ignore group messages and invalid JIDs
        
        console.log(`[DEBUG] Incoming msg from ${senderJid}: participant=${msg.key.participant || 'none'}, pushName=${msg.pushName || 'none'}`);

        let incomingText = extractTextMessage(msg.message);
        let isVoiceInput = false;

        let userAttachedMediaBuffer = null;
        let userAttachedMediaMime = null;

        // Document & Image OCR Scanning with Mistral OCR
        if (hasDocumentOrImageMessage(msg.message)) {
            const currentUser = await getUserById(userId);
            const userKeys = [currentUser?.api_key, currentUser?.api_key_2, currentUser?.api_key_3, process.env.MISTRAL_API_KEY]
                .map(k => (k || '').trim())
                .filter(Boolean);

            try {
                try { await sock.sendPresenceUpdate('composing', senderJid); } catch(e) {}
                const mediaMime = getDocumentOrImageMimetype(msg.message);
                console.log(`📄 Receiving media (${mediaMime}) from ${senderJid}...`);

                const mediaBuffer = await downloadMediaMessage(
                    msg,
                    'buffer',
                    {},
                    { logger: pino({ level: 'silent' }) }
                );

                if (mediaBuffer) {
                    userAttachedMediaBuffer = mediaBuffer;
                    userAttachedMediaMime = mediaMime;

                    if (userKeys.length > 0) {
                        const ocrText = await performMistralOcr(userKeys, mediaBuffer, mediaMime);
                        const userCaption = incomingText ? `User Question/Caption: ${incomingText}` : `[User attached this image/file directly from their device]`;
                        const ocrHeader = ocrText ? `[Mistral OCR Document/Image Scan Result]:\n"""\n${ocrText}\n"""\n\n` : `[User attached this image/file directly from their device]\n\n`;
                        incomingText = `${ocrHeader}${userCaption}`;
                    } else if (!incomingText) {
                        incomingText = `[User attached this image/file directly from their device]`;
                    }
                }
            } catch (ocrProcessErr) {
                console.error("Mistral OCR processing error:", ocrProcessErr);
            }
        }

        // Voice Message / Audio Transcription Handling with Failover Keys
        if (!incomingText && hasAudioMessage(msg.message)) {
            isVoiceInput = true;
            const currentUser = await getUserById(userId);
            const userKeys = [currentUser?.api_key, currentUser?.api_key_2, currentUser?.api_key_3, process.env.MISTRAL_API_KEY]
                .map(k => (k || '').trim())
                .filter(Boolean);

            if (userKeys.length > 0) {
                try {
                    await sock.sendPresenceUpdate('recording', senderJid);
                    console.log(`🎤 Receiving voice note from ${senderJid} for user ${userId}. Transcribing via Mistral...`);
                    
                    const audioBuffer = await downloadMediaMessage(
                        msg,
                        'buffer',
                        {},
                        { logger: pino({ level: 'silent' }) }
                    );

                    if (audioBuffer) {
                        const transcribed = await transcribeAudioWithMistral(userKeys, audioBuffer);
                        if (transcribed) {
                            console.log(`🗣️ Transcribed Voice Message: "${transcribed}"`);
                            incomingText = transcribed;
                        }
                    }
                } catch (audioErr) {
                    console.error("Audio processing/transcription error:", audioErr);
                }
            }
        }

        if (!incomingText || !incomingText.trim()) continue;

        const queueKey = `${userId}_${senderJid}`;

        // Enqueue task to prevent concurrency race conditions
        enqueueContactTask(queueKey, async () => {
            // Check if agent is blocked
            const currentUser = await getUserById(userId);
            if (currentUser && currentUser.is_blocked) {
                console.log(`Ignoring message for blocked user ${userId}`);
                return;
            }

            try {
                if (isVoiceInput) {
                    await sock.sendPresenceUpdate('recording', senderJid);
                } else {
                    await sock.sendPresenceUpdate('composing', senderJid);
                }

                const rawAiResponse = await generateResponseForUser(userId, senderJid, incomingText.trim());

                // Check if AI requested image generation or social media posting
                const socialTagMatch = rawAiResponse.match(/\[POST_TO_SOCIALS:\s*([^|\]]+)(?:\|\s*([^\]]+))?\]/i);
                let socialImagePrompt = null;
                let socialCaption = null;
                if (socialTagMatch) {
                    if (socialTagMatch[2]) {
                        socialImagePrompt = socialTagMatch[1].trim();
                        socialCaption = socialTagMatch[2].trim();
                    } else {
                        socialCaption = socialTagMatch[1].trim();
                    }
                }

                const imageTagMatch = rawAiResponse.match(/\[GENERATE_IMAGE:\s*([^\]]+)\]/i);
                let imagePrompt = imageTagMatch ? imageTagMatch[1].trim() : null;

                const triggerCycleMatch = rawAiResponse.match(/\[TRIGGER_SOCIAL_CYCLE\]/i);

                // Autonomous Cron / Scheduling Engine Tags
                const scheduleMatch = rawAiResponse.match(/\[SCHEDULE_JOB:\s*([^|\]]+?)\s*\|\s*([^|\]]+?)\s*\|\s*([^|\]]+?)(?:\s*\|\s*([^\]]+?))?\]/i);
                const listJobsMatch = rawAiResponse.match(/\[LIST_SCHEDULED_JOBS\]/i);
                const deleteJobMatch = rawAiResponse.match(/\[DELETE_SCHEDULED_JOB:\s*#?(\d+)\]/i);

                const cleanAiResponse = rawAiResponse
                    .replace(/\[POST_TO_SOCIALS:\s*([^|\]]+)(?:\|\s*([^\]]+))?\]/gi, '')
                    .replace(/\[GENERATE_IMAGE:\s*([^\]]+)\]/gi, '')
                    .replace(/\[TRIGGER_SOCIAL_CYCLE\]/gi, '')
                    .replace(/\[SCHEDULE_JOB:\s*([^|\]]+?)\s*\|\s*([^|\]]+?)\s*\|\s*([^|\]]+?)(?:\s*\|\s*([^\]]+?))?\]/gi, '')
                    .replace(/\[LIST_SCHEDULED_JOBS\]/gi, '')
                    .replace(/\[DELETE_SCHEDULED_JOB:\s*#?(\d+)\]/gi, '')
                    .trim();

                // 1. Handle Schedule Job Tag
                if (scheduleMatch) {
                    const rawTime = scheduleMatch[1].trim();
                    const actionType = scheduleMatch[2].trim().toLowerCase();
                    const payload = scheduleMatch[3].trim();
                    const description = scheduleMatch[4] ? scheduleMatch[4].trim() : `${actionType.toUpperCase()}: ${payload.substring(0, 35)}`;

                    const parsedSchedule = parseScheduleTimeString(rawTime);
                    if (parsedSchedule) {
                        const jobId = await createScheduledJob(userId, {
                            recipientJid: senderJid,
                            scheduleType: parsedSchedule.type,
                            cronExpression: parsedSchedule.cronExpression || null,
                            executeAt: parsedSchedule.executeAt || null,
                            actionType: actionType,
                            payload: payload,
                            description: description
                        });

                        const nextRunFormatted = getNextRunTimeFormatted(parsedSchedule.type, parsedSchedule.cronExpression, parsedSchedule.executeAt);
                        const scheduleTypeLabel = parsedSchedule.type === 'cron' ? `🔄 Recurring (${parsedSchedule.cronExpression})` : `⏱️ One-Time`;

                        const baseReply = cleanAiResponse ? `${cleanAiResponse}\n\n` : '';
                        const confirmationMsg = `${baseReply}✅ *Scheduled Task Created Successfully!*\n\n📌 *Task ID:* #${jobId}\n📝 *Description:* ${description}\n⏰ *Schedule:* ${scheduleTypeLabel}\n⏳ *Next Trigger:* ${nextRunFormatted}\n🎯 *Action:* ${actionType}\n\nI will execute this task automatically at the scheduled time!`;
                        
                        await sock.sendMessage(senderJid, { text: confirmationMsg });
                        try { await saveMessage(userId, senderJid, 'assistant', confirmationMsg); } catch(e) {}
                        return;
                    } else {
                        const errMsg = `⚠️ I understood your task, but could not parse the schedule time "${rawTime}". You can specify times like "every day at 9pm", "every Monday at 8am", or "in 15 minutes".`;
                        await sock.sendMessage(senderJid, { text: errMsg });
                        return;
                    }
                }

                // 2. Handle List Scheduled Jobs Tag
                if (listJobsMatch) {
                    const activeJobs = await getScheduledJobs(userId, senderJid, true);
                    if (!activeJobs || activeJobs.length === 0) {
                        const emptyMsg = `📋 *Active Scheduled Tasks*\n\nYou currently have no scheduled tasks or reminders active.\n\nYou can set one anytime by saying:\n- *"Remind me every day at 9 PM to take medicine"*\n- *"Send a quote every Monday at 8 AM"*\n- *"Post an update daily at 10 AM"*\n- *"Remind me in 30 minutes to check the oven"*`;
                        await sock.sendMessage(senderJid, { text: emptyMsg });
                        try { await saveMessage(userId, senderJid, 'assistant', emptyMsg); } catch(e) {}
                        return;
                    }

                    let listText = `📋 *Your Active Scheduled Tasks (${activeJobs.length})*\n\n`;
                    for (const job of activeJobs) {
                        const nextRun = getNextRunTimeFormatted(job.schedule_type, job.cron_expression, job.execute_at);
                        const scheduleLabel = job.schedule_type === 'cron' ? `🔄 ${job.cron_expression}` : `⏱️ Once`;
                        listText += `🔹 *#${job.id}* — *${job.description}*\n   ⏰ *Schedule:* ${scheduleLabel}\n   ⏳ *Next Run:* ${nextRun}\n   🎯 *Action:* ${job.action_type}\n\n`;
                    }
                    listText += `💡 *Tip:* To cancel any task, just tell me: *"Cancel task #[ID]"*`;

                    await sock.sendMessage(senderJid, { text: listText });
                    try { await saveMessage(userId, senderJid, 'assistant', listText); } catch(e) {}
                    return;
                }

                // 3. Handle Delete Scheduled Job Tag
                if (deleteJobMatch) {
                    const jobId = parseInt(deleteJobMatch[1]);
                    const deleted = await deleteScheduledJob(userId, jobId, senderJid);
                    let replyText = deleted 
                        ? `🗑️ *Scheduled Task Cancelled*\n\nTask *#${jobId}* has been successfully removed from your schedule.`
                        : `⚠️ Task *#${jobId}* was not found or was already cancelled.`;

                    await sock.sendMessage(senderJid, { text: replyText });
                    try { await saveMessage(userId, senderJid, 'assistant', replyText); } catch(e) {}
                    return;
                }

                // If autonomous cycle was triggered
                if (triggerCycleMatch) {
                    let isAuthorized = false;
                    if (currentUser.designated_social_number && currentUser.designated_social_number.trim() !== '') {
                        const senderNumber = senderJid.split('@')[0];
                        const designatedNumber = currentUser.designated_social_number.trim();
                        if (senderNumber === designatedNumber || senderNumber.endsWith(designatedNumber)) {
                            isAuthorized = true;
                        }
                    }

                    if (!isAuthorized) {
                        console.log(`Blocked unauthorized autonomous cycle trigger from ${senderJid}`);
                        await sock.sendMessage(senderJid, {
                            text: `⚠️ Access Denied: You are not authorized. Please configure your Authorized ID in the dashboard.\n\nYour ID is: *${senderJid.split('@')[0]}*`
                        });
                        return;
                    }

                    console.log(`🧠 Autonomous Social Cycle manually triggered by ${senderJid}...`);
                    await sock.sendMessage(senderJid, { text: "🧠 Initializing autonomous social media cycle... I am analyzing recent engagement data and generating a new post now." });
                    
                    // Fire and forget autonomous generator
                    processClientAutoPosting(currentUser, true).catch(err => {
                        console.error("Autonomous posting failed:", err);
                    });
                    
                    // We can still send the cleanAiResponse if there's any conversational text
                    if (cleanAiResponse) {
                        await sock.sendMessage(senderJid, { text: cleanAiResponse });
                        try { await saveMessage(userId, senderJid, 'assistant', cleanAiResponse); } catch(e) {}
                    } else {
                        try { await saveMessage(userId, senderJid, 'assistant', "[Triggered Autonomous Social Cycle]"); } catch(e) {}
                    }
                    return;
                }

                // If social media posting was requested
                if (socialCaption) {
                    let isAuthorized = false;
                    if (currentUser.designated_social_number && currentUser.designated_social_number.trim() !== '') {
                        const senderNumber = senderJid.split('@')[0];
                        const designatedNumber = currentUser.designated_social_number.trim();
                        if (senderNumber === designatedNumber || senderNumber.endsWith(designatedNumber)) {
                            isAuthorized = true;
                        }
                    }

                    if (!isAuthorized) {
                        console.log(`Blocked unauthorized social post from ${senderJid}`);
                        await sock.sendMessage(senderJid, {
                            text: `⚠️ Access Denied: You are not authorized. Please configure your Authorized ID in the dashboard.\n\nYour ID is: *${senderJid.split('@')[0]}*`
                        });
                        return;
                    }

                    try { await sock.sendPresenceUpdate('composing', senderJid); } catch(e) {}
                    
                    let finalMediaBuffer = null;
                    let finalMediaUrl = null;

                    // If user uploaded their own image/file in WhatsApp chat, prioritize and post their file
                    if (userAttachedMediaBuffer) {
                        console.log(`📎 User provided their own image/file in WhatsApp chat. Uploading to cloud for social post...`);
                        finalMediaBuffer = userAttachedMediaBuffer;
                        finalMediaUrl = await uploadMediaBufferToCloud(userAttachedMediaBuffer, userAttachedMediaMime || 'image/jpeg');
                        if (finalMediaUrl) {
                            console.log(`✅ User uploaded media ready for social posting: ${finalMediaUrl}`);
                        } else {
                            console.warn("Cloud upload failed for user media, falling back to AI image generation...");
                        }
                    }

                    // If no user media or cloud upload failed, generate AI image via Gemini/FLUX
                    if (!finalMediaUrl) {
                        let effectiveImagePrompt = socialImagePrompt;
                        if (!effectiveImagePrompt || !effectiveImagePrompt.trim()) {
                            effectiveImagePrompt = `High-resolution, professional, aesthetic illustration representing: ${socialCaption.substring(0, 120)}`;
                        }
                        if (currentUser.image_instructions && currentUser.image_instructions.trim()) {
                            effectiveImagePrompt = `${effectiveImagePrompt}. Visual aesthetic & style guidelines: ${currentUser.image_instructions.trim()}`;
                        }

                        const imageResult = await generateImageWithGemini([currentUser.gemini_api_key, currentUser.gemini_api_key_2], effectiveImagePrompt);
                        finalMediaBuffer = imageResult?.buffer;
                        finalMediaUrl = (imageResult?.url && !imageResult.url.startsWith('data:')) ? imageResult.url : null;
                    }

                    console.log(`📸 Social post requested. Posting to social media via Zernio...`);
                    
                    let zernioError = null;
                    if (currentUser.zernio_api_key) {
                        try {
                            const mediaUrls = finalMediaUrl ? [finalMediaUrl] : [];
                            await postToZernio(currentUser.zernio_api_key, socialCaption, mediaUrls);
                            console.log("✅ Successfully posted to Zernio.");
                        } catch (e) {
                            zernioError = e.message;
                            console.error("Zernio post failed:", e);
                        }
                    } else {
                        zernioError = "Zernio API key not configured for this user.";
                    }

                    let finalCaption;
                    if (zernioError) {
                        finalCaption = `⚠️ Failed to post to social media:\n${zernioError}`;
                    } else {
                        let baseAiMsg = cleanAiResponse;
                        if (!baseAiMsg) {
                            baseAiMsg = userAttachedMediaBuffer ? `✨ Posted your attached image to your socials!` : (socialImagePrompt ? `✨ Generated image for: "${socialImagePrompt}"` : `✨ Posted to your socials.`);
                        }
                        finalCaption = baseAiMsg + `\n\n✅ Successfully posted to your social media accounts!`;
                    }

                    if (finalMediaBuffer) {
                        await sock.sendMessage(senderJid, {
                            image: finalMediaBuffer,
                            caption: finalCaption
                        });
                    } else {
                        await sock.sendMessage(senderJid, {
                            text: finalCaption
                        });
                    }

                    try {
                        const dbContextMsg = userAttachedMediaBuffer ? `[Social Post (User File)] ${finalCaption}` : `[Social Post: ${socialImagePrompt || 'Auto-generated'}] ${finalCaption}`;
                        await saveMessage(userId, senderJid, 'assistant', dbContextMsg);
                    } catch (saveErr) {}
                    return;
                }
                // If only image was requested, generate and send image
                else if (imagePrompt) {
                    await sock.sendPresenceUpdate('composing', senderJid);
                    const imageResult = await generateImageWithGemini([currentUser.gemini_api_key, currentUser.gemini_api_key_2], imagePrompt);

                    if (imageResult?.buffer) {
                        console.log(`📸 Sending generated image to ${senderJid}...`);
                        await sock.sendMessage(senderJid, {
                            image: imageResult.buffer,
                            caption: cleanAiResponse || `✨ Generated image for: "${imagePrompt}"`
                        });

                        try {
                            await saveMessage(userId, senderJid, 'assistant', `[Generated Image: ${imagePrompt}] ${cleanAiResponse}`);
                        } catch (saveErr) {}
                        return;
                    }
                }

                if (isVoiceInput) {
                    const userKeys = [currentUser?.api_key, currentUser?.api_key_2, currentUser?.api_key_3, process.env.MISTRAL_API_KEY]
                        .map(k => (k || '').trim())
                        .filter(Boolean);

                    const voiceBuffer = await synthesizeSpeechWithMistral(userKeys, cleanAiResponse || rawAiResponse, currentUser?.voice || 'en_paul_neutral');
                    try { await sock.sendPresenceUpdate('paused', senderJid); } catch (e) {}

                    if (voiceBuffer) {
                        console.log(`🔊 Sending synthesized voice note response to ${senderJid}...`);
                        await sock.sendMessage(senderJid, {
                            audio: voiceBuffer,
                            mimetype: 'audio/ogg; codecs=opus',
                            ptt: true // WhatsApp Push-to-Talk voice note format
                        });
                    } else {
                        console.warn(`Voice synthesis failed, falling back to text response.`);
                        await sock.sendMessage(senderJid, { text: cleanAiResponse || rawAiResponse });
                    }
                } else {
                    try { await sock.sendPresenceUpdate('paused', senderJid); } catch (e) {}
                    await sock.sendMessage(senderJid, { text: cleanAiResponse || rawAiResponse });
                }
            } catch (sendErr) {
                console.error(`Failed to send WhatsApp reply for user ${userId}:`, sendErr);
            }
        });
        }
    });
}

// Middleware to protect routes
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Missing authentication token.' });

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            console.log("[AUTH ERROR]", err.message);
            return res.status(403).json({ error: 'Session expired or invalid token.' });
        }
        req.user = user;
        next();
    });
};

const requireAdmin = (req, res, next) => {
    if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Administrative privileges required.' });
    next();
};

// API: Auth
app.post('/api/login', async (req, res) => {
    try {
        const username = String(req.body.username || '').trim();
        const password = String(req.body.password || '').trim();

        if (!username || !password) {
            return res.status(400).json({ error: 'Username and password are required.' });
        }

        const user = await getUserByUsername(username);
        if (!user) return res.status(401).json({ error: 'Invalid username or password.' });

        if (user.role !== 'admin' && user.is_blocked) {
            return res.status(403).json({ error: 'This agent account has been suspended by the administrator.' });
        }

        const valid = bcrypt.compareSync(password, user.password);
        if (!valid) return res.status(401).json({ error: 'Invalid username or password.' });

        const token = jwt.sign({ id: user.id, role: user.role, username: user.username }, JWT_SECRET, { expiresIn: '24h' });
        res.json({ token, role: user.role, username: user.username });
    } catch (e) {
        res.status(500).json({ error: 'Internal login error.' });
    }
});

// API: Admin Routes
app.get('/api/admin/users', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const clients = await getAllClients();
        res.json(clients);
    } catch (e) {
        res.status(500).json({ error: 'Failed to retrieve clients.' });
    }
});

app.post('/api/admin/users', authenticateToken, requireAdmin, async (req, res) => {
    const { username, password, apiKey, apiKey2, apiKey3 } = req.body;
    try {
        await createUser(username, password, 'client', apiKey, apiKey2, apiKey3);
        res.json({ success: true });
    } catch (e) {
        res.status(400).json({ error: e.message || 'Failed to create tenant.' });
    }
});

// Admin: Toggle Block/Suspend Agent
app.post('/api/admin/users/:id/block', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        if (isNaN(id) || id <= 0) return res.status(400).json({ error: 'Invalid tenant ID.' });

        const { isBlocked } = req.body;
        const targetUser = await getUserById(id);
        if (!targetUser) return res.status(404).json({ error: 'Tenant not found.' });
        if (targetUser.role === 'admin') return res.status(403).json({ error: 'Cannot block administrator account.' });

        await toggleUserBlock(id, isBlocked);

        if (isBlocked) {
            // Disconnect active socket immediately
            if (sessions.has(id)) {
                try {
                    await sessions.get(id).logout();
                } catch (e) {}
                sessions.delete(id);
            }
            connectionStatuses.set(id, 'blocked');
            qrCodes.delete(id);
        } else {
            connectionStatuses.set(id, 'disconnected');
        }

        res.json({ success: true, isBlocked: isBlocked ? 1 : 0 });
    } catch (e) {
        res.status(400).json({ error: e.message });
    }
});

app.delete('/api/admin/users/:id', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        if (isNaN(id) || id <= 0) return res.status(400).json({ error: 'Invalid tenant ID.' });

        const targetUser = await getUserById(id);
        if (!targetUser) return res.status(404).json({ error: 'Tenant not found.' });
        if (targetUser.role === 'admin') return res.status(403).json({ error: 'Cannot delete administrator account.' });

        await deleteUser(id);
        if (sessions.has(id)) {
            try {
                await sessions.get(id).logout();
            } catch (e) {}
            sessions.delete(id);
        }

        const authFolder = `./sessions/user_${id}_auth`;
        if (fs.existsSync(authFolder)) {
            try {
                fs.rmSync(authFolder, { recursive: true, force: true });
            } catch (e) {}
        }

        res.json({ success: true });
    } catch (e) {
        res.status(400).json({ error: e.message });
    }
});

app.post('/api/admin/change-password', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const { newPassword } = req.body;
        if (!newPassword || String(newPassword).trim().length < 3) {
            return res.status(400).json({ error: 'Password must be at least 3 characters long.' });
        }
        await updatePassword(req.user.id, newPassword);
        res.json({ success: true });
    } catch (e) {
        res.status(400).json({ error: e.message });
    }
});

// API: Client Routes (Supporting 3 API Key Slots)
app.get('/api/status', authenticateToken, async (req, res) => {
    try {
        const user = await getUserById(req.user.id);
        if (user && user.is_blocked) {
            return res.json({
                status: 'blocked',
                qrCode: null
            });
        }

        res.json({
            status: connectionStatuses.get(req.user.id) || 'disconnected',
            qrCode: qrCodes.get(req.user.id) || null,
            pairingCode: pairingCodes.get(req.user.id) || null
        });
    } catch (e) {
        res.status(500).json({ error: 'Failed to retrieve connection status.' });
    }
});

app.get('/api/config', authenticateToken, async (req, res) => {
    try {
        const user = await getUserById(req.user.id);
        if (!user) return res.status(404).json({ error: 'User not found.' });
        if (user.is_blocked) {
            return res.status(403).json({ error: 'Agent account is suspended.' });
        }

        const isClient = user.role !== 'admin';
        const MASKED = '••••••••••••••••••••••••';

        res.json({
            instructions: user.instructions || '',
            voice: user.voice || 'en_paul_neutral',
            hasApiKey1: !!(user.api_key && user.api_key.trim()),
            hasApiKey2: !!(user.api_key_2 && user.api_key_2.trim()),
            hasApiKey3: !!(user.api_key_3 && user.api_key_3.trim()),
            hasGeminiApiKey1: !!(user.gemini_api_key && user.gemini_api_key.trim()),
            hasGeminiApiKey2: !!(user.gemini_api_key_2 && user.gemini_api_key_2.trim()),
            hasZernioApiKey: !!(user.zernio_api_key && user.zernio_api_key.trim()),
            apiKey: isClient ? (user.api_key ? MASKED : '') : (user.api_key || ''),
            apiKey2: isClient ? (user.api_key_2 ? MASKED : '') : (user.api_key_2 || ''),
            apiKey3: isClient ? (user.api_key_3 ? MASKED : '') : (user.api_key_3 || ''),
            geminiApiKey: isClient ? (user.gemini_api_key ? MASKED : '') : (user.gemini_api_key || ''),
            geminiApiKey2: isClient ? (user.gemini_api_key_2 ? MASKED : '') : (user.gemini_api_key_2 || ''),
            zernioApiKey: isClient ? (user.zernio_api_key ? MASKED : '') : (user.zernio_api_key || ''),
            designatedSocialNumber: user.designated_social_number || '',
            socialPostingInstructions: user.social_posting_instructions || '',
            imageInstructions: user.image_instructions || '',
            lastBrainPostTime: user.last_brain_post_time || null
        });
    } catch (e) {
        res.status(500).json({ error: 'Failed to load configuration.' });
    }
});

app.post('/api/config', (req, res, next) => {
    console.log("[DEBUG] INCOMING /api/config REQUEST");
    next();
}, authenticateToken, async (req, res) => {
    try {
        const user = await getUserById(req.user.id);
        if (!user) return res.status(404).json({ error: 'User not found.' });
        if (user.is_blocked) {
            return res.status(403).json({ error: 'Agent account is suspended.' });
        }
        const { instructions, apiKey, apiKey2, apiKey3, voice, zernioApiKey, geminiApiKey, geminiApiKey2, designatedSocialNumber, socialPostingInstructions, imageInstructions } = req.body;
        console.log("[DEBUG] API CONFIG SAVE:", req.body);
        await updateClientConfig(req.user.id, instructions, apiKey, apiKey2, apiKey3, voice, zernioApiKey, geminiApiKey, geminiApiKey2, designatedSocialNumber, socialPostingInstructions, imageInstructions);
        res.json({ success: true });
    } catch (e) {
        res.status(400).json({ error: e.message });
    }
});

app.post('/api/social/run-cycle', authenticateToken, async (req, res) => {
    try {
        const user = await getUserById(req.user.id);
        if (!user) return res.status(404).json({ error: 'User not found.' });
        if (user.is_blocked) return res.status(403).json({ error: 'Account suspended.' });

        const { runSocialBrainCycle } = await import('./socialBrain.js');
        runSocialBrainCycle().catch(err => console.error("Manual social cycle error:", err));
        res.json({ success: true, message: 'Social automation cycle triggered in background.' });
    } catch (e) {
        res.status(500).json({ error: e.message || 'Failed to trigger social cycle.' });
    }
});

app.post('/api/voice/preview', authenticateToken, async (req, res) => {
    try {
        const user = await getUserById(req.user.id);
        if (!user) return res.status(404).json({ error: 'User not found.' });
        if (user.is_blocked) return res.status(403).json({ error: 'Account suspended.' });

        const { voice } = req.body;
        const voiceSlug = voice || 'en_paul_neutral';

        // In-memory cache check
        if (global.voiceSampleCache && global.voiceSampleCache.has(voiceSlug)) {
            return res.json({ audioData: global.voiceSampleCache.get(voiceSlug) });
        }

        const userKeys = [user.api_key, user.api_key_2, user.api_key_3]
            .map(k => (k || '').trim())
            .filter(Boolean);

        if (!userKeys.length) {
            return res.status(400).json({ error: 'No active Mistral API key configured. Please add a valid API key in the AI Instructions tab before previewing voices.' });
        }

        const sampleText = "Hello! I am your AI assistant on WhatsApp. How can I help you today?";

        for (let i = 0; i < userKeys.length; i++) {
            try {
                const client = new Mistral({ apiKey: userKeys[i] });
                const response = await client.audio.speech.complete({
                    model: 'voxtral-mini-tts-2603',
                    input: sampleText,
                    voice: voiceSlug,
                    responseFormat: 'mp3'
                });

                if (response?.audioData) {
                    if (!global.voiceSampleCache) global.voiceSampleCache = new Map();
                    global.voiceSampleCache.set(voiceSlug, response.audioData);
                    return res.json({ audioData: response.audioData });
                }
            } catch (err) {
                console.warn(`Voice preview failed on key slot ${i + 1}:`, err?.message || err);
            }
        }

        return res.status(422).json({ error: 'Voice synthesis failed. Your API key(s) may be expired or invalid. Please verify your Mistral API keys.' });
    } catch (e) {
        res.status(500).json({ error: e.message || 'Voice preview failed.' });
    }
});

app.post('/api/chat', authenticateToken, async (req, res) => {
    try {
        const user = await getUserById(req.user.id);
        if (!user) return res.status(404).json({ error: 'User not found.' });
        if (user.is_blocked) return res.status(403).json({ error: 'Account suspended.' });

        const { message } = req.body;
        if (!message || !message.trim()) {
            return res.status(400).json({ error: 'Message cannot be empty.' });
        }

        const rawResponse = await generateResponseForUser(req.user.id, `sim_${req.user.id}`, message.trim());
        
        // Check for image generation or social media tags
        const imageTagMatch = rawResponse.match(/\[GENERATE_IMAGE:\s*([^\]]+)\]/i);
        const socialTagMatch = rawResponse.match(/\[POST_TO_SOCIALS:\s*([^|\]]+)(?:\|\s*([^\]]+))?\]/i);
        
        let imageUrl = null;
        let imagePrompt = null;
        let cleanResponse = rawResponse;

        if (imageTagMatch) {
            imagePrompt = imageTagMatch[1].trim();
            cleanResponse = cleanResponse.replace(/\[GENERATE_IMAGE:\s*([^\]]+)\]/gi, '').trim();
            const imageResult = await generateImageWithGemini([user.gemini_api_key, user.gemini_api_key_2], imagePrompt);
            if (imageResult?.url || imageResult?.dataUrl) {
                imageUrl = imageResult.dataUrl || imageResult.url;
            }
        }

        if (socialTagMatch) {
            const socialImagePrompt = socialTagMatch[2] ? socialTagMatch[1].trim() : null;
            cleanResponse = cleanResponse.replace(/\[POST_TO_SOCIALS:\s*([^|\]]+)(?:\|\s*([^\]]+))?\]/gi, '').trim();
            cleanResponse += '\n\n[Social Media Post Requested]';
            if (socialImagePrompt && !imageUrl) {
                const imageResult = await generateImageWithGemini([user.gemini_api_key, user.gemini_api_key_2], socialImagePrompt);
                if (imageResult?.url || imageResult?.dataUrl) {
                    imageUrl = imageResult.dataUrl || imageResult.url;
                }
            }
        }

        res.json({ 
            reply: cleanResponse || (imageUrl ? `✨ Generated image for: "${imagePrompt || 'Social Post'}"` : rawResponse),
            imageUrl
        });
    } catch (e) {
        console.error("Chat simulator error:", e);
        res.status(500).json({ error: 'Inference pipeline failure.' });
    }
});

// DELETE /api/chat/history - Clear simulator conversation memory for this tenant
app.delete('/api/chat/history', authenticateToken, async (req, res) => {
    try {
        const cleared = await clearSimulatorHistory(req.user.id);
        res.json({ success: true, messagesCleared: cleared });
    } catch (e) {
        res.status(500).json({ error: e.message || 'Failed to clear chat history.' });
    }
});

app.post('/api/start', authenticateToken, async (req, res) => {
    try {
        const user = await getUserById(req.user.id);
        if (!user) return res.status(404).json({ error: 'User not found.' });
        if (user.is_blocked) {
            return res.status(403).json({ error: 'Agent account is suspended.' });
        }

        const { phoneNumber } = req.body || {};

        // If session exists or new pairing requested, cleanly reset current in-memory connection
        if (sessions.has(req.user.id)) {
            try {
                await sessions.get(req.user.id).logout();
            } catch (e) {}
            sessions.delete(req.user.id);
        }

        qrCodes.delete(req.user.id);
        pairingCodes.delete(req.user.id);
        connectionStatuses.set(req.user.id, 'connecting');

        connectToWhatsApp(req.user.id, phoneNumber);

        res.json({ success: true });
    } catch (e) {
        console.error("Failed to initialize WhatsApp session:", e);
        res.status(500).json({ error: 'Failed to initialize session.' });
    }
});

app.post('/api/logout', authenticateToken, async (req, res) => {
    try {
        if (sessions.has(req.user.id)) {
            try {
                await sessions.get(req.user.id).logout();
            } catch (e) {}
            sessions.delete(req.user.id);
            qrCodes.delete(req.user.id);
            pairingCodes.delete(req.user.id);
            connectionStatuses.set(req.user.id, 'disconnected');
        }
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: 'Failed to terminate session.' });
    }
});

// ============================================================================
// CRON & SCHEDULED JOBS REST APIS
// ============================================================================

// GET /api/cron/jobs - List scheduled jobs for the current user
app.get('/api/cron/jobs', authenticateToken, async (req, res) => {
    try {
        const jobs = await getScheduledJobs(req.user.id, null, false);
        const formatted = jobs.map(j => ({
            ...j,
            nextRunFormatted: getNextRunTimeFormatted(j.schedule_type, j.cron_expression, j.execute_at, j.is_active)
        }));
        res.json({ jobs: formatted });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/cron/jobs - Create a scheduled job
app.post('/api/cron/jobs', authenticateToken, async (req, res) => {
    try {
        const { recipientJid, scheduleType, cronExpression, executeAt, scheduleString, actionType, payload, description } = req.body;
        
        let finalScheduleType = scheduleType || 'cron';
        let finalCronExpression = cronExpression;
        let finalExecuteAt = executeAt;

        if (scheduleString) {
            const parsed = parseScheduleTimeString(scheduleString);
            if (parsed) {
                finalScheduleType = parsed.type;
                finalCronExpression = parsed.cronExpression || null;
                finalExecuteAt = parsed.executeAt || null;
            }
        }

        const jobId = await createScheduledJob(req.user.id, {
            recipientJid: recipientJid || `user_${req.user.id}`,
            scheduleType: finalScheduleType,
            cronExpression: finalCronExpression,
            executeAt: finalExecuteAt,
            actionType: actionType || 'reminder',
            payload: payload || '',
            description: description || 'Scheduled Task'
        });

        res.status(201).json({ 
            success: true,
            jobId: jobId,
            id: jobId, 
            message: 'Scheduled job created successfully.',
            nextRun: getNextRunTimeFormatted(finalScheduleType, finalCronExpression, finalExecuteAt)
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/cron/jobs/:id - Delete a scheduled job
app.delete('/api/cron/jobs/:id', authenticateToken, async (req, res) => {
    try {
        const deleted = await deleteScheduledJob(req.user.id, req.params.id);
        res.json({ success: deleted });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/cron/jobs/:id/run - Immediately trigger a scheduled job on demand
app.post('/api/cron/jobs/:id/run', authenticateToken, async (req, res) => {
    try {
        const result = await triggerJobManually(req.user.id, req.params.id, sessions);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Static file serving for the compiled React frontend
const __dirname = path.dirname(fileURLToPath(import.meta.url));
app.use(express.static(path.join(__dirname, 'frontend/dist')));

// Catch-all route to let React handle client-side routing (must be placed after all /api routes)
app.use((req, res) => {
    res.sendFile(path.join(__dirname, 'frontend/dist/index.html'));
});

// Clean shutdown handler
process.on('SIGINT', () => {
    console.log("Gracefully terminating active sessions and database connections...");
    closeAllDatabases();
    process.exit(0);
});

process.on('SIGTERM', () => {
    console.log("Gracefully terminating active sessions and database connections...");
    closeAllDatabases();
    process.exit(0);
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
    console.log(`SaaS Server running on http://localhost:${PORT}`);
});
