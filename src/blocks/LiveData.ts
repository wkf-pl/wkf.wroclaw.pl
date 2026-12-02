import type { Block } from 'payload'

import { validateLiveDataBindings } from '@/modules/live-data/validation'

export const LiveDataBlock: Block = {
  slug: 'liveData',
  interfaceName: 'LiveDataBlock',
  labels: { singular: 'Dane na żywo', plural: 'Dane na żywo' },
  admin: {
    components: { Label: '/components/admin/LiveDataFields#LiveDataBlockLabel' },
    group: 'Treści',
    images: {
      thumbnail: {
        alt: 'Panel z wykresem i przyciskiem',
        url: '/assets/block-thumbnails/live-data.png',
      },
    },
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'source',
          type: 'relationship',
          relationTo: 'live-data-sources',
          label: 'Źródło danych',
          required: true,
          admin: {
            width: '33.333%',
            components: { Field: '/components/admin/LiveDataFields#LiveDataSourceField' },
          },
        },
        {
          name: 'trigger',
          type: 'select',
          label: 'Moment pobrania',
          required: true,
          admin: { width: '33.333%' },
          defaultValue: 'click',
          options: [
            { label: 'Po kliknięciu', value: 'click' },
            { label: 'Po otwarciu strony', value: 'auto' },
          ],
        },
        {
          name: 'buttonLabel',
          type: 'text',
          label: 'Napis na przycisku',
          defaultValue: 'Pobierz dane',
          maxLength: 100,
          admin: {
            width: '33.333%',
            condition: (_data, siblingData) => siblingData.trigger !== 'auto',
          },
        },
      ],
    },
    {
      name: 'bindings',
      type: 'json',
      label: 'Parametry',
      defaultValue: [],
      validate: validateLiveDataBindings,
      admin: { components: { Field: '/components/admin/LiveDataFields#LiveDataBindingsField' } },
    },
    {
      name: 'message',
      type: 'text',
      label: 'Tekst wyniku',
      maxLength: 300,
      admin: {
        description:
          'Użyj {value} w miejscu, w którym ma się pojawić wynik, np. „Zostało {value} miejsc”.',
      },
      validate: (value: unknown) =>
        !value ||
        (typeof value === 'string' && value.includes('{value}')) ||
        'Wstaw {value} w miejscu wyniku.',
    },
  ],
}
