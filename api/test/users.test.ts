import { beforeEach, describe, expect, it } from "vitest";
import { handleUsers } from "../src/routes/users";
import { resetStore } from "../src/store";
import type { User } from "../src/types";

function call(method: string, path: string) {
  return handleUsers({ method, path, query: {}, body: null });
}

beforeEach(() => {
  resetStore();
});

describe("users routes", () => {
  it("lists the seeded users", () => {
    const response = call("GET", "/users");
    expect(response.status).toBe(200);
    const { users } = response.body as { users: User[] };
    expect(users.map((user) => user.id)).toEqual(["u1", "u2", "u3"]);
  });

  it("returns a user with task counts", () => {
    const response = call("GET", "/users/u2");
    expect(response.status).toBe(200);
    const { user } = response.body as {
      user: User & { assignedTaskCount: number; overdueTaskCount: number };
    };
    expect(user.name).toBe("Grace Hopper");
    expect(user.assignedTaskCount).toBe(1);
    expect(user.overdueTaskCount).toBe(0);
  });

  it("returns 404 for an unknown user", () => {
    expect(call("GET", "/users/missing").status).toBe(404);
  });
});