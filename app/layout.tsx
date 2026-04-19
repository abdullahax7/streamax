import './globals.css';

export const metadata = {
  title: 'Stream Manager',
  description: 'RTMP restreaming control panel'
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
