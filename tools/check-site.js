'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { parseNote, markdownFiles } = require('../lib/content');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'public');
const problems = [];
const files = [];
function walk(dir) {
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, item.name);
    if (item.isDirectory()) walk(file); else files.push(file);
  }
}
walk(output);
for (const required of ['index.html', 'atom.xml', 'sitemap.xml', 'search.xml', '404.html', 'robots.txt', 'CNAME']) {
  if (!fs.existsSync(path.join(output, required))) problems.push(`缺少 ${required}`);
}
for (const file of files) {
  const relative = path.relative(output, file).replace(/\\/g, '/');
  if (/(^|\/)(?:_drafts|_notes|_template|\.obsidian)(\/|$)|\.md$/i.test(relative)) problems.push(`不应发布的文件：${relative}`);
  if (!file.endsWith('.html')) continue;
  const doc = new JSDOM(fs.readFileSync(file, 'utf8')).window.document;
  if (!doc.querySelector('.reading-header')) problems.push(`${relative}: 页面导航缺失`);
  for (const node of doc.querySelectorAll('img[src],a[href],script[src],link[href]')) {
    const href = node.getAttribute('src') || node.getAttribute('href');
    if (!href || /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(href)) continue;
    const pathname = decodeURIComponent(href.split(/[?#]/)[0]);
    if (!pathname) continue;
    let target = path.resolve(pathname.startsWith('/') ? output : path.dirname(file), '.' + (pathname.startsWith('/') ? pathname : '/' + pathname));
    if (!pathname.startsWith('/')) target = path.resolve(path.dirname(file), pathname);
    if (fs.existsSync(target) && fs.statSync(target).isDirectory()) target = path.join(target, 'index.html');
    if (!fs.existsSync(target)) problems.push(`${relative}: 失效链接 ${href}`);
  }
  if (/^archives\/[a-f\d]+\.html$/.test(relative) && doc.querySelectorAll('h1').length !== 1) problems.push(`${relative}: 文章应只有一个 h1 标题`);
}
for (const file of markdownFiles(path.join(root, 'source', '_posts'))) {
  const { meta } = parseNote(fs.readFileSync(file, 'utf8'));
  if (!fs.existsSync(path.join(output, 'archives', `${meta.abbrlink}.html`))) problems.push(`永久链接丢失：${meta.abbrlink}`);
}
if (problems.length) {
  console.error([...new Set(problems)].join('\n'));
  process.exitCode = 1;
} else console.log(`检查 ${files.length} 个产物：文章永久链接、图片、内部链接和发布范围均通过。`);
