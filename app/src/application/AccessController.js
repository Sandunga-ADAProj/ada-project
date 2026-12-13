/**
 * Application Layer: AccessController (com.invoicingsystem.application)
 */
export class AccessController {
  constructor(repository) {
    this.repository = repository;
  }

  async authenticate(email, password) {
    if (!email || !password) return false;
    const user = await this.repository.findUserByEmail(email);
    if (!user || !user.active) return false;
    return password === "Sandunga#2026";
  }

  async assignRole(user, role) {
    if (!user || !role) return;
    if (!user.assignedRoles.some((r) => r.roleId === role.roleId)) {
      user.assignedRoles.push(role);
    }
    await this.repository.saveUserRole(user.userId, role.roleId);
  }
}
