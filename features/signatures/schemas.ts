import { z } from "zod";

export const signatureUploadSchema = z.object({
  userId: z.uuid("Select an active user."),
});
