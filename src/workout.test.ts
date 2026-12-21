import { test, expect } from "vitest";
import { completed, valid, stats, movement } from "./workout";
test("drafts, decimal commas and assisted sets", () => {
  const m = movement(
    {
      name: "Press",
      weight_mode: "each",
      id: "1",
      owner_id: null,
      archived: false,
      equipment: "DB",
    },
    [],
  );
  m.sets = [
    { kg: "22,5", reps: "10", done: true },
    { kg: "30", reps: "8", done: false },
  ];
  expect(stats(completed([m, { ...m, mode: "assisted" }]))).toEqual({
    count: 2,
    volume: 450,
  });
  for (const kg of ["", "-2", "9e2", "3..2"])
    expect(valid({ kg, reps: "10", done: true })).toBe(false);
});
test("bodyweight stays at zero and other modes never prefill it", () => {
  const ex = {
    name: "Dip",
    weight_mode: "body",
    id: "a",
    owner_id: null,
    archived: false,
    equipment: "Bars",
  };
  const history = [
    {
      owner_id: "local",
      id: "b",
      name: "Free",
      started_at: "",
      finished_at: "",
      items: [
        {
          exercise_id: "a",
          name: "Dip",
          mode: "added",
          sets: [{ kg: 5, reps: 9 }],
        },
      ],
    },
  ];
  expect(movement(ex, history).sets).toEqual([
    { kg: "0", reps: "", done: false },
  ]);
  expect(movement({ ...ex, weight_mode: "added" }, history).sets).toEqual([
    { kg: "5", reps: "9", done: false },
  ]);
});
