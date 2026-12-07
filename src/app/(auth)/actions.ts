"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * Acceptă doar căi interne către zonele aplicației. Respinge URL-uri
 * absolute, „//host”, „/\\host”, caractere de control și orice în afara
 * prefixelor cunoscute (previne open redirect).
 */
function safeNextPath(value: string): string {
  const fallback = "/app";
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return fallback;
  }
  // caractere de control / backslash / spații — browserele le normalizează
  if (/[\\\u0000-\u001f\u007f\s]/.test(value)) return fallback;
  let parsed: URL;
  try {
    // Dacă rezolvarea față de o origine fictivă schimbă originea, nu e cale internă.
    parsed = new URL(value, "http://intern.invalid");
  } catch {
    return fallback;
  }
  if (parsed.origin !== "http://intern.invalid") return fallback;
  const allowed = ["/app", "/seo"];
  const ok = allowed.some(
    (p) => parsed.pathname === p || parsed.pathname.startsWith(`${p}/`)
  );
  return ok ? `${parsed.pathname}${parsed.search}${parsed.hash}` : fallback;
}

export async function login(formData: FormData) {
  const supabase = await createClient();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "/app");

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    redirect(`/login?error=${encodeURIComponent("Email sau parolă incorecte.")}`);
  }

  revalidatePath("/", "layout");
  redirect(safeNextPath(next));
}

export async function register(formData: FormData) {
  const supabase = await createClient();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const fullName = String(formData.get("full_name") ?? "").trim();

  if (password.length < 8) {
    redirect(
      `/register?error=${encodeURIComponent("Parola trebuie să aibă minim 8 caractere.")}`
    );
  }

  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback`,
    },
  });
  if (error) {
    redirect(`/register?error=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/", "layout");
  redirect("/app");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
