import { beforeEach, describe, expect, it, vi } from "vitest";
import { sessions } from "@/db/schema";
import { canManageUserTarget, validateUserAssignment } from "@/features/admin/users";
import type { Identity } from "@/lib/auth";

const fixture = vi.hoisted(() => ({
  actor: null as Identity | null,
  reads: [] as unknown[][],
  writes: [] as { op: string; table: unknown; value?: unknown }[],
  selectCalls: 0,
  txCalls: 0,
  r2Put: vi.fn(),
  r2Get: vi.fn(),
  revalidatePath: vi.fn(),
  requireIdentityLocale: "" as string | undefined,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: fixture.revalidatePath }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/lib/env", () => ({
  env: {
    DATABASE_URL: "postgresql://user:pass@localhost:5432/db",
    SESSION_SECRET: "a-very-long-32-plus-character-session-secret",
    R2_ACCOUNT_ID: "acct",
    R2_ACCESS_KEY_ID: "ak",
    R2_SECRET_ACCESS_KEY: "sk",
    R2_BUCKET: "bucket",
  },
}));
vi.mock("@aws-sdk/client-s3", () => ({
  S3Client: class {
    send = vi.fn(async () => ({ Body: null }));
  },
  PutObjectCommand: class {
    constructor(public input: unknown) {}
  },
  GetObjectCommand: class {
    constructor(public input: unknown) {}
  },
}));
vi.mock("@/lib/auth", () => {
  const can = (actor: Identity, module: string, action: string, branchId?: string) =>
    actor.role === "SUPER_ADMIN" ||
    ((!branchId || actor.branchIds.includes(branchId)) &&
      actor.permissions.has(`${module}:${action}`));
  const requireIdentity = async (options?: { locale?: string }) => {
    fixture.requireIdentityLocale = options?.locale;
    if (!fixture.actor)
      throw new Error(`NEXT_REDIRECT:/${options?.locale === "ar" ? "ar" : "en"}/login`);
    if (fixture.actor.mustChangePassword)
      throw new Error(`NEXT_REDIRECT:/${options?.locale === "ar" ? "ar" : "en"}/change-password`);
    return fixture.actor;
  };
  return {
    can,
    getIdentity: async () => fixture.actor,
    requireIdentity,
    requirePermission: async (module: string, action: string, branchId?: string) => {
      if (!fixture.actor) throw new Error("UNAUTHORIZED");
      if (fixture.actor.mustChangePassword) throw new Error("PASSWORD_CHANGE_REQUIRED");
      if (!can(fixture.actor, module, action, branchId)) throw new Error("FORBIDDEN");
      return fixture.actor;
    },
    requirePagePermission: async (locale: string, module: string, action: string) => {
      const actor = await requireIdentity({ locale });
      if (!can(actor, module, action)) throw new Error(`NEXT_REDIRECT:/${locale}/forbidden`);
      return actor;
    },
    passwordHash: async (pw: string) => `hash:${pw}`,
    audit: async (...args: unknown[]) => {
      fixture.writes.push({ op: "audit", table: "auditLogs", value: args });
    },
  };
});
vi.mock("@/db/client", () => {
  const select = () => {
    fixture.selectCalls += 1;
    const rows = fixture.reads.shift() ?? [];
    const q = {
      from: () => q,
      innerJoin: () => q,
      leftJoin: () => q,
      where: () => q,
      orderBy: () => q,
      groupBy: () => q,
      limit: () => q,
      offset: () => Promise.resolve(rows),
      for: () => Promise.resolve(rows),
      // biome-ignore lint/suspicious/noThenProperty: awaitable Drizzle query mock
      then: (resolve: (v: unknown) => unknown) => Promise.resolve(rows).then(resolve),
    };
    return q;
  };
  const insert = (table: unknown) => ({
    values: (value: unknown) => {
      const execute = async () => {
        fixture.writes.push({ op: "insert", table, value });
        return [{ id: `ins-${fixture.writes.length}` }];
      };
      return {
        returning: execute,
        // biome-ignore lint/suspicious/noThenProperty: awaitable Drizzle insert mock
        then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
          execute().then(resolve, reject),
      };
    },
  });
  const update = (table: unknown) => ({
    set: (value: unknown) => ({
      where: () => {
        const execute = async () => {
          fixture.writes.push({ op: "update", table, value });
          return [{ id: `upd-${fixture.writes.length}` }];
        };
        return {
          returning: execute,
          // biome-ignore lint/suspicious/noThenProperty: awaitable Drizzle update mock
          then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
            execute().then(resolve, reject),
        };
      },
    }),
  });
  const del = (table: unknown) => ({
    where: async () => {
      fixture.writes.push({ op: "delete", table });
    },
  });
  const tx = { select, insert, update, delete: del };
  return {
    db: {
      ...tx,
      transaction: async (cb: (t: typeof tx) => Promise<unknown>) => {
        fixture.txCalls += 1;
        return cb(tx);
      },
    },
  };
});

import {
  deactivateBranchAction,
  deleteBranchAction,
  setUserActiveAction,
  updateUserAction,
} from "@/app/[locale]/(protected)/admin/actions";
import BranchesPage from "@/app/[locale]/(protected)/admin/branches/page";
import UsersPage from "@/app/[locale]/(protected)/admin/users/page";
import { getCustomerDetailsAction } from "@/app/[locale]/(protected)/customers/actions";
import Dashboard from "@/app/[locale]/(protected)/dashboard/page";
import DocumentPage from "@/app/[locale]/(protected)/documents/[kind]/[id]/page";
import { getVehicleDetailsAction } from "@/app/[locale]/(protected)/fleet/actions";
import NewVehiclePage from "@/app/[locale]/(protected)/fleet/new/page";
import { GET as customerDocumentGet } from "@/app/api/customer-documents/[id]/route";
import { GET as vehicleImageGet } from "@/app/api/vehicle-images/[id]/route";
import { getPrivateCustomerDocument, putPrivateCustomerDocument } from "@/lib/r2";
import nextConfig from "@/next.config";

const BRANCH_A = "00000000-0000-4000-8000-000000000101";
const BRANCH_B = "00000000-0000-4000-8000-000000000102";
const ACTOR_ID = "00000000-0000-4000-8000-000000000201";
const TARGET_ID = "00000000-0000-4000-8000-000000000202";
const RECORD_ID = "00000000-0000-4000-8000-000000000301";

const superAdmin: Identity = {
  id: ACTOR_ID,
  username: "owner",
  displayName: "Owner",
  role: "SUPER_ADMIN",
  branchIds: [],
  permissions: new Set(),
  mustChangePassword: false,
};

const userWithUserMgmt: Identity = {
  id: ACTOR_ID,
  username: "hr_staff",
  displayName: "HR Staff",
  role: "USER",
  branchIds: [BRANCH_A],
  permissions: new Set(["users:read", "users:create", "users:update", "users:delete"]),
  mustChangePassword: false,
};

const branchAdmin: Identity = {
  id: ACTOR_ID,
  username: "branch_mgr",
  displayName: "Branch Manager",
  role: "ADMIN",
  branchIds: [BRANCH_A],
  permissions: new Set([
    "users:read",
    "users:update",
    "users:delete",
    "fleet:read",
    "customers:read",
  ]),
  mustChangePassword: false,
};

const dashboardOnlyUser: Identity = {
  id: ACTOR_ID,
  username: "dash_viewer",
  displayName: "Dashboard Viewer",
  role: "USER",
  branchIds: [],
  permissions: new Set(["dashboard:read", "branches:read", "fleet:create", "users:read"]),
  mustChangePassword: false,
};

beforeEach(() => {
  fixture.actor = null;
  fixture.reads = [];
  fixture.writes = [];
  fixture.selectCalls = 0;
  fixture.txCalls = 0;
  fixture.r2Put.mockReset();
  fixture.r2Get.mockReset();
  fixture.revalidatePath.mockReset();
  fixture.requireIdentityLocale = undefined;
});

describe("Security Audit — Role Hierarchy, Privilege Escalation & Admin Concurrency", () => {
  it("prevents USER with user-management permissions from editing or deactivating ADMIN or SUPER_ADMIN", async () => {
    expect(
      canManageUserTarget(userWithUserMgmt, {
        id: TARGET_ID,
        role: "ADMIN",
        branchIds: [BRANCH_A],
      }),
    ).toBe(false);
    expect(
      canManageUserTarget(userWithUserMgmt, {
        id: TARGET_ID,
        role: "SUPER_ADMIN",
        branchIds: [BRANCH_A],
      }),
    ).toBe(false);
    expect(
      canManageUserTarget(userWithUserMgmt, {
        id: TARGET_ID,
        role: "USER",
        branchIds: [BRANCH_A],
      }),
    ).toBe(true);
    expect(
      validateUserAssignment(userWithUserMgmt, {
        role: "ADMIN",
        branchIds: [BRANCH_A],
      }).ok,
    ).toBe(false);

    // Server Action: USER cannot edit ADMIN in the same branch
    fixture.actor = userWithUserMgmt;
    fixture.reads = [
      [{ id: TARGET_ID, displayName: "Branch Admin" }],
      [{ name: "ADMIN" }],
      [{ branchId: BRANCH_A }],
    ];
    const fd = new FormData();
    fd.set("displayName", "Demoted");
    fd.set("role", "USER");
    fd.append("branchIds", BRANCH_A);
    const editRes = await updateUserAction(TARGET_ID, fd);
    expect(editRes.ok).toBe(false);
    expect(editRes.message).toBe("You do not have permission to edit this user.");
    expect(fixture.writes).toHaveLength(0);

    // Server Action: USER cannot deactivate ADMIN in the same branch
    fixture.reads = [
      [{ id: TARGET_ID, isActive: true }],
      [{ name: "ADMIN" }],
      [{ branchId: BRANCH_A }],
    ];
    const deactRes = await setUserActiveAction(TARGET_ID, false);
    expect(deactRes.ok).toBe(false);
    expect(deactRes.message).toBe("You do not have permission to change this user's status.");
    expect(fixture.writes).toHaveLength(0);
  });

  it("revokes target user active sessions when privileges are downgraded or revoked", async () => {
    fixture.actor = branchAdmin;
    fixture.reads = [
      [{ id: TARGET_ID, displayName: "Staff" }], // existingUser (FOR UPDATE)
      [{ name: "USER" }], // currentRole
      [{ branchId: BRANCH_A }], // currentBranches
      [{ id: BRANCH_A }], // validBranches
      [{ id: "role-user" }], // newRole
      [{ module: "fleet", action: "read" }], // existingPerms (fleet:read will be removed)
    ];
    const fd = new FormData();
    fd.set("displayName", "Staff Restricted");
    fd.set("role", "USER");
    fd.append("branchIds", BRANCH_A);
    const res = await updateUserAction(TARGET_ID, fd);
    expect(res.ok).toBe(true);
    expect(fixture.writes.some((w) => w.op === "delete" && w.table === sessions)).toBe(true);
  });

  it("executes branch deactivation & deletion inside transactions and blocks removing the last active branch", async () => {
    fixture.actor = branchAdmin;
    await expect(deactivateBranchAction(BRANCH_A)).rejects.toThrow("FORBIDDEN");
    await expect(deleteBranchAction(BRANCH_A)).rejects.toThrow("FORBIDDEN");

    fixture.actor = superAdmin;
    fixture.reads = [[{ id: BRANCH_A, isActive: true }], [{ count: 1 }]];
    const lastDeact = await deactivateBranchAction(BRANCH_A);
    expect(lastDeact.ok).toBe(false);
    expect(lastDeact.message).toBe("The system must retain at least one active branch.");
    expect(fixture.txCalls).toBe(1);

    fixture.reads = [
      [{ id: BRANCH_A, isActive: true }],
      [{ count: 1 }],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
    ];
    const lastDel = await deleteBranchAction(BRANCH_A);
    expect(lastDel.ok).toBe(false);
    expect(lastDel.message).toBe("The system must retain at least one active branch.");
    expect(fixture.txCalls).toBe(2);
  });
});

describe("Security Audit — Cross-Feature Authorization & PII / Financial Isolation", () => {
  it("strips internal R2 objectKey and hides customer booking PII in getVehicleDetailsAction when actor lacks rentals:read", async () => {
    fixture.actor = branchAdmin; // has fleet:read, NO rentals:read
    fixture.reads = [
      [
        {
          id: RECORD_ID,
          brandId: RECORD_ID,
          modelId: RECORD_ID,
          branchId: BRANCH_A,
          number: "V-1",
          registration: "OMN-1",
          odometer: 1000,
          status: "AVAILABLE",
        },
      ],
      [], // pricing
      [], // brands
      [], // models
      [], // branches
      [{ id: "img-1", contentType: "image/png", sizeBytes: 1200 }], // primaryImages
    ];
    const details = await getVehicleDetailsAction(RECORD_ID);
    expect(details.activeBooking).toBeNull();
    expect(details.primaryImage).toEqual({
      id: "img-1",
      contentType: "image/png",
      sizeBytes: 1200,
    });
    expect("objectKey" in (details.primaryImage ?? {})).toBe(false);
    // Only 6 queries ran (activeBookings query was skipped completely)
    expect(fixture.selectCalls).toBe(6);
  });

  it("hides activeRentals and financial balance in getCustomerDetailsAction when actor lacks rentals:read and finance:read", async () => {
    fixture.actor = branchAdmin; // has customers:read, NO rentals:read, NO finance:read
    fixture.reads = [
      [{ id: RECORD_ID, name: "Ali", mobile: "+96891234567" }], // customer
      [], // documents
      [], // blacklist
    ];
    const details = await getCustomerDetailsAction(RECORD_ID);
    expect(details.activeRentals).toEqual([]);
    expect(details.balance).toBe(0);
    // Only 3 queries ran (rentals and ledgerSum queries were skipped completely)
    expect(fixture.selectCalls).toBe(3);
  });

  it("gates Dashboard KPI queries on module permissions and handles empty branchIds safely across protected pages", async () => {
    fixture.actor = dashboardOnlyUser; // ONLY dashboard:read, branches:read, fleet:create, users:read; branchIds: []
    fixture.reads = [
      [], // permittedBranches
      [], // branchRows
    ];
    const dashEl = await Dashboard({
      params: Promise.resolve({ locale: "en" }),
      searchParams: Promise.resolve({}),
    });
    expect(dashEl).toBeTruthy();
    // Only 2 branch queries ran — zero fleet, rental, customer, or finance queries executed!
    expect(fixture.selectCalls).toBe(2);

    // BranchesPage, NewVehiclePage, and UsersPage handle empty branchIds & wildcards safely
    fixture.reads = [[]];
    expect(await BranchesPage({ params: Promise.resolve({ locale: "en" }) })).toBeTruthy();

    fixture.reads = [[], []];
    expect(await NewVehiclePage({ params: Promise.resolve({ locale: "en" }) })).toBeTruthy();

    fixture.reads = [[], [{ count: 0 }], []];
    expect(
      await UsersPage({
        params: Promise.resolve({ locale: "en" }),
        searchParams: Promise.resolve({ q: "%_admin", page: "99999999" }),
      }),
    ).toBeTruthy();
  });
});

describe("Security Audit — File Storage Traversal, Sensitive Document APIs & Security Headers", () => {
  it("blocks path traversal and malformed keys in private R2 storage helpers", async () => {
    const file = new File([new Uint8Array([1, 2, 3])], "a.png", { type: "image/png" });
    for (const badKey of [
      "",
      "../secrets.env",
      "customers/../../etc/passwd",
      "/leading-slash.png",
      "customers\\windows.png",
      "customers/bad\u0000key.png",
      "customers/has space.png",
    ]) {
      await expect(putPrivateCustomerDocument(badKey, file)).rejects.toThrow(
        "Invalid storage object key.",
      );
      await expect(getPrivateCustomerDocument(badKey)).rejects.toThrow(
        "Invalid storage object key.",
      );
    }
  });

  it("enforces auth, mustChangePassword, permissions, branch scope, and MIME checks on customer-documents and vehicle-images APIs", async () => {
    // Unauthenticated -> 401
    fixture.actor = null;
    expect(
      (
        await customerDocumentGet(new Request("http://localhost"), {
          params: Promise.resolve({ id: RECORD_ID }),
        })
      ).status,
    ).toBe(401);
    expect(
      (
        await vehicleImageGet(new Request("http://localhost"), {
          params: Promise.resolve({ id: RECORD_ID }),
        })
      ).status,
    ).toBe(401);

    // mustChangePassword -> 403
    fixture.actor = { ...branchAdmin, mustChangePassword: true };
    expect(
      (
        await customerDocumentGet(new Request("http://localhost"), {
          params: Promise.resolve({ id: RECORD_ID }),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await vehicleImageGet(new Request("http://localhost"), {
          params: Promise.resolve({ id: RECORD_ID }),
        })
      ).status,
    ).toBe(403);

    // Cross-branch vehicle image -> 403
    fixture.actor = branchAdmin;
    fixture.reads = [
      [{ objectKey: "vehicles/v1/a.png", contentType: "image/png", branchId: BRANCH_B }],
    ];
    expect(
      (
        await vehicleImageGet(new Request("http://localhost"), {
          params: Promise.resolve({ id: RECORD_ID }),
        })
      ).status,
    ).toBe(403);

    // Disallowed MIME on customer document -> 415
    fixture.reads = [
      [{ id: RECORD_ID, objectKey: "customers/c1/a.svg", contentType: "image/svg+xml" }],
    ];
    expect(
      (
        await customerDocumentGet(new Request("http://localhost"), {
          params: Promise.resolve({ id: RECORD_ID }),
        })
      ).status,
    ).toBe(415);

    // Arabic DocumentPage passes locale to requireIdentity for proper localized redirect
    fixture.actor = null;
    await expect(
      DocumentPage({
        params: Promise.resolve({ locale: "ar", kind: "invoice", id: RECORD_ID }),
      }),
    ).rejects.toThrow("NEXT_REDIRECT:/ar/login");
    expect(fixture.requireIdentityLocale).toBe("ar");
  });

  it("configures defensive HTTP security headers in next.config.ts", async () => {
    const rules = await nextConfig.headers?.();
    const headers = rules?.[0]?.headers ?? [];
    const byKey = new Map(headers.map((h) => [h.key, h.value]));
    expect(nextConfig.poweredByHeader).toBe(false);
    expect(byKey.get("X-Frame-Options")).toBe("DENY");
    expect(byKey.get("X-Content-Type-Options")).toBe("nosniff");
    expect(byKey.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(byKey.get("Cross-Origin-Opener-Policy")).toBe("same-origin");
    expect(byKey.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(byKey.get("Content-Security-Policy")).toContain("object-src 'none'");
    expect(byKey.get("Content-Security-Policy")).toContain("form-action 'self'");
  });
});
