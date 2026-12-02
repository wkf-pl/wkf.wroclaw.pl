import { draftMode } from 'next/headers'
import { getPayload } from 'payload'

import config from '@payload-config'

import {
  asDocumentContext,
  createBlockHandle,
  findActiveSource,
  readPublishedIntegrationData,
} from '@/modules/live-data/public-block'
import { resolveParameters } from '@/modules/live-data/parameters'
import type { LiveDataBlock } from '@/payload-types'

import type { PositionedRendererProperties } from './content-layout-types'
import { LiveDataResult } from './LiveDataResult'

export async function LiveDataSection({
  block,
  currentTarget,
  document,
  path,
  pathname,
  template,
}: Pick<PositionedRendererProperties, 'currentTarget' | 'document' | 'path' | 'pathname'> & {
  block: LiveDataBlock
  template?: string
}) {
  const target = asDocumentContext(currentTarget?.relationTo, currentTarget?.value)
  if ((await draftMode()).isEnabled) {
    const payload = await getPayload({ config })
    const configuration = await findActiveSource(payload, block.source)
    if (!configuration) return <p>Dane na żywo. Wybierz aktywne źródło danych.</p>
    const { source, integration } = configuration
    const unresolved: string[] = []
    for (const parameter of source.parameters ?? []) {
      const result = await resolveParameters({
        bindings: block.bindings,
        integration: integration.key,
        parameters: integration.parameters ?? [],
        requestParameters: [parameter],
        async readValue(collection, id) {
          if (id) return readPublishedIntegrationData(payload, collection, id)
          if (target?.collection === collection && 'integrationData' in document)
            return document.integrationData
        },
      })
      if (!result)
        unresolved.push(
          integration.parameters?.find(({ key }) => key === parameter.key)?.label ?? parameter.key,
        )
    }
    return (
      <p>
        Dane na żywo · {source.name}.{' '}
        {unresolved.length > 0
          ? 'Sprawdź parametry: ' + unresolved.join(', ') + '.'
          : 'Wynik jest pobierany na opublikowanej stronie.'}
      </p>
    )
  }
  if (!block.id || !block.source) return null
  if (!target && !template && pathname !== '/') return null
  const region = template
    ? path.startsWith('informationPanel.')
      ? 'informationPanel'
      : 'content'
    : undefined
  const handle = createBlockHandle({
    block: block.id,
    target,
    region,
    template,
    defaults: path.startsWith('eventDefaults.layout.'),
  })
  return (
    <LiveDataResult
      key={handle + block.trigger}
      handle={handle}
      automatic={block.trigger === 'auto'}
      label={block.buttonLabel?.trim() || 'Pobierz dane'}
      message={block.message}
    />
  )
}
