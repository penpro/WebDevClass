// /login and /register accept ?next=/preview/<slug>/... so an invite to an
// account-locked page can send someone through sign-in and on to the page.
// Preview pages are served by the backend, not the router, so getting there
// is a full page load. Only /preview/ paths on this site are honored; any
// other value is ignored, so the parameter can't be used as an open redirect.

import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../AuthContext.jsx'

function previewPath(search) {
  const raw = new URLSearchParams(search).get('next')
  if (!raw) return null
  try {
    const url = new URL(raw, window.location.origin)
    if (url.origin !== window.location.origin) return null
    if (!url.pathname.startsWith('/preview/')) return null
    return url.pathname + url.search
  } catch {
    return null
  }
}

// Leaves for the page as soon as someone is signed in, whether they already
// were or just finished the form. Returns the path, or null when there is none.
export default function useNextPreview() {
  const { user } = useAuth()
  const { search } = useLocation()
  const next = previewPath(search)
  useEffect(() => {
    if (user && next) window.location.replace(next)
  }, [user, next])
  return next
}
