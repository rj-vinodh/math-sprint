# Math Sprint

A mental-math practice app built with React, TypeScript, and Vite.

## Build a static web app

The production build is a static site: Vite compiles the app into the `dist/` directory, which can be served by any static web host.

1. Install [Bun](https://bun.sh/) (or use npm).
2. From the repository root, install dependencies and build:

   ```bash
   bun install
   bun run build
   ```

   With npm, run `npm install` followed by `npm run build` instead.

3. Deploy the **contents of `dist/`** to your static host's publish directory. No Node.js server is required to serve the built app.

To test the production build locally, run:

```bash
bun run preview
```

The app stores profiles and practice history in the browser's IndexedDB, so data is local to each browser/device. Use HTTPS in production for browser storage and installability support.

### Hosting under a subpath

The default Vite configuration builds for hosting at the domain root (for example, `https://example.com/`). If hosting under a path such as `https://example.com/math-sprint/`, configure Vite's `base` option to `'/math-sprint/'` in `vite.config.ts` before building. Configure the host to serve `index.html` for app routes if you later add client-side URL routing.
