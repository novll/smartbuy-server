const puppeteer  = require('puppeteer-core');
const chromium   = require('@sparticuz/chromium');

let _browser = null;

/**
 * Returns a shared Puppeteer browser instance.
 * Restarts it if it has crashed.
 */
async function getBrowser() {
  if (_browser && _browser.isConnected()) return _browser;

  const executablePath = await chromium.executablePath();

  _browser = await puppeteer.launch({
    args           : chromium.args,
    defaultViewport: chromium.defaultViewport,
    executablePath,
    headless       : chromium.headless,
    ignoreHTTPSErrors: true,
  });

  _browser.on('disconnected', () => { _browser = null; });
  return _browser;
}

/**
 * Fetch a page's HTML via Puppeteer (JS-rendered).
 * Returns the HTML string or null on failure.
 */
async function fetchPage(url, waitSelector = null, timeoutMs = 20_000) {
  const browser = await getBrowser();
  const page    = await browser.newPage();

  try {
    await page.setUserAgent(
      'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36'
    );
    await page.setExtraHTTPHeaders({ 'Accept-Language': 'en-MY,en;q=0.9' });

    // Block images/fonts/media to speed up scraping
    await page.setRequestInterception(true);
    page.on('request', req => {
      const type = req.resourceType();
      if (['image', 'font', 'media', 'stylesheet'].includes(type)) req.abort();
      else req.continue();
    });

    await page.goto(url, { waitUntil: 'networkidle2', timeout: timeoutMs });

    if (waitSelector) {
      await page.waitForSelector(waitSelector, { timeout: 8000 }).catch(() => {});
    }

    return await page.content();
  } catch (err) {
    console.error('[fetchPage]', url, err.message);
    return null;
  } finally {
    await page.close().catch(() => {});
  }
}

module.exports = { getBrowser, fetchPage };
