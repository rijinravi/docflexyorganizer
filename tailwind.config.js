/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/**/*.{html,ts}',
  ],
  corePlugins: {
    preflight: false, // prevents conflicts with PrimeNG base styles
  },
  theme: {
    extend: {},
  },
  plugins: [],
};
