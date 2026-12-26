import dns from 'dns';
try {
    dns.setDefaultResultOrder('ipv4first');
    dns.setServers(['8.8.8.8', '1.1.1.1', '8.8.4.4']);
} catch(e) {}

// A real 100x100 Red JPEG buffer
const sampleBuffer = Buffer.from('/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAyADIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAj/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCVgAAAA//Z', 'base64');

async function testUploaders() {
    // 1. FreeImage.host
    try {
        const form = new FormData();
        form.append('key', '6d207e02198a847aa98d0a2a901485a5');
        form.append('action', 'upload');
        form.append('source', sampleBuffer.toString('base64'));
        form.append('format', 'json');
        const res = await fetch('https://freeimage.host/api/1/upload', {
            method: 'POST',
            body: form,
            signal: AbortSignal.timeout(15000)
        });
        const data = await res.json();
        console.log('FreeImage Data:', JSON.stringify(data, null, 2));
    } catch(e) {
        console.log('FreeImage err:', e.message);
    }

    // 2. ImgBB
    try {
        const form = new FormData();
        form.append('image', sampleBuffer.toString('base64'));
        const res = await fetch('https://api.imgbb.com/1/upload?key=67f677b1b369c9b4e31e345e6955a5c6', {
            method: 'POST',
            body: form,
            signal: AbortSignal.timeout(15000)
        });
        const data = await res.json();
        console.log('ImgBB Data:', JSON.stringify(data, null, 2));
    } catch(e) {
        console.log('ImgBB err:', e.message);
    }
}

testUploaders();
