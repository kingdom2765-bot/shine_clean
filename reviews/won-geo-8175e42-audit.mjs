// Read-only acceptance audit. Run after npm run build from the repository root.
import { readFile, readdir, access, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { JSDOM } from 'jsdom';
import { parse } from 'yaml';
import { publicPages } from '../scripts/seo.mjs';

const base = '17acd32';
const read = p => readFile(p, 'utf8');
const doc = async p => new JSDOM(await read(p), { url: 'https://www.wonnaecare.co.kr/' + p }).window.document;
const old = p => execFileSync('git', ['show', `${base}:${p}`], { encoding: 'utf8', maxBuffer: 8e6 });
const front = text => parse(text.split(/^---\s*$/m)[1]);
const result = { commit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), jsonLdBlocks: 0, missingTargets: [], bannedPublicTerms: [], priceTerms: [], hallucinatedTerms: [], work: [], trust: [], keywordMatrix: [], articles: [], protected: [], unchanged: [] };
result.googleTagRegressions = [];
for (const p of publicPages) {
  const d = await doc(p);
  const countTags = html => (html.match(/<script[^>]+src="https:\/\/www\.googletagmanager\.com\/gtm\.js\?id=AW-950149804"/g)||[]).length;
  const beforeTags = countTags(old(p)), afterTags = countTags(await read(p));
  if (afterTags > beforeTags) result.googleTagRegressions.push({p,beforeTags,afterTags});
  for (const s of d.querySelectorAll('script[type="application/ld+json"]')) { JSON.parse(s.textContent); result.jsonLdBlocks++; }
  const visible = d.documentElement.outerHTML.replace(/\s(?:href|src|srcset|action)="[^"]*"/g, '');
  const bad = visible.match(/\bISO\b|살균|sanitation|sterile|disinfect|보험|시안용/gi);
  if (bad) result.bannedPublicTerms.push({ p, matches: bad });
  for (const a of d.querySelectorAll('a[href],img[src]')) {
    const v = a.getAttribute(a.hasAttribute('href') ? 'href' : 'src');
    if (!v || v === '#' || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(v)) continue;
    const u = new URL(v, d.URL);
    const file = decodeURIComponent(u.pathname.slice(1)) + (u.pathname.endsWith('/') ? 'index.html' : '');
    try {
      await access(file);
      if (u.hash && file.endsWith('.html')) {
        const target = await doc(file);
        if (!target.getElementById(decodeURIComponent(u.hash.slice(1)))) result.missingTargets.push({ p, v, kind: 'hash' });
      }
    } catch { result.missingTargets.push({ p, v, kind: 'file' }); }
  }
  d.querySelectorAll('script,style').forEach(n => n.remove());
  const walker = d.createTreeWalker(d.body, 4);
  const textNodes = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode.textContent);
  const text = textNodes.join(' ');
  // Do not confuse the numbered heading "Area 04 원내 화장실" with a price.
  if (/[0-9][0-9,]*\s*(만)?원(?![가-힣])|만원|[0-9]원대/.test(text)) result.priceTerms.push(p);
  if (/109곳|109개|42곳|분당/.test(text)) result.hallucinatedTerms.push(p);
}
for (const name of await readdir('pages/work')) {
  const p = 'pages/work/' + name;
  const d = await doc('work/' + name);
  const s = await read(p);
  const prev = new JSDOM(old(p)).window.document;
  const fields = Object.fromEntries([...d.querySelectorAll('.work-story-overview>div')].map(n => [n.querySelector('dt').textContent,n.querySelector('dd').textContent]));
  const photos = d.querySelectorAll('.work-story-photos figure').length;
  const priorPhotos = [...prev.querySelectorAll('.work-story-photos img')].map(n=>n.getAttribute('src'));
  const nowPhotos = [...new JSDOM(s).window.document.querySelectorAll('.work-story-photos img')].map(n=>n.getAttribute('src'));
  const priorScope = [...prev.querySelectorAll('.work-story-overview>div')].find(n=>n.querySelector('dt')?.textContent === '주요 작업')?.querySelector('dd')?.textContent;
  result.work.push({ p, fields, photos, photoCountMatches: fields['사진 수'] === `${photos}장`, photosUnchanged: JSON.stringify(priorPhotos) === JSON.stringify(nowPhotos), scopeUnchanged: priorScope === fields['작업 범위'], visitTodo: s.includes('TODO: 방문 주기 확인 후 입력'), periodTodo: s.includes('TODO: 관리 기간 확인 후 입력'), regionTodo: s.includes('TODO: 지역(구·동) 확인 후 입력'), emptyFields: [...d.querySelectorAll('.work-story-overview dd')].filter(n=>!n.textContent.trim()).length });
}
for (const p of ['index.html','area/gangnam.html','area/seocho.html','area/songpa.html']) {
  const d = await doc(p); const n = d.querySelector('.trust-strip');
  result.trust.push({ p, blocks: d.querySelectorAll('.trust-strip').length, unresolved: n?.textContent.includes('{{'), text: n?.textContent.replace(/\s+/g,' ').trim() });
}
const mappings = [
  ['clinic/dentistry.html','서초 치과 청소 업체'], ['clinic/dentistry.html','강남 치과 청소 업체'], ['clinic/korean-medicine.html','강남 한의원 청소 업체'],
  ['area/gangnam.html','강남 병원청소 업체'], ['area/gangnam.html','강남구 병원청소 업체 추천'], ['area/seocho.html','서초 병원청소 업체'], ['area/songpa.html','송파 병원청소 업체'], ['service/hospital-regular-cleaning.html','강남 병원 정기청소 업체'], ['clinic/dermatology.html','강남 피부과 청소 업체'], ['area/gangnam.html','강남 병원 야간청소 업체'], ['service/hospital-regular-cleaning.html','강남 병원 야간청소 업체']
];
for (const [p,k] of mappings) {
  const d = await doc(p);
  const title = d.title, h1 = d.querySelector('h1').textContent, meta = d.querySelector('meta[name=description]').content;
  result.keywordMatrix.push({ p, keyword:k, title:title.includes(k), h1:h1.includes(k), meta:meta.includes(k), titleOrH1:title.includes(k)||h1.includes(k) });
}
for (const id of ['052','083','093','113','133','149','166']) {
  const p = `content/info/wn-${id}.md`; const s = await read(p); const f = front(s); const prev = front(old(p));
  const d = await doc(`info/${f.slug}/index.html`);
  const keyword = ['052','093','166'].includes(id) ? '서초 치과 청소 업체' : ['083','149'].includes(id) ? '강남 한의원 청소 업체' : '강남 치과 청소 업체';
  result.articles.push({ p, keyword, title:d.title.includes(keyword), h1:d.querySelector('h1').textContent.includes(keyword), meta:d.querySelector('meta[name=description]').content.includes(keyword), lawLinks:[...d.querySelectorAll('main a[href]')].map(n=>n.getAttribute('href')).filter(v=>v.includes('/hospital-law/')), stableIdentity:['id','slug','status'].every(k=>f[k]===prev[k]), firstSentence:s.split(/^---\s*$/m)[2].trim().split('\n')[0], faqSchemas:[...d.querySelectorAll('script[type="application/ld+json"]')].filter(n=>n.textContent.includes('FAQPage')).length });
}
for (const p of ['site.config.json','data/public-clients.json','data/work-cases.json','content/info/wn-001.md','content/info/wn-092.md','content/info/wn-155.md']) result.unchanged.push({p,unchanged:(await read(p)).replaceAll('\r\n','\n')===old(p).replaceAll('\r\n','\n')});
for (const p of ['pages/index.html']) {
  const d = new JSDOM(await read(p)).window.document, prev = new JSDOM(old(p)).window.document;
  result.protected.push({p,title:d.title===prev.title,h1:d.querySelector('h1').textContent===prev.querySelector('h1').textContent});
}
await writeFile('reviews/won-geo-8175e42-audit.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({commit:result.commit,jsonLdBlocks:result.jsonLdBlocks,missingTargets:result.missingTargets,bannedPublicTerms:result.bannedPublicTerms,priceTerms:result.priceTerms,hallucinatedTerms:result.hallucinatedTerms,workCount:result.work.length,photos:result.work.reduce((a,w)=>a+w.photos,0),regionTodos:result.work.filter(w=>w.regionTodo).length,workFailures:result.work.filter(w=>!w.photoCountMatches||!w.photosUnchanged||!w.scopeUnchanged||!w.visitTodo||!w.periodTodo||w.emptyFields),keywordMatrix:result.keywordMatrix,articles:result.articles,unchanged:result.unchanged,protected:result.protected},null,2));
