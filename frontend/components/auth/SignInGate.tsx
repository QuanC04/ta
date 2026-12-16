"use client";

import { type FormEvent, useEffect, useState } from "react";
import { ApiError, login } from "@/lib/api";
import { onSignInNeeded, saveAuthToken } from "@/lib/auth";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { fieldClass } from "../ui/field-styles";
import { Notice } from "../ui/Notice";

/**
 * The password screen of a locked backend (APP_PASSWORD): opens over the page when an API call
 * answers 401, keeps the token on this device, then reloads so every part of the page loads again.
 */
export function SignInGate() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => onSignInNeeded(() => setOpen(true)), []);

  if (!open) return null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    try {
      const { accessToken } = await login(password);
      saveAuthToken(accessToken);
      window.location.reload();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Có lỗi xảy ra.");
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sign-in-title"
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-canvas/95 p-4"
    >
      <Card as="section" padding="lg" className="flex w-full max-w-sm flex-col gap-4">
        <header className="flex flex-col gap-1">
          <h1 id="sign-in-title" className="text-2xl font-semibold tracking-tight">
            Nhập mật khẩu
          </h1>
          <p className="text-sm text-ink-muted">
            Backend đang khóa để chỉ bạn dùng được. Nhập mật khẩu (biến <code>APP_PASSWORD</code>) một lần, máy này
            sẽ nhớ khoảng 6 tháng.
          </p>
        </header>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Mật khẩu
            <input
              type="password"
              autoComplete="current-password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`${fieldClass} py-2 text-base`}
            />
          </label>
          {error && <Notice>{error}</Notice>}
          <Button type="submit" variant="primary" disabled={!password || busy}>
            {busy ? "Đang kiểm tra…" : "Mở khóa"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
