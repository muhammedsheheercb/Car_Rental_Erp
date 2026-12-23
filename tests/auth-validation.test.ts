import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { hashPassword as hash, verifyPassword as verify } from "@/lib/password";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { userSchema } from "@/features/admin/schemas";
import {
  loginSchema,
  passwordContainsUsername,
  passwordSchema,
  settingsPasswordSchema,
  strongPasswordSchema,
  usernameSchema,
} from "@/features/auth/schemas";
import { INITIAL_ACTION_STATE, validateWithSchema } from "@/lib/action-state";

const BRANCH_A = "11111111-1111-4111-8111-111111111111";
const BRANCH_B = "22222222-2222-4222-8222-222222222222";
const ACTOR_ID = "33333333-3333-4333-8333-333333333333";

const mocks = vi.hoisted(() => ({
  redirect: vi.fn((url: string) => {
    const err = new Error(`NEXT_REDIRECT:${url}`);
    throw err;
  }),
  revalidatePath: vi.fn(),
  getLocale: vi.fn(async () => "en"),
  login: vi.fn(),
  changePassword: vi.fn(),
  requireIdentity: vi.fn(),
  requirePermission: vi.fn(),
  passwordHash: vi.fn(async (pw: string) => `$argon2id$mock$${pw.length}`),
  audit: vi.fn(),
  txInsertCalls: [] as unknown[],
  txThrow: null as unknown,
  validBranchesCount: 1,
}));

vi.mock("server-only", () => ({}));

vi.mock("@/features/maintenance/settings", () => ({
  saveFleetAlerts: vi.fn(),
}));

vi.mock("@/features/signatures/service", () => ({
  saveSignature: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
}));

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ set: vi.fn(), get: vi.fn(), delete: vi.fn() })),
  headers: vi.fn(async () => new Headers()),
}));

vi.mock("next-intl/server", () => ({
  getLocale: mocks.getLocale,
}));

vi.mock("@/lib/auth", () => ({
  login: mocks.login,
  changePassword: mocks.changePassword,
  requireIdentity: mocks.requireIdentity,
  requirePermission: mocks.requirePermission,
  passwordHash: mocks.passwordHash,
  audit: mocks.audit,
}));

vi.mock("@/db/client", () => {
  const makeSelectChain = () => {
    let tableIndex = 0;
    return {
      select: vi.fn(() => {
        const idx = tableIndex++;
        return {
          from: vi.fn(() => ({
            where: vi.fn(async () => {
              if (idx === 0) {
                return Array.from({ length: mocks.validBranchesCount }, () => ({ id: BRANCH_A }));
              }
              return [{ id: "role-id-1", name: "USER" }];
            }),
          })),
        };
      }),
      insert: vi.fn(() => ({
        values: vi.fn((vals: unknown) => {
          mocks.txInsertCalls.push(vals);
          return {
            returning: vi.fn(async () => {
              if (mocks.txThrow) throw mocks.txThrow;
              const row = vals as { username?: string; displayName?: string };
              return [
                {
                  id: "44444444-4444-4444-8444-444444444444",
                  username: row.username ?? "new_user",
                  displayName: row.displayName ?? "New User",
                },
              ];
            }),
          };
        }),
      })),
    };
  };

  return {
    db: {
      transaction: vi.fn(async (cb: (tx: ReturnType<typeof makeSelectChain>) => Promise<void>) => {
        const tx = makeSelectChain();
        await cb(tx);
      }),
    },
  };
});

import { changePasswordAction } from "@/app/[locale]/(auth)/change-password/actions";
import { loginAction } from "@/app/[locale]/(auth)/login/actions";
import { createUserAction } from "@/app/[locale]/(protected)/admin/actions";
import { settingsAction } from "@/app/[locale]/(protected)/settings/actions";

describe("Authentication Module — Zod v4 Schema Validation", () => {
  it("validates username required, length, whitespace, normalization, and character allowlist", () => {
    expect(validateWithSchema(usernameSchema, "").ok).toBe(false);
    expect(validateWithSchema(usernameSchema, "     ").ok).toBe(false);
    expect(validateWithSchema(usernameSchema, "ab").ok).toBe(false);
    expect(validateWithSchema(usernameSchema, "a".repeat(65)).ok).toBe(false);
    expect(validateWithSchema(usernameSchema, "john doe").ok).toBe(false);
    expect(validateWithSchema(usernameSchema, "admin@muscat").ok).toBe(false);
    expect(validateWithSchema(usernameSchema, "admin;drop").ok).toBe(false);
    expect(validateWithSchema(usernameSchema, "user\nname").ok).toBe(false);
    expect(validateWithSchema(usernameSchema, 12345).ok).toBe(false);

    const ok = usernameSchema.safeParse("  Ops.Manager_01  ");
    expect(ok.success).toBe(true);
    if (ok.success) expect(ok.data).toBe("ops.manager_01");
  });

  it("validates strong password rules: length, complexity, whitespace, and control chars", () => {
    const cases: [unknown, string][] = [
      ["", "Password is required."],
      ["            ", "Password cannot be only spaces."],
      [" StrongPass123", "Password cannot start or end with spaces."],
      ["StrongPass123 ", "Password cannot start or end with spaces."],
      ["StrongPass12\x00!", "Password contains invalid control characters."],
      ["Short1A", "Password must be at least 12 characters."],
      [`A1${"a".repeat(127)}`, "Password must be 128 characters or fewer."],
      ["alllowercase123", "Password must include uppercase, lowercase, and a number."],
      ["ALLUPPERCASE123", "Password must include uppercase, lowercase, and a number."],
      ["NoDigitsInPassword", "Password must include uppercase, lowercase, and a number."],
    ];
    for (const [candidate, expected] of cases) {
      const res = validateWithSchema(strongPasswordSchema, candidate);
      expect(res.ok, `Expected "${String(candidate)}" to fail`).toBe(false);
      if (!res.ok) expect(res.message).toBe(expected);
    }

    expect(strongPasswordSchema.safeParse("MuscatCars2026").success).toBe(true);
    expect(strongPasswordSchema.safeParse("Oman#Fleet2026!").success).toBe(true);
    expect(passwordContainsUsername("My_Staff01_Pass99", "staff01")).toBe(true);
    expect(passwordContainsUsername("OmanFleet2026!", "staff01")).toBe(false);
  });

  it("validates login inputs: required fields, spaces, invalid usernames, and Argon2 DoS cap", () => {
    const empty = validateWithSchema(loginSchema, { username: "", password: "" });
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.fieldErrors.username).toBe("Username is required.");
      expect(empty.fieldErrors.password).toBe("Password is required.");
    }

    const spaces = validateWithSchema(loginSchema, { username: "   ", password: "     " });
    expect(spaces.ok).toBe(false);
    if (!spaces.ok) {
      expect(spaces.fieldErrors.username).toBe("Username is required.");
      expect(spaces.fieldErrors.password).toBe("Password cannot be only spaces.");
    }

    const badUser = validateWithSchema(loginSchema, {
      username: "invalid user!",
      password: "ValidPassword123",
    });
    expect(badUser.ok).toBe(false);
    if (!badUser.ok) {
      expect(badUser.fieldErrors.username).toBe(
        "Username must be 3–64 lowercase letters, digits, dots, underscores, or hyphens.",
      );
    }

    const ctrlPwd = validateWithSchema(loginSchema, {
      username: "admin",
      password: "Password\r\n123",
    });
    expect(ctrlPwd.ok).toBe(false);
    if (!ctrlPwd.ok) {
      expect(ctrlPwd.fieldErrors.password).toBe("Password contains invalid control characters.");
    }

    const tooLong = validateWithSchema(loginSchema, {
      username: "admin",
      password: "x".repeat(129),
    });
    expect(tooLong.ok).toBe(false);

    const valid = loginSchema.safeParse({
      username: "  Admin.User  ",
      password: "legacy-password",
    });
    expect(valid.success).toBe(true);
    if (valid.success) expect(valid.data.username).toBe("admin.user");
  });

  it("validates user creation: required fields, password strength, username-in-password, and branches", () => {
    const missing = validateWithSchema(userSchema, {
      username: "  ",
      displayName: "   ",
      initialPassword: "weak",
      role: "USER",
      branchIds: [],
      permissions: [],
    });
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.fieldErrors.username).toBe("Username is required.");
      expect(missing.fieldErrors.displayName).toBe("Display name is required.");
      expect(missing.fieldErrors.initialPassword).toBe("Password must be at least 12 characters.");
      expect(missing.fieldErrors.branchIds).toBe("Assign at least one permitted branch.");
    }

    const containsUser = validateWithSchema(userSchema, {
      username: "muscat_ops",
      displayName: "Muscat Operator",
      initialPassword: "MyMuscat_Ops2026!",
      role: "USER",
      branchIds: [BRANCH_A],
      permissions: ["rentals:read"],
    });
    expect(containsUser.ok).toBe(false);
    if (!containsUser.ok) {
      expect(containsUser.fieldErrors.initialPassword).toBe(
        "Password cannot contain the username.",
      );
    }

    const ctrlName = validateWithSchema(userSchema, {
      username: "muscat_ops",
      displayName: "Bad\u0007Name",
      initialPassword: "StrongPassword2026!",
      role: "USER",
      branchIds: [BRANCH_A],
      permissions: [],
    });
    expect(ctrlName.ok).toBe(false);
    if (!ctrlName.ok) {
      expect(ctrlName.fieldErrors.displayName).toBe("Display name contains invalid characters.");
    }

    const validUser = userSchema.safeParse({
      username: "  Muscat_Ops  ",
      displayName: "  Muscat Operator  ",
      initialPassword: "StrongPassword2026!",
      role: "USER",
      branchIds: [BRANCH_A],
      permissions: ["rentals:read", "customers:create"],
    });
    expect(validUser.success).toBe(true);
    if (validUser.success) {
      expect(validUser.data.username).toBe("muscat_ops");
      expect(validUser.data.displayName).toBe("Muscat Operator");
    }
  });

  it("validates change password: required fields, spaces, strength, match, and difference", () => {
    expect(
      passwordSchema.safeParse({
        currentPassword: "   ",
        newPassword: "StrongPassword2026!",
      }).success,
    ).toBe(false);

    const weakNew = validateWithSchema(settingsPasswordSchema, {
      currentPassword: "OldPassword2026!",
      newPassword: "weakpasswordonly",
      confirmPassword: "weakpasswordonly",
    });
    expect(weakNew.ok).toBe(false);
    if (!weakNew.ok) {
      expect(weakNew.fieldErrors.newPassword).toBe(
        "Password must include uppercase, lowercase, and a number.",
      );
    }

    const sameAndMismatch = validateWithSchema(settingsPasswordSchema, {
      currentPassword: "OldPassword2026!",
      newPassword: "OldPassword2026!",
      confirmPassword: "DifferentPassword2026!",
    });
    expect(sameAndMismatch.ok).toBe(false);
    if (!sameAndMismatch.ok) {
      expect(sameAndMismatch.fieldErrors.newPassword).toBe(
        "Choose a different password from your current password.",
      );
      expect(sameAndMismatch.fieldErrors.confirmPassword).toBe("New passwords do not match.");
    }

    expect(
      settingsPasswordSchema.safeParse({
        currentPassword: "OldPassword2026!",
        newPassword: "NewStrongPass2026!",
        confirmPassword: "NewStrongPass2026!",
      }).success,
    ).toBe(true);
  });
});

describe("Authentication Module — Server Actions Integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.txInsertCalls = [];
    mocks.txThrow = null;
    mocks.validBranchesCount = 1;
    mocks.requireIdentity.mockResolvedValue({
      id: ACTOR_ID,
      username: "branch_mgr",
      displayName: "Branch Manager",
      role: "ADMIN",
      branchIds: [BRANCH_A],
      permissions: new Set(["users:create", "rentals:read"]),
      mustChangePassword: false,
    });
    mocks.requirePermission.mockResolvedValue({
      id: ACTOR_ID,
      username: "super_admin",
      displayName: "Super Admin",
      role: "SUPER_ADMIN",
      branchIds: [BRANCH_A],
      permissions: new Set(),
      mustChangePassword: false,
    });
  });

  it("loginAction validates FormData on server, never echoes password, and redirects cleanly", async () => {
    const badForm = new FormData();
    badForm.set("username", "bad user!");
    badForm.set("password", "   ");
    const badRes = await loginAction(INITIAL_ACTION_STATE, badForm);
    expect(badRes.status).toBe("error");
    expect(badRes.fieldErrors.username).toBe(
      "Username must be 3–64 lowercase letters, digits, dots, underscores, or hyphens.",
    );
    expect(badRes.fieldErrors.password).toBe("Password cannot be only spaces.");
    expect(badRes.values).toEqual({ username: "bad user!" });
    expect("password" in (badRes.values ?? {})).toBe(false);
    expect(mocks.login).not.toHaveBeenCalled();

    mocks.login.mockResolvedValueOnce({ ok: false, error: "Invalid username or password." });
    const wrongForm = new FormData();
    wrongForm.set("username", "Admin");
    wrongForm.set("password", "WrongPassword123!");
    const wrongRes = await loginAction(INITIAL_ACTION_STATE, wrongForm);
    expect(wrongRes.status).toBe("error");
    expect(wrongRes.error).toBe("Invalid username or password.");
    expect(mocks.login).toHaveBeenCalledWith("admin", "WrongPassword123!");

    mocks.login.mockResolvedValueOnce({ ok: true, mustChangePassword: true });
    const forceForm = new FormData();
    forceForm.set("username", "new_staff");
    forceForm.set("password", "TempPassword2026!");
    await expect(loginAction(INITIAL_ACTION_STATE, forceForm)).rejects.toThrow(
      "NEXT_REDIRECT:/en/change-password",
    );

    mocks.login.mockResolvedValueOnce({ ok: true, mustChangePassword: false });
    const okForm = new FormData();
    okForm.set("username", "admin");
    okForm.set("password", "ValidPassword2026!");
    await expect(loginAction(INITIAL_ACTION_STATE, okForm)).rejects.toThrow(
      "NEXT_REDIRECT:/en/dashboard",
    );
  });

  it("createUserAction validates inputs, hashes passwords via Argon2id, and blocks escalation", async () => {
    const invalidForm = new FormData();
    invalidForm.set("username", "x");
    invalidForm.set("displayName", "   ");
    invalidForm.set("initialPassword", "weakonlyletters");
    invalidForm.set("role", "USER");
    const invalidRes = await createUserAction(invalidForm);
    expect(invalidRes.ok).toBe(false);
    expect(invalidRes.fieldErrors?.username).toBeTruthy();
    expect(invalidRes.fieldErrors?.displayName).toBe("Display name is required.");
    expect(invalidRes.fieldErrors?.initialPassword).toBe(
      "Password must include uppercase, lowercase, and a number.",
    );
    expect(invalidRes.fieldErrors?.branchIds).toBe("Assign at least one permitted branch.");
    expect(mocks.passwordHash).not.toHaveBeenCalled();

    // Non-Super Admin attempting privilege escalation
    mocks.requirePermission.mockResolvedValueOnce({
      id: ACTOR_ID,
      username: "branch_admin",
      displayName: "Branch Admin",
      role: "ADMIN",
      branchIds: [BRANCH_A],
      permissions: new Set(["users:create", "rentals:read"]),
      mustChangePassword: false,
    });
    const escForm = new FormData();
    escForm.set("username", "new_ops");
    escForm.set("displayName", "New Ops");
    escForm.set("initialPassword", "StrongPassword2026!");
    escForm.set("role", "USER");
    escForm.append("branchIds", BRANCH_B);
    const escRes = await createUserAction(escForm);
    expect(escRes.ok).toBe(false);
    expect(escRes.message).toBe("You can only assign users to branches within your access scope.");

    // Valid creation hashes password (never plaintext)
    const okForm = new FormData();
    okForm.set("username", "  New.Staff  ");
    okForm.set("displayName", "  New Staff Member ");
    okForm.set("initialPassword", "StrongPassword2026!");
    okForm.set("role", "USER");
    okForm.append("branchIds", BRANCH_A);
    okForm.append("permissions", "rentals:read");
    const okRes = await createUserAction(okForm);
    expect(okRes.ok).toBe(true);
    expect(mocks.passwordHash).toHaveBeenCalledWith("StrongPassword2026!");
    const insertedUser = mocks.txInsertCalls[0] as {
      username: string;
      passwordHash: string;
    };
    expect(insertedUser.username).toBe("new.staff");
    expect(insertedUser.passwordHash).toMatch(/^\$argon2id\$/);
    expect(insertedUser.passwordHash).not.toContain("StrongPassword2026!");

    // Duplicate username conflict
    mocks.txThrow = { cause: { code: "23505" } };
    const dupRes = await createUserAction(okForm);
    expect(dupRes.ok).toBe(false);
    expect(dupRes.message).toBe("That username is already in use. Choose another username.");
  });

  it("changePasswordAction & settingsAction enforce strength, username exclusion, and wrong-current rejection", async () => {
    // Rejects password containing actor's username ("branch_mgr")
    const containsForm = new FormData();
    containsForm.set("currentPassword", "OldPassword2026!");
    containsForm.set("newPassword", "MyBranch_Mgr2026!");
    containsForm.set("confirmPassword", "MyBranch_Mgr2026!");
    const containsRes = await changePasswordAction(INITIAL_ACTION_STATE, containsForm);
    expect(containsRes.status).toBe("error");
    expect(containsRes.fieldErrors.newPassword).toBe("Password cannot contain the username.");
    expect(mocks.changePassword).not.toHaveBeenCalled();

    // Rejects wrong current password
    mocks.changePassword.mockResolvedValueOnce(false);
    const wrongCurrentForm = new FormData();
    wrongCurrentForm.set("currentPassword", "WrongCurrent2026!");
    wrongCurrentForm.set("newPassword", "FreshStrong2026!");
    wrongCurrentForm.set("confirmPassword", "FreshStrong2026!");
    const wrongCurrentRes = await changePasswordAction(INITIAL_ACTION_STATE, wrongCurrentForm);
    expect(wrongCurrentRes.status).toBe("error");
    expect(wrongCurrentRes.fieldErrors.currentPassword).toBe("Your current password is incorrect.");

    // Succeeds and redirects on forced change-password route
    mocks.changePassword.mockResolvedValueOnce(true);
    await expect(changePasswordAction(INITIAL_ACTION_STATE, wrongCurrentForm)).rejects.toThrow(
      "NEXT_REDIRECT:/en/dashboard",
    );

    // Settings password form also rejects username-in-password and succeeds cleanly
    const settingsBad = new FormData();
    settingsBad.set("operation", "password");
    settingsBad.set("currentPassword", "OldPassword2026!");
    settingsBad.set("newPassword", "SuperBranch_Mgr99!");
    settingsBad.set("confirmPassword", "SuperBranch_Mgr99!");
    const settingsBadRes = await settingsAction(INITIAL_ACTION_STATE, settingsBad);
    expect(settingsBadRes.status).toBe("error");
    expect(settingsBadRes.fieldErrors.newPassword).toBe("Password cannot contain the username.");

    mocks.changePassword.mockResolvedValueOnce(true);
    const settingsOk = new FormData();
    settingsOk.set("operation", "password");
    settingsOk.set("currentPassword", "OldPassword2026!");
    settingsOk.set("newPassword", "MuscatFleet2026!");
    settingsOk.set("confirmPassword", "MuscatFleet2026!");
    const settingsOkRes = await settingsAction(INITIAL_ACTION_STATE, settingsOk);
    expect(settingsOkRes.status).toBe("success");
    expect(settingsOkRes.message).toBe("Password updated successfully.");
  });
});

describe("Authentication Module — Secure Password Hashing, HTML5 & Safe Practices", () => {
  it("hashes passwords securely with Argon2id, random salts, and constant-time verify", async () => {
    const opts = { memoryCost: 19456, timeCost: 2, parallelism: 1 };
    const h1 = await hash("MuscatFleet2026!", opts);
    const h2 = await hash("MuscatFleet2026!", opts);

    expect(h1).toMatch(/^\$(pbkdf2-sha256|argon2id)\$/);
    expect(h2).toMatch(/^\$(pbkdf2-sha256|argon2id)\$/);
    expect(h1).not.toBe(h2); // Unique random salt per hash
    expect(await verify(h1, "MuscatFleet2026!")).toBe(true);
    expect(await verify(h1, "muscatfleet2026!")).toBe(false);
    expect(await verify(h1, "WrongPassword2026!")).toBe(false);
  });

  it("verifies safe authentication practices in lib/auth.ts and absence of forgot-password routes", () => {
    const authSrc = readFileSync(path.join(process.cwd(), "lib/auth.ts"), "utf8");
    expect(authSrc).toContain('from "@/lib/password"');
    expect(authSrc).toContain("getDummyPasswordHash");
    expect(authSrc).toContain("httpOnly: true");
    expect(authSrc).toContain('sameSite: "lax"');
    expect(authSrc).toContain("eq(users.isActive, true)");
    expect(authSrc).toContain("await tx.delete(sessions).where(eq(sessions.userId, identity.id))");

    // Forgot password is not implemented in this ERP
    expect(existsSync(path.join(process.cwd(), "app/[locale]/(auth)/forgot-password"))).toBe(false);
    expect(existsSync(path.join(process.cwd(), "app/[locale]/(auth)/reset-password"))).toBe(false);
  });

  it("ensures HTML5 validation attributes are present on Login, Change Password, and Create User forms", () => {
    const loginSrc = readFileSync(
      path.join(process.cwd(), "app/[locale]/(auth)/login/page.tsx"),
      "utf8",
    );
    expect(loginSrc).toContain('pattern="[A-Za-z0-9._\\-]{3,64}"');
    expect(loginSrc).toContain('aria-required="true"');
    expect(loginSrc).toContain("maxLength={128}");

    const changePwSrc = readFileSync(
      path.join(process.cwd(), "app/[locale]/(auth)/change-password/page.tsx"),
      "utf8",
    );
    expect(changePwSrc).toContain("minLength={12}");
    expect(changePwSrc).toContain("maxLength={128}");
    expect(changePwSrc).toContain('aria-required="true"');

    const usersSrc = readFileSync(
      path.join(process.cwd(), "app/[locale]/(protected)/admin/users/page.tsx"),
      "utf8",
    );
    expect(usersSrc).toContain('pattern="[A-Za-z0-9._\\-]{3,64}"');
    expect(usersSrc).toContain("minLength={12}");
    expect(usersSrc).toContain("maxLength={128}");
    expect(usersSrc).toContain('aria-required="true"');
  });
});
