import { renderToStaticMarkup } from 'react-dom/server'

import { describe, expect, it } from 'vitest'

import { HomepageHero } from '@/app/(frontend)/_components/HomepageHero'
import type { HomepageHero as HomepageHeroData } from '@/payload-types'
import { defaultHomepageHeroTitle } from '@/modules/content/homepage-rich-text'
describe('home hero styles', () => {
  it('renders title emphasis semantically', () => {
    const markup = renderToStaticMarkup(
      HomepageHero({
        hero: { id: 1, title: defaultHomepageHeroTitle } satisfies HomepageHeroData,
      }),
    )

    expect(markup).toContain('<em>wyobraźnią</em>')
    expect(markup).not.toContain('<span>wyobraźnią</span>')
  })

  it('renders the gold text style in both Hero fields', () => {
    const [defaultParagraph] = defaultHomepageHeroTitle.root.children
    const text = {
      $: { heroEmphasis: 'gold' },
      detail: 0,
      format: 0,
      mode: 'normal',
      style: '',
      text: 'Złoty akcent',
      type: 'text',
      version: 1,
    }
    const richText = {
      root: {
        ...defaultHomepageHeroTitle.root,
        children: [{ ...defaultParagraph, children: [text] }],
      },
    }

    const markup = renderToStaticMarkup(
      HomepageHero({ hero: { id: 1, title: richText, content: richText } }),
    )

    expect(markup.match(/<em>Złoty akcent<\/em>/g)).toHaveLength(2)
  })
})
