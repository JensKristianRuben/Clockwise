# Clockwise

Multiplayer-spil, hvor man om kap aflæser et ur. Svelte-klient og Node-server med Socket.IO.

## Kør lokalt

```sh
npm run install-all
npm run build
npm start
```

Åbn http://localhost:3001.

## Deploy på Render

1. I Render: **New > Blueprint**.
2. Vælg dette repo og godkend `render.yaml`.

Lobbyer ligger i hukommelsen, så kør kun én instans. De forsvinder ved genstart.
Gratisinstansen går i dvale uden trafik, så første besøg derefter er langsomt.
