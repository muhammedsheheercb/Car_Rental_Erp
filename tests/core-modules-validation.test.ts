import { beforeEach, describe, expect, it, vi } from "vitest";
import { branchCreateSchema, userSchema, userUpdateSchema } from "@/features/admin/schemas";
import {
  blacklistCreateSchema,
  blacklistUpdateSchema,
  customerDocumentUploadSchema,
  customerSchema,
} from "@/features/customers/schemas";
import { brandSchema, vehicleImageUploadSchema, vehicleSchema } from "@/features/fleet/schemas";
import type { Identity } from "@/lib/auth";
import { validateEvidencePhoto } from "@/lib/image-file";
import { MAX_MONEY_BAISA, omanTodayIso } from "@/lib/validation-primitives";

const fixture = vi.hoisted(() => ({
  actor: null as Identity | null,
  reads: [] as unknown[][],
  insertErrors: [] as (Error | null)[],
  updateErrors: [] as (Error | null)[],
  writes: [] as { op: string; table: unknown; value?: unknown }[],
  r2Put: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidatePath: fixture.revalidatePath,
}));
vi.mock("@/lib/r2", () => ({
  putPrivateCustomerDocument: fixture.r2Put,
}));
vi.mock("@/lib/auth", () => {
  const can = (actor: Identity, module: string, action: string, branchId?: string) =>
    actor.role === "SUPER_ADMIN" ||
    ((!branchId || actor.branchIds.includes(branchId)) &&
      actor.permissions.has(`${module}:${action}`));
  return {
    can,
    requireIdentity: async () => {
      if (!fixture.actor) throw new Error("UNAUTHORIZED");
      return fixture.actor;
    },
    requirePermission: async (module: string, action: string, branchId?: string) => {
      if (!fixture.actor) throw new Error("UNAUTHORIZED");
      if (!can(fixture.actor, module, action, branchId)) throw new Error("FORBIDDEN");
      return fixture.actor;
    },
    passwordHash: async (plain: string) => `hashed:${plain}`,
    audit: async (...args: unknown[]) => {
      fixture.writes.push({ op: "audit", table: "auditLogs", value: args });
    },
  };
});
vi.mock("@/db/client", () => {
  const nextRead = () => fixture.reads.shift() ?? [];
  const select = () => {
    const rows = nextRead();
    const q = {
      from: () => q,
      innerJoin: () => q,
      leftJoin: () => q,
      where: () => q,
      orderBy: () => q,
      limit: () => q,
      for: () => Promise.resolve(rows),
      // biome-ignore lint/suspicious/noThenProperty: awaitable Drizzle query mock
      then: (resolve: (value: unknown) => unknown) => Promise.resolve(rows).then(resolve),
    };
    return q;
  };
  const insert = (table: unknown) => ({
    values: (value: unknown) => {
      const execute = async () => {
        const err = fixture.insertErrors.shift();
        if (err) throw err;
        fixture.writes.push({ op: "insert", table, value });
        const first = Array.isArray(value) ? value[0] : value;
        return [
          {
            id: "00000000-0000-4000-8000-000000000999",
            ...(typeof first === "object" && first ? first : {}),
          },
        ];
      };
      return {
        returning: execute,
        onConflictDoUpdate: async () => {
          await execute();
        },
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
          const err = fixture.updateErrors.shift();
          if (err) throw err;
          fixture.writes.push({ op: "update", table, value });
          return [
            {
              id: "00000000-0000-4000-8000-000000000888",
              ...(typeof value === "object" && value ? value : {}),
            },
          ];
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
    where: () => {
      fixture.writes.push({ op: "delete", table });
      return Promise.resolve([]);
    },
  });
  const tx = { select, insert, update, delete: del };
  return {
    db: {
      ...tx,
      transaction: async (cb: (t: typeof tx) => Promise<unknown>) => cb(tx),
    },
  };
});

import {
  createBranchAction,
  createUserAction,
  deactivateBranchAction,
  deleteBranchAction,
  updateBranchAction,
  updateUserAction,
} from "@/app/[locale]/(protected)/admin/actions";
import {
  getCustomerDetailsAction,
  saveCustomerAction,
  uploadCustomerDocumentAction,
} from "@/app/[locale]/(protected)/customers/actions";
import {
  createBrandAction,
  createVehicleAction,
  deleteBrandAction,
  getVehicleDetailsAction,
  updateBrandAction,
  updateVehicleAction,
  uploadVehicleImageAction,
} from "@/app/[locale]/(protected)/fleet/actions";

const BRANCH_A = "00000000-0000-4000-8000-000000000101";
const BRANCH_B = "00000000-0000-4000-8000-000000000102";
const BRAND_ID = "00000000-0000-4000-8000-000000000201";
const MODEL_ID = "00000000-0000-4000-8000-000000000202";
const VEHICLE_ID = "00000000-0000-4000-8000-000000000301";
const CUSTOMER_ID = "00000000-0000-4000-8000-000000000401";
const ACTOR_ID = "00000000-0000-4000-8000-000000000501";
const TARGET_USER_ID = "00000000-0000-4000-8000-000000000502";

const superAdmin: Identity = {
  id: ACTOR_ID,
  username: "super_admin",
  displayName: "Super Admin",
  role: "SUPER_ADMIN",
  branchIds: [],
  permissions: new Set(),
  mustChangePassword: false,
};

const branchAAdmin: Identity = {
  id: ACTOR_ID,
  username: "branch_admin",
  displayName: "Branch A Admin",
  role: "ADMIN",
  branchIds: [BRANCH_A],
  permissions: new Set([
    "branches:create",
    "branches:update",
    "branches:delete",
    "users:create",
    "users:update",
    "fleet:create",
    "fleet:read",
    "fleet:update",
    "fleet:delete",
    "customers:create",
    "customers:read",
    "customers:update",
  ]),
  mustChangePassword: false,
};

const branchAStaffNoOverride: Identity = {
  id: ACTOR_ID,
  username: "branch_staff",
  displayName: "Branch A Staff",
  role: "USER",
  branchIds: [BRANCH_A],
  permissions: new Set(["fleet:create", "fleet:read", "fleet:update", "customers:read"]),
  mustChangePassword: false,
};

const makePngFile = (name = "doc.png") =>
  new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13])], name, {
    type: "image/png",
  });

const makeJpegFile = (name = "photo.jpg") =>
  new File([new Uint8Array([255, 216, 255, 224, 0, 16, 74, 70])], name, {
    type: "image/jpeg",
  });

const makeWebpFile = (name = "photo.webp") =>
  new File([new Uint8Array([82, 73, 70, 70, 36, 0, 0, 0, 87, 69, 66, 80, 86, 80, 56, 32])], name, {
    type: "image/webp",
  });

const dbUniqueError = (constraint: string) =>
  Object.assign(new Error("duplicate key value violates unique constraint"), {
    name: "DrizzleQueryError",
    cause: { code: "23505", constraint },
  });

const validVehicleInput = (overrides: Record<string, unknown> = {}) => ({
  vehicleNumber: " vh-501 ",
  brandId: BRAND_ID,
  modelId: MODEL_ID,
  branchId: BRANCH_A,
  year: Number(omanTodayIso().slice(0, 4)),
  cylinderCount: 4,
  color: "Pearl White",
  registrationNumber: " a  44556 ",
  fuelType: "PETROL",
  capacity: "2.5L",
  gearbox: "AUTOMATIC",
  seatCount: 5,
  engineNumber: " eng-778899 ",
  chassisNumber: " jt2bf22k1w0123456 ",
  purchaseDate: "2024-06-15",
  currentOdometerKm: 12000,
  insuranceCompany: "Dhofar Insurance",
  insuranceNumber: "POL-5501",
  insuranceValidUntil: "2028-06-15",
  lastEngineServiceKm: 10000,
  lastGearOilChangeKm: 5000,
  mulkiyaExpiryDate: "2028-06-15",
  mulkiyaIssuingDetail: "ROP Muscat",
  engineServiceIntervalKm: 10000,
  gearOilIntervalKm: 40000,
  daily: {
    listRentBaisa: 20000,
    minimumRentBaisa: 16000,
    includedKm: 250,
    excessKmChargeBaisa: 100,
  },
  weekly: {
    listRentBaisa: 120000,
    minimumRentBaisa: 100000,
    includedKm: 1500,
    excessKmChargeBaisa: 100,
  },
  monthly: {
    listRentBaisa: 420000,
    minimumRentBaisa: 380000,
    includedKm: 5000,
    excessKmChargeBaisa: 100,
  },
  lateFeeBaisa: 2500,
  ...overrides,
});

const validCustomerInput = (overrides: Record<string, unknown> = {}) => ({
  name: "  Ahmed Al-Balushi  ",
  mobile: "92345678",
  email: "ahmed@example.om",
  address: "Building 12\nAl Mouj, Muscat",
  remarks: "Preferred sedan customer",
  civilIdNumber: " 12345678 ",
  civilIdExpiry: "2029-05-01",
  passportNumber: " P998877 ",
  passportExpiry: "2029-05-01",
  visaNumber: " V445566 ",
  visaExpiry: "2029-05-01",
  drivingLicenceNumber: " dl-889900 ",
  drivingLicenceExpiry: "2029-05-01",
  sponsorDetails: "Al-Watan Logistics LLC",
  ...overrides,
});

const toFormData = (entries: Record<string, string | string[]>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) {
    if (Array.isArray(v)) {
      for (const item of v) fd.append(k, item);
    } else {
      fd.set(k, v);
    }
  }
  return fd;
};

beforeEach(() => {
  fixture.actor = null;
  fixture.reads = [];
  fixture.insertErrors = [];
  fixture.updateErrors = [];
  fixture.writes = [];
  fixture.r2Put.mockReset();
  fixture.revalidatePath.mockReset();
});

describe("1. Branch Management validation & server permissions", () => {
  it("validates required fields, whitespace, length limits, and control characters", () => {
    expect(branchCreateSchema.safeParse({ name: "   ", location: "Muscat" }).success).toBe(false);
    expect(branchCreateSchema.safeParse({ name: "Airport", location: "  " }).success).toBe(false);
    expect(
      branchCreateSchema.safeParse({ name: "A".repeat(121), location: "Muscat" }).success,
    ).toBe(false);
    const ctrlName = branchCreateSchema.safeParse({ name: "Muscat\u0007HQ", location: "Ruwi" });
    expect(ctrlName.success).toBe(false);
    if (!ctrlName.success) {
      expect(ctrlName.error.issues[0]?.message).toBe("Branch name contains invalid characters.");
    }
    const ctrlLoc = branchCreateSchema.safeParse({ name: "Muscat HQ", location: "Ruwi\nLine2" });
    expect(ctrlLoc.success).toBe(false);
    if (!ctrlLoc.success) {
      expect(ctrlLoc.error.issues[0]?.message).toBe("Branch location contains invalid characters.");
    }
    const ok = branchCreateSchema.safeParse({ name: "  Muscat Airport  ", location: "  Seeb  " });
    expect(ok).toEqual({ success: true, data: { name: "Muscat Airport", location: "Seeb" } });
    // Reject numbers-only, symbol-only, and single-character branch names & locations
    const numName = branchCreateSchema.safeParse({ name: "123456", location: "Muscat" });
    expect(numName.success).toBe(false);
    if (!numName.success) {
      expect(numName.error.issues[0]?.message).toBe(
        "Branch name must contain letters and cannot be numbers only.",
      );
    }
    const numLoc = branchCreateSchema.safeParse({ name: "Muscat HQ", location: "987654" });
    expect(numLoc.success).toBe(false);
    if (!numLoc.success) {
      expect(numLoc.error.issues[0]?.message).toBe(
        "Branch location must contain letters only and cannot include numbers.",
      );
    }
    const mixedNumLoc = branchCreateSchema.safeParse({
      name: "Seeb Branch 2",
      location: "Muscat 12",
    });
    expect(mixedNumLoc.success).toBe(false);
    if (!mixedNumLoc.success) {
      expect(mixedNumLoc.error.issues[0]?.message).toBe(
        "Branch location must contain letters only and cannot include numbers.",
      );
    }
    expect(branchCreateSchema.safeParse({ name: "A", location: "Muscat" }).success).toBe(false);
    expect(branchCreateSchema.safeParse({ name: "@@@@", location: "Muscat" }).success).toBe(false);
    // Allow letters + numbers in branch name, letters-only in branch location (English & Arabic)
    expect(
      branchCreateSchema.safeParse({ name: "Seeb Branch 2", location: "Al Khuwair, Muscat" })
        .success,
    ).toBe(true);
    expect(
      branchCreateSchema.safeParse({ name: "فرع مسقط", location: "مسقط، الغبرة" }).success,
    ).toBe(true);
    // Reject numbers-only inputs across User Display Name, Brand Name, Vehicle Color, Customer Name & Address
    expect(
      userUpdateSchema.safeParse({
        displayName: "123456",
        role: "SUPER_ADMIN",
        branchIds: [],
        permissions: [],
      }).success,
    ).toBe(false);
    expect(brandSchema.safeParse({ name: "123456", models: ["Camry"] }).success).toBe(false);
    expect(vehicleSchema.safeParse(validVehicleInput({ color: "12345" })).success).toBe(false);
    expect(customerSchema.safeParse(validCustomerInput({ name: "67866876" })).success).toBe(false);
    expect(customerSchema.safeParse(validCustomerInput({ address: "123456" })).success).toBe(false);
  });

  it("blocks non-SUPER_ADMIN from creating, updating, deactivating, or deleting branches", async () => {
    fixture.actor = branchAAdmin;
    const fd = toFormData({ name: "Salalah", location: "Dhofar" });
    await expect(createBranchAction(fd)).rejects.toThrow("FORBIDDEN");
    await expect(updateBranchAction(BRANCH_A, fd)).rejects.toThrow("FORBIDDEN");
    await expect(deactivateBranchAction(BRANCH_A)).rejects.toThrow("FORBIDDEN");
    await expect(deleteBranchAction(BRANCH_A)).rejects.toThrow("FORBIDDEN");
  });

  it("validates branch inputs, invalid UUIDs, and unique code retry on the server", async () => {
    fixture.actor = superAdmin;
    const bad = await createBranchAction(toFormData({ name: "  ", location: "" }));
    expect(bad.ok).toBe(false);
    expect(bad.fieldErrors?.name).toBe("Branch name is required.");
    expect(bad.fieldErrors?.location).toBe("Branch location is required.");

    const numericBranch = await createBranchAction(
      toFormData({ name: "123456", location: "987654" }),
    );
    expect(numericBranch.ok).toBe(false);
    expect(numericBranch.fieldErrors?.name).toBe(
      "Branch name must contain letters and cannot be numbers only.",
    );
    expect(numericBranch.fieldErrors?.location).toBe(
      "Branch location must contain letters only and cannot include numbers.",
    );
    expect(fixture.writes).toHaveLength(0);

    expect(
      await updateBranchAction("not-a-uuid", toFormData({ name: "HQ", location: "Muscat" })),
    ).toEqual({
      ok: false,
      message: "Branch not found.",
    });
    expect(await deleteBranchAction("not-a-uuid")).toEqual({
      ok: false,
      message: "Branch not found.",
    });

    // Retry when first generated branch code collides (23505)
    fixture.insertErrors = [dbUniqueError("branches_code_unique"), null];
    const ok = await createBranchAction(toFormData({ name: "Muscat HQ", location: "Al Khuwair" }));
    expect(ok.ok).toBe(true);
    const branchWrite = fixture.writes.find((w) => w.op === "insert");
    expect((branchWrite?.value as { code?: string })?.code).toBe("MUSCAT-HQ-02");
  });
});

describe("2. User Management validation & server branch/role/permission scope", () => {
  it("enforces required fields, username format, strong password, branch requirement, and permission allowlist", () => {
    const noBranch = userSchema.safeParse({
      username: "omar.staff",
      displayName: "Omar Al-Lawati",
      initialPassword: "StrongPassword123",
      role: "USER",
      branchIds: [],
      permissions: ["fleet:read"],
    });
    expect(noBranch.success).toBe(false);

    const badPerm = userUpdateSchema.safeParse({
      displayName: "Omar",
      role: "USER",
      branchIds: [BRANCH_A],
      permissions: ["system:drop_database"],
    });
    expect(badPerm.success).toBe(false);

    const ctrlDisplay = userUpdateSchema.safeParse({
      displayName: "Omar\u0000Admin",
      role: "USER",
      branchIds: [BRANCH_A],
      permissions: ["fleet:read"],
    });
    expect(ctrlDisplay.success).toBe(false);
  });

  it("blocks cross-branch assignment, role escalation, and permission escalation with fieldErrors", async () => {
    fixture.actor = branchAAdmin;

    const crossBranch = await createUserAction(
      toFormData({
        username: "new_staff",
        displayName: "New Staff",
        initialPassword: "StrongPassword123",
        role: "USER",
        branchIds: [BRANCH_B],
        permissions: ["fleet:read"],
      }),
    );
    expect(crossBranch.ok).toBe(false);
    expect(crossBranch.fieldErrors?.branchIds).toBe(
      "You can only assign users to branches within your access scope.",
    );

    const roleEsc = await createUserAction(
      toFormData({
        username: "new_super",
        displayName: "New Super",
        initialPassword: "StrongPassword123",
        role: "SUPER_ADMIN",
        branchIds: [BRANCH_A],
        permissions: [],
      }),
    );
    expect(roleEsc.ok).toBe(false);
    expect(roleEsc.fieldErrors?.role).toBe(
      "You do not have permission to assign the selected role.",
    );

    const permEsc = await createUserAction(
      toFormData({
        username: "perm_esc",
        displayName: "Perm Esc",
        initialPassword: "StrongPassword123",
        role: "USER",
        branchIds: [BRANCH_A],
        permissions: ["finance:approve"],
      }),
    );
    expect(permEsc.ok).toBe(false);
    expect(permEsc.fieldErrors?.permissions).toBe(
      "You can only grant permissions that are assigned to your own account.",
    );
  });

  it("rejects inactive branches, maps duplicate username to fieldErrors, and blocks cross-branch user edits", async () => {
    fixture.actor = branchAAdmin;

    // Inactive branch check (validBranches returns [])
    fixture.reads = [[]];
    const inactiveBranch = await createUserAction(
      toFormData({
        username: "valid_user",
        displayName: "Valid User",
        initialPassword: "StrongPassword123",
        role: "USER",
        branchIds: [BRANCH_A],
        permissions: ["fleet:read"],
      }),
    );
    expect(inactiveBranch.ok).toBe(false);
    expect(inactiveBranch.fieldErrors?.branchIds).toBe(
      "One or more selected branches are invalid or inactive.",
    );

    // Duplicate username 23505
    fixture.reads = [[{ id: BRANCH_A }]];
    fixture.insertErrors = [dbUniqueError("users_username_unique")];
    const dupUser = await createUserAction(
      toFormData({
        username: "existing_user",
        displayName: "Existing User",
        initialPassword: "StrongPassword123",
        role: "USER",
        branchIds: [BRANCH_A],
        permissions: ["fleet:read"],
      }),
    );
    expect(dupUser.ok).toBe(false);
    expect(dupUser.fieldErrors?.username).toBe(
      "That username is already in use. Choose another username.",
    );

    // Updating user belonging to BRANCH_B blocked by canManageUserTarget
    fixture.reads = [
      [{ id: TARGET_USER_ID, displayName: "Other Branch User" }],
      [{ name: "USER" }],
      [{ branchId: BRANCH_B }],
    ];
    const crossEdit = await updateUserAction(
      TARGET_USER_ID,
      toFormData({
        displayName: "Renamed",
        role: "USER",
        branchIds: [BRANCH_A],
        permissions: ["fleet:read"],
      }),
    );
    expect(crossEdit.ok).toBe(false);
    expect(crossEdit.message).toBe("You do not have permission to edit this user.");
  });
});

describe("3. Vehicle Management validation, uploads & server branch permissions", () => {
  it("normalizes unique codes and validates identifiers, dates, numbers, and control characters", () => {
    const parsed = vehicleSchema.safeParse(validVehicleInput());
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.vehicleNumber).toBe("VH-501");
      expect(parsed.data.registrationNumber).toBe("A 44556");
      expect(parsed.data.engineNumber).toBe("ENG-778899");
      expect(parsed.data.chassisNumber).toBe("JT2BF22K1W0123456");
    }

    // Invalid identifier formats
    expect(vehicleSchema.safeParse(validVehicleInput({ vehicleNumber: "!!!" })).success).toBe(
      false,
    );
    expect(vehicleSchema.safeParse(validVehicleInput({ registrationNumber: "@@" })).success).toBe(
      false,
    );
    expect(vehicleSchema.safeParse(validVehicleInput({ engineNumber: "E1" })).success).toBe(false);
    expect(vehicleSchema.safeParse(validVehicleInput({ chassisNumber: "$$$" })).success).toBe(
      false,
    );

    // Date validations: Mulkiya & insurance before purchaseDate, rollover dates, future purchase
    const mulkiyaBeforePurchase = vehicleSchema.safeParse(
      validVehicleInput({ purchaseDate: "2025-06-01", mulkiyaExpiryDate: "2025-05-31" }),
    );
    expect(mulkiyaBeforePurchase.success).toBe(false);
    if (!mulkiyaBeforePurchase.success) {
      expect(mulkiyaBeforePurchase.error.issues[0]?.path).toEqual(["mulkiyaExpiryDate"]);
      expect(mulkiyaBeforePurchase.error.issues[0]?.message).toBe(
        "Mulkiya expiry date must follow purchase date.",
      );
    }

    expect(
      vehicleSchema.safeParse(
        validVehicleInput({ purchaseDate: "2025-06-01", insuranceValidUntil: "2025-05-01" }),
      ).success,
    ).toBe(false);
    expect(vehicleSchema.safeParse(validVehicleInput({ purchaseDate: "2099-01-01" })).success).toBe(
      false,
    );
    expect(
      vehicleSchema.safeParse(validVehicleInput({ mulkiyaExpiryDate: "2026-02-31" })).success,
    ).toBe(false);
    const missingMulkiyaDetail = vehicleSchema.safeParse(
      validVehicleInput({ mulkiyaIssuingDetail: "" }),
    );
    expect(missingMulkiyaDetail.success).toBe(false);
    if (!missingMulkiyaDetail.success) {
      expect(missingMulkiyaDetail.error.issues[0]?.path).toEqual(["mulkiyaIssuingDetail"]);
      expect(missingMulkiyaDetail.error.issues[0]?.message).toBe(
        "Mulkiya issuing detail is required.",
      );
    }
    expect(
      vehicleSchema.safeParse(validVehicleInput({ mulkiyaIssuingDetail: "12345" })).success,
    ).toBe(false);

    // Numerical bounds
    expect(vehicleSchema.safeParse(validVehicleInput({ year: 1979 })).success).toBe(false);
    expect(vehicleSchema.safeParse(validVehicleInput({ cylinderCount: 17 })).success).toBe(false);
    expect(vehicleSchema.safeParse(validVehicleInput({ seatCount: 0 })).success).toBe(false);
    expect(vehicleSchema.safeParse(validVehicleInput({ currentOdometerKm: -1 })).success).toBe(
      false,
    );
    expect(
      vehicleSchema.safeParse(
        validVehicleInput({
          daily: {
            listRentBaisa: MAX_MONEY_BAISA + 1,
            minimumRentBaisa: 1000,
            includedKm: 100,
            excessKmChargeBaisa: 100,
          },
        }),
      ).success,
    ).toBe(false);
    expect(vehicleSchema.safeParse(validVehicleInput({ lastGearOilChangeKm: 12001 })).success).toBe(
      false,
    );
    expect(vehicleSchema.safeParse(validVehicleInput({ color: "White\u0007" })).success).toBe(
      false,
    );
  });

  it("enforces server-side branch permissions, active branch/model checks, and unique conflict fieldErrors", async () => {
    fixture.actor = branchAStaffNoOverride;

    // Cross-branch creation blocked on server
    const crossCreate = await createVehicleAction(validVehicleInput({ branchId: BRANCH_B }));
    expect(crossCreate.ok).toBe(false);
    expect(crossCreate.message).toBe("You do not have permission to change this vehicle.");

    // Inactive branch blocked on server
    fixture.reads = [[]];
    const inactiveBranch = await createVehicleAction(validVehicleInput({ branchId: BRANCH_A }));
    expect(inactiveBranch.ok).toBe(false);
    expect(inactiveBranch.fieldErrors?.branchId).toBe("Selected branch is invalid or inactive.");

    // Mismatched or inactive brand/model blocked on server
    fixture.reads = [[{ id: BRANCH_A }], []];
    const badModel = await createVehicleAction(validVehicleInput({ branchId: BRANCH_A }));
    expect(badModel.ok).toBe(false);
    expect(badModel.fieldErrors?.modelId).toBe("Selected model does not belong to the brand.");

    // Unique constraint 23505 maps to exact fieldErrors
    for (const [constraint, field, expectedMsg] of [
      [
        "vehicles_registration_unique",
        "registrationNumber",
        "A vehicle with this registration number already exists.",
      ],
      [
        "vehicles_chassis_unique",
        "chassisNumber",
        "A vehicle with this chassis number already exists.",
      ],
      [
        "vehicles_engine_unique",
        "engineNumber",
        "A vehicle with this engine number already exists.",
      ],
      [
        "vehicles_number_unique",
        "vehicleNumber",
        "A vehicle with this vehicle number already exists.",
      ],
    ] as const) {
      fixture.reads = [[{ id: BRANCH_A }], [{ id: MODEL_ID }]];
      fixture.insertErrors = [dbUniqueError(constraint)];
      const conflict = await createVehicleAction(validVehicleInput({ branchId: BRANCH_A }));
      expect(conflict.ok).toBe(false);
      expect(conflict.fieldErrors?.[field]).toBe(expectedMsg);
    }

    // Cross-branch update blocked when vehicle belongs to BRANCH_B
    fixture.reads = [
      [{ id: VEHICLE_ID, branchId: BRANCH_B, brandId: BRAND_ID, modelId: MODEL_ID }],
    ];
    const crossUpdate = await updateVehicleAction(
      VEHICLE_ID,
      validVehicleInput({ branchId: BRANCH_A }),
    );
    expect(crossUpdate.ok).toBe(false);
    expect(crossUpdate.message).toBe("You do not have permission to update this vehicle.");

    // Valid vehicle creation inside actor's permitted branch succeeds
    fixture.reads = [[{ id: BRANCH_A }], [{ id: MODEL_ID }]];
    const created = await createVehicleAction(validVehicleInput({ branchId: BRANCH_A }));
    expect(created.ok).toBe(true);
    expect(created.id).toBeDefined();
  });

  it("handles empty branchIds safely in getVehicleDetailsAction", async () => {
    fixture.actor = {
      id: ACTOR_ID,
      username: "no_branch_user",
      displayName: "No Branch",
      role: "USER",
      branchIds: [],
      permissions: new Set(["fleet:read"]),
      mustChangePassword: false,
    };
    fixture.reads = [[]];
    await expect(getVehicleDetailsAction(VEHICLE_ID)).rejects.toThrow(
      "Vehicle not found or access is restricted.",
    );
  });

  it("validates vehicle image uploads (dimensions, file magic bytes, size, and branch permissions)", async () => {
    expect(
      vehicleImageUploadSchema.safeParse({ vehicleId: VEHICLE_ID, width: 1200, height: 800 })
        .success,
    ).toBe(true);
    expect(
      vehicleImageUploadSchema.safeParse({ vehicleId: "bad", width: 1200, height: 800 }).success,
    ).toBe(false);
    expect(
      vehicleImageUploadSchema.safeParse({ vehicleId: VEHICLE_ID, width: 0, height: 800 }).success,
    ).toBe(false);
    expect(
      vehicleImageUploadSchema.safeParse({ vehicleId: VEHICLE_ID, width: 16385, height: 800 })
        .success,
    ).toBe(false);

    fixture.actor = branchAStaffNoOverride;

    // Invalid dimensions rejected before R2/DB
    const badDims = new FormData();
    badDims.set("file", makeJpegFile());
    badDims.set("width", "0");
    badDims.set("height", "800");
    const badDimsRes = await uploadVehicleImageAction(VEHICLE_ID, badDims);
    expect(badDimsRes.ok).toBe(false);
    expect(badDimsRes.message).toBe("The vehicle image dimensions are invalid.");

    // Spoofed magic bytes rejected before R2/DB
    const spoofed = new FormData();
    spoofed.set("file", new File(["not-a-jpeg"], "fake.jpg", { type: "image/jpeg" }));
    spoofed.set("width", "800");
    spoofed.set("height", "600");
    const spoofedRes = await uploadVehicleImageAction(VEHICLE_ID, spoofed);
    expect(spoofedRes.ok).toBe(false);
    expect(spoofedRes.message).toBe("The photo content does not match its image format.");
    expect(fixture.r2Put).not.toHaveBeenCalled();

    // Cross-branch vehicle image upload blocked on server before R2
    fixture.reads = [[{ id: VEHICLE_ID, branchId: BRANCH_B }]];
    const crossBranchUpload = new FormData();
    crossBranchUpload.set("file", makeWebpFile());
    crossBranchUpload.set("width", "1024");
    crossBranchUpload.set("height", "768");
    const crossUploadRes = await uploadVehicleImageAction(VEHICLE_ID, crossBranchUpload);
    expect(crossUploadRes.ok).toBe(false);
    expect(crossUploadRes.message).toBe(
      "You do not have permission to upload images for this vehicle.",
    );
    expect(fixture.r2Put).not.toHaveBeenCalled();

    // Valid WebP upload for actor's own branch succeeds
    fixture.reads = [[{ id: VEHICLE_ID, branchId: BRANCH_A }]];
    const okUpload = new FormData();
    okUpload.set("file", makeWebpFile());
    okUpload.set("width", "1024");
    okUpload.set("height", "768");
    const okRes = await uploadVehicleImageAction(VEHICLE_ID, okUpload);
    expect(okRes.ok).toBe(true);
    expect(fixture.r2Put).toHaveBeenCalledTimes(1);
  });

  it("enforces Insurance step rules (company letters/chars, flexible policy number, valid non-expired date) on schema and server action", async () => {
    const today = omanTodayIso();

    // Positive insurance cases (English, Arabic, dots/hyphens/ampersands, flexible policy lengths/separators, today & future)
    for (const company of [
      "Oman Insurance",
      "Oman United Insurance Co.",
      "Al-Ahlia Insurance & Reinsurance",
      "شركة ظفار للتأمين",
    ]) {
      expect(
        vehicleSchema.safeParse(validVehicleInput({ insuranceCompany: company })).success,
      ).toBe(true);
    }
    for (const policy of ["9", "123", "P-1", "POL-2026/00145.A", "OM_INS#99"]) {
      expect(vehicleSchema.safeParse(validVehicleInput({ insuranceNumber: policy })).success).toBe(
        true,
      );
    }
    expect(vehicleSchema.safeParse(validVehicleInput({ insuranceValidUntil: today })).success).toBe(
      true,
    );

    // Negative insurance company cases: empty, numeric-only (6678), symbols-only, disallowed digits/symbols
    for (const [badCompany, expectedMsg] of [
      ["   ", "Insurance company is required."],
      [
        "6678",
        "Insurance company must contain at least one letter and cannot be numbers or symbols only.",
      ],
      [
        "---",
        "Insurance company must contain at least one letter and cannot be numbers or symbols only.",
      ],
      [
        "&&&",
        "Insurance company must contain at least one letter and cannot be numbers or symbols only.",
      ],
      [
        "Oman 123",
        "Insurance company may only contain letters, spaces, dots, hyphens, and ampersands.",
      ],
      [
        "Oman@Insurance",
        "Insurance company may only contain letters, spaces, dots, hyphens, and ampersands.",
      ],
    ] as const) {
      const res = vehicleSchema.safeParse(validVehicleInput({ insuranceCompany: badCompany }));
      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.error.issues[0]?.path).toEqual(["insuranceCompany"]);
        expect(res.error.issues[0]?.message).toBe(expectedMsg);
      }
    }

    // Negative insurance number cases: empty, separators-only, invalid symbols
    const emptyPol = vehicleSchema.safeParse(validVehicleInput({ insuranceNumber: "  " }));
    expect(emptyPol.success).toBe(false);
    if (!emptyPol.success) {
      expect(emptyPol.error.issues[0]?.message).toBe("Insurance number is required.");
    }
    for (const badPolicy of ["---", "///", "POL@123$%"]) {
      const res = vehicleSchema.safeParse(validVehicleInput({ insuranceNumber: badPolicy }));
      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.error.issues[0]?.path).toEqual(["insuranceNumber"]);
        expect(res.error.issues[0]?.message).toBe("Enter a valid insurance policy number.");
      }
    }

    // Negative valid until cases: invalid date, before purchase date, expired date
    expect(
      vehicleSchema.safeParse(validVehicleInput({ insuranceValidUntil: "2026-02-31" })).success,
    ).toBe(false);
    const expired = vehicleSchema.safeParse(
      validVehicleInput({ purchaseDate: "2025-01-01", insuranceValidUntil: "2025-06-01" }),
    );
    expect(expired.success).toBe(false);
    if (!expired.success) {
      expect(expired.error.issues[0]?.path).toEqual(["insuranceValidUntil"]);
      expect(expired.error.issues[0]?.message).toBe(
        "Insurance valid until date cannot be in the past.",
      );
    }

    // Server Action blocks saving invalid insurance details with fieldErrors and 0 DB writes
    fixture.actor = superAdmin;
    const actionRes = await createVehicleAction(
      validVehicleInput({
        insuranceCompany: "6678",
        insuranceNumber: "---",
        insuranceValidUntil: "2025-06-01",
      }),
    );
    expect(actionRes.ok).toBe(false);
    expect(actionRes.fieldErrors?.insuranceCompany).toBe(
      "Insurance company must contain at least one letter and cannot be numbers or symbols only.",
    );
    expect(actionRes.fieldErrors?.insuranceNumber).toBe("Enter a valid insurance policy number.");
    expect(actionRes.fieldErrors?.insuranceValidUntil).toBe(
      "Insurance valid until date cannot be in the past.",
    );
    expect(fixture.writes).toHaveLength(0);
  });

  it("accepts valid Rental step values (plain, comma-grouped, Arabic digits, defaults) and rejects invalid/out-of-range/unreasoned overrides", async () => {
    const exactUserRental = {
      daily: {
        listRentBaisa: "15000",
        minimumRentBaisa: "12000",
        includedKm: "200",
        excessKmChargeBaisa: "100",
      },
      weekly: {
        listRentBaisa: "90000",
        minimumRentBaisa: "75000",
        includedKm: "1000",
        excessKmChargeBaisa: "100",
      },
      monthly: {
        listRentBaisa: "300000",
        minimumRentBaisa: "250000",
        includedKm: "3000",
        excessKmChargeBaisa: "100",
      },
      lateFeeBaisa: "500",
      lateGraceMinutes: "60",
      lateWindowHours: "4",
      overdueFineBaisa: "5000",
    };

    // Exact plain string values pass schema & Server Action cleanly
    const plainRes = vehicleSchema.safeParse(validVehicleInput(exactUserRental));
    expect(plainRes.success).toBe(true);
    if (plainRes.success) {
      expect(plainRes.data.daily).toEqual({
        listRentBaisa: 15000,
        minimumRentBaisa: 12000,
        includedKm: 200,
        excessKmChargeBaisa: 100,
      });
      expect(plainRes.data.weekly).toEqual({
        listRentBaisa: 90000,
        minimumRentBaisa: 75000,
        includedKm: 1000,
        excessKmChargeBaisa: 100,
      });
      expect(plainRes.data.monthly).toEqual({
        listRentBaisa: 300000,
        minimumRentBaisa: 250000,
        includedKm: 3000,
        excessKmChargeBaisa: 100,
      });
      expect(plainRes.data.lateFeeBaisa).toBe(500);
      expect(plainRes.data.lateGraceMinutes).toBe(60);
      expect(plainRes.data.lateWindowHours).toBe(4);
      expect(plainRes.data.overdueFineBaisa).toBe(5000);
    }

    // Formatted thousands commas and Arabic-Indic digits also parse cleanly as exact integers
    const formattedRes = vehicleSchema.safeParse(
      validVehicleInput({
        daily: {
          listRentBaisa: "15,000",
          minimumRentBaisa: "12,000",
          includedKm: "٢٠٠",
          excessKmChargeBaisa: "100",
        },
        weekly: {
          listRentBaisa: "90,000",
          minimumRentBaisa: "75,000",
          includedKm: "1,000",
          excessKmChargeBaisa: "100",
        },
        monthly: {
          listRentBaisa: "300,000",
          minimumRentBaisa: "250,000",
          includedKm: "3,000",
          excessKmChargeBaisa: "100",
        },
        lateFeeBaisa: "٥٠٠",
        lateGraceMinutes: "",
        lateWindowHours: "",
        overdueFineBaisa: "",
      }),
    );
    expect(formattedRes.success).toBe(true);
    if (formattedRes.success) {
      expect(formattedRes.data.daily.listRentBaisa).toBe(15000);
      expect(formattedRes.data.daily.includedKm).toBe(200);
      expect(formattedRes.data.monthly.listRentBaisa).toBe(300000);
      expect(formattedRes.data.lateFeeBaisa).toBe(500);
      expect(formattedRes.data.lateGraceMinutes).toBe(60);
      expect(formattedRes.data.lateWindowHours).toBe(4);
      expect(formattedRes.data.overdueFineBaisa).toBe(5000);
    }

    // Legitimate negative/decimal/malformed/out-of-range/empty-required cases remain strictly blocked
    const emptyLateFee = vehicleSchema.safeParse(
      validVehicleInput({ ...exactUserRental, lateFeeBaisa: "" }),
    );
    expect(emptyLateFee.success).toBe(false);
    if (!emptyLateFee.success) {
      expect(emptyLateFee.error.issues[0]?.message).toBe("This field is required.");
    }
    expect(
      vehicleSchema.safeParse(
        validVehicleInput({
          ...exactUserRental,
          daily: { ...exactUserRental.daily, listRentBaisa: "15.5" },
        }),
      ).success,
    ).toBe(false);
    expect(
      vehicleSchema.safeParse(
        validVehicleInput({
          ...exactUserRental,
          daily: { ...exactUserRental.daily, listRentBaisa: "15,00" },
        }),
      ).success,
    ).toBe(false);
    expect(
      vehicleSchema.safeParse(
        validVehicleInput({
          ...exactUserRental,
          daily: { ...exactUserRental.daily, listRentBaisa: "-100" },
        }),
      ).success,
    ).toBe(false);
    const badGrace = vehicleSchema.safeParse(
      validVehicleInput({ ...exactUserRental, lateGraceMinutes: "121" }),
    );
    expect(badGrace.success).toBe(false);
    if (!badGrace.success) {
      expect(badGrace.error.issues[0]?.message).toBe(
        "Free late grace must be a whole number between 0 and 120 minutes.",
      );
    }
    const badWindow = vehicleSchema.safeParse(
      validVehicleInput({ ...exactUserRental, lateWindowHours: "21" }),
    );
    expect(badWindow.success).toBe(false);
    if (!badWindow.success) {
      expect(badWindow.error.issues[0]?.message).toBe(
        "Chargeable hourly window must be a whole number between 0 and 20 hours.",
      );
    }

    // Cross-field check: listRentBaisa < minimumRentBaisa requires overrideReason
    const missingReason = vehicleSchema.safeParse(
      validVehicleInput({
        ...exactUserRental,
        daily: { ...exactUserRental.daily, listRentBaisa: "10000", minimumRentBaisa: "12000" },
      }),
    );
    expect(missingReason.success).toBe(false);
    if (!missingReason.success) {
      expect(missingReason.error.issues[0]?.path).toEqual(["overrideReason"]);
      expect(missingReason.error.issues[0]?.message).toBe("A price override reason is required.");
    }
    expect(
      vehicleSchema.safeParse(
        validVehicleInput({
          ...exactUserRental,
          daily: { ...exactUserRental.daily, listRentBaisa: "10000", minimumRentBaisa: "12000" },
          overrideReason: "Seasonal promo",
        }),
      ).success,
    ).toBe(true);

    // Server Action succeeds with exact user rental values
    fixture.actor = superAdmin;
    fixture.reads = [[{ id: BRANCH_A }], [{ id: MODEL_ID }]];
    const created = await createVehicleAction(
      validVehicleInput({ ...exactUserRental, branchId: BRANCH_A }),
    );
    expect(created.ok).toBe(true);
  });
});

describe("4. Vehicle Master (Brands & Models) validation & server actions", () => {
  it("validates required brand/models, duplicate normalized models, and control characters", () => {
    expect(brandSchema.safeParse({ name: "  ", models: ["Camry"] }).success).toBe(false);
    expect(brandSchema.safeParse({ name: "Toyota", models: [] }).success).toBe(false);
    expect(brandSchema.safeParse({ name: "Toyota\u0007", models: ["Camry"] }).success).toBe(false);
    expect(brandSchema.safeParse({ name: "Toyota", models: ["Camry\n2026"] }).success).toBe(false);
    expect(
      brandSchema.safeParse({ name: "Toyota", models: ["Land Cruiser", " land   cruiser "] })
        .success,
    ).toBe(false);
    expect(brandSchema.safeParse({ name: "Toyota", models: ["Camry", "Corolla"] }).success).toBe(
      true,
    );
  });

  it("enforces permissions, duplicate 23505 fieldErrors, and UUID/existence checks on brand actions", async () => {
    // Missing fleet:delete permission throws FORBIDDEN
    fixture.actor = branchAStaffNoOverride;
    await expect(deleteBrandAction(BRAND_ID)).rejects.toThrow("FORBIDDEN");

    fixture.actor = branchAAdmin;

    // Duplicate brand conflict maps to fieldErrors.name
    fixture.insertErrors = [dbUniqueError("vehicle_brands_normalized_unique")];
    const dupCreate = await createBrandAction(
      toFormData({ name: "Toyota", models: "Camry\nCorolla" }),
    );
    expect(dupCreate.ok).toBe(false);
    expect(dupCreate.fieldErrors?.name).toBe("This brand or model already exists.");

    fixture.updateErrors = [dbUniqueError("vehicle_brands_normalized_unique")];
    const dupUpdate = await updateBrandAction(BRAND_ID, {
      name: "Toyota",
      models: ["Camry"],
    });
    expect(dupUpdate.ok).toBe(false);
    expect(dupUpdate.fieldErrors?.name).toBe("A matching brand or model already exists.");

    // Invalid UUID and nonexistent brand on delete
    expect(await deleteBrandAction("not-a-uuid")).toEqual({
      ok: false,
      message: "Invalid brand.",
    });
    fixture.reads = [[]];
    expect(await deleteBrandAction(BRAND_ID)).toEqual({
      ok: false,
      message: "Brand not found.",
    });

    // Valid brand creation succeeds
    const created = await createBrandAction(
      toFormData({ name: "Lexus", models: "ES 350\nRX 350" }),
    );
    expect(created.ok).toBe(true);
  });
});

describe("5. Customer Management validation, document uploads & branch-scoped details", () => {
  it("validates required fields, digits-only 8-15 mobile (no spaces), email, IDs, dates, and blacklist ranges", () => {
    const ok = customerSchema.safeParse(validCustomerInput());
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.name).toBe("Ahmed Al-Balushi");
      expect(ok.data.mobile).toBe("92345678");
      expect(ok.data.civilIdNumber).toBe("12345678");
      expect(ok.data.drivingLicenceNumber).toBe("DL-889900");
    }

    // Mobile formats: any 8-15 digit number valid; spaces, symbols, letters, <8 or >15 digits rejected
    expect(customerSchema.safeParse(validCustomerInput({ mobile: "971501234567" })).success).toBe(
      true,
    );
    expect(customerSchema.safeParse(validCustomerInput({ mobile: "12345678" })).success).toBe(true);
    expect(
      customerSchema.safeParse(validCustomerInput({ mobile: "123456789012345" })).success,
    ).toBe(true);
    expect(customerSchema.safeParse(validCustomerInput({ mobile: "9123456" })).success).toBe(false);
    expect(
      customerSchema.safeParse(validCustomerInput({ mobile: "1234567890123456" })).success,
    ).toBe(false);
    expect(customerSchema.safeParse(validCustomerInput({ mobile: "9123 4567" })).success).toBe(
      false,
    );
    expect(customerSchema.safeParse(validCustomerInput({ mobile: " 91234567" })).success).toBe(
      false,
    );
    expect(customerSchema.safeParse(validCustomerInput({ mobile: "+96891234567" })).success).toBe(
      false,
    );
    expect(customerSchema.safeParse(validCustomerInput({ mobile: "9123abcd" })).success).toBe(
      false,
    );

    // Email formats: blank & malformed rejected
    const blankEmail = customerSchema.safeParse(validCustomerInput({ email: "" }));
    expect(blankEmail.success).toBe(false);
    if (!blankEmail.success) {
      expect(blankEmail.error.issues[0]?.path).toEqual(["email"]);
      expect(blankEmail.error.issues[0]?.message).toBe("Email address is required.");
    }
    expect(customerSchema.safeParse(validCustomerInput({ email: "   " })).success).toBe(false);
    expect(customerSchema.safeParse(validCustomerInput({ email: "not-an-email" })).success).toBe(
      false,
    );

    // Expired Civil ID, Passport, Visa, and Driving Licence rejected
    const expiredLicence = customerSchema.safeParse(
      validCustomerInput({ drivingLicenceExpiry: "2024-01-01" }),
    );
    expect(expiredLicence.success).toBe(false);
    if (!expiredLicence.success) {
      expect(expiredLicence.error.issues[0]?.path).toEqual(["drivingLicenceExpiry"]);
      expect(expiredLicence.error.issues[0]?.message).toBe(
        "Driving licence expiry date cannot be in the past.",
      );
    }
    const expiredIdentity = customerSchema.safeParse(
      validCustomerInput({ civilIdExpiry: "2024-01-01" }),
    );
    expect(expiredIdentity.success).toBe(false);
    if (!expiredIdentity.success) {
      expect(expiredIdentity.error.issues[0]?.path).toEqual(["civilIdExpiry"]);
      expect(expiredIdentity.error.issues[0]?.message).toBe(
        "Civil ID expiry date cannot be in the past.",
      );
    }
    expect(
      customerSchema.safeParse(validCustomerInput({ passportExpiry: "2024-01-01" })).success,
    ).toBe(false);
    expect(customerSchema.safeParse(validCustomerInput({ visaExpiry: "2024-01-01" })).success).toBe(
      false,
    );

    // Every single Customer Step 1 field/section is compulsory (including Remarks, Passport, Visa, Sponsor)
    for (const [field, expectedMsg] of [
      ["name", "Customer name is required."],
      ["email", "Email address is required."],
      ["address", "Address is required."],
      ["remarks", "Remarks are required."],
      ["civilIdNumber", "Civil ID number is required."],
      ["passportNumber", "Passport number is required."],
      ["visaNumber", "Visa number is required."],
      ["drivingLicenceNumber", "Driving licence number is required."],
      ["sponsorDetails", "Sponsor name/details are required."],
    ] as const) {
      const missingRes = customerSchema.safeParse(validCustomerInput({ [field]: "" }));
      expect(missingRes.success).toBe(false);
      if (!missingRes.success) {
        expect(missingRes.error.issues[0]?.path).toEqual([field]);
        expect(missingRes.error.issues[0]?.message).toBe(expectedMsg);
      }
    }
    const numericSponsor = customerSchema.safeParse(
      validCustomerInput({ sponsorDetails: "123456" }),
    );
    expect(numericSponsor.success).toBe(false);
    if (!numericSponsor.success) {
      expect(numericSponsor.error.issues[0]?.message).toBe(
        "Sponsor name/details must contain letters and cannot be numbers only.",
      );
    }

    // ID & licence code formats + control chars
    expect(customerSchema.safeParse(validCustomerInput({ civilIdNumber: "@@" })).success).toBe(
      false,
    );
    expect(
      customerSchema.safeParse(validCustomerInput({ drivingLicenceNumber: "12" })).success,
    ).toBe(false);
    expect(customerSchema.safeParse(validCustomerInput({ name: "Ahmed\u0007" })).success).toBe(
      false,
    );

    // Paired ID + expiry & at-least-1-ID & strict calendar date
    expect(
      customerSchema.safeParse(
        validCustomerInput({ passportNumber: "P123456", passportExpiry: "" }),
      ).success,
    ).toBe(false);
    expect(
      customerSchema.safeParse(validCustomerInput({ civilIdNumber: "", civilIdExpiry: "" }))
        .success,
    ).toBe(false);
    expect(
      customerSchema.safeParse(validCustomerInput({ drivingLicenceExpiry: "2026-02-31" })).success,
    ).toBe(false);

    // Blacklist schemas
    expect(
      blacklistCreateSchema.safeParse({
        customerId: CUSTOMER_ID,
        reason: "Unpaid fines",
        description: "Unpaid traffic fines",
        startsAt: "2026-12-10",
        endsAt: "2026-12-01",
      }).success,
    ).toBe(false);
    expect(
      blacklistUpdateSchema.safeParse({
        id: "not-a-uuid",
        reason: "Unpaid fines",
        description: "Unpaid traffic fines",
      }).success,
    ).toBe(false);
  });

  it("enforces permissions and maps unique customer conflicts (23505) to exact fieldErrors", async () => {
    fixture.actor = branchAStaffNoOverride;
    await expect(saveCustomerAction(validCustomerInput())).rejects.toThrow("FORBIDDEN");

    fixture.actor = branchAAdmin;
    expect(await saveCustomerAction(validCustomerInput(), "bad-id")).toEqual({
      ok: false,
      message: "Invalid customer identifier.",
    });

    for (const [constraint, field, expectedMsg] of [
      ["customers_mobile_unique", "mobile", "A customer with that mobile number already exists."],
      [
        "customers_driving_licence_unique",
        "drivingLicenceNumber",
        "A customer with that driving licence number already exists.",
      ],
      [
        "customers_civil_id_unique",
        "civilIdNumber",
        "A customer with that Civil ID number already exists.",
      ],
      [
        "customers_passport_unique",
        "passportNumber",
        "A customer with that passport number already exists.",
      ],
    ] as const) {
      fixture.insertErrors = [dbUniqueError(constraint)];
      const res = await saveCustomerAction(validCustomerInput());
      expect(res.ok).toBe(false);
      expect(res.fieldErrors?.[field]).toBe(expectedMsg);
    }

    const ok = await saveCustomerAction(validCustomerInput());
    expect(ok.ok).toBe(true);
    expect(ok.id).toBeDefined();
  });

  it("validates customer document uploads (metadata schema, magic bytes, size limit, permissions)", async () => {
    expect(
      customerDocumentUploadSchema.safeParse({
        customerId: CUSTOMER_ID,
        type: "LICENCE_FRONT",
        width: 1200,
        height: 800,
      }).success,
    ).toBe(true);
    expect(
      customerDocumentUploadSchema.safeParse({
        customerId: CUSTOMER_ID,
        type: "INVALID_DOC",
        width: 1200,
        height: 800,
      }).success,
    ).toBe(false);

    // Oversized (> 5 MB) rejected by validateEvidencePhoto
    const huge = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "huge.png", {
      type: "image/png",
    });
    await expect(validateEvidencePhoto(huge)).rejects.toThrow("5 MB");

    // Unauthorized staff (read-only on customers) throws FORBIDDEN
    fixture.actor = branchAStaffNoOverride;
    await expect(
      uploadCustomerDocumentAction(CUSTOMER_ID, "LICENCE_FRONT", makePngFile(), 800, 600),
    ).rejects.toThrow("FORBIDDEN");

    fixture.actor = branchAAdmin;

    // Invalid dimensions
    const badDims = await uploadCustomerDocumentAction(
      CUSTOMER_ID,
      "LICENCE_FRONT",
      makePngFile(),
      0,
      600,
    );
    expect(badDims.ok).toBe(false);
    expect(badDims.message).toBe("The document image is invalid.");

    // Empty file rejected before DB/R2
    const emptyRes = await uploadCustomerDocumentAction(
      CUSTOMER_ID,
      "SIGNATURE",
      new File([], "empty.png", { type: "image/png" }),
      400,
      200,
    );
    expect(emptyRes.ok).toBe(false);
    expect(fixture.r2Put).not.toHaveBeenCalled();

    // Spoofed PNG rejected before R2
    fixture.reads = [[{ id: CUSTOMER_ID }]];
    const fakePng = await uploadCustomerDocumentAction(
      CUSTOMER_ID,
      "LICENCE_BACK",
      new File(["<html>xss</html>"], "fake.png", { type: "image/png" }),
      800,
      600,
    );
    expect(fakePng.ok).toBe(false);
    expect(fakePng.message).toBe("The photo content does not match its image format.");
    expect(fixture.r2Put).not.toHaveBeenCalled();

    // Valid PNG succeeds and stores to R2 + DB
    fixture.reads = [[{ id: CUSTOMER_ID }]];
    const okRes = await uploadCustomerDocumentAction(
      CUSTOMER_ID,
      "LICENCE_FRONT",
      makePngFile(),
      1200,
      800,
    );
    expect(okRes.ok).toBe(true);
    expect(fixture.r2Put).toHaveBeenCalledTimes(1);
  });

  it("loads branch-scoped customer details safely for restricted staff", async () => {
    fixture.actor = {
      id: ACTOR_ID,
      username: "no_branch_reader",
      displayName: "No Branch Reader",
      role: "USER",
      branchIds: [],
      permissions: new Set(["customers:read"]),
      mustChangePassword: false,
    };
    fixture.reads = [
      [{ id: CUSTOMER_ID, name: "Ahmed", mobile: "+96892345678" }],
      [],
      [],
      [],
      [{ balance: 0 }],
    ];
    const details = await getCustomerDetailsAction(CUSTOMER_ID);
    expect(details.id).toBe(CUSTOMER_ID);
    expect(details.balance).toBe(0);
    expect(details.activeRentals).toEqual([]);
  });
});
