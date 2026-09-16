'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { checkNotes, within, slash } = require('./content');

function publishPlan(root, file) {
  const source = path.join(root, 'source');
  if (!within(path.join(source, '_drafts'), file) || !file.endsWith('.md')) throw new Error('只支持将 _drafts/ 中的 Markdown 草稿设为可发布');
  const result = checkNotes(root, { mode: 'ready', files: [file] });
  if (result.errors.length) throw new Error(result.errors.join('\n'));
  const target = path.join(source, '_posts', path.basename(file));
  const asset = file.replace(/\.md$/, '');
  const targetAsset = target.replace(/\.md$/, '');
  if (fs.existsSync(target) || fs.existsSync(targetAsset)) throw new Error('目标文章或附件目录已存在，请先给草稿换一个名称');
  return {
    from: slash(path.relative(source, file)),
    to: slash(path.relative(source, target)),
    assets: fs.existsSync(asset) ? { from: slash(path.relative(source, asset)), to: slash(path.relative(source, targetAsset)) } : null
  };
}
module.exports = { publishPlan };
