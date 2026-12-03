import type { Payload } from 'payload'

export async function getRpgSystemTagGroup(payload: Payload) {
  const slug = 'system-rpg'
  const findGroup = () =>
    payload.find({
      collection: 'tag-groups',
      depth: 0,
      limit: 1,
      where: { slug: { equals: slug } },
    })
  const {
    docs: [existing],
  } = await findGroup()
  if (existing) return existing

  try {
    return await payload.create({ collection: 'tag-groups', data: { name: 'System RPG', slug } })
  } catch (error) {
    const {
      docs: [concurrentGroup],
    } = await findGroup()
    if (concurrentGroup) return concurrentGroup
    throw error
  }
}
