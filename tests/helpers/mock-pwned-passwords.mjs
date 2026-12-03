// The test runner and its Next.js child use a deterministic fixture instead of making external requests.
const request = globalThis.fetch
globalThis.fetch = (input, options) => {
  const url = input instanceof Request ? input.url : String(input)
  if (/^https:\/\/api\.pwnedpasswords\.com\/range\/[A-F0-9]{5}$/u.test(url)) {
    return Promise.resolve(new Response('0'.repeat(35) + ':0\r\n'))
  }
  return request(input, options)
}
