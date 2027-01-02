export const colors = ["#16818d", "#e9ad32", "#e66a39", "#b7294d"];
export const classes = ["5–9", "10–24", "25–49", "50+"];
export const palette = [
  "#3e78c4",
  "#c34566",
  "#15806f",
  "#8554a8",
  "#d1772f",
  "#4f753b",
  "#af518c",
  "#436770",
  "#ab5044",
  "#747432",
  "#5251ab",
  "#905830",
];
export const shade = (n: number) =>
  colors[n < 10 ? 0 : n < 25 ? 1 : n < 50 ? 2 : 3];
