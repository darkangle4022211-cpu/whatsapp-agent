import sqlite3 from 'sqlite3';
import bcrypt from 'bcryptjs';
import fs from 'fs';
import path from 'path';

// Main / Admin Database for Authentication & Tenant Management
const mainDbFile = './database.sqlite';
const db = new sqlite3.Database(mainDbFile);

// Enable WAL mode on Main DB for high concurrency & reliability
db.serialize(() => {
    db.run(`PRAGMA journal_mode = WAL;`);
    db.run(`PRAGMA synchronous = NORMAL;`);
    db.run(`PRAGMA busy_timeout = 5000;`); // 5-second wait if busy
});

// Directory for isolated client databases
const TENANT_DB_DIR = './databases';
if (!fs.existsSync(TENANT_DB_DIR)) {
    fs.mkdirSync(TENANT_DB_DIR, { recursive: true });
}

// Pool of tenant database instances: userId -> sqlite3.Database
const tenantDbPool = new Map();

// Helper: Get or initialize isolated SQLite database for a specific client with WAL performance mode
export const getTenantDb = (userId) => {
    const id = parseInt(userId);
    if (isNaN(id) || id <= 0) {
        throw new Error(`Invalid tenant ID: ${userId}`);
    }

    if (tenantDbPool.has(id)) {
        return tenantDbPool.get(id);
    }

    const tenantDbPath = path.join(TENANT_DB_DIR, `client_${id}.sqlite`);
    const tenantDb = new sqlite3.Database(tenantDbPath);

    tenantDb.serialize(() => {
        // High performance SQLite Pragmas
        tenantDb.run(`PRAGMA journal_mode = WAL;`);
        tenantDb.run(`PRAGMA synchronous = NORMAL;`);
        tenantDb.run(`PRAGMA temp_store = MEMORY;`);
        tenantDb.run(`PRAGMA busy_timeout = 5000;`); // 5-second wait if busy

        // Messages table
        tenantDb.run(`
            CREATE TABLE IF NOT EXISTS messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                sender_jid TEXT NOT NULL,
                role TEXT NOT NULL,
                content TEXT NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // Fast index for retrieving chronological recent turns
        tenantDb.run(`
            CREATE INDEX IF NOT EXISTS idx_tenant_messages_jid 
            ON messages(sender_jid, id DESC)
        `);

        // Date index for fast 60-day auto-pruning
        tenantDb.run(`
            CREATE INDEX IF NOT EXISTS idx_tenant_messages_date 
            ON messages(created_at)
        `);

        // Social Media Brain: Track replied comments
        tenantDb.run(`
            CREATE TABLE IF NOT EXISTS social_replied_comments (
                comment_id TEXT PRIMARY KEY,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // RAG Knowledge Base: Store learned business facts
        tenantDb.run(`
            CREATE TABLE IF NOT EXISTS knowledge_base (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                fact TEXT NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // Autonomous Cron & Scheduled Jobs Engine (Hermes Architecture)
        tenantDb.run(`
            CREATE TABLE IF NOT EXISTS scheduled_jobs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                recipient_jid TEXT NOT NULL,
                schedule_type TEXT NOT NULL, /* 'cron' (recurring) or 'once' (one-shot timestamp) */
                cron_expression TEXT,         /* e.g. '0 9 * * *' */
                execute_at DATETIME,          /* for one-shot timer jobs */
                action_type TEXT NOT NULL,    /* 'reminder', 'ai_prompt', 'social_post' */
                payload TEXT NOT NULL,        /* the message text, AI prompt, or post topic */
                description TEXT NOT NULL,    /* human-readable task description */
                is_active INTEGER DEFAULT 1,
                last_run DATETIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);
    });

    tenantDbPool.set(id, tenantDb);
    return tenantDb;
};

export const initDb = () => {
    return new Promise((resolve, reject) => {
        db.serialize(() => {
            // 1. Users Table in Main Database with 3 API Key slots (Primary + 2 Fallbacks)
            db.run(`
                CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    username TEXT UNIQUE COLLATE NOCASE,
                    password TEXT,
                    role TEXT,
                    instructions TEXT,
                    api_key TEXT,
                    api_key_2 TEXT DEFAULT '',
                    api_key_3 TEXT DEFAULT '',
                    is_blocked INTEGER DEFAULT 0
                )
            `);

            // Migrations: Ensure all columns exist on existing databases
            db.run(`ALTER TABLE users ADD COLUMN is_blocked INTEGER DEFAULT 0`, () => {});
            db.run(`ALTER TABLE users ADD COLUMN api_key_2 TEXT DEFAULT ''`, () => {});
            db.run(`ALTER TABLE users ADD COLUMN api_key_3 TEXT DEFAULT ''`, () => {});
            db.run(`ALTER TABLE users ADD COLUMN voice TEXT DEFAULT 'en_paul_neutral'`, () => {});
            db.run(`ALTER TABLE users ADD COLUMN ayrshare_api_key TEXT DEFAULT ''`, () => {});
            db.run(`ALTER TABLE users ADD COLUMN zernio_api_key TEXT DEFAULT ''`, () => {
                // Migrate existing ayrshare keys to zernio column
                db.run(`UPDATE users SET zernio_api_key = ayrshare_api_key WHERE zernio_api_key = '' AND ayrshare_api_key != ''`, () => {});
            });
            db.run(`ALTER TABLE users ADD COLUMN designated_social_number TEXT DEFAULT ''`, () => {});
            db.run(`ALTER TABLE users ADD COLUMN last_brain_post_time TEXT DEFAULT ''`, () => {});
            db.run(`ALTER TABLE users ADD COLUMN gemini_api_key TEXT DEFAULT ''`, () => {});
            db.run(`ALTER TABLE users ADD COLUMN gemini_api_key_2 TEXT DEFAULT ''`, () => {});
            db.run(`ALTER TABLE users ADD COLUMN social_posting_instructions TEXT DEFAULT ''`, () => {});
            db.run(`ALTER TABLE users ADD COLUMN image_instructions TEXT DEFAULT ''`, () => {});

            // Initialize tenant databases for existing clients
            db.all(`SELECT id FROM users WHERE role = 'client'`, (err, rows) => {
                if (!err && rows) {
                    rows.forEach(r => {
                        try {
                            getTenantDb(r.id);
                        } catch (e) {
                            console.error(`Failed to initialize DB for tenant ${r.id}:`, e);
                        }
                    });
                }
            });

            // Check if admin exists
            db.get("SELECT id FROM users WHERE role = 'admin'", (err, row) => {
                if (err) return reject(err);
                if (!row) {
                    const salt = bcrypt.genSaltSync(10);
                    const hash = bcrypt.hashSync('password', salt);
                    db.run(`INSERT INTO users (username, password, role, is_blocked) VALUES (?, ?, ?, ?)`, ['admin', hash, 'admin', 0], (err) => {
                        if (err) return reject(err);
                        console.log("Default admin account created. Username: admin, Password: password");
                        resolve();
                    });
                } else {
                    resolve();
                }
            });
        });
    });
};

export const getUserByUsername = (username) => {
    return new Promise((resolve, reject) => {
        if (!username) return resolve(null);
        const cleanUsername = String(username).trim();
        db.get("SELECT * FROM users WHERE username = ? COLLATE NOCASE", [cleanUsername], (err, row) => {
            if (err) reject(err);
            else resolve(row);
        });
    });
};

export const getUserById = (id) => {
    return new Promise((resolve, reject) => {
        const cleanId = parseInt(id);
        if (isNaN(cleanId)) return resolve(null);
        db.get("SELECT * FROM users WHERE id = ?", [cleanId], (err, row) => {
            if (err) reject(err);
            else resolve(row);
        });
    });
};

export const getAllClients = () => {
    return new Promise((resolve, reject) => {
        db.all("SELECT id, username, instructions, social_posting_instructions, image_instructions, api_key, api_key_2, api_key_3, gemini_api_key, gemini_api_key_2, zernio_api_key, designated_social_number, last_brain_post_time, is_blocked FROM users WHERE role = 'client' ORDER BY id DESC", (err, rows) => {
            if (err) reject(err);
            else resolve(rows || []);
        });
    });
};

export const createUser = (username, password, role = 'client', apiKey = '', apiKey2 = '', apiKey3 = '') => {
    return new Promise((resolve, reject) => {
        const cleanUsername = String(username || '').trim();
        const cleanPassword = String(password || '').trim();
        const cleanApiKey = String(apiKey || '').trim();
        const cleanApiKey2 = String(apiKey2 || '').trim();
        const cleanApiKey3 = String(apiKey3 || '').trim();

        if (!cleanUsername) return reject(new Error("Username cannot be empty"));
        if (!cleanPassword || cleanPassword.length < 3) return reject(new Error("Password must be at least 3 characters"));

        const salt = bcrypt.genSaltSync(10);
        const hash = bcrypt.hashSync(cleanPassword, salt);
        db.run(
            `INSERT INTO users (username, password, role, api_key, api_key_2, api_key_3, is_blocked) VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [cleanUsername, hash, role, cleanApiKey, cleanApiKey2, cleanApiKey3, 0],
            function(err) {
                if (err) {
                    if (err.message && err.message.includes('UNIQUE')) {
                        return reject(new Error(`Username "${cleanUsername}" is already taken.`));
                    }
                    return reject(err);
                }
                const newUserId = this.lastID;
                
                // Automatically initialize the client's isolated database
                if (role === 'client') {
                    try {
                        getTenantDb(newUserId);
                    } catch (e) {
                        console.error(`Error provisioning DB for user ${newUserId}:`, e);
                    }
                }
                
                resolve(newUserId);
            }
        );
    });
};

export const updatePassword = (id, newPassword) => {
    return new Promise((resolve, reject) => {
        const cleanId = parseInt(id);
        const cleanPassword = String(newPassword || '').trim();
        if (!cleanPassword || cleanPassword.length < 3) return reject(new Error("Password must be at least 3 characters"));

        const salt = bcrypt.genSaltSync(10);
        const hash = bcrypt.hashSync(cleanPassword, salt);
        db.run(`UPDATE users SET password = ? WHERE id = ?`, [hash, cleanId], (err) => {
            if (err) reject(err);
            else resolve();
        });
    });
};

export const updateClientConfig = (id, instructions, apiKey, apiKey2 = undefined, apiKey3 = undefined, voice = undefined, zernioApiKey = undefined, geminiApiKey = undefined, geminiApiKey2 = undefined, designatedSocialNumber = undefined, socialPostingInstructions = undefined, imageInstructions = undefined) => {
    return new Promise(async (resolve, reject) => {
        const cleanId = parseInt(id);
        try {
            const currentUser = await getUserById(cleanId);
            if (!currentUser) return reject(new Error("User not found"));

            const cleanInstructions = instructions !== undefined && instructions !== null ? String(instructions) : (currentUser.instructions || '');

            const isMaskedOrUnchanged = (val) => {
                if (val === undefined || val === null) return true;
                const s = String(val).trim();
                return s.includes('••') || s.startsWith('sk-••••') || s === '[ENCRYPTED]' || s.includes('••••');
            };

            const finalApiKey = isMaskedOrUnchanged(apiKey) ? currentUser.api_key : String(apiKey).trim();
            const finalApiKey2 = isMaskedOrUnchanged(apiKey2) ? currentUser.api_key_2 : String(apiKey2).trim();
            const finalApiKey3 = isMaskedOrUnchanged(apiKey3) ? currentUser.api_key_3 : String(apiKey3).trim();
            const finalVoice = voice ? String(voice).trim() : (currentUser.voice || 'en_paul_neutral');
            const finalZernioApiKey = isMaskedOrUnchanged(zernioApiKey) ? (currentUser.zernio_api_key || '') : String(zernioApiKey).trim();
            const finalGeminiApiKey = isMaskedOrUnchanged(geminiApiKey) ? (currentUser.gemini_api_key || '') : String(geminiApiKey).trim();
            const finalGeminiApiKey2 = isMaskedOrUnchanged(geminiApiKey2) ? (currentUser.gemini_api_key_2 || '') : String(geminiApiKey2).trim();
            const finalDesignatedNumber = designatedSocialNumber !== undefined ? String(designatedSocialNumber).replace(/\D/g, '') : (currentUser.designated_social_number || '');
            const finalSocialPostingInstructions = socialPostingInstructions !== undefined && socialPostingInstructions !== null ? String(socialPostingInstructions) : (currentUser.social_posting_instructions || '');
            const finalImageInstructions = imageInstructions !== undefined && imageInstructions !== null ? String(imageInstructions) : (currentUser.image_instructions || '');

            db.run(
                `UPDATE users SET instructions = ?, social_posting_instructions = ?, image_instructions = ?, api_key = ?, api_key_2 = ?, api_key_3 = ?, voice = ?, zernio_api_key = ?, gemini_api_key = ?, gemini_api_key_2 = ?, designated_social_number = ? WHERE id = ?`,
                [cleanInstructions, finalSocialPostingInstructions, finalImageInstructions, finalApiKey, finalApiKey2, finalApiKey3, finalVoice, finalZernioApiKey, finalGeminiApiKey, finalGeminiApiKey2, finalDesignatedNumber, cleanId],
                (err) => {
                    if (err) reject(err);
                    else resolve();
                }
            );
        } catch (e) {
            reject(e);
        }
    });
};

export const toggleUserBlock = (id, isBlocked) => {
    return new Promise((resolve, reject) => {
        const cleanId = parseInt(id);
        db.run(`UPDATE users SET is_blocked = ? WHERE id = ? AND role = 'client'`, [isBlocked ? 1 : 0, cleanId], (err) => {
            if (err) reject(err);
            else resolve();
        });
    });
};

export const deleteUser = (id) => {
    return new Promise((resolve, reject) => {
        const cleanId = parseInt(id);

        // 1. Close and remove isolated tenant database
        if (tenantDbPool.has(cleanId)) {
            const tDb = tenantDbPool.get(cleanId);
            tenantDbPool.delete(cleanId);
            tDb.close(() => {
                const tPath = path.join(TENANT_DB_DIR, `client_${cleanId}.sqlite`);
                const walPath = path.join(TENANT_DB_DIR, `client_${cleanId}.sqlite-wal`);
                const shmPath = path.join(TENANT_DB_DIR, `client_${cleanId}.sqlite-shm`);
                if (fs.existsSync(tPath)) fs.unlinkSync(tPath);
                if (fs.existsSync(walPath)) fs.unlinkSync(walPath);
                if (fs.existsSync(shmPath)) fs.unlinkSync(shmPath);
            });
        } else {
            const tPath = path.join(TENANT_DB_DIR, `client_${cleanId}.sqlite`);
            const walPath = path.join(TENANT_DB_DIR, `client_${cleanId}.sqlite-wal`);
            const shmPath = path.join(TENANT_DB_DIR, `client_${cleanId}.sqlite-shm`);
            if (fs.existsSync(tPath)) fs.unlinkSync(tPath);
            if (fs.existsSync(walPath)) fs.unlinkSync(walPath);
            if (fs.existsSync(shmPath)) fs.unlinkSync(shmPath);
        }

        // 2. Remove user record from main database
        db.run(`DELETE FROM users WHERE id = ? AND role = 'client'`, [cleanId], (err) => {
            if (err) reject(err);
            else resolve();
        });
    });
};

// ============================================================================
// ISOLATED PER-TENANT CONVERSATION MESSAGE APIS
// ============================================================================

// Save a conversation turn into the client's private database
export const saveMessage = (userId, senderJid, role, content) => {
    return new Promise((resolve, reject) => {
        try {
            const tenantDb = getTenantDb(userId);
            tenantDb.run(
                `INSERT INTO messages (sender_jid, role, content) VALUES (?, ?, ?)`,
                [String(senderJid), String(role), String(content)],
                function(err) {
                    if (err) reject(err);
                    else resolve(this.lastID);
                }
            );
        } catch (e) {
            reject(e);
        }
    });
};

// Helper: Clean raw internal system tags from conversation history for optimal LLM context
function sanitizeHistoryTurn(role, content) {
    if (!content) return '';
    let text = String(content).trim();

    if (role === 'user') {
        // Strip heavy OCR debug wrappers and preserve the core user prompt/intent
        if (text.includes('[Mistral OCR Document/Image Scan Result]:')) {
            const userCaptionMatch = text.match(/User (?:Question\/)?Caption:\s*([\s\S]+)$/i);
            if (userCaptionMatch && userCaptionMatch[1]?.trim()) {
                text = `[User attached an image/file]: ${userCaptionMatch[1].trim()}`;
            } else {
                text = `[User attached an image/file for analysis]`;
            }
        }
        return text;
    } else if (role === 'assistant') {
        // Strip internal action tags from assistant replies so the AI remembers the conversation naturally
        let cleaned = text
            .replace(/\*{0,2}\[POST_TO_SOCIALS:\s*[\s\S]*?\]\*{0,2}/gi, '')
            .replace(/\*{0,2}\[GENERATE_IMAGE:\s*[\s\S]*?\]\*{0,2}/gi, '')
            .replace(/\*{0,2}\[TRIGGER_SOCIAL_CYCLE\]\*{0,2}/gi, '')
            .replace(/\*{0,2}\[LEARN_FACT:\s*[\s\S]*?\]\*{0,2}/gi, '')
            .replace(/^\[Social Post(?:\s*\(User File\))?:\s*[^\]]+\]\s*/i, '')
            .replace(/^\[Social Post(?:\s*\(User File\))?\]\s*/i, '')
            .replace(/^[*_`\s]+|[*_`\s]+$/g, '')
            .trim();

        return cleaned || '';
    }

    return text;
}

// Query the latest conversation turns exclusively from the client's private database
export const getConversationHistory = (userId, senderJid, limit = 35) => {
    return new Promise((resolve, reject) => {
        try {
            const tenantDb = getTenantDb(userId);
            tenantDb.all(
                `SELECT role, content, created_at_local FROM (
                    SELECT id, role, content, datetime(created_at, 'localtime') as created_at_local FROM messages 
                    WHERE sender_jid = ? 
                    ORDER BY id DESC 
                    LIMIT ?
                ) ORDER BY id ASC`,
                [String(senderJid), parseInt(limit) || 35],
                (err, rows) => {
                    if (err) return reject(err);
                    if (!rows || rows.length === 0) return resolve([]);

                    const cleanTurns = [];
                    for (const r of rows) {
                        let contentWithTime = sanitizeHistoryTurn(r.role, r.content);
                        if (!contentWithTime) continue;

                        if (r.role === 'user' && r.created_at_local) {
                            try {
                                const d = new Date(r.created_at_local.replace(' ', 'T'));
                                if (!isNaN(d.getTime())) {
                                    const timeFormatted = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
                                    contentWithTime = `(Sent at ${timeFormatted}) ${contentWithTime}`;
                                }
                            } catch (e) {}
                        }

                        // Prevent consecutive messages with identical roles for clean LLM chat flow
                        if (cleanTurns.length > 0 && cleanTurns[cleanTurns.length - 1].role === r.role) {
                            if (!cleanTurns[cleanTurns.length - 1].content.includes(contentWithTime)) {
                                cleanTurns[cleanTurns.length - 1].content += `\n${contentWithTime}`;
                            }
                        } else {
                            cleanTurns.push({
                                role: r.role,
                                content: contentWithTime
                            });
                        }
                    }

                    resolve(cleanTurns);
                }
            );
        } catch (e) {
            reject(e);
        }
    });
};

// Clear conversation history from the client's private database
export const clearConversationHistory = (userId, senderJid) => {
    return new Promise((resolve, reject) => {
        try {
            const tenantDb = getTenantDb(userId);
            tenantDb.run(
                `DELETE FROM messages WHERE sender_jid = ?`,
                [String(senderJid)],
                (err) => {
                    if (err) reject(err);
                    else resolve();
                }
            );
        } catch (e) {
            reject(e);
        }
    });
};

// ============================================================================
// SOCIAL MEDIA BRAIN (PHASE 3) APIS
// ============================================================================

export const updateLastBrainPostTime = (userId, isoTime) => {
    return new Promise((resolve, reject) => {
        const cleanId = parseInt(userId);
        db.run(`UPDATE users SET last_brain_post_time = ? WHERE id = ?`, [isoTime, cleanId], (err) => {
            if (err) reject(err);
            else resolve();
        });
    });
};

export const hasRepliedToComment = (userId, commentId) => {
    return new Promise((resolve, reject) => {
        try {
            const tenantDb = getTenantDb(userId);
            tenantDb.get(`SELECT comment_id FROM social_replied_comments WHERE comment_id = ?`, [String(commentId)], (err, row) => {
                if (err) reject(err);
                else resolve(!!row);
            });
        } catch (e) {
            reject(e);
        }
    });
};

export const markCommentReplied = (userId, commentId) => {
    return new Promise((resolve, reject) => {
        try {
            const tenantDb = getTenantDb(userId);
            tenantDb.run(`INSERT OR IGNORE INTO social_replied_comments (comment_id) VALUES (?)`, [String(commentId)], (err) => {
                if (err) reject(err);
                else resolve();
            });
        } catch (e) {
            reject(e);
        }
    });
};

// ============================================================================
// 60-DAY AUTOMATIC ROLLING RETENTION & CLEANUP ENGINE
// ============================================================================

// Prune messages older than `days` (default 60 days) for a single tenant
export const pruneTenantOldMessages = (userId, days = 60) => {
    return new Promise((resolve, reject) => {
        try {
            const tenantDb = getTenantDb(userId);
            tenantDb.run(
                `DELETE FROM messages WHERE datetime(created_at) < datetime('now', '-' || ? || ' days')`,
                [parseInt(days) || 60],
                function(err) {
                    if (err) {
                        console.error(`Error pruning old messages for tenant ${userId}:`, err);
                        return reject(err);
                    }
                    const deletedRows = this.changes;
                    if (deletedRows > 0) {
                        console.log(`[Retention Policy] Pruned ${deletedRows} messages older than ${days} days for tenant ${userId}.`);
                    }
                    resolve(deletedRows);
                }
            );
        } catch (e) {
            reject(e);
        }
    });
};

// Global background pruner: Iterates through all tenant databases
export const runGlobalRetentionCleanup = async (days = 60) => {
    try {
        const clients = await getAllClients();
        for (const client of clients) {
            try {
                await pruneTenantOldMessages(client.id, days);
            } catch (err) {
                console.error(`Cleanup error on tenant ${client.id}:`, err);
            }
        }
    } catch (e) {
        console.error("Error during global retention cleanup:", e);
    }
};

// RAG Knowledge Base Helpers
export const saveFact = (userId, fact) => {
    return new Promise((resolve, reject) => {
        try {
            const tenantDb = getTenantDb(userId);
            tenantDb.run(
                `INSERT INTO knowledge_base (fact) VALUES (?)`,
                [fact],
                function(err) {
                    if (err) reject(err);
                    else resolve(this.lastID);
                }
            );
        } catch (e) {
            reject(e);
        }
    });
};

export const getFacts = (userId) => {
    return new Promise((resolve, reject) => {
        try {
            const tenantDb = getTenantDb(userId);
            tenantDb.all(
                `SELECT fact FROM knowledge_base ORDER BY created_at ASC`,
                [],
                (err, rows) => {
                    if (err) reject(err);
                    else resolve(rows.map(r => r.fact));
                }
            );
        } catch (e) {
            reject(e);
        }
    });
};

// ============================================================================
// AUTONOMOUS CRON & SCHEDULED JOBS (HERMES ARCHITECTURE)
// ============================================================================

export const createScheduledJob = (userId, { recipientJid, scheduleType, cronExpression, executeAt, actionType, payload, description }) => {
    return new Promise((resolve, reject) => {
        try {
            const tenantDb = getTenantDb(userId);
            tenantDb.run(
                `INSERT INTO scheduled_jobs (recipient_jid, schedule_type, cron_expression, execute_at, action_type, payload, description, is_active)
                 VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
                [
                    String(recipientJid),
                    String(scheduleType || 'cron'),
                    cronExpression ? String(cronExpression) : null,
                    executeAt ? String(executeAt) : null,
                    String(actionType || 'reminder'),
                    String(payload || ''),
                    String(description || 'Scheduled Task')
                ],
                function(err) {
                    if (err) reject(err);
                    else resolve(this.lastID);
                }
            );
        } catch (e) {
            reject(e);
        }
    });
};

export const getScheduledJobs = (userId, recipientJid = null, onlyActive = true) => {
    return new Promise((resolve, reject) => {
        try {
            const tenantDb = getTenantDb(userId);
            let query = `SELECT id, recipient_jid, schedule_type, cron_expression, execute_at, action_type, payload, description, is_active, last_run, created_at FROM scheduled_jobs WHERE 1=1`;
            const params = [];

            if (recipientJid) {
                query += ` AND recipient_jid = ?`;
                params.push(String(recipientJid));
            }
            if (onlyActive) {
                query += ` AND is_active = 1`;
            }
            query += ` ORDER BY id DESC`;

            tenantDb.all(query, params, (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        } catch (e) {
            reject(e);
        }
    });
};

export const deleteScheduledJob = (userId, jobId, recipientJid = null) => {
    return new Promise((resolve, reject) => {
        try {
            const tenantDb = getTenantDb(userId);
            let query = `DELETE FROM scheduled_jobs WHERE id = ?`;
            const params = [parseInt(jobId)];
            if (recipientJid) {
                query += ` AND recipient_jid = ?`;
                params.push(String(recipientJid));
            }
            tenantDb.run(query, params, function(err) {
                if (err) reject(err);
                else resolve(this.changes > 0);
            });
        } catch (e) {
            reject(e);
        }
    });
};

export const markJobExecuted = (userId, jobId, isOneShot = false) => {
    return new Promise((resolve, reject) => {
        try {
            const tenantDb = getTenantDb(userId);
            const nowIso = new Date().toISOString();
            if (isOneShot) {
                tenantDb.run(
                    `UPDATE scheduled_jobs SET is_active = 0, last_run = ? WHERE id = ?`,
                    [nowIso, parseInt(jobId)],
                    (err) => {
                        if (err) reject(err);
                        else resolve();
                    }
                );
            } else {
                tenantDb.run(
                    `UPDATE scheduled_jobs SET last_run = ? WHERE id = ?`,
                    [nowIso, parseInt(jobId)],
                    (err) => {
                        if (err) reject(err);
                        else resolve();
                    }
                );
            }
        } catch (e) {
            reject(e);
        }
    });
};

// Clear simulator chat history (messages with sim_ prefix JIDs) for a tenant
export const clearSimulatorHistory = (userId) => {
    return new Promise((resolve, reject) => {
        try {
            const tenantDb = getTenantDb(userId);
            tenantDb.run(
                `DELETE FROM messages WHERE sender_jid LIKE 'sim_%'`,
                [],
                function(err) {
                    if (err) reject(err);
                    else resolve(this.changes);
                }
            );
        } catch (e) {
            reject(e);
        }
    });
};

// Clean shutdown handler for all database pools
export const closeAllDatabases = () => {
    for (const [, tenantDb] of tenantDbPool.entries()) {
        try {
            tenantDb.close();
        } catch (e) {}
    }
    tenantDbPool.clear();
    try {
        db.close();
    } catch (e) {}
};

export default db;
