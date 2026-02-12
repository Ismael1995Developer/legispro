"use client";

// import dynamic from "next/dynamic";

// Wrapper client-safe para VirtualSecretary. Atualmente retorna null para evitar runtime errors.
// Futuramente pode usar dynamic(() => import("./VirtualSecretary"), { ssr: false })
export default function VirtualSecretaryClient() {
  return null;
}
