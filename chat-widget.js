import { chatConfig } from './chat-config.js';

const CHATBOT_NAME = '원내케어 상담봇';
const SAFE_FALLBACK_REPLY = '정확한 내용은 담당자가 확인 후 빠르게 연락드리겠습니다. 아래 무료 견적 요청에서 지역, 평수, 주 몇 회를 남겨주시면 확인해 안내드리겠습니다.';
const RATE_LIMIT_REPLY = '지금 상담 요청이 많습니다. 무료 견적 요청 페이지에서 바로 문의를 남겨주세요.';
const MAX_HISTORY_TURNS = 4;
const REQUEST_TIMEOUT_MS = 12000;

const FAQ_ITEMS = [
  {
    id: 'contact_direct',
    question: '담당자 연락이 잘 되나요? 하도급인가요?',
    answer: '원내케어는 직영 운영 체제로, 대표번호(010-8781-3412)와 담당자가 직접 소통합니다. 문제가 생겼을 때 하청을 거쳐 전달이 늦어지지 않도록 현장을 직접 챙기고 있습니다.',
    links: [{ label: '무료 견적 요청하기', href: '/p5-estimate.html' }],
  },
  {
    id: 'opening',
    question: '개원이나 이전 전 준공청소도 하나요?',
    answer: '네, 개원이나 이전, 리모델링 전 준공청소도 상담 가능합니다. 분진과 보양재 제거, 마감 후 입주 전 정리 등 일정에 맞춰 범위를 조율합니다. 상세 내용은 개원 준공청소 안내 페이지 또는 무료 견적 요청에서 확인하실 수 있습니다.',
    links: [
      { label: '개원 청소 보기', href: '/opening-cleaning.html' },
      { label: '무료 견적 요청하기', href: '/p5-estimate.html' },
    ],
  },
  {
    id: 'area',
    question: '가능 지역이 어디인가요?',
    answer: '서울과 경기 지역을 중심으로 서비스하고 있습니다. 강남, 서초, 송파, 강동, 강서, 영등포, 마포, 노원, 은평, 관악구를 비롯해 서울·경기 주요 지역 상담이 가능합니다. 원하시는 지역과 평수, 주 몇 회 관리를 생각하시는지 알려주시거나 아래 견적 페이지에서 남겨주시면 담당자가 확인 후 안내드립니다.',
    links: [{ label: '무료 견적 요청하기', href: '/p5-estimate.html' }],
  },
  {
    id: 'switch_vendor',
    question: '기존 업체에서 바꿀 때 공백은 없나요?',
    answer: '기존 업체 이용 중 교체 상담도 많이 진행합니다. 불편하셨던 점과 희망 시작일을 알려주시면 공백 없이 전환할 수 있도록 일정을 맞춰 드립니다.',
    links: [{ label: '무료 견적 요청하기', href: '/p5-estimate.html' }],
  },
  {
    id: 'contact',
    question: '방문 상담이나 견적 요청은 어떻게 하나요?',
    answer: '무료 견적 요청 페이지에서 지역, 평수, 주 몇 회, 화장실 포함 여부, 연락처와 이메일을 남겨주시면 접수 확인 메일과 함께 담당자가 확인 후 빠르게 연락드립니다. 빠른 전화 문의를 원하시면 대표번호 010-8781-3412로 직접 연락하실 수 있습니다.',
    links: [{ label: '무료 견적 요청하기', href: '/p5-estimate.html' }],
  },
];

function stripRawUrls(text) {
  if (typeof text !== 'string') return '';
  return text
    .replace(/\(\s*(?:https?:\/\/|www\.)[^\s)]+\s*\)/gi, '')
    .replace(/\(\s*\/[a-z0-9][a-z0-9/-]*\.html?\s*\)/gi, '')
    .replace(/(?:https?:\/\/|www\.)[^\s)]+/gi, '')
    .replace(/(^|[\s(])\/[a-z0-9][a-z0-9/-]*\.html?/gi, '$1')
    .replace(/\(\s*\)/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+([.,!?])/g, '$1')
    .trim();
}

function createRobotIcon(size = 24) {
  const svgNs = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNs, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.9');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const antenna = document.createElementNS(svgNs, 'path');
  antenna.setAttribute('d', 'M12 3v3');
  const tip = document.createElementNS(svgNs, 'circle');
  tip.setAttribute('cx', '12');
  tip.setAttribute('cy', '2.5');
  tip.setAttribute('r', '1');
  tip.setAttribute('fill', 'currentColor');

  const head = document.createElementNS(svgNs, 'rect');
  head.setAttribute('x', '4');
  head.setAttribute('y', '6');
  head.setAttribute('width', '16');
  head.setAttribute('height', '14');
  head.setAttribute('rx', '4');

  const leftEye = document.createElementNS(svgNs, 'circle');
  leftEye.setAttribute('cx', '9.5');
  leftEye.setAttribute('cy', '12');
  leftEye.setAttribute('r', '1.1');
  leftEye.setAttribute('fill', 'currentColor');

  const rightEye = document.createElementNS(svgNs, 'circle');
  rightEye.setAttribute('cx', '14.5');
  rightEye.setAttribute('cy', '12');
  rightEye.setAttribute('r', '1.1');
  rightEye.setAttribute('fill', 'currentColor');

  const smile = document.createElementNS(svgNs, 'path');
  smile.setAttribute('d', 'M9.5 16c1.4 1.1 3.6 1.1 5 0');

  svg.append(antenna, tip, head, leftEye, rightEye, smile);
  return svg;
}

function buildConversationParts(maxChars, isPanelVisible) {
  const history = [];
  let pending = false;

  const body = document.createElement('div');
  body.className = 'site-chatbot-body';

  const faqGrid = document.createElement('div');
  faqGrid.className = 'site-chatbot-faq-grid';
  faqGrid.setAttribute('role', 'group');
  faqGrid.setAttribute('aria-label', '자주 묻는 질문');

  const messages = document.createElement('div');
  messages.className = 'site-chatbot-messages';
  messages.setAttribute('aria-live', 'polite');

  body.append(faqGrid, messages);

  const form = document.createElement('form');
  form.className = 'site-chatbot-form';
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'site-chatbot-input';
  input.maxLength = maxChars;
  input.placeholder = '궁금한 점을 입력해 주세요.';
  input.autocomplete = 'off';
  input.setAttribute('enterkeyhint', 'send');
  input.setAttribute('aria-label', '상담 질문 입력');

  const submitBtn = document.createElement('button');
  submitBtn.type = 'submit';
  submitBtn.className = 'site-chatbot-send';
  submitBtn.textContent = '전송';
  form.append(input, submitBtn);

  function appendMessage(role, text, links = []) {
    const item = document.createElement('div');
    item.className = `site-chatbot-msg site-chatbot-msg--${role}`;

    if (role === 'bot') {
      const avatar = document.createElement('span');
      avatar.className = 'site-chatbot-avatar';
      avatar.setAttribute('aria-hidden', 'true');
      avatar.append(createRobotIcon(20));
      item.append(avatar);
    }

    const bubble = document.createElement('div');
    bubble.className = 'site-chatbot-bubble';
    const p = document.createElement('p');
    p.textContent = text;
    bubble.append(p);

    if (links.length) {
      const linkRow = document.createElement('div');
      linkRow.className = 'site-chatbot-msg-links';
      for (const link of links) {
        const a = document.createElement('a');
        a.href = link.href;
        a.textContent = link.label;
        linkRow.append(a);
      }
      bubble.append(linkRow);
    }

    item.append(bubble);
    messages.append(item);
    body.scrollTop = body.scrollHeight;
    return item;
  }

  for (const faq of FAQ_ITEMS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'site-chatbot-faq-btn';
    btn.textContent = faq.question;
    btn.addEventListener('click', () => {
      if (pending) return;
      appendMessage('user', faq.question);
      appendMessage('bot', faq.answer, faq.links);
    });
    faqGrid.append(btn);
  }

  function setPending(state) {
    pending = state;
    input.disabled = state;
    submitBtn.disabled = state;
  }

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.isComposing) {
      event.preventDefault();
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (pending) return;
    const text = input.value.trim();
    if (!text) return;

    appendMessage('user', text);
    input.value = '';
    const loadingEl = appendMessage('bot', '답변을 준비하고 있어요...');
    setPending(true);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(chatConfig.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, history: history.slice(-MAX_HISTORY_TURNS) }),
        signal: controller.signal,
      });
      const data = await response.json().catch(() => ({}));
      loadingEl.remove();

      if (response.status === 429 || data.limited === true) {
        const cleanedRateLimit = stripRawUrls(data.reply || RATE_LIMIT_REPLY) || RATE_LIMIT_REPLY;
        appendMessage('bot', cleanedRateLimit, [{ label: '무료 견적 요청하기', href: '/p5-estimate.html' }]);
        window.location.href = data.redirect || '/p5-estimate.html';
        return;
      }

      if (response.status === 400) {
        const errMsg = stripRawUrls(data.error || '') || `질문은 ${maxChars}자 이내로 입력해 주세요.`;
        appendMessage('bot', errMsg);
        return;
      }

      if (!response.ok || typeof data.reply !== 'string') {
        const fallback = stripRawUrls(SAFE_FALLBACK_REPLY) || SAFE_FALLBACK_REPLY;
        appendMessage('bot', fallback, [{ label: '무료 견적 요청하기', href: '/p5-estimate.html' }]);
        return;
      }

      const cleanedReply = stripRawUrls(data.reply) || SAFE_FALLBACK_REPLY;
      const links = data.showEstimateCta ? [{ label: '무료 견적 요청하기', href: '/p5-estimate.html' }] : [];
      appendMessage('bot', cleanedReply, links);
      history.push({ role: 'user', content: text }, { role: 'assistant', content: cleanedReply });
      if (history.length > MAX_HISTORY_TURNS) {
        history.splice(0, history.length - MAX_HISTORY_TURNS);
      }
    } catch {
      loadingEl.remove();
      const fallback = stripRawUrls(SAFE_FALLBACK_REPLY) || SAFE_FALLBACK_REPLY;
      appendMessage('bot', fallback, [{ label: '무료 견적 요청하기', href: '/p5-estimate.html' }]);
    } finally {
      clearTimeout(timer);
      setPending(false);
      if (isPanelVisible()) input.focus();
    }
  });

  return { body, form, input };
}

function initChatbotWidget() {
  if (chatConfig.enabled !== true) return;
  const maxChars = Number(chatConfig.maxChars) || 300;

  const pageContainer = document.querySelector('[data-chatbot-page]');
  if (pageContainer) {
    if (pageContainer.querySelector('.site-chatbot-body')) return;
    const { body, form } = buildConversationParts(maxChars, () => true);
    pageContainer.append(body, form);

    const backBtn = pageContainer.querySelector('.chatbot-page-back') || document.querySelector('.chatbot-page-back');
    if (backBtn) {
      backBtn.addEventListener('click', () => {
        if (window.history.length > 1) {
          window.history.back();
        } else {
          window.location.href = './';
        }
      });
    }
    return;
  }

  if (document.querySelector('.site-chatbot')) return;

  const root = document.createElement('div');
  root.className = 'site-chatbot';

  const panel = document.createElement('section');
  panel.className = 'site-chatbot-panel';
  panel.id = 'site-chatbot-panel';
  panel.setAttribute('aria-label', CHATBOT_NAME);
  panel.hidden = true;

  const header = document.createElement('header');
  header.className = 'site-chatbot-header';
  const title = document.createElement('h2');
  title.className = 'site-chatbot-title';
  title.textContent = CHATBOT_NAME;
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'site-chatbot-close';
  closeBtn.setAttribute('aria-label', '상담봇 닫기');
  closeBtn.textContent = '×';
  header.append(title, closeBtn);

  const { body, form, input } = buildConversationParts(maxChars, () => !panel.hidden);
  panel.append(header, body, form);

  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'site-chatbot-toggle';
  toggleBtn.setAttribute('aria-label', '원내케어 상담봇 열기');
  toggleBtn.setAttribute('aria-expanded', 'false');
  toggleBtn.setAttribute('aria-controls', panel.id);
  const toggleText = document.createElement('span');
  toggleText.textContent = '상담';
  toggleBtn.append(createRobotIcon(26), toggleText);

  root.append(panel, toggleBtn);
  document.body.append(root);

  function setOpen(open) {
    panel.hidden = !open;
    toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      input.focus();
    } else {
      toggleBtn.focus();
    }
  }

  toggleBtn.addEventListener('click', () => setOpen(panel.hidden));
  closeBtn.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) {
      setOpen(false);
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initChatbotWidget);
} else {
  initChatbotWidget();
}
