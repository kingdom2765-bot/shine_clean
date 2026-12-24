import { readFile } from 'node:fs/promises';
import { siteBase, pageUrl } from './seo.mjs';
import { renderMarkdown } from './info-content.mjs';

// RSS 2.0 피드. 네이버 서치어드바이저·RSS 수집기가 읽을 수 있도록
// 정보글(/info/), 법령 안내(/hospital-law/), 주요 지역·서비스 페이지를 한 파일에 담습니다.
// 네이버 서치어드바이저 RSS는 항목 수가 많으면 검증이 실패하는 사례가 있어 50건으로 제한합니다.
const MAX_ITEMS = 50;
// 한 종류가 피드를 독점하지 않도록 종류별 상한을 둡니다.
const sourceLimit = { guide: 24, info: 20, law: 14 };
// 지역·서비스 안내 페이지는 개별 게시일이 없으므로 최종 검토일을 사용합니다.
const pageReviewedAt = '2026-12-17';
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const escapeXml = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[character]));
const plain = value => String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
export const rfc822 = value => {
  const [year, month, day] = String(value).split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return `${days[date.getUTCDay()]}, ${String(day).padStart(2, '0')} ${months[month - 1]} ${year} 09:00:00 +0900`;
};

// 상단에 노출할 고정 안내 페이지. 제목·설명은 빌드된 HTML에서 그대로 읽어옵니다.
const guidePages = [
  ['area/gangnam.html', '강남구 병원청소'],
  ['area/seocho.html', '서초구 병원청소'],
  ['area/songpa.html', '송파구 병원청소'],
  ['area/gangdong.html', '강동구 병원청소'],
  ['area/gangseo.html', '강서구 병원청소'],
  ['area/yeongdeungpo.html', '영등포구 병원청소'],
  ['area/mapo.html', '마포구 병원청소'],
  ['area/nowon.html', '노원구 병원청소'],
  ['area/eunpyeong.html', '은평구 병원청소'],
  ['area/gwanak.html', '관악구 병원청소'],
  ['p1-hospital-regular-cleaning.html', '병원 정기청소 서비스 제공 범위'],
  ['service/hospital-regular-cleaning.html', '병원 정기청소'],
  ['service/area-detail-cleaning.html', '공간별 세부 집중청소'],
  ['service/hospital-deep-cleaning.html', '병원 대청소'],
  ['opening-cleaning.html', '개원 전 준공청소'],
  ['clinic/dermatology.html', '피부과 청소'],
  ['clinic/plastic-surgery.html', '성형외과 청소'],
  ['clinic/dentistry.html', '치과 청소'],
  ['clinic/obstetrics-gynecology.html', '산부인과 청소'],
  ['clinic/korean-medicine.html', '한의원 청소'],
  ['p4-change-guide.html', '병원청소 업체 교체 안내'],
  ['guide/cost.html', '병원청소 비용 산정 기준'],
  ['guide/faq.html', '병원청소 자주 묻는 질문'],
];

const categoryOf = path => {
  const [type] = path.split('/');
  if (type === 'area') return '지역별 병원청소';
  if (type === 'clinic') return '진료과별 청소';
  if (type === 'service') return '병원청소 서비스';
  if (type === 'guide') return '병원청소 정보';
  return '원내케어 안내';
};

const metaOf = html => {
  const title = html.match(/<title>(.*?)<\/title>/s)?.[1] || '';
  const description = html.match(/<meta name="description" content="([^"]*)"/)?.[1] || '';
  return { title: plain(title), description: plain(description) };
};

export async function rssItems(root, infoPosts = [], lawPosts = []) {
  const items = [];
  for (const [path, label] of guidePages) {
    const html = await readFile(new URL(path, root), 'utf8').catch(error => { if (error.code === 'ENOENT') return ''; throw error; });
    if (!html) continue;
    const { description } = metaOf(html);
    items.push({ kind: 'guide', title: label, link: path, description, date: pageReviewedAt, category: categoryOf(path) });
  }
  for (const post of infoPosts) {
    if (post.status !== 'published' || !post.published_at) continue;
    items.push({
      kind: 'info',
      title: post.title,
      link: `info/${post.slug}/`,
      description: plain(post.summary || post.meta_description),
      content: renderMarkdown(post.body_markdown || ''),
      date: post.updated_at || post.published_at,
      category: '병원청소 관리정보',
    });
  }
  for (const post of lawPosts) {
    if (post.status !== 'published' || !post.published_at) continue;
    items.push({
      kind: 'law',
      title: post.title,
      link: `hospital-law/${post.category}/${post.slug}/`,
      description: plain(post.summary || post.meta_description),
      content: renderMarkdown(post.body_markdown || ''),
      date: post.updated_at || post.published_at,
      category: '환경관리 법령·지침',
    });
  }
  const limit = kind => items.filter(item => item.kind === kind).slice(0, sourceLimit[kind]);
  return [...limit('guide'), ...limit('info'), ...limit('law')]
    .sort((a, b) => b.date.localeCompare(a.date) || a.link.localeCompare(b.link))
    .slice(0, MAX_ITEMS);
}

export async function rssFeed(root, config, infoPosts, lawPosts) {
  const base = siteBase(config.siteUrl);
  if (!base) return null;
  const items = await rssItems(root, infoPosts, lawPosts);
  const displayName = config.legalName ? `${config.businessName}(${config.legalName})` : config.businessName;
  const latest = items.reduce((max, item) => (item.date > max ? item.date : max), pageReviewedAt);
  const body = items.map(item => [
    '  <item>',
    `    <title>${escapeXml(item.title)}</title>`,
    `    <link>${escapeXml(pageUrl(base, item.link))}</link>`,
    `    <guid isPermaLink="true">${escapeXml(pageUrl(base, item.link))}</guid>`,
    `    <description>${escapeXml(item.description)}</description>`,
    `    <category>${escapeXml(item.category)}</category>`,
    `    <pubDate>${rfc822(item.date)}</pubDate>`,
    ...(item.content ? [`    <content:encoded><![CDATA[${String(item.content).replaceAll(']]>', ']]]]><![CDATA[>')}]]></content:encoded>`] : []),
    '  </item>',
  ].join('\n')).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
<channel>
  <title>${escapeXml(`${displayName} 병원청소 소식`)}</title>
  <link>${escapeXml(base)}</link>
  <description>${escapeXml('서울·경기 병원·의원의 정기청소, 공간별 집중청소, 대청소와 업체교체 안내, 환경관리 정보를 모아 전합니다.')}</description>
  <language>ko</language>
  <lastBuildDate>${rfc822(latest)}</lastBuildDate>
  <generator>wonnae-care-rss</generator>
  <atom:link href="${escapeXml(new URL('rss.xml', base).href)}" rel="self" type="application/rss+xml"/>
${body}
</channel>
</rss>
`;
}
