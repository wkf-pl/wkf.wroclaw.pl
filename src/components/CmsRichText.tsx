import type { SerializedLexicalNode } from '@payloadcms/richtext-lexical/lexical'
import {
  LinkJSXConverter,
  RichText,
  type JSXConverter,
  type JSXConverterArgs,
  type JSXConvertersFunction,
} from '@payloadcms/richtext-lexical/react'
import { cloneElement, isValidElement, type ComponentProps } from 'react'

import { resolveRichTextInternalLink } from '@/modules/content/rich-text-links'
import {
  parseRichTextLineSpacing,
  parseRichTextStyle,
  richTextLineSpacingKey,
  richTextStyleKey,
} from '@/modules/content/rich-text-typography'

type CmsRichTextProperties = Omit<ComponentProps<typeof RichText>, 'converters'> & {
  enableTypography?: boolean
}

const cmsRichTextConverters: JSXConvertersFunction = ({ defaultConverters }) => ({
  ...defaultConverters,
  ...LinkJSXConverter({ internalDocToHref: resolveRichTextInternalLink }),
})

function withLineSpacing<Node extends SerializedLexicalNode>(converter: JSXConverter<Node>) {
  return (converterArguments: JSXConverterArgs<Node>) => {
    const value = parseRichTextLineSpacing(converterArguments.node.$?.[richTextLineSpacingKey])
    const element = typeof converter === 'function' ? converter(converterArguments) : converter
    if (value !== 'default' && isValidElement<{ 'data-cms-line-spacing'?: string }>(element)) {
      return cloneElement(element, { 'data-cms-line-spacing': value })
    }
    return element
  }
}

const typographyConverters: JSXConvertersFunction = (converterContext) => {
  const converters = cmsRichTextConverters(converterContext)
  const { text, paragraph, heading, quote, listitem } = converters

  return {
    ...converters,
    text: (converterArguments) => {
      const value = parseRichTextStyle(converterArguments.node.$?.[richTextStyleKey])
      return (
        <span data-cms-text-style={value === 'default' ? undefined : value}>
          {typeof text === 'function' ? text(converterArguments) : converterArguments.node.text}
        </span>
      )
    },
    paragraph: withLineSpacing(paragraph),
    heading: withLineSpacing(heading),
    quote: withLineSpacing(quote),
    listitem: withLineSpacing(listitem),
  }
}

export function CmsRichText({ enableTypography, ...properties }: CmsRichTextProperties) {
  return (
    <RichText
      {...properties}
      converters={enableTypography ? typographyConverters : cmsRichTextConverters}
    />
  )
}
