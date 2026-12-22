"use client";

import { authClient } from "@/lib/auth-client";

export function SignOut() {
  return (
    <button
      type="button"
      className="text-sm text-quiet hover:text-text"
      onClick={async () => {
        await authClient.signOut();
        window.location.assign("/");
      }}
    >
      Sign out
    </button>
  );
}
