"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

const STORAGE_KEY = "eduhousing_user_id";
const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

type Profile = {
  first_name: string;
  last_name: string;
  bio: string;
  institution: string;
  study_field: string;
  arrival_date: string;
  departure_date: string;
};

const EMPTY: Profile = {
  first_name: "",
  last_name: "",
  bio: "",
  institution: "",
  study_field: "",
  arrival_date: "",
  departure_date: "",
};

const REQUIRED: (keyof Profile)[] = [
  "first_name",
  "last_name",
  "institution",
  "arrival_date",
];

function fromApi(data: Record<string, unknown>): Profile {
  const p = { ...EMPTY };
  for (const key of Object.keys(EMPTY) as (keyof Profile)[]) {
    const v = data[key];
    p[key] =
      typeof v === "string"
        ? v.slice(0, key.endsWith("_date") ? 10 : undefined)
        : "";
  }
  return p;
}

function formatDate(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function isComplete(p: Profile) {
  return REQUIRED.every((k) => p[k].trim() !== "");
}

export default function ProfilPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [form, setForm] = useState<Profile>(EMPTY);
  const [saved, setSaved] = useState<Profile>(EMPTY);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const dirty = useMemo(
    () => JSON.stringify(form) !== JSON.stringify(saved),
    [form, saved],
  );

  const completion = useMemo(() => {
    const keys = Object.keys(EMPTY) as (keyof Profile)[];
    const filled = keys.filter((k) => saved[k].trim() !== "").length;
    return Math.round((filled / keys.length) * 100);
  }, [saved]);

  useEffect(() => {
    let uid = "";
    try {
      uid = localStorage.getItem(STORAGE_KEY) || "";
    } catch {
      /* noop */
    }
    setUserId(uid);
    if (!uid) {
      setLoading(false);
      return;
    }
    fetch(`${API}/users/me`, { headers: { "x-user-id": uid } })
      .then(async (res) => {
        if (!res.ok) throw new Error("Impossible de charger ton profil.");
        const p = fromApi(await res.json());
        setForm(p);
        setSaved(p);
        setEditing(!isComplete(p));
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!editing || !dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [editing, dirty]);

  function update<K extends keyof Profile>(key: K, value: Profile[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setSuccess(false);
  }

  function startEdit() {
    setForm(saved);
    setError("");
    setSuccess(false);
    setEditing(true);
  }

  function cancelEdit() {
    if (
      dirty &&
      !window.confirm("Abandonner les modifications non enregistrées ?")
    )
      return;
    setForm(saved);
    setError("");
    setEditing(false);
  }

  function validate(): string {
    for (const k of REQUIRED) {
      if (!form[k].trim())
        return "Merci de remplir les champs obligatoires (*).";
    }
    if (form.departure_date && form.departure_date < form.arrival_date) {
      return "La date de fin doit être après la date d'arrivée.";
    }
    if (form.bio.length > 1000)
      return "La présentation ne peut pas dépasser 1000 caractères.";
    return "";
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) return;
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`${API}/users/me`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-user-id": userId },
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(
          body?.message ||
            "L'enregistrement a échoué. Tes saisies sont conservées, réessaie.",
        );
      }
      const p = fromApi(await res.json());
      setForm(p);
      setSaved(p);
      setEditing(false);
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur réseau, réessaie.");
    } finally {
      setSaving(false);
    }
  }

  if (loading)
    return (
      <main style={s.wrap}>
        <p>Chargement…</p>
      </main>
    );

  if (!userId) {
    return (
      <main style={s.wrap}>
        <h1 style={s.h1}>Mon profil</h1>
        <p>Connecte-toi pour voir ton profil.</p>
        <Link href="/">Retour à l&apos;accueil</Link>
      </main>
    );
  }

  const initials =
    `${saved.first_name[0] ?? ""}${saved.last_name[0] ?? ""}`.toUpperCase();

  /* ---------- MODE LECTURE ---------- */
  if (!editing) {
    return (
      <main style={s.wrap}>
        {success && (
          <p role="status" style={s.success}>
            Profil enregistré ✓
          </p>
        )}
        {error && (
          <p role="alert" style={s.error}>
            {error}
          </p>
        )}

        <section style={s.card}>
          <div style={s.headerRow}>
            <div style={s.avatar}>{initials || "?"}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <h1 style={s.name}>
                {saved.first_name} {saved.last_name}
              </h1>
              <p style={s.headline}>
                {saved.study_field || saved.institution
                  ? [saved.study_field, saved.institution]
                      .filter(Boolean)
                      .join(" · ")
                  : "Établissement non renseigné"}
              </p>
            </div>
            <button type="button" onClick={startEdit} style={s.button}>
              Modifier le profil
            </button>
          </div>

          <div
            style={s.barOuter}
            aria-label={`Profil complété à ${completion}%`}
          >
            <div style={{ ...s.barInner, width: `${completion}%` }} />
          </div>
          <p style={s.small}>Profil complété à {completion} %</p>
        </section>

        <section style={s.card}>
          <h2 style={s.h2}>Études</h2>
          <Info label="Établissement" value={saved.institution} />
          <Info label="Formation" value={saved.study_field} />
        </section>

        <section style={s.card}>
          <h2 style={s.h2}>Séjour</h2>
          <Info label="Date d'arrivée" value={formatDate(saved.arrival_date)} />
          <Info label="Date de fin" value={formatDate(saved.departure_date)} />
        </section>

        <section style={s.card}>
          <h2 style={s.h2}>À propos</h2>
          {saved.bio ? (
            <p style={{ margin: 0, whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
              {saved.bio}
            </p>
          ) : (
            <p style={s.empty}>Aucune présentation pour le moment.</p>
          )}
        </section>

        <p style={s.small}>
          Ces informations sont visibles par les auteurs d&apos;annonces quand
          tu candidates.
        </p>
      </main>
    );
  }

  /* ---------- MODE ÉDITION ---------- */
  return (
    <main style={s.wrap}>
      <h1 style={s.h1}>Modifier mon profil</h1>
      <p style={s.sub}>
        Ces informations sont visibles par les auteurs d&apos;annonces quand tu
        candidates.
      </p>

      <form onSubmit={handleSubmit} style={s.form}>
        <fieldset style={s.fieldset}>
          <legend style={s.legend}>Identité</legend>
          <Field label="Prénom *">
            <input
              style={s.input}
              value={form.first_name}
              onChange={(e) => update("first_name", e.target.value)}
              maxLength={80}
            />
          </Field>
          <Field label="Nom *">
            <input
              style={s.input}
              value={form.last_name}
              onChange={(e) => update("last_name", e.target.value)}
              maxLength={80}
            />
          </Field>
        </fieldset>

        <fieldset style={s.fieldset}>
          <legend style={s.legend}>Études</legend>
          <Field label="Établissement *">
            <input
              style={s.input}
              value={form.institution}
              onChange={(e) => update("institution", e.target.value)}
              placeholder="Ex : Université de La Réunion"
              maxLength={150}
            />
          </Field>
          <Field label="Formation">
            <input
              style={s.input}
              value={form.study_field}
              onChange={(e) => update("study_field", e.target.value)}
              placeholder="Ex : Licence 2 Informatique"
              maxLength={150}
            />
          </Field>
        </fieldset>

        <fieldset style={s.fieldset}>
          <legend style={s.legend}>Séjour</legend>
          <Field label="Date d'arrivée *">
            <input
              style={s.input}
              type="date"
              value={form.arrival_date}
              onChange={(e) => update("arrival_date", e.target.value)}
            />
          </Field>
          <Field label="Date de fin (optionnel)">
            <input
              style={s.input}
              type="date"
              value={form.departure_date}
              min={form.arrival_date || undefined}
              onChange={(e) => update("departure_date", e.target.value)}
            />
          </Field>
        </fieldset>

        <fieldset style={s.fieldset}>
          <legend style={s.legend}>Présentation</legend>
          <Field label={`À propos de toi (${form.bio.length}/1000)`}>
            <textarea
              style={{ ...s.input, minHeight: 120 }}
              value={form.bio}
              onChange={(e) => update("bio", e.target.value)}
              maxLength={1000}
              placeholder="Présente-toi en quelques lignes aux propriétaires."
            />
          </Field>
        </fieldset>

        {error && (
          <p role="alert" style={s.error}>
            {error}
          </p>
        )}

        <div style={{ display: "flex", gap: 12 }}>
          <button
            type="submit"
            disabled={saving || !dirty}
            style={{ ...s.button, opacity: saving || !dirty ? 0.6 : 1 }}
          >
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
          {/* Pas d'annulation possible tant que le profil obligatoire n'existe pas encore */}
          {isComplete(saved) && (
            <button
              type="button"
              onClick={cancelEdit}
              disabled={saving}
              style={s.buttonGhost}
            >
              Annuler
            </button>
          )}
        </div>
      </form>
    </main>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div style={s.infoRow}>
      <span style={s.infoLabel}>{label}</span>
      {value ? (
        <span>{value}</span>
      ) : (
        <span style={s.empty}>Non renseigné</span>
      )}
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label style={s.field}>
      <span style={s.label}>{label}</span>
      {children}
    </label>
  );
}

const s: Record<string, React.CSSProperties> = {
  wrap: {
    maxWidth: 720,
    margin: "0 auto",
    padding: "32px 16px",
    display: "flex",
    flexDirection: "column",
    gap: 16,
  },
  card: {
    background: "#fff",
    border: "1px solid #e3e8f0",
    borderRadius: 16,
    padding: 24,
    display: "flex",
    flexDirection: "column",
    gap: 12,
  },
  headerRow: {
    display: "flex",
    alignItems: "center",
    gap: 16,
    flexWrap: "wrap",
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: "50%",
    background: "#1d4f9c",
    color: "#fff",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 26,
    fontWeight: 800,
    flexShrink: 0,
  },
  name: { fontSize: 26, fontWeight: 800, color: "#14335f", margin: 0 },
  headline: { margin: "4px 0 0", color: "#555" },
  h1: { fontSize: 28, fontWeight: 800, color: "#14335f", margin: 0 },
  h2: { fontSize: 18, fontWeight: 700, color: "#14335f", margin: 0 },
  sub: { color: "#555", margin: "0 0 8px" },
  infoRow: {
    display: "flex",
    justifyContent: "space-between",
    gap: 16,
    padding: "8px 0",
    borderTop: "1px solid #f0f3f8",
  },
  infoLabel: { color: "#666", fontWeight: 600 },
  empty: { color: "#999", fontStyle: "italic", margin: 0 },
  barOuter: {
    height: 8,
    background: "#e3e8f0",
    borderRadius: 4,
    overflow: "hidden",
  },
  barInner: { height: "100%", background: "#f28c1e", transition: "width .2s" },
  small: { fontSize: 13, color: "#666", margin: 0 },
  form: { display: "flex", flexDirection: "column", gap: 20 },
  fieldset: {
    border: "1px solid #e3e8f0",
    borderRadius: 12,
    padding: 16,
    display: "flex",
    flexDirection: "column",
    gap: 12,
    background: "#fff",
  },
  legend: { fontWeight: 700, color: "#14335f", padding: "0 6px" },
  field: { display: "flex", flexDirection: "column", gap: 4 },
  label: { fontSize: 14, fontWeight: 600 },
  input: {
    padding: "10px 12px",
    border: "1px solid #cbd3df",
    borderRadius: 8,
    fontSize: 15,
    fontFamily: "inherit",
  },
  error: {
    color: "#b42318",
    background: "#fdeceb",
    padding: 12,
    borderRadius: 8,
    margin: 0,
  },
  success: {
    color: "#067647",
    background: "#e7f6ee",
    padding: 12,
    borderRadius: 8,
    margin: 0,
  },
  button: {
    padding: "12px 20px",
    background: "#1d4f9c",
    color: "#fff",
    border: 0,
    borderRadius: 8,
    fontWeight: 700,
    fontSize: 15,
    cursor: "pointer",
  },
  buttonGhost: {
    padding: "12px 20px",
    background: "#fff",
    color: "#1d4f9c",
    border: "1px solid #1d4f9c",
    borderRadius: 8,
    fontWeight: 700,
    fontSize: 15,
    cursor: "pointer",
  },
};
