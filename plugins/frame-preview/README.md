# Alert.Swiss Frame Preview

The private preview recipe is separate from the published recipe at `src/`.
Use **Auto** for the map on Frame and the classic list on X and OG. **Frame map**
forces the map in the editor. **Demo**, **Empty**, and **Unavailable** use
clearly marked simulations; **Live** reads the existing public mirror.

- Canton colours summarize the highest level in the selected cantons. Dashed
  outlines show the reported footprints for listed notices, including polygons,
  exclusions and circles. The colours do not mean the entire canton is affected.
- The list shows real notices before public tests and higher severity before
  lower severity. Nationwide notices are included regardless of canton selection
  without placing a false point on the map. Technical test messages are hidden.
- The public mirror currently does not supply the time of its last successful
  upstream check. Live therefore labels its data **Freshness unverified**;
  an empty mirror is not an all-clear. If a future mirror supplies a valid
  `checked_at`, the preview treats a snapshot older than 150 minutes as
  outdated and hides its notices. Use the official Alertswiss app for alerts;
  this display is not a live emergency notification channel.

## Local checks

Run from this directory with Node 20+:

```sh
node --test tests/map.test.cjs
npm install --no-save --no-package-lock liquidjs@10 playwright-core@1
CHROMIUM_BINARY=/path/to/chromium node tests/render.cjs
trmnlp lint
```

The browser checks render the actual Liquid markup with fixture data. On a
TRMNL Frame, also check monochrome/colour readability and rendering in the
official preview before a release. This folder does not deploy the published
recipe.
