import {fileURLToPath} from 'node:url'

const config = {
  outputFileTracingRoot:fileURLToPath(new URL('.',import.meta.url)),
  distDir:process.env.CRM_BUILD_DIR||'.next',
  devIndicators:false,
  // Same-origin proxy to the backend: the session cookie stays first-party and no CORS is needed (CRM-0472).
  async rewrites(){return [{source:'/api/:path*',destination:`${process.env.API_ORIGIN||'http://127.0.0.1:4100'}/:path*`}]}
}

export default config
