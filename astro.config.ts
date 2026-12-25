import react from "@astrojs/react";
import { defineConfig } from "astro/config";
import { serveLikeApache } from "./scripts/dev-server";

export default defineConfig({
  site: "https://www.woodfortrees.org",
  integrations: [react(), serveLikeApache()],
  trailingSlash: "ignore",
  devToolbar: { enabled: false },
});
