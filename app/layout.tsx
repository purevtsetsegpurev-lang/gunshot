import type { Metadata, Viewport } from 'next';
import './globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0C0A09',
};

export const metadata: Metadata = {
  title: 'STATUS: PULSE — Social Media & Fandom Life Simulator',
  description: 'AI-powered social media, celebrity, and fandom life simulator across original and iconic universes.',
  openGraph: {
    title: 'STATUS: PULSE — Social Media & Fandom Life Simulator',
    description: 'AI-powered social media, celebrity, and fandom life simulator across original and iconic universes.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'STATUS: PULSE — Social Media & Fandom Life Simulator',
    description: 'AI-powered social media, celebrity, and fandom life simulator across original and iconic universes.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#0C0A09] text-[#FAF6F0] antialiased selection:bg-[#D97706] selection:text-white" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
