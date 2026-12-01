export default defineNuxtConfig({
  nitro: { externals: { inline: [/convex\/_generated/] } },
})
