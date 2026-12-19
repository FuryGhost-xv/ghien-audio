'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Loading, Notice } from '../../../components/feedback';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../../components/ui/table';
import { useResource } from '../../../shared/hooks/use-resource';
import { auditActions, auditObjects, type AuditPage } from '../audit-types';

const emptyFilters = { q: '', date: '', object: '', action: '' };
const auditTime = new Intl.DateTimeFormat('vi-VN', { timeStyle: 'medium', timeZone: 'Asia/Bangkok' });
const auditDate = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeZone: 'Asia/Bangkok' });

export function AdminAudit() {
  const [draft, setDraft] = useState(emptyFilters);
  const [search, setSearch] = useState({ ...emptyFilters, page: 1 });
  const params = new URLSearchParams({ ...search, page: String(search.page) });
  const { data, error, loading, reload } = useResource<AuditPage>('/api/admin/audit?' + params);
  const actions = Object.entries(auditActions).filter(([, action]) => !draft.object || action.object === draft.object);

  return <section className="panel cloud-admin-panel admin-audit">
    <div className="admin-audit-heading">
      <h2>Lịch sử chỉnh sửa</h2>
      <button type="button" className="button button-secondary" onClick={reload} disabled={loading}>Làm mới</button>
    </div>
    <form className="admin-audit-filters" onSubmit={event => {
      event.preventDefault();
      setSearch({ ...draft, q: draft.q.trim(), page: 1 });
    }}>
      <label className="cloud-admin-search">Tìm trong nhật ký
        <input type="search" maxLength={254} placeholder="Người dùng, tham chiếu hoặc IP"
          value={draft.q} onChange={event => setDraft({ ...draft, q: event.target.value })}/>
      </label>
      <label className="cloud-admin-search">Ngày thao tác
        <input type="date" value={draft.date} onChange={event => setDraft({ ...draft, date: event.target.value })}/>
      </label>
      <label className="cloud-admin-search">Đối tượng thao tác
        <select value={draft.object} onChange={event => setDraft({ ...draft, object: event.target.value, action: '' })}>
          <option value="">Tất cả đối tượng</option>
          {Object.entries(auditObjects).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <label className="cloud-admin-search">Hành động
        <select value={draft.action} onChange={event => setDraft({ ...draft, action: event.target.value })}>
          <option value="">Tất cả hành động</option>
          {actions.map(([key, action]) => <option key={key} value={key}>{action.label}</option>)}
        </select>
      </label>
      <div className="admin-audit-buttons">
        <button type="submit" className="button button-primary">Lọc</button>
        <button type="button" className="button button-secondary" onClick={() => {
          setDraft(emptyFilters);
          setSearch({ ...emptyFilters, page: 1 });
        }}>Đặt lại</button>
      </div>
    </form>
    {loading ? <Loading label="Đang tải nhật ký…"/> : error ? <Notice>{error} <button className="text-button" onClick={reload}>Thử lại</button></Notice> : data?.items.length ? <>
      <Table className="cloud-admin-table admin-audit-table" aria-label="Nhật ký chỉnh sửa">
        <TableHeader><TableRow>
          {['Người dùng', 'Thời gian', 'Đối tượng thao tác', 'Hành động', 'Tham chiếu', 'Mô tả', 'Địa chỉ IP'].map(label =>
            <TableHead key={label} scope="col">{label}</TableHead>)}
        </TableRow></TableHeader>
        <TableBody>{data.items.map(item => <TableRow key={item.id}>
          <TableCell>{item.actor}</TableCell>
          <TableCell>
            <time dateTime={item.time}>
              {auditTime.format(Date.parse(item.time))}<br/>
              {auditDate.format(Date.parse(item.time))}
            </time>
          </TableCell>
          <TableCell>{auditObjects[item.object]}</TableCell>
          <TableCell>{item.action}</TableCell>
          <TableCell title={item.targetId}>
            {item.novelId ? <Link href={'/novels/' + item.novelId} prefetch={false}>{item.reference}</Link> : item.reference}
          </TableCell>
          <TableCell>{item.changes.length ? <details className="admin-audit-changes">
            <summary>{item.changes.length === 1 ? item.changes[0].label : item.changes.length + ' mục thay đổi'}</summary>
            <dl>{item.changes.map(change => <div key={change.label}>
              <dt>{change.label}</dt>
              {change.before !== undefined && <dd><span>Trước</span> {change.before}</dd>}
              <dd><span>Sau</span> {change.after}</dd>
            </div>)}</dl>
          </details> : 'Chưa có chi tiết'}</TableCell>
          <TableCell>{item.ip ?? '—'}</TableCell>
        </TableRow>)}</TableBody>
      </Table>
      <div className="admin-audit-pagination">
        <p>{data.total} bản ghi · Trang {data.page}/{data.pages}</p>
        {data.pages > 1 && <div className="admin-audit-buttons">
          <button type="button" className="button button-secondary" disabled={data.page === 1}
            onClick={() => setSearch({ ...search, page: data.page - 1 })}>Trang trước</button>
          <button type="button" className="button button-secondary" disabled={data.page === data.pages}
            onClick={() => setSearch({ ...search, page: data.page + 1 })}>Trang sau</button>
        </div>}
      </div>
    </> : <p>Không tìm thấy bản ghi.</p>}
  </section>;
}
