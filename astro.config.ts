import mdx from "@astrojs/mdx";
import react from "@astrojs/react";
import { defineConfig } from "astro/config";
import { serveLikeApache } from "./scripts/dev-server";

export default defineConfig({
  site: "https://www.woodfortrees.org",
  integrations: [react(), mdx(), serveLikeApache()],
  trailingSlash: "ignore",
  // Otherwise the space at the end of a line is lost, and words run into the link after them
  compressHTML: true,
  // Its colours are only for the dark, and there is hardly any code
  markdown: { syntaxHighlight: false },
  devToolbar: { enabled: false },
});
