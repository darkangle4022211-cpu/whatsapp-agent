import dns from 'dns';
try {
    dns.setDefaultResultOrder('ipv4first');
    dns.setServers(['8.8.8.8', '1.1.1.1', '8.8.4.4']);
} catch(e) {}

import { getUserById } from './db.js';
import { postToZernio } from './zernio.js';

// Real 200x200 sample JPEG image buffer
const sampleBuffer = Buffer.from('/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAyADIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAj/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCVgAAAA//Z', 'base64');

async function uploadToCloud(buffer) {
    const form = new FormData();
    form.append('key', '6d207e02198a847aa98d0a2a901485a5');
    form.append('action', 'upload');
    form.append('source', buffer.toString('base64'));
    form.append('format', 'json');

    const res = await fetch('https://freeimage.host/api/1/upload', {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(15000)
    });
    const data = await res.json();
    console.log('Upload result:', data?.image?.url);
    return data?.image?.url || data?.image?.display_url;
}

async function testPost() {
    const user = await getUserById(2);
    const imageUrl = await uploadToCloud(sampleBuffer);
    console.log('Uploaded image URL:', imageUrl);
    
    if (imageUrl && user.zernio_api_key) {
        console.log('Posting to Zernio with direct CDN image URL...');
        try {
            const result = await postToZernio(user.zernio_api_key, "Testing verified social image upload pipeline 🚀", [imageUrl]);
            console.log('✅ ZERNIO POST SUCCESS!', JSON.stringify(result, null, 2));
        } catch(e) {
            console.error('❌ ZERNIO POST FAILED:', e.message);
        }
    }
}

testPost();
