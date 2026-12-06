/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        nitc: {
          50: '#f0f5fa',
          100: '#e1ecf5',
          200: '#c3daec',
          300: '#94c0df',
          400: '#5ea2cf',
          500: '#3b86bc',
          600: '#2a6c9d',
          700: '#23567f',
          800: '#1b4162',
          900: '#0f273d',
          950: '#091827',
        },
        athletics: {
          gold: '#d97706',
          amber: '#f59e0b',
          crimson: '#b91c1c',
          emerald: '#059669',
          track: '#b45309',
        }
      },
      fontFamily: {
        sans: ['"Source Sans 3"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      }
    },
  },
  plugins: [],
}
