import { z } from "zod";

export type FieldErrors<TField extends string = string> = Partial<Record<TField, string>>;

export type ActionState<TField extends string = string> = {
  status: "idle" | "success" | "error";
  error: string;
  message: string;
  fieldErrors: FieldErrors<TField>;
  values?: Record<string, string>;
  id?: string;
};

export type MutationResult<TField extends string = string> = {
  ok: boolean;
  message: string;
  fieldErrors?: FieldErrors<TField>;
  id?: string;
};

export const INITIAL_ACTION_STATE: ActionState = {
  status: "idle",
  error: "",
  message: "",
  fieldErrors: {},
};

export function actionError<TField extends string = string>(
  error: string,
  fieldErrors: FieldErrors<TField> = {},
  values?: Record<string, string>,
): ActionState<TField> {
  return {
    status: "error",
    error,
    message: "",
    fieldErrors,
    ...(values ? { values } : {}),
  };
}

export function actionSuccess<TField extends string = string>(
  message: string,
  id?: string,
): ActionState<TField> {
  return {
    status: "success",
    error: "",
    message,
    fieldErrors: {},
    ...(id ? { id } : {}),
  };
}

function normalizeIssueMessage(issue: z.core.$ZodIssue, fallback: string): string {
  const msg = issue.message;
  if (
    issue.code === "custom" ||
    (msg &&
      !msg.startsWith("Invalid input") &&
      !msg.startsWith("Invalid string") &&
      !msg.startsWith("Invalid option") &&
      !msg.startsWith("Too small:") &&
      !msg.startsWith("Too big:") &&
      msg !== "Invalid UUID" &&
      msg !== "Invalid email address")
  ) {
    return msg;
  }
  if (msg === "Invalid UUID") return "Invalid record identifier.";
  if (msg === "Invalid email address") return "Enter a valid email address.";
  if (msg.startsWith("Invalid input: expected string, received undefined")) {
    return "This field is required.";
  }
  return fallback;
}

function formatZodError(error: z.ZodError, fallback: string): string {
  const issue = error.issues[0];
  if (!issue) return fallback;
  return normalizeIssueMessage(issue, fallback);
}

export function zodErrorToResult<TField extends string = string>(
  error: z.ZodError,
  fallback: string,
): { message: string; fieldErrors: FieldErrors<TField> } {
  const flattened = z.flattenError(error);
  const fieldErrors: Record<string, string> = {};

  for (const issue of error.issues) {
    const normalized = normalizeIssueMessage(issue, fallback);
    if (issue.path.length > 0) {
      const fullPath = issue.path.map(String).join(".");
      if (!fieldErrors[fullPath]) {
        fieldErrors[fullPath] = normalized;
      }
      const topKey = String(issue.path[0]);
      if (issue.path.length === 1 && !fieldErrors[topKey]) {
        fieldErrors[topKey] = normalized;
      }
    }
  }

  for (const [key, messages] of Object.entries(flattened.fieldErrors)) {
    if (!fieldErrors[key] && Array.isArray(messages) && messages[0]) {
      const firstIssue = error.issues.find((i) => String(i.path[0]) === key);
      fieldErrors[key] = firstIssue ? normalizeIssueMessage(firstIssue, fallback) : messages[0];
    }
  }

  const formMessage = flattened.formErrors[0] ?? formatZodError(error, fallback);

  return {
    message: formMessage,
    fieldErrors: fieldErrors as FieldErrors<TField>,
  };
}

export function validateWithSchema<TSchema extends z.ZodType>(
  schema: TSchema,
  raw: unknown,
  fallback = "Check the required fields and values.",
):
  | { ok: true; data: z.output<TSchema> }
  | { ok: false; message: string; fieldErrors: FieldErrors } {
  const parsed = schema.safeParse(raw);
  if (parsed.success) {
    return { ok: true, data: parsed.data };
  }
  const { message, fieldErrors } = zodErrorToResult(parsed.error, fallback);
  return { ok: false, message, fieldErrors };
}

export function formDataToObject(
  formData: FormData,
  options?: { arrays?: readonly string[] },
): Record<string, unknown> {
  const arraySet = new Set(options?.arrays ?? []);
  const result: Record<string, unknown> = {};
  for (const key of arraySet) {
    result[key] = [];
  }
  for (const [key, value] of formData.entries()) {
    if (typeof value !== "string") continue;
    if (arraySet.has(key)) {
      (result[key] as string[]).push(value);
    } else {
      result[key] = value;
    }
  }
  return result;
}

export function formDataToStringRecord(
  formData: FormData,
  excludeKeys: readonly string[] = [],
): Record<string, string> {
  const excluded = new Set(excludeKeys);
  const values: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value !== "string" || excluded.has(key)) continue;
    values[key] = value;
  }
  return values;
}
