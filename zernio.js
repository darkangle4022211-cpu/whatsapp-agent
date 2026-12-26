import dns from 'dns';
try {
    dns.setDefaultResultOrder('ipv4first');
    dns.setServers(['192.168.100.1', '1.1.1.1', '8.8.8.8']);
} catch(e) {}

/**
 * Posts content to social media platforms via Zernio API.
 * @param {string} apiKey - The Zernio API Key for the user's account.
 * @param {string} postText - The caption/text to post.
 * @param {Array<string>} imageUrls - Array of image URLs to attach to the post.
 * @returns {Promise<Object>} - The API response from Zernio.
 */
export async function postToZernio(apiKey, postText, imageUrls = []) {
    if (!apiKey) {
        throw new Error("Zernio API key is missing.");
    }

    // 1. Fetch user's connected accounts to get their accountIds
    const accountsRes = await fetch("https://zernio.com/api/v1/accounts", {
        headers: { "Authorization": `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(20000)
    });
    
    if (!accountsRes.ok) {
        throw new Error(`Failed to fetch Zernio accounts (${accountsRes.status})`);
    }
    
    const accountsData = await accountsRes.json();
    const accounts = accountsData.accounts || [];
    
    if (accounts.length === 0) {
        throw new Error("No connected social accounts found in Zernio.");
    }

    // 2. Filter & sanitize image URLs (Zernio only accepts http/https URLs)
    const validImageUrls = (imageUrls || [])
        .filter(url => typeof url === 'string' && (url.startsWith('http://') || url.startsWith('https://')))
        .map(url => {
            // Ensure Pollinations URLs have .jpg extension for Instagram validation
            if (url.includes('image.pollinations.ai/prompt/') && !url.includes('.jpg') && !url.includes('.png')) {
                const parts = url.split('?');
                return `${parts[0]}.jpg${parts[1] ? '?' + parts[1] : ''}`;
            }
            return url;
        });

    const mediaRequiringPlatforms = ['instagram', 'tiktok', 'youtube'];
    let targetAccounts = accounts;

    if (validImageUrls.length === 0) {
        // If no image is provided, only target platforms that support text-only posts
        const textSupportedAccounts = accounts.filter(acc => 
            !mediaRequiringPlatforms.includes((acc.platform || '').toLowerCase())
        );

        if (textSupportedAccounts.length > 0) {
            targetAccounts = textSupportedAccounts;
        } else {
            throw new Error("Instagram posts require media content (images or videos). Please include an image.");
        }
    }
    
    // 3. Build platforms array mapping each connected platform with its accountId
    const platforms = targetAccounts.map(acc => ({
        platform: acc.platform,
        accountId: acc._id
    }));

    const payload = {
        content: postText,
        platforms: platforms,
        publishNow: true
    };

    if (validImageUrls.length > 0) {
        payload.mediaItems = validImageUrls.map(url => ({
            type: "image",
            url: url
        }));
    }

    try {
        const response = await fetch("https://zernio.com/api/v1/posts", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${apiKey}`
            },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(35000)
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(`Zernio Error (${response.status}): ${JSON.stringify(data)}`);
        }

        return data;
    } catch (error) {
        console.error("Failed to post to Zernio:", error.message);
        throw error;
    }
}
