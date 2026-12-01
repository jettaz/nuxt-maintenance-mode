# Contributing

Contributions are welcome. Please open an issue first to discuss what you'd like to change.

## Development

```bash
# Install dependencies
npm install

# Start playground
npm run dev

# Build
npm run build

# Run tests
npm run test
```

The playground at `playground/` is a minimal Nuxt app with the module loaded locally. Use it to test changes.

The playground and tests load the module from `src/`. To check what npm users get, run `bash test/smoke/local.sh`: it packs the module, installs it into `test/smoke/app`, runs it on Node and checks it over HTTP. For a real host, build with `bash test/smoke/build.sh vercel` (or `netlify`, `cloudflare_module`), deploy `test/smoke/app` and run `node test/smoke/check.mjs <url> <pin>`.

## Pull requests

- Keep changes focused — one thing per PR
- If you're fixing a bug, include a description of how to reproduce it
- If you're adding a feature, open an issue first to check if it fits the scope
