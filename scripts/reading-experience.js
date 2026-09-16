'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { checkNotes } = require('../lib/content');
const { renderPost } = require('../lib/render-post');

hexo.extend.filter.register('before_generate', function () {
  const result = checkNotes(this.base_dir);
  if (result.errors.length) throw new Error(`发布检查失败：\n${result.errors.join('\n')}`);
  const overrides = {
    'index.njk': 'index.njk',
    '_partials/header/brand.njk': 'header-compat.njk',
    '_partials/footer.njk': 'footer.njk'
  };
  for (const [view, file] of Object.entries(overrides)) {
    this.theme.setView(view, fs.readFileSync(path.join(this.base_dir, 'theme-overrides', file), 'utf8'));
  }
});

hexo.extend.filter.register('after_post_render', function (data) {
  if (!/^_(?:posts|drafts)[/\\]/.test(data.source || '')) return data;
  const file = data.full_source || path.join(this.source_dir, data.source);
  data.content = renderPost(this.base_dir, file, data.content, data.path);
  return data;
}, 20);

hexo.extend.helper.register('reading_minutes', function (post) {
  const text = String(post.content || '').replace(/<[^>]*>/g, '');
  const chinese = (text.match(/[\u3400-\u9fff]/g) || []).length;
  const words = (text.match(/[a-z\d]+/gi) || []).length;
  return Math.max(1, Math.ceil(chinese / 400 + words / 200));
});

hexo.extend.helper.register('reading_year', () => new Date().getFullYear());
hexo.extend.helper.register('reading_topic_path', function (name) {
  return this.site.categories.toArray().find(item => item.name === name)?.path || 'categories/';
});

hexo.extend.helper.register('reading_related', function (post) {
  if (!post.categories) return [];
  const categories = new Set(post.categories.toArray().map(item => item.name));
  return this.site.posts.toArray().filter(item => item.path !== post.path && item.homepage !== false && item.categories.toArray().some(category => categories.has(category.name))).slice(0, 3);
});
