import type { Metadata } from 'next';
import { CommentsSection } from '../../features/comments/components/comments';
export const metadata:Metadata={title:'Bình luận của bạn',robots:{index:false,follow:false}};
export default function CommentsPage(){return <div className="page-stack personal-comments-page"><header className="page-heading"><span className="eyebrow">HOẠT ĐỘNG CỦA BẠN</span><h1>Bình luận</h1><p>Xem lại và quản lý cảm nhận bạn đã chia sẻ tại các truyện.</p></header><CommentsSection mine/></div>;}