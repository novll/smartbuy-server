const express = require('express');
const router  = express.Router();
const axios   = require('axios');

/**
 * POST /api/ai/chat
 * Body: { messages: [...], systemExtra?: string }
 * Proxies to Anthropic Claude, returns the reply text + optional product suggestions.
 */
router.post('/chat', async (req, res) => {
  const { messages, systemExtra } = req.body;

  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'messages array required' });
  }
  if (messages.length > 50) {
    return res.status(400).json({ error: 'Too many messages in history' });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'AI service not configured' });
  }

  // Sanitise messages — only allow role + content strings
  const clean = messages
    .filter(m => m.role && typeof m.content === 'string')
    .map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content.slice(0, 2000) }));

  const systemPrompt = `You are SmartBuy AI, a friendly Malaysian tech shopping assistant. You help users find the best phones, laptops, and tablets available in Malaysia on Shopee and Lazada.

All prices are in Malaysian Ringgit (RM). Be conversational, concise (max 3 short paragraphs), and genuinely helpful. Use occasional Bahasa Malaysia words (like "bagus", "best", "murah", "lah", "weh", "boleh") to feel local and friendly.

When recommending specific products, include ONLY a JSON block at the end — no extra text after it:
<products>["Exact Product Name 1","Exact Product Name 2"]</products>

${systemExtra || ''}`;

  try {
    const anthropicRes = await axios.post(
      'https://api.anthropic.com/v1/messages',
      {
        model      : 'claude-sonnet-4-6',
        max_tokens : 800,
        system     : systemPrompt,
        messages   : clean,
      },
      {
        headers: {
          'x-api-key'        : apiKey,
          'anthropic-version': '2023-06-01',
          'content-type'     : 'application/json',
        },
        timeout: 30_000,
      }
    );

    const text  = anthropicRes.data?.content?.[0]?.text ?? '';

    // Extract product suggestions
    const match    = text.match(/<products>([\s\S]*?)<\/products>/);
    let products   = [];
    let cleanText  = text;

    if (match) {
      try { products = JSON.parse(match[1]); } catch { /* ignore */ }
      cleanText = text.replace(/<products>[\s\S]*?<\/products>/, '').trim();
    }

    res.json({ reply: cleanText, products: products.slice(0, 4) });
  } catch (err) {
    console.error('[/api/ai/chat]', err.response?.data || err.message);
    res.status(502).json({ error: 'AI request failed', detail: err.message });
  }
});

module.exports = router;
