import { analyticsConfig as config } from './analytics-config.js';
import { channelLabels, dayKey, DAY, buildLink, csv, range } from './analytics-model.js';

const $ = selector => document.querySelector(selector);
const number = n => n === null || n === undefined ? '—' : new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 }).format(n);
const percent = n => `${(n * 100).toFixed(1)}%`;
const el = (tag, text, className) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (className) n.className = className; return n; };
function table(target, headers, rows, caption) {
  const host = $(target); if (!host) return;
  host.replaceChildren();
  if (!rows.length) { host.append(el('p', '표시할 자료가 없습니다.', 'analytics-help')); return; }
  const t = el('table', undefined, 'analytics-table'); if (caption) t.append(el('caption', caption));
  const head = el('thead'), tr = el('tr'); for (const h of headers) { const th = el('th', h); th.scope = 'col'; tr.append(th); } head.append(tr);
  const body = el('tbody'); for (const row of rows) { const r = el('tr'); row.forEach(value => { const td = el('td'); if (value?.nodeType) td.append(value); else td.textContent = value ?? '—'; r.append(td); }); body.append(r); }
  t.append(head, body); host.append(t);
}
function download(name, rows) {
  const url = URL.createObjectURL(new Blob([csv(rows)], { type: 'text/csv;charset=utf-8' })); const a = el('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const channelHeaders = ['경로', '방문', '견적', '유효 문의', '계약', '견적 전환율'];
const channelRow = r => [r.label, number(r.visitors), number(r.estimates), number(r.qualified), number(r.contracts), r.visitors ? percent(r.estimates / r.visitors) : '0.0%'];

export function createAnalyticsManager() {
  let user, generation = 0, report, busy = false, reportRequest = 0, generatedLink = '';
  async function api(path, values = {}) {
    if (!user) throw new Error('관리자 로그인을 확인해 주세요.');
    if (!config.endpoint) throw new Error('방문 분석 서버 연결이 필요합니다. ANALYTICS.md의 배포 절차를 확인해 주세요.');
    const activeUser = user, current = generation;
    const token = await activeUser.getIdToken();
    const response = await fetch(`${config.endpoint.replace(/\/$/, '')}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(values) });
    if (current !== generation || user !== activeUser) throw new Error('로그인 상태가 변경되었습니다.');
    const data = await response.json(); if (!response.ok) throw new Error(data.error || '서버에 연결하지 못했습니다.'); return data;
  }
  const filters = () => ({ from: $('#analytics-from').value, to: $('#analytics-to').value, channel: $('#analytics-channel').value, campaign: $('#analytics-campaign').value.trim(), kind: $('#analytics-kind').value, device: $('#analytics-device').value, includeExcluded: $('#analytics-include').checked });
  function period() {
    const value = $('#analytics-period').value, now = Date.now(); if (value === 'custom') return;
    $('#analytics-to').value = dayKey(value === 'yesterday' ? now - DAY : now);
    $('#analytics-from').value = dayKey(value === 'today' ? now : value === 'yesterday' ? now - DAY : now - (Number(value) - 1) * DAY);
  }
  function selectOptions(id, paidOnly = false, direct = false) {
    const select = $(id); if (!select) return;
    for (const [key, label] of Object.entries(channelLabels)) if ((!paidOnly || paidChannelsCheck(key)) && (direct || key !== 'direct:none')) { const option = el('option', label); option.value = key; select.append(option); }
  }
  const paidChannelsCheck = () => true;
  selectOptions('#analytics-channel', false, true); selectOptions('#link-channel');
  period(); $('#link-url').value = config.siteUrl;
  try { $('#analytics-internal').checked = JSON.parse(localStorage.getItem('shine.analytics.internal')) === true; } catch { /* unavailable */ }
  $('#analytics-internal').addEventListener('change', () => { try { localStorage.setItem('shine.analytics.internal', JSON.stringify($('#analytics-internal').checked)); } catch { $('#analytics-connection').textContent = '브라우저 저장소를 사용할 수 없어 내부 방문 설정을 저장하지 못했습니다.'; } });
  $('#analytics-internal-copy')?.addEventListener('click', async () => {
    const link = `${config.siteUrl.replace(/\/$/, '')}/?internal=1`;
    try { await navigator.clipboard.writeText(link); $('#analytics-connection').textContent = `내부 제외 등록 링크를 복사했습니다: ${link}`; }
    catch { $('#analytics-connection').textContent = `아래 링크를 열어 내부 방문 제외를 등록하세요: ${link}`; }
  });
  $('#analytics-period').addEventListener('change', period);
  for (const id of ['#analytics-from', '#analytics-to']) $(id).addEventListener('change', () => { $('#analytics-period').value = 'custom'; });
  function render(data) {
    report = data; const t = data.total;
    const cards = [['방문 단위(추정)', 'visitors'], ['견적 접수', 'estimates'], ['유효 문의', 'qualified'], ['계약 완료', 'contracts']];
    $('#analytics-stats').replaceChildren(...cards.map(([label, key]) => { const card = el('div', undefined, 'admin-stat'); card.append(el('span', label), el('strong', number(t[key]))); if (data.previous) { const before = data.previous[key]; card.append(el('small', before === null || before === undefined || t[key] === null ? '이전 기간 비교 없음' : `이전 기간 대비 ${t[key] - before >= 0 ? '+' : ''}${number(t[key] - before)}`)); } return card; }));
    $('#analytics-empty').hidden = t.visitors > 0;
    const max = Math.max(1, ...data.days.map(d => d.visitors)); $('#analytics-trend').replaceChildren(...data.days.map(d => {
      const row = el('div', undefined, 'analytics-trend-row'), bars = el('div', undefined, 'analytics-trend-bars');
      for (const [key, className] of [['visitors', 'analytics-trend-bar'], ['phoneVisitors', 'analytics-trend-bar phone']]) { const bar = el('span', undefined, className); bar.style.width = `${d[key] / max * 100}%`; bar.title = `${d.label} ${key === 'visitors' ? '방문 단위' : '전화 클릭 방문'} ${d[key]}`; bars.append(bar); }
      row.append(el('span', d.label), bars, el('span', `방문 ${d.visitors} · 전화 ${d.phoneVisitors}`)); return row;
    }));
    table('#analytics-channels', channelHeaders, data.channels.map(channelRow));
    table('#analytics-campaigns', channelHeaders, data.campaigns.map(channelRow));
    for (const [id, rows, name] of [['#analytics-pages', data.pages, '첫 방문 페이지'], ['#analytics-contents', data.contents, '소재'], ['#analytics-terms', data.terms, '키워드 코드']]) table(id, [name, '방문 단위', '방문', '조회', '전화 클릭 방문', '견적', '유효 문의', '계약'], rows.map(r => [r.label, number(r.visitors), number(r.sessions), number(r.views), number(r.phoneVisitors), number(r.estimates), number(r.qualified), number(r.contracts)]));
    const suspiciousSummary = $('#analytics-suspicious-summary');
    if (suspiciousSummary) suspiciousSummary.textContent = `과도한 조회·의심 활동 (${data.suspicious.length}건)`;
    $('#analytics-suspicious').replaceChildren(...data.suspicious.map(flag => {
      const card = el('article', undefined, 'analytics-flag'); card.append(el('strong', `${flag.day} · 방문 ID ${flag.visitor.slice(0, 12)}…`), el('p', `${flag.reasons.join(' / ') || '관리자 검토 기록'} · 방문 ${flag.sessions}회 · 조회 ${flag.views}회 · 전화 클릭 ${flag.phoneClicks}회`), el('p', `상태: ${{ pending: '검토 전', normal: '정상', excluded: '통계 제외' }[flag.status]} · 경로: ${flag.channels.map(c => channelLabels[c]).join(', ')}`));
      const time = value => new Intl.DateTimeFormat('ko-KR', { timeStyle: 'medium', timeZone: 'Asia/Seoul' }).format(value);
      card.append(el('p', `최초 방문 ${time(flag.firstAt)} · 최근 활동 ${time(flag.lastAt)}`));
      const note = el('textarea'); note.maxLength = 1000; note.value = flag.note; note.setAttribute('aria-label', '방문 검토 메모'); card.append(note);
      const actions = el('div', undefined, 'analytics-actions');
      for (const [status, label] of [['normal', '정상으로 표시'], ['excluded', '통계에서 제외'], ['pending', '검토 전으로 복원']]) { const button = el('button', label, 'admin-button secondary'); button.type = 'button'; button.addEventListener('click', async () => { button.disabled = true; try { await api('/review', { visitor: flag.visitor, status, note: note.value }); await load(); } catch (error) { $('#analytics-connection').textContent = error.message; } finally { button.disabled = false; } }); actions.append(button); } card.append(actions); return card;
    }));
    if (!data.suspicious.length) $('#analytics-suspicious').append(el('p', '탐지된 반복 방문·의심 활동이 없습니다.', 'analytics-help'));
    $('#analytics-export').disabled = false;
    $('#analytics-connection').textContent = '';
    $('#analytics-strategy').textContent = t.visitors < 100 ? '표본이 적습니다. 2~4주간 유입과 실제 문의 품질을 함께 확인하세요.' : '유입 경로별 방문 대비 견적·계약 전환율을 비교해 연결 페이지를 점검하세요.';
  }
  async function load() {
    const current = generation, request = ++reportRequest; busy = true; $('#analytics-refresh').disabled = true;
    report = undefined; $('#analytics-export').disabled = true;
    for (const id of ['#analytics-stats', '#analytics-trend', '#analytics-channels', '#analytics-campaigns', '#analytics-pages', '#analytics-contents', '#analytics-terms', '#analytics-suspicious']) $(id)?.replaceChildren();
    $('#analytics-empty').hidden = true;
    $('#analytics-connection').textContent = '';
    try { const values = filters(); range(values, Date.now()); const data = await api('/report', values); if (current === generation && request === reportRequest) render(data); }
    catch (error) { if (current === generation && request === reportRequest) $('#analytics-connection').textContent = error.message; }
    finally { if (current === generation && request === reportRequest) { busy = false; $('#analytics-refresh').disabled = false; } }
  }
  $('#analytics-filter-form').addEventListener('submit', event => { event.preventDefault(); if (!busy) void load(); });
  $('#analytics-export').addEventListener('click', () => { if (report) download(`shine-analytics-${report.from}-${report.to}.csv`, [channelHeaders, ...report.channels.map(channelRow), ...report.campaigns.map(channelRow)]); });
  $('#analytics-link-form').addEventListener('submit', event => { event.preventDefault(); try { const url = new URL($('#link-url').value), site = new URL(config.siteUrl); if (url.origin !== site.origin || !url.pathname.startsWith(site.pathname)) throw new Error('현재 홈페이지 안의 연결 주소를 입력해 주세요.'); generatedLink = buildLink(url, { channel: $('#link-channel').value, campaign: $('#link-campaign').value.trim(), content: $('#link-content').value.trim(), term: $('#link-term').value.trim() }); $('#link-result').textContent = generatedLink; $('#link-copy').disabled = false; } catch (error) { generatedLink = ''; $('#link-copy').disabled = true; $('#link-result').textContent = error.message; } });
  $('#link-copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(generatedLink); $('#link-result').textContent = `복사했습니다. ${generatedLink}`; } catch { $('#link-result').textContent = `주소를 선택해 복사해 주세요: ${generatedLink}`; } });
  return {
    async login(nextUser) { user = nextUser; generation++; $('#admin-notice').textContent = ''; if (!config.endpoint) { $('#analytics-connection').textContent = '분석 서버 미연결 · 추적 링크 생성은 이용할 수 있습니다. 서버 배포 후 analytics-config.js의 endpoint와 enabled 설정이 필요합니다.'; $('#analytics-integrations').textContent = '방문 수집: 연결 전'; return; } await load(); try { const status = await api('/integrations'); $('#analytics-integrations').textContent = `방문 수집: ${config.enabled ? '활성' : '중지'} · 광고 플랫폼 API: ${status.platformApis === 'not-connected' ? '미연결' : '연결'}`; } catch (error) { $('#analytics-integrations').textContent = error.message; } },
    clear() { generation++; reportRequest++; user = undefined; report = undefined; busy = false; $('#analytics-refresh').disabled = false; for (const id of ['#analytics-stats', '#analytics-trend', '#analytics-channels', '#analytics-campaigns', '#analytics-pages', '#analytics-contents', '#analytics-terms', '#analytics-suspicious']) $(id)?.replaceChildren(); for (const id of ['#analytics-connection', '#analytics-integrations', '#analytics-strategy', '#link-result']) if ($(id)) $(id).textContent = ''; $('#analytics-export').disabled = true; },
  };
}
