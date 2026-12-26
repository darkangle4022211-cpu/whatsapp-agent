import dns from 'dns';
try {
    dns.setDefaultResultOrder('ipv4first');
    dns.setServers(['8.8.8.8', '1.1.1.1', '8.8.4.4']);
} catch(e) {}

import { CronExpressionParser } from 'cron-parser';
import { Mistral } from '@mistralai/mistralai';
import { 
    getAllClients, 
    getScheduledJobs, 
    markJobExecuted, 
    saveMessage, 
    getUserById 
} from './db.js';

let cronRunnerInterval = null;
let isRunnerBusy = false;

// Helper: Check if a cron expression is due in the current minute
export function isCronDueNow(cronExpr, lastRunIso) {
    if (!cronExpr || !cronExpr.trim()) return false;
    const now = new Date();
    const currentMinuteStr = now.toISOString().substring(0, 16); // "YYYY-MM-DDTHH:MM"

    // If already executed during this minute, skip
    if (lastRunIso && lastRunIso.substring(0, 16) === currentMinuteStr) {
        return false;
    }

    try {
        // Evaluate if the expression has a tick in the current minute
        const expr = CronExpressionParser.parse(cronExpr.trim(), {
            currentDate: new Date(now.getTime() - 59999)
        });
        const nextTick = expr.next().toDate();
        const diffMs = Math.abs(nextTick.getTime() - now.getTime());
        return diffMs <= 60000;
    } catch (err) {
        console.warn(`[Cron Engine] Invalid cron expression: "${cronExpr}"`, err?.message || err);
        return false;
    }
}

// Helper: Calculate next execution human readable time for a cron or date
export function getNextRunTimeFormatted(scheduleType, cronExpression, executeAt, isActive = 1) {
    try {
        if (scheduleType === 'once' || scheduleType === 'one_time') {
            if (!isActive) return 'Executed (Completed)';
            if (executeAt) {
                const d = new Date(executeAt);
                if (d.getTime() < Date.now()) return 'Executed (Completed)';
                return d.toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });
            }
            return 'One-Time';
        } else if (cronExpression && scheduleType === 'cron') {
            if (!isActive) return 'Paused';
            const expr = CronExpressionParser.parse(cronExpression.trim());
            const next = expr.next().toDate();
            return next.toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });
        }
    } catch (e) {}
    return 'Pending';
}

// Helper: Parse natural language or relative times to ISO date or cron
export function parseScheduleTimeString(scheduleStr) {
    if (!scheduleStr) return null;
    const str = scheduleStr.trim().toLowerCase();

    // Check if it's already a standard 5-part cron expression (e.g. "0 9 * * *")
    const cronParts = str.split(/\s+/);
    if (cronParts.length === 5) {
        try {
            CronExpressionParser.parse(str);
            return { type: 'cron', cronExpression: str };
        } catch (e) {}
    }

    // Relative duration (e.g., "in 15 minutes", "in 2 hours", "in 30 seconds", "in 1 day")
    const relMatch = str.match(/^in\s+(\d+)\s*(min|minute|minutes|hour|hours|sec|seconds|day|days)$/i);
    if (relMatch) {
        const amount = parseInt(relMatch[1]);
        const unit = relMatch[2].toLowerCase();
        let ms = 0;
        if (unit.startsWith('sec')) ms = amount * 1000;
        else if (unit.startsWith('min')) ms = amount * 60 * 1000;
        else if (unit.startsWith('hour')) ms = amount * 60 * 60 * 1000;
        else if (unit.startsWith('day')) ms = amount * 24 * 60 * 60 * 1000;

        const targetDate = new Date(Date.now() + ms);
        return { type: 'once', executeAt: targetDate.toISOString() };
    }

    // Explicit RECURRING Daily patterns (e.g. "every day at 9pm", "daily at 10:30am", "every night at 11pm")
    const recurringDailyMatch = str.match(/^(?:every\s*day|daily|every\s*night|every\s*morning)\s*(?:at\s*)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i) ||
                                str.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)\s*(?:every\s*day|daily)$/i);
    if (recurringDailyMatch) {
        let hour = parseInt(recurringDailyMatch[1]);
        const minute = recurringDailyMatch[2] ? parseInt(recurringDailyMatch[2]) : 0;
        const ampm = recurringDailyMatch[3]?.toLowerCase();

        if (ampm === 'pm' && hour < 12) hour += 12;
        if (ampm === 'am' && hour === 12) hour = 0;

        return { type: 'cron', cronExpression: `${minute} ${hour} * * *` };
    }

    // Explicit RECURRING Weekday patterns (e.g. "every monday at 9am", "every weekday at 10am")
    const weekdayMap = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
    const recurringWeeklyMatch = str.match(/^every\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekday|weekend)\s*(?:at\s*)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
    if (recurringWeeklyMatch) {
        const dayWord = recurringWeeklyMatch[1].toLowerCase();
        let hour = parseInt(recurringWeeklyMatch[2]);
        const minute = recurringWeeklyMatch[3] ? parseInt(recurringWeeklyMatch[3]) : 0;
        const ampm = recurringWeeklyMatch[4]?.toLowerCase();

        if (ampm === 'pm' && hour < 12) hour += 12;
        if (ampm === 'am' && hour === 12) hour = 0;

        let daySpec = '*';
        if (dayWord === 'weekday') daySpec = '1-5';
        else if (dayWord === 'weekend') daySpec = '0,6';
        else if (weekdayMap[dayWord] !== undefined) daySpec = String(weekdayMap[dayWord]);

        return { type: 'cron', cronExpression: `${minute} ${hour} * * ${daySpec}` };
    }

    // Explicit RECURRING Hourly / Interval patterns
    const everyHourMatch = str.match(/^every\s+(\d+)?\s*(hour|hours)$/i);
    if (everyHourMatch) {
        const step = everyHourMatch[1] ? parseInt(everyHourMatch[1]) : 1;
        return { type: 'cron', cronExpression: `0 */${step} * * *` };
    }

    const everyMinMatch = str.match(/^every\s+(\d+)\s*(min|minute|minutes)$/i);
    if (everyMinMatch) {
        const step = parseInt(everyMinMatch[1]);
        return { type: 'cron', cronExpression: `*/${step} * * * *` };
    }

    // ONE-TIME / Specific Time patterns (e.g. "today at 6:55 pm", "at 6:55 pm", "6:55 pm", "tomorrow at 9 am", "tonight at 10 pm")
    const oneTimeMatch = str.match(/^(?:today\s*at|tomorrow\s*at|tonight\s*at|at\s*)?\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i) ||
                         str.match(/^(?:today|tomorrow|tonight)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
    if (oneTimeMatch) {
        let hour = parseInt(oneTimeMatch[1]);
        const minute = oneTimeMatch[2] ? parseInt(oneTimeMatch[2]) : 0;
        const ampm = oneTimeMatch[3]?.toLowerCase();

        if (ampm === 'pm' && hour < 12) hour += 12;
        if (ampm === 'am' && hour === 12) hour = 0;

        const targetDate = new Date();
        targetDate.setSeconds(0, 0);
        targetDate.setHours(hour, minute, 0, 0);

        if (str.includes('tomorrow') || targetDate.getTime() <= Date.now()) {
            // If the time has already passed today or user said tomorrow, schedule for tomorrow
            if (str.includes('tomorrow') || !str.includes('today')) {
                targetDate.setDate(targetDate.getDate() + 1);
            }
        }

        return { type: 'once', executeAt: targetDate.toISOString() };
    }

    // Ambiguous time-of-day phrases (e.g. "tonight", "this evening", "this morning", "this afternoon")
    const ambiguousTimeMap = {
        'tonight': 21,        // 9 PM
        'this evening': 20,   // 8 PM
        'this afternoon': 15, // 3 PM
        'this morning': 9,    // 9 AM
        'after dinner': 21,   // 9 PM
        'after lunch': 14,    // 2 PM
        'noon': 12,           // 12 PM
        'midnight': 0         // 12 AM
    };
    for (const [phrase, hour] of Object.entries(ambiguousTimeMap)) {
        if (str === phrase || str.startsWith(phrase + ' ')) {
            const targetDate = new Date();
            targetDate.setHours(hour, 0, 0, 0);
            if (targetDate.getTime() <= Date.now()) {
                targetDate.setDate(targetDate.getDate() + 1);
            }
            return { type: 'once', executeAt: targetDate.toISOString() };
        }
    }

    // "this weekend" -> Saturday 10 AM
    if (str === 'this weekend' || str.startsWith('this weekend')) {
        const targetDate = new Date();
        const dayOfWeek = targetDate.getDay(); // 0=Sun, 6=Sat
        const daysUntilSat = dayOfWeek === 6 ? 0 : (6 - dayOfWeek);
        targetDate.setDate(targetDate.getDate() + (daysUntilSat || 7));
        targetDate.setHours(10, 0, 0, 0);
        return { type: 'once', executeAt: targetDate.toISOString() };
    }

    return null;
}

// Helper: Execute a single due scheduled job
async function executeScheduledJob(client, job, activeSessions) {
    const userId = client.id;
    const recipientJid = job.recipient_jid;
    const sock = activeSessions?.get(userId);

    console.log(`⏱️ [Cron Engine] Executing Job #${job.id} (${job.description}) for client ${userId} -> ${recipientJid}...`);

    try {
        if (job.action_type === 'reminder' || job.action_type === 'message') {
            if (sock) {
                const messageText = `⏰ *Scheduled Reminder*\n\n${job.payload}`;
                await sock.sendMessage(recipientJid, { text: messageText });
                try {
                    await saveMessage(userId, recipientJid, 'assistant', `[Scheduled Reminder] ${job.payload}`);
                } catch(e) {}
                console.log(`✅ [Cron Engine] Delivered reminder #${job.id} to ${recipientJid}`);
            } else {
                console.warn(`[Cron Engine] WhatsApp session not connected for client ${userId}, unable to send reminder.`);
            }
        } 
        else if (job.action_type === 'ai_prompt') {
            const userKeys = [client.api_key, client.api_key_2, client.api_key_3].filter(Boolean);
            if (userKeys.length > 0) {
                const mistralClient = new Mistral({ apiKey: userKeys[0] });
                const aiRes = await mistralClient.chat.complete({
                    model: 'mistral-small-latest',
                    messages: [
                        { role: 'system', content: `You are an autonomous AI assistant delivering a scheduled task: "${job.description}". Provide an engaging, concise, and helpful output.` },
                        { role: 'user', content: job.payload || job.description }
                    ]
                });
                const responseText = aiRes?.choices?.[0]?.message?.content?.trim();
                if (responseText && sock) {
                    const messageText = `🤖 *Scheduled Task: ${job.description}*\n\n${responseText}`;
                    await sock.sendMessage(recipientJid, { text: messageText });
                    try {
                        await saveMessage(userId, recipientJid, 'assistant', `[Scheduled Task: ${job.description}] ${responseText}`);
                    } catch(e) {}
                    console.log(`✅ [Cron Engine] Generated & delivered dynamic AI task #${job.id} to ${recipientJid}`);
                }
            }
        }
        else if (job.action_type === 'social_post') {
            console.log(`📸 [Cron Engine] Triggering scheduled social post for client ${userId}...`);
            if (sock) {
                await sock.sendMessage(recipientJid, { text: `🚀 *Scheduled Social Post Triggered:*\nGenerating and publishing your scheduled update to your social media accounts now...` });
            }
            // Trigger autonomous social posting cycle dynamically
            import('./socialBrain.js').then(({ processClientAutoPosting }) => {
                processClientAutoPosting(client, true).catch(err => {
                    console.error(`[Cron Engine] Social post error for client ${userId}:`, err);
                });
            }).catch(err => console.error("Error loading socialBrain for scheduled post:", err));
        }

        // Mark executed
        const isOneShot = job.schedule_type === 'once';
        await markJobExecuted(userId, job.id, isOneShot);

    } catch (err) {
        console.error(`[Cron Engine] Error executing Job #${job.id}:`, err);
    }
}

// Manually trigger a scheduled job on demand
export async function triggerJobManually(userId, jobId, activeSessions) {
    const user = await getUserById(userId);
    if (!user) throw new Error("User not found");
    const jobs = await getScheduledJobs(userId, null, false);
    const job = jobs.find(j => j.id === parseInt(jobId));
    if (!job) throw new Error("Scheduled job not found");
    await executeScheduledJob(user, job, activeSessions);
    return { success: true, message: `Job #${job.id} triggered successfully.` };
}

// Main Cron Runner Tick (Checks every 25 seconds)
export async function runCronEngineTick(activeSessions) {
    if (isRunnerBusy) return;
    isRunnerBusy = true;

    try {
        const clients = await getAllClients();
        const now = new Date();

        for (const client of clients) {
            if (client.is_blocked) continue;

            try {
                const activeJobs = await getScheduledJobs(client.id, null, true);
                for (const job of activeJobs) {
                    let isDue = false;

                    if (job.schedule_type === 'once') {
                        if (job.execute_at) {
                            const targetTime = new Date(job.execute_at);
                            if (targetTime <= now) {
                                isDue = true;
                            }
                        }
                    } else if (job.schedule_type === 'cron') {
                        if (isCronDueNow(job.cron_expression, job.last_run)) {
                            isDue = true;
                        }
                    }

                    if (isDue) {
                        await executeScheduledJob(client, job, activeSessions);
                    }
                }
            } catch (clientErr) {
                console.error(`[Cron Engine] Error processing jobs for client ${client.id}:`, clientErr);
            }
        }
    } catch (err) {
        console.error("[Cron Engine] Runner tick error:", err);
    } finally {
        isRunnerBusy = false;
    }
}

// Start Cron Engine loop
export function startCronEngine(activeSessions) {
    if (cronRunnerInterval) {
        clearInterval(cronRunnerInterval);
    }

    console.log("⏱️ Autonomous Cron & Scheduling Engine (Hermes Architecture) started.");
    
    // Initial check
    setTimeout(() => {
        runCronEngineTick(activeSessions);
    }, 5000);

    // Recurring check every 25 seconds
    cronRunnerInterval = setInterval(() => {
        runCronEngineTick(activeSessions);
    }, 25000);

    return cronRunnerInterval;
}
