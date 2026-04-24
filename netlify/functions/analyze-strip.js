const Anthropic = require("@anthropic-ai/sdk").default;

exports.handler = async (event) => {
    // CORS headers
    const headers = {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Content-Type": "application/json"
    };

    // Handle preflight
    if (event.httpMethod === "OPTIONS") {
        return { statusCode: 200, headers, body: "" };
    }

    // Only allow POST
    if (event.httpMethod !== "POST") {
        return {
            statusCode: 405,
            headers,
            body: JSON.stringify({ error: "Method not allowed" })
        };
    }

    try {
        // Parse request body
        const { image, mediaType } = JSON.parse(event.body);

        if (!image) {
            return {
                statusCode: 400,
                headers,
                body: JSON.stringify({ error: "No image provided" })
            };
        }

        // Check API key
        if (!process.env.ANTHROPIC_API_KEY) {
            return {
                statusCode: 500,
                headers,
                body: JSON.stringify({ error: "API key not configured" })
            };
        }

        // Initialize Anthropic client
        const client = new Anthropic({
            apiKey: process.env.ANTHROPIC_API_KEY
        });

        // Prompt for Claude Vision
        const prompt = `אתה מומחה לניתוח סטיקים של בדיקת מי בריכה.
נתח את התמונה של סטיק הבדיקה והחזר את הערכים המדויקים של כל פרמטר.

התייחס לצבעים של הריבועים על הסטיק והשווה אותם לטבלת הצבעים הסטנדרטית.

החזר תשובה אך ורק בפורמט JSON תקני, ללא טקסט נוסף, ללא הסבר, ללא markdown.
המבנה חייב להיות:

{
  "chlorine": <מספר - כלור חופשי ב-ppm, טווח 0-10>,
  "ph": <מספר - רמת pH, טווח 6.2-8.4>,
  "alkalinity": <מספר - אלקליניות כוללת ב-ppm, טווח 0-240>,
  "hardness": <מספר - קשיות מים ב-ppm, טווח 0-500>,
  "cyanuricAcid": <מספר - חומצה ציאנורית ב-ppm, טווח 0-150>,
  "recommendations": "<מחרוזת - המלצות בעברית לתיקון ערכים חריגים>"
}

אם פרמטר מסוים לא נראה בתמונה, השתמש ב-null.
החזר JSON בלבד. ללא backticks. ללא טקסט לפני או אחרי.`;

        // Call Claude
        const response = await client.messages.create({
            model: "claude-sonnet-4-5-20250929",
            max_tokens: 1024,
            messages: [
                {
                    role: "user",
                    content: [
                        {
                            type: "image",
                            source: {
                                type: "base64",
                                media_type: mediaType || "image/jpeg",
                                data: image
                            }
                        },
                        {
                            type: "text",
                            text: prompt
                        }
                    ]
                }
            ]
        });

        // Extract text response
        const responseText = response.content[0].text.trim();

        // Clean potential markdown
        const cleanText = responseText
            .replace(/^```json\s*/i, "")
            .replace(/^```\s*/i, "")
            .replace(/```$/, "")
            .trim();

        // Parse JSON
        let result;
        try {
            result = JSON.parse(cleanText);
        } catch (parseErr) {
            console.error("JSON parse error:", parseErr);
            console.error("Raw response:", responseText);
            return {
                statusCode: 500,
                headers,
                body: JSON.stringify({
                    error: "Failed to parse AI response",
                    raw: responseText
                })
            };
        }

        return {
            statusCode: 200,
            headers,
            body: JSON.stringify(result)
        };

    } catch (err) {
        console.error("Function error:", err);
        return {
            statusCode: 500,
            headers,
            body: JSON.stringify({
                error: err.message || "Internal server error"
            })
        };
    }
};
