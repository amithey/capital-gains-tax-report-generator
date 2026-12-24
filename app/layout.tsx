import type { Metadata } from "next";
import "@fontsource-variable/heebo";
import "./globals.css";

export const metadata: Metadata = {
  title: "מחשבון החזר מס",
  description: "אומדן החזר מס ורשימת מסמכים לשכירים, עצמאים, משקיעים ובעלי דירה להשכרה — העיבוד בדפדפן בלבד",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="he" dir="rtl">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
