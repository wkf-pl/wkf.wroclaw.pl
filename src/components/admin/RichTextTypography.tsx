'use client'

import type { ToolbarGroup } from '@payloadcms/richtext-lexical'
import { createClientFeature } from '@payloadcms/richtext-lexical/client'
import {
  $findMatchingParent,
  $getNodeByKey,
  $getSelection,
  $getState,
  $isRangeSelection,
  $isTextNode,
  $setState,
  createState,
  HISTORY_PUSH_TAG,
  mergeRegister,
  ParagraphNode,
  TextNode,
  type BaseSelection,
  type NodeMutation,
} from '@payloadcms/richtext-lexical/lexical'
import { ListItemNode } from '@payloadcms/richtext-lexical/lexical/list'
import { useLexicalComposerContext } from '@payloadcms/richtext-lexical/lexical/react/LexicalComposerContext'
import { HeadingNode, QuoteNode } from '@payloadcms/richtext-lexical/lexical/rich-text'
import { $forEachSelectedTextNode } from '@payloadcms/richtext-lexical/lexical/selection'
import { useEffect } from 'react'

import {
  parseRichTextLineSpacing,
  parseRichTextStyle,
  richTextLineSpacingKey,
  richTextLineSpacingOptions,
  richTextStyleKey,
  richTextStyleOptions,
} from '@/modules/content/rich-text-typography'

const textStyleState = createState(richTextStyleKey, { parse: parseRichTextStyle })
const lineSpacingState = createState(richTextLineSpacingKey, { parse: parseRichTextLineSpacing })
const lineSpacingNodes = [ParagraphNode, HeadingNode, QuoteNode, ListItemNode]

function $getSelectedLineBlocks(selection: BaseSelection | null) {
  const blocks = new Set<ParagraphNode | HeadingNode | QuoteNode | ListItemNode>()
  if ($isRangeSelection(selection)) {
    for (const node of selection.getNodes()) {
      const block = $findMatchingParent(
        node,
        (parent): parent is ParagraphNode | HeadingNode | QuoteNode | ListItemNode =>
          parent instanceof ParagraphNode ||
          parent instanceof HeadingNode ||
          parent instanceof QuoteNode ||
          parent instanceof ListItemNode,
      )
      if (block) blocks.add(block)
    }
  }
  return [...blocks]
}

function TypographyPreview() {
  const [editor] = useLexicalComposerContext()

  useEffect(() => {
    const updateAttribute = (
      mutatedNodes: ReadonlyMap<string, NodeMutation>,
      attribute: string,
      state: typeof textStyleState | typeof lineSpacingState,
    ) => {
      editor.getEditorState().read(() => {
        for (const [key, mutation] of mutatedNodes) {
          if (mutation === 'destroyed') continue
          const node = $getNodeByKey(key)
          const element = editor.getElementByKey(key)
          if (!node || !element) continue

          const value = $getState(node, state)
          if (value === 'default') element.removeAttribute(attribute)
          else element.setAttribute(attribute, value)
        }
      })
    }

    return mergeRegister(
      editor.registerMutationListener(TextNode, (nodes) =>
        updateAttribute(nodes, 'data-cms-text-style', textStyleState),
      ),
      ...lineSpacingNodes
        .filter((node) => editor.hasNodes([node]))
        .map((node) =>
          editor.registerMutationListener(node, (nodes) =>
            updateAttribute(nodes, 'data-cms-line-spacing', lineSpacingState),
          ),
        ),
    )
  }, [editor])

  return null
}

function TypographyIcon({ name, label }: { name: 'text-style' | 'line-spacing'; label: string }) {
  return (
    <span
      aria-hidden="true"
      className={`rich-text-typography-icon rich-text-typography-icon--${name}`}
      ref={(element) => {
        const button = element?.closest('button')
        if (button?.hasAttribute('data-dropdown-key')) {
          button.setAttribute('aria-label', label)
          button.title = label
        }
      }}
    />
  )
}

function TextStyleIcon() {
  return <TypographyIcon name="text-style" label="Styl tekstu" />
}

function LineSpacingIcon() {
  return <TypographyIcon name="line-spacing" label="Interlinia" />
}

const textStyleGroup: ToolbarGroup = {
  type: 'dropdown',
  ChildComponent: TextStyleIcon,
  key: 'richTextStyle',
  order: 30,
  isEnabled: ({ selection }) => $isRangeSelection(selection) && !selection.isCollapsed(),
  items: richTextStyleOptions.map(({ label, value }) => ({
    ChildComponent: TextStyleIcon,
    key: value,
    label,
    isActive: ({ selection }) => {
      if (!$isRangeSelection(selection) || selection.isCollapsed()) return false
      const nodes = selection.getNodes().filter($isTextNode)
      return nodes.length > 0 && nodes.every((node) => $getState(node, textStyleState) === value)
    },
    onSelect: ({ editor }) => {
      editor.update(
        () => {
          $forEachSelectedTextNode((node) => $setState(node, textStyleState, value))
        },
        { tag: HISTORY_PUSH_TAG },
      )
    },
  })),
}

const lineSpacingGroup: ToolbarGroup = {
  type: 'dropdown',
  ChildComponent: LineSpacingIcon,
  key: 'richTextLineSpacing',
  order: 31,
  isEnabled: ({ selection }) => $getSelectedLineBlocks(selection).length > 0,
  items: richTextLineSpacingOptions.map(({ label, value }) => ({
    ChildComponent: LineSpacingIcon,
    key: value,
    label,
    isActive: ({ selection }) => {
      const blocks = $getSelectedLineBlocks(selection)
      return (
        blocks.length > 0 && blocks.every((node) => $getState(node, lineSpacingState) === value)
      )
    },
    onSelect: ({ editor }) => {
      editor.update(
        () => {
          for (const node of $getSelectedLineBlocks($getSelection())) {
            $setState(node, lineSpacingState, value)
          }
        },
        { tag: HISTORY_PUSH_TAG },
      )
    },
  })),
}

export const RichTextTypographyClient = createClientFeature({
  plugins: [{ Component: TypographyPreview, position: 'normal' }],
  toolbarFixed: { groups: [textStyleGroup, lineSpacingGroup] },
  toolbarInline: { groups: [textStyleGroup, lineSpacingGroup] },
})
