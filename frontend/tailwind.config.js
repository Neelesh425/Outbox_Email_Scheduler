/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Manrope', 'ui-sans-serif', 'system-ui', 'sans-serif'] },
      colors: {
        canvas: '#F5F6F4',
        ink: { DEFAULT: '#171A1C', soft: '#5C646B', faint: '#8B939A' },
        line: '#E3E6E2',
        brand: { DEFAULT: '#1F9D55', dark: '#177D43', tint: '#E6F4EC' },
      },
      boxShadow: { modal: '0 24px 60px -12px rgba(23,26,28,.28)' },
    },
  },
  plugins: [],
};
