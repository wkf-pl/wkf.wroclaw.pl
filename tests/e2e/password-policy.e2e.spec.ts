import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { getPayload } from 'payload'
import config from '../../src/payload.config.js'
import { login } from '../helpers/login'
import { administratorTestUser } from '../helpers/seedUser'

const password = 'DRsK-8mbZ-MvQ6-jwHr'
const fromAccountPassword = 'UDgi-E3MD-PQv8-Ak9m'
const changedPassword = 'S3Bh-f8eG-FTnv-GwLy'
const mailpit = process.env.COMPOSE_MAILPIT_URL ?? 'http://127.0.0.1:8025'

test('invites a new user, activates the account and enforces a password reset', async ({
  page,
  browser,
  request,
  baseURL,
}) => {
  test.setTimeout(180_000)
  page.setDefaultTimeout(15_000)
  const email = `password-e2e-${randomUUID()}@example.invalid`
  const name = `Password E2E ${randomUUID()}`
  const newAccount = await browser.newContext({ baseURL })
  const recipient = await newAccount.newPage()
  recipient.setDefaultTimeout(15_000)
  const messages = new Set<string>()
  let userId: number | undefined

  async function getMailLink({ verifyResetTemplate = false } = {}) {
    let messageId = ''
    await expect
      .poll(
        async () => {
          const mailboxResponse = await request.get(mailpit + '/api/v1/search', {
            params: { query: 'to:' + email },
          })
          if (!mailboxResponse.ok()) return ''
          const mailbox = (await mailboxResponse.json()) as { messages?: { ID: string }[] }
          messageId = mailbox.messages?.find(({ ID }) => !messages.has(ID))?.ID ?? ''
          return messageId
        },
        { timeout: 15_000 },
      )
      .not.toBe('')
    messages.add(messageId)
    const messageResponse = await request.get(mailpit + '/api/v1/message/' + messageId)
    expect(messageResponse.ok()).toBe(true)
    const message = (await messageResponse.json()) as { Text?: string; HTML?: string }
    const payload = await getPayload({ config })
    const account = await payload.db.findOne({
      collection: 'users',
      where: { id: { equals: userId } },
      select: { resetPasswordExpiration: true },
    })
    const expiresAt =
      account && 'resetPasswordExpiration' in account && account.resetPasswordExpiration
    if (typeof expiresAt !== 'string') throw new Error('Expected a stored password link expiration')
    const deadline = new Intl.DateTimeFormat('pl-PL', {
      dateStyle: 'long',
      timeStyle: 'short',
      timeZone: 'Europe/Warsaw',
    }).format(new Date(expiresAt))
    if (verifyResetTemplate) {
      const html = (message.HTML ?? '').replace(
        /(\/admin\/reset\/)[a-f0-9]{40}\b/gu,
        '$1[reset-token]',
      )
      expect(html).toContain('<p>Dzień dobry,</p>')
      expect(html).toContain(
        '<p>Otrzymałeś tę wiadomość, ponieważ Ty (lub ktoś inny) poprosiłeś o zresetowanie hasła do Twojego konta.</p>',
      )
      expect(html).toContain(
        '<p>Kliknij poniższy link lub wklej go w przeglądarce, aby zakończyć proces:</p>',
      )
      expect(html).toMatch(
        /<p><a href="(https?:[^"]+admin\/reset\/\[reset-token\]\/?)">\1<\/a><\/p>/u,
      )
      expect(html).toContain(`<p>Link jest ważny do ${deadline} (czasu polskiego).</p>`)
      expect(html).toContain(
        '<p>Jeśli nie prosiłeś o zmianę hasła, zignoruj tę wiadomość, a Twoje hasło pozostanie niezmienione.</p>',
      )
      expect(html).toContain(
        '<p>-- <br>To jest wiadomość wygenerowana automatycznie, nie odpowiadaj na nią.</p>',
      )
    } else {
      const text = (message.Text ?? '').replace(/invite-[a-f0-9]{64}\b/gu, '[invite-token]')
      expect(text).toContain(`Link jest ważny przez 24 godziny, do ${deadline} (czasu polskiego).`)
    }
    const pathname = (message.Text ?? message.HTML ?? '').match(
      /\/admin\/reset\/(?:invite-[a-f0-9]{64}|[a-f0-9]{40})/u,
    )?.[0]
    expect(pathname).toBeTruthy()
    return pathname!
  }

  try {
    await login({ page, user: administratorTestUser })
    await page.goto('/admin/collections/users/create')
    await page.getByLabel('Adres e-mail').fill(email)
    await page.getByLabel('Nazwa wyświetlana').fill(name)
    await expect(page.locator('input[type=password]')).toHaveCount(0)
    const createResponse = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/users/invite') && response.request().method() === 'POST',
    )
    await page.getByRole('button', { name: 'Utwórz konto i wyślij zaproszenie' }).click()
    ;({ id: userId } = await (await createResponse).json())
    await expect(page.getByText('Konto utworzone. Wysłano zaproszenie.')).toBeVisible()

    const firstLink = await getMailLink()
    await page.goto('/admin/collections/users/' + userId)
    await page.getByRole('button', { name: 'Wyślij zaproszenie ponownie' }).click()
    await expect(page.getByText('Wysłano nowe zaproszenie.')).toBeVisible()
    await recipient.goto(firstLink)
    await expect(recipient.getByText('Link jest nieważny lub wygasł.')).toBeVisible()

    await recipient.goto(await getMailLink())
    await expect(recipient.getByRole('heading', { name: 'Ustaw hasło do konta WKF' })).toBeVisible()
    await expect(recipient.getByRole('img', { name: 'Ocena siły hasła: 0 z 4' })).toBeVisible()
    await expect(recipient.getByRole('heading', { name: 'Rozpoznane wzorce' })).toBeVisible()
    await expect(
      recipient.getByRole('heading', { name: 'Orientacyjne czasy odgadnięcia hasła' }),
    ).toBeVisible()
    await expect(recipient.getByRole('heading', { name: 'Zalecenia' })).toHaveCount(0)
    const invitationPassword = recipient.getByLabel('Nowe hasło', { exact: true })
    const invitationConfirmation = recipient.getByLabel('Powtórz hasło')
    await invitationPassword.fill('abc')
    const invitationLengthHint = recipient.getByRole('status').filter({
      hasText: 'Hasło musi mieć od 15 do 128 znaków.',
    })
    await expect(invitationLengthHint).toBeVisible()
    const [passwordBounds, hintBounds, confirmationBounds] = await Promise.all([
      invitationPassword.boundingBox(),
      invitationLengthHint.boundingBox(),
      invitationConfirmation.boundingBox(),
    ])
    expect(hintBounds!.y).toBeGreaterThanOrEqual(passwordBounds!.y + passwordBounds!.height)
    expect(hintBounds!.y + hintBounds!.height).toBeLessThan(confirmationBounds!.y)
    await recipient.getByLabel('Nowe hasło', { exact: true }).fill('1'.repeat(128))
    await expect(
      recipient.getByText('Wybierz hasło, które nie składa się w całości z powtórzeń.'),
    ).toBeVisible()
    await recipient.getByLabel('Nowe hasło', { exact: true }).fill(password)
    await recipient.getByLabel('Powtórz hasło').fill(password)
    await expect(recipient.getByText(/Siła hasła/u)).toBeVisible()
    await recipient.getByRole('button', { name: 'Zapisz hasło' }).click()
    await expect(recipient.getByText('Hasło zostało zapisane.')).toBeVisible()
    await recipient.getByRole('link', { name: 'Przejdź do panelu' }).click()
    await expect(recipient).toHaveURL(/\/admin\/?$/u)
    await recipient.goto('/admin/account')
    const ownAccount = recipient.locator('.collection-edit--users')
    await expect(ownAccount.getByRole('button', { name: 'Wymuś odblokowanie' })).toHaveCount(0)
    await expect(ownAccount.locator('#field-roles')).toBeVisible()
    await expect(ownAccount.locator('#field-roles input:enabled')).toHaveCount(0)
    const openPasswordDrawer = ownAccount.getByRole('button', { name: 'Zmień hasło', exact: true })
    await expect(openPasswordDrawer).toHaveClass(/btn--size-medium/u)
    await openPasswordDrawer.click()
    const accountEditor = recipient.locator('.wkf-password-drawer')
    await expect(accountEditor.getByRole('heading', { name: 'Zmiana hasła' })).toBeVisible()
    await expect(recipient.locator('#change-password')).toHaveCount(0)
    await recipient.setViewportSize({ width: 1440, height: 900 })
    const drawerContent = accountEditor.locator('.drawer__content')
    await expect(drawerContent).toHaveCSS('width', '800px')
    await recipient.setViewportSize({ width: 390, height: 844 })
    const passwordWidths = await accountEditor
      .locator('input[type="password"]')
      .evaluateAll((inputs) =>
        inputs.map((input) => Math.round(input.getBoundingClientRect().width)),
      )
    expect(passwordWidths).toHaveLength(2)
    expect(passwordWidths[0]).toBeGreaterThan(0)
    expect(passwordWidths[0]).toBe(passwordWidths[1])
    const newPassword = accountEditor.getByLabel('Nowe hasło', { exact: true })
    const confirmation = accountEditor.getByLabel('Powtórz hasło', { exact: true })
    const submit = accountEditor.getByRole('button', { name: 'Zmień hasło', exact: true })
    await expect(confirmation).toHaveAttribute('aria-invalid', 'false')
    await expect(submit).toHaveClass(/btn--style-primary/u)
    const recommendations = accountEditor.getByRole('heading', { name: 'Zalecenia', exact: true })
    await expect(recommendations).toHaveCount(0)
    const initialStyle = await newPassword.evaluate((input) => {
      const style = getComputedStyle(input)
      return { background: style.backgroundColor, border: style.borderColor }
    })
    await newPassword.fill('za krótkie')
    const lengthHint = accountEditor.getByText('Hasło musi mieć od 15 do 128 znaków.', {
      exact: true,
    })
    await expect(lengthHint).toBeVisible()
    await expect(newPassword).toHaveAccessibleDescription(/Hasło musi mieć od 15 do 128 znaków\.$/u)
    const [passwordBox, lengthHintBox, confirmationBox] = await Promise.all([
      newPassword.boundingBox(),
      lengthHint.boundingBox(),
      confirmation.boundingBox(),
    ])
    expect(lengthHintBox!.y).toBeGreaterThanOrEqual(passwordBox!.y + passwordBox!.height)
    expect(confirmationBox!.y).toBeGreaterThanOrEqual(lengthHintBox!.y + lengthHintBox!.height)
    await expect(recommendations).toBeVisible()
    await expect(
      accountEditor.getByText('Dodaj więcej słów, które są mniej popularne.', { exact: true }),
    ).toBeVisible()
    await expect(newPassword).toHaveAttribute('aria-invalid', 'true')
    await expect(newPassword).not.toHaveCSS('border-color', initialStyle.border)
    await expect(confirmation).toHaveAttribute('aria-invalid', 'true')
    await expect(confirmation).not.toHaveCSS('border-color', initialStyle.border)
    await newPassword.fill(fromAccountPassword)
    await expect(newPassword).toHaveAttribute('data-acceptable', 'true')
    await expect(recommendations).toHaveCount(0)
    await expect(newPassword).not.toHaveCSS('background-color', initialStyle.background)
    await expect(accountEditor.locator('.wkf-password-strength-meter > span')).toHaveCount(4)
    await expect(accountEditor.getByText('Online z limitem prób', { exact: true })).toBeVisible()
    const estimatedTimes = accountEditor.locator('dd[data-duration]')
    await expect(estimatedTimes).toHaveCount(4)
    const root = recipient.locator('html')
    const originalTheme = await root.getAttribute('data-theme')
    try {
      await root.evaluate((element) => element.setAttribute('data-theme', 'light'))
      await expect(newPassword).toHaveCSS('background-color', 'rgb(221, 242, 228)')
      const lightDurationColor = await estimatedTimes
        .first()
        .evaluate((element) => getComputedStyle(element).color)

      await root.evaluate((element) => element.setAttribute('data-theme', 'dark'))
      await expect(newPassword).toHaveCSS('background-color', 'rgb(32, 59, 46)')
      await expect(estimatedTimes.first()).not.toHaveCSS('color', lightDurationColor)
    } finally {
      await root.evaluate((element, theme) => {
        if (theme === null) element.removeAttribute('data-theme')
        else element.setAttribute('data-theme', theme)
      }, originalTheme)
    }
    await confirmation.fill('inna wartość')
    await expect(confirmation).toHaveAttribute('aria-invalid', 'true')
    await expect(submit).toBeDisabled()
    await confirmation.fill(fromAccountPassword)
    await expect(confirmation).toHaveAttribute('aria-invalid', 'false')
    await submit.click()
    await expect(accountEditor.getByText('Hasło zostało zapisane.')).toBeVisible()

    await page.goto('/admin/collections/users')
    const row = page.getByRole('row').filter({ hasText: name })
    await row.getByRole('checkbox').check()
    await expect(page.getByText('Wyznacz termin dla kont ze starymi hasłami')).toHaveCount(0)
    const bulkAction = page.locator('.list-selection .wkf-password-action')
    await bulkAction.getByText('Wymuś zmianę hasła', { exact: true }).click()
    await expect(bulkAction.locator('.wkf-password-action__panel')).toBeVisible()
    await bulkAction.getByRole('combobox').selectOption('later')
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
    const localTomorrow = new Date(tomorrow.getTime() - tomorrow.getTimezoneOffset() * 60_000)
    await bulkAction
      .getByLabel('Data i godzina w strefie urządzenia')
      .fill(localTomorrow.toISOString().slice(0, 16))
    const requirePasswordChange = bulkAction.getByRole('button', {
      name: 'Wymuś zmianę',
      exact: true,
    })
    await expect(requirePasswordChange).toHaveClass(/btn--size-medium/u)
    await expect(requirePasswordChange).toHaveClass(/btn--style-secondary/u)
    await requirePasswordChange.click()
    await expect(bulkAction.getByText(/Liczba zaktualizowanych kont: 1/u)).toBeVisible()

    await page.goto('/admin/collections/users/' + userId)
    const unlockAccount = page
      .locator('.doc-controls')
      .getByRole('button', { name: 'Wymuś odblokowanie' })
    await expect(unlockAccount).toBeVisible()
    await expect(unlockAccount).toHaveClass(/btn--size-medium/u)
    await expect(unlockAccount).toHaveClass(/btn--style-secondary/u)
    await expect(page.getByRole('button', { name: 'Zmień hasło', exact: true })).toBeEnabled()
    await expect(page.locator('#field-roles input')).toBeEnabled()
    const fieldLabels = await page
      .locator('.document-fields__fields .field-label')
      .allTextContents()
    expect(fieldLabels.slice(0, 3).map((label) => label.replaceAll('*', '').trim())).toEqual([
      'Nazwa wyświetlana',
      'Adres e-mail',
      'Role',
    ])
    await expect(page.getByRole('textbox', { name: /Adres e-mail/u })).toHaveCount(1)
    await expect(page.locator('#change-password, #force-unlock')).toHaveCount(0)
    const unlockResponse = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/users/unlock') && response.request().method() === 'POST',
    )
    await unlockAccount.click()
    expect((await unlockResponse).status()).toBe(200)
    await expect(page.getByText('Odblokowano logowanie użytkownika.')).toBeVisible()

    await page.getByText('Wymuś zmianę hasła', { exact: true }).click()
    const requireChange = page.getByRole('button', { name: 'Wymuś zmianę', exact: true })
    await expect(requireChange).toHaveClass(/btn--size-medium/u)
    await expect(requireChange).toHaveClass(/btn--style-secondary/u)
    await requireChange.click()
    await expect(page.getByText(/Liczba zaktualizowanych kont: 1/u)).toBeVisible()
    const invalidated = await recipient.request.get('/api/users/password-status')
    expect(invalidated.status()).toBe(401)

    const reset = await recipient.request.post('/api/users/forgot-password', { data: { email } })
    expect(reset.ok()).toBe(true)
    await recipient.setViewportSize({ width: 390, height: 844 })
    await recipient.goto(await getMailLink({ verifyResetTemplate: true }))
    await expect(recipient.getByRole('heading', { name: 'Ustaw nowe hasło' })).toBeVisible()
    await expect(recipient.getByRole('img', { name: 'Ocena siły hasła: 0 z 4' })).toBeVisible()
    await expect(
      recipient.getByRole('heading', { name: 'Orientacyjne czasy odgadnięcia hasła' }),
    ).toBeVisible()
    expect(
      await recipient.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true)
    const resetPassword = recipient.getByLabel('Nowe hasło', { exact: true })
    const resetConfirmation = recipient.getByLabel('Powtórz hasło')
    const saveReset = recipient.getByRole('button', { name: 'Zapisz hasło' })
    await resetPassword.fill(changedPassword)
    await resetConfirmation.fill('inna wartość')
    await expect(resetConfirmation).toHaveAttribute('aria-invalid', 'true')
    await expect(saveReset).toBeDisabled()
    await resetConfirmation.fill(changedPassword)
    await expect(recipient.getByRole('img', { name: 'Ocena siły hasła: 4 z 4' })).toBeVisible()
    await expect(resetConfirmation).toHaveAttribute('aria-invalid', 'false')
    await saveReset.click()
    await expect(recipient.getByText('Hasło zostało zapisane.')).toBeVisible()
  } finally {
    if (userId) {
      const payload = await getPayload({ config })
      await payload.delete({ collection: 'users', id: userId })
    }
    await newAccount.close()
    if (messages.size)
      await request.delete(mailpit + '/api/v1/messages', { data: { IDs: [...messages] } })
  }
})
