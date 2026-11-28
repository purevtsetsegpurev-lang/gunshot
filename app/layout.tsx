import type { Metadata, Viewport } from 'next';
import './globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#000000',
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
    <html lang="en" className="dark w-full max-w-[100vw] overflow-x-hidden">
      <body className="min-h-dvh w-full max-w-[100vw] overflow-x-hidden bg-black text-[#FAFAFA] antialiased selection:bg-[#1D9BF0]/30 selection:text-white" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
