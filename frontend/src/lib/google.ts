export interface GoogleIdentityServices {
  initialize: (config: {
    client_id: string
    nonce: string
    auto_select: boolean
    ux_mode: 'popup'
    callback: (response: { credential: string }) => void
  }) => void
  renderButton: (container: HTMLElement, options: {
    type: 'standard'
    theme: 'outline' | 'filled_black'
    size: 'large'
    text: 'continue_with'
    shape: 'rectangular'
    width: number
  }) => void
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleIdentityServices } }
  }
}

let googleLibrary: Promise<GoogleIdentityServices> | null = null

export function loadGoogleIdentityServices() {
  if (window.google?.accounts.id) return Promise.resolve(window.google.accounts.id)
  if (!googleLibrary) {
    googleLibrary = new Promise<GoogleIdentityServices>((resolve, reject) => {
      const script = document.createElement('script')
      const timeout = window.setTimeout(() => fail(), 15000)
      function fail() {
        window.clearTimeout(timeout)
        script.remove()
        reject(new Error('Google sign-in could not load. Check your connection and try again.'))
      }
      script.src = 'https://accounts.google.com/gsi/client'
      script.async = true
      script.onload = () => {
        window.clearTimeout(timeout)
        const identity = window.google?.accounts.id
        if (identity) resolve(identity)
        else fail()
      }
      script.onerror = fail
      document.head.append(script)
    }).catch((error: unknown) => {
      googleLibrary = null
      throw error
    })
  }
  return googleLibrary
}
