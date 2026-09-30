import type { Metadata } from 'next';
import { AccountView } from '../../components/collection';
export const metadata: Metadata = { title: 'Tài khoản' };
export default function AccountPage() {
  return <AccountView />;
}
