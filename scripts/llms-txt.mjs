import { readFile } from 'node:fs/promises';
import { publicPages, pageUrl, siteBase } from './seo.mjs';

const pages = [
  ['index.html', '병원청소 전문 브랜드 소개, 서비스 범위, 실적과 견적 안내'],
  ['p1-hospital-regular-cleaning.html', '병원 정기청소 서비스 제공 범위와 공간별 관리 기준'],
  ['service/hospital-regular-cleaning.html', '병원 정기청소: 포함 구역, 방문 주기, 작업 절차'],
  ['service/area-detail-cleaning.html', '공간별 세부 집중청소: 소파·가구 하부·틈새 등 취약 구역'],
  ['service/hospital-deep-cleaning.html', '병원 대청소: 바닥·유리 등 별도 작업'],
  ['clinic/dermatology.html', '피부과 청소: 대기실·상담실·관리실 주변 관리와 장비 접근 제한'],
  ['clinic/plastic-surgery.html', '성형외과 청소: 상담실·대기공간 정기관리'],
  ['clinic/dentistry.html', '치과 청소: 진료실 바닥·기공실 주변 관리'],
  ['clinic/obstetrics-gynecology.html', '산부인과 청소: 진료 동선과 사생활을 고려한 구역 관리'],
  ['clinic/korean-medicine.html', '한의원 청소: 치료실·대기 공간 관리'],
  ['clinic/internal-medicine.html', '내과 청소: 대기실·진료실·수액실·내시경실 주변 관리'],
  ['area/gangnam.html', '강남구 병원청소'],
  ['area/seocho.html', '서초구 병원청소'],
  ['area/songpa.html', '송파구 병원청소'],
  ['area/gangdong.html', '강동구 병원청소'],
  ['area/gangseo.html', '강서구 병원청소: 마곡·발산·화곡·등촌'],
  ['area/yeongdeungpo.html', '영등포구 병원청소: 여의도·당산·문래'],
  ['area/mapo.html', '마포구 병원청소: 공덕·홍대입구·합정·상암DMC'],
  ['area/nowon.html', '노원구 병원청소: 노원역·중계·상계·하계'],
  ['area/eunpyeong.html', '은평구 병원청소: 연신내·불광·구파발·응암'],
  ['area/gwanak.html', '관악구 병원청소: 서울대입구·신림·봉천·낙성대'],
  ['p2-why-specialist.html', '인력 배치와 품질관리 방식'],
  ['p3-our-work.html', '공개 등록 거래처와 실제 작업사례'],
  ['p4-change-guide.html', '청소업체 교체·비교 기준'],
  ['guide/cost.html', '병원청소 비용 산정 기준'],
  ['info/hospital-cleaning-area-frequency-standard/', '병원·의원 정기청소 평수·주기별 작업 범위와 견적 산정 기준표'],
  ['info/clinic-type-cleaning-checkpoints/', '진료과별(피부과·성형외과·치과·산부인과·한의원) 정기청소 체크포인트 비교표'],
  ['opening-cleaning.html', '개원 전 준공청소: 인테리어 직후 1차·장비 세팅 후 2차'],
  ['info/opening-cleaning-first-second-stage-guide/', '개원 전 병원 준공청소 가이드 (1차·2차 체크리스트)'],
  ['info/obstetrics-gynecology-clinic-cleaning-precautions/', '산부인과·여성의원 청소 주의사항 체크포인트'],
  ['info/internal-medicine-clinic-cleaning-precautions/', '내과·검진 의원 청소 주의사항 체크포인트'],
  ['info/dermatology-plastic-surgery-clinic-cleaning-precautions/', '피부과·성형외과 청소 주의사항 체크포인트'],
  ['info/estimate-verification-checklist-7/', '병원청소 견적서 검증 7대 체크리스트'],
  ['info/seoul-six-districts-station-hospital-cleaning-switch-checklist/', '서울 6개 구·주요 역세권 병원청소 업체 선택·교체 체크리스트'],
  ['info/hospital-relocation-opening-cleaning-checklist/', '병원 이전·개원 준공청소 일정표·점검 체크리스트'],
  ['info/building-hygiene-business-report-check/', '건물위생관리업 영업신고 확인 방법·체크리스트'],
  ['guide/faq.html', '병원청소 자주 묻는 질문 14문항'],
  ['p5-estimate.html', '무료 견적 요청 (온라인 접수 또는 전화 상담)'],
];

const formatPhone = value => {
  const digits = String(value || '').replace(/[^0-9]/g, '');
  const local = digits.startsWith('82') ? `0${digits.slice(2)}` : digits;
  return local.length === 11 ? `${local.slice(0, 3)}-${local.slice(3, 7)}-${local.slice(7)}` : local.length === 10 ? `${local.slice(0, 3)}-${local.slice(3, 6)}-${local.slice(6)}` : value;
};

export function llmsTxt(config) {
  const base = siteBase(config.siteUrl);
  const url = path => (base ? pageUrl(base, path) : `/${path === 'index.html' ? '' : path}`);
  const areas = (config.serviceAreas || []).join(', ');
  return `# ${config.businessName} (${config.legalName || ''}) — 병원청소 전문

> ${config.businessName}는 ${config.legalName || ''}이 운영하는 병원청소 전문 브랜드입니다. 서울 강남·서초·송파·강동·강서·영등포·마포·노원·은평·관악구를 포함한 서울·경기 지역 병원·의원의 정기청소, 공간별 집중청소, 대청소와 청소업체 교체 상담을 하며, 피부과·성형외과·치과·산부인과·한의원·내과의 진료 일정과 공간 구조를 확인해 작업 범위와 방문 주기를 정하고, 전담 인력 배치와 현장 점검으로 관리합니다.

## 기본 정보

- 상호: ${config.legalName || ''} / 브랜드: ${config.businessName}${config.brandEnglishName ? ` (${config.brandEnglishName}, wonnaecare)` : ' (wonnaecare)'}
- 대표자: ${config.representativeName || ''}
- 사업자등록번호: ${config.businessNumber || ''}${config.businessReport ? `\n- 영업신고: ${config.businessReport.type}(${config.businessReport.typeAlias}) 영업신고 완료 (${config.businessReport.issuerShort} ${config.businessReport.registrationNumber} · 영업소명칭: ${config.businessReport.businessName} · 발급(증명)일 ${config.businessReport.issuedAt})` : ''}
- 주소: ${config.businessAddress || ''}
- 전화: ${formatPhone(config.telephone)}
- 서비스 지역: ${areas}
- 견적 문의: ${url('p5-estimate.html')}
- RSS 피드: ${url('rss.xml')}

## 주요 페이지

${pages.map(([path, description]) => `- [${description}](${url(path)})`).join('\n')}
- [병원청소 관리정보 (진료과·지역별 글 모음)](${base ? new URL('info/', base).href : '/info/'})
- [환경관리 법령·지침](${base ? new URL('hospital-law/', base).href : '/hospital-law/'})

## 서비스 범위

- 병원 정기청소: 대기실·접수대·상담실·일반 진료공간·복도·화장실 등 계약 시 협의한 구역
- 공간별 세부 집중청소: 소파 틈새, 가구 하부, 걸레받이, 취약 구역 등 별도 작업
- 병원 대청소: 바닥·유리 등 정기 관리와 구분되는 별도 작업
- 기본 정기청소에 포함하지 않는 항목: 의료기기 내부 분해·센서 접촉, 의료기구 세척·멸균, 의료폐기물 수거, 수술실 멸균

## 안내 원칙

- 견적은 면적만으로 정해지지 않습니다. 화장실 수, 바닥 재질, 진료 시간대, 방문 주기와 투입 인력에 따라 달라지며 현장 확인 후 항목별로 안내합니다.
- 온라인 견적 요청은 사이트의 견적 폼으로 접수되며, 접수 후 담당자가 직접 연락드립니다.
- 이 사이트의 법령·지침 안내는 일반적인 정보이며, 개별 의료기관의 적용 여부는 관할 기관에 확인해야 합니다.
`;
}

export async function writeLlmsTxt(root, config) {
  const { writeFile } = await import('node:fs/promises');
  await writeFile(new URL('llms.txt', root), llmsTxt(config));
  return 'llms.txt';
}
