"use client";

import { authClient } from "@/lib/auth-client";
import { Icon } from "./icons";

export function SignOut() {
  return (
    <button
      type="button"
      aria-label="Sign out"
      title="Sign out"
      className="grid size-9 shrink-0 place-items-center rounded-lg text-quiet hover:bg-line/60 hover:text-text"
      onClick={async () => {
        await authClient.signOut();
        window.location.assign("/");
      }}
    >
      <Icon name="signOut" />
    </button>
  );
}
