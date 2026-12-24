// IndexNow: Bing·Copilot 등 참여 검색엔진에 새 글·수정된 페이지를 즉시 알립니다.
// 키는 비밀번호가 아니라 검증용 공개 값이므로 사이트 루트의 `{key}.txt`에 그대로 배포합니다.
// 사양: 키는 8~128자의 a-z, A-Z, 0-9, '-' 조합이며 파일 본문은 키 문자열입니다.
const keyPattern = /^[A-Za-z0-9-]{8,128}$/;
export const endpoint = 'https://api.indexnow.org/indexnow';

// 배포 직후 알릴 주요 페이지. `--all`을 주면 사이트맵의 전체 주소를 보냅니다.
export const keyPages = [
  'index.html',
  'area/gangnam.html',
  'area/seocho.html',
  'area/songpa.html',
  'area/gangdong.html',
  'area/gangseo.html',
  'area/yeongdeungpo.html',
  'area/mapo.html',
  'area/nowon.html',
  'area/eunpyeong.html',
  'area/gwanak.html',
  'p5-estimate.html',
  'opening-cleaning.html',
  'guide/faq.html',
  'hospital-law/index.html',
  'info/index.html',
  'sitemap.xml',
];

export function indexNowKey(config) {
  const key = String(config?.indexNowKey ?? '').trim();
  if (!key) return null;
  if (!keyPattern.test(key)) throw new Error('site.config.json의 indexNowKey는 8~128자의 영문·숫자·하이픈이어야 합니다.');
  return key;
}

// 배포 파이프라인이 사이트 루트에 함께 내보낼 키 파일 이름입니다.
export function indexNowKeyFile(config) {
  const key = indexNowKey(config);
  return key ? `${key}.txt` : null;
}

export function sitemapUrls(xml) {
  return [...String(xml).matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1].replace(/&amp;/g, '&'));
}

// 키 페이지 목록과 사이트맵 주소를 중복 없이 합칩니다.
export function indexNowUrls(config, { sitemap, all = false, extra = [] } = {}) {
  const base = new URL(config.siteUrl);
  const absolute = path => (/^https?:\/\//.test(path) ? path : new URL(path === 'index.html' ? './' : path, base).href);
  const listed = all && sitemap ? sitemapUrls(sitemap) : keyPages.map(absolute);
  return [...new Set([...listed, ...extra.map(absolute)])];
}

export async function submitIndexNow(urls, config, { key = indexNowKey(config), fetchImpl = globalThis.fetch } = {}) {
  if (!key) throw new Error('IndexNow 키가 설정되지 않았습니다.');
  const host = new URL(config.siteUrl).hostname;
  const body = { host, key, keyLocation: new URL(`${key}.txt`, config.siteUrl).href, urlList: urls };
  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify(body),
  });
  return { status: response.status, ok: response.status === 200 || response.status === 202, body };
}

if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  const { readFile } = await import('node:fs/promises');
  const root = new URL('../', import.meta.url);
  const config = JSON.parse(await readFile(new URL('site.config.json', root), 'utf8'));
  const all = process.argv.includes('--all');
  const dryRun = process.argv.includes('--dry-run');
  const extra = process.argv.slice(2).filter(argument => /^https?:\/\//.test(argument) || /\.html$|\.xml$/.test(argument));
  const sitemap = await readFile(new URL('sitemap.xml', root), 'utf8').catch(() => null);
  const urls = indexNowUrls(config, { sitemap, all, extra });
  if (dryRun) {
    console.log(`IndexNow ${urls.length}개 주소 (${endpoint})`);
    console.log(urls.join('\n'));
  } else {
    const result = await submitIndexNow(urls, config);
    console.log(`IndexNow ${result.status} · ${urls.length}개 주소 · key ${result.body.keyLocation}`);
    if (!result.ok) process.exitCode = 1;
  }
}
