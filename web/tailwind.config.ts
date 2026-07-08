import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        bg: {
          base: '#050505',
          surface: '#0d0d0d',
          card: '#111118',
          elevated: '#16161f',
        },
        cyan: {
          neon: '#00f0ff',
          dim: '#00b8cc',
          glow: 'rgba(0, 240, 255, 0.15)',
        },
        purple: {
          neon: '#7000ff',
          dim: '#5500cc',
          glow: 'rgba(112, 0, 255, 0.15)',
        },
        pink: {
          neon: '#ff00aa',
          glow: 'rgba(255, 0, 170, 0.15)',
        },
        text: {
          primary: '#f0f0f0',
          secondary: '#a0a0b8',
          muted: '#666680',
          dim: '#3a3a52',
        },
      },
      fontFamily: {
        grotesk: ['Space Grotesk', 'sans-serif'],
        inter: ['Inter', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'gradient-conic': 'conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))',
        'hero-glow': 'radial-gradient(ellipse 80% 60% at 50% 0%, rgba(0,240,255,0.08) 0%, transparent 70%)',
        'card-glow-cyan': 'linear-gradient(135deg, rgba(0,240,255,0.05) 0%, transparent 60%)',
        'card-glow-purple': 'linear-gradient(135deg, rgba(112,0,255,0.05) 0%, transparent 60%)',
      },
      boxShadow: {
        'neon-cyan': '0 0 20px rgba(0, 240, 255, 0.4), 0 0 60px rgba(0, 240, 255, 0.1)',
        'neon-purple': '0 0 20px rgba(112, 0, 255, 0.4), 0 0 60px rgba(112, 0, 255, 0.1)',
        'neon-pink': '0 0 20px rgba(255, 0, 170, 0.4), 0 0 60px rgba(255, 0, 170, 0.1)',
        'card-hover': '0 0 0 1px rgba(0,240,255,0.3), 0 20px 60px rgba(0,240,255,0.08)',
        'glass': '0 8px 32px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255,255,255,0.05)',
      },
      animation: {
        'pulse-slow': 'pulse 4s ease-in-out infinite',
        'float': 'float 6s ease-in-out infinite',
        'glow-pulse': 'glowPulse 3s ease-in-out infinite',
        'scan-line': 'scanLine 8s linear infinite',
        'typewriter': 'typewriter 3s steps(40) forwards',
        'blink': 'blink 1s step-end infinite',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-20px)' },
        },
        glowPulse: {
          '0%, 100%': { opacity: '0.6', filter: 'blur(20px)' },
          '50%': { opacity: '1', filter: 'blur(30px)' },
        },
        scanLine: {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(100vh)' },
        },
        typewriter: {
          '0%': { width: '0' },
          '100%': { width: '100%' },
        },
        blink: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0' },
        },
      },
      backdropBlur: {
        xs: '2px',
      },
    },
  },
  plugins: [],
}

export default config
