import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const read = name => readFile(new URL(`../${name}`, import.meta.url), 'utf8');

test('home hero gives direct operation and dedicated staff top-level visual emphasis without touching the headline', async () => {
  const doc = new JSDOM(await read('index.html')).window.document;
  const hero = doc.querySelector('.motion-hero');
  assert.ok(hero, 'hero section exists');
  const h1 = hero.querySelector('h1');
  assert.match(h1.textContent, /^병원 정기청소 전문업체,\s*원내케어$/);
  const keywords = [...hero.querySelectorAll('.hero-title-panel .hero-keywords .hero-keyword')].map(node => node.textContent.trim());
  assert.deepEqual(keywords, ['직영운영', '전담인력']);
  for (const word of keywords) {
    const node = [...hero.querySelectorAll('.hero-title-panel .hero-keyword')].find(item => item.textContent.trim() === word);
    assert.ok(node, `hero keyword chip: ${word}`);
    assert.notEqual(node.closest('[style*="display:none"]'), node);
  }
  const intro = hero.querySelector('.hero-body p');
  assert.equal(intro.querySelectorAll('.keyword-highlight').length, 2);
  for (const word of ['직영운영', '전담인력']) {
    assert.ok([...intro.querySelectorAll('.keyword-highlight')].some(node => node.textContent.trim() === word), `intro highlight: ${word}`);
  }
  assert.doesNotMatch(hero.textContent, /100%|업계 최고|보장/);
});

test('home keyword styling survives CSS and mobile rules keep the chips visible', async () => {
  const css = await read('styles.css');
  assert.match(css, /\.hero-keyword\{[^}]*font-size:26px[^}]*font-weight:800/);
  assert.match(css, /@media\(max-width:767px\)\{\s*\.hero-keywords\{gap:8px;margin-top:-12px\}\s*\.hero-keyword\{[^}]*font-size:23px[^}]*\}/);
  assert.match(css, /\.keyword-highlight\{[^}]*font-weight:700/);
  const motion = await read('motion.css');
  assert.match(motion, /\.hero-title-panel>\[data-hero-part\]:not\(h1\):not\(\.hero-keywords\)\{display:none\}/);
  assert.match(motion, /\.hero-title-panel\{[^}]*min-height:332px/);
  assert.equal((await read('pages/index.html')).includes('hero-keywords'), true);
});
