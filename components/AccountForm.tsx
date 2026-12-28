"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";

const inputClass =
  "w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900 dark:text-gray-100";

/** Registration ("register") or choosing a new password ("reset") from an admin's link. */
export function AccountForm({
  mode,
  token,
  minPasswordLength,
}: {
  mode: "register" | "reset";
  token: string;
  minPasswordLength: number;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const isRegistration = mode === "register";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setIsSaving(true);
    try {
      const res = await fetch(isRegistration ? "/api/register" : "/api/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isRegistration ? { token, name, email, password } : { token, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      const login = await signIn("credentials", { email: data.email, password, redirect: false });
      // A full page load, so nothing from a previous session stays on screen.
      window.location.assign(login?.error ? "/login" : "/recipes");
    } catch (error) {
      setError((error instanceof Error && error.message) || "An unexpected error occurred");
      setIsSaving(false);
    }
  };

  const field = (label: string, input: React.InputHTMLAttributes<HTMLInputElement>) => (
    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
      {label}
      <input required className={`mt-1 ${inputClass}`} {...input} />
    </label>
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {isRegistration && (
        <>
          {field("Name", {
            value: name,
            maxLength: 100,
            autoComplete: "name",
            onChange: (e) => setName(e.target.value),
          })}
          {field("Email", {
            type: "email",
            value: email,
            autoComplete: "username",
            onChange: (e) => setEmail(e.target.value),
          })}
        </>
      )}
      {field(`Password (at least ${minPasswordLength} characters)`, {
        type: "password",
        value: password,
        minLength: minPasswordLength,
        autoComplete: "new-password",
        onChange: (e) => setPassword(e.target.value),
      })}
      {field("Repeat password", {
        type: "password",
        value: confirmPassword,
        autoComplete: "new-password",
        onChange: (e) => setConfirmPassword(e.target.value),
      })}

      {error && (
        <p role="alert" className="p-3 rounded-md text-sm bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-400">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={isSaving}
        className="w-full py-2 px-4 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-md transition-colors disabled:opacity-50"
      >
        {isSaving ? "Saving..." : isRegistration ? "Create account" : "Save new password"}
      </button>
    </form>
  );
}
