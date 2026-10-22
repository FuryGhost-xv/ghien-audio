import type { Metadata } from 'next';
import { AdminView } from '../../features/admin/components/admin';
export const metadata:Metadata={title:'Quản trị',robots:{index:false,follow:false}};
export default function AdminPage(){return <AdminView/>;}
