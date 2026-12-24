import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { build } from '../scripts/build.mjs';
import { crawlerPolicy, crawlerAgents, disallowedPaths, publicPages } from '../scripts/seo.mjs';
import { rssFeed, rfc822 } from '../scripts/rss.mjs';

const root = new URL('../', import.meta.url);
const config = JSON.parse(await readFile(new URL('site.config.json', root), 'utf8'));
const base = new URL(config.siteUrl).href;

test('robots.txt allows the search and AI answer crawlers explicitly while blocking admin screens', async () => {
  const { robots } = crawlerPolicy(config, publicPages);
  for (const agent of ['Googlebot', 'Yeti', 'Daum', 'Bingbot', 'OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'Claude-SearchBot', 'ClaudeBot', 'Google-Extended', 'Applebot-Extended']) {
    assert.ok(crawlerAgents.includes(agent), `${agent}: 목록 포함`);
    const group = robots.split('\n\n').find(block => block.startsWith(`User-agent: ${agent}\n`));
    assert.ok(group, `${agent}: 개별 그룹`);
    assert.match(group, /^Allow: \/$/m, `${agent}: 전체 허용`);
    for (const path of disallowedPaths) assert.match(group, new RegExp(`^Disallow: ${path}$`, 'm'), `${agent}: ${path} 제외`);
  }
  for (const path of ['/p6-admin.html', '/p7-clients.html', '/p8-analytics.html']) assert.ok(disallowedPaths.includes(path), path);
  assert.match(robots, /\nUser-agent: \*\nAllow: \//);
  assert.match(robots, /^Sitemap: https:\/\/www\.wonnaecare\.co\.kr\/sitemap\.xml$/m);
  assert.match(robots, /^Sitemap: https:\/\/www\.wonnaecare\.co\.kr\/rss\.xml$/m);
  assert.doesNotMatch(robots, /^Disallow: \/$/m, '사이트 전체를 막지 않는다');
  // 빌드된 robots.txt도 같은 규칙이어야 합니다.
  assert.equal((await readFile(new URL('robots.txt', root), 'utf8')).replace(/\r\n/g, '\n').trim(), robots.trim());
});

test('built rss.xml is a valid RSS 2.0 feed of published information and key district pages', async () => {
  await build();
  const xml = await readFile(new URL('rss.xml', root), 'utf8');
  const doc = new JSDOM(xml, { contentType: 'text/xml' }).window.document;
  assert.equal(doc.querySelector('parsererror'), null, 'XML 파싱 오류 없음');
  const channel = doc.querySelector('rss > channel');
  assert.equal(doc.querySelector('rss').getAttribute('version'), '2.0');
  assert.match(channel.querySelector('title').textContent, /원내케어/);
  assert.equal(channel.querySelector('link').textContent, base);
  assert.equal(channel.querySelector('language').textContent, 'ko');
  assert.match(channel.querySelector('atom\\:link, link[rel="self"]')?.getAttribute('href') || 'https://www.wonnaecare.co.kr/rss.xml', /rss\.xml$/);

  const items = [...channel.querySelectorAll('item')];
  assert.ok(items.length > 0 && items.length <= 50, `항목 수 ${items.length}`);
  const links = items.map(item => item.querySelector('link').textContent);
  assert.equal(new Set(links).size, links.length, '중복 링크 없음');
  const rfc822Pattern = /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} 09:00:00 \+0900$/;
  for (const item of items) {
    const link = item.querySelector('link').textContent;
    const date = item.querySelector('pubDate').textContent;
    assert.ok(link.startsWith(base), `${link}: 같은 도메인`);
    assert.equal(item.querySelector('guid').textContent, link, `${link}: guid`);
    assert.ok(item.querySelector('description').textContent.trim().length > 10, `${link}: 설명`);
    assert.match(date, rfc822Pattern, `${link}: pubDate`);
    // 피드에 담긴 페이지는 실제로 생성된 문서여야 합니다.
    const path = new URL(link).pathname.replace(/^\//, '');
    const file = path === '' ? 'index.html' : path.endsWith('/') ? `${path}index.html` : path;
    await access(new URL(file, root));
  }
  for (const path of ['area/gangnam.html', 'service/hospital-regular-cleaning.html']) assert.ok(links.includes(new URL(path, base).href), path);
  assert.ok(links.some(link => /\/info\//.test(link)), '정보글 포함');
  assert.ok(links.some(link => /\/hospital-law\//.test(link)), '법령 안내 포함');
  assert.ok(items.some(item => item.querySelector('content\\:encoded, encoded')), '본문이 담긴 항목이 있다');
});

test('rss feed is only produced for a configured public domain and renders RFC 822 dates', async () => {
  assert.equal(await rssFeed(root, { ...config, siteUrl: null }, [], []), null);
  assert.equal(rfc822('2026-12-17'), 'Thu, 17 Dec 2026 09:00:00 +0900');
  assert.equal(rfc822('2026-01-01'), 'Thu, 01 Jan 2026 09:00:00 +0900');
  const feed = await rssFeed(root, config, [], []);
  assert.match(feed, /<title>원내케어\(샤인크린환경\) 병원청소 소식<\/title>/);
  assert.match(feed, /<link>https:\/\/www\.wonnaecare\.co\.kr\/<\/link>/);
  // 같은 입력으로 다시 만들어도 결과가 같아야 합니다(수집기 캐시 안정성).
  assert.equal(await rssFeed(root, config, [], []), feed);
  assert.doesNotMatch(feed, /<lastBuildDate>.*GMT/);
});

test('every district page links its local notes and waste guidance with resolvable internal links', async () => {
  for (const slug of ['gangnam', 'seocho', 'songpa', 'gangdong', 'gangseo', 'yeongdeungpo', 'mapo', 'nowon', 'eunpyeong', 'gwanak']) {
    const html = await readFile(new URL(`area/${slug}.html`, root), 'utf8');
    const doc = new JSDOM(html, { url: `https://example.com/shine/area/${slug}.html` }).window.document;
    assert.ok(doc.querySelector('.area-facts'), `${slug}: 지역 개요`);
    assert.ok(doc.querySelectorAll('.area-notes article').length >= 4, `${slug}: 생활권 노트`);
    assert.match(doc.body.textContent, /의료폐기물/);
    assert.match(doc.body.textContent, /거래 관계를 의미하지 않습니다/);
    for (const anchor of doc.querySelectorAll('main a[href]')) {
      const href = anchor.getAttribute('href');
      if (/^(?:tel:|https?:\/\/)/.test(href) || href.startsWith('#')) continue;
      const url = new URL(href, doc.URL);
      const file = url.pathname.replace(/^\/shine\//, '').replace(/\/$/, '/index.html');
      await access(new URL(file, root)).catch(() => assert.fail(`${slug}: 없는 링크 ${href}`));
    }
  }
});
