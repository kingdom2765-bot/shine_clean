import { chatConfig } from './chat-config.js';

const CHATBOT_NAME = '원내케어 상담봇';
const CHATBOT_NOTICE = '전화번호, 병원명, 이메일 등 개인정보는 입력하지 마시고, 견적 문의는 아래 무료 견적 요청을 이용해 주세요.';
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
    id: 'quality_check',
    question: '청결 상태가 처음과 달라지면 어떡하나요?',
    answer: '초기 기준만 잡고 방치하지 않도록 정기적인 현장 점검으로 청소 상태를 꾸준히 관리합니다. 신경 쓰이는 구역이 있으시면 말씀해 주시면 작업 기준에 바로 반영해 드립니다.',
    links: [{ label: '무료 견적 요청하기', href: '/p5-estimate.html' }],
  },
  {
    id: 'hospital_experience',
    question: '병원 청소 경험이 많나요? 장비 주변은 안전한가요?',
    answer: '현재 병원과 사무실 총 110곳을 관리하고 있으며, 실제 작업사례를 홈페이지에서 직접 보실 수 있습니다. 레이저 등 의료장비는 기기 본체, 렌즈, 조작부에 손대지 않고 주변 바닥과 벽면 위주로 안전하게 작업합니다.',
    links: [
      { label: '작업사례 보기', href: '/p3-our-work.html' },
      { label: '무료 견적 요청하기', href: '/p5-estimate.html' },
    ],
  },
  {
    id: 'restroom_tools',
    question: '화장실이랑 진료실 도구를 따로 쓰나요?',
    answer: '네, 구역별 청소도구를 분리해 위생적으로 관리합니다. 화장실 포함 여부와 개수, 공용 여부를 견적 요청에 함께 남겨주시면 맞춤 범위를 안내드립니다.',
    links: [{ label: '무료 견적 요청하기', href: '/p5-estimate.html' }],
  },
  {
    id: 'switch_vendor',
    question: '기존 업체에서 바꿀 때 공백은 없나요?',
    answer: '기존 업체 이용 중 교체 상담도 많이 진행합니다. 불편하셨던 점과 희망 시작일을 알려주시면 공백 없이 전환할 수 있도록 일정을 맞춰 드립니다.',
    links: [{ label: '무료 견적 요청하기', href: '/p5-estimate.html' }],
  },
  {
    id: 'area',
    question: '가능 지역이 어디인가요?',
    answer: '서울과 경기 지역을 중심으로 서비스하고 있습니다. 강남, 서초, 송파, 강동, 강서, 영등포, 마포, 노원, 은평, 관악구를 비롯해 서울·경기 주요 지역 상담이 가능합니다. 원하시는 지역과 평수, 주 몇 회 관리를 생각하시는지 알려주시거나 아래 견적 페이지에서 남겨주시면 담당자가 확인 후 안내드립니다.',
    links: [{ label: '무료 견적 요청하기', href: '/p5-estimate.html' }],
  },
  {
    id: 'price',
    question: '견적과 비용은 얼마인가요?',
    answer: '청소 비용은 병원·사무실의 평수, 주 몇 회 방문 여부, 화장실 포함 여부, 작업 시간대에 따라 달라져 채팅에서는 정확한 단가를 안내드리기 어렵습니다. 지역, 평수, 주 몇 회 정도만 견적 요청 페이지에 남겨주시면 담당자가 조건을 확인해 맞춤 견적을 안내해 드립니다.',
    links: [{ label: '무료 견적 요청하기', href: '/p5-estimate.html' }],
  },
  {
    id: 'night',
    question: '야간이나 새벽 청소도 되나요?',
    answer: '네, 진료나 업무에 방해되지 않도록 야간, 새벽, 영업시간 외 시간대 작업 협의가 가능합니다. 현장별 출입 동선과 소음 기준에 맞춰 시간대를 조율하고 있습니다. 희망 시간대와 지역, 평수를 견적 요청에 적어주시면 담당자가 가능 여부를 확인해 드립니다.',
    links: [{ label: '무료 견적 요청하기', href: '/p5-estimate.html' }],
  },
  {
    id: 'invoice',
    question: '세금계산서 발행이 되나요?',
    answer: '네, 샤인크린환경(사업자등록번호 742-77-00222) 명의로 정식 세금계산서 발행이 가능합니다. 건물위생관리업(위생관리용역업) 제2022-0003호 영업신고를 마친 정식 사업자입니다. 계약·정산 절차는 견적 상담 시 담당자가 함께 안내해 드립니다.',
    links: [{ label: '무료 견적 요청하기', href: '/p5-estimate.html' }],
  },
  {
    id: 'insurance',
    question: '영업배상책임보험은 가입되어 있나요?',
    answer: '현재 영업배상책임보험은 가입 진행 중입니다. 보장 세부 사항이나 증권 확인이 필요하시면 견적 문의 시 남겨주시면 담당자가 최신 상태를 확인해 안내드립니다.',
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
    id: 'clients',
    question: '실제 작업 사례를 볼 수 있나요?',
    answer: '현재 병원과 사무실 총 110곳을 관리·지원해 왔습니다. 홈페이지 작업사례 페이지에서 실제 작업 현장과 지역·종목별 관리 기록을 직접 확인하실 수 있습니다.',
    links: [{ label: '작업사례 보기', href: '/p3-our-work.html' }],
  },
  {
    id: 'contact',
    question: '방문 상담이나 견적 요청은 어떻게 하나요?',
    answer: '무료 견적 요청 페이지에서 지역, 평수, 주 몇 회, 화장실 포함 여부, 연락처와 이메일을 남겨주시면 접수 확인 메일과 함께 담당자가 확인 후 빠르게 연락드립니다. 빠른 전화 문의를 원하시면 대표번호 010-8781-3412로 직접 연락하실 수 있습니다.',
    links: [{ label: '무료 견적 요청하기', href: '/p5-estimate.html' }],
  },
];

function createBubbleIcon() {
  const svgNs = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNs, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '20');
  svg.setAttribute('height', '20');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.9');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svgNs, 'path');
  path.setAttribute('d', 'M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8A2.5 2.5 0 0 1 17.5 16H10l-4.5 4v-4H6.5A2.5 2.5 0 0 1 4 13.5v-8Z');
  svg.append(path);
  return svg;
}

function initChatbotWidget() {
  if (chatConfig.enabled !== true) return;
  if (document.querySelector('.site-chatbot')) return;

  const maxChars = Number(chatConfig.maxChars) || 300;
  const history = [];
  let pending = false;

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

  const notice = document.createElement('p');
  notice.className = 'site-chatbot-notice';
  notice.textContent = CHATBOT_NOTICE;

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
  const input = document.createElement('textarea');
  input.className = 'site-chatbot-input';
  input.rows = 2;
  input.maxLength = maxChars;
  input.placeholder = '궁금한 점을 입력해 주세요.';
  input.setAttribute('aria-label', '상담 질문 입력');

  const controls = document.createElement('div');
  controls.className = 'site-chatbot-controls';
  const counter = document.createElement('span');
  counter.className = 'site-chatbot-counter';
  counter.textContent = `0/${maxChars}`;
  const submitBtn = document.createElement('button');
  submitBtn.type = 'submit';
  submitBtn.className = 'site-chatbot-send';
  submitBtn.textContent = '보내기';
  controls.append(counter, submitBtn);
  form.append(input, controls);

  const footer = document.createElement('div');
  footer.className = 'site-chatbot-footer';
  const estimateCta = document.createElement('a');
  estimateCta.className = 'site-chatbot-cta';
  estimateCta.href = '/p5-estimate.html';
  estimateCta.textContent = '무료 견적 요청하기';
  footer.append(estimateCta);

  panel.append(header, notice, body, form, footer);

  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'site-chatbot-toggle';
  toggleBtn.setAttribute('aria-label', '원내케어 상담봇 열기');
  toggleBtn.setAttribute('aria-expanded', 'false');
  toggleBtn.setAttribute('aria-controls', panel.id);
  const toggleText = document.createElement('span');
  toggleText.textContent = '상담';
  toggleBtn.append(createBubbleIcon(), toggleText);

  root.append(panel, toggleBtn);
  document.body.append(root);

  function appendMessage(role, text, links = []) {
    const item = document.createElement('div');
    item.className = `site-chatbot-msg site-chatbot-msg--${role}`;
    const p = document.createElement('p');
    p.textContent = text;
    item.append(p);
    if (links.length) {
      const linkRow = document.createElement('div');
      linkRow.className = 'site-chatbot-msg-links';
      for (const link of links) {
        const a = document.createElement('a');
        a.href = link.href;
        a.textContent = link.label;
        linkRow.append(a);
      }
      item.append(linkRow);
    }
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

  input.addEventListener('input', () => {
    counter.textContent = `${input.value.length}/${maxChars}`;
  });

  function setPending(state) {
    pending = state;
    input.disabled = state;
    submitBtn.disabled = state;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (pending) return;
    const text = input.value.trim();
    if (!text) return;

    appendMessage('user', text);
    input.value = '';
    counter.textContent = `0/${maxChars}`;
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
        appendMessage('bot', data.reply || RATE_LIMIT_REPLY, [{ label: '무료 견적 요청하기', href: '/p5-estimate.html' }]);
        window.location.href = data.redirect || '/p5-estimate.html';
        return;
      }

      if (response.status === 400) {
        appendMessage('bot', data.error || `질문은 ${maxChars}자 이내로 입력해 주세요.`);
        return;
      }

      if (!response.ok || typeof data.reply !== 'string') {
        appendMessage('bot', SAFE_FALLBACK_REPLY, [{ label: '무료 견적 요청하기', href: '/p5-estimate.html' }]);
        return;
      }

      const links = data.showEstimateCta ? [{ label: '무료 견적 요청하기', href: '/p5-estimate.html' }] : [];
      appendMessage('bot', data.reply, links);
      history.push({ role: 'user', content: text }, { role: 'assistant', content: data.reply });
      if (history.length > MAX_HISTORY_TURNS) {
        history.splice(0, history.length - MAX_HISTORY_TURNS);
      }
    } catch {
      loadingEl.remove();
      appendMessage('bot', SAFE_FALLBACK_REPLY, [{ label: '무료 견적 요청하기', href: '/p5-estimate.html' }]);
    } finally {
      clearTimeout(timer);
      setPending(false);
      if (!panel.hidden) input.focus();
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initChatbotWidget);
} else {
  initChatbotWidget();
}
