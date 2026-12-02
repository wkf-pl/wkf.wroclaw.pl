import config from '@payload-config'
import { getPayload } from 'payload'

import { readBlockHandle, resolvePublishedBlock } from '@/modules/live-data/public-block'

const responseHeaders = { 'Cache-Control': 'no-store' }

export async function GET(request: Request) {
  try {
    const handle = new URL(request.url).searchParams.get('block')
    const placement = handle && readBlockHandle(handle)
    if (!placement) return new Response(null, { status: 404, headers: responseHeaders })
    const payload = await getPayload({ config })
    const value = await resolvePublishedBlock(payload, placement)
    if (value !== undefined) return Response.json({ value }, { headers: responseHeaders })
  } catch {
    // Connection details and upstream content must stay on the server.
  }
  return new Response(null, { status: 503, headers: responseHeaders })
}
