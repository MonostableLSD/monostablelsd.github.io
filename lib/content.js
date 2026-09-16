'use strict';

const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');
const { marked } = require('marked');
const { JSDOM } = require('jsdom');

const slash = value => value.replace(/\\/g, '/');
const within = (parent, child) => child === parent || child.startsWith(parent + path.sep);

function markdownFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? markdownFiles(file) : /\.md$/i.test(entry.name) ? [file] : [];
  });
}

function parseNote(text) {
  const match = text.replace(/^\uFEFF/, '').match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)$/);
  if (!match) throw new Error('缺少完整的 YAML 属性区（---）');
  const meta = yaml.load(match[1], { schema: yaml.JSON_SCHEMA });
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) throw new Error('YAML 属性必须是键值对象');
  return { meta, body: match[2] };
}

function validDate(value) {
  if (typeof value !== 'string') return false;
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?(?:Z|[+-]\d{2}:?\d{2})?)?$/);
  if (!m) return false;
  const [, y, mo, d, h = '0', mi = '0', s = '0'] = m;
  const date = new Date(Date.UTC(+y, +mo - 1, +d));
  return date.getUTCFullYear() === +y && date.getUTCMonth() === +mo - 1 && date.getUTCDate() === +d && +h < 24 && +mi < 60 && +s < 60;
}

function isPublic(meta) {
  return meta.published !== false && meta.sensitive !== true && (!meta.status || meta.status === 'published');
}

function decodeTarget(href) {
  const split = String(href).search(/[?#]/);
  const raw = split < 0 ? String(href) : String(href).slice(0, split);
  return { pathname: decodeURIComponent(raw), suffix: split < 0 ? '' : String(href).slice(split) };
}

function isExternal(href) {
  return /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(href);
}

// Verify casing as well as existence: the writer uses Windows, Pages builds on Linux.
function exactFile(source, file) {
  if (!within(source, file)) return false;
  let current = source;
  for (const part of path.relative(source, file).split(path.sep)) {
    if (!fs.existsSync(current) || !fs.statSync(current).isDirectory() || !fs.readdirSync(current).includes(part)) return false;
    current = path.join(current, part);
  }
  return fs.statSync(current).isFile() && within(fs.realpathSync(source), fs.realpathSync(current));
}

function resolveReference(root, file, href, image = false) {
  if (isExternal(href)) return null;
  const source = path.join(root, 'source');
  const { pathname, suffix } = decodeTarget(href);
  const assetDir = path.join(path.dirname(file), path.basename(file, '.md'));
  const candidates = pathname.startsWith('/')
    ? [path.resolve(source, '.' + pathname)]
    : [path.resolve(path.dirname(file), pathname), ...(image ? [path.resolve(assetDir, pathname)] : [])];
  const resolved = candidates.find(candidate => exactFile(source, candidate));
  if (!resolved) throw new Error(`文件不存在或大小写不一致：${href}`);
  if (image && !within(assetDir, resolved) && !within(path.join(source, 'images'), resolved)) {
    throw new Error(`图片应放在当前笔记的同名目录或 images/：${href}`);
  }
  return { file: resolved, suffix, assetDir };
}

function references(body) {
  const refs = [];
  marked.walkTokens(marked.lexer(body), token => {
    if (token.type === 'image' || token.type === 'link') refs.push({ href: token.href, image: token.type === 'image' });
    if (token.type === 'text' && !token.tokens && /!?\[\[[\s\S]*?\]\]/.test(token.text)) refs.push({ wiki: true });
    if (token.type === 'html') {
      const dom = JSDOM.fragment(token.text);
      for (const el of dom.querySelectorAll('img[src],a[href]')) {
        if (!el.closest('pre,code')) refs.push({ href: el.getAttribute(el.tagName === 'IMG' ? 'src' : 'href'), image: el.tagName === 'IMG' });
      }
    }
  });
  return refs;
}

function checkNotes(root, options = {}) {
  const source = path.join(root, 'source');
  const posts = markdownFiles(path.join(source, '_posts'));
  const files = options.files || posts;
  const errors = [];
  const warnings = [];
  const ids = new Map();
  const records = new Map();
  const issue = (file, message, warning = false) => (warning ? warnings : errors).push(`${slash(path.relative(root, file))}: ${message}`);
  for (const file of new Set([...posts, ...files])) {
    try {
      const record = parseNote(fs.readFileSync(file, 'utf8'));
      records.set(file, record);
      const id = String(record.meta.abbrlink || '').toLowerCase();
      if (id) {
        if (ids.has(id)) issue(file, `永久链接 abbrlink 与 ${slash(path.relative(source, ids.get(id)))} 重复`);
        else ids.set(id, file);
      }
    } catch (error) { issue(file, error.message); }
  }
  for (const file of files) {
    const record = records.get(file);
    if (!record) continue;
    const { meta, body } = record;
    const draft = options.mode === 'draft';
    if (typeof meta.title !== 'string' || !meta.title.trim()) issue(file, '请填写 title');
    if (!validDate(meta.date)) issue(file, 'date 必须是有效的 YYYY-MM-DD HH:mm:ss 日期');
    if (meta.updated && !validDate(meta.updated)) issue(file, 'updated 不是有效日期');
    for (const key of ['sensitive', 'published']) {
      if (meta[key] !== undefined && typeof meta[key] !== 'boolean') issue(file, `${key} 应为 true 或 false，不要加引号`);
    }
    if (!/^[a-f\d]{1,8}$/i.test(String(meta.abbrlink || ''))) issue(file, '请填写稳定的 abbrlink（1–8 位十六进制）', draft);
    if (typeof meta.description !== 'string' || !meta.description.trim()) issue(file, '请填写 description（首页摘要）', draft);
    if (!meta.categories || (Array.isArray(meta.categories) && !meta.categories.some(Boolean))) issue(file, '请填写 categories', draft);
    if (!body.trim()) issue(file, '正文仍为空', draft);
    if (options.mode !== 'draft' && meta.sensitive === true) issue(file, 'sensitive: true 的笔记不能发布');
    if (!options.mode && !isPublic(meta)) issue(file, '未发布的内容应留在 _drafts/，不能放在 _posts/');
    for (const ref of references(body)) {
      if (ref.wiki) { issue(file, '正文中的双链请改用 Markdown 链接；代码示例中的双链不受限制'); continue; }
      if (/^file:/i.test(ref.href)) { issue(file, '请勿使用本机 file: 链接'); continue; }
      if (isExternal(ref.href)) continue;
      try {
        const { pathname } = decodeTarget(ref.href);
        if (!ref.image && !/\.md$/i.test(pathname)) continue;
        const target = resolveReference(root, file, ref.href, ref.image);
        if (!ref.image) {
          const targetMeta = records.get(target.file)?.meta;
          if (!within(path.join(source, '_posts'), target.file) || !targetMeta || !isPublic(targetMeta)) {
            issue(file, `链接目标尚未发布：${ref.href}`);
          }
        }
      } catch (error) { issue(file, error.message); }
    }
  }
  return { errors, warnings, count: files.length, records };
}

module.exports = { parseNote, validDate, isPublic, markdownFiles, checkNotes, references, resolveReference, decodeTarget, isExternal, slash, within };
