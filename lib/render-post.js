'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const sizeOf = require('image-size');
const { slugize, stripHTML, unescapeHTML } = require('hexo-util');
const { resolveReference, decodeTarget, isExternal, parseNote, slash } = require('./content');

function renderPost(root, file, html, postPath) {
  const dom = JSDOM.fragment(html);
  // Leave existing anchor IDs intact, including links bookmarked before this change.
  if (dom.querySelector('h1')) {
    for (const heading of [...dom.querySelectorAll('h1,h2,h3,h4,h5,h6')]) {
      const next = dom.ownerDocument.createElement(`h${Math.min(6, Number(heading.tagName[1]) + 1)}`);
      for (const attr of heading.attributes) next.setAttribute(attr.name, attr.value);
      next.innerHTML = heading.innerHTML;
      heading.replaceWith(next);
    }
  }
  for (const img of dom.querySelectorAll('img[src]')) {
    if (img.closest('pre,code')) continue;
    const href = img.getAttribute('src');
    if (!isExternal(href)) {
      const target = resolveReference(root, file, href, true);
      const relative = slash(path.relative(target.assetDir, target.file));
      const url = relative.startsWith('..')
        ? '/' + slash(path.relative(path.join(root, 'source'), target.file))
        : '/' + postPath.replace(/\.html$/, '').replace(/\/$/, '') + '/' + relative;
      img.setAttribute('src', encodeURI(url) + target.suffix);
      try {
        const size = sizeOf(fs.readFileSync(target.file));
        if (size.width && size.height) {
          img.setAttribute('width', size.width);
          img.setAttribute('height', size.height);
        }
      } catch { /* SVGs without intrinsic sizes remain responsive. */ }
    }
    if (!img.hasAttribute('alt')) img.setAttribute('alt', '');
    img.setAttribute('loading', 'lazy');
    img.setAttribute('decoding', 'async');
    img.classList.add('reading-image');
  }
  for (const link of dom.querySelectorAll('a[href]')) {
    if (link.closest('pre,code')) continue;
    const href = link.getAttribute('href');
    if (isExternal(href) || !/\.md$/i.test(decodeTarget(href).pathname)) continue;
    const target = resolveReference(root, file, href);
    const { meta } = parseNote(fs.readFileSync(target.file, 'utf8'));
    if (!meta.abbrlink) throw new Error(`链接目标缺少 abbrlink：${href}`);
    const suffix = target.suffix.replace(/#(.*)$/, (_, fragment) => '#' + encodeURIComponent(slugize(stripHTML(unescapeHTML(decodeURIComponent(fragment))).trim(), { transform: 0 })));
    link.setAttribute('href', `/archives/${meta.abbrlink}.html${suffix}`);
  }
  const wrapper = dom.ownerDocument.createElement('div');
  wrapper.append(dom);
  return wrapper.innerHTML;
}

module.exports = { renderPost };
