// tailwind.config.js
export default {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    container: {
      center: true,
      padding: { DEFAULT: "1rem", sm: "1rem", lg: "2rem" }, // поля по краям
    },
    extend: {
      screens: {
        xs: "360px", // мелкие телефоны
        // sm: 640, md: 768, lg: 1024, xl: 1280 — по умолчанию
      },
    },
  },
  plugins: [],
};
