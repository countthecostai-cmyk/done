// Re-mounts on every navigation, so each page eases in instead of popping.
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="animate-page-in">{children}</div>;
}
