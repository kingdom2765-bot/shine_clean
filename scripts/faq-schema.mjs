// Q&A blocks are read from the rendered page so the FAQPage schema always matches
// what a visitor sees. Three markup shapes are used across the site.
const decode = value => String(value)
  .replace(/&nbsp;/g, ' ')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

export const textOf = content => decode(content
  .replace(/<\/(?:p|li|h[1-6]|div|summary|blockquote|tr|td|th)>/gi, ' ')
  .replace(/<br\s*\/?>/gi, ' ')
  .replace(/<[^>]*>/g, ''))
  .replace(/[↗→←]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const cleanQuestion = value => value.replace(/^(?:Q\d*[.)]?\s*|Q\.\s*)/, '').trim();

function entriesFromDetails(html) {
  const entries = [];
  for (const match of html.matchAll(/<details\b([^>]*)>([\s\S]*?)<\/details>/g)) {
    const attributes = match[1];
    if (!/\b(?:content-faq|faq-item)\b/.test(attributes)) continue;
    const body = match[2];
    const summary = body.match(/<summary\b[^>]*>([\s\S]*?)<\/summary>/);
    if (!summary) continue;
    const question = cleanQuestion(textOf(summary[1]));
    const answer = textOf(body.slice(summary.index + summary[0].length));
    if (question && answer) entries.push({ question, answer });
  }
  return entries;
}

function entriesFromCards(html) {
  const entries = [];
  const grid = html.match(/<div class="estimate-faq-grid">([\s\S]*?)<\/div><\/div>/);
  if (!grid) return entries;
  for (const card of grid[1].matchAll(/<article>([\s\S]*?)<\/article>/g)) {
    const heading = card[1].match(/<h3>([\s\S]*?)<\/h3>/);
    if (!heading) continue;
    const question = cleanQuestion(textOf(heading[1]));
    const answer = textOf(card[1].slice(heading.index + heading[0].length));
    if (question && answer) entries.push({ question, answer });
  }
  return entries;
}

function entriesFromQuestionList(html) {
  const entries = [];
  const pattern = /<span\b[^>]*>\s*Q\.[^<]*<\/span>\s*<h3\b[^>]*>([\s\S]*?)<\/h3>[\s\S]*?<div class="pl-7">([\s\S]*?)<\/div>/g;
  for (const match of html.matchAll(pattern)) {
    const question = cleanQuestion(textOf(match[1]));
    const answer = textOf(match[2]);
    if (question && answer) entries.push({ question, answer });
  }
  return entries;
}

export function faqEntries(html) {
  const seen = new Set();
  return [...entriesFromDetails(html), ...entriesFromCards(html), ...entriesFromQuestionList(html)]
    .filter(entry => (seen.has(entry.question) ? false : seen.add(entry.question)));
}

function buildSchema(entries) {
  if (entries.length < 2) return '';
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: entries.map(entry => ({
      '@type': 'Question',
      name: entry.question,
      acceptedAnswer: { '@type': 'Answer', text: entry.answer },
    })),
  };
  return `<script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>`;
}

export function faqSchema(html) {
  return buildSchema(faqEntries(html));
}

// 관리정보 글은 '## 자주 묻는 질문' 아래 '### 질문' + 답변 문단으로 Q&A를 씁니다.
// 렌더링된 본문에서 읽으므로 화면에 보이는 질문·답변 문장과 항상 같습니다.
export function articleFaqEntries(bodyHtml) {
  const heading = [...String(bodyHtml).matchAll(/<h2>([\s\S]*?)<\/h2>/g)]
    .find(match => /자주\s*묻는\s*질문/.test(textOf(match[1])));
  if (!heading) return [];
  const rest = String(bodyHtml).slice(heading.index + heading[0].length);
  const nextHeading = rest.search(/<h2>/);
  const section = nextHeading === -1 ? rest : rest.slice(0, nextHeading);
  const entries = [];
  for (const block of section.split(/<h3>/).slice(1)) {
    const [rawQuestion, ...answer] = block.split(/<\/h3>/);
    const question = cleanQuestion(textOf(rawQuestion));
    const text = textOf(answer.join(' '));
    if (question && text) entries.push({ question, answer: text });
  }
  return entries;
}

export function articleFaqSchema(bodyHtml) {
  return buildSchema(articleFaqEntries(bodyHtml));
}
