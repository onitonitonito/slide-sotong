import { App } from "@/components/App";

// The wall is live data; never prerender it at build time (also lets the
// build succeed without DATABASE_URL present).
export const dynamic = "force-dynamic";

export default function Page() {
  return <App />;
}
