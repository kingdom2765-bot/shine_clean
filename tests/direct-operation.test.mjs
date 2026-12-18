import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

test('confirmed direct operation compares responsibility and each visible FAQ matches its structured answer', async () => {
  for (const path of ['area/seocho.html', 'p4-change-guide.html', 'p2-why-specialist.html']) {
    const doc = new JSDOM(await readFile(new URL(`../${path}`, import.meta.url), 'utf8')).window.document;
    const table = doc.querySelector('.direct-operation-table');
    assert.ok(table, path);
    assert.equal(table.getAttribute('tabindex'), '0');
    assert.equal(table.querySelectorAll('tbody tr').length, 3);
    for (const phrase of ['재도급·하청 없는 직영 운영', '직영 팀장이 병원 담당자와 직접 소통', '즉시 반영', '바로 대체 투입']) assert.ok(table.textContent.includes(phrase), `${path}: ${phrase}`);
    const faq = [...doc.querySelectorAll('script[type="application/ld+json"]')].map(node => JSON.parse(node.textContent)).find(item => item['@type'] === 'FAQPage');
    assert.ok(faq, path);
    const items = [...doc.querySelectorAll('.direct-operation-faq')];
    assert.equal(items.length, 3);
    for (const item of items) {
      const question = item.querySelector('h3').textContent.trim();
      const answer = item.querySelector('p').textContent.replace(/\s+/g, ' ').trim();
      const matches = faq.mainEntity.filter(entry => entry.name === question);
      assert.equal(matches.length, 1, `${path}: ${question}`);
      assert.equal(matches[0].acceptedAnswer.text, answer, `${path}: visible answer is the source of truth`);
    }
    assert.doesNotMatch(table.textContent, /대형 업체는|플랫폼 업체는|보험|99\.9|98\.4/);
  }
});
