import { createHashRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { Shell } from './components/Shell'
import { StatusScreen } from './components/StatusScreen'
import { useAuth, useIsMember } from './lib/auth'
import { ImportPage } from './pages/ImportPage'
import { ImportReviewPage } from './pages/ImportReviewPage'
import { NoAccessPage } from './pages/NoAccessPage'
import { RecipeEditPage } from './pages/RecipeEditPage'
import { RecipeListPage } from './pages/RecipeListPage'
import { RecipePage } from './pages/RecipePage'
import { ShoppingListPage } from './pages/ShoppingListPage'
import { SignInPage } from './pages/SignInPage'
import { TripsPage } from './pages/TripsPage'

// Hash routes work from any sub-path on a static host, with no server rewrite.
const router = createHashRouter([
  {
    path: '/',
    element: <Shell />,
    children: [
      { index: true, element: <RecipeListPage /> },
      { path: 'retete/noua', element: <RecipeEditPage /> },
      { path: 'retete/import', element: <ImportPage /> },
      { path: 'retete/import/:id', element: <ImportReviewPage /> },
      { path: 'retete/:id', element: <RecipePage /> },
      { path: 'retete/:id/editeaza', element: <RecipeEditPage /> },
      { path: 'lista', element: <ShoppingListPage /> },
      { path: 'lista/istoric', element: <TripsPage /> },
      { path: '*', element: <StatusScreen title="Pagina nu există" inline /> },
    ],
  },
])

export function App() {
  const auth = useAuth()
  const session = auth.status === 'signed-in' ? auth.session : undefined
  const membership = useIsMember(session?.user.id)

  if (auth.status === 'loading') return <StatusScreen title="Se încarcă…" />
  if (!session) return <SignInPage />
  // The last answer is kept on the phone and is enough to open the app with no
  // signal. The server checks every request anyway, so this gate protects nothing.
  if (membership.data === undefined) {
    if (membership.isError) {
      return (
        <StatusScreen
          title="Nu am putut verifica accesul"
          detail="Verifică conexiunea la internet și încearcă din nou."
          action={{ label: 'Încearcă din nou', onClick: () => void membership.refetch() }}
        />
      )
    }
    return <StatusScreen title="Se încarcă…" />
  }
  if (!membership.data) return <NoAccessPage email={session.user.email ?? ''} />
  return <RouterProvider router={router} />
}
