jest.mock('../env', () => ({ platformUrl: 'https://village.test' }));
jest.mock('closer/utils/articles', () => ({ fetchArticles: jest.fn() }));
jest.mock('closer/utils/events', () => ({ fetchEvents: jest.fn() }));
jest.mock('closer/utils/pages', () => ({ fetchPages: jest.fn() }));

import { generateSiteMap } from '../pages/sitemap.xml';

describe('generateSiteMap', () => {
  it('skips a page without a slug', () => {
    const xml = generateSiteMap({
      articles: [],
      events: [],
      pages: [{ slug: 'about' }, {}],
    });

    expect(xml).toContain('<loc>https://village.test/about</loc>');
    expect(xml.match(/<loc>/g)).toHaveLength(7);
  });
});
