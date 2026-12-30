import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from '../scripts/build.mjs';
import { chatConfig } from '../chat-config.js';

const root = new URL('../', import.meta.url);

test('WON-DEV-28: 상담봇 위젯이 공개 페이지에 연결되고 p5~p9에서는 제외된다', async () => {
  await build();

  const included = [
    { path: 'index.html', prefix: './' },
    { path: 'p1-hospital-regular-cleaning.html', prefix: './' },
    { path: 'opening-cleaning.html', prefix: './' },
    { path: 'p3-our-work-page-2.html', prefix: './' },
    { path: 'clinic/dermatology.html', prefix: '../' },
    { path: 'area/gangnam.html', prefix: '../' },
    { path: 'info/hospital-relocation-opening-cleaning-checklist/index.html', prefix: '../../' },
    { path: 'hospital-law/infection-control/environmental-surface-cleaning-disinfection-rules/index.html', prefix: '../../../' },
  ];

  for (const { path, prefix } of included) {
    const html = await readFile(new URL(path, root), 'utf8');
    const escapedPrefix = prefix.replace(/\./g, '\\.');
    assert.match(
      html,
      new RegExp(`<link rel="stylesheet" href="${escapedPrefix}chat-widget\\.css\\?v=[a-f0-9]{12}">`),
      `${path}: versioned chat-widget.css link missing`
    );
    assert.match(
      html,
      new RegExp(`<script type="module" src="${escapedPrefix}chat-widget\\.js"></script>`),
      `${path}: chat-widget.js module script missing`
    );
  }

  const excluded = [
    'p5-estimate.html',
    'p6-admin.html',
    'p7-clients.html',
    'p8-analytics.html',
    'p9-field.html',
  ];
  for (const path of excluded) {
    const html = await readFile(new URL(path, root), 'utf8');
    assert.doesNotMatch(html, /chat-widget\.css/, `${path}: chat-widget.css must be excluded`);
    assert.doesNotMatch(html, /chat-widget\.js/, `${path}: chat-widget.js must be excluded`);
  }
});

test('WON-DEV-28: chat-config.js 설정과 package-site.mjs 자산 목록이 유효하다', async () => {
  assert.equal(typeof chatConfig.enabled, 'boolean');
  assert.equal(chatConfig.enabled, true);
  assert.match(chatConfig.endpoint, /^https:\/\/.*chatbotReply$/);
  assert.equal(chatConfig.maxChars, 300);

  const pkgScript = await readFile(new URL('scripts/package-site.mjs', root), 'utf8');
  for (const asset of ['chat-widget.js', 'chat-widget.css', 'chat-config.js']) {
    assert.ok(pkgScript.includes(`'${asset}'`), `package-site.mjs missing ${asset}`);
  }
});
