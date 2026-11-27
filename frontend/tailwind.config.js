/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        clinical: {
          teal: '#0D3B3E',
          cyan: '#0E7490',
          surface: '#F0F4F8',
          ink: '#0F1923',
        },
      },
    },
  },
  plugins: [],
};
