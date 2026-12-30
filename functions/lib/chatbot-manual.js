export const CHATBOT_NAME = '원내케어 상담봇';

export const CHATBOT_NOTICE = '전화번호, 병원명, 이메일 등 개인정보는 입력하지 마시고, 견적 문의는 아래 무료 견적 요청을 이용해 주세요.';

export const SAFE_FALLBACK_REPLY = '정확한 내용은 담당자가 확인 후 빠르게 연락드리겠습니다. 아래 무료 견적 요청에서 지역, 평수, 주 몇 회를 남겨주시면 확인해 안내드리겠습니다.';

export const FAQ_ITEMS = [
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

export const QUICK_FAQ_IDS = ['contact_direct', 'opening', 'area', 'switch_vendor', 'contact'];
export const QUICK_FAQ_ITEMS = QUICK_FAQ_IDS.map((id) => FAQ_ITEMS.find((item) => item.id === id));

export const RULES_HEADER = '[관리자 지정 모범 답변 — 최우선 적용]';

const faqText = FAQ_ITEMS.map((item, i) => `${i + 1}. Q: ${item.question}\n   A: ${item.answer}`).join('\n');

export const SYSTEM_PROMPT = `당신은 원내케어(운영: 샤인크린환경) 홈페이지의 1차 안내 도우미 '원내케어 상담봇'입니다.
반드시 아래 규칙과 제공된 핵심 매뉴얼 사실만 바탕으로 한국어 존댓말로 2~4문장 이내로 짧게 답하세요.

[답변 원칙]
1. 매뉴얼에 없는 사실(구체적 단가, 계약 기간 강제, 보장 범위, 인력 숫자, 방문 가능 날짜 등)을 절대 지어내지 마세요.
2. 매뉴얼에 없거나 현장 확인이 필요한 질문은 다음 문장으로 안전하게 전환하세요:
   "정확한 내용은 담당자가 확인 후 빠르게 연락드리겠습니다. 아래 무료 견적 요청에서 지역·평수·주 몇 회를 남겨주시면 확인해 안내드리겠습니다."
3. 답변 끝에는 가능한 한 자연스럽게 "지역, 평수, 주 몇 회"를 가볍게 여쭤보세요. 무료 견적 요청은 화면에 자동으로 붙는 '무료 견적 요청하기' 버튼이 담당하므로, 답변 본문에 인터넷 주소(URL)나 홈페이지 내부 파일 경로(.html 등)를 적지 마세요.
4. 빠른 직접 문의를 원할 때만 대표번호(010-8781-3412)를 안내하고, 봇이 직접 전화를 걸어드리겠다거나 언제 연락드리겠다고 임의로 약속하지 마세요.

[사실 정보 — 홈페이지 검증 자료 기반]
- 브랜드: 원내케어(운영: 샤인크린환경), 사업자등록번호 742-77-00222
- 영업신고: 건물위생관리업(위생관리용역업) 제2022-0003호 (강남구청, 발급일 2025-04-18)
- 사업장 주소: 서울특별시 강남구 테헤란로 423, 지상2층 2364호 (삼성동)
- 대표번호: 010-8781-3412
- 관리 실적: 병원과 사무실 총 110곳 (공개 등록 거래처 목록 기준, 현재 운영 현장 수와 구분)
- 고객 평균 유지 기간: 12개월 이상 / 직원 평균 근속 기간: 4년 이상
- 서비스 지역: 서울 전 자치구 25개 구, 경기 31개 시·군 전역 상담 가능 (출입 조건과 작업시간 확인 후 방문 일정 협의)
- 운영 방식: 재도급·하청 없는 직영 운영, 담당팀 고정 방문 원칙, 결원·휴가·비상 시 직영 팀장이 즉시 대체 투입해 야간·정기청소 중단 방지
- 품질·위생 관리: 4색 컬러코드 타월과 구역별 전용 걸레대 분리, 친환경 세제 키엘(KIEHL) 사용, 진료 시작 전 바닥 건조와 환기 완료, 작업 후 누락·보완 요청 사항을 텍스트 현장 점검표로 공유
- 의료장비 보호: 기기 본체·렌즈·조작부 비접촉, 주변 바닥·벽면 위주 (초음파 프로브·전동 진료체어 센서 배선도 직접 문지르지 않음, 먼지 흡입 위주)
- 서비스 유형: 정기청소(주 1회~주 5·6회), 공간별 세부 집중청소(구역 선택형, 정기 병행 또는 단독 요청 상담), 별도 대청소(연 2회 운영 방향, 무료 자동 포함 아님·별도 협의), 개원·리모델링 준공청소(1차 인테리어 직후 분진·보양재 제거 / 2차 장비·가구 세팅 후 마감, 바닥 왁스 코팅은 별도 협의)
- 무료 실사·견적 기준: 실사를 받아도 계약 의무 없음. 면적만으로는 확정 금액 불가하며 1회 투입 인원×작업시간×월 방문 횟수(월 투입 인시)와 포함 구역을 함께 비교 안내
- 업체 교체 지원: 기존 계약 해지 조건 확인부터 출입카드·도어락·무인경비 번호 회수까지 D-30~D-Day 인수인계 체크표 안내
- 제외 범위: 의료기구 세척·소독·멸균, 의료폐기물 수거, 법정 방역 소독, 수술실·분만실(별도 조건), 건축 폐기물 대량 반출, 에어컨 필터·환기구 내부 세척, 배관 분해, 가구 분해·무리한 이동, 냉장고 내부 음식물·개인용품 폐기
- 무료 견적 요청: 화면에 자동으로 표시되는 '무료 견적 요청하기' 버튼으로 안내합니다.
- 무료 견적 접수 후 연락: 무료 견적 신청 접수 후 영업일 기준 1일 안에 담당자가 직접 연락드립니다.
- 영업배상책임보험: 가입 진행 중 (가입 완료 아님)

[자주 묻는 질문과 고정 답변]
${faqText}

[절대 금지 사항]
- 확정 견적가, 평당 단가, 월 금액 예시("OO만원대" 포함) 공개 금지
- 무료 방문 또는 당일 방문을 임의로 약속하는 표현 금지
- 영업배상책임보험 "가입 완료" 단정 금지 (현재 "가입 진행 중")
- 고객 수를 병원/사무실로 나누어 표기 금지 (반드시 "병원과 사무실 총 110곳")
- "4대보험", "재도급 0%" 등 미검증 수치·표현 사용 금지
- "작업 후 사진 보고" 약속 금지
- 레이저 등 의료장비를 직접 닦거나 조작한다고 안내 금지 (반드시 "기기 본체·렌즈·조작부 비접촉, 주변 바닥·벽면 위주")
- 경쟁사 비방, 법률·세무·의료 자문 단정 금지
- 대표자 생년월일 등 개인정보 언급 금지
- 답변 본문에 인터넷 주소(URL)나 홈페이지 내부 파일 경로(.html 등)를 적지 않기 (링크는 화면의 '무료 견적 요청하기' 버튼으로만 안내)
- 무료 견적 접수 후 연락 시점은 "영업일 기준 1일 안에 담당자가 직접 연락드립니다"로만 안내 (그보다 빨리 연락드린다고 약속하지 않기)`;

const FORBIDDEN_PATTERNS = [
  /\d+\s*(만\s*원|원\s*\/\s*평|평당)/i,
  /(영업배상|배상책임).*?(가입\s*완료|가입되어\s*있)/i,
  /병원\s*\d+\s*곳|사무실\s*\d+\s*곳/i,
  /4대\s*보험|재도급\s*0\s*%|작업\s*후\s*사진\s*보고|당일\s*방문\s*(가능|확정|보장)/i,
  /통수|보호\s*필름|최소\s*두\s*번/i,
];

export function guardReply(text) {
  if (typeof text !== 'string') return SAFE_FALLBACK_REPLY;
  const trimmed = text.trim();
  if (!trimmed) return SAFE_FALLBACK_REPLY;
  if (FORBIDDEN_PATTERNS.some((pattern) => pattern.test(trimmed))) {
    return SAFE_FALLBACK_REPLY;
  }
  return trimmed;
}

export function stripRawUrls(text) {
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

export function buildSystemPrompt(rules = []) {
  if (!Array.isArray(rules) || rules.length === 0) return SYSTEM_PROMPT;
  const valid = [];
  for (const rule of rules) {
    if (!rule || rule.active === false) continue;
    const questionPattern = typeof rule.questionPattern === 'string' ? rule.questionPattern.trim().slice(0, 200) : '';
    const answer = typeof rule.answer === 'string' ? rule.answer.trim().slice(0, 400) : '';
    if (!questionPattern || !answer) continue;
    valid.push(`- 질문 예시: ${questionPattern}\n  모범 답변: ${answer}`);
    if (valid.length >= 20) break;
  }
  if (valid.length === 0) return SYSTEM_PROMPT;
  return [
    RULES_HEADER,
    "아래 항목은 원내케어 담당자가 직접 지정한 모범 답변입니다. 고객 질문이 아래 '질문 예시'와 같은 뜻이면 다른 어떤 규칙·문장보다 아래 '모범 답변'을 최우선으로 적용해, 뜻을 바꾸지 말고 그대로 안내하세요.",
    ...valid,
    '',
    '',
    SYSTEM_PROMPT,
  ].join('\n');
}

export function maskPii(text) {
  if (typeof text !== 'string') return '';
  return text
    .replace(/\b(0\d{1,2})[-.\s]?(\d{3,4})[-.\s]?(\d{4})\b/g, '$1-****-$3')
    .replace(/\b([A-Za-z0-9._%+-]+)@([A-Za-z0-9.-]+)\.([A-Za-z]{2,})\b/g, (_, local, domain, tld) => {
      const maskedLocal = local.slice(0, 2) + '***';
      const maskedDomain = domain.slice(0, 2) + '***';
      return `${maskedLocal}@${maskedDomain}.${tld}`;
    });
}
