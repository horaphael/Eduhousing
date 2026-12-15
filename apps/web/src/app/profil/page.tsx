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

// L'API renvoie null / des dates ISO : on normalise pour les inputs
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

const REQUIRED: (keyof Profile)[] = [
  "first_name",
  "last_name",
  "institution",
  "arrival_date",
];

export default function ProfilPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [form, setForm] = useState<Profile>(EMPTY);
  const [saved, setSaved] = useState<Profile>(EMPTY);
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
    const filled = keys.filter((k) => form[k].trim() !== "").length;
    return Math.round((filled / keys.length) * 100);
  }, [form]);

  // Récupère l'utilisateur connecté puis son profil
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
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  // Avertit si on quitte avec des modifications non enregistrées
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  function update<K extends keyof Profile>(key: K, value: Profile[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setSuccess(false);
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
    setSuccess(false);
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
      setSuccess(true);
    } catch (err) {
      // On ne touche PAS au formulaire : aucune donnée perdue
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
        <p>Connecte-toi pour compléter ton profil.</p>
        <Link href="/">Retour à l&apos;accueil</Link>
      </main>
    );
  }

  return (
    <main style={s.wrap}>
      <h1 style={s.h1}>Mon profil</h1>
      <p style={s.sub}>
        Ces informations sont visibles par les auteurs d&apos;annonces quand tu
        candidates.
      </p>

      <div style={s.barOuter} aria-label={`Profil complété à ${completion}%`}>
        <div style={{ ...s.barInner, width: `${completion}%` }} />
      </div>
      <p style={s.small}>Profil complété à {completion} %</p>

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
        {success && (
          <p role="status" style={s.success}>
            Profil enregistré ✓
          </p>
        )}

        <button
          type="submit"
          disabled={saving || !dirty}
          style={{ ...s.button, opacity: saving || !dirty ? 0.6 : 1 }}
        >
          {saving ? "Enregistrement…" : "Enregistrer"}
        </button>
      </form>
    </main>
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
  wrap: { maxWidth: 640, margin: "0 auto", padding: "32px 16px" },
  h1: { fontSize: 28, fontWeight: 800, color: "#14335f", margin: 0 },
  sub: { color: "#555", margin: "8px 0 16px" },
  barOuter: {
    height: 8,
    background: "#e3e8f0",
    borderRadius: 4,
    overflow: "hidden",
  },
  barInner: { height: "100%", background: "#f28c1e", transition: "width .2s" },
  small: { fontSize: 13, color: "#666", margin: "6px 0 20px" },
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
};
