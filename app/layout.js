import "./globals.css";

export const metadata = {
  title: "GroundTutor — a tutor built only on your material",
  description: "Upload your study material and get a tutor that checks real understanding, grounded in your own pages.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
