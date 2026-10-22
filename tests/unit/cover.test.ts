import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Cover } from '../../features/novels/components/cover';
const novel = { title: 'Truyện <QA>', coverUrl: '/covers/preview-20261013/01.webp', sourceLanguage: 'vi' };
describe('original artwork and loading policy', () => {
  it('renders eager artwork from the original file without responsive resized candidates', () => {
    const html = renderToStaticMarkup(createElement(Cover, { novel, eager: true }));
    expect(html).toContain('src="' + novel.coverUrl + '"');
    expect(html).not.toContain('srcSet='); expect(html).not.toContain('/covers/optimized/');
    expect(html).toContain('loading="eager"'); expect(html).toContain('fetchPriority="high"');
    expect(html).toContain('Truyện &lt;QA&gt;');
  });
  it('does not request offscreen artwork during server rendering', () => {
    expect(renderToStaticMarkup(createElement(Cover, { novel }))).not.toContain('<img');
  });
  it('still renders the title placeholder when no artwork exists', () => {
    const html = renderToStaticMarkup(createElement(Cover, { novel: { ...novel, coverUrl: '' }, eager: true }));
    expect(html).not.toContain('<img'); expect(html).toContain('GHIỀN AUDIO');
    expect(html).toContain('Truyện &lt;QA&gt;');
  });
});
