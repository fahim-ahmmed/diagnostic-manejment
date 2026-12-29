"use client";
import { useRouter } from "next/navigation";
import { Button } from "@heroui/react";
import { authClient } from "@/lib/auth-client.js";

export default function LogoutButton() {
  const router = useRouter();
  return (
    <Button
      size="sm"
      variant="flat"
      onPress={async () => {
        await authClient.signOut();
        router.push("/login");
        router.refresh();
      }}
    >
      লগআউট
    </Button>
  );
}
