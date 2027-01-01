import type { Metadata, Viewport } from 'next';
import { Vazirmatn } from 'next/font/google';

import './globals.css';

const vazirmatn = Vazirmatn({
  subsets: ['arabic', 'latin'],
  variable: '--font-vazirmatn',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'مالیمو | دفتر مالی کسب‌وکار',
    template: '%s | مالیمو',
  },
  description:
    'مالیمو دفتر مالی روزانه کسب‌وکار شماست: ثبت درآمد و هزینه، جمع‌بندی خودکار، نمودار روند و همگام‌سازی امن بین گوشی و وب.',
  applicationName: 'مالیمو',
};

export const viewport: Viewport = {
  themeColor: '#1B2B3A',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fa" dir="rtl" className={vazirmatn.variable}>
      <body className="min-h-screen bg-white font-sans text-ink antialiased">
        {children}
      </body>
    </html>
  );
}
