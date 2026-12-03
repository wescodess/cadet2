import type { Nuxt } from 'nuxt/schema'

export default {
  modules: [
    (_options: unknown, nuxt: Nuxt) => {
      nuxt.options.devtools = { enabled: false }
    },
  ],
  nitro: { externals: { inline: [/convex\/_generated/] } },
  vite: {
    server: {
      watch: {
        usePolling: true,
        interval: 10000,
        binaryInterval: 10000,
        ignored: ['**/.git/**', '**/.data/**', '**/.convex/**', '**/qa/**'],
      },
    },
  },
  watch: [],
}
