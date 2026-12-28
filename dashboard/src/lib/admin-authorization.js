export function assertAdminUser(user) {
  if (!user || user.role !== "admin" || typeof user.id !== "string" || !user.id) {
    throw Object.assign(new Error("Admins only"), { status: 403, code: "FORBIDDEN" });
  }
  return user;
}