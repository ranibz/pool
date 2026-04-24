// Pool water test strip analyzer - using Google Gemini API
// No external dependencies needed - uses native fetch

exports.handler = async (event) => {
    const headers = {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Content-Type": "application/json"
    };

    if (event.httpMethod === "OPTIONS") {
        return { statusCode: 200, headers, body: "" };
    }

    if (event.httpMethod !== "POST") {
        return {
            statusCode: 405,
            headers,
            body: JSON.stringify({ error: "Method not allowed" })
        };
    }

    try {
        const { image, mediaType } = JSON.parse(event.body);

        if (!image) {
            return {
                statusCode: 400,
                headers,
                body: JSON.stringify({ error: "No image provided" })
            };
        }

        if (!process.env.GEMINI_API_KEY) {
            return {
                statusCode: 500,
                headers,
                body: JSON.stringify({ error: "GEMINI_API_KEY not configured" })
            };
        }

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

        // Call Gemini API
        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`;

        const geminiResponse = await fetch(geminiUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                contents: [{
                    parts: [
                        {
                            inline_data: {
                                mime_type: mediaType || "image/jpeg",
                                data: image
                            }
                        },
                        {
                            text: prompt
                        }
                    ]
                }],
                generationConfig: {
                    temperature: 0.2,
                    maxOutputTokens: 8192
                }
            })
        });

        if (!geminiResponse.ok) {
            const errorText = await geminiResponse.text();
            console.error("Gemini API error:", errorText);
            return {
                statusCode: 500,
                headers,
                body: JSON.stringify({
                    error: "Gemini API error",
                    details: errorText
                })
            };
        }

        const geminiData = await geminiResponse.json();

        // Extract text from Gemini response
        const responseText = geminiData.candidates?.[0]?.content?.parts?.[0]?.text?.trim();

        if (!responseText) {
            console.error("No text in Gemini response:", JSON.stringify(geminiData));
            return {
                statusCode: 500,
                headers,
                body: JSON.stringify({
                    error: "No response from Gemini",
                    raw: geminiData
                })
            };
        }

        // Clean potential markdown
        const cleanText = responseText
            .replace(/^```json\s*/i, "")
            .replace(/^```\s*/i, "")
            .replace(/```$/, "")
            .trim();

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
