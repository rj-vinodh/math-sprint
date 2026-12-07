# Deploying Quick Calc Lab to GitHub Pages

Quick Calc Lab is built as a fully static Single Page Application (SPA) using Vite, React, and Tailwind CSS. All persistent data and progress history are stored securely in local browser storage (IndexedDB), requiring no backend server.

---

### Step 1: Build the Static Production Bundle
You can build the production distribution files locally using Docker (or directly with Node):

```bash
docker compose up builder
```
*(This installs dependencies and generates the static production output inside the `/dist` folder).*

Alternatively, using Node.js:
```bash
npm install
npm run build
```

---

### Step 2: Deploy to GitHub Pages

#### Method A: Using `gh-pages` npm package (Recommended)
1. Install `gh-pages` as a dev dependency:
   ```bash
   npm install -D gh-pages
   ```
2. In your `package.json`, add your homepage URL and deployment scripts:
   ```json
   "homepage": "https://<your-github-username>.github.io/<repository-name>",
   "scripts": {
     "predeploy": "npm run build",
     "deploy": "gh-pages -d dist"
   }
   ```
3. Run the deploy command:
   ```bash
   npm run deploy
   ```

#### Method B: GitHub Actions Automatic Deployment
Create a GitHub Actions workflow file at `.github/workflows/deploy.yml`:

```yaml
name: Deploy to GitHub Pages

on:
  push:
    branches: [ main ]

jobs:
  build-and-deploy:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 20

      - name: Install dependencies & Build
        run: |
          npm install
          npm run build

      - name: Deploy to GitHub Pages
        uses: peaceiris/actions-gh-pages@v3
        with:
          github_token: ${{ secrets.GITHUB_TOKEN }}
          publish_dir: ./dist
```
Push your code to the `main` branch, and GitHub Actions will automatically build and publish your app to GitHub Pages.
