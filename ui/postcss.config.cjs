// Mantine ships plain CSS but its `rem`/`em` helpers and light-dark mixins are
// PostCSS-based, so the preset must run for component styles to resolve.
// The breakpoints are src/theme/breakpoints.js, restated because this file is
// CommonJS and that one is an ES module: change them together.
module.exports = {
  plugins: {
    'postcss-preset-mantine': {},
    'postcss-simple-vars': {
      variables: {
        'mantine-breakpoint-xs': '36em',
        'mantine-breakpoint-sm': '48em',
        'mantine-breakpoint-md': '62em',
        'mantine-breakpoint-lg': '75em',
        'mantine-breakpoint-xl': '88em',
      },
    },
  },
}
