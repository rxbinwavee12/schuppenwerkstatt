/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        background: 'var(--bg-primary)',
        surface: 'var(--surface)',
        'surface-elevated': 'var(--surface-elevated)',
        'text-primary': 'var(--text-primary)',
        'text-secondary': 'var(--text-secondary)',
        accent: {
          primary: 'var(--accent-primary)',
          hover: 'var(--accent-hover)',
          secondary: 'var(--accent-secondary)'
        },
        status: {
          ok: 'var(--status-ok)',
          warn: 'var(--status-warn)',
          error: 'var(--status-error)'
        },
        border: 'var(--border-color)'
      },
      fontFamily: {
        display: ['"Chakra Petch"', 'sans-serif'],
        body: ['Inter', 'sans-serif']
      }
    },
  },
  plugins: [],
}
