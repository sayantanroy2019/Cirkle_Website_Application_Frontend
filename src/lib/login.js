import { useLocation, useNavigate } from 'react-router-dom'
import { setRedirect } from './redirect.js'

/**
 * The one way a guest is sent to log in from a TAP (PUBLIC-BROWSING.md):
 * remember where to come back to, then the phone screen. The latest tap
 * wins — each is a fresh declaration of intent, so a Log in from the shell
 * a minute ago must not pin the return to the home page when the person
 * has since tapped Buy ticket on an event. RequireAuth keeps its
 * first-write-wins capture for guard bounces, which is a different case.
 */
export function useLogIn() {
  const navigate = useNavigate()
  const location = useLocation()
  return (returnTo) => {
    setRedirect(returnTo ?? `${location.pathname}${location.search}`)
    navigate('/phone')
  }
}
