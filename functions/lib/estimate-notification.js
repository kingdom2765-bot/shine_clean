import { randomUUID } from 'node:crypto';

export const DEFAULT_RECIPIENT = 'kingdom2765@gmail.com';
const DAY = 86400000;
const MAX_ATTEMPTS = 5;
// Longer than the function's 120-second execution limit.
const LEASE_MS = 180000;
const terminal = new Set(['sent', 'failed', 'needs_review', 'skipped']);
const oneLine = (value, fallback = '미입력') => String(value ?? '').replace(/[\r\n\u0000-\u001f\u007f]+/g, ' ').trim() || fallback;

export function maskPhone(value) {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (!/^0\d{8,10}$/.test(digits)) return '관리자 페이지에서 확인';
  const prefix = digits.startsWith('02') ? '02' : digits.slice(0, 3);
  return `${prefix}-****-${digits.slice(-4)}`;
}

export function buildEstimateMail(requestId, record) {
  const at = record.createdAt?.toMillis?.();
  const createdAt = Number.isFinite(at)
    ? new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(at) + ' (KST)'
    : '접수 시각 확인 필요';
  const rows = [
    ['접수번호', requestId], ['접수 시각', createdAt],
    ['병원명', record.clinicName], ['담당자', record.contactName], ['소재지', record.address],
    ['진료 유형', record.clinicType], ['전용면적', record.area || '상담 시 확인'], ['관리 주기', record.frequency],
    ['화장실 청소', record.toiletIncluded === true ? '포함' : record.toiletIncluded === false ? '미포함' : '상담 시 확인'],
    ['업체교체 상담', record.changeConsultation === true ? '희망' : '미선택'],
    ['신규개원 상담', record.newOpeningConsultation === true ? '희망' : '미선택'],
    ['연락처', maskPhone(record.phone)],
  ];
  return {
    subject: `[원내케어 신규 견적] ${oneLine(record.clinicName)} (${oneLine(record.address)})`,
    text: rows.map(([label, value]) => `${label}: ${oneLine(value)}`).join('\n')
      + `\n\n요청사항:\n${String(record.message || '없음').replace(/\u0000/g, '')}\n\n관리자 페이지: https://www.wonnaecare.co.kr/p6-admin.html\n전체 연락처는 관리자 로그인 후 확인해 주세요.\n콩이 중복 보고 식별자: ${requestId}`,
  };
}

export function mailSettings({ host, port, user, pass, to }) {
  if (!['smtp.naver.com', 'smtp.gmail.com'].includes(host) || Number(port) !== 465) throw new Error('INVALID_SMTP_CONFIG');
  const email = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
  const recipients = [...new Set(String(to).split(',').map(v => v.trim()).filter(Boolean))];
  if (!email.test(user) || !pass || !recipients.length || recipients.some(v => !email.test(v))) throw new Error('INVALID_SMTP_CONFIG');
  return {
    transport: { host, port: 465, secure: true, auth: { user, pass }, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 30000, logger: false, debug: false },
    from: { name: '원내케어 견적 알림', address: user }, to: recipients,
  };
}

// Inject SMTP and Firestore so failure and duplicate paths can be tested without sending mail.
export function createEstimateNotifier({ db, timestamp, sendMail, logger = console, now = Date.now, token = randomUUID }) {
  return async event => {
    const requestId = event.params?.requestId;
    if (!/^[a-f0-9-]{36}$/.test(requestId || '') || !event.data?.exists) throw new Error('INVALID_ESTIMATE_EVENT');
    const ref = db.doc(`estimate_notifications/${requestId}`);
    const requestRef = db.doc(`estimate_requests/${requestId}`);
    const ownerToken = token();
    let outcome;
    let record;
    await db.runTransaction(async tx => {
      // Callback can run again after a transaction conflict.
      outcome = undefined;
      const [stateSnap, requestSnap] = await Promise.all([tx.get(ref), tx.get(requestRef)]);
      const state = stateSnap.data() || {};
      if (terminal.has(state.status)) { outcome = 'done'; return; }
      const started = state.firstAttemptAt?.toMillis?.() ?? now();
      const expiresAt = state.expiresAt || timestamp(started + 90 * DAY);
      if (!requestSnap.exists) {
        tx.set(ref, { status: 'skipped', reason: 'request_deleted', expiresAt }); outcome = 'done'; return;
      }
      if (state.status === 'sending' && state.leaseUntil?.toMillis?.() > now()) { outcome = 'busy'; return; }
      if ((state.attemptCount || 0) >= MAX_ATTEMPTS || now() - started >= DAY) {
        tx.set(ref, { ...state, status: 'failed', lastErrorCode: 'RETRY_LIMIT', updatedAt: timestamp(now()), expiresAt }); outcome = 'failed'; return;
      }
      record = requestSnap.data();
      tx.set(ref, { ...state, status: 'sending', ownerToken, attemptCount: (state.attemptCount || 0) + 1,
        firstAttemptAt: timestamp(started), updatedAt: timestamp(now()), leaseUntil: timestamp(now() + LEASE_MS), expiresAt });
      outcome = 'send';
    });
    if (outcome === 'busy') throw new Error('ESTIMATE_NOTIFICATION_BUSY');
    if (outcome === 'failed') logger.error('estimate_notification_failed', { requestId, code: 'RETRY_LIMIT' });
    if (outcome !== 'send') return;
    const finish = async values => db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (snap.data()?.ownerToken !== ownerToken) throw new Error('ESTIMATE_NOTIFICATION_LEASE_LOST');
      tx.set(ref, { ...snap.data(), ...values, updatedAt: timestamp(now()), leaseUntil: timestamp(0) });
    });
    let info;
    try {
      info = await sendMail(buildEstimateMail(requestId, record));
    } catch (error) {
      // Do not persist/log SMTP messages: they can contain addresses, body data or credentials.
      const code = /^[A-Z0-9_]{1,40}$/.test(error.code || '') ? error.code : 'SMTP_ERROR';
      const permanent = code === 'EAUTH' || error.message === 'INVALID_SMTP_CONFIG' || (error.responseCode >= 500 && error.responseCode !== 503);
      await finish({ status: permanent ? 'failed' : 'retryable', lastErrorCode: code });
      logger.error('estimate_notification_failed', { requestId, code, retryable: !permanent });
      if (!permanent) throw new Error(`ESTIMATE_NOTIFICATION_RETRY_${code}`);
      return;
    }
    // Partial acceptance must not blindly resend to recipients who already got the message.
    const accepted = info.accepted?.length || 0;
    const rejected = info.rejected?.length || 0;
    const status = accepted && !rejected ? 'sent' : 'needs_review';
    try {
      await finish({ status, ...(accepted ? { sentAt: timestamp(now()) } : {}), messageId: String(info.messageId || ''), acceptedCount: accepted, rejectedCount: rejected,
        lastErrorCode: status === 'sent' ? null : 'RECIPIENT_ACCEPTANCE' });
    } catch {
      logger.error('estimate_notification_state_write_failed', { requestId, code: 'POST_SEND_STATE_WRITE' });
      // A retry after the lease expires may send a duplicate. SMTP has no atomic commit with Firestore.
      throw new Error('ESTIMATE_NOTIFICATION_POST_SEND_STATE_WRITE');
    }
    logger[status === 'sent' ? 'info' : 'error'](`estimate_notification_${status}`, { requestId, acceptedCount: accepted, rejectedCount: rejected });
  };
}
