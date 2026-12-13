import { socialSignInUrl, type SocialProvider } from '../../api/auth.ts'
import { quietButton } from '../../components/styles.ts'
import { SOCIAL_PROVIDERS } from './socialSignIn.ts'

/**
 * "Google" and "Facebook", side by side. Each is a plain link to the server, which sends the
 * browser on to the provider; the person comes back to the notebook already signed in, on the
 * page `next` when one is given.
 */
export function SocialButtons({ next = null }: { next?: string | null }) {
  return (
    <div
      role="group"
      aria-label="Sign in with an account you already have"
      className="grid grid-cols-2 gap-3"
    >
      {SOCIAL_PROVIDERS.map(({ id, name }) => (
        <a
          key={id}
          href={socialSignInUrl(id, next)}
          aria-label={`Continue with ${name}`}
          className={`${quietButton} min-h-12 gap-2.5 px-4`}
        >
          <ProviderMark provider={id} />
          {name}
        </a>
      ))}
    </div>
  )
}

/** The provider's own mark, in its own colours, so the button is recognised at a glance. */
function ProviderMark({ provider }: { provider: SocialProvider }) {
  if (provider === 'google') {
    return (
      <svg aria-hidden viewBox="0 0 24 24" className="size-5 shrink-0">
        <path
          fill="#4285F4"
          d="M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.09 3.57-5.16 3.57-8.81Z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.87-3.01c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.95H1.27v3.11A12 12 0 0 0 12 24Z"
        />
        <path
          fill="#FBBC05"
          d="M5.27 14.28a7.2 7.2 0 0 1 0-4.56V6.61H1.27a12 12 0 0 0 0 10.78l4-3.11Z"
        />
        <path
          fill="#EA4335"
          d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.61l4 3.11C6.22 6.88 8.87 4.77 12 4.77Z"
        />
      </svg>
    )
  }

  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-5 shrink-0">
      <circle cx="12" cy="12" r="12" fill="#1877F2" />
      <path
        fill="#fff"
        d="M16.67 15.47 17.2 12h-3.33V9.75c0-.95.47-1.88 1.96-1.88h1.51V4.92s-1.37-.23-2.69-.23c-2.74 0-4.53 1.66-4.53 4.67V12H7.08v3.47h3.04V24a12.1 12.1 0 0 0 3.75 0v-8.53h2.8Z"
      />
    </svg>
  )
}
