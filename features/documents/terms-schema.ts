import { z } from "zod";

export const DEFAULT_DOCUMENT_TERMS = [
  "1. Valid Oman, GCC, or International driving licence is mandatory throughout the rental period.",
  "2. Vehicle must be returned on the agreed date and time with the same fuel level; late returns and excess KM incur standard branch charges.",
  "3. All Royal Oman Police (ROP) traffic fines, toll charges, and parking violations during the rental period are the sole responsibility of the hirer.",
  "4. Hirer is responsible for any damage not covered by insurance, off-road misuse, or unauthorised cross-border travel outside the Sultanate of Oman.",
  "5. Security deposit is refundable upon vehicle inspection and clearance of all dues and traffic fines.",
].join("\n");

export const documentTermsSchema = z.object({
  termsText: z
    .string()
    .trim()
    .min(10, "Enter at least 10 characters for Terms & Conditions.")
    .max(2500, "Terms & Conditions cannot exceed 2,500 characters."),
});
