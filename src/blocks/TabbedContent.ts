import {
  APIError,
  type ArrayField,
  type ArrayFieldValidation,
  type Block,
  type BlocksField,
  type FieldHook,
} from 'payload'

import { createLayoutBlockNameField } from '@/modules/content/content-presentation'
import { createSiteMenuLinkFields, validatePresentedLinkItems } from '@/modules/navigation/fields'

import { ColumnLayoutBlock } from './ColumnLayout'
import { contentLeafBlocks, referenceSharedBlocks } from './contentLeafBlocks'

type MenuFieldName = 'footerItems' | 'headerLeftItems' | 'headerRightItems'

const minimumTabCount = 2
const maximumTabCount = 8

function getTabCountValidationError(value: unknown): string | undefined {
  return !Array.isArray(value) || value.length < minimumTabCount || value.length > maximumTabCount
    ? 'Blok musi zawierać od 2 do 8 zakładek.'
    : undefined
}

const validateTabbedContentTabs: ArrayFieldValidation = (value) =>
  getTabCountValidationError(value) ?? true

const enforceTabbedContentTabs: FieldHook = ({ value }) => {
  const validationError = getTabCountValidationError(value)
  if (validationError) throw new APIError(validationError, 400)
  return value
}

function createMenuField(name: MenuFieldName, label: string): ArrayField {
  return {
    name,
    type: 'array',
    fields: createSiteMenuLinkFields({
      compactDatabaseNames: true,
      ...(name === 'footerItems' ? {} : { iconEnumName: 'tab_header_icon_name' }),
    }),
    admin: {
      className: 'wkf-tabbed-content-menu-field',
      components: {
        RowLabel: '/components/admin/DynamicRowLabel#NavigationItemRowLabel',
      },
      initCollapsed: true,
    },
    label,
    labels: {
      plural: 'Pozycje menu',
      singular: 'pozycję menu',
    },
    validate: validatePresentedLinkItems,
  }
}

type TabbedContentBlockOptions = {
  blockSlug?: string
  interfaceName?: string
  layoutBlocks?: Block[]
  leafBlocks?: Block[]
  nestedFilterOptions?: BlocksField['filterOptions']
}

export function createTabbedContentBlock({
  blockSlug = 'tabs',
  interfaceName = 'TabbedContentBlock',
  layoutBlocks = [ColumnLayoutBlock],
  leafBlocks = contentLeafBlocks,
  nestedFilterOptions,
}: TabbedContentBlockOptions = {}): Block {
  return {
    slug: blockSlug,
    admin: {
      components: {
        Label: '/components/admin/ContentBlockLabel#TabbedContentBlockLabel',
      },
      disableBlockName: true,
      group: 'Układ',
      images: {
        thumbnail: {
          alt: 'Schematyczna ikona treści przełączanej zakładkami',
          url: '/assets/block-thumbnails/tabbed-content.png',
        },
      },
    },
    fields: [
      {
        admin: {
          components: {
            Field: '/components/admin/TabbedLayoutField#TabbedContentTabsField',
          },
        },
        type: 'group',
        fields: [
          createLayoutBlockNameField(),
          createMenuField('headerLeftItems', 'Menu po lewej stronie nagłówka'),
          createMenuField('headerRightItems', 'Menu po prawej stronie nagłówka'),
          createMenuField('footerItems', 'Menu w stopce'),
          {
            name: 'footerAlignment',
            type: 'select',
            admin: {
              condition: (_, siblingData) =>
                Array.isArray(siblingData.footerItems) && siblingData.footerItems.length > 0,
              isClearable: false,
            },
            defaultValue: 'center',
            label: 'Wyrównanie menu w stopce',
            options: [
              { label: 'Do lewej', value: 'start' },
              { label: 'Do środka', value: 'center' },
              { label: 'Do prawej', value: 'end' },
            ],
            required: true,
          },
          {
            name: 'tabs',
            type: 'array',
            admin: {
              components: {
                RowLabel: '/components/admin/DynamicRowLabel#TabbedContentTabRowLabel',
              },
              initCollapsed: false,
            },
            defaultValue: [
              { blocks: [], label: 'Najbliższe' },
              { blocks: [], label: 'Kalendarz' },
            ],
            hooks: {
              beforeValidate: [enforceTabbedContentTabs],
            },
            fields: [
              {
                name: 'label',
                type: 'text',
                label: 'Nazwa zakładki',
                required: true,
              },
              {
                name: 'blocks',
                type: 'blocks',
                admin: { initCollapsed: false },
                ...referenceSharedBlocks([...leafBlocks, ...layoutBlocks]),
                filterOptions: nestedFilterOptions,
                label: 'Treść zakładki',
                labels: {
                  plural: 'Bloki treści',
                  singular: 'blok treści',
                },
              },
            ],
            label: 'Zakładki',
            labels: {
              plural: 'Zakładki',
              singular: 'zakładkę',
            },
            maxRows: maximumTabCount,
            minRows: minimumTabCount,
            required: true,
            validate: validateTabbedContentTabs,
          },
        ],
      },
    ],
    interfaceName,
    labels: {
      plural: 'Zakładki',
      singular: 'Zakładki',
    },
  }
}

export const TabbedContentBlock: Block = createTabbedContentBlock()
