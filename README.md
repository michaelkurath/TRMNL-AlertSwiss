# Alert.Swiss

A [TRMNL](https://trmnl.com) community plugin that displays a cached snapshot
of official Swiss warnings from [Alertswiss](https://www.alert.swiss/) on ePaper.

<img width="150" alt="Works with TRMNL" src="https://trmnl.com/images/brand/badges/light/works-with-trmnl/trmnl-badge-works-with-light.svg" />

## What it does

Alert.Swiss provides a quiet, glanceable overview of active warnings:

- filter alerts by one or more canton codes, such as `ZH,SG,SH`
- use `CH` to show alerts from all cantons
- always include nationwide alerts
- choose the maximum number of alerts displayed
- see a colour map on TRMNL Frame or a patterned grayscale map on TRMNL X;
  Classic list is always available in settings;
  on other devices Auto keeps the classic list

The plugin retrieves its warning data from the official
[Alertswiss](https://www.alert.swiss/) service.

On Frame and X, canton colours or patterns summarize notice levels. Dashed outlines show the
reported warning areas for the listed notices; the colour of a canton does not
mean the whole canton is affected. Nationwide notices are listed without a map
pin. The map lists at most five notices even if the classic list is set higher.

## Data reliability

Alertswiss currently rejects requests from some cloud-hosted polling services.
A [scheduled GitHub Action](https://github.com/michaelkurath/TRMNL-AlertSwiss/actions/workflows/update-alerts.yml)
is configured to try the official Alertswiss feed every 15 minutes. That is not
a refresh guarantee: scheduled runs can be delayed or skipped. In a sample from
8–12 December 2026, gaps between scheduled runs ranged from 9 h 26 min to
17 h 10 min. Updating the mirror and rendering the next TRMNL screen are
separate steps.

The workflow updates [`data/alerts.json`](data/alerts.json) only when the alert
content changes and purges the jsDelivr cache after a change. TRMNL polls that
mirror through jsDelivr rather than requesting Alertswiss or GitHub Raw directly.
A failed fetch or an invalid response
leaves the last valid snapshot unchanged. Only an explicit, valid empty array
can replace it with an empty alert list. The official Alertswiss feed remains
the sole data source. The mirror currently supplies no successful-fetch
timestamp, so the display marks its freshness as unverified. An empty,
unverified snapshot is not an all-clear. For timely emergency notifications, use the official
[Alertswiss app](https://www.alert.swiss/de/app.html).

## TRMNL recipe

The recipe is maintained through
[TRMNL GitHub Sync](https://help.trmnl.com/en/articles/15977899-github-sync).
Its templates and settings are stored in [`src/`](src/).

## Develop locally

Preview the recipe with [trmnlp](https://github.com/usetrmnl/trmnlp):

```sh
gem install trmnl_preview
trmnlp serve
```

Run the offline mirror checks with `bash tests/alert-mirror.sh` (requires jq).
Run the public recipe checks with `node tests/public-map.cjs`. To check the
browser layouts, install `liquidjs` and `playwright-core` locally, set
`CHROMIUM_BINARY` to your Chromium executable and pass `--render`. Set
`TRMNL_CSS` to the Framework stylesheet on disk to include it in that check.

## License

The original plugin templates, visual design, markup, and data-parsing logic are
licensed under the [Creative Commons Attribution 4.0 International License](LICENSE),
in accordance with the
[TRMNL Community Plugin License](https://trmnl.com/plugin-license).

© 2026 Michael Kurath. Alertswiss names, data, and branding remain the property
of their respective rights holders and are not covered by this license.
