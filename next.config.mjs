import {fileURLToPath} from 'node:url'

/** The microphone is for test calls; nothing else on the device is used, and no other site may frame the app. */
const securityHeaders=[
 {key:'X-Content-Type-Options',value:'nosniff'},
 {key:'X-Frame-Options',value:'DENY'},
 {key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},
 {key:'Permissions-Policy',value:'microphone=(self), camera=(self), geolocation=(), payment=()'},
 {key:'Content-Security-Policy',value:"frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self' https://accounts.google.com"}
]

const config = {
  outputFileTracingRoot:fileURLToPath(new URL('.',import.meta.url)),
  distDir:process.env.CRM_BUILD_DIR||'.next',
  // The Docker image runs the self-contained server; `next start` does not support it.
  output:process.env.CRM_STANDALONE?'standalone':undefined,
  devIndicators:false,
  poweredByHeader:false,
  async headers(){return [{source:'/:path*',headers:securityHeaders}]},
  // Same-origin proxy to the backend: the session cookie stays first-party and no CORS is needed (CRM-0472).
  // Fixed when the app is built. In production the reverse proxy answers /api before it reaches this.
  // Reading a photo can outlast the proxy's 30 seconds, which the browser then shows as a 500.
  experimental:{proxyTimeout:330_000},
  async rewrites(){return [{source:'/api/:path*',destination:`${process.env.API_ORIGIN||'http://127.0.0.1:4100'}/:path*`}]}
}

export default config
