import { LogIn } from 'lucide-react'
import { useLogIn } from '../lib/login.js'

/**
 * The wall a guest meets where a surface needs a session: the Plans tab,
 * and anything else that is about people. Same shape as
 * CreateProfilePrompt, one gate earlier.
 */
export function LoginPrompt({ title = 'Log in to continue', message = null, returnTo = null, children = null }) {
  const logIn = useLogIn()
  return (
    <div className="h-full flex flex-col items-center justify-center text-center px-8">
      <span className="w-16 h-16 rounded-full bg-cirkle-chip flex items-center justify-center">
        <LogIn size={30} className="text-cirkle-yellow" strokeWidth={2} />
      </span>
      <h2 className="mt-6 font-display text-section-md text-white uppercase">{title}</h2>
      {message && (
        <p className="mt-2 font-body text-[15px] text-cirkle-text-muted max-w-[320px]">{message}</p>
      )}
      {children}
      <button type="button" onClick={() => logIn(returnTo)} className="btn-primary px-8 py-3.5 mt-6">
        Log in
      </button>
    </div>
  )
}

export default LoginPrompt
