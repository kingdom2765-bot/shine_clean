import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { build } from '../scripts/build.mjs';
import { chatConfig } from '../chat-config.js';

const root = new URL('../', import.meta.url);

async function mountWidget({
  html = '<!doctype html><html><body></body></html>',
  url = 'https://www.wonnaecare.co.kr/',
  fetchImpl = async () => ({ ok: true, status: 200, json: async () => ({}) }),
  historyLength = 1,
} = {}) {
  const dom = new JSDOM(html, { url, pretendToBeVisual: true });
  const { window } = dom;
  let backCalled = 0;
  let hrefSet = null;

  const mockHistory = {
    get length() {
      return historyLength;
    },
    back() {
      backCalled++;
    },
  };
  const mockLocation = {
    get href() {
      return url;
    },
    set href(v) {
      hrefSet = v;
    },
  };

  const context = vm.createContext({
    window: new Proxy(window, {
      get(target, prop) {
        if (prop === 'history') return mockHistory;
        if (prop === 'location') return mockLocation;
        const val = target[prop];
        return typeof val === 'function' ? val.bind(target) : val;
      },
    }),
    document: window.document,
    fetch: fetchImpl,
    AbortController: window.AbortController,
    setTimeout,
    clearTimeout,
    console,
  });

  const widgetSource = await readFile(new URL('chat-widget.js', root), 'utf8');
  const mod = new vm.SourceTextModule(widgetSource, {
    context,
    identifier: 'chat-widget.js',
  });

  await mod.link(async (specifier) => {
    if (specifier === './chat-config.js') {
      const configMod = new vm.SourceTextModule(
        "export const chatConfig = { enabled: true, endpoint: 'https://api.test', maxChars: 300 };",
        { context, identifier: 'chat-config.js' }
      );
      return configMod;
    }
    throw new Error(`Unexpected import: ${specifier}`);
  });

  await mod.evaluate();
  return {
    dom,
    window,
    document: window.document,
    getBackCalled: () => backCalled,
    getHrefSet: () => hrefSet,
  };
}

test('WON-DEV-28: 상담봇 위젯이 공개 페이지에 연결되고 p5~p9에서는 제외된다', async () => {
  await build();

  const included = [
    { path: 'index.html', prefix: './' },
    { path: 'p1-hospital-regular-cleaning.html', prefix: './' },
    { path: 'opening-cleaning.html', prefix: './' },
    { path: 'p3-our-work-page-2.html', prefix: './' },
    { path: 'clinic/dermatology.html', prefix: '../' },
    { path: 'area/gangnam.html', prefix: '../' },
    { path: 'info/hospital-relocation-opening-cleaning-checklist/index.html', prefix: '../../' },
    { path: 'hospital-law/infection-control/environmental-surface-cleaning-disinfection-rules/index.html', prefix: '../../../' },
  ];

  for (const { path, prefix } of included) {
    const html = await readFile(new URL(path, root), 'utf8');
    const escapedPrefix = prefix.replace(/\./g, '\\.');
    assert.match(
      html,
      new RegExp(`<link rel="stylesheet" href="${escapedPrefix}chat-widget\\.css\\?v=[a-f0-9]{12}">`),
      `${path}: versioned chat-widget.css link missing`
    );
    assert.match(
      html,
      new RegExp(`<script type="module" src="${escapedPrefix}chat-widget\\.js"></script>`),
      `${path}: chat-widget.js module script missing`
    );
  }

  const excluded = [
    'p5-estimate.html',
    'p6-admin.html',
    'p7-clients.html',
    'p8-analytics.html',
    'p9-field.html',
  ];
  for (const path of excluded) {
    const html = await readFile(new URL(path, root), 'utf8');
    assert.doesNotMatch(html, /chat-widget\.css/, `${path}: chat-widget.css must be excluded`);
    assert.doesNotMatch(html, /chat-widget\.js/, `${path}: chat-widget.js must be excluded`);
  }
});

test('WON-DEV-28: chat-config.js 설정과 package-site.mjs 자산 목록이 유효하다', async () => {
  assert.equal(typeof chatConfig.enabled, 'boolean');
  assert.equal(chatConfig.enabled, true);
  assert.match(chatConfig.endpoint, /^https:\/\/.*chatbotReply$/);
  assert.equal(chatConfig.maxChars, 300);

  const pkgScript = await readFile(new URL('scripts/package-site.mjs', root), 'utf8');
  for (const asset of ['chat-widget.js', 'chat-widget.css', 'chat-config.js']) {
    assert.ok(pkgScript.includes(`'${asset}'`), `package-site.mjs missing ${asset}`);
  }
});

test('WON-DEV-31 (1): FAQ 버튼은 정확한 5개·순서이며 클릭 시 fetch 없이 로봇 아바타 말풍선과 링크를 표시한다', async () => {
  let fetchCalls = 0;
  const { document } = await mountWidget({
    fetchImpl: async () => {
      fetchCalls++;
      return { ok: true, status: 200, json: async () => ({}) };
    },
  });

  const faqButtons = [...document.querySelectorAll('.site-chatbot-faq-btn')];
  assert.equal(faqButtons.length, 5);
  assert.deepEqual(
    faqButtons.map((b) => b.textContent),
    [
      '담당자 연락이 잘 되나요? 하도급인가요?',
      '개원이나 이전 전 준공청소도 하나요?',
      '가능 지역이 어디인가요?',
      '기존 업체에서 바꿀 때 공백은 없나요?',
      '방문 상담이나 견적 요청은 어떻게 하나요?',
    ]
  );

  faqButtons[0].click();
  assert.equal(fetchCalls, 0);
  const userMsgs = document.querySelectorAll('.site-chatbot-msg--user');
  const botMsgs = document.querySelectorAll('.site-chatbot-msg--bot');
  assert.equal(userMsgs.length, 1);
  assert.equal(botMsgs.length, 1);
  assert.ok(botMsgs[0].querySelector('.site-chatbot-avatar svg'));
  assert.ok(botMsgs[0].querySelector('.site-chatbot-msg-links a'));
});

test('WON-DEV-31 (2): 상단 안내 문구·카운터·하단 CTA 바가 삭제되고 1줄 입력+전송 버튼만 존재한다', async () => {
  const { document } = await mountWidget();

  assert.equal(document.querySelector('.site-chatbot-notice'), null);
  assert.equal(document.querySelector('.site-chatbot-counter'), null);
  assert.equal(document.querySelector('.site-chatbot-controls'), null);
  assert.equal(document.querySelector('.site-chatbot-footer'), null);
  assert.equal(document.querySelector('.site-chatbot-cta'), null);
  assert.ok(!document.body.textContent.includes('개인정보는 입력하지 마시고'));
  assert.ok(!document.body.textContent.includes('0/300'));

  const form = document.querySelector('.site-chatbot-form');
  assert.ok(form);
  assert.equal(form.querySelectorAll('textarea').length, 0);
  assert.equal(form.querySelectorAll('input.site-chatbot-input').length, 1);
  const sendButtons = form.querySelectorAll('button.site-chatbot-send');
  assert.equal(sendButtons.length, 1);
  assert.equal(sendButtons[0].textContent, '전송');
});

test('WON-DEV-31 (3): 자유 질문 응답에서 날것 URL·경로를 제거하고 HTML 태그는 textContent로 무력화한다', async () => {
  const { document, window } = await mountWidget({
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        reply: '자세한 내용은 https://www.wonnaecare.co.kr/p5-estimate.html (/p5-estimate.html) 확인 <img src=x onerror=alert(1)>',
        showEstimateCta: true,
      }),
    }),
  });

  const input = document.querySelector('.site-chatbot-input');
  const form = document.querySelector('.site-chatbot-form');
  input.value = '견적 안내 부탁드립니다';
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 20));

  const botMsgs = document.querySelectorAll('.site-chatbot-msg--bot');
  const lastBot = botMsgs[botMsgs.length - 1];
  const bubbleText = lastBot.querySelector('.site-chatbot-bubble p').textContent;
  assert.ok(!bubbleText.includes('https://'));
  assert.ok(!bubbleText.includes('/p5-estimate.html'));
  assert.equal(lastBot.querySelector('img'), null);

  const ctaLink = lastBot.querySelector('.site-chatbot-msg-links a[href="/p5-estimate.html"]');
  assert.ok(ctaLink);
  assert.equal(ctaLink.textContent, '무료 견적 요청하기');
});

test('WON-DEV-31 (4): 초기화·FAQ 클릭·질문 전송 후에도 localStorage·sessionStorage·cookie를 사용하지 않는다', async () => {
  const { document, window } = await mountWidget({
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ reply: '안내드립니다.', showEstimateCta: false }),
    }),
  });

  document.querySelector('.site-chatbot-faq-btn').click();
  document.querySelector('.site-chatbot-input').value = '테스트 질문';
  document.querySelector('.site-chatbot-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(window.localStorage.length, 0);
  assert.equal(window.sessionStorage.length, 0);
  assert.equal(document.cookie, '');
});

test('WON-DEV-31 (5): 플로팅 버튼에 로봇 SVG가 있고 CSS에 카톡 색상·높이·모바일 16px 규칙이 적용된다', async () => {
  const { document } = await mountWidget();
  const toggle = document.querySelector('.site-chatbot-toggle');
  assert.ok(toggle);
  assert.ok(toggle.querySelector('svg'));

  const css = await readFile(new URL('chat-widget.css', root), 'utf8');
  assert.ok(css.includes('#FEE500'));
  assert.ok(css.includes('#BACEE0'));
  assert.ok(css.includes('#182a38'));
  assert.match(css, /min-height:\s*(?:5[6-9]|[6-9]\d)px/);
  assert.match(css, /@media\s*\(max-width:\s*767px\)[\s\S]*?\.site-chatbot-input[\s\S]*?font-size:\s*16px/);
  assert.ok(!css.includes('.site-chatbot-notice'));
  assert.ok(!css.includes('.site-chatbot-counter'));
  assert.ok(!css.includes('.site-chatbot-footer'));
});

test('WON-DEV-31 (6): 전용 페이지 모드([data-chatbot-page])는 플로팅 버튼 없이 본문·폼을 붙이고 뒤로가기 버튼을 연결한다', async () => {
  const pageHtml = '<!doctype html><html><body data-page="chatbot"><main class="chatbot-page" data-chatbot-page><header class="chatbot-page-header"><button class="chatbot-page-back" type="button">←</button><h1 class="chatbot-page-title">원내케어 상담봇</h1></header></main></body></html>';

  const res1 = await mountWidget({ html: pageHtml, historyLength: 2 });
  assert.equal(res1.document.querySelector('.site-chatbot-toggle'), null);
  assert.equal(res1.document.querySelector('.site-chatbot'), null);
  const pageEl = res1.document.querySelector('[data-chatbot-page]');
  assert.ok(pageEl.querySelector('.site-chatbot-body'));
  assert.equal(pageEl.querySelectorAll('.site-chatbot-faq-btn').length, 5);
  assert.ok(pageEl.querySelector('.site-chatbot-form'));

  res1.document.querySelector('.chatbot-page-back').click();
  assert.equal(res1.getBackCalled(), 1);

  const res2 = await mountWidget({ html: pageHtml, historyLength: 1 });
  res2.document.querySelector('.chatbot-page-back').click();
  assert.equal(res2.getHrefSet(), './');
});

test('WON-DEV-32 (1): 모바일 하단 바가 3버튼(무료견적요청·전화상담·챗봇상담)이고 깊이에 맞는 chatbot.html 링크를 갖는다', async () => {
  await build();
  const targets = [
    { path: 'index.html', expectedHref: './chatbot.html' },
    { path: 'area/gangnam.html', expectedHref: '../chatbot.html' },
    { path: 'clinic/dermatology.html', expectedHref: '../chatbot.html' },
    { path: 'p5-estimate.html', expectedHref: './chatbot.html' },
  ];
  for (const { path, expectedHref } of targets) {
    const html = await readFile(new URL(path, root), 'utf8');
    const dom = new JSDOM(html);
    const links = [...dom.window.document.querySelectorAll('.site-mobile-contact a')];
    assert.equal(links.length, 3, `${path}: expected 3 links in .site-mobile-contact`);
    assert.equal(links[0].textContent.trim(), '무료견적요청');
    assert.ok(links[1].textContent.trim().startsWith('전화상담'));
    assert.equal(links[2].textContent.trim(), '🤖 챗봇상담');
    assert.equal(links[2].getAttribute('href'), expectedHref);
    assert.ok(links[2].classList.contains('site-mobile-chatbot'));
  }
});

test('WON-DEV-32 (2): 전용 페이지 chatbot.html이 빌드되고 noindex·위젯 연결·자리표시자 치환·sitemap 제외를 만족한다', async () => {
  await build();
  const html = await readFile(new URL('chatbot.html', root), 'utf8');
  assert.ok(html.includes('data-chatbot-page'));
  assert.ok(html.includes('class="chatbot-page-back"'));
  assert.ok(html.includes('<meta name="robots" content="noindex'));
  assert.match(html, /chat-widget\.css\?v=[a-f0-9]{12}/);
  assert.ok(html.includes('chat-widget.js'));
  assert.ok(!html.includes('{{'));

  const sitemap = await readFile(new URL('sitemap.xml', root), 'utf8');
  assert.ok(!sitemap.includes('chatbot.html'));
});

test('WON-DEV-32 (3): 빌드된 chatbot.html을 jsdom에 올리면 플로팅 버튼 없이 전용 페이지 UI가 마운트된다', async () => {
  await build();
  const html = await readFile(new URL('chatbot.html', root), 'utf8');
  const { document } = await mountWidget({ html });
  assert.equal(document.querySelector('.site-chatbot-toggle'), null);
  const pageEl = document.querySelector('[data-chatbot-page]');
  assert.ok(pageEl);
  assert.equal(pageEl.querySelectorAll('.site-chatbot-faq-btn').length, 5);
  assert.ok(pageEl.querySelector('.site-chatbot-form'));
});

test('WON-DEV-32 (4): cta-bar.css에 3열·노란 챗봇 버튼·모바일 플로팅 숨김·p5 제외 규칙이 있다', async () => {
  const css = await readFile(new URL('cta-bar.css', root), 'utf8');
  assert.ok(css.includes('repeat(3'));
  assert.ok(css.includes('#FEE500'));
  assert.match(css, /\.site-chatbot\s*\{\s*display:\s*none\s*!important/);
  assert.ok(css.includes('body[data-page="p5-estimate"]'));
});
