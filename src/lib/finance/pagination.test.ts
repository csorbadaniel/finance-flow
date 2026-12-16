import { describe, expect, it } from "vitest";
import { paginate } from "./pagination";

describe("record pagination", () => {
  it("returns a complete page without changing the total", () => {
    const records = Array.from({ length: 205 }, (_, index) => index + 1);
    const page = paginate(records, 2, 100);
    expect(page.items).toHaveLength(100);
    expect(page.items[0]).toBe(101);
    expect(page.total).toBe(205);
    expect(page.pageCount).toBe(3);
  });

  it("clamps out-of-range pages and handles an empty result", () => {
    expect(paginate([1, 2, 3], 99, 2)).toMatchObject({ page: 2, pageCount: 2, items: [3] });
    expect(paginate([], 4, 100)).toMatchObject({ page: 1, pageCount: 1, items: [], total: 0 });
  });
});
