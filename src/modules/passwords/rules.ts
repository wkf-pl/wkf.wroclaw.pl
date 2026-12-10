export const minimumPasswordLength = 15
export const maximumPasswordLength = 128
export const minimumPasswordScore = 3
export const passwordPolicyVersion = 1
export const passwordChangeGraceMilliseconds = 30 * 24 * 60 * 60 * 1_000

export const passwordIssueMessages = {
  length: 'Hasło musi mieć od 15 do 128 znaków.',
  repeat: 'Wybierz hasło, które nie składa się w całości z powtórzeń.',
  weak: 'Wybierz silniejsze hasło. Wymagana ocena to co najmniej 3 z 4.',
  exposed: 'To hasło występuje w bazie wycieków. Wybierz inne.',
  unchanged: 'Wybierz hasło inne niż dotychczasowe.',
}

export type PasswordIssue = keyof typeof passwordIssueMessages

export function normalizePassword(password: string): string {
  return password.normalize('NFC')
}

export function getPasswordIssue(password: string): PasswordIssue | null {
  if (password.length > maximumPasswordLength * 8 || /\p{Surrogate}/u.test(password)) {
    return 'length'
  }

  const characters = Array.from(normalizePassword(password))
  if (characters.length < minimumPasswordLength || characters.length > maximumPasswordLength) {
    return 'length'
  }
  if (
    characters.every((character) => character === characters[0]) ||
    /^(?:(?:123){2,}|(?:abc){2,}|(?:qwerty){2,})$/iu.test(characters.join(''))
  ) {
    return 'repeat'
  }
  return null
}
