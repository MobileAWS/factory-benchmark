import { jsonError, type Request, type Response } from "../http";
import { getUser, listTasks, listUsers } from "../store";
import { isOverdue } from "../utils/dates";

export function handleUsers(req: Request): Response {
  if (req.path === "/users" && req.method === "GET") {
    return { status: 200, body: { users: listUsers() } };
  }

  const match = /^\/users\/([^/]+)$/.exec(req.path);
  if (match && req.method === "GET") {
    const id = decodeURIComponent(match[1]);
    const user = getUser(id);
    if (!user) {
      return jsonError(404, "user not found");
    }
    const now = new Date();
    const assigned = listTasks().filter((task) => task.assigneeId === id);
    const overdueTaskCount = assigned.filter((task) => isOverdue(task, now))
      .length;
    return {
      status: 200,
      body: {
        user: {
          ...user,
          assignedTaskCount: assigned.length,
          overdueTaskCount,
        },
      },
    };
  }

  return jsonError(404, "not found");
}