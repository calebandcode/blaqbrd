import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "blaqbrd — AI Math Blackboard",
  description:
    "AI math teacher that writes step-by-step handwritten solutions live on a Khan Academy style blackboard.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased dark">
      <body className="min-h-full bg-black text-white font-sans overflow-hidden">
        {children}
      </body>
    </html>
  );
}
