import "./globals.css";
import type { Metadata, Viewport } from "next";

export const metadata: Metadata = { title: "PHÉNIX — Le jeu de l'imposteur", description: "Un jeu multijoueur de bluff et de déduction." };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1c0a05" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>
        {Array.from({ length: 14 }, (_, i) => (
          <i key={i} className="ember" style={{ left: `${(i * 37 + 11) % 100}%`, animationDuration: `${6 + ((i * 7) % 7)}s`, animationDelay: `${(i * 13) % 9}s` }} />
        ))}
        <main className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col p-4">{children}</main>
      </body>
    </html>
  );
}
