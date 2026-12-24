import { createHashRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { Shell } from './components/Shell'
import { StatusScreen } from './components/StatusScreen'
import { useAuth, useIsMember } from './lib/auth'
import { NoAccessPage } from './pages/NoAccessPage'
import { RecipeListPage } from './pages/RecipeListPage'
import { RecipePage } from './pages/RecipePage'
import { SignInPage } from './pages/SignInPage'

// Hash routes work from any sub-path on a static host, with no server rewrite.
const router = createHashRouter([
  {
    path: '/',
    element: <Shell />,
    children: [
      { index: true, element: <RecipeListPage /> },
      { path: 'retete/:id', element: <RecipePage /> },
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
  if (membership.isPending) return <StatusScreen title="Se încarcă…" />
  if (membership.isError) {
    return (
      <StatusScreen
        title="Nu am putut verifica accesul"
        detail="Verifică conexiunea la internet și încearcă din nou."
        action={{ label: 'Încearcă din nou', onClick: () => void membership.refetch() }}
      />
    )
  }
  if (!membership.data) return <NoAccessPage email={session.user.email ?? ''} />
  return <RouterProvider router={router} />
}
