import type {Metadata} from 'next';
import { PasswordRecovery } from '../../features/accounts/components/password-recovery';
export const metadata:Metadata={title:'Đặt lại mật khẩu',robots:{index:false,follow:false},referrer:'no-referrer'};
export default function Page(){return <PasswordRecovery reset/>;}
