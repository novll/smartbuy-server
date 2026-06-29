const axios = require('axios');
const cache = require('../utils/cache');

const LAZADA_API = 'https://www.lazada.com.my/catalog/';

/**
 * Search Lazada MY via their internal search endpoint.
 * Returns array of { name, price, url, image, sold, rating, platform: 'lazada' }
 */
async function searchLazada(query, limit = 10) {
  const cacheKey = `lazada:${query.toLowerCase().trim()}`;
  const cached   = cache.get(cacheKey);
  if (cached) return cached;

  try {
    const res = await axios.get(LAZADA_API, {
      params: {
        q       : query,
        catalog_redirect_tag: 'true',
        page    : 1,
        sort    : 0,
      },
      headers: {
        'User-Agent'     : 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36',
        'Accept'         : 'application/json, text/plain, */*',
        'Accept-Language': 'en-MY,en;q=0.9',
        'Referer'        : 'https://www.lazada.com.my/',
        'x-lazada-market': 'MY',
      },
      timeout: 12_000,
    });

    // Lazada returns HTML; the data is embedded in a __NEXT_DATA__ or window.__moduleData__ script
    // We parse it out with a regex
    const html  = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
    const match = html.match(/window\.__moduleData__\s*=\s*(\{.*?\});\s*<\/script>/s)
                || html.match(/"mods":\{"listItems":(\[.*?\])/s);

    let items = [];

    if (match) {
      try {
        // Try to parse listItems array
        const raw    = match[1];
        const parsed = JSON.parse(raw);
        // Navigate: parsed.data.root.fields.mods.listItems  OR direct array
        const listItems = Array.isArray(parsed)
          ? parsed
          : parsed?.data?.root?.fields?.mods?.listItems
          ?? parsed?.listItems
          ?? [];
        items = listItems;
      } catch { /* fallback below */ }
    }

    if (!items.length) {
      // Fallback: try __NEXT_DATA__
      const nd = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
      if (nd) {
        try {
          const obj = JSON.parse(nd[1]);
          items = obj?.props?.pageProps?.mods?.listItems ?? [];
        } catch { /* ignore */ }
      }
    }

    const results = items.slice(0, limit).map(item => ({
      id      : String(item.itemId || item.productId || Math.random()),
      name    : item.name   || item.title || '',
      price   : parseFloat((item.price || item.salePrice || '0').toString().replace(/[^\d.]/g, '')) || 0,
      url     : item.productUrl
                  ? (item.productUrl.startsWith('http') ? item.productUrl : `https://www.lazada.com.my${item.productUrl}`)
                  : `https://www.lazada.com.my/catalog/?q=${encodeURIComponent(query)}`,
      image   : item.image || null,
      sold    : item.review || 0,
      rating  : parseFloat(item.ratingScore || 0),
      platform: 'lazada',
    })).filter(r => r.name && r.price > 0);

    cache.set(cacheKey, results);
    return results;
  } catch (err) {
    console.error('[Lazada scraper]', err.message);
    return [];
  }
}

/**
 * Get the cheapest Lazada listing for a product name.
 * Returns { price, url } or null.
 */
async function getLazadaBestPrice(productName) {
  const results = await searchLazada(productName, 5);
  if (!results.length) return null;

  const valid = results
    .filter(r => r.price >= 50)
    .sort((a, b) => a.price - b.price);

  return valid[0] ?? null;
}

module.exports = { searchLazada, getLazadaBestPrice };
