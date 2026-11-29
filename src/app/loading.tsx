import { BrandLoader } from "@/components/brand/BrandLoader";

// App-wide loading screen: shown while a route without its own skeleton loads.
export default function RootLoading() {
  return <BrandLoader variant="done" />;
}
