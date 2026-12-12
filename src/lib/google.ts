// Google's own sign-in button (Google Identity Services). With it, Google's account chooser says
// "continue to mart-mdi.github.io" instead of the Supabase address the redirect sign-in shows.
// The ID token it returns goes to Supabase (signInWithIdToken), so the session is the same as before.
const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined

interface Gis {
  accounts: { id: { initialize(c: object): void; renderButton(el: HTMLElement, o: object): void } }
}
declare global {
  interface Window { google?: Gis }
}

export const googleButtonConfigured = !!CLIENT_ID

let loading: Promise<Gis> | null = null
function load(): Promise<Gis> {
  loading ??= new Promise<Gis>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => (window.google ? resolve(window.google) : reject(new Error('Google sign-in did not load')))
    s.onerror = () => {
      loading = null
      reject(new Error('Google sign-in did not load'))
    }
    document.head.appendChild(s)
  })
  return loading
}

async function sha256hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** `?guest` in the URL drops the MDI-only account filter, for guest testers MART has added in the
 * database (form_guests). Anyone else still gets refused at sign-up. */
export const GUEST_SIGNIN = new URLSearchParams(window.location.search).has('guest')
export const HD = GUEST_SIGNIN ? undefined : 'mdi.ac.in'

/** Draws Google's button into `el`. `onToken` gets the ID token and the raw nonce for Supabase. */
export async function renderGoogleButton(el: HTMLElement, onToken: (token: string, nonce: string) => void) {
  const g = await load()
  // Google puts the hashed nonce in the token; Supabase checks it against the raw one.
  const nonce = crypto.randomUUID()
  g.accounts.id.initialize({
    client_id: CLIENT_ID,
    nonce: await sha256hex(nonce),
    hd: HD,
    ux_mode: 'popup',
    callback: (r: { credential: string }) => onToken(r.credential, nonce),
  })
  g.accounts.id.renderButton(el, { theme: 'outline', shape: 'pill', size: 'large', text: 'signin_with', logo_alignment: 'center', width: Math.min(Math.max(el.offsetWidth, 240), 400) })
}
