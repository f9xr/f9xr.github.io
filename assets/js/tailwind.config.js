/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./**/*.html",
    "./assets/js/**/*.js",
    "!./node_modules/**",
    "!./.git/**",
    "!./variants/**",
    "!./partials/**"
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
        'accent-blue-light': '#60a5fa',
        // Dark surface scale (homepage / shared shells).
        ink: {
          975: '#0d0d0d',
          950: '#0a0a0a',
          900: '#121212',
          850: '#141414',
          800: '#1e2024',
        },
      },
      borderRadius: {
        card: '2rem',
        panel: '2.5rem',
        slab: '3rem',
        giant: '3.5rem',
        hero: '4rem',
      },
      boxShadow: {
        'glow-sm': '0 0 20px rgba(37, 99, 235, 0.35)',
        glow: '0 0 30px rgba(37, 99, 235, 0.35)',
        'glow-soft': '0 0 30px rgba(37, 99, 235, 0.1)',
        'glow-lg': '0 0 40px rgba(37, 99, 235, 0.25)',
        'glow-card': '0 8px 40px rgba(37, 99, 235, 0.2)',
      },
      spacing: {
        // Shared section rhythm: ~56px on mobile up to ~80px per side.
        section: 'clamp(3.5rem, 6vw, 5rem)',
        'section-sm': 'clamp(2.5rem, 4vw, 3.5rem)',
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
