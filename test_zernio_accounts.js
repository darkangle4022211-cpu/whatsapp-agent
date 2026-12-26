import dns from 'dns';
try {
    dns.setDefaultResultOrder('ipv4first');
    dns.setServers(['8.8.8.8', '1.1.1.1', '8.8.4.4']);
} catch(e) {}

import { getUserById } from './db.js';

async function check() {
    const user = await getUserById(2);
    const key = user.zernio_api_key;
    console.log("Testing with Zernio key...");
    const res = await fetch("https://zernio.com/api/v1/accounts", {
        headers: { "Authorization": `Bearer ${key}` }
    });
    const data = await res.json();
    console.log("Accounts status:", res.status);
    console.log("Accounts:", JSON.stringify(data, null, 2));
}

check();
