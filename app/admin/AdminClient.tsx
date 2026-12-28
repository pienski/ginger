"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Props = {
  currentUserId: string;
  invitations: {
    id: string;
    label: string | null;
    expiresAt: Date;
    status: string;
    familyName: string;
    registered: string[];
  }[];
  users: {
    id: string;
    name: string;
    email: string;
    isAdmin: boolean;
    family: { name: string };
  }[];
  families: { id: string; name: string; userCount: number }[];
};

const NEW_FAMILY = "new";

const cardClass =
  "bg-white dark:bg-zinc-900 shadow-sm border border-gray-100 dark:border-zinc-800 rounded-lg p-4 sm:p-6";
const inputClass =
  "w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900 dark:text-gray-100";
const primaryButtonClass =
  "py-2 px-4 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-md transition-colors disabled:opacity-50";
const actionClass = "py-1 text-sm text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-50";
const dangerClass = "py-1 text-sm text-red-600 dark:text-red-400 hover:underline disabled:opacity-50";
const mutedClass = "text-sm text-gray-500 dark:text-gray-400 break-words";

async function callApi(method: string, path: string, body?: object) {
  const res = await fetch(`/api/admin/${path}`, {
    method,
    headers: body && { "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  // The proxy answers with plain text once the session has expired.
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Try reloading the page.");
  return data;
}

export function AdminClient({ currentUserId, invitations, users, families }: Props) {
  const router = useRouter();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState("");
  const [link, setLink] = useState<{ url: string; description: string } | null>(null);
  const [isCopied, setIsCopied] = useState(false);
  const [familyId, setFamilyId] = useState(families[0]?.id ?? NEW_FAMILY);
  const [newFamilyName, setNewFamilyName] = useState("");
  const [label, setLabel] = useState("");

  const run = async (action: () => Promise<void>) => {
    setIsBusy(true);
    setError("");
    try {
      await action();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Something went wrong");
    } finally {
      setIsBusy(false);
      router.refresh();
    }
  };

  const showLink = (path: string, description: string) => {
    setLink({ url: window.location.origin + path, description });
    setIsCopied(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const copyLink = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setIsCopied(true);
    } catch {
      setError("Couldn't copy the link. Select it and copy it manually.");
    }
  };

  const createInvitation = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      let id = familyId;
      if (id === NEW_FAMILY) {
        id = (await callApi("POST", "families", { name: newFamilyName })).id;
        // Selected right away, so a retry doesn't create the family twice.
        setFamilyId(id);
        setNewFamilyName("");
      }
      const { path } = await callApi("POST", "invitations", { familyId: id, label });
      setLabel("");
      showLink(path, "Invitation link, valid for 72 hours. Anyone who has it can join the family.");
    });
  };

  const createResetLink = (id: string, name: string) =>
    run(async () => {
      const { path } = await callApi("POST", `users/${id}/reset-link`);
      showLink(path, `Password reset link for ${name}. It works once, within 24 hours.`);
    });

  const confirmAndCall = (question: string, method: string, path: string) => {
    if (window.confirm(question)) run(() => callApi(method, path));
  };

  const renameFamily = (id: string, currentName: string) => {
    const name = window.prompt("Family name", currentName);
    if (name !== null && name !== currentName) run(() => callApi("PATCH", `families/${id}`, { name }));
  };

  return (
    <div className="container mx-auto p-4 max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold">Admin</h1>

      {error && (
        <p role="alert" className="p-3 rounded-md text-sm bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-400">
          {error}
        </p>
      )}

      {link && (
        <section className={`${cardClass} space-y-3`} aria-live="polite">
          <p className="text-sm">{link.description} Copy it now: it won&apos;t be shown again.</p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              readOnly
              aria-label="Link"
              value={link.url}
              onFocus={(e) => e.target.select()}
              className={inputClass}
            />
            <button type="button" onClick={copyLink} className={primaryButtonClass}>
              {isCopied ? "Copied" : "Copy"}
            </button>
          </div>
        </section>
      )}

      <section className={`${cardClass} space-y-4`}>
        <h2 className="text-lg font-semibold">Invitations</h2>
        <form onSubmit={createInvitation} className="space-y-3">
          <label className="block text-sm font-medium">
            Family
            <select
              value={familyId}
              onChange={(e) => setFamilyId(e.target.value)}
              className={`mt-1 ${inputClass}`}
            >
              {families.map((family) => (
                <option key={family.id} value={family.id}>
                  {family.name}
                </option>
              ))}
              <option value={NEW_FAMILY}>New family…</option>
            </select>
          </label>
          {familyId === NEW_FAMILY && (
            <label className="block text-sm font-medium">
              New family name
              <input
                required
                maxLength={100}
                value={newFamilyName}
                onChange={(e) => setNewFamilyName(e.target.value)}
                className={`mt-1 ${inputClass}`}
              />
            </label>
          )}
          <label className="block text-sm font-medium">
            Note to self (optional)
            <input
              maxLength={100}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className={`mt-1 ${inputClass}`}
            />
          </label>
          <button type="submit" disabled={isBusy} className={primaryButtonClass}>
            Create invitation link
          </button>
        </form>

        <ul className="divide-y divide-gray-100 dark:divide-zinc-800">
          {invitations.map((invitation) => (
            <li key={invitation.id} className="py-3 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="font-medium break-words">
                  {invitation.familyName}
                  {invitation.label && ` · ${invitation.label}`}
                </p>
                <p className={mutedClass}>
                  {invitation.status === "active" ? (
                    // Shown in the browser's time zone, which the server doesn't know.
                    <span suppressHydrationWarning>
                      Valid until{" "}
                      {invitation.expiresAt.toLocaleString("en-GB", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </span>
                  ) : invitation.status === "revoked" ? (
                    "Revoked"
                  ) : (
                    "Expired"
                  )}
                  {invitation.registered.length > 0 && ` · Joined: ${invitation.registered.join(", ")}`}
                </p>
              </div>
              {invitation.status === "active" && (
                <button
                  type="button"
                  disabled={isBusy}
                  className={dangerClass}
                  onClick={() =>
                    confirmAndCall(
                      "Revoke this link? People who already registered keep their accounts.",
                      "DELETE",
                      `invitations/${invitation.id}`
                    )
                  }
                >
                  Revoke
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className={cardClass}>
        <h2 className="text-lg font-semibold">Users</h2>
        <ul className="divide-y divide-gray-100 dark:divide-zinc-800">
          {users.map((user) => (
            <li key={user.id} className="py-3">
              <p className="font-medium break-words">
                {user.name}
                {user.isAdmin && " (admin)"}
              </p>
              <p className={mutedClass}>
                {user.email} · {user.family.name}
              </p>
              <div className="flex flex-wrap gap-x-4">
                <button
                  type="button"
                  disabled={isBusy}
                  className={actionClass}
                  onClick={() => createResetLink(user.id, user.name)}
                >
                  Password reset link
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  className={actionClass}
                  onClick={() =>
                    confirmAndCall(
                      `Log ${user.name} out on all devices?`,
                      "DELETE",
                      `users/${user.id}/sessions`
                    )
                  }
                >
                  Log out everywhere
                </button>
                {user.id !== currentUserId && (
                  <button
                    type="button"
                    disabled={isBusy}
                    className={dangerClass}
                    onClick={() =>
                      confirmAndCall(
                        `Remove ${user.name}? Their recipes stay with the family.`,
                        "DELETE",
                        `users/${user.id}`
                      )
                    }
                  >
                    Remove
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className={cardClass}>
        <h2 className="text-lg font-semibold">Families</h2>
        <ul className="divide-y divide-gray-100 dark:divide-zinc-800">
          {families.map((family) => (
            <li key={family.id} className="py-3 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="font-medium break-words">{family.name}</p>
                <p className={mutedClass}>
                  {family.userCount} {family.userCount === 1 ? "user" : "users"}
                </p>
              </div>
              <div className="flex gap-4">
                <button
                  type="button"
                  disabled={isBusy}
                  className={actionClass}
                  onClick={() => renameFamily(family.id, family.name)}
                >
                  Rename
                </button>
                {family.userCount === 0 && (
                  <button
                    type="button"
                    disabled={isBusy}
                    className={dangerClass}
                    onClick={() =>
                      confirmAndCall(`Delete ${family.name}?`, "DELETE", `families/${family.id}`)
                    }
                  >
                    Delete
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
