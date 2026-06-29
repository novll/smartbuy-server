const cheerio = require('cheerio');
const axios   = require('axios');
const cache   = require('../utils/cache');

const SHOPEE_API = 'https://shopee.com.my/api/v4/search/search_items';

/**
 * Search Shopee MY via their internal search API.
 * Returns array of { name, price, url, image, sold, rating, shopee: true }
 */
async function searchShopee(query, limit = 10) {
  const cacheKey = `shopee:${query.toLowerCase().trim()}`;
  const cached   = cache.get(cacheKey);
  if (cached) return cached;

  try {
    const params = {
      by          : 'relevancy',
      keyword     : query,
      limit       : limit,
      newest      : 0,
      order       : 'desc',
      page_type   : 'search',
      scenario    : 'PAGE_GLOBAL_SEARCH',
      version     : 2,
    };

    const res = await axios.get(SHOPEE_API, {
      params,
      headers: {
        'User-Agent'     : 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36',
        'Referer'        : `https://shopee.com.my/search?keyword=${encodeURIComponent(query)}`,
        'X-API-SOURCE'  : 'pc',
        'Accept'        : 'application/json',
        'Accept-Language': 'en-MY,en;q=0.9',
        'If-None-Match-'  : '',
      },
      timeout: 12_000,
    });

    const items = res.data?.items ?? [];
    const results = items.slice(0, limit).map(item => {
      const d = item.item_basic;
      const priceMin = d.price     / 100000; // Shopee stores in 100000ths
      const priceMax = d.price_max / 100000;

      return {
        id     : String(d.itemid),
        name   : d.name,
        price  : Math.round(priceMin * 100) / 100,
        priceMax: Math.round(priceMax * 100) / 100,
        url    : `https://shopee.com.my/${d.name.replace(/\s+/g, '-')}-i.${d.shopid}.${d.itemid}`,
        image  : d.image ? `https://cf.shopee.com.my/file/${d.image}_tn` : null,
        sold   : d.historical_sold ?? 0,
        rating : d.item_rating?.rating_star ?? 0,
        platform: 'shopee',
      };
    });

    cache.set(cacheKey, results);
    return results;
  } catch (err) {
    console.error('[Shopee scraper]', err.message);
    return [];
  }
}

/**
 * Get the cheapest Shopee listing for a product name.
 * Returns { price, url } or null.
 */
async function getShopeeBestPrice(productName) {
  const results = await searchShopee(productName, 5);
  if (!results.length) return null;

  // Sort by price ascending, pick the cheapest that's not suspiciously low (< RM 50)
  const valid = results
    .filter(r => r.price >= 50)
    .sort((a, b) => a.price - b.price);

  return valid[0] ?? null;
}

module.exports = { searchShopee, getShopeeBestPrice };
