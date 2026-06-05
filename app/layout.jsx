import './globals.css';

export const metadata = {
  title: 'Job Finder',
  description: 'AI-assisted job aggregation built on your profile.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
