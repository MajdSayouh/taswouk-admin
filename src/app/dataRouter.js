// The dashboard's router: a data router (createBrowserRouter) instead of <BrowserRouter>, so a page
// can stop the user from leaving with unsaved changes (useBlocker; owner, 2026-12-14). Same routes
// (router.jsx) and same basename as before.
import { createBrowserRouter, createRoutesFromElements } from 'react-router-dom'
import { AppRoutes } from './router.jsx'

export const router = createBrowserRouter(createRoutesFromElements(AppRoutes()), {
  basename: '/dashboard',
})
