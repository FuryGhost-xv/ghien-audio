'use client';
import { useState, type FormEvent } from 'react';
import { accountRoles, roleLabels, type AccountRole } from '../../accounts/types';
import { api, errorMessage } from '../../../shared/api/client';
import { useResource } from '../../../shared/hooks/use-resource';
import { Notice, Loading } from '../../../components/feedback';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../../components/ui/table';

type User = { id: string; name: string; email: string; role: AccountRole };

export function AdminAccounts({ onChanged }: { onChanged: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState({ query: '', page: 1 });
  const [selected, setSelected] = useState<User | null>(null);
  const [role, setRole] = useState<AccountRole>('LISTENER');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const resource = useResource<{ users: User[]; hasNext: boolean }>(
    '/api/admin/users?' + new URLSearchParams({ q: search.query, page: String(search.page) }),
  );

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!selected || busy || role === selected.role) return;
    setBusy(true); setFailure(''); setMessage('');
    try {
      const result = await api<{ message: string }>('/api/admin/users', { id: selected.id, expectedRole: selected.role, role });
      setMessage(result.message);
      setSelected(null);
      resource.reload();
      onChanged(selected.id);
    } catch (cause) {
      setFailure(errorMessage(cause));
    } finally { setBusy(false); }
  }

  return <section className="panel cloud-admin-panel">
    <h2>Quản lý tài khoản</h2>
    <form className="admin-account-search" onSubmit={event => {
      event.preventDefault(); setSelected(null); setSearch({ query: query.trim(), page: 1 });
    }}>
      <label className="cloud-admin-search">Tìm tài khoản<input type="search" maxLength={254} value={query} placeholder="Tên hoặc email" onChange={event => setQuery(event.target.value)}/></label>
      <button type="submit" className="button button-secondary" disabled={busy}>Tìm</button>
    </form>
    {message && <Notice kind="success">{message}</Notice>}
    {failure && <Notice>{failure} <button type="button" className="text-button" onClick={() => { setSelected(null); setFailure(''); resource.reload(); }}>Tải lại danh sách</button></Notice>}
    {selected && <form className="cloud-admin-form" onSubmit={save}>
      <fieldset disabled={busy}>
        <label>Vai trò của {selected.email}<select autoFocus value={role} onChange={event => setRole(event.target.value as AccountRole)}>
          {accountRoles.map(value => <option key={value} value={value}>{roleLabels[value]}</option>)}
        </select></label>
        <div className="cloud-admin-form-actions"><button type="button" className="button button-secondary" onClick={() => setSelected(null)}>Hủy</button>
          <button type="submit" className="button button-primary" disabled={role === selected.role}>{busy ? 'Đang lưu…' : 'Lưu vai trò'}</button></div>
      </fieldset>
    </form>}
    {resource.loading ? <Loading/> : resource.error ? <Notice>{resource.error} <button className="text-button" onClick={resource.reload}>Thử lại</button></Notice> : resource.data?.users.length ? <>
      <Table className="cloud-admin-table"><TableHeader><TableRow><TableHead>Tài khoản</TableHead><TableHead>Vai trò</TableHead><TableHead>Thao tác</TableHead></TableRow></TableHeader>
        <TableBody>{resource.data.users.map(user => <TableRow key={user.id}>
          <TableCell><span className="admin-account-name"><strong>{user.name}</strong><small>{user.email}</small></span></TableCell>
          <TableCell>{roleLabels[user.role]}</TableCell>
          <TableCell><button type="button" className="button button-secondary" disabled={busy} onClick={() => { setSelected(user); setRole(user.role); setFailure(''); setMessage(''); }}>Đổi vai trò</button></TableCell>
        </TableRow>)}</TableBody>
      </Table>
      {(search.page > 1 || resource.data.hasNext) && <div className="button-row">
        <button type="button" className="button button-secondary" disabled={busy || search.page === 1} onClick={() => { setSelected(null); setSearch({ ...search, page: search.page-1 }); }}>Trang trước</button>
        <button type="button" className="button button-secondary" disabled={busy || !resource.data.hasNext} onClick={() => { setSelected(null); setSearch({ ...search, page: search.page+1 }); }}>Trang sau</button>
      </div>}
    </> : <p>Không tìm thấy tài khoản.</p>}
  </section>;
}
