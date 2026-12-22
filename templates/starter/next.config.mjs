/** @type {import('next').NextConfig} */
export default {
  // Keep Next.js inside this folder even when it sits in a bigger repo.
  turbopack: { root: import.meta.dirname },
  outputFileTracingRoot: import.meta.dirname,
  devIndicators: { position: "bottom-right" },
};
