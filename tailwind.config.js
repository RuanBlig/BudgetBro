/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#EEF1FA',
        line: '#E2E5F0',
        ink: '#1A1A1A',
        emerald: { DEFAULT: '#059669', deep: '#022C22' },
        gold: { DEFAULT: '#F5A623', soft: '#E0A458' },
      },
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [],
};
