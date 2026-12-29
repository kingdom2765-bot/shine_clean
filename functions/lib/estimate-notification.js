import { randomUUID } from 'node:crypto';

export const DEFAULT_RECIPIENT = 'kingdom2765@gmail.com';
export const DEFAULT_RESEND_FROM = '원내케어 <noreply@wonnaecare.co.kr>';
const DAY = 86400000;
const MAX_ATTEMPTS = 5;
// Longer than the function's 120-second execution limit.
const LEASE_MS = 180000;
const terminal = new Set(['sent', 'failed', 'needs_review', 'skipped']);
const oneLine = (value, fallback = '미입력') => String(value ?? '').replace(/[\r\n\u0000-\u001f\u007f]+/g, ' ').trim() || fallback;

const EMAIL_PATTERN = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

export function isValidEmail(value) {
  const email = String(value ?? '').trim();
  return email.length > 0 && email.length <= 254 && EMAIL_PATTERN.test(email);
}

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

export function buildCustomerEstimateMail(requestId, record) {
  const clinicName = oneLine(record.clinicName);
  const contactName = oneLine(record.contactName);
  const address = oneLine(record.address);
  return {
    to: String(record.email).trim(),
    subject: `[원내케어] 무료 견적 요청이 접수되었습니다 (${clinicName})`,
    text: [
      '안녕하세요, 원내케어입니다.',
      '남겨 주신 무료 견적 요청이 정상적으로 접수되었습니다.',
      '',
      `- 접수번호: ${requestId}`,
      `- 병원명: ${clinicName}`,
      `- 담당자: ${contactName}`,
      `- 병원 소재지: ${address}`,
      '',
      '내용을 확인한 뒤 담당자가 빠르게 연락드리겠습니다.',
      '감사합니다. 원내케어 드림.',
      '※ 본 메일은 발신 전용입니다. 회신이 어려우니 추가 문의는 전화(010-8781-3412) 또는 홈페이지로 부탁드립니다.',
    ].join('\n'),
  };
}

export function buildEstimateTelegramText(requestId, record) {
  const consultationTypes = [
    record.changeConsultation === true ? '기존 업체 교체 상담' : null,
    record.newOpeningConsultation === true ? '신규 OPEN 병원 상담' : null,
  ].filter(Boolean).join(', ') || '일반 정기청소 상담';
  const emailLabel = isValidEmail(record.email) ? '입력됨' : '미입력';
  return [
    '[원내케어 신규 견적 접수]',
    `접수번호: ${requestId}`,
    `병원명: ${oneLine(record.clinicName)}`,
    `담당자: ${oneLine(record.contactName)}`,
    `연락처: ${maskPhone(record.phone)}`,
    `이메일: ${emailLabel}`,
    `소재지: ${oneLine(record.address)}`,
    `상담 유형: ${consultationTypes} (${oneLine(record.clinicType)}, ${oneLine(record.frequency)})`,
  ].join('\n');
}

export function mailSettings({ host, port, user, pass, to }) {
  if (!['smtp.naver.com', 'smtp.gmail.com'].includes(host) || Number(port) !== 465) throw new Error('INVALID_SMTP_CONFIG');
  const recipients = [...new Set(String(to).split(',').map(v => v.trim()).filter(Boolean))];
  if (!EMAIL_PATTERN.test(user) || !pass || !recipients.length || recipients.some(v => !EMAIL_PATTERN.test(v))) throw new Error('INVALID_SMTP_CONFIG');
  return {
    transport: { host, port: 465, secure: true, auth: { user, pass }, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 30000, logger: false, debug: false },
    from: { name: '원내케어 견적 알림', address: user }, to: recipients,
  };
}

// Inject SMTP and Firestore so failure and duplicate paths can be tested without sending mail.
export function createEstimateNotifier({ db, timestamp, sendMail, getTelegramConfig, getResendConfig, fetchImpl = globalThis.fetch, logger = console, now = Date.now, token = randomUUID }) {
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

    // Customer auto-reply email (Resend when RESEND_API_KEY is configured, otherwise Gmail SMTP fallback).
    let customerMailStatus = 'skipped';
    let customerMailProvider = 'none';
    let customerMailErrorCode = null;
    if (isValidEmail(record.email)) {
      const customerMail = buildCustomerEstimateMail(requestId, record);
      const resendConfig = typeof getResendConfig === 'function' ? getResendConfig() : null;
      const resendKey = String(resendConfig?.apiKey || '').trim();
      const resendFrom = String(resendConfig?.from || DEFAULT_RESEND_FROM).trim() || DEFAULT_RESEND_FROM;
      if (resendKey && typeof fetchImpl === 'function') {
        customerMailProvider = 'resend';
        try {
          const response = await fetchImpl('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${resendKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: resendFrom,
              to: [customerMail.to],
              subject: customerMail.subject,
              text: customerMail.text,
            }),
            signal: AbortSignal.timeout(10000),
          });
          if (response.ok) {
            customerMailStatus = 'sent';
          } else {
            customerMailStatus = 'failed';
            customerMailErrorCode = `RESEND_HTTP_${response.status}`;
            logger.error('estimate_customer_mail_failed', { requestId, provider: 'resend', code: customerMailErrorCode });
          }
        } catch (error) {
          customerMailStatus = 'failed';
          customerMailErrorCode = error?.name === 'TimeoutError' ? 'RESEND_TIMEOUT' : 'RESEND_ERROR';
          logger.error('estimate_customer_mail_failed', { requestId, provider: 'resend', code: customerMailErrorCode });
        }
      } else {
        customerMailProvider = 'smtp';
        try {
          const customerInfo = await sendMail(customerMail);
          const customerAccepted = customerInfo?.accepted?.length || 0;
          const customerRejected = customerInfo?.rejected?.length || 0;
          customerMailStatus = customerAccepted && !customerRejected ? 'sent' : 'failed';
          if (customerMailStatus === 'failed') customerMailErrorCode = 'CUSTOMER_MAIL_REJECTED';
        } catch (error) {
          customerMailStatus = 'failed';
          customerMailErrorCode = /^[A-Z0-9_]{1,40}$/.test(error.code || '') ? error.code : 'CUSTOMER_MAIL_ERROR';
          logger.error('estimate_customer_mail_failed', { requestId, provider: 'smtp', code: customerMailErrorCode });
        }
      }
    }

    // Admin Telegram instant push (best-effort; safely skipped when secrets are not configured).
    let telegramStatus = 'skipped';
    let telegramErrorCode = null;
    const telegramConfig = typeof getTelegramConfig === 'function' ? getTelegramConfig() : null;
    const botToken = String(telegramConfig?.botToken || '').trim();
    const chatId = String(telegramConfig?.chatId || '').trim();
    if (!botToken || !chatId || typeof fetchImpl !== 'function') {
      (logger.warn || logger.info).call(logger, 'estimate_telegram_skipped', { requestId, code: 'TELEGRAM_NOT_CONFIGURED' });
    } else {
      try {
        const response = await fetchImpl(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: chatId, text: buildEstimateTelegramText(requestId, record) }),
          signal: AbortSignal.timeout(10000),
        });
        if (response.ok) {
          telegramStatus = 'sent';
        } else {
          telegramStatus = 'failed';
          telegramErrorCode = `TELEGRAM_HTTP_${response.status}`;
          logger.error('estimate_telegram_failed', { requestId, code: telegramErrorCode });
        }
      } catch (error) {
        telegramStatus = 'failed';
        telegramErrorCode = error?.name === 'TimeoutError' ? 'TELEGRAM_TIMEOUT' : 'TELEGRAM_ERROR';
        logger.error('estimate_telegram_failed', { requestId, code: telegramErrorCode });
      }
    }

    try {
      await finish({
        status,
        ...(accepted ? { sentAt: timestamp(now()) } : {}),
        messageId: String(info.messageId || ''),
        acceptedCount: accepted,
        rejectedCount: rejected,
        lastErrorCode: status === 'sent' ? null : 'RECIPIENT_ACCEPTANCE',
        customerMailStatus,
        customerMailProvider,
        ...(customerMailErrorCode ? { customerMailErrorCode } : {}),
        telegramStatus,
        ...(telegramErrorCode ? { telegramErrorCode } : {}),
      });
    } catch {
      logger.error('estimate_notification_state_write_failed', { requestId, code: 'POST_SEND_STATE_WRITE' });
      // A retry after the lease expires may send a duplicate. SMTP has no atomic commit with Firestore.
      throw new Error('ESTIMATE_NOTIFICATION_POST_SEND_STATE_WRITE');
    }
    logger[status === 'sent' ? 'info' : 'error'](`estimate_notification_${status}`, { requestId, acceptedCount: accepted, rejectedCount: rejected });
  };
}
