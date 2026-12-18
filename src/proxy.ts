import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Gazda Supabase, derivată din configurație — nu acceptăm orice subdomeniu
 * *.supabase.co în CSP.
 */
const SUPABASE_HOST = (() => {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) return null;
  try {
    return new URL(raw).host;
  } catch {
    return null;
  }
})();

/**
 * Paginile prerandate static. HTML-ul lor e generat la build, deci tag-urile
 * <script> nu pot purta un nonce per cerere — un CSP cu nonce le-ar bloca
 * tocmai scripturile proprii. Primesc varianta cu 'unsafe-inline'.
 *
 * Nu e o pierdere reală: aici nu există sesiune și nici conținut de la
 * utilizatori, deci nu există ce să fure un XSS. Rutele unde există sesiune
 * (/app/*, /login, /register, /seo*) sunt toate dinamice și primesc nonce.
 */
const STATIC_PATHS = new Set([
  "/",
  "/preturi",
  "/confidentialitate",
  "/servicii",
  "/servicii/seo",
  "/servicii/social-media",
  "/servicii/marketing-digital",
  "/despre",
  "/contact",
  "/termeni",
]);

function buildCsp(opts: { nonce: string | null; allowFraming: boolean }): string {
  const supabase = SUPABASE_HOST ? ` https://${SUPABASE_HOST}` : "";

  // Cu nonce folosim 'strict-dynamic': un script încărcat de un script cu
  // nonce valid e permis, iar 'self' e ignorat. Asta înseamnă că un <script>
  // injectat în HTML (XSS) nu rulează, pentru că nu poate ghici nonce-ul.
  const scriptSrc = opts.nonce
    ? `'self' 'nonce-${opts.nonce}' 'strict-dynamic'`
    : "'self' 'unsafe-inline'";

  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    // Next injectează stiluri inline; nu există nonce pentru ele.
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${supabase}`,
    `media-src 'self' blob:${supabase}`,
    "font-src 'self' data:",
    // Upload-ul direct în Storage din browser merge pe gazda Supabase.
    `connect-src 'self'${supabase} https://api.stripe.com`,
    "frame-src https://js.stripe.com https://hooks.stripe.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://checkout.stripe.com",
    // Meniul QR trebuie să poată fi încorporat de restaurant pe site-ul lui.
    opts.allowFraming ? "frame-ancestors *" : "frame-ancestors 'self'",
    "upgrade-insecure-requests",
  ].join("; ");
}

/**
 * Reîmprospătează sesiunea Supabase (token-urile expiră la ~1h),
 * protejează rutele din dashboard (/app/*) și pune CSP-ul.
 */
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const isStatic = STATIC_PATHS.has(path);
  const nonce = isStatic ? null : crypto.randomUUID().replace(/-/g, "");
  const csp = buildCsp({ nonce, allowFraming: path.startsWith("/m/") });

  // Next citește CSP-ul din antetul CERERII și pune automat nonce-ul pe
  // scripturile proprii. Fără asta, nonce-ul din răspuns ar bloca pagina.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("Content-Security-Policy", csp);
  if (nonce) requestHeaders.set("x-nonce", nonce);

  let response = NextResponse.next({ request: { headers: requestHeaders } });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          response = NextResponse.next({ request: { headers: requestHeaders } });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Nu pune cod între createServerClient și getUser — sesiunea se poate
  // desincroniza și utilizatorii sunt delogați aleator.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && request.nextUrl.pathname.startsWith("/app")) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", request.nextUrl.pathname);
    const redirectResponse = NextResponse.redirect(url);
    redirectResponse.headers.set("Content-Security-Policy", csp);
    return redirectResponse;
  }

  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  // Sărim peste fișiere statice și imagini optimizate.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp4)$).*)"],
};
