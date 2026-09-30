import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Shell } from '../components/shell';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Ghiền Audio — Một thế giới để lắng nghe', template: '%s | Ghiền Audio' },
  description:
    'Khám phá truyện audio tiếng Việt, theo dõi câu chuyện yêu thích và tiếp tục nghe ở nơi bạn đã dừng.',
};
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi" data-scroll-behavior="smooth">
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
