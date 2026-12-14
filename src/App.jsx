import { RouterProvider } from 'react-router-dom'
import { router } from './app/dataRouter.js'
import { AppProviders } from './app/providers'

function App() {
  return (
    // View root: wires global providers and routing for the admin dashboard UI. The providers sit
    // outside the router (none of them uses it). Routes: router.jsx; router and basename: dataRouter.js.
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>
  )
}

export default App
