# WhatsApp AI Agent (Baileys Bot & Mistral LLM Automated Assistant) — Architecture & Knowledge Graph Report

- **Generated:** 2026-09-24T18:29:42Z
- **Version:** `1.0.0`
- **Architecture Pattern:** Event-Driven WhatsApp Messaging Hub with Baileys Socket, Mistral AI, SQLite & Cron Engine
- **Total Nodes:** 7
- **Total Edges:** 9
- **Subsystem Groups:** 5

---

## 1. Executive Summary
Autonomous AI-powered WhatsApp business messaging agent and automated broadcast bot powered by @whiskeysockets/baileys, Mistral AI (@mistralai/mistralai), SQLite persistence, scheduled message cron engine (cron-parser), and an Express REST API.

---

## 2. Subsystems & Component Communities

### 📦 Subsystem: Baileys WhatsApp Socket
*Multi-device WhatsApp protocol handler, QR generation, and message events.*

- **`Baileys Socket`** (`network_client`): WebSocket connection to WhatsApp multi-device infrastructure handling end-to-end encryption. *(Path: `@whiskeysockets/baileys`)*

### 📦 Subsystem: Mistral AI Conversation Engine
*Prompt templates, conversational memory, and fact-checking audit.*

- **`mistralClient.js`** (`ai_agent`): Mistral AI integration crafting intelligent contextual responses to customer inquiries. *(Path: `mistralClient.js`)*
- **`check_facts.js`** (`auditor`): Verifies AI response accuracy against internal business rules before transmission. *(Path: `check_facts.js`)*

### 📦 Subsystem: Cron Scheduler & Jobs
*Scheduled reminders, broadcast queues, and automated follow-ups.*

- **`cronEngine.js`** (`task_scheduler`): Cron engine executing scheduled message broadcasts and reminders. *(Path: `cronEngine.js`)*

### 📦 Subsystem: Express REST Server
*REST API endpoints for monitoring chats, manual triggers, and health checks.*

- **`index.js`** (`entrypoint`): Application bootstrapper, Express API server, and Baileys socket lifecycle coordinator. *(Path: `index.js`)*

### 📦 Subsystem: SQLite Message Ledger
*Relational storage for chats, incoming messages, and outbound queue status.*

- **`database.sqlite`** (`database`): SQLite database tracking contacts, conversation logs, and job schedules. *(Path: `database.sqlite`)*
- **`db.js`** (`data_access`): Database helper providing connection pools and prepared query methods. *(Path: `db.js`)*

---

## 3. Communication Protocols & Edge Relationships

- **`agent_entry`** ➜ **`baileys_socket`**: makeWASocket() *(Protocol: `Internal Call`)*
- **`baileys_socket`** ➜ **`agent_entry`**: messages.upsert *(Protocol: `Event Emitter`)*
- **`agent_entry`** ➜ **`mistral_client`**: chatCompletion(prompt) *(Protocol: `Mistral REST API`)*
- **`mistral_client`** ➜ **`facts_auditor`**: verifyFacts(reply) *(Protocol: `Internal Call`)*
- **`agent_entry`** ➜ **`baileys_socket`**: sendMessage(jid, text) *(Protocol: `Baileys API`)*
- **`agent_entry`** ➜ **`cron_engine`**: startScheduler() *(Protocol: `Internal Call`)*
- **`cron_engine`** ➜ **`baileys_socket`**: executeJob() *(Protocol: `Baileys API`)*
- **`agent_entry`** ➜ **`db_module`**: saveMessage() *(Protocol: `SQL Query`)*
- **`db_module`** ➜ **`sqlite_db`**: INSERT INTO messages *(Protocol: `SQLite Driver`)*

---

## 4. End-to-End Data & Lifecycle Flows

### 🔄 Automated WhatsApp Inbound Customer Service
- 1. Customer sends message to WhatsApp business number
- 2. Baileys socket decrypts payload and fires messages.upsert event
- 3. Message recorded in database.sqlite with sender JID and timestamp
- 4. Mistral AI generates relevant customer support reply
- 5. Facts auditor verifies reply compliance against business knowledge base
- 6. Baileys dispatches automated response back to customer phone
