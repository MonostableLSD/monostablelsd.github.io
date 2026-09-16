'use strict';
const { Plugin, Modal, Setting, Notice, MarkdownView, PluginSettingTab, normalizePath } = require('obsidian');
const path = require('node:path');
const { execFile, spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
function timestamp() {
  const d = new Date(), pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
function safeName(title) { return title.replace(/[\\/:*?"<>|#[\]^]/g, '-').replace(/[. ]+$/g, '').trim(); }

class ResultModal extends Modal {
  constructor(app, title, message) { super(app); this.heading = title; this.message = message; }
  onOpen() {
    this.titleEl.setText(this.heading);
    this.contentEl.createEl('pre', { text: this.message, cls: 'workbench-result' });
    new Setting(this.contentEl).addButton(button => button.setButtonText('关闭').onClick(() => this.close()));
  }
}
class NewNoteModal extends Modal {
  constructor(plugin, blog, categories = []) { super(plugin.app); this.plugin = plugin; this.blog = blog; this.noteTitle = ''; this.categories = categories; this.category = categories[0] || ''; }
  onOpen() {
    this.titleEl.setText(this.blog ? '新建博客草稿' : '开始一条随手记');
    new Setting(this.contentEl).setName('标题').addText(input => {
      this.input = input;
      input.setPlaceholder(this.blog ? '这次想写什么？' : '留空则使用当前时间').onChange(value => this.noteTitle = value);
      input.inputEl.addEventListener('keydown', event => { if (event.key === 'Enter') this.create(); });
    });
    if (this.blog) new Setting(this.contentEl).setName('专题').addDropdown(select => {
      this.categories.forEach(category => select.addOption(category, category));
      select.onChange(value => this.category = value);
    });
    this.contentEl.createEl('p', { text: this.blog ? '草稿保存在 _drafts/；填好摘要后可检查并设为可发布文章。' : '随手记保存在 _notes/private/，已排除在 Git 提交和网站构建之外。', cls: 'setting-item-description' });
    new Setting(this.contentEl).addButton(button => button.setButtonText('开始写作').setCta().onClick(() => this.create()));
    this.input.inputEl.focus();
  }
  async create() {
    if (this.creating) return;
    const title = this.noteTitle.trim() || (this.blog ? '' : `随手记 ${timestamp().replace(/:/g, '')}`);
    if (!safeName(title)) return new Notice('先给草稿取个标题');
    this.creating = true;
    try { await this.plugin.newNote(title, this.blog, this.category); this.close(); }
    catch (error) { this.creating = false; new Notice(error.message); }
  }
}
class WorkbenchSettings extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  display() {
    this.containerEl.empty();
    new Setting(this.containerEl).setName('Node.js 路径').setDesc('本机预览和检查使用；其他电脑可留为 node。此设置不会提交到仓库。').addText(input => input.setValue(this.plugin.settings.nodePath).onChange(async value => {
      this.plugin.settings.nodePath = value.trim() || 'node';
      await this.plugin.saveData(this.plugin.settings);
    }));
  }
}

module.exports = class BlogWorkbench extends Plugin {
  async onload() {
    this.settings = Object.assign({ nodePath: 'node' }, await this.loadData());
    this.root = path.dirname(this.app.vault.adapter.getBasePath());
    this.addSettingTab(new WorkbenchSettings(this.app, this));
    this.addRibbonIcon('notebook-pen', '新建随手记', () => new NewNoteModal(this, false).open());
    this.addCommand({ id: 'new-private-note', name: '新建随手记', callback: () => new NewNoteModal(this, false).open() });
    this.addCommand({ id: 'new-blog-draft', name: '新建博客草稿', callback: () => this.action(async () => {
      const topics = JSON.parse(await this.app.vault.adapter.read('_data/topics.json'));
      new NewNoteModal(this, true, topics.map(topic => topic.name)).open();
    }) });
    this.addCommand({ id: 'check-note', name: '检查当前文章与配图', callback: () => this.action(() => this.check()) });
    this.addCommand({ id: 'preview-note', name: '预览当前文章（含草稿）', callback: () => this.action(() => this.preview()) });
    this.addCommand({ id: 'prepare-publish', name: '检查并设为可发布文章', callback: () => this.action(() => this.prepare()) });
    this.addCommand({ id: 'writing-guide', name: '打开写作指南', callback: () => this.app.workspace.openLinkText('_notes/写作指南.md', '', false) });
  }
  async action(fn) {
    if (this.busy) return new Notice('上一项操作还在进行');
    this.busy = true;
    try { await fn(); } catch (error) { new ResultModal(this.app, '还有一点需要处理', error.message).open(); }
    finally { this.busy = false; }
  }
  async ensureFolder(folder) {
    let current = '';
    for (const part of folder.split('/')) {
      current = current ? `${current}/${part}` : part;
      if (!this.app.vault.getAbstractFileByPath(current)) await this.app.vault.createFolder(current);
    }
  }
  async newNote(title, blog, category) {
    const folder = blog ? '_drafts' : '_notes/private';
    await this.ensureFolder(folder);
    const base = safeName(title);
    let target = `${folder}/${base}.md`, index = 2;
    while (this.app.vault.getAbstractFileByPath(target)) target = `${folder}/${base} ${index++}.md`;
    const content = blog
      ? `---\ntitle: ${JSON.stringify(title)}\ndate: ${timestamp()}\nupdated: ${timestamp()}\nabbrlink: ${randomBytes(4).toString('hex')}\ndescription: ""\ncategories:\n  - ${category}\ntags: []\nstatus: draft\npublished: false\nsensitive: false\nmathjax: false\n---\n\n## 想解决的问题\n\n\n## 过程记录\n\n\n## 结论\n\n`
      : `# ${title}\n\n`;
    const file = await this.app.vault.create(normalizePath(target), content);
    const leaf = this.app.workspace.getLeaf(false);
    await leaf.openFile(file, { state: { mode: 'source' } });
    const editor = this.app.workspace.getActiveViewOfType(MarkdownView)?.editor;
    if (editor) {
      const offset = blog ? content.indexOf('## 想解决的问题\n\n') + '## 想解决的问题\n\n'.length : content.length;
      const cursor = editor.offsetToPos(offset);
      editor.setCursor(cursor);
      editor.scrollIntoView({ from: cursor, to: cursor }, true);
      editor.focus();
    }
  }
  async activeFile() {
    const file = this.app.workspace.getActiveFile();
    if (!file || file.extension !== 'md' || !/^_(posts|drafts)\//.test(file.path)) throw new Error('请先打开 _drafts/ 或 _posts/ 中的文章。随手记可以自由记录，不必填写发布属性。');
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (view?.file === file) await this.app.vault.modify(file, view.editor.getValue());
    return file;
  }
  run(relativeTool, args = []) {
    return new Promise((resolve, reject) => execFile(this.settings.nodePath, [path.join(this.root, relativeTool), ...args], {
      cwd: this.root, timeout: 120000, windowsHide: true, maxBuffer: 1024 * 1024,
      env: { ...process.env, PATH: `${path.dirname(this.settings.nodePath)}${path.delimiter}${process.env.PATH || ''}` }
    }, (error, stdout, stderr) => error ? reject(new Error((stderr || stdout || error.message).trim())) : resolve([stdout.trim(), stderr.trim()].filter(Boolean).join('\n'))));
  }
  async check() {
    const file = await this.activeFile();
    const output = await this.run('tools/check-posts.js', [...(file.path.startsWith('_drafts/') ? ['--draft'] : []), path.join(this.root, 'source', file.path)]);
    new ResultModal(this.app, '检查完成', output || '未发现问题').open();
  }
  async prepare() {
    const file = await this.activeFile();
    const plan = JSON.parse(await this.run('tools/writer-cli.js', ['prepare', path.join(this.root, 'source', file.path)]));
    let assetMoved = false, noteMoved = false;
    const originalMeta = Object.assign({}, this.app.metadataCache.getFileCache(file)?.frontmatter);
    try {
      // Move the folder first so Obsidian updates image references before moving the note.
      if (plan.assets) {
        await this.app.fileManager.renameFile(this.app.vault.getAbstractFileByPath(plan.assets.from), plan.assets.to);
        assetMoved = true;
      }
      await this.app.fileManager.renameFile(file, plan.to);
      noteMoved = true;
      await this.app.fileManager.processFrontMatter(file, meta => { meta.status = 'published'; meta.published = true; meta.updated = timestamp(); });
      await this.run('tools/check-posts.js', [path.join(this.root, 'source', file.path)]);
      new ResultModal(this.app, '文章已准备好', '文章和配图已移入 _posts/，永久链接保持不变。\n\n检查预览后，运行 Git: Commit-and-sync，将公开仓库中的改动推送并触发网站部署。').open();
    } catch (error) {
      if (noteMoved) {
        await this.app.fileManager.processFrontMatter(file, meta => { meta.status = originalMeta.status || 'draft'; meta.published = false; if (originalMeta.updated) meta.updated = originalMeta.updated; });
        await this.app.fileManager.renameFile(file, plan.from);
      }
      const asset = plan.assets && this.app.vault.getAbstractFileByPath(plan.assets.to);
      if (assetMoved && asset && !this.app.vault.getAbstractFileByPath(plan.assets.from)) await this.app.fileManager.renameFile(asset, plan.assets.from);
      throw error;
    }
  }
  async preview() {
    const file = await this.activeFile();
    if (!this.previewProcess || this.previewProcess.exitCode !== null) {
      await this.run('node_modules/hexo/bin/hexo', ['clean']);
      const child = spawn(this.settings.nodePath, [path.join(this.root, 'node_modules/hexo/bin/hexo'), 'server', '--draft', '--ip', '127.0.0.1', '--port', '4000'], { cwd: this.root, windowsHide: true });
      this.previewProcess = child;
      await new Promise((resolve, reject) => {
        let logs = '';
        const timer = setTimeout(() => { child.kill(); reject(new Error('预览启动超时\n' + logs)); }, 60000);
        const finish = error => { clearTimeout(timer); error ? reject(error) : resolve(); };
        child.stdout.on('data', data => { logs += data; if (logs.includes('Hexo is running')) finish(); });
        child.stderr.on('data', data => { logs += data; });
        child.once('error', error => finish(error));
        child.once('exit', code => { if (code) finish(new Error(logs || `预览进程退出：${code}`)); });
      });
    }
    const meta = this.app.metadataCache.getFileCache(file)?.frontmatter;
    const url = `http://127.0.0.1:4000/${meta?.abbrlink ? `archives/${meta.abbrlink}.html` : ''}`;
    await require('electron').shell.openExternal(url);
  }
  onunload() { this.previewProcess?.kill(); }
};
