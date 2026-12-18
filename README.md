# Cadet2

Cadet2 is a Nuxt 4 application in development for immigration practices and their clients. It covers intake, professional review and signed plans. The [Client and Representative portals](app/pages/index.vue) are currently unavailable.

## Explore the Relay design system

Relay provides Vue 3 and TypeScript components for a client filling out a form on a phone and a representative reviewing a case on a desktop. Both need to know where to correct a mistake and whether their work has been saved.

### Finding a form error

After an invalid submission, the form can send focus to an error summary. Each link in the summary moves focus to the corresponding field. If the form needs to finish updating first, it can delay focus until the fields are ready.

![Light and dark error summaries with the design on the left and the Vue implementation on the right](docs/design/system/build-check/client-error-summary.png)

[Vue component](app/components/relay/ErrorSummary.vue) · [Focus tests](tests/components/relay/ErrorSummary.spec.ts) · [Design comparisons](docs/design/system/build-check/README.md)

### Knowing whether an edit was saved

The save indicator distinguishes saving, saved and offline states. A text label conveys the status even when the user cannot see the colour or animation.

[Compare the three states](docs/design/system/build-check/client-save-state.png) · [Typed component](app/components/relay/SaveState.vue) · [Component tests](tests/components/relay/SaveState.spec.ts)

## Run locally

Use Node.js 24 and pnpm 9.12.3, as pinned in [.nvmrc](.nvmrc) and [package.json](package.json). Start with a local configuration based on [.env.example](.env.example). Keep credentials out of version control.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open `/dev/relay` on the local development server to compare component states in light and dark themes. The [specimen route](modules/relay-specimen.ts) is available only in development.

Run the two component suites from the repository root.

```sh
pnpm test:components tests/components/relay/ErrorSummary.spec.ts tests/components/relay/SaveState.spec.ts
```

See the [design guide](DESIGN.md) for the shared visual rules and the [glossary](GLOSSARY.md) for the roles and terms used in the application.
