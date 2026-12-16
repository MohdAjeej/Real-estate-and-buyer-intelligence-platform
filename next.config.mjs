export default {
  outputFileTracingRoot: process.cwd(),
  serverExternalPackages: ["exceljs"],
  experimental: { cpus: 2 },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          process.env.PREVIEW_MODE === "true"
            ? {
                key: "Content-Security-Policy",
                value:
                  "frame-ancestors 'self' https://chatgpt.com https://*.chatgpt.com https://*.chatgpt.site https://chatgpt.site",
              }
            : { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
    ];
  },
};
