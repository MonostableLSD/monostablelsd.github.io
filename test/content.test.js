'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parseNote, validDate, checkNotes, references } = require('../lib/content');
const { renderPost } = require('../lib/render-post');
const { publishPlan } = require('../lib/publish-plan');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aRVEAAAAASUVORK5CYII=', 'base64');
const note = (fields = '', body = '一篇笔记。') => `---\ntitle: 测试\ndate: 2024-02-29 10:30:00\nabbrlink: abc123\ncategories: [数字花园]\ndescription: 文章摘要\n${fields}---\n${body}`;
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aemaeth-content-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const dir of ['_posts', '_drafts', '_notes/private']) fs.mkdirSync(path.join(root, 'source', dir), { recursive: true });
  const file = path.join(root, 'source', '_posts', '测试 post.md');
  fs.writeFileSync(file, note());
  return { root, file };
}
test('parse real YAML; reject duplicate keys and invalid YAML', () => {
  assert.equal(parseNote(note()).meta.title, '测试');
  assert.throws(() => parseNote(note('title: duplicate\n')));
  assert.throws(() => parseNote('---\ntitle: [broken\n---\ntext'));
});
test('reject invalid calendar dates without treating clone time as an edit', () => {
  assert.equal(validDate('2024-02-29 23:59:59'), true);
  for (const date of ['2025-02-29', '2024-04-31', '2024-12-01 25:00:00', 'tomorrow']) assert.equal(validDate(date), false);
});
test('wiki links in fenced and inline code are examples, not errors', () => {
  assert.equal(references('`[[example]]`\n\n```md\n![[image.png]]\n```').length, 0);
  assert.equal(references('See [[example]]').some(ref => ref.wiki), true);
});
test('publication guard rejects draft and sensitive content in _posts', t => {
  const { root, file } = fixture(t);
  for (const fields of ['status: draft\n', 'published: false\n', 'sensitive: true\n', 'published: "false"\n']) {
    fs.writeFileSync(file, note(fields));
    assert.ok(checkNotes(root).errors.length);
  }
});
test('draft checks allow unfinished summary, ready checks require it', t => {
  const { root } = fixture(t);
  const file = path.join(root, 'source/_drafts/draft.md');
  fs.writeFileSync(file, note('status: draft\npublished: false\n').replace('abbrlink: abc123', 'abbrlink: def123').replace('description: 文章摘要', 'description: ""'));
  assert.equal(checkNotes(root, { mode: 'draft', files: [file] }).errors.length, 0);
  assert.ok(checkNotes(root, { mode: 'ready', files: [file] }).errors.some(error => error.includes('description')));
});
test('duplicate permanent IDs are blocked case-insensitively', t => {
  const { root } = fixture(t);
  fs.writeFileSync(path.join(root, 'source/_posts/second.md'), note().replace('abc123', 'ABC123'));
  assert.ok(checkNotes(root).errors.some(error => error.includes('重复')));
});
test('public links cannot target private notes or draft attachments', t => {
  const { root, file } = fixture(t);
  fs.writeFileSync(path.join(root, 'source/_notes/private/private.md'), note());
  fs.writeFileSync(path.join(root, 'source/_drafts/draft.md'), note());
  fs.writeFileSync(file, note('', '[private](../_notes/private/private.md)\n[draft](../_drafts/draft.md)'));
  assert.equal(checkNotes(root).errors.filter(error => error.includes('尚未发布')).length, 2);
});
test('relative images, encoded spaces, dimensions and stable heading IDs survive rendering', t => {
  const { root, file } = fixture(t);
  const assets = file.replace(/\.md$/, '');
  fs.mkdirSync(assets);
  fs.writeFileSync(path.join(assets, 'test image.png'), png);
  fs.writeFileSync(file, note('', '![示波器](测试%20post/test%20image.png)'));
  assert.deepEqual(checkNotes(root).errors, []);
  const html = renderPost(root, file, '<h1 id="old-anchor">Title</h1><h2 id="sub">Sub</h2><img src="测试%20post/test%20image.png" alt="示波器">', 'archives/abc123.html');
  assert.match(html, /<h2 id="old-anchor">/);
  assert.match(html, /<h3 id="sub">/);
  assert.match(html, /src="\/archives\/abc123\/test%20image.png"/);
  assert.match(html, /width="1" height="1"/);
});
test('image case mismatch and raw HTML image typos are caught before Linux deployment', t => {
  const { root, file } = fixture(t);
  fs.mkdirSync(file.replace(/\.md$/, ''));
  fs.writeFileSync(path.join(file.replace(/\.md$/, ''), 'Image.png'), png);
  fs.writeFileSync(file, note('', '<img src="测试%20post/image.png">'));
  assert.ok(checkNotes(root).errors.some(error => error.includes('大小写')));
});
test('Obsidian Markdown links point to stable website URLs with fragments', t => {
  const { root, file } = fixture(t);
  const html = renderPost(root, file, '<a href="测试%20post.md#old-anchor">Another note</a>', 'archives/abc123.html');
  assert.match(html, /href="\/archives\/abc123.html#old-anchor"/);
  const spaced = renderPost(root, file, '<a href="测试%20post.md#Heading%20with%20spaces">A section</a>', 'archives/abc123.html');
  assert.match(spaced, /#Heading-with-spaces/);
});

test('publishing preparation preserves assets and rejects destination conflicts', t => {
  const { root, file } = fixture(t);
  const draft = path.join(root, 'source/_drafts/new note.md');
  fs.writeFileSync(draft, note('status: draft\npublished: false\n').replace('abc123', 'def456'));
  fs.mkdirSync(draft.replace(/\.md$/, ''));
  const plan = publishPlan(root, draft);
  assert.deepEqual(plan.assets, { from: '_drafts/new note', to: '_posts/new note' });
  assert.equal(plan.to, '_posts/new note.md');
  assert.ok(fs.existsSync(draft), 'planning must not move files');
  assert.throws(() => publishPlan(root, file), /_drafts/);
  fs.mkdirSync(path.join(root, 'source/_posts/new note'));
  assert.throws(() => publishPlan(root, draft), /已存在/);
});
