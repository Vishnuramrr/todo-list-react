export function authErrorMessage(error) {
  if (error?.name === 'AuthRetryableFetchError' || /^(failed to fetch|fetch failed|network request failed|load failed)\.?$/i.test(error?.message || '')) {
    return 'Cannot reach the sign-in service. Check your connection and try again. If the service was just restored, wait a moment and reload the page.'
  }
  return error?.message || 'Sign-in could not be completed. Please try again.'
}
