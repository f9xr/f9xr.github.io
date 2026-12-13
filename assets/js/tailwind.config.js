/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./**/*.html",
    "./assets/js/**/*.js",
    "!./node_modules/**",
    "!./.git/**"
  ],
  future: {
    // Touch devices should not get sticky hover states from hover:scale etc.
    hoverOnlyWhenSupported: true
  },
  theme: {
    extend: {
      colors: {
        'carbon-black': '#212529',
        'bright-snow': '#f8f9fa',
        'platinum': '#e9ecef',
        'iron-grey': '#495057',
        'gunmetal': '#343a40',
        'accent-blue': '#2563eb',
        'accent-blue-light': '#60a5fa'
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'sans-serif'],
      },
      fontWeight: {
        // Plus Jakarta Sans tops out at 800; 900 would be synthesized (faux bold).
        black: '800',
      },
    }
  },
  plugins: []
}
