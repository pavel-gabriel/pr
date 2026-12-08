"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { requestUploadTicket } from "@/app/app/upload-actions";
import {
  UPLOAD_MESSAGES,
  UPLOAD_PURPOSES,
  isUploadMime,
  type UploadPurpose,
} from "@/lib/upload/shared";

type Entry = {
  key: string;
  name: string;
  status: "uploading" | "done" | "error";
  path?: string;
  error?: string;
};

/**
 * Încarcă pozele direct din browser în Supabase Storage (Vercel refuză
 * corpuri de peste 4,5 MB către funcții), apoi pune căile într-un câmp ascuns.
 * Formularul trimite doar căi (șiruri scurte), niciodată octeții pozei.
 *
 * Formularul nu poate fi trimis cât timp o încărcare e în curs sau a eșuat:
 * blocăm trimiterea prin validarea nativă a câmpului de fișier.
 */
export function ImageUploader({
  name,
  purpose,
  multiple = false,
  max = 1,
  required = false,
  className = "text-sm",
  id,
}: {
  /** Numele câmpului ascuns trimis în formular (una sau mai multe valori). */
  name: string;
  purpose: UploadPurpose;
  multiple?: boolean;
  max?: number;
  required?: boolean;
  className?: string;
  id?: string;
}) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const inputRef = useRef<HTMLInputElement>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const { maxBytes } = UPLOAD_PURPOSES[purpose];

  const pending = entries.some((e) => e.status === "uploading");
  const failed = entries.some((e) => e.status === "error");
  const done = entries.filter((e) => e.status === "done");

  // Starea formularului se reflectă în validarea nativă a câmpului de fișier.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    let validity = "";
    if (pending) validity = "Așteaptă să se termine încărcarea pozelor.";
    else if (failed) validity = "O poză nu s-a încărcat. Alege din nou fișierele.";
    else if (required && done.length === 0) validity = "Încarcă cel puțin o poză.";
    el.setCustomValidity(validity);
  }, [pending, failed, required, done.length]);

  async function uploadOne(file: File, key: string): Promise<Entry> {
    const base = { key, name: file.name };
    if (!isUploadMime(file.type)) {
      return { ...base, status: "error", error: UPLOAD_MESSAGES.type };
    }
    if (file.size === 0) {
      return { ...base, status: "error", error: "Fișierul este gol." };
    }
    if (file.size > maxBytes) {
      return { ...base, status: "error", error: UPLOAD_MESSAGES.tooLarge(maxBytes) };
    }
    try {
      const ticket = await requestUploadTicket(purpose, file.type);
      if (!ticket.ok) return { ...base, status: "error", error: ticket.error };
      const { error } = await createClient()
        .storage.from(UPLOAD_PURPOSES[purpose].bucket)
        .uploadToSignedUrl(ticket.path, ticket.token, file, {
          contentType: file.type,
        });
      if (error) {
        return { ...base, status: "error", error: "Încărcarea a eșuat. Încearcă din nou." };
      }
      return { ...base, status: "done", path: ticket.path };
    } catch {
      return {
        ...base,
        status: "error",
        error: "Încărcarea a eșuat — verifică conexiunea și încearcă din nou.",
      };
    }
  }

  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const all = Array.from(e.target.files ?? []);
    setMessage(null);
    if (all.length === 0) {
      setEntries([]);
      return;
    }
    const files = all.slice(0, max);
    if (all.length > max) {
      setMessage(
        max === 1
          ? "Poți alege o singură poză."
          : `Poți încărca maximum ${max} poze — le-am păstrat pe primele ${max}.`
      );
    }
    const stamp = Date.now();
    const items = files.map((file, i) => ({ file, key: `${stamp}-${i}` }));
    setEntries(
      items.map(({ file, key }) => ({ key, name: file.name, status: "uploading" as const }))
    );
    await Promise.all(
      items.map(async ({ file, key }) => {
        const result = await uploadOne(file, key);
        setEntries((prev) => prev.map((x) => (x.key === key ? result : x)));
      })
    );
  }

  return (
    <div>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple={multiple}
        onChange={onChange}
        className={className}
      />
      {done.map((entry) => (
        <input key={entry.key} type="hidden" name={name} value={entry.path} />
      ))}
      {entries.length > 0 && (
        <ul className="mt-1 space-y-0.5 text-xs" aria-live="polite">
          {entries.map((entry) => (
            <li
              key={entry.key}
              className={
                entry.status === "error"
                  ? "text-red-600"
                  : entry.status === "done"
                    ? "text-emerald-700"
                    : "text-neutral-500"
              }
            >
              {entry.status === "uploading" && `Se încarcă ${entry.name}…`}
              {entry.status === "done" && `✓ ${entry.name} — încărcată`}
              {entry.status === "error" && `${entry.name}: ${entry.error}`}
            </li>
          ))}
        </ul>
      )}
      {message && (
        <p role="alert" className="mt-1 text-xs text-amber-700">
          {message}
        </p>
      )}
    </div>
  );
}
