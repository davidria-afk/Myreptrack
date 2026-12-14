export const routes = [
  "home",
  "training",
  "exercises",
  "progress",
  "body",
  "settings",
  "admin",
] as const;
export function route(hash: string) {
  return routes.find((key) => hash === "#" + key) ?? "home";
}
export const exercises = [
  { name: "Bench press", kg: 65, personal: false },
  { name: "Goblet squat", kg: 24, personal: true },
  { name: "Lat pulldown", kg: 50, personal: false },
  { name: "Romanian deadlift", kg: 80, personal: true },
];
export function library(filter: number) {
  return exercises.filter((e) => filter === 0 || e.personal === (filter === 1));
}
