const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const app = express();
const PORT = process.env.PORT || 10000;
const GOOGLE_TRANSLATE_API_KEY = process.env.GOOGLE_TRANSLATE_API_KEY;

app.use(helmet());
app.use(express.json({ limit: "20kb" }));

app.use("/translate", rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false
}));

app.get("/", (req, res) => {
  res.json({ ok: true, service: "JA Keyboard Translation API" });
});

app.post("/translate", async (req, res) => {
  try {
    if (!GOOGLE_TRANSLATE_API_KEY) {
      return res.status(503).json({ error: "Translation service is not configured." });
    }

    const text = typeof req.body.text === "string" ? req.body.text.trim() : "";
    const target = typeof req.body.target === "string" ? req.body.target.trim() : "";
    const source = typeof req.body.source === "string" ? req.body.source.trim() : "";

    if (!text || !target) {
      return res.status(400).json({ error: "Both text and target are required." });
    }
    if (text.length > 5000) {
      return res.status(413).json({ error: "Text is too long. Maximum is 5000 characters." });
    }
    if (!/^[a-zA-Z-]{2,12}$/.test(target) || (source && !/^[a-zA-Z-]{2,12}$/.test(source))) {
      return res.status(400).json({ error: "Invalid language code." });
    }

    const body = { q: text, target: target, format: "text" };
    if (source && source.toLowerCase() !== "auto") body.source = source;

    const response = await fetch(
      "https://translation.googleapis.com/language/translate/v2?key=" +
      encodeURIComponent(GOOGLE_TRANSLATE_API_KEY),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      }
    );

    const data = await response.json();
    if (!response.ok) {
      return res.status(502).json({
        error: data && data.error && data.error.message
          ? data.error.message
          : "Translation provider request failed."
      });
    }

    const translatedText =
      data && data.data && data.data.translations &&
      data.data.translations[0] && data.data.translations[0].translatedText;

    if (typeof translatedText !== "string") {
      return res.status(502).json({ error: "No translation was returned." });
    }

    return res.json({
      translatedText: translatedText,
      detectedSourceLanguage:
        data.data.translations[0].detectedSourceLanguage || null
    });
  } catch (error) {
    return res.status(500).json({ error: "Server error while translating." });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("JA Keyboard Translation API listening on port " + PORT);
});
