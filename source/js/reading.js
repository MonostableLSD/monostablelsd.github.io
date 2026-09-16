'use strict';
(() => {
  const root = document.documentElement;
  const prefersDark = matchMedia('(prefers-color-scheme: dark)');
  const currentTheme = () => root.dataset.theme || (prefersDark.matches ? 'dark' : 'light');
  const toggle = document.querySelector('.theme-toggle');
  const searchInput = document.querySelector('.search-pop-overlay input[type="search"]');
  searchInput?.setAttribute('aria-label', '搜索笔记');
  searchInput?.setAttribute('placeholder', '搜索标题、正文和关键词…');
  document.querySelector('.search-pop-overlay .popup-btn-close')?.setAttribute('aria-label', '关闭搜索');
  const enhanceCodeButtons = () => {
    for (const button of document.querySelectorAll('.copy-btn')) {
      button.setAttribute('role', 'button');
      button.setAttribute('tabindex', '0');
      button.setAttribute('aria-label', '复制代码');
      button.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); button.click(); }
      });
    }
  };
  document.addEventListener('DOMContentLoaded', enhanceCodeButtons, { once: true });
  if (document.readyState === 'complete') enhanceCodeButtons();
  function label() { toggle?.setAttribute('aria-label', `切换为${currentTheme() === 'dark' ? '浅' : '深'}色`); }
  label();
  prefersDark.addEventListener('change', label);
  toggle?.addEventListener('click', () => {
    root.dataset.theme = currentTheme() === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('reading-theme', root.dataset.theme); } catch { /* Storage may be disabled. */ }
    label();
  });
  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      document.querySelector('.reading-actions .popup-trigger')?.click();
    }
  });
  // Keep zoom local and keyboard accessible, without another remote library.
  const dialog = document.createElement('dialog');
  dialog.className = 'image-dialog';
  dialog.setAttribute('aria-label', '图片预览');
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = '关闭 ×';
  close.className = 'image-close';
  const zoomed = document.createElement('img');
  dialog.append(close, zoomed);
  document.body.append(dialog);
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  for (const img of document.querySelectorAll('.post-body img.reading-image')) {
    if (img.closest('a')) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'image-zoom';
    button.setAttribute('aria-label', img.alt ? `放大：${img.alt}` : '放大图片');
    img.replaceWith(button);
    button.append(img);
    button.addEventListener('click', () => {
      zoomed.src = img.currentSrc || img.src;
      zoomed.alt = img.alt;
      dialog.showModal();
    });
  }
  document.querySelector('.main-inner:not(.reading-home)')?.setAttribute('id', 'reading-content');
  const duplicateAnchor = document.querySelector('.article-return#reading-content');
  duplicateAnchor?.removeAttribute('id');
})();
