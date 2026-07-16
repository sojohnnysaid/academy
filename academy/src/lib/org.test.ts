import { describe, expect, it } from "vitest";
import { subtreeIds, wouldCreateCycle } from "./org";

// ceo → (vp1 → (mgr → ic1), vp2 → ic2), loner has no manager
const users = [
  { id: "ceo", managerId: null },
  { id: "vp1", managerId: "ceo" },
  { id: "vp2", managerId: "ceo" },
  { id: "mgr", managerId: "vp1" },
  { id: "ic1", managerId: "mgr" },
  { id: "ic2", managerId: "vp2" },
  { id: "loner", managerId: null },
];

describe("subtreeIds", () => {
  it("returns the whole tree below the CEO", () => {
    expect(subtreeIds(users, "ceo").sort()).toEqual(["ic1", "ic2", "mgr", "vp1", "vp2"]);
  });

  it("returns only the branch below a mid-level manager", () => {
    expect(subtreeIds(users, "vp1").sort()).toEqual(["ic1", "mgr"]);
  });

  it("is empty for an IC and for someone outside the tree", () => {
    expect(subtreeIds(users, "ic1")).toEqual([]);
    expect(subtreeIds(users, "loner")).toEqual([]);
  });

  it("terminates on cyclic data", () => {
    const cyclic = [
      { id: "a", managerId: "b" },
      { id: "b", managerId: "a" },
    ];
    expect(subtreeIds(cyclic, "a")).toEqual(["b"]);
  });
});

describe("wouldCreateCycle", () => {
  it("rejects self-management and descendants as manager", () => {
    expect(wouldCreateCycle(users, "vp1", "vp1")).toBe(true);
    expect(wouldCreateCycle(users, "vp1", "ic1")).toBe(true);
  });

  it("allows lateral or upward manager changes", () => {
    expect(wouldCreateCycle(users, "ic1", "vp2")).toBe(false);
    expect(wouldCreateCycle(users, "mgr", "ceo")).toBe(false);
  });
});
