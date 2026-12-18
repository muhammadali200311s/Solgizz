/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        studio: {
          canvas: '#ffffff',
          surface: '#f2f2f7',
          surface2: '#e5e5eb',
          ink: '#1c1c1e',
          muted: '#48484a',
          dark: '#1d1d1f',
          dock: '#262626',
          dockInner: '#3d3d3d',
          blue: '#007aff',
          cobalt: '#2c64fc',
          indigo: '#6f77dc',
          green: '#009963',
        },
        primary: {
          50: '#eff6ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          300: '#93c5fd',
          400: '#60a5fa',
          500: '#2c64fc',
          600: '#007aff',
          700: '#0062cc',
          800: '#004999',
          900: '#00367a',
          950: '#00224d',
        },
        solana: {
          green: '#009963',
          purple: '#6f77dc',
          dark: '#1d1d1f',
        },
      },
      borderRadius: {
        studio: '1.5rem',
        card: '1rem',
      },
    },
  },
  plugins: [],
};
