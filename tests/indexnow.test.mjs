import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from '../scripts/build.mjs';
import { indexNowKey, indexNowKeyFile, indexNowUrls, keyPages, sitemapUrls, submitIndexNow, endpoint } from '../scripts/indexnow.mjs';

const root = new URL('../', import.meta.url);
const config = JSON.parse(await readFile(new URL('site.config.json', root), 'utf8'));

test('IndexNow key is a public verification value and its file ships with the build', async () => {
  const key = indexNowKey(config);
  assert.match(key, /^[A-Za-z0-9-]{8,128}$/);
  assert.equal(indexNowKeyFile(config), `${key}.txt`);
  assert.equal(indexNowKey({}), null, 'no key is configured without site config');
  assert.throws(() => indexNowKey({ indexNowKey: 'too short' }), /indexNowKey/);
  assert.throws(() => indexNowKey({ indexNowKey: 'has_underscore_1234' }), /indexNowKey/);

  const outputs = await build();
  assert.ok(outputs.includes(`${key}.txt`), 'build lists the key file for deployment');
  const body = await readFile(new URL(`${key}.txt`, root), 'utf8');
  assert.equal(body.trim(), key, 'key file contains only the key string');
});

test('IndexNow submission targets the live host with the key file location', async () => {
  const urls = indexNowUrls(config, { sitemap: '<urlset><url><loc>https://www.wonnaecare.co.kr/index.html</loc></url></urlset>' });
  for (const path of ['index.html', 'area/gangnam.html', 'area/seocho.html', 'area/songpa.html', 'area/gangdong.html', 'p5-estimate.html', 'guide/faq.html', 'hospital-law/index.html', 'info/index.html', 'sitemap.xml']) {
    const expected = path === 'index.html' ? config.siteUrl : new URL(path, config.siteUrl).href;
    assert.ok(urls.includes(expected), path);
  }
  assert.equal(urls.length, new Set(urls).size, 'URLs are not duplicated');
  assert.equal(keyPages.length, urls.length);
  const all = indexNowUrls(config, { sitemap: '<urlset><url><loc>https://www.wonnaecare.co.kr/a.html</loc></url><url><loc>https://www.wonnaecare.co.kr/b.html</loc></url></urlset>', all: true });
  assert.deepEqual(all, ['https://www.wonnaecare.co.kr/a.html', 'https://www.wonnaecare.co.kr/b.html']);
  assert.deepEqual(sitemapUrls('<urlset><url><loc>https://example.com/x?y=1&amp;z=2</loc></url></urlset>'), ['https://example.com/x?y=1&z=2']);

  let request;
  const result = await submitIndexNow(urls, config, { fetchImpl: async (url, options) => { request = { url, options }; return { status: 202 }; } });
  assert.equal(request.url, endpoint);
  assert.equal(request.options.method, 'POST');
  const payload = JSON.parse(request.options.body);
  assert.equal(payload.host, 'www.wonnaecare.co.kr');
  assert.equal(payload.key, indexNowKey(config));
  assert.equal(payload.keyLocation, new URL(`${indexNowKey(config)}.txt`, config.siteUrl).href);
  assert.deepEqual(payload.urlList, urls);
  assert.equal(result.status, 202);
  assert.equal(result.ok, true);
});
