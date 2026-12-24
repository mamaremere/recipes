import { StatusScreen } from '../components/StatusScreen'
import { signOut } from '../lib/auth'

/** Signed in with an account that is not on the allow-list. */
export function NoAccessPage({ email }: { email: string }) {
  return (
    <StatusScreen
      title="Acest cont nu are acces"
      detail={`Ești autentificat ca ${email}. Ieși din cont și intră cu unul dintre conturile noastre.`}
      action={{ label: 'Ieși din cont', onClick: () => void signOut() }}
    />
  )
}
