import {
  LinkJSXConverter,
  RichText,
  type JSXConvertersFunction,
} from '@payloadcms/richtext-lexical/react'

import { homepageHeroEmphasis } from '@/modules/content/homepage-rich-text'
import { resolveRichTextInternalLink } from '@/modules/content/rich-text-links'
import { getMediaURL } from '@/modules/media/media-url'
import { resolvePresentedLinks } from '@/modules/navigation/links'
import type { HomepageHero as HomepageHeroData } from '@/payload-types'

import { CmsImage } from './CmsImage'
import { PresentedLink } from './PresentedLink'

const homepageHeroConverters: JSXConvertersFunction = ({ defaultConverters }) => ({
  ...defaultConverters,
  ...LinkJSXConverter({ internalDocToHref: resolveRichTextInternalLink }),
  text: (converterArguments) => {
    const { node } = converterArguments
    const converter = defaultConverters.text
    const text = typeof converter === 'function' ? converter(converterArguments) : node.text

    return node.$?.[homepageHeroEmphasis.key] === homepageHeroEmphasis.value ? (
      <em>{text}</em>
    ) : (
      text
    )
  },
})

const homepageTitleConverters: JSXConvertersFunction = (context) => ({
  ...homepageHeroConverters(context),
  paragraph: ({ node, nodesToJSX }) => <>{nodesToJSX({ nodes: node.children })}</>,
})

export function HomepageHero({ hero }: { hero: HomepageHeroData }) {
  const imageURL = getMediaURL(hero.image)
  const items = resolvePresentedLinks(hero.items ?? [])

  return (
    <section className="homeHero">
      {imageURL ? (
        <>
          <CmsImage alt="" className="homeHeroImage" media={hero.image} priority sizes="100vw" />
          <span aria-hidden="true" className="homeHeroImageShade" />
        </>
      ) : null}
      <div className="homeShell">
        <div className="heroContent">
          <h1 className="heroTitle">
            <RichText converters={homepageTitleConverters} data={hero.title} disableContainer />
          </h1>
          {hero.content ? (
            <RichText
              className="heroDescription"
              converters={homepageHeroConverters}
              data={hero.content}
            />
          ) : null}
          {items?.length ? (
            <nav aria-label="Obszary klubu" className="heroTabs">
              {items.map((item, itemIndex) => (
                <PresentedLink item={item} key={`${item.link.href}-${itemIndex}`} />
              ))}
            </nav>
          ) : null}
        </div>
      </div>
    </section>
  )
}
