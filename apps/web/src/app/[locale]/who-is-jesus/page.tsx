import { notFound } from "next/navigation";

// Intentionally returns HTTP 404 until ICR-24 lands the CMS-driven "¿Quién es Jesús?" page.
export function generateMetadata(): never {
  notFound();
}

export default function WhoIsJesusPage(): never {
  notFound();
}
