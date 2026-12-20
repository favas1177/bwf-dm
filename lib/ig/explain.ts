// Says what to do about a Meta error, in plain words.
export function explainGraphError(code?: number, message?: string, on: 'Instagram' | 'Facebook' = 'Instagram'): string {
  if (on === 'Facebook' && code === 190) return 'The Facebook token is invalid or has expired. Make a new one and paste it on the Facebook setup page.'
  if (on === 'Facebook' && (code === 10 || (code && code >= 200 && code < 300))) return 'The Facebook token is missing a permission. Make a new one with everything on the list.'
  if (code === 190) return 'This Instagram token is invalid or has expired. Make a new one in your Meta app and paste it into step 1 of Setup.'
  if (code === 10 || (code && code >= 200 && code < 300)) return 'The token is missing a permission. Make a new one with instagram_basic, instagram_manage_comments and instagram_manage_messages.'
  if (code === 100) return 'The token works, but not for this Instagram account. Make a new one with your account connected.'
  if (isBusy(code)) return on + ' is limiting requests right now. Wait a few minutes and try again.'
  return `${on} said: ${message || 'unknown error'}`
}

// Errors that go away on their own: too many calls, or trouble on Meta's side.
export const isBusy = (code?: number) => code !== undefined && [1, 2, 4, 17, 32, 613].includes(code)
