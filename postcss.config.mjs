import path from "node:path";

// Turbopack (Next 16.2) sometimes runs PostCSS on app/globals.css with an empty
// `from`. @tailwindcss/postcss then resolves `@import "tailwindcss"` from the
// parent of the project folder and fails, leaving the page unstyled. Give such
// files a path inside the project so imports resolve from ./node_modules.
const ensureFrom = {
  postcssPlugin: "ensure-from",
  Once(_root, { result }) {
    if (!result.opts.from) {
      result.opts.from = path.join(process.cwd(), "app", "__unnamed__.css");
    }
  },
};

const config = {
  plugins: [ensureFrom, ["@tailwindcss/postcss", {}]],
};

export default config;
