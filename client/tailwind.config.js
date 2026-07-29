/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#f4f3ff",
          100: "#ebe9fe",
          200: "#d9d6fe",
          300: "#bbb5fd",
          400: "#9689fa",
          500: "#7664f5",
          600: "#6550e9",
          700: "#533dce",
          800: "#4535a7",
          900: "#3b3184",
        },
        aqua: {
          400: "#35d4c7",
          500: "#1dbdaf",
        },
      },
      boxShadow: {
        card: "0 8px 28px rgba(54, 45, 108, 0.08)",
        glow: "0 12px 36px rgba(101, 80, 233, 0.24)",
      },
      animation: {
        "fade-in": "fadeIn .22s ease-out",
        "slide-up": "slideUp .28s ease-out",
      },
      keyframes: {
        fadeIn: { from: { opacity: "0" }, to: { opacity: "1" } },
        slideUp: {
          from: { opacity: "0", transform: "translateY(10px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
    },
  },
  plugins: [],
};

