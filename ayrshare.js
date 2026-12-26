/**
 * Posts content to social media platforms via Ayrshare API.
 * @param {string} apiKey - The Ayrshare API Key for the user's account.
 * @param {string} postText - The caption/text to post.
 * @param {Array<string>} imageUrls - Array of image URLs to attach to the post.
 * @returns {Promise<Object>} - The API response from Ayrshare.
 */
export async function postToAyrshare(apiKey, postText, imageUrls = []) {
    if (!apiKey) {
        throw new Error("Ayrshare API key is missing.");
    }

    const payload = {
        post: postText,
        platforms: ["instagram", "facebook", "twitter", "linkedin"], // Post to all linked platforms
    };

    if (imageUrls && imageUrls.length > 0) {
        payload.mediaUrls = imageUrls;
    }

    try {
        const response = await fetch("https://app.ayrshare.com/api/post", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${apiKey}`
            },
            body: JSON.stringify(payload)
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(`Ayrshare Error (${response.status}): ${JSON.stringify(data)}`);
        }

        return data;
    } catch (error) {
        console.error("Failed to post to Ayrshare:", error.message);
        throw error;
    }
}
