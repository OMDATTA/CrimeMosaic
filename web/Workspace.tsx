import { useState, useEffect } from "react";
import { cities, City } from "./data";
const guide = {
  English: [
    "Choose a month and offence category.",
    "Select a shaded area or grid cell. Grey means missing or suppressed data.",
    "Open Cluster lab and choose Research lab to compare models. Only historical reports are shown.",
  ],
  हिन्दी: [
    "महीना और अपराध की श्रेणी चुनें।",
    "मानचित्र पर कोई क्षेत्र या सेल चुनें। धूसर रंग का अर्थ है कि डेटा उपलब्ध नहीं है या छिपाया गया है।",
    "मॉडल की तुलना के लिए Cluster lab में Research lab खोलें। यहाँ पुराने आँकड़े दिखाए गए हैं।",
  ],
  বাংলা: [
    "মাস ও অপরাধের ধরন বেছে নিন।",
    "মানচিত্রে এলাকা বা ঘর নির্বাচন করুন। ধূসর রং বোঝায় তথ্য নেই বা দেখানো হয়নি।",
    "মডেল তুলনার জন্য Cluster lab থেকে Research lab খুলুন। এখানে অতীতের তথ্য দেখানো হয়েছে।",
  ],
  Español: [
    "Elige un mes y una categoría.",
    "Selecciona un área o una celda. El gris indica datos ausentes u ocultos.",
    "Abre Research lab en Cluster lab para comparar modelos con datos históricos.",
  ],
  Français: [
    "Choisissez un mois et une catégorie.",
    "Sélectionnez une zone ou une cellule. Le gris indique des données absentes ou masquées.",
    "Dans Cluster lab, ouvrez Research lab pour comparer les modèles sur des données historiques.",
  ],
};
const key = "cm-views";
function readViews(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(v)
      ? v
          .filter(
            (s) =>
              typeof s === "string" &&
              s.startsWith("/workspace?") &&
              s.length < 2048,
          )
          .slice(0, 25)
      : [];
  } catch {
    return [];
  }
}
export function Workspace({ url }: { url: string }) {
  const [lang, language] = useState<keyof typeof guide>("English"),
    [items, set] = useState(readViews),
    [status, notice] = useState("");
  const [available, enable] = useState(false),
    [token, enter] = useState(""),
    [remote, show] = useState<string[]>(),
    [role, access] = useState("");
  useEffect(() => {
    let active = true;
    fetch("/api/v1/health")
      .then((r) => r.json())
      .then((v) => {
        if (active) enable(v.serverBookmarks === true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  async function sync(views?: string[]) {
    try {
      const r = await fetch("/api/v1/workspaces", {
        method: views ? "PUT" : "GET",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: views ? JSON.stringify({ views }) : undefined,
        redirect: "error",
      });
      if (!r.ok) throw Error();
      const data = await r.json();
      if (data.role) access(data.role);
      show(data.views);
      notice(views ? "Server updated." : "Signed in.");
    } catch {
      notice("Unable to sync. Check your token or permissions.");
    }
  }
  const path = url.slice(location.origin.length);
  function update(next: string[]) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      set(next);
      notice("Updated on this device.");
    } catch {
      notice("Local storage unavailable.");
    }
  }
  return (
    <details className="quickGuide">
      <summary>Quick guide &amp; saved views</summary>
      <select
        aria-label="Guide language"
        value={lang}
        onChange={(e) => language(e.target.value as keyof typeof guide)}
      >
        {Object.keys(guide).map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
      <ol>
        {guide[lang].map((v) => (
          <li key={v}>{v}</li>
        ))}
      </ol>
      {url && (
        <button
          disabled={items.includes(path)}
          onClick={() => update([path, ...items].slice(0, 25))}
        >
          {items.includes(path) ? "Saved on this device" : "Save archive view"}
        </button>
      )}
      {items.map((v) => {
        const q = new URL(v, location.origin).searchParams;
        return (
          <div key={v} className="line">
            <a href={v}>
              {cities[q.get("city") as City]?.name} · {q.get("month")} ·{" "}
              {q.get("category") || "All"} · {q.get("mode")}
            </a>
            <button onClick={() => update(items.filter((s) => s !== v))}>
              Remove
            </button>
          </div>
        );
      })}
      {available && (
        <details>
          <summary>Private server bookmarks</summary>
          {!remote ? (
            <>
              <input
                aria-label="Access token"
                type="password"
                placeholder="Access token"
                autoComplete="off"
                value={token}
                onChange={(e) => enter(e.target.value)}
              />
              <button disabled={!token} onClick={() => sync()}>
                Sign in
              </button>
            </>
          ) : (
            <>
              <p>
                {role} · {remote.length} saved on server
              </p>
              {role !== "viewer" && url && !remote.includes(path) && (
                <button onClick={() => sync([path, ...remote].slice(0, 25))}>
                  Save this link to server
                </button>
              )}
              {remote.map((v) => (
                <div key={v} className="line">
                  <a href={v}>
                    {new URLSearchParams(v.split("?")[1]).get("city")} ·{" "}
                    {new URLSearchParams(v.split("?")[1]).get("month")}
                  </a>
                  {role !== "viewer" && (
                    <button onClick={() => sync(remote.filter((s) => s !== v))}>
                      Delete
                    </button>
                  )}
                </div>
              ))}
              <button
                onClick={() => {
                  enter("");
                  show(undefined);
                  access("");
                  notice("Signed out.");
                }}
              >
                Sign out
              </button>
            </>
          )}
        </details>
      )}
      {status && <small role="status">{status}</small>}
      <small>
        Up to 25 public archive links on this device. No imported files or GPS
        positions are saved.
      </small>
    </details>
  );
}
