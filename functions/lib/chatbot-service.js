import { SAFE_FALLBACK_REPLY, guardReply, maskPii, stripRawUrls, buildSystemPrompt } from './chatbot-manual.js';
import { pseudonym } from './service.js';
import { DAY, dayKey } from './analytics-model.js';

export const DEFAULT_CHATBOT_MODEL = 'gemini-3.5-flash-lite';
export const RULES_COLLECTION = 'chatbot_rules';
export const RULES_CACHE_TTL_MS = 30_000;
export const MAX_RULES = 20;
export const LOGS_COLLECTION = 'chatbot_logs';
export const LOG_RETENTION_DAYS = 180;
const MAX_MESSAGE_LENGTH = 300;
const MAX_HISTORY_TURNS = 4;
const LIMIT_PER_MINUTE = 10;
const LIMIT_PER_DAY = 40;
const LIMIT_SITE_PER_DAY = 500;
const RATE_LIMIT_MESSAGE = '지금 상담 요청이 많습니다. 무료 견적 요청 페이지에서 바로 문의를 남겨주세요.';

const resolveValue = (v) => (typeof v === 'function' ? v() : v);

function sanitizeHistory(history) {
  if (history === undefined || history === null) return [];
  if (!Array.isArray(history)) return [];
  return history
    .slice(-MAX_HISTORY_TURNS)
    .filter((item) => item && (item.role === 'user' || item.role === 'assistant') && typeof item.content === 'string')
    .map((item) => ({
      role: item.role === 'assistant' ? 'model' : 'user',
      text: item.content.trim().slice(0, MAX_MESSAGE_LENGTH),
    }))
    .filter((item) => item.text.length > 0);
}

export function createChatbotService({
  db,
  timestamp,
  now = Date.now,
  hashKey,
  geminiApiKey,
  model = DEFAULT_CHATBOT_MODEL,
  telegram,
  fetchImpl = globalThis.fetch,
  logger = console,
  ruleCacheTtlMs = RULES_CACHE_TTL_MS,
}) {
  let rulesCache = { rules: [], at: null };

  async function loadRules(currentNow) {
    if (rulesCache.at !== null && currentNow - rulesCache.at < ruleCacheTtlMs) {
      return rulesCache.rules;
    }
    try {
      const snap = await db.collection(RULES_COLLECTION).limit(50).get();
      const loaded = [];
      for (const doc of snap?.docs || []) {
        const data = typeof doc?.data === 'function' ? doc.data() : null;
        if (!data || data.active === false) continue;
        loaded.push(data);
        if (loaded.length >= MAX_RULES) break;
      }
      rulesCache = { rules: loaded, at: currentNow };
      return loaded;
    } catch (error) {
      const code = error?.code || error?.name || 'RULES_LOAD_ERROR';
      logger.error('chatbot_rules_failed', { code });
      return rulesCache.rules;
    }
  }

  return async function handle({ ip, message, history } = {}) {
    // 1. 입력 검사
    const trimmedMessage = typeof message === 'string' ? message.trim() : '';
    if (!trimmedMessage || trimmedMessage.length > MAX_MESSAGE_LENGTH) {
      return { status: 400, body: { error: '질문은 300자 이내로 입력해 주세요.' } };
    }
    const cleanHistory = sanitizeHistory(history);

    // 2. 요청 제한 (Firestore 트랜잭션 1회)
    const currentNow = Number(resolveValue(now));
    const secret = String(resolveValue(hashKey) || '').trim();
    const day = dayKey(currentNow);
    const ipHash = pseudonym(`${day}|${String(ip || 'unknown')}`, secret);
    const minuteRef = db.collection('analytics_limits').doc(`chat_m_${ipHash}_${Math.floor(currentNow / 60000)}`);
    const dayRef = db.collection('analytics_limits').doc(`chat_d_${ipHash}_${day}`);
    const siteRef = db.collection('analytics_limits').doc(`chat_all_${day}`);
    const expiresAt = timestamp(currentNow + DAY);

    let limited = false;
    await db.runTransaction(async (tx) => {
      limited = false;
      const [mSnap, dSnap, sSnap] = await Promise.all([tx.get(minuteRef), tx.get(dayRef), tx.get(siteRef)]);
      const mCount = mSnap.data()?.count || 0;
      const dCount = dSnap.data()?.count || 0;
      const sCount = sSnap.data()?.count || 0;
      if (mCount >= LIMIT_PER_MINUTE || dCount >= LIMIT_PER_DAY || sCount >= LIMIT_SITE_PER_DAY) {
        limited = true;
        return;
      }
      tx.set(minuteRef, { count: mCount + 1, expiresAt });
      tx.set(dayRef, { count: dCount + 1, expiresAt });
      tx.set(siteRef, { count: sCount + 1, expiresAt });
    });

    if (limited) {
      return {
        status: 429,
        body: {
          limited: true,
          redirect: '/p5-estimate.html',
          reply: RATE_LIMIT_MESSAGE,
          showEstimateCta: true,
          fallback: true,
        },
      };
    }

    // 3. Gemini 호출 (규칙 주입 포함)
    const apiKey = String(resolveValue(geminiApiKey) || '').trim();
    const modelName = String(resolveValue(model) || DEFAULT_CHATBOT_MODEL).trim() || DEFAULT_CHATBOT_MODEL;
    let reply = SAFE_FALLBACK_REPLY;
    let isFallback = true;
    let geminiOk = false;

    if (apiKey && typeof fetchImpl === 'function') {
      const rules = await loadRules(currentNow);
      const systemPrompt = buildSystemPrompt(rules);
      try {
        const contents = [
          ...cleanHistory.map((turn) => ({ role: turn.role, parts: [{ text: turn.text }] })),
          { role: 'user', parts: [{ text: trimmedMessage }] },
        ];
        const response = await fetchImpl(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`,
          {
            method: 'POST',
            headers: {
              'x-goog-api-key': apiKey,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents,
              generationConfig: { maxOutputTokens: 300, temperature: 0.2 },
            }),
            signal: AbortSignal.timeout(10000),
          }
        );
        if (!response.ok) {
          logger.error('chatbot_gemini_failed', { status: response.status });
        } else {
          const data = await response.json();
          const rawReply = String(data?.candidates?.[0]?.content?.parts?.map((p) => p?.text || '').join('') || '').trim();
          if (!rawReply) {
            logger.error('chatbot_gemini_empty', { code: 'EMPTY_REPLY' });
          } else {
            // 4. 후처리 (가드레일 → 날것 URL 제거)
            const guarded = guardReply(rawReply);
            const cleaned = stripRawUrls(guarded);
            if (!cleaned) {
              reply = SAFE_FALLBACK_REPLY;
              isFallback = true;
            } else {
              reply = cleaned;
              isFallback = reply === SAFE_FALLBACK_REPLY && rawReply !== SAFE_FALLBACK_REPLY;
            }
            geminiOk = true;
          }
        }
      } catch (error) {
        const code = error?.name === 'TimeoutError' ? 'GEMINI_TIMEOUT' : 'GEMINI_ERROR';
        logger.error('chatbot_gemini_failed', { code });
      }
    }

    // 5. 텔레그램 알림 (비차단)
    if (geminiOk) {
      const tgConfig = resolveValue(telegram);
      const botToken = String(tgConfig?.botToken || '').trim();
      const chatId = String(tgConfig?.chatId || '').trim();
      if (botToken && chatId && typeof fetchImpl === 'function') {
        const notifyText = `[원내케어 상담봇 자유 질문]\n질문: ${maskPii(trimmedMessage)}\n답변: ${maskPii(reply)}`;
        try {
          const tgRes = await fetchImpl(`https://api.telegram.org/bot${botToken}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: chatId, text: notifyText }),
            signal: AbortSignal.timeout(10000),
          });
          if (!tgRes.ok) {
            logger.error('chatbot_telegram_failed', { status: tgRes.status });
          }
        } catch (error) {
          const code = error?.name === 'TimeoutError' ? 'TELEGRAM_TIMEOUT' : 'TELEGRAM_ERROR';
          logger.error('chatbot_telegram_failed', { code });
        }
      }
    }

    // 6. 질문 기록 저장 (마스킹, 비차단)
    try {
      await db.collection(LOGS_COLLECTION).add({
        question: maskPii(trimmedMessage).slice(0, 300),
        answer: maskPii(reply).slice(0, 1000),
        fallback: Boolean(isFallback),
        createdAt: timestamp(currentNow),
        expiresAt: timestamp(currentNow + LOG_RETENTION_DAYS * DAY),
      });
    } catch (error) {
      const code = error?.code || error?.name || 'LOG_WRITE_ERROR';
      logger.error('chatbot_log_failed', { code });
    }

    // 7. 응답
    return {
      status: 200,
      body: {
        reply,
        showEstimateCta: true,
        fallback: isFallback,
        limited: false,
        redirect: null,
      },
    };
  };
}
