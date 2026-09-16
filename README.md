# Aemaeth0's Notes

Personal GitHub Pages blog powered by Hexo, NexT, and an Obsidian vault stored in `source/`.

## Quick Start

```bash
npm ci
npm test
npm run check
npm run build
npm run preview
npm run preview:drafts
```

## Repository Layout

- `source/_posts/`: published blog posts and post asset folders.
- `source/_drafts/`: drafts that can be promoted into posts.
- `source/_notes/private/`: local private notes, ignored by Git and Hexo.
- `source/_notes/`: writing guide and other notes excluded from the website but visible in the public source repository.
- `source/_template/`: Obsidian Templater templates.
- `source/.obsidian/`: Obsidian vault settings.
- `source/_data/`: NexT custom style hooks.
- `theme-overrides/`: repository-owned page templates and NexT injections.
- `docs/BLOG_WORKFLOW.md`: writing and publishing workflow.

## Publish

Use Node.js 24. Push the source branch `hexo`. GitHub Actions tests the writing workflow, checks posts and generated files, and deploys the checked artifact directly to GitHub Pages. Pages Source must be set to **GitHub Actions**; the custom domain remains `aemaeth0.xyz`.

The build also emits `/atom.xml`, `/sitemap.xml`, and `/robots.txt`.

Open `source/` in Obsidian 1.13 or newer. **Ctrl Alt N** starts a private note, **Ctrl Alt B** starts a blog draft, and **Ctrl V** stores pasted screenshots alongside the note. See [the writing workflow](docs/BLOG_WORKFLOW.md).
