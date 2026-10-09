import type { Metadata } from 'next';
import Link from 'next/link';
export const metadata:Metadata={title:'Bình luận',robots:{index:false,follow:false}};
export default function CommentsPage(){return <div className="page-stack narrow-page"><header className="page-heading"><h1>Bình luận</h1></header><section className="panel comments-status"><h2>Tính năng bình luận chưa được mở</h2><p>Bạn sẽ có thể viết và quản lý bình luận khi tính năng này được ra mắt.</p><Link className="button button-secondary" href="/following">Xem truyện đang theo dõi</Link></section></div>;}
