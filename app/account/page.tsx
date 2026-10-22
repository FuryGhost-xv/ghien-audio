import type { Metadata } from 'next';
import { AccountView } from '../../features/accounts/components/account';
export const metadata: Metadata = { title: 'Tài khoản' };
export default function AccountPage() {
  return <AccountView />;
}
