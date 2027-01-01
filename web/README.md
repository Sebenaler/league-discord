# League Companion

The website for the League Discord server, built with Next.js. It shows sample players for now.

```sh
npm ci
npm run dev    # http://localhost:3000
npm test
npm run lint
npm run build  # also checks types
```

| Path | Purpose |
|---|---|
| `src/app/` | Pages and the layout around them |
| `src/components/` | Pieces of the interface |
| `src/lib/` | Data and rules, with no React |
