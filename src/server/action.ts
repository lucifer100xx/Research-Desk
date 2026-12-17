import "server-only";
import type { PostgrestError } from "@supabase/supabase-js";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type ActionResult<T = null> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[] | undefined> };

export const ok = <T,>(data: T): ActionResult<T> => ({ ok: true, data });
export const fail = (error: string, fieldErrors?: Record<string, string[] | undefined>): ActionResult<never> => ({
  ok: false,
  error,
  fieldErrors,
});

/** Turns database errors into messages a person can act on, without leaking internals. */
export function dbFail(error: PostgrestError | { message: string; code?: string } | null): ActionResult<never> {
  if (!error) return fail("Something went wrong. Try again.");
  const code = "code" in error ? error.code : undefined;
  if (code === "42501") {
    // RLS violations carry a generic message; our own raises carry a readable one.
    const readable = error.message && !/row-level security|permission denied/i.test(error.message);
    return fail(readable ? error.message : "You don't have permission to do that in this workspace.");
  }
  if (code === "23505") return fail("That already exists.");
  if (code === "23503") return fail("Something this refers to no longer exists.");
  if (code === "22023" || code === "P0001" || code === "P0002" || code === "23514") return fail(error.message);
  console.error("[db]", error);
  return fail("Something went wrong saving that. Try again.");
}

export function parse<S extends z.ZodType>(schema: S, input: unknown):
  | { success: true; data: z.infer<S> }
  | { success: false; result: ActionResult<never> } {
  const parsed = schema.safeParse(input);
  if (parsed.success) return { success: true, data: parsed.data };
  const flat = z.flattenError(parsed.error);
  const first = parsed.error.issues[0];
  return {
    success: false,
    result: fail(first?.message ?? "Check the highlighted fields.", flat.fieldErrors as Record<string, string[] | undefined>),
  };
}

export async function authed() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("Not signed in");
  return { supabase, user: data.user };
}

/** Form helpers */
export const optionalText = (max = 5000) =>
  z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));
export const requiredText = (label: string, min = 1, max = 500) =>
  z.string().trim().min(min, `${label} is required`).max(max, `${label} is too long`);
export const optionalDate = z
  .string()
  .optional()
  .nullable()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Use a valid date");
export const uuid = z.uuid();
