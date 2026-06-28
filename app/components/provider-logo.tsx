import type { Provider } from "@/lib/types";

export function ProviderLogo({ provider }: { provider: Provider }) {
  if (provider === "anthropic") {
    return (
      <svg className="provider-logo provider-logo-anthropic" viewBox="0 0 114.047 113.094" aria-hidden="true">
        <path
          fill="currentColor"
          d="M44.3163,1.9061,0,113.094H24.779l9.0634-23.3495H80.2061L89.268,113.094h24.779L69.7307,1.9061ZM41.8575,69.0953l15.166-39.0746L72.19,69.0953Z"
        />
      </svg>
    );
  }

  if (provider === "openai") {
    return (
      <svg className="provider-logo provider-logo-openai" viewBox="0 0 64 64" aria-hidden="true">
        <path
          fill="currentColor"
          d="M32 4.8c4.1 0 7.9 1.6 10.8 4.2 4.1-.5 8.4.8 11.7 4.1 3.1 3.1 4.4 7.4 4 11.5 2.8 3 4.5 7 4.5 11.4 0 6.1-3.3 11.7-8.5 14.7-1.5 5.5-6.4 9.5-12.3 9.5-4.1 0-7.9-1.6-10.8-4.2-4.1.5-8.4-.8-11.7-4.1-3.1-3.1-4.4-7.4-4-11.5-2.8-3-4.5-7-4.5-11.4 0-6.1 3.3-11.7 8.5-14.7C21.2 8.8 26.1 4.8 32 4.8Zm-8.7 13.8v18.1l14.1 8.1v-5.9l-8.9-5.1v-10l8.9-5.1 8.7 5v-5.8l-8.7-5.1-14.1 5.8Zm17.3 8-8.6 5 8.6 5 8.7-5-8.7-5Z"
        />
      </svg>
    );
  }

  return (
    <svg className="provider-logo provider-logo-gemini" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="gemini-gradient" x1="8" y1="56" x2="56" y2="8" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#4285f4" />
          <stop offset="0.32" stopColor="#9b72ff" />
          <stop offset="0.68" stopColor="#fbbc04" />
          <stop offset="1" stopColor="#ea4335" />
        </linearGradient>
      </defs>
      <path
        fill="url(#gemini-gradient)"
        d="M32 4c2.8 14.8 13.2 25.2 28 28-14.8 2.8-25.2 13.2-28 28C29.2 45.2 18.8 34.8 4 32 18.8 29.2 29.2 18.8 32 4Z"
      />
    </svg>
  );
}

export function providerMeta(provider: Provider) {
  if (provider === "openai") return { label: "OpenAI" };
  if (provider === "anthropic") return { label: "Claude" };
  return { label: "Gemini" };
}
