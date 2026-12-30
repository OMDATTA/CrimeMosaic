export default {
  server: { proxy: { "/api": "http://127.0.0.1:8000" } },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          mapping: ["leaflet", "d3-geo", "topojson-client"],
          react: ["react", "react-dom/client"],
        },
      },
    },
  },
};
