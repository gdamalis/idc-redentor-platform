import { ThemeHeadBridge } from "./theme-head-bridge";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <>
      <ThemeHeadBridge />
      {children}
    </>
  );
}
