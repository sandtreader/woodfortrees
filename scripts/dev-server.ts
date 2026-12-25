import { createReadStream, existsSync } from "node:fs";
import { basename, join } from "node:path";
import type { AstroIntegration } from "astro";

/** While developing, does what Apache does on the real server: every address under /plot/ is the app, and /datasets/ is
 *  a directory outside the site. Fill it with `pnpm fetch`. */
export function serveLikeApache(): AstroIntegration {
  return {
    name: "serve-like-apache",
    hooks: {
      "astro:server:setup": ({ server }) => {
        server.middlewares.use((request, response, next) => {
          const path = (request.url ?? "").split("?")[0]!;
          if (path.startsWith("/datasets/")) {
            const file = join(process.cwd(), "datasets", basename(decodeURIComponent(path)));
            response.setHeader("Content-Type", "application/json");
            if (existsSync(file)) return void createReadStream(file).pipe(response);
            response.statusCode = 404;
            return void response.end();
          }
          if (path.startsWith("/plot/")) request.url = "/plot/";
          next();
        });
      },
    },
  };
}
