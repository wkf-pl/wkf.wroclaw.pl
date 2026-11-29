import { APIError, type JSONField } from 'payload'

import {
  getAttachmentListingFallback,
  getListingViewReference,
  getSharedListingViewId,
  parseListingAppearance,
} from '@/modules/content/listing-view'
import { detachListingView, lockListingViewTemplate } from '@/modules/content/listing-view-usage'

export function createListingAppearanceField({ attachments = false } = {}): JSONField {
  return {
    name: 'appearance',
    label: 'Wygląd',
    type: 'json',
    admin: {
      components: {
        Field:
          '/components/admin/ListingViewField#' +
          (attachments ? 'AttachmentViewField' : 'ListingViewField'),
      },
    },
    hooks: {
      beforeValidate: [
        async ({ value, siblingData, req, context, previousValue }) => {
          if (attachments && value == null) return value
          const view = attachments
            ? getAttachmentListingFallback(siblingData.view)
            : siblingData.view
          const reference = getListingViewReference(value, view)
          const appearance = parseListingAppearance(value)
          if (!reference) return value == null ? value : appearance
          if ('id' in reference) {
            if (await lockListingViewTemplate(req, reference.id, 'use')) return appearance
            if (
              context.isRestoringVersion ||
              getSharedListingViewId(previousValue) === reference.id
            ) {
              return detachListingView({ ...siblingData, view, appearance: value }, undefined)
            }
            throw new APIError('Wybierz dostępny szablon widoku.', 400)
          }
          const { docs } = await req.payload.find({
            collection: 'listing-views',
            where: {
              presetKey: { equals: reference.presetKey },
              _status: { equals: 'published' },
            },
            limit: 1,
            depth: 0,
            req,
            overrideAccess: true,
          })
          const template = docs[0] && (await lockListingViewTemplate(req, docs[0].id, 'use'))
          return template ? { ...appearance, preset: `shared:${template.id}` } : value
        },
      ],
    },
    validate: async (value, { req, previousValue }) => {
      const id = getSharedListingViewId(value)
      if (!id || id === getSharedListingViewId(previousValue)) return true
      const { docs } = await req.payload.find({
        collection: 'listing-views',
        depth: 0,
        limit: 1,
        req,
        overrideAccess: true,
        where: {
          id: { equals: id },
          _status: { equals: 'published' },
        },
      })
      return docs.length > 0 || 'Wybierz dostępny, opublikowany szablon widoku.'
    },
  }
}
