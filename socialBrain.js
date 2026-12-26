import dns from 'dns';
try {
    dns.setDefaultResultOrder('ipv4first');
    dns.setServers(['192.168.100.1', '1.1.1.1', '8.8.8.8']);
} catch(e) {}

import { Mistral } from '@mistralai/mistralai';
import { getAllClients, hasRepliedToComment, markCommentReplied, updateLastBrainPostTime, getFacts } from './db.js';
import { generateImageWithGemini } from './index.js';
import { postToZernio } from './zernio.js';

// Helper to fetch Mistral client
function getMistralClient(clientObj) {
    const keys = [clientObj.api_key, clientObj.api_key_2, clientObj.api_key_3].filter(k => k && k.trim());
    if (keys.length === 0) return null;
    return new Mistral({ apiKey: keys[0] });
}

async function fetchZernioHistory(apiKey) {
    try {
        const res = await fetch("https://zernio.com/api/v1/posts", {
            headers: { "Authorization": `Bearer ${apiKey}` }
        });
        if (!res.ok) return [];
        const data = await res.json();
        return Array.isArray(data) ? data : (data.posts || data.data || []);
    } catch (e) {
        console.error("Error fetching Zernio history:", e);
        return [];
    }
}

async function fetchZernioComments(apiKey, postId) {
    try {
        const res = await fetch(`https://zernio.com/api/v1/posts/${postId}/comments`, {
            headers: { "Authorization": `Bearer ${apiKey}` }
        });
        if (!res.ok) return [];
        const data = await res.json();
        return Array.isArray(data) ? data : (data.comments || data.data || []);
    } catch (e) {
        console.error(`Error fetching comments for post ${postId}:`, e);
        return [];
    }
}

async function postZernioCommentReply(apiKey, postId, text) {
    try {
        const res = await fetch(`https://zernio.com/api/v1/posts/${postId}/comments`, {
            method: 'POST',
            headers: {
                "Authorization": `Bearer ${apiKey}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                comment: text
            })
        });
        return res.ok;
    } catch (e) {
        console.error("Error posting comment reply:", e);
        return false;
    }
}

async function processClientCommentReplies(client) {
    const mistral = getMistralClient(client);
    if (!mistral || !client.zernio_api_key) return;

    const history = await fetchZernioHistory(client.zernio_api_key);
    // Take the 10 most recent posts
    const recentPosts = history.slice(0, 10);

    for (const post of recentPosts) {
        if (!post.id) continue;
        const comments = await fetchZernioComments(client.zernio_api_key, post.id);
        
        for (const comment of comments) {
            if (!comment.id || !comment.comment) continue;
            
            // Skip if we already replied
            const alreadyReplied = await hasRepliedToComment(client.id, comment.id);
            if (alreadyReplied) continue;

            console.log(`[Social Brain] Generating reply for comment ID ${comment.id} on tenant ${client.id}`);
            
            try {
                const prompt = `You are the social media manager for our brand. Below are your instructions:\n${client.instructions || 'Be polite and helpful.'}\n\nA user commented on our post: "${comment.comment}".\nWrite a brief, polite, and engaging reply to this comment. Output ONLY the reply text, no quotes or intro.`;
                
                const chatRes = await mistral.chat.complete({
                    model: 'mistral-small',
                    messages: [{ role: 'user', content: prompt }]
                });
                
                const replyText = chatRes?.choices?.[0]?.message?.content?.trim();
                if (replyText) {
                    const success = await postZernioCommentReply(client.zernio_api_key, post.id, replyText);
                    if (success) {
                        await markCommentReplied(client.id, comment.id);
                        console.log(`[Social Brain] Replied successfully to comment ${comment.id}`);
                    }
                }
            } catch (err) {
                console.error(`[Social Brain] Error replying to comment ${comment.id}:`, err);
            }
        }
    }
}

export async function processClientAutoPosting(client, bypassCooldown = false) {
    const mistral = getMistralClient(client);
    if (!mistral || !client.zernio_api_key) return;

    // Check 24 hour cooldown
    if (!bypassCooldown) {
        const lastPostStr = client.last_brain_post_time;
        if (lastPostStr) {
            const lastPostTime = new Date(lastPostStr).getTime();
            const now = Date.now();
            const hoursPassed = (now - lastPostTime) / (1000 * 60 * 60);
            if (hoursPassed < 24) {
                return; // Cooldown active
            }
        }
    }

    const history = await fetchZernioHistory(client.zernio_api_key);
    
    // If there's no history, we still want to create the first post
    let analyzedPosts = "No previous posts found. This is the first post!";
    if (history && history.length > 0) {
        analyzedPosts = history.slice(0, 20).map(p => {
            return `Post ID: ${p.id} | Content: ${p.content || p.post || 'Image only'} | Likes: ${p.likeCount || p.likes || 0} | Comments: ${p.commentsCount || p.comments || 0}`;
        }).join('\n');
    }

    console.log(`[Social Brain] Generating optimized post for tenant ${client.id}...`);

    let knownFacts = [];
    try {
        knownFacts = await getFacts(client.id);
    } catch (e) {
        console.error("Error fetching known facts for social brain:", e);
    }
    
    const factsContext = knownFacts.length > 0 ? `\n\n[KNOWN BUSINESS FACTS]\nThe following facts about this user/business have been memorized:\n- ${knownFacts.join('\n- ')}\nUse this context to highly personalize the post to their specific business.` : "";

    try {
        const prompt = `You are a world-class social media strategist and content creator. Below is the performance history of our recent posts:

${analyzedPosts}

Your Instructions and Brand Voice:
${client.instructions || 'Professional and engaging.'}

Specific Automation Posting Strategy:
${client.social_posting_instructions || 'Create a highly engaging post related to our brand based on past performance.'}${factsContext}

${client.image_instructions && client.image_instructions.trim() ? `AI Image Visual Style & Aesthetics Guidelines (Strictly follow this visual theme):\n${client.image_instructions.trim()}\n` : ''}
Task:
Analyze the engagement data (Likes/Comments). Determine the patterns of the most successful posts. Based on this, synthesize a brand new, highly engaging social media post that follows the winning style. 
You must output EXACTLY in this format:
[POST_TO_SOCIALS: <detailed visual description for image generation> | <caption for the social media post>]`;

        const chatRes = await mistral.chat.complete({
            model: 'mistral-small',
            messages: [{ role: 'user', content: prompt }]
        });
        
        const aiResponse = chatRes?.choices?.[0]?.message?.content?.trim();
        if (!aiResponse) return;

        let imagePrompt = null;
        let caption = null;

        const standardMatch = aiResponse.match(/\[POST_TO_SOCIALS:\s*([^|]+?)\s*\|\s*([^\]]+?)\]/is);
        if (standardMatch) {
            imagePrompt = standardMatch[1].trim();
            caption = standardMatch[2].trim();
        } else {
            const splitMatch = aiResponse.match(/\[POST_TO_SOCIALS:\s*([^\]]+?)\](?:\*{0,2}\s*(?:Caption:?)?\*{0,2}\s*([\s\S]+))?/i);
            if (splitMatch) {
                imagePrompt = splitMatch[1].trim();
                caption = splitMatch[2] ? splitMatch[2].replace(/^[*_`\s]+|[*_`\s]+$/g, '').trim() : null;
            }
        }

        if (imagePrompt && caption) {
            console.log(`[Social Brain] Generated new post for tenant ${client.id}. Image: ${imagePrompt.substring(0, 30)}...`);

            // Generate Image
            const imageResult = await generateImageWithGemini([client.gemini_api_key, client.gemini_api_key_2], imagePrompt);
            const imageUrls = imageResult?.url ? [imageResult.url] : [];

            // Post to Socials via Zernio
            await postToZernio(client.zernio_api_key, caption, imageUrls);
            
            // Update last post time
            await updateLastBrainPostTime(client.id, new Date().toISOString());
            console.log(`[Social Brain] Auto-post published successfully for tenant ${client.id}`);
        } else {
            console.log(`[Social Brain] Failed to parse social tag for tenant ${client.id}. Output was: ${aiResponse}`);
        }
    } catch (err) {
        console.error(`[Social Brain] Error auto-posting for tenant ${client.id}:`, err);
    }
}

export async function runSocialBrainCycle() {
    console.log("[Social Brain] Starting cycle...");
    try {
        const clients = await getAllClients();
        for (const client of clients) {
            if (client.is_blocked || !client.zernio_api_key) continue;
            
            // 1. Reply to comments
            await processClientCommentReplies(client);
            
            // 2. Auto-generate new optimized posts
            await processClientAutoPosting(client);
        }
    } catch (e) {
        console.error("[Social Brain] Cycle error:", e);
    }
    console.log("[Social Brain] Cycle complete.");
}

export function startSocialBrainCron() {
    // Run every 15 minutes
    setInterval(runSocialBrainCycle, 15 * 60 * 1000);
    // Execute immediately on boot
    setTimeout(runSocialBrainCycle, 5000);
}
